import type { RoomSpec } from '../season-room-blueprint.ts'
import { barrier, bell, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 3 — snow-thorn slide → airborne summer melt / thermal chime → spring vine return,
 * with a mandatory Autumn bell as the new link in each room (3 bells, all four seasons).
 *
 * Both rooms are a single authored chain with no forks:
 *   3-1 (5 slabs): entry stone → Winter slide on thorns → leap + mid-air Summer melt of the
 *        ice gate → 热铃 (thermal) → 融铃中台 → 秋铃 (autumn, struck left) → 秋叶台 →
 *        藤铃 (spring vine, struck left) → 藤铃高台 → exit.
 *   3-2 (4 slabs): entry stone → Winter slide on thorns → leap + mid-air Summer melt of the
 *        ice gate → 热铃 → 热铃台 → 藤铃 (spring vine, struck left) → mid-air 秋铃 →
 *        藤铃高台 → exit.
 *
 * Every bell is required and every layer is height-gated (>182px, so no jump + air-dash
 * can climb it): 3-1's tiers are 780 → 584 → 388 → 192; 3-2's are 780 → 520 → 250.
 * The extra bell arcs are what carry the required time: the Autumn bell cannot be rung
 * from the thorns jump (dy is outside the hit ellipse for both movement styles), and on
 * 3-2 the vine arc alone lands short of the top stone (verified with air-dash sweeps).
 */

export const CH3_ROOMS: readonly RoomSpec[] = [
  {
    id: '3-1',
    chapter: 2,
    slot: 0,
    title: '雪棘融铃',
    entrySeason: 'autumn',
    entry: { x: 110, slab: '坡脚石', facing: 1 },
    // tight band above the top stone (y=192); the mid2 jump tops out at y=201.9, so it
    // cannot trigger the exit or land on the top stone without the Spring vine.
    exit: { x: 180, y: 182, w: 200, h: 12 },
    requiredSeasons: ['winter', 'summer', 'autumn', 'spring'],
    requiredBells: ['热铃', '秋铃', '藤铃'],
    slabs: [
      slab('坡脚石', 40, 780, 140),
      slab('雪棘坡', 180, 780, 420, 'thorns'),
      slab('融铃中台', 880, 584, 300),
      slab('秋叶台', 440, 388, 320),
      slab('藤铃高台', 140, 192, 340),
    ],
    bells: [
      // apex = 720 - 300 = 420; from the thorns jump (p.y~600) right strike lands ~x 1140
      // on 融铃中台 (880..1180) — a 170px walk back left follows before the Autumn bell.
      bell('热铃', 840, 720, 'thermal', 1140, 584, { height: 300, speed: 540 }),
      // apex = 369 - 130 = 239. Struck from 融铃中台 (y=584): rise 345, lands ~x 548 on
      // 秋叶台. It is out of the hit ellipse from the thorns jump (style1 apex p.y=593.9
      // → dy=-178.9), so it cannot be rung before the thermal bell.
      bell('秋铃', 900, 369, 'autumn', 548, 388, { height: 130, speed: 540 }),
      // apex = 300 - 200 = 100; from 秋叶台's right half (x>=700, holding left) → lands
      // ~x 361 inside the exit band on the top stone.
      bell('藤铃', 800, 300, 'vine', 361, 192, { height: 200, speed: 540 }),
    ],
    // Ice gate on the leap arc (top y=530, base y=780): a Winter slide-jump / low air-dash
    // is blocked at x~764; Summer melts it. The later Autumn arc (y~300-408 at x 800-864)
    // passes above its top, so the gate never interferes with the two later bells.
    barriers: [barrier('冰障', 780, 530, 36, 250)],
    leaves: [leaf(2, '秋叶', 'autumn', 900, 390)],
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
    // stone around x 300, inside this band (y 180..330; the stone top is y=250)
    exit: { x: 70, y: 180, w: 260, h: 150 },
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
