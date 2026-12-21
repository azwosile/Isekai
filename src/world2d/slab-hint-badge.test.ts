import assert from 'node:assert/strict'
import test from 'node:test'
import { slabHintBadge } from '../../experiments/season-ac-demo/renderer2d.ts'
import { createSeasonSimulation } from './season-course.ts'

test('special-slab hint badges follow slab kind instead of hard-coded slab ids', () => {
  const sim = createSeasonSimulation({ acUnlocked: true })
  const crumbling = sim.slabs.find((slab) => slab.kind === 'crumbling')
  const lotus = sim.slabs.find((slab) => slab.kind === 'lotus')
  const autumnLeaf = sim.slabs.find((slab) => slab.kind === 'autumn-leaf')
  const stone = sim.slabs.find((slab) => slab.kind === 'stone')
  assert.ok(crumbling, 'course must contain the crumbling leaf ledge')
  assert.ok(lotus, 'course must contain the lotus pad')
  assert.ok(autumnLeaf, 'course must contain the static autumn leaf ledge')
  assert.ok(stone, 'course must contain stone slabs')
  assert.notEqual(crumbling.id, 33, 'the old hard-coded crumbling id never matched this course')
  assert.equal(slabHintBadge(crumbling)?.text, '秋 · 落叶脆板')
  assert.equal(slabHintBadge(lotus)?.text, '夏 · 荷叶浮台')
  assert.equal(slabHintBadge(autumnLeaf), null)
  assert.equal(slabHintBadge(stone), null)
})
