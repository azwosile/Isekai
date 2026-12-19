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

export const WINDS = ['off', 'spring', 'summer', 'autumn', 'winter'] as const
export const SLOTS = ['none', 'slot_a', 'slot_b', 'slot_c'] as const
export const WIND_NAMES: Record<Wind, string> = {
  off: '停风', spring: '春 · 舒风', summer: '夏 · 强风', autumn: '秋 · 旋风', winter: '冬 · 冷风',
}

export const FLAGS = {
  wind: 'l2.acWindMode', frozen: 'l2.photoFrozen', mounted: 'l2.wallPhotoMounted',
  slot: 'l2.deskMagnetSlot', level: 'l2.wallMagnetLevel', collected: 'l2.highPropCollected',
} as const

// These are the only shared mechanics. Moving transforms, recordings, strike
// windows and the position of the camera belong to the scene that owns them.
export class WindProgress {
  readonly store: MainStore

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
  get canEnter() { return this.mounted && this.aligned && this.watch }

  private write(key: string, value: Wind | Slot | Level | boolean, source: MainWorld) {
    if (this.flags[key] === value) return
    this.store.dispatch({
      type: 'FLAG_CHANGED', key, value, source,
      target: source === 'reality_3d' ? 'world_2d' : 'reality_3d',
    })
  }

  begin() {
    this.write(FLAGS.wind, 'off', 'reality_3d')
    this.write(FLAGS.frozen, false, 'reality_3d')
    this.write(FLAGS.mounted, false, 'reality_3d')
    this.write(FLAGS.slot, 'none', 'reality_3d')
    this.write(FLAGS.level, 0, 'world_2d')
    this.write(FLAGS.collected, false, 'reality_3d')
    this.syncChapter()
  }

  syncChapter() {
    const step = this.collected ? 'blueprint' : this.level === 2 ? 'ascend' : this.level === 1
      ? 'relay' : this.canEnter ? 'cross' : this.aligned ? 'wind' : this.watch && this.remote ? 'align' : 'tools'
    const previous = this.state.progress
    if (previous.level === 'windclock' && previous.step === step) return
    this.store.dispatch({
      type: 'PROGRESS_CHANGED',
      progress: { level: 'windclock', step, goals: this.collected ? [] : ['取回软木板高处的轮廓蓝图'] },
    })
  }

  takeRemote() {
    if (this.remote) return false
    // Chapter 1 has already photographed the AC. This is the paired remote.
    recordAcSnapped(this.store)
    this.syncChapter()
    return true
  }

  takeWatch() {
    if (this.watch) return false
    this.store.dispatch({
      type: 'ITEM_ACQUIRED',
      item: { id: 'pocket-watch-0217', name: '停在 02:17 的手表', origin: 'reality_3d', usableIn: ['reality_3d', 'world_2d'] },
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

  // A photo is latched only after its flight ends. Changing wind mid-flight
  // before reaching the pin does not open a phantom entrance.
  mount() {
    if (this.wind !== 'summer' || this.mounted) return false
    this.write(FLAGS.mounted, true, 'reality_3d')
    this.syncChapter()
    return true
  }

  push() {
    const next = this.slot === 'slot_c' ? 'slot_a' : SLOTS[SLOTS.indexOf(this.slot) + 1]!
    this.write(FLAGS.slot, next, 'reality_3d')
    this.syncChapter()
    return next
  }

  activate(level: 1 | 2) {
    if (this.state.activeDimension !== 'world_2d' || this.level + 1 !== level || !this.canEnter) return false
    this.write(FLAGS.level, level, 'world_2d')
    this.syncChapter()
    return true
  }

  takeBlueprint() {
    if (this.state.activeDimension !== 'reality_3d' || this.collected || this.level !== 2) return false
    this.write(FLAGS.collected, true, 'reality_3d')
    this.store.dispatch({ type: 'ITEM_ACQUIRED', item: {
      id: 'blueprint-02', name: '轮廓蓝图 · 风的刻度', origin: 'reality_3d',
    } })
    this.syncChapter()
    return true
  }
}
