import assert from 'node:assert/strict'
import test from 'node:test'
import { createMainStore } from '../../bridge/integration.ts'
import { ARCHIVE } from '../../world3d/tabletop-anchors.ts'
import { DeskWorld } from './desk.ts'
import { WindProgress } from './progress.ts'
import { BellTower, IRON_ARC_REACH, IRON_TARGETS, SKETCH_WALL } from './tower.ts'
import { evaluateWallSelfieFrame, WALL_SELFIE_TIMELINE } from './wall-selfie.ts'

function setup() {
  const progress = new WindProgress(createMainStore())
  progress.begin()
  progress.takeWatch()
  progress.push()
  progress.push()
  return progress
}

function tick(desk: DeskWorld, seconds: number, dx = 0, dz = 0) {
  for (let i = 0; i < Math.ceil(seconds * 120); i++) desk.update(1 / 120, dx, dz, false)
}

test('desk • Option B keeps wall photo hidden until camera mount, while summer lays flat bridge', () => {
  const progress = new WindProgress(createMainStore())
  progress.begin()
  const desk = new DeskWorld(progress)
  assert.equal(desk.field.wall.phase, 'hidden')
  assert.equal(desk.field.wall.visible, false)
  progress.setWind('summer')
  tick(desk, 1.4)
  assert.equal(progress.mounted, false)
  assert.equal(desk.field.wall.phase, 'hidden')
  assert.equal(desk.field.papers[1]!.phase, 'bridge')
  assert.ok(desk.field.papers[1]!.top > desk.field.papers[1]!.config.rest.y)
  // Standing at the cabinet pad allows Option B selfie entry immediately.
  desk.place('cabinet')
  assert.equal(desk.nearby(), 'enter')
  // Once Option B selfie mounts the wall photo, WALL_TILE latches onto the corkboard frame.
  progress.mount()
  tick(desk, 0.05)
  assert.equal(desk.field.wall.phase, 'wall')
  assert.equal(desk.field.wall.visible, true)
})

test('desk • Spring Wind lifts 2-step paper stairs to the elevated 02:17 watch stand', () => {
  const progress = new WindProgress(createMainStore())
  progress.begin()
  const desk = new DeskWorld(progress)
  // Watch cannot be picked up from the desk floor below the pedestal.
  desk.pos.x = ARCHIVE.watchStand.x - 0.35
  desk.pos.z = ARCHIVE.watchStand.z
  assert.notEqual(desk.nearby(), 'watch')
  // Spring Wind forms two ascending steps beside the watch pedestal.
  progress.setWind('spring')
  tick(desk, 1.2)
  const step1 = desk.field.papers.find(p => p.tile === 5)!
  const step2 = desk.field.papers.find(p => p.tile === 2)!
  assert.ok(step1.top > 0.93 && step1.top < 0.98)
  assert.ok(step2.top > 1.04 && step2.top < 1.10)
  // Standing on top of the watch stand exposes the watch pickup interaction.
  desk.pos.x = ARCHIVE.watchStand.x
  desk.pos.y = ARCHIVE.watchStand.y
  desk.pos.z = ARCHIVE.watchStand.z
  tick(desk, 0.05)
  assert.equal(desk.platform, 'stand')
  assert.equal(desk.nearby(), 'watch')
})

test('desk • autumn detaches high-clipped lift paper, records fall, rewinds to 1.416 m and carries rider', () => {
  const progress = setup()
  const desk = new DeskWorld(progress)
  const lift = desk.field.lift
  // Starts clipped high on the brass wall bracket beside the iron ruler.
  assert.equal(lift.phase, 'clipped')
  assert.ok(Math.abs(lift.now.y - ARCHIVE.lift.peak) < 0.002)
  progress.setWind('autumn')
  desk.place('cabinet')
  tick(desk, 1.7)
  assert.equal(lift.phase, 'landed')
  assert.ok(Math.abs(lift.now.y - ARCHIVE.lift.y) < 0.002)
  assert.ok(lift.history && lift.history.fallRange() !== null)
  desk.pos.x = lift.now.x
  desk.pos.z = lift.now.z
  desk.pos.y = lift.top
  assert.ok(desk.rewind())
  tick(desk, 1.2)
  assert.equal(lift.phase, 'hold')
  assert.ok(Math.abs(lift.now.y - 1.416) < 0.002)
  assert.equal(desk.platform, 'photo-7')
})

test('tower • iron arcs connect only on B slot, return pads work, glass shatters live and ice melts in summer', () => {
  const p = new WindProgress(createMainStore())
  p.begin()
  const tower = new BellTower(p)
  // Verify honest arc connectivity: ONLY slot_b keeps all 3 spans <= IRON_ARC_REACH.
  for (const [slot, [b0, b1]] of Object.entries(IRON_TARGETS)) {
    const ok = (b0 - 420 <= IRON_ARC_REACH) && (Math.abs(b1 - b0) <= IRON_ARC_REACH) && (1265 - b1 <= IRON_ARC_REACH)
    assert.equal(ok, slot === 'slot_b', `slot ${slot} arc connectivity`)
  }
  // Return pad on entry terrace allows immediate return to 3D desk.
  tower.sim.player.x = 96
  assert.equal(tower.interact(), 'return')
  // Glass bells start intact and live-shatter when arriving on terrace 2.
  assert.equal(tower.glass[0]!.broken, false)
  tower.sim.player.on = tower.sim.slabs[2]!
  tower.sim.player.x = 2050
  tower.sim.player.y = tower.sim.slabs[2]!.y
  tower.step({ axis: 0, down: false, holdJump: false })
  assert.equal(tower.glass[0]!.broken, true)
  assert.equal(p.sawBrokenGlass, true)
  // Ice barrier blocks outside summer and melts in summer.
  tower.setSeason('spring')
  assert.equal(tower.iceBlocking, true)
  tower.setSeason('summer')
  assert.equal(tower.iceBlocking, false)
})

test('desk + tower • rubber eraser clears Terrace 1 Sketch Wall and Prism Petal Spirits support parry & winter frost-shatter', () => {
  const p = new WindProgress(createMainStore())
  p.begin()
  const desk = new DeskWorld(p)
  // Walking beside the tabletop rubber eraser exposes the eraser interaction.
  desk.pos.x = ARCHIVE.eraser.x + 0.1
  desk.pos.z = ARCHIVE.eraser.z
  assert.equal(desk.nearby(), 'eraser')

  // In 2D, Sketch Wall blocks Sylvia on Terrace 1 until scrubbed clean on the 3D desk.
  const tower = new BellTower(p)
  tower.sim.player.on = tower.sim.slabs[1]!
  tower.sim.player.y = tower.sim.slabs[1]!.y
  tower.sim.player.x = SKETCH_WALL.x - 6
  tower.step({ axis: 1, down: false, holdJump: false, pressAttack: true })
  assert.ok(tower.sim.player.x <= SKETCH_WALL.x - 20)
  assert.equal(p.sawSketchWall, true)
  assert.equal(tower.sketchThuds, 1)

  // Scrubbing to 100% clears the Sketch Wall cleanly.
  assert.equal(p.scrubErase(1.0), true)
  assert.equal(tower.sketchBlocking, false)
  assert.notEqual(desk.nearby(), 'eraser')

  // Let prior slash finish before testing Prism Petal Spirit combat.
  for (let i = 0; i < 35; i++) tower.step({ axis: 0, down: false, holdJump: false })

  // Prism Petal Spirit 1 (Weaver): slashing an incoming crystal petal parries it back and shatters the spirit.
  const weaver = tower.spirits[0]!
  assert.equal(weaver.kind, 'weaver')
  tower.sim.player.on = tower.sim.slabs[3]!
  tower.sim.player.y = tower.sim.slabs[3]!.y
  tower.sim.player.x = weaver.x - 160
  tower.sim.player.face = 1
  tower.petals.push({
    id: 99, x: tower.sim.player.x + 56, y: tower.sim.player.y - 44,
    vx: -320, vy: 0, radius: 14, spin: 0, life: 2, color: '#ffb8d9', parried: false, sourceId: weaver.id,
  })
  tower.step({ axis: 0, down: false, holdJump: false, pressAttack: true })
  assert.equal(tower.parries, 1)
  for (let i = 0; i < 60 && weaver.state !== 'defeated'; i++) {
    tower.step({ axis: 0, down: false, holdJump: false })
  }
  assert.equal(weaver.state, 'defeated')

  // Prism Petal Spirit 2 (Shield): blocks normal slash, freezes in Winter, shatters in 1 slash when frozen!
  for (let i = 0; i < 35; i++) tower.step({ axis: 0, down: false, holdJump: false })
  const shield = tower.spirits[1]!
  p.setWind('summer')
  tower.sim.player.on = tower.sim.slabs[6]!
  tower.sim.player.y = tower.sim.slabs[6]!.y
  tower.sim.player.x = shield.x - 56
  tower.sim.player.face = 1
  tower.step({ axis: 0, down: false, holdJump: false, pressAttack: true })
  assert.equal(tower.shieldClanks, 1)
  assert.equal(tower.guardDown, false)
  p.setWind('winter')
  tower.sync(0.016)
  assert.equal(shield.frostFrozen, true)
  // Clear swing cooldown before slashing frozen shield spirit.
  for (let i = 0; i < 35; i++) tower.step({ axis: 0, down: false, holdJump: false })
  tower.sim.player.x = shield.x - 56
  tower.sim.player.face = 1
  tower.step({ axis: 0, down: false, holdJump: false, pressAttack: true })
  assert.equal(tower.guardDown, true)
})

test('wall-selfie • reuses full 5-beat selfie-entry progression cleanly', () => {
  const f0 = evaluateWallSelfieFrame(0)
  const f1 = evaluateWallSelfieFrame(WALL_SELFIE_TIMELINE.shutterAt + 0.35)
  const f2 = evaluateWallSelfieFrame(WALL_SELFIE_TIMELINE.flightStart + 0.5)
  const f3 = evaluateWallSelfieFrame(WALL_SELFIE_TIMELINE.crossStart + 0.4)
  const f4 = evaluateWallSelfieFrame(WALL_SELFIE_TIMELINE.diveEnd)
  assert.equal(f0.absorbProgress, 0)
  assert.ok(f1.absorbProgress > 0.2 && f1.poseWeight === 1)
  assert.ok(f2.flightProgress > 0.2 && f2.developProgress > 0.4)
  assert.ok(f3.seamGlow > 0.5 && f3.drainProgress > 0.3 && f3.crossProgress > 0.3)
  assert.equal(f4.done, true)
  assert.equal(f4.diveProgress, 1)
})
