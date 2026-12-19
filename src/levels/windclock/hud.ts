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
        line = d.progress.watch ? '回溯脆风铃' : '需要 02:17 手表'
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
          line = '拾取 02:17 手表'
        } else if (action === 'eraser') {
          line = '拿起橡皮擦涂擦'
        } else if (action === 'magnet') {
          line = '推动马蹄磁铁'
        } else if (action === 'enter') {
          line = d.progress.mounted ? '进入回声钟塔' : '自拍贴旁入画'
        } else if (action === 'collect') {
          line = '收下轮廓蓝图'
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
      // Hide full-size avatar toggle during active puzzle play; only allow post-clear.
      this.keyT.hidden = paper || (!p.collected && !full)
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
    if (!this.externalBanner) {
      if (erasing) {
        const pct = Math.round(this.scene.progress.eraseRatio * 100)
        this.echoBanner.hidden = false
        label(this.echoBanner, `橡皮擦涂擦 · ${pct}% · 按住鼠标左键或 WASD 在草稿墙上来回擦除（E / Esc 退出）`)
      } else {
        this.echoBanner.hidden = true
      }
    }
    const guide: Guide = full
      ? { key: 'full', part: 6, title: '等身漫游', tip: '按 T 回到相片桌。' }
      : erasing
        ? {
            key: 'erasing',
            part: 3,
            title: `橡皮擦涂擦 · ${Math.round(p.eraseRatio * 100)}%`,
            tip: '按住鼠标左键在画片上的铅笔草稿来回涂擦（或按 WASD 移动橡皮擦）。',
          }
        : paper ? towerGuide(this.stage.tower) : this.scene.guide

    if (guide.key !== this.dwellKey) {
      this.dwellKey = guide.key
      this.dwellSince = now
    }
    const showClue = Boolean(guide.clue && (now - this.dwellSince >= CLUE_DELAY_MS || d.recoveries >= 2))
    const displayHint = showClue && guide.clue ? guide.clue : guide.tip

    const place = full ? '白潮客厅' : paper ? '回声钟塔' : erasing ? '桌面画片 · 涂擦' : d.atCabinet ? '墙边档案柜' : d.crossing ? '浮光纸桥' : '白潮相片桌'
    const state = [place, guide.title, displayHint, showClue, !!guide.pin, guide.label, p.watch, p.remote, p.slot, p.wind, p.level, p.mounted, p.sketchErased, Math.round(p.eraseRatio * 20), p.collected].join('|')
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
      this.keyT.hidden = paper || (!p.collected && !full)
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
