import { createEventBus } from './events.ts'
import type {
  CrossDimEvent,
  DefaultWorld,
  DimensionState,
  ExtensionEvent,
  GameplayEvent,
  LifecycleEvent,
  PlayerSnapshot,
  Transition,
} from './types.ts'
export { createEventBus }
export type { EventOf } from './events.ts'
export type * from './types.ts'

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) freeze(child)
  }
  return value
}

function initialState<W extends string>(world: W): DimensionState<W> {
  return freeze({
    activeDimension: world,
    pending: null,
    snapshots: {} as Partial<Record<W, PlayerSnapshot>>,
    inventory: [],
    worldFlags: {},
    sharedEntities: {},
    progress: { level: '', step: '', goals: [] },
    muted: false,
  })
}

function apply<W extends string>(
  state: DimensionState<W>,
  event: GameplayEvent<W> | ExtensionEvent,
): DimensionState<W> {
  switch (event.type) {
    case 'PLAYER_SAVED':
      return { ...state, snapshots: { ...state.snapshots, [event.world]: event.snapshot } }
    case 'ITEM_ACQUIRED':
      if (state.inventory.some((item) => item.id === event.item.id)) return state
      return { ...state, inventory: [...state.inventory, event.item] }
    case 'ITEM_USED': {
      const item = state.inventory.find((item) => item.id === event.itemId)
      if (!item || (item.usableIn && !item.usableIn.includes(event.source))) return state
      return { ...state, inventory: state.inventory.filter((entry) => entry !== item) }
    }
    case 'FLAG_CHANGED':
      if (Object.is(state.worldFlags[event.key], event.value)) return state
      return { ...state, worldFlags: { ...state.worldFlags, [event.key]: event.value } }
    case 'COMBAT_UPDATED':
      return {
        ...state,
        sharedEntities: { ...state.sharedEntities, [event.entityId]: event.state },
      }
    case 'AUDIO_MUTED':
      return state.muted === event.muted ? state : { ...state, muted: event.muted }
    case 'PROGRESS_CHANGED':
      return { ...state, progress: event.progress }
    default:
      return state
  }
}

export interface StateReader<W extends string = DefaultWorld> {
  getState: () => DimensionState<W>
  subscribe: (listener: (snapshot: DimensionState<W>) => void, signal?: AbortSignal) => () => void
}

/** A world supplies a promise that resolves when its renderer has taken over. */
export function createDimensionStore<
  W extends string = DefaultWorld,
  Extra extends ExtensionEvent = never,
>(initial: NoInfer<W>, report: (error: unknown) => void = console.error) {
  const bus = createEventBus<CrossDimEvent<W> | Extra>()
  type Change = { type: 'snapshot'; state: DimensionState<W> }
  const changes = createEventBus<Change>()
  const start = initialState<W>(initial)
  let current = start
  let controller: AbortController | undefined
  let sequence = 0
  const read: StateReader<W> = {
    getState: () => current,
    subscribe: (listener, signal) => changes.on('snapshot', (e) => listener(e.state), signal),
  }
  const notifications = createEventBus<{
    type: 'commit'
    event: CrossDimEvent<W> | Extra
    state: DimensionState<W>
    changed: boolean
  }>()
  notifications.on('commit', ({ state, event, changed }) => {
    // A faulty HUD listener cannot undo a completed renderer handoff.
    if (changed) {
      try {
        changes.emit({ type: 'snapshot', state })
      } catch (error) {
        report(error)
      }
    }
    try {
      bus.emit(event)
    } catch (error) {
      report(error)
    }
  })
  function publish(next: DimensionState<W>, event: CrossDimEvent<W> | Extra) {
    const changed = next !== current
    current = freeze(next)
    notifications.emit({ type: 'commit', event: freeze(event), state: current, changed })
  }
  function dispatch(input: GameplayEvent<W> | Extra) {
    const event = freeze(structuredClone(input))
    if (event.type === 'RESET') controller?.abort()
    const next = event.type === 'RESET' ? start : apply(current, event)
    if (
      next === current &&
      ['ITEM_ACQUIRED', 'ITEM_USED', 'FLAG_CHANGED', 'AUDIO_MUTED'].includes(event.type)
    )
      return
    publish(next, event)
  }

  async function switchTo(
    to: W,
    medium: string,
    activate: (request: Transition<W>, signal: AbortSignal) => Promise<boolean> | boolean,
    snapshot?: PlayerSnapshot,
  ) {
    if (current.pending || to === current.activeDimension) return false
    const request = freeze({ id: ++sequence, from: current.activeDimension, to, medium })
    const load = new AbortController()
    controller = load
    const snapshots = snapshot
      ? { ...current.snapshots, [request.from]: freeze(structuredClone(snapshot)) }
      : current.snapshots
    publish(
      { ...current, pending: request, snapshots },
      { type: 'DIMENSION_SWITCH_REQUESTED', ...request },
    )
    const valid = () => read.getState().pending === request
    if (!valid()) return false
    let completed = false
    try {
      completed = await activate(request, load.signal)
      return completed && valid()
    } finally {
      // A reset invalidates the previous load, even if a new switch is in flight.
      if (valid()) {
        controller = undefined
        const event: LifecycleEvent<W> = completed
          ? { type: 'DIMENSION_SWITCH_COMPLETED', ...request }
          : { type: 'DIMENSION_SWITCH_CANCELLED', ...request }
        publish(
          { ...current, pending: null, activeDimension: completed ? to : request.from },
          event,
        )
      }
    }
  }
  return { read, on: bus.on, dispatch, switchTo }
}
