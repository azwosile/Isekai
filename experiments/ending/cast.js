let cut={value:3},qCut={value:-2},miniMixer,clips=[],shadow1,shadow2,fxData,reachBones={},bodyBase,finalY=.06,thumb,armFrame;
function pos(o){return o.getWorldPosition(v())}
function getBone(root,n){let res;root.traverse(o=>{if(o.isBone&&o.name.replace(/[_.]/g,'')===n)res=o});return res}
function fitBones(){
 for(let n of ['Head','Neck','Chest','UpperArmL','UpperArmR','ForearmL','ForearmR','HandL','HandR','Index3L','Index3R']){let b=getBone(full.root,n);if(b)reachBones[n]=b}
}
function reach(side,dest,k=1,tip='Index3'){
 const end=reachBones[tip+side],joints=['Hand','Forearm','UpperArm'].map(n=>reachBones[n+side]);
 if(!end||!k)return;
 let initial=joints.map(j=>j.quaternion.clone());
 let q=new T.Quaternion();
 for(let z=0;z<9;z++)for(let i=tip==='Hand'?1:0;i<3;i++){
 let bone=joints[i],org=pos(bone),to=dest.clone().sub(org).normalize(),from=pos(end).sub(org).normalize();
 let local=bone.parent.getWorldQuaternion(q).invert();
 let delta=new T.Quaternion().setFromUnitVectors(from.applyQuaternion(local),to.applyQuaternion(local));
 bone.quaternion.premultiply(delta);bone.updateWorldMatrix(true,false)
 }
 joints.forEach((o,i)=>{o.quaternion.slerp(initial[i],1-k)})
}
function initCast(f,q){
 full=f;mini=q.scene;world.add(f.root,mini);
 f.root.scale.setScalar(1.72/1.196);f.pose(0);fitBones();
 f.parts.forEach(m=>{
 let a=m.material;a.uniforms.cut=cut;
 a.fragmentShader='uniform float cut;\n'+a.fragmentShader.replace('gl_FragColor=vec4(c,',[
 'if(wtPosition.y>cut){',
 'float grid=step(.81,fract(wtPosition.y*128.));',
 'float d=fract(dot(floor(gl_FragCoord.xy),vec2(.4001,.6002)));',
 'if(d>.41+grid*.18)discard;',
 'c=mix(c*vec3(.1,.42,.62),vec3(.32,.9,1.),.4+grid*.47);',
 '}',
 'c+=vec3(.37,.85,1.)*(1.-smoothstep(0.,.052,abs(cut-wtPosition.y)));',
 'gl_FragColor=vec4(c,'].join('\n'))
 });
 mini.scale.setScalar(.181/1.5405);
 mini.traverse(o=>{if(o.isMesh){o.frustumCulled=false;let m=makeIdleSylviaNPRMaterial(o.material.map,v(-.31,.84,.47),v(1.06,.95,.91),v(.87,.91,1.1),4);o.material=m;
 m.uniforms.qCut=qCut;m.fragmentShader='uniform float qCut;\n'+m.fragmentShader.replace('gl_FragColor = vec4(clamp(col','if(vWorldPos.y<qCut)discard;col+=vec3(.4,.94,1.)*(1.-smoothstep(0.,.018,vWorldPos.y-qCut));gl_FragColor = vec4(clamp(col') }});
 miniMixer=new T.AnimationMixer(mini);for(let name of ['Q_Idle_Enhanced','Q_Walk_Enhanced','Q_Interact_Enhanced']){let c=miniMixer.clipAction(q.animations.find(a=>a.name===name));c.play();c.paused=true;clips.push(c)}
 let action=f.mixer.clipAction(f.clips.find(a=>a.name==='Walk_Test'));action.play();action.paused=true;action.weight=0;clips.push(action);
 let wave=f.mixer.clipAction(f.clip);clips.push(wave);
 f.pose(0);bodyBase=new T.Box3().setFromObject(f.root,true).min.y;
 let shared=createPrintUniforms();fx=new BlueCloudPrintFX(f.root,f.root.scale.x,shared);world.add(fx.group);fx.apply(0,0,anchor,0);
 createParticles();
 shadow1=ao(world,0,0,0,.212,.143);shadow2=ao(world,0,0,0,.91,.62);
 if(__QA__)window.skel={height:fx.worldHeight,base:bodyBase};
}
let qSave=[];
// The last frame of the duel has the lens lowered. Keep the hands on it until the set-down.
function holdCamera(time){
 const down=S(13.66,15.37,time),letGo=S(14.81,15.24,time);
 const yaw=mini.rotation.y,tilt=.162+.057*S(1.72,3.6,time);
 const bow=S(13.66,14.91,time)*(1-S(14.98,15.62,time));
 for(const [name,rate] of [['Spine',.32],['Chest',.165],['Head',.14]]){
   const b=getBone(mini,name);if(b){qSave.push([b,b.quaternion.clone()]);b.rotateX(rate*bow)}
 }
 mini.updateMatrixWorld(true);
 const home=mini.localToWorld(v(.0026,.685+.012*sin(elapsed*4),.242));
 const drop=clamp((time-14.86)/.155);
 shutter.position.copy(home).lerp(v(-.667,.86023,.155),.365*S(13.73,14.86,time)+.635*drop*drop);
 shutter.rotation.set(tilt*(1-down),mix(yaw,-1.38,down),0,'YXZ');
 if(letGo>=1)return;
 for(const side of ['L','R']){
  const hand=getBone(mini,'Hand'+side),elbow=getBone(mini,'Forearm'+side),arm=getBone(mini,'UpperArm'+side);
  const target=shutter.localToWorld(v(side==='L'?.107:-.107,-.026,-.042));
  let orig=[elbow.quaternion.clone(),arm.quaternion.clone()];
  qSave.push([elbow,orig[0]],[arm,orig[1]]);
  for(let n=0;n<6;n++)for(let joint of [elbow,arm]){
   const q=joint.parent.getWorldQuaternion(new T.Quaternion()).invert(),org=pos(joint);
   let delta=new T.Quaternion().setFromUnitVectors(pos(hand).sub(org).normalize().applyQuaternion(q),target.clone().sub(org).normalize().applyQuaternion(q));
   joint.quaternion.premultiply(delta)
  }
  elbow.quaternion.slerp(orig[0],letGo);arm.quaternion.slerp(orig[1],letGo)
 }
}
function miniPose(pt,angle,walk,interact=0,k=0){
 for(let [b,q] of qSave)b.quaternion.copy(q);qSave=[];mini.position.copy(pt);mini.rotation.y=angle;
 clips[0].weight=1-walk-interact;clips[1].weight=walk;clips[2].weight=interact;
 clips[0].time=elapsed%3;clips[1].time=(progress*4.6)%1;clips[2].time=k;
 miniMixer.update(0);mini.updateMatrixWorld(true);shadow1.position.copy(pt);shadow1.position.y+=.004;
 shadow1.visible=mini.visible;
}
let cached=[];
function restorePose(){for(let [b,q] of cached)b.quaternion.copy(q);cached=[]}
function human(pt,a,walk,pose,blink=0,smile=0,look=0,nod=0){
 restorePose();let f=full;f.root.rotation.set(0,0,0,'YXZ');f.root.position.copy(pt);f.root.position.y-=bodyBase;f.root.rotation.y=a;
 clips[3].weight=walk;clips[4].weight=1-walk;clips[3].time=(elapsed*1.32)%clips[3].getClip().duration;
 f.pose(pose);
 for(let bone of Object.values(reachBones))cached.push([bone,bone.quaternion.clone()]);if(reachBones.Head){reachBones.Head.rotateX(nod+.012*sin(elapsed*2.1));reachBones.Head.rotateY(look*.26+.019*sin(elapsed*1.65));reachBones.Chest.rotateX(.013*sin(elapsed*2.1))}
 let blinking=max(blink,max(0,1-abs((elapsed%4.25)-3.65)*14));f.face({blinkL:blinking,blinkR:blinking,smile,lookX:look*.12,lookZ:-nod*.26});
 shadow2.position.copy(pt);shadow2.position.y+=.005;shadow2.visible=f.root.visible&&part>=3;
 f.root.updateMatrixWorld(true)
}
function points(p,n,size,opacity=1){
 let geom=new T.BufferGeometry(),A=new Float32Array(n*3),C=A.slice();
 for(let j=0;j<n;j++){let col=color(j%3?0x65dcff:0xff427a);col.toArray(C,j*3)}
 geom.setAttribute('position',new T.BufferAttribute(A,3));geom.setAttribute('color',new T.BufferAttribute(C,3));
 let item=new T.Points(geom,new T.PointsMaterial({map:soft,vertexColors:true,transparent:true,opacity,blending:T.AdditiveBlending,depthWrite:false,size}));item.frustumCulled=false;p.add(item);return item
}
function createParticles(){
 let verts=[];
 for(let m of full.parts){if(m.material.name==='Ink')continue;
 let count=m.geometry.attributes.position.count;
 for(let i=0;i<count;i+=max(1,floor(count/1200))){let a=m.getVertexPosition(i,v()).applyMatrix4(m.matrixWorld);if(Number.isFinite(a.y))verts.push(a)}}
 const n=4900;fxData=Array.from({length:n},()=>({pt:verts[floor(rnd()*verts.length)],z:rnd(),a:rnd()*tau,w:rnd()}));
 cloud=points(world,n,.024);flight=makeFlight();
}
function scanFigure(r){
 const p=cloud.geometry.attributes.position;cloud.visible=r>0&&r<1;if(!cloud.visible)return;
 cloud.material.opacity=.78;cloud.material.size=.012;
 for(let i=0;i<p.count;i++){
  const {pt,z,a,w}=fxData[i],u=clamp((r-z*.45)/.55),k=S(0,1,u),f=sin(PI*k),ax=cos(a+12*k)*w,ay=sin(a+12*k)*w;
  
   p.setXYZ(i,X+pt.x*(.14+.86*k)+ax*.162*f,H+(pt.y-bodyBase)*(.108+k*.892),Z+pt.z*(.12+.88*k)+f*.12*ay)

 }
 p.needsUpdate=true;cloud.material.opacity*=S(0,.134,r)*(1-S(.89,1,r))
}
function machinePower(power,wave,up){
 energy.color.set(0x382944).lerp(color(0x7af6ff),power);
 buttons.forEach((b,i)=>b.color.set(i%5<power*5?0xb4ffff:0x231e32));
 beam.intensity=power*(.68+wave*1.6);
 downGlow.material.opacity=power*(.19+.06*sin(elapsed*3)+wave*.21);
 scanner.position.y=up===0?.175:clamp(H+up*1.723,.175,2.016);scanner.rotation.y=0;
 beam.position.y=.36+up*1.41
}

