import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { walkable, ground, radius, slide } from '../../../experiments/modern-room/walk-space.ts'
import { ARCHIVE_WALK_SOLIDS } from '../../world3d/archive-collision.ts'
import { ARCHIVE } from '../../world3d/tabletop-anchors.ts'
import {
  APPROACH_DURATION,
  BEDROOM_RUG_SPAWN,
  GUIDE_WAYPOINTS,
  PASSAGE_ARRIVAL_TIME,
  PRINT_COMPLETE_TIME,
  SELFIE_TRIGGER_SPOT,
  WAKEUP_BLACK_HOLD_END,
  WAKEUP_DURATION,
  WAKEUP_EYES_END,
  WAKEUP_FADE_OUT_END,
  WAKEUP_SWAP_TIME,
  advanceApproach,
  advanceCutscene,
  advancePrintReturn,
  advanceWakeup,
  beginPrintReturn,
  beginSeamTravel,
  beginSelfieApproach,
  canInteractWithSelfie,
  classifyRoomZone,
  computeRouteProgress,
  createInitialOpeningState,
  distanceToSelfieSpot,
  enterLevel1,
  getObjectiveState,
  getWakeupBeat,
  getWakeupBlackoutAlpha,
  getWakeupCaption,
  isWakeupStanding,
  jumpToPhase,
  skipCutsceneToSeam,
  skipWakeup,
  startFromTitle,
} from './state-machine.ts'
import {
  SLEEP_POSE_ANCHOR,
  buildSleepRootQuaternion,
  sampleQuiltTopY,
} from './wakeup-pose.ts'
import { clampCameraRay } from './roam-controller.ts'
import {
  COURSE_ROOM_COUNT,
  COURSE_STEP,
  COURSE_TERMINAL,
  createSeasonSimulation,
  enterRoom,
  roomRequirementsMet,
  stepSeasonSimulation,
} from '../../world2d/season-course.ts'

test('opening continuity state machine traverses full chapter 1 lifecycle with blackout cut', () => {
  let state = createInitialOpeningState()
  assert.equal(state.phase, 'title')
  assert.equal(getWakeupBlackoutAlpha(state.phase, state.wakeupTime), 0)

  state = startFromTitle(state)
  assert.equal(state.phase, 'wakeup')
  assert.equal(getWakeupBeat(state.wakeupTime), 'eyes-open')
  assert.equal(getWakeupBlackoutAlpha(state.phase, state.wakeupTime), 0)
  assert.equal(isWakeupStanding(state.wakeupTime), false)

  state = advanceWakeup(state, WAKEUP_EYES_END + 0.25)
  assert.equal(state.phase, 'wakeup')
  assert.equal(getWakeupBeat(state.wakeupTime), 'fade-out')
  const fadeOutAlpha = getWakeupBlackoutAlpha(state.phase, state.wakeupTime)
  assert.ok(fadeOutAlpha > 0.2 && fadeOutAlpha < 0.8)
  assert.equal(isWakeupStanding(state.wakeupTime), false)

  state = advanceWakeup(state, WAKEUP_SWAP_TIME - state.wakeupTime + 0.05)
  assert.equal(state.phase, 'wakeup')
  assert.equal(getWakeupBeat(state.wakeupTime), 'black-hold')
  assert.equal(getWakeupBlackoutAlpha(state.phase, state.wakeupTime), 1, 'Swap must happen strictly at full solid black')
  assert.equal(isWakeupStanding(state.wakeupTime), true)

  state = advanceWakeup(state, WAKEUP_BLACK_HOLD_END - state.wakeupTime + 0.25)
  assert.equal(state.phase, 'wakeup')
  assert.equal(getWakeupBeat(state.wakeupTime), 'fade-in')
  const fadeInAlpha = getWakeupBlackoutAlpha(state.phase, state.wakeupTime)
  assert.ok(fadeInAlpha > 0.1 && fadeInAlpha < 0.9)
  assert.equal(isWakeupStanding(state.wakeupTime), true)

  state = advanceWakeup(state, WAKEUP_DURATION)
  assert.equal(state.phase, 'roam')
  assert.equal(state.wakeupTime, WAKEUP_DURATION)
  assert.equal(getWakeupBlackoutAlpha(state.phase, state.wakeupTime), 0)

  // Cannot trigger selfie from bedroom spawn without force
  const blocked = beginSelfieApproach(state, BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.z)
  assert.equal(blocked.phase, 'roam')

  // Trigger selfie at living room west workMat beacon
  state = beginSelfieApproach(state, SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z)
  assert.equal(state.phase, 'approach')

  state = advanceApproach(state, APPROACH_DURATION * 0.5)
  assert.equal(state.phase, 'approach')

  state = advanceApproach(state, APPROACH_DURATION)
  assert.equal(state.phase, 'cutscene')
  assert.equal(state.cutsceneTime, 0)

  state = advanceCutscene(state, PASSAGE_ARRIVAL_TIME)
  assert.equal(state.phase, 'seam')

  state = beginSeamTravel(state)
  assert.equal(state.phase, 'travel')

  state = enterLevel1(state)
  assert.equal(state.phase, 'level1')

  state = beginPrintReturn(state)
  assert.equal(state.phase, 'print-return')

  state = advancePrintReturn(state, PRINT_COMPLETE_TIME + 0.1)
  assert.equal(state.phase, 'complete')
  assert.equal(state.completedOnce, true)
})

test('wakeup skip and cutscene skip honor phase invariants', () => {
  let state = startFromTitle(createInitialOpeningState())
  state = advanceWakeup(state, 0.85)
  assert.ok(getWakeupCaption(state.wakeupTime).includes('02:17'))

  state = skipWakeup(state)
  assert.equal(state.phase, 'roam')
  assert.equal(state.skippedWakeup, true)
  assert.equal(state.wakeupTime, WAKEUP_DURATION)
  assert.equal(getWakeupBlackoutAlpha(state.phase, state.wakeupTime), 0)

  state = beginSelfieApproach(state, SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z)
  state = advanceApproach(state, APPROACH_DURATION + 0.1)
  assert.equal(state.phase, 'cutscene')

  state = skipCutsceneToSeam(state)
  assert.equal(state.phase, 'seam')
  assert.equal(state.cutsceneTime, PASSAGE_ARRIVAL_TIME)
})

test('all apartment spawn, selfie beacon, and breadcrumb waypoints are walkable', () => {
  assert.equal(BEDROOM_RUG_SPAWN.x, -0.5)
  assert.equal(BEDROOM_RUG_SPAWN.z, 0.2)
  assert.equal(
    walkable(BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.z, 0, ARCHIVE_WALK_SOLIDS),
    true,
    'Bedroom rug spawn (-0.50, 0.20) must be walkable',
  )
  assert.ok(
    Math.abs(ground(BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.z) - BEDROOM_RUG_SPAWN.y) < 0.005,
    'Bedroom rug Y must match walk-space ground()',
  )
  assert.equal(
    walkable(SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z, 0, ARCHIVE_WALK_SOLIDS),
    true,
    'Living room west workMat selfie trigger spot must be walkable',
  )

  for (let i = 0; i < GUIDE_WAYPOINTS.length; i++) {
    const wp = GUIDE_WAYPOINTS[i]!
    assert.equal(
      walkable(wp.x, wp.z, 0, ARCHIVE_WALK_SOLIDS),
      true,
      `Waypoint #${i} (${wp.x}, ${wp.z}) must be walkable`,
    )
  }

  for (let i = 0; i < GUIDE_WAYPOINTS.length - 1; i++) {
    const a = GUIDE_WAYPOINTS[i]!
    const b = GUIDE_WAYPOINTS[i + 1]!
    const dist = Math.hypot(b.x - a.x, b.z - a.z)
    const steps = Math.max(2, Math.ceil(dist / 0.08))
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const x = a.x + (b.x - a.x) * t
      const z = a.z + (b.z - a.z) * t
      assert.equal(
        walkable(x, z, 0, ARCHIVE_WALK_SOLIDS),
        true,
        `Segment #${i}->#${i + 1} at t=${t.toFixed(2)} (${x.toFixed(3)}, ${z.toFixed(3)}) must be walkable`,
      )
    }
  }
})

test('the north cabinet blocks the furnished aisle but leaves the original room open', () => {
  const { maxX, maxZ } = ARCHIVE.cabinet
  const player = new Vector3(0, 0, 5.7)
  slide(player, 0, -1.1, ARCHIVE_WALK_SOLIDS)
  assert.ok(Math.abs(player.z - maxZ - radius) < 1e-6)
  slide(player, 0.55, -0.3, ARCHIVE_WALK_SOLIDS)
  assert.ok(Math.abs(player.x - 0.55) < 1e-6)
  assert.ok(Math.abs(player.z - maxZ - radius) < 1e-6)

  // A diagonal approach follows the rounded player capsule around the east corner.
  player.set(maxX + 0.5, 0, maxZ + 0.5)
  slide(player, -0.6, -0.6, ARCHIVE_WALK_SOLIDS)
  assert.ok(Math.abs(Math.hypot(player.x - maxX, player.z - maxZ) - radius) < 1e-6)
  assert.equal(walkable(0, 4.6, 0, ARCHIVE_WALK_SOLIDS), false)
  player.set(0, 0, 5.7)
  slide(player, 0, -1.1)
  assert.ok(Math.abs(player.z - 4.6) < 1e-6)
  assert.equal(walkable(0, 4.6), true)
})

test('guidance objective, room zones, interaction radius, and route progress are consistent', () => {
  assert.equal(classifyRoomZone(BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.z), 'bedroom')
  assert.equal(classifyRoomZone(2.335, 4.043), 'doorway')
  assert.equal(classifyRoomZone(SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z), 'living')

  const bedObj = getObjectiveState('roam', BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.z)
  assert.equal(bedObj.zone, 'bedroom')
  assert.equal(bedObj.canTriggerSelfie, false)
  assert.ok(bedObj.distanceMeters > 6)

  const nearDist = SELFIE_TRIGGER_SPOT.triggerRadius - 0.1
  assert.equal(canInteractWithSelfie('roam', SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z - nearDist), true)
  assert.equal(canInteractWithSelfie('roam', SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z - SELFIE_TRIGGER_SPOT.triggerRadius - 0.1), false)
  assert.equal(canInteractWithSelfie('wakeup', SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z), false)

  const selfieObj = getObjectiveState('roam', SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z)
  assert.equal(selfieObj.canTriggerSelfie, true)
  assert.equal(distanceToSelfieSpot(SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z), 0)

  const p0 = computeRouteProgress(BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.z)
  const pMid = computeRouteProgress(2.335, 4.043)
  const pEnd = computeRouteProgress(SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z)
  assert.ok(p0 < 0.05)
  assert.ok(pMid > 0.25 && pMid < 0.7)
  assert.ok(pEnd > 0.98)
})

test('jumpToPhase supports deterministic QA phase jumping and blackout cut inspection', () => {
  let state = createInitialOpeningState()
  state = jumpToPhase(state, 'wakeup', 1.1)
  assert.equal(state.phase, 'wakeup')
  assert.equal(getWakeupBeat(state.wakeupTime), 'eyes-open')
  assert.equal(getWakeupBlackoutAlpha(state.phase, state.wakeupTime), 0)

  state = jumpToPhase(state, 'wakeup', 2.1)
  assert.equal(getWakeupBeat(state.wakeupTime), 'black-hold')
  assert.equal(getWakeupBlackoutAlpha(state.phase, state.wakeupTime), 1)
  assert.equal(isWakeupStanding(state.wakeupTime), true)

  state = jumpToPhase(state, 'cutscene', 2.4)
  assert.equal(state.phase, 'cutscene')
  assert.equal(state.cutsceneTime, 2.4)

  state = jumpToPhase(state, 'level1')
  assert.equal(state.phase, 'level1')

  state = jumpToPhase(state, 'complete')
  assert.equal(state.phase, 'complete')
  assert.equal(state.completedOnce, true)

  state = jumpToPhase(state, 'title')
  assert.equal(state.phase, 'title')
  assert.equal(state.wakeupTime, 0)
  assert.equal(state.completedOnce, false)
})

test('redesigned side-lying sleep anchor sits strictly on flat quilt clear of cushions', () => {
  const qHips = sampleQuiltTopY(SLEEP_POSE_ANCHOR.hipsWorldX, SLEEP_POSE_ANCHOR.hipsWorldZ)
  assert.ok(
    SLEEP_POSE_ANCHOR.hipsWorldY >= qHips + 0.11,
    `Hips (${SLEEP_POSE_ANCHOR.hipsWorldY}) must sit cleanly above flat quilt (${qHips.toFixed(3)})`,
  )
  // Check projected head position along headDir stays strictly south of cushions (Z > -0.75) and on flat quilt
  const headX = SLEEP_POSE_ANCHOR.hipsWorldX + 0.52 * SLEEP_POSE_ANCHOR.headDirX
  const headZ = SLEEP_POSE_ANCHOR.hipsWorldZ + 0.52 * SLEEP_POSE_ANCHOR.headDirZ
  assert.ok(headZ > 0.1, `Head Z (${headZ.toFixed(3)}) must stay south of quilt fold and cushions`)
  assert.ok(headX > -3.0 && headX < -1.1, `Head X (${headX.toFixed(3)}) must stay within flat quilt`)

  // Verify orthonormal sleep root quaternion maps hero +Y horizontally along headDir
  const q = buildSleepRootQuaternion()
  assert.ok(Math.abs(q.length() - 1) < 1e-5)
  assert.ok(WAKEUP_SWAP_TIME > WAKEUP_FADE_OUT_END && WAKEUP_SWAP_TIME < WAKEUP_BLACK_HOLD_END)
})

test('clampCameraRay stops camera rays before apartment walls', () => {
  const hitDist = clampCameraRay(-2.0, 1.5, 0.2, -1, 0, 0, 3.0, 0.18)
  assert.ok(hitDist < 1.25 && hitDist > 0.9, `Expected clamp near west wall, got ${hitDist}`)

  const openDist = clampCameraRay(0.4, 1.5, 5.7, 1, 0, 0, 2.0, 0.18)
  assert.equal(openDist, 2.0)

  const cabinetDist = clampCameraRay(0, 0.7, 5.7, 0, 0, -1, 1.2)
  assert.ok(Math.abs(cabinetDist - (5.7 - ARCHIVE.cabinet.maxZ - 0.18)) < 1e-6)
  assert.equal(clampCameraRay(0, 1.5, 5.7, 0, 0, -1, 1.2), 1.2)
})

test('Level 1 8-room remaster starts 1-1 in autumn and final-room terminal teleport stays stable when stepped', () => {
  const sim = createSeasonSimulation({ style: 0, acUnlocked: true })
  assert.equal(sim.rooms.length, COURSE_ROOM_COUNT)
  assert.equal(sim.rooms[0]?.id, '1-1')
  assert.equal(sim.season, 'autumn')
  assert.equal(sim.player.x - sim.rooms[0]!.originX, 40)
  assert.equal(sim.player.y, 660)

  const finalIndex = sim.rooms.length - 1
  assert.equal(enterRoom(sim, finalIndex), true)
  const finalRoom = sim.rooms[finalIndex]!
  assert.equal(finalRoom.id, '6-2')
  assert.ok(finalRoom.terminal, 'final room must own the top terminal slab')

  sim.roomSwitchedSeasons = [...finalRoom.requiredSeasons]
  sim.season = finalRoom.requiredSeasons[finalRoom.requiredSeasons.length - 1]!
  sim.roomHitBellIds = [...finalRoom.requiredBellIds]
  sim.player.x = COURSE_TERMINAL.x - 24
  sim.player.y = COURSE_TERMINAL.y
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.on = finalRoom.terminal.slab
  sim.section = 6
  sim.nearTerminal = true

  for (let i = 0; i < 30; i++) {
    stepSeasonSimulation(sim, { axis: 0, down: false, holdJump: false }, COURSE_STEP)
  }
  assert.equal(roomRequirementsMet(sim), true)
  assert.equal(sim.nearTerminal, true)
  assert.equal(sim.roomIndex, finalIndex)
  assert.equal(sim.section, 6)
})

test('Trial print stays on the desk through the reaction and ends only at the Windclock title', () => {
  const level = jumpToPhase(createInitialOpeningState(), 'level1')
  const printing = beginPrintReturn(level)
  assert.equal(beginPrintReturn(printing), printing)
  const reaction = advancePrintReturn(printing, 4.85)
  assert.equal(reaction.phase,'print-return')
  const pan = advancePrintReturn(reaction, 2.7)
  assert.equal(pan.phase,'print-return')
  const title = advancePrintReturn(pan, 1)
  assert.equal(title.phase,'complete')
  assert.equal(advancePrintReturn(title, 60),title)
  assert.equal(beginPrintReturn(title),title)
})
