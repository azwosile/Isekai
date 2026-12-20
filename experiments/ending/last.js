let prevStamp=0;
const RESULT_TIME=14.25,END_TIME=18.34;
const cardStart=()=>{if(!polaroid.userData.before){polaroid.userData.before=polaroid.material.map;clockFace.userData.before=clockFace.material.map}};
function resetProps(){
 cardStart();
 polaroid.material.map=polaroid.userData.before;clockFace.material.map=clockFace.userData.before;glass.visible=true
}
function after(time){
 // Move a little faster on the way back to the desk, then let the clock land.
 const e=time+Math.min(time/5.6,1);
 let path1=S(0,2.6,e),path2=S(2.48,6.48,e),turn=S(1.44,2.92,e),turn2=S(5.51,6.62,e);
 let place=v(X-.36*turn-2.784*path2,H*(1-S(.9,1.69,e)),Z+1.826*path1);
 let yaw=-PI*.5*(turn+turn2);
 let inspect=S(6.82,7.64,e)*(1-S(7.76,8.18,e));
 const homecoming=S(14.02,16.1,time);
 const smile=.47*(1-S(10.3,11.4,e))+.52*homecoming;
 human(place,yaw,S(.08,.57,e)*(1-S(5.89,6.64,e)),0,0,smile,0,.04+.17*inspect);
 full.root.rotation.x=.065*inspect;
 full.root.updateMatrixWorld(true);
 if(inspect>0){
   reach('L',v(.166,1.306,.864),inspect);
   reach('R',v(.647,1.297,.844),inspect)
 }
 if(e>10.99){
   const blink=S(13.7,14.2,time)*(1-S(14.6,15.1,time));
   const syllable=(a,b)=>{let f=clamp((time-a)/(b-a));return sin(PI*f)**2};
   const breath=syllable(15.64,16.05)+syllable(16.05,16.36);
   const word=syllable(16.36,16.78)+syllable(16.78,17.1);
   full.face({surprise:.4*S(11.12,11.5,e)*(1-S(11.95,13.21,e)),smile,
     aa:.22*word+.12*syllable(12,13.44),ou:.22*breath,
     blinkL:blink,blinkR:blink,lookZ:-.08*(1-homecoming),lookX:.046*(1-homecoming)});
   reachBones.Head.rotateX(.1*(1-homecoming)+.036*word)
 }
 polaroid.material.map=polaroid.userData.after;
 clockFace.material.map=e>=11.9?clockFace.userData.after:clockFace.userData.before;
 glass.visible=false;
 if(e<2.52)shot([4.5,1.21,3.58],[3.43,1.15,.55*path1],32);
 else if(e<6.65)shot(tween([2.65,1.12,3.42],[.17,1.185,2.64],path2),[place.x-.26,1.15,place.z],39);
 else if(e<8.18)shot(tween([.027,1.138,-.52],[.059,1.285,.049],S(6.65,8.17,e)),[.368,1.28,1.146],36);
 else if(e<9.48)shot([-.018,1.476,.805],[.003,.844,.711],34);
 else if(e<11.18)shot([-.946,1.483,.409],[-1.057,.849,.018],31);
 else if(e<12.75)shot([.676,.987,1.082],[.637,.92,.805],39);
 else{
   const h=S(11.62,15.5,time);
   shot(tween([.318,1.419,.209],[.268,1.48,.232],h),tween([.414,1.459,1.218],[.69,1.457,1.199],h),mix(31,35,h))
 }
}
function display(){
 const walk=part===1,done=part===4,open=part===-1,can=walk&&t>=WALK_TIME;
 const end=part===3?t:done?END_TIME:0;
 $('open').hidden=!open;
 $('corner').hidden=open||paused;
 $('stop').hidden=done;
 $('credits').hidden=!done||!storyLink?.music?.credits;
 $('pause').hidden=!paused;
 const near=walk&&t>=WALK_TIME-2.15;
 const guide=$('guide'),print=$('print');
 guide.hidden=!near||paused;
 $('nextPrint').hidden=!near||can||auto;
 $('autoPrint').hidden=!near||!auto;
 print.hidden=!can||paused;
 print.disabled=!can||paused;
 const action=auto?'立即打印':'正式打印';
 if($('printLabel').textContent!==action){
  $('printLabel').textContent=action;print.setAttribute('aria-label','按 E '+action)
 }
 // Fire on the first frame of the result card, not on the earlier clock close-up.
 const result=$('result');
 if(result.hidden&&end>=RESULT_TIME)storyLink?.music?.cue('result');
 result.hidden=end<RESULT_TIME;
 result.style.opacity=S(RESULT_TIME,15.44,end);
 $('return').style.opacity=S(15.64,16.58,end);
 $('stage').hidden=!(walk||part===2&&t<15.21);
 const a=$('stage').children;
 if(walk||part===2){
   a[0].textContent=walk?(can?'蓝图已就绪':'走向打印舱'):'正式打印';
   a[1].textContent=walk?(can?'希尔薇娅　 /　1 : 1':'试印样品　 /　18.1 cm'):'1 : 1　 /　'+floor(100*S(1.7,15.3,t))+' %'
 }
 let lines=part===0?[
 [ .35,2.5,'NO.03　·　定影完成'],
 [2.85,5.75,'造物相机　·　检测到缺失的立体层'],
 [6.04,8.32,'「原来，我缺的那一部分在这里。」'],
 [8.5,10.91,'主闸已释放　·　主电源恢复'],
 [12.05,13.97,'立体数据已收回　·　1:1 蓝图已补全'],
 [14.39,16.98,'「这回，给自己打个原尺寸的。」']
 ]:part===3?[[8.51,10.16,'「这张……留着吧。」'],[11.72,14.05,'「才过去……一分钟啊。」']]:[];
 const caption=lines.find(([a,b])=>t>=a&&t<b);
 $('sub').textContent=caption?caption[2]:'';
 $('sub').style.opacity=caption?S(caption[0],caption[0]+.15,t)*(1-S(caption[1]-.18,caption[1],t)):0;
 $('replay').hidden=!done;
 $('rating').hidden=!done;
 $('follow').textContent=auto?'到舱后按 E':'全程自动';
 $('audio').textContent=mute?'声音 关':'声音 开'
}
function wake(){
 if(mute||paused)return;
 storyLink?.music?.unlock();
 if(!window.AudioContext)return;
 try{
  if(!sound){sound=new AudioContext();volume=sound.createGain();volume.gain.value=.36;volume.connect(sound.destination)}
  if(sound.state==='suspended')sound.resume().catch(()=>{})
 }catch{ /* The story can finish without Web Audio. */ }
}
function toggleMute(){
 mute=!mute;
 storyLink?.music?.setMuted(mute);
 if(volume)volume.gain.value=mute?0:.36;
 if(!mute)wake();
 display()
}
function bell(f,d=.8,a=.14,delay=0,final=f,wave='sine'){
 if(!sound||mute||paused||sound.state!=='running')return;
 let at=sound.currentTime+delay,o=sound.createOscillator(),g=sound.createGain();
 o.type=wave;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(final,at+d);
 g.gain.setValueAtTime(.00001,at);g.gain.exponentialRampToValueAtTime(a,at+min(.055,d*.12));g.gain.exponentialRampToValueAtTime(.00001,at+d);
 o.connect(g);g.connect(volume);o.start(at);o.stop(at+d+.01)
}
function cue(id,time,fn){if(t>=time&&!events[id]){events[id]=true;fn()}}
function playEffects(){
 // Consume cues even while muted so enabling sound never replays old effects.
 if(part===0){
 cue('settle',.16,()=>bell(441,.68,.08,0,395));
 for(let j=0;j<4;j++)cue('read'+j,2.61+j*.32,()=>bell(840,.1,.082,0,1130));
 cue('send',5.56,()=>bell(360,.48,.08,0,1100));
 cue('relay',8.48,()=>bell(162,.14,.21,0,68,'triangle'));
 cue('ready',12.23,()=>{bell(523,.22,.124);bell(784,.32,.093,.16)});
 cue('rest',15.02,()=>bell(166,.11,.09,0,72,'triangle'));
 }else if(part===1){
 let j=floor(progress*9.2);if(stepSound!==j)bell(j%2?160:130,.09,.09,0,68,'triangle');stepSound=j;
 cue('arrive',t>=WALK_TIME?0:Infinity,()=>bell(880,1,.12));
 }else if(part===2){
 cue('scan',1.62,()=>{bell(293,2.62,.16,0,1300);bell(392,2.88,.12,.2,1850)});
 cue('motor',4.38,()=>bell(90,11.2,.09,0,232,'triangle'));
 cue('print',15.16,()=>{bell(880,.19,.095);bell(1174,.33,.095,.12)});
 }else if(part===3){
 cue('tick',10.9,()=>bell(1020,.065,.17,0,602,'triangle'));
 }
}
function change(id){
 part=id;t=0;events={};
 if(id===0){elapsed=0;progress=0;resetProps();prevStamp=performance.now();paused=false}
 if(id===1){progress=0;stepSound=0}
 if(id===2)progress=TRAVEL;
 if(id===4){after(END_TIME);ren.render(world,cam)}
 display()
}
function launch(follow){
 if(!ready)return;
 if(part!==-1)storyLink?.music?.cue('finale');
 if(paused)storyLink?.music?.setPaused(false);
 if(paused&&sound){sound.close().catch(()=>{});sound=volume=undefined}
 rate(0);
 auto=follow;change(0);wake()
}
function pressE(){if(part===1&&!paused&&t>=WALK_TIME)change(2)}
function pause(){
 if(part===-1||part===4)return;
 paused=!paused;
 storyLink?.music?.setPaused(paused);
 if(paused)sound?.suspend().catch(()=>{});
 else wake();
 display()
}
function run(dt){
 elapsed+=dt;t+=dt;
 if(part===0&&t>=18.35)change(1);
 if(part===1){
 progress=travelAt(t);
 if(auto&&t>=WALK_TIME+1.08)change(2)
 }
 if(part===2&&t>19.2)change(3);
 if(part===3&&t>=END_TIME)change(4);
 playEffects()
}
// The stars belong to this run only. No storage or network request is needed.
function rate(value){
 const stars=$('stars').children;
 for(let i=0;i<stars.length;i++){
  stars[i].classList.toggle('lit',i<value);
  stars[i].setAttribute('aria-pressed',String(i+1===value))
 }
 $('ratingReply').textContent=value?'谢谢你的 '+value+' 星评价！':''
}
function start(){
 $('begin').onclick=()=>launch(false);$('auto').onclick=()=>launch(true);
 $('print').onclick=pressE;$('stop').onclick=$('resume').onclick=pause;
 $('restart').onclick=()=>launch(auto);$('follow').onclick=()=>{auto=!auto;pause()};
 if(storyLink)$('replay').textContent='返回标题　↵';
 $('replay').onclick=()=>{
  rate(0);
  if(storyLink){storyLink.replay(mute);return}
  resetProps();change(-1);elapsed=progress=0
 };
 for(const [i,star] of Array.from($('stars').children).entries()){
  star.onclick=()=>rate(i+1)
 }
 $('credits').onclick=()=>storyLink?.music?.credits();
 $('audio').onclick=toggleMute;
 addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 if((e.code==='Space'||e.code==='Enter')&&e.target instanceof HTMLButtonElement)return;
 if(e.code==='Space'||e.code==='Enter')e.preventDefault();
 if(e.repeat)return;
 if(e.code==='KeyM'){toggleMute();return}
 if(e.code==='Escape'||e.code==='KeyP'){pause();return}
 if(e.code==='Enter'||e.code==='Space'||e.code==='KeyE'){
 if(part===4&&storyLink)$('replay').click();
 else if(part===-1||part===4)launch(false);else if(paused)pause();else pressE();return}

 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused&&part>=0&&part<4)pause()});
 function loop(stamp){
 let dt=clamp((stamp-prevStamp)/1000,0,.14);prevStamp=stamp;
 if(part!==4&&!paused&&!(__QA__&&window.qaFreeze)){
 if(part===-1)elapsed+=dt;else run(dt);
 if(part!==4){beat();ren.render(world,cam)}
 display()
 }
 requestAnimationFrame(loop)
 }
 requestAnimationFrame(loop)
}
setup().catch(e=>{
 window.failure=String(e?.stack||e);
 if(storyLink){storyLink.failed(e);return}
 console.error(window.failure);
 $('begin').textContent='加载失败，请开启 WebGL 2 后重试'
})

