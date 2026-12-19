import * as T from 'three'
import { PRESERVE_AO_NORMAL_BLEND } from '../../world3d/gpu-ao.ts'
import { ground as roomGround } from '../../../experiments/modern-room/walk-space.ts'
import {
  GUIDE_WAYPOINTS,
  SELFIE_CAMERA_WORLD,
  SELFIE_TRIGGER_SPOT,
  computeRouteProgress,
} from './state-machine.ts'

const PI = Math.PI
const { cos, sin } = Math

interface BreadcrumbMarker {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  readonly routeT: number
}

export interface GuideVfxHandle {
  readonly root: T.Group
  readonly motesGroup: T.Group
  readonly guideGroup: T.Group
  readonly update: (
    clock: number,
    showMotes: boolean,
    showGuide: boolean,
    playerX: number,
    playerZ: number,
    canInteract: boolean,
  ) => void
  readonly dispose: () => void
}

function makeGlowDiscMaterial(hexA: number, hexB: number, baseOpacity: number): T.ShaderMaterial {
  const cA = new T.Color(hexA)
  const cB = new T.Color(hexB)
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: {
      uColorA: { value: cA },
      uColorB: { value: cB },
      uOpacity: { value: baseOpacity },
      uPulse: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uOpacity;
      uniform float uPulse;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ring = exp(-pow((r - 0.72) / 0.11, 2.0));
        float inner = exp(-pow((r - 0.42) / 0.18, 2.0)) * 0.42;
        float core = exp(-r * r * 6.5) * 0.35;
        float a = (ring + inner + core) * uOpacity;
        if (a < 0.004) discard;
        vec3 col = mix(uColorA, uColorB, clamp(ring + uPulse * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.92));
      }
    `,
  })
}

function makeChevronMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: {
      uOpacity: { value: 0.7 },
      uGlow: { value: 0.5 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uOpacity;
      uniform float uGlow;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        // Soft luminous chevron arrow pointing toward +Y in UV space
        float arm = abs(p.y + abs(p.x) * 0.85 - 0.18);
        float chev = exp(-pow(arm / 0.16, 2.0)) * smoothstep(0.95, 0.45, abs(p.x));
        float dotCore = exp(-dot(p, p) * 5.2) * 0.45;
        float a = (chev * 0.85 + dotCore) * uOpacity;
        if (a < 0.005) discard;
        vec3 cyan = vec3(0.49, 0.88, 0.96);
        vec3 gold = vec3(1.0, 0.87, 0.52);
        vec3 col = mix(cyan, gold, uGlow);
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.88));
      }
    `,
  })
}

/**
 * Builds subtle atmospheric moonlight dust motes (visible from Title Screen through Roam)
 * and clean in-world breadcrumb + target beacon guidance to the living room Polaroid spot.
 */
export function createGuideVfx(scene: T.Scene): GuideVfxHandle {
  const root = new T.Group()
  root.name = 'OpeningGuideVfx'
  const motesGroup = new T.Group()
  motesGroup.name = 'AmbientMotes'
  const guideGroup = new T.Group()
  guideGroup.name = 'SelfieRouteGuide'
  root.add(motesGroup, guideGroup)
  scene.add(root)

  const disposables: (T.BufferGeometry | T.Material)[] = []

  // --- 1. Ambient floating moonlight motes across bedroom & living room ---
  const moteCount = 68
  const moteBase = new Float32Array(moteCount * 3)
  const motePos = new Float32Array(moteCount * 3)
  const moteSeeds = new Float32Array(moteCount)
  let rng = 192731
  const nextRand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    return rng / 4294967296
  }
  for (let i = 0; i < moteCount; i++) {
    // 40 motes concentrated in cozy bedroom, 28 in living room near photo table
    const inBedroom = i < 40
    const x = inBedroom ? -2.9 + nextRand() * 5.7 : -3.8 + nextRand() * 7.6
    const y = 0.55 + nextRand() * 1.95
    const z = inBedroom ? -2.1 + nextRand() * 5.6 : 4.4 + nextRand() * 5.8
    moteBase[i * 3] = x
    moteBase[i * 3 + 1] = y
    moteBase[i * 3 + 2] = z
    motePos[i * 3] = x
    motePos[i * 3 + 1] = y
    motePos[i * 3 + 2] = z
    moteSeeds[i] = nextRand() * PI * 2
  }
  const moteGeo = new T.BufferGeometry()
  const motePosAttr = new T.BufferAttribute(motePos, 3)
  moteGeo.setAttribute('position', motePosAttr)
  const moteMat = new T.PointsMaterial({
    color: 0xdbeeff,
    size: 0.036,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    sizeAttenuation: true,
  })
  const motePoints = new T.Points(moteGeo, moteMat)
  motesGroup.add(motePoints)
  disposables.push(moteGeo, moteMat)

  // --- 2. Walkable breadcrumb chevron dots along GUIDE_WAYPOINTS ---
  const breadcrumbs: BreadcrumbMarker[] = []
  const chevronGeo = new T.PlaneGeometry(0.42, 0.42)
  disposables.push(chevronGeo)

  // Sample evenly spaced markers (~0.82 m apart) along GUIDE_WAYPOINTS
  const segmentLengths: number[] = []
  let totalRouteLen = 0
  for (let i = 0; i < GUIDE_WAYPOINTS.length - 1; i++) {
    const a = GUIDE_WAYPOINTS[i]!
    const b = GUIDE_WAYPOINTS[i + 1]!
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    segmentLengths.push(len)
    totalRouteLen += len
  }

  const spacing = 0.85
  let accumLen = 0
  for (let i = 0; i < segmentLengths.length; i++) {
    const a = GUIDE_WAYPOINTS[i]!
    const b = GUIDE_WAYPOINTS[i + 1]!
    const len = segmentLengths[i]!
    const heading = Math.atan2(b.x - a.x, b.z - a.z)
    const count = Math.max(1, Math.floor(len / spacing))
    for (let j = 0; j < count; j++) {
      const frac = (j + 0.5) / count
      const along = accumLen + frac * len
      const routeT = totalRouteLen > 1e-5 ? along / totalRouteLen : 0
      // Leave clean breathing room right inside the target ring
      if (routeT > 0.94) continue
      const x = a.x + (b.x - a.x) * frac
      const z = a.z + (b.z - a.z) * frac
      const y = roomGround(x, z) + 0.022
      const mat = makeChevronMaterial()
      disposables.push(mat)
      const m = new T.Mesh(chevronGeo, mat)
      m.position.set(x, y, z)
      m.rotation.order = 'YXZ'
      m.rotation.x = -PI / 2
      m.rotation.z = heading + PI
      guideGroup.add(m)
      breadcrumbs.push({ mesh: m, routeT })
    }
    accumLen += len
  }

  // --- 3. Glowing golden-cyan target ring & subtle vertical light column at SELFIE_TRIGGER_SPOT ---
  const ringY = roomGround(SELFIE_TRIGGER_SPOT.x, SELFIE_TRIGGER_SPOT.z) + 0.016
  const ringGeo = new T.PlaneGeometry(1.18, 1.18)
  const ringMat = makeGlowDiscMaterial(0x7be4f5, 0xffd778, 0.82)
  const targetRing = new T.Mesh(ringGeo, ringMat)
  targetRing.rotation.x = -PI / 2
  targetRing.position.set(SELFIE_TRIGGER_SPOT.x, ringY, SELFIE_TRIGGER_SPOT.z)
  guideGroup.add(targetRing)
  disposables.push(ringGeo, ringMat)

  const beamGeo = new T.CylinderGeometry(0.18, 0.42, 1.85, 28, 1, true)
  const beamMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: {
      uClock: { value: 0 },
      uActive: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uClock;
      uniform float uActive;
      void main() {
        float fade = pow(1.0 - vUv.y, 1.85) * smoothstep(0.0, 0.14, vUv.y);
        float shimmer = 0.72 + 0.28 * sin(vUv.x * 18.84 + uClock * 2.2 - vUv.y * 5.0);
        vec3 col = mix(vec3(0.48, 0.86, 0.96), vec3(1.0, 0.85, 0.48), vUv.y * 0.65 + uActive * 0.35);
        float a = fade * shimmer * (0.18 + 0.12 * uActive);
        if (a < 0.004) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
  })
  const beam = new T.Mesh(beamGeo, beamMat)
  beam.position.set(SELFIE_TRIGGER_SPOT.x, ringY + 0.92, SELFIE_TRIGGER_SPOT.z)
  guideGroup.add(beam)
  disposables.push(beamGeo, beamMat)

  // Floating subtle golden prism marker above the Polaroid camera on the west workMat
  const gemGeo = new T.OctahedronGeometry(0.082, 0)
  const gemMat = new T.MeshBasicMaterial({
    color: 0xffe48e,
    transparent: true,
    opacity: 0.94,
  })
  const cameraGem = new T.Mesh(gemGeo, gemMat)
  cameraGem.position.set(SELFIE_CAMERA_WORLD.x, SELFIE_CAMERA_WORLD.y + 0.34, SELFIE_CAMERA_WORLD.z)
  guideGroup.add(cameraGem)
  disposables.push(gemGeo, gemMat)

  // Soft halo ring right around the Polaroid on the workMat (above matTop = 0.837)
  const camHaloGeo = new T.PlaneGeometry(0.62, 0.62)
  const camHaloMat = makeGlowDiscMaterial(0xffd778, 0x86e8f6, 0.78)
  const camHalo = new T.Mesh(camHaloGeo, camHaloMat)
  camHalo.rotation.x = -PI / 2
  camHalo.position.set(SELFIE_CAMERA_WORLD.x, 0.854, SELFIE_CAMERA_WORLD.z)
  guideGroup.add(camHalo)
  disposables.push(camHaloGeo, camHaloMat)

  function update(
    clock: number,
    showMotes: boolean,
    showGuide: boolean,
    playerX: number,
    playerZ: number,
    canInteract: boolean,
  ): void {
    motesGroup.visible = showMotes
    guideGroup.visible = showGuide

    if (showMotes) {
      for (let i = 0; i < moteCount; i++) {
        const seed = moteSeeds[i]!
        motePos[i * 3] = moteBase[i * 3]! + 0.08 * sin(clock * 0.42 + seed)
        motePos[i * 3 + 1] = moteBase[i * 3 + 1]! + 0.06 * sin(clock * 0.68 + seed * 1.3)
        motePos[i * 3 + 2] = moteBase[i * 3 + 2]! + 0.08 * cos(clock * 0.37 + seed)
      }
      motePosAttr.needsUpdate = true
    }

    if (!showGuide) return

    const progress = computeRouteProgress(playerX, playerZ)
    for (let i = 0; i < breadcrumbs.length; i++) {
      const b = breadcrumbs[i]!
      // Fade behind player smoothly while highlighting the next few metres ahead
      const ahead = b.routeT - progress
      const visibility =
        ahead < -0.04
          ? 0
          : ahead < 0.03
            ? (ahead + 0.04) / 0.07
            : Math.max(0.28, 1 - ahead * 0.55)
      const wave = 0.5 + 0.5 * sin(clock * 3.4 - b.routeT * 18)
      b.mesh.visible = visibility > 0.02
      if (b.mesh.visible) {
        b.mesh.material.uniforms.uOpacity!.value = visibility * (0.38 + 0.42 * wave)
        b.mesh.material.uniforms.uGlow!.value = wave
      }
    }

    const pulse = 0.5 + 0.5 * sin(clock * 3.1)
    ringMat.uniforms.uPulse!.value = canInteract ? 0.85 : pulse
    ringMat.uniforms.uOpacity!.value = canInteract ? 0.94 : 0.66 + 0.18 * pulse
    targetRing.scale.setScalar(canInteract ? 1.06 + 0.04 * pulse : 0.96 + 0.06 * pulse)

    beamMat.uniforms.uClock!.value = clock
    beamMat.uniforms.uActive!.value = canInteract ? 1 : 0.35

    cameraGem.position.y = SELFIE_CAMERA_WORLD.y + 0.32 + 0.045 * sin(clock * 2.8)
    cameraGem.rotation.y = clock * 1.4
    camHaloMat.uniforms.uPulse!.value = pulse
  }

  function dispose(): void {
    root.removeFromParent()
    for (const d of disposables) d.dispose()
  }

  return {
    root,
    motesGroup,
    guideGroup,
    update,
    dispose,
  }
}
