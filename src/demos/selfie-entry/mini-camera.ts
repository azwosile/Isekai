import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PRESERVE_AO_ADDITIVE_BLEND, PRESERVE_AO_NORMAL_BLEND } from '../../world3d/gpu-ao.ts'

const PI = Math.PI

function hexToRgb(hex: number): T.Vector3 {
  return new T.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255)
}

/**
 * Display-sRGB cel-shaded material matching WhiteTide's NoToneMapping pipeline,
 * with global opacity support so the miniature camera can dissolve cleanly after ejection.
 */
function makePropLitMat(
  hex: number,
  sharedAlpha: { value: number },
  keyDir: T.Vector3,
  metallic = 0,
): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: {
      uColor: { value: hexToRgb(hex) },
      uAlpha: sharedAlpha,
      uKeyDir: { value: keyDir },
      uMetal: { value: metallic },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uKeyDir;
      uniform float uAlpha, uMetal;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        if (uAlpha < 0.01) discard;
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(mix(vec3(-0.3, 0.72, 0.62), uKeyDir, 0.55));
        float ndl = dot(N, L);
        float lit = smoothstep(-0.25, 0.55, ndl);
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), mix(20.0, 48.0, uMetal)) * mix(0.14, 0.42, uMetal);
        float rim = pow(1.0 - max(0.0, dot(N, V)), 3.0) * 0.12;
        vec3 col = uColor * mix(vec3(0.68, 0.73, 0.84), vec3(1.04, 1.01, 0.96), lit) + vec3(spec) + vec3(0.55, 0.82, 0.98) * rim;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), uAlpha);
      }
    `,
  })
}

function makeUnlitCanvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.NoColorSpace
  tex.minFilter = T.LinearFilter
  tex.magFilter = T.LinearFilter
  return tex
}

/**
 * Handcrafted miniature Polaroid instant camera sized accurately for 18.1 cm Q-Sylvia (~3.8 cm wide).
 * Local axes convention:
 *   +Z = front lens barrel (so `group.lookAt(faceWorldPos)` points the lens directly at Q-Sylvia's face!)
 *   -Z = rear live viewfinder LCD facing outward
 *   +Y = top film ejection slot & brass shutter button
 */
export class MiniatureSelfieCamera {
  readonly group = new T.Group()
  private readonly sharedAlpha = { value: 1 }
  private readonly shutterBtn: T.Mesh
  private readonly lensGlowMat: T.ShaderMaterial
  private readonly focusRingMat: T.ShaderMaterial
  private readonly flashBloomMat: T.ShaderMaterial
  private readonly flashBloomMesh: T.Mesh
  private readonly intakeHaloMat: T.ShaderMaterial
  private readonly intakeHaloMesh: T.Mesh
  private readonly screenMat: T.ShaderMaterial
  private readonly lockedPos = new T.Vector3()
  private readonly lockedQuat = new T.Quaternion()
  private isLocked = false

  // Local anchors (world-meter scale)
  readonly lensLocal = new T.Vector3(0, -0.001, 0.0155)
  readonly slotLocal = new T.Vector3(0, 0.0145, 0.002)

  constructor(keyDir: T.Vector3) {
    this.group.name = 'Sylvia_Q_MiniaturePolaroid'
    const a = this.sharedAlpha

    // Ivory upper chassis + warm slate-teal lower grip wrap
    const upperBody = new T.Mesh(
      new RoundedBoxGeometry(0.038, 0.0155, 0.018, 3, 0.0032),
      makePropLitMat(0xf5efe0, a, keyDir, 0.1),
    )
    upperBody.position.set(0, 0.0052, 0)
    this.group.add(upperBody)

    const lowerBody = new T.Mesh(
      new RoundedBoxGeometry(0.0375, 0.0135, 0.0176, 3, 0.0028),
      makePropLitMat(0x274051, a, keyDir, 0.18),
    )
    lowerBody.position.set(0, -0.0062, 0)
    this.group.add(lowerBody)

    // Subtle Four-Seasons pastel instant-film stripe across front center
    const stripeCols = [0xf7a4c0, 0x6dd9f2, 0xf5be62, 0xb8e5ff]
    for (let i = 0; i < 4; i++) {
      const strip = new T.Mesh(
        new T.BoxGeometry(0.0024, 0.011, 0.0012),
        makePropLitMat(stripeCols[i]!, a, keyDir, 0.05),
      )
      strip.position.set(0.009 + i * 0.0024, -0.0055, 0.009)
      this.group.add(strip)
    }

    // Top brushed-brass accent plate & recessed film ejection slot
    const topTrim = new T.Mesh(
      new RoundedBoxGeometry(0.032, 0.0024, 0.012, 2, 0.0008),
      makePropLitMat(0xd5a960, a, keyDir, 0.65),
    )
    topTrim.position.set(0, 0.0134, 0)
    this.group.add(topTrim)

    const slotRecess = new T.Mesh(
      new T.BoxGeometry(0.023, 0.0022, 0.0026),
      makePropLitMat(0x101c26, a, keyDir, 0.2),
    )
    slotRecess.position.set(0, 0.0144, 0.0015)
    this.group.add(slotRecess)

    // Tactile brass shutter button (physically depresses at shutter moment)
    this.shutterBtn = new T.Mesh(
      new T.CylinderGeometry(0.0034, 0.0038, 0.0032, 18),
      makePropLitMat(0xffd778, a, keyDir, 0.72),
    )
    this.shutterBtn.position.set(-0.0125, 0.0155, 0.0015)
    this.group.add(this.shutterBtn)

    // Front stepped lens barrel (+Z)
    const barrelOuter = new T.Mesh(
      new T.CylinderGeometry(0.0084, 0.0094, 0.0068, 28).rotateX(PI / 2),
      makePropLitMat(0x182a38, a, keyDir, 0.45),
    )
    barrelOuter.position.set(-0.0015, -0.001, 0.0112)
    this.group.add(barrelOuter)

    const brassBezel = new T.Mesh(
      new T.TorusGeometry(0.0082, 0.0009, 10, 28),
      makePropLitMat(0xe1b96c, a, keyDir, 0.75),
    )
    brassBezel.position.set(-0.0015, -0.001, 0.0144)
    this.group.add(brassBezel)

    // Multi-coated glowing cyan-blue glass optic
    this.lensGlowMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: {
        uAlpha: a,
        uCharge: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uAlpha, uCharge;
        varying vec2 vUv;
        void main() {
          if (uAlpha < 0.01) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          vec3 deep = vec3(0.09, 0.24, 0.36);
          vec3 cyan = vec3(0.42, 0.90, 0.99);
          vec3 core = mix(deep, cyan, smoothstep(0.95, 0.15, r) * 0.65);
          float spec = smoothstep(0.28, 0.04, length(p - vec2(-0.32, 0.34))) * 0.75;
          vec3 col = mix(core + vec3(spec), vec3(0.96, 0.99, 1.0), uCharge * 0.85);
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), uAlpha);
        }
      `,
    })
    const lensGlass = new T.Mesh(new T.CircleGeometry(0.0072, 24), this.lensGlowMat)
    lensGlass.position.set(-0.0015, -0.001, 0.0148)
    this.group.add(lensGlass)

    // Front xenon flash window (upper-right of front face)
    const flashWin = new T.Mesh(
      new RoundedBoxGeometry(0.0078, 0.0044, 0.0022, 1, 0.0008),
      makePropLitMat(0xfff4d4, a, keyDir, 0.25),
    )
    flashWin.position.set(0.0115, 0.0074, 0.009)
    this.group.add(flashWin)

    // Small front viewfinder optic (upper-left of front face)
    const frontFinder = new T.Mesh(
      new RoundedBoxGeometry(0.0052, 0.0044, 0.0022, 1, 0.0008),
      makePropLitMat(0x162938, a, keyDir, 0.5),
    )
    frontFinder.position.set(-0.012, 0.0074, 0.009)
    this.group.add(frontFinder)

    // Rear live viewfinder LCD (-Z) facing outward so viewer sees camera is live
    const screenTex = makeUnlitCanvasTex(160, 108, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, '#133144')
      grad.addColorStop(1, '#1d4c60')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
      g.strokeStyle = '#7bf0f8'
      g.lineWidth = 3
      g.strokeRect(10, 10, w - 20, h - 20)
      g.strokeStyle = '#ffe294'
      g.lineWidth = 2.5
      // Center face-tracking brackets
      const bx = 52
      const by = 24
      const bw = 56
      const bh = 52
      const seg = 12
      for (const [cx, cy, dx, dy] of [
        [bx, by, 1, 1],
        [bx + bw, by, -1, 1],
        [bx, by + bh, 1, -1],
        [bx + bw, by + bh, -1, -1],
      ] as const) {
        g.beginPath()
        g.moveTo(cx + dx * seg, cy)
        g.lineTo(cx, cy)
        g.lineTo(cx, cy + dy * seg)
        g.stroke()
      }
      g.fillStyle = '#c8fff9'
      g.font = 'bold 14px system-ui,sans-serif'
      g.fillText('SELFIE · 01', 16, h - 16)
    })
    this.screenMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: {
        map: { value: screenTex },
        uAlpha: a,
        uBoost: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        uniform float uAlpha, uBoost;
        varying vec2 vUv;
        void main() {
          if (uAlpha < 0.01) discard;
          vec3 col = texture2D(map, vUv).rgb * (1.0 + uBoost * 0.45);
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), uAlpha * 0.96);
        }
      `,
    })
    const screen = new T.Mesh(new T.PlaneGeometry(0.024, 0.0155), this.screenMat)
    screen.position.set(0, -0.0005, -0.0094)
    screen.rotation.y = PI
    this.group.add(screen)

    // Pulsing autofocus reticle ring in front of the lens
    this.focusRingMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float ring = smoothstep(0.62, 0.74, r) * (1.0 - smoothstep(0.82, 0.94, r));
          float ang = atan(p.y, p.x);
          float ticks = smoothstep(0.35, 0.65, abs(sin(ang * 2.0)));
          vec3 col = mix(vec3(0.48, 0.95, 1.0), vec3(1.0, 0.88, 0.56), ticks);
          gl_FragColor = vec4(col, ring * (0.45 + 0.55 * ticks) * uOpacity);
        }
      `,
    })
    const focusRing = new T.Mesh(new T.PlaneGeometry(0.028, 0.028), this.focusRingMat)
    focusRing.position.set(-0.0015, -0.001, 0.0165)
    this.group.add(focusRing)

    // Volumetric shutter flash bloom billboard right at the lens/flash window
    const flashTex = makeUnlitCanvasTex(128, 128, (g) => {
      const rad = g.createRadialGradient(64, 64, 1, 64, 64, 64)
      rad.addColorStop(0, 'rgba(255, 255, 248, 1.0)')
      rad.addColorStop(0.24, 'rgba(220, 252, 255, 0.88)')
      rad.addColorStop(0.55, 'rgba(255, 232, 168, 0.34)')
      rad.addColorStop(1, 'rgba(130, 236, 255, 0.0)')
      g.fillStyle = rad
      g.fillRect(0, 0, 128, 128)
    })
    this.flashBloomMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: { map: { value: flashTex }, uOpacity: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float uOpacity; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * uOpacity); }',
    })
    this.flashBloomMesh = new T.Mesh(new T.PlaneGeometry(0.135, 0.135), this.flashBloomMat)
    this.flashBloomMesh.position.set(0.002, 0.002, 0.022)
    this.flashBloomMesh.renderOrder = 22
    this.group.add(this.flashBloomMesh)

    // Swirling cyan-gold intake halo on lens during light absorption
    this.intakeHaloMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float swirl = 0.5 + 0.5 * sin(ang * 5.0 - uTime * 11.0 + r * 9.0);
          float ring = exp(-pow((r - 0.36) / 0.22, 2.0)) * (0.55 + 0.45 * swirl);
          float core = exp(-r * r * 14.0);
          vec3 col = mix(vec3(0.44, 0.92, 1.0), vec3(1.0, 0.90, 0.62), core + swirl * 0.25);
          gl_FragColor = vec4(col, (ring * 0.8 + core * 0.95) * uOpacity);
        }
      `,
    })
    this.intakeHaloMesh = new T.Mesh(new T.PlaneGeometry(0.082, 0.082), this.intakeHaloMat)
    this.intakeHaloMesh.position.set(-0.0015, -0.001, 0.0175)
    this.intakeHaloMesh.renderOrder = 20
    this.group.add(this.intakeHaloMesh)
  }

  reset(): void {
    this.isLocked = false
    this.sharedAlpha.value = 1
    this.group.visible = true
  }

  /**
   * Positions and aims the miniature camera:
   * - Before shutter: snugly anchored in Q-Sylvia's raised Hand_R with its front lens (+Z) aimed directly at her face.
   * - After shutter: smoothly decouples and hovers steadily while absorbing her light & ejecting the Polaroid.
   */
  update(params: {
    t: number
    handWorld: T.Vector3
    faceWorld: T.Vector3
    camWorldPos: T.Vector3
    poseWeight: number
    focusPulse: number
    shutterPress: number
    flashAlpha: number
    absorbProgress: number
    miniCamAlpha: number
  }): void {
    const {
      t,
      handWorld,
      faceWorld,
      camWorldPos,
      poseWeight,
      focusPulse,
      shutterPress,
      flashAlpha,
      absorbProgress,
      miniCamAlpha,
    } = params

    this.sharedAlpha.value = miniCamAlpha
    this.group.visible = miniCamAlpha > 0.01

    if (absorbProgress <= 0.005) {
      this.isLocked = false
      // Slight palm offset forward-outward from Hand_R so camera sits cleanly clear of hair/bangs
      const toFace = new T.Vector3().subVectors(faceWorld, handWorld).normalize()
      const rightHint = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), toFace).normalize()
      const gripPos = handWorld
        .clone()
        .addScaledVector(toFace, -0.015)
        .addScaledVector(rightHint, 0.011)
      gripPos.y += 0.012 * poseWeight
      this.group.position.copy(gripPos)

      // Smoothly transition from relaxed waist carry angle -> dead-on lens aimed at her face
      const aimTarget = faceWorld.clone()
      aimTarget.y -= 0.005
      const m = new T.Matrix4().lookAt(aimTarget, gripPos, new T.Vector3(0, 1, 0))
      const aimedQ = new T.Quaternion().setFromRotationMatrix(m)
      // Note: Matrix4.lookAt(eye, target) puts -Z toward target; for +Z toward aimTarget we swap eye/target above!
      this.group.quaternion.copy(aimedQ)
      // Slight gentle wrist roll for natural handheld charm
      this.group.rotateZ(0.08 * poseWeight)
      this.lockedPos.copy(this.group.position)
      this.lockedQuat.copy(this.group.quaternion)
    } else {
      if (!this.isLocked) {
        this.isLocked = true
        this.lockedPos.copy(this.group.position)
        this.lockedQuat.copy(this.group.quaternion)
      }
      // Subtle shutter recoil + calm levitation while light streams into the lens and card ejects
      const recoil = flashAlpha * 0.004
      const hoverY = Math.sin(t * 4.5) * 0.002 + Math.min(1, absorbProgress) * 0.012
      const backDir = new T.Vector3(0, 0, -1).applyQuaternion(this.lockedQuat)
      this.group.position.copy(this.lockedPos).addScaledVector(backDir, recoil)
      this.group.position.y += hoverY
      this.group.quaternion.copy(this.lockedQuat)
    }

    this.shutterBtn.position.y = 0.0155 - shutterPress * 0.0018
    const intakeStrength =
      absorbProgress > 0 && absorbProgress < 1
        ? Math.sin(absorbProgress * PI) * 0.95
        : 0
    this.lensGlowMat.uniforms.uCharge!.value = Math.max(focusPulse * 0.45, flashAlpha, intakeStrength)
    this.screenMat.uniforms.uBoost!.value = Math.max(focusPulse * 0.6, intakeStrength)
    this.focusRingMat.uniforms.uOpacity!.value = focusPulse * 0.92 * miniCamAlpha
    this.flashBloomMat.uniforms.uOpacity!.value = flashAlpha * 0.98
    this.flashBloomMesh.scale.setScalar(0.65 + (1 - flashAlpha) * 0.95)
    this.flashBloomMesh.lookAt(camWorldPos)

    this.intakeHaloMat.uniforms.uTime!.value = t
    this.intakeHaloMat.uniforms.uOpacity!.value = intakeStrength * miniCamAlpha
    this.intakeHaloMesh.scale.setScalar(0.75 + intakeStrength * 0.48)

    this.group.updateMatrixWorld(true)
  }

  getLensWorldPos(out: T.Vector3): T.Vector3 {
    this.group.updateMatrixWorld(true)
    return out.copy(this.lensLocal).applyMatrix4(this.group.matrixWorld)
  }

  getSlotWorldPos(out: T.Vector3): T.Vector3 {
    this.group.updateMatrixWorld(true)
    return out.copy(this.slotLocal).applyMatrix4(this.group.matrixWorld)
  }
}
