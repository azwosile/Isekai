import './style.css'
import { initStage, type Seam } from './stage.ts'
import { arrival, clamp, startX, smooth } from './passage/paper.ts'
import { AudioDirector } from './sound.ts'
import {
  COURSE_ROOM_ORIGIN_X,
  COURSE_TERMINAL,
  countCollectedLeaves,
  SEASON_ORDER,
  SECTION_HINTS,
  SECTION_TITLES,
  type SeasonInput,
  type SeasonId,
  type SimEvent,
} from '../../world2d/season-course.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T
const show = (id: string, on: boolean) => {
  $(id).hidden = !on
}
const on = (id: string, fn: () => void) => {
  $(id).onclick = () => {
    $(id).blur()
    fn()
  }
}
const icon = (id: string, s: string) => $(id).querySelector('use')!.setAttribute('href', '#' + s)
const app = $('app'), scrub = $<HTMLInputElement>('scrub')
const query = new URLSearchParams(location.search)
type Mode = 'cover' | 'intro' | 'seam' | 'travel' | 'run' | 'print' | 'end'
const base = (): Seam => ({ x: startX, step: 0, weight: 0, travel: 0 })
const modeKeys = new Set([
  'KeyA',
  'KeyD',
  'KeyW',
  'KeyS',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyX',
  'KeyJ',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'KeyK',
  'KeyB',
])

async function main() {
  const sound = new AudioDirector()
  const gl = $<HTMLCanvasElement>('gl'),
    film = $<HTMLCanvasElement>('filmFX'),
    level = $<HTMLCanvasElement>('level')
  function progress(n: number) {
    $('bar').firstElementChild!.setAttribute('style', 'width:' + n + '%')
    $('loaded').textContent = n < 36 ? '正在展开画片' : n < 75 ? '正在布置白潮客厅' : '正在对焦'
  }
  const stage = await initStage(gl, film, level, progress)
  const game = stage.game
  let mode: Mode = 'cover',
    t = 0,
    auto = false,
    paused = false,
    help = false,
    clock = 0,
    speed = 1
  let last = 0,
    lastAction = 0,
    stepping = 0,
    toastTime = 0,
    elapsed = 0
  let seam = base(),
    virtual = matchMedia('(pointer:coarse)').matches
  let dirty = true,
    hiddenUI = false,
    terminalTime = 0,
    commits = 0
  const queue = new Set<string>(),
    held = new Set<string>()
  const has = (...codes: string[]) => codes.some((c) => held.has(c))
  const press = (...codes: string[]) => codes.map((c) => queue.delete(c)).some(Boolean)
  function resetInput() {
    held.clear()
    queue.clear()
  }
  const axis = () => (Number(has('KeyD', 'ArrowRight')) - Number(has('KeyA', 'ArrowLeft'))) as -1 | 0 | 1
  function sampled(): SeasonInput {
    let season: SeasonId | null = null
    for (let i = 0; i < 4; i++) if (press('Digit' + (i + 1))) season = SEASON_ORDER[i]!
    return {
      axis: axis(),
      holdJump: has('Space', 'KeyW', 'ArrowUp'),
      down: has('KeyS', 'ArrowDown'),
      pressJump: press('Space', 'ArrowUp', 'KeyW'),
      pressAttack: press('KeyJ'),
      holdAttack: has('KeyJ'),
      pressDash: press('ShiftLeft', 'ShiftRight', 'KeyX'),
      setSeason: season,
      cycleSeason: press('KeyK'),
    }
  }
  for (let i = 0; i < 39; i++) {
    const speck = document.createElement('i')
    speck.style.cssText =
      'left:' +
      ((i * 73.83) % 100) +
      '%;top:' +
      ((i * 57.34) % 100) +
      '%;animation-delay:-' +
      ((i * 4.12) % 9) +
      's;animation-duration:' +
      (5 + ((i * 2.8) % 10)) +
      's'
    $('dust').append(speck)
  }
  function controls() {
    app.dataset.mode = mode
    const landing = mode === 'cover',
      run = mode === 'run',
      intro = mode === 'intro',
      loop = mode === 'seam'
    app.classList.toggle('touch', virtual)
    app.classList.toggle('clean', hiddenUI && !landing)
    show('landing', landing)
    show('level', run)
    show('gl', !run)
    show('filmFX', !run)
    show('toolbar', true)
    show('homeBtn', !landing)
    show('strip', intro)
    show('levelHUD', run)
    show('seamHelp', loop && !auto)
    show('end', mode === 'end')
    show('take', auto && (intro || run || loop))
    show('pauseCard', paused && !help && !landing && mode !== 'end')
    show('touch', virtual && !auto && (loop || run))
    show('actions', run)
    show('printAction', run && game.sim.nearTerminal && !auto)
    show('help', help)
    if (!run) show('toast', false)
    icon('playBtn', paused ? 'play' : 'pause')
    $('playBtn').title = paused ? '播放' : '暂停'
    $('playBtn').setAttribute('aria-label', $('playBtn').title)
    $('resolution').textContent = '画幅 ' + stage.budget + ' px'
    $('speed').textContent = speed + '×'
  }
  function wake() {
    lastAction = clock
    app.classList.remove('quiet')
  }
  function change(to: Mode) {
    mode = to
    dirty = true
    resetInput()
    elapsed = 0
    terminalTime = 0
    controls()
  }
  function home() {
    sound.stop()
    t = 0
    speed = 1
    seam = base()
    auto = paused = help = hiddenUI = false
    stage.reset()
    change('cover')
    wake()
  }
  function start(demo = false) {
    sound.enable()
    sound.stop()
    stage.reset()
    auto = demo
    paused = help = hiddenUI = false
    speed = 1
    t = 0
    seam = base()
    commits = 0
    change('intro')
    wake()
    last = 0
    sound.intro(0, true)
  }
  function seek(time: number, play = false) {
    t = clamp(time, 0, arrival)
    paused = !play
    help = false
    resetInput()
    seam = base()
    auto = false
    if (mode !== 'intro') stage.reset()
    if (t >= arrival) {
      paused = false
      speed = 1
      change('seam')
    } else change('intro')
    sound.intro(t, !paused, speed)
    wake()
  }
  function beginRun(fresh = false) {
    sound.stop()
    if (fresh) {
      stage.reset()
      auto = false
      hiddenUI = false
    }
    paused = help = false
    t = 0
    toastTime = 0
    speed = 1
    game.preview(0, true)
    change('run')
    levelInfo()
    wake()
  }
  function beginPrint() {
    if (mode !== 'run' || !game.sim.nearTerminal) return
    sound.stop()
    game.view.render(game.sim, false, { hideActor: true, hideTerminalBadge: true })
    t = 0
    change('print')
    sound.printing()
  }
  function pause(value = !paused) {
    if (mode === 'cover' || mode === 'end' || help) return
    paused = value
    resetInput()
    controls()
    wake()
    last = 0
    sound.intro(t, mode === 'intro' && !paused, speed)
  }
  function take() {
    auto = false
    controls()
    wake()
  }
  function instructions(open = true) {
    help = open
    resetInput()
    last = 0
    wake()
    controls()
    sound.intro(t, mode === 'intro' && !help && !paused, speed)
  }
  function message(text: string) {
    if (auto) return
    $('toast').textContent = text
    show('toast', true)
    toastTime = 1.75
  }
  function events(e: SimEvent) {
    sound.event(e)
    if (e.type === 'respawn') {
      const reasons = {
        water: '按 4 冻住水面，再起跑',
        guard: '按 4 冻住守卫，挥斩借力',
        fall: '试试空中冲刺，击铃可以再冲一次',
        manual: '已回到本房入口',
        thorns: '按 4 让积雪盖住荆棘',
        icicle: '按 2 融化悬冰',
      } as const
      message(reasons[e.reason])
    }
    if (e.type === 'bellBlocked') message('按 ' + (SEASON_ORDER.indexOf(e.needSeason) + 1) + ' 切换到对应的季节')
    if (e.type === 'guardClank') message('切到冬季再挥斩')
    if (e.type === 'roomClear') {
      const nextRoom = game.sim.rooms[e.room + 1]
      message(nextRoom ? '通过 ' + e.id + ' · 进入 ' + nextRoom.id + ' ' + nextRoom.title : '通过房间 ' + e.id)
    }
  }
  const seasonButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-season]'))
  function levelInfo() {
    const sim = game.sim,
      s = sim.section,
      room = sim.rooms[sim.roomIndex],
      div = (SECTION_TITLES[s] ?? '').split(' · ')
    $('section').textContent = room ? room.id : (div[0] ?? '')
    $('seasonTitle').textContent = room ? room.title : (div[1] ?? '')
    $('leaves').textContent = countCollectedLeaves(sim) + ' / 6'
    const progressRatio =
      sim.rooms.length > 0
        ? clamp((sim.roomIndex + (sim.nearTerminal ? 1 : 0)) / sim.rooms.length)
        : clamp(sim.player.x / COURSE_TERMINAL.x)
    $('progress').style.width = progressRatio * 100 + '%'
    seasonButtons.forEach((b, i) => b.classList.toggle('on', sim.season === SEASON_ORDER[i]))
    let hint = room?.hint ?? SECTION_HINTS[Math.min(s, 5)] ?? ''
    if (!auto && !virtual && sim.roomIndex === 0 && sim.player.x - COURSE_ROOM_ORIGIN_X < 320) {
      hint = '<b>A D</b> 移动　<b>Space</b> 单跳　<b>Shift</b> 冲　<b>J</b> 击铃　<b>1–4</b> 换季'
    }
    if (sim.nearTerminal) hint = auto ? '已抵达顶部小型打印机' : '试印数据已就绪 · 按 <b>E</b> 试印'
    if ($('guide').innerHTML !== hint) $('guide').innerHTML = hint
    show('printAction', sim.nearTerminal && !auto)
  }
  function clockUI() {
    $('now').textContent = t.toFixed(2).padStart(5, '0')
    scrub.value = String(Math.min(arrival, t))
  }
  function frame(dt: number) {
    clock += dt
    if (!help && !paused) elapsed += dt
    if (!help && !paused && clock - lastAction > 1.65 && mode !== 'cover' && mode !== 'end') app.classList.add('quiet')
    if (toastTime > 0 && mode === 'run' && !help && !paused) {
      toastTime -= dt
      if (toastTime <= 0) show('toast', false)
    }
    if ((help || paused) && !dirty) return
    if (paused || help) dt = 0
    dirty = false
    if (mode === 'cover') {
      stage.cover(clock)
    } else if (mode === 'intro') {
      t = Math.min(arrival, t + dt * speed)
      if (dt > 0) sound.intro(t, true, speed)
      stage.intro(t, seam)
      clockUI()
      if (t >= arrival) {
        speed = 1
        change('seam')
      }
    } else if (mode === 'seam') {
      t += dt
      const dx = auto ? (elapsed < 0.42 ? 0 : elapsed < 1.165 ? 1 : elapsed < 2.173 ? 0 : 1) : axis()
      const speedX = 156 + 172 * smooth(100, 325, Math.abs(seam.x))
      const oldX = seam.x
      seam.x = clamp(seam.x + dx * speedX * dt, -1070, 181)
      const move = Math.abs(seam.x - oldX)
      if (move > 0.0001) {
        seam.step += move / ((700 / 1.98) * 1.266)
        seam.weight = Math.min(1, seam.weight + dt * 8)
      }
      if (seam.x >= 181 && dx > 0) {
        commits++
        change('travel')
        sound.stop()
        sound.passage()
      }
      stage.intro(t, seam)
    } else if (mode === 'travel') {
      t += dt
      seam.travel = clamp(elapsed / 1.655)
      seam.weight = 1 - smooth(0, 0.16, seam.travel)
      stage.intro(t, seam)
      if (seam.travel >= 1) beginRun()
    } else if (mode === 'run') {
      t += dt
      if (dt > 0) sound.music(t)
      game.run(dt, sampled, auto, events)
      levelInfo()
      if (auto && game.sim.nearTerminal && game.sim.player.on) {
        terminalTime += dt
        if (terminalTime > 1.03) beginPrint()
      }
    } else if (mode === 'print' || mode === 'end') {
      t += dt
      stage.print(t)
      if (t >= 3.21 && mode === 'print') {
        sound.passage()
        const clearedRooms = game.sim.nearTerminal
          ? game.sim.rooms.length
          : Math.min(game.sim.rooms.length, game.sim.roomIndex + 1)
        $('record').textContent =
          '房间 ' +
          clearedRooms +
          ' / ' +
          game.sim.rooms.length +
          '　·　金叶 ' +
          countCollectedLeaves(game.sim) +
          ' / 6　·　风铃 ' +
          game.sim.runHits
        change('end')
        wake()
      }
    }
  }
  function animate(now: number) {
    const dt = last ? clamp((now - last) * 0.001, 0, 0.08333) : 0
    if ((mode === 'cover' || mode === 'end') && dt < 1 / 32 && last > 0 && !dirty) {
      requestAnimationFrame(animate)
      return
    }
    last = now
    frame(dt)
    requestAnimationFrame(animate)
  }
  function mute() {
    icon('audio', sound.mute() ? 'mute' : 'speaker')
    sound.intro(t, !help && !paused && mode === 'intro', speed)
  }
  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void document.documentElement.requestFullscreen().catch(() => {})
  }
  function keyDown(code: string) {
    if (help) {
      if (['Escape', 'Slash', 'Enter'].includes(code)) instructions(false)
      return
    }
    if (code === 'Escape') {
      home()
      return
    }
    if (code === 'Slash') {
      instructions()
      return
    }
    if (code === 'KeyF') {
      fullscreen()
      return
    }
    if (code === 'KeyH') {
      hiddenUI = !hiddenUI
      controls()
      return
    }
    if (code === 'KeyM') {
      mute()
      return
    }
    if (code === 'KeyO') {
      stage.studio.setOutline(!stage.studio.outlineEnabled)
      dirty = true
      return
    }
    if (mode === 'cover') {
      if (code === 'Enter' || code === 'Space') start()
      return
    }
    if (code === 'KeyR') {
      start(false)
      return
    }
    if (code === 'KeyP' || (code === 'Space' && mode !== 'run')) {
      pause()
      return
    }
    if (mode === 'intro') {
      if (code === 'ArrowRight' || code === 'ArrowLeft') seek(t + (code === 'ArrowRight' ? 0.05 : -0.05))
      if (code === 'Enter') seek(arrival)
      return
    }
    if (paused) return
    if ((mode === 'seam' || mode === 'run') && auto && modeKeys.has(code)) take()
    if (mode === 'run' && code === 'KeyB') game.retry()
    if (mode === 'run' && code === 'KeyE') beginPrint()
    if ((mode === 'seam' || mode === 'run') && modeKeys.has(code)) {
      held.add(code)
      queue.add(code)
    }
  }
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab') return
    if ((e.code === 'Space' || e.code === 'Enter') && document.activeElement instanceof HTMLButtonElement) return
    if (
      e.code === 'ArrowRight' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'Space'
    ) {
      e.preventDefault()
    }
    if (e.repeat) return
    keyDown(e.code)
  })
  window.addEventListener('keyup', (e) => held.delete(e.code))
  window.addEventListener('resize', () => {
    stage.resize()
    dirty = true
  })
  window.addEventListener('blur', () => {
    resetInput()
    last = 0
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !query.has('qa')) pause(true)
    last = 0
  })
  window.addEventListener('pointermove', wake)
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !virtual) {
      virtual = true
      controls()
    }
    wake()
  })
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  on('begin', () => start())
  on('demo', () => start(true))
  on('playBtn', () => pause())
  on('resume', () => pause(false))
  on('take', take)
  on('audio', mute)
  on('fullscreen', fullscreen)
  on('homeBtn', home)
  on('instructions', () => instructions())
  on('closeHelp', () => instructions(false))
  on('again', () => start(auto))
  on('againLevel', () => beginRun(true))
  on('toSeam', () => {
    sound.enable()
    sound.stop()
    seek(arrival)
  })
  on('toLevel', () => {
    sound.enable()
    beginRun(true)
  })
  on('skip', () => {
    sound.stop()
    seek(arrival)
  })
  on('replayBtn', () => start(auto))
  on('printAction', beginPrint)
  on('speed', () => {
    speed = ({ 1: 0.5, 0.5: 0.25, 0.25: 1 } as Record<number, number>)[speed] ?? 1
    controls()
  })
  on('resolution', () => {
    const values = [960, 1280, 1920, 2560]
    stage.setBudget(values[(values.indexOf(stage.budget) + 1) % values.length]!)
    dirty = true
    controls()
  })
  $('help').addEventListener('click', (e) => {
    if (e.target === $('help')) instructions(false)
  })
  scrub.oninput = () => seek(Number(scrub.value))
  scrub.onchange = () => scrub.blur()
  seasonButtons.forEach((b, i) => {
    b.style.setProperty('--color', ['#ffc4cc', '#80dfed', '#ffc460', '#bcdeff'][i]!)
    b.onclick = () => {
      b.blur()
      const k = 'Digit' + (i + 1)
      keyDown(k)
      held.delete(k)
    }
  })
  document.querySelectorAll<HTMLButtonElement>('[data-key]').forEach((b) => {
    const k = b.dataset.key!
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      e.preventDefault()
      keyDown(k)
    }
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => held.delete(k)
  })
  show('loading', false)
  change('cover')

  const state = () => {
    const s = game.sim
    return {
      mode,
      t,
      clock,
      elapsed,
      paused,
      auto,
      seam,
      commits,
      x: s.player.x,
      y: s.player.y,
      section: s.section,
      roomIndex: s.roomIndex,
      roomCount: s.rooms.length,
      roomId: s.rooms[s.roomIndex]?.id ?? '',
      roomTitle: s.rooms[s.roomIndex]?.title ?? '',
      leaves: countCollectedLeaves(s),
      bells: s.runHits,
      guards: s.shatteredGuards,
      season: s.season,
      terminal: s.nearTerminal,
      resets: s.fallResets + s.guardResets + s.icicleResets + s.thornResets + s.waterResets,
      input: game.lastInput,
      gpu: stage.gpu.rendererShort,
      triangles: stage.renderer.info.render.triangles,
    }
  }
  const proofApi = {
    stage,
    state,
    frame,
    start,
    home,
    seek,
    beginRun,
    show: (time: number, x = startX, p = 0) => {
      if (time < 0) {
        home()
        clock = 1
        stage.cover(1)
        return
      }
      if (time > 99) {
        mode = time > 103.2 ? 'end' : 'print'
        t = time - 100
        controls()
        stage.print(t)
        return
      }
      mode = p > 0 ? 'travel' : time >= arrival ? 'seam' : 'intro'
      paused = false
      auto = false
      help = false
      t = time
      seam = { x, step: 0.16, weight: x === startX ? 0 : 0.8, travel: p }
      controls()
      clockUI()
      stage.intro(time, seam)
    },
    clean: (value = true) => {
      hiddenUI = value
      controls()
    },
    draw: () => {
      dirty = true
      frame(0)
    },
    runTo: (time: number) => {
      const n = Math.floor((time - stepping) * 60 + 1e-6)
      for (let i = 0; i < n; i++) frame(1 / 60)
      stepping += n / 60
      return state()
    },
    setOutline(enabled: boolean) {
      const next = stage.studio.setOutline(enabled)
      dirty = true
      return next
    },
    get outlineEnabled() {
      return stage.studio.outlineEnabled
    },
  }
  Object.assign(window, { __passageDebug: proofApi })
  if (query.has('qa')) {
    Object.assign(window, { proof: proofApi })
  }
  if (!query.has('manual')) requestAnimationFrame(animate)
  else stage.cover(1)
}

function fail(err: unknown) {
  show('loading', true)
  $('loaded').textContent = '请用支持 WebGL 2 的 Chrome 或 Edge 打开。' + String(err)
  console.error(err instanceof Error ? err.stack : err)
}

main().catch(fail)
