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
    // 春苞顶左端的出口：落回顶台后还要向左走过约 200~216px（约 0.42s / 0.51s）才出口。
    exit: { x: 300, y: 178, w: 80, h: 8 },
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
    // 夏荷台会下沉 24px：出口带只向下留 14px（y=338..354），贴住台面。
    // 关键防 cheese：热铃台(540) 单跳最高脚 y≈358.5（精控）/ 363（疾行），够不到 band 的 354 下沿，
    // 所以“不切春、从热铃台跳+空中冲刺”既落不上夏荷台(340)也擦不到出口；而落地夏荷台后走到 x=1090
    // 只下沉约 8~11px，仍在带内。不切夏的春苞弧线穿过 y=338..354 时 x 只到 ~1038..1064，够不到 x≥1090。
    // 夏荷台中心 x=1070 留在出口带之外（机制回归夹具会把人放在 lotus 中心 x=1070 上验下沉）。
    exit: { x: 1090, y: 338, w: 130, h: 16 },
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
