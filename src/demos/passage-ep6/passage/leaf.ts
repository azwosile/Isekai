import { star, ring, leaf, lerp, clamp, smooth } from './paper.ts'
const { PI, cos, sin } = Math
export function starDust(ctx: CanvasRenderingContext2D, t: number) {
  // A leaf flies the wrong way, from the forest into the room.
  const u = clamp((t - 11.04) / 1.225)
  const flight = (a: number) =>
    [lerp(780, -513, a) + 59 * sin(PI * 4 * a), 288 + 488 * a - 93 * sin(PI * 3 * a)] as const
  if (t > 11.04 && t < 14.41) {
    ctx.save()
    ctx.globalAlpha = 1 - smooth(13.45, 14.37, t)
    for (let j = 1; j <= 21; j++) {
      const [x, y] = flight(clamp(u - 0.007 * j))
      star(ctx, x + 18 * sin(3 * j), y + 14 * sin(j * 4.2), (1 - j / 22) * 8 * (1 - smooth(0.81, 1, u)), '#fff9ac')
    }
    const [x, y] = flight(u)
    leaf(ctx, x, y, 46 - 9 * u, 9.88 * u + 0.7 * sin(t * 4.11))
    ctx.restore()
  }
  for (const [a, y] of [
    [11.84, 613],
    [13.235, 396],
    [14.244, 396],
  ] as const) {
    const k = clamp((t - a) / 0.535)
    if (!k || k === 1) continue
    ctx.save()
    ctx.globalAlpha = (1 - k) ** 1.5
    ring(ctx, 0, y, 14 + k * 85, '#fffbd0', 4 - k * 3)
    for (let j = 0; j < 11; j++) {
      star(ctx, cos(j * 2.391) * k * 146, y + sin(j * 2.391) * k * 117, 12 * (1 - k), '#fffaa6')
    }
    ctx.restore()
  }
}
