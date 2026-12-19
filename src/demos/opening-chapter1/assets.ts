declare global {
  interface Window {
    __openingAsset?: (url: string) => string
  }
}

/**
 * Resolves a runtime asset path under `public/assets/` to either the standard
 * Vite relative URL or an embedded Blob URL injected by `scripts/build-opening.mjs`.
 */
export function resolveOpeningAsset(relativePath: string): string {
  const normalized = relativePath.replace(/^\.?\//, '')
  const url = normalized.startsWith('assets/') ? `./${normalized}` : `./assets/${normalized}`
  if (typeof window !== 'undefined' && typeof window.__openingAsset === 'function') {
    return window.__openingAsset(url)
  }
  return url
}

export async function fetchOpeningJson<T>(relativePath: string): Promise<T> {
  const url = resolveOpeningAsset(relativePath)
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch JSON asset (${response.status}): ${relativePath}`)
  }
  return (await response.json()) as T
}

export async function fetchOpeningBytes(relativePath: string): Promise<ArrayBuffer> {
  const url = resolveOpeningAsset(relativePath)
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch binary asset (${response.status}): ${relativePath}`)
  }
  return response.arrayBuffer()
}
