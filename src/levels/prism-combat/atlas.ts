/**
 * Exact frame rectangles and visual center anchors for the cleanly extracted
 * Prism Petal Spirit (折光花灵) 8-pose RGBA sprite atlas (`prism-petal-spirit-atlas.png`).
 */

export type PrismPoseId =
  | 'front'
  | 'threeq_left'
  | 'profile'
  | 'back'
  | 'threeq_right'
  | 'hover'
  | 'charge'
  | 'shatter'

export interface PrismAtlasFrame {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ax: number
  readonly ay: number
}

export const PRISM_ATLAS_WIDTH = 1418
export const PRISM_ATLAS_HEIGHT = 910

export const PRISM_ATLAS_FRAMES: Readonly<Record<PrismPoseId, PrismAtlasFrame>> = {
  front: { x: 12, y: 17, w: 330, h: 415, ax: 163.3, ay: 195.2 },
  threeq_left: { x: 354, y: 12, w: 277, h: 426, ax: 129.2, ay: 193.7 },
  profile: { x: 643, y: 12, w: 182, h: 426, ax: 90.6, ay: 203.4 },
  back: { x: 837, y: 13, w: 321, h: 423, ax: 159.7, ay: 197.3 },
  threeq_right: { x: 1170, y: 16, w: 236, h: 418, ax: 128.0, ay: 195.2 },
  hover: { x: 12, y: 480, w: 301, h: 388, ax: 153.8, ay: 178.4 },
  charge: { x: 325, y: 513, w: 274, h: 322, ax: 147.8, ay: 151.2 },
  shatter: { x: 611, y: 450, w: 500, h: 448, ax: 228.7, ay: 188.7 },
}

export const TURNAROUND_SPIN_POSES: readonly PrismPoseId[] = [
  'front',
  'threeq_left',
  'profile',
  'back',
  'threeq_right',
]
