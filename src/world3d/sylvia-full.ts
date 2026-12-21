import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

export type SylviaFullTier = 'high' | 'low'

export interface SylviaFaceValues {
  smile?: number
  happy?: number
  sad?: number
  serious?: number
  surprise?: number
  aa?: number
  ih?: number
  ou?: number
  ee?: number
  oh?: number
  blinkL?: number
  blinkR?: number
  up?: number
  lookX?: number
  lookZ?: number
}

export interface SylviaTideLighting {
  paint: THREE.ShaderMaterial
  common: string
}

export interface SylviaFullUniforms {
  night: THREE.IUniform<number>
  lightDir: THREE.IUniform<THREE.Vector3>
  sun: THREE.IUniform<THREE.Vector3>
  sky: THREE.IUniform<THREE.Vector3>
  power: THREE.IUniform<number>
  rim: THREE.IUniform<number>
  look: THREE.IUniform<THREE.Vector2>
  uAoEnabled: THREE.IUniform<number>
  /** 0 = WhiteTide, 1 = dark magical-girl override. */
  bossDark: THREE.IUniform<number>
  /** Warm desk-lamp reveal used by the shadow phase. */
  bossReveal: THREE.IUniform<number>
  /** Red/purple corruption pulse, intentionally cheap and material-only. */
  bossGlitch: THREE.IUniform<number>
  bossTime: THREE.IUniform<number>
  [key: string]: THREE.IUniform<unknown>
}

export interface SylviaFullAvatar {
  root: THREE.Group
  parts: THREE.SkinnedMesh[]
  uniforms: SylviaFullUniforms
  face: (values?: SylviaFaceValues) => void
  pose: (amount?: number, skipMatrixUpdate?: boolean) => void
  setQuality: (q: 0 | 1 | 2) => void
  dispose: () => void
  mixer: THREE.AnimationMixer
  clip: THREE.AnimationClip | undefined
  readonly clips: readonly THREE.AnimationClip[]
}

const MOUTH_AND_MOOD_KEYS = [
  'smile',
  'happy',
  'sad',
  'serious',
  'surprise',
  'aa',
  'ih',
  'ou',
  'ee',
  'oh',
] as const

export const SYLVIA_FULL_SPECS = {
  rawHeightMeters: 1.196,
  defaultLifeSizeMeters: 1.72,
  tabletopHeightMeters: 0.181,
  mobileTierBreakpointPx: 780,
  bones: 76,
  skinnedBones: 75,
  meshes: 96,
  vertices: 128_130,
  waveClipName: 'Wave',
  walkClipName: 'Walk_Test',
  runClipName: 'Run_Test',
  wavePoseDurationSeconds: 0.72,
  walkPeriodSeconds: 1,
  runPeriodSeconds: 2 / 3,
  walkStrideRawMeters: 0.88,
  runStrideRawMeters: 1.32,
  morphNames: [
    'smile',
    'happy',
    'sad',
    'serious',
    'surprise',
    'aa',
    'ih',
    'ou',
    'ee',
    'oh',
    'blinkL',
    'blinkR',
    'up',
  ] as const,
  tiers: {
    high: {
      filename: 'sylvia-full-high.glb',
      bytes: 4_713_100,
      triangles: 129_194,
      draws: 7,
    },
    low: {
      filename: 'sylvia-full-low.glb',
      bytes: 2_494_848,
      triangles: 74_182,
      draws: 7,
    },
  },
} as const

export function selectSylviaFullTier(
  viewportWidth: number,
  requested?: string | null,
): SylviaFullTier {
  if (requested === 'low' || requested === 'high') return requested
  return viewportWidth < SYLVIA_FULL_SPECS.mobileTierBreakpointPx ? 'low' : 'high'
}

export function resolveSylviaFullScale(
  targetHeightMeters: number = SYLVIA_FULL_SPECS.defaultLifeSizeMeters,
): number {
  return targetHeightMeters / SYLVIA_FULL_SPECS.rawHeightMeters
}

export function getSylviaFullModelUrl(
  tier: SylviaFullTier = 'high',
  baseUrl = './',
): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return `${normalizedBase}assets/models/${SYLVIA_FULL_SPECS.tiers[tier].filename}`
}

export function normalizeSylviaFaceValues(
  values: SylviaFaceValues = {},
): Record<string, number> {
  const weights: Record<string, number> = {}
  for (const key of SYLVIA_FULL_SPECS.morphNames) {
    const raw = values[key]
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      weights[key] = raw
    }
  }
  const autoBlink = Math.max(
    weights.happy ?? 0,
    (weights.serious ?? 0) * 0.19,
    (weights.sad ?? 0) * 0.1,
  )
  weights.blinkL = Math.max(autoBlink, weights.blinkL ?? 0)
  weights.blinkR = Math.max(autoBlink, weights.blinkR ?? 0)

  let sum = 0
  for (const key of MOUTH_AND_MOOD_KEYS) {
    sum += weights[key] ?? 0
  }
  const divisor = Math.max(1, sum)
  for (const key of MOUTH_AND_MOOD_KEYS) {
    weights[key] = (weights[key] ?? 0) / divisor
  }
  return weights
}

const VERTEX_SHADER = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
attribute vec4 _detail;
varying vec4 attr;
varying vec3 norm,local,wtPosition;
varying vec2 st;
#ifdef PAINT
attribute vec4 color;
varying vec3 pigment;
#endif
void main(){
 attr=_detail; st=uv;local=position;
 #ifdef PAINT
 pigment=max(vec3(0.),1.055*pow(color.rgb,vec3(.4166667))-.055);
 #endif
 #include <skinbase_vertex>
 #include <beginnormal_vertex>
 #include <skinnormal_vertex>
 norm=normalMatrix*objectNormal;
 #include <begin_vertex>
 #include <morphtarget_vertex>
 #include <skinning_vertex>
 wtPosition=(modelMatrix*vec4(transformed,1.)).xyz;
 #include <project_vertex>
}`

const FRAGMENT_SHADER = `
uniform sampler2D albedo;
uniform vec3 lightDir,sun,sky;
uniform float power,rim,uAoEnabled;
uniform float bossDark,bossReveal,bossGlitch,bossTime;
uniform float night;
uniform vec2 look;
varying vec4 attr;
varying vec3 norm,local,wtPosition;
varying vec2 st;
#ifdef PAINT
varying vec3 pigment;
#endif
float bell(float t){return exp(-t*t);}
void main(){
 vec3 c;
  float darkMix = smoothstep(.02,.98,bossDark);
  float reveal = clamp(bossReveal, 0., 1.);
  float glitch = bossGlitch * (.5 + .5*sin(bossTime*8. + local.y*19. + st.x*11.));
  vec3 darkTint = vec3(.25,.10,.38);
  vec3 darkLift = vec3(.028,.014,.050);
  vec3 magentaTint = vec3(.82,.055,.34);
 #ifdef PAINT
 c=pigment;
 #else
 vec2 uv0=st;
 #ifdef Eye
 uv0=clamp(uv0+vec2(-.092,.066)*look,vec2(.002),vec2(.998));
 #endif
 c=texture2D(albedo,uv0).rgb;
 #endif
  // Dark Sylvia is a material override, so the same GLB, skeleton and morphs
  // can serve both the player and the final boss. The reveal pass lifts the
  // shadow phase with a warm desk-lamp edge while the glitch term stays local
  // to the silhouette and avoids a second post-processing pass.
 #if defined(Ink) || defined(Eye)
 c*=mix(vec3(1.),sun,.18);
  #ifdef Eye
   // Preserve the authored eye texture and geometry, then add only a restrained
   // boss tint so the iris detail remains readable underneath the overlay.
   float eyeBossMix = darkMix * (.46 + .16 * bossGlitch);
   // Re-map channels instead of multiplying by a near-white tint. This keeps
   // the iris texture and highlights readable while making the boss shift
   // visibly magenta-violet over the authored blue eye.
   vec3 eyeBossShift = vec3(c.r * 1.16 + c.b * .22, c.g * .48, c.b * .70 + c.r * .16);
   c = mix(c, eyeBossShift, eyeBossMix);
  #endif
 #else
  c = mix(c, c * darkTint + darkLift + magentaTint * (glitch*.16), darkMix);
 vec3 N=normalize(norm); if(N.z<0.)N=-N;
 vec3 direct=normalize(mat3(viewMatrix)*lightDir);
 vec3 L=normalize(mix(normalize(vec3(-.32,.55,.77)),direct,.354));
 float contact=1.;
 #ifdef WORLD_TIDE
 vec3 wn=normalize(N*mat3(viewMatrix));
 if(enhanced>.5)contact=visibility(wtPosition,wn,1.03);
 #endif
 vec3 keyTint=mix(vec3(1.018),sun, .35)+.017;
 vec3 bounce=mix(vec3(1.02),sky,.36);

 float d=dot(N,L);
 float edge=1.-max(0.,N.z);
 float ao=attr.x;
 float h=attr.z;
 float fres=smoothstep(.57,.94,edge);
 vec3 H=normalize(L+vec3(0.,0.,1.));
 float t=.19+.60*smoothstep(.06,.155,d)+.21*smoothstep(.28,.9,d);
 vec3 ink=vec3(.34,.35,.59),shadow=vec3(.44,.48,.70);
 float cavity=.63;
 float spec=0.;
 #ifdef Face
 float side=clamp((st.x-.5)*2.85,-1.,1.);
 float sweep=side*L.x+.66*L.z+.16*L.y;
 t=.23+.77*smoothstep(-.22,.13,mix(sweep,d,.16));
 shadow=vec3(.85,.55,.54);cavity=.22;contact=mix(.82,1.,contact);ink=vec3(.58,.32,.38);
 c*=mix(vec3(1.),vec3(.94,.75,.76),.27*smoothstep(.335,.397,st.y)*(1.-smoothstep(.39,.51,st.y)));
 #elif defined(Skin)
 shadow=vec3(.88,.5,.46);ink=vec3(.62,.34,.37);cavity=.52;
 #elif defined(Silk)
 shadow=vec3(.57,.56,.77);
 float x=local.x;float z=local.y;
 float phase=x*595.+st.y*24.;
 float strands=sin(phase)*.43+sin(phase*2.41)*.32+sin(phase*4.2)*.25;
 float band=z+.24*abs(x)+.006*strands-.014*L.x*x;
 float broad=bell((band-1.139)/.019);
 float spark=smoothstep(.64,.85,bell((band-1.137)/.010));
 spec=(.13*broad+.26*spark)*(.66+.34*strands)*smoothstep(.15,.76,N.z);
 spec+=.12*bell((band-.956)/.009)*(.64+.32*strands);
 c*=mix(vec3(.59,.83,1.),vec3(1.),smoothstep(.48,.90,h))*(.996+.017*strands);
 c=mix(c,vec3(1.,.68,.74),.126*bell((z-1.052)/.043)*smoothstep(.038,.09,local.z));
 #elif defined(Cloth)
 float metal=smoothstep(.48,.64,attr.y);
 float gloss=max(0.,dot(N,H));
 spec=.025*pow(gloss,12.)+metal*(.23*smoothstep(.82,.86,gloss)+.35*pow(gloss,54.)+.08*fres);
 shadow=mix(shadow,vec3(.32,.36,.6),metal);
 #elif defined(Pin)
 t=.7+.3*t;spec=.27*pow(max(0.,dot(N,H)),22.);
 #endif
 vec3 lit=mix(sqrt(shadow)*bounce,keyTint*power,t);
 lit*=mix(mix(vec3(.98,.97,1.),sky,.155),vec3(1.),contact);
 lit*=mix(vec3(1.),vec3(.88,.898,.98),night);

 c*=lit*mix(vec3(1.),vec3(.53,.43,.65),cavity*(1.-ao));
 c+=spec*.58*sun*ao;
 c*=mix(vec3(1.),sqrt(ink),.75*smoothstep(.57,.97,edge));
 float rimlight=smoothstep(.53,.88,edge)*smoothstep(-.28,.54,-N.x*L.x+N.y*.7);
 c+=vec3(.32,.57,.76)*rimlight*rim*ao;
  float bossEdge = smoothstep(.38,.92,edge);
  c += mix(vec3(0.), vec3(.92,.11,.42), darkMix) * bossEdge * (.12 + .16*glitch) * ao;
  c += vec3(1.0,.53,.18) * reveal * bossEdge * .32 * ao;
 #ifdef WORLD_TIDE
 float air=smoothstep(9.,44.,length(wtPosition-cameraPosition));
 c=mix(c,sky,air*.53);
 #endif
 #endif
 #if defined(Face) || defined(Eye) || defined(Ink)
 float aoMask=0.;
 #elif defined(Skin)
 float aoMask=.08;
 #else
 float aoMask=.35;
 #endif
 gl_FragColor=vec4(c,mix(1.,aoMask,uAoEnabled));
}`

const OPEN_SHELL_PARTS = new Set(['Silk', 'Cloth', 'Ink'])

function extractAlbedoMap(material: THREE.Material): THREE.Texture | null {
  if ('map' in material) {
    const candidate = (material as THREE.MeshStandardMaterial).map
    return candidate ?? null
  }
  return null
}

/**
 * Loads the EP6 full-size Sylvia GLB (Meshopt-compressed) with the display-sRGB
 * WhiteTide NPR shader. Do not apply extra tone mapping or duplicate sRGB output
 * encoding when integrating into a standalone renderer.
 */
export async function loadSylviaFull(
  url: string = getSylviaFullModelUrl('high'),
  tide: SylviaTideLighting | null = null,
): Promise<SylviaFullAvatar> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.loadAsync(String(url))
  const root = gltf.scene
  const parts: THREE.SkinnedMesh[] = []

  const uniforms: SylviaFullUniforms = {
    night: { value: 0 },
    lightDir: { value: new THREE.Vector3(-0.51, 0.65, 0.56) },
    sun: { value: new THREE.Vector3(1.04, 1.01, 1) },
    sky: { value: new THREE.Vector3(1, 0.97, 1.03) },
    power: { value: 1 },
    rim: { value: 0.26 },
    look: { value: new THREE.Vector2() },
    uAoEnabled: { value: 0 },
    bossDark: { value: 0 },
    bossReveal: { value: 0 },
    bossGlitch: { value: 0 },
    bossTime: { value: 0 },
  }

  if (tide) {
    const u = tide.paint.uniforms
    if (u.keyLight) uniforms.lightDir = u.keyLight as THREE.IUniform<THREE.Vector3>
    if (u.keyColor) uniforms.sun = u.keyColor as THREE.IUniform<THREE.Vector3>
    if (u.fillColor) uniforms.sky = u.fillColor as THREE.IUniform<THREE.Vector3>
    if (u.moon) uniforms.night = u.moon as THREE.IUniform<number>
    for (const key of [
      'depthAtlas',
      'sunMatrix',
      'keyColor',
      'keyLight',
      'fillColor',
      'enhanced',
    ] as const) {
      const entry = u[key]
      if (entry) uniforms[key] = entry
    }
  }

  root.traverse((obj) => {
    if (!(obj instanceof THREE.SkinnedMesh)) return
    parts.push(obj)
    const sourceMaterial = Array.isArray(obj.material) ? obj.material[0] : obj.material
    if (!sourceMaterial) return

    const albedoMap = extractAlbedoMap(sourceMaterial)
    const defines: Record<string, number> = {}
    if (sourceMaterial.name) {
      defines[sourceMaterial.name] = 1
    }
    if (!albedoMap) {
      defines.PAINT = 1
    } else {
      albedoMap.colorSpace = THREE.NoColorSpace
      albedoMap.anisotropy = 2
      if (sourceMaterial.name === 'Eye') {
        albedoMap.wrapS = THREE.ClampToEdgeWrapping
        albedoMap.wrapT = THREE.ClampToEdgeWrapping
      }
    }
    if (tide) {
      defines.WORLD_TIDE = 1
      defines.SHADOW_TAPS = 4
    }

    obj.material = new THREE.ShaderMaterial({
      name: sourceMaterial.name,
      vertexShader: VERTEX_SHADER,
      fragmentShader: (tide ? tide.common : '') + FRAGMENT_SHADER,
      defines,
      uniforms: { ...uniforms, albedo: { value: albedoMap } },
      side: OPEN_SHELL_PARTS.has(sourceMaterial.name) ? THREE.DoubleSide : THREE.FrontSide,
      toneMapped: false,
    })

    sourceMaterial.dispose()
    obj.frustumCulled = false
  })

  // Pre-cache morph-target index bindings once to avoid per-frame Object.entries() & object allocations!
  const morphNames = SYLVIA_FULL_SPECS.morphNames
  const morphBindings: { influences: number[]; pairs: { morphIdx: number; nameIdx: number }[] }[] = []
  for (const part of parts) {
    const dict = part.morphTargetDictionary
    const influences = part.morphTargetInfluences
    if (!dict || !influences) continue
    const pairs: { morphIdx: number; nameIdx: number }[] = []
    for (let ni = 0; ni < morphNames.length; ni++) {
      const idx = dict[morphNames[ni]!]
      if (idx !== undefined) pairs.push({ morphIdx: idx, nameIdx: ni })
    }
    if (pairs.length > 0) morphBindings.push({ influences, pairs })
  }
  const scratchWeights = new Float32Array(morphNames.length)

  const mixer = new THREE.AnimationMixer(root)
  const clips: readonly THREE.AnimationClip[] = gltf.animations
  const clip = clips.find((c) => c.name === SYLVIA_FULL_SPECS.waveClipName) ?? clips[0]
  const action = clip ? mixer.clipAction(clip) : null
  if (action) {
    action.play()
    action.paused = true
  }

  function pose(amount = 0, skipMatrixUpdate = false): void {
    if (!action) return
    action.time = SYLVIA_FULL_SPECS.wavePoseDurationSeconds * amount
    mixer.update(0)
    if (!skipMatrixUpdate) root.updateMatrixWorld(true)
  }

  function face(values: SylviaFaceValues = {}): void {
    // 0..9 = MOUTH_AND_MOOD_KEYS, 10 = blinkL, 11 = blinkR, 12 = up
    let sum = 0
    for (let i = 0; i < morphNames.length; i++) {
      const raw = values[morphNames[i]!]
      const v = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0
      scratchWeights[i] = v
      if (i < 10) sum += v
    }
    const autoBlink = Math.max(
      scratchWeights[1]!, // happy
      scratchWeights[3]! * 0.19, // serious
      scratchWeights[2]! * 0.1, // sad
    )
    scratchWeights[10] = Math.max(autoBlink, scratchWeights[10]!)
    scratchWeights[11] = Math.max(autoBlink, scratchWeights[11]!)
    if (sum > 1) {
      const inv = 1 / sum
      for (let i = 0; i < 10; i++) scratchWeights[i]! *= inv
    }
    for (let b = 0; b < morphBindings.length; b++) {
      const { influences, pairs } = morphBindings[b]!
      for (let k = 0; k < pairs.length; k++) {
        const pair = pairs[k]!
        influences[pair.morphIdx] = scratchWeights[pair.nameIdx]!
      }
    }
    uniforms.look.value.set(values.lookX ?? 0, values.lookZ ?? 0)
  }

  function setQuality(q: 0 | 1 | 2): void {
    const aniso = q === 0 ? 1 : q === 1 ? 2 : 4
    const taps = q === 0 ? 1 : q === 1 ? 4 : 9
    for (const part of parts) {
      const mat = part.material
      if (!(mat instanceof THREE.ShaderMaterial)) continue
      const tex = mat.uniforms.albedo?.value as THREE.Texture | null | undefined
      if (tex && tex.anisotropy !== aniso) {
        tex.anisotropy = aniso
        tex.needsUpdate = true
      }
      if (tide && mat.defines.SHADOW_TAPS !== taps) {
        mat.defines.SHADOW_TAPS = taps
        mat.needsUpdate = true
      }
    }
  }

  function dispose(): void {
    mixer.stopAllAction()
    mixer.uncacheRoot(root)
    const disposedSkeletons = new Set<THREE.Skeleton>()
    for (const part of parts) {
      part.geometry.dispose()
      const mat = part.material
      if (mat instanceof THREE.ShaderMaterial) {
        const tex = mat.uniforms.albedo?.value as THREE.Texture | null | undefined
        tex?.dispose()
        mat.dispose()
      }
      if (!disposedSkeletons.has(part.skeleton)) {
        disposedSkeletons.add(part.skeleton)
        part.skeleton.dispose()
      }
    }
  }

  return { root, parts, uniforms, face, pose, setQuality, dispose, mixer, clip, clips }
}
