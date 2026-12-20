import { gameSource } from './compose.mjs'
// Node only. No bundler or network needed.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const local = file => new URL(file, import.meta.url)
const read = file => readFileSync(local(file), 'utf8')
const script = (js, attr = '') => '<script' + attr + '>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>'
const literal = text => JSON.stringify(text).replaceAll('<', '\\u003c')
function spliceOnce(source, marker, value) {
  const i = source.indexOf(marker)
  if (i < 0 || source.indexOf(marker, i + marker.length) !== -1) throw new Error('Expected one ' + marker)
  return source.slice(0, i) + value + source.slice(i + marker.length)
}

const input = read('index.html').replaceAll('\r\n', '\n')
const start = input.indexOf('<script>\n(() => {', input.indexOf('window.__BOSS2D_ASSETS__'))
const end = input.lastIndexOf('</script>')
if (start < 0 || end <= start) throw new Error('Cannot locate inline game')
const synced = input.slice(0, start) + '<script>\n' + gameSource() + '\n' + input.slice(end)

if (process.argv[2] === '--sync') {
  if (input !== synced) writeFileSync(local('index.html'), synced)
} else {
  if (input !== synced) throw new Error('Run node pack.mjs --sync before packaging')
  const dest = resolve(process.argv[2] || 'boss2d-offline.html')
  if (dest === fileURLToPath(local('index.html'))) throw new Error('Choose another output file')

  // srcdoc has no query string. Set the two launch flags only in the offline copy.
  let print = spliceOnce(read('print-transition-demo.html'),
    "new URLSearchParams(location.search).get('autoplay')==='1'", 'true')
  let duel = spliceOnce(read('camera-duel.js'),
    "  if (new URLSearchParams(location.search).get('duel') !== '1') return;", '')
  duel = spliceOnce(duel, 'await new Promise((resolve,reject) => {',
    'if (!window.SylviaKit) await new Promise((resolve,reject) => {')
  print = spliceOnce(print, '<link rel="stylesheet" href="./camera-duel.css?v=perf8voice">',
    '<style>\n' + read('camera-duel.css') + '\n</style>')

  // Store the rig only once. Insert its script ahead of the duel on each launch
  // so the iframe constructs its own WebGL objects and typed arrays.
  const meter = '<script src="./frame-meter.js"></script>'
  const meterCode = script(read('frame-meter.js'))
  print = spliceOnce(print, meter, meterCode)
  const marker = '<script src="./camera-duel.js?v=perf8voice"></script>'
  const [before, after, duplicate] = print.split(marker)
  if (after === undefined || duplicate !== undefined) throw new Error('Expected one ' + marker)
  const srcdoc = literal(before) + " + document.getElementById('ep6-script').outerHTML + " + literal(script(duel) + after)
  let result = spliceOnce(spliceOnce(input, meter, meterCode), '<script src="./desk-stage.js"></script>',
    script(read('desk-stage.js')) + script(read('assets/sylvia-ep6.js'), ' id="ep6-script"'))
  result = spliceOnce(result, "printDemoFrame.src = './print-transition-demo.html?autoplay=1&duel=1&v=perf8voice';",
    'printDemoFrame.srcdoc = ' + srcdoc + ';')
  result = spliceOnce(result, "printDemoFrame.src = 'about:blank';",
    "printDemoFrame.removeAttribute('srcdoc'); printDemoFrame.src = 'about:blank';")
  const clips = Object.fromEntries(Array.from(read('voice-lines.js').matchAll(/"(c\d\d[a-c]?)":/g), ([, id]) =>
    [id, 'data:audio/mpeg;base64,' + readFileSync(local('voice/' + id + '.mp3')).toString('base64')]))
  result = spliceOnce(result, '<script src="./voice-lines.js"></script>',
    script(read('voice-lines.js') + '\nwindow.bossClips=' + literal(clips) + ';'))
  writeFileSync(dest, result)
}
