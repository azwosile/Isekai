import type { Narrator } from '../../shared/audio/narrator.ts'
import type { DeskWorld } from './desk.ts'
import type { BellTower } from './tower.ts'

export function windNarration(voice: Narrator, d: DeskWorld, paper: () => boolean) {
  const p = d.progress
  let deskTime = 0, seenTime = 0, failures = 0
  let jumped = false, lastJumps = d.jumps, crossed = false, entered = false
  let rubbed = false
  const onDesk = () => !paper() && !p.projected
  const needMagnet = () => p.level === 0 && !p.aligned
  const climbing = () => onDesk() && p.terminalPrinted && p.watch && !p.collected && d.atCabinet
  const low = () => d.platform === 'pad' || d.platform === 'cabinet'

  function desk(dt: number) {
    deskTime += dt
    seenTime = 0
    // Spring steps also have phase "bridge". Check all six final summer poses.
    if (!crossed && d.field.papers.every(sheet => sheet === d.field.lift || sheet === d.field.wall ||
        (sheet.solid && Math.abs(sheet.now.z - sheet.config.summer.z) < 0.01 &&
        Math.abs(sheet.now.x - sheet.config.summer.x) < 0.01))) {
      crossed = true
      voice.say('b02', () => onDesk() && !p.mounted)
    }
    if (deskTime >= 5 && !crossed && !p.mounted) {
      voice.say('b01', () => onDesk() && !crossed && !p.mounted && p.wind !== 'summer')
    }
    if (!p.mounted && d.nearby() === 'enter') {
      voice.say('b03', () => onDesk() && !p.mounted && d.nearby() === 'enter')
    }
    if (p.visitedTower && needMagnet() && d.atRail) {
      voice.say('b05', () => onDesk() && needMagnet() && d.atRail)
    }
    if (!rubbed && p.eraseRatios.some(v => v > 0)) {
      rubbed = true
      voice.say('b07', onDesk)
    }
    // Only count actual jumps that land back below the lifted path. Walking
    // off an edge, jumping across the bridge or reaching the lift doesn't count.
    if (!climbing() || d.onLift || d.platform === 'ruler' || d.platform === 'clip' || d.platform === 'shelf') {
      failures = 0
      jumped = false
    } else {
      if (d.jumps > lastJumps) jumped = true
      if (jumped && d.onGround) {
        jumped = false
        failures = low() ? failures + 1 : 0
      }
      if (failures >= 2) voice.say('b09', () => climbing() && failures >= 2 && !d.onLift)
    }
    lastJumps = d.jumps
    if (p.collected) voice.say('b10', onDesk)
  }

  function tower(dt: number, t: BellTower, view: { cam: number; lift: number; width: number; height: number }) {
    if (!entered) {
      entered = true
      voice.say('b04', paper)
    }
    if (p.triedUnalignedIron && needMagnet()) voice.say('b04a', () => paper() && needMagnet())
    if (p.sawSketchWall && !p.sketchErased) {
      const blocked = () => paper() && !p.sketchErased
      voice.say('b06', blocked)
      if (t.sketchThuds >= 3) voice.say('b06a', blocked)
    }
    const enemy = t.spirits[0]!
    const nearby = () => paper() && enemy.state !== 'defeated' &&
      Math.abs(enemy.x - t.sim.player.x) < 480 && Math.abs(enemy.y - t.sim.player.y) < 280 &&
      enemy.x >= view.cam && enemy.x <= view.cam + view.width &&
      enemy.y + view.lift > 0 && enemy.y + view.lift < view.height
    seenTime = nearby() ? seenTime + dt : 0
    if (seenTime >= 2) voice.say('b08', nearby)
    // The glass shatters on the same terrace as the drifter. Don't give the
    // player a second task mid-fight, or send them back for a watch they have.
    if (p.sawBrokenGlass && !p.watch && enemy.state === 'defeated') {
      voice.say('b08a', () => paper() && !p.watch && t.glass.some(g => g.broken))
    }
    if (p.sawUpperIronGap && !p.upperAligned) {
      voice.say('b08b', () => paper() && p.level === 1 && !p.upperAligned)
    }
  }
  return { desk, tower }
}
