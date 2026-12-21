import assert from 'node:assert/strict'
import test from 'node:test'
import { createSeasonSimulation, enterRoom, respawnAtCheckpoint, roomRequirementsMet } from '../../world2d/season-course.ts'
import { cancelsAutoDemo, courseObjective } from './course-guide.ts'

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

test('auto demo yields to every level-1 control key, including arrow keys and K', () => {
  for (const code of [
    'KeyA',
    'KeyD',
    'ArrowLeft',
    'ArrowRight',
    'KeyW',
    'KeyS',
    'ArrowUp',
    'ArrowDown',
    'Space',
    'KeyJ',
    'ShiftLeft',
    'ShiftRight',
    'KeyX',
    'KeyK',
    'Digit1',
    'Digit2',
    'Digit3',
    'Digit4',
  ]) {
    assert.equal(cancelsAutoDemo(code), true, `${code} must hand control back to the player`)
  }
  for (const code of ['KeyE', 'KeyB', 'KeyM', 'Escape', 'KeyP', 'Enter', 'Tab']) {
    assert.equal(cancelsAutoDemo(code), false, `${code} must not cancel the auto demo`)
  }
})
