import { createStage } from './bridge/runtime.ts'
import {
  createMainStore,
  readIntegrationSnapshot,
  triggerMiniPrinterReturn,
  type AvatarMode,
  type GpuQualityTier,
  type IntegrationSnapshot,
  type MainWorld,
} from './bridge/integration.ts'
import { SoundKit } from './shared/audio/sound-kit.ts'
import type { DimensionState, PlayerSnapshot } from './shared/state/types.ts'
import type { SeasonId } from './world2d/season-course.ts'
import {
  createSeasonStageController,
  type SeasonPrompt,
  type SeasonRuntimeInfo,
  type SeasonStageAdapter,
} from './world2d/season-stage.ts'
import type {
  AnimName,
  GpuPerfSnapshot,
  InteractTarget,
  SnapPhase,
  TabletopPrompt,
  WhiteTideRuntimeInfo,
  WhiteTideStageAdapter,
} from './world3d/whitetide-stage.ts'
import type { SylviaFullTier } from './world3d/sylvia-full.ts'
import './ui/app.css'

const host = document.querySelector<HTMLElement>('#world')!
const dimBadge = document.querySelector<HTMLElement>('#dimBadge')!
const goalText = document.querySelector<HTMLElement>('#goalText')!
const leafBadge = document.querySelector<HTMLElement>('#leafBadge')!
const printBadge = document.querySelector<HTMLElement>('#printBadge')!
const avatarToggleBtn = document.querySelector<HTMLButtonElement>('#avatarToggleBtn')!
const quickSwitchBtn = document.querySelector<HTMLButtonElement>('#quickSwitch')!
const resetBtn = document.querySelector<HTMLButtonElement>('#resetBtn')!
const promptPill = document.querySelector<HTMLButtonElement>('#promptPill')!
const promptKeyEl = document.querySelector<HTMLElement>('#promptKey')!
const promptTextEl = document.querySelector<HTMLElement>('#promptText')!
const keyHintsEl = document.querySelector<HTMLElement>('#keyHints')!
const noticeEl = document.querySelector<HTMLElement>('#notice')!
const loadingEl = document.querySelector<HTMLElement>('#loading')!

const printBanner = document.querySelector<HTMLElement>('#printBanner')!
const printPhaseEl = document.querySelector<HTMLElement>('#printPhase')!
const printPctEl = document.querySelector<HTMLElement>('#printPct')!
const printFillEl = document.querySelector<HTMLElement>('#printFill')!

const hud2dStrip = document.querySelector<HTMLElement>('#hud2dStrip')!
const sectionBadge = document.querySelector<HTMLElement>('#sectionBadge')!
const dashPill = document.querySelector<HTMLElement>('#dashPill')!
const comboBadge = document.querySelector<HTMLElement>('#comboBadge')!
const quickUnlockBtn = document.querySelector<HTMLButtonElement>('#quickUnlockBtn')!

const dock3d = document.querySelector<HTMLElement>('#dock3d')!
const dock2d = document.querySelector<HTMLElement>('#dock2d')!
const ep6WaveBtn = document.querySelector<HTMLButtonElement>('#ep6WaveBtn')!
const ep6ExprBtn = document.querySelector<HTMLButtonElement>('#ep6ExprBtn')!
const ep6TierBtn = document.querySelector<HTMLButtonElement>('#ep6TierBtn')!
const qualityBtn = document.querySelector<HTMLButtonElement>('#qualityBtn')!
const perfBtn = document.querySelector<HTMLButtonElement>('#perfBtn')!
const paletteBtn = document.querySelector<HTMLButtonElement>('#paletteBtn')!
const feelBtn = document.querySelector<HTMLButtonElement>('#feelBtn')!
const retryBtn = document.querySelector<HTMLButtonElement>('#retryBtn')!

const gpuPerfPanel = document.querySelector<HTMLElement>('#gpuPerfPanel')!
const perfFpsEl = document.querySelector<HTMLElement>('#perfFps')!
const perfGpuEl = document.querySelector<HTMLElement>('#perfGpu')!
const perfPipelineEl = document.querySelector<HTMLElement>('#perfPipeline')!
const perfLoadEl = document.querySelector<HTMLElement>('#perfLoad')!
const perfAvatarEl = document.querySelector<HTMLElement>('#perfAvatar')!
const perfHintEl = document.querySelector<HTMLElement>('#perfHint')!

const viewfinderEl = document.querySelector<HTMLElement>('#viewfinder')!
const vfTagEl = document.querySelector<HTMLElement>('#vfTag')!
const vfStatusEl = document.querySelector<HTMLElement>('#vfStatus')!
const shutterFlashEl = document.querySelector<HTMLElement>('#shutterFlash')!

const seasonButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-season]'))

const store = createMainStore()
const sfx = new SoundKit()
const lifetime = new AbortController()
const { signal } = lifetime

// Shared hidden 2D canvas so the 3D Giant Oak Table displays the REAL live hand-painted WebP 2D cloister!
const world2dCanvas = document.createElement('canvas')
world2dCanvas.tabIndex = 0
world2dCanvas.hidden = true
world2dCanvas.setAttribute('aria-label', '2D 手绘四季回廊')
host.append(world2dCanvas)

let world3dRef: WhiteTideStageAdapter | null = null
let world2dRef: SeasonStageAdapter | null = null
let toastTimer = 0
let perfVisible = false

function clearToast(): void {
  window.clearTimeout(toastTimer)
  noticeEl.textContent = ''
}

function showToast(text: string, ms = 3000): void {
  if (!text) {
    clearToast()
    return
  }
  noticeEl.textContent = text
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    if (noticeEl.textContent === text) noticeEl.textContent = ''
  }, ms)
}

function updatePromptUI(prompt: TabletopPrompt | SeasonPrompt | null): void {
  if (!prompt) {
    promptPill.hidden = true
    return
  }
  promptKeyEl.textContent = prompt.key
  promptTextEl.textContent = prompt.text
  promptPill.hidden = false
}

let lastPrintActive = false
let lastPrintPct = -1
let lastPrintLabel = ''

function updatePrintBanner(status: { active: boolean; progress: number; label: string }): boolean {
  const activeChanged = status.active !== lastPrintActive
  lastPrintActive = status.active
  if (activeChanged) {
    printBanner.hidden = !status.active
    document.body.classList.toggle('is-printing', status.active)
    if (status.active) {
      clearToast()
    } else {
      lastPrintPct = -1
      lastPrintLabel = ''
      return true
    }
  } else if (!status.active) {
    return false
  }
  const pct = Math.round(status.progress * 100)
  if (status.label !== lastPrintLabel) {
    lastPrintLabel = status.label
    printPhaseEl.textContent = status.label
  }
  if (pct !== lastPrintPct) {
    lastPrintPct = pct
    printPctEl.textContent = `${pct}%`
    printFillEl.style.width = `${pct}%`
  }
  return activeChanged
}

function handleSnapPhase(phase: SnapPhase, progress: number): void {
  if (phase === 'viewfinder') {
    viewfinderEl.hidden = false
    viewfinderEl.dataset.mode = 'ac'
    document.body.classList.add('snap-hidden')
    clearToast()
    shutterFlashEl.style.opacity = '0'
    vfTagEl.textContent = 'AC · 四季温控'
    vfStatusEl.textContent = 'LOCKED · 墙面空调已对焦 · 准备快门…'
  } else if (phase === 'selfie-viewfinder') {
    viewfinderEl.hidden = false
    viewfinderEl.dataset.mode = 'selfie'
    document.body.classList.add('snap-hidden')
    clearToast()
    shutterFlashEl.style.opacity = '0'
    vfTagEl.textContent = 'SELFIE · 01'
    vfStatusEl.textContent = 'LOCKED · 希尔薇娅自拍对焦 · 咔嚓入画…'
  } else if (phase === 'flash' || phase === 'selfie-flash') {
    viewfinderEl.hidden = true
    document.body.classList.add('snap-hidden')
    shutterFlashEl.style.opacity = String(Math.max(0, 1 - progress) * 0.94)
  } else if (phase === 'selfie-eject' || phase === 'selfie-seam' || phase === 'selfie-dive') {
    viewfinderEl.hidden = true
    document.body.classList.add('snap-hidden')
    shutterFlashEl.style.opacity = '0'
  } else {
    viewfinderEl.hidden = true
    document.body.classList.remove('snap-hidden')
    shutterFlashEl.style.opacity = '0'
  }
}

function renderPerfPanel(perf: GpuPerfSnapshot, info: WhiteTideRuntimeInfo): void {
  perfFpsEl.textContent = `${perf.fps} FPS · ${perf.frameMs.toFixed(1)} ms`
  const gpuTag = perf.isSoftware ? ' (软件)' : perf.isIntegrated ? ' (核显)' : ' (硬件加速)'
  perfGpuEl.textContent = `${perf.rendererShort}${gpuTag}`
  const scalePct = Math.round(perf.resolutionScale * 100)
  const scaleTag = perf.adaptiveScaleEnabled && scalePct < 100 ? ` · 缩放 ${scalePct}%` : ''
  perfPipelineEl.textContent = `AO ${perf.aoTaps === 0 ? '关' : `${perf.aoTaps}-tap`} · ${perf.msaaSamples}x MSAA · ${perf.physicalSize[0]}×${perf.physicalSize[1]} (${perf.dpr.toFixed(2)}x${scaleTag})`
  perfLoadEl.textContent = `Draw ${perf.drawCalls} · Tris ${Math.round(perf.triangles / 1000)}k · Shd ${perf.shadowPasses}/${perf.actorShadowPasses}`
  perfAvatarEl.textContent =
    info.avatarMode === 'ep6-full'
      ? `EP6 等身 1.72 m (${info.ep6Tier === 'high' ? '135k' : '69k'} · ${info.ep6ExpressionLabel})`
      : `Q 版桌面 18.1 cm (${info.boneCount}骨 · ${info.activeAnim})`
  if (perf.igpuHint) {
    if (perfHintEl.textContent !== perf.igpuHint) perfHintEl.textContent = perf.igpuHint
    perfHintEl.hidden = false
  } else {
    perfHintEl.hidden = true
  }
}

function setPerfVisible(next: boolean): void {
  perfVisible = next
  const is3d = store.read.getState().activeDimension === 'reality_3d'
  gpuPerfPanel.hidden = !(perfVisible && is3d)
  perfBtn.setAttribute('aria-pressed', String(perfVisible))
  if (perfVisible && is3d && world3dRef) {
    const info = world3dRef.getRuntimeInfo()
    renderPerfPanel(info.gpu, info)
  }
}

function update2DSubHud(info: SeasonRuntimeInfo): void {
  sectionBadge.textContent = info.sectionTitle
  const dashReady = info.player.airDash > 0
  dashPill.textContent = dashReady ? '冲刺 就绪' : '冲刺 消耗'
  dashPill.dataset.state = dashReady ? 'ready' : 'spent'
  if (info.aerialCombo >= 1) {
    comboBadge.textContent = `空中连携 ×${info.aerialCombo}`
    comboBadge.dataset.hot = info.aerialCombo >= 3 ? 'true' : 'false'
  } else if (info.bestAerialCombo > 0) {
    comboBadge.textContent = `最高连携 ×${info.bestAerialCombo}`
    comboBadge.dataset.hot = 'false'
  } else {
    comboBadge.textContent = '单跳 · 精准切季'
    comboBadge.dataset.hot = 'false'
  }
  quickUnlockBtn.hidden = info.acUnlocked
  feelBtn.textContent = `Tab ${info.styleName}`
}

async function enterWorld2D(snapshot?: PlayerSnapshot): Promise<boolean> {
  if (store.read.getState().activeDimension === 'world_2d') return true
  clearToast()
  quickSwitchBtn.disabled = true
  try {
    const ok = await store.switchTo(
      'world_2d',
      'photo-enter',
      (request, loadSignal) => stage.activate(request.to, loadSignal),
      snapshot,
    )
    if (ok) refreshFrame()
    return ok
  } catch (error) {
    console.error(error)
    showToast('切入 2D 四季回廊失败，请重试。')
    return false
  } finally {
    syncHud(store.read.getState())
  }
}

async function returnWorld3D(usePrintFx: boolean, snapshot?: PlayerSnapshot): Promise<boolean> {
  if (store.read.getState().activeDimension === 'reality_3d') return true
  clearToast()
  quickSwitchBtn.disabled = true
  try {
    const ok = usePrintFx
      ? await triggerMiniPrinterReturn(
          store,
          (request, loadSignal) => stage.activate(request.to, loadSignal),
          snapshot,
        )
      : await store.switchTo(
          'reality_3d',
          'debug-switch',
          (request, loadSignal) => stage.activate(request.to, loadSignal),
          snapshot,
        )
    if (ok) refreshFrame()
    return ok
  } catch (error) {
    console.error(error)
    showToast('返回 3D 白潮客厅失败，请检查 WebGL 2 或重试。')
    return false
  } finally {
    syncHud(store.read.getState())
  }
}

// Instantiate the real hand-painted 2D controller early so its canvas feeds the 3D Giant Photo Table live!
const seasonController = createSeasonStageController(world2dCanvas, {
  store,
  sfx,
  onRequestReturn3D: (snapshot) => {
    void returnWorld3D(true, snapshot)
  },
  onPromptChange: (prompt) => updatePromptUI(prompt),
  onHudTick: (info) => update2DSubHud(info),
})
world2dRef = seasonController

const stage = createStage<MainWorld, DimensionState<MainWorld>>(
  {
    reality_3d: async (canvas) => {
      const mod = await import('./world3d/whitetide-stage.ts')
      const adapter = mod.mountWhiteTideStage(canvas, {
        store,
        sfx,
        source2DCanvas: world2dCanvas,
        onRefresh2DPhoto: (dt, showAnchor) => seasonController.renderLivePhoto(dt, showAnchor),
        onRequestEnter2D: (snapshot) => {
          void enterWorld2D(snapshot)
        },
        onPromptChange: (prompt) => updatePromptUI(prompt),
        onSnapPhase: (phase, progress) => handleSnapPhase(phase, progress),
        onPrintStatusChange: (status) => {
          if (updatePrintBanner(status)) {
            syncHud(store.read.getState())
          }
        },
        onPerfUpdate: (perf, info) => {
          if (perfVisible && store.read.getState().activeDimension === 'reality_3d') {
            renderPerfPanel(perf, info)
          }
          sync3DDock(info)
        },
      })
      world3dRef = adapter
      return adapter
    },
    world_2d: () => seasonController,
  },
  (key) => {
    if (key === 'world_2d') {
      if (!world2dCanvas.isConnected) host.append(world2dCanvas)
      return world2dCanvas
    }
    const canvas = document.createElement('canvas')
    canvas.tabIndex = 0
    canvas.setAttribute('aria-label', '3D 白潮午夜客厅 · 巨型相片桌与等身希尔薇娅')
    host.append(canvas)
    return canvas
  },
  store.read.getState,
)

let lastDockKey = ''

function sync3DDock(info: WhiteTideRuntimeInfo): void {
  const isEp6 = info.avatarMode === 'ep6-full'
  const busy = info.ep6Loading || info.printFxActive || info.snapActive || info.selfieActive
  const key = `${isEp6}|${busy}|${info.ep6Waving}|${info.ep6ExpressionLabel}|${info.ep6Tier}|${info.ep6Loading}|${info.gpu.quality}|${info.paletteName}`
  if (key === lastDockKey) return
  lastDockKey = key

  avatarToggleBtn.textContent = isEp6 ? 'T 回Q版桌' : 'T 切EP6等身'
  avatarToggleBtn.setAttribute('aria-pressed', String(isEp6))
  avatarToggleBtn.disabled = busy

  ep6WaveBtn.hidden = !isEp6
  ep6ExprBtn.hidden = !isEp6
  ep6TierBtn.hidden = !isEp6
  if (isEp6) {
    ep6WaveBtn.setAttribute('aria-pressed', String(info.ep6Waving))
    ep6WaveBtn.textContent = info.ep6Waving ? 'E 收手' : 'E 挥手'
    ep6ExprBtn.textContent = `B ${info.ep6ExpressionLabel}`
    ep6TierBtn.textContent = info.ep6Tier === 'high' ? 'G 135k' : 'G 69k'
    ep6TierBtn.disabled = info.ep6Loading
  }

  const qShort = info.gpu.quality === 0 ? '流畅' : info.gpu.quality === 1 ? '平衡8AO' : '极清16AO'
  qualityBtn.textContent = `L ${qShort}`
  paletteBtn.textContent = `C ${info.paletteName}`
}

function syncHud(state: DimensionState<MainWorld>): void {
  const snap: IntegrationSnapshot = readIntegrationSnapshot(state)
  const is3d = snap.activeDimension === 'reality_3d'
  const info3d = world3dRef?.getRuntimeInfo() ?? null
  const printing = is3d && (info3d?.printFxActive ?? false)
  const busy3d = is3d && (world3dRef?.isTransitionBusy() ?? false)
  const isEp6 = is3d && (info3d?.avatarMode === 'ep6-full' || snap.avatarMode === 'ep6-full')

  dimBadge.textContent = printing
    ? '蓝光云图打印中'
    : is3d
      ? isEp6
        ? 'EP6 等身客厅'
        : '3D 白潮相片桌'
      : '2D 四季回廊'
  goalText.textContent = snap.objectiveText
  leafBadge.textContent = `金叶 ${snap.leaves}/6`
  printBadge.textContent = `打印 ×${snap.printCount}`

  avatarToggleBtn.hidden = !is3d
  quickSwitchBtn.disabled = state.pending !== null || busy3d
  quickSwitchBtn.textContent = is3d
    ? '进入 2D 回廊'
    : `打印回 3D (${snap.nextPrintDuration.toFixed(1)}s)`

  hud2dStrip.hidden = is3d
  dock3d.hidden = !is3d
  dock2d.hidden = is3d
  gpuPerfPanel.hidden = !(perfVisible && is3d)

  if (info3d) {
    sync3DDock(info3d)
    if (perfVisible && is3d) renderPerfPanel(info3d.gpu, info3d)
  }

  keyHintsEl.textContent = is3d
    ? isEp6
      ? 'WASD 漫游全屋 · Shift 小跑(2.85 m/s) · E 挥手 · B 7组表情 · G 切69k/135k · T 回Q版桌 · L 画质 · P GPU'
      : 'WASD 移动 · Shift 跑步 · Space 轻跳 · E 交互(拾遥控器/拍空调/自拍入画) · T 切EP6等身 · L 画质 · P GPU · C 光线'
    : 'A/D 移动 · Space 单跳(无二段跳) · Shift 冲刺 · J 挥斩 · 1–4/R 切季 · 终点按 E 蓝光打印回 3D'

  for (const btn of seasonButtons) {
    const s = btn.dataset.season as SeasonId | undefined
    btn.disabled = !snap.acUnlocked || is3d
    btn.setAttribute('aria-pressed', String(s === snap.season))
  }
}

store.read.subscribe(syncHud, signal)
store.on(
  'isekai:toast',
  ({ text }) => {
    showToast(text)
  },
  signal,
)

for (const btn of seasonButtons) {
  btn.addEventListener(
    'click',
    () => {
      const s = btn.dataset.season as SeasonId | undefined
      if (s && world2dRef && store.read.getState().activeDimension === 'world_2d') {
        world2dRef.setSeason(s)
      }
      btn.blur()
    },
    { signal },
  )
}

avatarToggleBtn.addEventListener(
  'click',
  () => {
    avatarToggleBtn.blur()
    void world3dRef?.toggleAvatarMode().then(() => syncHud(store.read.getState()))
  },
  { signal },
)

ep6WaveBtn.addEventListener(
  'click',
  () => {
    ep6WaveBtn.blur()
    world3dRef?.toggleEp6Wave()
    if (world3dRef) sync3DDock(world3dRef.getRuntimeInfo())
  },
  { signal },
)

ep6ExprBtn.addEventListener(
  'click',
  () => {
    ep6ExprBtn.blur()
    const lbl = world3dRef?.cycleEp6Expression()
    if (lbl) showToast(`EP6 表情：${lbl}`)
    if (world3dRef) sync3DDock(world3dRef.getRuntimeInfo())
  },
  { signal },
)

ep6TierBtn.addEventListener(
  'click',
  () => {
    ep6TierBtn.blur()
    void world3dRef?.switchEp6Tier().then(() => syncHud(store.read.getState()))
  },
  { signal },
)

qualityBtn.addEventListener(
  'click',
  () => {
    qualityBtn.blur()
    if (!world3dRef) return
    const q = world3dRef.cycleQuality()
    const info = world3dRef.getRuntimeInfo()
    sync3DDock(info)
    if (perfVisible) renderPerfPanel(info.gpu, info)
    showToast(`GPU 画质档：${info.gpu.qualityLabel} (Q${q})`)
  },
  { signal },
)

perfBtn.addEventListener(
  'click',
  () => {
    perfBtn.blur()
    setPerfVisible(!perfVisible)
  },
  { signal },
)

paletteBtn.addEventListener(
  'click',
  () => {
    paletteBtn.blur()
    if (!world3dRef) return
    world3dRef.cyclePalette()
    const info = world3dRef.getRuntimeInfo()
    sync3DDock(info)
    showToast(`白潮房间光线：${info.paletteName}`)
  },
  { signal },
)

feelBtn.addEventListener(
  'click',
  () => {
    feelBtn.blur()
    world2dRef?.toggleFeel()
  },
  { signal },
)

retryBtn.addEventListener(
  'click',
  () => {
    retryBtn.blur()
    world2dRef?.retryCheckpoint()
  },
  { signal },
)

quickUnlockBtn.addEventListener(
  'click',
  () => {
    quickUnlockBtn.blur()
    world2dRef?.quickUnlockSeasons()
    syncHud(store.read.getState())
  },
  { signal },
)

quickSwitchBtn.addEventListener(
  'click',
  () => {
    quickSwitchBtn.blur()
    if (store.read.getState().activeDimension === 'reality_3d') {
      void enterWorld2D()
    } else {
      void returnWorld3D(true)
    }
  },
  { signal },
)

promptPill.addEventListener(
  'click',
  () => {
    promptPill.blur()
    const dim = store.read.getState().activeDimension
    if (dim === 'reality_3d') {
      world3dRef?.triggerInteraction()
    } else if (dim === 'world_2d' && world2dRef?.getRuntimeInfo().nearTerminal) {
      void returnWorld3D(true)
    }
  },
  { signal },
)

async function resetSession(): Promise<void> {
  store.dispatch({ type: 'RESET' })
  world3dRef?.resetLocal()
  world2dRef?.resetLocal()
  updatePromptUI(null)
  updatePrintBanner({ active: false, progress: 1, label: '' })
  handleSnapPhase('idle', 0)
  await stage.activate('reality_3d')
  world3dRef?.mark2DDirty()
  syncHud(store.read.getState())
  showToast('已重置本局跨维进度')
  refreshFrame()
}

resetBtn.addEventListener(
  'click',
  () => {
    resetBtn.blur()
    void resetSession()
  },
  { signal },
)

// Global hotkeys: P (GPU perf panel), F9 (debug dimension switch); Space is NEVER bound to switching!
window.addEventListener(
  'keydown',
  (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (e.code === 'KeyP') {
      e.preventDefault()
      setPerfVisible(!perfVisible)
      return
    }
    if (e.code === 'F9') {
      e.preventDefault()
      const state = store.read.getState()
      const busy3d =
        state.activeDimension === 'reality_3d' && (world3dRef?.isTransitionBusy() ?? false)
      if (state.pending !== null || busy3d) return
      if (state.activeDimension === 'reality_3d') {
        void enterWorld2D()
      } else {
        void returnWorld3D(true)
      }
    }
  },
  { signal },
)

// Single unified RAF loop owned by host (pauses 3D GPU rendering completely while in 2D!)
const pointer = { x: 0, y: 0 }
let frameId = 0
let lastTime = 0

function tick(now: number): void {
  const dt = lastTime ? Math.max(0, Math.min((now - lastTime) / 1000, 0.05)) : 0
  lastTime = now
  stage.update({ dt, pointer })
  if (!document.hidden) frameId = requestAnimationFrame(tick)
}

function refreshFrame(): void {
  cancelAnimationFrame(frameId)
  lastTime = 0
  if (!document.hidden) tick(performance.now())
}

function fit(): void {
  if (!host.clientWidth || !host.clientHeight) return
  stage.resize({
    width: host.clientWidth,
    height: host.clientHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
  })
  refreshFrame()
}

const resizeObserver = new ResizeObserver(fit)
resizeObserver.observe(host)
document.addEventListener('visibilitychange', refreshFrame, { signal })
host.addEventListener(
  'pointermove',
  (e) => {
    pointer.x = (2 * e.clientX) / Math.max(1, host.clientWidth) - 1
    pointer.y = (2 * e.clientY) / Math.max(1, host.clientHeight) - 1
  },
  { signal },
)

interface IsekaiAppDebugApi {
  readonly getState: () => {
    readonly state: DimensionState<MainWorld>
    readonly progress: IntegrationSnapshot
    readonly perfVisible: boolean
    readonly world3d: WhiteTideRuntimeInfo | null
    readonly world2d: SeasonRuntimeInfo | null
  }
  readonly waitUntilReady: () => Promise<void>
  readonly setAvatarMode: (mode: AvatarMode) => Promise<boolean>
  readonly toggleEp6Wave: () => boolean
  readonly cycleEp6Expression: () => string | null
  readonly switchEp6Tier: (tier?: SylviaFullTier) => Promise<SylviaFullTier | null>
  readonly setQuality: (q: GpuQualityTier) => GpuQualityTier | null
  readonly setAdaptiveScale: (enabled: boolean) => boolean | null
  readonly setPerfVisible: (visible: boolean) => void
  readonly interact3D: (target?: Exclude<InteractTarget, null>) => boolean
  readonly previewQAnim: (anim: AnimName | null) => boolean
  readonly switchSeason: (season: SeasonId) => boolean
  readonly teleport2DToTerminal: () => boolean
  readonly switchDimension: (to: MainWorld, usePrintFx?: boolean) => Promise<boolean>
  readonly reset: () => Promise<void>
}

declare global {
  interface Window {
    __isekaiApp?: IsekaiAppDebugApi
  }
}

let bootPromise: Promise<void> = Promise.resolve()

window.__isekaiApp = {
  getState: () => {
    const state = store.read.getState()
    return {
      state,
      progress: readIntegrationSnapshot(state),
      perfVisible,
      world3d: world3dRef?.getRuntimeInfo() ?? null,
      world2d: world2dRef?.getRuntimeInfo() ?? null,
    }
  },
  waitUntilReady: async () => {
    await bootPromise
    if (world3dRef) await world3dRef.ready
    await seasonController.ready
  },
  setAvatarMode: async (mode) => {
    const ok = (await world3dRef?.setAvatarMode(mode)) ?? false
    syncHud(store.read.getState())
    return ok
  },
  toggleEp6Wave: () => {
    const waving = world3dRef?.toggleEp6Wave() ?? false
    if (world3dRef) sync3DDock(world3dRef.getRuntimeInfo())
    return waving
  },
  cycleEp6Expression: () => {
    const lbl = world3dRef?.cycleEp6Expression() ?? null
    if (world3dRef) sync3DDock(world3dRef.getRuntimeInfo())
    return lbl
  },
  switchEp6Tier: async (tier) => {
    const res = (await world3dRef?.switchEp6Tier(tier)) ?? null
    syncHud(store.read.getState())
    return res
  },
  setQuality: (q) => {
    if (!world3dRef) return null
    const next = world3dRef.setQuality(q)
    syncHud(store.read.getState())
    return next
  },
  setAdaptiveScale: (enabled) => {
    if (!world3dRef) return null
    return world3dRef.setAdaptiveScale(enabled)
  },
  setPerfVisible: (v) => setPerfVisible(v),
  interact3D: (target) => world3dRef?.triggerInteraction(target) ?? false,
  previewQAnim: (anim) => world3dRef?.previewQAnim(anim) ?? false,
  switchSeason: (season) => world2dRef?.setSeason(season) ?? false,
  teleport2DToTerminal: () => {
    if (!world2dRef || store.read.getState().activeDimension !== 'world_2d') return false
    world2dRef.teleportToTerminal()
    return true
  },
  switchDimension: async (to, usePrintFx = true) =>
    to === 'world_2d' ? enterWorld2D() : returnWorld3D(usePrintFx),
  reset: () => resetSession(),
}

bootPromise = (async () => {
  try {
    await stage.activate('reality_3d')
    const active3d = world3dRef as WhiteTideStageAdapter | null
    await Promise.all([active3d?.ready, seasonController.ready])
    fit()
    active3d?.mark2DDirty()
    syncHud(store.read.getState())
    loadingEl.remove()
  } catch (error) {
    console.error(error)
    loadingEl.textContent = '白潮客厅主工程初始化失败，请确认浏览器已开启 WebGL 2 硬件加速。'
  }
})()

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    lifetime.abort()
    resizeObserver.disconnect()
    cancelAnimationFrame(frameId)
    window.clearTimeout(toastTimer)
    stage.dispose()
    if (stage.current !== 'world_2d') {
      seasonController.dispose()
      world2dCanvas.remove()
    }
    sfx.dispose()
  })
}
