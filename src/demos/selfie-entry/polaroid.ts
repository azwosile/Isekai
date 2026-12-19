import * as T from 'three'
import { PRESERVE_AO_NORMAL_BLEND } from '../../world3d/gpu-ao.ts'
import { SELFIE_STICK_TARGET } from './timeline.ts'

const PI = Math.PI
const lerp = T.MathUtils.lerp

function makeLabelTexture(captionRight: string, rightColor: string): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 112
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 512, 112)
  g.fillStyle = '#2d4558'
  g.font = '700 34px Georgia, "Songti SC", serif'
  g.textAlign = 'left'
  g.fillText('01', 34, 68)
  g.fillStyle = rightColor
  g.font = '600 28px "Microsoft YaHei", system-ui, sans-serif'
  g.textAlign = 'right'
  g.fillText(captionRight, 478, 66)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.NoColorSpace
  tex.minFilter = T.LinearFilter
  tex.magFilter = T.LinearFilter
  return tex
}

/**
 * Physical Polaroid selfie print that:
 *  1. Captures TWO genuine real-time 512x512 WebGLRenderTarget frames directly from the miniature camera lens
 *     at the shutter instant (`portraitRt` with Q-Sylvia posing; `emptyBgRt` with exact same room & light without her).
 *  2. Physically slides upward out of the miniature camera's top ejection slot.
 *  3. Flies in a tactile parabolic arc while chemically developing (`0.08 -> 1.0`) and lands flush beside
 *     the left border of the 2D Season Cloister level photo (`SELFIE_STICK_TARGET`).
 *  4. Smoothly sweeps pixel-for-pixel from `portraitRt` -> `emptyBgRt` as the light stream crosses the seam into 2D,
 *     leaving an authentic empty Polaroid permanently stuck beside the 2D level.
 */
export class SelfiePolaroidCard {
  readonly group = new T.Group()
  readonly portraitRt: T.WebGLRenderTarget
  readonly emptyBgRt: T.WebGLRenderTarget
  private readonly frontMat: T.ShaderMaterial
  private readonly lensCam = new T.PerspectiveCamera(48, 1, 0.01, 28)
  private readonly launchPos = new T.Vector3()
  private readonly launchQuat = new T.Quaternion()
  private hasLaunched = false
  private captured = false

  constructor() {
    this.group.name = 'Selfie_PolaroidCard'
    const rtOpts: T.RenderTargetOptions = {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: T.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    }
    this.portraitRt = new T.WebGLRenderTarget(512, 512, rtOpts)
    this.portraitRt.texture.colorSpace = T.NoColorSpace
    this.emptyBgRt = new T.WebGLRenderTarget(512, 512, rtOpts)
    this.emptyBgRt.texture.colorSpace = T.NoColorSpace

    const w = SELFIE_STICK_TARGET.w
    const h = SELFIE_STICK_TARGET.h

    // Physical matte ivory backing thickness (2.2 mm)
    const backing = new T.Mesh(
      new T.BoxGeometry(w, h, 0.0022),
      new T.ShaderMaterial({
        uniforms: {},
        vertexShader: 'varying vec3 vN; void main(){ vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec3 vN; void main(){ vec3 c = vN.z < -0.5 ? vec3(0.86, 0.82, 0.74) : vec3(0.96, 0.93, 0.86); gl_FragColor = vec4(c, 1.0); }',
      }),
    )
    this.group.add(backing)

    const labelLive = makeLabelTexture('自拍入画', '#1d6f85')
    const labelEmpty = makeLabelTexture('已入画中', '#7c6d5a')

    this.frontMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: {
        uPortrait: { value: this.portraitRt.texture },
        uEmptyBg: { value: this.emptyBgRt.texture },
        uLabelLive: { value: labelLive },
        uLabelEmpty: { value: labelEmpty },
        uDevelop: { value: 0.08 },
        uDrain: { value: 0 },
        uSeamGlow: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uPortrait, uEmptyBg, uLabelLive, uLabelEmpty;
        uniform float uDevelop, uDrain, uSeamGlow, uTime;
        varying vec2 vUv;

        void main() {
          // Polaroid matte ivory paper base + fine hairline border
          vec3 paper = vec3(0.985, 0.962, 0.915);
          float edgeX = min(vUv.x, 1.0 - vUv.x);
          float edgeY = min(vUv.y, 1.0 - vUv.y);
          float rim = min(edgeX, edgeY);
          paper = mix(vec3(0.82, 0.77, 0.68), paper, smoothstep(0.0, 0.015, rim));

          // Inner photographic window: left/right 7.5%, top 6.2%, bottom 20.5%
          float x0 = 0.075, x1 = 0.925, y0 = 0.205, y1 = 0.938;
          bool inside = vUv.x >= x0 && vUv.x <= x1 && vUv.y >= y0 && vUv.y <= y1;
          vec3 col = paper;

          if (inside) {
            vec2 puv = vec2((vUv.x - x0) / (x1 - x0), (vUv.y - y0) / (y1 - y0));
            vec3 shot = texture2D(uPortrait, puv).rgb;
            vec3 emptyBg = texture2D(uEmptyBg, puv).rgb;

            // Left-to-right luminous sweep wave draining Q-Sylvia's portrait across the seam into 2D!
            float sweepFront = uDrain * 1.28 - 0.14;
            float drained = smoothstep(sweepFront + 0.10, sweepFront - 0.10, puv.x);
            float wave = exp(-pow((puv.x - sweepFront) / 0.075, 2.0)) * step(0.005, uDrain) * step(uDrain, 0.995);

            vec3 photo = mix(shot, emptyBg, drained);

            // Delicate dashed golden exit trail appearing on the empty Polaroid pointing rightward toward 2D level
            if (drained > 0.25) {
              float curveY = 0.44 + 0.07 * sin(puv.x * 3.14159);
              float distCurve = abs(puv.y - curveY);
              float dash = step(0.45, fract(puv.x * 11.0));
              float trail = smoothstep(0.016, 0.004, distCurve) * dash * smoothstep(0.32, 0.55, puv.x) * drained;
              photo = mix(photo, vec3(1.0, 0.92, 0.68), trail * 0.65);
            }

            // Luminous cyan-gold wave highlight right on the drain scanline
            photo += mix(vec3(0.42, 0.94, 1.0), vec3(1.0, 0.92, 0.65), 0.45) * wave * 0.72;

            // Chemical emulsion development (dark instant-film teal -> crisp full color)
            vec3 emulsion = vec3(0.09, 0.18, 0.23);
            photo = mix(emulsion, photo, smoothstep(0.05, 1.0, uDevelop));

            // Subtle inset shadow along photo window bezel
            float innerRim = min(min(puv.x, 1.0 - puv.x), min(puv.y, 1.0 - puv.y));
            photo *= mix(0.76, 1.0, smoothstep(0.0, 0.025, innerRim));
            col = photo;
          } else if (vUv.y < y0) {
            // Bottom Polaroid caption strip: clean sequential fade (no overlapping ghost text!)
            vec2 luv = vec2(vUv.x, vUv.y / y0);
            vec4 liveCap = texture2D(uLabelLive, luv);
            vec4 emptyCap = texture2D(uLabelEmpty, luv);
            float liveW = 1.0 - smoothstep(0.34, 0.48, uDrain);
            float emptyW = smoothstep(0.54, 0.70, uDrain);
            col = mix(col, liveCap.rgb, liveCap.a * liveW);
            col = mix(col, emptyCap.rgb, emptyCap.a * emptyW);
          }

          // Subtle right-edge golden-cyan reflection while the touching dimensional seam glows
          float rightGlow = smoothstep(0.86, 1.0, vUv.x) * uSeamGlow * (0.78 + 0.22 * sin(uTime * 8.0 + vUv.y * 10.0));
          col += mix(vec3(0.45, 0.95, 1.0), vec3(1.0, 0.90, 0.58), 0.5) * rightGlow * 0.52;

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `,
    })
    const frontFace = new T.Mesh(new T.PlaneGeometry(w, h), this.frontMat)
    frontFace.position.z = 0.0014
    this.group.add(frontFace)

    this.group.visible = false
    this.group.renderOrder = 12
  }

  reset(): void {
    this.captured = false
    this.hasLaunched = false
    this.group.visible = false
    this.frontMat.uniforms.uDevelop!.value = 0.08
    this.frontMat.uniforms.uDrain!.value = 0
    this.frontMat.uniforms.uSeamGlow!.value = 0
  }

  get isCaptured(): boolean {
    return this.captured
  }

  /**
   * Captures the authentic real-time 3D selfie portrait AND its matching empty-room background
   * directly from the miniature camera's optical lens looking back at Q-Sylvia's face.
   */
  captureFromLens(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    lensWorldPos: T.Vector3,
    faceWorldPos: T.Vector3,
    sylviaQ: T.Group,
    miniCameraGroup: T.Group,
    contactShadow: T.Object3D | null,
    extraHide: readonly T.Object3D[],
  ): void {
    if (this.captured) return
    this.captured = true

    // Frame an unmistakable, charming front-3/4 eye-level portrait from the miniature camera's side
    // (blending her real lens direction with her front-facing axis so the Polaroid captures her eyes & outfit cleanly!)
    const fromFaceToLens = new T.Vector3().subVectors(lensWorldPos, faceWorldPos)
    fromFaceToLens.y = 0
    if (fromFaceToLens.lengthSq() < 1e-6) fromFaceToLens.set(0.3, 0, 0.95)
    fromFaceToLens.normalize()
    const actorForward = new T.Vector3(0, 0, 1).applyQuaternion(sylviaQ.quaternion).normalize()
    const shotDir = fromFaceToLens.multiplyScalar(0.32).addScaledVector(actorForward, 0.68).normalize()
    shotDir.y = 0.09 // gently eye-level / slightly high selfie angle (classic flattering anime selfie!)
    shotDir.normalize()

    const camPos = faceWorldPos.clone().addScaledVector(shotDir, 0.245)
    const lookAt = faceWorldPos.clone()
    lookAt.y -= 0.028 // center head + ribbon + upper dress inside the square Polaroid frame!

    this.lensCam.position.copy(camPos)
    this.lensCam.up.set(0, 1, 0)
    this.lensCam.lookAt(lookAt)
    this.lensCam.updateProjectionMatrix()
    this.lensCam.updateMatrixWorld(true)

    const prevRt = renderer.getRenderTarget()
    const prevMiniVis = miniCameraGroup.visible
    const prevSelfieVis = this.group.visible
    const prevSylviaVis = sylviaQ.visible
    const prevShadowVis = contactShadow?.visible ?? true
    const prevExtra = extraHide.map((o) => o.visible)

    miniCameraGroup.visible = false
    this.group.visible = false
    for (const o of extraHide) o.visible = false

    // Pass 1: Real-time 3D portrait WITH Q-Sylvia
    sylviaQ.visible = true
    if (contactShadow) contactShadow.visible = true
    renderer.setRenderTarget(this.portraitRt)
    renderer.clear()
    renderer.render(scene, this.lensCam)

    // Pass 2: Exact matching WhiteTide room background WITHOUT Q-Sylvia (for seamless empty-Polaroid drain!)
    sylviaQ.visible = false
    if (contactShadow) contactShadow.visible = false
    renderer.setRenderTarget(this.emptyBgRt)
    renderer.clear()
    renderer.render(scene, this.lensCam)

    renderer.setRenderTarget(prevRt)
    sylviaQ.visible = prevSylviaVis
    if (contactShadow) contactShadow.visible = prevShadowVis
    miniCameraGroup.visible = prevMiniVis
    this.group.visible = prevSelfieVis
    extraHide.forEach((o, i) => {
      o.visible = prevExtra[i]!
    })
  }

  /**
   * Animates the Polaroid card across three clean physical stages:
   *  1) Sliding UPWARD out of the miniature camera's top ejection slot (`ejectProgress: 0 -> 1`)
   *  2) Graceful parabolic flight across the oak table while scaling up to tabletop print size (`flightProgress: 0 -> 1`)
   *  3) Resting permanently flush beside the left border of the 2D level photo (`SELFIE_STICK_TARGET`)
   */
  update(params: {
    t: number
    ejectProgress: number
    flightProgress: number
    developProgress: number
    drainProgress: number
    seamGlow: number
    miniCameraGroup: T.Group
    slotWorldPos: T.Vector3
  }): void {
    const {
      t,
      ejectProgress,
      flightProgress,
      developProgress,
      drainProgress,
      seamGlow,
      miniCameraGroup,
      slotWorldPos,
    } = params

    this.frontMat.uniforms.uTime!.value = t
    this.frontMat.uniforms.uDevelop!.value = developProgress
    this.frontMat.uniforms.uDrain!.value = drainProgress
    this.frontMat.uniforms.uSeamGlow!.value = seamGlow

    if (ejectProgress <= 0.002) {
      this.group.visible = false
      this.hasLaunched = false
      return
    }
    this.group.visible = true

    const restQuat = new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, SELFIE_STICK_TARGET.yaw, 0, 'YXZ'))

    if (flightProgress <= 0.002) {
      // Stage 1: Emerging physically upward out of the miniature camera's top slot!
      this.hasLaunched = false
      const tinyScale = 0.095 // fits cleanly inside the 2.3 cm camera slot (0.26 * 0.095 = 2.47 cm)
      this.group.scale.setScalar(tinyScale)

      const camUp = new T.Vector3(0, 1, 0).applyQuaternion(miniCameraGroup.quaternion)
      const cardHeightWorld = SELFIE_STICK_TARGET.h * tinyScale
      // Emerge from recessed inside slot (-0.25h) to standing cleanly clear above slot (+0.62h)
      const slideDist = lerp(-cardHeightWorld * 0.25, cardHeightWorld * 0.62, ejectProgress)
      this.group.position.copy(slotWorldPos).addScaledVector(camUp, slideDist)
      this.group.quaternion.copy(miniCameraGroup.quaternion)
      // Slight gentle mechanical roller tremor while ejecting
      if (ejectProgress > 0.05 && ejectProgress < 0.95) {
        this.group.position.x += Math.sin(t * 72) * 0.0004
      }
      this.launchPos.copy(this.group.position)
      this.launchQuat.copy(this.group.quaternion)
      return
    }

    if (!this.hasLaunched) {
      this.hasLaunched = true
    }

    if (flightProgress < 0.999) {
      // Stage 2: Smooth parabolic flight + gentle paper flutter + scale expansion to tabletop Polaroid size
      const k = flightProgress
      const ease = k * k * (3 - 2 * k)
      const arcLift = Math.sin(k * PI) * 0.115
      this.group.position.set(
        lerp(this.launchPos.x, SELFIE_STICK_TARGET.x, ease),
        lerp(this.launchPos.y, SELFIE_STICK_TARGET.y, ease) + arcLift,
        lerp(this.launchPos.z, SELFIE_STICK_TARGET.z, ease),
      )

      // Smoothly slerp orientation from upright emerging card -> horizontal tabletop resting print, with subtle flutter
      const flutter = new T.Quaternion().setFromEuler(
        new T.Euler(Math.sin(k * PI) * 0.16, 0, Math.sin(k * PI * 2) * 0.14),
      )
      this.group.quaternion.copy(this.launchQuat).slerp(restQuat, ease).multiply(flutter)

      // Scale smoothly from tiny slot print (0.095) -> crisp full tabletop Polaroid (1.0) with slight soft bounce
      const scaleEase = 1 - Math.pow(1 - k, 2.4)
      const settleBounce = k > 0.85 ? 1 + Math.sin(((k - 0.85) / 0.15) * PI) * 0.035 : 1
      this.group.scale.setScalar(lerp(0.095, 1.0, scaleEase) * settleBounce)
      return
    }

    // Stage 3: Permanently stuck flush beside the left border of the 2D level photo!
    this.group.position.set(SELFIE_STICK_TARGET.x, SELFIE_STICK_TARGET.y, SELFIE_STICK_TARGET.z)
    this.group.quaternion.copy(restQuat)
    this.group.scale.setScalar(1)
  }

  dispose(): void {
    this.portraitRt.dispose()
    this.emptyBgRt.dispose()
  }
}
