/**
 * Main controller for 《相纸升维 · 蓝光打印过渡演示》.
 *
 * Implements the user's finalized 2D -> 3D seamless transition design:
 * 1. In-place photo elevation (no horizontal pan to the corner printer; gaze stays locked on Sylvia).
 * 2. Two-layer blue cloud-map printing (soft blue-cyan hologram shell + 2,800 surface point-cloud
 *    rising first, followed by a bright cyan horizontal scan ring sweeping bottom-to-top from soles
 *    to ahoge tip with luminous curing cut front & micro print-layer striations).
 * 3. Dual-paced overlapping rhythm (first-time ~2.2s showcase / subsequent ~1.1s fast-cut, plus
 *    interactive 0%–100% scrubber slider for frozen 360° frame-by-frame inspection).
 * 4. 2D/3D spatial continuity (2D Sylvia dissolves into a translucent pale-blue anchor silhouette
 *    marking the return-to-2D safe point; 3D Q-Sylvia emerges directly above her 2D feet and unlocks
 *    18-bone spring physics + WASD tabletop movement upon completion).
 */

import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { lighting, LIP } from '@modern-room/roomLight.ts'
import { room } from '@modern-room/apartment.ts'
import { livingRoom } from '@modern-room/living-room.ts'
import { returnWall } from '@modern-room/walk-decor.ts'
import { Builder } from '@modern-room/forms.ts'
import { TABLETOP_ANCHORS, TABLETOP_BOUNDS } from '@world3d/tabletop-anchors.ts'
import { Scene2DCourtyard, STAGE_H, STAGE_W, type Assets2D, type SkyMode } from './scene2d.ts'
import { BlueCloudPrintFX, createPrintUniforms, makePrintableSylviaNPRMaterial } from './print-fx.ts'

declare const heroGlb: string
declare const assets2d: Assets2D

type AnimName = 'Idle' | 'Walk' | 'Jump' | 'Interact'
type PaceMode = 'auto' | 'first' | 'fast'
type AppState = '2d' | 'printing' | 'scrubbing' | '3d' | 'diving2d'

const PI = Math.PI
const { sin, cos, abs, hypot, min, max, tan } = Math
const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

const FIGURINE_SCALE = 0.1223 // exact 18.1 cm Q-version figurine (15–20 cm spec)
const SURFACE_Y = TABLETOP_BOUNDS.surfaceY // 0.827 m
// Exact 16:9 live photo dimensions matching 1280×720 canvas!
const PHOTO_W = 0.96
const PHOTO_D = 0.54
const PHOTO_X = 0.18
const PHOTO_Z = 7.46
const PHOTO_Y = SURFACE_Y + 0.034 // sits cleanly above background stacked Polaroids
const PHOTO_SURFACE_Y = PHOTO_Y + 0.0025

const DUR_FIRST = 2.2
const DUR_FAST = 1.1
const DUR_DIVE = 0.68

const PALETTE_NAMES = ['青瓷 · 晴昼', '琥珀 · 黄昏', '月蓝 · 午夜', '蔷薇 · 暮色']

const PROP_COLLIDERS: readonly [number, number, number][] = [
  [TABLETOP_ANCHORS.miniPrinter.base.x, TABLETOP_ANCHORS.miniPrinter.base.z, 0.24],
  [TABLETOP_ANCHORS.adjustableLamp.base.x, TABLETOP_ANCHORS.adjustableLamp.base.z, 0.18],
  [TABLETOP_ANCHORS.polaroidCamera.x, TABLETOP_ANCHORS.polaroidCamera.z, 0.19],
]

async function gunzipBase64(b64: string): Promise<ArrayBuffer> {
  const bin = atob(b64)
  const u8 = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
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

function makeCanvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.NoColorSpace
  tex.needsUpdate = true
  return tex
}

/** Subtle, soft procedural Web Audio cues (only after user interaction, muteable). */
class PrintAudio {
  private ctx: AudioContext | null = null
  muted = false

  private ensure(): AudioContext | null {
    if (this.muted) return null
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        if (AC) this.ctx = new AC()
      }
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
      return this.ctx
    } catch {
      return null
    }
  }

  playPrintStart(duration: number): void {
    const c = this.ensure()
    if (!c) return
    const now = c.currentTime
    // Soft airy rising crystalline shimmer
    const osc1 = c.createOscillator()
    const osc2 = c.createOscillator()
    const g = c.createGain()
    osc1.type = 'sine'
    osc2.type = 'triangle'
    osc1.frequency.setValueAtTime(329.63, now)
    osc1.frequency.exponentialRampToValueAtTime(659.25, now + duration * 0.85)
    osc2.frequency.setValueAtTime(493.88, now)
    osc2.frequency.exponentialRampToValueAtTime(987.77, now + duration * 0.85)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(0.036, now + 0.14)
    g.gain.setValueAtTime(0.032, now + duration * 0.72)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.92)
    osc1.connect(g)
    osc2.connect(g)
    g.connect(c.destination)
    osc1.start(now)
    osc2.start(now)
    osc1.stop(now + duration)
    osc2.stop(now + duration)
  }

  playPrintComplete(): void {
    const c = this.ensure()
    if (!c) return
    const now = c.currentTime
    const notes = [783.99, 1046.5, 1318.51]
    notes.forEach((f, idx) => {
      const osc = c.createOscillator()
      const g = c.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(f, now + idx * 0.045)
      g.gain.setValueAtTime(0.0001, now + idx * 0.045)
      g.gain.exponentialRampToValueAtTime(0.042, now + idx * 0.045 + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.42)
      osc.connect(g)
      g.connect(c.destination)
      osc.start(now + idx * 0.045)
      osc.stop(now + idx * 0.045 + 0.45)
    })
  }

  playDive(): void {
    const c = this.ensure()
    if (!c) return
    const now = c.currentTime
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(620, now)
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.42)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(0.032, now + 0.04)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45)
    osc.connect(g)
    g.connect(c.destination)
    osc.start(now)
    osc.stop(now + 0.48)
  }
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

function groundHeightAt(x: number, z: number): number {
  const halfW = (PHOTO_W + 0.08) * 0.5
  const halfD = (PHOTO_D + 0.14) * 0.5
  if (abs(x - PHOTO_X) <= halfW && abs(z - (PHOTO_Z + 0.025)) <= halfD) {
    return PHOTO_SURFACE_Y
  }
  return SURFACE_Y
}

function isNearHeroPhoto(x: number, z: number): boolean {
  const dx = max(0, abs(x - PHOTO_X) - (PHOTO_W + 0.08) * 0.5)
  const dz = max(0, abs(z - (PHOTO_Z + 0.025)) - (PHOTO_D + 0.14) * 0.5)
  return hypot(dx, dz) <= 0.24
}

async function boot(): Promise<void> {
  const tBoot = performance.now()
  const canvas3d = $<HTMLCanvasElement>('world3d')
  const canvas2d = $<HTMLCanvasElement>('world2d')
  const loadingEl = $('loading')
  const hudRoot = $('hud')
  const stateBadgeEl = $('stateBadge')
  const hintLineEl = $('hintLine')
  const promptEl = $('promptPill')
  const promptKeyEl = $('promptKey')
  const promptTextEl = $('promptText')
  const playBtn = $<HTMLButtonElement>('btnPlay')
  const resetBtn = $<HTMLButtonElement>('btnReset')
  const scrubber = $<HTMLInputElement>('scrubber')
  const pctLabel = $('pctLabel')
  const phaseLabelEl = $('phaseLabel')
  const skyBtn = $<HTMLButtonElement>('btnSky')
  const palBtn = $<HTMLButtonElement>('btnPalette')
  const muteBtn = $<HTMLButtonElement>('btnMute')
  const hideBtn = $<HTMLButtonElement>('btnHide')
  const showHudBtn = $<HTMLButtonElement>('btnShowHud')
  const paceBtns = [
    $<HTMLButtonElement>('paceAuto'),
    $<HTMLButtonElement>('paceFirst'),
    $<HTMLButtonElement>('paceFast'),
  ]
  const presetBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-jump]'))

  const audio = new PrintAudio()
  const scene2d = new Scene2DCourtyard(canvas2d)

  // Three.js WebGL2 setup matching WhiteTide roomLight pipeline
  const renderer = new T.WebGLRenderer({
    canvas: canvas3d,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene()
  const cam = new T.PerspectiveCamera(42, 16 / 9, 0.02, 220)
  const light = lighting(renderer, scene)

  const [apt, lounge, heroBuf] = await Promise.all([
    room(light.paint),
    livingRoom(light.paint),
    gunzipBase64(heroGlb),
    scene2d.init(assets2d),
  ])

  apt.original.geometry.dispose()
  apt.decor.add(lounge.decor)
  apt.exterior.add(lounge.exterior)
  scene.add(apt.shell, apt.inside, apt.decor, apt.exterior, apt.sideTree, apt.foliage, returnWall(light.paint), lounge.root)

  // Build tabletop 16:9 Live Hero Polaroid photo
  const borderW = PHOTO_W + 0.085
  const borderD = PHOTO_D + 0.14
  const frameBuilder = new Builder()
  frameBuilder.add(new RoundedBoxGeometry(borderW, 0.028, borderD, 2, 0.005), LIP, PHOTO_X, PHOTO_Y - 0.014, PHOTO_Z + 0.025, 0.36)
  lounge.root.add(frameBuilder.build(light.paint))

  const liveTex = new T.CanvasTexture(canvas2d)
  liveTex.colorSpace = T.NoColorSpace
  liveTex.generateMipmaps = false
  liveTex.minFilter = T.LinearFilter
  liveTex.magFilter = T.LinearFilter
  const livePhotoMesh = new T.Mesh(
    new T.PlaneGeometry(PHOTO_W, PHOTO_D).rotateX(-PI / 2),
    makeUnlitDisplayMat(liveTex, 1, false),
  )
  livePhotoMesh.position.set(PHOTO_X, PHOTO_Y + 0.001, PHOTO_Z)
  livePhotoMesh.renderOrder = 2
  apt.decor.add(livePhotoMesh)

  // Crisp glowing cyan border rim around the Polaroid (pulses gently during printing & when ready to dive back)
  const rimMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { uTime: { value: 0 }, uPower: { value: 0.25 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uPower;
      varying vec2 vUv;
      void main() {
        vec2 d = abs(vUv - 0.5) * 2.0;
        float edge = max(d.x, d.y);
        float ring = smoothstep(0.86, 0.96, edge) * (1.0 - smoothstep(0.975, 1.0, edge));
        float wave = 0.72 + 0.28 * sin(uTime * 3.6 + vUv.x * 6.0);
        float a = ring * uPower * wave;
        gl_FragColor = vec4(vec3(0.42, 0.88, 1.0) * a, a);
      }
    `,
  })
  const rimMesh = new T.Mesh(new T.PlaneGeometry(borderW + 0.06, borderD + 0.06).rotateX(-PI / 2), rimMat)
  rimMesh.position.set(PHOTO_X, PHOTO_Y + 0.0018, PHOTO_Z + 0.025)
  rimMesh.renderOrder = 3
  apt.decor.add(rimMesh)

  // Handwritten-style Polaroid bottom caption strip
  const capTex = makeCanvasTexture(1024, 92, (g) => {
    g.fillStyle = '#263f54'
    g.font = 'bold 40px "Songti SC","SimSun",serif'
    g.fillText('金 叶 回 廊', 22, 58)
    g.fillStyle = '#2c6f8a'
    g.font = '600 28px "Microsoft YaHei",sans-serif'
    g.textAlign = 'right'
    g.fillText('02 · 相纸原地升维', 1002, 56)
  })
  const capMesh = new T.Mesh(new T.PlaneGeometry(PHOTO_W, 0.082).rotateX(-PI / 2), makeUnlitDisplayMat(capTex, 0.95, true))
  capMesh.position.set(PHOTO_X, PHOTO_Y + 0.0018, PHOTO_Z + PHOTO_D * 0.5 + 0.044)
  capMesh.renderOrder = 3
  apt.decor.add(capMesh)

  // Subtle decorative glowing 3D anchor ring directly on the photo where the 2D blue afterimage rests (when in 3D)
  const returnAnchorMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uAlpha;
      varying vec2 vUv;
      void main() {
        float r = length((vUv - 0.5) * 2.0);
        if (r > 1.0) discard;
        float ring = exp(-pow((r - 0.65) / 0.045, 2.0));
        float glow = exp(-r * r * 5.0) * 0.35;
        float pulse = 0.72 + 0.28 * sin(uTime * 3.4);
        float a = (ring + glow) * pulse * uAlpha;
        gl_FragColor = vec4(vec3(0.48, 0.90, 1.0) * a, a);
      }
    `,
  })
  const returnAnchorMesh = new T.Mesh(new T.PlaneGeometry(0.16, 0.16).rotateX(-PI / 2), returnAnchorMat)
  returnAnchorMesh.position.set(PHOTO_X, PHOTO_SURFACE_Y + 0.001, PHOTO_Z)
  returnAnchorMesh.renderOrder = 5
  apt.decor.add(returnAnchorMesh)

  // Load real rigged Q-version Sylvia GLB (40 bones, 3 meshes, 4 clips)
  const gltf = await new GLTFLoader().parseAsync(heroBuf, '')
  const sylvia = gltf.scene
  sylvia.name = 'Sylvia_Q_EP4_Web'
  const paintU = (light.paint as T.ShaderMaterial).uniforms
  const keyDirU = paintU.keyLight!.value as T.Vector3
  const keyColU = paintU.keyColor!.value as T.Vector3
  const fillColU = paintU.fillColor!.value as T.Vector3
  const maxAniso = renderer.capabilities.getMaxAnisotropy()

  const printUniforms = createPrintUniforms()
  let meshCount = 0
  let boneCount = 0
  sylvia.traverse((o) => {
    if ((o as T.Bone).isBone) boneCount++
    if (!(o as T.Mesh).isMesh) return
    const m = o as T.Mesh
    meshCount++
    m.frustumCulled = false
    m.renderOrder = 8
    const oldMat = m.material as T.MeshStandardMaterial
    m.material = makePrintableSylviaNPRMaterial(oldMat.map || null, keyDirU, keyColU, fillColU, maxAniso, printUniforms)
  })

  // Initialize Blue Cloud-Map Print FX BEFORE scaling sylvia so surface sampler reads unscaled local bind space
  const printFx = new BlueCloudPrintFX(sylvia, FIGURINE_SCALE, printUniforms)
  sylvia.scale.setScalar(FIGURINE_SCALE)
  // Place in apt.decor so shadow-map override pass ignores translucent/clipped printing meshes
  apt.decor.add(sylvia)
  apt.decor.add(printFx.group)

  // AnimationMixer (Idle, Walk, Jump, Interact)
  const mixer = new T.AnimationMixer(sylvia)
  const actions = new Map<string, T.AnimationAction>()
  for (const clip of gltf.animations) {
    const act = mixer.clipAction(clip)
    act.setLoop(T.LoopRepeat, Infinity)
    actions.set(clip.name, act)
  }
  let activeAnim: AnimName = 'Idle'
  let activeAction: T.AnimationAction | null = null
  function setAnim(name: AnimName, immediate = false): void {
    const next = actions.get(name)
    if (!next || (activeAction === next && !immediate)) return
    next.reset().play()
    if (activeAction && !immediate) activeAction.crossFadeTo(next, 0.14, false)
    activeAction = next
    activeAnim = name
  }
  setAnim('Idle', true)
  mixer.update(0.01)

  // 18-bone secondary spring physics (9 back hair + 3 ahoge + 6 waist ribbons)
  const springDefs: [string, number, number, number][] = [
    ['Hair1_L', 26, 6.8, 0.55], ['Hair2_L', 22, 6.0, 0.85], ['Hair3_L', 18, 5.4, 1.15],
    ['Hair1_C', 26, 6.8, 0.50], ['Hair2_C', 22, 6.0, 0.80], ['Hair3_C', 18, 5.4, 1.10],
    ['Hair1_R', 26, 6.8, 0.55], ['Hair2_R', 22, 6.0, 0.85], ['Hair3_R', 18, 5.4, 1.15],
    ['Curl1', 32, 5.8, 0.70], ['Curl2', 26, 5.2, 1.05], ['Curl3', 21, 4.8, 1.35],
    ['Ribbon1_L', 24, 6.4, 0.65], ['Ribbon2_L', 20, 5.8, 0.95], ['Ribbon3_L', 17, 5.2, 1.20],
    ['Ribbon1_R', 24, 6.4, 0.65], ['Ribbon2_R', 20, 5.8, 0.95], ['Ribbon3_R', 17, 5.2, 1.20],
  ]
  const sBones: T.Bone[] = []
  const sRest: T.Quaternion[] = []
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
  for (let i = 0; i < springDefs.length; i++) {
    const [name, stiff, damp, gain] = springDefs[i]!
    const b = sylvia.getObjectByName(name) as T.Bone | null
    if (!b) continue
    sBones.push(b)
    sRest.push(b.quaternion.clone())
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
  const headBone = sylvia.getObjectByName('Head') as T.Bone | null
  const prevHeadPos = new T.Vector3()
  const curHeadPos = new T.Vector3()
  const headVel = new T.Vector3()
  let hasHeadPrev = false
  const tmpEuler = new T.Euler(0, 0, 0, 'XYZ')
  const tmpQ = new T.Quaternion()

  function impulseSpringWakeup(): void {
    // Crisp lively bounce on ahoge & hair tips when printing finishes!
    for (let i = 0; i < sBones.length; i++) {
      const k = sKind[i]!
      velX[i]! += (k === 'curl' ? 2.4 : k === 'ribbon' ? 1.4 : 1.0) * sGain[i]!
      velZ[i]! += (k === 'curl' ? -1.8 : sSide[i]! * 1.1) * sGain[i]!
    }
  }

  function stepSpring(dt: number, time: number, anim: AnimName, activeWeight: number): void {
    const invScale = 1 / max(0.05, sylvia.scale.y)
    let vy = 0
    let vx = 0
    if (headBone) {
      headBone.getWorldPosition(curHeadPos)
      if (hasHeadPrev && dt > 0.0005) {
        headVel.subVectors(curHeadPos, prevHeadPos).multiplyScalar(invScale / dt)
        vy = clamp(headVel.y, -3.5, 3.5)
        vx = clamp(headVel.x, -3.0, 3.0)
      }
      prevHeadPos.copy(curHeadPos)
      hasHeadPrev = true
    }
    const boost = anim === 'Walk' ? 1.55 : anim === 'Jump' ? 2.0 : 0.8
    const freq = anim === 'Walk' ? 4.8 : anim === 'Jump' ? 3.6 : 1.85
    for (let i = 0; i < sBones.length; i++) {
      const g = sGain[i]!
      const ph = sPhase[i]!
      const kind = sKind[i]!
      let tx = 0
      let tz = 0
      if (kind === 'curl') {
        tx = (-vy * 0.055 + sin(time * freq * 1.2 + ph) * 0.045 * boost) * g * activeWeight
        tz = (vx * 0.04 + cos(time * freq + ph) * 0.075 * boost) * g * activeWeight
      } else if (kind === 'ribbon') {
        tx = (abs(vy) * 0.04 + (anim === 'Walk' ? 0.08 : 0) + sin(time * freq + ph) * 0.045 * boost) * g * activeWeight
        tz = (sSide[i]! * 0.045 + sin(time * freq * 0.9 + ph) * 0.055 * boost) * g * activeWeight
      } else {
        tx = (max(0, -vy * 0.04) + (anim === 'Walk' ? 0.075 : anim === 'Jump' ? 0.095 : 0.015) + sin(time * freq * 0.85 + ph) * 0.032 * boost) * g * activeWeight
        tz = (vx * 0.035 + sin(time * freq + ph) * 0.058 * boost) * g * activeWeight
      }
      const k = sStiff[i]!
      const d = sDamp[i]!
      velX[i]! += ((tx - angX[i]!) * k - velX[i]! * d) * dt
      velZ[i]! += ((tz - angZ[i]!) * k - velZ[i]! * d) * dt
      angX[i] = clamp(angX[i]! + velX[i]! * dt, -0.26, 0.28)
      angZ[i] = clamp(angZ[i]! + velZ[i]! * dt, -0.26, 0.26)
      tmpEuler.set(angX[i]!, 0, angZ[i]!, 'XYZ')
      tmpQ.setFromEuler(tmpEuler)
      sBones[i]!.quaternion.copy(sRest[i]!).multiply(tmpQ)
    }
  }

  // Contact shadow disc under Q-Sylvia
  const shadowTex = makeCanvasTexture(96, 96, (g) => {
    const rad = g.createRadialGradient(48, 48, 4, 48, 48, 46)
    rad.addColorStop(0, 'rgba(14, 22, 42, 0.62)')
    rad.addColorStop(0.55, 'rgba(14, 22, 42, 0.24)')
    rad.addColorStop(1, 'rgba(14, 22, 42, 0)')
    g.fillStyle = rad
    g.fillRect(0, 0, 96, 96)
  })
  const contactShadowMat = makeUnlitDisplayMat(shadowTex, 0.0, true)
  const contactShadow = new T.Mesh(new T.PlaneGeometry(0.16, 0.16).rotateX(-PI / 2), contactShadowMat)
  contactShadow.renderOrder = 6
  apt.decor.add(contactShadow)

  // Palette setup (default 月蓝 · 午夜 index 2 — dramatic contrast with glowing cyan blue-light printing!)
  let paletteIdx = 2
  function setPalette(idx: number): void {
    paletteIdx = ((idx % 4) + 4) % 4
    light.set(paletteIdx)
    apt.palette(paletteIdx)
    lounge.palette(paletteIdx)
    palBtn.textContent = `3D 光色 · ${PALETTE_NAMES[paletteIdx]!}`
  }
  setPalette(2)

  // App state & camera parameters
  let appState: AppState = '2d'
  let paceMode: PaceMode = 'auto'
  let hasPrintedOnce = false
  let activeDuration = DUR_FIRST
  let printProgress = 0 // [0..1]
  let diveT = 0
  let clock = 0
  let hudHidden = false
  let lastPhaseLabel = '2D 终端待命'

  // Anchor where Q-Sylvia prints on top of the 3D Polaroid (mapped directly from 2D hero foot UV!)
  const anchorPos = new T.Vector3(PHOTO_X, PHOTO_SURFACE_Y, PHOTO_Z + 0.13)
  const anchorYaw = 0.08 // warm slight turn toward 3/4 camera (+X, +Z)

  // Playable 3D Q-Sylvia kinematics (unlocked when appState === '3d')
  const pos3d = anchorPos.clone()
  const vel3d = new T.Vector3()
  let yaw3d = anchorYaw
  let onGround3d = true

  // 3D free orbit camera (used in '3d' and as interactive inspection offset in 'scrubbing')
  let orbitYaw = 0.24
  let orbitPitch = 0.34
  let orbitDist = 0.68
  let inspectYawOff = 0
  let inspectPitchOff = 0
  let inspectDistOff = 0
  let dragging = false
  let dragId = -1
  let dragX = 0
  let dragY = 0

  // Saved 3D camera at start of diving back into 2D
  const diveStartEye = new T.Vector3()
  const diveStartLook = new T.Vector3()
  const currentLook = new T.Vector3(PHOTO_X, PHOTO_Y, PHOTO_Z)

  function syncAnchorFrom2D(): void {
    const { u, v } = scene2d.getHeroFootUV()
    anchorPos.set(
      PHOTO_X + (u - 0.5) * PHOTO_W,
      PHOTO_SURFACE_Y,
      PHOTO_Z + (v - 0.5) * PHOTO_D,
    )
    returnAnchorMesh.position.set(anchorPos.x, PHOTO_SURFACE_Y + 0.001, anchorPos.z)
  }

  function resize(): void {
    const w = window.innerWidth
    const h = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    cam.aspect = w / max(1, h)
    cam.updateProjectionMatrix()
    printFx.shared.uTime.value = clock
  }
  window.addEventListener('resize', resize)
  resize()

  function getExactFitDist(): number {
    const halfFovRad = (cam.fov * PI) / 360
    const fitH = (PHOTO_D * 0.5) / tan(halfFovRad)
    const fitW = (PHOTO_W * 0.5) / (tan(halfFovRad) * max(0.2, cam.aspect))
    // Matches CSS `object-fit: cover` on the 16:9 2D canvas at every viewport aspect!
    return min(fitH, fitW)
  }

  /** Computes the seamless one-take camera pose for normalized transition progress `p ∈ [0, 1]`. */
  function evaluateTransitionCamera(p: number, cutY: number, applyInspectOffset: boolean): void {
    const fitDist = getExactFitDist()
    const pullE = smooth(0.0, 0.68, p)
    const settleE = smooth(0.60, 1.0, p)

    // Smooth polar angle from exact straight-down (0) to intimate 3/4 view (PI/2 - 0.34 ≈ 1.23 rad)
    const targetPhi = PI * 0.5 - 0.34
    const phi = lerp(0, targetPhi, pullE) + (applyInspectOffset ? inspectPitchOff : 0)
    const safePhi = clamp(phi, 0, PI * 0.5 - 0.08)

    // Yaw starts strictly at 0 while near top-down (zero roll!), then sweeps gently into 3/4 hero angle
    const yawEase = smooth(0.08, 0.88, p)
    const yaw = lerp(0, 0.24, yawEase) + (applyInspectOffset ? inspectYawOff : 0)

    // Slight zoom-in during active scanning (0.58 m) then graceful settle to 0.68 m playable distance
    const scanFocus = sin(smooth(0.14, 0.90, p) * PI)
    const baseDist = lerp(fitDist, 0.68, pullE) - scanFocus * 0.11
    const dist = clamp(baseDist + (applyInspectOffset ? inspectDistOff : 0), 0.30, 2.2)

    // LookAt tracks smoothly from exact photo center -> Sylvia's feet/rising scan ring -> Sylvia's upper torso
    const focusE = smooth(0.04, 0.56, p)
    const tx = lerp(PHOTO_X, anchorPos.x, focusE)
    const tz = lerp(PHOTO_Z, anchorPos.z, focusE)
    const scanTrackY = PHOTO_SURFACE_Y + 0.04 + clamp(cutY, 0, 1) * 0.078
    const finalY = PHOTO_SURFACE_Y + 0.105
    const ty = lerp(PHOTO_Y, lerp(scanTrackY, finalY, settleE), focusE)

    currentLook.set(tx, ty, tz)
    const ex = tx + sin(safePhi) * sin(yaw) * dist
    const ey = max(SURFACE_Y + 0.09, ty + cos(safePhi) * dist)
    const ez = tz + sin(safePhi) * cos(yaw) * dist

    // Singularity-free, horizon-level up vector blending (0,0,-1) -> (0,1,0)
    const upBlend = smooth(0.0, 0.18, safePhi)
    cam.up.set(0, upBlend, -(1 - upBlend)).normalize()
    cam.position.set(ex, ey, ez)
    cam.lookAt(currentLook)
  }

  function updateHUD(): void {
    const pct = Math.round(printProgress * 100)
    scrubber.value = String(Math.round(printProgress * 1000))
    pctLabel.textContent = `${pct}%`
    phaseLabelEl.textContent = lastPhaseLabel

    // Update pace toggle active state
    paceBtns[0]!.setAttribute('aria-pressed', String(paceMode === 'auto'))
    paceBtns[1]!.setAttribute('aria-pressed', String(paceMode === 'first'))
    paceBtns[2]!.setAttribute('aria-pressed', String(paceMode === 'fast'))
    paceBtns[0]!.textContent = `自动双档（下次 ${hasPrintedOnce ? '1.1s' : '2.2s'}）`

    // Highlight closest preset chip
    for (const btn of presetBtns) {
      const target = Number(btn.dataset.jump)
      btn.setAttribute('aria-pressed', String(abs(pct - target) <= 2))
    }

    if (appState === '2d') {
      stateBadgeEl.textContent = '2D 庭院 · 终端待命'
      stateBadgeEl.dataset.state = '2d'
      hintLineEl.textContent = 'A/D 移动 · Space 跳跃 · 靠近终端按 E 触发相片原地蓝光打印进 3D'
      playBtn.textContent = `▶ 原地打印进 3D（${resolveDuration().toFixed(1)}s）`
      playBtn.dataset.mode = 'play'
    } else if (appState === 'printing') {
      const isFirst = activeDuration > 1.5
      stateBadgeEl.textContent = isFirst ? '首次赏析打印 · 2.2s' : '后续快切打印 · 1.1s'
      stateBadgeEl.dataset.state = 'printing'
      hintLineEl.textContent = '一镜拉远交叠蓝光云图逐层实化 · 拖动下方滑块可暂停并 360° 旋转审看'
      playBtn.textContent = '⏸ 暂停审看'
      playBtn.dataset.mode = 'pause'
    } else if (appState === 'scrubbing') {
      stateBadgeEl.textContent = `逐帧审看 · ${pct}%`
      stateBadgeEl.dataset.state = 'scrub'
      hintLineEl.textContent = '鼠标拖拽可 360° 绕看半打印蓝光云图 · 滚轮缩放 · 点击继续播放'
      playBtn.textContent = pct >= 99 ? '↺ 回到 2D 重放' : '▶ 继续播放'
      playBtn.dataset.mode = 'play'
    } else if (appState === 'diving2d') {
      stateBadgeEl.textContent = '潜回 2D 锚影...'
      stateBadgeEl.dataset.state = 'printing'
      hintLineEl.textContent = '平滑一镜回到 2D 终端旁的安全点'
      playBtn.textContent = '正在返回 2D...'
      playBtn.dataset.mode = 'pause'
    } else {
      stateBadgeEl.textContent = '3D 桌面 · 自由移动'
      stateBadgeEl.dataset.state = '3d'
      hintLineEl.textContent = 'WASD 移动 · Space 轻跳 · 拖拽旋转视角 · 靠近相片按 E 钻回 2D 锚影'
      playBtn.textContent = '↺ 回到 2D 再试快切'
      playBtn.dataset.mode = 'replay'
    }

    // Diegetic context prompt strictly positioned above bottom dock
    if (appState === '2d' && scene2d.nearTerminal) {
      promptEl.hidden = false
      promptKeyEl.textContent = 'E'
      promptTextEl.textContent = `原地蓝光打印出 3D Q 版手办（${resolveDuration().toFixed(1)}s）`
    } else if (appState === '3d' && isNearHeroPhoto(pos3d.x, pos3d.z)) {
      promptEl.hidden = false
      promptKeyEl.textContent = 'E'
      promptTextEl.textContent = '钻回 2D 淡蓝锚影安全点'
    } else {
      promptEl.hidden = true
    }

    hudRoot.classList.toggle('hud-hidden', hudHidden)
    showHudBtn.hidden = !hudHidden
  }

  function resolveDuration(): number {
    if (paceMode === 'first') return DUR_FIRST
    if (paceMode === 'fast') return DUR_FAST
    return hasPrintedOnce ? DUR_FAST : DUR_FIRST
  }

  function startPrintTransition(overridePace?: 'first' | 'fast'): void {
    if (appState === '2d') {
      scene2d.lockAnchor()
      syncAnchorFrom2D()
      printProgress = 0
      activeDuration = overridePace === 'first' ? DUR_FIRST : overridePace === 'fast' ? DUR_FAST : resolveDuration()
      pos3d.copy(anchorPos)
      vel3d.set(0, 0, 0)
      yaw3d = anchorYaw
      onGround3d = true
      setAnim('Idle', true)
      audio.playPrintStart(activeDuration)
    } else if (appState === 'scrubbing') {
      if (printProgress >= 0.995) {
        resetTo2D()
        return
      }
      activeDuration = overridePace === 'first' ? DUR_FIRST : overridePace === 'fast' ? DUR_FAST : resolveDuration()
    } else if (appState === '3d') {
      resetTo2D()
      return
    }
    inspectYawOff = 0
    inspectPitchOff = 0
    inspectDistOff = 0
    appState = 'printing'
    updateHUD()
  }

  function setScrubProgress(p: number): void {
    const clamped = clamp(p, 0, 1)
    if (appState === '2d' && clamped > 0) {
      scene2d.lockAnchor()
      syncAnchorFrom2D()
    }
    printProgress = clamped
    pos3d.copy(anchorPos)
    vel3d.set(0, 0, 0)
    yaw3d = anchorYaw
    onGround3d = true
    setAnim('Idle', true)
    if (clamped <= 0.0005) {
      appState = '2d'
      inspectYawOff = 0
      inspectPitchOff = 0
      inspectDistOff = 0
    } else {
      appState = 'scrubbing'
    }
    updateHUD()
  }

  function resetTo2D(): void {
    appState = '2d'
    printProgress = 0
    inspectYawOff = 0
    inspectPitchOff = 0
    inspectDistOff = 0
    scene2d.snapHeroToTerminal()
    syncAnchorFrom2D()
    pos3d.copy(anchorPos)
    vel3d.set(0, 0, 0)
    yaw3d = anchorYaw
    setAnim('Idle', true)
    updateHUD()
  }

  function startDiveBack2D(): void {
    if (appState !== '3d') return
    diveStartEye.copy(cam.position)
    diveStartLook.copy(currentLook)
    diveT = 0
    appState = 'diving2d'
    audio.playDive()
    updateHUD()
  }

  function completePrint(): void {
    printProgress = 1
    appState = '3d'
    hasPrintedOnce = true
    pos3d.copy(anchorPos)
    vel3d.set(0, 0, 0)
    yaw3d = anchorYaw
    onGround3d = true
    orbitYaw = 0.24
    orbitPitch = 0.34
    orbitDist = 0.68
    impulseSpringWakeup()
    audio.playPrintComplete()
    updateHUD()
  }

  function toggleSky(next?: SkyMode): void {
    scene2d.skyMode = next ?? (scene2d.skyMode === 'sunny' ? 'frost' : 'sunny')
    skyBtn.textContent = scene2d.skyMode === 'sunny' ? '2D 天色 · 晴金' : '2D 天色 · 初雪'
  }

  // Input bindings
  const keys = new Set<string>()
  function handleActionE(): void {
    if (appState === '2d' && scene2d.nearTerminal) startPrintTransition()
    else if (appState === '3d' && isNearHeroPhoto(pos3d.x, pos3d.z)) startDiveBack2D()
    else if (appState === 'scrubbing') startPrintTransition()
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code
    if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
      if (document.activeElement !== scrubber) e.preventDefault()
    }
    if (!e.repeat) {
      if (code === 'KeyE') handleActionE()
      else if (code === 'KeyH') {
        hudHidden = !hudHidden
        updateHUD()
      } else if (code === 'KeyC') {
        setPalette(paletteIdx + 1)
      } else if (code === 'KeyV') {
        toggleSky()
      } else if (code === 'KeyR') {
        resetTo2D()
      }
    }
    keys.add(code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => {
    keys.clear()
    dragging = false
  })

  // Mouse drag orbit (active in 3D play AND frozen scrubbing inspection!)
  canvas3d.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (appState !== '3d' && appState !== 'scrubbing')) return
    dragging = true
    dragId = e.pointerId
    dragX = e.clientX
    dragY = e.clientY
    canvas3d.setPointerCapture(e.pointerId)
  })
  canvas3d.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== dragId) return
    const dx = e.clientX - dragX
    const dy = e.clientY - dragY
    dragX = e.clientX
    dragY = e.clientY
    if (appState === '3d') {
      orbitYaw -= dx * 0.0065
      orbitPitch = clamp(orbitPitch + dy * 0.0055, 0.14, 1.18)
    } else if (appState === 'scrubbing') {
      inspectYawOff -= dx * 0.0065
      inspectPitchOff = clamp(inspectPitchOff - dy * 0.0055, -0.95, 0.85)
    }
  })
  const endDrag = (e: PointerEvent) => {
    if (e.pointerId !== dragId) return
    dragging = false
    if (canvas3d.hasPointerCapture(e.pointerId)) canvas3d.releasePointerCapture(e.pointerId)
  }
  canvas3d.addEventListener('pointerup', endDrag)
  canvas3d.addEventListener('pointercancel', endDrag)
  canvas3d.addEventListener(
    'wheel',
    (e) => {
      if (appState !== '3d' && appState !== 'scrubbing') return
      e.preventDefault()
      if (appState === '3d') orbitDist = clamp(orbitDist + e.deltaY * 0.0007, 0.34, 2.0)
      else inspectDistOff = clamp(inspectDistOff + e.deltaY * 0.0006, -0.32, 1.35)
    },
    { passive: false },
  )

  // HUD Button bindings (always `.blur()` so zero stale focus ring!)
  playBtn.addEventListener('click', () => {
    playBtn.blur()
    if (appState === 'printing') {
      appState = 'scrubbing'
      updateHUD()
    } else if (appState === '3d' || (appState === 'scrubbing' && printProgress >= 0.995)) {
      resetTo2D()
    } else {
      startPrintTransition()
    }
  })
  resetBtn.addEventListener('click', () => {
    resetBtn.blur()
    resetTo2D()
  })
  scrubber.addEventListener('input', () => {
    setScrubProgress(Number(scrubber.value) / 1000)
  })
  paceBtns[0]!.addEventListener('click', () => {
    paceBtns[0]!.blur()
    paceMode = 'auto'
    updateHUD()
  })
  paceBtns[1]!.addEventListener('click', () => {
    paceBtns[1]!.blur()
    paceMode = 'first'
    updateHUD()
  })
  paceBtns[2]!.addEventListener('click', () => {
    paceBtns[2]!.blur()
    paceMode = 'fast'
    updateHUD()
  })
  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      btn.blur()
      setScrubProgress(Number(btn.dataset.jump) / 100)
    })
  }
  skyBtn.addEventListener('click', () => {
    skyBtn.blur()
    toggleSky()
  })
  palBtn.addEventListener('click', () => {
    palBtn.blur()
    setPalette(paletteIdx + 1)
  })
  muteBtn.addEventListener('click', () => {
    muteBtn.blur()
    audio.muted = !audio.muted
    muteBtn.textContent = audio.muted ? '音效 · 关' : '音效 · 开'
  })
  hideBtn.addEventListener('click', () => {
    hideBtn.blur()
    hudHidden = true
    updateHUD()
  })
  showHudBtn.addEventListener('click', () => {
    showHudBtn.blur()
    hudHidden = false
    updateHUD()
  })

  syncAnchorFrom2D()
  pos3d.copy(anchorPos)
  toggleSky('sunny')
  updateHUD()

  // Initial seamless frame before dropping loader
  let lastCutY = -0.05
  function stepFrame(dt: number): void {
    const cdt = min(dt, 0.05)
    clock += cdt

    // 1. Advance state machine
    if (appState === 'printing') {
      printProgress += cdt / activeDuration
      if (printProgress >= 1) {
        completePrint()
      }
    } else if (appState === 'diving2d') {
      diveT = clamp(diveT + cdt / DUR_DIVE, 0, 1)
      if (diveT >= 1) {
        appState = '2d'
        printProgress = 0
        scene2d.heroX = scene2d.anchorX
        scene2d.heroY = scene2d.anchorY
        scene2d.heroFace = scene2d.anchorFace
        updateHUD()
      }
    } else if (appState === '3d') {
      // Camera-relative third-person Q-Sylvia tabletop controls
      const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
      const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
      const fx = -sin(orbitYaw)
      const fz = -cos(orbitYaw)
      const rx = cos(orbitYaw)
      const rz = -sin(orbitYaw)
      let mx = fx * fwd + rx * right
      let mz = fz * fwd + rz * right
      const mlen = hypot(mx, mz)
      if (mlen > 0.001) {
        mx /= mlen
        mz /= mlen
      }
      const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.68 : 0.44
      vel3d.x = lerp(vel3d.x, mx * speed, 1 - Math.exp(-cdt * 14))
      vel3d.z = lerp(vel3d.z, mz * speed, 1 - Math.exp(-cdt * 14))
      if (mlen > 0.05) {
        const targetYaw = Math.atan2(mx, mz)
        let diff = targetYaw - yaw3d
        while (diff > PI) diff -= PI * 2
        while (diff < -PI) diff += PI * 2
        yaw3d += diff * (1 - Math.exp(-cdt * 14))
      }
      if (keys.has('Space') && onGround3d) {
        vel3d.y = 1.15
        onGround3d = false
      }
      vel3d.y -= 4.2 * cdt
      pos3d.x = clamp(pos3d.x + vel3d.x * cdt, TABLETOP_ANCHORS.safeWalkableBox.minX, TABLETOP_ANCHORS.safeWalkableBox.maxX)
      pos3d.z = clamp(pos3d.z + vel3d.z * cdt, TABLETOP_ANCHORS.safeWalkableBox.minZ, TABLETOP_ANCHORS.safeWalkableBox.maxZ)
      for (const [cx, cz, cr] of PROP_COLLIDERS) {
        const dx = pos3d.x - cx
        const dz = pos3d.z - cz
        const d = hypot(dx, dz)
        const minR = cr + 0.055
        if (d < minR && d > 0.0001) {
          pos3d.x = cx + (dx / d) * minR
          pos3d.z = cz + (dz / d) * minR
        }
      }
      const floorY = groundHeightAt(pos3d.x, pos3d.z)
      pos3d.y += vel3d.y * cdt
      if (pos3d.y <= floorY) {
        pos3d.y = floorY
        vel3d.y = 0
        onGround3d = true
      }
      const hSpd = hypot(vel3d.x, vel3d.z)
      if (!onGround3d) setAnim('Jump')
      else if (hSpd > 0.06) setAnim('Walk')
      else setAnim('Idle')
    }

    // 2. Step & render live 2D courtyard
    const effectiveP = appState === 'diving2d' ? 1 - smooth(0.55, 1.0, diveT) : printProgress
    scene2d.update(
      cdt,
      {
        left: keys.has('KeyA') || keys.has('ArrowLeft'),
        right: keys.has('KeyD') || keys.has('ArrowRight'),
        jump: keys.has('Space') || keys.has('KeyW') || keys.has('ArrowUp'),
      },
      appState === '2d',
      effectiveP,
    )
    if (appState === '2d') syncAnchorFrom2D()
    scene2d.render(effectiveP, appState === '2d')
    liveTex.needsUpdate = true

    // 3. Apply 5-layer blue cloud-map 3D print VFX deterministically
    const fxP = appState === 'diving2d' ? 1 : printProgress
    const fxState = printFx.apply(fxP, clock, anchorPos, anchorYaw)
    lastCutY = fxState.cutY
    lastPhaseLabel = appState === '3d' ? '成型完成 · 3D 自由移动' : fxState.phaseLabel

    // 4. Sync Q-Sylvia transform, animation, spring physics & contact shadow
    if (appState === '3d' || appState === 'diving2d') {
      sylvia.position.copy(pos3d)
      sylvia.rotation.set(0, yaw3d, 0)
      sylvia.visible = appState === '3d' ? true : diveT < 0.72
      const gY = groundHeightAt(pos3d.x, pos3d.z)
      contactShadow.position.set(pos3d.x, gY + 0.002, pos3d.z)
      contactShadow.scale.setScalar(clamp(1 - (pos3d.y - gY) * 1.5, 0.45, 1))
      contactShadowMat.uniforms.opacity!.value = appState === '3d' ? 0.88 : (1 - diveT) * 0.88
    } else {
      // Tiny celebratory float-settle as the ahoge finishes printing
      const settleLift = fxP > 0.86 && fxP < 0.99 ? sin(((fxP - 0.86) / 0.13) * PI) * 0.004 : 0
      sylvia.position.set(anchorPos.x, anchorPos.y + settleLift, anchorPos.z)
      sylvia.rotation.set(0, anchorYaw, 0)
      sylvia.visible = fxState.sylviaVisible
      contactShadow.position.set(anchorPos.x, PHOTO_SURFACE_Y + 0.0016, anchorPos.z)
      contactShadow.scale.setScalar(1)
      contactShadowMat.uniforms.opacity!.value = smooth(0.24, 0.65, fxP) * 0.82
    }

    mixer.update(cdt)
    sylvia.updateMatrixWorld(true)
    // Spring physics activates smoothly right after the ahoge prints!
    const springWeight = appState === '3d' ? 1.0 : smooth(0.76, 0.98, fxP)
    stepSpring(cdt, clock, activeAnim, springWeight)

    // 5. Update Polaroid rim glow & return anchor marker
    rimMat.uniforms.uTime!.value = clock
    rimMat.uniforms.uPower!.value =
      appState === 'printing' || appState === 'scrubbing'
        ? 0.45 + 0.55 * smooth(0.05, 0.25, fxP) * (1 - smooth(0.84, 1.0, fxP))
        : appState === '3d' && isNearHeroPhoto(pos3d.x, pos3d.z)
          ? 0.52
          : 0.18
    returnAnchorMat.uniforms.uTime!.value = clock
    returnAnchorMat.uniforms.uAlpha!.value = appState === '3d' ? 0.72 : 0.0

    // 6. Update seamless camera
    if (appState === '2d') {
      evaluateTransitionCamera(0, -0.05, false)
    } else if (appState === 'printing') {
      evaluateTransitionCamera(printProgress, lastCutY, false)
    } else if (appState === 'scrubbing') {
      evaluateTransitionCamera(printProgress, lastCutY, true)
    } else if (appState === 'diving2d') {
      const e = diveT * diveT * diveT * (diveT * (diveT * 6 - 15) + 10)
      const fitDist = getExactFitDist()
      const endEye = new T.Vector3(PHOTO_X, PHOTO_Y + fitDist, PHOTO_Z)
      const endLook = new T.Vector3(PHOTO_X, PHOTO_Y, PHOTO_Z)
      cam.position.lerpVectors(diveStartEye, endEye, e)
      currentLook.lerpVectors(diveStartLook, endLook, e)
      const upBlend = 1 - smooth(0.72, 1.0, e)
      cam.up.set(0, upBlend, -(1 - upBlend)).normalize()
      cam.lookAt(currentLook)
    } else {
      const ty = pos3d.y + 0.105
      const target = new T.Vector3(pos3d.x, ty, pos3d.z)
      const horiz = orbitDist * cos(orbitPitch)
      const desiredEye = new T.Vector3(
        clamp(pos3d.x + sin(orbitYaw) * horiz, -3.9, 3.9),
        clamp(ty + orbitDist * sin(orbitPitch), SURFACE_Y + 0.14, 2.6),
        clamp(pos3d.z + cos(orbitYaw) * horiz, 4.6, 10.5),
      )
      cam.up.set(0, 1, 0)
      cam.position.lerp(desiredEye, 1 - Math.exp(-cdt * 12))
      currentLook.lerp(target, 1 - Math.exp(-cdt * 12))
      cam.lookAt(currentLook)
    }

    // 7. Pixel-matched 2D overlay crossfade ONLY during [0 .. 0.04] (and tail of dive2d)
    if (appState === '2d') {
      canvas2d.style.opacity = '1'
      canvas2d.style.pointerEvents = 'none'
    } else if (appState === 'diving2d') {
      canvas2d.style.opacity = String(smooth(0.92, 1.0, diveT))
      canvas2d.style.pointerEvents = 'none'
    } else {
      const fade = 1 - smooth(0.0, 0.04, printProgress)
      canvas2d.style.opacity = String(fade)
      canvas2d.style.pointerEvents = 'none'
    }

    // 8. Render 3D scene via WhiteTide lighting
    light.draw(cam, clock, pos3d, false, true, 15, apt.exterior, apt.decor, false, null)

    // Keep scrubber HUD responsive (including phaseLabel after scrubbing jumps!)
    if (appState === 'printing' || appState === 'scrubbing' || appState === '2d' || appState === '3d') {
      updateHUD()
    }
  }

  stepFrame(0.016)
  const readyMs = Math.round(performance.now() - tBoot)
  canvas3d.dataset.ready = 'yes'
  loadingEl.classList.add('done')
  setTimeout(() => (loadingEl.hidden = true), 360)

  let prevTs = performance.now()
  function loop(ts: number): void {
    const dt = (ts - prevTs) / 1000
    prevTs = ts
    stepFrame(dt)
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)

  // Clean verification handle for automated Playwright audits
  ;(window as unknown as Record<string, unknown>).__printDemo = {
    getReadyMs: () => readyMs,
    getMetrics: () => ({
      state: appState,
      paceMode,
      hasPrintedOnce,
      activeDuration,
      progress: Number(printProgress.toFixed(4)),
      cutY: Number(lastCutY.toFixed(4)),
      phaseLabel: lastPhaseLabel,
      skyMode: scene2d.skyMode,
      paletteIdx,
      meshCount,
      boneCount,
      springBones: sBones.length,
      heightCm: Number((printFx.worldHeight * 100).toFixed(1)),
      sylviaVisible: sylvia.visible,
      fxVisible: printFx.group.visible,
      anchorPos: [Number(anchorPos.x.toFixed(3)), Number(anchorPos.y.toFixed(3)), Number(anchorPos.z.toFixed(3))],
      pos3d: [Number(pos3d.x.toFixed(3)), Number(pos3d.y.toFixed(3)), Number(pos3d.z.toFixed(3))],
      camPos: [Number(cam.position.x.toFixed(3)), Number(cam.position.y.toFixed(3)), Number(cam.position.z.toFixed(3))],
      stageSize: [STAGE_W, STAGE_H],
      canvas2dOpacity: Number(canvas2d.style.opacity || '1'),
      springAngleSum: Number(sBones.reduce((a, b, i) => a + b.quaternion.angleTo(sRest[i]!), 0).toFixed(4)),
      hudHidden,
    }),
    setProgress: (p: number) => {
      setScrubProgress(p)
      stepFrame(0.016)
    },
    setInspectOffset: (yaw: number, pitch: number, dist: number) => {
      inspectYawOff = yaw
      inspectPitchOff = pitch
      inspectDistOff = dist
      stepFrame(0.016)
    },
    setOrbit: (yaw: number, pitch: number, dist: number) => {
      orbitYaw = yaw
      orbitPitch = pitch
      orbitDist = dist
    },
    playTransition: (pace?: 'first' | 'fast') => startPrintTransition(pace),
    reset2D: () => resetTo2D(),
    diveBack2D: () => startDiveBack2D(),
    setSky: (s: SkyMode) => {
      toggleSky(s)
      stepFrame(0.016)
    },
    setPalette: (idx: number) => {
      setPalette(idx)
      stepFrame(0.016)
    },
    setPaceMode: (m: PaceMode) => {
      paceMode = m
      updateHUD()
    },
    pressE: () => handleActionE(),
  }
}

boot().catch((err) => {
  console.error(err)
  const el = document.getElementById('loadingText')
  if (el) el.textContent = `加载失败：${String(err)}`
})
