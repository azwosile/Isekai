export type OpeningPhase =
  | 'title'
  | 'wakeup'
  | 'roam'
  | 'approach'
  | 'cutscene'
  | 'seam'
  | 'travel'
  | 'level1'
  | 'print-return'
  | 'complete'

export type WakeupBeat = 'eyes-open' | 'fade-out' | 'black-hold' | 'fade-in'

export type RoomZone = 'bedroom' | 'doorway' | 'living'

export interface Vec2XZ {
  readonly x: number
  readonly z: number
}

export interface PlayerPoseXZ {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly yaw: number
}

export interface ObjectiveSnapshot {
  readonly zone: RoomZone
  readonly zoneLabel: string
  readonly title: string
  readonly detail: string
  readonly distanceMeters: number
  readonly canTriggerSelfie: boolean
  readonly flavourHint: string | null
}

export interface OpeningMachineState {
  readonly phase: OpeningPhase
  readonly phaseTime: number
  readonly wakeupTime: number
  readonly approachTime: number
  readonly cutsceneTime: number
  readonly printTime: number
  readonly skippedWakeup: boolean
  readonly completedOnce: boolean
}

/**
 * Clean wake-up -> black-screen transition timeline (no sit-up/bed-exit clipping animation):
 * - 0.00 -> 1.35 s (`eyes-open`): gentle breathing & eyelids fluttering open on bed
 * - 1.35 -> 1.85 s (`fade-out`): smooth 0.50 s fade to pure black
 * - 1.85 -> 2.35 s (`black-hold`): 0.50 s pure black hold; swap cleanly to standing Rest on rug
 * - 2.35 -> 2.95 s (`fade-in`): smooth 0.60 s fade from black into standing bedroom view -> `roam`
 */
export const WAKEUP_EYES_END = 1.35
export const WAKEUP_FADE_OUT_END = 1.85
export const WAKEUP_BLACK_HOLD_END = 2.35
export const WAKEUP_DURATION = 2.95
export const WAKEUP_SWAP_TIME = 1.98

export const APPROACH_DURATION = 0.65
export const PASSAGE_ARRIVAL_TIME = 14.8
export const PRINT_COMPLETE_TIME = 8.24

/** Verified walkable bedroom carpet spawn point directly beside the right edge of the double bed. */
export const BEDROOM_RUG_SPAWN: PlayerPoseXZ = {
  x: -0.5,
  y: 0.039,
  z: 0.2,
  yaw: 0.55,
}

/** Verified walkable beacon directly facing the living room west workMat & Polaroid camera. */
export const SELFIE_TRIGGER_SPOT = {
  x: -2.55,
  z: 7.55,
  triggerRadius: 1.38,
} as const

/** Exact Passage-EP6 world staging anchor (`frame` at (-2.18, 0, 7.55), rotation.y = PI/2). */
export const PASSAGE_STAGE_ANCHOR: PlayerPoseXZ = {
  x: -2.18,
  y: 0.022,
  z: 7.55,
  yaw: Math.PI / 2,
}

/** Living room west workMat Polaroid world center for camera framing & off-screen indicator. */
export const SELFIE_CAMERA_WORLD = {
  x: -1.87,
  y: 0.96,
  z: 7.55,
} as const

/** Bedroom desk 02:17 clock / Polaroid landmark for optional non-blocking flavour hint. */
export const BEDROOM_DESK_LANDMARK: Vec2XZ = {
  x: 2.35,
  z: -0.55,
}

/**
 * Verified walkable apartment route from the bedroom rug beside the double bed,
 * through the open bedroom-living doorway (2.335, 4.043), around the north aisle
 * of the giant oak photo table, to the glowing west workMat selfie trigger spot.
 */
export const GUIDE_WAYPOINTS: readonly Vec2XZ[] = [
  { x: -0.5, z: 0.2 },
  { x: 0.35, z: 1.45 },
  { x: 1.45, z: 2.4 },
  { x: 2.335, z: 3.25 },
  { x: 2.335, z: 4.043 },
  { x: 2.335, z: 5.45 },
  { x: 0.4, z: 5.72 },
  { x: -1.45, z: 5.72 },
  { x: -2.65, z: 6.2 },
  { x: -2.62, z: 6.95 },
  { x: -2.55, z: 7.55 },
]

export const OPENING_PHASES: readonly OpeningPhase[] = [
  'title',
  'wakeup',
  'roam',
  'approach',
  'cutscene',
  'seam',
  'travel',
  'level1',
  'print-return',
  'complete',
]

export function isOpeningPhase(value: string): value is OpeningPhase {
  return (OPENING_PHASES as readonly string[]).includes(value)
}

export function createInitialOpeningState(): OpeningMachineState {
  return {
    phase: 'title',
    phaseTime: 0,
    wakeupTime: 0,
    approachTime: 0,
    cutsceneTime: 0,
    printTime: 0,
    skippedWakeup: false,
    completedOnce: false,
  }
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export function getWakeupBeat(wakeupTime: number): WakeupBeat {
  if (wakeupTime < WAKEUP_EYES_END) return 'eyes-open'
  if (wakeupTime < WAKEUP_FADE_OUT_END) return 'fade-out'
  if (wakeupTime < WAKEUP_BLACK_HOLD_END) return 'black-hold'
  return 'fade-in'
}

/** Returns smooth [0..1] opacity for the black-screen cut curtain during `wakeup`. */
export function getWakeupBlackoutAlpha(phase: OpeningPhase, wakeupTime: number): number {
  if (phase !== 'wakeup') return 0
  if (wakeupTime <= WAKEUP_EYES_END) return 0
  if (wakeupTime < WAKEUP_FADE_OUT_END) {
    return smoothstep(WAKEUP_EYES_END, WAKEUP_FADE_OUT_END, wakeupTime)
  }
  if (wakeupTime <= WAKEUP_BLACK_HOLD_END) return 1
  if (wakeupTime < WAKEUP_DURATION) {
    return 1 - smoothstep(WAKEUP_BLACK_HOLD_END, WAKEUP_DURATION, wakeupTime)
  }
  return 0
}

/** True once the black screen is fully opaque and Sylvia has swapped cleanly to standing `Rest` on the rug. */
export function isWakeupStanding(wakeupTime: number): boolean {
  return wakeupTime >= WAKEUP_SWAP_TIME
}

export function getWakeupCaption(wakeupTime: number): string {
  if (wakeupTime < 0.35) {
    return '02:17 · 午夜公寓'
  }
  if (wakeupTime < WAKEUP_FADE_OUT_END) {
    return '「凌晨 02:17……客厅相片桌那边，好像亮起了光。」'
  }
  if (wakeupTime < WAKEUP_BLACK_HOLD_END) {
    return ''
  }
  if (wakeupTime < WAKEUP_DURATION) {
    return '「去客厅西侧工作垫看看吧。」'
  }
  return ''
}

export function classifyRoomZone(x: number, z: number): RoomZone {
  if (z >= 3.35 && z <= 4.65 && x >= 1.2 && x <= 3.3) return 'doorway'
  return z < 4.03 ? 'bedroom' : 'living'
}

export function distanceToSelfieSpot(x: number, z: number): number {
  return Math.hypot(x - SELFIE_TRIGGER_SPOT.x, z - SELFIE_TRIGGER_SPOT.z)
}

export function canInteractWithSelfie(phase: OpeningPhase, x: number, z: number): boolean {
  if (phase !== 'roam') return false
  return distanceToSelfieSpot(x, z) <= SELFIE_TRIGGER_SPOT.triggerRadius
}

export function getObjectiveState(
  phase: OpeningPhase,
  x: number,
  z: number,
): ObjectiveSnapshot {
  const zone = classifyRoomZone(x, z)
  const zoneLabel = zone === 'bedroom' ? '卧室' : zone === 'doorway' ? '卧客门洞' : '白潮客厅'
  const dist = distanceToSelfieSpot(x, z)
  const canTriggerSelfie = canInteractWithSelfie(phase, x, z)

  let flavourHint: string | null = null
  if (phase === 'roam') {
    if (Math.hypot(x - BEDROOM_DESK_LANDMARK.x, z - BEDROOM_DESK_LANDMARK.z) < 1.15) {
      flavourHint = '书桌电子钟停在 02:17，旁边放着另一台备用拍立得。'
    } else if (zone === 'doorway') {
      flavourHint = '穿过门洞，客厅巨型相片桌西侧亮起了暖青色光圈。'
    }
  }

  if (canTriggerSelfie) {
    return {
      zone,
      zoneLabel,
      title: '已抵达西侧工作垫',
      detail: '按 E 举起发光的拍立得自拍，进入《四季回廊》',
      distanceMeters: dist,
      canTriggerSelfie: true,
      flavourHint,
    }
  }

  if (zone === 'bedroom') {
    return {
      zone,
      zoneLabel,
      title: '离开卧室，前往客厅相片桌西侧工作垫',
      detail: '顺着地面微光穿过南侧门洞，前往客厅相片桌',
      distanceMeters: dist,
      canTriggerSelfie: false,
      flavourHint,
    }
  }

  if (zone === 'doorway') {
    return {
      zone,
      zoneLabel,
      title: '前往客厅相片桌西侧工作垫',
      detail: '沿相片桌北侧过道绕至西侧，走近发光的拍立得',
      distanceMeters: dist,
      canTriggerSelfie: false,
      flavourHint,
    }
  }

  return {
    zone,
    zoneLabel,
    title: '走近发光的拍立得，准备自拍',
    detail: '前往相片桌西侧切割垫前的金色光环处',
    distanceMeters: dist,
    canTriggerSelfie: false,
    flavourHint,
  }
}

/**
 * Computes normalized progress [0, 1] along `GUIDE_WAYPOINTS` for fading out
 * breadcrumb markers the player has already passed.
 */
export function computeRouteProgress(x: number, z: number): number {
  let totalLen = 0
  const segLens: number[] = []
  for (let i = 0; i < GUIDE_WAYPOINTS.length - 1; i++) {
    const a = GUIDE_WAYPOINTS[i]!
    const b = GUIDE_WAYPOINTS[i + 1]!
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    segLens.push(len)
    totalLen += len
  }
  if (totalLen <= 1e-6) return 0

  let bestDistSq = Infinity
  let bestAlong = 0
  let accum = 0
  for (let i = 0; i < segLens.length; i++) {
    const a = GUIDE_WAYPOINTS[i]!
    const b = GUIDE_WAYPOINTS[i + 1]!
    const dx = b.x - a.x
    const dz = b.z - a.z
    const lenSq = dx * dx + dz * dz
    const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lenSq)) : 0
    const px = a.x + dx * t
    const pz = a.z + dz * t
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz)
    if (dSq < bestDistSq) {
      bestDistSq = dSq
      bestAlong = accum + segLens[i]! * t
    }
    accum += segLens[i]!
  }
  return Math.max(0, Math.min(1, bestAlong / totalLen))
}

export function startFromTitle(state: OpeningMachineState): OpeningMachineState {
  if (state.phase !== 'title') return state
  return {
    ...state,
    phase: 'wakeup',
    phaseTime: 0,
    wakeupTime: 0,
    skippedWakeup: false,
  }
}

export function advanceWakeup(state: OpeningMachineState, dt: number): OpeningMachineState {
  if (state.phase !== 'wakeup') return state
  const nextTime = state.wakeupTime + Math.max(0, dt)
  if (nextTime >= WAKEUP_DURATION) {
    return {
      ...state,
      phase: 'roam',
      phaseTime: 0,
      wakeupTime: WAKEUP_DURATION,
    }
  }
  return {
    ...state,
    phaseTime: nextTime,
    wakeupTime: nextTime,
  }
}

export function skipWakeup(state: OpeningMachineState): OpeningMachineState {
  if (state.phase !== 'wakeup') return state
  return {
    ...state,
    phase: 'roam',
    phaseTime: 0,
    wakeupTime: WAKEUP_DURATION,
    skippedWakeup: true,
  }
}

export function beginSelfieApproach(
  state: OpeningMachineState,
  x: number,
  z: number,
  force = false,
): OpeningMachineState {
  if (state.phase !== 'roam') return state
  if (!force && !canInteractWithSelfie(state.phase, x, z)) return state
  return {
    ...state,
    phase: 'approach',
    phaseTime: 0,
    approachTime: 0,
  }
}

export function advanceApproach(state: OpeningMachineState, dt: number): OpeningMachineState {
  if (state.phase !== 'approach') return state
  const next = state.approachTime + Math.max(0, dt)
  if (next >= APPROACH_DURATION) {
    return {
      ...state,
      phase: 'cutscene',
      phaseTime: 0,
      approachTime: APPROACH_DURATION,
      cutsceneTime: 0,
    }
  }
  return {
    ...state,
    phaseTime: next,
    approachTime: next,
  }
}

export function advanceCutscene(state: OpeningMachineState, dt: number): OpeningMachineState {
  if (state.phase !== 'cutscene') return state
  const next = state.cutsceneTime + Math.max(0, dt)
  if (next >= PASSAGE_ARRIVAL_TIME) {
    return {
      ...state,
      phase: 'seam',
      phaseTime: 0,
      cutsceneTime: PASSAGE_ARRIVAL_TIME,
    }
  }
  return {
    ...state,
    phaseTime: next,
    cutsceneTime: next,
  }
}

export function skipCutsceneToSeam(state: OpeningMachineState): OpeningMachineState {
  if (state.phase !== 'cutscene') return state
  return {
    ...state,
    phase: 'seam',
    phaseTime: 0,
    cutsceneTime: PASSAGE_ARRIVAL_TIME,
  }
}

export function beginSeamTravel(state: OpeningMachineState): OpeningMachineState {
  if (state.phase !== 'seam') return state
  return {
    ...state,
    phase: 'travel',
    phaseTime: 0,
  }
}

export function enterLevel1(state: OpeningMachineState): OpeningMachineState {
  if (state.phase !== 'travel' && state.phase !== 'seam' && state.phase !== 'complete') {
    return state
  }
  return {
    ...state,
    phase: 'level1',
    phaseTime: 0,
  }
}

export function beginPrintReturn(state: OpeningMachineState): OpeningMachineState {
  if (state.phase !== 'level1') return state
  return {
    ...state,
    phase: 'print-return',
    phaseTime: 0,
    printTime: 0,
  }
}

export function advancePrintReturn(state: OpeningMachineState, dt: number): OpeningMachineState {
  if (state.phase !== 'print-return') return state
  const next = state.printTime + Math.max(0, dt)
  if (next >= PRINT_COMPLETE_TIME) {
    return {
      ...state,
      phase: 'complete',
      phaseTime: 0,
      printTime: next,
      completedOnce: true,
    }
  }
  return {
    ...state,
    phaseTime: next,
    printTime: next,
  }
}

export function jumpToPhase(
  state: OpeningMachineState,
  target: OpeningPhase,
  subTime = 0,
): OpeningMachineState {
  const safeSub = Number.isFinite(subTime) ? Math.max(0, subTime) : 0
  switch (target) {
    case 'title':
      return createInitialOpeningState()
    case 'wakeup': {
      const clamped = Math.min(safeSub, WAKEUP_DURATION - 0.001)
      return {
        ...state,
        phase: 'wakeup',
        phaseTime: clamped,
        wakeupTime: clamped,
        skippedWakeup: false,
      }
    }
    case 'roam':
      return {
        ...state,
        phase: 'roam',
        phaseTime: safeSub,
        wakeupTime: WAKEUP_DURATION,
      }
    case 'approach': {
      const clamped = Math.min(safeSub, APPROACH_DURATION - 0.001)
      return {
        ...state,
        phase: 'approach',
        phaseTime: clamped,
        wakeupTime: WAKEUP_DURATION,
        approachTime: clamped,
      }
    }
    case 'cutscene': {
      const clamped = Math.min(safeSub, PASSAGE_ARRIVAL_TIME - 0.001)
      return {
        ...state,
        phase: 'cutscene',
        phaseTime: clamped,
        wakeupTime: WAKEUP_DURATION,
        approachTime: APPROACH_DURATION,
        cutsceneTime: clamped,
      }
    }
    case 'seam':
      return {
        ...state,
        phase: 'seam',
        phaseTime: safeSub,
        wakeupTime: WAKEUP_DURATION,
        approachTime: APPROACH_DURATION,
        cutsceneTime: PASSAGE_ARRIVAL_TIME,
      }
    case 'travel':
      return {
        ...state,
        phase: 'travel',
        phaseTime: safeSub,
        wakeupTime: WAKEUP_DURATION,
        approachTime: APPROACH_DURATION,
        cutsceneTime: PASSAGE_ARRIVAL_TIME,
      }
    case 'level1':
      return {
        ...state,
        phase: 'level1',
        phaseTime: safeSub,
        wakeupTime: WAKEUP_DURATION,
        approachTime: APPROACH_DURATION,
        cutsceneTime: PASSAGE_ARRIVAL_TIME,
      }
    case 'print-return':
      return {
        ...state,
        phase: 'print-return',
        phaseTime: safeSub,
        printTime: safeSub,
        wakeupTime: WAKEUP_DURATION,
      }
    case 'complete':
      return {
        ...state,
        phase: 'complete',
        phaseTime: safeSub,
        printTime: Math.max(PRINT_COMPLETE_TIME, safeSub),
        wakeupTime: WAKEUP_DURATION,
        completedOnce: true,
      }
  }
}
