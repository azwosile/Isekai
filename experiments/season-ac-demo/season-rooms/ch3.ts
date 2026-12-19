import type { RoomSpec } from '../season-room-blueprint.ts'
import { barrier, bell, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 3 — the single remaining room 3-1, a direct three-bell air chain.
 *
 *   坡脚石 → Winter slide on thorns → leap + mid-air Summer melt of the ice gate →
 *   热铃 (thermal) → switch Autumn and hit 秋铃 left in the air → switch Spring and hit
 *   藤铃 left in the air → 藤铃高台 → portal.
 *
 * There are only 3 slabs: the start floor and the top portal ledge. The removed middle
 * and rightmost landing stones are intentionally gone; the three rings must be chained
 * without a landing. Every bell is required and the portal opens only after the ordered
 * winter→summer→autumn→spring sequence and all three bell hits.
 */

export const CH3_ROOMS: readonly RoomSpec[] = [
  {
    id: '3-1',
    chapter: 2,
    slot: 0,
    title: '雪棘融铃',
    hint: '冬季滑过雪棘，空中切夏融冰击热铃；再切秋击秋铃、切春击藤铃，三次连击直达归台。',
    entrySeason: 'autumn',
    entry: { x: 110, slab: '坡脚石', facing: 1 },
    // The round portal floats above the top stone, and the exit gate requires the ordered
    // winter→summer→autumn→spring contract.
    portal: { x: 280, y: 188 },
    requiredSeasons: ['winter', 'summer', 'autumn', 'spring'],
    requiredBells: ['热铃', '秋铃', '藤铃'],
    slabs: [
      slab('坡脚石', 40, 780, 140),
      slab('雪棘坡', 180, 780, 420, 'thorns'),
      slab('藤铃高台', 140, 192, 340),
    ],
    bells: [
      // Hit from the thorns jump: rise 300 and carry up-right into the central air.
      // There is no landing stone in between: switch Autumn and ring the next bell midair.
      bell('热铃', 840, 720, 'thermal', 1140, 584, { height: 300, speed: 540 }),
      // Caught midair on the thermal arc with ←; its own arc keeps rising left into vine range.
      bell('秋铃', 900, 369, 'autumn', 548, 388, { height: 130, speed: 540 }),
      // Caught in the air with ←, then the vine arc + left drift reaches the top portal ledge.
      bell('藤铃', 800, 300, 'vine', 361, 192, { height: 200, speed: 540 }),
    ],
    // Ice gate on the leap arc (top y=530, base y=780): a Winter slide-jump / low air-dash
    // is blocked at x~764; Summer melts it. The later Autumn arc (y~300-408 at x 800-864)
    // passes above its top, so the gate never interferes with the two later bells.
    barriers: [barrier('冰障', 780, 530, 36, 250)],
    // On the new thermal→autumn midair arc (both styles pass through x≈784..788, body y≈432..450).
    leaves: [leaf(2, '秋叶', 'autumn', 790, 440)],
  },
]
