import test from 'node:test'
import assert from 'node:assert/strict'
import { solve as solveCh12 } from './season-rooms/solutions-ch12.ts'
import { SOLVERS as SOLVERS_CH34 } from './season-rooms/solutions-ch34.ts'
import { solve as solveCh56 } from './season-rooms/solutions-ch56.ts'
import { ROOM_SPECS } from './season-rooms/index.ts'
import {
  COURSE_TERMINAL,
  COURSE_STEP,
  COURSE_ROOM_WIDTH,
  COURSE_PORTAL_BODY_OFFSET,
  COURSE_WORLD_END,
  SEASON_ORDER,
  SECTION_HINTS,
  courseRoomOriginX,
  createSeasonSimulation,
  cycleSeason,
  enterRoom,
  isSlabSolid,
  roomRequirementsMet,
  stepSeasonSimulation,
  switchSeason,
  unlockAC,
  roomIndexForSection,
  type SeasonId,
  type SeasonInput,
  type SeasonSimulation,
} from './season-course.ts'

function runSteps(sim: SeasonSimulation, ticks: number, makeInput: (tick: number) => SeasonInput): void {
  for (let i = 0; i < ticks; i++) stepSeasonSimulation(sim, makeInput(i), COURSE_STEP)
}

const NO_INPUT: SeasonInput = { axis: 0, down: false, holdJump: false }
const EXPECTED_ROOM_IDS = ['1-1', '1-2', '2-2', '3-1', '4-1', '5-2', '6-1', '6-2']
const EXPECTED_ROOM_COUNT = EXPECTED_ROOM_IDS.length
const EXPECTED_ROOM_META: readonly (readonly [chapter: number, slot: number])[] = [
  [0, 0],
  [0, 1],
  [1, 1],
  [2, 0],
  [3, 0],
  [4, 1],
  [5, 0],
  [5, 1],
]

/** Synthetic pose for mechanic fixture tests only. Room route tests never write sim.player. */
function pose(sim: SeasonSimulation, x: number, y: number, on: SeasonSimulation['player']['on'] = null): void {
  sim.player.x = x
  sim.player.y = y
  sim.player.on = on
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.invuln = 0
}

function roomOf(sim: SeasonSimulation, x: number): number {
  return sim.rooms.findIndex((room) => x >= room.originX && x < room.originX + room.width)
}

function focusRoom(sim: SeasonSimulation, roomIndex: number, season?: SeasonId): void {
  assert.ok(roomIndex >= 0, 'feature fixture must belong to a room')
  enterRoom(sim, roomIndex)
  if (season && sim.season !== season) switchSeason(sim, season)
}

test('STRICTLY NO DOUBLE-JUMP: mid-air second Jump MUST NOT jump; airDash refreshes only on ground/hit', () => {
  const sim = createSeasonSimulation({ acUnlocked: true })
  assert.equal('airJump' in sim.player, false, 'airJump property must not exist on SeasonPlayer')

  stepSeasonSimulation(sim, { axis: 0, down: false, holdJump: true, pressJump: true }, COURSE_STEP)
  assert.equal(sim.player.on, null)
  assert.ok(sim.player.vy < -900, 'Single ground jump must launch upward')

  for (let i = 0; i < 45 && sim.player.vy <= 120; i++) {
    stepSeasonSimulation(sim, { axis: 0, down: false, holdJump: false }, COURSE_STEP)
  }
  assert.equal(sim.player.on, null, 'Player must still be airborne at the apex test point')
  assert.ok(sim.player.vy > 100, 'Player must be falling before the mid-air jump attempt')
  const vyBefore = sim.player.vy
  stepSeasonSimulation(sim, { axis: 0, down: false, holdJump: true, pressJump: true }, COURSE_STEP)
  assert.ok(sim.player.vy >= vyBefore, 'Mid-air second jump MUST NOT launch upward')

  // Keep the fixture airborne inside the room (the new kill boundary is not a teleport shortcut).
  const start = sim.rooms[sim.roomIndex]!
  pose(sim, start.originX + 140, 160)
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: false, pressDash: true }, COURSE_STEP)
  assert.equal(sim.player.airDash, 0, 'Air-dash consumed in mid-air')
  runSteps(sim, 36, () => ({ axis: 0, down: false, holdJump: false }))
  assert.equal(sim.player.on, null, 'Fixture must still be airborne for the second dash attempt')
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: false, pressDash: true }, COURSE_STEP)
  assert.equal(sim.player.dash, 0, 'Cannot dash a second time before touching ground or hitting pogo target')
})

test('Dual-polarity hazards: winter thorns are safe ice, autumn thorns are lethal; icicles melt only in summer', () => {
  const thornsSim = createSeasonSimulation({ acUnlocked: true })
  const thorns = thornsSim.slabs.find((s) => s.kind === 'thorns')!
  assert.ok(thorns, 'the course must include at least one thorns layer for this rule')
  focusRoom(thornsSim, roomOf(thornsSim, thorns.x), 'autumn')
  pose(thornsSim, thorns.x + 40, thorns.y)
  stepSeasonSimulation(thornsSim, NO_INPUT, COURSE_STEP)
  assert.equal(thornsSim.thornResets, 1, 'Active thorns outside winter must trigger clean respawn')

  switchSeason(thornsSim, 'winter')
  pose(thornsSim, thorns.x + 40, thorns.y, thorns)
  runSteps(thornsSim, 45, () => ({ axis: 1, down: false, holdJump: false }))
  assert.equal(thornsSim.thornResets, 1, 'Winter snow-capped thorns must be safe')
  assert.equal(thornsSim.player.onIce, true, 'Winter thorns expose the ice surface')
  stepSeasonSimulation(thornsSim, { axis: 1, down: false, holdJump: true, pressJump: true }, COURSE_STEP)
  assert.equal(thornsSim.iceSlideJumps, 1, 'Jumping out of an ice slide must count as an ice-slide jump')
  assert.ok(thornsSim.player.vx >= 590, `Ice-slide jump must add horizontal speed, got ${thornsSim.player.vx}`)

  const iceSim = createSeasonSimulation({ acUnlocked: true })
  const icicle = iceSim.icicles[0]!
  assert.ok(icicle, 'the course must include at least one hanging icicle for this rule')
  focusRoom(iceSim, roomOf(iceSim, icicle.x), 'autumn')
  pose(iceSim, icicle.x + icicle.w / 2, icicle.y + icicle.h - 20)
  stepSeasonSimulation(iceSim, NO_INPUT, COURSE_STEP)
  assert.equal(iceSim.icicleResets, 1, 'Hanging icicle outside summer must trigger clean respawn')

  switchSeason(iceSim, 'summer')
  pose(iceSim, icicle.x + icicle.w / 2, icicle.y + icicle.h - 20)
  runSteps(iceSim, 12, () => NO_INPUT)
  assert.equal(iceSim.icicleResets, 1, 'Summer must melt the hanging icicle completely')
})

test('Seasonal mechanics: sinking lotus, crumbling leaf, vine chime, bud down-slash, and autumn tailwind', () => {
  const lotusSim = createSeasonSimulation({ acUnlocked: true })
  const lotus = lotusSim.slabs.find((s) => s.kind === 'lotus')!
  assert.ok(lotus, 'the course must include a sinking lotus for this rule')
  focusRoom(lotusSim, roomOf(lotusSim, lotus.x), 'summer')
  assert.equal(isSlabSolid(lotus, 'summer'), true)
  assert.equal(isSlabSolid(lotus, 'autumn'), false)
  pose(lotusSim, lotus.x + lotus.w / 2, lotus.y, lotus)
  runSteps(lotusSim, 62, () => NO_INPUT)
  assert.ok(lotus.brokenTimer > 0, 'Lotus pad must sink after its 0.45s lifetime')
  assert.equal(lotusSim.lotusTouches, 1)

  const crumbleSim = createSeasonSimulation({ acUnlocked: true })
  const crumble = crumbleSim.slabs.find((s) => s.kind === 'crumbling')!
  assert.ok(crumble, 'the course must include a crumbling leaf for this rule')
  focusRoom(crumbleSim, roomOf(crumbleSim, crumble.x), 'autumn')
  assert.equal(isSlabSolid(crumble, 'autumn'), true)
  assert.equal(isSlabSolid(crumble, 'spring'), false)
  pose(crumbleSim, crumble.x + crumble.w / 2, crumble.y, crumble)
  runSteps(crumbleSim, 72, () => NO_INPUT)
  assert.ok(crumble.brokenTimer > 0, 'Crumbling leaf must break after its 0.55s lifetime')
  assert.equal(crumbleSim.crumbleTouches, 1)

  const vineSim = createSeasonSimulation({ acUnlocked: true })
  const vine = vineSim.bells.find((b) => b.kind === 'vine')!
  assert.ok(vine, 'the course must include a vine chime for this rule')
  focusRoom(vineSim, roomOf(vineSim, vine.x), 'autumn')
  runSteps(vineSim, 40, () => NO_INPUT)
  assert.ok(vine.y < vine.baseY - 120, 'Vine chime must retract outside spring')
  switchSeason(vineSim, 'spring')
  assert.equal(vine.y, vine.baseY, 'Vine chime must snap down to its base position in spring')

  const budSim = createSeasonSimulation({ acUnlocked: true })
  const bud = budSim.buds[0]!
  assert.ok(bud, 'the course must include a spring bud for this rule')
  focusRoom(budSim, roomOf(budSim, bud.x), 'spring')
  const beforeBounces = budSim.budBounces
  pose(budSim, bud.x, bud.y - 90)
  budSim.player.vy = 80
  stepSeasonSimulation(budSim, { axis: 0, down: true, holdJump: false, pressAttack: true }, COURSE_STEP)
  assert.equal(budSim.budBounces, beforeBounces, 'Down-slash must not bounce off a blossom bud or grant a jump')
  assert.ok(budSim.player.vy >= 0, 'Down-slash must leave the fall physics intact, not turn it into an upward launch')
  pose(budSim, bud.x, bud.y - 35)
  budSim.player.vy = 80
  stepSeasonSimulation(budSim, NO_INPUT, COURSE_STEP)
  assert.ok(budSim.budBounces >= beforeBounces + 1, 'Normal contact with a bloomed bud must still bounce')
  assert.ok(budSim.player.vy <= -1200, 'Normal contact uses the regular spring bounce, not a down-slash boost')
  assert.ok(budSim.aerialCombo >= 1)

  const windSim = createSeasonSimulation({ acUnlocked: true })
  const wind = windSim.tailwinds[0]!
  assert.ok(wind, 'the course must include an autumn tailwind tunnel for this rule')
  focusRoom(windSim, roomOf(windSim, wind.x), 'autumn')
  pose(windSim, wind.x + 30, wind.y + 80)
  runSteps(windSim, 12, () => ({ axis: 0, down: false, holdJump: true }))
  assert.equal(windSim.player.inTailwind, true, 'Autumn player inside the tunnel must be carried by the tailwind')
  assert.ok(windSim.player.vx > 0, 'Tailwind should carry even with no horizontal input')

  const summerWindSim = createSeasonSimulation({ acUnlocked: true })
  focusRoom(summerWindSim, roomOf(summerWindSim, wind.x), 'summer')
  pose(summerWindSim, wind.x + 30, wind.y + 80)
  stepSeasonSimulation(summerWindSim, { axis: 0, down: false, holdJump: true }, COURSE_STEP)
  assert.equal(summerWindSim.player.inTailwind, false, 'Tailwind is autumn-only')
})

test('Locked before AC snap, unlocks cleanly on AC snap', () => {
  const sim = createSeasonSimulation({ acUnlocked: false })
  assert.equal(sim.season, 'autumn')
  assert.equal(switchSeason(sim, 'winter'), false)
  unlockAC(sim)
  assert.equal(switchSeason(sim, 'winter'), true)
  assert.equal(cycleSeason(sim), true)
  assert.equal(sim.season, 'spring')
})

test('2-2 回旋秋铃 is a forced leftward return even when swung while facing right', () => {
  const sim = createSeasonSimulation({ acUnlocked: true })
  const roomIndex = sim.rooms.findIndex((room) => room.id === '2-2')
  enterRoom(sim, roomIndex)
  switchSeason(sim, 'autumn')
  const room = sim.rooms[roomIndex]!
  const bell = sim.bells.find(
    (candidate) => candidate.kind === 'autumn' && candidate.x > room.originX + 1100 && candidate.x < room.originX + room.width,
  )!
  assert.equal(bell.forceDir, -1)
  pose(sim, bell.x - 100, bell.y + 20)
  sim.player.vx = 120
  sim.player.face = 1
  const before = sim.events.length
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: true, pressAttack: true }, COURSE_STEP)
  assert.ok(sim.events.slice(before).some((event) => event.type === 'bellHit' && event.id === bell.id))
  assert.ok(sim.player.vx < 0, 'Return bell must throw left even when the swing was right-facing')
  assert.equal(sim.player.face, -1)
})

test('Room-chain invariants: 8 single-exit rising rooms, minimal surfaces, six leaves, terminal on top', () => {
  const sim = createSeasonSimulation({ acUnlocked: true })
  assert.equal(sim.rooms.length, EXPECTED_ROOM_COUNT)
  assert.deepEqual(sim.rooms.map((room) => room.id), EXPECTED_ROOM_IDS)
  assert.equal(sim.slabs.length, new Set(sim.slabs.map((s) => s.id)).size)
  assert.equal(sim.bells.length, new Set(sim.bells.map((b) => b.id)).size)
  assert.ok(sim.slabs.length <= 45, `room budget: ${sim.slabs.length} slabs must stay at or below 45 (old map had 56)`)
  assert.equal(sim.leaves.length, 6)
  assert.deepEqual(sim.leaves.map((l) => l.id).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5])
  assert.equal(sim.guards.length, 0, 'this single-route rewrite has no skip-able guard sides')

  let upwardExits = 0
  for (const room of sim.rooms) {
    assert.equal(room.index, sim.rooms.indexOf(room))
    assert.deepEqual([room.chapter, room.slot], EXPECTED_ROOM_META[room.index])
    assert.equal(room.originX, courseRoomOriginX(room.index))
    assert.equal(room.width, COURSE_ROOM_WIDTH)
    assert.equal(room.entrySlab.kind, 'stone')
    assert.ok(room.entrySlab.x <= room.entryX && room.entryX <= room.entrySlab.x + room.entrySlab.w)
    assert.ok(room.requiredSeasons.length >= 1, `${room.id} needs a mandatory season switch`)

    const roomSlabs = sim.slabs.filter((s) => s.x >= room.originX && s.x < room.originX + room.width)
    const roomBells = sim.bells.filter((b) => b.x >= room.originX && b.x < room.originX + room.width)
    assert.ok(roomSlabs.length <= 5, `${room.id} has too many surfaces: ${roomSlabs.length}`)
    assert.equal(new Set(roomSlabs.map((s) => s.label)).size, roomSlabs.length)
    for (const s of roomSlabs) {
      assert.ok(s.x >= room.originX && s.x + s.w <= room.originX + room.width, `${room.id} slab must stay inside room`)
      assert.ok(s.y >= 0 && s.y <= room.height, `${room.id} slab y outside room`)
    }
    for (const b of roomBells) {
      assert.ok(b.x >= room.originX && b.x < room.originX + room.width)
      assert.ok(b.targetX >= room.originX && b.targetX < room.originX + room.width)
    }
    assert.deepEqual(
      [...room.requiredBellIds].sort((a, b) => a - b),
      roomBells.map((b) => b.id).sort((a, b) => a - b),
      `${room.id}: every bell must be required and every required bell must exist`,
    )
    assert.equal(new Set(room.requiredBellKeys).size, room.requiredBellKeys.length)

    if (room.index < sim.rooms.length - 1) {
      assert.ok(room.portal, `${room.id} must have a portal`)
      assert.ok(!room.terminal, `${room.id} is not the final room`)
      assert.ok(room.portal.r > 0)
      assert.ok(room.portal.x - room.portal.r >= room.originX && room.portal.x + room.portal.r <= room.originX + room.width)
      assert.ok(room.portal.y - room.portal.r >= 0 && room.portal.y + room.portal.r <= room.height)
      if (room.portal.y < room.entrySlab.y - 140) upwardExits++
    } else {
      assert.equal(room.portal, undefined, 'final room must not auto-advance')
      assert.ok(room.terminal, 'final room must end at the top printer terminal')
      assert.equal(room.terminal.slab.kind, 'stone')
      assert.ok(room.terminal.x >= room.terminal.slab.x && room.terminal.x <= room.terminal.slab.x + room.terminal.slab.w)
      assert.equal(room.terminal.y, room.terminal.slab.y)
      assert.ok(room.terminal.y <= room.entrySlab.y - 300, 'printer must be clearly above the final-room entry')
      assert.equal(COURSE_TERMINAL.x, room.terminal.x)
      assert.equal(COURSE_TERMINAL.y, room.terminal.y)
    }
  }
  assert.equal(upwardExits, sim.rooms.length - 1, `every portal must sit well above its entry, got ${upwardExits}`)
  assert.ok(sim.slabs.every((s) => s.x + s.w <= COURSE_WORLD_END), 'all slabs must lie inside the allocated slots')
  for (let section = 0; section < 6; section++) {
    assert.equal(sim.rooms[roomIndexForSection(section)]!.chapter, section)
  }
  assert.equal(roomIndexForSection(6), sim.rooms.length - 1)
})

test('Portal/terminal gate: a room goal is inert until its required seasons and bells were actually done', () => {
  for (let index = 0; index < EXPECTED_ROOM_COUNT; index++) {
    const sim = createSeasonSimulation({ acUnlocked: true, room: index })
    const room = sim.rooms[index]!
    assert.equal(roomRequirementsMet(sim), false, `${room.id} requirements must reset on room entry`)
    if (room.portal) {
      sim.player.x = room.portal.x
      sim.player.y = room.portal.y + COURSE_PORTAL_BODY_OFFSET
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.on = null
      stepSeasonSimulation(sim, NO_INPUT, COURSE_STEP)
      assert.equal(sim.roomIndex, index, `${room.id} must not clear while its required events are incomplete`)
      assert.equal(sim.events.some((event) => event.type === 'roomClear'), false)
    } else {
      assert.ok(room.terminal)
      sim.player.x = COURSE_TERMINAL.x
      sim.player.y = COURSE_TERMINAL.y
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.on = room.terminal.slab
      stepSeasonSimulation(sim, NO_INPUT, COURSE_STEP)
      assert.equal(sim.nearTerminal, false, `${room.id} terminal must stay locked before winter→spring→summer→autumn`)
      assert.notEqual(sim.section, 6)
    }
  }
})

test('Ordered-season gate survives stray early presses: later in-order switches still count', () => {
  for (let index = 0; index < EXPECTED_ROOM_COUNT; index++) {
    for (const stray of SEASON_ORDER) {
      const sim = createSeasonSimulation({ acUnlocked: true, room: index })
      const room = sim.rooms[index]!
      if (stray !== room.entrySeason) switchSeason(sim, stray)
      for (const season of room.requiredSeasons) switchSeason(sim, season)
      sim.roomHitBellIds.push(...room.requiredBellIds)
      assert.equal(roomRequirementsMet(sim), true, `${room.id}: stray ${stray} must not lock the exit`)
    }
  }
})

test('Ordered-season gate: a second autumn after winter is recorded even if autumn was pressed earlier', () => {
  const sim = createSeasonSimulation({ acUnlocked: true, room: 4 })
  const room = sim.rooms[4]!
  assert.deepEqual(room.requiredSeasons, ['winter', 'autumn'])
  switchSeason(sim, 'spring')
  switchSeason(sim, 'autumn')
  switchSeason(sim, 'winter')
  assert.equal(roomRequirementsMet(sim), false, 'winter alone does not satisfy winter -> autumn')
  switchSeason(sim, 'autumn')
  sim.roomHitBellIds.push(...room.requiredBellIds)
  assert.equal(roomRequirementsMet(sim), true, 'the autumn after winter must satisfy the gate')
})

test('Every room ships its own hint and section fallbacks never name removed rooms', () => {
  for (const room of ROOM_SPECS) {
    assert.ok(room.hint && room.hint.trim().length > 0, `${room.id} needs its own room hint`)
  }
  for (const hint of SECTION_HINTS) {
    assert.ok(!hint.includes('双影塔') && !hint.includes('落叶钟井'), `stale room name in section hint: ${hint}`)
  }
})

test('Chapter 1 starts in Autumn: Winter must be switched to before crossing stream / thorns', () => {
  for (const [index, hazard] of [[0, 'water'], [1, 'thorns']] as const) {
    const sim = createSeasonSimulation({ acUnlocked: true, room: index })
    const room = sim.rooms[index]!
    assert.equal(room.entrySeason, 'autumn', `${room.id} must not start in Winter`)
    assert.deepEqual(room.requiredSeasons, ['winter', 'spring'], `${room.id}: Winter then Spring are both required`)
    assert.equal(sim.season, 'autumn')
    for (let tick = 0; tick < 240; tick++) {
      stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: false }, COURSE_STEP)
      if (sim.events.some((event) => event.type === 'respawn')) break
    }
    assert.equal(sim.roomIndex, index, `${room.id}: walking on without switching Winter must not reach the portal`)
    assert.ok(
      sim.events.some((event) => event.type === 'respawn' && event.reason === hazard),
      `${room.id}: Autumn without switching Winter must fail to the ${hazard} hazard`,
    )
  }
})

type RoomTestOutcome = {
  ticks: number
  nextRoomIndex: number
}

const Ch34Solvers = SOLVERS_CH34 as Record<string, (sim: SeasonSimulation, style?: number) => SeasonInput>

function solveCurrentRoom(sim: SeasonSimulation): SeasonInput {
  const id = sim.rooms[sim.roomIndex]?.id
  if (id === '1-1' || id === '1-2' || id === '2-2') return solveCh12(sim)
  if (id === '3-1' || id === '4-1') {
    const solver = Ch34Solvers[id]
    assert.ok(solver, `no 3/4 solver for ${id}`)
    return solver(sim, sim.style)
  }
  return solveCh56(sim, sim.style)
}

/**
 * Drive exactly the current room with one of the authored controllers (real SeasonInput only).
 * The controller is never given permission to write player/room state. It either reaches the
 * authored exit, or for the final room rests on the top terminal slab.
 */
function driveRoom(sim: SeasonSimulation, maxTicks = 2400): RoomTestOutcome {
  const startIndex = sim.roomIndex
  const room = sim.rooms[startIndex]!
  const eventStart = sim.events.length
  let ticks = 0
  for (; ticks < maxTicks; ticks++) {
    const input = solveCurrentRoom(sim)
    assert.ok(input, `controller returned no input in ${room.id}`)
    stepSeasonSimulation(sim, input, COURSE_STEP)
    const fresh = sim.events.slice(eventStart)
    const respawn = fresh.find((event) => event.type === 'respawn')
    if (respawn) {
      assert.fail(
        `unexpected respawn in ${room.id} (${sim.style}): ${JSON.stringify(respawn)} ` +
          `x=${sim.player.x.toFixed(1)} y=${sim.player.y.toFixed(1)} on=${sim.player.on?.label ?? 'air'} ` +
          `seasons=${fresh.filter((event) => event.type === 'season').map((event) => event.season).join('>')} ` +
          `bells=${fresh.filter((event) => event.type === 'bellHit').map((event) => event.id).join(',')}`,
      )
    }
    if (sim.roomIndex !== startIndex) {
      const clear = fresh.find((event) => event.type === 'roomClear' && event.room === startIndex)
      assert.ok(clear, `${room.id}: leaving room must emit roomClear`)
      break
    }
    if (room.terminal && sim.nearTerminal && sim.player.on === room.terminal.slab) break
  }
  assert.ok(ticks < maxTicks, `${room.id} (style ${sim.style}) timed out at x=${sim.player.x} y=${sim.player.y} on=${sim.player.on?.label ?? 'air'}`)
  const fresh = sim.events.slice(eventStart)
  const seasons = new Set(fresh.flatMap((event) => (event.type === 'season' ? [event.season] : [])))
  const hitBells = new Set(fresh.flatMap((event) => (event.type === 'bellHit' ? [event.id] : [])))
  for (const season of room.requiredSeasons) {
    assert.ok(seasons.has(season), `${room.id} canonical solution must switch to ${season}; got ${[...seasons].join(',')}`)
  }
  for (const bellId of room.requiredBellIds) {
    assert.ok(hitBells.has(bellId), `${room.id} canonical solution must hit required bell ${bellId}; got ${[...hitBells].join(',')}`)
  }
  return { ticks: ticks + 1, nextRoomIndex: sim.roomIndex }
}

for (const style of [0, 1] as const) {
  for (let index = 0; index < EXPECTED_ROOM_COUNT; index++) {
    test(`Single-route room ${index + 1}/${EXPECTED_ROOM_COUNT} (style ${style}) — real input solver enters its portal`, () => {
      const sim = createSeasonSimulation({ style, acUnlocked: true, room: index })
      const room = sim.rooms[index]!
      driveRoom(sim)
      if (room.terminal) {
        assert.equal(sim.roomIndex, index)
        assert.equal(sim.nearTerminal, true)
        assert.equal(sim.player.on, room.terminal.slab, 'must stand on the high terminal slab, not merely pass through')
        assert.equal(sim.section, 6)
        assert.equal(sim.player.on!.kind, 'stone')
      } else {
        assert.equal(sim.roomIndex, index + 1, 'exit must advance exactly one room')
        assert.equal(sim.section, Math.min(5, sim.rooms[index + 1]!.chapter))
      }
    })
  }
}

for (const style of [0, 1] as const) {
  test(`Full 8-room single-route chain (style ${style}) — six leaves, no resets, top printer`, () => {
    const sim = createSeasonSimulation({ style, acUnlocked: true })
    for (let index = 0; index < EXPECTED_ROOM_COUNT; index++) {
      assert.equal(sim.roomIndex, index)
      const room = sim.rooms[index]!
      assert.equal(roomRequirementsMet(sim), false, `requirements must be empty at ${room.id} entry/reset`)
      driveRoom(sim)
      if (room.terminal) break
    }
    const last = sim.rooms[EXPECTED_ROOM_COUNT - 1]!
    assert.equal(sim.roomIndex, EXPECTED_ROOM_COUNT - 1)
    assert.equal(sim.section, 6)
    assert.equal(sim.nearTerminal, true)
    assert.equal(sim.player.on, last.terminal!.slab)
    assert.equal(sim.player.on!.kind, 'stone')
    assert.ok(sim.leaves.every((leaf) => leaf.taken), 'all six chapter leaves sit on the single canonical route')
    assert.equal(sim.guards.length, 0)
    assert.equal(sim.fallResets, 0)
    assert.equal(sim.waterResets, 0)
    assert.equal(sim.thornResets, 0)
    assert.equal(sim.icicleResets, 0)
    assert.equal(sim.guardResets, 0)
    assert.equal(sim.events.filter((event) => event.type === 'roomClear').length, EXPECTED_ROOM_COUNT - 1)
    assert.equal(sim.events.filter((event) => event.type === 'roomEnter').length, EXPECTED_ROOM_COUNT - 1)
  })
}

/**
 * Deterministic cheese probe: hold right, mash jump/dash/attack, never change season.
 * This is intentionally shallow (the authors' full bypass sweeps cover precise alternatives);
 * it is the cheap always-on regression guard against someone widening a room into a straight run.
 */
for (const style of [0, 1] as const) {
  for (let index = 0; index < EXPECTED_ROOM_COUNT; index++) {
    test(`No-switch run-right cheese probe cannot clear room ${index + 1}/${EXPECTED_ROOM_COUNT} (style ${style})`, () => {
      const sim = createSeasonSimulation({ style, acUnlocked: true, room: index })
      const room = sim.rooms[index]!
      for (let tick = 0; tick < 900; tick++) {
        stepSeasonSimulation(
          sim,
          {
            axis: 1,
            down: false,
            holdJump: true,
            pressJump: tick % 37 === 0,
            pressDash: tick % 53 === 0,
            pressAttack: tick % 29 === 0,
          },
          COURSE_STEP,
        )
        assert.equal(sim.roomIndex, index, `${room.id} was cheese-cleared by a no-switch run-right policy at tick ${tick}`)
        if (room.terminal) {
          assert.ok(
            !(sim.nearTerminal && sim.player.on === room.terminal.slab),
            `${room.id} terminal was reached without changing season`,
          )
        }
      }
    })
  }
}
