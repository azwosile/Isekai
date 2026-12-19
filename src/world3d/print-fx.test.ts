import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {
  BlueCloudPrintFX,
  createPrintUniforms,
  makeIdleSylviaNPRMaterial,
  makePrintableSylviaNPRMaterial,
  resolveQSylviaAoMask,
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
  assert.equal(u.uAoEnabled.value, 0)
  assert.equal(typeof BlueCloudPrintFX, 'function')
})

test('resolveQSylviaAoMask protects head/face and softens body/outfit AO weights', () => {
  assert.equal(resolveQSylviaAoMask('head', 'Sylvia | Head 4K'), 0.0)
  assert.equal(resolveQSylviaAoMask('Sylvia Head'), 0.0)
  assert.equal(resolveQSylviaAoMask('body', 'Sylvia | Body 4K'), 0.08)
  assert.equal(resolveQSylviaAoMask('Sylvia Body'), 0.08)
  assert.equal(resolveQSylviaAoMask('outfit', 'Sylvia | Outfit 4K'), 0.25)
  assert.equal(resolveQSylviaAoMask('Sylvia Outfit'), 0.25)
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
    0.0,
  )
  assert.ok(mat.isShaderMaterial)
  assert.equal(mat.uniforms.uPrintActive, shared.uPrintActive)
  assert.equal(mat.uniforms.uCutY, shared.uCutY)
  assert.equal(mat.uniforms.uBaseY, shared.uBaseY)
  assert.equal(mat.uniforms.uHeight, shared.uHeight)
  assert.equal(mat.uniforms.uAoEnabled, shared.uAoEnabled)
  assert.equal(mat.uniforms.aoMask?.value, 0.0)
  assert.match(mat.fragmentShader, /uCutY/)
  assert.match(mat.fragmentShader, /uPrintActive/)
  assert.match(mat.fragmentShader, /mix\(1\.0,\s*aoMask,\s*uAoEnabled\)/)
  mat.dispose()
})

test('makeIdleSylviaNPRMaterial omits discard and fbm and gates aoMask with uAoEnabled', () => {
  const uAoEnabled = { value: 1 }
  const mat = makeIdleSylviaNPRMaterial(
    null,
    new T.Vector3(0.4, 0.8, 0.4),
    new T.Vector3(1, 0.96, 0.9),
    new T.Vector3(0.5, 0.65, 0.85),
    1,
    0.08,
    uAoEnabled,
  )
  assert.ok(mat.isShaderMaterial)
  assert.equal(mat.uniforms.aoMask?.value, 0.08)
  assert.equal(mat.uniforms.uAoEnabled, uAoEnabled)
  assert.doesNotMatch(mat.fragmentShader, /\bdiscard\b/)
  assert.doesNotMatch(mat.fragmentShader, /\bfbm\b/)
  assert.match(mat.fragmentShader, /mix\(1\.0,\s*aoMask,\s*uAoEnabled\)/)
  mat.dispose()
})

test('BlueCloudPrintFX keeps ghost clones hidden when idle and toggles them only mid-print', () => {
  const prevWin = (globalThis as { window?: unknown }).window
  ;(globalThis as { window?: unknown }).window = { devicePixelRatio: 1 }
  try {
    const shared = createPrintUniforms()
    const root = new T.Group()
    const geo = new T.BoxGeometry(0.4, 1.5, 0.4)
    const count = geo.getAttribute('position').count
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(count * 4), 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(new Float32Array(count * 4).fill(0.25), 4))
    const bone = new T.Bone()
    const mesh = new T.SkinnedMesh(geo, new T.MeshBasicMaterial())
    mesh.add(bone)
    mesh.bind(new T.Skeleton([bone]))
    root.add(mesh)

    const fx = new BlueCloudPrintFX(root, 0.12, shared)
    assert.equal(fx.ghostClones.length, 2, 'should spawn depthTwin and ghostTwin')
    assert.ok(
      fx.ghostClones.every((c) => c.visible === false),
      'ghost clones must start hidden so idle gameplay renders 0 ghost triangles',
    )

    const anchor = new T.Vector3(0, 0.827, 7.5)
    fx.apply(0.45, 1.0, anchor, 0)
    assert.ok(
      fx.ghostClones.every((c) => c.visible === true),
      'ghost clones must become visible during active print rise',
    )

    fx.apply(1.0, 2.2, anchor, 0)
    assert.ok(
      fx.ghostClones.every((c) => c.visible === false),
      'ghost clones must hide immediately upon print completion',
    )

    fx.apply(0.0, 0.0, anchor, 0)
    assert.ok(
      fx.ghostClones.every((c) => c.visible === false),
      'ghost clones must remain hidden at p=0 standby',
    )

    // Verify all transparent additive VFX overlays preserve rt.a (ZeroFactor / OneFactor)
    const checkedMats = new Set<T.Material>()
    const inspectMat = (m: T.Material) => {
      if (!m.transparent || checkedMats.has(m)) return
      checkedMats.add(m)
      assert.equal(m.blending, T.CustomBlending)
      assert.equal(m.blendSrc, T.SrcAlphaFactor)
      assert.equal(m.blendDst, T.OneFactor)
      assert.equal(m.blendSrcAlpha, T.ZeroFactor)
      assert.equal(m.blendDstAlpha, T.OneFactor)
    }
    for (const clone of fx.ghostClones) inspectMat(clone.material as T.Material)
    fx.group.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) inspectMat(o.material as T.Material)
    })
    assert.equal(checkedMats.size, 9, 'all 9 additive print-fx materials should preserve rt.a')
    geo.dispose()
  } finally {
    if (prevWin === undefined) delete (globalThis as { window?: unknown }).window
    else (globalThis as { window?: unknown }).window = prevWin
  }
})
