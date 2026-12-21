import type { ChapterFrame } from '../../demos/opening-chapter1/next-chapter.ts'
import { createStage } from '../../bridge/runtime.ts'
import { createMainStore, triggerMiniPrinterReturn, type MainWorld } from '../../bridge/integration.ts'
import type { DimensionState, PlayerSnapshot } from '../../shared/state/types.ts'
import { SoundKit } from '../../shared/audio/sound-kit.ts'
import { mountWhiteTideStage, type WhiteTideStageAdapter } from '../../world3d/whitetide-stage.ts'
import { WindProgress, WINDS, type Wind } from './progress.ts'
import { DeskScene } from './desk-scene.ts'
import { TowerStage } from './tower-stage.ts'
import { HUD, el } from './hud.ts'
import { clearChapter1Handoff, readChapter1Handoff } from '../../shared/chapter-handoff.ts'
import './windclock.css'
import '../../shared/audio/narrator.css'
import { Narrator } from '../../shared/audio/narrator.ts'
import { windNarration } from './narration.ts'

// Development and Pages use the repository assets. The single HTML build
// supplies the exact same bytes, on demand, without changing fetch globally.
declare global {
  interface Window {
    __windAsset?: (url: string) => string
    __windclock?: { read: typeof read; ready: Promise<void>; qaPrepareBoss?: () => Promise<void>; qaShowItem?: (id: Parameters<HUD['showItemPickup']>[0]) => void; handoff?: ReturnType<typeof readChapter1Handoff> }
  }
}

const chapterLink = (window.frameElement as ChapterFrame | null)?.chapterLink
const music = chapterLink?.music
const resolveAsset = (url: string) => window.__windAsset?.(url) ?? url
const store = createMainStore()
const progress = new WindProgress(store)
const sound = new SoundKit()
const scene = new DeskScene(progress, sound)
const host = el('#stage')
const canvas2 = document.createElement('canvas')
canvas2.hidden = true
canvas2.tabIndex = 0
canvas2.setAttribute('aria-label', '回声钟塔 · 手绘攀爬关卡')
host.append(canvas2)
const tower = new TowerStage(
  canvas2,
  progress,
  sound,
  chapterLink?.art ?? resolveAsset(import.meta.env.BASE_URL + 'assets/world2d/assets2d.json'),
  resolveAsset(import.meta.env.BASE_URL + 'assets/enemies/prism-petal-spirit-atlas.png'),
)
const lifetime = new AbortController()
const { signal } = lifetime
const hud = new HUD(scene, tower, setWind)
scene.onItemPickup = id => hud.showItemPickup(id)
scene.onProjectionStart = () => music?.cue('negative')
const menu = el<HTMLDialogElement>('#menu')
const mode = () => store.read.getState().activeDimension
const paper = () => mode() === 'world_2d'
const full = () => !paper() && store.read.getState().worldFlags['world3d.avatarMode'] === 'ep6-full'
const voice = new Narrator(import.meta.glob<string>('./voice/*.mp3', {
  eager: true, query: '?inline', import: 'default',
}), el('#narration'))
let speaking = false
function syncSpeaking() {
  const active = voice.active !== null
  if (active === speaking) return
  speaking = active
  music?.setSpeaking(active)
}
const chapter1Handoff = chapterLink?.payload ?? readChapter1Handoff()
let story = windNarration(voice, scene.desk, paper, chapter1Handoff?.savedLeaves)
scene.onCleanStroke = () => story.cleanStroke()
const pointer = { x: 0, y: 0 }
let canvas3!: HTMLCanvasElement
let world: WhiteTideStageAdapter
let raf = 0
let last = 0
let started = false
let played = 0
let completedAt = 0
let returnFade = 0
let lastStats = 0, perfFrames = 0
let endingShown = false
let loadingActor = false
const locked = () => !started || (progress.projected && !endingShown) || menu.open || loadingActor || !!scene.echo || !!store.read.getState().pending ||
  (!paper() && world.isTransitionBusy())

const stage = createStage<MainWorld, DimensionState<MainWorld>>({
  reality_3d: canvas => {
    world = mountWhiteTideStage(canvas, {
      store, sfx: sound, chapter: scene, resolveAsset, source2DCanvas: canvas2,
      onRefresh2DPhoto: (dt, showAnchor) => tower.photo(dt, showAnchor, scene.erasing ? scene.eraserZone : false),
      onRequestEnter2D: snapshot => { void enter(snapshot) },
      onPromptChange: () => {},
      onSnapPhase: () => {},
      onPrintStatusChange: s => hud.printStatus(s),
      onWallSelfieBanner: text => hud.setEchoBanner(text),
      onBossShutter: () => voice.say('b11'),
      onBossAmbushComplete: () => {
        if (!completedAt) completedAt = played
      },
    })
    return world
  },
  world_2d: () => tower,
}, key => {
  if (key === 'world_2d') return canvas2
  const c = document.createElement('canvas')
  c.tabIndex = 0
  // The runtime focuses a newly activated surface. During preloading, the
  // chapter title still owns Enter and the other controls in the parent.
  c.inert = !!chapterLink && !started
  c.setAttribute('aria-label', '白潮客厅 · 希尔薇娅与相片桌')
  host.append(c)
  canvas3 = c
  return c
}, store.read.getState)

store.on('isekai:toast', e => {
  if (!e.text.startsWith('EP6 ') && !e.text.startsWith('已切至 EP6')) hud.say(e.text)
  else if (e.text.startsWith('已切至')) hud.say('等身视角 · T 返回相片桌')
}, signal)
store.on('isekai:print-completed', () => {
  progress.syncChapter()
  refreshHUD()
}, signal)

function setWind(w: Wind) {
  if (locked() || full()) return
  if (!progress.remote) { hud.say('空调遥控器未就绪。'); return }
  if (!progress.setWind(w)) return
  if (w !== 'off') {
    tower.season(w)
    sound.season(w)
  } else sound.tone(277, 0.16, 'triangle', 0.05, 140)
  refreshHUD()
}

function refreshHUD() {
  if (!started) return
  hud.update(performance.now(), paper(), full(), world.isTransitionBusy(), true)
  hud.showPerf(world.getRuntimeInfo(), paper())
}

function resetInput() {
  tower.clear()
  window.dispatchEvent(new Event('blur'))
  for (const b of document.querySelectorAll('#touch button.down')) b.classList.remove('down')
}

function fail(message: string, error: unknown) {
  console.error(error)
  hud.say(message)
}

function beginEcho(level: 1 | 2) {
  resetInput()
  scene.startEcho(level)
  canvas2.hidden = true
  canvas3.hidden = false
  document.body.classList.remove('paper')
  world.resize({ width: host.clientWidth, height: host.clientHeight, dpr: Math.min(2, devicePixelRatio || 1) })
  hud.setEchoBanner(
    level === 1
      ? '现实回响 · 墙外铁尺沿黄铜导轨升起（空格跳过）'
      : '现实回响 · 墙外长尾夹升至高位锁定（空格跳过）',
  )
  returnFade = 0.14
}

function finishEcho() {
  if (!scene.echo) return
  const lvl = scene.echo.level
  scene.stopEcho()
  hud.setEchoBanner('')
  if (paper()) {
    canvas3.hidden = true
    canvas2.hidden = false
    document.body.classList.add('paper')
  }
  returnFade = 0.14
  hud.say(lvl === 1 ? '磁吸 Ⅰ · 墙外铁尺已升至高位，石台右侧花苞已唤醒。' : '磁吸 Ⅱ · 墙外长尾夹已锁定，继续向右前往打印终端。')
  refreshHUD()
}

async function enter(snapshot: PlayerSnapshot) {
  if (!progress.canEnter || paper()) return
  hud.hideItemPickup()
  try {
    const ok = await store.switchTo('world_2d', 'wall-photo', (req, s) => stage.activate(req.to, s), snapshot)
    if (ok) {
      resetInput()
      returnFade = 0.21
      if (progress.level === 0) hud.say(progress.aligned ? '回声钟塔 · 按住 J 可连续借力。' : '回声钟塔 · 先试试前方的铁风铃。')
    }
  } catch (e) { fail('入画失败，请在接纸台重试。', e) }
  finally { scene.dive = 0; last = 0; refreshHUD() }
}

async function print(exit: 'terminal' | 'return') {
  if (!paper() || locked()) return
  if (tower.tower.interaction !== exit) return
  const { player: p, checkpoint } = tower.tower.sim
  const snapshot: PlayerSnapshot = { position: [p.x, p.y], facing: p.face, safeSpawnPoint: [checkpoint.x, checkpoint.ground.y] }
  try {
    const ok = await triggerMiniPrinterReturn(store, (req, s) => stage.activate(req.to, s), snapshot)
    if (ok) {
      progress.finishReturn(exit)
      resetInput()
      returnFade = 0.26
    }
  } catch (e) { fail('打印未完成，请重试。', e) }
  finally { last = 0; refreshHUD() }
}

function mute() {
  sound.muted = !sound.muted
  voice.muted = sound.muted
  music?.setMuted(sound.muted)
  store.dispatch({ type: 'AUDIO_MUTED', muted: sound.muted })
  document.querySelector('#soundBtn use')!.setAttribute('href', sound.muted ? '#mute' : '#sound')
  el('#toggleSound').textContent = sound.muted ? 'M　已静音' : 'M　音效开'
  if (!sound.muted) sound.chime(1)
}

function settings() {
  const info = world.getRuntimeInfo()
  el('#quality').textContent = 'L　' + ['流畅', '平衡', '极清'][info.gpu.quality]
  el('#palette').textContent = 'C　' + info.paletteName
  el('#toggleSound').textContent = sound.muted ? 'M　已静音' : 'M　音效开'
}

function openPage(kind: 'help' | 'pause' | 'ending' | 'restart') {
  if (!started) return
  if (scene.echo) finishEcho()
  hud.hideItemPickup()
  resetInput()
  const end = kind === 'ending'
  const confirm = kind === 'restart'
  if (end) endingShown = true
  menu.dataset.page = kind
  el('#help').hidden = kind !== 'help'
  el('#settings').hidden = end || confirm
  el('#commands').textContent = 'WASD 移动　空格跳跃　Shift 跑步 / 空冲　E 交互　J 挥杖　K / 右键回溯　0 停风　1–4 切季　B 归位　N 提示　F 回正镜头　P 性能　Esc 暂停'
  el('#menu h1').textContent = end ? '第二关 · 风的刻度' : confirm ? '从头开始？' : kind === 'help' ? '操作手册' : '相纸之间'
  const mins = Math.floor(completedAt / 60), secs = Math.floor(completedAt % 60)
  el('#menuText').textContent = end
    ? `暗黑希尔薇娅截断了蓝图投射，举起造物相机，将你拍入了暗黑相纸。\n磁吸 2 / 2　·　回溯 ${scene.desk.rewinds + tower.tower.rewinds} 次　·　花灵击破 ${tower.tower.spiritShatters}/4　·　${mins} 分 ${String(secs).padStart(2, '0')} 秒`
    : confirm ? '当前进度会清空，确定要重新试玩第二关吗？'
    : kind === 'help' ? '第二关 · 风的刻度' : '已暂停　 /　风的刻度'
  el('#resume').textContent = end ? '等身漫游' : confirm ? '取消' : '继续'
  el('#restart').textContent = confirm ? '确定重开' : '重新试玩'
  el('#original').hidden = (!chapterLink && Boolean(window.__windAsset)) || confirm
  settings()
  voice.pause(true)
  if (!menu.open) {
    menu.showModal()
    music?.setPaused(true)
  }
  menu.scrollTop = 0
  el('#resume').focus()
}

function closePage() {
  menu.close()
  voice.pause(document.hidden)
  music?.setPaused(false)
  last = 0
  if (!document.hidden) run()
}

async function restart() {
  if (scene.echo) finishEcho()
  resetInput()
  endingShown = false
  completedAt = played = returnFade = 0
  store.dispatch({ type: 'RESET' })
  store.dispatch({ type: 'AUDIO_MUTED', muted: sound.muted })
  progress.begin()
  tower.reset()
  world.resetLocal()
  voice.reset()
  syncSpeaking()
  hud.resetGuide()
  music?.cue('windclock')
  story = windNarration(voice, scene.desk, paper, chapter1Handoff?.savedLeaves)
  if (stage.current !== 'reality_3d') await stage.activate('reality_3d')
  if (tower.photo(0, false)) world.mark2DDirty()
  closePage()
  refreshHUD()
  hud.say('已回到白潮相片桌。')
}

async function avatar() {
  if (locked() || paper()) return
  if (!progress.projected && !full()) return
  loadingActor = true
  resetInput()
  try {
    await world.toggleAvatarMode()
    if (full() && progress.projected) {
      world.cycleEp6Expression()
      world.toggleEp6Wave()
    }
  } catch (e) { fail('等身模型加载失败，仍可继续桌面探索。', e) }
  finally { loadingActor = false; refreshHUD() }
}

function activate(key: string) {
  if (scene.echo) { finishEcho(); return }
  if (locked()) return
  if (key === 'B' && paper()) { tower.tower.retry(); return }
  if (key === '4') { setWind('winter'); return }
  if (key === 'K') { if (paper()) tower.rewind(); else scene.rewind(); return }
  if (paper()) {
    if (tower.tower.interaction === 'return') story.returning(tower.tower)
    const res = tower.interact()
    if (res === 'terminal' || res === 'return') void print(res)
    else if (res === 'first' || res === 'second') beginEcho(res === 'first' ? 1 : 2)
  } else world.triggerInteraction()
  refreshHUD()
}

function hotkey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const code = e.code
  if (e.type === 'keyup') { tower.key(code, false); return }
  if (!started) { e.stopImmediatePropagation(); return }
  if (code === 'KeyM') {
    e.stopImmediatePropagation()
    if (!e.repeat) mute()
    return
  }
  if (scene.echo) {
    e.stopImmediatePropagation()
    if (e.repeat) return
    if (code === 'Space' || code === 'KeyE' || code === 'Escape') {
      e.preventDefault()
      finishEcho()
    }
    return
  }
  if (menu.open) {
    e.stopImmediatePropagation()
    if (e.repeat) return
    if (code === 'Escape' || code === 'KeyH') { e.preventDefault(); closePage(); return }
    if (code === 'KeyL') { world.cycleQuality(); settings() }
    if (code === 'KeyC') { world.cyclePalette(); settings() }
    return
  }
  if (e.target instanceof HTMLButtonElement && (code === 'Space' || code === 'Enter')) {
    e.stopImmediatePropagation()
    return
  }
  if (locked()) {
    e.stopImmediatePropagation()
    if (code === 'Space') {
      e.preventDefault()
      if (!e.repeat && !paper() && world.skipChapterSelfie?.()) {
        voice.skip()
        syncSpeaking()
      }
    }
    return
  }
  if (scene.erasing && !paper()) {
    if (code === 'Escape' || code === 'KeyE') {
      e.stopImmediatePropagation()
      e.preventDefault()
      if (!e.repeat) {
        scene.stopErasing()
        refreshHUD()
      }
      return
    }
    if (code === 'Tab') {
      e.stopImmediatePropagation()
      e.preventDefault()
      if (!e.repeat) {
        scene.switchEraserZone()
        refreshHUD()
      }
      return
    }
  }
  if (code === 'Space' || code.startsWith('Arrow') || code === 'KeyH' || code === 'KeyK') e.preventDefault()
  if (e.repeat) return
  if (code === 'Escape' || code === 'KeyH') {
    e.stopImmediatePropagation()
    e.preventDefault()
    openPage(code === 'Escape' ? 'pause' : 'help')
    return
  }
  if (code === 'KeyK' && !paper() && !full()) story.pressK()
  if (code === 'KeyP') { hud.perf = !hud.perf; refreshHUD() }
  if (code === 'KeyT' && !paper()) {
    e.stopImmediatePropagation()
    if (progress.projected || full()) void avatar()
    return
  }
  if (/^(Digit|Numpad)[0-4]$/.test(code)) setWind(WINDS[Number(code.at(-1))]!)
  if (!full() && code === 'KeyR') setWind(WINDS[(WINDS.indexOf(progress.wind) % 4) + 1]!)
  if (paper()) {
    if (code === 'KeyE') activate('E')
    else tower.key(code, true)
  }
}

function button(id: string, fn: () => void) {
  const b = el<HTMLButtonElement>('#' + id)
  b.addEventListener('click', () => { b.blur(); fn() }, { signal })
}
button('soundBtn', mute)
button('pauseBtn', () => openPage('pause'))
button('guideBtn', () => openPage('help'))
button('resume', () => { closePage(); if (menu.dataset.page === 'ending' && !full()) void avatar() })
button('restart', () => {
  if (menu.dataset.page === 'ending' || menu.dataset.page === 'restart') void restart()
  else openPage('restart')
})
button('quality', () => { world.cycleQuality(); settings() })
button('palette', () => { world.cyclePalette(); settings() })
button('toggleSound', mute)
button('action', () => activate(hud.key))
button('returnAction', () => { if (paper() && tower.tower.interaction === 'return') activate('E') })
button('itemDismiss', () => hud.hideItemPickup())
button('avatar', () => { void avatar() })
button('retry', () => {
  if (locked()) return
  resetInput()
  if (paper()) tower.tower.retry()
  else { scene.desk.retry(); scene.cameraReset = true }
})
button('gpu', () => { hud.perf = !hud.perf; refreshHUD() })
// Listen before the hotkey handler consumes M, Escape or a cutscene skip.
if (music) {
  const unlock = () => { if (started) music.unlock() }
  window.addEventListener('pointerdown', unlock, { signal, capture: true, once: true })
  window.addEventListener('keydown', unlock, { signal, capture: true, once: true })
}
window.addEventListener('keydown', hotkey, { signal, capture: true })
window.addEventListener('keyup', hotkey, { signal, capture: true })
window.addEventListener('blur', () => tower.clear(), { signal })
host.addEventListener('contextmenu', e => e.preventDefault(), { signal })
host.addEventListener('pointerdown', e => {
  if (scene.echo) { finishEcho(); return }
  if (locked() || !paper()) return
  if (e.button === 2) tower.rewind()
  else if (e.button === 0 && e.pointerType === 'mouse') tower.key('KeyJ', true)
}, { signal })
window.addEventListener('pointerup', e => {
  if (paper() && e.button === 0 && e.pointerType === 'mouse') tower.key('KeyJ', false)
}, { signal })
menu.addEventListener('cancel', e => { e.preventDefault(); closePage() }, { signal })
document.addEventListener('visibilitychange', () => {
  resetInput()
  last = 0
  voice.pause(document.hidden || menu.open)
  if (document.hidden) cancelAnimationFrame(raf)
  else run()
}, { signal })
const touch = matchMedia('(any-pointer: coarse)').matches || new URLSearchParams(location.search).has('touch')
if (touch) {
  document.body.classList.add('touch')
  el('#touch').hidden = false
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
    const code = b.dataset.key!
    b.addEventListener('pointerdown', e => {
      e.preventDefault()
      if (locked()) return
      b.setPointerCapture(e.pointerId)
      b.classList.add('down')
      window.dispatchEvent(new KeyboardEvent('keydown', { code }))
    }, { signal })
    b.addEventListener('lostpointercapture', () => {
      b.classList.remove('down')
      window.dispatchEvent(new KeyboardEvent('keyup', { code }))
    }, { signal })
  }
}

function tick(now: number) {
  if (!started || document.hidden || menu.open) return
  const elapsedSeconds = last ? Math.max(0, (now - last) / 1000) : 0
  const dt = Math.min(0.05, elapsedSeconds)
  last = now
  // A skipped ambush can finish before the first timed frame (played === 0).
  if (progress.projected && !endingShown) {
    voice.tick(elapsedSeconds, true)
    syncSpeaking()
    if (voice.busy) raf = requestAnimationFrame(tick)
    else if (chapterLink?.advance) {
      endingShown = true
      const info = world.getRuntimeInfo()
      chapterLink.advance({ muted: sound.muted, quality: info.gpu.quality, palette: info.paletteIdx })
    } else openPage('ending')
    return
  }
  played += dt
  if (scene.echo) {
    scene.echo.elapsed += dt
    world.renderChapterEcho?.(dt)
    if (scene.echo.elapsed >= scene.echo.duration) finishEcho()
  } else {
    stage.update({ dt, pointer })
    if (!locked() && !full()) {
      if (paper()) story.tower(dt, tower.tower, tower.renderer)
      else story.desk(dt, tower.tower, scene.erasing)
    }
  }
  if (scene.echo || world.isTransitionBusy() || store.read.getState().pending) voice.cancelAside()
  voice.tick(elapsedSeconds)
  syncSpeaking()
  hud.update(now, paper(), full(), world.isTransitionBusy())
  if (returnFade > 0) {
    returnFade = Math.max(0, returnFade - dt)
    el('#veil').style.opacity = String(returnFade * 3.75)
  }
  if (hud.perf) {
    if (!lastStats || !dt) {
      lastStats = now
      perfFrames = 0
    } else perfFrames++
    if (now - lastStats >= 500) {
      hud.showPerf(world.getRuntimeInfo(), paper(), Math.round(1000 * perfFrames / (now - lastStats)))
      lastStats = now
      perfFrames = 0
    }
  } else lastStats = 0
  raf = requestAnimationFrame(tick)
}

function run() {
  cancelAnimationFrame(raf)
  if (started && !document.hidden && !menu.open) raf = requestAnimationFrame(tick)
}

function fit() {
  stage.resize({ width: host.clientWidth, height: host.clientHeight, dpr: Math.min(2, devicePixelRatio || 1) })
}
const observer = new ResizeObserver(() => { if (started) fit() })
observer.observe(host)

function read() {
  const d = scene.desk, t = tower.tower, sim = t.sim
  return {
    state: store.read.getState(), elapsed: played, completedAt, menu: menu.open,
    voice: voice.active, muted: sound.muted,
    echo: scene.echo ? { ...scene.echo } : null,
    erasing: scene.erasing, eraserZone: scene.eraserZone, eraseRatio: progress.eraseRatio, eraseRatios: [...progress.eraseRatios],
    sketchErased: progress.sketchErased, sketch2Erased: progress.sketch2Erased, projected: progress.projected,
    world3d: world?.getRuntimeInfo(), frames3D: scene.rendered, frames2D: tower.frames, previews: tower.previews,
    desk: { position: { ...d.pos }, velocity: { ...d.vel }, platform: d.platform, action: d.nearby(), shadow: d.shadowY,
      jumps: d.jumps, rewinds: d.rewinds, recoveries: d.recoveries, clock: d.clock,
      eraserPos: { ...scene.eraserPos },
      papers: d.field.papers.map(p => ({ tile: p.tile, ...p.now, phase: p.phase, frozen: p.frozen, visible: p.visible, available: p.canRewind, history: p.history?.size ?? 0 })),
      metals: d.field.metal.map(m => m.y) },
    tower: { x: sim.player.x, y: sim.player.y, on: sim.player.on?.id, section: sim.section,
      season: sim.season, hits: [...t.hits], rewinds: t.rewinds, clock: sim.clock, terminal: t.nearGate, returnPad: t.returnPad?.slabId ?? null,
      guardDown: t.guardDown, iceBlocking: t.iceBlocking, sketchBlocking: t.sketchBlocking,
      parries: t.parries, breaks: t.breaks, spiritShatters: t.spiritShatters,
      spirits: t.spirits.map(s => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, hp: s.hp, state: s.state, shielded: s.shielded, frostFrozen: s.frostFrozen, pose: s.pose })),
      bells: t.bells.map(b => ({ id: b.id, x: b.x, y: b.y })), glass: t.glass.map(g => ({ ...g })) },
  }
}


if (chapterLink) {
  const home = el<HTMLAnchorElement>('#original')
  home.textContent = '返回标题'
  home.removeAttribute('href')
  home.tabIndex = 0
  home.setAttribute('role', 'button')
  home.addEventListener('click', () => {
    const info = world.getRuntimeInfo()
    chapterLink.exit({ muted: sound.muted, quality: info.gpu.quality, palette: info.paletteIdx })
  }, { signal })
  home.addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); home.click() }
  }, { signal })
}

async function boot() {
  progress.begin()
  if (chapter1Handoff) {
    progress.setWind(chapter1Handoff.lastSeason)
    if (!chapterLink) clearChapter1Handoff()
  }
  await stage.activate('reality_3d')
  await Promise.all([world.ready, tower.ready])
  if (signal.aborted) return
  if (chapterLink) {
    const settings = chapterLink.preferences()
    const info = world.getRuntimeInfo()
    for (let i = (settings.quality - info.gpu.quality + 3) % 3; i > 0; i--) world.cycleQuality()
    for (let i = (settings.palette - info.paletteIdx + 4) % 4; i > 0; i--) world.cyclePalette()
  }
  fit()
  if (tower.photo(0.016, false)) world.mark2DDirty()
  stage.update({ dt: 0, pointer })
  if (chapterLink) chapterLink.ready(play, dispose)
  else play()
}

function play() {
  if (signal.aborted || started) return
  if (chapterLink && chapterLink.preferences().muted !== sound.muted) mute()
  started = true
  canvas3.inert = false
  canvas3.focus({ preventScroll: true })
  fit()
  refreshHUD()
  el('#play').hidden = false
  el('#load').hidden = true
  if (chapter1Handoff) {
    hud.showItemPickup(
      'handoff_remote',
      chapterLink?.preview
        ? '终台试印成功。按 2 切换夏风，铺平纸桥。'
        : `四季回廊 ${chapter1Handoff.clearedRooms}/${chapter1Handoff.roomCount}　金叶 ${chapter1Handoff.leaves}/6　风铃 ${chapter1Handoff.chimes}`,
    )
  }
  run()
}

const ready = boot()
const qaMode = chapterLink?.qa ?? new URLSearchParams(location.search).has('qa')
async function qaPrepareBoss() {
  if (!qaMode) return
  progress.mount()
  await store.switchTo('world_2d', 'wall-photo', () => true)
  progress.activate(1)
  progress.activate(2)
  await store.switchTo('reality_3d', 'mini-printer', () => true)
  progress.finishReturn('terminal')
  progress.takeBlueprint()
  scene.desk.place('desk')
  scene.desk.pos.x = 1.54
  scene.desk.pos.z = 7.12
  scene.updateView(0.016)
  refreshHUD()
}
window.__windclock = qaMode ? { read, ready, qaPrepareBoss, qaShowItem: (id: Parameters<HUD['showItemPickup']>[0]) => hud.showItemPickup(id), handoff: chapter1Handoff } : { read, ready }
ready.catch(error => {
  if (chapterLink) { chapterLink.failed(error); return }
  console.error(error)
  el('#load span').textContent = '未能展开相纸。请使用支持 WebGL 2 的浏览器并开启图形加速。' + String(error)
})
function dispose() {
  if (signal.aborted) return
  started = false
  voice.reset()
  syncSpeaking()
  hud.hideItemPickup()
  lifetime.abort()
  cancelAnimationFrame(raf)
  observer.disconnect()
  stage.dispose()
  tower.dispose()
  sound.dispose()
}
if (import.meta.hot) import.meta.hot.dispose(dispose)
