import { ARCHIVE, TABLETOP_ANCHORS as A, TABLETOP_BOUNDS as T } from '../../world3d/tabletop-anchors.ts'
import { SYLVIA_Q_SPECS } from '../../world3d/sylvia-q.ts'
import { Paper, PaperField } from './papers.ts'
import type { WindProgress } from './progress.ts'

export const DESK_STEP = 1 / 120
export const COYOTE = 0.12
export const JUMP_BUFFER = 0.10
export const LAUNCH = 1.72
export const GRAVITY = 6.8
export const REACH = 0.36
export const LANDING_MARGIN = 0.027
export const STEP_AIR_SPEED = 1.03

const { hypot, abs, min, max } = Math
const clamp = (n: number, lo: number, hi: number) => max(lo, min(n, hi))
type Point = { x: number; y: number; z: number }
type Rect = { x: number; z: number; w: number; d: number }
type Support = 'desk' | 'cabinet' | 'pad' | 'shelf' | 'stand' | 'frame' | 'ruler' | 'clip' | Paper | null
export type DeskAction = 'remote' | 'watch' | 'magnet' | 'eraser' | 'enter' | 'collect' | 'project'
const within = (p: Point, r: Rect, margin: number) =>
  abs(p.x - r.x) <= r.w / 2 + margin && abs(p.z - r.z) <= r.d / 2 + margin
const colliders = [
  [A.miniPrinter.base.x, A.miniPrinter.base.z, 0.24, 1.26],
  [A.adjustableLamp.base.x, A.adjustableLamp.base.z, 0.175, 1.33],
  [A.polaroidCamera.x, A.polaroidCamera.z, 0.184, 1.035],
] as const
const B = ARCHIVE.cabinet
const STAND = ARCHIVE.watchStand

export class DeskWorld {
  readonly progress: WindProgress
  readonly field = new PaperField()
  readonly pos: Point = { ...ARCHIVE.spawn }
  readonly vel: Point = { x: 0, y: 0, z: 0 }
  // Distance travelled on foot in the last update. Exclude moving supports,
  // ledge assistance and the recovery tween. Retain speed between physics ticks.
  groundDistance = 0
  groundSpeed = 0
  private remainder = 0
  private grace = COYOTE
  private buffer = 0
  private support: Support = 'desk'
  private found: Support = null
  private safeSide: 'cabinet' | 'desk' = 'desk'
  private queued = 0
  private queuedPaper: Paper | null = null
  private recovering = 0
  private recoveryFrom: Point = { ...ARCHIVE.spawn }
  clock = 0
  jumps = 0
  recoveries = 0
  rewinds = 0
  shadowY: number = T.surfaceY

  constructor(progress: WindProgress) { this.progress = progress }

  get onGround() { return this.support !== null }
  get platform() { return this.support instanceof Paper ? 'photo-' + this.support.tile : this.support }
  get atCabinet() { return this.pos.z <= B.maxZ + 0.06 }
  get crossing() { return this.pos.z < T.minZ - 0.04 && !this.atCabinet }
  get inRecovery() { return this.recovering > 0 }
  get onLift() { return this.support === this.field.lift }
  get atRail() {
    const { x, y, z } = this.pos
    return y < 1.05 && ((x > -0.57 && x < 0.74 && z < 7.32 && z > 6.68) ||
      hypot(x - A.props.magnet.x, z - A.props.magnet.z) < REACH)
  }

  nearby(): DeskAction | null {
    if (this.inRecovery) return null
    const { x, y, z } = this.pos
    const p = this.progress
    if (this.support === 'shelf' && p.terminalPrinted && !p.collected) return 'collect'
    if (p.collected && !p.projected && !this.atCabinet && y < 1.05 &&
        hypot(x - A.polaroidCamera.x, z - A.polaroidCamera.z) < 0.62) return 'project'
    if (this.atCabinet && this.onGround && p.canEnter &&
        abs(x - ARCHIVE.wall.x) < 0.50 && y < 1.18 && z < 5.05) return 'enter'
    // Strictly require standing squarely on top of the book-stack watch pedestal (no mid-air floor-jump snatch!).
    if (!p.watch && this.support === 'stand' && hypot(x - STAND.x, z - STAND.z) < 0.28) return 'watch'
    if (!p.allSketchesErased && y < 1.05 && hypot(x - ARCHIVE.eraser.x, z - ARCHIVE.eraser.z) < 0.42) return 'eraser'
    if (this.atRail && p.level < 2) return 'magnet'
    if (!p.allSketchesErased && (p.sawSketchWall || p.sawSketchWall2) && y < 1.05 &&
        abs(x - 0.18) < 0.58 && z > 7.12 && z < 8.04) return 'eraser'
    return null
  }

  reset() {
    this.field.reset()
    this.clock = this.jumps = this.rewinds = this.recoveries = 0
    this.safeSide = 'desk'
    this.place('start')
  }

  place(side: 'desk' | 'cabinet' | 'start') {
    const atWall = side === 'cabinet'
    this.pos.x = atWall ? ARCHIVE.pad.x : side === 'start' ? ARCHIVE.spawn.x : 0.18
    this.pos.y = atWall ? ARCHIVE.pad.y : T.surfaceY
    this.pos.z = atWall ? ARCHIVE.pad.z : side === 'start' ? ARCHIVE.spawn.z : 6.74
    this.vel.x = this.vel.y = this.vel.z = 0
    this.groundSpeed = this.groundDistance = 0
    this.recovering = this.buffer = this.queued = 0
    this.queuedPaper = null
    this.grace = COYOTE
    this.support = atWall ? 'pad' : 'desk'
    this.safeSide = atWall ? 'cabinet' : 'desk'
    this.shadowY = this.pos.y
  }

  retry() {
    this.place(this.safeSide === 'cabinet' || this.progress.level === 2 ? 'cabinet' : 'desk')
  }

  clearTransient() {
    this.buffer = this.queued = this.remainder = 0
    this.queuedPaper = null
    this.field.clearTransient()
  }

  jump() { if (!this.inRecovery) this.buffer = JUMP_BUFFER }

  nearestPaper(readyOnly = true) {
    let result: Paper | null = null
    let nearest = REACH + 0.08
    const { x, y, z } = this.pos
    for (const p of this.field.papers) {
      if (!p.history || (readyOnly && !p.canRewind)) continue
      const dist = hypot(p.now.x - x, p.now.z - z, (p.now.y - y) * 0.45)
      if (dist < nearest) {
        nearest = dist
        result = p
      }
    }
    return result
  }

  rewind() {
    if (!this.progress.watch || this.inRecovery || this.progress.wind !== 'autumn') return false
    const selected = this.nearestPaper() ?? this.nearestPaper(false)
    if (!selected) return false
    // Queue an early K while standing underneath the descending lift paper so
    // it catches and carries Q-Sylvia smoothly upon landing.
    if (selected === this.field.lift && selected.phase === 'falling' && !this.onLift &&
        selected.covers(this.pos.x, this.pos.z, LANDING_MARGIN) && this.pos.y < selected.top - 0.05) {
      this.queuedPaper = selected
      this.queued = 1.8
      return true
    }
    if (!selected.rewind()) return false
    this.queued = 0
    this.queuedPaper = null
    this.rewinds++
    if (selected.covers(this.pos.x, this.pos.z, LANDING_MARGIN) &&
        abs(this.pos.y - selected.now.y) < 0.08 && this.vel.y <= 0) {
      this.support = selected
      this.pos.y = selected.now.y
      this.vel.y = 0
    }
    return true
  }

  private floor(ceiling: number, edge: number) {
    const { x, z } = this.pos
    let top = -Infinity
    this.found = null
    if (z >= T.minZ - edge && x >= T.minX && x <= T.maxX) {
      top = T.surfaceY
      this.found = 'desk'
      if (abs(x - 0.18) < 0.49 && abs(z - 7.492) < 0.355) {
        top = 0.8615
        this.found = 'frame'
      }
      if (STAND.y <= ceiling && within(this.pos, STAND, edge)) {
        top = STAND.y
        this.found = 'stand'
      }
    }
    if (z <= B.maxZ + edge && x >= B.minX - edge && x <= B.maxX + edge) {
      top = ARCHIVE.top
      this.found = 'cabinet'
      if (within(this.pos, ARCHIVE.pad, 0.005)) {
        top = ARCHIVE.pad.y
        this.found = 'pad'
      }
      const shelf = ARCHIVE.shelf
      if (shelf.y <= ceiling && within(this.pos, shelf, edge)) {
        top = shelf.y
        this.found = 'shelf'
      }
      for (let i = 0; i < this.field.metal.length; i++) {
        const m = this.field.metal[i]!
        if (m.y > top && m.y <= ceiling && within(this.pos, m, edge)) {
          top = m.y
          this.found = i === 0 ? 'ruler' : 'clip'
        }
      }
    }
    for (const page of this.field.papers) {
      if (!page.solid || page.top <= top || page.top > ceiling || !page.covers(x, z, edge)) continue
      top = page.top
      this.found = page
    }
    return top
  }

  private carry() {
    const p = this.pos
    const s = this.support
    if (s instanceof Paper) {
      if (!s.solid) {
        this.support = null
        return
      }
      p.x += s.now.x - s.previous.x
      p.z += s.now.z - s.previous.z
      p.y += s.now.y - s.previous.y
    } else if (s === 'clip' || s === 'ruler') {
      const m = this.field.metal[s === 'clip' ? 1 : 0]!
      p.y += m.y - m.previousY
    }
    for (const page of this.field.papers) {
      if (page.phase !== 'hold' || page === s || !page.covers(p.x, p.z)) continue
      if (p.y < page.now.y && p.y + 0.18 > page.now.y && this.vel.y <= 0) {
        p.y = page.now.y
        this.vel.y = 0
        this.support = page
      }
    }
  }

  private constrain() {
    const p = this.pos
    const safe = A.safeWalkableBox
    p.x = clamp(p.x, safe.minX, safe.maxX)
    p.z = clamp(p.z, B.minZ + 0.105, safe.maxZ)
    if (p.z < B.maxZ && p.y >= ARCHIVE.top - 0.012) p.x = clamp(p.x, B.minX + 0.06, B.maxX - 0.06)
    if (p.z > 6.45 && abs(p.x - 0.18) > 0.36) p.z = max(p.z, safe.minZ)
    if (p.z < 5.095 && abs(p.x - 0.18) > 0.36) p.z = min(p.z, B.maxZ - 0.054)
    // Solid book-stack watch pedestal side collision below its top plane.
    if (p.y < STAND.y - 0.045) {
      const hw = STAND.w / 2 + 0.045
      const hd = STAND.d / 2 + 0.045
      const dx = p.x - STAND.x
      const dz = p.z - STAND.z
      if (abs(dx) < hw && abs(dz) < hd) {
        if (hw - abs(dx) < hd - abs(dz)) p.x = STAND.x + (dx >= 0 ? hw : -hw)
        else p.z = STAND.z + (dz >= 0 ? hd : -hd)
      }
    }
    for (const [cx, cz, cr, h] of colliders) {
      if (p.y >= h) continue
      const dx = p.x - cx, dz = p.z - cz
      const d = hypot(dx, dz)
      if (d >= cr + 0.045) continue
      p.x = cx + (d ? dx / d : 1) * (cr + 0.045)
      p.z = cz + (d ? dz / d : 0) * (cr + 0.045)
    }
  }

  private step(dx: number, dz: number, running: boolean, active: boolean) {
    const dt = DESK_STEP
    this.clock += dt
    this.field.step(dt, this.progress)
    this.groundSpeed = 0
    if (!active) return
    const p = this.pos, v = this.vel
    if (this.recovering > 0) {
      this.recovering = max(0, this.recovering - dt)
      const t = 1 - this.recovering / 0.42
      const wall = this.safeSide === 'cabinet'
      p.x = this.recoveryFrom.x * (1 - t) + (wall ? ARCHIVE.pad.x : 0.18) * t
      p.z = this.recoveryFrom.z * (1 - t) + (wall ? ARCHIVE.pad.z : 6.74) * t
      p.y = this.recoveryFrom.y * (1 - t) + (wall ? ARCHIVE.pad.y : T.surfaceY) * t + Math.sin(Math.PI * t) * 0.32
      if (!this.recovering) this.place(this.safeSide)
      return
    }
    if (this.queued > 0) {
      this.queued -= dt
      const sheet = this.queuedPaper
      if (this.queued <= 0 || !sheet || this.progress.wind !== 'autumn' ||
          !sheet.covers(p.x, p.z, LANDING_MARGIN)) {
        this.queued = 0
        this.queuedPaper = null
      } else if (this.support === sheet && sheet.canRewind) this.rewind()
    }
    this.carry()
    if (this.support) this.grace = COYOTE
    if (this.buffer > 0 && this.grace > 0) {
      this.jumps++
      v.y = LAUNCH
      this.buffer = this.grace = 0
      this.support = null
    }
    this.buffer = max(0, this.buffer - dt)
    const climbing = this.atCabinet && !this.support && p.y > 1.17
    const speed = running ? SYLVIA_Q_SPECS.runSpeed : climbing ? STEP_AIR_SPEED : SYLVIA_Q_SPECS.walkSpeed
    const k = 1 - Math.exp(-dt * (dx || dz ? 19 : 26))
    v.x += (dx * speed - v.x) * k
    v.z += (dz * speed - v.z) * k
    const oldX = p.x, oldZ = p.z
    p.x += v.x * dt
    p.z += v.z * dt
    this.constrain()
    if (this.support) {
      this.groundSpeed = min(hypot(v.x, v.z), hypot(p.x - oldX, p.z - oldZ) / dt)
      this.groundDistance += this.groundSpeed * dt
    }
    const oldY = p.y
    const contact = this.floor(oldY + (this.support ? 0.044 : 0.006), LANDING_MARGIN)
    if (this.support && (oldY - contact > 0.045 || !this.found)) this.support = null
    if (!this.support) {
      this.grace = max(0, this.grace - dt)
      v.y -= GRAVITY * dt
      p.y += v.y * dt
    }
    if (this.support || (this.found && v.y <= 0 && p.y <= contact && oldY >= contact - 0.007)) {
      p.y = contact
      v.y = 0
      this.support = this.found
      this.grace = COYOTE
      if (this.atCabinet) this.safeSide = 'cabinet'
      else if (p.z >= T.minZ) this.safeSide = 'desk'
      const support = this.support
      const ledge = support === 'ruler' ? this.field.metal[0] : support === 'clip' ? this.field.metal[1] :
        support === 'shelf' ? ARCHIVE.shelf : support === 'stand' ? STAND :
        support instanceof Paper ? support.now : undefined
      if (ledge) {
        const bounds = support instanceof Paper ? support.config : support === 'shelf' ? ARCHIVE.shelf :
          support === 'stand' ? STAND : ARCHIVE.metal[0]
        if (!dx && abs(p.x - ledge.x) > bounds.w * 0.34) p.x += (ledge.x - p.x) * 0.04
        if (!dz && abs(p.z - ledge.z) > bounds.d * 0.34) p.z += (ledge.z - p.z) * 0.04
      }
    }
    if (p.y < T.surfaceY - 0.245) {
      this.recoveries++
      this.recovering = 0.42
      Object.assign(this.recoveryFrom, p)
      this.vel.x = this.vel.z = this.vel.y = 0
    }
    const below = this.floor(p.y + 0.006, 0.003)
    this.shadowY = isFinite(below) ? below : this.onGround ? p.y : 0.022
  }

  update(dt: number, dx: number, dz: number, running: boolean, active = true) {
    this.groundDistance = 0
    this.remainder += min(0.1, dt)
    while (this.remainder + 1e-10 >= DESK_STEP) {
      this.remainder -= DESK_STEP
      this.step(dx, dz, running, active)
    }
  }
}
