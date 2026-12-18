/**
 * Real 3D WhiteTide Living Room + Giant Oak Photo Table + Real Rigged Q-Sylvia (40 bones, 18 spring bones, 18.1 cm)
 * + Unified Polaroid Cross-Dimensional Rule ("拍什么，什么就进画片！"):
 *   Step 1: Acquire AC Remote (E)
 *   Step 2: Photograph 3D Wall AC into 2D Photo (E at Polaroid)
 *   Step 3: Polaroid Selfie Entry (E at Selfie Spot in front of Polaroid lens -> Selfie Viewfinder -> Flash ->
 *           Q-Sylvia vanishes from tabletop -> 01 Selfie Polaroid ejects & slides flush to live 2D photo -> Golden seam flash -> Dive into 2D!)
 */

import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { lighting, LIP, GUIDE, BRASS, TEAL } from '../modern-room/roomLight.ts'
import { room } from '../modern-room/apartment.ts'
import { livingRoom } from '../modern-room/living-room.ts'
import { returnWall } from '../modern-room/walk-decor.ts'
import { Builder } from '../modern-room/forms.ts'
import { TABLETOP_ANCHORS, TABLETOP_BOUNDS } from '../../src/world3d/tabletop-anchors.ts'
import { SEASON_META, type SeasonId } from './season-course.ts'

declare const heroGlb: string

export type AnimName = 'Idle' | 'Walk' | 'Jump' | 'Interact'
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

export interface World3DCallbacks {
  onToast: (msg: string, sec?: number) => void
  onACAcquired: () => void
  onACSnapped: () => void
  onEnter2D: () => void
  onSnapPhase?: (phase: SnapPhase, progress: number) => void
  onShutterSfx?: () => void
  onChimeSfx?: () => void
}

export interface World3DMetrics {
  loadMs: number
  meshCount: number
  triCount: number
  boneCount: number
  springBones: number
  animations: string[]
  activeAnim: AnimName
  heightCm: number
  springAngleSum: number
  sylviaPos: [number, number, number]
  sylviaVisible: boolean
  camPos: [number, number, number]
  acAcquired: boolean
  acSnapped: boolean
  selfieCompleted: boolean
  selfiePhotoVisible: boolean
  snapActive: boolean
  selfieActive: boolean
  diveProgress: number
  nearbyTarget: InteractTarget
}

const PI = Math.PI
const { sin, cos, abs, hypot, min, max } = Math
const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp

const FIGURINE_SCALE = 0.1223 // exact 18.1 cm tabletop figurine!
const SURFACE_Y = TABLETOP_BOUNDS.surfaceY // 0.827 m

export const HERO_PHOTO_ANCHOR = { x: 0.18, y: SURFACE_Y + 0.032, z: 7.46, w: 0.88, d: 0.54 } as const
export const SELFIE_PRINT_REST = { x: HERO_PHOTO_ANCHOR.x - (HERO_PHOTO_ANCHOR.w + 0.09) * 0.5 - 0.165, y: HERO_PHOTO_ANCHOR.y + 0.002, z: HERO_PHOTO_ANCHOR.z + 0.028 } as const
export const AC_REMOTE_ANCHOR = { x: 1.08, y: SURFACE_Y, z: 7.30, radius: 0.13 } as const
export const WALL_AC_ANCHOR = { x: 0.22, y: 2.53, z: 4.24 } as const
export const POLAROID_ANCHOR = TABLETOP_ANCHORS.polaroidCamera // (1.84, 0.827, 6.92), yaw -2.42 (lens faces -X/-Z!)
export const SELFIE_SPOT_ANCHOR = { x: 1.54, y: SURFACE_Y, z: 6.72, radius: 0.22 } as const
export const SYLVIA_INITIAL = { x: 0.84, y: SURFACE_Y, z: 7.56, yaw: 0.65 } as const

const PROP_COLLIDERS: readonly [number, number, number][] = [
  [TABLETOP_ANCHORS.miniPrinter.base.x, TABLETOP_ANCHORS.miniPrinter.base.z, 0.23],
  [TABLETOP_ANCHORS.adjustableLamp.base.x, TABLETOP_ANCHORS.adjustableLamp.base.z, 0.17],
  [POLAROID_ANCHOR.x, POLAROID_ANCHOR.z, 0.18],
  [AC_REMOTE_ANCHOR.x, AC_REMOTE_ANCHOR.z, 0.11],
]

async function gunzipBase64(b64: string): Promise<ArrayBuffer> {
  const bin = atob(b64)
  const u8 = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

function makeSylviaNPRMaterial(
  srcMap: T.Texture | null,
  keyDir: T.Vector3,
  keyCol: T.Vector3,
  fillCol: T.Vector3,
  maxAniso: number,
): T.ShaderMaterial {
  if (srcMap) {
    srcMap.colorSpace = T.NoColorSpace
    srcMap.anisotropy = Math.min(4, maxAniso)
    srcMap.needsUpdate = true
  }
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      map: { value: srcMap },
      keyDir: { value: keyDir },
      keyCol: { value: keyCol },
      fillCol: { value: fillCol },
      lit: { value: 1 },
    },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vWorldPos;
      void main(){
        vUv = uv;
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vViewNormal = normalize(normalMatrix * objectNormal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D map;
      uniform vec3 keyDir, keyCol, fillCol;
      uniform float lit;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vWorldPos;
      void main(){
        vec3 base = texture2D(map, vUv).rgb;
        vec3 N = normalize(vWorldNormal);
        if(!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 Vn = normalize(vViewNormal + vec3(0.0, 0.0, 1e-5));
        vec3 L = normalize(mix(normalize(vec3(-0.32, 0.55, 0.77)), keyDir, 0.35 * lit));
        float ndl = dot(N, L);
        float cel = smoothstep(-0.22, 0.36, ndl);
        vec3 shadowTint = mix(vec3(0.84, 0.85, 0.96), mix(vec3(0.86, 0.88, 0.97), fillCol * 0.55 + 0.45, 0.35), lit);
        vec3 lightTint = mix(vec3(1.01, 1.00, 1.00), mix(vec3(1.0), keyCol * 0.22 + 0.80, 0.5), lit);
        float edge = smoothstep(0.04, 0.58, abs(Vn.z));
        vec3 edgeTint = mix(vec3(0.79, 0.79, 0.94), vec3(1.0), edge);
        float rimMask = pow(1.0 - max(0.0, dot(N, V)), 3.2) * (0.4 + 0.6 * max(0.0, N.y));
        vec3 col = base * mix(shadowTint, lightTint, cel) * edgeTint;
        col += vec3(0.06, 0.09, 0.13) * rimMask;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
  })
}

function makeUnlitDisplayMat(map: T.Texture, opacity = 1, transparent = false): T.ShaderMaterial {
  map.colorSpace = T.NoColorSpace
  return new T.ShaderMaterial({
    transparent,
    depthWrite: !transparent,
    side: T.DoubleSide,
    uniforms: { map: { value: map }, opacity: { value: opacity } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D map; uniform float opacity; varying vec2 vUv;
      void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * opacity); }
    `,
  })
}

function makeCanvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): T.CanvasTexture {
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
    // Empty Polaroid after Q-Sylvia crossed the seam into the 2D painting (honoring docs/06!)
    const bg = g.createLinearGradient(px, py, px, py + ph)
    bg.addColorStop(0, '#364d75')
    bg.addColorStop(0.55, '#596d8c')
    bg.addColorStop(1, '#9c7d62')
    g.fillStyle = bg
    g.fillRect(px, py, pw, ph)
    // Faint golden footprints & shimmering seam dust showing she walked right into the 2D photo!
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
    // Real live 3D selfie snapshot captured directly from the Polaroid lens camera!
    const cw = capturedCanvas.width
    const ch = capturedCanvas.height
    const cropSize = Math.min(cw, ch) * 0.86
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

  // Inner mount bevel & crisp bottom Polaroid archive tag ("01 · 自拍入画")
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

export class World3DController {
  readonly canvas: HTMLCanvasElement
  readonly renderer: T.WebGLRenderer
  readonly scene = new T.Scene()
  readonly cam = new T.PerspectiveCamera(42, 16 / 9, 0.02, 220)
  private light!: ReturnType<typeof lighting>
  private apt!: Awaited<ReturnType<typeof room>>
  private lounge!: Awaited<ReturnType<typeof livingRoom>>

  // Q-Sylvia rig & spring physics
  private sylvia!: T.Group
  private mixer!: T.AnimationMixer
  private actions = new Map<string, T.AnimationAction>()
  private activeAction: T.AnimationAction | null = null
  private activeAnim: AnimName = 'Idle'
  private sBones: T.Bone[] = []
  private sRest: T.Quaternion[] = []
  private sStiff: number[] = []
  private sDamp: number[] = []
  private sGain: number[] = []
  private sPhase: number[] = []
  private sKind: ('hair' | 'curl' | 'ribbon')[] = []
  private sSide: number[] = []
  private angX: number[] = []
  private velX: number[] = []
  private angZ: number[] = []
  private velZ: number[] = []
  private headBone: T.Bone | null = null
  private prevHeadPos = new T.Vector3()
  private curHeadPos = new T.Vector3()
  private headVel = new T.Vector3()
  private hasHeadPrev = false
  private tmpEuler = new T.Euler(0, 0, 0, 'XYZ')
  private tmpQ = new T.Quaternion()
  private contactShadow!: T.Mesh
  private meshCount = 0
  private triCount = 0
  private boneCount = 0
  private loadMs = 0

  // Story props & Polaroid prints
  private callbacks: World3DCallbacks
  private source2DCanvas: HTMLCanvasElement
  private live2DTexture!: T.CanvasTexture
  private heroCaptionTex!: T.CanvasTexture
  private heroBorderMat!: T.ShaderMaterial
  private remoteGroup!: T.Group
  private carriedRemoteCharm!: T.Group
  private wallACVane!: T.Mesh
  private wallACLedTex!: T.CanvasTexture
  private acAirRibbons: T.Mesh[] = []
  private flyingPolaroid!: T.Mesh
  private flyingPolaroidTex!: T.CanvasTexture
  private selfieSpotMesh!: T.Mesh
  private selfiePrintMesh!: T.Mesh
  private selfiePrintTex!: T.CanvasTexture
  private capturedSelfieBuffer: HTMLCanvasElement
  private seamHighlightMesh!: T.Mesh
  private beaconRing!: T.Mesh
  private beaconBeam!: T.Mesh
  private polaroidFlashLight!: T.Mesh

  pos = new T.Vector3(SYLVIA_INITIAL.x, SYLVIA_INITIAL.y, SYLVIA_INITIAL.z)
  vel = new T.Vector3()
  yaw = SYLVIA_INITIAL.yaw
  onGround = true
  interactTimer = 0

  orbitYaw = 0.05
  orbitPitch = 0.27
  orbitDist = 1.64
  paletteIdx = 2

  acAcquired = false
  acSnapped = false
  selfieCompleted = false
  currentSeason: SeasonId = 'autumn'
  collectedLeaves = 0

  // AC Polaroid snap sequence
  snapActive = false
  snapTimer = 0
  private snapFlashFired = false

  // Selfie Polaroid entry sequence ("自拍入画")
  selfieActive = false
  selfieTimer = 0
  private selfieCapturePending = false
  private selfieFlashFired = false

  diveState: '3d' | 'entering2d' | 'exiting2d' = '3d'
  diveProgress = 0
  private clock = 0
  private keys = new Set<string>()
  private dragging = false
  private dragId = -1
  private dragX = 0
  private dragY = 0
  private lookTarget = new T.Vector3()

  constructor(canvas: HTMLCanvasElement, source2DCanvas: HTMLCanvasElement, callbacks: World3DCallbacks) {
    this.canvas = canvas
    this.source2DCanvas = source2DCanvas
    this.callbacks = callbacks
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.capturedSelfieBuffer = document.createElement('canvas')
    this.capturedSelfieBuffer.width = 256
    this.capturedSelfieBuffer.height = 256
  }

  async init(): Promise<void> {
    const t0 = performance.now()
    this.light = lighting(this.renderer, this.scene)

    const [apt, lounge, heroBuf] = await Promise.all([
      room(this.light.paint),
      livingRoom(this.light.paint),
      gunzipBase64(heroGlb),
    ])
    this.apt = apt
    this.lounge = lounge
    apt.original.geometry.dispose()
    apt.decor.add(lounge.decor)
    apt.exterior.add(lounge.exterior)
    this.scene.add(
      apt.shell,
      apt.inside,
      apt.decor,
      apt.exterior,
      apt.sideTree,
      apt.foliage,
      returnWall(this.light.paint),
      lounge.root,
    )

    const gltf = await new GLTFLoader().parseAsync(heroBuf, '')
    this.sylvia = gltf.scene
    this.sylvia.name = 'Sylvia_Q_EP4_Web'

    const paintU = (this.light.paint as T.ShaderMaterial).uniforms
    const keyDirU = paintU.keyLight!.value as T.Vector3
    const keyColU = paintU.keyColor!.value as T.Vector3
    const fillColU = paintU.fillColor!.value as T.Vector3
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy()

    this.sylvia.traverse((o) => {
      if ((o as T.Bone).isBone) this.boneCount++
      if (!(o as T.Mesh).isMesh) return
      const mesh = o as T.Mesh
      this.meshCount++
      const g = mesh.geometry
      this.triCount += g.index ? g.index.count / 3 : g.attributes.position!.count / 3
      mesh.frustumCulled = false
      const oldMat = mesh.material as T.MeshStandardMaterial
      mesh.material = makeSylviaNPRMaterial(oldMat.map || null, keyDirU, keyColU, fillColU, maxAniso)
    })
    this.sylvia.scale.setScalar(FIGURINE_SCALE)
    this.sylvia.position.copy(this.pos)
    this.sylvia.rotation.set(0, this.yaw, 0)
    this.scene.add(this.sylvia)

    this.mixer = new T.AnimationMixer(this.sylvia)
    for (const clip of gltf.animations) {
      const act = this.mixer.clipAction(clip)
      act.setLoop(T.LoopRepeat, Infinity)
      this.actions.set(clip.name, act)
    }
    this.setAnim('Idle', true)

    const springDefs: [string, number, number, number][] = [
      ['Hair1_L', 26, 6.8, 0.55], ['Hair2_L', 22, 6.0, 0.85], ['Hair3_L', 18, 5.4, 1.15],
      ['Hair1_C', 26, 6.8, 0.50], ['Hair2_C', 22, 6.0, 0.80], ['Hair3_C', 18, 5.4, 1.10],
      ['Hair1_R', 26, 6.8, 0.55], ['Hair2_R', 22, 6.0, 0.85], ['Hair3_R', 18, 5.4, 1.15],
      ['Curl1', 32, 5.8, 0.70], ['Curl2', 26, 5.2, 1.05], ['Curl3', 21, 4.8, 1.35],
      ['Ribbon1_L', 24, 6.4, 0.65], ['Ribbon2_L', 20, 5.8, 0.95], ['Ribbon3_L', 17, 5.2, 1.20],
      ['Ribbon1_R', 24, 6.4, 0.65], ['Ribbon2_R', 20, 5.8, 0.95], ['Ribbon3_R', 17, 5.2, 1.20],
    ]
    for (let i = 0; i < springDefs.length; i++) {
      const [name, stiff, damp, gain] = springDefs[i]!
      const b = this.sylvia.getObjectByName(name) as T.Bone | null
      if (!b) continue
      this.sBones.push(b)
      this.sRest.push(b.quaternion.clone())
      this.sStiff.push(stiff)
      this.sDamp.push(damp)
      this.sGain.push(gain)
      this.sPhase.push(i * 0.67)
      this.angX.push(0)
      this.velX.push(0)
      this.angZ.push(0)
      this.velZ.push(0)
      this.sKind.push(name.startsWith('Curl') ? 'curl' : name.startsWith('Ribbon') ? 'ribbon' : 'hair')
      this.sSide.push(name.endsWith('_L') ? 1 : name.endsWith('_R') ? -1 : 0)
    }
    this.headBone = this.sylvia.getObjectByName('Head') as T.Bone | null

    this.buildContactShadow()
    this.buildLiveHeroPhoto()
    this.buildWallAirConditioner()
    this.buildTabletopACRemote()
    this.buildSelfieSpotAndPrints()

    this.setPalette(this.paletteIdx)
    this.bindInput()
    this.resize()
    this.loadMs = Math.round(performance.now() - t0)
  }

  private buildContactShadow(): void {
    const tex = makeCanvasTexture(96, 96, (g) => {
      const rad = g.createRadialGradient(48, 48, 4, 48, 48, 46)
      rad.addColorStop(0, 'rgba(18, 20, 38, 0.65)')
      rad.addColorStop(0.5, 'rgba(18, 22, 40, 0.28)')
      rad.addColorStop(1, 'rgba(18, 22, 40, 0)')
      g.fillStyle = rad
      g.fillRect(0, 0, 96, 96)
    })
    this.contactShadow = new T.Mesh(
      new T.PlaneGeometry(0.16, 0.16).rotateX(-PI / 2),
      makeUnlitDisplayMat(tex, 0.9, true),
    )
    this.contactShadow.position.set(this.pos.x, SURFACE_Y + 0.004, this.pos.z)
    this.apt.decor.add(this.contactShadow)
  }

  private buildLiveHeroPhoto(): void {
    const { x, y, z, w, d } = HERO_PHOTO_ANCHOR
    const borderW = w + 0.09
    const borderD = d + 0.16

    const b = new Builder()
    b.add(new RoundedBoxGeometry(borderW, 0.026, borderD, 2, 0.005), LIP, x, y - 0.013, z + 0.032, 0.36)
    this.lounge.root.add(b.build(this.light.paint))

    this.heroBorderMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { uTime: { value: 0 }, uUnlocked: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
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
    const rimMesh = new T.Mesh(new T.PlaneGeometry(borderW + 0.08, borderD + 0.08).rotateX(-PI / 2), this.heroBorderMat)
    rimMesh.position.set(x, y + 0.002, z + 0.032)
    this.apt.decor.add(rimMesh)

    this.live2DTexture = new T.CanvasTexture(this.source2DCanvas)
    this.live2DTexture.colorSpace = T.NoColorSpace
    this.live2DTexture.generateMipmaps = false
    this.live2DTexture.minFilter = T.LinearFilter
    this.live2DTexture.magFilter = T.LinearFilter
    const liveMesh = new T.Mesh(
      new T.PlaneGeometry(w, d).rotateX(-PI / 2),
      makeUnlitDisplayMat(this.live2DTexture, 1, false),
    )
    liveMesh.position.set(x, y + 0.002, z - 0.01)
    this.apt.decor.add(liveMesh)

    this.heroCaptionTex = makeCanvasTexture(1024, 96, () => {})
    const capMesh = new T.Mesh(
      new T.PlaneGeometry(w, 0.085).rotateX(-PI / 2),
      makeUnlitDisplayMat(this.heroCaptionTex, 1, true),
    )
    capMesh.position.set(x, y + 0.003, z + d * 0.5 + 0.045)
    this.apt.decor.add(capMesh)
    this.refreshHeroCaption()
  }

  refreshHeroCaption(): void {
    const c = this.heroCaptionTex.image as HTMLCanvasElement
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    const meta = SEASON_META[this.currentSeason]
    g.fillStyle = '#2d4454'
    g.font = 'bold 42px "Songti SC","SimSun",serif'
    g.fillText('四 季 回 廊', 16, 62)
    g.fillStyle = this.acSnapped ? '#1d768e' : '#7b6852'
    g.font = '600 30px "Microsoft YaHei",sans-serif'
    g.textAlign = 'right'
    const tag = this.acSnapped ? `空调已拍入 · ${meta.name} · 金叶 ${this.collectedLeaves}/6` : `秋 · 金叶（待拍入空调解锁四季）`
    g.fillText(tag, c.width - 16, 60)
    g.textAlign = 'left'
    this.heroCaptionTex.needsUpdate = true
  }

  private buildWallAirConditioner(): void {
    const { x, y, z } = WALL_AC_ANCHOR
    const g = new Builder()
    g.add(new RoundedBoxGeometry(1.28, 0.31, 0.24, 3, 0.042), LIP, x, y, z, 0.36)
    g.add(new RoundedBoxGeometry(1.14, 0.075, 0.05, 2, 0.012), GUIDE, x, y - 0.095, z + 0.102, -0.25)
    g.add(new RoundedBoxGeometry(1.22, 0.018, 0.22, 2, 0.006), TEAL, x, y + 0.146, z, -0.05)
    g.add(new RoundedBoxGeometry(1.26, 0.012, 0.012, 2, 0.003), BRASS, x, y + 0.015, z + 0.12, 0.18)
    g.add(new RoundedBoxGeometry(0.08, 0.07, 0.18, 2, 0.014), LIP, x + 0.68, y - 0.02, z - 0.04, 0.24)
    this.lounge.root.add(g.build(this.light.paint))

    this.wallACVane = new T.Mesh(
      new RoundedBoxGeometry(1.1, 0.014, 0.075, 2, 0.004),
      new T.MeshBasicMaterial({ color: 0xebf2f7 }),
    )
    this.wallACVane.position.set(x, y - 0.115, z + 0.115)
    this.wallACVane.rotation.x = 0.05
    this.apt.decor.add(this.wallACVane)

    this.wallACLedTex = makeCanvasTexture(256, 72, () => {})
    const ledMesh = new T.Mesh(
      new T.PlaneGeometry(0.32, 0.086),
      makeUnlitDisplayMat(this.wallACLedTex, 1, true),
    )
    ledMesh.position.set(x + 0.34, y + 0.045, z + 0.123)
    this.apt.decor.add(ledMesh)
    this.refreshWallACLed()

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
      const mat = new T.MeshBasicMaterial({
        map: rTex,
        color: ribbonColors[i],
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: T.DoubleSide,
      })
      const mesh = new T.Mesh(new T.PlaneGeometry(0.38, 0.045), mat)
      mesh.position.set(x - 0.36 + i * 0.24, y - 0.24, z + 0.36)
      mesh.rotation.y = PI * 0.5
      mesh.rotation.z = -0.55
      this.apt.decor.add(mesh)
      this.acAirRibbons.push(mesh)
    }
  }

  private refreshWallACLed(): void {
    const c = this.wallACLedTex.image as HTMLCanvasElement
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    g.fillStyle = this.acAcquired ? 'rgba(16, 36, 52, 0.92)' : 'rgba(22, 32, 44, 0.72)'
    g.beginPath()
    g.roundRect(4, 4, 248, 64, 12)
    g.fill()
    g.strokeStyle = this.acAcquired ? '#7be6ff' : '#586d7d'
    g.lineWidth = 3
    g.stroke()
    g.fillStyle = this.acAcquired ? '#88f4ff' : '#96aab8'
    g.font = 'bold 30px Georgia,sans-serif'
    g.fillText(this.acAcquired ? '24°C' : 'OFF', 18, 46)
    const dots = ['#ffa8c6', '#67d2f5', '#f6bf52', '#c8ecff']
    for (let i = 0; i < 4; i++) {
      g.fillStyle = this.acAcquired ? dots[i]! : '#465866'
      g.beginPath()
      g.arc(132 + i * 28, 36, 8, 0, PI * 2)
      g.fill()
    }
    this.wallACLedTex.needsUpdate = true
  }

  private buildTabletopACRemote(): void {
    const { x, y, z } = AC_REMOTE_ANCHOR
    const cradle = new Builder()
    cradle.add(new RoundedBoxGeometry(0.12, 0.022, 0.13, 2, 0.006), BRASS, x, y + 0.011, z, 0.16)
    cradle.add(new RoundedBoxGeometry(0.095, 0.045, 0.022, 2, 0.005), GUIDE, x, y + 0.032, z - 0.045, -0.18)
    this.lounge.root.add(cradle.build(this.light.paint))

    const buildRemoteModel = (scale = 1) => {
      const grp = new T.Group()
      grp.add(
        new T.Mesh(
          new RoundedBoxGeometry(0.088 * scale, 0.155 * scale, 0.024 * scale, 2, 0.008 * scale),
          new T.MeshBasicMaterial({ color: 0xf4f7fa }),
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

    this.remoteGroup = buildRemoteModel(1.0)
    this.remoteGroup.position.set(x, y + 0.088, z + 0.006)
    this.remoteGroup.rotation.set(-0.32, -0.28, 0)
    this.apt.decor.add(this.remoteGroup)

    this.carriedRemoteCharm = buildRemoteModel(0.45)
    this.carriedRemoteCharm.visible = false
    this.apt.decor.add(this.carriedRemoteCharm)
  }

  private buildSelfieSpotAndPrints(): void {
    // Glowing 「自拍取景点」 floor marker directly in front of the Polaroid camera lens!
    const spotTex = makeCanvasTexture(256, 256, (g) => {
      g.clearRect(0, 0, 256, 256)
      // Soft glowing circular backdrop
      const rad = g.createRadialGradient(128, 128, 18, 128, 128, 118)
      rad.addColorStop(0, 'rgba(255, 232, 158, 0.36)')
      rad.addColorStop(0.75, 'rgba(138, 240, 255, 0.22)')
      rad.addColorStop(1, 'rgba(138, 240, 255, 0)')
      g.fillStyle = rad
      g.fillRect(0, 0, 256, 256)
      // Crisp Polaroid framing corner brackets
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
    this.selfieSpotMesh = new T.Mesh(
      new T.PlaneGeometry(0.32, 0.32).rotateX(-PI / 2),
      makeUnlitDisplayMat(spotTex, 0.96, true),
    )
    this.selfieSpotMesh.position.set(SELFIE_SPOT_ANCHOR.x, SURFACE_Y + 0.022, SELFIE_SPOT_ANCHOR.z)
    this.selfieSpotMesh.rotation.y = 0.52
    this.apt.decor.add(this.selfieSpotMesh)

    // Flying AC Polaroid print (Step 2)
    this.flyingPolaroidTex = makeCanvasTexture(256, 300, (g, w, h) => drawACPolaroidPrint(g, w, h, 0))
    this.flyingPolaroid = new T.Mesh(
      new T.PlaneGeometry(0.18, 0.21),
      makeUnlitDisplayMat(this.flyingPolaroidTex, 1, false),
    )
    this.flyingPolaroid.visible = false
    this.apt.decor.add(this.flyingPolaroid)

    // 01 Selfie Polaroid print (Step 3 -> rests flush against live 2D photo's left seam!)
    this.selfiePrintTex = makeCanvasTexture(256, 308, (g, w, h) => drawSelfiePolaroidCanvas(g, w, h, null, false, 0.2))
    this.selfiePrintMesh = new T.Mesh(
      new T.PlaneGeometry(0.28, 0.34),
      makeUnlitDisplayMat(this.selfiePrintTex, 1, false),
    )
    this.selfiePrintMesh.visible = false
    this.apt.decor.add(this.selfiePrintMesh)

    // Golden seam highlight flash bar along the shared left border between 01 Selfie Polaroid & Live 2D Photo!
    const seamTex = makeCanvasTexture(64, 256, (g) => {
      const grad = g.createLinearGradient(0, 0, 64, 0)
      grad.addColorStop(0, 'rgba(255, 240, 165, 0)')
      grad.addColorStop(0.5, 'rgba(255, 250, 205, 1)')
      grad.addColorStop(1, 'rgba(130, 246, 255, 0)')
      g.fillStyle = grad
      g.fillRect(0, 0, 64, 256)
    })
    this.seamHighlightMesh = new T.Mesh(
      new T.PlaneGeometry(0.085, HERO_PHOTO_ANCHOR.d + 0.14).rotateX(-PI / 2),
      makeUnlitDisplayMat(seamTex, 0, true),
    )
    this.seamHighlightMesh.position.set(
      HERO_PHOTO_ANCHOR.x - (HERO_PHOTO_ANCHOR.w + 0.09) * 0.5,
      HERO_PHOTO_ANCHOR.y + 0.008,
      HERO_PHOTO_ANCHOR.z + 0.025,
    )
    this.apt.decor.add(this.seamHighlightMesh)

    // Guiding beacon ring & spire
    this.beaconRing = new T.Mesh(
      new T.RingGeometry(0.11, 0.145, 36).rotateX(-PI / 2),
      new T.MeshBasicMaterial({ color: 0x8ef5ff, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false }),
    )
    this.beaconRing.position.set(AC_REMOTE_ANCHOR.x, SURFACE_Y + 0.015, AC_REMOTE_ANCHOR.z)
    this.apt.decor.add(this.beaconRing)

    const beamTex = makeCanvasTexture(32, 128, (g) => {
      const grd = g.createLinearGradient(0, 128, 0, 0)
      grd.addColorStop(0, 'rgba(142, 245, 255, 0.52)')
      grd.addColorStop(1, 'rgba(142, 245, 255, 0)')
      g.fillStyle = grd
      g.fillRect(0, 0, 32, 128)
    })
    this.beaconBeam = new T.Mesh(
      new T.CylinderGeometry(0.06, 0.11, 0.24, 24, 1, true),
      makeUnlitDisplayMat(beamTex, 0.72, true),
    )
    this.beaconBeam.position.set(AC_REMOTE_ANCHOR.x, SURFACE_Y + 0.13, AC_REMOTE_ANCHOR.z)
    this.apt.decor.add(this.beaconBeam)

    const flashTex = makeCanvasTexture(128, 128, (g) => {
      const rad = g.createRadialGradient(64, 64, 2, 64, 64, 64)
      rad.addColorStop(0, 'rgba(255, 254, 242, 1)')
      rad.addColorStop(0.4, 'rgba(255, 246, 200, 0.65)')
      rad.addColorStop(1, 'rgba(255, 246, 200, 0)')
      g.fillStyle = rad
      g.fillRect(0, 0, 128, 128)
    })
    this.polaroidFlashLight = new T.Mesh(
      new T.PlaneGeometry(0.65, 0.65),
      makeUnlitDisplayMat(flashTex, 0, true),
    )
    this.polaroidFlashLight.position.set(POLAROID_ANCHOR.x, SURFACE_Y + 0.16, POLAROID_ANCHOR.z)
    this.apt.decor.add(this.polaroidFlashLight)
  }

  private bindInput(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.dragId !== -1 || this.diveState !== '3d' || this.snapActive || this.selfieActive) return
      this.dragId = e.pointerId
      this.dragX = e.clientX
      this.dragY = e.clientY
      this.dragging = true
      this.canvas.setPointerCapture(e.pointerId)
    })
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.dragId) return
      const dx = e.clientX - this.dragX
      const dy = e.clientY - this.dragY
      this.dragX = e.clientX
      this.dragY = e.clientY
      this.orbitYaw -= dx * 0.0055
      this.orbitPitch = clamp(this.orbitPitch + dy * 0.0042, 0.24, 1.18)
    })
    const endDrag = (e: PointerEvent) => {
      if (e.pointerId === this.dragId) {
        this.dragId = -1
        this.dragging = false
      }
    }
    this.canvas.addEventListener('pointerup', endDrag)
    this.canvas.addEventListener('lostpointercapture', endDrag)
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.diveState !== '3d' || this.snapActive || this.selfieActive) return
        e.preventDefault()
        this.orbitDist = clamp(this.orbitDist * Math.exp(e.deltaY * 0.0007), 0.62, 2.35)
      },
      { passive: false },
    )
    this.canvas.addEventListener('dblclick', () => {
      this.orbitYaw = 0.05
      this.orbitPitch = 0.27
      this.orbitDist = 1.64
    })
  }

  setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code)
    else this.keys.delete(code)
  }

  clearKeys(): void {
    this.keys.clear()
  }

  setPalette(idx: number): void {
    this.paletteIdx = ((idx % 4) + 4) % 4
    this.light.set(this.paletteIdx)
    this.apt.palette(this.paletteIdx)
    this.lounge.palette(this.paletteIdx)
  }

  setAnim(name: AnimName, immediate = false): void {
    const next = this.actions.get(name)
    if (!next) return
    this.activeAnim = name
    if (this.activeAction === next) return
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play()
    if (this.activeAction && !immediate) {
      this.activeAction.crossFadeTo(next, 0.16, false)
    } else if (this.activeAction) {
      this.activeAction.stop()
    }
    this.activeAction = next
  }

  private stepSpring(dt: number): void {
    const invScale = 1 / Math.max(0.05, this.sylvia.scale.y)
    let vy = 0
    let vx = 0
    if (this.headBone) {
      this.headBone.getWorldPosition(this.curHeadPos)
      if (this.hasHeadPrev && dt > 0.0005) {
        this.headVel.subVectors(this.curHeadPos, this.prevHeadPos).multiplyScalar(invScale / dt)
        vy = clamp(this.headVel.y, -3.5, 3.5)
        vx = clamp(this.headVel.x, -3.0, 3.0)
      }
      this.prevHeadPos.copy(this.curHeadPos)
      this.hasHeadPrev = true
    }
    const anim = this.activeAnim
    const motionBoost = anim === 'Walk' ? 1.55 : anim === 'Jump' ? 2.1 : anim === 'Interact' ? 1.25 : 0.78
    const windFreq = anim === 'Walk' ? 4.8 : anim === 'Jump' ? 3.6 : 1.8
    for (let i = 0; i < this.sBones.length; i++) {
      const g = this.sGain[i]!
      const ph = this.sPhase[i]!
      const kind = this.sKind[i]!
      let tx = 0
      let tz = 0
      if (kind === 'curl') {
        tx = (-vy * 0.055 + sin(this.clock * windFreq * 1.2 + ph) * 0.042 * motionBoost) * g
        tz = (vx * 0.04 + cos(this.clock * windFreq + ph) * 0.075 * motionBoost) * g
      } else if (kind === 'ribbon') {
        const outBias = this.sSide[i]! * 0.045
        tx = (abs(vy) * 0.04 + (anim === 'Walk' ? 0.08 : 0) + sin(this.clock * windFreq + ph) * 0.045 * motionBoost) * g
        tz = (outBias + sin(this.clock * windFreq * 0.9 + ph) * 0.055 * motionBoost) * g
      } else {
        tx =
          (max(0, -vy * 0.04) +
            (anim === 'Walk' ? 0.075 : anim === 'Jump' ? 0.095 : 0.015) +
            sin(this.clock * windFreq * 0.85 + ph) * 0.032 * motionBoost) *
          g
        tz = (vx * 0.035 + sin(this.clock * windFreq + ph) * 0.058 * motionBoost) * g
      }
      const k = this.sStiff[i]!
      const d = this.sDamp[i]!
      this.velX[i]! += ((tx - this.angX[i]!) * k - this.velX[i]! * d) * dt
      this.velZ[i]! += ((tz - this.angZ[i]!) * k - this.velZ[i]! * d) * dt
      this.angX[i] = clamp(this.angX[i]! + this.velX[i]! * dt, -0.26, 0.28)
      this.angZ[i] = clamp(this.angZ[i]! + this.velZ[i]! * dt, -0.26, 0.26)
      this.tmpEuler.set(this.angX[i]!, 0, this.angZ[i]!, 'XYZ')
      this.tmpQ.setFromEuler(this.tmpEuler)
      this.sBones[i]!.quaternion.copy(this.sRest[i]!).multiply(this.tmpQ)
    }
  }

  getNearbyTarget(): InteractTarget {
    if (this.snapActive || this.selfieActive || this.diveState !== '3d') return null
    const dAC = hypot(this.pos.x - AC_REMOTE_ANCHOR.x, this.pos.z - AC_REMOTE_ANCHOR.z)
    const dPol = hypot(this.pos.x - POLAROID_ANCHOR.x, this.pos.z - POLAROID_ANCHOR.z)
    const dSelfie = hypot(this.pos.x - SELFIE_SPOT_ANCHOR.x, this.pos.z - SELFIE_SPOT_ANCHOR.z)

    if (!this.acAcquired && dAC <= 0.44) return 'ac'
    if (this.acAcquired && !this.acSnapped && dPol <= 0.48 && dSelfie > 0.26) return 'polaroid'
    if (dSelfie <= 0.36) return 'selfie'
    if (this.acAcquired && !this.acSnapped && dPol <= 0.5) return 'polaroid'
    if (this.acSnapped && dPol <= 0.46) return 'selfie'
    if (!this.acAcquired && dAC <= 0.52) return 'ac'
    return null
  }

  triggerJump(): void {
    if (this.snapActive || this.selfieActive || this.diveState !== '3d' || !this.onGround) return
    this.vel.y = 1.68
    this.onGround = false
    this.setAnim('Jump')
  }

  triggerInteract(): boolean {
    if (this.snapActive || this.selfieActive || this.diveState !== '3d') return false
    const target = this.getNearbyTarget()
    if (target === 'ac') {
      if (this.acAcquired) {
        this.callbacks.onToast('已持有空调遥控器 — 请前往右侧拍立得按 E 拍下墙面空调', 2.2)
        return true
      }
      this.acAcquired = true
      this.interactTimer = 0.65
      this.setAnim('Interact')
      this.remoteGroup.visible = false
      this.carriedRemoteCharm.visible = true
      this.refreshWallACLed()
      this.callbacks.onChimeSfx?.()
      this.callbacks.onACAcquired()
      this.callbacks.onToast('已获取「空调遥控器」— 前往拍立得按 E 拍下墙面空调入画', 3.0)
      return true
    }

    if (target === 'polaroid') {
      if (!this.acAcquired) {
        this.callbacks.onToast('请先走近桌上的「空调遥控器」按 E 获取空调！', 2.2)
        return true
      }
      if (this.acSnapped) {
        this.callbacks.onToast('请站到拍立得镜头前的「自拍取景点」按 E 自拍入画！', 2.2)
        return true
      }
      this.interactTimer = 0.85
      this.setAnim('Interact')
      this.snapActive = true
      this.snapTimer = 0
      this.snapFlashFired = false
      this.keys.clear()
      this.callbacks.onSnapPhase?.('viewfinder', 0)
      return true
    }

    if (target === 'selfie') {
      // Unified rule: 「拍什么，什么就进画片！」 -> Selfie Polaroid Entry!
      this.startSelfieSequence()
      return true
    }

    if (!this.acAcquired) {
      this.callbacks.onToast('步骤 1/3：走近桌上的「空调遥控器」按 E 获取空调', 2.0)
    } else if (!this.acSnapped) {
      this.callbacks.onToast('步骤 2/3：走近右侧「拍立得相机」按 E 将空调拍入 2D 相片', 2.0)
    } else {
      this.callbacks.onToast('步骤 3/3：站到拍立得镜头前的「自拍取景点」按 E 自拍入画！', 2.2)
    }
    return false
  }

  startSelfieSequence(): void {
    if (this.selfieActive || this.snapActive) return
    this.selfieActive = true
    this.selfieTimer = 0
    this.selfieCapturePending = true
    this.selfieFlashFired = false
    this.keys.clear()
    this.vel.set(0, 0, 0)
    this.onGround = true
    // Position cleanly on Selfie Spot facing the Polaroid camera lens & strike playful Interact pose!
    this.pos.set(SELFIE_SPOT_ANCHOR.x, SURFACE_Y, SELFIE_SPOT_ANCHOR.z)
    this.yaw = Math.atan2(POLAROID_ANCHOR.x - SELFIE_SPOT_ANCHOR.x, POLAROID_ANCHOR.z - SELFIE_SPOT_ANCHOR.z)
    this.sylvia.position.copy(this.pos)
    this.sylvia.rotation.set(0, this.yaw, 0)
    this.setAnim('Interact', true)
    this.callbacks.onSnapPhase?.('selfie-viewfinder', 0)
  }

  startEnter2D(): void {
    if (this.diveState === 'entering2d') return
    this.diveState = 'entering2d'
    this.diveProgress = 0
    this.keys.clear()
  }

  returnFrom2D(fromPrinter: boolean): void {
    this.selfieActive = false
    this.diveState = 'exiting2d'
    this.diveProgress = 1
    this.keys.clear()
    // Reappear Q-Sylvia on the giant tabletop!
    this.sylvia.visible = true
    this.contactShadow.visible = true
    this.carriedRemoteCharm.visible = this.acAcquired
    ;(this.seamHighlightMesh.material as T.ShaderMaterial).uniforms.opacity!.value = 0

    // If a selfie was taken, keep the EMPTY 01 Selfie Polaroid resting flush beside the live 2D photo!
    if (this.selfieCompleted) {
      const c = this.selfiePrintTex.image as HTMLCanvasElement
      drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, null, true, 1)
      this.selfiePrintTex.needsUpdate = true
      this.selfiePrintMesh.visible = true
      this.selfiePrintMesh.position.set(SELFIE_PRINT_REST.x, SELFIE_PRINT_REST.y, SELFIE_PRINT_REST.z)
      this.selfiePrintMesh.rotation.set(-PI / 2, 0, 0.04)
      this.selfiePrintMesh.scale.setScalar(1)
    }

    if (fromPrinter) {
      const sp = TABLETOP_ANCHORS.miniPrinter.figurineSpawn
      this.pos.set(sp.x, SURFACE_Y, sp.z)
      this.yaw = sp.yaw
    } else {
      this.pos.set(SYLVIA_INITIAL.x, SURFACE_Y, SYLVIA_INITIAL.z)
      this.yaw = SYLVIA_INITIAL.yaw
    }
    this.vel.set(0, 0, 0)
    this.onGround = true
    this.sylvia.position.copy(this.pos)
    this.sylvia.rotation.set(0, this.yaw, 0)
    this.setAnim('Idle', true)
    this.refreshHeroCaption()
    this.mark2DDirty()
  }

  sync2DState(season: SeasonId, leaves: number, acUnlocked: boolean): void {
    this.currentSeason = season
    this.collectedLeaves = leaves
    if (acUnlocked && !this.acSnapped) {
      this.acAcquired = true
      this.acSnapped = true
      this.remoteGroup.visible = false
      if (this.sylvia.visible) this.carriedRemoteCharm.visible = true
      this.refreshWallACLed()
    }
    this.refreshHeroCaption()
  }

  mark2DDirty(): void {
    if (this.live2DTexture) this.live2DTexture.needsUpdate = true
  }

  resize(): void {
    const w = max(1, this.canvas.clientWidth || window.innerWidth)
    const h = max(1, this.canvas.clientHeight || window.innerHeight)
    this.renderer.setPixelRatio(min(window.devicePixelRatio || 1, max(1, Math.sqrt(2200000 / (w * h)))))
    this.renderer.setSize(w, h, false)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
  }

  private stepMovement(dt: number): void {
    if (this.snapActive || this.selfieActive || this.diveState !== '3d') return
    const right = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'))
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown'))
    const len = hypot(right, forward)
    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.12 : 0.72

    if (len > 0.05) {
      const nr = right / len
      const nf = forward / len
      const camFwdX = -sin(this.orbitYaw)
      const camFwdZ = -cos(this.orbitYaw)
      const camRightX = cos(this.orbitYaw)
      const camRightZ = -sin(this.orbitYaw)
      const moveX = camRightX * nr + camFwdX * nf
      const moveZ = camRightZ * nr + camFwdZ * nf
      this.vel.x = lerp(this.vel.x, moveX * speed, 1 - Math.exp(-dt * 16))
      this.vel.z = lerp(this.vel.z, moveZ * speed, 1 - Math.exp(-dt * 16))
      const targetYaw = Math.atan2(moveX, moveZ)
      const diff = Math.atan2(sin(targetYaw - this.yaw), cos(targetYaw - this.yaw))
      this.yaw += diff * (1 - Math.exp(-dt * 14))
    } else {
      this.vel.x = lerp(this.vel.x, 0, 1 - Math.exp(-dt * 18))
      this.vel.z = lerp(this.vel.z, 0, 1 - Math.exp(-dt * 18))
    }

    if (!this.onGround) this.vel.y -= 6.8 * dt
    this.pos.x += this.vel.x * dt
    this.pos.z += this.vel.z * dt
    this.pos.y += this.vel.y * dt

    if (this.pos.y <= SURFACE_Y) {
      this.pos.y = SURFACE_Y
      this.vel.y = 0
      this.onGround = true
    }

    const box = TABLETOP_ANCHORS.safeWalkableBox
    this.pos.x = clamp(this.pos.x, box.minX, box.maxX)
    this.pos.z = clamp(this.pos.z, box.minZ, box.maxZ)

    const figR = 0.065
    for (const [cx, cz, cr] of PROP_COLLIDERS) {
      const dx = this.pos.x - cx
      const dz = this.pos.z - cz
      const d = hypot(dx, dz)
      const minD = cr + figR
      if (d < minD) {
        const inv = d > 0.0001 ? 1 / d : 1
        this.pos.x = cx + (d > 0.0001 ? dx * inv : 1) * minD
        this.pos.z = cz + (d > 0.0001 ? dz * inv : 0) * minD
      }
    }

    this.interactTimer = max(0, this.interactTimer - dt)
    const horizSpeed = hypot(this.vel.x, this.vel.z)
    if (!this.onGround) this.setAnim('Jump')
    else if (this.interactTimer > 0) this.setAnim('Interact')
    else if (horizSpeed > 0.08) this.setAnim('Walk')
    else this.setAnim('Idle')
  }

  private stepSnapSequence(dt: number): void {
    if (!this.snapActive) return
    this.snapTimer += dt
    const t = this.snapTimer
    if (t < 0.65) {
      this.callbacks.onSnapPhase?.('viewfinder', t / 0.65)
    } else if (!this.snapFlashFired) {
      this.snapFlashFired = true
      this.callbacks.onShutterSfx?.()
      this.callbacks.onSnapPhase?.('flash', 0)
      this.flyingPolaroid.visible = true
      const c = this.flyingPolaroidTex.image as HTMLCanvasElement
      drawACPolaroidPrint(c.getContext('2d')!, c.width, c.height, 0.15)
      this.flyingPolaroidTex.needsUpdate = true
    }

    if (t >= 0.65 && t < 2.05) {
      const k = clamp((t - 0.65) / 1.4, 0, 1)
      const ease = k * k * (3 - 2 * k)
      const c = this.flyingPolaroidTex.image as HTMLCanvasElement
      drawACPolaroidPrint(c.getContext('2d')!, c.width, c.height, clamp(k * 1.45, 0.15, 1))
      this.flyingPolaroidTex.needsUpdate = true

      const sx = POLAROID_ANCHOR.x - 0.08
      const sy = SURFACE_Y + 0.12
      const sz = POLAROID_ANCHOR.z + 0.06
      const ex = HERO_PHOTO_ANCHOR.x
      const ey = HERO_PHOTO_ANCHOR.y + 0.02
      const ez = HERO_PHOTO_ANCHOR.z
      const arcLift = sin(k * PI) * 0.44
      this.flyingPolaroid.position.set(lerp(sx, ex, ease), lerp(sy, ey, ease) + arcLift, lerp(sz, ez, ease))
      this.flyingPolaroid.rotation.set(lerp(-0.45, -PI * 0.5, ease), lerp(-0.5, 0, ease), sin(k * PI) * 0.22)
      const s = k > 0.85 ? lerp(1, 0.15, (k - 0.85) / 0.15) : 1 + sin(k * PI) * 0.25
      this.flyingPolaroid.scale.setScalar(s)

      const flashAlpha = clamp(1 - (t - 0.65) / 0.2, 0, 1)
      ;(this.polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = flashAlpha
      this.polaroidFlashLight.lookAt(this.cam.position)
      this.callbacks.onSnapPhase?.(t < 0.85 ? 'flash' : 'flying', t < 0.85 ? 1 - flashAlpha : k)
    } else if (t >= 2.05) {
      this.snapActive = false
      this.flyingPolaroid.visible = false
      ;(this.polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = 0
      this.acSnapped = true
      this.refreshHeroCaption()
      this.callbacks.onChimeSfx?.()
      this.callbacks.onACSnapped()
      this.callbacks.onSnapPhase?.('merged', 1)
      this.callbacks.onToast('空调已拍入 2D 相片！现在站到拍立得镜头前「自拍取景点」按 E 自拍入画！', 3.6)
    }
  }

  private stepSelfieSequence(dt: number): void {
    if (!this.selfieActive) return
    this.selfieTimer += dt
    const t = this.selfieTimer

    if (t < 0.78) {
      this.setAnim('Interact')
      this.callbacks.onSnapPhase?.('selfie-viewfinder', t / 0.78)
      return
    }

    if (!this.selfieFlashFired) {
      this.selfieFlashFired = true
      this.callbacks.onShutterSfx?.()
      // Q-Sylvia VANISHES from the 3D tabletop right as the Polaroid selfie flash fires!
      this.sylvia.visible = false
      this.contactShadow.visible = false
      this.carriedRemoteCharm.visible = false
      this.selfieCompleted = true
      this.selfiePrintMesh.visible = true
      const c = this.selfiePrintTex.image as HTMLCanvasElement
      drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, this.capturedSelfieBuffer, false, 0.25)
      this.selfiePrintTex.needsUpdate = true
    }

    if (t < 2.04) {
      // Developing 01 Selfie Polaroid ejects from camera & slides flush to the left seam of Live 2D Photo!
      const flashAlpha = clamp(1 - (t - 0.78) / 0.2, 0, 1)
      ;(this.polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = flashAlpha
      this.polaroidFlashLight.lookAt(this.cam.position)

      const k = clamp((t - 0.82) / 1.2, 0, 1)
      const ease = k * k * (3 - 2 * k)
      const c = this.selfiePrintTex.image as HTMLCanvasElement
      drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, this.capturedSelfieBuffer, false, clamp(0.25 + k * 1.15, 0.25, 1))
      this.selfiePrintTex.needsUpdate = true

      const sx = POLAROID_ANCHOR.x - 0.14
      const sy = SURFACE_Y + 0.1
      const sz = POLAROID_ANCHOR.z - 0.08
      const arcLift = sin(k * PI) * 0.34
      this.selfiePrintMesh.position.set(
        lerp(sx, SELFIE_PRINT_REST.x, ease),
        lerp(sy, SELFIE_PRINT_REST.y, ease) + arcLift,
        lerp(sz, SELFIE_PRINT_REST.z, ease),
      )
      this.selfiePrintMesh.rotation.set(lerp(-0.4, -PI * 0.5, ease), 0, lerp(-0.32, 0.03, ease))
      this.selfiePrintMesh.scale.setScalar(1 + sin(k * PI) * 0.12)

      this.callbacks.onSnapPhase?.(t < 0.98 ? 'selfie-flash' : 'selfie-eject', t < 0.98 ? 1 - flashAlpha : k)
      return
    }

    if (t < 2.38) {
      // Golden seam highlight flashes across the shared border between 01 Selfie Polaroid & Live 2D Photo!
      ;(this.polaroidFlashLight.material as T.ShaderMaterial).uniforms.opacity!.value = 0
      const sk = clamp((t - 2.04) / 0.34, 0, 1)
      const glow = sin(sk * PI)
      ;(this.seamHighlightMesh.material as T.ShaderMaterial).uniforms.opacity!.value = glow * 0.96
      this.selfiePrintMesh.position.set(SELFIE_PRINT_REST.x, SELFIE_PRINT_REST.y, SELFIE_PRINT_REST.z)
      this.selfiePrintMesh.rotation.set(-PI * 0.5, 0, 0.03)
      if (sk > 0.5) {
        const c = this.selfiePrintTex.image as HTMLCanvasElement
        drawSelfiePolaroidCanvas(c.getContext('2d')!, c.width, c.height, null, true, 1)
        this.selfiePrintTex.needsUpdate = true
      }
      this.callbacks.onSnapPhase?.('selfie-seam', sk)
      return
    }

    if (t < 3.05) {
      // Smooth one-take camera dive straight into full-screen 2D 《四季回廊》!
      ;(this.seamHighlightMesh.material as T.ShaderMaterial).uniforms.opacity!.value = 0
      const dk = clamp((t - 2.38) / 0.67, 0, 1)
      this.diveProgress = dk
      this.callbacks.onSnapPhase?.('selfie-dive', dk)
      return
    }

    // Complete -> enter 2D!
    this.selfieActive = false
    this.diveProgress = 0
    this.callbacks.onChimeSfx?.()
    this.callbacks.onSnapPhase?.('idle', 0)
    this.callbacks.onEnter2D()
  }

  private updateAnimatedProps(dt: number): void {
    const targetVane = this.acAcquired ? 0.88 : 0.06
    this.wallACVane.rotation.x = lerp(this.wallACVane.rotation.x, targetVane, 1 - Math.exp(-dt * 6))
    for (let i = 0; i < this.acAirRibbons.length; i++) {
      const m = this.acAirRibbons[i]!
      const phase = (this.clock * 0.72 + i * 0.25) % 1
      m.position.set(
        WALL_AC_ANCHOR.x - 0.36 + i * 0.24 + sin(this.clock * 2.2 + i) * 0.03,
        WALL_AC_ANCHOR.y - 0.15 - phase * 0.42,
        WALL_AC_ANCHOR.z + 0.16 + phase * 0.72,
      )
      ;(m.material as T.MeshBasicMaterial).opacity = this.acAcquired ? sin(phase * PI) * 0.42 : 0
    }

    if (this.remoteGroup.visible) {
      this.remoteGroup.position.y = AC_REMOTE_ANCHOR.y + 0.092 + sin(this.clock * 2.6) * 0.008
    }

    if (this.carriedRemoteCharm.visible) {
      const rightX = cos(this.yaw)
      const rightZ = -sin(this.yaw)
      this.carriedRemoteCharm.position.set(
        this.pos.x + rightX * 0.11,
        this.pos.y + 0.17 + sin(this.clock * 3.4) * 0.012,
        this.pos.z + rightZ * 0.11,
      )
      this.carriedRemoteCharm.rotation.y = this.yaw + sin(this.clock * 1.8) * 0.25
    }
    this.carriedRemoteCharm.visible = this.acAcquired && this.sylvia.visible && !this.selfieActive

    this.heroBorderMat.uniforms.uTime!.value = this.clock
    this.heroBorderMat.uniforms.uUnlocked!.value = lerp(
      this.heroBorderMat.uniforms.uUnlocked!.value as number,
      this.acSnapped ? 1 : 0,
      1 - Math.exp(-dt * 5),
    )

    // Subtle breathing glow on the Selfie Spot floor marker
    const spotPulse = 0.85 + 0.15 * sin(this.clock * 3.8)
    ;(this.selfieSpotMesh.material as T.ShaderMaterial).uniforms.opacity!.value = this.acSnapped ? spotPulse : 0.65

    // Guiding beacon along the 3-step Polaroid loop: ① AC Remote -> ② Polaroid Camera -> ③ Selfie Spot!
    let bx: number = SELFIE_SPOT_ANCHOR.x
    let bz: number = SELFIE_SPOT_ANCHOR.z
    let col = 0xffe48c
    let rScale = 1.05
    if (!this.acAcquired) {
      bx = AC_REMOTE_ANCHOR.x
      bz = AC_REMOTE_ANCHOR.z
      col = 0x7ef2ff
      rScale = 0.95
    } else if (!this.acSnapped) {
      bx = POLAROID_ANCHOR.x
      bz = POLAROID_ANCHOR.z
      col = 0xffb670
      rScale = 1.3
    } else {
      bx = SELFIE_SPOT_ANCHOR.x
      bz = SELFIE_SPOT_ANCHOR.z
      col = 0xffe592
      rScale = 1.15
    }
    this.beaconRing.visible = this.diveState === '3d' && !this.snapActive && !this.selfieActive
    this.beaconBeam.visible = this.beaconRing.visible
    if (this.beaconRing.visible) {
      const pulse = 1 + 0.14 * sin(this.clock * 4.2)
      this.beaconRing.position.set(bx, SURFACE_Y + 0.015, bz)
      this.beaconRing.scale.setScalar(rScale * pulse)
      ;(this.beaconRing.material as T.MeshBasicMaterial).color.setHex(col)
      this.beaconBeam.position.set(bx, SURFACE_Y + 0.135, bz)
      this.beaconBeam.scale.set(rScale, 1, rScale)
    }
  }

  private updateCamera(dt: number): void {
    const targetX = lerp(this.pos.x, HERO_PHOTO_ANCHOR.x + 0.35, 0.22)
    const targetY = this.pos.y + 0.22
    const targetZ = lerp(this.pos.z, HERO_PHOTO_ANCHOR.z - 0.12, 0.2)
    const baseTarget = new T.Vector3(targetX, targetY, targetZ)
    const horiz = this.orbitDist * cos(this.orbitPitch)
    const baseEye = new T.Vector3(
      targetX + sin(this.orbitYaw) * horiz,
      targetY + this.orbitDist * sin(this.orbitPitch),
      targetZ + cos(this.orbitYaw) * horiz,
    )
    baseEye.x = clamp(baseEye.x, -4.05, 4.05)
    baseEye.y = clamp(baseEye.y, SURFACE_Y + 0.27, 2.66)
    baseEye.z = clamp(baseEye.z, 4.58, 10.62)

    if (this.snapActive) {
      const t = this.snapTimer
      if (t < 0.78) {
        const k = clamp(t / 0.55, 0, 1)
        const e = k * k * (3 - 2 * k)
        const vfEye = new T.Vector3(POLAROID_ANCHOR.x - 0.18, SURFACE_Y + 0.42, POLAROID_ANCHOR.z + 0.36)
        const vfLook = new T.Vector3(WALL_AC_ANCHOR.x, WALL_AC_ANCHOR.y - 0.08, WALL_AC_ANCHOR.z)
        this.cam.position.lerpVectors(baseEye, vfEye, e)
        this.lookTarget.lerpVectors(baseTarget, vfLook, e)
      } else {
        const k = clamp((t - 0.78) / 1.2, 0, 1)
        const e = k * k * (3 - 2 * k)
        const followEye = new T.Vector3(
          lerp(POLAROID_ANCHOR.x - 0.18, HERO_PHOTO_ANCHOR.x + 0.32, e),
          lerp(SURFACE_Y + 0.58, SURFACE_Y + 0.92, e),
          lerp(POLAROID_ANCHOR.z + 0.55, HERO_PHOTO_ANCHOR.z + 0.96, e),
        )
        this.cam.position.lerp(followEye, 1 - Math.exp(-dt * 8))
        this.lookTarget.lerp(
          this.flyingPolaroid.visible ? this.flyingPolaroid.position : new T.Vector3(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y, HERO_PHOTO_ANCHOR.z),
          1 - Math.exp(-dt * 9),
        )
      }
      this.cam.lookAt(this.lookTarget)
      return
    }

    if (this.selfieActive) {
      const t = this.selfieTimer
      if (t < 0.8) {
        // Polaroid Selfie Viewfinder from the camera lens framing Q-Sylvia's face & upper body!
        const vfEye = new T.Vector3(POLAROID_ANCHOR.x - 0.04, SURFACE_Y + 0.155, POLAROID_ANCHOR.z - 0.03)
        const vfLook = new T.Vector3(SELFIE_SPOT_ANCHOR.x, SURFACE_Y + 0.125, SELFIE_SPOT_ANCHOR.z)
        const k = clamp(t / 0.32, 0, 1)
        const e = k * k * (3 - 2 * k)
        this.cam.position.lerpVectors(baseEye, vfEye, e)
        this.lookTarget.lerpVectors(baseTarget, vfLook, e)
        this.cam.lookAt(this.lookTarget)
        return
      }
      if (t < 2.38) {
        // Pull back smoothly over tabletop showing vanished Sylvia spot, then sweeping left to the 01 Selfie Polaroid sliding flush to Live 2D Photo!
        const k = clamp((t - 0.8) / 1.24, 0, 1)
        const e = k * k * (3 - 2 * k)
        const overviewEye = new T.Vector3(lerp(1.18, -0.05, e), lerp(SURFACE_Y + 0.78, SURFACE_Y + 1.05, e), lerp(8.18, 8.38, e))
        const overviewLook = new T.Vector3(lerp(1.18, -0.06, e), SURFACE_Y + 0.04, lerp(7.02, 7.46, e))
        if (t < 0.88) {
          this.cam.position.copy(overviewEye)
          this.lookTarget.copy(overviewLook)
        } else {
          this.cam.position.lerp(overviewEye, 1 - Math.exp(-dt * 8.5))
          this.lookTarget.lerp(overviewLook, 1 - Math.exp(-dt * 9.5))
        }
        this.cam.lookAt(this.lookTarget)
        return
      }
      // 2.38 .. 3.05: Smooth one-take dive straight into the Live 2D Hero Photo!
      const dk = clamp((t - 2.38) / 0.67, 0, 1)
      const e = dk * dk * dk * (dk * (dk * 6 - 15) + 10)
      const startEye = new T.Vector3(-0.05, SURFACE_Y + 1.05, 8.38)
      const photoCenter = new T.Vector3(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y, HERO_PHOTO_ANCHOR.z - 0.01)
      const fitDist = HERO_PHOTO_ANCHOR.d / (2 * Math.tan((this.cam.fov * PI) / 360))
      const diveEye = new T.Vector3(photoCenter.x, photoCenter.y + max(0.32, fitDist * 0.96), photoCenter.z + 0.008)
      this.cam.position.lerpVectors(startEye, diveEye, e)
      this.lookTarget.lerpVectors(new T.Vector3(-0.06, SURFACE_Y + 0.04, 7.46), photoCenter, e)
      this.cam.lookAt(this.lookTarget)
      return
    }

    if (this.diveState !== '3d') {
      const speed = this.diveState === 'entering2d' ? 1.38 : -1.55
      this.diveProgress = clamp(this.diveProgress + speed * dt, 0, 1)
      const k = this.diveProgress
      const e = k * k * k * (k * (k * 6 - 15) + 10)
      const photoCenter = new T.Vector3(HERO_PHOTO_ANCHOR.x, HERO_PHOTO_ANCHOR.y, HERO_PHOTO_ANCHOR.z - 0.01)
      const fitDist = HERO_PHOTO_ANCHOR.d / (2 * Math.tan((this.cam.fov * PI) / 360))
      const diveEye = new T.Vector3(photoCenter.x, photoCenter.y + max(0.32, fitDist * 0.96), photoCenter.z + 0.008)
      this.cam.position.lerpVectors(baseEye, diveEye, e)
      this.lookTarget.lerpVectors(baseTarget, photoCenter, e)
      this.cam.lookAt(this.lookTarget)
      if (this.diveState === 'entering2d' && this.diveProgress >= 1) {
        this.diveState = '3d'
        this.diveProgress = 0
        this.callbacks.onEnter2D()
      } else if (this.diveState === 'exiting2d' && this.diveProgress <= 0) {
        this.diveState = '3d'
        this.diveProgress = 0
      }
      return
    }

    this.cam.position.lerp(baseEye, 1 - Math.exp(-dt * 12))
    this.lookTarget.lerp(baseTarget, 1 - Math.exp(-dt * 12))
    this.cam.lookAt(this.lookTarget)
  }

  step(dt: number, upload2D = false): void {
    const clamped = min(dt, 0.05)
    this.clock += clamped
    this.stepMovement(clamped)
    this.stepSnapSequence(clamped)
    this.stepSelfieSequence(clamped)
    this.updateAnimatedProps(clamped)

    this.sylvia.position.copy(this.pos)
    this.sylvia.rotation.set(0, this.yaw, 0)
    this.contactShadow.position.set(this.pos.x, SURFACE_Y + 0.004, this.pos.z)
    this.contactShadow.scale.setScalar(clamp(1 - (this.pos.y - SURFACE_Y) * 1.4, 0.45, 1))

    this.mixer.update(clamped)
    this.sylvia.updateMatrixWorld(true)
    this.stepSpring(clamped)
    this.updateCamera(clamped)

    if (upload2D) this.live2DTexture.needsUpdate = true

    this.light.draw(this.cam, this.clock, this.pos, false, true, 15, this.apt.exterior, this.apt.decor, false, null)

    // Synchronously capture Q-Sylvia's REAL 3D Selfie frame right off the WebGL2 framebuffer at viewfinder lock!
    if (this.selfieActive && this.selfieCapturePending && this.selfieTimer >= 0.48 && this.sylvia.visible) {
      this.selfieCapturePending = false
      const bctx = this.capturedSelfieBuffer.getContext('2d')!
      const cw = this.canvas.width
      const ch = this.canvas.height
      const size = Math.min(cw, ch) * 0.82
      bctx.drawImage(this.canvas, (cw - size) * 0.5, (ch - size) * 0.46, size, size, 0, 0, 256, 256)
    }
  }

  snapCameraImmediate(): void {
    const targetX = lerp(this.pos.x, HERO_PHOTO_ANCHOR.x + 0.35, 0.22)
    const targetY = this.pos.y + 0.22
    const targetZ = lerp(this.pos.z, HERO_PHOTO_ANCHOR.z - 0.12, 0.2)
    const horiz = this.orbitDist * cos(this.orbitPitch)
    this.cam.position.set(
      clamp(targetX + sin(this.orbitYaw) * horiz, -4.05, 4.05),
      clamp(targetY + this.orbitDist * sin(this.orbitPitch), SURFACE_Y + 0.27, 2.66),
      clamp(targetZ + cos(this.orbitYaw) * horiz, 4.58, 10.62),
    )
    this.lookTarget.set(targetX, targetY, targetZ)
    this.cam.lookAt(this.lookTarget)
  }

  teleportTo(target: 'spawn' | 'ac' | 'polaroid' | 'selfie'): void {
    if (target === 'spawn') {
      this.pos.set(SYLVIA_INITIAL.x, SURFACE_Y, SYLVIA_INITIAL.z)
      this.yaw = SYLVIA_INITIAL.yaw
    } else if (target === 'ac') {
      this.pos.set(AC_REMOTE_ANCHOR.x - 0.18, SURFACE_Y, AC_REMOTE_ANCHOR.z + 0.14)
      this.yaw = 0.92
    } else if (target === 'polaroid') {
      this.pos.set(POLAROID_ANCHOR.x - 0.24, SURFACE_Y, POLAROID_ANCHOR.z + 0.24)
      this.yaw = 0.82
    } else {
      this.pos.set(SELFIE_SPOT_ANCHOR.x, SURFACE_Y, SELFIE_SPOT_ANCHOR.z)
      this.yaw = Math.atan2(POLAROID_ANCHOR.x - SELFIE_SPOT_ANCHOR.x, POLAROID_ANCHOR.z - SELFIE_SPOT_ANCHOR.z)
    }
    this.vel.set(0, 0, 0)
    this.onGround = true
    this.sylvia.position.copy(this.pos)
    this.sylvia.rotation.set(0, this.yaw, 0)
    this.snapCameraImmediate()
  }

  getMetrics(): World3DMetrics {
    const hairDelta = this.sBones.reduce((acc, b, i) => acc + b.quaternion.angleTo(this.sRest[i]!), 0)
    return {
      loadMs: this.loadMs,
      meshCount: this.meshCount,
      triCount: Math.round(this.triCount),
      boneCount: this.boneCount,
      springBones: this.sBones.length,
      animations: [...this.actions.keys()],
      activeAnim: this.activeAnim,
      heightCm: Math.round(148 * this.sylvia.scale.y * 10) / 10,
      springAngleSum: Number(hairDelta.toFixed(4)),
      sylviaPos: [Number(this.pos.x.toFixed(3)), Number(this.pos.y.toFixed(3)), Number(this.pos.z.toFixed(3))],
      sylviaVisible: this.sylvia.visible,
      camPos: [
        Number(this.cam.position.x.toFixed(3)),
        Number(this.cam.position.y.toFixed(3)),
        Number(this.cam.position.z.toFixed(3)),
      ],
      acAcquired: this.acAcquired,
      acSnapped: this.acSnapped,
      selfieCompleted: this.selfieCompleted,
      selfiePhotoVisible: this.selfiePrintMesh.visible,
      snapActive: this.snapActive,
      selfieActive: this.selfieActive,
      diveProgress: Number(this.diveProgress.toFixed(3)),
      nearbyTarget: this.getNearbyTarget(),
    }
  }
}
