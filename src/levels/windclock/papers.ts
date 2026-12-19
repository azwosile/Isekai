import { ARCHIVE, TABLETOP_BOUNDS } from '../../world3d/tabletop-anchors.ts'
import { HOLD, PoseHistory, mixPose, pose, type Pose } from './rewind.ts'
import type { Wind, WindProgress } from './progress.ts'

const Y = TABLETOP_BOUNDS.surfaceY
export const LIFT_TILE = 7
export const WALL_TILE = 6
const CHANGE = 0.82
const FALL = 1.48
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
export const ease = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t) }

// Six bridge/spring prints, one high-clipped rewind lift, and one wall portal print
// mounted via Option B handheld camera selfie. All IDs index the room's 8x8 atlas.
export const PAPER_LAYOUT = [
  // tile   rest X/Z/yaw          spring X/Y/Z            summer X/Z           watch
  [0, -0.66, 7.46, -0.12,  -0.66, Y + 0.075, 7.46,  0.18, 6.38, false],
  [2,  0.98, 7.62, -0.09,   1.32, 1.068,     7.45,  0.20, 6.08, false], // Spring Step 2 -> watchStand (1.125)
  [3, -1.58, 7.48,  0.24,  -1.58, Y + 0.088, 7.48,  0.21, 5.78, false],
  [4, -0.96, 6.88, -0.28,  -0.96, Y + 0.068, 6.88,  0.20, 5.48, false],
  [5,  0.64, 6.79,  0.31,   1.00, 0.955,     7.26,  0.17, 5.18, false], // Spring Step 1 (0.827 -> 0.955)
  [1, -1.21, 8.17, -0.14,  -1.21, Y + 0.082, 8.17,  0.16, 4.88, false],
  [7,  ARCHIVE.lift.x, ARCHIVE.lift.z, 0, ARCHIVE.lift.x, ARCHIVE.lift.peak, ARCHIVE.lift.z, ARCHIVE.lift.x, ARCHIVE.lift.z, true],
  [6,  ARCHIVE.wall.x, ARCHIVE.wall.z, 0, ARCHIVE.wall.x, ARCHIVE.wall.y,    ARCHIVE.wall.z, ARCHIVE.wall.x, ARCHIVE.wall.z, false],
] as const

export const PAPERS = PAPER_LAYOUT.map(([tile, x, z, yaw, sx, sy, sz, bx, bz, rewindable], i) => {
  const isLift = tile === LIFT_TILE
  const isWall = tile === WALL_TILE
  const springStep = tile === 2 || tile === 5
  return {
    tile,
    rewindable,
    springStep,
    w: isLift ? 0.41 : isWall ? 0.456 : 0.493,
    d: isLift ? 0.396 : isWall ? 0.322 : 0.322,
    rest: isLift
      ? pose(ARCHIVE.lift.x, ARCHIVE.lift.peak, ARCHIVE.lift.z, 0, 0.03)
      : isWall
        ? pose(ARCHIVE.wall.x, ARCHIVE.wall.y, ARCHIVE.wall.z, 0, Math.PI / 2)
        : pose(x, Y, z, yaw),
    spring: pose(sx, sy, sz, springStep ? 0 : yaw),
    summer: isWall
      ? pose(ARCHIVE.wall.x, ARCHIVE.wall.y, ARCHIVE.wall.z, 0, Math.PI / 2)
      : isLift
        ? pose(ARCHIVE.lift.x, ARCHIVE.lift.peak, ARCHIVE.lift.z, 0, 0.03)
        : pose(bx, Y + 0.027 + i * 0.003, bz, 0, 0),
    autumn: isLift
      ? pose(ARCHIVE.lift.x, ARCHIVE.lift.y, ARCHIVE.lift.z, 0, 0)
      : pose(x, Y + 0.03, z, yaw),
  }
})

export type PaperConfig = (typeof PAPERS)[number]
export type PaperPhase = 'hidden' | 'rest' | 'clipped' | 'flying' | 'bridge' | 'falling' | 'landed' | 'reverse' | 'hold' | 'wall'
const { sin, cos, PI } = Math

export class Paper {
  readonly config: PaperConfig
  readonly history: PoseHistory | null
  readonly now: Pose
  readonly previous: Pose
  private readonly start: Pose
  private fallTime = 0
  private timer = 0
  private reverseFrom = 0
  private reverseTo = 0
  private reverseDuration = 0
  private phaseTime = 0
  phase: PaperPhase
  frozen = false

  constructor(config: PaperConfig) {
    this.config = config
    this.history = config.rewindable ? new PoseHistory() : null
    this.now = { ...config.rest }
    this.previous = { ...this.now }
    this.start = { ...this.now }
    this.phase = config.tile === WALL_TILE ? 'hidden' : config.tile === LIFT_TILE ? 'clipped' : 'rest'
  }

  get tile() { return this.config.tile }
  get visible() { return this.phase !== 'hidden' }
  get top() {
    if (this.tile === LIFT_TILE) return this.now.y
    return this.now.z > TABLETOP_BOUNDS.minZ ? Math.max(this.now.y, Y + 0.028) : this.now.y
  }
  get solid() {
    if (this.phase === 'hidden' || this.phase === 'wall') return false
    return this.frozen || this.phase !== 'flying'
  }
  get reversing() { return this.phase === 'reverse' }
  get canRewind() {
    return !this.frozen && (this.phase === 'landed' || this.phase === 'falling') && !!this.history?.fallRange()
  }
  get holdSeconds() { return this.phase === 'hold' ? Math.max(0, HOLD - this.phaseTime) : 0 }

  covers(x: number, z: number, margin = 0) {
    const dx = x - this.now.x, dz = z - this.now.z
    const c = cos(this.now.yaw), s = sin(this.now.yaw)
    return Math.abs(dx * c - dz * s) <= this.config.w / 2 + margin &&
           Math.abs(dx * s + dz * c) <= this.config.d / 2 + margin
  }

  reset() {
    Object.assign(this.now, this.config.rest)
    Object.assign(this.previous, this.now)
    Object.assign(this.start, this.now)
    this.history?.clear()
    this.phase = this.tile === WALL_TILE ? 'hidden' : this.tile === LIFT_TILE ? 'clipped' : 'rest'
    this.timer = this.fallTime = this.phaseTime = 0
    this.frozen = false
  }

  latchWall() {
    if (this.tile !== WALL_TILE) return
    this.phase = 'wall'
    this.frozen = false
    Object.assign(this.now, this.config.summer)
    Object.assign(this.previous, this.now)
  }

  private beginFall() {
    this.phase = 'falling'
    this.fallTime = 0
    this.phaseTime = 0
    Object.assign(this.now, this.config.rest)
    this.now.tilt = 0
    Object.assign(this.previous, this.now)
    this.history?.clear()
    this.history?.record(this.now, 0)
  }

  change(wind: Wind, mounted: boolean) {
    if (this.tile === WALL_TILE) {
      if (mounted) this.latchWall()
      else this.phase = 'hidden'
      return
    }
    this.frozen = wind === 'winter'
    if (this.frozen) {
      this.now.tilt = 0
      return
    }
    if (this.tile === LIFT_TILE) {
      if (wind === 'autumn') {
        if (this.phase !== 'falling' && this.phase !== 'landed' && this.phase !== 'reverse' && this.phase !== 'hold') {
          this.beginFall()
        }
        return
      }
      // Outside Autumn, an unfrozen lift paper glides back to its high brass clip.
      if (this.phase === 'clipped') return
      Object.assign(this.start, this.now)
      this.history?.clear()
      this.timer = this.fallTime = this.phaseTime = 0
      this.phase = 'flying'
      return
    }
    Object.assign(this.start, this.now)
    this.history?.clear()
    this.timer = this.fallTime = this.phaseTime = 0
    this.phase = 'flying'
  }

  clearTransient() {
    if (this.phase === 'reverse') {
      this.phase = 'landed'
      Object.assign(this.now, this.config.autumn)
      this.now.tilt = 0
    }
  }

  rewind() {
    if (!this.canRewind || !this.history) return false
    const range = this.history.fallRange()!
    this.reverseFrom = range.start
    this.reverseTo = range.end
    this.reverseDuration = Math.max(0.65, (range.end - range.start) / 14)
    this.phase = 'reverse'
    this.phaseTime = 0
    return true
  }

  private stepLiftAutumn(dt: number) {
    const h = this.history!
    if (this.reversing) {
      this.phaseTime += dt
      const t = ease(this.phaseTime / this.reverseDuration)
      h.sample(this.now, this.reverseFrom + (this.reverseTo - this.reverseFrom) * t)
      this.now.tilt = 0
      if (t >= 1) {
        this.now.x = ARCHIVE.lift.x
        this.now.y = ARCHIVE.lift.peak
        this.now.z = ARCHIVE.lift.z
        this.now.yaw = 0
        this.now.tilt = 0
        this.phase = 'hold'
        this.phaseTime = 0
        h.clear()
      }
      return
    }
    if (this.phase === 'hold') {
      this.phaseTime += dt
      if (this.phaseTime >= HOLD) this.beginFall()
      return
    }
    if (this.phase === 'landed') {
      // Remain settled on the cabinet with the recorded golden fall trail intact
      // so the player can step on and rewind without waiting for an artificial timer.
      return
    }
    if (this.phase === 'falling') {
      this.fallTime += dt
      const t = clamp01(this.fallTime / FALL)
      const drop = (1 - t) ** 2
      const sway = sin(PI * t) * sin(t * PI * 2)
      const span = ARCHIVE.lift.peak - ARCHIVE.lift.y
      this.now.x = ARCHIVE.lift.x + 0.068 * sway
      this.now.z = ARCHIVE.lift.z + 0.036 * sway
      this.now.y = ARCHIVE.lift.y + drop * span
      this.now.yaw = 0.14 * sway
      this.now.tilt = 0.08 * sin(PI * t)
      h.record(this.now, dt)
      if (t >= 1) {
        this.now.x = ARCHIVE.lift.x
        this.now.y = ARCHIVE.lift.y
        this.now.z = ARCHIVE.lift.z
        this.now.yaw = 0
        this.now.tilt = 0
        // Guarantee the final resting height is recorded at age 0.
        h.record(this.now, 1)
        this.phase = 'landed'
      }
    }
  }

  step(dt: number, wind: Wind, _mounted: boolean) {
    Object.assign(this.previous, this.now)
    if (this.phase === 'hidden' || this.phase === 'wall' || this.frozen || this.phase === 'rest') return
    if (this.tile === LIFT_TILE) {
      if (wind === 'autumn') {
        if (this.phase === 'clipped' || this.phase === 'flying') this.beginFall()
        this.stepLiftAutumn(dt)
        return
      }
      if (this.phase === 'clipped') {
        this.now.tilt = 0.03 + 0.015 * sin(this.timer * 1.8)
        this.timer += dt
        return
      }
      if (this.phase === 'flying') {
        this.timer += dt
        const t = clamp01(this.timer / CHANGE)
        mixPose(this.now, this.start, this.config.rest, ease(t))
        if (t >= 1) {
          Object.assign(this.now, this.config.rest)
          this.phase = 'clipped'
          this.timer = 0
        }
      }
      return
    }

    this.timer += dt
    const c = this.config
    const target = wind === 'spring' ? c.spring : wind === 'summer' ? c.summer : c.rest
    if (this.phase === 'flying') {
      const t = clamp01(this.timer / CHANGE)
      mixPose(this.now, this.start, target, ease(t))
      const travel = Math.hypot(target.x - this.start.x, target.z - this.start.z)
      const arc = sin(PI * t) * Math.min(1, travel * 2)
      this.now.y += arc * (0.16 + 0.04 * (c.tile % 4))
      this.now.yaw += arc * 0.16
      this.now.tilt += arc * 0.22
      if (t < 1) return
      this.phase = target === c.rest ? 'rest' : 'bridge'
    }
    if (wind === 'spring') {
      const amp = c.springStep ? 0.008 : 0.014
      this.now.y = target.y + amp * sin((this.timer - CHANGE) * 2.1 + c.tile * 0.5)
    }
  }
}

export class PaperField {
  readonly papers = PAPERS.map(c => new Paper(c))
  readonly wall = this.papers.find(p => p.tile === WALL_TILE)!
  readonly lift = this.papers.find(p => p.tile === LIFT_TILE)!
  readonly metal = ARCHIVE.metal.map(m => ({ ...m, y: Number(m.levels[0]), previousY: Number(m.levels[0]) }))
  wind: Wind = 'off'
  private thaw: Wind = 'off'

  reset() {
    this.wind = this.thaw = 'off'
    for (const p of this.papers) p.reset()
    for (const m of this.metal) m.previousY = m.y = m.levels[0]
  }

  clearTransient() {
    for (const p of this.papers) p.clearTransient()
  }

  step(dt: number, progress: WindProgress) {
    const wind = progress.wind
    if (wind !== this.wind) {
      const resume = this.wind === 'winter' && this.thaw === wind
      if (wind === 'winter') this.thaw = this.wind
      this.wind = wind
      for (const p of this.papers) {
        if (resume) p.frozen = false
        else p.change(wind, progress.mounted)
      }
    }
    if (progress.mounted && this.wall.phase !== 'wall') {
      this.wall.latchWall()
    }
    for (const p of this.papers) p.step(dt, wind, progress.mounted)
    for (const m of this.metal) {
      m.previousY = m.y
      const delta = m.levels[progress.level] - m.y
      m.y += Math.sign(delta) * Math.min(Math.abs(delta), dt * 0.87)
    }
  }
}
