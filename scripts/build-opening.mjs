// Bundle the entire story for file:// play, including the nested camera duel.
// Emits out/opening-chapter1.html and copies to public/demos/opening-chapter1.html.
import { glob, mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import { gzipSync, gunzipSync } from 'node:zlib'
import { score } from '../src/shared/audio/story-music.ts'

const root = resolve(import.meta.dirname, '..')
const musicPaths = [...new Set(Object.values(score).map(track => 'audio/bgm/' + track.file))]
const assetPaths = [
  ...musicPaths,
  'room/palettes.json',
  'room/surfaces.json',
  'room/surfaces.bin.gz',
  'world2d/assets2d.json',
  'world2d/mini-dark-sylvia.png',
  'models/sylvia-full-high.glb',
  'models/sylvia-q-ep4-web.glb',
  'models/sylvia-full-low.glb',
  'enemies/prism-petal-spirit-atlas.png',
]

const assets = Object.fromEntries(
  await Promise.all(
    assetPaths.map(async (rel) => {
      const bytes = await readFile(resolve(root, 'public/assets', rel))
      return [rel, (rel.endsWith('.glb') ? gzipSync(bytes, { level: 9 }) : bytes).toString('base64')]
    }),
  ),
)

async function bundle(input) {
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
        input: resolve(root, input),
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
  return { js: code[0].code, css: style.source }
}

const [opening, wind] = await Promise.all([
  bundle('src/demos/opening-chapter1/main.ts'),
  bundle('src/levels/windclock/main.ts'),
])

// A single copy of the room, character models and sprites is shared by both
// chapters. The hosted build loads the same level2.html via a regular URL.
const windTemplate = await readFile(resolve(root, 'level2.html'), 'utf8')
const windPage = windTemplate
  .replace('</head>', () => `<style>${wind.css}</style></head>`)
  .replace('<script type="module" src="/src/levels/windclock/main.ts"></script>', () =>
    `<script type="module">window.__windAsset=parent.__openingAsset;\n${wind.js.replace(/<\/script/gi, '<\\/script')}</script>`)
if (!windPage.includes('window.__windAsset=parent.__openingAsset') || windPage.includes('<script type="module" src=')) {
  throw new Error('Unexpected level2.html entry point.')
}

async function provideFiles(files, pages) {
  const urls = new Map()
  function decode(text) {
    let bytes
    if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(text)
    else {
      const raw = atob(text)
      bytes = new Uint8Array(raw.length)
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    }
    return bytes
  }
  function inflate(text) {
    const stream = new Blob([decode(text)]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream)
  }
  // Keep the large nested WebGL pages compressed until the handoff.
  window.__storyPage = async key => inflate(pages[key]).text()
  // Model files are losslessly compressed for the offline download. Both
  // chapters use the same object URLs, which live as long as the parent page.
  await Promise.all(Object.keys(files).filter(key => key.endsWith('.glb')).map(async key => {
    const model = new Blob([await inflate(files[key]).arrayBuffer()], { type: 'model/gltf-binary' })
    urls.set(key, URL.createObjectURL(model))
    delete files[key]
  }))
  window.__openingAsset = (url) => {
    const key = url.slice(url.indexOf('assets/') + 7)
    if (urls.has(key)) return urls.get(key)
    const text = files[key]
    if (!text) throw new Error('未打包的资源 ' + key)
    const bytes = decode(text)
    const type = key.endsWith('.json')
      ? 'application/json'
      : key.endsWith('.mp3') ? 'audio/mpeg'
      : key.endsWith('.png') ? 'image/png' : 'application/octet-stream'
    const blob = URL.createObjectURL(new Blob([bytes], { type }))
    urls.set(key, blob)
    delete files[key]
    return blob
  }
}

const license = await readFile(resolve(root, 'node_modules/three/LICENSE'), 'utf8')
const boss = await readFile(resolve(root, 'experiments/boss2d-demo/boss2d-offline.html'), 'utf8')
const ending = await readFile(resolve(root, 'public/demos/ending.html'), 'utf8')
if (!boss.includes('storyLink?.music') || !ending.includes('music') || !ending.includes('storyLink')) {
  throw new Error('Rebuild the boss and ending pages before packaging the story.')
}
function embedPage(page) {
  const compressed = gzipSync(page, { level: 9 })
  if (gunzipSync(compressed).toString() !== page) throw new Error('Chapter roundtrip failed')
  return compressed.toString('base64')
}
const pages = { boss: embedPage(boss), ending: embedPage(ending) }
const script = `await (${provideFiles.toString()})(${JSON.stringify(assets)},${JSON.stringify(pages)});\nwindow.__windPage=${JSON.stringify(windPage)};\n${opening.js}`
const template = await readFile(resolve(root, 'index.html'), 'utf8')

const ids = Array.from(template.matchAll(/\bid="([^"]+)"/g), (m) => m[1])
if (new Set(ids).size !== ids.length) {
  throw new Error('Duplicate HTML id in index.html')
}

const html = template
  .replace('</head>', () => `<style>${opening.css}</style>\n  </head>`)
  .replace(
    '<script type="module" src="/src/demos/opening-chapter1/main.ts"></script>',
    () => `<!--\n${license}\n-->\n    <script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script>`,
  )

if (html.includes('<script type="module" src=') || !html.includes('window.__openingAsset')) {
  throw new Error('index.html template substitution failed.')
}

const forbidden =
  /passage-opening\.mp3|music-for-all|Redistribution_Prohibited|quanstella|\.vrm\b|\.lnk\b|file:\/\/|D:\\\\DeepSeek|(?:src|href)="(?:https?:)?\/\//i
// User-activated attribution links are not network dependencies.
const creditLinks = /<a href="https:\/\/(?:www\.scottbuckley\.com\.au|peritune\.com|creativecommons\.org)\/[^"]*" target="_blank" rel="noopener noreferrer">/g
for (const page of [template.replace(creditLinks, '<a>'), opening.js, windPage, boss, ending]) {
  const badMatch = page.match(forbidden)
  if (badMatch) throw new Error(`License/offline hygiene gate rejected a page: matched "${badMatch[0]}"`)
}

// Compare the actual bytes, including the clips in the nested boss page.
// This catches both a stale chapter build and extra tracks in this edition.
const recordings = [opening.js, windPage, boss, ending].flatMap(page =>
  Array.from(page.matchAll(/data:audio\/[^;,]+;base64,([\w+/=]+)/g), m => m[1]))
const unmatched = new Set(recordings)
const voiceDirs = ['src/demos/opening-chapter1', 'src/levels/windclock', 'experiments/boss2d-demo']
for (const dir of voiceDirs) {
  for await (const file of glob(`${dir}/voice/*.mp3`, { cwd: root })) {
    const bytes = await readFile(resolve(root, file), 'base64')
    if (!unmatched.delete(bytes)) throw new Error('Missing voice recording: ' + file)
  }
}
if (unmatched.size || recordings.length !== 118) {
  throw new Error(`Expected only the 118 narration clips, found ${recordings.length} clips (${unmatched.size} unknown).`)
}
if (musicPaths.length !== 5) throw new Error('Expected five background tracks')
for (const file of musicPaths) {
  if (!Buffer.from(assets[file], 'base64').equals(await readFile(resolve(root, 'public/assets', file)))) {
    throw new Error('Incorrect music asset: ' + file)
  }
}
if (Buffer.byteLength(html) >= 100 * 1024 ** 2) throw new Error('Offline page exceeds 100 MiB')

const outDir = resolve(root, 'out')
const demosDir = resolve(root, 'public/demos')
await mkdir(outDir, { recursive: true })
await mkdir(demosDir, { recursive: true })

await writeFile(resolve(outDir, 'opening-chapter1.html'), html)
await writeFile(resolve(outDir, '试印版人生-最终版.html'), html)

// Keep the standalone artefact byte-identical to the one checked into public/demos/.
await writeFile(resolve(demosDir, 'opening-chapter1.html'), html)

console.log(
  `out/试印版人生-最终版.html  ${(Buffer.byteLength(html) / 1024 ** 2).toFixed(2)} MiB  ·  ${recordings.length} voice clips + ${musicPaths.length} music tracks`,
)
