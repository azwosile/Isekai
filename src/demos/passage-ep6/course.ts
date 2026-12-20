import { SeasonRenderer2D } from '../../../experiments/season-ac-demo/renderer2d.ts'
import {
  COURSE_STEP,
  createSeasonSimulation,
  stepSeasonSimulation,
  respawnAtCheckpoint,
  type SeasonId,
  type SeasonInput,
  type SimEvent,
} from '../../world2d/season-course.ts'
import { loadCourseAssets, resolvePassageAsset, type PassageAssetResolver } from './assets.ts'
import { Director } from './director.ts'

export async function course(
  canvas: HTMLCanvasElement,
  resolveAsset: PassageAssetResolver = resolvePassageAsset,
) {
  const courseAssets = await loadCourseAssets(resolveAsset)
  const view = new SeasonRenderer2D(canvas)
  await view.init(courseAssets)
  const fresh = () => createSeasonSimulation({ style: 0, acUnlocked: true })
  let sim = fresh(), pilot = new Director(), timeLeft = 0
  view.resize(1600, 900, 1)
  const decor = (season: SeasonId, roomIndex: number) => {
    const s = createSeasonSimulation({ acUnlocked: true, initialSeason: season, room: roomIndex })
    view.snapSeason(season)
    view.snapCamera(s)
    view.render(s, false, { hideActor: true, hideHints: true, hideTerminalBadge: true })
    const plate = document.createElement('canvas')
    plate.width = 768
    plate.height = 432
    plate.getContext('2d')!.drawImage(canvas, 0, 0, plate.width, plate.height)
    return plate
  }
  const others = [decor('winter', 6), decor('spring', 1)]
  function reset() {
    sim = fresh()
    sim.assist = true
    pilot = new Director()
    timeLeft = 0
    view.resetEffects()
    view.snapSeason(sim.season)
    view.snapCamera(sim)
    view.render(sim, false, { hideActor: true, hideHints: true, hideTerminalBadge: true })
  }
  reset()
  function preview(clock: number, actor = false) {
    view.clock = clock
    view.render(sim, false, { hideActor: !actor, hideTerminalBadge: true })
  }
  function retry() {
    pilot = new Director()
    respawnAtCheckpoint(sim, 'manual')
    view.snapSeason(sim.season)
    view.snapCamera(sim)
  }
  let lastInput: SeasonInput = { axis: 0, down: false, holdJump: false }
  function run(dt: number, take: () => SeasonInput, auto: boolean, events: (ev: SimEvent) => void) {
    timeLeft += dt
    while (timeLeft >= COURSE_STEP - 1e-10) {
      const input = auto ? pilot.input(sim) : take()
      lastInput = input
      stepSeasonSimulation(sim, input, COURSE_STEP)
      timeLeft -= COURSE_STEP
    }
    for (const e of view.consumeEvents(sim)) {
      if (e.type === 'respawn' || e.type === 'roomEnter') view.snapCamera(sim)
      events(e)
    }
    view.update(sim, dt)
    view.render(sim, lastInput.down, { hideTerminalBadge: sim.nearTerminal })
  }
  return {
    canvas,
    view,
    others,
    get sim() {
      return sim
    },
    get lastInput() {
      return lastInput
    },
    reset,
    preview,
    retry,
    run,
  }
}

export type Course = Awaited<ReturnType<typeof course>>
