import { PRISM_ATLAS_FRAMES } from '../prism-combat/atlas.ts'
import {
  IRON_ARC_REACH, NODES, RETURN_PADS, SKETCH_WALLS,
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
 * Refined hand-drawn Architectural Draft Archway / Ruin Pillar (手绘废案拱门线稿):
 * Translucent cream tracing-paper strip + masking-tape corners + fluted Roman pillar & arch pencil
 * linework + perspective vanishing extension lines + graphite diagonal cross-hatching + artist's
 * vermilion red-pencil revision circle & dimension ticks. Rubbing with the 3D Rubber Eraser
 * progressively cuts translucent swipe channels across the sheet and fades graphite strokes away.
 */
function drawSketchArch(
  c: Ctx,
  t: BellTower,
  wall: (typeof SKETCH_WALLS)[number],
  time: number,
  preview: boolean,
) {
  const ratio = t.progress.eraseRatios[wall.id]
  const erased = wall.id === 0 ? t.progress.sketchErased : t.progress.sketch2Erased
  const remaining = erased ? 0 : max(0, 1 - ratio)
  if (remaining <= 0.01) return

  const { x, y, w, h } = wall
  const thud = t.sketchThudTimers[wall.id]
  const shake = thud > 0 ? sin(time * 58) * 5.5 * (thud / 0.28) : 0
  const padX = 14
  const padY = 8

  c.save()
  c.translate(x + shake, y)

  // Translucent tracing paper card slightly faded as eraser rubs through it
  const sheetAlpha = min(1, 0.24 + remaining * 0.78)
  c.globalAlpha = sheetAlpha
  const paperGrad = c.createLinearGradient(-padX, 0, w + padX, h)
  paperGrad.addColorStop(0, 'rgba(250, 245, 232, 0.90)')
  paperGrad.addColorStop(0.5, 'rgba(244, 236, 218, 0.85)')
  paperGrad.addColorStop(1, 'rgba(235, 224, 200, 0.90)')
  c.fillStyle = paperGrad
  c.beginPath()
  // Hand-cut slightly organic paper border
  c.moveTo(-padX, 4)
  c.lineTo(w + padX - 2, -2)
  c.lineTo(w + padX + 2, h - 3)
  c.lineTo(-padX + 2, h + 1)
  c.closePath()
  c.fill()

  // Subtle paper deckle edge + warm drafting shadow
  c.strokeStyle = 'rgba(130, 112, 86, 0.58)'
  c.lineWidth = 1.6
  c.stroke()

  // Corner drafting masking-tape strips (纸胶带贴角)
  if (remaining > 0.18) {
    c.save()
    c.fillStyle = 'rgba(242, 223, 174, 0.82)'
    c.strokeStyle = 'rgba(176, 148, 96, 0.5)'
    c.lineWidth = 1
    for (const [tx, ty, rot] of [
      [-padX + 4, 6, -0.42],
      [w + padX - 4, 4, 0.38],
      [-padX + 6, h - 8, 0.34],
      [w + padX - 6, h - 8, -0.36],
    ] as const) {
      c.save()
      c.translate(tx, ty)
      c.rotate(rot)
      c.fillRect(-13, -5, 26, 10)
      c.strokeRect(-13, -5, 26, 10)
      c.restore()
    }
    c.restore()
  }

  // Faint drafting perspective extension lines extending past the paper silhouette (透视延伸辅助线)
  c.save()
  c.strokeStyle = 'rgba(66, 84, 106, 0.42)'
  c.lineWidth = 1.15
  c.setLineDash([5, 4])
  for (const hy of [14, 54, h - 36, h - 8]) {
    c.beginPath()
    c.moveTo(-padX - 10, hy)
    c.lineTo(w + padX + 10, hy)
    c.stroke()
  }
  c.beginPath()
  c.moveTo(w * 0.5, -18); c.lineTo(w * 0.5, h + 10)
  c.stroke()
  c.setLineDash([])
  c.restore()

  // Fine architectural Roman pillar & carved arch pencil outline (未完工石门/拱柱线稿)
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = '#2d3744'
  c.lineWidth = 2.4
  // Capital cornice block
  c.strokeRect(2, 14, w - 4, 16)
  c.strokeRect(7, 30, w - 14, 10)
  // Plinth base block
  c.strokeRect(1, h - 22, w - 2, 18)
  c.strokeRect(6, h - 34, w - 12, 12)
  // Fluted pillar shafts & inner sealed arch frame
  c.strokeRect(9, 40, w - 18, h - 74)
  for (const fx of [17, w * 0.5, w - 17]) {
    c.lineWidth = 1.35
    c.strokeStyle = 'rgba(45, 55, 68, 0.72)'
    c.beginPath()
    c.moveTo(fx, 44); c.lineTo(fx, h - 38)
    c.stroke()
  }
  // Inner Roman arch curve inside the draft stone doorway
  c.strokeStyle = '#26303d'
  c.lineWidth = 2.2
  c.beginPath()
  c.arc(w * 0.5, 86, w * 0.34, PI, 0)
  c.lineTo(w * 0.84, h - 36)
  c.moveTo(w * 0.16, 86)
  c.lineTo(w * 0.16, h - 36)
  c.stroke()

  // Delicate graphite diagonal cross-hatching shading along right shadow edge (细腻铅笔排线)
  const totalHatch = 22
  const keepHatch = Math.ceil(totalHatch * remaining)
  for (let i = 0; i < keepHatch; i++) {
    const u = i / totalHatch
    const hy = 38 + u * (h - 76)
    const len = 14 + (i % 3) * 6
    c.strokeStyle = i % 2 === 0 ? 'rgba(42, 52, 66, 0.72)' : 'rgba(72, 84, 102, 0.52)'
    c.lineWidth = i % 3 === 0 ? 1.8 : 1.2
    c.beginPath()
    c.moveTo(w - 10 - len, hy + 5)
    c.lineTo(w - 8, hy - 5)
    c.stroke()
    if (i % 2 === 0 && remaining > 0.35) {
      c.beginPath()
      c.moveTo(10, hy - 3)
      c.lineTo(10 + len * 0.7, hy + 5)
      c.stroke()
    }
  }

  // Right-edge vertical dimension scale & tick marks (工程尺标)
  c.strokeStyle = 'rgba(76, 92, 112, 0.65)'
  c.lineWidth = 1.1
  c.beginPath()
  c.moveTo(w + 7, 16); c.lineTo(w + 7, h - 16)
  for (let ty = 16; ty <= h - 16; ty += 22) {
    c.moveTo(w + 4, ty); c.lineTo(w + 10, ty)
  }
  c.stroke()
  c.restore()

  // Artist's vermilion red-pencil revision circle & "废稿" annotation (绘师红铅批注圈)
  if (remaining > 0.20) {
    c.save()
    c.globalAlpha = sheetAlpha * min(1, (remaining - 0.12) * 1.4)
    c.strokeStyle = '#cf4b42'
    c.lineWidth = 2.4
    c.beginPath()
    c.ellipse(w * 0.5, h * 0.49, w * 0.44, 24, -0.14, 0.15, TAU + 0.45)
    c.stroke()
    // Double red revision strike line
    c.lineWidth = 2.1
    c.beginPath()
    c.moveTo(10, h * 0.49 - 9); c.lineTo(w - 8, h * 0.49 + 8)
    c.stroke()
    c.fillStyle = '#c43e36'
    c.font = 'bold 11px "Microsoft YaHei", sans-serif'
    c.textAlign = 'center'
    c.fillText(wall.id === 0 ? 'DRAFT · 01' : 'DRAFT · 02', w * 0.5, h * 0.49 + 37)
    c.restore()
  }

  // Realistic translucent curved rubber-eraser swipe tracks cutting through the paper as ratio increases!
  if (ratio > 0.03) {
    c.save()
    const swipeCount = Math.min(8, Math.ceil(ratio * 8))
    c.lineCap = 'round'
    for (let k = 0; k < swipeCount; k++) {
      const sy = 24 + k * ((h - 48) / 7)
      const tilt = (k % 2 === 0 ? 1 : -1) * 12
      c.strokeStyle = 'rgba(130, 206, 224, 0.36)'
      c.lineWidth = 18
      c.beginPath()
      c.moveTo(-padX + 2, sy - tilt)
      c.quadraticCurveTo(w * 0.5, sy + sin(k * 1.8) * 8, w + padX - 2, sy + tilt)
      c.stroke()
      c.strokeStyle = 'rgba(255, 252, 244, 0.55)'
      c.lineWidth = 6
      c.stroke()
    }
    c.restore()
  }

  // Diegetic floating tag
  const nearPlayer = !preview && Math.abs(t.sim.player.x - x) < 280
  if (preview || nearPlayer || thud > 0) {
    const pct = Math.round(ratio * 100)
    const label = preview
      ? (pct > 0 ? `${wall.label} · 已擦 ${pct}%` : `${wall.label} · 橡皮擦除`)
      : (pct > 0 ? `${wall.label} (${pct}%) · 回桌擦净` : `${wall.label} · 回桌用橡皮擦`)
    c.globalAlpha = 1
    c.fillStyle = '#182436eb'
    c.beginPath()
    c.roundRect(w / 2 - 102, -42, 204, 29, 10)
    c.fill()
    c.strokeStyle = '#ffdf9a'
    c.lineWidth = 1.6
    c.stroke()
    c.fillStyle = '#fff3d0'
    c.textAlign = 'center'
    c.font = 'bold 13px "Microsoft YaHei", sans-serif'
    c.fillText(label, w / 2, -23)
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
  c.translate(s.x + s.knockX, s.y + s.knockY)

  // Dasher horizontal prism telegraph beam
  if (s.kind === 'dasher' && s.state === 'charge') {
    c.save()
    const beamLen = 210 + s.chargeProgress * 95
    const grad = c.createLinearGradient(0, 0, s.face * beamLen, 0)
    grad.addColorStop(0, 'rgba(255, 224, 130, 0.72)')
    grad.addColorStop(1, 'rgba(255, 132, 182, 0)')
    c.fillStyle = grad
    c.fillRect(s.face > 0 ? 0 : -beamLen, -14, beamLen, 28)
    c.strokeStyle = '#ffec9e'
    c.lineWidth = 2.4
    c.setLineDash([10, 6])
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(s.face * beamLen, 0)
    c.stroke()
    c.setLineDash([])
    c.restore()
  }

  // Charge radial prism rays (weaver / shield / dasher)
  if (s.state === 'charge') {
    const rayCols = ['#ff85b3', '#ffe47a', '#7ef2ff', '#c8a6ff']
    const nRays = 8
    const rot = time * 1.9
    c.save()
    for (let i = 0; i < nRays; i++) {
      const ang = rot + (i * TAU) / nRays
      const innerR = s.radius * 0.82
      const outerR = s.radius * (1.72 + 0.5 * s.chargeProgress)
      c.strokeStyle = rayCols[i % rayCols.length]!
      c.globalAlpha = 0.36 + 0.5 * s.chargeProgress
      c.lineWidth = 4.5 + 2.8 * s.chargeProgress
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

  // Real 折光花灵 8-pose sprite atlas draw with crisp squash-and-stretch + shake hit-feel!
  const frame = PRISM_ATLAS_FRAMES[s.pose]
  const drawScale = s.scale * (s.state === 'defeated' ? 1 + (1 - s.defeatTimer / 0.92) * 0.42 : 1)
  const alpha = s.state === 'defeated' ? max(0, min(1, s.defeatTimer / 0.92)) : 1

  c.save()
  c.globalAlpha = alpha
  if (s.state === 'stagger' || s.flash > 0.05) {
    const jitter = s.flash > 0.05 ? 6.5 : 3.5
    c.translate(sin(time * 72) * jitter, cos(time * 58) * jitter * 0.45)
    c.rotate(sin(time * 32) * 0.11)
  } else if (s.state === 'dash') {
    c.rotate(s.dashDir * 0.18)
  }
  if (s.squash > 0.01) {
    const sx = 1 + s.squash * 0.30
    const sy = 1 - s.squash * 0.24
    c.scale(sx, sy)
  }
  if (s.pose === 'profile' && s.face > 0) c.scale(-1, 1)
  if (s.flash > 0) c.filter = 'brightness(2.35) saturate(0.85)'
  else if (s.frostFrozen) c.filter = 'hue-rotate(24deg) saturate(0.75) brightness(1.14)'

  if (atlas && atlas.complete && atlas.naturalWidth > 0) {
    c.drawImage(
      atlas,
      frame.x, frame.y, frame.w, frame.h,
      -frame.ax * drawScale, -frame.ay * drawScale,
      frame.w * drawScale, frame.h * drawScale,
    )
  } else {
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
    c.fillStyle = 'rgba(184, 236, 255, 0.34)'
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
          : s.kind === 'dasher'
            ? '折光突刺 · 蓄力 J 破招'
            : s.kind === 'weaver'
              ? '折光纺瓣 · J 斩 / 弹反'
              : '折光游瓣 · J 挥杖'
    c.fillStyle = '#12263de0'
    c.beginPath()
    c.roundRect(-86, pillY - 18, 172, 22, 8)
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

function drawCombatImpacts(c: Ctx, t: BellTower) {
  // 1) Expanding shockwave rings
  for (const rg of t.impactRings) {
    const a = max(0, min(1, rg.life / rg.maxLife))
    c.save()
    c.globalAlpha = a * 0.92
    c.strokeStyle = rg.color
    c.lineWidth = 2.5 + a * 5.5
    c.beginPath()
    c.arc(rg.x, rg.y, rg.r, 0, TAU)
    c.stroke()
    c.restore()
  }

  // 2) Crisp diagonal blade-impact flashes
  for (const sl of t.impactSlashes) {
    const a = max(0, min(1, sl.life / sl.maxLife))
    c.save()
    c.translate(sl.x, sl.y)
    c.rotate(sl.angle)
    c.globalAlpha = a
    c.fillStyle = sl.color
    c.beginPath()
    c.moveTo(-sl.length * 0.5, 0)
    c.quadraticCurveTo(0, -8 * a - 2, sl.length * 0.5, 0)
    c.quadraticCurveTo(0, 8 * a + 2, -sl.length * 0.5, 0)
    c.closePath()
    c.fill()
    c.restore()
  }

  // 3) Directional prism crystal shards & sparks
  for (const sp of t.impactSparks) {
    const a = max(0, min(1, sp.life / sp.maxLife))
    c.save()
    c.translate(sp.x, sp.y)
    c.rotate(sp.rot)
    c.globalAlpha = a
    c.fillStyle = sp.color
    c.beginPath()
    c.moveTo(0, -sp.size)
    c.lineTo(sp.size * 0.45, 0)
    c.lineTo(0, sp.size)
    c.lineTo(-sp.size * 0.45, 0)
    c.closePath()
    c.fill()
    c.restore()
  }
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
    c.fillText(hasWatch ? 'K 回溯脆铃' : '需先拾取手表', 20, -80)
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

  // Lower iron arcs (Gap 0->1: 420 -> Fe 1 -> Fe 2 -> 1380, aligned by B slot)
  const b0 = t.bells[0]!, b1 = t.bells[1]!
  if (b1.x > cam - 400 && b0.x < cam + width + 500) {
    drawArcLink(c, 412, 668, b0.x, b0.y - 26, time, b0.x - 412 <= IRON_ARC_REACH)
    drawArcLink(c, b0.x, b0.y - 34, b1.x, b1.y - 34, time, Math.abs(b1.x - b0.x) <= IRON_ARC_REACH)
    drawArcLink(c, b1.x, b1.y - 34, 1398, 372, time, 1398 - b1.x <= IRON_ARC_REACH)
  }

  // Upper iron arcs (Gap 4->5: 4920 -> Fe 3 -> Fe 4 -> 5880, aligned by C slot)
  const b6 = t.bells[6]!, b7 = t.bells[7]!
  if (b7.x > cam - 400 && b6.x < cam + width + 500) {
    drawArcLink(c, 4910, -536, b6.x, b6.y - 26, time, b6.x - 4910 <= IRON_ARC_REACH)
    drawArcLink(c, b6.x, b6.y - 34, b7.x, b7.y - 34, time, Math.abs(b7.x - b6.x) <= IRON_ARC_REACH)
    drawArcLink(c, b7.x, b7.y - 34, 5895, -756, time, 5895 - b7.x <= IRON_ARC_REACH)
  }

  for (let i = 0; i < t.bells.length; i++) {
    const b = t.bells[i]!
    const x = b.x, y = b.y
    if (x < cam - 550 || x > cam + width + 180) continue
    const glass = t.glass.find(g => g.id === b.id)
    const isLowerIron = i < 2
    const isUpperIron = i >= 6
    if ((i === 2 || i === 4) && i + 1 < t.bells.length) {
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
      if (glass || isLowerIron || isUpperIron) {
        const alignedNow = isLowerIron ? t.progress.aligned : isUpperIron ? t.progress.upperAligned : false
        const glow = glass ? gold : alignedNow ? mint : '#f7c487'
        dial(c, 38, time * 0.13, glow, 12)
        if (isLowerIron || isUpperIron) {
          c.fillStyle = night
          c.beginPath()
          c.roundRect(-24, -79, 48, 24, 8)
          c.fill()
          c.fillStyle = glow
          c.textAlign = 'center'
          c.font = 'bold 15px Georgia'
          c.fillText('Fe ' + (isLowerIron ? i + 1 : i - 3), 0, -62)
        }
      }
      if (t.hits.has(b.id)) star(c, 25, -30, 9, '#ffef97')
    }
    c.restore()
  }

  // Refined hand-drawn Architectural Sketch Draft Archways (Sketch #1 & #2)
  for (const wall of SKETCH_WALLS) {
    if (wall.x > cam - 260 && wall.x < cam + width + 260) {
      drawSketchArch(c, t, wall, time, preview)
    }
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
    returnPadArt(c, time, !preview && t.interaction === 'return' && t.returnPad?.slabId === pad.slabId)
    c.restore()
  }

  // Real sample enemies: 4 折光花灵 (Prism Petal Spirits) & flying crystal petals
  for (const sp of t.spirits) {
    if (sp.x < cam - 240 || sp.x > cam + width + 240) continue
    drawPrismSpirit(c, sp, prismAtlas, time, preview)
  }
  for (const pt of t.petals) {
    if (pt.x < cam - 120 || pt.x > cam + width + 120) continue
    drawPetal(c, pt)
  }

  // Juicy hit-feel VFX: shockwave rings, diagonal slash flashes, prism crystal sparks
  if (!preview) {
    drawCombatImpacts(c, t)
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
