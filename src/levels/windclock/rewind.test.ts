import assert from 'node:assert/strict'
import test from 'node:test'
import { GlassBell, HISTORY_SIZE, PoseHistory, RECORD_HZ, pose } from './rewind.ts'

test('clock • 10 Hz ring retains only the latest three seconds at different frame rates', () => {
  assert.equal(HISTORY_SIZE, 30)
  assert.equal(RECORD_HZ, 10)
  for (const fps of [20, 30, 60, 120]) {
    const history = new PoseHistory()
    for (let i = 0; i < 5 * fps; i++) history.record(pose(i / fps), 1 / fps)
    assert.equal(history.size, 30)
    assert.equal(history.at(0).x, 4.9)
    assert.equal(history.at(29).x, 2)
    history.clear()
    assert.equal(history.size, 0)
    assert.equal(history.fallRange(), null)
  }
})

test('clock • reverse playback interpolates full poses, skips stationary tails and ends at the crest', () => {
  const history = new PoseHistory()
  for (const h of [1, 4, 3, 2, 1, 1, 1]) history.record(pose(h, h, -h, 2 * h, h / 2), 0.1)
  assert.deepEqual(history.fallRange(), { start: 2, end: 5 })
  const result = pose()
  history.sample(result, 3.5)
  assert.deepEqual(result, pose(2.5, 2.5, -2.5, 5, 1.25))
  history.sample(result, 600)
  assert.equal(result.y, 1)
  history.clear()
  for (const h of [0, 0.1, 0.2, 0.18]) history.record(pose(0, h), 0.1)
  assert.equal(history.fallRange(), null)
})

test('clock • a broken bell restores in 0.46 s, locks until struck and cancels a partial restore on exit', () => {
  const bell = new GlassBell(12)
  assert.ok(bell.start())
  assert.ok(!bell.start())
  bell.update(0.23)
  assert.equal(bell.integrity, 0.5)
  assert.equal(bell.broken, true)
  bell.clearTransient()
  assert.equal(bell.integrity, 0)
  assert.ok(bell.start())
  bell.update(0.46)
  bell.update(20)
  assert.equal(bell.broken, false)
  assert.equal(bell.struck, false)
  assert.ok(!bell.start())
  bell.shatter()
  assert.ok(bell.broken && bell.struck)
  assert.ok(bell.start())
})
