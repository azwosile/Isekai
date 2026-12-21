/**
 * Fresh (清新绘本风) lineless gouache 2D renderer for the expanded 6-section 《四季回廊》.
 * Renders all interlocking seasonal setpieces with crisp off-season dormant outlines:
 * Blossom Buds & Updrafts, Spring Vine Chimes, Summer Sinking Lotus Pads & Melted Icicles/Barriers,
 * Autumn Golden Gale Tailwinds & Crumbling Leaf Ledges, Winter Ice-Slide Boost & Snow-Capped Thorns & Frozen Guards.
 */

import {
  COURSE_TERMINAL,
  COURSE_WORLD_END,
  COURSE_WORLD_HEIGHT,
  CRUMBLE_DURATION,
  LOTUS_SINK_DURATION,
  SEASON_META,
  SEASON_ORDER,
  SWING_DURATION,
  findTargetBell,
  findTargetGuard,
  getActiveRoom,
  groundedAt,
  isBellActive,
  isSlabSolid,
  roomRequirementsMet,
  type BlossomBud,
  type CourseRoom,
  type HangingIcicle,
  type IceBarrier,
  type SeasonBell,
  type SeasonId,
  type SeasonLeaf,
  type SeasonSimulation,
  type SeasonSlab,
  type SimEvent,
  type SnapshotGuard,
  type TailwindTunnel,
} from '../../src/world2d/season-course.ts'

export interface Assets2D {
  sky: string
  frost: string
  mini: string
  ruins: string
  stone: string
}

export interface Render2DOptions {
  readonly hideActor?: boolean
  readonly hideHints?: boolean
  readonly hideTerminalBadge?: boolean
  /** Optional local course additions. Called in world space, beneath the actor. */
  readonly drawCourse?: (ctx: CanvasRenderingContext2D) => void
  readonly terminal?: { readonly x: number; readonly y: number }
}

interface FlareFx {
  x: number
  y: number
  size: number
  color: string
  kind: 'star' | 'chord' | 'land' | 'dash' | 'petal' | 'frost' | 'season'
  duration: number
  t: number
}

interface DustFx {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  t: number
  life: number
  color: string
  shape?: 'dot' | 'spark' | 'petal' | 'shard'
  rot?: number
}

interface GhostFx {
  x: number
  y: number
  face: number
  t: number
}

const PI = Math.PI
const TAU = PI * 2
const { abs, sin, cos, min, max } = Math
const clamp = (v: number, lo: number, hi: number) => max(lo, min(hi, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

const MINI_POSES: readonly (readonly [number, number, number, number, number, number])[] = [
  [129, 7, 152, 346, 216, 120],
  [491, 7, 153, 346, 578, 120],
  [788, 6, 224, 329, 917, 115],
  [1146, 9, 207, 343, 1275, 119],
  [64, 365, 282, 320, 220, 111],
  [432, 366, 221, 339, 563, 116],
  [781, 365, 275, 326, 929, 113],
  [1156, 365, 216, 348, 1275, 116],
  [63, 792, 235, 281, 206, 92],
  [401, 782, 300, 256, 566, 84],
  [774, 723, 259, 340, 919, 116],
  [1174, 726, 214, 350, 1270, 120],
]

const RUINS_CUTS: readonly (readonly [number, number, number, number, number])[] = [
  [24, 22, 1490, 442, 8],
  [55, 545, 663, 201, 8],
  [825, 545, 652, 201, 8],
  [8, 765, 1512, 256, 0],
]

const STONE_GRADES: Record<SeasonId, { low: number; mid: number; high: number; strength: number }> = {
  spring: { low: 0x2c565e, mid: 0x7aa98f, high: 0xfff3eb, strength: 0.56 },
  summer: { low: 0x1a4f70, mid: 0x579ea8, high: 0xfff8de, strength: 0.52 },
  autumn: { low: 0x24405d, mid: 0x5b9591, high: 0xfff2c0, strength: 0.48 },
  winter: { low: 0x444564, mid: 0x9896af, high: 0xfff7f4, strength: 0.79 },
}

export interface SlabHintBadge {
  readonly key: string
  readonly text: string
  readonly bg: string
  readonly offsetY: number
}

/** Diegetic hint badge for mechanically special slabs. Keyed by slab kind, never by slab id. */
export function slabHintBadge(s: SeasonSlab): SlabHintBadge | null {
  if (s.kind === 'lotus') return { key: '2', text: '夏 · 荷叶浮台', bg: 'rgba(26, 118, 106, 0.88)', offsetY: 32 }
  if (s.kind === 'crumbling') return { key: '3', text: '秋 · 落叶脆板', bg: 'rgba(138, 82, 22, 0.88)', offsetY: 30 }
  return null
}

interface SkylineTower {
  readonly x: number
  readonly w: number
  readonly h: number
  readonly kind: 0 | 1 | 2 | 3
}

/** Deterministic cool-skyline layouts, built once at module load (never re-randomised per frame). */
function makeSkyline(seed: number): SkylineTower[] {
  let r = seed
  const next = () => {
    r = (r * 16807) % 2147483647
    return r / 2147483647
  }
  const towers: SkylineTower[] = []
  let x = 8
  while (x < 1080) {
    const kind = Math.floor(next() * 4) as SkylineTower['kind']
    const w = (kind === 1 ? 94 : kind === 2 ? 86 : kind === 3 ? 44 : 64) + next() * 36
    const h = (kind === 1 ? 148 : kind === 2 ? 98 : kind === 3 ? 178 : 118) + next() * 66
    towers.push({ x, w, h, kind })
    x += w + 16 + next() * 34
  }
  return towers
}

const SKYLINE_TILE = 1240
const SKYLINE_FAR = makeSkyline(1907)
const SKYLINE_NEAR = makeSkyline(4217)

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to decode embedded 2D asset'))
    img.src = src
  })
}

function chromaKeySprite(image: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = image.width
  c.height = image.height
  const g = c.getContext('2d')!
  g.drawImage(image, 0, 0)
  const pixels = g.getImageData(0, 0, image.width, image.height)
  const a = pixels.data
  for (let i = 0; i < a.length; i += 4) {
    const excess = a[i + 1]! - max(a[i]!, a[i + 2]!)
    if (excess > 115) a[i + 3] = 0
    else if (excess > 10) {
      a[i + 1] = max(a[i]!, a[i + 2]!) + min(8, excess)
      a[i + 3] = 255 * clamp((115 - excess) / 86, 0, 1)
    }
  }
  g.putImageData(pixels, 0, 0)
  return c
}

function makeGradedStoneAtlas(ruinsCanvas: HTMLCanvasElement): Record<SeasonId, HTMLCanvasElement> {
  const w = 1152
  const h = 768
  const base = document.createElement('canvas')
  base.width = w
  base.height = h
  const bg = base.getContext('2d')!
  bg.drawImage(ruinsCanvas, 0, 0, w, h)
  const src = bg.getImageData(0, 0, w, h).data
  const result = {} as Record<SeasonId, HTMLCanvasElement>

  for (const sId of SEASON_ORDER) {
    const grade = STONE_GRADES[sId]
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const brush = canvas.getContext('2d')!
    const out = brush.createImageData(w, h)
    const px = out.data
    const table = new Float32Array(768)
    for (let l = 0; l < 256; l++) {
      for (let c = 0; c < 3; c++) {
        const shift = 16 - c * 8
        const a = (grade.low >> shift) & 255
        const b = (grade.mid >> shift) & 255
        const d = (grade.high >> shift) & 255
        table[3 * l + c] = l < 142 ? mix(a, b, l / 142) : mix(b, d, (l - 142) / 113)
      }
    }
    for (let i = 0; i < src.length; i += 4) {
      const alpha = src[i + 3]!
      if (!alpha) continue
      const r = src[i]!
      const g = src[i + 1]!
      const b = src[i + 2]!
      const lum = (r * 54 + g * 183 + b * 19) >> 8
      const fabric = r > g * 1.42 && r > b * 1.5
      const k = fabric ? 0.24 : grade.strength
      px[i] = mix(r, table[3 * lum]!, k)
      px[i + 1] = mix(g, table[3 * lum + 1]!, k)
      px[i + 2] = mix(b, table[3 * lum + 2]!, k)
      px[i + 3] = alpha
    }
    brush.putImageData(out, 0, 0)
    result[sId] = canvas
  }
  return result
}

function makePaintedSkyCanvas(mode: 'spring' | 'summer', baseSky: HTMLImageElement): HTMLCanvasElement {
  const w = 1672
  const h = 941
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!

  // Soft, atmospheric lineless-gouache sky keeping the genuine painted temple backdrop crisp and cohesive!
  const skyGrad = g.createLinearGradient(0, 0, 0, h)
  if (mode === 'spring') {
    skyGrad.addColorStop(0, '#5ea8ba')
    skyGrad.addColorStop(0.26, '#8fcdc9')
    skyGrad.addColorStop(0.56, '#e7dfd8')
    skyGrad.addColorStop(0.78, '#f0c8d2')
    skyGrad.addColorStop(1, '#9dc2b4')
  } else {
    skyGrad.addColorStop(0, '#146cb8')
    skyGrad.addColorStop(0.3, '#2f9ad6')
    skyGrad.addColorStop(0.62, '#78cfe6')
    skyGrad.addColorStop(0.84, '#bdecf0')
    skyGrad.addColorStop(1, '#4ca2b6')
  }
  g.fillStyle = skyGrad
  g.fillRect(0, 0, w, h)

  g.save()
  g.globalAlpha = mode === 'spring' ? 0.72 : 0.74
  g.filter =
    mode === 'spring'
      ? 'hue-rotate(-28deg) saturate(0.92) brightness(1.06)'
      : 'hue-rotate(12deg) saturate(1.18) brightness(1.04)'
  g.drawImage(baseSky, 0, 0, w, h)
  g.restore()

  // Subtle seasonal atmospheric veil (no crude flat ellipses!)
  const veil = g.createLinearGradient(0, 0, 0, h)
  if (mode === 'spring') {
    veil.addColorStop(0, 'rgba(255, 224, 232, 0.16)')
    veil.addColorStop(0.52, 'rgba(255, 240, 242, 0.14)')
    veil.addColorStop(0.82, 'rgba(248, 198, 214, 0.24)')
    veil.addColorStop(1, 'rgba(136, 184, 166, 0.34)')
  } else {
    veil.addColorStop(0, 'rgba(26, 134, 218, 0.18)')
    veil.addColorStop(0.5, 'rgba(255, 250, 214, 0.08)')
    veil.addColorStop(0.82, 'rgba(116, 222, 240, 0.22)')
    veil.addColorStop(1, 'rgba(34, 128, 158, 0.38)')
  }
  g.fillStyle = veil
  g.fillRect(0, 0, w, h)

  const sunX = mode === 'spring' ? w * 0.72 : w * 0.27
  const sunY = mode === 'spring' ? h * 0.24 : h * 0.19
  const sunGlow = g.createRadialGradient(sunX, sunY, 12, sunX, sunY, mode === 'spring' ? 420 : 480)
  if (mode === 'spring') {
    sunGlow.addColorStop(0, 'rgba(255, 250, 242, 0.68)')
    sunGlow.addColorStop(0.36, 'rgba(255, 216, 226, 0.28)')
    sunGlow.addColorStop(1, 'rgba(255, 216, 226, 0)')
  } else {
    sunGlow.addColorStop(0, 'rgba(255, 254, 228, 0.76)')
    sunGlow.addColorStop(0.32, 'rgba(255, 244, 182, 0.28)')
    sunGlow.addColorStop(1, 'rgba(148, 232, 255, 0)')
  }
  g.fillStyle = sunGlow
  g.fillRect(0, 0, w, h)

  // Soft watercolor light shafts in Summer
  if (mode === 'summer') {
    g.save()
    for (let i = 0; i < 4; i++) {
      const rx = 220 + i * 330
      const rayG = g.createLinearGradient(rx, 0, rx + 260, h * 0.76)
      rayG.addColorStop(0, 'rgba(255, 252, 220, 0.14)')
      rayG.addColorStop(1, 'rgba(255, 252, 220, 0)')
      g.fillStyle = rayG
      g.beginPath()
      g.moveTo(rx - 44, 0)
      g.lineTo(rx + 84, 0)
      g.lineTo(rx + 360, h * 0.8)
      g.lineTo(rx + 180, h * 0.8)
      g.closePath()
      g.fill()
    }
    g.restore()
  }

  // Soft feathered blossom mist horizon in Spring / sunlit sea shimmer in Summer
  const mist = g.createLinearGradient(0, h * 0.66, 0, h)
  if (mode === 'spring') {
    mist.addColorStop(0, 'rgba(255, 228, 236, 0)')
    mist.addColorStop(0.55, 'rgba(248, 206, 220, 0.28)')
    mist.addColorStop(1, 'rgba(108, 162, 146, 0.56)')
  } else {
    mist.addColorStop(0, 'rgba(134, 228, 242, 0)')
    mist.addColorStop(0.55, 'rgba(72, 184, 212, 0.26)')
    mist.addColorStop(1, 'rgba(24, 102, 134, 0.56)')
  }
  g.fillStyle = mist
  g.fillRect(0, h * 0.66, w, h * 0.34)

  return c
}

function makeWashStrip(): HTMLCanvasElement {
  let rand = 19
  const next = () => {
    rand = (rand * 16807) % 2147483647
    return rand / 2147483647
  }
  const strip = document.createElement('canvas')
  strip.width = 1024
  strip.height = 184
  const g = strip.getContext('2d')!
  for (let i = 0; i < 240; i++) {
    const x = next() * 1024
    const y = 92 + sin(x * 0.01227) * 18 + (next() - 0.5) * 55
    g.save()
    g.translate(x, y)
    g.scale(2 + next() * 4, 0.35 + next() * 0.48)
    const r = 18 + next() * 36
    const shade = g.createRadialGradient(0, 0, 0, 0, 0, r)
    shade.addColorStop(0, '#fbf4df26')
    shade.addColorStop(0.76, '#f4f2ea08')
    shade.addColorStop(1, '#f4f2ea00')
    g.fillStyle = shade
    g.fillRect(-r, -r, 2 * r, 2 * r)
    g.restore()
  }
  const fade = g.createLinearGradient(0, 0, 1024, 0)
  fade.addColorStop(0, '#ffffff00')
  fade.addColorStop(0.15, '#ffffff')
  fade.addColorStop(0.85, '#ffffff')
  fade.addColorStop(1, '#ffffff00')
  g.globalCompositeOperation = 'destination-in'
  g.fillStyle = fade
  g.fillRect(0, 0, 1024, 184)
  return strip
}

export class SeasonRenderer2D {
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D
  width = 1600
  readonly height = COURSE_WORLD_HEIGHT
  scale = 1
  cam = 0
  look = 0
  lift = 0
  shake = 0
  flash = 0
  flashColor = '#fff9d7'
  clock = 0

  private readonly paths = new Map<string, Path2D>()
  private skyCache?: { ctx: CanvasRenderingContext2D; season: SeasonId; cam: number; width: number; scale: number }
  private skies!: Record<SeasonId, HTMLCanvasElement | HTMLImageElement>
  private stoneAtlases!: Record<SeasonId, HTMLCanvasElement>
  private miniSprite!: HTMLCanvasElement
  private stoneImg!: HTMLCanvasElement
  private wash!: HTMLCanvasElement
  private weights: Record<SeasonId, number> = { spring: 0, summer: 0, autumn: 1, winter: 0 }
  private targetSeason: SeasonId = 'autumn'
  private dust: DustFx[] = []
  private flashes: FlareFx[] = []
  private ghosts: GhostFx[] = []
  private flakes: { x: number; y: number; r: number; phase: number; dy: number; rate: number }[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })!
    let rand = 37
    const next = () => {
      rand = (rand * 16807) % 2147483647
      return rand / 2147483647
    }
    this.flakes = Array.from({ length: 96 }, () => ({
      x: next(),
      y: next(),
      r: 0.9 + next() * 2.7,
      phase: next() * TAU,
      dy: 14 + next() * 38,
      rate: next() + 0.3,
    }))
  }

  async init(assets: Assets2D): Promise<void> {
    const [skyImg, frostImg, miniImg, ruinsImg, stoneImg] = await Promise.all([
      loadImage(assets.sky),
      loadImage(assets.frost),
      loadImage(assets.mini),
      loadImage(assets.ruins),
      loadImage(assets.stone),
    ])
    this.miniSprite = chromaKeySprite(miniImg)
    const keyedRuins = chromaKeySprite(ruinsImg)
    this.stoneImg = chromaKeySprite(stoneImg)
    this.stoneAtlases = makeGradedStoneAtlas(keyedRuins)
    this.skies = {
      spring: makePaintedSkyCanvas('spring', skyImg),
      summer: makePaintedSkyCanvas('summer', skyImg),
      autumn: skyImg,
      winter: frostImg,
    }
    this.wash = makeWashStrip()
  }

  // Share only baked images between the two same-origin chapter canvases.
  // Camera, particles, paths, caches and simulation remain local to each view.
  get art() {
    const { skies, stoneAtlases, miniSprite, stoneImg, wash } = this
    return { skies, stoneAtlases, miniSprite, stoneImg, wash } as const
  }

  useArt(art: SeasonRenderer2D['art']): void {
    this.skies = art.skies
    this.stoneAtlases = art.stoneAtlases
    this.miniSprite = art.miniSprite
    this.stoneImg = art.stoneImg
    this.wash = art.wash
  }

  resetEffects(): void {
    this.clock = this.flash = this.look = this.shake = this.lift = 0
    this.dust.length = this.flashes.length = this.ghosts.length = 0
  }

  snapSeason(season: SeasonId): void {
    this.targetSeason = season
    for (const s of SEASON_ORDER) this.weights[s] = s === season ? 1 : 0
  }

  resize(rectW?: number, rectH?: number, maxDpr = 2, maxWidth = 2560): void {
    const rw = rectW ?? (this.canvas.clientWidth || window.innerWidth)
    const rh = rectH ?? (this.canvas.clientHeight || window.innerHeight)
    this.width = clamp((this.height * rw) / Math.max(1, rh), 1240, 2060)
    this.scale = min(window.devicePixelRatio || 1, maxDpr, maxWidth / Math.max(1, rw)) * (rh / this.height)
    const width = Math.max(1, Math.round(this.width * this.scale))
    const height = Math.max(1, Math.round(this.height * this.scale))
    if (this.canvas.width !== width) this.canvas.width = width
    if (this.canvas.height !== height) this.canvas.height = height
  }

  consumeEvents(sim: SeasonSimulation): SimEvent[] {
    const list = sim.events.splice(0)
    for (const ev of list) {
      if (ev.type === 'season') {
        this.targetSeason = ev.season
        this.flash = 0.055
        this.flashColor = SEASON_META[ev.season].rippleColor
        this.flashes.push({
          x: ev.x,
          y: ev.y,
          size: 320,
          color: SEASON_META[ev.season].rippleColor,
          kind: 'season',
          duration: 0.34,
          t: 0,
        })
        this.spray(
          ev.x,
          ev.y,
          16,
          SEASON_META[ev.season].swatch,
          1.15,
          ev.season === 'spring' ? 'petal' : ev.season === 'winter' ? 'shard' : 'spark',
        )
      } else if (ev.type === 'jump') {
        this.flashes.push({
          x: ev.x,
          y: ev.y,
          size: ev.iceBoost ? 64 : 38,
          color: ev.iceBoost ? '#d4f6ff' : '#fffce1',
          kind: ev.iceBoost ? 'frost' : 'land',
          duration: ev.iceBoost ? 0.32 : 0.24,
          t: 0,
        })
        this.spray(ev.x, ev.y - 2, ev.iceBoost ? 14 : 6, ev.iceBoost ? '#dff8ff' : '#fefce0', ev.iceBoost ? 1.05 : 0.6, ev.iceBoost ? 'shard' : 'spark')
      } else if (ev.type === 'dash') {
        this.flashes.push({ x: ev.x, y: ev.y, size: 48, color: '#c4ffff', kind: 'dash', duration: 0.22, t: 0 })
        this.spray(ev.x, ev.y, 12, '#eaffff', 0.9)
      } else if (ev.type === 'land') {
        this.flashes.push({
          x: ev.x,
          y: ev.y,
          size: clamp(ev.speed * 0.045, 22, 58),
          color: '#fffbe4',
          kind: 'land',
          duration: 0.21,
          t: 0,
        })
        this.spray(ev.x, ev.y - 3, 8, sim.season === 'winter' ? '#ffffff' : '#ffefb5', 0.48)
      } else if (ev.type === 'budBounce') {
        this.shake = 2.3
        this.flashes.push({ x: ev.x, y: ev.y - 16, size: 96, color: '#ffb8d1', kind: 'petal', duration: 0.4, t: 0 })
        this.spray(ev.x, ev.y - 16, 20, '#ffd4e5', 1.2, 'petal')
      } else if (ev.type === 'bellHit') {
        this.shake = ev.precise ? 3.2 : 1.9
        const col = ev.kind === 'thermal' ? '#ffcf6e' : ev.kind === 'vine' ? '#ffb8d4' : ev.kind === 'winter' ? '#c8eeff' : '#a8fff2'
        this.flashes.push({ x: ev.x, y: ev.y, size: ev.precise ? 96 : 74, color: col, kind: 'chord', duration: 0.35, t: 0 })
        this.spray(ev.x, ev.y, ev.precise ? 16 : 11, col, 1.05, ev.kind === 'vine' ? 'petal' : 'spark')
      } else if (ev.type === 'guardShatter') {
        this.shake = 4.0
        this.flash = 0.06
        this.flashColor = '#dff6ff'
        this.flashes.push({ x: ev.x, y: ev.y, size: 126, color: '#c4f0ff', kind: 'frost', duration: 0.46, t: 0 })
        this.spray(ev.x, ev.y, 28, '#dcf5ff', 1.4, 'shard')
      } else if (ev.type === 'guardClank') {
        this.shake = 2.2
        this.flashes.push({ x: ev.x, y: ev.y, size: 68, color: '#ffd98e', kind: 'chord', duration: 0.28, t: 0 })
        this.spray(ev.x, ev.y, 12, '#ffe5a8', 0.85, 'spark')
      } else if (ev.type === 'leaf') {
        this.flashes.push({ x: ev.x, y: ev.y, size: 84, color: '#fff3a8', kind: 'star', duration: 0.44, t: 0 })
        this.spray(ev.x, ev.y, 18, SEASON_META[ev.season].swatch, 1.2, 'spark')
      } else if (ev.type === 'respawn') {
        this.flash = 0.14
        this.flashColor = ev.reason === 'water' || ev.reason === 'icicle' ? '#b8e8ff' : ev.reason === 'thorns' ? '#ffc4d4' : '#fff8d4'
        this.spray(ev.x, ev.y - 32, 12, '#fffbd8', 0.7)
      }
    }
    return list
  }

  private spray(x: number, y: number, n: number, color: string, force = 1, shape: DustFx['shape'] = 'spark'): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU
      const r = (55 + Math.random() * 210) * force
      this.dust.push({
        x,
        y,
        vx: cos(a) * r,
        vy: sin(a) * r - 78 * force,
        r: 1.5 + Math.random() * 3.8,
        t: 0,
        life: 0.22 + Math.random() * 0.42,
        color,
        shape,
        rot: Math.random() * TAU,
      })
    }
  }

  update(sim: SeasonSimulation, dt: number): void {
    this.clock += dt
    this.targetSeason = sim.season
    const rate = 1 - Math.exp(-dt * 12)
    let sum = 0
    for (const s of SEASON_ORDER) {
      this.weights[s] = mix(this.weights[s], s === this.targetSeason ? 1 : 0, rate)
      if (this.weights[s] < 0.002) this.weights[s] = 0
      sum += this.weights[s]
    }
    if (sum > 0) for (const s of SEASON_ORDER) this.weights[s] /= sum

    this.flash = max(0, this.flash - dt)
    this.shake = max(0, this.shake - 24 * dt)

    const p = sim.player
    if (p.dash && p.dash % 3 === 1) {
      this.ghosts.push({ x: p.x, y: p.y, face: p.face, t: 0 })
    }
    // Ice-slide frost sparks while gliding fast on frozen surface!
    if (p.onIce && abs(p.vx) > 320 && Math.random() < dt * 26) {
      this.spray(p.x - p.face * 12, p.y - 4, 1, '#dff8ff', 0.42, 'shard')
    }

    if (this.roomOf(sim)) {
      // Single-screen room lock: centre the current room, lift pinned to 0 (whole room stays resident).
      this.lockRoomCamera(sim)
    } else {
      // Free-scroll custom course fallback (e.g. Level 2 windclock): smooth horizontal & vertical follow.
      this.look = mix(this.look, clamp(p.vx / 540, -1, 1) * this.width * 0.095, 1 - Math.exp(-dt * 4.5))
      const targetLift = clamp(340 - p.y, 0, 290)
      this.lift = max(295 - p.y, mix(this.lift, targetLift, 1 - Math.exp(-dt * (targetLift > this.lift ? 14 : 6.5))))
      const goal = clamp(p.x + this.look - this.width * 0.43, 0, max(0, COURSE_WORLD_END - this.width))
      this.cam = mix(this.cam, goal, 1 - Math.exp(-dt * 10.5))
      this.cam = clamp(this.cam, max(0, p.x - this.width * 0.72), min(max(0, COURSE_WORLD_END - this.width), max(0, p.x - this.width * 0.22)))
    }

    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i]!
      d.t += dt
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.vy += (d.shape === 'petal' ? 115 : 310) * dt
      if (d.t > d.life) this.dust.splice(i, 1)
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]!
      f.t += dt
      if (f.t > f.duration) this.flashes.splice(i, 1)
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i]!
      g.t += dt
      if (g.t > 0.148) this.ghosts.splice(i, 1)
    }
  }

  snapCamera(sim: SeasonSimulation): void {
    if (this.roomOf(sim)) {
      this.lockRoomCamera(sim)
    } else {
      this.cam = clamp(sim.player.x - this.width * 0.4, 0, max(0, COURSE_WORLD_END - this.width))
      this.lift = clamp(340 - sim.player.y, 0, 290)
      this.look = 0
    }
  }

  private roomOf(sim: SeasonSimulation): CourseRoom | null {
    return getActiveRoom(sim)
  }

  /**
   * Single-screen room lock. The camera is always centred on the current room, the full 900px
   * room height stays resident (lift pinned to 0), and room changes snap immediately because the
   * target is recomputed from sim.rooms[roomIndex] on every update/render — no look-ahead scroll.
   */
  private lockRoomCamera(sim: SeasonSimulation): CourseRoom | null {
    const room = this.roomOf(sim)
    this.lift = 0
    this.look = 0
    if (room) {
      this.cam = room.originX + room.width * 0.5 - this.width * 0.5
    } else {
      // Legacy data without rooms: keep the player centred, still without vertical camera motion.
      this.cam = clamp(sim.player.x - this.width * 0.5, 0, max(0, COURSE_WORLD_END - this.width))
    }
    return room
  }

  private visible(x: number, w = 0): boolean {
    return x + w >= this.cam - 200 && x <= this.cam + this.width + 200
  }

  private shape(data: string, fill: string, line = '', width = 1): void {
    let path = this.paths.get(data)
    if (!path) {
      path = new Path2D(data)
      // Animated paths can contain a different coordinate every frame.
      if (this.paths.size < 128) this.paths.set(data, path)
    }
    if (fill) {
      this.ctx.fillStyle = fill
      this.ctx.fill(path)
    }
    if (line) {
      this.ctx.strokeStyle = line
      this.ctx.lineWidth = width
      this.ctx.stroke(path)
    }
  }

  private ellipse(x: number, y: number, rx: number, ry: number, color: string, stroke = 0): void {
    this.ctx.beginPath()
    this.ctx.ellipse(x, y, max(0.1, rx), max(0.1, ry), 0, 0, TAU)
    if (stroke) {
      this.ctx.strokeStyle = color
      this.ctx.lineWidth = stroke
      this.ctx.stroke()
    } else {
      this.ctx.fillStyle = color
      this.ctx.fill()
    }
  }

  private glow(x: number, y: number, r: number, color: string, a: number): void {
    const ctx = this.ctx
    ctx.save()
    ctx.globalAlpha *= a
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, color)
    grad.addColorStop(1, color + '00')
    ctx.fillStyle = grad
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
    ctx.restore()
  }

  private sparkle(x: number, y: number, r: number, paint = '#fffce1'): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(r, r)
    this.shape('M0 -1 Q.08 -.08 .77 0 Q.08 .08 0 1 Q-.08 .08 -.77 0 Q-.08 -.08 0 -1', paint)
    ctx.restore()
  }

  private stonework(id: number, x: number, y: number, w: number, h: number, frac = 1): void {
    const [a, b, c, d, e] = RUINS_CUTS[id]!
    const baseAlpha = this.ctx.globalAlpha
    const f = clamp(frac, 0.08, 1)
    const srcH = d * 0.75 * f
    const dstH = h * f
    const top = y - (e * h) / d
    let total = 0
    for (const s of SEASON_ORDER) {
      const k = this.weights[s]
      if (k < 0.003) continue
      total += k
      this.ctx.globalAlpha = baseAlpha * (k / total)
      this.ctx.drawImage(this.stoneAtlases[s], a * 0.75, b * 0.75, c * 0.75, srcH, x, top, w, dstH)
    }
    this.ctx.globalAlpha = baseAlpha
  }

  private hideHints = false
  private drawDiegeticBadge(x: number, y: number, key: string, text: string, bg: string, active = false): void {
    if (this.hideHints) return
    const ctx = this.ctx
    ctx.save()
    ctx.font = '600 15px "Microsoft YaHei","PingFang SC",sans-serif'
    const tw = ctx.measureText(text).width
    const pillW = tw + 46
    const pillH = 28
    ctx.globalAlpha = active ? 0.96 : 0.86
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.roundRect(x - pillW * 0.5, y - pillH * 0.5, pillW, pillH, 14)
    ctx.fill()
    ctx.strokeStyle = active ? '#fff8d4' : 'rgba(255,250,235,0.58)'
    ctx.lineWidth = active ? 1.8 : 1.1
    ctx.stroke()

    ctx.fillStyle = 'rgba(255,252,240,0.22)'
    ctx.beginPath()
    ctx.roundRect(x - pillW * 0.5 + 6, y - 9, 22, 18, 5)
    ctx.fill()
    ctx.fillStyle = '#fff9e6'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 13px Georgia,"Microsoft YaHei",sans-serif'
    ctx.fillText(key, x - pillW * 0.5 + 17, y + 0.5)
    ctx.textAlign = 'left'
    ctx.font = '600 14px "Microsoft YaHei","PingFang SC",sans-serif'
    ctx.fillText(text, x - pillW * 0.5 + 33, y + 0.5)
    ctx.restore()
  }

  /**
   * Cool far building silhouettes. Screen-space (called before the world translate) with its own
   * reduced horizontal cam parallax so it sits behind every gameplay layer without touching the world transform.
   */
  private drawSkylineLayer(
    ctx: CanvasRenderingContext2D,
    towers: readonly SkylineTower[],
    depth: number,
    baseY: number,
    rgb: string,
    alpha: number,
    scale: number,
  ): void {
    const W = this.width
    const tile = SKYLINE_TILE * scale
    const scroll = (((this.cam * depth) % tile) + tile) % tile
    const ground = baseY
    ctx.save()
    ctx.fillStyle = `rgba(${rgb}, ${alpha})`
    for (let ox = -scroll - tile; ox < W + 80; ox += tile) {
      for (const b of towers) {
        const w = b.w * scale
        const h = b.h * scale
        const x = ox + b.x * scale
        if (x + w < -30 || x > W + 30) continue
        const top = ground - h
        ctx.beginPath()
        if (b.kind === 0) {
          // Watchtower: square keep, hipped roof, slim finial.
          ctx.rect(x + w * 0.24, top + h * 0.32, w * 0.52, h * 0.68)
          ctx.moveTo(x + w * 0.06, top + h * 0.36)
          ctx.lineTo(x + w * 0.5, top + h * 0.06)
          ctx.lineTo(x + w * 0.94, top + h * 0.36)
          ctx.closePath()
          ctx.rect(x + w * 0.47, top, w * 0.06, h * 0.08)
        } else if (b.kind === 1) {
          // Three-eave pagoda.
          ctx.rect(x + w * 0.24, top + h * 0.62, w * 0.52, h * 0.38)
          ctx.moveTo(x + w * 0.04, top + h * 0.6)
          ctx.lineTo(x + w * 0.5, top + h * 0.44)
          ctx.lineTo(x + w * 0.96, top + h * 0.6)
          ctx.closePath()
          ctx.rect(x + w * 0.3, top + h * 0.36, w * 0.4, h * 0.24)
          ctx.moveTo(x + w * 0.14, top + h * 0.36)
          ctx.lineTo(x + w * 0.5, top + h * 0.18)
          ctx.lineTo(x + w * 0.86, top + h * 0.36)
          ctx.closePath()
          ctx.rect(x + w * 0.36, top + h * 0.12, w * 0.28, h * 0.2)
          ctx.moveTo(x + w * 0.2, top + h * 0.14)
          ctx.lineTo(x + w * 0.5, top)
          ctx.lineTo(x + w * 0.8, top + h * 0.14)
          ctx.closePath()
        } else if (b.kind === 2) {
          // Conservatory dome with a little finial.
          ctx.moveTo(x + w * 0.08, top + h)
          ctx.lineTo(x + w * 0.08, top + h * 0.62)
          ctx.quadraticCurveTo(x + w * 0.2, top + h * 0.02, x + w * 0.5, top + h * 0.02)
          ctx.quadraticCurveTo(x + w * 0.8, top + h * 0.02, x + w * 0.92, top + h * 0.62)
          ctx.lineTo(x + w * 0.92, top + h)
          ctx.closePath()
          ctx.rect(x + w * 0.47, top - h * 0.08, w * 0.06, h * 0.12)
        } else {
          // Slender bell spire.
          ctx.rect(x + w * 0.38, top + h * 0.34, w * 0.24, h * 0.42)
          ctx.rect(x + w * 0.24, top + h * 0.72, w * 0.52, h * 0.28)
          ctx.moveTo(x + w * 0.26, top + h * 0.36)
          ctx.lineTo(x + w * 0.5, top)
          ctx.lineTo(x + w * 0.74, top + h * 0.36)
          ctx.closePath()
        }
        ctx.fill()
      }
    }
    ctx.restore()
  }

  /**
   * Screen-space stage around the locked room: cool side vignettes in the margins (only when the
   * logical viewport is wider than the 1240px room) and slim light posts with diamond finials.
   * The exit portal itself is drawn in world space so its circle is the real trigger.
   */
  private drawRoomStage(room: CourseRoom | null): void {
    if (!room) return
    const ctx = this.ctx
    const W = this.width
    const H = this.height
    const left = room.originX - this.cam
    const right = left + room.width
    const seamLeftOpen = room.index === 0
    ctx.save()
    if (!seamLeftOpen && left > 4) {
      const lg = ctx.createLinearGradient(0, 0, left, 0)
      lg.addColorStop(0, 'rgba(7, 22, 34, 0.34)')
      lg.addColorStop(0.68, 'rgba(7, 22, 34, 0.14)')
      lg.addColorStop(1, 'rgba(7, 22, 34, 0)')
      ctx.fillStyle = lg
      ctx.fillRect(0, 0, left, H)
    }
    if (right < W - 4) {
      const rg = ctx.createLinearGradient(right, 0, W, 0)
      rg.addColorStop(0, 'rgba(7, 22, 34, 0)')
      rg.addColorStop(0.32, 'rgba(7, 22, 34, 0.14)')
      rg.addColorStop(1, 'rgba(7, 22, 34, 0.34)')
      ctx.fillStyle = rg
      ctx.fillRect(right, 0, W - right, H)
    }
    const lineL = clamp(left, 6, W - 6)
    const lineR = clamp(right, 6, W - 6)
    const top = 52
    const bottom = H - 52
    ctx.strokeStyle = 'rgba(255, 246, 218, 0.34)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    if (!seamLeftOpen) {
      ctx.moveTo(lineL + 0.5, top)
      ctx.lineTo(lineL + 0.5, bottom)
    }
    ctx.moveTo(lineR - 0.5, top)
    ctx.lineTo(lineR - 0.5, bottom)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(24, 68, 84, 0.40)'
    ctx.lineWidth = 3.5
    ctx.beginPath()
    if (!seamLeftOpen) {
      ctx.moveTo(lineL - 2.5, top + 10)
      ctx.lineTo(lineL - 2.5, bottom - 10)
    }
    ctx.moveTo(lineR + 2.5, top + 10)
    ctx.lineTo(lineR + 2.5, bottom - 10)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255, 246, 218, 0.62)'
    const finials = seamLeftOpen ? [lineR] : [lineL, lineR]
    for (const fx of finials) {
      for (const fy of [top - 7, bottom + 7]) {
        ctx.beginPath()
        ctx.moveTo(fx, fy - 5)
        ctx.lineTo(fx + 4, fy)
        ctx.lineTo(fx, fy + 5)
        ctx.lineTo(fx - 4, fy)
        ctx.closePath()
        ctx.fill()
      }
    }
    ctx.restore()
  }

  private drawSky(ctx: CanvasRenderingContext2D, room: CourseRoom | null): void {
    const W = this.width
    const H = this.height
    const bw = max(W + 120, (H * 1672) / 941)
    const bh = (bw * 941) / 1672
    const left = -(bw - W) * (0.1 + 0.78 * (this.cam / max(1, COURSE_WORLD_END - W)))
    let total = 0
    for (const s of SEASON_ORDER) {
      const k = this.weights[s]
      if (k < 0.003) continue
      total += k
      ctx.globalAlpha = k / total
      ctx.drawImage(this.skies[s], left, (H - bh) * 0.04, bw, bh)
    }
    ctx.globalAlpha = 1

    const g = ctx.createLinearGradient(0, 320, 0, H)
    g.addColorStop(0, 'rgba(18, 52, 72, 0)')
    g.addColorStop(0.55, 'rgba(18, 48, 70, 0.10)')
    g.addColorStop(1, 'rgba(14, 42, 62, 0.24)')
    ctx.fillStyle = g
    ctx.fillRect(0, 320, W, H - 320)

    // Two cold, low-contrast skylines + a whisper of upper-tier light (room mode only).
    if (room) {
      this.drawSkylineLayer(ctx, SKYLINE_FAR, 0.07, 700, '66, 106, 120', 0.12, 0.9)
      this.drawSkylineLayer(ctx, SKYLINE_NEAR, 0.15, 772, '36, 78, 92', 0.17, 1.06)
      const sun = ctx.createLinearGradient(0, 180, 0, 640)
      sun.addColorStop(0, 'rgba(255, 244, 206, 0.06)')
      sun.addColorStop(1, 'rgba(255, 244, 206, 0)')
      ctx.fillStyle = sun
      ctx.fillRect(0, 180, W, 460)
    }

  }

  private drawBackground(room: CourseRoom | null): void {
    const ctx = this.ctx
    const W = this.width
    const season = this.targetSeason
    // Only the sky, tint and skyline stand still in a locked room. Keep the
    // drifting washes, particles and all season cross-fades fully animated.
    if (room && this.weights[season] === 1) {
      let cache = this.skyCache
      if (!cache || cache.season !== season || cache.cam !== this.cam ||
          cache.width !== W || cache.scale !== this.scale) {
        const layer = cache?.ctx ?? document.createElement('canvas').getContext('2d', { alpha: false })!
        if (layer.canvas.width !== this.canvas.width) layer.canvas.width = this.canvas.width
        if (layer.canvas.height !== this.canvas.height) layer.canvas.height = this.canvas.height
        layer.setTransform(this.scale, 0, 0, this.scale, 0, 0)
        layer.imageSmoothingQuality = 'medium'
        this.drawSky(layer, room)
        cache = this.skyCache = { ctx: layer, season, cam: this.cam, width: W, scale: this.scale }
      }
      ctx.save()
      ctx.resetTransform()
      ctx.drawImage(cache.ctx.canvas, 0, 0)
      ctx.restore()
    } else {
      this.drawSky(ctx, room)
    }

    ctx.save()
    for (const [depth, top, alpha, velocity] of [
      [0.2, 420, 0.16, 11],
      [0.38, 615, 0.14, -14],
    ] as const) {
      const x0 = (((velocity * this.clock - this.cam * depth) % 1320) + 1320) % 1320
      ctx.globalAlpha = alpha
      for (let x = x0 - 2640; x < W; x += 1320) {
        ctx.drawImage(this.wash, x, top + 8 * sin(this.clock * 0.22 + depth * 10), 1590, 197)
      }
    }
    ctx.restore()
    this.drawRoomStage(room)
    this.drawSeasonParticles(false)
  }

  private drawSeasonParticles(nearLayer: boolean): void {
    const ctx = this.ctx
    const W = this.width
    const span = W + 220
    const depth = nearLayer ? 1.15 : 0.46
    const t = this.clock
    ctx.save()
    for (const s of SEASON_ORDER) {
      const amount = this.weights[s]
      if (amount < 0.01) continue
      const n = s === 'winter' ? 92 : s === 'spring' ? 76 : s === 'autumn' ? 58 : 44
      const start = nearLayer ? Math.ceil(n * 0.72) : 0
      const end = nearLayer ? n : Math.ceil(n * 0.72)
      for (let i = start; i < end; i++) {
        const f = this.flakes[i]!
        const a = f.phase + t * f.rate
        const r = f.r * (nearLayer ? 1.18 : 0.76)
        const dirY = s === 'summer' ? -f.dy * 0.45 : s === 'winter' ? f.dy + 22 : f.dy * 0.82
        const rawY = f.y * 1040 + t * dirY * (nearLayer ? 1.25 : 1)
        const y = ((rawY % 1040) + 1040) % 1040 - 70
        const driftX = s === 'spring' ? 36 : s === 'autumn' ? 28 : 12
        const x = (((f.x * span + t * driftX + sin(a) * 28 - this.cam * depth) % span) + span) % span - 108
        ctx.globalAlpha = amount * (0.55 + 0.3 * sin(a)) * (nearLayer ? 0.88 : 1)
        if (s === 'winter') {
          this.ellipse(x, y, r * 0.9, r * 0.9, '#ffffff')
        } else if (s === 'spring') {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(a + 0.5 * sin(a * 1.6))
          ctx.scale(r * 0.42, r * 0.34)
          this.shape('M0 -10 C6 -8 9 -1 5 6 C2 10 -2 10 -5 6 C-9 -1 -6 -8 0 -10 Z', i % 3 === 0 ? '#ffc7da' : '#ffe3ee')
          ctx.restore()
        } else if (s === 'summer') {
          this.sparkle(x, y, r * 2.1, i % 2 === 0 ? '#fff7bd' : '#c8f8ff')
        } else {
          if (i % 3 === 0) {
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(a + 0.35 * sin(a * 2))
            ctx.scale(r * 0.25, r * 0.26 * max(0.26, abs(cos(a))))
            this.shape(
              'M0 17Q0 6 -16 1Q-22 -3 -16 -10Q-10 -16 -2 -15L0 -6L2 -16Q14 -16 19 -5Q19 0 13 1Q1 5 1 17Z',
              '#efba48',
            )
            ctx.restore()
          } else {
            this.ellipse(x, y, r * 0.65, r * 0.65, '#fff3cf')
          }
        }
      }
    }
    ctx.restore()
  }

  private drawTailwind(sim: SeasonSimulation, tw: TailwindTunnel): void {
    if (!this.visible(tw.x, tw.w)) return
    const ctx = this.ctx
    const active = sim.season === 'autumn'
    ctx.save()
    if (active) {
      const grad = ctx.createLinearGradient(tw.x, tw.y, tw.x + tw.w, tw.y)
      grad.addColorStop(0, 'rgba(255, 224, 130, 0)')
      grad.addColorStop(0.15, 'rgba(255, 218, 120, 0.22)')
      grad.addColorStop(0.85, 'rgba(255, 206, 102, 0.20)')
      grad.addColorStop(1, 'rgba(255, 224, 130, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.roundRect(tw.x, tw.y, tw.w, tw.h, 24)
      ctx.fill()
      // Flowing golden wind ribbons + streaming ginkgo leaves left -> right!
      ctx.strokeStyle = 'rgba(255, 245, 194, 0.68)'
      ctx.lineWidth = 2.4
      for (let k = 0; k < 6; k++) {
        const phase = (this.clock * 1.45 + k * 0.19) % 1
        const rx = tw.x + phase * tw.w
        const ry = tw.y + 28 + ((k * 43) % (tw.h - 56)) + sin(phase * PI * 3 + k) * 10
        ctx.globalAlpha = sin(phase * PI) * 0.85
        ctx.beginPath()
        ctx.moveTo(rx - 44, ry)
        ctx.quadraticCurveTo(rx, ry - 9, rx + 42, ry)
        ctx.stroke()
        this.drawLeafGlyph(rx + 28, ry - 4, 0.44, phase * TAU, '#ffca48')
      }
    } else {
      ctx.strokeStyle = 'rgba(255, 220, 138, 0.28)'
      ctx.lineWidth = 1.6
      ctx.setLineDash([12, 12])
      ctx.beginPath()
      ctx.roundRect(tw.x, tw.y, tw.w, tw.h, 22)
      ctx.stroke()
      ctx.setLineDash([])
      if (abs(sim.player.x - (tw.x + tw.w * 0.35)) < 460) {
        this.drawDiegeticBadge(tw.x + tw.w * 0.35, tw.y + 26, '3', '秋 · 顺风气流', 'rgba(138, 86, 22, 0.82)')
      }
    }
    ctx.restore()
  }

  /**
   * Visual body height for a stone slab. The original formula hangs 288px+ of stone under every
   * visualType-0 ledge, which buries lower tiers in stacked layouts. We crop the drawn slice
   * instead of squashing the atlas: source height and destination height shrink by the same
   * fraction, so the top artwork stays pixel-proportional.
   */
  private stoneBody(sim: SeasonSimulation, s: SeasonSlab): { full: number; shown: number; frac: number } {
    const full = s.visualType ? s.w * 0.39 : max(288, s.w * 0.37)
    let cap = full
    for (const o of sim.slabs) {
      if (o === s || o.kind !== 'stone') continue
      const gap = o.y - s.y
      if (gap < 62 || gap > full + 60) continue
      const overlap = min(s.x + s.w, o.x + o.w) - max(s.x, o.x)
      if (overlap < 24) continue
      cap = min(cap, gap - 30)
    }
    // High-tier ledges always read as hanging galleries instead of walls, even without a slab below.
    if (s.y <= 540) cap = min(cap, 176)
    cap = max(64, cap)
    const frac = clamp(cap / full, 0.2, 1)
    return { full, shown: full * frac, frac }
  }

  /** Back-to-front by world y (lowest first) so upper tiers overlap lower ones correctly. Never mutates sim.slabs. */
  private drawSlabs(sim: SeasonSimulation): void {
    const room = this.roomOf(sim)
    if (room && room.index === 0 && room.entrySlab.kind === 'stone' && room.entrySlab.x > this.cam) {
      const bridgeX = this.cam - 12
      const bridgeW = room.entrySlab.x - bridgeX + 20
      const approach: SeasonSlab = {
        ...room.entrySlab,
        x: bridgeX,
        w: bridgeW,
      }
      this.drawSlab(sim, approach)
    }
    const order = sim.slabs.map((_, i) => i).sort((a, b) => {
      const sa = sim.slabs[a]!
      const sb = sim.slabs[b]!
      return (sb.y + sb.sinkOffset) - (sa.y + sa.sinkOffset) || a - b
    })
    for (const i of order) this.drawSlab(sim, sim.slabs[i]!)
  }

  /**
   * Quiet under-platform support cues, drawn before every slab/hazard so they can never cover a
   * route: tapering hanging struts for stone ledges, a stem for lotus pads, short threads for
   * fragile leaf ledges. Low alpha and no warm/hazard colours keep them purely decorative.
   */
  private drawSlabSupports(sim: SeasonSimulation): void {
    const ctx = this.ctx
    const viewBottom = this.height
    ctx.save()
    for (const s of sim.slabs) {
      if (!this.visible(s.x, s.w)) continue
      if (s.y + s.sinkOffset > viewBottom + 20) continue
      if (s.kind === 'stone') {
        const body = this.stoneBody(sim, s)
        const bottom = s.y + body.shown
        const startY = bottom - 8
        if (startY > viewBottom + 20) continue
        const fade = ctx.createLinearGradient(0, startY, 0, startY + 150)
        fade.addColorStop(0, 'rgba(16, 40, 54, 0.30)')
        fade.addColorStop(1, 'rgba(16, 40, 54, 0)')
        ctx.fillStyle = fade
        for (const [f, scaleW] of [
          [0.17, 1],
          [0.83, 0.82],
        ] as const) {
          const cx = s.x + s.w * f
          const hw = clamp(s.w * 0.024, 5, 15) * scaleW
          ctx.beginPath()
          ctx.moveTo(cx - hw, startY)
          ctx.quadraticCurveTo(cx - hw * 0.55, startY + 62, cx - 2.2, startY + 150)
          ctx.lineTo(cx + 2.2, startY + 150)
          ctx.quadraticCurveTo(cx + hw * 0.55, startY + 62, cx + hw, startY)
          ctx.closePath()
          ctx.fill()
        }
        // Soft contact shade only (a hard rectangle read as a stray panel under trimmed ledges).
        this.glow(s.x + s.w * 0.5, bottom + 4, clamp(s.w * 0.42, 36, 160), '#0b202c', 0.16)
      } else if (s.kind === 'lotus') {
        const baseY = s.y + s.sinkOffset + 9
        const cx = s.x + s.w * 0.5
        ctx.save()
        ctx.strokeStyle = 'rgba(28, 78, 72, 0.30)'
        ctx.lineWidth = 2.6
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(cx, baseY)
        ctx.quadraticCurveTo(cx + 12 + sin(this.clock * 1.2 + s.id) * 8, baseY + 38, cx + sin(this.clock * 1.05 + s.id) * 18, baseY + 74)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(32, 92, 82, 0.22)'
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctx.moveTo(cx + s.w * 0.24, baseY + 4)
        ctx.quadraticCurveTo(cx + s.w * 0.18 + sin(this.clock * 1.4 + s.id) * 6, baseY + 34, cx + s.w * 0.1, baseY + 58)
        ctx.stroke()
        ctx.restore()
      } else if (s.kind === 'crumbling' || s.kind === 'autumn-leaf') {
        ctx.save()
        ctx.strokeStyle = 'rgba(112, 78, 32, 0.30)'
        ctx.lineWidth = 1.6
        ctx.lineCap = 'round'
        for (const f of [0.22, 0.52, 0.8]) {
          const cx = s.x + s.w * f
          ctx.beginPath()
          ctx.moveTo(cx, s.y + 22)
          ctx.quadraticCurveTo(cx + 4, s.y + 32, cx + sin(this.clock * 1.8 + s.id + f * 9) * 4, s.y + 48 + f * 13)
          ctx.stroke()
        }
        ctx.restore()
      }
    }
    ctx.restore()
  }

  private drawSlab(sim: SeasonSimulation, s: SeasonSlab, cropStone = true): void {
    if (!this.visible(s.x, s.w)) return
    const ctx = this.ctx
    const solid = isSlabSolid(s, sim.season)

    if (s.kind === 'water') {
      const h = 165
      ctx.save()
      if (solid) {
        const iceG = ctx.createLinearGradient(0, s.y, 0, s.y + h)
        iceG.addColorStop(0, '#e8f9ff')
        iceG.addColorStop(0.18, '#a6ddf5')
        iceG.addColorStop(0.55, '#68b2d9')
        iceG.addColorStop(1, 'rgba(42, 92, 134, 0.25)')
        ctx.fillStyle = iceG
        ctx.beginPath()
        ctx.roundRect(s.x, s.y, s.w, h * 0.46, [6, 6, 18, 18])
        ctx.fill()
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
        for (let fx = s.x + 22; fx < s.x + s.w - 30; fx += 78) {
          ctx.beginPath()
          ctx.moveTo(fx, s.y + 4)
          ctx.lineTo(fx + 34, s.y + 4)
          ctx.lineTo(fx + 14, s.y + 52)
          ctx.lineTo(fx - 8, s.y + 52)
          ctx.closePath()
          ctx.fill()
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(s.x + 2, s.y - 1.5, s.w - 4, 5)
        ctx.fillStyle = '#4e8cb8'
        ctx.fillRect(s.x + 2, s.y + 3.5, s.w - 4, 2)
        ctx.fillStyle = '#cdeeff'
        for (let ix = s.x + 18; ix < s.x + s.w - 18; ix += 34) {
          const len = 18 + ((ix * 13) % 26)
          ctx.beginPath()
          ctx.moveTo(ix - 7, s.y + h * 0.44)
          ctx.lineTo(ix + 7, s.y + h * 0.44)
          ctx.lineTo(ix, s.y + h * 0.44 + len)
          ctx.closePath()
          ctx.fill()
        }
        this.sparkle(s.x + s.w * 0.25, s.y + 14, 5 + sin(this.clock * 3) * 1.4, '#ffffff')
        this.sparkle(s.x + s.w * 0.72, s.y + 12, 4.5 + cos(this.clock * 2.7) * 1.2, '#e6faff')
      } else {
        const wg = ctx.createLinearGradient(0, s.y + 8, 0, s.y + h)
        wg.addColorStop(0, 'rgba(84, 206, 228, 0.72)')
        wg.addColorStop(0.42, 'rgba(34, 134, 174, 0.62)')
        wg.addColorStop(1, 'rgba(18, 72, 112, 0)')
        ctx.fillStyle = wg
        ctx.beginPath()
        ctx.moveTo(s.x, s.y + h)
        for (let x = s.x; x <= s.x + s.w; x += 22) {
          ctx.lineTo(x, s.y + 12 + sin(x * 0.035 + this.clock * 4.5) * 4.5)
        }
        ctx.lineTo(s.x + s.w, s.y + h)
        ctx.closePath()
        ctx.fill()
        ctx.strokeStyle = 'rgba(235, 253, 255, 0.78)'
        ctx.lineWidth = 2.4
        ctx.beginPath()
        for (let x = s.x + 6; x <= s.x + s.w - 6; x += 18) {
          const wy = s.y + 12 + sin(x * 0.035 + this.clock * 4.5) * 4.5
          if (x === s.x + 6) ctx.moveTo(x, wy)
          else ctx.lineTo(x, wy)
        }
        ctx.stroke()
        if (abs(sim.player.x - (s.x + s.w * 0.5)) < 480) {
          this.drawDiegeticBadge(s.x + s.w * 0.5, s.y - 30, '4', '冬 · 冻溪滑跃', 'rgba(32, 74, 112, 0.88)')
        }
      }
      ctx.restore()
      return
    }

    if (s.kind === 'lotus') {
      const y = s.y + s.sinkOffset
      ctx.save()
      // Subtle turquoise pool beneath summer lotus pads
      if (sim.season === 'summer') {
        const poolG = ctx.createLinearGradient(0, s.y + 8, 0, s.y + 95)
        poolG.addColorStop(0, 'rgba(92, 212, 224, 0.34)')
        poolG.addColorStop(1, 'rgba(32, 128, 162, 0)')
        ctx.fillStyle = poolG
        ctx.fillRect(s.x - 18, s.y + 8, s.w + 36, 86)
      }
      if (solid) {
        const sinkFrac = s.stateTimer / LOTUS_SINK_DURATION
        const wobble = sinkFrac > 0 ? sin(this.clock * 36) * 2.5 * sinkFrac : sin(this.clock * 2.4 + s.id) * 1.5
        // Water ripple rings around floating lotus leaf
        this.ellipse(s.x + s.w * 0.5, y + 10, s.w * 0.56 + sinkFrac * 18, 10, 'rgba(225, 254, 255, 0.55)', 1.8)
        // Lush emerald lotus pad!
        const lg = ctx.createLinearGradient(s.x, y - 4, s.x, y + 22)
        lg.addColorStop(0, '#6ed494')
        lg.addColorStop(0.55, '#3aa574')
        lg.addColorStop(1, '#1e6e54')
        ctx.fillStyle = lg
        ctx.beginPath()
        ctx.ellipse(s.x + s.w * 0.5, y + 7 + wobble, s.w * 0.5, 13, 0, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = '#c9f8c8'
        ctx.lineWidth = 2.2
        ctx.stroke()
        // Crisp walkable rim highlight + delicate pink summer lotus flower!
        ctx.fillStyle = '#ebffe4'
        ctx.fillRect(s.x + 12, y + wobble - 1, s.w - 24, 3)
        const fx = s.x + s.w * 0.82
        const fy = y - 5 + wobble
        this.ellipse(fx - 8, fy, 10, 6, '#ffb2cc')
        this.ellipse(fx + 8, fy, 10, 6, '#ffb2cc')
        this.ellipse(fx, fy - 5, 9, 8, '#ffe3ee')
        this.ellipse(fx, fy - 2, 4, 3.5, '#ffe788')
        // Remaining buoyancy bar when standing on pad
        if (sinkFrac > 0.05) {
          ctx.fillStyle = 'rgba(18, 52, 62, 0.65)'
          ctx.fillRect(s.x + 28, y + 24, s.w - 56, 5)
          ctx.fillStyle = sinkFrac > 0.65 ? '#ffae6e' : '#8ef7d6'
          ctx.fillRect(s.x + 28, y + 24, (s.w - 56) * (1 - sinkFrac), 5)
        }
      } else if (s.brokenTimer > 0 && sim.season === 'summer') {
        // Submerged lotus bubbling back up
        ctx.strokeStyle = 'rgba(216, 254, 255, 0.55)'
        ctx.lineWidth = 1.6
        this.ellipse(s.x + s.w * 0.5, s.y + 18, s.w * 0.34, 7, 'rgba(216,254,255,0.48)', 1.5)
      } else {
        ctx.strokeStyle = 'rgba(116, 224, 178, 0.5)'
        ctx.lineWidth = 2
        ctx.setLineDash([9, 7])
        ctx.beginPath()
        ctx.ellipse(s.x + s.w * 0.5, s.y + 6, s.w * 0.48, 11, 0, 0, TAU)
        ctx.stroke()
        ctx.setLineDash([])
        const badge = slabHintBadge(s)
        if (badge && abs(sim.player.x - (s.x + s.w * 0.5)) < 460) {
          this.drawDiegeticBadge(s.x + s.w * 0.5, s.y - badge.offsetY, badge.key, badge.text, badge.bg)
        }
      }
      ctx.restore()
      return
    }

    if (s.kind === 'crumbling' || s.kind === 'autumn-leaf') {
      ctx.save()
      if (solid) {
        const frac = s.kind === 'crumbling' ? s.stateTimer / CRUMBLE_DURATION : 0
        const jitterX = frac > 0 ? sin(this.clock * 65) * 3.5 * frac : 0
        const jitterY = frac > 0 ? cos(this.clock * 54) * 2.0 * frac : 0
        this.glow(s.x + s.w * 0.5, s.y + 14, s.w * 0.62, '#ffd66c', 0.25)
        const cg = ctx.createLinearGradient(s.x, s.y, s.x, s.y + 34)
        cg.addColorStop(0, frac > 0.55 ? '#ffbe66' : '#ffe394')
        cg.addColorStop(0.5, '#d98e3a')
        cg.addColorStop(1, '#7c4824')
        ctx.fillStyle = cg
        ctx.beginPath()
        ctx.roundRect(s.x + jitterX, s.y + jitterY, s.w, 26, 10)
        ctx.fill()
        ctx.strokeStyle = '#fff5c8'
        ctx.lineWidth = 2
        ctx.stroke()
        for (let lx = s.x + 24; lx < s.x + s.w - 18; lx += 38) {
          this.drawLeafGlyph(lx + jitterX, s.y + 6 + jitterY, 0.46, -0.3 + sin(this.clock * 3 + lx) * 0.16, '#ffcb4f')
        }
        if (frac > 0.05) {
          ctx.fillStyle = 'rgba(54, 28, 12, 0.65)'
          ctx.fillRect(s.x + 22, s.y + 30, s.w - 44, 5)
          ctx.fillStyle = frac > 0.6 ? '#ff7c52' : '#ffe17a'
          ctx.fillRect(s.x + 22, s.y + 30, (s.w - 44) * (1 - frac), 5)
        }
      } else {
        ctx.strokeStyle = 'rgba(255, 214, 112, 0.52)'
        ctx.lineWidth = 2
        ctx.setLineDash([10, 8])
        ctx.beginPath()
        ctx.roundRect(s.x + 2, s.y, s.w - 4, 24, 8)
        ctx.stroke()
        ctx.setLineDash([])
        const badge = slabHintBadge(s)
        if (badge && abs(sim.player.x - (s.x + s.w * 0.5)) < 480) {
          this.drawDiegeticBadge(s.x + s.w * 0.5, s.y - badge.offsetY, badge.key, badge.text, badge.bg)
        }
      }
      ctx.restore()
      return
    }

    if (s.kind === 'thorns') {
      // Base stonework supporting the dual-polarity thorn bed
      this.stonework(1, s.x - 3, s.y + 6, s.w + 6, s.w * 0.34)
      ctx.save()
      if (sim.season === 'winter') {
        // SAFE WINTER SNOW-CAPPED THORNS RUNWAY!
        // Muted thorns sleeping harmlessly beneath thick glacial snow blanket
        ctx.fillStyle = 'rgba(72, 64, 96, 0.35)'
        for (let tx = s.x + 14; tx < s.x + s.w - 14; tx += 26) {
          ctx.beginPath()
          ctx.moveTo(tx - 8, s.y + 12)
          ctx.lineTo(tx, s.y - 4)
          ctx.lineTo(tx + 8, s.y + 12)
          ctx.closePath()
          ctx.fill()
        }
        const sg = ctx.createLinearGradient(0, s.y - 4, 0, s.y + 22)
        sg.addColorStop(0, '#ffffff')
        sg.addColorStop(0.5, '#d6f2ff')
        sg.addColorStop(1, '#84c6eb')
        ctx.fillStyle = sg
        ctx.beginPath()
        ctx.roundRect(s.x - 2, s.y - 3, s.w + 4, 22, [8, 8, 12, 12])
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(s.x + 2, s.y - 2, s.w - 4, 4.5)
        this.sparkle(s.x + s.w * 0.28, s.y + 6, 4.8, '#ffffff')
        this.sparkle(s.x + s.w * 0.74, s.y + 5, 4.5, '#e8fbff')
      } else {
        // ACTIVE PRICKLY BRIAR THORNS HAZARD!
        for (let tx = s.x + 12; tx < s.x + s.w - 12; tx += 24) {
          const tipH = 18 + ((tx * 7) % 10)
          ctx.fillStyle = '#5c1f3c'
          ctx.beginPath()
          ctx.moveTo(tx - 11, s.y + 10)
          ctx.lineTo(tx, s.y - tipH)
          ctx.lineTo(tx + 11, s.y + 10)
          ctx.closePath()
          ctx.fill()
          ctx.strokeStyle = '#ff98b4'
          ctx.lineWidth = 1.5
          ctx.stroke()
        }
        if (abs(sim.player.x - (s.x + s.w * 0.5)) < 480) {
          this.drawDiegeticBadge(s.x + s.w * 0.5, s.y - 44, '4', '冬 · 雪盖荆棘通行', 'rgba(136, 36, 72, 0.90)')
        }
      }
      ctx.restore()
      return
    }

    // Standard permanent gouache stonework island — trimmed to visual body height in room mode.
    if (cropStone) {
      const body = this.stoneBody(sim, s)
      this.stonework(s.visualType, s.x - 3, s.y, s.w + 6, body.full, body.frac)
    } else {
      this.stonework(s.visualType, s.x - 3, s.y, s.w + 6, s.visualType ? s.w * 0.39 : max(288, s.w * 0.37))
    }
    ctx.fillStyle = '#1529387a'
    ctx.fillRect(s.x + 2, s.y + 0.5, s.w - 4, 2.2)
    // Tier light: higher galleries get a sunlit warm rim, lower tiers sink into cooler AO.
    const tier = clamp((s.y - 280) / 440, 0, 1)
    ctx.save()
    const ao = ctx.createLinearGradient(0, s.y + 2, 0, s.y + 34)
    ao.addColorStop(0, `rgba(10, 28, 42, ${(0.1 + 0.1 * tier).toFixed(3)})`)
    ao.addColorStop(1, 'rgba(10, 28, 42, 0)')
    ctx.fillStyle = ao
    ctx.fillRect(s.x + 3, s.y + 3, s.w - 6, 30)
    ctx.fillStyle = `rgba(255, 246, 220, ${(0.86 - 0.28 * tier).toFixed(3)})`
    ctx.fillRect(s.x + 2, s.y, s.w - 4, 1.8)
    ctx.restore()
    if (this.weights.winter > 0.05) {
      ctx.save()
      ctx.globalAlpha = this.weights.winter * 0.9
      this.ellipse(s.x + s.w * 0.5, s.y + 1.5, s.w * 0.49, 3.2, '#ffffff')
      ctx.restore()
    }
    if (this.weights.spring > 0.05) {
      ctx.save()
      ctx.globalAlpha = this.weights.spring * 0.82
      for (let px = s.x + 26; px < s.x + s.w - 26; px += 62) {
        this.ellipse(px, s.y + 1, 7, 2.5, '#ffb7cf')
      }
      ctx.restore()
    }
  }

  private drawBlossomBud(sim: SeasonSimulation, bud: BlossomBud): void {
    if (!this.visible(bud.x, 180)) return
    const ctx = this.ctx
    const bloomed = sim.season === 'spring'
    const pop = 1 + bud.pulse * 0.28

    ctx.save()
    if (bloomed) {
      const colW = bud.updraftRight - bud.updraftLeft
      const colH = bud.y - bud.updraftTopY
      const ug = ctx.createLinearGradient(0, bud.y, 0, bud.updraftTopY)
      ug.addColorStop(0, 'rgba(255, 198, 220, 0.34)')
      ug.addColorStop(0.6, 'rgba(220, 252, 232, 0.22)')
      ug.addColorStop(1, 'rgba(255, 235, 244, 0)')
      ctx.fillStyle = ug
      ctx.fillRect(bud.updraftLeft, bud.updraftTopY, colW, colH)
      ctx.strokeStyle = 'rgba(255, 244, 249, 0.65)'
      ctx.lineWidth = 2.2
      for (let k = 0; k < 3; k++) {
        const phase = (this.clock * 1.45 + k * 0.33) % 1
        const ry = bud.y - phase * colH
        const rx = bud.x + sin(phase * PI * 3 + k * 2) * (colW * 0.28)
        ctx.globalAlpha = sin(phase * PI) * 0.78
        ctx.beginPath()
        ctx.moveTo(rx, ry + 26)
        ctx.quadraticCurveTo(rx + 12, ry, rx - 6, ry - 26)
        ctx.stroke()
        this.ellipse(rx + 8, ry - 8, 5, 3, '#ffc5da')
      }
      ctx.globalAlpha = 1
    }

    ctx.translate(bud.x, bud.y)
    ctx.scale(pop, 1 / Math.sqrt(pop))
    this.ellipse(0, 2, 34, 6, 'rgba(18, 46, 52, 0.36)')
    this.shape('M-34 0 Q-16 -14 0 -4 Q16 -14 34 0 Q14 5 0 2 Q-14 5 -34 0 Z', '#4d8e70', '#a9ddb7', 1.4)

    if (bloomed) {
      this.glow(0, -18, 84, '#ffc2d8', 0.45 + bud.pulse * 0.25)
      for (let i = -2; i <= 2; i++) {
        ctx.save()
        ctx.translate(i * 15, -12 + abs(i) * 2.5)
        ctx.rotate(i * 0.32)
        this.ellipse(0, 0, 20, 12, i % 2 === 0 ? '#ffa9c6' : '#ffc9dc')
        this.ellipse(0, -2, 13, 7, '#fff2f7')
        ctx.restore()
      }
      this.ellipse(0, -18, 16, 8, '#ffe994')
      this.sparkle(-26, -34, 6 + sin(this.clock * 4) * 1.5, '#fff4fa')
      this.sparkle(28, -30, 5 + cos(this.clock * 3.6) * 1.3, '#ffe7a8')
    } else {
      this.shape('M-16 0 Q-20 -26 0 -36 Q20 -26 16 0 Z', '#7d9b85', '#d9e8cf', 1.4)
      this.shape('M-6 -6 Q0 -26 6 -6', '', '#f7c5d5', 1.5)
      if (abs(sim.player.x - bud.x) < 420) {
        this.drawDiegeticBadge(0, -68, '1', '春 · 花苞强弹', 'rgba(168, 72, 108, 0.88)')
      }
    }
    ctx.restore()
  }

  private drawIceBarrier(sim: SeasonSimulation, bar: IceBarrier): void {
    if (!this.visible(bar.x, bar.w + 40)) return
    const ctx = this.ctx
    const solidAmt = 1 - bar.meltVisual

    ctx.save()
    if (solidAmt > 0.04) {
      ctx.globalAlpha = solidAmt
      this.glow(bar.x + bar.w * 0.5, bar.y + bar.h * 0.5, 90, '#9ee6ff', 0.28 * solidAmt)
      const ig = ctx.createLinearGradient(bar.x, bar.y, bar.x + bar.w, bar.y + bar.h)
      ig.addColorStop(0, '#eefbff')
      ig.addColorStop(0.35, '#9be0f7')
      ig.addColorStop(0.75, '#4da3cf')
      ig.addColorStop(1, '#2f72a2')
      ctx.fillStyle = ig
      ctx.beginPath()
      ctx.roundRect(bar.x, bar.y, bar.w, bar.h, 8)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = 2
      ctx.stroke()
      this.sparkle(bar.x + bar.w * 0.5, bar.y + 38, 6.5, '#ffffff')
      if (abs(sim.player.x - bar.x) < 420) {
        this.drawDiegeticBadge(bar.x + bar.w * 0.5, bar.y - 26, '2', '夏 · 融冰通行', 'rgba(20, 110, 152, 0.88)')
      }
    } else {
      ctx.globalAlpha = 0.65
      for (let i = 0; i < 9; i++) {
        const phase = (this.clock * 1.9 + i * 0.21) % 1
        const dx = bar.x + 6 + ((i * 11) % (bar.w - 8))
        const dy = bar.y + phase * bar.h
        this.ellipse(dx, dy, 2.8, 6.5, '#b6f3ff')
      }
    }
    ctx.restore()
  }

  private drawHangingIcicle(sim: SeasonSimulation, ic: HangingIcicle): void {
    if (!this.visible(ic.x, ic.w + 60)) return
    const ctx = this.ctx
    const solidAmt = 1 - ic.meltVisual
    ctx.save()
    // Ornate hanging frost stone arch bracket at top
    ctx.fillStyle = '#4e6c88'
    ctx.beginPath()
    ctx.roundRect(ic.x - 10, ic.y - 16, ic.w + 20, 20, 6)
    ctx.fill()
    ctx.strokeStyle = '#d4eeff'
    ctx.lineWidth = 1.4
    ctx.stroke()

    if (solidAmt > 0.04) {
      ctx.globalAlpha = solidAmt
      this.glow(ic.x + ic.w * 0.5, ic.y + ic.h * 0.5, 86, '#a8ecff', 0.34 * solidAmt)
      // Three jagged crystal stalactite spears pointing downward!
      const spikes = [
        [ic.x + 10, ic.h * 0.78, 12],
        [ic.x + ic.w * 0.5, ic.h, 16],
        [ic.x + ic.w - 10, ic.h * 0.82, 12],
      ] as const
      for (const [sx, sh, hw] of spikes) {
        const g = ctx.createLinearGradient(sx, ic.y, sx, ic.y + sh)
        g.addColorStop(0, '#f4fdff')
        g.addColorStop(0.55, '#8bdcf7')
        g.addColorStop(1, '#3b8ec4')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.moveTo(sx - hw, ic.y + 2)
        ctx.lineTo(sx + hw, ic.y + 2)
        ctx.lineTo(sx, ic.y + sh)
        ctx.closePath()
        ctx.fill()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
      this.sparkle(ic.x + ic.w * 0.5, ic.y + ic.h - 16, 6, '#ffffff')
      if (abs(sim.player.x - ic.x) < 460) {
        this.drawDiegeticBadge(ic.x + ic.w * 0.5, ic.y + ic.h + 24, '2', '夏 · 融化冬冰锥', 'rgba(26, 98, 146, 0.90)')
      }
    } else {
      // Melted harmless summer mist droplets!
      ctx.globalAlpha = 0.72
      for (let i = 0; i < 8; i++) {
        const phase = (this.clock * 2.1 + i * 0.17) % 1
        const dx = ic.x + 8 + ((i * 13) % (ic.w - 12))
        const dy = ic.y + phase * ic.h
        this.ellipse(dx, dy, 3, 7, '#a8f2ff')
      }
    }
    ctx.restore()
  }

  private drawBell(sim: SeasonSimulation, b: SeasonBell, idx: number): void {
    if (!this.visible(b.x, 140)) return
    const ctx = this.ctx
    const active = isBellActive(b, sim.season)
    const r = b.ring
    const isThermal = b.kind === 'thermal'
    const isVine = b.kind === 'vine'
    const isWinter = b.kind === 'winter'

    // Draw Spring Vine stalk descending from top canopy!
    if (isVine) {
      ctx.save()
      const topY = b.retractedY - 65
      if (!active) {
        // Dotted sight-read growth path down to b.baseY!
        ctx.strokeStyle = 'rgba(138, 224, 168, 0.45)'
        ctx.lineWidth = 2
        ctx.setLineDash([6, 8])
        ctx.beginPath()
        ctx.moveTo(b.x, b.y)
        ctx.lineTo(b.x, b.baseY)
        ctx.stroke()
        ctx.setLineDash([])
        this.ellipse(b.x, b.baseY, 18, 18, 'rgba(255, 192, 218, 0.45)', 1.6)
      }
      ctx.strokeStyle = active ? '#4ca372' : '#587c6a'
      ctx.lineWidth = active ? 4.5 : 3
      ctx.beginPath()
      ctx.moveTo(b.x, topY)
      for (let vy = topY; vy <= b.y - 24; vy += 24) {
        ctx.lineTo(b.x + sin(vy * 0.06 + this.clock * 2) * (active ? 8 : 3), vy)
      }
      ctx.stroke()
      if (active) {
        for (let vy = topY + 26; vy < b.y - 30; vy += 38) {
          const side = ((vy / 38) | 0) % 2 ? 1 : -1
          this.ellipse(b.x + side * 12, vy, 9, 4.5, '#78c990')
          this.ellipse(b.x - side * 8, vy + 10, 5.5, 4, '#ffc2d8')
        }
      }
      ctx.restore()
    }

    const ink = isThermal ? '#b64926' : isVine ? '#a8426f' : isWinter ? '#2e6599' : '#126e75'
    const light = isThermal ? '#ffd166' : isVine ? '#ffc0d8' : isWinter ? '#b6e6ff' : '#9cf8eb'
    const edge = isThermal ? '#fff2c2' : isVine ? '#fff0f6' : isWinter ? '#f0fbff' : '#ebfff6'

    const swayAngle = b.sway && !active ? sin(sim.chimeClock * 5.4) * 0.24 : 0
    const swing = r > 0 ? r * 0.44 * sin((1 - r) * 26) * (b.hitDir || 1) : 0
    const recoil = b.kick > 0 ? -sin(b.kick * PI) * 7 : 0

    ctx.save()
    ctx.translate(b.x, b.y + recoil)
    ctx.rotate(swayAngle + swing)

    if (active) {
      this.glow(0, 0, isThermal || isVine ? 76 : 64, light, 0.36 + r * 0.38)
      if (isThermal) {
        const pulse = (this.clock * 1.6 + idx) % 1
        ctx.save()
        ctx.globalAlpha = (1 - pulse) * 0.72
        this.ellipse(0, -10 - pulse * 36, 22 + pulse * 24, 8 + pulse * 6, '#ffe07d', 2.2)
        ctx.restore()
      }
      if (isWinter) {
        ctx.save()
        ctx.globalAlpha = 0.88
        this.ellipse(0, -4, 38, 38, '#d4f3ff', 2.0)
        for (let j = 0; j < 8; j++) {
          this.sparkle(cos((j * TAU) / 8) * 38, -4 + sin((j * TAU) / 8) * 38, 3.2, '#ffffff')
        }
        ctx.restore()
      }
    } else {
      ctx.globalAlpha = 0.44
    }

    this.shape('M0 -28L0 26', '', active ? '#76533f' : '#6c7c88', 1.6)
    this.ellipse(0, -24, 5, 5, edge, 1.4)
    this.shape('M-22 6Q-15 0 -15 -7Q-13 -24 0 -26Q13 -24 15 -7Q15 0 22 6Q0 14 -22 6Z', ink, edge, 1.9)
    this.shape('M-18 2Q0 9 18 2 M-9 -7Q-8 -14 -3 -17', '', '#fff3c9', 1.45)
    this.ellipse(0, 11, 3.8, 4.2, light)
    ctx.translate(0, 20)
    ctx.rotate(-0.14 + 0.18 * sin(this.clock * 2.4 + idx) + swing * 0.65)
    this.shape('M-5 0L6 0L7 25L-5 24Z', ink, edge, 1.1)
    this.shape('M0 4V15', '', '#fff0c0', 1.1)

    if (r > 0) {
      ctx.globalAlpha = 0.36 + 0.56 * r
      this.ellipse(0, -18, 26 + (1 - r) * 66, 26 + (1 - r) * 66, light, 2.3)
      for (let j = 0; j < 5; j++) {
        this.sparkle(cos((j * TAU) / 5 + r * 2) * 36, sin((j * TAU) / 5 + r * 2) * 36, 4.8 * r + 1.2, edge)
      }
    }
    ctx.restore()

    if (!active && abs(sim.player.x - b.x) < 440) {
      const m = SEASON_META[b.season]
      const verb = isThermal ? '夏 · 热铃高跃' : isVine ? '春 · 藤铃垂落' : isWinter ? '冬 · 定住摇铃' : '秋 · 连环风铃'
      const bg = isThermal ? 'rgba(176, 86, 26, 0.86)' : isVine ? 'rgba(164, 62, 102, 0.88)' : isWinter ? 'rgba(42, 86, 134, 0.86)' : 'rgba(20, 102, 106, 0.86)'
      this.drawDiegeticBadge(b.x, (isVine ? b.baseY : b.y) - 52, m.key, verb, bg)
    }
  }

  private drawGuard(sim: SeasonSimulation, g: SnapshotGuard): void {
    if (g.broken || !this.visible(g.x, 180)) return
    const ctx = this.ctx
    const frozen = g.frozen
    const bob = frozen ? 0 : sin(this.clock * 2.5) * 5
    const tilt = frozen ? 0 : g.dir * 0.035
    const x = g.x
    const y = g.y - 68 + bob

    ctx.save()
    this.ellipse(x, g.y + 2, 30 - bob * 0.4, 5.5, '#11243855')
    if (!frozen && sim.slabs[g.slabId]?.kind === 'water') {
      // Hovering frost-crystal ring so the finale guard reads as floating gracefully above liquid water outside Winter!
      this.ellipse(x, g.y - 4 + bob * 0.5, 34, 8, 'rgba(182, 238, 255, 0.65)', 2)
      this.ellipse(x, g.y - 4 + bob * 0.5, 22, 4.5, 'rgba(255, 250, 224, 0.45)')
    }
    ctx.translate(x, y)
    ctx.rotate(tilt)

    const accent = frozen ? '#b8ebff' : g.phase === 'telegraph' ? '#ffae66' : '#f0c670'
    this.glow(0, 2, frozen ? 86 : 70, accent, frozen ? 0.38 : 0.26)

    if (!frozen && g.phase === 'telegraph') {
      const k = 1 - clamp(g.timer / 0.7, 0, 1)
      ctx.globalAlpha = 0.38 + 0.55 * (1 - k)
      this.ellipse(0, 4, 34 + k * 36, 46 + k * 36, '#ffb773', 2.2)
      ctx.globalAlpha = 1
    } else if (!frozen && g.phase === 'pulse') {
      const k = 1 - g.pulse
      ctx.globalAlpha = 0.68 * g.pulse
      this.ellipse(0, 4, 30 + k * 46, 30 + k * 46, '#ffd38f', 3.2)
      ctx.globalAlpha = 1
    }

    const sway = frozen ? 0 : sin(this.clock * 3.4) * 4
    this.shape(`M-16 42Q-20 56 ${sway - 22} 67L${sway - 12} 61Q-11 52 -9 42Z`, frozen ? '#79a8ce' : '#2e6a77', '#fff5d688', 1)
    this.shape(`M14 42Q19 55 ${sway + 20} 65L${sway + 11} 59Q11 51 8 42Z`, frozen ? '#9ac2df' : '#c8844c', '#fff5d688', 1)

    ctx.save()
    ctx.shadowColor = '#10243877'
    ctx.shadowBlur = 10
    ctx.shadowOffsetY = 4
    this.shape('M-28 -36Q-28 -54 0 -54Q28 -54 28 -36L28 43Q0 47 -28 43Z', frozen ? '#eef9ff' : '#f9f1dc', frozen ? '#8ed4f5' : '#d9b772', 1.8)
    ctx.restore()
    this.shape('M-21 -32Q-21 -45 0 -45Q21 -45 21 -32L21 27L-21 27Z', frozen ? '#2b4f78' : '#18394f', '#e7c77f99', 1.1)
    this.sparkle(-11, -28, 3.2, '#fff3c7')
    this.sparkle(12, -22, 2.5, '#d9f7ff')

    ctx.save()
    ctx.scale(g.dir || -1, 1)
    this.shape('M-13 27Q-14 2 -8 -11Q-4 -20 3 -19Q11 -18 12 -6Q15 8 14 27Z', frozen ? '#1c3252' : '#102638')
    this.ellipse(11, -2, 4.4, 4.4, frozen ? '#a8ecff' : '#fff3c9')
    ctx.restore()

    this.ellipse(0, 35, 5.5, 5.5, frozen ? '#5bbbe6' : '#c98c3a')
    this.ellipse(0, 35, 5.5, 5.5, '#fff8df', 1.1)

    if (frozen) {
      ctx.globalAlpha = 0.88
      this.shape(
        'M-38 -18 L-24 -62 L0 -68 L26 -58 L38 -14 L34 48 L0 54 L-34 46 Z',
        'rgba(184, 236, 255, 0.34)',
        '#e8faff',
        2.2,
      )
      for (const [cx, cy] of [
        [-30, -44],
        [30, -40],
        [-28, 34],
        [30, 32],
      ] as const) {
        this.sparkle(cx, cy, 4.8, '#ffffff')
      }
    } else {
      ctx.globalAlpha = 0.85
      this.ellipse(0, -4, 37, 56, '#f6d687', 2)
    }

    if (g.flash > 0) {
      ctx.globalAlpha = g.flash * 0.72
      this.shape('M-28 -36Q-28 -54 0 -54Q28 -54 28 -36L28 43Q0 47 -28 43Z', '#fff8df')
    }
    ctx.restore()

    if (abs(sim.player.x - g.x) < 460) {
      const arrow = g.y < sim.player.y - 28 ? '↑ ' : g.y > sim.player.y + 28 ? '↓ ' : ''
      if (frozen) {
        this.drawDiegeticBadge(g.x, g.y - 142, 'J', `${arrow}斩碎冰影超弹+刷新冲刺`, 'rgba(26, 108, 148, 0.92)', true)
      } else {
        this.drawDiegeticBadge(g.x, g.y - 142, '4', '冬 · 寒霜冻结守卫', 'rgba(64, 52, 86, 0.88)')
      }
    }
  }

  private drawLeafGlyph(x: number, y: number, s: number, angle: number, color: string, rich = false): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(s, s)
    this.shape(
      'M1 17 Q-1 4 -17 3 Q-22 -3 -17 -8 Q-18 -12 -11 -12 Q-9 -17 -3 -16 L0 -5 L2 -16 Q8 -19 12 -14 Q19 -15 18 -9 Q23 -6 19 0 Q2 2 2 17Z',
      color,
      rich ? '#fff6bc' : '',
      1.4,
    )
    if (rich) {
      this.shape('M0 9Q-6 0 -14 -1 M0 8Q-4 -5 -9 -10 M1 11Q4 -4 10 -13 M1 9Q7 -1 16 -4 M1 14Q1 1 0 -5', '', '#ffe990', 1.24)
      this.shape('M1 16Q3 23 -3 26', '', '#fff1a8', 2)
    }
    ctx.restore()
  }

  private drawCollectibleLeaf(leaf: SeasonLeaf, i: number): void {
    if (leaf.taken || !this.visible(leaf.x)) return
    const t = this.clock * 2.4 + i
    const y = leaf.y + sin(t) * 5
    const meta = SEASON_META[leaf.season]
    this.ctx.save()
    this.ctx.translate(leaf.x, y)
    this.glow(0, 0, 48, meta.swatch, 0.42)
    this.ctx.shadowColor = '#4a32158a'
    this.ctx.shadowBlur = 4
    this.drawLeafGlyph(0, -2, 1.04, -0.4 + 0.12 * sin(t), meta.swatch, true)
    this.ctx.shadowBlur = 0
    this.sparkle(18, -19, 4.5 + 1.6 * sin(t), '#fffdf0')
    this.sparkle(-18, 13, 3.2, meta.rippleColor)
    this.ctx.restore()
  }

  private drawTerminal(
    sim: SeasonSimulation,
    hideTerminalBadge = false,
    at?: { readonly x: number; readonly y: number },
  ): void {
    // Caller override (e.g. Level 2 windclock) wins; otherwise room mode only draws in the terminal room.
    const room = this.roomOf(sim)
    const x = at ? at.x : room ? room.terminal?.x : COURSE_TERMINAL.x
    const y = at ? at.y : room ? room.terminal?.y : COURSE_TERMINAL.y
    if (x === undefined || y === undefined) return
    if (!this.visible(x, 180)) return
    const ctx = this.ctx
    this.ellipse(x, y, 78, 8, '#11415944')
    this.glow(x, y - 92, 134, sim.nearTerminal ? '#ffeda1' : '#c7f3f3', sim.nearTerminal ? 0.56 : 0.22)
    ctx.save()
    ctx.translate(x - 81, y - 211)
    ctx.scale(162 / 312, 214 / 414)
    ctx.clip(new Path2D('M0 34H120V0H196V34H312V414H0Z'))
    ctx.drawImage(this.stoneImg, 151, 592, 312, 414, 0, 0, 312, 414)
    ctx.restore()

    const t = sin(this.clock * 3)
    this.glow(x, y - 71, 44, '#a4ffff', 0.65 + 0.17 * t)
    ctx.fillStyle = '#ffffffba'
    ctx.fillRect(x - 34, y - 85 + t * 17, 68, 1.6)
    this.sparkle(x - 4, y - 212, 9 + 3 * t)

    if (hideTerminalBadge) return

    if (sim.nearTerminal) {
      this.drawDiegeticBadge(x, y - 246, 'E', '打印回 3D 巨型相片桌', 'rgba(20, 74, 96, 0.94)', true)
    } else {
      ctx.save()
      ctx.font = 'bold 19px "Microsoft YaHei",sans-serif'
      ctx.textAlign = 'center'
      ctx.shadowBlur = 7
      ctx.shadowColor = '#0a3556'
      ctx.fillStyle = '#fff6cd'
      ctx.fillText('小型 3D 打印终端', x, y - 238)
      ctx.restore()
    }
  }

  private frameIndex(sim: SeasonSimulation, down: boolean): number {
    const p = sim.player
    if (p.dash) return 9
    if (p.strike > 0.025) return 11
    if (!p.on) return p.vy < 45 ? 2 : 3
    if (abs(p.vx) > 26) return 4 + (Math.floor(p.run) % 4)
    if (p.land > 0.035 || down) return 8
    return this.clock % 3.75 > 3.625 ? 1 : 0
  }

  private drawActor(frame: number, x: number, y: number, dir: number): void {
    const [sx, sy, sw, sh, anchor, h] = MINI_POSES[frame]!
    const k = h / sh
    this.ctx.save()
    this.ctx.translate(x, y + 1)
    this.ctx.scale(dir, 1)
    this.ctx.drawImage(this.miniSprite, sx, sy, sw, sh, (sx - anchor) * k, -sh * k, sw * k, sh * k)
    this.ctx.restore()
  }

  private drawSlash(sim: SeasonSimulation): void {
    const p = sim.player
    const t = 1 - p.strike / SWING_DURATION
    const localAim = p.face < 0 ? Math.atan2(sin(p.aim || 0), -cos(p.aim || 0)) : p.aim || 0
    const tint = SEASON_META[sim.season].rippleColor
    this.ctx.save()
    this.ctx.translate(p.x, p.y - 44)
    this.ctx.scale(p.face, 1)
    if (p.dir) this.ctx.rotate(PI * 0.5 * p.dir)
    else this.ctx.rotate(clamp(localAim, -0.85, 0.85) * 0.22)
    this.ctx.rotate(-0.38 + t * 0.92)
    this.ctx.globalAlpha = clamp((1 - t) * 3.2, 0, 1)
    this.shape('M17 -89 Q206 -9 30 79 Q151 -4 17 -89Z', '#f4ffff')
    this.shape('M30 -88 Q209 -7 50 78 Q188 -5 30 -88Z', tint)
    this.shape('M8 -78 Q156 -25 62 44 Q160 -21 8 -78Z', '#fff7be')
    this.sparkle(106, 8, 13)
    this.ctx.restore()
  }

  private drawEffect(a: FlareFx): void {
    const t = a.t / a.duration
    const r = a.size * (0.28 + 0.72 * (1 - (1 - t) ** 3))
    const ctx = this.ctx
    ctx.save()
    ctx.globalAlpha = 1 - t
    ctx.translate(a.x, a.y)
    if (a.kind === 'season') {
      this.ellipse(0, 0, r * 1.45, r * 1.05, a.color, 5.5 * (1 - t) + 1.5)
      this.ellipse(0, 0, r * 1.12, r * 0.82, '#ffffff', 2.4 * (1 - t))
      for (let j = 0; j < 8; j++) {
        this.sparkle(cos((j * TAU) / 8 + t * 1.4) * r * 1.2, sin((j * TAU) / 8 + t * 1.4) * r * 0.88, 9 * (1 - t), a.color)
      }
    } else if (a.kind === 'chord' || a.kind === 'frost' || a.kind === 'petal') {
      this.ellipse(0, 0, r, r * 0.78, a.color, 3.0 * (1 - t) + 1)
      this.ellipse(0, 0, r * 0.72, r * 0.55, '#fff8dd', 1.6)
      for (let j = 0; j < 6; j++) {
        this.sparkle(r * cos((j * TAU) / 6), 0.78 * r * sin((j * TAU) / 6), 8 * (1 - t), a.color)
      }
    } else if (a.kind === 'star') {
      this.sparkle(0, 0, r * 0.76, a.color)
      this.ellipse(0, 0, r, r, '#ffe791', 1.8)
    } else if (a.kind === 'land') {
      this.ellipse(0, 0, r, r * 0.1, a.color, 2)
    } else {
      this.ellipse(0, 0, r * 0.28, r, a.color, 2)
    }
    ctx.restore()
  }

  /** Quiet dashed trajectory from the player's chest to the currently highlighted bounce target. */
  private drawAimArc(x1: number, y1: number, x2: number, y2: number, color: string): void {
    const dx = x2 - x1
    const dy = y2 - y1
    if (dx * dx + dy * dy < 64 * 64) return
    const ctx = this.ctx
    const cx = (x1 + x2) * 0.5
    const cy = min(y1, y2) - clamp(abs(dy) * 0.32, 16, 96)
    ctx.save()
    ctx.globalAlpha = 0.34
    ctx.strokeStyle = color
    ctx.lineWidth = 1.8
    ctx.setLineDash([5, 9])
    ctx.lineDashOffset = -this.clock * 34
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.quadraticCurveTo(cx, cy, x2, y2)
    ctx.stroke()
    ctx.setLineDash([])
    const a = Math.atan2(y2 - cy, x2 - cx)
    const tipX = x2 - Math.cos(a) * 12
    const tipY = y2 - Math.sin(a) * 12
    ctx.globalAlpha = 0.46
    ctx.beginPath()
    ctx.moveTo(tipX - Math.cos(a - 0.55) * 9, tipY - Math.sin(a - 0.55) * 9)
    ctx.lineTo(tipX, tipY)
    ctx.lineTo(tipX - Math.cos(a + 0.55) * 9, tipY - Math.sin(a + 0.55) * 9)
    ctx.stroke()
    ctx.restore()
  }

  /**
   * Bounce-target cues: same priority/labels as before, plus kind colour, a breathing outer ring,
   * ↑/↓ direction prefix, badge flip near the bottom edge and a faint aim arc. Never changes which
   * bells are active — inactive bells keep their own season-switch badges in drawBell().
   */
  private drawTargetCues(sim: SeasonSimulation, down: boolean): void {
    const ctx = this.ctx
    const p = sim.player
    const targetB = findTargetBell(sim, 0, down)
    if (targetB) {
      const color =
        targetB.kind === 'thermal' ? '#ffd166' : targetB.kind === 'vine' ? '#ffc0d8' : targetB.kind === 'winter' ? '#b6e6ff' : '#9cf8eb'
      const vertical = targetB.y < p.y - 28 ? '↑ ' : targetB.y > p.y + 28 ? '↓ ' : ''
      ctx.save()
      ctx.globalAlpha = 0.72 + 0.24 * sin(this.clock * 12)
      this.ellipse(targetB.x, targetB.y, 44, 44, color, 2.4)
      ctx.globalAlpha = 0.4 + 0.22 * sin(this.clock * 8)
      ctx.setLineDash([8, 9])
      ctx.lineDashOffset = -this.clock * 26
      this.ellipse(targetB.x, targetB.y, 55 + 2.5 * sin(this.clock * 6), 55 + 2.5 * sin(this.clock * 6), color, 1.5)
      ctx.restore()
      this.drawAimArc(p.x, p.y - 46, targetB.x, targetB.y, color)
      const label = targetB.kind === 'thermal' ? '热铃高跃' : targetB.kind === 'vine' ? '藤铃攀跃' : '击铃借力'
      const below = targetB.y + 88 <= this.height - 52
      this.drawDiegeticBadge(targetB.x, targetB.y + (below ? 62 : -70), 'J', vertical + label, 'rgba(18, 86, 98, 0.92)', true)
      return
    }
    const targetG = findTargetGuard(sim)
    if (targetG && targetG.frozen) {
      ctx.save()
      ctx.globalAlpha = 0.75 + 0.2 * sin(this.clock * 12)
      this.ellipse(targetG.x, targetG.y - 56, 52, 62, '#c8f5ff', 2.4)
      ctx.restore()
      this.drawAimArc(p.x, p.y - 46, targetG.x, targetG.y - 56, '#c8f5ff')
    }
  }

  /**
   * Every normal room ends in the same round portal. Its visible circle is the actual
   * trigger circle (centre + radius from CourseRoom.portal): dark, barred and padlocked
   * until the room's ordered season/bell contract is met, then a bright open vortex.
   */
  private drawPortal(sim: SeasonSimulation): void {
    const portal = this.roomOf(sim)?.portal
    if (!portal) return
    const ready = roomRequirementsMet(sim)
    const ctx = this.ctx
    const { x, y, r } = portal
    const t = this.clock
    ctx.save()
    if (ready) {
      this.glow(x, y, r + 46, '#8ef8ed', 0.25 + 0.035 * sin(t * 3.4))
      const halo = ctx.createRadialGradient(x, y, r * 0.22, x, y, r)
      halo.addColorStop(0, 'rgba(255,253,224,0.98)')
      halo.addColorStop(0.34, 'rgba(136,248,235,0.92)')
      halo.addColorStop(0.72, 'rgba(28,145,157,0.92)')
      halo.addColorStop(1, 'rgba(10,62,85,0.96)')
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.fill()
      for (let i = 0; i < 3; i++) {
        const start = t * 1.75 + i * (TAU / 3)
        ctx.strokeStyle = i === 0 ? 'rgba(255,253,218,0.95)' : 'rgba(193,255,243,0.82)'
        ctx.lineWidth = i === 0 ? 4.2 : 3
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.arc(x, y, r * (0.54 + i * 0.07), start, start + 1.15)
        ctx.stroke()
      }
      for (let i = 0; i < 5; i++) {
        const a = t * 0.9 + i * (TAU / 5)
        this.sparkle(x + cos(a) * (r + 10), y + sin(a * 1.3) * (r + 5), 3.4 + 1.7 * sin(t * 3 + i), '#fffad2')
      }
    } else {
      this.glow(x, y, r + 18, '#92a8c5', 0.10)
      const dark = ctx.createRadialGradient(x, y, r * 0.15, x, y, r)
      dark.addColorStop(0, 'rgba(59,73,92,0.96)')
      dark.addColorStop(0.72, 'rgba(32,45,63,0.97)')
      dark.addColorStop(1, 'rgba(15,25,40,0.98)')
      ctx.fillStyle = dark
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.fill()
      ctx.strokeStyle = 'rgba(178,194,212,0.76)'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(x - r * 0.48, y - r * 0.48)
      ctx.lineTo(x + r * 0.48, y + r * 0.48)
      ctx.moveTo(x + r * 0.48, y - r * 0.48)
      ctx.lineTo(x - r * 0.48, y + r * 0.48)
      ctx.stroke()
      // Padlock: a closed portal must read as a lock before the player gets close.
      ctx.strokeStyle = 'rgba(235,242,250,0.92)'
      ctx.lineWidth = 4.5
      ctx.beginPath()
      ctx.arc(x, y - 8, 13, PI, 0)
      ctx.stroke()
      ctx.fillStyle = 'rgba(222,235,245,0.94)'
      ctx.beginPath()
      ctx.roundRect(x - 19, y - 9, 38, 30, 7)
      ctx.fill()
      ctx.fillStyle = 'rgba(24,43,61,0.96)'
      ctx.beginPath()
      ctx.arc(x, y + 3, 3.7, 0, TAU)
      ctx.fill()
      ctx.fillRect(x - 1.8, y + 4, 3.6, 9)
    }
    ctx.strokeStyle = ready ? 'rgba(226,255,250,0.96)' : 'rgba(191,207,225,0.78)'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.stroke()
    ctx.strokeStyle = ready ? 'rgba(111,248,231,0.78)' : 'rgba(79,104,130,0.88)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(x, y, r - 10, 0, TAU)
    ctx.stroke()
    ctx.restore()
  }

  /** A readable in-world goal plate; the top HUD can otherwise cover high goal areas. */
  private drawExitSign(sim: SeasonSimulation): void {
    const room = this.roomOf(sim)
    const portal = room?.portal
    if (!room || !portal) return
    const ready = roomRequirementsMet(sim)
    const cx = portal.x
    const cy = clamp(portal.y + portal.r + 30, 212, this.height - 95)
    this.drawDiegeticBadge(
      cx,
      cy,
      '门',
      ready ? '传送门 · 进入下一间' : '传送门未启 · 完成切季与击铃',
      ready ? 'rgba(22, 112, 108, 0.95)' : 'rgba(52, 67, 90, 0.92)',
      ready,
    )
  }

  private drawForeground(room: CourseRoom | null): void {
    const ctx = this.ctx
    const W = this.width
    ctx.save()
    if (room) {
      const left = room.originX - this.cam
      const right = left + room.width
      // Bottom-corner paper-cut ruins anchored to the room, kept below the y≈760 walk band and
      // fixed in screen space so the locked room never drifts behind them.
      ctx.globalAlpha = 0.55
      for (const [x, y, w, flip] of [
        [left - 90, 826, 520, 0],
        [right - 430, 826, 520, 1],
      ] as const) {
        if (x + w < 0 || x > W) continue
        ctx.save()
        ctx.translate(x + (flip ? w : 0), y + sin(this.clock * 0.65 + x) * 3)
        if (flip) ctx.scale(-1, 1)
        this.stonework(3, 0, 0, w, w * 0.1693)
        ctx.restore()
      }
    } else {
      const d = this.cam * 1.14
      ctx.translate(-d, this.lift * 1.08)
      for (const [x, y, w, flip] of [
        [-320, 745, 860, 0],
        [1120, 822, 850, 1],
        [2540, 812, 920, 0],
        [4120, 790, 880, 1],
        [5840, 808, 920, 0],
        [7820, 800, 900, 1],
        [9820, 810, 920, 0],
      ] as const) {
        if (x + w < d || x > d + W) continue
        ctx.save()
        ctx.translate(x + (flip ? w : 0), y + sin(this.clock * 0.65 + x) * 3)
        if (flip) ctx.scale(-1, 1)
        this.stonework(3, 0, 0, w, w * 0.1693)
        ctx.restore()
      }
    }
    ctx.restore()
    this.drawSeasonParticles(true)
  }

  render(sim: SeasonSimulation, down = false, options?: Render2DOptions): void {
    const activeRoom = this.roomOf(sim)
    const room = activeRoom ? this.lockRoomCamera(sim) : null
    const ctx = this.ctx
    this.hideHints = !!options?.hideHints
    const hideActor = options?.hideActor ?? false
    const hideTerminalBadge = options?.hideTerminalBadge ?? false
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'medium'

    ctx.save()
    this.drawBackground(room)
    ctx.translate(-this.cam, room ? 0 : this.lift)
    if (this.shake > 0.05) {
      ctx.translate(this.shake * sin(this.clock * 255), this.shake * 0.8 * cos(this.clock * 234))
    }

    if (room) this.drawSlabSupports(sim)
    for (const tw of sim.tailwinds) this.drawTailwind(sim, tw)
    if (room) this.drawSlabs(sim)
    else for (const s of sim.slabs) this.drawSlab(sim, s, false)
    for (const bud of sim.buds) this.drawBlossomBud(sim, bud)
    for (const bar of sim.barriers) this.drawIceBarrier(sim, bar)
    for (const ic of sim.icicles) this.drawHangingIcicle(sim, ic)
    this.drawTerminal(sim, hideTerminalBadge, options?.terminal)
    sim.leaves.forEach((l, i) => this.drawCollectibleLeaf(l, i))
    options?.drawCourse?.(ctx)
    sim.bells.forEach((b, i) => this.drawBell(sim, b, i))
    sim.guards.forEach((g) => this.drawGuard(sim, g))
    if (room) this.drawPortal(sim)

    if (room && !hideTerminalBadge) this.drawExitSign(sim)

    if (!hideActor) {
      const p = sim.player
      if (!this.hideHints) this.drawTargetCues(sim, down)

      const floor = sim.slabs
        .filter((s) => isSlabSolid(s, sim.season) && groundedAt(p.x, s) && s.y + s.sinkOffset >= p.y - 2)
        .sort((a, b) => a.y - b.y)[0]
      if (floor && floor.y + floor.sinkOffset - p.y < 220) {
        const fy = floor.y + floor.sinkOffset
        const k = 1 - (fy - p.y) / 220
        ctx.globalAlpha = k * 0.46
        this.ellipse(p.x, fy + 2, 30 * k, 4.2, '#22344d')
        ctx.globalAlpha = 1
      }

      for (const gh of this.ghosts) {
        ctx.globalAlpha = (1 - gh.t / 0.148) * 0.48
        this.drawActor(9, gh.x, gh.y, gh.face)
      }
      ctx.globalAlpha = 1

      if (p.dash) {
        ctx.save()
        ctx.translate(p.x, p.y - 39)
        ctx.scale(p.face, 1)
        this.shape('M38 -5Q-22 -32 -174 -27L-57 -18L-221 -10L-74 -4L-144 10Q-27 9 38 -5', '#d4ffff66')
        this.shape('M-14 -10L-163 -15L-84 -12L-211 -1Z', '#fffde7')
        ctx.restore()
      }

      // Crisp Visual Air-Dash Recharge Halo (冲刺充能光环) when airborne with airDash ready!
      if (p.airDash > 0 && !p.on && !p.dash) {
        ctx.save()
        const pulse = 0.78 + 0.22 * sin(this.clock * 9)
        this.glow(p.x, p.y - 42, 46, '#96f6ff', 0.26 * pulse)
        ctx.globalAlpha = 0.76 * pulse
        this.ellipse(p.x, p.y - 42, 28, 38, '#a6f9ff', 2.0)
        this.sparkle(p.x - p.face * 26, p.y - 54, 5.5, '#fff6c4')
        ctx.restore()
      }
      if (p.refresh > 0) {
        ctx.save()
        ctx.globalAlpha = (p.refresh / 0.42) * 0.85
        this.ellipse(p.x, p.y - 40, 26 + (1 - p.refresh / 0.42) * 32, 36 + (1 - p.refresh / 0.42) * 32, '#a8fff7', 2.4)
        this.sparkle(p.x - 24, p.y - 60, (7.5 * p.refresh) / 0.42, '#fff6c8')
        this.sparkle(p.x + 24, p.y - 24, (6.5 * p.refresh) / 0.42, '#9cf8ff')
        ctx.restore()
      }

      this.drawActor(this.frameIndex(sim, down), p.x, p.y, p.face)
      if (p.strike > 0) this.drawSlash(sim)
    }

    for (const d of this.dust) {
      ctx.globalAlpha = 1 - d.t / d.life
      if (d.shape === 'petal') {
        ctx.save()
        ctx.translate(d.x, d.y)
        ctx.rotate((d.rot ?? 0) + d.t * 4)
        this.ellipse(0, 0, d.r * 1.6, d.r * 0.95, d.color)
        ctx.restore()
      } else if (d.shape === 'shard') {
        ctx.save()
        ctx.translate(d.x, d.y)
        ctx.rotate((d.rot ?? 0) + d.t * 5)
        ctx.fillStyle = d.color
        ctx.beginPath()
        ctx.moveTo(0, -d.r * 2.1)
        ctx.lineTo(d.r * 1.3, 0)
        ctx.lineTo(0, d.r * 2.1)
        ctx.lineTo(-d.r * 1.3, 0)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      } else {
        this.sparkle(d.x, d.y, d.r * 1.5, d.color)
      }
    }
    ctx.globalAlpha = 1
    for (const f of this.flashes) this.drawEffect(f)
    ctx.restore()

    this.drawForeground(room)

    if (this.flash > 0) {
      ctx.save()
      ctx.globalAlpha = clamp(this.flash * 4.5, 0, 0.36)
      ctx.fillStyle = this.flashColor
      ctx.fillRect(0, 0, this.width, this.height)
      ctx.restore()
    }
  }
}
