// Test the exact game rules used by the file:// iframe, without a GPU.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const js = readFileSync(new URL('./camera-duel.js', import.meta.url), 'utf8')
const from = js.indexOf('  const MISS_LIMIT=')
const to = js.indexOf('  const keys =', from)
assert.ok(from >= 0 && to > from)
const DuelProgress = runInNewContext(js.slice(from, to) + 'DuelProgress')

test('the finale gets the whole NO.03 print at 520 × 640 or can use its own fallback', () => {
  const source = { width: 1040, height: 1280 }
  let copied
  const paper = {
    getContext: () => ({ drawImage(...args) { copied = args } }),
    toDataURL: mime => 'data:' + mime + ';base64,cGhvdG8=',
  }
  const document = { createElement: () => paper }
  const exportPhoto = runInNewContext(js.slice(from, to) + 'exportPhoto', { document })
  assert.equal(exportPhoto(source), 'data:image/png;base64,cGhvdG8=')
  assert.deepEqual(copied, [source, 0, 0, 520, 640])
  assert.deepEqual([paper.width, paper.height], [520, 640])
  assert.equal(exportPhoto(null), undefined)
  paper.toDataURL = () => { throw new Error('readback unavailable') }
  assert.equal(exportPhoto(source), undefined)
})

function tune(s) {
  for (let i = 0; i < 3; i++) {
    assert.equal(s.expose(), null)
    assert.equal(s.judge(s.inZone(s.arc.center)), i < 2 ? 'good' : 'ready')
  }
}

test('One dodge, first portrait, two consecutive dodges, sealing portrait', () => {
  const s = new DuelProgress()
  assert.equal(s.avoid(false), 'raise')
  tune(s)
  assert.equal(s.expose(), 'proof')
  assert.equal(s.expose(), null)
  assert.equal(s.avoid(false), 'reload')
  assert.equal(s.shots, 1)
  assert.equal(s.avoid(false), 'raise')
  tune(s)
  assert.equal(s.expose(), 'develop')
  assert.deepEqual([s.shots, s.dodges, s.hits, s.misses], [2, 3, 0, 0])
  assert.equal(s.expose(), null)
})

function checkFailure(s, cause) {
  assert.equal(s.failure, cause)
  const frozen = {...s}
  assert.equal(s.avoid(false), null)
  assert.equal(s.judge(true), null)
  assert.equal(s.judge(false), null)
  assert.equal(s.expose(), null)
  assert.deepEqual({...s}, frozen)
  s.reset()
  assert.deepEqual(s, new DuelProgress())
}

test('Caught on any shot freezes the duel until a full photo retry', () => {
  for (const n of [0, 1, 2]) {
    const s = new DuelProgress()
    if (n > 0) {
      s.avoid(false)
      s.judge(false)
      tune(s)
      s.expose()
    }
    if (n === 2) s.avoid(false)
    assert.equal(s.avoid(true), 'caught')
    assert.equal(s.dodges, n)
    checkFailure(s, 'caught')
  }
})

test('Third miss in either photo clears the entire duel on reset', () => {
  for (const firstMisses of [0, 1, 2, 3]) {
    const s = new DuelProgress()
    s.avoid(false)
    for (let i = 1; i <= firstMisses; i++) {
      assert.equal(s.judge(false), i===3 ? 'lost' : 'miss')
    }
    if (firstMisses < 3) {
      tune(s)
      s.expose()
      s.avoid(false)
      s.avoid(false)
      s.judge(true)
      for (let i = firstMisses + 1; i <= 3; i++) {
        assert.equal(s.judge(false), i===3 ? 'lost' : 'miss')
        assert.equal(s.hits, 1)
      }
    }
    assert.equal(s.misses, 3)
    checkFailure(s, 'lost')
  }
})

test('Each dodge shortens pursuit and lock, reset restores first timing', () => {
  const s = new DuelProgress()
  const first = s.shutter
  let previous = { track: Infinity, lock: Infinity }
  for (let i = 0; i < 3; i++) {
    const current = s.shutter
    assert.ok(current.track < previous.track && current.lock < previous.lock)
    assert.ok(current.lock >= .65)
    s.avoid(false)
    if (i === 0) {
      tune(s)
      s.expose()
    }
    previous = current
  }
  s.reset()
  assert.equal(s.shutter, first)
})

test('The first seal target arrives earlier and stays live for less time than the last proof target', () => {
  const s = new DuelProgress()
  s.avoid(false)
  s.judge(true)
  s.judge(true)
  const proof = s.arc
  s.judge(true)
  s.expose()
  s.avoid(false)
  s.avoid(false)
  const seal = s.arc
  const arrival = r => r.lap * (r.lead - r.span/2) / 360
  assert.ok(arrival(proof) - arrival(seal) > .1)
  assert.ok(seal.lap < proof.lap && seal.span < proof.span)
  assert.ok(seal.lap * seal.span < .8 * proof.lap * proof.span)
})

test('Six accelerating arcs match painted zones and retain a playable timing window', () => {
  const s = new DuelProgress()
  let lap = Infinity, span = Infinity, arrival = Infinity
  for (const shot of [0, 1]) {
    if (shot) s.avoid(false)
    s.avoid(false)
    for (let i = 0; i < 3; i++) {
      const r = s.arc
      assert.ok(r.lap < lap && r.span < span)
      const windowMs = 1000 * r.lap * r.span / 360
      assert.equal(Math.round(windowMs), [261,216,183,134,118,104][shot*3+i])
      // At 30 fps the smallest target still spans three frames.
      assert.ok(windowMs >= 100)
      const entryTime = (r.lead - r.span/2) * r.lap / 360
      assert.ok(entryTime < arrival)
      arrival = entryTime
      assert.ok(r.lead > r.span/2 && r.lead+r.span/2 < 360)
      for (const sign of [-1,1]) {
        const edge = (r.center + sign*r.span/2 + 360) % 360
        assert.equal(s.inZone(edge), true)
        assert.equal(s.inZone(edge + sign*.1), false)
      }
      lap = r.lap
      span = r.span
      s.judge(true)
    }
    s.expose()
  }
})
