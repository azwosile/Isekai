import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { lines } from './lines.ts'
import {
  EGG_CODEX_ENTRIES,
  EGG_CODEX_STORAGE_KEY,
  extractEmbeddedVoiceClip,
  getEggCodexStats,
  isEggLineId,
  loadUnlockedEggIds,
  recordEggHeard,
} from './egg-codex.ts'

function makeMemoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
    raw: map,
  }
}

test('egg-codex catalog has unique IDs and matches Ch1/Ch2/Ch3 line texts verbatim', () => {
  const bossWindow: { bossLines?: Record<string, string> } = {}
  const bossSource = readFileSync(new URL('../../../experiments/boss2d-demo/voice-lines.js', import.meta.url), 'utf8')
  runInNewContext(bossSource, { window: bossWindow })
  const bossLines = bossWindow.bossLines!

  const seen = new Set<string>()
  assert.equal(EGG_CODEX_ENTRIES.length, 74)

  for (const entry of EGG_CODEX_ENTRIES) {
    assert.ok(!seen.has(entry.id), `duplicate entry id: ${entry.id}`)
    seen.add(entry.id)
    assert.ok(entry.title.trim().length > 0, `${entry.id} missing title`)
    assert.ok(entry.trigger.trim().length > 0, `${entry.id} missing trigger`)
    if (entry.chapter === 1 || entry.chapter === 2) {
      assert.equal(entry.text, lines[entry.id as keyof typeof lines], `${entry.id} mismatch with lines.ts`)
    } else {
      assert.equal(entry.text, bossLines[entry.id], `${entry.id} mismatch with boss2d voice-lines.js`)
    }
  }
})

test('egg-codex persistence ignores mainline lines, deduplicates, and tolerates broken storage', () => {
  const store = makeMemoryStorage()
  assert.equal(isEggLineId('a01'), false)
  assert.equal(isEggLineId('ax01'), true)
  assert.equal(isEggLineId('bx12'), true)
  assert.equal(isEggLineId('c16b'), true)

  assert.equal(recordEggHeard('a01', store), false)
  assert.equal(loadUnlockedEggIds(store).size, 0)

  assert.equal(recordEggHeard('ax01', store), true)
  assert.equal(recordEggHeard('ax01', store), false)
  assert.equal(recordEggHeard('bx12', store), true)
  assert.equal(recordEggHeard('c17', store), true)

  const unlocked = loadUnlockedEggIds(store)
  assert.deepEqual([...unlocked].sort(), ['ax01', 'bx12', 'c17'])
  const stats = getEggCodexStats(unlocked)
  assert.equal(stats.total, 74)
  assert.equal(stats.unlocked, 3)
  assert.equal(stats.byChapter[1].unlocked, 1)
  assert.equal(stats.byChapter[2].unlocked, 1)
  assert.equal(stats.byChapter[3].unlocked, 1)

  // Corrupted JSON and throwing storage never throw
  store.setItem(EGG_CODEX_STORAGE_KEY, '{broken')
  assert.equal(loadUnlockedEggIds(store).size, 0)
  const brokenStorage = {
    getItem() {
      throw new Error('denied')
    },
    setItem() {
      throw new Error('quota')
    },
  }
  assert.equal(loadUnlockedEggIds(brokenStorage).size, 0)
  assert.equal(recordEggHeard('ax01', brokenStorage), false)
})

test('extractEmbeddedVoiceClip parses both Vite/Rolldown voice maps and bossClips JSON', () => {
  const windSample = `const clips={"./voice/bx12.mp3":\`data:audio/mpeg;base64,AAA111==\`,"./voice/bxN07.mp3":"data:audio/mpeg;base64,BBB222=="};`
  assert.equal(extractEmbeddedVoiceClip(windSample, 'bx12'), 'data:audio/mpeg;base64,AAA111==')
  assert.equal(extractEmbeddedVoiceClip(windSample, 'bxN07'), 'data:audio/mpeg;base64,BBB222==')
  assert.equal(extractEmbeddedVoiceClip(windSample, 'bx99'), null)

  const bossSample = `window.bossClips={"c04a":"data:audio/mpeg;base64,CCC333==","c17":"data:audio/mpeg;base64,DDD444=="};`
  assert.equal(extractEmbeddedVoiceClip(bossSample, 'c04a'), 'data:audio/mpeg;base64,CCC333==')
  assert.equal(extractEmbeddedVoiceClip(bossSample, 'c17'), 'data:audio/mpeg;base64,DDD444==')
})
