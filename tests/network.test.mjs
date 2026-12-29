import test from 'node:test'
import assert from 'node:assert/strict'
import { HostedMatch, GuestMatch } from '../src/network.ts'
import { initial, STEP } from '../src/game.ts'
import { readCode, validLAN } from '../src/peer.ts'

const teams = { chasers: 1, runners: 2 }
const input = { x: 1, z: 0, sprint: true, jump: false, round: 2 }
function game() {
  return new HostedMatch(0, teams, [1, 2], 2, () => {})
}
test('peer input is bound to one seat and expires if it stops arriving', () => {
  const host = game()
  const [local, guest, other] = host.read().players
  host.receive(1, { ...input, id: 2 })
  host.advance(STEP * 50)
  assert.ok(guest.x > -3.65)
  assert.equal(local.x, 0)
  assert.equal(other.x, 3.5)
  assert.equal(guest.moving, 0)
  assert.equal(guest.energy, 1)
})
test('malformed inputs and commands from previous rounds are ignored', () => {
  const host = game()
  const p = host.read().players[1]
  for (const bad of [
    null,
    'hello',
    {},
    { ...input, x: NaN },
    { ...input, z: 1e10 },
    { ...input, jump: 1 },
    { ...input, round: 1 },
  ]) {
    host.receive(1, bad)
    host.advance(STEP)
    assert.equal(p.x, -3.65)
  }
})
test('jump and stop received between ticks preserve both actions', () => {
  const host = game()
  const p = host.read().players[1]
  host.receive(1, { ...input, jump: true })
  host.advance(STEP * 0.25)
  host.receive(1, { ...input, x: 0 })
  host.advance(STEP * 2)
  assert.ok(p.y > 0 && p.x > -3.65)
  assert.equal(p.moving, 0)
})
test('guest disconnect gives control to CPU and leaves the human host in place', () => {
  const host = game()
  const p = host.read().players[1]
  host.release(1)
  host.advance(STEP * 4)
  assert.ok(p.moving > 0)
  host.read().players[2].frozen = true
  host.release(2)
  assert.equal(host.read().players[2].call, 4)
})
test('guest sends commands with no seat or relay and renders only fresh matching frames', () => {
  const sent = []
  const guest = new GuestMatch(1, 0, teams, 2, (data) => sent.push(JSON.parse(data)))
  guest.send(2, { ...input, relay: true })
  guest.send(2, input)
  assert.deepEqual(sent, [input])
  const frame = initial(0, teams)
  frame.tick = 2
  frame.players[1].x += 1
  guest.receive(1, frame)
  guest.receive(2, { ...frame, players: [] })
  guest.receive(2, { ...frame, players: [null, null, null] })
  guest.advance(0.2)
  assert.equal(guest.read().tick, 0)
  guest.send(1, input)
  assert.equal(sent.length, 2)
  guest.receive(2, frame)
  guest.advance(STEP)
  assert.equal(guest.read().players[1].x, -3.15)
  guest.receive(2, { ...frame, tick: 1 })
  guest.advance(STEP)
  assert.equal(guest.read().tick, 2)
  assert.equal(guest.read().players[1].x, -2.65)
})
test('the last snapshot is sent immediately even between regular updates', () => {
  const frames = []
  const host = new HostedMatch(0, { chasers: 1, runners: 1 }, [1], 1, (f) => frames.push(structuredClone(f)))
  Object.assign(host.read().players[1], { x: 0, z: 10 })
  host.advance(STEP)
  host.advance(STEP)
  assert.equal(frames.length, 1)
  assert.equal(frames[0].winner, 'Denner')
})
test('only matched data-only invitations and private LAN addresses are accepted', () => {
  const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1\r\n'
  const key = 'a'.repeat(24)
  const code = 'BP1-reply.' + key + '.' + btoa(sdp)
  assert.equal(readCode(' ' + code + '\n', 'reply', key).sdp, sdp)
  assert.throws(() => readCode(code, 'invite'))
  assert.throws(() => readCode(code, 'reply', 'b'.repeat(24)))
  assert.throws(() => readCode('BP1-reply.' + key + '.' + btoa(sdp + 'm=audio 9'), 'reply'))
  assert.ok(validLAN('192.168.1.42'))
  for (const ip of ['203.0.113.12', '10.2.3.999', '192.168.1.1\r\n', 'example.com']) assert.ok(!validLAN(ip))
})
