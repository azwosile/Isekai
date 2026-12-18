import test from 'node:test'
import assert from 'node:assert/strict'
import {
  GINKGO_GUARDS,
  GINKGO_SLABS,
  GINKGO_STEP,
  activateWatch,
  checkpointForSection,
  countCollectedLeaves,
  countLitSwitches,
  createGinkgoSimulation,
  findTargetBell,
  findTargetGuard,
  stepGinkgoSimulation,
} from './ginkgo-course.ts'

function runFullCourse(
  style: 0 | 1,
  opts: {
    delay?: number
    assist?: boolean
    jumpAtEdge?: boolean
    plunge?: boolean
    guardTactic?: 'watch' | 'slash'
    swayOffset?: number
  },
) {
  const sim = createGinkgoSimulation(style)
  sim.assist = opts.assist === true
  if (opts.swayOffset !== undefined) sim.chimeClock = opts.swayOffset

  let delayFrames = 0
  const jumpedSlabs = new Set<number>()
  for (let frame = 0; frame < 5_400; frame++) {
    const p = sim.player
    const down = opts.plunge === true && !p.on
    let pressJump = false
    if (opts.jumpAtEdge && p.on && p.on.id <= 4 && p.x > p.on.x + p.on.w - 48 && !jumpedSlabs.has(p.on.id)) {
      jumpedSlabs.add(p.on.id)
      pressJump = true
    }

    let pressWatch = false
    let pressAttack = false
    const guard = findTargetGuard(sim, true)
    if (guard && !guard.broken && sim.freeze <= 0) {
      if (opts.guardTactic === 'watch' && sim.watchTime <= 0 && sim.watchCD <= 0) pressWatch = true
      else if (opts.guardTactic === 'slash' && findTargetGuard(sim) && p.slashCD <= 0) pressAttack = true
    }

    if (!sim.assist) {
      if (findTargetBell(sim, 1, down) && sim.freeze <= 0) {
        if (++delayFrames > (opts.delay ?? 0)) {
          pressAttack = true
          delayFrames = 0
        }
      } else {
        delayFrames = 0
      }
    }

    stepGinkgoSimulation(
      sim,
      {
        axis: 1,
        down,
        holdJump: pressJump,
        pressJump,
        pressAttack,
        holdAttack: sim.assist,
        pressWatch,
      },
      GINKGO_STEP,
    )
    if (sim.nearTerminal) break
  }
  return sim
}

test('chime-pogo chaining clears all 5 sections cleanly in both 疾行 and 精控 across timing, ledge-jumps, plunge and sway', () => {
  for (const style of [0, 1] as const) {
    for (const opts of [
      { assist: true, guardTactic: 'watch' as const },
      { delay: 0, guardTactic: 'slash' as const },
      { delay: 12, guardTactic: 'watch' as const },
      { delay: 24, guardTactic: 'watch' as const },
      { delay: 26, guardTactic: 'watch' as const },
      { jumpAtEdge: true, delay: 0, guardTactic: 'watch' as const },
      { jumpAtEdge: true, delay: 18, guardTactic: 'watch' as const },
      { plunge: true, delay: 0, guardTactic: 'watch' as const },
      { plunge: true, delay: 14, guardTactic: 'watch' as const },
      { delay: 6, swayOffset: 1.68, guardTactic: 'watch' as const },
    ]) {
      const sim = runFullCourse(style, opts)
      assert.equal(sim.nearTerminal, true, `style=${style} opts=${JSON.stringify(opts)} stopped at x=${sim.player.x}`)
      assert.equal(countCollectedLeaves(sim), 5, `style=${style} missed a golden leaf`)
      assert.equal(sim.guardResets, 0, `style=${style} hit guard unexpectedly`)
      assert.equal(sim.fallResets, 0, `style=${style} fell unexpectedly`)
      if (opts.guardTactic === 'slash') {
        assert.equal(countLitSwitches(sim), GINKGO_GUARDS.length)
      }
    }
  }
})

test('chime hit resets air-jump and air-dash with hitstop and bell sway feedback', () => {
  const sim = createGinkgoSimulation(0)
  sim.player.on = null
  sim.player.x = 500
  sim.player.y = 590
  sim.player.airJump = 0
  sim.player.airDash = 0
  sim.player.dashCD = 0.3

  stepGinkgoSimulation(sim, { axis: 1, down: false, holdJump: false, pressAttack: true })
  assert.equal(sim.player.hit, true)
  assert.equal(sim.player.airJump, 1)
  assert.equal(sim.player.airDash, 1)
  assert.equal(sim.player.dashCD, 0)
  assert.ok(sim.player.vy < -1_000)
  assert.ok(sim.freeze > 0)
  assert.ok(sim.bells[0]!.ring > 0.9)
  assert.ok(sim.bells[0]!.kick > 0.9)
})

test('lightweight mechanic guard stays out of section 0 and supports melee shield-crack/break plus telegraph counter', () => {
  assert.ok(GINKGO_GUARDS.every((g) => g.slab > 0), 'no guard in opening teaching section')

  const sim = createGinkgoSimulation(0)
  sim.section = 2
  sim.checkpoint = checkpointForSection(2)
  sim.player.on = GINKGO_SLABS[2]!
  sim.player.x = 2_480
  sim.player.y = GINKGO_SLABS[2]!.y
  const guard = sim.guards[0]!
  guard.x = 2_560
  guard.phase = 'patrol'
  guard.timer = 2.0

  // 1st slash cracks shield and restores air charges
  sim.player.airJump = 0
  sim.player.airDash = 0
  stepGinkgoSimulation(sim, { axis: 1, down: false, holdJump: false, pressAttack: true })
  assert.equal(guard.shield, 0)
  assert.equal(guard.broken, false)
  assert.ok(guard.stun > 0.5)
  assert.equal(sim.player.airJump, 1)
  assert.equal(sim.player.airDash, 1)

  // Clear hitstop + slash cooldown, then 2nd slash disperses guard and lights its paper lantern switch
  for (let i = 0; i < 32; i++) {
    stepGinkgoSimulation(sim, { axis: 0, down: false, holdJump: false })
  }
  sim.player.x = guard.x - 68
  sim.player.y = GINKGO_SLABS[2]!.y
  sim.player.on = GINKGO_SLABS[2]!
  stepGinkgoSimulation(sim, { axis: 1, down: false, holdJump: false, pressAttack: true })
  assert.equal(guard.broken, true)
  assert.equal(guard.switchLit, true)
  assert.equal(countLitSwitches(sim), 1)
})

test('pocket watch (K) freezes guards and swaying chimes, disables hazard, and allows 1-hit shatter', () => {
  const sim = createGinkgoSimulation(1)
  sim.section = 2
  sim.checkpoint = checkpointForSection(2)
  sim.player.on = GINKGO_SLABS[2]!
  sim.player.x = 2_460
  sim.player.y = GINKGO_SLABS[2]!.y
  const guard = sim.guards[0]!
  guard.x = 2_520
  guard.shield = 1
  const swayBellBefore = sim.bells[11]!.y

  assert.equal(activateWatch(sim), true)
  sim.player.x = guard.x
  sim.player.invuln = 0
  for (let i = 0; i < 24; i++) {
    stepGinkgoSimulation(sim, { axis: 0, down: false, holdJump: false })
  }
  assert.equal(sim.guardResets, 0, 'time-stopped guard must not reset player on overlap')
  assert.equal(sim.bells[11]!.y, swayBellBefore, 'swaying bell pauses during watch time-stop')

  sim.player.x = guard.x - 60
  stepGinkgoSimulation(sim, { axis: 1, down: false, holdJump: false, pressAttack: true })
  assert.equal(guard.broken, true)
  assert.equal(guard.switchLit, true)
})

test('touching an active guard resets Sylvia to current safe checkpoint without losing leaves or lit switches', () => {
  const sim = createGinkgoSimulation(0)
  sim.leaves[0]!.taken = true
  sim.leaves[1]!.taken = true
  sim.guards[0]!.broken = true
  sim.guards[0]!.switchLit = true
  sim.section = 4
  sim.checkpoint = checkpointForSection(4)
  sim.player.on = GINKGO_SLABS[4]!
  sim.player.x = sim.guards[1]!.x
  sim.player.y = GINKGO_SLABS[4]!.y
  sim.player.invuln = 0

  stepGinkgoSimulation(sim, { axis: 0, down: false, holdJump: false })
  assert.equal(sim.guardResets, 1)
  assert.equal(sim.player.x, sim.checkpoint.x)
  assert.equal(countCollectedLeaves(sim), 2)
  assert.equal(countLitSwitches(sim), 1)
  assert.equal(sim.guards[0]!.broken, true)
  assert.ok(sim.checkpoint.x < sim.guards[1]!.minX - 100, 'checkpoint stays clear of guard patrol zone')
})
