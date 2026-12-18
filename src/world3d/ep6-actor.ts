import * as T from 'three'
import { ACTOR_SHADOW_LAYER } from '../../experiments/modern-room/roomLight.ts'
import {
  SYLVIA_FULL_SPECS,
  getSylviaFullModelUrl,
  loadSylviaFull,
  resolveSylviaFullScale,
  type SylviaFaceValues,
  type SylviaFullAvatar,
  type SylviaFullTier,
  type SylviaTideLighting,
} from './sylvia-full.ts'

export interface Ep6ExpressionPreset {
  readonly id: string
  readonly label: string
  readonly face: SylviaFaceValues
}

export const EP6_EXPRESSION_PRESETS: readonly Ep6ExpressionPreset[] = [
  { id: 'default', label: '默认', face: {} },
  { id: 'smile', label: '微笑', face: { smile: 0.78 } },
  { id: 'wink', label: '眨眼', face: { smile: 0.65, blinkR: 1 } },
  { id: 'happy', label: '欢笑', face: { happy: 0.92 } },
  { id: 'surprise', label: '惊讶', face: { surprise: 0.85, up: 0.55 } },
  { id: 'serious', label: '认真', face: { serious: 0.82 } },
  { id: 'sad', label: '委屈', face: { sad: 0.82 } },
]

export interface Ep6RoamingActor {
  readonly tier: SylviaFullTier
  readonly root: T.Group
  readonly avatar: SylviaFullAvatar
  readonly footShadow: T.Mesh
  readonly triangles: number
  readonly update: (walkPhase: number, moveWeight: number, clock: number, dt: number, yawRate: number) => void
  readonly setWave: (active: boolean) => void
  readonly isWaving: () => boolean
  readonly isWaveActive: () => boolean
  readonly setExpression: (id: string) => void
  readonly getExpression: () => string
  readonly setQuality: (q: 0 | 1 | 2) => void
  readonly dispose: () => void
}

interface BoneBinding {
  readonly bone: T.Bone
  readonly invParent: T.Quaternion
}

interface SpringEntry {
  readonly binding: BoneBinding
  x: number
  v: number
  readonly side: number
  readonly train: boolean
  readonly seed: number
}

interface SideRig {
  readonly dir: 1 | -1
  readonly upperArm: BoneBinding | null
  readonly forearm: BoneBinding | null
  readonly hand: BoneBinding | null
  readonly fingers1: readonly BoneBinding[]
  readonly fingers2: readonly BoneBinding[]
  readonly thigh: BoneBinding | null
  readonly shin: BoneBinding | null
  readonly foot: BoneBinding | null
  readonly skirtFront: BoneBinding | null
  readonly skirtBack: BoneBinding | null
}

/**
 * Loads EP6 full-size Sylvia (`sylvia-full-{low,high}.glb`, Meshopt) via `src/world3d/sylvia-full.ts`
 * and equips her with procedural walking articulation, foot grounding, hair/ribbon spring physics,
 * `Wave` clip blending, and 7 expression presets over 13 morph targets.
 */
export async function createEp6RoamingActor(
  tier: SylviaFullTier,
  baseUrl: string,
  tide: SylviaTideLighting,
): Promise<Ep6RoamingActor> {
  const url = getSylviaFullModelUrl(tier, baseUrl)
  const avatar = await loadSylviaFull(url, tide)
  const meshRoot = avatar.root

  const root = new T.Group()
  root.name = `Sylvia_EP6_${tier}`
  meshRoot.scale.setScalar(resolveSylviaFullScale(SYLVIA_FULL_SPECS.defaultLifeSizeMeters))
  root.add(meshRoot)

  // Put ONLY the skinned character meshes on ACTOR_SHADOW_LAYER so the 512^2 dynamic actor
  // shadow pass renders 0 static room triangles and excludes the ground contact-shadow decal.
  for (const part of avatar.parts) {
    part.layers.enable(ACTOR_SHADOW_LAYER)
  }

  // Soft dual-foot contact shadow matching WhiteTide floor palette
  const shadowGeo = new T.PlaneGeometry(0.74, 0.44)
  const shadowMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader:
      'varying vec2 st; void main(){ st = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'varying vec2 st; void main(){ vec2 p = st - 0.5; p.x = abs(p.x) - 0.18; float a = exp(-dot(p * p, vec2(69.0, 13.0))); gl_FragColor = vec4(0.088, 0.062, 0.15, 0.52 * a); }',
  })
  const footShadow = new T.Mesh(shadowGeo, shadowMat)
  footShadow.rotation.x = -Math.PI / 2
  footShadow.position.y = 0.004
  root.add(footShadow)

  const bones = new Map<string, T.Bone>()
  const restBones: { bone: T.Bone; rest: T.Quaternion }[] = []
  meshRoot.traverse((obj) => {
    if (obj instanceof T.Bone) {
      bones.set(obj.name.replaceAll('.', ''), obj)
      restBones.push({ bone: obj, rest: obj.quaternion.clone() })
    }
  })
  meshRoot.updateMatrixWorld(true)

  const bindings = new Map<string, BoneBinding>()
  for (const [name, bone] of bones) {
    const parent = bone.parent
    bindings.set(name, {
      bone,
      invParent: parent ? parent.getWorldQuaternion(new T.Quaternion()).invert() : new T.Quaternion(),
    })
  }

  const getBind = (name: string): BoneBinding | null => bindings.get(name) ?? null

  // Pre-cache all articulated rig bindings once (zero per-frame template strings or Map lookups!)
  const sideRigs: readonly SideRig[] = (
    [
      ['L', 1],
      ['R', -1],
    ] as const
  ).map(([side, dir]) => {
    const fingers1: BoneBinding[] = []
    const fingers2: BoneBinding[] = []
    for (const finger of ['Index', 'Ring', 'Middle', 'Little'] as const) {
      const f1 = getBind(`${finger}1${side}`)
      const f2 = getBind(`${finger}2${side}`)
      if (f1) fingers1.push(f1)
      if (f2) fingers2.push(f2)
    }
    return {
      dir,
      upperArm: getBind(`UpperArm${side}`),
      forearm: getBind(`Forearm${side}`),
      hand: getBind(`Hand${side}`),
      fingers1,
      fingers2,
      thigh: getBind(`Thigh${side}`),
      shin: getBind(`Shin${side}`),
      foot: getBind(`Foot${side}`),
      skirtFront: getBind(`SkirtFront${side}`),
      skirtBack: getBind(`SkirtBack${side}`),
    }
  })
  const chestBind = getBind('Chest')
  const headBind = getBind('Head')

  const springs: SpringEntry[] = []
  for (const [name, binding] of bindings) {
    if (/^(Hair|Locks|Train|Bow)/.test(name)) {
      springs.push({
        binding,
        x: 0,
        v: 0,
        side: name.endsWith('L') ? 1 : -1,
        train: name.startsWith('Train') || name.startsWith('Bow'),
        seed: name.charCodeAt(Math.max(0, name.length - 2)),
      })
    }
  }

  const footProbes: { bone: T.Bone; local: T.Vector3 }[] = []
  for (const side of ['L', 'R'] as const) {
    for (const [partName, zOff] of [
      ['Foot', -0.05],
      ['Toe', 0.047],
    ] as const) {
      const bone = bones.get(`${partName}${side}`)
      if (!bone) continue
      const probe = new T.Vector3(side === 'L' ? 0.094 : -0.094, 0, zOff)
      footProbes.push({
        bone,
        local: bone.worldToLocal(meshRoot.localToWorld(probe)),
      })
    }
  }

  const tmpQuat = new T.Quaternion()
  const tmpAxis = new T.Vector3()
  const tmpVec = new T.Vector3()
  const invRootMat = new T.Matrix4()

  function rotateBinding(b: BoneBinding | null, ax: number, ay: number, az: number, angle: number): void {
    if (!b) return
    tmpQuat.setFromAxisAngle(tmpAxis.set(ax, ay, az).applyQuaternion(b.invParent), angle)
    b.bone.quaternion.premultiply(tmpQuat)
  }

  let waveBlend = 0
  let waveTarget = 0
  let exprId = 'default'
  let exprFace: SylviaFaceValues = {}
  const faceBuf: SylviaFaceValues = {}

  function applyFace(blink: number, breath: number): void {
    if (exprId === 'default') {
      faceBuf.blinkL = blink
      faceBuf.blinkR = Math.max(blink, waveBlend * waveBlend)
      faceBuf.smile = 0.22 + 0.17 * breath + 0.53 * waveBlend
      faceBuf.happy = 0
      faceBuf.sad = 0
      faceBuf.serious = 0
      faceBuf.surprise = 0
      faceBuf.up = 0
      faceBuf.aa = 0
      faceBuf.ih = 0
      faceBuf.ou = 0
      faceBuf.ee = 0
      faceBuf.oh = 0
    } else {
      faceBuf.smile = exprFace.smile ?? 0
      faceBuf.happy = exprFace.happy ?? 0
      faceBuf.sad = exprFace.sad ?? 0
      faceBuf.serious = exprFace.serious ?? 0
      faceBuf.surprise = exprFace.surprise ?? 0
      faceBuf.aa = exprFace.aa ?? 0
      faceBuf.ih = exprFace.ih ?? 0
      faceBuf.ou = exprFace.ou ?? 0
      faceBuf.ee = exprFace.ee ?? 0
      faceBuf.oh = exprFace.oh ?? 0
      faceBuf.up = exprFace.up ?? 0
      faceBuf.blinkL = Math.max(blink, exprFace.blinkL ?? 0)
      faceBuf.blinkR = Math.max(blink, exprFace.blinkR ?? 0, waveBlend * waveBlend)
    }
    faceBuf.lookX = waveBlend * -0.1
    faceBuf.lookZ = 0
    avatar.face(faceBuf)
  }

  function update(walkPhase: number, moveWeight: number, clock: number, dt: number, yawRate: number): void {
    waveBlend = T.MathUtils.damp(waveBlend, waveTarget * (1 - moveWeight), 8, dt)
    for (let i = 0; i < restBones.length; i++) {
      const item = restBones[i]!
      item.bone.quaternion.copy(item.rest)
    }
    if (waveBlend > 0.001) {
      avatar.pose(waveBlend, true)
    }

    const s = Math.sin(walkPhase)
    const breath = Math.sin(clock * 2.3)
    const c = Math.cos(walkPhase)
    const waveHandOsc = 0.085 * waveBlend * Math.sin(clock * 5)

    for (let i = 0; i < sideRigs.length; i++) {
      const rig = sideRigs[i]!
      const dir = rig.dir
      const swing = s * dir * moveWeight
      const relax = (1 - waveBlend) * dir
      rotateBinding(rig.upperArm, 0, 0, 1, -relax * (0.16 + 0.012 * breath))
      rotateBinding(rig.forearm, 0, 0, 1, -relax * 0.03)
      rotateBinding(rig.hand, 0, 0, 1, -relax * 0.152 + waveHandOsc)
      rotateBinding(rig.hand, 0, 1, 0, -relax * 0.29)
      for (let f = 0; f < rig.fingers1.length; f++) {
        rotateBinding(rig.fingers1[f]!, 0, 0, 1, -relax * 0.135)
      }
      for (let f = 0; f < rig.fingers2.length; f++) {
        rotateBinding(rig.fingers2[f]!, 0, 0, 1, -relax * 0.15)
      }
      if (moveWeight > 0.0005 || waveBlend < 0.999) {
        rotateBinding(rig.upperArm, 1, 0, 0, 0.295 * swing)
        rotateBinding(rig.forearm, 1, 0, 0, (-0.21 + 0.095 * swing) * (1 - waveBlend))
      }
      if (moveWeight > 0.0005) {
        rotateBinding(rig.thigh, 1, 0, 0, -0.421 * swing - 0.09 * moveWeight)
        rotateBinding(rig.shin, 1, 0, 0, 0.56 * Math.max(0, -dir * c) * moveWeight + 0.075 * moveWeight)
        rotateBinding(rig.foot, 1, 0, 0, 0.25 * swing - 0.1 * moveWeight)
        rotateBinding(rig.skirtFront, 1, 0, 0, -0.49 * Math.max(0, swing))
        rotateBinding(rig.skirtBack, 1, 0, 0, 0.33 * Math.max(0, -swing))
      }
    }

    if (moveWeight > 0.0005) {
      rotateBinding(chestBind, 0, 1, 0, 0.085 * moveWeight * s)
    }
    rotateBinding(headBind, 0, 0, 1, 0.023 * breath)

    meshRoot.position.y = 0
    if (moveWeight > 0.001) {
      root.updateWorldMatrix(true, true)
      invRootMat.copy(root.matrixWorld).invert()
      let minFootY = Infinity
      for (let i = 0; i < footProbes.length; i++) {
        const probe = footProbes[i]!
        const y = tmpVec.copy(probe.local).applyMatrix4(probe.bone.matrixWorld).applyMatrix4(invRootMat).y
        if (y < minFootY) minFootY = y
      }
      if (Number.isFinite(minFootY)) {
        meshRoot.position.y = -minFootY
      }
    }

    const blink = Math.max(0, 1 - Math.abs((clock % 4.15) - 3.91) / 0.135)
    applyFace(blink, breath)

    for (let i = 0; i < springs.length; i++) {
      const st = springs[i]!
      const target =
        (st.train ? 0.12 : 0.067) * moveWeight +
        0.018 * Math.sin(clock * 2.2 + st.seed) +
        0.035 * s * st.side * moveWeight +
        yawRate * 0.09 * st.side
      const stiff = st.train ? 42 : 65
      const damp = st.train ? 9 : 12
      for (let rem = dt; rem > 0; rem -= 0.012) {
        const step = Math.min(0.012, rem)
        st.v += ((target - st.x) * stiff - st.v * damp) * step
        st.x = T.MathUtils.clamp(st.x + st.v * step, -0.17, 0.2)
      }
      rotateBinding(st.binding, 1, 0, 0, st.x)
    }
  }

  return {
    tier,
    root,
    avatar,
    footShadow,
    triangles: SYLVIA_FULL_SPECS.tiers[tier].triangles,
    update,
    setWave(active: boolean) {
      waveTarget = active ? 1 : 0
    },
    isWaving() {
      return waveTarget > 0.5
    },
    isWaveActive() {
      return waveTarget > 0.5 || waveBlend > 0.02
    },
    setExpression(id: string) {
      const preset = EP6_EXPRESSION_PRESETS.find((p) => p.id === id)
      exprId = preset ? preset.id : 'default'
      exprFace = preset ? preset.face : {}
    },
    getExpression() {
      return exprId
    },
    setQuality(q: 0 | 1 | 2) {
      avatar.setQuality(q)
    },
    dispose() {
      avatar.dispose()
      shadowGeo.dispose()
      shadowMat.dispose()
    },
  }
}
