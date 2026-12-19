const fs = require('node:fs');
const path = require('node:path');
const es = require('esbuild');
const root = path.resolve(__dirname, '../..');
const files = ['room.js', 'props.js', 'cast.js', 'flight.js', 'blocking.js', 'last.js'];
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const code = es.buildSync({
  stdin: { contents: files.map(read).join('\n'), resolveDir: __dirname, sourcefile: 'ending.js' },
  bundle: true, write: false, platform: 'browser', target: 'es2021',
  minify: true, legalComments: 'inline',
  define: { __QA__: 'false', 'import.meta.env.BASE_URL': JSON.stringify('./') },
  loader: { '.glb': 'dataurl', '.jpg': 'dataurl', '.png': 'dataurl' }
}).outputFiles[0].text;
const output = read('shell.html').replace('__CODE__', () => code.replace(/<\/script/gi, '<\\/script'));
const destination = path.join(root, 'public/demos/ending.html');
fs.writeFileSync(destination, output);
console.log(destination, Buffer.byteLength(output));
