import * as T from 'three'
import { PRESERVE_AO_ADDITIVE_BLEND, PRESERVE_AO_NORMAL_BLEND } from '../../world3d/gpu-ao.ts'
import { ARCHIVE } from '../../world3d/tabletop-anchors.ts'
import { QSylviaSelfiePoseController } from '../../demos/selfie-entry/pose-ik.ts'
import { MiniatureSelfieCamera } from '../../demos/selfie-entry/mini-camera.ts'
import {
  SelfieAbsorbParticles,
  createAbsorbUniforms,
  makeAbsorbableSylviaNPRMaterial,
  resolveQSylviaAoMask,
  type AbsorbSharedUniforms,
} from '../../demos/selfie-entry/absorb-vfx.ts'

export { createAbsorbUniforms, makeAbsorbableSylviaNPRMaterial, resolveQSylviaAoMask, type AbsorbSharedUniforms }

const PI = Math.PI
const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp

function smooth(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

function quintic(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export const WALL_SELFIE_TIMELINE = {
  raiseStart: 0.08,
  raiseEnd: 0.85,
  focusStart: 0.72,
  shutterAt: 1.05,
  absorbStart: 1.07,
  absorbEnd: 1.82,
  ejectStart: 1.38,
  ejectEnd: 1.92,
  flightStart: 1.92,
  flightEnd: 3.18,
  seamStart: 3.22,
  crossStart: 3.48,
  arrive2DAt: 4.24,
  crossEnd: 4.46,
  diveStart: 4.52,
  diveEnd: 5.38,
} as const

export interface WallSelfieFrame {
  readonly t: number
  readonly label: string
  readonly poseWeight: number
  readonly focusPulse: number
  readonly shutterPress: number
  readonly flashAlpha: number
  readonly absorbProgress: number
  readonly miniCamAlpha: number
  readonly ejectProgress: number
  readonly flightProgress: number
  readonly developProgress: number
  readonly seamGlow: number
  readonly crossProgress: number
  readonly drainProgress: number
  readonly arrivalBurst: number
  readonly diveProgress: number
  readonly done: boolean
}

export function evaluateWallSelfieFrame(rawTime: number): WallSelfieFrame {
  const t = Math.max(0, rawTime)
  const TL = WALL_SELFIE_TIMELINE

  const poseWeight = smooth(TL.raiseStart, TL.raiseEnd, t)
  const focusWindow =
    smooth(TL.focusStart, TL.focusStart + 0.1, t) * (1 - smooth(TL.shutterAt - 0.02, TL.shutterAt + 0.02, t))
  const focusPulse = focusWindow * (0.55 + 0.45 * Math.sin((t - TL.focusStart) * 26))
  const shutterPress =
    smooth(TL.shutterAt - 0.06, TL.shutterAt, t) * (1 - smooth(TL.shutterAt + 0.04, TL.shutterAt + 0.16, t))
  const flashDecay = t >= TL.shutterAt ? clamp(1 - (t - TL.shutterAt) / 0.22, 0, 1) : 0
  const flashAlpha = flashDecay * flashDecay

  const absorbProgress = smooth(TL.absorbStart, TL.absorbEnd, t)
  const miniCamAlpha = 1 - smooth(TL.ejectEnd - 0.08, TL.ejectEnd + 0.16, t)
  const ejectProgress = smooth(TL.ejectStart, TL.ejectEnd, t)
  const flightProgress = smooth(TL.flightStart, TL.flightEnd, t)
  const developProgress = clamp(0.08 + smooth(TL.ejectStart + 0.14, TL.flightEnd - 0.16, t) * 0.92, 0.08, 1)
  const seamGlow =
    smooth(TL.seamStart, TL.seamStart + 0.28, t) * (1 - smooth(TL.diveStart + 0.14, TL.diveStart + 0.62, t))
  const crossProgress = smooth(TL.crossStart, TL.crossEnd, t)
  const drainProgress = smooth(TL.crossStart + 0.06, TL.arrive2DAt + 0.1, t)
  const arrivalBurst = t >= TL.arrive2DAt ? clamp(1 - (t - TL.arrive2DAt) / 0.62, 0, 1) : 0
  const diveProgress = quintic(TL.diveStart, TL.diveEnd, t)
  const done = t >= TL.diveEnd

  const label =
    t < TL.shutterAt
      ? '举机自拍 · 对准镜头（空格跳过）'
      : t < TL.flightStart
        ? '快门吸入 · 化光摄入相纸（空格跳过）'
        : t < TL.seamStart
          ? '显影贴旁 · 激活空画框（空格跳过）'
          : t < TL.diveStart
            ? '跨缝入画 · 光流穿入回声钟塔（空格跳过）'
            : '推镜入画 · 进入回声钟塔'

  return {
    t,
    label,
    poseWeight,
    focusPulse,
    shutterPress,
    flashAlpha,
    absorbProgress,
    miniCamAlpha,
    ejectProgress,
    flightProgress,
    developProgress,
    seamGlow,
    crossProgress,
    drainProgress,
    arrivalBurst,
    diveProgress,
    done,
  }
}

function makeWallLabelTexture(captionRight: string, rightColor: string): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 112
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 512, 112)
  g.fillStyle = '#2d4558'
  g.font = '700 34px Georgia, "Songti SC", serif'
  g.textAlign = 'left'
  g.fillText('02', 34, 68)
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
 * Physical upright Polaroid card matching `SelfiePolaroidCard` (dual real-time 512x512 lens RT capture)
 * targeted to stick flush beside the right edge of Level 2's north corkboard wall frame (`ARCHIVE.wallSelfie`).
 */
export class WallSelfiePolaroidCard {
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
    this.group.name = 'WallSelfie_PolaroidCard'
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

    const { w, h } = ARCHIVE.wallSelfie
    const backing = new T.Mesh(
      new T.BoxGeometry(w, h, 0.0024),
      new T.ShaderMaterial({
        uniforms: {},
        vertexShader: 'varying vec3 vN; void main(){ vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec3 vN; void main(){ vec3 c = vN.z < -0.5 ? vec3(0.86, 0.82, 0.74) : vec3(0.96, 0.93, 0.86); gl_FragColor = vec4(c, 1.0); }',
      }),
    )
    this.group.add(backing)

    const labelLive = makeWallLabelTexture('自拍入画', '#1d6f85')
    const labelEmpty = makeWallLabelTexture('已入画中', '#7c6d5a')

    // Drain sweeps right -> left toward the vertical 8 mm seam touching ARCHIVE.wall's right border.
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
          vec3 paper = vec3(0.965, 0.938, 0.875);
          float grain = fract(sin(dot(vUv * 260.0, vec2(12.9898, 78.233))) * 43758.5453) * 0.018;
          paper -= grain;

          float left = 0.072;
          float right = 0.928;
          float bottom = 0.215;
          float top = 0.932;

          vec3 col = paper;
          if (vUv.x >= left && vUv.x <= right && vUv.y >= bottom && vUv.y <= top) {
            vec2 st = vec2((vUv.x - left) / (right - left), (vUv.y - bottom) / (top - bottom));
            vec3 portrait = texture2D(uPortrait, st).rgb;
            vec3 emptyBg = texture2D(uEmptyBg, st).rgb;

            // Right-to-left luminous drain toward the left edge touching the 2D wall frame
            float wave = sin(st.y * 12.0 - uTime * 7.5) * 0.045;
            float drainFront = 1.18 - uDrain * 1.36;
            float drained = smoothstep(drainFront - 0.14, drainFront + 0.08, st.x + wave);
            float drainEdge = smoothstep(0.14, 0.0, abs((st.x + wave) - drainFront)) * sin(clamp(uDrain, 0.0, 1.0) * 3.14159);

            vec3 photoCol = mix(portrait, emptyBg, drained);
            photoCol += mix(vec3(0.45, 0.94, 1.0), vec3(1.0, 0.90, 0.58), st.y) * drainEdge * 0.72;

            vec3 rawFilm = vec3(0.11, 0.14, 0.17);
            float dev = smoothstep(0.0, 1.0, uDevelop);
            photoCol = mix(rawFilm, photoCol, dev);
            float devTint = sin(dev * 3.14159) * 0.16;
            photoCol = mix(photoCol, vec3(0.28, 0.56, 0.62), devTint);

            float vig = smoothstep(0.82, 0.25, length(st - 0.5));
            photoCol *= 0.88 + 0.12 * vig;
            col = photoCol;

            float bEdge = min(min(st.x, 1.0 - st.x), min(st.y, 1.0 - st.y));
            col *= mix(0.76, 1.0, smoothstep(0.0, 0.015, bEdge));
          } else if (vUv.y < bottom) {
            vec2 luv = vec2(vUv.x, clamp(vUv.y / bottom, 0.0, 1.0));
            vec4 liveCap = texture2D(uLabelLive, luv);
            vec4 emptyCap = texture2D(uLabelEmpty, luv);
            float swapT = smoothstep(0.55, 0.92, uDrain);
            vec4 cap = mix(liveCap, emptyCap, swapT);
            col = mix(col, cap.rgb, cap.a * smoothstep(0.25, 0.7, uDevelop));
          }

          // Luminous aura along the left border facing ARCHIVE.wall across the 8 mm seam
          float leftSeam = smoothstep(0.12, 0.0, vUv.x) * smoothstep(0.05, 0.18, vUv.y) * smoothstep(0.98, 0.84, vUv.y);
          col += vec3(0.48, 0.94, 1.0) * leftSeam * uSeamGlow * 0.75;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })

    const front = new T.Mesh(new T.PlaneGeometry(w, h), this.frontMat)
    front.position.z = 0.0014
    this.group.add(front)
    this.group.renderOrder = 18
    this.group.visible = false
  }

  get isCaptured(): boolean {
    return this.captured
  }

  captureFromLens(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    lensPos: T.Vector3,
    faceTarget: T.Vector3,
    sylviaQ: T.Object3D,
    hiddenDuringCapture: T.Object3D[],
  ): void {
    const prevVisibility = hiddenDuringCapture.map((o) => o.visible)
    for (const o of hiddenDuringCapture) o.visible = false
    const prevSelfVis = this.group.visible
    this.group.visible = false

    // Match selfie-demo.html portrait framing: front-3/4 eye-level shot at 0.245 m so
    // Q-Sylvia's face, hair ribbon, and upper dress sit dead-center in the square Polaroid.
    const fromFaceToLens = new T.Vector3().subVectors(lensPos, faceTarget)
    fromFaceToLens.y = 0
    if (fromFaceToLens.lengthSq() < 1e-6) fromFaceToLens.set(0.3, 0, 0.95)
    fromFaceToLens.normalize()
    const actorForward = new T.Vector3(0, 0, 1).applyQuaternion(sylviaQ.quaternion).normalize()
    const shotDir = fromFaceToLens.multiplyScalar(0.32).addScaledVector(actorForward, 0.68).normalize()
    shotDir.y = 0.09
    shotDir.normalize()
    this.lensCam.position.copy(faceTarget).addScaledVector(shotDir, 0.245)
    this.lensCam.up.set(0, 1, 0)
    this.lensCam.lookAt(faceTarget.x, faceTarget.y - 0.028, faceTarget.z)
    this.lensCam.updateProjectionMatrix()
    this.lensCam.updateMatrixWorld(true)

    const prevTarget = renderer.getRenderTarget()
    const prevSylviaVis = sylviaQ.visible

    // Pass 1: Authentic selfie portrait with Q-Sylvia posing in real room lighting
    sylviaQ.visible = true
    renderer.setRenderTarget(this.portraitRt)
    renderer.clear(true, true, false)
    renderer.render(scene, this.lensCam)

    // Pass 2: Identical room backdrop without Q-Sylvia for post-drain empty Polaroid
    sylviaQ.visible = false
    renderer.setRenderTarget(this.emptyBgRt)
    renderer.clear(true, true, false)
    renderer.render(scene, this.lensCam)

    sylviaQ.visible = prevSylviaVis
    renderer.setRenderTarget(prevTarget)

    this.group.visible = prevSelfVis
    for (let i = 0; i < hiddenDuringCapture.length; i++) {
      hiddenDuringCapture[i]!.visible = prevVisibility[i]!
    }
    this.captured = true
  }

  stickDrainedOnWall(): void {
    const target = ARCHIVE.wallSelfie
    this.group.visible = true
    this.group.position.set(target.x, target.y, target.z)
    this.group.rotation.set(0, -0.02, -0.025)
    this.group.scale.setScalar(1)
    this.frontMat.uniforms.uDevelop!.value = 1
    this.frontMat.uniforms.uDrain!.value = 1
    this.frontMat.uniforms.uSeamGlow!.value = 0
  }

  update(
    slotWorld: T.Vector3,
    camQuat: T.Quaternion,
    ejectProgress: number,
    flightProgress: number,
    developProgress: number,
    drainProgress: number,
    seamGlow: number,
    time: number,
  ): void {
    this.frontMat.uniforms.uDevelop!.value = developProgress
    this.frontMat.uniforms.uDrain!.value = drainProgress
    this.frontMat.uniforms.uSeamGlow!.value = seamGlow
    this.frontMat.uniforms.uTime!.value = time

    if (ejectProgress <= 0.002 && flightProgress <= 0.002) {
      this.group.visible = false
      this.hasLaunched = false
      return
    }
    this.group.visible = true

    const target = ARCHIVE.wallSelfie
    const targetPos = new T.Vector3(target.x, target.y, target.z)
    const targetQuat = new T.Quaternion().setFromEuler(new T.Euler(0, -0.02, -0.025, 'YXZ'))
    const miniScale = 0.145

    if (flightProgress <= 0.001) {
      const upDir = new T.Vector3(0, 1, 0).applyQuaternion(camQuat)
      const slideDist = ejectProgress * (target.h * miniScale * 0.92)
      this.group.position.copy(slotWorld).addScaledVector(upDir, slideDist)
      this.group.quaternion.copy(camQuat)
      this.group.scale.setScalar(miniScale * (0.72 + 0.28 * ejectProgress))
      this.launchPos.copy(this.group.position)
      this.launchQuat.copy(this.group.quaternion)
      this.hasLaunched = true
      return
    }

    if (!this.hasLaunched) {
      this.launchPos.copy(slotWorld)
      this.launchQuat.copy(camQuat)
      this.hasLaunched = true
    }

    const u = flightProgress
    const e = u * u * (3 - 2 * u)
    this.group.position.lerpVectors(this.launchPos, targetPos, e)
    this.group.position.z += Math.sin(u * PI) * 0.22
    this.group.position.y += Math.sin(u * PI) * 0.09
    this.group.quaternion.slerpQuaternions(this.launchQuat, targetQuat, e)
    const s = lerp(miniScale, 1.0, e) + Math.sin(u * PI) * 0.05
    this.group.scale.setScalar(s)
  }

  reset(): void {
    this.captured = false
    this.hasLaunched = false
    this.group.visible = false
  }

  dispose(): void {
    this.portraitRt.dispose()
    this.emptyBgRt.dispose()
    ;(this.frontMat.uniforms.uLabelLive!.value as T.Texture).dispose()
    ;(this.frontMat.uniforms.uLabelEmpty!.value as T.Texture).dispose()
    this.frontMat.dispose()
  }
}

/**
 * Vertical 8 mm glowing seam + arched light ribbon + 920 bridge particles crossing from
 * the stuck Selfie Polaroid (right) leftward into Level 2's mounted 2D wall painting.
 */
class WallSeamBridgeVFX {
  readonly group = new T.Group()
  private readonly seamMat: T.ShaderMaterial
  private readonly bridgeMat: T.ShaderMaterial
  private readonly rippleMat: T.ShaderMaterial
  private readonly particlesMat: T.ShaderMaterial
  private readonly rippleMesh: T.Mesh

  constructor() {
    this.group.name = 'WallSelfie_SeamBridgeVFX'
    const wall = ARCHIVE.wall
    const ws = ARCHIVE.wallSelfie

    // 1) Vertical glowing seam bar right in the 8 mm gap between wall frame and Polaroid
    this.seamMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: { uGlow: { value: 0 }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uGlow, uTime;
        varying vec2 vUv;
        void main() {
          float dx = abs(vUv.x - 0.5) * 2.0;
          float core = exp(-dx * dx * 10.0);
          float halo = exp(-dx * dx * 2.1) * 0.55;
          float endFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float shimmer = 0.82 + 0.18 * sin(vUv.y * 24.0 - uTime * 8.0);
          vec3 col = mix(vec3(0.42, 0.94, 1.0), vec3(1.0, 0.92, 0.68), core * 0.72);
          float a = (core + halo) * endFade * shimmer * uGlow;
          if (a < 0.005) discard;
          gl_FragColor = vec4(col * 1.18, a);
        }
      `,
    })
    const seamBar = new T.Mesh(new T.PlaneGeometry(0.044, 0.36), this.seamMat)
    seamBar.position.set(ws.seamX, wall.y, ws.z + 0.005)
    seamBar.renderOrder = 22
    this.group.add(seamBar)

    // 2) Arched cyan-gold ribbon arching gently upward and +Z from Selfie Polaroid across seam into wall painting
    const startPt = new T.Vector3(ws.x, wall.y + 0.015, ws.z + 0.004)
    const midPt = new T.Vector3(ws.seamX - 0.14, wall.y + 0.085, ws.z + 0.095)
    const endPt = new T.Vector3(wall.x - 0.18, wall.y - 0.06, wall.z + 0.014)
    const curve = new T.QuadraticBezierCurve3(startPt, midPt, endPt)
    const ribbonGeo = new T.TubeGeometry(curve, 40, 0.0055, 8, false)
    this.bridgeMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: { uCross: { value: 0 }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uCross, uTime;
        varying vec2 vUv;
        void main() {
          float head = uCross * 1.18;
          float tail = max(0.0, head - 0.44);
          float inSpan = smoothstep(tail, tail + 0.14, vUv.x) * (1.0 - smoothstep(head - 0.06, head + 0.02, vUv.x));
          float pulse = 0.72 + 0.28 * sin(vUv.x * 26.0 - uTime * 11.0);
          float fadeEnd = 1.0 - smoothstep(0.84, 1.0, uCross);
          vec3 col = mix(vec3(0.45, 0.94, 1.0), vec3(1.0, 0.92, 0.62), smoothstep(0.2, 0.85, vUv.x));
          float a = inSpan * pulse * fadeEnd * 0.44;
          if (a < 0.005) discard;
          gl_FragColor = vec4(col * 1.12, a);
        }
      `,
    })
    const ribbon = new T.Mesh(ribbonGeo, this.bridgeMat)
    ribbon.renderOrder = 23
    this.group.add(ribbon)

    // 3) 920 animated light particles travelling along the bridge curve
    const count = 920
    const aDelay = new Float32Array(count)
    const aSpread = new Float32Array(count * 3)
    const aSeed = new Float32Array(count)
    const dummyPos = new Float32Array(count * 3)
    let rng = 94127
    const rand = () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) | 0
      return (rng >>> 0) / 4294967296
    }
    for (let i = 0; i < count; i++) {
      aDelay[i] = rand() * 0.56
      aSpread[i * 3] = (rand() - 0.5) * 0.075
      aSpread[i * 3 + 1] = (rand() - 0.5) * 0.075
      aSpread[i * 3 + 2] = (rand() - 0.5) * 0.036
      aSeed[i] = rand()
    }
    const pGeo = new T.BufferGeometry()
    pGeo.setAttribute('position', new T.BufferAttribute(dummyPos, 3))
    pGeo.setAttribute('aDelay', new T.BufferAttribute(aDelay, 1))
    pGeo.setAttribute('aSpread', new T.BufferAttribute(aSpread, 3))
    pGeo.setAttribute('aSeed', new T.BufferAttribute(aSeed, 1))

    this.particlesMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: {
        uCross: { value: 0 },
        uTime: { value: 0 },
        uP0: { value: startPt },
        uP1: { value: midPt },
        uP2: { value: endPt },
        uSizeScale: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute float aDelay, aSeed;
        attribute vec3 aSpread;
        uniform float uCross, uTime, uSizeScale;
        uniform vec3 uP0, uP1, uP2;
        varying float vAlpha, vSeed;
        void main() {
          vSeed = aSeed;
          float u = clamp((uCross - aDelay * 0.65) / 0.58, 0.0, 1.0);
          float alive = step(0.002, u) * step(u, 0.998);
          float omt = 1.0 - u;
          vec3 p = omt * omt * uP0 + 2.0 * omt * u * uP1 + u * u * uP2;
          float swirl = u * 8.0 + uTime * 3.8 + aSeed * 6.2831;
          float spreadEnv = sin(u * 3.14159);
          p.x += aSpread.x * spreadEnv * 0.55;
          p.y += (aSpread.y + cos(swirl) * 0.015) * spreadEnv;
          p.z += (aSpread.z + sin(swirl) * 0.012) * spreadEnv;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((3.2 + aSeed * 4.0) * uSizeScale * (1.2 / max(0.25, -mv.z)), 1.5, 11.0);
          vAlpha = alive * sin(u * 3.14159) * (1.0 - smoothstep(0.86, 1.0, uCross));
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha, vSeed;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float r = dot(c, c);
          if (r > 0.25) discard;
          float g = exp(-r * 15.0);
          vec3 col = mix(vec3(0.48, 0.95, 1.0), vec3(1.0, 0.92, 0.64), vSeed);
          gl_FragColor = vec4(col * 1.25, g * vAlpha * 0.95);
        }
      `,
    })
    const pts = new T.Points(pGeo, this.particlesMat)
    pts.frustumCulled = false
    pts.renderOrder = 24
    this.group.add(pts)

    // 4) Arrival burst ripple directly on the mounted 2D wall painting
    this.rippleMat = new T.ShaderMaterial({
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
          float prog = 1.0 - uBurst;
          float dist = length(vUv - 0.5) * 2.0;
          float ring1 = smoothstep(0.08, 0.0, abs(dist - (0.08 + prog * 0.82)));
          float ring2 = smoothstep(0.06, 0.0, abs(dist - (0.02 + prog * 0.56))) * 0.65;
          float core = exp(-dist * dist * 16.0) * uBurst;
          vec3 col = mix(vec3(0.48, 0.94, 1.0), vec3(1.0, 0.92, 0.65), ring1 * 0.5 + core * 0.7);
          float a = (ring1 + ring2 + core * 0.85) * uBurst;
          if (a < 0.005) discard;
          gl_FragColor = vec4(col * 1.2, a);
        }
      `,
    })
    this.rippleMesh = new T.Mesh(new T.PlaneGeometry(0.28, 0.28), this.rippleMat)
    this.rippleMesh.position.copy(endPt).setZ(wall.z + 0.018)
    this.rippleMesh.renderOrder = 25
    this.group.add(this.rippleMesh)
    this.group.visible = false
  }

  update(seamGlow: number, crossProgress: number, arrivalBurst: number, time: number, dpr: number): void {
    const active = seamGlow > 0.004 || (crossProgress > 0.004 && crossProgress < 0.998) || arrivalBurst > 0.004
    this.group.visible = active
    if (!active) return
    this.seamMat.uniforms.uGlow!.value = seamGlow
    this.seamMat.uniforms.uTime!.value = time
    this.bridgeMat.uniforms.uCross!.value = crossProgress
    this.bridgeMat.uniforms.uTime!.value = time
    this.particlesMat.uniforms.uCross!.value = crossProgress
    this.particlesMat.uniforms.uTime!.value = time
    this.particlesMat.uniforms.uSizeScale!.value = Math.min(2, dpr)
    this.rippleMat.uniforms.uBurst!.value = arrivalBurst
    this.rippleMesh.visible = arrivalBurst > 0.004
  }

  dispose(): void {
    this.seamMat.dispose()
    this.bridgeMat.dispose()
    this.particlesMat.dispose()
    this.rippleMat.dispose()
  }
}

export interface WallSelfieCallbacks {
  onShutter: () => void
  onMountWall: () => void
  onSeamStart: () => void
  onBanner: (text: string) => void
  onComplete: () => void
}

/**
 * Full `selfie-entry` (`selfie-demo.html`) director adapted for Level 2's Option B north wall frame:
 *  - 2-bone right-arm IK holding `MiniatureSelfieCamera` aimed at Q-Sylvia's face
 *  - Dual 512x512 WebGLRenderTarget capture (`portraitRt` + `emptyBgRt`)
 *  - 1,800 silhouette light-absorption particles + shader dissolve into the lens
 *  - Polaroid ejecting from top slot, flying to stick upright beside `ARCHIVE.wall` & mounting the 2D wall painting
 *  - Vertical 8 mm glowing seam + 920 bridge particles draining the Polaroid (`已入画中`), then continuous dive to 2D
 */
export class WallSelfieDirector {
  readonly group = new T.Group()
  readonly poseController: QSylviaSelfiePoseController
  readonly miniCamera: MiniatureSelfieCamera
  readonly absorbParticles: SelfieAbsorbParticles
  readonly polaroid = new WallSelfiePolaroidCard()
  readonly seamBridge = new WallSeamBridgeVFX()
  readonly absorbUniforms: AbsorbSharedUniforms

  active = false
  elapsed = 0
  stuckOnWall = false
  lastDive = 0
  private firedShutter = false
  private firedMount = false
  private firedSeam = false
  private lastBanner = ''

  private readonly origin = new T.Vector3()
  private readonly startEye = new T.Vector3()
  private readonly startLook = new T.Vector3()
  private readonly handWorld = new T.Vector3()
  private readonly faceWorld = new T.Vector3()
  private readonly lensWorld = new T.Vector3()
  private readonly slotWorld = new T.Vector3()
  private readonly actorCenter = new T.Vector3()
  private readonly camQuat = new T.Quaternion()
  private readonly k1Eye = new T.Vector3()
  private readonly k1Look = new T.Vector3()
  private readonly k2Eye = new T.Vector3()
  private readonly k2Look = new T.Vector3()
  private readonly k3Eye = new T.Vector3()
  private readonly k3Look = new T.Vector3()
  private readonly k4Eye = new T.Vector3()
  private readonly k4Look = new T.Vector3()
  private readonly k5Eye = new T.Vector3()
  private readonly k5Look = new T.Vector3()
  private readonly tmpA = new T.Vector3()
  private readonly tmpB = new T.Vector3()

  constructor(unscaledSylviaQ: T.Group, figurineScale: number, absorbUniforms: AbsorbSharedUniforms, keyDir: T.Vector3) {
    this.group.name = 'WallSelfie_DirectorRoot'
    this.absorbUniforms = absorbUniforms
    this.poseController = new QSylviaSelfiePoseController(unscaledSylviaQ)
    this.miniCamera = new MiniatureSelfieCamera(keyDir)
    this.absorbParticles = new SelfieAbsorbParticles(unscaledSylviaQ, figurineScale)
    this.group.add(this.miniCamera.group, this.absorbParticles.points, this.polaroid.group, this.seamBridge.group)
    this.miniCamera.group.visible = false
    this.absorbParticles.points.visible = false
  }

  start(originPos: T.Vector3, curEye: T.Vector3, curLook: T.Vector3): void {
    this.active = true
    this.elapsed = 0
    this.lastDive = 0
    this.firedShutter = false
    this.firedMount = false
    this.firedSeam = false
    this.lastBanner = ''
    this.origin.copy(originPos)
    this.startEye.copy(curEye)
    this.startLook.copy(curLook)
    this.polaroid.reset()
    this.absorbUniforms.uAbsorb.value = 0
    this.miniCamera.group.visible = true
  }

  restorePreBlend(): void {
    if (this.active) this.poseController.restorePreBlend()
  }

  /**
   * Step IK, absorption shader & particles, Polaroid flight, vertical seam bridge, and wall mounting.
   * Returns the latest evaluated frame state.
   */
  step(
    dt: number,
    clock: number,
    dpr: number,
    camWorldPos: T.Vector3,
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    sylviaQ: T.Group,
    contactShadow: T.Object3D | null,
    callbacks: WallSelfieCallbacks,
  ): WallSelfieFrame | null {
    if (!this.active) {
      // Keep the empty drained Polaroid permanently pinned on the wall after mounting
      if (this.stuckOnWall) this.polaroid.stickDrainedOnWall()
      return null
    }

    this.elapsed += dt
    const state = evaluateWallSelfieFrame(this.elapsed)
    this.lastDive = state.diveProgress

    if (state.label !== this.lastBanner) {
      this.lastBanner = state.label
      callbacks.onBanner(state.label)
    }

    // Apply 2-bone right-arm selfie IK + head aim right after AnimationMixer updated the idle pose
    sylviaQ.updateMatrixWorld(true)
    this.poseController.apply(state.poseWeight, clock, this.handWorld, this.faceWorld)

    this.miniCamera.update({
      t: clock,
      handWorld: this.handWorld,
      faceWorld: this.faceWorld,
      camWorldPos,
      poseWeight: state.poseWeight,
      focusPulse: state.focusPulse,
      shutterPress: state.shutterPress,
      flashAlpha: state.flashAlpha,
      absorbProgress: state.absorbProgress,
      miniCamAlpha: state.miniCamAlpha,
    })

    this.miniCamera.getLensWorldPos(this.lensWorld)
    this.miniCamera.getSlotWorldPos(this.slotWorld)
    this.miniCamera.group.getWorldQuaternion(this.camQuat)

    // Shutter instant: genuine dual 512x512 WebGLRenderTarget capture directly from the lens
    if (!this.firedShutter && state.t >= WALL_SELFIE_TIMELINE.shutterAt) {
      this.firedShutter = true
      const prevAbsorb = this.absorbUniforms.uAbsorb.value
      const prevAo = this.absorbUniforms.uAoEnabled.value
      this.absorbUniforms.uAbsorb.value = 0
      this.absorbUniforms.uAoEnabled.value = 0
      this.polaroid.captureFromLens(renderer, scene, this.lensWorld, this.faceWorld, sylviaQ, [
        this.miniCamera.group,
        this.absorbParticles.points,
        this.seamBridge.group,
      ])
      this.absorbUniforms.uAbsorb.value = prevAbsorb
      this.absorbUniforms.uAoEnabled.value = prevAo
      callbacks.onShutter()
    }

    // Option B mount instant: the flying Polaroid sticks right beside the empty wall frame -> live 2D wall wakes up!
    if (!this.firedMount && state.t >= WALL_SELFIE_TIMELINE.flightEnd) {
      this.firedMount = true
      this.stuckOnWall = true
      callbacks.onMountWall()
    }

    if (!this.firedSeam && state.t >= WALL_SELFIE_TIMELINE.seamStart) {
      this.firedSeam = true
      callbacks.onSeamStart()
    }

    this.actorCenter.set(this.origin.x, this.origin.y + 0.092, this.origin.z)
    this.absorbUniforms.uTime.value = clock
    this.absorbUniforms.uAbsorb.value = state.absorbProgress
    this.absorbUniforms.uLensPos.value.copy(this.lensWorld)
    this.absorbUniforms.uActorCenter.value.copy(this.actorCenter)

    sylviaQ.visible = state.absorbProgress < 0.995
    if (contactShadow) contactShadow.visible = state.absorbProgress < 0.92

    this.absorbParticles.update(
      clock,
      state.absorbProgress,
      this.origin,
      sylviaQ.rotation.y,
      this.lensWorld,
    )

    this.polaroid.update(
      this.slotWorld,
      this.camQuat,
      state.ejectProgress,
      state.flightProgress,
      state.developProgress,
      state.drainProgress,
      state.seamGlow,
      clock,
    )

    this.seamBridge.update(state.seamGlow, state.crossProgress, state.arrivalBurst, clock, dpr)

    if (state.done) {
      this.finish(sylviaQ, callbacks)
    }
    return state
  }

  /** Fast-forward cleanly on Space skip while still capturing & mounting the drained Polaroid on the wall. */
  skip(
    camWorldPos: T.Vector3,
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    sylviaQ: T.Group,
    contactShadow: T.Object3D | null,
    callbacks: WallSelfieCallbacks,
  ): void {
    if (!this.active) return
    if (!this.firedShutter) {
      this.firedShutter = true
      sylviaQ.updateMatrixWorld(true)
      this.poseController.apply(1, 0, this.handWorld, this.faceWorld)
      this.miniCamera.update({
        t: 0,
        handWorld: this.handWorld,
        faceWorld: this.faceWorld,
        camWorldPos,
        poseWeight: 1,
        focusPulse: 0,
        shutterPress: 1,
        flashAlpha: 0,
        absorbProgress: 0,
        miniCamAlpha: 1,
      })
      this.miniCamera.getLensWorldPos(this.lensWorld)
      const prevAo = this.absorbUniforms.uAoEnabled.value
      this.absorbUniforms.uAbsorb.value = 0
      this.absorbUniforms.uAoEnabled.value = 0
      this.polaroid.captureFromLens(renderer, scene, this.lensWorld, this.faceWorld, sylviaQ, [
        this.miniCamera.group,
        this.absorbParticles.points,
        this.seamBridge.group,
      ])
      this.absorbUniforms.uAoEnabled.value = prevAo
    }
    if (!this.firedMount) {
      this.firedMount = true
      this.stuckOnWall = true
      callbacks.onMountWall()
    }
    if (contactShadow) contactShadow.visible = false
    this.finish(sylviaQ, callbacks)
  }

  private finish(sylviaQ: T.Group, callbacks: WallSelfieCallbacks): void {
    this.active = false
    this.lastDive = 1
    this.miniCamera.group.visible = false
    this.absorbParticles.points.visible = false
    this.seamBridge.group.visible = false
    this.absorbUniforms.uAbsorb.value = 0
    this.poseController.restorePreBlend()
    sylviaQ.visible = false
    this.stuckOnWall = true
    this.polaroid.stickDrainedOnWall()
    callbacks.onBanner('')
    callbacks.onComplete()
  }

  /** Evaluates the continuous zero-hard-cut 5-beat cinema camera matching `selfie-demo.html`. */
  evaluateCamera(fovDeg: number, aspect: number, outEye: T.Vector3, outLook: T.Vector3): void {
    const t = this.elapsed
    const TL = WALL_SELFIE_TIMELINE
    const ox = this.origin.x
    const oy = this.origin.y
    const oz = this.origin.z
    const wall = ARCHIVE.wall

    // Intimate 3/4 portrait close-up: Q-Sylvia + miniature camera clearly framed
    this.k1Eye.set(ox + 0.28, oy + 0.16, oz + 0.36)
    this.k1Look.set(ox + 0.01, oy + 0.118, oz - 0.005)

    // Tighter absorption & top-slot ejection framing
    this.k2Eye.set(ox + 0.30, oy + 0.175, oz + 0.35)
    this.k2Look.set(ox + 0.015, oy + 0.128, oz + 0.005)

    // Wide wall two-shot generously framing [Live 2D Wall Painting | 8 mm Seam | Selfie Polaroid]
    this.k3Eye.set(0.64, 1.44, 5.56)
    this.k3Look.set(0.56, 1.46, 4.24)

    // Closer seam bridge framing while Polaroid drains into 2D
    this.k4Eye.set(0.56, 1.46, 5.34)
    this.k4Look.set(0.52, 1.47, 4.24)

    // Exact front-on fit onto ARCHIVE.wall so 2D handoff matches geometry 1:1
    const halfTan = Math.tan((fovDeg * PI) / 360)
    const fitH = wall.h / (2 * halfTan)
    const fitW = wall.w / (2 * halfTan * Math.max(0.5, aspect))
    const fitDist = Math.max(fitH, fitW) * 0.94
    this.k5Eye.set(wall.x, wall.y, wall.z + fitDist)
    this.k5Look.set(wall.x, wall.y, wall.z)

    if (t < TL.focusStart) {
      const u = smooth(0, TL.focusStart, t)
      outEye.lerpVectors(this.startEye, this.k1Eye, u)
      outLook.lerpVectors(this.startLook, this.k1Look, u)
      return
    }
    if (t < TL.flightStart) {
      const u = smooth(TL.focusStart, TL.flightStart, t)
      outEye.lerpVectors(this.k1Eye, this.k2Eye, u)
      outLook.lerpVectors(this.k1Look, this.k2Look, u)
      if (t >= TL.shutterAt && t < TL.shutterAt + 0.22) {
        const kick = Math.sin(((t - TL.shutterAt) / 0.22) * PI)
        outEye.z += kick * 0.012
        outEye.y += kick * 0.004
      }
      return
    }
    if (t < TL.seamStart) {
      const u = smooth(TL.flightStart, TL.seamStart, t)
      outEye.lerpVectors(this.k2Eye, this.k3Eye, u)
      outEye.z += Math.sin(u * PI) * 0.16
      this.tmpA.lerpVectors(this.k2Look, this.k3Look, u)
      this.tmpB.copy(this.polaroid.group.position)
      outLook.lerpVectors(this.tmpA, this.tmpB, Math.sin(u * PI) * 0.32)
      return
    }
    if (t < TL.diveStart) {
      const u = smooth(TL.seamStart, TL.diveStart, t)
      outEye.lerpVectors(this.k3Eye, this.k4Eye, u)
      outLook.lerpVectors(this.k3Look, this.k4Look, u)
      return
    }
    const u = quintic(TL.diveStart, TL.diveEnd, t)
    outEye.lerpVectors(this.k4Eye, this.k5Eye, u)
    outLook.lerpVectors(this.k4Look, this.k5Look, u)
  }

  reset(): void {
    this.active = false
    this.elapsed = 0
    this.lastDive = 0
    this.stuckOnWall = false
    this.firedShutter = false
    this.firedMount = false
    this.firedSeam = false
    this.lastBanner = ''
    this.absorbUniforms.uAbsorb.value = 0
    this.miniCamera.group.visible = false
    this.absorbParticles.points.visible = false
    this.seamBridge.group.visible = false
    this.polaroid.reset()
  }

  dispose(): void {
    this.polaroid.dispose()
    this.seamBridge.dispose()
  }
}
