import type { RoomSpec } from '../season-room-blueprint.ts'
import { bell, leaf, slab, tailwind } from '../season-room-blueprint.ts'

/**
 * Chapter 2 — the single remaining room 2-2 「金叶回廊」.
 *
 *   夏岸 → summer 渡夏热铃 launches the player high → switch to Autumn in the air →
 *   the autumn tailwind carries the arc across the room → hit the far-right 回旋秋铃
 *   (forceDir:-1 always throws LEFT) → 回风台 → round portal.
 *
 * There is no middle stone: the wind was extended left to x=240 so it catches the thermal
 * arc directly. The removed 2-1 leaf (夏叶) is placed on this new wind-ride route.
 */

export const CH2_ROOMS: readonly RoomSpec[] = [
  {
    id: '2-2',
    chapter: 1,
    slot: 1,
    title: '金叶回廊',
    hint: '热铃升空后切秋，让秋风把你送到最右；击回旋秋铃会固定向左弹回左上平台。',
    entrySeason: 'summer',
    entry: { x: 110, slab: '夏岸', facing: 1 },
    portal: { x: 185, y: 190 },
    requiredSeasons: ['autumn'],
    requiredBells: ['渡夏热铃', '回旋秋铃'],
    slabs: [
      slab('夏岸', 40, 740, 240),
      slab('回风台', 40, 250, 300),
    ],
    tailwinds: [
      // Autumn-only rightward wind from x=240..1240. Extended left so it catches the
      // thermal arc launched from 夏岸; there is no intermediate landing platform.
      tailwind('回廊秋风', 240, 300, 1000, 340, 960),
    ],
    bells: [
      // From 夏岸 in summer: rise 465 and launch into the wind stream; switch to Autumn in the air.
      bell('渡夏热铃', 350, 560, 'thermal', 360, 520, { height: 285, speed: 200 }),
      // Mid-air at the far right: always throws LEFT so any swing direction returns to 回风台.
      bell('回旋秋铃', 1235, 550, 'autumn', 1235, 550, { height: 390, speed: 1350, forceDir: -1 }),
    ],
    // Moved from the removed 2-1; lies on the wind ride near x≈720, body y≈238 for both styles.
    leaves: [leaf(1, '夏叶·风廊', 'summer', 720, 238)],
  },
]
