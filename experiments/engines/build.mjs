import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'
import { mkdir, writeFile } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
const sizes = {}
for (const id of ['three', 'babylon', 'playcanvas', 'canvas', 'pixi', 'phaser', 'konva', 'bench']) {
  const result = await build({
    entryPoints: [id + '.js'],
    bundle: id !== 'bench',
    minify: true,
    write: false,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    legalComments: 'none',
  })
  const bytes = result.outputFiles[0].contents
  sizes[id] = { bytes: bytes.length, gzip: gzipSync(bytes).length }
  await writeFile('dist/' + id + '.js', bytes)
}
await writeFile('dist/sizes.json', JSON.stringify(sizes))
await writeFile(
  'dist/index.html',
  '<!doctype html><meta charset="utf-8"><title>Engine probes</title><style>body{margin:0}canvas{display:block}canvas[hidden]{display:none}</style><script type="module" src="./bench.js"></script>',
)
console.table(sizes)
