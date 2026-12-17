import type { EventOf } from './events.ts'

export type DefaultWorld = 'reality_3d' | 'world_2d' | 'world_3d'
export type Data =
  | string
  | number
  | boolean
  | null
  | readonly Data[]
  | { readonly [key: string]: Data }
export type Position = readonly [x: number, y: number, z?: number]
export interface PlayerSnapshot {
  readonly position: Position
  readonly facing: number
  readonly safeSpawnPoint?: Position
}
export interface Item<W extends string = DefaultWorld> {
  readonly id: string
  readonly name: string
  readonly origin: W
  readonly usableIn?: readonly W[]
  readonly meta?: Data
}
export interface Transition<W extends string> {
  readonly id: number
  readonly from: W
  readonly to: W
  readonly medium: string
}
export interface DimensionState<W extends string = DefaultWorld> {
  readonly activeDimension: W
  readonly pending: Transition<W> | null
  readonly snapshots: Readonly<Partial<Record<W, PlayerSnapshot>>>
  readonly inventory: readonly Item<W>[]
  readonly worldFlags: Readonly<Record<string, Data>>
  readonly sharedEntities: Readonly<
    Record<
      string,
      { readonly hp: number; readonly shieldBroken?: boolean; readonly defeated?: boolean }
    >
  >
  readonly progress: {
    readonly level: string
    readonly step: string
    readonly goals: readonly string[]
  }
  readonly muted: boolean
}

export type GameplayEvents<W extends string = DefaultWorld> = {
  PLAYER_SAVED: { world: W; snapshot: PlayerSnapshot }
  ITEM_ACQUIRED: { item: Item<W> }
  ITEM_USED: { itemId: string; source: W }
  FLAG_CHANGED: { key: string; value: Data; source: W; target?: W }
  COMBAT_UPDATED: {
    source: W
    entityId: string
    state: DimensionState<W>['sharedEntities'][string]
  }
  STORY_TRIGGERED: { source: W; cue: string; data?: Data }
  PROGRESS_CHANGED: { progress: DimensionState<W>['progress'] }
  AUDIO_MUTED: { muted: boolean }
  RESET: Record<never, never>
}

export type GameplayEvent<W extends string = DefaultWorld> = EventOf<GameplayEvents<W>>
export type LifecycleEvent<W extends string = DefaultWorld> = EventOf<{
  DIMENSION_SWITCH_REQUESTED: Transition<W>
  DIMENSION_SWITCH_COMPLETED: Transition<W>
  DIMENSION_SWITCH_CANCELLED: Transition<W>
}>
export type CrossDimEvent<W extends string = DefaultWorld> = GameplayEvent<W> | LifecycleEvent<W>
export type ExtensionEvent = { readonly type: `${string}:${string}` }
