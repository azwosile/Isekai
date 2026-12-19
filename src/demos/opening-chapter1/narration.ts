import type { Narrator } from '../../shared/audio/narrator.ts'
import type { SeasonId, SeasonSimulation, SimEvent } from '../../world2d/season-course.ts'
import { BEDROOM_RUG_SPAWN, classifyRoomZone, type OpeningPhase } from './state-machine.ts'

export function openingNarration(voice: Narrator, phase: () => OpeningPhase) {
  let bedroom = 0, bedside = 0, waiting = 0, hits = 0
  let left = false, living = false, cameraSeen = false
  const roaming = () => phase() === 'roam'
  const inCourse = () => phase() === 'level1'

  let waving = false, lowered = false
  let roomIndex = -1, previous: SeasonId | undefined
  let turns: { season: SeasonId; at: number; x: number; y: number }[] = []
  let wrongSeason = 0, frozenAt: number | undefined, onIce = false

  function roam(dt: number, x: number, z: number, cameraVisible: boolean, wave = false) {
    if (wave && !waving) {
      if (!voice.finished('ax01')) {
        voice.aside('ax01', () => roaming() && waving)
      } else if (lowered && !voice.finished('ax01', 10)) {
        voice.aside('ax02', () => roaming() && waving)
      }
    }
    if (!wave && waving && voice.finished('ax01')) lowered = true
    waving = wave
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
    if (ev.type === 'respawn' || ev.type === 'roomEnter') {
      turns = []
      wrongSeason = 0
      frozenAt = undefined
      onIce = false
      previous = sim.season
    }
    if (ev.type === 'jump') frozenAt = undefined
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
    if (room.index !== roomIndex) {
      previous = sim.season
      roomIndex = room.index
      turns = []
    }
    const changed = previous && previous !== sim.season
    if (turns.length) {
      turns = turns.filter(t => sim.clock - t.at <= 5 &&
        Math.hypot(sim.player.x - t.x, sim.player.y - t.y) <= 48)
    }
    if (previous && changed && voice.finished('a06')) {
      turns.push({ season: previous, at: sim.clock, x: sim.player.x, y: sim.player.y })
      const first = turns.findIndex(t => t.season === sim.season)
      if (first >= 0 && new Set(turns.slice(first).map(t => t.season)).size === 4) {
        const start = turns[first]!
        voice.aside('ax03', () => here() && Math.hypot(sim.player.x - start.x, sim.player.y - start.y) <= 48)
        turns = []
      }
    }
    previous = sim.season
    switch (room.id) {
      case '1-1':
        if (sim.player.x >= room.entryX + 85) voice.say('a06', () => here() && hits === 0)
        if (x >= 785 && hits === 0) voice.say('a07', () => here() && hits === 0)
        // Each uninterrupted wait on the frozen bank is a new opportunity.
        if (sim.season === 'winter' && sim.player.on?.label === '霜岸') {
          frozenAt ??= sim.clock
          if (sim.clock - frozenAt >= 4) {
            voice.aside('ax04', () => here() && frozenAt !== undefined && sim.clock - frozenAt >= 4)
          }
        } else frozenAt = undefined
        if (sim.player.on?.kind === 'water' && sim.season === 'winter') onIce = true
        else if (onIce && sim.player.on) {
          onIce = false
          if (sim.player.on.label === '花岸' && voice.finished('ax04') && !voice.busy) {
            voice.aside('ax05', () => here() && sim.player.on?.label === '花岸')
          }
        }
        break
      case '2-2':
        if (x >= 180) voice.say('a08', () => here() && sim.season !== 'autumn' && sim.roomHitBellIds.length < 2)
        if (changed && voice.finished('a08')) {
          if (sim.season === 'autumn' || sim.roomHitBellIds.length >= 2) wrongSeason = 0
          else if (++wrongSeason >= 2) {
            wrongSeason = 0
            voice.aside('ax06', () => here() && sim.season !== 'autumn' && sim.roomHitBellIds.length < 2)
          }
        }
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
