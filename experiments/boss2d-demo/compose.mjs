// The offline page runs a single closure even on file:// with modules disabled.
// Use the same script in the tests, the source entry and the standalone build.
import { readFileSync } from 'node:fs'

export function gameSource() {
  const files = ['combat2d.js', 'palm.js', 'game.js']
  const parts = files.map(file => readFileSync(new URL('./src/' + file, import.meta.url), 'utf8'))
  return "(() => {\n'use strict';\n" + parts.join('\n') + '})();'
}
