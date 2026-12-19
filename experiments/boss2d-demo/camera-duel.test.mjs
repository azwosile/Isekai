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

test('Being caught keeps both the proof and the previous dodge count', () => {
  const s = new DuelProgress()
  assert.equal(s.avoid(true), 'caught')
  assert.equal(s.dodges, 0)
  s.avoid(false)
  tune(s)
  s.expose()
  for (const n of [1, 2]) {
    assert.equal(s.avoid(true), 'caught')
    assert.deepEqual([s.shots, s.dodges], [1, n])
    s.avoid(false)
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
    s.reset()
    assert.deepEqual(s, new DuelProgress())
  }
})

test('Six accelerating arcs match painted zones and retain a playable timing window', () => {
  const s = new DuelProgress()
  let lap = Infinity, span = Infinity
  for (const shot of [0, 1]) {
    if (shot) s.avoid(false)
    s.avoid(false)
    for (let i = 0; i < 3; i++) {
      const r = s.arc
      assert.ok(r.lap < lap && r.span < span)
      assert.ok(r.lap * r.span / 360 >= .18)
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
