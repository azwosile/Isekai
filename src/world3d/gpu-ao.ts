import * as T from 'three'
import type { GpuQualityTier } from '../bridge/integration.ts'

export interface GpuHardwareInfo {
  readonly rendererRaw: string
  readonly rendererShort: string
  readonly vendorRaw: string
  readonly isSoftware: boolean
  readonly isDiscrete: boolean
  readonly isIntegrated: boolean
  readonly igpuHint: string | null
  readonly recommendedQuality: GpuQualityTier
  readonly maxSamples: number
}

export const QUALITY_LABELS: readonly [string, string, string] = [
  '流畅（无 AO）',
  '平衡（8-tap AO）',
  '极清（16-tap AO）',
]

export const QUALITY_PIXEL_BUDGETS: readonly [number, number, number] = [920_000, 1_350_000, 2_200_000]
export const QUALITY_MAX_DPR: readonly [number, number, number] = [1.0, 1.25, 1.5]
export const QUALITY_MIN_SCALE: readonly [number, number, number] = [0.72, 0.75, 0.78]

export const IGPU_HINT_TEXT = '核显运行中 · 可在 Windows 图形设置指定高性能独显'

/**
 * Blend presets for transparent / additive overlays rendered into the offscreen AO target.
 * Keeps standard RGB compositing intact while leaving `rt.a` (the per-surface AO mask) untouched.
 */
export const PRESERVE_AO_NORMAL_BLEND = {
  blending: T.CustomBlending,
  blendEquation: T.AddEquation,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendEquationAlpha: T.AddEquation,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
} as const

export const PRESERVE_AO_ADDITIVE_BLEND = {
  blending: T.CustomBlending,
  blendEquation: T.AddEquation,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneFactor,
  blendEquationAlpha: T.AddEquation,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
} as const

export interface SoftAnimeOutlineConfig {
  readonly enabled: boolean
  readonly opacity: number
  readonly width: number
  readonly silStrength: number
  readonly creaseStrength: number
  readonly charBoost: number
}

/**
 * Default "柔和二次元" (Soft Anime) screen-space depth + normal ink outline parameters.
 * Applied uniformly in the MSAA Contact AO resolve pass so every 3D model (characters,
 * room architecture, furniture, tabletop props) receives cohesive tinted ink contours
 * with automatic face/skin interior protection via `rt.a` (`aoMask`).
 */
export const SOFT_ANIME_OUTLINE_DEFAULT: SoftAnimeOutlineConfig = {
  enabled: true,
  opacity: 0.56,
  width: 1.0,
  silStrength: 1.0,
  creaseStrength: 0.44,
  charBoost: 1.08,
}

function clampUnit(v: number, minVal: number, maxVal: number): number {
  if (!Number.isFinite(v)) return minVal
  return Math.max(minVal, Math.min(maxVal, v))
}

export function resolveSoftAnimeOutlineConfig(
  patch?: Partial<SoftAnimeOutlineConfig> | boolean,
  base: SoftAnimeOutlineConfig = SOFT_ANIME_OUTLINE_DEFAULT,
): SoftAnimeOutlineConfig {
  if (typeof patch === 'boolean') {
    return { ...base, enabled: patch }
  }
  if (!patch) return { ...base }
  return {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : base.enabled,
    opacity: patch.opacity !== undefined ? clampUnit(patch.opacity, 0, 1) : base.opacity,
    width: patch.width !== undefined ? clampUnit(patch.width, 0.5, 2.5) : base.width,
    silStrength: patch.silStrength !== undefined ? clampUnit(patch.silStrength, 0, 2) : base.silStrength,
    creaseStrength: patch.creaseStrength !== undefined ? clampUnit(patch.creaseStrength, 0, 2) : base.creaseStrength,
    charBoost: patch.charBoost !== undefined ? clampUnit(patch.charBoost, 0.5, 2) : base.charBoost,
  }
}

/**
 * Patches Three.js built-in materials (`MeshStandardMaterial`, `MeshBasicMaterial`, etc.)
 * inside a mixed display-sRGB scene so they still apply `sRGBTransferOETF` when rendered
 * into an offscreen RGBA8 AO/outline `WebGLRenderTarget` (`uRtActive.value > 0.5`), while
 * staying a no-op when rendering directly to the default framebuffer (`uRtActive.value = 0`).
 * Transparent normal-blended decals also preserve destination `rt.a` (`aoMask`).
 */
export function enableDisplaySrgbInOffscreenRt(
  root: T.Object3D,
  uRtActive: { value: number },
): void {
  const visited = new Set<T.Material>()
  root.traverse((obj) => {
    if (!(obj as T.Mesh).isMesh) return
    const mesh = obj as T.Mesh
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of mats) {
      if (!mat || visited.has(mat)) continue
      visited.add(mat)
      if (mat instanceof T.ShaderMaterial || mat.colorWrite === false) continue

      const ud = mat.userData as { __srgbRtPatched?: boolean; __srgbRtUniform?: { value: number } }
      ud.__srgbRtUniform = uRtActive
      if (mat.transparent && mat.blending === T.NormalBlending) {
        Object.assign(mat, PRESERVE_AO_NORMAL_BLEND)
      }
      if (ud.__srgbRtPatched) continue
      ud.__srgbRtPatched = true

      const prevCompile = mat.onBeforeCompile
      const prevCacheKey = mat.customProgramCacheKey
      mat.customProgramCacheKey = () => `${prevCacheKey.call(mat)}|rt-srgb-v1`
      mat.onBeforeCompile = (shader, renderer) => {
        prevCompile.call(mat, shader, renderer)
        shader.uniforms.uRtSrgbEncode = ud.__srgbRtUniform!
        if (!shader.fragmentShader.includes('uRtSrgbEncode')) {
          shader.fragmentShader = `uniform float uRtSrgbEncode;\n${shader.fragmentShader}`
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <colorspace_fragment>',
            `#include <colorspace_fragment>
            if (uRtSrgbEncode > 0.5) {
              gl_FragColor = sRGBTransferOETF(gl_FragColor);
            }`,
          )
        }
      }
      mat.needsUpdate = true
    }
  })
}

export function shortenGpuName(raw: string): string {
  const angleMatch = /ANGLE \([^,]+,\s*([^,]+)/.exec(raw)
  const core = (angleMatch ? angleMatch[1]! : raw)
    .replace(/\s*\(0x[0-9A-Fa-f]+\)|\s*Direct3D\d+.*|\s*vs_\d.*|\s*ps_\d.*/g, '')
    .trim()
  return core.length > 38 ? `${core.slice(0, 36)}…` : core
}

export function classifyGpuRenderer(rendererRaw: string): {
  readonly isSoftware: boolean
  readonly isDiscrete: boolean
  readonly isIntegrated: boolean
  readonly igpuHint: string | null
  readonly recommendedQuality: GpuQualityTier
} {
  const isSoftware = /swiftshader|llvmpipe|software|microsoft basic render/i.test(rendererRaw)
  const isDiscrete =
    !isSoftware && /nvidia|geforce|rtx|gtx|radeon rx|radeon pro|arc [ab]\d|apple m\d/i.test(rendererRaw)
  const isHighEndDiscrete =
    !isSoftware &&
    /rtx\s*[3-9]\d{2,3}|radeon\s+rx\s*[6-9]\d{2,3}|apple\s+m[2-9]\s+(pro|max|ultra)/i.test(rendererRaw)
  const isIntegrated =
    !isSoftware &&
    !isDiscrete &&
    /intel|iris|uhd|hd graphics|radeon\(tm\) graphics|vega|680m|780m|890m|mali|adreno/i.test(rendererRaw)
  // Default to balanced L=1 for typical hardware & iGPUs; auto-select L=2 only on unambiguous high-end dGPUs.
  const recommendedQuality: GpuQualityTier = isSoftware ? 0 : isHighEndDiscrete ? 2 : 1
  return {
    isSoftware,
    isDiscrete,
    isIntegrated,
    igpuHint: isIntegrated ? IGPU_HINT_TEXT : null,
    recommendedQuality,
  }
}

export function detectHardwareGpu(renderer: T.WebGLRenderer): GpuHardwareInfo {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const rendererRaw = ext
    ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
    : String(gl.getParameter(gl.RENDERER) ?? 'WebGL2 GPU')
  const vendorRaw = ext
    ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL))
    : String(gl.getParameter(gl.VENDOR) ?? 'Unknown')
  const cls = classifyGpuRenderer(rendererRaw)
  const maxSamples = Math.min(4, Number(gl.getParameter(gl.MAX_SAMPLES)) || 0)
  return {
    rendererRaw,
    rendererShort: shortenGpuName(rendererRaw),
    vendorRaw,
    ...cls,
    maxSamples,
  }
}

export interface AdaptiveScaleGovernor {
  readonly enabled: boolean
  readonly scale: number
  setEnabled: (enabled: boolean) => boolean
  reset: (warmupSec?: number) => boolean
  sample: (dtSec: number, quality: GpuQualityTier) => boolean
}

/**
 * Smooth, hysteretic dynamic resolution governor that protects frame pacing on integrated GPUs
 * without causing oscillating resize churn.
 */
export function createAdaptiveScaleGovernor(initialEnabled = true, recoverBelowMs = 15.5): AdaptiveScaleGovernor {
  let enabled = initialEnabled
  let scale = 1.0
  let emaMs = 16.6
  let warmup = 1.8
  let slowAccum = 0
  let fastAccum = 0
  let cooldown = 0

  function setEnabled(next: boolean): boolean {
    if (enabled === next) return false
    enabled = next
    const changed = scale !== 1.0
    scale = 1.0
    emaMs = 16.6
    slowAccum = 0
    fastAccum = 0
    cooldown = 0
    warmup = next ? 1.2 : 0
    return changed
  }

  function reset(warmupSec = 1.8): boolean {
    const changed = scale !== 1.0
    scale = 1.0
    emaMs = 16.6
    warmup = warmupSec
    slowAccum = 0
    fastAccum = 0
    cooldown = 0
    return changed
  }

  function sample(dtSec: number, quality: GpuQualityTier): boolean {
    if (!enabled || dtSec <= 0 || dtSec > 0.12) return false
    const frameMs = dtSec * 1000
    emaMs = emaMs * 0.88 + frameMs * 0.12
    if (warmup > 0) {
      warmup = Math.max(0, warmup - dtSec)
      return false
    }
    if (cooldown > 0) {
      cooldown = Math.max(0, cooldown - dtSec)
      return false
    }

    const minScale = QUALITY_MIN_SCALE[quality]
    if (emaMs > 23.5) {
      slowAccum += dtSec
      fastAccum = 0
      if (slowAccum >= 0.9 && scale > minScale + 0.005) {
        const step = emaMs > 34 ? 0.1 : 0.06
        scale = Math.max(minScale, Number((scale - step).toFixed(2)))
        slowAccum = 0
        cooldown = 1.1
        return true
      }
    } else if (emaMs < recoverBelowMs && scale < 0.995) {
      fastAccum += dtSec
      slowAccum = 0
      if (fastAccum >= 2.0) {
        scale = Math.min(1.0, Number((scale + 0.06).toFixed(2)))
        fastAccum = 0
        cooldown = 1.4
        return true
      }
    } else {
      slowAccum = Math.max(0, slowAccum - dtSec * 0.5)
      fastAccum = Math.max(0, fastAccum - dtSec * 0.5)
    }
    return false
  }

  return {
    get enabled() {
      return enabled
    },
    get scale() {
      return scale
    },
    setEnabled,
    reset,
    sample,
  }
}

function buildAoFragment(taps: number): string {
  const weight = (2.424 / taps).toFixed(4)
  return /* glsl */ `
    uniform sampler2D d;
    uniform vec2 size, maskSize;
    uniform mat4 invP;
    // Fast 4-scalar perspective unprojection (exact match to invP * vec4 for symmetric frustum).
    vec3 at(vec2 uv) {
      float ndcZ = texture2D(d, uv).r * 2.0 - 1.0;
      float invW = 1.0 / (invP[2][3] * ndcZ + invP[3][3]);
      vec2 ndc = uv * 2.0 - 1.0;
      return vec3(ndc.x * invP[0][0] * invW, ndc.y * invP[1][1] * invW, -invW);
    }
    vec3 tangent(vec2 uv, vec3 p, vec2 dir) {
      vec3 a = at(uv + dir) - p, b = p - at(uv - dir);
      return abs(a.z) < abs(b.z) ? a : b;
    }
    void main() {
      vec2 uv = (floor(gl_FragCoord.xy / maskSize * size) + 0.5) / size;
      float factor = 0.0;
      vec3 p = at(uv);
      if (-p.z < 12.0) {
        vec3 n = normalize(cross(tangent(uv, p, vec2(1.0 / size.x, 0.0)), tangent(uv, p, vec2(0.0, 1.0 / size.y))));
        float radius = clamp(0.30 * size.y / (-p.z * invP[1][1] * 2.0), 8.0, size.y * 0.145);
        float angle = 1.5707963 * mod(gl_FragCoord.x + 2.0 * gl_FragCoord.y, 4.0);
        vec2 dir = vec2(cos(angle), sin(angle));
        float occ = 0.0;
        for (int j = 0; j < ${taps}; j++) {
          float s = (float(j) + 0.65) / ${taps}.0;
          vec2 q = uv + dir * (1.22 + s * s * radius) / size;
          vec3 v = at(q) - p;
          float dis2 = dot(v, v) + 0.000005;
          float co = max(0.0, dot(n, v) * inversesqrt(dis2) - 0.084);
          occ += co / (1.0 + dis2 * 21.0);
          dir = mat2(-0.737369, 0.675490, -0.675490, -0.737369) * dir;
        }
        float ao = clamp(occ * ${weight}, 0.0, 0.62) * (1.0 - smoothstep(8.0, 12.0, -p.z));
        factor = ao;
      }
      gl_FragColor = vec4(factor, 0.0, 0.0, 1.0);
    }
  `
}

export interface GpuAoPass {
  readonly rt: T.WebGLRenderTarget | null
  readonly quality: GpuQualityTier
  readonly samples: number
  readonly aoTaps: 0 | 8 | 16
  readonly outlineEnabled: boolean
  readonly outline: SoftAnimeOutlineConfig
  configure: (quality: GpuQualityTier) => void
  syncSize: () => void
  setOutline: (patch: Partial<SoftAnimeOutlineConfig> | boolean) => boolean
  setNight: (night: number) => void
  resolve: (activeCam?: T.PerspectiveCamera) => void
  dispose: () => void
}

/**
 * Hardware-accelerated contact AO + Soft Anime screen-space outline + MSAA render-target pipeline
 * matching WhiteTide display sRGB.
 * Tier 0: direct framebuffer (0 extra passes).
 * Tier 1: 2x MSAA (or in-pass edge AA in the two-chapter demo) + half-res R8 8-tap contact AO + 5-tap cross-bilateral upsample & soft anime outline.
 * Tier 2: 4x MSAA + half-res R8 16-tap contact AO + 5-tap cross-bilateral upsample & soft anime outline.
 */
export function createGpuAoPass(
  renderer: T.WebGLRenderer,
  cam: T.PerspectiveCamera,
  initialOutline?: Partial<SoftAnimeOutlineConfig> | boolean,
  balancedEdgeAA = false,
): GpuAoPass {
  const size = new T.Vector2(1, 1)
  const tmpSize = new T.Vector2(1, 1)
  const maskSize = new T.Vector2(1, 1)
  const gl = renderer.getContext() as WebGL2RenderingContext
  const maxSamples = Math.min(4, Number(gl.getParameter(gl.MAX_SAMPLES)) || 0)

  let currentQuality: GpuQualityTier = 0
  let currentSamples = 0
  let outlineConfig: SoftAnimeOutlineConfig = resolveSoftAnimeOutlineConfig(initialOutline)
  let rt = new T.WebGLRenderTarget(1, 1, {
    samples: 0,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  // Single-channel WebGL2 R8 AO mask (-75% memory bandwidth vs RGBA8).
  const mask = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    format: T.RedFormat,
    internalFormat: 'R8',
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  })

  const aoUniforms = {
    maskSize: { value: maskSize },
    d: { value: rt.depthTexture },
    size: { value: size },
    invP: { value: cam.projectionMatrixInverse },
  }

  const blurUniforms = {
    rgbTex: { value: rt.texture },
    uEdgeAA: { value: false },
    d: aoUniforms.d,
    mask: { value: mask.texture },
    size: aoUniforms.size,
    maskSize: aoUniforms.maskSize,
    invP: { value: cam.projectionMatrixInverse },
    uOutlineOpacity: { value: outlineConfig.enabled ? outlineConfig.opacity : 0 },
    uOutlineWidth: { value: outlineConfig.width },
    uSilStrength: { value: outlineConfig.silStrength },
    uCreaseStrength: { value: outlineConfig.creaseStrength },
    uCharBoost: { value: outlineConfig.charBoost },
    uNight: { value: 0 },
  }

  const quadGeo = new T.PlaneGeometry(2, 2)
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2)
  const vert = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'

  const mat8 = new T.ShaderMaterial({
    uniforms: aoUniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: vert,
    fragmentShader: buildAoFragment(8),
  })
  const mat16 = new T.ShaderMaterial({
    uniforms: aoUniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: vert,
    fragmentShader: buildAoFragment(16),
  })

  const aoMesh = new T.Mesh(quadGeo, mat8)
  const aoScene = new T.Scene()
  aoScene.add(aoMesh)

  // 5-tap center + half-res-aligned diagonal bilateral upsample + unified Soft Anime depth/normal ink outline:
  // preserves face/skin cleanliness via `rt.a` (`aoMask`) and covers all 3D models with zero extra geometry passes.
  const blurMat = new T.ShaderMaterial({
    uniforms: blurUniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: vert,
    fragmentShader: /* glsl */ `
      uniform sampler2D rgbTex, d, mask;
      uniform bool uEdgeAA;
      uniform vec2 size, maskSize;

      // Reuse the outline pass. Blend along high-contrast diagonal edges only.
      // Flat areas, axis-aligned lines and fine texture stay at native resolution.
      vec3 smoothEdge(vec2 uv, vec3 center) {
        vec2 px = 1.0 / size;
        vec3 left = texture2D(rgbTex, uv - vec2(px.x, 0.0)).rgb;
        vec3 right = texture2D(rgbTex, uv + vec2(px.x, 0.0)).rgb;
        vec3 up = texture2D(rgbTex, uv + vec2(0.0, px.y)).rgb;
        vec3 down = texture2D(rgbTex, uv - vec2(0.0, px.y)).rgb;
        const vec3 luma = vec3(0.299, 0.587, 0.114);
        vec2 gradient = vec2(dot(right-left, luma), dot(up-down, luma));
        float edge = smoothstep(0.035, 0.16, min(abs(gradient.x), abs(gradient.y)));
        if (edge == 0.0) return center;
        vec2 along = normalize(vec2(-gradient.y, gradient.x)) * px * 0.8;
        vec3 avg = (texture2D(rgbTex, uv-along).rgb + texture2D(rgbTex, uv+along).rgb) * 0.5;
        return mix(center, avg, edge * 0.66);
      }
      uniform mat4 invP;
      uniform float uOutlineOpacity, uOutlineWidth, uSilStrength, uCreaseStrength, uCharBoost, uNight;

      float linearZ(vec2 uv) {
        float q = texture2D(d, clamp(uv, vec2(0.0005), vec2(0.9995))).r * 2.0 - 1.0;
        return 1.0 / (invP[2][3] * q + invP[3][3]);
      }

      vec3 viewPos(vec2 uv) {
        vec2 cuv = clamp(uv, vec2(0.0005), vec2(0.9995));
        float ndcZ = texture2D(d, cuv).r * 2.0 - 1.0;
        float invW = 1.0 / (invP[2][3] * ndcZ + invP[3][3]);
        vec2 ndc = cuv * 2.0 - 1.0;
        return vec3(ndc.x * invP[0][0] * invW, ndc.y * invP[1][1] * invW, -invW);
      }

      vec3 oneSidedTangent(vec2 uv, vec3 p, vec2 stepD) {
        vec3 a = viewPos(uv + stepD) - p;
        vec3 b = p - viewPos(uv - stepD);
        return abs(a.z) < abs(b.z) ? a : b;
      }

      vec3 viewNormal(vec2 uv, vec3 p, vec2 texel) {
        vec3 tx = oneSidedTangent(uv, p, vec2(texel.x, 0.0));
        vec3 ty = oneSidedTangent(uv, p, vec2(0.0, texel.y));
        vec3 cr = cross(tx, ty);
        float len2 = dot(cr, cr);
        return len2 > 1e-12 ? cr * inversesqrt(len2) : vec3(0.0, 0.0, 1.0);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / size;
        vec4 tex = texture2D(rgbTex, uv);
        vec3 c = uEdgeAA ? smoothEdge(uv, tex.rgb) : tex.rgb;
        float aoMask = tex.a;
        float depth = linearZ(uv);

        // 1. Contact AO (5-tap cross-bilateral upsample)
        if (depth < 12.0 && aoMask > 0.001) {
          float invTol = 1.0 / (0.013 + depth * 0.006);
          float occ = texture2D(mask, uv).r;
          float tot = 1.0;
          vec2 stepUV = 0.75 / maskSize;

          vec2 q0 = uv + vec2(-stepUV.x, -stepUV.y);
          float dz0 = (depth - linearZ(q0)) * invTol;
          float w0 = 0.79 / (1.0 + dz0 * dz0);
          occ += texture2D(mask, q0).r * w0;
          tot += w0;

          vec2 q1 = uv + vec2(stepUV.x, -stepUV.y);
          float dz1 = (depth - linearZ(q1)) * invTol;
          float w1 = 0.79 / (1.0 + dz1 * dz1);
          occ += texture2D(mask, q1).r * w1;
          tot += w1;

          vec2 q2 = uv + vec2(-stepUV.x, stepUV.y);
          float dz2 = (depth - linearZ(q2)) * invTol;
          float w2 = 0.79 / (1.0 + dz2 * dz2);
          occ += texture2D(mask, q2).r * w2;
          tot += w2;

          vec2 q3 = uv + vec2(stepUV.x, stepUV.y);
          float dz3 = (depth - linearZ(q3)) * invTol;
          float w3 = 0.79 / (1.0 + dz3 * dz3);
          occ += texture2D(mask, q3).r * w3;
          tot += w3;

          c *= 1.0 - vec3(0.926, 0.866, 0.762) * (occ / tot) * aoMask;
        }

        // 2. Soft Anime Depth + Normal Outline across all 3D models
        if (uOutlineOpacity > 0.001) {
          vec2 texel = 1.0 / size;
          vec2 px = texel * uOutlineWidth;
          vec2 uvL = uv + vec2(-px.x, 0.0);
          vec2 uvR = uv + vec2( px.x, 0.0);
          vec2 uvU = uv + vec2(0.0,  px.y);
          vec2 uvD = uv + vec2(0.0, -px.y);

          vec3 pL = viewPos(uvL);
          vec3 pR = viewPos(uvR);
          vec3 pU = viewPos(uvU);
          vec3 pD = viewPos(uvD);

          float minD = min(depth, min(min(-pL.z, -pR.z), min(-pU.z, -pD.z)));
          if (minD < 18.0) {
            vec3 p0 = viewPos(uv);
            vec3 n0 = viewNormal(uv, p0, texel);
            vec3 nL = viewNormal(uvL, pL, texel);
            vec3 nR = viewNormal(uvR, pR, texel);
            vec3 nU = viewNormal(uvU, pU, texel);
            vec3 nD = viewNormal(uvD, pD, texel);

            vec2 nUvs[4];
            nUvs[0] = uvL; nUvs[1] = uvR; nUvs[2] = uvU; nUvs[3] = uvD;
            vec3 nPos[4];
            nPos[0] = pL; nPos[1] = pR; nPos[2] = pU; nPos[3] = pD;
            vec3 nNrm[4];
            nNrm[0] = nL; nNrm[1] = nR; nNrm[2] = nU; nNrm[3] = nD;

            float silAccum = 0.0;
            float creaseMax = 0.0;
            float zMin = depth;
            vec2 fgUv = uv;

            for (int k = 0; k < 4; k++) {
              float zk = -nPos[k].z;
              float localMinZ = min(depth, zk);
              float sep = max(abs(dot(nPos[k] - p0, n0)), abs(dot(p0 - nPos[k], nNrm[k])));
              float scaleTol = max(0.014, localMinZ * 0.036);
              float sEdge = smoothstep(scaleTol * 0.72, scaleTol * 2.10, sep);

              // Outer edge gets full crisp line; inner side gets soft feather to protect thin hair/lashes
              float sideWeight = (zk < depth) ? 1.0 : 0.24;
              silAccum = max(silAccum, sEdge * sideWeight);

              if (zk < zMin && sEdge > 0.12) {
                zMin = zk;
                fgUv = nUvs[k];
              }

              float sameSurface = 1.0 - smoothstep(scaleTol * 0.85, scaleTol * 2.2, sep);
              float angDiff = max(0.0, 1.0 - dot(n0, nNrm[k]));
              creaseMax = max(creaseMax, angDiff * sameSurface);
            }

            // Diagonal depth anti-staircase fill for curved anime silhouettes
            vec2 dpx = px * 0.78;
            vec2 dUvs[4];
            dUvs[0] = uv + vec2(-dpx.x, -dpx.y);
            dUvs[1] = uv + vec2( dpx.x, -dpx.y);
            dUvs[2] = uv + vec2(-dpx.x,  dpx.y);
            dUvs[3] = uv + vec2( dpx.x,  dpx.y);
            for (int k = 0; k < 4; k++) {
              vec3 pk = viewPos(dUvs[k]);
              float zk = -pk.z;
              if (zk < depth) {
                float sep = abs(dot(pk - p0, n0));
                float scaleTol = max(0.015, zk * 0.038);
                float sEdge = smoothstep(scaleTol * 0.85, scaleTol * 2.35, sep) * 0.78;
                if (sEdge > silAccum) {
                  silAccum = sEdge;
                  if (zk < zMin) {
                    zMin = zk;
                    fgUv = dUvs[k];
                  }
                }
              }
            }

            vec4 fgTex = texture2D(rgbTex, fgUv);
            float fgAoMask = fgTex.a;
            bool fgIsCharacter = fgAoMask < 0.55;

            // Protect anime face/eyes/skin from interior normal creases; keep curved hair/sleeves smooth
            float faceProtect = smoothstep(0.08, 0.34, aoMask);
            float clothSoften = mix(0.32, 0.94, smoothstep(0.32, 0.88, aoMask));
            float creaseEdge = smoothstep(0.36, 0.78, creaseMax) * faceProtect * clothSoften;

            float silWeight = uSilStrength * (fgIsCharacter ? uCharBoost : 0.86);
            if (fgAoMask < 0.05) silWeight *= 0.84;

            float rawLine = max(silAccum * silWeight, creaseEdge * uCreaseStrength);
            float distFade = 1.0 - smoothstep(7.2, 17.5, zMin);

            // Color-adaptive soft anime ink (warm rose-sepia on skin/wood; cool plum-indigo on cloth/walls/night)
            vec3 fgCol = fgTex.rgb;
            float fgLum = dot(fgCol, vec3(0.299, 0.587, 0.114));
            float warmth = clamp((fgCol.r - fgCol.b) * 2.4 + 0.5, 0.0, 1.0);
            vec3 mulTint = mix(vec3(0.37, 0.37, 0.55), vec3(0.50, 0.35, 0.43), warmth);
            vec3 baseFloor = mix(vec3(0.14, 0.14, 0.25), vec3(0.25, 0.14, 0.18), warmth);
            if (fgAoMask < 0.12) {
              mulTint = vec3(0.54, 0.36, 0.42);
              baseFloor = vec3(0.32, 0.17, 0.22);
            }
            vec3 inkCol = mix(fgCol * mulTint, baseFloor, 0.20 + 0.18 * smoothstep(0.58, 0.96, fgLum));
            inkCol = mix(inkCol, inkCol * vec3(0.92, 0.96, 1.12) + vec3(0.02, 0.025, 0.055), uNight * 0.55);

            float finalAlpha = clamp(rawLine * distFade * uOutlineOpacity, 0.0, 0.82);
            c = mix(c, inkCol, finalAlpha);
          }
        }

        gl_FragColor = vec4(c, 1.0);
      }
    `,
  })
  const blurScene = new T.Scene()
  blurScene.add(new T.Mesh(quadGeo, blurMat))

  function syncOutlineUniforms(): void {
    blurUniforms.uOutlineOpacity.value = outlineConfig.enabled ? outlineConfig.opacity : 0
    blurUniforms.uOutlineWidth.value = outlineConfig.width
    blurUniforms.uSilStrength.value = outlineConfig.silStrength
    blurUniforms.uCreaseStrength.value = outlineConfig.creaseStrength
    blurUniforms.uCharBoost.value = outlineConfig.charBoost
  }

  function configure(quality: GpuQualityTier): void {
    currentQuality = quality
    renderer.getDrawingBufferSize(size)
    const w = Math.max(1, size.x)
    const h = Math.max(1, size.y)
    if (quality === 0) {
      currentSamples = 0
      rt.setSize(1, 1)
      mask.setSize(1, 1)
      return
    }
    blurUniforms.uEdgeAA.value = quality === 1 && balancedEdgeAA
    const desiredSamples = quality === 1 ? (balancedEdgeAA ? 0 : Math.min(2, maxSamples)) : maxSamples
    currentSamples = desiredSamples
    if (rt.samples !== desiredSamples) {
      const oldRt = rt
      rt = new T.WebGLRenderTarget(w, h, {
        samples: desiredSamples,
        depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType),
      })
      blurUniforms.rgbTex.value = rt.texture
      aoUniforms.d.value = rt.depthTexture
      blurUniforms.d.value = rt.depthTexture
      oldRt.depthTexture?.dispose()
      oldRt.dispose()
    } else {
      rt.setSize(w, h)
    }
    aoMesh.material = quality === 1 ? mat8 : mat16
    maskSize.set(w, h).divideScalar(2).ceil()
    mask.setSize(maskSize.x, maskSize.y)
  }

  function syncSize(): void {
    if (currentQuality === 0) return
    renderer.getDrawingBufferSize(tmpSize)
    const w = Math.max(1, tmpSize.x)
    const h = Math.max(1, tmpSize.y)
    if (w !== size.x || h !== size.y) {
      configure(currentQuality)
    }
  }

  function setOutline(patch: Partial<SoftAnimeOutlineConfig> | boolean): boolean {
    outlineConfig = resolveSoftAnimeOutlineConfig(patch, outlineConfig)
    syncOutlineUniforms()
    return outlineConfig.enabled
  }

  function setNight(night: number): void {
    blurUniforms.uNight.value = clampUnit(night, 0, 1)
  }

  return {
    get rt() {
      return currentQuality === 0 ? null : rt
    },
    get quality() {
      return currentQuality
    },
    get samples() {
      return currentSamples
    },
    get aoTaps(): 0 | 8 | 16 {
      return currentQuality === 0 ? 0 : currentQuality === 1 ? 8 : 16
    },
    get outlineEnabled() {
      return outlineConfig.enabled
    },
    get outline() {
      return outlineConfig
    },
    configure,
    syncSize,
    setOutline,
    setNight,
    resolve(activeCam?: T.PerspectiveCamera) {
      if (currentQuality === 0) return
      const targetCam = activeCam ?? cam
      aoUniforms.invP.value = targetCam.projectionMatrixInverse
      blurUniforms.invP.value = targetCam.projectionMatrixInverse
      // Both passes draw opaque full-screen quads: disabling autoClear avoids 2 redundant full-buffer clears!
      const prevAutoClear = renderer.autoClear
      renderer.autoClear = false
      renderer.setRenderTarget(mask)
      renderer.render(aoScene, ortho)
      renderer.setRenderTarget(null)
      renderer.render(blurScene, ortho)
      renderer.autoClear = prevAutoClear
    },
    dispose() {
      rt.depthTexture?.dispose()
      rt.dispose()
      mask.dispose()
      quadGeo.dispose()
      mat8.dispose()
      mat16.dispose()
      blurMat.dispose()
    },
  }
}
