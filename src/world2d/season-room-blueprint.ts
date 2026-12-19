import type { BellKind, SeasonId, SlabKind } from './season-course.ts'

/**
 * Authoring format for the room-based course. All coordinates in a room are local:
 * x runs from 0..1240 and y from 0..900; the builder places the room at a fixed world origin.
 * `portal` is optional only for the final room, which uses `terminal` instead.
 */
export interface RoomSlabSpec {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly kind?: SlabKind
  readonly visualType?: 0 | 1 | 2
  readonly label?: string
}

export interface RoomBudSpec {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly bounceVy?: number
  readonly slashBounceVy?: number
  readonly updraftLeft?: number
  readonly updraftRight?: number
  readonly updraftTopY?: number
}

export interface RoomBellSpec {
  readonly key: string
  readonly x: number
  readonly baseY: number
  readonly kind: BellKind
  readonly targetX: number
  readonly targetY: number
  readonly height?: number
  readonly speed?: number
  readonly sway?: number
  /** Fixed landing direction for a return bell, independent of the player's swing direction. */
  readonly forceDir?: -1 | 1
}

export interface RoomBarrierSpec {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface RoomIcicleSpec {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface RoomTailwindSpec {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly boostVx?: number
}

export interface RoomLeafSpec {
  readonly id: number
  readonly key: string
  readonly season: SeasonId
  readonly x: number
  readonly y: number
}

export interface RoomPortalSpec {
  readonly x: number
  readonly y: number
  /** Trigger radius around the visual portal centre. Defaults to COURSE_PORTAL_RADIUS. */
  readonly r?: number
}

export interface RoomTerminalSpec {
  readonly x: number
  readonly y: number
  readonly slab: string
}

export interface RoomSpec {
  /** e.g. "1-1" */
  readonly id: string
  /** zero-based chapter, 0..5 */
  readonly chapter: number
  /** zero-based room inside the chapter, 0..1 */
  readonly slot: 0 | 1
  readonly title: string
  /** Optional room-specific HUD hint; default is the chapter hint. */
  readonly hint?: string
  readonly entrySeason: SeasonId
  readonly entry: { readonly x: number; readonly slab: string; readonly facing?: -1 | 1 }
  /** A round portal: its visible centre and its trigger radius are the same object. */
  readonly portal?: RoomPortalSpec
  readonly terminal?: RoomTerminalSpec
  /** Ordered switches that must occur before the exit opens; the room must end in the last season. */
  readonly requiredSeasons: readonly SeasonId[]
  /** Bell keys that the canonical solution must hit before exiting. */
  readonly requiredBells: readonly string[]
  readonly slabs: readonly RoomSlabSpec[]
  readonly buds?: readonly RoomBudSpec[]
  readonly bells?: readonly RoomBellSpec[]
  readonly barriers?: readonly RoomBarrierSpec[]
  readonly icicles?: readonly RoomIcicleSpec[]
  readonly tailwinds?: readonly RoomTailwindSpec[]
  readonly leaves?: readonly RoomLeafSpec[]
}

/** Slab with a kind-derived default visual style; authors may override it. */
export function slab(
  key: string,
  x: number,
  y: number,
  w: number,
  kind: SlabKind = 'stone',
  visualType?: 0 | 1 | 2,
): RoomSlabSpec {
  const visual = visualType ?? (kind === 'stone' ? 0 : kind === 'thorns' || kind === 'water' ? 1 : 2)
  return { key, x, y, w, kind, visualType: visual, label: key }
}

export function bud(key: string, x: number, y: number, options: Partial<Omit<RoomBudSpec, 'key' | 'x' | 'y'>> = {}): RoomBudSpec {
  return {
    key,
    x,
    y,
    bounceVy: 1280,
    slashBounceVy: 1380,
    updraftLeft: x - 130,
    updraftRight: x + 230,
    updraftTopY: y - 440,
    ...options,
  }
}

export function bell(
  key: string,
  x: number,
  baseY: number,
  kind: BellKind,
  targetX: number,
  targetY: number,
  options: Partial<Omit<RoomBellSpec, 'key' | 'x' | 'baseY' | 'kind' | 'targetX' | 'targetY'>> = {},
): RoomBellSpec {
  return { key, x, baseY, kind, targetX, targetY, ...options }
}

export function barrier(key: string, x: number, y: number, w: number, h: number): RoomBarrierSpec {
  return { key, x, y, w, h }
}

export function icicle(key: string, x: number, y: number, w: number, h: number): RoomIcicleSpec {
  return { key, x, y, w, h }
}

export function tailwind(key: string, x: number, y: number, w: number, h: number, boostVx = 650): RoomTailwindSpec {
  return { key, x, y, w, h, boostVx }
}

export function leaf(id: number, key: string, season: SeasonId, x: number, y: number): RoomLeafSpec {
  return { id, key, season, x, y }
}
