import test from 'node:test'
import assert from 'node:assert/strict'
import { ChaseCamera, boom } from '../src/camera.ts'
import { PerspectiveCamera, Vector3 } from 'three'
import { GuestMatch, HostedMatch, packState } from '../src/network.ts'
import { STEP, X, Z } from '../src/game.ts'

test('full orbits keep the entire player visible at corners and beside obstacles', () => {
  const chase = new ChaseCamera()
  const camera = new PerspectiveCamera(68, 390 / 844, 0.055, 150)
  for (const [x, z] of [
    [0, Z],
    [X, Z],
    [-X, -Z],
    [-6, 7.65],
    [10, 3.65],
    [-13, 3.35],
  ]) {
    chase.reset()
    for (const pitch of [-0.79, 0, 0.56]) {
      for (let i = 0; i <= 72; i++) {
        const yaw = (i * Math.PI) / 36
        const pose = chase.follow({ x, y: 0, z }, yaw, pitch, 1 / 60)
        camera.position.set(pose.x, pose.y, pose.z)
        camera.rotation.set(pose.tilt, yaw, 0, 'YXZ')
        camera.updateMatrixWorld()
        assert.ok(Math.abs(camera.position.distanceTo(new Vector3(x, 1.35, z)) - boom) < 0.0001)
        for (const y of [0, 2.42]) {
          const projected = new Vector3(x, y, z).project(camera)
          assert.ok(Math.abs(projected.x) < 0.01 && Math.abs(projected.y) < 0.75 && Math.abs(projected.z) < 1)
        }
      }
    }
  }
})

test('running past the cart never snaps inward, and jump motion is damped', () => {
  const chase = new ChaseCamera()
  let last
  for (let n = 0; n < 100; n++) {
    const p = { x: 1 + n * 0.12, y: Math.sin(n * 0.15) ** 2, z: 3.65 }
    const pose = chase.follow(p, 0, 0, 1 / 60)
    if (last) {
      assert.ok(Math.abs(pose.z - last.z) < 0.001)
      assert.ok(Math.abs(pose.y - last.y) < 0.09)
      assert.ok(pose.x - last.x <= 0.121)
    }
    last = pose
  }
  const still = chase.follow({ x: 13, y: 0, z: 3.65 }, 0, 0, 0)
  assert.deepEqual(still, last)
  chase.reset()
  const reset = chase.follow({ x: 13, y: 0, z: 3.65 }, 0, 0, 0)
  assert.equal(reset.x, 13)
})

test('online sprint stays centered and moves continuously between server updates', () => {
  for (const hz of [60, 120, 144]) {
    const camera = new PerspectiveCamera(68, 1512 / 854, 0.055, 150)
    const chase = new ChaseCamera()
    const teams = { chasers: 1, runners: 1 }
    let time = 0,
      tick = 0,
      previous = 0
    const queue = []
    const delay = (deliver) => queue.push({ due: time + 0.05, deliver })
    const guest = new GuestMatch(
      0,
      0,
      teams,
      1,
      (data) => delay(() => host.receive(0, JSON.parse(data))),
      'websocket',
    )
    const host = new HostedMatch(
      0,
      teams,
      [1],
      1,
      (f, ack) => {
        const packet = JSON.parse(packState(1, f, ack))
        delay(() => guest.receiveMotion(packet))
      },
      true,
    )
    for (let i = 1; i <= hz * 1.3; i++) {
      const dt = (hz === 60 ? (i % 2 ? 0.79 : 1.21) : 1) / hz
      time += dt
      while (queue[0]?.due <= time) queue.shift().deliver()
      while (tick + 2 <= time / STEP) {
        host.advance(STEP * 2)
        tick += 2
      }
      guest.send(0, { x: time > 0.3 ? 1 : 0, z: 0, sprint: true, jump: false })
      guest.advance(dt)
      const p = guest.display().players[0]
      const pose = chase.follow(p, 0, 0, dt)
      camera.position.set(pose.x, pose.y, pose.z)
      camera.rotation.set(pose.tilt, 0, 0, 'YXZ')
      camera.updateMatrixWorld()
      const offset = new Vector3(p.x, 1.35, p.z).project(camera).x * 756
      assert.ok(Math.abs(offset) < 0.01, hz + ' Hz displacement in pixels ' + offset)
      if (time > 0.6) {
        const speed = (p.x - previous) / dt
        assert.ok(speed > 5 && speed < 11, hz + ' Hz speed ' + speed)
      }
      previous = p.x
    }
  }
})
