import * as T from 'three'
import { detectHardwareGpu } from '../../world3d/gpu-ao.ts'
import { resolvePassageAsset, type PassageAssetResolver } from './assets.ts'
import { loadHero, type Hero } from './actor.ts'
import { loadRoom, type Studio } from './room.ts'
import { course, type Course } from './course.ts'
import { miniPrinter } from './print.ts'
import { v, contact } from './passage/workshop.ts'
import { layer } from './passage/emulsion.ts'
import { instant, matTop, filmWidth, roll, knock } from './passage/instant.ts'
import { overlays } from './passage/effects.ts'
import {
  arrival,
  flash,
  escape,
  fall,
  feed,
  flatten,
  smooth as S,
  lerp,
  clamp,
  startX,
  meetX,
  WIDTH,
  ground,
} from './passage/paper.ts'

const { sin, cos, PI } = Math
const ratio = 16 / 9, viewTime = 2.146
const scale = filmWidth / WIDTH
const sideSize = 700
const footprint = 0.022
const cutoutY = 1.82
const sideDepth = 1.98

function liveTex(canvas: HTMLCanvasElement) {
  const tex = new T.CanvasTexture(canvas)
  tex.generateMipmaps = false
  tex.minFilter = tex.magFilter = T.LinearFilter
  return tex
}

export interface Seam {
  x: number
  step: number
  weight: number
  travel: number
}

export interface InitStageOptions {
  readonly resolveAsset?: PassageAssetResolver
  readonly renderer?: T.WebGLRenderer
  readonly studio?: Studio
  readonly actor?: Hero
  readonly game?: Course
  readonly skipPrime?: boolean
  readonly balancedEdgeAA?: boolean
  readonly maxFilmDpr?: number
  readonly quality?: 0 | 1 | 2
}

export async function initStage(
  canvas: HTMLCanvasElement,
  film: HTMLCanvasElement,
  level: HTMLCanvasElement,
  notify: (n: number) => void,
  options?: InitStageOptions,
) {
  const resolveAsset = options?.resolveAsset ?? resolvePassageAsset
  const renderer =
    options?.renderer ??
    new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    })
  renderer.setClearColor(0, 0)
  const gpu = detectHardwareGpu(renderer)
  const quality: 0 | 1 | 2 = options?.quality ?? gpu.recommendedQuality
  const cam = new T.PerspectiveCamera(38, ratio, 0.002, 220)
  const portraitCam = new T.PerspectiveCamera(43, ratio, 0.006, 220)
  const stillCam = new T.OrthographicCamera(-0.99, 0.99, cutoutY, cutoutY - sideDepth, 0.05, 10)
  stillCam.position.set(0, 0, 4)
  const ctx = film.getContext('2d')!
  let budget = gpu.isSoftware ? 720 : gpu.isIntegrated ? 1280 : 1920
  function resize() {
    const w = Math.min(
      budget,
      Math.max(640, Math.round(Math.min(innerWidth, innerHeight * ratio) * Math.min(devicePixelRatio, options?.maxFilmDpr ?? 1.5))),
    )
    const h = Math.round(w / ratio)
    if (canvas.width !== w || canvas.height !== h || film.width !== w || film.height !== h) {
      renderer.setSize(w, h, false)
      film.width = w
      film.height = h
    }
  }
  resize()
  notify(10)
  const [studio, actor, game] = await Promise.all([
    options?.studio ? Promise.resolve(options.studio) : loadRoom(renderer, quality, { resolveAsset, balancedEdgeAA: options?.balancedEdgeAA ?? false }),
    options?.actor ? Promise.resolve(options.actor) : loadHero({ resolveAsset }),
    options?.game ? Promise.resolve(options.game) : course(level, resolveAsset),
  ])
  notify(45)
  const { scene, frame, pos, point, local, dir } = studio
  const { hero } = actor
  const photoStage = new T.Scene()
  const shoot = () =>
    new T.WebGLRenderTarget(quality > 0 ? 1536 : 960, quality > 0 ? 864 : 540, { samples: quality > 0 ? 2 : 0 })
  const back = shoot(),
    portrait = shoot(),
    side = new T.WebGLRenderTarget(quality > 0 ? 896 : 640, quality > 0 ? 896 : 640, { samples: quality > 0 ? 2 : 0 })
  const live = liveTex(game.canvas)
  let liveWidth = game.canvas.width, liveHeight = game.canvas.height
  function refreshLivePhoto() {
    // WebGL2 texture storage is immutable. Reallocate on the next upload
    // when the playable course changed resolution between the two shots.
    if (game.canvas.width !== liveWidth || game.canvas.height !== liveHeight) {
      live.dispose()
      liveWidth = game.canvas.width
      liveHeight = game.canvas.height
    }
    live.needsUpdate = true
  }
  const prints = [back.texture, live, ...game.others.map(liveTex)].map((tex, i) =>
    layer(i, tex, portrait.texture, side.texture),
  )
  // The full-size course stays resident. Upload only the moving exposure rectangle.
  let scan: T.CanvasTexture | undefined
  const bounds = new T.Vector4()
  function setScanPatch(source: HTMLCanvasElement | null, left = 0, top = 0) {
    if (!source) {
      if (!scan) return
      prints[1]!.setScanPatch(null, bounds.set(0, 0, 0, 0))
      scan.dispose()
      scan = undefined
      return
    }
    scan ??= liveTex(source)
    scan.needsUpdate = true
    const { width, height } = game.canvas
    bounds.set(left / width, 1 - (top + source.height) / height, source.width / width, source.height / height)
    prints[1]!.setScanPatch(scan, bounds)
  }
  const unit = instant(frame, prints.map((p) => p.material))
  studio.registerSrgbBuiltins(frame)
  studio.registerAoUniform(actor.avatar.uniforms.uAoEnabled)
  const mini = await miniPrinter(studio, resolveAsset)
  studio.registerAoUniform(mini.shared.uAoEnabled)
  studio.registerSrgbBuiltins(studio.scene)
  // During overhead close-ups the opaque mat fills the frustum. Skip the
  // apartment, its shadow passes and screen-space AO, keeping the real paper,
  // lights and perspective. The normal studio path resumes before the FX rise.
  const tabletopLayer = 1
  frame.traverse(obj => obj.layers.enable(tabletopLayer))
  scene.traverse(obj => { if (obj instanceof T.Light) obj.layers.enable(tabletopLayer) })
  function drawTabletop() {
    const mask = cam.layers.mask
    cam.layers.set(tabletopLayer)
    try {
      renderer.render(scene, cam)
    } finally {
      cam.layers.mask = mask
    }
  }
  const origin = point(unit.center)
  const flashPose = unit.pose(flash, 0)
  const grip = local(flashPose.grip)
  const gripOther = local(flashPose.gripOther)
  const flashCamQuat = flashPose.camQuat.clone()
  grip.y -= footprint
  gripOther.y -= footprint
  const at = (x: number, y: number) => origin.clone().add(dir(v(x * scale, 0, (y - 540) * scale)))
  const anchor = pos(0, footprint, 0)
  const contactShadow = contact(frame, 0, 0.024, 0, 0.64, 0.348, 0.49)
  function mountRoom() {
    if (hero.parent !== scene) scene.add(hero)
    hero.visible = true
    hero.position.copy(anchor)
    hero.rotation.set(0, PI / 2, 0)
    contactShadow.visible = true
  }
  function hide() {
    hero.visible = false
    contactShadow.visible = false
  }
  function placeCutout() {
    if (hero.parent !== photoStage) photoStage.add(hero)
    hero.visible = true
    contactShadow.visible = false
  }
  function prepareIdleTable() {
    mini.update(0)
    unit.pose(0, 0)
    frame.visible = true
    unit.camera.visible = true
    contactShadow.visible = false
    ctx.clearRect(0, 0, film.width, film.height)
  }
  const top = v(0, 1, 0)
  function faceCamera(camera: T.PerspectiveCamera, eye: T.Vector3, target: T.Vector3, up = top, tilt = 0, fov = 38) {
    camera.position.copy(point(eye))
    camera.up.copy(dir(up))
    camera.lookAt(point(target))
    camera.rotateZ(tilt)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }
  function lens(t: number) {
    const focus = S(escape, escape + 0.491, t)
    const pull = S(8.143, flatten, t)
    const z = lerp(0.414 + 0.398 * focus, (1080 * sideDepth) / sideSize / (2 * Math.tan((43 * PI) / 360)), pull ** 1.45)
    const x = lerp(-0.024, -0.065, focus) * (1 - pull)
    const footAim = ((ground - 540) * sideDepth) / sideSize
    const center = v(0.019 * (1 - focus), lerp(1.501 - 0.073 * focus, footAim + footprint, pull), 0)
    const eye = v(x, center.y + lerp(0.033, 0.098, focus) * (1 - pull), z)
    const fov = (360 / PI) * Math.atan(lerp(0.297, 0.812 * Math.tan((43 * PI) / 360), focus) / Math.min(0.812, z))
    faceCamera(portraitCam, eye, center, top, 0.032 * (1 - pull), fov)
  }
  let frozen = false, lastLens = -10, lastPreview = -100
  let previewActor = false
  function portraitLayers(t: number) {
    const tt = t < escape ? flash : Math.min(flatten, t)
    lens(tt)
    const marker = tt <= escape ? 0 : tt
    if (lastLens !== marker) {
      hide()
      frame.visible = false
      const near = portraitCam.near
      portraitCam.near = Math.max(0.006, portraitCam.position.distanceTo(anchor.clone().setY(portraitCam.position.y)) - 0.083)
      portraitCam.updateProjectionMatrix()
      studio.draw(portraitCam, tt, back)
      portraitCam.near = near
      portraitCam.updateProjectionMatrix()
      frame.visible = true
      renderer.setRenderTarget(null)
      lastLens = marker
    }
    if (t < flatten && !(frozen && t < escape)) {
      placeCutout()
      actor.avatar.uniforms.uAoEnabled.value = 0
      hero.position.copy(anchor)
      actor.selfie(tt, grip, gripOther, flashCamQuat)
      hero.rotation.y = PI / 2
      renderer.setRenderTarget(portrait)
      renderer.render(photoStage, portraitCam)
      renderer.setRenderTarget(null)
      frozen = t < escape
    }
  }
  function sideView(t: number, seam: Seam) {
    placeCutout()
    actor.avatar.uniforms.uAoEnabled.value = 0
    hero.position.set(0, 0, 0)
    const backLook = S(0.02, 0.235, seam.travel) - S(0.285, 0.528, seam.travel)
    actor.profile(t, seam.step, seam.weight, backLook)
    renderer.setRenderTarget(side)
    renderer.render(photoStage, stillCam)
    renderer.setRenderTarget(null)
  }
  function cover(time: number) {
    mini.update(0)
    unit.pose(0, 0)
    frame.visible = true
    unit.camera.visible = true
    actor.idle(time)
    mountRoom()
    const k = sin(time * 0.23)
    faceCamera(cam, v(-0.244 + 0.042 * k, 1.51 + 0.014 * sin(time * 0.56), 1.72), v(-0.36, 1.307, 0.045), top, -0.026, 32)
    studio.draw(cam, time, null, hero)
    overlays(ctx, 0, cam, unit.cards[0]!.sheet, origin, scale, startX, 0, true)
  }
  function intro(t: number, seam: Seam) {
    mini.update(0)
    const travel = clamp(seam.travel)
    const pan = S(0.28, 1, travel)
    const blend = S(0.69, 0.98, travel)
    const x = t < arrival ? lerp(-960, startX, S(11.886, 12.908, t)) : lerp(seam.x, meetX, S(0.386, 0.82, travel))
    const size = t < flatten ? -1 : lerp(sideSize, 158, S(0.401, 0.824, travel))
    const pose = unit.pose(t, 0)
    const looking = t >= viewTime && t < flash
    unit.camera.visible = !looking
    if (t < flash) {
      const here = local(pose.grip)
      here.y -= footprint
      const hereOther = local(pose.gripOther)
      hereOther.y -= footprint
      actor.selfie(t, here, hereOther, pose.camQuat)
      mountRoom()
    } else hide()
    if (t >= feed) {
      portraitLayers(t)
      if (t >= flatten && blend < 1) sideView(t, seam)
      // Only the animated scenery is sampled at film cadence. Track the camera,
      // player and seam every frame, including the handoff to the 2D sprite.
      const actorInPhoto = blend > 0.001
      if (t >= 8.355 && (t < lastPreview || t - lastPreview >= 1 / 24 || previewActor !== actorInPhoto)) {
        previewActor = actorInPhoto
        game.preview(t, actorInPhoto)
        refreshLivePhoto()
        lastPreview = t
      }
      for (const p of prints) p.update(t, x, size, knock(t), blend)
    }
    if (looking) {
      lens(t)
      studio.draw(portraitCam, t, null, hero)
    } else {
      const macro = S(4.66, 6.581, t),
        up = S(0.36, 2.124, t),
        wide = S(flash, 3.53, t)
      const dolly = S(3.68, 4.71, t),
        lean = S(6.509, 7.805, t),
        out = S(7.93, 9.202, t)
      const raise = S(8.038, 10.8, t),
        together = S(10.864, 12.064, t)
      const axis = v(sin(roll), 0, cos(roll)),
        sideway = v(cos(roll), 0, -sin(roll))
      const target = v(-0.03, 1.208, 0.094)
      target
        .lerp(v(-0.042, 1.416, 0.092), up)
        .lerp(v(-0.03, 1.206, 0.094), wide)
        .lerp(v(-0.018, matTop + 0.052, 0.431), dolly)
      const locked = t < fall ? local(pose.print) : v(0.002, matTop + 0.058, 0.521)
      target.lerp(locked, macro).addScaledVector(axis, 0.009 * macro)
      const eye = v(-0.25, 1.657, 1.68)
      eye.lerp(v(-0.761, 1.661, 1.043), up)
      eye.lerp(v(-0.25, 1.657, 1.68), wide)
      eye.lerp(v(0.191, 1.384, 0.767), dolly)
      const relative = v(0, 0.228 - 0.014 * lean, 0)
        .addScaledVector(axis, 0.093 - 0.047 * lean)
        .addScaledVector(sideway, -0.018)
      eye.lerp(locked.clone().add(relative).addScaledVector(axis, 0.009), macro)
      const high = v(-0.002, matTop + 0.006, 0.545 + 0.09 * sin(PI * out))
      target.lerp(high, out)
      eye.lerp(high.clone().add(v(-0.077 * (1 - raise), 0.71, 0.152 * (1 - raise))), out)
      const probe = S(12.013, 13.244, t)
      const rest = S(14.5, 15.25, t)
      const cx = lerp(lerp(-94, -42, probe) + Math.min(0, x - startX) * 0.64 * S(12.72, 13.21, t), 960, pan)
      const cy = lerp(lerp(601, 538, probe) + 6 * rest, 540, pan)
      const span = lerp(lerp(4280, 1794, probe) + rest * 104, 1919, pan)
      const end = local(at(cx, cy))
      const alt = (span * scale) / (2 * cam.aspect * Math.tan((38 * PI) / 360))
      target.lerp(end, together)
      eye.lerp(end.clone().add(v(0, alt, 0)), together)
      const cameraUp = top
        .clone()
        .lerp(axis.clone().negate(), S(3.856, 5.53, t))
        .lerp(v(0, 0, -1), raise)
        .normalize()
      faceCamera(cam, eye, target, cameraUp, -0.032 * up * (1 - wide) + 0.009 * knock(t))
      if (t >= arrival) drawTabletop()
      else studio.draw(cam, t, null, t < flash ? hero : undefined)
    }
    overlays(ctx, t, cam, unit.cards[0]!.sheet, origin, scale, x, travel)
  }
  function print(t: number, chapterOutro = false, photoChanged = true) {
    ctx.clearRect(0, 0, film.width, film.height)
    hide()
    // Direct starts skip the selfie sequence that usually exposes the first print.
    if (chapterOutro && lastLens < 0) portraitLayers(flatten)
    unit.pose(18, 0)
    unit.camera.visible = true
    for (const p of prints) p.update(18, 222, 0, 0, 1, true)
    if (photoChanged) refreshLivePhoto()
    mini.update(t, chapterOutro)
    if (chapterOutro) {
      // The two loose Polaroids pivot on their far edges, independently of the print underfoot.
      for (const [i, delay] of [[2, 0], [3, 0.32]] as const) {
        const card = unit.cards[i]!
        const u = Math.max(0, t - 4.18 - delay)
        const pitch = S(0, 0.42, u) * (0.23 + 0.13 * sin(9*u)) * Math.exp(-0.92*u)
        card.sheet.rotation.x -= pitch
        card.sheet.position.y += 0.068 * sin(pitch)
        card.ao.material.opacity *= 1 - pitch * 1.9
      }
    }
    const k = S(0, 1.74, t)
    const center = local(mini.anchor)
    const target = center.clone().add(v(-0.062 * S(2.59, 4.21, t), 0.091 * k, 0))
    const startDist = filmWidth / (2 * ratio * Math.tan((38 * PI) / 360))
    const endTilt = 0.29 + 0.087 * S(2.64, 5, t)
    const r = lerp(startDist, 0.334 + 0.047 * S(1.815, 3.81, t), k)
    const a = k * (PI * 0.5 - endTilt)
    const angle = -0.45 + 0.305 * S(1.71, 5.56, t) + 0.061 * sin(t * 0.69)
    const eye = target.clone().add(v(r * sin(a) * sin(angle), r * cos(a), r * sin(a) * cos(angle)))
    const up = v(0, 0, -1).lerp(top, k).normalize()
    if (chapterOutro) {
      // Ease through a quarter orbit in studio coordinates. The last reverse shot
      // keeps the figurine and the high north-wall print on the same sightline.
      const arc = S(4.12, 7.05, t)
      const pitch = lerp(endTilt, 0.178, arc)
      const dist = lerp(r, 0.655, arc)
      const az = lerp(angle, -1.69, arc)
      target.x = center.x + lerp(target.x - center.x, -0.02, arc)
      target.y = center.y + lerp(0.091*k, 0.169, arc)
      target.z = center.z + 0.138*arc
      if (arc > 0) {
        eye.copy(center).add(v(
          (target.x - center.x) * (1 - arc) + dist * cos(pitch) * sin(az),
          lerp(0.091, 0, arc) + dist * sin(pitch),
          dist * cos(pitch) * cos(az),
        ))
      }
    }
    faceCamera(cam, eye, target, up)
    if (t < 0.47) drawTabletop()
    else studio.draw(cam, 19 + t)
  }
  function prime() {
    const seam = { x: startX, step: 0, weight: 0, travel: 0 }
    intro(5.97, seam)
    intro(14.8, seam)
    print(1.9)
    print(3.4)
    reset()
    cover(0)
  }
  function reset() {
    setScanPatch(null)
    mini.update(0)
    frozen = false
    lastPreview = -100
    lastLens = -10
    game.reset()
    refreshLivePhoto()
  }
  notify(75)
  if (!options?.skipPrime) prime()
  else {
    // Chrome/ANGLE can defer texture uploads and driver compilation until an
    // actual draw. Exercise the print rig in a tiny target behind the loader,
    // without advancing the playable course or drawing on the visible canvas.
    const probe = new T.WebGLRenderTarget(32, 32)
    const previous = renderer.getRenderTarget()
    const lens = new T.PerspectiveCamera(50, 1, 0.002, 2)
    lens.position.copy(mini.anchor).add(v(0.1, 0.17, 0.38))
    lens.lookAt(mini.anchor.clone().add(v(0, 0.1, 0)))
    try {
      // Use the same lights as the final shot to warm the correct shader variants.
      mini.update(1.7, true)
      studio.draw(lens, 20.7, probe)
      mini.update(2.83, true)
      studio.draw(lens, 21.83, probe)
    } finally {
      renderer.setRenderTarget(previous)
      probe.dispose()
      prepareIdleTable()
    }
  }
  notify(100)
  return {
    intro,
    cover,
    print,
    setScanPatch,
    prime,
    reset,
    resize,
    mountRoom,
    hide,
    prepareIdleTable,
    renderer,
    cam,
    game,
    actor,
    unit,
    mini,
    anchor,
    contactShadow,
    gpu,
    studio,
    get budget() {
      return budget
    },
    setBudget(w: number) {
      budget = w
      resize()
    },
  }
}

export type Stage = Awaited<ReturnType<typeof initStage>>
