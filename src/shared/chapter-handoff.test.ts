import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildLevel2HandoffUrl,
  clearChapter1Handoff,
  parseChapter1HandoffFromSearch,
  readChapter1Handoff,
  saveChapter1Handoff,
  type Chapter1HandoffPayload,
} from './chapter-handoff.ts'

test('chapter-handoff · roundtrips via URL query and sessionStorage with safe clamping', () => {
  const mem = new Map<string, string>()
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v) },
    removeItem: (k: string) => { mem.delete(k) },
  }

  const payload: Chapter1HandoffPayload = {
    version: 1,
    fromChapter: 'chapter1',
    completedAt: 1734590000000,
    clearedRooms: 8,
    roomCount: 8,
    leaves: 6,
    savedLeaves: true,
    chimes: 24,
    lastSeason: 'winter',
    carryRemote: true,
  }

  saveChapter1Handoff(payload, storage)
  const fromStorage = readChapter1Handoff('', storage)
  assert.ok(fromStorage)
  assert.equal(fromStorage.leaves, 6)
  assert.equal(fromStorage.savedLeaves, true)
  assert.equal(fromStorage.chimes, 24)
  assert.equal(fromStorage.lastSeason, 'winter')
  assert.equal(fromStorage.carryRemote, true)

  const url = buildLevel2HandoffUrl('./level2.html', payload)
  const query = url.slice(url.indexOf('?'))
  const fromQuery = parseChapter1HandoffFromSearch(query)
  assert.ok(fromQuery)
  assert.equal(fromQuery.clearedRooms, 8)
  assert.equal(fromQuery.roomCount, 8)
  assert.equal(fromQuery.leaves, 6)
  assert.equal(fromQuery.savedLeaves, true)
  assert.equal(parseChapter1HandoffFromSearch('?from=ch1&leaves=5&savedLeaves=1')?.savedLeaves, undefined)
  assert.equal(fromQuery.lastSeason, 'winter')

  clearChapter1Handoff(storage)
  assert.equal(readChapter1Handoff('', storage), null)
  assert.equal(parseChapter1HandoffFromSearch('?from=unknown&leaves=99'), null)
})
