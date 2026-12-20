import assert from 'node:assert/strict'
import test from 'node:test'
import { LinearFilter } from 'three'
import { createPhotoSurface } from './photo-surface.ts'

// A frame label stands in for pixels. drawImage must copy the current frame
// and fill the entire destination, independently of the source resolution.
type TestCanvas = HTMLCanvasElement & { frame: string }
function canvas() {
  const target = {
    width: 300, height: 150, frame: '',
    getContext(type: string) {
      assert.equal(type, '2d')
      return {
        drawImage(source: TestCanvas, ...dest: number[]) {
          assert.deepEqual(dest, [0, 0, target.width, target.height])
          target.frame = source.frame
        },
      }
    },
  } as unknown as TestCanvas
  return target
}

function makePhoto(...size: Parameters<typeof createPhotoSurface>) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const target = canvas()
  const document = { createElement(tag: string) { assert.equal(tag, 'canvas'); return target } }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: document })
  try {
    const photo = createPhotoSurface(...size)
    assert.equal(photo.canvas, target)
    assert.equal(photo.texture.image, target)
    return { photo, target }
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  }
}

test('tower photo reserves 512 × 288 before the first 2D frame is ready', () => {
  const { photo, target } = makePhoto()
  const source = canvas()
  const { texture } = photo
  const initialVersion = texture.version
  assert.equal(photo.ready, false)
  assert.deepEqual([target.width, target.height], [512, 288])
  assert.equal(texture.generateMipmaps, false)
  assert.equal(texture.minFilter, LinearFilter)
  assert.equal(texture.magFilter, LinearFilter)

  source.width = 0
  photo.capture(source)
  assert.equal(photo.ready, false)
  assert.equal(texture.version, initialVersion)
  Object.assign(source, { width: 384, height: 216, frame: 'summer' })
  photo.capture(source)
  assert.equal(photo.ready, true)
  assert.equal(target.frame, 'summer')
  assert.equal(texture.version, initialVersion + 1)
})

test('resizing the game canvas preserves the live and frozen photos until each next capture', () => {
  const live = makePhoto()
  const still = makePhoto()
  const source = Object.assign(canvas(), { width: 512, height: 288, frame: 'tower' })
  const { texture } = live.photo
  live.photo.capture(source)
  still.photo.capture(live.photo.canvas)
  const version = texture.version
  Object.assign(source, { height: 0, frame: '' })
  live.photo.capture(source)
  Object.assign(source, { width: 1920, height: 1080 })
  assert.equal(live.photo.ready, true)
  assert.equal(live.target.frame, 'tower')
  assert.equal(texture.version, version)

  source.frame = 'sketch'
  live.photo.capture(source)
  assert.equal(live.photo.texture, texture)
  assert.equal(texture.image, live.target)
  assert.deepEqual([live.target.width, live.target.height], [512, 288])
  assert.equal(texture.version, version + 1)
  assert.equal(live.target.frame, 'sketch')
  assert.equal(still.target.frame, 'tower')
  still.photo.capture(live.photo.canvas)
  assert.equal(still.target.frame, 'sketch')
})

test('opening tabletop preserves its 1600 × 900 texture across preview and full-screen renders', () => {
  const { photo, target } = makePhoto(1600, 900)
  const source = canvas()
  for (const [width, height] of [[800, 450], [2560, 1440], [1600, 900]] as const) {
    Object.assign(source, { width, height, frame: String(width) })
    photo.capture(source)
    assert.equal(photo.texture.image, target)
    assert.deepEqual([target.width, target.height], [1600, 900])
    assert.equal(target.frame, source.frame)
  }
})
