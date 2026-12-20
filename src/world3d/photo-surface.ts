import { CanvasTexture, LinearFilter } from 'three'

// A 2D scene switches between a small preview and a full-screen canvas. Never
// bind that resizable canvas to immutable WebGL2 texture storage. Only publish
// a completed frame, and keep the last one while the scene resizes or loads.
export function createPhotoSurface(width = 512, height = 288) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })!
  const texture = new CanvasTexture(canvas)
  texture.generateMipmaps = false
  texture.minFilter = texture.magFilter = LinearFilter
  let ready = false

  return {
    canvas, texture,
    get ready() { return ready },
    capture(source: HTMLCanvasElement) {
      if (!source.width || !source.height) return
      ctx.drawImage(source, 0, 0, width, height)
      ready = true
      texture.needsUpdate = true
    },
  }
}

export type PhotoSurface = ReturnType<typeof createPhotoSurface>
