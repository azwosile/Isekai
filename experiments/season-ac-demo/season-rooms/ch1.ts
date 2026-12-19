import type { RoomSpec } from '../season-room-blueprint.ts'
import { bell, bud, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 1 — 冰河与花风 (winter → spring).
 * Two one-way, single-screen rooms. Both go up ~490px and end on a high ledge:
 * 1-1 climbs to the top-right, 1-2 rings a vine bell back to the top-left.
 * Each room is 4 slabs / 1 required vine bell / 1 spring bud; no optional platforms.
 */
export const CH1_ROOMS: readonly RoomSpec[] = [
  {
    id: '1-1',
    chapter: 0,
    slot: 0,
    title: '霜溪花阶',
    entrySeason: 'winter',
    entry: { x: 120, slab: '霜岸', facing: 1 },
    exit: { x: 1010, y: 110, w: 160, h: 150 },
    requiredSeasons: ['spring'],
    requiredBells: ['回春藤铃'],
    slabs: [
      // entry bank → 520px frozen stream (too wide to jump+dash: winter only) → blossom bank → high step
      slab('霜岸', 40, 740, 220),
      slab('冻溪', 280, 740, 520, 'water'),
      slab('花岸', 820, 740, 240),
      slab('花阶', 950, 250, 240),
    ],
    buds: [bud('迎春花信', 980, 740)],
    bells: [
      // Sits above the blossom bank: only the spring bud bounce (or a jump) reaches it.
      // y≈650 hit → rise 440 → auto-aimed landing at x=1080 on 花阶 (y=250).
      bell('回春藤铃', 1000, 520, 'vine', 1080, 250, { height: 350, speed: 200 }),
    ],
    leaves: [leaf(0, '春叶·霜溪', 'spring', 1080, 225)],
  },
  {
    id: '1-2',
    chapter: 0,
    slot: 1,
    title: '回风花崖',
    entrySeason: 'winter',
    entry: { x: 110, slab: '雪岸', facing: 1 },
    exit: { x: 70, y: 110, w: 230, h: 160 },
    requiredSeasons: ['spring'],
    requiredBells: ['回风藤铃'],
    slabs: [
      // 520px snow-thorn slope (winter only) → blossom cliff → the top-left return ledge.
      slab('雪岸', 40, 740, 200),
      slab('雪棘坡', 260, 740, 520, 'thorns'),
      slab('花崖', 800, 740, 220),
      slab('回风台', 40, 250, 300),
    ],
    buds: [bud('回风花信', 930, 740)],
    bells: [
      // High vine bell, out of reach from the ground (y=740): the spring bud bounce carries
      // the player up to it. Holding ← rings it back to the top-left ledge (x≈180-220).
      bell('回风藤铃', 1000, 480, 'vine', 1200, 250, { height: 440, speed: 1104 }),
    ],
  },
]
