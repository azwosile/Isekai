import test from 'node:test'
import assert from 'node:assert/strict'
import { TABLETOP_ANCHORS, TABLETOP_BOUNDS, type Vec3Anchor } from './tabletop-anchors.ts'

const EPS = 1e-6

function assertApprox(actual: number, expected: number, tolerance = EPS, label?: string): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label ?? 'value'}: expected ${expected} ± ${tolerance}, got ${actual}`,
  )
}

function isInsideBox(
  p: Vec3Anchor,
  box: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  return p.x >= box.minX - EPS && p.x <= box.maxX + EPS && p.z >= box.minZ - EPS && p.z <= box.maxZ + EPS
}

test('tabletop bounds match center, dimensions, surfaceY, and 15-20 cm figurine range', () => {
  const b = TABLETOP_BOUNDS
  assertApprox(b.maxX - b.minX, b.width, EPS, 'tabletop width')
  assertApprox(b.maxZ - b.minZ, b.depth, EPS, 'tabletop depth')
  assertApprox((b.minX + b.maxX) / 2, b.centerX, EPS, 'tabletop centerX')
  assertApprox((b.minZ + b.maxZ) / 2, b.centerZ, EPS, 'tabletop centerZ')
  assert.equal(b.surfaceY, 0.827)
  assert.ok(b.slabThickness > 0 && b.slabThickness < b.surfaceY)
  assert.ok(b.figurineInset > 0 && b.figurineInset < Math.min(b.width, b.depth) * 0.25)

  const [minHeight, maxHeight] = b.figurineHeightRangeM
  assert.equal(minHeight, 0.15)
  assert.equal(maxHeight, 0.2)
  // Canonical Q-Sylvia desktop scale (18.1 cm) fits inside the 15-20 cm tabletop range.
  assert.ok(0.181 >= minHeight && 0.181 <= maxHeight)
})

test('safeWalkableBox insets tabletop bounds evenly and sits flush on surfaceY', () => {
  const b = TABLETOP_BOUNDS
  const box = TABLETOP_ANCHORS.safeWalkableBox

  assertApprox(box.minX, b.minX + b.figurineInset, EPS, 'safeWalkableBox.minX')
  assertApprox(box.maxX, b.maxX - b.figurineInset, EPS, 'safeWalkableBox.maxX')
  assertApprox(box.minZ, b.minZ + b.figurineInset, EPS, 'safeWalkableBox.minZ')
  assertApprox(box.maxZ, b.maxZ - b.figurineInset, EPS, 'safeWalkableBox.maxZ')
  assert.equal(box.y, b.surfaceY)
  assert.ok(box.maxX > box.minX && box.maxZ > box.minZ)
})

test('tabletop props, lamp, camera, and mini-printer anchors sit on surfaceY inside bounds', () => {
  const b = TABLETOP_BOUNDS
  const { safeWalkableBox, miniPrinter, adjustableLamp, polaroidCamera, props } = TABLETOP_ANCHORS

  assert.equal(miniPrinter.base.y, b.surfaceY)
  assert.equal(miniPrinter.figurineSpawn.y, b.surfaceY)
  assert.ok(isInsideBox(miniPrinter.base, b), 'miniPrinter.base must lie inside tabletop bounds')
  assert.ok(isInsideBox(miniPrinter.figurineSpawn, safeWalkableBox), 'figurineSpawn must lie inside safeWalkableBox')

  const spawnClearance = Math.hypot(
    miniPrinter.figurineSpawn.x - miniPrinter.base.x,
    miniPrinter.figurineSpawn.z - miniPrinter.base.z,
  )
  assert.ok(
    spawnClearance > miniPrinter.radius,
    `figurineSpawn must stay clear of miniPrinter radius (${spawnClearance.toFixed(3)} <= ${miniPrinter.radius})`,
  )

  assert.equal(adjustableLamp.base.y, b.surfaceY)
  assert.equal(adjustableLamp.lightTarget.y, b.surfaceY)
  assert.ok(adjustableLamp.headPos.y > b.surfaceY, 'adjustableLamp head must sit above tabletop')
  assert.ok(isInsideBox(adjustableLamp.base, b), 'adjustableLamp.base inside tabletop bounds')
  assert.ok(isInsideBox(adjustableLamp.lightTarget, safeWalkableBox), 'adjustableLamp target inside safeWalkableBox')

  assert.equal(polaroidCamera.y, b.surfaceY)
  assert.ok(isInsideBox(polaroidCamera, b), 'polaroidCamera inside tabletop bounds')

  const propEntries = Object.entries(props)
  assert.equal(propEntries.length, 5)
  for (const [name, prop] of propEntries) {
    assert.equal(prop.y, b.surfaceY, `prop ${name} must sit on surfaceY`)
    assert.ok(prop.radius > 0, `prop ${name} must have positive radius`)
    assert.ok(isInsideBox(prop, b), `prop ${name} must lie inside tabletop bounds`)
  }
})

test('photo bridge slots line up along the central corridor with distinct tiles', () => {
  const b = TABLETOP_BOUNDS
  const slots = TABLETOP_ANCHORS.photoBridgeSlots
  assert.equal(slots.length, 3)

  const seenTiles = new Set<number>()
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]!
    assert.equal(slot.y, b.surfaceY, `${slot.label} must sit on surfaceY`)
    assert.ok(slot.w > 0 && slot.d > 0)
    assert.ok(isInsideBox(slot, TABLETOP_ANCHORS.safeWalkableBox), `${slot.label} must sit inside safeWalkableBox`)
    assert.ok(!seenTiles.has(slot.tile), `duplicate photo tile index ${slot.tile}`)
    seenTiles.add(slot.tile)
    if (i > 0) {
      assert.ok(slot.x > slots[i - 1]!.x, 'photoBridgeSlots must advance strictly along +X')
    }
  }
})

test('giant printer exit route and bedroom doorway geometry remain consistent', () => {
  const b = TABLETOP_BOUNDS
  const { giantPrinterRoute, doorwayToBedroom } = TABLETOP_ANCHORS

  assert.equal(giantPrinterRoute.rampTakeoffEdge.y, b.surfaceY)
  assertApprox(giantPrinterRoute.rampTakeoffEdge.z, b.minZ, EPS, 'rampTakeoffEdge sits on north tabletop edge')
  assert.ok(
    giantPrinterRoute.rampTakeoffEdge.x >= b.minX && giantPrinterRoute.rampTakeoffEdge.x <= b.maxX,
    'rampTakeoffEdge X inside tabletop span',
  )

  const span = Math.hypot(
    giantPrinterRoute.cornerPrinterDock.x - giantPrinterRoute.rampTakeoffEdge.x,
    giantPrinterRoute.cornerPrinterDock.z - giantPrinterRoute.rampTakeoffEdge.z,
  )
  assertApprox(span, giantPrinterRoute.horizontalSpanM, 0.02, 'horizontal span to corner printer dock')
  assert.ok(isInsideBox(giantPrinterRoute.cornerPrinterDock, giantPrinterRoute.cornerPrinterBounds))
  assert.ok(isInsideBox(giantPrinterRoute.cornerPrinterCenter, giantPrinterRoute.cornerPrinterBounds))

  assert.ok(doorwayToBedroom.clearWidthM > 1.0, 'doorway clear width fits first-person walkthrough')
  assert.ok(doorwayToBedroom.clearHeightM > 2.0, 'doorway clear height fits first-person walkthrough')
  assert.ok(doorwayToBedroom.z < b.minZ, 'bedroom doorway lies north of the living room photo table')
})
