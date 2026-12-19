import type { SimEvent } from '../../world2d/season-course.ts'
import { SEASON_ORDER } from '../../world2d/season-course.ts'

/**
 * Pure WebAudio procedural sound kit for the 3D-to-2D selfie entry sequence
 * and interactive 2D Season Cloister playback (zero external audio files).
 */
export class SelfieSoundKit {
  private ctx: AudioContext | null = null
  private bus: GainNode | null = null
  muted = false

  enable(): void {
    if (this.muted) return
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        this.ctx = new AudioCtx()
        this.bus = this.ctx.createGain()
        this.bus.gain.value = 0.85
        this.bus.connect(this.ctx.destination)
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    } catch {
      // Headless or restricted audio contexts stay silent safely.
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted
    if (!this.muted) this.enable()
    if (this.bus) this.bus.gain.value = this.muted ? 0 : 0.85
    return this.muted
  }

  tone(
    freq: number,
    duration = 0.2,
    gain = 0.055,
    offset = 0,
    endFreq = 0,
    type: OscillatorType = 'sine',
  ): void {
    const c = this.ctx
    if (!c || !this.bus || this.muted) return
    const osc = c.createOscillator()
    const g = c.createGain()
    const t = c.currentTime + offset
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(20, freq), t)
    if (endFreq > 0) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.016, duration * 0.25))
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(g)
    g.connect(this.bus)
    osc.start(t)
    osc.stop(t + duration + 0.02)
  }

  private noise(duration: number, gain: number, offset = 0, bandHz = 2200, q = 1.2): void {
    const c = this.ctx
    if (!c || !this.bus || this.muted) return
    const length = Math.max(1, Math.floor(c.sampleRate * duration))
    const buf = c.createBuffer(1, length, c.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length)
    const src = c.createBufferSource()
    src.buffer = buf
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = bandHz
    filter.Q.value = q
    const g = c.createGain()
    const t = c.currentTime + offset
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    src.connect(filter)
    filter.connect(g)
    g.connect(this.bus)
    src.start(t)
    src.stop(t + duration + 0.015)
  }

  /** Autofocus double-chirp right before the shutter fires. */
  focusLock(): void {
    this.tone(1320, 0.055, 0.036, 0, 1480, 'sine')
    this.tone(1760, 0.07, 0.042, 0.075, 1860, 'sine')
  }

  /** Mechanical Polaroid leaf shutter + luminous absorption inhale. */
  shutterAbsorb(): void {
    this.noise(0.045, 0.14, 0, 3400, 1.5)
    this.tone(240, 0.05, 0.07, 0, 92, 'triangle')
    this.noise(0.05, 0.08, 0.045, 1900, 1.8)
    // Shimmering intake sweep into the lens
    this.tone(440, 0.62, 0.045, 0.05, 1320, 'sine')
    this.tone(660, 0.56, 0.032, 0.09, 1760, 'triangle')
    this.tone(990, 0.44, 0.022, 0.16, 2240, 'sine')
  }

  /** Soft motorized Polaroid ejection roller whir. */
  ejectWhir(): void {
    this.noise(0.46, 0.045, 0, 1250, 2.6)
    this.tone(178, 0.44, 0.025, 0, 226, 'sawtooth')
  }

  /** Subtle matte photo paper touchdown beside the 2D level. */
  paperStick(): void {
    this.noise(0.07, 0.07, 0, 900, 1.1)
    this.tone(190, 0.08, 0.04, 0, 95, 'sine')
  }

  /** Luminous seam ignition & light stream crossing into 2D. */
  seamCross(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((hz, i) => {
      this.tone(hz, 0.72, 0.042, i * 0.085, hz * 1.02, 'sine')
    })
    this.tone(392, 0.85, 0.03, 0.04, 880, 'triangle')
  }

  /** Crisp 2D materialization chime when Sylvia arrives inside the 2D level. */
  arrive2D(): void {
    this.tone(784, 0.45, 0.055, 0, 1175, 'sine')
    this.tone(1175, 0.55, 0.045, 0.06, 1568, 'sine')
  }

  /** Live 2D Season Cloister gameplay events. */
  event(e: SimEvent): void {
    if (e.type === 'jump') this.tone(310, 0.16, 0.036, 0, 630)
    if (e.type === 'dash') this.tone(710, 0.145, 0.036, 0, 108, 'triangle')
    if (e.type === 'land' && e.speed > 200) this.tone(148, 0.077, 0.032, 0, 62, 'triangle')
    if (e.type === 'budBounce') this.tone(365, 0.29, 0.075, 0, 960)
    if (e.type === 'bellHit' || e.type === 'leaf') {
      const freqs = [523, 587, 659, 784, 880, 1046]
      const f = freqs[e.type === 'leaf' ? e.id % 6 : (e.chain - 1 + 6) % 6] ?? 659
      this.tone(f, 0.58, 0.075)
      this.tone(f * 2.01, 0.36, 0.032, 0.033)
    }
    if (e.type === 'guardShatter') {
      this.tone(1707, 0.24, 0.065, 0, 514)
      this.tone(1260, 0.18, 0.046, 0.037, 311)
    }
    if (e.type === 'season') {
      const f = [587, 659, 523, 784][SEASON_ORDER.indexOf(e.season)] ?? 587
      this.tone(f, 0.22, 0.055, 0, 1175)
    }
    if (e.type === 'respawn') this.tone(370, 0.3, 0.06, 0, 147)
  }
}
