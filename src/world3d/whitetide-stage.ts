import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { DimensionAdapter, Frame, Viewport } from '../bridge/runtime.ts'
import type { DimensionState, PlayerSnapshot } from '../shared/state/types.ts'
import {
  consumePendingPrintFx,
  readIntegrationSnapshot,
  recordAcSnapped,
  recordAvatarMode,
  recordEp6Tier,
  recordRemotePicked,
  recordSelfieCompleted,
  type AvatarMode,
  type GpuQualityTier,
  type MainStore,
  type MainWorld,
} from '../bridge/integration.ts'
import type { SoundKit } from '../shared/audio/sound-kit.ts'
import { SEASON_META, type SeasonId } from '../world2d/season-course.ts'
import { ARCHIVE, TABLETOP_ANCHORS, TABLETOP_BOUNDS } from './tabletop-anchors.ts'
import { advanceStride, createDeskLegs } from '../levels/windclock/gait.ts'
import type { DeskScene } from '../levels/windclock/desk-scene.ts'
import {
  WallSelfieDirector,
  createAbsorbUniforms,
  makeAbsorbableSylviaNPRMaterial,
  type WallSelfieCallbacks,
} from '../levels/windclock/wall-selfie.ts'
import { BossAmbushDirector, type BossAmbushCallbacks } from '../levels/windclock/boss-ambush.ts'
import {
  BlueCloudPrintFX,
  createPrintUniforms,
  makeIdleSylviaNPRMaterial,
  makePrintableSylviaNPRMaterial,
  resolveQSylviaAoMask,
} from './print-fx.ts'
import type { SylviaFullTier } from './sylvia-full.ts'
import {
  SYLVIA_Q_CLIPS,
  SYLVIA_Q_CLIP_BY_STATE,
  SYLVIA_Q_SPECS,
  createQMotionMachineState,
  isQSpringBoneClipDriven,
  resetQMotionMachineState,
  stepQSylviaMotionState,
  type QAnimState,
} from './sylvia-q.ts'
import {
  EP6_EXPRESSION_PRESETS,
  EP6_RUN_SPEED,
  EP6_WALK_SPEED,
  createEp6RoamingActor,
  type Ep6RoamingActor,
} from './ep6-actor.ts'
import { roomPixelRatio } from '../shared/demo-resolution.ts'
import {
  PRESERVE_AO_NORMAL_BLEND,
  QUALITY_LABELS,
  QUALITY_MAX_DPR,
  QUALITY_PIXEL_BUDGETS,
  createAdaptiveScaleGovernor,
  createGpuAoPass,
  detectHardwareGpu,
  type AdaptiveScaleGovernor,
  type GpuAoPass,
  type GpuHardwareInfo,
} from './gpu-ao.ts'
import {
  BRASS,
  GUIDE,
  LIP,
  TEAL,
  lighting,
  type RoomPalettes,
} from '../../experiments/modern-room/roomLight.ts'
import { common as roomSunCommon } from '../../experiments/modern-room/roomSun.ts'
import { room } from '../../experiments/modern-room/apartment.ts'
import { livingRoom } from '../../experiments/modern-room/living-room.ts'
import { returnWall } from '../../experiments/modern-room/walk-decor.ts'
import { Builder, crown } from '../../experiments/modern-room/forms.ts'
import { ground as roomGround, slide as roomSlide } from '../../experiments/modern-room/walk-space.ts'
import { livingSolids, type Block } from '../../experiments/modern-room/living-solids.ts'

export type AnimName = QAnimState
export type InteractTarget = 'ac' | 'polaroid' | 'selfie' | null
export type SnapPhase =
  | 'idle'
  | 'viewfinder'
  | 'flash'
  | 'flying'
  | 'merged'
  | 'selfie-viewfinder'
  | 'selfie-flash'
  | 'selfie-eject'
  | 'selfie-seam'
  | 'selfie-dive'

export interface TabletopPrompt {
  readonly kind: Exclude<InteractTarget, null>
  readonly key: string
  readonly text: string
}

export interface GpuPerfSnapshot {
  readonly rendererRaw: string
  readonly rendererShort: string
  readonly vendorRaw: string
  readonly isSoftware: boolean
  readonly isIntegrated: boolean
  readonly igpuHint: string | null
  readonly quality: GpuQualityTier
  readonly qualityLabel: string
  readonly aoTaps: 0 | 8 | 16
  readonly msaaSamples: number
  readonly fps: number
  readonly frameMs: number
  readonly drawCalls: number
  readonly triangles: number
  readonly dpr: number
  readonly resolutionScale: number
  readonly adaptiveScaleEnabled: boolean
  readonly physicalSize: readonly [number, number]
  readonly shadowPasses: number
  readonly actorShadowPasses: number
}

export interface WhiteTideRuntimeInfo {
  readonly ready: boolean
  readonly loadMs: number
  readonly avatarMode: AvatarMode
  readonly paletteIdx: number
  readonly paletteName: string
  readonly glbLoaded: boolean
  readonly boneCount: number
  readonly springBoneCount: number
  readonly qClipCount: number
  readonly activeAnim: AnimName
  readonly activeClipName: string
  readonly position: readonly [number, number, number]
  readonly yaw: number
  readonly acAcquired: boolean
  readonly acSnapped: boolean
  readonly selfieCompleted: boolean
  readonly snapActive: boolean
  readonly selfieActive: boolean
  readonly printFxActive: boolean
  readonly printProgress: number
  readonly printPhaseLabel: string
  readonly nearbyTarget: InteractTarget
  readonly ep6Loaded: boolean
  readonly ep6Tier: SylviaFullTier
  readonly ep6Loading: boolean
  readonly ep6Waving: boolean
  readonly ep6ExpressionId: string
  readonly ep6ExpressionLabel: string
  readonly ep6Pos: readonly [number, number, number]
  readonly ep6DisposeCount: number
  readonly gpu: GpuPerfSnapshot
}

export interface WhiteTideStageOptions {
  readonly chapter?: DeskScene
  readonly resolveAsset?: (url: string) => string
  readonly store: MainStore
  readonly sfx: SoundKit
  readonly source2DCanvas: HTMLCanvasElement
  readonly onRefresh2DPhoto: (dt: number, showAnchor: boolean) => boolean
  readonly onRequestEnter2D: (snapshot: PlayerSnapshot) => void
  readonly onPromptChange: (prompt: TabletopPrompt | null) => void
  readonly onSnapPhase: (phase: SnapPhase, progress: number) => void
  readonly onPrintStatusChange: (status: { active: boolean; progress: number; label: string }) => void
  readonly onPerfUpdate?: (perf: GpuPerfSnapshot, info: WhiteTideRuntimeInfo) => void
  readonly onWallSelfieBanner?: (text: string) => void
  readonly onBossShutter?: () => void
  readonly onBossAmbushComplete?: () => void
}

export interface WhiteTideStageAdapter extends DimensionAdapter<DimensionState<MainWorld>> {
  readonly ready: Promise<void>
  readonly getRuntimeInfo: () => WhiteTideRuntimeInfo
  readonly setAvatarMode: (mode: AvatarMode) => Promise<boolean>
  readonly toggleAvatarMode: () => Promise<boolean>
  readonly toggleEp6Wave: () => boolean
  readonly cycleEp6Expression: () => string | null
  readonly switchEp6Tier: (nextTier?: SylviaFullTier) => Promise<SylviaFullTier | null>
  readonly cycleQuality: () => GpuQualityTier
  readonly setQuality: (q: GpuQualityTier) => GpuQualityTier
  readonly setAdaptiveScale: (enabled: boolean) => boolean
  readonly cyclePalette: () => number
  readonly setOutline: (enabled: boolean) => boolean
  readonly toggleOutline: () => boolean
  readonly triggerInteraction: (target?: Exclude<InteractTarget, null>) => boolean
  readonly previewQAnim: (anim: AnimName | null) => boolean
  readonly isTransitionBusy: () => boolean
  readonly mark2DDirty: () => void
  readonly resetLocal: () => void
  readonly renderChapterEcho?: (dt: number) => void
  readonly skipChapterSelfie?: () => boolean
}

const PI = Math.PI
const { sin, cos, abs, hypot, min, max, atan2 } = Math
const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp
const smooth = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
const approach = (v: number, t: number, n: number): number => v + clamp(t - v, -n, n)

const FIGURINE_SCALE = 0.1223
const SURFACE_Y = TABLETOP_BOUNDS.surfaceY // 0.827 m
const PALETTE_NAMES: readonly [string, string, string, string] = ['青瓷', '琥珀', '月蓝', '蔷薇']

const HERO_PHOTO_ANCHOR = { x: 0.18, y: SURFACE_Y + 0.032, z: 7.46, w: 0.88, d: 0.54 } as const
const HERO_FRAME_HALF_W = (HERO_PHOTO_ANCHOR.w + 0.09) * 0.5
const HERO_FRAME_HALF_D = (HERO_PHOTO_ANCHOR.d + 0.16) * 0.5
const HERO_FRAME_CENTER_Z = HERO_PHOTO_ANCHOR.z + 0.032
const HERO_FRAME_TOP_Y = HERO_PHOTO_ANCHOR.y + 0.0025

function getTabletopGroundY(px: number, pz: number): number {
  if (
    abs(px - HERO_PHOTO_ANCHOR.x) <= HERO_FRAME_HALF_W + 0.015 &&
    abs(pz - HERO_FRAME_CENTER_Z) <= HERO_FRAME_HALF_D + 0.015
  ) {
    return HERO_FRAME_TOP_Y
  }
  return SURFACE_Y
}
const SELFIE_PRINT_REST = {
  x: HERO_PHOTO_ANCHOR.x - (HERO_PHOTO_ANCHOR.w + 0.09) * 0.5 - 0.165,
  y: HERO_PHOTO_ANCHOR.y + 0.002,
  z: HERO_PHOTO_ANCHOR.z + 0.028,
} as const
const AC_REMOTE_ANCHOR = { ...ARCHIVE.remote, radius: 0.13 } as const
const WALL_AC_ANCHOR = { x: 0.22, y: 2.53, z: 4.24 } as const
const POLAROID_ANCHOR = TABLETOP_ANCHORS.polaroidCamera
const SELFIE_SPOT_ANCHOR = { x: 1.54, y: SURFACE_Y, z: 6.72, radius: 0.22 } as const
const SYLVIA_INITIAL = { x: 0.84, y: SURFACE_Y, z: 7.56, yaw: 0.65 } as const
const EP6_INITIAL = { x: 0.72, z: 5.55, yaw: 1.92, camYaw: 1.8, camPitch: 0.13, dist: 2.85 } as const

const PROP_COLLIDERS: readonly (readonly [number, number, number])[] = [
  [TABLETOP_ANCHORS.miniPrinter.base.x, TABLETOP_ANCHORS.miniPrinter.base.z, 0.23],
  [TABLETOP_ANCHORS.adjustableLamp.base.x, TABLETOP_ANCHORS.adjustableLamp.base.z, 0.17],
  [POLAROID_ANCHOR.x, POLAROID_ANCHOR.z, 0.18],
  [AC_REMOTE_ANCHOR.x, AC_REMOTE_ANCHOR.z, 0.11],
]

const SPRING_DEFS: readonly (readonly [string, number, number, number])[] = [
  ['Hair1_L', 26, 6.8, 0.55],
  ['Hair2_L', 22, 6.0, 0.85],
  ['Hair3_L', 18, 5.4, 1.15],
  ['Hair1_C', 26, 6.8, 0.5],
  ['Hair2_C', 22, 6.0, 0.8],
  ['Hair3_C', 18, 5.4, 1.1],
  ['Hair1_R', 26, 6.8, 0.55],
  ['Hair2_R', 22, 6.0, 0.85],
  ['Hair3_R', 18, 5.4, 1.15],
  ['Curl1', 32, 5.8, 0.7],
  ['Curl2', 26, 5.2, 1.05],
  ['Curl3', 21, 4.8, 1.35],
  ['Ribbon1_L', 24, 6.4, 0.65],
  ['Ribbon2_L', 20, 5.8, 0.95],
  ['Ribbon3_L', 17, 5.2, 1.2],
  ['Ribbon1_R', 24, 6.4, 0.65],
  ['Ribbon2_R', 20, 5.8, 0.95],
  ['Ribbon3_R', 17, 5.2, 1.2],
]

const CAMERA_SOLIDS: readonly Block[] = [
  [-4, -3.31, -3, 4.02, 3.2],
  [-3.42, 3.5, -3, -2.48, 3.2],
  [3.31, 3.57, -2.7, -0.769, 3.1],
  [3.31, 3.57, 0.535, 4.05, 3.1],
  [3.3, 3.6, -0.81, 0.59, 3.1, 2.186],
  [3.49, 6, 0.78, 4.1, 3.1],
  [3.5, 6, -3, -1.62, 3.1],
  [5.68, 6, -1.8, 1, 3.1],
  [-3.18, -0.925, -1.98, -0.82, 1.52],
  [-3.36, -1.86, 3.322, 4, 2.58],
  ...livingSolids,
]

function wrapAngle(a: number): number {
  let r = a
  while (r > PI) r -= PI * 2
  while (r < -PI) r += PI * 2
  return r
}

function clampCameraRay(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  pad: number,
): number {
  let best = maxDist
  for (let i = 0; i < CAMERA_SOLIDS.length; i++) {
    const b = CAMERA_SOLIDS[i]!
    const minX = b[0] - pad
    const maxX = b[1] + pad
    const minZ = b[2] - pad
    const maxZ = b[3] + pad
    const maxY = b[4] + pad
    const minY = (b[5] ?? -0.5) - pad
    let tMin = 0
    let tMax = best
    if (abs(dx) < 1e-6) {
      if (ox < minX || ox > maxX) continue
    } else {
      const inv = 1 / dx
      let t1 = (minX - ox) * inv
      let t2 = (maxX - ox) * inv
      if (t1 > t2) [t1, t2] = [t2, t1]
      if (t1 > tMin) tMin = t1
      if (t2 < tMax) tMax = t2
      if (tMin > tMax) continue
    }
    if (abs(dy) < 1e-6) {
      if (oy < minY || oy > maxY) continue
    } else {
      const inv = 1 / dy
      let t1 = (minY - oy) * inv
      let t2 = (maxY - oy) * inv
      if (t1 > t2) [t1, t2] = [t2, t1]
      if (t1 > tMin) tMin = t1
      if (t2 < tMax) tMax = t2
      if (tMin > tMax) continue
    }
    if (abs(dz) < 1e-6) {
      if (oz < minZ || oz > maxZ) continue
    } else {
      const inv = 1 / dz
      let t1 = (minZ - oz) * inv
      let t2 = (maxZ - oz) * inv
      if (t1 > t2) [t1, t2] = [t2, t1]
      if (t1 > tMin) tMin = t1
      if (t2 < tMax) tMax = t2
      if (tMin > tMax) continue
    }
    if (tMin > 0.02 && tMin < best) best = tMin
  }
  return best
}

function makeMiniBedroomShot(a: string, b: string, c: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100" viewBox="0 0 160 100">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${a}"/>` +
    `<stop offset="100%" stop-color="${b}"/></linearGradient></defs>` +
    `<rect width="160" height="100" fill="url(#g)"/>` +
    `<path d="M0 68 Q45 50 90 64 T160 58 L160 100 L0 100 Z" fill="${c}" opacity=".85"/>` +
    `<circle cx="118" cy="28" r="11" fill="#fff7dc" opacity=".82"/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const BEDROOM_MINI_SHOTS: readonly string[] = [
  makeMiniBedroomShot('#8fd1c8', '#efe6d0', '#386362'),
  makeMiniBedroomShot('#f5c67a', '#e89364', '#4e5d64'),
  makeMiniBedroomShot('#263d73', '#6b85be', '#1b2b52'),
  makeMiniBedroomShot('#5a4e88', '#c693b3', '#2e335c'),
]

function hexToDisplayRgb(hex: number, out = new T.Vector3()): T.Vector3 {
  return out.set(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255)
}

function makeSolidDisplayMat(hex: number, opacity = 1, transparent = false): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent,
    depthWrite: !transparent,
    side: transparent ? T.DoubleSide : T.FrontSide,
    ...(transparent ? PRESERVE_AO_NORMAL_BLEND : {}),
    uniforms: {
      uColor: { value: hexToDisplayRgb(hex) },
      opacity: { value: opacity },
    },
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform vec3 uColor; uniform float opacity; void main(){ gl_FragColor = vec4(uColor, opacity); }',
  })
}

function makeUnlitDisplayMat(
  map: T.Texture,
  opacity = 1,
  transparent = false,
  polaroidDevelop = false,
  tintHex = 0xffffff,
): T.ShaderMaterial {
  map.colorSpace = T.NoColorSpace
  return new T.ShaderMaterial({
    transparent,
    depthWrite: !transparent,
    side: T.DoubleSide,
    ...(transparent ? PRESERVE_AO_NORMAL_BLEND : {}),
    uniforms: {
      map: { value: map },
      uTint: { value: hexToDisplayRgb(tintHex) },
      opacity: { value: opacity },
      develop: { value: 1 },
    },
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: polaroidDevelop
      ? 'uniform sampler2D map; uniform vec3 uTint; uniform float opacity, develop; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); float inPhoto = step(0.078, vUv.x) * step(vUv.x, 0.922) * step(0.193, vUv.y) * step(vUv.y, 0.935); vec3 rgb = mix(t.rgb * uTint, vec3(0.11, 0.19, 0.24), clamp(1.0 - develop, 0.0, 1.0) * 0.80 * inPhoto); gl_FragColor = vec4(rgb, t.a * opacity); }'
      : 'uniform sampler2D map; uniform vec3 uTint; uniform float opacity; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * uTint, t.a * opacity); }',
  })
}

function makeCanvasTexture(
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D, w: number, h: number) => void,
): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!, w, h)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.NoColorSpace
  tex.minFilter = T.LinearFilter
  tex.magFilter = T.LinearFilter
  return tex
}

function disposeObjectTree(root: T.Object3D, seen = new Set<object>()): void {
  const disposeOnce = (res: unknown): void => {
    if (!res || typeof res !== 'object' || seen.has(res)) return
    seen.add(res)
    if ('dispose' in res && typeof (res as { dispose: unknown }).dispose === 'function') {
      ;(res as { dispose: () => void }).dispose()
    }
  }
  root.traverse((o) => {
    if (o instanceof T.SkinnedMesh && o.skeleton) {
      disposeOnce(o.skeleton)
    }
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
      if (o instanceof T.InstancedMesh) disposeOnce(o)
      disposeOnce(o.geometry)
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const mat of mats) {
        if (!mat) continue
        if (mat instanceof T.ShaderMaterial) {
          for (const u of Object.values(mat.uniforms)) {
            if (u && u.value instanceof T.Texture) disposeOnce(u.value)
          }
        } else {
          for (const val of Object.values(mat as unknown as Record<string, unknown>)) {
            if (val instanceof T.Texture) disposeOnce(val)
          }
        }
        disposeOnce(mat)
      }
    }
  })
}

function drawACPolaroidPrint(g: CanvasRenderingContext2D, w: number, h: number, develop: number): void {
  g.fillStyle = '#fcf7eb'
  g.fillRect(0, 0, w, h)
  const px = 22
  const py = 20
  const pw = w - 44
  const ph = h - 78
  const sky = g.createLinearGradient(px, py, px, py + ph)
  sky.addColorStop(0, '#325a94')
  sky.addColorStop(0.55, '#77a4d6')
  sky.addColorStop(1, '#d8ecfa')
  g.fillStyle = sky
  g.fillRect(px, py, pw, ph)
  g.fillStyle = '#f8f9fc'
  g.beginPath()
  g.roundRect(px + 28, py + 44, pw - 56, 74, 14)
  g.fill()
  g.strokeStyle = '#c8d7e6'
  g.lineWidth = 3
  g.stroke()
  g.fillStyle = '#25394f'
  g.fillRect(px + 42, py + 94, pw - 84, 12)
  g.fillStyle = '#6ce2ff'
  g.font = 'bold 18px Georgia,sans-serif'
  g.fillText('24°C', px + pw - 92, py + 76)
  const cols = ['#ffa6c5', '#ffd86b', '#f2a44c', '#9ee6ff']
  for (let i = 0; i < 4; i++) {
    g.strokeStyle = cols[i]!
    g.lineWidth = 5
    g.beginPath()
    const sx = px + 56 + i * 44
    g.moveTo(sx, py + 114)
    g.quadraticCurveTo(sx + 16, py + 148, sx - 10, py + 178)
    g.stroke()
  }
  if (develop < 1) {
    g.fillStyle = `rgba(28, 48, 62, ${(1 - develop) * 0.85})`
    g.fillRect(px, py, pw, ph)
  }
  g.fillStyle = '#334c5e'
  g.font = 'bold 21px "Microsoft YaHei",sans-serif'
  g.textAlign = 'center'
  g.fillText('四季空调 · 已拍入', w * 0.5, h - 22)
  g.textAlign = 'left'
}

function drawSelfiePolaroidCanvas(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  capturedCanvas: HTMLCanvasElement | null,
  emptyAfterExit: boolean,
  develop: number,
): void {
  g.fillStyle = '#fdf8ed'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#d9ccb4'
  g.lineWidth = 3
  g.strokeRect(1.5, 1.5, w - 3, h - 3)
  const px = 20
  const py = 20
  const pw = w - 40
  const ph = h - 78

  if (emptyAfterExit) {
    const bg = g.createLinearGradient(px, py, px, py + ph)
    bg.addColorStop(0, '#364d75')
    bg.addColorStop(0.55, '#596d8c')
    bg.addColorStop(1, '#9c7d62')
    g.fillStyle = bg
    g.fillRect(px, py, pw, ph)
    g.strokeStyle = 'rgba(255, 232, 162, 0.55)'
    g.lineWidth = 2.5
    g.setLineDash([7, 7])
    g.beginPath()
    g.moveTo(px + pw * 0.45, py + ph * 0.68)
    g.quadraticCurveTo(px + pw * 0.72, py + ph * 0.58, px + pw - 6, py + ph * 0.54)
    g.stroke()
    g.setLineDash([])
    g.fillStyle = 'rgba(255, 248, 224, 0.82)'
    g.font = '600 17px "Microsoft YaHei",sans-serif'
    g.textAlign = 'center'
    g.fillText('空相纸 · 已跨入画中', px + pw * 0.5, py + ph * 0.45)
  } else if (capturedCanvas) {
    const cw = capturedCanvas.width
    const ch = capturedCanvas.height
    const cropSize = min(cw, ch) * 0.86
    const sx = (cw - cropSize) * 0.5
    const sy = (ch - cropSize) * 0.48
    g.drawImage(capturedCanvas, sx, sy, cropSize, cropSize, px, py, pw, ph)
  } else {
    const bg = g.createLinearGradient(px, py, px, py + ph)
    bg.addColorStop(0, '#3d5886')
    bg.addColorStop(1, '#9b7b5f')
    g.fillStyle = bg
    g.fillRect(px, py, pw, ph)
  }

  if (develop < 1 && !emptyAfterExit) {
    g.fillStyle = `rgba(26, 44, 58, ${(1 - develop) * 0.75})`
    g.fillRect(px, py, pw, ph)
  }

  g.strokeStyle = 'rgba(28, 42, 56, 0.25)'
  g.lineWidth = 2
  g.strokeRect(px, py, pw, ph)
  g.fillStyle = '#2d4558'
  g.font = 'bold 21px "Songti SC","Microsoft YaHei",serif'
  g.textAlign = 'left'
  g.fillText('01', px + 4, h - 22)
  g.font = '600 18px "Microsoft YaHei",sans-serif'
  g.textAlign = 'right'
  g.fillStyle = emptyAfterExit ? '#786c5a' : '#1d6b80'
  g.fillText(emptyAfterExit ? '已入画片' : '自拍入画', w - px - 4, h - 23)
  g.textAlign = 'left'
}

function resolvePrintPhaseLabel(p: number): string {
  if (p < 0.22) return '相片拉远 · 蓝光点云升起'
  if (p < 0.45) return '逐层实化 · 鞋靴与脚踝'
  if (p < 0.68) return '逐层实化 · 百褶裙摆'
  if (p < 0.88) return '逐层实化 · 银发与面容'
  if (p < 0.995) return '呆毛收敛 · 星芒定型'
  return '成型完成 · 3D 自由移动'
}

export function mountWhiteTideStage(
  canvas: HTMLCanvasElement,
  options: WhiteTideStageOptions,
): WhiteTideStageAdapter {
  const {
    store,
    chapter,
    resolveAsset = (url: string) => url,
    sfx,
    source2DCanvas,
    onRefresh2DPhoto,
    onRequestEnter2D,
    onPromptChange,
    onSnapPhase,
    onPrintStatusChange,
    onPerfUpdate,
  } = options

  // Explicitly create opaque WebGL2 context with AA for L=0 direct output (and zero alpha-bleed!)
  const gl2 = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  })
  const renderer = new T.WebGLRenderer({
    canvas,
    ...(gl2 ? { context: gl2 } : {}),
    antialias: true,
    alpha: false,
    premultipliedAlpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
    stencil: false,
  })
  renderer.shadowMap.enabled = false
  renderer.toneMapping = T.NoToneMapping

  const gpuInfo: GpuHardwareInfo = detectHardwareGpu(renderer)
  const scene = new T.Scene()
  const cam = new T.PerspectiveCamera(42, 16 / 9, 0.02, 220)
  const aoPass: GpuAoPass = createGpuAoPass(renderer, cam, undefined, !!chapter)
  const adaptiveGov: AdaptiveScaleGovernor = createAdaptiveScaleGovernor(true, chapter ? 18 : undefined)
  const drawingBufSize = new T.Vector2(1, 1)

  let quality: GpuQualityTier = gpuInfo.recommendedQuality
  let light: ReturnType<typeof lighting> | null = null
  let apt: Awaited<ReturnType<typeof room>> | null = null
  let lounge: Awaited<ReturnType<typeof livingRoom>> | null = null
  let retWallMesh: T.Mesh | null = null
  const shadowSkipList: T.Object3D[] = []
  const sylviaQMaterials: {
    mesh: T.Mesh
    idleMat: T.ShaderMaterial
    printMat: T.ShaderMaterial
    absorbMat?: T.ShaderMaterial
  }[] = []
  let sylviaQMatMode: 'idle' | 'print' | 'absorb' = 'idle'
  const wallSelfieUniforms = createAbsorbUniforms()
  let wallSelfie: WallSelfieDirector | null = null
  let bossAmbush: BossAmbushDirector | null = null
  let bossAmbushActive = false
  let bossAmbushStarting = false
  const deskRaycaster = new T.Raycaster()
  const deskPointerNdc = new T.Vector2()
  const deskInteractPlane = new T.Plane(new T.Vector3(0, 1, 0), -0.8615)
  const deskRayHit = new T.Vector3()
  let erasingPointerId = -1

  const baseUrl = import.meta.env.BASE_URL ?? './'
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`

  // Q-Sylvia state
  let sylviaQ: T.Group | null = null
  let mixerQ: T.AnimationMixer | null = null
  const actionsQ = new Map<AnimName, T.AnimationAction>()
  let activeActionQ: T.AnimationAction | null = null
  let activeAnimQ: AnimName = 'Idle'
  let previewAnimQ: AnimName | null = null
  const qMotionState = createQMotionMachineState()
  let deskLegs: ReturnType<typeof createDeskLegs>
  let qStridePhase = 0
  let qGaitBlend = 0
  let qGaitBob = 0
  let qGaitPitch = 0
  let qGaitRoll = 0
  let boneCount = 0
  let qClipCount = 0
  let glbLoaded = false
  const sBones: T.Bone[] = []
  const sNames: string[] = []
  const sMixerQuat: T.Quaternion[] = []
  const sDirty: boolean[] = []
  const sStiff: number[] = []
  const sDamp: number[] = []
  const sGain: number[] = []
  const sPhase: number[] = []
  const sKind: ('hair' | 'curl' | 'ribbon')[] = []
  const sSide: number[] = []
  const angX: number[] = []
  const velX: number[] = []
  const angZ: number[] = []
  const velZ: number[] = []
  let prevYawQ: number = SYLVIA_INITIAL.yaw
  let headBone: T.Bone | null = null
  let selfieCameraHandBone: T.Bone | null = null
  let selfieCameraGroup: T.Group | null = null
  let selfieCameraFlashMesh: T.Mesh | null = null
  let selfieCameraViewfinderMesh: T.Mesh | null = null
  const prevHeadPos = new T.Vector3()
  const curHeadPos = new T.Vector3()
  const headVel = new T.Vector3()
  let hasHeadPrev = false
  const tmpEuler = new T.Euler(0, 0, 0, 'XYZ')
  const tmpQ = new T.Quaternion()

  // Blue-cloud print FX (Layer 1-5 from src/world3d/print-fx.ts)
  const printUniforms = createPrintUniforms()
  let printFx: BlueCloudPrintFX | null = null
  let printFxActive = false
  let printProgress = 1
  let printDuration = 2.2
  let printCountRef = 0
  let printPhaseLabel = '3D 桌面就绪'
  const printAnchor = new T.Vector3(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y + 0.0025, HERO_PHOTO_ANCHOR.z - 0.01)
  if (chapter) printAnchor.copy(ARCHIVE.pad)

  // Story props mounted inside real WhiteTide room
  let contactShadow: T.Mesh | null = null
  let live2DTexture: T.CanvasTexture | null = null
  let heroCaptionTex: T.CanvasTexture | null = null
  let heroBorderMat: T.ShaderMaterial | null = null
  let remoteGroup: T.Group | null = null
  let carriedRemoteCharm: T.Group | null = null
  let wallACVane: T.Mesh | null = null
  let wallACLedTex: T.CanvasTexture | null = null
  const acAirRibbons: T.Mesh[] = []
  let flyingPolaroid: T.Mesh | null = null
  let flyingPolaroidTex: T.CanvasTexture | null = null
  let selfieSpotMesh: T.Mesh | null = null
  let selfiePrintMesh: T.Mesh | null = null
  let selfiePrintTex: T.CanvasTexture | null = null
  let seamHighlightMesh: T.Mesh | null = null
  let beaconRing: T.Mesh | null = null
  let beaconBeam: T.Mesh | null = null
  let polaroidFlashLight: T.Mesh | null = null

  const capturedSelfieBuffer = document.createElement('canvas')
  capturedSelfieBuffer.width = 256
  capturedSelfieBuffer.height = 256

  // EP6 life-size roaming actor state (lazy-loaded on first T switch)
  let avatarMode: AvatarMode = 'tabletop-q'
  let ep6Actor: Ep6RoamingActor | null = null
  let ep6Tier: SylviaFullTier = 'low'
  let ep6Loading = false
  let ep6ExprIdx = 0
  let ep6DisposeCount = 0
  const ep6Pos = new T.Vector3(EP6_INITIAL.x, roomGround(EP6_INITIAL.x, EP6_INITIAL.z), EP6_INITIAL.z)
  let ep6Yaw: number = EP6_INITIAL.yaw
  let ep6PrevYaw: number = EP6_INITIAL.yaw
  let ep6CamYaw: number = EP6_INITIAL.camYaw
  let ep6CamPitch: number = EP6_INITIAL.camPitch
  let ep6CamDist: number = EP6_INITIAL.dist
  let ep6SmoothDist: number = EP6_INITIAL.dist
  let ep6TargetY = 0.94
  let ep6Drive = 0
  let ep6RunBlend = 0
  let ep6Heading: number = EP6_INITIAL.yaw
  let ep6MoveWeight = 0
  let ep6Moving = false
  let ep6LastDist = 0
  let ep6LastYawRate = 0

  // Tabletop Q gameplay state
  const pos = new T.Vector3(SYLVIA_INITIAL.x, SYLVIA_INITIAL.y, SYLVIA_INITIAL.z)
  const vel = new T.Vector3()
  let yaw: number = SYLVIA_INITIAL.yaw
  let onGround = true
  let interactTimer = 0
  let orbitYaw = 0.05
  let orbitPitch = 0.27
  let orbitDist = 1.64
  function resetTableOrbit() {
    orbitYaw = chapter ? 0 : 0.05
    orbitPitch = chapter ? 0.43 : 0.27
    orbitDist = chapter ? 1.13 : 1.64
    if (chapter) chapter.cameraLocked = chapter.cameraReset = false
  }
  if (chapter) {
    pos.copy(chapter.desk.pos)
    resetTableOrbit()
  }
  let paletteIdx = 2

  let acAcquired = Boolean(chapter?.progress.remote)
  let acSnapped = Boolean(chapter?.progress.remote)
  let selfieCompleted = false
  let currentSeason: SeasonId = 'autumn'
  let collectedLeaves = 0

  let snapActive = false
  let snapTimer = 0
  let snapFlashFired = false

  let selfieActive = false
  let selfieTimer = 0
  let selfieCapturePending = false
  let selfieFlashFired = false
  let selfieEmptyDrawn = false
  let selfieChapterEntry = false
  const selfieOrigin = new T.Vector3()
  const selfieTarget = new T.Vector3()
  const selfiePhotoOrigin = new T.Vector3()

  let diveState: '3d' | 'entering2d' = '3d'
  let diveProgress = 0

  // Runtime lifecycle & telemetry
  let stageReady = false
  let loadMs = 0
  let disposed = false
  let isActive = false
  let storeSnapDirty = true
  let clock = 0
  let live2DTimer = 0
  let viewportW = 1280
  let viewportH = 720
  let activePrompt: TabletopPrompt | null = null

  let perfFrames = 0
  let perfElapsed = 0
  let measuredFps = 60
  let measuredFrameMs = 16.6

  const keys = new Set<string>()
  let dragging = false
  let dragId = -1
  let dragX = 0
  let dragY = 0

  // Reusable scratch vectors (avoid per-frame allocations)
  const lookTarget = new T.Vector3()
  const baseTargetVec = new T.Vector3()
  const baseEyeVec = new T.Vector3()
  const scratchA = new T.Vector3()
  const scratchB = new T.Vector3()
  const ep6LookVec = new T.Vector3()
  const ep6DirVec = new T.Vector3()
  const heroPhotoCenter = new T.Vector3(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y, HERO_PHOTO_ANCHOR.z)
  const camForwardVec = new T.Vector3()
  const toPhotoVec = new T.Vector3()

  const ac = new AbortController()
  const { signal } = ac
  store.read.subscribe(() => {
    storeSnapDirty = true
  }, signal)

  function rebuildShadowSkipList(): void {
    shadowSkipList.length = 0
    if (lounge) shadowSkipList.push(lounge.prints)
    if (sylviaQ) shadowSkipList.push(sylviaQ)
    if (ep6Actor) shadowSkipList.push(ep6Actor.root)
    if (wallSelfie) shadowSkipList.push(wallSelfie.group)
    if (bossAmbush) shadowSkipList.push(bossAmbush.group)
  }

  function setSylviaQMaterialMode(mode: 'idle' | 'print' | 'absorb'): void {
    if (sylviaQMatMode === mode) return
    sylviaQMatMode = mode
    for (let i = 0; i < sylviaQMaterials.length; i++) {
      const entry = sylviaQMaterials[i]!
      entry.mesh.material =
        mode === 'print' ? entry.printMat : mode === 'absorb' && entry.absorbMat ? entry.absorbMat : entry.idleMat
    }
  }

  function setSylviaQPrintMaterial(printing: boolean): void {
    setSylviaQMaterialMode(printing ? 'print' : 'idle')
  }

  function raycastDeskInteract(clientX: number, clientY: number): boolean {
    const rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return false
    deskPointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    )
    deskRaycaster.setFromCamera(deskPointerNdc, cam)
    return deskRaycaster.ray.intersectPlane(deskInteractPlane, deskRayHit) !== null
  }

  function mark2DDirty(): void {
    if (live2DTexture) live2DTexture.needsUpdate = true
  }

  function applyRendererSizing(): void {
    const w = max(1, viewportW || canvas.clientWidth || window.innerWidth)
    const h = max(1, viewportH || canvas.clientHeight || window.innerHeight)
    const scale = adaptiveGov.scale
    const pixelBudget = QUALITY_PIXEL_BUDGETS[quality] * scale * scale
    const maxDpr = QUALITY_MAX_DPR[quality] * scale
    const dpr = chapter
      ? roomPixelRatio(w, h, window.devicePixelRatio || 1, quality, scale)
      : max(0.55, min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(pixelBudget / (w * h))))
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    aoPass.configure(quality)
    const aoActive = aoPass.rt !== null ? 1 : 0
    printUniforms.uAoEnabled.value = aoActive
    wallSelfieUniforms.uAoEnabled.value = aoActive
    if (ep6Actor) ep6Actor.avatar.uniforms.uAoEnabled.value = aoActive
    cam.aspect = w / h
    const baseFov = avatarMode === 'ep6-full' ? 44 : 42
    cam.fov = T.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(T.MathUtils.degToRad(baseFov) * 0.5) * min(1.35, max(1, 1.05 / cam.aspect))),
    )
    cam.near = avatarMode === 'ep6-full' ? 0.03 : 0.02
    cam.updateProjectionMatrix()
  }

  function restorePrePostBlendQ(): void {
    deskLegs?.restore()
    for (let i = 0; i < sBones.length; i++) {
      if (sDirty[i]) {
        sBones[i]!.quaternion.copy(sMixerQuat[i]!)
        sDirty[i] = false
      }
    }
  }

  function setAnimQ(name: AnimName, immediate = false, forceLoop = false): void {
    const next = actionsQ.get(name)
    if (!next) return
    const spec = SYLVIA_Q_CLIP_BY_STATE[name]
    const shouldLoop = forceLoop || spec.loop
    next.setLoop(shouldLoop ? T.LoopRepeat : T.LoopOnce, shouldLoop ? Infinity : 1)
    next.clampWhenFinished = !shouldLoop
    activeAnimQ = name
    if (activeActionQ === next && !immediate) return
    next.reset().setEffectiveTimeScale(forceLoop ? 1 : spec.timeScale).setEffectiveWeight(1).play()
    if (activeActionQ && activeActionQ !== next && !immediate) {
      const stepping = chapter && (name === 'Walk' || name === 'Run')
      activeActionQ.crossFadeTo(next, stepping ? 0.075 : spec.fadeSeconds, false)
    } else if (activeActionQ && activeActionQ !== next) {
      activeActionQ.stop()
    }
    activeActionQ = next
  }

  function previewQAnim(anim: AnimName | null): boolean {
    if (!stageReady || !sylviaQ) return false
    if (anim === null) {
      previewAnimQ = null
      resetQMotionMachineState(qMotionState)
    qGaitBlend = 0; qGaitBob = 0; qGaitPitch = 0; qGaitRoll = 0
      setAnimQ('Idle', false, false)
      return true
    }
    if (!actionsQ.has(anim)) return false
    previewAnimQ = anim
    qMotionState.anim = anim
    setAnimQ(anim, true, true)
    restorePrePostBlendQ()
    mixerQ?.update(0.016)
    return true
  }

  function impulseSpringWakeup(): void {
    for (let i = 0; i < velX.length; i++) {
      velX[i] = (velX[i] ?? 0) + (i % 2 === 0 ? 1.8 : -1.5)
      velZ[i] = (velZ[i] ?? 0) + (i % 3 === 0 ? 1.4 : -1.2)
    }
  }

  function stepSpringsQ(dt: number): void {
    if (!sylviaQ) return
    const invScale = 1 / max(0.05, sylviaQ.scale.y)
    let vy = 0
    let vx = 0
    if (headBone) {
      headBone.updateWorldMatrix(true, false)
      headBone.getWorldPosition(curHeadPos)
      if (hasHeadPrev && dt > 0.0005) {
        headVel.subVectors(curHeadPos, prevHeadPos).multiplyScalar(invScale / dt)
        vy = clamp(headVel.y, -3.5, 3.5)
        vx = clamp(headVel.x, -3.0, 3.0)
      }
      prevHeadPos.copy(curHeadPos)
      hasHeadPrev = true
    }
    const yawRateQ = dt > 0.0005 ? clamp(wrapAngle(yaw - prevYawQ) / dt, -12, 12) : 0
    prevYawQ = yaw

    const motionBoost =
      activeAnimQ === 'Run' || activeAnimQ === 'Start'
        ? 1.95
        : activeAnimQ === 'Walk' || activeAnimQ === 'Stop'
          ? 1.5
          : activeAnimQ === 'Jump'
            ? 2.15
            : activeAnimQ === 'TurnL' || activeAnimQ === 'TurnR'
              ? 1.6
              : activeAnimQ === 'Interact'
                ? 1.25
                : 0.78
    const windFreq =
      activeAnimQ === 'Run'
        ? 6.2
        : activeAnimQ === 'Walk' || activeAnimQ === 'Start' || activeAnimQ === 'Stop'
          ? 4.6
          : activeAnimQ === 'Jump'
            ? 3.8
            : 1.8

    for (let i = 0; i < sBones.length; i++) {
      const g = sGain[i]!
      const ph = sPhase[i]!
      const kind = sKind[i]!
      const clipDriven = isQSpringBoneClipDriven(activeAnimQ, sNames[i]!)
      let tx = 0
      let tz = 0

      if (clipDriven) {
        // Hair1-3_L/R & Ribbon1-3_L/R are already animated by Q_* keyframes: add ONLY attenuated
        // physical inertia (vertical bounce + turning whip) on top of mixer output so we never double-drive!
        const inertiaGain = g * 0.32
        tx = clamp(-vy * 0.032 + abs(yawRateQ) * 0.012, -0.14, 0.14) * inertiaGain
        tz = clamp(vx * 0.025 + yawRateQ * 0.028 * (sSide[i] || 1), -0.14, 0.14) * inertiaGain
      } else if (kind === 'curl') {
        tx = (-vy * 0.055 + sin(clock * windFreq * 1.2 + ph) * 0.042 * motionBoost) * g
        tz = (vx * 0.04 + yawRateQ * 0.022 + cos(clock * windFreq + ph) * 0.072 * motionBoost) * g
      } else if (kind === 'ribbon') {
        const outBias = sSide[i]! * 0.045
        tx = (abs(vy) * 0.04 + sin(clock * windFreq + ph) * 0.045 * motionBoost) * g
        tz = (outBias + yawRateQ * 0.032 * (sSide[i] || 1) + sin(clock * windFreq * 0.9 + ph) * 0.052 * motionBoost) * g
      } else {
        // Hair1-3_C (always constant in clips) or Hair1-3_L/R during Jump/Turn
        const trail = activeAnimQ === 'Run' ? 0.095 : activeAnimQ === 'Walk' ? 0.065 : activeAnimQ === 'Jump' ? 0.095 : 0.015
        tx = (max(0, -vy * 0.04) + trail + sin(clock * windFreq * 0.85 + ph) * 0.032 * motionBoost) * g
        tz = (vx * 0.035 + yawRateQ * 0.026 * (sSide[i] || 1) + sin(clock * windFreq + ph) * 0.055 * motionBoost) * g
      }

      const k = sStiff[i]!
      const d = sDamp[i]!
      velX[i]! += ((tx - angX[i]!) * k - velX[i]! * d) * dt
      velZ[i]! += ((tz - angZ[i]!) * k - velZ[i]! * d) * dt
      const maxLim = clipDriven ? 0.14 : 0.24
      angX[i] = clamp(angX[i]! + velX[i]! * dt, -maxLim, maxLim)
      angZ[i] = clamp(angZ[i]! + velZ[i]! * dt, -maxLim, maxLim)
      if (abs(angX[i]!) > 1e-4 || abs(angZ[i]!) > 1e-4) {
        // Snapshot mixer quaternion before applying post-blend offset so PropertyMixer constant tracks never drift!
        sMixerQuat[i]!.copy(sBones[i]!.quaternion)
        sDirty[i] = true
        tmpEuler.set(angX[i]!, 0, angZ[i]!, 'XYZ')
        tmpQ.setFromEuler(tmpEuler)
        sBones[i]!.quaternion.multiply(tmpQ)
      }
    }
  }

  function refreshHeroCaption(): void {
    if (!heroCaptionTex) return
    const c = heroCaptionTex.image as HTMLCanvasElement
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    const meta = SEASON_META[currentSeason]
    if (chapter) {
      g.fillStyle = '#253b50'
      g.font = 'bold 44px "SimSun",serif'
      g.fillText('回 声 钟 塔', 24, 61)
      g.font = 'bold 32px Georgia'
      g.fillText('02    /    17', 830, 60)
      heroCaptionTex.needsUpdate = true
      return
    }
    g.fillStyle = '#2d4454'
    g.font = 'bold 42px "Songti SC","SimSun",serif'
    g.fillText('四 季 回 廊', 16, 62)
    g.fillStyle = acSnapped ? '#1d768e' : '#7b6852'
    g.font = '600 30px "Microsoft YaHei",sans-serif'
    g.textAlign = 'right'
    const tag = acSnapped
      ? `空调已拍入 · ${meta.name} · 收集 ${collectedLeaves}/6`
      : '秋 · 金叶（待拍入空调解锁四季）'
    g.fillText(tag, c.width - 16, 60)
    g.textAlign = 'left'
    heroCaptionTex.needsUpdate = true
  }

  function refreshWallACLed(): void {
    if (!wallACLedTex) return
    const c = wallACLedTex.image as HTMLCanvasElement
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    g.fillStyle = acAcquired ? 'rgba(16, 36, 52, 0.92)' : 'rgba(22, 32, 44, 0.72)'
    g.beginPath()
    g.roundRect(4, 4, 248, 64, 12)
    g.fill()
    g.strokeStyle = acAcquired ? '#7be6ff' : '#586d7d'
    g.lineWidth = 3
    g.stroke()
    g.fillStyle = acAcquired ? '#88f4ff' : '#96aab8'
    g.font = 'bold 30px Georgia,sans-serif'
    const wind = chapter?.progress.wind
    const temp = wind === 'winter' ? '16°C' : wind === 'summer' ? '28°C' : wind === 'autumn' ? '21°C' : '24°C'
    g.fillText(acAcquired && wind !== 'off' ? temp : 'OFF', 18, 46)
    const dots = ['#ffa8c6', '#67d2f5', '#f6bf52', '#c8ecff']
    for (let i = 0; i < 4; i++) {
      g.fillStyle = acAcquired ? dots[i]! : '#465866'
      g.beginPath()
      g.arc(132 + i * 28, 36, 8, 0, PI * 2)
      g.fill()
    }
    wallACLedTex.needsUpdate = true
  }

  function buildSelfieCameraProp(): void {
    if (!selfieCameraHandBone) return

    const camera = new T.Group()
    camera.name = 'Sylvia_Q_MiniSelfieCamera'
    camera.position.set(0.012, 0.014, 0.038)
    camera.rotation.set(-0.18, 0.08, 0.10)

    const body = new T.Mesh(
      new RoundedBoxGeometry(0.27, 0.18, 0.105, 2, 0.025),
      makeSolidDisplayMat(0x263b4a, 1, false),
    )
    body.position.set(0, 0, 0)
    camera.add(body)

    const face = new T.Mesh(
      new RoundedBoxGeometry(0.205, 0.118, 0.012, 1, 0.012),
      makeSolidDisplayMat(0x526f7b, 1, false),
    )
    face.position.set(0, 0.005, 0.057)
    camera.add(face)

    const screenTex = makeCanvasTexture(96, 64, (g, w, h) => {
      g.fillStyle = '#102a36'
      g.fillRect(0, 0, w, h)
      g.strokeStyle = '#75e9ef'
      g.lineWidth = 4
      g.strokeRect(7, 7, w - 14, h - 14)
      g.strokeStyle = '#ffe39a'
      g.lineWidth = 2
      g.strokeRect(29, 18, 38, 27)
      g.fillStyle = '#c5fbf7'
      g.font = 'bold 11px Arial'
      g.fillText('LIVE', 8, 57)
    })
    const screen = new T.Mesh(
      new T.PlaneGeometry(0.13, 0.086),
      makeUnlitDisplayMat(screenTex, 0.92, true),
    )
    screen.position.set(0, 0.005, -0.057)
    screen.rotation.y = PI
    camera.add(screen)

    const lens = new T.Mesh(
      new T.CylinderGeometry(0.048, 0.056, 0.035, 20).rotateX(PI / 2),
      makeSolidDisplayMat(0x142936, 1, false),
    )
    lens.position.set(0, -0.005, 0.082)
    camera.add(lens)

    const lensGlass = new T.Mesh(
      new T.CylinderGeometry(0.032, 0.032, 0.006, 20).rotateX(PI / 2),
      makeSolidDisplayMat(0x8ef5ff, 0.9, true),
    )
    lensGlass.position.set(0, -0.005, 0.102)
    camera.add(lensGlass)

    selfieCameraViewfinderMesh = new T.Mesh(
      new T.RingGeometry(0.054, 0.064, 24),
      makeSolidDisplayMat(0x9ef6ff, 0, true),
    )
    selfieCameraViewfinderMesh.position.set(0, -0.005, 0.108)
    camera.add(selfieCameraViewfinderMesh)

    const shutter = new T.Mesh(
      new T.BoxGeometry(0.038, 0.016, 0.018),
      makeSolidDisplayMat(0xffd77a, 1, false),
    )
    shutter.position.set(-0.078, 0.095, 0.012)
    camera.add(shutter)

    const photoSlot = new T.Mesh(
      new RoundedBoxGeometry(0.14, 0.012, 0.014, 1, 0.004),
      makeSolidDisplayMat(0xdde9e6, 1, false),
    )
    photoSlot.position.set(0, 0.078, 0.058)
    camera.add(photoSlot)

    const grip = new T.Mesh(
      new RoundedBoxGeometry(0.045, 0.15, 0.07, 1, 0.014),
      makeSolidDisplayMat(0x182a36, 1, false),
    )
    grip.position.set(-0.105, -0.005, -0.004)
    grip.rotation.z = -0.14
    camera.add(grip)

    selfieCameraHandBone.add(camera)
    selfieCameraGroup = camera
    selfieCameraGroup.visible = false
  }

  function buildStoryProps(): void {
    if (!apt || !lounge || !light) return
    const paint = light.paintLiving
    buildSelfieCameraProp()

    // Contact shadow under Q-Sylvia
    const shadowTex = makeCanvasTexture(96, 96, (g) => {
      const rad = g.createRadialGradient(48, 48, 4, 48, 48, 46)
      rad.addColorStop(0, 'rgba(18, 20, 38, 0.65)')
      rad.addColorStop(0.5, 'rgba(18, 22, 40, 0.28)')
      rad.addColorStop(1, 'rgba(18, 22, 40, 0)')
      g.fillStyle = rad
      g.fillRect(0, 0, 96, 96)
    })
    contactShadow = new T.Mesh(
      new T.PlaneGeometry(0.16, 0.16).rotateX(-PI / 2),
      makeUnlitDisplayMat(shadowTex, 0.9, true),
    )
    contactShadow.position.set(pos.x, SURFACE_Y + 0.004, pos.z)
    apt.decor.add(contactShadow)

    // Hero live 2D photo frame on the giant oak table
    const { x, y, z, w, d } = HERO_PHOTO_ANCHOR
    const borderW = w + 0.09
    const borderD = d + 0.16
    const photoBase = new Builder()
    photoBase.add(new RoundedBoxGeometry(borderW, 0.026, borderD, 1, 0.005), LIP, x, y - 0.013, z + 0.032, 0.36)
    const photoBaseMesh = photoBase.build(paint)
    photoBaseMesh.renderOrder = -2
    lounge.root.add(photoBaseMesh)

    heroBorderMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: { uTime: { value: 0 }, uUnlocked: { value: 0 } },
      vertexShader:
        'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uUnlocked;
        varying vec2 vUv;
        void main(){
          vec2 d = abs(vUv - 0.5) * 2.0;
          float edge = max(d.x, d.y);
          float ring = smoothstep(0.84, 0.96, edge) * (1.0 - smoothstep(0.97, 1.0, edge));
          float ang = atan(vUv.y - 0.5, vUv.x - 0.5) + uTime * 1.4;
          vec3 c1 = vec3(0.98, 0.68, 0.80);
          vec3 c2 = vec3(0.45, 0.86, 0.98);
          vec3 c3 = vec3(0.99, 0.78, 0.36);
          vec3 c4 = vec3(0.75, 0.90, 1.00);
          float t = fract(ang / 6.2831853);
          vec3 rainbow = t < 0.25 ? mix(c1, c2, t * 4.0) :
                         t < 0.50 ? mix(c2, c3, (t - 0.25) * 4.0) :
                         t < 0.75 ? mix(c3, c4, (t - 0.50) * 4.0) :
                                    mix(c4, c1, (t - 0.75) * 4.0);
          vec3 col = mix(vec3(0.98, 0.86, 0.58), rainbow, uUnlocked);
          float alpha = ring * mix(0.32, 0.88, uUnlocked) * (0.82 + 0.18 * sin(uTime * 3.5));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
    const rimMesh = new T.Mesh(new T.PlaneGeometry(borderW + 0.08, borderD + 0.08).rotateX(-PI / 2), heroBorderMat)
    rimMesh.position.set(x, y + 0.002, z + 0.032)
    apt.decor.add(rimMesh)

    live2DTexture = new T.CanvasTexture(source2DCanvas)
    live2DTexture.colorSpace = T.NoColorSpace
    live2DTexture.generateMipmaps = false
    live2DTexture.minFilter = T.LinearFilter
    live2DTexture.magFilter = T.LinearFilter
    const liveMesh = new T.Mesh(
      new T.PlaneGeometry(w, d).rotateX(-PI / 2),
      makeUnlitDisplayMat(live2DTexture, 1, false),
    )
    liveMesh.position.set(x, y + 0.002, z - 0.01)
    apt.decor.add(liveMesh)
    if (chapter) {
      const atlas = lounge.prints.material.uniforms.images!.value as T.Texture
      chapter.mount(paint, atlas, live2DTexture, liveMesh.material, lounge.root, apt.decor)
    }

    heroCaptionTex = makeCanvasTexture(1024, 96, () => {})
    const capMesh = new T.Mesh(
      new T.PlaneGeometry(w, 0.085).rotateX(-PI / 2),
      makeUnlitDisplayMat(heroCaptionTex, 1, true),
    )
    capMesh.position.set(x, y + 0.003, z + d * 0.5 + 0.045)
    apt.decor.add(capMesh)
    refreshHeroCaption()

    // Wall Air Conditioner
    const acB = new Builder()
    acB.add(new RoundedBoxGeometry(1.28, 0.31, 0.24, 2, 0.042), LIP, WALL_AC_ANCHOR.x, WALL_AC_ANCHOR.y, WALL_AC_ANCHOR.z, 0.36)
    acB.add(new RoundedBoxGeometry(1.14, 0.075, 0.05, 1, 0.012), GUIDE, WALL_AC_ANCHOR.x, WALL_AC_ANCHOR.y - 0.095, WALL_AC_ANCHOR.z + 0.102, -0.25)
    acB.add(new RoundedBoxGeometry(1.22, 0.018, 0.22, 1, 0.006), TEAL, WALL_AC_ANCHOR.x, WALL_AC_ANCHOR.y + 0.146, WALL_AC_ANCHOR.z, -0.05)
    acB.add(new RoundedBoxGeometry(1.26, 0.012, 0.012, 1, 0.003), BRASS, WALL_AC_ANCHOR.x, WALL_AC_ANCHOR.y + 0.015, WALL_AC_ANCHOR.z + 0.12, 0.18)
    acB.add(new RoundedBoxGeometry(0.08, 0.07, 0.18, 1, 0.014), LIP, WALL_AC_ANCHOR.x + 0.68, WALL_AC_ANCHOR.y - 0.02, WALL_AC_ANCHOR.z - 0.04, 0.24)
    lounge.root.add(acB.build(paint))

    const vaneB = new Builder()
    vaneB.add(new RoundedBoxGeometry(1.1, 0.014, 0.075, 1, 0.004), LIP, 0, 0, 0, 0.32)
    wallACVane = vaneB.build(paint)
    wallACVane.position.set(WALL_AC_ANCHOR.x, WALL_AC_ANCHOR.y - 0.115, WALL_AC_ANCHOR.z + 0.115)
    wallACVane.rotation.x = 0.05
    apt.decor.add(wallACVane)

    wallACLedTex = makeCanvasTexture(256, 72, () => {})
    const ledMesh = new T.Mesh(
      new T.PlaneGeometry(0.32, 0.086),
      makeUnlitDisplayMat(wallACLedTex, 1, true),
    )
    ledMesh.position.set(WALL_AC_ANCHOR.x + 0.34, WALL_AC_ANCHOR.y + 0.045, WALL_AC_ANCHOR.z + 0.123)
    apt.decor.add(ledMesh)
    refreshWallACLed()

    const ribbonColors = [0xffb7d1, 0x8be2ff, 0xffd578, 0xc9f2ff]
    for (let i = 0; i < 4; i++) {
      const rTex = makeCanvasTexture(128, 32, (ctx) => {
        const grd = ctx.createLinearGradient(0, 16, 128, 16)
        grd.addColorStop(0, 'rgba(255,255,255,0)')
        grd.addColorStop(0.5, 'rgba(255,255,255,0.85)')
        grd.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = grd
        ctx.fillRect(0, 10, 128, 12)
      })
      const mat = makeUnlitDisplayMat(rTex, 0, true, false, ribbonColors[i]!)
      const mesh = new T.Mesh(new T.PlaneGeometry(0.38, 0.045), mat)
      mesh.position.set(WALL_AC_ANCHOR.x - 0.36 + i * 0.24, WALL_AC_ANCHOR.y - 0.24, WALL_AC_ANCHOR.z + 0.36)
      mesh.rotation.y = PI * 0.5
      mesh.rotation.z = -0.55
      apt.decor.add(mesh)
      acAirRibbons.push(mesh)
    }

    // Tabletop AC Remote + floating carried charm
    const cradle = new Builder()
    cradle.add(new RoundedBoxGeometry(0.12, 0.022, 0.13, 1, 0.006), BRASS, AC_REMOTE_ANCHOR.x, AC_REMOTE_ANCHOR.y + 0.011, AC_REMOTE_ANCHOR.z, 0.16)
    cradle.add(new RoundedBoxGeometry(0.095, 0.045, 0.022, 1, 0.005), GUIDE, AC_REMOTE_ANCHOR.x, AC_REMOTE_ANCHOR.y + 0.032, AC_REMOTE_ANCHOR.z - 0.045, -0.18)
    const cradleMesh = cradle.build(paint)
    cradleMesh.renderOrder = -2
    lounge.root.add(cradleMesh)

    const buildRemoteModel = (scale: number): T.Group => {
      const grp = new T.Group()
      grp.add(
        new T.Mesh(
          new RoundedBoxGeometry(0.088 * scale, 0.155 * scale, 0.024 * scale, 1, 0.008 * scale),
          makeSolidDisplayMat(0xf4f7fa, 1, false),
        ),
      )
      const screenTex = makeCanvasTexture(128, 192, (ctx) => {
        ctx.fillStyle = '#edf3f8'
        ctx.fillRect(0, 0, 128, 192)
        ctx.fillStyle = '#15394f'
        ctx.beginPath()
        ctx.roundRect(14, 14, 100, 68, 8)
        ctx.fill()
        ctx.fillStyle = '#8ef5ff'
        ctx.font = 'bold 26px Georgia,sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('24°C', 64, 48)
        ctx.font = 'bold 16px "Microsoft YaHei",sans-serif'
        ctx.fillStyle = '#ffe596'
        ctx.fillText('四季空调', 64, 72)
        const btns = [
          ['春', '#f49cb8', 36, 114],
          ['夏', '#52c0eb', 92, 114],
          ['秋', '#f2b144', 36, 158],
          ['冬', '#93c8f6', 92, 158],
        ] as const
        for (const [lbl, col, bx, by] of btns) {
          ctx.fillStyle = col
          ctx.beginPath()
          ctx.arc(bx, by, 18, 0, PI * 2)
          ctx.fill()
          ctx.fillStyle = '#ffffff'
          ctx.font = 'bold 17px "Microsoft YaHei",sans-serif'
          ctx.fillText(lbl, bx, by + 6)
        }
      })
      const face = new T.Mesh(
        new T.PlaneGeometry(0.078 * scale, 0.142 * scale),
        makeUnlitDisplayMat(screenTex, 1, false),
      )
      face.position.z = 0.013 * scale
      grp.add(face)
      return grp
    }

    remoteGroup = buildRemoteModel(1.0)
    remoteGroup.position.set(AC_REMOTE_ANCHOR.x, AC_REMOTE_ANCHOR.y + 0.088, AC_REMOTE_ANCHOR.z + 0.006)
    remoteGroup.rotation.set(-0.32, -0.28, 0)
    apt.decor.add(remoteGroup)

    carriedRemoteCharm = buildRemoteModel(0.45)
    carriedRemoteCharm.visible = false
    apt.decor.add(carriedRemoteCharm)

    // Selfie Spot floor marker + prints + seam flash + beacon
    const spotTex = makeCanvasTexture(256, 256, (g) => {
      g.clearRect(0, 0, 256, 256)
      const rad = g.createRadialGradient(128, 128, 18, 128, 128, 118)
      rad.addColorStop(0, 'rgba(255, 232, 158, 0.36)')
      rad.addColorStop(0.75, 'rgba(138, 240, 255, 0.22)')
      rad.addColorStop(1, 'rgba(138, 240, 255, 0)')
      g.fillStyle = rad
      g.fillRect(0, 0, 256, 256)
      g.strokeStyle = '#ffe9a3'
      g.lineWidth = 8
      const b = 36
      const L = 44
      for (const [cx, cy, dx, dy] of [
        [b, b, 1, 1],
        [256 - b, b, -1, 1],
        [b, 256 - b, 1, -1],
        [256 - b, 256 - b, -1, -1],
      ] as const) {
        g.beginPath()
        g.moveTo(cx + dx * L, cy)
        g.lineTo(cx, cy)
        g.lineTo(cx, cy + dy * L)
        g.stroke()
      }
      g.strokeStyle = '#9ef6ff'
      g.lineWidth = 4
      g.beginPath()
      g.arc(128, 120, 32, 0, PI * 2)
      g.stroke()
      g.fillStyle = '#fff9df'
      g.font = 'bold 26px "Microsoft YaHei",sans-serif'
      g.textAlign = 'center'
      g.fillText('自拍取景点', 128, 206)
    })
    selfieSpotMesh = new T.Mesh(
      new T.PlaneGeometry(0.32, 0.32).rotateX(-PI / 2),
      makeUnlitDisplayMat(spotTex, 0.96, true),
    )
    selfieSpotMesh.position.set(SELFIE_SPOT_ANCHOR.x, SURFACE_Y + 0.022, SELFIE_SPOT_ANCHOR.z)
    selfieSpotMesh.rotation.y = 0.52
    apt.decor.add(selfieSpotMesh)

    flyingPolaroidTex = makeCanvasTexture(256, 300, (g, pw, ph) => drawACPolaroidPrint(g, pw, ph, 1))
    flyingPolaroid = new T.Mesh(
      new T.PlaneGeometry(0.18, 0.21),
      makeUnlitDisplayMat(flyingPolaroidTex, 1, false, true),
    )
    flyingPolaroid.visible = false
    apt.decor.add(flyingPolaroid)

    selfiePrintTex = makeCanvasTexture(256, 308, (g, pw, ph) => drawSelfiePolaroidCanvas(g, pw, ph, null, false, 1))
    selfiePrintMesh = new T.Mesh(
      new T.PlaneGeometry(0.28, 0.34),
      makeUnlitDisplayMat(selfiePrintTex, 1, false, true),
    )
    selfiePrintMesh.visible = false
    apt.decor.add(selfiePrintMesh)

    const seamTex = makeCanvasTexture(64, 256, (g) => {
      const grad = g.createLinearGradient(0, 0, 64, 0)
      grad.addColorStop(0, 'rgba(255, 240, 165, 0)')
      grad.addColorStop(0.5, 'rgba(255, 250, 205, 1)')
      grad.addColorStop(1, 'rgba(130, 246, 255, 0)')
      g.fillStyle = grad
      g.fillRect(0, 0, 64, 256)
    })
    seamHighlightMesh = new T.Mesh(
      new T.PlaneGeometry(0.085, HERO_PHOTO_ANCHOR.d + 0.14).rotateX(-PI / 2),
      makeUnlitDisplayMat(seamTex, 0, true),
    )
    seamHighlightMesh.position.set(
      HERO_PHOTO_ANCHOR.x - (HERO_PHOTO_ANCHOR.w + 0.09) * 0.5,
      HERO_PHOTO_ANCHOR.y + 0.008,
      HERO_PHOTO_ANCHOR.z + 0.025,
    )
    apt.decor.add(seamHighlightMesh)

    beaconRing = new T.Mesh(
      new T.RingGeometry(0.11, 0.145, 36).rotateX(-PI / 2),
      makeSolidDisplayMat(0x8ef5ff, 0.85, true),
    )
    beaconRing.position.set(AC_REMOTE_ANCHOR.x, SURFACE_Y + 0.015, AC_REMOTE_ANCHOR.z)
    apt.decor.add(beaconRing)

    const beamTex = makeCanvasTexture(32, 128, (g) => {
      const grd = g.createLinearGradient(0, 128, 0, 0)
      grd.addColorStop(0, 'rgba(142, 245, 255, 0.52)')
      grd.addColorStop(1, 'rgba(142, 245, 255, 0)')
      g.fillStyle = grd
      g.fillRect(0, 0, 32, 128)
    })
    beaconBeam = new T.Mesh(
      new T.CylinderGeometry(0.06, 0.11, 0.24, 24, 1, true),
      makeUnlitDisplayMat(beamTex, 0.72, true),
    )
    beaconBeam.position.set(AC_REMOTE_ANCHOR.x, SURFACE_Y + 0.13, AC_REMOTE_ANCHOR.z)
    apt.decor.add(beaconBeam)

    const flashTex = makeCanvasTexture(128, 128, (g) => {
      const rad = g.createRadialGradient(64, 64, 2, 64, 64, 64)
      rad.addColorStop(0, 'rgba(255, 254, 242, 1)')
      rad.addColorStop(0.4, 'rgba(255, 246, 200, 0.65)')
      rad.addColorStop(1, 'rgba(255, 246, 200, 0)')
      g.fillStyle = rad
      g.fillRect(0, 0, 128, 128)
    })
    polaroidFlashLight = new T.Mesh(
      new T.PlaneGeometry(0.65, 0.65),
      makeUnlitDisplayMat(flashTex, 0, true),
    )
    polaroidFlashLight.position.set(POLAROID_ANCHOR.x, SURFACE_Y + 0.16, POLAROID_ANCHOR.z)
    apt.decor.add(polaroidFlashLight)

    if (selfieCameraGroup) {
      selfieCameraFlashMesh = new T.Mesh(
        new T.PlaneGeometry(0.13, 0.13),
        makeUnlitDisplayMat(flashTex, 0, true),
      )
      selfieCameraFlashMesh.position.set(0, -0.005, 0.112)
      selfieCameraGroup.add(selfieCameraFlashMesh)
    }

    if (chapter) {
      selfieSpotMesh.visible = false
      beaconRing.visible = false
      beaconBeam.visible = false
      if (chapter.progress.remote) {
        acAcquired = true
        acSnapped = true
        if (remoteGroup) remoteGroup.visible = false
        refreshWallACLed()
      }
    }
  }

  function setPalette(idx: number): number {
    paletteIdx = ((idx % 4) + 4) % 4
    if (light) {
      light.set(paletteIdx)
      aoPass.setNight(Number(light.paint.uniforms.moon?.value ?? 0))
    }
    if (apt) apt.palette(paletteIdx)
    if (lounge) lounge.palette(paletteIdx)
    return paletteIdx
  }

  function setQuality(q: GpuQualityTier): GpuQualityTier {
    quality = q
    light?.setQuality(q)
    lounge?.setQuality(q)
    ep6Actor?.setQuality(q)
    adaptiveGov.reset(1.8)
    applyRendererSizing()
    return quality
  }

  function setAdaptiveScale(enabled: boolean): boolean {
    if (adaptiveGov.setEnabled(enabled)) {
      applyRendererSizing()
    }
    return adaptiveGov.enabled
  }

  function stopPrintFxState(): void {
    printFxActive = false
    printProgress = 1
    printPhaseLabel = '3D 桌面就绪'
    printUniforms.uPrintActive.value = 0
    printUniforms.uCutY.value = 1.15
    printUniforms.uGhostAlpha.value = 0
    setSylviaQPrintMaterial(false)
    if (printFx) {
      printFx.group.visible = false
      printFx.setGhostClonesVisible(false)
    }
    if (sylviaQ) sylviaQ.visible = avatarMode === 'tabletop-q'
    onPrintStatusChange({ active: false, progress: 1, label: '' })
  }

  function snapQCameraImmediate(): void {
    if (chapter) {
      chapter.camera(cam.position, lookTarget, orbitYaw, orbitPitch, orbitDist)
      cam.lookAt(lookTarget)
      return
    }
    const tx = lerp(pos.x, HERO_PHOTO_ANCHOR.x + 0.35, 0.22)
    const ty = pos.y + 0.22
    const tz = lerp(pos.z, HERO_PHOTO_ANCHOR.z - 0.12, 0.2)
    const horiz = orbitDist * cos(orbitPitch)
    lookTarget.set(tx, ty, tz)
    cam.position.set(
      clamp(tx + sin(orbitYaw) * horiz, -4.05, 4.05),
      clamp(ty + orbitDist * sin(orbitPitch), SURFACE_Y + 0.27, 2.66),
      clamp(tz + cos(orbitYaw) * horiz, 4.58, 10.62),
    )
    cam.lookAt(lookTarget)
  }

  function snapEp6CameraImmediate(): void {
    ep6TargetY = clamp(1.02 + (1 - clamp((ep6CamDist - 0.72) / 1.4, 0, 1)) * 0.44, 0.96, 1.48)
    ep6LookVec.set(ep6Pos.x, ep6Pos.y + ep6TargetY, ep6Pos.z)
    const cp = cos(ep6CamPitch)
    ep6DirVec.set(sin(ep6CamYaw) * cp, sin(ep6CamPitch), cos(ep6CamYaw) * cp)
    let dist = clampCameraRay(ep6LookVec.x, ep6LookVec.y, ep6LookVec.z, ep6DirVec.x, ep6DirVec.y, ep6DirVec.z, ep6CamDist, 0.18)
    if (ep6DirVec.y < -1e-4) dist = min(dist, (0.14 - ep6LookVec.y) / ep6DirVec.y)
    if (ep6DirVec.y > 1e-4) dist = min(dist, (2.94 - ep6LookVec.y) / ep6DirVec.y)
    ep6SmoothDist = max(0.45, dist)
    cam.position.copy(ep6LookVec).addScaledVector(ep6DirVec, ep6SmoothDist)
    cam.lookAt(ep6LookVec)
  }

  function resetEp6LocomotionState(): void {
    ep6Drive = 0
    ep6RunBlend = 0
    ep6MoveWeight = 0
    ep6Moving = false
    ep6LastDist = 0
    ep6LastYawRate = 0
    ep6Heading = ep6Yaw
    ep6PrevYaw = ep6Yaw
    ep6Actor?.resetLocomotion()
  }

  function notifyPerfImmediate(): void {
    onPerfUpdate?.(buildGpuPerfSnapshot(), getRuntimeInfo())
  }

  async function ensureEp6Loaded(targetTier: SylviaFullTier = ep6Tier): Promise<Ep6RoamingActor | null> {
    if (!light || disposed) return null
    if (ep6Actor && ep6Actor.tier === targetTier) return ep6Actor
    if (ep6Loading) return ep6Actor
    ep6Loading = true
    notifyPerfImmediate()
    try {
      const next = await createEp6RoamingActor(targetTier, normalizedBase, {
        paint: light.paint,
        common: roomSunCommon,
      }, resolveAsset)
      if (disposed) {
        next.dispose()
        return null
      }
      const prevWave = ep6Actor?.isWaving() ?? false
      const prevExpr = ep6Actor?.getExpression() ?? EP6_EXPRESSION_PRESETS[ep6ExprIdx]!.id
      if (ep6Actor) {
        scene.remove(ep6Actor.root)
        ep6Actor.dispose()
        ep6DisposeCount++
      }
      ep6Actor = next
      ep6Tier = targetTier
      ep6Actor.setQuality(quality)
      ep6Actor.avatar.uniforms.uAoEnabled.value = aoPass.rt !== null ? 1 : 0
      ep6Actor.setExpression(prevExpr)
      ep6Actor.setWave(prevWave)
      resetEp6LocomotionState()
      ep6Actor.root.position.copy(ep6Pos)
      ep6Actor.root.rotation.set(0, ep6Yaw, 0)
      ep6Actor.root.visible = avatarMode === 'ep6-full'
      scene.add(ep6Actor.root)
      rebuildShadowSkipList()
      recordEp6Tier(store, targetTier)
      if (typeof renderer.compileAsync === 'function') {
        await renderer.compileAsync(scene, cam).catch(() => renderer.compile(scene, cam))
      }
      light.invalidateActorShadow()
      return ep6Actor
    } finally {
      ep6Loading = false
      notifyPerfImmediate()
    }
  }

  async function setAvatarMode(mode: AvatarMode): Promise<boolean> {
    if (!stageReady || disposed) return false
    if (printFxActive || snapActive || selfieActive || diveState !== '3d') return false
    if (mode === avatarMode && (mode === 'tabletop-q' || ep6Actor !== null)) return true

    keys.clear()
    resetEp6LocomotionState()
    if (mode === 'ep6-full') {
      const tierTris = ep6Tier === 'high' ? '135k' : '69k'
      store.dispatch({ type: 'isekai:toast', text: `正在加载 EP6 等身希尔薇娅（${tierTris} Meshopt）…` })
      const actor = await ensureEp6Loaded(ep6Tier)
      if (!actor || disposed) return false
      avatarMode = 'ep6-full'
      if (sylviaQ) sylviaQ.visible = false
      if (contactShadow) contactShadow.visible = false
      if (carriedRemoteCharm) carriedRemoteCharm.visible = false
      if (beaconRing) beaconRing.visible = false
      if (beaconBeam) beaconBeam.visible = false
      actor.root.visible = true
      actor.root.position.copy(ep6Pos)
      actor.root.rotation.set(0, ep6Yaw, 0)
      applyRendererSizing()
      snapEp6CameraImmediate()
      light?.invalidateActorShadow()
      recordAvatarMode(store, 'ep6-full')
      if (activePrompt !== null) {
        activePrompt = null
        onPromptChange(null)
      }
      store.dispatch({
        type: 'isekai:toast',
        text: '已切至 EP6 等身希尔薇娅客厅漫游（1.72 m · Shift 小跑 · E 挥手 · B 表情 · G 切高低模 · T 回 Q 版桌）',
      })
      notifyPerfImmediate()
      return true
    }

    avatarMode = 'tabletop-q'
    if (ep6Actor) ep6Actor.root.visible = false
    if (sylviaQ) sylviaQ.visible = true
    if (contactShadow) contactShadow.visible = true
    if (carriedRemoteCharm) carriedRemoteCharm.visible = acAcquired
    applyRendererSizing()
    snapQCameraImmediate()
    recordAvatarMode(store, 'tabletop-q')
    store.dispatch({ type: 'isekai:toast', text: '已切回 Q 版希尔薇娅桌面跨维玩法（18.1 cm）' })
    notifyPerfImmediate()
    return true
  }

  async function switchEp6Tier(nextTier?: SylviaFullTier): Promise<SylviaFullTier | null> {
    if (!stageReady || disposed || ep6Loading) return null
    const target: SylviaFullTier = nextTier ?? (ep6Tier === 'high' ? 'low' : 'high')
    store.dispatch({
      type: 'isekai:toast',
      text: target === 'high' ? '正在切换 EP6 高清模型（135k 面）…' : '正在切换 EP6 轻量模型（69k 面）…',
    })
    const loaded = await ensureEp6Loaded(target)
    if (!loaded) return null
    store.dispatch({
      type: 'isekai:toast',
      text:
        target === 'high'
          ? '已切至 EP6 高清 135k 面（旧显存已释放）'
          : '已切至 EP6 轻量 69k 面（旧显存已释放）',
    })
    notifyPerfImmediate()
    return target
  }

  function getNearbyTarget(): InteractTarget {
    if (chapter) return null
    if (avatarMode !== 'tabletop-q' || printFxActive || snapActive || selfieActive || diveState !== '3d') {
      return null
    }
    const dAC = hypot(pos.x - AC_REMOTE_ANCHOR.x, pos.z - AC_REMOTE_ANCHOR.z)
    const dPol = hypot(pos.x - POLAROID_ANCHOR.x, pos.z - POLAROID_ANCHOR.z)
    const dSelfie = hypot(pos.x - SELFIE_SPOT_ANCHOR.x, pos.z - SELFIE_SPOT_ANCHOR.z)

    if (!acAcquired && dAC <= 0.44) return 'ac'
    if (acAcquired && !acSnapped && dPol <= 0.48 && dSelfie > 0.26) return 'polaroid'
    if (dSelfie <= 0.36) return 'selfie'
    if (acAcquired && !acSnapped && dPol <= 0.5) return 'polaroid'
    if (acSnapped && dPol <= 0.46) return 'selfie'
    if (!acAcquired && dAC <= 0.52) return 'ac'
    return null
  }

  function updatePrompt(): void {
    const target = getNearbyTarget()
    let next: TabletopPrompt | null = null
    if (target === 'ac') {
      next = { kind: 'ac', key: 'E', text: acAcquired ? '已持有空调遥控器' : '拾取空调遥控器' }
    } else if (target === 'polaroid') {
      next = {
        kind: 'polaroid',
        key: 'E',
        text: acAcquired ? '拍下墙面空调解锁四季' : '需先拾取空调遥控器',
      }
    } else if (target === 'selfie') {
      next = {
        kind: 'selfie',
        key: 'E',
        text: acSnapped ? '镜头前自拍入画（SELFIE · 01）' : '自拍入画（未拍空调默认秋）',
      }
    }
    if (next?.kind !== activePrompt?.kind || next?.text !== activePrompt?.text) {
      activePrompt = next
      onPromptChange(next)
    }
  }

  function currentSnapshot(): PlayerSnapshot {
    return {
      position: [pos.x, pos.y, pos.z],
      facing: yaw,
      safeSpawnPoint: chapter ? [ARCHIVE.pad.x, ARCHIVE.pad.y, ARCHIVE.pad.z] : [SYLVIA_INITIAL.x, SURFACE_Y, SYLVIA_INITIAL.z],
    }
  }

  const wallSelfieCallbacks: WallSelfieCallbacks = {
    onShutter: () => {
      sfx.shutter()
      sfx.absorb()
    },
    onMountWall: () => {
      if (!chapter) return
      chapter.progress.mount()
      chapter.desk.field.wall.latchWall()
      chapter.updateView(0)
      if (onRefresh2DPhoto(0.016, false) && live2DTexture) {
        live2DTexture.needsUpdate = true
      }
    },
    onSeamStart: () => {
      sfx.seamCross()
    },
    onBanner: (text) => {
      options.onWallSelfieBanner?.(text)
    },
    onComplete: () => {
      selfieActive = false
      selfieChapterEntry = false
      setSylviaQMaterialMode('idle')
      if (chapter) chapter.dive = 1
      diveProgress = 0
      sfx.chime(4)
      onSnapPhase('idle', 0)
      onRequestEnter2D(currentSnapshot())
    },
  }

  const bossAmbushCallbacks: BossAmbushCallbacks = {
    onAmbushAppear: () => {
      sfx.bossAmbush()
    },
    onBossShutter: () => {
      options.onBossShutter?.()
      sfx.bossShutter()
      sfx.absorb()
    },
    onBanner: (text) => {
      options.onWallSelfieBanner?.(text)
    },
    onComplete: () => {
      bossAmbushActive = false
      bossAmbushStarting = false
      setSylviaQMaterialMode('idle')
      if (chapter) {
        chapter.progress.projectBlueprint()
        chapter.dive = 0
      }
      options.onBossAmbushComplete?.()
    },
  }

  function preloadBossAvatar(): Promise<void> {
    if (!bossAmbush || !light) return Promise.resolve()
    const url = resolveAsset(`${normalizedBase}assets/models/sylvia-full-low.glb`)
    return bossAmbush.ensureBossLoaded(
      url,
      { paint: light.paint, common: roomSunCommon },
      aoPass.rt !== null ? 1 : 0,
    )
  }

  async function startBossAmbushSequence(): Promise<void> {
    if (!chapter || !bossAmbush || !sylviaQ || bossAmbushActive || bossAmbushStarting) return
    bossAmbushStarting = true
    keys.clear()
    chapter.desk.clearTransient()
    store.dispatch({ type: 'isekai:toast', text: '正在校准桌面相机投射蓝图…' })
    await preloadBossAvatar()
    if (disposed || !sylviaQ || !bossAmbush) {
      bossAmbushStarting = false
      return
    }
    bossAmbushStarting = false
    bossAmbushActive = true
    pos.set(ARCHIVE.projectSpot.x, ARCHIVE.projectSpot.y, ARCHIVE.projectSpot.z)
    chapter.desk.pos.x = pos.x
    chapter.desk.pos.y = pos.y
    chapter.desk.pos.z = pos.z
    yaw = atan2(TABLETOP_ANCHORS.polaroidCamera.x - pos.x, TABLETOP_ANCHORS.polaroidCamera.z - pos.z)
    sylviaQ.position.copy(pos)
    sylviaQ.rotation.set(0, yaw, 0)
    if (carriedRemoteCharm) carriedRemoteCharm.visible = false
    previewAnimQ = null
    resetQMotionMachineState(qMotionState)
    qStridePhase = qGaitBlend = qGaitPitch = qGaitRoll = qGaitBob = 0
    restorePrePostBlendQ()
    setAnimQ('Idle', true)
    setSylviaQMaterialMode('absorb')
    bossAmbush.start(pos, cam.position, lookTarget)
  }

  function startSelfieSequence(chapterEntry = false): void {
    if (selfieActive || snapActive || printFxActive || !sylviaQ) return
    selfieActive = true
    selfieChapterEntry = chapterEntry
    keys.clear()
    vel.set(0, 0, 0)
    onGround = true
    if (chapterEntry && chapter && wallSelfie) {
      selfieOrigin.copy(chapter.desk.pos)
      selfieTarget.set(ARCHIVE.wall.x, ARCHIVE.wall.y, ARCHIVE.wall.z)
      pos.copy(selfieOrigin)
      // Match selfie-demo.html 3/4 facing so 2-bone right-arm IK + miniature camera frame cleanly.
      yaw = 0.44
      sylviaQ.position.copy(pos)
      sylviaQ.rotation.set(0, yaw, 0)
      if (selfieCameraGroup) selfieCameraGroup.visible = false
      if (carriedRemoteCharm) carriedRemoteCharm.visible = false
      previewAnimQ = null
      resetQMotionMachineState(qMotionState)
      restorePrePostBlendQ()
      setAnimQ('Idle', true)
      setSylviaQMaterialMode('absorb')
      wallSelfie.start(selfieOrigin, cam.position, lookTarget)
      onSnapPhase('selfie-viewfinder', 0)
      return
    }
    if (selfieCameraGroup) {
      selfieCameraGroup.visible = true
      setSelfieCameraFlash(0)
      setSelfieCameraViewfinder(0)
    }
    selfieTimer = 0
    selfieCapturePending = true
    selfieFlashFired = false
    selfieEmptyDrawn = false
    if (chapterEntry && chapter) {
      selfieOrigin.copy(chapter.desk.pos)
      selfieTarget.set(ARCHIVE.wall.x, ARCHIVE.wall.y, ARCHIVE.wall.z)
      pos.copy(selfieOrigin)
      yaw = atan2(cam.position.x - selfieOrigin.x, cam.position.z - selfieOrigin.z)
    } else {
      selfieOrigin.set(SELFIE_SPOT_ANCHOR.x, SURFACE_Y, SELFIE_SPOT_ANCHOR.z)
      selfieTarget.copy(heroPhotoCenter)
      pos.set(SELFIE_SPOT_ANCHOR.x, SURFACE_Y, SELFIE_SPOT_ANCHOR.z)
      yaw = atan2(POLAROID_ANCHOR.x - SELFIE_SPOT_ANCHOR.x, POLAROID_ANCHOR.z - SELFIE_SPOT_ANCHOR.z)
    }
    selfiePhotoOrigin.copy(selfieOrigin)
    sylviaQ.position.copy(pos)
    sylviaQ.rotation.set(0, yaw, 0)
    previewAnimQ = null
    resetQMotionMachineState(qMotionState)
    setAnimQ('Interact', true)
    onSnapPhase('selfie-viewfinder', 0)
  }

  function resetSelfieSeam(): void {
    if (!seamHighlightMesh) return
    seamHighlightMesh.position.set(
      HERO_PHOTO_ANCHOR.x - (HERO_PHOTO_ANCHOR.w + 0.09) * 0.5,
      HERO_PHOTO_ANCHOR.y + 0.008,
      HERO_PHOTO_ANCHOR.z + 0.025,
    )
    seamHighlightMesh.rotation.set(-PI / 2, 0, 0)
    seamHighlightMesh.scale.set(1, 1, 1)
    ;(seamHighlightMesh.material as T.ShaderMaterial).uniforms.opacity!.value = 0
  }

  function setSelfieCameraFlash(opacity: number): void {
    if (selfieCameraFlashMesh) {
      ;(selfieCameraFlashMesh.material as T.ShaderMaterial).uniforms.opacity!.value = opacity
    }
  }

  function setSelfieCameraViewfinder(opacity: number): void {
    if (selfieCameraViewfinderMesh) {
      ;(selfieCameraViewfinderMesh.material as T.ShaderMaterial).uniforms.opacity!.value = opacity
    }
  }

  function updateSelfieCameraProp(t: number): void {
    if (!selfieCameraGroup) return
    const raise = smooth(0, 0.42, t)
    const settle = smooth(0.42, 0.78, t)
    const bob = settle > 0 ? sin(t * 6.4) * 0.0025 : 0
    selfieCameraGroup.visible = true
    selfieCameraGroup.position.set(
      lerp(0.012, 0.018, raise),
      lerp(0.014, 0.026, raise) + bob,
      lerp(0.038, 0.078, raise),
    )
    selfieCameraGroup.rotation.set(
      lerp(-0.18, -0.28, raise),
      lerp(0.08, 0.025, raise),
      lerp(0.10, 0.035, raise),
    )
  }

  function captureSelfieCameraOrigin(): void {
    selfiePhotoOrigin.copy(selfieOrigin)
    if (!selfieCameraGroup) return
    selfieCameraGroup.updateWorldMatrix(true, true)
    selfiePhotoOrigin.set(0, 0.084, 0.068)
    selfieCameraGroup.localToWorld(selfiePhotoOrigin)
  }

  function triggerInteraction(forced?: Exclude<InteractTarget, null>): boolean {
    if (!stageReady || avatarMode !== 'tabletop-q') return false
    if (printFxActive || snapActive || selfieActive || bossAmbushActive || bossAmbushStarting || diveState !== '3d') return false
    if (chapter) {
      const action = chapter.interact()
      if (!action) return false
      if (action === 'remote') {
        acAcquired = acSnapped = true
        if (remoteGroup) remoteGroup.visible = false
        refreshWallACLed()
      }
      if (action === 'collect') {
        void preloadBossAvatar()
      }
      if (action === 'project') {
        void startBossAmbushSequence()
        return true
      }
      if (action === 'enter') {
        keys.clear()
        chapter.desk.clearTransient()
        if (!chapter.progress.mounted) {
          // Option B: first time at the empty wall frame -> raise handheld camera,
          // snap a Polaroid into the empty frame, mount the portal and enter 2D.
          startSelfieSequence(true)
        } else {
          // Subsequent re-entries: the wall photo is already mounted -> direct smooth dive.
          diveState = 'entering2d'
          diveProgress = 0
          sfx.chime(2)
        }
      }
      interactTimer = 0.56
      setAnimQ('Interact', true)
      return true
    }
    const target = forced ?? getNearbyTarget()
    if (target === 'ac') {
      if (acAcquired) {
        store.dispatch({
          type: 'isekai:toast',
          text: '已持有空调遥控器 — 请前往右侧拍立得按 E 拍下墙面空调',
        })
        return true
      }
      acAcquired = true
      interactTimer = 1.1
      previewAnimQ = null
      setAnimQ('Interact')
      if (remoteGroup) remoteGroup.visible = false
      if (carriedRemoteCharm) carriedRemoteCharm.visible = true
      refreshWallACLed()
      sfx.chime(3)
      recordRemotePicked(store)
      store.dispatch({
        type: 'isekai:toast',
        text: '已拾取「空调遥控器」— 前往右侧拍立得按 E 拍下墙面空调入画',
      })
      updatePrompt()
      return true
    }

    if (target === 'polaroid') {
      if (!acAcquired) {
        if (forced === 'polaroid') {
          acAcquired = true
          if (remoteGroup) remoteGroup.visible = false
          if (carriedRemoteCharm) carriedRemoteCharm.visible = true
          refreshWallACLed()
          recordRemotePicked(store)
        } else {
          store.dispatch({
            type: 'isekai:toast',
            text: '请先走近桌上的「空调遥控器」按 E 拾取遥控器！',
          })
          return true
        }
      }
      if (acSnapped) {
        store.dispatch({
          type: 'isekai:toast',
          text: '空调已拍入相片 — 站到拍立得镜头前「自拍取景点」按 E 自拍入画！',
        })
        return true
      }
      interactTimer = 1.15
      previewAnimQ = null
      setAnimQ('Interact')
      snapActive = true
      snapTimer = 0
      snapFlashFired = false
      keys.clear()
      onSnapPhase('viewfinder', 0)
      return true
    }

    if (target === 'selfie') {
      startSelfieSequence()
      return true
    }

    if (!acAcquired) {
      store.dispatch({ type: 'isekai:toast', text: '步骤 1/3：走近桌上的「空调遥控器」按 E 拾取' })
    } else if (!acSnapped) {
      store.dispatch({ type: 'isekai:toast', text: '步骤 2/3：前往右侧「拍立得相机」按 E 拍墙面空调入画' })
    } else {
      store.dispatch({ type: 'isekai:toast', text: '步骤 3/3：站到拍立得镜头前「自拍取景点」按 E 自拍入画！' })
    }
    return false
  }

  function updateQLocomotionPolish(dt: number, horizSpeed: number, shiftHeld: boolean, moving: boolean, grounded: boolean): void {
    const walking = grounded && moving && horizSpeed > 0.04 && (activeAnimQ === 'Walk' || activeAnimQ === 'Run' || activeAnimQ === 'Start')
    const targetBlend = walking ? clamp(horizSpeed / (shiftHeld ? SYLVIA_Q_SPECS.runSpeed : SYLVIA_Q_SPECS.walkSpeed), 0.28, 1.0) : 0
    qGaitBlend = lerp(qGaitBlend, targetBlend, 1 - Math.exp(-dt * 14))
    if (walking) {
      // Lock leg cycle cadence to actual tabletop ground speed (18 cm Q-figurine stride ~0.26 m/cycle)
      const cadence = clamp(horizSpeed / (shiftHeld ? 0.42 : 0.31), 1.18, 2.55)
      if (activeActionQ && (activeAnimQ === 'Walk' || activeAnimQ === 'Run')) {
        activeActionQ.setEffectiveTimeScale(cadence)
      }
      qStridePhase += dt * cadence * PI * 2.05
    } else if (activeActionQ && activeAnimQ === 'Idle') {
      activeActionQ.setEffectiveTimeScale(SYLVIA_Q_CLIP_BY_STATE.Idle.timeScale)
    }
    const bobAmp = shiftHeld ? 0.0105 : 0.0078
    const pitchAmp = shiftHeld ? 0.105 : 0.068
    const rollAmp = shiftHeld ? 0.056 : 0.042
    qGaitBob = Math.abs(Math.sin(qStridePhase)) * bobAmp * qGaitBlend
    qGaitPitch = pitchAmp * qGaitBlend
    qGaitRoll = Math.sin(qStridePhase) * rollAmp * qGaitBlend
  }

  function stepTabletopMovement(dt: number): void {
    if (snapActive || selfieActive || bossAmbushActive || bossAmbushStarting || diveState !== '3d') return
    const right =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
    const forward =
      Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'))
    const len = hypot(right, forward)
    const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const speed = shiftHeld ? SYLVIA_Q_SPECS.runSpeed : SYLVIA_Q_SPECS.walkSpeed
    let yawDelta = 0

    if (chapter) {
      if (chapter.erasing) {
        chapter.stepEraserKeys(right, -forward, dt)
        chapter.desk.update(dt, 0, 0, false, false)
        qGaitBlend = qGaitPitch = qGaitRoll = qGaitBob = 0
        setAnimQ('Idle')
        return
      }
      const d = chapter.desk
      const mx = (cos(orbitYaw) * right - sin(orbitYaw) * forward) / max(1, len)
      const mz = (-sin(orbitYaw) * right - cos(orbitYaw) * forward) / max(1, len)
      d.update(dt, mx, mz, shiftHeld)
      pos.copy(d.pos)
      vel.copy(d.vel)
      onGround = d.onGround
      if (len > 0) {
        yawDelta = wrapAngle(atan2(mx, mz) - yaw)
        yaw = wrapAngle(yaw + yawDelta * (1 - Math.exp(-dt * 24)))
      }
      interactTimer = max(0, interactTimer - dt)
      // Turn the root while stepping. A stationary turn clip slides because
      // the desk physics starts moving immediately, even during a pivot.
      const anim = stepQSylviaMotionState(qMotionState, {
        dt, hasMoveInput: len > 0 && d.groundSpeed > 0.025, shiftHeld,
        horizSpeed: d.groundSpeed, yawDelta: 0, airborneJump: !onGround,
        interactActive: interactTimer > 0 && len === 0,
      })
      const run = anim === 'Run'
      setAnimQ(anim === 'Start' ? 'Walk' : anim)
      const stepping = onGround && (activeAnimQ === 'Walk' || run)
      if (stepping && activeActionQ) {
        qStridePhase = advanceStride(qStridePhase, d.groundDistance, run)
        activeActionQ.setEffectiveTimeScale(0)
        activeActionQ.time = ((qStridePhase + 0.5) % 1) * activeActionQ.getClip().duration
      }
      const weight = stepping ? min(1, d.groundSpeed / 0.34) : 0
      qGaitBlend = onGround ? lerp(qGaitBlend, weight, 1 - Math.exp(-dt * 25)) : 0
      const beat = cos(2 * PI * qStridePhase)
      qGaitBob = ((run ? 0.001 : -0.0005) - (run ? 0.003 : 0.002) * cos(4 * PI * qStridePhase)) * qGaitBlend
      qGaitPitch = (run ? 0.097 : 0.042) * qGaitBlend
      qGaitRoll = -beat * (run ? 0.044 : 0.032) * qGaitBlend
      return
    }

    if (len > 0.05) {
      previewAnimQ = null
      const nr = right / len
      const nf = forward / len
      const moveX = cos(orbitYaw) * nr - sin(orbitYaw) * nf
      const moveZ = -sin(orbitYaw) * nr - cos(orbitYaw) * nf
      vel.x = lerp(vel.x, moveX * speed, 1 - Math.exp(-dt * 15))
      vel.z = lerp(vel.z, moveZ * speed, 1 - Math.exp(-dt * 15))
      const targetYaw = atan2(moveX, moveZ)
      yawDelta = wrapAngle(targetYaw - yaw)
      yaw = wrapAngle(yaw + yawDelta * (1 - Math.exp(-dt * 13)))
    } else {
      vel.x = lerp(vel.x, 0, 1 - Math.exp(-dt * 16))
      vel.z = lerp(vel.z, 0, 1 - Math.exp(-dt * 16))
    }

    pos.x += vel.x * dt
    pos.z += vel.z * dt

    const box = TABLETOP_ANCHORS.safeWalkableBox
    pos.x = clamp(pos.x, box.minX, box.maxX)
    pos.z = clamp(pos.z, box.minZ, box.maxZ)

    const figR = 0.065
    for (const [cx, cz, cr] of PROP_COLLIDERS) {
      const dx = pos.x - cx
      const dz = pos.z - cz
      const d = hypot(dx, dz)
      const minD = cr + figR
      if (d < minD) {
        const inv = d > 0.0001 ? 1 / d : 1
        pos.x = cx + (d > 0.0001 ? dx * inv : 1) * minD
        pos.z = cz + (d > 0.0001 ? dz * inv : 0) * minD
      }
    }

    const groundY = getTabletopGroundY(pos.x, pos.z)
    if (onGround && pos.y > groundY + 0.001) {
      onGround = false
    } else if (onGround && pos.y < groundY) {
      pos.y = groundY
      vel.y = 0
    }
    if (!onGround) {
      vel.y -= 6.8 * dt
      pos.y += vel.y * dt
      if (pos.y <= groundY) {
        pos.y = groundY
        vel.y = 0
        onGround = true
      }
    }

    interactTimer = max(0, interactTimer - dt)
    const horizSpeed = hypot(vel.x, vel.z)
    const airborneJump = !onGround && (vel.y > 0.25 || pos.y - groundY > 0.055)
    if (previewAnimQ !== null && !airborneJump && interactTimer <= 0) {
      setAnimQ(previewAnimQ, false, true)
      return
    }
    const nextAnim = stepQSylviaMotionState(qMotionState, {
      dt,
      hasMoveInput: len > 0.05,
      shiftHeld,
      horizSpeed,
      yawDelta,
      airborneJump,
      interactActive: interactTimer > 0,
    })
    setAnimQ(nextAnim)
    updateQLocomotionPolish(dt, horizSpeed, shiftHeld, len > 0.05, onGround && !airborneJump)
  }

  function stepSnapSequence(dt: number): void {
    if (!snapActive || !flyingPolaroid || !flyingPolaroidTex || !polaroidFlashLight) return
    snapTimer += dt
    const t = snapTimer
    if (t < 0.65) {
      onSnapPhase('viewfinder', t / 0.65)
    } else if (!snapFlashFired) {
      snapFlashFired = true
      sfx.shutter()
      onSnapPhase('flash', 0)
      flyingPolaroid.visible = true
      ;(flyingPolaroid.material as T.ShaderMaterial).uniforms.develop!.value = 0.15
    }

    if (t >= 0.65 && t < 2.05) {
      const k = clamp((t - 0.65) / 1.4, 0, 1)
      const ease = k * k * (3 - 2 * k)
      ;(flyingPolaroid.material as T.ShaderMaterial).uniforms.develop!.value = clamp(k * 1.45, 0.15, 1)

      const sx = POLAROID_ANCHOR.x - 0.08
      const sy = SURFACE_Y + 0.12
      const sz = POLAROID_ANCHOR.z + 0.06
      const arcLift = sin(k * PI) * 0.44
      flyingPolaroid.position.set(
        lerp(sx, HERO_PHOTO_ANCHOR.x, ease),
        lerp(sy, HERO_PHOTO_ANCHOR.y + 0.02, ease) + arcLift,
        lerp(sz, HERO_PHOTO_ANCHOR.z, ease),
      )
      flyingPolaroid.rotation.set(lerp(-0.45, -PI * 0.5, ease), lerp(-0.5, 0, ease), sin(k * PI) * 0.22)
      const s = k > 0.85 ? lerp(1, 0.15, (k - 0.85) / 0.15) : 1 + sin(k * PI) * 0.25
      flyingPolaroid.scale.setScalar(s)

      const flashAlpha = clamp(1 - (t - 0.65) / 0.2, 0, 1)
      ;(polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = flashAlpha
      polaroidFlashLight.lookAt(cam.position)
      onSnapPhase(t < 0.85 ? 'flash' : 'flying', t < 0.85 ? 1 - flashAlpha : k)
    } else if (t >= 2.05) {
      snapActive = false
      flyingPolaroid.visible = false
      ;(polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = 0
      acSnapped = true
      recordAcSnapped(store)
      refreshHeroCaption()
      if (onRefresh2DPhoto(0.016, false) && live2DTexture) {
        live2DTexture.needsUpdate = true
      }
      sfx.chime(3)
      onSnapPhase('merged', 1)
      store.dispatch({
        type: 'isekai:toast',
        text: '空调已拍入 2D 相片 · 四季切换已解锁！站至「自拍取景点」按 E 自拍入画',
      })
    }
  }

  function stepChapterEntrySequence(dt: number): void {
    if (!sylviaQ || !contactShadow || !carriedRemoteCharm || !selfiePrintMesh || !selfiePrintTex || !seamHighlightMesh || !polaroidFlashLight) return
    selfieTimer += dt
    const t = selfieTimer
    const wall = ARCHIVE.wall
    updateSelfieCameraProp(t)
    if (t < 0.78) {
      setAnimQ('Interact')
      setSelfieCameraViewfinder(0.24 + sin(t * 14) * 0.08)
      onSnapPhase('selfie-viewfinder', t / 0.78)
      return
    }
    if (!selfieFlashFired) {
      selfieFlashFired = true
      captureSelfieCameraOrigin()
      sfx.shutter()
      setSelfieCameraViewfinder(0)
      carriedRemoteCharm.visible = false
      selfiePrintMesh.visible = true
      const c = selfiePrintTex.image as HTMLCanvasElement
      drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, capturedSelfieBuffer, false, 1)
      selfiePrintTex.needsUpdate = true
      ;(selfiePrintMesh.material as T.ShaderMaterial).uniforms.develop!.value = 0.25
    }
    if (t < 1.9) {
      const flashAlpha = clamp(1 - (t - 0.78) / 0.2, 0, 1)
      setSelfieCameraFlash(flashAlpha)
      ;(polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = chapter ? 0 : flashAlpha
      if (!chapter) polaroidFlashLight.lookAt(cam.position)
      const k = clamp((t - 0.78) / 1.12, 0, 1)
      const e = k * k * (3 - 2 * k)
      const arc = sin(k * PI) * 0.18
      selfiePrintMesh.position.set(
        lerp(selfiePhotoOrigin.x, wall.x, e),
        lerp(selfiePhotoOrigin.y + 0.1, wall.y, e) + arc,
        lerp(selfiePhotoOrigin.z, wall.z + 0.03, e),
      )
      selfiePrintMesh.rotation.set(0, lerp(-0.18, 0, e), 0)
      selfiePrintMesh.scale.set(
        lerp(1, (wall.w / 0.28) * 0.96, e),
        lerp(1, (wall.h / 0.34) * 0.96, e),
        1,
      )
      ;(selfiePrintMesh.material as T.ShaderMaterial).uniforms.develop!.value = clamp(0.25 + k * 1.15, 0.25, 1)
      onSnapPhase(t < 0.98 ? 'selfie-flash' : 'selfie-eject', k)
      return
    }
    if (t < 2.35) {
      if (chapter && !chapter.progress.mounted) {
        // Option B: latch the mounted wall portal the exact moment the snapshot lands in the frame.
        chapter.progress.mount()
        chapter.desk.field.wall.latchWall()
        chapter.updateView(0)
        if (onRefresh2DPhoto(0.016, false) && live2DTexture) {
          live2DTexture.needsUpdate = true
        }
      }
      setSelfieCameraFlash(0)
      ;(polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = 0
      const sk = clamp((t - 1.9) / 0.45, 0, 1)
      const glow = sin(sk * PI)
      seamHighlightMesh.position.set(wall.x, wall.y, wall.z + 0.018)
      seamHighlightMesh.rotation.set(0, 0, 0)
      seamHighlightMesh.scale.set(wall.w / 0.085, wall.h / (HERO_PHOTO_ANCHOR.d + 0.14), 1)
      ;(seamHighlightMesh.material as T.ShaderMaterial).uniforms.opacity!.value = glow * 0.96
      selfiePrintMesh.position.set(wall.x, wall.y, wall.z + 0.03)
      selfiePrintMesh.rotation.set(0, 0, 0)
      selfiePrintMesh.scale.set((wall.w / 0.28) * 0.96, (wall.h / 0.34) * 0.96, 1)
      if (sk > 0.38 && !selfieEmptyDrawn) {
        selfieEmptyDrawn = true
        const c = selfiePrintTex.image as HTMLCanvasElement
        drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, null, true, 1)
        selfiePrintTex.needsUpdate = true
        ;(selfiePrintMesh.material as T.ShaderMaterial).uniforms.develop!.value = 1
      }
      if (sk > 0.45) selfiePrintMesh.visible = false
      if (sk > 0.22) {
        sylviaQ.visible = false
        contactShadow.visible = false
      }
      onSnapPhase('selfie-seam', sk)
      return
    }
    const dk = clamp((t - 2.35) / 0.8, 0, 1)
    setSelfieCameraFlash(0)
    ;(seamHighlightMesh.material as T.ShaderMaterial).uniforms.opacity!.value = 0
    if (chapter) chapter.dive = dk
    onSnapPhase('selfie-dive', dk)
    if (dk < 1) return
    selfieActive = false
    selfieChapterEntry = false
    if (selfieCameraGroup) selfieCameraGroup.visible = false
    if (chapter) chapter.dive = 1
    diveProgress = 0
    resetSelfieSeam()
    sfx.chime(4)
    onSnapPhase('idle', 0)
    onRequestEnter2D(currentSnapshot())
  }

  function stepSelfieSequence(dt: number): void {
    if (
      !selfieActive ||
      !sylviaQ ||
      !contactShadow ||
      !carriedRemoteCharm ||
      !selfiePrintMesh ||
      !selfiePrintTex ||
      !seamHighlightMesh ||
      !polaroidFlashLight
    ) {
      return
    }
    if (selfieChapterEntry) {
      if (wallSelfie) return
      stepChapterEntrySequence(dt)
      return
    }

    selfieTimer += dt
    const t = selfieTimer
    updateSelfieCameraProp(t)

    if (t < 0.78) {
      setAnimQ('Interact')
      onSnapPhase('selfie-viewfinder', t / 0.78)
      return
    }

    if (!selfieFlashFired) {
      selfieFlashFired = true
      captureSelfieCameraOrigin()
      sfx.shutter()
      sylviaQ.visible = false
      contactShadow.visible = false
      carriedRemoteCharm.visible = false
      if (!selfieChapterEntry) {
        selfieCompleted = true
        recordSelfieCompleted(store)
      }
      selfiePrintMesh.visible = true
      const c = selfiePrintTex.image as HTMLCanvasElement
      drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, capturedSelfieBuffer, false, 1)
      selfiePrintTex.needsUpdate = true
      ;(selfiePrintMesh.material as T.ShaderMaterial).uniforms.develop!.value = 0.25
    }

    if (t < 2.04) {
      const flashAlpha = clamp(1 - (t - 0.78) / 0.2, 0, 1)
      setSelfieCameraFlash(flashAlpha)
      ;(polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = flashAlpha
      polaroidFlashLight.lookAt(cam.position)

      const k = clamp((t - 0.82) / 1.2, 0, 1)
      const ease = k * k * (3 - 2 * k)
      ;(selfiePrintMesh.material as T.ShaderMaterial).uniforms.develop!.value = clamp(0.25 + k * 1.15, 0.25, 1)

      const sx = selfiePhotoOrigin.x
      const sy = selfiePhotoOrigin.y + 0.02
      const sz = selfiePhotoOrigin.z
      const arcLift = sin(k * PI) * 0.34
      selfiePrintMesh.position.set(
        lerp(sx, SELFIE_PRINT_REST.x, ease),
        lerp(sy, SELFIE_PRINT_REST.y, ease) + arcLift,
        lerp(sz, SELFIE_PRINT_REST.z, ease),
      )
      selfiePrintMesh.rotation.set(lerp(-0.4, -PI * 0.5, ease), 0, lerp(-0.32, 0.03, ease))
      selfiePrintMesh.scale.setScalar(1 + sin(k * PI) * 0.12)
      onSnapPhase(t < 0.98 ? 'selfie-flash' : 'selfie-eject', t < 0.98 ? 1 - flashAlpha : k)
      return
    }

    if (t < 2.38) {
      setSelfieCameraFlash(0)
      ;(polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = 0
      const sk = clamp((t - 2.04) / 0.34, 0, 1)
      const glow = sin(sk * PI)
      ;(seamHighlightMesh.material as T.ShaderMaterial).uniforms.opacity!.value = glow * 0.96
      selfiePrintMesh.position.set(SELFIE_PRINT_REST.x, SELFIE_PRINT_REST.y, SELFIE_PRINT_REST.z)
      selfiePrintMesh.rotation.set(-PI * 0.5, 0, 0.03)
      if (sk > 0.5 && !selfieEmptyDrawn) {
        selfieEmptyDrawn = true
        const c = selfiePrintTex.image as HTMLCanvasElement
        drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, null, true, 1)
        selfiePrintTex.needsUpdate = true
        ;(selfiePrintMesh.material as T.ShaderMaterial).uniforms.develop!.value = 1
      }
      onSnapPhase('selfie-seam', sk)
      return
    }

    if (t < 3.05) {
      ;(seamHighlightMesh.material as T.ShaderMaterial).uniforms.opacity!.value = 0
      const dk = clamp((t - 2.38) / 0.67, 0, 1)
      diveProgress = dk
      onSnapPhase('selfie-dive', dk)
      return
    }

    selfieActive = false
    setSelfieCameraFlash(0)
    if (selfieCameraGroup) selfieCameraGroup.visible = false
    diveProgress = 0
    resetSelfieSeam()
    sfx.chime(4)
    onSnapPhase('idle', 0)
    onRequestEnter2D(currentSnapshot())
  }

  function updateAnimatedProps(dt: number): void {
    const blowing = acAcquired && chapter?.progress.wind !== 'off'
    if (wallACVane) {
      const targetVane = blowing ? 0.88 : 0.06
      wallACVane.rotation.x = lerp(wallACVane.rotation.x, targetVane, 1 - Math.exp(-dt * 6))
    }
    for (let i = 0; i < acAirRibbons.length; i++) {
      const m = acAirRibbons[i]!
      const phase = (clock * 0.72 + i * 0.25) % 1
      m.position.set(
        WALL_AC_ANCHOR.x - 0.36 + i * 0.24 + sin(clock * 2.2 + i) * 0.03,
        WALL_AC_ANCHOR.y - 0.15 - phase * 0.42,
        WALL_AC_ANCHOR.z + 0.16 + phase * 0.72,
      )
      m.visible = blowing
      ;(m.material as T.ShaderMaterial).uniforms.opacity!.value = blowing ? sin(phase * PI) * 0.42 : 0
    }

    if (remoteGroup && remoteGroup.visible) {
      remoteGroup.position.y = AC_REMOTE_ANCHOR.y + 0.092 + sin(clock * 2.6) * 0.008
    }

    const qVisible = avatarMode === 'tabletop-q' && (sylviaQ?.visible ?? false) && !selfieActive && !printFxActive
    if (carriedRemoteCharm) {
      carriedRemoteCharm.visible = acAcquired && qVisible && !chapter
      if (carriedRemoteCharm.visible) {
        carriedRemoteCharm.position.set(
          pos.x + cos(yaw) * 0.11,
          pos.y + 0.17 + sin(clock * 3.4) * 0.012,
          pos.z - sin(yaw) * 0.11,
        )
        carriedRemoteCharm.rotation.y = yaw + sin(clock * 1.8) * 0.25
      }
    }

    if (heroBorderMat) {
      heroBorderMat.uniforms.uTime!.value = clock
      heroBorderMat.uniforms.uUnlocked!.value = lerp(
        heroBorderMat.uniforms.uUnlocked!.value as number,
        acSnapped ? 1 : 0,
        1 - Math.exp(-dt * 5),
      )
    }

    if (selfieSpotMesh) {
      const spotPulse = 0.85 + 0.15 * sin(clock * 3.8)
      ;(selfieSpotMesh.material as T.ShaderMaterial).uniforms.opacity!.value =
        avatarMode === 'tabletop-q' ? (acSnapped ? spotPulse : 0.65) : 0.25
    }

    if (beaconRing && beaconBeam) {
      const showBeacon =
        !chapter && avatarMode === 'tabletop-q' && diveState === '3d' && !snapActive && !selfieActive && !printFxActive
      beaconRing.visible = showBeacon
      beaconBeam.visible = showBeacon
      if (showBeacon) {
        let bx: number = SELFIE_SPOT_ANCHOR.x
        let bz: number = SELFIE_SPOT_ANCHOR.z
        let col = 0xffe592
        let rScale = 1.15
        if (!acAcquired) {
          bx = AC_REMOTE_ANCHOR.x
          bz = AC_REMOTE_ANCHOR.z
          col = 0x7ef2ff
          rScale = 0.95
        } else if (!acSnapped) {
          bx = POLAROID_ANCHOR.x
          bz = POLAROID_ANCHOR.z
          col = 0xffb670
          rScale = 1.3
        }
        const pulse = 1 + 0.14 * sin(clock * 4.2)
        beaconRing.position.set(bx, SURFACE_Y + 0.015, bz)
        beaconRing.scale.setScalar(rScale * pulse)
        hexToDisplayRgb(col, (beaconRing.material as T.ShaderMaterial).uniforms.uColor!.value as T.Vector3)
        beaconBeam.position.set(bx, SURFACE_Y + 0.135, bz)
        beaconBeam.scale.set(rScale, 1, rScale)
      }
    }
  }

  function evaluatePrintCamera(p: number, cutY: number): void {
    const pull = smooth(0.0, 0.72, p)
    const settle = smooth(0.6, 1.0, p)
    const phi = lerp(0.08, PI * 0.5 - 0.36, pull)
    const yawAngle = lerp(0, 0.28, smooth(0.08, 0.9, p))
    const dist = lerp(0.76, 0.92, pull) - sin(smooth(0.14, 0.9, p) * PI) * 0.14
    const tx = chapter ? printAnchor.x : lerp(HERO_PHOTO_ANCHOR.x, printAnchor.x, smooth(0.04, 0.55, p))
    const tz = chapter ? printAnchor.z : lerp(HERO_PHOTO_ANCHOR.z, printAnchor.z, smooth(0.04, 0.55, p))
    const ty = lerp(
      HERO_PHOTO_ANCHOR.y,
      lerp(printAnchor.y + 0.04 + clamp(cutY, 0, 1) * 0.09, printAnchor.y + 0.105, settle),
      smooth(0.04, 0.55, p),
    )
    cam.up.set(0, 1, 0)
    cam.position.set(
      tx + sin(phi) * sin(yawAngle) * dist,
      max(SURFACE_Y + 0.09, ty + cos(phi) * dist),
      tz + sin(phi) * cos(yawAngle) * dist,
    )
    cam.lookAt(tx, ty, tz)
  }

  function updateTabletopCamera(dt: number): void {
    if (chapter) {
      if (chapter.cameraReset) resetTableOrbit()
      chapter.camera(baseEyeVec, baseTargetVec, orbitYaw, orbitPitch, orbitDist)
      if (selfieActive && selfieChapterEntry) {
        const t = selfieTimer
        if (t < 0.8) {
          scratchA.set(selfieOrigin.x + 0.88, selfieOrigin.y + 0.56, selfieOrigin.z + 0.92)
          scratchB.set(selfieOrigin.x, selfieOrigin.y + 0.10, selfieOrigin.z - 0.04)
          const e = smooth(0, 0.32, t)
          cam.position.lerpVectors(baseEyeVec, scratchA, e)
          lookTarget.lerpVectors(baseTargetVec, scratchB, e)
        } else if (t < 2.35) {
          const k = clamp((t - 0.78) / 1.12, 0, 1)
          const e = k * k * (3 - 2 * k)
          scratchA.set(
            lerp(selfieOrigin.x + 0.88, selfieTarget.x + 0.82, e),
            lerp(selfieOrigin.y + 0.56, selfieTarget.y + 0.36, e),
            lerp(selfieOrigin.z + 0.92, selfieTarget.z + 0.92, e),
          )
          scratchB.set(
            lerp(selfieOrigin.x, selfieTarget.x, e),
            lerp(selfieOrigin.y + 0.10, selfieTarget.y, e),
            lerp(selfieOrigin.z - 0.04, selfieTarget.z, e),
          )
          cam.position.lerp(scratchA, 1 - Math.exp(-dt * 8.5))
          lookTarget.lerp(scratchB, 1 - Math.exp(-dt * 9.5))
        } else {
          const dk = clamp((t - 2.35) / 0.8, 0, 1)
          const e = dk * dk * dk * (dk * (dk * 6 - 15) + 10)
          scratchA.set(selfieTarget.x + 0.82, selfieTarget.y + 0.36, selfieTarget.z + 0.92)
          const fitDist = ARCHIVE.wall.h / (2 * Math.tan((cam.fov * PI) / 360))
          scratchB.set(selfieTarget.x, selfieTarget.y, selfieTarget.z + max(0.42, fitDist * 1.14))
          cam.position.lerpVectors(scratchA, scratchB, e)
          scratchA.copy(selfieTarget).z += 0.03
          scratchB.copy(selfieTarget).z += 0.03
          lookTarget.lerpVectors(scratchA, scratchB, e)
        }
        cam.lookAt(lookTarget)
        return
      }
      if (diveState === 'entering2d') {
        const wall = ARCHIVE.wall
        chapter.dive = diveProgress = min(1, diveProgress + dt / 0.96)
        const depth = min(wall.w / cam.aspect, wall.h) * 0.75 / (2 * Math.tan(cam.fov * PI / 360))
        const t = smooth(0, 1, diveProgress)
        scratchA.set(wall.x, wall.y + 0.015, wall.z + depth)
        scratchB.set(wall.x, wall.y + 0.015, wall.z)
        cam.position.lerpVectors(baseEyeVec, scratchA, t)
        lookTarget.lerpVectors(baseTargetVec, scratchB, t)
        if (diveProgress >= 1) {
          diveState = '3d'
          diveProgress = 0
          onRequestEnter2D(currentSnapshot())
        }
      } else {
        cam.position.lerp(baseEyeVec, 1 - Math.exp(-dt * 11))
        lookTarget.lerp(baseTargetVec, 1 - Math.exp(-dt * 14))
      }
      cam.lookAt(lookTarget)
      return
    }
    const targetX = lerp(pos.x, HERO_PHOTO_ANCHOR.x + 0.35, 0.22)
    const targetY = pos.y + 0.22
    const targetZ = lerp(pos.z, HERO_PHOTO_ANCHOR.z - 0.12, 0.2)
    baseTargetVec.set(targetX, targetY, targetZ)
    const horiz = orbitDist * cos(orbitPitch)
    baseEyeVec.set(
      clamp(targetX + sin(orbitYaw) * horiz, -4.05, 4.05),
      clamp(targetY + orbitDist * sin(orbitPitch), SURFACE_Y + 0.27, 2.66),
      clamp(targetZ + cos(orbitYaw) * horiz, 4.58, 10.62),
    )

    if (snapActive) {
      const t = snapTimer
      if (t < 0.78) {
        const k = clamp(t / 0.55, 0, 1)
        const e = k * k * (3 - 2 * k)
        scratchA.set(POLAROID_ANCHOR.x - 0.18, SURFACE_Y + 0.42, POLAROID_ANCHOR.z + 0.36)
        scratchB.set(WALL_AC_ANCHOR.x, WALL_AC_ANCHOR.y - 0.08, WALL_AC_ANCHOR.z)
        cam.position.lerpVectors(baseEyeVec, scratchA, e)
        lookTarget.lerpVectors(baseTargetVec, scratchB, e)
      } else {
        const k = clamp((t - 0.78) / 1.2, 0, 1)
        const e = k * k * (3 - 2 * k)
        scratchA.set(
          lerp(POLAROID_ANCHOR.x - 0.18, HERO_PHOTO_ANCHOR.x + 0.32, e),
          lerp(SURFACE_Y + 0.58, SURFACE_Y + 0.92, e),
          lerp(POLAROID_ANCHOR.z + 0.55, HERO_PHOTO_ANCHOR.z + 0.96, e),
        )
        cam.position.lerp(scratchA, 1 - Math.exp(-dt * 8))
        if (flyingPolaroid && flyingPolaroid.visible) {
          lookTarget.lerp(flyingPolaroid.position, 1 - Math.exp(-dt * 9))
        } else {
          scratchB.set(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y, HERO_PHOTO_ANCHOR.z)
          lookTarget.lerp(scratchB, 1 - Math.exp(-dt * 9))
        }
      }
      cam.lookAt(lookTarget)
      return
    }

    if (selfieActive) {
      if (selfieChapterEntry) {
        const t = selfieTimer
        if (t < 0.8) {
          scratchA.set(selfieOrigin.x + 0.88, selfieOrigin.y + 0.56, selfieOrigin.z + 0.92)
          scratchB.set(selfieOrigin.x, selfieOrigin.y + 0.10, selfieOrigin.z - 0.04)
          const e = smooth(0, 0.32, t)
          cam.position.lerpVectors(baseEyeVec, scratchA, e)
          lookTarget.lerpVectors(baseTargetVec, scratchB, e)
        } else if (t < 2.35) {
          const k = clamp((t - 0.78) / 1.12, 0, 1)
          const e = k * k * (3 - 2 * k)
          scratchA.set(
            lerp(selfieOrigin.x + 0.88, selfieTarget.x + 0.82, e),
            lerp(selfieOrigin.y + 0.56, selfieTarget.y + 0.36, e),
            lerp(selfieOrigin.z + 0.92, selfieTarget.z + 0.92, e),
          )
          scratchB.set(
            lerp(selfieOrigin.x, selfieTarget.x, e),
            lerp(selfieOrigin.y + 0.10, selfieTarget.y, e),
            lerp(selfieOrigin.z - 0.04, selfieTarget.z, e),
          )
          cam.position.lerp(scratchA, 1 - Math.exp(-dt * 8.5))
          lookTarget.lerp(scratchB, 1 - Math.exp(-dt * 9.5))
        } else {
          const dk = clamp((t - 2.35) / 0.8, 0, 1)
          const e = dk * dk * dk * (dk * (dk * 6 - 15) + 10)
          scratchA.set(selfieTarget.x + 0.82, selfieTarget.y + 0.36, selfieTarget.z + 0.92)
          const fitDist = ARCHIVE.wall.h / (2 * Math.tan((cam.fov * PI) / 360))
          scratchB.set(selfieTarget.x, selfieTarget.y, selfieTarget.z + max(0.42, fitDist * 1.14))
          cam.position.lerpVectors(scratchA, scratchB, e)
          scratchA.copy(selfieTarget).z += 0.03
          scratchB.copy(selfieTarget).z += 0.03
          lookTarget.lerpVectors(scratchA, scratchB, e)
        }
        cam.lookAt(lookTarget)
        return
      }
      const t = selfieTimer
      if (t < 0.8) {
        scratchA.set(POLAROID_ANCHOR.x - 0.04, SURFACE_Y + 0.155, POLAROID_ANCHOR.z - 0.03)
        scratchB.set(SELFIE_SPOT_ANCHOR.x, SURFACE_Y + 0.125, SELFIE_SPOT_ANCHOR.z)
        const k = clamp(t / 0.32, 0, 1)
        const e = k * k * (3 - 2 * k)
        cam.position.lerpVectors(baseEyeVec, scratchA, e)
        lookTarget.lerpVectors(baseTargetVec, scratchB, e)
        cam.lookAt(lookTarget)
        return
      }
      if (t < 2.38) {
        const k = clamp((t - 0.8) / 1.24, 0, 1)
        const e = k * k * (3 - 2 * k)
        scratchA.set(lerp(1.18, -0.05, e), lerp(SURFACE_Y + 0.78, SURFACE_Y + 1.05, e), lerp(8.18, 8.38, e))
        scratchB.set(lerp(1.18, -0.06, e), SURFACE_Y + 0.04, lerp(7.02, 7.46, e))
        if (t < 0.88) {
          cam.position.copy(scratchA)
          lookTarget.copy(scratchB)
        } else {
          cam.position.lerp(scratchA, 1 - Math.exp(-dt * 8.5))
          lookTarget.lerp(scratchB, 1 - Math.exp(-dt * 9.5))
        }
        cam.lookAt(lookTarget)
        return
      }
      const dk = clamp((t - 2.38) / 0.67, 0, 1)
      const e = dk * dk * dk * (dk * (dk * 6 - 15) + 10)
      scratchA.set(-0.05, SURFACE_Y + 1.05, 8.38)
      const fitDist = HERO_PHOTO_ANCHOR.d / (2 * Math.tan((cam.fov * PI) / 360))
      scratchB.set(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y + max(0.32, fitDist * 0.96), HERO_PHOTO_ANCHOR.z - 0.002)
      cam.position.lerpVectors(scratchA, scratchB, e)
      scratchA.set(-0.06, SURFACE_Y + 0.04, 7.46)
      scratchB.set(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y, HERO_PHOTO_ANCHOR.z - 0.01)
      lookTarget.lerpVectors(scratchA, scratchB, e)
      cam.lookAt(lookTarget)
      return
    }

    if (diveState === 'entering2d') {
      diveProgress = clamp(diveProgress + 1.38 * dt, 0, 1)
      const k = diveProgress
      const e = k * k * k * (k * (k * 6 - 15) + 10)
      const fitDist = HERO_PHOTO_ANCHOR.d / (2 * Math.tan((cam.fov * PI) / 360))
      scratchA.set(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y + max(0.32, fitDist * 0.96), HERO_PHOTO_ANCHOR.z - 0.002)
      scratchB.set(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y, HERO_PHOTO_ANCHOR.z - 0.01)
      cam.position.lerpVectors(baseEyeVec, scratchA, e)
      lookTarget.lerpVectors(baseTargetVec, scratchB, e)
      cam.lookAt(lookTarget)
      if (diveProgress >= 1) {
        diveState = '3d'
        diveProgress = 0
        onRequestEnter2D(currentSnapshot())
      }
      return
    }

    cam.position.lerp(baseEyeVec, 1 - Math.exp(-dt * 12))
    lookTarget.lerp(baseTargetVec, 1 - Math.exp(-dt * 12))
    cam.lookAt(lookTarget)
  }

  function stepEp6Roam(dt: number): void {
    if (!ep6Actor) return
    const right =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
    const forward =
      Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'))
    const held = right !== 0 || forward !== 0
    if (held) {
      const mag = hypot(right, forward)
      const nr = right / mag
      const nf = forward / mag
      const wx = cos(ep6CamYaw) * nr - sin(ep6CamYaw) * nf
      const wz = -sin(ep6CamYaw) * nr - cos(ep6CamYaw) * nf
      ep6Heading = atan2(wx, wz)
      if (ep6Actor.isWaving()) ep6Actor.setWave(false)
    }

    const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight')
    ep6Drive = approach(ep6Drive, held ? 1 : 0, dt / (held ? 0.2 : 0.218))
    ep6RunBlend = approach(ep6RunBlend, held && shiftHeld ? 1 : 0, dt / 0.236)

    const dYaw = wrapAngle(ep6Heading - ep6Yaw)
    ep6Yaw = wrapAngle(ep6Yaw + clamp(dYaw, -dt * 17, dt * 17))
    const turnSlowdown = 1 - smooth(0.34, 1.72, abs(dYaw))
    const speed = EP6_WALK_SPEED + (EP6_RUN_SPEED - EP6_WALK_SPEED) * ep6RunBlend
    const desiredStep = ep6Drive * speed * dt * turnSlowdown

    const oldX = ep6Pos.x
    const oldZ = ep6Pos.z
    if (desiredStep > 0) {
      roomSlide(ep6Pos, sin(ep6Heading) * desiredStep, cos(ep6Heading) * desiredStep)
      if (chapter && ep6Pos.x > ARCHIVE.cabinet.minX - 0.27 && ep6Pos.x < ARCHIVE.cabinet.maxX + 0.27) {
        ep6Pos.z = max(ep6Pos.z, ARCHIVE.cabinet.maxZ + 0.28)
      }
      ep6Pos.y = roomGround(ep6Pos.x, ep6Pos.z)
    }

    const stepDist = hypot(ep6Pos.x - oldX, ep6Pos.z - oldZ)
    ep6LastDist = stepDist
    if (dt > 0) {
      const weightTarget = ep6Drive * clamp(stepDist / max(desiredStep, 1e-6), 0, 1)
      ep6MoveWeight = approach(ep6MoveWeight, weightTarget, dt / 0.12)
    }
    ep6Moving = ep6MoveWeight > 0.003 || stepDist > 1e-4
    const yawRate = wrapAngle(ep6Yaw - ep6PrevYaw) / max(1e-4, dt)
    ep6PrevYaw = ep6Yaw
    ep6LastYawRate = yawRate

    ep6Actor.root.position.copy(ep6Pos)
    ep6Actor.root.rotation.set(0, ep6Yaw, 0)
    ep6Actor.update(stepDist, ep6MoveWeight, ep6RunBlend, clock, dt, yawRate)

    const targetYGoal = clamp(1.02 + (1 - clamp((ep6CamDist - 0.72) / 1.4, 0, 1)) * 0.44, 0.96, 1.48)
    ep6TargetY = T.MathUtils.damp(ep6TargetY, targetYGoal, 8, dt)
    ep6LookVec.set(ep6Pos.x, ep6Pos.y + ep6TargetY, ep6Pos.z)
    const cp = cos(ep6CamPitch)
    ep6DirVec.set(sin(ep6CamYaw) * cp, sin(ep6CamPitch), cos(ep6CamYaw) * cp)
    let dist = clampCameraRay(
      ep6LookVec.x,
      ep6LookVec.y,
      ep6LookVec.z,
      ep6DirVec.x,
      ep6DirVec.y,
      ep6DirVec.z,
      ep6CamDist,
      0.18,
    )
    if (ep6DirVec.y < -1e-4) dist = min(dist, (0.14 - ep6LookVec.y) / ep6DirVec.y)
    if (ep6DirVec.y > 1e-4) dist = min(dist, (2.94 - ep6LookVec.y) / ep6DirVec.y)
    dist = max(0.45, dist)
    ep6SmoothDist = dist < ep6SmoothDist ? dist : T.MathUtils.damp(ep6SmoothDist, dist, 10, dt)
    cam.position.copy(ep6LookVec).addScaledVector(ep6DirVec, ep6SmoothDist)
    cam.lookAt(ep6LookVec)
  }

  function buildGpuPerfSnapshot(): GpuPerfSnapshot {
    renderer.getDrawingBufferSize(drawingBufSize)
    return {
      rendererRaw: gpuInfo.rendererRaw,
      rendererShort: gpuInfo.rendererShort,
      vendorRaw: gpuInfo.vendorRaw,
      isSoftware: gpuInfo.isSoftware,
      isIntegrated: gpuInfo.isIntegrated,
      igpuHint: gpuInfo.igpuHint,
      quality,
      qualityLabel: QUALITY_LABELS[quality],
      aoTaps: aoPass.aoTaps,
      msaaSamples: aoPass.samples,
      fps: measuredFps,
      frameMs: Number(measuredFrameMs.toFixed(1)),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      dpr: Number(renderer.getPixelRatio().toFixed(2)),
      resolutionScale: adaptiveGov.scale,
      adaptiveScaleEnabled: adaptiveGov.enabled && (!chapter || quality !== 2),
      physicalSize: [drawingBufSize.x, drawingBufSize.y],
      shadowPasses: light?.shadowPasses ?? 0,
      actorShadowPasses: light?.actorShadowPasses ?? 0,
    }
  }

  function getRuntimeInfo(): WhiteTideRuntimeInfo {
    const preset = EP6_EXPRESSION_PRESETS[ep6ExprIdx] ?? EP6_EXPRESSION_PRESETS[0]!
    return {
      ready: stageReady,
      loadMs,
      avatarMode,
      paletteIdx,
      paletteName: PALETTE_NAMES[paletteIdx] ?? '月蓝',
      glbLoaded,
      boneCount,
      springBoneCount: sBones.length,
      qClipCount,
      activeAnim: activeAnimQ,
      activeClipName: SYLVIA_Q_CLIP_BY_STATE[activeAnimQ].clipName,
      position: [Number(pos.x.toFixed(3)), Number(pos.y.toFixed(3)), Number(pos.z.toFixed(3))],
      yaw: Number(yaw.toFixed(3)),
      acAcquired,
      acSnapped,
      selfieCompleted,
      snapActive,
      selfieActive,
      printFxActive,
      printProgress: Number(printProgress.toFixed(3)),
      printPhaseLabel,
      nearbyTarget: getNearbyTarget(),
      ep6Loaded: ep6Actor !== null,
      ep6Tier,
      ep6Loading,
      ep6Waving: ep6Actor?.isWaving() ?? false,
      ep6ExpressionId: ep6Actor?.getExpression() ?? preset.id,
      ep6ExpressionLabel: preset.label,
      ep6Pos: [Number(ep6Pos.x.toFixed(3)), Number(ep6Pos.y.toFixed(3)), Number(ep6Pos.z.toFixed(3))],
      ep6DisposeCount,
      gpu: buildGpuPerfSnapshot(),
    }
  }

  // Input listeners for 3D stage (scoped to AbortController)
  window.addEventListener(
    'keydown',
    (e) => {
      if (!isActive || !stageReady || e.ctrlKey || e.metaKey || e.altKey) return
      const code = e.code
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          code,
        )
      ) {
        e.preventDefault()
      }
      keys.add(code)
      if (e.repeat) return

      if (code === 'KeyT') {
        void setAvatarMode(avatarMode === 'tabletop-q' ? 'ep6-full' : 'tabletop-q')
        return
      }
      if (code === 'KeyC') {
        const nextIdx = setPalette(paletteIdx + 1)
        store.dispatch({ type: 'isekai:toast', text: `白潮房间光线：${PALETTE_NAMES[nextIdx]}` })
        notifyPerfImmediate()
        return
      }
      if (code === 'KeyL') {
        const nextQ = setQuality(((quality + 1) % 3) as GpuQualityTier)
        store.dispatch({ type: 'isekai:toast', text: `GPU 画质档：${QUALITY_LABELS[nextQ]}` })
        notifyPerfImmediate()
        return
      }
      if (code === 'KeyO') {
        const on = aoPass.setOutline(!aoPass.outlineEnabled)
        store.dispatch({
          type: 'isekai:toast',
          text: on ? '柔和二次元描边：开启' : '柔和二次元描边：关闭',
        })
        return
      }

      if (avatarMode === 'ep6-full') {
        if (code === 'KeyE' && ep6Actor) {
          ep6Actor.setWave(!ep6Actor.isWaving())
          store.dispatch({
            type: 'isekai:toast',
            text: ep6Actor.isWaving() ? 'EP6 希尔薇娅：挥手致意中（Wave）' : 'EP6 希尔薇娅：收手待机',
          })
          notifyPerfImmediate()
        } else if (code === 'KeyB' && ep6Actor) {
          ep6ExprIdx = (ep6ExprIdx + 1) % EP6_EXPRESSION_PRESETS.length
          const preset = EP6_EXPRESSION_PRESETS[ep6ExprIdx]!
          ep6Actor.setExpression(preset.id)
          store.dispatch({ type: 'isekai:toast', text: `EP6 表情：${preset.label}` })
          notifyPerfImmediate()
        } else if (code === 'KeyG') {
          void switchEp6Tier()
        }
        return
      }

      // Q-Sylvia Tabletop controls
      if (chapter && diveState === '3d' && !printFxActive && !bossAmbushActive && !bossAmbushStarting) {
        if (chapter.erasing) {
          if (code === 'Escape' || code === 'KeyE') chapter.stopErasing()
          else if (code === 'Tab') {
            e.preventDefault()
            chapter.switchEraserZone()
          }
          return
        }
        if (code === 'Space') chapter.desk.jump()
        if (code === 'KeyK') chapter.rewind()
        if (code === 'KeyE') triggerInteraction()
        if (code === 'KeyB') {
          keys.clear()
          chapter.desk.retry()
          chapter.cameraReset = true
        }
        if (code === 'KeyF') chapter.cameraReset = true
        return
      }
      if (code === 'Space') {
        if (!snapActive && !selfieActive && !printFxActive && diveState === '3d' && onGround) {
          previewAnimQ = null
          vel.y = 1.68
          onGround = false
          setAnimQ('Jump')
        }
      } else if (code === 'KeyE') {
        triggerInteraction()
      }
    },
    { signal },
  )

  window.addEventListener(
    'keyup',
    (e) => {
      keys.delete(e.code)
    },
    { signal },
  )

  window.addEventListener(
    'blur',
    () => {
      keys.clear()
      dragging = false
      dragId = -1
      erasingPointerId = -1
    },
    { signal },
  )

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!isActive || diveState !== '3d' || snapActive || selfieActive || bossAmbushActive || bossAmbushStarting || printFxActive) return
      if (chapter && avatarMode === 'tabletop-q') {
        if (chapter.erasing && e.button === 0) {
          erasingPointerId = e.pointerId
          canvas.setPointerCapture(e.pointerId)
          if (raycastDeskInteract(e.clientX, e.clientY)) {
            chapter.scrubEraserTo(deskRayHit.x, deskRayHit.z, 0.016)
          }
          return
        }
        if (e.button === 2) {
          chapter.rewind()
          return
        }
        // Direct click on A / B / C desk magnet rail slots while on the desk (supports both lower B & upper C puzzles).
        if (e.button === 0 && !chapter.desk.atCabinet && chapter.progress.level < 2 && raycastDeskInteract(e.clientX, e.clientY)) {
          if (deskRayHit.z >= 6.94 && deskRayHit.z <= 7.16 && deskRayHit.x >= -0.34 && deskRayHit.x <= 0.70) {
            const clickedSlot = deskRayHit.x < 0.01 ? 'slot_a' : deskRayHit.x < 0.35 ? 'slot_b' : 'slot_c'
            chapter.selectMagnetSlot(clickedSlot)
            return
          }
        }
      }
      if (dragId !== -1) return
      dragId = e.pointerId
      dragX = e.clientX
      dragY = e.clientY
      dragging = true
      canvas.setPointerCapture(e.pointerId)
    },
    { signal },
  )

  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (chapter && chapter.erasing && e.pointerId === erasingPointerId) {
        if (raycastDeskInteract(e.clientX, e.clientY)) {
          chapter.scrubEraserTo(deskRayHit.x, deskRayHit.z, 0.016)
        }
        return
      }
      if (!dragging || e.pointerId !== dragId) return
      const dx = e.clientX - dragX
      const dy = e.clientY - dragY
      dragX = e.clientX
      dragY = e.clientY
      if (avatarMode === 'ep6-full') {
        ep6CamYaw -= dx * 0.0056
        ep6CamPitch = clamp(ep6CamPitch + dy * 0.0044, -0.35, 1.12)
      } else {
        if (chapter) chapter.cameraLocked = true
        orbitYaw -= dx * 0.0055
        orbitPitch = clamp(orbitPitch + dy * 0.0042, 0.24, 1.18)
      }
    },
    { signal },
  )

  const endDrag = (e: PointerEvent): void => {
    if (e.pointerId === erasingPointerId) {
      erasingPointerId = -1
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    }
    if (e.pointerId !== dragId) return
    dragging = false
    dragId = -1
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
  }
  canvas.addEventListener('pointerup', endDrag, { signal })
  canvas.addEventListener('pointercancel', endDrag, { signal })
  canvas.addEventListener('lostpointercapture', endDrag, { signal })

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!isActive || diveState !== '3d' || snapActive || selfieActive || printFxActive) return
      e.preventDefault()
      if (avatarMode === 'ep6-full') {
        ep6CamDist = clamp(ep6CamDist + clamp(e.deltaY, -200, 200) * 0.0038, 0.65, 4.2)
      } else {
        orbitDist = clamp(orbitDist * Math.exp(e.deltaY * 0.0007), 0.62, 2.35)
      }
    },
    { signal, passive: false },
  )

  // Async initialization of real WhiteTide room + Q-Sylvia GLB + BlueCloudPrintFX
  const ready = (async () => {
    const t0 = performance.now()
    const palRes = await fetch(resolveAsset(`${normalizedBase}assets/room/palettes.json`))
    if (!palRes.ok) throw new Error(`Failed to fetch room palettes (${palRes.status})`)
    const paletteData = (await palRes.json()) as RoomPalettes
    if (disposed) return

    light = lighting(renderer, scene, paletteData)
    light.setQuality(quality)
    const roomSource = {
      rawUrl: resolveAsset(`${normalizedBase}assets/room/surfaces.bin.gz`),
      layoutUrl: resolveAsset(`${normalizedBase}assets/room/surfaces.json`),
      shots: BEDROOM_MINI_SHOTS,
      buildOriginal: false,
    }
    const qGlbUrl = `${normalizedBase}assets/models/sylvia-q-ep4-web.glb`

    // Share one procedural crown() geometry across all 3 outdoor trees (foliage, sideTree, outsideTree).
    const sharedTreeBuilder = new Builder()
    crown(sharedTreeBuilder)
    const sharedFoliageGeo = sharedTreeBuilder.build(light.paintFoliage).geometry

    const [aptRes, loungeRes, gltf] = await Promise.all([
      room(light.paint, roomSource, {
        bedroom: light.paintBedroom,
        exterior: light.paintExterior,
        foliage: light.paintFoliage,
        sharedFoliageGeo,
      }),
      livingRoom(light.paint, {
        ...(chapter
          ? {
              moving: chapter.moving,
              clearZones: [
                [ARCHIVE.watchStand.x, ARCHIVE.watchStand.z, 0.30],
                [ARCHIVE.eraser.x, ARCHIVE.eraser.z, 0.14],
              ],
            }
          : {}),
        sharedFoliageGeo,
        materials: {
          living: light.paintLiving,
          exterior: light.paintExterior,
          foliage: light.paintFoliage,
        },
      }),
      new GLTFLoader().loadAsync(resolveAsset(qGlbUrl)),
    ])

    if (disposed) {
      sharedFoliageGeo.dispose()
      disposeObjectTree(aptRes.original)
      disposeObjectTree(aptRes.inside)
      disposeObjectTree(aptRes.exterior)
      disposeObjectTree(aptRes.decor)
      disposeObjectTree(aptRes.shell)
      disposeObjectTree(aptRes.foliage)
      disposeObjectTree(aptRes.sideTree)
      disposeObjectTree(loungeRes.root)
      disposeObjectTree(loungeRes.decor)
      disposeObjectTree(loungeRes.exterior)
      disposeObjectTree(gltf.scene)
      light.dispose()
      light = null
      return
    }

    apt = aptRes
    lounge = loungeRes
    lounge.setQuality(quality)
    apt.original.geometry.dispose()
    apt.decor.add(lounge.decor)
    apt.exterior.add(lounge.exterior)
    retWallMesh = returnWall(light.paintFront)
    scene.add(
      apt.shell,
      apt.inside,
      apt.decor,
      apt.exterior,
      apt.sideTree,
      apt.foliage,
      retWallMesh,
      lounge.root,
    )

    // Setup Q-Sylvia with idle Early-Z NPR material (swaps to printable cut shader only during printFX!)
    const model = gltf.scene
    model.name = 'Sylvia_Q_EP4_Web'
    const paintU = light.paint.uniforms
    const keyDirU = paintU.keyLight!.value as T.Vector3
    const keyColU = paintU.keyColor!.value as T.Vector3
    const fillColU = paintU.fillColor!.value as T.Vector3
    const maxAniso = renderer.capabilities.getMaxAnisotropy()

    const replacedMats = new Set<T.Material>()
    const reusedMaps = new Set<T.Texture>()
    model.traverse((o) => {
      if ((o as T.Bone).isBone) boneCount++
      if (!(o as T.Mesh).isMesh) return
      const m = o as T.Mesh
      m.frustumCulled = false
      m.renderOrder = 8
      const oldMats = Array.isArray(m.material) ? m.material : [m.material]
      const srcMat = oldMats[0]
      const srcMap = srcMat && 'map' in srcMat ? ((srcMat as T.MeshStandardMaterial).map ?? null) : null
      if (srcMap) reusedMaps.add(srcMap)
      for (const om of oldMats) {
        if (om) replacedMats.add(om)
      }
      const aoMask = resolveQSylviaAoMask(m.name, srcMat?.name ?? '')
      const idleMat = makeIdleSylviaNPRMaterial(
        srcMap,
        keyDirU,
        keyColU,
        fillColU,
        maxAniso,
        aoMask,
        printUniforms.uAoEnabled,
      )
      const printMat = makePrintableSylviaNPRMaterial(
        srcMap,
        keyDirU,
        keyColU,
        fillColU,
        maxAniso,
        printUniforms,
        aoMask,
        printUniforms.uAoEnabled,
      )
      const absorbMat = chapter
        ? makeAbsorbableSylviaNPRMaterial(
            srcMap,
            keyDirU,
            keyColU,
            fillColU,
            maxAniso,
            wallSelfieUniforms,
            aoMask,
          )
        : undefined
      sylviaQMaterials.push(absorbMat ? { mesh: m, idleMat, printMat, absorbMat } : { mesh: m, idleMat, printMat })
      m.material = idleMat
    })
    for (const oldMat of replacedMats) {
      for (const val of Object.values(oldMat as unknown as Record<string, unknown>)) {
        if (val instanceof T.Texture && !reusedMaps.has(val)) val.dispose()
      }
      oldMat.dispose()
    }

    // Construct BlueCloudPrintFX & chapter WallSelfieDirector BEFORE scaling so surface point-clouds sample unscaled mesh
    printFx = new BlueCloudPrintFX(model, FIGURINE_SCALE, printUniforms)
    printFx.group.visible = false
    printFx.setGhostClonesVisible(false)
    scene.add(printFx.group)

    if (chapter) {
      wallSelfie = new WallSelfieDirector(model, FIGURINE_SCALE, wallSelfieUniforms, keyDirU)
      scene.add(wallSelfie.group)
      bossAmbush = new BossAmbushDirector(wallSelfie.absorbParticles, wallSelfieUniforms)
      scene.add(bossAmbush.group)
    }

    model.scale.setScalar(FIGURINE_SCALE)
    model.position.copy(pos)
    model.rotation.set(0, yaw, 0)
    scene.add(model)
    sylviaQ = model
    rebuildShadowSkipList()

    if (chapter) deskLegs = createDeskLegs(model)
    mixerQ = new T.AnimationMixer(model)
    const clipByName = new Map(gltf.animations.map((c) => [c.name, c]))
    qClipCount = gltf.animations.length
    for (const spec of SYLVIA_Q_CLIPS) {
      const clip = clipByName.get(spec.clipName) ?? clipByName.get(spec.state)
      if (!clip) continue
      const act = mixerQ.clipAction(clip)
      act.setLoop(spec.loop ? T.LoopRepeat : T.LoopOnce, spec.loop ? Infinity : 1)
      act.clampWhenFinished = !spec.loop
      actionsQ.set(spec.state, act)
    }
    setAnimQ('Idle', true)
    mixerQ.update(0.01)

    for (let i = 0; i < SPRING_DEFS.length; i++) {
      const [name, stiff, damp, gain] = SPRING_DEFS[i]!
      const b = model.getObjectByName(name) as T.Bone | null
      if (!b) continue
      sBones.push(b)
      sNames.push(name)
      sMixerQuat.push(b.quaternion.clone())
      sDirty.push(false)
      sStiff.push(stiff)
      sDamp.push(damp)
      sGain.push(gain)
      sPhase.push(i * 0.67)
      angX.push(0)
      velX.push(0)
      angZ.push(0)
      velZ.push(0)
      sKind.push(name.startsWith('Curl') ? 'curl' : name.startsWith('Ribbon') ? 'ribbon' : 'hair')
      sSide.push(name.endsWith('_L') ? 1 : name.endsWith('_R') ? -1 : 0)
    }
    headBone = model.getObjectByName('Head') as T.Bone | null
    selfieCameraHandBone = model.getObjectByName('Hand_R') as T.Bone | null
    glbLoaded = true

    buildStoryProps()
    setPalette(paletteIdx)
    applyRendererSizing()
    snapQCameraImmediate()

    const compileScene = async (): Promise<void> => {
      // Three keys shaders by output color space. Warm the actual draw target.
      const previous = renderer.getRenderTarget()
      renderer.setRenderTarget(aoPass.rt)
      try {
        await renderer.compileAsync(scene, cam).catch(() => renderer.compile(scene, cam))
      } finally {
        renderer.setRenderTarget(previous)
      }
    }
    // Pre-compile printable, absorbable (chapter) and idle Q-Sylvia materials at boot to prevent first-use hitch
    setSylviaQMaterialMode('print')
    await compileScene()
    if (disposed) return
    if (chapter) {
      setSylviaQMaterialMode('absorb')
      await compileScene()
      if (disposed) return
    }
    setSylviaQMaterialMode('idle')
    await compileScene()
    if (disposed) return

    loadMs = Math.round(performance.now() - t0)
    stageReady = true
    if (onRefresh2DPhoto(0.016, false)) {
      mark2DDirty()
    }
    if (isActive && light && apt) {
      light.draw(cam, clock, pos, false, true, 15, apt.exterior, apt.decor, false, aoPass.rt, false, {
        shadowSkip: shadowSkipList,
      })
      aoPass.resolve()
    }
  })()

  function resetLocal(): void {
    keys.clear()
    dragging = false
    dragId = -1
    avatarMode = 'tabletop-q'
    if (ep6Actor) {
      ep6Actor.root.visible = false
      ep6Actor.setWave(false)
      ep6Actor.setExpression('default')
    }
    ep6ExprIdx = 0
    ep6Pos.set(EP6_INITIAL.x, roomGround(EP6_INITIAL.x, EP6_INITIAL.z), EP6_INITIAL.z)
    ep6Yaw = EP6_INITIAL.yaw
    ep6CamYaw = EP6_INITIAL.camYaw
    ep6CamPitch = EP6_INITIAL.camPitch
    ep6CamDist = ep6SmoothDist = EP6_INITIAL.dist
    resetEp6LocomotionState()

    pos.set(SYLVIA_INITIAL.x, SYLVIA_INITIAL.y, SYLVIA_INITIAL.z)
    vel.set(0, 0, 0)
    yaw = SYLVIA_INITIAL.yaw
    prevYawQ = yaw
    onGround = true
    interactTimer = 0
    previewAnimQ = null
    resetQMotionMachineState(qMotionState)
    qStridePhase = qGaitBlend = qGaitPitch = qGaitRoll = qGaitBob = 0
    restorePrePostBlendQ()
    for (let i = 0; i < angX.length; i++) {
      angX[i] = 0
      velX[i] = 0
      angZ[i] = 0
      velZ[i] = 0
    }
    hasHeadPrev = false
    resetTableOrbit()
    if (chapter) {
      chapter.reset()
      pos.copy(chapter.desk.pos)
    }

    acAcquired = Boolean(chapter?.progress.remote)
    acSnapped = Boolean(chapter?.progress.remote)
    selfieCompleted = false
    currentSeason = 'autumn'
    collectedLeaves = 0
    snapActive = false
    snapTimer = 0
    selfieActive = false
    selfieTimer = 0
    selfieChapterEntry = false
    diveState = '3d'
    diveProgress = 0

    stopPrintFxState()
    if (wallSelfie) {
      wallSelfie.reset()
      options.onWallSelfieBanner?.('')
    }
    if (bossAmbush) {
      bossAmbush.reset()
    }
    bossAmbushActive = false
    bossAmbushStarting = false
    setSylviaQMaterialMode('idle')
    erasingPointerId = -1
    if (remoteGroup) remoteGroup.visible = !acAcquired
    if (carriedRemoteCharm) carriedRemoteCharm.visible = false
    if (flyingPolaroid) flyingPolaroid.visible = false
    if (selfiePrintMesh) selfiePrintMesh.visible = false
    resetSelfieSeam()
    if (selfieCameraGroup) selfieCameraGroup.visible = false
    setSelfieCameraFlash(0)
    setSelfieCameraViewfinder(0)
    if (polaroidFlashLight) (polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = 0
    if (contactShadow) contactShadow.visible = true
    if (sylviaQ) {
      sylviaQ.visible = true
      sylviaQ.position.copy(pos)
      sylviaQ.rotation.set(0, yaw, 0)
    }
    setAnimQ('Idle', true)
    refreshWallACLed()
    refreshHeroCaption()
    onSnapPhase('idle', 0)
    applyRendererSizing()
    snapQCameraImmediate()
    light?.invalidateActorShadow()
    updatePrompt()
  }

  return {
    ready,
    getRuntimeInfo,
    setAvatarMode,
    toggleAvatarMode: () => setAvatarMode(avatarMode === 'tabletop-q' ? 'ep6-full' : 'tabletop-q'),
    toggleEp6Wave() {
      if (!ep6Actor || avatarMode !== 'ep6-full') return false
      ep6Actor.setWave(!ep6Actor.isWaving())
      return ep6Actor.isWaving()
    },
    cycleEp6Expression() {
      if (!ep6Actor || avatarMode !== 'ep6-full') return null
      ep6ExprIdx = (ep6ExprIdx + 1) % EP6_EXPRESSION_PRESETS.length
      const preset = EP6_EXPRESSION_PRESETS[ep6ExprIdx]!
      ep6Actor.setExpression(preset.id)
      return preset.label
    },
    switchEp6Tier,
    cycleQuality: () => setQuality(((quality + 1) % 3) as GpuQualityTier),
    setQuality,
    setAdaptiveScale,
    cyclePalette: () => setPalette(paletteIdx + 1),
    setOutline: (enabled: boolean) => aoPass.setOutline(enabled),
    toggleOutline: () => aoPass.setOutline(!aoPass.outlineEnabled),
    triggerInteraction,
    previewQAnim,
    isTransitionBusy: () => printFxActive || snapActive || selfieActive || bossAmbushActive || bossAmbushStarting || diveState !== '3d',
    mark2DDirty,
    resetLocal,
    renderChapterEcho(dt: number) {
      if (!stageReady || !light || !apt || !chapter) return
      const step = clamp(dt, 0, 0.05)
      clock += step
      chapter.desk.update(step, 0, 0, false, false)
      chapter.updateView(step)
      if (wallSelfie && wallSelfie.stuckOnWall) wallSelfie.polaroid.stickDrainedOnWall()
      if (sylviaQ) sylviaQ.visible = false
      if (contactShadow) contactShadow.visible = false
      if (carriedRemoteCharm) carriedRemoteCharm.visible = false
      chapter.camera(cam.position, lookTarget, orbitYaw, orbitPitch, orbitDist)
      cam.lookAt(lookTarget)
      light.draw(cam, clock, pos, false, true, 15, apt.exterior, apt.decor, false, aoPass.rt, false, {
        shadowSkip: shadowSkipList,
      })
      aoPass.resolve()
    },
    skipChapterSelfie() {
      if (chapter && bossAmbush && bossAmbushActive && sylviaQ) {
        bossAmbush.skip(sylviaQ, contactShadow, bossAmbushCallbacks)
        return true
      }
      if (!chapter || !wallSelfie || !wallSelfie.active || !sylviaQ) return false
      wallSelfie.skip(cam.position, renderer, scene, sylviaQ, contactShadow, wallSelfieCallbacks)
      return true
    },
    enter(state) {
      isActive = true
      keys.clear()
      dragging = false
      dragId = -1

      const snap = readIntegrationSnapshot(state)
      currentSeason = snap.season
      collectedLeaves = snap.leaves
      if (snap.remotePicked && !acAcquired) {
        acAcquired = true
        if (remoteGroup) remoteGroup.visible = false
        refreshWallACLed()
      }
      if (snap.acUnlocked && !acSnapped) {
        acAcquired = true
        acSnapped = true
        if (remoteGroup) remoteGroup.visible = false
        refreshWallACLed()
      }
      if (snap.selfieCompleted) {
        selfieCompleted = true
      }
      refreshHeroCaption()

      // Keep empty 01 Selfie Polaroid resting beside live 2D photo after returning from 2D
      if (selfieCompleted && selfiePrintMesh && selfiePrintTex) {
        const c = selfiePrintTex.image as HTMLCanvasElement
        drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, null, true, 1)
        selfiePrintTex.needsUpdate = true
        selfiePrintMesh.visible = true
        selfiePrintMesh.position.set(SELFIE_PRINT_REST.x, SELFIE_PRINT_REST.y, SELFIE_PRINT_REST.z)
        selfiePrintMesh.rotation.set(-PI / 2, 0, 0.04)
        selfiePrintMesh.scale.setScalar(1)
      }

      const pending = consumePendingPrintFx(store)
      if (pending.shouldPlay) {
        if (chapter) {
          chapter.desk.place('cabinet')
          chapter.dive = 0
          resetTableOrbit()
        }
        // Ensure Q-Sylvia tabletop mode for 2D -> 3D Blue-Cloud Print transition
        avatarMode = 'tabletop-q'
        recordAvatarMode(store, 'tabletop-q')
        if (ep6Actor) ep6Actor.root.visible = false
        printFxActive = true
        setSylviaQPrintMaterial(true)
        printDuration = pending.duration
        printCountRef = pending.count
        printProgress = 0.01
        printPhaseLabel = resolvePrintPhaseLabel(printProgress)
        pos.copy(printAnchor)
        vel.set(0, 0, 0)
        onGround = true
        yaw = 0.12
        if (sylviaQ) {
          sylviaQ.visible = true
          sylviaQ.position.copy(pos)
          sylviaQ.rotation.set(0, yaw, 0)
        }
        if (contactShadow) contactShadow.visible = false
        if (carriedRemoteCharm) carriedRemoteCharm.visible = false
        previewAnimQ = null
        resetQMotionMachineState(qMotionState)
        restorePrePostBlendQ()
        setAnimQ('Idle', true)
        sfx.playPrintStart(printDuration)
        onPrintStatusChange({ active: true, progress: printProgress, label: printPhaseLabel })
        if (onRefresh2DPhoto(0.016, true) && live2DTexture) {
          live2DTexture.needsUpdate = true
        }
      } else {
        const saved = state.snapshots.reality_3d
        if (saved && avatarMode === 'tabletop-q') {
          const sx = saved.position[0]
          const sz = saved.position[2] ?? SYLVIA_INITIAL.z
          const groundY = getTabletopGroundY(sx, sz)
          pos.set(sx, max(saved.position[1], groundY), sz)
          yaw = saved.facing
          onGround = pos.y <= groundY + 0.001
        }
        stopPrintFxState()
    if (wallSelfie) {
      wallSelfie.reset()
      options.onWallSelfieBanner?.('')
    }
    if (bossAmbush) {
      bossAmbush.reset()
    }
    bossAmbushActive = false
    bossAmbushStarting = false
    setSylviaQMaterialMode('idle')
    erasingPointerId = -1
        if (contactShadow) contactShadow.visible = avatarMode === 'tabletop-q'
        if (carriedRemoteCharm) carriedRemoteCharm.visible = avatarMode === 'tabletop-q' && acAcquired
        if (avatarMode === 'ep6-full') snapEp6CameraImmediate()
        else snapQCameraImmediate()
        if (onRefresh2DPhoto(0.016, false) && live2DTexture) {
          live2DTexture.needsUpdate = true
        }
      }

      applyRendererSizing()
      light?.invalidateActorShadow()
      updatePrompt()
    },
    exit() {
      isActive = false
      chapter?.desk.clearTransient()
      keys.clear()
      dragging = false
      dragId = -1
      snapActive = false
      selfieActive = false
      selfieChapterEntry = false
      resetSelfieSeam()
      if (selfieCameraGroup) selfieCameraGroup.visible = false
      setSelfieCameraFlash(0)
      setSelfieCameraViewfinder(0)
      diveState = '3d'
      onSnapPhase('idle', 0)
      if (printFxActive) {
        stopPrintFxState()
    if (wallSelfie) {
      wallSelfie.reset()
      options.onWallSelfieBanner?.('')
    }
    if (bossAmbush) {
      bossAmbush.reset()
    }
    bossAmbushActive = false
    bossAmbushStarting = false
    setSylviaQMaterialMode('idle')
    erasingPointerId = -1
      }
      if (activePrompt !== null) {
        activePrompt = null
        onPromptChange(null)
      }
    },
    resize({ width, height }: Viewport) {
      viewportW = width
      viewportH = height
      applyRendererSizing()
    },
    update({ dt }: Frame) {
      if (!isActive || !stageReady || !light || !apt) return
      const step = clamp(dt, 0, 0.05)
      clock += step
      live2DTimer += step

      if (storeSnapDirty) {
        storeSnapDirty = false
        if (chapter) refreshWallACLed()
        const snap = readIntegrationSnapshot(store.read.getState())
        if (snap.season !== currentSeason || snap.leaves !== collectedLeaves || snap.acUnlocked !== acSnapped) {
          currentSeason = snap.season
          collectedLeaves = snap.leaves
          if (snap.acUnlocked && !acSnapped) {
            acAcquired = true
            acSnapped = true
            if (remoteGroup) remoteGroup.visible = false
            refreshWallACLed()
          }
          refreshHeroCaption()
          if (onRefresh2DPhoto(0.016, printFxActive) && live2DTexture) {
            live2DTexture.needsUpdate = true
          }
          live2DTimer = 0
        }
      }

      // Gently refresh compact 512x288 live 2D photo (60 Hz during eraser scrubbing, ~12 Hz printing, ~6 Hz idle)
      const photoInterval = chapter?.erasing ? 0.016 : printFxActive ? 0.085 : 0.165
      if (live2DTimer >= photoInterval) {
        let shouldRefreshPhoto = true
        if (avatarMode === 'ep6-full' && !printFxActive) {
          const focus = chapter?.focus ?? heroPhotoCenter
          if (ep6Pos.z <= 4.2 || cam.position.distanceToSquared(focus) > 28) {
            shouldRefreshPhoto = false
          } else {
            cam.getWorldDirection(camForwardVec)
            toPhotoVec.subVectors(focus, cam.position).normalize()
            shouldRefreshPhoto = camForwardVec.dot(toPhotoVec) > 0.2
          }
        }
        if (shouldRefreshPhoto) {
          live2DTimer = 0
          if (onRefresh2DPhoto(photoInterval * 0.5, printFxActive) && live2DTexture) {
            live2DTexture.needsUpdate = true
          }
        } else {
          live2DTimer = photoInterval
        }
      }

      updateAnimatedProps(step)

      if (printFxActive && sylviaQ) {
        if (chapter) {
          chapter.desk.update(step, 0, 0, false, false)
          chapter.updateView(step)
        }
        printProgress = clamp(printProgress + step / printDuration, 0, 1)
        printPhaseLabel = resolvePrintPhaseLabel(printProgress)

        sylviaQ.visible = true
        sylviaQ.position.copy(printAnchor)
        sylviaQ.rotation.set(0, yaw, 0)
        restorePrePostBlendQ()
        if (mixerQ) mixerQ.update(step)

        let cutY = 0
        if (printFx) {
          cutY = printFx.apply(printProgress, clock, printAnchor, yaw).cutY
        }
        evaluatePrintCamera(printProgress, cutY)
        onPrintStatusChange({ active: true, progress: printProgress, label: printPhaseLabel })

        if (printProgress >= 1) {
          printFxActive = false
          setSylviaQPrintMaterial(false)
          if (printFx) printFx.apply(1, clock, printAnchor, yaw)
          if (contactShadow) {
            const groundY = chapter?.desk.shadowY ?? getTabletopGroundY(pos.x, pos.z)
            contactShadow.visible = true
            contactShadow.position.set(pos.x, groundY + 0.004, pos.z)
            contactShadow.scale.setScalar(1)
          }
          if (carriedRemoteCharm) carriedRemoteCharm.visible = acAcquired
          orbitYaw = 0.24
          orbitPitch = 0.36
          orbitDist = 1.12
          if (chapter) resetTableOrbit()
          impulseSpringWakeup()
          sfx.playPrintComplete()
          printPhaseLabel = '成型完成 · 3D 自由移动'
          onPrintStatusChange({ active: false, progress: 1, label: '' })
          store.dispatch({ type: 'isekai:print-completed', count: printCountRef })
          store.dispatch({
            type: 'isekai:toast',
            text: chapter
              ? (chapter.progress.terminalPrinted ? '终端打印完成 · 可登墙取下轮廓蓝图。' : '已打印回接纸台。')
              : `蓝光云图打印成型完成（第 ${printCountRef} 次 · ${printDuration.toFixed(1)}s）！已恢复 3D 桌面控制`,
          })
          updatePrompt()
        }

        light.draw(cam, clock, pos, false, true, 15, apt.exterior, apt.decor, false, aoPass.rt, false, {
          shadowSkip: shadowSkipList,
        })
        aoPass.resolve()
      } else if (avatarMode === 'ep6-full' && ep6Actor) {
        if (chapter) {
          // Keep the hidden figurine grounded on its moving support.
          chapter.desk.update(step, 0, 0, false)
          chapter.updateView(step)
        }
        stepEp6Roam(step)
        const dynamicShadow = quality >= 1
        light.draw(
          cam,
          clock,
          ep6Pos,
          true,
          true,
          15,
          apt.exterior,
          apt.decor,
          ep6MoveWeight > 0.003 || ep6LastDist > 1e-4 || abs(ep6LastYawRate) > 0.05 || ep6Actor.isWaveActive(),
          aoPass.rt,
          dynamicShadow,
          {
            actorRoot: ep6Actor.root,
            shadowSkip: shadowSkipList,
          },
        )
        aoPass.resolve()
      } else if (sylviaQ) {
        stepTabletopMovement(step)
        chapter?.updateView(step)
        stepSnapSequence(step)
        stepSelfieSequence(step)

        const inCutscene = snapActive || selfieActive || bossAmbushActive || bossAmbushStarting || (chapter?.erasing ?? false)
        sylviaQ.position.set(pos.x, pos.y + (inCutscene ? 0 : qGaitBob), pos.z)
        sylviaQ.rotation.order = 'YXZ'
        sylviaQ.rotation.set(inCutscene ? 0 : qGaitPitch, yaw, inCutscene ? 0 : qGaitRoll)
        if (contactShadow) {
          const groundY = chapter?.desk.shadowY ?? getTabletopGroundY(pos.x, pos.z)
          const contact = chapter && pos.z > TABLETOP_BOUNDS.minZ ? max(groundY, SURFACE_Y + 0.029) : groundY
          contactShadow.position.set(pos.x, contact + 0.004, pos.z)
          contactShadow.scale.setScalar(clamp(1 - max(0, pos.y - groundY) * 1.4, chapter ? 0.65 : 0.45, 1))
        }
        restorePrePostBlendQ()
        wallSelfie?.restorePreBlend()
        if (mixerQ) mixerQ.update(step)
        if (!inCutscene && deskLegs && qGaitBlend > 0.005 && !previewAnimQ) {
          deskLegs.pose(qStridePhase, activeAnimQ === 'Run', qGaitBlend, qGaitPitch, qGaitBob)
        }
        if (chapter && bossAmbush && bossAmbushActive) {
          bossAmbush.step(
            step,
            clock,
            cam.position,
            renderer,
            scene,
            sylviaQ,
            contactShadow,
            bossAmbushCallbacks,
          )
          // step() can finish the ambush and hand control back to roaming in this frame.
          chapter.dive = bossAmbush.active ? bossAmbush.lastDive : 0
          if (bossAmbush.active) {
            bossAmbush.evaluateCamera(cam.fov, cam.aspect, cam.position, lookTarget)
            cam.lookAt(lookTarget)
          }
        } else if (chapter && wallSelfie && selfieActive && selfieChapterEntry) {
          wallSelfie.step(
            step,
            clock,
            renderer.getPixelRatio(),
            cam.position,
            renderer,
            scene,
            sylviaQ,
            contactShadow,
            wallSelfieCallbacks,
          )
          chapter.dive = wallSelfie.lastDive
          if (wallSelfie.active) {
            wallSelfie.evaluateCamera(cam.fov, cam.aspect, cam.position, lookTarget)
            cam.lookAt(lookTarget)
          }
        } else {
          if (chapter && wallSelfie && wallSelfie.stuckOnWall) {
            wallSelfie.polaroid.stickDrainedOnWall()
          }
          stepSpringsQ(step)
          updateTabletopCamera(step)
        }
        updatePrompt()

        light.draw(cam, clock, pos, false, true, 15, apt.exterior, apt.decor, false, aoPass.rt, false, {
          shadowSkip: shadowSkipList,
        })
        aoPass.resolve()

        // Capture real 3D selfie directly from resolved WebGL2 framebuffer at viewfinder lock!
        chapter?.project(cam)
        if (selfieActive && selfieCapturePending && selfieTimer >= 0.48 && sylviaQ.visible) {
          selfieCapturePending = false
          const bctx = capturedSelfieBuffer.getContext('2d')!
          const cw = canvas.width
          const ch = canvas.height
          const sz = min(cw, ch) * 0.82
          bctx.drawImage(canvas, (cw - sz) * 0.5, (ch - sz) * 0.46, sz, sz, 0, 0, 256, 256)
        }
      }

      // Smooth adaptive resolution scaling governor (only during steady-state gameplay)
      if (!printFxActive && !snapActive && !selfieActive && diveState === '3d') {
        if ((!chapter || quality !== 2) && adaptiveGov.sample(dt, quality)) {
          applyRendererSizing()
        }
      }

      // Rolling GPU FPS / frame-time telemetry
      if (dt > 0) {
        perfFrames++
        perfElapsed += dt
        if (perfElapsed >= 0.35) {
          measuredFps = Math.round(perfFrames / perfElapsed)
          measuredFrameMs = (perfElapsed / perfFrames) * 1000
          perfFrames = 0
          perfElapsed = 0
          onPerfUpdate?.(buildGpuPerfSnapshot(), getRuntimeInfo())
        }
      }
    },
    dispose() {
      disposed = true
      isActive = false
      ac.abort()
      if (mixerQ) {
        mixerQ.stopAllAction()
        if (sylviaQ) mixerQ.uncacheRoot(sylviaQ)
        mixerQ = null
      }
      if (ep6Actor) {
        scene.remove(ep6Actor.root)
        ep6Actor.dispose()
        ep6Actor = null
      }
      const seen = new Set<object>()
      if (printFx) {
        scene.remove(printFx.group)
        disposeObjectTree(printFx.group, seen)
        printFx = null
      }
      if (bossAmbush) {
        scene.remove(bossAmbush.group)
        bossAmbush.dispose()
        disposeObjectTree(bossAmbush.group, seen)
        bossAmbush = null
      }
      if (wallSelfie) {
        scene.remove(wallSelfie.group)
        wallSelfie.dispose()
        disposeObjectTree(wallSelfie.group, seen)
        wallSelfie = null
      }
      for (const entry of sylviaQMaterials) {
        if (!seen.has(entry.idleMat)) {
          seen.add(entry.idleMat)
          entry.idleMat.dispose()
        }
        if (!seen.has(entry.printMat)) {
          seen.add(entry.printMat)
          entry.printMat.dispose()
        }
        if (entry.absorbMat && !seen.has(entry.absorbMat)) {
          seen.add(entry.absorbMat)
          entry.absorbMat.dispose()
        }
      }
      sylviaQMaterials.length = 0
      if (sylviaQ) {
        scene.remove(sylviaQ)
        disposeObjectTree(sylviaQ, seen)
        sylviaQ = null
      }
      if (retWallMesh) {
        scene.remove(retWallMesh)
        disposeObjectTree(retWallMesh, seen)
        retWallMesh = null
      }
      if (lounge) {
        scene.remove(lounge.root)
        disposeObjectTree(lounge.root, seen)
        disposeObjectTree(lounge.decor, seen)
        disposeObjectTree(lounge.exterior, seen)
        lounge = null
      }
      if (apt) {
        scene.remove(apt.shell, apt.inside, apt.decor, apt.exterior, apt.sideTree, apt.foliage)
        disposeObjectTree(apt.shell, seen)
        disposeObjectTree(apt.inside, seen)
        disposeObjectTree(apt.decor, seen)
        disposeObjectTree(apt.exterior, seen)
        disposeObjectTree(apt.sideTree, seen)
        disposeObjectTree(apt.foliage, seen)
        apt = null
      }
      if (live2DTexture && !seen.has(live2DTexture)) {
        seen.add(live2DTexture)
        live2DTexture.dispose()
      }
      aoPass.dispose()
      light?.dispose()
      light = null
      renderer.dispose()
    },
  }
}
