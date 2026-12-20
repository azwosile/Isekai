import type { Block } from '../../experiments/modern-room/living-solids.ts'
import { withRoomObstacles } from '../../experiments/modern-room/walk-space.ts'
import { ARCHIVE } from './tabletop-anchors.ts'

// Only the scenes that mount Windclock's archive furniture use these bounds.
const { minX, maxX, minZ, maxZ } = ARCHIVE.cabinet
export const ARCHIVE_CABINET_BLOCK: Block = [minX, maxX, minZ, maxZ, ARCHIVE.top]
export const ARCHIVE_WALK_SOLIDS = withRoomObstacles(ARCHIVE_CABINET_BLOCK)
