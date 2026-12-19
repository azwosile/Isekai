import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStage, type Factory } from './runtime.ts'

function surface() {
  return { focus() {}, remove() {}, hidden: false } as unknown as HTMLCanvasElement
}
test('a third renderer can be plugged in, reused, resized and disposed', async () => {
  const log: string[] = []
  function make(k: string): Factory<number> {
    return () => {
      log.push('mount ' + k)
      return {
        enter: (s) => log.push('enter ' + k + s),
        exit: () => log.push('exit ' + k),
        resize: (v) => log.push('size ' + v.width),
        update: () => log.push('draw ' + k),
        dispose: () => log.push('drop ' + k),
      }
    }
  }
  const stage = createStage({ a: make('a'), b: make('b'), map: make('map') }, surface, () => 42)
  stage.resize({ width: 100, height: 60, dpr: 2 })
  for (const k of ['a', 'map', 'b', 'a'] as const) {
    assert.equal(await stage.activate(k), true)
    assert.equal(await stage.activate(k), false)
    stage.update({ dt: 0, pointer: { x: 0, y: 0 } })
  }
  stage.dispose()
  stage.dispose()
  assert.deepEqual(
    log.filter((v) => v.startsWith('draw')),
    ['draw a', 'draw map', 'draw b', 'draw a'],
  )
  for (const event of ['mount', 'drop'])
    assert.equal(log.filter((v) => v.startsWith(event)).length, 3)
  assert.equal(log.filter((v) => v === 'enter a42').length, 2)
  assert.equal(log.filter((v) => v === 'size 100').length, 4)
})
test('load failure preserves current world, disposal releases a pending import', async () => {
  let dropped = 0
  const ok = () => ({
    resize() {},
    update() {},
    dispose() {
      dropped++
    },
  })
  const stage = createStage(
    {
      ok,
      broken: () => {
        throw Error('broken')
      },
      slow: async () => ok(),
    },
    surface,
    () => {},
  )
  await stage.activate('ok')
  await assert.rejects(stage.activate('broken'), /broken/)
  assert.equal(stage.current, 'ok')
  const pending = stage.activate('slow')
  const overlapping = stage.activate('broken')
  stage.dispose()
  assert.equal(await overlapping, false)
  assert.equal(await pending, false)
  assert.equal(dropped, 2)
})

test('activate exits the previous world strictly before entering the next world', async () => {
  const order: string[] = []
  const make = (k: string): Factory<void> => () => ({
    enter: () => order.push(`enter:${k}`),
    exit: () => order.push(`exit:${k}`),
    resize: () => {},
    update: () => {},
    dispose: () => {},
  })
  const stage = createStage({ world_2d: make('2d'), reality_3d: make('3d') }, surface, () => {})
  await stage.activate('world_2d')
  await stage.activate('reality_3d')
  assert.deepEqual(order, ['enter:2d', 'exit:2d', 'enter:3d'])
  stage.dispose()
})
