import './style.css'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { lighting, LIP } from '../../../experiments/modern-room/roomLight.ts'
import { room } from '../../../experiments/modern-room/apartment.ts'
import { livingRoom } from '../../../experiments/modern-room/living-room.ts'
import { returnWall } from '../../../experiments/modern-room/walk-decor.ts'
import { Builder, crown } from '../../../experiments/modern-room/forms.ts'
import {
  SeasonRenderer2D,
  type Render2DOptions,
} from '../../../experiments/season-ac-demo/renderer2d.ts'
import type { GpuQualityTier } from '../../bridge/integration.ts'
import {
  createGpuAoPass,
  detectHardwareGpu,
  PRESERVE_AO_NORMAL_BLEND,
} from '../../world3d/gpu-ao.ts'
import { SYLVIA_Q_CLIPS, isQSpringBoneClipDriven } from '../../world3d/sylvia-q.ts'
import {
  COURSE_STEP,
  createSeasonSimulation,
  stepSeasonSimulation,
  switchSeason,
  type SeasonId,
  type SeasonInput,
} from '../../world2d/season-course.ts'
import {
  BEDROOM_MINI_SHOTS,
  loadAssets2D,
  loadRoomPalettes,
  resolveAsset,
  SELFIE_ASSET_PATHS,
} from './assets.ts'
import { SelfieSoundKit } from './sound.ts'
import { QSylviaSelfiePoseController } from './pose-ik.ts'
import { MiniatureSelfieCamera } from './mini-camera.ts'
import {
  createAbsorbUniforms,
  makeAbsorbableSylviaNPRMaterial,
  resolveQSylviaAoMask,
  SeamBridgeVFX,
  SelfieAbsorbParticles,
} from './absorb-vfx.ts'
import { SelfiePolaroidCard } from './polaroid.ts'
import {
  evaluateCinemaCamera,
  evaluateSelfieFrame,
  FIGURINE_SCALE,
  HERO_PHOTO,
  PHASE_LIST,
  SELFIE_STICK_TARGET,
  SELFIE_TIMELINE,
  SURFACE_Y,
  SYLVIA_STAND,
} from './timeline.ts'

const PI = Math.PI
const clamp = T.MathUtils.clamp
const PALETTE_NAMES = ['青瓷', '琥珀', '月蓝', '蔷薇'] as const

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

function makeCanvasTex(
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

function makeUnlitDisplayMat(map: T.Texture, opacity = 1, transparent = false): T.ShaderMaterial {
  map.colorSpace = T.NoColorSpace
  return new T.ShaderMaterial({
    transparent,
    depthWrite: !transparent,
    side: T.DoubleSide,
    ...(transparent ? PRESERVE_AO_NORMAL_BLEND : {}),
    uniforms: {
      map: { value: map },
      opacity: { value: opacity },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform sampler2D map; uniform float opacity; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * opacity); }',
  })
}

// DOM elements
const canvas3d = document.querySelector<HTMLCanvasElement>('#canvas3d')!
const canvas2d = document.querySelector<HTMLCanvasElement>('#canvas2d')!
const shutterFlashEl = document.querySelector<HTMLElement>('#shutterFlash')!
const bootOverlay = document.querySelector<HTMLElement>('#bootOverlay')!
const bootSub = document.querySelector<HTMLElement>('#bootSub')!
const modeBadge = document.querySelector<HTMLElement>('#modeBadge')!
const phaseTitle = document.querySelector<HTMLElement>('#phaseTitle')!
const phaseDetail = document.querySelector<HTMLElement>('#phaseDetail')!
const phaseRail = document.querySelector<HTMLElement>('#phaseRail')!
const timeScrubber = document.querySelector<HTMLInputElement>('#timeScrubber')!
const timeReadout = document.querySelector<HTMLElement>('#timeReadout')!
const btnReplay = document.querySelector<HTMLButtonElement>('#btnReplay')!
const btnPause = document.querySelector<HTMLButtonElement>('#btnPause')!
const btnCamera = document.querySelector<HTMLButtonElement>('#btnCamera')!
const btnPalette = document.querySelector<HTMLButtonElement>('#btnPalette')!
const btnMute = document.querySelector<HTMLButtonElement>('#btnMute')!
const hint2d = document.querySelector<HTMLElement>('#hint2d')!

const params = new URLSearchParams(location.search)
const probeMode = params.has('probe')
const probeClean = params.has('clean')
const probeAtParam = params.get('at')
if (probeClean) document.body.classList.add('probe-clean')

const phaseButtons: HTMLButtonElement[] = []
for (const p of PHASE_LIST) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'phase-btn'
  b.innerHTML = `<b>0${p.index + 1}</b><span>${p.label}</span>`
  b.title = p.detail
  b.addEventListener('click', () => {
    sound.enable()
    seekTo(p.start + 0.02)
  })
  phaseRail.append(b)
  phaseButtons.push(b)
}

const sound = new SelfieSoundKit()

// WebGL2 Renderer (opaque, NoToneMapping — exact WhiteTide display sRGB pipeline)
const gl2 = canvas3d.getContext('webgl2', {
  alpha: false,
  antialias: true,
  depth: true,
  stencil: false,
  premultipliedAlpha: false,
  preserveDrawingBuffer: probeMode,
  powerPreference: 'high-performance',
})
const renderer = new T.WebGLRenderer({
  canvas: canvas3d,
  ...(gl2 ? { context: gl2 } : {}),
  antialias: true,
  alpha: false,
  premultipliedAlpha: false,
  preserveDrawingBuffer: probeMode,
  powerPreference: 'high-performance',
  stencil: false,
})
renderer.shadowMap.enabled = false
renderer.toneMapping = T.NoToneMapping

const gpuInfo = detectHardwareGpu(renderer)
const quality: GpuQualityTier = gpuInfo.isSoftware ? 0 : (Math.min(1, gpuInfo.recommendedQuality) as GpuQualityTier)
const scene = new T.Scene()
const cam = new T.PerspectiveCamera(40, 16 / 9, 0.015, 220)
const aoPass = createGpuAoPass(renderer, cam)

// Live 2D Season Cloister (shared sim feeding BOTH the 3D tabletop hero photo AND the full-screen 2D canvas!)
const sim2D = createSeasonSimulation({ style: 0, acUnlocked: true })
const photo2DCanvas = document.createElement('canvas')
photo2DCanvas.width = 512
photo2DCanvas.height = 288
const photo2DRenderer = new SeasonRenderer2D(photo2DCanvas)
const full2DRenderer = new SeasonRenderer2D(canvas2d)

// Runtime state
let timelineTime = 0
let paused = false
let freeCamera = false
let paletteIdx = 2 // 月蓝 (Moonlit Blue)
let ready = false
let elapsedClock = 0
let simAccum = 0
let photoRefreshTimer = 0
let userTookControl2D = false

// Audio one-shot guards per run
let firedFocus = false
let firedShutter = false
let firedEject = false
let firedStick = false
let firedSeam = false
let firedArrive = false

// Free orbit camera state (when user switches V -> 自由观察)
let freeYaw = 0.55
let freePitch = 0.24
let freeDist = 0.58
const freeTarget = new T.Vector3(SYLVIA_STAND.x + 0.02, SYLVIA_STAND.y + 0.11, SYLVIA_STAND.z)
let dragging = false
let dragX = 0
let dragY = 0

// Scene objects
let light: ReturnType<typeof lighting> | null = null
let apt: Awaited<ReturnType<typeof room>> | null = null
let lounge: Awaited<ReturnType<typeof livingRoom>> | null = null
let sylviaQ: T.Group | null = null
let mixerQ: T.AnimationMixer | null = null
let poseController: QSylviaSelfiePoseController | null = null
let miniCamera: MiniatureSelfieCamera | null = null
let absorbParticles: SelfieAbsorbParticles | null = null
let seamBridge: SeamBridgeVFX | null = null
let polaroid: SelfiePolaroidCard | null = null
let contactShadow: T.Mesh | null = null
let live2DTexture: T.CanvasTexture | null = null
let heroBorderMat: T.ShaderMaterial | null = null
let targetHintMat: T.ShaderMaterial | null = null
const absorbUniforms = createAbsorbUniforms()
const shadowSkipList: T.Object3D[] = []

// Q-Sylvia spring bones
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
const tmpEuler = new T.Euler(0, 0, 0, 'XYZ')
const tmpQ = new T.Quaternion()

// Live 2D keyboard controls
const keys2D = new Set<string>()
let pendingJump2D = false
let pendingDash2D = false
let pendingAttack2D = false
let pendingSeason2D: SeasonId | null = null

const handWorld = new T.Vector3()
const faceWorld = new T.Vector3()
const lensWorld = new T.Vector3()
const slotWorld = new T.Vector3()
const actorPos = new T.Vector3(SYLVIA_STAND.x, SYLVIA_STAND.y, SYLVIA_STAND.z)
const eyeVec = new T.Vector3()
const lookVec = new T.Vector3()

function resetAudioFlags(t: number): void {
  firedFocus = t >= SELFIE_TIMELINE.focusStart
  firedShutter = t >= SELFIE_TIMELINE.shutterAt
  firedEject = t >= SELFIE_TIMELINE.ejectStart
  firedStick = t >= SELFIE_TIMELINE.flightEnd
  firedSeam = t >= SELFIE_TIMELINE.seamStart
  firedArrive = t >= SELFIE_TIMELINE.arrive2DAt
}

function reset2DSim(): void {
  const fresh = createSeasonSimulation({ style: 0, acUnlocked: true })
  Object.assign(sim2D, fresh)
  photo2DRenderer.resetEffects()
  full2DRenderer.resetEffects()
  photo2DRenderer.snapCamera(sim2D)
  photo2DRenderer.snapSeason(sim2D.season)
  full2DRenderer.snapCamera(sim2D)
  full2DRenderer.snapSeason(sim2D.season)
  userTookControl2D = false
}

function draw2DWithArrival(
  target: SeasonRenderer2D,
  hideActor: boolean,
  arrivalBurst: number,
): void {
  const opts: Render2DOptions =
    arrivalBurst > 0.01
      ? {
          hideActor,
          hideTerminalBadge: false,
          drawCourse: (ctx) => {
            const px = sim2D.player.x
            const py = sim2D.player.y - 38
            const prog = 1 - arrivalBurst
            const r = 18 + prog * 88
            ctx.save()
            const grad = ctx.createRadialGradient(px, py, 2, px, py, r)
            grad.addColorStop(0, `rgba(255, 250, 210, ${0.85 * arrivalBurst})`)
            grad.addColorStop(0.5, `rgba(115, 238, 255, ${0.52 * arrivalBurst})`)
            grad.addColorStop(1, 'rgba(115, 238, 255, 0)')
            ctx.fillStyle = grad
            ctx.beginPath()
            ctx.arc(px, py, r, 0, PI * 2)
            ctx.fill()
            ctx.strokeStyle = `rgba(255, 236, 168, ${0.9 * arrivalBurst})`
            ctx.lineWidth = 3.5 * arrivalBurst + 1
            ctx.beginPath()
            ctx.arc(px, py, r * 0.72, 0, PI * 2)
            ctx.stroke()
            ctx.restore()
          },
        }
      : {
          hideActor,
          hideTerminalBadge: false,
        }
  target.render(sim2D, false, opts)
}

function restoreSpringsQ(): void {
  for (let i = 0; i < sBones.length; i++) {
    if (sDirty[i]) {
      sBones[i]!.quaternion.copy(sMixerQuat[i]!)
      sDirty[i] = false
    }
  }
}

function stepSpringsQ(dt: number): void {
  for (let i = 0; i < sBones.length; i++) {
    const g = sGain[i]!
    const ph = sPhase[i]!
    const kind = sKind[i]!
    const clipDriven = isQSpringBoneClipDriven('Idle', sNames[i]!)
    let tx = 0
    let tz = 0
    if (clipDriven) {
      tx = Math.sin(elapsedClock * 2.1 + ph) * 0.014 * g
      tz = Math.cos(elapsedClock * 1.9 + ph) * 0.018 * g
    } else if (kind === 'curl') {
      tx = Math.sin(elapsedClock * 2.4 + ph) * 0.042 * g
      tz = Math.cos(elapsedClock * 2.0 + ph) * 0.068 * g
    } else if (kind === 'ribbon') {
      tx = Math.sin(elapsedClock * 2.0 + ph) * 0.036 * g
      tz = (sSide[i]! * 0.04 + Math.sin(elapsedClock * 1.8 + ph) * 0.044) * g
    } else {
      tx = (0.015 + Math.sin(elapsedClock * 1.9 + ph) * 0.024) * g
      tz = Math.sin(elapsedClock * 2.1 + ph) * 0.038 * g
    }
    velX[i]! += ((tx - angX[i]!) * sStiff[i]! - velX[i]! * sDamp[i]!) * dt
    velZ[i]! += ((tz - angZ[i]!) * sStiff[i]! - velZ[i]! * sDamp[i]!) * dt
    angX[i] = clamp(angX[i]! + velX[i]! * dt, -0.18, 0.18)
    angZ[i] = clamp(angZ[i]! + velZ[i]! * dt, -0.18, 0.18)
    sMixerQuat[i]!.copy(sBones[i]!.quaternion)
    sDirty[i] = true
    tmpEuler.set(angX[i]!, 0, angZ[i]!, 'XYZ')
    tmpQ.setFromEuler(tmpEuler)
    sBones[i]!.quaternion.multiply(tmpQ)
  }
}

function applySizing(): void {
  const w = Math.max(1, window.innerWidth)
  const h = Math.max(1, window.innerHeight)
  const dpr = Math.min(window.devicePixelRatio || 1, quality === 0 ? 1.0 : 1.5)
  renderer.setPixelRatio(dpr)
  renderer.setSize(w, h, false)
  aoPass.configure(quality)
  absorbUniforms.uAoEnabled.value = aoPass.rt !== null ? 1 : 0
  cam.aspect = w / h
  cam.fov = T.MathUtils.radToDeg(
    2 * Math.atan(Math.tan(T.MathUtils.degToRad(40) * 0.5) * Math.min(1.28, Math.max(1, 1.05 / cam.aspect))),
  )
  cam.updateProjectionMatrix()
  full2DRenderer.resize(w, h, Math.min(window.devicePixelRatio || 1, 2))
}

function setPalette(idx: number): void {
  paletteIdx = ((idx % 4) + 4) % 4
  if (light) {
    light.set(paletteIdx)
    aoPass.setNight(Number(light.paint.uniforms.moon?.value ?? 0))
  }
  apt?.palette(paletteIdx)
  lounge?.palette(paletteIdx)
  btnPalette.innerHTML = `光线：${PALETTE_NAMES[paletteIdx]} <kbd>C</kbd>`
  if (polaroid) {
    // Re-capture Polaroid in the newly selected room lighting palette if we've passed shutter
    if (polaroid.isCaptured) {
      polaroid.reset()
      if (timelineTime >= SELFIE_TIMELINE.shutterAt) {
        ensureRealSelfieCaptured()
      }
    }
  }
}

/**
 * Guarantees the Polaroid holds an authentic real-time 3D portrait + matching empty room background
 * captured from the miniature camera's own optical lens right at the selfie pose (even on scrubbing / probe).
 */
function ensureRealSelfieCaptured(): void {
  if (!ready || !sylviaQ || !poseController || !miniCamera || !polaroid || !light || !apt) return
  if (polaroid.isCaptured) return

  // Temporarily pose Q-Sylvia at the crisp pre-shutter selfie frame with zero dissolve
  poseController.restorePreBlend()
  restoreSpringsQ()
  mixerQ?.update(0)
  poseController.apply(1, SELFIE_TIMELINE.shutterAt, handWorld, faceWorld)
  miniCamera.update({
    t: SELFIE_TIMELINE.shutterAt,
    handWorld,
    faceWorld,
    camWorldPos: cam.position,
    poseWeight: 1,
    focusPulse: 0,
    shutterPress: 1,
    flashAlpha: 0,
    absorbProgress: 0,
    miniCamAlpha: 1,
  })
  miniCamera.getLensWorldPos(lensWorld)

  const prevAbsorb = absorbUniforms.uAbsorb.value
  const prevAo = absorbUniforms.uAoEnabled.value
  absorbUniforms.uAbsorb.value = 0
  absorbUniforms.uAoEnabled.value = 0

  polaroid.captureFromLens(
    renderer,
    scene,
    lensWorld,
    faceWorld,
    sylviaQ,
    miniCamera.group,
    contactShadow,
    [
      ...(absorbParticles ? [absorbParticles.points] : []),
      ...(seamBridge ? [seamBridge.group] : []),
    ],
  )

  absorbUniforms.uAbsorb.value = prevAbsorb
  absorbUniforms.uAoEnabled.value = prevAo
}

function buildTabletopHeroAndProps(): void {
  if (!apt || !lounge || !light) return
  const paint = light.paintLiving

  // Soft contact shadow directly under Q-Sylvia on clean oak wood
  const shadowTex = makeCanvasTex(96, 96, (g) => {
    const rad = g.createRadialGradient(48, 48, 4, 48, 48, 46)
    rad.addColorStop(0, 'rgba(18, 22, 38, 0.64)')
    rad.addColorStop(0.55, 'rgba(18, 22, 38, 0.24)')
    rad.addColorStop(1, 'rgba(18, 22, 38, 0)')
    g.fillStyle = rad
    g.fillRect(0, 0, 96, 96)
  })
  contactShadow = new T.Mesh(
    new T.PlaneGeometry(0.145, 0.145).rotateX(-PI / 2),
    makeUnlitDisplayMat(shadowTex, 0.9, true),
  )
  contactShadow.position.set(SYLVIA_STAND.x, SURFACE_Y + 0.0025, SYLVIA_STAND.z)
  apt.decor.add(contactShadow)

  // Hero Live 2D Level Photo Frame on the Giant Oak Table
  const { x, y, z, w, d, borderW, borderD, frameCenterZ, imageCenterZ } = HERO_PHOTO
  const photoBase = new Builder()
  photoBase.add(new RoundedBoxGeometry(borderW, 0.026, borderD, 1, 0.005), LIP, x, y - 0.013, frameCenterZ, 0.36)
  const photoBaseMesh = photoBase.build(paint)
  photoBaseMesh.renderOrder = -2
  lounge.root.add(photoBaseMesh)

  heroBorderMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: { uTime: { value: 0 }, uBoost: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uBoost;
      varying vec2 vUv;
      void main() {
        vec2 dd = abs(vUv - 0.5) * 2.0;
        float edge = max(dd.x, dd.y);
        float ring = smoothstep(0.87, 0.965, edge) * (1.0 - smoothstep(0.975, 1.0, edge));
        float pulse = 0.78 + 0.22 * sin(uTime * 3.2);
        vec3 col = mix(vec3(0.96, 0.85, 0.56), vec3(0.48, 0.94, 1.0), uBoost * 0.55);
        gl_FragColor = vec4(col, ring * mix(0.28, 0.88, uBoost) * pulse);
      }
    `,
  })
  const rimMesh = new T.Mesh(
    new T.PlaneGeometry(borderW + 0.06, borderD + 0.06).rotateX(-PI / 2),
    heroBorderMat,
  )
  rimMesh.position.set(x, y + 0.002, frameCenterZ)
  apt.decor.add(rimMesh)

  // Live 2D Season Cloister photo canvas texture
  live2DTexture = new T.CanvasTexture(photo2DCanvas)
  live2DTexture.colorSpace = T.NoColorSpace
  live2DTexture.generateMipmaps = false
  live2DTexture.minFilter = T.LinearFilter
  live2DTexture.magFilter = T.LinearFilter
  const liveMesh = new T.Mesh(
    new T.PlaneGeometry(w, d).rotateX(-PI / 2),
    makeUnlitDisplayMat(live2DTexture, 1, false),
  )
  liveMesh.position.set(x, y + 0.002, imageCenterZ)
  apt.decor.add(liveMesh)

  // Hero Polaroid caption strip ("四季回廊 · 2D 关卡相片")
  const capTex = makeCanvasTex(1024, 96, (g, cw) => {
    g.fillStyle = '#2a4253'
    g.font = 'bold 42px "Songti SC", "SimSun", serif'
    g.fillText('四 季 回 廊', 18, 62)
    g.fillStyle = '#1f7087'
    g.font = '600 28px "Microsoft YaHei", sans-serif'
    g.textAlign = 'right'
    g.fillText('2D 关卡相片 · 可跨缝入画', cw - 18, 60)
  })
  const capMesh = new T.Mesh(
    new T.PlaneGeometry(w, 0.085).rotateX(-PI / 2),
    makeUnlitDisplayMat(capTex, 1, true),
  )
  capMesh.position.set(x, y + 0.003, z + d * 0.5 + 0.045)
  apt.decor.add(capMesh)

  // Subtle placement guide outline right beside the left edge of HERO_PHOTO (fades out once Selfie Polaroid sticks)
  const hintTex = makeCanvasTex(256, 308, (g, hw, hh) => {
    g.clearRect(0, 0, hw, hh)
    g.strokeStyle = 'rgba(246, 224, 152, 0.65)'
    g.lineWidth = 4
    g.setLineDash([12, 10])
    g.strokeRect(10, 10, hw - 20, hh - 20)
    g.setLineDash([])
    g.fillStyle = 'rgba(255, 244, 206, 0.68)'
    g.font = '600 20px "Microsoft YaHei", sans-serif'
    g.textAlign = 'center'
    g.fillText('自拍贴附位', hw * 0.5, hh * 0.52)
  })
  targetHintMat = makeUnlitDisplayMat(hintTex, 0.42, true)
  const hintMesh = new T.Mesh(
    new T.PlaneGeometry(SELFIE_STICK_TARGET.w, SELFIE_STICK_TARGET.h).rotateX(-PI / 2),
    targetHintMat,
  )
  hintMesh.position.set(SELFIE_STICK_TARGET.x, SELFIE_STICK_TARGET.y - 0.001, SELFIE_STICK_TARGET.z)
  hintMesh.rotation.y = SELFIE_STICK_TARGET.yaw
  apt.decor.add(hintMesh)
}

function seekTo(nextTime: number): void {
  const clamped = clamp(nextTime, 0, SELFIE_TIMELINE.diveEnd)
  if (clamped < SELFIE_TIMELINE.shutterAt) {
    polaroid?.reset()
    miniCamera?.reset()
    reset2DSim()
  } else if (clamped < SELFIE_TIMELINE.arrive2DAt) {
    reset2DSim()
    ensureRealSelfieCaptured()
  } else {
    ensureRealSelfieCaptured()
  }
  timelineTime = clamped
  resetAudioFlags(clamped)
  updateVisuals(0.016)
}

function replay(): void {
  sound.enable()
  paused = false
  btnPause.innerHTML = '暂停 <kbd>Space</kbd>'
  freeCamera = false
  btnCamera.classList.remove('on')
  btnCamera.innerHTML = '镜头：电影 <kbd>V</kbd>'
  polaroid?.reset()
  miniCamera?.reset()
  reset2DSim()
  timelineTime = 0
  resetAudioFlags(0)
  updateVisuals(0.016)
}

function updateVisuals(dt: number): void {
  if (!ready || !light || !apt || !sylviaQ || !poseController || !miniCamera || !absorbParticles || !seamBridge || !polaroid) {
    return
  }

  elapsedClock += dt
  const state = evaluateSelfieFrame(timelineTime)

  // Audio cue triggers during forward playback
  if (!paused && !probeMode) {
    if (!firedFocus && state.t >= SELFIE_TIMELINE.focusStart) {
      firedFocus = true
      sound.focusLock()
    }
    if (!firedShutter && state.t >= SELFIE_TIMELINE.shutterAt) {
      firedShutter = true
      sound.shutterAbsorb()
    }
    if (!firedEject && state.t >= SELFIE_TIMELINE.ejectStart) {
      firedEject = true
      sound.ejectWhir()
    }
    if (!firedStick && state.t >= SELFIE_TIMELINE.flightEnd) {
      firedStick = true
      sound.paperStick()
    }
    if (!firedSeam && state.t >= SELFIE_TIMELINE.seamStart) {
      firedSeam = true
      sound.seamCross()
    }
    if (!firedArrive && state.t >= SELFIE_TIMELINE.arrive2DAt) {
      firedArrive = true
      sound.arrive2D()
    }
  }

  // 1. Update Q-Sylvia skeleton: restore post-blend -> advance Idle mixer -> apply procedural selfie IK -> springs
  poseController.restorePreBlend()
  restoreSpringsQ()
  mixerQ?.update(paused ? 0 : dt)
  poseController.apply(state.poseWeight, elapsedClock, handWorld, faceWorld)
  stepSpringsQ(paused ? 0 : dt)

  sylviaQ.position.copy(actorPos)
  sylviaQ.rotation.set(0, SYLVIA_STAND.yaw, 0)
  sylviaQ.visible = state.absorbProgress < 0.995
  if (contactShadow) {
    contactShadow.visible = state.absorbProgress < 0.92
    ;(contactShadow.material as T.ShaderMaterial).uniforms.opacity!.value = 0.9 * (1 - state.absorbProgress)
  }

  // 2. Update Miniature Polaroid Camera (held in Hand_R aimed at face -> decouples on shutter & hovers)
  miniCamera.update({
    t: state.t,
    handWorld,
    faceWorld,
    camWorldPos: cam.position,
    poseWeight: state.poseWeight,
    focusPulse: state.focusPulse,
    shutterPress: state.shutterPress,
    flashAlpha: state.flashAlpha,
    absorbProgress: state.absorbProgress,
    miniCamAlpha: state.miniCamAlpha,
  })
  miniCamera.getLensWorldPos(lensWorld)
  miniCamera.getSlotWorldPos(slotWorld)

  // Capture authentic real-time 3D selfie portrait + empty background right at the shutter moment
  if (state.t >= SELFIE_TIMELINE.shutterAt && !polaroid.isCaptured) {
    ensureRealSelfieCaptured()
  }

  // 3. Update Shutter Light-Absorption Shader + 1,800 Spiral Absorption Particles
  absorbUniforms.uTime.value = elapsedClock
  absorbUniforms.uAbsorb.value = state.absorbProgress
  absorbUniforms.uLensPos.value.copy(lensWorld)
  absorbUniforms.uActorCenter.value.set(actorPos.x, actorPos.y + 0.1, actorPos.z)
  absorbParticles.update(elapsedClock, state.absorbProgress, actorPos, SYLVIA_STAND.yaw, lensWorld)

  // 4. Update Selfie Polaroid Card (emerge from top slot -> fly & develop -> stick beside 2D level -> drain empty)
  polaroid.update({
    t: elapsedClock,
    ejectProgress: state.ejectProgress,
    flightProgress: state.flightProgress,
    developProgress: state.developProgress,
    drainProgress: state.drainProgress,
    seamGlow: state.seamGlow,
    miniCameraGroup: miniCamera.group,
    slotWorldPos: slotWorld,
  })

  if (targetHintMat) {
    const showHint = 1 - clamp((state.flightProgress - 0.72) / 0.25, 0, 1)
    targetHintMat.uniforms.opacity!.value = 0.42 * showHint
  }
  if (heroBorderMat) {
    heroBorderMat.uniforms.uTime!.value = elapsedClock
    heroBorderMat.uniforms.uBoost!.value = Math.max(state.seamGlow, state.arrivalBurst2D)
  }

  // 5. Update Dimensional Seam Ignition + Crossing Light Stream into 2D Level Photo
  seamBridge.update(elapsedClock, state.seamGlow, state.crossProgress, state.arrivalBurst2D)

  // 6. Step & Render Real Live 2D Season Cloister
  if (state.in2DPlay && !paused && !probeMode) {
    simAccum = Math.min(simAccum + dt, 0.1)
    const manualMove =
      Number(keys2D.has('KeyD') || keys2D.has('ArrowRight')) -
      Number(keys2D.has('KeyA') || keys2D.has('ArrowLeft'))
    if (manualMove !== 0 || pendingJump2D || pendingDash2D || pendingAttack2D || pendingSeason2D) {
      userTookControl2D = true
    }
    while (simAccum >= COURSE_STEP) {
      simAccum -= COURSE_STEP
      if (pendingSeason2D) {
        switchSeason(sim2D, pendingSeason2D)
        pendingSeason2D = null
      }
      // Gentle charming auto-walk forward right after arrival if user hasn't taken manual keyboard control yet;
      // stop cleanly on 1-1's far bank (花岸, local x <= 900) after crossing the frozen winter stream so she never walks off the ledge.
      const roomOriginX = sim2D.rooms[sim2D.roomIndex]?.originX ?? 0
      const autoMove: -1 | 0 | 1 =
        !userTookControl2D && state.t < SELFIE_TIMELINE.diveEnd + 2.2 && sim2D.player.x < roomOriginX + 900 ? 1 : 0
      const axis: -1 | 0 | 1 = userTookControl2D
        ? manualMove > 0
          ? 1
          : manualMove < 0
            ? -1
            : 0
        : autoMove
      const input: SeasonInput = {
        axis,
        down: keys2D.has('KeyS') || keys2D.has('ArrowDown'),
        holdJump: keys2D.has('Space') || keys2D.has('KeyW') || keys2D.has('ArrowUp'),
        pressJump: pendingJump2D,
        pressDash: pendingDash2D,
        pressAttack: pendingAttack2D,
      }
      pendingJump2D = false
      pendingDash2D = false
      pendingAttack2D = false
      sim2D.events.length = 0
      stepSeasonSimulation(sim2D, input, COURSE_STEP)
      for (const e of sim2D.events) sound.event(e)
    }
  }

  photoRefreshTimer += dt
  if (photoRefreshTimer >= 0.05 || probeMode || state.arrivalBurst2D > 0) {
    const pDt = Math.max(0.016, photoRefreshTimer)
    photoRefreshTimer = 0
    photo2DRenderer.update(sim2D, paused ? 0 : pDt)
    draw2DWithArrival(photo2DRenderer, !state.actorArrived2D, state.arrivalBurst2D)
    if (live2DTexture) live2DTexture.needsUpdate = true
  }

  if (state.overlay2DOpacity > 0.005) {
    full2DRenderer.update(sim2D, paused ? 0 : dt)
    draw2DWithArrival(full2DRenderer, !state.actorArrived2D, state.arrivalBurst2D)
  }

  // 7. Camera Update (Continuous Cinema Choreography OR Free Orbit Inspection)
  if (freeCamera) {
    const horiz = freeDist * Math.cos(freePitch)
    cam.position.set(
      freeTarget.x + Math.sin(freeYaw) * horiz,
      clamp(freeTarget.y + freeDist * Math.sin(freePitch), SURFACE_Y + 0.04, 2.5),
      freeTarget.z + Math.cos(freeYaw) * horiz,
    )
    cam.lookAt(freeTarget)
  } else {
    evaluateCinemaCamera(state.t, cam.fov, cam.aspect, polaroid.group.position, eyeVec, lookVec)
    cam.position.copy(eyeVec)
    cam.lookAt(lookVec)
  }

  // 8. Render 3D WhiteTide Living Room (skip 3D render once 100% opaque in playable 2D!)
  if (state.overlay2DOpacity < 0.998 || freeCamera) {
    light.draw(cam, elapsedClock, actorPos, false, true, 15, apt.exterior, apt.decor, false, aoPass.rt, false, {
      shadowSkip: shadowSkipList,
    })
    aoPass.resolve()
  }

  // 9. Sync Overlays & Minimal HUD
  const show2DAlpha = freeCamera ? 0 : state.overlay2DOpacity
  canvas2d.style.opacity = show2DAlpha.toFixed(3)
  canvas2d.classList.toggle('interactive', state.in2DPlay && !freeCamera)
  shutterFlashEl.style.opacity = freeCamera ? '0' : state.screenFlash.toFixed(3)

  modeBadge.textContent = freeCamera
    ? '自由观察视角'
    : state.in2DPlay
      ? '2D 四季回廊'
      : '3D 白潮相片桌'
  phaseTitle.textContent = state.phase.label
  phaseDetail.textContent = state.phase.detail
  timeScrubber.value = String(Math.min(SELFIE_TIMELINE.diveEnd, state.t).toFixed(2))
  timeReadout.textContent = `${Math.min(SELFIE_TIMELINE.diveEnd, state.t).toFixed(2)} / ${SELFIE_TIMELINE.diveEnd.toFixed(2)} s`
  hint2d.textContent =
    state.in2DPlay && !freeCamera
      ? '已进入 2D 实机场景：A / D 移动 · 空格跳跃 · Shift 冲刺 · J 挥斩 · 1–4 换季 · R 重播入画'
      : freeCamera
        ? '自由观察：左键拖转 · 滚轮缩放 · 按 V 切回电影镜头'
        : '点击上方阶段可直达任意镜头 · 按 V 自由观察持机姿势与贴边接缝 · R 重播'

  phaseButtons.forEach((btn, idx) => {
    btn.classList.toggle('active', !state.in2DPlay && idx === state.phase.index)
    btn.classList.toggle('done', state.in2DPlay || idx < state.phase.index)
  })

  document.documentElement.dataset.selfieReady = '1'
  document.documentElement.dataset.selfieTime = state.t.toFixed(2)
  document.documentElement.dataset.selfiePhase = state.phase.id
  document.documentElement.dataset.selfieCaptured = String(polaroid.isCaptured)
}

// UI & Keyboard bindings
btnReplay.addEventListener('click', replay)
btnPause.addEventListener('click', () => {
  sound.enable()
  paused = !paused
  btnPause.innerHTML = paused ? '继续 <kbd>Space</kbd>' : '暂停 <kbd>Space</kbd>'
})
btnCamera.addEventListener('click', () => {
  freeCamera = !freeCamera
  btnCamera.classList.toggle('on', freeCamera)
  btnCamera.innerHTML = freeCamera ? '镜头：自由 <kbd>V</kbd>' : '镜头：电影 <kbd>V</kbd>'
  if (freeCamera) {
    // Center orbit target sensibly depending on current phase (Q-Sylvia vs stuck Polaroid seam)
    if (timelineTime >= SELFIE_TIMELINE.flightEnd) {
      freeTarget.set(-0.14, HERO_PHOTO.y + 0.02, 7.48)
      freeDist = 0.78
      freePitch = 0.62
      freeYaw = 0.06
    } else {
      freeTarget.set(SYLVIA_STAND.x + 0.01, SYLVIA_STAND.y + 0.115, SYLVIA_STAND.z)
      freeDist = 0.44
      freePitch = 0.18
      freeYaw = 0.62
    }
  }
  updateVisuals(0)
})
btnPalette.addEventListener('click', () => {
  sound.enable()
  setPalette(paletteIdx + 1)
  updateVisuals(0)
})
btnMute.addEventListener('click', () => {
  const m = sound.toggleMute()
  btnMute.innerHTML = m ? '音效：关 <kbd>M</kbd>' : '音效：开 <kbd>M</kbd>'
})
timeScrubber.addEventListener('input', () => {
  sound.enable()
  seekTo(Number(timeScrubber.value))
})

canvas3d.addEventListener('pointerdown', (e) => {
  sound.enable()
  if (!freeCamera) return
  dragging = true
  dragX = e.clientX
  dragY = e.clientY
  canvas3d.setPointerCapture(e.pointerId)
})
canvas3d.addEventListener('pointermove', (e) => {
  if (!dragging || !freeCamera) return
  freeYaw -= (e.clientX - dragX) * 0.007
  freePitch = clamp(freePitch + (e.clientY - dragY) * 0.005, 0.06, 1.38)
  dragX = e.clientX
  dragY = e.clientY
})
canvas3d.addEventListener('pointerup', (e) => {
  dragging = false
  if (canvas3d.hasPointerCapture(e.pointerId)) canvas3d.releasePointerCapture(e.pointerId)
})
canvas3d.addEventListener(
  'wheel',
  (e) => {
    if (!freeCamera) return
    e.preventDefault()
    freeDist = clamp(freeDist * Math.exp(e.deltaY * 0.0008), 0.24, 2.2)
  },
  { passive: false },
)

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  sound.enable()
  const code = e.code
  const in2D = timelineTime >= SELFIE_TIMELINE.diveEnd && !freeCamera

  if (!e.repeat) {
    if (code === 'KeyR') {
      replay()
      return
    }
    if (code === 'KeyV') {
      btnCamera.click()
      return
    }
    if (code === 'KeyC') {
      btnPalette.click()
      return
    }
    if (code === 'KeyM') {
      btnMute.click()
      return
    }
    if (code === 'KeyO') {
      aoPass.setOutline(!aoPass.outlineEnabled)
      updateVisuals(0)
      return
    }
    if (code === 'Space' && !in2D) {
      e.preventDefault()
      btnPause.click()
      return
    }
  }

  if (in2D) {
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'Space', 'ArrowUp'].includes(code)) e.preventDefault()
    keys2D.add(code)
    if (!e.repeat) {
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') pendingJump2D = true
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX') pendingDash2D = true
      if (code === 'KeyJ') pendingAttack2D = true
      if (code === 'Digit1') pendingSeason2D = 'spring'
      if (code === 'Digit2') pendingSeason2D = 'summer'
      if (code === 'Digit3') pendingSeason2D = 'autumn'
      if (code === 'Digit4') pendingSeason2D = 'winter'
    }
  }
})
window.addEventListener('keyup', (e) => keys2D.delete(e.code))
window.addEventListener('blur', () => keys2D.clear())
window.addEventListener('resize', applySizing)

// Expose clean diagnostic handle for automated Playwright keyframe QA
export interface SelfieEntryDebugApi {
  seek: (t: number) => void
  replay: () => void
  setFreeCamera: (yaw: number, pitch: number, dist: number, tx?: number, ty?: number, tz?: number) => void
  setCinemaCamera: () => void
  setPalette: (idx: number) => void
  setOutline: (enabled: boolean) => boolean
  read: () => {
    ready: boolean
    t: number
    phase: string
    captured: boolean
    in2DPlay: boolean
    paletteIdx: number
    freeCamera: boolean
    outlineEnabled: boolean
  }
}

declare global {
  interface Window {
    __selfieEntry?: SelfieEntryDebugApi
    __selfieDemo?: SelfieEntryDebugApi
  }
}

const debugApi: SelfieEntryDebugApi = {
  seek: (t: number) => {
    paused = true
    seekTo(t)
  },
  replay,
  setFreeCamera: (yaw: number, pitch: number, dist: number, tx?: number, ty?: number, tz?: number) => {
    freeCamera = true
    freeYaw = yaw
    freePitch = pitch
    freeDist = dist
    if (tx !== undefined && ty !== undefined && tz !== undefined) freeTarget.set(tx, ty, tz)
    updateVisuals(0)
  },
  setCinemaCamera: () => {
    freeCamera = false
    updateVisuals(0)
  },
  setPalette: (idx: number) => {
    setPalette(idx)
    updateVisuals(0)
  },
  setOutline: (enabled: boolean) => {
    const next = aoPass.setOutline(enabled)
    updateVisuals(0)
    return next
  },
  read: () => {
    const st = evaluateSelfieFrame(timelineTime)
    return {
      ready,
      t: timelineTime,
      phase: st.phase.id,
      captured: polaroid?.isCaptured ?? false,
      in2DPlay: st.in2DPlay,
      paletteIdx,
      freeCamera,
      outlineEnabled: aoPass.outlineEnabled,
    }
  },
}

window.__selfieEntry = debugApi
window.__selfieDemo = debugApi

// Async initialization
async function boot(): Promise<void> {
  try {
    bootSub.textContent = '构建白潮客厅与手绘 2D 关卡…'
    const [paletteData, courseAssets] = await Promise.all([loadRoomPalettes(), loadAssets2D()])

    light = lighting(renderer, scene, paletteData, { shiftTaskLampZ: 0.38 })
    light.setQuality(quality)

    const sharedTreeBuilder = new Builder()
    crown(sharedTreeBuilder)
    const sharedFoliageGeo = sharedTreeBuilder.build(light.paintFoliage).geometry

    const roomSource = {
      rawUrl: resolveAsset(SELFIE_ASSET_PATHS.surfacesRaw),
      layoutUrl: resolveAsset(SELFIE_ASSET_PATHS.surfacesLayout),
      shots: BEDROOM_MINI_SHOTS,
      buildOriginal: false,
    }

    const loader = new GLTFLoader()
    const [aptRes, loungeRes, gltf] = await Promise.all([
      room(
        light.paint,
        roomSource,
        {
          bedroom: light.paintBedroom,
          exterior: light.paintExterior,
          foliage: light.paintFoliage,
          sharedFoliageGeo,
        },
        { buildOriginal: false },
      ),
      livingRoom(light.paint, {
        sharedFoliageGeo,
        omitStaticCamera: true,
        omitWestPadPhotos: true,
        clearZones: [
          [-0.52, 7.88, 0.24],
          [-0.44, 7.485, 0.22],
          [0.18, 7.46, 0.52],
        ],
        skipBridgeSlotsBeforeX: 0.5,
        shiftTaskLampZ: 0.38,
        materials: {
          living: light.paintLiving,
          exterior: light.paintExterior,
          foliage: light.paintFoliage,
        },
      }),
      loader.loadAsync(resolveAsset(SELFIE_ASSET_PATHS.sylviaQ)),
      photo2DRenderer.init(courseAssets),
      full2DRenderer.init(courseAssets),
    ])

    apt = aptRes
    lounge = loungeRes
    lounge.setQuality(quality)
    apt.original.geometry.dispose()
    apt.decor.add(lounge.decor)
    apt.exterior.add(lounge.exterior)
    const retWall = returnWall(light.paintFront)
    scene.add(
      apt.shell,
      apt.inside,
      apt.decor,
      apt.exterior,
      apt.sideTree,
      apt.foliage,
      retWall,
      lounge.root,
    )

    // Mount Q-Sylvia with white-tide NPR + shutter absorption shader
    const qModel = gltf.scene
    qModel.name = 'Sylvia_Q_EP4_Web'
    const paintU = light.paint.uniforms
    const keyDirU = paintU.keyLight!.value as T.Vector3
    const keyColU = paintU.keyColor!.value as T.Vector3
    const fillColU = paintU.fillColor!.value as T.Vector3
    const maxAniso = renderer.capabilities.getMaxAnisotropy()

    qModel.traverse((o) => {
      if (!(o as T.Mesh).isMesh) return
      const m = o as T.Mesh
      m.frustumCulled = false
      m.renderOrder = 8
      const oldMats = Array.isArray(m.material) ? m.material : [m.material]
      const srcMat = oldMats[0]
      const srcMap = srcMat && 'map' in srcMat ? ((srcMat as T.MeshStandardMaterial).map ?? null) : null
      const aoMask = resolveQSylviaAoMask(m.name, srcMat?.name ?? '')
      m.material = makeAbsorbableSylviaNPRMaterial(
        srcMap,
        keyDirU,
        keyColU,
        fillColU,
        maxAniso,
        absorbUniforms,
        aoMask,
      )
    })

    // Sample surface absorption particles BEFORE scaling model to tabletop height!
    absorbParticles = new SelfieAbsorbParticles(qModel, FIGURINE_SCALE)
    scene.add(absorbParticles.points)

    qModel.scale.setScalar(FIGURINE_SCALE)
    qModel.position.copy(actorPos)
    qModel.rotation.set(0, SYLVIA_STAND.yaw, 0)
    scene.add(qModel)
    sylviaQ = qModel

    shadowSkipList.push(lounge.prints, qModel)

    // Setup Idle animation clip + spring bones + procedural selfie pose IK controller
    mixerQ = new T.AnimationMixer(qModel)
    const idleSpec = SYLVIA_Q_CLIPS.find((c) => c.state === 'Idle')!
    const idleClip = gltf.animations.find((c) => c.name === idleSpec.clipName) ?? gltf.animations[0]
    if (idleClip) {
      const act = mixerQ.clipAction(idleClip)
      act.setLoop(T.LoopRepeat, Infinity)
      act.play()
      mixerQ.update(0.01)
    }

    for (let i = 0; i < SPRING_DEFS.length; i++) {
      const [name, stiff, damp, gain] = SPRING_DEFS[i]!
      const b = qModel.getObjectByName(name) as T.Bone | undefined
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

    poseController = new QSylviaSelfiePoseController(qModel)
    miniCamera = new MiniatureSelfieCamera(keyDirU)
    scene.add(miniCamera.group)

    polaroid = new SelfiePolaroidCard()
    scene.add(polaroid.group)

    seamBridge = new SeamBridgeVFX()
    scene.add(seamBridge.group)

    // Init 2D renderer buffers & build hero live 2D photo on the giant oak table
    photo2DRenderer.resize(512, 288, 1)
    reset2DSim()
    draw2DWithArrival(photo2DRenderer, true, 0)
    buildTabletopHeroAndProps()

    setPalette(paletteIdx)
    applySizing()
    ready = true

    // Warm one initial draw so lighting uniforms & shadows are ready before any offscreen selfie capture
    updateVisuals(0.016)
    if (probeAtParam !== null) {
      paused = true
      seekTo(Number(probeAtParam))
    }

    bootOverlay.classList.add('hidden')
    let lastNow = performance.now()
    const loop = (now: number) => {
      requestAnimationFrame(loop)
      const dt = Math.min((now - lastNow) / 1000, 0.05)
      lastNow = now
      if (!paused && !probeMode) {
        timelineTime += dt
      }
      updateVisuals(dt)
    }
    requestAnimationFrame(loop)
  } catch (err) {
    console.error('[selfie-entry-demo] boot failed', err)
    bootSub.textContent = `加载失败：${err instanceof Error ? err.message : String(err)}`
  }
}

void boot()
