import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Builder } from '../../../experiments/modern-room/forms.ts'
import { BARK, LIP, BRASS, TEAL, GUIDE, INSET, LEAF, CRYSTAL, SHINE } from '../../../experiments/modern-room/roomLight.ts'
import { PRESERVE_AO_NORMAL_BLEND } from '../../world3d/gpu-ao.ts'
import { ARCHIVE, TABLETOP_ANCHORS as A } from '../../world3d/tabletop-anchors.ts'
import type { DeskWorld } from './desk.ts'
import { SLOTS, type Slot } from './progress.ts'

const PI = Math.PI
const { pad, wall, shelf, rail, top, watchStand, lift, eraser: eraserAnchor } = ARCHIVE
const PRINTER_NODE = new T.Vector3(-2.55, 1.56, 4.65)
const SHELF_NODE = new T.Vector3(shelf.x, shelf.y + 0.16, shelf.z)

// Same finish indices and shader as the merged apartment. Static cabinet,
// tracks, book-stack watch pedestal, lift bracket and frame batch once.
export function furniture(paint: T.Material) {
  const b = new Builder()
  const round = (finish: number, x: number, y: number, z: number, w: number, h: number, d: number, tone = 0) =>
    b.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(0.012, h / 3)), finish, x, y, z, tone)

  // Archive cabinet below the north corkboard.
  round(BARK, -0.11, 0.433, 4.609, 2.42, 0.70, 0.785, 0.08)
  round(BARK, -0.11, top - 0.023, 4.635, 2.48, 0.046, 0.85, 0.25)
  b.box(BRASS, -0.11, top - 0.038, 5.059, 2.45, 0.006, 0.004, 0.28)
  for (const dx of [-1.235, 1.015]) {
    for (const dz of [4.29, 4.91]) b.disk(GUIDE, dx, 0.052, dz, 0.043, 0.105)
  }
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      const x = -1.005 + i * 0.595, y = 0.212 + j * 0.218
      round(i % 2 ? BARK : TEAL, x, y, 5.002, 0.574, 0.204, 0.041, i % 2 ? 0.22 : -0.12)
      b.box(BRASS, x, y, 5.027, 0.141, 0.073, 0.012, 0.19)
      b.box(LIP, x, y + 0.005, 5.035, 0.118, 0.041, 0.004, 0.3)
      b.box(BRASS, x, y - 0.027, 5.044, 0.09, 0.011, 0.031, 0.32)
    }
  }

  // Elevated hardcover book-stack pedestal on the right desk for the Watch.
  // Book tiers sum to 0.329 m (top 1.156 m); stepped brass display tray crowns it cleanly
  // at 1.156..1.168 m (+34.1 cm above desk -> 12.3 cm above floor single-jump peak, Spring stairs mandatory!).
  const tiers = [
    { finish: BARK,  h: 0.090, w: watchStand.w + 0.04, d: watchStand.d + 0.04, tone: 0.08 },
    { finish: TEAL,  h: 0.086, w: watchStand.w + 0.02, d: watchStand.d + 0.02, tone: -0.06 },
    { finish: LIP,   h: 0.080, w: watchStand.w,        d: watchStand.d,        tone: 0.24 },
    { finish: BARK,  h: 0.073, w: watchStand.w - 0.01, d: watchStand.d - 0.01, tone: 0.20 },
  ]
  let stackY = top
  for (const tier of tiers) {
    round(tier.finish, watchStand.x, stackY + tier.h / 2, watchStand.z, tier.w, tier.h, tier.d, tier.tone)
    b.box(BRASS, watchStand.x, stackY + tier.h * 0.5, watchStand.z + tier.d / 2 + 0.002, tier.w - 0.04, 0.008, 0.004, 0.34)
    stackY += tier.h
  }
  // Stepped brass display tray sitting strictly above stackY (1.156 -> 1.168 m).
  const trayH = watchStand.y - stackY
  round(BRASS, watchStand.x, stackY + trayH / 2, watchStand.z, watchStand.w - 0.08, trayH, watchStand.d - 0.08, 0.34)

  // Compact blue output pad directly below the wall frame (strictly stacked, zero coplanar faces).
  round(GUIDE, pad.x, pad.y - 0.021, pad.z, pad.w, 0.030, pad.d, -0.18)
  round(BRASS, pad.x, pad.y - 0.004, pad.z, pad.w - 0.014, 0.004, pad.d - 0.014, 0.4)
  round(TEAL, pad.x, pad.y - 0.001, pad.z, pad.w - 0.024, 0.002, pad.d - 0.024, -0.1)
  for (const s of [-1, 1]) {
    b.box(CRYSTAL, pad.x + s * 0.225, pad.y + 0.002, pad.z, 0.007, 0.0016, 0.336, 1.2)
    b.box(CRYSTAL, pad.x, pad.y + 0.002, pad.z + s * 0.169, 0.455, 0.0016, 0.008, 1.2)
    b.stem(BRASS, [pad.x + s * 0.22, top, 4.345], [pad.x + s * 0.22, 1.02, 4.238], 0.009, 0.009)
  }
  round(GUIDE, pad.x, 0.938, 4.33, 0.505, 0.044, 0.081, -0.18)
  b.box(CRYSTAL, pad.x, 0.937, 4.371, 0.38, 0.009, 0.006, 1.45)

  // Brass wall hanger bracket holding the gold-rimmed autumn lift paper at y = 1.416 m.
  for (const s of [-1, 1]) {
    const bx = lift.x + s * 0.115
    b.stem(BRASS, [bx, lift.peak + 0.028, 4.225], [bx, lift.peak + 0.016, lift.z - 0.12], 0.008, 0.008, 0.35)
    round(BRASS, bx, lift.peak + 0.022, lift.z - 0.125, 0.036, 0.028, 0.036, 0.38)
  }
  b.box(BRASS, lift.x, lift.peak + 0.025, 4.23, 0.29, 0.032, 0.018, 0.24)

  // Slotted brass rails with latches aligned to the two magnetic heights.
  for (const m of ARCHIVE.metal) {
    for (const s of [-1, 1]) {
      const x = m.x + s * 0.122
      b.box(GUIDE, x, 1.31, 4.239, 0.035, 0.955, 0.04, -0.16)
      b.box(BRASS, x, 1.31, 4.265, 0.012, 0.952, 0.015, 0.32)
      for (const y of [0.893, m.levels[2], 1.765]) {
        b.box(BRASS, x, y, 4.268, 0.052, 0.036, 0.036, 0.22)
        b.oval(SHINE, x, y, 4.288, 0.008, 0.008, 0.006, 1.3, 8, 4)
      }
    }
  }

  // High blueprint tray and its brass brackets.
  round(BARK, shelf.x, shelf.y - 0.026, shelf.z - 0.067, shelf.w, 0.052, shelf.d + 0.135, 0.15)
  b.box(BRASS, shelf.x, shelf.y - 0.013, shelf.z + shelf.d / 2, shelf.w, 0.009, 0.005, 0.45)
  for (const s of [-1, 1]) {
    const x = shelf.x + s * 0.14
    b.stem(BRASS, [x, shelf.y - 0.264, 4.217], [x, shelf.y - 0.053, 4.704], 0.012, 0.012, 0.37)
    b.box(BRASS, x, shelf.y - 0.13, 4.224, 0.034, 0.26, 0.023, 0.18)
  }

  // Target brass wall frame (starts empty under Option B until camera selfie mounts the photo).
  for (const s of [-1, 1]) {
    b.box(BRASS, wall.x + s * (wall.w / 2 + 0.018), wall.y, 4.221, 0.012, wall.h + 0.047, 0.011, 0.26)
    b.box(BRASS, wall.x, wall.y + s * (wall.h / 2 + 0.016), 4.221, wall.w + 0.043, 0.012, 0.011, 0.26)
    round(BRASS, wall.x + s * 0.354, wall.y + wall.h / 2, 4.245, 0.06, 0.07, 0.018, 0.2)
    b.oval(LEAF, wall.x + s * 0.354, wall.y + wall.h / 2, 4.26, 0.015, 0.015, 0.012, -0.74)
  }

  // Desk magnet docking rail.
  const railTop = 0.869
  round(GUIDE, rail.slot_b.x, (top + railTop) / 2, rail.slot_b.z, 0.949, railTop - top, 0.144, -0.18)
  for (const z of [6.983, 7.115]) b.box(BRASS, 0.18, 0.87, z, 0.935, 0.006, 0.008, 0.36)
  return b.build(paint)
}

function metal(paint: T.Material, index: number) {
  const m = ARCHIVE.metal[index]!
  const b = new Builder()
  const w = m.w, d = m.d
  b.add(new RoundedBoxGeometry(w, 0.023, d, 1, 0.004), index ? TEAL : INSET, 0, -0.012, 0, 0.25)
  b.box(BRASS, 0, -0.012, d / 2, w - 0.014, 0.011, 0.006, 0.45)
  b.box(TEAL, 0, -0.014, -d / 2 - 0.056, w - 0.08, 0.019, 0.129, -0.07)
  for (const s of [-1, 1]) {
    b.box(BRASS, s * 0.122, 0.012, 4.29 - m.z, 0.064, 0.063, 0.046, 0.15)
    b.box(CRYSTAL, s * (w / 2 - 0.012), 0.0002, 0, 0.006, 0.002, d - 0.035, 1.03)
  }
  if (!index) {
    for (let i = 0; i <= 30; i++) {
      const length = i % 5 ? 0.022 : 0.053
      b.box(GUIDE, -0.1575 + i * 0.0105, 0.0004, d / 2 - length / 2 - 0.008, i % 5 ? 0.0019 : 0.0034, 0.001, length, -0.2)
    }
    b.disk(GUIDE, 0.12, 0, -0.144, 0.019, 0.003, 0.019, -0.1, 16)
    b.disk(BRASS, 0.12, 0.002, -0.144, 0.011, 0.003, 0.011, 0.4, 16)
  } else {
    b.box(GUIDE, 0, 0.026, -0.18, w - 0.016, 0.065, 0.046, -0.12)
    const pts = [[-0.12, 0.04], [-0.126, 0.088], [-0.054, 0.154], [0, 0.167], [0.054, 0.154], [0.126, 0.088], [0.12, 0.04]]
    const curve = new T.CatmullRomCurve3(pts.map(([x, y]) => new T.Vector3(x!, y!, -0.177 - y! * 0.35)))
    b.add(new T.TubeGeometry(curve, 24, 0.009, 8), LIP, 0, 0, 0, 0.37)
    b.add(new T.TorusGeometry(0.089, 0.003, 6, 42).rotateX(PI / 2), BRASS, 0, 0.002, 0, 0.24)
  }
  const mesh = b.build(paint)
  mesh.position.set(m.x, m.levels[0], m.z)
  return mesh
}

function art(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 4
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: { map: { value: texture }, opacity: { value: 1 } },
    vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D map;uniform float opacity;varying vec2 st;void main(){vec4 c=texture2D(map,st);gl_FragColor=vec4(c.rgb,c.a*opacity);}',
  })
  return { ctx, texture, mat }
}

export function blueprint() {
  const { ctx: c, mat } = art(384, 512)
  const fill = c.createLinearGradient(0, 0, 320, 512)
  fill.addColorStop(0, '#1575aa')
  fill.addColorStop(1, '#122859')
  c.fillStyle = fill
  c.beginPath()
  c.roundRect(4, 5, 376, 501, 20)
  c.fill()
  c.lineWidth = 7
  c.strokeStyle = '#fff2bf'
  c.stroke()
  c.strokeStyle = '#a0fbff'
  c.lineWidth = 2
  c.strokeRect(21, 22, 342, 465)
  c.strokeStyle = '#94c8ff4d'
  for (let i = 0; i < 20; i++) {
    c.fillStyle = c.strokeStyle
    c.fillRect(24, 24 + i * 23, 336, 1.6)
    if (i < 15) c.fillRect(24 + i * 23, 24, 1.6, 459)
  }
  c.translate(192, 218)
  for (const r of [87, 117, 135]) {
    c.beginPath()
    c.arc(0, 0, r, 0, 2 * PI)
    c.strokeStyle = r === 117 ? '#fff1a1' : '#83dbff'
    c.lineWidth = r === 117 ? 6 : 3
    c.stroke()
  }
  for (let i = 0; i < 36; i++) {
    c.fillStyle = '#fffad9'
    c.fillRect(-2, -144, 4, i % 3 ? 9 : 22)
    c.rotate(PI / 18)
  }
  c.fillStyle = '#fff1b8'
  c.fill(new Path2D('M0 -102 L21 -24 80 0 21 24 0 102 -21 24 -80 0 -21 -24Z'))
  c.fillStyle = '#99f7ff'
  c.fill(new Path2D('M0 -60 L10 0 0 60 -10 0Z'))
  c.font = 'bold 45px Georgia'
  c.textAlign = 'center'
  c.fillStyle = '#fff3c7'
  c.fillText('II   ·   02 17', 0, 225)
  const page = new T.Mesh(new T.PlaneGeometry(0.175, 0.235), mat)
  page.position.set(shelf.x, shelf.y + 0.205, shelf.z - 0.018)
  return page
}

// Empty viewfinder frame shown inside the corkboard brass frame before Option B selfie mounts the photo.
function buildEmptyFrameOverlay() {
  const { ctx: c, mat } = art(512, 336)
  c.fillStyle = 'rgba(13, 31, 50, 0.42)'
  c.fillRect(10, 10, 492, 316)
  c.strokeStyle = 'rgba(255, 226, 152, 0.88)'
  c.lineWidth = 4
  c.setLineDash([14, 10])
  c.strokeRect(22, 22, 468, 292)
  c.setLineDash([])
  // Corner viewfinder L-brackets.
  c.strokeStyle = '#98f5ff'
  c.lineWidth = 5
  const padXY = 42, arm = 36
  for (const [cx, cy, sx, sy] of [
    [padXY, padXY, 1, 1],
    [512 - padXY, padXY, -1, 1],
    [padXY, 336 - padXY, 1, -1],
    [512 - padXY, 336 - padXY, -1, -1],
  ] as const) {
    c.beginPath()
    c.moveTo(cx + sx * arm, cy)
    c.lineTo(cx, cy)
    c.lineTo(cx, cy + sy * arm)
    c.stroke()
  }
  // Minimal camera silhouette & label shifted slightly right so the adjacent
  // high-clipped lift paper never overlaps the caption from the cabinet view.
  c.strokeStyle = '#ffeab0'
  c.lineWidth = 4
  c.beginPath()
  c.roundRect(244, 114, 80, 56, 10)
  c.stroke()
  c.beginPath()
  c.arc(284, 142, 16, 0, PI * 2)
  c.stroke()
  c.fillStyle = '#fff5d8'
  c.font = 'bold 26px "Microsoft YaHei", sans-serif'
  c.textAlign = 'center'
  c.fillText('空画框 · 靠近拍照入画', 284, 224)
  c.fillStyle = '#a4eef9'
  c.font = '20px "Microsoft YaHei", sans-serif'
  c.fillText('回声钟塔入口槽位', 284, 260)
  const mesh = new T.Mesh(new T.PlaneGeometry(wall.w - 0.04, wall.h - 0.04), mat)
  mesh.position.set(wall.x, wall.y, wall.z + 0.008)
  return { mesh, mat }
}

// Northwest giant 3D printer status plaque (missing blueprint -> bring to camera -> ambushed).
function buildPrinterBeacon() {
  const { ctx, texture, mat } = art(384, 160)
  const draw = (mode: 'missing' | 'taken' | 'hijacked') => {
    ctx.clearRect(0, 0, 384, 160)
    ctx.fillStyle = mode === 'hijacked'
      ? 'rgba(42, 16, 56, 0.92)'
      : mode === 'taken'
        ? 'rgba(12, 54, 72, 0.90)'
        : 'rgba(42, 26, 20, 0.88)'
    ctx.beginPath()
    ctx.roundRect(8, 8, 368, 144, 18)
    ctx.fill()
    ctx.strokeStyle = mode === 'hijacked' ? '#c86cff' : mode === 'taken' ? '#8ef5ff' : '#ffcf77'
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.fillStyle = mode === 'hijacked' ? '#f2b8ff' : mode === 'taken' ? '#9df7ff' : '#ffe3a3'
    ctx.font = 'bold 32px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(
      mode === 'hijacked' ? '信号已被暗黑覆写' : mode === 'taken' ? '蓝图已取 · 待投射' : '大型打印机 · 缺蓝图',
      192,
      74,
    )
    ctx.fillStyle = mode === 'hijacked' ? '#e8c4ff' : mode === 'taken' ? '#dffeff' : '#f8d2a0'
    ctx.font = '21px "Microsoft YaHei", sans-serif'
    ctx.fillText(
      mode === 'hijacked' ? '第三关 · 暗黑领域开启中' : mode === 'taken' ? '回到桌面相机前投射蓝图' : '需要软木板高处的 II 号蓝图',
      192,
      118,
    )
    texture.needsUpdate = true
  }
  draw('missing')
  const mesh = new T.Mesh(new T.PlaneGeometry(0.68, 0.28), mat)
  mesh.position.set(PRINTER_NODE.x + 0.06, PRINTER_NODE.y + 0.28, PRINTER_NODE.z + 0.42)
  mesh.rotation.y = 0.28
  return { mesh, mat, draw }
}

// Cyan-gold energy arc linking the high blueprint shelf to the northwest giant 3D printer on completion.
function buildPrinterLinkArc() {
  const mid = SHELF_NODE.clone().lerp(PRINTER_NODE, 0.5)
  mid.y += 0.34
  mid.z += 0.24
  const curve = new T.QuadraticBezierCurve3(SHELF_NODE, mid, PRINTER_NODE)
  const geo = new T.TubeGeometry(curve, 36, 0.014, 8, false)
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: { clock: { value: 0 }, reveal: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      varying vec2 vUv;
      uniform float clock, reveal;
      void main() {
        if (vUv.x > reveal || reveal <= 0.01) discard;
        float pulse = 0.65 + 0.35 * sin(vUv.x * 28.0 - clock * 11.0);
        float tip = smoothstep(reveal - 0.12, reveal, vUv.x);
        vec3 col = mix(vec3(0.45, 0.94, 1.0), vec3(1.0, 0.91, 0.65), tip);
        gl_FragColor = vec4(col, (0.78 * pulse + 0.22 * tip) * smoothstep(0.0, 0.08, vUv.x));
      }
    `,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.visible = false
  return { mesh, mat }
}

// Neutral A/B/C rail without highlighting the B-slot answer before the player tests it.
function drawRail(ctx: CanvasRenderingContext2D, slot: Slot) {
  ctx.clearRect(0, 0, 1024, 164)
  for (let i = 0; i < 3; i++) {
    const active = SLOTS[i + 1] === slot
    const x = [143, 512, 881][i]!
    ctx.strokeStyle = active ? '#fff3b0' : '#aecdd7'
    ctx.fillStyle = active ? '#0f6f78' : '#233f54'
    ctx.lineWidth = active ? 6 : 3.5
    ctx.beginPath()
    ctx.roundRect(x - 114, 25, 228, 114, 18)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = active ? '#fff4c4' : '#defbff'
    ctx.font = 'bold 59px Georgia'
    ctx.textAlign = 'center'
    ctx.fillText('ABC'[i]!, x - 66, 102)
    // Neutral schematic notch markers (identical geometry across A/B/C).
    for (let k = 0; k < 3; k++) {
      ctx.beginPath()
      ctx.arc(x + 19 + k * 26, 82, active ? 7 : 5.5, 0, PI * 2)
      ctx.fill()
    }
  }
}

function makeEraserSleeveTexture(): T.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#1d4d8f'
  g.fillRect(0, 0, 256, 40)
  g.fillStyle = '#faf5e8'
  g.fillRect(0, 40, 256, 48)
  g.fillStyle = '#15253c'
  g.fillRect(0, 88, 256, 40)
  g.fillStyle = '#e5bd6c'
  g.fillRect(0, 38, 256, 3)
  g.fillRect(0, 87, 256, 3)
  g.fillStyle = '#162842'
  g.font = 'bold 21px "Segoe UI", system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('MONO · 02', 118, 60)
  g.fillStyle = '#536c8a'
  g.font = '600 9px "Segoe UI", system-ui, sans-serif'
  g.fillText('PLASTIC ERASER', 118, 77)
  g.fillStyle = '#e8dfc9'
  g.beginPath()
  g.arc(252, 64, 22, Math.PI * 0.5, Math.PI * 1.5)
  g.fill()
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// Refined classic studio sleeved dual-tone rubber eraser resting beside the tabletop 2D photo.
export function buildEraser(paint: T.Material) {
  const group = new T.Group()
  const b = new Builder()
  const parts = [
    // Width, height, depth, segments, radius, room palette slot, x, y, tone.
    [0.116, 0.024, 0.050, 3, 0.0055, LIP, 0.012, 0.0135, 0.44],
    [0.018, 0.018, 0.047, 2, 0.004, LIP, 0.064, 0.012, 0.28],
    [0.016, 0.022, 0.047, 2, 0.004, TEAL, -0.055, 0.0135, 0.16],
    [0.078, 0.0285, 0.055, 3, 0.0045, TEAL, -0.019, 0.0145, -0.04],
    [0.009, 0.0298, 0.0565, 2, 0.002, BRASS, 0.0155, 0.0146, 0.42],
    [0.006, 0.0292, 0.0558, 1, 0.0018, GUIDE, -0.054, 0.0145, 0.12],
  ] as const
  for (const [w, h, d, segments, r, finish, x, y, tone] of parts) {
    b.add(new RoundedBoxGeometry(w, h, d, segments, r), finish, x, y, 0, tone)
  }
  const coreMesh = b.build(paint)
  group.add(coreMesh)

  const sleeveTex = makeEraserSleeveTexture()
  if (sleeveTex) {
    const decalMat = new T.MeshBasicMaterial({ map: sleeveTex, toneMapped: false })
    const topLabel = new T.Mesh(new T.PlaneGeometry(0.068, 0.046), decalMat)
    topLabel.rotation.x = -Math.PI / 2
    topLabel.position.set(-0.021, 0.0294, 0)
    group.add(topLabel)
    for (const side of [-1, 1] as const) {
      const sideLabel = new T.Mesh(new T.PlaneGeometry(0.066, 0.021), decalMat)
      sideLabel.position.set(-0.021, 0.0145, side * 0.0281)
      if (side < 0) sideLabel.rotation.y = Math.PI
      group.add(sideLabel)
    }
  }

  group.position.set(eraserAnchor.x, top, eraserAnchor.z)
  group.rotation.y = eraserAnchor.yaw
  // Each rounded box is an inset box plus a radius. Project both onto the
  // vertical axis so the tilted tip stays above the paper through a stroke.
  const rotation = new T.Matrix4()
  function restOn(surface: number) {
    const m = rotation.makeRotationFromQuaternion(group.quaternion).elements
    let low = Infinity
    for (const [w, h, d, , r, , x, y] of parts) {
      const extent = Math.abs(m[1]) * (w / 2 - r) + Math.abs(m[5]) * (h / 2 - r) + Math.abs(m[9]) * (d / 2 - r) + r
      low = Math.min(low, x * m[1] + y * m[5] - extent)
    }
    group.position.y = surface - low
  }
  restOn(top)
  return { group, restOn }
}

interface Crumb {
  mesh: T.Mesh
  vx: number
  vy: number
  vz: number
  spin: number
  life: number
  maxLife: number
}

export function buildHardware(paint: T.Material, watchBuilder: Builder, magnetBuilder: Builder) {
  const fixed = furniture(paint)
  const moving = new T.Group()
  const watch = watchBuilder.build(paint)
  const magnet = magnetBuilder.build(paint)
  const { group: eraser, restOn } = buildEraser(paint)
  const mg = A.props.magnet, pw = A.props.pocketWatch
  // Seat the pocket watch cleanly on top of the brass tray (static rest, zero vertical bobbing).
  watch.geometry.translate(-pw.x, -top, -pw.z)
  watch.position.set(watchStand.x, watchStand.y, watchStand.z)
  watch.scale.setScalar(1.24)
  magnet.geometry.translate(-mg.x, -top, -mg.z).rotateY(-mg.yaw)
  magnet.position.set(mg.x, top + 0.003, mg.z)
  magnet.scale.setScalar(1.33)

  // Subtle outer-only brass halo ring completely outside the watch strap (never clips or flickers).
  const watchAura = new T.Mesh(
    new T.RingGeometry(0.118, 0.128, 48).rotateX(-PI / 2),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: { opacity: { value: 0.32 } },
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float opacity;void main(){gl_FragColor=vec4(1.0,0.88,0.52,opacity);}',
    }),
  )
  watchAura.position.set(watchStand.x, watchStand.y + 0.0025, watchStand.z)

  // Subtle cyan ring around the resting rubber eraser when the Sketch Wall still needs erasing.
  const eraserAura = new T.Mesh(
    new T.RingGeometry(0.082, 0.095, 40).rotateX(-PI / 2),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: { opacity: { value: 0 } },
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float opacity;void main(){gl_FragColor=vec4(0.56,0.95,1.0,opacity);}',
    }),
  )
  eraserAura.position.set(eraserAnchor.x, top + 0.003, eraserAnchor.z)

  // Target scrub guide frame on the hero 2D photo while the player is actively erasing.
  const scrubZoneMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: { opacity: { value: 0 }, clock: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      varying vec2 vUv;
      uniform float opacity, clock;
      void main() {
        vec2 d = abs(vUv - 0.5) * 2.0;
        float edge = max(d.x, d.y);
        float border = smoothstep(0.84, 0.94, edge);
        float dash = step(0.42, fract((vUv.x + vUv.y) * 9.0 - clock * 1.6));
        float a = opacity * (border * (0.55 + 0.45 * dash) + (1.0 - border) * 0.08);
        if (a < 0.01) discard;
        gl_FragColor = vec4(0.62, 0.96, 1.0, a);
      }
    `,
  })
  const scrubZone = new T.Mesh(new T.PlaneGeometry(0.30, 0.34).rotateX(-PI / 2), scrubZoneMat)
  scrubZone.position.set(0.27, 0.864, 7.47)
  scrubZone.visible = false

  // Pooled 3D rubber eraser crumbs shed across the tabletop photo while scrubbing.
  const crumbGeo = new T.DodecahedronGeometry(0.0038, 0)
  const crumbMat = new T.ShaderMaterial({
    transparent: true, depthWrite: true, ...PRESERVE_AO_NORMAL_BLEND,
    uniforms: { col: { value: new T.Color('#fcf8ee') } },
    vertexShader: 'varying vec3 vN;void main(){vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 vN;uniform vec3 col;void main(){float l=0.78+0.22*max(0.0,vN.y);gl_FragColor=vec4(col*l,1.0);}',
  })
  const crumbs: Crumb[] = []
  for (let i = 0; i < 36; i++) {
    const m = new T.Mesh(crumbGeo, crumbMat)
    m.visible = false
    crumbs.push({ mesh: m, vx: 0, vy: 0, vz: 0, spin: 0, life: 0, maxLife: 1 })
  }
  let crumbCursor = 0
  let prevErasePosX: number = eraserAnchor.x
  let prevErasePosZ: number = eraserAnchor.z
  let crumbAccum = 0
  let crumbSeed = 1337
  const nextRand = () => ((crumbSeed = (Math.imul(crumbSeed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296

  // Magnetic lift glow strips behind the two brass vertical tracks.
  const trackGlows = ARCHIVE.metal.map((m) => {
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: { opacity: { value: 0 } },
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float opacity;void main(){gl_FragColor=vec4(0.55,0.95,1.0,opacity);}',
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(0.28, 0.96), mat)
    mesh.position.set(m.x, 1.32, 4.252)
    return { mesh, mat }
  })

  const page = blueprint()
  const emptyFrame = buildEmptyFrameOverlay()
  const printerBeacon = buildPrinterBeacon()
  const printerArc = buildPrinterLinkArc()
  const platforms = [metal(paint, 0), metal(paint, 1)]
  const dock = art(1024, 164)
  const strip = new T.Mesh(new T.PlaneGeometry(0.942, 0.142).rotateX(-PI / 2), dock.mat)
  strip.position.set(0.18, 0.874, 7.049)

  // Golden beckoning ring around the tabletop Polaroid camera once the player brings back the Blueprint.
  const projectAura = new T.Mesh(
    new T.RingGeometry(0.18, 0.22, 48).rotateX(-PI / 2),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      ...PRESERVE_AO_NORMAL_BLEND,
      uniforms: { opacity: { value: 0 } },
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float opacity;void main(){gl_FragColor=vec4(0.56,0.96,1.0,opacity);}',
    }),
  )
  projectAura.position.set(A.polaroidCamera.x, top + 0.004, A.polaroidCamera.z)
  projectAura.visible = false

  moving.add(
    watch, watchAura, magnet, eraser, eraserAura, scrubZone, projectAura, page, strip,
    emptyFrame.mesh, printerBeacon.mesh, printerArc.mesh,
    ...platforms, ...trackGlows.map(g => g.mesh),
    ...crumbs.map(c => c.mesh),
  )

  let previousSlot: Slot | undefined
  let previousBeaconMode: 'missing' | 'taken' | 'hijacked' = 'missing'
  let arcReveal = 0

  function spawnCrumb(x: number, y: number, z: number, vx: number, vz: number) {
    const c = crumbs[crumbCursor % crumbs.length]!
    crumbCursor++
    c.mesh.visible = true
    c.mesh.position.set(x + (nextRand() - 0.5) * 0.025, y, z + (nextRand() - 0.5) * 0.025)
    c.mesh.scale.set(0.75 + nextRand() * 0.7, 0.5 + nextRand() * 0.55, 0.9 + nextRand() * 0.8)
    c.vx = -vx * 0.35 + (nextRand() - 0.5) * 0.24
    c.vy = 0.22 + nextRand() * 0.24
    c.vz = -vz * 0.35 + (nextRand() - 0.5) * 0.24
    c.spin = (nextRand() - 0.5) * 14
    c.maxLife = 0.75 + nextRand() * 0.55
    c.life = c.maxLife
  }

  function update(
    desk: DeskWorld,
    dt: number,
    echoLevel: 0 | 1 | 2 = 0,
    erasing = false,
    eraserPos?: { x: number; z: number },
    eraserZone: 0 | 1 = 0,
  ) {
    const p = desk.progress
    if (p.slot !== previousSlot) {
      previousSlot = p.slot
      drawRail(dock.ctx, p.slot)
      dock.texture.needsUpdate = true
    }
    const slot = rail[p.slot]
    const k = 1 - Math.exp(-dt * 11)
    magnet.position.x += (slot.x + (p.slot !== 'none' ? 0.038 : 0) - magnet.position.x) * k
    magnet.position.z += (slot.z - magnet.position.z) * k
    magnet.position.y += ((p.slot === 'none' ? top + 0.003 : 0.877) - magnet.position.y) * k
    magnet.rotation.y += (slot.yaw - magnet.rotation.y) * k

    watch.visible = !p.watch
    watchAura.visible = !p.watch
    if (!p.watch) {
      watch.position.y = watchStand.y
      watchAura.material.uniforms.opacity!.value = 0.24 + 0.14 * Math.sin(desk.clock * 2.4)
    }

    // 3D Rubber Eraser: rests beside the photo normally; glides & tilts across the photo during scrub mode.
    const ek = 1 - Math.exp(-dt * 18)
    if (erasing && eraserPos) {
      const targetX = eraserPos.x
      const targetZ = eraserPos.z
      const vx = dt > 1e-4 ? (targetX - prevErasePosX) / dt : 0
      const vz = dt > 1e-4 ? (targetZ - prevErasePosZ) / dt : 0
      eraser.position.x += (targetX - eraser.position.x) * ek
      eraser.position.z += (targetZ - eraser.position.z) * ek
      eraser.rotation.y += (-0.35 - eraser.rotation.y) * ek
      eraser.rotation.z += (-0.34 - Math.max(-0.18, Math.min(0.18, vx * 0.12)) - eraser.rotation.z) * ek
      eraser.rotation.x += (Math.max(-0.16, Math.min(0.16, vz * 0.12)) - eraser.rotation.x) * ek
      crumbAccum += Math.hypot(targetX - prevErasePosX, targetZ - prevErasePosZ)
      if (crumbAccum > 0.028) {
        crumbAccum = 0
        spawnCrumb(eraser.position.x + 0.035, 0.868, eraser.position.z, vx, vz)
        spawnCrumb(eraser.position.x + 0.028, 0.870, eraser.position.z + 0.01, vx * 0.8, vz * 0.8)
      }
      prevErasePosX = targetX
      prevErasePosZ = targetZ
    } else {
      eraser.position.x += (eraserAnchor.x - eraser.position.x) * k
      eraser.position.z += (eraserAnchor.z - eraser.position.z) * k
      eraser.rotation.x += (0 - eraser.rotation.x) * k
      eraser.rotation.y += (eraserAnchor.yaw - eraser.rotation.y) * k
      eraser.rotation.z += (0 - eraser.rotation.z) * k
      prevErasePosX = eraser.position.x
      prevErasePosZ = eraser.position.z
      crumbAccum = 0
    }

    // Lift before the tip crosses the left edge of the raised photo frame.
    restOn(T.MathUtils.lerp(top, 0.8615, T.MathUtils.smoothstep(eraser.position.x, eraserAnchor.x, -0.39)))
    const showEraserCue = !p.allSketchesErased && !erasing
    eraserAura.visible = showEraserCue
    if (showEraserCue) {
      const strong = (p.sawSketchWall && !p.sketchErased) || (p.sawSketchWall2 && !p.sketch2Erased) ? 0.58 : 0.24
      eraserAura.material.uniforms.opacity!.value = strong * (0.65 + 0.35 * Math.sin(desk.clock * 3.0))
    }

    const activeRatio = p.eraseRatios[eraserZone]
    const zoneDone = eraserZone === 0 ? p.sketchErased : p.sketch2Erased
    scrubZone.visible = erasing && !zoneDone
    if (scrubZone.visible) {
      scrubZone.position.set(eraserZone === 0 ? 0.27 : 0.19, 0.864, 7.47)
      scrubZoneMat.uniforms.opacity!.value = 0.72 * (1 - activeRatio * 0.55)
      scrubZoneMat.uniforms.clock!.value = desk.clock
    }

    // Golden-cyan camera projection aura once blueprint is collected and waiting at the desk camera.
    projectAura.visible = p.collected && !p.projected
    if (projectAura.visible) {
      const pulse = 1 + 0.08 * Math.sin(desk.clock * 4.2)
      projectAura.scale.setScalar(pulse)
      projectAura.material.uniforms.opacity!.value = 0.42 + 0.28 * Math.sin(desk.clock * 3.6)
    }

    // Update tumbling 3D rubber crumbs.
    for (let i = 0; i < crumbs.length; i++) {
      const c = crumbs[i]!
      if (c.life <= 0) continue
      c.life -= dt
      if (c.life <= 0) {
        c.mesh.visible = false
        continue
      }
      c.vy -= 2.4 * dt
      c.mesh.position.x += c.vx * dt
      c.mesh.position.y += c.vy * dt
      c.mesh.position.z += c.vz * dt
      if (c.mesh.position.y < 0.865) {
        c.mesh.position.y = 0.865
        c.vy = Math.abs(c.vy) * 0.28
        c.vx *= 0.72
        c.vz *= 0.72
      }
      c.mesh.rotation.x += c.spin * dt
      c.mesh.rotation.z += c.spin * 0.7 * dt
      const fade = Math.min(1, c.life / 0.25)
      c.mesh.scale.setScalar(fade)
    }

    emptyFrame.mesh.visible = !p.mounted
    if (!p.mounted) {
      emptyFrame.mat.uniforms.opacity!.value = 0.72 + 0.22 * Math.sin(desk.clock * 2.4)
    }

    page.visible = !p.collected
    page.position.y = shelf.y + 0.211 + 0.018 * Math.sin(desk.clock * 2.8)
    page.rotation.set(-0.14, 0.20 + 0.28 * Math.sin(desk.clock * 1.4), -0.08)

    for (let i = 0; i < 2; i++) {
      const m = desk.field.metal[i]!
      platforms[i]!.position.y = m.y
      const movingNow = Math.abs(m.y - m.previousY) > 1e-4 || echoLevel === i + 1
      const lockedHigh = p.level >= i + 1
      const targetGlow = movingNow ? 0.42 + 0.22 * Math.sin(desk.clock * 12) : lockedHigh ? 0.14 : 0
      trackGlows[i]!.mat.uniforms.opacity!.value = targetGlow
    }

    const beaconMode: 'missing' | 'taken' | 'hijacked' = p.projected ? 'hijacked' : p.collected ? 'taken' : 'missing'
    if (beaconMode !== previousBeaconMode) {
      previousBeaconMode = beaconMode
      printerBeacon.draw(beaconMode)
      if (!p.collected) arcReveal = 0
    }
    printerBeacon.mat.uniforms.opacity!.value = p.collected
      ? 0.96
      : 0.74 + 0.22 * Math.sin(desk.clock * 2.5)

    printerArc.mesh.visible = p.collected && !p.projected
    if (printerArc.mesh.visible) {
      arcReveal = Math.min(1, arcReveal + dt * 1.35)
      printerArc.mat.uniforms.clock!.value = desk.clock
      printerArc.mat.uniforms.reveal!.value = arcReveal
    }
  }

  return { fixed, moving, update }
}
