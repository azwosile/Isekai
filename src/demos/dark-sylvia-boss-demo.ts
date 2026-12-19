import * as T from 'three'
import {
  createGpuAoPass,
  detectHardwareGpu,
  enableDisplaySrgbInOffscreenRt,
} from '../world3d/gpu-ao.ts'
import {
  getSylviaFullModelUrl,
  loadSylviaFull,
  resolveSylviaFullScale,
  type SylviaFullAvatar,
} from '../world3d/sylvia-full.ts'
import './dark-sylvia-boss-demo.css'

type Phase = 'mirror' | 'shadow' | 'reveal' | 'breach'
type PhaseStyle = { label: string; code: string; dark: number; reveal: number; glitch: number; motion: string; scale: number }

const PHASES: Record<Phase, PhaseStyle> = {
  mirror: { label: '镜像模仿 · 黑曜覆写体', code: 'MIRROR', dark: .78, reveal: 0, glitch: .16, motion: 'Walk_Test', scale: 1 },
  shadow: { label: '维度封锁 · 阴影无敌', code: 'SHADOW', dark: 1, reveal: 0, glitch: .38, motion: 'Idle', scale: 1.02 },
  reveal: { label: '台灯显形 · 暖光剥离阴影', code: 'REVEAL', dark: .86, reveal: 1, glitch: .54, motion: 'Wave', scale: 1.02 },
  breach: { label: '破屏入桌 · 3D 巨型覆写体', code: 'BREACH', dark: .94, reveal: .68, glitch: .86, motion: 'Run_Test', scale: 1.08 },
}

const stage = document.querySelector<HTMLCanvasElement>('#stage')!
const paper = document.querySelector<HTMLCanvasElement>('#paper')!
const phaseCaption = document.querySelector<HTMLElement>('#phaseCaption')!
const phaseCode = document.querySelector<HTMLElement>('#phaseCode')!
const modelState = document.querySelector<HTMLElement>('#modelState')!
const stageCtx = stage.getContext('webgl2')
if (!stageCtx) throw new Error('WebGL2 is required for the boss material preview.')

const renderer = new T.WebGLRenderer({ canvas: stage, context: stageCtx, antialias: true, alpha: false, powerPreference: 'high-performance' })
renderer.outputColorSpace = T.SRGBColorSpace
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.VSMShadowMap
const scene = new T.Scene()
scene.background = new T.Color('#080512')
scene.fog = new T.Fog('#080512', 5, 12)
const camera = new T.PerspectiveCamera(35, 1, .02, 30)
camera.position.set(2.45, 1.16, 3.55)
camera.lookAt(0, .82, 0)
const gpu = detectHardwareGpu(renderer)
const aoQuality = (gpu.isSoftware ? 0 : Math.max(1, gpu.recommendedQuality)) as 0 | 1 | 2
const aoPass = createGpuAoPass(renderer, camera)
aoPass.setNight(1)
const uRtActive = { value: 0 }
const clock = new T.Clock()
let avatar: SylviaFullAvatar | null = null
let phase: Phase = 'mirror'
let activeAction: T.AnimationAction | null = null
let elapsed = 0
let avatarBaseY = 0

scene.add(new T.HemisphereLight('#6b4c9b', '#120922', 2.35))
const key = new T.DirectionalLight('#ffe0ee', 4.2)
key.position.set(-2.4, 4.6, 3.5)
key.castShadow = true
key.shadow.mapSize.set(1024, 1024)
scene.add(key)
const red = new T.PointLight('#ed2d72', 16, 6, 2)
red.position.set(-2.3, 1.9, -1.5)
scene.add(red)
const violet = new T.PointLight('#864dff', 17, 6, 2)
violet.position.set(2.4, 1.3, -1.1)
scene.add(violet)
const warm = new T.PointLight('#ffca80', 0, 5, 2)
warm.position.set(0, 2.5, 2.3)
scene.add(warm)

const floor = new T.Mesh(new T.CircleGeometry(3.3, 96), new T.MeshStandardMaterial({ color: 0x120a1b, roughness: .55, metalness: .2 }))
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)
const ring = new T.Mesh(new T.TorusGeometry(1.55, .012, 8, 96), new T.MeshBasicMaterial({ color: 0xd52d78, transparent: true, opacity: .58 }))
ring.rotation.x = Math.PI / 2
ring.position.y = .012
scene.add(ring)
enableDisplaySrgbInOffscreenRt(scene, uRtActive)

function resize(): void {
  const rect = stage.getBoundingClientRect()
  const w = Math.max(1, rect.width)
  const h = Math.max(1, rect.height)
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  aoPass.configure(aoQuality)
  if (avatar) avatar.uniforms.uAoEnabled.value = aoPass.rt !== null ? 1 : 0
}

function setMotion(name: string): void {
  if (!avatar) return
  const clip = avatar.clips.find((item) => item.name === name) ?? avatar.clips[0]
  if (!clip) return
  avatar.mixer.stopAllAction()
  activeAction = avatar.mixer.clipAction(clip)
  activeAction.reset().setEffectiveWeight(1).setEffectiveTimeScale(name === 'Run_Test' ? 1.06 : .72).play()
}

function setPhase(next: Phase): void {
  phase = next
  const style = PHASES[next]
  phaseCaption.textContent = style.label
  phaseCode.textContent = style.code
  document.querySelectorAll<HTMLButtonElement>('[data-phase]').forEach((button) => button.classList.toggle('active', button.dataset.phase === next))
  if (avatar) {
    avatar.root.scale.setScalar(resolveSylviaFullScale(1.72) * style.scale)
    rebaseAvatar()
    avatar.uniforms.bossDark.value = style.dark
    avatar.uniforms.bossReveal.value = style.reveal
    avatar.uniforms.bossGlitch.value = style.glitch
    setMotion(style.motion)
  }
  warm.intensity = style.reveal * 7.5
  ring.material.opacity = .34 + style.glitch * .34
}

function rebaseAvatar(): void {
  if (!avatar) return
  avatar.root.position.y = 0
  const box = new T.Box3().setFromObject(avatar.root)
  avatarBaseY = -box.min.y
  avatar.root.position.y = avatarBaseY
}

function startScene(): void {
  const style = PHASES[phase]
  if (!avatar) return
  avatar.root.scale.setScalar(resolveSylviaFullScale(1.72) * style.scale)
  rebaseAvatar()
  avatar.root.position.z = 0
  scene.add(avatar.root)
  avatar.face({ serious: .72, lookX: -.12, lookZ: -.04 })
  avatar.uniforms.uAoEnabled.value = aoPass.rt !== null ? 1 : 0
  setPhase(phase)
  modelState.textContent = '等身 GLB 已载入 · 暗黑材质已启用'
}

function drawPaperBackground(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#241436'); bg.addColorStop(.58, '#110a1c'); bg.addColorStop(1, '#080512')
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h)
  ctx.save(); ctx.globalAlpha = .3
  for (let i = 0; i < 12; i++) {
    const x = (i * 83 + 28) % w; const y = (i * 47 + 24) % h
    ctx.fillStyle = i % 3 === 0 ? '#57d9e8' : i % 3 === 1 ? '#d9a84f' : '#a879ff'; ctx.beginPath(); ctx.arc(x, y + Math.sin(t * .7 + i) * 6, 1.5 + i % 3, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}

const MINI_POSES: readonly (readonly [number, number, number, number])[] = [
  [129, 7, 152, 346], [491, 7, 153, 346], [788, 6, 224, 329], [1146, 9, 207, 343],
  [64, 365, 282, 320], [432, 366, 221, 339], [781, 365, 275, 326], [1156, 365, 216, 348],
  [63, 792, 235, 281], [401, 782, 300, 256], [774, 723, 259, 340], [1174, 726, 214, 350],
]
let darkSprite: HTMLCanvasElement | null = null

function loadDarkSprite(): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      darkSprite = document.createElement('canvas'); darkSprite.width = image.width; darkSprite.height = image.height
      const ctx = darkSprite.getContext('2d')!; ctx.drawImage(image, 0, 0)
      const data = ctx.getImageData(0, 0, image.width, image.height)
      for (let i = 0; i < data.data.length; i += 4) {
        const excess = data.data[i + 1]! - Math.max(data.data[i]!, data.data[i + 2]!)
        if (excess > 90) data.data[i + 3] = 0
        else if (excess > 8) data.data[i + 3] = Math.round(data.data[i + 3]! * Math.max(0, Math.min(1, (90 - excess) / 82)))
      }
      ctx.putImageData(data, 0, 0); resolve()
    }
    image.onerror = () => reject(new Error('无法加载暗黑 2D 小人图集'))
    image.src = `${import.meta.env.BASE_URL}assets/world2d/mini-dark-sylvia.png`
  })
}

function drawPaper(t: number): void {
  const ctx = paper.getContext('2d')!
  const dpr = Math.min(devicePixelRatio, 2)
  const targetW = Math.max(320, Math.floor(paper.clientWidth * dpr))
  const targetH = Math.max(260, Math.floor(paper.clientHeight * dpr))
  if (paper.width !== targetW || paper.height !== targetH) { paper.width = targetW; paper.height = targetH }
  const w = paper.width
  const h = paper.height
  const sx = w / Math.max(1, paper.clientWidth); const sy = h / Math.max(1, paper.clientHeight)
  ctx.setTransform(sx, 0, 0, sy, 0, 0)
  const vw = paper.clientWidth; const vh = paper.clientHeight
  drawPaperBackground(ctx, vw, vh, t)
  const style = PHASES[phase]
  ctx.save(); ctx.translate(vw * .5, vh * .57)
  const frame = phase === 'shadow' ? 0 : phase === 'reveal' ? 11 : phase === 'breach' ? 9 : Math.floor(t * 7) % 4
  if (darkSprite) {
    const [ix, iy, iw, ih] = MINI_POSES[frame]!
    const k = Math.min(vh * .58 / ih, vw * .58 / iw)
    ctx.save(); ctx.scale(k, k)
    ctx.drawImage(darkSprite, ix, iy, iw, ih, -iw * .5, -ih * .5, iw, ih)
    ctx.restore()
  } else drawDarkPaperFallback(ctx, phase, style.reveal, style.glitch, t)
  ctx.restore()
  const glow = ctx.createRadialGradient(vw * .5, vh * .58, 4, vw * .5, vh * .58, Math.min(vw, vh) * .32)
  glow.addColorStop(0, `rgba(73,212,220,${.10 + style.glitch * .12})`); glow.addColorStop(.48, `rgba(163,78,232,${.10 + style.glitch * .08})`); glow.addColorStop(1, 'rgba(163,78,232,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, vw, vh)
  ctx.strokeStyle = style.reveal ? '#ffd18a' : phase === 'breach' ? '#49d4dc' : '#a34ee8'; ctx.globalAlpha = .8; ctx.lineWidth = 1.5
  ctx.strokeRect(18, 18, vw - 36, vh - 36); ctx.globalAlpha = 1
  ctx.fillStyle = '#f6cde9'; ctx.font = '700 12px ui-monospace, monospace'; ctx.fillText(`${PHASES[phase].code} · 2D FRAME`, 28, vh - 26)
}

function drawDarkPaperFallback(ctx: CanvasRenderingContext2D, activePhase: Phase, reveal: number, glitch: number, t: number): void {
  const pulse = 1 + Math.sin(t * 3.2) * .025
  ctx.save()
  ctx.scale(pulse, pulse)
  ctx.translate(0, Math.sin(t * 1.6) * 2)
  ctx.globalAlpha = .92
  ctx.shadowColor = activePhase === 'reveal' ? '#ffd18a' : activePhase === 'breach' ? '#ff354d' : '#49d4dc'
  ctx.shadowBlur = 22 + glitch * 18
  ctx.fillStyle = '#191027'
  ctx.beginPath(); ctx.ellipse(0, -56, 30, 34, 0, 0, Math.PI * 2); ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = '#a34ee8'
  ctx.beginPath(); ctx.moveTo(-30, -61); ctx.quadraticCurveTo(-53, -42, -37, -10); ctx.lineTo(-20, -30); ctx.lineTo(-8, -79); ctx.closePath(); ctx.fill()
  ctx.beginPath(); ctx.moveTo(30, -61); ctx.quadraticCurveTo(53, -42, 37, -10); ctx.lineTo(20, -30); ctx.lineTo(8, -79); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#f7c6dd'; ctx.beginPath(); ctx.ellipse(0, -52, 22, 26, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#36245f'; ctx.beginPath(); ctx.moveTo(-21, -60); ctx.quadraticCurveTo(0, -77, 21, -60); ctx.lineTo(13, -48); ctx.quadraticCurveTo(0, -58, -13, -48); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#2d75d8'; ctx.beginPath(); ctx.ellipse(-9, -52, 3.6, 5, 0, 0, Math.PI * 2); ctx.ellipse(9, -52, 3.6, 5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#211a43'; ctx.beginPath(); ctx.moveTo(-24, -21); ctx.lineTo(24, -21); ctx.lineTo(42, 52); ctx.quadraticCurveTo(0, 70, -42, 52); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#49d4dc'; ctx.beginPath(); ctx.moveTo(-22, -22); ctx.lineTo(0, -7); ctx.lineTo(22, -22); ctx.lineTo(14, 17); ctx.lineTo(0, 7); ctx.lineTo(-14, 17); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = '#ffd18a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(39, 42); ctx.lineTo(61, -6); ctx.stroke()
  ctx.fillStyle = '#ffd18a'; ctx.beginPath(); ctx.arc(63, -10, 8 + glitch * 3, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#56dce8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-34, 2); ctx.lineTo(-55, 40); ctx.moveTo(34, 2); ctx.lineTo(55, 40); ctx.stroke()
  if (reveal > .5) { ctx.strokeStyle = '#ffd18a'; ctx.globalAlpha = .65; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -16, 65 + Math.sin(t * 2) * 4, 0, Math.PI * 2); ctx.stroke() }
  ctx.restore()
}

document.querySelectorAll<HTMLButtonElement>('[data-phase]').forEach((button) => button.addEventListener('click', () => setPhase(button.dataset.phase as Phase)))
window.addEventListener('keydown', (e) => {
  if (!e.repeat && e.code === 'KeyO') aoPass.setOutline(!aoPass.outlineEnabled)
})
window.addEventListener('resize', resize)
Object.assign(window, {
  __bossPreview: {
    setPhase,
    setOutline: (enabled: boolean) => aoPass.setOutline(enabled),
    get outlineEnabled() { return aoPass.outlineEnabled },
    get ready() { return avatar !== null },
  },
})

Promise.all([
  loadSylviaFull(getSylviaFullModelUrl('high', import.meta.env.BASE_URL), null),
  loadDarkSprite(),
]).then(([loaded]) => { avatar = loaded; startScene(); resize() }).catch((error) => { modelState.textContent = String(error); console.error(error) })

function frame(): void {
  const dt = Math.min(.05, clock.getDelta()); elapsed += dt
  if (avatar) {
    avatar.uniforms.bossTime.value = elapsed
    avatar.mixer.update(dt)
    avatar.root.rotation.y = Math.sin(elapsed * .28) * .16
    avatar.root.position.x = Math.sin(elapsed * .42) * .045
    avatar.root.position.y = avatarBaseY + Math.abs(Math.sin(elapsed * 1.8)) * (phase === 'breach' ? .022 : .008)
  }
  ring.rotation.z = elapsed * .18
  violet.intensity = 10 + Math.sin(elapsed * 2.2) * 3
  red.intensity = 9 + Math.sin(elapsed * 3.1 + 1) * 2
  const usePost = aoPass.rt !== null
  uRtActive.value = usePost ? 1 : 0
  if (avatar) avatar.uniforms.uAoEnabled.value = usePost ? 1 : 0
  renderer.setRenderTarget(usePost ? aoPass.rt : null)
  renderer.render(scene, camera)
  if (usePost) {
    aoPass.resolve(camera)
    uRtActive.value = 0
  }
  drawPaper(elapsed)
  requestAnimationFrame(frame)
}
resize(); requestAnimationFrame(frame)
