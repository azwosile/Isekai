import { Application, Entity, Color } from 'playcanvas'
export function mount(canvas) {
  const app = new Application(canvas)
  const camera = new Entity()
  camera.addComponent('camera', { clearColor: new Color(0.1, 0.1, 0.2) })
  camera.setPosition(0, 0, 4)
  const cube = new Entity()
  cube.addComponent('render', { type: 'box' })
  cube.setEulerAngles(20, 30, 0)
  const sun = new Entity()
  sun.addComponent('light', { type: 'directional' })
  sun.setEulerAngles(35, 0, 0)
  app.root.addChild(camera)
  app.root.addChild(sun)
  app.root.addChild(cube)
  app.scene.ambientLight = new Color(0.5, 0.6, 0.9)
  return () => app.render()
}
