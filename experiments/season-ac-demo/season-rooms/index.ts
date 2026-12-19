import type { RoomSpec } from '../season-room-blueprint.ts'
import { CH1_ROOMS } from './ch1.ts'
import { CH2_ROOMS } from './ch2.ts'
import { CH3_ROOMS } from './ch3.ts'
import { CH4_ROOMS } from './ch4.ts'
import { CH5_ROOMS } from './ch5.ts'
import { CH6_ROOMS } from './ch6.ts'

/** The single, ordered corridor of rooms. No route branches are authored here. */
export const ROOM_SPECS: readonly RoomSpec[] = [
  ...CH1_ROOMS,
  ...CH2_ROOMS,
  ...CH3_ROOMS,
  ...CH4_ROOMS,
  ...CH5_ROOMS,
  ...CH6_ROOMS,
]
