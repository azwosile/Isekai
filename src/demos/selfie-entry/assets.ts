import type { RoomPalettes } from '../../../experiments/modern-room/roomLight.ts'
import type { Assets2D } from '../../../experiments/season-ac-demo/renderer2d.ts'

declare global {
  interface Window {
    __selfieEntryAsset?: (url: string) => string
  }
}

export const SELFIE_ASSET_PATHS = {
  palettes: './assets/room/palettes.json',
  surfacesLayout: './assets/room/surfaces.json',
  surfacesRaw: './assets/room/surfaces.bin.gz',
  assets2d: './assets/world2d/assets2d.json',
  sylviaQ: './assets/models/sylvia-q-ep4-web.glb',
} as const

/**
 * Resolves a repository asset URL for both Vite dev/build and standalone offline `file://` bundles.
 * Checks `window.__selfieEntryAsset` first so embedded Base64 -> Blob assets load lazily with zero network.
 */
export function resolveAsset(relPath: string): string {
  const clean = relPath.replace(/^\.?\//, '')
  const baseUrl = import.meta.env.BASE_URL ?? './'
  const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const full = `${normalized}${clean}`
  return window.__selfieEntryAsset ? window.__selfieEntryAsset(full) : full
}

function makeMiniShot(a: string, b: string, c: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100" viewBox="0 0 160 100">` +
    `<rect width="160" height="100" fill="${a}"/>` +
    `<circle cx="110" cy="37" r="21" fill="${b}"/>` +
    `<path d="M0 61 Q40 33 90 63 T160 59 V100 H0Z" fill="${c}"/>` +
    `<path d="M0 76 Q40 56 90 76 T160 80 V100 H0Z" fill="${b}" opacity=".5"/></svg>`
  return `data:image/svg+xml;base64,${btoa(svg)}`
}

export const BEDROOM_MINI_SHOTS: readonly string[] = [
  makeMiniShot('#7198a6', '#ffdfab', '#384765'),
  makeMiniShot('#a38082', '#ffd587', '#573e68'),
  makeMiniShot('#273563', '#dfdbe8', '#405a8f'),
  makeMiniShot('#679088', '#e6da9b', '#1e4653'),
]

export async function loadRoomPalettes(): Promise<RoomPalettes> {
  const res = await fetch(resolveAsset(SELFIE_ASSET_PATHS.palettes))
  if (!res.ok) throw new Error(`Failed to fetch room palettes (${res.status})`)
  return (await res.json()) as RoomPalettes
}

export async function loadAssets2D(): Promise<Assets2D> {
  const res = await fetch(resolveAsset(SELFIE_ASSET_PATHS.assets2d))
  if (!res.ok) throw new Error(`Failed to fetch 2D course assets (${res.status})`)
  return (await res.json()) as Assets2D
}
