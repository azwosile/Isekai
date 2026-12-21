import type { SeasonSimulation } from '../../world2d/season-course.ts'

const LEVEL1_TAKEOVER_CODES: ReadonlySet<string> = new Set([
  'KeyA',
  'KeyD',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'KeyW',
  'KeyS',
  'ArrowUp',
  'ArrowDown',
  'KeyJ',
  'ShiftLeft',
  'ShiftRight',
  'KeyX',
  'KeyK',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
])

/**
 * Any first-level control key (movement, jump, dash, slash, season switch) hands control
 * back from the auto demo to the player. Non-gameplay keys (E / B / M / Esc …) keep it running.
 */
export function cancelsAutoDemo(code: string): boolean {
  return LEVEL1_TAKEOVER_CODES.has(code)
}

// Use the current attempt's bell hits and the exit gate, not cumulative
// chapter stats. A checkpoint retry must also reset the displayed action.
export function courseObjective(sim: SeasonSimulation, unlocked: boolean): string {
  const room = sim.rooms[sim.roomIndex]!
  const hits = sim.roomHitBellIds.length
  const season = sim.season
  const x = sim.player.x - room.originX
  if (sim.nearTerminal) return '按 E 启动打印机，返回客厅'
  if (unlocked && room.id === '4-1') return '踩上脆叶立刻按 A + 空格跳向左侧圆门'
  if (unlocked && room.portal) {
    return room.portal.x < sim.player.x ? '按 A 向左进入发光圆门' : '按 D 向右进入发光圆门'
  }
  switch (room.id) {
    case '1-1':
    case '1-2':
      if (hits) return '按 1 切回春天，打开圆门'
      if (x < (room.id === '1-1' ? 820 : 800)) {
        if (season === 'winter') return '按住 D 向右滑到花苞旁'
        return room.id === '1-1' ? '按 4 冻住溪水，再按 D 向右走' : '按 4 让雪盖住荆棘，再向右走'
      }
      if (season !== 'spring') return '按 1 切到春天，踩粉色花苞'
      return room.id === '1-1' ? '踩花苞弹起，按 J 击中藤铃' : '踩花苞弹起，按 A + J 向左击铃'
    case '2-2':
      if (!hits) return season === 'summer' ? '走到右侧岸边，按 J 击热铃' : '按 2 切夏，再到右侧岸边按 J 击铃'
      return season !== 'autumn' ? '按 3 切秋，乘风飞向右侧' : '飞到最右侧，按 J 击秋铃折返'
    case '3-1':
      if (hits >= 2) return '按 1 切春，向左按 J 击藤铃'
      if (hits) return '按 3 切秋，向左按 J 击秋铃'
      if (!sim.player.on && x > 450) return '空中按 2 融冰，再按 J 击热铃'
      return '按 4 覆雪，滑到荆棘尽头按空格跳'
    case '4-1':
      if (!hits) return season === 'autumn' ? '面向右侧，按 J 击秋铃' : '按 3 切秋，向右按 J 击秋铃'
      if (hits === 1) return '落地后按 4 切冬，向左按 J 击铃'
      return '按 3 切秋，踩上脆叶立刻向左跳'
    case '5-2':
      if (!hits) return season === 'summer' ? '向右走近热铃，按 J 击铃' : '按 2 切夏，向右按 J 击热铃'
      if (x < 740 || sim.player.on?.label === '热铃台') return '按 1 切春，踩花苞弹起'
      return '弹起后按 2 切夏，向右落在荷叶上'
    case '6-1':
    case '6-2':
      if (!hits) return season === 'winter' ? '向右走近冬铃，按 J 击铃' : '按 4 切冬，向右按 J 击冬铃'
      if (hits >= 2) return season === 'autumn' ? '按 A 向左落到打印机旁' : '按 3 切回秋天，靠近打印机'
      if (x < 740) return '按 1 切春，向右踩花苞'
      if (x < 940) return season === 'summer' ? '按住 D 飞过冰锥，再按 3 切秋' : '弹起后按 2 切夏，融化冰锥'
      return room.id === '6-1' ? '按 3 切秋，向右落在秋叶上' : '按 3 切秋，按 J 击右侧秋铃'
    default:
      return room.hint ?? '按 A 或 D 移动，空格跳跃'
  }
}
