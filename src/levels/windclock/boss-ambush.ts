import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PRESERVE_AO_ADDITIVE_BLEND, PRESERVE_AO_NORMAL_BLEND } from '../../world3d/gpu-ao.ts'
import { ARCHIVE, TABLETOP_ANCHORS as A } from '../../world3d/tabletop-anchors.ts'
import type { SelfieAbsorbParticles, AbsorbSharedUniforms } from '../../demos/selfie-entry/absorb-vfx.ts'
import {
  loadSylviaFull,
  resolveSylviaFullScale,
  type SylviaFullAvatar,
  type SylviaTideLighting,
} from '../../world3d/sylvia-full.ts'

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

export const BOSS_AMBUSH_TIMELINE = {
  projStart: 0.0,
  projPeak: 1.35,
  glitchAt: 1.55,
  bossAppear: 1.62,
  bossArrive: 2.95,
  aimReady: 3.55,
  shutterAt: 4.10,
  absorbStart: 4.14,
  absorbEnd: 5.14,
  ejectStart: 4.44,
  dropStart: 4.84,
  dropEnd: 5.70,
  diveStart: 5.78,
  diveEnd: 7.10,
} as const

export interface BossAmbushFrame {
  readonly t: number
  readonly label: string
  readonly projAlpha: number
  readonly glitchFlash: number
  readonly bossAlpha: number
  readonly walkProgress: number
  readonly raiseWeight: number
  readonly shutterFlash: number
  readonly absorbProgress: number
  readonly ejectProgress: number
  readonly dropProgress: number
  readonly diveProgress: number
  readonly done: boolean
}

export function evaluateBossAmbushFrame(rawTime: number): BossAmbushFrame {
  const t = Math.max(0, rawTime)
  const TL = BOSS_AMBUSH_TIMELINE

  const projAlpha =
    smooth(TL.projStart, 0.55, t) * (1 - smooth(TL.glitchAt - 0.05, TL.glitchAt + 0.22, t))
  const glitchDecay = t >= TL.glitchAt ? clamp(1 - (t - TL.glitchAt) / 0.34, 0, 1) : 0
  const glitchFlash = glitchDecay * glitchDecay
  const bossAlpha = smooth(TL.bossAppear, TL.bossAppear + 0.45, t)
  const walkProgress = smooth(TL.bossAppear, TL.bossArrive, t)
  const raiseWeight = smooth(TL.bossArrive - 0.35, TL.aimReady, t)
  const shutterDecay = t >= TL.shutterAt ? clamp(1 - (t - TL.shutterAt) / 0.28, 0, 1) : 0
  const shutterFlash = shutterDecay * shutterDecay
  const absorbProgress = smooth(TL.absorbStart, TL.absorbEnd, t)
  const ejectProgress = smooth(TL.ejectStart, TL.dropStart, t)
  const dropProgress = smooth(TL.dropStart, TL.dropEnd, t)
  const diveProgress = quintic(TL.diveStart, TL.diveEnd, t)
  const done = t >= TL.diveEnd

  const label =
    t < TL.glitchAt
      ? '蓝图投射 · 同步轮廓数据中…（空格跳过）'
      : t < TL.bossArrive
        ? '脚步逼近 · 黑影正从客厅深处走向相片桌…（空格跳过）'
        : t < TL.shutterAt
          ? '警告 · 暗黑希尔薇娅举起了造物相机！（空格跳过）'
          : t < TL.diveStart
            ? '快门劫持 · 正在被拍入未知暗黑相纸！（空格跳过）'
            : '第三关 · 暗黑覆写（开发中）'

  return {
    t,
    label,
    projAlpha,
    glitchFlash,
    bossAlpha,
    walkProgress,
    raiseWeight,
    shutterFlash,
    absorbProgress,
    ejectProgress,
    dropProgress,
    diveProgress,
    done,
  }
}

function makeSolidMat(hex: number, emissive = 0): T.ShaderMaterial {
  const col = new T.Color(hex)
  return new T.ShaderMaterial({
    uniforms: { uCol: { value: col }, uEmissive: { value: emissive } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uEmissive; varying vec3 vN; void main(){ float l = 0.55 + 0.45 * clamp(vN.y * 0.6 + vN.z * 0.5 + 0.3, 0.0, 1.0); gl_FragColor = vec4(uCol * (l + uEmissive), 1.0); }',
  })
}

function makeBlueprintProjTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 512, 512)
  const grad = g.createLinearGradient(0, 0, 512, 512)
  grad.addColorStop(0, 'rgba(20, 140, 190, 0.78)')
  grad.addColorStop(1, 'rgba(18, 54, 118, 0.86)')
  g.fillStyle = grad
  g.beginPath()
  g.roundRect(14, 14, 484, 484, 24)
  g.fill()
  g.strokeStyle = '#9ef7ff'
  g.lineWidth = 6
  g.stroke()
  g.strokeStyle = 'rgba(170, 244, 255, 0.35)'
  g.lineWidth = 2
  for (let i = 1; i < 12; i++) {
    g.beginPath(); g.moveTo(28, i * 42); g.lineTo(484, i * 42); g.stroke()
    g.beginPath(); g.moveTo(i * 42, 28); g.lineTo(i * 42, 484); g.stroke()
  }
  g.translate(256, 224)
  for (const r of [72, 112, 142]) {
    g.beginPath()
    g.arc(0, 0, r, 0, PI * 2)
    g.strokeStyle = r === 112 ? '#ffe99c' : '#8ef4ff'
    g.lineWidth = r === 112 ? 5 : 3
    g.stroke()
  }
  g.fillStyle = '#fff3c4'
  g.font = 'bold 34px "Microsoft YaHei", sans-serif'
  g.textAlign = 'center'
  g.fillText('1:1 轮廓蓝图 · 投射中', 0, 212)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.NoColorSpace
  return tex
}

function makeDarkPolaroidCaption(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 112
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 512, 112)
  g.fillStyle = '#d9b5ff'
  g.font = '700 34px Georgia, serif'
  g.textAlign = 'left'
  g.fillText('03', 32, 68)
  g.fillStyle = '#ff88c8'
  g.font = '700 28px "Microsoft YaHei", sans-serif'
  g.textAlign = 'right'
  g.fillText('暗黑覆写 · 待开启', 480, 66)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.NoColorSpace
  return tex
}

/** Human-scale Obsidian-Violet Creation Camera wielded by 1.72 m Dark Sylvia. */
function buildBossCamera() {
  const g = new T.Group()
  g.name = 'DarkSylvia_BossCamera'
  const body = new T.Mesh(new RoundedBoxGeometry(0.22, 0.145, 0.12, 2, 0.018), makeSolidMat(0x1b132b))
  g.add(body)
  const cap = new T.Mesh(new RoundedBoxGeometry(0.20, 0.026, 0.11, 2, 0.008), makeSolidMat(0x4b2a78))
  cap.position.set(0, 0.076, -0.004)
  g.add(cap)
  const trim = new T.Mesh(new RoundedBoxGeometry(0.225, 0.014, 0.124, 1, 0.003), makeSolidMat(0xd4a454, 0.25))
  trim.position.set(0, 0.02, 0)
  g.add(trim)
  const barrel = new T.Mesh(new T.CylinderGeometry(0.048, 0.056, 0.06, 24).rotateX(PI / 2), makeSolidMat(0x110c1e))
  barrel.position.set(0, -0.005, 0.078)
  g.add(barrel)
  const ring = new T.Mesh(new T.TorusGeometry(0.044, 0.006, 10, 28), makeSolidMat(0xc45cff, 0.85))
  ring.position.set(0, -0.005, 0.106)
  g.add(ring)
  const lensGlass = new T.Mesh(new T.CircleGeometry(0.038, 24), makeSolidMat(0x63e9ff, 0.9))
  lensGlass.position.set(0, -0.005, 0.109)
  g.add(lensGlass)

  const flashMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    ...PRESERVE_AO_ADDITIVE_BLEND,
    uniforms: { uAlpha: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float core = exp(-r * r * 12.0);
        float flare = exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.2) * 0.7;
        float a = (core + flare) * uAlpha;
        if (a < 0.005) discard;
        vec3 col = mix(vec3(0.95, 0.35, 0.88), vec3(1.0, 0.94, 1.0), core);
        gl_FragColor = vec4(col * 1.4, a);
      }
    `,
  })
  const flashBloom = new T.Mesh(new T.PlaneGeometry(0.55, 0.55), flashMat)
  flashBloom.position.set(0, 0.04, 0.125)
  g.add(flashBloom)

  const lensLocal = new T.Vector3(0, -0.005, 0.115)
  const slotLocal = new T.Vector3(0, 0.095, 0.01)
  return { group: g, flashMat, flashBloom, lensLocal, slotLocal }
}

export interface BossAmbushCallbacks {
  onAmbushAppear: () => void
  onBossShutter: () => void
  onBanner: (text: string) => void
  onComplete: () => void
}

/**
 * 4-beat Chapter 2 -> Chapter 3 Finale Cutscene Director:
 *  Beat 1: Blueprint holographic projection rises from the desk Polaroid camera
 *  Beat 2: 1.72 m Dark Sylvia (reusing sylvia-full-low.glb + bossDark NPR shader) appears towering
 *          over the oak tabletop edge, raising an Obsidian-Violet Creation Camera aimed down at 18 cm Q-Sylvia
 *  Beat 3: Violet-magenta shutter flash captures Q-Sylvia into a live 512x512 Obsidian Polaroid & dissolves
 *          her upward into Dark Sylvia's lens via 1,800 particles; dark Polaroid drops flat onto the oak table
 *  Beat 4: Continuous push-in dive into the fallen Obsidian Polaroid -> Chapter 3 (In Development) card!
 */
export class BossAmbushDirector {
  readonly group = new T.Group()
  private readonly projGroup = new T.Group()
  private readonly projBeamMat: T.ShaderMaterial
  private readonly projCardMat: T.ShaderMaterial
  private readonly bossCam = buildBossCamera()
  private readonly darkPolaroidGroup = new T.Group()
  private readonly darkPolaroidRt: T.WebGLRenderTarget
  private readonly darkPolaroidMat: T.ShaderMaterial
  private readonly lensCam = new T.PerspectiveCamera(44, 1, 0.02, 24)
  private readonly absorbParticles: SelfieAbsorbParticles
  private readonly absorbUniforms: AbsorbSharedUniforms
  private readonly bossAvatarContainer = new T.Group()

  private bossAvatar: SylviaFullAvatar | null = null
  private bossWalkAction: T.AnimationAction | null = null
  private readonly bossStartSpot = new T.Vector3(ARCHIVE.bossSpot.x + 0.54, ARCHIVE.bossSpot.y, ARCHIVE.bossSpot.z - 1.55)
  private readonly bossEndSpot = new T.Vector3(ARCHIVE.bossSpot.x, ARCHIVE.bossSpot.y, ARCHIVE.bossSpot.z)
  private bossLoading: Promise<void> | null = null
  private bossUpperArmR: T.Bone | null = null
  private bossForearmR: T.Bone | null = null
  private bossHead: T.Bone | null = null
  private bossChest: T.Bone | null = null
  private bossHandR: T.Bone | null = null
  private readonly restUpperArmR = new T.Quaternion()
  private readonly restForearmR = new T.Quaternion()
  private readonly restHead = new T.Quaternion()
  private readonly restChest = new T.Quaternion()

  active = false
  elapsed = 0
  lastDive = 0
  private firedAmbush = false
  private firedShutter = false
  private lastBanner = ''

  private readonly startEye = new T.Vector3()
  private readonly startLook = new T.Vector3()
  private readonly qOrigin = new T.Vector3()
  private readonly lensWorld = new T.Vector3()
  private readonly slotWorld = new T.Vector3()
  private readonly handWorld = new T.Vector3()
  private readonly dropOrigin = new T.Vector3()
  private readonly dropQuat = new T.Quaternion()
  private hasDropped = false

  private readonly dropTarget = new T.Vector3(1.34, ARCHIVE.top + 0.036, 7.26)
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
  private readonly tmpQ = new T.Quaternion()
  private readonly tmpE = new T.Euler()
  private readonly tmpM = new T.Matrix4()

  constructor(absorbParticles: SelfieAbsorbParticles, absorbUniforms: AbsorbSharedUniforms) {
    this.group.name = 'BossAmbush_DirectorRoot'
    this.absorbParticles = absorbParticles
    this.absorbUniforms = absorbUniforms

    // 1) Holographic Blueprint Projection Beam + Floating Blueprint Card above tabletop Polaroid Camera
    const camAnchor = A.polaroidCamera
    this.projBeamMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 }, uGlitch: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uAlpha, uTime, uGlitch;
        varying vec2 vUv;
        void main() {
          float scan = 0.72 + 0.28 * sin(vUv.y * 42.0 - uTime * 9.0);
          float fade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          vec3 cyan = vec3(0.45, 0.94, 1.0);
          vec3 mag = vec3(0.95, 0.28, 0.85);
          vec3 col = mix(cyan, mag, uGlitch);
          float a = fade * scan * uAlpha * 0.42;
          if (a < 0.005) discard;
          gl_FragColor = vec4(col, a);
        }
      `,
    })
    const beam = new T.Mesh(new T.CylinderGeometry(0.28, 0.04, 0.72, 24, 1, true), this.projBeamMat)
    beam.position.set(camAnchor.x, ARCHIVE.top + 0.46, camAnchor.z)
    this.projGroup.add(beam)

    const projTex = makeBlueprintProjTexture()
    this.projCardMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      ...PRESERVE_AO_ADDITIVE_BLEND,
      uniforms: { map: { value: projTex }, uAlpha: { value: 0 }, uGlitch: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        uniform float uAlpha, uGlitch;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(map, vUv);
          vec3 col = mix(c.rgb, vec3(0.92, 0.34, 0.98), uGlitch * 0.85);
          float a = c.a * uAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(col, a);
        }
      `,
    })
    const projCard = new T.Mesh(new T.PlaneGeometry(0.46, 0.46), this.projCardMat)
    projCard.position.set(camAnchor.x - 0.04, ARCHIVE.top + 0.56, camAnchor.z)
    projCard.rotation.y = -0.35
    this.projGroup.add(projCard)
    this.projGroup.visible = false

    // 2) Obsidian-Bordered Dark Polaroid Card (`03 · 暗黑覆写`)
    this.darkPolaroidRt = new T.WebGLRenderTarget(512, 512, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: T.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    })
    this.darkPolaroidRt.texture.colorSpace = T.NoColorSpace

    const pw = 0.27
    const ph = 0.33
    const backing = new T.Mesh(new T.BoxGeometry(pw, ph, 0.0026), makeSolidMat(0x150e24))
    this.darkPolaroidGroup.add(backing)
    const capTex = makeDarkPolaroidCaption()
    this.darkPolaroidMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: {
        uShot: { value: this.darkPolaroidRt.texture },
        uCap: { value: capTex },
        uTime: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uShot, uCap;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec3 border = vec3(0.095, 0.068, 0.165);
          float edge = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0;
          border += vec3(0.58, 0.25, 0.92) * smoothstep(0.92, 1.0, edge) * 0.55;
          float left = 0.072, right = 0.928, bottom = 0.215, top = 0.932;
          vec3 col = border;
          if (vUv.x >= left && vUv.x <= right && vUv.y >= bottom && vUv.y <= top) {
            vec2 st = vec2((vUv.x - left) / (right - left), (vUv.y - bottom) / (top - bottom));
            vec3 shot = texture2D(uShot, st).rgb;
            // Subtle dark-obsidian violet tint & CRT glitch scanline
            float lum = dot(shot, vec3(0.299, 0.587, 0.114));
            vec3 darkTint = mix(shot, vec3(lum * 0.65, lum * 0.45, lum * 0.92) + vec3(0.06, 0.02, 0.14), 0.36);
            float scan = 0.92 + 0.08 * sin(st.y * 160.0 + uTime * 10.0);
            col = darkTint * scan;
          } else if (vUv.y < bottom) {
            vec2 luv = vec2(vUv.x, clamp(vUv.y / bottom, 0.0, 1.0));
            vec4 cap = texture2D(uCap, luv);
            col = mix(col, cap.rgb, cap.a);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
    const front = new T.Mesh(new T.PlaneGeometry(pw, ph), this.darkPolaroidMat)
    front.position.z = 0.0016
    this.darkPolaroidGroup.add(front)
    this.darkPolaroidGroup.visible = false
    this.darkPolaroidGroup.renderOrder = 20

    this.bossAvatarContainer.visible = false
    this.bossCam.group.visible = false
    this.group.add(this.projGroup, this.bossAvatarContainer, this.bossCam.group, this.darkPolaroidGroup)
  }

  /** Lazily preloads 1.72 m Dark Sylvia (`sylvia-full-low.glb` + `bossDark` NPR material) so finale starts with zero hitch. */
  ensureBossLoaded(
    modelUrl: string,
    tide: SylviaTideLighting,
    aoActive: number,
  ): Promise<void> {
    if (this.bossAvatar) return Promise.resolve()
    if (this.bossLoading) return this.bossLoading
    this.bossLoading = loadSylviaFull(modelUrl, tide)
      .then((av) => {
        this.bossAvatar = av
        av.root.scale.setScalar(resolveSylviaFullScale(1.72))
        av.root.position.set(0, 0, 0)
        av.root.updateMatrixWorld(true)
        const box = new T.Box3().setFromObject(av.root)
        av.root.position.y = -box.min.y
        av.uniforms.bossDark.value = 0.96
        av.uniforms.bossReveal.value = 0.08
        av.uniforms.bossGlitch.value = 0.48
        av.uniforms.uAoEnabled.value = aoActive
        av.face({ serious: 0.92, lookX: 0, lookZ: -0.25 })
        av.mixer.stopAllAction()
        const walkClip = av.clips.find((c) => c.name === 'Walk_Test' || /walk/i.test(c.name))
        if (walkClip) {
          const act = av.mixer.clipAction(walkClip)
          act.setLoop(T.LoopRepeat, Infinity)
          act.setEffectiveTimeScale(0.92)
          this.bossWalkAction = act
        }

        av.root.traverse((obj) => {
          if (!(obj instanceof T.Bone)) return
          const key = obj.name.replaceAll('.', '')
          if (key === 'UpperArmR') { this.bossUpperArmR = obj; this.restUpperArmR.copy(obj.quaternion) }
          else if (key === 'ForearmR') { this.bossForearmR = obj; this.restForearmR.copy(obj.quaternion) }
          else if (key === 'HandR') { this.bossHandR = obj }
          else if (key === 'Head') { this.bossHead = obj; this.restHead.copy(obj.quaternion) }
          else if (key === 'Chest') { this.bossChest = obj; this.restChest.copy(obj.quaternion) }
        })

        this.bossAvatarContainer.position.set(ARCHIVE.bossSpot.x, ARCHIVE.bossSpot.y, ARCHIVE.bossSpot.z)
        this.bossAvatarContainer.rotation.set(0, -0.14, 0)
        this.bossAvatarContainer.add(av.root)
      })
      .catch((err) => {
        console.error('Failed to load Dark Sylvia Boss avatar:', err)
      })
      .finally(() => {
        this.bossLoading = null
      })
    return this.bossLoading
  }

  start(qPos: T.Vector3, curEye: T.Vector3, curLook: T.Vector3): void {
    this.active = true
    this.elapsed = 0
    this.lastDive = 0
    this.firedAmbush = false
    this.firedShutter = false
    this.hasDropped = false
    this.lastBanner = ''
    this.qOrigin.copy(qPos)
    this.startEye.copy(curEye)
    this.startLook.copy(curLook)
    this.projGroup.visible = true
    this.bossAvatarContainer.visible = false
    this.bossCam.group.visible = false
    this.darkPolaroidGroup.visible = false
    this.absorbUniforms.uAbsorb.value = 0
  }

  private poseBoss(walkProgress: number, raise: number, dt: number, clock: number): void {
    if (!this.bossAvatar) return
    this.bossAvatar.uniforms.bossTime.value = clock
    this.bossAvatar.uniforms.bossGlitch.value = 0.36 + 0.38 * raise + 0.10 * (1 - walkProgress) + 0.08 * Math.sin(clock * 8)

    // Stride smoothly out of the living-room shadows toward the desk edge
    const walkWeight = walkProgress > 0.001 && walkProgress < 0.995 ? Math.sin(walkProgress * PI) : 0
    this.bossAvatarContainer.position.lerpVectors(this.bossStartSpot, this.bossEndSpot, walkProgress)
    const walkYaw = Math.atan2(this.bossEndSpot.x - this.bossStartSpot.x, this.bossEndSpot.z - this.bossStartSpot.z)
    this.bossAvatarContainer.rotation.set(0, lerp(walkYaw, -0.14, smooth(0.72, 1.0, walkProgress)), 0)
    if (this.bossWalkAction) {
      if (walkWeight > 0.02) {
        if (!this.bossWalkAction.isRunning()) this.bossWalkAction.reset().play()
        this.bossWalkAction.setEffectiveWeight(clamp(walkWeight * 1.35, 0, 1))
        this.bossAvatar.mixer.update(dt)
      } else if (this.bossWalkAction.isRunning()) {
        this.bossWalkAction.stop()
        this.bossAvatar.mixer.update(0)
      }
    } else if (walkWeight > 0.02) {
      this.bossAvatarContainer.position.y += Math.abs(Math.sin(clock * 6.4)) * 0.024 * walkWeight
    }

    if (this.bossChest) {
      this.tmpE.set(0.22 * raise, 0, 0, 'XYZ')
      this.tmpQ.setFromEuler(this.tmpE)
      this.bossChest.quaternion.copy(this.restChest).multiply(this.tmpQ)
    }
    if (this.bossHead) {
      this.tmpE.set(0.32 * raise, -0.08 * raise, 0.04 * Math.sin(clock * 1.8), 'XYZ')
      this.tmpQ.setFromEuler(this.tmpE)
      this.bossHead.quaternion.copy(this.restHead).multiply(this.tmpQ)
    }
    if (this.bossUpperArmR) {
      // Lift right arm forward & slightly inward over the tabletop edge
      this.tmpE.set(-0.95 * raise, 0.18 * raise, 0.36 * raise, 'XYZ')
      this.tmpQ.setFromEuler(this.tmpE)
      this.bossUpperArmR.quaternion.copy(this.restUpperArmR).multiply(this.tmpQ)
    }
    if (this.bossForearmR) {
      this.tmpE.set(-0.62 * raise, 0.25 * raise, 0, 'XYZ')
      this.tmpQ.setFromEuler(this.tmpE)
      this.bossForearmR.quaternion.copy(this.restForearmR).multiply(this.tmpQ)
    }
    this.bossAvatarContainer.updateMatrixWorld(true)

    // Place Obsidian Boss Camera cleanly at her raised right hand aimed directly down at Q-Sylvia
    // offset slightly to her right so her obsidian-violet face & eyes remain 100% unobstructed!
    if (this.bossHandR) {
      this.bossHandR.getWorldPosition(this.handWorld)
    } else {
      this.handWorld.set(ARCHIVE.bossSpot.x - 0.24, 1.32, ARCHIVE.bossSpot.z + 0.38)
    }
    this.handWorld.x -= 0.06
    this.handWorld.y += 0.04
    this.handWorld.z += 0.14
    this.bossCam.group.position.copy(this.handWorld)
    const aimTarget = new T.Vector3(this.qOrigin.x, this.qOrigin.y + 0.09, this.qOrigin.z)
    this.tmpM.lookAt(aimTarget, this.handWorld, new T.Vector3(0, 1, 0))
    this.bossCam.group.quaternion.setFromRotationMatrix(this.tmpM)
    this.bossCam.group.updateMatrixWorld(true)
    this.lensWorld.copy(this.bossCam.lensLocal).applyMatrix4(this.bossCam.group.matrixWorld)
    this.slotWorld.copy(this.bossCam.slotLocal).applyMatrix4(this.bossCam.group.matrixWorld)
  }

  private captureDarkPolaroid(renderer: T.WebGLRenderer, scene: T.Scene, sylviaQ: T.Group): void {
    const prevVis = this.darkPolaroidGroup.visible
    const prevCamVis = this.bossCam.group.visible
    const prevPartVis = this.absorbParticles.points.visible
    const prevAbsorb = this.absorbUniforms.uAbsorb.value
    const prevAo = this.absorbUniforms.uAoEnabled.value

    this.darkPolaroidGroup.visible = false
    this.bossCam.group.visible = false
    this.absorbParticles.points.visible = false
    this.absorbUniforms.uAbsorb.value = 0
    this.absorbUniforms.uAoEnabled.value = 0
    sylviaQ.visible = true

    // Capture a dramatic high-angle shot from Dark Sylvia's camera looking down at tiny Q-Sylvia!
    const qCenter = new T.Vector3(this.qOrigin.x, this.qOrigin.y + 0.085, this.qOrigin.z)
    const dir = new T.Vector3().subVectors(this.lensWorld, qCenter).normalize()
    this.lensCam.position.copy(qCenter).addScaledVector(dir, 0.36)
    this.lensCam.up.set(0, 1, 0)
    this.lensCam.lookAt(qCenter)
    this.lensCam.updateProjectionMatrix()
    this.lensCam.updateMatrixWorld(true)

    const prevRt = renderer.getRenderTarget()
    renderer.setRenderTarget(this.darkPolaroidRt)
    renderer.clear(true, true, false)
    renderer.render(scene, this.lensCam)
    renderer.setRenderTarget(prevRt)

    this.absorbUniforms.uAbsorb.value = prevAbsorb
    this.absorbUniforms.uAoEnabled.value = prevAo
    this.darkPolaroidGroup.visible = prevVis
    this.bossCam.group.visible = prevCamVis
    this.absorbParticles.points.visible = prevPartVis
  }

  step(
    dt: number,
    clock: number,
    camWorldPos: T.Vector3,
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    sylviaQ: T.Group,
    contactShadow: T.Object3D | null,
    callbacks: BossAmbushCallbacks,
  ): BossAmbushFrame | null {
    if (!this.active) return null

    this.elapsed += dt
    const st = evaluateBossAmbushFrame(this.elapsed)
    this.lastDive = st.diveProgress

    if (st.label !== this.lastBanner) {
      this.lastBanner = st.label
      callbacks.onBanner(st.label)
    }

    // Beat 1: Holographic Blueprint Projection
    this.projGroup.visible = st.projAlpha > 0.01
    if (this.projGroup.visible) {
      this.projBeamMat.uniforms.uAlpha!.value = st.projAlpha
      this.projBeamMat.uniforms.uTime!.value = clock
      this.projBeamMat.uniforms.uGlitch!.value = st.glitchFlash
      this.projCardMat.uniforms.uAlpha!.value = st.projAlpha
      this.projCardMat.uniforms.uGlitch!.value = st.glitchFlash
    }

    // Beat 2: Towering 1.72 m Dark Sylvia emerges at the tabletop edge raising the Obsidian Camera
    if (!this.firedAmbush && st.t >= BOSS_AMBUSH_TIMELINE.glitchAt) {
      this.firedAmbush = true
      callbacks.onAmbushAppear()
    }
    const showBoss = st.bossAlpha > 0.01
    this.bossAvatarContainer.visible = showBoss
    this.bossCam.group.visible = showBoss && st.raiseWeight > 0.05
    if (showBoss) {
      this.poseBoss(st.walkProgress, st.raiseWeight, dt, clock)
      this.bossCam.flashMat.uniforms.uAlpha!.value = st.shutterFlash
      this.bossCam.flashBloom.lookAt(camWorldPos)
      // Q-Sylvia turns sharply toward towering Dark Sylvia in shock
      const shockYaw = Math.atan2(this.bossAvatarContainer.position.x - this.qOrigin.x, this.bossAvatarContainer.position.z - this.qOrigin.z)
      sylviaQ.rotation.y = lerp(sylviaQ.rotation.y, shockYaw, 1 - Math.exp(-dt * 12))
    }

    // Beat 3: Shutter flash captures Q-Sylvia into Obsidian Polaroid & dissolves her upward into Boss lens!
    if (!this.firedShutter && st.t >= BOSS_AMBUSH_TIMELINE.shutterAt) {
      this.firedShutter = true
      this.captureDarkPolaroid(renderer, scene, sylviaQ)
      callbacks.onBossShutter()
    }

    this.absorbUniforms.uTime.value = clock
    this.absorbUniforms.uAbsorb.value = st.absorbProgress
    this.absorbUniforms.uLensPos.value.copy(this.lensWorld)
    this.absorbUniforms.uActorCenter.value.set(this.qOrigin.x, this.qOrigin.y + 0.092, this.qOrigin.z)

    sylviaQ.visible = st.absorbProgress < 0.995
    if (contactShadow) contactShadow.visible = st.absorbProgress < 0.92
    this.absorbParticles.update(clock, st.absorbProgress, this.qOrigin, sylviaQ.rotation.y, this.lensWorld)

    // Obsidian Polaroid ejects from Dark Sylvia's camera and flutters down onto the oak tabletop
    this.darkPolaroidMat.uniforms.uTime!.value = clock
    if (st.ejectProgress > 0.01 || st.dropProgress > 0.01) {
      this.darkPolaroidGroup.visible = true
      const flatQuat = new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, 0.16, 0, 'YXZ'))
      if (st.dropProgress <= 0.001) {
        const up = new T.Vector3(0, 1, 0).applyQuaternion(this.bossCam.group.quaternion)
        this.darkPolaroidGroup.position.copy(this.slotWorld).addScaledVector(up, st.ejectProgress * 0.14)
        this.darkPolaroidGroup.quaternion.copy(this.bossCam.group.quaternion)
        this.darkPolaroidGroup.scale.setScalar(0.55 + 0.25 * st.ejectProgress)
        this.dropOrigin.copy(this.darkPolaroidGroup.position)
        this.dropQuat.copy(this.darkPolaroidGroup.quaternion)
        this.hasDropped = true
      } else {
        if (!this.hasDropped) {
          this.dropOrigin.copy(this.slotWorld)
          this.dropQuat.copy(this.bossCam.group.quaternion)
          this.hasDropped = true
        }
        const e = st.dropProgress * st.dropProgress * (3 - 2 * st.dropProgress)
        this.darkPolaroidGroup.position.lerpVectors(this.dropOrigin, this.dropTarget, e)
        this.darkPolaroidGroup.position.y += Math.sin(st.dropProgress * PI) * 0.12
        this.darkPolaroidGroup.quaternion.slerpQuaternions(this.dropQuat, flatQuat, e)
        this.darkPolaroidGroup.scale.setScalar(lerp(0.8, 1.0, e))
      }
    }

    if (st.done) {
      this.finish(sylviaQ, contactShadow, callbacks)
    }
    return st
  }

  skip(sylviaQ: T.Group, contactShadow: T.Object3D | null, callbacks: BossAmbushCallbacks): void {
    if (!this.active) return
    this.finish(sylviaQ, contactShadow, callbacks)
  }

  private finish(sylviaQ: T.Group, contactShadow: T.Object3D | null, callbacks: BossAmbushCallbacks): void {
    this.active = false
    this.lastDive = 1
    this.projGroup.visible = false
    this.bossAvatarContainer.visible = false
    this.bossCam.group.visible = false
    this.absorbParticles.points.visible = false
    this.absorbUniforms.uAbsorb.value = 0
    sylviaQ.visible = true
    if (contactShadow) contactShadow.visible = true
    callbacks.onBanner('')
    callbacks.onComplete()
  }

  evaluateCamera(fovDeg: number, aspect: number, outEye: T.Vector3, outLook: T.Vector3): void {
    const t = this.elapsed
    const TL = BOSS_AMBUSH_TIMELINE
    const qx = this.qOrigin.x
    const qy = this.qOrigin.y
    const qz = this.qOrigin.z

    // Beat 1: Blueprint holographic projection beside tabletop Polaroid camera (clear left-front angle)
    this.k1Eye.set(1.06, 1.34, 7.62)
    this.k1Look.set(A.polaroidCamera.x - 0.12, qy + 0.36, A.polaroidCamera.z)

    // Beat 2: Unobstructed tabletop-left angle clear of watchStand (x=1.60,z=7.64),
    // framing tiny 18 cm Q-Sylvia in foreground + towering 1.72 m Dark Sylvia & Obsidian Camera looming above!
    this.k2Eye.set(0.92, 1.18, 7.36)
    this.k2Look.set(ARCHIVE.bossSpot.x - 0.06, 1.36, ARCHIVE.bossSpot.z + 0.18)

    // Beat 3a: Tight lens-threat & upward particle absorption angle keeping both Q-Sylvia & Boss Camera unobstructed
    this.k3Eye.set(0.86, 1.24, 7.42)
    this.k3Look.set(lerp(qx, ARCHIVE.bossSpot.x, 0.45), 1.18, lerp(qz, ARCHIVE.bossSpot.z, 0.45))

    // Beat 3b: Tracking the fallen Obsidian Polaroid card onto the tabletop
    this.k4Eye.set(this.dropTarget.x - 0.06, this.dropTarget.y + 0.78, this.dropTarget.z + 0.46)
    this.k4Look.copy(this.dropTarget)

    // Beat 4: Exact overhead dive straight into the Obsidian Polaroid
    const halfTan = Math.tan((fovDeg * PI) / 360)
    const fitDist = Math.max(0.30 / (2 * halfTan), 0.24 / (2 * halfTan * Math.max(0.5, aspect))) * 0.85
    this.k5Eye.set(this.dropTarget.x, this.dropTarget.y + fitDist, this.dropTarget.z + 0.004)
    this.k5Look.copy(this.dropTarget)

    if (t < TL.glitchAt) {
      const u = smooth(0, 0.85, t)
      outEye.lerpVectors(this.startEye, this.k1Eye, u)
      outLook.lerpVectors(this.startLook, this.k1Look, u)
      return
    }
    if (t < TL.shutterAt) {
      const u = smooth(TL.glitchAt, TL.aimReady, t)
      const wp = smooth(TL.bossAppear, TL.bossArrive, t)
      outEye.lerpVectors(this.k1Eye, this.k2Eye, u)
      const liveLookX = lerp(this.bossStartSpot.x, ARCHIVE.bossSpot.x - 0.06, wp)
      const liveLookZ = lerp(this.bossStartSpot.z + 0.15, ARCHIVE.bossSpot.z + 0.18, wp)
      outLook.set(
        lerp(this.k1Look.x, liveLookX, smooth(TL.glitchAt, TL.bossAppear + 0.55, t)),
        lerp(this.k1Look.y, 1.36, u),
        lerp(this.k1Look.z, liveLookZ, smooth(TL.glitchAt, TL.bossAppear + 0.55, t)),
      )
      return
    }
    if (t < TL.dropStart) {
      const u = smooth(TL.shutterAt, TL.dropStart, t)
      outEye.lerpVectors(this.k2Eye, this.k3Eye, u)
      outLook.lerpVectors(this.k2Look, this.k3Look, u)
      return
    }
    if (t < TL.diveStart) {
      const u = smooth(TL.dropStart, TL.diveStart, t)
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
    this.firedAmbush = false
    this.firedShutter = false
    this.hasDropped = false
    this.lastBanner = ''
    this.projGroup.visible = false
    this.bossAvatarContainer.visible = false
    this.bossCam.group.visible = false
    this.darkPolaroidGroup.visible = false
    this.absorbUniforms.uAbsorb.value = 0
  }

  dispose(): void {
    this.darkPolaroidRt.dispose()
    ;(this.darkPolaroidMat.uniforms.uCap!.value as T.Texture).dispose()
    this.darkPolaroidMat.dispose()
    ;(this.projCardMat.uniforms.map!.value as T.Texture).dispose()
    this.projCardMat.dispose()
    this.projBeamMat.dispose()
    this.bossAvatar?.dispose()
    this.bossAvatar = null
  }
}
