import { gameSource } from './compose.mjs'
// No DOM dependencies. Exercise the same simulation code as the offline build.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const js = gameSource()
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const cut = js.indexOf('// ======================== RENDERER')
assert.ok(cut > 0)
const game = runInNewContext(js.slice(0, cut) +
  'return {createBossArenaSim,stepBossArenaSim,setArenaSeason,BOSS_STEP,damageBoss,jumpToPhase}; })()',
  { window: {} })

test('Offline entry is synchronized with game.js', () => {
  assert.ok(html.includes(js.trim()), 'Run node pack.mjs --sync')
})

function holdRange(s) {
  Object.assign(s.player, { x: 505, y: 660, vx: 0, vy: 0, onGround: true, face: 1 })
  Object.assign(s.boss, { x: 625, y: 660, vx: 0, vy: 0, onGround: true, attackCooldown: 1 })
}

test('Mashing J in melee range cannot bypass recovery or score two hits in a swing', () => {
  for (const period of [1, 2, 4, 6, 10, 20]) {
    const s = game.createBossArenaSim()
    const swings = [], hits = []
    for (let tick = 0; tick < 3 / game.BOSS_STEP; tick++) {
      holdRange(s)
      game.stepBossArenaSim(s, { slashPressed: tick % period === 0 })
      for (const e of s.events) {
        if (e.type === 'slash') swings.push(tick)
        if (e.type === 'boss_hit') hits.push(tick)
      }
    }
    assert.deepEqual(hits, swings)
    assert.ok(hits.length >= 6)
    for (let i = 1; i < hits.length; i++) {
      assert.ok((hits[i] - hits[i-1]) * game.BOSS_STEP >= .45)
    }
  }
})

test('A bell launch cannot reset the attack or turn a cancelled swing into damage', () => {
  for (const mode of ['active', 'recovery', 'dash']) {
    const s = game.createBossArenaSim()
    const events = []
    const bellTick = mode === 'active' ? 12 : mode === 'recovery' ? 33 : 5
    for (let tick = 0; tick < 50; tick++) {
      holdRange(s)
      if (mode === 'dash' && tick < 5) s.boss.x = 950
      s.bells[0].y = tick === bellTick ? 614 : 312
      game.stepBossArenaSim(s, {
        slashPressed: tick === 0 || (tick === bellTick && mode !== 'active'),
        dashPressed: mode === 'dash' && tick === 4,
      })
      events.push(...s.events.map(e => e.type))
    }
    assert.equal(events.filter(x => x === 'chime').length, 1)
    assert.equal(events.filter(x => x === 'slash').length, 1)
    assert.equal(s.boss.hp, mode === 'dash' ? 16 : 15)
    assert.ok(s.player.slashCd > 0)
  }
})

const routes = ['center', 'corner', 'patrol', 'jump-dash', 'watch', 'restart']
function play(api, phase, route, duration = 600) {
  const sim = api.createBossArenaSim(), dt = api.BOSS_STEP
  if (route === 'restart') api.jumpToPhase(sim, phase)
  else if (phase === 2) api.damageBoss(sim, 8, 'melee')
  sim.player.invuln = duration + 1  // Prevent death from resetting a measurement.
  const b = sim.boss, p = sim.player
  const attacks = [], moves = {}, gaps = [], intervals = []
  let volleys = 0, lastFinish, travel = 1, lastSpike
  const spin = route === 'jump-dash' || route === 'watch'
  for (let tick = 0; tick < Math.round(duration / dt); tick++) {
    let dir = 0
    if (route === 'center' || route === 'restart') dir = tick < 124 ? 1 : 0
    else if (route === 'corner') dir = -1
    else {
      if (p.x >= 1290) travel = -1
      if (p.x <= 150) travel = 1
      dir = travel
    }
    const oldAI = b.ai, prev = b.attackSeq
    api.stepBossArenaSim(sim, {
      left: dir < 0, right: dir > 0,
      jumpHeld: spin, jumpPressed: spin && tick % 147 === 0,
      dashPressed: spin && tick % 188 === 0,
      watchPressed: route === 'watch' && tick % 2200 === 0,
    }, dt)
    if (b.ai === 'chase' && oldAI !== 'chase') {
      if (oldAI === 'arena_spike_cast') {
        assert.equal(volleys, 2)
        assert.ok(Math.abs(tick * dt - lastSpike - 5.5) <= dt + 1e-6)
      }
      if (oldAI !== 'enrage_roar') lastFinish = tick
    }
    if (prev !== b.attackSeq) {
      moves[b.ai] = (moves[b.ai] || 0) + 1
      if (b.ai === 'arena_spike_cast') {
        lastSpike = tick * dt
        volleys = 0
      }
      if (lastFinish !== undefined) gaps.push((tick - lastFinish) * dt)
      if (attacks.length) intervals.push(tick * dt - attacks.at(-1).time)
      attacks.push({ time: tick * dt, move: b.ai })
    }
    for (const event of sim.events) {
      if (event.type === 'arena_spike_orb') {
        volleys++
        assert.ok(Math.abs(tick * dt - lastSpike - 2 * volleys) <= dt + 1e-6)
      }
    }
  }
  assert.equal(sim.phase, phase)
  assert.equal(b.hp, phase === 1 ? 16 : 8)
  assert.equal(p.hp, 5)
  return {
    rate: attacks.length * 60 / duration,
    minGap: Math.min(...gaps), minInterval: Math.min(...intervals),
    moves, attacks,
  }
}

// Baseline averages from the same six scripted 600-second runs on f696520.
for (const [phase, original] of [[1, 30.2667], [2, 30.1667]]) {
  test('P' + phase + ' pacing and special recovery', () => {
    let sum = 0
    for (const route of routes) {
      const result = play(game, phase, route)
      sum += result.rate
      assert.ok(result.minGap >= 0.55 - 1e-6)
      assert.ok(result.minInterval >= 1.5 - 1e-6)
      if (route === 'corner') assert.equal(result.moves.radial_charge, undefined)
      if (phase === 2 && route === 'center') {
        assert.deepEqual(result.attacks.slice(1, 3).map(x => x.move), ['radial_charge', 'arena_spike_cast'])
      }
    }
    const ratio = sum / routes.length / original
    assert.ok(ratio >= 0.82 && ratio <= 0.90)
  })
}

// Measure feet-to-apex displacement using the real gravity and hit-stop loop.
function measureRise(bellId, offset, down) {
  const s = game.createBossArenaSim(), p = s.player
  if (bellId !== undefined) {
    const bell = s.bells[bellId]
    p.x = bell.x
    p.y = bell.y + offset
    p.onGround = false
    game.stepBossArenaSim(s, { slashPressed: true, down })
    assert.ok(s.events.some(e => e.type === 'chime' && e.bellId === bellId))
  }
  const start = p.y
  for (let tick = 0; tick < 120; tick++) {
    const prev = p.y
    game.stepBossArenaSim(s, { jumpPressed: bellId === undefined && tick === 0, jumpHeld: true })
    if (p.vy >= 0) return start - prev
  }
  assert.fail('Jump did not reach an apex within one second')
}

test('Bell rise is 10–12% shorter across strike heights, with the same ordinary jump', () => {
  assert.ok(Math.abs(measureRise() - 176.942) < 0.01)
  // Pre-tuning distances in pixels for the left, centre and right bells.
  for (const [offset, down, original] of [
    [-100, true, [161.508, 161.508, 161.508]],
    [0, true, [220.145, 170.631, 239.887]],
    [46, false, [241.963, 192.545, 261.673]],
    [210, false, [384.355, 354.700, 424.213]],
  ]) {
    for (const [id, before] of original.entries()) {
      const ratio = measureRise(id, offset, down) / before
      assert.ok(ratio >= 0.88 && ratio <= 0.90, `bell ${id}, offset ${offset}, ratio ${ratio}`)
    }
  }
})

function run(bells) {
  const s = game.createBossArenaSim()
  const p = s.player, b = s.boss
  let dir = 0
  const events = []
  const count = type => events.filter(e => e.type === type).length
  assert.deepEqual([s.phase, p.hp, b.hp], [1, 5, 16])
  for (let tick = 0; tick < 120 * 30 && s.phase !== 3; tick++) {
    // Follow the boss at staff range. Re-evaluate movement every 50 ms.
    const opening = bells && s.phase === 1
    if (tick % 6 === 0) {
      const dx = b.x - p.x
      dir = (Math.abs(dx) > (opening ? 155 : 120) || Math.sign(dx) !== p.face) ? Math.sign(dx) : 0
    }
    const keys = { left: dir < 0, right: dir > 0, slashPressed: tick % (opening ? 29 : 20) === 0 }
    // Jump through the three bells in P1. In P2, leap back to the right bell,
    // stay airborne until the spike field retracts, then close in again.
    if (bells) {
      keys.jumpPressed = tick === 0 || tick === 930 || tick === 2444
      keys.jumpHeld = tick < 70 || (tick >= 930 && tick < 1956) || (tick >= 2444 && tick < 2524)
      if (tick >= 930 && tick < 1976) {
        keys.left = tick < 1050
        keys.right = false
        keys.slashPressed = tick < 1956 && tick % 34 === 0
      }
      if (tick === 1249) {
        assert.equal(s.radialProjectiles.length, 36)
        assert.equal(game.setArenaSeason(s, 'summer'), true)
        assert.equal(s.radialProjectiles.length, 0)
      }
      keys.watchPressed = tick === 500
    }
    game.stepBossArenaSim(s, keys)
    assert.ok(p.hp > 0 && !s.failed)
    if (bells && s.arenaSpikes.state === 'active') assert.ok(!p.onGround)
    for (const e of s.events) {
      events.push(e)
      if (e.type === 'boss_hit') {
        assert.equal(e.source, 'melee')
        assert.equal(e.damage, 1)
        assert.equal(b.hp, 16 - count('boss_hit'))
      }
      if (e.type === 'boss_enrage') assert.equal(count('boss_hit'), 8)
      if (process.env.TRACE) console.log(s.time.toFixed(3), e.type, p.hp, b.hp)
    }
  }
  assert.deepEqual([s.phase, b.hp, count('boss_hit'), count('boss_enrage'), count('boss_dead')], [3, 0, 16, 1, 1])
  if (bells) {
    const firstLanding = events.findIndex(e => e.type === 'land')
    assert.ok(firstLanding > 0)
    const chain = events.slice(0, firstLanding).filter(e => e.type === 'chime')
    assert.deepEqual([...new Set(chain.map(e => e.bellId))], [0, 1, 2])
    for (const type of ['radial_cast', 'watch_start', 'arena_spike_warn', 'arena_spike_erupt', 'arena_spike_end']) {
      assert.equal(count(type), 1, type)
    }
    assert.equal(count('arena_spike_orb'), 2)
    assert.equal(s.totalHitsTaken, 0)
  }
}

test('Ground pursuit wins with normal inputs and no deaths', () => run(false))
test('Bell route survives the spike field, orbs and ice barrage', () => run(true))

for (const phase of [1, 2]) {
  test('P' + phase + ' loss freezes combat until a clean restart from P1', () => {
    const sim = game.createBossArenaSim()
    game.jumpToPhase(sim, phase)
    game.setArenaSeason(sim, 'autumn')
    for (let tick = 0; tick < 60 / game.BOSS_STEP && !sim.failed; tick++) {
      game.stepBossArenaSim(sim, {})
    }
    assert.equal(sim.failed, true)
    assert.equal(sim.player.hp, 0)
    assert.equal(sim.totalHitsTaken, phase === 1 ? 5 : 3)
    assert.equal(sim.events.filter(e => e.type === 'print_failed').length, 1)
    const frozen = JSON.stringify({ ...sim, events: [] })
    for (let tick = 0; tick < 3 / game.BOSS_STEP; tick++) {
      game.stepBossArenaSim(sim, {
        right: true, jumpPressed: true, watchPressed: true, slashPressed: true, dashPressed: true,
      })
    }
    assert.equal(JSON.stringify(sim), frozen)
    game.jumpToPhase(sim, 1)
    assert.deepEqual(sim, game.createBossArenaSim())
  })
}
