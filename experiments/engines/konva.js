import Konva from 'konva'
export function mount(canvas) {
  const stage = new Konva.Stage({
    container: document.createElement('div'),
    width: 640,
    height: 360,
  })
  const layer = new Konva.Layer()
  layer.add(new Konva.Rect({ x: 278, y: 138, width: 84, height: 84, fill: '#56f5cb' }))
  stage.add(layer)
  const ctx = canvas.getContext('2d')
  return () => {
    layer.draw()
    ctx.drawImage(layer.getNativeCanvasElement(), 0, 0)
  }
}
