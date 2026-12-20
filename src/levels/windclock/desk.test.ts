import assert from 'node:assert/strict'
import test from 'node:test'
import { createMainStore } from '../../bridge/integration.ts'
import { ARCHIVE, TABLETOP_ANCHORS as A } from '../../world3d/tabletop-anchors.ts'
import { SoundKit } from '../../shared/audio/sound-kit.ts'
import { DeskScene } from './desk-scene.ts'
import { deskGuide, towerGuide } from './guide.ts'
import { DeskWorld } from './desk.ts'
import { WindProgress, type Slot } from './progress.ts'
import {
  BellTower,
  IRON_ARC_REACH,
  LOWER_IRON_TARGETS,
  SKETCH_WALLS,
  UPPER_IRON_TARGETS,
} from './tower.ts'
import { evaluateWallSelfieFrame, WALL_SELFIE_TIMELINE } from './wall-selfie.ts'
import { evaluateBossAmbushFrame, BOSS_AMBUSH_TIMELINE } from './boss-ambush.ts'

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
  desk.place('cabinet')
  assert.equal(desk.nearby(), 'enter')
  progress.mount()
  tick(desk, 0.05)
  assert.equal(desk.field.wall.phase, 'wall')
  assert.equal(desk.field.wall.visible, true)
})

test('desk • Watch cannot be snatched by jumping from floor; Spring Wind stairs are strictly mandatory', () => {
  const progress = new WindProgress(createMainStore())
  progress.begin()
  const desk = new DeskWorld(progress)

  // Stand right against the side of the elevated book-stack pedestal and perform full jumps toward it!
  desk.pos.x = ARCHIVE.watchStand.x - ARCHIVE.watchStand.w / 2 - 0.06
  desk.pos.z = ARCHIVE.watchStand.z
  desk.jump()
  let maxY = desk.pos.y
  for (let i = 0; i < 90; i++) {
    desk.update(1 / 120, 1, 0, true)
    maxY = Math.max(maxY, desk.pos.y)
    assert.notEqual(desk.platform, 'stand', 'floor jump must never land onto watchStand')
    assert.notEqual(desk.nearby(), 'watch', 'mid-air floor jump must never expose watch pickup')
  }
  assert.ok(maxY < ARCHIVE.watchStand.y - 0.08, `floor jump peak ${maxY} must stay well below stand ${ARCHIVE.watchStand.y}`)

  // Spring Wind raises 2-step paper stairs bridging 0.827 -> 0.968 -> 1.098 -> 1.168 m cleanly.
  progress.setWind('spring')
  tick(desk, 1.2)
  const step1 = desk.field.papers.find(p => p.tile === 5)!
  const step2 = desk.field.papers.find(p => p.tile === 2)!
  assert.ok(step1.top > 0.95 && step1.top < 0.99)
  assert.ok(step2.top > 1.08 && step2.top < 1.12)

  // Only standing solidly on top of the book-stack exposes the watch pickup!
  desk.pos.x = ARCHIVE.watchStand.x
  desk.pos.y = ARCHIVE.watchStand.y
  desk.pos.z = ARCHIVE.watchStand.z
  desk.vel.y = 0
  tick(desk, 0.05)
  assert.equal(desk.platform, 'stand')
  assert.equal(desk.nearby(), 'watch')
})

test('desk • autumn detaches high-clipped lift paper, records fall, rewinds to 1.416 m and carries rider', () => {
  const progress = setup()
  const desk = new DeskWorld(progress)
  const lift = desk.field.lift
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

test('tower • unaligned magnet CANNOT be cheesed via jump + air-dash + slash; B aligns lower and C aligns upper', () => {
  // 1) Verify arc connectivity: lower gap connects ONLY on slot_b; upper gap connects ONLY on slot_c.
  for (const slot of ['none', 'slot_a', 'slot_b', 'slot_c'] as Slot[]) {
    const [l0, l1] = LOWER_IRON_TARGETS[slot]
    const lowerOk = (l0.x - 412 <= IRON_ARC_REACH) && (Math.abs(l1.x - l0.x) <= IRON_ARC_REACH) && (1398 - l1.x <= IRON_ARC_REACH)
    assert.equal(lowerOk, slot === 'slot_b', `lower slot ${slot}`)
    const [u0, u1] = UPPER_IRON_TARGETS[slot]
    const upperOk = (u0.x - 4910 <= IRON_ARC_REACH) && (Math.abs(u1.x - u0.x) <= IRON_ARC_REACH) && (5895 - u1.x <= IRON_ARC_REACH)
    assert.equal(upperOk, slot === 'slot_c', `upper slot ${slot}`)
  }

  // 2) Brutal physics sweep: try every dash-delay frame 0..55 with max speed run-up + jump + Shift dash + J mash on none/slot_a/slot_c.
  for (const unalignedSlot of ['none', 'slot_a', 'slot_c'] as Slot[]) {
    let everReachedTerrace1 = false
    for (let dashTick = 0; dashTick <= 55; dashTick += 5) {
      const p = new WindProgress(createMainStore())
      p.begin()
      if (unalignedSlot !== 'none') p.setSlot(unalignedSlot)
      const tower = new BellTower(p)
      tower.sync(0, true)
      tower.sim.player.x = 398
      tower.sim.player.vx = 486
      for (let f = 0; f < 170; f++) {
        tower.step({
          axis: 1,
          down: false,
          holdJump: f < 38,
          pressJump: f === 2,
          pressDash: f === 2 + dashTick,
          holdAttack: true,
          pressAttack: f % 14 === 0,
        })
        if (tower.sim.player.on?.id === 1) {
          everReachedTerrace1 = true
          break
        }
      }
    }
    assert.equal(everReachedTerrace1, false, `unaligned magnet (${unalignedSlot}) MUST NOT be cheesable by jump+dash!`)
  }

  // 3) Verify return pads, live glass shatter, and summer ice melt.
  const p = new WindProgress(createMainStore())
  p.begin()
  const tower = new BellTower(p)
  assert.equal(tower.sim.rooms.length, 0, 'Level 2 must clear Level 1 locked rooms')
  tower.sim.player.x = 96
  assert.equal(tower.interact(), 'return')
  assert.equal(tower.glass[0]!.broken, false)
  tower.sim.player.on = tower.sim.slabs[2]!
  tower.sim.player.x = 2210
  tower.sim.player.y = tower.sim.slabs[2]!.y
  tower.step({ axis: 0, down: false, holdJump: false })
  assert.equal(tower.glass[0]!.broken, true)
  assert.equal(p.sawBrokenGlass, true)
  tower.setSeason('spring')
  assert.equal(tower.iceBlocking, true)
  tower.setSeason('summer')
  assert.equal(tower.iceBlocking, false)
})

test('desk + tower • 2 architectural sketch drafts, 4 Prism Petal Spirits with juicy hitstop/VFX, and Boss camera projection', async () => {
  const store = createMainStore()
  const p = new WindProgress(store)
  p.begin()
  const desk = new DeskWorld(p)

  // Both Sketch Archways (#0 on Terrace 1, #1 on Terrace 5) block Sylvia until scrubbed clean on the 3D desk.
  const tower = new BellTower(p)
  tower.sim.player.on = tower.sim.slabs[1]!
  tower.sim.player.y = tower.sim.slabs[1]!.y
  tower.sim.player.x = SKETCH_WALLS[0].x - 6
  tower.step({ axis: 1, down: false, holdJump: false, pressAttack: true })
  assert.ok(tower.sim.player.x <= SKETCH_WALLS[0].x - 20)
  assert.equal(p.sawSketchWall, true)
  assert.equal(tower.sketchThuds, 1)

  assert.equal(p.scrubErase(1.0, 0), true)
  assert.equal(tower.sketchBlocking, false)
  assert.equal(tower.sketch2Blocking, true)
  assert.equal(p.scrubErase(1.0, 1), true)
  assert.equal(tower.sketch2Blocking, false)

  // All 4 Prism Petal Spirits exist (drifter, weaver, dasher, shield).
  assert.equal(tower.spirits.length, 4)
  assert.deepEqual(tower.spirits.map(s => s.kind), ['drifter', 'weaver', 'dasher', 'shield'])

  // 1) Drifter melee hit triggers crisp hitstop + shake/flash effect + impact sparks/rings + knockback + squash!
  for (let i = 0; i < 35; i++) tower.step({ axis: 0, down: false, holdJump: false })
  tower.combatEffects.length = 0
  const drifter = tower.spirits[0]!
  tower.sim.player.on = tower.sim.slabs[2]!
  tower.sim.player.y = tower.sim.slabs[2]!.y
  tower.sim.player.x = drifter.x - 56
  tower.sim.player.face = 1
  tower.step({ axis: 0, down: false, holdJump: false, pressAttack: true })
  assert.equal(drifter.hp, 1)
  assert.ok(tower.sim.freeze > 0.03, 'hit must trigger crisp hitstop')
  assert.ok(tower.combatEffects.some(e => e.sfx === 'slash' && e.shake >= 8))
  assert.ok(tower.impactSparks.length >= 12 && tower.impactRings.length >= 1)
  assert.ok(drifter.squash > 0.5 && Math.abs(drifter.knockVx) > 200)

  // 2) Weaver crystal petal parry reflects and shatters spirit.
  for (let i = 0; i < 35; i++) tower.step({ axis: 0, down: false, holdJump: false })
  const weaver = tower.spirits[1]!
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
  for (let i = 0; i < 65 && weaver.state !== 'defeated'; i++) {
    tower.step({ axis: 0, down: false, holdJump: false })
  }
  assert.equal(weaver.state, 'defeated')

  // 3) Dasher charge BREAK shatters in 1 hit!
  for (let i = 0; i < 35; i++) tower.step({ axis: 0, down: false, holdJump: false })
  const dasher = tower.spirits[2]!
  dasher.state = 'charge'
  dasher.timer = 0.2
  tower.sim.player.on = tower.sim.slabs[4]!
  tower.sim.player.y = tower.sim.slabs[4]!.y
  tower.sim.player.x = dasher.x - 56
  tower.sim.player.face = 1
  tower.step({ axis: 0, down: false, holdJump: false, pressAttack: true })
  assert.equal(dasher.state, 'defeated')
  assert.equal(tower.breaks, 1)

  // 4) Shield Spirit blocks summer slash, freezes in winter, shatters in 1 hit with FROST SHATTER!
  for (let i = 0; i < 35; i++) tower.step({ axis: 0, down: false, holdJump: false })
  const shield = tower.spirits[3]!
  p.setWind('summer')
  tower.sim.player.on = tower.sim.slabs[7]!
  tower.sim.player.y = tower.sim.slabs[7]!.y
  tower.sim.player.x = shield.x - 56
  tower.sim.player.face = 1
  tower.step({ axis: 0, down: false, holdJump: false, pressAttack: true })
  assert.equal(tower.shieldClanks, 1)
  assert.equal(tower.guardDown, false)
  p.setWind('winter')
  tower.sync(0.016)
  assert.equal(shield.frostFrozen, true)
  for (let i = 0; i < 35; i++) tower.step({ axis: 0, down: false, holdJump: false })
  tower.sim.player.x = shield.x - 56
  tower.sim.player.face = 1
  tower.step({ axis: 0, down: false, holdJump: false, pressAttack: true })
  assert.equal(tower.guardDown, true)

  // 5) Blueprint collected -> returning to desk Polaroid camera exposes 'project' finale trigger!
  p.mount()
  await store.switchTo('world_2d', 'wall-photo', () => true)
  p.activate(1)
  p.activate(2)
  await store.switchTo('reality_3d', 'mini-printer', () => true)
  p.finishReturn('terminal')
  assert.ok(p.takeBlueprint())
  desk.place('desk')
  desk.pos.x = A.polaroidCamera.x - 0.30
  desk.pos.z = A.polaroidCamera.z + 0.16
  assert.equal(desk.nearby(), 'project')
})

test('timelines • wall-selfie and Dark Sylvia Boss ambush progress cleanly across all beats', () => {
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

  const b0 = evaluateBossAmbushFrame(0.8)
  const b1 = evaluateBossAmbushFrame(BOSS_AMBUSH_TIMELINE.aimReady)
  const b2 = evaluateBossAmbushFrame(BOSS_AMBUSH_TIMELINE.shutterAt + 0.45)
  const b3 = evaluateBossAmbushFrame(BOSS_AMBUSH_TIMELINE.dropEnd - 0.2)
  const b4 = evaluateBossAmbushFrame(BOSS_AMBUSH_TIMELINE.diveEnd)
  assert.ok(b0.projAlpha > 0.8 && b0.bossAlpha === 0)
  assert.ok(b1.bossAlpha === 1 && b1.raiseWeight === 1)
  assert.ok(b2.absorbProgress > 0.2 && b2.ejectProgress > 0)
  assert.ok(b3.dropProgress > 0.5)
  assert.equal(b4.done, true)
  assert.equal(b4.diveProgress, 1)
})

test('polish · Boss strides in from room interior & Level 2 tower parkour has swaying bells + dual icicles', () => {
  const pre = evaluateBossAmbushFrame(BOSS_AMBUSH_TIMELINE.bossAppear - 0.1)
  const mid = evaluateBossAmbushFrame((BOSS_AMBUSH_TIMELINE.bossAppear + BOSS_AMBUSH_TIMELINE.bossArrive) * 0.5)
  const arr = evaluateBossAmbushFrame(BOSS_AMBUSH_TIMELINE.bossArrive)
  assert.equal(pre.walkProgress, 0)
  assert.ok(mid.walkProgress > 0.25 && mid.walkProgress < 0.75)
  assert.equal(arr.walkProgress, 1)

  const store = createMainStore()
  const p = new WindProgress(store)
  p.begin()
  const tower = new BellTower(p)
  assert.equal(tower.sim.icicles.length, 2)
  assert.ok(tower.bells[3]!.sway >= 35 && tower.bells[5]!.sway >= 40)
})

test('tower • the landing pad, relay and watch select the same actions as the guide', async () => {
  const p = setup()
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  const t = new BellTower(p)
  const player = t.sim.player
  player.on = t.sim.slabs[1]!
  t.hits.add(10)
  t.hits.add(11)
  player.x = 1410
  assert.equal(t.interaction, 'return')
  assert.equal(towerGuide(t).key, 'pad-or-node')
  player.x = 1474
  assert.ok(t.returnPad)
  assert.equal(towerGuide(t).key, 'node-1')
  assert.equal(t.interact(), 'first')
  assert.equal(t.interact(), 'return')

  player.on = t.sim.slabs[2]!
  player.x = 2215
  player.y = player.on.y
  p.setWind('summer')
  t.step({ axis: 0, down: false, holdJump: false })
  assert.equal(t.interaction, 'return')
  assert.equal(towerGuide(t).key, 'glass-rewind-1')
  assert.ok(t.canRewindGlass && t.rewind())
  assert.ok(!t.canRewindGlass)
  assert.equal(t.interaction, 'return')
})

test('tower • autumn relay clears both bells and the icicle across 51 jump timings', () => {
  const idle = { axis: 0, holdAttack: true, down: false, holdJump: false } as const
  for (let jumpX = 3300; jumpX <= 3550; jumpX += 5) {
    const p = setup()
    p.setWind('autumn')
    const t = new BellTower(p)
    const sim = t.sim
    sim.section = 3
    sim.checkpoint = { ground: sim.slabs[3]!, x: 3275 }
    t.retry()
    t.sync(0, true)
    t.spirits[1]!.state = 'defeated'
    t.glass[0]!.struck = true
    for (let f = 0; f < 59; f++) t.step(idle)
    assert.ok(t.rewind())
    for (let f = 0; f < 64; f++) t.step(idle)
    sim.events.length = 0
    let jumped = false
    for (let f = 0; f < 405 && sim.player.on?.id !== 4; f++) {
      const pressJump: boolean = !jumped && sim.player.x >= jumpX
      jumped ||= pressJump
      t.step({ ...idle, axis: 1, pressJump, holdJump: jumped })
    }
    assert.ok(!sim.events.some(e => e.type === 'respawn'), 'respawn after jump at ' + jumpX)
    assert.ok(t.hits.has(14) && t.hits.has(15))
    assert.equal(sim.player.on?.id, 4, 'jump at ' + jumpX)
  }
})

test('tower • early return after relay II keeps the wall open and the blueprint locked', async () => {
  const p = setup()
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  p.activate(1)
  p.activate(2)
  const t = new BellTower(p)
  const desk = new DeskWorld(p)
  t.sim.player.on = t.sim.slabs[5]!
  t.sim.player.x = 5980
  assert.equal(t.interact(), 'return')
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  p.finishReturn('return')
  desk.place('cabinet')
  assert.equal(desk.nearby(), 'enter')
  assert.equal(deskGuide(desk).key, 'return-terminal')
  assert.ok(!p.takeBlueprint())

  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  t.sim.player.on = t.sim.slabs[7]!
  t.sim.player.x = 7190
  assert.equal(t.interact(), null)
  t.guardSpirit.state = 'defeated'
  assert.equal(t.interact(), 'terminal')
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  p.finishReturn('terminal')
  assert.equal(desk.nearby(), null)
  assert.equal(deskGuide(desk).key, 'drop-lift')
})

test('desk • projection starts the ambush cue before the player can skip it', async () => {
  const p = setup()
  const scene = new DeskScene(p, new SoundKit())
  const desk = scene.desk
  let projections = 0
  scene.onProjectionStart = () => { projections++ }
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  p.activate(1)
  p.activate(2)
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  p.finishReturn('terminal')
  assert.ok(p.takeBlueprint())
  desk.place('desk')
  Object.assign(desk.pos, ARCHIVE.projectSpot)
  assert.equal(desk.nearby(), 'project')
  assert.equal(projections, 0)
  assert.equal(scene.interact(), 'project')
  assert.equal(projections, 1)
  assert.equal(p.projected, false)
  // The director commits projection on both skip and normal completion.
  assert.ok(p.projectBlueprint())
  assert.notEqual(scene.interact(), 'project')
  assert.equal(projections, 1)
})

test('desk • real pickup actions notify once, and completed drafts stay out of the Tab cycle', async () => {
  const p = new WindProgress(createMainStore())
  p.begin()
  const sound = new SoundKit()
  sound.muted = true
  sound.playPrintComplete = () => {} // No browser timers in the simulation.
  const scene = new DeskScene(p, sound)
  const desk = scene.desk
  const cards: string[] = []
  scene.onItemPickup = id => cards.push(id)
  const { x, y, z } = ARCHIVE.watchStand
  Object.assign(desk.pos, { x, y, z })
  tick(desk, 0.05)
  scene.interact()
  scene.interact()
  assert.deepEqual(cards, ['watch'])
  desk.place('desk')
  scene.interact()
  scene.interact()
  scene.selectMagnetSlot('slot_b')
  assert.deepEqual(cards, ['watch', 'magnet_b'])
  Object.assign(desk.pos, { x: ARCHIVE.eraser.x, y: ARCHIVE.eraser.y, z: ARCHIVE.eraser.z })
  scene.interact()
  assert.equal(scene.switchEraserZone(), 1)
  for (let i = 0; i < 6 && !p.sketch2Erased; i++) {
    scene.scrubEraserTo(i % 2 ? 0.05 : 0.35, 7.47, 1 / 60)
  }
  assert.ok(p.sketch2Erased)
  assert.equal(scene.eraserZone, 0)
  assert.equal(scene.switchEraserZone(), 0)
  scene.stopErasing()
  scene.interact()
  assert.deepEqual(cards, ['watch', 'magnet_b', 'eraser'])
  scene.stopErasing()
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  p.activate(1)
  p.activate(2)
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  p.finishReturn('terminal')
  desk.place('cabinet')
  const shelf = ARCHIVE.shelf
  Object.assign(desk.pos, { x: shelf.x, y: shelf.y, z: shelf.z })
  tick(desk, 0.05)
  scene.interact()
  assert.equal(cards.at(-1), 'blueprint')
  scene.reset()
  Object.assign(desk.pos, { x: ARCHIVE.eraser.x, y: ARCHIVE.eraser.y, z: ARCHIVE.eraser.z })
  scene.interact()
  assert.equal(cards.at(-1), 'eraser')
})
