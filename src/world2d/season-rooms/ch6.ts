import type { RoomSpec } from '../season-room-blueprint.ts'
import { bell, bud, icicle, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 6 — 「四时井」终章：冬铃 → 春苞 → 空中夏融冰锥 → 切秋落秋叶。
 * 6-1 是四时协奏的下井，秋叶顶右侧的圆传送门送入 6-2；
 * 6-2 是最后房间：同一段四时连段后，在冰锥之后切秋、空中击「秋铃」直接弹上顶部中央的 stone 终台
 * （无 portal，terminal 指向顶部打印终台）。秋铃高悬在 170，跳跃/冲刺都够不到，只有春苞弧线切秋后才进得了范围。
 * 旧叶 5（冬）放在 6-2 春苞弧线的主路上（x≈904 处已被拾取，不依赖秋叶台）。
 */
export const CH6_ROOMS: readonly RoomSpec[] = [
  {
    id: '6-1',
    chapter: 5,
    slot: 0,
    title: '四时井·下',
    hint: '按 4 切冬击冬铃上春苞台，按 1 切春踩花苞弹起；空中切夏融冰锥，再切秋落在秋叶上走进右侧圆门。',
    entrySeason: 'winter',
    entry: { x: 140, slab: '霜铃台', facing: 1 },
    portal: { x: 1160, y: 322 },
    requiredSeasons: ['spring', 'summer', 'autumn'],
    requiredBells: ['冬铃'],
    slabs: [
      slab('霜铃台', 60, 760, 300),
      slab('春苞台', 480, 540, 340),
      slab('秋叶顶', 940, 320, 300, 'autumn-leaf'),
    ],
    bells: [bell('冬铃', 310, 760, 'winter', 650, 540, { height: 465 })],
    buds: [bud('春苞', 740, 540)],
    icicles: [icicle('落霜', 840, 140, 80, 200)],
  },
  {
    id: '6-2',
    chapter: 5,
    slot: 1,
    title: '四时协奏顶',
    hint: '按 4 切冬击冬铃上春苞台，按 1 切春踩花苞弹起；空中切夏融冰锥，再切秋击高处秋铃飞向打印终台。',
    entrySeason: 'winter',
    entry: { x: 140, slab: '霜铃台', facing: 1 },
    terminal: { x: 620, y: 300, slab: '终台' },
    requiredSeasons: ['spring', 'summer', 'autumn'],
    requiredBells: ['冬铃', '秋铃'],
    slabs: [
      slab('霜铃台', 60, 790, 300),
      slab('春苞台', 480, 590, 340),
      slab('终台', 420, 300, 400),
    ],
    // 秋铃：高悬在 y=170。春苞弧线在 x≈950 处脚 y≈352，切秋后 y/距离都在锁定椭圆内；
    // 从 春苞台(590) 起跳的最高点脚 y≈408（精控），此处 dy≈-193，超出 174 的锁定半径，
    // 所以无法靠冲刺跳提前击铃；必须走完 春→夏融锥→秋 的完整连段。
    bells: [
      bell('冬铃', 310, 790, 'winter', 650, 590, { height: 465 }),
      bell('秋铃', 1020, 170, 'autumn', 1020, 300, { height: 90 }),
    ],
    buds: [bud('春苞', 740, 590)],
    // Low, narrow icicle at x=820..870: the spring-bud arc passes through it at foot y≈353..327,
    // so 夏 is strictly required before the 秋铃 can be reached.  After switching autumn at x≥950
    // the player is already past its hazard band (x-14 ≥ 936 > 870).
    icicles: [icicle('落霜', 820, 290, 50, 90)],
    // On the spring-bud arc (chest height ≈326 around x≈904), i.e. on the unique main path.
    leaves: [leaf(5, '冬叶·六章', 'winter', 960, 326)],
  },
]
