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
  function end() { player.ended = true; v.tick(0); v.tick(2) }
  return { v, end, player, label }
}

test('a stalled final line keeps its subtitle but eventually releases the chapter', () => {
  const { v, label, player } = setup()
  v.say('b11')
  v.tick(0)
  v.pause(true)
  v.tick(40, true)
  v.pause(false)
  v.tick(3, true)
  assert.equal(player.paused, false)
  v.tick(1, true)
  assert.equal(player.paused, true)
  assert.equal(label.textContent, lines.b11)
  v.tick(10, true)
  assert.equal(v.busy, false)
  assert.ok(v.finished('b11'))
})

test('every approved line has a local recording', () => {
  assert.equal(Object.keys(lines).length, 85)
  assert.ok(!('ax07' in lines))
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
    story.desk(dt, t)
    audio.v.tick(dt)
  }
  function tower(dt = 0.05) {
    paper = true
    story.tower(dt, t, { cam: 1800, width: 1600, lift: 400, height: 900 })
    audio.v.tick(dt)
  }
  return { ...audio, p, t, d, desk, tower, story }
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
  assert.equal(v.active, 'axN05')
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

test('two seconds of active time from the end of a line, no lost reactions in the gap', () => {
  const { v, player } = setup()
  v.aside('bx08', () => true)
  v.say('b02')
  v.tick(0)
  assert.equal(v.active, 'b02')
  v.tick(20)
  player.ended = true
  v.tick(0)
  v.tick(1.75)
  v.pause(true)
  v.tick(15)
  v.pause(false)
  assert.equal(v.active, null)
  v.tick(0.25)
  assert.equal(v.active, 'bx08')
  player.ended = true
  v.tick(0)
  v.tick(1)
  v.aside('bx14', () => true)
  v.tick(0.99)
  assert.equal(v.active, null)
  v.tick(0.01)
  assert.equal(v.active, 'bx14')
  v.say('b11')
  v.cancelAside()
  v.tick(0)
  assert.equal(v.active, 'b11')
})

test('wave waits for opening, a new gesture must follow the complete first response within ten seconds', () => {
  for (const wait of [2, 11]) {
    const { v, end } = setup()
    const s = openingNarration(v, () => 'roam')
    const wave = (yes: boolean) => { s.roam(0.01, 0, 0, false, yes); v.tick(0) }
    v.say('a01')
    wave(true)
    assert.equal(v.active, 'a01')
    end()
    assert.equal(v.active, 'ax01')
    wave(false)
    wave(true)
    end()
    wave(true)
    assert.equal(v.active, null)
    v.tick(wait)
    wave(false)
    wave(true)
    assert.equal(v.active, wait === 2 ? 'ax02' : null)
  }
})

test('four seasons in place must return to the original season in five seconds', () => {
  for (const time of [4, 6]) {
    const { v, end } = setup()
    const s = openingNarration(v, () => 'level1')
    const sim = createSeasonSimulation({ acUnlocked: true })
    v.say('a06')
    v.tick(0)
    end()
    s.course(sim)
    for (const season of ['spring', 'summer', 'winter', 'autumn'] as const) {
      if (season === 'autumn') sim.clock = time
      sim.season = season
      s.course(sim)
      v.tick(0)
    }
    assert.equal(v.active, time === 4 ? 'ax03' : null)
  }
})

test('frozen bank waits four seconds and the far bank reply yields to the bell tutorial', () => {
  for (const waitForLesson of [true, false]) {
    const { v, end } = setup()
    const s = openingNarration(v, () => 'level1')
    const sim = createSeasonSimulation({ acUnlocked: true })
    sim.season = 'winter'
    const move = (slab: string, x: number) => {
      sim.player.on = sim.slabs.find(p => p.label === slab)!
      sim.player.x = sim.rooms[0]!.originX + x
      s.course(sim)
      v.tick(0)
    }
    move('霜岸', 155)
    end()
    sim.clock = 3.9
    move('霜岸', 155)
    assert.equal(v.active, null)
    sim.clock = 4
    move('霜岸', 155)
    assert.equal(v.active, 'ax04')
    end()
    move('冻溪', 790)
    assert.equal(v.active, 'a07')
    if (waitForLesson) end()
    move('花岸', 850)
    assert.equal(v.active, waitForLesson ? 'ax05' : 'a07')
    end()
    assert.equal(v.active, null)
  }
})

test('two wrong seasons count only after the autumn hint ends', () => {
  const { v, end } = setup()
  const s = openingNarration(v, () => 'level1')
  const sim = createSeasonSimulation({ acUnlocked: true })
  enterRoom(sim, 2)
  sim.player.x = sim.rooms[2]!.originX + 210
  s.course(sim)
  v.tick(0)
  assert.equal(v.active, 'a08')
  end()
  sim.season = 'spring'
  s.course(sim)
  v.tick(0)
  assert.equal(v.active, null)
  sim.season = 'winter'
  s.course(sim)
  v.tick(0)
  assert.equal(v.active, 'ax06')
})

test('walk back from mid-bridge or dismantle twice, never both and never after recovery', () => {
  for (const how of ['walk', 'recover', 'dismantle']) {
    const { v, end, d, desk, p } = wind()
    const build = () => {
      p.setWind('summer')
      for (let i = 0; i < 12; i++) d.update(0.1, 0, 0, false)
      desk()
    }
    build()
    end()
    if (how !== 'dismantle') {
      d.pos.z = 5.76
      desk()
      if (how === 'recover') d.recoveries++
      d.place('desk')
      desk()
      assert.equal(v.active, how === 'walk' ? 'bx08' : null)
      if (how === 'recover') continue
      end()
    }
    p.setWind('spring')
    desk()
    build()
    p.setWind('autumn')
    desk()
    assert.equal(v.active, how === 'walk' ? null : 'bx09')
  }
})

test('lower magnet must settle, leave B and remain away for two full seconds', () => {
  const { v, end, desk, p, t } = wind()
  p.markVisitedTower()
  p.triedUnalignedIron = true
  p.mount()
  p.setSlot('slot_b')
  desk()
  p.setSlot('slot_c')
  desk(2.2)
  assert.equal(v.active, null)
  p.setSlot('slot_b')
  t.sync(0, true)
  desk()
  p.setSlot('slot_a')
  desk()
  desk(1.9)
  assert.equal(v.active, null)
  p.setSlot('slot_b')
  desk()
  desk(2.1)
  assert.equal(v.active, null)
  p.setSlot('slot_c')
  desk()
  desk(2)
  assert.equal(v.active, 'bx10')
  end()
})

test('walk through the first erased arch, and restore a bell outside combat', () => {
  const { v, end, t, tower, p } = wind()
  p.scrubErase(1)
  p.takeWatch()
  t.sim.section = 1
  t.sim.player.y = 390
  t.sim.player.x = SKETCH_WALLS[0].x - 10
  tower()
  end()
  t.sim.player.x += 80
  tower()
  assert.equal(v.active, 'bx11')
  end()
  const bell = t.glass[0]!
  bell.triggerShatter()
  bell.update(0.5)
  bell.start()
  tower()
  assert.equal(v.active, null)
  bell.update(0.5)
  tower()
  assert.equal(v.active, 'bx12')
})

test('riding the rewound lift and hesitating after the blueprint prompt', async () => {
  const { v, end, d, desk, p } = wind()
  p.takeWatch()
  p.mount()
  await p.store.switchTo('world_2d', 'wall-photo', () => true)
  p.activate(1)
  p.activate(2)
  await p.store.switchTo('reality_3d', 'mini-printer', () => true)
  p.finishReturn('terminal')
  p.setWind('autumn')
  d.place('cabinet')
  for (let i = 0; i < 20; i++) d.update(0.1, 0, 0, false)
  const lift = d.field.lift
  Object.assign(d.pos, { x: lift.now.x, y: lift.top, z: lift.now.z })
  assert.ok(d.rewind())
  desk()
  assert.equal(v.active, 'bx13')
  end()
  p.takeBlueprint()
  d.place('desk')
  Object.assign(d.pos, { x: 1.54, z: 7.12 })
  desk()
  assert.equal(v.active, 'b10')
  end()
  desk(2.9)
  assert.equal(v.active, null)
  desk(0.1)
  assert.equal(v.active, 'bx14')
})

test('an invalid wave can be retried, a completed greeting cannot repeat', () => {
  const { v, end } = setup()
  const story = openingNarration(v, () => 'roam')
  const wave = (on: boolean) => { story.roam(0.1, 0, 0, false, on); v.tick(0.1) }
  v.say('a01')
  wave(true)
  wave(false)
  end()
  assert.equal(v.active, null)
  wave(true)
  assert.equal(v.active, 'ax01')
  end()
  wave(false)
  wave(true)
  assert.equal(v.active, 'ax02')
  end()
  wave(false)
  wave(true)
  assert.equal(v.active, 'axN01')
  end()
  for (let i = 0; i < 3; i++) { wave(false); wave(true) }
  assert.equal(v.active, 'axN01a')
  end()
  wave(false)
  wave(true)
  assert.equal(v.active, null)
})

test('a cancelled bank wait restarts from zero after thawing and refreezing', () => {
  const { v, end } = setup()
  const story = openingNarration(v, () => 'level1')
  const sim = createSeasonSimulation({ acUnlocked: true })
  sim.player.on = sim.rooms[0]!.entrySlab
  sim.player.x = sim.rooms[0]!.entryX + 120
  function at(clock: number, season: 'winter' | 'spring') {
    sim.clock = clock
    sim.season = season
    story.course(sim)
    v.tick(0)
  }
  at(0, 'winter')
  at(4, 'winter')
  at(5, 'spring')
  end()
  at(6, 'winter')
  at(9.9, 'winter')
  assert.equal(v.active, null)
  at(10, 'winter')
  assert.equal(v.active, 'ax04')
})

test('dismantling again after a cancelled bridge joke is eligible', () => {
  const { v, end, d, desk, p } = wind()
  function build() {
    p.setWind('summer')
    for (let i = 0; i < 12; i++) d.update(0.1, 0, 0, false)
    desk()
  }
  function remove() { p.setWind('spring'); desk() }
  build()
  end()
  remove()
  build()
  v.say('b01')
  remove()
  build()
  end()
  assert.equal(v.active, null)
  remove()
  assert.equal(v.active, 'bx09')
})

test('missing a restoration in combat does not consume the next repair', () => {
  const { v, end, p, t, tower } = wind()
  p.takeWatch()
  tower()
  end()
  const bell = t.glass[0]!
  const enemy = t.spirits[0]!
  function repair() {
    bell.shatter()
    tower()
    bell.start()
    bell.update(0.5)
    tower()
  }
  enemy.state = 'charge'
  repair()
  enemy.state = 'defeated'
  tower()
  assert.equal(v.active, null)
  repair()
  assert.equal(v.active, 'bx12')
})

test('wrong direction and terminal follow-ups wait for the preceding line', () => {
  const { v, end } = setup()
  const s = openingNarration(v, () => 'seam')
  v.say('a04')
  v.tick(0)
  end()
  s.seam(1, -1)
  v.tick(0)
  assert.equal(v.active, 'axN03')
  s.seam(6, -1)
  end()
  s.seam(4.9, -1)
  v.tick(0)
  assert.equal(v.active, null)
  s.seam(0.1, -1)
  v.tick(0)
  assert.equal(v.active, 'axN03a')
  v.reset()
  const course = openingNarration(v, () => 'level1')
  course.terminal(6)
  v.tick(0)
  assert.equal(v.active, 'axN10')
  end()
  v.tick(6)
  course.terminal(20)
  v.tick(0)
  assert.equal(v.active, 'axN10a')
})

test('a player who waits for loading gets the eraser route instead of the attack route', () => {
  const { v, p, t, tower, end } = wind()
  tower()
  end()
  p.markSawSketchWall()
  const actor = t.sim.player
  actor.on = t.sim.slabs.find(slab => slab.id === 1)!
  actor.x = SKETCH_WALLS[0].x - 24
  actor.vx = 0
  tower()
  assert.equal(v.active, 'b06')
  end()
  tower(4.9)
  assert.equal(v.active, null)
  tower(.1)
  assert.equal(v.active, 'bxN06')
  t.sketchThuds = 3
  tower()
  end()
  assert.equal(v.active, null)
  actor.on = t.sim.slabs.find(slab => slab.id === 5)!
  actor.x = SKETCH_WALLS[1].x - 24
  tower()
  assert.equal(v.active, 'bxN06a')
})

test('early B and watch, then rapid glass repair, each get their own response', () => {
  const { v, p, t, tower, end } = wind()
  p.takeWatch()
  p.setSlot('slot_b')
  tower()
  assert.equal(v.active, 'b04')
  assert.equal(v.finished('bxN03'), false)
  end()
  assert.equal(v.active, 'bxN03')
  end()
  tower()
  assert.equal(v.active, 'bxN03a')
  end()
  const glass = t.glass[0]!
  glass.triggerShatter()
  tower()
  glass.update(.5)
  glass.start()
  tower()
  glass.update(.5)
  tower()
  assert.equal(v.active, 'bxN09a')
  end()
  assert.equal(v.active, null)
})

test('old K habit needs three presses and a watch cancels a pending joke', () => {
  const { v, story, desk, p } = wind()
  story.pressK()
  story.pressK()
  desk()
  assert.equal(v.active, null)
  story.pressK()
  p.takeWatch()
  desk()
  assert.equal(v.active, null)
})

test('do not count a motionless eraser as extra strokes', () => {
  const { story, v, p, end } = wind()
  p.mount()
  p.scrubErase(1)
  story.desk(.1, undefined, true)
  v.tick(.1)
  assert.equal(v.active, 'b07')
  end()
  story.cleanStroke()
  story.desk(4, undefined, true)
  v.tick(4)
  assert.equal(v.active, null)
  for (let i = 0; i < 41; i++) {
    story.cleanStroke()
    story.desk(.1, undefined, true)
    v.tick(.1)
  }
  assert.equal(v.active, 'bxN07')
})
