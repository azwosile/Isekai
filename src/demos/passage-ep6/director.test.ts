import test from 'node:test'
import assert from 'node:assert/strict'
import { Director } from './director.ts'
import {
  COURSE_ROOM_COUNT,
  countCollectedLeaves,
  createSeasonSimulation,
  roomRequirementsMet,
  stepSeasonSimulation,
} from '../../world2d/season-course.ts'

for (const style of [0, 1] as const) {
  test('Passage 8-room live demo, default entry season, style ' + style, () => {
    const s = createSeasonSimulation({ style, acUnlocked: true })
    assert.equal(s.season, 'autumn', 'Room 0 (1-1) must begin with unfrozen water')
    const ai = new Director()
    const finalRoom = s.rooms[COURSE_ROOM_COUNT - 1]!
    for (let i = 0; i < 9000 && !(s.nearTerminal && s.player.on === finalRoom.terminal?.slab); i++) {
      stepSeasonSimulation(s, ai.input(s))
    }
    assert.equal(s.roomIndex, COURSE_ROOM_COUNT - 1, 'must reach final room 6-2 (index 7)')
    assert.equal(s.rooms[s.roomIndex]?.id, '6-2')
    assert.equal(s.nearTerminal, true, `stalled at room ${s.roomIndex} x=${s.player.x} y=${s.player.y}`)
    assert.equal(roomRequirementsMet(s), true)
    assert.equal(s.section, 6)
    assert.equal(countCollectedLeaves(s), 6)
    const respawns = s.fallResets + s.waterResets + s.thornResets + s.icicleResets + s.guardResets
    assert.equal(respawns, 0)
    assert.equal(s.events.filter((e) => e.type === 'respawn').length, 0)
  })
}

test('Passage Director stays deterministic when renderer drains sim.events every frame with assist=true', () => {
  const s = createSeasonSimulation({ style: 0, acUnlocked: true })
  s.assist = true
  const ai = new Director()
  const finalRoom = s.rooms[COURSE_ROOM_COUNT - 1]!
  let totalRespawns = 0
  for (let i = 0; i < 9000 && !(s.nearTerminal && s.player.on === finalRoom.terminal?.slab); i++) {
    stepSeasonSimulation(s, ai.input(s))
    // Simulate SeasonRenderer2D.consumeEvents(sim) draining sim.events every 2 ticks (~60fps)
    if (i % 2 === 1) {
      for (const e of s.events.splice(0)) {
        if (e.type === 'respawn') totalRespawns++
      }
    }
  }
  assert.equal(s.roomIndex, COURSE_ROOM_COUNT - 1)
  assert.equal(s.nearTerminal, true)
  assert.equal(countCollectedLeaves(s), 6)
  assert.equal(totalRespawns, 0)
  assert.equal(s.fallResets + s.waterResets + s.thornResets + s.icicleResets + s.guardResets, 0)
})

test('Preview drives the real final-room inputs with no prior collectible requirement', async () => {
  const { enterRoom } = await import('../../world2d/season-course.ts')
  const sim = createSeasonSimulation({ style: 0, acUnlocked: true })
  sim.assist = true
  const ai = new Director()
  enterRoom(sim,sim.rooms.length-1)
  for (let i=0; i<600 && !(sim.nearTerminal && sim.player.on); i++) {
    stepSeasonSimulation(sim, ai.input(sim))
    sim.events.length=0
  }
  assert.equal(sim.nearTerminal,true)
  assert.equal(sim.season,'autumn')
  assert.equal(sim.runHits,2)
  assert.equal(sim.player.on,sim.rooms.at(-1)?.terminal?.slab)
  assert.equal(countCollectedLeaves(sim),1)
})
