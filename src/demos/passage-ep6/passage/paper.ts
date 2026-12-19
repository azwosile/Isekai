export const WIDTH = 1920, HEIGHT = 1080
export const flash = 2.93, feed = 4.57, escape = 6.42, fall = 8.13, land = 8.46, flatten = 10.64, arrival = 14.8
const { PI, cos, sin } = Math, turn = 2 * PI
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export function smooth(a: number, b: number, t: number) {
  const k = clamp((t - a) / (b - a))
  return k * k * (3 - 2 * k)
}
type C = CanvasRenderingContext2D
export function sheet(w = WIDTH, h = HEIGHT) {
  const o = document.createElement('canvas')
  o.width = w
  o.height = h
  return o.getContext('2d', { alpha: true })!
}
export function star(d: C, x: number, y: number, r: number, color: string, k = 1.4) {
  d.beginPath()
  for (let j = 0; j < 8; j++) {
    const a = (j * PI) / 4, l = j % 2 ? r * 0.258 : r
    d.lineTo(x + l * cos(a), y + k * l * sin(a))
  }
  d.closePath()
  d.fillStyle = color
  d.fill()
}
export function ring(c: C, x: number, y: number, r: number, col: string, w = 2, start = 0, end = turn) {
  c.beginPath()
  c.arc(x, y, r, start, end)
  c.strokeStyle = col
  c.lineWidth = w
  c.stroke()
}
export function glow(c: C, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}
export function leaf(c: C, x: number, y: number, size: number, angle: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(size, size)
  glow(c, 0, 0, 1.53, '#ffd55f86')
  path(c, [-1, 0, -0.4, -0.58, 0.44, -0.43, 1, 0, 0.33, 0.28, -0.44, 0.51], '#ffad2c')
  path(c, [-1, 0, -0.4, -0.58, 0.44, -0.43, 1, 0], '#ffe183')
  path(c, [-1, 0, 0.36, 0.035, -0.44, 0.51], '#d84d23')
  line(c, -1.34, 0.1, 0.76, -0.028, '#fff6bc', 0.051)
  c.restore()
}

// Match the actual first landing in the 1600 x 900 run.
export const startX = -119, ground = 792, meetX = 222
function path(c: C, points: number[], color: string) {
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!)
  c.closePath()
  c.fillStyle = color
  c.fill()
}
function line(c: C, x: number, y: number, u: number, v: number, col: string, w: number) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.strokeStyle = col
  c.lineWidth = w
  c.stroke()
}
