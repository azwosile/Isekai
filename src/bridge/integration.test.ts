import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PRINT_DURATION_FAST,
  PRINT_DURATION_FIRST,
  consumePendingPrintFx,
  createMainStore,
  readIntegrationSnapshot,
  recordAcSnapped,
  recordAvatarMode,
  recordEp6Tier,
  recordRemotePicked,
  recordSelfieCompleted,
  syncCourseProgress,
  triggerMiniPrinterReturn,
} from './integration.ts'

test('3D AC remote pickup -> Polaroid AC snap -> selfie entry preserves unlocked state', async () => {
  const store = createMainStore()
  const initial = readIntegrationSnapshot(store.read.getState())
  assert.equal(initial.activeDimension, 'reality_3d')
  assert.equal(initial.remotePicked, false)
  assert.equal(initial.acUnlocked, false)
  assert.equal(initial.selfieCompleted, false)
  assert.equal(initial.season, 'autumn')
  assert.equal(initial.avatarMode, 'tabletop-q')

  assert.equal(recordRemotePicked(store), true)
  assert.equal(recordRemotePicked(store), false)
  assert.equal(store.read.getState().inventory.some((i) => i.id === 'ac-remote'), true)

  assert.equal(recordAcSnapped(store), true)
  assert.equal(recordAcSnapped(store), false)
  assert.equal(recordSelfieCompleted(store), true)
  assert.equal(recordSelfieCompleted(store), false)

  const entered = await store.switchTo('world_2d', 'selfie-enter', () => true, {
    position: [1.54, 0.827, 6.72],
    facing: 0,
  })
  assert.equal(entered, true)
  const in2d = readIntegrationSnapshot(store.read.getState())
  assert.equal(in2d.activeDimension, 'world_2d')
  assert.equal(in2d.acUnlocked, true)
  assert.equal(in2d.remotePicked, true)
  assert.equal(in2d.selfieCompleted, true)
})

test('2D course progress and season persist across mini-printer 3D roundtrips and pace switches 2.2s -> 1.1s', async () => {
  const store = createMainStore()
  recordRemotePicked(store)
  recordAcSnapped(store)
  await store.switchTo('world_2d', 'photo-enter', () => true)

  syncCourseProgress(store, {
    season: 'winter',
    section: 6,
    leaves: 4,
    leafMask: 0b011101,
    terminalReached: false,
  })
  // Section 6 must clamp objective text to 6/6 rather than 7/6
  assert.ok(readIntegrationSnapshot(store.read.getState()).objectiveText.includes('6/6'))

  syncCourseProgress(store, {
    season: 'winter',
    section: 6,
    leaves: 4,
    leafMask: 0b011101,
    terminalReached: true,
  })

  let firstPrintPace: string | undefined
  let firstPrintDuration = 0
  const ok1 = await triggerMiniPrinterReturn(
    store,
    () => {
      const fx = consumePendingPrintFx(store)
      firstPrintPace = fx.pace
      firstPrintDuration = fx.duration
      assert.equal(fx.shouldPlay, true)
      return true
    },
    { position: [16520, 300], facing: 1, safeSpawnPoint: [16020, 760] },
  )
  assert.equal(ok1, true)
  assert.equal(firstPrintPace, 'first')
  assert.equal(firstPrintDuration, PRINT_DURATION_FIRST)

  const after1 = readIntegrationSnapshot(store.read.getState())
  assert.equal(after1.activeDimension, 'reality_3d')
  assert.equal(after1.season, 'winter')
  assert.equal(after1.leaves, 4)
  assert.equal(after1.leafMask, 0b011101)
  assert.equal(after1.section, 6)
  assert.equal(after1.printCount, 1)
  assert.equal(after1.pendingPrintFx, false)

  await store.switchTo('world_2d', 'photo-enter', () => true)
  let secondPrintPace: string | undefined
  let secondPrintDuration = 0
  const ok2 = await triggerMiniPrinterReturn(store, () => {
    const fx = consumePendingPrintFx(store)
    secondPrintPace = fx.pace
    secondPrintDuration = fx.duration
    assert.equal(fx.shouldPlay, true)
    return true
  })
  assert.equal(ok2, true)
  assert.equal(secondPrintPace, 'fast')
  assert.equal(secondPrintDuration, PRINT_DURATION_FAST)
  assert.equal(readIntegrationSnapshot(store.read.getState()).printCount, 2)
})

test('EP6 avatar mode and tier flags persist in DimensionStore and reset cleanly', () => {
  const store = createMainStore()
  recordAvatarMode(store, 'ep6-full')
  recordEp6Tier(store, 'high')
  const snap = readIntegrationSnapshot(store.read.getState())
  assert.equal(snap.avatarMode, 'ep6-full')
  assert.equal(snap.ep6Tier, 'high')
  assert.ok(snap.objectiveText.includes('EP6'))

  store.dispatch({ type: 'RESET' })
  const reset = readIntegrationSnapshot(store.read.getState())
  assert.equal(reset.avatarMode, 'tabletop-q')
  assert.equal(reset.ep6Tier, 'low')
})

test('failed or throwing mini-printer switch rolls back pendingPrintFx and preserves world_2d', async () => {
  const store = createMainStore(() => {})
  recordAcSnapped(store)
  await store.switchTo('world_2d', 'photo-enter', () => true)

  const failed = await triggerMiniPrinterReturn(store, () => false)
  assert.equal(failed, false)
  assert.equal(readIntegrationSnapshot(store.read.getState()).pendingPrintFx, false)
  assert.equal(readIntegrationSnapshot(store.read.getState()).activeDimension, 'world_2d')

  await assert.rejects(
    triggerMiniPrinterReturn(store, async () => {
      throw new Error('webgl context unavailable')
    }),
    /webgl context unavailable/,
  )
  const afterThrow = readIntegrationSnapshot(store.read.getState())
  assert.equal(afterThrow.activeDimension, 'world_2d')
  assert.equal(afterThrow.pendingPrintFx, false)
  assert.equal(afterThrow.printCount, 0)
})
