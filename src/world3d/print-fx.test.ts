import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {
  BlueCloudPrintFX,
  createPrintUniforms,
  makePrintableSylviaNPRMaterial,
} from './print-fx.ts'

test('createPrintUniforms returns pure-solid idle defaults', () => {
  const u = createPrintUniforms()
  assert.equal(u.uTime.value, 0)
  assert.equal(u.uPrintActive.value, 0)
  assert.ok(u.uCutY.value > 1.0, 'idle uCutY should sit above model top')
  assert.equal(u.uCloudRise.value, 0)
  assert.equal(u.uGhostAlpha.value, 0)
  assert.equal(u.uFinishFlash.value, 0)
  assert.equal(u.uBaseY.value, 0)
  assert.ok(u.uHeight.value > 0)
  assert.equal(typeof BlueCloudPrintFX, 'function')
})

test('makePrintableSylviaNPRMaterial binds shared print uniforms by reference', () => {
  const shared = createPrintUniforms()
  const mat = makePrintableSylviaNPRMaterial(
    null,
    new T.Vector3(0.4, 0.8, 0.4),
    new T.Vector3(1, 0.96, 0.9),
    new T.Vector3(0.5, 0.65, 0.85),
    1,
    shared,
  )
  assert.ok(mat.isShaderMaterial)
  assert.equal(mat.uniforms.uPrintActive, shared.uPrintActive)
  assert.equal(mat.uniforms.uCutY, shared.uCutY)
  assert.equal(mat.uniforms.uBaseY, shared.uBaseY)
  assert.equal(mat.uniforms.uHeight, shared.uHeight)
  assert.match(mat.fragmentShader, /uCutY/)
  assert.match(mat.fragmentShader, /uPrintActive/)
  mat.dispose()
})
