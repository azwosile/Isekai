import {
  WORLD_FLAGS,
  isSeasonId,
  recordAcSnapped,
  type MainStore,
  type MainWorld,
} from '../../bridge/integration.ts'

export type Wind = 'off' | 'spring' | 'summer' | 'autumn' | 'winter'
export type Slot = 'none' | 'slot_a' | 'slot_b' | 'slot_c'
export type Level = 0 | 1 | 2
export type SketchIndex = 0 | 1

export const WINDS = ['off', 'spring', 'summer', 'autumn', 'winter'] as const
export const SLOTS = ['none', 'slot_a', 'slot_b', 'slot_c'] as const
export const WIND_NAMES: Record<Wind, string> = {
  off: '停风', spring: '春 · 舒风', summer: '夏 · 强风', autumn: '秋 · 旋风', winter: '冬 · 冷风',
}

export const FLAGS = {
  wind: 'l2.acWindMode',
  frozen: 'l2.photoFrozen',
  mounted: 'l2.wallPhotoMounted',
  slot: 'l2.deskMagnetSlot',
  level: 'l2.wallMagnetLevel',
  collected: 'l2.highPropCollected',
  erased: 'l2.sketchErased',
  erased2: 'l2.sketchErased2',
  projected: 'l2.blueprintProjected',
  terminal: 'l2.towerTerminalPrinted',
} as const

// Shared cross-dimensional mechanics for Chapter 02.
// Local discovery cues stay off worldFlags to keep the shared state lean.
export class WindProgress {
  readonly store: MainStore
  visitedTower = false
  sawBrokenGlass = false
  sawSketchWall = false
  sawSketchWall2 = false
  sawUpperIronGap = false
  triedUnalignedIron = false
  eraseRatios: [number, number] = [0, 0]

  constructor(store: MainStore) {
    this.store = store
  }

  private get state() { return this.store.read.getState() }
  private get flags() { return this.state.worldFlags }
  get remote() { return this.flags[WORLD_FLAGS.remotePicked] === true }
  get watch() { return this.state.inventory.some(item => item.id === 'pocket-watch-0217') }
  get wind(): Wind {
    const w = this.flags[FLAGS.wind]
    return isSeasonId(w) ? w : 'off'
  }
  get mounted() { return this.flags[FLAGS.mounted] === true }
  get frozen() { return this.flags[FLAGS.frozen] === true }
  get sketchErased() { return this.flags[FLAGS.erased] === true }
  get sketch2Erased() { return this.flags[FLAGS.erased2] === true }
  get allSketchesErased() { return this.sketchErased && this.sketch2Erased }
  get eraseRatio() { return this.eraseRatios[0] }
  get projected() { return this.flags[FLAGS.projected] === true }
  get slot(): Slot {
    const s = this.flags[FLAGS.slot]
    return s === 'slot_a' || s === 'slot_b' || s === 'slot_c' ? s : 'none'
  }
  get level(): Level {
    const l = this.flags[FLAGS.level]
    return l === 1 || l === 2 ? l : 0
  }
  get collected() { return this.flags[FLAGS.collected] === true }
  get aligned() { return this.slot === 'slot_b' }
  get upperAligned() { return this.slot === 'slot_c' }
  // Option B: Q-Sylvia can cross the Summer bridge and photograph herself into
  // the empty wall frame immediately, allowing natural two-way discovery.
  get terminalPrinted() { return this.flags[FLAGS.terminal] === true }
  get canEnter() { return !this.terminalPrinted }

  private write(key: string, value: Wind | Slot | Level | boolean, source: MainWorld) {
    if (this.flags[key] === value) return
    this.store.dispatch({
      type: 'FLAG_CHANGED', key, value, source,
      target: source === 'reality_3d' ? 'world_2d' : 'reality_3d',
    })
  }

  begin() {
    this.visitedTower = false
    this.sawBrokenGlass = false
    this.sawSketchWall = false
    this.sawSketchWall2 = false
    this.sawUpperIronGap = false
    this.triedUnalignedIron = false
    this.eraseRatios = [0, 0]
    // Inherit the Chapter 1 paired four-season AC remote right from the start.
    recordAcSnapped(this.store)
    this.write(FLAGS.wind, 'off', 'reality_3d')
    this.write(FLAGS.frozen, false, 'reality_3d')
    this.write(FLAGS.mounted, false, 'reality_3d')
    this.write(FLAGS.erased, false, 'reality_3d')
    this.write(FLAGS.erased2, false, 'reality_3d')
    this.write(FLAGS.projected, false, 'reality_3d')
    this.write(FLAGS.slot, 'none', 'reality_3d')
    this.write(FLAGS.level, 0, 'world_2d')
    this.write(FLAGS.terminal, false, 'world_2d')
    this.write(FLAGS.collected, false, 'reality_3d')
    this.syncChapter()
  }

  syncChapter() {
    const step = this.projected ? 'ambush'
      : this.collected ? 'project'
      : this.terminalPrinted ? 'ascend'
      : this.level === 2 ? 'terminal'
      : this.level === 1
        ? (!this.sketchErased ? 'erase' : this.sawUpperIronGap && !this.upperAligned ? 'align-upper' : this.sawSketchWall2 && !this.sketch2Erased ? 'erase-2' : this.watch ? 'relay' : 'watch')
      : this.aligned ? 'climb'
      : this.visitedTower ? 'align'
      : 'bridge'
    const previous = this.state.progress
    if (previous.level === 'windclock' && previous.step === step) return
    this.store.dispatch({
      type: 'PROGRESS_CHANGED',
      progress: {
        level: 'windclock',
        step,
        goals: this.projected ? [] : step === 'terminal' ? ['击败护盾灵，从塔顶终端打印返回']
          : [this.collected ? '回到桌面相机投射轮廓蓝图' : '取回软木板高处的轮廓蓝图'],
      },
    })
  }

  takeRemote() {
    if (this.remote) return false
    recordAcSnapped(this.store)
    this.syncChapter()
    return true
  }

  takeWatch() {
    if (this.watch) return false
    this.store.dispatch({
      type: 'ITEM_ACQUIRED',
      item: { id: 'pocket-watch-0217', name: '手表', origin: 'reality_3d', usableIn: ['reality_3d', 'world_2d'] },
    })
    this.syncChapter()
    return true
  }

  setWind(wind: Wind, source: MainWorld = this.state.activeDimension) {
    if (!this.remote || wind === this.wind || (source === 'world_2d' && wind === 'off')) return false
    this.write(FLAGS.wind, wind, source)
    this.write(FLAGS.frozen, wind === 'winter', 'reality_3d')
    if (wind !== 'off') this.write(WORLD_FLAGS.season, wind, source)
    return true
  }

  mount() {
    if (this.mounted) return false
    this.write(FLAGS.mounted, true, 'reality_3d')
    this.syncChapter()
    return true
  }

  /**
   * Advances physical rubber-eraser scrubbing across the tabletop 2D photo for Sketch #1 (0) or #2 (1).
   * Returns true on the exact stroke that finishes erasing that Sketch Draft Archway.
   */
  scrubErase(delta: number, index: SketchIndex = 0): boolean {
    const done = index === 0 ? this.sketchErased : this.sketch2Erased
    if (done || delta <= 0) return false
    this.eraseRatios[index] = Math.min(1, this.eraseRatios[index] + delta)
    if (this.eraseRatios[index] >= 0.999) {
      this.eraseRatios[index] = 1
      this.write(index === 0 ? FLAGS.erased : FLAGS.erased2, true, 'reality_3d')
      this.syncChapter()
      return true
    }
    return false
  }

  markVisitedTower() {
    if (this.visitedTower) return
    this.visitedTower = true
    this.syncChapter()
  }

  markSawSketchWall(index: SketchIndex = 0) {
    if (index === 0) {
      if (this.sawSketchWall) return
      this.sawSketchWall = true
    } else {
      if (this.sawSketchWall2) return
      this.sawSketchWall2 = true
    }
    this.syncChapter()
  }

  markSawUpperIronGap() {
    if (this.sawUpperIronGap) return
    this.sawUpperIronGap = true
    this.syncChapter()
  }

  markSawBrokenGlass() {
    if (this.sawBrokenGlass) return
    this.sawBrokenGlass = true
    this.syncChapter()
  }

  push() {
    const next = this.slot === 'slot_c' ? 'slot_a' : SLOTS[SLOTS.indexOf(this.slot) + 1]!
    this.write(FLAGS.slot, next, 'reality_3d')
    this.syncChapter()
    return next
  }

  setSlot(slot: Slot) {
    if (slot === this.slot) return slot
    this.write(FLAGS.slot, slot, 'reality_3d')
    this.syncChapter()
    return slot
  }

  activate(level: 1 | 2) {
    if (this.state.activeDimension !== 'world_2d' || this.level + 1 !== level || !this.mounted) return false
    this.write(FLAGS.level, level, 'world_2d')
    this.syncChapter()
    return true
  }

  // Both exits use the mini-printer. Only a successful terminal exit unlocks the shelf.
  finishReturn(exit: 'return' | 'terminal') {
    if (this.state.activeDimension !== 'reality_3d') return
    if (exit === 'terminal' && this.level === 2) this.write(FLAGS.terminal, true, 'world_2d')
    this.syncChapter()
  }

  takeBlueprint() {
    if (this.state.activeDimension !== 'reality_3d' || this.collected || !this.terminalPrinted) return false
    this.write(FLAGS.collected, true, 'reality_3d')
    this.store.dispatch({ type: 'ITEM_ACQUIRED', item: {
      id: 'blueprint-02', name: '轮廓蓝图 · 风的刻度', origin: 'reality_3d',
    } })
    this.syncChapter()
    return true
  }

  projectBlueprint() {
    if (this.state.activeDimension !== 'reality_3d' || !this.collected || this.projected) return false
    this.write(FLAGS.projected, true, 'reality_3d')
    this.syncChapter()
    return true
  }
}
