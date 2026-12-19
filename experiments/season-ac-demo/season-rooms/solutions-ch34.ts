// @ts-nocheck
/**
 * Real-input controllers for the Chapter 3–4 single-solution rooms (3-1, 3-2, 4-1, 4-2).
 *
 * Nothing here writes sim state. Every tick returns a plain SeasonInput that the caller
 * must feed to stepSeasonSimulation(sim, input, COURSE_STEP). Decisions are driven by the
 * player's own observable state (p.on?.label, p.x/p.y, season, events); the controllers
 * never teleport, set positions, or alter checkpoints.
 *
 * Lead integration API:
 *   import { solveRoom, roomIndex, atExit, runRoom, SOLVERS } from './room-ch34-solutions.mjs'
 *   const input = solveRoom('3-1', sim)           // call once per tick, returns SeasonInput
 *   // or: const input = SOLVERS['3-1'](sim)      // same thing
 *   // or: const result = runRoom('3-1', 0)       // self-contained smoke run
 *
 * Room indices are resolved through ROOM_SPECS.findIndex(r => r.id === roomId) every time,
 * never hard-coded, so concurrent authors filling other chapters cannot break this module.
 */

import {
  COURSE_STEP,
  COURSE_PORTAL_BODY_OFFSET,
  createSeasonSimulation,
  findTargetBell,
  stepSeasonSimulation,
} from '../season-course.ts'
import { ROOM_SPECS } from './index.ts'

export const ROOM_IDS = ['3-1', '3-2', '4-1', '4-2']

export function roomIndex(roomId) {
  return ROOM_SPECS.findIndex((r) => r.id === roomId)
}

/** True while the player's body centre is inside the current room's visible portal circle (world coords). */
export function atExit(sim, index = sim.roomIndex) {
  const room = sim.rooms[index]
  if (!room || !room.portal) return false
  const p = sim.player
  const dx = p.x - room.portal.x
  const dy = p.y - COURSE_PORTAL_BODY_OFFSET - room.portal.y
  return dx * dx + dy * dy <= room.portal.r * room.portal.r
}

const NEUTRAL = Object.freeze({ axis: 0, down: false, holdJump: false, pressJump: false, pressAttack: false })

function clearInput(axis = 0) {
  return { axis, down: false, holdJump: false, pressJump: false, pressAttack: false, setSeason: null }
}

function finish(input) {
  // Always include the fields the lead's recorder may log; stepSeasonSimulation ignores nulls/falses.
  return input
}

// ---- per-room knobs ----------------------------------------------------------------
const KNOBS = {
  // 3-2 adds a mid-air Autumn bell after the Spring vine: thermal → vine → (air) autumn.
  // The single vine arc falls short of the moved top stone, so the autumn chime is mandatory.
  '3-2': { entryStone: '棘前石', thorns: '雪棘脊', mid: '热铃台', mid2: null, top: '藤铃高台', jumpX: 480, order: ['thermal', 'vine', 'autumn'] },
  // 4-1 walks right into the Autumn bell and back-pedals left into the Winter bell.
  // 4-2 walks right into the Autumn bell, walks to the right half of the mid stone,
  // then back-pedals left into the Winter bell.
  '4-1': { entryStone: '钟口低台', mid: '钟腰', leaf: '脆叶一', top: '出口台', dir: 1, midAxis: -1, midWalkTo: null },
  '4-2': { entryStone: '井底低台', mid: '钟腰', leaf: '脆叶桥', top: '出口台', dir: 1, midAxis: -1, midWalkTo: 835 },
}

function makeState(eventBase = null) {
  return {
    eventBase,
    autumnHit: false,
    winterHit: false,
    thermalHit: false,
    vineHit: false,
  }
}

// ---- Chapter 3: slide → airborne Summer melt → thermal → Spring vine left -------------

/** 3-1 雪棘融铃 — no landing stones between the start and the top portal; three bells in one air chain. */
function ch31AirSolver(eventBase = null) {
  const st = { eventBase, thermalHit: false, autumnHit: false, vineHit: false }
  return {
    state: st,
    next(sim) {
      const room = sim.rooms[sim.roomIndex]
      const p = sim.player
      const s = sim.season
      const on = p.on?.label ?? null
      const input = clearInput(1)
      const localX = p.x - room.originX
      if (st.eventBase == null) st.eventBase = sim.events.length
      for (const e of sim.events.slice(st.eventBase)) {
        if (e.type !== 'bellHit') continue
        if (e.kind === 'thermal') st.thermalHit = true
        if (e.kind === 'autumn') st.autumnHit = true
        if (e.kind === 'vine') st.vineHit = true
      }

      if (!st.thermalHit) {
        if (on === '坡脚石') {
          if (s !== 'winter') {
            input.setSeason = 'winter'
            input.axis = 0
          }
        } else if (on === '雪棘坡') {
          input.axis = 1
          if (localX >= 480) {
            input.pressJump = true
            input.holdJump = true
          }
        } else if (!p.on) {
          input.axis = 1
          input.holdJump = true
          if (s !== 'summer') input.setSeason = 'summer'
          if (s === 'summer' && p.slashCD <= 0 && findTargetBell(sim, 1, false, false, false)) {
            input.pressAttack = true
          }
        }
        return finish(input)
      }

      if (!st.autumnHit) {
        // Stay right on the thermal arc until 秋铃 enters range, then hit left in midair.
        if (s === 'autumn' && p.slashCD <= 0 && findTargetBell(sim, -1, false, false, false)) {
          input.axis = -1
          input.pressAttack = true
        } else if (s !== 'autumn') {
          input.setSeason = 'autumn'
        }
        return finish(input)
      }

      if (!st.vineHit) {
        // No landing after 秋铃 either: switch to Spring in the air and hit 藤铃 left.
        input.axis = -1
        if (s !== 'spring') input.setSeason = 'spring'
        if (s === 'spring' && p.slashCD <= 0 && findTargetBell(sim, -1, false, false, false)) {
          input.pressAttack = true
        }
        return finish(input)
      }

      input.holdJump = true
      input.axis = on === '藤铃高台' && atExit(sim) ? 0 : p.x > room.portal.x ? -1 : 1
      return finish(input)
    },
  }
}

function ch3Solver(roomId, eventBase = null) {
  const k = KNOBS[roomId]
  const st = makeState(eventBase)
  const hit = (kind) => (kind === 'thermal' ? st.thermalHit : kind === 'autumn' ? st.autumnHit : st.vineHit)
  return {
    state: st,
    next(sim) {
      const room = sim.rooms[sim.roomIndex]
      const p = sim.player
      const s = sim.season
      const on = p.on?.label ?? null
      const input = clearInput(1)
      const exitCenter = room.portal.x
      const localX = p.x - room.originX
      // Events are scanned only from the moment this controller took over (so a chained
      // 12-room run cannot mistake an earlier room's bell for this room's).
      if (st.eventBase == null) st.eventBase = sim.events.length

      // read-only event scan: which bells have really rung this room?
      for (const e of sim.events.slice(st.eventBase)) {
        if (e.type !== 'bellHit') continue
        if (e.kind === 'thermal') st.thermalHit = true
        if (e.kind === 'autumn') st.autumnHit = true
        if (e.kind === 'vine') st.vineHit = true
      }

      // Ordered chain: 3-1 = thermal → autumn → vine; 3-2 = thermal → vine → autumn.
      let stage = 0
      while (stage < k.order.length && hit(k.order[stage])) stage++

      if (stage === 0) {
        // 1) walk the entry stone, switch to Winter there, slide the thorns and leap off.
        if (on === k.entryStone) {
          if (s !== 'winter') input.setSeason = 'winter'
          input.axis = 1
        } else if (on === k.thorns) {
          input.axis = 1
          if (localX >= k.jumpX) {
            input.pressJump = true
            input.holdJump = true
          }
        } else if (!p.on) {
          // 2) in the air past the thorns edge: switch Summer to melt the ice curtain /
          //    barrier, then strike the thermal bell while it is inside the hit ellipse.
          input.axis = 1
          input.holdJump = true
          if (s !== 'summer') input.setSeason = 'summer'
          if (s === 'summer' && p.slashCD <= 0 && findTargetBell(sim, 1, false, false, false)) {
            input.pressAttack = true
          }
        }
        return finish(input)
      }

      if (stage >= k.order.length) {
        // 5) whole chain has rung: ride the last arc left / walk into the exit band.
        if (on === k.top) input.axis = atExit(sim) ? 0 : p.x > exitCenter ? -1 : 1
        else {
          input.axis = -1
          input.holdJump = true
        }
        return finish(input)
      }

      const want = k.order[stage]
      // The stone from which `want` is struck (3-2's final Autumn bell is air-only).
      const stone = stage === 1 ? k.mid : stage === 2 ? k.mid2 : null
      const need = want === 'autumn' ? 'autumn' : want === 'vine' ? 'spring' : 'summer'

      if (stone && on === stone) {
        // 3) land on the stone, switch to the bell's season, walk into its ellipse and
        //    strike LEFT so the impulse is leftward. 3-1's 秋叶台 must first walk right
        //    (from x~548 to 700) because its vine bell sits at x=800.
        if (s !== need) input.setSeason = need
        if (k.mid2WalkTo != null && stone === k.mid2 && localX < k.mid2WalkTo) {
          input.axis = 1
        } else {
          input.axis = -1
          if (s === need && p.slashCD <= 0 && findTargetBell(sim, -1, false, false, false)) {
            input.pressAttack = true
          }
        }
        return finish(input)
      }

      if (!p.on) {
        // 4a) air-only bell (3-2's autumn chime on the vine arc): switch + strike mid-air.
        if (!stone && want === 'autumn') {
          input.axis = -1
          if (s !== 'autumn') input.setSeason = 'autumn'
          else if (p.slashCD <= 0 && findTargetBell(sim, -1, false, false, false)) {
            input.pressAttack = true
          }
          return finish(input)
        }
        // 4b) keep flying toward the next landing stone.
        input.axis = stage === 2 && k.mid2 ? -1 : 1
        input.holdJump = true
        return finish(input)
      }

      // Fallback: on the top stone before the chain is complete, walk toward the exit band.
      input.axis = on === k.top && p.x > exitCenter ? -1 : 1
      return finish(input)
    },
  }
}

// ---- Chapter 4: Autumn bell → Winter bell → timed crumbling leaf → exit --------------

function ch4Solver(roomId, eventBase = null) {
  const k = KNOBS[roomId]
  const st = makeState(eventBase)
  return {
    state: st,
    next(sim) {
      const room = sim.rooms[sim.roomIndex]
      const p = sim.player
      const s = sim.season
      const on = p.on?.label ?? null
      const input = clearInput(1)
      const exitCenter = room.portal.x
      if (st.eventBase == null) st.eventBase = sim.events.length

      for (const e of sim.events.slice(st.eventBase)) {
        if (e.type !== 'bellHit') continue
        if (e.kind === 'autumn') st.autumnHit = true
        if (e.kind === 'winter') st.winterHit = true
      }

      if (!st.autumnHit) {
        // 1) entry stone: face the Autumn bell and strike it (4-1 faces right, 4-2 faces left).
        input.axis = k.dir
        input.holdJump = !p.on
        if (on === k.entryStone) {
          if (s !== 'autumn') input.setSeason = 'autumn'
          else if (p.slashCD <= 0 && findTargetBell(sim, input.axis, false, false, false)) {
            input.pressAttack = true
          }
        }
        return finish(input)
      }

      if (!st.winterHit) {
        // 2) Autumn arc lands on the mid stone. Switch Winter, walk to the right spot
        //    (4-2), then strike the Winter bell while holding LEFT so it kicks you
        //    up-left onto the crumbling leaf.
        if (on === k.mid) {
          if (s !== 'winter') input.setSeason = 'winter'
          const midLocalX = p.x - room.originX
          if (k.midWalkTo != null && midLocalX < k.midWalkTo) {
            input.axis = 1
          } else {
            input.axis = k.midAxis
            if (s === 'winter' && p.slashCD <= 0 && findTargetBell(sim, k.midAxis, false, false, false)) {
              input.pressAttack = true
            }
          }
        } else if (!p.on) {
          input.axis = k.dir
          input.holdJump = true
        } else if (on === k.leaf || on === k.top) {
          input.axis = p.x > exitCenter ? -1 : 1
        }
        return finish(input)
      }

      // 3) Winter arc: switch back to Autumn in the air so the crumbling leaf is solid.
      if (!p.on) {
        input.holdJump = true
        if (on !== k.leaf && on !== k.top) {
          input.axis = -1
          if (s !== 'autumn') input.setSeason = 'autumn'
        } else {
          input.axis = 1
        }
        return finish(input)
      }

      if (on === k.leaf) {
        // 4) Landed on the timed leaf (0.55s): jump left at once toward the exit stone.
        input.axis = -1
        input.pressJump = true
        input.holdJump = true
        if (s !== 'autumn') input.setSeason = 'autumn'
        return finish(input)
      }

      // 5) On the exit stone: walk into the authored exit rectangle.
      if (on === k.top) input.axis = atExit(sim) ? 0 : p.x > exitCenter ? -1 : 1
      else input.axis = p.x > exitCenter ? -1 : 1
      if (s !== 'autumn') input.setSeason = 'autumn'
      return finish(input)
    },
  }
}

function makeSolver(roomId, eventBase = null) {
  if (roomId === '3-1') return ch31AirSolver(eventBase)
  if (roomId === '3-2') return ch3Solver(roomId, eventBase)
  if (roomId === '4-1' || roomId === '4-2') return ch4Solver(roomId, eventBase)
  throw new Error(`unknown room id ${roomId}`)
}

/** Standalone solver object (persistent state): solver.next(sim) returns the next SeasonInput. */
export function createRoomSolver(roomId) {
  return makeSolver(roomId)
}

// One solver per (sim, roomId); a fresh sim or a different room gets a fresh controller.
const attached = new WeakMap()

/**
 * Return the SeasonInput for this tick for `roomId` in `sim`.
 * State is keyed by sim object + roomId and auto-resets if the player respawned.
 * Read-only with respect to sim: only stepSeasonSimulation mutates it.
 */
export function solveRoom(roomId, sim, style = sim.style) {
  const index = roomIndex(roomId)
  if (index < 0) throw new Error(`room ${roomId} is not in ROOM_SPECS yet`)
  if (sim.roomIndex !== index) throw new Error(`sim is in room ${sim.roomIndex}, expected ${roomId}@${index}`)
  const resets =
    sim.fallResets + sim.waterResets + sim.thornResets + sim.icicleResets + sim.guardResets
  let entry = attached.get(sim)
  if (!entry || entry.roomId !== roomId || entry.index !== index) {
    entry = { roomId, index, solver: makeSolver(roomId, sim.events.length), lastResets: resets }
    attached.set(sim, entry)
  }
  if (resets > entry.lastResets) {
    // The player fell/respawned mid-run: start the controller from the entry behaviour again.
    entry.solver = makeSolver(roomId, sim.events.length)
    entry.lastResets = resets
  }
  return entry.solver.next(sim, style)
}

/** Room solvers in the shape lead asked for: SOLVERS['3-1'](sim, style) -> SeasonInput. */
export const SOLVERS = Object.fromEntries(
  ROOM_IDS.map((id) => [id, (sim, style = sim.style) => solveRoom(id, sim, style)]),
)

/**
 * Run one room from its own entry with real inputs until the exit is touched (or maxTicks).
 * Returns the live sim plus a compact summary; never mutates sim except via stepSeasonSimulation.
 */
export function runRoom(roomId, style = 0, options = {}) {
  const index = roomIndex(roomId)
  if (index < 0) throw new Error(`room ${roomId} is not in ROOM_SPECS yet`)
  const maxTicks = options.maxTicks ?? 2400
  const sim = createSeasonSimulation({ style, acUnlocked: true, room: index })
  let ticks = 0
  let cleared = false
  let exitTouched = false
  for (; ticks < maxTicks; ticks++) {
    const input = solveRoom(roomId, sim, style)
    stepSeasonSimulation(sim, input, COURSE_STEP)
    if (sim.roomIndex !== index) {
      cleared = true
      exitTouched = true
      break
    }
    if (atExit(sim, index)) {
      exitTouched = true
      cleared = sim.events.some((e) => e.type === 'roomClear' && e.room === index)
      break
    }
  }
  return { roomId, index, style, sim, ticks: ticks + (ticks < maxTicks ? 1 : 0), cleared, exitTouched }
}

export default { ROOM_IDS, roomIndex, atExit, createRoomSolver, solveRoom, SOLVERS, runRoom }
