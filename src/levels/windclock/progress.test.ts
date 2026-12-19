import assert from 'node:assert/strict'
import test from 'node:test'
import { createMainStore, readIntegrationSnapshot, triggerMiniPrinterReturn } from '../../bridge/integration.ts'
import { FLAGS, WINDS, WindProgress } from './progress.ts'

test('windclock • starts with six chapter flags, enforces ownership and keeps seasons in sync', () => {
  const store = createMainStore()
  const progress = new WindProgress(store)
  progress.begin()
  assert.deepEqual(Object.values(FLAGS).map(k => store.read.getState().worldFlags[k]), ['off', false, false, 'none', 0, false])
  assert.ok(!progress.setWind('summer'))
  assert.ok(!progress.mount())
  assert.ok(progress.takeRemote())
  assert.ok(!progress.takeRemote())
  assert.ok(progress.takeWatch())
  assert.ok(!progress.takeWatch())
  assert.ok(readIntegrationSnapshot(store.read.getState()).acUnlocked)
  for (const wind of WINDS.slice(1)) {
    assert.ok(progress.setWind(wind))
    assert.equal(progress.frozen, wind === 'winter')
    assert.equal(readIntegrationSnapshot(store.read.getState()).season, wind)
    assert.ok(!progress.setWind(wind))
  }
  assert.ok(progress.setWind('off'))
  assert.equal(progress.frozen, false)
  assert.equal(store.read.getState().inventory.length, 2)
})

test('windclock • wall entry requires the watch, seated print and B slot in either puzzle order', () => {
  for (const magnetFirst of [false, true]) {
    const p = new WindProgress(createMainStore())
    p.begin()
    p.takeRemote()
    if (magnetFirst) { p.push(); p.push() }
    assert.ok(!p.canEnter)
    p.setWind('summer')
    assert.ok(p.mount())
    assert.ok(!p.mount())
    assert.ok(!p.canEnter)
    p.takeWatch()
    assert.equal(p.canEnter, magnetFirst)
    if (!magnetFirst) {
      assert.equal(p.push(), 'slot_a')
      assert.ok(!p.canEnter)
      assert.equal(p.push(), 'slot_b')
    }
    p.setWind('winter')
    assert.ok(p.canEnter)
    assert.equal(p.push(), 'slot_c')
    assert.ok(!p.canEnter)
    assert.equal(p.push(), 'slot_a')
    assert.equal(p.push(), 'slot_b')
    assert.ok(p.canEnter)
  }
})

test('windclock • relay levels are ordered, belong to the painted side, survive printing and reset cleanly', async () => {
  const store = createMainStore()
  const p = new WindProgress(store)
  p.begin()
  p.takeWatch()
  p.takeRemote()
  p.push()
  p.push()
  p.setWind('summer')
  p.mount()
  assert.ok(!p.activate(1))
  assert.ok(!p.takeBlueprint())
  assert.ok(await store.switchTo('world_2d', 'wall-photo', () => true))
  assert.ok(!p.setWind('off'))
  assert.ok(!p.activate(2))
  assert.ok(p.activate(1))
  assert.ok(!p.activate(1))
  assert.ok(p.activate(2))
  assert.ok(!p.takeBlueprint())
  assert.ok(await triggerMiniPrinterReturn(store, () => true))
  assert.equal(p.level, 2)
  assert.ok(p.takeBlueprint())
  assert.ok(!p.takeBlueprint())
  assert.equal(store.read.getState().progress.step, 'blueprint')
  assert.equal(store.read.getState().inventory.filter(v => v.id === 'blueprint-02').length, 1)
  store.dispatch({ type: 'RESET' })
  p.begin()
  assert.equal(store.read.getState().inventory.length, 0)
  assert.equal(p.level, 0)
  assert.equal(p.slot, 'none')
  assert.equal(p.wind, 'off')
  assert.ok(!p.mounted && !p.collected && !p.watch && !p.remote)
})
