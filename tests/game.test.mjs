import test from 'node:test'
import assert from 'node:assert/strict'
import { LocalHost, STEP, DURATION, blocks, X, Z, clear, props, planVault } from '../src/game.ts'

const ids = [0, 1, 2, 3, 4, 5]
const advance = (host, seconds) => {
  for (let i = 0; i < seconds / STEP; i++) host.step()
}
const at = (host, id, x, z) => Object.assign(host.read().players[id], { x, z })
const north = { x: 0, z: -1, sprint: false, jump: false }
test('the Denner freezes on contact, teammates thaw after sustained contact, then immunity expires', () => {
  const host = new LocalHost(0, ids),
    [hunter, runner, friend] = host.read().players
  at(host, 0, 0, 10)
  at(host, 1, 0, 9)
  host.step()
  assert.equal(runner.frozen, true)
  host.send(1, north)
  advance(host, 0.5)
  assert.equal(runner.z, 9)
  host.send(1, { ...north, z: 0 })
  at(host, 2, 0, 7.5)
  advance(host, 0.4)
  assert.ok(runner.thaw > 0 && runner.thaw < 1)
  at(host, 2, 0, 6)
  host.step()
  assert.equal(runner.thaw, 0)
  at(host, 2, 0, 7.5)
  advance(host, 1)
  assert.equal(friend.saves, 1)
  assert.equal(runner.frozen, false)
  at(host, 2, 0, 6)
  advance(host, 2.5)
  assert.equal(runner.frozen, true)
  assert.equal(hunter.tags, 2)
})
test('all frozen ends the match, frames remain stable after victory', () => {
  const host = new LocalHost(0, ids)
  assert.equal(host.read().players.length, 6)
  at(host, 0, 0, 10)
  ids.slice(1).forEach((i) => at(host, i, 0, 9))
  host.step()
  advance(host, 2)
  assert.equal(host.read().winner, 'Denner')
  assert.equal(host.read().tick, 1)
})
test('survival awards the round to runners', () => {
  const host = new LocalHost(3, ids)
  assert.equal(host.read().left, 180)
  advance(host, DURATION - 1)
  assert.equal(host.read().winner, null)
  assert.equal(host.read().left, 1)
  advance(host, 1)
  assert.equal(host.read().winner, 'Runners')
  assert.equal(host.read().left, 0)
})
test('host accepts simultaneous inputs, limits speed and blocks props', () => {
  const host = new LocalHost(0, ids)
  at(host, 0, -6, 11)
  host.send(0, north)
  host.send(1, { ...north, x: 100, z: 0, jump: true, sprint: true })
  host.send(1, { ...north, x: NaN })
  advance(host, 0.4)
  const [a, b] = host.read().players
  assert.ok(a.z > 9.4 && a.z < 9.6)
  assert.ok(Math.abs(b.x - (-3.65 + 6.8 * 0.4)) < 1e-6 && b.y > 0 && b.energy < 1)
  assert.doesNotThrow(() => JSON.stringify(host.read()))
})
test('bot matches repeat with the same seed, respecting the arena bounds', () => {
  const a = new LocalHost(3, [], 27),
    b = new LocalHost(3, [], 27)
  while (!a.read().winner) {
    a.step()
    b.step()
    for (const p of a.read().players) {
      assert.ok(Math.abs(p.x) <= X && Math.abs(p.z) <= Z)
      assert.ok(!blocks.some((o) => Math.abs(p.x - o.x) < o.a + 0.35 && Math.abs(p.z - o.z) < o.b + 0.35))
    }
  }
  assert.deepEqual(b.read(), a.read())
  assert.ok(a.read().players[3].tags > 0)
})
test('a frozen human can signal the team without moving or self-thawing', () => {
  const host = new LocalHost(1, ids)
  at(host, 0, 0, 10)
  at(host, 1, 0, 9)
  host.step()
  host.send(0, { ...north, jump: true })
  host.advance(0.25)
  const me = host.read().players[0]
  assert.ok(me.call > 0)
  assert.equal(me.y, 0)
  assert.equal(me.z, 10)
  assert.equal(me.frozen, true)
  host.send(0, north)
  host.advance(4)
  assert.equal(me.call, 0)
})
test('commands and frames survive a JSON round trip and the host owns CPU slots', () => {
  const left = new LocalHost(0, [0, 3], 10)
  const right = new LocalHost(0, [0, 3], 10)
  for (let i = 0; i < 40; i++) {
    left.send(0, north)
    right.send(0, JSON.parse(JSON.stringify(north)))
    left.send(3, { ...north, x: -1 })
    right.send(3, { ...north, x: -1 })
    right.send(2, { ...north, x: 1 })
    left.advance(1 / 30)
    right.advance(1 / 60)
    right.advance(1 / 60)
    assert.deepEqual(JSON.parse(JSON.stringify(left.read())), JSON.parse(JSON.stringify(right.read())))
  }
})

test('sprint lasts six seconds, drains only while moving and recovers on release', () => {
  const host = new LocalHost(0, ids)
  const p = host.read().players[0]
  host.send(0, { ...north, z: 0, sprint: true })
  advance(host, 1)
  assert.equal(p.energy, 1)
  for (let i = 0; i < 6; i++) {
    host.send(0, { ...north, x: i % 2 ? -1 : 1, z: 0, sprint: true })
    advance(host, 1)
    assert.ok(Math.abs(p.energy - (5 - i) / 6) < 1e-6)
    assert.ok(p.moving > 7)
  }
  host.step()
  assert.ok(p.moving < 6)
  host.send(0, { ...north, z: 0 })
  advance(host, 2)
  assert.ok(p.energy > 0.3)
})
test('a CPU runner calls on freeze and contact duration stays the same', () => {
  const host = new LocalHost(0, [0, 2, 3, 4, 5])
  at(host, 0, 0, 10)
  const ice = at(host, 1, 0, 9)
  host.step()
  assert.ok(ice.frozen && ice.call > 0)
  at(host, 0, 0, 14)
  at(host, 2, 0, 8)
  advance(host, 0.6)
  assert.ok(ice.frozen && ice.thaw > 0.5)
  advance(host, 0.4)
  assert.ok(!ice.frozen && !ice.call)
})
test('running through ice does not rescue a teammate', () => {
  const host = new LocalHost(3, ids)
  at(host, 0, 0, 10)
  const ice = at(host, 1, 0, 7)
  ice.frozen = true
  host.send(0, { ...north, sprint: true })
  advance(host, 1)
  assert.ok(ice.frozen && !ice.thaw)
  assert.equal(host.read().players[0].saves, 0)
})
test('a tag beats a simultaneous rescue regardless of roster order', () => {
  for (const [ice, helper] of [
    [1, 2],
    [2, 1],
  ]) {
    const host = new LocalHost(0, ids)
    at(host, 0, 0, 10)
    Object.assign(at(host, ice, 0, 8), { frozen: true, thaw: 0.999 })
    at(host, helper, 0, 9)
    host.step()
    assert.equal(host.read().peak, 2)
    assert.equal(host.read().players[helper].saves, 0)
  }
})
test('solo swaps leave ice in place and never take over another human seat', () => {
  for (const humans of [[0], [0, 1]]) {
    const host = new LocalHost(3, humans)
    at(host, 0, 0, 10)
    const original = host.read().players[0]
    original.frozen = true
    const friend = at(host, 1, 0, 6)
    host.send(0, { ...north, relay: true })
    host.step()
    assert.equal(host.localId, humans.length === 1 ? 1 : 0)
    assert.equal(friend.z, 6)
    assert.ok(original.frozen && original.z === 10)
    if (humans.length === 1) {
      host.send(1, { ...north, z: 1 })
      advance(host, 0.5)
      host.send(1, { ...north, z: 0 })
      advance(host, 1)
      assert.equal(friend.saves, 1)
      assert.ok(!original.frozen)
    }
  }
})
test('vaults cross a bench in either direction and end outside the collider', () => {
  for (const dir of [-1, 1]) {
    const host = new LocalHost(0, ids)
    const p = at(host, 0, -6, 8.6 - dir * 1.7)
    host.send(0, { ...north, z: dir, jump: true })
    host.step()
    host.send(0, { ...north, z: 0 })
    advance(host, 0.25)
    assert.ok(p.vault && p.y > 1.35 && p.energy < 1)
    advance(host, 0.4)
    assert.ok(!p.vault && !p.y && (p.z - 8.6) * dir > 1.5)
  }
})
test('a runner cannot be frozen inside a bench while vaulting', () => {
  const host = new LocalHost(3, ids)
  const me = at(host, 0, -6, 10)
  at(host, 3, -6, 7.7)
  host.send(0, { ...north, jump: true })
  advance(host, 0.3)
  assert.ok(!me.frozen && me.vault)
  advance(host, 0.3)
  assert.ok(me.frozen && !me.vault && me.z < 7.71)
})

test('crate crossings clear both heights and land outside the stack from all four sides', () => {
  for (const axis of ['x', 'z'])
    for (const direction of [-1, 1])
      for (const low of [true, false]) {
        const host = new LocalHost(0, ids)
        const p = at(host, 0, -1 - (axis === 'z' && low ? 0.85 : 0), -9)
        p[axis] -= direction * 2.1
        host.send(0, { ...north, z: 0, [axis]: direction, jump: true })
        host.step()
        const v = p.vault
        assert.equal(v.kind, 'boxes')
        assert.equal(v.axis, axis)
        assert.equal(v.height, axis === 'z' && low ? 1.04 : 2.08)
        host.send(0, { ...north, z: 0 })
        while (v.tick < Math.floor(v.duration / 2)) host.step()
        assert.ok(p.y > v.height - 0.02)
        while (p.vault) host.step()
        assert.ok(Math.abs(p[axis] - v.to) < 0.001 && p.y === 0)
        assert.ok(!blocks.some((o) => Math.abs(o.x - p.x) < o.a + 0.37 && Math.abs(o.z - p.z) < o.b + 0.37))
      }
})
test('vaults require stamina, an approach and a supported obstacle', () => {
  for (const [x, z, energy, dir] of [
    [-1, -7, 0.05, -1],
    [-6, 10, 1, 1],
    [-9.5, -3.6, 1, -1],
  ]) {
    const host = new LocalHost(0, ids)
    const p = at(host, 0, x, z)
    p.energy = energy
    host.send(0, { ...north, z: dir, jump: true })
    host.step()
    assert.ok(!p.vault && p.y > 0)
  }
})

test('a human call reaches teammate snapshots and a CPU responds when safe', () => {
  const host = new LocalHost(3, [0, 2, 3])
  const me = at(host, 0, 0, 10)
  me.frozen = true
  at(host, 1, 0, 5)
  host.send(0, { ...north, jump: true })
  advance(host, 0.25)
  const snapshot = JSON.parse(JSON.stringify(host.read()))
  assert.ok(snapshot.players[0].call > 0)
  assert.equal(snapshot.players[1].helping, 0)
  assert.equal(snapshot.players[2].helping, null)
  advance(host, 2)
  assert.ok(!me.frozen && !me.call && me.shield > 0)
  assert.equal(host.read().players[1].saves, 1)
})
test('a human teammate chooses to answer a call with a full contact rescue', () => {
  const host = new LocalHost(3, ids)
  const [me, friend] = host.read().players
  at(host, 0, 0, 10)
  me.frozen = true
  at(host, 1, 0, 7)
  host.send(0, { ...north, jump: true })
  advance(host, 0.5)
  assert.equal(friend.z, 7)
  host.send(1, { ...north, z: 1 })
  advance(host, 0.4)
  host.send(1, { ...north, z: 0 })
  advance(host, 0.5)
  assert.ok(me.frozen && me.thaw > 0)
  advance(host, 0.5)
  assert.equal(friend.saves, 1)
  assert.equal(me.call, 0)
})

test('runner reserve lasts three seconds and empties twice as fast as the chaser reserve', () => {
  const host = new LocalHost(0, ids)
  const runner = at(host, 1, -11, 23)
  const chaser = at(host, 0, -11, -23)
  for (const id of [0, 1]) host.send(id, { ...north, x: 1, z: 0, sprint: true })
  for (let i = 1; i <= 180; i++) {
    host.step()
    assert.equal(runner.moving, 6.8)
    assert.equal(chaser.moving, 7.1)
    assert.ok(Math.abs(runner.energy - (1 - i / 180)) < 1e-6)
    assert.ok(Math.abs(chaser.energy - (1 - i / 360)) < 1e-6)
  }
  host.step()
  assert.equal(runner.moving, 5.2)
  assert.equal(chaser.moving, 7.1)
  assert.equal(runner.energy, 0)
  host.send(1, { ...north, z: 0 })
  advance(host, 1)
  assert.ok(runner.energy > 0)
})

test('CPU runners use sprint stamina to evade a nearby chaser', () => {
  const host = new LocalHost(0, [0, 2, 3, 4, 5])
  const runner = at(host, 1, 0, 12)
  host.step()
  assert.ok(runner.moving > 5.2 && runner.energy < 1)
  advance(host, 2)
  assert.ok(runner.moving <= 5.2 && runner.energy > 0)
})

test('all team sizes support both player roles and finish with the correct win condition', () => {
  for (let chasers = 1; chasers <= 4; chasers++) {
    for (let runners = 1; runners <= 8; runners++) {
      const total = chasers + runners
      for (const lead of [0, Math.min(3, total - 1)]) {
        const host = new LocalHost(lead, [], 13, { chasers, runners })
        const f = host.read()
        assert.equal(f.players[0].chaser, lead === 0)
        assert.equal(f.players.filter((p) => p.chaser).length, chasers)
        assert.equal(f.players.length, total)
        assert.ok(
          f.players.every(
            (p) => !blocks.some((o) => Math.abs(o.x - p.x) < o.a + 0.37 && Math.abs(o.z - p.z) < o.b + 0.37),
          ),
        )
        while (!f.winner && f.tick < DURATION / STEP) host.step()
        assert.ok(f.winner)
        assert.ok(f.players.every((p) => (p.chaser ? !p.frozen && !p.saves : !p.tags)))
        assert.equal(f.players.filter((p) => p.frozen).length === runners, f.winner === 'Denner')
        if (f.winner === 'Runners') assert.equal(f.left, 0)
      }
    }
  }
})
test('chasers share the win but cannot tag teammates, thaw runners or double-count a tag', () => {
  const host = new LocalHost(0, [0, 1, 2, 3], 15, { chasers: 2, runners: 2 })
  at(host, 0, 0, 10)
  const [a, first, last, b] = host.read().players
  at(host, 3, 0, 9.5)
  at(host, 0, 0, 10)
  at(host, 1, 0, 9)
  host.step()
  assert.equal(b.tags, 1)
  assert.equal(a.tags, 0)
  assert.ok(first.frozen && !b.frozen && !a.frozen)
  advance(host, 1)
  assert.equal(first.thaw, 0)
  assert.equal(host.read().winner, null)
  at(host, 2, 0, 11)
  host.step()
  assert.equal(a.tags, 1)
  assert.ok(last.frozen)
  assert.equal(host.read().winner, 'Denner')
  assert.equal(host.read().peak, 2)
})
test('a solo runner never swaps onto the chasing team', () => {
  const host = new LocalHost(1, [0], 1, { chasers: 3, runners: 2 })
  host.read().players[0].frozen = true
  at(host, 1, 0, 10)
  host.send(0, { ...north, relay: true })
  host.step()
  assert.equal(host.localId, 2)
})
test('invalid team sizes are rejected', () => {
  for (const [chasers, runners] of [
    [0, 1],
    [1, 0],
    [5, 1],
    [1, 9],
    [1.5, 2],
    [2, NaN],
  ]) {
    assert.throws(() => new LocalHost(0, [0], 1, { chasers, runners }), RangeError)
  }
})

test('the enlarged courtyard has a clear perimeter lane and two-way vault landings', () => {
  const host = new LocalHost(3, ids)
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ].map(([x, z]) => ({ x: x * (X - 1), z: z * (Z - 1) }))
  corners.forEach((corner, i) => assert.ok(clear(corner, corners[(i + 1) % 4])))
  for (const [kind, x, z, , depth] of props) {
    if (kind !== 'bench' && kind !== 'boxes') continue
    for (const dir of [-1, 1]) {
      const p = at(host, 0, x, z - dir * (depth / 2 + 1))
      assert.ok(clear(p, p))
      const vault = planVault(p, 0, dir)
      assert.equal(vault?.centre, z)
      assert.ok(Math.abs(vault.to) < Z && clear({ x, z: vault.to }, { x, z: vault.to }))
    }
  }
  const p = at(host, 0, X - 1, Z - 1)
  host.send(0, { ...north, x: 1, z: 1 })
  advance(host, 1)
  assert.deepEqual([p.x, p.z], [X, Z])
})

test('human chasers close the gap at normal speed and tag within 1.42 units', () => {
  const host = new LocalHost(0, ids)
  const hunter = at(host, 0, 0, 10)
  const runner = at(host, 1, 0, 8.57)
  host.send(0, north)
  host.send(1, north)
  host.step()
  assert.equal(hunter.moving, 5.55)
  assert.equal(runner.moving, 5.2)
  assert.ok(!runner.frozen)
  host.step()
  assert.ok(runner.frozen)
})

test('a CPU chaser has to recover between short sprints', () => {
  const host = new LocalHost(0, ids.slice(1))
  const hunter = host.read().players[0]
  // Keep the same short gap while timing the chaser's decisions.
  const speeds = []
  for (let i = 0; i < 120; i++) {
    at(host, 0, 0, 10)
    at(host, 1, 0, 6.5)
    host.step()
    speeds.push(hunter.moving)
  }
  assert.ok(speeds[0] > 6)
  assert.ok(speeds.slice(35, 63).every((speed) => speed < 6))
  assert.ok(speeds.slice(64).some((speed) => speed > 6))
})

test('a distant CPU avoids a guarded rescue but still answers a human Pani call', () => {
  const host = new LocalHost(0, [0, 2], 13, { chasers: 1, runners: 3 })
  at(host, 0, 0, 10)
  const friend = at(host, 1, 0, -8)
  const human = at(host, 2, 0, 5)
  const bot = at(host, 3, 1, 5)
  bot.frozen = true
  host.step()
  assert.equal(friend.helping, null)
  human.frozen = true
  host.send(2, { ...north, jump: true })
  advance(host, 0.2)
  assert.ok(human.call > 0)
  assert.equal(friend.helping, 2)
})
