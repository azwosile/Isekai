import * as T from 'three'
import { ARCHIVE_CABINET_BLOCK, ARCHIVE_WALK_SOLIDS } from '../../world3d/archive-collision.ts'
import {
  EP6_RUN_SPEED,
  EP6_WALK_SPEED,
  type Ep6RoamingActor,
} from '../../world3d/ep6-actor.ts'
import { livingSolids, type Block } from '../../../experiments/modern-room/living-solids.ts'
import {
  ground as roomGround,
  slide as roomSlide,
  walkable,
} from '../../../experiments/modern-room/walk-space.ts'
import {
  APPROACH_DURATION,
  BEDROOM_RUG_SPAWN,
  PASSAGE_STAGE_ANCHOR,
  type PlayerPoseXZ,
} from './state-machine.ts'
import { ROAM_INITIAL_CAMERA } from './wakeup-pose.ts'

const PI = Math.PI
const { abs, atan2, cos, hypot, sin } = Math
const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp

function wrapAngle(a: number): number {
  let r = a
  while (r > PI) r -= PI * 2
  while (r < -PI) r += PI * 2
  return r
}

function smooth(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Full apartment camera collision solids matching `src/world3d/whitetide-stage.ts`
 * so the third-person camera never clips through walls, headboard, wardrobe, or living room furniture.
 */
const CAMERA_SOLIDS: readonly Block[] = [
  [-4, -3.31, -3, 4.02, 3.2],
  [-3.42, 3.5, -3, -2.48, 3.2],
  [3.31, 3.57, -2.7, -0.769, 3.1],
  [3.31, 3.57, 0.535, 4.05, 3.1],
  [3.3, 3.6, -0.81, 0.59, 3.1, 2.186],
  [3.49, 6, 0.78, 4.1, 3.1],
  [3.5, 6, -3, -1.62, 3.1],
  [5.68, 6, -1.8, 1, 3.1],
  [-3.18, -0.925, -1.98, -0.82, 1.52],
  [-0.945, -0.16, -1.8, -1.15, 1.68],
  [-3.36, -1.86, 3.322, 4, 2.58],
  ...livingSolids,
  ARCHIVE_CABINET_BLOCK,
]

export function clampCameraRay(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  pad = 0.18,
): number {
  let best = maxDist
  for (let i = 0; i < CAMERA_SOLIDS.length; i++) {
    const b = CAMERA_SOLIDS[i]!
    const minX = b[0] - pad
    const maxX = b[1] + pad
    const minZ = b[2] - pad
    const maxZ = b[3] + pad
    const maxY = b[4] + pad
    const minY = (b[5] ?? -0.5) - pad
    let tMin = 0
    let tMax = best
    if (abs(dx) < 1e-6) {
      if (ox < minX || ox > maxX) continue
    } else {
      const inv = 1 / dx
      let t1 = (minX - ox) * inv
      let t2 = (maxX - ox) * inv
      if (t1 > t2) [t1, t2] = [t2, t1]
      if (t1 > tMin) tMin = t1
      if (t2 < tMax) tMax = t2
      if (tMin > tMax) continue
    }
    if (abs(dy) < 1e-6) {
      if (oy < minY || oy > maxY) continue
    } else {
      const inv = 1 / dy
      let t1 = (minY - oy) * inv
      let t2 = (maxY - oy) * inv
      if (t1 > t2) [t1, t2] = [t2, t1]
      if (t1 > tMin) tMin = t1
      if (t2 < tMax) tMax = t2
      if (tMin > tMax) continue
    }
    if (abs(dz) < 1e-6) {
      if (oz < minZ || oz > maxZ) continue
    } else {
      const inv = 1 / dz
      let t1 = (minZ - oz) * inv
      let t2 = (maxZ - oz) * inv
      if (t1 > t2) [t1, t2] = [t2, t1]
      if (t1 > tMin) tMin = t1
      if (t2 < tMax) tMax = t2
      if (tMin > tMax) continue
    }
    if (tMin > 0.02 && tMin < best) best = tMin
  }
  return best
}

export interface RoamInput {
  readonly forward: number
  readonly right: number
  readonly run: boolean
  readonly orbitYawDelta: number
}

export interface RoamController {
  readonly getPose: () => PlayerPoseXZ
  readonly getCameraOrbit: () => { yaw: number; pitch: number; dist: number }
  readonly resetToBedroomSpawn: () => void
  readonly teleportTo: (x: number, z: number, yaw?: number) => boolean
  readonly addOrbitDelta: (dYaw: number, dPitch: number) => void
  readonly addZoomDelta: (dDist: number) => void
  readonly stepRoam: (
    input: RoamInput,
    clock: number,
    dt: number,
    camera: T.PerspectiveCamera,
  ) => void
  readonly beginApproach: (camera: T.PerspectiveCamera) => void
  readonly stepApproach: (
    approachTime: number,
    clock: number,
    dt: number,
    camera: T.PerspectiveCamera,
    cutsceneStartEye: T.Vector3,
    cutsceneStartTarget: T.Vector3,
  ) => void
}

export function createRoamController(actor: Ep6RoamingActor): RoamController {
  const pos = new T.Vector3(BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.y, BEDROOM_RUG_SPAWN.z)
  let yaw = BEDROOM_RUG_SPAWN.yaw
  let camYaw: number = ROAM_INITIAL_CAMERA.yaw
  let camPitch: number = ROAM_INITIAL_CAMERA.pitch
  let camDist: number = ROAM_INITIAL_CAMERA.dist
  let moveWeight = 0
  let runBlend = 0
  let smoothDist = camDist

  // Approach interpolation snapshots
  const approachStartPos = new T.Vector3()
  let approachStartYaw = 0
  const approachStartCamEye = new T.Vector3()
  const approachStartCamTarget = new T.Vector3()
  let approachStartFov = 44
  const approachPrevPos = new T.Vector3()

  const tmpTarget = new T.Vector3()
  const tmpEye = new T.Vector3()

  function syncActorTransform(): void {
    actor.root.position.set(pos.x, pos.y, pos.z)
    actor.root.rotation.set(0, yaw, 0)
    actor.footShadow.visible = true
    if (actor.footShadow.material instanceof T.ShaderMaterial) {
      actor.footShadow.material.opacity = 1
    }
  }

  function resetToBedroomSpawn(): void {
    pos.set(BEDROOM_RUG_SPAWN.x, BEDROOM_RUG_SPAWN.y, BEDROOM_RUG_SPAWN.z)
    yaw = BEDROOM_RUG_SPAWN.yaw
    camYaw = ROAM_INITIAL_CAMERA.yaw
    camPitch = ROAM_INITIAL_CAMERA.pitch
    camDist = ROAM_INITIAL_CAMERA.dist
    smoothDist = camDist
    moveWeight = 0
    runBlend = 0
    actor.resetLocomotion()
    syncActorTransform()
  }

  function teleportTo(x: number, z: number, nextYaw?: number): boolean {
    if (!walkable(x, z, 0, ARCHIVE_WALK_SOLIDS)) return false
    pos.set(x, roomGround(x, z), z)
    if (typeof nextYaw === 'number' && Number.isFinite(nextYaw)) {
      yaw = wrapAngle(nextYaw)
      // Frame from a clean 3/4 diagonal angle so Sylvia AND props ahead (such as the west workMat Polaroid)
      // are both unobstructed in the shot instead of hiding the camera behind her silver hair.
      camYaw = wrapAngle(yaw - 0.58)
      camPitch = 0.25
    }
    moveWeight = 0
    runBlend = 0
    actor.resetLocomotion()
    syncActorTransform()
    return true
  }

  function addOrbitDelta(dYaw: number, dPitch: number): void {
    camYaw = wrapAngle(camYaw + dYaw)
    camPitch = clamp(camPitch + dPitch, -0.14, 0.72)
  }

  function addZoomDelta(dDist: number): void {
    camDist = clamp(camDist + dDist, 1.35, 3.6)
  }

  function applyRoamCamera(camera: T.PerspectiveCamera, dt: number): void {
    // Subtle over-the-shoulder right offset keeps the path & interactive props ahead unobscured by Sylvia's silhouette.
    const rightX = -cos(camYaw)
    const rightZ = sin(camYaw)
    const shoulder = ROAM_INITIAL_CAMERA.shoulderOffset
    tmpTarget.set(
      pos.x + rightX * shoulder,
      pos.y + ROAM_INITIAL_CAMERA.targetHeight,
      pos.z + rightZ * shoulder,
    )
    const cosP = cos(camPitch)
    const dirX = -cosP * sin(camYaw)
    const dirY = sin(camPitch)
    const dirZ = -cosP * cos(camYaw)
    const safeDist = clampCameraRay(
      tmpTarget.x,
      tmpTarget.y,
      tmpTarget.z,
      dirX,
      dirY,
      dirZ,
      camDist,
      0.18,
    )
    const clampedDist = Math.max(0.9, safeDist)
    // Pull in immediately when occluded. Ease back out once the view is clear.
    smoothDist = dt > 0 && clampedDist > smoothDist
      ? T.MathUtils.damp(smoothDist, clampedDist, 14, dt)
      : clampedDist

    camera.position.set(
      tmpTarget.x + dirX * smoothDist,
      clamp(tmpTarget.y + dirY * smoothDist, 0.45, 2.7),
      tmpTarget.z + dirZ * smoothDist,
    )
    camera.up.set(0, 1, 0)
    camera.lookAt(tmpTarget)
    if (Math.abs(camera.fov - 44) > 0.05) {
      camera.fov = dt > 0 ? T.MathUtils.damp(camera.fov, 44, 8, dt) : 44
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }

  function stepRoam(
    input: RoamInput,
    clock: number,
    dt: number,
    camera: T.PerspectiveCamera,
  ): void {
    if (Math.abs(input.orbitYawDelta) > 1e-5) {
      camYaw = wrapAngle(camYaw + input.orbitYawDelta * dt)
    }

    const fwdX = sin(camYaw)
    const fwdZ = cos(camYaw)
    const rightX = -cos(camYaw)
    const rightZ = sin(camYaw)

    let moveX = fwdX * input.forward + rightX * input.right
    let moveZ = fwdZ * input.forward + rightZ * input.right
    const mag = hypot(moveX, moveZ)
    const moving = mag > 1e-3

    const targetMoveWeight = moving ? 1 : 0
    const targetRunBlend = moving && input.run ? 1 : 0
    moveWeight = T.MathUtils.damp(moveWeight, targetMoveWeight, moving ? 11 : 14, dt)
    runBlend = T.MathUtils.damp(runBlend, targetRunBlend, 9, dt)

    let distMoved = 0
    let yawRate = 0
    if (moving) {
      moveX /= mag
      moveZ /= mag
      const desiredYaw = atan2(moveX, moveZ)
      const deltaYaw = wrapAngle(desiredYaw - yaw)
      const prevYaw = yaw
      yaw = wrapAngle(yaw + deltaYaw * (1 - Math.exp(-12 * dt)))
      yawRate = dt > 1e-4 ? wrapAngle(yaw - prevYaw) / dt : 0

      const speed = lerp(EP6_WALK_SPEED, EP6_RUN_SPEED, runBlend) * moveWeight
      const oldX = pos.x
      const oldZ = pos.z
      roomSlide(pos, moveX * speed * dt, moveZ * speed * dt, ARCHIVE_WALK_SOLIDS)
      distMoved = hypot(pos.x - oldX, pos.z - oldZ)
    }

    pos.y = roomGround(pos.x, pos.z)
    syncActorTransform()
    actor.update(distMoved, moveWeight, runBlend, clock, dt, yawRate)
    applyRoamCamera(camera, dt)
  }

  function beginApproach(camera: T.PerspectiveCamera): void {
    approachStartPos.copy(pos)
    approachPrevPos.copy(pos)
    approachStartYaw = yaw
    approachStartCamEye.copy(camera.position)
    approachStartCamTarget.set(pos.x, pos.y + ROAM_INITIAL_CAMERA.targetHeight, pos.z)
    approachStartFov = camera.fov
    actor.setWave(false)
  }

  function stepApproach(
    approachTime: number,
    clock: number,
    dt: number,
    camera: T.PerspectiveCamera,
    cutsceneStartEye: T.Vector3,
    cutsceneStartTarget: T.Vector3,
  ): void {
    const k = smooth(0, APPROACH_DURATION, approachTime)
    pos.set(
      lerp(approachStartPos.x, PASSAGE_STAGE_ANCHOR.x, k),
      lerp(approachStartPos.y, PASSAGE_STAGE_ANCHOR.y, k),
      lerp(approachStartPos.z, PASSAGE_STAGE_ANCHOR.z, k),
    )
    const yawDiff = wrapAngle(PASSAGE_STAGE_ANCHOR.yaw - approachStartYaw)
    const prevYaw = yaw
    yaw = wrapAngle(approachStartYaw + yawDiff * k)
    const yawRate = dt > 1e-4 ? wrapAngle(yaw - prevYaw) / dt : 0

    const stepDist = hypot(pos.x - approachPrevPos.x, pos.z - approachPrevPos.z)
    approachPrevPos.copy(pos)

    // Smoothly walk up to the staging spot and settle into Rest right as Passage-EP6 begins
    const walkWeight = sin(PI * clamp(approachTime / APPROACH_DURATION, 0, 1)) * 0.85
    syncActorTransform()
    actor.update(stepDist, walkWeight, 0, clock, dt, yawRate)

    tmpEye.copy(approachStartCamEye).lerp(cutsceneStartEye, k)
    tmpTarget.copy(approachStartCamTarget).lerp(cutsceneStartTarget, k)
    camera.position.copy(tmpEye)
    camera.up.set(0, 1, 0)
    camera.lookAt(tmpTarget)
    const nextFov = lerp(approachStartFov, 38, k)
    if (Math.abs(camera.fov - nextFov) > 0.02) {
      camera.fov = nextFov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }

  return {
    getPose: () => ({ x: pos.x, y: pos.y, z: pos.z, yaw }),
    getCameraOrbit: () => ({ yaw: camYaw, pitch: camPitch, dist: camDist }),
    resetToBedroomSpawn,
    teleportTo,
    addOrbitDelta,
    addZoomDelta,
    stepRoam,
    beginApproach,
    stepApproach,
  }
}
