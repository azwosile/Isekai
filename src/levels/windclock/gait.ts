import { Object3D, Quaternion, Vector3 } from 'three'

const right = new Vector3(1, 0, 0)
const tau = Math.PI * 2

// One full left/right cycle, in desk metres. Both the imported upper-body
// clip and the legs sample this phase, including across a walk/run change.
export function advanceStride(phase: number, metres: number, run: boolean) {
  return (phase + metres / (run ? 0.33 : 0.27)) % 1
}

function joint(node: Object3D) {
  const rest = node.quaternion.clone()
  const animated = rest.clone()
  const target = new Quaternion()
  const bend = new Quaternion()
  return {
    pose(angle: number, weight: number) {
      animated.copy(node.quaternion)
      target.copy(rest).multiply(bend.setFromAxisAngle(right, angle))
      node.quaternion.slerp(target, weight)
    },
    restore() { node.quaternion.copy(animated) },
  }
}

function leg(model: Object3D, side: 'L' | 'R') {
  const thigh = model.getObjectByName('Thigh_' + side)
  const shin = model.getObjectByName('Shin_' + side)
  const foot = model.getObjectByName('Foot_' + side)
  if (!thigh || !shin || !foot || !thigh.parent) return
  const hips = thigh.parent
  const upper = joint(thigh), lower = joint(shin), ankle = joint(foot)
  const a = shin.position.length(), b = foot.position.length()
  const axis = new Vector3(0, 1, 0).applyQuaternion(thigh.quaternion)
  const upperRest = Math.atan2(-axis.z, -axis.y)
  axis.set(0, 1, 0).applyQuaternion(shin.quaternion).applyQuaternion(thigh.quaternion)
  const lowerRest = Math.atan2(-axis.z, -axis.y)
  const sole = hips.position.y + thigh.position.y - a * Math.cos(upperRest) - b * Math.cos(lowerRest)
  return {
    pose(phase: number, run: boolean, weight: number, pitch: number, bob: number) {
      // Phase zero is mid-stance. Match ground speed through contact, roll
      // off the toe, then lift the knee on the return. Solve in rig units.
      const angle = tau * phase
      const sweep = Math.sin(angle)
      // Start folding the trailing knee just before toe-off. The front
      // leg extends sooner for heel contact.
      const swing = Math.max(0, -Math.cos(angle + 0.22) + 0.25) / 1.25
      const reach = -(run ? 0.27 : 0.223) * Math.tanh(1.58 * sweep)
      const lift = (run ? 0.179 : 0.124) * swing * swing + 0.014 * Math.max(0, sweep) + 0.003
      const drop = hips.position.y + thigh.position.y + bob / model.scale.y - sole - lift
      const forward = reach - hips.position.z
      const distance = Math.min(a + b - 1e-5, Math.hypot(forward, drop))
      const bend = Math.acos(Math.max(-1, (distance * distance - a * a - b * b) / (2 * a * b)))
      const hip = Math.atan2(-forward, drop) - Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend))
      const toe = sweep * (0.14 + 0.26 * swing) + 0.18 * swing
      upper.pose(hip - upperRest - pitch, weight)
      lower.pose(bend - (lowerRest - upperRest), weight)
      ankle.pose(toe - (hip + bend - lowerRest), weight)
    },
    restore() { upper.restore(); lower.restore(); ankle.restore() },
  }
}

// Restore the mixer result before the next evaluation. Three can skip writes
// when two consecutive samples have the same value.
export function createDeskLegs(model: Object3D) {
  const left = leg(model, 'L'), rightLeg = leg(model, 'R')
  if (!left || !rightLeg) return
  let posed = false
  return {
    pose(phase: number, run: boolean, weight: number, pitch: number, bob: number) {
      left.pose(phase, run, weight, pitch, bob)
      rightLeg.pose(phase + 0.5, run, weight, pitch, bob)
      posed = true
    },
    restore() {
      if (!posed) return
      left.restore()
      rightLeg.restore()
      posed = false
    },
  }
}
