import test from 'node:test'
import assert from 'node:assert/strict'
import { createForestLayout, resolveVerticalLanding } from './preview.ts'

test('forest layout exposes a bridge gap, one-way route, blockers and terminal', () => {
  const layout = createForestLayout()
  assert.equal(layout.platforms.filter((platform) => platform.oneWay).length, 7)
  assert.equal(layout.blockers.length, 2)
  assert.equal(layout.stars.length, 5)
  assert.deepEqual(layout.terminal, { x: 2860, y: 685 })
  assert.equal(layout.platforms[0]?.width, 930)
  assert.equal(layout.platforms[1]?.x, 1275)
})

test('one-way landing only resolves while falling through a platform', () => {
  const layout = createForestLayout()
  const platform = layout.platforms.find((entry) => entry.oneWay)
  assert.ok(platform)
  assert.equal(
    resolveVerticalLanding(platform.x + 12, 44, platform.y - 40, platform.y + 12, 220, layout.platforms),
    platform.y,
  )
  assert.equal(
    resolveVerticalLanding(platform.x + 12, 44, platform.y + 12, platform.y - 20, -220, layout.platforms),
    undefined,
  )
  assert.equal(
    resolveVerticalLanding(platform.x - 60, 44, platform.y - 40, platform.y + 12, 220, layout.platforms),
    undefined,
  )
})
