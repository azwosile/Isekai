function shot(from,to,deg=38){
 cam.position.copy(vec(from));cam.lookAt(vec(to));cam.fov=deg;cam.updateProjectionMatrix()
}
function tween(a,b,k){return a.map((m,i)=>mix(m,b[i],k))}
// Distances are metres. A rounded ramp gives continuous velocity at either end.
const TRAVEL=4.89,WALK_TIME=11.2,EASE=.42;
function travelAt(t){
 const speed=TRAVEL/(WALK_TIME-EASE);
 if(t<=0)return 0;
 if(t>=WALK_TIME)return TRAVEL;
 if(t<EASE)return speed*t*t/(2*EASE);
 if(t>WALK_TIME-EASE)return TRAVEL-speed*(WALK_TIME-t)**2/(2*EASE);
 return speed*(t-EASE/2)
}
function ramp(x,r){return x<=-r?0:x>=r?x:(x+r)**2/(4*r)}
function routeHeight(x,blur){
 // Average tread line, book, braided cables, landing and printer base.
 const rise=(a,b,h)=>h*(ramp(x-a,blur)-ramp(x-b,blur))/(b-a);
 return tableY+rise(1.076,1.521,-.26)+rise(1.78,1.9,-.044)
   +rise(1.9,2.84,-.465)+rise(2.84,3.046,-.024)+rise(3.046,3.29,.075);
}
function walkPath(d){
 const bend=ramp(d-4.16,.138);
 const x=-.61+d-bend;
 return v(x,routeHeight(x,.034),.15-bend)
}
function tracking(d){
 const bend=ramp(d-4.16,.22);
 const x=-.61+d-bend,z=.15-bend,y=routeHeight(x,.173);
 const turn=S(3.14,4.86,d),wide=S(.37,1.42,d)*(1-S(3.15,3.89,d));
 return [[x-.42+.855*turn,y+.356+.125*turn+.154*wide,z+.763+.14*turn+.2*wide],
 [x+.137*(1-turn),y+.105+.03*turn,z-.079],34+turn*3]
}
function beat(){
 let u=full.uniforms,intro=part<=0,isPrint=part===2,post=part===3;
 let e=part===-1?.01:t;
 let opening=part===-1,pre=part<1;
 let pct=post?1:isPrint?clamp((e-1.2)/16):0;
 let power=pre?S(8.38,9.93,e):1;
 let up=post?1:isPrint?S(4.32,15.45,e):0;
 let climb=pre?0:part===1?progress:TRAVEL;
 let formed=fx.apply(pct,elapsed,anchor,0);
 let off=S(1.7,4,e);
 full.root.visible=post||isPrint&&e>=4.25;
 mini.visible=part<2||isPrint&&e<4.25;
 cut.value=post||pre?4:H+formed.cutY*1.72;
 qCut.value=isPrint?H-.02+off*.222:-2;
 u.bossTime.value=elapsed;
 u.bossDark.value=u.bossGlitch.value=u.bossReveal.value=0;
 shadow1.visible=false;shadow2.visible=false;
 windowGlow.intensity=.12+.073*(1-power);
 machinePower(power,isPrint?sin(pct*PI):0,isPrint?clamp(formed.cutY,0,1.09):up);
 scanFigure(isPrint?S(1.7,5.6,e):0);
 flight.update(pre?e:0);
 const read=pre?S(2.26,3.12,e)*(1-S(5.78,6.42,e)):0;
 lensGlow.material.opacity=read*.8;
 markers.forEach((m,i)=>{m.material.opacity=read*.48*S(2.56+i*.32,2.81+i*.32,e)});
 readBar.visible=read>.001;
 readBar.material.opacity=.64*read;
 readBar.position.z=mix(.146,.096,S(2.63,5.78,e));
 tinyAO.material.opacity=pre?.73*S(14.78,15.04,e):.73;
 let goal=walkPath(climb);
 if(pre){
 const turn=S(15.26,17.17,e);
 const yaw=mix(-1.86,-1.31,S(1.47,6.5,e))+2.881*turn;
 miniPose(goal,yaw,.64*sin(turn*PI));
 holdCamera(e);
 if(opening)shot([-1.285,1.58,.865],[-1.091,.87,.018],39);
 else if(e<2.49){
 const a=S(0,2.5,e);
 shot(tween([-.844,1.59,.65],[-.91,1.446,.56],a),tween([-.872,.861,.033],[-.89,.872,.036],a),mix(37,34,a));
 }else if(e<5.86){
 const a=S(2.49,5.86,e);
 shot(tween([-1.002,1.252,.298],[-.946,1.163,.253],a),tween([-1.026,.849,.089],[-1.015,.85,.119],a),35)
 }else if(e<8.39){
 const a=S(5.86,8.39,e);
 shot(tween([-1.098,1.11,.63],[-.828,1.498,1.54],a),tween([-.829,.945,.065],[-.56,1.084,.056],a),36)
 }else if(e<11.4){
 const a=S(8.39,11.4,e);
 shot(tween([1.22,1.67,3.36],[1.91,1.675,3.32],a),tween([1.32,1.17,-.17],[1.612,1.11,-.205],a),49)
 }else if(e<13.54){
 const a=S(11.4,13.54,e);
 shot(tween([2.61,1.11,2.24],[2.94,1.24,2.966],a),tween([3.51,.578,-.55],[3.46,1.12,-.55],a),mix(38,40,a))
 }else{
 const a=S(13.9,18.3,e),[from,to,lens]=tracking(0);
 shot(tween([-.962,1.043,.395],from,a),tween([-.629,.926,.152],to,a),mix(31,lens,a))
 }
 }else if(part===1){
 const turn=clamp((progress-4.022)/.276);
 const yaw=PI/2+Math.atan2(turn,1-turn);
 const weight=S(0,.41,t)*(1-S(WALK_TIME-.45,WALK_TIME,t));
 miniPose(goal,yaw,weight);
 shot(...tracking(progress))
 }else if(isPrint){
 miniPose(anchor,PI*(1-S(0,1.1,e)),0,S(.4,1.45,e),.73*S(.55,2,e));
 human(anchor,0,0,0,1-S(16.4,17.56,e),.19,0,.067*(1-S(16,18,e)));
 if(e<5.1)shot(tween([3.394,.298,.012],[3.99,.7,1.67],S(1.4,5.1,e)),[X,.22+.51*S(1.6,5.1,e),Z],31+S(1.5,5,e)*15);
 else if(e<13.4){let k=S(5.1,13.4,e);shot([X+1.47*cos(PI*k),1.42-.47*k,Z+3.38],[X,1.059,Z],37)}
 else if(e<15.5)shot([3.894,1.32,1.666],[X,1.49,Z],35);
 else shot(tween([3.74,1.649,.31],[3.554,1.64,.063],S(15.5,18.5,e)),[X,1.604,Z],31)
 }else if(post)after(e);
}
async function loadPortrait(loader){
 // Chapter 3 already drew the white frame, signature and four colour markers.
 const photo=storyLink?.photo;
 if(typeof photo==='string'&&photo.startsWith('data:image/png;base64,')){
  try{return await loader.loadAsync(photo)}
  catch{ /* A failed snapshot must not block the ending. */ }
 }
 return loader.loadAsync(no03Url)
}
async function setup(){
 ren=new T.WebGLRenderer({canvas:$('screen'),antialias:true,alpha:false,powerPreference:'high-performance'});let width=matchMedia('(pointer:coarse)').matches?1024:1440;ren.setSize(width,width*9/16,false);
 world=new T.Scene();cam=new T.PerspectiveCamera(37,16/9,.009,35);
 const loader=new T.TextureLoader();
 let [f,q,pic,bg,card]=await Promise.all([loadSylviaFull(girlUrl),new GLTFLoader().loadAsync(miniUrl),loader.loadAsync(artUrl),loader.loadAsync(ginkgoUrl),loadPortrait(loader)]);
 deskMap=pic;corridorMap=bg;portraitMap=card;
 for(const map of [pic,bg,card]){map.colorSpace=T.SRGBColorSpace;map.anisotropy=4}
 room();printShop();machine();initCast(f,q);cardStart();ready=true;
 if(storyLink||location.hash==='#after-boss'){
  launch(false);
  addEventListener('pointerdown',wake,{once:true});
  addEventListener('keydown',wake,{once:true})
 }
 beat();ren.render(world,cam);
 $('begin').disabled=false;$('begin').innerText='进入终章';$('auto').hidden=false;
 if(__QA__)window.who=()=>[mini.visible,full.root.visible,photo03.visible,photo03.children[2].material.map===portraitMap,cloud.visible||flight.group.visible,energy.color.getHexString()];
 if(__QA__)window.testEnd=(k,i=0,j=0)=>{part=k;t=i;elapsed=i;progress=j;$('open').hidden=k!==-1;beat();display();ren.render(world,cam);return [k,i,ren.info.render.calls]};
 start();
 storyLink?.ready();
 if(__QA__)window.routeSample=(seconds)=>{
  const d=travelAt(seconds),[eye,target,fov]=tracking(d);
  return [d,walkPath(d).toArray(),eye,target,fov]
 };
 if(__QA__)window.exercise=(dt)=>{for(let i=0;i<dt*60;i++)if(!paused&&part>=0)run(1/60);if(part===4){after(END_TIME);ren.render(world,cam)}else{beat();ren.render(world,cam)}display();return [part,t.toFixed(2),progress.toFixed(2),paused,auto,clockFace.material.map===clockFace.userData.after,!$('result').hidden,!$('guide').hidden]}
}

