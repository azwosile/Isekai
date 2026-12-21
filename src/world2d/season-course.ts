/**
 * Deterministic 2D 《四季回廊》 (Four-Season Cloister) — Upgraded 6-Section 《汐》 Precision Engine.
 * Strictly NO double-jump: single-jump (coyote + buffer + variable cut) + 1 rechargeable Air-Dash +
 * crisp melee / down-slash pogo + instant 4-season switching with rich interlocking seasonal mechanics.
 */

import { ROOM_SPECS } from './season-rooms/index.ts'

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
export const COURSE_WORLD_HEIGHT = 900
export const COURSE_ROOM_WIDTH = 1240
export const COURSE_ROOM_HEIGHT = 900
export const COURSE_ROOM_SLOT = 2200
export const COURSE_ROOM_ORIGIN_X = 500
export const COURSE_ROOM_COUNT = ROOM_SPECS.length
/** A portal is both the visible goal and its activation circle (radius in world px). */
export const COURSE_PORTAL_RADIUS = 64
/** Distance from feet to the character's body centre used for portal selection. */
export const COURSE_PORTAL_BODY_OFFSET = 44
export function courseRoomOriginX(index: number): number {
  return COURSE_ROOM_ORIGIN_X + index * COURSE_ROOM_SLOT
}
export const COURSE_WORLD_END =
  ROOM_SPECS.length === 0
    ? COURSE_ROOM_ORIGIN_X + COURSE_ROOM_WIDTH
    : COURSE_ROOM_ORIGIN_X + (ROOM_SPECS.length - 1) * COURSE_ROOM_SLOT + COURSE_ROOM_WIDTH + 400
function computeCourseTerminal(): { readonly x: number; readonly y: number } {
  for (let index = 0; index < ROOM_SPECS.length; index++) {
    const terminal = ROOM_SPECS[index]!.terminal
    if (terminal) return { x: courseRoomOriginX(index) + terminal.x, y: terminal.y }
  }
  return { x: COURSE_ROOM_ORIGIN_X, y: COURSE_ROOM_HEIGHT - 180 }
}
export const COURSE_TERMINAL = computeCourseTerminal()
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
  /** Optional legacy field retained for custom courses (e.g. Level 2 windclock, prism-combat); unused by Level 1. */
  readonly slashBounceVy?: number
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
  /** Optional authored fixed return direction; if set, the bell ignores the swing direction. */
  readonly forceDir?: -1 | 1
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

/** Runtime metadata for one screen-sized room. Coordinates are already offset into world space. */
export interface CourseRoom {
  readonly index: number
  readonly id: string
  readonly chapter: number
  readonly slot: number
  readonly title: string
  readonly hint?: string | undefined
  readonly originX: number
  readonly width: number
  readonly height: number
  readonly entrySeason: SeasonId
  readonly entryX: number
  readonly entryFacing: -1 | 1
  readonly entrySlab: SeasonSlab
  readonly portal?: { readonly x: number; readonly y: number; readonly r: number } | undefined
  readonly terminal?: { readonly x: number; readonly y: number; readonly slab: SeasonSlab } | undefined
  readonly requiredSeasons: readonly SeasonId[]
  readonly requiredBellKeys: readonly string[]
  readonly requiredBellIds: readonly number[]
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
  | { type: 'budBounce'; id: number; x: number; y: number }
  | { type: 'bellHit'; id: number; kind: BellKind; x: number; y: number; precise: boolean; chain: number }
  | { type: 'bellBlocked'; id: number; needSeason: SeasonId; x: number; y: number }
  | { type: 'guardShatter'; x: number; y: number }
  | { type: 'guardClank'; x: number; y: number }
  | { type: 'leaf'; id: number; season: SeasonId; x: number; y: number; total: number }
  | { type: 'respawn'; reason: 'fall' | 'water' | 'guard' | 'thorns' | 'icicle' | 'manual'; x: number; y: number }
  | { type: 'roomEnter'; room: number; id: string }
  | { type: 'roomClear'; room: number; id: string }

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
  rooms: CourseRoom[]
  roomIndex: number
  /** Events completed in the current room attempt; reset by enterRoom/respawnAtCheckpoint. */
  roomSwitchedSeasons: SeasonId[]
  roomHitBellIds: number[]
  buds: BlossomBud[]
  barriers: IceBarrier[]
  icicles: HangingIcicle[]
  tailwinds: TailwindTunnel[]
  bells: SeasonBell[]
  guards: SnapshotGuard[]
  leaves: SeasonLeaf[]
  section: number
  checkpoint: { x: number; ground: SeasonSlab }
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
  '02/06 · 荷叶与风廊',
  '03/06 · 雪棘与融锥',
  '04/06 · 落叶钟井',
  '05/06 · 双影塔',
  '06/06 · 四时协奏终章',
  '终点 · 顶部打印终端',
]

export const SECTION_HINTS: readonly string[] = [
  '01 冰河与花风：这一章要读懂「水」和「花」的关系。失败就回本房入口。',
  '02 荷叶与风廊：夏热铃升空后切秋，顺着延展的秋风去最右；回旋秋铃会把你送回来。',
  '03 雪棘与融锥：安全与致命，会随季节翻转；三枚铃要一口气连起来。',
  '04 钟腰脆叶：钟声把你送上钟腰，脆叶只能踩半秒，脚一沾叶就往左跳。',
  '05 热铃落荷：热铃与花苞把你送上半空，夏荷只撑半秒。',
  '06 四时协奏：四时的顺序，就是最后两间房的骨架。',
  '已抵达顶部打印终端 · 按 E 实体打印返回 3D 巨型相片桌！',
]

/**
 * Turn the local-coordinate room scripts into one mutable simulation world. Rooms are placed
 * in disjoint world slots only to keep collision arrays simple; gameplay is camera-locked to
 * the current room and room exits advance by room index, never by walking along a long map.
 */
function buildCourseWorld(): {
  slabs: SeasonSlab[]
  buds: BlossomBud[]
  barriers: IceBarrier[]
  icicles: HangingIcicle[]
  tailwinds: TailwindTunnel[]
  bells: SeasonBell[]
  guards: SnapshotGuard[]
  leaves: SeasonLeaf[]
  rooms: CourseRoom[]
} {
  const slabs: SeasonSlab[] = []
  const buds: BlossomBud[] = []
  const barriers: IceBarrier[] = []
  const icicles: HangingIcicle[] = []
  const tailwinds: TailwindTunnel[] = []
  const bells: SeasonBell[] = []
  const leaves: SeasonLeaf[] = []
  const rooms: CourseRoom[] = []

  for (let index = 0; index < ROOM_SPECS.length; index++) {
    const spec = ROOM_SPECS[index]!
    const originX = courseRoomOriginX(index)
    const localSlabs = new Map<string, SeasonSlab>()
    for (const def of spec.slabs) {
      const kind = def.kind ?? 'stone'
      if (localSlabs.has(def.key)) throw new Error(`room ${spec.id}: duplicate slab key ${def.key}`)
      const slab: SeasonSlab = {
        id: slabs.length,
        x: originX + def.x,
        y: def.y,
        w: def.w,
        visualType: def.visualType ?? (kind === 'stone' ? 0 : kind === 'thorns' || kind === 'water' ? 1 : 2),
        kind,
        label: def.label ?? def.key,
        stateTimer: 0,
        brokenTimer: 0,
        sinkOffset: 0,
      }
      slabs.push(slab)
      localSlabs.set(def.key, slab)
    }

    const localBells = new Map<string, SeasonBell>()
    for (const def of spec.bells ?? []) {
      if (localBells.has(def.key)) throw new Error(`room ${spec.id}: duplicate bell key ${def.key}`)
      const retractedY = def.kind === 'vine' ? def.baseY - 195 : def.baseY
      const season: SeasonId =
        def.kind === 'vine' ? 'spring' : def.kind === 'thermal' ? 'summer' : def.kind === 'autumn' ? 'autumn' : 'winter'
      const bell: SeasonBell = {
        id: bells.length,
        x: originX + def.x,
        baseY: def.baseY,
        retractedY,
        y: def.kind === 'vine' ? retractedY : def.baseY,
        kind: def.kind,
        season,
        sway: def.sway ?? 0,
        height: def.height ?? 230,
        speed: def.speed ?? 540,
        targetX: originX + def.targetX,
        targetY: def.targetY,
        ...(def.forceDir === undefined ? {} : { forceDir: def.forceDir }),
        ring: 0,
        lock: 0,
        lit: false,
        hitDir: 1,
        kick: 0,
      }
      bells.push(bell)
      localBells.set(def.key, bell)
    }

    for (const def of spec.buds ?? []) {
      buds.push({
        id: buds.length,
        x: originX + def.x,
        y: def.y,
        bounceVy: def.bounceVy ?? 1280,
        updraftLeft: originX + (def.updraftLeft ?? def.x - 130),
        updraftRight: originX + (def.updraftRight ?? def.x + 230),
        updraftTopY: def.updraftTopY ?? def.y - 440,
        cooldown: 0,
        pulse: 0,
      })
    }
    for (const def of spec.barriers ?? []) {
      barriers.push({ id: barriers.length, x: originX + def.x, y: def.y, w: def.w, h: def.h, meltVisual: 0 })
    }
    for (const def of spec.icicles ?? []) {
      icicles.push({ id: icicles.length, x: originX + def.x, y: def.y, w: def.w, h: def.h, meltVisual: 0 })
    }
    for (const def of spec.tailwinds ?? []) {
      tailwinds.push({ id: tailwinds.length, x: originX + def.x, y: def.y, w: def.w, h: def.h, boostVx: def.boostVx ?? 650 })
    }
    for (const def of spec.leaves ?? []) {
      if (leaves.some((leaf) => leaf.id === def.id)) throw new Error(`duplicate leaf id ${def.id}`)
      leaves.push({ id: def.id, season: def.season, x: originX + def.x, y: def.y, taken: false })
    }

    const entrySlab = localSlabs.get(spec.entry.slab)
    if (!entrySlab) throw new Error(`room ${spec.id}: missing entry slab ${spec.entry.slab}`)
    const portal = spec.portal
      ? { x: originX + spec.portal.x, y: spec.portal.y, r: spec.portal.r ?? COURSE_PORTAL_RADIUS }
      : undefined
    const terminalDef = spec.terminal
    const terminalSlab = terminalDef ? localSlabs.get(terminalDef.slab) : undefined
    if (terminalDef && !terminalSlab) throw new Error(`room ${spec.id}: missing terminal slab ${terminalDef.slab}`)
    const requiredBellIds = spec.requiredBells.map((key) => {
      const found = localBells.get(key)
      if (!found) throw new Error(`room ${spec.id}: missing required bell ${key}`)
      return found.id
    })
    rooms.push({
      index,
      id: spec.id,
      chapter: spec.chapter,
      slot: spec.slot,
      title: spec.title,
      hint: spec.hint,
      originX,
      width: COURSE_ROOM_WIDTH,
      height: COURSE_ROOM_HEIGHT,
      entrySeason: spec.entrySeason,
      entryX: originX + spec.entry.x,
      entryFacing: spec.entry.facing ?? 1,
      entrySlab,
      portal,
      terminal: terminalDef && terminalSlab ? { x: originX + terminalDef.x, y: terminalDef.y, slab: terminalSlab } : undefined,
      requiredSeasons: [...spec.requiredSeasons],
      requiredBellKeys: [...spec.requiredBells],
      requiredBellIds,
    })
  }
  leaves.sort((a, b) => a.id - b.id)
  return { slabs, buds, barriers, icicles, tailwinds, bells, guards: [], leaves, rooms }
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

export function getActiveRoom(sim: SeasonSimulation): CourseRoom | null {
  const room = sim.rooms[sim.roomIndex]
  if (!room) return null
  // Custom free-scroll courses (e.g. Level 2 windclock) replace sim.slabs after createSeasonSimulation().
  return sim.slabs.includes(room.entrySlab) ? room : null
}

/**
 * The authored exit gate. Required seasons are an ordered subsequence of actual switches,
 * the current season must be the last required one (pressing a missing season briefly is not
 * enough), and every required bell must have been rung since room entry/respawn.
 */
export function roomRequirementsMet(sim: SeasonSimulation): boolean {
  const room = getActiveRoom(sim)
  if (!room) return false
  let sequence = 0
  for (const season of sim.roomSwitchedSeasons) {
    if (sequence < room.requiredSeasons.length && season === room.requiredSeasons[sequence]) sequence++
  }
  if (sequence !== room.requiredSeasons.length) return false
  if (room.requiredSeasons.length > 0 && sim.season !== room.requiredSeasons[room.requiredSeasons.length - 1]) return false
  return (
    room.requiredBellIds.every((id) => sim.roomHitBellIds.includes(id))
  )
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

/** First room of a chapter for snapshot/re-entry; section 6 starts at the final room entry. */
export function roomIndexForSection(sectionId: number): number {
  if (ROOM_SPECS.length === 0) return 0
  if (sectionId >= 6) return ROOM_SPECS.length - 1
  const found = ROOM_SPECS.findIndex((room) => room.chapter === sectionId)
  return found < 0 ? 0 : found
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
  room?: number
}): SeasonSimulation {
  const world = buildCourseWorld()
  if (world.rooms.length === 0) throw new Error('season course has no rooms')
  const startRoomIndex = clampRoomIndex(options?.room ?? 0, world.rooms.length)
  const startRoom = world.rooms[startRoomIndex]!
  const start = { x: startRoom.entryX, ground: startRoom.entrySlab }
  const acUnlocked = options?.acUnlocked ?? false
  const initialSeason = acUnlocked ? (options?.initialSeason ?? startRoom.entrySeason) : 'autumn'
  const bells = world.bells
  for (const b of bells) {
    if (b.kind === 'vine') b.y = initialSeason === 'spring' ? b.baseY : b.retractedY
  }
  const guards = world.guards
  for (const g of guards) g.frozen = initialSeason === 'winter'
  const player = makePlayer(start.x, start.ground)
  player.face = startRoom.entryFacing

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
    player,
    slabs: world.slabs,
    rooms: world.rooms,
    roomIndex: startRoomIndex,
    roomSwitchedSeasons: [],
    roomHitBellIds: [],
    buds: world.buds,
    barriers: world.barriers,
    icicles: world.icicles,
    tailwinds: world.tailwinds,
    bells,
    guards,
    leaves: world.leaves,
    section: Math.min(5, startRoom.chapter),
    checkpoint: start,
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

function clampRoomIndex(index: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.trunc(index)))
}

export function switchSeason(sim: SeasonSimulation, next: SeasonId): boolean {
  if (!sim.acUnlocked) {
    sim.events.push({ type: 'seasonLocked', season: next })
    return false
  }
  if (sim.season === next) return false
  const midAir = !sim.player.on
  sim.season = next
  // Keep the full chronological log: a stray early press must never swallow a later, in-order
  // switch of the same season (roomRequirementsMet scans this as an ordered subsequence).
  sim.roomSwitchedSeasons.push(next)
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

/** Reset only the mechanic state owned by a room (player/global scores/leaf pickups stay intact). */
function resetRoomMechanisms(sim: SeasonSimulation, roomIndex: number): void {
  const room = sim.rooms[roomIndex]
  if (!room) return
  const inRoom = (x: number): boolean => x >= room.originX && x < room.originX + room.width
  for (const s of sim.slabs) {
    if (!inRoom(s.x)) continue
    s.stateTimer = 0
    s.brokenTimer = 0
    s.sinkOffset = 0
  }
  for (const b of sim.bells) {
    if (!inRoom(b.x)) continue
    b.lock = 0
    b.ring = 0
    b.kick = 0
    b.y = b.kind === 'vine' ? (sim.season === 'spring' ? b.baseY : b.retractedY) : b.baseY
  }
  for (const bud of sim.buds) {
    if (!inRoom(bud.x)) continue
    bud.cooldown = 0
    bud.pulse = 0
  }
  for (const wall of sim.barriers) {
    if (inRoom(wall.x)) wall.meltVisual = 0
  }
  for (const ice of sim.icicles) {
    if (inRoom(ice.x)) ice.meltVisual = 0
  }
}

export function respawnAtCheckpoint(
  sim: SeasonSimulation,
  reason: 'fall' | 'water' | 'guard' | 'thorns' | 'icicle' | 'manual',
): void {
  const room = getActiveRoom(sim)
  if (room) {
    if (sim.acUnlocked) sim.season = room.entrySeason
    resetRoomMechanisms(sim, sim.roomIndex)
  } else {
    for (const s of sim.slabs) {
      s.stateTimer = 0
      s.brokenTimer = 0
      s.sinkOffset = 0
    }
    for (const b of sim.bells) {
      b.lock = 0
      b.ring = 0
      b.kick = 0
      b.y = b.kind === 'vine' ? (sim.season === 'spring' ? b.baseY : b.retractedY) : b.baseY
    }
    for (const bud of sim.buds) {
      bud.cooldown = 0
      bud.pulse = 0
    }
    for (const wall of sim.barriers) wall.meltVisual = 0
    for (const ice of sim.icicles) ice.meltVisual = 0
  }
  sim.player = makePlayer(sim.checkpoint.x, sim.checkpoint.ground)
  sim.player.invuln = reason === 'guard' ? 0.78 : 0.35
  sim.roomSwitchedSeasons = []
  sim.roomHitBellIds = []
  sim.freeze = 0
  sim.aerialCombo = 0
  sim.bufferedJump = 0
  sim.bufferedDash = 0
  sim.bufferedAttack = 0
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
  if (room) sim.section = Math.min(5, room.chapter)
  if (reason === 'guard') sim.guardResets++
  else if (reason === 'water') sim.waterResets++
  else if (reason === 'thorns') sim.thornResets++
  else if (reason === 'icicle') sim.icicleResets++
  else if (reason === 'fall') sim.fallResets++
  sim.events.push({ type: 'respawn', reason, x: sim.player.x, y: sim.player.y })
}

/** Move to another single-screen room and reset its entry state; chapter progress is clamped to 0..5. */
export function enterRoom(sim: SeasonSimulation, roomIndex: number): boolean {
  const room = sim.rooms[roomIndex]
  if (!room) return false
  sim.roomIndex = roomIndex
  sim.section = Math.min(5, room.chapter)
  sim.checkpoint = { x: room.entryX, ground: room.entrySlab }
  sim.roomSwitchedSeasons = []
  sim.roomHitBellIds = []
  if (sim.acUnlocked) sim.season = room.entrySeason
  resetRoomMechanisms(sim, roomIndex)
  sim.player = makePlayer(room.entryX, room.entrySlab)
  sim.player.face = room.entryFacing
  sim.aerialCombo = 0
  sim.freeze = 0
  sim.nearTerminal = false
  sim.bufferedJump = 0
  sim.bufferedDash = 0
  sim.bufferedAttack = 0
  sim.events.push({ type: 'roomEnter', room: roomIndex, id: room.id })
  return true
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
        sim.events.push({ type: 'budBounce', id: bud.id, x: bud.x, y: bud.y })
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

  // Melee resolution: active bell first, then Frozen Guard. A down-slash never boosts off a blossom bud.
  let hitSomething = false
  if (!p.hit && p.strike > 0.008) {
    const activeBell = findTargetBell(sim, dx, input.down, false, false)
    if (activeBell) {
      const side = activeBell.forceDir ?? (dx || Math.sign(p.vx) || p.face)
      const launchDir = activeBell.forceDir ?? dx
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
      const impulse = launchDir ? computeBellImpulse(activeBell, rise, p.x, p.y, launchDir) : activeBell.speed
      p.vx = launchDir ? launchDir * impulse : plunge ? 0 : side * Math.min(200, Math.abs(p.vx) * 0.45)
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
      if (!sim.roomHitBellIds.includes(activeBell.id)) sim.roomHitBellIds.push(activeBell.id)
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

  const room = getActiveRoom(sim)
  if (room) {
    if (room.portal && roomRequirementsMet(sim)) {
      const dx = p.x - room.portal.x
      const dy = p.y - COURSE_PORTAL_BODY_OFFSET - room.portal.y
      if (dx * dx + dy * dy <= room.portal.r * room.portal.r) {
        const next = sim.roomIndex + 1
        if (next < sim.rooms.length) {
          sim.events.push({ type: 'roomClear', room: sim.roomIndex, id: room.id })
          enterRoom(sim, next)
          return
        }
      }
    }

    sim.nearTerminal =
      Boolean(room.terminal) &&
      roomRequirementsMet(sim) &&
      Math.abs(p.x - COURSE_TERMINAL.x) < 140 &&
      Math.abs(p.y - COURSE_TERMINAL.y) < 92
    if (sim.nearTerminal) sim.section = 6

    if (
      p.y > room.height + 45 ||
      p.y < -70 ||
      p.x < room.originX - 70 ||
      p.x > room.originX + room.width + 70
    ) {
      respawnAtCheckpoint(sim, 'fall')
    }
  } else {
    sim.nearTerminal = Math.abs(p.x - COURSE_TERMINAL.x) < 140 && Math.abs(p.y - COURSE_TERMINAL.y) < 92
    if (p.y > COURSE_WORLD_HEIGHT + 45) {
      respawnAtCheckpoint(sim, 'fall')
    }
  }
}
