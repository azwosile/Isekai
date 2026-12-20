import { readFileSync, existsSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const window = {}
runInNewContext(read('voice-lines.js'), { window })
const make = runInNewContext(read('src/voice.js') + '\nbossNarration', { window })

function setup(onSealed, music) {
  const sim = { player: { hp: 5 }, boss: { hp: 16, maxHp: 16 }, phase: 1, elapsedPlayTime: 0 }
  const label = { dataset: {} }
  const player = { pause() {}, async play() { this.ended = false } }
  const voice = make(sim, player, label, onSealed, music)
  const step = (dt = 0) => { voice.tick(dt, false); return label.dataset.line }
  const end = () => { player.ended = true; step(); return step(2) }
  return { sim, label, voice, step, end, player }
}

test('33 boss lines are bundled in both builds, with no post-ending heckle', () => {
  const offline = read('boss2d-offline.html')
  assert.equal(Object.keys(window.bossLines).length, 33)
  assert.ok(!window.bossLines.c17a)
  for (const id of Object.keys(window.bossLines)) {
    assert.ok(existsSync(new URL('voice/' + id + '.mp3', import.meta.url)))
    assert.ok(offline.includes('"' + id + '":"data:audio/mpeg;base64,'))
  }
})

test('first strike cancels a queued attack lesson, including the eight-second follow-up', () => {
  const { sim, voice, step, end } = setup()
  sim.elapsedPlayTime = 2
  assert.equal(step(), 'c01')
  assert.equal(end(), 'c02')
  end()
  sim.boss.hp--
  voice.event({ type: 'boss_hit' })
  assert.equal(step(8), 'c03')
  assert.equal(end(), undefined)
})

test('only contact damage counts, and spent watches suppress hints', () => {
  const { sim, voice, step, end } = setup()
  const hit = source => voice.event({ type: 'player_hit', source })
  hit('other'); hit('contact')
  assert.equal(step(), undefined)
  hit('contact')
  assert.equal(step(), 'c02b')
  sim.player.hp = 2
  assert.equal(end(), 'c04')
  voice.event({ type: 'watch_start' })
  assert.equal(end(), 'c04a')
  assert.equal(end(), undefined)
})

test('spike telegraph interrupts, resolved outcomes are exclusive', () => {
  const { voice, step, end } = setup()
  const emit = type => voice.event({ type })
  emit('boss_enrage')
  assert.equal(step(), 'c05')
  emit('arena_spike_warn')
  assert.equal(step(), 'c07')
  emit('chime'); emit('chime'); emit('arena_spike_end')
  assert.equal(end(), 'c07b')
  end()
  emit('arena_spike_warn')
  voice.event({type:'player_hit',source:'arena'})
  emit('arena_spike_end')
  assert.equal(step(), undefined)
})

test('death counter persists through retries but resets with a fresh run', () => {
  const { sim, voice, step, end } = setup()
  sim.failed = true
  for (const id of ['c08',, 'c08a',, 'c08b',,,,, 'c08c']) {
    voice.event({ type: 'print_failed' })
    assert.equal(step(), id)
    end()
    voice.retry()
  }
  voice.reset()
  voice.event({type:'print_failed'})
  assert.equal(step(), 'c08')
})

test('final shutter waits 15 then 20 seconds from actual clip ends, pause excluded', () => {
  const { voice, step, end } = setup()
  voice.camera('focus', 'ready', true)
  assert.equal(step(), 'c16')
  end()
  voice.tick(100, true)
  assert.equal(step(12.9), undefined)
  assert.equal(step(.1), 'c16a')
  end()
  assert.equal(step(17.9), undefined)
  assert.equal(step(.1), 'c16b')
  voice.camera('develop', '', true)
  assert.equal(step(), undefined)
  voice.camera('end', '', true)
  assert.equal(step(), 'c17')
  end()
  voice.camera('intro', '', false)
  assert.equal(step(), 'c12')
})

test('v7 counts consecutive caught shutters across reprints and clears the count after a dodge', () => {
  const { voice, step } = setup()
  const state = name => voice.camera(name, '', false)
  state('caught')
  state('intro')
  state('raise')
  state('caught')
  assert.equal(step(), undefined)
  state('intro')
  state('track')
  state('caught')
  assert.equal(step(), 'c12a')
})

test('v7 focus loss drops queued aiming hints and explains the retry once', () => {
  const { voice, step, end } = setup()
  voice.camera('focus', 'seek', false)
  assert.equal(step(8), 'c13a')
  voice.camera('lost', '', false)
  assert.equal(step(), 'c14')
  voice.camera('intro', '', false)
  end()
  voice.camera('lost', '', false)
  assert.equal(step(), undefined)
})

test('only the landed second print and a completed c17 can advance the story once', () => {
  let finishes = 0
  const { voice, step, player } = setup(() => ++finishes)
  voice.camera('proof', '', true)
  assert.equal(step(), 'c15')
  player.ended = true
  step()
  // The shutter counter advances to 2 on sealing, so duel.final is false.
  for (const state of ['develop', 'fall', 'end']) voice.camera(state, '', false)
  assert.equal(step(1), undefined)
  assert.equal(step(1), 'c17')
  voice.tick(60, true)
  assert.equal(step(), 'c17')
  for (let i = 1; i <= 20; ++i) {
    player.currentTime = i
    assert.equal(step(1), 'c17')
  }
  assert.equal(finishes, 0)
  player.ended = true
  step()
  voice.camera('end', '', false)
  step(10)
  assert.equal(finishes, 1)
})

test('seal waits for fallback captions if playback is denied, missing or stalled', async () => {
  for (const failure of ['denied', 'missing', 'stalled']) {
    let finishes = 0
    const { voice, step, player } = setup(() => ++finishes)
    if (failure === 'denied') player.play = async () => { throw new Error('autoplay') }
    if (failure === 'missing') player.error = new Error('missing')
    voice.camera('end', '', false)
    assert.equal(step(), 'c17')
    await Promise.resolve()
    voice.tick(60, true)
    assert.equal(step(1), 'c17')
    assert.equal(finishes, 0)
    for (let i = 0; i < 200; i++) step(.1)
    assert.equal(finishes, 1, failure)
  }
})

test('music follows active captions, including interruptions, reprints and a blocked final clip', async () => {
  const events = []
  const { voice, player, step, end } = setup(() => events.push('finish'), {
    setSpeaking: value => events.push(value),
  })
  voice.event({ type: 'boss_enrage' })
  assert.deepEqual(events, [])
  assert.equal(step(), 'c05')
  voice.event({ type: 'arena_spike_warn' })
  assert.equal(step(), 'c07')
  voice.retry()
  assert.deepEqual(events, [true, false, true, false])
  events.length = 0
  voice.camera('proof', '', true)
  assert.equal(step(), 'c15')
  end()
  assert.deepEqual(events, [true, false])
  events.length = 0
  player.play = async () => { player.ended = false; throw new Error('autoplay') }
  voice.camera('end', '', false)
  assert.equal(step(), 'c17')
  await Promise.resolve()
  voice.tick(90, true)
  assert.equal(step(.5), 'c17')
  assert.deepEqual(events, [true])
  step(15)
  assert.deepEqual(events, [true, false, 'finish'])
})

test('pause and retry dialogs release the same music and mute reaches the print frame', () => {
  const events = []
  const music = {
    setPaused: value => events.push(['pause', value]),
    setMuted: value => events.push(['mute', value]),
  }
  const dialog = () => ({ open: false, showModal() { this.open = true }, close() { this.open = false } })
  const guide = dialog(), failure = dialog()
  const game = read('src/game.js')
  const controls = game.slice(game.indexOf('function showDialog('), game.indexOf('function startPractice('))
  const { showDialog, closeDialog, toggleSound } = runInNewContext(
    controls + '({ showDialog, closeDialog, toggleSound })',
    {
      music, guide, failure, speech: {}, sfx: { muted: false, chime() {} },
      printDemoLayer: { hidden: false },
      printDemoFrame: { contentWindow: { postMessage: msg => events.push([msg.type, msg.muted]) } },
      audioBtn: { setAttribute() {}, querySelector() { return this } },
    }
  )
  for (const target of [guide, failure]) {
    showDialog(target)
    closeDialog(target)
    assert.deepEqual(events.splice(0), [['pause', true], ['pause', false]])
  }
  toggleSound()
  toggleSound()
  assert.deepEqual(events, [['mute', true], ['boss-mute', true], ['mute', false], ['boss-mute', false]])
})
