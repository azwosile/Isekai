import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  countCollectedLeaves,
  SEASON_ORDER,
  SECTION_TITLES,
  type SeasonId,
  type SeasonInput,
  type SimEvent,
} from '../../world2d/season-course.ts'
import {
  initStage,
  type Seam,
  type Stage,
} from '../passage-ep6/stage.ts'
import { AudioDirector } from '../passage-ep6/sound.ts'
import {
  arrival,
  clamp,
  smooth,
  startX,
} from '../passage-ep6/passage/paper.ts'
import { v } from '../passage-ep6/passage/workshop.ts'
import { resolveOpeningAsset } from './assets.ts'

export interface CutsceneBridge {
  readonly stage: Stage
  readonly audio: AudioDirector
  readonly seam: Seam
  readonly cutsceneStartEye: T.Vector3
  readonly cutsceneStartTarget: T.Vector3
  readonly tabletopPreviewGroup: T.Group
  readonly resetSeam: () => void
  readonly enterIdleRoomState: (clock: number) => void
  readonly refreshTabletopPreview: (clock: number, force?: boolean) => void
  readonly renderCutsceneFrame: (cutsceneTime: number) => void
  readonly stepSeam: (dt: number, axis: -1 | 0 | 1, cutsceneClock: number) => boolean
  readonly stepTravel: (dt: number, cutsceneClock: number) => boolean
  readonly prepareLevel1Run: (fresh?: boolean) => void
  readonly stepLevel1: (
    dt: number,
    sampleInput: () => SeasonInput,
    autoDemo: boolean,
    onEvent: (ev: SimEvent) => void,
  ) => void
  readonly retryLevel1Checkpoint: () => void
  readonly teleportLevel1ToTerminal: () => void
  readonly preparePrintReturn: () => void
  readonly renderPrintFrame: (printTime: number) => void
  readonly getLevel1Stats: () => {
    section: number
    sectionCode: string
    sectionName: string
    season: SeasonId
    leaves: number
    chimes: number
    guards: number
    progress: number
    nearTerminal: boolean
    playerX: number
    playerY: number
  }
}

export function createBaseSeam(): Seam {
  return { x: startX, step: 0, weight: 0, travel: 0 }
}

/**
 * Builds the live 2D 《四季回廊》 framed photo preview placed on the giant oak table
 * (`(0.18, 0.858, 7.46)`, matching `whitetide-stage.ts`) so players exploring the
 * living room already see Level 1 breathing live on the table before taking the selfie.
 */
function createTabletopLivePhoto(canvas2d: HTMLCanvasElement): {
  group: T.Group
  texture: T.CanvasTexture
} {
  const group = new T.Group()
  group.name = 'OpeningTabletopLivePhoto'
  group.position.set(0.18, 0.858, 7.46)

  const frameMat = new T.MeshStandardMaterial({
    color: 0xfff3dd,
    roughness: 0.72,
    metalness: 0.02,
  })
  const frameMesh = new T.Mesh(new RoundedBoxGeometry(0.97, 0.008, 0.68, 2, 0.003), frameMat)
  frameMesh.position.set(0, -0.002, 0.032)
  frameMesh.receiveShadow = true
  frameMesh.castShadow = false
  group.add(frameMesh)

  const texture = new T.CanvasTexture(canvas2d)
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  texture.magFilter = T.LinearFilter

  // Display-sRGB passthrough shader matching WhiteTide's display-RGB pipeline.
  const photoMat = new T.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(uMap, vUv).rgb;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const photoMesh = new T.Mesh(new T.PlaneGeometry(0.88, 0.54), photoMat)
  photoMesh.rotation.x = -Math.PI / 2
  photoMesh.position.set(0, 0.0032, 0)
  group.add(photoMesh)

  return { group, texture }
}

export async function createCutsceneBridge(
  glCanvas: HTMLCanvasElement,
  filmCanvas: HTMLCanvasElement,
  levelCanvas: HTMLCanvasElement,
  onProgress: (pct: number) => void,
): Promise<CutsceneBridge> {
  const stage = await initStage(glCanvas, filmCanvas, levelCanvas, onProgress, {
    resolveAsset: resolveOpeningAsset,
    skipPrime: true,
  })
  const audio = new AudioDirector(resolveOpeningAsset)
  const seam = createBaseSeam()

  // Exact world coordinates of the first frame of `stage.intro(0, seam)` so `approach`
  // glides into the Passage-EP6 selfie shot with zero jump cut.
  const cutsceneStartEye = stage.studio.point(v(-0.25, 1.657, 1.68))
  const cutsceneStartTarget = stage.studio.point(v(-0.03, 1.208, 0.094))

  const tabletop = createTabletopLivePhoto(stage.game.canvas)
  stage.studio.scene.add(tabletop.group)
  stage.studio.skip.push(tabletop.group)

  let lastTablePreviewClock = -10
  let travelElapsed = 0

  function resetSeam(): void {
    seam.x = startX
    seam.step = 0
    seam.weight = 0
    seam.travel = 0
    travelElapsed = 0
  }

  function refreshTabletopPreview(clock: number, force = false): void {
    if (!force && Math.abs(clock - lastTablePreviewClock) < 0.1) return
    stage.game.preview(clock, false)
    tabletop.texture.needsUpdate = true
    lastTablePreviewClock = clock
  }

  function enterIdleRoomState(clock: number): void {
    stage.hide()
    stage.prepareIdleTable()
    tabletop.group.visible = true
    refreshTabletopPreview(clock, true)
  }

  function renderCutsceneFrame(cutsceneTime: number): void {
    tabletop.group.visible = false
    stage.intro(cutsceneTime, seam)
  }

  function stepSeam(dt: number, axis: -1 | 0 | 1, cutsceneClock: number): boolean {
    tabletop.group.visible = false
    const speedX = 156 + 172 * smooth(100, 325, Math.abs(seam.x))
    const oldX = seam.x
    seam.x = clamp(seam.x + axis * speedX * dt, -1070, 181)
    const moved = Math.abs(seam.x - oldX)
    if (moved > 0.0001) {
      seam.step += moved / ((700 / 1.98) * 1.266)
      seam.weight = Math.min(1, seam.weight + dt * 8)
    } else {
      seam.weight = Math.max(0, seam.weight - dt * 6)
    }
    stage.intro(Math.max(arrival, cutsceneClock), seam)
    return seam.x >= 181 && axis > 0
  }

  function stepTravel(dt: number, cutsceneClock: number): boolean {
    tabletop.group.visible = false
    travelElapsed += dt
    seam.travel = clamp(travelElapsed / 1.655)
    seam.weight = 1 - smooth(0, 0.16, seam.travel)
    stage.intro(Math.max(arrival, cutsceneClock), seam)
    return seam.travel >= 1
  }

  function prepareLevel1Run(fresh = false): void {
    audio.stop()
    if (fresh) {
      stage.reset()
    }
    stage.game.preview(0, true)
  }

  function stepLevel1(
    dt: number,
    sampleInput: () => SeasonInput,
    autoDemo: boolean,
    onEvent: (ev: SimEvent) => void,
  ): void {
    stage.game.run(dt, sampleInput, autoDemo, (ev) => {
      audio.event(ev)
      onEvent(ev)
    })
  }

  function retryLevel1Checkpoint(): void {
    stage.game.retry()
  }

  function teleportLevel1ToTerminal(): void {
    const sim = stage.game.sim
    const terminalSlab = sim.slabs[sim.slabs.length - 1] ?? null
    sim.player.x = 11850
    sim.player.y = terminalSlab ? terminalSlab.y : 470
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.on = terminalSlab
    sim.nearTerminal = true
    sim.section = Math.max(0, SECTION_TITLES.length - 1)
    stage.game.view.snapCamera(sim)
    stage.game.view.render(sim, false, { hideTerminalBadge: true })
  }

  function preparePrintReturn(): void {
    audio.stop()
    tabletop.group.visible = false
    stage.game.view.render(stage.game.sim, false, { hideActor: true, hideTerminalBadge: true })
    audio.printing()
  }

  function renderPrintFrame(printTime: number): void {
    tabletop.group.visible = false
    stage.print(printTime)
  }

  function getLevel1Stats() {
    const sim = stage.game.sim
    const title = SECTION_TITLES[sim.section] ?? '01 · 冻溪初醒'
    const parts = title.split(' · ')
    return {
      section: sim.section,
      sectionCode: parts[0] ?? '01',
      sectionName: parts[1] ?? title,
      season: sim.season,
      leaves: countCollectedLeaves(sim),
      chimes: sim.runHits,
      guards: sim.shatteredGuards,
      progress: clamp(sim.player.x / 11920),
      nearTerminal: sim.nearTerminal,
      playerX: sim.player.x,
      playerY: sim.player.y,
    }
  }

  // Warm the tabletop live preview right away
  enterIdleRoomState(0)

  return {
    stage,
    audio,
    seam,
    cutsceneStartEye,
    cutsceneStartTarget,
    tabletopPreviewGroup: tabletop.group,
    resetSeam,
    enterIdleRoomState,
    refreshTabletopPreview,
    renderCutsceneFrame,
    stepSeam,
    stepTravel,
    prepareLevel1Run,
    stepLevel1,
    retryLevel1Checkpoint,
    teleportLevel1ToTerminal,
    preparePrintReturn,
    renderPrintFrame,
    getLevel1Stats,
  }
}

export { SEASON_ORDER }
