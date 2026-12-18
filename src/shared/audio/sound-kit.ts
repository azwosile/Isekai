import type { SeasonId } from '../../world2d/season-course.ts'

/**
 * Procedural Web Audio synthesizer combining the original 《四季回廊》 SFX kit
 * and the crystalline rising shimmer from 《蓝光打印过渡演示》.
 */
export class SoundKit {
  private ctx: AudioContext | null = null
  muted = false

  private ensure(): AudioContext | null {
    if (this.muted) return null
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (AC) this.ctx = new AC()
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
      }
      return this.ctx
    } catch {
      return null
    }
  }

  tone(
    freq: number,
    dur = 0.16,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    slideTo?: number,
  ): void {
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
    const f = scale[Math.max(0, chain - 1) % scale.length]!
    this.tone(f, 0.28, 'triangle', 0.09)
    this.tone(f * 2, 0.16, 'sine', 0.04)
  }

  season(s: SeasonId): void {
    const freqMap: Record<SeasonId, readonly [number, number]> = {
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
    window.setTimeout(() => this.tone(920, 0.07, 'triangle', 0.045, 320), 45)
  }

  bounce(): void {
    this.tone(330, 0.19, 'sine', 0.08, 720)
  }

  shatter(): void {
    this.tone(1180, 0.18, 'triangle', 0.08, 620)
    this.tone(1620, 0.14, 'sine', 0.05, 940)
  }

  playPrintStart(duration: number): void {
    const c = this.ensure()
    if (!c) return
    const now = c.currentTime
    const osc1 = c.createOscillator()
    const osc2 = c.createOscillator()
    const g = c.createGain()
    osc1.type = 'sine'
    osc2.type = 'triangle'
    osc1.frequency.setValueAtTime(329.63, now)
    osc1.frequency.exponentialRampToValueAtTime(659.25, now + duration * 0.85)
    osc2.frequency.setValueAtTime(493.88, now)
    osc2.frequency.exponentialRampToValueAtTime(987.77, now + duration * 0.85)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(0.036, now + 0.14)
    g.gain.setValueAtTime(0.032, now + duration * 0.72)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.92)
    osc1.connect(g)
    osc2.connect(g)
    g.connect(c.destination)
    osc1.start(now)
    osc2.start(now)
    osc1.stop(now + duration)
    osc2.stop(now + duration)
  }

  playPrintComplete(): void {
    this.tone(659.25, 0.24, 'sine', 0.065)
    window.setTimeout(() => this.tone(987.77, 0.28, 'triangle', 0.055), 75)
    window.setTimeout(() => this.tone(1318.5, 0.34, 'sine', 0.05), 145)
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
    }
  }
}
