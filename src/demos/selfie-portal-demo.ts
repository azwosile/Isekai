import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import './selfie-portal-demo.css'

type SelfieRuntimeGlobals = typeof globalThis & {
  __selfieAsset?: (url: string) => string
  __selfieModelBase64?: string
}
const runtimeGlobals = globalThis as SelfieRuntimeGlobals
const ASSET = runtimeGlobals.__selfieAsset
const embeddedModelBase64 = runtimeGlobals.__selfieModelBase64
const qUrl = ASSET?.('assets/models/sylvia-q-ep4-web.glb') ?? '/assets/models/sylvia-q-ep4-web.glb'
const TAU = Math.PI * 2
const clamp = T.MathUtils.clamp
const smooth = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b)
const lerp = T.MathUtils.lerp

const stageCanvas = document.querySelector<HTMLCanvasElement>('#stage')!
const paperCanvas = document.querySelector<HTMLCanvasElement>('#paper2d')!
const replayButton = document.querySelector<HTMLButtonElement>('#replay')!
const caption = document.querySelector<HTMLElement>('#shotCaption')!
const modeChip = document.querySelector<HTMLElement>('#modeChip')!
const timelineFill = document.querySelector<HTMLElement>('#timelineFill')!
const paper = paperCanvas.getContext('2d')!
const setRuntimeState = (state: string) => { document.documentElement.dataset.selfieRuntime = state }
setRuntimeState('booting')

function drawWebglFallback(ctx: CanvasRenderingContext2D, w: number, h: number, time = 0) {
  ctx.clearRect(0, 0, w, h)
  const scale = Math.min(w, h) / 720
  ctx.save()
  ctx.fillStyle = '#080d1c'; ctx.fillRect(0, 0, w, h)
  const cx = w * 0.5, cy = h * 0.56
  ctx.globalAlpha = 0.22
  ctx.strokeStyle = '#4bdcf1'; ctx.lineWidth = 3 * scale
  ctx.beginPath(); ctx.arc(cx, cy + 92 * scale, 160 * scale, 0, TAU); ctx.stroke()
  ctx.globalAlpha = 1
  ctx.fillStyle = '#172747'; ctx.fillRect(cx - 120 * scale, cy + 70 * scale, 240 * scale, 16 * scale)
  ctx.fillStyle = '#efb197'; ctx.beginPath(); ctx.arc(cx, cy - 84 * scale, 72 * scale, 0, TAU); ctx.fill()
  ctx.fillStyle = '#283761'; ctx.beginPath(); ctx.arc(cx, cy - 102 * scale, 78 * scale, Math.PI, TAU); ctx.fill()
  ctx.fillStyle = '#e99ab3'; ctx.beginPath(); ctx.ellipse(cx, cy + 55 * scale, 118 * scale, 98 * scale, 0, 0, TAU); ctx.fill()
  ctx.fillStyle = '#263b4b'; ctx.fillRect(cx + 54 * scale, cy - 2 * scale, 82 * scale, 54 * scale)
  ctx.fillStyle = '#8ff8ff'; ctx.beginPath(); ctx.arc(cx + 98 * scale, cy + 24 * scale, 12 * scale, 0, TAU); ctx.fill()
  ctx.fillStyle = '#f5efe4'; ctx.font = `${Math.max(12, 18 * scale)}px system-ui`; ctx.textAlign = 'center'
  ctx.fillText('WebGL fallback · selfie portal preview', cx, h - 36 * scale)
  ctx.restore()
}

let renderer: T.WebGLRenderer
try {
  renderer = new T.WebGLRenderer({ canvas: stageCanvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
} catch (error) {
  console.error('[selfie-demo] WebGL unavailable', error)
  const fallback = stageCanvas.getContext('2d')
  if (!fallback) throw error
  renderer = {
    setPixelRatio() {},
    setSize(width: number, height: number) { stageCanvas.width = width; stageCanvas.height = height },
    outputColorSpace: T.SRGBColorSpace,
    shadowMap: { enabled: false, type: T.BasicShadowMap },
    render() { drawWebglFallback(fallback, stageCanvas.width, stageCanvas.height, performance.now()) },
  } as unknown as T.WebGLRenderer
  caption.textContent = 'WebGL 不可用 · 已启用镜头预览'
  modeChip.textContent = '2D FALLBACK'
  setRuntimeState('fallback')
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.outputColorSpace = T.SRGBColorSpace
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.VSMShadowMap

const scene = new T.Scene()
scene.background = new T.Color('#080d1c')
// Keep the long establishing lens atmospheric without washing the tabletop
// subject into the background. The first camera is roughly 7 units away.
scene.fog = new T.Fog('#080d1c', 9, 24)
const camera = new T.PerspectiveCamera(38, 1, 0.01, 40)
const clock = new T.Clock()
const root = new T.Group()
scene.add(root)

function createFallbackFigure() {
  const figure = new T.Group()
  figure.name = 'q-figure-loading-preview'
  const skin = new T.MeshStandardMaterial({ color: 0xffc0a8, roughness: 0.72 })
  const hair = new T.MeshStandardMaterial({ color: 0x8ab7d7, roughness: 0.62, metalness: 0.05 })
  const dress = new T.MeshStandardMaterial({ color: 0x6f83c2, roughness: 0.58, metalness: 0.08 })
  const dark = new T.MeshStandardMaterial({ color: 0x17243e, roughness: 0.42, metalness: 0.18 })
  const head = new T.Mesh(new T.SphereGeometry(0.28, 24, 18), skin)
  head.position.y = 1.2
  figure.add(head)
  const hairCap = new T.Mesh(new T.SphereGeometry(0.3, 24, 14, 0, TAU, 0, Math.PI * 0.62), hair)
  hairCap.position.set(0, 1.28, -0.015)
  figure.add(hairCap)
  const torso = new T.Mesh(new T.CapsuleGeometry(0.22, 0.34, 8, 16), dress)
  torso.position.y = 0.77
  figure.add(torso)
  const skirt = new T.Mesh(new T.ConeGeometry(0.35, 0.3, 24), dress)
  skirt.position.y = 0.49
  figure.add(skirt)
  for (const x of [-0.11, 0.11]) {
    const leg = new T.Mesh(new T.CapsuleGeometry(0.055, 0.28, 6, 10), skin)
    leg.position.set(x, 0.2, 0)
    figure.add(leg)
    const shoe = new T.Mesh(new T.SphereGeometry(0.09, 12, 8), dark)
    shoe.scale.set(1.25, 0.55, 1.65)
    shoe.position.set(x, 0.02, 0.045)
    figure.add(shoe)
  }
  for (const x of [-0.28, 0.28]) {
    const arm = new T.Mesh(new T.CapsuleGeometry(0.045, 0.3, 6, 10), skin)
    arm.position.set(x, 0.78, 0)
    arm.rotation.z = x < 0 ? -0.34 : 0.34
    figure.add(arm)
  }
  const eyeMaterial = new T.MeshBasicMaterial({ color: 0x13213c })
  for (const x of [-0.1, 0.1]) {
    const eye = new T.Mesh(new T.SphereGeometry(0.035, 12, 8), eyeMaterial)
    eye.position.set(x, 1.19, 0.255)
    figure.add(eye)
  }
  figure.position.y = 0.28
  figure.scale.setScalar(0.72)
  figure.traverse((object) => {
    const mesh = object as T.Mesh
    if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true }
  })
  return figure
}
const fallbackFigure = createFallbackFigure()
root.add(fallbackFigure)

const hemi = new T.HemisphereLight('#a9d9ff', '#0b1021', 0.72)
scene.add(hemi)
const key = new T.DirectionalLight('#ffe2b1', 4.2)
key.position.set(-3.5, 5, 4)
key.castShadow = true
key.shadow.mapSize.set(2048, 2048)
key.intensity = 1.55
scene.add(key)
const rim = new T.PointLight('#71d8ff', 3.8, 8, 2)
rim.position.set(3.2, 2.6, -1.2)
scene.add(rim)
const magenta = new T.PointLight('#c06cff', 2.5, 7, 2)
magenta.position.set(-3.6, 1.5, -2.2)
scene.add(magenta)

function solid(hex: number, roughness = 0.46, metalness = 0.05): T.MeshStandardMaterial {
  return new T.MeshStandardMaterial({ color: hex, roughness, metalness })
}

const floor = new T.Mesh(new T.CylinderGeometry(4.9, 5.4, 0.28, 96), solid(0x101a31, 0.35, 0.24))
floor.position.y = -0.14
floor.receiveShadow = true
root.add(floor)
const floorRing = new T.Mesh(new T.TorusGeometry(3.25, 0.012, 8, 128), new T.MeshBasicMaterial({ color: 0x4bdcf1, transparent: true, opacity: 0.7 }))
floorRing.rotation.x = Math.PI / 2
floorRing.position.y = 0.015
root.add(floorRing)

const back = new T.Mesh(new T.PlaneGeometry(10, 6), new T.MeshStandardMaterial({ color: 0x111a32, roughness: 0.72, metalness: 0.1 }))
back.position.set(0, 2.6, -2.8)
root.add(back)
const stars = new T.Group()
for (let i = 0; i < 62; i++) {
  const dot = new T.Mesh(new T.SphereGeometry(0.008 + (i % 4) * 0.003, 8, 8), new T.MeshBasicMaterial({ color: i % 3 ? 0x8bdfff : 0xffc5f1, transparent: true, opacity: 0.55 }))
  dot.position.set(((i * 47) % 97) / 10 - 4.8, ((i * 31) % 53) / 10 + 0.3, -2.7)
  stars.add(dot)
}
root.add(stars)

const pedestal = new T.Mesh(new T.CylinderGeometry(0.78, 0.94, 0.25, 64), solid(0x18264a, 0.26, 0.35))
pedestal.position.y = 0.13
pedestal.castShadow = true
pedestal.receiveShadow = true
root.add(pedestal)
const pedestalTop = new T.Mesh(new T.CylinderGeometry(0.67, 0.67, 0.025, 64), new T.MeshStandardMaterial({ color: 0x2a426d, emissive: 0x06152a, emissiveIntensity: 2, roughness: 0.25, metalness: 0.5 }))
pedestalTop.position.y = 0.27
root.add(pedestalTop)

const cameraProp = new T.Group()
cameraProp.name = 'independent-mini-camera'
const camBody = new T.Mesh(new RoundedBoxGeometry(0.31, 0.21, 0.14, 3, 0.025), solid(0x263b4b, 0.32, 0.55))
camBody.castShadow = true
cameraProp.add(camBody)
const camTop = new T.Mesh(new T.BoxGeometry(0.08, 0.025, 0.07), solid(0xd9a35d, 0.32, 0.62))
camTop.position.set(-0.08, 0.12, 0)
cameraProp.add(camTop)
const camLens = new T.Mesh(new T.CylinderGeometry(0.058, 0.072, 0.052, 32).rotateX(Math.PI / 2), solid(0x111b2c, 0.22, 0.7))
camLens.position.set(0, -0.015, 0.096)
cameraProp.add(camLens)
const camGlass = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.009, 32).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x8ff8ff, emissive: 0x44dfff, emissiveIntensity: 2.4, roughness: 0.12, metalness: 0.3 }))
camGlass.position.set(0, -0.015, 0.128)
cameraProp.add(camGlass)
const camScreen = new T.Mesh(new T.PlaneGeometry(0.14, 0.08), new T.MeshBasicMaterial({ color: 0x86f5ed, transparent: true, opacity: 0.85, side: T.DoubleSide }))
camScreen.position.set(0, 0.01, -0.072)
camScreen.rotation.y = Math.PI
cameraProp.add(camScreen)
const cameraGlow = new T.PointLight(0x5eefff, 0, 1.2, 2)
cameraGlow.position.set(0, -0.015, 0.17)
cameraProp.add(cameraGlow)

const cardCanvas = document.createElement('canvas')
cardCanvas.width = 512
cardCanvas.height = 640
const cardCtx = cardCanvas.getContext('2d')!
function drawCard(ctx: CanvasRenderingContext2D, empty = false) {
  ctx.clearRect(0, 0, 512, 640)
  ctx.fillStyle = '#f5efe4'
  ctx.fillRect(0, 0, 512, 640)
  ctx.fillStyle = '#1a263b'
  ctx.fillRect(26, 26, 460, 480)
  if (!empty) {
    const grad = ctx.createLinearGradient(26, 26, 486, 506)
    grad.addColorStop(0, '#3b8d9b')
    grad.addColorStop(0.55, '#ecb18e')
    grad.addColorStop(1, '#5a4a9b')
    ctx.fillStyle = grad
    ctx.fillRect(26, 26, 460, 480)
    ctx.fillStyle = '#ffdfab'
    ctx.beginPath(); ctx.arc(260, 235, 88, 0, TAU); ctx.fill()
    ctx.fillStyle = '#f1a3b9'
    ctx.beginPath(); ctx.ellipse(260, 390, 128, 105, 0, 0, TAU); ctx.fill()
    ctx.fillStyle = '#28365e'
    ctx.beginPath(); ctx.arc(260, 213, 96, Math.PI, TAU); ctx.fill()
    ctx.fillStyle = '#172139'
    ctx.roundRect(320, 276, 60, 36, 9); ctx.fill()
    ctx.fillStyle = '#e8ffff'
    ctx.font = 'bold 22px Arial'
    ctx.fillText('SELFIE / 02', 42, 548)
    ctx.fillStyle = '#5c7898'
    ctx.font = '18px Arial'
    ctx.fillText('a tiny camera, a very large crossing', 42, 584)
  } else {
    ctx.strokeStyle = '#7ce5ef'
    ctx.lineWidth = 5
    ctx.setLineDash([12, 12])
    ctx.strokeRect(60, 92, 392, 350)
    ctx.setLineDash([])
    ctx.fillStyle = '#1d3851'
    ctx.font = 'bold 24px Arial'
    ctx.fillText('THE IMAGE IS NOW A DOOR', 58, 535)
  }
}
drawCard(cardCtx)
const cardTexture = new T.CanvasTexture(cardCanvas)
cardTexture.colorSpace = T.SRGBColorSpace
const card = new T.Mesh(new T.PlaneGeometry(0.72, 0.9), new T.MeshBasicMaterial({ map: cardTexture, transparent: true, side: T.DoubleSide }))
card.visible = false
card.castShadow = true
root.add(card)

const portalGroup = new T.Group()
portalGroup.visible = false
const portalGlow = new T.Mesh(new T.PlaneGeometry(1.75, 2.22), new T.MeshBasicMaterial({ color: 0x69eaff, transparent: true, opacity: 0, side: T.DoubleSide, blending: T.AdditiveBlending }))
portalGroup.add(portalGlow)
const portalFrame = new T.Mesh(new T.RingGeometry(1.02, 1.13, 64), new T.MeshBasicMaterial({ color: 0xf5d78c, transparent: true, opacity: 0, side: T.DoubleSide }))
portalFrame.scale.set(0.78, 1.0, 1)
portalGroup.add(portalFrame)
root.add(portalGroup)

function draw2DWorld(alpha = 1) {
  const w = paperCanvas.width, h = paperCanvas.height
  paper.clearRect(0, 0, w, h)
  paper.fillStyle = '#f7e9d4'; paper.fillRect(0, 0, w, h)
  paper.fillStyle = '#203253'; paper.fillRect(0, h * 0.67, w, h * 0.33)
  paper.fillStyle = '#edba9c'; paper.fillRect(w * 0.09, h * 0.11, w * 0.82, h * 0.48)
  paper.fillStyle = '#2d4774'; paper.fillRect(w * 0.15, h * 0.17, w * 0.7, h * 0.38)
  paper.strokeStyle = '#78e9ef'; paper.lineWidth = 8; paper.strokeRect(w * 0.15, h * 0.17, w * 0.7, h * 0.38)
  paper.fillStyle = '#ffdfab'; paper.beginPath(); paper.arc(w * 0.5, h * 0.45, h * 0.095, 0, TAU); paper.fill()
  paper.fillStyle = '#29365e'; paper.beginPath(); paper.arc(w * 0.5, h * 0.425, h * 0.1, Math.PI, TAU); paper.fill()
  paper.fillStyle = '#e98eaf'; paper.beginPath(); paper.ellipse(w * 0.5, h * 0.69, h * 0.15, h * 0.18, 0, 0, TAU); paper.fill()
  paper.fillStyle = '#162641'; paper.roundRect(w * 0.56, h * 0.45, w * 0.085, h * 0.055, 12); paper.fill()
  paper.fillStyle = '#253b5e'; paper.font = '700 30px system-ui'; paper.fillText('2D / THE OTHER SIDE', w * 0.08, h * 0.88)
  paper.fillStyle = '#5e7894'; paper.font = '18px system-ui'; paper.fillText('the selfie is now a playable door', w * 0.08, h * 0.93)
  paper.globalAlpha = alpha
}
paperCanvas.width = 1440
paperCanvas.height = 900
draw2DWorld(1)

let model: T.Group | null = null
let mixer: T.AnimationMixer | null = null
let interactAction: T.AnimationAction | null = null
let ready = false
const loader = new GLTFLoader()
const onModelLoaded = (gltf: GLTF) => {
  const loadedModel = gltf.scene
  model = loadedModel
  // The source GLB is authored at life-size scale. This demo is a tabletop
  // portrait stage, so keep the Q figure visibly small and fully framed.
  loadedModel.scale.setScalar(0.58)
  loadedModel.position.set(0, 0.27, 0)
  loadedModel.traverse((obj) => {
    const mesh = obj as T.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) {
      const standard = material as T.MeshStandardMaterial
      if ('roughness' in standard) standard.roughness = Math.max(0.5, Number(standard.roughness ?? 0.7))
      if ('metalness' in standard) standard.metalness = Math.min(0.18, Number(standard.metalness ?? 0))
    }
  })
  const hand = loadedModel.getObjectByName('Hand_R')
  if (hand) {
    cameraProp.position.set(0.015, 0.012, 0.045)
    cameraProp.rotation.set(-0.2, 0.05, 0.12)
    hand.add(cameraProp)
  } else loadedModel.add(cameraProp)
  // The source interaction clip starts with a root-scale/translation flourish
  // intended for the original game scene. It moves the figure out of this
  // tabletop composition during the establishing shots, so the demo keeps the
  // Q figure posed while the camera and handheld prop carry the motion.
  mixer = null
  interactAction = null
  root.add(loadedModel)
  fallbackFigure.visible = false
  ready = true
  modeChip.textContent = '3D STUDIO'
  setRuntimeState('model-loaded')
  if (probeMode) { manualStart = performance.now() - probePhase * 1000; frame(performance.now()) }
}
const onModelError = (error: unknown) => {
  console.error('[selfie-demo] model load failed', error)
  document.documentElement.dataset.selfieModelError = String(error instanceof Error ? error.message : error).slice(0, 180)
  ready = true
  caption.textContent = '模型加载失败 · 仍可观看镜头节奏'
  modeChip.textContent = 'MODEL ERROR'
  setRuntimeState('model-error')
}
let embeddedStarted = false
if (embeddedModelBase64) {
  try {
    const text = atob(embeddedModelBase64)
    const raw = new Uint8Array(text.length)
    for (let i = 0; i < text.length; i++) raw[i] = text.charCodeAt(i)
    const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
    loader.parse(buffer, '', onModelLoaded, onModelError)
    embeddedStarted = true
  } catch (error) {
    onModelError(error)
  }
}
if (!embeddedStarted) loader.load(qUrl, onModelLoaded, undefined, onModelError)

const start = performance.now()
const duration = 12.4
let manualStart = start
const probeMode = new URLSearchParams(location.search).has('probe')
const probePhase = clamp(Number(new URLSearchParams(location.search).get('at') ?? 0), 0, duration - 0.01)
const noMixMode = new URLSearchParams(location.search).has('nomix')
if (probeMode) setTimeout(() => { manualStart = performance.now() - probePhase * 1000; frame(performance.now()) }, 4000)
function restart() {
  manualStart = performance.now()
  paperCanvas.style.opacity = '0'
  paperCanvas.style.clipPath = 'circle(0% at 50% 50%)'
  portalGroup.visible = false
  card.visible = false
  card.scale.setScalar(1)
  if (model) model.visible = true
}
replayButton.addEventListener('click', restart)
stageCanvas.addEventListener('click', restart)
window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'r') restart() })

function setCaption(text: string, mode: string) { caption.textContent = text; modeChip.textContent = mode }
function frame(t: number) {
  if (!probeMode) requestAnimationFrame(frame)
  const dt = Math.min(clock.getDelta(), 0.05)
  const local = ((performance.now() - manualStart) / 1000) % duration
  const phase = local
  document.documentElement.dataset.selfiePhase = phase.toFixed(2)
  document.documentElement.dataset.selfieModelVisible = String(Boolean(model?.visible))
  fallbackFigure.visible = !model && phase < 7.85
  if (mixer && !noMixMode) mixer.update(dt)
  floorRing.rotation.z = local * 0.04
  stars.rotation.y = local * 0.015
  cameraGlow.intensity = phase > 3.9 && phase < 4.65 ? 8 + Math.sin(phase * 40) * 3 : 0
  const cameraFlash = phase > 4.05 && phase < 4.34 ? 1 - smooth(4.05, 4.34, phase) : 0
  camGlass.material.emissiveIntensity = 2.4 + cameraFlash * 8

  if (phase < 1.8) {
    const k = smooth(0, 1.8, phase)
    camera.position.set(3.6 - k * 1.25, 2.25 - k * 0.25, 4.35 - k * 1.05)
    camera.lookAt(0, 0.62, 0)
    if (model) model.rotation.y = -0.42
    cameraProp.position.set(0.015, 0.012, 0.045)
    setCaption('建立空间 · 让观众先看见人和相机', 'SHOT 01 / ESTABLISH')
  } else if (phase < 3.6) {
    const k = smooth(1.8, 3.6, phase)
    const angle = lerp(0.6, -0.45, k)
    camera.position.set(Math.sin(angle) * 2.5, 1.35 + Math.sin(k * Math.PI) * 0.2, Math.cos(angle) * 2.5 + 1.1)
    camera.lookAt(0, 0.62, 0)
    if (model) model.rotation.y = lerp(-0.4, 0.28, k)
    cameraProp.position.set(0.015, lerp(0.012, 0.055, k), lerp(0.045, 0.09, k))
    cameraProp.rotation.z = 0.12 + Math.sin(k * Math.PI) * 0.08
    setCaption('绕到正面 · 小人抬起自己的相机', 'SHOT 02 / ORBIT')
  } else if (phase < 4.55) {
    const k = smooth(3.6, 4.55, phase)
    camera.position.set(1.35 - k * 0.76, 1.15 + k * 0.12, 2.05 - k * 0.88)
    camera.lookAt(0, 0.62, 0)
    cameraProp.position.set(0.015, 0.055, 0.09)
    cameraProp.rotation.z = 0.12 + k * 0.18
    setCaption(phase < 4.05 ? '镜头锁定 · 取景框亮起' : '快门 · 这一帧真的来自相机', 'SHOT 03 / LOCK')
  } else if (phase < 6.7) {
    const k = smooth(4.55, 6.7, phase)
    camera.position.set(1.88 + k * 0.42, 1.22 + k * 0.18, 2.45 + k * 0.12)
    camera.lookAt(0.46 + k * 0.76, 0.78 + k * 0.18, -0.05)
    cameraProp.position.set(0.015, 0.055, 0.09)
    card.visible = true
    const e = smooth(4.55, 6.2, phase)
    card.position.set(0.18 + e * 1.28, 0.74 + Math.sin(e * Math.PI) * 0.38, 0.16 - e * 0.24)
    card.rotation.set(0.06, -0.12 + e * 0.3, -0.1 + Math.sin(e * Math.PI) * 0.16)
    card.scale.setScalar(0.58 + Math.sin(e * Math.PI) * 0.08)
    setCaption('出片 · 相纸从镜头前端吐出，镜头跟着它走', 'SHOT 04 / EJECT')
  } else if (phase < 8.55) {
    const k = smooth(6.7, 8.55, phase)
    card.visible = true
    card.position.set(1.56, 1.08, -0.09)
    card.rotation.set(0, 0, 0)
    card.scale.setScalar(0.82)
    portalGroup.visible = true
    portalGroup.position.set(1.58, 1.08, -0.12)
    portalGroup.rotation.y = 0
    portalGlow.material.opacity = smooth(6.7, 7.3, phase) * (1 - smooth(8.1, 8.55, phase)) * 0.72
    portalFrame.material.opacity = smooth(6.7, 7.3, phase) * (1 - smooth(8.1, 8.55, phase))
    camera.position.set(2.18 - k * 0.3, 1.22, 1.4 - k * 0.72)
    camera.lookAt(1.55, 1.08, -0.1)
    if (phase > 7.85 && model) model.visible = false
    setCaption('相片立起来 · 平面开始拥有深度', 'SHOT 05 / PORTAL')
  } else {
    const k = smooth(8.55, 10.35, phase)
    camera.position.set(1.88 - k * 0.92, 1.12, 0.68 - k * 0.56)
    camera.lookAt(1.58, 1.08, -0.1)
    const paperReveal = smooth(8.75, 10.15, phase)
    paperCanvas.style.opacity = String(paperReveal)
    paperCanvas.style.clipPath = `circle(${Math.min(160, paperReveal * 160)}% at 67% 53%)`
    if (phase > 9.7 && model) model.visible = false
    if (phase > 10.2) setCaption('穿过相片 · 3D 小人进入 2D 世界', 'SHOT 06 / CROSS')
    else setCaption('镜头穿过纸面 · 2D 画面接管视线', 'SHOT 06 / PUSH')
  }

  if (phase < 8.75) paperCanvas.style.opacity = '0'
  timelineFill.style.transform = `scaleX(${phase / duration})`
  renderer.render(scene, camera)
}

function resize() {
  const w = innerWidth, h = innerHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  paperCanvas.width = Math.max(1, Math.floor(w * devicePixelRatio))
  paperCanvas.height = Math.max(1, Math.floor(h * devicePixelRatio))
  paperCanvas.style.width = `${w}px`; paperCanvas.style.height = `${h}px`
  draw2DWorld(1)
}
addEventListener('resize', resize)
resize()
frame(start)
