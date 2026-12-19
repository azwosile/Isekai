import type { RoomSpec } from '../season-room-blueprint.ts'
import { barrier, bell, icicle, leaf, slab, tailwind } from '../season-room-blueprint.ts'

/**
 * Chapter 2 — 荷池融闸与秋风回廊 (summer → autumn).
 * Two one-way, single-screen rooms. Both go up ~490px: 2-1 climbs to the top-right with
 * two bells (summer thermal → autumn bell), then rings a third autumn bell back to the
 * top-left ledge; 2-2 jumps from 金台 into a mandatory autumn tailwind stream to reach the
 * far-right autumn bell mid-air, which rings back to the top-left ledge.
 * 2-1 is 4 slabs, 2-2 is 3 slabs (chapter total 7; whole map 46).
 */
export const CH2_ROOMS: readonly RoomSpec[] = [
  {
    id: '2-1',
    chapter: 1,
    slot: 0,
    title: '荷台回秋',
    entrySeason: 'summer',
    entry: { x: 110, slab: '荷岸', facing: 1 },
    exit: { x: 70, y: 110, w: 110, h: 160 },
    requiredSeasons: ['autumn'],
    requiredBells: ['渡夏热铃', '金风秋铃', '回秋铃'],
    slabs: [
      slab('荷岸', 40, 740, 260),
      slab('荷台', 560, 520, 300),
      slab('秋台', 920, 250, 260),
      slab('归秋台', 40, 250, 300),
    ],
    barriers: [
      // Ice gate left of the summer entry: only summer melts it; it is too tall to jump.
      barrier('融夏冰闸', 200, 460, 36, 290),
    ],
    bells: [
      // Rings from 荷岸 (y=740) in summer: rise 465 → auto-aimed landing at x≈700 on 荷台 (y=520).
      bell('渡夏热铃', 380, 560, 'thermal', 700, 520, { height: 300, speed: 540 }),
      // From 荷台 (y=520) in autumn: rise 390 → landing x≈1056 on 秋台 (y=250).
      bell('金风秋铃', 720, 440, 'autumn', 1060, 250, { height: 310, speed: 540 }),
      // From 秋台 (y=250) walk left to x≤924 and ring it with ← (hit at x≈917): rise 300 →
      // apex ≈ -51 → 0.86s return flight lands at x≈183 on 归秋台 (y=250), then walk into the exit.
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
    exit: { x: 70, y: 110, w: 230, h: 160 },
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
    icicles: [
      // Thin "late-autumn rime" strip just right of 金台: its lower hazard band
      // (y 500..600, x 426..534) catches anyone who walks off / coyote-jumps from the
      // edge, while the canonical jump from x≈395 passes above it (y≤458 there).
      icicle('回廊垂冰', 440, 488, 80, 38),
    ],
    bells: [
      // From 夏岸 in summer: rise 465, short speed-200 impulse → landing x≈373 on 金台.
      bell('渡夏热铃', 350, 560, 'thermal', 360, 520, { height: 285, speed: 200 }),
      // Mid-air at the far right edge of the wind stream (x=1235): every no-wind
      // jump/jump+dash stays outside its ellipse.  Ring it with ← at y≈550-602 → rise 390
      // → ~0.73s flight lands at x≈285-305 on 回风台, then walk into the exit.
      bell('回旋秋铃', 1235, 550, 'autumn', 1235, 550, { height: 390, speed: 1350 }),
    ],
  },
]
