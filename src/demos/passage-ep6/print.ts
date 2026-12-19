import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  BlueCloudPrintFX,
  createPrintUniforms,
  makePrintableSylviaNPRMaterial,
  resolveQSylviaAoMask,
} from '../../world3d/print-fx.ts'
import { PASSAGE_ASSET_URLS, resolvePassageAsset, type PassageAssetResolver } from './assets.ts'
import { matTop, filmWidth } from './passage/instant.ts'
import { contact } from './passage/workshop.ts'
import { clamp, smooth as S } from './passage/paper.ts'
import type { Studio } from './room.ts'

export async function miniPrinter(
  studio: Studio,
  resolveAsset: PassageAssetResolver = resolvePassageAsset,
) {
  const { scene: body, animations } = await new GLTFLoader().loadAsync(resolveAsset(PASSAGE_ASSET_URLS.sylviaQ))
  const shared = createPrintUniforms()
  const u = studio.light.paint.uniforms
  const pp = studio.pos(filmWidth * 0.5, matTop + 0.0022, 0.685)
  const yaw = Math.PI / 2
  body.traverse((m) => {
    if (!(m instanceof T.Mesh)) return
    m.frustumCulled = false
    const raw = Array.isArray(m.material) ? m.material[0] : m.material
    const map = raw && 'map' in raw ? ((raw as T.MeshStandardMaterial).map ?? null) : null
    const matName = raw?.name ?? ''
    m.material = makePrintableSylviaNPRMaterial(
      map,
      u.keyLight!.value as T.Vector3,
      u.keyColor!.value as T.Vector3,
      u.fillColor!.value as T.Vector3,
      4,
      shared,
      resolveQSylviaAoMask(m.name, matName),
    )
    if (raw && typeof raw.dispose === 'function') raw.dispose()
  })
  const scale = 0.1223
  const fx = new BlueCloudPrintFX(body, scale, shared)
  body.scale.setScalar(scale)
  body.position.copy(pp)
  body.rotation.y = yaw
  const mix = new T.AnimationMixer(body)
  const idle = mix.clipAction(animations.find((a) => a.name === 'Q_Idle_Enhanced')!).play()
  const hello = mix.clipAction(animations.find((a) => a.name === 'Q_Interact_Enhanced')!).play()
  idle.paused = hello.paused = true
  const base = contact(studio.scene, pp.x, pp.y + 0.0007, pp.z, 0.14, 0.095, 0.59)
  studio.scene.add(body, fx.group)
  studio.skip.push(body, fx.group, base)
  function update(t: number) {
    const p = clamp((t - 0.47) / 2.66)
    const result = fx.apply(p, t, pp, yaw)
    body.visible = result.sylviaVisible
    base.visible = body.visible
    if (!body.visible) return
    base.material.opacity = 0.55 * S(0.14, 0.51, p)
    idle.time = t % idle.getClip().duration
    const dur = hello.getClip().duration
    const greet = (t - 3.1) % 4.32
    const amt = S(0, 0.2, greet) * (1 - S(dur - 0.2, dur, greet))
    hello.time = clamp(greet, 0, dur - 0.001)
    idle.setEffectiveWeight(1 - amt)
    hello.setEffectiveWeight(amt)
    mix.update(0)
  }
  update(0)
  return { body, update, anchor: pp, fx, shared }
}

export type MiniPrinterRig = Awaited<ReturnType<typeof miniPrinter>>
