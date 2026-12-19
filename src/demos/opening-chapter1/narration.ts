import type { Narrator } from '../../shared/audio/narrator.ts'
import type { SeasonSimulation, SimEvent } from '../../world2d/season-course.ts'
import { BEDROOM_RUG_SPAWN, classifyRoomZone, type OpeningPhase } from './state-machine.ts'

export function openingNarration(voice: Narrator, phase: () => OpeningPhase) {
  let bedroom = 0, bedside = 0, waiting = 0, hits = 0
  let left = false, living = false, cameraSeen = false
  const roaming = () => phase() === 'roam'
  const inCourse = () => phase() === 'level1'

  function roam(dt: number, x: number, z: number, cameraVisible: boolean) {
    const zone = classifyRoomZone(x, z)
    if (!left) {
      bedroom += dt
      bedside = Math.hypot(x - BEDROOM_RUG_SPAWN.x, z - BEDROOM_RUG_SPAWN.z) < 1.65 ? bedside + dt : 0
      if (zone === 'living') left = true
      if (bedroom >= 15) voice.say('a01a', () => roaming() && !left)
      if (bedside >= 30 && voice.finished('a01a', 5)) {
        voice.say('a01b', () => roaming() && !left && bedside >= 30)
      }
    }
    // Remember the last side of the doorway, including multi-frame crossings.
    if (zone === 'bedroom' && living) {
      living = false
      waiting = 0
      voice.say('a02b', () => roaming() && !living)
    }
    if (zone === 'living') {
      living = true
      if (cameraVisible) cameraSeen = true
      if (cameraSeen) voice.say('a02', () => roaming() && living)
      if (voice.finished('a02')) waiting += dt
      if (waiting >= 15) voice.say('a02a', () => roaming() && living)
    }
  }

  function event(ev: SimEvent, sim: SeasonSimulation) {
    if (ev.type === 'bellHit' && ++hits === 2) voice.say('a07a', inCourse)
    if (ev.type !== 'respawn') return
    const room = sim.roomIndex
    const here = () => inCourse() && room === sim.roomIndex
    if (ev.reason === 'fall') voice.say('a06a', here)
    if (ev.reason === 'thorns' && sim.rooms[room]?.id === '3-1') voice.say('a09', here)
  }

  function course(sim: SeasonSimulation) {
    const room = sim.rooms[sim.roomIndex]!
    const here = () => inCourse() && sim.roomIndex === room.index && !sim.nearTerminal
    const x = sim.player.x - room.originX
    switch (room.id) {
      case '1-1':
        if (sim.player.x >= room.entryX + 85) voice.say('a06', () => here() && hits === 0)
        if (x >= 785 && hits === 0) voice.say('a07', () => here() && hits === 0)
        break
      case '2-2':
        if (x >= 180) voice.say('a08', () => here() && sim.season !== 'autumn' && sim.roomHitBellIds.length < 2)
        break
      case '4-1':
        if (sim.slabs.some(s => s.kind === 'crumbling' && s.brokenTimer > 0 &&
            s.x >= room.originX && s.x < room.originX + room.width)) voice.say('a09a', here)
        break
      case '6-2':
        voice.say('a10', here)
        break
    }
  }

  return { roam, event, course }
}
