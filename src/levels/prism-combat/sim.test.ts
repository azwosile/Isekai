import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  COURSE_STEP,
  PLAYER_MAX_HP,
  PRISM_TERMINAL,
  WATCH_DURATION,
  activateChronoWatch,
  createPrismCombatSim,
  isCombatSlabSolid,
  stepPrismCombatSim,
  switchCombatSeason,
  type CombatInput,
} from './sim.ts'

const IDLE: CombatInput = { axis: 0, up: false, down: false, holdJump: false }

function stepFor(sim: ReturnType<typeof createPrismCombatSim>, seconds: number, input: CombatInput = IDLE): void {
  const ticks = Math.round(seconds / COURSE_STEP)
  for (let i = 0; i < ticks; i++) {
    stepPrismCombatSim(sim, input)
  }
}

describe('Prism Cloister × Four-Season combat simulation', () => {
  it('enforces strict no double-jump with 1 rechargeable air-dash and 45ms mid-air season hitstop', () => {
    const sim = createPrismCombatSim()
    stepPrismCombatSim(sim, { ...IDLE, holdJump: true, pressJump: true })
    assert.equal(sim.player.on, null)
    assert.ok(sim.player.vy < -900)

    stepFor(sim, 0.2, { ...IDLE, holdJump: true })
    assert.equal(sim.player.on, null, 'player must still be airborne')
    const vyBeforeSecondJump = sim.player.vy
    stepPrismCombatSim(sim, { ...IDLE, holdJump: true, pressJump: true })
    assert.ok(sim.player.vy >= vyBeforeSecondJump, 'air jump must not trigger a second upward impulse')

    // Mid-air season switch triggers 45ms surgical hitstop & counts toward chain
    assert.equal(switchCombatSeason(sim, 'spring'), true)
    assert.ok(sim.hitstop >= 0.044)
    assert.equal(sim.stats.seasonSwitches, 1)

    stepFor(sim, 0.06, IDLE)
    assert.equal(sim.player.airDash, 1)
    stepPrismCombatSim(sim, { ...IDLE, axis: 1, pressDash: true })
    assert.equal(sim.player.airDash, 0)
    assert.ok(sim.player.dash > 0)
  })

  it('implements Level 1 four-season setpieces: Winter ice-slide, Spring bud ↓+J, Summer melt/lotus, Autumn tailwind/crumble', () => {
    const sim = createPrismCombatSim({ season: 'autumn' })
    const waterSlab = sim.slabs.find((s) => s.kind === 'water')!
    const lotusSlab = sim.slabs.find((s) => s.kind === 'lotus')!
    const thornsSlab = sim.slabs.find((s) => s.kind === 'thorns')!
    const crumbleSlab = sim.slabs.find((s) => s.kind === 'crumbling')!

    assert.equal(isCombatSlabSolid(waterSlab, 'autumn'), false)
    assert.equal(isCombatSlabSolid(waterSlab, 'winter'), true)
    assert.equal(isCombatSlabSolid(lotusSlab, 'summer'), true)
    assert.equal(isCombatSlabSolid(lotusSlab, 'winter'), false)
    assert.equal(isCombatSlabSolid(thornsSlab, 'winter'), true)
    assert.equal(isCombatSlabSolid(thornsSlab, 'spring'), false)
    assert.equal(isCombatSlabSolid(crumbleSlab, 'autumn'), true)
    assert.equal(isCombatSlabSolid(crumbleSlab, 'summer'), false)

    // Winter ice-slide jump boost on frozen stream
    switchCombatSeason(sim, 'winter')
    sim.player.x = waterSlab.x + 120
    sim.player.y = waterSlab.y
    sim.player.on = waterSlab
    sim.player.vx = 400
    stepPrismCombatSim(sim, { ...IDLE, axis: 1, holdJump: true, pressJump: true })
    assert.ok(sim.events.some((e) => e.type === 'jump' && e.iceBoost), 'jumping fast on frozen water must trigger iceBoost')

    // Spring blossom bud ↓+J super bounce (春绽强弹)
    switchCombatSeason(sim, 'spring')
    sim.hitstop = 0
    const bud = sim.buds[0]!
    sim.player.x = bud.x
    sim.player.y = bud.y - 35
    sim.player.on = null
    sim.player.airDash = 0
    stepPrismCombatSim(sim, { ...IDLE, down: true, pressAttack: true })
    assert.ok(sim.player.vy <= -1300, 'down-slashing spring bud must trigger super bounce')
    assert.equal(sim.player.airDash, 1)

    // Summer melts ice barrier so Sylvia passes cleanly
    const bar = sim.barriers[0]!
    switchCombatSeason(sim, 'winter')
    sim.hitstop = 0
    sim.player.x = bar.x - 20
    sim.player.y = bar.y + bar.h - 20
    sim.player.on = sim.slabs[6]!
    stepFor(sim, 0.12, { ...IDLE, axis: 1 })
    assert.ok(sim.player.x <= bar.x - 15, 'ice barrier must block outside Summer')

    switchCombatSeason(sim, 'summer')
    sim.hitstop = 0
    stepFor(sim, 0.16, { ...IDLE, axis: 1 })
    assert.ok(sim.player.x > bar.x + bar.w, 'ice barrier must melt and allow passage in Summer')
  })

  it('interrupts charging spirit with BREAK and parries petal projectiles back into target', () => {
    const sim = createPrismCombatSim({ season: 'autumn' })
    const spirit = sim.spirits[0]!
    spirit.state = 'charge'
    spirit.timer = 0.65
    spirit.x = 1040
    spirit.y = 595

    sim.player.x = 970
    sim.player.y = 650
    sim.player.face = 1
    sim.player.airDash = 0
    sim.player.on = null

    stepPrismCombatSim(sim, { ...IDLE, pressAttack: true })
    assert.equal(spirit.hp, spirit.maxHp - 2, 'BREAK should deal 2 damage')
    assert.equal(spirit.state, 'stagger')
    assert.equal(sim.player.airDash, 1)
    assert.equal(sim.stats.breaks, 1)

    // Clear hitstop/CD and test PARRY
    stepFor(sim, 0.4, IDLE)
    spirit.hp = 3
    spirit.state = 'patrol'
    spirit.timer = 9
    spirit.x = 1120
    spirit.y = 604
    sim.player.x = 900
    sim.player.y = 650
    sim.player.on = sim.slabs[2]!
    sim.projectiles.push({
      id: 99,
      x: 965,
      y: 604,
      vx: -360,
      vy: 0,
      radius: 17,
      spin: 0,
      life: 2.0,
      maxLife: 2.0,
      color: '#ff9fb9',
      parried: false,
      sourceId: spirit.id,
    })
    stepPrismCombatSim(sim, { ...IDLE, pressAttack: true })
    assert.equal(sim.stats.parries, 1)
    stepFor(sim, 0.5, IDLE)
    assert.equal(spirit.hp, 1, 'parried prism bolt must deal 2 damage')
  })

  it('freezes Shielded Prism Spirit in Winter for 1-slash FROST SHATTER, and also breaks via ↓+J or Watch', () => {
    const sim = createPrismCombatSim({ season: 'autumn' })
    const shieldSpirit = sim.spirits.find((s) => s.kind === 'shield' && s.zone === 1)!
    shieldSpirit.x = 2400
    shieldSpirit.y = 455
    shieldSpirit.state = 'patrol'
    shieldSpirit.shielded = true
    shieldSpirit.timer = 9

    // Frontal hit in Autumn clanks
    sim.player.x = 2330
    sim.player.y = 505
    sim.player.on = sim.slabs[6]!
    sim.player.face = 1
    stepPrismCombatSim(sim, { ...IDLE, pressAttack: true })
    assert.equal(shieldSpirit.hp, shieldSpirit.maxHp)
    assert.ok(sim.events.some((e) => e.type === 'spiritClank'))

    // Switch to Winter -> Shielded Spirit freezes solid, frontal slash triggers FROST SHATTER + super bounce!
    stepFor(sim, 0.35, IDLE)
    switchCombatSeason(sim, 'winter')
    sim.hitstop = 0
    shieldSpirit.x = 2400
    shieldSpirit.y = 455
    assert.equal(shieldSpirit.frostFrozen, true)
    sim.player.x = 2330
    sim.player.y = 505
    sim.player.on = sim.slabs[6]!
    sim.player.airDash = 0
    stepPrismCombatSim(sim, { ...IDLE, pressAttack: true })
    assert.equal(shieldSpirit.shielded, false)
    assert.equal(shieldSpirit.hp, shieldSpirit.maxHp - 2)
    assert.ok(sim.player.vy <= -850, 'frost shatter must launch Sylvia upward like Level 1 frozen guard')
    assert.equal(sim.player.airDash, 1)
    assert.ok(sim.events.some((e) => e.type === 'spiritHit' && e.kind === 'frostShatter'))

    // Chrono Watch activates cleanly
    assert.equal(activateChronoWatch(sim), true)
    assert.equal(sim.watchTime, WATCH_DURATION)
  })

  it('progresses courtyard waves, collects seasonal leaves, and unlocks the mini 3D printer terminal', () => {
    const sim = createPrismCombatSim()
    sim.player.x = 3650
    sim.player.y = 585
    sim.player.on = sim.slabs[9]!
    stepPrismCombatSim(sim, IDLE)
    assert.equal(sim.courtyardLocked, true)
    assert.equal(sim.courtyardWave, 1)

    for (const s of sim.spirits) {
      if (s.zone === 2 && s.wave === 1) {
        s.hp = 0
        s.state = 'defeated'
      }
    }
    stepPrismCombatSim(sim, IDLE)
    assert.equal(sim.courtyardWave, 2)

    for (const s of sim.spirits) {
      if (s.zone === 2 && s.wave === 2) {
        s.hp = 0
        s.state = 'defeated'
      }
    }
    stepPrismCombatSim(sim, IDLE)
    assert.equal(sim.courtyardLocked, false)
    assert.equal(sim.terminalUnlocked, true)
    assert.equal(sim.player.hp, PLAYER_MAX_HP)

    // Collect a seasonal leaf in mid-air
    const leaf = sim.leaves[3]!
    sim.player.on = null
    sim.player.x = leaf.x
    sim.player.y = leaf.y + 44
    stepPrismCombatSim(sim, IDLE)
    assert.equal(leaf.taken, true)
    assert.equal(sim.stats.leaves, 1)

    // Interact with terminal
    sim.player.x = PRISM_TERMINAL.x - 20
    sim.player.y = PRISM_TERMINAL.y
    sim.player.on = sim.slabs[14]!
    stepPrismCombatSim(sim, { ...IDLE, pressInteract: true })
    assert.equal(sim.completed, true)
  })
})
