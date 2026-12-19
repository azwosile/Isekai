import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Builder } from '../../../experiments/modern-room/forms.ts'
import { BARK, LIP, BRASS, TEAL, GUIDE, INSET, LEAF, CRYSTAL, SHINE } from '../../../experiments/modern-room/roomLight.ts'
import { PRESERVE_AO_NORMAL_BLEND } from '../../world3d/gpu-ao.ts'
import { ARCHIVE, TABLETOP_ANCHORS as A } from '../../world3d/tabletop-anchors.ts'
import type { DeskWorld } from './desk.ts'
import { SLOTS, type Slot } from './progress.ts'

const PI = Math.PI
const { pad, wall, shelf, rail, top } = ARCHIVE

// Same finish indices and shader as the merged apartment. Only the moving
// hardware is separate. Static cabinet, tracks, paper clips and legs batch once.
function furniture(paint: T.Material) {
  const b = new Builder()
  const round = (finish: number, x: number, y: number, z: number, w: number, h: number, d: number, tone = 0) =>
    b.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(0.012, h / 3)), finish, x, y, z, tone)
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
  // A compact output bed directly below the pinned print.
  round(GUIDE, pad.x, pad.y - 0.0175, pad.z, pad.w, 0.035, pad.d, -0.18)
  round(BRASS, pad.x, pad.y - 0.002, pad.z, pad.w - 0.014, 0.004, pad.d - 0.014, 0.4)
  round(TEAL, pad.x, pad.y + 0.0005, pad.z, pad.w - 0.024, 0.002, pad.d - 0.024, -0.1)
  for (const s of [-1, 1]) {
    b.box(CRYSTAL, pad.x + s * 0.225, pad.y + 0.002, pad.z, 0.007, 0.0016, 0.336, 1.2)
    b.box(CRYSTAL, pad.x, pad.y + 0.002, pad.z + s * 0.169, 0.455, 0.0016, 0.008, 1.2)
    b.stem(BRASS, [pad.x + s * 0.22, top, 4.345], [pad.x + s * 0.22, 1.02, 4.238], 0.009, 0.009)
  }
  round(GUIDE, pad.x, 0.938, 4.33, 0.505, 0.044, 0.081, -0.18)
  b.box(CRYSTAL, pad.x, 0.937, 4.371, 0.38, 0.009, 0.006, 1.45)
  // Slotted brass rails, with latches aligned to the two magnetic heights.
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

  // Target frame leaves the cork and its existing photos visible before mounting.
  for (const s of [-1, 1]) {
    b.box(BRASS, wall.x + s * (wall.w / 2 + 0.018), wall.y, 4.221, 0.012, wall.h + 0.047, 0.011, 0.26)
    b.box(BRASS, wall.x, wall.y + s * (wall.h / 2 + 0.016), 4.221, wall.w + 0.043, 0.012, 0.011, 0.26)
    round(BRASS, wall.x + s * 0.354, wall.y + wall.h / 2, 4.245, 0.06, 0.07, 0.018, 0.2)
    b.oval(LEAF, wall.x + s * 0.354, wall.y + wall.h / 2, 4.26, 0.015, 0.015, 0.012, -0.74)
  }
  // Desk docking rail.
  round(GUIDE, 0.18, 0.856, 7.049, 0.949, 0.026, 0.144, -0.18)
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
    // A wide metal ruler, with alternating mm/cm marks.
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
    uniforms: { map: { value: texture } },
    vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D map;varying vec2 st;void main(){gl_FragColor=texture2D(map,st);}',
  })
  return { ctx, texture, mat }
}

function blueprint() {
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

function drawRail(ctx: CanvasRenderingContext2D, slot: Slot) {
  ctx.clearRect(0, 0, 1024, 164)
  for (let i = 0; i < 3; i++) {
    const active = SLOTS[i + 1] === slot
    const x = [143, 512, 881][i]!
    ctx.strokeStyle = active ? '#fff3b0' : '#aecdd7'
    ctx.fillStyle = active ? i === 1 ? '#0b7a76' : '#a66b48' : '#233f54'
    ctx.lineWidth = active ? 6 : 3.5
    ctx.beginPath()
    ctx.roundRect(x - 114, 25, 228, 114, 18)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = i === 1 ? '#ffecad' : '#defbff'
    ctx.font = 'bold 59px Georgia'
    ctx.textAlign = 'center'
    ctx.fillText('ABC'[i]!, x - 66, 102)
    for (let k = 0; k < 3; k++) {
      ctx.beginPath()
      ctx.arc(x + 19 + k * 26, 82 + (i - 1) * k * 12, 6, 0, PI * 2)
      ctx.fill()
    }
  }
}

export function buildHardware(paint: T.Material, watchBuilder: Builder, magnetBuilder: Builder) {
  const fixed = furniture(paint)
  const moving = new T.Group()
  const watch = watchBuilder.build(paint)
  const magnet = magnetBuilder.build(paint)
  const mg = A.props.magnet, pw = A.props.pocketWatch
  watch.geometry.translate(-pw.x, -top, -pw.z)
  watch.position.set(pw.x, top + 0.005, pw.z)
  watch.scale.setScalar(1.28)
  magnet.geometry.translate(-mg.x, -top, -mg.z).rotateY(-mg.yaw)
  magnet.position.set(mg.x, top + 0.003, mg.z)
  magnet.scale.setScalar(1.33)
  const page = blueprint()
  const platforms = [metal(paint, 0), metal(paint, 1)]
  const dock = art(1024, 164)
  const strip = new T.Mesh(new T.PlaneGeometry(0.942, 0.142).rotateX(-PI / 2), dock.mat)
  strip.position.set(0.18, 0.874, 7.049)
  moving.add(watch, magnet, page, strip, ...platforms)
  let previous: Slot | undefined
  function update(desk: DeskWorld, dt: number) {
    const p = desk.progress
    if (p.slot !== previous) {
      previous = p.slot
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
    page.visible = !p.collected
    page.position.y = shelf.y + 0.211 + 0.018 * Math.sin(desk.clock * 2.8)
    page.rotation.set(-0.14, 0.20 + 0.28 * Math.sin(desk.clock * 1.4), -0.08)
    for (let i = 0; i < 2; i++) platforms[i]!.position.y = desk.field.metal[i]!.y
  }
  return { fixed, moving, update }
}
