import { createStage } from './bridge/runtime.ts'
import { createDimensionStore, type DimensionState } from './shared/state/index.ts'
import './ui/preview.css'

const host = document.querySelector<HTMLElement>('#world')!
const toggle = document.querySelector<HTMLButtonElement>('#switch')!
const pause = document.querySelector<HTMLButtonElement>('#pause')!
const screenButton = document.querySelector<HTMLButtonElement>('#screen')!
const notice = document.querySelector<HTMLElement>('#notice')!
const views = {
  world_2d: {
    title: '暮色山径',
    label: '01   /   CANVAS 2D',
    target: 'world_3d',
    action: '切换至 3D',
  },
  world_3d: {
    title: '浮空神社',
    label: '02   /   THREE.JS',
    target: 'world_2d',
    action: '返回 2D',
  },
} as const
type World = keyof typeof views

const game = createDimensionStore<World>('world_2d')
const stage = createStage<World, DimensionState<World>>(
  {
    world_2d: async (canvas) => (await import('./world2d/preview.ts')).mount(canvas),
    world_3d: async (canvas) => (await import('./world3d/preview.ts')).mount(canvas),
  },
  (key) => {
    const canvas = document.createElement('canvas')
    canvas.tabIndex = 0
    canvas.setAttribute('aria-label', views[key].title)
    host.append(canvas)
    return canvas
  },
  game.read.getState,
)
const lifetime = new AbortController()
const { signal } = lifetime
const pointer = { x: 0, y: 0 }
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches
let frame = 0,
  last = 0
function tick(now: number) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0
  last = now
  stage.update({ dt, pointer })
  if (!paused && !document.hidden) frame = requestAnimationFrame(tick)
}
function refresh() {
  cancelAnimationFrame(frame)
  last = 0
  if (!document.hidden) tick(performance.now())
}
function fit() {
  if (!host.clientWidth || !host.clientHeight) return
  stage.resize({
    width: host.clientWidth,
    height: host.clientHeight,
    dpr: Math.min(devicePixelRatio, 2),
  })
  refresh()
}
const resize = new ResizeObserver(fit)
fit()
resize.observe(host)
function buttonState(button: HTMLButtonElement, second: boolean, label: string) {
  const paths = button.querySelectorAll('path')
  paths[0]!.toggleAttribute('hidden', second)
  paths[1]!.toggleAttribute('hidden', !second)
  button.title = label
  button.setAttribute('aria-label', label)
}
function showPause() {
  buttonState(pause, paused, paused ? '继续播放' : '暂停画面')
}
showPause()
pause.addEventListener(
  'click',
  () => {
    paused = !paused
    showPause()
    refresh()
  },
  { signal },
)
document.addEventListener('visibilitychange', refresh, { signal })
host.addEventListener(
  'pointermove',
  (e) => {
    pointer.x = (2 * e.clientX) / host.clientWidth - 1
    pointer.y = (2 * e.clientY) / host.clientHeight - 1
  },
  { signal },
)
document.addEventListener(
  'fullscreenchange',
  () => {
    const full = !!document.fullscreenElement
    buttonState(screenButton, full, full ? '退出全屏' : '进入全屏')
  },
  { signal },
)
screenButton.hidden = !document.fullscreenEnabled
screenButton.addEventListener(
  'click',
  async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  },
  { signal },
)

function showWorld(state: DimensionState<World>) {
  const view = views[state.activeDimension]
  document.querySelector('h1')!.textContent = view.title
  document.querySelector('#medium')!.textContent = view.label
}
game.read.subscribe(showWorld, signal)
async function change() {
  if (toggle.disabled && stage.current) return
  const initial = game.read.getState()
  const target = stage.current ? views[initial.activeDimension].target : initial.activeDimension
  toggle.disabled = true
  notice.textContent = ''
  toggle.querySelector('span')!.textContent = '载入中…'
  try {
    if (stage.current) {
      if (
        !(await game.switchTo(target, 'preview', (request, load) =>
          stage.activate(request.to, load),
        ))
      )
        return
    } else {
      if (!(await stage.activate(target))) return
      showWorld(initial)
    }
    pointer.x = pointer.y = 0
    refresh()
  } catch (error) {
    console.error(error)
    notice.textContent =
      target === 'world_3d' ? '3D 载入失败，请检查 WebGL 2 或重试。' : '场景载入失败，请重试。'
  } finally {
    toggle.disabled = false
    toggle.querySelector('span')!.textContent = stage.current
      ? views[stage.current].action
      : '重新载入'
  }
}
toggle.addEventListener('click', change, { signal })
window.addEventListener(
  'keydown',
  (e) => {
    if (
      e.code !== 'Space' ||
      e.target instanceof HTMLButtonElement ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey
    )
      return
    e.preventDefault()
    if (!e.repeat && !toggle.disabled) void change()
  },
  { signal },
)
void change()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    lifetime.abort()
    resize.disconnect()
    cancelAnimationFrame(frame)
    stage.dispose()
  })
