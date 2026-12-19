// Build a standalone double-click-playable offline opening-chapter1.html from
// opening.html, src/demos/opening-chapter1/main.ts, and shared public/assets/*.
// Emits out/opening-chapter1.html and copies to public/demos/opening-chapter1.html.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const assetPaths = [
  'room/palettes.json',
  'room/surfaces.json',
  'room/surfaces.bin.gz',
  'world2d/assets2d.json',
  'models/sylvia-full-high.glb',
  'models/sylvia-q-ep4-web.glb',
  'audio/passage-opening.mp3',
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
      input: resolve(root, 'src/demos/opening-chapter1/main.ts'),
      output: { codeSplitting: false },
    },
  },
})

const { output } = Array.isArray(result) ? result[0] : result
const code = output.filter((f) => f.type === 'chunk')
const style = output.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
if (
  output.length !== 2 ||
  code.length !== 1 ||
  !style ||
  code[0].imports.length ||
  code[0].dynamicImports.length
) {
  throw new Error('Portable opening-chapter1 build expects exactly one chunk and one stylesheet.')
}

function provideFiles(files) {
  const urls = new Map()
  window.__openingAsset = (url) => {
    const key = url.slice(url.indexOf('assets/') + 7)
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
        : key.endsWith('.mp3')
          ? 'audio/mpeg'
          : 'application/octet-stream'
    const blob = URL.createObjectURL(new Blob([bytes], { type }))
    urls.set(key, blob)
    delete files[key]
    return blob
  }
}

const license = await readFile(resolve(root, 'node_modules/three/LICENSE'), 'utf8')
const script = `(${provideFiles.toString()})(${JSON.stringify(assets)});\n${code[0].code}`
const template = await readFile(resolve(root, 'opening.html'), 'utf8')

const ids = Array.from(template.matchAll(/\bid="([^"]+)"/g), (m) => m[1])
if (new Set(ids).size !== ids.length) {
  throw new Error('Duplicate HTML id in opening.html')
}

const html = template
  .replace('</head>', () => `<style>${style.source}</style>\n  </head>`)
  .replace(
    '<script type="module" src="/src/demos/opening-chapter1/main.ts"></script>',
    () => `<!--\n${license}\n-->\n    <script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script>`,
  )

if (html.includes('<script type="module" src=') || !html.includes('window.__openingAsset')) {
  throw new Error('opening.html template substitution failed.')
}

const forbidden =
  /Redistribution_Prohibited|quanstella|\.vrm\b|\.lnk\b|file:\/\/|D:\\\\DeepSeek|(?:src|href)="(?:https?:)?\/\//i
const badMatch = html.match(forbidden)
if (badMatch) {
  throw new Error(`License/offline hygiene gate rejected opening-chapter1.html: matched "${badMatch[0]}"`)
}

const outDir = resolve(root, 'out')
const demosDir = resolve(root, 'public/demos')
await mkdir(outDir, { recursive: true })
await mkdir(demosDir, { recursive: true })

await writeFile(resolve(outDir, 'opening-chapter1.html'), html)

// Adjust relative gallery & sibling links when hosted inside public/demos/
const demosHtml = html
  .replaceAll('href="./demos/index.html"', () => 'href="./index.html"')
  .replaceAll('href="./level2.html"', () => 'href="../level2.html"')
await writeFile(resolve(demosDir, 'opening-chapter1.html'), demosHtml)

console.log(
  `out/opening-chapter1.html & public/demos/opening-chapter1.html  ${(Buffer.byteLength(html) / 1024 ** 2).toFixed(2)} MiB  ·  ${assetPaths.length} embedded assets`,
)
