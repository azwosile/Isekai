import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { createStoryMusic, openingCue, score } from './story-music.ts'

function fixture(decode = async () => ({})) {
  const files: string[] = []
  const starts: { when: number; offset: number; loop: boolean; rate: number }[] = []
  const stops: number[] = []
  const context = {
    currentTime: 2, state: 'running', destination: {},
    async suspend() { this.state = 'suspended' },
    async resume() { this.state = 'running' },
    decodeAudioData: decode,
    createGain() {
      return {
        connect() {},
        gain: {
          value: 1, cancelScheduledValues() {},
          setValueAtTime(n: number) { this.value = n },
          linearRampToValueAtTime(n: number) { this.value = n },
          setTargetAtTime(n: number) { this.value = n },
        },
      }
    },
    createBufferSource() {
      return {
        loop: false, playbackRate: { value: 1 },
        connect(node: GainNode) { return node },
        start(when: number, offset: number) {
          starts.push({ when, offset, loop: this.loop, rate: this.playbackRate.value })
        },
        stop(when: number) { stops.push(when) },
      }
    },
  }
  const music = createStoryMusic(path => {
    files.push(path)
    return 'data:audio/mpeg;base64,AQ=='
  }, () => {}, () => context as unknown as AudioContext)
  return { music, files, starts, stops, context }
}

test('music • title is silent, first print and handoff keep a single Breeze loop', async () => {
  const { music, files, starts, stops } = fixture()
  music.cue(openingCue('title'))
  assert.equal(music.status().state, 'idle')
  for (const phase of ['wakeup', 'roam', 'approach', 'cutscene', 'seam', 'travel',
    'level1', 'print-return', 'complete'] as const) {
    music.cue(openingCue(phase))
    await setImmediate()
  }
  assert.deepEqual(files, ['audio/bgm/sleep.mp3', 'audio/bgm/breeze.mp3'])
  assert.equal(starts.length, 2)
  assert.ok(starts.every(s => s.loop && s.rate === 1))
  assert.ok(stops[0]! > starts[1]!.when)
  music.cue('windclock')
  await setImmediate()
  assert.equal(files.at(-1), 'audio/bgm/petite-walk.mp3')
})

test('music • only the confrontation detunes Sleep, then Omega, original Sleep and music box', async () => {
  const { music, starts, files, stops } = fixture()
  assert.equal(new Set(Object.values(score).map(s => s.file)).size, 5)
  for (const cue of ['negative', 'boss', 'finale', 'result', null] as const) {
    music.cue(cue)
    await setImmediate()
  }
  assert.deepEqual(files, ['audio/bgm/sleep.mp3', 'audio/bgm/omega.mp3',
    'audio/bgm/sleep.mp3', 'audio/bgm/gentle-theme2-musicbox.mp3'])
  assert.deepEqual(starts.map(s => s.offset), [10, 0, 0, 0])
  assert.deepEqual(starts.map(s => s.rate), [2 ** (-4 / 12), 1, 1, 1])
  assert.equal(stops.length, 4)
  assert.equal(music.status().playing, null)
})

test('music • voice ducking, volume, global mute and overlapping pauses preserve playback position', async () => {
  const { music, starts } = fixture()
  music.setVolume(0.5)
  music.cue('boss')
  await setImmediate()
  music.setSpeaking(true)
  assert.ok(music.status().level > 0 && music.status().level < 0.5)
  music.setMuted(true)
  music.setSpeaking(false)
  assert.equal(music.status().level, 0)
  music.setMuted(false)
  assert.equal(music.status().level, 0.5)
  music.setPaused(true)
  music.setHidden(true)
  music.setPaused(false)
  music.unlock()
  assert.equal(music.status().state, 'suspended')
  music.setHidden(false)
  assert.equal(music.status().state, 'running')
  assert.equal(starts.length, 1)
})

test('music • late decode cannot bring back a skipped scene or restart music on the title', async () => {
  const pending: (() => void)[] = []
  const { music, starts } = fixture(() => new Promise<object>(resolve => {
    pending.push(() => resolve({}))
  }))
  music.cue('negative')
  await setImmediate()
  music.cue('boss')
  await setImmediate()
  pending[1]!()
  await setImmediate()
  pending[0]!()
  await setImmediate()
  assert.equal(music.status().playing, 'boss')
  music.cue('finale')
  await setImmediate()
  music.cue(null)
  pending[2]!()
  await setImmediate()
  assert.equal(starts.length, 1)
  assert.equal(music.status().playing, null)
})
