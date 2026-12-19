// Build a standalone double-click-playable single-file offline demo from the exact
// same TypeScript source and shared public/assets/ as /selfie-demo.html.
// Emits out/selfie-entry-demo.html and copies it to public/demos/selfie-entry-demo.html.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const assetPaths = [
  'room/palettes.json',
  'room/surfaces.json',
  'room/surfaces.bin.gz',
  'world2d/assets2d.json',
  'models/sylvia-q-ep4-web.glb',
]

const assets = Object.fromEntries(
  await Promise.all(
    assetPaths.map(async (rel) => [
      rel,
      (await readFile(resolve(root, 'public/assets', rel))).toString('base64'),
    ]),
  ),
)

const result = await build({
  configFile: false,
  root,
  base: './',
  build: {
    write: false,
    copyPublicDir: false,
    modulePreload: false,
    cssCodeSplit: false,
    target: 'es2022',
    rolldownOptions: {
      input: resolve(root, 'src/demos/selfie-entry/main.ts'),
      output: { codeSplitting: false },
    },
  },
})

const { output } = Array.isArray(result) ? result[0] : result
const code = output.filter((f) => f.type === 'chunk')
const style = output.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
if (output.length !== 2 || code.length !== 1 || !style || code[0].imports.length || code[0].dynamicImports.length) {
  throw new Error('Portable selfie-entry build expects exactly one self-contained chunk and one stylesheet.')
}

// Stringified into the standalone HTML. Decodes each embedded asset lazily on first access
// into a Blob URL and releases the Base64 string immediately to keep memory lean.
function provideFiles(files) {
  const urls = new Map()
  window.__selfieEntryAsset = (url) => {
    const idx = url.indexOf('assets/')
    const key = idx >= 0 ? url.slice(idx + 7) : url.replace(/^\.?\//, '')
    if (urls.has(key)) return urls.get(key)
    const text = files[key]
    if (!text) throw new Error('未打包的资源 ' + key)
    let bytes
    if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(text)
    else {
      const raw = atob(text)
      bytes = new Uint8Array(raw.length)
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    }
    const type = key.endsWith('.json')
      ? 'application/json'
      : key.endsWith('.glb')
        ? 'model/gltf-binary'
        : 'application/octet-stream'
    const blob = URL.createObjectURL(new Blob([bytes], { type }))
    urls.set(key, blob)
    delete files[key]
    return blob
  }
}

const threeLicense = (await readFile(resolve(root, 'node_modules/three/LICENSE'), 'utf8')).trim()
const script = `(${provideFiles.toString()})(${JSON.stringify(assets)});\n${code[0].code}`
const template = await readFile(resolve(root, 'selfie-demo.html'), 'utf8')

// Use function replacers so minified Three.js sequences like `$'` or `` $` ``
// are never expanded by String.prototype.replace.
const html = template
  .replace('</head>', () => `<style>${style.source}</style>\n  </head>`)
  .replace(
    '<script type="module" src="/src/demos/selfie-entry/main.ts"></script>',
    () => `<!--\n${threeLicense}\n-->\n    <script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script>`,
  )

if (html.includes('<script type="module" src=') || !html.includes('window.__selfieEntryAsset')) {
  throw new Error('selfie-demo.html template substitution failed.')
}

// License, hygiene, and strict offline zero-external-link gate
const forbiddenPattern =
  /Redistribution_Prohibited|quanstella|\.vrm\b|\.lnk\b|file:\/\/|D:\\\\DeepSeek|(?:src|href)\s*=\s*["'](?:https?:)?\/\//i
const match = forbiddenPattern.exec(html)
if (match) {
  throw new Error(`Forbidden external or restricted reference detected in offline bundle: ${match[0]}`)
}
if (/<script\b[^>]*\bsrc\s*=|<link\b[^>]*\bhref\s*=/i.test(html)) {
  throw new Error('Standalone offline HTML must not contain external <script src> or <link href> tags.')
}

const ids = Array.from(template.matchAll(/\bid="([^"]+)"/g), (m) => m[1])
if (new Set(ids).size !== ids.length) {
  throw new Error('Duplicate HTML element id detected in selfie-demo.html')
}

const outDir = resolve(root, 'out')
const publicDemosDir = resolve(root, 'public/demos')
await mkdir(outDir, { recursive: true })
await mkdir(publicDemosDir, { recursive: true })

const outFile = resolve(outDir, 'selfie-entry-demo.html')
const publicFile = resolve(publicDemosDir, 'selfie-entry-demo.html')
await writeFile(outFile, html, 'utf8')
await copyFile(outFile, publicFile)

const mib = (Buffer.byteLength(html, 'utf8') / 1024 ** 2).toFixed(2)
console.log(`out/selfie-entry-demo.html -> public/demos/selfie-entry-demo.html  ${mib} MiB  ·  ${assetPaths.length} embedded assets`)
