/** Distribute a map into a discriminated union, preserving the payload for each name. */
export type EventOf<M> = {
  [K in keyof M & string]: Readonly<{ type: K } & M[K]>
}[keyof M & string]

type Named = { readonly type: string }
type Listener<E> = (event: E) => void

/** Each game session owns its listeners. Nested messages run after the current delivery. */
export function createEventBus<E extends Named>() {
  const listeners = new Map<string, Set<Listener<E>>>()
  const queue: E[] = []
  let delivering = false
  function on<K extends E['type']>(
    type: K,
    listener: Listener<Extract<E, { type: K }>>,
    signal?: AbortSignal,
  ) {
    if (signal?.aborted) return () => {}
    const group = listeners.get(type) ?? new Set<Listener<E>>()
    // The lookup key guarantees this listener receives only its own variant.
    const forward = (event: E) => listener(event as Extract<E, { type: K }>)
    group.add(forward)
    listeners.set(type, group)
    function off() {
      group.delete(forward)
      if (!group.size && listeners.get(type) === group) listeners.delete(type)
      signal?.removeEventListener('abort', off)
    }
    signal?.addEventListener('abort', off, { once: true })
    return off
  }
  function emit(event: E) {
    queue.push(event)
    if (delivering) return
    delivering = true
    const errors: unknown[] = []
    try {
      for (const message of queue) {
        const group = listeners.get(message.type)
        if (!group) continue
        for (const action of [...group]) {
          if (!group.has(action)) continue
          try {
            action(message)
          } catch (error) {
            errors.push(error)
          }
        }
      }
    } finally {
      queue.length = 0
      delivering = false
    }
    if (errors.length) throw new AggregateError(errors, 'Event listener failed')
  }
  return { on, emit }
}
