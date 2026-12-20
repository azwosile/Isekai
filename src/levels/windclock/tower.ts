import {
  COURSE_STEP, createSeasonSimulation, respawnAtCheckpoint, stepSeasonSimulation, switchSeason,
  type SeasonBell, type SeasonInput, type SeasonSlab, type SeasonId,
} from '../../world2d/season-course.ts'
import { TURNAROUND_SPIN_POSES, type PrismPoseId } from '../prism-combat/atlas.ts'
import { GlassBell } from './rewind.ts'
import type { SketchIndex, Slot, WindProgress } from './progress.ts'

export const TERMINAL = { x: 7190, y: -740 } as const
export const SKETCH_WALLS = [
  { id: 0 as SketchIndex, x: 1690, y: 200, w: 56, h: 190, label: '废稿拱门 I' },
  { id: 1 as SketchIndex, x: 6055, y: -930, w: 56, h: 190, label: '废稿石门 II' },
] as const
// Backwards-compatible alias for the first sketch obstacle.
export const SKETCH_WALL = SKETCH_WALLS[0]

export const RETURN_PADS = [
  { x: 96, y: 710, slabId: 0, label: '回相片桌' },
  { x: 1445, y: 390, slabId: 1, label: '回相片桌' },
  { x: 2155, y: 64, slabId: 2, label: '回相片桌' },
  { x: 4585, y: -502, slabId: 4, label: '回相片桌' },
  { x: 5945, y: -740, slabId: 5, label: '回相片桌' },
] as const
export const NODES = [
  { x: 1560, y: 390, level: 1, label: '铁尺' },
  { x: 6265, y: -740, level: 2, label: '长尾夹' },
] as const

// Screen-space Y increases downwards. Expanded 8-terrace climb (+ 2 mid-gap seasonal pads)
// spanning all 4 seasons, B+C magnet slots, 2 architectural Sketch Drafts, and 4 Prism Petal Spirits.
const TERRACES: readonly (readonly [number, number, number, 0 | 1 | 2, SeasonSlab['kind']])[] = [
  [0, 710, 420, 0, 'stone'],       // 0: Entry Terrace
  [1380, 390, 580, 1, 'stone'],    // 1: Node I + Sketch #1 + Spring Blossom Bud
  [2090, 64, 420, 2, 'stone'],     // 2: Prism Drifter + Summer Ice Barrier + Glass Bell 12
  [3150, -225, 400, 2, 'stone'],   // 3: Prism Weaver + Glass Bell 14 + Autumn Tailwind entrance
  [4520, -502, 400, 1, 'stone'],   // 4: Prism Dasher + Return Pad + Upper Iron Gap (Needs C slot)
  [5880, -740, 560, 1, 'stone'],   // 5: Sketch #2 + Node II (Binder Clip)
  [6440, -740, 320, 1, 'thorns'],  // 6: Winter Snow-Capped Thorns
  [6760, -740, 590, 0, 'stone'],   // 7: Prism Shield Spirit + Print Terminal
  [2688, -36, 122, 2, 'lotus'],    // 8: Summer Sinking Lotus mid-gap rest pad (Gap 2->3, tightened)
  [3958, -372, 124, 1, 'crumbling'], // 9: Autumn Crumbling Leaf mid-gap rest pad (Gap 3->4, tightened)
] as const
const ENTRY_X = 225

export const IRON_ARC_REACH = 385
export interface IronBellPose {
  readonly x: number
  readonly y: number
  readonly targetX: number
  readonly targetY: number
}

// Lower Iron Bells (Fe 1, Fe 2) across Gap 0->1 (420 -> 1380, span 960 px).
// Unaligned slots push Fe 1 > 745 px & high (beyond jump+dash+slash max reach) OR bunch Fe 2 > 700 px short of Terrace 1!
// ONLY slot_b connects all 3 arcs smoothly (420 -> 695 -> 1045 -> 1380).
export const LOWER_IRON_TARGETS: Record<Slot, readonly [IronBellPose, IronBellPose]> = {
  none: [
    { x: 1235, y: 468, targetX: 1310, targetY: 392 },
    { x: 1310, y: 392, targetX: 1480, targetY: 390 },
  ],
  slot_a: [
    { x: 525, y: 586, targetX: 675, targetY: 518 },
    { x: 675, y: 518, targetX: 910, targetY: 460 },
  ],
  slot_b: [
    { x: 695, y: 572, targetX: 1045, targetY: 436 },
    { x: 1045, y: 436, targetX: 1485, targetY: 390 },
  ],
  slot_c: [
    { x: 1175, y: 478, targetX: 1295, targetY: 404 },
    { x: 1295, y: 404, targetX: 1480, targetY: 390 },
  ],
}

// Upper Iron Bells (Fe 3, Fe 4) across Gap 4->5 (4920 -> 5880, span 960 px).
// ONLY slot_c aligns all 3 arcs cleanly (4920 -> 5215 -> 5560 -> 5880)!
export const UPPER_IRON_TARGETS: Record<Slot, readonly [IronBellPose, IronBellPose]> = {
  none: [
    { x: 5735, y: -718, targetX: 5810, targetY: -740 },
    { x: 5810, y: -740, targetX: 5980, targetY: -740 },
  ],
  slot_a: [
    { x: 5015, y: -598, targetX: 5155, targetY: -654 },
    { x: 5155, y: -654, targetX: 5380, targetY: -690 },
  ],
  slot_b: [
    { x: 5040, y: -608, targetX: 5185, targetY: -664 },
    { x: 5185, y: -664, targetX: 5410, targetY: -700 },
  ],
  slot_c: [
    { x: 5215, y: -612, targetX: 5560, targetY: -700 },
    { x: 5560, y: -700, targetX: 5985, targetY: -740 },
  ],
}

// Backwards-compatible X-pair lookup for lower iron bells.
export const IRON_TARGETS: Record<Slot, readonly [number, number]> = {
  none: [LOWER_IRON_TARGETS.none[0].x, LOWER_IRON_TARGETS.none[1].x],
  slot_a: [LOWER_IRON_TARGETS.slot_a[0].x, LOWER_IRON_TARGETS.slot_a[1].x],
  slot_b: [LOWER_IRON_TARGETS.slot_b[0].x, LOWER_IRON_TARGETS.slot_b[1].x],
  slot_c: [LOWER_IRON_TARGETS.slot_c[0].x, LOWER_IRON_TARGETS.slot_c[1].x],
}

export type TowerSpiritKind = 'drifter' | 'weaver' | 'dasher' | 'shield'
export type TowerSpiritState = 'patrol' | 'charge' | 'dash' | 'stagger' | 'defeated'
export type CombatSfxKind = 'slash' | 'parry' | 'break' | 'shatter' | 'frost' | 'clank'

export interface CombatEffectEvent {
  readonly sfx: CombatSfxKind
  readonly shake: number
  readonly flash: number
}

export interface ImpactSpark {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vrot: number
  color: string
  life: number
  maxLife: number
}

export interface ImpactRing {
  x: number
  y: number
  r: number
  maxR: number
  color: string
  life: number
  maxLife: number
}

export interface ImpactSlash {
  x: number
  y: number
  angle: number
  length: number
  color: string
  life: number
  maxLife: number
}

export interface TowerSpirit {
  readonly id: string
  readonly kind: TowerSpiritKind
  readonly name: string
  readonly slabId: number
  readonly homeX: number
  readonly homeY: number
  readonly minX: number
  readonly maxX: number
  readonly maxHp: number
  readonly scale: number
  readonly radius: number
  x: number
  y: number
  vx: number
  knockVx: number
  knockVy: number
  knockX: number
  knockY: number
  squash: number
  face: -1 | 1
  hp: number
  shielded: boolean
  frostFrozen: boolean
  state: TowerSpiritState
  timer: number
  cooldown: number
  flash: number
  bobPhase: number
  spinPhase: number
  chargeProgress: number
  dashDir: -1 | 1
  defeatTimer: number
  pose: PrismPoseId
}

export interface TowerPetal {
  readonly id: number
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  spin: number
  life: number
  color: string
  parried: boolean
  sourceId: string
}

export interface CombatPopup {
  x: number
  y: number
  text: string
  color: string
  life: number
  maxLife: number
}

function makeSpirit(spec: {
  id: string; kind: TowerSpiritKind; name: string; slabId: number
  homeX: number; homeY: number; minX: number; maxX: number
  maxHp: number; scale: number; radius: number; vx: number
  shielded: boolean; bobPhase: number; cooldown: number; pose: PrismPoseId
}): TowerSpirit {
  return {
    ...spec,
    x: spec.homeX,
    y: spec.homeY,
    knockVx: 0,
    knockVy: 0,
    knockX: 0,
    knockY: 0,
    squash: 0,
    face: -1,
    hp: spec.maxHp,
    frostFrozen: false,
    state: 'patrol',
    timer: 0,
    flash: 0,
    spinPhase: 0,
    chargeProgress: 0,
    dashDir: -1,
    defeatTimer: 0,
  }
}

function makeSpirits(): TowerSpirit[] {
  return [
    makeSpirit({
      id: 'prism-drifter',
      kind: 'drifter',
      name: '折光游瓣',
      slabId: 2,
      homeX: 2305,
      homeY: -32,
      minX: 2215,
      maxX: 2365,
      maxHp: 2,
      scale: 0.24,
      radius: 36,
      vx: -92,
      shielded: false,
      bobPhase: 0.2,
      cooldown: 1.25,
      pose: 'hover',
    }),
    makeSpirit({
      id: 'prism-weaver',
      kind: 'weaver',
      name: '折光纺瓣',
      slabId: 3,
      homeX: 3355,
      homeY: -322,
      minX: 3225,
      maxX: 3475,
      maxHp: 2,
      scale: 0.26,
      radius: 39,
      vx: -76,
      shielded: false,
      bobPhase: 0.9,
      cooldown: 0.96,
      pose: 'hover',
    }),
    makeSpirit({
      id: 'prism-dasher',
      kind: 'dasher',
      name: '折光突刺',
      slabId: 4,
      homeX: 4760,
      homeY: -598,
      minX: 4655,
      maxX: 4865,
      maxHp: 2,
      scale: 0.265,
      radius: 40,
      vx: -96,
      shielded: false,
      bobPhase: 1.4,
      cooldown: 1.12,
      pose: 'threeq_left',
    }),
    makeSpirit({
      id: 'prism-shield',
      kind: 'shield',
      name: '折光护盾灵',
      slabId: 7,
      homeX: 6975,
      homeY: -822,
      minX: 6880,
      maxX: 7065,
      maxHp: 2,
      scale: 0.295,
      radius: 44,
      vx: -60,
      shielded: true,
      bobPhase: 2.1,
      cooldown: 1.32,
      pose: 'front',
    }),
  ]
}

function bell(id: number, x: number, y: number, targetX: number, targetY: number, sway = 0) {
  return {
    id, x, y, baseY: y, retractedY: y, kind: 'autumn' as const, season: 'summer' as SeasonId,
    sway, height: 288, speed: 496, targetX, targetY,
    ring: 0, lock: 0, lit: false, hitDir: 1, kick: 0,
  } satisfies SeasonBell
}

function makeTower() {
  const sim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'summer' })
  sim.assist = true // Hold J to strike whenever a chime enters reach.
  sim.slabs = TERRACES.map(([x, y, w, visualType, kind], id): SeasonSlab => ({
    id, x, y, w, visualType, kind, stateTimer: 0, brokenTimer: 0, sinkOffset: 0,
  }))
  sim.leaves = []
  // Summer (2): Ice barrier on Terrace 2 + Hanging Icicle above Gap 2->3 lotus pad.
  sim.barriers = [{
    id: 0, x: 2420, y: -116, w: 28, h: 180, meltVisual: 0,
  }]
  sim.icicles = [
    { id: 0, x: 2745, y: -255, w: 38, h: 130, meltVisual: 0 },
    // Leave headroom for the full autumn relay arc from bell 14 to 15.
    { id: 1, x: 4015, y: -846, w: 38, h: 132, meltVisual: 0 },
  ]
  sim.buds = []
  // Autumn (3): Golden gale tailwind tunnel across Gap 3->4.
  sim.tailwinds = [{
    id: 0, x: 3530, y: -610, w: 980, h: 420, boostVx: 720,
  }]
  sim.guards = []
  // Level 2 is a continuous multi-terrace vertical climb, not Level 1's locked rooms.
  sim.rooms = []
  sim.checkpoint = { x: ENTRY_X, ground: sim.slabs[0]! }
  respawnAtCheckpoint(sim, 'manual')
  sim.events.length = 0
  return sim
}

export class BellTower {
  readonly progress: WindProgress
  sim = makeTower()
  readonly bells = [
    bell(10, LOWER_IRON_TARGETS.none[0].x, LOWER_IRON_TARGETS.none[0].y, LOWER_IRON_TARGETS.none[0].targetX, LOWER_IRON_TARGETS.none[0].targetY),
    bell(11, LOWER_IRON_TARGETS.none[1].x, LOWER_IRON_TARGETS.none[1].y, LOWER_IRON_TARGETS.none[1].targetX, LOWER_IRON_TARGETS.none[1].targetY),
    bell(12, 2565, -54, 2890, -175),
    bell(13, 2890, -175, 3260, -225, 38),
    bell(14, 3685, -345, 4235, -455),
    bell(15, 4235, -455, 4640, -502, 44),
    bell(16, UPPER_IRON_TARGETS.none[0].x, UPPER_IRON_TARGETS.none[0].y, UPPER_IRON_TARGETS.none[0].targetX, UPPER_IRON_TARGETS.none[0].targetY),
    bell(17, UPPER_IRON_TARGETS.none[1].x, UPPER_IRON_TARGETS.none[1].y, UPPER_IRON_TARGETS.none[1].targetX, UPPER_IRON_TARGETS.none[1].targetY),
  ]
  readonly glass = [new GlassBell(12), new GlassBell(14)]
  readonly spirits: TowerSpirit[] = makeSpirits()
  readonly petals: TowerPetal[] = []
  readonly popups: CombatPopup[] = []
  readonly impactSparks: ImpactSpark[] = []
  readonly impactRings: ImpactRing[] = []
  readonly impactSlashes: ImpactSlash[] = []
  readonly combatEffects: CombatEffectEvent[] = []
  readonly hits = new Set<number>()
  private budReady = false
  private nextPetalId = 1
  private playerHurtCooldown = 0
  private slashHandledSwing = false
  private prevStrike = 0
  private sparkSeed = 9187
  sketchThudTimers: [number, number] = [0, 0]
  sketchThuds = 0
  rewinds = 0
  shatteredCount = 0
  spiritShatters = 0
  parries = 0
  breaks = 0
  shieldClanks = 0

  constructor(progress: WindProgress) {
    this.progress = progress
    this.refreshBells()
  }

  private rand() {
    this.sparkSeed = (Math.imul(this.sparkSeed, 1664525) + 1013904223) | 0
    return (this.sparkSeed >>> 0) / 4294967296
  }

  get atFirst() { return this.sim.player.on?.id === 1 }
  get atSecond() { return this.sim.player.on?.id === 5 }
  get guardSpirit() { return this.spirits[3]! }
  get guardDown() { return this.guardSpirit.state === 'defeated' }
  get sketchBlocking() { return !this.progress.sketchErased }
  get sketch2Blocking() { return !this.progress.sketch2Erased }
  get lowerArcsConnected() {
    const left = this.bells[0]!.x, right = this.bells[1]!.x
    return left - 412 <= IRON_ARC_REACH && Math.abs(right - left) <= IRON_ARC_REACH && 1398 - right <= IRON_ARC_REACH
  }
  get ironLit() { return this.hits.has(10) && this.hits.has(11) }
  get upperIronLit() { return this.hits.has(16) && this.hits.has(17) }
  get nearGate() {
    const p = this.sim.player
    return this.progress.level === 2 && this.guardDown && p.on?.id === 7 && Math.abs(p.x - TERMINAL.x) < 204
  }
  get returnPad() {
    const p = this.sim.player
    if (!p.on) return null
    for (const pad of RETURN_PADS) {
      if (p.on.id === pad.slabId && Math.abs(p.x - pad.x) < 105) return pad
    }
    return null
  }
  // On landing, the right half of the pad overlaps the relay. Keep the
  // left half available for an intentional return, even before activation.
  get interaction() {
    if (this.nearGate) return 'terminal'
    const pad = this.returnPad
    const node = this.node
    if (pad && (!node || this.sim.player.x < pad.x)) return 'return'
    if (!node) return null
    if (node.level === 1) return this.ironLit ? 'first' : 'unlit'
    return this.upperIronLit || this.glass.every(g => g.struck) ? 'second' : 'unlit'
  }

  get canRewindGlass() { return this.progress.watch && this.nearestGlass() !== null }
  get node() {
    const p = this.sim.player
    if (this.atFirst && this.progress.level === 0 && Math.abs(p.x - NODES[0].x) < 355) return NODES[0]
    if (this.atSecond && this.progress.level === 1 && !this.sketch2Blocking && Math.abs(p.x - NODES[1].x) < 310) return NODES[1]
    return null
  }
  get iceBlocking() {
    return this.sim.season !== 'summer' && this.sim.barriers.length > 0
  }

  setSeason(next: SeasonId) {
    if (!switchSeason(this.sim, next)) return false
    this.syncSpiritsSeason()
    this.refreshBells()
    return true
  }

  private syncSpiritsSeason() {
    const winter = this.sim.season === 'winter'
    for (const s of this.spirits) {
      if (s.state === 'defeated') continue
      if (s.kind === 'shield') {
        s.frostFrozen = winter && s.shielded
      }
    }
  }

  sync(dt: number, snap = false) {
    const wind = this.progress.wind
    const next = wind === 'off' ? 'autumn' : wind
    if (this.sim.season !== next) {
      this.sim.season = next
      this.refreshBells()
    }
    this.syncSpiritsSeason()
    const lower = LOWER_IRON_TARGETS[this.progress.slot]
    const upper = UPPER_IRON_TARGETS[this.progress.slot]
    const k = snap ? 1 : 1 - Math.exp(-dt * 8.2)
    for (let i = 0; i < 2; i++) {
      const lb = this.bells[i]!
      const lt = lower[i]!
      lb.x += (lt.x - lb.x) * k
      lb.y += (lt.y - lb.y) * k
      lb.baseY = lb.retractedY = lb.y
      lb.targetX = lt.targetX
      lb.targetY = lt.targetY

      const ub = this.bells[6 + i]!
      const ut = upper[i]!
      ub.x += (ut.x - ub.x) * k
      ub.y += (ut.y - ub.y) * k
      ub.baseY = ub.retractedY = ub.y
      ub.targetX = ut.targetX
      ub.targetY = ut.targetY
    }
    if (this.progress.level && !this.budReady) {
      this.budReady = true
      this.sim.buds.push({
        id: 0, x: 1855, y: 390, bounceVy: 1750,
        updraftLeft: 1765, updraftRight: 1960, updraftTopY: -30, cooldown: 0, pulse: 0,
      })
    }
  }

  private refreshBells() {
    this.sim.bells.length = 0
    for (const b of this.bells) {
      b.season = this.sim.season
      if (!this.glass.some(g => g.id === b.id && g.broken)) this.sim.bells.push(b)
    }
  }

  nearestGlass() {
    const p = this.sim.player
    for (const g of this.glass) {
      const b = this.bells[g.id - 10]!
      if (g.broken && !g.restoring && Math.hypot(p.x - b.x, (p.y - 46 - b.y) * 0.8) < 420) return g
    }
    return null
  }

  rewind() {
    const g = this.nearestGlass()
    if (!this.progress.watch || !g || !g.start()) return false
    this.rewinds++
    return true
  }

  interact(): 'first' | 'second' | 'terminal' | 'return' | 'unlit' | null {
    const action = this.interaction
    if (action !== 'first' && action !== 'second') return action
    const n = this.node!
    if (!this.progress.activate(n.level)) return null
    this.sync(0)
    this.sim.checkpoint = { x: n.x, ground: this.sim.player.on! }
    return action
  }

  retry() {
    if (this.node && !this.ironLit) this.sim.checkpoint = { x: ENTRY_X, ground: this.sim.slabs[0]! }
    respawnAtCheckpoint(this.sim, 'manual')
  }

  clearTransient() {
    this.sim.bufferedAttack = this.sim.bufferedDash = this.sim.bufferedJump = 0
    this.sim.events.length = 0
    this.petals.length = 0
    this.combatEffects.length = 0
    this.slashHandledSwing = false
    for (const g of this.glass) g.clearTransient()
  }

  private pushPopup(x: number, y: number, text: string, color: string) {
    this.popups.push({ x, y, text, color, life: 0.96, maxLife: 0.96 })
  }

  private spawnImpactBurst(
    x: number,
    y: number,
    dirX: number,
    color: string,
    secondaryColor: string,
    count: number,
    ringR: number,
    slashAngle: number,
  ) {
    this.impactRings.push({ x, y, r: 10, maxR: ringR, color, life: 0.28, maxLife: 0.28 })
    this.impactSlashes.push({ x, y, angle: slashAngle, length: ringR * 1.45, color: '#ffffff', life: 0.16, maxLife: 0.16 })
    this.impactSlashes.push({ x, y, angle: slashAngle + Math.PI * 0.42, length: ringR * 0.95, color, life: 0.18, maxLife: 0.18 })
    for (let i = 0; i < count; i++) {
      const spread = (this.rand() - 0.5) * 1.85
      const baseAngle = dirX >= 0 ? spread : Math.PI + spread
      const spd = 210 + this.rand() * 540
      const maxLife = 0.24 + this.rand() * 0.34
      this.impactSparks.push({
        x: x + (this.rand() - 0.5) * 18,
        y: y + (this.rand() - 0.5) * 18,
        vx: Math.cos(baseAngle) * spd,
        vy: Math.sin(baseAngle) * spd - 95 - this.rand() * 110,
        size: 5 + this.rand() * 8,
        rot: this.rand() * Math.PI * 2,
        vrot: (this.rand() - 0.5) * 18,
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? color : secondaryColor,
        life: maxLife,
        maxLife,
      })
    }
  }

  private emitCombatFeel(sfx: CombatSfxKind, hitstop: number, shake: number, flash: number) {
    this.sim.freeze = Math.max(this.sim.freeze, hitstop)
    this.combatEffects.push({ sfx, shake, flash })
  }

  private applyAerialRebound(dir: number) {
    const p = this.sim.player
    if (!p.on) {
      p.vy = Math.min(p.vy, -760)
      p.vx = -dir * 165
      p.airDash = 1
      p.dash = 0
    } else {
      // Crisp micro step-back feel on grounded hit
      p.vx = -dir * 95
    }
  }

  private defeatSpirit(
    s: TowerSpirit,
    label: string,
    color: string,
    sfx: CombatSfxKind,
    hitDir: number,
  ) {
    s.hp = 0
    s.shielded = false
    s.frostFrozen = false
    s.state = 'defeated'
    s.defeatTimer = 0.92
    s.pose = 'shatter'
    s.flash = 0.32
    s.knockVx = hitDir * 440
    s.knockVy = -140
    s.squash = 1
    this.spiritShatters++
    this.pushPopup(s.x, s.y - 56, label, color)
    const heavy = sfx === 'frost' || sfx === 'break' || sfx === 'parry'
    this.emitCombatFeel(sfx, heavy ? 0.082 : 0.068, heavy ? 15 : 12, heavy ? 0.36 : 0.24)
    this.spawnImpactBurst(
      s.x,
      s.y,
      hitDir,
      color,
      sfx === 'frost' ? '#e8fbff' : '#ffd88a',
      sfx === 'frost' ? 32 : 24,
      sfx === 'frost' ? 128 : 104,
      hitDir > 0 ? -0.42 : 0.42,
    )
  }

  private stepVfx(dt: number) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i]!
      pop.life -= dt
      pop.y -= 32 * dt
      if (pop.life <= 0) this.popups.splice(i, 1)
    }
    for (let i = this.impactSparks.length - 1; i >= 0; i--) {
      const sp = this.impactSparks[i]!
      sp.life -= dt
      if (sp.life <= 0) { this.impactSparks.splice(i, 1); continue }
      sp.vy += 980 * dt
      sp.vx *= 1 - dt * 2.2
      sp.x += sp.vx * dt
      sp.y += sp.vy * dt
      sp.rot += sp.vrot * dt
    }
    for (let i = this.impactRings.length - 1; i >= 0; i--) {
      const rg = this.impactRings[i]!
      rg.life -= dt
      if (rg.life <= 0) { this.impactRings.splice(i, 1); continue }
      const u = 1 - rg.life / rg.maxLife
      rg.r = 12 + (rg.maxR - 12) * (1 - (1 - u) * (1 - u))
    }
    for (let i = this.impactSlashes.length - 1; i >= 0; i--) {
      const sl = this.impactSlashes[i]!
      sl.life -= dt
      if (sl.life <= 0) this.impactSlashes.splice(i, 1)
    }
  }

  private stepCombat(input: SeasonInput) {
    const dt = COURSE_STEP
    const p = this.sim.player
    const px = p.x
    const py = p.y - 44

    this.playerHurtCooldown = Math.max(0, this.playerHurtCooldown - dt)
    this.sketchThudTimers[0] = Math.max(0, this.sketchThudTimers[0] - dt)
    this.sketchThudTimers[1] = Math.max(0, this.sketchThudTimers[1] - dt)
    this.stepVfx(dt)

    // Track single slash window per swing using p.strike countdown
    const swingActive = p.strike > 0.02 || input.pressAttack
    if (!swingActive || p.strike > this.prevStrike + 0.01) this.slashHandledSwing = false
    this.prevStrike = p.strike
    let canHitThisSlash = swingActive && !this.slashHandledSwing

    // 1) Sketch Draft Archways collision & slash feedback (Sketch #1 on Terrace 1, Sketch #2 on Terrace 5)
    for (const wall of SKETCH_WALLS) {
      const blocking = wall.id === 0 ? this.sketchBlocking : this.sketch2Blocking
      if (!blocking) continue
      const targetSlab = wall.id === 0 ? 1 : 5
      if (p.on?.id === targetSlab && Math.abs(p.x - wall.x) < 210) {
        this.progress.markSawSketchWall(wall.id)
      }
      const inY = p.y > wall.y + 4 && p.y - 68 < wall.y + wall.h
      if (inY) {
        const leftBound = wall.x - 20
        const rightBound = wall.x + wall.w + 20
        if (p.x > leftBound && p.x < wall.x + wall.w * 0.5) {
          p.x = leftBound
          if (p.vx > 0) p.vx = 0
          this.progress.markSawSketchWall(wall.id)
        } else if (p.x >= wall.x + wall.w * 0.5 && p.x < rightBound) {
          p.x = rightBound
          if (p.vx < 0) p.vx = 0
          this.progress.markSawSketchWall(wall.id)
        }
        if (canHitThisSlash && Math.abs(p.x - wall.x) < 98) {
          this.slashHandledSwing = true
          canHitThisSlash = false
          this.sketchThudTimers[wall.id] = 0.28
          this.sketchThuds++
          this.progress.markSawSketchWall(wall.id)
          this.pushPopup(wall.x + 26, wall.y + 42, '斩不动废稿 · 回桌用橡皮擦', '#ffe49e')
          this.spawnImpactBurst(wall.x + 12, py, -p.face, '#f5ebd4', '#6d7888', 10, 56, 0.3)
          this.emitCombatFeel('clank', 0.028, 5, 0.08)
        }
      }
    }

    // 2) Prioritize J Parry against incoming Crystal Petals (super crisp hitstop + gold shockwave!)
    if (canHitThisSlash) {
      const hitX = px + p.face * 44
      for (const pt of this.petals) {
        if (pt.parried) continue
        if (Math.hypot(hitX - pt.x, py - pt.y) <= 116) {
          this.slashHandledSwing = true
          canHitThisSlash = false
          pt.parried = true
          pt.life = 1.6
          pt.color = '#ffe88a'
          this.parries++
          const src = this.spirits.find(sp => sp.id === pt.sourceId && sp.state !== 'defeated')
          if (src) {
            const dx = src.x - pt.x
            const dy = src.y - pt.y
            const d = Math.max(1, Math.hypot(dx, dy))
            pt.vx = (dx / d) * 860
            pt.vy = (dy / d) * 860
          } else {
            pt.vx = -pt.vx * 2.0
            pt.vy = -pt.vy * 2.0
          }
          this.applyAerialRebound(p.face)
          this.pushPopup(pt.x, pt.y - 28, 'PARRY! 花瓣弹反', '#ffe88a')
          this.spawnImpactBurst(pt.x, pt.y, p.face, '#ffe88a', '#9bf7ff', 22, 92, -0.55)
          this.emitCombatFeel('parry', 0.072, 11, 0.28)
          break
        }
      }
    }

    // 3) Update all 4 Prism Petal Spirits with snappy knockback, squash-and-stretch, and hit-feel
    for (const s of this.spirits) {
      s.flash = Math.max(0, s.flash - dt)
      s.squash = Math.max(0, s.squash - dt * 5.2)
      s.knockX += s.knockVx * dt
      s.knockY += s.knockVy * dt
      const damp = Math.exp(-dt * 12)
      s.knockVx *= damp
      s.knockVy *= damp
      s.knockX *= Math.exp(-dt * 9)
      s.knockY *= Math.exp(-dt * 9)

      if (s.state === 'defeated') {
        s.defeatTimer = Math.max(0, s.defeatTimer - dt)
        continue
      }

      s.bobPhase += dt * (s.frostFrozen ? 0.5 : 2.7)
      s.spinPhase += dt * (s.frostFrozen ? 0.2 : 1.55)
      s.y = s.homeY + Math.sin(s.bobPhase) * 11

      // Shield Spirit gates the final Print Terminal on Terrace 7 while active
      if (s.kind === 'shield' && p.on?.id === 7 && p.x > s.x - 52) {
        p.x = s.x - 52
        if (p.vx > 0) p.vx = 0
      }

      if (s.frostFrozen) {
        s.pose = 'front'
        s.chargeProgress = 0
        s.state = 'patrol'
      } else if (s.state === 'stagger') {
        s.timer -= dt
        s.pose = 'shatter'
        if (s.timer <= 0) {
          s.state = 'patrol'
          s.cooldown = 1.05
        }
      } else if (s.state === 'dash') {
        s.timer -= dt
        s.pose = 'profile'
        s.x = Math.max(s.minX - 24, Math.min(s.maxX + 24, s.x + s.dashDir * 440 * dt))
        if (this.playerHurtCooldown <= 0 && Math.hypot(px - s.x, py - s.y) <= s.radius + 22) {
          this.playerHurtCooldown = 0.85
          p.vx = s.dashDir * 240
          p.vy = Math.min(p.vy, -180)
          p.on = null
          this.pushPopup(px, py - 34, '闪避或蓄力时 J 破招', '#ffb4a2')
          this.emitCombatFeel('clank', 0.035, 7, 0.14)
        }
        if (s.timer <= 0) {
          s.state = 'patrol'
          s.cooldown = 1.55
        }
      } else if (s.state === 'charge') {
        s.timer += dt
        const dur = s.kind === 'dasher' ? 0.78 : 0.88
        s.chargeProgress = Math.min(1, s.timer / dur)
        s.pose = 'charge'
        s.face = px < s.x ? -1 : 1
        if (s.timer >= dur) {
          if (s.kind === 'dasher') {
            s.state = 'dash'
            s.timer = 0.36
            s.dashDir = s.face
            s.chargeProgress = 0
          } else {
            const dx = px - s.x
            const dy = py - s.y
            const dist = Math.max(1, Math.hypot(dx, dy))
            const speed = s.kind === 'shield' ? 360 : 325
            this.petals.push({
              id: this.nextPetalId++,
              x: s.x + (dx / dist) * 28,
              y: s.y + (dy / dist) * 28,
              vx: (dx / dist) * speed,
              vy: (dy / dist) * speed,
              radius: 14,
              spin: 0,
              life: 2.6,
              color: s.kind === 'shield' ? '#9cf5ff' : '#ffb8d9',
              parried: false,
              sourceId: s.id,
            })
            s.state = 'patrol'
            s.chargeProgress = 0
            s.cooldown = s.kind === 'shield' ? 2.1 : 1.75
          }
        }
      } else {
        s.x += s.vx * dt
        if (s.x < s.minX) { s.x = s.minX; s.vx = Math.abs(s.vx) }
        if (s.x > s.maxX) { s.x = s.maxX; s.vx = -Math.abs(s.vx) }
        s.face = px < s.x ? -1 : 1
        const spinIdx = Math.floor(s.spinPhase) % TURNAROUND_SPIN_POSES.length
        s.pose = s.kind === 'shield'
          ? 'front'
          : s.kind === 'drifter'
            ? (Math.sin(s.bobPhase * 0.6) > 0 ? 'hover' : TURNAROUND_SPIN_POSES[spinIdx]!)
            : TURNAROUND_SPIN_POSES[spinIdx]!

        const distToPlayer = Math.hypot(px - s.x, py - s.y)
        const activeZone = Math.abs(p.x - s.homeX) < 420 && Math.abs(p.y - (s.homeY + 90)) < 260
        if (activeZone && distToPlayer < 440 && s.kind !== 'drifter') {
          s.cooldown -= dt
          if (s.cooldown <= 0) {
            s.state = 'charge'
            s.timer = 0
            s.chargeProgress = 0
          }
        }
      }

      // Player slash hit check against Prism Petal Spirit (generous blade box + crisp feedback!)
      if (canHitThisSlash) {
        const hitX = px + p.face * 48
        const dist = Math.hypot(hitX - s.x, py - s.y)
        if (dist <= s.radius + 84) {
          this.slashHandledSwing = true
          canHitThisSlash = false
          const hitDir = s.x >= px ? 1 : -1
          if (s.frostFrozen) {
            this.applyAerialRebound(hitDir)
            this.defeatSpirit(s, 'FROST SHATTER! 冻盾斩碎', '#9cf8ff', 'frost', hitDir)
          } else if (s.state === 'charge') {
            this.breaks++
            this.applyAerialRebound(hitDir)
            this.defeatSpirit(s, 'BREAK! 蓄力破招', '#ffe68c', 'break', hitDir)
          } else if (s.shielded) {
            s.flash = 0.18
            s.squash = 0.65
            s.knockVx = hitDir * 140
            this.shieldClanks++
            this.applyAerialRebound(hitDir)
            this.pushPopup(s.x, s.y - 54, '护盾弹开 · 4 冬风冻盾或弹反', '#b7ecff')
            this.spawnImpactBurst(s.x - hitDir * 24, s.y, -hitDir, '#c6f6ff', '#ffffff', 14, 68, hitDir * 0.6)
            this.emitCombatFeel('clank', 0.036, 7, 0.12)
          } else {
            s.hp -= 1
            s.flash = 0.24
            s.squash = 1
            s.knockVx = hitDir * 340
            s.knockVy = -90
            this.applyAerialRebound(hitDir)
            if (s.hp <= 0) {
              this.defeatSpirit(s, 'SHATTER! 花灵击散', '#ffcfdf', 'shatter', hitDir)
            } else {
              s.state = 'stagger'
              s.timer = 0.44
              this.pushPopup(s.x, s.y - 48, 'SLASH! 击退', '#fff0b8')
              this.spawnImpactBurst(s.x, s.y, hitDir, '#ffb8dc', '#fff3ba', 18, 78, hitDir > 0 ? -0.35 : 0.35)
              this.emitCombatFeel('slash', 0.048, 9, 0.16)
            }
          }
        }
      }
    }

    // 4) Update Crystal Petal projectiles
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const pt = this.petals[i]!
      pt.life -= dt
      pt.spin += dt * 9
      pt.x += pt.vx * dt
      pt.y += pt.vy * dt
      if (pt.life <= 0) {
        this.petals.splice(i, 1)
        continue
      }

      if (!pt.parried) {
        if (this.playerHurtCooldown <= 0 && Math.hypot(px - pt.x, py - pt.y) <= 28) {
          this.playerHurtCooldown = 0.85
          p.vx = Math.sign(pt.vx || -1) * 230
          p.vy = Math.min(p.vy, -170)
          p.on = null
          this.petals.splice(i, 1)
          this.pushPopup(px, py - 34, '被花瓣击退 · J 可弹反', '#ffb4a2')
          this.emitCombatFeel('clank', 0.032, 7, 0.12)
          continue
        }
      } else {
        for (const s of this.spirits) {
          if (s.state === 'defeated') continue
          if (Math.hypot(pt.x - s.x, pt.y - s.y) <= s.radius + 28) {
            const hitDir = pt.vx >= 0 ? 1 : -1
            this.defeatSpirit(s, 'PARRY SHATTER! 弹反破灵', '#ffe68c', 'parry', hitDir)
            this.petals.splice(i, 1)
            break
          }
        }
      }
    }
  }

  step(input: SeasonInput) {
    const sim = this.sim
    this.sync(COURSE_STEP)
    for (const g of this.glass) {
      if (!g.restoring && !g.shattering) continue
      const wasBroken = g.broken
      g.update(COURSE_STEP)
      if (wasBroken !== g.broken) this.refreshBells()
    }
    const eventsBefore = sim.events.length
    const previous = sim.player.on
    stepSeasonSimulation(sim, input, COURSE_STEP)
    this.stepCombat(input)
    const p = sim.player

    // Trigger live on-screen glass bell shatter as the player arrives on Terrace 2 / 3
    if (p.on?.id === 2 && p.x > 2170 && this.glass[0]!.triggerShatter()) {
      this.shatteredCount++
      this.progress.markSawBrokenGlass()
      this.refreshBells()
    }
    if (p.on?.id === 3 && p.x > 3210 && this.glass[1]!.triggerShatter()) {
      this.shatteredCount++
      this.progress.markSawBrokenGlass()
      this.refreshBells()
    }

    // Track discovering the upper C-slot iron gap on Terrace 4
    if (p.on?.id === 4 && p.x > 4720 && !this.progress.upperAligned) {
      this.progress.markSawUpperIronGap()
    }

    if (!this.progress.aligned && !p.on && p.x > 460 && p.y > 460) {
      this.progress.triedUnalignedIron = true
    }

    for (let i = eventsBefore; i < sim.events.length; i++) {
      const e = sim.events[i]!
      if (e.type !== 'bellHit') continue
      this.hits.add(e.id)
      const g = this.glass.find(b => b.id === e.id)
      if (g) {
        g.shatter()
        this.shatteredCount++
        this.refreshBells()
      }
    }
    // Checkpoints only land on main permanent stone terraces (exclude lotus=8, crumbling=9, thorns=6)
    if (p.on && p.on !== previous && p.on.id < 8 && p.on.id !== 6 && p.on.id > sim.section) {
      const id = p.on.id
      if ((id !== 1 || this.ironLit) &&
          (id !== 3 || this.glass[0]!.struck) &&
          (id !== 4 || this.glass.every(g => g.struck)) &&
          (id !== 5 || this.upperIronLit) &&
          (id < 7 || (this.progress.level === 2 && this.guardDown))) {
        sim.section = id
        sim.checkpoint = { x: p.on.x + 125, ground: p.on }
      }
    }
    if (p.x > 7310) p.x = 7310
    if (!p.on && p.y > sim.checkpoint.ground.y + 370) {
      if (!this.progress.aligned && sim.checkpoint.ground.id === 0) {
        this.progress.triedUnalignedIron = true
      }
      respawnAtCheckpoint(sim, 'fall')
    }
    sim.nearTerminal = this.nearGate
  }
}
