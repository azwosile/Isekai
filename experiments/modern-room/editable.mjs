// Compile the room once for Node. Capture mesh boundaries before batching for WebGL.
// Use the same code, seed, matrices, triangles and custom normals as the viewer.
import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import * as T from 'three'
const dir='dist/editable/'
mkdirSync(dir,{recursive:true})
const names=['celadon','amber','moon','rose']
let s=read('apartment.ts','utf8').replaceAll('\r','')
function patch(marker,insert,replace=false){
 const a=s.indexOf(marker)
 assert.ok(a!==-1,marker)
 s=s.slice(0,a)+insert+(replace?'':marker)+s.slice(a+marker.length)
}
patch('new T.TextureLoader().loadAsync(s)','Object.assign(new T.Texture(),{name:s})',true)
patch(' const frames:'," let cursor=0;const marks=[];function start(name){cursor=room.parts.length;marks.push([cursor,name])}\n")
patch('   b.add(geom,id,0,0,0,t)',"   if(b===room)start('source/'+name)\n")
const sections=[
 ['// Cut a real window','01 外壳/玄关过梁'],
 ['box(E,-3.45,-1.471','01 外壳/侧窗与百叶'],
 ['box(S,-2.365','01 外壳/后墙与窗台'],
 ['for(const x of [-1.72','02 窗景/窗帘杆'],
 ['   const pos=(u:number,q:number)','02 窗景/窗帘'],
 ['box(B,.72,1.46','05 工作台/抽屉底座'],
 ['box(B,4.62,1.39','07 玄关/鞋柜底座'],
 ['// Recut the glowing','06 随身物/数字钟'],
 ['box(C,2.345','05 工作台/指示灯'],
 ['for(let row=0;row<5','05 工作台/键帽'],
 ['for(let i=0;i<3;i++)box(A,.72','05 工作台/抽屉把手'],
 ['for(const dx of [-1,1])','05 工作台/椅腿与扶手'],
 ['const lensZ=','06 随身物/相机镜组'],
 ['box(W,2.671','06 随身物/相纸'],
 ['for(let i=0;i<3;i++)box(B,1.049','06 随身物/便签字迹'],
 ['line(K,[[2.247','05 工作台/鼠标线'],
 ['   const x=5.34','07 玄关/雨伞'],
 ['box(B,4.668','07 玄关/置物架与挂钩'],
 ['for(const x of [4.134','07 玄关/拖鞋'],
 ['line(K,[[2.335','05 工作台/线缆'],
 ['disk(H,.413','05 工作台/台灯灯罩'],
 ['// Camera viewfinder','06 随身物/快门与取景器'],
 ['room.oval(K,2.22','05 工作台/鼠标滚轮'],
 ['// Pleated lamp','04 床头/百褶灯罩'],
 ['for(const x of [-.83','04 床头/床头柜腿'],
 ['// Draped throw','03 床品/条纹床毯'],
 ['   const x=-2.05+.493','03 床品/星纹抱枕'],
 ['for(let i=0;i<11;i++)box(B','03 床品/床头板压线'],
 ['// Pinboard','04 床头/帆船浮雕画'],
 ['line(K,[[-3.295','04 床头/暖白串灯'],
 ['// Broad print','02 窗景/相框'],
 ['plant(-.01','02 窗景/窗台绿植'],
 ['plant(3.059','02 窗景/落地绿植'],
 ['plant(2.227','02 窗景/小绿植'],
 ['for(let k=0;k<6;k++)','04 床头/书脊烫金'],
 ['// Glow at the far','07 玄关/吊灯'],
 ['for(const y of [-.579','07 玄关/门套']
]
for(const [marker,name] of sections)patch(marker,'start('+JSON.stringify(name)+');\n ')
patch(' const shell=top.build(mat)'," const cuts=marks.map(([a,name],i)=>[name,room.parts.slice(a,marks[i+1]?.[0])]); const roof=top.parts.slice();\n")
patch('return {original:','return {cuts,roof,original:',true)
await build({stdin:{contents:s,loader:'ts',resolveDir:process.cwd()},platform:'node',format:'esm',outfile:dir+'build.mjs',bundle:true,external:['three'],define:{
 raw:JSON.stringify(gzipSync(read('surfaces.bin')).toString('base64')),
 layout:read('surfaces.json','utf8'),shots:JSON.stringify(names),palettes:read('palettes.json','utf8')
}})
const {room}=await import('./'+dir+'build.mjs')
const model=await room(new T.MeshBasicMaterial())
const meta=[],data=[]
let offset=0, count=0
function save(name,geometry,pic=''){
 const list=[]
 for(const g of geometry){
   const p=g.attributes.position, n=g.attributes.normal, f=g.attributes.finish, uv=g.attributes.uv
   const v=new Float32Array(p.count*8)
   for(let j=0;j<p.count;j++){
     v.set([p.getX(j),-p.getZ(j),p.getY(j),n.getX(j),-n.getZ(j),n.getY(j),
       pic?uv.getX(j):f.getX(j),pic?uv.getY(j):f.getY(j)],8*j)
   }
   data.push(Buffer.from(v.buffer))
   list.push(p.count)
   count+=p.count
 }
 if(list.length)meta.push({name,offset,list,pic})
 offset=count
}
for(const [name,gg] of model.cuts)save(name,gg)
assert.equal(count,model.inside.geometry.attributes.position.count)
save('08 顶棚/天花与补墙',model.roof)
for(const [name,mesh] of [['09 室外/远景城市',model.exterior],['09 室外/金树',model.foliage],['09 室外/侧树',model.sideTree]]){
 mesh.updateMatrix()
 save(name,[mesh.geometry.clone().applyMatrix4(mesh.matrix)])
}
for(const [i,mesh] of model.decor.children.entries()){
 mesh.updateMatrix()
 save(['05 工作台/显示画面','06 随身物/照片','02 窗景/左墙画 1','02 窗景/左墙画 2'][i],[mesh.geometry.toNonIndexed().applyMatrix4(mesh.matrix)],mesh.material.uniforms.photo.value.name)
}
const models=[model.inside,model.shell,model.exterior,model.foliage,model.sideTree]
assert.equal(count,models.reduce((n,m)=>n+m.geometry.attributes.position.count,0)+model.decor.children.length*6)
write(dir+'meshes.bin',Buffer.concat(data))
write(dir+'meshes.json',JSON.stringify(meta,null,2))
console.log(meta.length,'objects,',count/3,'triangles, including packed picture planes')
