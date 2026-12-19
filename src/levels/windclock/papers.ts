import { ARCHIVE, TABLETOP_BOUNDS } from '../../world3d/tabletop-anchors.ts'
import { HOLD, PoseHistory, mixPose, pose, type Pose } from './rewind.ts'
import type { Wind, WindProgress } from './progress.ts'

const Y = TABLETOP_BOUNDS.surfaceY
export const LIFT_TILE = 7
export const WALL_TILE = 6
const FLIGHT = 1.38
const CHANGE = 0.82
const FALL = 1.48
const CREST = 0.49
const PERIOD = CREST + FALL + 1.12
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
export const ease = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t) }

// Six consecutive portrait prints, one lift and one wall exposure. IDs are
// indices in the room's existing 8×8 photograph atlas, not new texture files.
// The tiny paper stack offsets are visual only; the desk is the ground at rest.
export const PAPER_LAYOUT = [
  // tile   home X/Z/yaw       spring rise     summer X/Z           watch
  [0, -0.66, 7.46, -0.12, 0.104, 0.18, 6.38, true],
  [2,  0.98, 7.62, -0.09, 0.114, 0.20, 6.08, true],
  [3, -1.58, 7.48,  0.24, 0.216, 0.21, 5.78, false],
  [4, -0.96, 6.88, -0.28, 0.226, 0.20, 5.48, false],
  [5,  0.64, 6.79,  0.31, 0.328, 0.17, 5.18, false],
  [1, -1.21, 8.17, -0.14, 0.338, 0.16, 4.88, false],
  [7, -0.22, 8.18,  0.15, 0.132, ARCHIVE.lift.x, ARCHIVE.lift.z, true],
  [6,  1.82, 7.58, -0.16, 0.149, ARCHIVE.wall.x, ARCHIVE.wall.z, false],
] as const

export const PAPERS = PAPER_LAYOUT.map(([tile, x, z, yaw, rise, bx, bz, rewindable], i) => ({
  tile, rewindable,
  w: tile === LIFT_TILE ? 0.405 : tile === WALL_TILE ? 0.456 : 0.493,
  d: tile === LIFT_TILE ? 0.392 : 0.322,
  rest: pose(x, Y, z, yaw),
  spring: pose(bx, Y + rise, bz),
  summer: pose(bx, tile === WALL_TILE ? ARCHIVE.wall.y : tile === LIFT_TILE ? ARCHIVE.lift.y : Y + 0.027 + i * 0.003, bz, 0, tile === WALL_TILE ? Math.PI / 2 : 0),
  autumn: tile === LIFT_TILE ? pose(ARCHIVE.lift.x, ARCHIVE.lift.y, ARCHIVE.lift.z) : pose(x, Y + 0.03, z, yaw),
}))

export type PaperConfig = (typeof PAPERS)[number]
export type PaperPhase = 'rest' | 'flying' | 'bridge' | 'swept' | 'falling' | 'landed' | 'reverse' | 'hold' | 'wall'
const { sin, cos, PI } = Math

export class Paper {
  readonly config: PaperConfig
  readonly history: PoseHistory | null
  readonly now: Pose
  readonly previous: Pose
  private readonly start: Pose
  private cycle = 0
  private timer = 0
  private reverseFrom = 0
  private reverseTo = 0
  private reverseDuration = 0
  private phaseTime = 0
  phase: PaperPhase = 'rest'
  frozen = false

  constructor(config: PaperConfig) {
    this.config = config
    this.history = config.rewindable ? new PoseHistory() : null
    this.now = { ...config.rest }
    this.previous = { ...this.now }
    this.start = { ...this.now }
  }

  get tile() { return this.config.tile }
  // The design uses 0.827 m as the rest plane, but the existing stacks
  // have thickness. Both contact tests and the renderer use their top.
  get top() {
    return this.now.z > TABLETOP_BOUNDS.minZ ? Math.max(this.now.y, Y + 0.028) : this.now.y
  }
  get solid() {
    return this.phase !== 'wall' && (this.frozen || (this.phase !== 'flying' && this.phase !== 'swept'))
  }
  get reversing() { return this.phase === 'reverse' }
  get canRewind() {
    return !this.frozen && (this.phase === 'landed' || this.phase === 'falling') && !!this.history?.fallRange()
  }
  get holdSeconds() { return this.phase === 'hold' ? Math.max(0, HOLD - this.phaseTime) : 0 }

  // The projected rectangle is the contact test for feet, shadow and landing
  // preview. Never use the top of a platform above the character as "ground".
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
    this.phase = 'rest'
    this.timer = this.cycle = this.phaseTime = 0
    this.frozen = false
  }

  change(wind: Wind, mounted: boolean) {
    if (this.tile === WALL_TILE && mounted) {
      this.phase = 'wall'
      this.frozen = false
      Object.assign(this.now, this.config.summer)
      Object.assign(this.previous, this.now)
      return
    }
    this.frozen = wind === 'winter'
    if (this.frozen) return
    Object.assign(this.start, this.now)
    this.history?.clear()
    this.timer = this.cycle = this.phaseTime = 0
    this.phase = 'flying'
  }

  clearTransient() {
    this.history?.clear()
    if (this.phase === 'reverse') {
      this.phase = 'falling'
      this.cycle = CREST + (1 - Math.sqrt(clamp01((this.now.y - this.config.autumn.y) / this.height))) * FALL
    }
  }

  private get height() {
    return this.tile === LIFT_TILE ? ARCHIVE.lift.peak - ARCHIVE.lift.y : this.tile === 0 ? 0.33 : 0.42
  }

  rewind() {
    if (!this.canRewind || !this.history) return false
    const range = this.history.fallRange()!
    this.reverseFrom = range.start
    this.reverseTo = range.end
    this.reverseDuration = Math.max(0.5, (range.end - range.start) / 13)
    this.phase = 'reverse'
    this.phaseTime = 0
    return true
  }

  private tumble(dt: number) {
    const h = this.history!
    if (this.reversing) {
      this.phaseTime += dt
      const t = ease(this.phaseTime / this.reverseDuration)
      h.sample(this.now, this.reverseFrom + (this.reverseTo - this.reverseFrom) * t)
      if (t >= 1) {
        this.phase = 'hold'
        this.phaseTime = 0
        h.clear()
      }
      return
    }
    if (this.phase === 'hold') {
      this.phaseTime += dt
      if (this.phaseTime < HOLD) return
      this.cycle = CREST
    }
    this.cycle = (this.cycle + dt) % PERIOD
    const u = this.cycle
    const up = u < CREST
    const t = clamp01((u - CREST) / FALL)
    const lift = up ? ease(u / (CREST - 0.12)) : (1 - t) ** 2
    const sway = up ? 0 : sin(PI * t) * sin(t * PI * 2)
    const base = this.config.autumn
    this.phase = up ? 'swept' : t < 1 ? 'falling' : 'landed'
    this.now.x = base.x + (this.tile === LIFT_TILE ? 0.069 : 0.12) * sway
    this.now.z = base.z + 0.042 * sway
    this.now.y = base.y + lift * this.height
    this.now.yaw = base.yaw + 0.16 * sway
    // The fast upstroke is edge-on and cannot be ridden. A cold snap
    // immediately turns it into a horizontal, solid sheet at its current Y.
    this.now.tilt = up ? 1.25 * sin(PI * clamp01(u / (CREST - 0.12))) : 0
    h.record(this.now, dt)
  }

  step(dt: number, wind: Wind, mounted: boolean) {
    Object.assign(this.previous, this.now)
    if (this.phase === 'wall' || this.frozen || this.phase === 'rest') return
    this.timer += dt
    const c = this.config
    const pin = c.tile === WALL_TILE && wind === 'summer'
    const lift = c.tile === LIFT_TILE && mounted
    const bridge = c.tile !== WALL_TILE && c.tile !== LIFT_TILE
    const cyclone = wind === 'autumn' && c.rewindable && (bridge || lift)
    const target = pin ? c.summer : lift || cyclone ? c.autumn
      : bridge && wind === 'spring' ? c.spring : bridge && wind === 'summer' ? c.summer : c.rest
    const duration = pin ? FLIGHT : CHANGE
    if (this.phase === 'flying') {
      const t = clamp01(this.timer / duration)
      mixPose(this.now, this.start, target, ease(t))
      const travel = Math.hypot(target.x - this.start.x, target.z - this.start.z)
      const arc = sin(PI * t) * Math.min(1, travel * 2)
      this.now.y += arc * (pin ? 0.67 : 0.18 + 0.045 * (c.tile % 4))
      this.now.yaw += arc * (pin ? -0.32 : 0.19)
      this.now.tilt += arc * (pin ? -0.15 : 0.27)
      if (t < 1) return
      this.phase = pin ? 'wall' : target === c.rest ? 'rest' : 'bridge'
    }
    if (cyclone) {
      this.tumble(dt)
    } else if (wind === 'spring' && bridge) {
      this.now.y = target.y + 0.012 * sin((this.timer - duration) * 2 + c.tile * 0.24)
    }
  }
}

export class PaperField {
  readonly papers = PAPERS.map(c => new Paper(c))
  readonly wall = this.papers.find(p => p.tile === WALL_TILE)!
  readonly lift = this.papers.find(p => p.tile === LIFT_TILE)!
  readonly metal = ARCHIVE.metal.map(m => ({ ...m, y: Number(m.levels[0]), previousY: Number(m.levels[0]) }))
  wind: Wind = 'off'
  private latched = false
  private thaw: Wind = 'off'

  reset() {
    this.wind = this.thaw = 'off'
    this.latched = false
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
    for (const p of this.papers) p.step(dt, wind, progress.mounted)
    if (!progress.mounted && this.wall.phase === 'wall') progress.mount()
    if (progress.mounted && !this.latched) {
      this.latched = true
      this.wall.change(wind, true)
      this.lift.change(wind, true)
    }
    for (const m of this.metal) {
      m.previousY = m.y
      const delta = m.levels[progress.level] - m.y
      m.y += Math.sign(delta) * Math.min(Math.abs(delta), dt * 0.87)
    }
  }
}
