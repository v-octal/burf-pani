import { LocalHost, dist, clear, DURATION, DEFAULT_TEAMS, X, Z, STEP } from '../src/game.ts'

// Compare the same 40 seeds. The chase script has perfect knowledge of positions
// but no path planner. Its win rate is a tuning probe, not a human difficulty estimate.
function chase(host) {
  const { players } = host.read()
  const me = players.find((p) => p.chaser)
  const score = (p) => dist(me, p) + p.shield * 5 + (clear(me, p) ? 0 : 2)
  const goal = players.filter((p) => !p.chaser && !p.frozen).sort((a, b) => score(a) - score(b))[0]
  const gap = dist(me, goal) || 1
  host.send(me.id, {
    x: (goal.x - me.x) / gap,
    z: (goal.z - me.z) / gap,
    sprint: gap < 4 && me.energy > 0.05,
    jump: false,
  })
}

// Eight-way movement at four decisions per second. Stay clear of walls,
// keep moving away from the chaser, and call for help when caught.
function run(host, seed) {
  const { players, tick } = host.read()
  const p = players[0],
    h = players.find((q) => q.chaser)
  if (p.frozen) {
    host.send(0, { x: 0, z: 0, jump: !p.call, sprint: false })
    return
  }
  let best = -Infinity
  for (let dir = 0; dir < 8; dir++) {
    const a = (dir * Math.PI) / 4
    const x = Math.cos(a),
      z = Math.sin(a)
    const end = { x: p.x + x * 3, z: p.z + z * 3 }
    if (Math.abs(end.x) > X || Math.abs(end.z) > Z || !clear(p, end)) continue
    const score =
      dist(end, h) +
      0.8 * Math.sin(seed + tick / 180 + dir) -
      Math.max(0, 3 - Math.min(X - Math.abs(end.x), Z - Math.abs(end.z)))
    if (score > best) {
      best = score
      host.send(0, { x, z, jump: false, sprint: dist(p, h) < 5 && p.energy > 0.08 })
    }
  }
}
const total = DEFAULT_TEAMS.chasers + DEFAULT_TEAMS.runners
const scenarios = [
  { strategy: 'CPU', create: (seed) => new LocalHost(seed % total, [], seed) },
  { strategy: 'Chase', create: (seed) => new LocalHost(0, [0], seed), chaser: true },
  { strategy: 'Run', create: (seed) => new LocalHost(3, [0], seed), runner: true },
  {
    strategy: 'Duel',
    create: (seed) => new LocalHost(1, [0], seed, { chasers: 1, runners: 1 }),
    runner: true,
  },
  { strategy: 'Run vs chase', create: (seed) => new LocalHost(3, [0, 3], seed), runner: true, chaser: true },
]
for (const { strategy, create, runner, chaser } of scenarios) {
  let wins = 0,
    time = 0,
    tags = 0,
    first = 0
  for (let i = 0; i < 40; i++) {
    const host = create(i)
    const f = host.read()
    let caught = DURATION
    while (!f.winner) {
      if (chaser && f.tick % 6 === 0) chase(host)
      if (runner && f.tick % 15 === 0) run(host, i)
      host.step()
      if (f.players[0].frozen) caught = Math.min(caught, f.tick * STEP)
    }
    first += caught
    wins += Number(f.winner === 'Denner')
    time += DURATION - f.left
    tags += f.players.reduce((sum, p) => sum + p.tags, 0)
  }
  console.log({
    strategy,
    dennerWins: wins,
    rounds: 40,
    averageDuration: time / 40,
    averageTags: tags / 40,
    ...(runner && { averageFirstTagOrBell: first / 40 }),
  })
}
