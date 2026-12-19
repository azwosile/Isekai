import * as T from 'three'

const clamp = T.MathUtils.clamp

export interface TwoBoneIKResult {
  readonly elbow: T.Vector3
  readonly end: T.Vector3
}

/**
 * Pure analytical 2-bone IK solver in any shared coordinate frame.
 * Given root A, desired target T, segment lengths L1/L2, and pole hint direction,
 * returns the exact elbow joint B and clamped end-effector E.
 */
export function solveTwoBoneIK(
  root: T.Vector3,
  target: T.Vector3,
  l1: number,
  l2: number,
  poleHint: T.Vector3,
): TwoBoneIKResult {
  const toTarget = new T.Vector3().subVectors(target, root)
  const rawDist = toTarget.length()
  const maxReach = (l1 + l2) * 0.996
  const minReach = Math.abs(l1 - l2) + 1e-4
  const dist = clamp(rawDist, minReach, maxReach)

  const dir = rawDist > 1e-6 ? toTarget.clone().divideScalar(rawDist) : new T.Vector3(0, -1, 0)
  const end = root.clone().addScaledVector(dir, dist)

  // Law of cosines for shoulder angle alpha between dir and upper-arm vector
  const cosAlpha = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1)
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha))

  // Orthonormalize pole vector perpendicular to root->target axis
  const pole = poleHint.clone().addScaledVector(dir, -poleHint.dot(dir))
  if (pole.lengthSq() < 1e-8) {
    pole.set(0, -1, 0).addScaledVector(dir, dir.y)
    if (pole.lengthSq() < 1e-8) pole.set(1, 0, 0)
  }
  pole.normalize()

  const elbow = root
    .clone()
    .addScaledVector(dir, l1 * cosAlpha)
    .addScaledVector(pole, l1 * sinAlpha)

  return { elbow, end }
}

/**
 * Post-mixer procedural selfie pose overlay for Q-Sylvia's 56-bone rig (`sylvia-q-ep4-web.glb`).
 *
 * Snapshots affected bone quaternions right after `mixer.update(dt)`, blends exact 2-bone arm IK
 * (right hand raised forward-outward holding the miniature camera aimed back at her face; left hand
 * gently raised for expressive balance; subtle chest/neck/head tilt toward the lens), and cleanly
 * restores pre-blend quaternions on the next frame so AnimationMixer constant tracks never drift.
 */
export class QSylviaSelfiePoseController {
  private readonly root: T.Group
  private readonly bones: {
    spine: T.Bone | null
    chest: T.Bone | null
    neck: T.Bone | null
    head: T.Bone | null
    shoulderR: T.Bone | null
    upperR: T.Bone | null
    foreR: T.Bone | null
    handR: T.Bone | null
    shoulderL: T.Bone | null
    upperL: T.Bone | null
    foreL: T.Bone | null
    handL: T.Bone | null
  }
  private readonly tracked: T.Bone[] = []
  private readonly savedQuats: T.Quaternion[] = []
  private dirty = false

  // Scratch math objects
  private readonly tmpA = new T.Vector3()
  private readonly tmpB = new T.Vector3()
  private readonly tmpC = new T.Vector3()
  private readonly tmpD = new T.Vector3()
  private readonly tmpInvRoot = new T.Matrix4()
  private readonly tmpParentQ = new T.Quaternion()
  private readonly tmpDeltaQ = new T.Quaternion()
  private readonly tmpTargetLocalQ = new T.Quaternion()
  private readonly tmpEuler = new T.Euler(0, 0, 0, 'YXZ')
  private readonly tmpQ = new T.Quaternion()

  constructor(sylviaQ: T.Group) {
    this.root = sylviaQ
    const get = (name: string) => (sylviaQ.getObjectByName(name) as T.Bone | undefined) ?? null
    this.bones = {
      spine: get('Spine'),
      chest: get('Chest'),
      neck: get('Neck'),
      head: get('Head'),
      shoulderR: get('Shoulder_R'),
      upperR: get('UpperArm_R'),
      foreR: get('Forearm_R'),
      handR: get('Hand_R'),
      shoulderL: get('Shoulder_L'),
      upperL: get('UpperArm_L'),
      foreL: get('Forearm_L'),
      handL: get('Hand_L'),
    }
    for (const b of Object.values(this.bones)) {
      if (b) {
        this.tracked.push(b)
        this.savedQuats.push(b.quaternion.clone())
      }
    }
  }

  restorePreBlend(): void {
    if (!this.dirty) return
    for (let i = 0; i < this.tracked.length; i++) {
      this.tracked[i]!.quaternion.copy(this.savedQuats[i]!)
    }
    this.dirty = false
  }

  private snapshot(): void {
    for (let i = 0; i < this.tracked.length; i++) {
      this.savedQuats[i]!.copy(this.tracked[i]!.quaternion)
    }
    this.dirty = true
  }

  private rigPos(obj: T.Object3D, invRoot: T.Matrix4, out: T.Vector3): T.Vector3 {
    obj.getWorldPosition(out)
    return out.applyMatrix4(invRoot)
  }

  /** Rotates `bone` smoothly (by `weight`) so the vector `bone -> child` aligns with `desiredRigDir`. */
  private aimBoneSegment(
    bone: T.Bone,
    child: T.Bone,
    desiredRigDir: T.Vector3,
    weight: number,
    invRoot: T.Matrix4,
    rootWorldQ: T.Quaternion,
  ): void {
    if (weight <= 1e-4) return
    this.root.updateMatrixWorld(true)
    const p0 = this.rigPos(bone, invRoot, this.tmpA)
    const p1 = this.rigPos(child, invRoot, this.tmpB)
    const curDir = this.tmpC.subVectors(p1, p0)
    if (curDir.lengthSq() < 1e-8) return
    curDir.normalize()

    const tgtDir = this.tmpD.copy(desiredRigDir).normalize()
    // Compute shortest-arc rotation in rig space, then bring to bone's parent-local space
    this.tmpDeltaQ.setFromUnitVectors(curDir, tgtDir)
    // World-space delta = rootWorldQ * deltaRig * rootWorldQ^-1
    const worldDelta = rootWorldQ.clone().multiply(this.tmpDeltaQ).multiply(rootWorldQ.clone().invert())

    const parent = bone.parent
    if (!parent) return
    parent.getWorldQuaternion(this.tmpParentQ)
    const boneWorldQ = new T.Quaternion()
    bone.getWorldQuaternion(boneWorldQ)
    const targetWorldQ = worldDelta.multiply(boneWorldQ)
    this.tmpTargetLocalQ.copy(this.tmpParentQ).invert().multiply(targetWorldQ)
    bone.quaternion.slerp(this.tmpTargetLocalQ, clamp(weight, 0, 1))
  }

  /**
   * Applies the expressive Q-Sylvia selfie pose in rig-local space (+Z forward, +Y up, -X right).
   * Returns exact world positions of `Hand_R` and her face center so the miniature camera and
   * offscreen selfie lens camera can lock onto her with millimeter precision.
   */
  apply(
    weight: number,
    clock: number,
    outHandWorld: T.Vector3,
    outFaceWorld: T.Vector3,
  ): void {
    const w = clamp(weight, 0, 1)
    if (w > 1e-4) {
      this.snapshot()
      const breathe = Math.sin(clock * 2.8) * 0.014 * w

      // 1. Subtle torso & cheerful head turn + cute tilt toward her raised right-hand camera (-X, +Z)
      if (this.bones.chest) {
        this.tmpEuler.set(-0.04 * w, -0.09 * w, -0.03 * w, 'YXZ')
        this.tmpQ.setFromEuler(this.tmpEuler)
        this.bones.chest.quaternion.multiply(this.tmpQ)
      }
      if (this.bones.neck) {
        this.tmpEuler.set(-0.04 * w, -0.07 * w, 0.04 * w, 'YXZ')
        this.tmpQ.setFromEuler(this.tmpEuler)
        this.bones.neck.quaternion.multiply(this.tmpQ)
      }
      if (this.bones.head) {
        this.tmpEuler.set(-0.015 * w + breathe * 0.35, -0.18 * w, 0.09 * w, 'YXZ')
        this.tmpQ.setFromEuler(this.tmpEuler)
        this.bones.head.quaternion.multiply(this.tmpQ)
      }

      // 2. Gentle right shoulder forward protraction so her arm extends cleanly forward without straining
      if (this.bones.shoulderR) {
        this.tmpEuler.set(0, -0.34 * w, -0.14 * w, 'YXZ')
        this.tmpQ.setFromEuler(this.tmpEuler)
        this.bones.shoulderR.quaternion.multiply(this.tmpQ)
      }

      this.root.updateMatrixWorld(true)
      this.tmpInvRoot.copy(this.root.matrixWorld).invert()
      const rootWorldQ = new T.Quaternion()
      this.root.getWorldQuaternion(rootWorldQ)

      // 3. Analytical 2-bone IK for Right Arm (holding miniature camera forward-right outside hair bounds)
      const { upperR, foreR, handR } = this.bones
      if (upperR && foreR && handR) {
        const shPos = this.rigPos(upperR, this.tmpInvRoot, new T.Vector3())
        const elPos = this.rigPos(foreR, this.tmpInvRoot, new T.Vector3())
        const hdPos = this.rigPos(handR, this.tmpInvRoot, new T.Vector3())
        const l1 = shPos.distanceTo(elPos)
        const l2 = elPos.distanceTo(hdPos)

        // Selfie hand target in rig space: clearly forward (+Z) and slightly elevated outside her bangs
        const targetR = new T.Vector3(-0.24, 1.015 + breathe, 0.285)
        const poleR = new T.Vector3(-0.58, -0.62, -0.22)
        const ikR = solveTwoBoneIK(shPos, targetR, l1, l2, poleR)

        this.aimBoneSegment(
          upperR,
          foreR,
          new T.Vector3().subVectors(ikR.elbow, shPos),
          w,
          this.tmpInvRoot,
          rootWorldQ,
        )
        this.aimBoneSegment(
          foreR,
          handR,
          new T.Vector3().subVectors(ikR.end, ikR.elbow),
          w,
          this.tmpInvRoot,
          rootWorldQ,
        )
      }

      // 4. Gentle playful lift for Left Arm (subtle poise beside cheek/collarbone, never stiff at side)
      const { upperL, foreL, handL } = this.bones
      if (upperL && foreL && handL) {
        this.root.updateMatrixWorld(true)
        const shPos = this.rigPos(upperL, this.tmpInvRoot, new T.Vector3())
        const elPos = this.rigPos(foreL, this.tmpInvRoot, new T.Vector3())
        const hdPos = this.rigPos(handL, this.tmpInvRoot, new T.Vector3())
        const l1 = shPos.distanceTo(elPos)
        const l2 = elPos.distanceTo(hdPos)

        const targetL = new T.Vector3(0.24, 0.84 - breathe * 0.5, 0.145)
        const poleL = new T.Vector3(0.65, -0.62, -0.25)
        const ikL = solveTwoBoneIK(shPos, targetL, l1, l2, poleL)

        this.aimBoneSegment(
          upperL,
          foreL,
          new T.Vector3().subVectors(ikL.elbow, shPos),
          w * 0.85,
          this.tmpInvRoot,
          rootWorldQ,
        )
        this.aimBoneSegment(
          foreL,
          handL,
          new T.Vector3().subVectors(ikL.end, ikL.elbow),
          w * 0.85,
          this.tmpInvRoot,
          rootWorldQ,
        )
      }
    }

    this.root.updateMatrixWorld(true)
    if (this.bones.handR) {
      this.bones.handR.getWorldPosition(outHandWorld)
    } else {
      outHandWorld.set(-0.24, 0.94, 0.24).applyMatrix4(this.root.matrixWorld)
    }
    // Exact center of Q-Sylvia's face (between eyes & nose, front surface of Head mesh)
    outFaceWorld.set(0, 1.15, 0.18).applyMatrix4(this.root.matrixWorld)
  }
}
