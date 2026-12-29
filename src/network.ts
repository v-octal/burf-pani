import { LocalHost, initial, type Frame, type Command, type Session, type TeamSizes } from './game.ts'

// One ordered channel per guest. The host derives ownership from the channel,
// never from a player number in a command. Round numbers fence off late input.
export class HostedMatch extends LocalHost {
  private pending = new Map<number, Command>()
  private jumps = new Map<number, Command>()
  private activeUntil = new Map<number, number>()
  private lastSent = 0
  readonly round: number
  private publish: (frame: Frame) => void
  constructor(
    lead: number | number[],
    teams: TeamSizes,
    guests: number[],
    round: number,
    publish: (frame: Frame) => void,
  ) {
    super(lead, [0, ...guests], Math.floor(Math.random() * 2 ** 32), teams)
    this.round = round
    this.publish = publish
  }
  receive(id: number, packet: unknown) {
    if (!id || !packet || typeof packet !== 'object') return
    const { round, x, z, sprint, jump } = packet as Command & { round: number }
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
    // Preserve the direction at takeoff if a key-up arrives before the next tick.
    if (jump) this.jumps.set(id, { x, z, sprint, jump })
    this.pending.set(id, { x, z, sprint, jump: false })
    this.activeUntil.set(id, this.read().tick + 45)
  }
  override release(id: number) {
    this.jumps.delete(id)
    this.pending.delete(id)
    this.activeUntil.delete(id)
    super.release(id)
  }
  override step() {
    const tick = this.read().tick
    for (const [id, until] of this.activeUntil) {
      if (tick >= until) {
        this.send(id, { x: 0, z: 0, jump: false, sprint: false })
        this.activeUntil.delete(id)
      }
    }
    for (const [id, input] of this.pending) this.send(id, this.jumps.get(id) ?? input)
    super.step()
    for (const id of this.jumps.keys()) this.send(id, this.pending.get(id)!)
    this.pending.clear()
    this.jumps.clear()
  }
  override advance(seconds: number) {
    const f = this.read()
    if (f.winner) return
    super.advance(seconds)
    if (f.tick - this.lastSent >= 2 || f.winner) {
      this.lastSent = f.tick
      this.publish(f)
    }
  }
}

// Check remote frames before indexing the model and camera arrays. The host
// owns physics and scores, clients only smooth poses between snapshots.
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
          (Number.isFinite(p.vault?.tick) && p.vault.duration > 0 && Number.isFinite(p.vault.duration))),
    )
  )
}
export class GuestMatch implements Session {
  readonly localId: number
  readonly round: number
  private write: (packet: string) => void
  private current: Frame
  private target: Frame
  private blend = 0
  private last = ''
  private elapsed = 0
  constructor(
    id: number,
    lead: number | number[],
    teams: TeamSizes,
    round: number,
    write: (packet: string) => void,
  ) {
    this.localId = id
    this.round = round
    this.write = write
    this.current = this.target = initial(lead, teams)
  }
  send(_id: number, input: Command) {
    const { x, z, sprint, jump } = input
    const packet = JSON.stringify({ round: this.round, x, z, sprint, jump })
    if (packet !== this.last || jump || this.elapsed >= 0.2) {
      this.last = packet
      this.elapsed = 0
      this.write(packet)
    }
  }
  receive(round: number, frame: Frame) {
    if (round !== this.round || !matches(frame, this.current) || frame.tick <= this.target.tick) return
    this.target = frame
    this.blend = 1 / 30
  }
  advance(seconds: number) {
    this.elapsed += seconds
    if (!this.blend) return
    if (seconds >= this.blend || this.target.winner) {
      this.current = this.target
      this.blend = 0
      return
    }
    const t = seconds / this.blend
    this.blend -= seconds
    const players = this.target.players.map((p, i) => {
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
