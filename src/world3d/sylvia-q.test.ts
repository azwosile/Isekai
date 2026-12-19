import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveQSylviaAoMask } from './print-fx.ts'
import {
  SYLVIA_Q_CLIPS,
  SYLVIA_Q_SPECS,
  createQMotionMachineState,
  isQSpringBoneClipDriven,
  resetQMotionMachineState,
  stepQSylviaMotionState,
} from './sylvia-q.ts'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const Q_GLB_PATH = path.join(REPO_ROOT, 'public', 'assets', 'models', SYLVIA_Q_SPECS.filename)

interface GlbJson {
  extensionsUsed?: string[]
  extensionsRequired?: string[]
  nodes?: { name?: string; mesh?: number }[]
  meshes?: {
    name?: string
    primitives: {
      attributes: Record<string, number>
      indices?: number
      material?: number
      targets?: unknown[]
    }[]
  }[]
  materials?: { name?: string }[]
  images?: { name?: string; mimeType?: string; bufferView?: number }[]
  skins?: { joints?: number[] }[]
  accessors?: {
    bufferView?: number
    byteOffset?: number
    componentType: number
    count: number
    type: string
    normalized?: boolean
    max?: number[]
  }[]
  bufferViews?: { byteOffset?: number; byteLength: number }[]
  animations?: {
    name?: string
    channels: { sampler: number; target: { node?: number; path: string } }[]
    samplers: { input: number; output: number }[]
  }[]
}

function parseQGlb(): { buf: Buffer; gltf: GlbJson; bin: Buffer } {
  const buf = fs.readFileSync(Q_GLB_PATH)
  assert.equal(buf.toString('ascii', 0, 4), 'glTF')
  assert.equal(buf.readUInt32LE(4), 2)
  assert.equal(buf.readUInt32LE(8), buf.length)
  const jsonLen = buf.readUInt32LE(12)
  assert.equal(buf.toString('ascii', 16, 20), 'JSON')
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as GlbJson
  const binOff = 20 + jsonLen
  const binLen = buf.readUInt32LE(binOff)
  assert.equal(buf.toString('ascii', binOff + 4, binOff + 8), 'BIN\0')
  const bin = buf.subarray(binOff + 8, binOff + 8 + binLen)
  return { buf, gltf, bin }
}

test('staged sylvia-q-ep4-web.glb meets Web size budget, core glTF 2.0 + EXT_texture_webp, 56 bones, and 3 meshes', () => {
  assert.equal(fs.existsSync(Q_GLB_PATH), true, 'missing sylvia-q-ep4-web.glb')
  const { buf, gltf } = parseQGlb()
  assert.equal(buf.length, SYLVIA_Q_SPECS.bytes)
  assert.ok(buf.length <= SYLVIA_Q_SPECS.maxBytes, `GLB ${buf.length} exceeds 5.5 MB budget`)

  assert.deepEqual(gltf.extensionsRequired, ['EXT_texture_webp'])
  assert.ok(!(gltf.extensionsUsed ?? []).includes('KHR_draco_mesh_compression'))
  assert.ok(!(gltf.extensionsUsed ?? []).includes('EXT_meshopt_compression'))

  const joints = gltf.skins?.[0]?.joints ?? []
  assert.equal(joints.length, SYLVIA_Q_SPECS.bones)
  const jointNames = new Set(joints.map((j) => gltf.nodes?.[j]?.name ?? ''))
  for (const twist of [
    'ThighTwist_L',
    'ThighTwist_R',
    'ShinTwist_L',
    'ShinTwist_R',
    'UpperArmTwist_L',
    'UpperArmTwist_R',
    'ForearmTwist_L',
    'ForearmTwist_R',
  ]) {
    assert.ok(jointNames.has(twist), `missing twist bone ${twist}`)
  }

  const meshes = gltf.meshes ?? []
  assert.equal(meshes.length, 3)
  assert.deepEqual(
    meshes.map((m) => m.name),
    [...SYLVIA_Q_SPECS.meshNames],
  )
  let totalTris = 0
  for (const m of meshes) {
    const prim = m.primitives[0]!
    assert.equal(prim.targets?.length ?? 0, 0, `${m.name} should have baked shape keys (0 morph targets)`)
    const uvAcc = gltf.accessors?.[prim.attributes.TEXCOORD_0!]
    const wAcc = gltf.accessors?.[prim.attributes.WEIGHTS_0!]
    assert.equal(uvAcc?.componentType, 5123)
    assert.equal(uvAcc?.normalized, true)
    assert.equal(wAcc?.componentType, 5121)
    assert.equal(wAcc?.normalized, true)
    const idxCount = prim.indices !== undefined ? (gltf.accessors?.[prim.indices]?.count ?? 0) : 0
    totalTris += idxCount / 3
    const matName = prim.material !== undefined ? (gltf.materials?.[prim.material]?.name ?? '') : ''
    const expectedAo = m.name === 'Sylvia Head' ? 0.0 : m.name === 'Sylvia Body' ? 0.08 : 0.25
    assert.equal(resolveQSylviaAoMask(m.name ?? '', matName), expectedAo)
  }
  assert.equal(totalTris, SYLVIA_Q_SPECS.triangles.total)

  const images = gltf.images ?? []
  assert.equal(images.length, 3)
  for (const im of images) {
    assert.equal(im.mimeType, 'image/webp')
  }
})

test('staged sylvia-q-ep4-web.glb embeds all 9 multi-frame Q_* clips with real varying bone curves', () => {
  const { gltf, bin } = parseQGlb()
  const anims = new Map((gltf.animations ?? []).map((a) => [a.name, a]))
  assert.equal(anims.size, SYLVIA_Q_CLIPS.length)

  for (const spec of SYLVIA_Q_CLIPS) {
    const anim = anims.get(spec.clipName)
    assert.ok(anim, `missing clip ${spec.clipName}`)
    let maxDuration = 0
    let maxKeyframes = 0
    let varyingChannels = 0

    for (const ch of anim.channels) {
      const samp = anim.samplers[ch.sampler]!
      const inAcc = gltf.accessors?.[samp.input]
      const outAcc = gltf.accessors?.[samp.output]
      assert.ok(inAcc && outAcc)
      maxKeyframes = Math.max(maxKeyframes, inAcc.count)
      if (inAcc.max?.[0] !== undefined) maxDuration = Math.max(maxDuration, inAcc.max[0])

      if (outAcc.count > 1 && outAcc.bufferView !== undefined) {
        const bv = gltf.bufferViews![outAcc.bufferView]!
        const comps = outAcc.type === 'VEC4' ? 4 : outAcc.type === 'VEC3' ? 3 : outAcc.type === 'VEC2' ? 2 : 1
        const baseOff = (bv.byteOffset ?? 0) + (outAcc.byteOffset ?? 0)
        let varies = false
        for (let k = 1; k < outAcc.count && !varies; k++) {
          for (let c = 0; c < comps; c++) {
            const v0 = bin.readFloatLE(baseOff + c * 4)
            const vk = bin.readFloatLE(baseOff + (k * comps + c) * 4)
            if (Math.abs(vk - v0) > 1e-4) {
              varies = true
              break
            }
          }
        }
        if (varies) varyingChannels++
      }
    }

    assert.ok(maxKeyframes >= 17, `${spec.clipName} collapsed to ${maxKeyframes} keyframes`)
    assert.ok(Math.abs(maxDuration - spec.duration) < 0.02, `${spec.clipName} duration ${maxDuration} != ${spec.duration}`)
    assert.ok(varyingChannels >= 9, `${spec.clipName} only has ${varyingChannels} varying channels`)
  }
})

test('isQSpringBoneClipDriven separates clip-animated Hair/Ribbon chains from Curl/Hair_C', () => {
  assert.equal(isQSpringBoneClipDriven('Walk', 'Hair1_L'), true)
  assert.equal(isQSpringBoneClipDriven('Run', 'Ribbon3_R'), true)
  assert.equal(isQSpringBoneClipDriven('Idle', 'Curl1'), false)
  assert.equal(isQSpringBoneClipDriven('Run', 'Hair2_C'), false)
  assert.equal(isQSpringBoneClipDriven('Jump', 'Hair1_L'), false)
  assert.equal(isQSpringBoneClipDriven('TurnL', 'Ribbon2_L'), false)
  assert.equal(isQSpringBoneClipDriven('Interact', 'Hair2_L'), true)
  assert.equal(isQSpringBoneClipDriven('Interact', 'Hair2_R'), false)
})

test('stepQSylviaMotionState covers all 9 transitions: Idle/Start/Walk/Run/Stop/TurnL/TurnR/Jump/Interact', () => {
  const m = createQMotionMachineState()
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.016,
      hasMoveInput: false,
      shiftHeld: false,
      horizSpeed: 0,
      yawDelta: 0,
      airborneJump: false,
      interactActive: false,
    }),
    'Idle',
  )

  // Idle -> Start -> Walk -> Run (Shift) -> Stop -> Idle
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.016,
      hasMoveInput: true,
      shiftHeld: false,
      horizSpeed: 0.15,
      yawDelta: 0.05,
      airborneJump: false,
      interactActive: false,
    }),
    'Start',
  )
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.25,
      hasMoveInput: true,
      shiftHeld: false,
      horizSpeed: 0.68,
      yawDelta: 0.02,
      airborneJump: false,
      interactActive: false,
    }),
    'Walk',
  )
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.016,
      hasMoveInput: true,
      shiftHeld: true,
      horizSpeed: 1.12,
      yawDelta: 0.01,
      airborneJump: false,
      interactActive: false,
    }),
    'Run',
  )
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.016,
      hasMoveInput: false,
      shiftHeld: false,
      horizSpeed: 0.6,
      yawDelta: 0,
      airborneJump: false,
      interactActive: false,
    }),
    'Stop',
  )
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.4,
      hasMoveInput: false,
      shiftHeld: false,
      horizSpeed: 0.02,
      yawDelta: 0,
      airborneJump: false,
      interactActive: false,
    }),
    'Idle',
  )

  // Large left & right pivots -> TurnL / TurnR
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.016,
      hasMoveInput: true,
      shiftHeld: false,
      horizSpeed: 0.1,
      yawDelta: 1.6,
      airborneJump: false,
      interactActive: false,
    }),
    'TurnL',
  )
  resetQMotionMachineState(m)
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.016,
      hasMoveInput: true,
      shiftHeld: false,
      horizSpeed: 0.1,
      yawDelta: -1.6,
      airborneJump: false,
      interactActive: false,
    }),
    'TurnR',
  )

  // Jump & Interact immediate overrides
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.016,
      hasMoveInput: true,
      shiftHeld: true,
      horizSpeed: 1.1,
      yawDelta: 0,
      airborneJump: true,
      interactActive: false,
    }),
    'Jump',
  )
  assert.equal(
    stepQSylviaMotionState(m, {
      dt: 0.016,
      hasMoveInput: false,
      shiftHeld: false,
      horizSpeed: 0,
      yawDelta: 0,
      airborneJump: false,
      interactActive: true,
    }),
    'Interact',
  )
})
