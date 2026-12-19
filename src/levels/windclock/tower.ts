import {
  COURSE_STEP, createSeasonSimulation, respawnAtCheckpoint, stepSeasonSimulation, switchSeason,
  type SeasonBell, type SeasonInput, type SeasonSlab, type SeasonId,
} from '../../world2d/season-course.ts'
import { TURNAROUND_SPIN_POSES, type PrismPoseId } from '../prism-combat/atlas.ts'
import { GlassBell } from './rewind.ts'
import type { Slot, WindProgress } from './progress.ts'

export const TERMINAL = { x: 5170, y: -502 }
export const SKETCH_WALL = { x: 1568, y: 210, w: 46, h: 180 } as const
export const RETURN_PADS = [
  { x: 96, y: 710, slabId: 0, label: '回相片桌' },
  { x: 1308, y: 390, slabId: 1, label: '回相片桌' },
  { x: 1988, y: 64, slabId: 2, label: '回相片桌' },
] as const
export const NODES = [
  { x: 1430, y: 390, level: 1, label: '铁尺' },
  { x: 4260, y: -502, level: 2, label: '长尾夹' },
] as const

// Screen-space Y increases downwards. One continuous vertical climb from entry
// pad to print terminal, with all four seasons, 2D Sketch Wall, and Prism Petal Spirits.
const TERRACES = [
  [0, 710, 434, 0],
  [1240, 390, 544, 1],
  [1915, 64, 395, 2],
  [2960, -225, 375, 2],
  [3990, -502, 555, 1],
  [4545, -502, 310, 1],
  [4855, -502, 565, 0],
] as const
const ENTRY_X = 235

export const IRON_ARC_REACH = 375
export const IRON_TARGETS: Record<Slot, readonly [number, number]> = {
  none: [839, 1194],
  slot_a: [482, 710],
  slot_b: [572, 938],
  slot_c: [824, 1106],
}

export type TowerSpiritKind = 'weaver' | 'shield'
export type TowerSpiritState = 'patrol' | 'charge' | 'stagger' | 'defeated'

export interface TowerSpirit {
  readonly id: string
  readonly kind: TowerSpiritKind
  readonly name: string
  readonly slabId: number
  readonly homeX: number
  readonly homeY: number
  readonly minX: number
  readonly maxX: number
  readonly maxHp: number
  readonly scale: number
  readonly radius: number
  x: number
  y: number
  vx: number
  face: -1 | 1
  hp: number
  shielded: boolean
  frostFrozen: boolean
  state: TowerSpiritState
  timer: number
  cooldown: number
  flash: number
  bobPhase: number
  spinPhase: number
  chargeProgress: number
  defeatTimer: number
  pose: PrismPoseId
}

export interface TowerPetal {
  readonly id: number
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  spin: number
  life: number
  color: string
  parried: boolean
  sourceId: string
}

export interface CombatPopup {
  x: number
  y: number
  text: string
  color: string
  life: number
  maxLife: number
}

function makeSpirits(): TowerSpirit[] {
  return [
    {
      id: 'prism-weaver',
      kind: 'weaver',
      name: '折光纺瓣',
      slabId: 3,
      homeX: 3155,
      homeY: -322,
      minX: 3035,
      maxX: 3275,
      maxHp: 2,
      scale: 0.255,
      radius: 38,
      x: 3155,
      y: -322,
      vx: -62,
      face: -1,
      hp: 2,
      shielded: false,
      frostFrozen: false,
      state: 'patrol',
      timer: 0,
      cooldown: 1.25,
      flash: 0,
      bobPhase: 0.4,
      spinPhase: 0,
      chargeProgress: 0,
      defeatTimer: 0,
      pose: 'hover',
    },
    {
      id: 'prism-shield',
      kind: 'shield',
      name: '折光护盾灵',
      slabId: 6,
      homeX: 4990,
      homeY: -582,
      minX: 4920,
      maxX: 5065,
      maxHp: 2,
      scale: 0.29,
      radius: 44,
      x: 4990,
      y: -582,
      vx: -48,
      face: -1,
      hp: 2,
      shielded: true,
      frostFrozen: false,
      state: 'patrol',
      timer: 0,
      cooldown: 1.65,
      flash: 0,
      bobPhase: 1.9,
      spinPhase: 0,
      chargeProgress: 0,
      defeatTimer: 0,
      pose: 'front',
    },
  ]
}

function bell(id: number, x: number, y: number, targetX: number, targetY: number) {
  return {
    id, x, y, baseY: y, retractedY: y, kind: 'autumn' as const, season: 'summer' as SeasonId,
    sway: 0, height: 288, speed: 496, targetX, targetY,
    ring: 0, lock: 0, lit: false, hitDir: 1, kick: 0,
  } satisfies SeasonBell
}

function makeTower() {
  const sim = createSeasonSimulation({ acUnlocked: true, initialSeason: 'summer' })
  sim.assist = true // Hold J to strike whenever a chime enters reach.
  sim.slabs = TERRACES.map(([x, y, w, visualType], id): SeasonSlab => ({
    id, x, y, w, visualType, kind: id === 5 ? 'thorns' : 'stone', stateTimer: 0, brokenTimer: 0, sinkOffset: 0,
  }))
  sim.leaves = []
  // Summer (2): Ice barrier guarding the jump from terrace 2 to glass bell 12.
  sim.barriers = [{
    id: 0, x: 2224, y: -116, w: 28, h: 180, meltVisual: 0,
  }]
  sim.buds = []
  sim.icicles = []
  // Autumn (3): Golden gale tailwind tunnel across the upper chasm (terrace 3 -> 4).
  sim.tailwinds = [{
    id: 0, x: 3320, y: -560, w: 690, h: 350, boostVx: 720,
  }]
  // Replaced legacy abstract SnapshotGuard with real Prism Petal Spirits managed in BellTower.
  sim.guards = []
  sim.checkpoint = { x: ENTRY_X, ground: sim.slabs[0]! }
  respawnAtCheckpoint(sim, 'manual')
  sim.events.length = 0
  return sim
}

export class BellTower {
  readonly progress: WindProgress
  sim = makeTower()
  readonly bells = [
    bell(10, IRON_TARGETS.none[0], 564, 950, 408),
    bell(11, IRON_TARGETS.none[1], 412, 1440, 390),
    bell(12, 2350, -54, 2670, -202),
    bell(13, 2660, -175, 3140, -225),
    bell(14, 3378, -338, 3745, -460),
    bell(15, 3760, -460, 4210, -502),
  ]
  readonly glass = [new GlassBell(12), new GlassBell(14)]
  readonly spirits: TowerSpirit[] = makeSpirits()
  readonly petals: TowerPetal[] = []
  readonly popups: CombatPopup[] = []
  readonly hits = new Set<number>()
  private budReady = false
  private nextPetalId = 1
  private playerHurtCooldown = 0
  private slashHandledSwing = false
  private prevSwing = 0
  sketchThudTimer = 0
  sketchThuds = 0
  rewinds = 0
  shatteredCount = 0
  spiritShatters = 0
  parries = 0
  breaks = 0
  shieldClanks = 0

  constructor(progress: WindProgress) {
    this.progress = progress
    this.refreshBells()
  }

  get atFirst() { return this.sim.player.on?.id === 1 }
  get atSecond() { return this.sim.player.on?.id === 4 }
  get guardSpirit() { return this.spirits[1]! }
  get guardDown() { return this.guardSpirit.state === 'defeated' }
  get sketchBlocking() { return !this.progress.sketchErased }
  get ironLit() { return this.hits.has(10) && this.hits.has(11) }
  get nearGate() {
    const p = this.sim.player
    return this.progress.level === 2 && this.guardDown && p.on?.id === 6 && Math.abs(p.x - TERMINAL.x) < 204
  }
  get returnPad() {
    const p = this.sim.player
    if (!p.on) return null
    for (const pad of RETURN_PADS) {
      if (p.on.id === pad.slabId && Math.abs(p.x - pad.x) < 105) return pad
    }
    return null
  }
  get nearReturn() { return this.returnPad !== null }
  get node() {
    const p = this.sim.player
    if (this.atFirst && this.progress.level === 0 && Math.abs(p.x - NODES[0].x) < 355) return NODES[0]
    if (this.atSecond && this.progress.level === 1 && Math.abs(p.x - NODES[1].x) < 310) return NODES[1]
    return null
  }
  get iceBlocking() {
    return this.sim.season !== 'summer' && this.sim.barriers.length > 0
  }

  setSeason(next: SeasonId) {
    if (!switchSeason(this.sim, next)) return false
    this.syncSpiritsSeason()
    this.refreshBells()
    return true
  }

  private syncSpiritsSeason() {
    const winter = this.sim.season === 'winter'
    for (const s of this.spirits) {
      if (s.state === 'defeated') continue
      if (s.kind === 'shield') {
        s.frostFrozen = winter && s.shielded
      }
    }
  }

  sync(dt: number, snap = false) {
    const wind = this.progress.wind
    const next = wind === 'off' ? 'autumn' : wind
    if (this.sim.season !== next) {
      this.sim.season = next
      this.refreshBells()
    }
    this.syncSpiritsSeason()
    const target = IRON_TARGETS[this.progress.slot]
    const k = snap ? 1 : 1 - Math.exp(-dt * 7.6)
    for (let i = 0; i < 2; i++) {
      const b = this.bells[i]!
      b.x += (target[i]! - b.x) * k
    }
    if (this.progress.level && !this.budReady) {
      this.budReady = true
      this.sim.buds.push({
        id: 0, x: 1680, y: 390, bounceVy: 1750, slashBounceVy: 1800,
        updraftLeft: 1590, updraftRight: 1784, updraftTopY: -30, cooldown: 0, pulse: 0,
      })
    }
  }

  private refreshBells() {
    this.sim.bells.length = 0
    for (const b of this.bells) {
      b.season = this.sim.season // metal and glass bells remain season-independent
      if (!this.glass.some(g => g.id === b.id && g.broken)) this.sim.bells.push(b)
    }
  }

  nearestGlass() {
    const p = this.sim.player
    for (const g of this.glass) {
      const b = this.bells[g.id - 10]!
      if (g.broken && !g.restoring && Math.hypot(p.x - b.x, (p.y - 46 - b.y) * 0.8) < 420) return g
    }
    return null
  }

  rewind() {
    const g = this.nearestGlass()
    if (!this.progress.watch || !g || !g.start()) return false
    this.rewinds++
    return true
  }

  interact(): 'first' | 'second' | 'terminal' | 'return' | 'unlit' | null {
    if (this.nearGate) return 'terminal'
    if (this.nearReturn) return 'return'
    const n = this.node
    if (!n) return null
    const lit = n.level === 1 ? this.ironLit : this.glass.every(g => g.struck)
    if (!lit) return 'unlit'
    if (!this.progress.activate(n.level)) return null
    this.sync(0)
    this.sim.checkpoint = { x: n.x, ground: this.sim.player.on! }
    return n.level === 1 ? 'first' : 'second'
  }

  retry() {
    if (this.node && !this.ironLit) this.sim.checkpoint = { x: ENTRY_X, ground: this.sim.slabs[0]! }
    respawnAtCheckpoint(this.sim, 'manual')
  }

  clearTransient() {
    this.sim.bufferedAttack = this.sim.bufferedDash = this.sim.bufferedJump = 0
    this.sim.events.length = 0
    this.petals.length = 0
    this.slashHandledSwing = false
    for (const g of this.glass) g.clearTransient()
  }

  private pushPopup(x: number, y: number, text: string, color: string) {
    this.popups.push({ x, y, text, color, life: 0.95, maxLife: 0.95 })
  }

  private defeatSpirit(s: TowerSpirit, label: string, color: string) {
    s.hp = 0
    s.shielded = false
    s.frostFrozen = false
    s.state = 'defeated'
    s.defeatTimer = 0.92
    s.pose = 'shatter'
    s.flash = 0.25
    this.spiritShatters++
    this.pushPopup(s.x, s.y - 54, label, color)
  }

  private stepCombat(input: SeasonInput) {
    const dt = COURSE_STEP
    const p = this.sim.player
    const px = p.x
    const py = p.y - 44

    this.playerHurtCooldown = Math.max(0, this.playerHurtCooldown - dt)
    this.sketchThudTimer = Math.max(0, this.sketchThudTimer - dt)

    // Popups decay
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i]!
      pop.life -= dt
      pop.y -= 28 * dt
      if (pop.life <= 0) this.popups.splice(i, 1)
    }

    // Track single slash window per swing using p.strike (SWING_DURATION countdown)
    const swingActive = p.strike > 0.02 || input.pressAttack
    if (!swingActive || p.strike > this.prevSwing + 0.01) this.slashHandledSwing = false
    this.prevSwing = p.strike
    let canHitThisSlash = swingActive && !this.slashHandledSwing

    // 1) Sketch Wall collision & slash thud on Terrace 1 (x = 1568..1614, y = 210..390)
    if (this.sketchBlocking) {
      if (p.on?.id === 1 && Math.abs(p.x - SKETCH_WALL.x) < 190) {
        this.progress.markSawSketchWall()
      }
      const inY = p.y > SKETCH_WALL.y + 4 && p.y - 68 < SKETCH_WALL.y + SKETCH_WALL.h
      if (inY) {
        const leftBound = SKETCH_WALL.x - 20
        const rightBound = SKETCH_WALL.x + SKETCH_WALL.w + 20
        if (p.x > leftBound && p.x < SKETCH_WALL.x + SKETCH_WALL.w * 0.5) {
          p.x = leftBound
          if (p.vx > 0) p.vx = 0
          this.progress.markSawSketchWall()
        } else if (p.x >= SKETCH_WALL.x + SKETCH_WALL.w * 0.5 && p.x < rightBound) {
          p.x = rightBound
          if (p.vx < 0) p.vx = 0
          this.progress.markSawSketchWall()
        }
        if (canHitThisSlash && Math.abs(p.x - SKETCH_WALL.x) < 96) {
          this.slashHandledSwing = true
          canHitThisSlash = false
          this.sketchThudTimer = 0.28
          this.sketchThuds++
          this.progress.markSawSketchWall()
          this.pushPopup(SKETCH_WALL.x + 20, SKETCH_WALL.y + 42, '斩不动铅笔稿 · 回桌擦除', '#ffe49e')
        }
      }
    }

    // 2) Prioritize J Parry against incoming Crystal Petals before melee spirit checks
    if (canHitThisSlash) {
      const hitX = px + p.face * 42
      for (const pt of this.petals) {
        if (pt.parried) continue
        if (Math.hypot(hitX - pt.x, py - pt.y) <= 108) {
          this.slashHandledSwing = true
          canHitThisSlash = false
          pt.parried = true
          pt.life = 1.6
          pt.color = '#ffe88a'
          this.parries++
          const src = this.spirits.find(sp => sp.id === pt.sourceId && sp.state !== 'defeated')
          if (src) {
            const dx = src.x - pt.x
            const dy = src.y - pt.y
            const d = Math.max(1, Math.hypot(dx, dy))
            pt.vx = (dx / d) * 780
            pt.vy = (dy / d) * 780
          } else {
            pt.vx = -pt.vx * 1.9
            pt.vy = -pt.vy * 1.9
          }
          this.pushPopup(pt.x, pt.y - 26, 'PARRY! 花瓣弹反', '#ffe88a')
          break
        }
      }
    }

    // 3) Update Prism Petal Spirits (折光花灵)
    for (const s of this.spirits) {
      s.flash = Math.max(0, s.flash - dt)
      if (s.state === 'defeated') {
        s.defeatTimer = Math.max(0, s.defeatTimer - dt)
        continue
      }

      s.bobPhase += dt * (s.frostFrozen ? 0.5 : 2.6)
      s.spinPhase += dt * (s.frostFrozen ? 0.2 : 1.4)
      s.y = s.homeY + Math.sin(s.bobPhase) * 11

      // Keep Shield Spirit gating the final Print Terminal on Terrace 6 while active
      if (s.kind === 'shield' && p.on?.id === 6 && p.x > s.x - 52) {
        p.x = s.x - 52
        if (p.vx > 0) p.vx = 0
      }

      if (s.frostFrozen) {
        s.pose = 'front'
        s.chargeProgress = 0
        s.state = 'patrol'
      } else if (s.state === 'stagger') {
        s.timer -= dt
        s.pose = 'shatter'
        if (s.timer <= 0) {
          s.state = 'patrol'
          s.cooldown = 1.15
        }
      } else if (s.state === 'charge') {
        s.timer += dt
        s.chargeProgress = Math.min(1, s.timer / 0.88)
        s.pose = 'charge'
        s.face = px < s.x ? -1 : 1
        if (s.timer >= 0.88) {
          // Launch luminous Crystal Petal toward player
          const dx = px - s.x
          const dy = py - s.y
          const dist = Math.max(1, Math.hypot(dx, dy))
          const speed = s.kind === 'shield' ? 360 : 325
          this.petals.push({
            id: this.nextPetalId++,
            x: s.x + (dx / dist) * 28,
            y: s.y + (dy / dist) * 28,
            vx: (dx / dist) * speed,
            vy: (dy / dist) * speed,
            radius: 14,
            spin: 0,
            life: 2.6,
            color: s.kind === 'shield' ? '#9cf5ff' : '#ffb8d9',
            parried: false,
            sourceId: s.id,
          })
          s.state = 'patrol'
          s.chargeProgress = 0
          s.cooldown = s.kind === 'shield' ? 2.15 : 1.85
        }
      } else {
        // Patrol with smooth turnaround spin poses from prism-combat atlas
        s.x += s.vx * dt
        if (s.x < s.minX) { s.x = s.minX; s.vx = Math.abs(s.vx) }
        if (s.x > s.maxX) { s.x = s.maxX; s.vx = -Math.abs(s.vx) }
        s.face = px < s.x ? -1 : 1
        const spinIdx = Math.floor(s.spinPhase) % TURNAROUND_SPIN_POSES.length
        s.pose = s.kind === 'weaver' ? (Math.sin(s.bobPhase * 0.5) > 0.2 ? 'hover' : TURNAROUND_SPIN_POSES[spinIdx]!) : 'front'

        const distToPlayer = Math.hypot(px - s.x, py - s.y)
        const playerSameZone = s.kind === 'weaver' ? (p.x > 2780 && p.x < 3450 && p.y < -60) : (p.x > 4660 && p.y < -360)
        if (playerSameZone && distToPlayer < 450) {
          s.cooldown -= dt
          if (s.cooldown <= 0) {
            s.state = 'charge'
            s.timer = 0
            s.chargeProgress = 0
          }
        }
      }

      // Player slash check against Prism Petal Spirit
      if (canHitThisSlash) {
        const hitX = px + p.face * 46
        const dist = Math.hypot(hitX - s.x, py - s.y)
        if (dist <= s.radius + 78) {
          this.slashHandledSwing = true
          canHitThisSlash = false
          if (s.frostFrozen) {
            this.defeatSpirit(s, 'FROST SHATTER! 冻盾斩碎', '#9cf8ff')
          } else if (s.state === 'charge') {
            this.breaks++
            this.defeatSpirit(s, 'BREAK! 蓄力破招', '#ffe68c')
          } else if (s.shielded) {
            s.flash = 0.16
            this.shieldClanks++
            this.pushPopup(s.x, s.y - 52, '护盾弹开 · 4 冬风冻盾或弹反', '#b7ecff')
          } else {
            s.hp -= 1
            s.flash = 0.22
            if (s.hp <= 0) {
              this.defeatSpirit(s, 'SHATTER! 花灵击散', '#ffcfdf')
            } else {
              s.state = 'stagger'
              s.timer = 0.42
              this.pushPopup(s.x, s.y - 46, 'HIT! 1/2', '#fff0b8')
            }
          }
        }
      }
    }

    // 4) Update Crystal Petal projectile movement & impacts
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const pt = this.petals[i]!
      pt.life -= dt
      pt.spin += dt * 9
      pt.x += pt.vx * dt
      pt.y += pt.vy * dt
      if (pt.life <= 0) {
        this.petals.splice(i, 1)
        continue
      }

      if (!pt.parried) {
        // Gentle knockback if unparried petal hits player (non-lethal, responsive)
        if (this.playerHurtCooldown <= 0 && Math.hypot(px - pt.x, py - pt.y) <= 28) {
          this.playerHurtCooldown = 0.85
          p.vx = Math.sign(pt.vx || -1) * 230
          p.vy = Math.min(p.vy, -170)
          p.on = null
          this.petals.splice(i, 1)
          this.pushPopup(px, py - 34, '被花瓣击退 · J 可弹反', '#ffb4a2')
          continue
        }
      } else {
        // Reflected parried petal hits its spirit for instant shatter!
        for (const s of this.spirits) {
          if (s.state === 'defeated') continue
          if (Math.hypot(pt.x - s.x, pt.y - s.y) <= s.radius + 26) {
            this.defeatSpirit(s, 'PARRY SHATTER! 弹反破灵', '#ffe68c')
            this.petals.splice(i, 1)
            break
          }
        }
      }
    }
  }

  step(input: SeasonInput) {
    const sim = this.sim
    this.sync(COURSE_STEP)
    for (const g of this.glass) {
      if (!g.restoring && !g.shattering) continue
      const wasBroken = g.broken
      g.update(COURSE_STEP)
      if (wasBroken !== g.broken) this.refreshBells()
    }
    const eventsBefore = sim.events.length
    const previous = sim.player.on
    stepSeasonSimulation(sim, input, COURSE_STEP)
    this.stepCombat(input)
    const p = sim.player

    // Trigger live on-screen glass bell shatter as the player arrives on terrace 2 / 3
    if (p.on?.id === 2 && p.x > 2010 && this.glass[0]!.triggerShatter()) {
      this.shatteredCount++
      this.progress.markSawBrokenGlass()
      this.refreshBells()
    }
    if (p.on?.id === 3 && p.x > 3020 && this.glass[1]!.triggerShatter()) {
      this.shatteredCount++
      this.progress.markSawBrokenGlass()
      this.refreshBells()
    }

    if (!this.progress.aligned && !p.on && p.x > 460 && p.y > 460) {
      this.progress.triedUnalignedIron = true
    }

    for (let i = eventsBefore; i < sim.events.length; i++) {
      const e = sim.events[i]!
      if (e.type !== 'bellHit') continue
      this.hits.add(e.id)
      const g = this.glass.find(b => b.id === e.id)
      if (g) {
        g.shatter()
        this.shatteredCount++
        this.refreshBells()
      }
    }
    if (p.on && p.on !== previous && p.on.id > sim.section && p.on.id !== 5) {
      const id = p.on.id
      if ((id !== 1 || this.ironLit) && (id !== 3 || this.glass[0]!.struck) &&
          (id < 4 || this.glass.every(g => g.struck)) && (id < 6 || (this.progress.level === 2 && this.guardDown))) {
        sim.section = id
        sim.checkpoint = { x: p.on.x + 136, ground: p.on }
      }
    }
    if (p.x > 5360) p.x = 5360
    if (!p.on && p.y > sim.checkpoint.ground.y + 360) {
      if (!this.progress.aligned && sim.checkpoint.ground.id === 0) {
        this.progress.triedUnalignedIron = true
      }
      respawnAtCheckpoint(sim, 'fall')
    }
    sim.nearTerminal = this.nearGate
  }
}
