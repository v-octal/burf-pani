import test from 'node:test'
import assert from 'node:assert/strict'
import { ChaseCamera, boom } from '../src/camera.ts'
import { PerspectiveCamera, Vector3 } from 'three'

test('full orbits keep the entire player visible at corners and beside obstacles', () => {
  const chase = new ChaseCamera()
  const camera = new PerspectiveCamera(68, 390 / 844, 0.055, 150)
  for (const [x, z] of [
    [0, 16],
    [17, 16],
    [-17, -16],
    [-6, 7.65],
    [7, 2.65],
    [-10, 2.35],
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
    const p = { x: 1 + n * 0.12, y: Math.sin(n * 0.15) ** 2, z: 2.65 }
    const pose = chase.follow(p, 0, 0, 1 / 60)
    if (last) {
      assert.ok(Math.abs(pose.z - last.z) < 0.001)
      assert.ok(Math.abs(pose.y - last.y) < 0.09)
      assert.ok(pose.x - last.x <= 0.121)
    }
    last = pose
  }
  const still = chase.follow({ x: 13, y: 0, z: 2.65 }, 0, 0, 0)
  assert.deepEqual(still, last)
  chase.reset()
  const reset = chase.follow({ x: 13, y: 0, z: 2.65 }, 0, 0, 0)
  assert.equal(reset.x, 13)
})
