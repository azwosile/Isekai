import { resolvePassageAsset, type PassageAssetResolver } from './assets.ts'
import { SEASON_ORDER, type SimEvent } from '../../world2d/season-course.ts'

export class PassageEffects {
  private ctx?: AudioContext
  private bus?: GainNode
  muted = false

  enable() {
    if (this.muted) return
    try {
      if (!this.ctx) {
        const c = (this.ctx = new AudioContext())
        this.bus = c.createGain()
        this.bus.connect(c.destination)
        this.bus.gain.value = 0.91
      }
      if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {})
    } catch {
      // AudioContext unavailable in restricted headless environments.
    }
  }

  mute() {
    this.muted = !this.muted
    if (!this.muted) this.enable()
    if (this.bus) this.bus.gain.value = this.muted ? 0 : 0.91
    return this.muted
  }

  note(f: number, d = 0.24, g = 0.062, offset = 0, to = 0, type: OscillatorType = 'sine') {
    const c = this.ctx
    if (!c || !this.bus || this.muted) return
    const osc = c.createOscillator(), gain = c.createGain(), t = c.currentTime + offset
    osc.type = type
    osc.frequency.setValueAtTime(f, t)
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + d)
    gain.gain.setValueAtTime(0.00001, t)
    gain.gain.exponentialRampToValueAtTime(g, t + Math.min(0.018, 0.12 * d))
    gain.gain.exponentialRampToValueAtTime(0.00001, t + d)
    osc.connect(gain)
    gain.connect(this.bus)
    osc.start(t)
    osc.stop(t + d + 0.018)
  }

  event(e: SimEvent) {
    if (e.type === 'jump') this.note(310, 0.16, 0.036, 0, 630)
    if (e.type === 'dash') this.note(710, 0.145, 0.036, 0, 108, 'triangle')
    if (e.type === 'land' && e.speed > 200) this.note(148, 0.077, 0.032, 0, 62, 'triangle')
    if (e.type === 'budBounce') this.note(365, 0.29, 0.08, 0, 960)
    if (e.type === 'bellHit' || e.type === 'leaf') {
      const notes = [523, 587, 659, 784, 880, 1046] as const
      const idx = e.type === 'leaf' ? e.id % notes.length : (e.chain - 1 + 6) % 6
      const f = notes[idx]!
      this.note(f, 0.63, 0.085)
      this.note(f * 2.01, 0.38, 0.036, 0.033)
      if (e.type === 'leaf') this.note(f * 1.5, 0.54, 0.063, 0.118)
    }
    if (e.type === 'guardShatter') {
      this.note(1707, 0.25, 0.07, 0, 514)
      this.note(1260, 0.18, 0.051, 0.037, 311)
    }
    if (e.type === 'season') {
      const freqs = [587, 659, 523, 784] as const
      this.note(freqs[SEASON_ORDER.indexOf(e.season)]!, 0.22, 0.06, 0, 1175)
    }
    if (e.type === 'roomClear') {
      for (const [i, n] of [587, 740, 880].entries()) this.note(n, 0.42, 0.052, 0.055 * i)
    }
    if (e.type === 'respawn') this.note(370, 0.31, 0.066, 0, 147)
  }

  passage() {
    for (const [i, n] of [587, 740, 880, 1175].entries()) this.note(n, 0.88, 0.052, 0.065 * i)
  }

  // Band-limited noise: one dry paper rip, then the softer draft over the desk.
  air(duration: number, low: number, high: number, volume: number, offset = 0) {
    const c = this.ctx
    if (!c || !this.bus || this.muted) return
    const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate)
    const wave = buffer.getChannelData(0)
    for (let n=0; n<wave.length; n++) {
      const u = n / wave.length
      wave[n] = (Math.random()*2-1) * Math.sin(Math.PI*u) *
        (duration < 1 ? 0.55 + 0.45*Math.sin(137*u+13*Math.sin(5*u)) : 0.8 + 0.2*Math.sin(12*u))
    }
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain()
    source.buffer = buffer
    filter.type = 'bandpass'
    filter.Q.value = 0.85
    const at = c.currentTime + offset
    filter.frequency.setValueAtTime(low,at)
    filter.frequency.exponentialRampToValueAtTime(high,at + duration)
    gain.gain.value = volume
    source.connect(filter).connect(gain).connect(this.bus)
    source.start(at)
  }
  fracture() {
    this.note(1047, 1.45, 0.058)
    this.note(263, 1.25, 0.05, 0.09, 95, 'triangle')
    this.air(0.34, 3800, 720, 0.135, 0.066)
    this.air(0.36, 1100, 5200, 0.14, 0.75)
    this.note(157, 0.54, 0.064, 0.82, 69, 'triangle')
    this.note(880, 0.68, 0.042, 1.35)
  }
  wind() {
    this.air(3.18, 380, 1450, 0.18)
    this.air(0.51, 2100, 970, 0.067, 0.21)
    for (const [i,n] of [523,784,1047,1175].entries()) this.note(n, 1.74, 0.035, 0.42 + i * .32)
  }
  printing() {
    this.note(131, 2.72, 0.068, 0.27, 1175)
    this.note(198, 2.65, 0.034, 0.35, 1500, 'triangle')
    for (let i = 0; i < 15; i++) this.note(430 + 50 * i, 0.26, 0.023, 0.73 + i * 0.135)
  }
}

// The standalone passage demo is the only entry that uses its original score.
export class AudioDirector extends PassageEffects {
  private track: HTMLAudioElement
  private beat = -1

  constructor(resolveAsset: PassageAssetResolver = resolvePassageAsset) {
    super()
    this.track = new Audio(resolveAsset('./assets/audio/passage-opening.mp3'))
    this.track.preload = 'auto'
    this.track.volume = 0.88
  }

  override mute() {
    this.track.muted = super.mute()
    return this.muted
  }

  intro(t: number, running: boolean, rate = 1) {
    const a = this.track
    if (!running || t > 15.62 || this.muted) {
      a.pause()
      return
    }
    if (Math.abs(a.currentTime - t) > 0.15 || a.paused) a.currentTime = t
    if (a.playbackRate !== rate) a.playbackRate = rate
    if (a.paused) a.play().catch(() => {})
  }

  stop() {
    this.track.pause()
    this.beat = -1
  }

  music(t: number) {
    const n = Math.floor(t / 0.422)
    if (n === this.beat || this.muted) return
    this.beat = n
    const section = Math.floor(n / 4) % 8
    const chords = [
      [50, 57, 64],
      [47, 54, 62],
      [43, 50, 57],
      [45, 52, 59],
      [50, 57, 64],
      [52, 59, 66],
      [47, 54, 62],
      [45, 52, 61],
    ] as const
    const chord = chords[section]!
    const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
    if (n % 4 === 0) for (let i = 0; i < 3; i++) this.note(hz(chord[i]!), 2.7, 0.018, i * 0.075)
    const arpeggioIdx = ([0, 2, 1, 1] as const)[n % 4]!
    if (n % 4 !== 2) this.note(hz(chord[arpeggioIdx]! + 12), 1.24, 0.025)
  }
}
