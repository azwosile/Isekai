import test from 'node:test'
import assert from 'node:assert/strict'
import { Bone, Group, Vector3 } from 'three'
import { createMainStore } from '../../bridge/integration.ts'
import { DeskWorld } from './desk.ts'
import { WindProgress } from './progress.ts'
import { advanceStride, createDeskLegs } from './gait.ts'

function desk() {
  const progress = new WindProgress(createMainStore())
  progress.begin()
  return new DeskWorld(progress)
}

test('desk stride follows distance across different render rates and stops at a barrier', () => {
  function walk(hz: number) {
    const d = desk()
    let phase = 0
    for (let i = 0; i < hz / 2; i++) {
      d.update(1 / hz, 1, 0, false)
      phase = advanceStride(phase, d.groundDistance, false)
    }
    assert.ok(phase > 0)
    for (let i = 0; i < hz; i++) d.update(1 / hz, 1, 0, false)
    assert.equal(d.groundSpeed, 0)
    assert.equal(d.groundDistance, 0)
    return phase
  }
  assert.ok(Math.abs(walk(30) - walk(240)) < 1e-8)
  assert.equal(advanceStride(0.25, 0.165, true), 0.75)
})

test('jumping and respawning do not advance the grounded gait', () => {
  const d = desk()
  d.jump()
  d.update(0.05, 1, 0, true)
  assert.equal(d.onGround, false)
  assert.equal(d.groundDistance, 0)
  d.place('desk')
  assert.equal(d.groundSpeed, 0)
})

test('desk legs exchange support and restore the underlying clip exactly', () => {
  const model = new Group()
  model.scale.setScalar(0.1223)
  const hips = new Bone()
  model.add(hips)
  hips.position.y = 0.55
  for (const side of ['L', 'R']) {
    const thigh = new Bone(), shin = new Bone(), foot = new Bone()
    thigh.name = 'Thigh_' + side
    shin.name = 'Shin_' + side
    foot.name = 'Foot_' + side
    hips.add(thigh)
    thigh.rotation.x = Math.PI - 0.05
    thigh.add(shin)
    shin.position.y = 0.237
    shin.rotation.x = 0.14
    shin.add(foot)
    foot.position.y = 0.201
  }
  const legs = createDeskLegs(model)!
  const left = model.getObjectByName('Foot_L')!
  const right = model.getObjectByName('Foot_R')!
  left.rotation.x = -0.7
  const clip = left.quaternion.clone()
  const height = (bone: typeof left) => bone.getWorldPosition(new Vector3()).y
  for (const run of [false, true]) {
    legs.pose(0, run, 1, 0, 0)
    assert.ok(height(right) - height(left) > 0.012)
    legs.restore()
    assert.ok(left.quaternion.equals(clip))
    legs.pose(0.5, run, 1, 0, 0)
    assert.ok(height(left) - height(right) > 0.012)
    legs.restore()
    assert.ok(left.quaternion.equals(clip))
  }
})
