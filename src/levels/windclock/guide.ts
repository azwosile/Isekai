import { ARCHIVE, TABLETOP_ANCHORS as A } from '../../world3d/tabletop-anchors.ts'
import type { DeskWorld } from './desk.ts'
import type { BellTower } from './tower.ts'

export interface Guide {
  part: number
  title: string
  tip: string
  pin?: { x: number; y: number; z: number } | undefined
  label?: string
}

const bridge = { x: 0.18, y: 0.874, z: 6.57 }
const photo = { x: 0.44, y: 1.48, z: 4.25 }
const shelf = { x: -1.105, y: 2.075, z: 4.58 }
const atMagnet = { ...A.props.magnet, y: 0.868 }

export function deskGuide(d: DeskWorld): Guide {
  const p = d.progress
  if (p.collected) return { part: 6, title: '轮廓蓝图已收录', tip: 'T  切换等身希尔薇娅，探索白潮客厅' }
  if (!p.remote) return {
    part: 1, title: '取回空调遥控器', tip: '墙上的蓝图太高了，试试让相片乘风。',
    pin: { ...ARCHIVE.remote, y: 1.00 }, label: '遥控器',
  }
  if ((d.atCabinet || d.crossing) && !p.watch) return {
    part: 1, title: '回桌面拾取手表', tip: '按 2 架桥，沿纸桥向后走回相片桌。', pin: bridge, label: '返回桌面',
  }
  if (!p.watch) return {
    part: 1, title: '找到停在 02:17 的手表', tip: '它可以让一件物品回到几秒前。',
    pin: A.props.pocketWatch, label: '金色手表',
  }
  if (!p.aligned) {
    if (d.atCabinet || d.crossing) return {
      part: 2, title: '回桌面调整磁铁', tip: '按 2 架桥，向后走回相片桌。', pin: bridge, label: '返回桌面',
    }
    return {
      part: 2, title: p.slot === 'none' ? '推动马蹄磁铁' : '把铁铃拉到虚线圈里',
      tip: p.slot === 'none' ? d.atRail ? '按 E，看看画中的两只铁铃怎么移动。' :
        '走近磁铁，观察桌上相片里的两只铁铃。' : '在轨道边继续按 E，试试中间的 B 槽。',
      pin: p.slot === 'none' ? (d.atRail ? undefined : atMagnet) : { ...ARCHIVE.rail.slot_b, y: 0.896 },
      label: p.slot === 'none' ? '马蹄磁铁' : 'B 槽',
    }
  }
  if (p.level < 2) {
    if (!p.mounted && p.wind !== 'summer') return {
      part: 3, title: '把相片送上软木板', tip: '1 春风托起纸阶，2 夏风送出相片并铺平纸桥。',
      pin: d.field.wall.now, label: '入画相片',
    }
    if (!p.mounted) return {
      part: 3, title: '相片正在飞向墙面', tip: '让夏风持续吹到金夹扣住相片。', pin: d.field.wall.now, label: '飞向软木板',
    }
    if (d.atCabinet) return {
      part: 3, title: '进入墙上的相片', tip: '站在相片下方的蓝光接纸台附近，按 E 入画。',
      pin: d.nearby() === 'enter' ? undefined : photo, label: '回声钟塔',
    }
    if (p.wind !== 'summer' && p.wind !== 'spring' && !(p.frozen && d.field.papers[0]!.now.z < 6.55)) return {
      part: 3, title: '重新架起纸桥', tip: '切回 2 夏风，等相片铺平。', pin: bridge, label: '纸桥入口',
    }
    const lined = d.crossing || (Math.abs(d.pos.x - 0.18) < 0.215 && d.pos.z < 6.96)
    return {
      part: 3, title: '沿纸桥前往软木板',
      tip: p.wind === 'spring' ? '空格跳上纸阶，或按 2 切为平桥。' : lined ? '朝前走到相片下方，按 E 入画。' : '对准 B 槽，按 W 走过青色纸桥。',
      pin: lined ? photo : bridge, label: lined ? '回声钟塔' : '纸桥入口',
    }
  }

  if (!d.atCabinet) return {
    part: 5, title: '回到墙边的接纸台', tip: '按 2 架桥，或按 B 回到接纸台。', pin: ARCHIVE.pad, label: '接纸台',
  }
  const lift = d.field.lift
  if (d.platform === 'shelf') return { part: 6, title: '收下轮廓蓝图', tip: '这一次，照片里有了深度。', pin: shelf, label: '轮廓蓝图' }
  if (d.platform === 'clip' || d.platform === 'ruler' || d.pos.y > 1.44 || (d.onLift && d.pos.y >= 1.37)) {
    const fromLift = d.onLift
    return {
      part: 6, title: fromLift ? '跳上左侧铁尺' : d.platform === 'ruler' ? '再跳上长尾夹' : '取回高处的蓝图',
    tip: fromLift && !p.frozen ? '按 4 定格，向左移动时按空格跳跃。' : '向左移动时按空格，逐级跳上金边平台。',
      pin: shelf, label: '轮廓蓝图',
    }
  }
  if (p.wind !== 'autumn') return {
    part: 5, title: '让金边相纸升空', tip: '按 3 切秋风，在金边纸落下的位置等它。',
    pin: ARCHIVE.lift, label: '回溯相纸',
  }
  if (lift.reversing) return {
    part: 5, title: '跟随相纸回到高处', tip: '站稳，升至最高处可按 4 定格。', pin: shelf, label: '轮廓蓝图',
  }
  const inside = lift.covers(d.pos.x, d.pos.z, 0.005)
  return {
    part: 5, title: !inside ? '站到金边纸的落点' : d.onLift ? '回溯脚下的相纸' : '等相纸落到脚下',
    tip: inside ? '相纸落地时按 K 或鼠标右键，跟着它升起。' : '从接纸台向左走到金表标记处。',
    pin: inside ? undefined : ARCHIVE.lift, label: '落点',
  }
}

export function towerGuide(t: BellTower): Guide {
  const p = t.progress
  const sim = t.sim
  const node = t.node
  const guide = (title: string, tip: string): Guide => ({ part: 4, title, tip })
  if (t.nearGate) return guide('启动小型打印终端', '按 E 回到软木板下的接纸台。')
  if (p.level === 2) {
    if (t.guardDown) return guide('前往打印终端', '向右走到蓝光石碑前，按 E 成型。')
    return sim.season !== 'winter' ? guide('冻住留影守卫', '4 冬风覆住荆棘，冻结前方的守卫。') :
      guide('斩碎冰封的守卫', '向右走，靠近时按 J 挥斩。')
  }
  if (node) {
    if (node.level === 1 && !t.ironLit) return guide('两只铁铃都要响起', '按 B 重试，起跳时持续按住 D 和 J。')
    if (node.level === 2 && !t.glass.every(g => g.struck)) return guide('还有玻璃铃没有响起', '按 B 回到上一个落脚点，用 K 复原碎铃。')
    return guide('接通磁吸点 ' + (node.level === 1 ? 'Ⅰ' : 'Ⅱ'), '按 E，让相纸外的' + node.label + '沿轨道升起。')
  }
  if (p.level === 0) return guide('敲响两只铁风铃', '向右跑，空格起跳后持续按住 D 和 J 连斩。')
  if (sim.section < 2 && sim.player.x < 1980) {
    return sim.season !== 'spring' ? guide('唤醒右侧花苞', '按 1 切换春风，沿花苞向上攀升。') :
      guide('借花风登上高台', '按住 D 经过粉色花苞，落在右上方石台。')
  }
  if (t.glass.some(g => g.restoring)) return guide('碎片正在合拢', '等铃身复原，再向右挥斩。')
  if (t.nearestGlass()) return guide('复原金色碎铃', '按 K 或鼠标右键，让这一只铃回到破碎前。')
  return guide('沿钟塔继续攀升', '向右靠近，持续按住 D 和 J，接力飞向下一座石台。')
}
