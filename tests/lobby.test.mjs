import { test } from 'node:test'
import assert from 'node:assert/strict'
import { available, canStart, choose, validLobby, chaserSeats } from '../src/lobby.ts'
import { initial } from '../src/game.ts'
import { hasPublicRoute, readCode } from '../src/peer.ts'

function party() {
  return {
    teams: { chasers: 1, runners: 2 },
    members: [0, 1, 2].map((id) => ({ id, role: null, ready: false })),
  }
}
const role = (role) => ({ type: 'role', role })
const ready = { type: 'ready', ready: true }

test('only one player can claim the last spot and no peer can pick for someone else', () => {
  const lobby = party()
  assert.equal(choose(lobby, 1, { ...role('chaser'), id: 2 }), true)
  assert.equal(choose(lobby, 2, role('chaser')), false)
  assert.equal(lobby.members[2].role, null)
  assert.equal(available(lobby, 'chaser'), 0)
  assert.equal(choose(lobby, 1, role(null)), true)
  assert.equal(choose(lobby, 2, role('chaser')), true)
  assert.equal(choose(lobby, 1, role('invalid')), false)
  assert.equal(choose(lobby, 9, role('runner')), false)
})
test('players must pick before readying and unready before switching', () => {
  const lobby = party()
  assert.equal(choose(lobby, 0, ready), false)
  for (const m of lobby.members) {
    assert.equal(canStart(lobby), false)
    choose(lobby, m.id, role(m.id === 1 ? 'chaser' : 'runner'))
    choose(lobby, m.id, ready)
  }
  assert.equal(canStart(lobby), true)
  assert.equal(choose(lobby, 1, role(null)), false)
  assert.equal(choose(lobby, 1, { ...ready, ready: false }), true)
  assert.equal(canStart(lobby), false)
  assert.ok(choose(lobby, 1, role(null)))
  assert.ok(choose(lobby, 2, { ...ready, ready: false }))
  assert.ok(choose(lobby, 2, role('chaser')))
})
test('the host rejects incomplete and impossible rosters', () => {
  const lobby = party()
  assert.throws(() => chaserSeats(lobby))
  for (const patch of [
    { role: 'observer' },
    { id: 0 },
    { id: 3 },
    { ready: true },
    { ready: 'yes' },
    { id: 1.5 },
  ]) {
    const invalid = structuredClone(lobby)
    Object.assign(invalid.members[1], patch)
    assert.equal(validLobby(invalid), false)
  }
  lobby.members.forEach((m) => (m.role = 'chaser'))
  assert.equal(validLobby(lobby), false)
  assert.throws(() => initial([0, 0], { chasers: 2, runners: 1 }))
})
test('CPU fills each open role without reassigning humans after a departure', () => {
  for (let chasers = 1; chasers <= 4; chasers++)
    for (let runners = 1; runners <= 8; runners++) {
      const teams = { chasers, runners }
      const n = chasers + runners
      const members = [
        { id: 0, role: 'runner', ready: true },
        { id: n - 1, role: 'chaser', ready: true },
      ]
      const ids = chaserSeats({ teams, members })
      const { players } = initial(ids, teams)
      assert.equal(players[0].chaser, false)
      assert.equal(players[n - 1].chaser, true)
      assert.equal(players.filter((p) => p.chaser).length, chasers)
    }
})
test('STUN status distinguishes public candidates and rejects older invite versions', () => {
  assert.ok(hasPublicRoute('a=candidate:1 1 udp 1 203.0.113.1 50000 typ srflx raddr 0.0.0.0 rport 0'))
  assert.ok(!hasPublicRoute('a=candidate:1 1 udp 1 device.local 40000 typ host'))
  assert.throws(() => readCode('BP1-invite.old', 'invite'), /refresh/)
})
