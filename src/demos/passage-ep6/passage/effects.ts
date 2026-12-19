import * as T from 'three'
import { knockTimes } from './instant.ts'
import { clamp, flash, star, glow, smooth as S } from './paper.ts'
import { starDust } from './leaf.ts'
import { v } from './workshop.ts'

const { PI, sin, cos } = Math
function focus(c: CanvasRenderingContext2D, t: number) {
  c.save()
  c.lineWidth = 3
  c.shadowColor = '#112943'
  c.shadowBlur = 6
  function corners(x: number, y: number, dx: number, dy: number, r: number) {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const a = x + dx * sx, b = y + dy * sy
        c.beginPath()
        c.moveTo(a - sx * r, b)
        c.lineTo(a, b)
        c.lineTo(a, b - sy * r)
        c.stroke()
      }
    }
  }
  c.fillStyle = c.strokeStyle = '#fff9dc'
  corners(960, 540, 892, 480, 56)
  c.font = '600 25px Consolas,monospace'
  c.fillText('01   /   SELFIE', 114, 135)
  c.fillText('F 2.0     1/125', 114, 964)
  c.fillText('ISO  400', 1680, 964)
  c.strokeRect(1728, 108, 61, 27)
  c.fillRect(1790, 116, 5, 12)
  for (let i = 0; i < 3; i++) c.fillRect(1734 + i * 17, 114, 14, 15)
  const k = S(2.146, 2.62, t)
  c.lineWidth = 3
  c.fillStyle = c.strokeStyle = k > 0.93 ? '#90ffdb' : '#fffcee'
  corners(960, 454, 354 - 113 * k, 355 - 127 * k, 37)
  c.fillText(k > 0.93 ? 'AF-L' : 'AF-S', 114, 928)
  if (k > 0.93) star(c, 216, 918, 9, '#90ffdb')
  c.restore()
}
export function overlays(
  ctx: CanvasRenderingContext2D,
  t: number,
  cam: T.PerspectiveCamera,
  sheet: T.Group,
  center: T.Vector3,
  scale: number,
  heroX: number,
  travel: number,
  cover = false,
) {
  const w = ctx.canvas.width, h = ctx.canvas.height
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  ctx.scale(w / 1920, h / 1080)
  if (t < 12.32) {
    const edge = ctx.createRadialGradient(960, 501, 407, 960, 504, 1160)
    edge.addColorStop(0, '#09182f00')
    edge.addColorStop(1, '#0d132786')
    ctx.globalAlpha = (cover ? 0.97 : 0.61) * (1 - S(10.16, 12.32, t))
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, 1920, 1080)
    ctx.globalAlpha = 1
  }
  if (!cover && t >= 2.146 && t < flash) focus(ctx, t)
  if (t > 11.038 && travel < 0.65) {
    const k = (scale * 1920) / (2 * cam.aspect * Math.tan((PI * cam.fov) / 360) * cam.position.distanceTo(center))
    const a = center.clone().project(cam)
    ctx.save()
    ctx.translate(960 * (1 + a.x), 540 * (1 - a.y))
    ctx.scale(k, k)
    ctx.translate(0, -540)
    if (t < 14.9) starDust(ctx, t)
    const faded = 1 - S(0.06, 0.56, travel)
    ctx.globalAlpha = S(11.26, 11.72, t) * faded
    for (let j = 0; j < 18; j++) {
      const y = (1201 * j + 159 * t) % 1080
      star(ctx, sin(j * 5 + t * 1.64) * 15, y, 2.6 + 2.56 * sin(j * 2.37 + t * 5.2), '#fff4be')
    }
    if (t >= 14.8 && Math.abs(heroX) < 160) {
      glow(ctx, 0, 786, 85, '#ffb7486f')
      star(ctx, 0, 787, 12, '#fffee1', 2.5)
    }
    ctx.restore()
  }
  if (t > 6.95 && t < 8.44) {
    ctx.save()
    for (const [i, a] of knockTimes.entries()) {
      const k = clamp((t - a + 0.018) / 0.292)
      if (k === 0 || k === 1) continue
      const p = sheet.localToWorld(v(i === 1 ? 0.04 : -0.04, 0.002, 0.002)).project(cam)
      const x = 960 * (1 + p.x), y = 540 * (1 - p.y)
      ctx.globalAlpha = (1 - k) ** 1.22
      for (let j = 0; j < 7; j++) {
        const angle = (2 * PI * j) / 7, r = 35 + 98 * k
        star(ctx, x + cos(angle) * r, y + sin(angle) * r, 11 * (1 - k), '#ffedae')
      }
      ctx.strokeStyle = '#fff9d7'
      ctx.lineWidth = 4 * (1 - k)
      ctx.beginPath()
      ctx.arc(x, y, 13 + 114 * k, 0, 2 * PI)
      ctx.stroke()
    }
    ctx.restore()
  }
  if (t > flash - 0.061 && t < flash + 0.316) {
    ctx.globalAlpha = S(flash - 0.061, flash, t) * (1 - S(flash + 0.054, flash + 0.316, t))
    ctx.fillStyle = '#fff9ec'
    ctx.fillRect(0, 0, 1920, 1080)
  }
  ctx.restore()
}
