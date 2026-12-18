import {
  createDimensionStore,
  type DimensionState,
  type EventOf,
  type PlayerSnapshot,
  type Transition,
} from '../shared/state/index.ts'
import type { SeasonId } from '../world2d/season-course.ts'
import type { SylviaFullTier } from '../world3d/sylvia-full.ts'

export type MainWorld = 'reality_3d' | 'world_2d'
export type AvatarMode = 'tabletop-q' | 'ep6-full'
export type GpuQualityTier = 0 | 1 | 2

export type MainExtensionEvent = EventOf<{
  'isekai:print-started': {
    readonly pace: 'first' | 'fast'
    readonly duration: number
    readonly count: number
  }
  'isekai:print-completed': {
    readonly count: number
  }
  'isekai:toast': {
    readonly text: string
  }
}>

export type MainStore = ReturnType<typeof createMainStore>

export const PRINT_DURATION_FIRST = 2.2
export const PRINT_DURATION_FAST = 1.1

export const WORLD_FLAGS = {
  remotePicked: 'ac.remotePicked',
  acUnlocked: 'ac.unlocked',
  selfieCompleted: 'polaroid.selfieCompleted',
  season: 'season.current',
  section: 'course.section',
  leaves: 'course.leaves',
  leafMask: 'course.leafMask',
  terminalReached: 'course.terminalReached',
  printCount: 'printer.printCount',
  pendingPrintFx: 'printer.pendingPrintFx',
  avatarMode: 'world3d.avatarMode',
  ep6Tier: 'world3d.ep6Tier',
} as const

export interface IntegrationSnapshot {
  readonly activeDimension: MainWorld
  readonly pending: Transition<MainWorld> | null
  readonly remotePicked: boolean
  readonly acUnlocked: boolean
  readonly selfieCompleted: boolean
  readonly season: SeasonId
  readonly section: number
  readonly leaves: number
  readonly leafMask: number
  readonly terminalReached: boolean
  readonly printCount: number
  readonly pendingPrintFx: boolean
  readonly nextPrintDuration: number
  readonly avatarMode: AvatarMode
  readonly ep6Tier: SylviaFullTier
  readonly objectiveText: string
}

export interface CourseSyncPayload {
  readonly season: SeasonId
  readonly section: number
  readonly leaves: number
  readonly leafMask: number
  readonly terminalReached: boolean
}

export function isSeasonId(value: unknown): value is SeasonId {
  return value === 'spring' || value === 'summer' || value === 'autumn' || value === 'winter'
}

export function createMainStore(report: (error: unknown) => void = console.error) {
  return createDimensionStore<MainWorld, MainExtensionEvent>('reality_3d', report)
}

function readBool(flags: Readonly<Record<string, unknown>>, key: string): boolean {
  return flags[key] === true
}

function readInt(flags: Readonly<Record<string, unknown>>, key: string, fallback = 0): number {
  const raw = flags[key]
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.trunc(raw) : fallback
}

export function resolveObjectiveText(snap: Omit<IntegrationSnapshot, 'objectiveText'>): string {
  if (snap.activeDimension === 'reality_3d') {
    if (snap.avatarMode === 'ep6-full') {
      return 'EP6 等身客厅漫游 · E 挥手 · B 表情 · G 切模 · T 回 Q 版桌'
    }
    if (!snap.remotePicked) return '① 桌面拾取空调遥控器（按 E）'
    if (!snap.acUnlocked) return '② 拍立得拍墙面空调解锁四季（按 E）'
    if (!snap.selfieCompleted && snap.printCount === 0) {
      return '③ 站至自拍取景点按 E 自拍入画'
    }
    if (snap.printCount === 0) return '③ 站至自拍取景点按 E 重返 2D 四季回廊'
    return '⑤ 已蓝光打印回 3D · 按 E 自拍入画 / T 切 EP6 等身'
  }
  if (!snap.acUnlocked) {
    return '未解锁切季 · 可回 3D 拍空调解锁（或一键体验）'
  }
  if (!snap.terminalReached) {
    return `④ 段 ${Math.min(6, snap.section + 1)}/6 · 抵终点打印机按 E 蓝光回 3D`
  }
  return '④ 已达小型打印终端 · 按 E 触发蓝光云图打印回 3D'
}

export function readIntegrationSnapshot(state: DimensionState<MainWorld>): IntegrationSnapshot {
  const flags = state.worldFlags
  const remotePicked = readBool(flags, WORLD_FLAGS.remotePicked)
  const acUnlocked = readBool(flags, WORLD_FLAGS.acUnlocked)
  const selfieCompleted = readBool(flags, WORLD_FLAGS.selfieCompleted)
  const rawSeason = flags[WORLD_FLAGS.season]
  const season: SeasonId = isSeasonId(rawSeason) ? rawSeason : 'autumn'
  const section = Math.max(0, Math.min(6, readInt(flags, WORLD_FLAGS.section, 0)))
  const leaves = Math.max(0, Math.min(6, readInt(flags, WORLD_FLAGS.leaves, 0)))
  const leafMask = Math.max(0, readInt(flags, WORLD_FLAGS.leafMask, 0))
  const terminalReached = readBool(flags, WORLD_FLAGS.terminalReached)
  const printCount = Math.max(0, readInt(flags, WORLD_FLAGS.printCount, 0))
  const pendingPrintFx = readBool(flags, WORLD_FLAGS.pendingPrintFx)
  const nextPrintDuration = printCount === 0 ? PRINT_DURATION_FIRST : PRINT_DURATION_FAST
  const avatarMode: AvatarMode =
    flags[WORLD_FLAGS.avatarMode] === 'ep6-full' ? 'ep6-full' : 'tabletop-q'
  const ep6Tier: SylviaFullTier = flags[WORLD_FLAGS.ep6Tier] === 'high' ? 'high' : 'low'

  const base: Omit<IntegrationSnapshot, 'objectiveText'> = {
    activeDimension: state.activeDimension,
    pending: state.pending,
    remotePicked,
    acUnlocked,
    selfieCompleted,
    season,
    section,
    leaves,
    leafMask,
    terminalReached,
    printCount,
    pendingPrintFx,
    nextPrintDuration,
    avatarMode,
    ep6Tier,
  }
  return {
    ...base,
    objectiveText: resolveObjectiveText(base),
  }
}

export function recordRemotePicked(store: MainStore): boolean {
  const snap = readIntegrationSnapshot(store.read.getState())
  if (snap.remotePicked) return false
  store.dispatch({
    type: 'ITEM_ACQUIRED',
    item: {
      id: 'ac-remote',
      name: '空调遥控器',
      origin: 'reality_3d',
      usableIn: ['reality_3d', 'world_2d'],
    },
  })
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.remotePicked,
    value: true,
    source: 'reality_3d',
  })
  store.dispatch({
    type: 'PROGRESS_CHANGED',
    progress: {
      level: 'tabletop-living-room',
      step: 'ac-remote-picked',
      goals: ['前往右侧拍立得拍摄墙面空调入画'],
    },
  })
  return true
}

export function recordAcSnapped(store: MainStore): boolean {
  const snap = readIntegrationSnapshot(store.read.getState())
  if (!snap.remotePicked) {
    recordRemotePicked(store)
  }
  if (snap.acUnlocked) return false
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.acUnlocked,
    value: true,
    source: 'reality_3d',
    target: 'world_2d',
  })
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.season,
    value: snap.season,
    source: 'reality_3d',
    target: 'world_2d',
  })
  store.dispatch({
    type: 'STORY_TRIGGERED',
    source: 'reality_3d',
    cue: 'ac_photo_into_2d',
  })
  store.dispatch({
    type: 'PROGRESS_CHANGED',
    progress: {
      level: 'tabletop-living-room',
      step: 'ac-unlocked',
      goals: ['站至拍立得镜头前自拍取景点按 E 自拍入画'],
    },
  })
  return true
}

export function recordSelfieCompleted(store: MainStore): boolean {
  const snap = readIntegrationSnapshot(store.read.getState())
  if (snap.selfieCompleted) return false
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.selfieCompleted,
    value: true,
    source: 'reality_3d',
    target: 'world_2d',
  })
  store.dispatch({
    type: 'STORY_TRIGGERED',
    source: 'reality_3d',
    cue: 'selfie_polaroid_enter_2d',
  })
  return true
}

export function recordAvatarMode(store: MainStore, mode: AvatarMode): void {
  const snap = readIntegrationSnapshot(store.read.getState())
  if (snap.avatarMode === mode) return
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.avatarMode,
    value: mode,
    source: 'reality_3d',
  })
}

export function recordEp6Tier(store: MainStore, tier: SylviaFullTier): void {
  const snap = readIntegrationSnapshot(store.read.getState())
  if (snap.ep6Tier === tier) return
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.ep6Tier,
    value: tier,
    source: 'reality_3d',
  })
}

export function syncCourseProgress(store: MainStore, payload: CourseSyncPayload): void {
  const current = readIntegrationSnapshot(store.read.getState())
  if (current.season !== payload.season) {
    store.dispatch({
      type: 'FLAG_CHANGED',
      key: WORLD_FLAGS.season,
      value: payload.season,
      source: 'world_2d',
      target: 'reality_3d',
    })
  }
  if (current.section !== payload.section) {
    store.dispatch({
      type: 'FLAG_CHANGED',
      key: WORLD_FLAGS.section,
      value: payload.section,
      source: 'world_2d',
    })
  }
  if (current.leaves !== payload.leaves) {
    store.dispatch({
      type: 'FLAG_CHANGED',
      key: WORLD_FLAGS.leaves,
      value: payload.leaves,
      source: 'world_2d',
    })
  }
  if (current.leafMask !== payload.leafMask) {
    store.dispatch({
      type: 'FLAG_CHANGED',
      key: WORLD_FLAGS.leafMask,
      value: payload.leafMask,
      source: 'world_2d',
    })
  }
  if (current.terminalReached !== payload.terminalReached) {
    store.dispatch({
      type: 'FLAG_CHANGED',
      key: WORLD_FLAGS.terminalReached,
      value: payload.terminalReached,
      source: 'world_2d',
      target: 'reality_3d',
    })
  }
}

export async function triggerMiniPrinterReturn(
  store: MainStore,
  activate: (request: Transition<MainWorld>, signal: AbortSignal) => Promise<boolean> | boolean,
  snapshot?: PlayerSnapshot,
): Promise<boolean> {
  const before = readIntegrationSnapshot(store.read.getState())
  if (before.activeDimension !== 'world_2d' || before.pending) return false

  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.terminalReached,
    value: true,
    source: 'world_2d',
    target: 'reality_3d',
  })
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.pendingPrintFx,
    value: true,
    source: 'world_2d',
    target: 'reality_3d',
  })

  let ok = false
  try {
    ok = await store.switchTo('reality_3d', 'mini-printer', activate, snapshot)
  } finally {
    if (!ok) {
      store.dispatch({
        type: 'FLAG_CHANGED',
        key: WORLD_FLAGS.pendingPrintFx,
        value: false,
        source: 'world_2d',
      })
    }
  }
  if (!ok) return false

  const nextCount = before.printCount + 1
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.printCount,
    value: nextCount,
    source: 'reality_3d',
  })
  store.dispatch({
    type: 'PROGRESS_CHANGED',
    progress: {
      level: 'tabletop-living-room',
      step: 'printed-return-3d',
      goals: ['跨维闭环已达成，可随时自拍重返 2D 或按 T 切 EP6 等身客厅漫游'],
    },
  })
  return true
}

export function consumePendingPrintFx(store: MainStore): {
  readonly shouldPlay: boolean
  readonly pace: 'first' | 'fast'
  readonly duration: number
  readonly count: number
} {
  const snap = readIntegrationSnapshot(store.read.getState())
  if (!snap.pendingPrintFx) {
    return {
      shouldPlay: false,
      pace: snap.printCount <= 1 ? 'first' : 'fast',
      duration: snap.nextPrintDuration,
      count: snap.printCount,
    }
  }
  const pace: 'first' | 'fast' = snap.printCount === 0 ? 'first' : 'fast'
  const duration = pace === 'first' ? PRINT_DURATION_FIRST : PRINT_DURATION_FAST
  const count = snap.printCount + 1
  store.dispatch({
    type: 'FLAG_CHANGED',
    key: WORLD_FLAGS.pendingPrintFx,
    value: false,
    source: 'reality_3d',
  })
  store.dispatch({
    type: 'isekai:print-started',
    pace,
    duration,
    count,
  })
  return { shouldPlay: true, pace, duration, count }
}
