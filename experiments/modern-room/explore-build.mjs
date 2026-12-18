import './adapt.mjs'
import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const frames=['celadon','amber','moon','rose'].map(n=>'data:image/png;base64,'+read('dist/reference/'+n+'.png').toString('base64'))
const {outputFiles}=await build({entryPoints:['explore.ts'],bundle:true,write:false,minify:true,target:'es2022',legalComments:'inline',define:{
 raw:JSON.stringify(gzipSync(read('surfaces.bin')).toString('base64')),
 layout:read('surfaces.json','utf8'),palettes:read('palettes.json','utf8'),shots:JSON.stringify(frames)
}})
const page=read('explore.html','utf8').replace('<!--APP-->',()=>'<!--\n'+read('node_modules/three/LICENSE','utf8')+'\n-->\n<script>'+outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
write('../Explore.html',page)
console.log('Explore.html',Math.round(Buffer.byteLength(page)/1024),'KiB',createHash('sha256').update(page).digest('hex'))
