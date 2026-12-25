import type { SeasonRenderer2D } from '../../../experiments/season-ac-demo/renderer2d.ts'
import type { Chapter1HandoffPayload } from '../../shared/chapter-handoff.ts'
import { recordEggHeard } from '../../shared/audio/egg-codex.ts'
import type { MusicHook } from '../../shared/audio/story-music.ts'

export interface PlayerPreferences {
  muted: boolean
  quality: number
  palette: number
}

export type BossStartPoint = 'fight' | 'palm' | 'duel'
export type DirectChapterTarget = 'level2' | 'boss' | 'ending'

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
    startAt?: BossStartPoint | undefined
    onLine?: (id: string) => void
    ready: () => void
    failed: (error: unknown) => void
    finish: (muted: boolean, photo?: string) => void
    replay: (muted: boolean) => void
    exit?: (muted: boolean) => void
  }
}

type StoryPage = 'boss' | 'ending'
declare global {
  interface Window {
    __windPage?: string
    __storyPage?: (page: StoryPage) => Promise<string>
  }
}

const DEFAULT_DIRECT_HANDOFF: Chapter1HandoffPayload = {
  version: 1,
  fromChapter: 'chapter1',
  completedAt: 0,
  clearedRooms: 8,
  roomCount: 8,
  leaves: 6,
  savedLeaves: false,
  chimes: 13,
  lastSeason: 'autumn',
  carryRemote: true,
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
  let hostPaused = false
  let timer = 0

  const curtain = document.getElementById('storyCurtain')!
  const heading = curtain.querySelector('h2')!
  const status = curtain.querySelector('p')!
  const retry = curtain.querySelector<HTMLButtonElement>('#storyRetryBtn') ?? curtain.querySelector('button')!
  const backBtn = curtain.querySelector<HTMLButtonElement>('#storyBackBtn')

  function releaseFrame() {
    window.clearTimeout(timer)
    const old = frame
    frame = undefined
    activate = undefined
    dispose?.()
    dispose = undefined
    old?.remove()
    retry.onclick = null
    if (backBtn) backBtn.onclick = null
  }

  function enterMusic(settings: PlayerPreferences) {
    music.setMuted(settings.muted)
    music.setSpeaking(false)
    music.setPaused(false)
  }

  function pauseHostOnce() {
    if (hostPaused) return
    hostPaused = true
    onStart()
  }

  function clear() {
    releaseFrame()
    active = waiting = hostPaused = false
    curtain.hidden = true
    app.inert = false
    button.textContent = '进入第二关　↵'
    button.disabled = false
  }

  function showCurtainError(message: string, onRetry: () => void, settings: PlayerPreferences) {
    status.textContent = message
    retry.hidden = false
    retry.onclick = onRetry
    if (backBtn) {
      backBtn.hidden = false
      backBtn.onclick = () => {
        clear()
        onExit(settings)
      }
    }
    retry.focus()
  }

  // Only one later chapter is alive at a time. Keep the title's RAF stopped
  // until the finale hands control back, even during a load or a retry.
  function showPage(page: StoryPage, settings: PlayerPreferences, photo?: string, startAt?: BossStartPoint) {
    releaseFrame()
    active = true
    app.inert = true
    pauseHostOnce()
    enterMusic(settings)
    const next: ChapterFrame = document.createElement('iframe')
    frame = next
    next.id = page
    next.title = page === 'boss'
      ? startAt === 'duel'
        ? '第三关 · 桌面相机对决'
        : startAt === 'palm'
          ? '第三关 · 桌边三掌'
          : '第三关 · 底片终局台'
      : '终章 · 相纸上的名字'
    next.className = 'story-page'
    next.inert = true
    curtain.hidden = false
    heading.textContent = next.title
    status.textContent = page === 'boss' ? '正在展开暗黑相纸…' : '正在读取 NO.03 的立体层…'
    retry.hidden = true
    if (backBtn) backBtn.hidden = true

    function failed(error: unknown) {
      if (frame !== next || !next.inert) return
      console.error(next.title, error)
      releaseFrame()
      showCurtainError(
        '相纸未能显影，请检查网络和浏览器的图形加速设置。',
        () => showPage(page, settings, photo, startAt),
        settings,
      )
    }

    next.storyLink = {
      muted: settings.muted,
      photo,
      startAt,
      failed,
      music,
      onLine: recordEggHeard,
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
      exit(muted) {
        if (frame !== next || next.inert) return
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
    if (!frame) return
    if (!activate) {
      waiting = true
      button.textContent = '正在展开相纸…'
      button.disabled = true
      return
    }
    if (active && !waiting) return
    waiting = false
    active = true
    pauseHostOnce()
    enterMusic(preferences())
    music.cue('windclock')
    curtain.hidden = true
    frame.inert = false
    frame.classList.add('playing')
    app.inert = true
    frame.contentWindow?.focus()
    activate()
  }

  function mountWindclock(
    payload: Chapter1HandoffPayload,
    preview: boolean,
    art: ChapterLink['art'],
    direct: boolean,
  ) {
    clear()
    const settings = preferences()
    if (direct) {
      active = true
      waiting = true
      app.inert = true
      pauseHostOnce()
      curtain.hidden = false
      heading.textContent = '第二关 · 风的刻度'
      status.textContent = '正在展开白潮相片桌与回声钟塔…'
      retry.hidden = true
      if (backBtn) backBtn.hidden = true
    }

    const next: ChapterFrame = document.createElement('iframe')
    next.id = 'chapterTwo'
    next.title = '第二章 · 风的刻度'
    next.inert = true
    frame = next
    function failed(error: unknown) {
      if (frame !== next) return
      console.error('第二章未能加载', error)
      if (direct) {
        releaseFrame()
        showCurtainError(
          '第二关未能展开，请检查浏览器的 WebGL 2 图形加速设置。',
          () => mountWindclock(payload, preview, art, true),
          settings,
        )
      } else {
        clear()
        button.textContent = '重试进入第二关　↵'
      }
    }
    next.chapterLink = {
      payload, preview, art, preferences, failed, music,
      qa: new URLSearchParams(location.search).has('qa'),
      advance(nextSettings) {
        if (frame === next && active) showPage('boss', nextSettings)
      },
      ready(start, release) {
        if (frame !== next) { release(); return }
        window.clearTimeout(timer)
        activate = start
        dispose = release
        if (waiting) enter()
      },
      exit(nextSettings) {
        if (frame !== next || !active) return
        clear()
        onExit(nextSettings)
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

  function prepare(payload: Chapter1HandoffPayload, preview: boolean, art: ChapterLink['art']) {
    mountWindclock(payload, preview, art, false)
  }

  function openDirect(
    target: DirectChapterTarget,
    art: ChapterLink['art'],
    bossStart: BossStartPoint = 'fight',
  ) {
    if (active) return
    if (target === 'level2') {
      mountWindclock({ ...DEFAULT_DIRECT_HANDOFF, completedAt: Date.now() }, false, art, true)
      return
    }
    showPage(target, preferences(), undefined, target === 'boss' ? bossStart : undefined)
  }

  return {
    get active() { return active },
    get prepared() { return !!frame },
    prepare,
    enter,
    openDirect,
    clear,
  }
}
