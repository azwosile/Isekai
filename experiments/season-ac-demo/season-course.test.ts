import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COURSE_STEP,
  COURSE_TERMINAL,
  createSeasonSimulation,
  stepSeasonSimulation,
  switchSeason,
  cycleSeason,
  unlockAC,
  countCollectedLeaves,
  findTargetBell,
  findTargetGuard,
  isSlabSolid,
  type SeasonId,
  type SeasonInput,
  type SeasonSimulation,
} from './season-course.ts'

function runSteps(sim: SeasonSimulation, ticks: number, makeInput: (tick: number) => SeasonInput): void {
  for (let i = 0; i < ticks; i++) {
    stepSeasonSimulation(sim, makeInput(i), COURSE_STEP)
  }
}

test('STRICTLY NO DOUBLE-JUMP: mid-air second Jump MUST NOT jump; airDash refreshes only on ground/hit', () => {
  const sim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' })
  assert.equal('airJump' in sim.player, false, 'airJump property must not exist on SeasonPlayer')

  // First jump from solid ground works cleanly
  stepSeasonSimulation(sim, { axis: 0, down: false, holdJump: true, pressJump: true }, COURSE_STEP)
  assert.equal(sim.player.on, null)
  assert.ok(sim.player.vy < -900, 'Single ground jump must launch upward')

  // Wait past short-hop apex until clearly falling in mid-air
  for (let i = 0; i < 45 && sim.player.vy <= 120; i++) {
    stepSeasonSimulation(sim, { axis: 0, down: false, holdJump: false }, COURSE_STEP)
  }
  assert.equal(sim.player.on, null, 'Player must still be airborne')
  assert.ok(sim.player.vy > 100, 'Player must be falling in mid-air')
  const vyBefore = sim.player.vy

  // Press Jump again in mid-air -> MUST NOT trigger double-jump!
  stepSeasonSimulation(sim, { axis: 0, down: false, holdJump: true, pressJump: true }, COURSE_STEP)
  assert.ok(sim.player.vy >= vyBefore, `Mid-air second jump MUST NOT launch upward! before=${vyBefore}, after=${sim.player.vy}`)

  // Air-Dash works once high in mid-air, then cannot dash again until landing or hitting pogo target
  sim.player.y = 220
  sim.player.vy = 0
  sim.player.on = null
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: false, pressDash: true }, COURSE_STEP)
  assert.equal(sim.player.airDash, 0, 'Air-dash consumed in mid-air')
  runSteps(sim, 36, () => ({ axis: 0, down: false, holdJump: false }))
  assert.equal(sim.player.on, null, 'Player must still be airborne during second dash attempt')
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: false, pressDash: true }, COURSE_STEP)
  assert.equal(sim.player.dash, 0, 'Cannot dash a second time before touching ground or hitting pogo target')
})

test('Dual-polarity hazards: Snow-Capped Thorns (Winter safe) vs Hanging Icicles (Summer melted)', () => {
  const sim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'autumn' })

  // Move to Island 2 checkpoint right before Snow-Capped Thorns (Slab 7: x 4150..4640, y 480)
  sim.section = 2
  sim.checkpoint = { x: 3845, ground: sim.slabs[6]! }
  sim.player.x = 4260
  sim.player.y = 480
  sim.player.on = null
  // Autumn thorns -> lethal reset!
  stepSeasonSimulation(sim, { axis: 0, down: false, holdJump: false }, COURSE_STEP)
  assert.equal(sim.thornResets, 1, 'Active thorns in autumn must trigger clean respawn')

  // Switch to Winter -> Snow-Capped Thorns become a safe icy runway + ice-slide jump boost!
  switchSeason(sim, 'winter')
  sim.player.x = 4200
  sim.player.y = 480
  sim.player.on = sim.slabs[7]!
  runSteps(sim, 45, () => ({ axis: 1, down: false, holdJump: false }))
  assert.equal(sim.thornResets, 1, 'Winter snow-capped thorns must be 100% safe')
  assert.equal(sim.player.onIce, true, 'Winter snow-capped thorns act as smooth ice surface')
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: true, pressJump: true }, COURSE_STEP)
  assert.equal(sim.iceSlideJumps, 1, 'Jumping out of ice slide must grant momentum boost')
  assert.ok(sim.player.vx >= 590, `Ice-slide jump boost expected >= 590, got ${sim.player.vx}`)

  // Hanging Icicle #0 (x: 4735..4791, y: 215..420): lethal in Winter, harmless in Summer!
  sim.player.x = 4760
  sim.player.y = 360
  sim.player.on = null
  sim.player.invuln = 0
  stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: false }, COURSE_STEP)
  assert.equal(sim.icicleResets, 1, 'Hanging icicle in winter must trigger clean respawn')

  switchSeason(sim, 'summer')
  sim.player.x = 4760
  sim.player.y = 360
  sim.player.on = null
  sim.player.invuln = 0
  runSteps(sim, 12, () => ({ axis: 1, down: false, holdJump: false }))
  assert.equal(sim.icicleResets, 1, 'Melted hanging icicle in summer must be 100% harmless')
})

test('New seasonal mechanics: Sinking Lotus (0.45s), Crumbling Leaf (0.55s), Vine Chime, Bud down-slash, Tailwind & Aerial Combo', () => {
  const sim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'summer' })

  // 1. Sinking Lotus Pad #4 (0.45s buoyant footing in Summer, non-solid outside Summer)
  const lotus = sim.slabs[4]!
  assert.equal(isSlabSolid(lotus, 'summer'), true)
  assert.equal(isSlabSolid(lotus, 'autumn'), false)
  sim.player.x = lotus.x + 80
  sim.player.y = lotus.y
  sim.player.on = lotus
  runSteps(sim, 62, () => ({ axis: 0, down: false, holdJump: false }))
  assert.ok(lotus.brokenTimer > 0, 'Lotus pad must sink after 0.45s')
  assert.equal(sim.lotusTouches, 1)

  // 2. Crumbling Leaf Ledge #9 (0.55s crumble in Autumn)
  switchSeason(sim, 'autumn')
  const crumb = sim.slabs[9]!
  assert.equal(isSlabSolid(crumb, 'autumn'), true)
  assert.equal(isSlabSolid(crumb, 'spring'), false)
  sim.player.x = crumb.x + 80
  sim.player.y = crumb.y
  sim.player.on = crumb
  runSteps(sim, 72, () => ({ axis: 0, down: false, holdJump: false }))
  assert.ok(crumb.brokenTimer > 0, 'Crumbling leaf ledge must break after 0.55s')
  assert.equal(sim.crumbleTouches, 1)

  // 3. Spring Vine-Sprouted Chime #4 retracts outside Spring and unfurls in Spring
  const vineBell = sim.bells[4]!
  runSteps(sim, 40, () => ({ axis: 0, down: false, holdJump: false }))
  assert.ok(vineBell.y < vineBell.baseY - 120, 'Vine chime must retract upward outside spring')
  switchSeason(sim, 'spring')
  assert.equal(vineBell.y, vineBell.baseY, 'Vine chime must unfurl into reach in spring')

  // 4. Blossom Bud down-slash super bounce (↓+J 春绽强弹) + Aerial Combo increment
  sim.player.x = 1445
  sim.player.y = 580
  sim.player.on = null
  sim.player.vy = 80
  sim.player.slashCD = 0
  sim.freeze = 0
  stepSeasonSimulation(sim, { axis: 0, down: true, holdJump: false, pressAttack: true }, COURSE_STEP)
  assert.equal(sim.budSlashBoosts, 1, 'Down-slashing bloomed Blossom Bud must trigger 春绽强弹')
  assert.ok(sim.player.vy <= -1350, `Expected extra-high bud slash launch <= -1350, got ${sim.player.vy}`)
  assert.ok(sim.aerialCombo >= 1, 'Aerial combo must increment on mid-air bud hit')

  // Mid-air season switch increments aerialCombo too!
  const comboBefore = sim.aerialCombo
  switchSeason(sim, 'autumn')
  assert.equal(sim.aerialCombo, comboBefore + 1, 'Mid-air season switch must increment aerialCombo')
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

for (const style of [0, 1] as const) {
  const label = style === 0 ? '疾行' : '精控'

  test(`Full 6-section clearable course (${label}) — NO double-jump, 6/6 leaves, 0 resets`, () => {
    const sim = createSeasonSimulation({ style, acUnlocked: true, initialSeason: 'winter' })

    // --- SECTION 01/06: Winter ice-slide boost -> Spring Blossom Bud + Updraft -> Island 1 ---
    let s1 = false
    for (let t = 0; t < 750; t++) {
      const p = sim.player
      let setSeason: SeasonId | null = null
      let pressJump = false
      // Ice-slide jump across gap between frozen stream (end 1005) & spring meadow (start 1135)
      if (p.on && p.on.id === 1 && p.x >= 960) pressJump = true
      if (p.x >= 1280 && sim.season !== 'spring') setSeason = 'spring'
      stepSeasonSimulation(sim, { axis: 1, down: false, holdJump: true, pressJump, setSeason }, COURSE_STEP)
      if (sim.section >= 1 && p.on && p.x >= 1660) {
        s1 = true
        break
      }
    }
    assert.ok(s1, `[${label}] Sec 01 failed: x=${sim.player.x.toFixed(1)}, y=${sim.player.y.toFixed(1)}, sec=${sim.section}`)
    assert.ok(sim.iceSlideJumps >= 1, `[${label}] Expected Winter ice-slide jump in Sec 01`)
    assert.equal(sim.leaves[0]!.taken, true, `[${label}] Expected Leaf #1 collected`)

    // --- SECTION 02/06: Summer Sinking Lotus Pads -> Melt Ice + Thermal Bell -> Autumn Tailwind + 2 Shio Bells -> Island 2 ---
    let s2 = false
    for (let t = 0; t < 950; t++) {
      const p = sim.player
      let setSeason: SeasonId | null = null
      let pressJump = false
      let pressDash = false
      let pressAttack = false
      if (p.x < 2740 && sim.season !== 'summer') setSeason = 'summer'
      else if (p.x >= 2740 && sim.season !== 'autumn') setSeason = 'autumn'

      if (p.on && p.on.id === 3 && p.x >= 1865) pressJump = true
      if (p.on && p.on.id === 4 && p.x >= 2110) pressJump = true
      if (p.on && p.on.id === 5 && p.x >= 2365) pressJump = true
      // Optional crisp dash right through melted ice barrier into Thermal Bell reach
      if (!p.on && p.x >= 2410 && p.x <= 2500 && p.airDash > 0 && !p.bounce) pressDash = true
      if (findTargetBell(sim, 1, false) && !p.slashCD) pressAttack = true

      stepSeasonSimulation(
        sim,
        { axis: 1, down: false, holdJump: p.x > 2400, pressJump, pressDash, pressAttack, setSeason },
        COURSE_STEP,
      )
      if (sim.section >= 2 && p.on && p.x >= 3820) {
        s2 = true
        break
      }
    }
    assert.ok(s2, `[${label}] Sec 02 failed: x=${sim.player.x.toFixed(1)}, y=${sim.player.y.toFixed(1)}, sec=${sim.section}`)
    assert.ok(sim.lotusTouches >= 2, `[${label}] Expected both Sinking Lotus Pads traversed`)
    assert.equal(sim.leaves[1]!.taken, true, `[${label}] Expected Leaf #2 collected`)

    // --- SECTION 03/06: Winter Snow-Capped Thorns -> Summer Melt Icicles + Thermal Bell -> Spring Vine Chime -> Island 3 ---
    let s3 = false
    for (let t = 0; t < 850; t++) {
      const p = sim.player
      let setSeason: SeasonId | null = null
      let pressJump = false
      let pressAttack = false
      if (p.x < 4655 && sim.season !== 'winter') setSeason = 'winter'
      else if (p.x >= 4655 && p.x < 5020 && sim.season !== 'summer') setSeason = 'summer'
      else if (p.x >= 5020 && sim.season !== 'spring') setSeason = 'spring'

      // Ice-slide jump off right edge of snow-capped thorns!
      if (p.on && p.on.id === 7 && p.x >= 4595) pressJump = true
      if (findTargetBell(sim, 1, false) && !p.slashCD) pressAttack = true

      stepSeasonSimulation(
        sim,
        { axis: 1, down: false, holdJump: true, pressJump, pressAttack, setSeason },
        COURSE_STEP,
      )
      if (sim.section >= 3 && p.on && p.x >= 5600) {
        s3 = true
        break
      }
    }
    assert.ok(s3, `[${label}] Sec 03 failed: x=${sim.player.x.toFixed(1)}, y=${sim.player.y.toFixed(1)}, sec=${sim.section}, icicle=${sim.icicleResets}, thorn=${sim.thornResets}`)
    assert.equal(sim.leaves[2]!.taken, true, `[${label}] Expected Leaf #3 collected`)

    // --- SECTION 04/06: Autumn Crumbling Ledges -> 4-Bell Alternating Autumn/Winter Chain + Tailwind -> Island 4 ---
    let s4 = false
    for (let t = 0; t < 1050; t++) {
      const p = sim.player
      let setSeason: SeasonId | null = null
      let pressJump = false
      let pressAttack = false
      if (p.x < 6690 && sim.season !== 'autumn') setSeason = 'autumn'
      else if (p.x >= 6690 && p.x < 7015 && sim.season !== 'winter') setSeason = 'winter'
      else if (p.x >= 7015 && p.x < 7350 && sim.season !== 'autumn') setSeason = 'autumn'
      else if (p.x >= 7350 && sim.season !== 'winter') setSeason = 'winter'

      if (p.on && p.on.id === 8 && p.x >= 5900) pressJump = true
      if (p.on && p.on.id === 9 && p.x >= 6135) pressJump = true
      if (p.on && p.on.id === 10 && p.x >= 6365) pressJump = true
      if (findTargetBell(sim, 1, false) && !p.slashCD) pressAttack = true

      stepSeasonSimulation(
        sim,
        { axis: 1, down: false, holdJump: false, pressJump, pressAttack, setSeason },
        COURSE_STEP,
      )
      if (sim.section >= 4 && p.on && p.x >= 7870) {
        s4 = true
        break
      }
    }
    assert.ok(s4, `[${label}] Sec 04 failed: x=${sim.player.x.toFixed(1)}, y=${sim.player.y.toFixed(1)}, sec=${sim.section}`)
    assert.ok(sim.crumbleTouches >= 2, `[${label}] Expected both Crumbling Leaf Ledges traversed`)
    assert.equal(sim.leaves[3]!.taken, true, `[${label}] Expected Leaf #4 collected`)

    // --- SECTION 05/06: Winter Freeze Guard #1 + Shatter-Pogo + Air-Dash -> Summer Melt Icicle + Thermal -> Winter Freeze Guard #2 + Shatter-Pogo -> Island 5 ---
    let s5 = false
    for (let t = 0; t < 950; t++) {
      const p = sim.player
      let setSeason: SeasonId | null = null
      let pressAttack = false
      let pressDash = false
      let down = false
      if (p.x < 8445 && sim.season !== 'winter') setSeason = 'winter'
      else if (p.x >= 8445 && p.x < 8830 && sim.season !== 'summer') setSeason = 'summer'
      else if (p.x >= 8830 && sim.season !== 'winter') setSeason = 'winter'

      const tb = findTargetBell(sim, 1, false)
      const tg = findTargetGuard(sim)
      if (tb && !p.slashCD) pressAttack = true
      else if (tg && sim.season === 'winter' && !p.slashCD) {
        pressAttack = true
        down = !p.on
      } else if (!p.on && p.x >= 8455 && p.x <= 8500 && p.airDash > 0 && sim.season === 'summer' && !sim.bells[9]!.lit) {
        pressDash = true
      }

      stepSeasonSimulation(
        sim,
        { axis: 1, down, holdJump: true, pressDash, pressAttack, setSeason },
        COURSE_STEP,
      )
      if (sim.section >= 5 && p.on && p.x >= 9430) {
        s5 = true
        break
      }
    }
    assert.ok(s5, `[${label}] Sec 05 failed: x=${sim.player.x.toFixed(1)}, y=${sim.player.y.toFixed(1)}, sec=${sim.section}, shattered=${sim.shatteredGuards}`)
    assert.equal(sim.shatteredGuards, 2, `[${label}] Expected Guards #1 and #2 shattered`)
    assert.equal(sim.leaves[4]!.taken, true, `[${label}] Expected Leaf #5 collected`)

    // --- SECTION 06/06: Zero-Ground Four-Season Concert Finale (Spring -> Summer -> Autumn -> Winter -> Guard #3 -> Frozen Pier -> Mini 3D Printer!) ---
    let s6 = false
    for (let t = 0; t < 1200; t++) {
      const p = sim.player
      let setSeason: SeasonId | null = null
      let pressAttack = false
      if (p.x < 9720 && sim.season !== 'spring') setSeason = 'spring'
      else if (p.x >= 9720 && p.x < 10095 && sim.season !== 'summer') setSeason = 'summer'
      else if (p.x >= 10095 && p.x < 10760 && sim.season !== 'autumn') setSeason = 'autumn'
      else if (p.x >= 10760 && sim.season !== 'winter') setSeason = 'winter'

      const tb = findTargetBell(sim, 1, false)
      const tg = findTargetGuard(sim)
      if ((tb || (tg && sim.season === 'winter')) && !p.slashCD) pressAttack = true

      const axis: -1 | 0 | 1 = p.x < COURSE_TERMINAL.x - 10 ? 1 : 0
      stepSeasonSimulation(
        sim,
        { axis, down: false, holdJump: true, pressAttack, setSeason },
        COURSE_STEP,
      )
      if (sim.nearTerminal && p.on) {
        s6 = true
        break
      }
    }
    assert.ok(s6, `[${label}] Sec 06 Finale failed: x=${sim.player.x.toFixed(1)}, y=${sim.player.y.toFixed(1)}, sec=${sim.section}, near=${sim.nearTerminal}`)
    assert.equal(sim.shatteredGuards, 3, `[${label}] Expected all 3 Snapshot Guards shattered`)
    assert.equal(countCollectedLeaves(sim), 6, `[${label}] Expected 6/6 seasonal leaves collected, got ${countCollectedLeaves(sim)}`)
    assert.equal(sim.fallResets, 0, `[${label}] Expected 0 fall resets`)
    assert.equal(sim.waterResets, 0, `[${label}] Expected 0 water resets`)
    assert.equal(sim.guardResets, 0, `[${label}] Expected 0 guard resets`)
    assert.equal(sim.thornResets, 0, `[${label}] Expected 0 thorn resets`)
    assert.equal(sim.icicleResets, 0, `[${label}] Expected 0 icicle resets`)
    assert.ok(sim.bestAerialCombo >= 6, `[${label}] Expected rich aerial combo >= 6, got ${sim.bestAerialCombo}`)
  })
}
