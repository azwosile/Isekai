/**
 * Living 2D 《金叶回廊》 mini-printer courtyard scene (1280×720 logical 16:9).
 * Reuses the repository's real lineless gouache assets (sky, frost, ruins, stone, mini Q-Sylvia sprite).
 *
 * Features for the 2D -> 3D seamless blue cloud-map transition:
 * - Playable mini courtyard (A/D walk, Space jump, E at terminal)
 * - Smooth dissolution of the colored 2D Sylvia into a translucent pale-blue anchor silhouette
 *   (`anchorMix: 0..1`) that remains beside the terminal as the return-to-2D safe point
 * - Diegetic blue-cyan projection ring & ripple under 2D Sylvia's feet during transition start
 * - Exact `getHeroFootUV()` returning [0..1] normalized coordinates matching the 3D tabletop Polaroid
 */

export interface Assets2D {
  sky: string
  frost: string
  mini: string
  ruins: string
  stone: string
}

export type SkyMode = 'sunny' | 'frost'

// Sprite frames matching renderer2d.ts (`assets2d.json` -> `mini`)
const MINI_POSES: readonly (readonly [number, number, number, number, number, number])[] = [
  [129, 7, 152, 346, 216, 120],  // 0 idle
  [491, 7, 153, 346, 578, 120],  // 1 blink
  [788, 6, 224, 329, 917, 115],  // 2 jump up
  [1146, 9, 207, 343, 1275, 119], // 3 fall
  [64, 365, 282, 320, 220, 111],  // 4 run 0
  [432, 366, 221, 339, 563, 116], // 5 run 1
  [781, 365, 275, 326, 929, 113], // 6 run 2
  [1156, 365, 216, 348, 1275, 116], // 7 run 3
  [63, 792, 235, 281, 206, 92],   // 8 land
  [401, 782, 300, 256, 566, 84],  // 9 dash
  [774, 723, 259, 340, 919, 116], // 10 interact
  [1174, 726, 214, 350, 1270, 120], // 11 swing
]

interface LeafParticle {
  x: number
  y: number
  vx: number
  vy: number
  s: number
  rot: number
  vrot: number
  phase: number
  colorIdx: number
}

interface PrintMote {
  x: number
  y: number
  vy: number
  vx: number
  r: number
  life: number
  t: number
}

export const STAGE_W = 1280
export const STAGE_H = 720
export const GROUND_Y = 536
export const TERMINAL_X = 768
export const HERO_DEFAULT_X = 638
const WALK_MIN_X = 240
const WALK_MAX_X = 1040

const { sin, cos, abs, min, max } = Math
const clamp = (v: number, lo: number, hi: number) => max(lo, min(hi, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = (e) => reject(e)
    img.src = src
  })
}

/** Exact green-screen chroma key matching renderer2d.ts (removes #00ff00 backing with smooth spill suppression). */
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
    if (excess > 115) {
      a[i + 3] = 0
    } else if (excess > 10) {
      a[i + 1] = max(a[i]!, a[i + 2]!) + min(8, excess)
      a[i + 3] = 255 * clamp((115 - excess) / 86, 0, 1)
    }
  }
  g.putImageData(pixels, 0, 0)
  return c
}

export class Scene2DCourtyard {
  readonly canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private tintCanvas: HTMLCanvasElement
  private tintCtx: CanvasRenderingContext2D

  private skyImg!: HTMLImageElement
  private frostImg!: HTMLImageElement
  private miniImg!: HTMLCanvasElement
  private ruinsImg!: HTMLCanvasElement
  private stoneImg!: HTMLCanvasElement
  private loaded = false

  skyMode: SkyMode = 'sunny'
  private skyBlend = 0 // 0 = sunny, 1 = frost
  private clock = 0

  // Playable 2D Sylvia state
  heroX = HERO_DEFAULT_X
  heroY = GROUND_Y
  heroVx = 0
  heroVy = 0
  heroFace = 1
  heroOnGround = true
  private runCycle = 0
  private landTimer = 0
  private interactTimer = 0

  // Cached anchor when printed into 3D (so anchor stays right where she stood)
  anchorX = HERO_DEFAULT_X
  anchorY = GROUND_Y
  anchorFace = 1

  private leaves: LeafParticle[] = []
  private motes: PrintMote[] = []
  private chimes = [
    { x: 355, y: 245, len: 108, phase: 0.4 },
    { x: 495, y: 210, len: 132, phase: 1.7 },
    { x: 965, y: 230, len: 118, phase: 2.9 },
  ]

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.canvas.width = STAGE_W
    this.canvas.height = STAGE_H
    this.ctx = canvas.getContext('2d')!

    // Offscreen tint buffer for crisp translucent pale-blue anchor silhouette
    this.tintCanvas = document.createElement('canvas')
    this.tintCanvas.width = 260
    this.tintCanvas.height = 260
    this.tintCtx = this.tintCanvas.getContext('2d')!

    let seed = 4219
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 38; i++) {
      this.leaves.push({
        x: rnd() * STAGE_W,
        y: rnd() * STAGE_H,
        vx: 16 + rnd() * 28,
        vy: 14 + rnd() * 22,
        s: 0.45 + rnd() * 0.72,
        rot: rnd() * Math.PI * 2,
        vrot: (rnd() - 0.5) * 1.4,
        phase: rnd() * Math.PI * 2,
        colorIdx: i % 4,
      })
    }
  }

  async init(assets: Assets2D): Promise<void> {
    const [sky, frost, mini, ruins, stone] = await Promise.all([
      loadImg(assets.sky),
      loadImg(assets.frost),
      loadImg(assets.mini),
      loadImg(assets.ruins),
      loadImg(assets.stone),
    ])
    this.skyImg = sky
    this.frostImg = frost
    this.miniImg = chromaKeySprite(mini)
    this.ruinsImg = chromaKeySprite(ruins)
    this.stoneImg = chromaKeySprite(stone)
    this.loaded = true
  }

  get nearTerminal(): boolean {
    return abs(this.heroX - TERMINAL_X) <= 195 && abs(this.heroY - GROUND_Y) < 40
  }

  snapHeroToTerminal(): void {
    this.heroX = HERO_DEFAULT_X
    this.heroY = GROUND_Y
    this.heroVx = 0
    this.heroVy = 0
    this.heroFace = 1
    this.heroOnGround = true
    this.anchorX = HERO_DEFAULT_X
    this.anchorY = GROUND_Y
    this.anchorFace = 1
  }

  lockAnchor(): void {
    // Keep anchor gently within a flattering visible zone near center-right
    this.heroX = clamp(this.heroX, 340, 880)
    this.heroY = GROUND_Y
    this.heroVx = 0
    this.heroVy = 0
    this.heroOnGround = true
    this.heroFace = this.heroX <= TERMINAL_X ? 1 : -1
    this.anchorX = this.heroX
    this.anchorY = GROUND_Y
    this.anchorFace = this.heroFace
    this.interactTimer = 0.28
  }

  getHeroFootUV(): { u: number; v: number } {
    return {
      u: this.anchorX / STAGE_W,
      v: this.anchorY / STAGE_H,
    }
  }

  update(dt: number, input: { left: boolean; right: boolean; jump: boolean }, canMove: boolean, printProgress: number): void {
    const cdt = min(dt, 0.05)
    this.clock += cdt
    const targetSky = this.skyMode === 'frost' ? 1 : 0
    this.skyBlend = lerp(this.skyBlend, targetSky, 1 - Math.exp(-cdt * 6.5))

    if (this.landTimer > 0) this.landTimer = max(0, this.landTimer - cdt)
    if (this.interactTimer > 0) this.interactTimer = max(0, this.interactTimer - cdt)

    if (canMove) {
      const move = (input.right ? 1 : 0) - (input.left ? 1 : 0)
      const targetVx = move * 265
      this.heroVx = lerp(this.heroVx, targetVx, 1 - Math.exp(-cdt * (move ? 16 : 14)))
      if (move !== 0) this.heroFace = move
      if (input.jump && this.heroOnGround) {
        this.heroVy = -510
        this.heroOnGround = false
      }
      this.heroVy += 1320 * cdt
      this.heroX = clamp(this.heroX + this.heroVx * cdt, WALK_MIN_X, WALK_MAX_X)
      this.heroY += this.heroVy * cdt
      if (this.heroY >= GROUND_Y) {
        if (!this.heroOnGround) this.landTimer = 0.09
        this.heroY = GROUND_Y
        this.heroVy = 0
        this.heroOnGround = true
      }
      if (this.heroOnGround && abs(this.heroVx) > 20) {
        this.runCycle += (abs(this.heroVx) / 34) * cdt
      } else {
        this.runCycle = 0
      }
      this.anchorX = this.heroX
      this.anchorY = GROUND_Y
      this.anchorFace = this.heroFace
    }

    // Drift leaves / snowflakes
    for (const lf of this.leaves) {
      const wind = this.skyBlend > 0.5 ? 0.55 : 1.0
      lf.x += (lf.vx * wind + sin(this.clock * 1.3 + lf.phase) * 14) * cdt
      lf.y += lf.vy * cdt
      lf.rot += lf.vrot * cdt
      if (lf.x > STAGE_W + 30) lf.x = -30
      if (lf.y > STAGE_H + 30) {
        lf.y = -30
        lf.x = (lf.x + 210) % STAGE_W
      }
    }

    // Spawn rising cyan motes from anchor during active print transition
    const spawnRate = printProgress > 0.005 && printProgress < 0.92 ? 28 : 0
    if (spawnRate > 0 && Math.random() < spawnRate * cdt) {
      this.motes.push({
        x: this.anchorX + (Math.random() - 0.5) * 86,
        y: this.anchorY - Math.random() * 14,
        vx: (Math.random() - 0.5) * 18,
        vy: -(55 + Math.random() * 95),
        r: 1.8 + Math.random() * 3.0,
        life: 0.55 + Math.random() * 0.55,
        t: 0,
      })
    }
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i]!
      m.t += cdt
      m.x += m.vx * cdt
      m.y += m.vy * cdt
      if (m.t >= m.life) this.motes.splice(i, 1)
    }
  }

  /**
   * Renders the 2D courtyard.
   * @param printProgress 0 = pure 2D play; 0..1 = transitioning into 3D print; 1 = finished in 3D (anchor stays!)
   * @param showPrompt whether to draw the diegetic `[E]` badge over the terminal
   */
  render(printProgress: number, showPrompt: boolean): void {
    const ctx = this.ctx
    if (!this.loaded) {
      ctx.fillStyle = '#1b2b44'
      ctx.fillRect(0, 0, STAGE_W, STAGE_H)
      return
    }

    // 1. Sky backdrop (blend sunny golden ginkgo & moonlit frost)
    ctx.save()
    ctx.drawImage(this.skyImg, 0, 0, STAGE_W, STAGE_H)
    if (this.skyBlend > 0.01) {
      ctx.globalAlpha = this.skyBlend
      ctx.drawImage(this.frostImg, 0, 0, STAGE_W, STAGE_H)
    }
    ctx.restore()

    // Soft atmospheric golden / cyan wash
    const wash = ctx.createLinearGradient(0, 0, 0, STAGE_H)
    if (this.skyBlend < 0.5) {
      wash.addColorStop(0, 'rgba(255, 240, 200, 0.08)')
      wash.addColorStop(0.65, 'rgba(255, 224, 158, 0.06)')
      wash.addColorStop(1, 'rgba(34, 52, 74, 0.24)')
    } else {
      wash.addColorStop(0, 'rgba(130, 198, 242, 0.14)')
      wash.addColorStop(0.65, 'rgba(84, 146, 205, 0.10)')
      wash.addColorStop(1, 'rgba(16, 30, 56, 0.34)')
    }
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, STAGE_W, STAGE_H)

    // 2. Distant drifting clouds & painterly ruins silhouette
    this.drawRuins()

    // 3. Soft sunbeam / cyan print-beam wash behind courtyard
    const beamX = lerp(TERMINAL_X, this.anchorX, smooth(0.0, 0.22, printProgress))
    const beamAlpha = 0.09 + 0.18 * (smooth(0.0, 0.18, printProgress) * (1 - smooth(0.84, 1.0, printProgress)))
    const beamGrad = ctx.createLinearGradient(beamX, 0, beamX, GROUND_Y)
    beamGrad.addColorStop(0, `rgba(116, 224, 255, 0)`)
    beamGrad.addColorStop(0.5, `rgba(116, 224, 255, ${beamAlpha})`)
    beamGrad.addColorStop(1, `rgba(176, 246, 255, ${beamAlpha * 1.4})`)
    ctx.fillStyle = beamGrad
    ctx.fillRect(beamX - 110, 0, 220, GROUND_Y + 4)

    // 4. Hanging wind chimes (iconic 《金叶回廊》 motif)
    for (const ch of this.chimes) {
      this.drawWindChime(ch.x, ch.y, ch.len, ch.phase)
    }

    // 5. Floating courtyard stone terrace
    this.drawCourtyardPlatform()

    // 6. Mini 3D printer terminal (right of center)
    const activeGlow = clamp(
      (showPrompt && this.nearTerminal ? 0.55 : 0.22) +
        0.55 * smooth(0.0, 0.16, printProgress) * (1 - smooth(0.86, 1.0, printProgress)),
      0,
      1,
    )
    this.drawTerminal(activeGlow, showPrompt && this.nearTerminal && printProgress <= 0.002)

    // 7. Diegetic blue print projection circle & ripple beneath hero/anchor
    const pulse = 0.5 + 0.5 * sin(this.clock * 4.2)
    const ringPower = smooth(0.0, 0.09, printProgress)
    const anchorIdle = smooth(0.85, 1.0, printProgress)
    if (ringPower > 0.001) {
      this.drawAnchorPad(this.anchorX, this.anchorY, ringPower, anchorIdle, printProgress, pulse)
    }

    // 8. Soft tether arc from terminal to hero during print startup
    const tetherAlpha = smooth(0.0, 0.10, printProgress) * (1 - smooth(0.65, 0.92, printProgress))
    if (tetherAlpha > 0.01) {
      ctx.save()
      ctx.strokeStyle = `rgba(128, 232, 255, ${tetherAlpha * 0.72})`
      ctx.lineWidth = 3.2
      ctx.setLineDash([12, 8])
      ctx.lineDashOffset = -this.clock * 140
      ctx.beginPath()
      ctx.moveTo(TERMINAL_X, GROUND_Y - 72)
      ctx.quadraticCurveTo((TERMINAL_X + this.anchorX) * 0.5, GROUND_Y - 125, this.anchorX, this.anchorY - 18)
      ctx.stroke()
      ctx.restore()
    }

    // 9. Sylvia (solid colored -> dissolves into translucent pale-blue anchor silhouette!)
    const anchorMix = smooth(0.03, 0.26, printProgress)
    const drawX = printProgress > 0.001 ? this.anchorX : this.heroX
    const drawY = printProgress > 0.001 ? this.anchorY : this.heroY
    const drawFace = printProgress > 0.001 ? this.anchorFace : this.heroFace
    const frame = printProgress > 0.001 ? 0 : this.currentFrame()

    // Ground contact shadow
    ctx.save()
    ctx.fillStyle = `rgba(18, 42, 62, ${lerp(0.32, 0.14, anchorMix)})`
    ctx.beginPath()
    ctx.ellipse(drawX, GROUND_Y + 2, 28, 6.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    if (anchorMix < 0.999) {
      this.drawSolidSylvia(frame, drawX, drawY, drawFace, 1 - anchorMix, printProgress)
    }
    if (anchorMix > 0.001) {
      // Stays as a soft pale-blue translucent anchor silhouette even at printProgress = 1!
      const anchorOpacity = lerp(0.86, 0.54 + 0.09 * pulse, anchorIdle) * anchorMix
      this.drawAnchorSylvia(frame, drawX, drawY, drawFace, anchorOpacity)
    }

    // 10. Rising cyan motes around anchor
    for (const m of this.motes) {
      const a = sin((m.t / m.life) * Math.PI) * 0.85
      ctx.save()
      ctx.fillStyle = `rgba(188, 248, 255, ${a})`
      ctx.beginPath()
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // 11. Foreground drifting ginkgo leaves / snow
    this.drawLeaves()

    // 12. Subtle crisp 2D vignette
    const vig = ctx.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.5, STAGE_H * 0.34, STAGE_W * 0.5, STAGE_H * 0.5, STAGE_W * 0.64)
    vig.addColorStop(0, 'rgba(0,0,0,0)')
    vig.addColorStop(1, 'rgba(14, 24, 42, 0.22)')
    ctx.fillStyle = vig
    ctx.fillRect(0, 0, STAGE_W, STAGE_H)
  }

  private drawRuins(): void {
    const ctx = this.ctx
    ctx.save()
    ctx.globalAlpha = lerp(0.52, 0.42, this.skyBlend)
    ctx.drawImage(this.ruinsImg, 24, 22, 1490, 442, 95, 198, 1090, 324)
    ctx.globalAlpha = lerp(0.32, 0.26, this.skyBlend)
    ctx.drawImage(this.ruinsImg, 55, 545, 663, 201, -40, 345, 480, 148)
    ctx.drawImage(this.ruinsImg, 825, 545, 652, 201, 860, 348, 460, 142)
    ctx.restore()
  }

  private drawWindChime(x: number, y: number, len: number, phase: number): void {
    const ctx = this.ctx
    const sway = sin(this.clock * 1.9 + phase) * 0.085
    ctx.save()
    ctx.translate(x, y)
    ctx.strokeStyle = this.skyBlend > 0.5 ? 'rgba(218, 244, 255, 0.72)' : 'rgba(255, 243, 204, 0.78)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, -y)
    ctx.lineTo(0, 0)
    ctx.stroke()

    ctx.rotate(sway)
    // Soft bell halo
    const g = ctx.createRadialGradient(0, 22, 4, 0, 22, 34)
    g.addColorStop(0, this.skyBlend > 0.5 ? 'rgba(155, 232, 255, 0.45)' : 'rgba(255, 232, 152, 0.46)')
    g.addColorStop(1, 'rgba(255, 232, 152, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 22, 34, 0, Math.PI * 2)
    ctx.fill()

    // Glass dome bell
    ctx.fillStyle = this.skyBlend > 0.5 ? 'rgba(182, 236, 255, 0.85)' : 'rgba(255, 226, 142, 0.90)'
    ctx.beginPath()
    ctx.arc(0, 18, 15, Math.PI, 0)
    ctx.lineTo(18, 30)
    ctx.quadraticCurveTo(0, 35, -18, 30)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#fffdf2'
    ctx.lineWidth = 1.6
    ctx.stroke()

    // Tanzaku strip
    ctx.fillStyle = this.skyBlend > 0.5 ? '#c8f0ff' : '#fff2cf'
    ctx.fillRect(-5, 35, 10, len * 0.45)
    ctx.restore()
  }

  private drawCourtyardPlatform(): void {
    const ctx = this.ctx
    const px = 155
    const pw = 970
    const py = GROUND_Y - 12
    const ph = 186

    // Main floating stone slab using real `stone` asset
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(px, py, pw, ph, [16, 16, 26, 26])
    ctx.clip()
    const grad = ctx.createLinearGradient(0, py, 0, py + ph)
    if (this.skyBlend < 0.5) {
      grad.addColorStop(0, '#f3e5c7')
      grad.addColorStop(0.14, '#d9c09c')
      grad.addColorStop(0.45, '#7c6f78')
      grad.addColorStop(1, '#3f455c')
    } else {
      grad.addColorStop(0, '#e2f4ff')
      grad.addColorStop(0.14, '#9ec4de')
      grad.addColorStop(0.45, '#536c8c')
      grad.addColorStop(1, '#263956')
    }
    ctx.fillStyle = grad
    ctx.fillRect(px, py, pw, ph)

    ctx.globalAlpha = 0.28
    ctx.drawImage(this.stoneImg, 0, 0, this.stoneImg.width, 280, px, py + 12, pw, ph - 12)
    ctx.restore()

    // Crisp sunlit top lip
    ctx.save()
    ctx.fillStyle = this.skyBlend < 0.5 ? 'rgba(255, 248, 224, 0.88)' : 'rgba(232, 249, 255, 0.90)'
    ctx.beginPath()
    ctx.roundRect(px + 6, py + 1, pw - 12, 8, 4)
    ctx.fill()

    // Subtle stone flagstones along deck
    ctx.strokeStyle = 'rgba(42, 56, 78, 0.22)'
    ctx.lineWidth = 2
    for (let sx = px + 90; sx < px + pw - 60; sx += 112) {
      ctx.beginPath()
      ctx.moveTo(sx, py + 10)
      ctx.lineTo(sx - 10, py + 32)
      ctx.stroke()
    }
    ctx.restore()

    // Decorative left & right golden ginkgo / frost accents on terrace
    const accentColor = this.skyBlend < 0.5 ? '#f5c04f' : '#b7e6ff'
    for (const [lx, ly, ls] of [
      [250, GROUND_Y - 18, 1.3],
      [285, GROUND_Y - 30, 0.95],
      [990, GROUND_Y - 24, 1.2],
      [1028, GROUND_Y - 15, 0.9],
    ] as const) {
      this.drawGinkgoLeaf(lx, ly, ls, -0.3 + sin(this.clock * 1.4 + lx) * 0.08, accentColor)
    }
  }

  private drawTerminal(glowPower: number, showBadge: boolean): void {
    const ctx = this.ctx
    const x = TERMINAL_X
    const y = GROUND_Y

    ctx.save()
    ctx.fillStyle = 'rgba(14, 48, 70, 0.28)'
    ctx.beginPath()
    ctx.ellipse(x, y + 1, 72, 9, 0, 0, Math.PI * 2)
    ctx.fill()

    const halo = ctx.createRadialGradient(x, y - 92, 12, x, y - 92, 148)
    halo.addColorStop(0, `rgba(118, 232, 255, ${glowPower * 0.68})`)
    halo.addColorStop(1, 'rgba(118, 232, 255, 0)')
    ctx.fillStyle = halo
    ctx.beginPath()
    ctx.arc(x, y - 92, 148, 0, Math.PI * 2)
    ctx.fill()

    // Stone mini-printer gate arch (exact crop from renderer2d.ts)
    ctx.save()
    ctx.translate(x - 74, y - 194)
    ctx.scale(148 / 312, 196 / 414)
    ctx.clip(new Path2D('M0 34H120V0H196V34H312V414H0Z'))
    ctx.drawImage(this.stoneImg, 151, 592, 312, 414, 0, 0, 312, 414)
    ctx.restore()

    // Glowing inner blue-cyan print core & horizontal scanner line
    const t = sin(this.clock * 3.2)
    const core = ctx.createRadialGradient(x, y - 66, 4, x, y - 66, 46)
    core.addColorStop(0, `rgba(210, 252, 255, ${0.72 + 0.18 * t})`)
    core.addColorStop(0.6, `rgba(66, 204, 255, ${0.42 + 0.14 * t})`)
    core.addColorStop(1, 'rgba(66, 204, 255, 0)')
    ctx.fillStyle = core
    ctx.beginPath()
    ctx.arc(x, y - 66, 46, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = 'rgba(240, 254, 255, 0.92)'
    ctx.fillRect(x - 31, y - 78 + t * 18, 62, 2)

    // Subtle terminal label
    ctx.font = '600 17px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = 'rgba(245, 252, 255, 0.92)'
    ctx.shadowColor = 'rgba(10, 42, 68, 0.78)'
    ctx.shadowBlur = 8
    ctx.fillText('小型 3D 打印终端', x, y - 210)
    ctx.shadowBlur = 0

    // Single clean prompt pill is rendered in HTML HUD above the dock; keep 2D terminal label uncluttered
    void showBadge
    ctx.restore()
  }

  private drawAnchorPad(
    x: number,
    y: number,
    power: number,
    anchorIdle: number,
    printProgress: number,
    pulse: number,
  ): void {
    const ctx = this.ctx
    const active = 1 - anchorIdle * 0.55
    ctx.save()

    // Soft cyan pool
    const r = lerp(24, 78, smooth(0.0, 0.14, printProgress))
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r * 1.45)
    grad.addColorStop(0, `rgba(182, 248, 255, ${0.72 * power * active})`)
    grad.addColorStop(0.5, `rgba(64, 198, 255, ${0.34 * power * active})`)
    grad.addColorStop(1, 'rgba(64, 198, 255, 0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.ellipse(x, y, r * 1.45, r * 0.42, 0, 0, Math.PI * 2)
    ctx.fill()

    // Concentric projection ellipse
    ctx.strokeStyle = `rgba(176, 246, 255, ${(0.88 - 0.18 * pulse) * power * active})`
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * 0.27, 0, 0, Math.PI * 2)
    ctx.stroke()

    ctx.strokeStyle = `rgba(98, 218, 255, ${0.58 * power * active})`
    ctx.lineWidth = 1.6
    ctx.setLineDash([8, 6])
    ctx.lineDashOffset = this.clock * 45
    ctx.beginPath()
    ctx.ellipse(x, y, r * 0.72, r * 0.19, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])

    // Expanding activation ripple in [0..0.32]
    if (printProgress < 0.35) {
      const rp = printProgress / 0.35
      ctx.strokeStyle = `rgba(216, 252, 255, ${(1 - rp) * 0.85})`
      ctx.lineWidth = 3 * (1 - rp) + 0.8
      ctx.beginPath()
      ctx.ellipse(x, y, 28 + rp * 150, 8 + rp * 42, 0, 0, Math.PI * 2)
      ctx.stroke()
    }

    // Tiny pulsing diamond anchor marker when resting in 3D
    if (anchorIdle > 0.1) {
      const a = anchorIdle * (0.65 + 0.25 * pulse)
      ctx.fillStyle = `rgba(208, 250, 255, ${a})`
      ctx.beginPath()
      ctx.moveTo(x, y - 6)
      ctx.lineTo(x + 7, y)
      ctx.lineTo(x, y + 6)
      ctx.lineTo(x - 7, y)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }

  private currentFrame(): number {
    if (!this.heroOnGround) return this.heroVy < 40 ? 2 : 3
    if (abs(this.heroVx) > 22) return 4 + (Math.floor(this.runCycle) % 4)
    if (this.landTimer > 0.02) return 8
    return this.clock % 3.6 > 3.47 ? 1 : 0
  }

  private drawSolidSylvia(frame: number, x: number, y: number, dir: number, alpha: number, printProgress: number): void {
    const [sx, sy, sw, sh, anchor, h] = MINI_POSES[frame]!
    const scale = (h * 1.16) / sh // slightly crisper for courtyard framing
    const ctx = this.ctx
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(x, y + 2)
    ctx.scale(dir, 1)
    ctx.drawImage(this.miniImg, sx, sy, sw, sh, (sx - anchor) * scale, -sh * scale, sw * scale, sh * scale)

    // Brief rising cyan scan tint across 2D sprite right as she enters print
    if (printProgress > 0.005 && printProgress < 0.28) {
      const scanFrac = clamp(printProgress / 0.25, 0, 1)
      const syLine = -sh * scale * scanFrac
      ctx.fillStyle = 'rgba(182, 248, 255, 0.92)'
      ctx.fillRect((sx - anchor) * scale - 10, syLine - 2, sw * scale + 20, 4)
    }
    ctx.restore()
  }

  private drawAnchorSylvia(frame: number, x: number, y: number, dir: number, alpha: number): void {
    const [sx, sy, sw, sh, anchor, h] = MINI_POSES[frame]!
    const scale = (h * 1.16) / sh
    const tw = this.tintCanvas.width
    const th = this.tintCanvas.height
    const tctx = this.tintCtx
    tctx.clearRect(0, 0, tw, th)
    tctx.save()
    tctx.translate(tw * 0.5, th - 12)
    tctx.scale(dir, 1)
    tctx.drawImage(this.miniImg, sx, sy, sw, sh, (sx - anchor) * scale, -sh * scale, sw * scale, sh * scale)
    tctx.globalCompositeOperation = 'source-in'
    const grad = tctx.createLinearGradient(0, -sh * scale, 0, 0)
    grad.addColorStop(0, '#c8f4ff')
    grad.addColorStop(0.55, '#6cd2ff')
    grad.addColorStop(1, '#36a8f5')
    tctx.fillStyle = grad
    tctx.fillRect(-tw * 0.5, -th, tw, th)

    // Delicate horizontal hologram scanlines across the 2D anchor afterimage
    tctx.globalCompositeOperation = 'destination-out'
    tctx.fillStyle = 'rgba(0,0,0,0.34)'
    const off = (this.clock * 28) % 6
    for (let ly = -th; ly < 20; ly += 6) {
      tctx.fillRect(-tw * 0.5, ly + off, tw, 2)
    }
    tctx.restore()

    const ctx = this.ctx
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.shadowColor = 'rgba(92, 218, 255, 0.85)'
    ctx.shadowBlur = 16
    ctx.drawImage(this.tintCanvas, x - tw * 0.5, y - th + 14)
    ctx.restore()
  }

  private drawGinkgoLeaf(x: number, y: number, s: number, rot: number, color: string): void {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.scale(s, s)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, 10)
    ctx.quadraticCurveTo(-12, 2, -13, -7)
    ctx.quadraticCurveTo(-6, -13, 0, -5)
    ctx.quadraticCurveTo(6, -13, 13, -7)
    ctx.quadraticCurveTo(12, 2, 0, 10)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  private drawLeaves(): void {
    const ctx = this.ctx
    const warm = ['#ffd466', '#f7b23b', '#ffe89e', '#e9962a']
    const cool = ['#eaf8ff', '#bfe8ff', '#ffffff', '#9ad7ff']
    for (const lf of this.leaves) {
      if (this.skyBlend < 0.5) {
        ctx.save()
        ctx.globalAlpha = 0.78
        this.drawGinkgoLeaf(lf.x, lf.y, lf.s, lf.rot, warm[lf.colorIdx]!)
        ctx.restore()
      } else {
        ctx.save()
        ctx.globalAlpha = 0.82
        ctx.fillStyle = cool[lf.colorIdx]!
        ctx.beginPath()
        ctx.arc(lf.x, lf.y, 2.2 + lf.s * 2.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }
  }
}
