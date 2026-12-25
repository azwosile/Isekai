import { extractEmbeddedVoiceClip, type EggChapter } from '../../shared/audio/egg-codex.ts'

export interface CodexAudioOptions {
  readonly ch1Clips: Readonly<Record<string, string>>
  readonly isMuted: () => boolean
  readonly onPlayingChange: (playingId: string | null) => void
  readonly onError?: (id: string, message: string) => void
}

/**
 * Plays Easter-egg narration clips for all three chapters inside the title Codex modal
 * without duplicating any MP3 bytes in the single-file offline HTML bundle:
 * - Ch1: directly from the in-memory `voice/*.mp3` map
 * - Ch2: lazily extracted from `window.__windPage` (offline HTML) or fetched from dev/preview assets
 * - Ch3: lazily extracted from `window.__storyPage('boss')` (offline HTML) or `./demos/boss2d-offline.html`
 */
export function createCodexAudioPlayer(options: CodexAudioOptions) {
  const player = new Audio()
  player.volume = 0.55

  const cache = new Map<string, string>()
  let windSourcePromise: Promise<string | null> | null = null
  let bossSourcePromise: Promise<string | null> | null = null
  let activeId: string | null = null
  let generation = 0

  function setPlaying(id: string | null): void {
    if (activeId === id) return
    activeId = id
    options.onPlayingChange(id)
  }

  function stop(): void {
    generation++
    player.pause()
    player.currentTime = 0
    setPlaying(null)
  }

  player.addEventListener('ended', () => {
    setPlaying(null)
  })
  player.addEventListener('error', () => {
    const failed = activeId
    setPlaying(null)
    if (failed) options.onError?.(failed, '音频未能播放，请重试或检查浏览器声音权限')
  })

  async function loadWindSource(): Promise<string | null> {
    if (typeof window.__windPage === 'string') return window.__windPage
    if (!windSourcePromise) {
      windSourcePromise = (async () => {
        try {
          const htmlRes = await fetch('./level2.html')
          if (!htmlRes.ok) return null
          const html = await htmlRes.text()
          const scriptMatch = html.match(/<script[^>]+src="([^"]+level2[^"]*\.js)"/i)
          if (!scriptMatch?.[1]) return null
          const jsRes = await fetch(new URL(scriptMatch[1], location.href).href)
          return jsRes.ok ? await jsRes.text() : null
        } catch {
          return null
        }
      })()
    }
    return windSourcePromise
  }

  async function loadBossSource(): Promise<string | null> {
    if (!bossSourcePromise) {
      bossSourcePromise = (async () => {
        try {
          if (window.__storyPage) return await window.__storyPage('boss')
          const res = await fetch('./demos/boss2d-offline.html')
          return res.ok ? await res.text() : null
        } catch {
          return null
        }
      })()
    }
    return bossSourcePromise
  }

  async function resolveClipUrl(chapter: EggChapter, id: string): Promise<string | null> {
    const cached = cache.get(id)
    if (cached) return cached

    if (chapter === 1) {
      const src = options.ch1Clips[`./voice/${id}.mp3`] ?? null
      if (src) cache.set(id, src)
      return src
    }

    if (chapter === 2) {
      if (typeof window.__windPage === 'string') {
        const extracted = extractEmbeddedVoiceClip(window.__windPage, id)
        if (extracted) {
          cache.set(id, extracted)
          return extracted
        }
      }
      if (import.meta.env.DEV) {
        const devUrl = `/src/levels/windclock/voice/${id}.mp3`
        cache.set(id, devUrl)
        return devUrl
      }
      const windSource = await loadWindSource()
      if (windSource) {
        const extracted = extractEmbeddedVoiceClip(windSource, id)
        if (extracted) {
          cache.set(id, extracted)
          return extracted
        }
      }
      return null
    }

    if (import.meta.env.DEV && !window.__storyPage) {
      const devUrl = `/experiments/boss2d-demo/voice/${id}.mp3`
      cache.set(id, devUrl)
      return devUrl
    }
    const bossSource = await loadBossSource()
    if (bossSource) {
      const extracted = extractEmbeddedVoiceClip(bossSource, id)
      if (extracted) {
        cache.set(id, extracted)
        return extracted
      }
    }
    return null
  }

  async function toggle(chapter: EggChapter, id: string): Promise<void> {
    if (activeId === id) {
      stop()
      return
    }
    const gen = ++generation
    player.pause()
    setPlaying(id)

    const src = await resolveClipUrl(chapter, id)
    if (gen !== generation) return
    if (!src) {
      setPlaying(null)
      options.onError?.(id, '当前运行环境未找到该章节语音')
      return
    }

    player.muted = options.isMuted()
    player.src = src
    try {
      await player.play()
    } catch {
      if (gen === generation) {
        setPlaying(null)
        options.onError?.(id, '浏览器拦截了音频播放，请再点一次')
      }
    }
  }

  return {
    get playingId() {
      return activeId
    },
    toggle,
    stop,
    setMuted(muted: boolean) {
      player.muted = muted
    },
  }
}
