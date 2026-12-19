import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {Builder} from './forms.ts'
import {common} from './roomSun.ts'
import {BARK,BRASS,CRYSTAL,EDGE,GUIDE,INSET,LEAF,LIP,SHINE,TEAL} from './roomLight.ts'
import {PRESERVE_AO_NORMAL_BLEND} from './surface-map.ts'
import {photoTable as desk} from './living-solids.ts'
import {TABLETOP_ANCHORS} from './tabletop-anchors.ts'

// Generate a rich 2048x2048 (8x8) painted Polaroid & picture-book photo atlas on the fly.
// Keeps Explore.html lean while giving all 64 inspectable photos authentic painted scenes.
function atlasTexture(){
 const tw=256,th=256,cols=8,W=tw*cols,H=th*8,TAU=Math.PI*2
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H
 const ctx=canvas.getContext('2d')!
 function rng(seed:number){return ()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296}
 function mixHex(a:string,b:string,t:number){
   const q=(s:string,i:number)=>parseInt(s.slice(1+i*2,3+i*2),16)
   const v=[0,1,2].map(i=>Math.round(q(a,i)*(1-t)+q(b,i)*t))
   return '#'+v.map(n=>n.toString(16).padStart(2,'0')).join('')
 }
 function grad(a:string,b:string,y0=0,y1=th){
   const g=ctx.createLinearGradient(0,y0,0,y1);g.addColorStop(0,a);g.addColorStop(1,b);return g
 }
 function poly(p:number[],c:string){
   ctx.beginPath();ctx.moveTo(p[0]!,p[1]!);for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i]!,p[i+1]!);ctx.closePath();ctx.fillStyle=c;ctx.fill()
 }
 function hill(r:()=>number,y:number,c:string){
   const p=[0,th,0,y];for(let x=0;x<=tw+28;x+=20)p.push(x,y-r()*34-r()*24);p.push(tw,th);poly(p,c)
 }
 function water(r:()=>number,y:number,a:string,b:string,shimmer:string){
   ctx.fillStyle=grad(a,b,y,th);ctx.fillRect(0,y,tw,th-y)
   ctx.strokeStyle=shimmer;ctx.lineWidth=1.5
   for(let j=0;j<14;j++){
     ctx.globalAlpha=.10+.15*r();ctx.beginPath()
     const yy=y+8+j*8+r()*5
     for(let x=0;x<=tw;x+=16)ctx.lineTo(x,yy+r()*3)
     ctx.stroke()
   }
   ctx.globalAlpha=1
 }
 function stars(r:()=>number,n:number,c:string){
   for(let i=0;i<n;i++){
     ctx.fillStyle=c;ctx.globalAlpha=.22+.75*r()
     ctx.beginPath();ctx.arc(r()*tw,r()*th*.54,.5+r()*1.4,0,TAU);ctx.fill()
   }
   ctx.globalAlpha=1
 }
 function clouds(r:()=>number,col='#fff6e2'){
   for(let i=0;i<3;i++){
     ctx.fillStyle=col;ctx.globalAlpha=.16+.16*r()
     const cx=42+i*88+r()*20,cy=46+r()*38
     ctx.beginPath();ctx.ellipse(cx,cy,44+r()*18,12+r()*5,0,0,TAU);ctx.ellipse(cx-24,cy+4,22,9,0,0,TAU);ctx.fill()
   }
   ctx.globalAlpha=1
 }
 function city(r:()=>number,dark:string,lit:string,horizon:number){
   for(let i=0;i<14;i++){
     const bx=i*20+r()*8-6,bw=13+r()*17,bh=26+r()*72
     ctx.fillStyle=dark;ctx.fillRect(bx,horizon-bh,bw,bh)
     for(let wy=horizon-bh+7;wy<horizon-6;wy+=10){
       if(r()>.36){ctx.fillStyle=lit;ctx.globalAlpha=.35+.58*r();ctx.fillRect(bx+3+r()*Math.max(2,bw-7),wy,3+r()*3,3+r()*4)}
     }
   }
   ctx.globalAlpha=1
 }
 function pines(r:()=>number,cx:number,baseY:number,n:number,scale:number,a:string,b:string){
   for(let i=0;i<n;i++){
     const xx=cx+(r()-.5)*n*scale*.55,h=scale*(.65+.7*r())
     ctx.fillStyle=a;ctx.beginPath();ctx.moveTo(xx,baseY-h);ctx.lineTo(xx-scale*.26,baseY);ctx.lineTo(xx+scale*.20,baseY);ctx.closePath();ctx.fill()
     ctx.fillStyle=b;ctx.beginPath();ctx.moveTo(xx+scale*.04,baseY-h*.75);ctx.lineTo(xx+scale*.30,baseY);ctx.lineTo(xx+scale*.06,baseY);ctx.closePath();ctx.fill()
   }
 }
 const palettes:[string,string,string,string][]=[
   ['#f7d08a','#f29e6c','#4d5e64','#ffe9ad'], // 0: Golden Ginkgo Atrium
   ['#243970','#6d82bf','#182752','#b5e0ff'], // 1: WhiteTide Moonlit Arch
   ['#273866','#637cb0','#192548','#ffd080'], // 2: Midnight Rain Apartment
   ['#a4ccc4','#ebe4ce','#34615e','#9bc290'], // 3: Misty Pine Valley
   ['#f6c086','#e68e70','#576372','#ffe09e'], // 4: Amber Sunset Harbor
   ['#454580','#b88db5','#2a3060','#fac5ce'], // 5: Rose Observatory Dusk
   ['#bddbe9','#ebf2f6','#4e7082','#ffd584'], // 6: First Snow Corridor
   ['#f2e6ca','#e3cea6','#3f6069','#cf8a54'], // 7: Picture-Book Map & Botanical
 ]
 for(let i=0;i<64;i++){
   const row=Math.floor(i/cols),col=i%cols,r=rng(9173+i*177+row*37)
   const type=i<3?i:(i+row)%8
   const pal=palettes[type]!
   ctx.save();ctx.translate(col*tw,row*th)
   ctx.fillStyle=grad(pal[0],pal[1]);ctx.fillRect(0,0,tw,th)
   if(type===0){
     // Golden Ginkgo Atrium (Stage 1 2D world cue): colonnade arch, warm sunlight, falling golden leaves.
     clouds(r,'#fff8e6')
     ctx.fillStyle='#fff6cf';ctx.globalAlpha=.72;ctx.beginPath();ctx.arc(182+r()*25,62+r()*18,22,0,TAU);ctx.fill();ctx.globalAlpha=1
     hill(r,168,'#6a7a78')
     // Stone archway & warm corridor deck
     ctx.fillStyle='#5d686b';ctx.fillRect(0,188,tw,68)
     ctx.fillStyle='#d9b98c';ctx.fillRect(0,192,tw,14)
     ctx.strokeStyle='#efe0bd';ctx.lineWidth=12;ctx.beginPath();ctx.arc(128,188,68,Math.PI,TAU);ctx.stroke()
     ctx.strokeStyle='#b8864c';ctx.lineWidth=3;ctx.beginPath();ctx.arc(128,188,60,Math.PI,TAU);ctx.stroke()
     // Ginkgo canopy & drifting golden leaves
     for(let j=0;j<28;j++){
       ctx.fillStyle=j%3===0?'#f6b44e':j%2?'#ffd86b':'#d9783e'
       ctx.beginPath();ctx.ellipse(r()*tw,24+r()*120,6+r()*11,4+r()*6,r()*TAU,0,TAU);ctx.fill()
     }
     // Hanging bronze wind chime in arch center
     ctx.strokeStyle='#e8c474';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(128,122);ctx.lineTo(128,148);ctx.stroke()
     ctx.fillStyle='#ffd67a';ctx.beginPath();ctx.arc(128,150,6,0,TAU);ctx.fill()
     ctx.fillStyle='#e88a62';ctx.fillRect(125,156,6,18)
   }else if(type===1){
     // WhiteTide Moonlit Arch over coastal tide
     stars(r,65,'#eef6ff')
     ctx.fillStyle='#f7fbff';ctx.beginPath();ctx.arc(64+r()*36,56+r()*18,18,0,TAU);ctx.fill()
     hill(r,142,'#263460');water(r,144,'#315284','#101d42','#9ec5f2')
     // Luminous stone arch + cyan-gold portal glow
     const glow=ctx.createRadialGradient(132,142,4,132,142,58)
     glow.addColorStop(0,'rgba(255,244,195,.95)');glow.addColorStop(.45,'rgba(116,225,245,.42)');glow.addColorStop(1,'rgba(116,225,245,0)')
     ctx.fillStyle=glow;ctx.fillRect(60,72,144,144)
     ctx.strokeStyle='#dbe8ff';ctx.lineWidth=10;ctx.beginPath();ctx.arc(132,158,48,Math.PI,TAU);ctx.stroke()
     poly([84,256,112,162,152,162,188,256],'#485786')
     ctx.fillStyle='#ffe28a';ctx.fillRect(102,162,6,12);ctx.fillRect(156,162,6,12)
   }else if(type===2){
     // Midnight Rain Window & Warm Interior Lamp
     stars(r,45,'#dce6ff');city(r,'#1a264a','#ffd37d',172)
     water(r,172,'#203057','#0c152e','#7ba3d9')
     // Window mullion frame silhouette + glowing amber indoor lamp reflection
     ctx.fillStyle='#10182b';ctx.fillRect(0,0,14,th);ctx.fillRect(tw-14,0,14,th);ctx.fillRect(122,0,10,th);ctx.fillRect(0,188,tw,68)
     const lg=ctx.createRadialGradient(74,142,4,74,142,48)
     lg.addColorStop(0,'rgba(255,220,140,.92)');lg.addColorStop(.5,'rgba(255,156,72,.34)');lg.addColorStop(1,'rgba(255,156,72,0)')
     ctx.fillStyle=lg;ctx.fillRect(18,86,112,112)
     ctx.strokeStyle='rgba(190,224,255,.35)';ctx.lineWidth=1.2
     for(let j=0;j<24;j++){const rx=18+r()*220,ry=12+r()*160;ctx.beginPath();ctx.moveTo(rx,ry);ctx.lineTo(rx-4,ry+18+r()*18);ctx.stroke()}
   }else if(type===3){
     // Misty Pine & Celadon Lake Valley
     clouds(r,'#f6f8ee');hill(r,132,'#5e8682');hill(r,150,'#375f5b')
     water(r,152,'#669288','#1a3f46','#b9d5b6')
     pines(r,34,228,12,56,'#1c3f39','#4d725b');pines(r,220,232,10,64,'#21463c','#608769')
     ctx.fillStyle='#3c3228';ctx.fillRect(0,222,tw,34)
   }else if(type===4){
     // Amber Sunset Coastal Harbor & Lantern Pier
     clouds(r,'#ffe9be');hill(r,142,'#a46d67');hill(r,156,'#6f5460')
     water(r,156,'#d89175','#485866','#ffd7a6')
     ctx.fillStyle='#5c3d35';ctx.fillRect(0,214,tw,42)
     for(let j=0;j<7;j++){
       const lx=20+j*36+r()*10,lh=26+r()*22
       ctx.fillStyle='#96533e';ctx.fillRect(lx,214-lh,4,lh)
       ctx.fillStyle='#ffcb6e';ctx.beginPath();ctx.arc(lx+2,211-lh,5,0,TAU);ctx.fill()
     }
   }else if(type===5){
     // Rose Observatory Dusk
     stars(r,72,'#f7e2de')
     ctx.fillStyle='#f9c8c4';ctx.globalAlpha=.72;ctx.beginPath();ctx.arc(62+r()*40,60,19,0,TAU);ctx.fill();ctx.globalAlpha=1
     hill(r,156,'#32325c');hill(r,172,'#1e2347')
     // Domed hilltop silhouette
     ctx.fillStyle='#242852';ctx.beginPath();ctx.arc(178,154,28,Math.PI,TAU);ctx.fill();ctx.fillRect(150,154,56,36)
     water(r,174,'#384d7a','#101836','#b89ec9')
   }else if(type===6){
     // First Snow Corridor (《初雪》 2D palette echo)
     clouds(r,'#ffffff');hill(r,140,'#7b99a8');hill(r,156,'#537486')
     water(r,158,'#95b8c7','#3c5d70','#eef6fa')
     ctx.fillStyle='#ddeaf0';ctx.fillRect(0,206,tw,50)
     for(let j=0;j<4;j++){
       const lx=34+j*62+r()*14
       ctx.fillStyle='#4e6270';ctx.fillRect(lx,152,5,54)
       ctx.fillStyle='#ffcb75';ctx.beginPath();ctx.arc(lx+2.5,148,7,0,TAU);ctx.fill()
     }
     stars(r,42,'#ffffff') // falling snowflakes
   }else{
     // Picture-book parchment botanical / celestial map page
     ctx.strokeStyle='#8a7152';ctx.lineWidth=2;ctx.strokeRect(14,14,tw-28,th-28)
     ctx.strokeStyle='#b8976a';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(128,118,56,0,TAU);ctx.stroke()
     ctx.beginPath();ctx.arc(128,118,38,0,TAU);ctx.stroke()
     for(let k=0;k<8;k++){
       const a=k*PI/4
       ctx.beginPath();ctx.moveTo(128,118);ctx.lineTo(128+Math.cos(a)*64,118+Math.sin(a)*64);ctx.stroke()
     }
     ctx.fillStyle='#c97848';ctx.beginPath();ctx.arc(128,118,10,0,TAU);ctx.fill()
     ctx.fillStyle='#5c7e74';ctx.beginPath();ctx.ellipse(78,196,26,12,-.35,0,TAU);ctx.fill()
     ctx.fillStyle='#d49a52';ctx.beginPath();ctx.ellipse(178,196,26,12,.35,0,TAU);ctx.fill()
   }
   // Subtle painterly vignette & film grain
   const wash=ctx.createLinearGradient(0,0,tw,th)
   wash.addColorStop(0,'rgba(255,250,236,.08)');wash.addColorStop(1,'rgba(12,18,34,.18)')
   ctx.fillStyle=wash;ctx.fillRect(0,0,tw,th)
   ctx.globalAlpha=.055
   for(let j=0;j<75;j++){ctx.fillStyle=r()>.5?'#fff':'#0a1220';ctx.fillRect(r()*tw,r()*th,1.5+r()*2,1.5+r()*2)}
   ctx.globalAlpha=1;ctx.restore()
 }
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
 let cachedSource:string|null=null
 return {texture,getSource(){return (cachedSource??=canvas.toDataURL('image/jpeg',.86))}}
}

const PI=Math.PI,{sin,cos}=Math

export function oakTable(g:Builder){
 const {x,z,w,d,y}=desk
 const timber=(px:number,py:number,pz:number,width:number,height:number,depth:number,tone=0,round=.013,seg=1)=>{
   g.add(new RoundedBoxGeometry(width,height,depth,seg,round),BARK,px,py,pz,tone)
 }
 // Keep hero tabletop slab rim buttery smooth (seg=2); legs/planks/drawers use seg=1.
 timber(x,y-.071,z,w,.14,d,.14,.029,2)
 // Six joined oak planks, hand-rounded edges and a brass hairline let into the apron.
 for(let j=0;j<6;j++){
   timber(x,y-.007,z+d*((j+.5)/6-.5),w-.008,.014,d/6-.0016,.23+.034*sin(j*4.1),.004)
 }
 for(const s of [-1,1]){
   g.box(BRASS,x,y-.095,z+s*(d/2+.0004),w-.063,.008,.002,.03)
   g.box(BRASS,x+s*(w/2+.0004),y-.095,z,.002,.008,d-.063,.03)
   timber(x,.631,z+s*.826,w-.39,.148,.089,-.18)
   timber(x+s*1.83,.635,z,.123,.147,1.739,-.19)
   timber(x+s*1.83,.153,z,.167,.105,1.624,-.072)
   for(const k of [-1,1]){
     const a=x+s*1.83,b=z+k*.739
     timber(a,.389,b,.185,.675,.185,.042,.024)
     g.add(new RoundedBoxGeometry(.187,.081,.187,1,.014),BRASS,a,.064,b,-.087)
     timber(a,.018,b,.152,.036,.151,-.31)
     for(let i=-1;i<=1;i++)g.box(BARK,a+i*.034,.406,b+k*.093,.007,.368,.003,-.328)
     for(const h of [.185,.632])g.stem(BRASS,[a,h,b+k*.094],[a,h,b+k*.102],.014,.014,-.087)
   }
   for(let i=-2;i<=2;i++){
     const u=x+i*.712,v=z+s*.887
     timber(u,.614,v,.689,.135,.05,.125,.008)
     g.stem(BRASS,[u,.626,v+s*.024],[u,.626,v+s*.054],.023,.017,.075)
     g.stem(BRASS,[u,.626,v+s*.046],[u,.626,v+s*.074],.026,.024,.11)
   }
 }
 timber(x,.162,z,3.516,.103,.147,-.094)
}

// Storytelling Stage 1 & Stage B tabletop props mounted directly onto TABLETOP_ANCHORS.
// The regular room still batches everything. A playable chapter can reserve
// existing props and atlas tiles for motion before the static merge.
export interface MovingPrints {
 readonly watch: Builder
 readonly magnet: Builder
 readonly tiles: ReadonlySet<number>
}

export interface PhotoTableOptions {
 readonly omitStaticCamera?: boolean
 readonly omitWestPadPhotos?: boolean
 readonly clearZones?: readonly (readonly [number, number, number])[]
 readonly skipBridgeSlotsBeforeX?: number
 readonly shiftTaskLampZ?: number
 readonly shiftTaskLampBaseZ?: number
}

export function tabletopProps(table:Builder, _decor:T.Group, _paint:T.ShaderMaterial, moving?:MovingPrints, options?:PhotoTableOptions){
 let g=table
 const y=desk.y
 const rbox=(c:number,cx:number,cy:number,cz:number,w:number,h:number,d:number,yaw=0,tone=0,r=.006)=>{
   const geo=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
   if(yaw)geo.rotateY(yaw)
   g.add(geo,c,cx,cy,cz,tone)
 }

 // 1. Mini 3D Printer Spot (Stage B Q-figurine exit terminal) at TABLETOP_ANCHORS.miniPrinter.base
 {
   const mp=TABLETOP_ANCHORS.miniPrinter.base, yaw=TABLETOP_ANCHORS.miniPrinter.yaw
   const tx=(lx:number,lz:number):[number,number]=>[mp.x+lx*cos(yaw)+lz*sin(yaw),mp.z-lx*sin(yaw)+lz*cos(yaw)]
   const pbox=(c:number,lx:number,ly:number,lz:number,w:number,h:number,d:number,t=0,r=.006)=>{
     const [wx,wz]=tx(lx,lz); rbox(c,wx,y+ly,wz,w,h,d,yaw,t,r)
   }
   pbox(GUIDE,0,.042,0,.31,.084,.30,-.22,.014)        // compact studio base
   pbox(TEAL,0,.042,.151,.18,.042,.008,-.06,.004)     // front bezel
   pbox(CRYSTAL,.05,.044,.155,.072,.026,.005,.92,0)   // mini status display
   pbox(BRASS,-.07,.044,.154,.018,.018,.012,.18,.004) // control knob
   pbox(GUIDE,0,.092,0,.22,.016,.20,-.12,.004)        // heated mini build plate
   pbox(CRYSTAL,0,.103,0,.175,.006,.155,.90,0)        // glowing cyan print bed
   // Vertical gantry posts + top bridge + miniature print head
   for(const sx of [-.125,.125])for(const sz of [-.115,.115]){
     pbox(GUIDE,sx,.235,sz,.022,.31,.022,-.18,.004)
   }
   pbox(GUIDE,0,.385,0,.29,.028,.26,-.20,.008)        // top hood rim
   pbox(CRYSTAL,0,.368,0,.20,.007,.018,.84,0)         // chamber LED strip
   for(const sx of [-.095,.095]){
     const [ax,az]=tx(sx,-.055)
     g.stem(BRASS,[ax,y+.085,az],[ax,y+.375,az],.006,.006,.20)
   }
   pbox(GUIDE,0,.255,-.03,.24,.022,.032,-.14,.004)    // X-axis carriage rail
   pbox(TEAL,.02,.245,.005,.072,.076,.064,-.08,.008)  // miniature extruder head
   const [nx,nz]=tx(.02,.005)
   g.disk(BRASS,nx,y+.195,nz,.014,.024,.005,.18,14)   // nozzle
   g.disk(CRYSTAL,nx,y+.180,nz,.007,.010,.007,.95,12) // glowing tip
   // Side miniature filament reel
   const [rx,rz]=tx(-.175,-.02)
   const reel=new T.CylinderGeometry(.062,.062,.028,22).rotateZ(PI/2).rotateY(yaw)
   g.add(reel,LEAF,rx,y+.25,rz,-.74)
   const hub=new T.CylinderGeometry(.025,.025,.034,16).rotateZ(PI/2).rotateY(yaw)
   g.add(hub,GUIDE,rx,y+.25,rz,-.26)
   // Subtle Stage B figurine landing pad card right in front of the mini printer
   const sp=TABLETOP_ANCHORS.miniPrinter.figurineSpawn
   rbox(LIP,sp.x,y+.003,sp.z,.16,.005,.16,.14,.34,.002)
   rbox(BRASS,sp.x,y+.006,sp.z,.132,.002,.132,.14,.14,0)
   rbox(LIP,sp.x,y+.007,sp.z,.118,.002,.118,.14,.38,0)
 }

 // 2. Adjustable Articulated Desk Lamp at TABLETOP_ANCHORS.adjustableLamp
 {
   const lampHeadShiftZ=options?.shiftTaskLampZ??0
   const lampBaseShiftZ=options?.shiftTaskLampBaseZ??(lampHeadShiftZ>0?Math.min(lampHeadShiftZ,.18):lampHeadShiftZ)
   const base={...TABLETOP_ANCHORS.adjustableLamp.base,z:TABLETOP_ANCHORS.adjustableLamp.base.z+lampBaseShiftZ}
   const head={...TABLETOP_ANCHORS.adjustableLamp.headPos,z:TABLETOP_ANCHORS.adjustableLamp.headPos.z+lampHeadShiftZ}
   const elbow:[number,number,number]=[base.x-.08,y+.36,base.z+.06]
   g.disk(GUIDE,base.x,y+.016,base.z,.118,.032,.108,-.22,28)
   g.disk(BRASS,base.x,y+.038,base.z,.052,.018,.044,.16,22)
   // Lower & upper articulated brass arms with elbow knuckle
   g.stem(BRASS,[base.x,y+.042,base.z],elbow,.012,.011,.14)
   g.oval(GUIDE,elbow[0],elbow[1],elbow[2],.024,.024,.024,-.16)
   g.stem(BRASS,elbow,[head.x,head.y+.07,head.z],.011,.010,.14)
   g.oval(BRASS,head.x,head.y+.06,head.z,.022,.022,.022,.18)
   // Angled conical teal & brass shade + warm filament bulb
   const shade=new T.CylinderGeometry(.052,.132,.145,28).rotateZ(.36).rotateY(-.52)
   g.add(shade,TEAL,head.x+.02,head.y-.005,head.z-.015,-.10)
   const rim=new T.TorusGeometry(.130,.007,8,32).rotateX(PI/2).rotateZ(.36).rotateY(-.52)
   g.add(rim,BRASS,head.x+.045,head.y-.068,head.z-.032,.18)
   g.oval(SHINE,head.x+.03,head.y-.045,head.z-.022,.038,.038,.038,2)
 }

 // 3. Polaroid Instant Camera at TABLETOP_ANCHORS.polaroidCamera (front-right corner)
 if(!options?.omitStaticCamera){
   const cam=TABLETOP_ANCHORS.polaroidCamera, yaw=cam.yaw
   const tx=(lx:number,lz:number):[number,number]=>[cam.x+lx*cos(yaw)+lz*sin(yaw),cam.z-lx*sin(yaw)+lz*cos(yaw)]
   const pbox=(c:number,lx:number,ly:number,lz:number,w:number,h:number,d:number,t=0,r=.006)=>{
     const [wx,wz]=tx(lx,lz); rbox(c,wx,y+ly,wz,w,h,d,yaw,t,r)
   }
   pbox(LEAF,0,.068,0,.185,.132,.125,-.74,.018)       // iconic retro terracotta-orange body
   pbox(LIP,0,.138,-.01,.165,.022,.105,.32,.008)      // cream top cap
   pbox(GUIDE,-.068,.068,.006,.052,.118,.118,-.22,.010) // charcoal grip side
   pbox(GUIDE,.032,.152,-.005,.072,.024,.036,-.18,.005) // flash bar
   pbox(LIP,.032,.152,.014,.058,.014,.006,.42,.002)   // flash diffuser
   pbox(BRASS,-.054,.154,.012,.026,.014,.026,.18,.005) // brass shutter release
   // Multi-ring lens barrel facing local +Z
   for(const [r,d,col,t] of [[.048,.020,GUIDE,-.24],[.040,.032,BRASS,.18],[.032,.040,GUIDE,-.30],[.020,.044,TEAL,-.08]] as const){
     const [lx,lz]=tx(.012,.062+d*.5)
     const cyl=new T.CylinderGeometry(r,r,d,24).rotateX(PI/2).rotateY(yaw)
     g.add(cyl,col,lx,y+.068,lz,t)
   }
   const [rx,rz]=tx(.012,.086)
   g.add(new T.TorusGeometry(.024,.003,8,24).rotateY(yaw),CRYSTAL,rx,y+.068,rz,.88)
   // Half-ejected Polaroid emerging from front film slot!
   pbox(GUIDE,.01,.015,.065,.124,.012,.016,-.32,.003)
   pbox(LIP,.01,.012,.118,.112,.004,.098,.38,.001)
   pbox(TEAL,.01,.0145,.124,.092,.002,.070,-.12,0)
 }

 // 4. Subtle Stage 1 Props: pocket watch (02:17), craft scissors, horseshoe magnet, wooden ruler, open picture book.
 // 4a. Pocket Watch / Wristwatch set to 02:17
 {
   g=moving?.watch??table
   const pw=TABLETOP_ANCHORS.props.pocketWatch
   rbox(BARK,pw.x,y+.005,pw.z,.165,.008,.026,pw.yaw,-.14,.003) // walnut leather strap
   g.disk(BRASS,pw.x,y+.012,pw.z,.034,.014,.034,.18,24)
   g.disk(LIP,pw.x,y+.020,pw.z,.027,.003,.027,.38,22)
   // Tiny clock hands frozen at 02:17
   rbox(GUIDE,pw.x+.006,y+.0225,pw.z-.004,.014,.002,.003,pw.yaw-.5,-.30,0)
   rbox(GUIDE,pw.x-.004,y+.0225,pw.z+.006,.020,.002,.0025,pw.yaw+1.1,-.30,0)
   g=table
 }
 // 4b. Craft Scissors resting beside trimmed photos
 {
   const sc=TABLETOP_ANCHORS.props.craftScissors
   rbox(INSET,sc.x,y+.006,sc.z,.19,.004,.013,sc.yaw+.13,.22,.001)
   rbox(INSET,sc.x,y+.009,sc.z,.19,.004,.013,sc.yaw-.13,.16,.001)
   g.disk(BRASS,sc.x,y+.011,sc.z,.006,.006,.006,.20,12)
   for(const s of [-1,1]){
     const hx=sc.x-cos(sc.yaw)*.102-sin(sc.yaw)*s*.026
     const hz=sc.z+sin(sc.yaw)*.102-cos(sc.yaw)*s*.026
     g.add(new T.TorusGeometry(.022,.0055,8,20).rotateX(PI/2),s>0?TEAL:LEAF,hx,y+.008,hz,s>0?-.10:-.74)
   }
 }
 // 4c. Horseshoe Magnet + attracted brass pins
 {
   g=moving?.magnet??table
   const mg=TABLETOP_ANCHORS.props.magnet, yaw=mg.yaw
   const tx=(lx:number,lz:number):[number,number]=>[mg.x+lx*cos(yaw)+lz*sin(yaw),mg.z-lx*sin(yaw)+lz*cos(yaw)]
   const [ax,az]=tx(0,-.022)
   g.add(new T.TorusGeometry(.032,.010,8,24,PI).rotateX(PI/2).rotateY(yaw+PI),LEAF,ax,y+.011,az,-.76)
   for(const [sx,col,t] of [[-.032,LEAF,-.76],[.032,TEAL,-.12]] as const){
     const [px,pz]=tx(sx,.004); rbox(col,px,y+.011,pz,.020,.018,.044,yaw,t,.004)
     const [tx2,tz2]=tx(sx,.032); rbox(INSET,tx2,y+.011,tz2,.020,.018,.016,yaw,.24,.003)
   }
   g=table
   for(let k=0;k<3;k++){
     const [cx,cz]=tx(-.03+k*.03,.058+(k%2)*.014)
     rbox(BRASS,cx,y+.003,cz,.024,.003,.007,yaw+k*.7,.18,0)
   }
 }
 // 4d. Wooden Scale Ruler near adjustable lamp (Stage B shadow-bridge cue!)
 {
   const ru=TABLETOP_ANCHORS.props.woodenRuler
   rbox(BARK,ru.x,y+.006,ru.z,.42,.010,.052,ru.yaw,.26,.002)
   rbox(BRASS,ru.x-sin(ru.yaw)*.022,y+.009,ru.z-cos(ru.yaw)*.022,.415,.003,.007,ru.yaw,.18,0)
 }
 // 4e. Open Illustrated Picture-Book spread
 {
   const bk=TABLETOP_ANCHORS.props.pictureBook, yaw=bk.yaw
   const tx=(lx:number,lz:number):[number,number]=>[bk.x+lx*cos(yaw)+lz*sin(yaw),bk.z-lx*sin(yaw)+lz*cos(yaw)]
   rbox(BARK,bk.x,y+.007,bk.z,.44,.012,.30,yaw,-.18,.004) // walnut hard cover
   for(const s of [-1,1]){
     const [px,pz]=tx(s*.104,0)
     const page=new RoundedBoxGeometry(.196,.020,.272,1,.005).rotateZ(-s*.05).rotateY(yaw)
     g.add(page,LIP,px,y+.021,pz,.36)
     const [ix,iz]=tx(s*.104,-.006)
     rbox(s<0?TEAL:LEAF,ix,y+.032,iz,.145,.002,.175,yaw,s<0?-.16:-.70,0)
     rbox(BRASS,ix,y+.033,iz,.065,.002,.055,yaw,.18,0)
   }
   // Silk bookmark ribbon draping over bottom edge
   const [rx,rz]=tx(.012,.145)
   rbox(LEAF,rx,y+.012,rz,.018,.003,.095,yaw+.22,-.74,0)
 }

 // 5. Five thick stacked Polaroid piles around the table perimeter for physical depth!
 const stacks:[number,number,number,number][]=[
   [-1.58,7.48,.018,.22],
   [-.96,6.88,.020,-.31],
   [.56,6.82,.016,.44],
   [1.82,7.58,.022,-.18],
   [-.22,8.18,.018,.15],
 ]
 for(const [sx,sz,sh,sa] of stacks){
   if(options?.omitWestPadPhotos&&sx<-1.04&&Math.abs(sz-7.55)<.60)continue
   for(let k=0;k<4;k++){
     rbox(LIP,sx+(k%2-.5)*.012,y+.003+k*(sh/4),sz+((k+1)%2-.5)*.010,.26,.0042,.22,sa+(k-1.5)*.09,.33+k*.02,0)
   }
 }
}

const vertex=`
 attribute float tile;
 varying vec2 st;
 varying float index;
 varying vec3 world;
 void main(){
   st=uv;index=tile;
   world=(modelMatrix*vec4(position,1.)).xyz;
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`
const fragment=common+`
 varying vec2 st;
 varying float index;
 varying vec3 world;
 uniform sampler2D images,swatch;
 uniform float moon,taskLampZ;
 void main(){
   float id=floor(index+.5);
   float row=floor(id/8.);
   vec2 cell=vec2(mod(id,8.),7.-row);
   // Classic Polaroid wide chin on 4 out of 5 prints; clean 4:3 picture-book plate on 1 out of 5.
   vec2 lo=vec2(.055,.175),hi=vec2(.945,.942);
   if(mod(id,5.)<.5)lo.y=.062;
   vec2 q=(st-lo)/(hi-lo);
   vec2 pad=min(q,1.-q);
   vec2 atlas=(cell+clamp(q,.006,.994))*.125;
   vec3 ink=texture2D(images,atlas).rgb;
   vec2 w=max(vec2(.0004),fwidth(st));
   vec2 edge=smoothstep(-w,w,pad);
   float inside=edge.x*edge.y;
   // Faint inset shadow where the matte Polaroid mount meets the emulsion window.
   float mountBevel=1.-.11*(1.-smoothstep(.0,.022,min(pad.x,pad.y)))*inside;
   float age=hash(vec2(id,12.));
   vec3 paper=mix(vec3(.972,.950,.882),vec3(.916,.835,.705),age*.48);
   float fibre=texture2D(swatch,st*vec2(1.4,1.2)).b-.5;
   float tooth=texture2D(swatch,world.xz*3.6).a-.5;
   ink=mix(ink,vec3(.955,.845,.685),.02+.055*age)*mountBevel;
   if(mod(id,13.)==0.)ink=mix(ink,vec3(1.,.92,.80)*dot(ink,vec3(.26,.63,.11)),.75);
   vec3 c=mix(paper,ink,inside);
   // Subtle handwritten archive notes on the Polaroid bottom margin.
   if(st.y<.12&&lo.y>.1&&mod(id,3.)<1.6){
     vec2 mark=(st-vec2(.095,.070))*vec2(44.,61.);
     float pen=sin(mark.x*1.65+id)+.48*sin(mark.x*3.5)+.09*mark.x;
     if(mark.x>0.&&mark.x<7.5+age*12.&&abs(mark.y-pen)<.28)c*=vec3(.44,.40,.38);
   }
   c*=1.+fibre*.14+tooth*.06;
   // Full living room illumination: sun/moon shadow visibility, 3 pendant lamps, adjustable lamp, & mini printer cyan accent.
   float light=visibility(world,vec3(0.,1.,0.),1.);
   vec3 diffuse=mix(vec3(.86,.88,.91),vec3(.38,.47,.69),moon);
   diffuse+=keyColor*(.26-.12*moon)*light;
   float p1=fall((vec3(-.78,1.98,7.52)-world)*1.38);
   float p2=fall((vec3(.18,1.98,7.52)-world)*1.32);
   float p3=fall((vec3(1.14,1.98,7.52)-world)*1.38);
   float task=fall((vec3(-1.28,1.29,taskLampZ)-world)*2.25);
   float rawWarm=.42*(p1+p2*1.08+p3)+.52*task;
   float warmPools=rawWarm/(1.+.58*rawWarm);
   diffuse+=vec3(1.,.64,.31)*warmPools*(.24+.64*moon);
   float miniCyan=fall((vec3(-1.56,.99,6.94)-world)*3.0);
   diffuse+=vec3(.09,.56,.68)*miniCyan*(.24+.52*moon);
   // Gentle matte-satin photo sheen (never plastic glare).
   vec3 V=normalize(cameraPosition-world);
   float spec=pow(1.-abs(V.y),3.2)*(.022+.058*inside);
   c=c*diffuse+mix(vec3(.88,.92,.96),vec3(.78,.86,1.),moon)*spec;
   gl_FragColor=vec4(c,1.);
 }`
const edgeShade=`
 varying vec2 st;
 void main(){
   vec2 d=abs(st-.5)-vec2(.445,.428);
   float a=length(max(d,vec2(0.)));
   gl_FragColor=vec4(.06,.03,.02,.52*(1.-smoothstep(0.,.065,a)));
 }`

export async function photographs(paint:T.ShaderMaterial,moving?:MovingPrints,options?:PhotoTableOptions){
 const atlas=atlasTexture(),pictures=atlas.texture
 pictures.anisotropy=4
 const defines:Record<string,number>={SHADOW_TAPS:4}
 if(paint.uniforms.actorDepthAtlas)defines.ACTOR_SHADOW=1
 if(typeof paint.defines?.SHADOW_TAPS==='number')defines.SHADOW_TAPS=paint.defines.SHADOW_TAPS
 const lampHeadShiftZ=options?.shiftTaskLampZ??0
 const lampBaseShiftZ=options?.shiftTaskLampBaseZ??(lampHeadShiftZ>0?Math.min(lampHeadShiftZ,.18):lampHeadShiftZ)
 const taskLampZUniform=options?.shiftTaskLampZ!==undefined
   ? {value:7.90+options.shiftTaskLampZ}
   : (paint.uniforms.taskLampZ??{value:7.90})
 const material=new T.ShaderMaterial({
   uniforms:{...paint.uniforms,taskLampZ:taskLampZUniform,images:{value:pictures}},
   defines,
   vertexShader:vertex,fragmentShader:fragment,side:T.FrontSide
 })
 const pages:T.BufferGeometry[]=[], shadows:T.BufferGeometry[]=[]
 let seed=70503
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296

 // Prop exclusion zones so NO photo clips into the 3D tabletop objects.
 const keepClear:[number,number,number][]=[
   [TABLETOP_ANCHORS.miniPrinter.base.x,TABLETOP_ANCHORS.miniPrinter.base.z,.25],
   [TABLETOP_ANCHORS.miniPrinter.figurineSpawn.x,TABLETOP_ANCHORS.miniPrinter.figurineSpawn.z,.13],
   [TABLETOP_ANCHORS.adjustableLamp.base.x,TABLETOP_ANCHORS.adjustableLamp.base.z+lampBaseShiftZ,.19],
   [TABLETOP_ANCHORS.polaroidCamera.x,TABLETOP_ANCHORS.polaroidCamera.z,.22],
   [TABLETOP_ANCHORS.props.pictureBook.x,TABLETOP_ANCHORS.props.pictureBook.z,.29],
   [TABLETOP_ANCHORS.props.pocketWatch.x,TABLETOP_ANCHORS.props.pocketWatch.z,.11],
   [TABLETOP_ANCHORS.props.craftScissors.x,TABLETOP_ANCHORS.props.craftScissors.z,.15],
   [TABLETOP_ANCHORS.props.magnet.x,TABLETOP_ANCHORS.props.magnet.z,.11],
   [TABLETOP_ANCHORS.props.woodenRuler.x,TABLETOP_ANCHORS.props.woodenRuler.z,.18],
   ...(options?.clearZones?options.clearZones.map(([cx,cz,cr]):[number,number,number]=>[cx,cz,cr]):[]),
 ]
 const blocked=(px:number,pz:number,r:number)=>
   keepClear.some(([cx,cz,cr])=>Math.hypot(px-cx,pz-cz)<cr+r)

 const sheets:{x:number,z:number,y:number,w:number,d:number,a:number}[]=[]
 function addSheet(x:number,z:number,w:number,d:number,a:number,tile:number,baseY=desk.y+.0022){
   // Consume the same curl sample so reserving a print never reshuffles the room.
   if(moving?.tiles.has(tile)){random();return}
   let y=baseY
   for(const near of sheets){
     if(Math.abs(x-near.x)<(w+near.w)*.58&&Math.abs(z-near.z)<(d+near.d)*.60)
       y=Math.max(y,near.y+.0028)
   }
   sheets.push({x,z,w,d,y,a})
   const shape=new T.PlaneGeometry(w,d,3,2).rotateX(-PI/2)
   const position=shape.getAttribute('position')
   const lift=.0012+.0042*random()
   for(let k=0;k<position.count;k++){
     const u=position.getX(k)/w+.5,v=position.getZ(k)/d+.5
     position.setY(k,lift*Math.pow(u*v,4)+.001*(u-.5)*(u-.5))
   }
   shape.setAttribute('tile',new T.BufferAttribute(new Float32Array(position.count).fill(tile),1))
   shape.rotateY(a).translate(x,y,z)
   pages.push(shape)
   const edge=new T.PlaneGeometry(w*1.11,d*1.14).rotateX(-PI/2).rotateY(a).translate(x+.003,y-.0012,z+.003)
   shadows.push(edge)
 }

 // 1. Dense shuffled organic coverage across the entire giant 4.40m x 2.05m table (8x16 = 128 candidate spots).
 const locs=Array.from({length:128},(_,i)=>i)
 for(let i=locs.length-1;i>0;i--){
   const t=Math.floor(random()*(i+1)), tmp=locs[i]!
   locs[i]=locs[t]!;locs[t]=tmp
 }
 for(let j=0;j<locs.length;j++){
   const n=locs[j]!,col=n%16,row=Math.floor(n/16)
   const x=desk.x+(col-7.5)*.268+(random()-.5)*.14
   const z=desk.z+(row-3.5)*.242+(random()-.5)*.12
   const w=.245+random()*.110
   const d=w*(j%5===0?.76:.88)
   // Keep every print strictly inside the oak tabletop rim with safe margin.
   if(Math.abs(x-desk.x)>desk.w*.5-w*.53||Math.abs(z-desk.z)>desk.d*.5-d*.53)continue
   if(blocked(x,z,Math.max(w,d)*.39))continue
   if(options?.omitWestPadPhotos&&x<-1.04&&Math.abs(z-7.55)<.60)continue
   const a=(random()-.5)*1.42+(PI*(row>=4?0:1))
   const tile=(j*17+3)%64
   addSheet(x,z,w,d,a,tile)
 }

 // 2. Top-of-stack hero prints capping the 5 physical Polaroid piles!
 const stackCaps:[number,number,number,number,number][]=[
   [-1.58,7.48,.021,.24,3],
   [-.96,6.88,.023,-.28,4],
   [.56,6.82,.019,.46,5],
   [1.82,7.58,.025,-.16,6],
   [-.22,8.18,.021,.18,7],
 ]
 for(const [sx,sz,sh,sa,tile] of stackCaps){
   if(options?.omitWestPadPhotos&&sx<-1.04&&Math.abs(sz-7.55)<.60)continue
   addSheet(sx,sz,.27,.23,sa,tile,desk.y+sh+.003)
 }

 // 3. Stage B Hero Bridge Polaroids placed last on top along the central tabletop spine!
 for(const slot of TABLETOP_ANCHORS.photoBridgeSlots){
   if(options?.skipBridgeSlotsBeforeX!==undefined&&slot.x<options.skipBridgeSlotsBeforeX)continue
   addSheet(slot.x,slot.z,slot.w,slot.d,slot.yaw,slot.tile)
 }

 const prints=new T.Mesh(mergeGeometries(pages),material)
 prints.renderOrder=-2
 const shade=new T.Mesh(mergeGeometries(shadows),new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.FrontSide,...PRESERVE_AO_NORMAL_BLEND,fragmentShader:edgeShade,
   vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
 }))
 pages.forEach(p=>p.dispose());shadows.forEach(p=>p.dispose())
 function setQuality(q:0|1|2){
   const taps=q===0?1:q===1?4:9
   pictures.anisotropy=q===0?2:4
   pictures.needsUpdate=true
   if(material.defines.SHADOW_TAPS!==taps){
     material.defines.SHADOW_TAPS=taps
     material.needsUpdate=true
   }
 }
 return {
   prints,
   shade,
   get atlas(){return atlas.getSource()},
   palette(_index:number){},
   setQuality,
 }
}
