/**
 * Deterministic 2D 《金叶回廊》 (Ginkgo Atrium) chime-pogo & lightweight mechanic guard simulation.
 * Mirrors the standalone playable demo physics so core platforming and guard rules are unit-tested.
 */

export const GINKGO_STEP = 1 / 120
export const GINKGO_WORLD_END = 7_910
export const GINKGO_WORLD_HEIGHT = 900
export const GINKGO_TERMINAL = { x: 7_580, y: 536 } as const
export const WATCH_DURATION = 2.8
export const WATCH_COOLDOWN = 4.2
export const SWING_DURATION = 0.188

export interface MovementProfile {
  readonly name: '疾行' | '精控'
  readonly speed: number
  readonly accel: number
  readonly brake: number
  readonly reverse: number
  readonly air: number
  readonly airStop: number
  readonly up: number
  readonly gravity: number
  readonly fall: number
  readonly cut: number
  readonly dash: number
  readonly ticks: number
  readonly cd: number
}

export interface GinkgoSlab {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly type: number
}

export interface BellTypeSpec {
  readonly name: string
  readonly verb: string
  readonly height: number
  readonly speed: number
}

export interface ChimeBell {
  readonly id: number
  readonly x: number
  readonly base: number
  readonly kind: 0 | 1 | 2
  readonly sway: number
  y: number
  ring: number
  lock: number
  lit: boolean
  hitDir: number
  kick: number
}

export interface GuardDef {
  readonly id: string
  readonly slab: number
  readonly homeX: number
  readonly minX: number
  readonly maxX: number
  readonly switchX: number
}

export type GuardPhase = 'patrol' | 'telegraph' | 'pulse'

export interface MechanicGuard extends GuardDef {
  readonly index: number
  readonly y: number
  x: number
  dir: number
  shield: number
  broken: boolean
  stun: number
  flash: number
  phase: GuardPhase
  timer: number
  pulse: number
  switchLit: boolean
}

export interface GoldenLeaf {
  readonly x: number
  readonly y: number
  taken: boolean
}

export interface GinkgoPlayer {
  x: number
  y: number
  vx: number
  vy: number
  face: number
  on: GinkgoSlab | null
  grace: number
  airJump: number
  airDash: number
  dash: number
  dashCD: number
  dashDir: number
  strike: number
  slashCD: number
  hit: boolean
  drop: GinkgoSlab | null
  bounce: number
  boost: number
  used: number
  chain: number
  invuln: number
  refresh: number
}

export interface GinkgoInput {
  readonly axis: -1 | 0 | 1
  readonly down: boolean
  readonly holdJump: boolean
  readonly pressJump?: boolean
  readonly pressDash?: boolean
  readonly pressAttack?: boolean
  readonly holdAttack?: boolean
  readonly pressWatch?: boolean
}

export interface GinkgoSimulation {
  style: 0 | 1
  assist: boolean
  player: GinkgoPlayer
  slabs: readonly GinkgoSlab[]
  bells: ChimeBell[]
  guards: MechanicGuard[]
  leaves: GoldenLeaf[]
  section: number
  checkpoint: { x: number; ground: GinkgoSlab }
  runHits: number
  bestChain: number
  watchTime: number
  watchCD: number
  chimeClock: number
  freeze: number
  guardResets: number
  fallResets: number
  nearTerminal: boolean
  bufferedJump: number
  bufferedDash: number
  bufferedAttack: number
}

export const GINKGO_PROFILES: readonly [MovementProfile, MovementProfile] = [
  {
    name: '疾行',
    speed: 486,
    accel: 8_510,
    brake: 12_500,
    reverse: 16_800,
    air: 6_650,
    airStop: 6_350,
    up: 1_070,
    gravity: 3_280,
    fall: 1.48,
    cut: 402,
    dash: 1_510,
    ticks: 17,
    cd: 0.315,
  },
  {
    name: '精控',
    speed: 416,
    accel: 50_000,
    brake: 65_000,
    reverse: 108_000,
    air: 37_500,
    airStop: 54_000,
    up: 987,
    gravity: 2_790,
    fall: 1.28,
    cut: 390,
    dash: 1_390,
    ticks: 16,
    cd: 0.365,
  },
]

export const GINKGO_SLABS: readonly GinkgoSlab[] = [
  [-292, 696, 805, 0],
  [752, 539, 412, 1],
  [2_240, 505, 430, 0],
  [3_400, 348, 380, 1],
  [5_398, 575, 408, 0],
  [7_060, 536, 1_040, 0],
  [547, 792, 212, 2],
  [1_550, 738, 223, 2],
  [2_985, 711, 206, 2],
  [4_306, 745, 202, 2],
  [6_110, 775, 198, 2],
].map(([x, y, w, type], id) => ({ id, x: x!, y: y!, w: w!, type: type! }))

const LEAF_SLAB_IDS = [1, 2, 3, 4, 5] as const

const BELL_TUPLES: readonly (readonly [number, number, 0 | 1 | 2, number?])[] = [
  [555, 593, 0],
  [1_292, 503, 0],
  [1_660, 442, 0],
  [2_024, 471, 1],
  [2_792, 489, 2],
  [3_194, 301, 0],
  [3_909, 336, 0],
  [4_332, 444, 1],
  [4_830, 427, 0],
  [5_192, 505, 0],
  [5_922, 515, 0],
  [6_380, 438, 0, 27],
  [6_764, 425, 1],
]

export const GINKGO_BELL_TYPES: readonly [BellTypeSpec, BellTypeSpec, BellTypeSpec] = [
  { name: '青铃', verb: '弹起', height: 211, speed: 526 },
  { name: '金铃', verb: '飞越', height: 181, speed: 719 },
  { name: '绯铃', verb: '高跳', height: 328, speed: 490 },
]

export const GINKGO_GUARDS: readonly GuardDef[] = [
  { id: 'guard-gallery', slab: 2, homeX: 2_562, minX: 2_476, maxX: 2_628, switchX: 2_612 },
  { id: 'guard-cloister', slab: 4, homeX: 5_710, minX: 5_626, maxX: 5_768, switchX: 5_752 },
]

const SECTION_END_BELLS = new Map<number, number>([
  [0, 1],
  [3, 2],
  [5, 3],
  [9, 4],
  [12, 5],
])

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value))
}
function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
function approach(value: number, target: number, delta: number): number {
  return value + clamp(target - value, -delta, delta)
}
function groundedAt(x: number, slab: GinkgoSlab): boolean {
  return x > slab.x - 9 && x < slab.x + slab.w + 9
}

/** Exact piecewise ballistic flight time matching ascent (3300), apex hang (2240), and descent (3900). */
export function computeFlightTime(rise: number, startY: number, targetY: number): number {
  const vy0 = Math.sqrt(2 * 3_300 * rise)
  const tFastUp = Math.max(0, (vy0 - 124) / 3_300)
  const hFastUp = Math.max(0, (vy0 * vy0 - 124 * 124) / 6_600)
  const tApex = 124 / 2_240
  const hApex = (124 * 124) / 4_480
  const apexY = startY - hFastUp - hApex
  const drop = Math.max(0, targetY - apexY)
  if (drop <= hApex) return tFastUp + tApex + Math.sqrt((2 * drop) / 2_240)
  const rem = drop - hApex
  const tFastDown = (Math.sqrt(124 * 124 + 2 * 3_900 * rem) - 124) / 3_900
  return tFastUp + 2 * tApex + tFastDown
}

export function checkpointForSection(sectionId: number): { x: number; ground: GinkgoSlab } {
  const slab = GINKGO_SLABS[sectionId] ?? GINKGO_SLABS[0]!
  if (sectionId === 0) return { x: 235, ground: slab }
  if (sectionId === 2 || sectionId === 4) return { x: slab.x + 106, ground: slab }
  if (sectionId === 5) return { x: 7_290, ground: slab }
  return { x: slab.x + slab.w - 132, ground: slab }
}

export function computeChimeImpulse(
  bells: readonly ChimeBell[],
  bell: ChimeBell,
  rise: number,
  playerX: number,
  playerY: number,
  dir: number,
  watchActive: boolean,
): number {
  const type = GINKGO_BELL_TYPES[bell.kind]
  if (dir < 0) {
    const prev = bells[bell.id - 1]
    if (prev && bell.x - prev.x < 560) {
      const tx = prev.x + 48
      const ty = prev.base + 34
      const t = computeFlightTime(rise, playerY, ty)
      return clamp((playerX - tx) / Math.max(0.26, t), type.speed * 0.62, type.speed * 1.32)
    }
    return type.speed
  }
  const islandId = SECTION_END_BELLS.get(bell.id)
  const island = islandId !== undefined ? GINKGO_SLABS[islandId] : undefined
  const next = bells[bell.id + 1]
  const x = island ? island.x + (island.id === 5 ? 146 : 118) : (next ? next.x - 48 : playerX + 300)
  const y = island ? island.y : (next ? (next.sway && watchActive ? next.y : next.base) + 34 : playerY)
  const t = computeFlightTime(rise, playerY, y)
  return clamp((x - playerX) / Math.max(0.26, t), type.speed * 0.62, type.speed * 1.42)
}

function makePlayer(x: number, ground: GinkgoSlab): GinkgoPlayer {
  return {
    x,
    y: ground.y,
    vx: 0,
    vy: 0,
    face: 1,
    on: ground,
    grace: 0.105,
    airJump: 1,
    airDash: 1,
    dash: 0,
    dashCD: 0,
    dashDir: 1,
    strike: 0,
    slashCD: 0,
    hit: false,
    drop: null,
    bounce: 0,
    boost: 0,
    used: -1,
    chain: 0,
    invuln: 0,
    refresh: 0,
  }
}

export function createGinkgoSimulation(style: 0 | 1 = 0): GinkgoSimulation {
  const start = checkpointForSection(0)
  return {
    style,
    assist: false,
    player: makePlayer(start.x, start.ground),
    slabs: GINKGO_SLABS,
    bells: BELL_TUPLES.map(([x, y, kind, sway = 0], id) => ({
      id,
      x,
      base: y,
      kind,
      sway,
      y,
      ring: 0,
      lock: 0,
      lit: false,
      hitDir: 1,
      kick: 0,
    })),
    guards: GINKGO_GUARDS.map((def, index) => ({
      ...def,
      index,
      y: GINKGO_SLABS[def.slab]!.y,
      x: def.homeX,
      dir: -1,
      shield: 1,
      broken: false,
      stun: 0,
      flash: 0,
      phase: 'patrol',
      timer: 1.95 + index * 0.35,
      pulse: 0,
      switchLit: false,
    })),
    leaves: LEAF_SLAB_IDS.map((id) => {
      const slab = GINKGO_SLABS[id]!
      return { x: id === 5 ? 7_250 : slab.x + slab.w * 0.5, y: slab.y - 72, taken: false }
    }),
    section: 0,
    checkpoint: start,
    runHits: 0,
    bestChain: 0,
    watchTime: 0,
    watchCD: 0,
    chimeClock: 0,
    freeze: 0,
    guardResets: 0,
    fallResets: 0,
    nearTerminal: false,
    bufferedJump: 0,
    bufferedDash: 0,
    bufferedAttack: 0,
  }
}

export function findTargetBell(sim: GinkgoSimulation, axis: number, down: boolean, wide = false): ChimeBell | null {
  const p = sim.player
  let nearest: ChimeBell | null = null
  let score = Infinity
  const plunge = down && !p.on
  for (const b of sim.bells) {
    const dx = b.x - p.x
    const dy = b.y - p.y + 46
    if (Math.abs(dx) > 196 || b.lock > 0 || b.id === p.used) continue
    if (plunge) {
      if (dy < -26 || dy > 232 || Math.abs(dx) > 138) continue
      const dist = (dx / 138) ** 2 + ((dy - 44) / 190) ** 2
      if (dist <= 1 && dist < score) {
        nearest = b
        score = dist
      }
      continue
    }
    const past = axis !== 0 && dx * axis < 0
    const rx = wide ? 178 : past ? 124 : 158
    const ry = wide ? (dy > 0 ? 218 : 186) : dy > 0 ? (!p.on ? 206 : 168) : 164
    const dist = (dx / rx) ** 2 + (dy / ry) ** 2
    if (dist <= 1 && dist < score) {
      nearest = b
      score = dist
    }
  }
  return nearest
}

export function findTargetGuard(sim: GinkgoSimulation, wide = false): MechanicGuard | null {
  const p = sim.player
  let nearest: MechanicGuard | null = null
  let score = Infinity
  const rx = wide ? 184 : 156
  const ry = wide ? 156 : 136
  for (const g of sim.guards) {
    if (g.broken) continue
    const dx = g.x - p.x
    const dy = g.y - 56 - (p.y - 44)
    if (Math.abs(dx) > rx || Math.abs(dy) > ry) continue
    const dist = (dx / rx) ** 2 + (dy / ry) ** 2
    if (dist <= 1 && dist < score) {
      nearest = g
      score = dist
    }
  }
  return nearest
}

export function activateWatch(sim: GinkgoSimulation): boolean {
  if (sim.watchTime > 0 || sim.watchCD > 0) return false
  sim.watchTime = WATCH_DURATION
  sim.watchCD = WATCH_COOLDOWN
  sim.freeze = 0.028
  return true
}

export function respawnAtCheckpoint(sim: GinkgoSimulation, reason: 'fall' | 'guard' | 'manual'): void {
  sim.player = makePlayer(sim.checkpoint.x, sim.checkpoint.ground)
  sim.player.invuln = reason === 'guard' ? 0.78 : 0.28
  sim.freeze = 0
  sim.bufferedJump = 0
  sim.bufferedDash = 0
  sim.bufferedAttack = 0
  for (const b of sim.bells) {
    b.lock = 0
    b.ring = 0
    b.kick = 0
  }
  for (const g of sim.guards) {
    if (g.broken) continue
    g.x = g.homeX
    g.dir = -1
    g.stun = 0
    g.flash = 0
    g.phase = 'patrol'
    g.timer = 1.8
    g.pulse = 0
  }
  sim.nearTerminal = false
  if (reason === 'guard') sim.guardResets++
  else if (reason === 'fall') sim.fallResets++
}

export function countCollectedLeaves(sim: GinkgoSimulation): number {
  return sim.leaves.reduce((total, leaf) => total + Number(leaf.taken), 0)
}

export function countLitSwitches(sim: GinkgoSimulation): number {
  return sim.guards.reduce((total, guard) => total + Number(guard.switchLit), 0)
}

export function stepGinkgoSimulation(sim: GinkgoSimulation, input: GinkgoInput, dt = GINKGO_STEP): void {
  if (input.pressJump) sim.bufferedJump = 0.146
  if (input.pressDash) sim.bufferedDash = 0.125
  if (input.pressAttack) sim.bufferedAttack = 0.158
  if (input.pressWatch) activateWatch(sim)

  if (sim.freeze > 0) {
    sim.freeze = Math.max(0, sim.freeze - dt)
    return
  }

  const p = sim.player
  const u = GINKGO_PROFILES[sim.style]
  const dx = input.axis
  sim.watchTime = Math.max(0, sim.watchTime - dt)
  sim.watchCD = Math.max(0, sim.watchCD - dt)
  if (sim.watchTime <= 0) sim.chimeClock += dt

  p.dashCD = Math.max(0, p.dashCD - dt)
  p.slashCD = Math.max(0, p.slashCD - dt)
  p.strike = Math.max(0, p.strike - dt)
  p.bounce = Math.max(0, p.bounce - dt)
  p.invuln = Math.max(0, p.invuln - dt)
  p.refresh = Math.max(0, p.refresh - dt)

  for (const b of sim.bells) {
    b.lock = Math.max(0, b.lock - dt)
    b.ring = Math.max(0, b.ring - dt * 1.65)
    b.kick = Math.max(0, b.kick - dt * 5.5)
    if (b.sway && sim.watchTime <= 0) b.y = b.base + Math.sin(sim.chimeClock * 2.8) * b.sway
  }

  if (p.on) {
    p.grace = 0.112
    p.airJump = 1
    p.airDash = 1
  } else {
    p.grace = Math.max(0, p.grace - dt)
  }
  if (dx && !p.dash) p.face = dx

  if (sim.bufferedJump > 0 && p.on && p.on.type && input.down) {
    p.drop = p.on
    p.on = null
    p.grace = 0
    sim.bufferedJump = 0
    p.vy = 145
    p.y += 2
  }
  if (sim.bufferedJump > 0 && (!p.dash || p.dash < u.ticks - 4) && p.bounce <= 1.095) {
    const imminent =
      p.vy > 210 &&
      sim.slabs.some(
        (s) =>
          s !== p.drop &&
          s.y >= p.y &&
          s.y - p.y < Math.min(67, p.vy * 0.087) &&
          groundedAt(p.x + (p.vx * (s.y - p.y)) / p.vy, s),
      )
    if (p.grace > 0 || (p.airJump && !imminent)) {
      const extra = p.grace <= 0
      const carry = p.dash && sim.style === 0 ? p.dashDir * Math.max(620, Math.abs(p.vx)) : p.vx
      p.vx = clamp(carry, -650, 650)
      p.dash = 0
      p.on = null
      p.grace = 0
      p.bounce = 0
      p.vy = -u.up * (extra ? 0.92 : 1)
      sim.bufferedJump = 0
      if (extra) p.airJump = 0
    }
  }
  if (sim.bufferedDash > 0 && !p.dashCD && p.airDash && p.bounce < 1.13) {
    sim.bufferedDash = 0
    p.dash = u.ticks
    p.dashDir = p.face
    p.dashCD = u.cd
    p.airDash = 0
    p.strike = 0
    p.bounce = 0
  }
  if (!p.slashCD && (sim.bufferedAttack > 0 || (sim.assist && input.holdAttack && findTargetBell(sim, dx, input.down)))) {
    p.strike = SWING_DURATION
    p.slashCD = 0.196
    p.hit = false
    sim.bufferedAttack = 0
  }
  sim.bufferedJump = Math.max(0, sim.bufferedJump - dt)
  sim.bufferedDash = Math.max(0, sim.bufferedDash - dt)
  sim.bufferedAttack = Math.max(0, sim.bufferedAttack - dt)

  if (p.dash) {
    p.vx = u.dash * p.dashDir
    p.vy = 0
    p.dash--
    p.x += p.vx * dt
    if (!p.dash) p.vx = sim.style ? dx * u.speed : p.dashDir * 605
  } else {
    const speed = p.bounce ? mix(u.speed, p.boost, clamp(p.bounce / 0.16, 0, 1)) : u.speed
    const fast = dx !== 0 && dx * p.vx > speed
    const acc = fast
      ? 1_910
      : !dx
        ? p.on
          ? u.brake
          : u.airStop
        : dx * p.vx < 0
          ? p.on
            ? u.reverse
            : u.air * 1.72
          : p.on
            ? u.accel
            : u.air
    p.vx = approach(p.vx, dx * speed, acc * dt)
    p.x += p.vx * dt
  }

  const prevX = p.x
  p.x = clamp(p.x, 24, GINKGO_WORLD_END - 25)
  if (p.x !== prevX) p.vx = 0
  if (p.on && !groundedAt(p.x, p.on)) {
    p.on = null
    if (p.dash) p.airDash = 0
  }

  if (!p.on && !p.dash) {
    if (!input.holdJump && !p.bounce && p.vy < -u.cut) p.vy = Math.min(-u.cut, p.vy + 10_000 * dt)
    const g = p.bounce
      ? Math.abs(p.vy) < 124
        ? 2_240
        : p.vy <= 0
          ? 3_300
          : 3_900
      : u.gravity * (Math.abs(p.vy) < 124 && input.holdJump ? 0.66 : p.vy > 0 ? u.fall : 1)
    const oldY = p.y
    p.vy = Math.min(1_320, p.vy + g * dt)
    p.y += p.vy * dt
    let landing: GinkgoSlab | null = null
    if (p.vy >= 0) {
      for (const s of sim.slabs) {
        if (s === p.drop || !groundedAt(p.x, s) || oldY > s.y + 0.01 || p.y < s.y) continue
        if (!landing || s.y < landing.y) landing = s
      }
    }
    if (landing) {
      p.y = landing.y
      p.vy = 0
      p.on = landing
      p.drop = null
      p.airJump = 1
      p.airDash = 1
      p.bounce = 0
      p.chain = 0
      p.used = -1
      if (landing.id <= 5 && sim.section !== landing.id) {
        sim.section = landing.id
        sim.checkpoint = checkpointForSection(landing.id)
      }
    }
  }
  if (p.drop && p.y > p.drop.y + 45) p.drop = null

  // Bell strike resolution
  let hitSomething = false
  if (!p.hit && p.strike > 0.008) {
    const b = findTargetBell(sim, dx, input.down)
    if (b) {
      const type = GINKGO_BELL_TYPES[b.kind]
      const side = dx || Math.sign(p.vx) || p.face
      const plunge = input.down && !p.on
      const precise = Math.hypot(b.x - p.x, b.y - p.y + 46) < 92
      const height = clamp(p.y - b.y + type.height + (plunge ? 22 : 0), 145, b.kind === 2 ? 465 : 395)
      p.hit = true
      p.used = b.id
      b.ring = 1
      b.lit = true
      b.lock = 0.36
      b.hitDir = side
      b.kick = 1
      p.strike = SWING_DURATION
      p.slashCD = 0.1
      p.face = side
      p.dash = 0
      p.vy = -Math.sqrt(2 * 3_300 * height)
      const impulse = dx ? computeChimeImpulse(sim.bells, b, height, p.x, p.y, dx, sim.watchTime > 0) : type.speed
      p.vx = dx ? dx * impulse : plunge ? 0 : side * Math.min(176, Math.abs(p.vx) * 0.42)
      p.on = null
      p.drop = null
      p.grace = 0
      p.bounce = 1.18
      p.boost = impulse
      p.airDash = 1
      p.airJump = 1
      p.dashCD = 0
      p.refresh = 0.38
      sim.bufferedJump = 0
      sim.bufferedDash = 0
      sim.bufferedAttack = 0
      p.chain++
      sim.runHits++
      sim.bestChain = Math.max(sim.bestChain, p.chain)
      sim.freeze = precise ? 0.041 : 0.026
      hitSomething = true
    }
  }

  // Guard strike resolution
  if (!hitSomething && !p.hit && p.strike > 0.008) {
    const g = findTargetGuard(sim)
    if (g) {
      const side = Math.sign(g.x - p.x) || p.face
      const vulnerable = sim.watchTime > 0 || g.shield === 0 || g.phase === 'telegraph'
      p.hit = true
      p.strike = SWING_DURATION
      p.slashCD = 0.115
      p.face = side
      p.dash = 0
      p.airDash = 1
      p.airJump = 1
      p.dashCD = 0
      p.refresh = 0.42
      p.invuln = Math.max(p.invuln, 0.42)
      p.chain++
      sim.runHits++
      sim.bestChain = Math.max(sim.bestChain, p.chain)
      if (vulnerable) {
        g.broken = true
        g.switchLit = true
        g.flash = 1
        g.pulse = 0
        if (!p.on) {
          p.vy = -840
          p.bounce = 0.65
          p.boost = Math.max(Math.abs(p.vx), 460)
        } else {
          p.vx = -side * 140
        }
        sim.freeze = 0.048
      } else {
        g.shield = 0
        g.stun = 0.9
        g.flash = 1
        g.pulse = 0
        g.phase = 'patrol'
        g.timer = 2.0
        g.x = clamp(g.x + side * 34, g.minX, g.maxX)
        if (!p.on) {
          p.vy = -760
          p.vx = -side * 175
          p.bounce = 0.52
          p.boost = 440
        } else {
          p.vx = -side * 210
        }
        sim.freeze = 0.036
      }
      hitSomething = true
    }
  }

  // Lantern switch direct slash
  if (!hitSomething && !p.hit && p.strike > 0.008) {
    for (const g of sim.guards) {
      if (g.switchLit) continue
      if (Math.abs(g.switchX - p.x) < 108 && Math.abs(g.y - 48 - (p.y - 44)) < 95) {
        g.switchLit = true
        p.hit = true
        break
      }
    }
  }

  // Guard AI & hazard resolution
  for (const g of sim.guards) {
    g.flash = Math.max(0, g.flash - dt * 2.8)
    if (g.broken || sim.watchTime > 0) continue
    if (g.stun > 0) {
      g.stun = Math.max(0, g.stun - dt)
      continue
    }
    g.timer -= dt
    if (g.phase === 'patrol') {
      g.x += g.dir * 66 * dt
      if (g.x <= g.minX) {
        g.x = g.minX
        g.dir = 1
      }
      if (g.x >= g.maxX) {
        g.x = g.maxX
        g.dir = -1
      }
      if (g.timer <= 0) {
        g.phase = 'telegraph'
        g.timer = 0.72
        g.pulse = 0
      }
    } else if (g.phase === 'telegraph') {
      if (g.timer <= 0) {
        g.phase = 'pulse'
        g.timer = 0.46
        g.pulse = 1
      }
    } else {
      g.pulse = clamp(g.timer / 0.46, 0, 1)
      if (g.timer <= 0) {
        g.phase = 'patrol'
        g.timer = 2.25
        g.pulse = 0
      }
    }
  }

  if (sim.watchTime <= 0 && p.invuln <= 0 && p.strike <= 0.008) {
    for (const g of sim.guards) {
      if (g.broken || g.stun > 0) continue
      const bodyHit = Math.abs(p.x - g.x) < 32 && p.y > g.y - 102 && p.y - 82 < g.y
      const pulseHit = g.phase === 'pulse' && Math.hypot(p.x - g.x, p.y - 44 - (g.y - 56)) < 58
      if (bodyHit || pulseHit) {
        respawnAtCheckpoint(sim, 'guard')
        return
      }
    }
  }

  // Collect golden leaves & check mini 3D printer terminal proximity
  for (const leaf of sim.leaves) {
    if (leaf.taken) continue
    if (Math.hypot(p.x - leaf.x, (p.y - 42 - leaf.y) * 0.72) <= 58) leaf.taken = true
  }
  sim.nearTerminal = Math.abs(p.x - GINKGO_TERMINAL.x) < 125 && Math.abs(p.y - GINKGO_TERMINAL.y) < 80

  if (p.y > GINKGO_WORLD_HEIGHT + 40) respawnAtCheckpoint(sim, 'fall')
}
