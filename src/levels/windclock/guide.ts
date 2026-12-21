import { ARCHIVE, TABLETOP_ANCHORS as A } from '../../world3d/tabletop-anchors.ts'
import type { DeskWorld } from './desk.ts'
import type { WindProgress } from './progress.ts'
import type { BellTower } from './tower.ts'

export type HintTier = 0 | 1 | 2

export interface HintSignal {
  /** 当前提示组停留秒数。 */
  dwell: number
  /** 当前提示组累计卡住次数。 */
  stuck: number
  /** 手动要到的提示层级（0 表示未手动）。 */
  manual: number
}

export const IDLE_SIGNAL: HintSignal = Object.freeze({ dwell: 0, stuck: 0, manual: 0 })
export type HintSignalFor = (group: string) => HintSignal | undefined

export interface Guide {
  key: string
  /** 同一组提示在桌面与钟塔之间共享升级进度。 */
  group: string
  tiered: boolean
  tier: HintTier
  part: number
  title: string
  hint: string
  pin?: { x: number; y: number; z: number } | undefined
  label?: string | undefined
}

export const HINT_DWELL_1 = 10
export const HINT_DWELL_2 = 25

export function hintTier(signal: HintSignal): HintTier {
  const auto: HintTier = signal.stuck >= 2 || signal.dwell >= HINT_DWELL_2 ? 2
    : signal.stuck >= 1 || signal.dwell >= HINT_DWELL_1 ? 1 : 0
  const manual = Math.max(0, Math.min(2, signal.manual)) as HintTier
  return Math.max(auto, manual) as HintTier
}

/** 六格进度条的单调里程碑，不随当前引导分支回退。 */
export function chapterStage(p: WindProgress): number {
  if (p.projected || p.collected) return 6
  if (p.terminalPrinted) return 5
  if (p.level === 2) return 4
  if (p.level === 1 && p.allSketchesErased && p.watch) return 3
  if (p.level === 1) return 2
  return 1
}

type Point = { x: number; y: number; z: number }

interface BeatDef {
  key: string
  group: string
  title: string
  hints: readonly [string, string, string]
  /** 默认 T1 才显示锚点。 */
  pinReveal?: HintTier
}

const BEATS: Record<string, BeatDef> = {
  intro: {
    key: 'intro', group: 'bridge', title: '取回墙上的轮廓蓝图',
    hints: [
      '轮廓蓝图在墙边软木板高处，须先到达墙边。',
      '四季遥控器可改变桌面相纸的形态。',
      '先按 2 切换夏风，让桌上的相纸铺成桥。',
    ],
  },
  'make-bridge': {
    key: 'make-bridge', group: 'bridge', title: '前往墙边软木板',
    hints: [
      '轮廓蓝图在墙边软木板高处，须先到达墙边。',
      '四季遥控器可改变桌面相纸的形态。',
      '按 2 切换夏风。等相纸铺成桥，再走到桥头。',
    ],
  },
  'make-bridge-return': {
    key: 'make-bridge-return', group: 'bridge', title: '架起返回软木板的纸桥',
    hints: [
      '当前无法回到墙边的蓝光接纸台。',
      '四季遥控器可改变桌面相纸的形态。',
      '按 2 切换夏风，沿纸桥回到墙边的蓝光接纸台。',
    ],
  },
  'iron-try': {
    key: 'iron-try', group: 'lower-iron', title: '铁风铃间隔太远',
    hints: [
      '两只铁铃间距过远，无法连续借力。',
      '桌面马蹄磁铁的槽位会改变画片中的铁铃间距。',
      '走到左侧蓝光「回相片桌」按 E 回桌，点击轨道中间的 B 槽。',
    ],
  },
  'iron-too-far': {
    key: 'iron-too-far', group: 'lower-iron', title: '铁风铃间隔太远',
    hints: [
      '两只铁铃间距过远，无法连续借力。',
      '桌面马蹄磁铁的槽位会改变画片中的铁铃间距。',
      '走到左侧蓝光「回相片桌」按 E 回桌，点击轨道中间的 B 槽。',
    ],
  },
  'back-for-magnet': {
    key: 'back-for-magnet', group: 'lower-iron', title: '调整磁铁对齐下层铁铃',
    hints: [
      '画片上的三段虚线未全部变成青色。',
      '马蹄磁铁可沿轨道切换槽位。',
      '按 2 铺桥回桌，点击轨道中间的 B 槽。',
    ],
  },
  'desk-magnet': {
    key: 'desk-magnet', group: 'lower-iron', title: '调整磁铁对齐下层铁铃',
    hints: [
      '画片上的三段虚线未全部变成青色。',
      '马蹄磁铁可沿轨道切换槽位。',
      '点击轨道中间的 B 槽，或靠近磁铁按 E 切换；三段虚线全青后回墙边入画。',
    ],
  },
  'climb-watch': {
    key: 'climb-watch', group: 'watch', title: '登上书堆台取回手表',
    hints: [
      '金色手表在右侧书堆台上，直接跳跃无法到达。',
      '春风会抬起书堆旁的两张相纸。',
      '按 1 升起纸阶，按空格逐级跳上书堆，按 E 取表。',
    ],
  },
  'need-watch': {
    key: 'need-watch', group: 'watch', title: '脆风铃刚刚碎裂了',
    hints: [
      '脆风铃碎裂，当前无法借力越过。',
      '桌上的金色手表可回溯碎裂的脆风铃。',
      '去左侧蓝光「回相片桌」按 E 回桌，爬上右侧书堆取表。',
    ],
  },
  'tower-sketch-wall': {
    key: 'tower-sketch-wall', group: 'sketch-1', title: '废稿拱门 I 挡住了花苞',
    hints: [
      '废稿无法通过，挥杖无效。',
      '废稿为画片上的线稿，可用桌面橡皮擦清除。',
      '向左走到蓝光「回相片桌」按 E 回桌，用橡皮擦掉废稿 I。',
    ],
  },
  'tower-sketch-wall-2': {
    key: 'tower-sketch-wall-2', group: 'sketch-2', title: '废稿石门 II 挡住了磁吸点 Ⅱ',
    hints: [
      '废稿无法通过，挥杖无效。',
      '废稿为画片上的线稿，可用桌面橡皮擦清除。',
      '向左走到蓝光「回相片桌」按 E 回桌，用橡皮擦掉废稿 II。',
    ],
  },
  'back-for-upper-magnet': {
    key: 'back-for-upper-magnet', group: 'upper-iron', title: '回相片桌调整高层铁铃',
    hints: [
      '高层两只铁铃未对齐，无法连续借力。',
      '马蹄磁铁可切换至其他槽位，改变高层铁铃间距。',
      '按 2 铺桥回桌，把马蹄磁铁移到 C 槽。',
    ],
  },
  'desk-magnet-upper': {
    key: 'desk-magnet-upper', group: 'upper-iron', title: '调整磁铁对齐高层铁铃',
    hints: [
      '高层两只铁铃未对齐，无法连续借力。',
      '马蹄磁铁可切换至其他槽位，改变高层铁铃间距。',
      '点击轨道的 C 槽，或靠近磁铁按 E 切换到 C。',
    ],
  },
  'upper-iron-unaligned': {
    key: 'upper-iron-unaligned', group: 'upper-iron', title: '高层铁风铃位置偏离',
    hints: [
      '高层两只铁铃未对齐，无法连续借力。',
      '马蹄磁铁可切换至其他槽位，改变高层铁铃间距。',
      '去左侧蓝光「回相片桌」按 E 回桌，将磁铁移到 C 槽。',
    ],
  },
  'tower-spring': {
    key: 'tower-spring', group: 'tower-spring', title: '登上二层石台',
    hints: [
      '二层石台超出普通跳跃范围。',
      '春风会吹起右侧粉色花苞，形成上升气流。',
      '按 1 切换春风，踩右侧粉色花苞弹上二层。',
    ],
  },
  'tower-summer-ice': {
    key: 'tower-summer-ice', group: 'tower-summer-ice', title: '前方冰障与垂冰挡路',
    hints: [
      '前方冰墙与垂冰挡路。',
      '夏风可融化冰墙与垂冰。',
      '按 2 切换夏风，融化冰墙和垂冰。',
    ],
  },
  'tower-autumn': {
    key: 'tower-autumn', group: 'tower-autumn', title: '越过宽沟',
    hints: [
      '前方宽沟超出普通跳跃范围。',
      '秋风会在宽沟上方形成顺风道。',
      '按 3 切换秋风，向右跳起，按住 D + J 借风击铃。',
    ],
  },
  'tower-winter': {
    key: 'tower-winter', group: 'tower-winter', title: '穿过荆棘并制服折光护盾灵',
    hints: [
      '荆棘覆盖路面，折光护盾灵挡住塔顶终端。',
      '冬风可覆雪荆棘，并冻结折光护盾灵。',
      '按 4 覆雪冻盾。向右走过荆棘，靠近护盾灵按 J。',
    ],
  },
  'drop-lift': {
    key: 'drop-lift', group: 'lift', title: '登上墙边高处',
    hints: [
      '铁尺与长尾夹已升起，仍缺少可踩踏的落脚点。',
      '秋风吹动时，高处的金边相纸会落到柜面上。',
      '按 3 切换秋风，等金边相纸落到柜面上。',
    ],
  },
  'lift-rewind-inside': {
    key: 'lift-rewind-inside', group: 'lift', title: '让脚下的相纸回到高处',
    hints: [
      '金边相纸已落在柜面上。',
      '站上相纸后用手表回溯，可随相纸回到高处。',
      '按 K 或鼠标右键回溯，让相纸载你升高。',
    ],
  },
  'lift-rewind-outside': {
    key: 'lift-rewind-outside', group: 'lift', title: '走上落地的金边相纸',
    hints: [
      '金边相纸已落在柜面上。',
      '站上相纸后用手表回溯，可随相纸回到高处。',
      '走到金边相纸中央，再按 K 回溯。',
    ],
  },
  'lift-rising': {
    key: 'lift-rising', group: 'lift', title: '随相纸倒放升空',
    hints: [
      '相纸正在回升，站稳不要起跳。',
      '到达最高点后用冬风定住相纸，再跳向左侧铁尺。',
      '站稳别跳。升到最高处后按 4 定住相纸。',
    ],
  },
  'tower-dasher': {
    key: 'tower-dasher', group: 'tower-dasher', title: '击败折光突刺',
    hints: [
      '四层石台有折光突刺巡逻。',
      '折光突刺发光蓄力时可直接破招。',
      '看准金色蓄力光环按 J 破招，或跳起空中挥杖连击。',
    ],
  },
  'tower-weaver': {
    key: 'tower-weaver', group: 'tower-weaver', title: '击败拦路的折光纺瓣',
    hints: [
      '三层石台有折光纺瓣盘旋。',
      '折光纺瓣蓄力发光时可破招，晶体花瓣可弹反。',
      '看准蓄力光环按 J 破招，或挥剑弹反飞来的晶体花瓣一击击散。',
    ],
  },
}

const bridge = { x: 0.18, y: 0.874, z: 6.57 }
const photo = { x: 0.44, y: 1.48, z: 4.25 }
const shelf = { x: -1.105, y: 2.075, z: 4.58 }
const atMagnet = { ...A.props.magnet, y: 0.868 }
const atWatch = { x: ARCHIVE.watchStand.x, y: ARCHIVE.watchStand.y + 0.08, z: ARCHIVE.watchStand.z }
const atEraser = { x: ARCHIVE.eraser.x, y: ARCHIVE.eraser.y + 0.07, z: ARCHIVE.eraser.z }
const atCamera = { x: A.polaroidCamera.x, y: ARCHIVE.top + 0.18, z: A.polaroidCamera.z }

function buildTiered(key: string, part: number, signal: HintSignal | undefined, pin?: Point, label?: string): Guide {
  const def = BEATS[key]!
  const tier = hintTier(signal ?? IDLE_SIGNAL)
  const reveal = def.pinReveal ?? 1
  return {
    key: def.key,
    group: def.group,
    tiered: true,
    tier,
    part,
    title: def.title,
    hint: def.hints[tier],
    pin: tier >= reveal ? pin : undefined,
    label,
  }
}

function tiered(key: string, part: number, signalFor?: HintSignalFor, pin?: Point, label?: string): Guide {
  const def = BEATS[key]!
  return buildTiered(key, part, signalFor?.(def.group), pin, label)
}

function single(key: string, part: number, title: string, hint: string, pin?: Point, label?: string): Guide {
  return { key, group: key, tiered: false, tier: 0, part, title, hint, pin, label }
}

export function openingGuide(signal?: HintSignal): Guide {
  return buildTiered('intro', 1, signal, shelf, '轮廓蓝图')
}

export function deskGuide(d: DeskWorld, signalFor?: HintSignalFor): Guide {
  const p = d.progress
  const part = chapterStage(p)

  if (p.projected) {
    return single('ambush-done', part, '第三关 · 底片终局台', '暗黑希尔薇娅截断了蓝图投射并将你拍入暗黑相纸。')
  }

  if (p.collected) {
    if (d.atCabinet || d.crossing) {
      return single('carry-bp-desk', part, '带蓝图返回相片桌', '按 2 铺好纸桥，沿桥返回桌面，找到右侧的造物相机。', bridge, '回相片桌')
    }
    return single(
      'project-bp', part, '用桌面相机投射蓝图', '走到桌面右侧的造物相机旁，按 E 投射蓝图。',
      d.nearby() === 'project' ? undefined : atCamera, '造物相机',
    )
  }

  if (p.level === 2 && !p.terminalPrinted) {
    const ready = d.nearby() === 'enter'
    return single(
      'return-terminal', part, '回钟塔完成终端打印',
      ready ? '按 E 重新入画，穿过荆棘，在塔顶终端打印返回。'
        : '蓝图尚未解锁。按 B 回接纸台，再按 E 进入钟塔。',
      ready ? undefined : ARCHIVE.pad, '接纸台',
    )
  }

  if (p.terminalPrinted) {
    if (!d.atCabinet) {
      return single(
        'return-cabinet', part, '回到墙边档案柜',
        '按 B 回到墙边接纸台，或切 2 夏风沿纸桥返回；找到上方的金边相纸。',
        ARCHIVE.pad, '接纸台',
      )
    }
    const lift = d.field.lift
    if (d.platform === 'shelf') {
      return single('collect-bp', part, '取下轮廓蓝图', '按 E 取下蓝图，再沿纸桥返回相片桌。', shelf, '轮廓蓝图')
    }
    if (d.platform === 'clip' || d.platform === 'ruler' || d.pos.y > 1.44 || (d.onLift && d.pos.y >= 1.37)) {
      if (d.onLift) {
        return single('wall-hops-lift', part, '跃向左侧铁尺', '按 4 定住相纸，再按 A + 空格跳上左侧铁尺。', shelf, '轮廓蓝图')
      }
      if (d.platform === 'ruler') {
        return single('wall-hops-ruler', part, '继续跃向长尾夹', '按 A + 空格向左跳，沿长尾夹登上蓝图架。', shelf, '轮廓蓝图')
      }
      return single('wall-hops-shelf', part, '登上蓝图架', '按 A + 空格向左跳，沿长尾夹登上蓝图架。', shelf, '轮廓蓝图')
    }
    if (p.wind !== 'autumn') {
      return tiered('drop-lift', part, signalFor, { x: ARCHIVE.lift.x, y: ARCHIVE.lift.peak, z: ARCHIVE.lift.z }, '金边相纸')
    }
    if (lift.reversing) {
      return tiered('lift-rising', part, signalFor, shelf, '轮廓蓝图')
    }
    if (lift.covers(d.pos.x, d.pos.z, 0.01)) {
      return tiered('lift-rewind-inside', part, signalFor)
    }
    return tiered('lift-rewind-outside', part, signalFor, ARCHIVE.lift, '落地的金边相纸')
  }

  if (p.sawUpperIronGap && !p.upperAligned && p.level === 1) {
    if (d.atCabinet || d.crossing) {
      return tiered('back-for-upper-magnet', part, signalFor, bridge, '返回相片桌')
    }
    return tiered('desk-magnet-upper', part, signalFor, d.atRail ? undefined : atMagnet, '马蹄磁铁')
  }

  if ((p.sawSketchWall && !p.sketchErased) || (p.sawSketchWall2 && !p.sketch2Erased)) {
    if (d.atCabinet || d.crossing) {
      return single('back-for-eraser', part, '回相片桌擦除废稿线稿', '按 2 铺桥回桌，在画片左下角找蓝白橡皮擦。', bridge, '返回相片桌')
    }
    return single(
      'use-eraser', part, '用桌面橡皮擦擦除废稿',
      '靠近画片左下方的蓝白橡皮擦，按 E 拿起，按住鼠标左键或 WASD 在废稿上来回涂擦至 100%。',
      atEraser, '橡皮擦',
    )
  }

  if (p.sawBrokenGlass && !p.watch) {
    if (d.atCabinet || d.crossing) {
      return single('back-for-watch', part, '回相片桌寻找手表', '按 2 铺桥回桌，去右侧书堆上拿金色手表。', bridge, '返回相片桌')
    }
    if (d.platform === 'stand') {
      return single('pick-watch', part, '拾取手表', '按 E 拿起金色手表。', atWatch, '手表')
    }
    return tiered('climb-watch', part, signalFor, atWatch, '手表')
  }

  if (p.visitedTower && !p.aligned && p.level === 0) {
    if (d.atCabinet || d.crossing) {
      return tiered('back-for-magnet', part, signalFor, bridge, '返回相片桌')
    }
    return tiered('desk-magnet', part, signalFor, d.atRail ? undefined : atMagnet, '马蹄磁铁')
  }

  if (d.atCabinet) {
    return single(
      p.mounted ? 'reenter-wall' : 'snap-wall', part,
      p.mounted ? '回到墙面相片中' : '对着空画框自拍入画',
      p.mounted
        ? '墙上的《回声钟塔》已经同步更新，在蓝光接纸台按 E 重新进入。'
        : '走到空画框下的蓝光接纸台，按 E 自拍入画。',
      d.nearby() === 'enter' ? undefined : photo,
      p.mounted ? '回声钟塔' : '空画框',
    )
  }

  const bridgeReady = p.wind === 'summer' || (p.frozen && d.field.papers[0]!.now.z < 6.55)
  if (!bridgeReady) {
    return tiered(p.mounted ? 'make-bridge-return' : 'make-bridge', part, signalFor, bridge, '纸桥方向')
  }

  const lined = d.crossing || (Math.abs(d.pos.x - 0.18) < 0.24 && d.pos.z < 6.96)
  return single(
    'cross-bridge', part, '过桥去墙边的画框',
    lined ? '按住 W 过桥，走到画框下的蓝光接纸台。' : '用 A / D 对准纸桥入口，再按住 W 走到墙边。',
    lined ? photo : bridge,
    lined ? (p.mounted ? '回声钟塔' : '空画框') : '纸桥入口',
  )
}

export function towerGuide(t: BellTower, signalFor?: HintSignalFor): Guide {
  const p = t.progress
  const sim = t.sim
  const action = t.interaction
  const part = chapterStage(p)
  const singleGuide = (key: string, title: string, hint: string): Guide => single(key, part, title, hint)

  if (action === 'terminal') {
    return singleGuide('tower-terminal', '启动小型打印终端', '按 E 打印回软木板下的接纸台，沿升起的墙外路径取蓝图。')
  }

  if (p.level === 2) {
    if (t.guardDown) {
      return singleGuide('tower-to-gate', '前往打印终端', '向右走到蓝光石碑前，按 E 打印回现实桌面。')
    }
    return sim.season !== 'winter'
      ? tiered('tower-winter', part, signalFor)
      : singleGuide('tower-shatter-guard', '斩碎冰封的折光护盾灵', '折光护盾灵已被寒霜冻住，走近按 J 一击斩碎！')
  }

  if (action === 'return' && t.node) {
    return singleGuide('pad-or-node', '向右靠近磁吸点', '向右走到磁吸标记再按 E。留在蓝光「回相片桌」按 E 会回到桌面。')
  }
  if (action === 'unlit') {
    return singleGuide('node-unlit', '回路尚未接通', '还缺一次击铃，按 B 回到起跳台重试。')
  }
  if (action === 'first' || action === 'second') {
    const node = t.node!
    return singleGuide(
      'node-' + node.level, '接通磁吸点 ' + (node.level === 1 ? 'Ⅰ' : 'Ⅱ'),
      '按 E 升起墙外的' + node.label + '。如需回桌，先走到蓝光「回相片桌」左侧。',
    )
  }

  if (p.level === 0) {
    if (!p.aligned) {
      return tiered(p.triedUnalignedIron ? 'iron-too-far' : 'iron-try', part, signalFor)
    }
    return singleGuide('iron-aligned', '连斩两只铁风铃', '走到右边缘按空格起跳，按住 D + J 连斩两只铁铃。')
  }

  if (sim.player.on?.id === 5 || sim.section === 5) {
    if (t.sketch2Blocking) {
      return tiered('tower-sketch-wall-2', part, signalFor)
    }
    return singleGuide('tower-node2', '激活磁吸点 Ⅱ', '向右走到磁吸点 Ⅱ 前按 E 升起墙外长尾夹。')
  }

  if (sim.player.on?.id === 4 || sim.section === 4) {
    const dasherAlive = t.spirits[2]!.state !== 'defeated'
    if (dasherAlive) {
      return tiered('tower-dasher', part, signalFor)
    }
    if (!p.upperAligned) {
      return tiered('upper-iron-unaligned', part, signalFor)
    }
    return singleGuide('upper-iron-climb', '连斩高层铁铃登顶', 'C 槽已对齐高层铁铃，起跳按住 D 与 J 连斩登上五层！')
  }

  if (sim.section < 2 && sim.player.x < 2060) {
    if (t.sketchBlocking) {
      return tiered('tower-sketch-wall', part, signalFor)
    }
    return sim.season !== 'spring'
      ? tiered('tower-spring', part, signalFor)
      : singleGuide('tower-bud', '借花风登上二层石台', '向右经过粉色花苞，顺着上升气流落在右上方石台。')
  }

  if (sim.player.on?.id === 2 || sim.section === 2) {
    const g0 = t.glass[0]!
    if (g0.broken && !p.watch) {
      return tiered('need-watch', part, signalFor)
    }
    if (t.iceBlocking && !g0.restoring) {
      return tiered('tower-summer-ice', part, signalFor)
    }
    if (g0.restoring) {
      return singleGuide('glass-restoring-1', '碎片正在倒流合拢', '等金色风铃复原，再向右起跳挥杖（空中可借荷叶中转）。')
    }
    if (g0.broken) {
      return singleGuide('glass-rewind-1', '回溯刚刚碎裂的脆风铃', '按 K 或右键复原脆风铃，等碎片合拢再起跳。')
    }
    return singleGuide('glass-cross-1', '连斩复原的脆风铃', '向右起跳，按住 D 与 J 连斩登上三层石台。')
  }

  const weaverAlive = t.spirits[1]!.state !== 'defeated'
  if (weaverAlive && (sim.player.on?.id === 3 || sim.section === 3)) {
    return tiered('tower-weaver', part, signalFor)
  }

  const g1 = t.glass[1]!
  if (g1.restoring) {
    return singleGuide('glass-restoring-2', '碎片正在倒流合拢', '等铃身复原后借顺风与脆叶台跃向四层。')
  }
  if (g1.broken) {
    return singleGuide(
      'glass-rewind-2', '回溯上层脆风铃',
      p.watch ? '靠近碎片按 K 回溯，等铃铛复原后按 3 切秋风。' : '在左侧蓝光「回相片桌」按 E 回桌，去书堆上拿手表。',
    )
  }
  if (sim.season !== 'autumn') {
    return tiered('tower-autumn', part, signalFor)
  }
  return singleGuide('tower-climb-4', '顺风连斩登上四层', '向右起跳，按住 D 与 J 借秋风顺风道登上四层石台。')
}
