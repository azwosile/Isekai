/**
 * Reusable 5-Layer "Blue Cloud-Map 3D Print" VFX System for WhiteTide Skinned Anime NPR Models.
 *
 * Designed for both the 18.1 cm Q-version tabletop figurine (mini 3D printer / in-place photo rise)
 * and the future full-size Sylvia ending (corner giant 3D printer).
 *
 * Layers (all rendered in display sRGB matching WhiteTide `roomLight.ts`):
 * 1. Solid Skinned NPR Material with organic cloud-wave vertical cut front, luminous 1.5 cm curing band,
 *    fading micro print-layer striations below the cut, and a completion cure sheen.
 * 2. Soft Blue-Cyan Hologram Cloud Shell (twin SkinnedMeshes sharing the exact same Skeleton, visible
 *    strictly ABOVE the scan front — Fresnel rim + scrolling FBM cloud-map + fine blueprint scanlines).
 * 3. Area-Weighted Surface Point-Cloud (`THREE.Points`, ~2,800 particles sampled from bind-pose meshes):
 *    lifts from the photo surface in swirling blue clouds into the silhouette, flashes bright right as
 *    the scan ring passes, and dissolves smoothly after solidification.
 * 4. Horizontal Scan Light Ring & Volumetric Cut Sheet: silhouette-tapered bright white-cyan ring,
 *    soft blue bloom, subtle rotating dashed blueprint ticks, FBM interference disc, and 4 delicate
 *    vertical guide filaments anchored to the photo pad.
 * 5. Photo-Surface Base Projection Circle, Soft Additive Cyan Bounce Spill, Swirling Cloud Mist Puffs,
 *    Rising Sparkle Motes, and an Ahoge-Tip Convergence Star Burst at completion.
 */

import * as T from 'three'
import { PRESERVE_AO_ADDITIVE_BLEND } from './gpu-ao.ts'

const PI = Math.PI
const { sin, cos, max, min, sqrt } = Math
const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp
const smooth = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

export interface PrintSharedUniforms {
  uTime: { value: number }
  uPrintActive: { value: number } // 0 = pure solid NPR, 1 = printing VFX active
  uCutY: { value: number }        // normalized height [-0.05 .. 1.08]
  uCloudRise: { value: number }   // normalized height [0 .. 1.15] of rising blue cloud silhouette
  uGhostAlpha: { value: number }  // overall ghost shell intensity [0 .. 1]
  uFinishFlash: { value: number } // 0..1 downward sheen wave right after printing completes
  uBaseY: { value: number }       // world Y of feet / photo surface
  uHeight: { value: number }      // world height from soles to ahoge tip (~0.196 m)
  uAoEnabled: { value: number }   // 1 when rendering into offscreen AO RT, 0 when direct to canvas
}

/**
 * Per-part contact-AO mask for Q-Sylvia so offscreen screen-space AO never smudges
 * her face/hair while keeping gentle grounding on her pleated skirt and outfit.
 */
export function resolveQSylviaAoMask(meshName: string, materialName = ''): number {
  const key = `${meshName} ${materialName}`.toLowerCase()
  if (key.includes('head') || key.includes('face') || key.includes('eye')) return 0.0
  if (key.includes('body') || key.includes('skin')) return 0.08
  return 0.25
}

const GLSL_NOISE = /* glsl */ `
  float h21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(h21(i + vec2(0.0, 0.0)), h21(i + vec2(1.0, 0.0)), u.x),
      mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = m * p * 2.04 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }
`

export function createPrintUniforms(): PrintSharedUniforms {
  return {
    uTime: { value: 0 },
    uPrintActive: { value: 0 },
    uCutY: { value: 1.15 },
    uCloudRise: { value: 0 },
    uGhostAlpha: { value: 0 },
    uFinishFlash: { value: 0 },
    uBaseY: { value: 0 },
    uHeight: { value: 0.196 },
    uAoEnabled: { value: 0 },
  }
}

/**
 * Pure idle WhiteTide Skinned Anime NPR Material (ZERO discard / ZERO fbm) so hardware Early-Z
 * stays 100% active on Q-Sylvia's 103.5k skinned triangles during normal gameplay.
 */
export function makeIdleSylviaNPRMaterial(
  srcMap: T.Texture | null,
  keyDir: T.Vector3,
  keyCol: T.Vector3,
  fillCol: T.Vector3,
  maxAniso: number,
  aoMask = 1,
  uAoEnabled: { value: number } = { value: 0 },
): T.ShaderMaterial {
  if (srcMap) {
    srcMap.colorSpace = T.NoColorSpace
    srcMap.anisotropy = Math.min(4, maxAniso)
    srcMap.needsUpdate = true
  }
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      map: { value: srcMap },
      keyDir: { value: keyDir },
      keyCol: { value: keyCol },
      fillCol: { value: fillCol },
      lit: { value: 1 },
      aoMask: { value: aoMask },
      uAoEnabled,
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vViewNormal = normalize(normalMatrix * objectNormal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 keyDir, keyCol, fillCol;
      uniform float lit, aoMask, uAoEnabled;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 base = texture2D(map, vUv).rgb;
        vec3 N = normalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 Vn = normalize(vViewNormal + vec3(0.0, 0.0, 1e-5));
        vec3 L = normalize(mix(normalize(vec3(-0.32, 0.55, 0.77)), keyDir, 0.35 * lit));
        float cel = smoothstep(-0.22, 0.36, dot(N, L));
        vec3 shadowTint = mix(vec3(0.84, 0.85, 0.96), mix(vec3(0.86, 0.88, 0.97), fillCol * 0.55 + 0.45, 0.35), lit);
        vec3 lightTint = mix(vec3(1.01, 1.00, 1.00), mix(vec3(1.0), keyCol * 0.22 + 0.80, 0.5), lit);
        float edge = smoothstep(0.04, 0.58, abs(Vn.z));
        vec3 edgeTint = mix(vec3(0.79, 0.79, 0.94), vec3(1.0), edge);
        float rimMask = pow(1.0 - max(0.0, dot(N, V)), 3.2) * (0.4 + 0.6 * max(0.0, N.y));
        vec3 col = base * mix(shadowTint, lightTint, cel) * edgeTint + vec3(0.06, 0.09, 0.13) * rimMask;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), mix(1.0, aoMask, uAoEnabled));
      }
    `,
  })
}

/**
 * Layer 1: WhiteTide-compatible Skinned Anime NPR Material with bottom-to-top blue-light printing.
 */
export function makePrintableSylviaNPRMaterial(
  srcMap: T.Texture | null,
  keyDir: T.Vector3,
  keyCol: T.Vector3,
  fillCol: T.Vector3,
  maxAniso: number,
  shared: PrintSharedUniforms,
  aoMask = 1,
  uAoEnabled: { value: number } = shared.uAoEnabled,
): T.ShaderMaterial {
  if (srcMap) {
    srcMap.colorSpace = T.NoColorSpace
    srcMap.anisotropy = Math.min(4, maxAniso)
    srcMap.needsUpdate = true
  }
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      map: { value: srcMap },
      keyDir: { value: keyDir },
      keyCol: { value: keyCol },
      fillCol: { value: fillCol },
      lit: { value: 1 },
      aoMask: { value: aoMask },
      ...shared,
      uAoEnabled,
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vViewNormal = normalize(normalMatrix * objectNormal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 keyDir, keyCol, fillCol;
      uniform float lit, aoMask, uAoEnabled;
      uniform float uTime, uPrintActive, uCutY, uFinishFlash, uBaseY, uHeight;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vWorldPos;
      ${GLSL_NOISE}
      void main() {
        float h = (vWorldPos.y - uBaseY) / max(0.02, uHeight);

        if (uPrintActive > 0.001) {
          float cloudWave = (fbm(vWorldPos.xz * 48.0 + vec2(uTime * 1.4, -uTime * 1.1)) - 0.5) * 0.028
                          + sin(vWorldPos.x * 135.0 + uTime * 5.4) * cos(vWorldPos.z * 135.0 - uTime * 4.6) * 0.007;
          float effectiveH = h + cloudWave;
          if (effectiveH > uCutY) discard;

          vec3 base = texture2D(map, vUv).rgb;
          vec3 N = normalize(vWorldNormal);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 Vn = normalize(vViewNormal + vec3(0.0, 0.0, 1e-5));
          vec3 L = normalize(mix(normalize(vec3(-0.32, 0.55, 0.77)), keyDir, 0.35 * lit));
          float cel = smoothstep(-0.22, 0.36, dot(N, L));
          vec3 shadowTint = mix(vec3(0.84, 0.85, 0.96), mix(vec3(0.86, 0.88, 0.97), fillCol * 0.55 + 0.45, 0.35), lit);
          vec3 lightTint = mix(vec3(1.01, 1.00, 1.00), mix(vec3(1.0), keyCol * 0.22 + 0.80, 0.5), lit);
          float edge = smoothstep(0.04, 0.58, abs(Vn.z));
          vec3 edgeTint = mix(vec3(0.79, 0.79, 0.94), vec3(1.0), edge);
          float rimMask = pow(1.0 - max(0.0, dot(N, V)), 3.2) * (0.4 + 0.6 * max(0.0, N.y));
          vec3 col = base * mix(shadowTint, lightTint, cel) * edgeTint + vec3(0.06, 0.09, 0.13) * rimMask;

          float dist = uCutY - effectiveH; // >= 0 below the cut front
          // 1) Crisp 1.5 cm luminous curing edge (~0.08 normalized on 19cm figurine)
          float coreLine = 1.0 - smoothstep(0.0, 0.018, dist);
          float hotBand = 1.0 - smoothstep(0.0, 0.075, dist);
          float warmTrail = 1.0 - smoothstep(0.0, 0.22, dist);

          // 2) Subtle horizontal 3D-print micro-layer striations trailing behind the cut
          float layers = 0.5 + 0.5 * sin(h * 260.0 - uTime * 3.0);
          layers = smoothstep(0.58, 0.95, layers);
          float cloudTex = fbm(vec2(atan(vWorldPos.z, vWorldPos.x) * 4.0 + uTime * 0.5, h * 18.0));

          // 3) Backface cross-section glow (looks like glowing solid blue resin inside!)
          float innerGlow = gl_FrontFacing ? 0.0 : (1.0 - smoothstep(0.0, 0.14, dist)) * 0.85;

          // 4) Soft Fresnel cyan bounce on freshly cured surface
          float fres = pow(1.0 - max(0.0, dot(N, V)), 2.2);

          vec3 cyanDeep = vec3(0.14, 0.66, 0.98);
          vec3 cyanBright = vec3(0.52, 0.94, 1.00);
          vec3 iceWhite = vec3(0.95, 1.00, 1.00);

          col = mix(col, mix(cyanDeep, cyanBright, cloudTex), hotBand * 0.58 * uPrintActive);
          col = mix(col, iceWhite, coreLine * 0.94 * uPrintActive);
          col += cyanBright * (layers * warmTrail * 0.22 + fres * warmTrail * 0.28 + innerGlow) * uPrintActive;

          // Completion sheen gliding gracefully downward
          if (uFinishFlash > 0.001) {
            float wavePos = 1.15 - (1.0 - uFinishFlash) * 1.45;
            float sheen = exp(-pow((h - wavePos) / 0.14, 2.0)) * sin(uFinishFlash * 3.14159);
            col += mix(cyanBright, iceWhite, 0.65) * sheen * (0.42 + 0.45 * fres);
          }

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), mix(1.0, aoMask, uAoEnabled));
          return;
        }

        // Pure pristine WhiteTide NPR when not printing
        vec3 base = texture2D(map, vUv).rgb;
        vec3 N = normalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 Vn = normalize(vViewNormal + vec3(0.0, 0.0, 1e-5));
        vec3 L = normalize(mix(normalize(vec3(-0.32, 0.55, 0.77)), keyDir, 0.35 * lit));
        float cel = smoothstep(-0.22, 0.36, dot(N, L));
        vec3 shadowTint = mix(vec3(0.84, 0.85, 0.96), mix(vec3(0.86, 0.88, 0.97), fillCol * 0.55 + 0.45, 0.35), lit);
        vec3 lightTint = mix(vec3(1.01, 1.00, 1.00), mix(vec3(1.0), keyCol * 0.22 + 0.80, 0.5), lit);
        float edge = smoothstep(0.04, 0.58, abs(Vn.z));
        vec3 edgeTint = mix(vec3(0.79, 0.79, 0.94), vec3(1.0), edge);
        float rimMask = pow(1.0 - max(0.0, dot(N, V)), 3.2) * (0.4 + 0.6 * max(0.0, N.y));
        vec3 col = base * mix(shadowTint, lightTint, cel) * edgeTint + vec3(0.06, 0.09, 0.13) * rimMask;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), mix(1.0, aoMask, uAoEnabled));
      }
    `,
  })
}

/**
 * Layer 2A: Depth-only prepass for the ghost hologram shell so occluded interior meshes
 * (e.g. inner neck/head stub) never double-blend as bright dots inside the silhouette.
 */
function makeCloudGhostDepthMaterial(shared: PrintSharedUniforms): T.ShaderMaterial {
  return new T.ShaderMaterial({
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: T.FrontSide,
    uniforms: { ...shared },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform float uTime, uBaseY, uHeight, uCutY;
      varying vec3 vWorldPos;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        float h = (wp.y - uBaseY) / max(0.02, uHeight);
        float riseGap = smoothstep(uCutY, uCutY + 0.25, h);
        vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
        float jitter = sin(h * 28.0 - uTime * 4.5) * 0.0005 * riseGap;
        wp.xyz += wn * (0.0012 + jitter);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uCutY, uCloudRise, uGhostAlpha, uBaseY, uHeight;
      varying vec3 vWorldPos;
      void main() {
        if (uGhostAlpha <= 0.002) discard;
        float h = (vWorldPos.y - uBaseY) / max(0.02, uHeight);
        if (h < uCutY - 0.005 || h > uCloudRise + 0.015) discard;
        gl_FragColor = vec4(0.0);
      }
    `,
  })
}

/**
 * Layer 2B: Soft Blue-Cyan Hologram Cloud-Map Shell (visible strictly ABOVE uCutY and BELOW uCloudRise).
 * Uses LessEqualDepth against the depth prepass for a smooth, artifact-free frosted hologram contour!
 */
function makeCloudGhostMaterial(shared: PrintSharedUniforms): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: T.LessEqualDepth,
    ...PRESERVE_AO_ADDITIVE_BLEND,
    side: T.FrontSide,
    uniforms: { ...shared },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform float uTime, uCloudRise, uBaseY, uHeight, uCutY;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vLocalPos = transformed;
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        float h = (wp.y - uBaseY) / max(0.02, uHeight);
        float riseGap = smoothstep(uCutY, uCutY + 0.25, h);
        vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
        float jitter = sin(h * 28.0 - uTime * 4.5) * 0.0005 * riseGap;
        wp.xyz += wn * (0.0014 + jitter);
        vWorldPos = wp.xyz;
        vWorldNormal = wn;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uCutY, uCloudRise, uGhostAlpha, uBaseY, uHeight;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      ${GLSL_NOISE}
      void main() {
        if (uGhostAlpha <= 0.002) discard;
        float h = (vWorldPos.y - uBaseY) / max(0.02, uHeight);
        float aboveCut = smoothstep(uCutY - 0.01, uCutY + 0.032, h);
        float belowRise = 1.0 - smoothstep(uCloudRise - 0.14, uCloudRise + 0.015, h);
        float mask = aboveCut * belowRise;
        if (mask <= 0.002) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - max(0.0, dot(N, V)), 1.9);

        // Swirling dual-octave blue cloud-map noise
        float ang = atan(vLocalPos.z, vLocalPos.x);
        float c1 = fbm(vec2(ang * 2.2 + uTime * 0.45, h * 9.5 - uTime * 0.95));
        float c2 = fbm(vec2(ang * 4.6 - uTime * 0.72, h * 17.0 - uTime * 1.6));
        float cloud = smoothstep(0.22, 0.78, c1 * 0.65 + c2 * 0.35);

        // Fine delicate blueprint scanlines
        float scan = 0.70 + 0.30 * sin(h * 205.0 - uTime * 6.5);

        // Extra luminous rise near the incoming scan ring
        float nearRing = exp(-pow(max(0.0, h - uCutY) / 0.14, 2.0));

        vec3 colDeep = vec3(0.08, 0.46, 0.98);
        vec3 colMid = vec3(0.26, 0.80, 1.00);
        vec3 colBright = vec3(0.80, 0.98, 1.00);
        vec3 col = mix(colDeep, colMid, cloud * 0.72 + 0.28);
        col = mix(col, colBright, clamp(fres * 0.76 + nearRing * 0.58, 0.0, 1.0));

        float alpha = (0.20 * cloud + 0.72 * fres * (0.58 + 0.42 * cloud) + 0.36 * nearRing) * scan * mask * uGhostAlpha;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  })
}

/**
 * Sample N points uniformly by triangle surface area across all meshes of Q-Sylvia (in model-root local space).
 */
function sampleSurfacePointCloud(
  root: T.Group,
  count: number,
  modelMinY: number,
  modelHeight: number,
): T.BufferGeometry {
  root.updateMatrixWorld(true)
  const invRoot = root.matrixWorld.clone().invert()
  const triMeshes: { mesh: T.Mesh; mat: T.Matrix4; pos: T.BufferAttribute; idx: T.BufferAttribute | null; triCount: number }[] = []
  const areas: number[] = []
  let totalArea = 0

  const a = new T.Vector3()
  const b = new T.Vector3()
  const c = new T.Vector3()
  const ab = new T.Vector3()
  const ac = new T.Vector3()
  const cross = new T.Vector3()

  root.traverse((o) => {
    if (!(o as T.Mesh).isMesh || o.userData.isGhostClone) return
    const mesh = o as T.Mesh
    const pos = mesh.geometry.getAttribute('position') as T.BufferAttribute | undefined
    if (!pos) return
    const idx = mesh.geometry.getIndex()
    const tc = idx ? idx.count / 3 : pos.count / 3
    const relMat = invRoot.clone().multiply(mesh.matrixWorld)
    triMeshes.push({ mesh, mat: relMat, pos, idx, triCount: tc })
    for (let t = 0; t < tc; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
      a.fromBufferAttribute(pos, i0).applyMatrix4(relMat)
      b.fromBufferAttribute(pos, i1).applyMatrix4(relMat)
      c.fromBufferAttribute(pos, i2).applyMatrix4(relMat)
      ab.subVectors(b, a)
      ac.subVectors(c, a)
      cross.crossVectors(ab, ac)
      const area = cross.length() * 0.5
      totalArea += area
      areas.push(totalArea)
    }
  })

  // Deterministic PRNG for clean repeatable point distribution
  let seed = 918273
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 4) // [normY, phase, radialJitter, size]

  const flatToMesh = (globalTri: number) => {
    let rem = globalTri
    for (const tm of triMeshes) {
      if (rem < tm.triCount) return { tm, local: rem }
      rem -= tm.triCount
    }
    const last = triMeshes[triMeshes.length - 1]!
    return { tm: last, local: last.triCount - 1 }
  }

  const p = new T.Vector3()
  for (let i = 0; i < count; i++) {
    const r = rnd() * totalArea
    let lo = 0
    let hi = areas.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (areas[mid]! < r) lo = mid + 1
      else hi = mid
    }
    const { tm, local } = flatToMesh(lo)
    const i0 = tm.idx ? tm.idx.getX(local * 3) : local * 3
    const i1 = tm.idx ? tm.idx.getX(local * 3 + 1) : local * 3 + 1
    const i2 = tm.idx ? tm.idx.getX(local * 3 + 2) : local * 3 + 2
    a.fromBufferAttribute(tm.pos, i0).applyMatrix4(tm.mat)
    b.fromBufferAttribute(tm.pos, i1).applyMatrix4(tm.mat)
    c.fromBufferAttribute(tm.pos, i2).applyMatrix4(tm.mat)

    let u = rnd()
    let v = rnd()
    if (u + v > 1) {
      u = 1 - u
      v = 1 - v
    }
    p.copy(a).multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v)
    ab.subVectors(b, a)
    ac.subVectors(c, a)
    cross.crossVectors(ab, ac).normalize()

    positions[i * 3] = p.x
    positions[i * 3 + 1] = p.y
    positions[i * 3 + 2] = p.z

    normals[i * 3] = cross.x
    normals[i * 3 + 1] = cross.y
    normals[i * 3 + 2] = cross.z

    const normY = clamp((p.y - modelMinY) / max(0.01, modelHeight), 0, 1)
    seeds[i * 4] = normY
    seeds[i * 4 + 1] = rnd() * PI * 2
    seeds[i * 4 + 2] = 0.25 + rnd() * 0.95
    seeds[i * 4 + 3] = 0.55 + Math.pow(rnd(), 2.2) * 1.65
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('aNormal', new T.BufferAttribute(normals, 3))
  geo.setAttribute('aSeed', new T.BufferAttribute(seeds, 4))
  return geo
}

/**
 * Q-Sylvia silhouette radius profile (world metres at 18.1 cm scale) for fitting the scan ring snugly.
 */
function silhouetteRadius(normY: number): number {
  const h = clamp(normY, 0, 1)
  if (h < 0.16) return lerp(0.048, 0.056, h / 0.16)
  if (h < 0.36) return lerp(0.056, 0.088, (h - 0.16) / 0.20) // pleated skirt + capelet
  if (h < 0.52) return lerp(0.088, 0.072, (h - 0.36) / 0.16) // neck/shoulders
  if (h < 0.78) return lerp(0.072, 0.104, sin(((h - 0.52) / 0.26) * PI * 0.65)) // Q-version big hair/head
  if (h < 0.92) return lerp(0.098, 0.062, (h - 0.78) / 0.14) // crown
  return lerp(0.062, 0.018, (h - 0.92) / 0.08) // ahoge tip taper!
}

export class BlueCloudPrintFX {
  readonly shared: PrintSharedUniforms
  readonly group = new T.Group()
  readonly ghostClones: T.SkinnedMesh[] = []
  private pointCloud: T.Points
  private pointMat: T.ShaderMaterial
  private scanRingGroup = new T.Group()
  private scanDiscMat: T.ShaderMaterial
  private filamentsMat: T.ShaderMaterial
  private basePadMat: T.ShaderMaterial
  private bounceMat: T.ShaderMaterial
  private mistPoints: T.Points
  private mistMat: T.ShaderMaterial
  private burstPoints: T.Points
  private burstMat: T.ShaderMaterial
  private burstSeed = 0

  private sylvia: T.Group
  readonly modelHeight: number
  readonly modelMinY: number
  readonly worldHeight: number

  constructor(sylvia: T.Group, figurineScale: number, shared: PrintSharedUniforms) {
    this.sylvia = sylvia
    this.shared = shared
    this.group.name = 'BlueCloudPrintFX'

    // Measure exact model-space vertical bounds (feet to ahoge tip)
    sylvia.updateMatrixWorld(true)
    const box = new T.Box3()
    const invRoot = sylvia.matrixWorld.clone().invert()
    const tmpBox = new T.Box3()
    sylvia.traverse((o) => {
      if (!(o as T.Mesh).isMesh) return
      const m = o as T.Mesh
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      if (m.geometry.boundingBox) {
        tmpBox.copy(m.geometry.boundingBox).applyMatrix4(invRoot.clone().multiply(m.matrixWorld))
        box.union(tmpBox)
      }
    })
    this.modelMinY = isFinite(box.min.y) ? box.min.y : 0
    this.modelHeight = isFinite(box.max.y) ? max(1.2, box.max.y - this.modelMinY) : 1.62
    this.worldHeight = this.modelHeight * figurineScale
    this.shared.uHeight.value = this.worldHeight

    // Layer 2: Twin SkinnedMesh hologram cloud shell (depth prepass + additive contour) sharing exact Skeleton!
    const ghostDepthMat = makeCloudGhostDepthMaterial(shared)
    const ghostMat = makeCloudGhostMaterial(shared)
    const originals: T.SkinnedMesh[] = []
    sylvia.traverse((o) => {
      if ((o as T.SkinnedMesh).isSkinnedMesh) originals.push(o as T.SkinnedMesh)
    })
    for (const orig of originals) {
      const parent = orig.parent ?? sylvia
      const depthTwin = new T.SkinnedMesh(orig.geometry, ghostDepthMat)
      depthTwin.name = `${orig.name}_CloudDepth`
      depthTwin.userData.isGhostClone = true
      depthTwin.frustumCulled = false
      depthTwin.visible = false
      depthTwin.renderOrder = 13
      depthTwin.bind(orig.skeleton, orig.bindMatrix)
      depthTwin.position.copy(orig.position)
      depthTwin.quaternion.copy(orig.quaternion)
      depthTwin.scale.copy(orig.scale)
      parent.add(depthTwin)
      this.ghostClones.push(depthTwin)

      const twin = new T.SkinnedMesh(orig.geometry, ghostMat)
      twin.name = `${orig.name}_CloudGhost`
      twin.userData.isGhostClone = true
      twin.frustumCulled = false
      twin.visible = false
      twin.renderOrder = 14
      twin.bind(orig.skeleton, orig.bindMatrix)
      twin.position.copy(orig.position)
      twin.quaternion.copy(orig.quaternion)
      twin.scale.copy(orig.scale)
      parent.add(twin)
      this.ghostClones.push(twin)
    }

    // Layer 3: Area-weighted surface point-cloud (2,800 particles)
    const pcGeo = sampleSurfacePointCloud(sylvia, 2800, this.modelMinY, this.modelHeight)
    this.pointMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: {
        ...shared,
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uCloudSpread: { value: 1.0 },
        uPointAlpha: { value: 0.0 },
        uModelMinY: { value: this.modelMinY },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aNormal;
        attribute vec4 aSeed; // [normY, phase, jitter, size]
        uniform float uTime, uCutY, uCloudRise, uPixelRatio, uCloudSpread, uPointAlpha, uModelMinY;
        varying float vAlpha;
        varying float vHot;
        varying float vSeed;
        void main() {
          float normY = aSeed.x;
          float phase = aSeed.y;
          float jitter = aSeed.z;
          float sz = aSeed.w;
          vSeed = phase;

          // How close is this particle to being revealed by the rising cloud wave?
          float riseAmt = smoothstep(normY - 0.16, normY + 0.08, uCloudRise);
          float belowCut = smoothstep(uCutY + 0.04, uCutY - 0.06, normY);
          float nearCut = exp(-pow((normY - uCutY) / 0.085, 2.0));
          vHot = nearCut;

          // Position lifts & swirls upward from paper surface into exact silhouette
          vec3 p = position;
          float settle = clamp(riseAmt * 1.12, 0.0, 1.0);
          float swirlAng = (1.0 - settle) * 2.6 * (mod(phase, 2.0) > 1.0 ? 1.0 : -1.0) + uTime * 1.3 * (1.0 - settle);
          float cs = cos(swirlAng), sn = sin(swirlAng);
          vec2 xz = vec2(p.x * cs - p.z * sn, p.x * sn + p.z * cs);
          float spread = (1.0 - settle) * 0.42 * jitter * uCloudSpread;
          // Gentle cloud breathing while hovering above cut front
          float hover = smoothstep(uCutY, uCutY + 0.22, normY) * (1.0 - belowCut);
          vec3 drift = vec3(
            sin(uTime * 2.2 + phase) * 0.055 * hover,
            cos(uTime * 1.8 + phase * 1.3) * 0.035 * hover,
            cos(uTime * 2.0 + phase * 0.7) * 0.055 * hover
          );
          p.x = mix(xz.x + aNormal.x * spread, position.x, nearCut * 0.85) + drift.x;
          p.z = mix(xz.y + aNormal.z * spread, position.z, nearCut * 0.85) + drift.z;
          p.y = mix(uModelMinY + 0.02, position.y, pow(settle, 0.78)) + drift.y;

          // Slightly nudge outward so particles sparkle cleanly over the depth-prepassed ghost shell
          p += aNormal * (0.022 + nearCut * 0.045 * (0.5 + 0.5 * sin(phase + uTime * 9.0)));

          float alpha = riseAmt * (1.0 - belowCut * 0.94) * uPointAlpha;
          alpha *= (0.42 + 0.88 * nearCut) * (0.72 + 0.28 * sin(uTime * 5.2 + phase));
          vAlpha = alpha;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float basePt = (3.4 + sz * 3.8 + nearCut * 5.4) * uPixelRatio;
          gl_PointSize = alpha > 0.01 ? clamp(basePt / max(0.28, -mv.z), 1.5, 22.0) : 0.0;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vHot;
        varying float vSeed;
        void main() {
          if (vAlpha <= 0.008) discard;
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float core = exp(-d * d * 4.2);
          float halo = (1.0 - d) * (1.0 - d) * 0.55;
          vec3 colBlue = vec3(0.22, 0.76, 1.00);
          vec3 colIce = vec3(0.76, 0.97, 1.00);
          vec3 colWhite = vec3(1.00, 1.00, 1.00);
          vec3 col = mix(colBlue, colIce, 0.45 + 0.45 * sin(vSeed));
          col = mix(col, colWhite, vHot * 0.78);
          float a = (core + halo) * vAlpha;
          gl_FragColor = vec4(col * a, a);
        }
      `,
    })
    this.pointCloud = new T.Points(pcGeo, this.pointMat)
    this.pointCloud.frustumCulled = false
    this.pointCloud.renderOrder = 16
    this.pointCloud.scale.setScalar(figurineScale)
    this.group.add(this.pointCloud)

    // Layer 4: Horizontal Scan Light Ring & Volumetric Cut Sheet
    this.scanDiscMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      side: T.DoubleSide,
      uniforms: {
        uTime: shared.uTime,
        uAlpha: { value: 0 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uAlpha;
        varying vec2 vUv;
        ${GLSL_NOISE}
        void main() {
          if (uAlpha <= 0.002) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);

          // Razor-bright outer scan ring + soft wider bloom (refined & delicate)
          float mainRing = exp(-pow((r - 0.68) / 0.024, 2.0));
          float softBloom = exp(-pow((r - 0.68) / 0.11, 2.0)) * 0.42;
          float innerRing = exp(-pow((r - 0.55) / 0.015, 2.0)) * 0.40;

          // Delicate rotating dashed blueprint ticks outside main ring
          float ticks = smoothstep(0.35, 0.85, sin(ang * 24.0 + uTime * 2.4));
          float tickBand = exp(-pow((r - 0.80) / 0.018, 2.0)) * ticks * 0.58;

          // Translucent swirling cloud-map interference inside the slice disc
          float cloud = fbm(p * 4.2 + vec2(uTime * 1.1, -uTime * 0.8));
          float innerFill = (1.0 - smoothstep(0.45, 0.68, r)) * (0.12 + 0.24 * cloud);

          // Rotating bright scanner highlight node
          float node = pow(max(0.0, cos(ang - uTime * 5.2)), 10.0) * mainRing;
          float node2 = pow(max(0.0, cos(ang + uTime * 3.8 + 2.1)), 12.0) * innerRing;

          vec3 colCyan = vec3(0.18, 0.78, 1.00);
          vec3 colIce = vec3(0.68, 0.96, 1.00);
          vec3 colWhite = vec3(1.00, 1.00, 1.00);
          vec3 col = colCyan * (softBloom + innerFill + tickBand)
                   + colIce * (mainRing * 0.82 + innerRing)
                   + colWhite * (mainRing * 0.55 + node * 0.85 + node2 * 0.5);
          float a = clamp((mainRing * 0.92 + softBloom + innerRing + tickBand + innerFill + node) * uAlpha, 0.0, 1.0);
          gl_FragColor = vec4(col * a, a);
        }
      `,
    })
    const scanDisc = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), this.scanDiscMat)
    scanDisc.renderOrder = 18
    this.scanRingGroup.add(scanDisc)

    // Thin vertical glowing collar ribbon around scan ring for strong side-angle readability
    const collarGeo = new T.CylinderGeometry(0.34, 0.34, 0.016, 48, 1, true)
    const collarMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      side: T.DoubleSide,
      uniforms: { uAlpha: this.scanDiscMat.uniforms.uAlpha!, uTime: shared.uTime },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uAlpha, uTime;
        varying vec2 vUv;
        void main() {
          float y = 1.0 - abs(vUv.y - 0.5) * 2.0;
          float glow = pow(y, 2.2) * (0.72 + 0.28 * sin(vUv.x * 37.7 + uTime * 7.0));
          float a = glow * uAlpha * 0.85;
          gl_FragColor = vec4(vec3(0.70, 0.96, 1.0) * a, a);
        }
      `,
    })
    const collar = new T.Mesh(collarGeo, collarMat)
    collar.renderOrder = 18
    this.scanRingGroup.add(collar)
    this.group.add(this.scanRingGroup)

    // 4 delicate vertical holographic guide filaments (base pad -> scan ring)
    this.filamentsMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      side: T.DoubleSide,
      uniforms: { uAlpha: { value: 0 }, uTime: shared.uTime },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uAlpha, uTime;
        varying vec2 vUv;
        void main() {
          float edge = 1.0 - abs(vUv.x - 0.5) * 2.0;
          float pulse = 0.55 + 0.45 * sin(vUv.y * 14.0 - uTime * 8.0);
          float fade = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
          float a = pow(edge, 2.2) * pulse * fade * uAlpha * 0.34;
          gl_FragColor = vec4(vec3(0.45, 0.88, 1.0) * a, a);
        }
      `,
    })
    const beamCone = new T.Mesh(new T.CylinderGeometry(0.068, 0.095, 1.0, 32, 1, true), this.filamentsMat)
    beamCone.name = 'beamCone'
    beamCone.renderOrder = 13
    this.group.add(beamCone)

    // Layer 5A: Photo-surface base projection circle
    this.basePadMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      side: T.DoubleSide,
      uniforms: { uTime: shared.uTime, uAlpha: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uAlpha;
        varying vec2 vUv;
        void main() {
          if (uAlpha <= 0.002) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float r1 = exp(-pow((r - 0.56) / 0.025, 2.0));
          float r2 = exp(-pow((r - 0.78) / 0.018, 2.0)) * smoothstep(0.1, 0.7, sin(ang * 16.0 - uTime * 1.8));
          float r3 = exp(-pow((r - 0.34) / 0.016, 2.0)) * 0.6;
          float fill = exp(-r * r * 3.8) * 0.42;
          vec3 col = mix(vec3(0.18, 0.70, 1.0), vec3(0.82, 0.98, 1.0), r1 * 0.8 + fill * 0.4);
          float a = clamp((r1 + r2 * 0.75 + r3 + fill) * uAlpha, 0.0, 1.0);
          gl_FragColor = vec4(col * a, a);
        }
      `,
    })
    const basePad = new T.Mesh(new T.PlaneGeometry(0.25, 0.25).rotateX(-PI / 2), this.basePadMat)
    basePad.position.y = 0.0035
    basePad.renderOrder = 12
    this.group.add(basePad)

    // Layer 5B: Soft wide cyan light-spill decal on tabletop & Polaroid paper
    this.bounceMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      side: T.DoubleSide,
      uniforms: { uAlpha: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float r = length((vUv - 0.5) * 2.0);
          if (r > 1.0) discard;
          float a = pow(1.0 - r, 2.6) * uAlpha * 0.42;
          gl_FragColor = vec4(vec3(0.24, 0.78, 1.0) * a, a);
        }
      `,
    })
    const bounceDecal = new T.Mesh(new T.PlaneGeometry(0.92, 0.92).rotateX(-PI / 2), this.bounceMat)
    bounceDecal.position.y = 0.0025
    bounceDecal.renderOrder = 11
    this.group.add(bounceDecal)

    // Layer 5C: Swirling translucent blue cloud-mist puffs around the rising print front
    const mistCount = 68
    const mistPos = new Float32Array(mistCount * 3)
    const mistSeed = new Float32Array(mistCount * 4) // [angle, radius, heightPhase, size]
    let ms = 55109
    const mrnd = () => {
      ms = (ms * 1664525 + 1013904223) >>> 0
      return ms / 4294967296
    }
    for (let i = 0; i < mistCount; i++) {
      mistSeed[i * 4] = mrnd() * PI * 2
      mistSeed[i * 4 + 1] = 0.025 + mrnd() * 0.095
      mistSeed[i * 4 + 2] = mrnd()
      mistSeed[i * 4 + 3] = 0.55 + mrnd() * 1.15
    }
    const mistGeo = new T.BufferGeometry()
    mistGeo.setAttribute('position', new T.BufferAttribute(mistPos, 3))
    mistGeo.setAttribute('aSeed', new T.BufferAttribute(mistSeed, 4))
    this.mistMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: {
        uTime: shared.uTime,
        uCutY: shared.uCutY,
        uCloudRise: shared.uCloudRise,
        uHeight: shared.uHeight,
        uAlpha: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uCutY, uCloudRise, uHeight, uAlpha, uPixelRatio;
        varying float vAlpha;
        varying float vRot;
        void main() {
          float ang = aSeed.x + uTime * (0.45 + 0.35 * aSeed.w);
          float life = fract(aSeed.z + uTime * 0.32);
          float yNorm = mix(max(0.0, uCutY - 0.06), min(1.08, uCloudRise + 0.04), life);
          float rad = aSeed.y * (0.72 + 0.45 * sin(life * 3.14159)) * (1.0 - 0.45 * smoothstep(0.75, 1.0, yNorm));
          vec3 p = vec3(cos(ang) * rad, yNorm * uHeight, sin(ang) * rad);
          vAlpha = sin(life * 3.14159) * uAlpha * 0.16;
          vRot = ang * 0.7;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = vAlpha > 0.002 ? clamp((26.0 * aSeed.w * uPixelRatio) / max(0.32, -mv.z), 4.0, 64.0) : 0.0;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vRot;
        ${GLSL_NOISE}
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float cs = cos(vRot), sn = sin(vRot);
          vec2 rp = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
          float d = length(p) * 2.0;
          if (d > 1.0) discard;
          float puff = smoothstep(1.0, 0.15, d) * (0.55 + 0.45 * fbm(rp * 5.0 + 3.2));
          float a = puff * vAlpha;
          gl_FragColor = vec4(vec3(0.34, 0.84, 1.0) * a, a);
        }
      `,
    })
    this.mistPoints = new T.Points(mistGeo, this.mistMat)
    this.mistPoints.frustumCulled = false
    this.mistPoints.renderOrder = 15
    this.group.add(this.mistPoints)

    // Layer 5D: Ahoge-tip completion burst sparkles
    const bCount = 48
    const bPos = new Float32Array(bCount * 3)
    const bVel = new Float32Array(bCount * 4)
    for (let i = 0; i < bCount; i++) {
      const th = mrnd() * PI * 2
      const ph = Math.acos(2 * mrnd() - 1)
      const spd = 0.045 + mrnd() * 0.095
      bVel[i * 4] = sin(ph) * cos(th) * spd
      bVel[i * 4 + 1] = cos(ph) * spd * 0.85 + 0.025
      bVel[i * 4 + 2] = sin(ph) * sin(th) * spd
      bVel[i * 4 + 3] = 0.5 + mrnd() * 1.2
    }
    const bGeo = new T.BufferGeometry()
    bGeo.setAttribute('position', new T.BufferAttribute(bPos, 3))
    bGeo.setAttribute('aVel', new T.BufferAttribute(bVel, 4))
    this.burstMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: {
        uAge: { value: 1.0 }, // 0..1
        uOriginY: { value: this.worldHeight * 0.96 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aVel;
        uniform float uAge, uOriginY, uPixelRatio;
        varying float vAlpha;
        void main() {
          float k = clamp(uAge, 0.0, 1.0);
          float ease = 1.0 - pow(1.0 - k, 3.0);
          vec3 p = vec3(0.0, uOriginY, 0.0) + aVel.xyz * ease;
          vAlpha = sin(k * 3.14159) * (1.0 - k * 0.35);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = vAlpha > 0.01 ? clamp((5.5 * aVel.w * uPixelRatio * (1.0 - 0.4 * k)) / max(0.3, -mv.z), 1.5, 16.0) : 0.0;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          vec2 c = abs(gl_PointCoord - 0.5) * 2.0;
          float d = length(c);
          if (d > 1.0) discard;
          float star = exp(-c.x * 6.0) * exp(-c.y * 1.4) + exp(-c.y * 6.0) * exp(-c.x * 1.4);
          float core = exp(-d * d * 5.0);
          float a = clamp((core + star * 0.45) * vAlpha, 0.0, 1.0);
          gl_FragColor = vec4(vec3(0.86, 0.99, 1.0) * a, a);
        }
      `,
    })
    this.burstPoints = new T.Points(bGeo, this.burstMat)
    this.burstPoints.frustumCulled = false
    this.burstPoints.renderOrder = 19
    this.group.add(this.burstPoints)
    this.group.visible = false
  }

  setGhostClonesVisible(visible: boolean): void {
    for (let i = 0; i < this.ghostClones.length; i++) {
      this.ghostClones[i]!.visible = visible
    }
  }

  /**
   * Evaluates all 5 VFX layers deterministically for any normalized progress `p ∈ [0, 1]`.
   * Works identically for live playback (2.2s / 1.1s) AND frozen 0%–100% scrubber inspection!
   */
  apply(p: number, time: number, anchorPos: T.Vector3, anchorYaw: number): {
    cutY: number
    cloudRise: number
    sylviaVisible: boolean
    phaseLabel: string
  } {
    this.shared.uTime.value = time
    this.shared.uBaseY.value = anchorPos.y
    this.group.position.copy(anchorPos)
    this.pointCloud.rotation.y = anchorYaw

    if (p <= 0.001) {
      this.shared.uPrintActive.value = 0
      this.shared.uGhostAlpha.value = 0
      this.shared.uCutY.value = -0.05
      this.shared.uCloudRise.value = 0
      this.shared.uFinishFlash.value = 0
      this.group.visible = false
      this.setGhostClonesVisible(false)
      return { cutY: -0.05, cloudRise: 0, sylviaVisible: false, phaseLabel: '2D 终端待命' }
    }

    if (p >= 0.999) {
      this.shared.uPrintActive.value = 0
      this.shared.uGhostAlpha.value = 0
      this.shared.uCutY.value = 1.2
      this.shared.uCloudRise.value = 0
      this.shared.uFinishFlash.value = 0
      this.group.visible = false
      this.setGhostClonesVisible(false)
      return { cutY: 1.0, cloudRise: 0, sylviaVisible: true, phaseLabel: '成型完成 · 3D 自由移动' }
    }

    this.group.visible = true
    this.shared.uPrintActive.value = 1.0

    // Sub-curves (overlapping camera pull-back + rising cloud silhouette + bottom-to-top scan ring)
    const padIn = smooth(0.01, 0.14, p)
    const padOut = 1 - smooth(0.84, 0.99, p)
    const padAlpha = padIn * padOut

    const cloudRise = smooth(0.07, 0.44, p) * 1.12
    const ghostFadeIn = smooth(0.08, 0.24, p)
    const ghostFadeOut = 1 - smooth(0.82, 0.92, p)
    const ghostAlpha = ghostFadeIn * ghostFadeOut
    this.setGhostClonesVisible(ghostAlpha > 0.002)

    // Scan ring sweeps shoe soles (-0.02) -> ahoge tip (1.06) during p ∈ [0.22, 0.88]
    const scanT = clamp((p - 0.22) / 0.66, 0, 1)
    // Balanced blend (65% linear + 35% smoothstep) so boots, skirt, capelet, eyes & ahoge all get clear showcase time
    const sSmooth = scanT * scanT * (3 - 2 * scanT)
    const scanEase = lerp(scanT, sSmooth, 0.35)
    const cutY = lerp(-0.02, 1.06, scanEase)

    const ringIn = smooth(0.19, 0.27, p)
    const ringOut = 1 - smooth(0.84, 0.92, p)
    const ringAlpha = ringIn * ringOut

    const finishFlash = p > 0.84 && p < 0.995 ? 1 - (p - 0.84) / 0.155 : 0
    const burstAge = p > 0.85 ? clamp((p - 0.85) / 0.14, 0, 1) : 1.0

    this.shared.uCutY.value = cutY
    this.shared.uCloudRise.value = cloudRise
    this.shared.uGhostAlpha.value = ghostAlpha
    this.shared.uFinishFlash.value = finishFlash

    this.pointMat.uniforms.uPointAlpha!.value = smooth(0.06, 0.18, p) * (1 - smooth(0.84, 0.96, p)) * 0.95
    this.pointCloud.visible = this.pointMat.uniforms.uPointAlpha!.value > 0
    this.pointMat.uniforms.uCloudSpread!.value = lerp(1.15, 0.38, smooth(0.08, 0.50, p))

    this.scanDiscMat.uniforms.uAlpha!.value = ringAlpha
    const rFit = silhouetteRadius(cutY)
    const ringScale = rFit * 2.28 * (1 - smooth(0.84, 0.91, p) * 0.55)
    this.scanRingGroup.visible = ringAlpha > 0.005
    this.scanRingGroup.position.y = max(0.004, cutY * this.worldHeight)
    this.scanRingGroup.scale.set(ringScale, 1, ringScale)

    const cone = this.group.getObjectByName('beamCone') as T.Mesh
    const coneH = max(0.01, max(cutY, cloudRise * 0.88) * this.worldHeight)
    cone.scale.set(1, coneH, 1)
    cone.position.y = coneH * 0.5
    this.filamentsMat.uniforms.uAlpha!.value = smooth(0.08, 0.22, p) * (1 - smooth(0.82, 0.94, p)) * 0.65

    this.basePadMat.uniforms.uAlpha!.value = padAlpha * 0.72
    this.bounceMat.uniforms.uAlpha!.value = padAlpha * (0.55 + 0.28 * ringAlpha)
    this.mistMat.uniforms.uAlpha!.value = smooth(0.07, 0.22, p) * (1 - smooth(0.82, 0.95, p)) * 0.82

    this.mistPoints.visible = this.mistMat.uniforms.uAlpha!.value > 0
    cone.visible = this.filamentsMat.uniforms.uAlpha!.value > 0

    this.burstMat.uniforms.uAge!.value = burstAge
    this.burstPoints.visible = p > 0.85 && p < 0.995

    let phaseLabel = '拉远视角 · 2D 锚影留驻'
    if (p < 0.22) phaseLabel = '相片拉远 · 蓝光点云升起'
    else if (cutY < 0.24) phaseLabel = '逐层实化 · 鞋靴与脚踝'
    else if (cutY < 0.46) phaseLabel = '逐层实化 · 百褶裙摆'
    else if (cutY < 0.60) phaseLabel = '逐层实化 · 薄荷青披肩'
    else if (cutY < 0.82) phaseLabel = '逐层实化 · 面部与渐变眼'
    else if (p < 0.88) phaseLabel = '逐层实化 · 发顶与呆毛'
    else phaseLabel = '蓝光收束 · 发丝物理唤醒'

    return {
      cutY,
      cloudRise,
      sylviaVisible: p > 0.06,
      phaseLabel,
    }
  }
}
