import type { Frame, Viewport } from '../../bridge/runtime.ts'
import type { SoundKit } from '../../shared/audio/sound-kit.ts'
import { SeasonRenderer2D, type Assets2D } from '../../../experiments/season-ac-demo/renderer2d.ts'
import { COURSE_STEP, respawnAtCheckpoint, type SeasonId } from '../../world2d/season-course.ts'
import type { SketchIndex, WindProgress } from './progress.ts'
import { BellTower, TERMINAL } from './tower.ts'
import { drawTower } from './tower-art.ts'

export class TowerStage {
  readonly renderer: SeasonRenderer2D
  readonly ready: Promise<void>
  readonly progress: WindProgress
  readonly sound: SoundKit
  tower: BellTower
  private prismAtlas: HTMLImageElement | null = null
  private active = false
  private loaded = false
  private held = new Set<string>()
  private jump = false
  private dash = false
  private slash = false
  private remainder = 0
  private height = 0
  private preview = true
  private down = false
  private disposed = false
  private prevShatters = 0
  private prevSketchThuds = 0
  private prevShieldClanks = 0
  previews = 0
  frames = 0

  constructor(canvas: HTMLCanvasElement, progress: WindProgress, sound: SoundKit, art: string | SeasonRenderer2D['art'], prismUrl?: string) {
    this.renderer = new SeasonRenderer2D(canvas)
    this.progress = progress
    this.sound = sound
    this.tower = new BellTower(progress)

    const loadPrism = prismUrl
      ? new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image()
          img.onload = () => resolve(img)
          img.onerror = () => resolve(null)
          img.src = prismUrl
        })
      : Promise.resolve(null)

    this.ready = Promise.all([
      typeof art === 'string' ? fetch(art).then(async (res) => {
        if (!res.ok) throw new Error('四季图集载入失败')
        await this.renderer.init(await res.json() as Assets2D)
      }) : this.renderer.useArt(art),
      loadPrism,
    ]).then(([, img]) => {
      if (this.disposed) return
      this.prismAtlas = img
      this.loaded = true
      this.compact()
      this.photo(0, false)
    })
  }

  private compact() {
    this.renderer.resize(512, 288, 1)
    this.renderer.snapSeason(this.tower.sim.season)
    this.renderer.cam = this.renderer.lift = this.height = 0
  }

  private drawCourse = (ctx: CanvasRenderingContext2D) => {
    const r = this.renderer
    drawTower(ctx, this.tower, r.clock, r.cam, r.width, this.preview, this.prismAtlas)
  }

  private draw(hideActor: boolean) {
    this.renderer.render(this.tower.sim, this.down, {
      hideActor, hideTerminalBadge: true, terminal: TERMINAL, drawCourse: this.drawCourse,
    })
  }

  photo(dt: number, printing: boolean, focusSketch: false | SketchIndex = false) {
    if (!this.loaded || this.disposed || this.active) return false
    this.tower.sync(dt)
    this.preview = true
    const r = this.renderer
    r.update(this.tower.sim, dt)
    if (focusSketch === 0) {
      // Frame Terrace 1 + Architectural Sketch Draft #1 (x = 1690) right inside the scrub guide
      r.cam = 760
      r.lift = 200
    } else if (focusSketch === 1) {
      // Frame Terrace 5 + Architectural Sketch Draft #2 (x = 6055) right inside the scrub guide
      r.cam = 5240
      r.lift = 1320
    } else if (printing) {
      r.cam = 5760
      r.lift = 1320
    } else if (this.progress.sawUpperIronGap && this.progress.level < 2) {
      // Show Upper Iron Gap (Fe 3 / Fe 4) live on the tabletop photo when tuning C slot!
      r.cam = 4720
      r.lift = 1140
    } else {
      r.cam = 0
      r.lift = 0
    }
    this.draw(true)
    this.previews++
    return true
  }

  private notice(text: string) {
    this.progress.store.dispatch({ type: 'isekai:toast', text })
  }

  interact(): 'first' | 'second' | 'terminal' | 'return' | null {
    if (!this.active) return null
    const a = this.tower.interact()
    if (a === 'terminal' || a === 'return') return a
    if (a === 'unlit') this.notice('回路还缺一次击铃，按 B 回到上一个石台。')
    if (a === 'first' || a === 'second') {
      this.sound.chime(a === 'first' ? 3 : 5)
      this.sound.tone(220, 0.5, 'triangle', 0.06, 880)
      return a
    }
    return null
  }

  rewind() {
    if (!this.active) return
    if (!this.progress.watch) {
      this.notice('碎片无法倒流——桌上的手表或许有用。')
      return
    }
    if (this.tower.rewind()) {
      this.sound.tone(1220, 0.42, 'triangle', 0.065, 255)
    } else this.notice('靠近散落的金色铃片，再转动手表。')
  }

  key(code: string, down: boolean) {
    if (!down) { this.held.delete(code); return }
    if (!this.active || this.held.has(code)) return
    this.held.add(code)
    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') this.jump = true
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX') this.dash = true
    if (code === 'KeyJ') this.slash = true
    if (code === 'KeyK') this.rewind()
    if (code === 'KeyB') this.tower.retry()
  }

  season(s: SeasonId) {
    if (this.active) this.tower.setSeason(s)
  }

  clear() {
    this.held.clear()
    this.down = this.jump = this.dash = this.slash = false
    this.remainder = 0
  }

  reset() {
    this.clear()
    this.tower = new BellTower(this.progress)
    this.prevShatters = this.prevSketchThuds = this.prevShieldClanks = 0
    this.compact()
    this.renderer.resetEffects()
    this.renderer.flash = this.renderer.shake = 0
  }

  enter() {
    this.clear()
    this.active = true
    this.preview = false
    this.progress.markVisitedTower()
    this.tower.sync(0, true)
    respawnAtCheckpoint(this.tower.sim, 'manual')
    this.tower.sim.events.length = 0
    const sim = this.tower.sim
    this.renderer.snapCamera(sim)
    this.renderer.snapSeason(sim.season)
    this.height = this.renderer.lift = Math.max(0, 568 - sim.player.y)
    this.draw(false)
  }

  exit() {
    this.active = false
    this.clear()
    this.tower.clearTransient()
    this.compact()
  }

  resize({ width, height, dpr }: Viewport) {
    if (!this.loaded) return
    this.renderer.resize(width, height, dpr)
  }

  update({ dt }: Frame) {
    if (!this.loaded || !this.active || this.disposed) return
    const sim = this.tower.sim
    const k = this.held
    const axis = (Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'))) as -1 | 0 | 1
    this.down = k.has('KeyS') || k.has('ArrowDown')
    this.remainder += dt
    while (this.remainder + 1e-10 >= COURSE_STEP) {
      this.remainder -= COURSE_STEP
      this.tower.step({
        axis, down: this.down, holdJump: k.has('Space') || k.has('KeyW') || k.has('ArrowUp'),
        holdAttack: k.has('KeyJ'), pressJump: this.jump, pressAttack: this.slash, pressDash: this.dash,
      })
      this.jump = this.slash = this.dash = false
    }
    const r = this.renderer
    if (this.tower.combatEffects.length) {
      for (const fx of this.tower.combatEffects) {
        r.shake = Math.max(r.shake, fx.shake)
        r.flash = Math.max(r.flash, fx.flash)
        if (fx.sfx === 'slash') this.sound.hitImpact(false)
        else if (fx.sfx === 'shatter') this.sound.hitImpact(true)
        else if (fx.sfx === 'parry' || fx.sfx === 'break') this.sound.parry()
        else if (fx.sfx === 'frost') this.sound.frostShatter()
        else if (fx.sfx === 'clank') this.sound.shieldClank()
      }
      this.tower.combatEffects.length = 0
    }
    if (this.tower.shatteredCount > this.prevShatters) {
      this.prevShatters = this.tower.shatteredCount
      this.sound.shatter()
      if (!this.progress.watch) {
        this.notice('脆风铃碎裂了——也许桌上的手表能让它倒流。')
      }
    }
    if (this.tower.sketchThuds > this.prevSketchThuds) {
      this.prevSketchThuds = this.tower.sketchThuds
      this.notice('剑锋划不动废稿线稿——退到左侧接纸口回相片桌，用橡皮擦擦掉它。')
    }
    if (this.tower.shieldClanks > this.prevShieldClanks) {
      this.prevShieldClanks = this.tower.shieldClanks
      this.notice('折光护盾挡住了攻击——按 4 切冬风冻盾，或在它蓄力/发瓣时用 J 破招弹反。')
    }
    if (sim.events.length) {
      for (const e of r.consumeEvents(sim)) {
        if (e.type === 'bellHit') this.sound.chime(e.chain + 1)
        if (e.type === 'budBounce') this.sound.bounce()
        if (e.type === 'guardShatter') this.sound.shatter()
        if (e.type === 'dash') this.sound.tone(600, 0.13, 'sine', 0.045, 172)
        if (e.type === 'respawn') {
          r.snapCamera(sim)
          this.height = Math.max(0, 568 - sim.player.y)
          if (e.reason !== 'manual') {
            this.notice(
              e.reason === 'thorns' ? '按 4 用积雪盖住荆棘。'
              : e.reason === 'icicle' ? '按 2 用夏风融化垂冰。'
              : !this.progress.aligned && sim.checkpoint.ground.id === 0 ? '两只铁铃隔得太远，回左侧接纸口看看桌面磁铁吧。'
              : !this.progress.upperAligned && sim.checkpoint.ground.id === 4 ? '高层铁铃没对齐，回接纸口把桌面磁铁拨到别的槽位试试。'
              : '已回到最近的石台。',
            )
          }
        }
      }
    }
    r.update(sim, dt)
    const y = sim.player.y
    const target = Math.max(0, 562 - y)
    this.height += (target - this.height) * (1 - Math.exp(-dt * (target > this.height ? 6.3 : 8.4)))
    r.lift = Math.max(0, 248 - y, Math.min(736 - y, this.height))
    r.cam = Math.min(r.cam, 7380 - r.width)
    this.draw(false)
    this.frames++
  }

  dispose() {
    this.disposed = true
    this.clear()
  }
}
