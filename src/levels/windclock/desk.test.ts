import assert from 'node:assert/strict'
import test from 'node:test'
import { createMainStore } from '../../bridge/integration.ts'
import { DeskWorld } from './desk.ts'
import { WindProgress } from './progress.ts'

function setup() {
  const progress = new WindProgress(createMainStore())
  progress.begin()
  progress.takeRemote()
  progress.takeWatch()
  progress.push()
  progress.push()
  return progress
}

function tick(desk: DeskWorld, seconds: number, dx = 0, dz = 0) {
  for (let i = 0; i < Math.ceil(seconds * 120); i++) desk.update(1 / 120, dx, dz, false)
}

test('desk • summer flight latches the wall photo and exposes the bridge', () => {
  const progress = setup()
  const desk = new DeskWorld(progress)
  progress.setWind('summer')
  tick(desk, 1.8)
  assert.equal(progress.mounted, true)
  assert.equal(desk.field.wall.phase, 'wall')
  assert.equal(desk.field.wall.solid, false)
  assert.equal(desk.field.papers[1]!.phase, 'bridge')
  assert.ok(desk.field.papers[1]!.top > desk.field.papers[1]!.config.rest.y)
})

test('desk • autumn lift records a fall, rewinds to the 1.416 m crest and carries the rider', () => {
  const progress = setup()
  const desk = new DeskWorld(progress)
  progress.setWind('summer')
  tick(desk, 1.8)
  progress.setWind('autumn')
  desk.place('cabinet')
  tick(desk, 2.4)
  const lift = desk.field.lift
  assert.ok(['falling', 'landed'].includes(lift.phase))
  assert.ok(lift.history && lift.history.size > 0)
  desk.pos.x = lift.now.x
  desk.pos.z = lift.now.z
  desk.pos.y = lift.top
  assert.ok(desk.rewind())
  tick(desk, 0.9)
  assert.equal(lift.phase, 'hold')
  assert.ok(Math.abs(lift.now.y - 1.416) < 0.002)
  assert.equal(desk.platform, 'photo-7')
})
