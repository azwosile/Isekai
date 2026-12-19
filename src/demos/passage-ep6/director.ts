// Real-input auto-demo driver for the remastered 8-room 《四季回廊》.
// Dispatches per-room canonical solvers keyed by `sim.rooms[sim.roomIndex].id`.
// Every action is a real `SeasonInput`: this driver never writes player coordinates, velocity, or flags.
import {
  type SeasonInput,
  type SeasonSimulation,
  type SimEvent,
} from '../../world2d/season-course.ts'
import {
  resetSolve as resetSolveCh12,
  solve as solveCh12,
} from '../../world2d/season-rooms/solutions-ch12.ts'
import { SOLVERS as SOLVERS_CH34 } from '../../world2d/season-rooms/solutions-ch34.ts'
import { solve as solveCh56 } from '../../world2d/season-rooms/solutions-ch56.ts'

type RoomSolverFn = (sim: SeasonSimulation, style?: 0 | 1) => SeasonInput

const ch12Solve = solveCh12 as RoomSolverFn
const ch12Reset = resetSolveCh12 as (sim: SeasonSimulation) => void
const ch34Solvers = SOLVERS_CH34 as Record<string, RoomSolverFn>
const ch56Solve = solveCh56 as RoomSolverFn

const NEUTRAL_INPUT: SeasonInput = { axis: 0, down: false, holdJump: false }

/**
 * Builds a read-only proxy for Chapter 3-4 solvers whose `events` view is reconstructed
 * from `sim.roomHitBellIds`. In live browser playback, `SeasonRenderer2D.consumeEvents(sim)`
 * splices `sim.events` every frame; deriving bellHit records from the durable `roomHitBellIds`
 * keeps `solutions-ch34` deterministic in both headless tests and live 60 fps rendering.
 */
function createCh34SimView(sim: SeasonSimulation): SeasonSimulation {
  return new Proxy(sim, {
    get(target, prop, receiver) {
      if (prop === 'events') {
        const durable: SimEvent[] = []
        for (const bellId of target.roomHitBellIds) {
          const bell = target.bells.find((b) => b.id === bellId)
          if (!bell) continue
          durable.push({
            type: 'bellHit',
            id: bell.id,
            kind: bell.kind,
            x: bell.x,
            y: bell.y,
            precise: true,
            chain: 1,
          })
        }
        return durable
      }
      return Reflect.get(target, prop, receiver)
    },
  })
}

export class Director {
  private lastSim: SeasonSimulation | null = null
  private lastRoomIndex = -1
  private lastResets = -1
  private lastRoomHitsCount = 0
  private lastRoomSwitchesCount = 0
  private ch34View: SeasonSimulation | null = null

  input(sim: SeasonSimulation): SeasonInput {
    const room = sim.rooms[sim.roomIndex]
    if (!room) return NEUTRAL_INPUT

    const resets =
      sim.fallResets + sim.waterResets + sim.thornResets + sim.icicleResets + sim.guardResets
    const manualReset =
      sim.roomHitBellIds.length < this.lastRoomHitsCount ||
      sim.roomSwitchedSeasons.length < this.lastRoomSwitchesCount

    if (
      sim !== this.lastSim ||
      sim.roomIndex !== this.lastRoomIndex ||
      resets !== this.lastResets ||
      manualReset
    ) {
      ch12Reset(sim)
      this.ch34View = createCh34SimView(sim)
      this.lastSim = sim
      this.lastRoomIndex = sim.roomIndex
      this.lastResets = resets
    }

    this.lastRoomHitsCount = sim.roomHitBellIds.length
    this.lastRoomSwitchesCount = sim.roomSwitchedSeasons.length

    const id = room.id
    if (id === '1-1' || id === '1-2' || id === '2-2') {
      return ch12Solve(sim, sim.style)
    }
    if (id === '3-1' || id === '4-1') {
      const solver = ch34Solvers[id]
      if (!solver) return NEUTRAL_INPUT
      return solver(this.ch34View ?? sim, sim.style)
    }
    if (id === '5-2' || id === '6-1' || id === '6-2') {
      return ch56Solve(sim, sim.style)
    }
    return NEUTRAL_INPUT
  }
}
