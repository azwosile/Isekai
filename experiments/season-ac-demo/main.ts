/**
 * Unified controller for 《四季回廊 · 空调跨维演示》(Upgraded):
 * - 3D Polaroid Selfie Entry ("拍什么，什么就进画片！"): ① 拿空调遥控器 -> ② 拍空调入画 -> ③ 镜头前自拍入画
 * - 2D 6-Section Four-Season 《汐》 Precision Course (STRICTLY NO double-jump, rechargeable 1 Air-Dash, Aerial Combo HUD)
 */

import {
  COURSE_STEP,
  COURSE_TERMINAL,
  MOVEMENT_PROFILES,
  SEASON_META,
  SEASON_ORDER,
  SECTION_HINTS,
  SECTION_TITLES,
  countCollectedLeaves,
  createSeasonSimulation,
  cycleSeason,
  enterRoom,
  respawnAtCheckpoint,
  stepSeasonSimulation,
  switchSeason,
  unlockAC,
  type SeasonId,
  type SeasonInput,
} from './season-course.ts'
import { SeasonRenderer2D, type Assets2D } from './renderer2d.ts'
import { World3DController } from './world3d.ts'

declare const assets2d: Assets2D

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

class SoundKit {
  private ctx: AudioContext | null = null
  private ensure(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        if (AC) this.ctx = new AC()
      }
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
      return this.ctx
    } catch {
      return null
    }
  }
  tone(freq: number, dur = 0.16, type: OscillatorType = 'sine', gainPeak = 0.08, slideTo?: number): void {
    const c = this.ensure()
    if (!c) return
    const now = c.currentTime
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.014)
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    osc.connect(g)
    g.connect(c.destination)
    osc.start(now)
    osc.stop(now + dur + 0.02)
  }
  chime(chain = 1): void {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]
    const f = scale[(chain - 1) % scale.length]!
    this.tone(f, 0.28, 'triangle', 0.09)
    this.tone(f * 2, 0.16, 'sine', 0.04)
  }
  season(s: SeasonId): void {
    const freqMap: Record<SeasonId, [number, number]> = {
      spring: [587.33, 880.0],
      summer: [659.25, 987.77],
      autumn: [523.25, 783.99],
      winter: [783.99, 1174.66],
    }
    const [a, b] = freqMap[s]
    this.tone(a, 0.15, 'sine', 0.06, b)
  }
  shutter(): void {
    this.tone(1800, 0.045, 'square', 0.05, 420)
    setTimeout(() => this.tone(920, 0.07, 'triangle', 0.045, 320), 45)
  }
  bounce(): void {
    this.tone(330, 0.19, 'sine', 0.08, 720)
  }
  shatter(): void {
    this.tone(1180, 0.18, 'triangle', 0.08, 620)
    this.tone(1620, 0.14, 'sine', 0.05, 940)
  }
}

async function boot(): Promise<void> {
  const bootStart = performance.now()
  const canvas2d = $<HTMLCanvasElement>('world2d')
  const canvas3d = $<HTMLCanvasElement>('world3d')
  const hud3d = $('hud3d')
  const hud2d = $('hud2d')
  const toastEl = $('toast')
  const viewfinderEl = $('viewfinder')
  const vfTagEl = $('vfTag')
  const vfStatusEl = $('vfStatus')
  const flashOverlay = $('shutterFlash')
  const loadingEl = $('loading')
  const prompt3dEl = $('prompt3d')
  const prompt3dKeyEl = $('prompt3dKey')
  const prompt3dTextEl = $('prompt3dText')

  const sfx = new SoundKit()
  const sim = createSeasonSimulation({ style: 0, acUnlocked: false, initialSeason: 'autumn' })
  const renderer2d = new SeasonRenderer2D(canvas2d)

  let mode: '3d' | '2d' = '3d'
  let toastTimer = 0
  let ready = false

  function showToast(msg: string, sec = 2.0): void {
    toastEl.textContent = msg
    toastEl.classList.add('show')
    toastTimer = sec
  }

  function update3DHud(): void {
    const m = world3d.getMetrics()
    $('step1').dataset.state = m.acAcquired ? 'done' : 'active'
    $('step2').dataset.state = m.acSnapped ? 'done' : m.acAcquired ? 'active' : 'wait'
    $('step3').dataset.state = m.selfieCompleted ? 'done' : m.acSnapped ? 'active' : 'wait'

    const badge = $('acBadge')
    if (m.acSnapped) {
      badge.textContent = '空调已拍入 2D · 四季解锁'
      badge.dataset.state = 'snapped'
    } else if (m.acAcquired) {
      badge.textContent = '已持有「空调遥控器」'
      badge.dataset.state = 'held'
    } else {
      badge.textContent = '拍什么，什么就进画片'
      badge.dataset.state = 'idle'
    }

    const goal = $('goal3d')
    if (!m.acAcquired) {
      goal.textContent = '步骤 1/3：走近桌上的「空调遥控器」，按 E 拿起遥控器'
    } else if (!m.acSnapped) {
      goal.textContent = '步骤 2/3：前往右侧「拍立得相机」，按 E 拍下墙面空调入画'
    } else if (m.selfieCompleted) {
      goal.textContent = '已通关自拍跨维循环！可再赴「自拍取景点」按 E 入画，或按 Q 随时切换'
    } else {
      goal.textContent = '步骤 3/3：站到拍立得镜头前的「自拍取景点」，按 E 自拍入画！'
    }

    const target = m.nearbyTarget
    if (target && !m.snapActive && !m.selfieActive && world3d.diveState === '3d') {
      prompt3dEl.hidden = false
      prompt3dKeyEl.textContent = 'E'
      if (target === 'ac') prompt3dTextEl.textContent = m.acAcquired ? '已持有空调遥控器' : '拿空调遥控器'
      else if (target === 'polaroid') prompt3dTextEl.textContent = m.acAcquired ? '拍下墙面空调入画' : '需先拿空调遥控器'
      else prompt3dTextEl.textContent = m.acSnapped ? '镜头前自拍入画（SELFIE · 01）' : '自拍入画（未拍空调默认秋）'
    } else {
      prompt3dEl.hidden = true
    }
  }

  function update2DHud(): void {
    const meta = SEASON_META[sim.season]
    const room = sim.rooms[sim.roomIndex]
    $('seasonTitle').textContent = `四季回廊 · ${meta.name}`
    $('seasonRoman').textContent = meta.roman
    $('seasonHint').textContent = sim.nearTerminal
      ? SECTION_HINTS[6]!
      : room?.hint ?? SECTION_HINTS[Math.min(sim.section, 5)]!
    $('leafCount').textContent = String(countCollectedLeaves(sim))
    $('feelBtnText').textContent = MOVEMENT_PROFILES[sim.style].name
    $('sectionBadge').textContent = room
      ? `${room.id} · ${room.title}`
      : SECTION_TITLES[Math.min(sim.section, 6)]!

    const dashEl = $('dashPill')
    const dashReady = sim.player.airDash > 0
    dashEl.textContent = dashReady ? '冲刺 就绪' : '冲刺 消耗'
    dashEl.dataset.state = dashReady ? 'ready' : 'spent'

    const comboEl = $('comboBadge')
    if (sim.aerialCombo >= 1) {
      comboEl.textContent = `空中连携 × ${sim.aerialCombo}`
      comboEl.dataset.hot = sim.aerialCombo >= 3 ? 'true' : 'false'
    } else if (sim.bestAerialCombo > 0) {
      comboEl.textContent = `最高连携 × ${sim.bestAerialCombo}`
      comboEl.dataset.hot = 'false'
    } else {
      comboEl.textContent = '单跳 · 精准切季'
      comboEl.dataset.hot = 'false'
    }

    $('lockBanner').hidden = sim.acUnlocked

    for (const s of SEASON_ORDER) {
      const btn = $(`btn-${s}`)
      btn.setAttribute('aria-pressed', String(sim.season === s))
      btn.classList.toggle('locked', !sim.acUnlocked && s !== 'autumn')
    }
  }

  function enter2DMode(): void {
    mode = '2d'
    hud3d.hidden = true
    hud3d.classList.remove('snap-hidden')
    hud2d.hidden = false
    canvas3d.hidden = true
    canvas2d.hidden = false
    viewfinderEl.hidden = true
    toastEl.classList.remove('suppressed')
    world3d.clearKeys()
    renderer2d.resize()
    renderer2d.snapCamera(sim)
    renderer2d.snapSeason(sim.season)
    renderer2d.render(sim, false)
    update2DHud()
    if (sim.acUnlocked) {
      showToast('自拍入画成功！精准单跳 + 1 空中冲刺 + 1春/2夏/3秋/4冬 即时切季！', 2.8)
    } else {
      showToast('尚未拍入 3D 空调，当前固定「秋 · 金叶」（按 Q 回 3D 拍照或点一键体验四季）', 3.0)
    }
  }

  function enter3DMode(fromPrinter = false): void {
    mode = '3d'
    pressed2D.clear()
    hud2d.hidden = true
    hud3d.hidden = false
    hud3d.classList.remove('snap-hidden')
    canvas2d.hidden = true
    canvas3d.hidden = false
    viewfinderEl.hidden = true
    toastEl.classList.remove('suppressed')
    renderer2d.snapSeason(sim.season)
    renderer2d.render(sim, false)
    world3d.sync2DState(sim.season, countCollectedLeaves(sim), sim.acUnlocked)
    world3d.returnFrom2D(fromPrinter)
    world3d.resize()
    update3DHud()
    showToast(
      fromPrinter
        ? `已通过小型 3D 打印机回到相片桌！空自拍相片与实时「${SEASON_META[sim.season].name}」画片并列桌上`
        : `已回到 3D 巨型相片桌（桌面相片实时显示「${SEASON_META[sim.season].name}」）`,
      2.6,
    )
  }

  const world3d = new World3DController(canvas3d, canvas2d, {
    onToast: showToast,
    onACAcquired: () => update3DHud(),
    onACSnapped: () => {
      unlockAC(sim)
      enterRoom(sim, sim.roomIndex)
      renderer2d.render(sim, false)
      world3d.sync2DState(sim.season, countCollectedLeaves(sim), true)
      world3d.mark2DDirty()
      update3DHud()
      update2DHud()
    },
    onEnter2D: enter2DMode,
    onSnapPhase: (phase, progress) => {
      if (phase === 'viewfinder') {
        viewfinderEl.hidden = false
        viewfinderEl.dataset.mode = 'ac'
        hud3d.classList.add('snap-hidden')
        toastEl.classList.remove('show')
        toastEl.classList.add('suppressed')
        toastTimer = 0
        flashOverlay.style.opacity = '0'
        vfTagEl.textContent = 'AC · 四季温控'
        vfStatusEl.textContent = 'LOCKED · 墙面空调已对焦 · 准备快门…'
      } else if (phase === 'selfie-viewfinder') {
        viewfinderEl.hidden = false
        viewfinderEl.dataset.mode = 'selfie'
        hud3d.classList.add('snap-hidden')
        toastEl.classList.remove('show')
        toastEl.classList.add('suppressed')
        toastTimer = 0
        flashOverlay.style.opacity = '0'
        vfTagEl.textContent = 'SELFIE · 01'
        vfStatusEl.textContent = 'LOCKED · 希尔薇娅自拍对焦 · 咔嚓入画…'
      } else if (phase === 'flash' || phase === 'selfie-flash') {
        viewfinderEl.hidden = true
        hud3d.classList.add('snap-hidden')
        toastEl.classList.add('suppressed')
        flashOverlay.style.opacity = String(Math.max(0, 1 - progress) * 0.94)
      } else if (phase === 'selfie-eject' || phase === 'selfie-seam' || phase === 'selfie-dive') {
        viewfinderEl.hidden = true
        hud3d.classList.add('snap-hidden')
        toastEl.classList.add('suppressed')
        flashOverlay.style.opacity = '0'
      } else {
        viewfinderEl.hidden = true
        hud3d.classList.remove('snap-hidden')
        toastEl.classList.remove('suppressed')
        flashOverlay.style.opacity = '0'
      }
    },
    onShutterSfx: () => sfx.shutter(),
    onChimeSfx: () => sfx.chime(3),
  })

  await Promise.all([renderer2d.init(assets2d), world3d.init()])

  renderer2d.resize(1280, 720)
  renderer2d.snapCamera(sim)
  renderer2d.snapSeason(sim.season)
  renderer2d.render(sim, false)
  world3d.mark2DDirty()
  world3d.snapCameraImmediate()
  world3d.step(0.016, true)

  const totalReadyMs = Math.round(performance.now() - bootStart)
  loadingEl.remove()
  ready = true
  canvas3d.dataset.ready = 'yes'
  canvas2d.dataset.ready = 'yes'
  document.documentElement.dataset.readyMs = String(totalReadyMs)
  update3DHud()
  update2DHud()

  const pressed2D = new Set<string>()
  let pendingJump = false
  let pendingDash = false
  let pendingAttack = false
  let pendingSeason: SeasonId | null = null
  let pendingCycle = false

  function requestSeason2D(s: SeasonId): void {
    if (!sim.acUnlocked) {
      showToast('尚未将 3D 空调拍入相片 — 按 Q 回 3D 拍立得获取四季切换，或点 [一键体验四季]', 2.5)
      return
    }
    pendingSeason = s
  }

  function requestCycle2D(): void {
    if (!sim.acUnlocked) {
      showToast('尚未将 3D 空调拍入相片 — 按 Q 回 3D 拍立得获取四季切换，或点 [一键体验四季]', 2.5)
      return
    }
    pendingCycle = true
  }

  function toggleFeel(): void {
    sim.style = sim.style === 0 ? 1 : 0
    update2DHud()
    showToast(
      sim.style === 0 ? '已切至「疾行」手感 · 速度更快、冲刺保留惯性' : '已切至「精控」手感 · 松手即停、空中急转',
      1.6,
    )
  }

  function quickUnlockSeasons(): void {
    unlockAC(sim)
    enterRoom(sim, sim.roomIndex)
    world3d.sync2DState(sim.season, countCollectedLeaves(sim), true)
    update2DHud()
    update3DHud()
    sfx.chime(4)
    showToast('已解锁四季切换！按 1春 / 2夏 / 3秋 / 4冬 或 R / 右键 随时切季！', 2.4)
  }

  window.addEventListener('keydown', (e) => {
    if (!ready || e.ctrlKey || e.metaKey || e.altKey) return
    const code = e.code

    if (code === 'KeyH' && !e.repeat) {
      document.body.classList.toggle('clean-ui')
      return
    }

    if (code === 'KeyQ' && !e.repeat) {
      e.preventDefault()
      if (mode === '3d') {
        if (!world3d.snapActive && !world3d.selfieActive) world3d.startEnter2D()
      } else {
        enter3DMode(false)
      }
      return
    }

    if (mode === '3d') {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault()
      }
      world3d.setKey(code, true)
      if (e.repeat) return
      if (code === 'Space') world3d.triggerJump()
      if (code === 'KeyE') {
        world3d.triggerInteract()
        update3DHud()
      }
      if (code === 'KeyC') {
        world3d.setPalette(world3d.paletteIdx + 1)
        const names = ['青瓷', '琥珀', '月蓝', '蔷薇']
        showToast(`3D 房间光线：${names[world3d.paletteIdx]}`, 1.2)
      }
      return
    }

    const watchCodes = [
      'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
      'Space', 'ShiftLeft', 'ShiftRight', 'KeyX', 'KeyJ', 'KeyR', 'KeyK', 'KeyE', 'KeyB', 'Tab',
      'Digit1', 'Digit2', 'Digit3', 'Digit4',
    ]
    if (!watchCodes.includes(code)) return
    e.preventDefault()
    pressed2D.add(code)
    if (e.repeat) return

    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') pendingJump = true
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX') pendingDash = true
    if (code === 'KeyJ') pendingAttack = true
    if (code === 'Digit1') requestSeason2D('spring')
    if (code === 'Digit2') requestSeason2D('summer')
    if (code === 'Digit3') requestSeason2D('autumn')
    if (code === 'Digit4') requestSeason2D('winter')
    if (code === 'KeyR' || code === 'KeyK') requestCycle2D()
    if (code === 'Tab') toggleFeel()
    if (code === 'KeyB') {
      respawnAtCheckpoint(sim, 'manual')
      showToast('已回到本段安全起点', 1.2)
    }
    if (code === 'KeyE') {
      if (sim.nearTerminal) enter3DMode(true)
      else showToast('抵达终点「小型 3D 打印终端」后按 E 打印回 3D（或按 Q 随时切回）', 1.8)
    }
  })

  window.addEventListener('keyup', (e) => {
    world3d.setKey(e.code, false)
    pressed2D.delete(e.code)
  })
  window.addEventListener('blur', () => {
    world3d.clearKeys()
    pressed2D.clear()
  })

  canvas2d.addEventListener('pointerdown', (e) => {
    if (mode !== '2d' || !ready) return
    if (e.button === 0) pendingAttack = true
    else if (e.button === 2) requestCycle2D()
  })
  canvas2d.addEventListener('contextmenu', (e) => {
    if (mode === '2d') e.preventDefault()
  })

  const bindBtn = (id: string, fn: () => void) => {
    const el = $(id)
    el.onclick = () => {
      el.blur()
      fn()
    }
  }
  bindBtn('quickTo2D', () => {
    if (mode === '3d' && !world3d.snapActive && !world3d.selfieActive) world3d.startEnter2D()
  })
  bindBtn('prompt3d', () => {
    world3d.triggerInteract()
    update3DHud()
  })
  bindBtn('quickTo3D', () => enter3DMode(false))
  bindBtn('feelBtn', toggleFeel)
  bindBtn('retryBtn', () => {
    respawnAtCheckpoint(sim, 'manual')
    showToast('已回到本段安全起点', 1.2)
  })
  bindBtn('quickUnlockBtn', quickUnlockSeasons)
  for (const s of SEASON_ORDER) bindBtn(`btn-${s}`, () => requestSeason2D(s))

  window.addEventListener('resize', () => {
    world3d.resize()
    renderer2d.resize()
  })

  let acc2d = 0
  let last3D2DRefresh = 0

  function step2DFrame(dt: number): void {
    acc2d += dt
    while (acc2d >= COURSE_STEP) {
      const axis =
        (Number(pressed2D.has('KeyD') || pressed2D.has('ArrowRight')) -
          Number(pressed2D.has('KeyA') || pressed2D.has('ArrowLeft'))) as -1 | 0 | 1
      const down = pressed2D.has('KeyS') || pressed2D.has('ArrowDown')
      const holdJump = pressed2D.has('Space') || pressed2D.has('KeyW') || pressed2D.has('ArrowUp')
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
      acc2d -= COURSE_STEP
    }

    const evs = renderer2d.consumeEvents(sim)
    for (const ev of evs) {
      if (ev.type === 'season') {
        sfx.season(ev.season)
        update2DHud()
      } else if (ev.type === 'budBounce') {
        sfx.bounce()
        if (ev.boosted) showToast('春绽强弹！刷新空中冲刺', 1.2)
      } else if (ev.type === 'bellHit') {
        sfx.chime(ev.chain)
        update2DHud()
      } else if (ev.type === 'bellBlocked') {
        const m = SEASON_META[ev.needSeason]
        showToast(`按 ${m.key} 切至「${m.name}」激活此风铃！`, 1.4)
      } else if (ev.type === 'guardShatter') {
        sfx.shatter()
        showToast('斩碎冰冻守卫 · 超弹借力 + 冲刺刷新！', 1.6)
        update2DHud()
      } else if (ev.type === 'guardClank') {
        showToast('按 4 切至「冬 · 初雪」冻结留影守卫后再斩碎！', 1.8)
      } else if (ev.type === 'leaf') {
        sfx.chime(ev.total + 1)
        showToast(`收集「${SEASON_META[ev.season].short}」金叶 (${ev.total}/6)`, 1.6)
        update2DHud()
      } else if (ev.type === 'respawn') {
        if (ev.reason === 'water') showToast('溪流未结冰！按 4 切至「冬 · 初雪」冻溪滑跃', 2.0)
        else if (ev.reason === 'thorns') showToast('荆棘阻路！按 4 切至「冬 · 初雪」雪盖荆棘安全滑行', 2.2)
        else if (ev.reason === 'icicle') showToast('小心冬冰锥！空中按 2 切至「夏 · 晴澜」瞬间融化', 2.2)
        else if (ev.reason === 'guard') showToast('触及未冻结守卫 · 按 4 切「冬」冻结后按 J 斩碎借力', 2.0)
        update2DHud()
      }
    }
    renderer2d.update(sim, dt)
    renderer2d.render(sim, pressed2D.has('KeyS') || pressed2D.has('ArrowDown'))
    update2DHud()
  }

  let prevMs = performance.now()
  function loop(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - prevMs) / 1000))
    prevMs = now

    if (toastTimer > 0) {
      toastTimer -= dt
      if (toastTimer <= 0) toastEl.classList.remove('show')
    }

    if (mode === '3d') {
      last3D2DRefresh += dt
      let upload = false
      if (last3D2DRefresh >= 0.08) {
        last3D2DRefresh = 0
        renderer2d.update(sim, 0.04)
        renderer2d.render(sim, false)
        upload = true
      }
      world3d.step(dt, upload)
      update3DHud()
    } else {
      step2DFrame(dt)
    }

    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)

  ;(window as unknown as Record<string, unknown>).seasonDemo = {
    getMode: () => mode,
    getReadyMs: () => totalReadyMs,
    get3DMetrics: () => world3d.getMetrics(),
  get2DState: () => ({
      season: sim.season,
      acUnlocked: sim.acUnlocked,
      style: sim.style,
      styleName: MOVEMENT_PROFILES[sim.style].name,
      section: sim.section,
      roomIndex: sim.roomIndex,
      roomId: sim.rooms[sim.roomIndex]?.id ?? null,
      roomTitle: sim.rooms[sim.roomIndex]?.title ?? null,
      roomCount: sim.rooms.length,
      hasAirJumpProp: 'airJump' in sim.player,
      airDash: sim.player.airDash,
      x: Number(sim.player.x.toFixed(1)),
      y: Number(sim.player.y.toFixed(1)),
      vx: Number(sim.player.vx.toFixed(1)),
      vy: Number(sim.player.vy.toFixed(1)),
      onSlabId: sim.player.on?.id ?? null,
      onIce: sim.player.onIce,
      inTailwind: sim.player.inTailwind,
      leaves: countCollectedLeaves(sim),
      aerialCombo: sim.aerialCombo,
      bestAerialCombo: sim.bestAerialCombo,
      budBounces: sim.budBounces,
      budSlashBoosts: sim.budSlashBoosts,
      iceSlideJumps: sim.iceSlideJumps,
      lotusTouches: sim.lotusTouches,
      crumbleTouches: sim.crumbleTouches,
      shatteredGuards: sim.shatteredGuards,
      runHits: sim.runHits,
      seasonSwitches: sim.seasonSwitches,
      nearTerminal: sim.nearTerminal,
      guardStates: sim.guards.map((g) => ({ id: g.id, frozen: g.frozen, broken: g.broken })),
    }),
    getRooms: () =>
      sim.rooms.map((room) => ({
        index: room.index,
        id: room.id,
        title: room.title,
        chapter: room.chapter,
        entrySeason: room.entrySeason,
        originX: room.originX,
        width: room.width,
        entryX: room.entryX,
        entryY: room.entrySlab.y,
        portal: room.portal ? { x: room.portal.x, y: room.portal.y, r: room.portal.r } : null,
        terminal: room.terminal ? { x: room.terminal.x, y: room.terminal.y } : null,
      })),
    enterRoomNow: (index: number) => enterRoom(sim, index),
    teleport3D: (t: 'spawn' | 'ac' | 'polaroid' | 'selfie') => {
      world3d.teleportTo(t)
      world3d.step(0.016, true)
      update3DHud()
    },
    set3DOrbit: (yaw: number, pitch: number, dist: number) => {
      world3d.orbitYaw = yaw
      world3d.orbitPitch = pitch
      world3d.orbitDist = dist
      world3d.snapCameraImmediate()
      world3d.step(0.016, true)
    },
    step3D: (n: number, dt = 0.03) => {
      for (let i = 0; i < n; i++) world3d.step(dt, i === n - 1)
      update3DHud()
    },
    place2D: (x: number, y: number, season?: SeasonId) => {
      if (season) {
        unlockAC(sim)
        switchSeason(sim, season)
        sim.freeze = 0
      }
      sim.player.x = x
      sim.player.y = y
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.airDash = 1
      const roomIndex = sim.rooms.findIndex((room) => x >= room.originX && x <= room.originX + room.width)
      if (roomIndex >= 0) {
        const room = sim.rooms[roomIndex]!
        sim.roomIndex = roomIndex
        sim.section = Math.min(5, room.chapter)
        sim.checkpoint = { x: room.entryX, ground: room.entrySlab }
        sim.player.on = sim.slabs.find((s) => Math.abs(s.y - y) < 8 && x >= s.x - 10 && x <= s.x + s.w + 10) ?? null
      }
      sim.nearTerminal = Math.abs(x - COURSE_TERMINAL.x) < 140 && Math.abs(y - COURSE_TERMINAL.y) < 92
      toastEl.classList.remove('show')
      toastTimer = 0
      renderer2d.snapSeason(sim.season)
      renderer2d.snapCamera(sim)
      renderer2d.render(sim, false)
      update2DHud()
    },
    step2D: (ticks: number, input: Partial<SeasonInput>) => {
      const full: SeasonInput = {
        axis: input.axis ?? 0,
        down: input.down ?? false,
        holdJump: input.holdJump ?? false,
        pressJump: input.pressJump,
        pressDash: input.pressDash,
        pressAttack: input.pressAttack,
        setSeason: input.setSeason,
        cycleSeason: input.cycleSeason,
      }
      for (let i = 0; i < ticks; i++) {
        stepSeasonSimulation(
          sim,
          i === 0 ? full : { ...full, pressJump: false, pressDash: false, pressAttack: false, setSeason: null, cycleSeason: false },
          COURSE_STEP,
        )
      }
      renderer2d.consumeEvents(sim)
      renderer2d.snapSeason(sim.season)
      renderer2d.update(sim, ticks * COURSE_STEP)
      renderer2d.render(sim, full.down)
      update2DHud()
    },
    enter2DNow: () => enter2DMode(),
    enter3DNow: (fromPrinter = false) => enter3DMode(fromPrinter),
    cycleSeasonNow: () => {
      const ok = cycleSeason(sim)
      renderer2d.snapSeason(sim.season)
      renderer2d.render(sim, false)
      update2DHud()
      return ok
    },
  }
}

boot().catch((err) => {
  console.error(err)
  const el = document.getElementById('loading')
  if (el) el.textContent = '加载失败：' + (err?.message || err)
})
