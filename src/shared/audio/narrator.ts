import { lines, type Line } from './lines.ts'
import { recordEggHeard } from './egg-codex.ts'

type Aside = Extract<Line, `ax${string}` | `bx${string}`>
type Cue = { id: Line; valid: () => boolean; aside: boolean }

// All waits use active game time. A reminder may become obsolete while another
// line is playing. Recheck it before starting the clip, never interrupt a line
// mid-sentence except on an explicit skip, reset or exit.
export class Narrator {
  private readonly clips: Record<string, string>
  private readonly label: HTMLElement
  private readonly player: HTMLAudioElement
  private readonly done = new Map<Line, number>()
  private pending: Cue[] = []
  private current: Line | null = null
  private clock = 0
  private next = 0
  private speakingAside = false
  private fallback = 0
  private lastPosition = 0
  private stalled = 0
  private paused = false
  private generation = 0

  constructor(clips: Record<string, string>, label: HTMLElement, player = new Audio()) {
    this.clips = clips
    this.label = label
    this.player = player
    // S3 Pro clips average about -13 dBFS. Leave headroom for effects.
    this.player.volume = 0.4
  }

  get active() { return this.current }
  get busy() { return !!this.current || this.pending.length > 0 }
  set muted(value: boolean) { this.player.muted = value }

  finished(id: Line, delay = 0) {
    const time = this.done.get(id)
    return time !== undefined && this.clock - time >= delay
  }

  say(id: Line, valid = () => true) {
    if (this.current === id || this.done.has(id) || this.pending.some(c => c.id === id)) return
    // A tutorial queued on the same frame takes precedence over banter.
    const index = this.pending.findIndex(c => c.aside)
    this.pending.splice(index < 0 ? this.pending.length : index, 0, { id, valid, aside: false })
  }

  aside(id: Aside, valid: () => boolean) {
    // Keep valid reactions in the queue through the gap, even if another
    // reaction is ahead of them. A cancelled cue can be requested again.
    if (this.current === id || this.done.has(id) || this.pending.some(c => c.id === id)) return
    this.pending.push({ id, valid, aside: true })
  }

  // A player-initiated scene change must never wait for optional dialogue.
  cancelAside() {
    if (this.pending.length) this.pending = this.pending.filter(c => !c.aside)
    if (this.speakingAside) {
      this.clearCurrent()
      this.next = 0
    }
  }

  private play() {
    const gen = ++this.generation
    this.player.play().catch(() => {
      // Autoplay policies and unavailable audio must not block later subtitles.
      if (gen === this.generation) this.fallback = Math.max(2, this.label.textContent!.length / 5)
    })
  }

  pause(value: boolean) {
    if (this.paused === value) return
    this.paused = value
    if (!this.current) return
    if (value) {
      this.generation++
      this.player.pause()
    } else if (!this.player.ended && !this.fallback) this.play()
  }

  tick(dt: number, finishingChapter = false) {
    if (this.paused) return
    this.clock += dt
    if (this.pending.length) this.pending = this.pending.filter(c => c.valid())
    if (this.current) {
      // A pending play() can leave the final line blocking the next chapter.
      // Count only active time, and keep the subtitle when decoding stalls.
      if (finishingChapter && !this.fallback && !this.player.ended) {
        const position = this.player.currentTime || 0
        this.stalled = position > this.lastPosition ? 0 : this.stalled + dt
        this.lastPosition = position
        if (this.player.error || this.stalled >= 4) {
          this.generation++
          this.player.pause()
          this.fallback = Math.max(2, lines[this.current].length / 5)
          return
        }
      }
      if (this.fallback > 0) {
        this.fallback -= dt
        if (this.fallback > 0) return
      } else if (!this.player.ended && !this.player.error) return
      this.done.set(this.current, this.clock)
      this.next = this.clock + 2
      this.clearCurrent()
    }
    if (this.clock < this.next) return
    const cue = this.pending.shift()
    if (!cue) return
    this.current = cue.id
    this.speakingAside = cue.aside
    recordEggHeard(cue.id)
    this.label.dataset.line = cue.id
    this.label.textContent = lines[cue.id]
    const src = this.clips[`./voice/${cue.id}.mp3`]
    if (!src) {
      this.fallback = Math.max(2, lines[cue.id].length / 5)
      return
    }
    this.player.src = src
    this.play()
  }

  private clearCurrent() {
    this.generation++
    this.player.pause()
    this.lastPosition = this.stalled = 0
    this.current = null
    this.speakingAside = false
    this.fallback = 0
    this.label.textContent = ''
    delete this.label.dataset.line
  }

  skip() {
    this.pending = []
    this.clearCurrent()
    this.next = 0
  }

  reset() {
    this.skip()
    this.clock = 0
    this.done.clear()
  }
}
