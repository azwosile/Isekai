import type { WhiteTideRuntimeInfo } from '../../world3d/whitetide-stage.ts'
import type { DeskScene } from './desk-scene.ts'
import type { TowerStage } from './tower-stage.ts'
import { towerGuide, type Guide } from './guide.ts'
import { WINDS, WIND_NAMES, type Wind } from './progress.ts'

export const el = <T extends HTMLElement = HTMLElement>(selector: string): T => {
  const item = document.querySelector<T>(selector)
  if (!item) throw new Error('Missing chapter element ' + selector)
  return item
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
    kicker: '?????? ? TIMEPIECE',
    title: '??',
    desc: '? K ?????????????????????????',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="15" fill="rgba(249,216,156,.14)" stroke="#f9d89c"/><circle cx="24" cy="26" r="11.5" stroke="#89ebeb" stroke-dasharray="1.5 3.5"/><path d="M20 7h8M24 7v4M24 26l6-6M24 26l8 3" stroke="#fff8e6"/><path d="M10 15a16 16 0 0 1 8-5" stroke="#89ebeb"/><path d="M10 10v5h5" stroke="#89ebeb"/></svg>',
  },
  eraser: {
    kicker: '???? ? STUDIO ERASER',
    title: '??????',
    desc: '????? WASD ???????????????? Tab ??????',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(-24 24 24)"><rect x="7" y="16" width="34" height="16" rx="4" fill="#faf5e8" stroke="#f9d89c"/><rect x="7" y="16" width="21" height="16" rx="3" fill="#1d4d8f" stroke="#89ebeb"/><rect x="7" y="21" width="21" height="6" fill="#faf5e8" stroke="none"/><rect x="26" y="16" width="3.5" height="16" fill="#e5bd6c" stroke="none"/><path d="M35 34l3 2M39 32l2 3" stroke="#89ebeb"/></g></svg>',
  },
  magnet_b: {
    kicker: '???? ? SLOT B',
    title: '???? ? B ???',
    desc: '????????????????????????????',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 10h7v16a5 5 0 0 0 10 0V10h7v16a12 12 0 0 1-24 0Z" fill="rgba(232,110,126,.22)" stroke="#ff9aa8"/><path d="M12 17h7M29 17h7" stroke="#fff8e6"/><path d="M18 6c3-2 9-2 12 0" stroke="#89ebeb"/></svg>',
  },
  magnet_c: {
    kicker: '???? ? SLOT C',
    title: '???? ? C ???',
    desc: '???????????????????????????',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 10h7v16a5 5 0 0 0 10 0V10h7v16a12 12 0 0 1-24 0Z" fill="rgba(137,235,235,.22)" stroke="#89ebeb"/><path d="M12 17h7M29 17h7" stroke="#fff8e6"/><path d="M16 6c4-3 12-3 16 0" stroke="#f9d89c"/></svg>',
  },
  blueprint: {
    kicker: '???? ? BLUEPRINT',
    title: '????',
    desc: '????????????? E ????????????????',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="10" width="30" height="28" rx="4" fill="rgba(137,235,235,.16)" stroke="#89ebeb"/><path d="M15 31h18M19 31V21l5-5 5 5v10M24 16v-3M14 16h6" stroke="#fff8e6"/><circle cx="33" cy="17" r="2.2" fill="#f9d89c" stroke="none"/></svg>',
  },
  handoff_remote: {
    kicker: '????? ? CONTINUITY',
    title: '??????????',
    desc: '?????????????????? 1-4 ????????????',
    svg: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="15" y="7" width="18" height="34" rx="5" fill="rgba(255,248,230,.12)" stroke="#f9d89c"/><circle cx="24" cy="16" r="4" stroke="#89ebeb"/><circle cx="20" cy="26" r="1.8" fill="#ffc0ce" stroke="none"/><circle cx="28" cy="26" r="1.8" fill="#95f6ed" stroke="none"/><circle cx="20" cy="33" r="1.8" fill="#ffcf77" stroke="none"/><circle cx="28" cy="33" r="1.8" fill="#b4dcff" stroke="none"/></svg>',
  },
}

const CLUE_DELAY_MS = 12_000
const deskKeys = [['WASD', '移动'], ['空格', '跳跃'], ['E', '交互'], ['K', '回溯'], ['拖动', '视角']]
const fullKeys = [['WASD', '漫游'], ['Shift', '小跑'], ['E', '挥手'], ['B', '表情'], ['G', '模型']]
const towerKeys = [['A D', '移动'], ['空格', '单跳'], ['J', '挥斩'], ['Shift', '空冲'], ['K', '回溯']]
const icons = ['#dfebfa', '#ffc0ce', '#95f6ed', '#ffcf77', '#b4dcff']
const icon = (id: string) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'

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
  private itemPopupHideTimer = 0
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
  private dwellKey = ''
  private dwellSince = 0
  private externalBanner = ''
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
  }

  say(text: string) {
    this.toast.textContent = text
    this.expiry = performance.now() + 2550
  }

  hideItemPickup() {
    window.clearTimeout(this.itemPopupTimer)
    window.clearTimeout(this.itemPopupHideTimer)
    if (this.itemPopup.hidden) return
    this.itemPopup.classList.remove('show')
    this.itemPopup.classList.add('leaving')
    this.itemPopupHideTimer = window.setTimeout(() => {
      this.itemPopup.hidden = true
      this.itemPopup.classList.remove('leaving')
    }, 340)
  }

  showItemPickup(id: ItemPickupId, subtitleOverride?: string) {
    const spec = ITEM_CARDS[id]
    window.clearTimeout(this.itemPopupTimer)
    window.clearTimeout(this.itemPopupHideTimer)
    this.itemPopupArt.innerHTML = spec.svg
    this.itemPopupKicker.textContent = spec.kicker
    this.itemPopupTitle.textContent = spec.title
    this.itemPopupDesc.textContent = subtitleOverride ?? spec.desc
    this.itemPopup.classList.remove('show', 'leaving')
    this.itemPopup.hidden = false
    this.itemPopupBar.style.transition = 'none'
    this.itemPopupBar.style.transform = 'scaleX(1)'
    void this.itemPopup.offsetWidth
    this.itemPopup.classList.add('show')
    const durationMs = 3900
    requestAnimationFrame(() => {
      this.itemPopupBar.style.transition = `transform ${durationMs}ms linear`
      this.itemPopupBar.style.transform = 'scaleX(0)'
    })
    this.itemPopupTimer = window.setTimeout(() => this.hideItemPickup(), durationMs)
  }

  setEchoBanner(text: string) {
    this.externalBanner = text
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

  showPerf(info: WhiteTideRuntimeInfo, paper: boolean) {
    this.stats.hidden = !this.perf || this.printing
    if (this.stats.hidden) return
    const g = info.gpu
    label(this.stats, paper
      ? `CANVAS 2D  /  120 Hz 固定步长\n3D 已暂停　·　绘制计数 ${this.scene.rendered}\n回声钟塔　·　画面 ${this.stage.frames}`
      : `${g.fps} FPS　${g.frameMs} ms　·　${g.rendererShort}\n${g.physicalSize.join(' × ')}　${Math.round(g.resolutionScale * 100)}%　AO ${g.aoTaps}　MSAA ${g.msaaSamples}×\nDraw ${g.drawCalls}　△ ${Math.round(g.triangles / 1000)}k　阴影 ${g.shadowPasses}/${g.actorShadowPasses}\n${info.avatarMode === 'ep6-full' ? 'EP6 · ' + info.ep6Tier : 'Q · ' + info.activeAnim + ' · ' + info.boneCount + ' 骨'}　·　${info.paletteName}`)
  }

  private prompt(paper: boolean, full: boolean) {
    const d = this.scene.desk, t = this.stage.tower
    let key = 'E', line = ''
    if (paper) {
      if (t.nearGate) line = '打印回接纸台'
      else if (t.nearReturn) line = '打印回相片桌'
      else if (t.node) line = '接通磁吸 · ' + t.node.label
      else if (t.nearestGlass()) {
        key = 'K'
        line = d.progress.watch ? '回溯脆风铃' : '需先拾取手表'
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
    const ty = Math.min(h - 96, Math.max(Math.min(h * 0.42, minY), y))
    const cut = tx !== x || ty !== y
    this.pin.classList.toggle('edge', cut)
    if (cut) this.pin.style.setProperty('--dir', Math.atan2(y - ty, x - tx) + 'rad')
    const transform = `translate3d(${Math.round(tx)}px,${Math.round(ty)}px,0) translate(-50%,-100%)`
    if (transform !== this.pin.style.transform) this.pin.style.transform = transform
  }

  update(now: number, paper: boolean, full: boolean, busy: boolean, force = false) {
    const fade = (!paper && busy) || !!this.scene.echo
    this.play.classList.toggle('dim', fade)
    const opacity = this.scene.dive > 0.79 ? ((this.scene.dive - 0.79) / 0.21 * 0.8).toFixed(2) : '0'
    if (this.veil.style.opacity !== opacity) this.veil.style.opacity = opacity
    if (fade) return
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
    const erasing = !paper && !full && this.scene.erasing
    this.wind.hidden = full || erasing
    const zIdx = this.scene.eraserZone
    const activeErasePct = Math.round(p.eraseRatios[zIdx] * 100)
    if (!this.externalBanner) {
      if (erasing) {
        const zName = zIdx === 0 ? '一层废稿 I' : '五层废稿 II'
        this.echoBanner.hidden = false
        label(this.echoBanner, `橡皮擦涂擦（${zName} · ${activeErasePct}%）· 按住左键或 WASD 擦除 · Tab 切换区域 · E / Esc 退出`)
      } else {
        this.echoBanner.hidden = true
      }
    }
    const guide: Guide = full
      ? { key: 'full', part: 6, title: '等身漫游', tip: '按 T 回到相片桌。' }
      : erasing
        ? {
            key: 'erasing-' + zIdx,
            part: 3,
            title: `橡皮擦涂擦 · ${zIdx === 0 ? '废稿 I' : '废稿 II'} ${activeErasePct}%`,
            tip: '按住鼠标左键或 WASD 在废稿线稿上来回涂擦（按 Tab 可切换另一处废稿）。',
          }
        : paper ? towerGuide(this.stage.tower) : this.scene.guide

    if (guide.key !== this.dwellKey) {
      this.dwellKey = guide.key
      this.dwellSince = now
    }
    const showClue = Boolean(guide.clue && (now - this.dwellSince >= CLUE_DELAY_MS || d.recoveries >= 2))
    const displayHint = showClue && guide.clue ? guide.clue : guide.tip

    const place = full ? '白潮客厅' : paper ? '回声钟塔' : erasing ? '桌面画片 · 涂擦' : d.atCabinet ? '墙边档案柜' : d.crossing ? '浮光纸桥' : '白潮相片桌'
    const state = [place, guide.title, displayHint, showClue, !!guide.pin, guide.label, p.watch, p.remote, p.slot, p.wind, p.level, p.mounted, p.sketchErased, p.sketch2Erased, zIdx, Math.round(p.eraseRatios[zIdx] * 20), p.collected, p.projected].join('|')
    if (state !== this.last) {
      this.last = state
      label(this.place, place)
      label(this.task, guide.title)
      label(this.hint, displayHint)
      this.hint.classList.toggle('clue', showClue)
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
