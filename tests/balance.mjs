import { LocalHost, dist, clear, DURATION, DEFAULT_TEAMS } from '../src/game.ts'

// Compare the same 40 seeds. The chase script has perfect knowledge of positions
// but no path planner. Its win rate is a tuning probe, not a human difficulty estimate.
function chase(host) {
  const { players } = host.read()
  const me = players[0]
  const score = (p) => dist(me, p) + p.shield * 5 + (clear(me, p) ? 0 : 2)
  const goal = players.filter((p) => !p.chaser && !p.frozen).sort((a, b) => score(a) - score(b))[0]
  const gap = dist(me, goal) || 1
  host.send(0, {
    x: (goal.x - me.x) / gap,
    z: (goal.z - me.z) / gap,
    sprint: gap < 4 && me.energy > 0.05,
    jump: false,
  })
}
for (const strategy of ['CPU', 'Chase']) {
  let wins = 0,
    time = 0,
    tags = 0
  const cpu = strategy === 'CPU'
  for (let i = 0; i < 40; i++) {
    const host = cpu
      ? new LocalHost(i % (DEFAULT_TEAMS.chasers + DEFAULT_TEAMS.runners), [], i)
      : new LocalHost(0, [0], i)
    const f = host.read()
    while (!f.winner) {
      if (!cpu && f.tick % 6 === 0) chase(host)
      host.step()
    }
    wins += Number(f.winner === 'Denner')
    time += DURATION - f.left
    tags += f.players.reduce((sum, p) => sum + p.tags, 0)
  }
  console.log({ strategy, dennerWins: wins, rounds: 40, averageDuration: time / 40, averageTags: tags / 40 })
}
