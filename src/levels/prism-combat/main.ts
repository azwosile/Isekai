import './prism-combat.css'
import { SoundKit } from '../../shared/audio/sound-kit.ts'
import { SEASON_META } from '../../world2d/season-course.ts'
import { PrismCombatRenderer, type PrismAssets2D } from './renderer.ts'
import {
  COURSE_STEP,
  MOVEMENT_PROFILES,
  ZONE_HINTS,
  ZONE_TITLES,
  createPrismCombatSim,
  getPrimaryEncounterSpirit,
  respawnAtSafePoint,
  stepPrismCombatSim,
  type CombatInput,
  type PrismCombatSim,
  type SeasonId,
} from './sim.ts'

declare global {
  interface Window {
    __prismAsset?: (url: string) => string
    __prismDebug?: () => {
      zone: number
      hp: number
      defeated: number
      totalSpirits: number
      leaves: number
      totalLeaves: number
      courtyardWave: number
      terminalUnlocked: boolean
      completed: boolean
      season: SeasonId
      player: { x: number; y: number; airDash: number; onIce: boolean; inUpdraft: boolean; inTailwind: boolean }
    }
  }
}

function resolveAsset(relPath: string): string {
  const baseUrl = import.meta.env.BASE_URL ?? './'
  const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const full = `${normalized}${relPath}`
  return window.__prismAsset ? window.__prismAsset(full) : full
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing element #${id}`)
  return node as T
}

const stageEl = el<HTMLElement>('stage')
const canvas = document.createElement('canvas')
canvas.setAttribute('aria-label', '棱瓣回廊四季战斗演示关卡')
stageEl.appendChild(canvas)

const zoneTitleEl = el<HTMLElement>('zoneTitle')
const zoneHintEl = el<HTMLElement>('zoneHint')
const hpPips = Array.from(document.querySelectorAll<HTMLElement>('#hpDiamonds i'))
const zoneSteps = Array.from(document.querySelectorAll<HTMLElement>('#zoneSteps i'))
const seasonButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#seasonBar button'))
const seasonLabelEl = el<HTMLElement>('seasonLabel')
const feelBtn = el<HTMLButtonElement>('feelBtn')
const soundBtn = el<HTMLButtonElement>('soundBtn')
const helpBtn = el<HTMLButtonElement>('helpBtn')
const resetBtn = el<HTMLButtonElement>('resetBtn')
const dashPill = el<HTMLElement>('dashPill')
const watchPill = el<HTMLElement>('watchPill')
const encCard = el<HTMLElement>('encounterCard')
const encNameEl = el<HTMLElement>('encName')
const encStateEl = el<HTMLElement>('encState')
const encFillEl = el<HTMLElement>('encFill')
const encHpTextEl = el<HTMLElement>('encHpText')
const encWaveTextEl = el<HTMLElement>('encWaveText')
const toastEl = el<HTMLElement>('toast')
const chainStatEl = el<HTMLElement>('chainStat')
const breakStatEl = el<HTMLElement>('breakStat')
const parryStatEl = el<HTMLElement>('parryStat')
const leafStatEl = el<HTMLElement>('leafStat')
const defeatStatEl = el<HTMLElement>('defeatStat')
const helpDialog = el<HTMLDialogElement>('helpDialog')
const resumeBtn = el<HTMLButtonElement>('resumeBtn')
const restartHelpBtn = el<HTMLButtonElement>('restartHelpBtn')
const summaryDialog = el<HTMLDialogElement>('summaryDialog')
const summaryGrid = el<HTMLElement>('summaryGrid')
const replayBtn = el<HTMLButtonElement>('replayBtn')
const continueBtn = el<HTMLButtonElement>('continueBtn')
const loadEl = el<HTMLElement>('load')

const sfx = new SoundKit()
const renderer = new PrismCombatRenderer(canvas)
let sim: PrismCombatSim = createPrismCombatSim({ style: 0, season: 'autumn' })
let paused = false
let toastTimer = 0
let accumulator = 0
let lastTime = performance.now()

const held = new Set<string>()
let pendingJump = false
let pendingDash = false
let pendingAttack = false
let pendingWatch = false
let pendingInteract = false
let pendingSeason: SeasonId | undefined
let pendingCycleSeason = false

const WATCH_CODES = new Set([
  'KeyA',
  'KeyD',
  'KeyW',
  'KeyS',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'KeyX',
  'KeyJ',
  'KeyK',
  'KeyE',
  'KeyQ',
  'KeyR',
  'KeyB',
  'KeyM',
  'KeyH',
  'Tab',
  'Escape',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
])

function showToast(text: string, duration = 2.0): void {
  toastEl.textContent = text
  toastEl.classList.add('show')
  toastTimer = duration
}

function clearInputs(): void {
  held.clear()
  pendingJump = false
  pendingDash = false
  pendingAttack = false
  pendingWatch = false
  pendingInteract = false
  pendingSeason = undefined
  pendingCycleSeason = false
}

function resetLevel(): void {
  const prevStyle = sim.style
  sim = createPrismCombatSim({ style: prevStyle, season: 'autumn' })
  clearInputs()
  renderer.snapSeason(sim.season)
  renderer.snapCamera(sim)
  renderer.flash = 0
  renderer.shake = 0
  paused = false
  if (helpDialog.open) helpDialog.close()
  if (summaryDialog.open) summaryDialog.close()
  showToast('已重置棱瓣回廊 · 四季折光战', 1.6)
  syncHud()
}

function openSummary(): void {
  const s = sim.stats
  const mins = Math.floor(s.elapsed / 60)
  const secs = (s.elapsed % 60).toFixed(1).padStart(4, '0')
  summaryGrid.innerHTML = [
    ['通关用时', `${mins}:${secs}`],
    ['击破花灵', `${s.defeated} / ${s.totalSpirits}`],
    ['四季金叶', `${s.leaves} / ${s.totalLeaves}`],
    ['打断 / 弹反', `${s.breaks} / ${s.parries}`],
    ['最高连携', `×${s.bestChain}`],
    ['切季 / 受击', `${s.seasonSwitches} / ${s.hitsTaken}`],
  ]
    .map(([k, v]) => `<div class="summary-cell"><span>${k}</span><strong>${v}</strong></div>`)
    .join('')
  paused = true
  clearInputs()
  summaryDialog.showModal()
}

function playEventsSound(events: ReturnType<PrismCombatRenderer['consumeEvents']>): void {
  for (const ev of events) {
    if (ev.type === 'season') sfx.season(ev.season)
    else if (ev.type === 'jump') sfx.tone(ev.iceBoost ? 480 : 360, 0.12, 'sine', 0.048, ev.iceBoost ? 780 : 580)
    else if (ev.type === 'dash') sfx.tone(720, 0.1, 'triangle', 0.05, 340)
    else if (ev.type === 'slash') sfx.tone(540, 0.08, 'triangle', 0.04, 290)
    else if (ev.type === 'budBounce') sfx.bounce()
    else if (ev.type === 'bellHit') sfx.chime(ev.chain)
    else if (ev.type === 'bellBlocked') sfx.tone(240, 0.08, 'square', 0.025, 190)
    else if (ev.type === 'parry') {
      sfx.tone(988, 0.16, 'triangle', 0.08, 1480)
      sfx.tone(1318, 0.22, 'sine', 0.05)
    } else if (ev.type === 'spiritHit') {
      if (ev.kind === 'break' || ev.kind === 'shieldBreak' || ev.kind === 'frostShatter' || ev.kind === 'parryHit') {
        sfx.shatter()
      } else {
        sfx.tone(420 + ev.chain * 36, 0.12, 'triangle', 0.065, 280)
      }
    } else if (ev.type === 'spiritClank') {
      sfx.tone(1280, 0.09, 'square', 0.035, 860)
    } else if (ev.type === 'spiritDefeat') {
      sfx.shatter()
      sfx.playPrintComplete()
    } else if (ev.type === 'leaf') {
      sfx.chime(ev.total + 2)
    } else if (ev.type === 'watch') {
      sfx.tone(1180, 0.36, 'sine', 0.06, 320)
    } else if (ev.type === 'playerHurt') {
      sfx.tone(240, 0.18, 'sawtooth', 0.05, 110)
    } else if (ev.type === 'respawn') {
      if (ev.reason === 'water') showToast('落入未冻溪水 · 按 4 切「冬」结冰通行', 2.0)
      else if (ev.reason === 'thorns') showToast('触碰荆棘 · 按 4 切「冬」雪盖荆棘后安全滑行', 2.0)
      else if (ev.reason === 'icicle') showToast('触碰悬空冰锥 · 按 2 切「夏」融化后通过', 2.0)
    } else if (ev.type === 'zoneClear') {
      sfx.playPrintComplete()
      if (ev.zone === 2) showToast('终演庭清场完成 · 切 4「冬」冻冰桥前往右侧 3D 打印终端按 E', 3.6)
      else if (ev.zone === 0) showToast('区域 01 清场 · 按 1 切「春」踩花苞升入上层折光廊', 2.6)
      else showToast('区域 02 清场 · 按 3「秋」踩脆板接 1「春」藤铃跃入终演庭', 2.6)
    } else if (ev.type === 'waveSpawn') {
      sfx.tone(440, 0.24, 'triangle', 0.055, 660)
      showToast(ev.wave === 1 ? '四季终演庭 · 第 1 浪：掠风灵与织瓣灵' : '四季终演庭 · 第 2 浪：盛放折光主灵现身', 2.5)
    } else if (ev.type === 'complete') {
      sfx.playPrintComplete()
      openSummary()
    }
  }
}

const STATE_LABELS: Record<string, string> = {
  patrol: '巡游观察',
  charge: '蓄力 · 可按 J 打断',
  cast: '花瓣齐射 · 可弹反',
  dash_telegraph: '锁定冲掠预告',
  dash: '高速旋冲 · 可 ↓+J',
  stagger: '失衡硬直',
}

function syncHud(): void {
  zoneTitleEl.textContent = ZONE_TITLES[sim.zone] ?? ZONE_TITLES[0]
  zoneHintEl.textContent = sim.terminalUnlocked
    ? '终演庭已清场：按 4 切「冬」走冻瀑终桥，在小型 3D 打印终端前按 E 完成结算'
    : (ZONE_HINTS[sim.zone] ?? ZONE_HINTS[0])

  hpPips.forEach((pip, i) => pip.classList.toggle('on', i < sim.player.hp))
  zoneSteps.forEach((step, i) => step.classList.toggle('lit', sim.clearedZones[i] === true))

  const meta = SEASON_META[sim.season]
  seasonLabelEl.textContent = `${meta.name} · ${meta.hint}`
  seasonButtons.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.season === sim.season))
  })

  feelBtn.textContent = `手感：${MOVEMENT_PROFILES[sim.style].name}`
  soundBtn.textContent = sfx.muted ? '静音' : '音效'

  dashPill.classList.toggle('ready', sim.player.airDash > 0)
  dashPill.innerHTML = sim.player.airDash > 0 ? '空冲 <b>就绪</b>' : '空冲 <b>击中刷新</b>'

  watchPill.classList.toggle('active', sim.watchTime > 0)
  watchPill.classList.toggle('ready', sim.watchTime <= 0 && sim.watchCD <= 0)
  if (sim.watchTime > 0) {
    watchPill.innerHTML = `02:17 时停 <b>${sim.watchTime.toFixed(1)}s</b>`
  } else if (sim.watchCD > 0) {
    watchPill.innerHTML = `02:17 怀表 <b>${sim.watchCD.toFixed(1)}s</b>`
  } else {
    watchPill.innerHTML = '02:17 怀表 <b>K 就绪</b>'
  }

  const primary = getPrimaryEncounterSpirit(sim)
  if (primary) {
    encCard.hidden = false
    encNameEl.textContent = primary.name
    encStateEl.textContent = primary.frostFrozen
      ? '寒霜冻结 · J 一击破盾'
      : primary.shielded && sim.watchTime <= 0 && primary.state === 'patrol'
        ? '彩晶护盾 · 4 冬 / ↓+J / K'
        : (STATE_LABELS[primary.state] ?? '巡游')
    encFillEl.style.width = `${(primary.hp / primary.maxHp) * 100}%`
    encHpTextEl.textContent = `棱镜稳定度 ${primary.hp} / ${primary.maxHp}`
    encWaveTextEl.textContent =
      sim.zone === 2 && sim.courtyardWave > 0 ? `终演庭 第 ${sim.courtyardWave} / 2 浪` : `区域 0${primary.zone + 1}`
  } else {
    encCard.hidden = true
  }

  chainStatEl.textContent = `×${Math.max(sim.player.chain, sim.stats.bestChain)}`
  breakStatEl.textContent = String(sim.stats.breaks)
  parryStatEl.textContent = String(sim.stats.parries)
  leafStatEl.textContent = `${sim.stats.leaves}/${sim.stats.totalLeaves}`
  defeatStatEl.textContent = `${sim.stats.defeated}/${sim.stats.totalSpirits}`
}

function handleKeyDown(e: KeyboardEvent): void {
  if (WATCH_CODES.has(e.code)) e.preventDefault()
  if (e.repeat) return

  if (e.code === 'Escape' || e.code === 'KeyH') {
    if (summaryDialog.open) return
    if (helpDialog.open) {
      helpDialog.close()
      paused = false
    } else {
      paused = true
      clearInputs()
      helpDialog.showModal()
    }
    return
  }

  if (paused) return

  held.add(e.code)
  if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') pendingJump = true
  else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX') pendingDash = true
  else if (e.code === 'KeyJ') pendingAttack = true
  else if (e.code === 'KeyK') pendingWatch = true
  else if (e.code === 'KeyE') pendingInteract = true
  else if (e.code === 'Digit1') pendingSeason = 'spring'
  else if (e.code === 'Digit2') pendingSeason = 'summer'
  else if (e.code === 'Digit3') pendingSeason = 'autumn'
  else if (e.code === 'Digit4') pendingSeason = 'winter'
  else if (e.code === 'KeyR' || e.code === 'KeyQ') pendingCycleSeason = true
  else if (e.code === 'Tab') {
    sim.style = sim.style === 0 ? 1 : 0
    showToast(`已切换手感：${MOVEMENT_PROFILES[sim.style].name}`, 1.4)
  } else if (e.code === 'KeyB') {
    respawnAtSafePoint(sim, 'retry')
    showToast('已回到当前区域安全点', 1.4)
  } else if (e.code === 'KeyM') {
    sfx.muted = !sfx.muted
    showToast(sfx.muted ? '已静音' : '已开启音效', 1.2)
  }
}

function handleKeyUp(e: KeyboardEvent): void {
  held.delete(e.code)
}

window.addEventListener('keydown', handleKeyDown)
window.addEventListener('keyup', handleKeyUp)
window.addEventListener('blur', clearInputs)
window.addEventListener('resize', () => renderer.resize())

canvas.addEventListener('pointerdown', (e) => {
  if (paused) return
  if (e.button === 2) pendingCycleSeason = true
  else pendingAttack = true
})
canvas.addEventListener('contextmenu', (e) => e.preventDefault())

seasonButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const s = btn.dataset.season as SeasonId | undefined
    if (s) pendingSeason = s
  })
})
feelBtn.addEventListener('click', () => {
  sim.style = sim.style === 0 ? 1 : 0
  showToast(`已切换手感：${MOVEMENT_PROFILES[sim.style].name}`, 1.4)
})
soundBtn.addEventListener('click', () => {
  sfx.muted = !sfx.muted
  showToast(sfx.muted ? '已静音' : '已开启音效', 1.2)
})
helpBtn.addEventListener('click', () => {
  paused = true
  clearInputs()
  helpDialog.showModal()
})
resetBtn.addEventListener('click', resetLevel)
resumeBtn.addEventListener('click', () => {
  helpDialog.close()
  paused = false
})
restartHelpBtn.addEventListener('click', resetLevel)
replayBtn.addEventListener('click', resetLevel)
continueBtn.addEventListener('click', () => {
  summaryDialog.close()
  paused = false
})
helpDialog.addEventListener('cancel', () => {
  paused = false
})

document.querySelectorAll<HTMLButtonElement>('#touch button').forEach((btn) => {
  const code = btn.dataset.key
  if (!code) return
  const down = (e: PointerEvent) => {
    e.preventDefault()
    if (paused) return
    held.add(code)
    if (code === 'Space') pendingJump = true
    if (code === 'ShiftLeft') pendingDash = true
    if (code === 'KeyJ') pendingAttack = true
    if (code === 'KeyR') pendingCycleSeason = true
    if (code === 'KeyK') pendingWatch = true
  }
  const up = (e: PointerEvent) => {
    e.preventDefault()
    held.delete(code)
  }
  btn.addEventListener('pointerdown', down)
  btn.addEventListener('pointerup', up)
  btn.addEventListener('pointercancel', up)
  btn.addEventListener('pointerleave', up)
})

function buildInput(): CombatInput {
  const axis = (Number(held.has('KeyD') || held.has('ArrowRight')) -
    Number(held.has('KeyA') || held.has('ArrowLeft'))) as -1 | 0 | 1
  const up = held.has('KeyW') || held.has('ArrowUp')
  const down = held.has('KeyS') || held.has('ArrowDown')
  const holdJump = held.has('Space') || held.has('KeyW') || held.has('ArrowUp')
  const inp: CombatInput = {
    axis,
    up,
    down,
    holdJump,
    pressJump: pendingJump,
    pressDash: pendingDash,
    pressAttack: pendingAttack,
    pressWatch: pendingWatch,
    pressInteract: pendingInteract,
    season: pendingSeason,
    cycleSeason: pendingCycleSeason,
  }
  pendingJump = false
  pendingDash = false
  pendingAttack = false
  pendingWatch = false
  pendingInteract = false
  pendingSeason = undefined
  pendingCycleSeason = false
  return inp
}

function tick(now: number): void {
  const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000))
  lastTime = now

  if (toastTimer > 0) {
    toastTimer -= rawDt
    if (toastTimer <= 0) toastEl.classList.remove('show')
  }

  if (!paused) {
    accumulator += rawDt
    while (accumulator + 1e-10 >= COURSE_STEP) {
      accumulator -= COURSE_STEP
      stepPrismCombatSim(sim, buildInput(), COURSE_STEP)
    }
    const events = renderer.consumeEvents(sim)
    playEventsSound(events)
    renderer.update(sim, rawDt)
    syncHud()
  }

  renderer.render(sim, held.has('KeyS') || held.has('ArrowDown'))
  requestAnimationFrame(tick)
}

window.__prismDebug = () => ({
  zone: sim.zone,
  hp: sim.player.hp,
  defeated: sim.stats.defeated,
  totalSpirits: sim.stats.totalSpirits,
  leaves: sim.stats.leaves,
  totalLeaves: sim.stats.totalLeaves,
  courtyardWave: sim.courtyardWave,
  terminalUnlocked: sim.terminalUnlocked,
  completed: sim.completed,
  season: sim.season,
  player: {
    x: Number(sim.player.x.toFixed(1)),
    y: Number(sim.player.y.toFixed(1)),
    airDash: sim.player.airDash,
    onIce: sim.player.onIce,
    inUpdraft: sim.player.inUpdraft,
    inTailwind: sim.player.inTailwind,
  },
})

async function boot(): Promise<void> {
  try {
    const assetsRes = await fetch(resolveAsset('assets/world2d/assets2d.json'))
    if (!assetsRes.ok) throw new Error(`Failed to load assets2d.json (${assetsRes.status})`)
    const assets2d = (await assetsRes.json()) as PrismAssets2D
    const atlasUrl = resolveAsset('assets/enemies/prism-petal-spirit-atlas.png')
    await renderer.init(assets2d, atlasUrl)
    renderer.resize()
    renderer.snapSeason(sim.season)
    renderer.snapCamera(sim)
    syncHud()
    loadEl.classList.add('done')
    showToast('已接入第一关四季机制 · 按 4 切「冬」滑过冻溪交战折光花灵', 3.0)
    lastTime = performance.now()
    requestAnimationFrame(tick)
  } catch (err) {
    loadEl.querySelector('span')!.textContent = `加载失败：${err instanceof Error ? err.message : String(err)}`
  }
}

void boot()
