import * as T from 'three'
import type { Ep6RoamingActor } from '../../world3d/ep6-actor.ts'
import type { SylviaFaceValues } from '../../world3d/sylvia-full.ts'
import {
  WAKEUP_EYES_END,
  WAKEUP_FADE_OUT_END,
  isWakeupStanding,
} from './state-machine.ts'

const { sin, cos, PI } = Math
const DEG = PI / 180
const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp
const DIGITS = ['Index', 'Middle', 'Ring', 'Little'] as const
type Side = 'L' | 'R'

function smooth(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

interface WakeBoneBind {
  readonly bone: T.Bone
  readonly bindQuat: T.Quaternion
  readonly bindPos: T.Vector3
  readonly invParent: T.Quaternion
  readonly savedQuat: T.Quaternion
  readonly savedPos: T.Vector3
  dirty: boolean
}

interface HandFingerAxes {
  readonly fingers: Record<(typeof DIGITS)[number], T.Vector3>
  readonly thumbAdduct: T.Vector3
  readonly thumbLift: T.Vector3
  readonly thumbCurl: T.Vector3
}

/**
 * Default third-person roam follow angle at `BEDROOM_RUG_SPAWN = (-0.50, 0.039, 0.20)`.
 * Keeps camera at `eye ≈ (+0.16, 1.57, -1.44)`, strictly east of the bedside lamp
 * (`X <= -0.16`) and headboard (`X <= -0.925`) while framing both Sylvia and the doorway breadcrumbs.
 */
export const ROAM_INITIAL_CAMERA = {
  yaw: -0.2,
  pitch: 0.21,
  dist: 1.78,
  targetHeight: 1.16,
  shoulderOffset: -0.32,
} as const

/** Exact closed-form top height of the striped quilt (`experiments/modern-room/apartment.ts` L333–337). */
export function sampleQuiltTopY(worldX: number, worldZ: number): number {
  const rx = worldX + 2.05
  const rz = worldZ
  const u = Math.max(0, Math.abs(rx) - 1.033)
  const v = Math.max(0, rz - 1.361)
  const h =
    1.041 +
    0.012 * sin(10 * rx + 3 * rz) +
    0.009 * sin(18 * rx + rz + 0.28 * sin(6 * rz)) +
    0.009 * cos(rz * 13 + rx * 4) +
    0.045 * Math.exp(-((rz - 0.005) ** 2) * 139) +
    0.008 * cos(rx * 43) * Math.max(0, rz - 0.81)
  return h - u * u * 12.62 - v - 0.145 * Math.exp(-((rz + 0.1175) ** 2) * 874)
}

/**
 * Exact anchor for Sylvia's relaxed left-side curled sleeping pose entirely on the flat striped
 * quilt (`X in [-2.95, -1.08]`, `Z in [+0.14, +1.30]`), strictly clear of both cushions
 * (`Z <= -0.75`) and pillows (`Z <= -0.92`) with uniform quilt height `Y ~ 1.041..1.068 m`.
 */
export const SLEEP_POSE_ANCHOR = {
  hipsWorldX: -1.94,
  hipsWorldY: 1.195,
  hipsWorldZ: 0.68,
  /** Unit body-up (+Y local = hips -> head) direction on the flat quilt, pointing NE toward bedside lamp/pillow. */
  headDirX: 0.62,
  headDirZ: -0.7846,
  /** Gentle upward roll toward ceiling (~24 deg) so her sleeping face & torso rest cozily in 3/4 side-sleep. */
  openRollRad: 0.42,
} as const

export interface SleepClearanceEntry {
  readonly name: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly quiltY: number
  readonly clearance: number
}

export interface WakeupPoseController {
  readonly restore: () => void
  readonly applySleepPose: (wakeupTime: number, clock: number, isTitle: boolean) => void
  readonly evaluateBedCamera: (
    wakeupTime: number,
    clock: number,
    isTitle: boolean,
    outEye: T.Vector3,
    outTarget: T.Vector3,
    aspect: number,
  ) => number
  readonly measureBoneClearances: () => SleepClearanceEntry[]
}

/**
 * Computes the exact orthonormal world rotation for Sylvia lying relaxed on her LEFT side
 * (`+X_local` down on quilt, `-X_local` skyward, `+Y_local` head direction, `+Z_local` face toward camera).
 */
export function buildSleepRootQuaternion(): T.Quaternion {
  const yAxis = new T.Vector3(SLEEP_POSE_ANCHOR.headDirX, 0, SLEEP_POSE_ANCHOR.headDirZ).normalize()
  const zHoriz = new T.Vector3(-yAxis.z, 0, yAxis.x).normalize()
  const xDown = new T.Vector3().crossVectors(yAxis, zHoriz).normalize()

  const rollQ = new T.Quaternion().setFromAxisAngle(yAxis, -SLEEP_POSE_ANCHOR.openRollRad)
  xDown.applyQuaternion(rollQ).normalize()
  zHoriz.applyQuaternion(rollQ).normalize()

  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xDown, yAxis, zHoriz))
}

/**
 * Pure EP6 sleeping-pose + wake-up eyes choreographer.
 *
 * There is NO sit-up or get-out-of-bed procedural motion:
 * - On `title` and during `wakeup` (`0..1.85 s`), Sylvia rests peacefully curled on her left side
 *   completely on top of the flat striped quilt with anatomical palmar finger curling and zero
 *   cushion, pillow, quilt, hair, ribbon, or skirt clipping; her eyes flutter open gently before
 *   a clean black-screen cut.
 * - Behind the black-screen hold (`t >= WAKEUP_SWAP_TIME`), `restore()` resets every bone and root
 *   quaternion cleanly so `Ep6RoamingActor` stands naturally in `Rest` at `BEDROOM_RUG_SPAWN`.
 */
export function createWakeupPoseController(actor: Ep6RoamingActor): WakeupPoseController {
  const meshRoot = actor.avatar.root

  const prevPos = actor.root.position.clone()
  const prevQuat = actor.root.quaternion.clone()
  const prevMeshY = meshRoot.position.y
  actor.root.position.set(0, 0, 0)
  actor.root.quaternion.identity()
  meshRoot.position.y = 0
  actor.root.updateMatrixWorld(true)

  const binds = new Map<string, WakeBoneBind>()
  const bindList: WakeBoneBind[] = []
  let hipsLocalBindPos = new T.Vector3(0, 0.9075, -0.0244)
  meshRoot.traverse((obj) => {
    if (!(obj instanceof T.Bone)) return
    const key = obj.name.replaceAll('.', '')
    const invParent = obj.parent
      ? obj.parent.getWorldQuaternion(new T.Quaternion()).invert()
      : new T.Quaternion()
    const entry: WakeBoneBind = {
      bone: obj,
      bindQuat: obj.quaternion.clone(),
      bindPos: obj.position.clone(),
      invParent,
      savedQuat: obj.quaternion.clone(),
      savedPos: obj.position.clone(),
      dirty: false,
    }
    binds.set(key, entry)
    bindList.push(entry)
    if (key === 'Hips') {
      hipsLocalBindPos = obj.getWorldPosition(new T.Vector3())
    }
  })

  // Derive exact anatomical palmar flexion & thumb curl axes from EP6's bind pose
  // (matching `src/demos/passage-ep6/actor.ts`) so sleeping fingers curl softly INWARD without stiff thumbs.
  const wp = (name: string) => binds.get(name)!.bone.getWorldPosition(new T.Vector3())
  const wq = (name: string) => binds.get(name)!.bone.getWorldQuaternion(new T.Quaternion())
  const refY = new T.Vector3(0, 1, 0)
  const handAxes = {} as Record<Side, HandFingerAxes>

  for (const side of ['L', 'R'] as const) {
    const hq = wq(`Hand${side}`)
    const hqInv = hq.clone().invert()
    const hp = wp(`Hand${side}`)
    const pIdx = wp(`Index1${side}`).sub(hp).applyQuaternion(hqInv)
    const pMid = wp(`Middle1${side}`).sub(hp).applyQuaternion(hqInv)
    const pLit = wp(`Little1${side}`).sub(hp).applyQuaternion(hqInv)
    const handDistal = pMid.clone().normalize()
    const rawRadial = pIdx.clone().sub(pLit).normalize()
    const handPalm = (
      side === 'L'
        ? new T.Vector3().crossVectors(handDistal, rawRadial)
        : new T.Vector3().crossVectors(rawRadial, handDistal)
    ).normalize()
    const handU0 = new T.Vector3().crossVectors(handDistal, handPalm).normalize()
    const handPalmOrth = new T.Vector3().crossVectors(handU0, handDistal).normalize()

    const worldPalm = handPalmOrth.clone().applyQuaternion(hq).normalize()
    const worldRadial = (
      side === 'L'
        ? new T.Vector3().crossVectors(handPalmOrth, handDistal)
        : new T.Vector3().crossVectors(handDistal, handPalmOrth)
    )
      .applyQuaternion(hq)
      .normalize()
    const worldDistal = handDistal.clone().applyQuaternion(hq).normalize()

    const fingers = {} as Record<(typeof DIGITS)[number], T.Vector3>
    for (const [di, digit] of DIGITS.entries()) {
      const bqInv = wq(`${digit}1${side}`).invert()
      const fWorldY = wp(`${digit}2${side}`).sub(wp(`${digit}1${side}`)).normalize()
      const converge = di * 0.065 * (side === 'L' ? 1 : -1)
      const worldFlex = new T.Vector3().crossVectors(fWorldY, worldPalm).normalize()
      fingers[digit] = worldFlex.applyQuaternion(bqInv).addScaledVector(refY, converge).normalize()
    }

    const tqInv = wq(`Thumb1${side}`).invert()
    const tWorldY = wp(`Thumb2${side}`).sub(wp(`Thumb1${side}`)).normalize()
    const adductDir = worldRadial.clone().negate().addScaledVector(worldDistal, 0.28).normalize()
    const thumbAdduct = new T.Vector3().crossVectors(tWorldY, adductDir).applyQuaternion(tqInv).normalize()
    const thumbLift = new T.Vector3().crossVectors(tWorldY, worldPalm).applyQuaternion(tqInv).normalize()
    const curlDir = worldRadial
      .clone()
      .negate()
      .addScaledVector(worldDistal, -0.35)
      .addScaledVector(worldPalm, -0.85)
      .normalize()
    const thumbCurl = new T.Vector3().crossVectors(tWorldY, curlDir).applyQuaternion(tqInv).normalize()

    handAxes[side] = { fingers, thumbAdduct, thumbLift, thumbCurl }
  }

  actor.root.position.copy(prevPos)
  actor.root.quaternion.copy(prevQuat)
  meshRoot.position.y = prevMeshY
  actor.root.updateMatrixWorld(true)

  const sleepRootQuat = buildSleepRootQuaternion()
  const rotatedHipsOffset = hipsLocalBindPos.clone().applyQuaternion(sleepRootQuat)
  const sleepRootPos = new T.Vector3(
    SLEEP_POSE_ANCHOR.hipsWorldX - rotatedHipsOffset.x,
    SLEEP_POSE_ANCHOR.hipsWorldY - rotatedHipsOffset.y,
    SLEEP_POSE_ANCHOR.hipsWorldZ - rotatedHipsOffset.z,
  )

  const tmpAxis = new T.Vector3()
  const tmpQuat = new T.Quaternion()
  const faceBuf: SylviaFaceValues = {}

  function restore(): void {
    let anyDirty = false
    for (let i = 0; i < bindList.length; i++) {
      const b = bindList[i]!
      if (b.dirty) {
        b.bone.quaternion.copy(b.savedQuat)
        b.bone.position.copy(b.savedPos)
        b.dirty = false
        anyDirty = true
      }
    }
    if (anyDirty) {
      actor.root.quaternion.identity()
    }
  }

  function rot(name: string, ax: number, ay: number, az: number, angle: number): void {
    const b = binds.get(name)
    if (!b || Math.abs(angle) < 1e-5) return
    tmpAxis.set(ax, ay, az).applyQuaternion(b.invParent)
    tmpQuat.setFromAxisAngle(tmpAxis, angle)
    b.bone.quaternion.premultiply(tmpQuat)
  }

  function applyRelaxedSleepHand(side: Side): void {
    const axes = handAxes[side]
    const curls: readonly (readonly [number, number, number])[] = [
      [28 * DEG, 34 * DEG, 20 * DEG],
      [34 * DEG, 42 * DEG, 24 * DEG],
      [42 * DEG, 48 * DEG, 28 * DEG],
      [48 * DEG, 52 * DEG, 30 * DEG],
    ]
    for (let di = 0; di < DIGITS.length; di++) {
      const digit = DIGITS[di]!
      const axis = axes.fingers[digit]
      for (let j = 1; j <= 3; j++) {
        const b = binds.get(`${digit}${j}${side}`)
        if (!b) continue
        b.bone.quaternion.multiply(tmpQuat.setFromAxisAngle(axis, curls[di]![j - 1]!))
      }
    }
    const t1 = binds.get(`Thumb1${side}`)
    const t2 = binds.get(`Thumb2${side}`)
    const t3 = binds.get(`Thumb3${side}`)
    if (t1) {
      t1.bone.quaternion.multiply(tmpQuat.setFromAxisAngle(axes.thumbAdduct, 22 * DEG))
      t1.bone.quaternion.multiply(tmpQuat.setFromAxisAngle(axes.thumbLift, -12 * DEG))
    }
    if (t2) t2.bone.quaternion.multiply(tmpQuat.setFromAxisAngle(axes.thumbCurl, 28 * DEG))
    if (t3) t3.bone.quaternion.multiply(tmpQuat.setFromAxisAngle(axes.thumbCurl, 24 * DEG))
  }

  function applySleepPose(wakeupTime: number, clock: number, isTitle: boolean): void {
    if (!isTitle && isWakeupStanding(wakeupTime)) {
      restore()
      return
    }

    const t = isTitle ? 0 : clamp(wakeupTime, 0, WAKEUP_FADE_OUT_END)

    for (let i = 0; i < bindList.length; i++) {
      const b = bindList[i]!
      b.savedQuat.copy(b.bone.quaternion)
      b.savedPos.copy(b.bone.position)
      b.dirty = true
      b.bone.quaternion.copy(b.bindQuat)
      b.bone.position.copy(b.bindPos)
    }

    const breath = sin(clock * 1.65)
    const wakeSoft = isTitle ? 0 : smooth(0.35, WAKEUP_EYES_END, t)

    // --- 1. Root world placement on the flat striped quilt (zero cushion/pillow/quilt clipping) ---
    actor.root.position.copy(sleepRootPos)
    actor.root.position.y += 0.004 * breath
    actor.root.quaternion.copy(sleepRootQuat)
    meshRoot.position.y = 0
    actor.footShadow.visible = false

    // --- 2. Gentle torso & neck curl ---
    rot('Spine', 1, 0, 0, 0.08 + 0.008 * breath)
    rot('Chest', 1, 0, 0, 0.07 + 0.018 * breath)
    rot('Chest', 0, 0, 1, -0.04)

    rot('Neck', 1, 0, 0, 0.1 - 0.03 * wakeSoft)
    rot('Neck', 0, 0, 1, -0.06)
    rot('Head', 1, 0, 0, 0.08 - 0.05 * wakeSoft)
    rot('Head', 0, 1, 0, -0.1 + 0.1 * wakeSoft)
    rot('Head', 0, 0, 1, -0.1 + 0.04 * wakeSoft + 0.01 * breath)

    // --- 3. Peaceful sleeping arms (folded gently in front of chest/waist with anatomical relaxed fingers) ---
    // Left arm (bed-side, resting comfortably along quilt & tucked gently near lower chest):
    rot('UpperArmL', 0, 0, 1, -0.24)
    rot('UpperArmL', 0, 1, 0, -0.68)
    rot('UpperArmL', 1, 0, 0, -0.34)
    rot('ForearmL', 0, 1, 0, -0.64)
    rot('ForearmL', 1, 0, 0, -0.82)
    rot('HandL', 0, 1, 0, 0.45)
    rot('HandL', 1, 0, 0, -0.18)

    // Right arm (sky-side, lifted cleanly forward & resting softly near front chest, zero skirt/torso clipping):
    rot('UpperArmR', 0, 0, 1, 0.34)
    rot('UpperArmR', 0, 1, 0, 0.38)
    rot('UpperArmR', 1, 0, 0, -0.46)
    rot('ForearmR', 0, 1, 0, 0.42)
    rot('ForearmR', 1, 0, 0, -0.86)
    rot('HandR', 0, 1, 0, -0.35)
    rot('HandR', 1, 0, 0, -0.22)

    applyRelaxedSleepHand('L')
    applyRelaxedSleepHand('R')

    // --- 4. Grounded softly curled side-sleeping legs (kissing quilt top, zero floating, zero sinking!) ---
    rot('ThighL', 1, 0, 0, -0.44)
    rot('ThighL', 0, 0, 1, -0.02)
    rot('ShinL', 1, 0, 0, 0.62)
    rot('FootL', 1, 0, 0, 0.34)

    rot('ThighR', 1, 0, 0, -0.78)
    rot('ThighR', 0, 0, 1, 0.28)
    rot('ThighR', 0, 1, 0, -0.08)
    rot('ShinR', 1, 0, 0, 0.94)
    rot('ShinR', 0, 0, 1, 0.08)
    rot('FootR', 1, 0, 0, 0.4)

    // --- 5. Skirt & Ribbons (natural drape over curled thighs, strictly above quilt!) ---
    rot('SkirtFrontL', 1, 0, 0, -0.42)
    rot('SkirtFrontL', 0, 0, 1, -0.24)
    rot('SkirtFrontR', 1, 0, 0, -0.72)
    rot('SkirtFrontR', 0, 0, 1, 0.06)

    rot('SkirtSideL', 0, 0, 1, -0.5)
    rot('SkirtSideL', 1, 0, 0, -0.22)
    rot('SkirtSideR', 0, 0, 1, 0.18)
    rot('SkirtSideR', 1, 0, 0, -0.36)

    rot('SkirtBackL', 1, 0, 0, -0.16)
    rot('SkirtBackL', 0, 0, 1, -0.44)
    rot('SkirtBackR', 1, 0, 0, -0.1)
    rot('SkirtBackR', 0, 0, 1, -0.06)

    rot('BowL', 0, 0, 1, -0.44)
    rot('BowR', 0, 0, 1, 0.14)
    rot('Train1L', 0, 0, 1, -0.76)
    rot('Train1L', 1, 0, 0, 0.18)
    rot('Train2L', 0, 0, 1, -0.3)
    rot('Train3L', 0, 0, 1, -0.22)

    rot('Train1R', 0, 0, 1, 0.18)
    rot('Train1R', 1, 0, 0, 0.12)
    rot('Train2R', 0, 0, 1, 0.08)
    rot('Train3R', 0, 0, 1, 0.05)

    // --- 6. Long Silver Hair fanned cleanly across the flat quilt behind her shoulders ---
    rot('Hair1L', 0, 0, 1, -0.62)
    rot('Hair1L', 1, 0, 0, 0.18 + 0.008 * breath)
    rot('Hair2L', 0, 0, 1, -0.3)
    rot('Hair2L', 1, 0, 0, 0.08)
    rot('Hair3L', 0, 0, 1, -0.24)
    rot('Locks1L', 0, 0, 1, -0.32)
    rot('Locks1L', 1, 0, 0, 0.12)

    rot('Hair1R', 0, 0, 1, 0.2)
    rot('Hair1R', 1, 0, 0, 0.22 + 0.008 * breath)
    rot('Hair2R', 0, 0, 1, 0.08)
    rot('Hair2R', 1, 0, 0, 0.08)
    rot('Locks1R', 0, 0, 1, 0.14)
    rot('Locks1R', 1, 0, 0, 0.1)

    // --- 7. Serene sleeping expression -> gentle drowsy eye flutter open ---
    let blink = 1
    let smile = 0.14 + 0.025 * breath
    let surprise = 0
    let lookX = 0
    let lookZ = 0

    if (!isTitle) {
      const open1 = smooth(0.32, 0.78, t)
      const flutter = Math.exp(-(((t - 0.92) / 0.11) ** 2)) * 0.56
      const open2 = smooth(0.96, 1.3, t)
      blink = clamp((1 - open1 * 0.62) * (1 - open2) + flutter, 0, 1)
      surprise = 0.1 * smooth(0.85, 1.32, t)
      smile = lerp(0.14, 0.24, smooth(0.6, 1.32, t))
      lookX = lerp(0.08, 0.22, wakeSoft)
      lookZ = lerp(-0.04, 0.04, wakeSoft)
    }

    faceBuf.blinkL = blink
    faceBuf.blinkR = blink
    faceBuf.smile = smile
    faceBuf.happy = 0
    faceBuf.sad = 0
    faceBuf.serious = 0
    faceBuf.surprise = surprise
    faceBuf.up = surprise * 0.35
    faceBuf.aa = 0
    faceBuf.ih = 0
    faceBuf.ou = 0
    faceBuf.ee = 0
    faceBuf.oh = 0
    faceBuf.lookX = lookX
    faceBuf.lookZ = lookZ
    actor.avatar.face(faceBuf)
    actor.root.updateWorldMatrix(true, true)
  }

  // Title camera: frames sleeping Sylvia cleanly in the right half of the frame beside the editorial
  // Title panel so her head, relaxed arms, curled legs, pillows, and moonlit rain window compose cleanly.
  const titleEyeBase = new T.Vector3(0.46, 1.92, 1.96)
  const titleTargetBase = new T.Vector3(-2.32, 1.14, 0.78)
  const titleRight = new T.Vector3().subVectors(titleTargetBase, titleEyeBase)
    .cross(new T.Vector3(0, 1, 0)).normalize()

  // Gentle push-in during `eyes-open` (0..1.35 s) toward Sylvia's waking face before black-screen cut.
  const wakeEyeEnd = new T.Vector3(-0.46, 1.72, 1.24)
  const wakeTargetEnd = new T.Vector3(-1.68, 1.18, 0.4)

  function evaluateBedCamera(
    wakeupTime: number,
    clock: number,
    isTitle: boolean,
    outEye: T.Vector3,
    outTarget: T.Vector3,
    aspect: number,
  ): number {
    // Portrait screens crop the pillow from the landscape framing. Recompose
    // the first shot, then ease into the original wake-up camera.
    const shift = clamp((1.6 - aspect) * 0.74, 0, 0.9)
    const titleFov = 38 + 10 * smooth(0, 0.6, 1 - aspect)
    if (isTitle) {
      const sway = sin(clock * 0.36)
      const lift = sin(clock * 0.58)
      outEye.set(
        titleEyeBase.x + 0.065 * sway,
        titleEyeBase.y + 0.022 * lift,
        titleEyeBase.z + 0.045 * cos(clock * 0.36),
      )
      outTarget.set(
        titleTargetBase.x + 0.015 * sway,
        titleTargetBase.y + 0.008 * lift,
        titleTargetBase.z,
      ).addScaledVector(titleRight, shift)
      return titleFov
    }

    const push = smooth(0, WAKEUP_FADE_OUT_END, wakeupTime)
    outEye.copy(titleEyeBase).lerp(wakeEyeEnd, push)
    outTarget.copy(titleTargetBase).addScaledVector(titleRight, shift).lerp(wakeTargetEnd, push)
    return lerp(titleFov, 34, push)
  }

  function measureBoneClearances(): SleepClearanceEntry[] {
    actor.root.updateWorldMatrix(true, true)
    const wpPos = new T.Vector3()
    const out: SleepClearanceEntry[] = []
    for (const [name, b] of binds) {
      b.bone.getWorldPosition(wpPos)
      const qy = sampleQuiltTopY(wpPos.x, wpPos.z)
      out.push({
        name,
        x: wpPos.x,
        y: wpPos.y,
        z: wpPos.z,
        quiltY: qy,
        clearance: wpPos.y - qy,
      })
    }
    return out
  }

  return {
    restore,
    applySleepPose,
    evaluateBedCamera,
    measureBoneClearances,
  }
}
