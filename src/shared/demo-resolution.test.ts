import assert from 'node:assert/strict'
import test from 'node:test'
import { createAdaptiveScaleGovernor } from '../world3d/gpu-ao.ts'
import { filmWidths, paperViewport, roomPixelRatio } from './demo-resolution.ts'

test('balanced renders the apartment, film and desk at native 1080p', () => {
  assert.equal(roomPixelRatio(1920, 1080, 1, 1, 1, true), 1)
  assert.equal(roomPixelRatio(1920, 1080, 1, 1, 1), 1)
  assert.equal(filmWidths[1], 1920)
  assert.equal(roomPixelRatio(1280, 720, 1.5, 1, 1), 1.5)
})

test('the course fills the same 16:9 frame as the Polaroid without stretching or cropping', () => {
  for (const [width, height] of [[1920, 1080], [1706, 1066], [3440, 1440], [1024, 768]] as const) {
    const view = paperViewport(width, height, 1.5, 1)
    assert.ok(Math.abs(view.width / view.height - 16 / 9) < 1e-6)
    assert.ok(view.width <= width && view.height <= height)
    assert.ok(view.width === width || view.height === height)
    assert.ok(view.width * view.dpr <= 2560)
  }
  const view = paperViewport(1920, 1080, 2, 2)
  assert.equal(view.width * view.dpr, 3840)
})

test('extreme quality holds full 2560x1600 even when balanced would reduce work', () => {
  assert.equal(roomPixelRatio(2560, 1600, 1, 2, 0.78), 1)
  assert.equal(roomPixelRatio(2560, 1600, 1, 1, 1), 0.75)
  assert.ok(roomPixelRatio(1920, 1080, 1, 0, 1) < 1)
  assert.equal(roomPixelRatio(1920, 1080, 1, 1, 0.9), 0.9)
})

test('short frame spikes are ignored, sustained load backs off, a 60 Hz screen recovers', () => {
  const governor = createAdaptiveScaleGovernor(true, 18)
  for (let i = 0; i < 160; i++) governor.sample(1 / 60, 1)
  governor.sample(0.05, 1)
  assert.equal(governor.scale, 1)
  for (let i = 0; i < 110; i++) governor.sample(0.04, 1)
  assert.ok(governor.scale < 1)
  for (let i = 0; i < 1500; i++) governor.sample(1 / 60, 1)
  assert.equal(governor.scale, 1)
})
