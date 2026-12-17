import type { DimensionAdapter } from '../bridge/runtime.ts'

// Bake the mountain silhouettes once per viewport. Only wisps and embers animate.
function landscape(ctx: CanvasRenderingContext2D, w: number) {
  const h = 900
  let seed = 17
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const line = (color: string, width: number, ...points: number[]) => {
    ctx.beginPath()
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  const fill = (color: string, ...points: number[]) => {
    ctx.beginPath()
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
    ctx.fillStyle = color
    ctx.fill()
  }
  const dot = (x: number, y: number, r: number, color: string) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  const sky = ctx.createLinearGradient(0, 0, 0, 690)
  for (const [i, c] of ['#25215b', '#805593', '#e78390', '#ffb17d', '#ffe9aa'].entries())
    sky.addColorStop(i / 4, c)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 240; i++) dot(rand() * w, rand() * 370, rand() * 1.45, '#fff7e293')
  const sun = w * 0.61
  const glow = ctx.createRadialGradient(sun, 320, 60, sun, 320, 300)
  glow.addColorStop(0, '#ffefa2aa')
  glow.addColorStop(1, '#ffe38b00')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  dot(sun, 320, Math.min(106, w * 0.155), '#fff3bf')
  for (let i = 0; i < 62; i++) {
    const x = rand() * w,
      y = 130 + rand() * 325,
      d = rand() * 235
    fill('#ffdbb642', x - d, y, x, y - 2 - rand() * 6, x + d * 0.65, y - 9, x + d, y - 6)
  }
  for (let i = 0; i < 8; i++) {
    const x = w * 0.36 + rand() * 130,
      y = 190 + rand() * 80
    line('#36214faa', 1.7, x - 9, y - 4, x, y, x + 6, y - 6)
  }
  function pine(x: number, y: number, size: number, color: string) {
    line(color, size * 0.035, x, y, x, y - size)
    for (let i = 0; i < 10; i++) {
      const a = y - size + size * i * 0.075,
        b = size * (0.025 + 0.016 * i)
      fill(
        color,
        x,
        a - size * 0.04,
        x - b,
        a + size * 0.19,
        x,
        a + size * 0.14,
        x + b * 0.9,
        a + size * 0.2,
      )
    }
  }
  const layers = ['#cc7782', '#995b80', '#654772', '#403360', '#29234a']
  layers.forEach((color, i) => {
    const ridge: number[] = []
    for (let x = -10; x < w + 24; x += 9) {
      const y =
        443 +
        i * 66 -
        Math.abs(x / w - 0.56) * 255 +
        53 * Math.sin(x * 0.008 + i * 2) +
        23 * Math.cos(x * 0.019 - i) +
        rand() * 12
      ridge.push(x, y)
      if (i > 1) pine(x, y + 8, 9 + rand() * i * 10, color)
    }
    fill(color, ...ridge, w + 30, h, -10, h)
    if (i < 3)
      for (let j = 0; j < 22; j++) {
        const x = rand() * w,
          y = 440 + i * 68 + rand() * 110
        fill('#ffd1aa33', x - 240, y + 9, x, y, x + 245, y)
      }
  })
  const ink = '#161632',
    rim = '#d96b54'
  const gate = w * 0.78,
    scale = Math.min(1, w / 1030)
  ctx.save()
  ctx.translate(gate, 605)
  ctx.scale(scale, scale)
  for (const x of [-89, 89]) {
    fill('#63263e', x * 0.88 - 10, -242, x * 0.88 + 10, -242, x + 14, 0, x - 14, 0)
    line(rim, 4, x * 0.88 - 10, -227, x - 14, 0)
    fill(ink, x - 17, -50, x + 17, -50, x + 20, 0, x - 20, 0)
  }
  fill('#8a3344', -134, -247, 134, -247, 118, -222, -118, -222)
  fill(ink, -159, -275, -114, -260, 110, -260, 159, -275, 140, -246, 0, -237, -140, -246)
  line('#ffc084', 3, -159, -275, -114, -260, 110, -260, 159, -275)
  line('#62223a', 14, -121, -185, 121, -185)
  line(rim, 2, -125, -193, 125, -193)
  line(ink, 18, 0, -232, 0, -186)
  ctx.beginPath()
  ctx.moveTo(-84, -180)
  ctx.quadraticCurveTo(0, -109, 84, -180)
  ctx.strokeStyle = ink
  ctx.lineWidth = 3
  ctx.stroke()
  for (const x of [-60, -30, 0, 30, 60]) {
    const y = -145 - x * x * 0.005
    fill('#ffe2b9', x, y, x + 7, y + 7, x + 2, y + 12, x + 6, y + 20, x - 3, y + 13, x, y + 8)
  }
  ctx.restore()
  fill(
    ink,
    0,
    561,
    w * 0.17,
    594,
    w * 0.32,
    580,
    w * 0.44,
    603,
    w * 0.53,
    588,
    gate - 130 * scale,
    593,
    gate + 115 * scale,
    590,
    w,
    547,
    w,
    h,
    0,
    h,
  )
  for (let j = 0; j < 11; j++) {
    const y = 595 + j * 13 + j * j * 0.9,
      x = gate - w * 0.017 * j
    const d = (64 + j * 18) * scale
    fill('#46304a', x - d, y, x + d, y, x + d + 9, y + 8, x - d - 10, y + 8)
    line('#fa987c90', 2, x - d, y, x + d * 0.4, y)
  }
  for (let i = 0; i < 1350; i++) {
    const x = rand() * w,
      y = 604 + rand() * 118
    if (x > gate - 190 * scale && x < gate + 80 * scale) continue
    line(ink, 2, x, y, x + rand() * 14 - 7, y - rand() * 58)
    if (rand() < 0.17) dot(x, y - 31, rand() * 2.4, '#e76c68')
  }
  for (const [x, y, size] of [
    [0, 670, 610],
    [0.09, 660, 400],
    [0.16, 640, 225],
    [0.99, 680, 557],
    [0.94, 640, 300],
  ] as const)
    pine(w * x, y, size * scale, ink)
  for (const x of [gate - 124 * scale, gate + 125 * scale, w * 0.3]) {
    line(ink, 9, x, 613, x, 504)
    fill(ink, x - 26, 508, x, 489, x + 26, 508, x + 14, 512, x - 14, 512)
    ctx.shadowColor = '#ff8841'
    ctx.shadowBlur = 28
    fill('#ffcf79', x - 12, 512, x + 12, 512, x + 10, 540, x - 10, 540)
    ctx.shadowBlur = 0
    line('#8c4242', 2, x, 512, x, 540)
  }
}

export function mount(canvas: HTMLCanvasElement): DimensionAdapter {
  const ctx = canvas.getContext('2d')!
  const backdrop = document.createElement('canvas')
  let w = 0,
    t = 0,
    painted = false
  return {
    resize({ width, height, dpr }) {
      w = (900 * width) / height
      if (
        painted &&
        canvas.width === Math.round(width * dpr) &&
        canvas.height === Math.round(height * dpr)
      )
        return
      canvas.width = backdrop.width = Math.round(width * dpr)
      canvas.height = backdrop.height = Math.round(height * dpr)
      const off = backdrop.getContext('2d')!
      off.scale(canvas.width / w, canvas.height / 900)
      landscape(off, w)
      painted = true
    },
    update({ dt, pointer }) {
      t += dt
      ctx.drawImage(backdrop, 0, 0)
      ctx.save()
      ctx.scale(canvas.width / w, canvas.height / 900)
      for (let i = 1; i <= 85; i++) {
        const x = ((i * 317.1 + t * 8) % w) + Math.sin(i + t) * 15 + pointer.x * 8
        const y = 800 - ((i * 43 + t * 13) % 480)
        ctx.fillStyle = 'rgba(255,208,130,' + (0.48 + 0.4 * Math.sin(i + t * 2)) + ')'
        ctx.beginPath()
        ctx.arc(x, y, 1 + (i % 3) * 0.65, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    },
    dispose() {
      backdrop.width = backdrop.height = 0
    },
  }
}
