import type { RoomSpec } from '../season-room-blueprint.ts'
import { bell, leaf, slab } from '../season-room-blueprint.ts'

/**
 * Chapter 4 — autumn / winter chimes climb the clock shaft, then a timed crumbling leaf
 * carries you into the upper-left exit band.
 *
 * Both rooms are a single authored chain with no forks (3 slabs each — the exit is an
 * aerial band at the end of the leaf jump, not a landing platform):
 *   entry low stone → Autumn bell → mid stone → Winter bell → crumbling leaf (switch back
 *   to Autumn in the air to make the leaf solid, then jump before its 0.55s crumble)
 *   → jump arc enters the high-left exit band.
 *
 * The old "jump straight onto the first crumbling leaf" bypass is gone: the low stone is
 * 200px below the mid stone and the leaf is another 200px above the mid stone, so no
 * jump and no air-dash can reach it before the chimes lift you. Every bell sits at the
 * far end of its room from the previous landing, so a jump+air-dash from the entry can
 * never reach the Winter bell in mid-air (which would skip the Autumn bell). The Winter
 * arc cannot enter the exit band either, even with an air-dash:
 *   - normal Winter arc apex = baseY - height = 300 (4-1) / 320 (4-2)
 *   - worst-case jump-then-strike apex from the mid stone = 227.8 (4-1) / 247.8 (4-2)
 *   - exit band = y 292..372 (4-1) / 280..370 (4-2), x 130..290 / 80..220
 *   - with a mid-air dash the Winter arc only reaches x>=363 (4-1) / x>=270 (4-2)
 *     while inside the band's y range; the leaf jump descends through x~135-200.
 *   - the leaf sits 200px above the mid stone, so it needs the Winter bell; standing on
 *     it for 0.55s breaks it and drops the player into the void (fall respawn).
 */

export const CH4_ROOMS: readonly RoomSpec[] = [
  {
    id: '4-1',
    chapter: 3,
    slot: 0,
    title: '钟腰脆叶',
    entrySeason: 'autumn',
    entry: { x: 150, slab: '钟口低台', facing: 1 },
    // Aerial exit band in the upper-left, reached by the jump off the crumbling leaf
    // (the leaf arc descends through y=292..372 at x~177..414). There is deliberately no
    // exit slab: the Winter arc / its air-dash can only reach x>=363 at those heights.
    exit: { x: 130, y: 292, w: 160, h: 80 },
    requiredSeasons: ['winter', 'autumn'],
    requiredBells: ['秋铃', '冬铃'],
    slabs: [
      slab('钟口低台', 40, 780, 200),
      slab('钟腰', 760, 580, 240),
      slab('脆叶一', 430, 380, 250, 'crumbling'),
    ],
    bells: [
      // entry-left → Autumn bell lifts up-right; apex = 700 - 300 = 400, right strike
      // (target 880) clamps at 777.6 px/s and lands ~x 790 on 钟腰.
      bell('秋铃', 290, 700, 'autumn', 880, 580, { height: 300, speed: 540 }),
      // struck left from 钟腰 (x>=760): apex = 560 - 260 = 300, lands ~x 435-675 on 脆叶一.
      bell('冬铃', 900, 560, 'winter', 460, 380, { height: 260, speed: 540 }),
    ],
    leaves: [leaf(3, '冬叶', 'winter', 238, 178)],
  },
  {
    id: '4-2',
    chapter: 3,
    slot: 1,
    title: '脆叶回桥',
    // enters in Autumn (4-1's leaf jump ends in Autumn): back to Autumn for the leaf, Winter for the bell
    entrySeason: 'autumn',
    entry: { x: 150, slab: '井底低台', facing: 1 },
    // Aerial exit band in the upper-left, reached by the jump off the crumbling leaf
    // (the leaf arc descends through y=280..370 at x~169..471; the Winter arc can only
    // reach x>=270 at those heights, even with an air-dash).
    exit: { x: 80, y: 280, w: 140, h: 90 },
    requiredSeasons: ['autumn', 'winter'],
    requiredBells: ['秋铃', '冬铃'],
    slabs: [
      slab('井底低台', 40, 800, 200),
      slab('钟腰', 780, 600, 240),
      slab('脆叶桥', 430, 400, 270, 'crumbling'),
    ],
    bells: [
      // entry-left → Autumn bell lifts up-right; apex = 720 - 300 = 420, right strike
      // (target 890) clamps at 777.6 px/s and lands ~x 790 on 钟腰.
      bell('秋铃', 300, 720, 'autumn', 890, 600, { height: 300, speed: 540 }),
      // walk to 钟腰's right half, then strike left: apex = 580 - 260 = 320, lands
      // ~x 503 on 脆叶桥.
      bell('冬铃', 920, 580, 'winter', 500, 400, { height: 260, speed: 540 }),
    ],
  },
]
