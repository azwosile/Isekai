import assert from 'node:assert/strict'
import test from 'node:test'
import { openingNarration } from './narration.ts'
import {
  COURSE_STEP,
  createSeasonSimulation,
  stepSeasonSimulation,
  type SeasonInput,
  type SeasonSimulation,
} from '../../world2d/season-course.ts'
import { solve as solveCh12 } from '../../world2d/season-rooms/solutions-ch12.ts'
import { SOLVERS as SOLVERS_CH34 } from '../../world2d/season-rooms/solutions-ch34.ts'
import { solve as solveCh56 } from '../../world2d/season-rooms/solutions-ch56.ts'
import type { Narrator } from '../../shared/audio/narrator.ts'

interface Cue {
  readonly id: string
  readonly valid: () => boolean
  readonly aside: boolean
}

/** Minimal in-memory stand-in for Narrator (no Audio/DOM needed under node --test). */
class FakeVoice {
  private readonly done = new Map<string, number>()
  private pending: Cue[] = []
  private current: string | null = null
  private currentLeft = 0
  private next = 0
  private clock = 0
  private readonly defaultDuration: number
  private readonly durations: Record<string, number>
  readonly log: { readonly id: string; readonly aside: boolean; readonly at: number }[] = []

  constructor(defaultDuration = 0.6, durations: Record<string, number> = {}) {
    this.defaultDuration = defaultDuration
    this.durations = durations
  }

  get active(): string | null {
    return this.current
  }

  get busy(): boolean {
    return this.current !== null || this.pending.length > 0
  }

  finished(id: string, delay = 0): boolean {
    const time = this.done.get(id)
    return time !== undefined && this.clock - time >= delay
  }

  say(id: string, valid: () => boolean = () => true): void {
    if (this.current === id || this.done.has(id) || this.pending.some((cue) => cue.id === id)) return
    const index = this.pending.findIndex((cue) => cue.aside)
    this.pending.splice(index < 0 ? this.pending.length : index, 0, { id, valid, aside: false })
  }

  aside(id: string, valid: () => boolean = () => true): void {
    if (this.current === id || this.done.has(id) || this.pending.some((cue) => cue.id === id)) return
    this.pending.push({ id, valid, aside: true })
  }

  cancelAside(): void {
    if (this.pending.length) this.pending = this.pending.filter((cue) => !cue.aside)
    if (this.current !== null && this.log.at(-1)?.aside) {
      this.current = null
      this.currentLeft = 0
    }
  }

  tick(dt: number): void {
    this.clock += dt
    if (this.pending.length) this.pending = this.pending.filter((cue) => cue.valid())
    if (this.current !== null) {
      this.currentLeft -= dt
      if (this.currentLeft > 0) return
      this.done.set(this.current, this.clock)
      this.current = null
      this.next = this.clock + 0.2
    }
    if (this.clock < this.next) return
    const cue = this.pending.shift()
    if (!cue) return
    this.current = cue.id
    this.currentLeft = this.durations[cue.id] ?? this.defaultDuration
    this.log.push({ id: cue.id, aside: cue.aside, at: this.clock })
  }
}

const Ch34Solvers = SOLVERS_CH34 as Record<string, (sim: SeasonSimulation, style?: 0 | 1) => SeasonInput>

function solveCurrentRoom(sim: SeasonSimulation): SeasonInput {
  const id = sim.rooms[sim.roomIndex]?.id
  if (id === '1-1' || id === '1-2' || id === '2-2') return solveCh12(sim) as SeasonInput
  if (id === '3-1' || id === '4-1') {
    const solver = Ch34Solvers[id]
    assert.ok(solver, `no solver for ${id}`)
    return solver(sim, sim.style)
  }
  return solveCh56(sim, sim.style) as SeasonInput
}

test('Canonical 8-room run plays and finishes the all-leaves line at the printer slab', () => {
  const sim = createSeasonSimulation({ style: 0, acUnlocked: true })
  const voice = new FakeVoice(0.6, { axN05a: 2.5 })
  const story = openingNarration(voice as unknown as Narrator, () => 'level1')
  // main.ts freezes the course on the tick the player stands on the printer slab with nearTerminal.
  for (let tick = 0; tick < 120 * 40 && !(sim.nearTerminal && sim.player.on); tick++) {
    const input = solveCurrentRoom(sim)
    const before = sim.events.length
    stepSeasonSimulation(sim, input, COURSE_STEP)
    for (const ev of sim.events.slice(before)) story.event(ev, sim)
    story.course(sim, COURSE_STEP, input.axis === -1)
    voice.tick(COURSE_STEP)
  }
  assert.equal(sim.nearTerminal, true, 'canonical run must reach the printer terminal')
  assert.ok(sim.player.on, 'the course freezes only once the player has landed on the printer slab')
  assert.ok(sim.leaves.every((leaf) => leaf.taken), 'canonical run must collect all six leaves')
  // main.ts freezes the course on the terminal slab and keeps ticking the narrator until E.
  let terminalWait = 0
  for (let tick = 0; tick < 120 * 20; tick++) {
    terminalWait += COURSE_STEP
    story.terminal(terminalWait)
    voice.tick(COURSE_STEP)
  }
  const played = voice.log.map((entry) => entry.id)
  assert.ok(played.includes('axN05'), 'first-leaf line plays after landing with the first leaf')
  assert.ok(played.includes('axN05a'), 'all-leaves line must not be dropped on the printer slab')
  assert.equal(voice.finished('axN05a'), true, 'all-leaves line must finish so savedLeaves can be written')
})

test('axN09 is retried after the fifth failure if another narration was busy at that moment', () => {
  const sim = createSeasonSimulation({ acUnlocked: true, room: 1 })
  const voice = new FakeVoice(0.3, { axN04: 4 })
  const story = openingNarration(voice as unknown as Narrator, () => 'level1')
  voice.aside('axN04', () => true)
  voice.tick(COURSE_STEP)
  const respawn = { type: 'respawn', reason: 'fall', x: sim.player.x, y: sim.player.y } as const
  for (let i = 0; i < 5; i++) {
    story.event(respawn, sim)
    voice.tick(COURSE_STEP)
  }
  assert.equal(
    voice.log.some((entry) => entry.id === 'axN09'),
    false,
    'axN09 must not interrupt the narration already playing',
  )
  for (let tick = 0; tick < 120 * 10; tick++) voice.tick(COURSE_STEP)
  story.event(respawn, sim)
  voice.tick(COURSE_STEP)
  assert.equal(
    voice.log.some((entry) => entry.id === 'axN09'),
    true,
    'the next failure after the narrator frees up must play axN09',
  )
})
