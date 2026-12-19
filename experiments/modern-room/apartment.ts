import * as T from 'three'
import {printVertex,printFragment,glazing,surfaceMap} from './surface-map.ts'
import {Builder, crown, petal} from './forms.ts'
import {STONE as S, LIP as W, BRASS as A, TEAL as TQ, LEAF as L, BARK as B, GRASS as G, FAR, ROCK, CRYSTAL as C, GUIDE as K, INSET as I, EDGE as E, MIST, SHINE as H, DEEP} from './roomLight.ts'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
type V=[number,number,number]
type RoomLayout={parts:[string,string,number,number,V][]}
export interface RoomRuntimeSource{
  readonly rawUrl:string
  readonly layoutUrl:string
  readonly shots:readonly string[]
  readonly buildOriginal?:boolean
}
export interface RoomMaterials{
  readonly bedroom?:T.Material
  readonly exterior?:T.Material
  readonly foliage?:T.Material
  readonly sharedFoliageGeo?:T.BufferGeometry
}
export interface RoomOptions{
  readonly buildOriginal?:boolean
}
declare const raw:string, shots:string[], layout:RoomLayout
const rgb:Record<string,[number,number]>={
 'Monitor cyan':[C,0],'UI cyan':[H,0],'Curtain taupe':[W,.1],'Rainy night':[DEEP,0],
 'Glass rain sheen':[I,0],'Window city lights':[FAR,0],'Window amber lights':[H,2],
 'Brushed brass':[A,.1],'Warm grey plaster':[S,.1],'Plaster trim':[W,0],'Wall shadow':[E,.2],
 'Warm oak':[B,.26],'Light oak floor':[S,0],'Walnut':[B,-.14],'Charcoal metal':[K,-.16],'Matte black':[K,-.48],
 'Linen':[W,.15],'Fresh sheets':[W,.2],'Blue grey blanket':[TQ,.16],'Sage plant':[G,.08],'Plant highlights':[G,.28],
 'Terracotta':[L,-.74],'Warm bulb':[H,2],'Photo paper':[W,.42],'Photo rust':[L,-.79],'Photo ochre':[A,.38],'Photo blue':[TQ,.21],
 'Dark mirror':[DEEP,0],'Rain streak':[W,0],'Quiet blue rug':[TQ,-.16],'Curtain edge':[E,.32],'Curtain linen':[I,.06],
 'Mirror offset reflection':[K,0],'Headphone teal':[TQ,-.07],'Sticky note pink':[L,-.8],'Switch ivory':[W,.1]
}
const PI=Math.PI,{cos,sin}=Math
const point=([x,y,z]:V):V=>[x,z,-y]
let seed=37124
function rand(){return ((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296}
async function decode(rawUrl?:string){
 if(rawUrl){
  const res=await fetch(rawUrl)
  if(!res.ok)throw new Error(`Failed to fetch room geometry (${res.status}): ${rawUrl}`)
  const buf=await res.arrayBuffer()
  const head=new Uint8Array(buf,0,Math.min(2,buf.byteLength))
  if(head[0]===0x1f&&head[1]===0x8b){
   const decompressed=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
   return new Float32Array(decompressed)
  }
  return new Float32Array(buf)
 }
 const str=atob(raw)
 const data=Uint8Array.from(str,c=>c.charCodeAt(0))
 const buff=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 return new Float32Array(buff)
}
export async function room(mat:T.Material, runtime?:RoomRuntimeSource, materials?:RoomMaterials, options?:RoomOptions){
 seed=37124
 const buildOriginal=options?.buildOriginal??runtime?.buildOriginal??true
 const bedroomMat=materials?.bedroom??mat
 const exteriorMat=materials?.exterior??mat
 const foliageMat=materials?.foliage??mat
 const shotList=runtime?runtime.shots:shots
 const layoutPromise:Promise<RoomLayout>=runtime
  ? fetch(runtime.layoutUrl).then(async r=>{
      if(!r.ok)throw new Error(`Failed to fetch room layout (${r.status}): ${runtime.layoutUrl}`)
      return (await r.json()) as RoomLayout
    })
  : Promise.resolve(layout)
 const [src,activeLayout,textures]=await Promise.all([
  decode(runtime?.rawUrl),
  layoutPromise,
  Promise.all(shotList.map(s=>new T.TextureLoader().loadAsync(s)))
 ])
 for(const tex of textures)tex.anisotropy=4
 const original=new Builder()
 const room=new Builder(),far=new Builder(),decor=new T.Group(),top=new Builder()
 const frames:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>[]=[]
 const pane=(x:number,y:number,z:number,w:number,h:number,index:number,angle=0,light=1)=>{
  const picture=new T.ShaderMaterial({uniforms:{photo:{value:textures[index]},light:{value:light},
      monitor:{value:frames.length===0},swatch:{value:surfaceMap()}},
   vertexShader:printVertex,fragmentShader:printFragment})
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),picture)
  mesh.position.set(x,z,-y);mesh.rotation.z=angle
  decor.add(mesh);frames.push(mesh)
  return mesh
 }
 const box=(id:number,x:number,y:number,z:number,w:number,d:number,h:number,t=0,r=0)=>{
  if(!r){room.box(id,x,z,-y,w,h,d,t);return}
  room.add(new RoundedBoxGeometry(w,h,d,1,r),id,x,z,-y,t)
 }
 const shaft=(id:number,p:V,q:V,r:number,s=r,t=0)=>room.stem(id,point(p),point(q),r,s,t)
 const disk=(id:number,x:number,y:number,z:number,r:number,h:number,t=0,top=r,n=24)=>room.disk(id,x,z,-y,r,h,top,t,n)
 const line=(id:number,P:V[],r:number,t=0)=>room.add(new T.TubeGeometry(new T.CatmullRomCurve3(P.map(v=>new T.Vector3(...point(v)))),P.length*5,r,6),id,0,0,0,t)
 const ring=(id:number,x:number,y:number,z:number,r:number,b:number,t=0)=>room.add(new T.TorusGeometry(r,b,6,18),id,x,z,-y,t)
 const skip=/^(Main back wall|Main left wall|Curtain |Glass rain|City |Skyline|Distant |Rain|Window water|Window plant|Abstract photo|Photo |Mirror reflected|Monitor UI|Monitor screen|Bed seam|Pillow piping|Blanket fold fine|Throw corner|Folded receipt|Sticky note text|Keyboard key|Headphone cable|Camera cable|Monitor cable|Chair leg|Desk wall|Outlet |Bedside lamp shade)/
 let imported=0
 for(const [name,material,offset,count,center] of activeLayout.parts){
   if(buildOriginal){
     const pv=new Float32Array(count*3),pn=new Float32Array(count*3)
     for(let j=0;j<count;j++){
      const a=offset+6*j
      pv[3*j]=src[a]!;pv[3*j+1]=src[a+2]!;pv[3*j+2]=-src[a+1]!
      pn[3*j]=src[a+3]!;pn[3*j+1]=src[a+5]!;pn[3*j+2]=-src[a+4]!
     }
     const base=new T.BufferGeometry()
     base.setAttribute('position',new T.BufferAttribute(pv,3))
     base.setAttribute('normal',new T.BufferAttribute(pn,3))
     const [baseId,bias]=rgb[material]||[K,0]
     original.add(base,baseId,0,0,0,bias)
   }
   if(skip.test(name))continue
   const n=name.replace(/\.\d+$/,'')
   let [id,t]=rgb[material]||[K,0]
   const [cx,cy,cz]=center
   const v=new Float32Array(count*3),u=new Float32Array(count*3)
   const s=[1,1,1] as V,to=[cx,cy,cz] as V
   let turn=0
   function place(x:number,y:number,z:number,sx=1,sy=sx,sz=sx){to[0]=x;to[1]=y;to[2]=z;s[0]=sx;s[1]=sy;s[2]=sz}
   if(n=='Clock time')continue
   // Keep the original opening, without coplanar faces on the lintel or the threshold.
   if(n=='Door lintel')place(3.465,.115,2.365,1,.733,1.096)
   if(n=='Entry floor')place(4.625,.45,-.09,2.30/2.45,1,1)
   if(n=='Desk lamp shade')id=TQ
   if(n=='Ceiling spot')place(cx,.2,2.666,1,1,1.45)
   if(n=='Bed headboard')place(cx,1.84,.82,1,1,.59)
   if(n=='Pillow')place(-2.05+(cx+2.05)*.756,1.235,1.031,1.012,.936,1.55)
   if(n=='Folded blanket'){place(cx,cy,.933,1.025,1,1.2);id=E;t=-.32}
   if(n=='Blanket fold ridge'||n=='Umbrella')continue
   if(n=='Book spine')place(-1.31+(cx+1.55)*.77,2.034,1.14,.91,.93,.69)
   if(n=='Bedside table top')place(cx,1.47,.91,1,.87,.62)
   if(n=='Desk lamp shade')continue
   if(n.startsWith('Bedside lamp'))place(cx,cy, .955+(cz-1.075)*.862,.86)
   if(n=='Bedside lamp bulb')id=H
   if(n=='Low cabinet')place(-.474,2.17,.49,1,.91,1.065)
   if(n=='Bedside table leg')continue
   if(n=='Desk top')place(cx,1.5,.822,1,1.25,.6)
   if(n=='Desk leg'||n=='Desk modesty panel')place(cx,cy,cz*.72,1,1,.72)
   if(n=='Desk leg')place(cx,cy,.39,1,1,.687)
   if(n=='Umbrella bucket'||n=='Laundry basket')to[2]-=n=='Umbrella bucket'?.167:.126
   if(n=='Bag flap')place(4.72,1.227,1.22,.8,1,1)
   if(n=='Laundry weave')to[2]-=.15
   if(n=='Drawer pedestal'||n=='Drawer inset'){place(cx,n=='Drawer inset'?1.084:1.46,cz*.745,1,n=='Drawer inset'?1:1.12,.745);if(n=='Drawer inset'){id=B;t=.16}}
   if(n=='Monitor frame')place(1.78,1.675,1.395,.78,.84,.752)
   if(n=='Monitor stand')place(1.78,1.727,1.006,.66,1,.54)
   if(n=='Monitor foot')place(1.78,1.66,.891,.81,1,.7)
   if(n=='Keyboard')place(1.68,1.19,.891,.75,.614,.66)
   if(n=='Mouse')place(2.221,1.21,.909,.62)
   if(n.startsWith('Instant camera'))place(2.84+(cx-2.82)*.805,1.404+(cy-1.27)*.805,.87+(cz-1.18)*.805,.805)
   if(n=='Clock body')place(.705,1.189+(cy-1.44),.951,.9)
   if(n.startsWith('Desk lamp'))place(cx+.068,1.61,.87+(cz-1.195)*.994,.83,.83,.98)
   if(n=='Desk lamp arm')place(.516,1.61,1.244,.93)
   if(n=='Desk lamp base')to[0]=.622
   if(n.includes('Mug')||n=='Ceramic mug')place(2.437+(cx-2.18)*.688,1.532+(cy-1.38)*.688,.87+(cz-1.181)*.688,.688)
   if(n=='USB hub'||n.startsWith('USB port'))place(1.173+(cx-1.18)*.74,1.654+(cy-1.4)*.74,.892,.74)
   if(n.startsWith('Headphone')){
     const axis=n=='Headphone headband'
     place(2.768+((axis?0:cx)-2.65)*.72,1.772+((axis?0:cy)-1.34)*.72,.961+((axis?0:cz)-1.28)*.72,.72)
   }
   if(n=='Desk pen')place(-.036,.548,-.008,.714)
   if(n=='Paper stack')place(1.077,1.271,.888,.77,.81,.94)
   if(n=='Pink sticky note')place(1.051,1.221,.911,.56)
   if(n=='Chair back'||n=='Chair seat'){
     turn=-.39
     place(1.765+sin(turn)*(cy-.15)*(-.67),.13+cos(turn)*(cy-.15)*.67,.49+(cz-.66)*.67,.669)
     id=TQ;t=n=='Chair seat'?.55:.14
   }
   if(n=='Entry mirror'||n=='Entry mirror frame'||n=='Entry number')continue
   if(n=='Window transom'||n=='Window mullion'){id=K;t=.21}
   if(n=='Ceiling rail'||n=='Ceiling spot'){to[2]+=.018}
   for(let j=0;j<count;j++){
    const a=offset+6*j
    const x=(src[a]!-cx)*s[0],y=(src[a+1]!-cy)*s[1],z=(src[a+2]!-cz)*s[2]
    const nx=src[a+3]!/s[0],ny=src[a+4]!/s[1],nz=src[a+5]!/s[2]
    const l=Math.hypot(nx,ny,nz)||1
    v[3*j]=to[0]+x*cos(turn)-y*sin(turn);v[3*j+1]=to[2]+z;v[3*j+2]=-to[1]-x*sin(turn)-y*cos(turn)
    u[3*j]=(nx*cos(turn)-ny*sin(turn))/l;u[3*j+1]=nz/l;u[3*j+2]=-(nx*sin(turn)+ny*cos(turn))/l
   }
   const geom=new T.BufferGeometry()
   geom.setAttribute('position',new T.BufferAttribute(v,3));geom.setAttribute('normal',new T.BufferAttribute(u,3))
   const b=n.startsWith('Ceiling')?top:room
   b.add(geom,id,0,0,0,t)
   imported++
 }
 // Cut a real window in the render copy. Keep the original framing and moulding.
 box(S,3.453,.171,2.695,.16,2.649,.327)
 box(E,-3.45,-1.471,1.434,.16,2.418,2.909)
 box(E,-3.45,2.459,1.434,.16,.445,2.909)
 box(E,-3.45,1.0,.526,.16,2.499,1.052)
 box(E,-3.45,1.0,2.741,.16,2.499,.272)
 for(const z of [1.048,1.935,2.594])box(K,-3.381,.991,z,.12,2.486,.052,.1)
 for(const y of [-.237,.575,1.391,2.222])box(K,-3.38,y,1.82,.12,.053,1.588,.12)
 box(W,-3.297,1.0,1.048,.24,2.57,.053,.174)
 box(W,-3.303,1.009,2.606,.158,2.587,.094)
 for(let j=0;j<6;j++)box(B,-3.306,.994,2.542-j*.069,.099,2.49,.024,.16)
 for(const y of [-.079,2.052])shaft(A,[-3.239,y,2.58],[-3.239,y,2.133],.005)
 shaft(K,[-3.21,2.083,2.542],[-3.21,2.083,1.785],.004)
 disk(A,-3.21,2.083,1.761,.019,.053)
 box(S,-2.365,2.68,1.405,2.056,.16,2.92)
 box(S,3.03,2.68,1.405,.784,.16,2.92)
 box(E,.65,2.68,.352,3.982,.16,.702)
 box(S,.65,2.68,2.793,3.982,.16,.143)
 box(W,.65,2.458,.686,4.26,.4,.077,.24,.012)
 // Extensions only needed behind the indoor cameras.
 top.box(S,0,2.925,.68,6.9,.12,6.94,.14)
 top.box(E,-3.45,1.41,3.34,.16,2.93,1.38)
 top.box(S,3.45,1.41,3.34,.16,2.93,1.38)
 top.box(S,0,-.09,3.34,6.95,.18,1.33)
 top.box(K,.2,2.813,-.2,3.3,.106,.08)
 top.box(E,4.55,2.634,-.44,2.45,.13,2.54)
 top.box(S,4.55,1.29,.839,2.45,2.65,.08)
 for(const x of [-1.72,3.02])shaft(A,[x,2.332,2.769],[x,2.332,2.815],.035)
 shaft(A,[-1.79,2.32,2.795],[3.09,2.32,2.795],.023)
 // Continuous hanging fabric with drawn-in waist, uneven hem and sewn bands.
 for(const side of [-1,1]){
   const pos=(u:number,q:number):V=>{
    const knot=Math.exp(-((q-.65)**2)/.031)
    const phase=u*PI*11+.54*sin(u*7+q*3)+.72*sin(11*u+3)*q
    const x=.65+side*(2.28-u*(.85-.52*knot-.14*q+.024*sin(phase)))
    const y=2.29+(.082-.046*knot)*cos(phase)-q*.07+.034*sin(PI*q)
    return [x,y,2.759-(2.622+.02*cos(phase)+.024*sin(6*u))*q]
   }
   for(const [lo,hi,id] of [[0,.048,E],[.048,.624,W],[.624,.66,A],[.66,.932,W],[.932,.942,TQ],[.942,.963,W],[.963,1,E]] as const){
     const v=[],idx=[],nx=44,ny=Math.max(2,Math.ceil(32*(hi-lo)))
     for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
       v.push(...point(pos(i/nx,lo+(hi-lo)*j/ny)))
       const a=j*(nx+1)+i
       if(i&&j)idx.push(a-(nx+2),a-(nx+1),a,a-(nx+2),a,a-1)
     }
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals()
     room.add(g,id,0,0,0,.09)
   }
   for(let i=0;i<=8;i++)ring(A,pos(i/8,0)[0],2.329,2.775,.042,.007)
   const x=pos(1,.642)[0]
   line(A,[[x,2.244,1.1],[x-side*.076,2.154,1.043],[x,2.137,.87]],.009)
   disk(A,x,2.137,.818,.043,.127,.17,.012)
 }

 // Desk, click keys, hood hardware and an actual image of the reference world.
 const monitor=pane(1.78,1.631,1.401,1.236,.695,0)
 box(B,.72,1.46,.051,.472,.563,.102,-.21)
 box(B,4.62,1.39,.061,1.56,.421,.122,-.24)
 // Recut the glowing type as thin seven-segment LEDs.
 for(const [j,bits] of ['abcdef','abged','bc','abc'].entries()){
   const x=.705+(j-1.5)*.046+(j<2?-.01:.01)
   for(const [k,letter] of [...'abcdefg'].entries()){
     if(!bits.includes(letter))continue
     const h=k%3===0
     box(H,x+[0,1,1,0,-1,-1,0][k]!*.015,1.142,.951+[2,1,-1,-2,-1,1,0][k]!*.016,h?.026:.005,.004,h?.005:.027,2)
   }
 }
 for(const s of [-1,1])box(H,.705,1.142,.951+.012*s,.006,.004,.006,2)
 box(C,2.345,1.63,1.038,.027,.004,.007)
 for(let row=0;row<5;row++)for(let col=0;col<16;col++){
   if(row===0&&col>=4&&col<=9&&col!==6)continue
   const long=row===0&&col===6
   box(row===4&&col===0?L:(row===0||col>13?I:W),1.68+((long?6.5:col)-7.5)*.047,1.19+(row-2)*.039,.921,long?.275:.043,.034,.019,-.76)
 }
 for(let i=0;i<3;i++)box(A,.72,1.059,(.35+i*.31)*.745+.012,.19,.037,.021,.04,.006)
 for(const dx of [-1,1])for(const dy of [-1,1]){
   const corner=(a:number,z:number):V=>[1.765+a*(dx*cos(-.39)-dy*sin(-.39)),.13+a*(dx*sin(-.39)+dy*cos(-.39)),z]
   shaft(K,corner(.31,.039),corner(.247,.49),.024,.034)
   shaft(A,corner(.309,.04),corner(.303,.101),.026)
 }
 for(const x of [-1,.2,1.4])top.disk(H,x,2.562,-.2,.051,.007,.051,2,32)
 for(const s of [-1,1]){
   const a=.287*s
   const rot=(q:number,h:number):V=>[1.765+a*cos(-.39)-q*sin(-.39),.13+a*sin(-.39)+q*cos(-.39),h]
   line(A,[rot(-.243,.47),rot(-.25,.681),rot(.125,.691),rot(.22,.655),rot(.224,.496)],.017)
   line(B,[rot(-.17,.684),rot(.053,.693),rot(.11,.688)],.029,.43)
 }
 // Textile inlay around the chair frame.
 for(const s of [-1,1]){
   const part=new RoundedBoxGeometry(.028,.618,.023,2,.01).rotateY(-.39)
   room.add(part,B,1.765+.282*s*cos(-.39)+.321*sin(-.39),.834,.321*cos(-.39)-.13-.282*s*sin(-.39),.131)
 }
 const lensZ=1.031
 for(const [r,d,id] of [[.092,1.198,K],[.077,1.188,A],[.067,1.18,K],[.041,1.17,TQ],[.032,1.16,K]] as const)
   shaft(id,[2.84,d+.019,lensZ],[2.84,d,lensZ],r)
 ring(C,2.84,1.158,lensZ,.038,.002)
 box(K,2.84,1.235,.903,.26,.019,.021,0,.005)
 box(W,2.989,1.238,1.096,.067,.014,.052,.08,.008)
 disk(A,2.713,1.32,1.169,.043,.039)
 line(K,[[2.99,1.4,1.145],[3.084,1.34,.921],[3.145,1.22,.898],[3.09,1.19,.885],[3.01,1.274,.886]],.01)
 box(W,2.671,1.155,.873,.175,.2,.005)
 const print=pane(2.671,1.17,.876,.153,.132,3,0,.85)
 print.rotation.x=-PI/2
 for(let i=0;i<3;i++)box(B,1.049,1.256-.024*i,.917,.115-.025*i,.004,.001,-.3)
 line(K,[[2.247,1.272,.905],[2.267,1.34,.88],[2.187,1.541,.878],[1.978,1.736,.877]],.003)
 for(const s of [-1,1]){
   const x=5.34+.168*s
   shaft(s>0?TQ:K,[5.34+.059*s,.84,.55],[x,.84,1.263],.037,.097)
   shaft(A,[5.34+.124*s,.84,.917],[5.34+.13*s,.84,.96],.073)
   line(B,[[x,.84,1.252],[x+.019*s,.84,1.493],[x+.084*s,.84,1.51],[x+.122*s,.84,1.433]],.017)
 }
 box(B,4.668,1.581,1.855,1.64,.065,.126,.25,.008)
 box(B,4.331,1.446,2.186,.746,.288,.055,.16,.008)
 plant(4.377,1.388,2.224,.084)
 for(let i=0;i<4;i++)box([TQ,B,E,L][i]!,4.007+i*.066,1.469,2.325,.066,.134,.225+.018*sin(i),-.13)
 for(let i=0;i<3;i++)box(A,4.21+.413*i,1.091,.562,.134,.035,.017,.18)
 box(E,5.688,.979,1.86,.069,.744,1.132,.082,.02)
 box(I,5.645,.979,1.86,.021,.67,1.064)
 for(const x of [4.134,4.372]){
   box(TQ,x,.69,.051,.178,.34,.079,.08,.038)
   box(W,x,.781,.118,.184,.14,.084,.08,.032)
 }
 line(K,[[2.335,1.76,1.221],[2.201,1.85,.982],[1.874,1.994,.88],[1.84,2.01,.398]],.009)
 line(K,[[2.965,1.78,.91],[3.095,1.793,.881],[3.216,1.698,.77],[3.19,1.578,.362]],.009)
 disk(H,.413,1.61,1.498,.16,.019,2)
 disk(A,.413,1.61,1.514,.185,.012)
 disk(A,.413,1.61,1.729,.119,.013)
 disk(TQ,.413,1.61,1.624,.187,.209,.15,.171)
 disk(A,.413,1.61,1.733,.048,.034)
 // Camera viewfinder, shutter, leather grip and the print slot.
 shaft(K,[2.974,1.231,1.099],[2.974,1.218,1.099],.021)
 shaft(TQ,[2.974,1.218,1.099],[2.974,1.216,1.099],.014)
 box(W,2.704,1.232,1.097,.082,.024,.04,.3,.006)
 box(K,2.662,1.245,1.006,.079,.053,.219,-.172,.016)
 for(let j=0;j<10;j++)box(B,2.662,1.217,.927+j*.018,.068,.008,.006,.029)
 shaft(A,[2.717,1.249,1.034],[2.717,1.225,1.034],.021)
 box(A,2.987,1.234,1.003,.048,.009,.012)
 box(A,2.987,1.234,.983,.048,.009,.008)
 room.oval(K,2.22,.944,-1.233,.008,.013,.023,.21)
 // Pleated lamp and striped duvet.
 for(let j=0;j<32;j++){
   const a=j*PI/16
   shaft(j%2?W:H,[-.55+.235*cos(a),1.55+.235*sin(a),1.358],[-.55+.143*cos(a),1.55+.143*sin(a),1.625],.020,.012,2)
 }
 for(const [r,z] of [[.237,1.359],[.146,1.626]] as const)
  room.add(new T.TorusGeometry(r,.009,6,28).rotateX(PI*.5),A,-.55,z,-1.55)
 for(const x of [-.83,-.27])for(const y of [1.24,1.7])shaft(B,[x,y,0],[x,y,.883],.026)
 // Draped throw. Woven stripes follow the actual changing surface.
 const cloth=new T.PlaneGeometry(2.29,1.927,62,50).rotateX(-PI/2)
 const points=cloth.getAttribute('position')
 for(let i=0;i<points.count;i++){
   let x=points.getX(i),z=points.getZ(i)+.846
   const u=Math.max(0,Math.abs(x)-1.033),v=Math.max(0,z-1.361)
   const h=1.041+.012*sin(10*x+3*z)+.009*sin(18*x+z+.28*sin(6*z))+.009*cos(z*13+x*4)
         +.045*Math.exp(-((z-.005)**2)*139)+.008*Math.cos(x*43)*Math.max(0,z-.81)
   points.setXYZ(i,-2.05+Math.sign(x)*(Math.min(1.033,Math.abs(x))+.086*Math.sin(u*13))+v*.016*sin(21*x),
    h-u*u*12.62-v-.145*Math.exp(-((z+.1175)**2)*874)+.067*Math.sin(Math.min(PI*.5,v*15)),Math.min(1.361,z)+.045*Math.exp(-((z+.1175)**2)*718)+.107*Math.sin(Math.min(PI*.5,v*12))+.021*sin(5*x)+.013*sin(17*x))
 }
 cloth.computeVertexNormals()
 const quilt=cloth.toNonIndexed()
 // Include both triangles of each grid quad in the same stripe (62 quads/row -> 372 verts/row, 50 rows).
 const ids=new Float32Array(quilt.getAttribute("position").count*2)
 for(let i=0;i<ids.length/2;i+=3){
   const row=Math.floor(i/372)
   const dist=Math.min(row+.5,49.5-row)*.02
   const id=dist<.016?W:dist<.034?TQ:dist<.053?A:dist<.082?TQ:dist<.102?W:E
   for(let k=i;k<i+3;k++){ids[2*k]=id;ids[2*k+1]=id===E?-.314:.156}
 }
 quilt.deleteAttribute('uv');quilt.setAttribute('finish',new T.BufferAttribute(ids,2))
 room.parts.push(quilt)
 // Creased cotton and a pair of contrasting accent cushions.
 for(const s of [-1,1]){
   const x=-2.05+.493*s
   const cushion=new RoundedBoxGeometry(.451,.41,.174,3,.082).rotateX(-.34).rotateZ(.119*s)
   room.add(cushion,s===1?TQ:L,x,1.073,-.849,s===1?.128:-.81)
   for(const h of [-1,0,1]){
     const stamp=new Builder()
     stamp.seal(h?A:W,.111*h,0,.078,h?.021:.067,h?.033:.091,.17)
     room.add(stamp.parts[0]!.scale(1,1,.99).rotateX(-.34).rotateZ(.119*s),h?A:W,x,1.073,-.849,.17)
   }
 }
 for(let i=0;i<11;i++)box(B,-3.024+i*.195,1.748,1.287,.009,.013,.356,-.32)
 // Pinboard, framed print, clipped photographs. These use the project's own empty reference frames.
 box(B,-2.495,2.512,2.049,1.302,.073,.896,.02,.009)
 box(W,-2.495,2.469,2.049,1.244,.016,.834,.38)
 // An original coastal print in shallow relief above the bed.
 box(TQ,-2.495,2.455,2.058,1.134,.014,.641,-.13)
 shaft(A,[-2.679,2.441,2.155],[-2.679,2.434,2.155],.148)
 room.relief(I,-2.495,1.919,-2.425,[[-.564,0],[-.564,.132],[-.364,.063],[-.18,.105],[.06,.169],[.17,.112],[.36,.232],[.564,.156],[.564,0]],.006,.28)
 room.relief(K,-2.495,1.898,-2.416,[[-.565,0],[-.565,.103],[-.335,.041],[-.265,.078],[-.071,.015],[.257,.094],[.45,.049],[.565,.119],[.565,0]],.005,.183)
 box(I,-2.495,2.415,1.819,1.129,.008,.159,.26)
 for(let i=0;i<13;i++)box(i%3?W:A,-2.674+.145*sin(i*3.9),2.403,1.889-.011*i,.041+.084*rand(),.006,.006,.42)
 room.relief(W,-2.31,1.856,-2.395,[[0,0],[0,.256],[-.156,0]],.005,.55)
 room.relief(A,-2.296,1.856,-2.393,[[0,0],[0,.217],[.079,0]],.005,.22)
 room.relief(K,-2.316,1.838,-2.39,[[-.175,0],[.141,0],[.086,-.034],[-.117,-.034]],.005)
 for(let i=0;i<3;i++){
   const x=-2.489+.125*i,z=2.275+.025*sin(i*1.4)
   line(W,[[x-.04,2.399,z+.02],[x-.012,2.398,z+.015],[x,2.397,z],[x+.021,2.398,z+.022],[x+.04,2.399,z+.026]],.004)
 }
 line(K,[[-3.295,2.296,2.581],[-2.82,2.305,2.548],[-2.19,2.31,2.526],[-1.682,2.302,2.551]],.005)
 for(let i=0;i<10;i++){
   const x=-3.29+i*.178,z=2.526+.055*((x+2.19)**2)
   disk(A,x,2.302,z-.031,.014,.059,0,.014,12)
   room.oval(H,x,z-.066,-2.302,.024,.035,.024,2,8,6)
 }
 // Broad print on the left return wall.
 for(let k=0;k<2;k++){
   const y=-.867-k*1.07
   box(K,-3.346,y,1.848,.057,.87,.678)
   box(W,-3.314,y,1.848,.019,.835,.636,.329)
   pane(-3.302,y,1.855,.734,.416,[3,0,2][k]!,0,.84).rotation.y=Math.PI/2
 }
 function plant(x:number,y:number,z:number,r:number){
   disk(W,x,y,z+.48*r,.577*r,.96*r,.101,.737*r)
   disk(TQ,x,y,z+.87*r,.764*r,.121*r)
   disk(B,x,y,z+.967*r,.684*r,.035*r)
   for(let i=0;i<23;i++){
    const a=i*2.399, reach=r*(.13+rand()*.97)
    const u=x+reach*cos(a),v=y+reach*sin(a),w=z+r*(1.35+rand()*1.58)-.55*reach
    shaft(G,[x,y,z+.93*r],[u,v,w],.018*r)
    petal(room,[u,w,-v],i%4?G:TQ,-a,rand()*1.7-.63,r*(.6+rand()*.75),r*.283,rand()*.3-.07)
   }
 }
 plant(-.01,2.069,.981,.171);plant(3.059,2.143,0,.296)
 plant(2.227,2.373,.729,.111)
 for(let k=0;k<6;k++){
   const x=-1.309+k*.131
   for(const z of [1.026,1.252])box(A,x,1.915,z,.101,.008,.009,.32)
 }
 // Glow at the far end of the entrance.
 disk(H,4.26,.3,2.25,.116,.186,2,.084)
 disk(A,4.26,.3,2.36,.141,.08,.13,.026)
 shaft(K,[4.26,.3,2.399],[4.26,.3,2.595],.007)
 for(const y of [-.579,.79])box(B,3.342,y,1.105,.073,.064,2.21,.23)
 box(B,3.342,.11,2.201,.073,1.44,.073,.23)
 // Outdoor depth layers. Distant buildings never write the near shadow map.
 for(let row=0;row<3;row++){
   let x=-45
   for(let j=0;j<50&&x<46;j++){
     const width=1.3+rand()*2.5,height=rand()*(2.6+2*row)+(.4+row*.54)
     const z=-12-14*row-rand()*4
     far.box(row==2?MIST:row?FAR:ROCK,x,height*.5-3.45,z,width,height+6.9,width*.71)
     far.box(row?MIST:FAR,x,height+.049,z,width+.091,.105,width*.71+.11)
     if(j%3!==1)far.box(FAR,x-.23,height+.233,z,.46,.391,.59)
     if(j%4===1)far.stem(FAR,[x,height,z],[x,height+1.2,z],.024,.016)
     if(row<2)for(let k=0;k<7;k++)for(let a=0;a<4;a++){
      const lit=rand()>.83
      far.box(lit?H:DEEP,x+(a-1.5)*width*.221,height-.411-k*.583,z+width*.356,width*.109,.225,.026,lit?2:.02)
     }
     x+=width+rand()*.94
   }
 }
 far.box(MIST,0,-5.01,-36,105,.05,72)
 for(let k=0;k<26;k++)far.oval(MIST,(k-13)*4.95,-1,-53-rand()*7,6,2.2+rand()*6,5.45,0,10,6)
 let foliage:T.Mesh
 if(materials?.sharedFoliageGeo){
   foliage=new T.Mesh(materials.sharedFoliageGeo,foliageMat)
 }else{
   const tree=new Builder()
   crown(tree)
   foliage=tree.build(foliageMat)
 }
 foliage.scale.set(.584,.55,.55)
 foliage.position.set(-1.366+8.5*.584,.182,-4.65+4.9*.55)
 const sideTree=new T.Mesh(foliage.geometry,foliageMat)
 sideTree.scale.set(.618,.527,.49)
 sideTree.position.set(-5.899+8.5*.618,.39,-3.63+4.9*.49)
 sideTree.rotation.y=0
 const exterior=far.build(exteriorMat)
 const shell=top.build(bedroomMat)
 const originalMesh=buildOriginal?original.build(mat):new T.Mesh(new T.BufferGeometry(),mat)
 glazing(decor,mat,.65,1.714,-2.584,3.91,1.932)
 glazing(decor,mat,-3.436,1.82,-.993,2.481,1.537,PI*.5)
 return {original:originalMesh,inside:room.build(bedroomMat),exterior,decor,shell,foliage,sideTree,imported,
  palette(index:number){
    monitor.material.uniforms.photo!.value=textures[index]
    for(const pic of frames.slice(1))pic.material.uniforms.light!.value=index===2?.53:.827
  }}
}

