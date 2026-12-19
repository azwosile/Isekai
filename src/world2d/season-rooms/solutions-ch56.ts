// @ts-nocheck
// Minimal, real-input controllers for the chapter 5-6 rooms.
// Nothing here writes simulation state: every call returns a SeasonInput and the caller feeds it
// to stepSeasonSimulation(...).  The controllers only read the current sim snapshot.
//
// Public API:
//   import { SOLVERS, solve, makeSolver, ROOM_IDS } from './room-ch56-solutions.mjs'
//   const input = solve(sim, style)             // dispatches on sim.rooms[sim.roomIndex].id
//   const next = makeSolver('5-1', style)       // per-room equivalent controller
//   stepSeasonSimulation(sim, next(sim), 1 / 120)
//
// `style` is accepted for signature parity; movement style is read by the engine from sim.style.
import { findTargetBell } from '../season-course.ts'

export const ROOM_IDS = ['5-1', '5-2', '6-1', '6-2']

function input(overrides = {}) {
  return {
    axis: 0,
    down: false,
    holdJump: true,
    pressJump: false,
    pressAttack: false,
    pressDash: false,
    setSeason: null,
    ...overrides,
  }
}

const onLabel = (sim) => sim.player.on?.label ?? null
const inRange = (sim) => Boolean(findTargetBell(sim, 1, false))
/** Room-local x: authored thresholds (800/860/945/950/985/620…) are all local coordinates. */
const localX = (sim) => sim.player.x - (sim.rooms[sim.roomIndex]?.originX ?? 0)
/** Counter from this room only; sim.budBounces is global and leaks across a full 12-room chain. */
function roomBudBounces(sim) {
  let count = 0
  for (let i = sim.events.length - 1; i >= 0; i--) {
    const event = sim.events[i]
    if (event.type === 'roomEnter') break
    if (event.type === 'budBounce') count++
  }
  return count
}

/** 5-1: 春芽台 →(spring bud)→ 花风台 →(thermal bell)→ 热铃顶 →(spring bud, left)→ 春苞顶 → exit. */
function solve5_1(sim, _style = 0) {
  const on = onLabel(sim)
  if (on === '春芽台') return input({ axis: 1 })
  if (on === '花风台') {
    if (sim.season !== 'summer') return input({ axis: 1, setSeason: 'summer' })
    if (inRange(sim)) return input({ axis: 1, pressAttack: true })
    return input({ axis: 1 })
  }
  if (on === '热铃顶') {
    // 落回热铃顶后切回春，向左走到回春苞起跳（左上方出口）。
    if (sim.season !== 'spring') return input({ axis: -1, setSeason: 'spring' })
    return input({ axis: -1 })
  }
  if (on === '春苞顶') return input({ axis: -1 })
  // Airborne: the first bud flight goes right; the return-bud flight (second bounce) goes left.
  if (roomBudBounces(sim) >= 2) return input({ axis: -1 })
  return input({ axis: 1 })
}

/** 5-2: 晴澜台 → (thermal bell) 热铃台 → (spring bud) 夏荷台(lotus) → walk to its far-right exit. */
function solve5_2(sim, _style = 0) {
  const lx = localX(sim)
  const on = onLabel(sim)
  if (on === '晴澜台') {
    if (sim.season !== 'summer') return input({ axis: 1, setSeason: 'summer' })
    if (inRange(sim)) return input({ axis: 1, pressAttack: true })
    return input({ axis: 1 })
  }
  if (on === '热铃台') {
    if (sim.season !== 'spring') return input({ axis: 1, setSeason: 'spring' })
    return input({ axis: 1 })
  }
  if (on === '夏荷台') {
    if (sim.season !== 'summer') return input({ axis: -1, setSeason: 'summer' })
    return input({ axis: 1 })
  }
  // Airborne.
  if (sim.season === 'spring') {
    // bud flight: switch to summer before touching the lotus platform.
    if (lx >= 860) return input({ axis: 1, setSeason: 'summer' })
    return input({ axis: 1 })
  }
  return input({ axis: 1 }) // thermal-bell flight / summer bud flight
}

/** 6-1 & 6-2 shared first four-season combo: 冬铃 → 春苞 → 空中夏融冰锥 → 切秋落秋叶. */
function comboAir(sim) {
  const lx = localX(sim)
  const on = onLabel(sim)
  if (on === '霜铃台') {
    if (inRange(sim)) return input({ axis: 1, pressAttack: true })
    return input({ axis: 1 })
  }
  if (on === '春苞台') {
    if (sim.season !== 'spring') return input({ axis: 1, setSeason: 'spring' })
    return input({ axis: 1 })
  }
  if (on === '秋叶顶') return null // handled by caller
  // Airborne.
  if (sim.season === 'winter') return input({ axis: 1 }) // winter-bell flight towards 春苞台
  if (sim.season === 'spring') {
    // Cross the icicle after switching to summer; the switch point is before x=826.
    if (lx >= 800) return input({ axis: 1, setSeason: 'summer' })
    return input({ axis: 1 })
  }
  if (sim.season === 'summer') {
    // Clear the whole icicle (x + 14 > ic.x + ic.w => x > 920) before switching to autumn.
    if (lx >= 950) return input({ axis: 1, setSeason: 'autumn' })
    return input({ axis: 1 })
  }
  // autumn while airborne: still the bud flight (falling onto 秋叶顶 in 6-1); 6-2 handles autumn itself.
  return input({ axis: 1 })
}

/** 6-1: four-season combo then walk right into the 秋叶顶 exit (→ 6-2). */
function solve6_1(sim, _style = 0) {
  const air = comboAir(sim)
  if (air) return air
  // On 秋叶顶: walk right into the exit window.
  return input({ axis: 1 })
}

/** 6-2: four-season combo → switch autumn → hit the high 秋铃 → ride it to 终台 → settle at x=620. */
function solve6_2(sim, _style = 0) {
  const lx = localX(sim)
  const on = onLabel(sim)
  if (on === '霜铃台' || on === '春苞台') return comboAir(sim)
  if (on === '终台') {
    if (lx > 640) return input({ axis: -1 })
    if (lx < 600) return input({ axis: 1 })
    return input({ axis: 0 })
  }
  // Airborne in autumn: after clearing the icicle, hit the high autumn bell and ride it left to 终台.
  if (sim.season === 'autumn') {
    if (findTargetBell(sim, -1, false)) return input({ axis: -1, pressAttack: true })
    if (sim.runHits >= 2) return input({ axis: -1 }) // already rang 秋铃: hold the leftward launch
    return input({ axis: 1 })
  }
  const air = comboAir(sim)
  if (air) return air
  return input({ axis: 1 })
}

export const SOLVERS = Object.freeze({
  '5-1': solve5_1,
  '5-2': solve5_2,
  '6-1': solve6_1,
  '6-2': solve6_2,
})

/** Dispatch on the current room id. Returns a SeasonInput for one 1/120s tick. */
export function solve(sim, style = 0) {
  const id = sim.rooms[sim.roomIndex]?.id
  const fn = SOLVERS[id]
  if (!fn) throw new Error(`room-ch56-solutions: no solver for room ${id}`)
  return fn(sim, style)
}

/** Equivalent minimal controller factory; the returned function is called once per tick. */
export function makeSolver(roomId, style = 0) {
  const fn = SOLVERS[roomId]
  if (!fn) throw new Error(`room-ch56-solutions: no solver for room ${roomId}`)
  return (sim) => fn(sim, style)
}
