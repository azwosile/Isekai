import { createReadStream, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// Serve the self-contained boss page byte-for-byte. Transforming its nested
// print frame as another Vite HTML entry would break the inline scripts.
const bossFile = resolve(import.meta.dirname, 'experiments/boss2d-demo/boss2d-offline.html')
const bossPath = 'demos/boss2d-offline.html'

export default defineConfig({
  base: './',
  plugins: [{
    name: 'isekai-boss-page',
    configureServer(server) {
      server.middlewares.use('/' + bossPath, (_req, res, next) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        createReadStream(bossFile).on('error', next).pipe(res)
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: bossPath, source: readFileSync(bossFile) })
    },
  }],
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: [
        'index.html',
        'sandbox.html',
        'opening.html',
        'level2.html',
        'selfie-demo.html',
        'passage-ep6.html',
        'prism-combat.html',
        'boss-preview.html',
      ],
    },
  },
})
