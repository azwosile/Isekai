import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { solveTwoBoneIK } from './pose-ik.ts'
import {
  evaluateCinemaCamera,
  evaluateSelfieFrame,
  HERO_PHOTO,
  SEAM_ANCHOR,
  SELFIE_STICK_TARGET,
  SELFIE_TIMELINE,
} from './timeline.ts'

test('solveTwoBoneIK reaches target accurately and preserves segment lengths', () => {
  const root = new T.Vector3(-0.113, 0.879, -0.007)
  const target = new T.Vector3(-0.245, 0.945, 0.245)
  const l1 = 0.1622
  const l2 = 0.1141
  const pole = new T.Vector3(-0.55, -0.68, -0.22)

  const res = solveTwoBoneIK(root, target, l1, l2, pole)
  assert.ok(Math.abs(root.distanceTo(res.elbow) - l1) < 1e-5, 'upper arm length preserved')
  assert.ok(Math.abs(res.elbow.distanceTo(res.end) - l2) < 1e-5, 'forearm length preserved')
  assert.ok(res.end.distanceTo(target) < 0.02, 'hand reaches close to selfie target within limb span')
  assert.ok(res.elbow.y < Math.max(root.y, res.end.y), 'elbow bends naturally downward along pole hint')
})

test('Selfie Polaroid landing anchor sits strictly beside HERO_PHOTO with zero overlap', () => {
  const heroLeft = HERO_PHOTO.x - HERO_PHOTO.borderW * 0.5
  const selfieRight = SELFIE_STICK_TARGET.x + SELFIE_STICK_TARGET.w * 0.5
  const gap = heroLeft - selfieRight

  assert.ok(gap > 0.002 && gap < 0.02, `expected tight 2..20 mm seam gap, got ${(gap * 1000).toFixed(1)} mm`)
  assert.ok(SEAM_ANCHOR.x > selfieRight && SEAM_ANCHOR.x < heroLeft, 'seam sits squarely between both photos')
})

test('timeline beats progress cleanly without missing shutter, stick, cross, or 2D arrival', () => {
  const pre = evaluateSelfieFrame(0.8)
  assert.equal(pre.phase.id, 'establish')
  assert.equal(pre.absorbProgress, 0)
  assert.equal(pre.actorArrived2D, false)

  const shutter = evaluateSelfieFrame(SELFIE_TIMELINE.shutterAt + 0.01)
  assert.equal(shutter.phase.id, 'shutter-absorb')
  assert.ok(shutter.flashAlpha > 0.8, 'flash blooms right at shutter')

  const midAbsorb = evaluateSelfieFrame(2.2)
  assert.ok(midAbsorb.absorbProgress > 0.3 && midAbsorb.absorbProgress < 0.95)
  assert.ok(midAbsorb.ejectProgress > 0.1)

  const stuck = evaluateSelfieFrame(4.3)
  assert.equal(stuck.phase.id, 'seam-cross')
  assert.equal(stuck.flightProgress, 1)
  assert.ok(stuck.seamGlow > 0.3)
  assert.equal(stuck.actorArrived2D, false)

  const arrived = evaluateSelfieFrame(SELFIE_TIMELINE.arrive2DAt + 0.05)
  assert.equal(arrived.actorArrived2D, true)
  assert.ok(arrived.arrivalBurst2D > 0.5)
  assert.ok(arrived.drainProgress > 0.6)

  const done = evaluateSelfieFrame(SELFIE_TIMELINE.diveEnd + 0.2)
  assert.equal(done.in2DPlay, true)
  assert.equal(done.overlay2DOpacity, 1)
})

test('cinema camera path is continuous with zero hard cuts across every beat boundary', () => {
  const eyeA = new T.Vector3()
  const lookA = new T.Vector3()
  const eyeB = new T.Vector3()
  const lookB = new T.Vector3()
  const pol = new T.Vector3(SELFIE_STICK_TARGET.x, SELFIE_STICK_TARGET.y, SELFIE_STICK_TARGET.z)

  for (let ms = 0; ms < 7580; ms += 20) {
    const t0 = ms / 1000
    const t1 = (ms + 20) / 1000
    evaluateCinemaCamera(t0, 40, 16 / 9, pol, eyeA, lookA)
    evaluateCinemaCamera(t1, 40, 16 / 9, pol, eyeB, lookB)
    const eyeJump = eyeA.distanceTo(eyeB)
    const lookJump = lookA.distanceTo(lookB)
    assert.ok(eyeJump < 0.06, `camera eye jump ${eyeJump.toFixed(4)} at t=${t0}`)
    assert.ok(lookJump < 0.06, `camera look jump ${lookJump.toFixed(4)} at t=${t0}`)
  }
})
