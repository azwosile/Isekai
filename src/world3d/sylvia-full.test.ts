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
import { EP6_RUN_SPEED, EP6_WALK_SPEED } from './ep6-actor.ts'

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

interface GlbJsonChunk {
  asset?: { extras?: { legMask?: boolean; coveredTrianglesRemoved?: number } }
  meshes?: { name?: string; extras?: { targetNames?: string[] } }[]
  materials?: { name?: string; doubleSided?: boolean }[]
  skins?: { joints?: number[] }[]
  accessors?: { max?: number[] }[]
  animations?: {
    name?: string
    channels: unknown[]
    samplers: { input: number }[]
  }[]
}

test('staged high/low EP6 GLBs embed Wave/Walk_Test/Run_Test clips, legMask, 7 meshes, 76 bones, and 13 morphs', () => {
  const expectedRemoved = { high: 15_250, low: 15_250 } as const
  for (const tier of ['high', 'low'] as const) {
    const spec = SYLVIA_FULL_SPECS.tiers[tier]
    const buf = fs.readFileSync(path.join(REPO_ROOT, 'public', 'assets', 'models', spec.filename))
    const jsonLen = buf.readUInt32LE(12)
    assert.equal(buf.toString('ascii', 16, 20), 'JSON')
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as GlbJsonChunk

    assert.equal(gltf.asset?.extras?.legMask, true, `${tier} should declare legMask`)
    assert.equal(gltf.asset?.extras?.coveredTrianglesRemoved, expectedRemoved[tier])
    assert.equal(gltf.meshes?.length, 7)
    assert.equal(gltf.skins?.[0]?.joints?.length, SYLVIA_FULL_SPECS.bones)

    const morphSet = new Set<string>()
    for (const m of gltf.meshes ?? []) {
      for (const t of m.extras?.targetNames ?? []) morphSet.add(t)
    }
    assert.equal(morphSet.size, SYLVIA_FULL_SPECS.morphNames.length)

    // Verify Eye carries happy retraction morph (prevents eye-lid clipping when happy=1 is driven directly)
    const eyeMesh = (gltf.meshes ?? []).find((m) => m.name === 'Eye')
    assert.ok(eyeMesh?.extras?.targetNames?.includes('happy'), `${tier} Eye mesh must include happy morph`)
    assert.ok(eyeMesh?.extras?.targetNames?.includes('blinkL'), `${tier} Eye mesh must include blinkL morph`)
    assert.ok(eyeMesh?.extras?.targetNames?.includes('blinkR'), `${tier} Eye mesh must include blinkR morph`)

    // Verify selective doubleSided (open shells only: Silk, Cloth, Ink)
    const matDoubleSided = new Map((gltf.materials ?? []).map((m) => [m.name, m.doubleSided]))
    assert.equal(matDoubleSided.get('Face'), false)
    assert.equal(matDoubleSided.get('Eye'), false)
    assert.equal(matDoubleSided.get('Skin'), false)
    assert.equal(matDoubleSided.get('Pin'), false)
    assert.equal(matDoubleSided.get('Silk'), true)
    assert.equal(matDoubleSided.get('Cloth'), true)
    assert.equal(matDoubleSided.get('Ink'), true)

    const anims = new Map((gltf.animations ?? []).map((a) => [a.name, a]))
    const wave = anims.get(SYLVIA_FULL_SPECS.waveClipName)
    const walk = anims.get(SYLVIA_FULL_SPECS.walkClipName)
    const run = anims.get(SYLVIA_FULL_SPECS.runClipName)
    assert.ok(wave && walk && run, `${tier} must include Wave, Walk_Test, and Run_Test`)
    assert.equal(wave.channels.length, 15)
    assert.equal(walk.channels.length, 74)
    assert.equal(run.channels.length, 74)

    const clipDuration = (a: NonNullable<typeof wave>) =>
      Math.max(...a.samplers.map((s) => gltf.accessors?.[s.input]?.max?.[0] ?? 0))
    assert.ok(Math.abs(clipDuration(wave) - 2.5) < 1e-3)
    assert.ok(Math.abs(clipDuration(walk) - SYLVIA_FULL_SPECS.walkPeriodSeconds) < 1e-3)
    assert.ok(Math.abs(clipDuration(run) - SYLVIA_FULL_SPECS.runPeriodSeconds) < 1e-3)
  }
})

test('EP6 stride-locked walk and run speeds match 1.72 m scaled authoring constants', () => {
  const k = resolveSylviaFullScale()
  assert.ok(Math.abs(EP6_WALK_SPEED - 0.88 * k) < 1e-9)
  assert.ok(Math.abs(EP6_RUN_SPEED - 1.32 * k * 1.5) < 1e-9)
  assert.ok(EP6_WALK_SPEED > 1.26 && EP6_WALK_SPEED < 1.27)
  assert.ok(EP6_RUN_SPEED > 2.84 && EP6_RUN_SPEED < 2.86)
})
