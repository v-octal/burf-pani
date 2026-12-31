import { site, legacyWorker, documentRedirect } from '../src/site.ts'
import { DurableObject } from 'cloudflare:workers'
import { validTeams } from '../src/game.ts'
import { canStart, chaserSeats, choose, type Lobby } from '../src/lobby.ts'
import { HostedMatch, packState } from '../src/network.ts'

interface Env {
  ASSETS: Fetcher
  ROOMS: DurableObjectNamespace<GameRoom>
}
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function code() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n % 32]).join('')
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    if (request.method === 'GET' || request.method === 'HEAD') {
      const redirect = documentRedirect(url)
      if (redirect) return Response.redirect(redirect, 301)
      if (
        ['/', '/index.html', '/how-to-play', '/how-to-play/', '/how-to-play/index.html'].includes(
          url.pathname,
        )
      )
        return env.ASSETS.fetch(request)
    }
    if (url.pathname === '/health') return Response.json({ game: 'burf-pani', protocol: 1 })
    const route = /^\/v1\/(new|[A-HJ-NP-Z2-9]{6})$/.exec(url.pathname)
    if (!route || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('Unknown room route', { status: 404 })
    const origin = request.headers.get('Origin')
    if (
      !origin ||
      (![url.origin, site, legacyWorker, 'https://v-viii.com', 'https://v-octal.github.io'].includes(
        origin,
      ) &&
        !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
    )
      return new Response('Invalid game origin', { status: 403 })
    const key = route[1] === 'new' ? code() : route[1]
    // Only this router may select a room. Clients cannot choose a creation code.
    const headers = new Headers(request.headers)
    headers.set('X-Room', key)
    return env.ROOMS.getByName(key).fetch(new Request(request, { headers }))
  },
} satisfies ExportedHandler<Env>

type Seat = { id: number; token: string; socket?: WebSocket; expires?: number; seen: number }
const reconnectMs = 20000

// One short-lived match authority per code. No player data or game ticks
// are written to storage. A restart ends the room.
export class GameRoom extends DurableObject<Env> {
  private key = ''
  private seats = new Map<number, Seat>()
  private lobby?: Lobby
  private match?: HostedMatch
  private round = 0
  private tickTimer: number | null = null
  private sweepTimer: number | null = null
  private lastActivity = 0
  private pending = 0
  private owner = 0

  fetch(request: Request) {
    const create = new URL(request.url).pathname === '/v1/new'
    const { 0: client, 1: ws } = new WebSocketPair()
    ws.accept()
    const response = new Response(null, { status: 101, webSocket: client })
    if (this.pending >= 12 || (create && this.lobby) || (!create && !this.lobby)) {
      ws.close(4001, create ? 'Please try creating another room.' : 'Room not found. Check the code.')
      return response
    }
    this.pending++
    let seat: Seat | undefined
    let windowStart = Date.now(),
      count = 0,
      waiting = true
    const timeout = setTimeout(() => ws.close(4001, 'Join timed out.'), 5000)
    const endWait = () => {
      if (!waiting) return
      clearTimeout(timeout)
      this.pending--
      waiting = false
    }
    const lost = () => {
      endWait()
      if (!seat || seat.socket !== ws || this.seats.get(seat.id) !== seat) return
      seat.socket = undefined
      seat.expires = Date.now() + reconnectMs
      if (!this.match && this.lobby) {
        const member = this.lobby.members.find((m) => m.id === seat!.id)
        if (member) member.ready = false
        this.roster()
      }
    }
    ws.addEventListener('close', lost)
    ws.addEventListener('error', lost)
    ws.addEventListener('message', ({ data }) => {
      const now = Date.now()
      if (now - windowStart >= 1000) {
        windowStart = now
        count = 0
      }
      if (typeof data !== 'string' || data.length > 512 || ++count > (this.match ? 90 : 15))
        return ws.close(4001, 'Invalid traffic.')
      let p
      try {
        p = JSON.parse(data)
      } catch {
        return ws.close(4001, 'Invalid message.')
      }
      if (!p || typeof p !== 'object') return
      if (waiting) {
        endWait()
        if (p.type !== 'hello') return ws.close(4001, 'Expected a room handshake.')
        if (create) {
          if (this.lobby || !validTeams(p.teams)) return ws.close(4001, 'Please try creating another room.')
          this.key = request.headers.get('X-Room')!
          this.lobby = { teams: { chasers: p.teams.chasers, runners: p.teams.runners }, members: [] }
          this.lastActivity = now
          this.sweepTimer = setInterval(() => this.sweep(), 2000)
        }
        if (!this.lobby) return ws.close(4001, 'This room closed.')
        if (p.token && !create) {
          seat = [...this.seats.values()].find((s) => s.token === p.token)
          if (!seat || (seat.expires && seat.expires <= now)) return ws.close(4001, 'Your seat expired.')
          const old = seat.socket
          seat.socket = ws
          seat.expires = undefined
          seat.seen = now
          old?.close(4001, 'Reconnected elsewhere.')
        } else {
          if (this.match) return ws.close(4001, 'Round in progress. Join after the round.')
          let id = 0
          while (this.seats.has(id)) id++
          if (id >= this.lobby.teams.chasers + this.lobby.teams.runners)
            return ws.close(4001, 'This room is full.')
          seat = { id, token: crypto.randomUUID(), socket: ws, seen: now }
          this.seats.set(id, seat)
          this.lobby.members.push({
            id,
            role: create ? (p.runner ? 'runner' : 'chaser') : null,
            ready: false,
          })
        }
        ws.send(
          JSON.stringify({
            type: 'welcome',
            code: this.key,
            token: seat.token,
            id: seat.id,
            owner: this.owner,
          }),
        )
        if (this.match) {
          ws.send(JSON.stringify(this.startPacket()))
          if (this.match.read().winner)
            ws.send(JSON.stringify({ type: 'state', round: this.round, frame: this.match.read() }))
        } else this.roster()
        return
      }
      if (!seat || seat.socket !== ws || this.seats.get(seat.id) !== seat || !this.lobby) return
      seat.seen = now
      if (p.type === 'leave') return this.remove(seat)
      if (p.type === 'ping') return ws.send('{"type":"pong"}')
      if (p.round !== this.round) return
      if (this.match) {
        if (p.type === 'regroup' && this.match.read().winner && seat.id === this.owner) this.regroup()
        else if (!this.match.read().winner && Number.isSafeInteger(p.seq)) this.match.receive(seat.id, p)
      } else if (
        p.type === 'launch' &&
        seat.id === this.owner &&
        canStart(this.lobby) &&
        [...this.seats.values()].every((s) => s.socket)
      ) {
        this.start()
      } else if (choose(this.lobby, seat.id, p)) {
        this.lastActivity = now
        this.roster()
      }
    })
    return response
  }
  private broadcast(data: string, transient = false) {
    for (const seat of this.seats.values()) {
      const ws = seat.socket
      if (ws?.readyState === 1 && !(transient && ws.bufferedAmount > 3000)) ws.send(data)
    }
  }
  private roster() {
    for (const s of this.seats.values())
      s.socket?.send(
        JSON.stringify({ type: 'roster', id: s.id, owner: this.owner, lobby: this.lobby, round: this.round }),
      )
  }
  private startPacket() {
    const f = this.match!.read()
    return {
      type: 'start',
      round: this.round,
      teams: f.teams,
      chasers: f.players.filter((p) => p.chaser).map((p) => p.id),
      humans: [...this.seats.keys()],
    }
  }
  private start() {
    const lobby = this.lobby!
    this.round++
    this.match = new HostedMatch(
      chaserSeats(lobby),
      lobby.teams,
      [...this.seats.keys()].filter((id) => id !== 0),
      this.round,
      (frame, ack) => {
        if (frame.winner) {
          clearInterval(this.tickTimer)
          this.lastActivity = Date.now()
          this.broadcast(JSON.stringify({ type: 'state', round: this.round, frame }))
        } else this.broadcast(packState(this.round, frame, ack), true)
      },
      true,
    )
    this.broadcast(JSON.stringify(this.startPacket()))
    let last = Date.now()
    this.tickTimer = setInterval(() => {
      const now = Date.now()
      this.match?.advance(Math.min(0.25, (now - last) / 1000))
      last = now
    }, 34)
  }
  private regroup() {
    this.match = undefined
    this.lastActivity = Date.now()
    for (const member of this.lobby!.members) member.ready = false
    this.normalizeOwner()
    this.roster()
  }
  private normalizeOwner() {
    // Only reseat in the lobby. A mid-round departure never moves another player.
    if (this.owner === 0) return
    const next = this.seats.get(this.owner)!
    const member = this.lobby!.members.find((m) => m.id === this.owner)!
    this.seats.delete(next.id)
    member.id = next.id = this.owner = 0
    this.seats.set(0, next)
    this.lobby!.members.sort((a, b) => a.id - b.id)
  }
  private remove(s: Seat) {
    this.seats.delete(s.id)
    s.socket?.close(1000, 'Left room')
    if (!this.seats.size) return this.shutdown()
    this.lobby!.members = this.lobby!.members.filter((m) => m.id !== s.id)
    if (this.owner === s.id) this.owner = this.seats.keys().next().value!
    if (this.match) {
      this.match.release(s.id)
      this.broadcast(JSON.stringify({ type: 'departed', id: s.id, owner: this.owner }))
    } else {
      this.normalizeOwner()
      this.roster()
    }
  }
  private sweep() {
    const now = Date.now()
    if (!this.match || this.match.read().winner) {
      if (now - this.lastActivity > 5 * 60000) return this.shutdown()
    }
    for (const s of [...this.seats.values()]) {
      if (s.expires && now > s.expires) this.remove(s)
      else if (s.socket && now - s.seen > 30000) s.socket.close(4002, 'Connection timed out.')
    }
  }
  private shutdown() {
    clearInterval(this.tickTimer)
    clearInterval(this.sweepTimer)
    for (const s of this.seats.values()) s.socket?.close(4001, 'Room closed after inactivity.')
    this.seats.clear()
    this.lobby = undefined
    this.match = undefined
    this.round = this.owner = 0
  }
}
