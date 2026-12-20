import assert from 'node:assert/strict'
import test from 'node:test'
import { diveVeilOpacity } from './hud.ts'

test('windclock • entering full-size roaming clears the final ambush frame without cancelling paper dives', () => {
  assert.equal(diveVeilOpacity(0.79, false), '0')
  assert.equal(diveVeilOpacity(0.895, false), '0.40')
  assert.equal(diveVeilOpacity(1, false), '0.80')
  assert.equal(diveVeilOpacity(1, true), '0')
  assert.equal(diveVeilOpacity(0, false), '0')
})
