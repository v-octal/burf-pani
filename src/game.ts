// Host simulation. No renderer, DOM, clock or transport dependencies.
export type Point = { x: number; z: number }
export type Command = {
  x: number
  z: number
  sprint: boolean
  jump: boolean
  relay?: boolean
}
export type Player = Point & {
  id: number
  chaser: boolean
  yaw: number
  y: number
  vy: number
  moving: number
  energy: number
  vault: Vault | null
  helping: number | null
  frozen: boolean
  call: number
  thaw: number
  shield: number
  tags: number
  saves: number
}
export type Frame = {
  tick: number
  teams: TeamSizes
  players: Player[]
  left: number
  peak: number
  winner: 'Denner' | 'Runners' | null
}
export interface Session {
  readonly localId: number
  advance(seconds: number): void
  read(): Frame
  display(): Frame
  send(player: number, input: Command): void
}
export const STEP = 1 / 60,
  DURATION = 180,
  SPRINT_SECONDS = 6,
  RUNNER_SPRINT_SECONDS = SPRINT_SECONDS / 2,
  RESCUE_SECONDS = 0.95,
  X = 26,
  Z = 25
const roster = [
  { name: 'Veer', x: 0, z: 15.5, yaw: 0 },
  { name: 'Riya', x: -3.65, z: 3.2, yaw: -2.35 },
  { name: 'Kabir', x: 3.5, z: -1.4, yaw: 2.45 },
  { name: 'Meera', x: 3, z: -7.4, yaw: -2.95 },
  { name: 'Dev', x: -13, z: 0.2, yaw: -1.3 },
  { name: 'Zoya', x: 12, z: -4.1, yaw: 1.3 },
  { name: 'Arjun', x: -6, z: -15, yaw: -2.2 },
  { name: 'Tara', x: 8.5, z: -16, yaw: 2.5 },
  { name: 'Ishaan', x: -16, z: 10, yaw: -1.2 },
  { name: 'Anya', x: 11, z: 14, yaw: 0.8 },
  { name: 'Neel', x: -16, z: -9, yaw: -1.9 },
  { name: 'Maya', x: 18, z: 4, yaw: 1.7 },
]
export const names = roster.map((p) => p.name)
export type TeamSizes = { chasers: number; runners: number }
export const DEFAULT_TEAMS: Readonly<TeamSizes> = { chasers: 1, runners: 5 }
export const MAX_TEAMS: Readonly<TeamSizes> = { chasers: 4, runners: roster.length - 4 }
export function validTeams(value: unknown): value is TeamSizes {
  if (!value || typeof value !== 'object') return false
  const { chasers, runners } = value as TeamSizes
  return (
    Number.isInteger(chasers) &&
    chasers >= 1 &&
    chasers <= MAX_TEAMS.chasers &&
    Number.isInteger(runners) &&
    runners >= 1 &&
    runners <= MAX_TEAMS.runners
  )
}
export const props = [
  ['tree', -13, 5, 2.5, 2.5],
  ['tree', 13, -8, 2.6, 2.6],
  ['tree', -16, -15, 2, 2],
  ['auto', -9.5, -6.4, 2.2, 3.6],
  ['cart', 10, 5, 3.4, 1.85],
  ['bench', -6, 8.6, 3.4, 1.05],
  ['bench', 7, -12, 3.4, 1.05],
  ['boxes', -1, -9, 2.5, 1.8],
  ['boxes', 15.5, 10.5, 2.5, 1.7],
  ['planter', -12, 13.5, 2.2, 2.2],
  ['planter', 16, 0, 2, 2],
  ['planter', -15, -4, 2, 2],
  ['bench', -3.3, -0.6, 3.4, 1.05],
  // Leave a continuous outside lane, with shortcuts back into the courtyard.
  ['bench', -11, -20, 3.4, 1.05],
  ['cart', 1.5, -20, 3.4, 1.85],
  ['boxes', 16, -18, 2.5, 1.8],
  ['bench', 21, -7, 3.4, 1.05],
  ['planter', 21, 8, 2, 2],
  ['bench', 9, 19, 3.4, 1.05],
  ['boxes', -6, 20, 2.5, 1.8],
  ['auto', -20, 16, 2.2, 3.6],
  ['bench', -21, 3, 3.4, 1.05],
  ['planter', -21.5, -10, 2, 2],
] as const
export const blocks = props.map(([, x, z, w, d]) => ({ x, z, a: w / 2, b: d / 2 }))
export type Vault = {
  kind: 'bench' | 'boxes'
  axis: 'x' | 'z'
  from: number
  centre: number
  to: number
  height: number
  cost: number
  tick: number
  duration: number
}

// Plan only crossings that land on clear ground. The tall crate sits on
// the right-hand box, leaving a lower crossing on the left of each stack.
export function planVault(p: Player, dx: number, dz: number): Vault | null {
  if (p.y || p.frozen || p.vault || Math.hypot(dx, dz) < 0.1) return null
  const axis = Math.abs(dx) > Math.abs(dz) ? 'x' : 'z'
  const sign = Math.sign(axis === 'x' ? dx : dz)
  for (const [kind, x, z, w, d] of props) {
    if (kind !== 'bench' && kind !== 'boxes') continue
    if (kind === 'bench' && axis === 'x') continue
    const centre = axis === 'x' ? x : z
    const radius = (axis === 'x' ? w : d) / 2
    const side = axis === 'x' ? Math.abs(z - p.z) : Math.abs(x - p.x)
    const gap = (centre - p[axis]) * sign - radius
    if (side > (axis === 'x' ? d : w) / 2 || gap < 0.36 || gap > 2.05) continue
    const to = centre + sign * (radius + 1.15)
    const end = { x: p.x, z: p.z, [axis]: to }
    if (Math.abs(end.x) > X || Math.abs(end.z) > Z || !clear(end, end, 0.38)) continue
    const low = axis === 'z' && p.x < x - 0.68
    const height = kind === 'bench' ? 1.39 : low ? 1.04 : 2.08
    const cost = kind === 'bench' ? 0.12 : low ? 0.14 : 0.2
    return {
      kind,
      axis,
      from: p[axis],
      centre,
      to,
      height,
      cost,
      tick: 0,
      duration: (kind === 'bench' ? 36 : low ? 40 : 52) + (axis === 'x' ? 5 : 0),
    }
  }
  return null
}

function cross(p: Player, v: Vault) {
  const t = ++v.tick / v.duration
  // Match the midpoint to the obstacle even for an early jump. Slow
  // horizontal motion at takeoff so knees clear the near edge.
  const u = t * t * (3 - 2 * t)
  const previous = p[v.axis]
  p[v.axis] = v.from + (v.to - v.from) * u + (v.centre - (v.from + v.to) / 2) * 4 * u * (1 - u)
  p.moving = Math.abs(p[v.axis] - previous) / STEP
  const arc = 4 * t * (1 - t)
  p.y = v.kind === 'bench' ? 1.47 * arc : v.height * arc * arc
  if (v.tick === v.duration) p.vault = null
}
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const clamp = (n: number, l: number, h: number) => Math.min(h, Math.max(l, n))
export function clear(a: Point, b: Point, r = 0.36) {
  const dx = b.x - a.x || 1e-7,
    dz = b.z - a.z || 1e-7
  for (const p of blocks) {
    const x0 = (p.x - p.a - r - a.x) / dx,
      x1 = (p.x + p.a + r - a.x) / dx
    const z0 = (p.z - p.b - r - a.z) / dz,
      z1 = (p.z + p.b + r - a.z) / dz
    if (Math.max(0, Math.min(x0, x1), Math.min(z0, z1)) < Math.min(1, Math.max(x0, x1), Math.max(z0, z1)))
      return false
  }
  return true
}
function move(p: Point, dx: number, dz: number) {
  for (const key of ['x', 'z'] as const) {
    const limit = key === 'x' ? X : Z
    p[key] = clamp(p[key] + (key === 'x' ? dx : dz), -limit, limit)
    for (const o of blocks)
      if (Math.abs(p.x - o.x) < o.a + 0.37 && Math.abs(p.z - o.z) < o.b + 0.37)
        p[key] = o[key] + Math.sign(p[key] - o[key]) * ((key === 'x' ? o.a : o.b) + 0.371)
  }
}
// Shortest paths through corners, refreshed only when a bot changes its intent.
const corners = blocks.flatMap((p) =>
  [-1, 1].flatMap((i) => [-1, 1].map((j) => ({ x: p.x + i * (p.a + 0.55), z: p.z + j * (p.b + 0.55) }))),
)
const costs = corners.map((a) => corners.map((b) => (clear(a, b) ? dist(a, b) : Infinity)))
for (let k = 0; k < corners.length; k++)
  for (const row of costs)
    for (let j = 0; j < row.length; j++) row[j] = Math.min(row[j], row[k] + costs[k][j])
function path(a: Point, b: Point) {
  if (clear(a, b)) return b
  const ends = corners.map((c) => (clear(c, b) ? dist(c, b) : Infinity))
  let best = Infinity,
    target = b
  corners.forEach((c, i) => {
    if (!clear(a, c)) return
    const d = dist(a, c)
    costs[i].forEach((v, j) => {
      const total = d + v + ends[j]
      if (total < best) {
        best = total
        target = c
      }
    })
  })
  return target
}
export function closestChaser(players: Player[], p: Point) {
  return players.filter((q) => q.chaser).reduce((best, q) => (dist(q, p) < dist(best, p) ? q : best))
}

export function initial(denner: number | number[] = 0, teams: TeamSizes = DEFAULT_TEAMS): Frame {
  if (!validTeams(teams)) throw new RangeError('Invalid team sizes')
  const total = teams.chasers + teams.runners
  // Solo play selects a lead chaser. A lobby provides the exact set of
  // chasers so changing roles never changes anyone's character or seat.
  const seats = typeof denner === 'number' ? [denner] : denner
  const chasers = new Set(seats)
  if (
    seats.some((id) => !Number.isInteger(id) || id < 0 || id >= total) ||
    (typeof denner !== 'number' && (chasers.size !== teams.chasers || seats.length !== chasers.size))
  )
    throw new RangeError('Invalid Denner seat')
  for (let id = total - 1; chasers.size < teams.chasers; id--) chasers.add(id)
  return {
    tick: 0,
    teams: { ...teams },
    left: DURATION,
    peak: 0,
    winner: null,
    players: roster.slice(0, total).map(({ x, z, yaw }, id) => ({
      id,
      chaser: chasers.has(id),
      x,
      z,
      y: 0,
      vy: 0,
      yaw,
      moving: 0,
      energy: 1,
      vault: null,
      helping: null,
      shield: 0,
      tags: 0,
      saves: 0,
      frozen: false,
      call: 0,
      thaw: 0,
    })),
  }
}
// Shared by the host and the guest predicting its own movement. Tags,
// rescues, calls and scores are resolved exclusively in LocalHost.step.
export function movePlayer(p: Player, c: Command, user = true) {
  if (p.frozen) return
  const length = Math.hypot(c.x, c.z)
  p.shield = Math.max(0, p.shield - STEP)
  const vault = c.jump ? planVault(p, c.x, c.z) : null
  if (vault && p.energy >= vault.cost) {
    p.vault = vault
    const sign = Math.sign(vault.to - vault.from)
    p.yaw = vault.axis === 'z' ? (sign > 0 ? Math.PI : 0) : (-sign * Math.PI) / 2
    p.energy -= vault.cost
  }
  if (p.vault) {
    cross(p, p.vault)
    return
  }
  if (length > 0.01) p.yaw = Math.atan2(-c.x, -c.z)
  const pushing = c.sprint && length > 0.1
  const fast = pushing && p.energy > 0
  // Stamina is a fraction of this player's full sprint reserve.
  const drain = 1 / (p.chaser ? SPRINT_SECONDS : RUNNER_SPRINT_SECONDS)
  p.energy = clamp(p.energy + STEP * (pushing ? -drain : 0.165), 0, 1)
  if (p.energy < 1e-8) p.energy = 0
  if (c.jump && p.y === 0) p.vy = 6
  const regularSpeed = !p.chaser ? 5.2 : user ? 5.55 : 5.3
  const sprintSpeed = !p.chaser ? 6.8 : user ? 7.1 : 6.2
  const speed = fast ? sprintSpeed : regularSpeed
  p.moving = Math.min(1, length) * speed
  coast(p, STEP)
}

// Continue a known velocity without inventing any decisions or gameplay events.
export function coast(p: Player, seconds: number) {
  if (p.frozen || p.vault) return
  p.vy -= seconds * 17
  p.y = Math.max(0, p.y + p.vy * seconds)
  if (!p.y) p.vy = 0
  move(p, -Math.sin(p.yaw) * p.moving * seconds, -Math.cos(p.yaw) * p.moving * seconds)
}
const idle = { x: 0, z: 0, sprint: false, jump: false }

// Interpolate the last local step at display refresh rate. Store displacement
// so a network correction moves both ends of the step by the same amount.
export class LocalMotion {
  private dx = 0
  private dy = 0
  private dz = 0
  reset() {
    this.dx = this.dy = this.dz = 0
  }
  step(p: Player, command: Command) {
    const { x, y, z } = p
    movePlayer(p, command)
    this.dx = p.x - x
    this.dy = p.y - y
    this.dz = p.z - z
  }
  display(frame: Frame, id: number, lag: number): Frame {
    const p = frame.players[id]
    if (!p || frame.winner || p.frozen || !(this.dx || this.dy || this.dz)) return frame
    const remaining = 1 - lag / STEP
    const players = frame.players.slice()
    players[id] = {
      ...p,
      x: p.x - this.dx * remaining,
      y: Math.max(0, p.y - this.dy * remaining),
      z: p.z - this.dz * remaining,
    }
    return { ...frame, players }
  }
}

export class LocalHost implements Session {
  protected controlled: number
  get localId() {
    return this.controlled
  }
  private state: Frame
  private inputs = new Map<number, Command>()
  private targets = new Map<number, number>()
  private seed: number
  constructor(denner: number | number[] = 0, humans = [0], seed = 1234, teams: TeamSizes = DEFAULT_TEAMS) {
    this.controlled = humans[0] ?? 0
    this.state = initial(denner, teams)
    this.seed = seed
    for (const id of humans) {
      if (!this.state.players[id]) throw new RangeError('Invalid human seat')
      this.inputs.set(id, idle)
    }
  }
  private lag = 0
  private motion = new LocalMotion()
  display() {
    return this.motion.display(this.state, this.localId, this.lag)
  }
  advance(seconds: number) {
    this.lag += seconds
    while (this.lag >= STEP) {
      this.step()
      this.lag -= STEP
    }
  }
  read() {
    return this.state
  }
  send(id: number, input: Command) {
    if (this.inputs.has(id) && Number.isFinite(input.x + input.z)) this.inputs.set(id, input)
  }
  release(id: number) {
    if (id === this.localId || !this.inputs.delete(id)) return
    this.commands.delete(id)
    const p = this.state.players[id]
    if (p.frozen) p.call = 4
  }
  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  // One volunteer per ice crystal. Stick with a safe route until the tagger
  // closes in, a teammate starts thawing, or a Pani call takes priority.
  private planRescues() {
    const { players } = this.state
    const free = players.filter((p) => !p.chaser && !p.frozen && !this.inputs.has(p.id))
    const jobs = players.filter((p) => p.frozen && (dist(p, closestChaser(players, p)) > 3 || p.thaw))
    const assigned = new Set<number>()
    const candidates = []
    for (const friend of jobs) {
      if (
        players.some(
          (p) =>
            !p.chaser &&
            !p.frozen &&
            this.inputs.has(p.id) &&
            dist(p, friend) < 1.65 &&
            clear(p, friend, 0.025),
        )
      )
        continue
      // Avoid sending distant teammates back across a chaser's path.
      // Keep responding to humans and finish rescues already in progress.
      const guarded = dist(friend, closestChaser(players, friend))
      for (const p of free) {
        const distance = dist(p, friend)
        if (!friend.thaw && !this.inputs.has(friend.id) && distance > guarded + 5) continue
        if (dist(p, closestChaser(players, p)) < (distance < 1.65 ? 2.4 : 4)) continue
        const score =
          distance +
          (clear(p, friend) ? 0 : 2) -
          (friend.call ? (this.inputs.has(friend.id) ? 30 : 3) : 0) -
          (p.helping === friend.id ? 3 : 0) -
          (distance < 1.65 && friend.thaw ? 40 : 0)
        candidates.push({ p, friend, score })
      }
    }
    for (const p of free) p.helping = null
    for (const { p, friend } of candidates.sort((a, b) => a.score - b.score)) {
      if (p.helping !== null || assigned.has(friend.id)) continue
      p.helping = friend.id
      assigned.add(friend.id)
      if (assigned.size === 2) break
    }
  }
  private bot(p: Player): Command {
    const { players, tick } = this.state
    let goal: Point | undefined,
      sprint = false
    if (p.chaser) {
      // Favor different runners when several chasers have similar options.
      const taken = new Set([...this.targets].filter(([id]) => id !== p.id).map(([, id]) => id))
      const score = (a: Player) =>
        dist(p, a) +
        (clear(a, p) ? 0 : 1.5) +
        (a.id === this.targets.get(p.id) ? -2 : 0) +
        (taken.has(a.id) ? 4 : 0) +
        a.shield * 5
      const prey = players.filter((q) => !q.chaser && !q.frozen).sort((a, b) => score(a) - score(b))[0]
      if (!prey) return idle
      this.targets.set(p.id, prey.id)
      const gap = dist(prey, p)
      // Aim just ahead of a runner so a sharp turn can beat the intercept.
      const lead = Math.min(0.18, gap / 20) * prey.moving
      const intercept = {
        x: clamp(prey.x - Math.sin(prey.yaw) * lead, -X, X),
        z: clamp(prey.z - Math.cos(prey.yaw) * lead, -Z, Z),
      }
      goal = clear(prey, intercept) && clear(p, intercept) ? intercept : path(p, prey)
      // Commit to a short burst, then recover before sprinting again.
      const sprinting = this.commands.get(p.id)?.sprint
      sprint = gap < 4.5 && !prey.shield && p.energy >= (sprinting ? 0.925 : 0.99)
    } else {
      const friend = p.helping === null ? null : players[p.helping]
      if (friend?.frozen) {
        if (dist(friend, p) < 1.28 && clear(p, friend, 0.05)) return idle
        goal = path(p, friend)
      } else {
        const hunter = closestChaser(players, p)
        const d = dist(p, hunter)
        // Save short bursts for close pursuit, then recharge before trying again.
        const sprinting = this.commands.get(p.id)?.sprint
        sprint = d < 5 && p.energy >= (sprinting ? 0.65 : 0.99)
        const period = Math.floor(tick / 210)
        const wander = period * 1.91 + p.id * 2.39
        const angle = d < 9 ? Math.atan2(p.z - hunter.z, p.x - hunter.x) : wander
        let top = -Infinity
        for (let k = 0; k < 16; k++) {
          const a = angle + (k * Math.PI) / 8
          const c = { x: p.x + Math.cos(a) * 2.3, z: p.z + Math.sin(a) * 2.3 }
          if (Math.abs(c.x) > X - 0.3 || Math.abs(c.z) > Z - 0.3 || !clear(p, c)) continue
          const separation = players.reduce((v, q) => (q === p ? v : v + Math.max(0, 2 - dist(c, q))), 0)
          // Prefer a clear second stride and try to break line of sight on turns.
          const next = { x: c.x + Math.cos(a) * 1.7, z: c.z + Math.sin(a) * 1.7 }
          const escape =
            d < 8
              ? (clear(c, hunter, 0.08) ? 0 : 0.85) +
                (Math.abs(next.x) < X && Math.abs(next.z) < Z && clear(c, next) ? 0.76 : 0)
              : 0
          const s =
            escape +
            Math.cos(angle - a) * 2 +
            Math.cos(wander - a) * 0.63 +
            this.random() * 0.45 -
            separation -
            0.12 * (Math.max(0, Math.abs(c.x) - (X - 4)) + Math.max(0, Math.abs(c.z) - (Z - 4)))
          if (s > top) {
            top = s
            goal = c
          }
        }
      }
    }
    if (!goal) return idle
    // A lone runner has no chance of a rescue after the first tag.
    const pace = p.chaser && this.state.teams.runners === 1 ? 0.79 : 1
    const length = (dist(p, goal) || 1) / pace
    return { x: (goal.x - p.x) / length, z: (goal.z - p.z) / length, sprint, jump: false }
  }
  private commands = new Map<number, Command>()
  step() {
    const f = this.state
    if (f.winner) return
    f.tick++
    f.left = Math.max(0, DURATION - f.tick * STEP)
    // A solo player can take over a free teammate. Ownership changes, never
    // positions, immunity or stamina. Network seats cannot be taken over.
    const me = f.players[this.localId]
    if (this.inputs.size === 1 && me?.frozen && this.inputs.get(me.id)?.relay) {
      const score = (p: Player) =>
        dist(me, p) + (dist(closestChaser(f.players, p), p) < 3 ? 12 : 0) + (clear(me, p) ? 0 : 2)
      const next = f.players.filter((p) => !p.frozen && !p.chaser).sort((a, b) => score(a) - score(b))[0]
      if (next) {
        this.inputs.delete(me.id)
        this.controlled = next.id
        this.inputs.set(next.id, idle)
        next.helping = null
      }
    }
    if (f.tick % 10 === 1) this.planRescues()
    for (const p of f.players) {
      const user = this.inputs.get(p.id)
      // One-shot actions are consumed on the first host tick of a render frame.
      if (user?.relay || user?.jump) this.inputs.set(p.id, { ...user, relay: false, jump: false })
      if (p.frozen) {
        if (p.id === this.localId) this.motion.reset()
        if (user?.jump && !p.call) p.call = 4
        p.call = Math.max(0, p.call - STEP)
        continue
      }
      if (!user && (!this.commands.has(p.id) || (f.tick + p.id) % (p.chaser ? 16 : 10) === 0))
        this.commands.set(p.id, this.bot(p))
      const c = user ?? this.commands.get(p.id)!
      if (p.id === this.localId && user) this.motion.step(p, c)
      else movePlayer(p, c, !!user)
    }
    // Resolve every tag first. A runner caught on the same tick as a
    // rescue cannot save a teammate just because their roster ID is higher.
    for (const p of f.players) {
      if (p.chaser || p.frozen || p.shield) continue
      // Only one chaser gets credit. Break equal distances by seat order.
      let tagger: Player | undefined
      let range = 1.42
      for (const h of f.players) {
        if (!h.chaser) continue
        const gap = dist(p, h)
        if (gap >= range || !clear(p, h, p.vault || h.vault ? 0.37 : 0.025)) continue
        tagger = h
        range = gap
      }
      if (!tagger) continue
      p.frozen = true
      p.call = this.inputs.has(p.id) ? 0 : 4
      p.vault = null
      p.helping = null
      p.moving = p.y = p.vy = 0
      this.commands.delete(p.id)
      tagger.tags++
    }
    for (const p of f.players) {
      if (!p.frozen) continue
      let rescuer: Player | undefined
      for (const q of f.players) {
        if (q.chaser || q.frozen || dist(p, q) >= 1.65 || !clear(p, q, 0.025)) continue
        if (!rescuer || this.inputs.has(q.id)) rescuer = q
      }
      p.thaw = rescuer ? p.thaw + STEP / RESCUE_SECONDS : 0
      if (p.thaw >= 1 && rescuer) {
        p.frozen = false
        p.call = 0
        p.shield = 2.4
        p.thaw = 0
        rescuer.saves++
        for (const q of f.players) if (q.helping === p.id) q.helping = null
      }
    }
    const count = f.players.filter((p) => p.frozen).length
    f.peak = Math.max(f.peak, count)
    if (count === f.teams.runners) f.winner = 'Denner'
    else if (!f.left) f.winner = 'Runners'
  }
}
