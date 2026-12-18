import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  SYLVIA_FULL_SPECS,
  getSylviaFullModelUrl,
  normalizeSylviaFaceValues,
  resolveSylviaFullScale,
  selectSylviaFullTier,
} from './sylvia-full.ts'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

test('SYLVIA_FULL_SPECS matches staged high/low GLB files and glTF magic bytes', () => {
  for (const tier of ['high', 'low'] as const) {
    const spec = SYLVIA_FULL_SPECS.tiers[tier]
    const filePath = path.join(REPO_ROOT, 'public', 'assets', 'models', spec.filename)
    assert.equal(fs.existsSync(filePath), true, `missing ${spec.filename}`)
    const stat = fs.statSync(filePath)
    assert.equal(stat.size, spec.bytes, `unexpected size for ${spec.filename}`)
    const header = Buffer.alloc(12)
    const fd = fs.openSync(filePath, 'r')
    try {
      fs.readSync(fd, header, 0, 12, 0)
    } finally {
      fs.closeSync(fd)
    }
    assert.equal(header.toString('ascii', 0, 4), 'glTF')
    assert.equal(header.readUInt32LE(4), 2)
    assert.equal(header.readUInt32LE(8), spec.bytes)
  }
})

test('selectSylviaFullTier respects mobile breakpoint and explicit override', () => {
  assert.equal(selectSylviaFullTier(390), 'low')
  assert.equal(selectSylviaFullTier(779), 'low')
  assert.equal(selectSylviaFullTier(780), 'high')
  assert.equal(selectSylviaFullTier(1920), 'high')
  assert.equal(selectSylviaFullTier(1920, 'low'), 'low')
  assert.equal(selectSylviaFullTier(390, 'high'), 'high')
  assert.equal(selectSylviaFullTier(390, 'invalid'), 'low')
})

test('resolveSylviaFullScale computes life-size and tabletop figurine scale', () => {
  assert.ok(Math.abs(resolveSylviaFullScale() - 1.72 / 1.196) < 1e-9)
  assert.ok(
    Math.abs(resolveSylviaFullScale(SYLVIA_FULL_SPECS.tabletopHeightMeters) - 0.181 / 1.196) <
      1e-9,
  )
})

test('normalizeSylviaFaceValues drives automatic blink floors and normalizes mouth/mood sum', () => {
  const happy = normalizeSylviaFaceValues({ happy: 0.8 })
  assert.equal(happy.blinkL, 0.8)
  assert.equal(happy.blinkR, 0.8)
  assert.equal(happy.happy, 0.8)

  const winkSerious = normalizeSylviaFaceValues({ serious: 1, blinkR: 0.9 })
  assert.ok(Math.abs((winkSerious.blinkL ?? 0) - 0.19) < 1e-9)
  assert.equal(winkSerious.blinkR, 0.9)

  const stacked = normalizeSylviaFaceValues({ smile: 1, aa: 1, oh: 2 })
  assert.ok(Math.abs((stacked.smile ?? 0) - 0.25) < 1e-9)
  assert.ok(Math.abs((stacked.aa ?? 0) - 0.25) < 1e-9)
  assert.ok(Math.abs((stacked.oh ?? 0) - 0.5) < 1e-9)
  const total =
    (stacked.smile ?? 0) +
    (stacked.happy ?? 0) +
    (stacked.sad ?? 0) +
    (stacked.serious ?? 0) +
    (stacked.surprise ?? 0) +
    (stacked.aa ?? 0) +
    (stacked.ih ?? 0) +
    (stacked.ou ?? 0) +
    (stacked.ee ?? 0) +
    (stacked.oh ?? 0)
  assert.ok(Math.abs(total - 1) < 1e-9)
})

test('getSylviaFullModelUrl joins default and custom base URLs cleanly', () => {
  assert.equal(getSylviaFullModelUrl(), './assets/models/sylvia-full-high.glb')
  assert.equal(getSylviaFullModelUrl('low', '/'), '/assets/models/sylvia-full-low.glb')
  assert.equal(getSylviaFullModelUrl('high', '/Isekai'), '/Isekai/assets/models/sylvia-full-high.glb')
  assert.equal(getSylviaFullModelUrl('low', '/Isekai/'), '/Isekai/assets/models/sylvia-full-low.glb')
})
