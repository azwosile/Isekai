// Positions are in room pixels relative to the 6-2 terminal. The autumn bell
// hangs on the right, so the negative appears across the gap on the left.
type Ink = CanvasRenderingContext2D
const smooth = (a: number, b: number, t: number) => {
  const p = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return p * p * (3 - 2 * p)
}

// Crop and key only the three poses used here. The coloured masks also give
// the fleeing silhouette its magenta outline without a full-frame filter.
const poses = {
  idle: [129, 7, 152, 346, 87, 122],
  reach: [1174, 726, 214, 350, 96, 122],
  dash: [401, 782, 300, 256, 165, 91],
} as const
type Pose = keyof typeof poses
const sprites = new WeakMap<HTMLImageElement, Map<Pose, ReturnType<typeof keyPose>>>()

function keyPose(image: HTMLImageElement, pose: Pose) {
  const [x, y, w, h, anchor, height] = poses[pose]
  const figure = document.createElement('canvas')
  figure.width = w
  figure.height = h
  const g = figure.getContext('2d')!
  g.drawImage(image, x, y, w, h, 0, 0, w, h)
  const pixels = g.getImageData(0, 0, w, h)
  const a = pixels.data
  for (let i = 0; i < a.length; i += 4) {
    const rb = Math.max(a[i]!, a[i + 2]!)
    const green = a[i + 1]! - rb
    if (green <= 8) continue
    a[i + 1] = rb + 8
    a[i + 3] = a[i + 3]! * (1 - smooth(8, 100, green))
  }
  g.putImageData(pixels, 0, 0)
  const mask = document.createElement('canvas')
  mask.width = w
  mask.height = h
  const m = mask.getContext('2d')!
  m.drawImage(figure, 0, 0)
  m.globalCompositeOperation = 'source-in'
  m.fillStyle = '#ff338f'
  m.fillRect(0, 0, w, h)
  return { figure, mask, left: -anchor * height / h, width: w * height / h, height }
}

function negative(ctx: Ink, image: HTMLImageElement, t: number) {
  let cache = sprites.get(image)
  if (!cache) sprites.set(image, cache = new Map())
  const leap = smooth(0.20, 0.47, t)
  const flee = smooth(0.84, 1.20, t)
  const pose = t < 0.53 ? 'idle' : t < 0.89 ? 'reach' : 'dash'
  if (!cache.has(pose)) cache.set(pose, keyPose(image, pose))
  const { figure, mask, left, width, height } = cache.get(pose)!
  const opacity = smooth(0.20, 0.35, t) * (1 - smooth(1.02, 1.20, t))
  const lean = smooth(0.50, 0.70, t)
  ctx.save()
  ctx.translate(-349 + 69 * leap + 14 * lean - 182 * flee, -5 - 25 * leap - 48 * flee)
  ctx.scale(pose === 'dash' ? -1 : 1, 1)
  const blur = Math.sin(leap * Math.PI) + Math.sin(flee * Math.PI)
  for (let i = 3; i > 0 && blur > 0.01; i--) {
    ctx.globalAlpha = opacity * blur * (4 - i) * 0.13
    ctx.drawImage(mask, left - i * 25 * blur, -height + i * 6, width, height)
  }
  ctx.globalAlpha = opacity
  ctx.shadowColor = '#ff3395'
  ctx.shadowBlur = 12
  ctx.drawImage(mask, left - 2, -height - 2, width + 4, height + 4)
  ctx.shadowBlur = 0
  ctx.drawImage(figure, left, -height, width, height)
  ctx.restore()
}

// Both lips follow the same torn fibres. They spring apart, then leave a
// hairline split on the photograph when it becomes the tabletop texture.
function split(open: number) {
  const path = new Path2D()
  const count = 52
  for (const side of [-1, 1]) {
    for (let i = 0; i <= count; i++) {
      const p = side < 0 ? i / count : 1 - i / count
      const edge = Math.sin(Math.PI * p)
      const fibres = 7 * Math.sin(54 * p) + 4 * Math.sin(131 * p) + 13 * Math.sin(17 * p)
      const width = (6 + open * (99 + 11 * Math.sin(p * 23 + side))) * edge
      const px = -211 - 191 * p + fibres + side * width
      const py = -226 + p * 243 + side * width * 0.24
      if (side < 0 && i === 0) path.moveTo(px, py)
      else path.lineTo(px, py)
    }
  }
  path.closePath()
  return path
}

// Capture the painted sky BEFORE drawing the fracture. The piece that gets
// pulled away carries the actual colour and scenery directly under her hand.
let chip: HTMLCanvasElement | undefined
function pullPaper(ctx: Ink, t: number, x: number, y: number, unit: number) {
  const u = smooth(0.73, 1.14, t)
  if (!chip) {
    chip = document.createElement('canvas')
    chip.width = 128
    chip.height = 200
  }
  chip.getContext('2d')!.drawImage(ctx.canvas, x - 228 * unit, y - 151 * unit, 64 * unit, 100 * unit, 0, 0, 128, 200)
  return () => {
    ctx.save()
    ctx.globalAlpha = smooth(0.57, 0.69, t) * (1 - smooth(1.02, 1.14, t))
    ctx.translate(-228 - 139 * u, -104 - 42 * u)
    ctx.rotate(-0.6 * u)
    const shape = new Path2D('M0 0L23 -29L24 -24L52 -47L45 -21L62 -25L48 -2L54 11L46 8L30 51L23 32L15 33Z')
    ctx.lineWidth = 4
    ctx.strokeStyle = '#fff3df'
    ctx.shadowBlur = 8
    ctx.shadowColor = '#4e154f'
    ctx.stroke(shape)
    ctx.shadowBlur = 0
    ctx.clip(shape)
    ctx.drawImage(chip!, 0, -47, 64, 100)
    const fold = ctx.createLinearGradient(0, 0, 61, 16)
    fold.addColorStop(0, '#ffedad')
    fold.addColorStop(0.24, '#fff9df')
    fold.addColorStop(0.26, '#73547d80')
    fold.addColorStop(0.8, '#f5d9c12b')
    fold.addColorStop(1, '#fff8dc')
    ctx.fillStyle = fold
    ctx.fill(shape)
    ctx.restore()
  }
}

function scraps(ctx: Ink, t: number) {
  // Each scrap tumbles about a different fold, with a warm paper front
  // and blue-grey reverse. All paths are seekable during a replay.
  for (let i = 0; i < 17; i++) {
    const age = (t - 0.76 - (i % 5) * 0.041) / 0.57
    if (age <= 0 || age >= 1) continue
    const n = i * 2.4
    const face = Math.cos(n + age * 9)
    const r = 3 + i % 6
    ctx.save()
    ctx.globalAlpha = Math.sin(Math.PI * age)
    ctx.translate(-239 - age * (72 + Math.sin(n) * 149), -101 + age * Math.cos(n) * 88 + age * age * 137)
    ctx.rotate(n + age * 5)
    ctx.scale(r, r * face)
    ctx.fillStyle = face > 0 ? '#fff3cb' : '#ae8cbc'
    ctx.beginPath()
    ctx.moveTo(-1, -0.36)
    ctx.lineTo(0.26, -0.78)
    ctx.lineTo(1, 0.27)
    ctx.lineTo(-0.37, 0.49)
    ctx.fill()
    ctx.restore()
  }
}

export function drawRift(ctx: Ink, atlas: HTMLImageElement | null, t: number, x: number, y: number, unit: number): void {
  if (!(t > 0) || !(unit > 0)) return
  const open = smooth(0.10, 0.40, t) * (1 - smooth(1.00, 1.42, t))
  const snap = Math.exp(-(((t - 0.86) / 0.074) ** 2))
  const scar = smooth(1.08, 1.50, t)
  ctx.save()
  ctx.setTransform(unit, 0, 0, unit, x, y)
  const pull = t > 0.57 && t < 1.14 ? pullPaper(ctx, t, x, y, unit) : null
  ctx.save()
  ctx.translate(-302, -103)
  const size = smooth(0, 0.20, t) * (1 - scar * 0.51)
  ctx.scale(size, size)
  ctx.translate(302, 103)
  ctx.globalAlpha = 1 - scar * 0.37
  const gap = split(open)
  const night = ctx.createRadialGradient(-287, -104, 9, -287, -104, 157)
  night.addColorStop(0, '#704086')
  night.addColorStop(0.6, '#261637')
  night.addColorStop(1, '#100b24')
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff1da'
  ctx.lineWidth = 6 + snap * 6
  ctx.shadowColor = '#651148'
  ctx.shadowBlur = (13 + snap * 18) * unit
  ctx.stroke(gap)
  ctx.shadowBlur = 0
  ctx.fillStyle = night
  ctx.fill(gap)
  ctx.lineWidth = 1.8
  ctx.strokeStyle = '#ff719d'
  ctx.stroke(gap)
  ctx.save()
  ctx.clip(gap)
  for (let i = 0; i < 39; i++) {
    const px = -406 + ((i * 59 + 220 - Math.min(t, 1.5) * 39) % 220)
    const py = -209 + (i * 83) % 216
    ctx.fillStyle = i % 4 ? '#e9dbff99' : '#ff86b9'
    ctx.fillRect(px, py, 1.7 + snap * 12, 1.5)
  }
  ctx.restore()
  ctx.restore()

  pull?.()
  if (t > 0.20 && t < 1.20 && atlas?.naturalWidth) {
    negative(ctx, atlas, t)
  }
  if (t > 0.76 && t < 1.50) scraps(ctx, t)
  ctx.restore()
}
