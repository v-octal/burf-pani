import {
  LocalHost,
  initial,
  movePlayer,
  STEP,
  DURATION,
  type Player,
  type Frame,
  type Command,
  type Session,
  type TeamSizes,
} from './game.ts'

type Ack = [sequence: number, heldTicks: number]
type Publish = (frame: Frame, ack: Ack[]) => void

// The host derives ownership from the connection,
// never from a player number in a command. Round numbers fence off late input.
export class HostedMatch extends LocalHost {
  private held = new Map<number, Command>()
  private jumps = new Map<number, Command>()
  private activeUntil = new Map<number, number>()
  private applied: [sequence: number, firstTick: number][] = []
  private jumpSeq = new Map<number, number>()
  private lastSent = 0
  readonly round: number
  private publish: Publish
  constructor(lead: number | number[], teams: TeamSizes, guests: number[], round: number, publish: Publish) {
    super(lead, [0, ...guests], Math.floor(Math.random() * 2 ** 32), teams)
    this.round = round
    this.publish = publish
  }
  receive(id: number, packet: unknown) {
    if (!id || !packet || typeof packet !== 'object') return
    const { round, x, z, sprint, jump, seq } = packet as Command & { round: number; seq?: number }
    if (
      round !== this.round ||
      !Number.isFinite(x) ||
      !Number.isFinite(z) ||
      Math.abs(x) > 3 ||
      Math.abs(z) > 3 ||
      typeof sprint !== 'boolean' ||
      typeof jump !== 'boolean'
    )
      return
    if (seq !== undefined) {
      if (!Number.isSafeInteger(seq) || seq <= 0 || seq > 100000) return
      const last = this.applied[id]?.[0] ?? 0
      // A reliable copy of a jump may arrive after a newer steering
      // packet. Apply the action once without restoring stale movement.
      if (jump && seq > (this.jumpSeq.get(id) ?? 0) && seq >= last - 30) {
        this.jumpSeq.set(id, seq)
        this.jumps.set(id, { x, z, sprint, jump })
      }
      if (seq <= last) return
      this.applied[id] = [seq, this.read().tick + 1]
    } else if (this.applied[id]) return
    // Preserve the direction at takeoff if a key-up arrives before the next tick.
    if (jump && seq === undefined) this.jumps.set(id, { x, z, sprint, jump })
    this.held.set(id, { x, z, sprint, jump: false })
    this.activeUntil.set(id, this.read().tick + 45)
  }
  override release(id: number) {
    delete this.applied[id]
    this.jumpSeq.delete(id)
    this.jumps.delete(id)
    this.held.delete(id)
    this.activeUntil.delete(id)
    super.release(id)
  }
  override step() {
    const tick = this.read().tick
    for (const [id, until] of this.activeUntil) {
      if (tick >= until) {
        this.send(id, { x: 0, z: 0, jump: false, sprint: false })
        this.held.delete(id)
        this.activeUntil.delete(id)
      }
    }
    for (const [id, input] of this.held) this.send(id, input)
    for (const [id, jump] of this.jumps) this.send(id, jump)
    super.step()
    for (const id of this.jumps.keys()) this.send(id, this.held.get(id) ?? idle)
    this.jumps.clear()
  }
  override advance(seconds: number) {
    const f = this.read()
    if (f.winner) return
    super.advance(seconds)
    if (f.tick - this.lastSent >= 2 || f.winner) {
      this.lastSent = f.tick
      this.publish(
        f,
        this.applied.map(([seq, tick]) => [seq, f.tick - tick]),
      )
    }
  }
}

// Check remote frames before indexing the model and camera arrays. The host
// owns tags and scores even when guests predict movement.
function matches(frame: Frame, roster: Frame) {
  return (
    frame &&
    Number.isSafeInteger(frame.tick) &&
    frame.tick >= 0 &&
    Number.isFinite(frame.left) &&
    Number.isInteger(frame.peak) &&
    [null, 'Denner', 'Runners'].includes(frame.winner) &&
    frame.teams?.chasers === roster.teams.chasers &&
    frame.teams.runners === roster.teams.runners &&
    Array.isArray(frame.players) &&
    frame.players.length === roster.players.length &&
    frame.players.every(
      (p, i) =>
        p?.id === i &&
        p.chaser === roster.players[i].chaser &&
        typeof p.frozen === 'boolean' &&
        [p.x, p.y, p.z, p.yaw, p.vy, p.energy, p.moving, p.shield, p.call, p.thaw, p.tags, p.saves].every(
          Number.isFinite,
        ) &&
        (p.vault === null ||
          (p.vault &&
            (p.vault.axis === 'x' || p.vault.axis === 'z') &&
            (p.vault.kind === 'bench' || p.vault.kind === 'boxes') &&
            Number.isInteger(p.vault.tick) &&
            p.vault.tick >= 0 &&
            Number.isInteger(p.vault.duration) &&
            p.vault.tick < p.vault.duration &&
            [p.vault.from, p.vault.centre, p.vault.to, p.vault.height, p.vault.cost].every(Number.isFinite))),
    )
  )
}
// Avoid resending field names, roles and long floating point strings for
// every player. Each update is self-contained, so losing one is harmless.
export function packState(round: number, frame: Frame, ack: Ack[]) {
  const players = frame.players.map((p) => [
    ...[p.x, p.y, p.z, p.yaw, p.vy, p.energy, p.moving, p.shield, p.call, p.thaw].map((v) =>
      Math.round(v * 1000),
    ),
    p.tags,
    p.saves,
    p.frozen,
    p.helping,
    p.vault,
  ])
  return JSON.stringify({ type: 'motion', round, tick: frame.tick, peak: frame.peak, players, ack })
}

type Input = Command & { seq: number }
const idle = { x: 0, z: 0, sprint: false, jump: false }
export class GuestMatch implements Session {
  readonly localId: number
  readonly round: number
  private write: (packet: string, transient: boolean) => void
  private current: Frame
  private target: Frame
  private poseTick = 0
  private fast: boolean
  private input: Command = idle
  private last: Command = idle
  private action?: Command
  private elapsed = 0
  private lag = 0
  private seq = 0
  private history: Input[] = []
  private predicted: Player
  private ack: Ack = [0, 0]
  private correction = { x: 0, y: 0, z: 0 }
  private sinceUpdate = 0
  private lastAck = 0
  responseMs = 0
  get stalled() {
    return this.sinceUpdate > 0.6
  }
  constructor(
    id: number,
    lead: number | number[],
    teams: TeamSizes,
    round: number,
    write: (packet: string, transient: boolean) => void,
    fast = true,
  ) {
    this.localId = id
    this.round = round
    this.write = write
    this.fast = fast
    this.current = this.target = initial(lead, teams)
    this.predicted = { ...this.current.players[id] }
  }
  send(_id: number, input: Command) {
    const { x, z, sprint, jump } = input
    this.input = { x, z, sprint, jump: false }
    if (this.fast && jump) this.action = { x, z, sprint, jump }
    if (!this.fast) this.transmit({ x, z, sprint, jump })
  }
  private transmit(input: Command, seq?: number) {
    const { x, z, sprint, jump } = input
    const changed = x !== this.last.x || z !== this.last.z || sprint !== this.last.sprint
    if (!changed && !jump && this.elapsed < (this.fast ? 0.049 : 0.2)) return
    this.last = input
    this.elapsed = 0
    const packet = JSON.stringify({ round: this.round, x, z, sprint, jump, seq })
    this.write(packet, this.fast)
    if (jump && this.fast) this.write(packet, false)
  }
  receiveMotion(packet: { round: number; tick: number; peak: number; players: unknown; ack: Ack[] }) {
    const { tick, round, peak, players, ack } = packet
    if (
      !this.fast ||
      round !== this.round ||
      !Number.isSafeInteger(tick) ||
      tick > DURATION / STEP ||
      tick <= this.target.tick ||
      !Array.isArray(ack) ||
      !Array.isArray(players) ||
      players.length !== this.current.players.length ||
      !players.every(
        (row) => Array.isArray(row) && row.length === 15 && row.slice(0, 12).every(Number.isSafeInteger),
      )
    )
      return
    const poses = players.map((row, id) => {
      const [x, y, z, yaw, vy, energy, moving, shield, call, thaw] = row
        .slice(0, 10)
        .map((n: number) => n / 1000)
      const [tags, saves, frozen, helping, vault] = row.slice(10)
      return {
        id,
        chaser: this.current.players[id].chaser,
        x,
        y,
        z,
        yaw,
        vy,
        energy,
        moving,
        shield,
        call,
        thaw,
        tags,
        saves,
        frozen,
        helping,
        vault,
      }
    })
    this.receive(
      round,
      { tick, peak, players: poses, teams: this.current.teams, left: DURATION - tick * STEP, winner: null },
      ack[this.localId] ?? [0, 0],
    )
  }
  receive(round: number, frame: Frame, ack: Ack = [0, 0]) {
    if (
      round !== this.round ||
      !matches(frame, this.current) ||
      frame.tick <= this.target.tick ||
      this.target.winner
    )
      return
    if (
      !Array.isArray(ack) ||
      ack.length !== 2 ||
      !ack.every((n) => Number.isSafeInteger(n) && n >= 0) ||
      ack[0] > this.seq
    )
      return
    this.ack = ack
    if (ack[0] > this.lastAck) {
      const ms = (this.seq - ack[0] + 1) * STEP * 1000
      this.responseMs = this.responseMs ? 0.85 * this.responseMs + 0.15 * ms : ms
      this.lastAck = ack[0]
    }
    this.sinceUpdate = 0
    this.target = frame
    // Limit how far behind the renderer can fall after a network stall.
    this.poseTick = Math.max(this.poseTick, frame.tick - 6)
  }
  // Start from the host's position and replay only the movement it hasn't
  // simulated yet. Keep visual corrections separate from collision physics.
  private reconcile() {
    const source = this.target.players[this.localId]
    const previous = this.current.players[this.localId]
    const p = { ...source, vault: source.vault && { ...source.vault } }
    this.predicted = p
    const [seq, held] = this.ack
    for (const c of this.history) if (c.seq > seq + held) movePlayer(p, c)
    const x = previous.x - p.x,
      y = previous.y - p.y,
      z = previous.z - p.z
    this.correction =
      p.frozen || previous.frozen || Math.hypot(x, y, z) > 1.5 ? { x: 0, y: 0, z: 0 } : { x, y, z }
  }
  private predict(seconds: number) {
    if (this.current.tick !== this.target.tick) this.reconcile()
    this.lag += Math.min(seconds, 0.25)
    while (this.lag >= STEP) {
      this.lag -= STEP
      const cmd = { ...(this.action ?? this.input), seq: ++this.seq }
      this.action = undefined
      this.elapsed += STEP
      this.transmit(cmd, cmd.seq)
      this.history.push(cmd)
      if (this.history.length > 45) this.history.shift()
      if (!this.stalled) movePlayer(this.predicted, cmd)
    }
    const c = this.correction
    const decay = Math.exp(-seconds * 16)
    c.x *= decay
    c.y *= decay
    c.z *= decay
    const p = this.predicted
    return { ...p, x: p.x + c.x, y: Math.max(0, p.y + c.y), z: p.z + c.z }
  }
  advance(seconds: number) {
    this.sinceUpdate += seconds
    if (this.target.winner) {
      this.current = this.target
      return
    }
    if (!this.fast) this.elapsed += seconds
    const local = this.fast ? this.predict(seconds) : undefined
    // A small cushion smooths bursts of remote poses. Advance according to
    // simulation time so a late snapshot doesn't restart a fixed-duration tween.
    const gap = this.target.tick - this.poseTick
    if (!gap && !local) return
    const rate = !this.fast ? 1 : gap > 4 ? 1.25 : gap < 2 && this.sinceUpdate < 3 * STEP ? 0.75 : 1
    const t = gap ? Math.min(1, (seconds * rate) / (STEP * gap)) : 1
    this.poseTick += gap * t
    const players = this.target.players.map((p, i) => {
      if (i === this.localId && local) return local
      if (t === 1) return p
      const a = this.current.players[i]
      const angle = p.yaw - a.yaw
      return {
        ...p,
        x: a.x + (p.x - a.x) * t,
        y: a.y + (p.y - a.y) * t,
        z: a.z + (p.z - a.z) * t,
        yaw: a.yaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * t,
      }
    })
    this.current = { ...this.target, players }
  }
  read() {
    return this.current
  }
}
