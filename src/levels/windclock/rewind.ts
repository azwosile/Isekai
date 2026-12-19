export interface Pose {
  x: number
  y: number
  z: number
  yaw: number
  tilt: number
}

export const pose = (x = 0, y = 0, z = 0, yaw = 0, tilt = 0): Pose => ({ x, y, z, yaw, tilt })

export function mixPose(out: Pose, a: Pose, b: Pose, t: number) {
  out.x = a.x + (b.x - a.x) * t
  out.y = a.y + (b.y - a.y) * t
  out.z = a.z + (b.z - a.z) * t
  out.yaw = a.yaw + (b.yaw - a.yaw) * t
  out.tilt = a.tilt + (b.tilt - a.tilt) * t
}

export const RECORD_HZ = 10
export const HISTORY_SIZE = RECORD_HZ * 3
export const HOLD = 1.35

// Only tagged papers allocate this ring. Sampling runs on the fixed physics
// clock, independent of rendering. Age zero is the most recent sample.
export class PoseHistory {
  private readonly frames = Array.from({ length: HISTORY_SIZE }, () => pose())
  private head = 0
  private elapsed = 0
  size = 0

  clear() {
    this.size = this.head = this.elapsed = 0
  }

  record(value: Pose, dt: number) {
    this.elapsed += dt
    if (this.size && this.elapsed < 1 / RECORD_HZ - 1e-9) return
    this.elapsed = this.size ? this.elapsed - 1 / RECORD_HZ : 0
    Object.assign(this.frames[this.head]!, value)
    this.head = (this.head + 1) % HISTORY_SIZE
    this.size = Math.min(this.size + 1, HISTORY_SIZE)
  }

  at(age: number) {
    const i = Math.max(0, Math.min(this.size - 1, age))
    return this.frames[(this.head - 1 - i + HISTORY_SIZE) % HISTORY_SIZE]!
  }

  sample(out: Pose, age: number) {
    if (!this.size) return
    const i = Math.floor(age)
    mixPose(out, this.at(i), this.at(i + 1), age - i)
  }

  // Skip a stationary tail and stop at the last crest. Replaying a whole
  // circle would bring the rider right back down.
  fallRange() {
    if (this.size < 3) return null
    let peak = 0
    let first = 0
    for (let i = 1; i < this.size; i++) {
      if (this.at(i).y > this.at(peak).y) peak = i
      if (!first && this.at(i).y > this.at(0).y + 0.002) first = i
    }
    if (!first || this.at(peak).y - this.at(0).y < 0.095) return null
    return { start: first - 1, end: peak }
  }
}

// Bells use the other rewind mode: a single reversible discrete state.
// Intact is a stable endpoint until the next hit. No world clock is paused.
export class GlassBell {
  readonly rewindable = true
  readonly id: number
  broken = true
  restoring = false
  integrity = 0
  restored = false
  struck = false

  constructor(id: number) { this.id = id }

  start() {
    if (!this.broken || this.restoring) return false
    this.restoring = true
    return true
  }

  update(dt: number) {
    if (!this.restoring) return
    this.integrity = Math.min(1, this.integrity + dt / 0.46)
    if (this.integrity >= 1 - 1e-8) {
      this.integrity = 1
      this.restoring = this.broken = false
      this.restored = true
    }
  }

  shatter() {
    this.struck = true
    this.broken = true
    this.restoring = false
    this.integrity = 0
  }

  clearTransient() {
    this.restoring = false
    this.integrity = this.broken ? 0 : 1
  }
}
