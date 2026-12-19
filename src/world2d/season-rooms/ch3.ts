import type { RoomSpec } from '../season-room-blueprint.ts'
import { barrier, bell, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 3 — snow-thorn slide → airborne summer melt / thermal chime → spring vine return,
 * with a mandatory Autumn bell as the new link in each room (3 bells, all four seasons).
 *
 * Both rooms are a single authored chain with no forks:
 *   3-1 (3 slabs): entry stone → Winter slide on thorns → leap + mid-air Summer melt of the
 *        ice gate → 热铃 (thermal) → air-switch Autumn → 秋铃 (struck left) → air-switch
 *        Spring → 藤铃 (struck left) → 藤铃高台 → portal. No intermediate landing platforms:
 *        the three rings are a single air chain.
 *   3-2 (4 slabs): entry stone → Winter slide on thorns → leap + mid-air Summer melt of the
 *        ice gate → 热铃 → 热铃台 → 藤铃 (spring vine, struck left) → mid-air 秋铃 →
 *        藤铃高台 → portal.
 *
 * Every bell is required. 3-1 now has only the start floor and the top portal ledge; its
 * speed comes from a three-bell air chain rather than walking on intermediate stones.
 * 3-2 retains its landing stones: its vine arc alone lands short of the top stone.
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
// The portal floats above the top stone (y=192); its round trigger is the visible object.
// The exit gate also requires the ordered winter→summer→autumn→spring contract.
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
  {
    id: '3-2',
    chapter: 2,
    slot: 1,
    title: '冰障回春',
    // enters in Spring (3-1 ends on its Spring vine); the room's whole arc is a loop back to Spring
    entrySeason: 'spring',
    entry: { x: 100, slab: '棘前石', facing: 1 },
    // the Spring vine now hands over to a mid-air Autumn bell; its arc lands on the top
// Round portal over the stone around x 300 (stone top y=250), never an invisible rectangle.
    portal: { x: 200, y: 255 },
    requiredSeasons: ['winter', 'summer', 'spring', 'autumn'],
    requiredBells: ['热铃', '藤铃', '秋铃'],
    slabs: [
      slab('棘前石', 40, 780, 120),
      slab('雪棘脊', 160, 780, 420, 'thorns'),
      slab('热铃台', 920, 520, 260),
      slab('藤铃高台', 40, 250, 300),
    ],
    // 250px tall ice gate on the leap arc: Winter/Spring/Autumn collide, Summer melts it.
    // The only way past is to jump off the thorns and switch Summer in the air.
    barriers: [barrier('冰障', 650, 530, 36, 250)],
    bells: [
      // apex = 690 - 310 = 380; from the thorns jump the bell is struck around (780, 620)
      bell('热铃', 860, 690, 'thermal', 1050, 520, { height: 310, speed: 540 }),
      // apex = 320 - 160 = 160. A single leftward vine flight lands at x~604 (short of the
      // top stone 40..340 and out of jump range from 热铃台); the mid-air Autumn bell is
      // in range at x~640 and its clamped 165 rise carries the player to x~299.
      bell('藤铃', 880, 320, 'vine', 620, 250, { height: 160, speed: 540 }),
      bell('秋铃', 640, 360, 'autumn', 299, 250, { height: 200, speed: 540 }),
    ],
  },
]
