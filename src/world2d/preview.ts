import type { DimensionAdapter, Frame, Viewport } from '../bridge/runtime.ts'
import type { DimensionState, PlayerSnapshot } from '../shared/state/types.ts'

/** A self-contained, deterministic first 2D slice for the M1 integration. */
export const WORLD_WIDTH = 3_200
export const WORLD_HEIGHT = 900
const VIEW_WIDTH = 1_600
const VIEW_HEIGHT = 900

export interface Platform {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly oneWay?: boolean
}
export interface Blocker {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}
export interface Star {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly radius: number
}
export interface ForestLayout {
  readonly platforms: readonly Platform[]
  readonly blockers: readonly Blocker[]
  readonly stars: readonly Star[]
  readonly terminal: { readonly x: number; readonly y: number }
}
export interface ReadonlyPreviewState {
  readonly playerX?: number
  readonly playerY?: number
  readonly facing?: number
  readonly collectedStars?: readonly string[]
  readonly terminalActivated?: boolean
  readonly gateOpen?: boolean
}
interface Player {
  x: number
  y: number
  vx: number
  vy: number
  facing: number
  onGround: boolean
}
interface SceneState {
  playerX: number
  playerY: number
  facing: number
  collectedStars: Set<string>
  terminalActivated: boolean
  gateOpen: boolean
}

const START: Player = { x: 160, y: 600, vx: 0, vy: 0, facing: 1, onGround: false }
const DEFAULT_LAYOUT: ForestLayout = {
  platforms: [
    { x: 0, y: 760, width: 930, height: 140 },
    { x: 1_275, y: 760, width: 1_925, height: 140 },
    { x: 410, y: 615, width: 270, height: 24, oneWay: true },
    { x: 760, y: 535, width: 250, height: 24, oneWay: true },
    { x: 1_025, y: 640, width: 230, height: 24, oneWay: true },
    { x: 1_370, y: 585, width: 260, height: 24, oneWay: true },
    { x: 1_745, y: 500, width: 245, height: 24, oneWay: true },
    { x: 2_080, y: 625, width: 270, height: 24, oneWay: true },
    { x: 2_460, y: 545, width: 220, height: 24, oneWay: true },
  ],
  blockers: [
    { id: 'amber-root', x: 865, y: 694, width: 58, height: 66 },
    { id: 'paper-sentinel', x: 2_185, y: 686, width: 44, height: 74 },
  ],
  stars: [
    { id: 'star-01', x: 350, y: 680, radius: 14 },
    { id: 'star-02', x: 570, y: 555, radius: 14 },
    { id: 'star-03', x: 895, y: 462, radius: 14 },
    { id: 'star-04', x: 1_520, y: 510, radius: 14 },
    { id: 'star-05', x: 2_530, y: 474, radius: 14 },
  ],
  terminal: { x: 2_860, y: 685 },
}

export function createForestLayout(): ForestLayout {
  return {
    platforms: DEFAULT_LAYOUT.platforms.map((platform) => ({ ...platform })),
    blockers: DEFAULT_LAYOUT.blockers.map((blocker) => ({ ...blocker })),
    stars: DEFAULT_LAYOUT.stars.map((star) => ({ ...star })),
    terminal: { ...DEFAULT_LAYOUT.terminal },
  }
}

/** Returns the first platform crossed while falling, preserving one-way jumps. */
export function resolveVerticalLanding(
  x: number,
  width: number,
  previousBottom: number,
  nextBottom: number,
  velocityY: number,
  platforms: readonly Platform[],
): number | undefined {
  if (velocityY < 0) return undefined
  let landing: number | undefined
  for (const platform of platforms) {
    if (x + width <= platform.x || x >= platform.x + platform.width) continue
    if (previousBottom <= platform.y && nextBottom >= platform.y)
      landing = landing === undefined ? platform.y : Math.min(landing, platform.y)
  }
  return landing
}

function readNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}
function isTrue(value: unknown) {
  return value === true
}
function emit(canvas: HTMLCanvasElement, type: string, detail: unknown) {
  canvas.dispatchEvent(new CustomEvent(type, { detail }))
}
function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}
function polygon(ctx: CanvasRenderingContext2D, fill: string, points: readonly number[]) {
  ctx.beginPath()
  ctx.moveTo(points[0]!, points[1]!)
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}
function line(ctx: CanvasRenderingContext2D, stroke: string, width: number, points: readonly number[]) {
  ctx.beginPath()
  ctx.moveTo(points[0]!, points[1]!)
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
  ctx.strokeStyle = stroke
  ctx.lineWidth = width
  ctx.stroke()
}
function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.PI / 4)
  ctx.shadowColor = `rgba(255, 222, 138, ${0.8 * alpha})`
  ctx.shadowBlur = 20
  ctx.fillStyle = `rgba(255, 232, 164, ${alpha})`
  polygon(ctx, ctx.fillStyle, [0, -radius, radius * 0.36, -radius * 0.36, radius, 0, radius * 0.36, radius * 0.36, 0, radius, -radius * 0.36, radius * 0.36, -radius, 0, -radius * 0.36, -radius * 0.36])
  ctx.restore()
}
function drawPine(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.fillStyle = color
  ctx.fillRect(-4, -75, 8, 75)
  for (let i = 0; i < 5; i++) polygon(ctx, color, [0, -140 + i * 18, -34 + i * 4, -88 + i * 18, 34 - i * 4, -88 + i * 18])
  ctx.restore()
}
function drawBackground(ctx: CanvasRenderingContext2D, cameraX: number, time: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT)
  sky.addColorStop(0, '#171938')
  sky.addColorStop(0.38, '#4d3a68')
  sky.addColorStop(0.72, '#ba6c78')
  sky.addColorStop(1, '#f0ae7f')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT)
  const glow = ctx.createRadialGradient(1_040, 275, 40, 1_040, 275, 350)
  glow.addColorStop(0, '#ffeeb5aa')
  glow.addColorStop(0.45, '#ffcc9c46')
  glow.addColorStop(1, '#ffb78900')
  ctx.fillStyle = glow
  ctx.fillRect(500, 0, 1_100, 650)
  ctx.fillStyle = '#fff0ba'
  ctx.beginPath()
  ctx.arc(1_040, 275, 76, 0, Math.PI * 2)
  ctx.fill()
  let seed = 108
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  for (let i = 0; i < 130; i++) {
    const x = (random() * 2_700 - cameraX * 0.08) % VIEW_WIDTH
    const y = 70 + random() * 380
    ctx.fillStyle = `rgba(255, 242, 189, ${0.22 + random() * 0.55})`
    ctx.beginPath()
    ctx.arc(x < 0 ? x + VIEW_WIDTH : x, y, 1 + random() * 1.8, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const ridge of [
    { y: 520, amp: 104, color: '#3b3158', factor: 0.12 },
    { y: 588, amp: 90, color: '#382947', factor: 0.22 },
    { y: 650, amp: 72, color: '#30223c', factor: 0.36 },
  ]) {
    const points: number[] = [0, VIEW_HEIGHT]
    for (let x = -50; x <= VIEW_WIDTH + 50; x += 28) {
      const worldX = x + cameraX * ridge.factor
      points.push(x, ridge.y - ridge.amp * (0.45 + 0.55 * Math.sin(worldX * 0.004 + ridge.factor * 9)))
    }
    points.push(VIEW_WIDTH, VIEW_HEIGHT)
    polygon(ctx, ridge.color, points)
  }
  for (let i = -1; i < 10; i++) drawPine(ctx, i * 190 - ((cameraX * 0.26) % 190), 690, 0.8 + (i % 3) * 0.1, '#29233f')
  ctx.fillStyle = '#f5b67f22'
  ctx.fillRect(0, 535, VIEW_WIDTH, 120)
  ctx.globalAlpha = 0.16
  for (let i = 0; i < 5; i++) {
    const y = 575 + i * 28 + Math.sin(time * 0.15 + i) * 5
    line(ctx, '#ffd2a0', 2, [0, y, 400, y - 12, 820, y + 8, 1_600, y - 6])
  }
  ctx.globalAlpha = 1
}
function drawGround(ctx: CanvasRenderingContext2D, cameraX: number, layout: ForestLayout, time: number) {
  for (const platform of layout.platforms) {
    const x = platform.x - cameraX
    if (x > VIEW_WIDTH || x + platform.width < 0) continue
    if (platform.height > 40) {
      const gradient = ctx.createLinearGradient(0, platform.y, 0, VIEW_HEIGHT)
      gradient.addColorStop(0, '#211b32')
      gradient.addColorStop(1, '#100e22')
      ctx.fillStyle = gradient
      ctx.fillRect(x, platform.y, platform.width, platform.height)
      line(ctx, '#e37c69', 3, [x, platform.y, x + platform.width, platform.y])
      line(ctx, '#ffbd7c77', 1, [x, platform.y + 9, x + platform.width, platform.y + 9])
      for (let blade = x + 20; blade < x + platform.width; blade += 43) {
        const sway = Math.sin(blade * 0.08 + time) * 5
        line(ctx, '#563950', 2, [blade, platform.y + 5, blade - 4 + sway, platform.y - 15])
        line(ctx, '#75465a', 1, [blade + 4, platform.y + 4, blade + 8 + sway, platform.y - 8])
      }
    } else {
      ctx.fillStyle = platform.oneWay ? '#493452' : '#30233e'
      ctx.fillRect(x, platform.y, platform.width, platform.height)
      ctx.fillStyle = '#d68070'
      ctx.fillRect(x, platform.y, platform.width, 5)
      ctx.fillStyle = '#ffd091aa'
      ctx.fillRect(x + 12, platform.y + 4, platform.width - 24, 2)
      for (let knot = x + 23; knot < x + platform.width - 15; knot += 46) {
        ctx.fillStyle = '#7d4d61'
        ctx.fillRect(knot, platform.y + 10, 14, 5)
      }
    }
  }
  const gapX = 930 - cameraX
  if (gapX < VIEW_WIDTH && gapX + 345 > 0) {
    ctx.fillStyle = '#100d20'
    ctx.fillRect(gapX, 760, 345, 140)
    for (let i = 0; i < 10; i++) line(ctx, '#4f3154', 3, [gapX + 22 + i * 33, 780, gapX + 22 + i * 33 + Math.sin(i) * 9, 875])
  }
}
function drawGate(ctx: CanvasRenderingContext2D, cameraX: number, open: boolean, time: number) {
  const x = 3_000 - cameraX
  if (x < -180 || x > VIEW_WIDTH + 180) return
  ctx.save()
  ctx.translate(x, 760)
  ctx.fillStyle = '#151127'
  ctx.fillRect(-9, -205, 18, 205)
  ctx.fillRect(161, -205, 18, 205)
  ctx.fillStyle = '#502d4d'
  ctx.fillRect(-29, -220, 210, 20)
  ctx.strokeStyle = '#e08a6d'
  ctx.lineWidth = 4
  ctx.strokeRect(-29, -220, 210, 20)
  ctx.strokeStyle = open ? '#ffde9d' : '#723f60'
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.arc(80, -128, 81, Math.PI, 0)
  ctx.stroke()
  for (let i = 0; i < 7; i++) line(ctx, open ? '#f6c27c88' : '#482b50', 3, [-10, -190 + i * 24 + (open ? Math.sin(time * 1.4 + i) * 4 : 0), 170, -190 + i * 24 + (open ? Math.sin(time * 1.4 + i) * 4 : 0)])
  ctx.restore()
}
function drawBlocker(ctx: CanvasRenderingContext2D, cameraX: number, blocker: Blocker, time: number) {
  const x = blocker.x - cameraX
  if (x + blocker.width < 0 || x > VIEW_WIDTH) return
  ctx.save()
  ctx.translate(x + blocker.width / 2, blocker.y + blocker.height)
  if (blocker.id === 'amber-root') {
    ctx.fillStyle = '#3a2045'
    ctx.fillRect(-blocker.width / 2, -blocker.height, blocker.width, blocker.height)
    for (let i = 0; i < 5; i++) line(ctx, '#a95f68', 7, [0, 0, -31 + i * 15 + Math.sin(time * 0.4 + i) * 5, -48 - i * 7])
    drawStar(ctx, 0, -78, 9, 0.8)
  } else {
    ctx.fillStyle = '#241a36'
    ctx.beginPath()
    ctx.ellipse(0, -39, 27, 41, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#e19b7d'
    ctx.beginPath()
    ctx.arc(0, -85, 21, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3d2a54'
    ctx.fillRect(-31, -64, 62, 11)
    ctx.fillStyle = '#ffd28e'
    ctx.fillRect(-11, -87, 6, 4)
    ctx.fillRect(5, -87, 6, 4)
  }
  ctx.restore()
}
function drawTerminal(ctx: CanvasRenderingContext2D, cameraX: number, terminal: ForestLayout['terminal'], active: boolean, time: number) {
  const x = terminal.x - cameraX
  if (x < -150 || x > VIEW_WIDTH + 150) return
  ctx.save()
  ctx.translate(x, terminal.y + 75)
  ctx.fillStyle = '#17142d'
  ctx.fillRect(-57, -75, 114, 75)
  ctx.fillStyle = '#5a3b5a'
  ctx.fillRect(-48, -67, 96, 51)
  ctx.fillStyle = active ? '#ffdf98' : '#9a6780'
  ctx.fillRect(-31, -50, 62, 24)
  ctx.strokeStyle = '#f8bc86'
  ctx.lineWidth = 3
  ctx.strokeRect(-31, -50, 62, 24)
  ctx.fillStyle = '#291d3b'
  ctx.fillRect(-13, -81, 26, 10)
  ctx.fillStyle = active ? '#ffd99b' : '#d66e74'
  ctx.beginPath()
  ctx.arc(0, -86, 6 + Math.sin(time * 3) * 1.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f1af79'
  ctx.fillRect(-46, -10, 92, 8)
  ctx.restore()
}
function drawPlayer(ctx: CanvasRenderingContext2D, cameraX: number, player: Player, time: number) {
  const x = player.x - cameraX + 22
  const y = player.y + 74
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(player.facing, 1)
  ctx.translate(0, player.onGround ? Math.sin(time * 7) * 1.5 : 0)
  ctx.fillStyle = '#0b0a1c66'
  ctx.beginPath()
  ctx.ellipse(0, 4, 31, 8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f6c39a'
  ctx.beginPath()
  ctx.arc(0, -60, 17, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3c274f'
  ctx.beginPath()
  ctx.arc(-3, -65, 20, Math.PI, Math.PI * 1.86)
  ctx.lineTo(18, -40)
  ctx.lineTo(7, -48)
  ctx.lineTo(-16, -43)
  ctx.closePath()
  ctx.fill()
  polygon(ctx, '#6653a0', [-22, -42, 22, -42, 28, 1, 0, 13, -28, 1])
  polygon(ctx, '#efb07d', [-6, -37, 4, -37, 7, 6, -10, 6])
  line(ctx, '#ffdfa6', 4, [19, -31, 35, -12])
  line(ctx, '#e9a373', 3, [-18, 0, -25, 16])
  line(ctx, '#e9a373', 3, [13, 3, 19, 17])
  ctx.fillStyle = '#ffdf95'
  ctx.shadowColor = '#ffd790'
  ctx.shadowBlur = 14
  ctx.beginPath()
  ctx.arc(38, -15, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}
function drawScene(ctx: CanvasRenderingContext2D, cameraX: number, layout: ForestLayout, state: SceneState, time: number, pointer: Readonly<{ x: number; y: number }>, readonlyMode = false) {
  drawBackground(ctx, cameraX, time)
  for (const [x, y, size, color, factor] of [
    [100, 735, 1.1, '#1c1830', 0.58], [410, 730, 0.9, '#221b36', 0.6], [790, 744, 1.2, '#1e1830', 0.55],
    [1_280, 730, 1, '#201a34', 0.62], [1_520, 735, 0.9, '#1a172d', 0.57],
  ] as const) drawPine(ctx, x - cameraX * factor, y, size, color)
  drawGround(ctx, cameraX, layout, time)
  drawGate(ctx, cameraX, state.gateOpen, time)
  for (const blocker of layout.blockers) drawBlocker(ctx, cameraX, blocker, time)
  for (const star of layout.stars) if (!state.collectedStars.has(star.id)) drawStar(ctx, star.x - cameraX, star.y + Math.sin(time * 2.4 + star.x) * 5, star.radius, 0.82 + Math.sin(time * 2 + star.x) * 0.1)
  drawTerminal(ctx, cameraX, layout.terminal, state.terminalActivated, time)
  if (!readonlyMode) drawPlayer(ctx, cameraX, { x: state.playerX, y: state.playerY, vx: 0, vy: 0, facing: state.facing, onGround: true }, time)
  const vignette = ctx.createRadialGradient(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, 300, VIEW_WIDTH / 2, VIEW_HEIGHT / 2, 900)
  vignette.addColorStop(0, '#09091b00')
  vignette.addColorStop(1, '#09091b99')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT)
  ctx.fillStyle = '#171329b8'
  ctx.fillRect(42, 36, 310, 72)
  ctx.strokeStyle = '#f3b78366'
  ctx.lineWidth = 1
  ctx.strokeRect(42, 36, 310, 72)
  ctx.fillStyle = '#ffdda8'
  ctx.font = '600 19px Microsoft YaHei, sans-serif'
  ctx.fillText('琥珀林 · 星穹入口', 66, 66)
  ctx.fillStyle = '#e9a988'
  ctx.font = '14px Microsoft YaHei, sans-serif'
  ctx.fillText('FOREST OF AMBER  /  SLICE 01', 66, 91)
  ctx.fillStyle = '#171329b8'
  ctx.fillRect(VIEW_WIDTH - 250, 36, 208, 72)
  ctx.fillStyle = '#ffdda8'
  ctx.font = '600 17px Microsoft YaHei, sans-serif'
  ctx.fillText(`星光  ${state.collectedStars.size} / ${layout.stars.length}`, VIEW_WIDTH - 220, 67)
  ctx.fillStyle = state.terminalActivated ? '#ffdda8' : '#d59c8b'
  ctx.font = '14px Microsoft YaHei, sans-serif'
  ctx.fillText(state.terminalActivated ? '打印终端 · 已同步' : '打印终端 · 等待靠近', VIEW_WIDTH - 220, 92)
  if (!readonlyMode) {
    const nearTerminal = Math.abs(state.playerX - layout.terminal.x) < 135
    ctx.fillStyle = '#171329d9'
    ctx.fillRect(42, VIEW_HEIGHT - 91, 570, 49)
    ctx.fillStyle = '#f5d6a6'
    ctx.font = '14px Microsoft YaHei, sans-serif'
    ctx.fillText('A / D  移动      W / ↑ / Space  跳跃      E  互动', 65, VIEW_HEIGHT - 60)
    if (nearTerminal) {
      ctx.fillStyle = '#ffdf99'
      ctx.font = '600 15px Microsoft YaHei, sans-serif'
      ctx.fillText(state.terminalActivated ? '终端已记录本区域状态' : '按 E 激活小型 3D 打印终端 · 返回书桌', 65, VIEW_HEIGHT - 30)
    }
  }
  if (pointer.x || pointer.y) {
    ctx.globalAlpha = 0.08
    ctx.fillStyle = '#ffdfa5'
    ctx.beginPath()
    ctx.arc(VIEW_WIDTH / 2 + pointer.x * 90, VIEW_HEIGHT / 2 + pointer.y * 60, 160, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }
}
function makeState(input: ReadonlyPreviewState = {}): SceneState {
  return {
    playerX: readNumber(input.playerX, START.x),
    playerY: readNumber(input.playerY, START.y),
    facing: input.facing === -1 ? -1 : 1,
    collectedStars: new Set(input.collectedStars ?? []),
    terminalActivated: input.terminalActivated === true,
    gateOpen: input.gateOpen === true,
  }
}
function canvasTransform(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, view: Viewport) {
  const scale = Math.min(view.width / VIEW_WIDTH, view.height / VIEW_HEIGHT)
  const offsetX = (view.width - VIEW_WIDTH * scale) / 2
  const offsetY = (view.height - VIEW_HEIGHT * scale) / 2
  ctx.setTransform(scale * view.dpr, 0, 0, scale * view.dpr, offsetX * view.dpr, offsetY * view.dpr)
}

/** Draws a snapshot without binding input, physics, animation, or score state. */
export function renderReadonlyPreview(canvas: HTMLCanvasElement, state: ReadonlyPreviewState = {}, layout = DEFAULT_LAYOUT) {
  const width = canvas.clientWidth || 480
  const height = canvas.clientHeight || 270
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvasTransform(ctx, canvas, { width, height, dpr })
  const snapshot = makeState(state)
  drawScene(ctx, clamp(snapshot.playerX - 550, 0, WORLD_WIDTH - VIEW_WIDTH), layout, snapshot, 0, { x: 0, y: 0 }, true)
}

export function mount(canvas: HTMLCanvasElement): DimensionAdapter<DimensionState> & { renderReadonlyPreview: (target: HTMLCanvasElement) => void } {
  const ctx = canvas.getContext('2d')!
  const layout = createForestLayout()
  const player: Player = { ...START }
  const keys = new Set<string>()
  let jumpQueued = false
  let interactQueued = false
  let viewport: Viewport = { width: VIEW_WIDTH, height: VIEW_HEIGHT, dpr: 1 }
  let time = 0
  let cameraX = 0
  let pointer = { x: 0, y: 0 }
  let state = makeState()
  let disposed = false
  const syncSceneState = () => { state.playerX = player.x; state.playerY = player.y; state.facing = player.facing }
  function restore(snapshot: DimensionState) {
    const saved = snapshot.snapshots?.world_2d
    if (saved) {
      player.x = clamp(readNumber(saved.position[0], START.x), 0, WORLD_WIDTH - 44)
      player.y = clamp(readNumber(saved.position[1], START.y), 0, VIEW_HEIGHT - 74)
      player.facing = saved.facing < 0 ? -1 : 1
      player.vx = 0
      player.vy = 0
    }
    const flags = snapshot.worldFlags ?? {}
    state = makeState({
      playerX: player.x, playerY: player.y, facing: player.facing,
      collectedStars: layout.stars.filter((star) => isTrue(flags[`world2d:forest:${star.id}`])).map((star) => star.id),
      terminalActivated: isTrue(flags['world2d:forest:terminal']), gateOpen: isTrue(flags['world2d:forest:gate']),
    })
  }
  function interact() {
    if (Math.abs(player.x + 22 - layout.terminal.x) > 135) return
    state.terminalActivated = true
    state.gateOpen = true
    emit(canvas, 'isekai:2d-terminal', { zoneId: 'amber-forest-01', objectId: 'mini-printer-terminal', medium: 'mini-printer', player: { x: player.x, y: player.y, facing: player.facing } })
    emit(canvas, 'isekai:2d-flag-changed', { key: 'world2d:forest:terminal', value: true })
    emit(canvas, 'isekai:2d-flag-changed', { key: 'world2d:forest:gate', value: true })
  }
  function onKeyDown(event: KeyboardEvent) {
    const gameplayKey = ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyW', 'ArrowUp', 'Space', 'KeyE']
    if (!gameplayKey.includes(event.code)) return
    event.preventDefault()
    event.stopPropagation()
    keys.add(event.code)
    if (!event.repeat && ['KeyW', 'ArrowUp', 'Space'].includes(event.code)) jumpQueued = true
    if (!event.repeat && event.code === 'KeyE') interactQueued = true
  }
  function onKeyUp(event: KeyboardEvent) {
    keys.delete(event.code)
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyW', 'ArrowUp', 'Space', 'KeyE'].includes(event.code)) {
      event.preventDefault()
      event.stopPropagation()
    }
  }
  function onBlur() { keys.clear(); jumpQueued = false; interactQueued = false }
  canvas.addEventListener('keydown', onKeyDown)
  canvas.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  const adapter: DimensionAdapter<DimensionState> & { renderReadonlyPreview: (target: HTMLCanvasElement) => void } = {
    enter(snapshot) { restore(snapshot); canvas.focus({ preventScroll: true }) },
    exit() {
      syncSceneState()
      const snapshot: PlayerSnapshot = { position: [player.x, player.y], facing: player.facing, safeSpawnPoint: [160, 686] }
      emit(canvas, 'isekai:2d-snapshot', { world: 'world_2d', snapshot })
      onBlur()
    },
    resize(view) {
      viewport = view
      canvas.width = Math.round(view.width * view.dpr)
      canvas.height = Math.round(view.height * view.dpr)
      canvasTransform(ctx, canvas, viewport)
    },
    update(frame) {
      if (disposed) return
      time += frame.dt
      pointer = { x: frame.pointer.x, y: frame.pointer.y }
      const left = keys.has('KeyA') || keys.has('ArrowLeft')
      const right = keys.has('KeyD') || keys.has('ArrowRight')
      const direction = Number(right) - Number(left)
      player.vx += (direction * 580 - player.vx) * Math.min(1, frame.dt * 12)
      if (direction) player.facing = direction > 0 ? 1 : -1
      if (jumpQueued && player.onGround) { player.vy = -710; player.onGround = false }
      jumpQueued = false
      if (interactQueued) interact()
      interactQueued = false
      const oldX = player.x
      const oldBottom = player.y + 74
      player.x = clamp(player.x + player.vx * frame.dt, 0, WORLD_WIDTH - 44)
      for (const blocker of layout.blockers) {
        if (player.y + 68 <= blocker.y || player.y >= blocker.y + blocker.height) continue
        if (player.x + 44 > blocker.x && player.x < blocker.x + blocker.width) {
          player.x = player.vx > 0 ? blocker.x - 44 : blocker.x + blocker.width
          player.vx = 0
        }
      }
      player.vy += 1_850 * frame.dt
      const nextBottom = player.y + 74 + player.vy * frame.dt
      const landing = resolveVerticalLanding(player.x, 44, oldBottom, nextBottom, player.vy, layout.platforms)
      player.y += player.vy * frame.dt
      player.onGround = false
      if (landing !== undefined) { player.y = landing - 74; player.vy = 0; player.onGround = true }
      if (player.y > VIEW_HEIGHT + 80) {
        player.x = 160; player.y = 686; player.vx = 0; player.vy = 0
        emit(canvas, 'isekai:2d-respawned', { zoneId: 'amber-forest-01' })
      }
      for (const star of layout.stars) {
        if (state.collectedStars.has(star.id)) continue
        if (Math.hypot(player.x + 22 - star.x, player.y + 37 - (star.y + Math.sin(time * 2.4 + star.x) * 5)) < 55) {
          state.collectedStars.add(star.id)
          emit(canvas, 'isekai:2d-flag-changed', { key: `world2d:forest:${star.id}`, value: true })
          emit(canvas, 'isekai:2d-item-collected', { itemId: star.id, zoneId: 'amber-forest-01' })
        }
      }
      if (oldX !== player.x) emit(canvas, 'isekai:2d-player-moved', { x: player.x, y: player.y })
      syncSceneState()
      cameraX += (clamp(player.x - 510, 0, WORLD_WIDTH - VIEW_WIDTH) - cameraX) * Math.min(1, frame.dt * 6)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      canvasTransform(ctx, canvas, viewport)
      drawScene(ctx, cameraX, layout, state, time, pointer)
    },
    dispose() {
      if (disposed) return
      disposed = true
      canvas.removeEventListener('keydown', onKeyDown)
      canvas.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      onBlur()
      canvas.width = canvas.height = 0
    },
    renderReadonlyPreview(target) {
      syncSceneState()
      renderReadonlyPreview(target, {
        playerX: state.playerX,
        playerY: state.playerY,
        facing: state.facing,
        collectedStars: [...state.collectedStars],
        terminalActivated: state.terminalActivated,
        gateOpen: state.gateOpen,
      }, layout)
    },
  }
  return adapter
}
