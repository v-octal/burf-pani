import { clamp, type Player } from './game.ts'

export const boom = 6.4

// Keep the runner at the same point on screen through the entire orbit.
// Mouse and stick yaw stay aligned with the movement controls.
export class ChaseCamera {
  private height = 0
  private x = 0
  private z = 0
  private initialized = false

  reset() {
    this.initialized = false
  }

  follow(p: Pick<Player, 'x' | 'y' | 'z'>, yaw: number, pitch: number, dt: number) {
    const snap = !this.initialized || Math.hypot(this.x - p.x, this.z - p.z) > 2
    this.initialized = true
    // The avatar already moves between simulation ticks. A separate horizontal
    // filter would make it slide back and forth in the frame as timing varies.
    if (snap || dt > 0) {
      this.x = p.x
      this.z = p.z
    }
    // Let the character jump inside the frame without bouncing the whole view.
    this.height += (p.y * 0.55 - this.height) * (snap ? 1 : 1 - Math.exp(-dt * 14))
    const elevation = clamp(0.44 - pitch * 0.7, 0.015, 0.96)
    const distance = Math.cos(elevation) * boom
    return {
      x: this.x + Math.sin(yaw) * distance,
      y: this.height + 1.35 + Math.sin(elevation) * boom,
      z: this.z + Math.cos(yaw) * distance,
      tilt: 0.14 - elevation,
    }
  }
}
