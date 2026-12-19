// CSS pixels describe framing. Only the backing buffers follow display density
// and the GPU budget. A scale of 1 means native pixels up to the tier's limit.
type Quality = 0 | 1 | 2
const roomPixels = [1600 * 900, 1920 * 1200, 2560 * 1600] as const
const paperWidths = [1920, 2560, 3840] as const
export const filmWidths = [1600, 1920, 2560] as const

export function roomPixelRatio(width: number, height: number, density: number, tier: Quality, scale: number, apartment = false) {
  // Protect the close-up face and hair at 125% display scaling.
  const pixels = apartment && tier === 1 ? 2_880_000 : roomPixels[tier]
  const budget = Math.sqrt(pixels / Math.max(1, width * height))
  return Math.min(density, 2, budget) * (tier === 2 ? 1 : scale)
}

// Use the same 16:9 framing as the last frame of the photo transition.
export function paperViewport(w: number, h: number, density: number, tier: Quality) {
  const width = Math.min(w, h * 16 / 9)
  const height = width * 9 / 16
  return { width, height, dpr: Math.min(density, 2, paperWidths[tier] / Math.max(1, width)) }
}
