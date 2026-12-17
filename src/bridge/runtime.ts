/** A renderer owns one surface. The host owns the frame clock and input. */
export interface Viewport {
  width: number
  height: number
  dpr: number
}

export interface Frame {
  dt: number
  pointer: Readonly<{ x: number; y: number }>
}

export interface DimensionAdapter<S = unknown> {
  enter?(state: S): void
  exit?(): void
  resize(view: Viewport): void
  update(frame: Frame): void
  dispose(): void
}

export type Factory<S = void> = (
  canvas: HTMLCanvasElement,
) => DimensionAdapter<S> | Promise<DimensionAdapter<S>>

interface Mounted<S> {
  canvas: HTMLCanvasElement
  adapter: DimensionAdapter<S>
}

/** Keep the previous world live while the next lazy import resolves. */
export function createStage<K extends string, S = void>(
  factories: Record<K, Factory<S>>,
  makeSurface: (key: K) => HTMLCanvasElement,
  readState: () => S,
) {
  const worlds = new Map<K, Mounted<S>>()
  let active: K | undefined
  let switching = false
  let disposed = false
  let view: Viewport | undefined

  async function activate(key: K, signal?: AbortSignal) {
    if (disposed || switching || active === key || signal?.aborted) return false
    switching = true
    try {
      let next = worlds.get(key)
      if (!next) {
        const canvas = makeSurface(key)
        canvas.hidden = true
        let adapter: DimensionAdapter<S>
        try {
          adapter = await factories[key](canvas)
        } catch (error) {
          canvas.remove()
          throw error
        }
        if (disposed || signal?.aborted) {
          canvas.remove()
          adapter.dispose()
          return false
        }
        next = { canvas, adapter }
        worlds.set(key, next)
      }
      const old = active === undefined ? undefined : worlds.get(active)
      if (view) next.adapter.resize(view)
      next.adapter.enter?.(readState())
      old?.adapter.exit?.()
      if (old) old.canvas.hidden = true
      active = key
      next.canvas.hidden = false
      next.canvas.focus({ preventScroll: true })
      return true
    } finally {
      switching = false
    }
  }
  return {
    activate,
    get current() {
      return active
    },
    resize(size: Viewport) {
      view = size
      if (active !== undefined) worlds.get(active)?.adapter.resize(size)
    },
    update(frame: Frame) {
      if (active !== undefined) worlds.get(active)?.adapter.update(frame)
    },
    dispose() {
      if (disposed) return
      disposed = true
      if (active !== undefined) worlds.get(active)?.adapter.exit?.()
      active = undefined
      for (const { canvas, adapter } of worlds.values()) {
        adapter.dispose()
        canvas.remove()
      }
      worlds.clear()
    },
  }
}
