import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, PlaneGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createPrintContact } from './print-contact.ts'
import { TABLETOP_BOUNDS } from './tabletop-anchors.ts'

const { surfaceY: desk, minZ } = TABLETOP_BOUNDS
const x = 0.84, z = 7.56

function stackedPrints() {
  const lower = new PlaneGeometry(0.6, 0.5).rotateX(-Math.PI / 2).translate(x, desk + 0.008, z)
  // The top print tilts up towards its right edge, like a curled photo corner.
  const upper = new PlaneGeometry(0.26, 0.24).rotateX(-Math.PI / 2)
    .rotateZ(Math.atan(0.04)).translate(x, desk + 0.03, z)
  return new Mesh(mergeGeometries([lower, upper]))
}

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `Expected height ${expected}, got ${actual}`)
}

test('contact follows the highest print at each point, including a curled edge', () => {
  const contact = createPrintContact(stackedPrints())
  near(contact(x, z, desk), desk + 0.03)
  near(contact(x + 0.1, z, desk), desk + 0.034)
  near(contact(x + 0.1, z + 0.2, desk), desk + 0.008)
})

test('walking onto bare wood clears the previous paper height in either direction', () => {
  const contact = createPrintContact(stackedPrints())
  near(contact(x, z, desk), desk + 0.03)
  assert.equal(contact(x + 0.5, z, desk), desk)
  near(contact(x, z, desk), desk + 0.03)
  assert.equal(contact(x, z + 0.5, desk), desk)
})

test('a moving platform can rise above and descend below the print without changing X/Z', () => {
  const contact = createPrintContact(stackedPrints())
  near(contact(x, z, desk + 0.01), desk + 0.03)
  assert.equal(contact(x, z, desk + 0.035), desk + 0.035)
  assert.equal(contact(x, z, desk + 0.25), desk + 0.25)
  near(contact(x, z, desk), desk + 0.03)
})

test('a print overhanging the north edge cannot lift the player on the bridge', () => {
  const sheet = new PlaneGeometry(0.3, 0.3).rotateX(-Math.PI / 2).translate(x, desk + 0.03, minZ)
  const contact = createPrintContact(new Mesh(sheet))
  near(contact(x, minZ + 0.05, desk), desk + 0.03)
  assert.equal(contact(x, minZ - 0.05, desk + 0.01), desk + 0.01)
})
