import type { Narrator } from '../../shared/audio/narrator.ts'
import type { DeskWorld } from './desk.ts'
import { SKETCH_WALLS, SKETCH_WALL, type BellTower } from './tower.ts'
import { ARCHIVE, TABLETOP_BOUNDS } from '../../world3d/tabletop-anchors.ts'

export function windNarration(voice: Narrator, d: DeskWorld, paper: () => boolean, savedLeaves = false) {
  const p = d.progress
  let deskTime = 0, seenTime = 0, failures = 0
  let jumped = false, lastJumps = d.jumps, crossed = false
  let erased = 0
  let visitedBank = false, halfway = false, bridgeReady = false
  let removals = 0, recoveries = d.recoveries, magnetMoved = -1, aligned = false
  const intact = new Set<number>()
  let waitingAtCamera = 0
  let previousX: number | undefined
  const onDesk = () => !paper() && !p.projected
  const needMagnet = () => p.level === 0 && !p.aligned
  const climbing = () => onDesk() && p.terminalPrinted && p.watch && !p.collected && d.atCabinet
  const low = () => d.platform === 'pad' || d.platform === 'cabinet'

  let kCount = 0, firstVisit = true, earlyMagnet = false, earlyWatch = false
  let firstNode = false, wrongReturns = 0, returnLevel = -1
  let firstDoorWait = 0, stillAtDoor = false, secondDoorSeen = false
  let cleanUntil = -1, cleanTime = 0, afterClean = 0
  let lastSlot = p.slot, atB = 0, away = 0, returned = 0, wasAtCamera = false
  let firstBreak: number | undefined, glassWait = 0, fastRepair = false
  let emptyTrips = 0, missedRides = 0, riding = false, rodeToTop = false, wasRising = false
  let shatters = 0, defeated = false
  function pressK() {
    if (p.watch || crossed || p.mounted || p.wind === 'summer') { kCount = 0; return }
    if (++kCount >= 3) voice.aside('bxN01', () => onDesk() && !p.watch && !crossed && !p.mounted && p.wind !== 'summer')
  }
  function returning(t: BellTower) {
    if (!t.node) return
    if (returnLevel !== p.level) wrongReturns = 0
    returnLevel = p.level
    wrongReturns++
  }
  function cleanStroke() { cleanUntil = deskTime + 0.25 }
  function liftDialogue() {
    const lift = d.field.lift
    const high = lift.phase === 'hold'
    if (lift.reversing && !wasRising) riding = d.onLift
    if (lift.reversing && d.onLift) riding = true
    if (wasRising && high && !riding && !d.onLift) {
      emptyTrips++
      voice.aside(emptyTrips >= 2 && voice.finished('bxN11') ? 'bxN11a' : 'bxN11',
        () => climbing() && low() && !d.onLift)
    }
    wasRising = lift.reversing
    if (high && d.onLift && riding) rodeToTop = true
    if (!climbing() || p.frozen || ['ruler', 'clip', 'shelf'].includes(String(d.platform))) {
      rodeToTop = false
      missedRides = 0
    }
    if (rodeToTop && d.onGround && low()) {
      rodeToTop = false
      if (++missedRides >= 2) voice.aside('bxN12', () => climbing() && !p.frozen && low())
    }
  }

  function bridge(ready: boolean) {
    if (visitedBank || p.mounted || voice.finished('bx08') || voice.finished('bx09')) return
    if (d.atCabinet && d.onGround) visitedBank = true
    if (d.inRecovery || d.recoveries !== recoveries || !ready) halfway = false
    recoveries = d.recoveries
    const home = () => onDesk() && !visitedBank && !p.mounted && !d.inRecovery &&
      d.onGround && !d.atCabinet && d.pos.z >= TABLETOP_BOUNDS.minZ
    if (ready && d.onGround && d.crossing && d.pos.z <= (TABLETOP_BOUNDS.minZ + ARCHIVE.cabinet.maxZ) / 2) {
      halfway = true
    }
    if (home()) {
      if (halfway) {
        voice.aside('bx08', () => home() && bridgeReady && (voice.finished('b02') || voice.active === 'b02') && !voice.finished('bx09'))
      } else if (bridgeReady && p.wind !== 'summer' && ++removals >= 2) {
        voice.aside('bx09', () => home() && p.wind !== 'summer' && !voice.finished('bx08'))
      }
      halfway = false
    }
    bridgeReady = ready
  }

  function desk(dt: number, tower?: BellTower, erasing = false) {
    previousX = undefined
    deskTime += dt
    firstDoorWait = glassWait = 0
    stillAtDoor = false
    const selfie = () => onDesk() && !p.mounted && d.nearby() === 'enter'
    if (!p.mounted && voice.finished('b03') && !selfie())
      voice.aside('bxN02', () => onDesk() && !p.mounted && !selfie())
    returned = voice.finished('bxN02') && selfie() ? returned + dt : 0
    if (returned >= 3) voice.aside('bxN02a', selfie)
    const wrongB = () => onDesk() && p.level === 1 && p.sawUpperIronGap && p.aligned
    atB = wrongB() && d.atRail ? atB + dt : 0
    if (wrongB() && (lastSlot !== p.slot || atB >= 6)) voice.aside('bxN10', wrongB)
    lastSlot = p.slot
    if (erasing && cleanUntil >= deskTime) {
      cleanTime += dt
      if (voice.finished('bxN07')) afterClean += dt
      if (cleanTime >= 4) voice.aside('bxN07', () => onDesk() && cleanUntil >= deskTime)
      if (afterClean >= 1) voice.aside('bxN07a', () => onDesk() && cleanUntil >= deskTime)
    } else cleanTime = afterClean = 0
    liftDialogue()
    seenTime = 0
    // Spring steps also have phase "bridge". Check all six final summer poses.
    const ready = p.wind === 'summer' && d.field.papers.every(sheet => sheet === d.field.lift || sheet === d.field.wall ||
        (sheet.solid && Math.abs(sheet.now.z - sheet.config.summer.z) < 0.01 &&
        Math.abs(sheet.now.x - sheet.config.summer.x) < 0.01))
    bridge(ready)
    if (ready && !p.mounted) {
      crossed = true
      voice.say('b02', () => onDesk() && !p.mounted && bridgeReady)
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
    const amount = p.eraseRatios[0] + p.eraseRatios[1]
    if (amount > erased) voice.say('b07', onDesk)
    erased = amount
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
    if (p.visitedTower && p.triedUnalignedIron && p.level === 0) {
      // Passing through B during a quick drag does not count. Wait for
      // all three arcs to turn cyan in the animated desk preview.
      if (p.aligned) {
        magnetMoved = -1
        aligned = !!tower?.lowerArcsConnected
      } else if (aligned) {
        aligned = false
        magnetMoved = 0
      } else if (magnetMoved >= 0) magnetMoved += dt
      if (magnetMoved >= 2) {
        magnetMoved = -1
        voice.aside('bx10', () => onDesk() && needMagnet())
      }
    }
    if (climbing() && d.onLift && d.field.lift.reversing) {
      voice.aside('bx13', () => climbing() && d.onLift && (d.field.lift.reversing || d.field.lift.phase === 'hold'))
    }
    if (p.collected) voice.say('b10', onDesk)
    const atCamera = () => onDesk() && d.nearby() === 'project'
    waitingAtCamera = voice.finished('b10') && atCamera() ? waitingAtCamera + dt : 0
    if (savedLeaves && voice.finished('b10') && p.collected && d.crossing)
      voice.aside('bxN13', () => onDesk() && p.collected && !atCamera())
    if (voice.finished('bx14') && !atCamera() && wasAtCamera) away = dt
    else if (!atCamera() && away > 0) away += dt
    else away = 0
    wasAtCamera = atCamera()
    if (away >= 5) voice.aside('bxN14', () => onDesk() && !atCamera())
    if (voice.finished('bxN14') && waitingAtCamera >= 3) voice.aside('bxN14a', atCamera)
    if (waitingAtCamera >= 3) voice.aside('bx14', atCamera)
  }

  function tower(dt: number, t: BellTower, view: { cam: number; lift: number; width: number; height: number }) {
    waitingAtCamera = 0
    magnetMoved = -1
    aligned = false
    if (firstVisit) {
      firstVisit = false
      earlyMagnet = p.aligned && !p.triedUnalignedIron && p.level === 0
      earlyWatch = p.watch
    }
    if (earlyMagnet && p.aligned && p.level === 0) {
      const early = () => paper() && p.aligned && p.level === 0
      voice.aside('bxN03', early)
      if (earlyWatch && voice.finished('bxN03')) voice.aside('bxN03a', early)
    }
    if (t.node && wrongReturns >= 2 && returnLevel === p.level)
      voice.aside('bxN04', () => paper() && !!t.node && p.level === returnLevel)
    if (p.level === 0) firstNode = true
    if (firstNode && p.level === 1 && t.sim.section === 1)
      voice.aside('bxN05', () => paper() && t.sim.section === 1 && p.level === 1)
    voice.say('b04', paper)
    if (p.triedUnalignedIron && needMagnet()) voice.say('b04a', () => paper() && needMagnet())
    if (p.sawSketchWall && !p.sketchErased) {
      const blocked = () => paper() && !p.sketchErased
      voice.say('b06', blocked)
      stillAtDoor = t.sim.player.on?.id === 1 && Math.abs(t.sim.player.x - SKETCH_WALL.x) < 210 &&
        Math.abs(t.sim.player.vx) < 1 && t.sim.player.strike <= 0 && t.sketchThuds === 0
      firstDoorWait = voice.finished('b06') && stillAtDoor ? firstDoorWait + dt : 0
      if (firstDoorWait >= 5) voice.aside('bxN06', () => blocked() && stillAtDoor && !voice.finished('b06a'))
      if (t.sketchThuds >= 3) voice.say('b06a', () => blocked() && !voice.finished('bxN06'))
    }
    const enemy = t.spirits[0]!
    const nearby = () => paper() && enemy.state !== 'defeated' &&
      Math.abs(enemy.x - t.sim.player.x) < 480 && Math.abs(enemy.y - t.sim.player.y) < 280 &&
      enemy.x >= view.cam && enemy.x <= view.cam + view.width &&
      enemy.y + view.lift > 0 && enemy.y + view.lift < view.height
    const fighting = () => nearby() || t.spirits.some(s =>
      s.state !== 'defeated' && (s.state !== 'patrol' ||
        (Math.abs(s.x - t.sim.player.x) < 480 && Math.abs(s.y - t.sim.player.y) < 280)))
    const player = t.sim.player
    if (player.on?.id === 5 && Math.abs(player.x - SKETCH_WALLS[1].x) < 210) {
      const nearDoor = () => paper() && player.on?.id === 5 && Math.abs(player.x - SKETCH_WALLS[1].x) < 260
      if (!p.sketch2Erased) {
        secondDoorSeen = true
        if (voice.finished('bxN06')) voice.aside('bxN06a', () => nearDoor() && !p.sketch2Erased)
      } else if (!secondDoorSeen && !p.sawSketchWall2) voice.aside('bxN06b', nearDoor)
    }
    if (t.spiritShatters > shatters) defeated = true
    shatters = t.spiritShatters
    if (defeated && !fighting() && player.on && !t.canRewindGlass)
      voice.aside('bxN08', () => paper() && !fighting() && !!player.on && !t.nearGate && !t.canRewindGlass)
    const glass = t.glass[0]!
    if (glass.broken && !glass.restoring && firstBreak === undefined) firstBreak = t.sim.clock
    if (glass.restoring && firstBreak !== undefined && t.sim.clock - firstBreak <= 3) fastRepair = true
    const byGlass = () => paper() && p.watch && glass.broken && !glass.restoring && t.canRewindGlass && !fighting()
    glassWait = byGlass() ? glassWait + dt : 0
    if (glassWait >= 6) voice.aside('bxN09', byGlass)
    const exitX = SKETCH_WALL.x + SKETCH_WALL.w
    if (p.sketchErased && previousX !== undefined && previousX < exitX &&
        player.x >= exitX && player.y > SKETCH_WALL.y && player.y <= SKETCH_WALL.y + SKETCH_WALL.h + 4) {
      if (!fighting()) voice.aside('bx11', () => paper() && !fighting() && player.x >= exitX && t.sim.section === 1)
    }
    previousX = player.x
    // A restoration missed in combat may be retried on the next actual
    // repair. Never play a delayed reaction just because combat ended.
    for (const bell of t.glass) {
      if (bell.broken || !bell.restored) intact.delete(bell.id)
      else if (p.watch && !intact.has(bell.id)) {
        intact.add(bell.id)
        if (fastRepair && bell === glass) {
          fastRepair = false
          if (!fighting()) voice.aside('bxN09a', () => paper() && !bell.broken && !fighting())
        } else if (!fighting()) voice.aside('bx12', () => paper() && !bell.broken && !fighting())
      }
    }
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
  return { desk, tower, pressK, returning, cleanStroke }
}
