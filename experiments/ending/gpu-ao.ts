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
export function createAdaptiveScaleGovernor(initialEnabled = true): AdaptiveScaleGovernor {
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
    } else if (emaMs < 15.5 && scale < 0.995) {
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
  configure: (quality: GpuQualityTier) => void
  resolve: () => void
  dispose: () => void
}

/**
 * Hardware-accelerated contact AO + MSAA render-target pipeline matching WhiteTide display sRGB.
 * Tier 0: direct framebuffer (0 extra passes).
 * Tier 1: 2x MSAA + half-res R8 8-tap contact AO + 5-tap cross-bilateral upsample.
 * Tier 2: 4x MSAA + half-res R8 16-tap contact AO + 5-tap cross-bilateral upsample.
 */
export function createGpuAoPass(renderer: T.WebGLRenderer, cam: T.PerspectiveCamera): GpuAoPass {
  const size = new T.Vector2(1, 1)
  const maskSize = new T.Vector2(1, 1)
  const gl = renderer.getContext() as WebGL2RenderingContext
  const maxSamples = Math.min(4, Number(gl.getParameter(gl.MAX_SAMPLES)) || 0)

  let currentQuality: GpuQualityTier = 0
  let currentSamples = 0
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
    d: aoUniforms.d,
    mask: { value: mask.texture },
    size: aoUniforms.size,
    maskSize: aoUniforms.maskSize,
    invP: aoUniforms.invP,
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

  // 5-tap center + half-res-aligned diagonal bilateral upsample: cuts full-res fetches from 20 -> 11/px
  // while smoothly filtering the 4-texel half-res rotation pattern without depth halos.
  const blurMat = new T.ShaderMaterial({
    uniforms: blurUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: vert,
    fragmentShader: /* glsl */ `
      uniform sampler2D rgbTex, d, mask;
      uniform vec2 size, maskSize;
      uniform mat4 invP;
      float linearZ(vec2 uv) {
        float q = texture2D(d, uv).r * 2.0 - 1.0;
        return 1.0 / (invP[2][3] * q + invP[3][3]);
      }
      void main() {
        vec2 uv = gl_FragCoord.xy / size;
        vec4 tex = texture2D(rgbTex, uv);
        vec3 c = tex.rgb;
        float aoMask = tex.a;
        float depth = linearZ(uv);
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
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  })
  const blurScene = new T.Scene()
  blurScene.add(new T.Mesh(quadGeo, blurMat))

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
    const desiredSamples = quality === 1 ? Math.min(2, maxSamples) : maxSamples
    currentSamples = desiredSamples
    if (rt.samples !== desiredSamples) {
      const oldRt = rt
      rt = new T.WebGLRenderTarget(w, h, {
        samples: desiredSamples,
        depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType),
      })
      blurUniforms.rgbTex.value = rt.texture
      aoUniforms.d.value = rt.depthTexture
      oldRt.depthTexture?.dispose()
      oldRt.dispose()
    } else {
      rt.setSize(w, h)
    }
    aoMesh.material = quality === 1 ? mat8 : mat16
    maskSize.set(w, h).divideScalar(2).ceil()
    mask.setSize(maskSize.x, maskSize.y)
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
    configure,
    resolve() {
      if (currentQuality === 0) return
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
