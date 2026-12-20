import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {makeIdleSylviaNPRMaterial,BlueCloudPrintFX,createPrintUniforms} from './print-fx.ts';
import {loadSylviaFull} from './sylvia-full.ts';
import girlUrl from '../../public/assets/models/sylvia-full-low.glb';
import miniUrl from '../../public/assets/models/sylvia-q-ep4-web.glb';
import artUrl from './photo.jpg';
import ginkgoUrl from './ginkgo.png';
import no03Url from './no03.png';
let corridorMap,portraitMap,photo03,readBar,markers=[],lensGlow,tinyAO;
const $=id=>document.getElementById(id);
const storyLink=window.frameElement?.storyLink;
if(storyLink)$('open').hidden=true;
const {PI,sin,cos,min,max,abs,floor,pow}=Math,tau=PI*2,clamp=(v,a=0,b=1)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t,S=(a,b,t)=>{let x=clamp((t-a)/(b-a));return x*x*(3-2*x)},v=(...a)=>new T.Vector3(...a),vec=a=>v(...a),color=x=>new T.Color(x);
let seed=1702;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const X=3.55,Z=-.58,H=.126,desk=.84,anchor=v(X,H,Z);
let ren,world,cam,home,rig,items,pr,loft,mini,full,face,glowMat,clockFace,printed,scanner,buttons=[],beam,cloud,frame,shutter,glass,polaroid,energy,fx,deskMap,cup,downGlow,windowGlow,screenTex,frameMat;
let part=-1,t=0,elapsed=0,progress=0,auto=false,paused=false,mute=!!storyLink?.muted,sound,volume,events={},ready=false,prevPose,stepSound=0;
const materials=new Map();
function material(m){
 if(m.isMaterial)return m;
 if(!materials.has(m))materials.set(m,new T.MeshStandardMaterial({color:m,roughness:.65,metalness:0.07}));
 return materials.get(m)
}
function bright(c){return new T.MeshBasicMaterial({color:c})}
function put(p,a,x,y,z){p.add(a);a.position.set(x,y,z);return a}
const grp=(p,...a)=>put(p,new T.Group(),...a);
function mesh(p,geo,m,x,y,z){return put(p,new T.Mesh(geo,material(m)),x,y,z)}
function box(p,x,y,z,w,h,d,m,r=0){return mesh(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z)}
function disc(p,x,y,z,r,h,m,rt=r,n=52){return mesh(p,new T.CylinderGeometry(rt,r,h,n),m,x,y,z)}
function ring(p,x,y,z,r,b,m,flat=true){let o=mesh(p,new T.TorusGeometry(r,b,8,80),m,x,y,z);if(flat)o.rotation.x=PI/2;return o}
function ball(p,x,y,z,r,m){return mesh(p,new T.SphereGeometry(r,18,12),m,x,y,z)}
function path(p,line,r,m){return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(line.map(vec)),32,r,8,false),m,0,0,0)}
function light(p,x,y,z,c,i,r){return put(p,new T.PointLight(c,i,r,1.7),x,y,z)}
function canvas(w,h,fn){let el=document.createElement('canvas');el.width=w;el.height=h;fn(el.getContext('2d'),w,h);let a=new T.CanvasTexture(el);a.colorSpace=T.SRGBColorSpace;a.anisotropy=4;return a}
function sheet(p,x,y,z,w,h,map,flat=false,lit=false){let m=lit?new T.MeshStandardMaterial({map}):new T.MeshBasicMaterial({map});let a=mesh(p,new T.PlaneGeometry(w,h),m,x,y,z);if(flat)a.rotation.x=-PI/2;return a}
function label(s,bg,fg,size=72){return canvas(768,180,(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.textAlign='center';g.fillStyle=fg;g.textBaseline='middle';g.font='bold '+size+'px "Microsoft YaHei",sans-serif';g.fillText(s,w/2,h/2)})}
const ivory=0xe6ded2,navy=0x222645,dark=0x17162c,brass=0xde9854,gold=0xffc577,blue=0x90b8d6,teal=0x50c4c6;
const amber=bright(0xffdda1),ice=bright(0xa1f6ff),pink=bright(0xff719f);
let soft=canvas(128,128,g=>{let k=g.createRadialGradient(64,64,0,64,64,64);k.addColorStop(0,'#fff');k.addColorStop(.27,'#ffffff86');k.addColorStop(1,'#ffffff00');g.fillStyle=k;g.fillRect(0,0,128,128)});
function glow(p,x,y,z,r,c,o=.5){
 let sp=put(p,new T.Sprite(new T.SpriteMaterial({map:soft,blending:T.AdditiveBlending,opacity:o,color:c,depthWrite:false})),x,y,z);sp.scale.setScalar(r);return sp
}
function ao(p,x,y,z,w,d,a=.88){
 let s=mesh(p,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:soft,color:0x140d25,transparent:true,opacity:a,depthWrite:false}),x,y,z);s.rotation.x=-PI/2;return s
}
function merge(parent){
 parent.updateWorldMatrix(true,true);
 let groups=new Map(),inv=parent.matrixWorld.clone().invert();
 parent.traverse(o=>{if(o.isMesh&&!o.material.transparent&&!o.material.map){
 let ar=groups.get(o.material)??[];groups.set(o.material,ar);ar.push(o)}});
 for(let [m,objs] of groups){if(objs.length<3)continue;let a=objs.map(o=>{let h=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();h.applyMatrix4(inv.clone().multiply(o.matrixWorld));o.removeFromParent();o.geometry.dispose();return h});parent.add(new T.Mesh(mergeGeometries(a),m));a.forEach(i=>i.dispose())}
}
function skyTex(){
 return canvas(2048,768,(g,w,h)=>{
 let k=g.createLinearGradient(0,0,0,740);['#11172f','#172050','#3e4984','#dc7291','#614466'].forEach((c,i)=>k.addColorStop(i/4,c));g.fillStyle=k;g.fillRect(0,0,w,h);
 for(let i=0;i<460;i++){g.fillStyle='#fff3ce';g.globalAlpha=rnd();g.fillRect(rnd()*w,rnd()*475,2,2)}g.globalAlpha=1;
 g.shadowBlur=80;g.shadowColor='#9ad4ff';g.fillStyle='#fff6dd';g.beginPath();g.arc(723,222,67,0,tau);g.fill();g.shadowBlur=0;
 for(let i=0;i<3;i++)for(let x=0;x<w;){let y=310+i*114+rnd()*208,b=40+floor(rnd()*85);
 g.fillStyle=['#525180','#2f335c','#161c39'][i];g.fillRect(x,y,b,768);g.fillRect(x+b*.22,y-12,b*.62,14);
 for(let u=x+7;u<x+b-8;u+=12)for(let z=y+12;z<750;z+=15){if(rnd()>.38)continue;g.fillStyle=['#ffe6a8','#899bd7','#fdb686','#ff7f86'][floor(rnd()*4)];g.globalAlpha=rnd()*.71+.24;g.fillRect(u,z,6,8)}g.globalAlpha=1;x+=b+3}
 })
}
function woodMat(){
 let map=canvas(1536,768,(g,w,h)=>{g.fillStyle='#ac6548';g.fillRect(0,0,w,h);for(let y=0;y<h;y+=96){g.fillStyle='rgba(43,18,19,'+rnd()*.1+')';g.fillRect(0,y,w,96);g.fillStyle='#532a32';g.fillRect(0,y,w,2);g.fillStyle='#eda877';g.fillRect(0,y+3,w,1)}
 for(let j=0;j<2800;j++){let x=rnd()*w,y=rnd()*h;g.strokeStyle=j%2?'#ffdd9c1e':'#430d2e18';g.lineWidth=rnd()*1.4;g.beginPath();g.moveTo(x-270,y);g.bezierCurveTo(x-70,y-9,x+40,y+9,x+230,y);g.stroke()}});
 return new T.MeshStandardMaterial({map,roughness:.54})
}
function room(){
 home=grp(world,0,0,0);world.background=color(0x161931);world.fog=new T.FogExp2(0x33284d,.045);
 world.add(new T.HemisphereLight(0xffe4ff,0xcb877e,1.05));
 let sun=put(world,new T.DirectionalLight(0xffe4c7,1.55),3,6,4);
 put(world,new T.DirectionalLight(0x8ebbff,1.25),-3,3,-5);
 light(world,-1.72,1.52,.15,0xff9e5c,1.74,3.8);light(world,4.8,1.9,.25,0xffb864,2.2,4);
 windowGlow=light(world,-.84,1.21,-.14,0x7ecffa,.24,2.5);
 let wood=woodMat();box(home,0,-.04,0,13,.08,10,wood);
 box(home,0,1.81,-3.15,13,4,.18,0x313056);box(home,0,3.62,0,13,.1,10,0x302944);
 for(let [x,yaw] of [[-6,PI/2],[6,-PI/2],[0,PI]]){
 let p=grp(home,x,0,x?0:4.18);p.rotation.y=yaw;box(p,0,1.75,0,12,3.6,.09,0x463851);
 for(let i=-6;i<=6;i++){box(p,i,.62,.065,.04,1.24,.06,brass);box(p,i,2.43,.05,.015,2.24,.015,0x8a5e57)}
 for(let y of [.04,1.23,3.4])box(p,0,y,.08,12,.085,.12,0x975f4b)
 }
 sheet(home,-1.22,1.99,-3.025,7.7,2.87,skyTex());
 for(let x=-5.08;x<2.7;x+=1.28)box(home,x,1.98,-2.96,.063,2.98,.11,dark);
 for(let y of [.54,1.04,2.98,3.44])box(home,-1.22,y,-2.94,7.91,.061,.14,dark);
 box(home,-1.2,.48,-2.91,8,.13,.38,wood);
 for(let side of [-1,1])for(let i=0;i<8;i++){let x=-1.22+side*(3.16+i*.137);
 let dr=disc(home,x,1.8,-2.71+sin(i*4)*.05,.15,3.5,i%2?0x463850:0x71506b,.122,12);dr.scale.z=.64;disc(home,x,1.12,-2.71+sin(i*4)*.05,.155,.08,brass)}
 for(let k=0;k<3;k++)for(let i=0;i<16;i++){let t=i/16;let x=-4.7+2.34*(k+t),y=3.17-.34*sin(t*PI);ball(home,x,y,-2.55,.025,amber);glow(home,x,y,-2.54,.18,0xffaf5b,.6)}
 function shelf(x,z,yaw){
 let a=grp(home,x,0,z);a.rotation.y=yaw;box(a,0,1.45,-.19,1.86,2.9,.06,dark);
 for(let i=0;i<7;i++){
 box(a,0,.08+i*.46,0,1.96,.05,.47,wood);
 if(i===6)break;
 for(let j=0;j<14;j++){
 if((i+j)%8===0)continue;
 let by=.105+i*.46,h=rnd()*.21+.18,x=-.78+j*.118;
 box(a,x,by+h/2,0,.103,h,.28,[0xa85551,0x335062,ivory,0xd68a51,0x6e5969][floor(rnd()*5)]);
 box(a,x,by+h*.78,.143,.09,.013,.008,brass);
 }}
 for(let u of [-.92,.92])box(a,u,1.435,0,.055,2.91,.48,wood)
 }
 shelf(4.45,-2.74,0);shelf(-4.53,2.47,PI/2);shelf(2.44,3.87,PI);
 for(let i=0;i<3;i++){let x=-2.72+i*.95;box(home,x,2.22,4,.8,1.18,.08,brass);sheet(home,x,2.22,3.94,.7,1.04,deskMap).rotation.y=PI}
 // desk and its inlay
 box(home,-1.1,.784,-.075,4.4,.112,2.05,wood,.03);
 box(home,-1.1,.733,-.075,4.39,.018,2.04,brass,.008);
 for(let x of [-3.05,.88])for(let z of [-.9,.76]){box(home,x,.366,z,.15,.732,.15,0x4e2a37,.018);box(home,x,.1,z,.17,.12,.17,brass,.01);ao(home,x,.003,z,.68,.54)}
 ao(home,-1.15,.001,0,6,3.5,.98);
 let carpet=0x4a3453;
 box(home,2.7,.002,-.06,3.95,.006,2.68,carpet);
 for(let z of [-1.32,1.2]){box(home,2.7,.006,z,3.8,.002,.014,brass);box(home,2.7,.006,z+.04,3.8,.002,.005,brass)}
}

