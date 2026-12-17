import { Application, Graphics } from 'pixi.js'
export async function mount(canvas) {
  const app = new Application()
  await app.init({ canvas, width: 640, height: 360, preference: 'webgl', autoStart: false })
  const square = new Graphics().rect(278, 138, 84, 84).fill(0x56f5cb)
  app.stage.addChild(square)
  return () => app.render()
}
