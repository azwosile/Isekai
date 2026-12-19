import {
  COURSE_STEP, createSeasonSimulation, findTargetGuard, respawnAtCheckpoint, stepSeasonSimulation, switchSeason,
  type SeasonBell, type SeasonInput, type SeasonSlab, type SeasonId,
} from '../../world2d/season-course.ts'
import { GlassBell } from './rewind.ts'
import type { Slot, WindProgress } from './progress.ts'

export const TERMINAL = { x: 5170, y: -502 }
export const NODES = [
  { x: 1430, y: 390, level: 1, label: '铁尺' },
  { x: 4260, y: -502, level: 2, label: '长尾夹' },
] as const

// Screen-space Y increases downwards. This is one continuous climb, with
// actual world coordinates all the way from the paper edge to the print gate.
const TERRACES = [
  [0, 710, 434, 0],
  [1240, 390, 544, 1],
  [1915, 64, 395, 2],
  [2960, -225, 375, 2],
  [3990, -502, 555, 1],
  [4545, -502, 310, 1],
  [4855, -502, 565, 0],
] as const
const ENTRY_X = 235

export const IRON_TARGETS: Record<Slot, readonly [number, number]> = {
  none: [839, 1194], slot_a: [482, 710], slot_b: [572, 938], slot_c: [786, 1056],
}

function bell(id: number, x: number, y: number, targetX: number, targetY: number) {
  return {
    id, x, y, baseY: y, retractedY: y, kind: 'autumn' as const, season: 'summer' as SeasonId,
    sway: 0, height: 288, speed: 496, targetX, targetY,
    ring: 0, lock: 0, lit: false, hitDir: 1, kick: 0,
  } satisfies SeasonBell
}

function makeTower() {
  const sim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'summer' })
  sim.assist = true // Hold J to strike whenever a chime actually enters reach.
  sim.slabs = TERRACES.map(([x, y, w, visualType], id): SeasonSlab => ({
    id, x, y, w, visualType, kind: id === 5 ? 'thorns' : 'stone', stateTimer: 0, brokenTimer: 0, sinkOffset: 0,
  }))
  sim.leaves = []
  sim.barriers = []
  sim.buds = []
  sim.icicles = []
  sim.tailwinds = []
  sim.guards = [{
    id: 'last-exposure', slabId: 6, homeX: 4920, minX: 4885, maxX: 4985, x: 4920, y: TERMINAL.y,
    dir: -1, broken: false, flash: 0, phase: 'patrol', timer: 1.9, pulse: 0, frozen: false,
  }]
  sim.checkpoint = { x: ENTRY_X, ground: sim.slabs[0]! }
  respawnAtCheckpoint(sim, 'manual')
  sim.events.length = 0
  return sim
}

export class BellTower {
  readonly progress: WindProgress
  sim = makeTower()
  readonly bells = [
    bell(10, IRON_TARGETS.none[0], 564, 950, 408),
    bell(11, IRON_TARGETS.none[1], 412, 1440, 390),
    bell(12, 2350, -54, 2670, -202),
    bell(13, 2660, -175, 3140, -225),
    bell(14, 3378, -338, 3718, -475),
    bell(15, 3702, -460, 4210, -502),
  ]
  readonly glass = [new GlassBell(12), new GlassBell(14)]
  readonly hits = new Set<number>()
  private budReady = false
  rewinds = 0

  constructor(progress: WindProgress) {
    this.progress = progress
    this.refreshBells()
  }

  get atFirst() { return this.sim.player.on?.id === 1 }
  get atSecond() { return this.sim.player.on?.id === 4 }
  get guardDown() { return this.sim.guards[0]!.broken }
  get ironLit() { return this.hits.has(10) && this.hits.has(11) }
  get nearGate() {
    const p = this.sim.player
    return this.progress.level === 2 && this.guardDown && p.on?.id === 6 && Math.abs(p.x - TERMINAL.x) < 204
  }
  get node() {
    const p = this.sim.player
    if (this.atFirst && this.progress.level === 0 && Math.abs(p.x - NODES[0].x) < 287) return NODES[0]
    if (this.atSecond && this.progress.level === 1 && Math.abs(p.x - NODES[1].x) < 290) return NODES[1]
    return null
  }

  setSeason(next: SeasonId) {
    if (!switchSeason(this.sim, next)) return false
    this.refreshBells()
    return true
  }

  sync(dt: number, snap = false) {
    const wind = this.progress.wind
    const next = wind === 'off' ? 'autumn' : wind
    if (this.sim.season !== next) {
      this.sim.season = next
      this.sim.guards[0]!.frozen = next === 'winter'
      this.refreshBells()
    }
    const target = IRON_TARGETS[this.progress.slot]
    const k = snap ? 1 : 1 - Math.exp(-dt * 7.6)
    for (let i = 0; i < 2; i++) {
      const b = this.bells[i]!
      b.x += (target[i]! - b.x) * k
    }
    if (this.progress.level && !this.budReady) {
      this.budReady = true
      this.sim.buds.push({
        id: 0, x: 1680, y: 390, bounceVy: 1750, slashBounceVy: 1800,
        updraftLeft: 1590, updraftRight: 1784, updraftTopY: -30, cooldown: 0, pulse: 0,
      })
    }
  }

  private refreshBells() {
    this.sim.bells.length = 0
    for (const b of this.bells) {
      b.season = this.sim.season // the metal and glass bells are season-independent
      if (!this.glass.some(g => g.id === b.id && g.broken)) this.sim.bells.push(b)
    }
  }

  nearestGlass() {
    const p = this.sim.player
    for (const g of this.glass) {
      const b = this.bells[g.id - 10]!
      if (g.broken && !g.restoring && Math.hypot(p.x - b.x, (p.y - 46 - b.y) * 0.8) < 390) return g
    }
    return null
  }

  rewind() {
    const g = this.nearestGlass()
    if (!this.progress.watch || !g || !g.start()) return false
    this.rewinds++
    return true
  }

  interact(): 'first' | 'second' | 'terminal' | 'unlit' | null {
    if (this.nearGate) return 'terminal'
    const n = this.node
    if (!n) return null
    const lit = n.level === 1 ? this.ironLit : this.glass.every(g => g.struck)
    if (!lit) return 'unlit'
    if (!this.progress.activate(n.level)) return null
    this.sync(0)
    this.sim.checkpoint = { x: n.x, ground: this.sim.player.on! }
    return n.level === 1 ? 'first' : 'second'
  }

  retry() {
    if (this.node && !this.ironLit) this.sim.checkpoint = { x: ENTRY_X, ground: this.sim.slabs[0]! }
    respawnAtCheckpoint(this.sim, 'manual')
  }

  clearTransient() {
    this.sim.bufferedAttack = this.sim.bufferedDash = this.sim.bufferedJump = 0
    this.sim.events.length = 0
    for (const g of this.glass) g.clearTransient()
  }

  step(input: SeasonInput) {
    const sim = this.sim
    this.sync(COURSE_STEP)
    for (const g of this.glass) {
      if (!g.restoring) continue
      g.update(COURSE_STEP)
      if (!g.broken) this.refreshBells()
    }
    const eventsBefore = sim.events.length
    const previous = sim.player.on
    const assistGuard = input.holdAttack && sim.season === 'winter' && !this.guardDown && findTargetGuard(sim)
    stepSeasonSimulation(sim, assistGuard ? { ...input, pressAttack: true } : input, COURSE_STEP)
    const p = sim.player
    for (let i = eventsBefore; i < sim.events.length; i++) {
      const e = sim.events[i]!
      if (e.type !== 'bellHit') continue
      this.hits.add(e.id)
      const g = this.glass.find(b => b.id === e.id)
      if (g) {
        g.shatter()
        this.refreshBells()
      }
    }
    if (p.on && p.on !== previous && p.on.id > sim.section && p.on.id !== 5) {
      const id = p.on.id
      // A missed link must remain reachable after a fall or manual retry.
      if ((id !== 1 || this.ironLit) && (id !== 3 || this.glass[0]!.struck) &&
          (id < 4 || this.glass.every(g => g.struck)) && (id < 6 || (this.progress.level === 2 && this.guardDown))) {
        sim.section = id
        sim.checkpoint = { x: p.on.x + 136, ground: p.on }
      }
    }
    // Catch a held direction on a puzzle ledge. A deliberate jump still
    // leaves it, and completed relays never block the next jump.
    const id = p.on?.id
    const stop = (id === 1 && !this.progress.level) || (id === 4 && this.progress.level < 2) ||
      (id === 2 && this.glass[0]!.broken) || (id === 3 && this.glass[1]!.broken)
    if (p.on && stop) {
      const edge = p.on.x + p.on.w - (id === 1 ? 196 : 60)
      if (p.x > edge) {
        p.x = edge
        p.vx = 0
      }
    }
    if (p.x > 5360) p.x = 5360
    if (!p.on && p.y > sim.checkpoint.ground.y + 360) respawnAtCheckpoint(sim, 'fall')
    sim.nearTerminal = this.nearGate
  }
}
