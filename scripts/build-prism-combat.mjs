// Build a standalone double-click-playable out/prism-combat.html from the exact same
// TypeScript source and runtime assets as /prism-combat.html.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const assetPaths = [
  'world2d/assets2d.json',
  'enemies/prism-petal-spirit-atlas.png',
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
      input: resolve(root, 'src/levels/prism-combat/main.ts'),
      output: { codeSplitting: false },
    },
  },
})

const { output } = Array.isArray(result) ? result[0] : result
const code = output.filter((f) => f.type === 'chunk')
const style = output.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
if (output.length !== 2 || code.length !== 1 || !style || code[0].imports.length || code[0].dynamicImports.length) {
  throw new Error('Portable prism-combat build expects exactly one chunk and one stylesheet.')
}

function provideFiles(files) {
  const urls = new Map()
  window.__prismAsset = (url) => {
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
      : key.endsWith('.png')
        ? 'image/png'
        : 'application/octet-stream'
    const blob = URL.createObjectURL(new Blob([bytes], { type }))
    urls.set(key, blob)
    delete files[key]
    return blob
  }
}

const script = `(${provideFiles.toString()})(${JSON.stringify(assets)});\n${code[0].code}`
const html = (await readFile(resolve(root, 'prism-combat.html'), 'utf8'))
  .replace('</head>', () => `<style>${style.source}</style>\n  </head>`)
  .replace(
    '<script type="module" src="/src/levels/prism-combat/main.ts"></script>',
    () => `<script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script>`,
  )

if (html.includes('<script type="module" src=') || !html.includes('window.__prismAsset')) {
  throw new Error('prism-combat.html template substitution failed.')
}

const forbidden =
  /Redistribution_Prohibited|quanstella|\.vrm\b|\.lnk\b|file:\/\/|D:\\\\DeepSeek|(?:src|href)="(?:https?:)?\/\//i
const badMatch = html.match(forbidden)
if (badMatch) {
  throw new Error(`License/offline hygiene gate rejected prism-combat.html: matched "${badMatch[0]}"`)
}

const outDir = resolve(root, 'out')
const demosDir = resolve(root, 'public/demos')
await mkdir(outDir, { recursive: true })
await mkdir(demosDir, { recursive: true })
await writeFile(resolve(outDir, 'prism-combat.html'), html)

const demosHtml = html.replaceAll('>返回主工程</a>', () => '>返回演示中心</a>')
await writeFile(resolve(demosDir, 'prism-combat.html'), demosHtml)
console.log(
  `out/prism-combat.html & public/demos/prism-combat.html  ${(Buffer.byteLength(html) / 1024 ** 2).toFixed(2)} MiB  ·  ${assetPaths.length} embedded assets`,
)
