import { gameSource } from './compose.mjs'
// Exercise the actual simulation, including player physics, without a GPU.
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const js = gameSource()
const cut = js.indexOf('// ======================== RENDERER')
assert.ok(cut > 0)
const game = runInNewContext(js.slice(0, cut) +
  'return {createBossArenaSim,stepBossArenaSim,BOSS_STEP,damageBoss,retryPalm}; })()',
  { window: {} })

function enterDesk() {
  const sim = game.createBossArenaSim('autumn')
  game.damageBoss(sim, 16, 'melee')
  return trackDesk(sim)
}

function trackDesk(sim) {
  assert.equal(sim.phase, 3)
  const season = sim.season, hp = sim.player.hp
  const events = [...sim.events]
  const count = type => events.filter(e => e.type === type).length
  function tick(input = {}) {
    game.stepBossArenaSim(sim, input)
    events.push(...sim.events)
  }
  function until(condition, input = {}) {
    for (let i = 0; i < 20 / game.BOSS_STEP; i++) {
      if (condition()) return
      tick(input)
    }
    assert.fail(`Timed out awaiting ${condition} at ${sim.boss.ai}/${sim.palmStage}`)
  }
  until(() => sim.boss.ai === 'pan_to_deskside')
  const entryX = sim.player.x

  function checkEntry() {
    assert.equal(sim.boss.ai, 'pan_to_deskside')
    assert.equal(sim.boss.hp, 0)
    assert.equal(sim.phase, 3)
    assert.equal(sim.failed, false)
    assert.equal(sim.season, season)
    assert.equal(sim.player.hp, hp)
    assert.equal(sim.player.x, entryX)
    assert.equal(sim.player.dashTicks, 0)
    assert.equal(sim.bufferedDash, 0)
    assert.equal(sim.palmStage, 'idle')
    assert.equal(sim.palmDodges, 0)
    assert.equal(sim.handprintVisible, false)
    assert.equal(sim.printDemoLaunched, false)
  }

  function strike(number, dodge, right = sim.player.x < 720) {
    until(() => sim.palmStage === 'aim')
    assert.equal(sim.boss.ai, 'palm_slam_3d')
    assert.equal(sim.palmDodges, number - 1)
    until(() => sim.palmStage === 'lock')
    // Hold the requested direction, by default into the longer lane.
    const keys = dodge ? { left: !right, right } : {}
    const impacts = count('palm_slam_impact')
    tick({ ...keys, dashPressed: dodge })
    if (dodge) assert.ok(sim.events.some(e => e.type === 'dash'))
    until(() => count('palm_slam_impact') > impacts, keys)
    const impact = events.findLast(e => e.type === 'palm_slam_impact')
    assert.equal(impact.dodged, dodge)
    if (dodge) assert.equal(sim.palmDodges, number)
  }
  checkEntry()
  return { sim, tick, until, count, checkEntry, strike }
}

test('Airborne finishers land continuously, preserve HP and season, and leave both dash lanes open', () => {
  // The inner two positions finish above ledges and strike bells in the same swing.
  for (const x of [70, 355, 1085, 1370]) {
    const sim = game.createBossArenaSim(x < 720 ? 'spring' : 'summer')
    const p = sim.player, facing = x < 720 ? 1 : -1
    Object.assign(p, { x, y: 365, hp: 1, face: facing, onGround: false, vy: -380 })
    Object.assign(sim.boss, { x: x + 84 * facing, y: p.y, hp: 1, onGround: false })
    game.stepBossArenaSim(sim, { slashPressed: true })
    assert.equal(sim.phase, 3)
    assert.equal(p.x, x)
    assert.ok(Math.abs(p.y - 365) <= 12)
    for (let i = 0; i < 20 / game.BOSS_STEP && sim.boss.ai !== 'pan_to_deskside'; i++) {
      const { x: px, y: py } = p
      game.stepBossArenaSim(sim, { jumpPressed: true, dashPressed: true })
      // Max walk speed 486 px/s, terminal velocity 1320 px/s.
      assert.ok(Math.abs(p.x - px) <= 486 * game.BOSS_STEP + 1e-6)
      assert.ok(Math.abs(p.y - py) <= 1320 * game.BOSS_STEP + 1e-6)
    }
    assert.equal(sim.boss.ai, 'pan_to_deskside')
    assert.equal(p.onGround, true)
    assert.equal(p.y, 660)
    assert.equal(p.hp, 1)
    assert.equal(sim.season, x < 720 ? 'spring' : 'summer')
    const { strike, until, checkEntry } = trackDesk(sim)
    strike(1, false)
    until(() => sim.failed)
    game.retryPalm(sim)
    checkEntry()
    strike(1, true, x > 720) // Back toward the nearest wall.
    strike(2, true, x < 720)
  }
})

for (const miss of [1, 2, 3]) {
  test(`Hit by palm ${miss} freezes play and retries before palm 1, keeping the 2D victory`, () => {
    const { sim, tick, until, count, checkEntry, strike } = enterDesk()
    for (let n = 1; n <= miss; n++) strike(n, n !== miss)
    until(() => sim.failed)
    assert.equal(count('print_failed'), 1)
    assert.equal(count('launch_print_demo'), 0)
    const frozen = JSON.stringify({ ...sim, events: [] })
    for (let i = 0; i < 4 / game.BOSS_STEP; i++) {
      tick({ right: true, dashPressed: true, jumpPressed: true, interactPressed: true })
    }
    assert.equal(JSON.stringify(sim), frozen)
    game.retryPalm(sim)
    checkEntry()
    strike(1, false)
    until(() => sim.failed)
    assert.equal(count('print_failed'), 2)
    assert.equal(count('boss_dead'), 1)
  })
}

for (const retry of [false, true]) {
  const route = retry ? 'after retry' : 'on first try'
  test(`Three dodges ${route} give one handprint and launch printing once`, () => {
    const { sim, tick, until, count, strike } = enterDesk()
    if (retry) {
      strike(1, false)
      until(() => sim.failed)
      game.retryPalm(sim)
    }
    for (let n = 1; n <= 3; n++) {
      strike(n, true)
      assert.equal(count('handprint_appear'), 0)
    }
    until(() => sim.boss.ai === 'handprint_glow')
    assert.equal(sim.handprintVisible, true)
    assert.equal(count('handprint_appear'), 1)
    assert.equal(count('launch_print_demo'), 0)
    until(() => sim.phase === 'victory')
    for (let i = 0; i < 3 / game.BOSS_STEP; i++) tick({ interactPressed: true })
    assert.equal(sim.printDemoLaunched, true)
    assert.equal(count('launch_print_demo'), 1)
    assert.equal(count('boss_dead'), 1)
    assert.equal(count('palm_slam_impact'), retry ? 4 : 3)
  })
}
