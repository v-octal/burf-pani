import test from 'node:test'
import assert from 'node:assert/strict'
import { HostedMatch, GuestMatch, packState } from '../src/network.ts'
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
  assert.ok(guest.energy < 1 && guest.energy > 0.75)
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
test('legacy guest sends commands with no seat or relay and renders only fresh matching frames', () => {
  const sent = []
  const guest = new GuestMatch(1, 0, teams, 2, (data) => sent.push(JSON.parse(data)), false)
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
  Object.assign(host.read().players[1], { x: 0, z: host.read().players[0].z })
  host.advance(STEP)
  host.advance(STEP)
  assert.equal(frames.length, 1)
  assert.equal(frames[0].winner, 'Denner')
})
test('only matched data-only invitations and private LAN addresses are accepted', () => {
  const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1\r\n'
  const key = 'a'.repeat(24)
  const code = 'BP2-reply.' + key + '.' + btoa(sdp)
  assert.equal(readCode(' ' + code + '\n', 'reply', key).sdp, sdp)
  assert.throws(() => readCode(code, 'invite'))
  assert.throws(() => readCode(code, 'reply', 'b'.repeat(24)))
  assert.throws(() => readCode('BP2-reply.' + key + '.' + btoa(sdp + 'm=audio 9'), 'reply'))
  assert.ok(validLAN('192.168.1.42'))
  for (const ip of ['203.0.113.12', '10.2.3.999', '192.168.1.1\r\n', 'example.com']) assert.ok(!validLAN(ip))
})

test('guest moves on the first local tick and converges after 200 ms round trip, loss and reordering', () => {
  const seven = { chasers: 1, runners: 6 }
  const queue = new Map()
  let tick = 0
  function schedule(seq, deliver) {
    if (seq % 10 === 0) return
    const due = tick + 6 + (seq % 4 ? 0 : 4)
    if (!queue.has(due)) queue.set(due, [])
    queue.get(due).push(deliver)
  }
  let upstream = 0,
    downstream = 0,
    compact = 0,
    full = 0
  const guest = new GuestMatch(1, 0, seven, 2, (packet) => {
    schedule(++upstream, () => host.receive(1, JSON.parse(packet)))
  })
  const host = new HostedMatch(0, seven, [1], 2, (frame, ack) => {
    const data = packState(2, frame, ack)
    compact += data.length
    full += JSON.stringify({ type: 'state', round: 2, frame }).length
    schedule(++downstream, () => guest.receiveMotion(JSON.parse(data)))
  })
  let previous = guest.read().players[1].x
  for (; tick < 180; tick++) {
    for (const deliver of queue.get(tick) ?? []) deliver()
    guest.send(1, { ...input, x: tick >= 24 && tick < 75 ? 1 : 0 })
    guest.advance(STEP)
    host.advance(STEP)
    const x = guest.read().players[1].x
    if (tick === 24) {
      assert.ok(x > previous)
      assert.equal(host.read().players[1].x, -3.65)
    }
    if (tick >= 24 && tick < 75) assert.ok(x > previous && x - previous < 0.2)
    previous = x
  }
  assert.ok(compact < full * 0.35)
  assert.ok(guest.responseMs >= 180)
  assert.ok(Math.abs(host.read().players[1].x - previous) < 0.001)
  assert.ok(!guest.stalled)
})

test('predicted jump survives a short tap, duplicate delivery and a reordered stop', () => {
  const packets = []
  const guest = new GuestMatch(1, 0, teams, 2, (data, transient) =>
    packets.push([JSON.parse(data), transient]),
  )
  guest.send(1, { ...input, jump: true })
  guest.advance(STEP / 2)
  guest.send(1, { ...input, x: 0 })
  guest.advance(STEP / 2)
  assert.ok(guest.read().players[1].y > 0)
  guest.advance(STEP)
  assert.deepEqual(
    packets.map(([, fast]) => fast),
    [true, false, true],
  )
  const host = game()
  host.receive(1, packets[2][0])
  host.receive(1, packets[0][0])
  host.advance(STEP)
  const p = host.read().players[1],
    x = p.x
  assert.ok(p.y > 0)
  host.advance(0.73)
  host.receive(1, packets[1][0])
  host.advance(STEP)
  assert.equal(p.x, x)
  assert.equal(p.y, 0)
})

test('guest predicts vault collisions, never predicts a rescue and accepts authoritative freezes and scores', () => {
  const guest = new GuestMatch(1, 0, teams, 2, () => {})
  const frame = initial(0, teams)
  const p = frame.players[1]
  p.z = 1
  frame.tick = 2
  guest.receiveMotion(JSON.parse(packState(2, frame, [])))
  guest.send(1, { ...input, x: 0, z: -1, jump: true })
  guest.advance(STEP)
  assert.equal(guest.read().players[1].vault.kind, 'bench')
  assert.equal(p.vault, null)
  Object.assign(p, { x: -3.3, z: 1.2, frozen: true, thaw: 0.95 })
  frame.tick = 4
  guest.receiveMotion(JSON.parse(packState(2, frame, [null, [1, 0]])))
  guest.advance(STEP * 5)
  assert.equal(guest.read().players[1].z, 1.2)
  assert.equal(guest.read().players[1].vault, null)
  assert.ok(guest.read().players[1].frozen)
  guest.advance(1)
  assert.ok(guest.stalled)
  frame.tick = 8
  frame.winner = 'Denner'
  frame.players[2].frozen = true
  guest.receive(2, frame)
  guest.receiveMotion(JSON.parse(packState(2, { ...frame, tick: 10 }, [])))
  guest.advance(STEP)
  assert.equal(guest.read().winner, 'Denner')
  assert.equal(guest.read().tick, 8)
})

test('compact updates reject corrupt data, stale rounds and invalid acknowledgements', () => {
  const guest = new GuestMatch(1, 0, teams, 2, () => {})
  const packet = JSON.parse(packState(2, { ...initial(0, teams), tick: 2 }, []))
  const badVault = structuredClone(packet)
  badVault.players[1][14] = { tick: 0, duration: 1, axis: 'id' }
  for (const wrong of [
    badVault,
    { ...packet, round: 3 },
    { ...packet, players: [1, 2, 3] },
    { ...packet, ack: [null, [40, 0]] },
  ]) {
    guest.receiveMotion(wrong)
    guest.advance(STEP)
    assert.equal(guest.read().tick, 0)
  }
})

test('bursty delivery keeps two straight runs continuous and bounded', () => {
  const queue = []
  const seven = { chasers: 1, runners: 6 }
  let tick = 0,
    seed = 331
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  function schedule(deliver) {
    if (random() < 0.08) return
    const due = tick + 4 + Math.floor(random() * 6) + (tick % 39 < 9 ? 8 : 0)
    ;(queue[due] ??= []).push(deliver)
  }
  const guest = new GuestMatch(1, 0, seven, 1, (data) => schedule(() => host.receive(1, JSON.parse(data))))
  const host = new HostedMatch(0, seven, [1, 2], 1, (frame, ack) => {
    const packet = JSON.parse(packState(1, frame, ack))
    schedule(() => guest.receiveMotion(packet))
  })
  let previous = guest.read()
  for (; tick < 110; tick++) {
    for (const f of queue[tick] ?? []) f()
    const command = { x: 1, z: 0, sprint: false, jump: false }
    guest.send(1, command)
    guest.advance(STEP)
    host.send(2, command)
    host.advance(STEP)
    // After warmup and before reaching the cart.
    if (tick >= 25 && tick < 95)
      for (const i of [1, 2]) {
        const speed = (guest.read().players[i].x - previous.players[i].x) / STEP
        assert.ok(speed > 3 && speed < 7, 'runner ' + i + ' speed ' + speed + ' at tick ' + tick)
      }
    previous = guest.read()
  }
  assert.ok(guest.updatesPerSecond > 0)
})
test('remote extrapolation stops during an outage and never crosses a bench', () => {
  const guest = new GuestMatch(1, 0, teams, 2, () => {})
  const frame = initial(0, teams)
  Object.assign(frame.players[0], { x: 0, z: 10, moving: 5.55, yaw: 0 })
  Object.assign(frame.players[2], { x: -3.3, z: 0.4, moving: 5.2, yaw: 0 })
  frame.tick = 2
  guest.receiveMotion(JSON.parse(packState(2, frame, [])))
  for (let i = 0; i < 120; i++) guest.advance(STEP)
  assert.ok(guest.stalled)
  assert.ok(guest.read().players[0].z >= 10 - 5.55 * 10 * STEP - 0.001)
  assert.ok(guest.read().players[2].z >= 0.294)
  assert.equal(guest.read().tick, 2)
})

test('server owns all seats, accepts input from the creator and can replace them with a bot', () => {
  const host = new HostedMatch([0], teams, [1], 1, () => {}, true)
  assert.equal(host.localId, -1)
  const [creator, guest] = host.read().players
  host.receive(0, { ...input, round: 1, seq: 1, id: 1 })
  host.advance(STEP * 3)
  assert.ok(creator.x > 0)
  assert.equal(guest.x, -3.65)
  host.release(0)
  const prev = creator.z
  host.advance(STEP * 10)
  assert.notEqual(creator.z, prev)
  assert.equal(guest.x, -3.65)
})

test('direct hosts still reject network commands targeting seat zero', () => {
  const host = game()
  host.receive(0, input)
  host.advance(STEP * 3)
  assert.equal(host.read().players[0].x, 0)
})

test('online rooms throttle small analog changes, send stops immediately and send jumps once', () => {
  const packets = []
  const guest = new GuestMatch(0, 0, teams, 1, (raw) => packets.push(JSON.parse(raw)), 'websocket')
  for (let i = 0; i < 60; i++) {
    guest.send(0, { x: Math.cos(i / 60), z: Math.sin(i / 60), sprint: false, jump: false })
    guest.advance(STEP)
  }
  assert.equal(packets.length, 20)
  guest.send(0, { x: 0, z: 0, sprint: false, jump: false })
  guest.advance(STEP)
  assert.equal(packets.at(-1).seq, 61)
  guest.send(0, { x: 0, z: 0, sprint: false, jump: true })
  guest.advance(STEP)
  assert.equal(packets.filter((p) => p.jump).length, 1)
})

test('a delayed acknowledgement cannot roll back a turn, a jump or a stop between ticks', () => {
  const guest = new GuestMatch(0, 0, teams, 2, () => {}, 'websocket')
  guest.send(0, input)
  guest.advance(STEP)
  guest.send(0, { ...input, x: -1, jump: true })
  guest.advance(STEP)
  const host = game()
  host.send(0, input)
  host.advance(2 * STEP)
  guest.receiveMotion(JSON.parse(packState(2, host.read(), [[1, 1]])))
  guest.advance(STEP / 2)
  const turned = guest.display().players[0]
  assert.ok(turned.yaw > 0 && turned.vy > 0)
  guest.send(0, { ...input, x: 0 })
  guest.advance(STEP / 2)
  host.advance(2 * STEP)
  guest.receiveMotion(JSON.parse(packState(2, host.read(), [[1, 3]])))
  guest.advance(STEP / 2)
  const stopped = guest.display().players[0]
  assert.equal(stopped.moving, 0)
  assert.ok(stopped.yaw > 0 && stopped.y > turned.y)
})

test('a large server correction cannot push a running player backwards', () => {
  const guest = new GuestMatch(0, 0, teams, 2, () => {}, 'websocket')
  guest.send(0, input)
  guest.advance(0.25)
  guest.advance(STEP * 6)
  const x = guest.display().players[0].x
  const frame = initial(0, teams)
  frame.tick = 21
  guest.receive(2, frame, [21, 0])
  for (let i = 0; i < 8; i++) {
    guest.advance(STEP / 2)
    assert.ok(guest.display().players[0].x > x)
  }
})

test('a guest and the room agree on runner stamina and play through the full three minutes', () => {
  const sizes = { chasers: 1, runners: 1 }
  const guest = new GuestMatch(1, 0, sizes, 1, (data) => host.receive(1, JSON.parse(data)), 'websocket')
  const host = new HostedMatch(
    0,
    sizes,
    [1],
    1,
    (frame, ack) => {
      if (frame.winner) guest.receive(1, structuredClone(frame))
      else guest.receiveMotion(JSON.parse(packState(1, frame, ack)))
    },
    true,
  )
  for (let tick = 1; tick <= 180 * 60; tick++) {
    const running = tick <= 180
    guest.send(1, { x: running ? -1 : 0, z: 0, sprint: running, jump: false })
    guest.advance(STEP)
    host.advance(STEP)
    if (tick === 180) {
      assert.ok(guest.read().players[1].energy < 0.002)
      assert.equal(host.read().players[1].energy, 0)
    }
    if (tick === 120 * 60 + 1) {
      assert.equal(guest.read().left, 60)
      assert.equal(guest.read().winner, null)
    }
  }
  guest.advance(STEP)
  assert.equal(guest.read().tick, 10800)
  assert.equal(guest.read().left, 0)
  assert.equal(guest.read().winner, 'Runners')
})
