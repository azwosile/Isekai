import assert from 'node:assert/strict'
import test from 'node:test'
import { createMainStore } from '../../bridge/integration.ts'
import type { DeskScene } from './desk-scene.ts'
import { DeskWorld } from './desk.ts'
import {
  HINT_DWELL_1,
  HINT_DWELL_2,
  chapterStage,
  deskGuide,
  hintTier,
  openingGuide,
  towerGuide,
} from './guide.ts'
import { GuideRuntime } from './hud.ts'
import { WindProgress } from './progress.ts'
import { BellTower } from './tower.ts'

function setup() {
  const progress = new WindProgress(createMainStore())
  progress.begin()
  return progress
}

test('guide • three hint tiers escalate by dwell, stuck count and manual request', () => {
  assert.equal(hintTier({ dwell: 0, stuck: 0, manual: 0 }), 0)
  assert.equal(hintTier({ dwell: HINT_DWELL_1 - 0.01, stuck: 0, manual: 0 }), 0)
  assert.equal(hintTier({ dwell: HINT_DWELL_1, stuck: 0, manual: 0 }), 1)
  assert.equal(hintTier({ dwell: HINT_DWELL_2 - 0.01, stuck: 0, manual: 0 }), 1)
  assert.equal(hintTier({ dwell: HINT_DWELL_2, stuck: 0, manual: 0 }), 2)
  assert.equal(hintTier({ dwell: 0, stuck: 1, manual: 0 }), 1)
  assert.equal(hintTier({ dwell: 0, stuck: 2, manual: 0 }), 2)
  assert.equal(hintTier({ dwell: 0, stuck: 0, manual: 1 }), 1)
  assert.equal(hintTier({ dwell: 0, stuck: 0, manual: 2 }), 2)
})

test('guide • first tower entry starts at T0 without leaking magnet or slot answers', () => {
  const p = setup()
  p.mount()
  const t = new BellTower(p)
  const first = towerGuide(t)
  assert.equal(first.key, 'iron-try')
  assert.equal(first.group, 'lower-iron')
  assert.equal(first.tiered, true)
  assert.equal(first.tier, 0)
  assert.ok(!first.hint.includes('磁铁'))
  assert.ok(!first.hint.includes('B 槽'))
  assert.ok(!first.hint.includes('按 2'))

  const hint1 = towerGuide(t, g => g === 'lower-iron' ? { dwell: 0, stuck: 1, manual: 0 } : undefined)
  assert.equal(hint1.tier, 1)
  assert.ok(hint1.hint.includes('磁铁'))
  assert.ok(!hint1.hint.includes('B 槽'))

  const hint2 = towerGuide(t, g => g === 'lower-iron' ? { dwell: 0, stuck: 2, manual: 0 } : undefined)
  assert.equal(hint2.tier, 2)
  assert.ok(hint2.hint.includes('B 槽'))
})

test('guide • linked desk and tower beats share one hint group and pin reveal', () => {
  const p = setup()
  p.mount()
  p.markVisitedTower()
  const desk = new DeskWorld(p)
  const raw = deskGuide(desk)
  assert.equal(raw.key, 'desk-magnet')
  assert.equal(raw.group, 'lower-iron')
  assert.equal(raw.tier, 0)
  assert.equal(raw.pin, undefined)

  const hinted = deskGuide(desk, g => g === 'lower-iron' ? { dwell: 0, stuck: 1, manual: 0 } : undefined)
  assert.equal(hinted.tier, 1)
  assert.ok(hinted.pin)
  assert.ok(hinted.hint.includes('磁铁'))

  const answered = deskGuide(desk, g => g === 'lower-iron' ? { dwell: 0, stuck: 2, manual: 0 } : undefined)
  assert.equal(answered.tier, 2)
  assert.ok(answered.hint.includes('B 槽'))
  assert.ok(answered.hint.includes('按 E'))
  assert.ok(answered.pin)
})

test('guide • opening and bridge beats keep the pin hidden at T0 and reveal it at T1', () => {
  const p = setup()
  const desk = new DeskWorld(p)
  const intro = openingGuide()
  assert.equal(intro.key, 'intro')
  assert.equal(intro.tier, 0)
  assert.equal(intro.pin, undefined)
  const intro1 = openingGuide({ dwell: HINT_DWELL_1, stuck: 0, manual: 0 })
  assert.equal(intro1.tier, 1)
  assert.ok(intro1.pin)

  const base = deskGuide(desk)
  assert.equal(base.key, 'make-bridge')
  assert.equal(base.group, 'bridge')
  assert.equal(base.tiered, true)
  assert.equal(base.tier, 0)
  assert.equal(base.pin, undefined)
  assert.equal(base.title, '前往墙边软木板')
  const bridged = deskGuide(desk, g => g === 'bridge' ? { dwell: 0, stuck: 2, manual: 0 } : undefined)
  assert.equal(bridged.tier, 2)
  assert.ok(bridged.pin)
})

test('guide • chapterStage advances monotonically with chapter flags', async () => {
  const p = setup()
  assert.equal(chapterStage(p), 1)
  p.mount()
  assert.ok(await p.store.switchTo('world_2d', 'wall-photo', () => true))
  assert.ok(p.activate(1))
  assert.equal(chapterStage(p), 2)
  p.takeWatch()
  assert.equal(chapterStage(p), 2)
  p.scrubErase(1, 0)
  p.scrubErase(1, 1)
  assert.equal(chapterStage(p), 3)
  assert.ok(p.activate(2))
  assert.equal(chapterStage(p), 4)
  assert.ok(await p.store.switchTo('reality_3d', 'mini-printer', () => true))
  p.finishReturn('terminal')
  assert.equal(chapterStage(p), 5)
  assert.ok(p.takeBlueprint())
  assert.equal(chapterStage(p), 6)
})

test('guide • runtime escalates on dwell and stuck events and keeps the tier across the clue group', () => {
  const p = setup()
  p.mount()
  const desk = new DeskWorld(p)
  const tower = new BellTower(p)
  const runtime = new GuideRuntime()
  const scene = { desk, progress: p } as unknown as DeskScene
  const raw = towerGuide(tower)
  runtime.update(5, raw, scene, tower)
  assert.equal(runtime.signal('lower-iron')?.dwell, 5)
  runtime.update(5.01, raw, scene, tower)
  assert.equal(runtime.signal('lower-iron')?.dwell, 10.01)

  tower.sketchThuds = 2
  runtime.update(0, raw, scene, tower)
  const signal = runtime.signal('lower-iron')
  assert.ok(signal && signal.stuck === 2)
  assert.equal(towerGuide(tower, g => runtime.signal(g)).tier, 2)

  p.markVisitedTower()
  const deskRaw = deskGuide(desk)
  assert.equal(deskRaw.group, raw.group)
  assert.equal(deskGuide(desk, g => runtime.signal(g)).tier, 2)

  assert.equal(runtime.signal('sketch-1'), undefined)

  const manual = new GuideRuntime()
  manual.update(0, raw, scene, tower)
  assert.ok(manual.request(raw))
  assert.equal(manual.signal('lower-iron')?.manual, 1)
  assert.ok(manual.request(towerGuide(tower, g => manual.signal(g))))
  assert.equal(manual.signal('lower-iron')?.manual, 2)
  assert.ok(!manual.request(towerGuide(tower, g => manual.signal(g))))
})
