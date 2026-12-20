import type { OpeningPhase } from '../../demos/opening-chapter1/state-machine.ts'

// Relative trims account for the different levels of the five original MP3s.
// Buffer playbackRate changes pitch as well as speed, unlike media time stretching.
export const score = {
  prologue: { file: 'sleep.mp3', gain: 0.48, rate: 1, offset: 0 },
  corridor: { file: 'breeze.mp3', gain: 0.26, rate: 1, offset: 0 },
  windclock: { file: 'petite-walk.mp3', gain: 0.31, rate: 1, offset: 0 },
  negative: { file: 'sleep.mp3', gain: 0.53, rate: 2 ** (-4 / 12), offset: 10 },
  boss: { file: 'omega.mp3', gain: 0.60, rate: 1, offset: 0 },
  finale: { file: 'sleep.mp3', gain: 0.48, rate: 1, offset: 0 },
  result: { file: 'gentle-theme2-musicbox.mp3', gain: 0.46, rate: 1, offset: 0 },
} as const
export type MusicCue = keyof typeof score

export function openingCue(phase: OpeningPhase): MusicCue | null {
  switch (phase) {
    case 'title': return null
    case 'level1':
    case 'print-return':
    case 'complete': return 'corridor'
    default: return 'prologue'
  }
}

export interface MusicHook {
  cue: (cue: MusicCue) => void
  setPaused: (paused: boolean) => void
  setMuted: (muted: boolean) => void
  setSpeaking: (speaking: boolean) => void
  unlock: () => void
  credits: () => void
}

const FADE = 1.15

// One long-lived audio context belongs to the host, never to a chapter iframe.
// Decode on demand and release the preceding buffer at the end of its fade.
export function createStoryMusic(
  resolve: (path: string) => string,
  credits: () => void,
  makeContext = () => new AudioContext(),
) {
  let context: AudioContext | undefined
  let master: GainNode | undefined
  let current: { source: AudioBufferSourceNode; gain: GainNode; cue: MusicCue } | undefined
  let target: MusicCue | null = null
  let request: AbortController | undefined
  let volume = 0.6
  let paused = false, hidden = false, muted = false, speaking = false

  function level() {
    return muted ? 0 : volume * (speaking ? 0.43 : 1)
  }

  function mix() {
    if (!master || !context) return
    const now = context.currentTime
    master.gain.cancelScheduledValues(now)
    if (muted || !volume) master.gain.setValueAtTime(0, now)
    else master.gain.setTargetAtTime(level(), now, speaking ? 0.055 : 0.23)
  }

  function unlock() {
    if (!context || paused || hidden || context.state === 'running') return
    void context.resume().catch(() => {}) // Retry on the next player gesture.
  }

  function syncPause() {
    if (!context) return
    if (paused || hidden) void context.suspend().catch(() => {})
    // A quick close can precede the state change from a queued suspend().
    // Always enqueue the matching resume, even if state still says running.
    else void context.resume().catch(() => {})
  }

  function fadeOut() {
    if (!current || !context) return
    const { gain, source } = current
    current = undefined
    const now = context.currentTime
    const value = gain.gain.value
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(value, now)
    gain.gain.linearRampToValueAtTime(0, now + FADE)
    source.stop(now + FADE)
  }

  async function start(name: MusicCue, signal: AbortSignal) {
    try {
      if (!context) {
        context = makeContext()
        master = context.createGain()
        master.gain.value = level()
        master.connect(context.destination)
      }
      syncPause()
      const track = score[name]
      const response = await fetch(resolve('audio/bgm/' + track.file), { signal })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const buffer = await context.decodeAudioData(await response.arrayBuffer())
      // decodeAudioData itself cannot be cancelled. A replay can overtake it.
      if (signal.aborted) return
      const source = context.createBufferSource()
      const gain = context.createGain()
      source.buffer = buffer
      source.loop = true
      source.playbackRate.value = track.rate
      source.connect(gain).connect(master!)
      source.onended = () => { source.disconnect(); gain.disconnect() }
      const now = context.currentTime
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(track.gain, now + FADE)
      source.start(now, track.offset)
      fadeOut()
      current = { source, gain, cue: name }
    } catch (error) {
      if (signal.aborted) return
      fadeOut()
      target = null
      console.warn('配乐未能载入，游戏将继续运行', name, error)
    }
  }

  function cue(name: MusicCue | null) {
    if (name === target) return
    request?.abort()
    target = name
    if (!name) { fadeOut(); return }
    request = new AbortController()
    void start(name, request.signal)
  }

  return {
    cue, unlock, credits,
    setSpeaking(value: boolean) {
      if (speaking !== value) { speaking = value; mix() }
    },
    setMuted(value: boolean) {
      if (muted !== value) { muted = value; mix() }
    },
    setVolume(value: number) {
      if (!Number.isFinite(value)) return
      volume = Math.max(0, Math.min(1, value))
      mix()
    },
    setPaused(value: boolean) {
      if (paused !== value) { paused = value; syncPause() }
    },
    setHidden(value: boolean) {
      if (hidden !== value) { hidden = value; syncPause() }
    },
    status() {
      return { target, playing: current?.cue ?? null, state: context?.state ?? 'idle',
        muted, paused, hidden, speaking, volume, level: level(), rate: current?.source.playbackRate.value }
    },
  }
}
