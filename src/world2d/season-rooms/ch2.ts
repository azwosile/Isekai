import type { RoomSpec } from '../season-room-blueprint.ts'
import { barrier, bell, leaf, slab, tailwind } from '../season-room-blueprint.ts'

/**
 * Chapter 2 — 荷池融闸与秋风回廊 (summer → autumn).
 * Two one-way, single-screen rooms. Both go up ~490px: 2-1 climbs with two bells
 * (summer thermal → autumn bell), chains the second autumn bell midair, then air-dashes
 * left back to the top-left ledge; 2-2 jumps from 金台 into a mandatory autumn tailwind stream to reach the
 * far-right autumn bell mid-air, which rings back to the top-left ledge.
 * 2-1 is 3 slabs, 2-2 is 3 slabs (chapter total 6; whole map 42).
 */
export const CH2_ROOMS: readonly RoomSpec[] = [
  {
    id: '2-1',
    chapter: 1,
    slot: 0,
    title: '荷台回秋',
    hint: '金风秋铃升空后回打回秋铃，再向左空中冲刺落回左上平台。',
    entrySeason: 'summer',
    entry: { x: 110, slab: '荷岸', facing: 1 },
    portal: { x: 125, y: 190 },
    requiredSeasons: ['autumn'],
    requiredBells: ['渡夏热铃', '金风秋铃', '回秋铃'],
    slabs: [
      slab('荷岸', 40, 740, 260),
      slab('荷台', 560, 520, 300),
      slab('归秋台', 40, 250, 300),
    ],
    barriers: [
      // Ice gate left of the summer entry: only summer melts it; it is too tall to jump.
      barrier('融夏冰闸', 200, 460, 36, 290),
    ],
    bells: [
      // Rings from 荷岸 (y=740) in summer: rise 465 → auto-aimed landing at x≈700 on 荷台 (y=520).
      bell('渡夏热铃', 380, 560, 'thermal', 700, 520, { height: 300, speed: 540 }),
      // From 荷台 (y=520) in autumn: rises 390 up-right into the central air.
      // There is deliberately no right landing: the next tick must ring 回秋铃 in midair.
      bell('金风秋铃', 720, 440, 'autumn', 1060, 250, { height: 310, speed: 540 }),
      // Hit with ← during the golden-bell arc: an extra midair left wind-jump; a timed
      // left air-dash (28 ticks later) corrects the return and lands on 归秋台.
      bell('回秋铃', 760, 200, 'autumn', 1150, 250, { height: 250, speed: 930 }),
    ],
    leaves: [leaf(1, '夏叶·荷台', 'summer', 760, 480)],
  },
  {
    id: '2-2',
    chapter: 1,
    slot: 1,
    title: '金叶回廊',
    entrySeason: 'summer',
    entry: { x: 110, slab: '夏岸', facing: 1 },
    portal: { x: 185, y: 190 },
    requiredSeasons: ['autumn'],
    requiredBells: ['渡夏热铃', '回旋秋铃'],
    slabs: [
      // 夏岸 → summer thermal → 金台 (y=520) → autumn wind stream to the far-right bell
      // → top-left 回风台 (y=250).  There is no landing platform in the wind stream: the
      // autumn bell (1235) is far outside every no-wind jump/jump+dash reach from 金台.
      slab('夏岸', 40, 740, 240),
      slab('金台', 300, 520, 110),
      slab('回风台', 40, 250, 300),
    ],
    tailwinds: [
      // Autumn-only rightward wind across 440..1240.  Jumping from 金台 into the wind is
      // the only way to get near 回旋秋铃 (x=1235); no-wind jump/dash stay far short.
      tailwind('回廊秋风', 440, 300, 800, 340, 960),
    ],
    bells: [
      // From 夏岸 in summer: rise 465, short speed-200 impulse → landing x≈373 on 金台.
      bell('渡夏热铃', 350, 560, 'thermal', 360, 520, { height: 285, speed: 200 }),
      // Mid-air at the far right edge of the wind stream (x=1235): every no-wind
      // jump/jump+dash stays outside its ellipse.  This return bell always throws LEFT
      // (forceDir) so a right-facing or neutral swing cannot launch the player out of bounds.
      bell('回旋秋铃', 1235, 550, 'autumn', 1235, 550, { height: 390, speed: 1350, forceDir: -1 }),
    ],
  },
]
