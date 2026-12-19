import test from 'node:test'
import assert from 'node:assert/strict'
import { Director } from './director.ts'
import { createSeasonSimulation, stepSeasonSimulation, countCollectedLeaves } from '../../world2d/season-course.ts'

for (const style of [0, 1] as const) {
  test('Passage live demo, autumn spawn, style ' + style, () => {
    const s = createSeasonSimulation({ style, acUnlocked: true, initialSeason: 'autumn' })
    const ai = new Director()
    for (let i = 0; i < 9000 && !s.nearTerminal; i++) stepSeasonSimulation(s, ai.input(s))
    assert.ok(s.nearTerminal, 'stalled at ' + s.player.x)
    assert.equal(countCollectedLeaves(s), 6)
    assert.equal(s.shatteredGuards, 3)
    assert.equal(s.events.filter((e) => e.type === 'respawn').length, 0)
  })
}
