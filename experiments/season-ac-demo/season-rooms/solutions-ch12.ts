// @ts-nocheck
import { findTargetBell } from '../season-course.ts'
/**
 * Canonical input controllers for the four CH1–CH2 single-solution rooms
 * (1-1 霜溪花阶 / 1-2 回风花崖 / 2-1 荷池融闸 / 2-2 金叶回廊).
 *
 * Every controller only RETURNS a SeasonInput for the current tick — it never
 * teleports, never writes sim.player, never edits sim state. Drive it with
 * stepSeasonSimulation(sim, input, COURSE_STEP) until the room exit fires.
 *
 * Reuse in the final 12-room chain test:
 *
 *   import { createRoomSolver, solve, resetSolve } from './room-ch12-solutions.mjs'
 *   // per-room:
 *   const solver = createRoomSolver('1-1')
 *   for (...) stepSeasonSimulation(sim, solver.tick(sim), COURSE_STEP)
 *   // or auto-dispatch by the sim's current room (resets when the room changes):
 *   stepSeasonSimulation(sim, solve(sim), COURSE_STEP)
 *
 * `solve(sim, style = sim.style)` is the stateless-looking entry point; its state
 * lives in a WeakMap keyed by the sim object and is cleared with resetSolve(sim).
 */

export const SOLVABLE_ROOM_IDS = ['1-1', '1-2', '2-1', '2-2']

function view(sim) {
  const p = sim.player
  const room = sim.rooms[sim.roomIndex]
  return {
    p,
    room,
    x: room ? p.x - room.originX : p.x,
    y: p.y,
    on: p.on ? p.on.label ?? p.on.kind : null,
  }
}

/** 1-1 霜溪花阶 — winter ice stream → spring bud bounce + vine bell → top-right step. */
function createSolver11() {
  let attacked = false
  return {
    reset() {
      attacked = false
    },
    tick(sim) {
      const { p, x, on } = view(sim)
      const input = { axis: 1, down: false, holdJump: true }
      if (sim.season === 'winter') {
        // Cross the 520px frozen stream on winter ice; only switch on the far bank.
        if (on === '花岸' && x >= 830) input.setSeason = 'spring'
        return input
      }
      // Spring: the bud at x=980 auto-bounces when we walk into it; hold right while
      // rising and ring the vine bell at y≈655-660 (never from the ground: out of range).
      if (!attacked && !p.on && p.vy < 0 && p.y <= 660) {
        input.pressAttack = true
        attacked = true
      }
      return input
    },
  }
}

/** 1-2 回风花崖 — winter thaw-free thorns → spring bud bounce → leftward vine bell → top-left ledge. */
function createSolver12() {
  let attacked = false
  return {
    reset() {
      attacked = false
    },
    tick(sim) {
      const { p, x, on } = view(sim)
      const input = { axis: 1, down: false, holdJump: true }
      if (sim.season === 'winter') {
        // Snow thorns are safe only in winter; switch to spring only once on 花崖.
        if (on === '花崖' && x >= 815) input.setSeason = 'spring'
        return input
      }
      // Spring: bud at 930 auto-bounces at x≈874; rise holding right, then at y<=600
      // swing LEFT at the high vine bell (baseY=480, unreachable from the ground).
      if (!attacked) {
        if (!p.on && p.vy < 0 && p.y <= 600) {
          input.pressAttack = true
          input.axis = -1
          attacked = true
        }
        return input
      }
      input.axis = -1
      return input
    },
  }
}

/** 2-1 荷台回秋 — summer ice gate + thermal bell → two-bell airborne autumn chain + left air-dash → top-left portal. */
function createSolver21() {
  let thermal = false
  let autumnHit = false
  let returned = false
  let returnFrames = 0
  return {
    reset() {
      thermal = false
      autumnHit = false
      returned = false
      returnFrames = 0
    },
    tick(sim) {
      const { x, on } = view(sim)
      const input = { axis: 1, down: false, holdJump: true }
      if (sim.season === 'summer') {
        if (on === '荷岸' && x >= 280 && !thermal) {
          // Passed the melted ice gate; ring the thermal bell from the bank.
          input.pressAttack = true
          thermal = true
          return input
        }
        if (on === '荷台' && thermal) {
          // Landed on the mid ledge; stop and switch to autumn before ringing the autumn bell.
          input.axis = 0
          input.setSeason = 'autumn'
          return input
        }
        return input
      }
      // Autumn: from 荷台 ring 金风秋铃 with →; it carries us up into the central air.
      if (!autumnHit) {
        if (on === '荷台') {
          input.pressAttack = true
          autumnHit = true
        }
        return input
      }
      // Next tick in the air, hit 回秋铃 with ←. Then a left air-dash 28 ticks after the
      // hit corrects the return arc to 归秋台 and its round portal.
      if (!returned) {
        if (!on && findTargetBell(sim, -1)) {
          input.axis = -1
          input.pressAttack = true
          returned = true
          returnFrames = 0
          return input
        }
        input.axis = 1
        return input
      }
      input.axis = -1
      returnFrames++
      if (returnFrames === 28) input.pressDash = true
      return input
    },
  }
}

/** 2-2 金叶回廊 — summer thermal lift → autumn wind jump → mid-air autumn bell → top-left ledge. */
function createSolver22() {
  let thermal = false
  let jumped = false
  let launched = false
  return {
    reset() {
      thermal = false
      jumped = false
      launched = false
    },
    tick(sim) {
      const { p, x, on } = view(sim)
      const input = { axis: 1, down: false, holdJump: true }
      if (sim.season === 'summer') {
        if (on === '夏岸' && x >= 250 && !thermal) {
          // Ring the thermal bell from the summer bank; it auto-aims at 金台 (x=830).
          input.pressAttack = true
          thermal = true
          return input
        }
        if (on === '金台') {
          // Landed on 金台; become autumn so the leaf platform below is solid.
          input.setSeason = 'autumn'
          return input
        }
        return input
      }
      // Autumn: walk right off 金台 into the tailwind corridor (no jump: release holdJump
      // so the wind carries us far right to 回旋秋铃 at x=1220).
      if (launched) {
        input.axis = -1
        return input
      }
      if (on === '金台') {
        if (!jumped && x >= 395) {
          input.pressJump = true
          jumped = true
        }
        return input
      }
      if (jumped) {
        // Airborne in the wind stream: ring 回旋秋铃 with ← once we are in its ellipse.
        if (!launched && p.vy > 0 && p.y >= 540 && x >= 1110) {
          input.pressAttack = true
          input.axis = -1
          launched = true
          return input
        }
        if (launched) input.axis = -1
        return input
      }
      return input
    },
  }
}

const FACTORIES = {
  '1-1': createSolver11,
  '1-2': createSolver12,
  '2-1': createSolver21,
  '2-2': createSolver22,
}

/** Create a fresh controller for one room id. Returns { tick(sim), reset() }. */
export function createRoomSolver(roomId) {
  const factory = FACTORIES[roomId]
  if (!factory) throw new Error(`no CH1/CH2 solution controller for room ${roomId}`)
  return factory()
}

const bindings = new WeakMap()

/**
 * Advance the controller bound to this simulation by one tick.
 * Auto-binds the room solver from sim.rooms[sim.roomIndex].id and resets it when
 * the sim enters a different room. For unknown rooms it returns a neutral input.
 */
export function solve(sim, style = sim.style) {
  void style
  const roomId = sim.rooms[sim.roomIndex]?.id
  let binding = bindings.get(sim)
  if (!binding || binding.roomId !== roomId) {
    binding = { roomId, solver: FACTORIES[roomId] ? createRoomSolver(roomId) : null }
    bindings.set(sim, binding)
  }
  if (!binding.solver) return { axis: 0, down: false, holdJump: false }
  return binding.solver.tick(sim)
}

/** Forget the controller state bound to this sim (call after re-creating/rewinding it). */
export function resetSolve(sim) {
  bindings.delete(sim)
}

/** Neutral helper for probes/counterexamples. */
export function idleInput(overrides = {}) {
  return { axis: 0, down: false, holdJump: false, ...overrides }
}
