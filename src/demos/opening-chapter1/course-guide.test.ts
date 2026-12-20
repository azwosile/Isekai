import assert from 'node:assert/strict'
import test from 'node:test'
import { createSeasonSimulation, enterRoom, respawnAtCheckpoint, roomRequirementsMet } from '../../world2d/season-course.ts'
import { courseObjective } from './course-guide.ts'

test('each room starts with a concrete action, the current attempt advances and resets it', () => {
  const sim = createSeasonSimulation({ acUnlocked: true })
  const objective = () => courseObjective(sim, roomRequirementsMet(sim))
  const controls = ['4', '4', 'J', '4', 'J', 'J', 'J', 'J']
  assert.equal(sim.rooms.length, controls.length)
  for (const [i, key] of controls.entries()) {
    enterRoom(sim, i)
    assert.ok(objective().includes(key), sim.rooms[i]!.id)
  }
  enterRoom(sim, 0)
  sim.season = 'winter'
  assert.match(objective(), /按住 D/)
  sim.player.x = sim.rooms[0]!.originX + 840
  assert.match(objective(), /按 1/)
  sim.season = 'spring'
  assert.match(objective(), /按 J/)
  sim.roomSwitchedSeasons.push('winter', 'spring')
  sim.roomHitBellIds.push(...sim.rooms[0]!.requiredBellIds)
  assert.match(objective(), /圆门/)
  respawnAtCheckpoint(sim, 'manual')
  assert.match(objective(), /冻住溪水/)
})
