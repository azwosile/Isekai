import * as T from 'three'

const PI = Math.PI
const clamp = T.MathUtils.clamp

export function smooth(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

export function quintic(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export const SURFACE_Y = 0.827
export const FIGURINE_SCALE = 0.1223

/** Real live 2D Season Cloister level photo resting on the WhiteTide giant oak table. */
export const HERO_PHOTO = {
  x: 0.18,
  y: SURFACE_Y + 0.032,
  z: 7.46,
  w: 0.88,
  d: 0.54,
  borderW: 0.97,
  borderD: 0.7,
  frameCenterZ: 7.492,
  imageCenterZ: 7.45,
} as const

/** Selfie Polaroid landing anchor: strictly flush beside the left border of HERO_PHOTO (zero overlap). */
export const SELFIE_STICK_TARGET = {
  w: 0.26,
  h: 0.315,
  x: HERO_PHOTO.x - HERO_PHOTO.borderW * 0.5 - 0.008 - 0.26 * 0.5, // -0.443 (right edge -0.313 vs hero left -0.305)
  y: HERO_PHOTO.y + 0.003,
  z: 7.485,
  yaw: 0.024,
} as const

/** Luminous dimensional seam sitting right in the 8 mm bridge between Selfie Polaroid and 2D Level Photo. */
export const SEAM_ANCHOR = {
  x: HERO_PHOTO.x - HERO_PHOTO.borderW * 0.5 - 0.004, // -0.309
  y: HERO_PHOTO.y + 0.0055,
  z: 7.485,
  length: 0.35,
} as const

/** Exact world point inside the live 2D Season Cloister photo where 2D Sylvia materializes (u≈0.115, v≈0.68). */
export const LEVEL_2D_SPAWN_WORLD = {
  x: HERO_PHOTO.x + (0.115 - 0.5) * HERO_PHOTO.w, // -0.1588 (pixel-aligned with 2D Sylvia's spawn platform)
  y: HERO_PHOTO.y + 0.0045,
  z: HERO_PHOTO.imageCenterZ + (0.68 - 0.5) * HERO_PHOTO.d, // 7.5472
} as const

/** Q-Sylvia standing spot on clean oak tabletop to the front-left of the level photo. */
export const SYLVIA_STAND = {
  x: -0.52,
  y: SURFACE_Y,
  z: 7.88,
  yaw: 0.48,
} as const

export const SELFIE_TIMELINE = {
  raiseStart: 0.18,
  raiseEnd: 1.18,
  focusStart: 1.28,
  shutterAt: 1.7,
  absorbStart: 1.72,
  absorbEnd: 2.52,
  ejectStart: 2.04,
  ejectEnd: 2.66,
  flightStart: 2.66,
  flightEnd: 4.12,
  seamStart: 4.16,
  crossStart: 4.52,
  arrive2DAt: 5.34,
  crossEnd: 5.78,
  diveStart: 5.88,
  fade2DStart: 7.05,
  diveEnd: 7.58,
} as const

export type SelfiePhaseId =
  | 'establish'
  | 'shutter-absorb'
  | 'eject-stick'
  | 'seam-cross'
  | 'dive-2d'
  | 'play-2d'

export interface PhaseMeta {
  readonly id: SelfiePhaseId
  readonly index: number
  readonly label: string
  readonly detail: string
  readonly start: number
  readonly end: number
}

export const PHASE_LIST: readonly PhaseMeta[] = [
  {
    id: 'establish',
    index: 0,
    label: '举机自拍',
    detail: '3D 小人举起微缩相机对准自己取景',
    start: 0,
    end: SELFIE_TIMELINE.shutterAt,
  },
  {
    id: 'shutter-absorb',
    index: 1,
    label: '快门吸入',
    detail: '快门闪光，3D 小人化作光粒摄入镜头并吐出相纸',
    start: SELFIE_TIMELINE.shutterAt,
    end: SELFIE_TIMELINE.flightStart,
  },
  {
    id: 'eject-stick',
    index: 2,
    label: '显影贴旁',
    detail: '自拍相纸显影并飞贴到 2D 关卡相片左侧边缘',
    start: SELFIE_TIMELINE.flightStart,
    end: SELFIE_TIMELINE.seamStart,
  },
  {
    id: 'seam-cross',
    index: 3,
    label: '跨缝入画',
    detail: '两张相片拼缝亮起，肖像光流跨缝进入 2D 关卡',
    start: SELFIE_TIMELINE.seamStart,
    end: SELFIE_TIMELINE.diveStart,
  },
  {
    id: 'dive-2d',
    index: 4,
    label: '进入 2D',
    detail: '镜头推进 2D 关卡相片，无缝接管实机 2D 场景',
    start: SELFIE_TIMELINE.diveStart,
    end: SELFIE_TIMELINE.diveEnd,
  },
] as const

export interface SelfieFrameState {
  readonly t: number
  readonly phase: PhaseMeta
  readonly in2DPlay: boolean
  /** 0..1 right-arm selfie hold blend. */
  readonly poseWeight: number
  /** 0..1 autofocus glow pulse before shutter. */
  readonly focusPulse: number
  /** 0..1 shutter press depression on mini-camera button. */
  readonly shutterPress: number
  /** 0..1 flash bloom intensity right at shutter. */
  readonly flashAlpha: number
  /** 0..1 screen subtle white exposure kiss right at shutter. */
  readonly screenFlash: number
  /** 0..1 light absorption dissolve of Q-Sylvia into the lens. */
  readonly absorbProgress: number
  /** 0..1 miniature camera opacity (fades gently after Polaroid clears slot). */
  readonly miniCamAlpha: number
  /** 0..1 Polaroid slide-out progress from mini camera's top slot. */
  readonly ejectProgress: number
  /** 0..1 parabolic flight from mini-camera slot to side-by-side level slot. */
  readonly flightProgress: number
  /** 0..1 chemical emulsion development of captured selfie portrait. */
  readonly developProgress: number
  /** 0..1 glowing dimensional seam intensity along the touching border. */
  readonly seamGlow: number
  /** 0..1 light stream crossing from Selfie Polaroid into 2D Level Photo. */
  readonly crossProgress: number
  /** 0..1 portrait drain wipe on Selfie Polaroid (real portrait -> real empty room bg). */
  readonly drainProgress: number
  /** Whether 2D Sylvia has materialized inside the live 2D Season Cloister. */
  readonly actorArrived2D: boolean
  /** 0..1 arrival burst ripple inside the 2D canvas right after arrival. */
  readonly arrivalBurst2D: number
  /** 0..1 camera push-in progress toward the 2D level photo. */
  readonly diveProgress: number
  /** 0..1 full-screen crisp 2D canvas crossfade opacity. */
  readonly overlay2DOpacity: number
}

export function evaluateSelfieFrame(rawTime: number): SelfieFrameState {
  const t = Math.max(0, rawTime)
  const TL = SELFIE_TIMELINE

  const poseRaise = smooth(TL.raiseStart, TL.raiseEnd, t)
  const poseWeight = poseRaise
  const focusWindow =
    smooth(TL.focusStart, TL.focusStart + 0.12, t) * (1 - smooth(TL.shutterAt - 0.02, TL.shutterAt + 0.02, t))
  const focusPulse = focusWindow * (0.55 + 0.45 * Math.sin((t - TL.focusStart) * 26))

  const shutterPress =
    smooth(TL.shutterAt - 0.06, TL.shutterAt, t) * (1 - smooth(TL.shutterAt + 0.04, TL.shutterAt + 0.18, t))

  const flashAlpha =
    t >= TL.shutterAt ? clamp(1 - (t - TL.shutterAt) / 0.22, 0, 1) * clamp(1 - (t - TL.shutterAt) / 0.22, 0, 1) : 0
  const screenFlash = t >= TL.shutterAt ? clamp(1 - (t - TL.shutterAt) / 0.13, 0, 1) * 0.2 : 0

  const absorbProgress = smooth(TL.absorbStart, TL.absorbEnd, t)
  const miniCamAlpha = 1 - smooth(TL.ejectEnd - 0.08, TL.ejectEnd + 0.18, t)
  const ejectProgress = smooth(TL.ejectStart, TL.ejectEnd, t)
  const flightProgress = smooth(TL.flightStart, TL.flightEnd, t)
  const developProgress = clamp(
    0.08 + smooth(TL.ejectStart + 0.18, TL.flightEnd - 0.16, t) * 0.92,
    0.08,
    1,
  )

  const seamGlow =
    smooth(TL.seamStart, TL.seamStart + 0.34, t) * (1 - smooth(TL.diveStart + 0.18, TL.diveStart + 0.72, t))
  const crossProgress = smooth(TL.crossStart, TL.crossEnd, t)
  const drainProgress = smooth(TL.crossStart + 0.08, TL.arrive2DAt + 0.12, t)
  const actorArrived2D = t >= TL.arrive2DAt
  const arrivalBurst2D = t >= TL.arrive2DAt ? clamp(1 - (t - TL.arrive2DAt) / 0.65, 0, 1) : 0

  const diveProgress = quintic(TL.diveStart, TL.diveEnd, t)
  const overlay2DOpacity = smooth(TL.fade2DStart, TL.diveEnd, t)
  const in2DPlay = t >= TL.diveEnd

  const phase: PhaseMeta = in2DPlay
    ? {
        id: 'play-2d',
        index: 4,
        label: '2D 实机试玩',
        detail: '已进入 2D 四季回廊 · A/D 移动 · 空格跳跃 · 1–4 换季 · R 重播',
        start: TL.diveEnd,
        end: TL.diveEnd,
      }
    : (PHASE_LIST.find((p) => t < p.end) ?? PHASE_LIST[PHASE_LIST.length - 1]!)

  return {
    t,
    phase,
    in2DPlay,
    poseWeight,
    focusPulse,
    shutterPress,
    flashAlpha,
    screenFlash,
    absorbProgress,
    miniCamAlpha,
    ejectProgress,
    flightProgress,
    developProgress,
    seamGlow,
    crossProgress,
    drainProgress,
    actorArrived2D,
    arrivalBurst2D,
    diveProgress,
    overlay2DOpacity,
  }
}

/**
 * Evaluates a continuous, zero-hard-cut cinema camera path across all 5 beats:
 *  1) Establish Q-Sylvia + giant oak table + live 2D level photo in one frame
 *  2) Glide into crisp 3/4 portrait close-up showing face + miniature camera aimed at face
 *  3) Subtle focus anticipation & recoil during shutter absorption and top-slot ejection
 *  4) Continuous arc tracking the Polaroid onto its left-adjacent slot beside the 2D level photo
 *  5) Smooth vertical dive onto the 2D level photo filling 100% of the viewport seamlessly
 */
export function evaluateCinemaCamera(
  t: number,
  fovDeg: number,
  aspect: number,
  polaroidPos: T.Vector3,
  outEye: T.Vector3,
  outLook: T.Vector3,
): void {
  const TL = SELFIE_TIMELINE

  // Anchor keyframes
  const k0Eye = new T.Vector3(-0.08, 1.13, 8.54)
  const k0Look = new T.Vector3(-0.18, 0.92, 7.64)

  // Intimate 3/4 close-up: Q-Sylvia fills ~56% of frame height, camera sits clearly to screen-left of her face
  const k1Eye = new T.Vector3(-0.23, 0.985, 8.24)
  const k1Look = new T.Vector3(-0.51, 0.945, 7.875)

  // Slightly tighter focus lock anticipation + absorption framing (keeps both Sylvia and mini-camera + top slot framed)
  const k2Eye = new T.Vector3(-0.21, 1.005, 8.23)
  const k2Look = new T.Vector3(-0.505, 0.955, 7.885)

  // Elevated tabletop two-shot: generously frames [Selfie Polaroid | Glowing Seam | Live 2D Level Photo]
  const k3Eye = new T.Vector3(-0.18, 1.46, 8.28)
  const k3Look = new T.Vector3(-0.11, 0.862, 7.48)

  // Angled seam shot during portrait-to-2D crossing (keeps full Selfie Polaroid + seam + 2D arrival inside frame)
  const k4Eye = new T.Vector3(-0.12, 1.39, 8.15)
  const k4Look = new T.Vector3(-0.07, 0.862, 7.475)

  // Exact overhead fit onto HERO_PHOTO so full-screen 2D Canvas crossfade matches geometry 1:1
  const halfTan = Math.tan((fovDeg * PI) / 360)
  const fitH = HERO_PHOTO.d / (2 * halfTan)
  const fitW = HERO_PHOTO.w / (2 * halfTan * Math.max(0.5, aspect))
  const fitDist = Math.max(fitH, fitW) * 0.96
  const k5Eye = new T.Vector3(HERO_PHOTO.x, HERO_PHOTO.y + fitDist, HERO_PHOTO.imageCenterZ + 0.004)
  const k5Look = new T.Vector3(HERO_PHOTO.x, HERO_PHOTO.y + 0.002, HERO_PHOTO.imageCenterZ)

  if (t < TL.focusStart) {
    const u = smooth(0, TL.focusStart, t)
    outEye.lerpVectors(k0Eye, k1Eye, u)
    outLook.lerpVectors(k0Look, k1Look, u)
    return
  }

  if (t < TL.flightStart) {
    const u = smooth(TL.focusStart, TL.flightStart, t)
    outEye.lerpVectors(k1Eye, k2Eye, u)
    outLook.lerpVectors(k1Look, k2Look, u)
    // Subtle 4 mm shutter recoil kick right at shutterAt
    if (t >= TL.shutterAt && t < TL.shutterAt + 0.24) {
      const k = Math.sin(((t - TL.shutterAt) / 0.24) * PI)
      outEye.z += k * 0.012
      outEye.y += k * 0.004
    }
    return
  }

  if (t < TL.seamStart) {
    const u = smooth(TL.flightStart, TL.seamStart, t)
    // Lift eye a touch faster early in flight so the arcing Polaroid never clips the top border
    const eyeU = Math.pow(u, 0.78)
    outEye.lerpVectors(k2Eye, k3Eye, eyeU)
    const midLook = new T.Vector3().lerpVectors(k2Look, k3Look, u)
    const followWeight = Math.sin(u * PI) * 0.28
    outLook.lerpVectors(midLook, polaroidPos, followWeight)
    return
  }

  if (t < TL.diveStart) {
    const u = smooth(TL.seamStart, TL.diveStart, t)
    outEye.lerpVectors(k3Eye, k4Eye, u)
    outLook.lerpVectors(k3Look, k4Look, u)
    return
  }

  const u = quintic(TL.diveStart, TL.diveEnd, t)
  outEye.lerpVectors(k4Eye, k5Eye, u)
  outLook.lerpVectors(k4Look, k5Look, u)
}
