import type { SeasonRenderer2D } from '../../../experiments/season-ac-demo/renderer2d.ts'
import type { Chapter1HandoffPayload } from '../../shared/chapter-handoff.ts'
import type { MusicHook } from '../../shared/audio/story-music.ts'

export interface PlayerPreferences {
  muted: boolean
  quality: number
  palette: number
}

// Only the first level owns the title. Keep each chapter's styles, controls,
// Web Audio and render loops separate and pass actual run data in memory.
export interface ChapterLink {
  music?: MusicHook
  payload: Chapter1HandoffPayload
  art: SeasonRenderer2D['art']
  preview: boolean
  qa: boolean
  preferences: () => PlayerPreferences
  ready: (activate: () => void, dispose: () => void) => void
  failed: (err: unknown) => void
  exit: (preferences: PlayerPreferences) => void
  advance?: (preferences: PlayerPreferences) => void
}
export interface ChapterFrame extends HTMLIFrameElement {
  chapterLink?: ChapterLink
  storyLink?: {
    music?: MusicHook
    muted: boolean
    photo: string | undefined
    ready: () => void
    failed: (error: unknown) => void
    finish: (muted: boolean, photo?: string) => void
    replay: (muted: boolean) => void
  }
}

type StoryPage = 'boss' | 'ending'
declare global {
  interface Window {
    __windPage?: string
    __storyPage?: (page: StoryPage) => Promise<string>
  }
}

export function createNextChapter(
  preferences: () => PlayerPreferences,
  onStart: () => void,
  onExit: (preferences: PlayerPreferences) => void,
  music: MusicHook,
) {
  const button = document.querySelector<HTMLButtonElement>('#continueBtn')!
  const app = document.getElementById('app')!
  let frame: ChapterFrame | undefined
  let activate: (() => void) | undefined
  let dispose: (() => void) | undefined
  let waiting = false
  let active = false
  let timer = 0

  const curtain = document.getElementById('storyCurtain')!
  const status = curtain.querySelector('p')!
  const retry = curtain.querySelector('button')!

  function releaseFrame() {
    window.clearTimeout(timer)
    const old = frame
    frame = undefined
    activate = undefined
    dispose?.()
    dispose = undefined
    old?.remove()
    retry.onclick = null
  }

  function enterMusic(settings: PlayerPreferences) {
    music.setMuted(settings.muted)
    music.setSpeaking(false)
    music.setPaused(false)
  }

  function clear() {
    releaseFrame()
    active = waiting = false
    curtain.hidden = true
    app.inert = false
    button.textContent = '进入第二关　↵'
    button.disabled = false
  }

  // Only one later chapter is alive at a time. Keep the title's RAF stopped
  // until the finale hands control back, even during a load or a retry.
  function showPage(page: StoryPage, settings: PlayerPreferences, photo?: string) {
    releaseFrame()
    enterMusic(settings)
    const next: ChapterFrame = document.createElement('iframe')
    frame = next
    next.id = page
    next.title = page === 'boss' ? '第三关 · 底片终局台' : '终章 · 相纸上的名字'
    next.className = 'story-page'
    next.inert = true
    curtain.hidden = false
    curtain.querySelector('h2')!.textContent = next.title
    status.textContent = page === 'boss' ? '正在展开暗黑相纸…' : '正在读取 NO.03 的立体层…'
    retry.hidden = true

    function failed(error: unknown) {
      if (frame !== next || !next.inert) return
      console.error(next.title, error)
      releaseFrame()
      status.textContent = '相纸未能显影，请检查网络和浏览器的图形加速设置。'
      retry.hidden = false
      retry.onclick = () => showPage(page, settings, photo)
      retry.focus()
    }

    next.storyLink = {
      muted: settings.muted, photo, failed, music,
      ready() {
        if (frame !== next || !next.inert) return
        window.clearTimeout(timer)
        music.cue(page === 'boss' ? 'boss' : 'finale')
        next.inert = false
        next.classList.add('playing')
        curtain.hidden = true
        next.contentWindow?.focus()
      },
      finish(muted, portrait) {
        if (frame !== next || next.inert || page !== 'boss') return
        showPage('ending', { ...settings, muted }, portrait)
      },
      replay(muted) {
        if (frame !== next || next.inert || page !== 'ending') return
        clear()
        onExit({ ...settings, muted })
      },
    }
    timer = window.setTimeout(() => failed(new Error('加载超时')), 60000)
    if (window.__storyPage) {
      void window.__storyPage(page).then(html => {
        if (frame !== next) return
        next.srcdoc = html
        document.body.append(next)
      }).catch(failed)
    } else {
      next.src = page === 'boss' ? './demos/boss2d-offline.html' : './demos/ending.html'
      document.body.append(next)
    }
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
    enterMusic(preferences())
    music.cue('windclock')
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
      payload, preview, art, preferences, failed, music,
      qa: new URLSearchParams(location.search).has('qa'),
      advance(settings) {
        if (frame === next && active) showPage('boss', settings)
      },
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
