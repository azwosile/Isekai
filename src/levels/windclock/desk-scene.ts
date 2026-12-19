import * as T from 'three'
import { Builder } from '../../../experiments/modern-room/forms.ts'
import { ARCHIVE } from '../../world3d/tabletop-anchors.ts'
import type { SoundKit } from '../../shared/audio/sound-kit.ts'
import type { Slot, WindProgress } from './progress.ts'
import { DeskWorld } from './desk.ts'
import { buildHardware } from './archive-props.ts'
import { PaperView } from './paper-view.ts'
import { deskGuide, type Guide } from './guide.ts'

const opening: Guide = {
  key: 'intro',
  part: 1,
  title: '找回房角大打印机缺失的蓝图',
  tip: '大型打印机缺一块轮廓蓝图——它正高高挂在北墙软木板顶上。',
  pin: { x: ARCHIVE.shelf.x, y: 2.16, z: ARCHIVE.shelf.z },
  label: '轮廓蓝图',
}

export interface EchoCutaway {
  readonly level: 1 | 2
  elapsed: number
  readonly duration: number
}

// Scrub bounds projected onto HERO_PHOTO (x: -0.26..0.62, z: 7.18..7.72)
// where Terrace 1's Sketch Wall (world x = 1568, cam = 640 -> u = 0.58) lands at x ≈ 0.25, z ≈ 7.47.
const SCRUB_ZONE = { minX: 0.11, maxX: 0.43, minZ: 7.28, maxZ: 7.66 } as const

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
  private rail = 0
  private intro = 1
  private introClock = 0
  private finale = 0
  private eraseExitTimer = 0
  private rubSoundCooldown = 0
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly viewPoint = new T.Vector3()
  private readonly auxPoint = new T.Vector3()
  private readonly v = new T.Vector3()
  readonly marker = { x: 0, y: 0, behind: false }
  readonly focus = new T.Vector3(0.18, 0.86, 7.46)
  readonly eraserPos = { x: 0.26, z: 7.47 }
  erasing = false
  echo: EchoCutaway | null = null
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
    if (this.intro > 0.35) return opening
    const g = deskGuide(this.desk)
    return this.rail > 0 || this.erasing ? { ...g, pin: undefined } : g
  }

  startEcho(level: 1 | 2) {
    this.echo = { level, elapsed: 0, duration: this.reducedMotion ? 0.85 : 1.48 }
  }

  stopEcho() {
    this.echo = null
  }

  startErasing(): boolean {
    if (this.progress.sketchErased) {
      this.notice('画中的铅笔草稿墙已经擦净了。')
      return false
    }
    this.erasing = true
    this.eraseExitTimer = 0
    this.eraserPos.x = 0.26
    this.eraserPos.z = 7.47
    this.sfx.tone(420, 0.11, 'sine', 0.05, 580)
    return true
  }

  stopErasing(): void {
    if (!this.erasing) return
    this.erasing = false
    this.eraseExitTimer = 0
  }

  /**
   * Moves the 3D rubber eraser across the giant tabletop 2D photo and scrubs away
   * the cross-hatched Sketch Wall strokes live (`0 -> 1`).
   */
  scrubEraserTo(worldX: number, worldZ: number, dt: number): boolean {
    if (!this.erasing) return false
    const nx = T.MathUtils.clamp(worldX, -0.24, 0.60)
    const nz = T.MathUtils.clamp(worldZ, 7.20, 7.70)
    const dist = Math.hypot(nx - this.eraserPos.x, nz - this.eraserPos.z)
    this.eraserPos.x = nx
    this.eraserPos.z = nz
    if (dist < 0.0025 || this.progress.sketchErased) return false

    const overSketch =
      nx >= SCRUB_ZONE.minX && nx <= SCRUB_ZONE.maxX &&
      nz >= SCRUB_ZONE.minZ && nz <= SCRUB_ZONE.maxZ
    if (!overSketch) return false

    if (this.rubSoundCooldown <= 0) {
      this.sfx.rub()
      this.rubSoundCooldown = 0.11
    }
    const completed = this.progress.scrubErase(dist * 0.96)
    if (completed) {
      this.sfx.playPrintComplete()
      this.notice('铅笔草稿墙已擦净 · 画中通往春风花苞的道路已打通！')
      this.eraseExitTimer = 0.56
      return true
    }
    return false
  }

  stepEraserKeys(dx: number, dz: number, dt: number): void {
    if (!this.erasing || (!dx && !dz)) return
    const speed = 0.78
    this.scrubEraserTo(this.eraserPos.x + dx * speed * dt, this.eraserPos.z + dz * speed * dt, dt)
  }

  selectMagnetSlot(slot: Slot): boolean {
    if (this.progress.level >= 1 || slot === 'none') return false
    const next = this.progress.setSlot(slot)
    this.rail = 1.65
    this.sfx.tone(220, 0.14, 'triangle', 0.06, this.progress.aligned ? 880 : 370)
    this.notice(next === 'slot_a' ? '磁铁移至 A 槽。'
      : next === 'slot_c' ? '磁铁移至 C 槽。'
      : '磁铁移至 B 槽 · 桌上画片的跳点弧线接通了。')
    return true
  }

  interact() {
    if (this.erasing) {
      this.stopErasing()
      return null
    }
    const action = this.desk.nearby()
    if (action === 'watch') {
      this.progress.takeWatch()
      this.sfx.chime(3)
      this.notice('已拾取停在 02:17 的手表：按 K 或右键回溯金边物品。')
    } else if (action === 'magnet') {
      const next = this.progress.push()
      this.rail = 1.65
      this.sfx.tone(220, 0.14, 'triangle', 0.06, this.progress.aligned ? 880 : 370)
      this.notice(next === 'slot_a' ? '磁铁移至 A 槽。'
        : next === 'slot_c' ? '磁铁移至 C 槽。'
        : '磁铁移至 B 槽 · 桌上画片的跳点弧线接通了。')
    } else if (action === 'eraser') {
      this.startErasing()
    } else if (action === 'enter') {
      // Handled by whitetide-stage.ts (selfie-entry wall sequence on 1st mount,
      // snappy direct dive on subsequent re-entries).
    } else if (action === 'collect') {
      if (this.progress.takeBlueprint()) {
        this.finale = 0.001
        this.sfx.playPrintComplete()
      }
    } else {
      this.notice(deskGuide(this.desk).tip)
    }
    return action
  }

  rewind() {
    if (this.erasing) return false
    if (!this.desk.rewind()) {
      this.notice(!this.progress.watch ? '先登上书堆台取回 02:17 手表。'
        : this.progress.wind !== 'autumn' ? '切到秋风，先让高夹上的金边相纸飘落到柜面。'
        : '站到落地的金边相纸上，再按 K 回溯。')
      return false
    }
    return true
  }

  updateView(dt: number) {
    const d = this.desk
    if (this.intro > 0) {
      const moved = d.vel.x || d.vel.z || d.jumps || this.progress.wind !== 'off' || this.cameraLocked || this.erasing
      this.introClock += dt
      this.intro = moved || this.reducedMotion ? 0 : 1 - T.MathUtils.smoothstep(this.introClock, 1.9, 3.3)
    }
    if (this.finale > 0) this.finale = Math.min(2.5, this.finale + dt)
    this.rail = Math.max(0, this.rail - dt)
    this.rubSoundCooldown = Math.max(0, this.rubSoundCooldown - dt)
    if (this.eraseExitTimer > 0) {
      this.eraseExitTimer = Math.max(0, this.eraseExitTimer - dt)
      if (this.eraseExitTimer === 0) this.erasing = false
    }
    // Keep live 2D canvas on the desktop photo whenever scrubbing or before the wall photo mounts.
    this.focusPhoto(
      !this.erasing &&
      this.progress.mounted &&
      (d.pos.z < (this.atWall ? 6.13 : 5.86) || this.dive > 0 || !!this.echo),
    )
    this.props?.update(d, dt, this.echo?.level ?? 0, this.erasing, this.eraserPos)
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

  camera(eye: T.Vector3, look: T.Vector3, yaw: number, pitch: number, dist: number) {
    // Interactive Rubber Eraser drafting-table overhead view focused squarely on the tabletop 2D photo.
    if (this.erasing) {
      eye.set(0.22, 1.56, 7.72)
      look.set(0.22, 0.862, 7.46)
      return
    }

    // 2D -> 3D Reality Echo cutaway: directly frame the rising wall iron ruler or binder clip.
    if (this.echo) {
      const t = T.MathUtils.smoothstep(this.echo.elapsed, 0, this.echo.duration)
      if (this.echo.level === 1) {
        eye.set(0.24 - 0.16 * t, 1.30 + 0.18 * t, 6.24 - 0.12 * t)
        look.set(-0.28, 1.16 + 0.34 * t, 4.55)
      } else {
        eye.set(-0.18 - 0.20 * t, 1.44 + 0.22 * t, 6.36 - 0.10 * t)
        look.set(-0.76, 1.24 + 0.44 * t, 4.55)
      }
      return
    }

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

    // Overhead view when adjusting the desk magnet so the tabletop 2D preview is crystal clear.
    if (pull && this.progress.level === 0 && !this.reducedMotion) {
      const near = (1 - T.MathUtils.smoothstep(Math.abs(p.x - 0.04), 0.56, 0.96)) *
        T.MathUtils.smoothstep(p.z, 6.48, 6.79) * (1 - T.MathUtils.smoothstep(p.z, 7.48, 7.92))
      const wantRail = this.progress.visitedTower || this.progress.slot !== 'none'
      const rail = wantRail ? near * (this.progress.aligned ? T.MathUtils.smoothstep(this.rail, 0, 0.64) : 1) : 0
      look.lerp(this.viewPoint.set(0.09, 0.864, 7.22), rail)
      eye.lerp(this.viewPoint.set(0.09, 2.17, 8.045), rail)
    }

    // Finale: smoothly frame the blueprint shelf and the linked northwest giant 3D printer.
    if (this.finale > 0 && !this.reducedMotion) {
      const k = T.MathUtils.smoothstep(this.finale, 0, 1.05)
      look.lerp(this.viewPoint.set(-1.78, 1.72, 4.62), k)
      eye.lerp(this.auxPoint.set(-0.92, 2.08, 7.48), k)
    }

    // Opening establish shot: northwest giant 3D printer (missing blueprint) -> high blueprint shelf -> desk.
    if (pull && this.intro > 0) {
      const pan = T.MathUtils.smoothstep(this.introClock, 0.25, 1.65)
      this.viewPoint.set(T.MathUtils.lerp(-2.22, -0.95, pan), T.MathUtils.lerp(1.52, 1.72, pan), 4.65)
      this.auxPoint.set(T.MathUtils.lerp(-1.12, 0.42, pan), T.MathUtils.lerp(1.62, 1.56, pan), T.MathUtils.lerp(7.08, 8.35, pan))
      look.lerp(this.viewPoint, this.intro)
      eye.lerp(this.auxPoint, this.intro)
    }

    if (Math.abs(eye.z - 7.52) < 0.32 && Math.abs(eye.x) < 1.44) eye.y = Math.min(eye.y, 1.88)
  }

  reset() {
    this.desk.reset()
    this.cameraLocked = false
    this.cameraReset = false
    this.dive = this.rail = this.finale = 0
    this.intro = 0
    this.introClock = 0
    this.erasing = false
    this.eraseExitTimer = 0
    this.rubSoundCooldown = 0
    this.eraserPos.x = 0.26
    this.eraserPos.z = 7.47
    this.echo = null
    this.captured = false
    this.updateView(0)
  }
}
