import type { RoomSpec } from '../season-room-blueprint.ts'
import { bell, bud, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 5 — the single remaining room 5-2 「热铃落荷」.
 *
 *   summer 热铃 from 晴澜台 → 热铃台 → 春苞 bounce → switch to summer before landing →
 *   夏荷台 (lotus) → right into the round portal.
 *
 * The removed 5-1 leaf (冬叶·五章) is now placed on this room's canonical spring-bud arc.
 * The portal opens only after the ordered spring→summer switches and the required 热铃.
 */

export const CH5_ROOMS: readonly RoomSpec[] = [
  {
    id: '5-2',
    chapter: 4,
    slot: 1,
    title: '热铃落荷',
    hint: '按 2 切夏击热铃上热铃台，按 1 切春踩花苞弹起；空中切回夏落在荷叶上，趁荷叶未沉走进右侧圆门。',
    entrySeason: 'summer',
    entry: { x: 140, slab: '晴澜台', facing: 1 },
    // 夏荷台右侧的圆传送门（中心 1155,346，r64），视觉圆与触发圆一致。必须实际完成
    // spring→summer 的有序切季（离开时仍是夏）并命中热铃才开启。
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
    // On the spring-bud arc through x≈761..772 / body y≈315..327; both styles pass through it.
    leaves: [leaf(4, '冬叶·热铃落荷', 'winter', 766, 322)],
  },
]
