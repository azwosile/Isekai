/**
 * Q-version Sylvia EP4 Detailed Rig (56 bones, 9 multi-frame motion clips, 101,597 tris, WebP textures)
 * specifications, clip catalog, spring-bone animation mask, and 9-action desktop locomotion state machine.
 */

export type QAnimState =
  | 'Idle'
  | 'Start'
  | 'Walk'
  | 'Run'
  | 'Stop'
  | 'TurnL'
  | 'TurnR'
  | 'Jump'
  | 'Interact'

export type QClipName =
  | 'Q_Idle_Enhanced'
  | 'Q_Start_Run'
  | 'Q_Walk_Enhanced'
  | 'Q_Run_Enhanced'
  | 'Q_Stop_Run'
  | 'Q_Turn_L'
  | 'Q_Turn_R'
  | 'Q_Jump_Enhanced'
  | 'Q_Interact_Enhanced'

export interface QClipSpec {
  readonly state: QAnimState
  readonly clipName: QClipName
  readonly label: string
  readonly duration: number
  readonly loop: boolean
  readonly timeScale: number
  readonly fadeSeconds: number
  /** Spring bone groups already driven by varying rotation curves inside this clip. */
  readonly clipDrivenSprings: readonly ('hairL' | 'hairR' | 'ribbonL' | 'ribbonR')[]
}

export const SYLVIA_Q_CLIPS: readonly QClipSpec[] = [
  {
    state: 'Idle',
    clipName: 'Q_Idle_Enhanced',
    label: '待机',
    duration: 3.0,
    loop: true,
    timeScale: 1.0,
    fadeSeconds: 0.18,
    clipDrivenSprings: ['hairL', 'hairR', 'ribbonL', 'ribbonR'],
  },
  {
    state: 'Start',
    clipName: 'Q_Start_Run',
    label: '起步',
    duration: 0.75,
    loop: false,
    timeScale: 1.35,
    fadeSeconds: 0.12,
    clipDrivenSprings: ['hairL', 'hairR', 'ribbonL', 'ribbonR'],
  },
  {
    state: 'Walk',
    clipName: 'Q_Walk_Enhanced',
    label: '走路',
    duration: 1.0,
    loop: true,
    timeScale: 1.12,
    fadeSeconds: 0.16,
    clipDrivenSprings: ['hairL', 'hairR', 'ribbonL', 'ribbonR'],
  },
  {
    state: 'Run',
    clipName: 'Q_Run_Enhanced',
    label: '跑步',
    duration: 0.667,
    loop: true,
    timeScale: 1.15,
    fadeSeconds: 0.14,
    clipDrivenSprings: ['hairL', 'hairR', 'ribbonL', 'ribbonR'],
  },
  {
    state: 'Stop',
    clipName: 'Q_Stop_Run',
    label: '急停',
    duration: 0.75,
    loop: false,
    timeScale: 1.3,
    fadeSeconds: 0.12,
    clipDrivenSprings: ['hairL', 'hairR', 'ribbonL', 'ribbonR'],
  },
  {
    state: 'TurnL',
    clipName: 'Q_Turn_L',
    label: '左转',
    duration: 1.0,
    loop: false,
    timeScale: 1.45,
    fadeSeconds: 0.12,
    clipDrivenSprings: [],
  },
  {
    state: 'TurnR',
    clipName: 'Q_Turn_R',
    label: '右转',
    duration: 1.0,
    loop: false,
    timeScale: 1.45,
    fadeSeconds: 0.12,
    clipDrivenSprings: [],
  },
  {
    state: 'Jump',
    clipName: 'Q_Jump_Enhanced',
    label: '跳跃',
    duration: 1.25,
    loop: false,
    timeScale: 1.65,
    fadeSeconds: 0.1,
    clipDrivenSprings: [],
  },
  {
    state: 'Interact',
    clipName: 'Q_Interact_Enhanced',
    label: '交互',
    duration: 1.5,
    loop: false,
    timeScale: 1.0,
    fadeSeconds: 0.12,
    clipDrivenSprings: ['hairL'],
  },
] as const

export const SYLVIA_Q_CLIP_BY_STATE: Readonly<Record<QAnimState, QClipSpec>> = Object.fromEntries(
  SYLVIA_Q_CLIPS.map((c) => [c.state, c]),
) as Record<QAnimState, QClipSpec>

export const SYLVIA_Q_SPECS = {
  filename: 'sylvia-q-ep4-web.glb',
  bytes: 4_239_784,
  maxBytes: 5_500_000,
  bones: 56,
  springBones: 18,
  twistBones: 8,
  ikControlBones: 8,
  meshNames: ['Sylvia Body', 'Sylvia Head', 'Sylvia Outfit'] as const,
  triangles: {
    body: 3_215,
    head: 51_018,
    outfit: 47_364,
    total: 101_597,
  },
  walkSpeed: 0.72,
  runSpeed: 1.18,
} as const

/**
 * Returns true if the given spring bone already has varying keyframe animation inside the active Q clip.
 * Used to attenuate runtime spring gain so we never double-drive or clip clip-authored Hair/Ribbon arcs,
 * while keeping Curl1..3 (ahoge) and Hair1..3_C fully lively.
 */
export function isQSpringBoneClipDriven(anim: QAnimState, boneName: string): boolean {
  const driven = SYLVIA_Q_CLIP_BY_STATE[anim].clipDrivenSprings
  if (driven.length === 0) return false
  if (boneName.startsWith('Hair') && boneName.endsWith('_L')) return driven.includes('hairL')
  if (boneName.startsWith('Hair') && boneName.endsWith('_R')) return driven.includes('hairR')
  if (boneName.startsWith('Ribbon') && boneName.endsWith('_L')) return driven.includes('ribbonL')
  if (boneName.startsWith('Ribbon') && boneName.endsWith('_R')) return driven.includes('ribbonR')
  return false
}

export interface QMotionMachineState {
  anim: QAnimState
  startTimer: number
  stopTimer: number
  turnTimer: number
  turnDir: -1 | 0 | 1
  peakSpeed: number
  wasMoving: boolean
}

export interface QMotionMachineInput {
  readonly dt: number
  readonly hasMoveInput: boolean
  readonly shiftHeld: boolean
  readonly horizSpeed: number
  readonly yawDelta: number
  readonly airborneJump: boolean
  readonly interactActive: boolean
}

export function createQMotionMachineState(): QMotionMachineState {
  return {
    anim: 'Idle',
    startTimer: 0,
    stopTimer: 0,
    turnTimer: 0,
    turnDir: 0,
    peakSpeed: 0,
    wasMoving: false,
  }
}

export function resetQMotionMachineState(m: QMotionMachineState): void {
  m.anim = 'Idle'
  m.startTimer = 0
  m.stopTimer = 0
  m.turnTimer = 0
  m.turnDir = 0
  m.peakSpeed = 0
  m.wasMoving = false
}

/**
 * Pure 9-action desktop locomotion state machine for Q-Sylvia:
 * - Idle <-> Start -> Walk (WASD) <-> Run (Shift+WASD) -> Stop -> Idle
 * - Large heading pivots from rest or sharp reversals -> TurnL / TurnR
 * - Jump (Space) and Interact (E) override locomotion immediately
 */
export function stepQSylviaMotionState(m: QMotionMachineState, input: QMotionMachineInput): QAnimState {
  const { hasMoveInput, shiftHeld, horizSpeed, yawDelta, airborneJump, interactActive } = input
  const dt = Math.max(0, input.dt)

  m.startTimer = Math.max(0, m.startTimer - dt)
  m.stopTimer = Math.max(0, m.stopTimer - dt)
  m.turnTimer = Math.max(0, m.turnTimer - dt)
  if (m.turnTimer <= 0) m.turnDir = 0

  if (airborneJump) {
    m.startTimer = 0
    m.stopTimer = 0
    m.turnTimer = 0
    m.turnDir = 0
    m.anim = 'Jump'
    return m.anim
  }

  if (interactActive) {
    m.startTimer = 0
    m.stopTimer = 0
    m.turnTimer = 0
    m.turnDir = 0
    m.wasMoving = false
    m.peakSpeed = 0
    m.anim = 'Interact'
    return m.anim
  }

  if (hasMoveInput) {
    m.stopTimer = 0
    const absYaw = Math.abs(yawDelta)

    // Large heading pivot from idle/stop or sharp reversal triggers TurnL / TurnR briefly
    if (absYaw >= 1.12 && (!m.wasMoving || horizSpeed < 0.36) && m.turnTimer <= 0) {
      m.turnDir = yawDelta >= 0 ? 1 : -1
      m.turnTimer = 0.34
      m.startTimer = 0
    } else if (!m.wasMoving && m.turnTimer <= 0 && (m.anim === 'Idle' || m.anim === 'Stop')) {
      // Crisp start burst when accelerating from rest
      m.startTimer = shiftHeld ? 0.32 : 0.22
    }

    m.wasMoving = true
    m.peakSpeed = Math.max(m.peakSpeed, horizSpeed)

    if (m.turnTimer > 0 && m.turnDir !== 0) {
      m.anim = m.turnDir > 0 ? 'TurnL' : 'TurnR'
      return m.anim
    }
    if (m.startTimer > 0 && horizSpeed < (shiftHeld ? 0.96 : 0.54)) {
      m.anim = 'Start'
      return m.anim
    }
    m.startTimer = 0
    m.anim = shiftHeld && horizSpeed > 0.42 ? 'Run' : 'Walk'
    return m.anim
  }

  // No directional input: trigger Stop brake if decelerating from brisk walk/run
  if (m.wasMoving) {
    if (m.peakSpeed >= 0.78 || m.anim === 'Run') {
      m.stopTimer = 0.36
    }
    m.wasMoving = false
    m.peakSpeed = 0
    m.startTimer = 0
  }

  if (m.stopTimer > 0) {
    m.anim = 'Stop'
    return m.anim
  }
  if (m.turnTimer > 0 && m.turnDir !== 0) {
    m.anim = m.turnDir > 0 ? 'TurnL' : 'TurnR'
    return m.anim
  }
  if (horizSpeed > 0.14) {
    m.anim = 'Walk'
    return m.anim
  }

  m.anim = 'Idle'
  return m.anim
}
