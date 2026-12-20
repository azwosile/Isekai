import * as T from 'three'
import {
  createGpuAoPass,
  enableDisplaySrgbInOffscreenRt,
  type GpuAoPass,
  type SoftAnimeOutlineConfig,
} from '../../world3d/gpu-ao.ts'
import { lighting, type RoomPalettes } from '../../../experiments/modern-room/roomLight.ts'
import { livingRoom } from '../../../experiments/modern-room/living-room.ts'
import { room } from '../../../experiments/modern-room/apartment.ts'
import { Builder, crown } from '../../../experiments/modern-room/forms.ts'
import { returnWall } from '../../../experiments/modern-room/walk-decor.ts'
import {
  PASSAGE_ASSET_URLS,
  PASSAGE_ROOM_SHOTS,
  loadJsonAsset,
  resolvePassageAsset,
  type PassageAssetResolver,
} from './assets.ts'
import { v, box, mesh } from './passage/workshop.ts'
import { matTop } from './passage/instant.ts'
import { sheet, star } from './passage/paper.ts'

export interface LoadRoomOptions {
  readonly resolveAsset?: PassageAssetResolver
  readonly paletteIndex?: number
  readonly balancedEdgeAA?: boolean
}

export function workMat(frame: T.Group) {
  const ctx = sheet(1536, 1536)
  const g = ctx.createRadialGradient(605, 620, 12, 875, 811, 1040)
  g.addColorStop(0, '#3a686a')
  g.addColorStop(0.54, '#24494f')
  g.addColorStop(1, '#162b38')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1536, 1536)
  ctx.fillStyle = '#cbded417'
  for (let i = 0; i < 1536; i += 4) {
    ctx.fillRect(i, 0, 1, 1536)
    ctx.fillRect(0, i, 1536, 1)
  }
  for (let n = 0; n < 2; n++) {
    ctx.strokeStyle = n ? '#e1cb9159' : '#e1cb91a6'
    ctx.lineWidth = n ? 1.5 : 3
    const i = n ? 44 : 27
    ctx.beginPath()
    ctx.roundRect(i, i, 1536 - i * 2, 1536 - i * 2, 25)
    ctx.stroke()
  }
  ctx.strokeStyle = '#c8be803e'
  ctx.lineWidth = 1.5
  for (let i = 66; i < 1480; i += 23.4) {
    const length = Math.abs(((i - 66) / 23.4) % 5) < 0.1 ? 22 : 10
    ctx.beginPath()
    ctx.moveTo(i, 44)
    ctx.lineTo(i, 44 + length)
    ctx.moveTo(44, i)
    ctx.lineTo(44 + length, i)
    ctx.stroke()
  }
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      ctx.save()
      ctx.translate(768 + sx * 674, 768 + sy * 674)
      star(ctx, 0, 0, 22, '#dbbd83', 1)
      ctx.rotate(Math.PI / 4)
      ctx.strokeStyle = '#dfc089af'
      ctx.strokeRect(-22, -22, 44, 44)
      ctx.restore()
    }
  }
  ctx.textAlign = 'center'
  ctx.font = '500 18px Georgia'
  ctx.fillStyle = '#d6c998'
  ctx.fillText('S Y L V I A     ✦     P R I N T   S T U D I O', 768, 1467)
  const tex = new T.CanvasTexture(ctx.canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  const pad = mesh(frame, new T.PlaneGeometry(0.803, 0.75), new T.MeshBasicMaterial({ map: tex }), 0, matTop, 0.563)
  pad.rotation.x = -Math.PI / 2
  box(frame, 0x284349, 0, matTop - 0.006, 0.563, 0.811, 0.011, 0.758, 0.005)
}

export async function loadRoom(
  renderer: T.WebGLRenderer,
  quality: 0 | 1 | 2,
  options?: LoadRoomOptions,
) {
  const resolveAsset = options?.resolveAsset ?? resolvePassageAsset
  const paletteIndex = options?.paletteIndex ?? 2
  let currentQuality: 0 | 1 | 2 = quality

  const palettes = await loadJsonAsset<RoomPalettes>(PASSAGE_ASSET_URLS.palettes, resolveAsset)
  const scene = new T.Scene()
  const light = lighting(renderer, scene, palettes, { shiftTaskLampZ: 0.38 })
  light.set(paletteIndex)
  light.setQuality(quality)

  const forest = new Builder()
  crown(forest)
  const sharedFoliageGeo = forest.build(light.paintFoliage).geometry

  const [apt, lounge] = await Promise.all([
    room(
      light.paint,
      {
        rawUrl: resolveAsset(PASSAGE_ASSET_URLS.surfacesRaw),
        layoutUrl: resolveAsset(PASSAGE_ASSET_URLS.surfacesLayout),
        shots: PASSAGE_ROOM_SHOTS,
        buildOriginal: false,
      },
      {
        bedroom: light.paintBedroom,
        exterior: light.paintExterior,
        foliage: light.paintFoliage,
        sharedFoliageGeo,
      },
      { buildOriginal: false },
    ),
    livingRoom(light.paint, {
      sharedFoliageGeo,
      materials: {
        living: light.paintLiving,
        exterior: light.paintExterior,
        foliage: light.paintFoliage,
      },
      omitStaticCamera: true,
      omitWestPadPhotos: true,
      shiftTaskLampZ: 0.38,
    }),
  ])

  apt.original.geometry.dispose()
  apt.decor.add(lounge.decor)
  apt.exterior.add(lounge.exterior)
  scene.add(
    apt.shell,
    apt.inside,
    apt.decor,
    apt.exterior,
    apt.sideTree,
    apt.foliage,
    returnWall(light.paintFront),
    lounge.root,
  )
  lounge.palette(paletteIndex)
  apt.palette(paletteIndex)
  lounge.setQuality(quality)

  const frame = new T.Group()
  frame.name = 'West edge • camera and photo prints'
  frame.position.set(-2.18, 0, 7.55)
  frame.rotation.y = Math.PI / 2
  scene.add(frame)
  frame.updateWorldMatrix(true, true)

  const pos = (x: number, y: number, z: number) => frame.localToWorld(v(x, y, z))
  const point = (p: T.Vector3) => frame.localToWorld(p.clone())
  const local = (p: T.Vector3) => frame.worldToLocal(p.clone())
  const dir = (p: T.Vector3) => p.clone().applyQuaternion(frame.quaternion)
  workMat(frame)

  const hemi = new T.HemisphereLight(0xfff3e0, 0x86a4d6, 1.37)
  const sun = new T.DirectionalLight(0xffdda5, 2.03)
  sun.position.set(-1, 4.28, 9.07)
  sun.target.position.set(-1.69, 0.85, 7.56)
  const bounce = new T.DirectionalLight(0xa1e5ff, 1.38)
  bounce.position.set(-2.2, 2.75, 6.45)
  bounce.target.position.copy(sun.target.position)
  scene.add(hemi, sun, sun.target, bounce, bounce.target)

  const skip: T.Object3D[] = [frame]
  const actorPos = pos(0, 0.022, 0)
  const fallbackCam = new T.PerspectiveCamera(38, 16 / 9, 0.01, 220)
  const aoPass: GpuAoPass = createGpuAoPass(renderer, fallbackCam, undefined, options?.balancedEdgeAA)
  aoPass.configure(currentQuality)
  aoPass.setNight(Number(light.paint.uniforms.moon?.value ?? 0))

  const uRtActive = { value: 0 }
  const aoUniforms = new Set<{ value: number }>()
  const registerSrgbBuiltins = (obj: T.Object3D) => {
    enableDisplaySrgbInOffscreenRt(obj, uRtActive)
  }
  const registerAoUniform = (u: { value: number }) => {
    aoUniforms.add(u)
  }
  registerSrgbBuiltins(frame)

  const setAoEnabledFlag = (enabled: number) => {
    uRtActive.value = enabled
    for (const u of aoUniforms) u.value = enabled
  }

  const draw = (
    cam: T.PerspectiveCamera,
    t: number,
    dest: T.WebGLRenderTarget | null = null,
    actor?: T.Group,
    customActorPos?: T.Vector3,
  ) => {
    const usePost = dest === null && aoPass.rt !== null
    if (usePost) {
      aoPass.syncSize()
      setAoEnabledFlag(1)
    } else {
      setAoEnabledFlag(0)
    }
    light.draw(
      cam,
      t,
      customActorPos ?? actorPos,
      !!actor,
      true,
      15,
      apt.exterior,
      apt.decor,
      !!actor,
      usePost ? aoPass.rt : dest,
      currentQuality > 0,
      { actorRoot: actor ?? null, shadowSkip: skip },
    )
    if (usePost) {
      aoPass.resolve(cam)
      setAoEnabledFlag(0)
    }
  }

  const setQuality = (q: 0 | 1 | 2) => {
    currentQuality = q
    light.setQuality(q)
    lounge.setQuality(q)
    aoPass.configure(q)
  }

  const setPalette = (index: number) => {
    light.set(index)
    lounge.palette(index)
    apt.palette(index)
    aoPass.setNight(Number(light.paint.uniforms.moon?.value ?? 0))
  }

  const setOutline = (patch: Partial<SoftAnimeOutlineConfig> | boolean) => aoPass.setOutline(patch)

  return {
    frame,
    scene,
    light,
    apt,
    lounge,
    pos,
    point,
    local,
    dir,
    draw,
    skip,
    actorPos,
    setQuality,
    setPalette,
    aoPass,
    registerSrgbBuiltins,
    registerAoUniform,
    setOutline,
    get outlineEnabled() {
      return aoPass.outlineEnabled
    },
  }
}

export type Studio = Awaited<ReturnType<typeof loadRoom>>
