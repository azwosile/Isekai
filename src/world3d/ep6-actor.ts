import * as T from 'three'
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
  readonly dispose: () => void
}

interface SpringState {
  x: number
  v: number
  readonly side: number
  readonly train: boolean
  readonly seed: number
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
  const restQuat = new Map<T.Bone, T.Quaternion>()
  meshRoot.traverse((obj) => {
    if (obj instanceof T.Bone) {
      bones.set(obj.name.replaceAll('.', ''), obj)
      restQuat.set(obj, obj.quaternion.clone())
    }
  })
  meshRoot.updateMatrixWorld(true)

  const invParentWorld = new Map<T.Bone, T.Quaternion>()
  for (const bone of bones.values()) {
    const parent = bone.parent
    invParentWorld.set(
      bone,
      parent ? parent.getWorldQuaternion(new T.Quaternion()).invert() : new T.Quaternion(),
    )
  }

  const springs = new Map<string, SpringState>()
  for (const name of bones.keys()) {
    if (/^(Hair|Locks|Train|Bow)/.test(name)) {
      springs.set(name, {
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

  function rotateBone(name: string, ax: number, ay: number, az: number, angle: number): void {
    const bone = bones.get(name)
    const invP = bone ? invParentWorld.get(bone) : undefined
    if (!bone || !invP) return
    tmpQuat.setFromAxisAngle(tmpAxis.set(ax, ay, az).applyQuaternion(invP), angle)
    bone.quaternion.premultiply(tmpQuat)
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
    for (const [bone, q] of restQuat) {
      bone.quaternion.copy(q)
    }
    if (waveBlend > 0.001) {
      avatar.pose(waveBlend)
    }

    const s = Math.sin(walkPhase)
    const breath = Math.sin(clock * 2.3)
    const c = Math.cos(walkPhase)

    for (const [side, dir] of [
      ['L', 1],
      ['R', -1],
    ] as const) {
      const swing = s * dir * moveWeight
      const relax = (1 - waveBlend) * dir
      rotateBone(`UpperArm${side}`, 0, 0, 1, -relax * (0.16 + 0.012 * breath))
      rotateBone(`Forearm${side}`, 0, 0, 1, -relax * 0.03)
      rotateBone(
        `Hand${side}`,
        0,
        0,
        1,
        -relax * 0.152 + 0.085 * waveBlend * Math.sin(clock * 5),
      )
      rotateBone(`Hand${side}`, 0, 1, 0, -relax * 0.29)
      for (const finger of ['Index', 'Ring', 'Middle', 'Little'] as const) {
        rotateBone(`${finger}1${side}`, 0, 0, 1, -relax * 0.135)
        rotateBone(`${finger}2${side}`, 0, 0, 1, -relax * 0.15)
      }
      rotateBone(`UpperArm${side}`, 1, 0, 0, 0.295 * swing)
      rotateBone(`Forearm${side}`, 1, 0, 0, (-0.21 + 0.095 * swing) * (1 - waveBlend))
      rotateBone(`Thigh${side}`, 1, 0, 0, -0.421 * swing - 0.09 * moveWeight)
      rotateBone(`Shin${side}`, 1, 0, 0, 0.56 * Math.max(0, -dir * c) * moveWeight + 0.075 * moveWeight)
      rotateBone(`Foot${side}`, 1, 0, 0, 0.25 * swing - 0.1 * moveWeight)
      rotateBone(`SkirtFront${side}`, 1, 0, 0, -0.49 * Math.max(0, swing))
      rotateBone(`SkirtBack${side}`, 1, 0, 0, 0.33 * Math.max(0, -swing))
    }

    rotateBone('Chest', 0, 1, 0, 0.085 * moveWeight * s)
    rotateBone('Head', 0, 0, 1, 0.023 * breath)

    meshRoot.position.y = 0
    if (moveWeight > 0.001) {
      root.updateWorldMatrix(true, true)
      invRootMat.copy(root.matrixWorld).invert()
      let minFootY = Infinity
      for (const probe of footProbes) {
        const y = tmpVec.copy(probe.local).applyMatrix4(probe.bone.matrixWorld).applyMatrix4(invRootMat).y
        if (y < minFootY) minFootY = y
      }
      if (Number.isFinite(minFootY)) {
        meshRoot.position.y = -minFootY
      }
    }

    const blink = Math.max(0, 1 - Math.abs((clock % 4.15) - 3.91) / 0.135)
    applyFace(blink, breath)

    for (const [name, st] of springs) {
      const target =
        (st.train ? 0.12 : 0.067) * moveWeight +
        0.018 * Math.sin(clock * 2.2 + st.seed) +
        0.035 * s * st.side * moveWeight +
        yawRate * 0.09 * st.side
      for (let rem = dt; rem > 0; rem -= 0.012) {
        const step = Math.min(0.012, rem)
        const stiff = st.train ? 42 : 65
        const damp = st.train ? 9 : 12
        st.v += ((target - st.x) * stiff - st.v * damp) * step
        st.x = T.MathUtils.clamp(st.x + st.v * step, -0.17, 0.2)
      }
      rotateBone(name, 1, 0, 0, st.x)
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
    dispose() {
      avatar.dispose()
      shadowGeo.dispose()
      shadowMat.dispose()
    },
  }
}
