import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import '@babylonjs/core/Materials/standardMaterial.js'
export async function mount(canvas) {
  const engine = new Engine(canvas, false)
  const scene = new Scene(engine)
  const camera = new FreeCamera('cam', new Vector3(0, 0, -5), scene)
  camera.setTarget(Vector3.Zero())
  new HemisphericLight('sun', new Vector3(1, 1, -1), scene)
  const box = CreateBox('box', {}, scene)
  box.rotation.y = 0.4
  await scene.whenReadyAsync()
  return () => scene.render()
}
