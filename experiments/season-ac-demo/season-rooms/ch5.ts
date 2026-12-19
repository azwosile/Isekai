import type { RoomSpec } from '../season-room-blueprint.ts'
import { bell, bud, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 5 — 「双影塔」回廊：一房一塔，一阶一季。
 * 5-1 春苞 → 夏热铃 → 再春苞 三叠上塔（出口在左上）；5-2 夏热铃起手 → 春苞接力 → 夏荷落台。
 * 旧叶 4（冬）放在 5-1 的唯一主路上。
 * 每间只有一条向上阶梯，没有分岔；铃必须命中才能到达下一层，所有落点都不在顶部 HUD 带内。
 */
export const CH5_ROOMS: readonly RoomSpec[] = [
  {
    id: '5-1',
    chapter: 4,
    slot: 0,
    title: '春铃三叠',
    entrySeason: 'spring',
    entry: { x: 140, slab: '春芽台', facing: 1 },
    // 春苞顶左端的圆传送门：落回顶台后向左走进圆内才触发；不再有矩形出口判定。
    portal: { x: 340, y: 182 },
    requiredSeasons: ['summer', 'spring'],
    requiredBells: ['热铃'],
    slabs: [
      slab('春芽台', 60, 770, 300),
      slab('花风台', 520, 560, 340),
      slab('热铃顶', 900, 370, 320),
      slab('春苞顶', 300, 180, 360),
    ],
    buds: [
      bud('春苞', 290, 770),
      // 回春苞向左弹：气流区改到左侧，和回收方向对称。
      bud('回春苞', 900, 370, { updraftLeft: 670, updraftRight: 1030 }),
    ],
    // 热铃只给 360 的抬升（apex ≈ 208），低于 春苞顶(180) 70px：切夏热铃的弧线够不到顶台，
    // 因此必须落回 热铃顶 再切春、踩回春苞向左弹到 春苞顶；跳高 181.5 < 190 层差也跳不上去。
    bells: [bell('热铃', 800, 560, 'thermal', 1050, 370, { height: 360 })],
    leaves: [leaf(4, '冬叶·五章', 'winter', 485, 433)],
  },
  {
    id: '5-2',
    chapter: 4,
    slot: 1,
    title: '热铃落荷',
    entrySeason: 'summer',
    entry: { x: 140, slab: '晴澜台', facing: 1 },
    // 夏荷台右侧的圆传送门（中心 1155,346，r64），视觉圆与触发圆一致。必须实际完成
    // spring→summer 的有序切季（离开时仍是夏）并命中热铃才开启；因此旧“不切夏、春苞弧线
    // 直接擦出口”的几何绕过不成立。落夏荷台后向右走进圆内即可。
    portal: { x: 1155, y: 346 },
    requiredSeasons: ['spring', 'summer'],
    requiredBells: ['热铃'],
    slabs: [
      slab('晴澜台', 60, 780, 300),
      slab('热铃台', 480, 540, 320),
      slab('夏荷台', 920, 340, 300, 'lotus'),
    ],
    buds: [bud('春苞', 740, 540)],
    bells: [bell('热铃', 300, 780, 'thermal', 620, 540, { height: 465 })],
  },
]
