import './opening.css'
import './title.css'
import { createAdaptiveScaleGovernor } from '../../world3d/gpu-ao.ts'
import { filmWidths, paperViewport, roomPixelRatio } from '../../shared/demo-resolution.ts'
import '../../shared/audio/narrator.css'
import { Narrator } from '../../shared/audio/narrator.ts'
import { EGG_CODEX_ENTRIES, getEggCodexStats, loadUnlockedEggIds } from '../../shared/audio/egg-codex.ts'
import { createStoryMusic, openingCue } from '../../shared/audio/story-music.ts'
import { createCodexAudioPlayer } from './codex-audio.ts'
import { openingNarration } from './narration.ts'
import { cancelsAutoDemo, courseObjective } from './course-guide.ts'
import { createNextChapter } from './next-chapter.ts'
import * as T from 'three'
import { common as roomSunCommon } from '../../../experiments/modern-room/roomSun.ts'
import { SoundKit } from '../../shared/audio/sound-kit.ts'
import { createEp6RoamingActor } from '../../world3d/ep6-actor.ts'
import {
  COURSE_ROOM_ORIGIN_X,
  MOVEMENT_PROFILES,
  SEASON_ORDER,
  type SeasonId,
  type SeasonInput,
  type SimEvent,
} from '../../world2d/season-course.ts'
import { arrival, flash } from '../passage-ep6/passage/paper.ts'
import { resolveOpeningAsset } from './assets.ts'
import {
  APPROACH_DURATION,
  BEDROOM_RUG_SPAWN,
  PASSAGE_ARRIVAL_TIME,
  PASSAGE_STAGE_ANCHOR,
  SELFIE_CAMERA_WORLD,
  SELFIE_TRIGGER_SPOT,
  WAKEUP_DURATION,
  advanceApproach,
  advanceCutscene,
  advancePrintReturn,
  advanceWakeup,
  beginPrintReturn,
  beginSeamTravel,
  beginSelfieApproach,
  canInteractWithSelfie,
  createInitialOpeningState,
  distanceToSelfieSpot,
  enterLevel1,
  getObjectiveState,
  getWakeupBeat,
  getWakeupBlackoutAlpha,
  getWakeupCaption,
  isOpeningPhase,
  isWakeupStanding,
  jumpToPhase,
  skipCutsceneToSeam,
  skipWakeup,
  startFromTitle,
  type OpeningMachineState,
  type OpeningPhase,
  type WakeupBeat,
} from './state-machine.ts'
import { createWakeupPoseController, type SleepClearanceEntry } from './wakeup-pose.ts'
import { createFirstPrint, RIFT_TIME } from './first-print.ts'
import { createRoamController } from './roam-controller.ts'
import { createGuideVfx } from './guide-vfx.ts'
import { createCutsceneBridge } from './cutscene-bridge.ts'

const PALETTE_NAMES = ['青瓷', '琥珀', '月蓝', '蔷薇'] as const
const QUALITY_NAMES = ['流畅', '平衡', '极清'] as const
const SEASON_COLORS = ['#ffc4cc', '#80dfed', '#ffc460', '#bcdeff'] as const

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing required element #${id}`)
  return el as T
}

interface OpeningDebugHandle {
  waitUntilReady: () => Promise<void>
  getState: () => {
    ready: boolean
    phase: OpeningPhase
    phaseTime: number
    wakeupTime: number
    wakeupBeat: WakeupBeat
    blackoutAlpha: number
    cutsceneTime: number
    printTime: number
    paletteIndex: number
    quality: 0 | 1 | 2
    muted: boolean
    music: ReturnType<ReturnType<typeof createStoryMusic>['status']>
    outlineEnabled: boolean
    player: { x: number; y: number; z: number; yaw: number }
    distanceToSelfie: number
    canTriggerSelfie: boolean
    camera: { x: number; y: number; z: number; fov: number }
    level1: ReturnType<Awaited<ReturnType<typeof createCutsceneBridge>>['getLevel1Stats']>
  }
  startGame: () => void
  jumpToPhase: (phase: string, subTime?: number) => void
  movePlayerTo: (x: number, z: number, yaw?: number) => boolean
  triggerSelfie: () => boolean
  enterLevel1Room: (index: number) => boolean
  getLevel1Rooms: () => ReturnType<Awaited<ReturnType<typeof createCutsceneBridge>>['getLevel1Rooms']>
  completeLevel1: () => void
  setOutline: (enabled: boolean) => boolean
  reset: () => void
  inspectSleepPose: (
    eye?: readonly [number, number, number],
    target?: readonly [number, number, number],
    fov?: number,
  ) => SleepClearanceEntry[]
}

declare global {
  interface Window {
    __openingDebug?: OpeningDebugHandle
  }
}

async function main(): Promise<void> {
  const app = byId('app')
  const glCanvas = byId<HTMLCanvasElement>('gl')
  const filmCanvas = byId<HTMLCanvasElement>('filmFX')
  const levelCanvas = byId<HTMLCanvasElement>('level')
  const filmCtx = filmCanvas.getContext('2d')!

  const loadingEl = byId('loading')
  const loadingBar = byId('loadingBar')
  const loadingText = byId('loadingText')

  const titleOverlay = byId('titleOverlay')
  const blackoutCurtain = byId('blackoutCurtain')
  const wakeupOverlay = byId('wakeupOverlay')
  const wakeupCaption = byId('wakeupCaption')
  const roamHud = byId('roamHud')
  const zoneTag = byId('zoneTag')
  const distanceTag = byId('distanceTag')
  const objectiveTitle = byId('objectiveTitle')
  const objectiveDetail = byId('objectiveDetail')
  const flavourToast = byId('flavourToast')
  const offscreenPointer = byId('offscreenPointer')
  const offscreenLabel = byId('offscreenLabel')
  const interactPrompt = byId<HTMLButtonElement>('interactPrompt')

  const cutsceneHud = byId('cutsceneHud')
  const cutsceneStageTag = byId('cutsceneStageTag')
  const skipCutsceneBtn = byId<HTMLButtonElement>('skipCutsceneBtn')
  const seamPrompt = byId('seamPrompt')

  const levelHud = byId('levelHud')
  const levelSection = byId('levelSection')
  const levelSeasonTitle = byId('levelSeasonTitle')
  const levelObjective = byId('levelObjective')
  const levelLeaves = byId('levelLeaves')
  const levelChimes = byId('levelChimes')
  const levelProgressBar = byId('levelProgressBar')
  const levelGuide = byId('levelGuide')
  const levelToast = byId('levelToast')
  const terminalPrompt = byId<HTMLButtonElement>('terminalPrompt')
  const autoDemoBtn = byId<HTMLButtonElement>('autoDemoBtn')

  const printBanner = byId('printBanner')
  const completeOverlay = byId('completeOverlay')

  const helpModal = byId<HTMLDialogElement>('helpModal')
  const chapterModal = byId<HTMLDialogElement>('chapterModal')
  const codexModal = byId<HTMLDialogElement>('codexModal')
  const credits = byId<HTMLDialogElement>('musicCredits')
  const codexBtnLabel = byId('codexBtnLabel')
  const codexCount = byId('codexCount')
  const codexBar = byId('codexBar')
  const codexTabs = byId('codexTabs')
  const codexRevealBtn = byId<HTMLButtonElement>('codexRevealBtn')
  const codexStatus = byId('codexStatus')
  const codexList = byId('codexList')
  const isDialogOpen = () => helpModal.open || chapterModal.open || codexModal.open || credits.open
  const music = createStoryMusic(resolveOpeningAsset, () => credits.showModal())
  const musicVolume = byId<HTMLInputElement>('musicVolume')
  const volumeLabel = byId('musicVolumeLabel')
  musicVolume.addEventListener('input', () => {
    music.setVolume(musicVolume.valueAsNumber / 100)
    volumeLabel.textContent = musicVolume.value + '%'
  })
  byId('musicCreditsBtn').addEventListener('click', music.credits)
  credits.addEventListener('click', e => { if (e.target === credits) credits.close() })
  credits.addEventListener('close', () => {
    if (!helpModal.open) document.querySelector<HTMLIFrameElement>('#ending')?.contentWindow?.focus()
  })
  music.setHidden(document.hidden)
  window.addEventListener('pointerdown', music.unlock, true)
  window.addEventListener('keydown', music.unlock, true)
  const settingsTab = byId<HTMLButtonElement>('settingsTab')
  const controlsTab = byId<HTMLButtonElement>('controlsTab')
  const statsBtn = byId<HTMLButtonElement>('statsBtn')

  const paletteBtn = byId<HTMLButtonElement>('paletteBtn')
  const qualityBtn = byId<HTMLButtonElement>('qualityBtn')
  const audioBtn = byId<HTMLButtonElement>('audioBtn')
  const qualityOptions = helpModal.querySelectorAll<HTMLInputElement>('input[name=quality]')
  const titleAudioBtn = byId<HTMLButtonElement>('titleAudioBtn')

  const seasonButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-season]'))
  seasonButtons.forEach((btn, idx) => {
    btn.style.setProperty('--season-color', SEASON_COLORS[idx]!)
  })

  function setProgress(pct: number, label?: string): void {
    loadingBar.style.width = `${Math.round(pct)}%`
    if (label) loadingText.textContent = label
  }

  let readyResolve!: () => void
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve
  })
  let isReady = false

  // Expose `window.__openingDebug` synchronously before async asset loading so
  // automated runners calling `window.__openingDebug.waitUntilReady()` immediately
  // after DOMContentLoaded never race module initialization.
  let liveDebug: OpeningDebugHandle | null = null
  window.__openingDebug = {
    waitUntilReady: () => readyPromise,
    getState: () => {
      if (!liveDebug) throw new Error('opening-chapter1 not ready yet; await waitUntilReady() first')
      return liveDebug.getState()
    },
    startGame: () => liveDebug?.startGame(),
    jumpToPhase: (phase, subTime) => liveDebug?.jumpToPhase(phase, subTime),
    movePlayerTo: (x, z, yaw) => liveDebug?.movePlayerTo(x, z, yaw) ?? false,
    triggerSelfie: () => liveDebug?.triggerSelfie() ?? false,
    enterLevel1Room: (index: number) => liveDebug?.enterLevel1Room(index) ?? false,
    getLevel1Rooms: () => liveDebug?.getLevel1Rooms() ?? [],
    completeLevel1: () => liveDebug?.completeLevel1(),
    setOutline: (enabled: boolean) => liveDebug?.setOutline(enabled) ?? false,
    reset: () => liveDebug?.reset(),
    inspectSleepPose: (eye, target, fov) => liveDebug?.inspectSleepPose(eye, target, fov) ?? [],
  }

  setProgress(12, '正在布置午夜卧室与白潮客厅…')

  // 1. Initialize shared Passage-EP6 stage (room + living room + workMat + Polaroid + Level 1 + Q-printer)
  const bridge = await createCutsceneBridge(glCanvas, filmCanvas, levelCanvas, (p) => {
    const scaled = 12 + p * 0.58
    setProgress(
      scaled,
      p < 40 ? '正在布置午夜卧室与白潮客厅…' : p < 80 ? '正在加载造物相机与四季回廊…' : '正在准备等身希尔薇娅…',
    )
  })
  const { stage, audio } = bridge
  const { studio, renderer } = stage
  const firstPrint = await createFirstPrint(bridge)
  let riftTime = -1
  let requested = false
  let preview = false
  function releaseTerminal() {
    nextChapter.clear()
    riftTime = -1
    requested = false
    preview = false
    delete app.dataset.rift
    firstPrint.reset()
  }

  // 2. Load EP6 full-size Sylvia (`sylvia-full-high.glb`) sharing WhiteTide room lighting for Title / Wake-up / Roam
  setProgress(76, '正在唤醒等身希尔薇娅…')
  const ep6Actor = await createEp6RoamingActor(
    'high',
    './',
    { paint: studio.light.paint, common: roomSunCommon },
    resolveOpeningAsset,
  )
  studio.registerAoUniform(ep6Actor.avatar.uniforms.uAoEnabled)
  studio.scene.add(ep6Actor.root)

  const wakeupPose = createWakeupPoseController(ep6Actor)
  const roamController = createRoamController(ep6Actor)
  const guideVfx = createGuideVfx(studio.scene)
  studio.skip.push(guideVfx.root)

  const sfx = new SoundKit()

  // Dedicated perspective camera for Title / Wake-up / Roam / Approach so viewport aspect stays crisp
  const roamCam = new T.PerspectiveCamera(38, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.04, 220)
  const tmpEye = new T.Vector3()
  const tmpTarget = new T.Vector3()
  const tmpProj = new T.Vector3()

  let state: OpeningMachineState = createInitialOpeningState()
  const voiceClips = import.meta.glob<string>('./voice/*.mp3', {
    eager: true, query: '?inline', import: 'default',
  })
  const voice = new Narrator(voiceClips, byId('narration'))
  let story = openingNarration(voice, () => state.phase)
  let codexFilter: 'all' | 'featured' | '1' | '2' | '3' = 'all'
  let codexRevealAll = false
  const DEFAULT_CODEX_STATUS = '全作收录 74 条条件互动与打破第四面墙彩蛋旁白，流程中触发自动收录，开启「显示未解锁」可直接预览与试听全部原声。'
  const codexAudio = createCodexAudioPlayer({
    ch1Clips: voiceClips,
    isMuted: () => muted,
    onPlayingChange: (playingId) => {
      syncCodexPlayingState(playingId)
    },
    onError: (_id, msg) => {
      codexStatus.textContent = msg
    },
  })
  function refreshCodexButtonLabel(): void {
    const stats = getEggCodexStats(loadUnlockedEggIds())
    codexBtnLabel.textContent = stats.unlocked > 0 ? `彩蛋图鉴 (${stats.unlocked}/${stats.total})` : '彩蛋图鉴'
  }
  function syncCodexPlayingState(playingId: string | null): void {
    for (const card of codexList.querySelectorAll<HTMLElement>('.egg-item')) {
      const isPlaying = card.dataset.eggId === playingId
      card.classList.toggle('playing', isPlaying)
      const btn = card.querySelector<HTMLButtonElement>('.egg-play')
      if (btn) btn.textContent = isPlaying ? '■ 停止播放' : '▶ 试听原声'
    }
    if (!playingId) {
      if (codexStatus.textContent?.startsWith('正在试听：') || codexStatus.textContent?.startsWith('当前处于静音状态')) {
        codexStatus.textContent = DEFAULT_CODEX_STATUS
      }
      return
    }
    const entry = EGG_CODEX_ENTRIES.find((item) => item.id === playingId)
    if (entry) {
      codexStatus.textContent = muted
        ? `当前处于静音状态（按 M 开启声音） · 正在播放：${entry.title}`
        : `正在试听：${entry.title}（${entry.section}）`
    }
  }
  function renderCodex(): void {
    const unlocked = loadUnlockedEggIds()
    const stats = getEggCodexStats(unlocked)
    codexCount.textContent = `已发现 ${stats.unlocked} / ${stats.total}`
    codexBar.style.width = `${stats.total ? Math.round((stats.unlocked / stats.total) * 100) : 0}%`
    for (const tab of codexTabs.querySelectorAll<HTMLButtonElement>('button[data-filter]')) {
      const key = tab.dataset.filter
      tab.setAttribute('aria-selected', String(key === codexFilter))
      if (key === 'all') tab.textContent = `全部 (${stats.total})`
      else if (key === 'featured') tab.textContent = `✦ 精选 (${stats.featuredTotal})`
      else if (key === '1') tab.textContent = `第一关 (${stats.byChapter[1].unlocked}/${stats.byChapter[1].total})`
      else if (key === '2') tab.textContent = `第二关 (${stats.byChapter[2].unlocked}/${stats.byChapter[2].total})`
      else if (key === '3') tab.textContent = `第三关 (${stats.byChapter[3].unlocked}/${stats.byChapter[3].total})`
    }
    codexRevealBtn.setAttribute('aria-pressed', String(codexRevealAll))
    codexRevealBtn.textContent = codexRevealAll ? '显示未解锁：开' : '显示未解锁：关'

    const filtered = EGG_CODEX_ENTRIES.filter((entry) => {
      if (codexFilter === 'featured') return Boolean(entry.featured)
      if (codexFilter === '1' || codexFilter === '2' || codexFilter === '3') {
        return String(entry.chapter) === codexFilter
      }
      return true
    })

    const frag = document.createDocumentFragment()
    for (const entry of filtered) {
      const isUnlocked = unlocked.has(entry.id)
      const visible = isUnlocked || codexRevealAll
      const isPlaying = codexAudio.playingId === entry.id

      const card = document.createElement('article')
      card.className = 'egg-item'
      card.dataset.eggId = entry.id
      if (isUnlocked) card.classList.add('unlocked')
      if (isPlaying) card.classList.add('playing')

      const top = document.createElement('div')
      top.className = 'egg-top'
      const sec = document.createElement('span')
      sec.className = 'egg-section'
      sec.textContent = entry.section
      top.append(sec)
      if (entry.featured) {
        const star = document.createElement('span')
        star.className = 'egg-star'
        star.textContent = '✦ 精选'
        top.append(star)
      }
      const badge = document.createElement('span')
      badge.className = 'egg-state'
      badge.textContent = isUnlocked ? '已发现' : '未发现'
      top.append(badge)

      const title = document.createElement('h4')
      title.className = 'egg-title'
      title.textContent = entry.title

      const trigger = document.createElement('p')
      trigger.className = 'egg-trigger'
      trigger.textContent = `触发条件：${entry.trigger}`

      const quote = document.createElement('blockquote')
      quote.className = visible ? 'egg-quote' : 'egg-quote locked'
      quote.textContent = visible
        ? `「${entry.text}」`
        : '尚未在流程中触发 · 开启上方「显示未解锁」可直接预览与试听'

      const foot = document.createElement('div')
      foot.className = 'egg-foot'
      const code = document.createElement('span')
      code.className = 'egg-id'
      code.textContent = entry.id
      foot.append(code)

      if (visible) {
        const playBtn = document.createElement('button')
        playBtn.type = 'button'
        playBtn.className = 'egg-play'
        playBtn.textContent = isPlaying ? '■ 停止播放' : '▶ 试听原声'
        playBtn.addEventListener('click', () => {
          void codexAudio.toggle(entry.chapter, entry.id)
        })
        foot.append(playBtn)
      }

      card.append(top, title, trigger, quote, foot)
      frag.append(card)
    }
    codexList.replaceChildren(frag)
  }
  function resetStory() {
    voice.reset()
    story = openingNarration(voice, () => state.phase)
  }
  let paletteIndex = 2 // Default: 月蓝 midnight rain palette
  const roomScale = createAdaptiveScaleGovernor(true, 18)
  let quality: 0 | 1 | 2 = stage.gpu.recommendedQuality
  let muted = false
  let autoDemo = false
  let clock = 0
  let cutsceneClock = 0
  let levelToastTimer = 0
  let titleFadeTimer = 0
  let wakeupSwappedToStanding = false
  let wakeupBlackSfxPlayed = false
  let debugSleepCamOverride: {
    eye: readonly [number, number, number]
    target: readonly [number, number, number]
    fov: number
  } | null = null
  const renderStats = byId('renderStats')
  let statsStart = 0, statsFrames = 0
  let lastRaf = 0
  // Match the longest entrance animation (.dial). The two WebGL contexts
  // share a JS thread, so let the last frame settle before building the desk.
  const windTitleDuration = 3
  let titleFrameDirty = false

  const heldKeys = new Set<string>()
  const queuedKeys = new Set<string>()
  let dragging = false
  let dragLastX = 0
  let dragLastY = 0
  let autoCrossSeam = false

  function syncEp6Lighting(): void {
    const moonVal = Number(studio.light.paint.uniforms.moon?.value ?? 0)
    const isNight = moonVal > 0.5
    ep6Actor.avatar.uniforms.night.value = isNight ? 0.5 : 0.08
    ep6Actor.avatar.uniforms.power.value = isNight ? 1.01 : 1.04
    ep6Actor.avatar.uniforms.sun.value.set(isNight ? 1.04 : 1.05, isNight ? 1.0 : 1.01, isNight ? 0.97 : 0.96)
    ep6Actor.avatar.uniforms.sky.value.set(isNight ? 0.87 : 0.94, isNight ? 0.93 : 0.98, isNight ? 1.13 : 1.08)
    ep6Actor.avatar.uniforms.rim.value = isNight ? 0.29 : 0.22
  }

  function applyPalette(index: number): void {
    paletteIndex = ((index % 4) + 4) % 4
    studio.setPalette(paletteIndex)
    syncEp6Lighting()
    paletteBtn.textContent = `光线：${PALETTE_NAMES[paletteIndex]}`
  }

  function applyQuality(next: 0 | 1 | 2): void {
    quality = next
    app.dataset.quality = String(quality)
    roomScale.reset()
    studio.setQuality(next)
    ep6Actor.setQuality(next)
    const label = `画质：${QUALITY_NAMES[next]}`
    qualityBtn.textContent = label
    qualityOptions.forEach(option => { option.checked = Number(option.value) === next })
    resizeSurfaces()
  }

  function applyMuted(next: boolean): void {
    muted = next
    music.setMuted(next)
    voice.muted = next
    sfx.muted = next
    codexAudio.setMuted(next)
    if (audio.muted !== next) {
      audio.mute()
    }
    const label = next ? '声音：关' : '声音：开'
    audioBtn.textContent = label
    titleAudioBtn.setAttribute('aria-checked', String(!next))
  }

  function resizeSurfaces(): void {
    const density = window.devicePixelRatio || 1
    if (state.phase === 'level1') {
      const { width, height, dpr } = paperViewport(innerWidth, innerHeight, density, quality)
      stage.game.view.resize(width, height, dpr, 3840)
      return
    }
    const isPassageAspect =
      state.phase === 'cutscene' ||
      state.phase === 'seam' ||
      state.phase === 'travel' ||
      state.phase === 'print-return' ||
      state.phase === 'complete'

    if (state.phase === 'complete') titleFrameDirty = true
    if (isPassageAspect) {
      stage.setBudget(filmWidths[quality])
      return
    }
    const dpr = roomPixelRatio(innerWidth, innerHeight, density, quality, roomScale.scale, true)
    const w = Math.max(1, Math.round(innerWidth * dpr))
    const h = Math.max(1, Math.round(innerHeight * dpr))
    if (glCanvas.width !== w || glCanvas.height !== h) {
      renderer.setSize(w, h, false)
    }
    roamCam.aspect = w / h
    roamCam.updateProjectionMatrix()
  }

  function clearInputs(): void {
    heldKeys.clear()
    queuedKeys.clear()
    dragging = false
  }

  function showLevelToast(text: string): void {
    if (autoDemo) return
    levelToast.textContent = text
    levelToast.hidden = false
    levelToastTimer = 2.0
  }

  const nextChapter = createNextChapter(
    () => ({ muted, palette: paletteIndex, quality }),
    () => { voice.skip(); clearInputs(); statsStart = statsFrames = 0 },
    settings => {
      music.setPaused(false)
      music.setSpeaking(false)
      resetAllToTitle()
      applyMuted(settings.muted)
      applyQuality(settings.quality as 0 | 1 | 2)
      applyPalette(settings.palette)
      lastRaf = 0
      requestAnimationFrame(animate)
    },
    music,
  )

  function prepareNextChapter() {
    const stats = bridge.getLevel1Stats()
    nextChapter.prepare({
      version: 1,
      fromChapter: 'chapter1',
      completedAt: Date.now(),
      clearedRooms: preview ? 1 : stats.roomCount,
      roomCount: stats.roomCount,
      leaves: stats.leaves,
      savedLeaves: stats.leaves === 6 && voice.finished('axN05a'),
      chimes: stats.chimes,
      lastSeason: stats.season,
      carryRemote: true,
    }, preview, stage.game.view.art)
  }

  function continueGame() {
    if (state.phase !== 'complete' || nextChapter.active) return
    if (!nextChapter.prepared) prepareNextChapter()
    nextChapter.enter()
  }
  byId('continueBtn').addEventListener('click', continueGame)

  function syncPhaseUI(): void {
    const p = state.phase
    music.cue(openingCue(p))
    if (p !== 'roam' && p !== 'level1') voice.cancelAside()
    app.dataset.phase = p

    const in2D = p === 'level1'
    glCanvas.hidden = in2D
    filmCanvas.hidden = in2D || p === 'title' || p === 'wakeup' || p === 'roam' || p === 'approach'
    levelCanvas.hidden = !in2D

    const showTitle = p === 'title' || (p === 'wakeup' && titleFadeTimer > 0)
    titleOverlay.hidden = !showTitle
    titleOverlay.classList.toggle('fading', p !== 'title')

    wakeupOverlay.hidden = p !== 'wakeup'
    roamHud.hidden = p !== 'roam'
    paletteBtn.hidden = p !== 'roam'
    cutsceneHud.hidden = p !== 'cutscene' && p !== 'seam'
    skipCutsceneBtn.hidden = p !== 'cutscene'
    seamPrompt.hidden = p !== 'seam'
    levelHud.hidden = p !== 'level1'
    printBanner.hidden = p !== 'print-return'
    completeOverlay.hidden = p !== 'complete'

    if (p === 'roam') {
      updateRoamHud()
    } else if (p === 'level1') {
      updateLevel1Hud()
    }

    resizeSurfaces()
  }

  function setLabel(node: HTMLElement, text: string) {
    if (node.textContent !== text) node.textContent = text
  }

  function updateRoamHud(dt = 0): void {
    const pose = roamController.getPose()
    const obj = getObjectiveState(state.phase, pose.x, pose.z)
    setLabel(zoneTag, obj.zoneLabel)
    setLabel(distanceTag, `${obj.distanceMeters.toFixed(1)} m`)
    setLabel(objectiveTitle, obj.title)
    setLabel(objectiveDetail, obj.detail)
    interactPrompt.hidden = !obj.canTriggerSelfie

    if (obj.flavourHint) {
      setLabel(flavourToast, obj.flavourHint)
      flavourToast.hidden = false
    } else {
      flavourToast.hidden = true
    }

    // Off-screen directional indicator when glowing west workMat Polaroid is outside camera view
    tmpProj.set(SELFIE_CAMERA_WORLD.x, SELFIE_CAMERA_WORLD.y + 0.25, SELFIE_CAMERA_WORLD.z)
    tmpProj.project(roamCam)
    const behind = tmpProj.z > 1
    const offscreen = behind || Math.abs(tmpProj.x) > 0.94 || Math.abs(tmpProj.y) > 0.9
    story.roam(dt, pose.x, pose.z, !offscreen || obj.canTriggerSelfie, ep6Actor.isWaving())
    if (offscreen && !obj.canTriggerSelfie) {
      let nx = tmpProj.x
      let ny = tmpProj.y
      if (behind) {
        nx = -nx
        ny = -Math.abs(ny) - 0.35
      }
      const angle = Math.atan2(-ny, nx)
      const padX = 88
      const padY = 82
      const halfW = window.innerWidth * 0.5 - padX
      const halfH = window.innerHeight * 0.5 - padY
      const sx = Math.cos(angle)
      const sy = Math.sin(angle)
      const scale = Math.min(
        Math.abs(sx) > 1e-4 ? halfW / Math.abs(sx) : 1e6,
        Math.abs(sy) > 1e-4 ? halfH / Math.abs(sy) : 1e6,
      )
      const px = window.innerWidth * 0.5 + sx * scale
      const py = window.innerHeight * 0.5 + sy * scale
      offscreenPointer.style.left = `${px.toFixed(1)}px`
      offscreenPointer.style.top = `${py.toFixed(1)}px`
      const arrow = offscreenPointer.querySelector('.pointer-arrow') as HTMLElement | null
      if (arrow) arrow.style.transform = `rotate(${angle.toFixed(3)}rad)`
      setLabel(offscreenLabel, `造物相机 ${obj.distanceMeters.toFixed(0)}m`)
      offscreenPointer.hidden = false
    } else {
      offscreenPointer.hidden = true
    }
  }

  function updateLevel1Hud(): void {
    const stats = bridge.getLevel1Stats()
    setLabel(levelSection, stats.sectionCode)
    setLabel(levelSeasonTitle, stats.sectionName)
    setLabel(levelObjective, preview ? '观看最后一跳，落地后按 E 打印' :
      autoDemo ? '自动演示中，按 A 或 D 接手' : courseObjective(stage.game.sim, stats.roomRequirementsMet))
    setLabel(levelLeaves, `${stats.leaves} / 6`)
    setLabel(levelChimes, String(stats.chimes))
    levelProgressBar.style.width = `${(stats.progress * 100).toFixed(1)}%`
    seasonButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.season === stats.season)
    })
    autoDemoBtn.hidden = preview
    setLabel(autoDemoBtn, autoDemo ? '自动演示：开' : '自动演示：关')

    let guideHtml = stats.roomHint
    if (!autoDemo && stats.roomIndex === 0 && stats.playerX - COURSE_ROOM_ORIGIN_X < 320) {
      guideHtml = '<b>A / D</b> 移动　<b>K</b> 循环换季　<b>4</b> 冻住溪流　<b>1</b> 切春踩花苞　<b>J</b> 击铃　<b>Space</b> 跳跃　<b>Shift</b> 空冲'
    }
    if (preview) guideHtml = '四时协奏顶　·　最后一记秋铃'
    if (stats.nearTerminal) {
      guideHtml = '已抵达顶部小型 3D 打印机 — 按 <b>E</b> 启动蓝光打印返回客厅'
    }
    if (levelGuide.innerHTML !== guideHtml) {
      levelGuide.innerHTML = guideHtml
    }
    terminalPrompt.hidden = !stats.nearTerminal || riftTime < RIFT_TIME || requested
  }

  function enterRoamPhase(resetPos: boolean): void {
    debugSleepCamOverride = null
    wakeupPose.restore()
    blackoutCurtain.style.opacity = '0'
    filmCtx.clearRect(0, 0, filmCanvas.width, filmCanvas.height)
    bridge.enterIdleRoomState(clock)
    ep6Actor.root.visible = true
    if (resetPos) {
      roamController.resetToBedroomSpawn()
    }
    syncPhaseUI()
  }

  function enterCutscenePhase(startAt = 0): void {
    wakeupPose.restore()
    ep6Actor.root.visible = false
    guideVfx.update(clock, false, false, 0, 0, false)
    bridge.resetSeam()
    stage.reset()
    cutsceneClock = startAt
    state = { ...state, phase: 'cutscene', cutsceneTime: startAt, phaseTime: startAt }
    syncPhaseUI()
    if (!muted) audio.enable()
    bridge.renderCutsceneFrame(startAt)
  }

  function enterSeamPhase(): void {
    wakeupPose.restore()
    ep6Actor.root.visible = false
    guideVfx.update(clock, false, false, 0, 0, false)
    autoCrossSeam = false
    cutsceneClock = PASSAGE_ARRIVAL_TIME
    bridge.resetSeam()
    state = jumpToPhase(state, 'seam')
    voice.say('a04', () => state.phase === 'seam')
    cutsceneStageTag.textContent = '跨缝入画 · 走向第一关'
    syncPhaseUI()
    bridge.renderCutsceneFrame(PASSAGE_ARRIVAL_TIME)
  }

  function playCourse(lastRoom = false) {
    if (!muted) audio.enable()
    autoDemo = false
    enterLevel1Phase(true)
    if (lastRoom) {
      preview = true
      bridge.enterLevel1Room(stage.game.sim.rooms.length - 1)
      updateLevel1Hud()
    }
  }

  function enterLevel1Phase(fresh = false): void {
    if (fresh) resetStory()
    releaseTerminal()
    blackoutCurtain.style.opacity = '0'
    wakeupPose.restore()
    ep6Actor.root.visible = false
    levelToast.hidden = true
    levelToastTimer = 0
    autoCrossSeam = false
    clearInputs()
    state = jumpToPhase(state, 'level1')
    syncPhaseUI()
    bridge.prepareLevel1Run(fresh)
    updateLevel1Hud()
  }

  function enterPrintReturnPhase(startTime = 0): void {
    wakeupPose.restore()
    ep6Actor.root.visible = false
    guideVfx.update(clock, false, false, 0, 0, false)
    autoDemo = false
    clearInputs()
    delete app.dataset.rift
    firstPrint.begin()
    state = jumpToPhase(state, 'print-return', startTime)
    syncPhaseUI()
    firstPrint.frame(startTime)
  }

  function triggerStartGame(): void {
    if (state.phase !== 'title') return
    debugSleepCamOverride = null
    wakeupSwappedToStanding = false
    wakeupBlackSfxPlayed = false
    if (!muted) {
      audio.enable()
      sfx.tone(523.25, 0.24, 'sine', 0.05, 659.25)
    }
    titleFadeTimer = 0.45
    state = startFromTitle(state)
    voice.say('a01')
    voice.tick(0)
    syncPhaseUI()
  }

  function triggerSelfieAction(force = false): boolean {
    if (state.phase !== 'roam') return false
    const pose = roamController.getPose()
    const next = beginSelfieApproach(state, pose.x, pose.z, force)
    if (next.phase !== 'approach') return false
    state = next
    clearInputs()
    roamController.beginApproach(roamCam)
    if (!muted) sfx.tone(659.25, 0.2, 'triangle', 0.055, 880)
    syncPhaseUI()
    return true
  }

  function triggerLevel1TerminalPrint(): void {
    if (state.phase !== 'level1') return
    if (!stage.game.sim.nearTerminal) return
    if (riftTime < RIFT_TIME) { requested = true; return }
    state = beginPrintReturn(state)
    enterPrintReturnPhase(0)
  }

  function resetAllToTitle(): void {
    resetStory()
    releaseTerminal()
    debugSleepCamOverride = null
    wakeupSwappedToStanding = false
    wakeupBlackSfxPlayed = false
    blackoutCurtain.style.opacity = '0'
    clearInputs()
    autoDemo = false
    autoCrossSeam = false
    titleFadeTimer = 0
    bridge.resetSeam()
    stage.reset()
    bridge.enterIdleRoomState(0)
    applyPalette(2)
    ep6Actor.root.visible = true
    ep6Actor.setWave(false)
    ep6Actor.resetLocomotion()
    state = createInitialOpeningState()
    refreshCodexButtonLabel()
    syncPhaseUI()
    renderTitleOrWakeupFrame(0, 0, true)
  }

  function handleJumpToPhase(targetRaw: string, subTime = 0): void {
    if (!isOpeningPhase(targetRaw)) {
      throw new Error(`Unsupported phase: ${targetRaw}`)
    }
    resetStory()
    debugSleepCamOverride = null
    clearInputs()
    titleFadeTimer = 0
    autoCrossSeam = false
    blackoutCurtain.style.opacity = '0'

    switch (targetRaw) {
      case 'title':
        resetAllToTitle()
        return
      case 'wakeup':
        bridge.enterIdleRoomState(clock)
        ep6Actor.root.visible = true
        state = jumpToPhase(state, 'wakeup', subTime)
        wakeupSwappedToStanding = false
        wakeupBlackSfxPlayed = isWakeupStanding(state.wakeupTime)
        syncPhaseUI()
        renderTitleOrWakeupFrame(state.wakeupTime, 0, false)
        return
      case 'roam':
        state = jumpToPhase(state, 'roam', subTime)
        enterRoamPhase(true)
        roamController.stepRoam({ forward: 0, right: 0, run: false, orbitYawDelta: 0 }, clock, 0, roamCam)
        renderRoamScene()
        return
      case 'approach':
        state = jumpToPhase(state, 'roam')
        enterRoamPhase(false)
        roamController.teleportTo(SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z, Math.PI / 2)
        roamController.stepRoam({ forward: 0, right: 0, run: false, orbitYawDelta: 0 }, clock, 0, roamCam)
        roamController.beginApproach(roamCam)
        state = jumpToPhase(state, 'approach', subTime)
        syncPhaseUI()
        roamController.stepApproach(
          state.approachTime,
          clock,
          0,
          roamCam,
          bridge.cutsceneStartEye,
          bridge.cutsceneStartTarget,
        )
        renderRoamScene()
        return
      case 'cutscene':
        enterCutscenePhase(Math.min(subTime, PASSAGE_ARRIVAL_TIME - 0.01))
        return
      case 'seam':
        enterSeamPhase()
        return
      case 'travel':
        enterSeamPhase()
        state = beginSeamTravel(state)
        syncPhaseUI()
        bridge.stepTravel(Math.max(0.01, subTime), PASSAGE_ARRIVAL_TIME)
        return
      case 'level1':
        enterLevel1Phase(true)
        return
      case 'print-return':
        bridge.teleportLevel1ToTerminal()
        enterPrintReturnPhase(subTime)
        return
      case 'complete':
        bridge.teleportLevel1ToTerminal()
        enterPrintReturnPhase(8.4)
        state = jumpToPhase(state, 'complete', 0)
        syncPhaseUI()
        firstPrint.frame(8.4)
        return
    }
  }

  function playBlackoutWakeupSfx(): void {
    if (muted || wakeupBlackSfxPlayed) return
    wakeupBlackSfxPlayed = true
    // Soft cloth rustle + two gentle carpet steps + calm 02:17 chime while screen is pure black
    sfx.tone(170, 0.14, 'triangle', 0.025, 120)
    window.setTimeout(() => sfx.tone(132, 0.08, 'sine', 0.028, 86), 140)
    window.setTimeout(() => sfx.tone(146, 0.08, 'sine', 0.026, 92), 310)
    window.setTimeout(() => sfx.tone(659.25, 0.34, 'sine', 0.032), 420)
  }

  function renderTitleOrWakeupFrame(wakeupTime: number, dt: number, isTitle: boolean): void {
    const blackAlpha = isTitle ? 0 : getWakeupBlackoutAlpha('wakeup', wakeupTime)
    blackoutCurtain.style.opacity = blackAlpha.toFixed(4)

    if (!isTitle) {
      const caption = getWakeupCaption(wakeupTime)
      if (wakeupCaption.textContent !== caption) {
        wakeupCaption.textContent = caption
      }
    }

    // Behind the solid black-screen hold (`t >= WAKEUP_SWAP_TIME`), silently swap to standing Rest on the bedroom rug.
    if (!isTitle && isWakeupStanding(wakeupTime)) {
      if (!wakeupSwappedToStanding) {
        wakeupPose.restore()
        roamController.resetToBedroomSpawn()
        wakeupSwappedToStanding = true
        playBlackoutWakeupSfx()
      }
      ep6Actor.root.visible = true
      roamController.stepRoam({ forward: 0, right: 0, run: false, orbitYawDelta: 0 }, clock, dt, roamCam)
      guideVfx.update(clock, true, true, BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.z, false)
      studio.draw(roamCam, clock, null, ep6Actor.root, ep6Actor.root.position)
      return
    }

    wakeupSwappedToStanding = false
    wakeupPose.restore()
    ep6Actor.root.visible = true
    ep6Actor.update(0, 0, 0, clock, dt, 0)
    wakeupPose.applySleepPose(wakeupTime, clock, isTitle)

    if (debugSleepCamOverride) {
      roamCam.position.set(...debugSleepCamOverride.eye)
      roamCam.up.set(0, 1, 0)
      roamCam.lookAt(...debugSleepCamOverride.target)
      if (Math.abs(roamCam.fov - debugSleepCamOverride.fov) > 0.02) {
        roamCam.fov = debugSleepCamOverride.fov
        roamCam.updateProjectionMatrix()
      }
      roamCam.updateMatrixWorld()
    } else {
      const fov = wakeupPose.evaluateBedCamera(wakeupTime, clock, isTitle, tmpEye, tmpTarget, roamCam.aspect)
      roamCam.position.copy(tmpEye)
      roamCam.up.set(0, 1, 0)
      roamCam.lookAt(tmpTarget)
      if (Math.abs(roamCam.fov - fov) > 0.02) {
        roamCam.fov = fov
        roamCam.updateProjectionMatrix()
      }
      roamCam.updateMatrixWorld()
    }

    guideVfx.update(clock, true, false, BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.z, false)
    studio.draw(roamCam, clock, null, ep6Actor.root, ep6Actor.root.position)
  }

  const viewProjection = new T.Matrix4()
  const frustum = new T.Frustum()
  const photoBounds = new T.Sphere(new T.Vector3(0.18, 0.86, 7.46), 0.55)
  function isTableInView(): boolean {
    viewProjection.multiplyMatrices(roamCam.projectionMatrix, roamCam.matrixWorldInverse)
    return frustum.setFromProjectionMatrix(viewProjection).intersectsSphere(photoBounds)
  }

  function renderRoamScene(): void {
    const pose = roamController.getPose()
    const canSelfie = canInteractWithSelfie(state.phase, pose.x, pose.z)
    guideVfx.update(clock, true, state.phase === 'roam', pose.x, pose.z, canSelfie)
    if (pose.z > 3.35 && isTableInView()) bridge.refreshTabletopPreview(clock)
    studio.draw(roamCam, clock, null, ep6Actor.root, ep6Actor.root.position)
  }

  function hasKey(...codes: string[]): boolean {
    return codes.some((c) => heldKeys.has(c))
  }

  function takeKey(...codes: string[]): boolean {
    let hit = false
    for (const c of codes) {
      if (queuedKeys.delete(c)) hit = true
    }
    return hit
  }

  function sampleLevel1Input(): SeasonInput {
    let setSeason: SeasonId | null = null
    for (let i = 0; i < 4; i++) {
      if (takeKey(`Digit${i + 1}`)) setSeason = SEASON_ORDER[i]!
    }
    const axis = (Number(hasKey('KeyD', 'ArrowRight')) - Number(hasKey('KeyA', 'ArrowLeft'))) as -1 | 0 | 1
    return {
      axis,
      holdJump: hasKey('Space', 'KeyW', 'ArrowUp'),
      down: hasKey('KeyS', 'ArrowDown'),
      pressJump: takeKey('Space', 'KeyW', 'ArrowUp'),
      pressAttack: takeKey('KeyJ'),
      holdAttack: hasKey('KeyJ'),
      pressDash: takeKey('ShiftLeft', 'ShiftRight', 'KeyX'),
      setSeason,
      cycleSeason: takeKey('KeyR', 'KeyK'),
    }
  }

  function handleLevel1Event(ev: SimEvent): void {
    if (!autoDemo && !preview) story.event(ev, stage.game.sim)
    if (ev.type === 'respawn') {
      const hints: Record<typeof ev.reason, string> = {
        water: '按 4 冻住水面再起跑',
        guard: '按 4 冻住守卫后挥杖借力',
        fall: '按 Shift 空中冲刺，击铃可刷新冲刺',
        manual: '已回到本房入口',
        thorns: '按 4 用积雪覆盖荆棘',
        icicle: '按 2 融化悬冰',
      }
      showLevelToast(hints[ev.reason])
    } else if (ev.type === 'bellBlocked') {
      const idx = SEASON_ORDER.indexOf(ev.needSeason) + 1
      showLevelToast(`按 ${idx} 切换至对应季节击铃`)
    } else if (ev.type === 'guardClank') {
      showLevelToast('按 4 切换到冬季再挥杖')
    } else if (ev.type === 'roomClear') {
      const nextRoom = stage.game.sim.rooms[ev.room + 1]
      showLevelToast(nextRoom ? `通过 ${ev.id} · 进入 ${nextRoom.id} ${nextRoom.title}` : `通过房间 ${ev.id}`)
    }
  }

  function stepFrame(dt: number): void {
    clock += dt
    if (titleFadeTimer > 0) {
      titleFadeTimer = Math.max(0, titleFadeTimer - dt)
      if (titleFadeTimer === 0 && state.phase !== 'title') {
        titleOverlay.hidden = true
      }
    }

    if (isDialogOpen()) return

    switch (state.phase) {
      case 'title': {
        renderTitleOrWakeupFrame(0, dt, true)
        break
      }
      case 'wakeup': {
        state = advanceWakeup(state, dt)
        if (state.phase === 'roam') {
          enterRoamPhase(true)
          roamController.stepRoam({ forward: 0, right: 0, run: false, orbitYawDelta: 0 }, clock, dt, roamCam)
          renderRoamScene()
          updateRoamHud()
        } else {
          renderTitleOrWakeupFrame(state.wakeupTime, dt, false)
        }
        break
      }
      case 'roam': {
        const forward = Number(hasKey('KeyW', 'ArrowUp')) - Number(hasKey('KeyS', 'ArrowDown'))
        const right = Number(hasKey('KeyD', 'ArrowRight')) - Number(hasKey('KeyA', 'ArrowLeft'))
        const run = hasKey('ShiftLeft', 'ShiftRight')
        const poseBefore = roamController.getPose()
        const nearSelfie = canInteractWithSelfie('roam', poseBefore.x, poseBefore.z)
        const orbitYawDelta =
          (hasKey('KeyQ') ? 1.55 : 0) + (!nearSelfie && hasKey('KeyE') ? -1.55 : 0)

        if (forward !== 0 || right !== 0) {
          ep6Actor.setWave(false)
        }

        roamController.stepRoam({ forward, right, run, orbitYawDelta }, clock, dt, roamCam)
        renderRoamScene()
        updateRoamHud(dt)

        if (takeKey('KeyE') && canInteractWithSelfie('roam', roamController.getPose().x, roamController.getPose().z)) {
          triggerSelfieAction(false)
        }
        break
      }
      case 'approach': {
        state = advanceApproach(state, dt)
        if (state.phase === 'cutscene') {
          enterCutscenePhase(0)
        } else {
          roamController.stepApproach(
            state.approachTime,
            clock,
            dt,
            roamCam,
            bridge.cutsceneStartEye,
            bridge.cutsceneStartTarget,
          )
          renderRoamScene()
        }
        break
      }
      case 'cutscene': {
        state = advanceCutscene(state, dt)
        cutsceneClock = state.cutsceneTime
        if (state.phase === 'seam') {
          enterSeamPhase()
        } else {
          if (cutsceneClock >= 6.42) voice.say('a03', () => state.phase === 'cutscene')
          const label =
            cutsceneClock < 2.15
              ? '自拍过场 · 举起造物相机'
              : cutsceneClock < flash
                ? '自拍过场 · 01 / SELFIE 取景'
                : cutsceneClock < 6.42
                  ? '自拍过场 · 相纸显影'
                  : cutsceneClock < 10.64
                    ? '自拍过场 · 敲击相片玻璃'
                    : '自拍过场 · 金色接缝展开'
          if (cutsceneStageTag.textContent !== label) cutsceneStageTag.textContent = label
          bridge.renderCutsceneFrame(cutsceneClock)
        }
        break
      }
      case 'seam': {
        cutsceneClock += dt
        const axis: -1 | 0 | 1 = autoCrossSeam
          ? 1
          : ((Number(hasKey('KeyD', 'ArrowRight')) - Number(hasKey('KeyA', 'ArrowLeft'))) as -1 | 0 | 1)
        if (!autoCrossSeam) story.seam(dt, axis)
        const crossed = bridge.stepSeam(dt, axis, cutsceneClock)
        if (crossed) {
          state = beginSeamTravel(state)
          syncPhaseUI()
          if (!muted) audio.passage()
        }
        break
      }
      case 'travel': {
        cutsceneClock += dt
        const done = bridge.stepTravel(dt, cutsceneClock)
        if (bridge.seam.travel >= 0.824) voice.say('a05')
        if (done) {
          state = enterLevel1(state)
          enterLevel1Phase(false)
        }
        break
      }
      case 'level1': {
        if (levelToastTimer > 0) {
          levelToastTimer -= dt
          if (levelToastTimer <= 0) levelToast.hidden = true
        }
        if (riftTime < 0) {
          bridge.stepLevel1(dt, sampleLevel1Input, autoDemo || preview, handleLevel1Event)
          const sim = stage.game.sim
          if (!autoDemo && !preview) story.course(sim, dt, hasKey('KeyA', 'ArrowLeft'))
          if (sim.nearTerminal && sim.player.on) {
            riftTime = 0
            app.dataset.rift = 'true'
            clearInputs()
            sim.player.vx = 0
            sim.player.face = -1
            levelToast.hidden = true
            audio.fracture()
          } else if (!sim.nearTerminal) requested = false
        }
        if (riftTime >= 0) {
          riftTime += dt
          if (!autoDemo && !preview && !requested) story.terminal(riftTime - RIFT_TIME)
          firstPrint.hold(riftTime,dt)
          if (riftTime >= RIFT_TIME && (requested || (autoDemo && riftTime > 1.98))) {
            triggerLevel1TerminalPrint()
            break
          }
        }
        updateLevel1Hud()
        break
      }
      case 'print-return': {
        state = advancePrintReturn(state, dt)
        firstPrint.frame(state.printTime)
        if (state.printTime >= 4.39) voice.say('a11')
        if (state.phase === 'complete') {
          if (!muted) audio.passage()
          syncPhaseUI()
        }
        break
      }
      case 'complete': {
        const elapsed = state.phaseTime
        if (elapsed < windTitleDuration) {
          // Integrate a linear slowdown to zero, preserving the final full-resolution frame.
          const step = Math.min(dt, windTitleDuration - elapsed)
          const speed = 1 - (elapsed + step / 2) / windTitleDuration
          state = { ...state, printTime: state.printTime + step * speed, phaseTime: elapsed + step }
          titleFrameDirty = true
          if (state.phaseTime >= windTitleDuration && !nextChapter.prepared) prepareNextChapter()
        }
        if (titleFrameDirty) {
          firstPrint.frame(state.printTime)
          titleFrameDirty = false
        }
        break
      }
    }
  }

  function animate(now: number): void {
    if (nextChapter.active) return
    // Clamp physics only. Dropped frames must not stretch the gap between clips.
    const elapsedSeconds = lastRaf ? Math.max(0, (now - lastRaf) * 0.001) : 0
    const dt = Math.min(0.05, elapsedSeconds)
    lastRaf = now
    voice.pause(isDialogOpen() || document.hidden)
    if (!document.hidden) {
      if (!isDialogOpen() && quality !== 2 && (state.phase === 'roam' || state.phase === 'title') && roomScale.sample(dt, quality)) {
        resizeSurfaces()
      }
      stepFrame(dt)
      voice.tick(elapsedSeconds)
      music.setSpeaking(voice.active !== null)
      if (!renderStats.hidden && !isDialogOpen()) {
        if (!statsStart) statsStart = now
        else statsFrames++
        const elapsed = now - statsStart
        if (elapsed >= 500) {
          const surface = state.phase === 'level1' ? levelCanvas : glCanvas
          const fps = Math.round(1000 * statsFrames / elapsed)
          const rate = state.phase === 'complete' && state.phaseTime >= windTitleDuration ? '定格' : `${fps} FPS`
          setLabel(renderStats, `${rate} · ${surface.width} × ${surface.height} · ${QUALITY_NAMES[quality]}`)
          statsStart = now
          statsFrames = 0
        }
      } else statsStart = statsFrames = 0
    }
    requestAnimationFrame(animate)
  }

  // --- Input & UI bindings ---
  window.addEventListener('keydown', (e) => {
    if (nextChapter.active || credits.open) return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Tab' && state.phase !== 'level1') return
    // Let the dialog handle focus, Escape and the native radio-group keys.
    if (chapterModal.open || codexModal.open) return
    if (helpModal.open) {
      if (e.code === 'Slash' && !e.repeat) helpModal.close()
      return
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault()
    }
    if (e.code === 'Tab') e.preventDefault()
    if (e.repeat) return

    if (e.code === 'KeyM') {
      applyMuted(!muted)
      return
    }
    if (e.code === 'KeyL') {
      cycleQuality()
      return
    }
    if (e.code === 'KeyP') {
      toggleStats()
      return
    }
    if (e.code === 'KeyO') {
      studio.setOutline(!studio.outlineEnabled)
      return
    }
    if (e.code === 'Slash') {
      openHelp()
      return
    }

    if (state.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        if (e.target instanceof HTMLButtonElement && titleOverlay.contains(e.target)) e.target.click()
        else triggerStartGame()
      }
      return
    }

    if (state.phase === 'wakeup') {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        voice.skip()
        state = skipWakeup(state)
        enterRoamPhase(true)
      }
      return
    }

    if (state.phase === 'roam') {
      if (e.code === 'KeyF') {
        ep6Actor.setWave(!ep6Actor.isWaving())
        return
      }
      if (e.code === 'KeyC') {
        applyPalette(paletteIndex + 1)
        return
      }
      heldKeys.add(e.code)
      queuedKeys.add(e.code)
      return
    }

    if (state.phase === 'cutscene') {
      if (e.code === 'Enter' || e.code === 'Space') {
        voice.skip()
        state = skipCutsceneToSeam(state)
        enterSeamPhase()
      }
      return
    }

    if (state.phase === 'seam') {
      heldKeys.add(e.code)
      queuedKeys.add(e.code)
      return
    }

    if (state.phase === 'complete') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        if (e.target instanceof HTMLButtonElement && completeOverlay.contains(e.target)) e.target.click()
        else continueGame()
      } else if (e.code === 'Escape') resetAllToTitle()
      else if (e.code === 'KeyR') playCourse(true)
      return
    }
    if (state.phase === 'level1') {
      if (e.code === 'Escape' && (preview || riftTime >= 0)) { resetAllToTitle(); return }
      if (riftTime >= 0 || preview) {
        if (e.code === 'KeyE') triggerLevel1TerminalPrint()
        return
      }
      if (e.code === 'KeyB') {
        bridge.retryLevel1Checkpoint()
        return
      }
      if (e.code === 'KeyE') {
        triggerLevel1TerminalPrint()
        return
      }
      if (e.code === 'Tab') {
        autoDemo = false
        const sim = stage.game.sim
        sim.style = sim.style === 0 ? 1 : 0
        showLevelToast(`已切至「${MOVEMENT_PROFILES[sim.style].name}」手感`)
        return
      }
      if (autoDemo && cancelsAutoDemo(e.code)) {
        autoDemo = false
      }
      heldKeys.add(e.code)
      queuedKeys.add(e.code)
    }
  })

  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.code)
  })

  document.addEventListener('visibilitychange', () => {
    music.setHidden(document.hidden)
    lastRaf = 0
    statsStart = statsFrames = 0
    voice.pause(isDialogOpen() || document.hidden)
  })
  window.addEventListener('blur', clearInputs)
  window.addEventListener('resize', resizeSurfaces)

  // Mouse drag orbit & scroll wheel zoom during free apartment roam
  glCanvas.addEventListener('pointerdown', (e) => {
    if (state.phase !== 'roam' || e.button !== 0) return
    dragging = true
    dragLastX = e.clientX
    dragLastY = e.clientY
    glCanvas.setPointerCapture(e.pointerId)
  })

  glCanvas.addEventListener('pointermove', (e) => {
    if (!dragging || state.phase !== 'roam') return
    const dx = e.clientX - dragLastX
    const dy = e.clientY - dragLastY
    dragLastX = e.clientX
    dragLastY = e.clientY
    roamController.addOrbitDelta(-dx * 0.0055, dy * 0.0042)
  })

  glCanvas.addEventListener('pointerup', (e) => {
    if (!dragging) return
    dragging = false
    if (glCanvas.hasPointerCapture(e.pointerId)) {
      glCanvas.releasePointerCapture(e.pointerId)
    }
  })

  glCanvas.addEventListener(
    'wheel',
    (e) => {
      if (state.phase !== 'roam') return
      e.preventDefault()
      roamController.addZoomDelta(e.deltaY * 0.0014)
    },
    { passive: false },
  )

  // Button listeners
  byId('startBtn').addEventListener('click', triggerStartGame)
  byId('againBtn').addEventListener('click', () => playCourse(true))
  byId('skipWakeupBtn').addEventListener('click', () => {
    if (state.phase !== 'wakeup') return
    voice.skip()
    state = skipWakeup(state)
    enterRoamPhase(true)
  })
  interactPrompt.addEventListener('click', () => triggerSelfieAction(false))
  skipCutsceneBtn.addEventListener('click', () => {
    if (state.phase !== 'cutscene') return
    voice.skip()
    state = skipCutsceneToSeam(state)
    enterSeamPhase()
  })
  byId('crossSeamBtn').addEventListener('click', () => {
    if (state.phase === 'seam') autoCrossSeam = true
  })

  seasonButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      btn.blur()
      if (state.phase === 'level1' && !preview && riftTime < 0) {
        autoDemo = false
        queuedKeys.add(`Digit${idx + 1}`)
      }
    })
  })
  autoDemoBtn.addEventListener('click', () => {
    if (state.phase !== 'level1' || preview || riftTime >= 0) return
    autoDemoBtn.blur()
    autoDemo = !autoDemo
    if (autoDemo) voice.cancelAside()
    clearInputs()
    if (autoDemo) bridge.retryLevel1Checkpoint()
    updateLevel1Hud()
  })
  byId('restartLevelBtn').addEventListener('click', (e) => {
    // Drop focus so a later Enter press cannot silently restart the level again.
    const btn = e.currentTarget as HTMLButtonElement
    btn.blur()
    playCourse()
  })
  byId('returnStartBtn').addEventListener('click', (e) => {
    const btn = e.currentTarget as HTMLButtonElement
    btn.blur()
    resetAllToTitle()
  })
  terminalPrompt.addEventListener('click', () => {
    terminalPrompt.blur()
    triggerLevel1TerminalPrint()
  })
  // Mouse left click swings in the 2D course as well (same as J).
  levelCanvas.addEventListener('pointerdown', (e) => {
    if (state.phase !== 'level1' || preview || riftTime >= 0 || e.button !== 0) return
    autoDemo = false
    queuedKeys.add('KeyJ')
  })
  levelCanvas.addEventListener('contextmenu', (e) => {
    if (state.phase === 'level1') e.preventDefault()
  })
  byId('replayAllBtn').addEventListener('click', () => resetAllToTitle())
  byId('replayLevelBtn').addEventListener('click', () => playCourse())

  const cycleQuality = () => applyQuality(((quality + 1) % 3) as 0 | 1 | 2)
  qualityBtn.addEventListener('click', cycleQuality)
  qualityOptions.forEach(option => option.addEventListener('change', () => {
    if (option.checked) applyQuality(Number(option.value) as 0 | 1 | 2)
  }))
  const toggleMute = () => applyMuted(!muted)
  audioBtn.addEventListener('click', toggleMute)
  titleAudioBtn.addEventListener('click', toggleMute)
  paletteBtn.addEventListener('click', () => applyPalette(paletteIndex + 1))

  function toggleStats() {
    renderStats.hidden = !renderStats.hidden
    renderStats.textContent = ''
    statsStart = statsFrames = 0
    statsBtn.setAttribute('aria-checked', String(!renderStats.hidden))
  }
  function showPreferences(settings: boolean) {
    settingsTab.setAttribute('aria-pressed', String(settings))
    controlsTab.setAttribute('aria-pressed', String(!settings))
    byId('preferences').hidden = !settings
    byId('controls').hidden = settings
  }
  function openHelp(settings = false) {
    clearInputs()
    showPreferences(settings)
    helpModal.showModal()
    music.setPaused(true)
    const activeTab = settings ? settingsTab : controlsTab
    activeTab.focus()
  }
  function openChapterModal() {
    clearInputs()
    chapterModal.showModal()
    music.setPaused(true)
    chapterModal.querySelector<HTMLButtonElement>('.chapter-go.primary')?.focus()
  }
  function openCodexModal() {
    clearInputs()
    codexStatus.textContent = DEFAULT_CODEX_STATUS
    renderCodex()
    codexModal.showModal()
    music.setPaused(true)
    byId('closeCodexBtn').focus()
  }
  function jumpFromChapterModal(target: string) {
    chapterModal.close()
    music.unlock()
    if (!muted) audio.enable()
    switch (target) {
      case 'roam':
        handleJumpToPhase('roam')
        return
      case 'prologue-selfie':
        handleJumpToPhase('approach')
        return
      case 'level1':
        playCourse(false)
        return
      case 'first-print':
        handleJumpToPhase('print-return', 0)
        return
      case 'level2':
        nextChapter.openDirect('level2', stage.game.view.art)
        return
      case 'boss-fight':
        nextChapter.openDirect('boss', stage.game.view.art, 'fight')
        return
      case 'boss-palm':
        nextChapter.openDirect('boss', stage.game.view.art, 'palm')
        return
      case 'boss-duel':
        nextChapter.openDirect('boss', stage.game.view.art, 'duel')
        return
      case 'ending':
        nextChapter.openDirect('ending', stage.game.view.art)
        return
    }
  }
  byId('chaptersBtn').addEventListener('click', openChapterModal)
  byId('closeChapterBtn').addEventListener('click', () => chapterModal.close())
  chapterModal.addEventListener('close', () => {
    if (!isDialogOpen()) music.setPaused(false)
  })
  chapterModal.addEventListener('click', (e) => {
    if (e.target === chapterModal) chapterModal.close()
  })
  for (const btn of chapterModal.querySelectorAll<HTMLButtonElement>('button[data-jump]')) {
    btn.addEventListener('click', () => {
      const target = btn.dataset.jump
      if (target) jumpFromChapterModal(target)
    })
  }
  byId('codexBtn').addEventListener('click', openCodexModal)
  byId('closeCodexBtn').addEventListener('click', () => codexModal.close())
  codexModal.addEventListener('close', () => {
    codexAudio.stop()
    refreshCodexButtonLabel()
    if (!isDialogOpen()) music.setPaused(false)
  })
  codexModal.addEventListener('click', (e) => {
    if (e.target === codexModal) codexModal.close()
  })
  for (const tab of codexTabs.querySelectorAll<HTMLButtonElement>('button[data-filter]')) {
    tab.addEventListener('click', () => {
      const next = tab.dataset.filter
      if (next === 'all' || next === 'featured' || next === '1' || next === '2' || next === '3') {
        codexFilter = next
        renderCodex()
      }
    })
  }
  codexRevealBtn.addEventListener('click', () => {
    codexRevealAll = !codexRevealAll
    renderCodex()
  })

  statsBtn.addEventListener('click', toggleStats)
  settingsTab.addEventListener('click', () => showPreferences(true))
  controlsTab.addEventListener('click', () => showPreferences(false))
  byId('settingsBtn').addEventListener('click', () => openHelp(true))
  byId('helpBtn').addEventListener('click', () => openHelp())
  byId('closeHelpBtn').addEventListener('click', () => helpModal.close())
  helpModal.addEventListener('close', () => {
    if (!isDialogOpen()) music.setPaused(false)
  })
  helpModal.addEventListener('click', (e) => {
    if (e.target === helpModal) helpModal.close()
  })

  // Bind live debug methods once all 3D/2D actors and stages are initialized
  liveDebug = {
    waitUntilReady: () => readyPromise,
    getState: () => {
      const player =
        state.phase === 'title' || state.phase === 'wakeup'
          ? {
              x: ep6Actor.root.position.x,
              y: ep6Actor.root.position.y,
              z: ep6Actor.root.position.z,
              yaw: ep6Actor.root.rotation.y,
            }
          : state.phase === 'cutscene' || state.phase === 'seam' || state.phase === 'travel'
            ? { ...PASSAGE_STAGE_ANCHOR }
            : roamController.getPose()

      const activeCam =
        state.phase === 'cutscene' ||
        state.phase === 'seam' ||
        state.phase === 'travel' ||
        state.phase === 'print-return' ||
        state.phase === 'complete'
          ? stage.cam
          : roamCam

      return {
        ready: isReady,
        phase: state.phase,
        phaseTime: state.phaseTime,
        wakeupTime: state.wakeupTime,
        wakeupBeat: getWakeupBeat(state.wakeupTime),
        blackoutAlpha: getWakeupBlackoutAlpha(state.phase, state.wakeupTime),
        cutsceneTime: state.cutsceneTime,
        printTime: state.printTime,
        paletteIndex,
        quality,
        muted,
        music: music.status(),
        outlineEnabled: studio.outlineEnabled,
        player,
        distanceToSelfie: distanceToSelfieSpot(player.x, player.z),
        canTriggerSelfie: canInteractWithSelfie(state.phase, player.x, player.z),
        camera: {
          x: activeCam.position.x,
          y: activeCam.position.y,
          z: activeCam.position.z,
          fov: activeCam.fov,
        },
        level1: bridge.getLevel1Stats(),
      }
    },
    startGame: () => triggerStartGame(),
    jumpToPhase: (phase: string, subTime?: number) => handleJumpToPhase(phase, subTime),
    movePlayerTo: (x: number, z: number, yaw?: number) => {
      if (state.phase !== 'roam') {
        handleJumpToPhase('roam')
      }
      const ok = roamController.teleportTo(x, z, yaw)
      if (ok) {
        roamController.stepRoam({ forward: 0, right: 0, run: false, orbitYawDelta: 0 }, clock, 0, roamCam)
        renderRoamScene()
        updateRoamHud()
      }
      return ok
    },
    triggerSelfie: () => triggerSelfieAction(false),
    enterLevel1Room: (index: number) => {
      if (state.phase !== 'level1') {
        enterLevel1Phase(true)
      }
      const ok = bridge.enterLevel1Room(index)
      if (ok) {
        updateLevel1Hud()
      }
      return ok
    },
    getLevel1Rooms: () => bridge.getLevel1Rooms(),
    completeLevel1: () => {
      if (state.phase !== 'level1') {
        enterLevel1Phase(true)
      }
      bridge.teleportLevel1ToTerminal()
      updateLevel1Hud()
      triggerLevel1TerminalPrint()
    },
    setOutline: (enabled: boolean) => studio.setOutline(enabled),
    reset: () => resetAllToTitle(),
    inspectSleepPose: (eye, target, fov = 34) => {
      if (state.phase !== 'title') {
        resetAllToTitle()
      }
      debugSleepCamOverride = eye && target ? { eye, target, fov } : null
      titleOverlay.hidden = Boolean(debugSleepCamOverride)
      renderTitleOrWakeupFrame(0, 0, true)
      return wakeupPose.measureBoneClearances()
    },
  }

  // Final initialization & initial live bedroom title frame
  applyPalette(2)
  applyQuality(quality)
  applyMuted(false)
  refreshCodexButtonLabel()
  bridge.enterIdleRoomState(0)
  syncPhaseUI()
  renderTitleOrWakeupFrame(0, 0, true)

  setProgress(100, '准备就绪')
  loadingEl.hidden = true
  isReady = true
  readyResolve()

  requestAnimationFrame(animate)
}

main().catch((err) => {
  const loadingEl = document.getElementById('loading')
  const loadingText = document.getElementById('loadingText')
  if (loadingEl) loadingEl.hidden = false
  if (loadingText) {
    loadingText.textContent = `初始化失败（请使用支持 WebGL2 的 Chrome / Edge）：${String(err)}`
  }
  console.error(err instanceof Error ? err.stack : err)
})
