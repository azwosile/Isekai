import { ARCHIVE, TABLETOP_ANCHORS as A } from '../../world3d/tabletop-anchors.ts'
import type { DeskWorld } from './desk.ts'
import type { BellTower } from './tower.ts'

export interface Guide {
  key: string
  part: number
  title: string
  /** Immediate objective with the action and relevant controls. */
  tip: string
  /** Extra positioning or timing help after dwelling on this step. */
  clue?: string | undefined
  pin?: { x: number; y: number; z: number } | undefined
  label?: string
}

const bridge = { x: 0.18, y: 0.874, z: 6.57 }
const photo = { x: 0.44, y: 1.48, z: 4.25 }
const shelf = { x: -1.105, y: 2.075, z: 4.58 }
const atMagnet = { ...A.props.magnet, y: 0.868 }
const atWatch = { x: ARCHIVE.watchStand.x, y: ARCHIVE.watchStand.y + 0.08, z: ARCHIVE.watchStand.z }
const atEraser = { x: ARCHIVE.eraser.x, y: ARCHIVE.eraser.y + 0.07, z: ARCHIVE.eraser.z }
const atCamera = { x: A.polaroidCamera.x, y: ARCHIVE.top + 0.18, z: A.polaroidCamera.z }

export function deskGuide(d: DeskWorld): Guide {
  const p = d.progress

  if (p.projected) {
    return {
      key: 'ambush-done', part: 6, title: '第三关 · 底片终局台',
      tip: '暗黑希尔薇娅截断了蓝图投射并将你拍入暗黑相纸。',
    }
  }

  // Phase 4: Blueprint collected -> carry it back to the desk Polaroid camera to project!
  if (p.collected) {
    if (d.atCabinet || d.crossing) {
      return {
        key: 'carry-bp-desk', part: 6, title: '带蓝图返回相片桌',
        tip: '按 2 铺好纸桥，沿桥返回桌面，找到右侧的造物相机。',
        clue: '按 2 夏风铺平纸桥，沿桥返回相片桌右侧的造物相机。',
        pin: bridge, label: '回相片桌',
      }
    }
    return {
      key: 'project-bp', part: 6, title: '用桌面相机投射蓝图',
      tip: '走到桌面右侧的造物相机旁，按 E 投射蓝图。',
      clue: '靠近桌面造物相机，按 E 键启动蓝图投射。',
      pin: d.nearby() === 'project' ? undefined : atCamera, label: '造物相机',
    }
  }

  // Phase 3: Both wall magnet levels are lifted -> ascend the wall to the blueprint shelf.
  if (p.level === 2 && !p.terminalPrinted) {
    const ready = d.nearby() === 'enter'
    return {
      key: 'return-terminal', part: 4, title: '回钟塔完成终端打印',
      tip: ready ? '按 E 重新入画，穿过荆棘，在塔顶终端打印返回。'
        : '蓝图尚未解锁。按 B 回接纸台，再按 E 进入钟塔。',
      pin: ready ? undefined : ARCHIVE.pad, label: '接纸台',
    }
  }
  if (p.terminalPrinted) {
    if (!d.atCabinet) {
      return {
        key: 'return-cabinet', part: 5, title: '回到墙边档案柜',
        tip: '按 B 回到墙边接纸台，找到上方的金边相纸。',
        clue: '切 2 夏风铺平纸桥，或按 B 直接回到接纸台。',
        pin: ARCHIVE.pad, label: '接纸台',
      }
    }
    const lift = d.field.lift
    if (d.platform === 'shelf') {
      return {
        key: 'collect-bp', part: 5, title: '取下轮廓蓝图',
        tip: '按 E 取下蓝图，再沿纸桥返回相片桌。',
        pin: shelf, label: '轮廓蓝图',
      }
    }
    if (d.platform === 'clip' || d.platform === 'ruler' || d.pos.y > 1.44 || (d.onLift && d.pos.y >= 1.37)) {
      const fromLift = d.onLift
      return {
        key: 'wall-hops', part: 5,
        title: fromLift ? '跃向左侧铁尺' : d.platform === 'ruler' ? '继续跃向长尾夹' : '登上蓝图架',
        tip: fromLift ? '按 4 定住相纸，再按 A + 空格跳上左侧铁尺。' : '按 A + 空格向左跳，沿长尾夹登上蓝图架。',
        clue: fromLift && !p.frozen ? '在最高点按 4 定住相纸，走到左边缘再向左跳。' : '按住 A 向左移动并按空格逐级跳跃。',
        pin: shelf, label: '轮廓蓝图',
      }
    }
    if (!p.watch) {
      return {
        key: 'need-watch-final', part: 5, title: '先取回手表',
        tip: '按 2 铺桥回桌，按 1 升起纸阶，跳上书堆按 E 取表。',
        clue: '按 2 夏风回相片桌，再按 1 春风搭起书堆旁的纸阶登台取表。',
        pin: atWatch, label: '手表',
      }
    }
    if (p.wind !== 'autumn') {
      return {
        key: 'drop-lift', part: 5, title: '让高处的金边相纸落下',
        tip: '按 3 切换秋风，等金边相纸落到柜面上。',
        clue: '按 3 吹落金边相纸。等它落稳后，站上去按 K。',
        pin: { x: ARCHIVE.lift.x, y: ARCHIVE.lift.peak, z: ARCHIVE.lift.z }, label: '金边相纸',
      }
    }
    if (lift.reversing) {
      return {
        key: 'lift-rising', part: 5, title: '随相纸倒放升空',
        tip: '站稳别跳。升到最高处后按 4 定住相纸。',
        clue: '到达最高点后可直接向左跳上铁尺，或按 4 定格后再跳。',
        pin: shelf, label: '轮廓蓝图',
      }
    }
    const inside = lift.covers(d.pos.x, d.pos.z, 0.01)
    return {
      key: 'lift-rewind', part: 5,
      title: inside ? '让脚下的相纸回到高处' : '走上落地的金边相纸',
      tip: inside ? '按 K 或鼠标右键回溯，让相纸载你升高。' : '走到金边相纸中央，再按 K 回溯。',
      clue: inside ? '按 K 或鼠标右键转动手表，随相纸倒放回高处。' : '站到金边相纸上，再用 K 键回溯它的飘落轨迹。',
      pin: inside ? undefined : ARCHIVE.lift, label: '落地的金边相纸',
    }
  }

  // Phase 2c: Upper Iron Gap discovered on Terrace 4 -> shift desk magnet to C slot!
  if (p.sawUpperIronGap && !p.upperAligned && p.level === 1) {
    if (d.atCabinet || d.crossing) {
      return {
        key: 'back-for-upper-magnet', part: 4, title: '回相片桌调整高层铁铃',
        tip: '按 2 铺桥回桌，把马蹄磁铁移到 C 槽。',
        clue: '按 2 夏风铺平纸桥，回桌把马蹄磁铁移至 C 槽。',
        pin: bridge, label: '返回相片桌',
      }
    }
    return {
      key: 'desk-magnet-upper', part: 4, title: '调整磁铁对齐高层铁铃',
      tip: '点击轨道的 C 槽，或靠近磁铁按 E 切换到 C。',
      clue: '把磁铁移到 C 槽。高层三段虚线变青后，回墙边入画。',
      pin: d.atRail ? undefined : atMagnet, label: '马蹄磁铁',
    }
  }

  // Phase 2a-0: Player discovered either Sketch Draft Archway in 2D -> scrub it away with the 3D Rubber Eraser!
  if ((p.sawSketchWall && !p.sketchErased) || (p.sawSketchWall2 && !p.sketch2Erased)) {
    if (d.atCabinet || d.crossing) {
      return {
        key: 'back-for-eraser', part: 3, title: '回相片桌擦除废稿线稿',
        tip: '按 2 铺桥回桌，在画片左下角找蓝白橡皮擦。',
        clue: '按 2 夏风铺平纸桥，返回相片桌左前方拿起橡皮擦。',
        pin: bridge, label: '返回相片桌',
      }
    }
    return {
      key: 'use-eraser', part: 3, title: '用桌面橡皮擦擦除废稿',
      tip: '靠近画片左下方的蓝白橡皮擦，按 E 拿起，在废稿上来回涂擦。',
      clue: '靠近橡皮擦按 E 进入俯视涂擦，按住鼠标左键或 WASD 来回擦除至 100%。',
      pin: atEraser, label: '橡皮擦',
    }
  }

  // Phase 2a: Player saw broken glass bell in 2D and returned to desk without the Watch.
  if (p.sawBrokenGlass && !p.watch) {
    if (d.atCabinet || d.crossing) {
      return {
        key: 'back-for-watch', part: 3, title: '回相片桌寻找手表',
        tip: '按 2 铺桥回桌，去右侧书堆上拿金色手表。',
        clue: '按 2 铺桥回桌，再按 1 让书堆旁的相纸变成台阶。',
        pin: bridge, label: '返回相片桌',
      }
    }
    if (d.platform === 'stand') {
      return {
        key: 'pick-watch', part: 3, title: '拾取手表',
        tip: '按 E 拿起金色手表。',
        pin: atWatch, label: '手表',
      }
    }
    return {
      key: 'climb-watch', part: 3, title: '登上书堆台取回手表',
      tip: '按 1 升起纸阶，按空格逐级跳上书堆，按 E 取表。',
      clue: '按 1 切换春风，两张相纸会在书堆台旁托起纸阶，逐级站上书堆台按 E 即可。',
      pin: atWatch, label: '手表',
    }
  }

  // Phase 2b: Player visited 2D and discovered the lower iron bells are too far apart -> adjust desk magnet.
  if (p.visitedTower && !p.aligned && p.level === 0) {
    if (d.atCabinet || d.crossing) {
      return {
        key: 'back-for-magnet', part: 2, title: '回到相片桌调整磁铁',
        tip: '按 2 铺桥回桌，找到画片上方的马蹄磁铁。',
        clue: '按 2 铺桥回桌，点击磁铁轨道中间的 B 槽。',
        pin: bridge, label: '返回相片桌',
      }
    }
    return {
      key: 'desk-magnet', part: 2,
      title: '将马蹄磁铁移到 B 槽',
      tip: p.slot === 'none'
        ? '点击轨道中间的 B 槽，或靠近磁铁按 E 切换。'
        : '点击 B 槽，让画片里的三段虚线都变成青色。',
      clue: '点击 B 槽。等画片上三段虚线变青，再回墙边入画。',
      pin: d.atRail ? undefined : atMagnet, label: '马蹄磁铁',
    }
  }

  // Phase 1 / Re-entry: Cross the Summer paper bridge and enter via Option B wall frame.
  if (d.atCabinet) {
    return {
      key: p.mounted ? 'reenter-wall' : 'snap-wall',
      part: p.mounted ? 3 : 2,
      title: p.mounted ? '回到墙面相片中' : '对着空画框自拍入画',
      tip: p.mounted
        ? '墙上的《回声钟塔》已经同步更新，在蓝光接纸台按 E 重新进入。'
        : '走到空画框下的蓝光接纸台，按 E 自拍入画。',
      clue: '站到蓝光接纸台中央，按 E 键即可触发入画。',
      pin: d.nearby() === 'enter' ? undefined : photo,
      label: p.mounted ? '回声钟塔' : '空画框',
    }
  }

  const bridgeReady = p.wind === 'summer' || (p.frozen && d.field.papers[0]!.now.z < 6.55)
  if (!bridgeReady) {
    return {
      key: 'make-bridge', part: p.mounted ? 3 : 1,
      title: p.mounted ? '架起纸桥返回软木板' : '用夏风架起纸桥',
      tip: p.mounted
        ? '按 2 切换夏风，沿纸桥回到墙边的蓝光接纸台。'
        : '按 2 切换夏风。等相纸铺成桥，再走到桥头。',
      clue: '按 2 铺桥，按 A 或 D 对准桥头，再按住 W 过桥。',
      pin: bridge, label: '纸桥方向',
    }
  }

  const lined = d.crossing || (Math.abs(d.pos.x - 0.18) < 0.24 && d.pos.z < 6.96)
  return {
    key: 'cross-bridge', part: p.mounted ? 3 : 1,
    title: '过桥去墙边的画框',
    tip: lined ? '按住 W 过桥，走到画框下的蓝光接纸台。' : '用 A / D 对准纸桥入口，再按住 W 走到墙边。',
    clue: '按住 W 沿桥直走，站到蓝光接纸台上按 E。',
    pin: lined ? photo : bridge,
    label: lined ? (p.mounted ? '回声钟塔' : '空画框') : '纸桥入口',
  }
}

export function towerGuide(t: BellTower): Guide {
  const p = t.progress
  const sim = t.sim
  const action = t.interaction
  const guide = (key: string, title: string, tip: string, clue?: string): Guide => ({ key, part: 4, title, tip, clue })

  if (action === 'terminal') {
    return guide('tower-terminal', '启动小型打印终端', '按 E 打印回软木板下的接纸台，沿升起的墙外路径取蓝图。')
  }

  if (p.level === 2) {
    if (t.guardDown) {
      return guide('tower-to-gate', '前往打印终端', '向右走到蓝光石碑前，按 E 打印回现实桌面。')
    }
    return sim.season !== 'winter'
      ? guide('tower-winter', '穿过荆棘并制服折光护盾灵', '按 4 覆雪冻盾。向右走过荆棘，靠近护盾灵按 J。', '按 4 切冬风覆住荆棘并冰封折光护盾灵，走近按 J 一击冻盾斩碎。')
      : guide('tower-shatter-guard', '斩碎冰封的折光护盾灵', '折光护盾灵已被寒霜冻住，走近按 J 一击斩碎！')
  }

  if (action === 'return' && t.node) {
    return guide('pad-or-node', '向右靠近磁吸点', '向右走到磁吸标记再按 E。留在蓝光「回相片桌」按 E 会回到桌面。')
  }
  if (action === 'unlit') {
    return guide('node-unlit', '回路尚未接通', '还缺一次击铃，按 B 回到起跳台重试。')
  }
  if (action === 'first' || action === 'second') {
    const node = t.node!
    return guide('node-' + node.level, '接通磁吸点 ' + (node.level === 1 ? 'Ⅰ' : 'Ⅱ'),
      '按 E 升起墙外的' + node.label + '。如需回桌，先走到蓝光「回相片桌」左侧。')
  }

  if (p.level === 0) {
    if (!p.aligned) {
      return t.progress.triedUnalignedIron
        ? guide(
          'iron-too-far',
          '铁风铃间隔太远',
          '走到左侧蓝光「回相片桌」按 E 回桌，把磁铁移到 B 槽。',
          '按住 A 走到左侧蓝光「回相片桌」，按 E 回桌。点击轨道中间的 B 槽。',
        )
        : guide(
          'iron-try',
          '回桌拉近两只铁铃',
          '向左走到蓝光「回相片桌」，按 E 返回，找到马蹄磁铁。',
          '从左侧蓝光「回相片桌」按 E 回桌，把马蹄磁铁移到 B 槽。',
        )
    }
    return guide(
      'iron-aligned',
      '连斩两只铁风铃',
      '走到右边缘按空格起跳，按住 D + J 连斩两只铁铃。',
      '空格起跳后持续按住 D 和 J 即可借力连斩。',
    )
  }

  if (sim.player.on?.id === 5 || sim.section === 5) {
    if (t.sketch2Blocking) {
      return guide(
        'tower-sketch-wall-2',
        '废稿石门 II 挡住了磁吸点 Ⅱ',
        '向左走到蓝光「回相片桌」按 E 回桌，用橡皮擦掉废稿 II。',
        '按 E 回桌，再靠近橡皮按 E。确认正在擦废稿 II，来回涂擦至 100%。',
      )
    }
    return guide('tower-node2', '激活磁吸点 Ⅱ', '向右走到磁吸点 Ⅱ 前按 E 升起墙外长尾夹。')
  }

  if (sim.player.on?.id === 4 || sim.section === 4) {
    const dasherAlive = t.spirits[2]!.state !== 'defeated'
    if (dasherAlive) {
      return guide(
        'tower-dasher',
        '击败折光突刺',
        '四层石台有折光突刺巡逻——它发光蓄力准备突刺时按 J 可直接破招斩散。',
        '看准金色蓄力光环按 J 破招，或跳起空中挥杖连击。',
      )
    }
    if (!p.upperAligned) {
      return guide(
        'upper-iron-unaligned',
        '高层铁风铃位置偏离',
        '去左侧蓝光「回相片桌」按 E 回桌，将磁铁移到 C 槽。',
        '按 A 走到左侧蓝光「回相片桌」，按 E 返回。点击磁铁轨道右侧的 C 槽。',
      )
    }
    return guide('upper-iron-climb', '连斩高层铁铃登顶', 'C 槽已对齐高层铁铃，起跳按住 D 与 J 连斩登上五层！')
  }

  if (sim.section < 2 && sim.player.x < 2060) {
    if (t.sketchBlocking) {
      return guide(
        'tower-sketch-wall',
        '废稿拱门 I 挡住了花苞',
        '向左走到蓝光「回相片桌」按 E 回桌，用橡皮擦掉废稿 I。',
        '向左走到蓝光「回相片桌」按 E 返回桌面，在 2D 画片旁按 E 拿起橡皮擦涂擦。',
      )
    }
    return sim.season !== 'spring'
      ? guide('tower-spring', '借右侧花苞继续向上', '按 1 切换春风，踩右侧粉色花苞弹上二层。', '按 1 切换春风，踩上粉色花苞随气流升上二层。')
      : guide('tower-bud', '借花风登上二层石台', '向右经过粉色花苞，顺着上升气流落在右上方石台。')
  }

  if (sim.player.on?.id === 2 || sim.section === 2) {
    const g0 = t.glass[0]!
    if (g0.broken && !p.watch) {
      return guide(
        'need-watch',
        '脆风铃刚刚碎裂了',
        '去左侧蓝光「回相片桌」按 E 回桌，爬上右侧书堆取表。',
        '走回左侧蓝光「回相片桌」按 E 返回桌面，用 1 春风搭起书堆旁的纸阶登台取手表。',
      )
    }
    if (t.iceBlocking && !g0.restoring) {
      return guide(
        'tower-summer-ice',
        '前方冰障与垂冰挡路',
        '按 2 切换夏风，融化冰墙和垂冰。',
        '按 2 切换夏风融化冰障与垂冰，等风铃完整后向右起跳。',
      )
    }
    if (g0.restoring) return guide('glass-restoring-1', '碎片正在倒流合拢', '等金色风铃复原，再向右起跳挥杖（空中可借荷叶中转）。')
    if (g0.broken) {
      return guide('glass-rewind-1', '回溯刚刚碎裂的脆风铃', '按 K 或右键复原脆风铃，等碎片合拢再起跳。', '靠近金色碎片按 K，等铃身合拢再向右起跳，按住 D 和 J。')
    }
    return guide('glass-cross-1', '连斩复原的脆风铃', '向右起跳，按住 D 与 J 连斩登上三层石台。')
  }

  const weaverAlive = t.spirits[1]!.state !== 'defeated'
  if (weaverAlive && (sim.player.on?.id === 3 || sim.section === 3)) {
    return guide(
      'tower-weaver',
      '击败拦路的折光纺瓣',
      '三层石台有折光纺瓣盘旋——按 J 挥杖，或看准晶体花瓣按 J 弹反破灵。',
      '在它发光蓄力时按 J 可直接破招，或挥剑弹反飞来的晶体花瓣一击击散。',
    )
  }

  const g1 = t.glass[1]!
  if (g1.restoring) return guide('glass-restoring-2', '碎片正在倒流合拢', '等铃身复原后借顺风与脆叶台跃向四层。')
  if (g1.broken) {
    return guide(
      'glass-rewind-2',
      '回溯上层脆风铃',
      p.watch ? '靠近碎片按 K 回溯，等铃铛复原后按 3 切秋风。' : '在左侧蓝光「回相片桌」按 E 回桌，去书堆上拿手表。',
      p.watch ? '靠近碎片按 K，再按 3 切秋风。向右跳起，按住 D + J 击铃。' : '回桌后按 1 升起纸阶，跳上书堆按 E 取表。',
    )
  }
  if (sim.season !== 'autumn') {
    return guide(
      'tower-autumn',
      '借顺风飞跃宽沟',
      '按 3 切换秋风，向右跳起，按住 D + J 借风击铃。',
      '按 3 切换秋风激活金秋顺风通道，再起跳连斩风铃（途中可踏脆叶台）登上四层。',
    )
  }
  return guide('tower-climb-4', '顺风连斩登上四层', '向右起跳，按住 D 与 J 借秋风顺风道登上四层石台。')
}
