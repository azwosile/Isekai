import type { SeasonId } from '../world2d/season-course.ts'

export const CHAPTER1_HANDOFF_KEY = 'isekai:chapter1-handoff:v1'
const VALID_SEASONS: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter']

export interface Chapter1HandoffPayload {
  readonly version: 1
  readonly fromChapter: 'chapter1'
  readonly completedAt: number
  readonly clearedRooms: number
  readonly roomCount: number
  readonly savedLeaves?: boolean
  readonly leaves: number
  readonly chimes: number
  readonly lastSeason: SeasonId
  readonly carryRemote: true
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, Math.round(n)))
}

function parseSeason(value: unknown, fallback: SeasonId = 'summer'): SeasonId {
  return typeof value === 'string' && (VALID_SEASONS as readonly string[]).includes(value)
    ? (value as SeasonId)
    : fallback
}

export function normalizeChapter1Handoff(raw: Partial<Chapter1HandoffPayload> | null | undefined): Chapter1HandoffPayload | null {
  if (!raw || raw.fromChapter !== 'chapter1') return null
  const roomCount = clampInt(raw.roomCount, 1, 20, 8)
  return {
    version: 1,
    fromChapter: 'chapter1',
    completedAt: clampInt(raw.completedAt, 0, 9_999_999_999_999, Date.now()),
    clearedRooms: clampInt(raw.clearedRooms, 0, roomCount, roomCount),
    roomCount,
    ...(raw.savedLeaves && raw.leaves === 6 ? { savedLeaves: true } : {}),
    leaves: clampInt(raw.leaves, 0, 6, 0),
    chimes: clampInt(raw.chimes, 0, 999, 0),
    lastSeason: parseSeason(raw.lastSeason, 'summer'),
    carryRemote: true,
  }
}

export function buildLevel2HandoffUrl(baseHref: string, payload: Chapter1HandoffPayload): string {
  const params = new URLSearchParams()
  params.set('from', 'ch1')
  params.set('rooms', `${payload.clearedRooms}/${payload.roomCount}`)
  if (payload.savedLeaves) params.set('savedLeaves', '1')
  params.set('leaves', String(payload.leaves))
  params.set('chimes', String(payload.chimes))
  params.set('season', payload.lastSeason)
  const sep = baseHref.includes('?') ? '&' : '?'
  return `${baseHref}${sep}${params.toString()}`
}

export function parseChapter1HandoffFromSearch(search: string): Chapter1HandoffPayload | null {
  const params = new URLSearchParams(search)
  if (params.get('from') !== 'ch1') return null
  const roomParts = (params.get('rooms') ?? '8/8').split('/')
  return normalizeChapter1Handoff({
    version: 1,
    fromChapter: 'chapter1',
    completedAt: Date.now(),
    clearedRooms: Number(roomParts[0] ?? 8),
    roomCount: Number(roomParts[1] ?? 8),
    savedLeaves: params.get('savedLeaves') === '1',
    leaves: Number(params.get('leaves') ?? 0),
    chimes: Number(params.get('chimes') ?? 0),
    lastSeason: parseSeason(params.get('season'), 'summer'),
    carryRemote: true,
  })
}

export function saveChapter1Handoff(payload: Chapter1HandoffPayload, storage?: Pick<Storage, 'setItem'> | null): void {
  const normalized = normalizeChapter1Handoff(payload)
  if (!normalized) return
  const target = storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : null)
  try {
    target?.setItem(CHAPTER1_HANDOFF_KEY, JSON.stringify(normalized))
  } catch {
    // Ignore storage quota or sandboxed file:// restrictions; URL query still carries handoff.
  }
}

export function readChapter1Handoff(
  search = typeof location !== 'undefined' ? location.search : '',
  storage?: Pick<Storage, 'getItem'> | null,
): Chapter1HandoffPayload | null {
  const fromUrl = parseChapter1HandoffFromSearch(search)
  if (fromUrl) return fromUrl
  const target = storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : null)
  try {
    const raw = target?.getItem(CHAPTER1_HANDOFF_KEY)
    if (!raw) return null
    return normalizeChapter1Handoff(JSON.parse(raw) as Partial<Chapter1HandoffPayload>)
  } catch {
    return null
  }
}

export function clearChapter1Handoff(storage?: Pick<Storage, 'removeItem'> | null): void {
  const target = storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : null)
  try {
    target?.removeItem(CHAPTER1_HANDOFF_KEY)
  } catch {
    // Ignore storage restriction errors.
  }
}
