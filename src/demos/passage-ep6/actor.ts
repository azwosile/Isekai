import * as T from 'three'
import { loadSylviaFull, resolveSylviaFullScale, type SylviaFullAvatar } from '../../world3d/sylvia-full.ts'
import { PASSAGE_ASSET_URLS, resolvePassageAsset, type PassageAssetResolver } from './assets.ts'
import { escape, flatten, smooth as S, lerp, clamp, arrival } from './passage/paper.ts'
import { knock } from './passage/instant.ts'
import { v } from './passage/workshop.ts'

const { sin, cos, PI } = Math
const DEG = PI / 180
const Q = () => new T.Quaternion()
const wp = (o: T.Object3D) => o.getWorldPosition(v())
const wq = (o: T.Object3D) => o.getWorldQuaternion(Q())
const pulse = (t: number, a: number, d: number) => Math.exp(-(((t - a) / d) ** 2))
const DIGITS = ['Index', 'Middle', 'Ring', 'Little'] as const

export type Side = 'L' | 'R'

export interface FingerBasis {
  flexAxis: T.Vector3
  splayAxis: T.Vector3
}

export interface ThumbBasis {
  adductAxis: T.Vector3
  liftAxis: T.Vector3
  curlAxis: T.Vector3
}

export interface HandRig {
  anatInHandInv: T.Quaternion
  fingers: Record<(typeof DIGITS)[number], FingerBasis>
  thumb: ThumbBasis
}

export interface HandPose {
  /** Desired palm-center / contact target in hero-local metres. */
  target: T.Vector3
  /** Desired unit direction from wrist toward fingertips (hero-local). */
  distal: T.Vector3
  /** Desired unit outward palm normal (hero-local). */
  palm: T.Vector3
  /** Preferred elbow bend pole direction (hero-local). */
  pole: T.Vector3
  /** Cumulative palmar flexion angles (rad) for [Index, Middle, Ring, Little] x [MCP, PIP, DIP]. */
  curl: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]]
  /** MCP splay angles (rad) in palm plane: +toward thumb (radial), -toward pinky (ulnar). */
  spread: [number, number, number, number]
  /** Thumb articulation (rad): [adduct inward across palm, lift toward +palmNormal, mid curl, tip curl]. */
  thumb: [number, number, number, number]
  /** Offset from wrist joint to contact anchor along [distal, palmNormal, radial] in metres. */
  contactOffset: [number, number, number]
}

export interface BoneBindSnapshot {
  readonly b: T.Bone
  readonly q: T.Quaternion
  readonly p: T.Vector3
  readonly inv: T.Quaternion
}

export interface LoadHeroOptions {
  readonly resolveAsset?: PassageAssetResolver
  readonly url?: string
}

export function makeHandPose(
  target: T.Vector3,
  distal: T.Vector3,
  palm: T.Vector3,
  pole: T.Vector3,
  curl: HandPose['curl'],
  spread: HandPose['spread'],
  thumb: HandPose['thumb'],
  contactOffset: [number, number, number] = [0.056, 0.014, 0],
): HandPose {
  return {
    target: target.clone(),
    distal: distal.clone().normalize(),
    palm: palm.clone().normalize(),
    pole: pole.clone().normalize(),
    curl,
    spread,
    thumb,
    contactOffset,
  }
}

export function blendHandPose(a: HandPose, b: HandPose, k: number): HandPose {
  if (k <= 0) return a
  if (k >= 1) return b
  const curl = a.curl.map(
    (row, i) => [lerp(row[0], b.curl[i]![0], k), lerp(row[1], b.curl[i]![1], k), lerp(row[2], b.curl[i]![2], k)] as [number, number, number],
  ) as HandPose['curl']
  return {
    target: a.target.clone().lerp(b.target, k),
    distal: a.distal.clone().lerp(b.distal, k).normalize(),
    palm: a.palm.clone().lerp(b.palm, k).normalize(),
    pole: a.pole.clone().lerp(b.pole, k).normalize(),
    curl,
    spread: [
      lerp(a.spread[0], b.spread[0], k),
      lerp(a.spread[1], b.spread[1], k),
      lerp(a.spread[2], b.spread[2], k),
      lerp(a.spread[3], b.spread[3], k),
    ],
    thumb: [
      lerp(a.thumb[0], b.thumb[0], k),
      lerp(a.thumb[1], b.thumb[1], k),
      lerp(a.thumb[2], b.thumb[2], k),
      lerp(a.thumb[3], b.thumb[3], k),
    ],
    contactOffset: [
      lerp(a.contactOffset[0], b.contactOffset[0], k),
      lerp(a.contactOffset[1], b.contactOffset[1], k),
      lerp(a.contactOffset[2], b.contactOffset[2], k),
    ],
  }
}

/** Wrap a loaded EP6 SylviaFullAvatar with anatomical hand rigs, 2-bone arm IK, and Passage animations. */
export function createHeroFromAvatar(avatar: SylviaFullAvatar) {
  avatar.mixer.stopAllAction()
  avatar.root.scale.setScalar(resolveSylviaFullScale())
  avatar.uniforms.night.value = 0.5
  avatar.uniforms.power.value = 1.005
  avatar.uniforms.sun.value.set(1.04, 1, 0.97)
  avatar.uniforms.sky.value.set(0.87, 0.93, 1.13)
  avatar.uniforms.rim.value = 0.29
  for (const m of avatar.parts) m.layers.enable(2)
  const hero = new T.Group()
  hero.name = 'EP6 / Sylvia'
  hero.add(avatar.root)
  hero.updateMatrixWorld(true)
  const bones = new Map<string, T.Bone>()
  avatar.root.traverse((o) => {
    if (o instanceof T.Bone) bones.set(o.name.replaceAll('.', ''), o)
  })
  const B = (name: string) => {
    const b = bones.get(name)
    if (!b) throw Error('EP6 bone ' + name + ' missing')
    return b
  }
  const binds: BoneBindSnapshot[] = Array.from(bones.values()).map((b) => ({
    b,
    q: b.quaternion.clone(),
    p: b.position.clone(),
    inv: wq(b.parent!).invert(),
  }))
  const rest = new Map(binds.map((a) => [a.b, a]))
  const refX = v(1, 0, 0), refY = v(0, 1, 0), refZ = v(0, 0, 1)

  // Derive exact anatomical hand frames, palmar flexion axes, and thumb axes from the bind pose.
  const handRigs = {} as Record<Side, HandRig>
  for (const side of ['L', 'R'] as const) {
    const hand = B('Hand' + side)
    const hq = wq(hand), hqInv = hq.clone().invert()
    const hp = wp(hand)
    const pIdx = wp(B('Index1' + side)).sub(hp).applyQuaternion(hqInv)
    const pMid = wp(B('Middle1' + side)).sub(hp).applyQuaternion(hqInv)
    const pLit = wp(B('Little1' + side)).sub(hp).applyQuaternion(hqInv)
    const handDistal = pMid.clone().normalize()
    const rawRadial = pIdx.clone().sub(pLit).normalize()
    const handPalm = (
      side === 'L' ? v().crossVectors(handDistal, rawRadial) : v().crossVectors(rawRadial, handDistal)
    ).normalize()
    const handU0 = v().crossVectors(handDistal, handPalm).normalize()
    const handPalmOrth = v().crossVectors(handU0, handDistal).normalize()
    const anatInHand = Q().setFromRotationMatrix(new T.Matrix4().makeBasis(handU0, handDistal, handPalmOrth))
    const anatInHandInv = anatInHand.clone().invert()

    const worldPalm = handPalmOrth.clone().applyQuaternion(hq).normalize()
    const worldRadial = (
      side === 'L' ? v().crossVectors(handPalmOrth, handDistal) : v().crossVectors(handDistal, handPalmOrth)
    )
      .applyQuaternion(hq)
      .normalize()

    const fingers = {} as HandRig['fingers']
    for (const [di, digit] of DIGITS.entries()) {
      const b1 = B(digit + '1' + side), b2 = B(digit + '2' + side)
      const bq = wq(b1), bqInv = bq.clone().invert()
      const fWorldY = wp(b2).sub(wp(b1)).normalize()
      const converge = di * 0.065 * (side === 'L' ? 1 : -1)
      const worldFlex = v().crossVectors(fWorldY, worldPalm).normalize()
      const flexAxis = worldFlex.clone().applyQuaternion(bqInv).addScaledVector(refY, converge).normalize()
      const splayAxis = v().crossVectors(fWorldY, worldRadial).applyQuaternion(bqInv).normalize()
      fingers[digit] = { flexAxis, splayAxis }
    }

    const t1 = B('Thumb1' + side), t2 = B('Thumb2' + side)
    const tqInv = wq(t1).invert()
    const tWorldY = wp(t2).sub(wp(t1)).normalize()
    const worldDistal = handDistal.clone().applyQuaternion(hq).normalize()
    const adductDir = worldRadial.clone().negate().addScaledVector(worldDistal, 0.28).normalize()
    const adductAxis = v().crossVectors(tWorldY, adductDir).applyQuaternion(tqInv).normalize()
    const liftAxis = v().crossVectors(tWorldY, worldPalm).applyQuaternion(tqInv).normalize()
    const curlDir = worldRadial.clone().negate().addScaledVector(worldDistal, -0.35).addScaledVector(worldPalm, -0.85).normalize()
    const curlAxis = v().crossVectors(tWorldY, curlDir).applyQuaternion(tqInv).normalize()

    handRigs[side] = { anatInHandInv, fingers, thumb: { adductAxis, liftAxis, curlAxis } }
  }

  function restoreBind() {
    for (const { b, q, p } of binds) {
      b.quaternion.copy(q)
      b.position.copy(p)
    }
  }

  function rot(name: string, axis: T.Vector3, r: number) {
    const b = B(name)
    b.quaternion.premultiply(Q().setFromAxisAngle(axis.clone().applyQuaternion(rest.get(b)!.inv), r))
  }

  function applyFingers(
    side: Side,
    curl: HandPose['curl'],
    spread: HandPose['spread'],
    thumb: HandPose['thumb'],
    strength: number,
  ) {
    const rig = handRigs[side]
    for (const [i, digit] of DIGITS.entries()) {
      const basis = rig.fingers[digit]
      for (let j = 1; j <= 3; j++) {
        const f = B(digit + j + side)
        const q = rest.get(f)!.q.clone()
        if (j === 1 && Math.abs(spread[i]!) > 1e-4) {
          q.multiply(Q().setFromAxisAngle(basis.splayAxis, spread[i]!))
        }
        const c = curl[i]![j - 1]!
        if (Math.abs(c) > 1e-4) {
          q.multiply(Q().setFromAxisAngle(basis.flexAxis, c))
        }
        f.quaternion.slerp(q, strength)
      }
    }
    const [adduct, lift, curl2, curl3] = thumb
    const t1 = B('Thumb1' + side), t2 = B('Thumb2' + side), t3 = B('Thumb3' + side)
    const q1 = rest.get(t1)!.q.clone()
    if (Math.abs(adduct) > 1e-4) q1.multiply(Q().setFromAxisAngle(rig.thumb.adductAxis, adduct))
    if (Math.abs(lift) > 1e-4) q1.multiply(Q().setFromAxisAngle(rig.thumb.liftAxis, lift))
    t1.quaternion.slerp(q1, strength)
    const q2 = rest.get(t2)!.q.clone()
    if (Math.abs(curl2) > 1e-4) q2.multiply(Q().setFromAxisAngle(rig.thumb.curlAxis, curl2))
    t2.quaternion.slerp(q2, strength)
    const q3 = rest.get(t3)!.q.clone()
    if (Math.abs(curl3) > 1e-4) q3.multiply(Q().setFromAxisAngle(rig.thumb.curlAxis, curl3))
    t3.quaternion.slerp(q3, strength)
  }

  const walk = avatar.clips.find((c) => c.name === 'Walk_Test')!
  const keys = walk.tracks.map((curve) => {
    const idx = curve.name.lastIndexOf('.')
    const b = B(curve.name.slice(0, idx).replaceAll('.', ''))
    return { b, which: curve.name.slice(idx + 1), values: curve.InterpolantFactoryMethodLinear() }
  })

  const idleCurl: HandPose['curl'] = [
    [12 * DEG, 16 * DEG, 9 * DEG],
    [15 * DEG, 20 * DEG, 11 * DEG],
    [19 * DEG, 25 * DEG, 14 * DEG],
    [23 * DEG, 29 * DEG, 16 * DEG],
  ]
  const idleSpread: HandPose['spread'] = [0.01, 0.003, -0.005, -0.012]
  const idleThumb: HandPose['thumb'] = [16 * DEG, -14 * DEG, 14 * DEG, 10 * DEG]

  function prepare(clock: number, gait = 0, step = 0) {
    hero.rotation.set(0, 0, 0)
    restoreBind()
    const breath = sin(clock * 2.16)
    rot('Chest', refX, 0.015 + 0.009 * breath)
    rot('Head', refZ, 0.013 * breath)
    for (const side of ['L', 'R'] as const) {
      const sign = side === 'L' ? 1 : -1
      rot('UpperArm' + side, refZ, -sign * (0.182 + 0.018 * breath))
      rot('UpperArm' + side, refX, 0.088)
      rot('Forearm' + side, refZ, -sign * 0.065)
      rot('Forearm' + side, refX, -0.225 + 0.016 * breath)
      rot('Hand' + side, refZ, -sign * 0.085)
      rot('Hand' + side, refY, -sign * 0.22)
      applyFingers(side, idleCurl, idleSpread, idleThumb, 1)
      for (let i = 1; i <= 3; i++) {
        rot('Hair' + i + side, refX, 0.01 + 0.027 * sin(clock * 2.37 - i * 0.6))
        rot('Train' + i + side, refX, 0.018 + 0.024 * sin(clock * 2.6 - i * 0.54))
        rot('Hair' + i + side, refZ, 0.022 * sin(clock * 1.66 - i * 0.65))
      }
    }
    if (gait > 0) {
      const phase = ((step % 1) + 1) % 1
      for (const { b, which, values } of keys) {
        const a = values.evaluate(phase * walk.duration)
        if (which === 'quaternion') b.quaternion.slerp(Q().fromArray(a), gait)
        else if (which === 'position') b.position.lerp(v().fromArray(a), gait)
      }
    }
  }

  function solveArm(side: Side, pose: HandPose, strength: number) {
    if (strength <= 0.0001) return
    const upper = B('UpperArm' + side), fore = B('Forearm' + side), hand = B('Hand' + side)
    hero.updateWorldMatrix(true, true)

    const wantDistal = pose.distal.clone().normalize()
    const wantU0 = v().crossVectors(wantDistal, pose.palm)
    if (wantU0.lengthSq() < 1e-6) wantU0.set(1, 0, 0)
    else wantU0.normalize()
    const wantPalm = v().crossVectors(wantU0, wantDistal).normalize()
    const wantRadial = side === 'L' ? wantU0.clone().negate() : wantU0.clone()

    const [offD, offP, offR] = pose.contactOffset
    const wristGoalLocal = pose.target
      .clone()
      .addScaledVector(wantDistal, -offD)
      .addScaledVector(wantPalm, -offP)
      .addScaledVector(wantRadial, -offR)

    const base = wp(upper), e = wp(fore), w = wp(hand)
    const a = base.distanceTo(e), b = e.distanceTo(w)
    const dir = hero.localToWorld(wristGoalLocal).sub(base)
    const d = clamp(dir.length(), Math.abs(a - b) + 0.008, a + b - 0.003)
    dir.normalize()
    const rootQ = wq(hero)
    const pole = pose.pole.clone().applyQuaternion(rootQ)
    pole.addScaledVector(dir, -pole.dot(dir))
    if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0)
    else pole.normalize()
    const bend = (a * a + d * d - b * b) / (2 * d)
    const elbow = base.clone().addScaledVector(dir, bend).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - bend * bend)))
    const wrist = base.clone().addScaledVector(dir, d)

    function aim(bone: T.Bone, next: T.Bone, at: T.Vector3) {
      const oldDir = wp(next).sub(wp(bone)).normalize()
      const newDir = at.clone().sub(wp(bone)).normalize()
      const goal = wq(bone.parent!).invert().multiply(Q().setFromUnitVectors(oldDir, newDir)).multiply(wq(bone))
      bone.quaternion.copy(goal)
      bone.updateWorldMatrix(true, true)
    }

    const a0 = upper.quaternion.clone(), b0 = fore.quaternion.clone(), h0 = hand.quaternion.clone()
    aim(upper, fore, elbow)
    aim(fore, hand, wrist)

    const wantBasisQ = Q().setFromRotationMatrix(new T.Matrix4().makeBasis(wantU0, wantDistal, wantPalm))
    const handWorldGoal = rootQ.clone().multiply(wantBasisQ).multiply(handRigs[side].anatInHandInv)
    const target = wq(fore).invert().multiply(handWorldGoal)

    const twistQ = new T.Quaternion(0, target.y, 0, target.w)
    if (twistQ.lengthSq() > 1e-6) {
      twistQ.normalize()
      const rawTwist = 2 * Math.atan2(twistQ.y, twistQ.w)
      const wrapped = Math.atan2(sin(rawTwist), cos(rawTwist))
      const foreTurn = clamp(wrapped * 0.62, -1.45, 1.45)
      fore.rotateY(foreTurn)
      target.premultiply(Q().setFromAxisAngle(refY, -foreTurn))
    }

    hand.quaternion.copy(h0).slerp(target, strength)
    upper.quaternion.copy(a0.slerp(upper.quaternion, strength))
    fore.quaternion.copy(b0.slerp(fore.quaternion, strength))
    hand.updateWorldMatrix(true, true)

    applyFingers(side, pose.curl, pose.spread, pose.thumb, strength)
  }

  function buildGripPose(side: Side, railPos: T.Vector3, camQuat: T.Quaternion, lift: number): HandPose {
    const sign = side === 'L' ? 1 : -1
    const camX = v(1, 0, 0).applyQuaternion(camQuat)
    const camY = v(0, 1, 0).applyQuaternion(camQuat)
    const camZ = v(0, 0, 1).applyQuaternion(camQuat)
    const palm = side === 'R' ? camX.clone().negate() : camX.clone()
    const flatDir = camY.clone()
    const heldDir = camZ.clone().multiplyScalar(-0.82).addScaledVector(camY, 0.57).normalize()
    const distal = flatDir.lerp(heldDir, lift).normalize()
    const target = railPos
      .clone()
      .addScaledVector(palm, -0.01)
      .addScaledVector(camY, -0.01 * lift)
      .addScaledVector(camZ, 0.024 * lift)
    const curl: HandPose['curl'] = [
      [26 * DEG, 46 * DEG, 30 * DEG],
      [32 * DEG, 54 * DEG, 34 * DEG],
      [38 * DEG, 60 * DEG, 36 * DEG],
      [42 * DEG, 62 * DEG, 38 * DEG],
    ]
    const spread: HandPose['spread'] = [0.01, 0, -0.01, -0.02]
    const thumb: HandPose['thumb'] = [8 * DEG, -24 * DEG, 14 * DEG, 10 * DEG]
    const pole = v(sign * 0.62, -0.92, -0.34)
    return makeHandPose(target, distal, palm, pole, curl, spread, thumb, [0.054, 0.014, 0.003])
  }

  function buildVPose(): HandPose {
    const target = v(0.176, 1.428, 0.144)
    const distal = v(0.13, 0.986, 0.08)
    const palm = v(-0.2, 0.05, 0.978)
    const pole = v(0.48, -0.96, -0.22)
    const curl: HandPose['curl'] = [
      [5 * DEG, 6 * DEG, 4 * DEG],
      [6 * DEG, 7 * DEG, 4 * DEG],
      [78 * DEG, 88 * DEG, 48 * DEG],
      [82 * DEG, 90 * DEG, 50 * DEG],
    ]
    const spread: HandPose['spread'] = [0.1, -0.11, -0.01, -0.02]
    const thumb: HandPose['thumb'] = [24 * DEG, 8 * DEG, 52 * DEG, 56 * DEG]
    return makeHandPose(target, distal, palm, pole, curl, spread, thumb, [0.056, 0.014, 0])
  }

  function buildOpenPose(side: Side): HandPose {
    const sign = side === 'L' ? 1 : -1
    const target = v(sign * 0.195, 1.245, 0.175)
    const distal = v(sign * 0.14, 0.96, 0.24)
    const palm = v(-sign * 0.22, -0.16, 0.96)
    const pole = v(sign * 0.64, -0.9, -0.36)
    const curl: HandPose['curl'] = [
      [14 * DEG, 18 * DEG, 11 * DEG],
      [17 * DEG, 21 * DEG, 13 * DEG],
      [21 * DEG, 26 * DEG, 16 * DEG],
      [25 * DEG, 30 * DEG, 18 * DEG],
    ]
    const spread: HandPose['spread'] = [0.025, 0.008, -0.008, -0.025]
    const thumb: HandPose['thumb'] = [14 * DEG, -10 * DEG, 12 * DEG, 8 * DEG]
    return makeHandPose(target, distal, palm, pole, curl, spread, thumb, [0.056, 0.014, 0])
  }

  function buildSlapPose(side: Side, hit: number): HandPose {
    const sign = side === 'L' ? 1 : -1
    const target = v(sign * (0.15 - 0.012 * hit), 1.335 + 0.016 * hit, 0.278 + 0.078 * hit)
    const distal = v(sign * 0.075, 0.992, -0.065 - 0.055 * hit)
    const palm = v(-sign * 0.1, -0.04 + 0.05 * hit, 0.994)
    const pole = v(sign * 0.68, -0.88, -0.42)
    const relax = 1 - 0.68 * hit
    const curl: HandPose['curl'] = [
      [5 * DEG * relax, 7 * DEG * relax, 4 * DEG * relax],
      [7 * DEG * relax, 9 * DEG * relax, 5 * DEG * relax],
      [10 * DEG * relax, 13 * DEG * relax, 7 * DEG * relax],
      [13 * DEG * relax, 17 * DEG * relax, 9 * DEG * relax],
    ]
    const spread: HandPose['spread'] = [0.018, 0.006, -0.006, -0.02]
    const thumb: HandPose['thumb'] = [12 * DEG, -14 * DEG, 8 * DEG, 6 * DEG]
    return makeHandPose(target, distal, palm, pole, curl, spread, thumb, [0.06, 0.014, 0])
  }

  function buildReachPose(reachAmt: number): HandPose {
    const target = v(-0.195, 1.218 + 0.036 * reachAmt, 0.525)
    const distal = v(0.05, 0.12, 0.992)
    const palm = v(0.84, -0.36, 0.4)
    const pole = v(-0.38, -0.95, -0.18)
    const curl: HandPose['curl'] = [
      [6 * DEG, 9 * DEG, 5 * DEG],
      [9 * DEG, 13 * DEG, 7 * DEG],
      [13 * DEG, 18 * DEG, 10 * DEG],
      [18 * DEG, 24 * DEG, 14 * DEG],
    ]
    const spread: HandPose['spread'] = [-0.02, -0.006, 0.006, 0.02]
    const thumb: HandPose['thumb'] = [18 * DEG, -12 * DEG, 20 * DEG, 16 * DEG]
    return makeHandPose(target, distal, palm, pole, curl, spread, thumb, [0.058, 0.014, 0])
  }

  function idle(t: number) {
    prepare(t)
    rot('Head', refY, -0.14 + 0.034 * sin(t * 0.83))
    rot('Head', refZ, 0.066)
    rot('Chest', refY, -0.05)
    const blink = pulse((t + 1.65) % 4.31, 3.7, 0.072)
    avatar.face({ smile: 0.62, blinkR: blink, blinkL: blink, lookX: -0.17 })
  }

  const defaultCamQ = new T.Quaternion().setFromEuler(new T.Euler(-0.059, -PI - 0.13, -0.095, 'YXZ'))

  function selfie(t: number, grip: T.Vector3, gripOther = grip.clone(), camQuat = defaultCamQ) {
    prepare(t)
    const lean = S(0.03, 0.69, t) * (1 - S(0.815, 1.84, t)), lift = S(0.72, 1.92, t)
    const wake = S(escape, escape + 0.405, t)
    const tilt = S(1.59, 2.435, t) * (1 - wake), tap = knock(t), pull = S(8.21, flatten, t)
    const search = S(6.437, 6.68, t) - S(6.68, 7.041, t)
    const hold = 1 - S(8.22, 9.21, t)
    const smile = S(1.57, 2.58, t) * (1 - S(escape, escape + 0.24, t))
    const wink = S(2.4, 2.691, t) * (1 - S(escape, escape + 0.16, t))
    const blink = pulse(t, 0.29, 0.056) + pulse(t, 1.66, 0.062) + pulse(t, 6.58, 0.055) + pulse(t, 8.5, 0.066)
    rot('Spine', refX, 0.405 * lean + 0.034 * tilt + 0.067 * tap)
    rot('Chest', refX, 0.29 * lean + 0.051 * tilt + 0.051 * tap)
    rot('Head', refX, 0.168 * (1 - lift) - 0.14 * tilt - 0.085 * wake + 0.16 * pull)
    rot('Head', refY, -0.18 * (1 - lift) - 0.18 * tilt + 0.51 * search - 0.13 * sin(pull * PI))
    rot('Head', refZ, -0.13 * tilt + 0.132 * search - 0.064 * tap)
    for (const side of ['L', 'R']) {
      rot('Locks1' + side, refX, -0.43 * lean - 0.095 * tap)
      rot('Hair1' + side, refX, -0.39 * lean - 0.1 * tap)
    }

    const vBlend = S(1.96, 2.48, t)
    const retreat = 1 - S(8.24, 8.66, t)
    const slapMixR = S(6.74, 7.06, t) * retreat
    const slapMixL = S(6.88, 7.2, t) * retreat
    const hitR = clamp(pulse(t, 7.13, 0.095) + pulse(t, 8.12, 0.095))
    const hitL = clamp(pulse(t, 7.59, 0.095) + pulse(t, 8.12, 0.095) * 0.32)

    const gripR = buildGripPose('R', grip, camQuat, lift)
    const openR = buildOpenPose('R')
    const slapR = buildSlapPose('R', hitR)
    let poseR = blendHandPose(gripR, openR, wake)
    poseR = blendHandPose(poseR, slapR, slapMixR)

    const gripL = buildGripPose('L', gripOther, camQuat, lift)
    const vPoseL = buildVPose()
    const preWakeL = blendHandPose(gripL, vPoseL, vBlend)
    if (vBlend > 0 && vBlend < 1 && wake < 0.99) {
      const arc = sin(PI * vBlend) * (1 - wake)
      preWakeL.target.x += 0.058 * arc
      preWakeL.target.y -= 0.018 * arc
      preWakeL.target.z -= 0.032 * arc
    }
    const openL = buildOpenPose('L')
    const slapL = buildSlapPose('L', hitL)
    let poseL = blendHandPose(preWakeL, openL, wake)
    poseL = blendHandPose(poseL, slapL, slapMixL)

    const strengthR = S(0.04, 0.7, t) * hold
    const strengthL = S(0.06, 0.72, t) * hold
    solveArm('R', poseR, strengthR)
    solveArm('L', poseL, strengthL)

    avatar.face({
      blinkL: blink,
      blinkR: Math.max(blink, wink),
      smile: smile * 0.89,
      aa: smile * 0.11,
      surprise: wake * (1 - pull) * (0.68 + 0.24 * tap),
      up: wake * 0.52,
      oh: wake * (1 - pull) * 0.22,
      lookX: -0.22 * (1 - lift) + 0.56 * search,
      lookZ: -0.37 * (1 - lift) + 0.07 * tilt,
    })
    hero.updateWorldMatrix(true, true)
  }

  function profile(t: number, phase: number, motion: number, lookback: number) {
    const stroll = S(11.89, 12.154, t) - S(12.57, 12.94, t)
    const reach = S(12.783, 13.301, t) - S(13.438, 13.751, t) + (S(13.848, 14.247, t) - S(14.493, arrival, t))
    const recoil = sin(PI * S(13.397, 13.835, t))
    const follow = S(11.02, 11.788, t) - S(11.832, 12.32, t)
    prepare(t, t < arrival ? stroll : motion, t < arrival ? (t - 11.945) * 1.55 : phase)
    rot('Spine', refX, 0.212 * reach - 0.235 * recoil - 0.1 * lookback)
    rot('Chest', refX, 0.056 * reach - 0.05 * recoil)
    rot('Chest', refY, -0.49 * lookback + 0.224 * reach)
    rot('Head', refY, 0.45 * follow - 0.18 * reach - 0.81 * lookback)
    rot('Head', refX, 0.32 * follow + 0.146 * reach - 0.263 * recoil)
    rot('Head', refZ, 0.114 * follow + 0.1 * recoil + 0.11 * lookback)
    rot('Hair1L', refX, -0.285 * reach + 0.17 * recoil)
    rot('Hair1R', refX, -0.26 * reach + 0.17 * recoil)
    solveArm('R', buildReachPose(reach), reach)
    avatar.face({
      surprise: 0.51 * recoil + 0.34 * lookback,
      blinkL: pulse(t, 13.506, 0.06) + pulse(t % 3.6, 2.66, 0.063),
      blinkR: pulse(t, 13.506, 0.06) + pulse(t % 3.6, 2.66, 0.063),
      smile: 0.08 + 0.3 * motion,
      lookX: 0.49 * follow - 0.57 * lookback,
      lookZ: -0.5 * follow,
    })
    hero.rotation.y = 1.314 * S(10.98, 12.107, t) - 0.237 * recoil - 0.44 * lookback
    hero.updateWorldMatrix(true, true)
  }

  return {
    hero,
    avatar,
    bones,
    binds,
    handRigs,
    restoreBind,
    rot,
    prepare,
    solveArm,
    applyFingers,
    buildGripPose,
    buildVPose,
    buildOpenPose,
    buildSlapPose,
    buildReachPose,
    profile,
    selfie,
    idle,
  }
}

/** Work in metres with +Z facing forwards. Anatomical hand frames are measured directly from the EP6 bind skeleton. */
export async function loadHero(options?: LoadHeroOptions) {
  const resolveAsset = options?.resolveAsset ?? resolvePassageAsset
  const url = resolveAsset(options?.url ?? PASSAGE_ASSET_URLS.sylviaFullHigh)
  const avatar = await loadSylviaFull(url)
  return createHeroFromAvatar(avatar)
}

export type Hero = ReturnType<typeof createHeroFromAvatar>
