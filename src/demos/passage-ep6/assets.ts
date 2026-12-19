import type { Assets2D } from '../../../experiments/season-ac-demo/renderer2d.ts'

export type PassageAssetResolver = (url: string) => string

interface PassageAssetWindow {
  __passageAsset?: PassageAssetResolver
  __openingAsset?: PassageAssetResolver
}

export const PASSAGE_ASSET_URLS = {
  palettes: './assets/room/palettes.json',
  surfacesLayout: './assets/room/surfaces.json',
  surfacesRaw: './assets/room/surfaces.bin.gz',
  assets2d: './assets/world2d/assets2d.json',
  sylviaFullHigh: './assets/models/sylvia-full-high.glb',
  sylviaQ: './assets/models/sylvia-q-ep4-web.glb',
  openingAudio: './assets/audio/passage-opening.mp3',
} as const

function svgMiniShot(a: string, b: string, c: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100" viewBox="0 0 160 100">` +
    `<rect width="160" height="100" fill="${a}"/>` +
    `<circle cx="110" cy="37" r="21" fill="${b}"/>` +
    `<path d="M0 61 Q40 33 90 63 T160 59 V100 H0Z" fill="${c}"/>` +
    `<path d="M0 76 Q40 56 90 76 T160 80 V100 H0Z" fill="${b}" opacity=".5"/>` +
    `</svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

export const PASSAGE_ROOM_SHOTS: readonly string[] = [
  svgMiniShot('#7198a6', '#ffdfab', '#384765'),
  svgMiniShot('#a38082', '#ffd587', '#573e68'),
  svgMiniShot('#273563', '#dfdbe8', '#405a8f'),
  svgMiniShot('#679088', '#e6da9b', '#1e4653'),
]

export function resolvePassageAsset(url: string): string {
  const win = window as unknown as PassageAssetWindow
  const resolver = win.__passageAsset ?? win.__openingAsset
  return resolver ? resolver(url) : url
}

export async function loadJsonAsset<T>(
  url: string,
  resolveAsset: PassageAssetResolver = resolvePassageAsset,
): Promise<T> {
  const resolved = resolveAsset(url)
  const res = await fetch(resolved)
  if (!res.ok) throw new Error(`Failed to fetch JSON asset (${res.status}): ${url}`)
  return (await res.json()) as T
}

export async function loadCourseAssets(
  resolveAsset: PassageAssetResolver = resolvePassageAsset,
): Promise<Assets2D> {
  return loadJsonAsset<Assets2D>(PASSAGE_ASSET_URLS.assets2d, resolveAsset)
}
