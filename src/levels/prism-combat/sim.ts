/**
 * Deterministic 2D 《棱瓣回廊 · 四季折光战》 (Prism Cloister × Four-Season Mechanics).
 * Unifies Level 1's full Four-Season Cloister setpieces (`src/world2d/season-course.ts`)
 * with the Prism Petal Spirit combat loop:
 * - Strictly NO double-jump: single-jump + 1 rechargeable Air-Dash + mid-air season switch (45ms micro-hitstop)
 * - Spring: Blossom Buds (step bounce & ↓+J 春绽强弹) + Floral Updrafts + unfurling Vine Chimes
 * - Summer: Sinking Lotus Pads (0.45s/1.65s) + melted Ice Barriers & Hanging Icicles + Thermal Chimes
 * - Autumn: Golden Gale Tailwind Tunnels + Crumbling Leaf Ledges (0.55s/1.85s) + Autumn Chimes
 * - Winter: Frozen Streams + Ice-Slide Boost + Snow-Capped Thorns + frozen swaying Winter Chimes +
 *           Frost-Stasis Shield Break on Prism Shield Spirits
 * - Combat: Charge BREAK, Petal Projectile PARRY, Down-Slash POGO, 02:17 Chrono Watch (K), 4 Seasonal Leaves
 */

import {
  COURSE_STEP,
  CRUMBLE_DURATION,
  CRUMBLE_REGEN_DURATION,
  LOTUS_REGEN_DURATION,
  LOTUS_SINK_DURATION,
  MOVEMENT_PROFILES,
  SEASON_AIR_HITSTOP,
  SEASON_ORDER,
  SWING_DURATION,
  type BellKind,
  type BlossomBud,
  type HangingIcicle,
  type IceBarrier,
  type MovementProfile,
  type SeasonId,
  type SeasonLeaf,
  type SlabKind,
  type TailwindTunnel,
} from '../../world2d/season-course.ts'
import { TURNAROUND_SPIN_POSES, type PrismPoseId } from './atlas.ts'

export {
  COURSE_STEP,
  CRUMBLE_DURATION,
  CRUMBLE_REGEN_DURATION,
  LOTUS_REGEN_DURATION,
  LOTUS_SINK_DURATION,
  MOVEMENT_PROFILES,
  SEASON_AIR_HITSTOP,
  SEASON_ORDER,
  SWING_DURATION,
  type BellKind,
  type BlossomBud,
  type HangingIcicle,
  type IceBarrier,
  type MovementProfile,
  type SeasonId,
  type SeasonLeaf,
  type SlabKind,
  type TailwindTunnel,
}

export const PRISM_WORLD_END = 5200
export const PRISM_WORLD_HEIGHT = 900
export const PRISM_TERMINAL = { x: 4990, y: 585 } as const
export const WATCH_DURATION = 2.8
export const WATCH_COOLDOWN = 5.0
export const PLAYER_MAX_HP = 5

export type SlashDir = 'forward' | 'up' | 'down'
export type SpiritKind = 'drifter' | 'weaver' | 'shield' | 'dasher' | 'apex'
export type SpiritState =
  | 'patrol'
  | 'charge'
  | 'cast'
  | 'dash_telegraph'
  | 'dash'
  | 'stagger'
  | 'defeated'

export interface CombatSlab {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly oneWay: boolean
  readonly visualType: 0 | 1 | 2
  readonly kind: SlabKind
  readonly zone: number
  readonly label?: string
  stateTimer: number
  brokenTimer: number
  sinkOffset: number
}

export interface CombatBell {
  readonly id: number
  readonly x: number
  readonly baseY: number
  readonly retractedY: number
  readonly kind: BellKind
  readonly season: SeasonId
  readonly sway: number
  readonly bounceVy: number
  readonly boostVx: number
  y: number
  ring: number
  lock: number
  hitDir: number
  kick: number
}

export interface PrismSpirit {
  readonly id: string
  readonly kind: SpiritKind
  readonly name: string
  readonly zone: number
  readonly wave: number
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
  vy: number
  face: -1 | 1
  hp: number
  shielded: boolean
  shieldBrokenTimer: number
  frostFrozen: boolean
  state: SpiritState
  timer: number
  cooldown: number
  flash: number
  bobPhase: number
  spinPhase: number
  chargeProgress: number
  dashTargetX: number
  dashTargetY: number
  dashDirX: number
  dashDirY: number
  attackCycle: number
  defeatTimer: number
  pose: PrismPoseId
  active: boolean
}

export interface PetalProjectile {
  readonly id: number
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  spin: number
  life: number
  maxLife: number
  color: string
  parried: boolean
  sourceId: string
}

export interface CombatPlayer {
  x: number
  y: number
  vx: number
  vy: number
  face: -1 | 1
  hp: number
  maxHp: number
  on: CombatSlab | null
  dropSlab: CombatSlab | null
  grace: number
  airDash: number
  dash: number
  dashCD: number
  dashDir: -1 | 1
  strike: number
  slashCD: number
  slashDir: SlashDir
  slashHitIds: string[]
  invuln: number
  hurt: number
  refresh: number
  land: number
  run: number
  chain: number
  bounce: number
  boost: number
  inUpdraft: boolean
  inTailwind: boolean
  onIce: boolean
}

export interface CombatInput {
  readonly axis: -1 | 0 | 1
  readonly up: boolean
  readonly down: boolean
  readonly holdJump: boolean
  readonly pressJump?: boolean
  readonly pressDash?: boolean
  readonly pressAttack?: boolean
  readonly pressWatch?: boolean
  readonly pressInteract?: boolean
  readonly season?: SeasonId | undefined
  readonly cycleSeason?: boolean
}

export type CombatEvent =
  | { readonly type: 'season'; readonly season: SeasonId; readonly x: number; readonly y: number; readonly midAir: boolean }
  | { readonly type: 'jump'; readonly x: number; readonly y: number; readonly iceBoost: boolean }
  | { readonly type: 'dash'; readonly x: number; readonly y: number; readonly dir: -1 | 1 }
  | { readonly type: 'land'; readonly x: number; readonly y: number; readonly speed: number }
  | { readonly type: 'slash'; readonly x: number; readonly y: number; readonly dir: SlashDir; readonly face: -1 | 1 }
  | { readonly type: 'budBounce'; readonly id: number; readonly boosted: boolean; readonly x: number; readonly y: number }
  | { readonly type: 'bellHit'; readonly x: number; readonly y: number; readonly kind: BellKind; readonly chain: number }
  | { readonly type: 'bellBlocked'; readonly x: number; readonly y: number; readonly needSeason: SeasonId }
  | { readonly type: 'spiritHit'; readonly x: number; readonly y: number; readonly kind: 'hit' | 'break' | 'pogo' | 'shieldBreak' | 'frostShatter' | 'parryHit'; readonly damage: number; readonly chain: number }
  | { readonly type: 'spiritClank'; readonly x: number; readonly y: number }
  | { readonly type: 'spiritDefeat'; readonly x: number; readonly y: number; readonly name: string; readonly apex: boolean }
  | { readonly type: 'spiritCast'; readonly x: number; readonly y: number }
  | { readonly type: 'parry'; readonly x: number; readonly y: number }
  | { readonly type: 'leaf'; readonly id: number; readonly season: SeasonId; readonly x: number; readonly y: number; readonly total: number }
  | { readonly type: 'watch'; readonly x: number; readonly y: number }
  | { readonly type: 'playerHurt'; readonly x: number; readonly y: number; readonly hp: number }
  | { readonly type: 'respawn'; readonly x: number; readonly y: number; readonly reason: 'fall' | 'water' | 'thorns' | 'icicle' | 'ko' | 'retry' }
  | { readonly type: 'zoneClear'; readonly zone: number }
  | { readonly type: 'waveSpawn'; readonly wave: number }
  | { readonly type: 'complete' }

export interface CombatStats {
  elapsed: number
  defeated: number
  totalSpirits: number
  breaks: number
  parries: number
  pogos: number
  seasonSwitches: number
  leaves: number
  totalLeaves: number
  bestChain: number
  hitsTaken: number
}

export interface CombatBlossomBud extends BlossomBud {
  readonly slashBounceVy: number
}

export interface PrismCombatSim {
  style: 0 | 1
  season: SeasonId
  player: CombatPlayer
  slabs: CombatSlab[]
  buds: CombatBlossomBud[]
  barriers: IceBarrier[]
  icicles: HangingIcicle[]
  tailwinds: TailwindTunnel[]
  bells: CombatBell[]
  leaves: SeasonLeaf[]
  spirits: PrismSpirit[]
  projectiles: PetalProjectile[]
  nextProjectileId: number
  zone: number
  clearedZones: [boolean, boolean, boolean]
  courtyardLocked: boolean
  courtyardWave: 0 | 1 | 2
  terminalUnlocked: boolean
  nearTerminal: boolean
  completed: boolean
  checkpoint: { x: number; y: number; zone: number }
  watchTime: number
  watchCD: number
  chimeClock: number
  hitstop: number
  clock: number
  bufferedJump: number
  bufferedDash: number
  bufferedAttack: number
  stats: CombatStats
  events: CombatEvent[]
}

export const ZONE_TITLES: readonly [string, string, string] = [
  '01 · 冰河花风试刃台',
  '02 · 荷叶雪棘折光廊',
  '03 · 四季协奏终演庭',
]

export const ZONE_HINTS: readonly [string, string, string] = [
  '按 4 切「冬」冰滑越过冻溪交战游灵；按 1 切「春」踩或 ↓+J 下劈花苞升入上层走廊',
  '2「夏」踩荷叶并融冰障/冰锥，4「冬」过雪棘并冻碎棱盾灵护壳，3「秋」顺风脆板接 1「春」藤铃跃入终庭',
  '灵活切换春夏秋冬借花苞、荷叶、顺风与霜铃连携清场两波折光主灵，再冻冰桥启动 3D 打印终端',
]

function makeCombatSlabs(): CombatSlab[] {
  const defs: readonly Omit<CombatSlab, 'stateTimer' | 'brokenTimer' | 'sinkOffset'>[] = [
    // Zone 0: Start -> Frozen Stream -> Combat Terrace + Upper Ledge
    { id: 0, x: -120, y: 650, w: 600, oneWay: false, visualType: 0, kind: 'stone', zone: 0, label: '起点石台' },
    { id: 1, x: 470, y: 650, w: 390, oneWay: false, visualType: 1, kind: 'water', zone: 0, label: '冬霜冻溪' },
    { id: 2, x: 850, y: 650, w: 580, oneWay: false, visualType: 0, kind: 'stone', zone: 0, label: '试刃花台' },
    { id: 3, x: 930, y: 448, w: 250, oneWay: true, visualType: 1, kind: 'stone', zone: 0, label: '观战高台' },
    // Zone 1: Entry Terrace -> Summer Lotus -> Combat Deck -> Winter Snow Thorns -> Autumn Crumbling Leaf
    { id: 4, x: 1520, y: 480, w: 340, oneWay: false, visualType: 0, kind: 'stone', zone: 1, label: '晴澜廊口' },
    { id: 5, x: 1920, y: 492, w: 215, oneWay: true, visualType: 2, kind: 'lotus', zone: 1, label: '荷叶浮台' },
    { id: 6, x: 2190, y: 505, w: 460, oneWay: false, visualType: 0, kind: 'stone', zone: 1, label: '折光中庭' },
    { id: 7, x: 2640, y: 505, w: 380, oneWay: false, visualType: 1, kind: 'thorns', zone: 1, label: '雪盖荆棘道' },
    { id: 8, x: 3080, y: 475, w: 205, oneWay: true, visualType: 2, kind: 'crumbling', zone: 1, label: '落叶脆板' },
    // Zone 2: Four-Season Grand Courtyard -> Frozen Finale Bridge -> Printer Terminal
    { id: 9, x: 3480, y: 585, w: 1120, oneWay: false, visualType: 0, kind: 'stone', zone: 2, label: '四季终演庭' },
    { id: 10, x: 3600, y: 432, w: 225, oneWay: true, visualType: 2, kind: 'lotus', zone: 2, label: '夏荷战台' },
    { id: 11, x: 4255, y: 432, w: 225, oneWay: true, visualType: 2, kind: 'crumbling', zone: 2, label: '秋脆战台' },
    { id: 12, x: 3920, y: 372, w: 240, oneWay: true, visualType: 1, kind: 'stone', zone: 2, label: '中央棱台' },
    { id: 13, x: 4590, y: 585, w: 230, oneWay: false, visualType: 1, kind: 'water', zone: 2, label: '冻瀑终桥' },
    { id: 14, x: 4810, y: 585, w: 390, oneWay: false, visualType: 0, kind: 'stone', zone: 2, label: '打印终台' },
  ]
  return defs.map((d) => ({ ...d, stateTimer: 0, brokenTimer: 0, sinkOffset: 0 }))
}

function makeCombatBuds(): CombatBlossomBud[] {
  return [
    {
      id: 0,
      x: 1350,
      y: 650,
      bounceVy: 1245,
      slashBounceVy: 1365,
      updraftLeft: 1275,
      updraftRight: 1465,
      updraftTopY: 255,
      cooldown: 0,
      pulse: 0,
    },
    {
      id: 1,
      x: 3555,
      y: 585,
      bounceVy: 1220,
      slashBounceVy: 1340,
      updraftLeft: 3490,
      updraftRight: 3635,
      updraftTopY: 210,
      cooldown: 0,
      pulse: 0,
    },
  ]
}

function makeCombatBarriers(): IceBarrier[] {
  return [{ id: 0, x: 2150, y: 275, w: 34, h: 235, meltVisual: 0 }]
}

function makeCombatIcicles(): HangingIcicle[] {
  return [{ id: 0, x: 2805, y: 235, w: 54, h: 165, meltVisual: 0 }]
}

function makeCombatTailwinds(): TailwindTunnel[] {
  return [
    { id: 0, x: 2220, y: 245, w: 720, h: 220, boostVx: 640 },
    { id: 1, x: 3650, y: 215, w: 780, h: 205, boostVx: 635 },
  ]
}

function makeCombatBells(initialSeason: SeasonId): CombatBell[] {
  const defs: readonly [number, number, BellKind, SeasonId, number, number, number][] = [
    // Zone 0 high thermal chime
    [1120, 345, 'thermal', 'summer', 0, 860, 520],
    // Zone 1 autumn combat chime + spring vine bridge chime into Zone 2
    [2480, 335, 'autumn', 'autumn', 0, 810, 540],
    [3355, 425, 'vine', 'spring', 0, 850, 560],
    // Zone 2 Courtyard three-season aerial circuit
    [3825, 280, 'thermal', 'summer', 0, 865, 520],
    [4255, 280, 'winter', 'winter', 38, 825, 520],
    [4040, 215, 'vine', 'spring', 0, 850, 520],
  ]
  return defs.map(([x, baseY, kind, season, sway, bounceVy, boostVx], id) => {
    const retractedY = kind === 'vine' ? baseY - 185 : baseY
    return {
      id,
      x,
      baseY,
      retractedY,
      y: kind === 'vine' && initialSeason !== 'spring' ? retractedY : baseY,
      kind,
      season,
      sway,
      bounceVy,
      boostVx,
      ring: 0,
      lock: 0,
      hitDir: 1,
      kick: 0,
    }
  })
}

function makeCombatLeaves(): SeasonLeaf[] {
  return [
    { id: 0, season: 'spring', x: 1385, y: 360, taken: false },
    { id: 1, season: 'summer', x: 2025, y: 365, taken: false },
    { id: 2, season: 'autumn', x: 3180, y: 335, taken: false },
    { id: 3, season: 'winter', x: 4705, y: 420, taken: false },
  ]
}

interface SpiritSpec {
  readonly id: string
  readonly kind: SpiritKind
  readonly name: string
  readonly zone: number
  readonly wave: number
  readonly homeX: number
  readonly homeY: number
  readonly minX: number
  readonly maxX: number
  readonly hp: number
  readonly scale: number
}

const SPIRIT_SPECS: readonly SpiritSpec[] = [
  // Zone 0: Introductory Drifter on the Blossom Stone Terrace
  {
    id: 'z0-drifter',
    kind: 'drifter',
    name: '折光花灵 · 游灵',
    zone: 0,
    wave: 0,
    homeX: 1125,
    homeY: 552,
    minX: 910,
    maxX: 1300,
    hp: 3,
    scale: 0.34,
  },
  // Zone 1: Shield Guard (Frost-breakable in Winter!) + Aerial Weaver
  {
    id: 'z1-shield',
    kind: 'shield',
    name: '折光花灵 · 棱盾灵',
    zone: 1,
    wave: 0,
    homeX: 2410,
    homeY: 412,
    minX: 2240,
    maxX: 2600,
    hp: 4,
    scale: 0.36,
  },
  {
    id: 'z1-weaver',
    kind: 'weaver',
    name: '折光花灵 · 织瓣灵',
    zone: 1,
    wave: 0,
    homeX: 2690,
    homeY: 295,
    minX: 2490,
    maxX: 2880,
    hp: 3,
    scale: 0.33,
  },
  // Zone 2 Wave 1: Dasher + Weaver in Four-Season Courtyard
  {
    id: 'z2-w1-dasher',
    kind: 'dasher',
    name: '折光花灵 · 掠风灵',
    zone: 2,
    wave: 1,
    homeX: 4220,
    homeY: 465,
    minX: 3620,
    maxX: 4480,
    hp: 4,
    scale: 0.35,
  },
  {
    id: 'z2-w1-weaver',
    kind: 'weaver',
    name: '折光花灵 · 织瓣灵',
    zone: 2,
    wave: 1,
    homeX: 4040,
    homeY: 270,
    minX: 3760,
    maxX: 4320,
    hp: 3,
    scale: 0.33,
  },
  // Zone 2 Wave 2: Apex Spirit + Escorts
  {
    id: 'z2-w2-apex',
    kind: 'apex',
    name: '盛放折光主灵',
    zone: 2,
    wave: 2,
    homeX: 4120,
    homeY: 430,
    minX: 3640,
    maxX: 4480,
    hp: 6,
    scale: 0.43,
  },
  {
    id: 'z2-w2-drifter',
    kind: 'drifter',
    name: '护庭花灵 · 左翼',
    zone: 2,
    wave: 2,
    homeX: 3730,
    homeY: 345,
    minX: 3560,
    maxX: 3940,
    hp: 2,
    scale: 0.31,
  },
  {
    id: 'z2-w2-shield',
    kind: 'shield',
    name: '护庭花灵 · 棱盾',
    zone: 2,
    wave: 2,
    homeX: 4390,
    homeY: 485,
    minX: 4140,
    maxX: 4520,
    hp: 3,
    scale: 0.34,
  },
]

const PETAL_COLORS = ['#ff9fb9', '#8fdcc9', '#8dc9ef', '#ffca7a'] as const

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value))
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function approach(value: number, target: number, delta: number): number {
  return value + clamp(target - value, -delta, delta)
}

export function isCombatSlabSolid(slab: CombatSlab, season: SeasonId): boolean {
  if (slab.brokenTimer > 0) return false
  if (slab.kind === 'stone') return true
  if (slab.kind === 'water') return season === 'winter'
  if (slab.kind === 'lotus') return season === 'summer'
  if (slab.kind === 'autumn-leaf' || slab.kind === 'crumbling') return season === 'autumn'
  if (slab.kind === 'thorns') return season === 'winter'
  return true
}

export function isCombatSlabIce(slab: CombatSlab, season: SeasonId): boolean {
  return season === 'winter' && (slab.kind === 'water' || slab.kind === 'thorns')
}

export function isCombatBellActive(bell: CombatBell, season: SeasonId): boolean {
  return bell.season === season
}

export function groundedAt(x: number, slab: CombatSlab): boolean {
  return x >= slab.x - 10 && x <= slab.x + slab.w + 10
}

function createSpirit(spec: SpiritSpec, index: number, initialSeason: SeasonId): PrismSpirit {
  const active = spec.zone < 2
  const isShield = spec.kind === 'shield'
  return {
    id: spec.id,
    kind: spec.kind,
    name: spec.name,
    zone: spec.zone,
    wave: spec.wave,
    homeX: spec.homeX,
    homeY: spec.homeY,
    minX: spec.minX,
    maxX: spec.maxX,
    maxHp: spec.hp,
    scale: spec.scale,
    radius: Math.round(115 * spec.scale),
    x: spec.homeX,
    y: spec.homeY,
    vx: 0,
    vy: 0,
    face: -1,
    hp: spec.hp,
    shielded: isShield,
    shieldBrokenTimer: 0,
    frostFrozen: isShield && initialSeason === 'winter',
    state: 'patrol',
    timer: 0.75 + (index % 3) * 0.25,
    cooldown: 0.9,
    flash: 0,
    bobPhase: index * 1.35,
    spinPhase: 0,
    chargeProgress: 0,
    dashTargetX: spec.homeX - 240,
    dashTargetY: spec.homeY,
    dashDirX: -1,
    dashDirY: 0,
    attackCycle: 0,
    defeatTimer: 0,
    pose: isShield ? 'charge' : 'threeq_left',
    active,
  }
}

export function createPrismCombatSim(options?: { style?: 0 | 1; season?: SeasonId }): PrismCombatSim {
  const season = options?.season ?? 'autumn'
  const slabs = makeCombatSlabs()
  const bells = makeCombatBells(season)
  const spirits = SPIRIT_SPECS.map((spec, i) => createSpirit(spec, i, season))
  const leaves = makeCombatLeaves()
  const startSlab = slabs[0]!
  return {
    style: options?.style ?? 0,
    season,
    player: {
      x: 185,
      y: startSlab.y,
      vx: 0,
      vy: 0,
      face: 1,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      on: startSlab,
      dropSlab: null,
      grace: 0.112,
      airDash: 1,
      dash: 0,
      dashCD: 0,
      dashDir: 1,
      strike: 0,
      slashCD: 0,
      slashDir: 'forward',
      slashHitIds: [],
      invuln: 0,
      hurt: 0,
      refresh: 0,
      land: 0,
      run: 0,
      chain: 0,
      bounce: 0,
      boost: 0,
      inUpdraft: false,
      inTailwind: false,
      onIce: false,
    },
    slabs,
    buds: makeCombatBuds(),
    barriers: makeCombatBarriers(),
    icicles: makeCombatIcicles(),
    tailwinds: makeCombatTailwinds(),
    bells,
    leaves,
    spirits,
    projectiles: [],
    nextProjectileId: 1,
    zone: 0,
    clearedZones: [false, false, false],
    courtyardLocked: false,
    courtyardWave: 0,
    terminalUnlocked: false,
    nearTerminal: false,
    completed: false,
    checkpoint: { x: 185, y: startSlab.y, zone: 0 },
    watchTime: 0,
    watchCD: 0,
    chimeClock: 0,
    hitstop: 0,
    clock: 0,
    bufferedJump: 0,
    bufferedDash: 0,
    bufferedAttack: 0,
    stats: {
      elapsed: 0,
      defeated: 0,
      totalSpirits: spirits.length,
      breaks: 0,
      parries: 0,
      pogos: 0,
      seasonSwitches: 0,
      leaves: 0,
      totalLeaves: leaves.length,
      bestChain: 0,
      hitsTaken: 0,
    },
    events: [],
  }
}

function recordChain(sim: PrismCombatSim, increment: boolean): number {
  if (increment) {
    sim.player.chain += 1
    if (sim.player.chain > sim.stats.bestChain) {
      sim.stats.bestChain = sim.player.chain
    }
  }
  return sim.player.chain
}

export function switchCombatSeason(sim: PrismCombatSim, next: SeasonId): boolean {
  if (sim.season === next) return false
  const midAir = sim.player.on === null
  sim.season = next
  sim.stats.seasonSwitches += 1
  if (midAir) {
    recordChain(sim, true)
    // Level 1 signature 45ms surgical micro-hitstop for crisp mid-air season weaving!
    sim.hitstop = Math.max(sim.hitstop, SEASON_AIR_HITSTOP)
  }
  if (sim.player.on && !isCombatSlabSolid(sim.player.on, sim.season)) {
    sim.player.on = null
  }
  // Snap Spring Vine Chimes into position immediately when switching to Spring (matches season-course.ts!)
  if (sim.season === 'spring') {
    for (const b of sim.bells) {
      if (b.kind === 'vine') b.y = b.baseY
    }
  }
  // Update Winter frost-freeze on shielded Prism Spirits (mirrors Level 1 Frozen Guard rule!)
  for (const s of sim.spirits) {
    s.frostFrozen = sim.season === 'winter' && s.kind === 'shield' && s.shielded && s.state !== 'defeated'
  }
  sim.events.push({ type: 'season', season: next, x: sim.player.x, y: sim.player.y - 44, midAir })
  return true
}

export function cycleCombatSeason(sim: PrismCombatSim): SeasonId {
  const idx = SEASON_ORDER.indexOf(sim.season)
  const next = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length]!
  switchCombatSeason(sim, next)
  return next
}

export function activateChronoWatch(sim: PrismCombatSim): boolean {
  if (sim.watchCD > 0 || sim.watchTime > 0) return false
  sim.watchTime = WATCH_DURATION
  sim.watchCD = WATCH_COOLDOWN
  sim.events.push({ type: 'watch', x: sim.player.x, y: sim.player.y - 44 })
  return true
}

export function respawnAtSafePoint(
  sim: PrismCombatSim,
  reason: 'fall' | 'water' | 'thorns' | 'icicle' | 'ko' | 'retry',
): void {
  const p = sim.player
  const targetSlab =
    sim.slabs.find((s) => s.kind === 'stone' && !s.oneWay && s.zone === sim.checkpoint.zone) ?? sim.slabs[0]!
  p.x = sim.checkpoint.x
  p.y = targetSlab.y
  p.vx = 0
  p.vy = 0
  p.on = targetSlab
  p.dropSlab = null
  p.grace = 0.112
  p.airDash = 1
  p.dash = 0
  p.dashCD = 0
  p.strike = 0
  p.slashCD = 0
  p.hurt = 0
  p.invuln = 1.0
  p.chain = 0
  p.bounce = 0
  p.onIce = false
  if (reason === 'ko' || reason === 'retry') {
    p.hp = p.maxHp
  }
  for (const s of sim.slabs) {
    s.stateTimer = 0
    s.brokenTimer = 0
    s.sinkOffset = 0
  }
  for (const bud of sim.buds) bud.cooldown = 0
  sim.projectiles.length = 0
  sim.events.push({ type: 'respawn', x: p.x, y: p.y, reason })
}

export function getActiveSpirits(sim: PrismCombatSim): PrismSpirit[] {
  return sim.spirits.filter((s) => s.active && s.state !== 'defeated')
}

export function getPrimaryEncounterSpirit(sim: PrismCombatSim): PrismSpirit | null {
  const live = getActiveSpirits(sim)
  if (!live.length) return null
  const apex = live.find((s) => s.kind === 'apex')
  if (apex) return apex
  let best = live[0]!
  let bestDist = Math.abs(best.x - sim.player.x)
  for (let i = 1; i < live.length; i++) {
    const s = live[i]!
    const d = Math.abs(s.x - sim.player.x)
    if (d < bestDist) {
      best = s
      bestDist = d
    }
  }
  return best
}

function refreshAirDash(player: CombatPlayer): void {
  if (player.airDash < 1) {
    player.airDash = 1
    player.refresh = 0.42
  } else {
    player.refresh = Math.max(player.refresh, 0.28)
  }
}

function slashBox(player: CombatPlayer): { cx: number; cy: number; rx: number; ry: number } {
  const bodyY = player.y - 46
  if (player.slashDir === 'down') {
    return { cx: player.x + player.face * 10, cy: player.y + 32, rx: 88, ry: 82 }
  }
  if (player.slashDir === 'up') {
    return { cx: player.x + player.face * 12, cy: bodyY - 76, rx: 84, ry: 76 }
  }
  return { cx: player.x + player.face * 76, cy: bodyY - 4, rx: 88, ry: 68 }
}

function spawnPetalShot(
  sim: PrismCombatSim,
  spirit: PrismSpirit,
  angle: number,
  speed: number,
  colorIndex: number,
): void {
  sim.projectiles.push({
    id: sim.nextProjectileId++,
    x: spirit.x + Math.cos(angle) * (spirit.radius * 0.72),
    y: spirit.y + Math.sin(angle) * (spirit.radius * 0.72),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 17,
    spin: angle,
    life: 2.8,
    maxLife: 2.8,
    color: PETAL_COLORS[colorIndex % PETAL_COLORS.length]!,
    parried: false,
    sourceId: spirit.id,
  })
}

function damageSpirit(
  sim: PrismCombatSim,
  spirit: PrismSpirit,
  damage: number,
  hitKind: 'hit' | 'break' | 'pogo' | 'shieldBreak' | 'frostShatter' | 'parryHit',
  knockDir: -1 | 1,
): void {
  if (spirit.state === 'defeated') return
  spirit.hp = Math.max(0, spirit.hp - damage)
  spirit.flash = 0.22
  spirit.chargeProgress = 0
  spirit.vx = knockDir * (hitKind === 'break' || hitKind === 'frostShatter' || hitKind === 'parryHit' ? 320 : 195)
  spirit.vy = hitKind === 'pogo' ? 95 : -95

  const airborne = sim.player.on === null
  const chain = recordChain(
    sim,
    airborne || hitKind === 'pogo' || hitKind === 'break' || hitKind === 'frostShatter' || hitKind === 'parryHit',
  )

  if (hitKind === 'break' || hitKind === 'frostShatter') sim.stats.breaks += 1
  if (hitKind === 'pogo') sim.stats.pogos += 1

  sim.events.push({
    type: 'spiritHit',
    x: spirit.x,
    y: spirit.y,
    kind: hitKind,
    damage,
    chain,
  })

  if (spirit.hp <= 0) {
    spirit.state = 'defeated'
    spirit.shielded = false
    spirit.frostFrozen = false
    spirit.defeatTimer = 0.92
    spirit.pose = 'shatter'
    sim.hitstop = Math.max(sim.hitstop, spirit.kind === 'apex' ? 0.11 : 0.075)
    sim.stats.defeated += 1
    sim.watchCD = Math.max(0, sim.watchCD - 1.5)
    sim.events.push({
      type: 'spiritDefeat',
      x: spirit.x,
      y: spirit.y,
      name: spirit.name,
      apex: spirit.kind === 'apex',
    })
  } else if (hitKind === 'break' || hitKind === 'shieldBreak' || hitKind === 'frostShatter' || hitKind === 'parryHit') {
    spirit.state = 'stagger'
    spirit.timer = hitKind === 'break' || hitKind === 'frostShatter' || hitKind === 'parryHit' ? 1.55 : 1.2
    spirit.pose = 'hover'
    sim.hitstop = Math.max(sim.hitstop, 0.068)
  } else {
    sim.hitstop = Math.max(sim.hitstop, 0.038)
    if (spirit.state === 'dash') {
      spirit.state = 'stagger'
      spirit.timer = 1.15
      spirit.pose = 'hover'
    }
  }
}

function hurtPlayer(sim: PrismCombatSim, sourceX: number): void {
  const p = sim.player
  if (p.invuln > 0 || p.hurt > 0 || p.dash > 0) return
  p.hp = Math.max(0, p.hp - 1)
  p.invuln = 1.05
  p.hurt = 0.28
  p.chain = 0
  const away: -1 | 1 = p.x >= sourceX ? 1 : -1
  p.vx = away * 340
  p.vy = -380
  p.on = null
  sim.hitstop = Math.max(sim.hitstop, 0.055)
  sim.stats.hitsTaken += 1
  sim.events.push({ type: 'playerHurt', x: p.x, y: p.y - 44, hp: p.hp })
  if (p.hp <= 0) {
    respawnAtSafePoint(sim, 'ko')
  }
}

function resolveSlashHits(sim: PrismCombatSim, downHeld: boolean): void {
  const p = sim.player
  if (p.strike <= 0) return
  const box = slashBox(p)

  // 1. Seasonal Wind Chimes (active only in their matching season, just like Level 1!)
  for (const b of sim.bells) {
    if (b.lock > 0) continue
    const hitId = `bell:${b.id}`
    if (p.slashHitIds.includes(hitId)) continue
    const dx = (b.x - box.cx) / (box.rx + 42)
    const dy = (b.y - box.cy) / (box.ry + 42)
    if (dx * dx + dy * dy > 1) continue

    p.slashHitIds.push(hitId)
    if (!isCombatBellActive(b, sim.season)) {
      sim.events.push({ type: 'bellBlocked', x: b.x, y: b.y, needSeason: b.season })
      continue
    }
    b.ring = 1
    b.lock = 0.26
    b.hitDir = p.face
    b.kick = 1
    p.on = null
    p.dash = 0
    p.vy = -b.bounceVy
    p.bounce = 0.65
    p.boost = b.boostVx
    if (Math.abs(p.vx) < b.boostVx * 0.78) {
      p.vx = p.face * b.boostVx * 0.85
    }
    refreshAirDash(p)
    const chain = recordChain(sim, true)
    sim.hitstop = Math.max(sim.hitstop, 0.032)
    sim.events.push({ type: 'bellHit', x: b.x, y: b.y, kind: b.kind, chain })
  }

  // 2. Spring Blossom Bud down-slash super bounce (「春绽强弹」)
  if (sim.season === 'spring' && (p.slashDir === 'down' || downHeld)) {
    for (const bud of sim.buds) {
      if (bud.cooldown > 0) continue
      const hitId = `bud:${bud.id}`
      if (p.slashHitIds.includes(hitId)) continue
      if (Math.abs(bud.x - p.x) <= 125 && bud.y - p.y >= -30 && bud.y - p.y <= 150) {
        p.slashHitIds.push(hitId)
        p.on = null
        p.dash = 0
        p.grace = 0
        p.vy = -bud.slashBounceVy
        p.bounce = 0.82
        p.boost = Math.max(Math.abs(p.vx), 495)
        refreshAirDash(p)
        bud.cooldown = 0.24
        bud.pulse = 1
        recordChain(sim, true)
        sim.hitstop = Math.max(sim.hitstop, 0.032)
        sim.events.push({ type: 'budBounce', id: bud.id, boosted: true, x: bud.x, y: bud.y })
      }
    }
  }

  // 3. Enemy Petal Projectiles (PARRY!)
  for (const proj of sim.projectiles) {
    if (proj.parried) continue
    const hitId = `proj:${proj.id}`
    if (p.slashHitIds.includes(hitId)) continue
    const dx = (proj.x - box.cx) / (box.rx + proj.radius + 16)
    const dy = (proj.y - box.cy) / (box.ry + proj.radius + 16)
    if (dx * dx + dy * dy <= 1) {
      p.slashHitIds.push(hitId)
      proj.parried = true
      proj.life = 1.8
      proj.maxLife = 1.8
      proj.color = '#ffe896'
      const live = getActiveSpirits(sim)
      const target =
        live.find((s) => s.id === proj.sourceId) ??
        live.sort((a, b) => Math.hypot(a.x - proj.x, a.y - proj.y) - Math.hypot(b.x - proj.x, b.y - proj.y))[0]
      if (target) {
        const ang = Math.atan2(target.y - proj.y, target.x - proj.x)
        proj.vx = Math.cos(ang) * 760
        proj.vy = Math.sin(ang) * 760
      } else {
        proj.vx = p.face * 760
        proj.vy = -60
      }
      refreshAirDash(p)
      recordChain(sim, true)
      if (p.slashDir === 'down' && !p.on) {
        p.vy = -740
      }
      sim.stats.parries += 1
      sim.hitstop = Math.max(sim.hitstop, 0.052)
      sim.events.push({ type: 'parry', x: proj.x, y: proj.y })
    }
  }

  // 4. Prism Petal Spirits (including Level 1 Winter Frost-Shatter synergy on Shielded Spirits!)
  for (const s of sim.spirits) {
    if (!s.active || s.state === 'defeated') continue
    const hitId = `spirit:${s.id}`
    if (p.slashHitIds.includes(hitId)) continue
    const dx = (s.x - box.cx) / (box.rx + s.radius)
    const dy = (s.y - box.cy) / (box.ry + s.radius)
    if (dx * dx + dy * dy > 1) continue

    p.slashHitIds.push(hitId)
    const knockDir: -1 | 1 = s.x >= p.x ? 1 : -1
    const isDownPogo = p.slashDir === 'down' && !p.on

    // Level 1 Winter Guard rule: in Winter, shielded Prism Spirit is frost-frozen -> 1 slash triggers FROST SHATTER + super pogo!
    if (s.shielded && sim.season === 'winter') {
      s.shielded = false
      s.frostFrozen = false
      s.shieldBrokenTimer = 4.5
      p.on = null
      p.vy = -900
      p.bounce = 0.68
      p.boost = 520
      refreshAirDash(p)
      damageSpirit(sim, s, 2, 'frostShatter', knockDir)
      continue
    }

    const shieldBlocking = s.shielded && sim.watchTime <= 0 && s.state === 'patrol'
    if (shieldBlocking) {
      if (isDownPogo) {
        s.shielded = false
        s.frostFrozen = false
        s.shieldBrokenTimer = 4.5
        p.vy = -820
        refreshAirDash(p)
        damageSpirit(sim, s, 2, 'shieldBreak', knockDir)
      } else {
        p.vx = -knockDir * 280
        if (!p.on) p.vy = -520
        p.invuln = Math.max(p.invuln, 0.45)
        s.flash = 0.14
        sim.hitstop = Math.max(sim.hitstop, 0.036)
        sim.events.push({ type: 'spiritClank', x: (p.x + s.x) * 0.5, y: s.y })
      }
      continue
    }

    if (s.shielded) {
      s.shielded = false
      s.frostFrozen = false
      s.shieldBrokenTimer = 4.5
      if (isDownPogo) p.vy = -820
      refreshAirDash(p)
      damageSpirit(sim, s, 2, 'shieldBreak', knockDir)
      continue
    }

    refreshAirDash(p)
    if (isDownPogo) {
      p.vy = -825
      const dmg = s.state === 'charge' || s.state === 'dash' ? 2 : 1
      damageSpirit(sim, s, dmg, s.state === 'charge' ? 'break' : 'pogo', knockDir)
    } else if (s.state === 'charge') {
      damageSpirit(sim, s, 2, 'break', knockDir)
    } else {
      damageSpirit(sim, s, 1, 'hit', knockDir)
    }
  }
}

function updateSpiritAI(sim: PrismCombatSim, dt: number): void {
  const p = sim.player
  const timeScale = sim.watchTime > 0 ? 0.18 : 1.0
  const sDt = dt * timeScale
  const chargeSpeedMul = sim.season === 'winter' ? 0.72 : 1.0

  for (const s of sim.spirits) {
    s.flash = Math.max(0, s.flash - dt)
    if (!s.active) continue

    if (s.state === 'defeated') {
      s.defeatTimer = Math.max(0, s.defeatTimer - dt)
      s.pose = 'shatter'
      continue
    }

    // Level 1 Winter Guard freeze: shielded Prism Spirit freezes solid in Winter (safe to approach & shatter!)
    s.frostFrozen = sim.season === 'winter' && s.kind === 'shield' && s.shielded
    if (s.frostFrozen) {
      s.vx = 0
      s.vy = 0
      s.pose = 'charge'
      continue
    }

    s.bobPhase += sDt * 2.7
    s.cooldown = Math.max(0, s.cooldown - sDt)

    if (s.kind === 'shield' && !s.shielded && s.state === 'patrol') {
      s.shieldBrokenTimer -= sDt
      if (s.shieldBrokenTimer <= 0) {
        s.shielded = true
      }
    }

    const dxToPlayer = p.x - s.x
    const dyToPlayer = p.y - 52 - s.y
    const distToPlayer = Math.hypot(dxToPlayer, dyToPlayer)
    const desiredFace: -1 | 1 = dxToPlayer >= 0 ? 1 : -1

    if (s.state === 'stagger') {
      s.timer -= sDt
      s.x = clamp(s.x + s.vx * sDt, s.minX - 55, s.maxX + 55)
      s.y = clamp(s.y + s.vy * sDt, 180, 565)
      s.vx *= Math.exp(-sDt * 6.5)
      s.vy = approach(s.vy, (s.homeY - s.y) * 2.2, 520 * sDt)
      s.pose = 'hover'
      if (s.timer <= 0) {
        s.state = 'patrol'
        s.timer = 0.85
        s.cooldown = 0.85
      }
      continue
    }

    if (s.state === 'charge') {
      s.face = desiredFace
      const dur = s.kind === 'apex' ? 1.05 : 1.15
      s.timer -= sDt * chargeSpeedMul
      s.chargeProgress = clamp(1 - s.timer / dur, 0, 1)
      s.vx *= Math.exp(-sDt * 8)
      s.vy = (s.homeY - s.y) * 2.4
      s.x += s.vx * sDt
      s.y += s.vy * sDt
      s.pose = 'charge'
      if (s.timer <= 0) {
        s.state = 'cast'
        s.timer = 0.62
        s.chargeProgress = 0
        s.spinPhase = 0
        const aim = Math.atan2(dyToPlayer, dxToPlayer)
        if (s.kind === 'weaver') {
          for (let i = -1; i <= 1; i++) spawnPetalShot(sim, s, aim + i * 0.26, 360, i + 1)
        } else if (s.kind === 'apex') {
          for (let i = -2; i <= 2; i++) spawnPetalShot(sim, s, aim + i * 0.22, 395, i + 2)
        } else if (s.kind === 'shield') {
          s.shielded = false
          s.shieldBrokenTimer = 2.1
          spawnPetalShot(sim, s, aim - 0.14, 345, 0)
          spawnPetalShot(sim, s, aim + 0.14, 345, 2)
        } else {
          spawnPetalShot(sim, s, aim, 370, s.attackCycle)
        }
        s.attackCycle += 1
        sim.events.push({ type: 'spiritCast', x: s.x, y: s.y })
      }
      continue
    }

    if (s.state === 'cast') {
      s.timer -= sDt
      s.spinPhase += sDt * 14
      s.pose = TURNAROUND_SPIN_POSES[Math.floor(s.spinPhase) % TURNAROUND_SPIN_POSES.length]!
      s.x = clamp(s.x - s.face * 55 * sDt, s.minX, s.maxX)
      if (s.timer <= 0) {
        s.state = 'patrol'
        s.timer = s.kind === 'apex' ? 0.9 : 1.15
        s.cooldown = s.kind === 'apex' ? 1.0 : 1.35
      }
      continue
    }

    if (s.state === 'dash_telegraph') {
      s.face = desiredFace
      s.timer -= sDt * chargeSpeedMul
      s.chargeProgress = clamp(1 - s.timer / 0.82, 0, 1)
      s.dashTargetX = clamp(p.x, s.minX - 60, s.maxX + 60)
      s.dashTargetY = clamp(p.y - 54, 280, 540)
      const len = Math.max(1, Math.hypot(s.dashTargetX - s.x, s.dashTargetY - s.y))
      s.dashDirX = (s.dashTargetX - s.x) / len
      s.dashDirY = (s.dashTargetY - s.y) / len
      s.pose = 'profile'
      if (s.timer <= 0) {
        s.state = 'dash'
        s.timer = 0.54
        s.chargeProgress = 0
        s.spinPhase = 0
        const spd = s.kind === 'apex' ? 680 : 610
        s.vx = s.dashDirX * spd
        s.vy = s.dashDirY * spd
      }
      continue
    }

    if (s.state === 'dash') {
      s.timer -= sDt
      s.spinPhase += sDt * 20
      s.pose = TURNAROUND_SPIN_POSES[Math.floor(s.spinPhase) % TURNAROUND_SPIN_POSES.length]!
      s.x = clamp(s.x + s.vx * sDt, s.minX - 90, s.maxX + 90)
      s.y = clamp(s.y + s.vy * sDt, 230, 545)
      if (Math.hypot(s.x - p.x, s.y - (p.y - 46)) < s.radius + 22) {
        hurtPlayer(sim, s.x)
      }
      if (s.timer <= 0) {
        s.state = 'patrol'
        s.vx *= 0.25
        s.vy *= 0.25
        s.timer = 0.95
        s.cooldown = 1.25
      }
      continue
    }

    s.face = desiredFace
    const hoverSpan = (s.maxX - s.minX) * 0.44
    const center = (s.minX + s.maxX) * 0.5
    const targetX =
      distToPlayer < 640 && s.kind !== 'weaver'
        ? clamp(p.x - desiredFace * (s.kind === 'shield' ? 165 : 225), s.minX, s.maxX)
        : center + Math.sin(s.bobPhase * 0.55) * hoverSpan
    const targetY = s.homeY + Math.sin(s.bobPhase) * 14
    const moveSpeed = s.kind === 'apex' ? 235 : s.kind === 'dasher' ? 210 : 165
    s.vx = approach(s.vx, clamp((targetX - s.x) * 2.1, -moveSpeed, moveSpeed), 520 * sDt)
    s.vy = approach(s.vy, clamp((targetY - s.y) * 3.0, -180, 180), 480 * sDt)
    s.x = clamp(s.x + s.vx * sDt, s.minX, s.maxX)
    s.y = clamp(s.y + s.vy * sDt, 190, 560)

    if (s.shielded && sim.watchTime <= 0) {
      s.pose = 'charge'
    } else if (Math.abs(s.vx) > 45) {
      s.pose = s.face < 0 ? 'threeq_left' : 'threeq_right'
    } else {
      s.pose = Math.sin(s.bobPhase * 1.4) > 0.25 ? 'hover' : 'front'
    }

    if (Math.hypot(s.x - p.x, s.y - (p.y - 46)) < s.radius * 0.78 + 18) {
      hurtPlayer(sim, s.x)
    }

    s.timer -= sDt
    const aggroRange = s.kind === 'weaver' ? 680 : s.kind === 'apex' ? 760 : 580
    if (s.timer <= 0 && s.cooldown <= 0 && distToPlayer < aggroRange) {
      if (s.kind === 'dasher' || (s.kind === 'apex' && s.attackCycle % 2 === 1)) {
        s.state = 'dash_telegraph'
        s.timer = 0.82
        s.chargeProgress = 0
      } else {
        s.state = 'charge'
        s.timer = s.kind === 'apex' ? 1.05 : 1.15
        s.chargeProgress = 0
      }
    }
  }
}

function updateProjectiles(sim: PrismCombatSim, dt: number): void {
  const p = sim.player
  const enemyTimeScale = sim.watchTime > 0 ? 0.18 : 1.0

  for (let i = sim.projectiles.length - 1; i >= 0; i--) {
    const proj = sim.projectiles[i]!
    const stepDt = proj.parried ? dt : dt * enemyTimeScale
    proj.x += proj.vx * stepDt
    proj.y += proj.vy * stepDt
    proj.spin += stepDt * (proj.parried ? 16 : 8)
    proj.life -= stepDt

    if (proj.parried) {
      let hit = false
      for (const s of sim.spirits) {
        if (!s.active || s.state === 'defeated') continue
        if (Math.hypot(proj.x - s.x, proj.y - s.y) < s.radius + proj.radius + 8) {
          s.shielded = false
          s.frostFrozen = false
          s.shieldBrokenTimer = 4.5
          const kDir: -1 | 1 = proj.vx >= 0 ? 1 : -1
          damageSpirit(sim, s, 2, 'parryHit', kDir)
          hit = true
          break
        }
      }
      if (hit) proj.life = 0
    } else if (Math.hypot(proj.x - p.x, proj.y - (p.y - 46)) < proj.radius + 20) {
      hurtPlayer(sim, proj.x)
      proj.life = 0
    }

    if (proj.life <= 0 || proj.x < -160 || proj.x > PRISM_WORLD_END + 160 || proj.y < -160 || proj.y > PRISM_WORLD_HEIGHT + 160) {
      sim.projectiles.splice(i, 1)
    }
  }
}

function updateProgression(sim: PrismCombatSim): void {
  const p = sim.player

  if (p.x >= 3480 && sim.zone < 2) {
    sim.zone = 2
    sim.checkpoint = { x: 3560, y: 585, zone: 2 }
  } else if (p.x >= 1520 && sim.zone < 1) {
    sim.zone = 1
    sim.checkpoint = { x: 1610, y: 480, zone: 1 }
  }

  for (const z of [0, 1] as const) {
    if (!sim.clearedZones[z]) {
      const remaining = sim.spirits.some((s) => s.zone === z && s.state !== 'defeated')
      if (!remaining) {
        sim.clearedZones[z] = true
        p.hp = p.maxHp
        sim.events.push({ type: 'zoneClear', zone: z })
      }
    }
  }

  if (sim.courtyardWave === 0 && p.x >= 3610) {
    sim.courtyardWave = 1
    sim.courtyardLocked = true
    for (const s of sim.spirits) {
      if (s.zone === 2 && s.wave === 1) s.active = true
    }
    sim.events.push({ type: 'waveSpawn', wave: 1 })
  }

  if (sim.courtyardWave === 1) {
    const w1Alive = sim.spirits.some((s) => s.zone === 2 && s.wave === 1 && s.state !== 'defeated')
    if (!w1Alive) {
      sim.courtyardWave = 2
      p.hp = Math.min(p.maxHp, p.hp + 2)
      for (const s of sim.spirits) {
        if (s.zone === 2 && s.wave === 2) s.active = true
      }
      sim.events.push({ type: 'waveSpawn', wave: 2 })
    }
  }

  if (sim.courtyardWave === 2 && !sim.clearedZones[2]) {
    const w2Alive = sim.spirits.some((s) => s.zone === 2 && s.wave === 2 && s.state !== 'defeated')
    if (!w2Alive) {
      sim.clearedZones[2] = true
      sim.courtyardLocked = false
      sim.terminalUnlocked = true
      p.hp = p.maxHp
      sim.events.push({ type: 'zoneClear', zone: 2 })
    }
  }

  // Collectible Seasonal Leaves (0/4)
  for (const leaf of sim.leaves) {
    if (leaf.taken) continue
    if (Math.hypot(p.x - leaf.x, (p.y - 44 - leaf.y) * 0.8) <= 64) {
      leaf.taken = true
      sim.stats.leaves += 1
      sim.events.push({
        type: 'leaf',
        id: leaf.id,
        season: leaf.season,
        x: leaf.x,
        y: leaf.y,
        total: sim.stats.leaves,
      })
    }
  }

  sim.nearTerminal =
    sim.terminalUnlocked && Math.hypot(p.x - PRISM_TERMINAL.x, p.y - PRISM_TERMINAL.y) < 120
}

export function stepPrismCombatSim(sim: PrismCombatSim, input: CombatInput, dt = COURSE_STEP): void {
  sim.clock += dt
  if (!sim.completed) sim.stats.elapsed += dt

  if (input.season) switchCombatSeason(sim, input.season)
  else if (input.cycleSeason) cycleCombatSeason(sim)

  if (input.pressWatch) activateChronoWatch(sim)

  if (input.pressJump) sim.bufferedJump = 0.12
  if (input.pressDash) sim.bufferedDash = 0.12
  if (input.pressAttack) sim.bufferedAttack = 0.12

  sim.bufferedJump = Math.max(0, sim.bufferedJump - dt)
  sim.bufferedDash = Math.max(0, sim.bufferedDash - dt)
  sim.bufferedAttack = Math.max(0, sim.bufferedAttack - dt)

  sim.watchTime = Math.max(0, sim.watchTime - dt)
  sim.watchCD = Math.max(0, sim.watchCD - dt)

  if (sim.hitstop > 0) {
    sim.hitstop = Math.max(0, sim.hitstop - dt)
    return
  }

  const p = sim.player
  const prof = MOVEMENT_PROFILES[sim.style]
  if (sim.season !== 'winter') sim.chimeClock += dt

  p.invuln = Math.max(0, p.invuln - dt)
  p.hurt = Math.max(0, p.hurt - dt)
  p.dashCD = Math.max(0, p.dashCD - dt)
  p.slashCD = Math.max(0, p.slashCD - dt)
  p.bounce = Math.max(0, p.bounce - dt)
  p.refresh = Math.max(0, p.refresh - dt)
  p.land = Math.max(0, p.land - dt)
  p.inUpdraft = false
  p.inTailwind = false
  if (p.strike > 0) {
    p.strike = Math.max(0, p.strike - dt)
    if (p.strike === 0) p.slashHitIds.length = 0
  }

  // Dynamic Summer Lotus pads & Autumn Crumbling Leaf ledges (exact Level 1 timers!)
  for (const s of sim.slabs) {
    if (s.kind !== 'lotus' && s.kind !== 'crumbling') continue
    if (s.brokenTimer > 0) {
      s.brokenTimer = Math.max(0, s.brokenTimer - dt)
      if (s.brokenTimer === 0) {
        s.stateTimer = 0
        s.sinkOffset = 0
      }
      continue
    }
    const maxDur = s.kind === 'lotus' ? LOTUS_SINK_DURATION : CRUMBLE_DURATION
    const regenDur = s.kind === 'lotus' ? LOTUS_REGEN_DURATION : CRUMBLE_REGEN_DURATION
    if (p.on === s && isCombatSlabSolid(s, sim.season)) {
      s.stateTimer += dt
      s.sinkOffset = s.kind === 'lotus' ? (s.stateTimer / maxDur) * 24 : 0
      if (s.stateTimer >= maxDur) {
        s.brokenTimer = regenDur
        s.stateTimer = 0
        s.sinkOffset = 0
        p.on = null
      }
    } else if (s.stateTimer > 0) {
      s.stateTimer = Math.max(0, s.stateTimer - dt * 1.4)
      s.sinkOffset = s.kind === 'lotus' ? (s.stateTimer / maxDur) * 24 : 0
    }
  }

  for (const bud of sim.buds) {
    bud.cooldown = Math.max(0, bud.cooldown - dt)
    bud.pulse = Math.max(0, bud.pulse - dt * 2.6)
  }
  for (const bar of sim.barriers) {
    bar.meltVisual = approach(bar.meltVisual, sim.season === 'summer' ? 1 : 0, dt * 6.5)
  }
  for (const ic of sim.icicles) {
    ic.meltVisual = approach(ic.meltVisual, sim.season === 'summer' ? 1 : 0, dt * 6.5)
  }

  // Seasonal Bells (Spring Vine unfurl / Winter Sway lock)
  for (const b of sim.bells) {
    b.ring = Math.max(0, b.ring - dt * 1.75)
    b.lock = Math.max(0, b.lock - dt)
    b.kick = Math.max(0, b.kick - dt * 5.0)
    if (b.kind === 'vine') {
      const targetY = sim.season === 'spring' ? b.baseY : b.retractedY
      b.y = approach(b.y, targetY, dt * 880)
    } else if (b.sway > 0) {
      if (sim.season === 'winter') {
        b.y = approach(b.y, b.baseY, dt * 420)
      } else {
        b.y = b.baseY + Math.sin(sim.chimeClock * 5.4) * b.sway
      }
    } else {
      b.y = b.baseY + Math.sin(sim.clock * 2.1 + b.id * 1.4) * 4
    }
  }

  if (p.on && !isCombatSlabSolid(p.on, sim.season)) {
    p.on = null
  }
  p.onIce = Boolean(p.on && isCombatSlabIce(p.on, sim.season))

  if (p.on) {
    p.grace = 0.112
    p.airDash = 1
    p.chain = 0
    p.y = p.on.y + p.on.sinkOffset
  } else {
    p.grace = Math.max(0, p.grace - dt)
  }

  if (input.axis !== 0 && p.hurt <= 0 && p.dash <= 0) {
    p.face = input.axis
  }

  // Drop through one-way slab with Down + Jump
  if (sim.bufferedJump > 0 && input.down && p.on && p.on.oneWay && p.hurt <= 0) {
    sim.bufferedJump = 0
    p.dropSlab = p.on
    p.on = null
    p.onIce = false
    p.grace = 0
    p.y += 8
    p.vy = 180
  } else if (sim.bufferedJump > 0 && p.grace > 0 && p.hurt <= 0) {
    // STRICTLY NO DOUBLE JUMP + Level 1 Winter Ice-Slide Jump Boost!
    const wasOnIce = p.onIce || (p.on !== null && isCombatSlabIce(p.on, sim.season))
    const iceBoost = wasOnIce && Math.abs(p.vx) > 220
    let launchVx = p.vx
    if (iceBoost) {
      const dir = input.axis || Math.sign(p.vx) || p.face
      launchVx = dir * Math.min(690, Math.max(Math.abs(p.vx) + 165, 595))
      p.bounce = Math.max(p.bounce, 0.34)
      p.boost = Math.abs(launchVx)
    }
    sim.bufferedJump = 0
    p.vx = launchVx
    p.on = null
    p.onIce = false
    p.grace = 0
    p.dash = 0
    p.vy = -prof.up
    sim.events.push({ type: 'jump', x: p.x, y: p.y, iceBoost })
  }

  // 1 Rechargeable Air/Ground Dash
  if (sim.bufferedDash > 0 && p.dashCD <= 0 && p.hurt <= 0 && (p.on !== null || p.airDash > 0)) {
    sim.bufferedDash = 0
    if (!p.on) p.airDash = Math.max(0, p.airDash - 1)
    p.dashDir = input.axis !== 0 ? input.axis : p.face
    p.face = p.dashDir
    p.dash = prof.ticks
    p.dashCD = prof.cd
    p.vy = 0
    p.vx = p.dashDir * prof.dash
    sim.events.push({ type: 'dash', x: p.x, y: p.y - 42, dir: p.dashDir })
  }

  // Directional wand slash
  if (sim.bufferedAttack > 0 && p.slashCD <= 0 && p.hurt <= 0) {
    sim.bufferedAttack = 0
    p.strike = SWING_DURATION
    p.slashCD = sim.season === 'summer' ? 0.2 : 0.23
    p.slashDir = !p.on && input.down ? 'down' : input.up ? 'up' : 'forward'
    p.slashHitIds = []
    sim.events.push({ type: 'slash', x: p.x, y: p.y - 44, dir: p.slashDir, face: p.face })
  }

  // Autumn Tailwind Tunnels
  let tailwindTargetVx = 0
  if (sim.season === 'autumn') {
    for (const tw of sim.tailwinds) {
      if (p.x >= tw.x && p.x <= tw.x + tw.w && p.y >= tw.y && p.y - 72 <= tw.y + tw.h) {
        p.inTailwind = true
        tailwindTargetVx = tw.boostVx
        break
      }
    }
  }

  // Horizontal movement (Winter ice-slide glide + Autumn tailwind boost)
  const prevX = p.x
  const prevY = p.y
  if (p.dash > 0) {
    p.dash -= 1
    p.vx = p.dashDir * prof.dash
    p.vy = 0
    if (p.dash === 0) {
      p.vx = p.dashDir * prof.speed * 0.94
    }
  } else if (p.hurt <= 0) {
    let baseSpeed = p.bounce > 0 ? mix(prof.speed, p.boost, clamp(p.bounce / 0.18, 0, 1)) : prof.speed
    if (p.onIce) baseSpeed = Math.max(baseSpeed, 575)
    if (p.inTailwind && input.axis >= 0) baseSpeed = Math.max(baseSpeed, tailwindTargetVx)

    let accel: number
    if (p.onIce) {
      accel = input.axis === 0 ? 1350 : input.axis * p.vx < 0 ? 4800 : 3600
    } else if (p.on) {
      accel = input.axis === 0 ? prof.brake : input.axis * p.vx < 0 ? prof.reverse : prof.accel
    } else {
      accel = input.axis === 0 ? prof.airStop : prof.air
    }
    const targetVx =
      p.inTailwind && input.axis >= 0 ? Math.max(input.axis * baseSpeed, tailwindTargetVx * 0.78) : input.axis * baseSpeed
    p.vx = approach(p.vx, targetVx, accel * dt)
  }

  p.x += p.vx * dt

  // Solid Ice Barrier horizontal collision (blocks outside Summer!)
  if (sim.season !== 'summer') {
    for (const bar of sim.barriers) {
      const overlapsY = p.y > bar.y + 4 && p.y - 78 < bar.y + bar.h
      if (!overlapsY) continue
      const halfW = 16
      if (prevX + halfW <= bar.x + 2 && p.x + halfW > bar.x) {
        p.x = bar.x - halfW
        p.vx = 0
        p.dash = 0
      } else if (prevX - halfW >= bar.x + bar.w - 2 && p.x - halfW < bar.x + bar.w) {
        p.x = bar.x + bar.w + halfW
        p.vx = 0
        p.dash = 0
      } else if (p.x + halfW > bar.x && p.x - halfW < bar.x + bar.w) {
        const mid = bar.x + bar.w * 0.5
        p.x = p.x < mid ? bar.x - halfW : bar.x + bar.w + halfW
        p.vx = 0
        p.dash = 0
      }
    }
  }

  const minX = sim.courtyardLocked ? 3492 : 42
  const maxX = sim.courtyardLocked ? 4588 : PRISM_WORLD_END - 80
  p.x = clamp(p.x, minX, maxX)

  // Seamless walk-across onto flush adjacent solid slab (e.g. Stone <-> Frozen Stream <-> Snow-Capped Thorns!)
  if (p.on && (!groundedAt(p.x, p.on) || !isCombatSlabSolid(p.on, sim.season))) {
    const nextSlab = sim.slabs.find(
      (s) => s !== p.on && isCombatSlabSolid(s, sim.season) && Math.abs(s.y - p.y) <= 6 && groundedAt(p.x, s),
    )
    if (nextSlab) {
      p.on = nextSlab
      p.y = nextSlab.y + nextSlab.sinkOffset
      p.onIce = isCombatSlabIce(nextSlab, sim.season)
    } else {
      p.on = null
      p.onIce = false
    }
  }

  // Spring Blossom Buds & Floral Updrafts
  if (sim.season === 'spring') {
    for (const bud of sim.buds) {
      if (!p.on && p.dash === 0 && p.x >= bud.updraftLeft && p.x <= bud.updraftRight && p.y <= bud.y && p.y >= bud.updraftTopY) {
        p.inUpdraft = true
        if (p.vy > -760) p.vy = Math.max(-760, p.vy - 960 * dt)
      }
      if (
        bud.cooldown <= 0 &&
        Math.abs(p.x - bud.x) <= 56 &&
        p.y >= bud.y - 44 &&
        p.y <= bud.y + 18 &&
        p.vy >= -120
      ) {
        p.y = bud.y - 4
        p.vy = -bud.bounceVy
        p.on = null
        p.dash = 0
        p.grace = 0
        p.bounce = 0.72
        p.boost = Math.max(Math.abs(p.vx), 465)
        refreshAirDash(p)
        bud.cooldown = 0.24
        bud.pulse = 1
        recordChain(sim, true)
        sim.events.push({ type: 'budBounce', id: bud.id, boosted: false, x: bud.x, y: bud.y })
      }
    }
  }

  // Vertical integration & landing
  if (!p.on && p.dash === 0) {
    let g = p.vy < 0 ? prof.gravity : prof.gravity * prof.fall
    if (p.inTailwind && p.vy > 0) g *= 0.62
    p.vy = Math.min(1380, p.vy + g * dt)
    if (p.hurt <= 0 && !input.holdJump && p.bounce <= 0 && !p.inUpdraft && p.vy < -prof.cut) {
      p.vy = -prof.cut
    }
    p.y += p.vy * dt

    if (p.vy >= 0) {
      let landed: CombatSlab | null = null
      for (const s of sim.slabs) {
        if (s === p.dropSlab || !isCombatSlabSolid(s, sim.season)) continue
        const topY = s.y + s.sinkOffset
        if (!groundedAt(p.x, s)) continue
        if (prevY <= topY + 10 && p.y >= topY) {
          if (!landed || topY < landed.y + landed.sinkOffset) landed = s
        }
      }
      if (landed) {
        const impact = p.vy
        p.y = landed.y + landed.sinkOffset
        p.vy = 0
        p.on = landed
        p.onIce = isCombatSlabIce(landed, sim.season)
        p.dropSlab = null
        p.land = 0.085
        p.airDash = 1
        p.bounce = 0
        p.chain = 0
        if (impact > 240) {
          sim.events.push({ type: 'land', x: p.x, y: p.y, speed: impact })
        }
      }
    }
  } else if (p.on) {
    p.y = p.on.y + p.on.sinkOffset
    p.vy = 0
    if (Math.abs(p.vx) > 25 && p.dash === 0) p.run += (Math.abs(p.vx) / 34) * dt
    else p.run = 0
  }

  if (p.dropSlab && p.y > p.dropSlab.y + 34) {
    p.dropSlab = null
  }

  // Level 1 Dual-Polarity Hazards (low-penalty checkpoint recovery preserving defeated spirits & leaves!)
  if (sim.season !== 'winter' && p.invuln <= 0) {
    for (const s of sim.slabs) {
      if (s.kind !== 'thorns') continue
      if (p.x > s.x + 8 && p.x < s.x + s.w - 8 && p.y >= s.y - 16 && p.y <= s.y + 42) {
        respawnAtSafePoint(sim, 'thorns')
        return
      }
    }
  }
  if (sim.season !== 'summer' && p.invuln <= 0) {
    for (const ic of sim.icicles) {
      if (p.x + 14 > ic.x && p.x - 14 < ic.x + ic.w && p.y > ic.y + 12 && p.y - 74 < ic.y + ic.h) {
        respawnAtSafePoint(sim, 'icicle')
        return
      }
    }
  }
  if (sim.season !== 'winter' && !p.on) {
    for (const s of sim.slabs) {
      if (s.kind !== 'water') continue
      if (p.x > s.x + 12 && p.x < s.x + s.w - 12 && p.y > s.y + 42) {
        respawnAtSafePoint(sim, 'water')
        return
      }
    }
  }

  if (p.y > PRISM_WORLD_HEIGHT + 90) {
    respawnAtSafePoint(sim, 'fall')
    return
  }

  resolveSlashHits(sim, input.down)
  updateSpiritAI(sim, dt)
  updateProjectiles(sim, dt)
  updateProgression(sim)

  if (input.pressInteract && sim.nearTerminal && !sim.completed) {
    sim.completed = true
    sim.events.push({ type: 'complete' })
  }
}
