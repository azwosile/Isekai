import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync } from 'node:fs'
import { createMainStore } from '../../bridge/integration.ts'
import { openingNarration } from '../../demos/opening-chapter1/narration.ts'
import { windNarration } from '../../levels/windclock/narration.ts'
import { WindProgress } from '../../levels/windclock/progress.ts'
import { DeskWorld } from '../../levels/windclock/desk.ts'
import { solve } from '../../world2d/season-rooms/solutions-ch12.ts'
import { BellTower, SKETCH_WALLS } from '../../levels/windclock/tower.ts'
import { COURSE_STEP, createSeasonSimulation, enterRoom, stepSeasonSimulation } from '../../world2d/season-course.ts'
import { lines } from './lines.ts'
import { Narrator } from './narrator.ts'

function setup() {
  const clips = Object.fromEntries(Object.keys(lines).map(id => ['./voice/' + id + '.mp3', id]))
  const label = { textContent: '', dataset: {} }
  const player = { ended: false, paused: true, src: '',
    async play() { this.paused = this.ended = false }, pause() { this.paused = true } }
  const v = new Narrator(clips, label as HTMLElement, player as unknown as HTMLAudioElement)
  function end() { player.ended = true; v.tick(0); v.tick(1) }
  return { v, end, player, label }
}

test('every approved line has a local recording', () => {
  assert.equal(Object.keys(lines).length, 33)
  for (const id of Object.keys(lines)) {
    const dir = id.startsWith('a') ? 'demos/opening-chapter1' : 'levels/windclock'
    assert.ok(existsSync(new URL(`../../${dir}/voice/${id}.mp3`, import.meta.url)), id)
  }
})

test('no overlapping clips, stale reminders, duplicate lines or clocks during pause', () => {
  const { v, end, player, label } = setup()
  let valid = true
  v.say('a01')
  v.say('a01a', () => valid)
  v.tick(0)
  assert.equal(label.textContent, lines.a01)
  v.pause(true)
  assert.ok(player.paused)
  v.tick(30)
  v.pause(false)
  valid = false
  v.tick(30)
  assert.equal(v.active, 'a01')
  end()
  v.say('a01')
  v.tick(1)
  assert.equal(v.active, null)
  v.reset()
  v.say('a01')
  v.tick(0)
  assert.equal(v.active, 'a01')
  v.skip()
  assert.ok(!v.busy && player.paused)
})

test('bedside waits for the first reminder to finish plus five seconds', () => {
  const { v, end } = setup()
  const s = openingNarration(v, () => 'roam')
  const bed = (dt: number) => { s.roam(dt, -0.5, 0.2, false); v.tick(dt) }
  bed(14)
  assert.equal(v.active, null)
  bed(1)
  assert.equal(v.active, 'a01a')
  bed(25)
  assert.equal(v.active, 'a01a')
  end()
  bed(3)
  assert.equal(v.active, null)
  bed(1)
  bed(0)
  assert.equal(v.active, 'a01b')
})

test('camera in sight, hesitation, then back through the doorway', () => {
  const { v, end } = setup()
  const s = openingNarration(v, () => 'roam')
  s.roam(4, 2, 5, false)
  v.tick(0)
  assert.equal(v.active, null)
  s.roam(1, 2, 5, true)
  v.tick(0)
  assert.equal(v.active, 'a02')
  end()
  s.roam(15, 2, 5, true)
  v.tick(0)
  assert.equal(v.active, 'a02a')
  end()
  s.roam(1, 2, 4, false)
  s.roam(1, 0, 0, false)
  v.tick(0)
  assert.equal(v.active, 'a02b')
  end()
  s.roam(60, -0.5, 0.2, false)
  v.tick(0)
  assert.equal(v.active, null)
})

test('first course: first bell, second successful hit, wind, thorns, broken step and finale', () => {
  const { v, end } = setup()
  const s = openingNarration(v, () => 'level1')
  const sim = createSeasonSimulation({ acUnlocked: true })
  function walk(x: number) {
    sim.player.x = sim.rooms[sim.roomIndex]!.originX + x
    s.course(sim)
    v.tick(0)
  }
  walk(140)
  assert.equal(v.active, 'a06')
  end()
  s.event({ type: 'respawn', reason: 'fall', x: 0, y: 0 }, sim)
  v.tick(0)
  assert.equal(v.active, 'a06a')
  end()
  walk(830)
  assert.equal(v.active, 'a07')
  end()
  const ring = () => s.event({ type: 'bellHit', kind: 'vine', id: 0, x: 0, y: 0, chain: 1, precise: true }, sim)
  ring()
  enterRoom(sim, 1)
  const thorn = () => s.event({ type: 'respawn', reason: 'thorns', x: 0, y: 0 }, sim)
  thorn()
  v.tick(0)
  assert.equal(v.active, null)
  ring()
  v.tick(0)
  assert.equal(v.active, 'a07a')
  end()
  enterRoom(sim, 2)
  walk(200)
  assert.equal(v.active, 'a08')
  end()
  enterRoom(sim, 3)
  thorn()
  v.tick(0)
  assert.equal(v.active, 'a09')
  end()
  enterRoom(sim, 4)
  walk(500)
  assert.equal(v.active, null)
  sim.slabs.find(a => a.kind === 'crumbling')!.brokenTimer = 1
  walk(500)
  assert.equal(v.active, 'a09a')
  end()
  enterRoom(sim, 7)
  walk(140)
  assert.equal(v.active, 'a10')
})

function wind() {
  const audio = setup()
  const p = new WindProgress(createMainStore())
  p.begin()
  const d = new DeskWorld(p)
  const t = new BellTower(p)
  let paper = false
  const story = windNarration(audio.v, d, () => paper)
  function desk(dt = 0.05) {
    paper = false
    story.desk(dt)
    audio.v.tick(dt)
  }
  function tower(dt = 0.05) {
    paper = true
    story.tower(dt, t, { cam: 1800, width: 1600, lift: 400, height: 900 })
    audio.v.tick(dt)
  }
  return { ...audio, p, t, d, desk, tower }
}

test('only summer papers make a bridge, only real erasing starts the plea', () => {
  const { v, end, d, desk, p } = wind()
  p.setWind('spring')
  for (let i = 0; i < 12; i++) d.update(0.1, 0, 0, false)
  desk(5)
  assert.equal(v.active, 'b01')
  end()
  p.setWind('summer')
  for (let i = 0; i < 12; i++) d.update(0.1, 0, 0, false)
  desk()
  assert.equal(v.active, 'b02')
  end()
  desk()
  assert.equal(v.active, null)
  p.scrubErase(0.1)
  desk()
  assert.equal(v.active, 'b07')
})

test('selfie, both iron gaps, and returning to the rail prompt in order', async () => {
  const { v, end, p, desk, tower, d } = wind()
  d.place('cabinet')
  desk()
  assert.equal(v.active, 'b03')
  end()
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  p.markVisitedTower()
  tower()
  assert.equal(v.active, 'b04')
  end()
  p.triedUnalignedIron = true
  tower()
  assert.equal(v.active, 'b04a')
  end()
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  d.place('desk')
  desk()
  assert.equal(v.active, 'b05')
  end()
  p.setSlot('slot_b')
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  assert.ok(p.activate(1))
  p.markSawUpperIronGap()
  tower()
  assert.equal(v.active, 'b08b')
})

test('pre-aligned bells and owned watch suppress hints, draft needs three hits', async () => {
  const { v, end, tower, p, t } = wind()
  p.setSlot('slot_b')
  p.triedUnalignedIron = true
  tower()
  assert.equal(v.active, 'b04')
  end()
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  assert.ok(p.activate(1))
  p.markSawSketchWall()
  t.sketchThuds = 2
  tower()
  assert.equal(v.active, 'b06')
  end()
  tower()
  assert.equal(v.active, null)
  t.sketchThuds++
  tower()
  assert.equal(v.active, 'b06a')
  end()
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  p.setSlot('slot_c')
  p.takeWatch()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  p.markSawUpperIronGap()
  p.markSawBrokenGlass()
  t.spirits[0]!.state = 'defeated'
  t.glass[0]!.triggerShatter()
  tower()
  assert.equal(v.active, null)
})

test('monster gets priority, no watch reminder until the fight is over', () => {
  const { v, end, tower, p, t } = wind()
  tower()
  end()
  t.sim.player.x = 2225
  t.sim.player.y = 64
  t.glass[0]!.triggerShatter()
  p.markSawBrokenGlass()
  tower(1.9)
  assert.equal(v.active, null)
  tower(0.1)
  assert.equal(v.active, 'b08')
  end()
  tower(3)
  assert.equal(v.active, null)
  t.spirits[0]!.state = 'defeated'
  tower()
  assert.equal(v.active, 'b08a')
})

test('watch hint waits for two actual unsuccessful jumps on the cabinet', async () => {
  const { v, end, p, d, desk } = wind()
  p.takeWatch()
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  p.activate(1)
  p.activate(2)
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  p.finishReturn('terminal')
  d.place('cabinet')
  const jump = () => {
    d.jump()
    for (let i = 0; i < 13; i++) { d.update(0.05, 0, 0, false); desk() }
  }
  jump()
  assert.equal(v.active, null)
  jump()
  assert.equal(v.active, 'b09')
  end()
  p.takeBlueprint()
  desk()
  assert.equal(v.active, 'b10')
})


test('1-1 to 2-2: the actual input route produces the second-hit cue and drops obsolete lessons', () => {
  const { v, end } = setup()
  const story = openingNarration(v, () => 'level1')
  const sim = createSeasonSimulation({ acUnlocked: true })
  let hits = 0
  for (let step = 0; step < 2200 && sim.roomIndex < 2; step++) {
    const start = sim.events.length
    stepSeasonSimulation(sim, solve(sim), COURSE_STEP)
    for (const event of sim.events.slice(start)) {
      if (event.type === 'bellHit') hits++
      story.event(event, sim)
    }
    story.course(sim)
    v.tick(COURSE_STEP)
    if (hits < 2) assert.notEqual(v.active, 'a07a')
  }
  assert.equal(sim.roomIndex, 2)
  assert.equal(hits, 2)
  assert.equal(v.active, 'a06')
  end()
  assert.equal(v.active, 'a07a')
  end()
  assert.equal(v.active, null)
})

test('3-1 and 4-1 use actual thorn damage and timed collapse, cancel on leaving', () => {
  const { v, end } = setup()
  const story = openingNarration(v, () => 'level1')
  const sim = createSeasonSimulation({ acUnlocked: true })
  function step(axis: 0 | 1) {
    const start = sim.events.length
    stepSeasonSimulation(sim, { axis, down: false, holdJump: false }, COURSE_STEP)
    for (const event of sim.events.slice(start)) story.event(event, sim)
    story.course(sim)
    v.tick(COURSE_STEP)
  }
  enterRoom(sim, 3)
  for (let i = 0; i < 160 && !sim.thornResets; i++) step(1)
  assert.equal(v.active, 'a09')
  enterRoom(sim, 4)
  const leaf = sim.slabs.find(s => s.kind === 'crumbling')!
  sim.player.x = leaf.x + 75
  sim.player.y = leaf.y - 5
  sim.player.on = null
  for (let i = 0; i < 240 && !leaf.brokenTimer; i++) step(0)
  assert.ok(leaf.brokenTimer > 0)
  enterRoom(sim, 5)
  step(0)
  end()
  assert.equal(v.active, null)
})

test('draft reminder counts real strikes, not frames in contact with the wall', () => {
  const { t, tower, v, end } = wind()
  tower()
  end()
  const player = t.sim.player
  player.on = t.sim.slabs[1]!
  player.y = player.on.y
  player.x = SKETCH_WALLS[0].x - 6
  function strike() {
    for (let i = 0; i < 80; i++) {
      t.step({ axis: 1, down: false, holdJump: false, pressAttack: i === 0 })
      tower(COURSE_STEP)
    }
  }
  strike()
  assert.equal(v.active, 'b06')
  end()
  strike()
  assert.equal(t.sketchThuds, 2)
  assert.equal(v.active, null)
  strike()
  assert.equal(t.sketchThuds, 3)
  assert.equal(v.active, 'b06a')
})

test('leaving bed resets the 30-second countdown, leaving the room cancels queued advice', () => {
  const { v, end } = setup()
  const story = openingNarration(v, () => 'roam')
  const wait = (dt: number, x: number, z: number) => {
    story.roam(dt, x, z, false)
    v.tick(dt)
  }
  wait(15, -0.5, 0.2)
  end()
  wait(14, -0.5, 0.2)
  wait(1, 2, 2)
  wait(29, -0.5, 0.2)
  assert.equal(v.active, null)
  v.say('a01')
  v.tick(0)
  wait(1, -0.5, 0.2)
  wait(1, 2, 5)
  end()
  assert.equal(v.active, null)
})

test('magnet and watch changes invalidate prompts already waiting behind another clip', async () => {
  const { tower, p, t, v, end } = wind()
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  assert.ok(p.activate(1))
  p.markSawUpperIronGap()
  p.markSawBrokenGlass()
  t.glass[0]!.triggerShatter()
  t.spirits[0]!.state = 'defeated'
  tower()
  assert.equal(v.active, 'b04')
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  p.setSlot('slot_c')
  p.takeWatch()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  end()
  assert.equal(v.active, null)
})

test('the drifter must stay on screen continuously, and a defeated enemy never gets an attack cue', () => {
  const { tower, t, v, end } = wind()
  tower()
  end()
  t.sim.player.x = 2225
  t.sim.player.y = 64
  tower(1.9)
  t.sim.player.x = 100
  tower(0.2)
  t.sim.player.x = 2225
  tower(1.8)
  assert.equal(v.active, null)
  t.spirits[0]!.state = 'defeated'
  tower(3)
  assert.equal(v.active, null)
})
