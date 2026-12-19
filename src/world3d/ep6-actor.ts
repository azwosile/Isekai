import * as T from 'three'
import { ACTOR_SHADOW_LAYER } from '../../experiments/modern-room/roomLight.ts'
import { PRESERVE_AO_NORMAL_BLEND } from './gpu-ao.ts'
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

const EP6_SCALE = resolveSylviaFullScale(SYLVIA_FULL_SPECS.defaultLifeSizeMeters)
/** Stride-locked natural walking speed at 1.72 m scale (~1.266 m/s). */
export const EP6_WALK_SPEED = SYLVIA_FULL_SPECS.walkStrideRawMeters * EP6_SCALE
/** Stride-locked jogging speed at 1.72 m scale (~2.848 m/s). */
export const EP6_RUN_SPEED = SYLVIA_FULL_SPECS.runStrideRawMeters * EP6_SCALE * 1.5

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
  readonly update: (
    distance: number,
    moveWeight: number,
    runBlend: number,
    clock: number,
    dt: number,
    yawRate: number,
  ) => void
  readonly resetLocomotion: () => void
  readonly getPhase: () => number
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
  readonly postState: PostBlendBoneState
  x: number
  v: number
  readonly side: number
  readonly train: boolean
  readonly seed: number
}

interface PostBlendBoneState {
  readonly bone: T.Bone
  readonly mixerQuat: T.Quaternion
  dirty: boolean
}

/**
 * Loads EP6 full-size Sylvia (`sylvia-full-{low,high}.glb`, Meshopt) via `src/world3d/sylvia-full.ts`
 * and equips her with synchronized 3-track locomotion (`Rest` + `Walk_Test` + `Run_Test`),
 * stride-locked phase advancement, lossless 15-bone `Wave` post-blend, turn/start-stop incremental
 * hair & ribbon spring physics (without double-driving clip-baked bounce), flight-attenuated foot
 * grounding, and 7 expression presets over 13 morph targets.
 */
export async function createEp6RoamingActor(
  tier: SylviaFullTier,
  baseUrl: string,
  tide: SylviaTideLighting,
  resolveAsset: (url: string) => string = url => url,
): Promise<Ep6RoamingActor> {
  const url = getSylviaFullModelUrl(tier, baseUrl)
  const avatar = await loadSylviaFull(resolveAsset(url), tide)
  const meshRoot = avatar.root

  const root = new T.Group()
  root.name = `Sylvia_EP6_${tier}`
  meshRoot.scale.setScalar(EP6_SCALE)
  root.add(meshRoot)

  // Put ONLY the skinned character meshes on ACTOR_SHADOW_LAYER so the 512^2 dynamic actor
  // shadow pass renders 0 static room triangles and excludes the ground contact-shadow decal.
  for (const part of avatar.parts) {
    part.layers.enable(ACTOR_SHADOW_LAYER)
  }

  // Soft dual-foot contact shadow matching WhiteTide floor palette (preserves rt.a AO mask!)
  const shadowGeo = new T.PlaneGeometry(0.74, 0.44)
  const shadowMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...PRESERVE_AO_NORMAL_BLEND,
    vertexShader:
      'varying vec2 st; void main(){ st = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'varying vec2 st; void main(){ vec2 p = st - 0.5; p.x = abs(p.x) - 0.18; float a = exp(-dot(p * p, vec2(69.0, 13.0))); gl_FragColor = vec4(0.088, 0.062, 0.15, 0.52 * a); }',
  })
  const footShadow = new T.Mesh(shadowGeo, shadowMat)
  footShadow.rotation.x = -Math.PI / 2
  footShadow.position.y = 0.004
  root.add(footShadow)

  // 1. Capture pure glTF bind pose (quaternions + Hips position) before evaluating Wave peak
  const bones = new Map<string, T.Bone>()
  const bindQuats = new Map<T.Bone, T.Quaternion>()
  meshRoot.traverse((obj) => {
    if (obj instanceof T.Bone) {
      bones.set(obj.name.replaceAll('.', ''), obj)
      bindQuats.set(obj, obj.quaternion.clone())
    }
  })
  const hipsBone = bones.get('Hips') ?? null
  const restHipsPos = hipsBone ? hipsBone.position.clone() : new T.Vector3()

  // 2. Sample 15-bone Wave peak pose once, then reset all bones to bind pose and stop Wave action
  // so Wave never fights the 3-track Rest/Walk/Run mixer or pulls non-Wave bones toward T-pose.
  const waveTargets: { bone: T.Bone; peak: T.Quaternion }[] = []
  if (avatar.clip) {
    const waveBoneKeys = new Set(
      avatar.clip.tracks.map((tr) => tr.name.replace(/\.(quaternion|position|scale)$/, '').replaceAll('.', '')),
    )
    avatar.pose(1, true)
    for (const key of waveBoneKeys) {
      const bone = bones.get(key)
      if (bone) waveTargets.push({ bone, peak: bone.quaternion.clone() })
    }
    if (waveTargets.length === 0) {
      for (const [bone, q] of bindQuats) {
        if (bone.quaternion.angleTo(q) > 1e-4) {
          waveTargets.push({ bone, peak: bone.quaternion.clone() })
        }
      }
    }
    for (const [bone, q] of bindQuats) bone.quaternion.copy(q)
    if (hipsBone) hipsBone.position.copy(restHipsPos)
  }
  avatar.mixer.stopAllAction()

  // 3. Cache world-space parent inverse quaternions & 4 foot/toe probes in pure bind pose
  root.updateMatrixWorld(true)
  const bindings = new Map<string, BoneBinding>()
  for (const [name, bone] of bones) {
    const parent = bone.parent
    bindings.set(name, {
      bone,
      invParent: parent ? parent.getWorldQuaternion(new T.Quaternion()).invert() : new T.Quaternion(),
    })
  }
  const getBind = (name: string): BoneBinding | null => bindings.get(name) ?? null

  const footProbes: { bone: T.Bone; local: T.Vector3 }[] = []
  for (const side of ['L', 'R'] as const) {
    for (const [partName, zOff] of [
      ['Foot', -0.061],
      ['Toe', 0.088],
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

  function rotateBinding(b: BoneBinding | null, ax: number, ay: number, az: number, angle: number): void {
    if (!b) return
    tmpQuat.setFromAxisAngle(tmpAxis.set(ax, ay, az).applyQuaternion(b.invParent), angle)
    b.bone.quaternion.premultiply(tmpQuat)
  }

  // 4. Bake 3 s periodic Rest breathing clip (+ static Hips.position track so all 3 tracks sum to 1.0)
  const idleBuffers = new Map<T.Bone, number[]>()
  for (const [b] of bindQuats) idleBuffers.set(b, [])
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI
    for (const [b, q] of bindQuats) b.quaternion.copy(q)
    const breath = Math.sin(t * 2)
    rotateBinding(getBind('Chest'), 1, 0, 0, 0.017 + 0.009 * breath)
    rotateBinding(getBind('Head'), 0, 0, 1, 0.017 + 0.012 * breath)
    rotateBinding(getBind('Head'), 0, 1, 0, 0.047 * Math.sin(t * 2))
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1
      rotateBinding(getBind(`UpperArm${side}`), 0, 0, 1, -s * (0.166 + 0.014 * breath))
      rotateBinding(getBind(`UpperArm${side}`), 1, 0, 0, 0.095 + 0.014 * breath)
      rotateBinding(getBind(`Forearm${side}`), 0, 0, 1, -s * 0.048)
      rotateBinding(getBind(`Forearm${side}`), 1, 0, 0, -0.232)
      rotateBinding(getBind(`Hand${side}`), 0, 0, 1, -s * 0.155)
      rotateBinding(getBind(`Hand${side}`), 0, 1, 0, -s * 0.5)
      for (const digit of ['Index', 'Middle', 'Ring', 'Little'] as const) {
        rotateBinding(getBind(`${digit}1${side}`), 0, 0, 1, -s * 0.122)
        rotateBinding(getBind(`${digit}2${side}`), 0, 0, 1, -s * 0.167)
      }
      for (let j = 1; j <= 3; j++) {
        rotateBinding(getBind(`Hair${j}${side}`), 1, 0, 0, 0.035 + 0.025 * Math.sin(t * 2 - j * 0.57))
        rotateBinding(getBind(`Train${j}${side}`), 1, 0, 0, 0.032 + 0.021 * Math.sin(t * 2 - j * 0.8))
      }
    }
    for (const [b, arr] of idleBuffers) {
      arr.push(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w)
    }
  }
  for (const [b, q] of bindQuats) b.quaternion.copy(q)

  const restTimes = Array.from({ length: 25 }, (_, i) => i / 8)
  const restTracks: T.KeyframeTrack[] = Array.from(idleBuffers, ([b, v]) => {
    const still = v.every((val, j) => val === v[j % 4])
    return new T.QuaternionKeyframeTrack(
      `${b.name}.quaternion`,
      still ? [0, 3] : restTimes,
      still ? v.slice(0, 8) : v,
    )
  })
  if (hipsBone) {
    restTracks.push(
      new T.VectorKeyframeTrack(
        `${hipsBone.name}.position`,
        [0, 3],
        [restHipsPos.x, restHipsPos.y, restHipsPos.z, restHipsPos.x, restHipsPos.y, restHipsPos.z],
      ),
    )
  }
  const restClip = new T.AnimationClip('Rest', 3, restTracks)
  const idleAction = avatar.mixer.clipAction(restClip)
  idleAction.play()
  idleAction.paused = true

  const walkClip = avatar.clips.find((c) => c.name === SYLVIA_FULL_SPECS.walkClipName)
  const runClip = avatar.clips.find((c) => c.name === SYLVIA_FULL_SPECS.runClipName)
  if (!walkClip || !runClip) {
    throw new Error(
      `Missing EP6 locomotion clips: ${SYLVIA_FULL_SPECS.walkClipName} / ${SYLVIA_FULL_SPECS.runClipName}`,
    )
  }
  const walkAction = avatar.mixer.clipAction(walkClip)
  walkAction.play()
  walkAction.paused = true
  const runAction = avatar.mixer.clipAction(runClip)
  runAction.play()
  runAction.paused = true
  const walkDuration = walkClip.duration || SYLVIA_FULL_SPECS.walkPeriodSeconds
  const runDuration = runClip.duration || SYLVIA_FULL_SPECS.runPeriodSeconds

  // 5. Cache 18 spring bones (Hair1-3, Locks1-2, Train1-3, Bow L/R), Hand.L, and post-blend
  // state guards so Three.js PropertyMixer's constant-track dirty optimization never accumulates
  // Wave slerps or incremental spring rotations across frames.
  const postBlendByBone = new Map<T.Bone, PostBlendBoneState>()
  const postBlendStates: PostBlendBoneState[] = []
  const trackPostBlend = (bone: T.Bone): PostBlendBoneState => {
    let entry = postBlendByBone.get(bone)
    if (!entry) {
      entry = { bone, mixerQuat: bone.quaternion.clone(), dirty: false }
      postBlendByBone.set(bone, entry)
      postBlendStates.push(entry)
    }
    return entry
  }

  const wavePostTargets = waveTargets.map((wt) => ({
    bone: wt.bone,
    peak: wt.peak,
    postState: trackPostBlend(wt.bone),
  }))

  const handLBind = getBind('HandL')
  const handLPostState = handLBind ? trackPostBlend(handLBind.bone) : null

  const springs: SpringEntry[] = []
  for (const [name, binding] of bindings) {
    if (/^(Hair|Locks|Train|Bow)/.test(name)) {
      springs.push({
        binding,
        postState: trackPostBlend(binding.bone),
        x: 0,
        v: 0,
        side: name.endsWith('L') ? 1 : -1,
        train: name.startsWith('Train') || name.startsWith('Bow'),
        seed: name.charCodeAt(Math.max(0, name.length - 2)),
      })
    }
  }

  function restorePrePostBlend(): void {
    for (let i = 0; i < postBlendStates.length; i++) {
      const ps = postBlendStates[i]!
      if (ps.dirty) {
        ps.bone.quaternion.copy(ps.mixerQuat)
        ps.dirty = false
      }
    }
  }

  function markPostBlend(ps: PostBlendBoneState): void {
    if (!ps.dirty) {
      ps.mixerQuat.copy(ps.bone.quaternion)
      ps.dirty = true
    }
  }

  let phase = 0.24
  let lastRunBlend = 0
  let prevSpeed = 0
  let waveBlend = 0
  let waveTarget = 0
  let exprId = 'default'
  let exprFace: SylviaFaceValues = {}
  const faceBuf: SylviaFaceValues = {}

  function applyFace(blink: number, breath: number, mix: number, clock: number): void {
    if (exprId === 'default') {
      faceBuf.blinkL = blink
      faceBuf.blinkR = Math.max(blink, waveBlend * waveBlend)
      faceBuf.smile = Math.max(0, 0.28 + 0.08 * breath - 0.12 * mix + 0.5 * waveBlend)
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
    faceBuf.lookX = waveBlend > 0.05 ? waveBlend * -0.1 : 0.065 * Math.sin(clock * 1.5)
    faceBuf.lookZ = 0.035 * (1 - waveBlend)
    avatar.face(faceBuf)
  }

  function resetLocomotion(): void {
    restorePrePostBlend()
    phase = 0.24
    lastRunBlend = 0
    prevSpeed = 0
    for (let i = 0; i < springs.length; i++) {
      springs[i]!.x = 0
      springs[i]!.v = 0
    }
  }

  function update(
    distance: number,
    moveWeight: number,
    runBlend: number,
    clock: number,
    dt: number,
    yawRate: number,
  ): void {
    // Undo previous frame's post-mixer overrides before mixer.update(0) so constant tracks
    // skipped by PropertyMixer.apply() never accumulate Wave or spring rotations!
    restorePrePostBlend()

    const f = T.MathUtils.clamp(moveWeight, 0, 1)
    const mix = T.MathUtils.clamp(runBlend, 0, 1)
    waveBlend = T.MathUtils.damp(waveBlend, waveTarget * (1 - f), 8, dt)

    // Stride-locked phase advancement from actual post-collision displacement (zero foot sliding!)
    if (f < 0.001 && distance < 1e-6) {
      phase = 0.24
    } else {
      const stride =
        EP6_SCALE *
        (SYLVIA_FULL_SPECS.walkStrideRawMeters +
          (SYLVIA_FULL_SPECS.runStrideRawMeters - SYLVIA_FULL_SPECS.walkStrideRawMeters) *
            (mix + lastRunBlend) *
            0.5)
      phase = (phase + distance / stride) % 1
    }
    lastRunBlend = mix

    // 3-track synchronized-phase evaluation (weights strictly sum to 1.0)
    idleAction.time = clock % 3
    idleAction.setEffectiveWeight(1 - f)
    walkAction.time = walkDuration * phase
    walkAction.setEffectiveWeight((1 - mix) * f)
    runAction.time = runDuration * phase
    runAction.setEffectiveWeight(mix * f)
    avatar.mixer.update(0)

    // Lossless 15-bone Wave post-blend over Rest pose
    if (waveBlend > 0.001) {
      for (let i = 0; i < wavePostTargets.length; i++) {
        const wt = wavePostTargets[i]!
        markPostBlend(wt.postState)
        wt.bone.quaternion.slerp(wt.peak, waveBlend)
      }
      if (handLBind && handLPostState) {
        markPostBlend(handLPostState)
        rotateBinding(handLBind, 0, 0, 1, 0.085 * waveBlend * Math.sin(clock * 5))
      }
    }

    // Incremental hair/ribbon spring physics: turning whip + start/stop inertia + idle breeze ONLY
    // (steady-state walk/run secondary motion is already authored inside Walk_Test & Run_Test clips).
    const curSpeed = dt > 1e-4 ? distance / dt : 0
    const accel = T.MathUtils.clamp((curSpeed - prevSpeed) / Math.max(dt, 0.016), -18, 18)
    prevSpeed = curSpeed
    const accelLag = T.MathUtils.clamp(accel * 0.0055, -0.05, 0.06) * (1 - 0.55 * f)
    const clampedYawRate = T.MathUtils.clamp(yawRate, -12, 12)
    for (let i = 0; i < springs.length; i++) {
      const st = springs[i]!
      const target =
        clampedYawRate * (st.train ? 0.045 : 0.032) * st.side +
        accelLag * (st.train ? 1.15 : 0.85) +
        0.015 * Math.sin(clock * 2.2 + st.seed) * (1 - f)
      const stiff = st.train ? 42 : 65
      const damp = st.train ? 9 : 12
      for (let rem = dt; rem > 0; rem -= 0.012) {
        const step = Math.min(0.012, rem)
        st.v += ((target - st.x) * stiff - st.v * damp) * step
        st.x = T.MathUtils.clamp(st.x + st.v * step, -0.14, 0.16)
      }
      if (Math.abs(st.x) > 1e-4) {
        markPostBlend(st.postState)
        rotateBinding(st.binding, 1, 0, 0, st.x)
      }
    }

    // Flight-attenuated foot grounding (skipped in pure steady Walk/Run where clips are sub-mm calibrated)
    meshRoot.position.y = 0
    if (f < 0.99999 || (mix > 0 && mix < 0.99999) || waveBlend > 0.001) {
      root.updateWorldMatrix(true, true)
      let minFootY = Infinity
      for (let i = 0; i < footProbes.length; i++) {
        const probe = footProbes[i]!
        const y = tmpVec.copy(probe.local).applyMatrix4(probe.bone.matrixWorld).y - root.position.y
        if (y < minFootY) minFootY = y
      }
      if (Number.isFinite(minFootY)) {
        const a = phase % 0.5
        const flight = a > 0.375 ? Math.sin((a - 0.375) * 8 * Math.PI) : 0
        meshRoot.position.y = -minFootY * (1 - flight * mix * f)
      }
    }

    const breath = Math.sin(clock * 2.13)
    const blink = Math.max(0, 1 - Math.abs(((clock + 0.66) % 3.64) - 2.04) / 0.111)
    applyFace(blink, breath, mix, clock)
  }

  return {
    tier,
    root,
    avatar,
    footShadow,
    triangles: SYLVIA_FULL_SPECS.tiers[tier].triangles,
    update,
    resetLocomotion,
    getPhase() {
      return phase
    },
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
