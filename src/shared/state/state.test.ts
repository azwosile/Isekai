import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStage } from '../../bridge/runtime.ts'
import {
  createDimensionStore,
  createEventBus,
  type DefaultWorld,
  type EventOf,
  type StateReader,
} from './index.ts'

test('2D blueprint opens a 3D gate, 3D tool clears a 2D path, replay clears all progress', async () => {
  const game = createDimensionStore('reality_3d')
  const hud: StateReader = game.read
  const changes: string[] = []
  const unsubscribe = hud.subscribe((s) => changes.push(s.activeDimension))
  const enter = () => true
  const initial = hud.getState()
  assert.equal(await game.switchTo('world_2d', 'intro', enter), true)
  game.dispatch({ type: 'STORY_TRIGGERED', source: 'world_2d', cue: 'first-door' })
  game.dispatch({
    type: 'FLAG_CHANGED',
    source: 'world_2d',
    target: 'world_3d',
    key: 'printed',
    value: true,
  })
  await game.switchTo('world_3d', 'printer', enter, {
    position: [4, 5],
    facing: 90,
    safeSpawnPoint: [3, 4],
  })
  assert.equal(hud.getState().worldFlags.printed, true)
  const item = { id: 'key', name: '钥匙', origin: 'world_3d', usableIn: ['world_2d'] } as const
  game.dispatch({ type: 'ITEM_ACQUIRED', item })
  game.dispatch({ type: 'ITEM_ACQUIRED', item })
  game.dispatch({ type: 'ITEM_USED', itemId: 'key', source: 'world_3d' })
  assert.equal(hud.getState().inventory.length, 1)
  game.dispatch({
    type: 'FLAG_CHANGED',
    source: 'world_3d',
    target: 'world_2d',
    key: 'power',
    value: false,
  })
  game.dispatch({
    type: 'COMBAT_UPDATED',
    entityId: 'guardian',
    source: 'world_3d',
    state: { hp: 0, defeated: true },
  })
  game.dispatch({ type: 'AUDIO_MUTED', muted: true })
  await game.switchTo('world_2d', 'return', enter, { position: [1, 4, 6], facing: 0 })
  const snapshot = hud.getState()
  assert.deepEqual(snapshot.snapshots.world_2d?.safeSpawnPoint, [3, 4])
  assert.equal(snapshot.worldFlags.power, false)
  assert.equal(snapshot.sharedEntities.guardian?.defeated, true)
  assert.equal(snapshot.muted, true)
  game.dispatch({ type: 'ITEM_USED', itemId: 'key', source: 'world_2d' })
  assert.equal(hud.getState().inventory.length, 0)
  game.dispatch({
    type: 'PROGRESS_CHANGED',
    progress: { level: 'home', step: 'clear', goals: ['gate'] },
  })
  await game.switchTo('reality_3d', 'gate', enter)
  assert.equal(hud.getState().progress.step, 'clear')
  assert.equal(changes.at(-1), 'reality_3d')
  unsubscribe()
  const count = changes.length
  game.dispatch({ type: 'RESET' })
  assert.deepEqual(hud.getState(), initial)
  assert.equal(changes.length, count)
})

test('new worlds, items and strongly typed custom events compose without core changes', async () => {
  type Custom = EventOf<{
    'puzzle:print': { blueprintId: string; count: number }
    'weather:fog': { density: number }
  }>
  const game = createDimensionStore<DefaultWorld | 'sky', Custom>('world_2d')
  const seen: string[] = []
  const controller = new AbortController()
  game.on(
    'puzzle:print',
    (e) => {
      seen.push(e.blueprintId)
      game.dispatch({
        type: 'FLAG_CHANGED',
        key: e.blueprintId,
        value: e.count,
        source: 'world_2d',
        target: 'sky',
      })
    },
    controller.signal,
  )
  game.on('puzzle:print', () => seen.push('second'), controller.signal)
  game.on('FLAG_CHANGED', (e) => seen.push(String(e.value)))
  game.dispatch({ type: 'puzzle:print', blueprintId: 'wings', count: 2 })
  assert.deepEqual(seen, ['wings', 'second', '2'])
  assert.equal(game.read.getState().worldFlags.wings, 2)
  controller.abort()
  game.dispatch({ type: 'puzzle:print', blueprintId: 'wings', count: 4 })
  assert.equal(seen.length, 3)
  await game.switchTo('sky', 'portal', () => true)
  assert.equal(game.read.getState().activeDimension, 'sky')
  if (false) {
    // @ts-expect-error event map requires the matching payload
    game.dispatch({ type: 'puzzle:print', density: 1 })
    // @ts-expect-error a world must be registered in the session type
    await game.switchTo('unregistered', 'portal', () => true)
    // @ts-expect-error views cannot modify shared state
    game.read.getState().progress.step = 'oops'
  }
})

test('switches serialize and commit only after activation, retaining in-flight changes', async () => {
  const game = createDimensionStore('world_2d')
  const phases: string[] = []
  game.on('DIMENSION_SWITCH_REQUESTED', (e) => phases.push('request ' + e.to))
  game.on('DIMENSION_SWITCH_COMPLETED', (e) => phases.push('entered ' + e.to))
  assert.equal(await game.switchTo('world_2d', 'same', () => true), false)
  let release!: (ok: boolean) => void
  const gate = new Promise<boolean>((resolve) => {
    release = resolve
  })
  const switchTask = game.switchTo('world_3d', 'printer', () => gate)
  assert.equal(game.read.getState().pending?.to, 'world_3d')
  assert.equal(game.read.getState().activeDimension, 'world_2d')
  assert.equal(await game.switchTo('reality_3d', 'overlap', () => true), false)
  game.dispatch({ type: 'AUDIO_MUTED', muted: true })
  release(true)
  assert.equal(await switchTask, true)
  assert.deepEqual(phases, ['request world_3d', 'entered world_3d'])
  assert.equal(game.read.getState().muted, true)
  assert.equal(game.read.getState().pending, null)
})

test('failed loads cancel and can be retried, stale completions never overwrite reset', async () => {
  const game = createDimensionStore('world_2d')
  let cancelled = 0
  game.on('DIMENSION_SWITCH_CANCELLED', () => cancelled++)
  await assert.rejects(
    game.switchTo('world_3d', 'bad', async () => {
      throw Error('offline')
    }),
    /offline/,
  )
  assert.equal(await game.switchTo('world_3d', 'declined', () => false), false)
  assert.equal(cancelled, 2)
  assert.equal(game.read.getState().activeDimension, 'world_2d')
  const stale = game.switchTo('world_3d', 'a', () => true)
  game.dispatch({ type: 'RESET' })
  const latest = game.switchTo('reality_3d', 'b', () => true)
  assert.equal(await stale, false)
  assert.equal(await latest, true)
  assert.equal(game.read.getState().activeDimension, 'reality_3d')
})

test('readonly snapshots detach caller data, isolate observers and survive 20 switches', async () => {
  const errors: unknown[] = []
  const game = createDimensionStore('world_2d', (error) => errors.push(error))
  const meta = { tags: ['new'] }
  const before = game.read.getState()
  const off = game.read.subscribe(() => {
    throw Error('view failed')
  })
  game.dispatch({ type: 'ITEM_ACQUIRED', item: { id: 'a', name: 'A', origin: 'world_2d', meta } })
  off()
  meta.tags.push('later')
  assert.equal(before.inventory.length, 0)
  assert.deepEqual(game.read.getState().inventory[0]?.meta, { tags: ['new'] })
  assert.throws(() => Object.assign(game.read.getState().inventory[0]!, { id: 'x' }), TypeError)
  assert.equal(errors.length, 1)
  for (let i = 0; i < 20; i++)
    await game.switchTo(i % 2 ? 'world_2d' : 'world_3d', 'debug', () => true)
  assert.equal(game.read.getState().inventory[0]?.id, 'a')
  assert.equal(game.read.getState().activeDimension, 'world_2d')
})

test('listener cleanup is scoped and idempotent even inside a delivery', () => {
  const bus = createEventBus<EventOf<{ tick: { delta: number } }>>()
  const values: number[] = []
  const off = bus.on('tick', ({ delta }) => {
    values.push(delta)
    off()
  })
  bus.emit({ type: 'tick', delta: 1 })
  const end = bus.on('tick', (e) => values.push(e.delta))
  off()
  bus.emit({ type: 'tick', delta: 2 })
  end()
  bus.emit({ type: 'tick', delta: 3 })
  assert.deepEqual(values, [1, 2])
})

test('reset aborts suspended renderer before it changes focus or commits', async () => {
  const game = createDimensionStore('world_2d')
  let dropped = 0
  function surface() {
    return { hidden: false, focus() {}, remove() {} } as unknown as HTMLCanvasElement
  }
  const factory = () => ({
    update() {},
    resize() {},
    dispose() {
      dropped++
    },
  })
  const stage = createStage(
    { world_2d: factory, world_3d: async () => factory() },
    surface,
    game.read.getState,
  )
  await stage.activate('world_2d')
  const pending = game.switchTo('world_3d', 'preview', (_, signal) =>
    stage.activate('world_3d', signal),
  )
  game.dispatch({ type: 'RESET' })
  assert.equal(await pending, false)
  assert.equal(stage.current, game.read.getState().activeDimension)
  assert.equal(dropped, 1)
  stage.dispose()
})

test('HUD reactions preserve commit order, repeated flags do not trigger feedback', () => {
  const game = createDimensionStore('world_2d')
  const ordered: string[] = []
  game.read.subscribe((s) => {
    if (s.muted)
      game.dispatch({ type: 'FLAG_CHANGED', source: 'world_2d', key: 'silent', value: true })
  })
  game.on('AUDIO_MUTED', () => ordered.push('mute'))
  game.on('FLAG_CHANGED', () => ordered.push('flag'))
  game.dispatch({ type: 'AUDIO_MUTED', muted: true })
  assert.deepEqual(ordered, ['mute', 'flag'])
})
