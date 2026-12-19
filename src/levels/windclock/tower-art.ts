import { PRISM_ATLAS_FRAMES } from '../prism-combat/atlas.ts'
import {
  IRON_ARC_REACH, NODES, RETURN_PADS, SKETCH_WALL,
  type BellTower, type TowerPetal, type TowerSpirit,
} from './tower.ts'

const { PI, sin, cos, max, min } = Math
const gold = '#ffe19f'
const mint = '#9ef8ec'
const coral = '#ff8b78'
const night = '#163d57'
const TAU = PI * 2
type Ctx = CanvasRenderingContext2D

function ring(c: Ctx, x: number, y: number, r: number, color: string, w = 2) {
  c.lineWidth = w
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.strokeStyle = color
  c.stroke()
}

function star(c: Ctx, x: number, y: number, s: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.moveTo(x, y - s)
  c.lineTo(x + s * 0.24, y - s * 0.23)
  c.lineTo(x + s * 0.76, y)
  c.lineTo(x + s * 0.24, y + s * 0.23)
  c.lineTo(x, y + s)
  c.lineTo(x - s * 0.24, y + s * 0.23)
  c.lineTo(x - s * 0.76, y)
  c.lineTo(x - s * 0.24, y - s * 0.23)
  c.fill()
}

function dial(c: Ctx, r: number, time: number, color: string, n: number) {
  c.save()
  c.rotate(time)
  ring(c, 0, 0, r, color, 1.8)
  ring(c, 0, 0, r * 0.83, color, 1)
  c.fillStyle = color
  for (let k = 0; k < n; k++) {
    c.fillRect(-1.4, -r, 2.8, k % 3 ? r * 0.068 : r * 0.17)
    if (!(k % (n / 4))) star(c, 0, -r, r * 0.095, color)
    c.rotate(TAU / n)
  }
  c.restore()
}

function drawArcLink(c: Ctx, x1: number, y1: number, x2: number, y2: number, time: number, reachable: boolean) {
  const mx = (x1 + x2) / 2
  const my = min(y1, y2) - min(185, max(90, Math.abs(x2 - x1) * 0.42))
  c.save()
  c.beginPath()
  c.moveTo(x1, y1)
  c.quadraticCurveTo(mx, my, x2, y2)
  c.setLineDash(reachable ? [5, 10] : [11, 13])
  c.lineDashOffset = reachable ? -time * 24 : 0
  c.lineCap = 'round'
  c.strokeStyle = reachable ? '#9cf8ecdd' : '#ff8b78cc'
  c.lineWidth = reachable ? 3.8 : 3.2
  c.stroke()
  c.setLineDash([])
  if (!reachable) {
    const bx = 0.25 * x1 + 0.5 * mx + 0.25 * x2
    const by = 0.25 * y1 + 0.5 * my + 0.25 * y2
    c.fillStyle = '#251722e8'
    c.beginPath()
    c.arc(bx, by, 14, 0, TAU)
    c.fill()
    c.strokeStyle = coral
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(bx - 6, by - 6); c.lineTo(bx + 6, by + 6)
    c.moveTo(bx + 6, by - 6); c.lineTo(bx - 6, by + 6)
    c.stroke()
  }
  c.restore()
}

/**
 * Hand-drawn graphite pencil Sketch Wall on Terrace 1 that progressively wipes away
 * top-to-bottom & stroke-by-stroke as the player rubs the 3D Rubber Eraser across the photo!
 */
function drawSketchWall(c: Ctx, t: BellTower, time: number, preview: boolean) {
  const remaining = t.progress.sketchErased ? 0 : max(0, 1 - t.progress.eraseRatio)
  if (remaining <= 0.01) return

  const { x, y, w, h } = SKETCH_WALL
  const shake = t.sketchThudTimer > 0 ? sin(time * 58) * 5 * (t.sketchThudTimer / 0.28) : 0
  c.save()
  c.translate(x + shake, y)

  // Clip visible height slightly as rubbing progresses + fade individual strokes for tactile erasing
  const visTop = h * (1 - remaining) * 0.36
  const visH = h - visTop
  c.globalAlpha = min(1, 0.28 + remaining * 0.78)

  // Paper drafting-tape backing block
  c.fillStyle = 'rgba(247, 240, 224, 0.86)'
  c.beginPath()
  c.roundRect(-6, visTop, w + 12, visH, 6)
  c.fill()

  // Dense hand-drawn graphite cross-hatching strokes (progressively thinned as eraseRatio grows)
  const totalStrokes = 18
  const keepStrokes = Math.ceil(totalStrokes * remaining)
  c.lineCap = 'round'
  for (let i = 0; i < keepStrokes; i++) {
    const sy = visTop + 8 + ((i + 0.5) / totalStrokes) * (visH - 16)
    const wobble = sin(i * 2.7) * 5
    c.strokeStyle = i % 3 === 0 ? '#2b323d' : '#4a5565'
    c.lineWidth = i % 2 === 0 ? 4.2 : 2.8
    c.beginPath()
    c.moveTo(-4 + wobble, sy - 7)
    c.lineTo(w + 4 - wobble, sy + 7)
    c.stroke()
    if (i % 2 === 0) {
      c.strokeStyle = '#384354cc'
      c.lineWidth = 2.4
      c.beginPath()
      c.moveTo(w + 2, sy - 9)
      c.lineTo(-2, sy + 9)
      c.stroke()
    }
  }

  // Rough hand-sketched graphite outline border + giant pencil "×" barrier mark
  c.strokeStyle = '#252c36'
  c.lineWidth = 3.2
  c.setLineDash([9, 5])
  c.strokeRect(-4, visTop + 2, w + 8, visH - 4)
  c.setLineDash([])

  if (remaining > 0.22) {
    c.strokeStyle = '#1f2630dd'
    c.lineWidth = 5
    c.beginPath()
    c.moveTo(6, visTop + 18); c.lineTo(w - 6, visTop + visH - 18)
    c.moveTo(w - 6, visTop + 18); c.lineTo(6, visTop + visH - 18)
    c.stroke()
  }

  // Soft rubber smudge dust when partially erased
  if (t.progress.eraseRatio > 0.03) {
    c.fillStyle = 'rgba(255, 250, 238, 0.72)'
    for (let k = 0; k < 6; k++) {
      const rx = ((k * 19) % (w + 6)) - 3
      const ry = visTop + ((k * 31) % max(20, visH))
      c.beginPath()
      c.ellipse(rx, ry, 10 + (k % 3) * 4, 5, 0.3 * k, 0, TAU)
      c.fill()
    }
  }

  // Diegetic badge: extra crisp in 3D tabletop preview & when Sylvia stands nearby in 2D
  const nearPlayer = !preview && Math.abs(t.sim.player.x - x) < 280
  if (preview || nearPlayer || t.sketchThudTimer > 0) {
    const pct = Math.round(t.progress.eraseRatio * 100)
    const label = preview
      ? (pct > 0 ? `草稿墙 · 已擦 ${pct}%` : '草稿墙 · 橡皮擦除')
      : (pct > 0 ? `铅笔草稿 (${pct}%) · 回桌擦净` : '铅笔草稿 · 回桌用橡皮擦')
    c.globalAlpha = 1
    c.fillStyle = '#182436eb'
    c.beginPath()
    c.roundRect(w / 2 - 96, -42, 192, 30, 10)
    c.fill()
    c.strokeStyle = '#ffdf9a'
    c.lineWidth = 1.6
    c.stroke()
    c.fillStyle = '#fff3d0'
    c.textAlign = 'center'
    c.font = 'bold 13.5px "Microsoft YaHei", sans-serif'
    c.fillText(label, w / 2, -22)
  }

  c.restore()
}

function drawPrismSpirit(
  c: Ctx,
  s: TowerSpirit,
  atlas: HTMLImageElement | null,
  time: number,
  preview: boolean,
) {
  if (s.state === 'defeated' && s.defeatTimer <= 0) return

  c.save()
  c.translate(s.x, s.y)

  // Charge radial prism telegraph rays (matching prism-combat/renderer.ts)
  if (s.state === 'charge') {
    const rayCols = ['#ff85b3', '#ffe47a', '#7ef2ff', '#c8a6ff']
    const nRays = 8
    const rot = time * 1.6
    c.save()
    for (let i = 0; i < nRays; i++) {
      const ang = rot + (i * TAU) / nRays
      const innerR = s.radius * 0.85
      const outerR = s.radius * (1.7 + 0.45 * s.chargeProgress)
      c.strokeStyle = rayCols[i % rayCols.length]!
      c.globalAlpha = 0.34 + 0.48 * s.chargeProgress
      c.lineWidth = 4.5 + 2.5 * s.chargeProgress
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(cos(ang) * innerR, sin(ang) * innerR)
      c.lineTo(cos(ang) * outerR, sin(ang) * outerR)
      c.stroke()
    }
    const ringR = s.radius * (2.35 - 1.3 * s.chargeProgress)
    c.globalAlpha = 0.88
    c.strokeStyle = '#ffeb9e'
    c.lineWidth = 2.6
    c.setLineDash([9, 6])
    c.beginPath()
    c.arc(0, 0, ringR, 0, TAU)
    c.stroke()
    c.setLineDash([])
    c.restore()
  }

  // Real 折光花灵 8-pose sprite atlas draw
  const frame = PRISM_ATLAS_FRAMES[s.pose]
  const drawScale = s.scale * (s.state === 'defeated' ? 1 + (1 - s.defeatTimer / 0.92) * 0.38 : 1)
  const alpha = s.state === 'defeated' ? max(0, min(1, s.defeatTimer / 0.92)) : 1

  c.save()
  c.globalAlpha = alpha
  if (s.state === 'stagger') {
    c.translate(sin(time * 54) * 3.5, 0)
    c.rotate(sin(time * 22) * 0.08)
  }
  if (s.pose === 'profile' && s.face > 0) c.scale(-1, 1)
  if (s.flash > 0) c.filter = 'brightness(1.75) saturate(1.15)'
  else if (s.frostFrozen) c.filter = 'hue-rotate(24deg) saturate(0.75) brightness(1.14)'

  if (atlas && atlas.complete && atlas.naturalWidth > 0) {
    c.drawImage(
      atlas,
      frame.x, frame.y, frame.w, frame.h,
      -frame.ax * drawScale, -frame.ay * drawScale,
      frame.w * drawScale, frame.h * drawScale,
    )
  } else {
    // Graceful diamond fallback only before PNG decode completes
    c.fillStyle = s.kind === 'shield' ? '#95f2ff' : '#ffb8da'
    c.beginPath()
    c.moveTo(0, -s.radius); c.lineTo(s.radius * 0.72, 0)
    c.lineTo(0, s.radius); c.lineTo(-s.radius * 0.72, 0)
    c.closePath()
    c.fill()
  }
  c.restore()

  // Winter Frost Crystal Shell vs active Refractive Hexagonal Shield
  if (s.frostFrozen && s.state !== 'defeated') {
    const r = s.radius * 1.56
    c.save()
    c.globalAlpha = 0.88
    c.fillStyle = 'rgba(184, 236, 255, 0.32)'
    c.strokeStyle = '#e8faff'
    c.lineWidth = 2.4
    c.beginPath()
    c.moveTo(0, -r)
    c.lineTo(r * 0.72, -r * 0.6)
    c.lineTo(r * 0.96, 0)
    c.lineTo(r * 0.72, r * 0.82)
    c.lineTo(0, r * 1.04)
    c.lineTo(-r * 0.72, r * 0.82)
    c.lineTo(-r * 0.96, 0)
    c.lineTo(-r * 0.72, -r * 0.6)
    c.closePath()
    c.fill()
    c.stroke()
    star(c, -r * 0.56, -r * 0.54, 5.5, '#ffffff')
    star(c, r * 0.58, r * 0.42, 4.8, '#ffffff')
    c.restore()
  } else if (s.shielded && s.state !== 'defeated' && s.state !== 'charge') {
    const r = s.radius * 1.44
    c.save()
    c.globalAlpha = 0.74 + 0.16 * sin(time * 5)
    c.fillStyle = 'rgba(182, 240, 255, 0.15)'
    c.strokeStyle = '#c8f5ff'
    c.lineWidth = 2.4
    c.beginPath()
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6 + time * 0.45
      const hx = cos(a) * r
      const hy = sin(a) * r
      if (k === 0) c.moveTo(hx, hy)
      else c.lineTo(hx, hy)
    }
    c.closePath()
    c.fill()
    c.stroke()
    c.restore()
  }

  // Compact HP pips + name/status pill above active spirit
  if (s.state !== 'defeated' && !preview) {
    const pillY = -s.radius - 34
    for (let i = 0; i < s.maxHp; i++) {
      const px = (i - (s.maxHp - 1) * 0.5) * 16
      c.fillStyle = i < s.hp ? (s.frostFrozen ? '#8ef5ff' : '#ffd87a') : 'rgba(20, 34, 52, 0.7)'
      c.strokeStyle = '#ffffffcc'
      c.lineWidth = 1.2
      c.beginPath()
      c.arc(px, pillY + 14, 4.8, 0, TAU)
      c.fill()
      c.stroke()
    }
    const hint = s.frostFrozen
      ? '已冻盾 · J 斩碎'
      : s.state === 'charge'
        ? '蓄力中 · J 破招'
        : s.shielded
          ? '折光护盾灵 · 4 冬风冻盾'
          : '折光花灵 · J 斩 / 弹反'
    c.fillStyle = '#12263de0'
    c.beginPath()
    c.roundRect(-84, pillY - 18, 168, 22, 8)
    c.fill()
    c.strokeStyle = s.frostFrozen ? '#9af7ff' : s.state === 'charge' ? '#ffe38a' : '#96d8eb'
    c.lineWidth = 1.2
    c.stroke()
    c.fillStyle = '#eefaff'
    c.textAlign = 'center'
    c.font = 'bold 11.5px "Microsoft YaHei", sans-serif'
    c.fillText(hint, 0, pillY - 3)
  }

  c.restore()
}

function drawPetal(c: Ctx, pt: TowerPetal) {
  c.save()
  c.translate(pt.x, pt.y)
  c.rotate(pt.spin)
  const glow = c.createRadialGradient(0, 0, 2, 0, 0, pt.radius * 2.1)
  glow.addColorStop(0, pt.parried ? '#fff6bdcc' : pt.color + 'cc')
  glow.addColorStop(1, pt.color + '00')
  c.fillStyle = glow
  c.fillRect(-pt.radius * 2.2, -pt.radius * 2.2, pt.radius * 4.4, pt.radius * 4.4)
  c.fillStyle = pt.parried ? '#fff2a6' : pt.color
  c.strokeStyle = '#ffffff'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(0, -pt.radius * 1.15)
  c.lineTo(pt.radius * 0.65, 0)
  c.lineTo(0, pt.radius * 1.15)
  c.lineTo(-pt.radius * 0.65, 0)
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
}

function returnPadArt(c: Ctx, time: number, active: boolean) {
  c.save()
  const glowCol = active ? '#b4fff4' : '#7ae7f7'
  const rad = c.createRadialGradient(0, -48, 8, 0, -48, 86)
  rad.addColorStop(0, glowCol + '77')
  rad.addColorStop(1, glowCol + '00')
  c.fillStyle = rad
  c.fillRect(-90, -135, 180, 140)
  c.fillStyle = '#102e47'
  c.strokeStyle = glowCol
  c.lineWidth = 2.6
  c.beginPath()
  c.roundRect(-48, -16, 96, 16, 5)
  c.fill()
  c.stroke()
  c.strokeStyle = glowCol
  c.lineWidth = 2.4
  c.setLineDash([6, 5])
  c.lineDashOffset = -time * 16
  c.beginPath()
  c.roundRect(-28, -94, 56, 70, 8)
  c.stroke()
  c.setLineDash([])
  c.strokeStyle = '#fff5cf'
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(0, -44); c.lineTo(0, -76)
  c.moveTo(-11, -65); c.lineTo(0, -76); c.lineTo(11, -65)
  c.stroke()
  c.fillStyle = '#12273ee6'
  c.beginPath()
  c.roundRect(-44, -124, 88, 24, 8)
  c.fill()
  c.strokeStyle = glowCol
  c.lineWidth = 1.4
  c.stroke()
  c.fillStyle = '#eafcff'
  c.textAlign = 'center'
  c.font = 'bold 13px "Microsoft YaHei", sans-serif'
  c.fillText('回相片桌', 0, -107)
  c.restore()
}

function brokenBell(c: Ctx, restored: number, time: number, near: boolean, shattering: boolean, hasWatch: boolean) {
  c.save()
  const spread = 1 - restored
  const y = 90 * spread
  c.setLineDash([4, 7])
  c.lineDashOffset = time * 18
  c.beginPath()
  c.moveTo(0, 0)
  c.bezierCurveTo(-44, 42, 72, 95, 0, 144)
  c.strokeStyle = '#70542caa'
  c.lineWidth = 4
  c.stroke()
  c.strokeStyle = gold
  c.lineWidth = 2.25
  c.stroke()
  c.setLineDash([])
  c.fillStyle = shattering ? '#ffd98a88' : '#142c4d88'
  c.beginPath()
  c.arc(0, 0, shattering ? 48 + spread * 24 : 41, 0, TAU)
  c.fill()
  dial(c, 44, -time * 0.22 - restored * PI, gold, 24)
  c.strokeStyle = '#fff4c7'
  c.lineWidth = 2.1
  c.stroke(new Path2D('M-20 9Q-13 2 -12 -8C-9 -28 9 -28 12 -8Q13 2 20 9Q0 15 -20 9ZM0 12V20'))
  for (let i = 0; i < 8; i++) {
    c.save()
    c.translate((25 + i * 2) * cos(i * 2.31) * spread, y + (27 * sin(i * 3.58) + 5 * sin(time * 3 + i) + i * 2) * spread)
    c.rotate(i + time * 0.9)
    c.fillStyle = i % 2 ? '#fff3ce' : '#d1a359'
    c.strokeStyle = '#835b36'
    c.lineWidth = 1.1
    c.beginPath()
    c.moveTo(-8, 3)
    c.lineTo(-3, -9)
    c.lineTo(8, 6)
    c.closePath()
    c.fill()
    c.stroke()
    c.restore()
  }
  if (near) {
    c.fillStyle = '#1c2b45ef'
    c.beginPath()
    c.roundRect(-52, -104, 144, 37, 12)
    c.fill()
    c.strokeStyle = hasWatch ? gold : coral
    c.lineWidth = 1.5
    c.stroke()
    c.fillStyle = hasWatch ? gold : '#ffd4c7'
    c.textAlign = 'center'
    c.font = 'bold 17px "Microsoft YaHei", sans-serif'
    c.fillText(hasWatch ? 'K 回溯脆铃' : '需 02:17 手表', 20, -80)
  }
  c.restore()
}

function node(c: Ctx, type: number, time: number, activated: boolean) {
  const col = activated ? mint : gold
  c.save()
  c.fillStyle = '#123a53'
  c.strokeStyle = col
  c.lineWidth = 2.7
  c.beginPath()
  c.roundRect(-54, -20, 108, 20, 4)
  c.fill()
  c.stroke()
  c.fillStyle = col
  for (let i = 0; i < 5; i++) c.fillRect(-29 + i * 13, -14, 6, 8)
  c.translate(0, -106 + 4 * sin(time * 2))
  const glow = c.createRadialGradient(0, 0, 9, 0, 0, 112)
  glow.addColorStop(0, col + 'bc')
  glow.addColorStop(1, col + '00')
  c.fillStyle = glow
  c.fillRect(-115, -115, 230, 230)
  dial(c, 62, time * 0.18, col, 36)
  c.translate(0, -2)
  c.fillStyle = activated ? '#167477' : night
  c.beginPath()
  c.moveTo(0, -52)
  c.lineTo(44, 0)
  c.lineTo(0, 52)
  c.lineTo(-44, 0)
  c.closePath()
  c.fill()
  c.strokeStyle = col
  c.lineWidth = 3
  c.stroke()
  c.strokeStyle = activated ? mint : '#ff9c90'
  c.lineWidth = 11
  c.beginPath()
  c.moveTo(-15, -15)
  c.lineTo(-15, 2)
  c.arc(0, 2, 15, PI, 0, true)
  c.lineTo(15, -15)
  c.stroke()
  c.fillStyle = '#fff6d8'
  for (const s of [-1, 1]) c.fillRect(15 * s - 5.5, -19, 11, 8)
  c.textAlign = 'center'
  c.font = 'bold 22px Georgia'
  c.fillStyle = night
  c.fillText(type === 1 ? 'I' : 'II', 0, -82)
  star(c, 0, -62, 9, col)
  c.restore()
}

export function drawTower(
  c: Ctx,
  t: BellTower,
  time: number,
  cam: number,
  width: number,
  preview: boolean,
  prismAtlas: HTMLImageElement | null = null,
) {
  c.save()
  c.lineJoin = 'round'

  const b0 = t.bells[0]!, b1 = t.bells[1]!
  if (b1.x > cam - 400 && b0.x < cam + width + 500) {
    const startX = 420, startY = 665
    const landX = 1265, landY = 370
    drawArcLink(c, startX, startY, b0.x, b0.y - 26, time, b0.x - startX <= IRON_ARC_REACH)
    drawArcLink(c, b0.x, b0.y - 34, b1.x, b1.y - 34, time, Math.abs(b1.x - b0.x) <= IRON_ARC_REACH)
    drawArcLink(c, b1.x, b1.y - 34, landX, landY, time, landX - b1.x <= IRON_ARC_REACH)
  }

  for (let i = 0; i < t.bells.length; i++) {
    const b = t.bells[i]!
    const x = b.x, y = b.y
    if (x < cam - 550 || x > cam + width + 180) continue
    const glass = t.glass.find(g => g.id === b.id)
    if (i >= 2 && i % 2 === 0) {
      const end = t.bells[i + 1]!
      c.beginPath()
      c.moveTo(x, y - 38)
      c.quadraticCurveTo((x + end.x) / 2, y - 263, end.x, end.y - 39)
      c.setLineDash([2, 11])
      c.lineDashOffset = -time * 13
      c.lineCap = 'round'
      c.strokeStyle = '#fff4bfbb'
      c.lineWidth = 3.2
      c.stroke()
      c.setLineDash([])
    }
    c.save()
    c.translate(x, y)
    if (glass?.broken) {
      brokenBell(c, glass.integrity, time, !preview && t.nearestGlass() === glass, glass.shattering, t.progress.watch)
    } else {
      const col = glass ? gold : '#e1f9f5'
      const h = 98 + (i % 3) * 28
      c.fillStyle = '#20425888'
      c.fillRect(-1.6, -h, 3.2, h - 25)
      c.fillStyle = col
      c.fillRect(-0.6, -h, 1.2, h - 25)
      star(c, 0, -h, 10, col)
      star(c, 0, -h + 17, 4.6, col)
      if (glass || i < 2) {
        const glow = glass ? gold : t.progress.aligned ? mint : '#f7c487'
        dial(c, 38, time * 0.13, glow, 12)
        if (i < 2) {
          c.fillStyle = night
          c.beginPath()
          c.roundRect(-24, -79, 48, 24, 8)
          c.fill()
          c.fillStyle = glow
          c.textAlign = 'center'
          c.font = 'bold 15px Georgia'
          c.fillText('Fe  ' + (i + 1), 0, -62)
        }
      }
      if (t.hits.has(b.id)) star(c, 25, -30, 9, '#ffef97')
    }
    c.restore()
  }

  // Hand-drawn graphite Sketch Wall on Terrace 1 (erased live via 3D Rubber Eraser!)
  if (SKETCH_WALL.x > cam - 240 && SKETCH_WALL.x < cam + width + 240) {
    drawSketchWall(c, t, time, preview)
  }

  for (const n of NODES) {
    if (n.x < cam - 150 || n.x > cam + width + 150) continue
    c.save()
    c.translate(n.x, n.y)
    node(c, n.level, time, t.progress.level >= n.level)
    c.restore()
  }

  for (const pad of RETURN_PADS) {
    if (pad.x < cam - 150 || pad.x > cam + width + 150) continue
    c.save()
    c.translate(pad.x, pad.y)
    returnPadArt(c, time, !preview && t.returnPad?.slabId === pad.slabId)
    c.restore()
  }

  // Real sample enemy: 折光花灵 (Prism Petal Spirits) & flying crystal petals
  for (const sp of t.spirits) {
    if (sp.x < cam - 220 || sp.x > cam + width + 220) continue
    drawPrismSpirit(c, sp, prismAtlas, time, preview)
  }
  for (const pt of t.petals) {
    if (pt.x < cam - 120 || pt.x > cam + width + 120) continue
    drawPetal(c, pt)
  }

  // Crisp floating combat popups (PARRY!, BREAK!, FROST SHATTER!, etc.)
  if (!preview) {
    for (const pop of t.popups) {
      c.save()
      c.globalAlpha = max(0, min(1, pop.life / pop.maxLife * 1.4))
      c.font = 'bold 17px "Microsoft YaHei", sans-serif'
      c.textAlign = 'center'
      c.lineWidth = 4
      c.strokeStyle = '#112236ee'
      c.strokeText(pop.text, pop.x, pop.y)
      c.fillStyle = pop.color
      c.fillText(pop.text, pop.x, pop.y)
      c.restore()
    }
  }

  c.restore()
}
