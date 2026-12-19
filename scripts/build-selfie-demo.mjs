// Build a completely independent 3D -> 2D camera-portal study into one file.
// It deliberately embeds only the Q model and uses fresh procedural stage,
// camera, card and 2D illustration assets from src/demos/selfie-portal-demo.ts.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const model = (await readFile(resolve(root, 'public/assets/models/sylvia-q-ep4-web.glb'))).toString('base64')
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
      input: resolve(root, 'selfie-demo.html'),
      output: { codeSplitting: false, inlineDynamicImports: true },
    },
  },
})
const { output } = Array.isArray(result) ? result[0] : result
const code = output.find((file) => file.type === 'chunk')
const style = output.find((file) => file.type === 'asset' && file.fileName.endsWith('.css'))
if (!code || !style || code.imports.length || code.dynamicImports.length) throw new Error('Selfie demo must be self-contained.')

const provide = (file) => {
  window.__selfieModelBase64 = file
  const raw = Uint8Array.fromBase64 ? Uint8Array.fromBase64(file) : (() => {
    const text = atob(file)
    const bytes = new Uint8Array(text.length)
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
    return bytes
  })()
  const blob = URL.createObjectURL(new Blob([raw], { type: 'model/gltf-binary' }))
  window.__selfieAsset = () => blob
}
const script = `(${provide.toString()})(${JSON.stringify(model)});\n${code.code}`
const html = (await readFile(resolve(root, 'selfie-demo.html'), 'utf8'))
  // Use function replacers. The minified Three.js bundle contains `$'` and
  // `$`` sequences that String#replace would otherwise expand inside the
  // replacement string, corrupting the inline module before the browser sees it.
  .replace('</head>', () => `<style>${style.source}</style>\n  </head>`)
  .replace('<script type="module" src="/src/demos/selfie-portal-demo.ts"></script>', () => `<script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script>`)
if (html.includes('<script type="module" src=') || !html.includes('__selfieAsset')) throw new Error('Selfie demo template changed.')
const out = resolve(root, 'out')
await mkdir(out, { recursive: true })
await writeFile(resolve(out, '自拍入画-独立镜头样片.html'), html)
console.log(`out/自拍入画-独立镜头样片.html  ${(Buffer.byteLength(html) / 1024 ** 2).toFixed(2)} MiB`)
