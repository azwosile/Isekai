// The original six-section route, translated from the level's two movement regression runs.
// Every action is a real input. This driver never writes a position, velocity or collectible flag.
import {
  COURSE_TERMINAL,
  findTargetBell,
  findTargetGuard,
  type SeasonInput,
  type SeasonSimulation,
  type SeasonId,
} from '../../world2d/season-course.ts'

export class Director {
  part = 0
  input(sim: SeasonSimulation): SeasonInput {
    const p = sim.player, x = p.x, k = p.on?.id
    const thresholds = [1660, 3820, 5600, 7870, 9430] as const
    if (this.part < 5 && p.on && sim.section > this.part && x >= thresholds[this.part]!) this.part++
    let season: SeasonId = 'winter', jump = false, dash = false, down = false, hold = true, hit = false
    let axis: 0 | 1 = 1
    const bell = !!findTargetBell(sim, 1, false) && !p.slashCD
    switch (this.part) {
      case 0:
        season = x >= 1280 ? 'spring' : 'winter'
        jump = k === 1 && x >= 960
        break
      case 1:
        season = x < 2740 ? 'summer' : 'autumn'
        jump = (k === 3 && x >= 1865) || (k === 4 && x >= 2110) || (k === 5 && x >= 2365)
        hold = x > 2400
        dash = !p.on && x >= 2410 && x <= 2500 && p.airDash > 0 && !p.bounce
        hit = bell
        break
      case 2:
        season = x < 4655 ? 'winter' : x < 5020 ? 'summer' : 'spring'
        jump = k === 7 && x >= 4595
        hit = bell
        break
      case 3:
        season = x < 6690 ? 'autumn' : x < 7015 ? 'winter' : x < 7350 ? 'autumn' : 'winter'
        jump = (k === 8 && x >= 5900) || (k === 9 && x >= 6135) || (k === 10 && x >= 6365)
        hold = false
        hit = bell
        break
      case 4:
        season = x < 8445 ? 'winter' : x < 8830 ? 'summer' : 'winter'
        if (bell) hit = true
        else if (findTargetGuard(sim) && sim.season === 'winter' && !p.slashCD) {
          hit = true
          down = !p.on
        } else {
          dash = !p.on && x >= 8455 && x <= 8500 && p.airDash > 0 && sim.season === 'summer' && !sim.bells[9]!.lit
        }
        break
      default:
        season = x < 9720 ? 'spring' : x < 10095 ? 'summer' : x < 10760 ? 'autumn' : 'winter'
        hit = bell || (!!findTargetGuard(sim) && sim.season === 'winter' && !p.slashCD)
        axis = x < COURSE_TERMINAL.x - 10 ? 1 : 0
    }
    return {
      axis,
      down,
      holdJump: hold,
      pressJump: jump,
      pressDash: dash,
      pressAttack: hit,
      setSeason: sim.season === season ? null : season,
    }
  }
}
