import type { WhiteTideRuntimeInfo } from '../../world3d/whitetide-stage.ts'
import type { DeskScene } from './desk-scene.ts'
import type { TowerStage } from './tower-stage.ts'
import type { BellTower } from './tower.ts'
import { chapterStage, towerGuide, type Guide, type HintSignal } from './guide.ts'
import { WINDS, WIND_NAMES, type Wind } from './progress.ts'

export const el = <T extends HTMLElement = HTMLElement>(selector: string): T => {
  const item = document.querySelector<T>(selector)
  if (!item) throw new Error('Missing chapter element ' + selector)
  return item
}

// The white veil belongs only to the dive, never the post-ambush avatar.
export function diveVeilOpacity(dive: number, full: boolean): string {
  if (full || dive <= 0.79) return '0'
  return ((dive - 0.79) / 0.21 * 0.8).toFixed(2)
}

function label(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value
}


export type ItemPickupId = 'watch' | 'eraser' | 'magnet_b' | 'magnet_c' | 'blueprint' | 'handoff_remote'

interface ItemCardSpec {
  readonly kicker: string
  readonly title: string
  readonly desc: string
  readonly svg: string
}

const ITEM_CARDS: Record<ItemPickupId, ItemCardSpec> = {
  watch: {
    kicker: '获得关键道具 · TIMEPIECE',
    title: '手表',
    desc: 'K 或右键回溯脆风铃与金边相纸',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="15" fill="rgba(249,216,156,.14)" stroke="#f9d89c"/><circle cx="24" cy="26" r="11.5" stroke="#89ebeb" stroke-dasharray="1.5 3.5"/><path d="M20 7h8M24 7v4M24 26l6-6M24 26l8 3" stroke="#fff8e6"/><path d="M10 15a16 16 0 0 1 8-5" stroke="#89ebeb"/><path d="M10 10v5h5" stroke="#89ebeb"/></svg>',
  },
  eraser: {
    kicker: '获得道具 · STUDIO ERASER',
    title: '双色绘图橡皮',
    desc: '左键或 WASD 涂擦，Tab 切换废稿',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(-24 24 24)"><rect x="7" y="16" width="34" height="16" rx="4" fill="#faf5e8" stroke="#f9d89c"/><rect x="7" y="16" width="21" height="16" rx="3" fill="#1d4d8f" stroke="#89ebeb"/><rect x="7" y="21" width="21" height="6" fill="#faf5e8" stroke="none"/><rect x="26" y="16" width="3.5" height="16" fill="#e5bd6c" stroke="none"/><path d="M35 34l3 2M39 32l2 3" stroke="#89ebeb"/></g></svg>',
  },
  magnet_b: {
    kicker: '磁铁就位 · SLOT B',
    title: '马蹄磁铁 · B 槽就位',
    desc: '低层铁铃已对齐，可连斩登台',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 10h7v16a5 5 0 0 0 10 0V10h7v16a12 12 0 0 1-24 0Z" fill="rgba(232,110,126,.22)" stroke="#ff9aa8"/><path d="M12 17h7M29 17h7" stroke="#fff8e6"/><path d="M18 6c3-2 9-2 12 0" stroke="#89ebeb"/></svg>',
  },
  magnet_c: {
    kicker: '磁铁就位 · SLOT C',
    title: '马蹄磁铁 · C 槽就位',
    desc: '高层铁铃已对齐，可连斩登台',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 10h7v16a5 5 0 0 0 10 0V10h7v16a12 12 0 0 1-24 0Z" fill="rgba(137,235,235,.22)" stroke="#89ebeb"/><path d="M12 17h7M29 17h7" stroke="#fff8e6"/><path d="M16 6c4-3 12-3 16 0" stroke="#f9d89c"/></svg>',
  },
  blueprint: {
    kicker: '获得道具 · BLUEPRINT',
    title: '轮廓蓝图',
    desc: '回到桌面相机旁，按 E 投射蓝图',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="10" width="30" height="28" rx="4" fill="rgba(137,235,235,.16)" stroke="#89ebeb"/><path d="M15 31h18M19 31V21l5-5 5 5v10M24 16v-3M14 16h6" stroke="#fff8e6"/><circle cx="33" cy="17" r="2.2" fill="#f9d89c" stroke="none"/></svg>',
  },
  handoff_remote: {
    kicker: '第一关继承 · CONTINUITY',
    title: '四季空调遥控器已带入',
    desc: '按 1–4 切换四季风场',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="15" y="7" width="18" height="34" rx="5" fill="rgba(255,248,230,.12)" stroke="#f9d89c"/><circle cx="24" cy="16" r="4" stroke="#89ebeb"/><circle cx="20" cy="26" r="1.8" fill="#ffc0ce" stroke="none"/><circle cx="28" cy="26" r="1.8" fill="#95f6ed" stroke="none"/><circle cx="20" cy="33" r="1.8" fill="#ffcf77" stroke="none"/><circle cx="28" cy="33" r="1.8" fill="#b4dcff" stroke="none"/></svg>',
  },
}

const deskKeys = [['WASD', '移动'], ['空格', '跳跃'], ['E', '交互'], ['K', '回溯'], ['拖动', '视角']]
const fullKeys = [['WASD', '漫游'], ['Shift', '小跑'], ['E', '挥手'], ['B', '表情'], ['G', '模型']]
const towerKeys = [['A D', '移动'], ['空格', '单跳'], ['J', '挥杖'], ['Shift', '空冲'], ['K', '回溯']]
const icons = ['#dfebfa', '#ffc0ce', '#95f6ed', '#ffcf77', '#b4dcff']
const icon = (id: string) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'

// 提示升级只看当前提示组：换 beat 但同组时保留 dwell / stuck / manual。
export class GuideRuntime {
  private group = ''
  private dwell = 0
  private stuck = 0
  private manual = 0
  private lastRecoveries = 0
  private lastThuds = 0
  private lastTried = false
  private lastSlot = ''
  private lastLiftPhase = ''
  private liftRode = false
  private lastJumps = 0
  private climbAir = false

  signal(group: string): HintSignal | undefined {
    if (group !== this.group) return undefined
    return { dwell: this.dwell, stuck: this.stuck, manual: this.manual }
  }

  request(current: Guide): boolean {
    if (!current.tiered || current.tier >= 2) return false
    this.manual = Math.min(2, Math.max(current.tier + 1, this.manual + 1))
    return true
  }

  reset(): void {
    this.group = ''
    this.dwell = 0
    this.stuck = 0
    this.manual = 0
    this.lastRecoveries = 0
    this.lastThuds = 0
    this.lastTried = false
    this.lastSlot = ''
    this.lastLiftPhase = ''
    this.liftRode = false
    this.lastJumps = 0
    this.climbAir = false
  }

  update(dt: number, raw: Guide, scene: DeskScene, tower: BellTower): void {
    const changed = raw.group !== this.group
    if (changed) {
      this.group = raw.group
      this.dwell = 0
      this.stuck = 0
      this.manual = 0
      this.climbAir = false
    }
    const d = scene.desk
    const p = scene.progress

    const recoveries = d.recoveries
    if (!changed && recoveries > this.lastRecoveries) this.stuck += recoveries - this.lastRecoveries
    this.lastRecoveries = recoveries

    const thuds = tower.sketchThuds
    if (!changed && thuds > this.lastThuds) this.stuck += thuds - this.lastThuds
    this.lastThuds = thuds

    const tried = p.triedUnalignedIron
    if (!changed && tried && !this.lastTried) this.stuck++
    this.lastTried = tried

    const slot = p.slot
    if (changed || slot !== this.lastSlot) {
      if (raw.key === 'desk-magnet-upper' && slot === 'slot_b') this.stuck++
      this.lastSlot = slot
    }

    const lift = d.field.lift
    const phase = lift.phase
    if (phase !== this.lastLiftPhase) {
      if (!changed && raw.group === 'lift') {
        if (phase === 'hold' && this.lastLiftPhase === 'reverse' && !d.onLift) this.stuck++
        if (phase === 'landed' && this.liftRode) {
          if (d.onGround && (d.platform === 'cabinet' || d.platform === 'pad')) this.stuck++
          this.liftRode = false
        }
      }
      if (raw.group === 'lift' && phase === 'hold' && d.onLift) this.liftRode = true
      if (d.platform === 'ruler' || d.platform === 'clip' || d.platform === 'shelf') this.liftRode = false
      this.lastLiftPhase = phase
    }

    if (raw.key === 'climb-watch') {
      if (!changed && d.jumps > this.lastJumps) this.climbAir = true
      if (this.climbAir && d.onGround) {
        this.climbAir = false
        if (d.platform === 'desk' || d.platform === 'cabinet' || d.platform === 'pad') this.stuck++
      }
    } else {
      this.climbAir = false
    }
    this.lastJumps = d.jumps

    if (raw.tiered) this.dwell += dt
  }
}

export class HUD {
  private readonly scene: DeskScene
  private readonly stage: TowerStage
  private readonly place = el('#place')
  private readonly task = el('#objective')
  private readonly hint = el('#hint')
  private readonly ticks = Array.from(document.querySelectorAll('#steps i'))
  private readonly pin = el('#pin')
  private readonly pinText = el('#pin span')
  private readonly wind = el('#wind')
  private readonly windName = el('#windName')
  private readonly modeBar = el('#modeBar')
  private readonly pack = el('#pack')
  private readonly watch = el('#packWatch')
  private readonly magnet = el('#packSlot')
  private readonly power = el('#packPower')
  private readonly action = el<HTMLButtonElement>('#action')
  private readonly returnAction = el<HTMLButtonElement>('#returnAction')
  private readonly actionText = el('#action span')
  private readonly actionKey = el('#action kbd')
  private readonly keys = el('#keys')
  private readonly keyB = el('#retry')
  private readonly keyT = el('#avatar')
  private readonly right = el('#rightKeys')
  private readonly dash = el('#dash')
  private readonly toast = el('#toast')
  private readonly itemPopup = el('#itemPopup')
  private readonly itemPopupArt = el('#itemPopupArt')
  private readonly itemPopupKicker = el('#itemPopupKicker')
  private readonly itemPopupTitle = el('#itemPopupTitle')
  private readonly itemPopupDesc = el('#itemPopupDesc')
  private readonly itemPopupBar = el('#itemPopupBar')
  private itemPopupTimer = 0
  private readonly echoBanner = el('#echoBanner')
  private readonly stats = el('#stats')
  private readonly print = el('#printing')
  private readonly progress = el<HTMLProgressElement>('#printing progress')
  private readonly veil = el('#veil')
  private readonly play = el('#play')
  private expiry = 0
  private last = ''
  private lastMode = ''
  private modeButtons: HTMLButtonElement[] = []
  private lastHud = -1
  private lastNow = 0
  private lastGuide: Guide | null = null
  private readonly runtime = new GuideRuntime()
  private readonly signalFor = (group: string) => this.runtime.signal(group)
  private readonly hintRow = document.createElement('div')
  private readonly hintPips = document.createElement('span')
  private readonly hintBtn = document.createElement('button')
  private readonly pips: HTMLElement[] = []
  perf = false
  key = ''
  printing = false

  constructor(scene: DeskScene, tower: TowerStage, setWind: (w: Wind) => void) {
    this.scene = scene
    this.stage = tower
    this.modeButtons = WINDS.map((wind, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.title = i + '　' + WIND_NAMES[wind]
      b.setAttribute('aria-label', b.title)
      b.innerHTML = icon(wind) + i
      b.style.setProperty('--season', icons[i]!)
      b.onclick = () => { b.blur(); setWind(wind) }
      this.modeBar.append(b)
      return b
    })
    this.right.setAttribute('aria-label', '快捷键')
    this.hintRow.className = 'hint-row'
    this.hintRow.hidden = true
    this.hintPips.className = 'hint-pips'
    for (let i = 0; i < 3; i++) {
      const pip = document.createElement('i')
      this.hintPips.append(pip)
      this.pips.push(pip)
    }
    this.hintBtn.type = 'button'
    this.hintBtn.id = 'hintBtn'
    this.hintBtn.title = '显示下一级提示 · N'
    this.hintBtn.setAttribute('aria-label', '显示下一级提示')
    this.hintBtn.innerHTML = '<kbd>N</kbd><span>提示</span>'
    this.hintBtn.addEventListener('click', () => {
      this.hintBtn.blur()
      if (this.lastGuide) this.runtime.request(this.lastGuide)
    })
    this.hintRow.append(this.hintPips, this.hintBtn)
    el('#steps').before(this.hintRow)
    this.scene.setGuideSignal(this.signalFor)
    window.addEventListener('keydown', event => {
      if (event.code !== 'KeyN' || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (this.play.hidden || this.play.classList.contains('dim')) return
      const menu = document.querySelector<HTMLDialogElement>('#menu')
      if (menu?.open || !this.lastGuide || !this.runtime.request(this.lastGuide)) return
      event.preventDefault()
    })
  }

  say(text: string) {
    this.hideItemPickup()
    this.toast.textContent = text
    this.expiry = performance.now() + 2550
  }

  resetGuide() {
    this.runtime.reset()
    this.lastGuide = null
    this.lastNow = 0
    this.last = ''
  }

  hideItemPickup() {
    window.clearTimeout(this.itemPopupTimer)
    if (this.itemPopup.hidden) return
    this.itemPopup.hidden = true
    this.itemPopupBar.getAnimations().forEach(animation => animation.cancel())
  }

  showItemPickup(id: ItemPickupId, subtitleOverride?: string) {
    const spec = ITEM_CARDS[id]
    this.hideItemPickup()
    this.toast.textContent = ''
    this.expiry = 0
    this.itemPopupArt.innerHTML = spec.svg
    this.itemPopupKicker.textContent = spec.kicker
    this.itemPopupTitle.textContent = spec.title
    this.itemPopupDesc.textContent = subtitleOverride ?? spec.desc
    const durationMs = 1800
    this.itemPopup.hidden = false
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.itemPopupBar.animate({ transform: ['scaleX(1)', 'scaleX(0)'] }, durationMs)
    }
    this.itemPopupTimer = window.setTimeout(() => this.hideItemPickup(), durationMs)
  }

  setEchoBanner(text: string) {
    this.echoBanner.hidden = !text
    if (text) label(this.echoBanner, text)
  }

  printStatus(s: { active: boolean; progress: number; label: string }) {
    this.printing = s.active
    this.print.hidden = !s.active
    if (s.active) {
      const pct = Math.round(s.progress * 100)
      label(el('#printing span'), s.label)
      label(el('#printing b'), pct + '%')
      this.progress.value = pct
    }
  }

  showPerf(info: WhiteTideRuntimeInfo, paper: boolean, fps?: number) {
    this.stats.hidden = !this.perf || this.printing
    if (this.stats.hidden) return
    const g = info.gpu
    const canvas = this.stage.renderer.canvas
    const aa = g.quality === 1 ? '边缘抗锯齿' : g.quality === 2 ? 'MSAA ' + g.msaaSamples + '×' : '直接渲染'
    const rate = fps ?? (paper ? 0 : g.fps)
    const timing = rate ? rate + ' FPS　' + (1000 / rate).toFixed(1) + ' ms' : '采样中'
    label(this.stats, paper
      ? `${timing}　·　回声钟塔\n${canvas.width} × ${canvas.height}　·　120 Hz 物理步长\n3D 已暂停　·　画面 ${this.stage.frames}`
      : `${timing}　·　${g.rendererShort}\n${g.physicalSize.join(' × ')}　${Math.round(g.resolutionScale * 100)}%　AO ${g.aoTaps}　${aa}\nDraw ${g.drawCalls}　△ ${Math.round(g.triangles / 1000)}k　阴影 ${g.shadowPasses}/${g.actorShadowPasses}\n${info.avatarMode === 'ep6-full' ? 'EP6 · ' + info.ep6Tier : 'Q · ' + info.activeAnim + ' · ' + info.boneCount + ' 骨'}　·　${info.paletteName}`)
  }

  private prompt(paper: boolean, full: boolean) {
    const d = this.scene.desk, t = this.stage.tower
    let key = 'E', line = ''
    this.returnAction.hidden = true
    if (paper) {
      const action = t.interaction
      if (t.canRewindGlass) {
        key = 'K'
        line = '回溯脆风铃'
        this.returnAction.hidden = action !== 'return'
      } else if (action === 'terminal') line = '打印回接纸台'
      else if (action === 'return') line = '打印回相片桌'
      else if (action === 'first' || action === 'second') line = '接通磁吸 · ' + t.node!.label
      else if (action === 'unlit') {
        key = 'B'
        line = '回起跳台补击铁铃'
      }
    } else if (!full) {
      if (this.scene.erasing) {
        line = '收起橡皮擦'
      } else {
        const action = d.nearby()
        if (d.onLift && d.field.lift.canRewind && d.progress.wind === 'autumn' && d.progress.watch) {
          key = 'K'
          line = '回溯脚下的相纸'
        } else if (d.onLift && d.field.lift.phase === 'hold' && !d.progress.frozen) {
          key = '4'
          line = '定格相纸'
        } else if (action === 'watch') {
          line = '拾取手表'
        } else if (action === 'eraser') {
          line = '拿起橡皮擦涂擦'
        } else if (action === 'magnet') {
          line = '推动马蹄磁铁'
        } else if (action === 'enter') {
          line = d.progress.mounted ? '进入回声钟塔' : '自拍贴旁入画'
        } else if (action === 'collect') {
          line = '取下轮廓蓝图'
        } else if (action === 'project') {
          line = '投射轮廓蓝图'
        }
      }
    }
    this.action.hidden = !line
    this.key = line ? key : ''
    if (line) {
      label(this.actionKey, key)
      label(this.actionText, line)
    }
  }

  private movePin() {
    const pin = this.scene.marker
    const w = innerWidth, h = innerHeight
    let x = w * (1 + pin.x) / 2, y = h * (1 - pin.y) / 2
    if (pin.behind) { x = w - x; y = h + 40 }
    if (!isFinite(x) || !isFinite(y)) return
    const compact = w <= 870 || h <= 545
    const minY = w <= 680 ? 208 : x < (compact ? 290 : 396) ? (compact ? 131 : 177)
      : Math.abs(x - w / 2) < 200 || x > w - 275 ? (compact ? 109 : 148) : 62
    const tx = Math.min(w - 77, Math.max(77, x))
    const pinTop = w <= 680 && h <= 450 ? 178 : Math.min(h * 0.42, minY)
    const ty = Math.min(h - 96, Math.max(pinTop, y))
    const cut = tx !== x || ty !== y
    this.pin.classList.toggle('edge', cut)
    if (cut) this.pin.style.setProperty('--dir', Math.atan2(y - ty, x - tx) + 'rad')
    const transform = `translate3d(${Math.round(tx)}px,${Math.round(ty)}px,0) translate(-50%,-100%)`
    if (transform !== this.pin.style.transform) this.pin.style.transform = transform
  }

  update(now: number, paper: boolean, full: boolean, busy: boolean, force = false) {
    const dt = this.lastNow ? Math.min(0.25, Math.max(0, (now - this.lastNow) / 1000)) : 0
    this.lastNow = now
    const fade = (!paper && busy) || !!this.scene.echo
    this.play.classList.toggle('dim', fade)
    const opacity = diveVeilOpacity(this.scene.dive, full)
    if (this.veil.style.opacity !== opacity) this.veil.style.opacity = opacity
    if (fade) return
    const erasing = !paper && !full && this.scene.erasing
    if (!full && !erasing) {
      const raw = paper ? towerGuide(this.stage.tower) : this.scene.resolveGuide()
      this.runtime.update(dt, raw, this.scene, this.stage.tower)
    }
    if (!this.pin.hidden) this.movePin()
    if (this.expiry && now >= this.expiry) { this.expiry = 0; this.toast.textContent = '' }
    if (!force && now - this.lastHud < 55) return
    this.lastHud = now
    const d = this.scene.desk, p = this.scene.progress
    const mode = full ? 'full' : paper ? 'paper' : 'desk'
    if (mode !== this.lastMode || force) {
      this.lastMode = mode
      this.keys.innerHTML = (full ? fullKeys : paper ? towerKeys : deskKeys).map(([k, v]) => `<span><kbd>${k}</kbd>${v}</span>`).join('')
      this.keyB.hidden = full
      // Hide full-size avatar toggle during active puzzle play; only allow post-ambush clear.
      this.keyT.hidden = paper || (!p.projected && !full)
      this.keyT.innerHTML = full ? '<kbd>T</kbd>回桌' : '<kbd>T</kbd>等身'
      this.wind.hidden = full
      this.pack.hidden = full
      this.dash.hidden = !paper
      document.body.classList.toggle('paper', paper)
      el('[data-key="KeyJ"]').hidden = !paper
      el('[data-key="KeyW"]').hidden = paper
      el('[data-key="Space"]').hidden = full
      el('[data-key="KeyK"]').hidden = full
      label(el('[data-key="ShiftLeft"]'), paper ? '冲刺' : '跑')
    }
    this.wind.hidden = full || erasing
    const zIdx = this.scene.eraserZone
    const activeErasePct = Math.round(p.eraseRatios[zIdx] * 100)
    const stage = chapterStage(p)
    const guide: Guide = full
      ? { key: 'full', group: 'full', tiered: false, tier: 0, part: stage, title: '等身漫游', hint: '按 T 回到相片桌。' }
      : erasing
        ? {
            key: 'erasing-' + zIdx, group: 'erasing', tiered: false, tier: 0, part: stage,
            title: `橡皮擦涂擦 · ${zIdx === 0 ? '废稿 I' : '废稿 II'} ${activeErasePct}%`,
            hint: p.sketchErased || p.sketch2Erased
              ? '按住左键或 WASD 继续涂擦，完成后自动收起。'
              : '按住左键或 WASD 来回涂擦。Tab 切换废稿，擦净后自动切换。',
          }
        : paper ? towerGuide(this.stage.tower, this.signalFor) : this.scene.guide
    this.lastGuide = guide
    const displayHint = guide.hint
    const showClue = guide.tier === 2

    const place = full ? '白潮客厅' : paper ? '回声钟塔' : erasing ? '桌面画片 · 涂擦' : d.atCabinet ? '墙边档案柜' : d.crossing ? '浮光纸桥' : '白潮相片桌'
    const state = [place, guide.key, guide.tiered, guide.tier, guide.title, displayHint, showClue, !!guide.pin, guide.label, p.watch, p.remote, p.slot, p.wind, p.level, p.mounted, p.sketchErased, p.sketch2Erased, zIdx, Math.round(p.eraseRatios[zIdx] * 20), p.collected, p.projected].join('|')
    if (state !== this.last) {
      this.last = state
      label(this.place, place)
      label(this.task, guide.title)
      label(this.hint, displayHint)
      this.hint.classList.toggle('clue', showClue)
      this.hint.dataset.tier = String(guide.tier)
      this.hintRow.hidden = !guide.tiered
      this.pips.forEach((pip, i) => pip.classList.toggle('on', i <= guide.tier))
      this.hintBtn.disabled = guide.tier >= 2
      this.ticks.forEach((tick, i) => tick.classList.toggle('lit', i < guide.part))
      this.pin.hidden = !guide.pin
      if (guide.pin) { label(this.pinText, guide.label ?? '目标'); this.movePin() }
      this.watch.hidden = !p.watch
      this.magnet.hidden = p.slot === 'none'
      this.power.hidden = !p.mounted
      this.keyT.hidden = paper || (!p.projected && !full)
      label(el('#packSlot b'), p.slot.slice(-1).toUpperCase() + ' 槽')
      label(el('#packPower b'), '磁吸 ' + p.level + '/2')
      this.modeButtons.forEach((button, i) => {
        button.disabled = !p.remote || (paper && i === 0)
        button.setAttribute('aria-pressed', String(WINDS[i] === p.wind))
      })
      label(this.windName, p.remote ? WIND_NAMES[p.wind] : '空调待机')
    }
    if (paper) label(this.dash, this.stage.tower.sim.player.airDash ? '空冲就绪' : '空冲已用')
    this.prompt(paper, full)
  }
}
