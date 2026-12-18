import './adapt.mjs'
import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {gzipSync} from 'node:zlib'
const frames=['celadon','amber','moon','rose'].map(n=>'data:image/png;base64,'+read('dist/reference/'+n+'.png').toString('base64'))
const {outputFiles}=await build({entryPoints:['viewer.ts'],bundle:true,write:false,minify:true,target:'es2022',legalComments:'inline',define:{
 raw:JSON.stringify(gzipSync(read('surfaces.bin')).toString('base64')),
 layout:read('surfaces.json','utf8'),palettes:read('palettes.json','utf8'),shots:JSON.stringify(frames)
}})
const page=read('room.html','utf8').replace('<!--APP-->',()=>'<!--\n'+read('node_modules/three/LICENSE','utf8')+'\n-->\n<script>'+outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
write('../Apartment.html',page)
write('../Compare.html',read('compare.html'))
console.log('Apartment.html',Math.round(Buffer.byteLength(page)/1024),'KiB')
