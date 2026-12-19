import type { SeasonRenderer2D } from '../../../experiments/season-ac-demo/renderer2d.ts'
import type { Chapter1HandoffPayload } from '../../shared/chapter-handoff.ts'

export interface PlayerPreferences {
  muted: boolean
  quality: number
  palette: number
}

// Only the first level owns the title. Keep the two games' styles, controls,
// Web Audio and render loops separate and pass actual run data in memory.
export interface ChapterLink {
  payload: Chapter1HandoffPayload
  art: SeasonRenderer2D['art']
  preview: boolean
  qa: boolean
  preferences: () => PlayerPreferences
  ready: (activate: () => void, dispose: () => void) => void
  failed: (err: unknown) => void
  exit: (preferences: PlayerPreferences) => void
}
export interface ChapterFrame extends HTMLIFrameElement {
  chapterLink?: ChapterLink
}

declare global {
  interface Window { __windPage?: string }
}

export function createNextChapter(
  preferences: () => PlayerPreferences,
  onStart: () => void,
  onExit: (preferences: PlayerPreferences) => void,
) {
  const button = document.querySelector<HTMLButtonElement>('#continueBtn')!
  const app = document.getElementById('app')!
  let frame: ChapterFrame | undefined
  let activate: (() => void) | undefined
  let dispose: (() => void) | undefined
  let waiting = false
  let active = false
  let timer = 0

  function clear() {
    window.clearTimeout(timer)
    const old = frame
    frame = undefined
    active = waiting = false
    activate = undefined
    dispose?.()
    dispose = undefined
    old?.remove()
    app.inert = false
    button.textContent = '进入第二关　↵'
    button.disabled = false
  }

  function enter() {
    if (active || !frame) return
    if (!activate) {
      waiting = true
      button.textContent = '正在展开相纸…'
      button.disabled = true
      return
    }
    active = true
    onStart()
    frame.inert = false
    frame.classList.add('playing')
    app.inert = true
    frame.contentWindow?.focus()
    activate()
  }

  function prepare(payload: Chapter1HandoffPayload, preview: boolean, art: ChapterLink['art']) {
    clear()
    const next: ChapterFrame = document.createElement('iframe')
    next.id = 'chapterTwo'
    next.title = '第二章 · 风的刻度'
    next.inert = true
    frame = next
    function failed(error: unknown) {
      if (frame !== next) return
      console.error('第二章未能加载', error)
      clear()
      button.textContent = '重试进入第二关　↵'
    }
    next.chapterLink = {
      payload, preview, art, preferences, failed,
      qa: new URLSearchParams(location.search).has('qa'),
      ready(start, release) {
        if (frame !== next) { release(); return }
        window.clearTimeout(timer)
        activate = start
        dispose = release
        if (waiting) enter()
      },
      exit(settings) {
        if (frame !== next || !active) return
        clear()
        onExit(settings)
      },
    }
    // Paint the final title frame (or the immediate loading feedback on early
    // entry) before parsing the bundled page. Replay may cancel this request.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (frame !== next) return
      if (window.__windPage) next.srcdoc = window.__windPage
      else next.src = './level2.html'
      timer = window.setTimeout(() => failed(new Error('加载超时')), 60000)
      document.body.append(next)
    }))
  }
  return { get active() { return active }, get prepared() { return !!frame }, prepare, enter, clear }
}
