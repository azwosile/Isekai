// Rebuild the portable chapter from the same TypeScript and assets as /level2.html.
// Keep the world and model loaders intact; no global fetch interception, network,
// service worker, local server or permission to read adjacent files is required.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const paths = [
  'room/palettes.json', 'room/surfaces.json', 'room/surfaces.bin.gz',
  'world2d/assets2d.json', 'enemies/prism-petal-spirit-atlas.png',
  'models/sylvia-q-ep4-web.glb', 'models/sylvia-full-low.glb', 'models/sylvia-full-high.glb',
]
const assets = Object.fromEntries(await Promise.all(paths.map(async path => [
  path, (await readFile(resolve(root, 'public/assets', path))).toString('base64'),
])))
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
      input: resolve(root, 'src/levels/windclock/main.ts'),
      output: { codeSplitting: false },
    },
  },
})
const { output } = Array.isArray(result) ? result[0] : result
const code = output.filter(f => f.type === 'chunk')
const style = output.find(f => f.type === 'asset' && f.fileName.endsWith('.css'))
if (output.length !== 2 || code.length !== 1 || !style || code[0].imports.length || code[0].dynamicImports.length) {
  throw new Error('Portable chapter needs exactly one self-contained script and one style sheet.')
}

// Stringified in the output. Decode the EP6 tiers only on first use. URLs are
// shared across resets and are released by the browser on closing the page.
function provideFiles(files) {
  const urls = new Map()
  window.__windAsset = url => {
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
    const type = key.endsWith('.json') ? 'application/json' :
      key.endsWith('.glb') ? 'model/gltf-binary' :
      key.endsWith('.png') ? 'image/png' : 'application/octet-stream'
    const blob = URL.createObjectURL(new Blob([bytes], { type }))
    urls.set(key, blob)
    delete files[key]
    return blob
  }
}

const script = `(${provideFiles.toString()})(${JSON.stringify(assets)});\n${code[0].code}`
const html = (await readFile(resolve(root, 'level2.html'), 'utf8'))
  .replace('</head>', () => `<style>${style.source}</style>\n  </head>`)
  .replace('<script type="module" src="/src/levels/windclock/main.ts"></script>', () =>
    `<script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script>`)
if (html.includes('<script type="module" src=') || !html.includes('window.__windAsset')) {
  throw new Error('The chapter template has changed.')
}
const out = resolve(root, 'out')
await mkdir(out, { recursive: true })
await writeFile(resolve(out, 'level2.html'), html)
console.log(`out/level2.html  ${(Buffer.byteLength(html) / 1024 ** 2).toFixed(2)} MiB  ·  ${paths.length} embedded assets`)
