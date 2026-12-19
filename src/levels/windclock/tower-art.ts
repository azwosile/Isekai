import { IRON_TARGETS, NODES, type BellTower } from './tower.ts'

const { PI, sin, cos, abs } = Math
const gold = '#ffe19f'
const mint = '#aafff1'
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

function brokenBell(c: Ctx, restored: number, time: number, near: boolean) {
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
  c.fillStyle = '#142c4d88'
  c.beginPath()
  c.arc(0, 0, 41, 0, TAU)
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
    c.roundRect(-66, -99, 132, 37, 12)
    c.fill()
    c.strokeStyle = gold
    c.lineWidth = 1.5
    c.stroke()
    c.fillStyle = gold
    c.textAlign = 'center'
    c.font = 'bold 19px "Microsoft YaHei", sans-serif'
    c.fillText('脆风铃', 0, -74)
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

export function drawTower(c: Ctx, t: BellTower, time: number, cam: number, width: number, preview: boolean) {
  c.save()
  c.lineJoin = 'round'
  // Constellations behind each pair indicate the intended arc and the
  // distance the magnet still has to pull, even in the thumbnail on the desk.
  for (let i = 0; i < t.bells.length; i++) {
    const b = t.bells[i]!
    const x = b.x, y = b.y
    if (x < cam - 550 || x > cam + width + 180) continue
    const glass = t.glass.find(g => g.id === b.id)
    if (i < 2) {
      const aim = IRON_TARGETS.slot_b[i]!
      if (abs(aim - x) > 6) {
        c.setLineDash([9, 6])
        ring(c, aim, y, 42, '#fff6c4', 3.6)
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(aim, y)
        c.stroke()
        c.setLineDash([])
      }
    }
    if (i % 2 === 0) {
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
    if (glass?.broken) brokenBell(c, glass.integrity, time, !preview && t.nearestGlass() === glass)
    else {
      // Hanging filaments and little brass drop beads.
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
  for (const n of NODES) {
    if (n.x < cam - 150 || n.x > cam + width + 150) continue
    c.save()
    c.translate(n.x, n.y)
    node(c, n.level, time, t.progress.level >= n.level)
    c.restore()
  }
  c.restore()
}
