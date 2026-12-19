import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {
  IGPU_HINT_TEXT,
  PRESERVE_AO_ADDITIVE_BLEND,
  PRESERVE_AO_NORMAL_BLEND,
  QUALITY_MAX_DPR,
  QUALITY_MIN_SCALE,
  QUALITY_PIXEL_BUDGETS,
  SOFT_ANIME_OUTLINE_DEFAULT,
  classifyGpuRenderer,
  createAdaptiveScaleGovernor,
  enableDisplaySrgbInOffscreenRt,
  resolveSoftAnimeOutlineConfig,
  shortenGpuName,
} from './gpu-ao.ts'

test('quality budgets, DPR caps, and scale floors stay monotonically ordered', () => {
  assert.ok(QUALITY_PIXEL_BUDGETS[0] < QUALITY_PIXEL_BUDGETS[1])
  assert.ok(QUALITY_PIXEL_BUDGETS[1] < QUALITY_PIXEL_BUDGETS[2])
  assert.ok(QUALITY_MAX_DPR[0] < QUALITY_MAX_DPR[1])
  assert.ok(QUALITY_MAX_DPR[1] < QUALITY_MAX_DPR[2])
  assert.ok(QUALITY_MIN_SCALE[0] <= QUALITY_MIN_SCALE[1])
  assert.ok(QUALITY_MIN_SCALE[1] <= QUALITY_MIN_SCALE[2])
})

test('classifyGpuRenderer distinguishes software, Intel/AMD iGPU, entry dGPU, and high-end dGPU', () => {
  const sw = classifyGpuRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader)')
  assert.equal(sw.isSoftware, true)
  assert.equal(sw.isIntegrated, false)
  assert.equal(sw.recommendedQuality, 0)
  assert.equal(sw.igpuHint, null)

  const intel = classifyGpuRenderer('ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0 ps_5_0, D3D11)')
  assert.equal(intel.isSoftware, false)
  assert.equal(intel.isIntegrated, true)
  assert.equal(intel.recommendedQuality, 1)
  assert.equal(intel.igpuHint, IGPU_HINT_TEXT)

  const amdIgpu = classifyGpuRenderer('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11, D3D11)')
  assert.equal(amdIgpu.isIntegrated, true)
  assert.equal(amdIgpu.recommendedQuality, 1)
  assert.equal(amdIgpu.igpuHint, IGPU_HINT_TEXT)

  const entryDgpu = classifyGpuRenderer('ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11, D3D11)')
  assert.equal(entryDgpu.isDiscrete, true)
  assert.equal(entryDgpu.isIntegrated, false)
  assert.equal(entryDgpu.recommendedQuality, 1)
  assert.equal(entryDgpu.igpuHint, null)

  const highEnd = classifyGpuRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Laptop GPU Direct3D11, D3D11)')
  assert.equal(highEnd.isDiscrete, true)
  assert.equal(highEnd.isIntegrated, false)
  assert.equal(highEnd.recommendedQuality, 2)
  assert.equal(highEnd.igpuHint, null)

  assert.equal(
    shortenGpuName('ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0 ps_5_0, D3D11)'),
    'Intel(R) Graphics',
  )
})

test('createAdaptiveScaleGovernor scales down smoothly under sustained load and recovers when fast', () => {
  const gov = createAdaptiveScaleGovernor(true)
  assert.equal(gov.enabled, true)
  assert.equal(gov.scale, 1.0)

  // Warmup window prevents premature resize churn
  for (let i = 0; i < 40; i++) {
    assert.equal(gov.sample(0.04, 1), false)
  }
  assert.equal(gov.scale, 1.0)

  // Sustained slow frames (~36ms) after warmup trigger smooth downscale toward floor
  let steppedDown = false
  for (let i = 0; i < 120; i++) {
    if (gov.sample(0.036, 1)) steppedDown = true
  }
  assert.equal(steppedDown, true)
  assert.ok(gov.scale < 1.0 && gov.scale >= QUALITY_MIN_SCALE[1])

  // Tab-switch huge dt spikes (>120ms) are ignored
  const beforeSpike = gov.scale
  assert.equal(gov.sample(0.5, 1), false)
  assert.equal(gov.scale, beforeSpike)

  // Sustained fast frames (~10ms) smoothly restore toward 1.0 over several hysteresis windows
  let steppedUp = false
  for (let i = 0; i < 1600; i++) {
    if (gov.sample(0.01, 1)) steppedUp = true
  }
  assert.equal(steppedUp, true)
  assert.equal(gov.scale, 1.0)

  // Disabling adaptive scaling resets scale to 1.0 immediately
  for (let i = 0; i < 160; i++) gov.sample(0.04, 2)
  assert.ok(gov.scale < 1.0)
  assert.equal(gov.setEnabled(false), true)
  assert.equal(gov.scale, 1.0)
  assert.equal(gov.sample(0.04, 2), false)
})

test('AO-preserving blend presets keep RGB factors while freezing destination alpha', () => {
  assert.equal(PRESERVE_AO_NORMAL_BLEND.blending, T.CustomBlending)
  assert.equal(PRESERVE_AO_NORMAL_BLEND.blendSrc, T.SrcAlphaFactor)
  assert.equal(PRESERVE_AO_NORMAL_BLEND.blendDst, T.OneMinusSrcAlphaFactor)
  assert.equal(PRESERVE_AO_NORMAL_BLEND.blendEquationAlpha, T.AddEquation)
  assert.equal(PRESERVE_AO_NORMAL_BLEND.blendSrcAlpha, T.ZeroFactor)
  assert.equal(PRESERVE_AO_NORMAL_BLEND.blendDstAlpha, T.OneFactor)

  assert.equal(PRESERVE_AO_ADDITIVE_BLEND.blending, T.CustomBlending)
  assert.equal(PRESERVE_AO_ADDITIVE_BLEND.blendSrc, T.SrcAlphaFactor)
  assert.equal(PRESERVE_AO_ADDITIVE_BLEND.blendDst, T.OneFactor)
  assert.equal(PRESERVE_AO_ADDITIVE_BLEND.blendEquationAlpha, T.AddEquation)
  assert.equal(PRESERVE_AO_ADDITIVE_BLEND.blendSrcAlpha, T.ZeroFactor)
  assert.equal(PRESERVE_AO_ADDITIVE_BLEND.blendDstAlpha, T.OneFactor)
})

test('resolveSoftAnimeOutlineConfig preserves defaults, toggles cleanly, and clamps bounds', () => {
  assert.equal(SOFT_ANIME_OUTLINE_DEFAULT.enabled, true)
  assert.equal(SOFT_ANIME_OUTLINE_DEFAULT.opacity, 0.56)
  assert.equal(SOFT_ANIME_OUTLINE_DEFAULT.width, 1.0)
  assert.equal(SOFT_ANIME_OUTLINE_DEFAULT.creaseStrength, 0.44)
  assert.equal(SOFT_ANIME_OUTLINE_DEFAULT.charBoost, 1.08)

  const disabled = resolveSoftAnimeOutlineConfig(false)
  assert.equal(disabled.enabled, false)
  assert.equal(disabled.opacity, SOFT_ANIME_OUTLINE_DEFAULT.opacity)

  const clamped = resolveSoftAnimeOutlineConfig({
    opacity: 9,
    width: 0.1,
    silStrength: -2,
    creaseStrength: 5,
    charBoost: 99,
  })
  assert.equal(clamped.enabled, true)
  assert.equal(clamped.opacity, 1)
  assert.equal(clamped.width, 0.5)
  assert.equal(clamped.silStrength, 0)
  assert.equal(clamped.creaseStrength, 2)
  assert.equal(clamped.charBoost, 2)
})

test('enableDisplaySrgbInOffscreenRt patches built-in materials once and preserves AO alpha on transparent decals', () => {
  const g = new T.Group()
  const stdMat = new T.MeshStandardMaterial({ color: 0xffffff })
  const decalMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true })
  const customMat = new T.ShaderMaterial()
  g.add(new T.Mesh(new T.BoxGeometry(), stdMat))
  g.add(new T.Mesh(new T.PlaneGeometry(), decalMat))
  g.add(new T.Mesh(new T.PlaneGeometry(), customMat))

  const uRtActive = { value: 0 }
  enableDisplaySrgbInOffscreenRt(g, uRtActive)
  enableDisplaySrgbInOffscreenRt(g, uRtActive) // idempotent

  assert.equal((stdMat.userData as { __srgbRtPatched?: boolean }).__srgbRtPatched, true)
  assert.equal(stdMat.customProgramCacheKey().includes('rt-srgb-v1'), true)
  assert.equal(decalMat.blending, T.CustomBlending)
  assert.equal(decalMat.blendDstAlpha, T.OneFactor)
  assert.equal((customMat.userData as { __srgbRtPatched?: boolean }).__srgbRtPatched, undefined)
})
