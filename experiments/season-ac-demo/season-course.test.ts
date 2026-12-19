import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COURSE_STEP,
  COURSE_TERMINAL,
  COURSE_WORLD_END,
  checkpointForSection,
  countCollectedLeaves,
  createSeasonSimulation,
  cycleSeason,
  findTargetBell,
  findTargetGuard,
  isSlabSolid,
  respawnAtCheckpoint,
  stepSeasonSimulation,
  switchSeason,
  unlockAC,
  type SeasonId,
  type SeasonInput,
  type SeasonSimulation,
} from './season-course.ts'

function runSteps(sim: SeasonSimulation, ticks: number, makeInput: (tick: number) => SeasonInput): void {
  for (let i = 0; i < ticks; i++) stepSeasonSimulation(sim, makeInput(i), COURSE_STEP)
}

const NO_INPUT: SeasonInput = { axis: 0, down: false, holdJump: false }

/** Put a synthetic player pose into a rule-test fixture. Route tests never use this. */
function pose(sim: SeasonSimulation, x: number, y: number, on: SeasonSimulation['player']['on'] = null): void {
  sim.player.x = x
  sim.player.y = y
  sim.player.on = on
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.invuln = 0
}

test('STRICTLY NO DOUBLE-JUMP: mid-air second Jump MUST NOT jump; airDash refreshes only on ground/hit', () => {
  const sim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' })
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

  // Place the fixture high enough that the falling dash test cannot land on the start ledge.
  pose(sim, 160, -100)
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: false, pressDash: true }, COURSE_STEP)
  assert.equal(sim.player.airDash, 0, 'Air-dash consumed in mid-air')
  runSteps(sim, 36, () => ({ axis: 0, down: false, holdJump: false }))
  assert.equal(sim.player.on, null, 'Fixture must still be airborne for the second dash attempt')
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: false, pressDash: true }, COURSE_STEP)
  assert.equal(sim.player.dash, 0, 'Cannot dash a second time before touching ground or hitting pogo target')
})

test('Dual-polarity hazards: winter thorns are safe ice, autumn thorns are lethal; icicles melt only in summer', () => {
  const thornsSim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' })
  const thorns = thornsSim.slabs.find((s) => s.kind === 'thorns')!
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

  const iceSim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' })
  const icicle = iceSim.icicles[0]!
  pose(iceSim, icicle.x + icicle.w / 2, icicle.y + icicle.h - 20)
  stepSeasonSimulation(iceSim, NO_INPUT, COURSE_STEP)
  assert.equal(iceSim.icicleResets, 1, 'Hanging icicle outside summer must trigger clean respawn')

  switchSeason(iceSim, 'summer')
  pose(iceSim, icicle.x + icicle.w / 2, icicle.y + icicle.h - 20)
  runSteps(iceSim, 12, () => NO_INPUT)
  assert.equal(iceSim.icicleResets, 1, 'Summer must melt the hanging icicle completely')
})

test('Seasonal mechanics: sinking lotus, crumbling leaf, vine chime, bud down-slash, and autumn tailwind', () => {
  const lotusSim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'summer' })
  const lotus = lotusSim.slabs.find((s) => s.kind === 'lotus')!
  assert.equal(isSlabSolid(lotus, 'summer'), true)
  assert.equal(isSlabSolid(lotus, 'autumn'), false)
  pose(lotusSim, lotus.x + lotus.w / 2, lotus.y, lotus)
  runSteps(lotusSim, 62, () => NO_INPUT)
  assert.ok(lotus.brokenTimer > 0, 'Lotus pad must sink after its 0.45s lifetime')
  assert.equal(lotusSim.lotusTouches, 1)

  const crumbleSim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' })
  const crumble = crumbleSim.slabs.find((s) => s.kind === 'crumbling')!
  assert.equal(isSlabSolid(crumble, 'autumn'), true)
  assert.equal(isSlabSolid(crumble, 'spring'), false)
  pose(crumbleSim, crumble.x + crumble.w / 2, crumble.y, crumble)
  runSteps(crumbleSim, 72, () => NO_INPUT)
  assert.ok(crumble.brokenTimer > 0, 'Crumbling leaf must break after its 0.55s lifetime')
  assert.equal(crumbleSim.crumbleTouches, 1)

  const vineSim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' })
  const vine = vineSim.bells.find((b) => b.kind === 'vine')!
  runSteps(vineSim, 40, () => NO_INPUT)
  assert.ok(vine.y < vine.baseY - 120, 'Vine chime must retract outside spring')
  switchSeason(vineSim, 'spring')
  assert.equal(vine.y, vine.baseY, 'Vine chime must snap down to its base position in spring')

  const budSim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'spring' })
  const bud = budSim.buds[0]!
  const beforeBounces = budSim.budBounces
  pose(budSim, bud.x, bud.y - 90)
  budSim.player.vy = 80
  stepSeasonSimulation(budSim, { axis: 0, down: true, holdJump: false, pressAttack: true }, COURSE_STEP)
  assert.equal(budSim.budSlashBoosts, 1, 'Down-slashing a bloomed spring bud must trigger the strong bounce')
  assert.ok(budSim.player.vy <= -1350, `Strong bud bounce should be at most -1350 vy, got ${budSim.player.vy}`)
  assert.ok(budSim.budBounces >= beforeBounces + 1)
  assert.ok(budSim.aerialCombo >= 1)

  const wind = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' }).tailwinds[0]!
  const windSim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' })
  pose(windSim, wind.x + 30, wind.y + 80)
  runSteps(windSim, 12, () => ({ axis: 0, down: false, holdJump: true }))
  assert.equal(windSim.player.inTailwind, true, 'Autumn player inside the tunnel must be carried by the tailwind')
  assert.ok(windSim.player.vx > 0, 'Tailwind should carry even with no horizontal input')

  const summerWindSim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'summer' })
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

test('Level data invariants: checkpoints, anchors, guards, leaves and high terminal', () => {
  const sim = createSeasonSimulation({ acUnlocked: true })
  assert.equal(sim.slabs.length, 56)
  assert.equal(new Set(sim.slabs.map((s) => s.id)).size, sim.slabs.length)
  assert.equal(sim.leaves.length, 6)
  assert.deepEqual(sim.leaves.map((l) => l.id).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5])
  assert.equal(sim.guards.length, 3)
  assert.equal(new Set(sim.guards.map((g) => g.id)).size, 3)

  for (let section = 0; section <= 6; section++) {
    const cp = checkpointForSection(sim.slabs, section)
    assert.equal(cp.ground.kind, 'stone', `section ${section} checkpoint must be all-season safe`)
    assert.equal(cp.ground.checkpointSection, section)
    assert.ok(cp.x >= cp.ground.x && cp.x <= cp.ground.x + cp.ground.w, `section ${section} checkpoint.x must land on its slab`)
  }

  for (const guard of sim.guards) {
    const slab = sim.slabs[guard.slabId]
    assert.ok(slab, `${guard.id} references an existing slab`)
    assert.equal(guard.y, slab.y)
    assert.ok(guard.minX >= slab.x && guard.maxX <= slab.x + slab.w, `${guard.id} patrol stays on its slab`)
    assert.ok(guard.homeX >= guard.minX && guard.homeX <= guard.maxX)
    assert.equal(isSlabSolid(slab, 'winter'), true)
  }

  const anchorTiers = [...new Set(sim.slabs.flatMap((s) => (s.respawnTier === undefined ? [] : [s.respawnTier])))].sort((a, b) => a - b)
  assert.deepEqual(anchorTiers, [1, 3, 5, 7, 9, 11], 'each chapter must expose one shared/paired mid-chapter safe landing')
  for (const slab of sim.slabs) {
    if (slab.respawnTier === undefined) continue
    assert.equal(slab.kind, 'stone', 'respawn anchors must be safe in every season')
    assert.equal(slab.checkpointSection, undefined, 'respawn anchors must not advance chapter section')
  }

  const terminalGround = sim.slabs.find(
    (s) => s.kind === 'stone' && COURSE_TERMINAL.x >= s.x && COURSE_TERMINAL.x <= s.x + s.w && Math.abs(s.y - COURSE_TERMINAL.y) < 10,
  )
  assert.ok(terminalGround, 'terminal must stand on a stone platform at COURSE_TERMINAL')
  assert.equal(terminalGround.checkpointSection, 6)
  assert.equal(checkpointForSection(sim.slabs, 6).ground, terminalGround)
  assert.ok(sim.slabs.every((s) => s.x + s.w <= COURSE_WORLD_END), 'all slabs must be inside the world end')
  assert.ok(COURSE_WORLD_END >= 12240 * 1.3, 'new world must provide at least 1.3x the old horizontal room budget')
  assert.ok(COURSE_TERMINAL.y <= 320, 'printer terminal should sit on the high final platform')
})

type RouteOutcome = {
  sim: SeasonSimulation
  ticks: number
  error: string | null
  ranks: number[]
  visited: string[]
}

type RouteVariant = 'main' | 'ch2Low' | 'ch4Direct' | 'ch5Low' | 'ch6Inner'

/**
 * Full-collection main route: leafless the player takes the rewarding/loop branch of every fork,
 * defeats all optional guards, and reaches the high printer. All movement goes through SeasonInput.
 */
function runMainRoute(style: 0 | 1, variant: RouteVariant = 'main'): RouteOutcome {
  const sim = createSeasonSimulation({ style, acUnlocked: true, initialSeason: 'winter' })
  let ch1Ice = false
  let ch1Leaf = false
  let ch3JumpedThorns = false
  let ch3SwitchedSummer = false
  let ch3VineHit = false
  let ch3LandedHigh = false
  let ch4Phase = 'initial'
  let ch5Phase = 'entry'
  let ch6Phase = 'entry'
  let error: string | null = null
  let ticks = 0
  const seenRanks = new Set<number>([sim.checkpointRank])
  const visited = new Set<string>()
  const ch4Thresholds: Partial<Record<number, number>> = { 33: 8070, 34: 8390, 35: 8710, 36: 9030 }

  for (let tick = 0; tick < 9000; tick++) {
    const p = sim.player
    const on = p.on
    let axis: -1 | 0 | 1 = 1
    let pressJump = false
    let pressAttack = false
    let setSeason: SeasonId | null = null
    const holdJump = true
    const section = sim.section
    if (on?.label) visited.add(on.label)

    if (section === 0) {
      if (on && on.id === 5 && Math.abs(p.x - 1250) <= 16 && !ch1Ice) {
        pressJump = true
        ch1Ice = true
      }
      if (on && on.id === 6 && p.x > 1660 && sim.season !== 'spring') setSeason = 'spring'
      if (on && on.id === 7 && p.x >= 2010 && !ch1Leaf) {
        pressJump = true
        ch1Leaf = true
      }
    } else if (section === 1) {
      if (variant === 'ch2Low') {
        if (sim.season !== 'summer') setSeason = 'summer'
        // Precision has a longer, lower launch; jump earlier on the low bank.
        if (on && on.id === 16 && p.x >= on.x + on.w - (style === 1 ? 95 : 35)) pressJump = true
        if (on && on.kind === 'lotus' && p.x >= on.x + on.w - 25) pressJump = true
        if (on && on.id === 22 && p.x >= on.x + on.w - 35) pressJump = true
        if (findTargetBell(sim, 1, false) && p.slashCD <= 0) pressAttack = true
      } else {
        if (sim.season !== 'autumn') setSeason = 'autumn'
        if (on && on.id === 8 && p.x >= 2520) pressJump = true
        if (on && on.id === 11 && p.x >= on.x + on.w - 35) pressJump = true
        if (on && on.id === 12 && p.x >= on.x + on.w - 55) pressJump = true
        if (on && on.id === 13 && p.x >= 4075) pressJump = true
        if (on && on.id === 14 && p.x >= on.x + on.w - 35) pressJump = true
        if (findTargetBell(sim, 1, false) && p.slashCD <= 0) pressAttack = true
      }
    } else if (section === 2) {
      if (p.x < 5450 && sim.season !== 'winter') setSeason = 'winter'
      if (on && on.id === 24 && p.x >= on.x + on.w - 60 && !ch3JumpedThorns) {
        pressJump = true
        ch3JumpedThorns = true
      }
      if (ch3JumpedThorns && !on && p.x > sim.slabs[24]!.x + sim.slabs[24]!.w - 10 && !ch3SwitchedSummer) {
        ch3SwitchedSummer = true
        setSeason = 'summer'
      }
      if (on && on.id === 25) {
        if (sim.season !== 'summer') setSeason = 'summer'
        if (findTargetBell(sim, 1, false) && p.slashCD <= 0) pressAttack = true
      }
      if (on && on.id === 26) {
        if (sim.season !== 'spring') setSeason = 'spring'
        if (p.x >= sim.bells[4]!.x + 42) {
          axis = -1
          if (findTargetBell(sim, -1, false) && p.slashCD <= 0) {
            pressAttack = true
            ch3VineHit = true
          }
        }
      }
      if (ch3VineHit && !ch3LandedHigh) {
        axis = -1
        if (on && on.id === 27) ch3LandedHigh = true
      }
      if (ch3LandedHigh) {
        axis = 1
        if (on && [27, 28, 29, 30].includes(on.id) && p.x >= on.x + on.w - 35) pressJump = true
      }
    } else if (section === 3) {
      if (variant === 'ch4Direct') {
        if (sim.season !== 'autumn') setSeason = 'autumn'
        if (ch4Phase === 'initial') {
          if (on && on.id === 31 && p.x >= 7660) {
            pressJump = true
            ch4Phase = 'directAir'
          }
        } else {
          if (ch4Phase === 'directAir' && !on && p.x > 7690) ch4Phase = 'descent'
          const threshold = on ? ch4Thresholds[on.id] : undefined
          if (threshold !== undefined && p.x >= threshold) pressJump = true
        }
      } else {
        if (ch4Phase === 'initial' && sim.season !== 'autumn') setSeason = 'autumn'
        if (ch4Phase === 'initial') {
          if (on && on.id === 31 && p.x >= 7660) ch4Phase = 'falling'
        } else if (ch4Phase === 'falling') {
          if (on && on.id === 38) ch4Phase = 'floor'
        } else if (ch4Phase === 'floor') {
          if (p.x > 7475) axis = -1
          else if (p.x < 7445) axis = 1
          else axis = 0
          if (on && on.id === 38 && Math.abs(p.x - 7460) <= 35 && sim.season === 'autumn' && p.slashCD <= 0) {
            if (findTargetBell(sim, 0, false)) {
              pressAttack = true
              ch4Phase = 'bounce1'
            }
          }
        } else if (ch4Phase === 'bounce1') {
          axis = 0
          if (on && on.id === 39) ch4Phase = 'perch'
        } else if (ch4Phase === 'perch') {
          axis = 0
          if (sim.season !== 'winter') setSeason = 'winter'
          else if (findTargetBell(sim, 0, false) && p.slashCD <= 0) {
            pressAttack = true
            ch4Phase = 'bounce2'
          }
        } else if (ch4Phase === 'bounce2') {
          axis = 0
          if (on && on.id === 31) ch4Phase = 'returned'
        } else if (ch4Phase === 'returned') {
          if (sim.season !== 'autumn') setSeason = 'autumn'
          if (on && on.id === 31 && p.x >= 7660) pressJump = true
          if (!on && p.x > 7690) ch4Phase = 'descent'
        } else if (ch4Phase === 'descent') {
          const threshold = on ? ch4Thresholds[on.id] : undefined
          if (threshold !== undefined && p.x >= threshold) pressJump = true
        }
      }
    } else if (section === 4) {
      if (variant === 'ch5Low') {
        if (sim.season !== 'summer') setSeason = 'summer'
        if (on && on.id === 43 && findTargetBell(sim, 1, false) && p.slashCD <= 0) pressAttack = true
        if (on && [42, 44, 45].includes(on.id) && p.x >= on.x + on.w - 35) pressJump = true
      } else if (ch5Phase === 'entry') {
        if (sim.season !== 'spring') setSeason = 'spring'
        if (on && on.id === 40) ch5Phase = 'tower'
      } else if (ch5Phase === 'tower') {
        if (on && on.id === 40 && p.x >= on.x + on.w - 35) pressJump = true
        if (on && on.id === 41) ch5Phase = 'bridge'
      } else if (ch5Phase === 'bridge') {
        if (on && on.id === 42) ch5Phase = 'central'
      } else if (ch5Phase === 'central') {
        if (sim.season !== 'winter') setSeason = 'winter'
        else {
          const g = findTargetGuard(sim)
          if (g && g.id === 'guard-tower-a' && p.slashCD <= 0) {
            axis = 0
            pressAttack = true
            ch5Phase = 'afterA'
          }
        }
      } else if (ch5Phase === 'afterA') {
        if (sim.season !== 'winter') setSeason = 'winter'
        if (on && sim.guards[0]!.broken) ch5Phase = 'seekB'
      } else if (ch5Phase === 'seekB') {
        if (sim.season !== 'winter') setSeason = 'winter'
        if (on && p.slashCD <= 0) {
          const g = findTargetGuard(sim)
          if (g && g.id === 'guard-tower-b') {
            pressAttack = true
            ch5Phase = 'afterB'
          }
        }
      } else if (ch5Phase === 'afterB') {
        if (on && sim.guards[1]!.broken) ch5Phase = 'post'
      } else if (ch5Phase === 'post') {
        if (on && [42, 44, 45].includes(on.id) && p.x >= on.x + on.w - 35) pressJump = true
      }
    } else if (section === 5) {
      if (ch6Phase === 'entry') {
        if (sim.season !== 'spring') setSeason = 'spring'
        if (on && on.id === 50) ch6Phase = 'mid'
      } else if (ch6Phase === 'mid') {
        const bellSeason: SeasonId = variant === 'ch6Inner' ? 'autumn' : 'summer'
        if (sim.season !== bellSeason) setSeason = bellSeason
        if (findTargetBell(sim, 1, false) && p.slashCD <= 0) pressAttack = true
        if (on && on.id === 51) ch6Phase = 'outer1'
      } else if (ch6Phase === 'outer1') {
        if (sim.season !== 'autumn') setSeason = 'autumn'
        if (on && on.id === 51 && p.x >= 13665) pressJump = true
        if (on && on.id === 52) ch6Phase = 'outer2'
      } else if (ch6Phase === 'outer2') {
        if (sim.season !== 'winter') setSeason = 'winter'
        if (on && on.id === 52 && p.x >= on.x + on.w - 35) pressJump = true
        if (on && on.id === 53) ch6Phase = 'ice'
      } else if (ch6Phase === 'ice') {
        if (variant === 'ch6Inner') {
          if (on && on.id === 54) ch6Phase = 'terminal'
          else if (on && on.id === 53 && p.x >= on.x + on.w - 35) pressJump = true
        } else if (on && on.id === 54) ch6Phase = 'terminal'
        else if (on && on.id === 53) {
          if (!sim.leaves[5]!.taken) {
            if (p.x < 15020) axis = 1
            else if (p.x <= 15070) {
              axis = 0
              pressJump = true
              ch6Phase = 'leafAir'
            } else axis = -1
          } else if (sim.guards[2]!.broken) {
            if (p.x >= on.x + on.w - 35) pressJump = true
          } else if (findTargetGuard(sim) && p.slashCD <= 0) {
            pressAttack = true
            ch6Phase = 'guardFallback'
          }
        }
      } else if (ch6Phase === 'leafAir') {
        axis = 0
        if (on && on.id === 55) ch6Phase = 'onPerch'
        else if (on && on.id === 53) ch6Phase = 'ice'
      } else if (ch6Phase === 'onPerch') {
        axis = 0
        if (sim.guards[2]!.broken) ch6Phase = 'returnFromPerch'
        else if (findTargetGuard(sim) && p.slashCD <= 0) {
          axis = -1
          pressAttack = true
          ch6Phase = 'perchKnock'
        }
      } else if (ch6Phase === 'perchKnock') {
        axis = -1
        if (on && on.id === 53) ch6Phase = 'iceAfter'
      } else if (ch6Phase === 'returnFromPerch') {
        axis = 1
        if (on && on.id === 53) ch6Phase = 'iceAfter'
      } else if (ch6Phase === 'iceAfter') {
        if (on && on.id === 54) ch6Phase = 'terminal'
        else if (on && on.id === 53 && p.x >= on.x + on.w - 35) pressJump = true
      }
    }

    const eventsBefore = sim.events.length
    stepSeasonSimulation(sim, { axis, down: false, holdJump, pressJump, pressAttack, setSeason }, COURSE_STEP)
    ticks = tick + 1
    seenRanks.add(sim.checkpointRank)
    const freshEvents = sim.events.slice(eventsBefore)
    const respawn = freshEvents.find((e) => e.type === 'respawn')
    if (respawn) {
      error = `unexpected respawn at tick ${tick}: ${respawn.type} ${JSON.stringify(respawn)} state=${JSON.stringify({
        x: Math.round(p.x), y: Math.round(p.y), on: on?.label, section: sim.section, season: sim.season, phase: [ch4Phase, ch5Phase, ch6Phase],
      })}`
      break
    }
    if (sim.nearTerminal && sim.player.on) break
  }
  if (!error && !(sim.nearTerminal && sim.player.on)) error = `route timed out at tick ${ticks}: ${JSON.stringify({ x: sim.player.x, y: sim.player.y, on: sim.player.on?.label, section: sim.section })}`
  return { sim, ticks, error, ranks: [...seenRanks].sort((a, b) => a - b), visited: [...visited] }
}

for (const style of [0, 1] as const) {
  const label = style === 0 ? '疾行' : '精控'
  const baselineTicks = style === 0 ? 2676 : 2788

  test(`Full 6-section expanded course (${label}) — 6/6 leaves, 3/3 guards, no resets, >=1.3x baseline`, () => {
    const route = runMainRoute(style)
    assert.equal(route.error, null, route.error ?? 'main route failed')
    const { sim, ticks } = route
    assert.equal(sim.section, 6)
    assert.equal(sim.player.on?.id, 54, 'must finish standing on the high printer platform')
    assert.equal(sim.nearTerminal, true)
    assert.equal(countCollectedLeaves(sim), 6)
    assert.deepEqual(sim.leaves.map((l) => l.taken), [true, true, true, true, true, true])
    assert.equal(sim.shatteredGuards, 3)
    assert.deepEqual(sim.guards.map((g) => g.broken), [true, true, true])
    assert.equal(sim.fallResets, 0)
    assert.equal(sim.waterResets, 0)
    assert.equal(sim.guardResets, 0)
    assert.equal(sim.thornResets, 0)
    assert.equal(sim.icicleResets, 0)
    assert.deepEqual(route.ranks, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'main route must land every chapter entry and mid-chapter safe anchor')

    assert.ok(sim.budBounces >= 3, 'main route should use spring bud relays in 01, 05 and 06')
    assert.ok(sim.iceSlideJumps >= 2, 'main route should use winter ice slides in 01 and 03')
    assert.ok(sim.crumbleTouches >= 4, 'main route should traverse the 04 crumble descent')
    assert.ok(ticks >= Math.ceil(baselineTicks * 1.3), `${label} main route ${ticks} ticks must be at least 1.3x original ${baselineTicks} ticks`)

    // Extra diagnostic in the assertion message only on failure; keeps normal test output quiet.
    assert.ok(sim.clock >= 30, `new main route should be a longer real course, got ${sim.clock.toFixed(2)}s`)
  })
}

test('Mid-chapter safe landing becomes the respawn point without advancing the section', () => {
  const sim = createSeasonSimulation({ acUnlocked: true })
  const start = checkpointForSection(sim.slabs, 0)
  const anchor = sim.slabs.find((slab) => slab.respawnTier === 1)!
  assert.ok(anchor, 'chapter 1 must have a mid-chapter safe landing')
  assert.equal(anchor.id, 7)

  respawnAtCheckpoint(sim, 'manual')
  assert.equal(sim.section, 0)
  assert.equal(sim.checkpoint.ground.id, start.ground.id)
  assert.equal(sim.player.x, start.x)

  // Drop from above the anchor through real falling physics; landing must update the checkpoint.
  pose(sim, anchor.x + anchor.w / 2, anchor.y - 40)
  for (let i = 0; i < 120 && sim.player.on !== anchor; i++) stepSeasonSimulation(sim, NO_INPUT, COURSE_STEP)
  assert.equal(sim.player.on, anchor)
  assert.equal(sim.section, 0, 'mid-chapter anchors must not advance section')
  assert.equal(sim.checkpointRank, 1)
  assert.equal(sim.checkpoint.ground, anchor)
  assert.equal(sim.checkpoint.x, anchor.x + anchor.w / 2)

  respawnAtCheckpoint(sim, 'fall')
  assert.equal(sim.player.x, anchor.x + anchor.w / 2)
  assert.equal(sim.player.y, anchor.y)
  assert.equal(sim.player.on, anchor)
  assert.equal(sim.section, 0)
  assert.equal(sim.checkpointRank, 1)

  // A fresh run that has never reached an anchor must respawn at its chapter entry, not at a midpoint.
  const fresh = createSeasonSimulation({ acUnlocked: true })
  respawnAtCheckpoint(fresh, 'manual')
  assert.equal(fresh.section, 0)
  assert.equal(fresh.checkpoint.ground.id, start.ground.id)
  assert.equal(fresh.player.x, start.x)
  assert.equal(fresh.checkpointRank, 0)
})

test('A later same-tier safe landing advances the respawn point (chapter 4 well -> stub)', () => {
  const sim = createSeasonSimulation({ acUnlocked: true })
  const cp3 = checkpointForSection(sim.slabs, 3)
  sim.section = 3
  sim.checkpoint = cp3
  sim.checkpointRank = 6

  const well = sim.slabs.find((s) => s.id === 39)!
  pose(sim, well.x + well.w / 2, well.y - 40)
  for (let i = 0; i < 120 && sim.player.on !== well; i++) stepSeasonSimulation(sim, NO_INPUT, COURSE_STEP)
  assert.equal(sim.player.on, well)
  assert.equal(sim.checkpoint.ground, well)
  assert.equal(sim.checkpointRank, 7)
  assert.equal(sim.section, 3)

  // The main route returns from the well and lands on the later stub without a new tier value.
  const stub = sim.slabs.find((s) => s.id === 32)!
  pose(sim, stub.x + stub.w / 2, stub.y - 40)
  for (let i = 0; i < 120 && sim.player.on !== stub; i++) stepSeasonSimulation(sim, NO_INPUT, COURSE_STEP)
  assert.equal(sim.player.on, stub)
  assert.equal(sim.checkpoint.ground, stub, 'a later anchor of the same tier must replace the earlier one')
  assert.equal(sim.checkpoint.x, stub.x + stub.w / 2)
  assert.equal(sim.checkpointRank, 7)
  assert.equal(sim.section, 3)

  respawnAtCheckpoint(sim, 'fall')
  assert.equal(sim.player.x, stub.x + stub.w / 2)
  assert.equal(sim.player.y, stub.y)
  assert.equal(sim.player.on, stub)
  assert.equal(sim.section, 3)
})

const alternativeCases = [
  {
    variant: 'ch2Low',
    leaves: [true, false, true, true, true, true],
    guards: [true, true, true],
    includes: ['02·荷池低岸', '02·荷池中层一'],
    excludes: ['02·风廊一'],
  },
  {
    variant: 'ch4Direct',
    leaves: [true, true, true, true, true, true],
    guards: [true, true, true],
    includes: ['04·脆叶直降台', '04·脆叶一'],
    excludes: ['04·钟井底', '04·井腰半阶'],
  },
  {
    variant: 'ch5Low',
    leaves: [true, true, true, true, false, true],
    guards: [false, false, true],
    includes: ['05·下塔底', '05·中央影台'],
    excludes: ['05·上塔顶'],
  },
  {
    variant: 'ch6Inner',
    leaves: [true, true, true, true, true, false],
    guards: [true, true, false],
    includes: ['06·四时中层', '06·外环一'],
    excludes: ['06·终台侧台'],
  },
] as const

for (const style of [0, 1] as const) {
  const label = style === 0 ? '疾行' : '精控'
  for (const alt of alternativeCases) {
    test(`Alternate route ${alt.variant} (${label}) reaches the high terminal without resets`, () => {
      const route = runMainRoute(style, alt.variant)
      assert.equal(route.error, null, route.error ?? `${alt.variant} failed`)
      const { sim } = route
      assert.equal(sim.section, 6)
      assert.equal(sim.nearTerminal, true)
      assert.equal(sim.player.on?.id, 54)
      assert.deepEqual(sim.leaves.map((l) => l.taken), alt.leaves)
      assert.deepEqual(sim.guards.map((g) => g.broken), alt.guards)
      assert.equal(sim.fallResets, 0)
      assert.equal(sim.waterResets, 0)
      assert.equal(sim.guardResets, 0)
      assert.equal(sim.thornResets, 0)
      assert.equal(sim.icicleResets, 0)
      assert.deepEqual(route.ranks, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'both routes of a fork must hit their mid-chapter safe tiers')
      for (const marker of alt.includes) assert.ok(route.visited.includes(marker), `${alt.variant} should visit ${marker}`)
      for (const marker of alt.excludes) assert.ok(!route.visited.includes(marker), `${alt.variant} should skip ${marker}`)
      if (alt.variant === 'ch2Low') assert.ok(sim.lotusTouches >= 1, 'ch2 low route must use sinking lotus pads')
    })
  }
}
