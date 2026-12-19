import * as T from 'three'
import { PRESERVE_AO_ADDITIVE_BLEND } from '../../world3d/gpu-ao.ts'
import { resolveQSylviaAoMask } from '../../world3d/print-fx.ts'
import { LEVEL_2D_SPAWN_WORLD, SEAM_ANCHOR, SELFIE_STICK_TARGET } from './timeline.ts'

export { resolveQSylviaAoMask }

const PI = Math.PI
const clamp = T.MathUtils.clamp

export interface AbsorbSharedUniforms {
  uTime: { value: number }
  uAbsorb: { value: number }
  uLensPos: { value: T.Vector3 }
  uActorCenter: { value: T.Vector3 }
  uAoEnabled: { value: number }
}

export function createAbsorbUniforms(): AbsorbSharedUniforms {
  return {
    uTime: { value: 0 },
    uAbsorb: { value: 0 },
    uLensPos: { value: new T.Vector3() },
    uActorCenter: { value: new T.Vector3() },
    uAoEnabled: { value: 0 },
  }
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
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = m * p * 2.04 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }
`

/**
 * WhiteTide-compatible Skinned Anime NPR Material with shutter light-absorption dissolve.
 * Identical to crisp idle NPR when `uAbsorb == 0`; when `uAbsorb` sweeps 0 -> 1, the silhouette
 * closest to the miniature camera lens turns into glowing cyan-gold light first and dissolves cleanly.
 */
export function makeAbsorbableSylviaNPRMaterial(
  srcMap: T.Texture | null,
  keyDir: T.Vector3,
  keyCol: T.Vector3,
  fillCol: T.Vector3,
  maxAniso: number,
  shared: AbsorbSharedUniforms,
  aoMask: number,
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
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform float uAbsorb;
      uniform vec3 uLensPos;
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
        // Gentle luminous pull toward lens right as vertices approach dissolve front
        if (uAbsorb > 0.001) {
          vec3 toLens = uLensPos - wp.xyz;
          float dist = length(toLens);
          float proximity = clamp(1.0 - dist / 0.24, 0.0, 1.0);
          float pull = smoothstep(0.15, 0.95, uAbsorb + proximity * 0.25) * uAbsorb * 0.16;
          wp.xyz += toLens * pull;
        }
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vViewNormal = normalize(normalMatrix * objectNormal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 keyDir, keyCol, fillCol, uLensPos, uActorCenter;
      uniform float lit, aoMask, uAoEnabled, uTime, uAbsorb;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vWorldPos;
      ${GLSL_NOISE}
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

        if (uAbsorb > 0.001) {
          float dLens = length(vWorldPos - uLensPos);
          // Normalized dissolve order: parts nearest the lens + head dissolve first, boots last
          float order = clamp((dLens - 0.035) / 0.24, 0.0, 1.0);
          float noise = (fbm(vWorldPos.xy * 42.0 + vec2(uTime * 2.2, vWorldPos.z * 32.0)) - 0.5) * 0.18;
          float field = order + noise;
          float front = uAbsorb * 1.04 - 0.06;
          if (field < front) discard;

          float band = 1.0 - smoothstep(0.0, 0.18, field - front);
          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 2.0) * smoothstep(0.0, 0.35, uAbsorb);
          vec3 energyCol = mix(vec3(0.42, 0.94, 1.0), vec3(1.0, 0.93, 0.68), band * 0.65);
          col = mix(col, energyCol * 1.38, clamp(band * 0.95 + fresnel * 0.62, 0.0, 1.0));
        }

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), mix(1.0, aoMask, uAoEnabled));
      }
    `,
  })
}

/**
 * Samples area-weighted surface points across Q-Sylvia's bind-pose meshes so the
 * shutter light-absorption particles genuinely peel off her 3D silhouette and stream into the lens!
 */
function sampleSilhouettePoints(root: T.Group, count: number): T.BufferGeometry {
  root.updateMatrixWorld(true)
  const invRoot = root.matrixWorld.clone().invert()
  const triangles: { a: T.Vector3; b: T.Vector3; c: T.Vector3; n: T.Vector3; area: number }[] = []
  let totalArea = 0

  const va = new T.Vector3()
  const vb = new T.Vector3()
  const vc = new T.Vector3()
  const ab = new T.Vector3()
  const ac = new T.Vector3()
  const cross = new T.Vector3()

  root.traverse((o) => {
    if (!(o as T.Mesh).isMesh) return
    const mesh = o as T.Mesh
    const pos = mesh.geometry.getAttribute('position')
    if (!pos) return
    const idx = mesh.geometry.getIndex()
    const toRoot = invRoot.clone().multiply(mesh.matrixWorld)
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3)
    const step = Math.max(1, Math.floor(triCount / 2200))
    for (let i = 0; i < triCount; i += step) {
      const i0 = idx ? idx.getX(i * 3) : i * 3
      const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1
      const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2
      va.fromBufferAttribute(pos, i0).applyMatrix4(toRoot)
      vb.fromBufferAttribute(pos, i1).applyMatrix4(toRoot)
      vc.fromBufferAttribute(pos, i2).applyMatrix4(toRoot)
      ab.subVectors(vb, va)
      ac.subVectors(vc, va)
      cross.crossVectors(ab, ac)
      const area = cross.length() * 0.5
      if (area < 1e-8) continue
      totalArea += area
      triangles.push({
        a: va.clone(),
        b: vb.clone(),
        c: vc.clone(),
        n: cross.clone().normalize(),
        area: totalArea,
      })
    }
  })

  let seed = 20261219
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296

  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const meta = new Float32Array(count * 4) // [orderBias, phase, swirlSign, size]

  for (let i = 0; i < count; i++) {
    const pick = rand() * totalArea
    let lo = 0
    let hi = triangles.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (triangles[mid]!.area < pick) lo = mid + 1
      else hi = mid
    }
    const tri = triangles[lo]!
    let u = rand()
    let v = rand()
    if (u + v > 1) {
      u = 1 - u
      v = 1 - v
    }
    const w = 1 - u - v
    const px = tri.a.x * w + tri.b.x * u + tri.c.x * v
    const py = tri.a.y * w + tri.b.y * u + tri.c.y * v
    const pz = tri.a.z * w + tri.b.z * u + tri.c.z * v

    positions[i * 3] = px
    positions[i * 3 + 1] = py
    positions[i * 3 + 2] = pz
    normals[i * 3] = tri.n.x
    normals[i * 3 + 1] = tri.n.y
    normals[i * 3 + 2] = tri.n.z

    // Upper body & front-right dissolve first, lower boots last
    const heightOrder = clamp(1.0 - py / 1.52, 0, 1)
    const jitter = (rand() - 0.5) * 0.18
    meta[i * 4] = clamp(heightOrder * 0.72 + jitter + 0.08, 0.02, 0.86)
    meta[i * 4 + 1] = rand() * PI * 2
    meta[i * 4 + 2] = rand() > 0.5 ? 1 : -1
    meta[i * 4 + 3] = 0.75 + rand() * 0.9
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('aNormal', new T.BufferAttribute(normals, 3))
  geo.setAttribute('aMeta', new T.BufferAttribute(meta, 4))
  return geo
}

/**
 * 1,800 surface-sampled luminous particles that peel off Q-Sylvia's 3D silhouette
 * and spiral directly into the miniature camera's glowing lens aperture.
 */
export class SelfieAbsorbParticles {
  readonly points: T.Points
  private readonly mat: T.ShaderMaterial

  constructor(sylviaUnscaled: T.Group, figurineScale: number) {
    const geo = sampleSilhouettePoints(sylviaUnscaled, 1800)
    this.mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: {
        uTime: { value: 0 },
        uAbsorb: { value: 0 },
        uLensLocal: { value: new T.Vector3() },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aNormal;
        attribute vec4 aMeta; // [startThreshold, phase, swirlSign, size]
        uniform float uTime, uAbsorb, uPixelRatio;
        uniform vec3 uLensLocal;
        varying float vAlpha;
        varying float vMix;
        void main() {
          float startT = aMeta.x * 0.62;
          float phase = aMeta.y;
          float swirlSign = aMeta.z;
          float sz = aMeta.w;

          // Local flight progress k in [0, 1] from surface detachment -> entering lens glass
          float k = clamp((uAbsorb - startT * 0.72) / 0.46, 0.0, 1.0);
          float alive = step(0.001, k) * step(k, 0.995);

          // Curved spiral vortex path from body surface -> miniature camera lens
          float ease = k * k * (2.2 - 1.2 * k);
          vec3 p = mix(position, uLensLocal, ease);

          // Spiral swirl widest mid-flight, collapsing tightly into the aperture at k = 1
          float arc = sin(k * 3.14159265);
          float ang = phase + k * 4.8 * swirlSign;
          vec3 perp1 = normalize(cross(uLensLocal - position + vec3(0.001, 0.01, 0.0), vec3(0.0, 1.0, 0.0)));
          vec3 perp2 = normalize(cross(uLensLocal - position + vec3(0.001, 0.01, 0.0), perp1));
          float radius = arc * (0.16 + 0.12 * sin(phase * 3.0)) * (1.0 - k * 0.55);
          p += (perp1 * cos(ang) + perp2 * sin(ang)) * radius + aNormal * arc * 0.06;

          vMix = clamp(k * 1.15, 0.0, 1.0);
          vAlpha = alive * pow(sin(k * 3.14159265), 0.7) * (0.78 + 0.22 * sin(uTime * 14.0 + phase));

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp((16.5 * sz * (0.5 + 0.85 * arc) * uPixelRatio) / max(0.22, -mv.z), 2.0, 26.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vMix;
        void main() {
          if (vAlpha < 0.01) discard;
          vec2 c = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(c, c);
          if (r2 > 1.0) discard;
          float glow = exp(-r2 * 4.2);
          float core = exp(-r2 * 14.0);
          vec3 cyan = vec3(0.42, 0.94, 1.0);
          vec3 gold = vec3(1.0, 0.90, 0.60);
          vec3 col = mix(cyan, gold, vMix * 0.55) + vec3(0.55) * core;
          gl_FragColor = vec4(col, (glow * 0.85 + core * 0.45) * vAlpha);
        }
      `,
    })

    this.points = new T.Points(geo, this.mat)
    this.points.scale.setScalar(figurineScale)
    this.points.frustumCulled = false
    this.points.renderOrder = 18
    this.points.visible = false
  }

  update(
    t: number,
    absorbProgress: number,
    actorPos: T.Vector3,
    actorYaw: number,
    lensWorldPos: T.Vector3,
  ): void {
    const active = absorbProgress > 0.002 && absorbProgress < 0.998
    this.points.visible = active
    if (!active) return
    this.points.position.copy(actorPos)
    this.points.rotation.set(0, actorYaw, 0)
    this.points.updateMatrixWorld(true)
    const inv = this.points.matrixWorld.clone().invert()
    const lensLocal = lensWorldPos.clone().applyMatrix4(inv)
    this.mat.uniforms.uTime!.value = t
    this.mat.uniforms.uAbsorb!.value = absorbProgress
    ;(this.mat.uniforms.uLensLocal!.value as T.Vector3).copy(lensLocal)
  }
}

/**
 * Dimensional seam ignition & luminous crossing stream connecting the stuck Selfie Polaroid
 * on the left directly into the live 2D Season Cloister photo on the right.
 */
export class SeamBridgeVFX {
  readonly group = new T.Group()
  private readonly seamMat: T.ShaderMaterial
  private readonly ribbonMat: T.ShaderMaterial
  private readonly streamMat: T.ShaderMaterial
  private readonly burstMat: T.ShaderMaterial
  private readonly burstMesh: T.Mesh

  constructor() {
    this.group.name = 'Selfie_SeamBridgeVFX'

    // 1. Crisp golden-cyan dimensional seam line along the exact touching border (x = SEAM_ANCHOR.x)
    this.seamMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uGlow;
        varying vec2 vUv;
        void main() {
          if (uGlow < 0.005) discard;
          float dx = abs(vUv.x - 0.5) * 2.0;
          float dy = abs(vUv.y - 0.5) * 2.0;
          float endFade = 1.0 - smoothstep(0.66, 1.0, dy);
          float core = exp(-dx * dx * 36.0);
          float halo = exp(-dx * dx * 4.8) * 0.65;
          float flow = 0.72 + 0.28 * sin(vUv.y * 18.0 - uTime * 7.5);
          vec3 col = mix(vec3(0.45, 0.94, 1.0), vec3(1.0, 0.92, 0.62), core * 0.78 + 0.15);
          float alpha = (core + halo) * endFade * flow * uGlow;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
    const seamPlane = new T.Mesh(
      new T.PlaneGeometry(0.072, SEAM_ANCHOR.length).rotateX(-PI / 2),
      this.seamMat,
    )
    seamPlane.position.set(SEAM_ANCHOR.x, SEAM_ANCHOR.y, SEAM_ANCHOR.z)
    seamPlane.renderOrder = 16
    this.group.add(seamPlane)

    // 1b. Sleek luminous arched crossing light ribbon spanning Selfie Polaroid -> over Seam -> 2D Sylvia spawn!
    const arcCurve = new T.QuadraticBezierCurve3(
      new T.Vector3(SELFIE_STICK_TARGET.x + 0.02, SELFIE_STICK_TARGET.y + 0.008, SELFIE_STICK_TARGET.z),
      new T.Vector3(SEAM_ANCHOR.x + 0.005, SEAM_ANCHOR.y + 0.052, (SELFIE_STICK_TARGET.z + LEVEL_2D_SPAWN_WORLD.z) * 0.5),
      new T.Vector3(LEVEL_2D_SPAWN_WORLD.x, LEVEL_2D_SPAWN_WORLD.y + 0.004, LEVEL_2D_SPAWN_WORLD.z),
    )
    const ribbonGeo = new T.TubeGeometry(arcCurve, 44, 0.0052, 10, false)
    this.ribbonMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: {
        uTime: { value: 0 },
        uCross: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uCross;
        varying vec2 vUv;
        void main() {
          // Complete crossing right as 2D Sylvia arrives (~uCross 0.02..0.76) so touchdown stays clean & unoccluded
          float p = clamp(uCross / 0.78, 0.0, 1.0);
          if (p < 0.01 || p > 0.995) discard;
          float head = p * 1.32 - 0.04;
          float tail = head - 0.52;
          float body = smoothstep(tail, head - 0.08, vUv.x) * (1.0 - smoothstep(head - 0.02, head + 0.07, vUv.x));
          float core = exp(-pow((vUv.x - (head - 0.04)) / 0.11, 2.0));
          float shimmer = 0.76 + 0.24 * sin(vUv.x * 26.0 - uTime * 16.0);
          float radial = sin(vUv.y * 3.14159265);
          vec3 col = mix(vec3(0.40, 0.94, 1.0), vec3(1.0, 0.90, 0.56), core * 0.68 + vUv.x * 0.25);
          float env = sin(p * 3.14159265);
          float alpha = (body * 0.68 + core * 0.48) * radial * shimmer * env;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
    const ribbonMesh = new T.Mesh(ribbonGeo, this.ribbonMat)
    ribbonMesh.renderOrder = 18
    this.group.add(ribbonMesh)

    // 2. 920 crossing light-stream motes arcing from Selfie Polaroid portrait -> over seam -> 2D level spawn
    const count = 920
    const starts = new Float32Array(count * 3)
    const metas = new Float32Array(count * 4) // [delay, arcHeight, lateralOffset, size]
    let seed = 884217
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296

    for (let i = 0; i < count; i++) {
      // Sample organically inside the Selfie Polaroid portrait window
      const rx = (rand() - 0.5) * 0.17
      const rz = (rand() - 0.5) * 0.19 - 0.015
      starts[i * 3] = SELFIE_STICK_TARGET.x + rx
      starts[i * 3 + 1] = SELFIE_STICK_TARGET.y + 0.004
      starts[i * 3 + 2] = SELFIE_STICK_TARGET.z + rz

      // Left-to-right sweep release so portrait visibly streams rightward across the seam right on cue
      const normX = clamp((rx + 0.085) / 0.17, 0, 1)
      metas[i * 4] = normX * 0.22 + rand() * 0.12
      metas[i * 4 + 1] = 0.032 + rand() * 0.044
      metas[i * 4 + 2] = (rand() - 0.5) * 0.038
      metas[i * 4 + 3] = 0.75 + rand() * 0.95
    }

    const streamGeo = new T.BufferGeometry()
    streamGeo.setAttribute('position', new T.BufferAttribute(starts, 3))
    streamGeo.setAttribute('aMeta', new T.BufferAttribute(metas, 4))

    this.streamMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: {
        uTime: { value: 0 },
        uCross: { value: 0 },
        uTarget: { value: new T.Vector3(LEVEL_2D_SPAWN_WORLD.x, LEVEL_2D_SPAWN_WORLD.y, LEVEL_2D_SPAWN_WORLD.z) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aMeta; // [delay, arcHeight, lateralZ, size]
        uniform float uTime, uCross, uPixelRatio;
        uniform vec3 uTarget;
        varying float vAlpha;
        varying float vProg;
        void main() {
          float delay = aMeta.x;
          float arcH = aMeta.y;
          float latZ = aMeta.z;
          float sz = aMeta.w;

          float k = clamp((uCross * 1.18 - delay) / (0.86 - delay + 0.001), 0.0, 1.0);
          float alive = step(0.002, k) * step(k, 0.996);
          float ease = k * k * (3.0 - 2.0 * k);

          vec3 p = mix(position, uTarget, ease);
          float hump = sin(k * 3.14159265);
          p.y += hump * arcH;
          p.z += sin(k * 6.28318 + delay * 12.0) * latZ * hump;

          vProg = k;
          vAlpha = alive * sin(k * 3.14159265) * (0.78 + 0.22 * sin(uTime * 15.0 + delay * 20.0));

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp((18.5 * sz * (0.6 + 0.75 * hump) * uPixelRatio) / max(0.25, -mv.z), 2.0, 26.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vProg;
        void main() {
          if (vAlpha < 0.01) discard;
          vec2 c = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(c, c);
          if (r2 > 1.0) discard;
          float glow = exp(-r2 * 4.5);
          float core = exp(-r2 * 14.0);
          vec3 col = mix(vec3(0.45, 0.95, 1.0), vec3(1.0, 0.90, 0.56), smoothstep(0.25, 0.85, vProg)) + vec3(0.45) * core;
          gl_FragColor = vec4(col, (glow * 0.88 + core * 0.4) * vAlpha);
        }
      `,
    })
    const streamPoints = new T.Points(streamGeo, this.streamMat)
    streamPoints.frustumCulled = false
    streamPoints.renderOrder = 19
    this.group.add(streamPoints)

    // 3. Concentric touchdown arrival ripple right on the 2D level photo surface
    this.burstMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: { uBurst: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uBurst;
        varying vec2 vUv;
        void main() {
          if (uBurst < 0.005) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float progress = 1.0 - uBurst;
          float ringR = mix(0.08, 0.88, progress);
          float ring = exp(-pow((r - ringR) / 0.075, 2.0));
          float core = exp(-r * r * 12.0) * uBurst;
          vec3 col = mix(vec3(0.46, 0.95, 1.0), vec3(1.0, 0.92, 0.62), 0.55);
          gl_FragColor = vec4(col, (ring * 0.92 + core * 0.7) * uBurst);
        }
      `,
    })
    this.burstMesh = new T.Mesh(new T.PlaneGeometry(0.24, 0.24).rotateX(-PI / 2), this.burstMat)
    this.burstMesh.position.set(LEVEL_2D_SPAWN_WORLD.x, LEVEL_2D_SPAWN_WORLD.y + 0.003, LEVEL_2D_SPAWN_WORLD.z)
    this.burstMesh.renderOrder = 17
    this.group.add(this.burstMesh)
  }

  update(t: number, seamGlow: number, crossProgress: number, arrivalBurst: number): void {
    this.seamMat.uniforms.uTime!.value = t
    this.seamMat.uniforms.uGlow!.value = seamGlow
    this.ribbonMat.uniforms.uTime!.value = t
    this.ribbonMat.uniforms.uCross!.value = crossProgress
    this.streamMat.uniforms.uTime!.value = t
    this.streamMat.uniforms.uCross!.value = crossProgress
    this.burstMat.uniforms.uBurst!.value = arrivalBurst
    this.burstMesh.visible = arrivalBurst > 0.005
  }
}
