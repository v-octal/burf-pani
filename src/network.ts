import {
  LocalHost,
  LocalMotion,
  initial,
  movePlayer,
  coast,
  clamp,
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
  constructor(
    lead: number | number[],
    teams: TeamSizes,
    guests: number[],
    round: number,
    publish: Publish,
    dedicated = false,
  ) {
    super(lead, [0, ...guests], Math.floor(Math.random() * 2 ** 32), teams)
    // On a dedicated server every seat, including zero, is remote.
    if (dedicated) this.controlled = -1
    this.round = round
    this.publish = publish
  }
  receive(id: number, packet: unknown) {
    if (
      !Number.isInteger(id) ||
      id < 0 ||
      id === this.localId ||
      !this.read().players[id] ||
      !packet ||
      typeof packet !== 'object'
    )
      return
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
  private samples: Frame[] = []
  private inputOffset?: number

  private fast: boolean
  private reliable: boolean
  private input: Command = idle
  private last: Command = idle
  private action?: Command
  private elapsed = 0
  private lag = 0
  private motion = new LocalMotion()
  private seq = 0
  private history: Input[] = []
  private predicted: Player
  private ack: Ack = [0, 0]
  private correction = { x: 0, y: 0, z: 0 }
  private sinceUpdate = 0
  private lastAck = 0
  private repeatChange = false
  responseMs = 0
  updatesPerSecond = 0
  private sampleTime = 0
  private updates = 0
  get legacy() {
    return !this.fast
  }
  get stalled() {
    return this.sinceUpdate > 0.6
  }
  constructor(
    id: number,
    lead: number | number[],
    teams: TeamSizes,
    round: number,
    write: (packet: string, transient: boolean) => void,
    fast: boolean | 'websocket' = true,
  ) {
    this.localId = id
    this.round = round
    this.write = write
    this.fast = !!fast
    this.reliable = fast === 'websocket'
    this.current = this.target = initial(lead, teams)
    this.predicted = { ...this.current.players[id] }
    this.samples.push(this.target)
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
    // A reliable socket only needs each update once. Send analog steering
    // at 20 Hz but react immediately to jumps, stops and sharp turns.
    if (this.reliable && !jump && this.elapsed < 0.049) {
      const stopped = (x === 0 && z === 0) !== (this.last.x === 0 && this.last.z === 0)
      if (!stopped && sprint === this.last.sprint && Math.hypot(x - this.last.x, z - this.last.z) < 0.5)
        return
    }
    // Repeat a changed direction (especially key-up) on the next tick.
    // Losing it shouldn't leave the host moving for an entire heartbeat.
    if (!changed && !jump && !this.repeatChange && this.elapsed < (this.fast ? 0.049 : 0.2)) return
    this.repeatChange = this.fast && !this.reliable && changed
    this.last = input
    this.elapsed = 0
    const packet = JSON.stringify({ round: this.round, x, z, sprint, jump, seq })
    this.write(packet, this.fast)
    if (jump && this.fast && !this.reliable) this.write(packet, false)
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
      // A late packet changes the apparent clock offset even during a
      // straight run. Follow drift gradually, resetting after a long stall.
      const offset = frame.tick - ack[0] - ack[1]
      const old = this.inputOffset ?? offset
      this.inputOffset = Math.abs(old - offset) > 18 ? offset : old + clamp((offset - old) * 0.1, -0.35, 0.35)
      const ms = (this.seq - ack[0] + 1) * STEP * 1000
      this.responseMs = this.responseMs ? 0.85 * this.responseMs + 0.15 * ms : ms
      this.lastAck = ack[0]
    }
    this.updates++
    this.sinceUpdate = 0
    this.target = frame
    this.samples.push(frame)
    if (this.samples.length > 8) this.samples.shift()
    if (this.poseTick === 0 || frame.tick - this.poseTick > 12) this.poseTick = Math.max(0, frame.tick - 3)
  }
  // Start from the host's position and replay only the movement it hasn't
  // simulated yet. Keep visual corrections separate from collision physics.
  private reconcile() {
    const source = this.target.players[this.localId]
    const previous = this.current.players[this.localId]
    const p = { ...source, vault: source.vault && { ...source.vault } }
    this.predicted = p
    const [seq, held] = this.ack
    const through = seq ? this.target.tick - Math.round(this.inputOffset ?? 0) : 0
    // Use the exact acknowledgement during jumps, vaults and direction
    // changes. Only an uninterrupted run is safe to extend across jitter.
    const steady =
      p.moving > 0 &&
      !p.vault &&
      p.y === 0 &&
      this.history.every(
        (c) =>
          c.seq < Math.min(through, seq) ||
          (!c.jump && c.x === this.input.x && c.z === this.input.z && c.sprint === this.input.sprint),
      )
    // Held ticks only repeat the acknowledged input. They cannot confirm
    // a jump, key release or turn that is still travelling to the server.
    let repeated = !steady && held ? this.history.find((c) => c.seq === seq) : undefined
    for (const c of this.history) {
      if (c.seq <= (steady ? through : seq)) continue
      if (repeated && c.seq <= seq + held) {
        if (!c.jump && c.x === repeated.x && c.z === repeated.z && c.sprint === repeated.sprint) continue
        repeated = undefined
      }
      if (c.seq <= seq) coast(p, STEP)
      else movePlayer(p, c)
    }
    const x = previous.x - p.x,
      y = previous.y - p.y,
      z = previous.z - p.z
    if (p.frozen || previous.frozen || Math.hypot(x, y, z) > 3) {
      this.correction = { x: 0, y: 0, z: 0 }
      this.motion.reset()
    } else this.correction = { x, y, z }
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
      if (this.stalled) this.motion.reset()
      else this.motion.step(this.predicted, cmd)
    }
    const c = this.correction
    // Limit horizontal correction speed so normal network jitter cannot
    // reverse the camera or turn one running step into a sudden lunge.
    const distance = Math.hypot(c.x, c.z)
    const decay = Math.max(
      Math.exp(-seconds * 16),
      distance ? 1 - (seconds * clamp(distance * 4, 1.1, 2)) / distance : 0,
    )
    c.x *= decay
    c.y *= Math.exp(-seconds * 16)
    c.z *= decay
    const p = this.predicted
    return { ...p, x: p.x + c.x, y: Math.max(0, p.y + c.y), z: p.z + c.z }
  }
  advance(seconds: number) {
    this.sampleTime += seconds
    if (this.sampleTime >= 1) {
      this.updatesPerSecond = Math.round(this.updates / this.sampleTime)
      this.updates = this.sampleTime = 0
    }
    this.sinceUpdate += seconds
    if (this.target.winner) {
      this.current = this.target
      return
    }
    if (!this.fast) this.elapsed += seconds
    const local = this.fast ? this.predict(seconds) : undefined
    // Render remote poses on a continuous timeline. A burst of updates
    // supplies samples along that timeline instead of resetting the tween.
    const gap = this.target.tick - this.poseTick
    const rate = !this.fast ? 1 : gap < -3 ? 0.8 : 1 + clamp((gap - 2) * 0.015, -0.06, 0.06)
    this.poseTick = Math.min(this.target.tick + (this.fast ? 10 : 0), this.poseTick + (seconds * rate) / STEP)
    while (this.samples.length > 1 && this.samples[1].tick <= this.poseTick) this.samples.shift()
    const [a, b] = this.samples
    const t = b ? clamp((this.poseTick - a.tick) / (b.tick - a.tick), 0, 1) : 0
    const players = this.target.players.map((latest, i) => {
      if (i === this.localId && local) return local
      if (latest.frozen || this.current.players[i].frozen) return latest
      const from = a.players[i],
        to = b?.players[i] ?? from
      const angle = to.yaw - from.yaw
      const p = {
        ...latest,
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        z: from.z + (to.z - from.z) * t,
        yaw: from.yaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * t,
      }
      if (!b && this.poseTick > a.tick) {
        // At most 167 ms of dead reckoning, with normal obstacle collisions.
        for (let ticks = this.poseTick - a.tick; ticks > 0; ticks--) coast(p, Math.min(ticks, 1) * STEP)
      }
      if (this.fast) {
        const prev = this.current.players[i]
        const blend = 1 - Math.exp(-seconds * 40)
        p.x = prev.x + (p.x - prev.x) * blend
        p.y = prev.y + (p.y - prev.y) * blend
        p.z = prev.z + (p.z - prev.z) * blend
      }
      return p
    })
    this.current = { ...this.target, players }
  }
  read() {
    return this.current
  }
  display() {
    if (!this.fast || this.stalled) return this.current
    return this.motion.display(this.current, this.localId, this.lag)
  }
}
