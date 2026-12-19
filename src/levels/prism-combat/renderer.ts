/**
 * Hand-painted 2D picture-book renderer for 《棱瓣回廊 · 四季折光战》.
 * Combines Level 1's full Four-Season Cloister visual setpieces (Blossom Buds & Updrafts,
 * Sinking Lotus Pads, Crumbling Leaf Ledges, Frozen Streams, Snow-Capped Thorns,
 * Ice Barriers, Hanging Icicles, Tailwind Tunnels, Seasonal Chimes & Leaves)
 * with the cleanly extracted 8-pose Prism Petal Spirit sprite atlas.
 */

import { SEASON_META } from '../../world2d/season-course.ts'
import { PRISM_ATLAS_FRAMES } from './atlas.ts'
import {
  CRUMBLE_DURATION,
  LOTUS_SINK_DURATION,
  PRISM_TERMINAL,
  PRISM_WORLD_END,
  PRISM_WORLD_HEIGHT,
  SEASON_ORDER,
  SWING_DURATION,
  groundedAt,
  isCombatBellActive,
  isCombatSlabSolid,
  type BlossomBud,
  type CombatBell,
  type CombatEvent,
  type CombatSlab,
  type HangingIcicle,
  type IceBarrier,
  type PetalProjectile,
  type PrismCombatSim,
  type PrismSpirit,
  type SeasonId,
  type SeasonLeaf,
  type TailwindTunnel,
} from './sim.ts'

export interface PrismAssets2D {
  readonly sky: string
  readonly frost: string
  readonly mini: string
  readonly ruins: string
  readonly stone: string
}

interface FlareFx {
  x: number
  y: number
  size: number
  color: string
  kind: 'ring' | 'star' | 'parry' | 'watch' | 'land' | 'dash' | 'season' | 'frost' | 'petal'
  duration: number
  t: number
}

interface ParticleFx {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  t: number
  life: number
  color: string
  shape: 'petal' | 'shard' | 'spark'
  rot: number
  vr: number
}

interface CalloutFx {
  x: number
  y: number
  text: string
  color: string
  t: number
  life: number
}

interface GhostFx {
  x: number
  y: number
  face: -1 | 1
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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Failed to decode image: ${src.slice(0, 64)}`))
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
        const lo = (grade.low >> shift) & 255
        const md = (grade.mid >> shift) & 255
        const hi = (grade.high >> shift) & 255
        table[3 * l + c] = l < 142 ? mix(lo, md, l / 142) : mix(md, hi, (l - 142) / 113)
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
  const skyGrad = g.createLinearGradient(0, 0, 0, h)
  if (mode === 'spring') {
    skyGrad.addColorStop(0, '#5ea8ba')
    skyGrad.addColorStop(0.28, '#8fcdc9')
    skyGrad.addColorStop(0.58, '#e7dfd8')
    skyGrad.addColorStop(0.8, '#f0c8d2')
    skyGrad.addColorStop(1, '#9dc2b4')
  } else {
    skyGrad.addColorStop(0, '#146cb8')
    skyGrad.addColorStop(0.32, '#2f9ad6')
    skyGrad.addColorStop(0.64, '#78cfe6')
    skyGrad.addColorStop(0.86, '#bdecf0')
    skyGrad.addColorStop(1, '#4ca2b6')
  }
  g.fillStyle = skyGrad
  g.fillRect(0, 0, w, h)
  g.save()
  g.globalAlpha = 0.72
  g.filter =
    mode === 'spring'
      ? 'hue-rotate(-28deg) saturate(0.92) brightness(1.06)'
      : 'hue-rotate(12deg) saturate(1.16) brightness(1.04)'
  g.drawImage(baseSky, 0, 0, w, h)
  g.restore()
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
  for (let i = 0; i < 200; i++) {
    const x = next() * 1024
    const y = 92 + sin(x * 0.01227) * 18 + (next() - 0.5) * 52
    g.save()
    g.translate(x, y)
    g.scale(2 + next() * 3.8, 0.35 + next() * 0.45)
    const r = 18 + next() * 34
    const shade = g.createRadialGradient(0, 0, 0, 0, 0, r)
    shade.addColorStop(0, '#fbf4df24')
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

export class PrismCombatRenderer {
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D
  width = 1600
  readonly height = PRISM_WORLD_HEIGHT
  scale = 1
  cam = 0
  look = 0
  lift = 0
  shake = 0
  flash = 0
  flashColor = '#fff9d7'
  clock = 0

  private skies!: Record<SeasonId, HTMLCanvasElement | HTMLImageElement>
  private stoneAtlases!: Record<SeasonId, HTMLCanvasElement>
  private miniSprite!: HTMLCanvasElement
  private stoneImg!: HTMLCanvasElement
  private prismAtlas!: HTMLImageElement
  private wash!: HTMLCanvasElement
  private weights: Record<SeasonId, number> = { spring: 0, summer: 0, autumn: 1, winter: 0 }
  private targetSeason: SeasonId = 'autumn'
  private particles: ParticleFx[] = []
  private flares: FlareFx[] = []
  private callouts: CalloutFx[] = []
  private ghosts: GhostFx[] = []
  private flakes: { x: number; y: number; r: number; phase: number; dy: number; rate: number }[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })!
    let rand = 41
    const next = () => {
      rand = (rand * 16807) % 2147483647
      return rand / 2147483647
    }
    this.flakes = Array.from({ length: 84 }, () => ({
      x: next(),
      y: next(),
      r: 0.9 + next() * 2.5,
      phase: next() * TAU,
      dy: 14 + next() * 34,
      rate: next() + 0.3,
    }))
  }

  async init(assets: PrismAssets2D, prismAtlasUrl: string): Promise<void> {
    const [skyImg, frostImg, miniImg, ruinsImg, stoneImg, prismImg] = await Promise.all([
      loadImage(assets.sky),
      loadImage(assets.frost),
      loadImage(assets.mini),
      loadImage(assets.ruins),
      loadImage(assets.stone),
      loadImage(prismAtlasUrl),
    ])
    this.miniSprite = chromaKeySprite(miniImg)
    const keyedRuins = chromaKeySprite(ruinsImg)
    this.stoneImg = chromaKeySprite(stoneImg)
    this.stoneAtlases = makeGradedStoneAtlas(keyedRuins)
    this.prismAtlas = prismImg
    this.skies = {
      spring: makePaintedSkyCanvas('spring', skyImg),
      summer: makePaintedSkyCanvas('summer', skyImg),
      autumn: skyImg,
      winter: frostImg,
    }
    this.wash = makeWashStrip()
  }

  snapSeason(season: SeasonId): void {
    this.targetSeason = season
    for (const s of SEASON_ORDER) this.weights[s] = s === season ? 1 : 0
  }

  snapCamera(sim: PrismCombatSim): void {
    this.cam = clamp(sim.player.x - this.width * 0.38, 0, max(0, PRISM_WORLD_END - this.width))
    this.lift = clamp(340 - sim.player.y, 0, 220)
    this.look = 0
  }

  resize(rectW?: number, rectH?: number, maxDpr = 2): void {
    const rect = this.canvas.getBoundingClientRect()
    const rw = rectW ?? (rect.width || window.innerWidth)
    const rh = rectH ?? (rect.height || window.innerHeight)
    this.width = clamp((this.height * rw) / Math.max(1, rh), 1240, 2060)
    this.scale = min(window.devicePixelRatio || 1, maxDpr, 2560 / Math.max(1, rw)) * (rh / this.height)
    this.canvas.width = Math.max(1, Math.round(this.width * this.scale))
    this.canvas.height = Math.max(1, Math.round(this.height * this.scale))
  }

  private spray(
    x: number,
    y: number,
    n: number,
    colors: readonly string[],
    force = 1,
    shape: ParticleFx['shape'] = 'petal',
  ): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU
      const r = (65 + Math.random() * 230) * force
      this.particles.push({
        x,
        y,
        vx: cos(a) * r,
        vy: sin(a) * r - 85 * force,
        r: 2.2 + Math.random() * 4.4,
        t: 0,
        life: 0.32 + Math.random() * 0.55,
        color: colors[i % colors.length]!,
        shape,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 9,
      })
    }
  }

  private addCallout(x: number, y: number, text: string, color: string): void {
    this.callouts.push({ x, y, text, color, t: 0, life: 0.88 })
  }

  consumeEvents(sim: PrismCombatSim): CombatEvent[] {
    const list = sim.events.splice(0)
    const rainbow = ['#ff9fb9', '#99e2d0', '#8ecaf0', '#ffd884']
    for (const ev of list) {
      if (ev.type === 'season') {
        this.targetSeason = ev.season
        this.flash = 0.055
        this.flashColor = SEASON_META[ev.season].rippleColor
        this.flares.push({
          x: ev.x,
          y: ev.y,
          size: 300,
          color: SEASON_META[ev.season].rippleColor,
          kind: 'season',
          duration: 0.34,
          t: 0,
        })
        this.spray(
          ev.x,
          ev.y,
          15,
          [SEASON_META[ev.season].swatch, '#fff8df'],
          1.15,
          ev.season === 'winter' ? 'shard' : 'petal',
        )
      } else if (ev.type === 'jump') {
        this.flares.push({
          x: ev.x,
          y: ev.y,
          size: ev.iceBoost ? 64 : 40,
          color: ev.iceBoost ? '#d4f6ff' : '#fffbe0',
          kind: ev.iceBoost ? 'frost' : 'land',
          duration: ev.iceBoost ? 0.32 : 0.24,
          t: 0,
        })
        this.spray(ev.x, ev.y - 2, ev.iceBoost ? 14 : 6, ev.iceBoost ? ['#dff8ff', '#ffffff'] : ['#fffce0', '#b4f4ff'], ev.iceBoost ? 1.05 : 0.55, ev.iceBoost ? 'shard' : 'spark')
        if (ev.iceBoost) this.addCallout(ev.x, ev.y - 52, '冰滑助跳!', '#c8f5ff')
      } else if (ev.type === 'dash') {
        this.flares.push({ x: ev.x, y: ev.y, size: 52, color: '#a8f8ff', kind: 'dash', duration: 0.24, t: 0 })
        this.spray(ev.x, ev.y, 12, ['#d8ffff', '#fff5cc'], 0.9, 'spark')
      } else if (ev.type === 'land') {
        this.flares.push({ x: ev.x, y: ev.y, size: clamp(ev.speed * 0.045, 22, 54), color: '#fff8dc', kind: 'land', duration: 0.2, t: 0 })
        this.spray(ev.x, ev.y - 2, 7, ['#ffefb5', '#ffffff'], 0.45, 'spark')
      } else if (ev.type === 'budBounce') {
        this.shake = ev.boosted ? 3.2 : 2.1
        this.flares.push({ x: ev.x, y: ev.y - 16, size: ev.boosted ? 124 : 96, color: '#ffb8d1', kind: 'petal', duration: 0.38, t: 0 })
        this.spray(ev.x, ev.y - 16, ev.boosted ? 26 : 18, ['#ffc6db', '#ffe8f2', '#fff4c8'], ev.boosted ? 1.4 : 1.1, 'petal')
        if (ev.boosted) this.addCallout(ev.x, ev.y - 68, '春绽强弹!', '#ffc8dd')
      } else if (ev.type === 'bellHit') {
        this.shake = 2.6
        const col = ev.kind === 'thermal' ? '#ffcf6e' : ev.kind === 'vine' ? '#ffb8d4' : ev.kind === 'winter' ? '#c8eeff' : '#9cf8eb'
        this.flares.push({ x: ev.x, y: ev.y, size: 92, color: col, kind: 'ring', duration: 0.34, t: 0 })
        this.spray(ev.x, ev.y, 14, [col, '#fff9df'], 1.0, ev.kind === 'vine' ? 'petal' : 'spark')
        if (ev.chain >= 2) this.addCallout(ev.x, ev.y - 46, `连携 ×${ev.chain}`, col)
      } else if (ev.type === 'bellBlocked') {
        const m = SEASON_META[ev.needSeason]
        this.addCallout(ev.x, ev.y - 44, `需切 ${m.key} ${m.short}`, m.swatch)
      } else if (ev.type === 'parry') {
        this.shake = 4.2
        this.flash = 0.08
        this.flashColor = '#fff0b2'
        this.flares.push({ x: ev.x, y: ev.y, size: 112, color: '#ffe588', kind: 'parry', duration: 0.36, t: 0 })
        this.spray(ev.x, ev.y, 20, ['#ffe791', '#ffffff', '#a4f8ff'], 1.35, 'shard')
        this.addCallout(ev.x, ev.y - 38, 'PARRY!', '#ffe994')
      } else if (ev.type === 'spiritHit') {
        const heavy = ev.kind === 'break' || ev.kind === 'shieldBreak' || ev.kind === 'frostShatter' || ev.kind === 'parryHit'
        this.shake = heavy ? 5.2 : 2.8
        if (heavy) {
          this.flash = 0.075
          this.flashColor = ev.kind === 'frostShatter' ? '#dff6ff' : '#fff2c4'
        }
        this.flares.push({
          x: ev.x,
          y: ev.y,
          size: heavy ? 132 : 82,
          color: ev.kind === 'frostShatter' ? '#bceeff' : heavy ? '#ffe48f' : '#ffb8cc',
          kind: ev.kind === 'frostShatter' ? 'frost' : heavy ? 'parry' : 'ring',
          duration: heavy ? 0.44 : 0.3,
          t: 0,
        })
        this.spray(ev.x, ev.y, heavy ? 24 : 13, ev.kind === 'frostShatter' ? ['#d4f5ff', '#ffffff', '#94dcfa'] : rainbow, heavy ? 1.35 : 0.9, ev.kind === 'frostShatter' ? 'shard' : 'petal')
        const label =
          ev.kind === 'frostShatter'
            ? 'FROST SHATTER!'
            : ev.kind === 'break'
              ? 'BREAK!'
              : ev.kind === 'shieldBreak'
                ? 'SHIELD BREAK!'
                : ev.kind === 'parryHit'
                  ? 'COUNTER!'
                  : ev.kind === 'pogo'
                    ? ev.chain >= 2
                      ? `POGO ×${ev.chain}`
                      : 'POGO!'
                    : `-${ev.damage}`
        const col = ev.kind === 'frostShatter' ? '#b8f2ff' : heavy ? '#ffe794' : ev.kind === 'pogo' ? '#a6f8ff' : '#fff4d8'
        this.addCallout(ev.x, ev.y - 72, label, col)
      } else if (ev.type === 'spiritClank') {
        this.shake = 2.6
        this.flares.push({ x: ev.x, y: ev.y, size: 70, color: '#d2ecff', kind: 'ring', duration: 0.25, t: 0 })
        this.spray(ev.x, ev.y, 12, ['#d4f4ff', '#ffe29c'], 0.85, 'shard')
        this.addCallout(ev.x, ev.y - 54, '护盾弹刀 · 切 4 冬 / ↓+J / K', '#d4f2ff')
      } else if (ev.type === 'spiritDefeat') {
        this.shake = ev.apex ? 7.5 : 4.8
        this.flash = ev.apex ? 0.14 : 0.08
        this.flashColor = '#fff7de'
        this.flares.push({ x: ev.x, y: ev.y, size: ev.apex ? 220 : 152, color: '#ffdf92', kind: 'star', duration: 0.52, t: 0 })
        this.spray(ev.x, ev.y, ev.apex ? 42 : 28, rainbow, ev.apex ? 1.65 : 1.35, 'petal')
        this.spray(ev.x, ev.y, ev.apex ? 24 : 14, ['#fff7d4', '#b8f5ff', '#ffc4d8'], 1.45, 'shard')
      } else if (ev.type === 'leaf') {
        this.flares.push({ x: ev.x, y: ev.y, size: 84, color: '#fff3a8', kind: 'star', duration: 0.44, t: 0 })
        this.spray(ev.x, ev.y, 18, [SEASON_META[ev.season].swatch, '#fff8d4'], 1.2, 'spark')
        this.addCallout(ev.x, ev.y - 36, `四季金叶 ${ev.total}/4`, '#ffe994')
      } else if (ev.type === 'watch') {
        this.flash = 0.1
        this.flashColor = '#b8ecff'
        this.flares.push({ x: ev.x, y: ev.y, size: 360, color: '#9ee8ff', kind: 'watch', duration: 0.5, t: 0 })
        this.spray(ev.x, ev.y, 20, ['#b6f0ff', '#ffe7a6'], 1.2, 'shard')
        this.addCallout(ev.x, ev.y - 68, '02:17 怀表凝滞', '#a8eeff')
      } else if (ev.type === 'playerHurt') {
        this.shake = 4.6
        this.flash = 0.12
        this.flashColor = '#ffafc2'
        this.spray(ev.x, ev.y, 14, ['#ffb6c8', '#fff4d4'], 1.0, 'petal')
      } else if (ev.type === 'respawn') {
        this.flash = 0.13
        this.flashColor = ev.reason === 'water' || ev.reason === 'icicle' ? '#b8e8ff' : ev.reason === 'thorns' ? '#ffc4d4' : '#e2f6ff'
      }
    }
    return list
  }

  update(sim: PrismCombatSim, dt: number): void {
    this.clock += dt
    this.targetSeason = sim.season
    const rate = 1 - Math.exp(-dt * 10)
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
    if (p.dash > 0 && p.dash % 3 === 1) {
      this.ghosts.push({ x: p.x, y: p.y, face: p.face, t: 0 })
    }
    if (p.onIce && abs(p.vx) > 300 && Math.random() < dt * 24) {
      this.spray(p.x - p.face * 12, p.y - 4, 1, ['#dff8ff', '#ffffff'], 0.42, 'shard')
    }

    this.look = mix(this.look, clamp(p.vx / 520, -1, 1) * this.width * 0.09, 1 - Math.exp(-dt * 4.5))
    const targetLift = clamp(320 - p.y, 0, 240)
    this.lift = mix(this.lift, targetLift, 1 - Math.exp(-dt * 7.5))
    const goal = sim.courtyardLocked
      ? clamp(4040 - this.width * 0.5 + (p.x - 4040) * 0.25, 3400, max(3400, PRISM_WORLD_END - this.width))
      : clamp(p.x + this.look - this.width * 0.42, 0, max(0, PRISM_WORLD_END - this.width))
    this.cam = mix(this.cam, goal, 1 - Math.exp(-dt * 9.5))

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const d = this.particles[i]!
      d.t += dt
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.vy += (d.shape === 'petal' ? 120 : 320) * dt
      d.rot += d.vr * dt
      if (d.t >= d.life) this.particles.splice(i, 1)
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i]!
      f.t += dt
      if (f.t >= f.duration) this.flares.splice(i, 1)
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!
      c.t += dt
      c.y -= 44 * dt
      if (c.t >= c.life) this.callouts.splice(i, 1)
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i]!
      g.t += dt
      if (g.t >= 0.145) this.ghosts.splice(i, 1)
    }
  }

  private visible(x: number, w = 0): boolean {
    return x + w >= this.cam - 220 && x <= this.cam + this.width + 220
  }

  private shape(data: string, fill: string, line = '', width = 1): void {
    const path = new Path2D(data)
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
    }
    ctx.restore()
  }

  private stonework(id: number, x: number, y: number, w: number, h: number): void {
    const [a, b, c, d, e] = RUINS_CUTS[id]!
    let total = 0
    for (const s of SEASON_ORDER) {
      const k = this.weights[s]
      if (k < 0.003) continue
      total += k
      this.ctx.globalAlpha = k / total
      this.ctx.drawImage(this.stoneAtlases[s], a * 0.75, b * 0.75, c * 0.75, d * 0.75, x, y - (e * h) / d, w, h)
    }
    this.ctx.globalAlpha = 1
  }

  private drawDiegeticBadge(x: number, y: number, key: string, text: string, bg: string, active = false): void {
    const ctx = this.ctx
    ctx.save()
    ctx.font = '600 13.5px "Microsoft YaHei","PingFang SC",sans-serif'
    const tw = ctx.measureText(text).width
    const keyW = max(22, ctx.measureText(key).width + 12)
    const pillW = tw + keyW + 22
    const pillH = 26
    ctx.globalAlpha = active ? 0.96 : 0.88
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.roundRect(x - pillW * 0.5, y - pillH * 0.5, pillW, pillH, 13)
    ctx.fill()
    ctx.strokeStyle = active ? '#fff8d4' : 'rgba(255,250,235,0.55)'
    ctx.lineWidth = active ? 1.7 : 1.1
    ctx.stroke()

    ctx.fillStyle = 'rgba(255,252,240,0.22)'
    ctx.beginPath()
    ctx.roundRect(x - pillW * 0.5 + 6, y - 9, keyW, 18, 5)
    ctx.fill()
    ctx.fillStyle = '#fff9e6'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 12px Georgia,"Microsoft YaHei",sans-serif'
    ctx.fillText(key, x - pillW * 0.5 + 6 + keyW * 0.5, y + 0.5)
    ctx.textAlign = 'left'
    ctx.font = '600 13px "Microsoft YaHei","PingFang SC",sans-serif'
    ctx.fillText(text, x - pillW * 0.5 + keyW + 12, y + 0.5)
    ctx.restore()
  }

  private drawBackground(sim: PrismCombatSim): void {
    const ctx = this.ctx
    const W = this.width
    const H = this.height
    const bw = max(W + 120, (H * 1672) / 941)
    const bh = (bw * 941) / 1672
    const left = -(bw - W) * (0.1 + 0.78 * (this.cam / max(1, PRISM_WORLD_END - W)))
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
    g.addColorStop(0.55, 'rgba(18, 48, 70, 0.12)')
    g.addColorStop(1, 'rgba(12, 36, 56, 0.28)')
    ctx.fillStyle = g
    ctx.fillRect(0, 320, W, H - 320)

    ctx.save()
    for (const [depth, top, alpha, velocity] of [
      [0.2, 420, 0.16, 11],
      [0.38, 615, 0.14, -14],
    ] as const) {
      const x0 = (((velocity * this.clock - this.cam * depth) % 1320) + 1320) % 1320
      ctx.globalAlpha = alpha
      for (let x = x0 - 2640; x < W; x += 1320) {
        ctx.drawImage(this.wash, x, top + this.lift * depth + 8 * sin(this.clock * 0.22 + depth * 10), 1590, 197)
      }
    }
    ctx.restore()

    if (sim.watchTime > 0) {
      ctx.save()
      ctx.fillStyle = `rgba(38, 96, 146, ${0.18 * clamp(sim.watchTime / 0.4, 0, 1)})`
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }

    this.drawAmbientParticles(false)
  }

  private drawAmbientParticles(nearLayer: boolean): void {
    const ctx = this.ctx
    const W = this.width
    const span = W + 220
    const depth = nearLayer ? 1.14 : 0.45
    const t = this.clock
    ctx.save()
    for (const s of SEASON_ORDER) {
      const amount = this.weights[s]
      if (amount < 0.01) continue
      const n = s === 'winter' ? 80 : s === 'spring' ? 68 : 50
      const start = nearLayer ? Math.ceil(n * 0.72) : 0
      const end = nearLayer ? n : Math.ceil(n * 0.72)
      for (let i = start; i < end; i++) {
        const f = this.flakes[i]!
        const a = f.phase + t * f.rate
        const r = f.r * (nearLayer ? 1.16 : 0.75)
        const dirY = s === 'summer' ? -f.dy * 0.4 : s === 'winter' ? f.dy + 20 : f.dy * 0.8
        const rawY = f.y * 1040 + t * dirY * (nearLayer ? 1.2 : 1)
        const y = ((rawY % 1040) + 1040) % 1040 - 70
        const driftX = s === 'spring' ? 34 : s === 'autumn' ? 26 : 12
        const x = (((f.x * span + t * driftX + sin(a) * 26 - this.cam * depth) % span) + span) % span - 108
        ctx.globalAlpha = amount * (0.52 + 0.3 * sin(a)) * (nearLayer ? 0.85 : 1)
        if (s === 'winter') {
          this.ellipse(x, y, r * 0.9, r * 0.9, '#ffffff')
        } else if (s === 'spring') {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(a)
          ctx.scale(r * 0.42, r * 0.34)
          this.shape('M0 -10 C6 -8 9 -1 5 6 C2 10 -2 10 -5 6 C-9 -1 -6 -8 0 -10 Z', i % 2 === 0 ? '#ffc7da' : '#ffe3ee')
          ctx.restore()
        } else if (s === 'summer') {
          this.sparkle(x, y, r * 2.0, i % 2 === 0 ? '#fff7bd' : '#c8f8ff')
        } else {
          this.ellipse(x, y, r * 0.85, r * 0.55, i % 3 === 0 ? '#efba48' : '#fff3cf')
        }
      }
    }
    ctx.restore()
  }

  private drawTailwind(sim: PrismCombatSim, tw: TailwindTunnel): void {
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
      ctx.strokeStyle = 'rgba(255, 245, 194, 0.68)'
      ctx.lineWidth = 2.4
      for (let k = 0; k < 6; k++) {
        const phase = (this.clock * 1.45 + k * 0.19) % 1
        const rx = tw.x + phase * tw.w
        const ry = tw.y + 28 + ((k * 41) % (tw.h - 52)) + sin(phase * PI * 3 + k) * 9
        ctx.globalAlpha = sin(phase * PI) * 0.85
        ctx.beginPath()
        ctx.moveTo(rx - 44, ry)
        ctx.quadraticCurveTo(rx, ry - 9, rx + 42, ry)
        ctx.stroke()
        this.drawLeafGlyph(rx + 28, ry - 4, 0.44, phase * TAU, '#ffca48')
      }
    } else {
      ctx.strokeStyle = 'rgba(255, 220, 138, 0.26)'
      ctx.lineWidth = 1.6
      ctx.setLineDash([12, 12])
      ctx.beginPath()
      ctx.roundRect(tw.x, tw.y, tw.w, tw.h, 22)
      ctx.stroke()
      ctx.setLineDash([])
      if (abs(sim.player.x - (tw.x + tw.w * 0.35)) < 460) {
        this.drawDiegeticBadge(tw.x + tw.w * 0.35, tw.y + 24, '3', '秋 · 顺风气流', 'rgba(138, 86, 22, 0.84)')
      }
    }
    ctx.restore()
  }

  private drawSlab(sim: PrismCombatSim, slab: CombatSlab): void {
    if (!this.visible(slab.x, slab.w)) return
    const ctx = this.ctx
    const solid = isCombatSlabSolid(slab, sim.season)

    if (slab.kind === 'water') {
      const h = 160
      ctx.save()
      if (solid) {
        const iceG = ctx.createLinearGradient(0, slab.y, 0, slab.y + h)
        iceG.addColorStop(0, '#e8f9ff')
        iceG.addColorStop(0.2, '#a6ddf5')
        iceG.addColorStop(0.55, '#68b2d9')
        iceG.addColorStop(1, 'rgba(42, 92, 134, 0.22)')
        ctx.fillStyle = iceG
        ctx.beginPath()
        ctx.roundRect(slab.x, slab.y, slab.w, h * 0.46, [6, 6, 18, 18])
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(slab.x + 2, slab.y - 1.5, slab.w - 4, 5)
        ctx.fillStyle = '#cdeeff'
        for (let ix = slab.x + 18; ix < slab.x + slab.w - 18; ix += 34) {
          const len = 16 + ((ix * 13) % 24)
          ctx.beginPath()
          ctx.moveTo(ix - 7, slab.y + h * 0.44)
          ctx.lineTo(ix + 7, slab.y + h * 0.44)
          ctx.lineTo(ix, slab.y + h * 0.44 + len)
          ctx.closePath()
          ctx.fill()
        }
        this.sparkle(slab.x + slab.w * 0.26, slab.y + 14, 5 + sin(this.clock * 3) * 1.4, '#ffffff')
        this.sparkle(slab.x + slab.w * 0.72, slab.y + 12, 4.5 + cos(this.clock * 2.7) * 1.2, '#e6faff')
      } else {
        const wg = ctx.createLinearGradient(0, slab.y + 8, 0, slab.y + h)
        wg.addColorStop(0, 'rgba(84, 206, 228, 0.74)')
        wg.addColorStop(0.45, 'rgba(34, 134, 174, 0.62)')
        wg.addColorStop(1, 'rgba(18, 72, 112, 0)')
        ctx.fillStyle = wg
        ctx.beginPath()
        ctx.moveTo(slab.x, slab.y + h)
        for (let x = slab.x; x <= slab.x + slab.w; x += 22) {
          ctx.lineTo(x, slab.y + 12 + sin(x * 0.035 + this.clock * 4.5) * 4.5)
        }
        ctx.lineTo(slab.x + slab.w, slab.y + h)
        ctx.closePath()
        ctx.fill()
        ctx.strokeStyle = 'rgba(235, 253, 255, 0.78)'
        ctx.lineWidth = 2.4
        ctx.beginPath()
        for (let x = slab.x + 6; x <= slab.x + slab.w - 6; x += 18) {
          const wy = slab.y + 12 + sin(x * 0.035 + this.clock * 4.5) * 4.5
          if (x === slab.x + 6) ctx.moveTo(x, wy)
          else ctx.lineTo(x, wy)
        }
        ctx.stroke()
        if (abs(sim.player.x - (slab.x + slab.w * 0.5)) < 490) {
          this.drawDiegeticBadge(slab.x + slab.w * 0.5, slab.y - 30, '4', '冬 · 冻溪滑跃', 'rgba(32, 74, 112, 0.90)')
        }
      }
      ctx.restore()
      return
    }

    if (slab.kind === 'lotus') {
      const y = slab.y + slab.sinkOffset
      ctx.save()
      if (solid) {
        const sinkFrac = slab.stateTimer / LOTUS_SINK_DURATION
        const wobble = sinkFrac > 0 ? sin(this.clock * 36) * 2.5 * sinkFrac : sin(this.clock * 2.4 + slab.id) * 1.5
        this.ellipse(slab.x + slab.w * 0.5, y + 10, slab.w * 0.56 + sinkFrac * 18, 10, 'rgba(225, 254, 255, 0.55)', 1.8)
        const lg = ctx.createLinearGradient(slab.x, y - 4, slab.x, y + 22)
        lg.addColorStop(0, '#6ed494')
        lg.addColorStop(0.55, '#3aa574')
        lg.addColorStop(1, '#1e6e54')
        ctx.fillStyle = lg
        ctx.beginPath()
        ctx.ellipse(slab.x + slab.w * 0.5, y + 7 + wobble, slab.w * 0.5, 13, 0, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = '#c9f8c8'
        ctx.lineWidth = 2.2
        ctx.stroke()
        ctx.fillStyle = '#ebffe4'
        ctx.fillRect(slab.x + 12, y + wobble - 1, slab.w - 24, 3)
        const fx = slab.x + slab.w * 0.82
        const fy = y - 5 + wobble
        this.ellipse(fx - 8, fy, 10, 6, '#ffb2cc')
        this.ellipse(fx + 8, fy, 10, 6, '#ffb2cc')
        this.ellipse(fx, fy - 5, 9, 8, '#ffe3ee')
        this.ellipse(fx, fy - 2, 4, 3.5, '#ffe788')
        if (sinkFrac > 0.05) {
          ctx.fillStyle = 'rgba(18, 52, 62, 0.65)'
          ctx.fillRect(slab.x + 28, y + 24, slab.w - 56, 5)
          ctx.fillStyle = sinkFrac > 0.65 ? '#ffae6e' : '#8ef7d6'
          ctx.fillRect(slab.x + 28, y + 24, (slab.w - 56) * (1 - sinkFrac), 5)
        }
      } else if (slab.brokenTimer > 0 && sim.season === 'summer') {
        this.ellipse(slab.x + slab.w * 0.5, slab.y + 18, slab.w * 0.34, 7, 'rgba(216,254,255,0.48)', 1.5)
      } else {
        ctx.strokeStyle = 'rgba(116, 224, 178, 0.54)'
        ctx.lineWidth = 2
        ctx.setLineDash([9, 7])
        ctx.beginPath()
        ctx.ellipse(slab.x + slab.w * 0.5, slab.y + 6, slab.w * 0.48, 11, 0, 0, TAU)
        ctx.stroke()
        ctx.setLineDash([])
        if (abs(sim.player.x - (slab.x + slab.w * 0.5)) < 460) {
          this.drawDiegeticBadge(slab.x + slab.w * 0.5, slab.y - 30, '2', '夏 · 荷叶浮台', 'rgba(26, 118, 106, 0.88)')
        }
      }
      ctx.restore()
      return
    }

    if (slab.kind === 'crumbling' || slab.kind === 'autumn-leaf') {
      ctx.save()
      if (solid) {
        const frac = slab.kind === 'crumbling' ? slab.stateTimer / CRUMBLE_DURATION : 0
        const jitterX = frac > 0 ? sin(this.clock * 65) * 3.5 * frac : 0
        const jitterY = frac > 0 ? cos(this.clock * 54) * 2.0 * frac : 0
        this.glow(slab.x + slab.w * 0.5, slab.y + 14, slab.w * 0.6, '#ffd66c', 0.24)
        const cg = ctx.createLinearGradient(slab.x, slab.y, slab.x, slab.y + 32)
        cg.addColorStop(0, frac > 0.55 ? '#ffbe66' : '#ffe394')
        cg.addColorStop(0.5, '#d98e3a')
        cg.addColorStop(1, '#7c4824')
        ctx.fillStyle = cg
        ctx.beginPath()
        ctx.roundRect(slab.x + jitterX, slab.y + jitterY, slab.w, 25, 10)
        ctx.fill()
        ctx.strokeStyle = '#fff5c8'
        ctx.lineWidth = 2
        ctx.stroke()
        for (let lx = slab.x + 24; lx < slab.x + slab.w - 18; lx += 38) {
          this.drawLeafGlyph(lx + jitterX, slab.y + 6 + jitterY, 0.46, -0.3 + sin(this.clock * 3 + lx) * 0.16, '#ffcb4f')
        }
        if (frac > 0.05) {
          ctx.fillStyle = 'rgba(54, 28, 12, 0.65)'
          ctx.fillRect(slab.x + 22, slab.y + 29, slab.w - 44, 5)
          ctx.fillStyle = frac > 0.6 ? '#ff7c52' : '#ffe17a'
          ctx.fillRect(slab.x + 22, slab.y + 29, (slab.w - 44) * (1 - frac), 5)
        }
      } else {
        ctx.strokeStyle = 'rgba(255, 214, 112, 0.54)'
        ctx.lineWidth = 2
        ctx.setLineDash([10, 8])
        ctx.beginPath()
        ctx.roundRect(slab.x + 2, slab.y, slab.w - 4, 24, 8)
        ctx.stroke()
        ctx.setLineDash([])
        if (abs(sim.player.x - (slab.x + slab.w * 0.5)) < 460) {
          this.drawDiegeticBadge(slab.x + slab.w * 0.5, slab.y - 30, '3', '秋 · 落叶脆板', 'rgba(138, 82, 22, 0.88)')
        }
      }
      ctx.restore()
      return
    }

    if (slab.kind === 'thorns') {
      this.stonework(1, slab.x - 4, slab.y + 6, slab.w + 8, clamp(slab.w * 0.34, 90, 145))
      ctx.save()
      if (sim.season === 'winter') {
        ctx.fillStyle = 'rgba(72, 64, 96, 0.32)'
        for (let tx = slab.x + 14; tx < slab.x + slab.w - 14; tx += 26) {
          ctx.beginPath()
          ctx.moveTo(tx - 8, slab.y + 12)
          ctx.lineTo(tx, slab.y - 4)
          ctx.lineTo(tx + 8, slab.y + 12)
          ctx.closePath()
          ctx.fill()
        }
        const sg = ctx.createLinearGradient(0, slab.y - 4, 0, slab.y + 22)
        sg.addColorStop(0, '#ffffff')
        sg.addColorStop(0.5, '#d6f2ff')
        sg.addColorStop(1, '#84c6eb')
        ctx.fillStyle = sg
        ctx.beginPath()
        ctx.roundRect(slab.x - 2, slab.y - 3, slab.w + 4, 22, [8, 8, 12, 12])
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(slab.x + 2, slab.y - 2, slab.w - 4, 4.5)
        this.sparkle(slab.x + slab.w * 0.3, slab.y + 6, 4.6, '#ffffff')
      } else {
        for (let tx = slab.x + 12; tx < slab.x + slab.w - 12; tx += 24) {
          const tipH = 18 + ((tx * 7) % 10)
          ctx.fillStyle = '#5c1f3c'
          ctx.beginPath()
          ctx.moveTo(tx - 11, slab.y + 10)
          ctx.lineTo(tx, slab.y - tipH)
          ctx.lineTo(tx + 11, slab.y + 10)
          ctx.closePath()
          ctx.fill()
          ctx.strokeStyle = '#ff98b4'
          ctx.lineWidth = 1.5
          ctx.stroke()
        }
        if (abs(sim.player.x - (slab.x + slab.w * 0.5)) < 480) {
          this.drawDiegeticBadge(slab.x + slab.w * 0.5, slab.y - 44, '4', '冬 · 雪盖荆棘通行', 'rgba(136, 36, 72, 0.90)')
        }
      }
      ctx.restore()
      return
    }

    // Permanent hand-painted stonework terrace or elevated one-way ledge
    if (!slab.oneWay) {
      const tileW = 620
      const tileH = 196
      ctx.save()
      ctx.beginPath()
      ctx.rect(slab.x - 10, slab.y - 8, slab.w + 20, tileH + 14)
      ctx.clip()
      for (let tx = slab.x - 16; tx < slab.x + slab.w + 20; tx += tileW - 44) {
        this.stonework(0, tx, slab.y - 4, tileW, tileH)
      }
      ctx.restore()
      ctx.fillStyle = 'rgba(255, 248, 224, 0.72)'
      ctx.fillRect(slab.x + 8, slab.y - 1, slab.w - 16, 2.5)
    } else {
      const h = clamp(slab.w * 0.28, 56, 86)
      this.stonework(1, slab.x - 8, slab.y - 5, slab.w + 16, h)
      ctx.fillStyle = 'rgba(255, 248, 224, 0.66)'
      ctx.fillRect(slab.x + 10, slab.y - 1, slab.w - 20, 2.2)
    }

    if (this.weights.winter > 0.06) {
      ctx.save()
      ctx.globalAlpha = this.weights.winter * 0.85
      this.ellipse(slab.x + slab.w * 0.5, slab.y + 1.5, slab.w * 0.48, 3, '#ffffff')
      ctx.restore()
    }
    if (this.weights.spring > 0.06) {
      ctx.save()
      ctx.globalAlpha = this.weights.spring * 0.78
      for (let px = slab.x + 26; px < slab.x + slab.w - 26; px += 64) {
        this.ellipse(px, slab.y + 1, 7, 2.5, '#ffb7cf')
      }
      ctx.restore()
    }
  }

  private drawBlossomBud(sim: PrismCombatSim, bud: BlossomBud): void {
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
      if (abs(sim.player.x - bud.x) < 280) {
        this.drawDiegeticBadge(0, -70, '↓+J', '春绽强弹', 'rgba(176, 56, 102, 0.92)', true)
      }
    } else {
      this.shape('M-16 0 Q-20 -26 0 -36 Q20 -26 16 0 Z', '#7d9b85', '#d9e8cf', 1.4)
      this.shape('M-6 -6 Q0 -26 6 -6', '', '#f7c5d5', 1.5)
      if (abs(sim.player.x - bud.x) < 420) {
        this.drawDiegeticBadge(0, -68, '1', '春 · 花苞强弹', 'rgba(168, 72, 108, 0.88)')
      }
    }
    ctx.restore()
  }

  private drawIceBarrier(sim: PrismCombatSim, bar: IceBarrier): void {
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
      if (abs(sim.player.x - bar.x) < 440) {
        this.drawDiegeticBadge(bar.x + bar.w * 0.5, bar.y - 26, '2', '夏 · 融冰通行', 'rgba(20, 110, 152, 0.90)')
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

  private drawHangingIcicle(sim: PrismCombatSim, ic: HangingIcicle): void {
    if (!this.visible(ic.x, ic.w + 60)) return
    const ctx = this.ctx
    const solidAmt = 1 - ic.meltVisual
    ctx.save()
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
      if (abs(sim.player.x - ic.x) < 460) {
        this.drawDiegeticBadge(ic.x + ic.w * 0.5, ic.y + ic.h + 22, '2', '夏 · 融化冬冰锥', 'rgba(26, 98, 146, 0.90)')
      }
    } else {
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

  private drawBell(sim: PrismCombatSim, b: CombatBell, idx: number): void {
    if (!this.visible(b.x, 140)) return
    const ctx = this.ctx
    const active = isCombatBellActive(b, sim.season)
    const r = b.ring
    const isThermal = b.kind === 'thermal'
    const isVine = b.kind === 'vine'
    const isWinter = b.kind === 'winter'

    if (isVine) {
      ctx.save()
      const topY = b.retractedY - 60
      if (!active) {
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
    this.shape('M-5 0L6 0L7 24L-5 23Z', ink, edge, 1.1)
    if (r > 0) {
      ctx.globalAlpha = 0.36 + 0.56 * r
      this.ellipse(0, -18, 26 + (1 - r) * 64, 26 + (1 - r) * 64, light, 2.3)
    }
    ctx.restore()

    if (!active && abs(sim.player.x - b.x) < 440) {
      const m = SEASON_META[b.season]
      const verb = isThermal ? '夏 · 热铃高跃' : isVine ? '春 · 藤铃垂落' : isWinter ? '冬 · 定住摇铃' : '秋 · 连环风铃'
      const bg = isThermal ? 'rgba(176, 86, 26, 0.86)' : isVine ? 'rgba(164, 62, 102, 0.88)' : isWinter ? 'rgba(42, 86, 134, 0.86)' : 'rgba(20, 102, 106, 0.86)'
      this.drawDiegeticBadge(b.x, (isVine ? b.baseY : b.y) - 52, m.key, verb, bg)
    }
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

  private drawCourtyardGates(sim: PrismCombatSim): void {
    if (!sim.courtyardLocked) return
    const ctx = this.ctx
    for (const gx of [3486, 4594] as const) {
      if (!this.visible(gx, 80)) continue
      ctx.save()
      const grad = ctx.createLinearGradient(gx - 24, 210, gx + 24, 595)
      grad.addColorStop(0, 'rgba(255, 198, 222, 0)')
      grad.addColorStop(0.5, 'rgba(182, 236, 248, 0.34)')
      grad.addColorStop(1, 'rgba(255, 224, 152, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(gx - 18, 210, 36, 385)
      ctx.strokeStyle = 'rgba(255, 245, 212, 0.78)'
      ctx.lineWidth = 2
      ctx.setLineDash([10, 8])
      ctx.lineDashOffset = -this.clock * 32
      ctx.beginPath()
      ctx.moveTo(gx, 220)
      ctx.lineTo(gx, 590)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }
  }

  private drawTerminal(sim: PrismCombatSim): void {
    const { x, y } = PRISM_TERMINAL
    if (!this.visible(x, 180)) return
    const ctx = this.ctx
    const active = sim.terminalUnlocked
    this.ellipse(x, y, 78, 8, '#11415944')
    this.glow(x, y - 92, 138, active ? '#ffeda1' : '#96c4d8', active ? (sim.nearTerminal ? 0.62 : 0.36) : 0.14)
    ctx.save()
    ctx.globalAlpha = active ? 1 : 0.56
    ctx.translate(x - 81, y - 211)
    ctx.scale(162 / 312, 214 / 414)
    ctx.clip(new Path2D('M0 34H120V0H196V34H312V414H0Z'))
    ctx.drawImage(this.stoneImg, 151, 592, 312, 414, 0, 0, 312, 414)
    ctx.restore()

    if (active) {
      const t = sin(this.clock * 3)
      this.glow(x, y - 71, 44, '#a4ffff', 0.68 + 0.16 * t)
      ctx.fillStyle = '#ffffffc4'
      ctx.fillRect(x - 34, y - 85 + t * 17, 68, 1.8)
      this.sparkle(x - 4, y - 212, 9 + 3 * t)
      if (sim.nearTerminal) {
        this.drawDiegeticBadge(x, y - 246, 'E', '完成关卡 · 打印战果结算', 'rgba(20, 74, 96, 0.94)', true)
      } else {
        this.drawDiegeticBadge(x, y - 242, 'E', '小型 3D 打印终端已通电', 'rgba(18, 56, 78, 0.88)', false)
      }
    } else {
      ctx.save()
      ctx.font = '600 14px "Microsoft YaHei",sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(232, 240, 248, 0.72)'
      ctx.fillText('清场后通电', x, y - 226)
      ctx.restore()
    }
  }

  private drawSpirit(sim: PrismCombatSim, s: PrismSpirit): void {
    if (!s.active || !this.visible(s.x, 220)) return
    if (s.state === 'defeated' && s.defeatTimer <= 0) return

    const ctx = this.ctx
    const bob = s.state === 'defeated' || sim.watchTime > 0 || s.frostFrozen ? 0 : sin(s.bobPhase) * 6
    const sx = s.x
    const sy = s.y + bob

    const floor = sim.slabs
      .filter((slab) => isCombatSlabSolid(slab, sim.season) && groundedAt(sx, slab) && slab.y >= sy - 10)
      .sort((a, b) => a.y - b.y)[0]
    if (floor && s.state !== 'defeated') {
      const dist = clamp(floor.y - sy, 40, 320)
      const k = 1 - (dist - 40) / 340
      ctx.save()
      ctx.globalAlpha = 0.34 * k
      this.ellipse(sx, floor.y + 3, 52 * s.scale * 2.6 * k, 8 * k, '#112438')
      ctx.restore()
    }

    if (s.state === 'dash_telegraph') {
      ctx.save()
      const pulse = 0.55 + 0.4 * sin(this.clock * 24)
      ctx.strokeStyle = `rgba(255, 224, 134, ${pulse})`
      ctx.lineWidth = 3.2
      ctx.setLineDash([12, 8])
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(s.dashTargetX, s.dashTargetY)
      ctx.stroke()
      ctx.setLineDash([])
      this.ellipse(s.dashTargetX, s.dashTargetY, 16, 16, '#ffe599', 2.2)
      ctx.restore()
    }

    if (s.state === 'charge' && !s.frostFrozen) {
      ctx.save()
      ctx.translate(sx, sy)
      const rayCols = ['#ff9fb9', '#ffcf86', '#9ae2cb', '#8dc9f2', '#c8b2f5']
      const nRays = 12
      const rot = this.clock * 0.9
      for (let i = 0; i < nRays; i++) {
        const ang = rot + (i * TAU) / nRays
        const innerR = s.radius * 0.85
        const outerR = s.radius * (1.75 + 0.45 * s.chargeProgress)
        ctx.strokeStyle = rayCols[i % rayCols.length]!
        ctx.globalAlpha = 0.32 + 0.48 * s.chargeProgress
        ctx.lineWidth = 5 + 3 * s.chargeProgress
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(cos(ang) * innerR, sin(ang) * innerR)
        ctx.lineTo(cos(ang) * outerR, sin(ang) * outerR)
        ctx.stroke()
      }
      const ringR = mix(s.radius * 2.4, s.radius * 1.05, s.chargeProgress)
      ctx.globalAlpha = 0.85
      ctx.strokeStyle = '#ffeb9e'
      ctx.lineWidth = 2.8
      ctx.setLineDash([10, 7])
      ctx.beginPath()
      ctx.arc(0, 0, ringR, 0, TAU)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }

    const frame = PRISM_ATLAS_FRAMES[s.pose]
    const drawScale = s.scale * (s.state === 'defeated' ? 1.0 + (1 - s.defeatTimer / 0.92) * 0.38 : 1.0)
    const alpha = s.state === 'defeated' ? clamp(s.defeatTimer / 0.92, 0, 1) : 1

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(sx, sy)
    if (s.state === 'stagger') {
      ctx.translate(sin(this.clock * 54) * 3.5, 0)
      ctx.rotate(sin(this.clock * 22) * 0.08)
    } else if (s.state === 'dash') {
      ctx.rotate(s.vx * 0.00025)
    }
    if (s.pose === 'profile' && s.face > 0) {
      ctx.scale(-1, 1)
    }
    if (s.flash > 0) {
      ctx.filter = 'brightness(1.75) saturate(1.15)'
    } else if (s.frostFrozen) {
      ctx.filter = 'hue-rotate(24deg) saturate(0.75) brightness(1.14)'
    } else if (sim.watchTime > 0 && s.state !== 'defeated') {
      ctx.filter = 'hue-rotate(16deg) saturate(0.86) brightness(1.06)'
    }

    const dw = frame.w * drawScale
    const dh = frame.h * drawScale
    ctx.drawImage(
      this.prismAtlas,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      -frame.ax * drawScale,
      -frame.ay * drawScale,
      dw,
      dh,
    )
    ctx.restore()

    // Level 1 Winter Frozen Crystal Shell on Frost-Frozen Shield Spirit!
    if (s.frostFrozen && s.state !== 'defeated') {
      ctx.save()
      ctx.translate(sx, sy)
      const r = s.radius * 1.62
      ctx.globalAlpha = 0.88
      ctx.fillStyle = 'rgba(184, 236, 255, 0.32)'
      ctx.strokeStyle = '#e8faff'
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r * 0.72, -r * 0.6)
      ctx.lineTo(r * 0.96, 0)
      ctx.lineTo(r * 0.72, r * 0.82)
      ctx.lineTo(0, r * 1.04)
      ctx.lineTo(-r * 0.72, r * 0.82)
      ctx.lineTo(-r * 0.96, 0)
      ctx.lineTo(-r * 0.72, -r * 0.6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      this.sparkle(-r * 0.58, -r * 0.55, 5.2, '#ffffff')
      this.sparkle(r * 0.6, r * 0.45, 4.8, '#ffffff')
      ctx.restore()
    } else if (s.shielded && s.state !== 'defeated' && sim.watchTime <= 0) {
      ctx.save()
      ctx.translate(sx, sy)
      const r = s.radius * 1.48
      ctx.globalAlpha = 0.72 + 0.16 * sin(this.clock * 5)
      ctx.fillStyle = 'rgba(182, 240, 255, 0.14)'
      ctx.strokeStyle = '#c8f5ff'
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r * 0.88, -r * 0.25)
      ctx.lineTo(r * 0.72, r * 0.78)
      ctx.lineTo(0, r * 1.05)
      ctx.lineTo(-r * 0.72, r * 0.78)
      ctx.lineTo(-r * 0.88, -r * 0.25)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }

    if (sim.watchTime > 0 && s.state !== 'defeated') {
      ctx.save()
      ctx.translate(sx, sy)
      ctx.rotate(this.clock * 0.6)
      ctx.strokeStyle = 'rgba(154, 232, 255, 0.78)'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 8])
      ctx.beginPath()
      ctx.arc(0, 0, s.radius * 1.52, 0, TAU)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }

    if (s.state !== 'defeated') {
      const pipSize = s.kind === 'apex' ? 10 : 8
      const gap = 6
      const totalW = s.maxHp * pipSize + (s.maxHp - 1) * gap
      const barY = sy - s.radius * 1.62 - 14
      ctx.save()
      for (let i = 0; i < s.maxHp; i++) {
        const px = sx - totalW * 0.5 + i * (pipSize + gap) + pipSize * 0.5
        ctx.save()
        ctx.translate(px, barY)
        ctx.rotate(PI * 0.25)
        ctx.fillStyle = i < s.hp ? (s.frostFrozen ? '#a8ecff' : s.kind === 'apex' ? '#ffd984' : '#f7a4be') : 'rgba(14, 31, 52, 0.62)'
        ctx.strokeStyle = i < s.hp ? '#fff7dc' : 'rgba(255, 248, 224, 0.35)'
        ctx.lineWidth = 1.2
        ctx.fillRect(-pipSize * 0.45, -pipSize * 0.45, pipSize * 0.9, pipSize * 0.9)
        ctx.strokeRect(-pipSize * 0.45, -pipSize * 0.45, pipSize * 0.9, pipSize * 0.9)
        ctx.restore()
      }
      ctx.restore()

      const dist = Math.hypot(sim.player.x - sx, sim.player.y - 46 - sy)
      if (dist < 420) {
        if (s.frostFrozen) {
          this.drawDiegeticBadge(sx, barY - 24, 'J', '斩碎冰盾超弹+刷新空冲', 'rgba(26, 108, 148, 0.92)', true)
        } else if (s.state === 'charge') {
          this.drawDiegeticBadge(sx, barY - 24, 'J', '打断蓄力 BREAK', 'rgba(148, 66, 98, 0.92)', true)
        } else if (s.shielded && sim.watchTime <= 0) {
          this.drawDiegeticBadge(sx, barY - 24, '4 / ↓+J', '冬霜冻盾 或 下劈破盾', 'rgba(42, 64, 108, 0.90)', false)
        } else if (s.state === 'stagger') {
          this.drawDiegeticBadge(sx, barY - 24, 'J', '失衡追击', 'rgba(136, 92, 24, 0.90)', true)
        }
      }
    }
  }

  private drawProjectile(proj: PetalProjectile): void {
    if (!this.visible(proj.x, 80)) return
    const ctx = this.ctx
    ctx.save()
    ctx.translate(proj.x, proj.y)
    this.glow(0, 0, proj.parried ? 44 : 30, proj.parried ? '#ffe694' : proj.color, proj.parried ? 0.65 : 0.42)
    ctx.rotate(proj.spin)
    ctx.fillStyle = proj.parried ? '#fff2b0' : proj.color
    ctx.strokeStyle = '#fff9e6'
    ctx.lineWidth = proj.parried ? 2.6 : 1.8
    const len = proj.parried ? 26 : 21
    const wid = proj.parried ? 13 : 11
    ctx.beginPath()
    ctx.moveTo(-len, 0)
    ctx.quadraticCurveTo(0, -wid, len, 0)
    ctx.quadraticCurveTo(0, wid, -len, 0)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  private playerFrameIndex(sim: PrismCombatSim, down: boolean): number {
    const p = sim.player
    if (p.dash > 0) return 9
    if (p.strike > 0.025) return 11
    if (!p.on) return p.vy < 45 ? 2 : 3
    if (abs(p.vx) > 26) return 4 + (Math.floor(p.run) % 4)
    if (p.land > 0.035 || down) return 8
    return this.clock % 3.75 > 3.625 ? 1 : 0
  }

  private drawActor(frame: number, x: number, y: number, dir: -1 | 1): void {
    const [sx, sy, sw, sh, anchor, h] = MINI_POSES[frame]!
    const k = h / sh
    this.ctx.save()
    this.ctx.translate(x, y + 1)
    this.ctx.scale(dir, 1)
    this.ctx.drawImage(this.miniSprite, sx, sy, sw, sh, (sx - anchor) * k, -sh * k, sw * k, sh * k)
    this.ctx.restore()
  }

  private drawSlash(sim: PrismCombatSim): void {
    const p = sim.player
    const t = 1 - p.strike / SWING_DURATION
    const tint = SEASON_META[sim.season].rippleColor
    this.ctx.save()
    this.ctx.translate(p.x, p.y - 44)
    this.ctx.scale(p.face, 1)
    if (p.slashDir === 'down') this.ctx.rotate(PI * 0.5)
    else if (p.slashDir === 'up') this.ctx.rotate(-PI * 0.5)
    this.ctx.rotate(-0.38 + t * 0.92)
    this.ctx.globalAlpha = clamp((1 - t) * 3.2, 0, 1)
    this.shape('M17 -89 Q206 -9 30 79 Q151 -4 17 -89Z', '#f4ffff')
    this.shape('M30 -88 Q209 -7 50 78 Q188 -5 30 -88Z', tint)
    this.shape('M8 -78 Q156 -25 62 44 Q160 -21 8 -78Z', '#fff7be')
    this.sparkle(106, 8, 13)
    this.ctx.restore()
  }

  private drawFlare(f: FlareFx): void {
    const t = f.t / f.duration
    const r = f.size * (0.28 + 0.72 * (1 - (1 - t) ** 3))
    const ctx = this.ctx
    ctx.save()
    ctx.globalAlpha = 1 - t
    ctx.translate(f.x, f.y)
    if (f.kind === 'season' || f.kind === 'watch') {
      this.ellipse(0, 0, r * 1.35, r * 1.0, f.color, 5 * (1 - t) + 1.5)
      this.ellipse(0, 0, r * 1.05, r * 0.78, '#ffffff', 2.2 * (1 - t))
    } else if (f.kind === 'parry' || f.kind === 'star') {
      this.sparkle(0, 0, r * 0.62, f.color)
      this.ellipse(0, 0, r, r, '#fff5c8', 2.6 * (1 - t) + 1)
    } else if (f.kind === 'frost' || f.kind === 'petal') {
      this.ellipse(0, 0, r, r * 0.78, f.color, 3 * (1 - t) + 1)
      this.ellipse(0, 0, r * 0.72, r * 0.55, '#fff8dd', 1.6)
    } else if (f.kind === 'land') {
      this.ellipse(0, 0, r, r * 0.14, f.color, 2)
    } else if (f.kind === 'dash') {
      this.ellipse(0, 0, r * 0.3, r, f.color, 2)
    } else {
      this.ellipse(0, 0, r, r * 0.8, f.color, 2.8 * (1 - t) + 1)
    }
    ctx.restore()
  }

  private drawForeground(): void {
    const ctx = this.ctx
    ctx.save()
    const d = this.cam * 1.14
    ctx.translate(-d, this.lift * 1.08)
    for (const [x, y, w, flip] of [
      [-260, 770, 820, 0],
      [1180, 820, 840, 1],
      [2720, 816, 880, 0],
      [4480, 804, 860, 1],
    ] as const) {
      if (x + w < d || x > d + this.width) continue
      ctx.save()
      ctx.translate(x + (flip ? w : 0), y + sin(this.clock * 0.65 + x) * 3)
      if (flip) ctx.scale(-1, 1)
      this.stonework(3, 0, 0, w, w * 0.1693)
      ctx.restore()
    }
    ctx.restore()
    this.drawAmbientParticles(true)
  }

  render(sim: PrismCombatSim, down = false): void {
    const ctx = this.ctx
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'medium'

    ctx.save()
    this.drawBackground(sim)
    ctx.translate(-this.cam, this.lift)
    if (this.shake > 0.05) {
      ctx.translate(this.shake * sin(this.clock * 255), this.shake * 0.8 * cos(this.clock * 234))
    }

    for (const tw of sim.tailwinds) this.drawTailwind(sim, tw)
    for (const slab of sim.slabs) this.drawSlab(sim, slab)
    for (const bud of sim.buds) this.drawBlossomBud(sim, bud)
    for (const bar of sim.barriers) this.drawIceBarrier(sim, bar)
    for (const ic of sim.icicles) this.drawHangingIcicle(sim, ic)
    this.drawCourtyardGates(sim)
    this.drawTerminal(sim)
    sim.leaves.forEach((l, i) => this.drawCollectibleLeaf(l, i))
    sim.bells.forEach((b, i) => this.drawBell(sim, b, i))
    for (const s of sim.spirits) this.drawSpirit(sim, s)
    for (const proj of sim.projectiles) this.drawProjectile(proj)

    const p = sim.player
    const floor = sim.slabs
      .filter((s) => isCombatSlabSolid(s, sim.season) && groundedAt(p.x, s) && s.y + s.sinkOffset >= p.y - 2)
      .sort((a, b) => a.y - b.y)[0]
    if (floor && floor.y + floor.sinkOffset - p.y < 240) {
      const fy = floor.y + floor.sinkOffset
      const k = 1 - (fy - p.y) / 240
      ctx.globalAlpha = k * 0.44
      this.ellipse(p.x, fy + 2, 28 * k, 4.2, '#22344d')
      ctx.globalAlpha = 1
    }

    for (const gh of this.ghosts) {
      ctx.globalAlpha = (1 - gh.t / 0.145) * 0.46
      this.drawActor(9, gh.x, gh.y, gh.face)
    }
    ctx.globalAlpha = 1

    if (p.dash > 0) {
      ctx.save()
      ctx.translate(p.x, p.y - 39)
      ctx.scale(p.face, 1)
      this.shape('M38 -5Q-22 -32 -174 -27L-57 -18L-221 -10L-74 -4L-144 10Q-27 9 38 -5', '#d4ffff66')
      this.shape('M-14 -10L-163 -15L-84 -12L-211 -1Z', '#fffde7')
      ctx.restore()
    }

    if (p.airDash > 0 && !p.on && p.dash === 0) {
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
      this.ellipse(p.x, p.y - 40, 26 + (1 - p.refresh / 0.42) * 30, 36 + (1 - p.refresh / 0.42) * 30, '#a8fff7', 2.4)
      ctx.restore()
    }

    ctx.save()
    if (p.invuln > 0 && Math.floor(this.clock * 22) % 2 === 0) {
      ctx.globalAlpha = 0.48
    }
    this.drawActor(this.playerFrameIndex(sim, down), p.x, p.y, p.face)
    ctx.restore()
    if (p.strike > 0) this.drawSlash(sim)

    for (const d of this.particles) {
      ctx.globalAlpha = clamp(1 - d.t / d.life, 0, 1)
      if (d.shape === 'petal') {
        ctx.save()
        ctx.translate(d.x, d.y)
        ctx.rotate(d.rot)
        this.ellipse(0, 0, d.r * 1.7, d.r * 0.95, d.color)
        ctx.restore()
      } else if (d.shape === 'shard') {
        ctx.save()
        ctx.translate(d.x, d.y)
        ctx.rotate(d.rot)
        ctx.fillStyle = d.color
        ctx.beginPath()
        ctx.moveTo(0, -d.r * 2.1)
        ctx.lineTo(d.r * 1.25, 0)
        ctx.lineTo(0, d.r * 2.1)
        ctx.lineTo(-d.r * 1.25, 0)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      } else {
        this.sparkle(d.x, d.y, d.r * 1.4, d.color)
      }
    }
    ctx.globalAlpha = 1
    for (const f of this.flares) this.drawFlare(f)

    for (const c of this.callouts) {
      const a = clamp(1 - (c.t / c.life) ** 2, 0, 1)
      ctx.save()
      ctx.globalAlpha = a
      ctx.font = '700 19px "Microsoft YaHei", ui-monospace, sans-serif'
      ctx.textAlign = 'center'
      ctx.shadowColor = '#081b2e'
      ctx.shadowBlur = 8
      ctx.fillStyle = c.color
      ctx.fillText(c.text, c.x, c.y)
      ctx.restore()
    }

    ctx.restore()
    this.drawForeground()

    if (this.flash > 0) {
      ctx.save()
      ctx.globalAlpha = clamp(this.flash * 4.2, 0, 0.34)
      ctx.fillStyle = this.flashColor
      ctx.fillRect(0, 0, this.width, this.height)
      ctx.restore()
    }
  }
}
