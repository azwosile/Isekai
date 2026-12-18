import * as T from 'three'
import type { GpuQualityTier } from '../bridge/integration.ts'

export interface GpuHardwareInfo {
  readonly rendererRaw: string
  readonly rendererShort: string
  readonly vendorRaw: string
  readonly isSoftware: boolean
  readonly isDiscrete: boolean
  readonly recommendedQuality: GpuQualityTier
  readonly maxSamples: number
}

export const QUALITY_LABELS: readonly [string, string, string] = [
  '流畅（无 AO）',
  '标准（12-tap AO）',
  '高画质（24-tap AO）',
]

export const QUALITY_PIXEL_BUDGETS: readonly [number, number, number] = [980_000, 1_850_000, 3_400_000]
export const QUALITY_MAX_DPR: readonly [number, number, number] = [1.25, 1.5, 2.0]

export function shortenGpuName(raw: string): string {
  const angleMatch = /ANGLE \([^,]+,\s*([^,]+)/.exec(raw)
  const core = (angleMatch ? angleMatch[1]! : raw)
    .replace(/\s*\(0x[0-9A-Fa-f]+\)|\s*Direct3D\d+.*|\s*vs_\d.*|\s*ps_\d.*/g, '')
    .trim()
  return core.length > 38 ? `${core.slice(0, 36)}…` : core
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
  const isSoftware = /swiftshader|llvmpipe|software|microsoft basic render/i.test(rendererRaw)
  const isDiscrete = /nvidia|geforce|rtx|gtx|radeon rx|radeon pro|arc a\d|apple m\d/i.test(rendererRaw)
  const recommendedQuality: GpuQualityTier = isSoftware ? 0 : isDiscrete ? 2 : 1
  const maxSamples = Math.min(4, Number(gl.getParameter(gl.MAX_SAMPLES)) || 0)
  return {
    rendererRaw,
    rendererShort: shortenGpuName(rendererRaw),
    vendorRaw,
    isSoftware,
    isDiscrete,
    recommendedQuality,
    maxSamples,
  }
}

function buildAoFragment(taps: number): string {
  const weight = (2.424 / taps).toFixed(4)
  return /* glsl */ `
    uniform sampler2D rgbTex, d;
    uniform vec2 size, maskSize;
    uniform mat4 invP;
    vec3 at(vec2 uv) {
      float z = texture2D(d, uv).r;
      vec4 q = invP * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
      return q.xyz / q.w;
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
        float radius = clamp(0.30 * size.y / (-p.z * invP[1][1] * 2.0), 9.0, size.y * 0.161);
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
  readonly aoTaps: 0 | 12 | 24
  configure: (quality: GpuQualityTier) => void
  resolve: () => void
  dispose: () => void
}

/**
 * Hardware-accelerated contact AO + MSAA render-target pipeline matching WhiteTide display sRGB.
 * Tier 0: direct framebuffer (0 extra passes).
 * Tier 1: 2x MSAA + half-res 12-tap contact AO.
 * Tier 2: 4x MSAA + half-res 24-tap contact AO.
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
  const mask = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })

  const sharedUniforms = {
    maskSize: { value: maskSize },
    rgbTex: { value: rt.texture },
    d: { value: rt.depthTexture },
    size: { value: size },
    invP: { value: cam.projectionMatrixInverse },
  }

  const quadGeo = new T.PlaneGeometry(2, 2)
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2)
  const vert = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'

  const mat12 = new T.ShaderMaterial({
    uniforms: sharedUniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: vert,
    fragmentShader: buildAoFragment(12),
  })
  const mat24 = new T.ShaderMaterial({
    uniforms: sharedUniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: vert,
    fragmentShader: buildAoFragment(24),
  })

  const aoMesh = new T.Mesh(quadGeo, mat12)
  const aoScene = new T.Scene()
  aoScene.add(aoMesh)

  const blurMat = new T.ShaderMaterial({
    uniforms: { ...sharedUniforms, mask: { value: mask.texture } },
    depthTest: false,
    depthWrite: false,
    vertexShader: vert,
    fragmentShader: /* glsl */ `
      uniform sampler2D rgbTex, d, mask;
      uniform vec2 size;
      uniform mat4 invP;
      float z(vec2 uv) {
        float q = texture2D(d, uv).r * 2.0 - 1.0;
        return 1.0 / (invP[2][3] * q + invP[3][3]);
      }
      void main() {
        vec2 uv = gl_FragCoord.xy / size;
        vec4 tex = texture2D(rgbTex, uv);
        vec3 c = tex.rgb;
        float aoMask = tex.a;
        float depth = z(uv);
        if (depth < 12.0 && aoMask > 0.001) {
          float tot = 0.0, occ = 0.0;
          for (int x = -1; x <= 1; x++) {
            for (int y = -1; y <= 1; y++) {
              vec2 off = vec2(float(x), float(y));
              vec2 q = uv + off / size;
              float dz = (depth - z(q)) / (0.013 + depth * 0.006);
              float w = 1.0 / (1.0 + dz * dz + 0.13 * dot(off, off));
              occ += texture2D(mask, q).r * w;
              tot += w;
            }
          }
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
      sharedUniforms.rgbTex.value = rt.texture
      sharedUniforms.d.value = rt.depthTexture
      oldRt.depthTexture?.dispose()
      oldRt.dispose()
    } else {
      rt.setSize(w, h)
    }
    aoMesh.material = quality === 1 ? mat12 : mat24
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
    get aoTaps(): 0 | 12 | 24 {
      return currentQuality === 0 ? 0 : currentQuality === 1 ? 12 : 24
    },
    configure,
    resolve() {
      if (currentQuality === 0) return
      renderer.setRenderTarget(mask)
      renderer.render(aoScene, ortho)
      renderer.setRenderTarget(null)
      renderer.render(blurScene, ortho)
    },
    dispose() {
      rt.depthTexture?.dispose()
      rt.dispose()
      mask.dispose()
      quadGeo.dispose()
      mat12.dispose()
      mat24.dispose()
      blurMat.dispose()
    },
  }
}
