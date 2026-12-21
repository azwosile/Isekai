import type { DimensionAdapter, Frame, Viewport } from '../bridge/runtime.ts'
import type { DimensionState, PlayerSnapshot } from '../shared/state/types.ts'
import {
  readIntegrationSnapshot,
  recordAcSnapped,
  syncCourseProgress,
  type MainStore,
  type MainWorld,
} from '../bridge/integration.ts'
import type { SoundKit } from '../shared/audio/sound-kit.ts'
import {
  COURSE_STEP,
  COURSE_TERMINAL,
  MOVEMENT_PROFILES,
  SEASON_META,
  SECTION_HINTS,
  SECTION_TITLES,
  countCollectedLeaves,
  createSeasonSimulation,
  enterRoom,
  respawnAtCheckpoint,
  roomIndexForSection,
  stepSeasonSimulation,
  switchSeason,
  unlockAC,
  type SeasonId,
  type SeasonInput,
} from './season-course.ts'
import { SeasonRenderer2D, type Assets2D } from '../../experiments/season-ac-demo/renderer2d.ts'

export interface SeasonPrompt {
  readonly key: string
  readonly text: string
}

export interface SeasonRuntimeInfo {
  readonly assetsLoaded: boolean
  readonly acUnlocked: boolean
  readonly season: SeasonId
  readonly section: number
  readonly sectionTitle: string
  readonly sectionHint: string
  readonly leaves: number
  readonly nearTerminal: boolean
  readonly styleName: '疾行' | '精控'
  readonly aerialCombo: number
  readonly bestAerialCombo: number
  readonly player: {
    readonly x: number
    readonly y: number
    readonly vx: number
    readonly vy: number
    readonly onGround: boolean
    readonly airDash: number
  }
}

export interface SeasonStageAdapter extends DimensionAdapter<DimensionState<MainWorld>> {
  readonly ready: Promise<void>
  readonly canvas: HTMLCanvasElement
  readonly getRuntimeInfo: () => SeasonRuntimeInfo
  readonly setSeason: (season: SeasonId) => boolean
  readonly cycleSeason: () => boolean
  readonly toggleFeel: () => void
  readonly retryCheckpoint: () => void
  readonly quickUnlockSeasons: () => void
  readonly teleportToTerminal: () => void
  readonly syncFromStore: (state: DimensionState<MainWorld>) => void
  readonly renderLivePhoto: (dt: number, showAnchor?: boolean) => boolean
  readonly resetLocal: () => void
}

export interface SeasonStageOptions {
  readonly store: MainStore
  readonly sfx: SoundKit
  readonly onRequestReturn3D: (snapshot: PlayerSnapshot) => void
  readonly onPromptChange: (prompt: SeasonPrompt | null) => void
  readonly onHudTick?: (info: SeasonRuntimeInfo) => void
}

const WATCH_CODES = new Set([
  'KeyA',
  'KeyD',
  'KeyW',
  'KeyS',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'KeyX',
  'KeyJ',
  'KeyR',
  'KeyK',
  'KeyE',
  'KeyB',
  'Tab',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
])

export function createSeasonStageController(
  canvas: HTMLCanvasElement,
  options: SeasonStageOptions,
): SeasonStageAdapter {
  const { store, sfx, onRequestReturn3D, onPromptChange, onHudTick } = options
  const sim = createSeasonSimulation({ style: 0, acUnlocked: false, initialSeason: 'autumn' })
  const renderer = new SeasonRenderer2D(canvas)

  let assetsLoaded = false
  let disposed = false
  let isActive = false
  let accumulator = 0
  let lastPromptShown = false

  const keys = new Set<string>()
  let pendingJump = false
  let pendingDash = false
  let pendingAttack = false
  let pendingSeason: SeasonId | null = null
  let pendingCycle = false

  const ac = new AbortController()
  const { signal } = ac

  const baseUrl = import.meta.env.BASE_URL ?? './'
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const assetsUrl = `${normalizedBase}assets/world2d/assets2d.json`

  const ready = fetch(assetsUrl)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Failed to fetch 2D assets (${res.status}): ${assetsUrl}`)
      return (await res.json()) as Assets2D
    })
    .then(async (assets) => {
      if (disposed) return
      await renderer.init(assets)
      if (disposed) return
      assetsLoaded = true
      // Keep the hidden 3D tabletop live-photo thumbnail compact (512x288, dpr=1 -> 0.59 MB RGBA).
      renderer.resize(512, 288, 1)
      renderer.snapCamera(sim)
      renderer.snapSeason(sim.season)
      renderer.render(sim, false)
    })

  function computeLeafMask(): number {
    let mask = 0
    for (const leaf of sim.leaves) {
      if (leaf.taken) mask |= 1 << leaf.id
    }
    return mask
  }

  function currentSnapshot(): PlayerSnapshot {
    return {
      position: [sim.player.x, sim.player.y],
      facing: sim.player.face,
      safeSpawnPoint: [sim.checkpoint.x, sim.checkpoint.ground.y],
    }
  }

  function pushProgressToStore(): void {
    syncCourseProgress(store, {
      season: sim.season,
      section: sim.section,
      leaves: countCollectedLeaves(sim),
      leafMask: computeLeafMask(),
      terminalReached: sim.nearTerminal || readIntegrationSnapshot(store.read.getState()).terminalReached,
    })
  }

  function getRuntimeInfo(): SeasonRuntimeInfo {
    const secIdx = Math.min(sim.section, 6)
    const room = sim.rooms[sim.roomIndex]
    return {
      assetsLoaded,
      acUnlocked: sim.acUnlocked,
      season: sim.season,
      section: sim.section,
      sectionTitle: room ? `${room.id} · ${room.title}` : (SECTION_TITLES[secIdx] ?? SECTION_TITLES[0]!),
      sectionHint: sim.nearTerminal
        ? (SECTION_HINTS[6] ?? SECTION_HINTS[0]!)
        : (room?.hint ?? SECTION_HINTS[Math.min(sim.section, 5)] ?? SECTION_HINTS[0]!),
      leaves: countCollectedLeaves(sim),
      nearTerminal: sim.nearTerminal,
      styleName: MOVEMENT_PROFILES[sim.style].name,
      aerialCombo: sim.aerialCombo,
      bestAerialCombo: sim.bestAerialCombo,
      player: {
        x: Number(sim.player.x.toFixed(1)),
        y: Number(sim.player.y.toFixed(1)),
        vx: Number(sim.player.vx.toFixed(1)),
        vy: Number(sim.player.vy.toFixed(1)),
        onGround: sim.player.on !== null,
        airDash: sim.player.airDash,
      },
    }
  }

  function updatePrompt(): void {
    const show = isActive && sim.nearTerminal
    if (show !== lastPromptShown) {
      lastPromptShown = show
      onPromptChange(show ? { key: 'E', text: '小型 3D 打印终端 · 蓝光打印回 3D 客厅' } : null)
    }
  }

  function drawPaleBlueAnchorOverlay(): void {
    const ctx = renderer.ctx
    ctx.save()
    ctx.setTransform(renderer.scale, 0, 0, renderer.scale, 0, 0)
    const sx = sim.player.x - renderer.cam
    const sy = sim.player.y + renderer.lift
    if (sx > -80 && sx < renderer.width + 80) {
      const grad = ctx.createRadialGradient(sx, sy - 42, 4, sx, sy - 42, 54)
      grad.addColorStop(0, 'rgba(130, 238, 255, 0.55)')
      grad.addColorStop(1, 'rgba(130, 238, 255, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(sx, sy - 42, 54, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(168, 246, 255, 0.85)'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.ellipse(sx, sy - 2, 26, 8, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }

  function setSeason(season: SeasonId): boolean {
    if (!sim.acUnlocked) {
      store.dispatch({
        type: 'isekai:toast',
        text: '尚未将 3D 空调拍入相片 — 可回 3D 拍立得拍照解锁，或点击「一键体验四季」',
      })
      return false
    }
    if (isActive) {
      pendingSeason = season
      const ok = switchSeason(sim, season)
      if (ok) {
        pendingSeason = null
        // switchSeason already queued a `season` event; handleSimEvents plays its sound once.
        pushProgressToStore()
        onHudTick?.(getRuntimeInfo())
      }
      return ok
    }
    const ok = switchSeason(sim, season)
    if (ok) {
      renderer.snapSeason(sim.season)
      pushProgressToStore()
    }
    return ok
  }

  function cycleSeasonAction(): boolean {
    if (!sim.acUnlocked) {
      store.dispatch({
        type: 'isekai:toast',
        text: '尚未将 3D 空调拍入相片 — 可回 3D 拍立得拍照解锁，或点击「一键体验四季」',
      })
      return false
    }
    pendingCycle = true
    return true
  }

  function toggleFeel(): void {
    sim.style = sim.style === 0 ? 1 : 0
    onHudTick?.(getRuntimeInfo())
    store.dispatch({
      type: 'isekai:toast',
      text:
        sim.style === 0
          ? '已切至「疾行」手感 · 速度更快、冲刺保留惯性'
          : '已切至「精控」手感 · 松手即停、空中急转',
    })
  }

  function retryCheckpoint(): void {
    respawnAtCheckpoint(sim, 'manual')
    pushProgressToStore()
    onHudTick?.(getRuntimeInfo())
    store.dispatch({ type: 'isekai:toast', text: '已回到本段安全起点' })
  }

  function quickUnlockSeasons(): void {
    unlockAC(sim)
    recordAcSnapped(store)
    pushProgressToStore()
    sfx.chime(4)
    onHudTick?.(getRuntimeInfo())
    store.dispatch({
      type: 'isekai:toast',
      text: '已解锁四季切换！按 1春 / 2夏 / 3秋 / 4冬 或 R / 右键即时切季',
    })
  }

  function teleportToTerminal(): void {
    const finalIndex = sim.rooms.length - 1
    enterRoom(sim, finalIndex)
    const finalRoom = sim.rooms[finalIndex]
    const terminal = finalRoom?.terminal
    if (!finalRoom || !terminal) return
    sim.section = 6
    if (finalRoom.requiredSeasons.length > 0) {
      sim.roomSwitchedSeasons = [...finalRoom.requiredSeasons]
      sim.season = finalRoom.requiredSeasons[finalRoom.requiredSeasons.length - 1]!
    }
    sim.roomHitBellIds = [...finalRoom.requiredBellIds]
    sim.player.x = COURSE_TERMINAL.x - 24
    sim.player.y = COURSE_TERMINAL.y
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.airDash = 1
    sim.player.on = terminal.slab
    sim.nearTerminal = true
    if (assetsLoaded) {
      renderer.snapSeason(sim.season)
      renderer.snapCamera(sim)
      renderer.render(sim, false)
    }
    pushProgressToStore()
    updatePrompt()
    onHudTick?.(getRuntimeInfo())
  }

  function syncFromStore(state: DimensionState<MainWorld>): void {
    const snap = readIntegrationSnapshot(state)
    if (snap.acUnlocked && !sim.acUnlocked) {
      unlockAC(sim)
    }
    if (snap.acUnlocked && sim.season !== snap.season) {
      switchSeason(sim, snap.season)
      sim.freeze = 0
      renderer.snapSeason(sim.season)
    }
    for (const lf of sim.leaves) {
      if ((snap.leafMask & (1 << lf.id)) !== 0) lf.taken = true
    }
  }

  function renderLivePhoto(dt: number, showAnchor = false): boolean {
    if (!assetsLoaded || disposed) return false
    syncFromStore(store.read.getState())
    renderer.update(sim, Math.min(dt, 0.05))
    renderer.render(sim, false, showAnchor ? { hideActor: true, hideTerminalBadge: true } : undefined)
    if (showAnchor) {
      drawPaleBlueAnchorOverlay()
    }
    return true
  }

  function resetLocal(): void {
    keys.clear()
    pendingJump = false
    pendingDash = false
    pendingAttack = false
    pendingSeason = null
    pendingCycle = false
    accumulator = 0
    const fresh = createSeasonSimulation({ style: 0, acUnlocked: false, initialSeason: 'autumn' })
    Object.assign(sim, fresh)
    if (assetsLoaded) {
      renderer.snapCamera(sim)
      renderer.snapSeason(sim.season)
      renderer.render(sim, false)
    }
    lastPromptShown = false
    onPromptChange(null)
    onHudTick?.(getRuntimeInfo())
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (!isActive || e.ctrlKey || e.metaKey || e.altKey) return
      const code = e.code
      if (!WATCH_CODES.has(code)) return
      e.preventDefault()
      keys.add(code)
      if (e.repeat) return

      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') pendingJump = true
      else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX') pendingDash = true
      else if (code === 'KeyJ') pendingAttack = true
      else if (code === 'Digit1') void setSeason('spring')
      else if (code === 'Digit2') void setSeason('summer')
      else if (code === 'Digit3') void setSeason('autumn')
      else if (code === 'Digit4') void setSeason('winter')
      else if (code === 'KeyR' || code === 'KeyK') void cycleSeasonAction()
      else if (code === 'Tab') toggleFeel()
      else if (code === 'KeyB') retryCheckpoint()
      else if (code === 'KeyE') {
        if (sim.nearTerminal) {
          pushProgressToStore()
          onRequestReturn3D(currentSnapshot())
        } else {
          store.dispatch({
            type: 'isekai:toast',
            text: '抵达终点「小型 3D 打印终端」后按 E 蓝光打印回 3D（或点顶栏按钮）',
          })
        }
      }
    },
    { signal },
  )

  window.addEventListener(
    'keyup',
    (e) => {
      keys.delete(e.code)
    },
    { signal },
  )

  window.addEventListener(
    'blur',
    () => {
      keys.clear()
      pendingJump = false
      pendingDash = false
      pendingAttack = false
      pendingSeason = null
      pendingCycle = false
    },
    { signal },
  )

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!isActive) return
      if (e.button === 0) pendingAttack = true
      else if (e.button === 2) void cycleSeasonAction()
    },
    { signal },
  )

  canvas.addEventListener(
    'contextmenu',
    (e) => {
      if (isActive) e.preventDefault()
    },
    { signal },
  )

  function handleSimEvents(): void {
    const evs = renderer.consumeEvents(sim)
    for (const ev of evs) {
      if (ev.type === 'season') {
        sfx.season(ev.season)
      } else if (ev.type === 'budBounce') {
        sfx.bounce()
      } else if (ev.type === 'roomClear') {
        sfx.chime(4)
      } else if (ev.type === 'bellHit') {
        sfx.chime(ev.chain)
      } else if (ev.type === 'bellBlocked') {
        const m = SEASON_META[ev.needSeason]
        store.dispatch({ type: 'isekai:toast', text: `按 ${m.key} 切至「${m.name}」激活此风铃！` })
      } else if (ev.type === 'guardShatter') {
        sfx.shatter()
        store.dispatch({ type: 'isekai:toast', text: '斩碎冰冻守卫 · 超弹借力 + 冲刺刷新！' })
      } else if (ev.type === 'guardClank') {
        store.dispatch({
          type: 'isekai:toast',
          text: '按 4 切至「冬 · 初雪」冻结留影守卫后再按 J 斩碎！',
        })
      } else if (ev.type === 'leaf') {
        sfx.chime(ev.total + 1)
        store.dispatch({
          type: 'isekai:toast',
          text: `收集「${SEASON_META[ev.season].short}」金叶 (${ev.total}/6)`,
        })
      } else if (ev.type === 'respawn') {
        if (ev.reason === 'water') {
          store.dispatch({ type: 'isekai:toast', text: '溪流未结冰！按 4 切至「冬 · 初雪」冻溪滑跃' })
        } else if (ev.reason === 'thorns') {
          store.dispatch({
            type: 'isekai:toast',
            text: '荆棘阻路！按 4 切至「冬 · 初雪」雪盖荆棘安全滑行',
          })
        } else if (ev.reason === 'icicle') {
          store.dispatch({
            type: 'isekai:toast',
            text: '小心冬冰锥！空中按 2 切至「夏 · 晴澜」瞬间融化',
          })
        } else if (ev.reason === 'guard') {
          store.dispatch({
            type: 'isekai:toast',
            text: '触及未冻结守卫 · 按 4 切「冬」冻结后按 J 斩碎借力',
          })
        }
      }
    }
  }

  return {
    ready,
    canvas,
    getRuntimeInfo,
    setSeason,
    cycleSeason: cycleSeasonAction,
    toggleFeel,
    retryCheckpoint,
    quickUnlockSeasons,
    teleportToTerminal,
    syncFromStore,
    renderLivePhoto,
    resetLocal,
    enter(state) {
      isActive = true
      keys.clear()
      pendingJump = false
      pendingDash = false
      pendingAttack = false
      pendingSeason = null
      pendingCycle = false
      accumulator = 0

      const snap = readIntegrationSnapshot(state)
      syncFromStore(state)

      const saved = state.snapshots.world_2d
      // Room progress is intentionally not serialized across the 3D bridge. Re-enter at
      // the first room of the saved chapter; within a 2D run, death only restarts the room.
      enterRoom(sim, roomIndexForSection(snap.section))
      if (saved) sim.player.face = saved.facing || 1

      if (assetsLoaded) {
        renderer.resize()
        renderer.snapCamera(sim)
        renderer.snapSeason(sim.season)
        renderer.render(sim, false)
      }
      lastPromptShown = false
      updatePrompt()
      onHudTick?.(getRuntimeInfo())
    },
    exit() {
      isActive = false
      keys.clear()
      pendingJump = false
      pendingDash = false
      pendingAttack = false
      pendingSeason = null
      pendingCycle = false
      pushProgressToStore()
      store.dispatch({ type: 'PLAYER_SAVED', world: 'world_2d', snapshot: currentSnapshot() })
      // Downscale back to crisp 512x288 (dpr=1) tabletop photo surface before hiding 2D canvas
      if (assetsLoaded) {
        renderer.resize(512, 288, 1)
        renderer.snapSeason(sim.season)
        renderer.snapCamera(sim)
        renderer.render(sim, false)
      }
      if (lastPromptShown) {
        lastPromptShown = false
        onPromptChange(null)
      }
    },
    resize({ width, height }: Viewport) {
      if (!isActive) return
      renderer.resize(width, height)
      if (assetsLoaded) {
        renderer.render(sim, keys.has('KeyS') || keys.has('ArrowDown'))
      }
    },
    update({ dt }: Frame) {
      if (!isActive || !assetsLoaded) return
      const stepDt = Math.min(dt, 0.05)
      accumulator += stepDt
      while (accumulator >= COURSE_STEP) {
        const axis = (Number(keys.has('KeyD') || keys.has('ArrowRight')) -
          Number(keys.has('KeyA') || keys.has('ArrowLeft'))) as -1 | 0 | 1
        const down = keys.has('KeyS') || keys.has('ArrowDown')
        const holdJump = keys.has('Space') || keys.has('KeyW') || keys.has('ArrowUp')
        const input: SeasonInput = {
          axis,
          down,
          holdJump,
          pressJump: pendingJump,
          pressDash: pendingDash,
          pressAttack: pendingAttack,
          setSeason: pendingSeason,
          cycleSeason: pendingCycle,
        }
        pendingJump = false
        pendingDash = false
        pendingAttack = false
        pendingSeason = null
        pendingCycle = false
        stepSeasonSimulation(sim, input, COURSE_STEP)
        accumulator -= COURSE_STEP
      }
      handleSimEvents()
      renderer.update(sim, stepDt)
      renderer.render(sim, keys.has('KeyS') || keys.has('ArrowDown'))
      pushProgressToStore()
      updatePrompt()
      onHudTick?.(getRuntimeInfo())
    },
    dispose() {
      disposed = true
      isActive = false
      ac.abort()
    },
  }
}
