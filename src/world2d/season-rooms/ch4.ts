import type { RoomSpec } from '../season-room-blueprint.ts'
import { bell, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 4 — the single remaining room 4-1.
 *
 *   entry low stone → Autumn bell → mid stone → Winter bell → crumbling leaf (switch back
 *   to Autumn in the air to make the leaf solid, then jump before its 0.55s crumble)
 *   → jump arc reaches the high-left round portal.
 *
 * The old "jump straight onto the first crumbling leaf" bypass is gone: the low stone is
 * 200px below the mid stone and the leaf is another 200px above the mid stone, so no
 * jump and no air-dash can reach it before the chimes lift you. Every bell sits at the
 * far end of its room from the previous landing, so a jump+air-dash from the entry can
 * never reach the Winter bell in mid-air (which would skip the Autumn bell). The leaf sits
 * 200px above the mid stone; it breaks after 0.55s. The portal circle is the trigger and
 * stays padlocked until both ordered seasons and both bells are complete.
 */

export const CH4_ROOMS: readonly RoomSpec[] = [
  {
    id: '4-1',
    chapter: 3,
    slot: 0,
    title: '钟腰脆叶',
    hint: '按 3 切秋击铃上钟腰，按 4 切冬向左击铃；空中切回秋落在脆叶上，踩上立刻向左侧圆门跳。',
    entrySeason: 'autumn',
    entry: { x: 150, slab: '钟口低台', facing: 1 },
    // Round portal in the upper-left, reached by the jump off the crumbling leaf.
    portal: { x: 210, y: 332 },
    requiredSeasons: ['winter', 'autumn'],
    requiredBells: ['秋铃', '冬铃'],
    slabs: [
      slab('钟口低台', 40, 780, 200),
      slab('钟腰', 760, 580, 240),
      slab('脆叶一', 430, 380, 250, 'crumbling'),
    ],
    bells: [
      // entry-left → Autumn bell lifts up-right; apex = 700 - 300 = 400, right strike
      // (target 880) clamps at 777.6 px/s and lands ~x 790 on 钟腰.
      bell('秋铃', 290, 700, 'autumn', 880, 580, { height: 300, speed: 540 }),
      // struck left from 钟腰 (x>=760): apex = 560 - 260 = 300, lands ~x 435-675 on 脆叶一.
      bell('冬铃', 900, 560, 'winter', 460, 380, { height: 260, speed: 540 }),
    ],
    leaves: [leaf(3, '冬叶', 'winter', 238, 178)],
  },
]
