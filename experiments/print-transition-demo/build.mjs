import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(HERE, '../..')
const MODERN_ROOM = resolve(HERE, '../modern-room')
const WORLD3D = resolve(HERE, '../../src/world3d')
const GLB_PATH = resolve(HERE, '../../public/assets/models/sylvia-q-ep4-web.glb')
const ASSETS2D_PATH = resolve(HERE, '../season-ac-demo/assets2d.json')
const OUT_HTML = process.env.OUT_HTML
  ? resolve(process.env.OUT_HTML)
  : resolve(HERE, '../../public/demos/print-transition-demo.html')

// surfaces.bin (~8 MB) and its sibling surfaces.json are intentionally excluded from git
// (see experiments/modern-room/README.md). Point SURFACES_BIN (and optionally SURFACES_JSON)
// to your local copies when rebuilding from source.
const SURFACES_BIN = process.env.SURFACES_BIN
  ? resolve(process.env.SURFACES_BIN)
  : resolve(MODERN_ROOM, 'surfaces.bin')
const SURFACES_JSON = process.env.SURFACES_JSON
  ? resolve(process.env.SURFACES_JSON)
  : resolve(dirname(SURFACES_BIN), 'surfaces.json')
const PALETTES_JSON = resolve(MODERN_ROOM, 'palettes.json')

for (const [label, filePath] of [
  ['SURFACES_BIN', SURFACES_BIN],
  ['SURFACES_JSON', SURFACES_JSON],
]) {
  if (!existsSync(filePath)) {
    throw new Error(
      `Missing ${label} at ${filePath}. ` +
        'The ~8 MB room geometry cache is excluded from git; see experiments/modern-room/README.md ' +
        'and set SURFACES_BIN (plus SURFACES_JSON if not in the same directory) to rebuild.',
    )
  }
}

function makeMiniShot(a, b, c) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100" viewBox="0 0 160 100"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${a}"/><stop offset="100%" stop-color="${b}"/></linearGradient></defs><rect width="160" height="100" fill="url(#g)"/><path d="M0 68 Q45 50 90 64 T160 58 L160 100 L0 100 Z" fill="${c}" opacity=".85"/><circle cx="118" cy="28" r="11" fill="#fff7dc" opacity=".82"/></svg>`
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
}

const shots = [
  makeMiniShot('#8fd1c8', '#efe6d0', '#386362'),
  makeMiniShot('#f5c67a', '#e89364', '#4e5d64'),
  makeMiniShot('#263d73', '#6b85be', '#1b2b52'),
  makeMiniShot('#5a4e88', '#c693b3', '#2e335c'),
]

const rawGzB64 = gzipSync(readFileSync(SURFACES_BIN), { level: 9 }).toString('base64')
const heroGzB64 = gzipSync(readFileSync(GLB_PATH), { level: 9 }).toString('base64')
const layoutJson = readFileSync(SURFACES_JSON, 'utf8')
const palettesJson = readFileSync(PALETTES_JSON, 'utf8')
const assets2dJson = readFileSync(ASSETS2D_PATH, 'utf8')

console.log('Packing assets:', {
  surfacesGzMB: (rawGzB64.length / 1024 / 1024).toFixed(2),
  heroGzMB: (heroGzB64.length / 1024 / 1024).toFixed(2),
  assets2dMB: (assets2dJson.length / 1024 / 1024).toFixed(2),
})

const aliasPlugin = {
  name: 'repo-alias',
  setup(build) {
    build.onResolve({ filter: /^@modern-room\// }, (args) => ({
      path: resolve(MODERN_ROOM, args.path.slice('@modern-room/'.length)),
    }))
    build.onResolve({ filter: /^@world3d\// }, (args) => ({
      path: resolve(WORLD3D, args.path.slice('@world3d/'.length)),
    }))
  },
}

const { outputFiles } = await esbuild.build({
  entryPoints: [resolve(HERE, 'main.ts')],
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  target: 'es2022',
  nodePaths: [resolve(HERE, 'node_modules'), resolve(REPO_ROOT, 'node_modules')],
  plugins: [aliasPlugin],
  define: {
    raw: JSON.stringify(rawGzB64),
    heroGlb: JSON.stringify(heroGzB64),
    layout: layoutJson,
    palettes: palettesJson,
    shots: JSON.stringify(shots),
    assets2d: assets2dJson,
  },
})

const js = outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const tpl = readFileSync(resolve(HERE, 'template.html'), 'utf8')
const threeLicensePath = resolve(dirname(require.resolve('three')), '..', 'LICENSE')
const license = readFileSync(threeLicensePath, 'utf8')
const html = tpl.replace('<!--APP-->', () => `<!--\n${license}\n-->\n<script>${js}</script>`)

writeFileSync(OUT_HTML, html, 'utf8')

// Hygiene & budget checks (assembled without embedding restricted tokens verbatim)
const bytes = statSync(OUT_HTML).size
const mb = bytes / 1024 / 1024
const externalUrls = [...html.matchAll(/https?:\/\/[^\s"'<>)]+/gi)]
  .map((m) => m[0])
  .filter(
    (u) => !u.startsWith('http://www.w3.org/2000/svg') && !u.startsWith('http://www.w3.org/1999/xhtml'),
  )
const restrictedExtRe = new RegExp(`\\.${['v', 'r', 'm'].join('')}\\b`, 'i')
const restrictedBrandRe = new RegExp(['quan', 'stella'].join(''), 'i')
const hasRestrictedExt = restrictedExtRe.test(html)
const hasRestrictedBrand = restrictedBrandRe.test(html)

console.log(`Built ${OUT_HTML}`)
console.log(`Size: ${mb.toFixed(2)} MiB (${Math.round(bytes / 1024)} KiB, ${bytes} B)`)
console.log(`External URLs: ${externalUrls.length}`, externalUrls.slice(0, 5))
console.log(`Restricted ext: ${hasRestrictedExt}, Restricted brand: ${hasRestrictedBrand}`)

if (mb > 12) throw new Error(`File size ${mb.toFixed(2)} MiB exceeds 12 MiB budget!`)
if (hasRestrictedExt) throw new Error('Found forbidden restricted model extension reference!')
if (hasRestrictedBrand) throw new Error('Found forbidden restricted brand string!')
