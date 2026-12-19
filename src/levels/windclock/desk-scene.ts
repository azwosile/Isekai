import * as T from 'three'
import { Builder } from '../../../experiments/modern-room/forms.ts'
import { ARCHIVE } from '../../world3d/tabletop-anchors.ts'
import type { SoundKit } from '../../shared/audio/sound-kit.ts'
import type { WindProgress } from './progress.ts'
import { DeskWorld } from './desk.ts'
import { buildHardware } from './archive-props.ts'
import { PaperView } from './paper-view.ts'
import { deskGuide, type Guide } from './guide.ts'

const opening: Guide = {
  part: 1, title: '取回高处的轮廓蓝图', tip: '相纸那一头，能碰到这里的东西吗？',
  pin: { x: ARCHIVE.shelf.x, y: 2.16, z: ARCHIVE.shelf.z }, label: '轮廓蓝图',
}

export class DeskScene {
  readonly desk: DeskWorld
  readonly progress: WindProgress
  readonly sfx: SoundKit
  readonly moving = { watch: new Builder(), magnet: new Builder(), tiles: new Set<number>() }
  private props?: ReturnType<typeof buildHardware>
  private pages?: PaperView
  private live?: T.CanvasTexture
  private still?: T.CanvasTexture
  private tabletop?: T.ShaderMaterial
  private atWall = false
  private captured = false
  private prevRewinds = 0
  private prevRecovery = 0
  private flight = 0
  private rail = 0
  private intro = 1
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly viewPoint = new T.Vector3()
  private readonly v = new T.Vector3()
  readonly marker = { x: 0, y: 0, behind: false }
  readonly focus = new T.Vector3(0.18, 0.86, 7.46)
  cameraLocked = false
  cameraReset = false
  dive = 0
  rendered = 0

  constructor(progress: WindProgress, sfx: SoundKit) {
    this.progress = progress
    this.sfx = sfx
    this.desk = new DeskWorld(progress)
    for (const paper of this.desk.field.papers) this.moving.tiles.add(paper.tile)
  }

  mount(paint: T.Material, images: T.Texture, live: T.CanvasTexture, tabletop: T.ShaderMaterial, room: T.Group, decor: T.Group) {
    this.props = buildHardware(paint, this.moving.watch, this.moving.magnet)
    this.pages = new PaperView(this.desk.field, images, live)
    room.add(this.props.fixed)
    decor.add(this.props.moving, this.pages.group)
    this.live = live
    this.tabletop = tabletop
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 288
    this.still = new T.CanvasTexture(c)
    this.still.generateMipmaps = false
    this.still.minFilter = T.LinearFilter
    this.updateView(0)
  }

  // Only the focused exposure gets the 6/12 Hz canvas. Capture at handoff;
  // the other print costs no repaint, WebGL render target or second renderer.
  private focusPhoto(wall: boolean) {
    if (!this.live || !this.pages || !this.tabletop || !this.still) return
    if (wall === this.atWall && this.captured) return
    const c = this.still.image as HTMLCanvasElement
    if (this.live.image.width >= 500) {
      c.getContext('2d')!.drawImage(this.live.image, 0, 0, c.width, c.height)
      this.still.needsUpdate = true
      this.captured = true
    }
    this.atWall = wall
    this.tabletop.uniforms.map!.value = wall ? this.still : this.live
    this.pages.mat.uniforms.wall!.value = wall ? this.live : this.still
    if (wall) this.focus.copy(ARCHIVE.wall)
    else this.focus.set(0.18, 0.86, 7.46)
  }

  private notice(text: string) {
    this.progress.store.dispatch({ type: 'isekai:toast', text })
  }

  get guide() {
    return this.intro > 0.6 ? opening : deskGuide(this.desk)
  }

  interact() {
    const action = this.desk.nearby()
    if (action === 'remote') {
      this.progress.takeRemote()
      this.sfx.chime(1)
      this.notice('空调遥控器已配对，按数字键切换风力。')
    } else if (action === 'watch') {
      this.progress.takeWatch()
      this.sfx.chime(3)
      this.notice('手表停在 02:17。按 K 或右键回溯金边物品。')
    } else if (action === 'magnet') {
      const next = this.progress.push()
      this.rail = 1.65
      this.sfx.tone(220, 0.14, 'triangle', 0.06, this.progress.aligned ? 880 : 370)
      this.notice(next === 'slot_a' ? 'A 槽 · 两只铁铃挤得太近了。' :
        next === 'slot_c' ? 'C 槽 · 第一只铁铃离岸太远了。' : 'B 槽 · 两只铁铃对齐了。')
    } else if (action === 'enter') {
      // The 3D stage owns the shutter timing so the flash, photo flight and
      // chapter transition stay synchronized in one sequence.
    } else if (action === 'collect') {
      if (this.progress.takeBlueprint()) this.sfx.playPrintComplete()
    } else this.notice(deskGuide(this.desk).tip)
    return action
  }

  rewind() {
    if (!this.desk.rewind()) {
      this.notice(!this.progress.watch ? '先拾取桌上的金色手表。'
        : this.progress.wind !== 'autumn' ? '切到秋风，等金边相纸飘落。'
        : '站到金边相纸上，落地时再回溯。')
      return false
    }
    return true
  }

  updateView(dt: number) {
    const d = this.desk
    if (this.intro) {
      const moved = d.vel.x || d.vel.z || d.jumps || this.progress.remote || this.cameraLocked
      this.intro = moved || this.reducedMotion ? 0 : 1 - T.MathUtils.smoothstep(d.clock, 1.28, 2.53)
    }
    if (this.progress.wind === 'summer' && !this.progress.mounted) this.flight = 0.86
    else if (this.progress.wind !== 'summer') this.flight = 0
    else this.flight = Math.max(0, this.flight - dt)
    this.rail = Math.max(0, this.rail - dt)
    this.focusPhoto(this.flight > 0 || this.progress.mounted &&
      (d.pos.z < (this.atWall ? 6.13 : 5.86) || this.dive > 0))
    this.props?.update(d, dt)
    this.pages?.update(d)
    if (this.prevRewinds < d.rewinds) this.sfx.tone(1160, 0.83, 'sine', 0.07, 269)
    if (this.prevRecovery < d.recoveries) this.notice('风把你送回了落脚处。')
    this.prevRecovery = d.recoveries
    this.prevRewinds = d.rewinds
  }

  project(cam: T.PerspectiveCamera) {
    this.rendered++
    const target = this.guide.pin
    if (!target) return
    this.v.set(target.x, target.y + 0.075, target.z).project(cam)
    this.marker.x = this.v.x
    this.marker.y = this.v.y
    this.marker.behind = this.v.z > 1 || this.v.z < -1
  }

  // Keep the avatar centred near the wall, with a steeper angle over the
  // bridge and an unobstructed view of the two ledges above the archive.
  camera(eye: T.Vector3, look: T.Vector3, yaw: number, pitch: number, dist: number) {
    const p = this.desk.pos
    const wall = 1 - T.MathUtils.smoothstep(p.z, 4.84, 5.98)
    const approach = T.MathUtils.smoothstep(p.z, 4.95, 5.9) * (1 - T.MathUtils.smoothstep(p.z, 7.02, 7.52))
    const high = T.MathUtils.smoothstep(p.y, 1.01, 1.64)
    const level = this.progress.level === 2
    const pull = this.cameraLocked ? 0 : 1
    const view = pitch + (approach * 0.24 - wall * 0.19 + high * 0.16) * pull
    const length = dist * (1 + (approach * 0.28 + wall * (level ? 0.55 : 0.46)) * pull)
    const horizon = length * Math.cos(view)
    const tx = p.x - wall * (level ? 0.155 : -0.045)
    const ty = p.y + 0.13 + wall * (level ? 0.222 : 0.16) - high * 0.218
    const tz = p.z - 0.14 - approach * 0.115 + high * 0.097
    look.set(tx, ty, tz)
    eye.set(tx + Math.sin(yaw) * horizon, Math.min(2.736, ty + length * Math.sin(view)),
      Math.max(4.31, tz + Math.cos(yaw) * horizon))
    // The iron chimes live on a flat print behind the horse-shoe. Let the
    // player see them line up before panning to the flying wall exposure.
    if (pull && this.progress.watch && !level && !this.reducedMotion) {
      const near = (1 - T.MathUtils.smoothstep(Math.abs(p.x - 0.04), 0.56, 0.96)) *
        T.MathUtils.smoothstep(p.z, 6.48, 6.79) * (1 - T.MathUtils.smoothstep(p.z, 7.48, 7.92))
      const rail = near * (this.progress.aligned ? T.MathUtils.smoothstep(this.rail, 0, 0.64) : 1)
      look.lerp(this.viewPoint.set(0.09, 0.864, 7.22), rail)
      eye.lerp(this.viewPoint.set(0.09, 2.17, 8.045), rail)
    }
    if (pull && this.flight > 0 && !this.reducedMotion) {
      const t = T.MathUtils.smoothstep(this.flight, 0, 0.55) * T.MathUtils.smoothstep(p.z, 5.36, 6.39)
      look.lerp(this.viewPoint.set(0.51, 1.143, 6.29), t)
      eye.lerp(this.viewPoint.set(0.84, 1.82, 9.16), t)
    }
    if (pull && this.intro > 0) {
      // Establish the otherwise out-of-frame destination. Movement or an
      // interaction cuts the glide short and never blocks a control.
      look.lerp(this.viewPoint.set(-0.23, 1.145, 6.03), this.intro)
      eye.lerp(this.viewPoint.set(1.26, 1.59, 9.73), this.intro)
    }
    // Keep the suspended display lamps out of the lens on an overhead orbit.
    if (Math.abs(eye.z - 7.52) < 0.32 && Math.abs(eye.x) < 1.44) eye.y = Math.min(eye.y, 1.88)
  }

  reset() {
    this.desk.reset()
    this.cameraLocked = false
    this.cameraReset = false
    this.dive = this.flight = this.rail = 0
    this.intro = 0
    this.captured = false
    this.updateView(0)
  }
}
