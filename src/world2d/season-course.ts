/**
 * Deterministic 2D 《四季回廊》 (Four-Season Cloister) — Upgraded 6-Section 《汐》 Precision Engine.
 * Strictly NO double-jump: single-jump (coyote + buffer + variable cut) + 1 rechargeable Air-Dash +
 * crisp melee / down-slash pogo + instant 4-season switching with rich interlocking seasonal mechanics.
 */

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter'

export const SEASON_ORDER: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter']

export interface SeasonMeta {
  readonly id: SeasonId
  readonly key: string
  readonly short: string
  readonly name: string
  readonly roman: string
  readonly hint: string
  readonly swatch: string
  readonly rippleColor: string
}

export const SEASON_META: Record<SeasonId, SeasonMeta> = {
  spring: {
    id: 'spring',
    key: '1',
    short: '春',
    name: '春 · 花风',
    roman: 'SPRING BLOSSOM',
    hint: '花苞强弹 · 樱风上升气流 · 藤蔓借力铃垂落',
    swatch: '#f4a8be',
    rippleColor: '#ffd7e6',
  },
  summer: {
    id: 'summer',
    key: '2',
    short: '夏',
    name: '夏 · 晴澜',
    roman: 'SUMMER SUNLIT',
    hint: '冰障与冬冰锥融化 · 炎夏热铃高跃 · 荷叶浮台',
    swatch: '#5dc2ec',
    rippleColor: '#ffe792',
  },
  autumn: {
    id: 'autumn',
    key: '3',
    short: '秋',
    name: '秋 · 金叶',
    roman: 'AUTUMN GINKGO',
    hint: '秋风顺风气流 · 金叶/脆叶台 · 连环秋风铜铃',
    swatch: '#f0b64e',
    rippleColor: '#ffe38c',
  },
  winter: {
    id: 'winter',
    key: '4',
    short: '冬',
    name: '冬 · 初雪',
    roman: 'WINTER FROST',
    hint: '冰封滑跃 · 雪盖荆棘安全通行 · 霜冻摇铃与守卫',
    swatch: '#a9cef4',
    rippleColor: '#d9f2ff',
  },
}

export const COURSE_STEP = 1 / 120
export const COURSE_WORLD_END = 16400
export const COURSE_WORLD_HEIGHT = 900
export const COURSE_TERMINAL = { x: 15850, y: 300 } as const
export const SWING_DURATION = 0.188
export const LOTUS_SINK_DURATION = 0.45
export const LOTUS_REGEN_DURATION = 1.65
export const CRUMBLE_DURATION = 0.55
export const CRUMBLE_REGEN_DURATION = 1.85
export const SEASON_AIR_HITSTOP = 0.045

export interface MovementProfile {
  readonly name: '疾行' | '精控'
  readonly speed: number
  readonly accel: number
  readonly brake: number
  readonly reverse: number
  readonly air: number
  readonly airStop: number
  readonly up: number
  readonly gravity: number
  readonly fall: number
  readonly cut: number
  readonly dash: number
  readonly ticks: number
  readonly cd: number
}

export const MOVEMENT_PROFILES: readonly [MovementProfile, MovementProfile] = [
  {
    name: '疾行',
    speed: 486,
    accel: 8510,
    brake: 12500,
    reverse: 16800,
    air: 6650,
    airStop: 6350,
    up: 1085,
    gravity: 3260,
    fall: 1.46,
    cut: 405,
    dash: 1520,
    ticks: 17,
    cd: 0.3,
  },
  {
    name: '精控',
    speed: 422,
    accel: 50000,
    brake: 65000,
    reverse: 108000,
    air: 38000,
    airStop: 54000,
    up: 1015,
    gravity: 2790,
    fall: 1.28,
    cut: 392,
    dash: 1410,
    ticks: 16,
    cd: 0.34,
  },
]

export type SlabKind = 'stone' | 'water' | 'lotus' | 'autumn-leaf' | 'crumbling' | 'thorns'

export interface SeasonSlab {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly visualType: 0 | 1 | 2
  readonly kind: SlabKind
  readonly checkpointSection?: number
  readonly respawnTier?: number
  readonly label?: string
  // Dynamic runtime state for sinking lotus pads & crumbling leaf ledges
  stateTimer: number
  brokenTimer: number
  sinkOffset: number
}

export interface BlossomBud {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly bounceVy: number
  readonly slashBounceVy: number
  readonly updraftLeft: number
  readonly updraftRight: number
  readonly updraftTopY: number
  cooldown: number
  pulse: number
}

export interface IceBarrier {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  meltVisual: number
}

export interface HangingIcicle {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  meltVisual: number
}

export interface TailwindTunnel {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly boostVx: number
}

export type BellKind = 'vine' | 'thermal' | 'autumn' | 'winter'

export interface SeasonBell {
  readonly id: number
  readonly x: number
  readonly baseY: number
  readonly retractedY: number
  readonly kind: BellKind
  readonly season: SeasonId
  readonly sway: number
  readonly height: number
  readonly speed: number
  readonly targetX: number
  readonly targetY: number
  y: number
  ring: number
  lock: number
  lit: boolean
  hitDir: number
  kick: number
}

export interface SnapshotGuard {
  readonly id: string
  readonly slabId: number
  readonly homeX: number
  readonly minX: number
  readonly maxX: number
  readonly y: number
  x: number
  dir: number
  broken: boolean
  flash: number
  phase: 'patrol' | 'telegraph' | 'pulse'
  timer: number
  pulse: number
  frozen: boolean
}

export interface SeasonLeaf {
  readonly id: number
  readonly season: SeasonId
  readonly x: number
  readonly y: number
  taken: boolean
}

export interface SeasonPlayer {
  x: number
  y: number
  vx: number
  vy: number
  face: number
  on: SeasonSlab | null
  grace: number
  // STRICTLY NO airJump / double-jump! Only 1 rechargeable air-dash!
  airDash: number
  dash: number
  dashCD: number
  dashDir: number
  strike: number
  slashCD: number
  swing: number
  dir: number
  aim: number
  hit: boolean
  bounce: number
  boost: number
  usedBell: number
  chain: number
  invuln: number
  refresh: number
  land: number
  run: number
  inUpdraft: boolean
  inTailwind: boolean
  onIce: boolean
}

export interface SeasonInput {
  readonly axis: -1 | 0 | 1
  readonly down: boolean
  readonly holdJump: boolean
  readonly pressJump?: boolean
  readonly pressDash?: boolean
  readonly pressAttack?: boolean
  readonly holdAttack?: boolean
  readonly setSeason?: SeasonId | null
  readonly cycleSeason?: boolean
}

export type SimEvent =
  | { type: 'season'; season: SeasonId; x: number; y: number; midAir: boolean }
  | { type: 'seasonLocked'; season: SeasonId }
  | { type: 'jump'; iceBoost: boolean; x: number; y: number }
  | { type: 'dash'; x: number; y: number; dir: number }
  | { type: 'land'; x: number; y: number; speed: number }
  | { type: 'budBounce'; id: number; boosted: boolean; x: number; y: number }
  | { type: 'bellHit'; id: number; kind: BellKind; x: number; y: number; precise: boolean; chain: number }
  | { type: 'bellBlocked'; id: number; needSeason: SeasonId; x: number; y: number }
  | { type: 'guardShatter'; x: number; y: number }
  | { type: 'guardClank'; x: number; y: number }
  | { type: 'leaf'; id: number; season: SeasonId; x: number; y: number; total: number }
  | { type: 'respawn'; reason: 'fall' | 'water' | 'guard' | 'thorns' | 'icicle' | 'manual'; x: number; y: number }

export interface SeasonSimulation {
  style: 0 | 1
  assist: boolean
  acUnlocked: boolean
  season: SeasonId
  seasonRipple: number
  seasonRippleX: number
  seasonRippleY: number
  seasonSwitches: number
  aerialCombo: number
  bestAerialCombo: number
  player: SeasonPlayer
  slabs: SeasonSlab[]
  buds: BlossomBud[]
  barriers: IceBarrier[]
  icicles: HangingIcicle[]
  tailwinds: TailwindTunnel[]
  bells: SeasonBell[]
  guards: SnapshotGuard[]
  leaves: SeasonLeaf[]
  section: number
  checkpoint: { x: number; ground: SeasonSlab }
  checkpointRank: number
  runHits: number
  bestChain: number
  clock: number
  chimeClock: number
  freeze: number
  guardResets: number
  fallResets: number
  waterResets: number
  thornResets: number
  icicleResets: number
  budBounces: number
  budSlashBoosts: number
  iceSlideJumps: number
  lotusTouches: number
  crumbleTouches: number
  shatteredGuards: number
  nearTerminal: boolean
  bufferedJump: number
  bufferedDash: number
  bufferedAttack: number
  events: SimEvent[]
}

export const SECTION_TITLES: readonly string[] = [
  '01/06 · 冰河与花风',
  '02/06 · 荷叶破冰与秋风铃',
  '03/06 · 雪棘与融锥',
  '04/06 · 落叶钟井',
  '05/06 · 双影塔',
  '06/06 · 四季协奏终章',
  '终点 · 小型 3D 打印终端',
]

export const SECTION_HINTS: readonly string[] = [
  '01/06 冰河与花风：跌入冰河谷，按 4「冬」滑过冻溪；落草甸切 1「春」连续踩花苞回高台，侧檐可试 ↓+J 春绽叶',
  '02/06 荷叶破冰：从高台落入荷池，按 2「夏」融闸、踩沉荷、借热铃回升；或起跳走秋铃风廊。两路在雪棘入口汇合',
  '03/06 雪棘与融锥：按 4「冬」滑过雪棘坡，离坡切 2「夏」融冰锥击热铃上中层；再切 1「春」击藤铃向左回打上高层',
  '04/06 落叶钟井：入口可跳上右侧脆叶直降；或落井底，按 3「秋」击铃上井腰，按 4「冬」击铃回高层，再沿脆叶到下一台',
  '05/06 双影塔：入口切 1「春」踩花苞上塔，或落底层切 2「夏」击热铃。两路在中央影台汇合，再跳上双影阶；侧台可切冬击守卫取叶',
  '06/06 四季协奏：落入四时井，切 1「春」踩花苞回中层，按 2「夏」热铃或 3「秋」铃到外环；切 3「秋」乘顺风，切 4「冬」踏冰到终台',
  '已抵达高处的小型 3D 打印终端 · 按 E 实体打印返回 3D 巨型相片桌！',
]

function makeSlabs(): SeasonSlab[] {
  const defs: readonly Omit<SeasonSlab, 'stateTimer' | 'brokenTimer' | 'sinkOffset'>[] = [
    // 01 · 落谷：三级跌台 → 冬霜溪 → 花苞草甸 → 花苞中层 → 晴澜高台
    { id: 0, x: 40, y: 400, w: 300, visualType: 0, kind: 'stone', checkpointSection: 0, label: '01·起点高台' },
    { id: 1, x: 430, y: 480, w: 150, visualType: 0, kind: 'stone', label: '01·跌台一' },
    { id: 2, x: 640, y: 560, w: 150, visualType: 0, kind: 'stone', label: '01·跌台二' },
    { id: 3, x: 850, y: 640, w: 150, visualType: 0, kind: 'stone', label: '01·跌台三' },
    { id: 4, x: 1050, y: 720, w: 140, visualType: 0, kind: 'stone', label: '01·河岸' },
    { id: 5, x: 1210, y: 720, w: 390, visualType: 1, kind: 'water', label: '01·冬霜溪' },
    { id: 6, x: 1630, y: 720, w: 380, visualType: 0, kind: 'stone', label: '01·花苞草甸' },
    { id: 7, x: 1580, y: 500, w: 770, visualType: 0, kind: 'stone', respawnTier: 1, label: '01·花苞中层' },
    { id: 8, x: 2040, y: 300, w: 520, visualType: 0, kind: 'stone', checkpointSection: 1, label: '02·晴澜高台' },
    { id: 9, x: 1970, y: 400, w: 170, visualType: 0, kind: 'stone', label: '01·花叶侧檐' },
    // 02 · 荷池回廊：低路夏荷 / 高路秋风铃，在同一水庭上下展开
    { id: 10, x: 2670, y: 300, w: 230, visualType: 0, kind: 'stone', label: '02·风廊一' },
    { id: 11, x: 3120, y: 300, w: 210, visualType: 0, kind: 'stone', label: '02·风廊二' },
    { id: 12, x: 3500, y: 300, w: 220, visualType: 0, kind: 'stone', respawnTier: 3, label: '02·风廊三' },
    { id: 13, x: 4040, y: 300, w: 200, visualType: 0, kind: 'stone', label: '02·风廊四' },
    { id: 14, x: 4330, y: 300, w: 190, visualType: 0, kind: 'stone', label: '02·风廊五' },
    { id: 15, x: 4700, y: 300, w: 350, visualType: 0, kind: 'stone', checkpointSection: 2, label: '03·雪棘入口' },
    { id: 16, x: 2580, y: 720, w: 280, visualType: 0, kind: 'stone', label: '02·荷池低岸' },
    { id: 17, x: 2920, y: 720, w: 600, visualType: 1, kind: 'water', label: '02·夏荷池' },
    { id: 18, x: 2980, y: 720, w: 120, visualType: 2, kind: 'lotus', label: '02·沉荷一' },
    { id: 19, x: 3150, y: 720, w: 120, visualType: 2, kind: 'lotus', label: '02·沉荷二' },
    { id: 20, x: 3320, y: 720, w: 120, visualType: 2, kind: 'lotus', label: '02·沉荷三' },
    { id: 21, x: 3500, y: 720, w: 300, visualType: 0, kind: 'stone', label: '02·荷池东岸' },
    { id: 22, x: 3980, y: 500, w: 320, visualType: 0, kind: 'stone', respawnTier: 3, label: '02·荷池中层一' },
    { id: 23, x: 4380, y: 500, w: 220, visualType: 0, kind: 'stone', label: '02·荷池中层二' },
    // 03 · 雪棘云梯：冬棘低坡 → 夏融锥热铃 → 春藤铃向左回打 → 高层云梯
    { id: 24, x: 4950, y: 720, w: 650, visualType: 1, kind: 'thorns', label: '03·雪棘坡' },
    { id: 25, x: 5640, y: 720, w: 320, visualType: 0, kind: 'stone', label: '03·融锥低岸' },
    { id: 26, x: 6190, y: 500, w: 280, visualType: 0, kind: 'stone', label: '03·融锥中层' },
    { id: 27, x: 5740, y: 300, w: 430, visualType: 0, kind: 'stone', respawnTier: 5, label: '03·藤铃高层' },
    { id: 28, x: 6250, y: 300, w: 250, visualType: 0, kind: 'stone', label: '03·云梯一' },
    { id: 29, x: 6580, y: 300, w: 250, visualType: 0, kind: 'stone', label: '03·云梯二' },
    { id: 30, x: 6910, y: 300, w: 250, visualType: 0, kind: 'stone', label: '03·云梯三' },
    { id: 31, x: 7240, y: 300, w: 460, visualType: 0, kind: 'stone', checkpointSection: 3, label: '04·落叶钟井入口' },
    // 04 · 落叶钟井：右侧脆叶直降；或落入井底，经秋冬铃回井口再走脆叶落廊
    { id: 32, x: 7800, y: 300, w: 170, visualType: 0, kind: 'stone', respawnTier: 7, label: '04·脆叶直降台' },
    { id: 33, x: 8050, y: 500, w: 250, visualType: 2, kind: 'crumbling', label: '04·脆叶一' },
    { id: 34, x: 8370, y: 500, w: 250, visualType: 2, kind: 'crumbling', label: '04·脆叶二' },
    { id: 35, x: 8690, y: 500, w: 250, visualType: 2, kind: 'crumbling', label: '04·脆叶三' },
    { id: 36, x: 9010, y: 500, w: 250, visualType: 2, kind: 'crumbling', label: '04·脆叶四' },
    { id: 37, x: 9330, y: 500, w: 370, visualType: 0, kind: 'stone', checkpointSection: 4, label: '05·双影塔入口' },
    { id: 38, x: 7380, y: 720, w: 1000, visualType: 0, kind: 'stone', label: '04·钟井底' },
    { id: 39, x: 7300, y: 520, w: 320, visualType: 0, kind: 'stone', respawnTier: 7, label: '04·井腰半阶' },
    // 05 · 双影塔：上塔春苞 / 下塔夏热铃，两处影台藏可选守卫
    { id: 40, x: 9540, y: 300, w: 330, visualType: 0, kind: 'stone', label: '05·上塔顶' },
    { id: 41, x: 9940, y: 300, w: 250, visualType: 0, kind: 'stone', label: '05·上塔桥' },
    { id: 42, x: 10250, y: 500, w: 610, visualType: 0, kind: 'stone', respawnTier: 9, label: '05·中央影台' },
    { id: 43, x: 9690, y: 720, w: 330, visualType: 0, kind: 'stone', label: '05·下塔底' },
    { id: 44, x: 10940, y: 400, w: 230, visualType: 0, kind: 'stone', label: '05·双影阶一' },
    { id: 45, x: 11250, y: 300, w: 240, visualType: 0, kind: 'stone', label: '05·双影阶二' },
    { id: 46, x: 11680, y: 300, w: 520, visualType: 0, kind: 'stone', checkpointSection: 5, label: '06·四时天井入口' },
    { id: 47, x: 10400, y: 390, w: 160, visualType: 0, kind: 'stone', label: '05·上塔侧台' },
    { id: 48, x: 10620, y: 390, w: 160, visualType: 0, kind: 'stone', label: '05·下塔侧台' },
    // 06 · 四时天井：井底春苞 → 夏热铃/秋铃分岔 → 秋风廊 → 冬冰 → 高处打印终台
    { id: 49, x: 12150, y: 720, w: 1050, visualType: 0, kind: 'stone', label: '06·四时井底' },
    { id: 50, x: 12470, y: 500, w: 530, visualType: 0, kind: 'stone', label: '06·四时中层' },
    { id: 51, x: 13150, y: 300, w: 550, visualType: 0, kind: 'stone', respawnTier: 11, label: '06·外环一' },
    { id: 52, x: 13980, y: 300, w: 400, visualType: 0, kind: 'stone', label: '06·外环二' },
    { id: 53, x: 14650, y: 300, w: 650, visualType: 1, kind: 'water', label: '06·封冻水廊' },
    { id: 54, x: 15340, y: 300, w: 800, visualType: 0, kind: 'stone', checkpointSection: 6, label: '06·打印终台' },
    { id: 55, x: 14950, y: 180, w: 200, visualType: 0, kind: 'stone', label: '06·终台侧台' },
  ]
  return defs.map((d) => ({ ...d, stateTimer: 0, brokenTimer: 0, sinkOffset: 0 }))
}

function makeBuds(): BlossomBud[] {
  return [
    {
      id: 0,
      x: 1730,
      y: 720,
      bounceVy: 1280,
      slashBounceVy: 1380,
      updraftLeft: 1600,
      updraftRight: 1960,
      updraftTopY: 300,
      cooldown: 0,
      pulse: 0,
    },
    {
      id: 1,
      x: 2190,
      y: 500,
      bounceVy: 1280,
      slashBounceVy: 1380,
      updraftLeft: 2100,
      updraftRight: 2320,
      updraftTopY: 280,
      cooldown: 0,
      pulse: 0,
    },
    {
      id: 2,
      x: 9600,
      y: 500,
      bounceVy: 1280,
      slashBounceVy: 1380,
      updraftLeft: 9500,
      updraftRight: 9750,
      updraftTopY: 280,
      cooldown: 0,
      pulse: 0,
    },
    {
      id: 3,
      x: 12430,
      y: 720,
      bounceVy: 1280,
      slashBounceVy: 1380,
      updraftLeft: 12300,
      updraftRight: 12700,
      updraftTopY: 280,
      cooldown: 0,
      pulse: 0,
    },
  ]
}

function makeBarriers(): IceBarrier[] {
  return [
    { id: 0, x: 2860, y: 470, w: 36, h: 250, meltVisual: 0 },
  ]
}

function makeIcicles(): HangingIcicle[] {
  return [
    { id: 0, x: 5770, y: 330, w: 56, h: 330, meltVisual: 0 },
  ]
}

function makeTailwinds(): TailwindTunnel[] {
  return [
    { id: 0, x: 3640, y: 180, w: 380, h: 300, boostVx: 650 },
    { id: 1, x: 13550, y: 180, w: 550, h: 250, boostVx: 650 },
  ]
}

function makeBells(): SeasonBell[] {
  const defs: readonly [number, number, BellKind, SeasonId, number, number, number, number, number][] = [
    // 02 · 风廊高路秋铃
    [2960, 230, 'autumn', 'autumn', 0, 210, 540, 3210, 300],
    // 02 · 荷池低路夏热铃
    [3690, 600, 'thermal', 'summer', 0, 270, 540, 4090, 500],
    [4490, 530, 'thermal', 'summer', 0, 270, 540, 4900, 300],
    // 03 · 夏热铃与春藤铃（向左回打）
    [5920, 600, 'thermal', 'summer', 0, 180, 540, 6310, 500],
    [6400, 360, 'vine', 'spring', 0, 215, 540, 6000, 400],
    // 04 · 钟井秋铃 / 冬铃
    [7460, 660, 'autumn', 'autumn', 0, 220, 540, 7460, 520],
    [7460, 360, 'winter', 'winter', 0, 220, 540, 7460, 300],
    // 05 · 下塔热铃
    [9870, 600, 'thermal', 'summer', 0, 270, 540, 10400, 500],
    // 06 · 外环夏热铃 / 内环秋铃
    [12900, 500, 'thermal', 'summer', 0, 300, 540, 13220, 300],
    [12900, 330, 'autumn', 'autumn', 0, 220, 540, 13200, 300],
  ]
  return defs.map(([x, baseY, kind, season, sway, height, speed, targetX, targetY], id) => ({
    id,
    x,
    baseY,
    retractedY: kind === 'vine' ? baseY - 195 : baseY,
    y: kind === 'vine' ? baseY - 195 : baseY,
    kind,
    season,
    sway,
    height,
    speed,
    targetX,
    targetY,
    ring: 0,
    lock: 0,
    lit: false,
    hitDir: 1,
    kick: 0,
  }))
}

function makeGuards(): SnapshotGuard[] {
  return [
    {
      id: 'guard-tower-a',
      slabId: 47,
      homeX: 10480,
      minX: 10420,
      maxX: 10540,
      y: 390,
      x: 10480,
      dir: 1,
      broken: false,
      flash: 0,
      phase: 'patrol',
      timer: 2.0,
      pulse: 0,
      frozen: false,
    },
    {
      id: 'guard-tower-b',
      slabId: 48,
      homeX: 10700,
      minX: 10640,
      maxX: 10760,
      y: 390,
      x: 10700,
      dir: 1,
      broken: false,
      flash: 0,
      phase: 'patrol',
      timer: 2.3,
      pulse: 0,
      frozen: false,
    },
    {
      id: 'guard-finale',
      slabId: 55,
      homeX: 15050,
      minX: 14980,
      maxX: 15120,
      y: 180,
      x: 15050,
      dir: 1,
      broken: false,
      flash: 0,
      phase: 'patrol',
      timer: 2.0,
      pulse: 0,
      frozen: false,
    },
  ]
}

function makeLeaves(): SeasonLeaf[] {
  return [
    { id: 0, season: 'spring', x: 2050, y: 330, taken: false },
    { id: 1, season: 'summer', x: 4120, y: 205, taken: false },
    { id: 2, season: 'autumn', x: 6800, y: 205, taken: false },
    { id: 3, season: 'winter', x: 7460, y: 160, taken: false },
    { id: 4, season: 'winter', x: 10480, y: 320, taken: false },
    { id: 5, season: 'winter', x: 15050, y: 150, taken: false },
  ]
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function approach(v: number, target: number, delta: number): number {
  return v + clamp(target - v, -delta, delta)
}

export function isSlabSolid(slab: SeasonSlab, season: SeasonId): boolean {
  if (slab.brokenTimer > 0) return false
  if (slab.kind === 'stone') return true
  if (slab.kind === 'water') return season === 'winter'
  if (slab.kind === 'lotus') return season === 'summer'
  if (slab.kind === 'autumn-leaf' || slab.kind === 'crumbling') return season === 'autumn'
  if (slab.kind === 'thorns') return season === 'winter'
  return true
}

export function isSlabIceSurface(slab: SeasonSlab, season: SeasonId): boolean {
  return season === 'winter' && (slab.kind === 'water' || slab.kind === 'thorns')
}

export function isBellActive(bell: SeasonBell, season: SeasonId): boolean {
  return bell.season === season
}

export function groundedAt(x: number, slab: SeasonSlab): boolean {
  return x > slab.x - 10 && x < slab.x + slab.w + 10
}

export function computeFlightTime(rise: number, startY: number, targetY: number): number {
  const vy0 = Math.sqrt(2 * 3300 * rise)
  const tFastUp = Math.max(0, (vy0 - 124) / 3300)
  const hFastUp = Math.max(0, (vy0 * vy0 - 124 * 124) / 6600)
  const tApex = 124 / 2240
  const hApex = (124 * 124) / 4480
  const apexY = startY - hFastUp - hApex
  const drop = Math.max(0, targetY - apexY)
  if (drop <= hApex) return tFastUp + tApex + Math.sqrt((2 * drop) / 2240)
  const rem = drop - hApex
  const tFastDown = (Math.sqrt(124 * 124 + 2 * 3900 * rem) - 124) / 3900
  return tFastUp + 2 * tApex + tFastDown
}

export function checkpointForSection(slabs: readonly SeasonSlab[], sectionId: number): { x: number; ground: SeasonSlab } {
  const map: Record<number, { slabId: number; x: number }> = {
    0: { slabId: 0, x: 160 },
    1: { slabId: 8, x: 2300 },
    2: { slabId: 15, x: 4860 },
    3: { slabId: 31, x: 7360 },
    4: { slabId: 37, x: 9430 },
    5: { slabId: 46, x: 11800 },
    6: { slabId: 54, x: 15760 },
  }
  const entry = map[sectionId] ?? map[0]!
  return { x: entry.x, ground: slabs[entry.slabId]! }
}

function makePlayer(x: number, ground: SeasonSlab): SeasonPlayer {
  return {
    x,
    y: ground.y,
    vx: 0,
    vy: 0,
    face: 1,
    on: ground,
    grace: 0.112,
    airDash: 1,
    dash: 0,
    dashCD: 0,
    dashDir: 1,
    strike: 0,
    slashCD: 0,
    swing: 0,
    dir: 0,
    aim: 0,
    hit: false,
    bounce: 0,
    boost: 0,
    usedBell: -1,
    chain: 0,
    invuln: 0,
    refresh: 0,
    land: 0,
    run: 0,
    inUpdraft: false,
    inTailwind: false,
    onIce: false,
  }
}

export function createSeasonSimulation(options?: {
  style?: 0 | 1
  acUnlocked?: boolean
  initialSeason?: SeasonId
}): SeasonSimulation {
  const slabs = makeSlabs()
  const start = checkpointForSection(slabs, 0)
  const acUnlocked = options?.acUnlocked ?? false
  const initialSeason = acUnlocked ? (options?.initialSeason ?? 'autumn') : 'autumn'
  const bells = makeBells()
  for (const b of bells) {
    if (b.kind === 'vine') b.y = initialSeason === 'spring' ? b.baseY : b.retractedY
  }
  const guards = makeGuards()
  for (const g of guards) g.frozen = initialSeason === 'winter'

  return {
    style: options?.style ?? 0,
    assist: false,
    acUnlocked,
    season: initialSeason,
    seasonRipple: 0,
    seasonRippleX: start.x,
    seasonRippleY: start.ground.y - 44,
    seasonSwitches: 0,
    aerialCombo: 0,
    bestAerialCombo: 0,
    player: makePlayer(start.x, start.ground),
    slabs,
    buds: makeBuds(),
    barriers: makeBarriers(),
    icicles: makeIcicles(),
    tailwinds: makeTailwinds(),
    bells,
    guards,
    leaves: makeLeaves(),
    section: 0,
    checkpoint: start,
    checkpointRank: 0,
    runHits: 0,
    bestChain: 0,
    clock: 0,
    chimeClock: 0,
    freeze: 0,
    guardResets: 0,
    fallResets: 0,
    waterResets: 0,
    thornResets: 0,
    icicleResets: 0,
    budBounces: 0,
    budSlashBoosts: 0,
    iceSlideJumps: 0,
    lotusTouches: 0,
    crumbleTouches: 0,
    shatteredGuards: 0,
    nearTerminal: false,
    bufferedJump: 0,
    bufferedDash: 0,
    bufferedAttack: 0,
    events: [],
  }
}

export function switchSeason(sim: SeasonSimulation, next: SeasonId): boolean {
  if (!sim.acUnlocked) {
    sim.events.push({ type: 'seasonLocked', season: next })
    return false
  }
  if (sim.season === next) return false
  const midAir = !sim.player.on
  sim.season = next
  sim.seasonRipple = 1
  sim.seasonRippleX = sim.player.x
  sim.seasonRippleY = sim.player.y - 44
  sim.seasonSwitches++
  if (midAir) {
    sim.aerialCombo++
    sim.bestAerialCombo = Math.max(sim.bestAerialCombo, sim.aerialCombo)
    // Surgical 0.045s micro-hitstop for crisp mid-air season weaving without double-jump!
    sim.freeze = Math.max(sim.freeze, SEASON_AIR_HITSTOP)
  }
  if (sim.player.on && !isSlabSolid(sim.player.on, sim.season)) {
    sim.player.on = null
  }
  for (const g of sim.guards) g.frozen = sim.season === 'winter'
  // Snap vine chimes swiftly toward unfurled position when entering Spring so immediate pogo works cleanly!
  if (sim.season === 'spring') {
    for (const b of sim.bells) {
      if (b.kind === 'vine') b.y = b.baseY
    }
  }
  sim.events.push({ type: 'season', season: next, x: sim.player.x, y: sim.player.y - 44, midAir })
  return true
}

export function cycleSeason(sim: SeasonSimulation): boolean {
  const idx = SEASON_ORDER.indexOf(sim.season)
  const next = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length]!
  return switchSeason(sim, next)
}

export function unlockAC(sim: SeasonSimulation): void {
  sim.acUnlocked = true
}

export function countCollectedLeaves(sim: SeasonSimulation): number {
  return sim.leaves.reduce((sum, l) => sum + Number(l.taken), 0)
}

export function findTargetBell(
  sim: SeasonSimulation,
  axis: number,
  down: boolean,
  wide = false,
  includeInactive = false,
): SeasonBell | null {
  const p = sim.player
  let nearest: SeasonBell | null = null
  let score = Infinity
  const plunge = down && !p.on
  for (const b of sim.bells) {
    if (!includeInactive && !isBellActive(b, sim.season)) continue
    const dx = b.x - p.x
    const dy = b.y - p.y + 46
    if (Math.abs(dx) > 205 || b.lock > 0 || b.id === p.usedBell) continue
    if (plunge) {
      if (dy < -28 || dy > 240 || Math.abs(dx) > 148) continue
      const dist = (dx / 148) ** 2 + ((dy - 44) / 198) ** 2
      if (dist <= 1 && dist < score) {
        nearest = b
        score = dist
      }
      continue
    }
    const past = axis !== 0 && dx * axis < 0
    const rx = wide ? 188 : past ? 134 : 168
    const ry = wide ? (dy > 0 ? 226 : 192) : dy > 0 ? (!p.on ? 216 : 174) : 174
    const dist = (dx / rx) ** 2 + (dy / ry) ** 2
    if (dist <= 1 && dist < score) {
      nearest = b
      score = dist
    }
  }
  return nearest
}

export function findTargetBud(sim: SeasonSimulation): BlossomBud | null {
  if (sim.season !== 'spring') return null
  const p = sim.player
  for (const bud of sim.buds) {
    if (bud.cooldown > 0) continue
    const dx = bud.x - p.x
    const dy = bud.y - 16 - (p.y - 44)
    if (Math.abs(dx) <= 125 && dy >= -24 && dy <= 165) return bud
  }
  return null
}

export function findTargetGuard(sim: SeasonSimulation, wide = false): SnapshotGuard | null {
  const p = sim.player
  let nearest: SnapshotGuard | null = null
  let score = Infinity
  const rx = wide ? 196 : 168
  const ry = wide ? 168 : 148
  for (const g of sim.guards) {
    if (g.broken) continue
    const dx = g.x - p.x
    const dy = g.y - 56 - (p.y - 44)
    if (Math.abs(dx) > rx || Math.abs(dy) > ry) continue
    const dist = (dx / rx) ** 2 + (dy / ry) ** 2
    if (dist <= 1 && dist < score) {
      nearest = g
      score = dist
    }
  }
  return nearest
}

export function respawnAtCheckpoint(
  sim: SeasonSimulation,
  reason: 'fall' | 'water' | 'guard' | 'thorns' | 'icicle' | 'manual',
): void {
  sim.player = makePlayer(sim.checkpoint.x, sim.checkpoint.ground)
  sim.player.invuln = reason === 'guard' ? 0.78 : 0.35
  sim.freeze = 0
  sim.aerialCombo = 0
  sim.bufferedJump = 0
  sim.bufferedDash = 0
  sim.bufferedAttack = 0
  for (const s of sim.slabs) {
    s.stateTimer = 0
    s.brokenTimer = 0
    s.sinkOffset = 0
  }
  for (const b of sim.bells) {
    b.lock = 0
    b.ring = 0
    b.kick = 0
  }
  for (const bud of sim.buds) bud.cooldown = 0
  for (const g of sim.guards) {
    if (g.broken) continue
    g.x = g.homeX
    g.dir = -1
    g.flash = 0
    g.phase = 'patrol'
    g.timer = 1.9
    g.pulse = 0
    g.frozen = sim.season === 'winter'
  }
  sim.nearTerminal = false
  if (reason === 'guard') sim.guardResets++
  else if (reason === 'water') sim.waterResets++
  else if (reason === 'thorns') sim.thornResets++
  else if (reason === 'icicle') sim.icicleResets++
  else if (reason === 'fall') sim.fallResets++
  sim.events.push({ type: 'respawn', reason, x: sim.player.x, y: sim.player.y })
}

function computeBellImpulse(bell: SeasonBell, rise: number, playerX: number, playerY: number, dir: number): number {
  if (dir < 0) return bell.speed * 0.92
  const t = computeFlightTime(rise, playerY, bell.targetY)
  return clamp((bell.targetX - playerX) / Math.max(0.28, t), bell.speed * 0.65, bell.speed * 1.44)
}

export function stepSeasonSimulation(sim: SeasonSimulation, input: SeasonInput, dt = COURSE_STEP): void {
  sim.clock += dt
  // Instant season switching ALWAYS responds immediately!
  if (input.setSeason) switchSeason(sim, input.setSeason)
  else if (input.cycleSeason) cycleSeason(sim)

  if (sim.seasonRipple > 0) sim.seasonRipple = Math.max(0, sim.seasonRipple - dt * 3.1)

  // Always accept buffered jump/dash/attack even during 45ms hitstop!
  if (input.pressJump) sim.bufferedJump = 0.125
  if (input.pressDash) sim.bufferedDash = 0.125
  if (input.pressAttack) sim.bufferedAttack = 0.158

  if (sim.freeze > 0) {
    sim.freeze = Math.max(0, sim.freeze - dt)
    return
  }

  const p = sim.player
  const u = MOVEMENT_PROFILES[sim.style]
  const dx = input.axis

  if (sim.season !== 'winter') sim.chimeClock += dt

  p.dashCD = Math.max(0, p.dashCD - dt)
  p.slashCD = Math.max(0, p.slashCD - dt)
  p.strike = Math.max(0, p.strike - dt)
  p.bounce = Math.max(0, p.bounce - dt)
  p.invuln = Math.max(0, p.invuln - dt)
  p.refresh = Math.max(0, p.refresh - dt)
  p.land = Math.max(0, p.land - dt)
  p.inUpdraft = false
  p.inTailwind = false

  // Update dynamic lotus pads & crumbling leaf ledges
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
    if (p.on === s && isSlabSolid(s, sim.season)) {
      if (s.stateTimer === 0) {
        if (s.kind === 'lotus') sim.lotusTouches++
        else sim.crumbleTouches++
      }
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

  for (const b of sim.bells) {
    b.lock = Math.max(0, b.lock - dt)
    b.ring = Math.max(0, b.ring - dt * 1.65)
    b.kick = Math.max(0, b.kick - dt * 5.5)
    if (b.kind === 'vine') {
      const targetY = sim.season === 'spring' ? b.baseY : b.retractedY
      b.y = approach(b.y, targetY, dt * 880)
    } else if (b.sway > 0) {
      if (sim.season === 'winter') {
        b.y = approach(b.y, b.baseY, dt * 420)
      } else {
        b.y = b.baseY + Math.sin(sim.chimeClock * 5.4) * b.sway
      }
    }
  }

  if (p.on && !isSlabSolid(p.on, sim.season)) {
    p.on = null
  }

  p.onIce = Boolean(p.on && isSlabIceSurface(p.on, sim.season))

  if (p.on) {
    p.grace = 0.112
    p.airDash = 1
    p.y = p.on.y + p.on.sinkOffset
  } else {
    p.grace = Math.max(0, p.grace - dt)
  }

  if (dx && !p.dash) p.face = dx

  // STRICTLY SINGLE-JUMP ONLY (coyote grace > 0)! ZERO DOUBLE-JUMP!
  if (sim.bufferedJump > 0 && p.grace > 0 && (!p.dash || p.dash < u.ticks - 4) && p.bounce <= 1.095) {
    const wasOnIce = p.onIce || (p.on !== null && isSlabIceSurface(p.on, sim.season))
    const iceBoost = wasOnIce && Math.abs(p.vx) > 220
    const carry = p.dash && sim.style === 0 ? p.dashDir * Math.max(620, Math.abs(p.vx)) : p.vx
    let launchVx = clamp(carry, -650, 650)
    if (iceBoost) {
      const dir = dx || Math.sign(p.vx) || p.face
      launchVx = dir * Math.min(690, Math.max(Math.abs(p.vx) + 165, 595))
      sim.iceSlideJumps++
      p.bounce = Math.max(p.bounce, 0.34)
      p.boost = Math.abs(launchVx)
    }
    p.vx = launchVx
    p.dash = 0
    p.on = null
    p.onIce = false
    p.grace = 0
    p.land = 0
    p.vy = -u.up
    sim.bufferedJump = 0
    sim.events.push({ type: 'jump', iceBoost, x: p.x, y: p.y })
  }

  // 1 Rechargeable Air-Dash (Shift / X)
  if (sim.bufferedDash > 0 && !p.dashCD && p.airDash > 0 && p.bounce < 1.13) {
    sim.bufferedDash = 0
    p.dash = u.ticks
    p.dashDir = p.face
    p.dashCD = u.cd
    p.airDash = 0
    p.strike = 0
    p.land = 0
    p.bounce = 0
    sim.events.push({ type: 'dash', x: p.x, y: p.y - 36, dir: p.dashDir })
  }

  // Melee / Down-Slash Attack
  if (
    !p.slashCD &&
    (sim.bufferedAttack > 0 || (sim.assist && input.holdAttack && findTargetBell(sim, dx, input.down)))
  ) {
    const b = findTargetBell(sim, dx, input.down, true)
    const g = findTargetGuard(sim, true)
    const aimTarget = b ?? g
    p.dir = input.down && !p.on ? 1 : 0
    p.swing ^= 1
    p.strike = SWING_DURATION
    p.slashCD = 0.185
    p.hit = false
    if (aimTarget) {
      const ty = b ? b.y : g!.y - 56
      p.aim = Math.atan2(ty - (p.y - 46), aimTarget.x - p.x)
    } else {
      p.aim = p.dir ? (p.dir * Math.PI) / 2 : p.face < 0 ? Math.PI : 0
    }
    sim.bufferedAttack = 0
  }

  sim.bufferedJump = Math.max(0, sim.bufferedJump - dt)
  sim.bufferedDash = Math.max(0, sim.bufferedDash - dt)
  sim.bufferedAttack = Math.max(0, sim.bufferedAttack - dt)

  // Check Autumn Golden Gale Tailwind Tunnels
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

  // Horizontal Movement (with Winter Ice-Slide glide & Autumn Tailwind carry!)
  const prevX = p.x
  if (p.dash) {
    p.vx = u.dash * p.dashDir
    p.vy = 0
    p.dash--
    p.x += p.vx * dt
    if (!p.dash) p.vx = sim.style ? dx * u.speed : p.dashDir * 605
  } else {
    let baseSpeed = p.bounce ? mix(u.speed, p.boost, clamp(p.bounce / 0.18, 0, 1)) : u.speed
    if (p.onIce) baseSpeed = Math.max(baseSpeed, 575)
    if (p.inTailwind && dx >= 0) baseSpeed = Math.max(baseSpeed, tailwindTargetVx)

    const fast = dx !== 0 && dx * p.vx > baseSpeed
    let acc: number
    if (p.onIce) {
      // Crisp low-friction ice slide feel!
      acc = !dx ? 1350 : dx * p.vx < 0 ? 4800 : 3600
    } else {
      acc = fast
        ? 1850
        : !dx
          ? p.on
            ? u.brake
            : u.airStop
          : dx * p.vx < 0
            ? p.on
              ? u.reverse
              : u.air * 1.72
            : p.on
              ? u.accel
              : u.air
    }
    const targetVx = p.inTailwind && dx >= 0 ? Math.max(dx * baseSpeed, tailwindTargetVx * 0.78) : dx * baseSpeed
    p.vx = approach(p.vx, targetVx, acc * dt)
    p.x += p.vx * dt
  }

  // Solid Ice Barrier horizontal collision (blocks outside Summer)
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

  const clampedX = clamp(p.x, 24, COURSE_WORLD_END - 25)
  if (clampedX !== p.x) {
    p.x = clampedX
    p.vx = 0
  }

  // Seamless walk-across onto flush adjacent solid slab of same height
  if (p.on && (!groundedAt(p.x, p.on) || !isSlabSolid(p.on, sim.season))) {
    const nextSlab = sim.slabs.find(
      (s) => s !== p.on && isSlabSolid(s, sim.season) && Math.abs(s.y - p.y) <= 6 && groundedAt(p.x, s),
    )
    if (nextSlab) {
      p.on = nextSlab
      p.y = nextSlab.y + nextSlab.sinkOffset
      if (nextSlab.checkpointSection !== undefined && nextSlab.checkpointSection > sim.section) {
        sim.section = nextSlab.checkpointSection
        sim.checkpoint = checkpointForSection(sim.slabs, nextSlab.checkpointSection)
        sim.checkpointRank = nextSlab.checkpointSection * 2
      }
      if (
        nextSlab.respawnTier !== undefined &&
        (nextSlab.respawnTier > sim.checkpointRank ||
          (nextSlab.respawnTier === sim.checkpointRank && nextSlab.x > sim.checkpoint.ground.x))
      ) {
        sim.checkpointRank = nextSlab.respawnTier
        sim.checkpoint = { x: nextSlab.x + nextSlab.w * 0.5, ground: nextSlab }
      }
    } else {
      p.on = null
      if (p.dash) p.airDash = 0
    }
  }

  // Spring Blossom Buds + Floral Updrafts
  if (sim.season === 'spring') {
    for (const bud of sim.buds) {
      if (!p.on && !p.dash && p.x >= bud.updraftLeft && p.x <= bud.updraftRight && p.y <= bud.y && p.y >= bud.updraftTopY) {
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
        p.airDash = 1
        p.dashCD = 0
        p.refresh = 0.36
        p.usedBell = -1
        bud.cooldown = 0.24
        bud.pulse = 1
        sim.budBounces++
        sim.aerialCombo++
        sim.bestAerialCombo = Math.max(sim.bestAerialCombo, sim.aerialCombo)
        sim.events.push({ type: 'budBounce', id: bud.id, boosted: false, x: bud.x, y: bud.y })
      }
    }
  }

  // Vertical integration & slab landing
  if (!p.on && !p.dash) {
    if (!input.holdJump && !p.bounce && !p.inUpdraft && p.vy < -u.cut) {
      p.vy = Math.min(-u.cut, p.vy + 10000 * dt)
    }
    let g = p.bounce
      ? Math.abs(p.vy) < 124
        ? 2240
        : p.vy <= 0
          ? 3300
          : 3900
      : u.gravity * (Math.abs(p.vy) < 124 && input.holdJump ? 0.66 : p.vy > 0 ? u.fall : 1)
    if (p.inTailwind && p.vy > 0) g *= 0.62
    const oldY = p.y
    p.vy = Math.min(1320, p.vy + g * dt)
    p.y += p.vy * dt

    let landing: SeasonSlab | null = null
    if (p.vy >= 0) {
      for (const s of sim.slabs) {
        if (!isSlabSolid(s, sim.season)) continue
        const topY = s.y + s.sinkOffset
        if (!groundedAt(p.x, s) || oldY > topY + 6 || p.y < topY) continue
        if (!landing || topY < landing.y + landing.sinkOffset) landing = s
      }
    }
    if (landing) {
      const impact = p.vy
      p.y = landing.y + landing.sinkOffset
      p.vy = 0
      p.on = landing
      p.onIce = isSlabIceSurface(landing, sim.season)
      p.airDash = 1
      p.bounce = 0
      p.chain = 0
      p.usedBell = -1
      sim.aerialCombo = 0
      p.land = impact > 650 ? 0.09 : 0.045
      if (impact > 240) sim.events.push({ type: 'land', x: p.x, y: p.y, speed: impact })
      if (landing.checkpointSection !== undefined && landing.checkpointSection > sim.section) {
        sim.section = landing.checkpointSection
        sim.checkpoint = checkpointForSection(sim.slabs, landing.checkpointSection)
        sim.checkpointRank = landing.checkpointSection * 2
      }
      if (
        landing.respawnTier !== undefined &&
        (landing.respawnTier > sim.checkpointRank ||
          (landing.respawnTier === sim.checkpointRank && landing.x > sim.checkpoint.ground.x))
      ) {
        sim.checkpointRank = landing.respawnTier
        sim.checkpoint = { x: landing.x + landing.w * 0.5, ground: landing }
      }
    }
  }

  if (p.on && Math.abs(p.vx) > 25 && !p.dash) {
    p.run += (Math.abs(p.vx) * dt) / 35
  } else {
    p.run = 0
  }

  // Dual-Polarity Hazard #1: Active Thorns (Spring/Summer/Autumn ONLY; safely blanketed by snow-ice in Winter!)
  if (sim.season !== 'winter' && p.invuln <= 0) {
    for (const s of sim.slabs) {
      if (s.kind !== 'thorns') continue
      if (p.x > s.x + 8 && p.x < s.x + s.w - 8 && p.y >= s.y - 16 && p.y <= s.y + 42) {
        respawnAtCheckpoint(sim, 'thorns')
        return
      }
    }
  }

  // Dual-Polarity Hazard #2: Hanging Winter Icicles (active in Spring/Autumn/Winter; melted harmlessly in Summer!)
  if (sim.season !== 'summer' && p.invuln <= 0) {
    for (const ic of sim.icicles) {
      if (p.x + 14 > ic.x && p.x - 14 < ic.x + ic.w && p.y > ic.y + 12 && p.y - 74 < ic.y + ic.h) {
        respawnAtCheckpoint(sim, 'icicle')
        return
      }
    }
  }

  // Unfrozen Water splash check
  if (sim.season !== 'winter' && !p.on) {
    for (const s of sim.slabs) {
      if (s.kind !== 'water') continue
      if (p.x > s.x + 12 && p.x < s.x + s.w - 12 && p.y > s.y + 42) {
        respawnAtCheckpoint(sim, 'water')
        return
      }
    }
  }

  // Melee / Down-Slash Resolution: 1) Active Bell -> 2) Bloomed Blossom Bud (↓+J 春绽强弹) -> 3) Frozen Guard
  let hitSomething = false
  if (!p.hit && p.strike > 0.008) {
    const activeBell = findTargetBell(sim, dx, input.down, false, false)
    if (activeBell) {
      const side = dx || Math.sign(p.vx) || p.face
      const plunge = input.down && !p.on
      const precise = Math.hypot(activeBell.x - p.x, activeBell.y - p.y + 46) < 98
      const maxRise = activeBell.kind === 'thermal' ? 465 : activeBell.kind === 'vine' ? 440 : 390
      const rise = clamp(p.y - activeBell.y + activeBell.height + (plunge ? 24 : 0), 165, maxRise)
      p.aim = Math.atan2(activeBell.y - p.y + 46, activeBell.x - p.x)
      p.hit = true
      p.usedBell = activeBell.id
      activeBell.ring = 1
      activeBell.lit = true
      activeBell.lock = 0.34
      activeBell.hitDir = side
      activeBell.kick = 1
      p.strike = SWING_DURATION
      p.slashCD = 0.1
      p.face = side
      p.dash = 0
      p.land = 0
      p.vy = -Math.sqrt(2 * 3300 * rise)
      const impulse = dx ? computeBellImpulse(activeBell, rise, p.x, p.y, dx) : activeBell.speed
      p.vx = dx ? dx * impulse : plunge ? 0 : side * Math.min(200, Math.abs(p.vx) * 0.45)
      p.on = null
      p.grace = 0
      p.bounce = 1.18
      p.boost = impulse
      p.airDash = 1
      p.dashCD = 0
      p.refresh = 0.38
      sim.bufferedJump = 0
      sim.bufferedDash = 0
      sim.bufferedAttack = 0
      p.chain++
      sim.runHits++
      sim.bestChain = Math.max(sim.bestChain, p.chain)
      sim.aerialCombo++
      sim.bestAerialCombo = Math.max(sim.bestAerialCombo, sim.aerialCombo)
      sim.freeze = precise ? 0.036 : 0.022
      hitSomething = true
      sim.events.push({
        type: 'bellHit',
        id: activeBell.id,
        kind: activeBell.kind,
        x: activeBell.x,
        y: activeBell.y,
        precise,
        chain: p.chain,
      })
    } else {
      // Check down-slash on Spring Blossom Bud (「春绽强弹」)
      const bud = input.down ? findTargetBud(sim) : null
      if (bud) {
        p.hit = true
        p.on = null
        p.dash = 0
        p.grace = 0
        p.vy = -bud.slashBounceVy
        p.bounce = 0.82
        p.boost = Math.max(Math.abs(p.vx), 495)
        p.airDash = 1
        p.dashCD = 0
        p.refresh = 0.42
        p.usedBell = -1
        bud.cooldown = 0.24
        bud.pulse = 1
        sim.budBounces++
        sim.budSlashBoosts++
        sim.runHits++
        sim.aerialCombo++
        sim.bestAerialCombo = Math.max(sim.bestAerialCombo, sim.aerialCombo)
        sim.freeze = 0.032
        hitSomething = true
        sim.events.push({ type: 'budBounce', id: bud.id, boosted: true, x: bud.x, y: bud.y })
      } else {
        const inactiveBell = findTargetBell(sim, dx, input.down, false, true)
        if (inactiveBell && !isBellActive(inactiveBell, sim.season)) {
          p.hit = true
          sim.events.push({
            type: 'bellBlocked',
            id: inactiveBell.id,
            needSeason: inactiveBell.season,
            x: inactiveBell.x,
            y: inactiveBell.y,
          })
        }
      }
    }
  }

  // Guard Strike Resolution
  if (!hitSomething && !p.hit && p.strike > 0.008) {
    const g = findTargetGuard(sim)
    if (g) {
      const side = Math.sign(g.x - p.x) || p.face
      p.aim = Math.atan2(g.y - 56 - (p.y - 46), g.x - p.x)
      p.hit = true
      p.strike = SWING_DURATION
      p.slashCD = 0.115
      p.face = side
      p.dash = 0
      p.invuln = Math.max(p.invuln, 0.48)
      if (sim.season === 'winter') {
        g.broken = true
        g.flash = 1
        g.pulse = 0
        sim.shatteredGuards++
        p.on = null
        p.grace = 0
        p.vy = -960
        p.vx = dx ? dx * 525 : side * 440
        p.bounce = 0.78
        p.boost = 535
        p.airDash = 1
        p.dashCD = 0
        p.refresh = 0.44
        p.usedBell = -1
        p.chain++
        sim.runHits++
        sim.bestChain = Math.max(sim.bestChain, p.chain)
        sim.aerialCombo++
        sim.bestAerialCombo = Math.max(sim.bestAerialCombo, sim.aerialCombo)
        sim.freeze = 0.042
        sim.events.push({ type: 'guardShatter', x: g.x, y: g.y - 56 })
      } else {
        g.flash = 1
        p.vx = -side * 240
        if (!p.on) p.vy = -560
        sim.freeze = 0.024
        sim.events.push({ type: 'guardClank', x: g.x, y: g.y - 56 })
      }
      hitSomething = true
    }
  }

  // Guard AI & Hazard Resolution
  for (const g of sim.guards) {
    g.flash = Math.max(0, g.flash - dt * 2.8)
    g.frozen = sim.season === 'winter'
    if (g.broken || g.frozen) continue
    g.timer -= dt
    if (g.phase === 'patrol') {
      g.x += g.dir * 72 * dt
      if (g.x <= g.minX) {
        g.x = g.minX
        g.dir = 1
      }
      if (g.x >= g.maxX) {
        g.x = g.maxX
        g.dir = -1
      }
      if (g.timer <= 0) {
        g.phase = 'telegraph'
        g.timer = 0.7
        g.pulse = 0
      }
    } else if (g.phase === 'telegraph') {
      if (g.timer <= 0) {
        g.phase = 'pulse'
        g.timer = 0.45
        g.pulse = 1
      }
    } else {
      g.pulse = clamp(g.timer / 0.45, 0, 1)
      if (g.timer <= 0) {
        g.phase = 'patrol'
        g.timer = 2.1
        g.pulse = 0
      }
    }
  }

  if (sim.season !== 'winter' && p.invuln <= 0 && p.strike <= 0.008) {
    for (const g of sim.guards) {
      if (g.broken || g.frozen) continue
      const bodyHit = Math.abs(p.x - g.x) < 32 && p.y > g.y - 102 && p.y - 82 < g.y
      const pulseHit = g.phase === 'pulse' && Math.hypot(p.x - g.x, p.y - 44 - (g.y - 56)) < 58
      if (bodyHit || pulseHit) {
        respawnAtCheckpoint(sim, 'guard')
        return
      }
    }
  }

  // Collectible Six-Section Seasonal Leaves (0/6)
  for (const leaf of sim.leaves) {
    if (leaf.taken) continue
    if (Math.hypot(p.x - leaf.x, (p.y - 44 - leaf.y) * 0.78) <= 66) {
      leaf.taken = true
      sim.events.push({
        type: 'leaf',
        id: leaf.id,
        season: leaf.season,
        x: leaf.x,
        y: leaf.y,
        total: countCollectedLeaves(sim),
      })
    }
  }

  sim.nearTerminal = Math.abs(p.x - COURSE_TERMINAL.x) < 140 && Math.abs(p.y - COURSE_TERMINAL.y) < 92

  if (p.y > COURSE_WORLD_HEIGHT + 45) {
    respawnAtCheckpoint(sim, 'fall')
  }
}
