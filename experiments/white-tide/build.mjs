import { build } from 'esbuild'
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
const { outputFiles } = await build({
  entryPoints:['main.ts'], bundle:true, write:false, minify:true, target:'es2022', legalComments:'inline'
})
const license = read('node_modules/three/LICENSE','utf8')
mkdirSync('dist',{ recursive:true })
const page = read('shell.html','utf8').replace('<!--APP-->', () =>
  '<!--\n'+license+'\n-->\n<script>'+outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
write('dist/Arcade.html',page)
console.log('Arcade.html',Math.round(Buffer.byteLength(page)/1024),'KiB')
