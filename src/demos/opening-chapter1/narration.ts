import type { Narrator } from '../../shared/audio/narrator.ts'
import type { SeasonId, SeasonSimulation, SimEvent } from '../../world2d/season-course.ts'
import { BEDROOM_DESK_LANDMARK, BEDROOM_RUG_SPAWN, classifyRoomZone, type OpeningPhase } from './state-machine.ts'

export function openingNarration(voice: Narrator, phase: () => OpeningPhase) {
  let bedroom = 0, bedside = 0, waiting = 0, hits = 0
  let left = false, living = false, cameraSeen = false
  const roaming = () => phase() === 'roam'
  const inCourse = () => phase() === 'level1'

  let waving = false, lowered = false
  let roomIndex = -1, previous: SeasonId | undefined
  let turns: { season: SeasonId; at: number; x: number; y: number }[] = []
  let wrongSeason = 0, frozenAt: number | undefined, onIce = false

  let extraWaves = 0, atSpare = 0, back = 0
  let failures = 0, encouragedRoom = -1, melts = 0, againstWind = 0, resisted = 0
  let melt = false, leafBroke = false, swing = 0, misses = 0, pendingSwing = false
  let picked = 0, badWind = false
  function seam(dt: number, axis: number) {
    back = axis < 0 && voice.finished('a04') ? back + dt : 0
    const backwards = () => phase() === 'seam' && back > 0
    if (!voice.finished('axN03')) {
      if (back >= 1) voice.aside('axN03', backwards)
      if (voice.active === 'axN03') back = 0
    } else if (back >= 5) voice.aside('axN03a', backwards)
  }

  function terminal(wait: number) {
    if (roomIndex === encouragedRoom && voice.finished('axN09')) voice.aside('axN09a', inCourse)
    if (wait >= 6) voice.aside('axN10', inCourse)
    if (voice.finished('axN10', 8)) voice.aside('axN10a', inCourse)
  }

  function roam(dt: number, x: number, z: number, cameraVisible: boolean, wave = false) {
    if (wave && !waving) {
      if (voice.finished('axN01')) {
        if (++extraWaves >= 3) voice.aside('axN01a', roaming)
      } else if (voice.finished('ax02') && !voice.finished('ax02', 10)) {
        voice.aside('axN01', () => roaming() && waving)
      } else if (!voice.finished('ax01')) {
        voice.aside('ax01', () => roaming() && waving)
      } else if (lowered && !voice.finished('ax01', 10)) {
        voice.aside('ax02', () => roaming() && waving)
      }
    }
    if (!wave && waving && voice.finished('ax01')) lowered = true
    waving = wave
    const zone = classifyRoomZone(x, z)
    atSpare = zone === 'bedroom' && voice.finished('a02b') &&
      Math.hypot(x - BEDROOM_DESK_LANDMARK.x, z - BEDROOM_DESK_LANDMARK.z) < 1.15 ? atSpare + dt : 0
    if (atSpare >= 4) voice.aside('axN02', () => roaming() && atSpare >= 4)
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
    if (ev.type === 'season') melt = onIce && ev.season === 'spring'
    if (ev.type === 'leaf') picked = ev.total
    if (ev.type === 'bellHit') misses = 0
    if (ev.type === 'roomClear') {
      if (ev.id === '4-1' && voice.finished('axN08')) voice.aside('axN08a', inCourse)
      else if (encouragedRoom === ev.room && voice.finished('axN09')) voice.aside('axN09a', inCourse)
    }
    if (ev.type === 'roomEnter') {
      failures = resisted = 0
      againstWind = 0
      badWind = false
      melt = false
    }
    if (ev.type === 'respawn' || ev.type === 'roomEnter') {
      misses = 0
      pendingSwing = false
      swing = sim.player.swing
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
    const id = sim.rooms[room]?.id
    if (ev.reason !== 'manual' && ++failures >= 5 && !voice.busy && !voice.finished('axN09')) {
      encouragedRoom = room
      voice.aside('axN09', () => here() && failures >= 5)
    }
    if (id === '1-1' && ev.reason === 'water' && melt) {
      melts++
      voice.aside(melts > 1 && voice.finished('axN04') ? 'axN04a' : 'axN04', here)
    }
    if (id === '2-2' && ev.reason === 'fall' && badWind && ++resisted >= 2)
      voice.aside('axN07', () => here() && sim.roomHitBellIds.length < 2)
    if (id === '4-1' && ev.reason === 'fall' && leafBroke && voice.finished('a09a'))
      voice.aside('axN08', here)
    melt = leafBroke = false
    againstWind = 0
    badWind = false
    if (ev.reason === 'fall') voice.say('a06a', here)
    if (ev.reason === 'thorns' && sim.rooms[room]?.id === '3-1') voice.say('a09', here)
  }

  function course(sim: SeasonSimulation, dt = 0, leftHeld = false) {
    const room = sim.rooms[sim.roomIndex]!
    const here = () => inCourse() && sim.roomIndex === room.index && !sim.nearTerminal
    const x = sim.player.x - room.originX
    if (room.index !== roomIndex) {
      previous = sim.season
      roomIndex = room.index
      turns = []
    }
    const p = sim.player
    if (p.on && p.on.kind !== 'crumbling' && picked) {
      // The 6th leaf sits on 6-2's final mid-air arc, so the only landing after it is the printer
      // slab, which sets nearTerminal on the same tick. Count that stand as the safe landing for
      // axN05a; otherwise the "all six leaves" line (and savedLeaves) is unreachable on a clean run.
      const safe = () => inCourse() && !!p.on && p.on.kind !== 'crumbling' &&
        (!sim.nearTerminal || p.on === room.terminal?.slab)
      if (!voice.finished('axN05')) voice.aside('axN05', safe)
      else if (picked === 6) voice.aside('axN05a', safe)
    }
    if (room.id === '2-2' && sim.season === 'autumn' && sim.roomHitBellIds.length === 1 && leftHeld && !p.on)
      againstWind += dt
    else againstWind = 0
    if (againstWind >= 0.3) badWind = true
    if (p.swing !== swing) {
      swing = p.swing
      pendingSwing = voice.finished('a07') && sim.bells.some(b => Math.hypot(p.x - b.x, p.y - 44 - b.y) < 270)
      if (!pendingSwing) misses = 0
    }
    if (pendingSwing && (p.hit || p.strike <= 0)) {
      pendingSwing = false
      misses = p.hit ? 0 : misses + 1
    }
    if (misses >= 3 && p.on) voice.aside('axN06', () => here() && misses >= 3 && !!p.on)
    if (p.on && p.on.kind !== 'water') melt = false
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
            s.x >= room.originX && s.x < room.originX + room.width)) {
          leafBroke = true
          voice.say('a09a', here)
        }
        break
      case '6-2':
        voice.say('a10', here)
        break
    }
  }

  return { roam, event, course, seam, terminal }
}
