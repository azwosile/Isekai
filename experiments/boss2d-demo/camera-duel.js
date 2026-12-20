// The duel runs in the print scene. No second renderer, model of the player or render loop.
(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('duel') !== '1') return;
  document.documentElement.classList.add('duel');
  const clamp = (n, a=0, b=1) => Math.max(a, Math.min(b, n));
  const ease = n => (n=clamp(n), n*n*(3-2*n));
  const mix = (a,b,k) => a + (b-a)*k;
  const pi = Math.PI;
  // One duel comprises three avoided shutters and two photographs.
  // The second and third hostile shutters form a single burst.
  const MISS_LIMIT=3, PER_PRINT=3;
  // The white frame follows, then freezes until the shutter fires.
  const shutters=[
    {track:1.82, lock:.90},
    {track:1.43, lock:.76},
    {track:1.12, lock:.66},
  ];
  // A single ramp across both photos. The run-up to the leading edge
  // (lead - span / 2) * lap / 360 also shortens at the switch to sealing.
  const arcs=[
    {center:122, span:46, lap:2.04, lead:196},
    {center:284, span:41, lap:1.90, lead:190},
    {center: 64, span:37, lap:1.78, lead:186},
    {center:239, span:31, lap:1.56, lead:179},
    {center: 32, span:29, lap:1.47, lead:174},
    {center:157, span:27, lap:1.38, lead:170},
  ];
  class DuelProgress {
    constructor(){ this.reset() }
    reset(){
      this.shots=0;this.dodges=0;this.misses=0;this.hits=0;this.failure=null;
    }
    avoid(caught){
      if(this.failure)return null;
      if(caught)return this.failure='caught';
      this.dodges++;
      return this.dodges===2?'reload':'raise';
    }
    get shutter(){return shutters[Math.min(this.dodges,shutters.length-1)]}
    get arc(){return arcs[this.shots*PER_PRINT+this.hits]}
    get final(){return this.shots===1}
    inZone(angle){
      const r=this.arc;
      return !!r && Math.abs((angle-r.center+540)%360-180)<=r.span/2;
    }
    judge(success){
      if(this.failure)return null;
      if(!success){
        if(++this.misses>=MISS_LIMIT)return this.failure='lost';
        return 'miss';
      }
      return ++this.hits===PER_PRINT?'ready':'good';
    }
    expose(){
      if(this.failure || this.shots>=2 || this.hits!==PER_PRINT || this.dodges!==(this.final?3:1))return null;
      this.hits=0;
      return ++this.shots===1?'proof':'develop';
    }
  }

  // Reuse the developed print, including its paper border, caption and
  // registration marks. The finale has its own texture if readback fails.
  function exportPhoto(source) {
    if (!source) return;
    try {
      const paper = document.createElement('canvas');
      paper.width = 520;
      paper.height = 640;
      const context = paper.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, paper.width, paper.height);
      const png = paper.toDataURL('image/png');
      if (png.startsWith('data:image/png;base64,')) return png;
    } catch { /* Readback can be blocked by the browser. */ }
  }

  const keys = new Set();
  const storyMode = window.frameElement?.storyMode === true;
  let input = null;
  // A separate local page can have an opaque origin. Forward only
  // control signals, keeping all narration in the arena's single player.
  if (parent !== window) {
    const unlock = () => parent.postMessage({type:'boss-audio-unlock'}, '*');
    window.addEventListener('keydown', unlock, {once:true,capture:true});
    window.addEventListener('pointerdown', unlock, {once:true,capture:true});
  }
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.code==='Tab' || e.target?.id==='retryPrint') return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.code === 'KeyM' && parent !== window) {
      if (!e.repeat) parent.postMessage({type:'boss-mute-toggle'}, '*');
      return;
    }
    if (!e.repeat) input?.key(e.code);
    keys.add(e.code);
  }, true);
  window.addEventListener('keyup', e => keys.delete(e.code), true);
  window.addEventListener('blur', () => keys.clear());

  async function loadModel() {
    // Instantiate the rig in this frame. A parent-frame typed array does not
    // pass the WebGL renderer's instanceof checks. The URL shares the browser cache.
    await new Promise((resolve,reject) => {
      const s = document.createElement('script');
      s.src = './assets/sylvia-ep6.js';
      s.onload = resolve; s.onerror = reject;
      document.head.append(s);
    });
    return [window.SylviaKit, await window.SylviaKit.load()];
  }
  const model = loadModel();

  window.prepareCameraDuel = async function (stage) {
    if (parent !== window) {
      window.addEventListener('message', e => {
        if (e.source === parent && e.data?.type === 'boss-mute' && typeof e.data.muted === 'boolean')
          stage.audio.muted = e.data.muted;
      });
      parent.postMessage({type:'boss-audio-ready'}, '*');
    }
    const [kit, avatar] = await model;
    const T = {...kit, ...stage.primitives};
    const {view, surface, player, position:feet, paperY:floor, paperX:cx, paperZ:cz, decor} = stage;
    const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
    const Q = () => new T.Quaternion();
    const X=V(1,0,0), Y=V(0,1,0), Z=V(0,0,1);
    const group = new T.Group();
    decor.add(group);

    function paint(w,h,draw) {
      const c = document.createElement('canvas');
      c.width=w; c.height=h;
      draw(c.getContext('2d'),w,h);
      const map = new T.CanvasTexture(c);
      map.colorSpace=T.SRGBColorSpace;
      return map;
    }
    function mesh(parent,geometry,options,x=0,y=0,z=0) {
      const obj = new T.Mesh(geometry, new T.MeshBasicMaterial(options));
      obj.position.set(x,y,z); parent.add(obj);
      return obj;
    }
    function quad(parent,w,h,params,x=0,y=0,z=0) {
      return mesh(parent,new T.PlaneGeometry(w,h),params,x,y,z);
    }
    function round(ctx,x,y,w,h,r,color) {
      ctx.fillStyle=color; ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fill();
    }
    function disc(ctx,x,y,r,color) {
      ctx.beginPath(); ctx.arc(x,y,r,0,2*pi); ctx.fillStyle=color; ctx.fill();
    }
    // A matched pair of enamel rangefinders. The glass, top plate and knurled
    // focus ring project in front of the housing, including during the handoff.
    const lensMap=paint(512,512,(c,w)=>{
      const metal=c.createLinearGradient(50,8,452,496);
      ['#f6d5a6','#fff6de','#a97b47','#f7d3a3','#946941'].forEach((s,i)=>metal.addColorStop(i/4,s));
      for(const [r,col] of [[255,metal],[244,'#13152b'],[236,'#4b5068'],[229,'#151b2c'],
        [223,'#383e58'],[219,'#0c1023'],[194,metal],[190,'#0a0c1b'],[183,'#353a5c']])disc(c,256,256,r,col);
      for(let j=0;j<80;j++){
        c.save();c.translate(256,256);c.rotate(j*pi/40);
        round(c,-1.5,-231,3,j%5?6:10,1,'#e9c594b5');c.restore();
      }
      const glass=c.createRadialGradient(269,242,23,266,244,186);
      ['#080920','#0d1434','#203361','#1d778b','#60d8dc','#171743'].forEach((s,i)=>glass.addColorStop([0,.41,.6,.82,.92,1][i],s));
      disc(c,256,256,177,glass);
      disc(c,256,256,112,'#11203b');disc(c,256,256,98,'#070a1c');
      const shine=c.createLinearGradient(0,100,0,310);
      shine.addColorStop(0,'#fffdf2b0');shine.addColorStop(1,'#adaeff00');
      c.beginPath();c.ellipse(231,194,128,78,-.4,0,pi*2);c.fillStyle=shine;c.fill();
      disc(c,191,165,24,'#fffcee');disc(c,231,148,10,'#afffff');
      disc(c,332,323,28,'#8e8ee97d');disc(c,356,289,9,'#f2dcffb0');
      c.beginPath();c.arc(256,256,152,.7,1.8);c.lineWidth=6;c.strokeStyle='#b5fff4aa';c.stroke();
    });
    const gold=0xe6bc7e, bone=0xffedcf, ink=0x1b233b;
    // All the rigid enamel parts move together. Their linear colour and
    // metallic flag live in a vertex attribute, leaving the two textured
    // lens and face plates independent for alpha testing and blending.
    const enamel=new T.ShaderMaterial({
      vertexShader:`
        attribute vec4 coating;
        varying vec4 finish;
        varying vec3 n;
        void main(){ n=normalize(normalMatrix*normal);
          finish=coating;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        varying vec3 n; varying vec4 finish;
        void main(){
          vec3 N=normalize(n), sun=normalize(vec3(-.5,.8,.65));
          float key=max(dot(N,sun),0.);
          float glint=pow(max(dot(N,normalize(vec3(-.28,.38,1.))),0.),26.);
          float rim=pow(1.-abs(N.z),3.);
          vec3 light=finish.rgb*(.48+.59*key+.18*N.y);
          light+=vec3(1.,.91,.74)*glint*(.21+.68*finish.a)+vec3(.34,.43,.7)*rim*.21;
          gl_FragColor=vec4(light,1.);
          #include <colorspace_fragment>
        }`});
    function cameraProp(ivory) {
      const root=new T.Group();group.add(root);
      const shell=ivory?bone:ink, top=ivory?0x87c5c5:bone;
      const parts=[];
      let count=0;
      function part(geometry,x,y,z,color){
        const g=geometry.index?geometry.toNonIndexed():geometry;
        g.translate(x,y,z);
        parts.push({g,color});
        count+=g.attributes.position.count;
      }
      function body(w,h,d,r,y,color){
        part(new T.RoundedBoxGeometry(w,h,d,2,r),0,y,0,color);
      }
      function tube(radius,depth,z,color){
        part(new T.CylinderGeometry(radius,radius,depth,48).rotateX(pi/2),0,-.005,z,color);
      }
      body(.184,.104,.063,.013,0,shell);
      body(.185,.032,.064,.008,.037,top);
      body(.186,.0055,.065,.002,.024,gold);
      body(.183,.008,.062,.003,-.048,gold);
      // Recessed eye piece, a brass winding dial and a pearl shutter button.
      part(new T.RoundedBoxGeometry(.047,.017,.041,2,.005),-.036,.056,0,ink);
      for(const [x,y,r,h,color] of [[.062,.059,.017,.012,gold],[-.071,.058,.013,.009,gold],[-.071,.064,.009,.006,bone]])
        part(new T.CylinderGeometry(r,r,h,22),x,y,0,color);
      tube(.049,.015,.036,ink);
      tube(.047,.007,.046,gold);
      tube(.045,.021,.056,ink);
      tube(.046,.005,.068,gold);
      quad(root,.093,.093,{map:lensMap,alphaTest:.52},0,-.005,.071);
      const face=paint(864,454,c=>{
        // Twin windows and a gilded constellation engraved into the leatherette.
        for(const x of [36,701]){
          round(c,x,11,124,70,13,'#b88857');
          round(c,x+5,16,114,60,9,'#ffdda0');
          round(c,x+11,22,102,48,6,x<100?'#14243b':'#fffbe7');
          if (x<100) {
            round(c,x+20,28,84,36,5,'#40728a');round(c,x+24,30,41,12,4,'#ade8ea');
          } else for(let i=x+19;i<x+108;i+=8)round(c,i,26,3,40,0,'#d6cab5');
        }
        for(const x of [21,833]){
          for(let i=0;i<6;i++)round(c,x+i*3,141,2,242,1,'#ae99875e');
        }
        c.fillStyle=ivory?'#547574':'#f2cd8c';
        for(const [x,y,r] of [[748,223,40],[795,179,14],[699,251,11],[92,191,17]]){
          c.beginPath();c.moveTo(x,y-r);c.quadraticCurveTo(x+3,y-3,x+r*.78,y);
          c.quadraticCurveTo(x+3,y+3,x,y+r);c.quadraticCurveTo(x-3,y+3,x-r*.78,y);
          c.quadraticCurveTo(x-3,y-3,x,y-r);c.fill();
        }
        c.font='italic 39px Georgia';c.fillText('Luna',63,343);
      });
      quad(root,.173,.094,{map:face,transparent:true,depthWrite:false},0,0,.0326);
      part(new T.RoundedBoxGeometry(.104,.066,.006,2,.003),0,-.004,-.032,ink);
      part(new T.RoundedBoxGeometry(.088,.052,.004,2,.002),0,-.004,-.036,0x78babc);
      const bodyMesh=new T.BufferGeometry();
      const positions=new Float32Array(3*count), normals=new Float32Array(3*count);
      const coating=new Float32Array(4*count);
      let offset=0;
      for(const {g,color} of parts){
        const {position,normal}=g.attributes;
        positions.set(position.array,offset*3);
        normals.set(normal.array,offset*3);
        const rgb=new T.Color(color);
        for(let end=offset+position.count;offset<end;offset++){
          rgb.toArray(coating,offset*4);
          coating[offset*4+3]=color===gold?1:0;
        }
      }
      bodyMesh.setAttribute('position',new T.BufferAttribute(positions,3));
      bodyMesh.setAttribute('normal',new T.BufferAttribute(normals,3));
      bodyMesh.setAttribute('coating',new T.BufferAttribute(coating,4));
      root.add(new T.Mesh(bodyMesh,enamel));
      for(const part of root.children){
        part.updateMatrix();
        part.matrixAutoUpdate=false;
      }
      return root;
    }

    // The large EP6 rig and the printed figurine have different scales and bone names.
    function rig(root,suffix) {
      const bones={}, rest={};
      root.traverse(b=>{ if(b.isBone){ bones[b.name]=b; rest[b.name]=b.quaternion.clone(); } });
      function rotate(name,x,y=0,z=0){
        const b=bones[name];
        if (!b) return;
        b.quaternion.copy(rest[name]); b.rotateX(x); b.rotateY(y); b.rotateZ(z);
      }
      function handGrip(side) {
        const sign=side==='L'?1:-1;
        const arm=bones['UpperArm'+suffix+side], fore=bones['Forearm'+suffix+side], hand=bones['Hand'+suffix+side];
        // The EP6 fingers keep a fixed grip. Only the two arm joints and
        // wrist need to solve for the moving camera every frame.
        if (!suffix) {
          for (const name of ['Index','Middle','Ring','Little']) {
            rotate(name+'1'+side,-.18);
            rotate(name+'2'+side,-.87);
            rotate(name+'3'+side,-.52);
          }
          rotate('Thumb1'+side,.43,.1*sign);
        }
        const gripOffset=Q().setFromAxisAngle(Z,-sign*pi/2)
          .multiply(Q().setFromRotationMatrix(new T.Matrix4().makeBasis(V(-1,0,0),Z,Y)));
        const shoulder=V(), joint=V(), dir=V(), pole=V(), elbow=V(), axis=V();
        const parent=Q(), restWorld=Q(), palm=Q(), orient=Q();
        return function solve(prop,propRotation){
          arm.getWorldPosition(shoulder);
          fore.getWorldPosition(joint);
          const a=joint.distanceTo(shoulder), b=hand.getWorldPosition(dir).distanceTo(joint);
          dir.set(sign*.106,-.026,-.055).applyMatrix4(prop.matrixWorld).sub(shoulder);
          const dist=clamp(dir.length(),Math.abs(a-b)+.00001,a+b-.00001);
          dir.normalize();
          const along=(a*a-b*b+dist*dist)/(2*dist);
          pole.set(sign*.74,-1,-.1).applyQuaternion(root.quaternion).projectOnPlane(dir).normalize();
          elbow.copy(dir).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
          const lower=dir.multiplyScalar(dist).sub(elbow).normalize();
          arm.parent.getWorldQuaternion(parent);
          restWorld.copy(parent).multiply(rest[arm.name]);
          orient.setFromUnitVectors(axis.copy(Y).applyQuaternion(restWorld),elbow.normalize()).multiply(restWorld);
          arm.quaternion.copy(parent.invert()).multiply(orient);
          palm.copy(propRotation).multiply(gripOffset);
          orient.setFromUnitVectors(axis.copy(Y).applyQuaternion(palm),lower).multiply(palm);
          fore.quaternion.copy(fore.parent.getWorldQuaternion(parent).invert()).multiply(orient);
          hand.quaternion.copy(hand.parent.getWorldQuaternion(parent).invert()).multiply(palm);
        };
      }
      const left=handGrip('L'), right=handGrip('R'), propRotation=Q();
      function grip(prop){
        prop.getWorldQuaternion(propRotation);
        left(prop,propRotation);
        right(prop,propRotation);
      }
      return {rotate,grip,bones};
    }

    const boss=avatar.root, human=rig(boss,''), mini=rig(player,'_');
    const bossCam=cameraProp(false), heroCam=cameraProp(true);
    const humanScale=1.32;
    const bx=cx+.245, bz=stage.tableEdge-.12;
    boss.scale.setScalar(humanScale); boss.position.set(bx,0,bz);
    group.add(boss);
    avatar.setQuality(2);
    const u=avatar.uniforms;
    u.bossDark.value=.63; u.bossReveal.value=.38; u.bossGlitch.value=.23;
    u.rim.value=.72; u.power.value=1.18; u.lightDir.value.set(-.45,.34,.85);
    u.sun.value.set(1.23,1.11,1.19);
    const burn={value:-1};
    for(const m of avatar.parts){
      const old=m.material;
      // Send imported textures through the same WebGL upload path as the room.
      const slot=old.uniforms.albedo;
      if(slot?.value?.image){
        const tex=new T.Texture(slot.value.image);
        tex.anisotropy=4;tex.flipY=slot.value.flipY; tex.colorSpace=slot.value.colorSpace;
        tex.needsUpdate=true;
        slot.value=tex;
      }
      const mat=m.material=new T.ShaderMaterial({
        vertexShader:old.vertexShader, fragmentShader:old.fragmentShader,
        side:old.side, uniforms:old.uniforms, defines:old.defines,
      });
      old.dispose();
      mat.uniforms.duelCut=burn;
      mat.fragmentShader='uniform float duelCut;\n'+mat.fragmentShader.replace('gl_FragColor=vec4(c,',`
        float level = wtPosition.y - duelCut + sin(wtPosition.x * 39.) * .008;
        if(level < 0.) discard;
        c += vec3(.4, 1., .93) * (1. - smoothstep(.0, .055, level));
        gl_FragColor=vec4(c,`);
    }
    bossCam.scale.setScalar(humanScale*.79);
    heroCam.scale.setScalar(.189);
    const aim=V(cx,floor,cz+.12);
    const eye=V(), lens=V();
    const expression={serious:.67,lookZ:-.4,blinkL:-1,blinkR:-1};
    function poseBoss(time,lift) {
      const yaw=Math.atan2(aim.x-bx,aim.z-bz);
      const bob=Math.sin(time*2.6)*.004;
      boss.rotation.y=yaw;
      human.rotate('Spine',.065+.06*lift);
      human.rotate('Chest',.06+bob);
      human.rotate('Neck',.015);
      human.rotate('Head',.17-.08*lift+.022*Math.sin(time*1.8),0,-.035);
      human.rotate('Hair1L',.045*Math.sin(time*2));human.rotate('Hair1R',.045*Math.sin(time*2+.8));
      const blink=(state==='focus'||state==='develop')?0:clamp(1-Math.abs(time%3.3-.2)/.074);
      if(blink!==expression.blinkL){
        expression.blinkL=expression.blinkR=blink;
        avatar.face(expression);
      }
      u.bossTime.value=time;
      const c=bossCam;
      // Keep the top plate under the chin even when the boss aims across the table.
      boss.localToWorld(c.position.set(-.026-.013*lift,mix(.738,.918,lift)+bob,mix(.175,.219,lift)));
      c.lookAt(aim.x,aim.y-.38*(1-lift),aim.z);
      human.grip(c);
      lens.set(0,-.005,.072).applyMatrix4(c.matrixWorld);
      human.bones.Head.localToWorld(eye.set(0,.063,.085));
    }
    function poseHero(time,lift) {
      const c=heroCam;
      player.localToWorld(c.position.set(.016*lift,mix(.655,.904,lift)+.012*Math.sin(time*4),mix(.228,.293,lift)));
      c.quaternion.copy(player.quaternion);
      c.rotateX(mix(.25,-.30,lift));
      mini.grip(c);
    }

    // A single world-space rectangle drives the beam, its printed outline and hit test.
    const hw=.172, hd=.154;
    const projector=new T.Group();
    group.add(projector);
    const plateTexture=paint(512,512,(c,w,h)=>{
      c.fillStyle='#f5fdff50'; c.fillRect(0,0,w,h);
      c.lineWidth=5; c.strokeStyle='#f4feff'; c.strokeRect(4,4,w-8,h-8);
      for(let i=0;i<4;i++){
        c.lineWidth=16; c.strokeStyle='#ffffff';
        c.beginPath();c.moveTo(9,109);c.lineTo(9,9);c.lineTo(109,9);c.stroke();
        c.translate(w,0);c.rotate(pi/2);
      }
      c.lineWidth=2;c.strokeStyle='#ffffffaf';
      for(let i=1;i<=2;i++){c.beginPath();c.moveTo(w*i/3,0);c.lineTo(w*i/3,h);c.moveTo(0,h*i/3);c.lineTo(w,h*i/3);c.stroke()}
      c.beginPath();c.arc(256,256,39,0,pi*2);c.stroke();
    });
    // Each plane is flat. Render both directions in a single pass.
    const transparent={transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true};
    // Adjacent quads use separate UVs, but a single dynamic vertex upload.
    function quadBatch(count){
      const g=new T.BufferGeometry();
      const uv=new T.BufferAttribute(new Float32Array(count*8),2);
      const indices=[];
      for(let i=0;i<count;i++){
        const a=i*2, b=a+count*2;
        indices.push(a,b,a+1,b,b+1,a+1);
        uv.setXY(a,0,1); uv.setXY(a+1,1,1);
        uv.setXY(b,0,0); uv.setXY(b+1,1,0);
      }
      g.setIndex(indices);
      g.setAttribute('uv',uv);
      g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*12),3));
      return g;
    }
    const plate=quad(projector,hw*2,hd*2,{map:plateTexture,...transparent});
    plate.rotation.x=-pi/2;
    const rayMap=paint(128,256,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h);
      g.addColorStop(0,'#fffffff0');g.addColorStop(.12,'#f2faff65');g.addColorStop(.68,'#f7fdff32');g.addColorStop(1,'#f6feff83');
      c.fillStyle=g;c.fillRect(0,0,w,h);
      c.fillStyle='#ffffffce';c.fillRect(0,0,2,h);c.fillRect(w-2,0,2,h);
    });
    const rays=mesh(projector,quadBatch(4),{map:rayMap,...transparent});
    const rayVertices=rays.geometry.attributes.position, towardView=V();
    const flareMap=paint(128,128,c=>{
      const g=c.createRadialGradient(64,64,0,64,64,64);
      for(const [k,color] of [[0,'#fff'],[.13,'#ffffff'],[.28,'#f8fdffde'],[1,'#f2feff00']])g.addColorStop(k,color);
      c.fillStyle=g;c.fillRect(0,0,128,128);
    });
    const flare=quad(projector,.145,.145,{...transparent,map:flareMap});
    const corners=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]];
    function beam(locked,time) {
      const pulse=.84+.16*Math.sin(time*(locked?25:6));
      plate.position.set(aim.x,floor+.003,aim.z);
      plate.material.opacity=locked?1:.68;
      flare.position.copy(lens).addScaledVector(towardView.subVectors(view.position,lens).normalize(),.034);
      flare.quaternion.copy(view.quaternion);
      flare.scale.setScalar(pulse*(locked?1.14:.6));
      for(let i=0;i<4;i++){
        const a=i*2, b=a+8, from=corners[i], to=corners[(i+1)%4];
        rayVertices.setXYZ(a,lens.x+from[0]*.078,lens.y,lens.z+from[1]*.078);
        rayVertices.setXYZ(a+1,lens.x+to[0]*.078,lens.y,lens.z+to[1]*.078);
        rayVertices.setXYZ(b,aim.x+from[0],floor+.002,aim.z+from[1]);
        rayVertices.setXYZ(b+1,aim.x+to[0],floor+.002,aim.z+to[1]);
      }
      rayVertices.needsUpdate=true;
      rays.material.opacity=pulse*(locked?.88:.44);
    }
    const shadeMap=paint(128,128,c=>{
      const g=c.createRadialGradient(64,64,0,64,64,64);
      g.addColorStop(0,'#140e23ec');g.addColorStop(.72,'#140e23b0');g.addColorStop(1,'#140e2300');
      c.fillStyle=g;c.fillRect(0,0,128,128);
    });
    const shadow=quad(group,.46,.48,{map:shadeMap,...transparent});
    shadow.rotation.x=-pi/2;shadow.visible=false;
    const card=new T.Group(); group.add(card);
    mesh(card,new T.BoxGeometry(.265,.326,.003),{color:0xfff8e8});
    const print=quad(card,.265,.326,{},0,0,.0016);
    card.visible=false;
    const landing=V();
    function expose() {
      // Copy this rendered frame before WebGL discards the backbuffer. Never read back every tick.
      const map=paint(1040,1280,c=>{
        c.scale(2,2);
        c.imageSmoothingQuality='high';
        const side=Math.min(surface.width,surface.height)*.94;
        c.fillStyle='#fcf6ea';c.fillRect(0,0,520,640);
        c.drawImage(surface,(surface.width-side)/2,(surface.height-side)/2,side,side,22,22,476,476);
        c.fillStyle='#302738';c.font='italic 49px Georgia';c.fillText('Sylvia',36,574);
        c.strokeStyle='#8a7880';c.lineWidth=1.5;c.beginPath();c.moveTo(36,595);c.lineTo(482,595);c.stroke();
        c.fillStyle='#85405a';c.font='bold 20px monospace';c.fillText('NO. 03',398,568);
        for(let i=0;i<4;i++)round(c,395+i*22,521,17,10,2,['#bb7084','#dda858','#5cabad','#625e7b'][i]);
      });
      map.anisotropy=4;
      print.material.map?.dispose();
      print.material.map=map;print.material.needsUpdate=true;
      landing.set(cx+(feet.x<cx?.177:-.177),floor+.003,cz);
    }
    function keepProof(){
      // The first shutter records the actual framed portrait. Keep the rival
      // and her camera on the table until the sealing exposure.
      const side=Math.min(surface.width,surface.height)*.94;
      const ctx=preview.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(surface,(surface.width-side)/2,(surface.height-side)/2,side,side,0,0,512,512);
    }
    // One batch of light grains follows the dissolving character into the
    // moving emulsion. No render-target copies while the picture is falling.
    const grainCount=54;
    const grainTexture=paint(96,96,c=>{
      const glow=c.createRadialGradient(48,48,1,48,48,48);
      glow.addColorStop(0,'#ffffff');glow.addColorStop(.19,'#aafffcdb');
      glow.addColorStop(.46,'#64daffa0');glow.addColorStop(1,'#76baff00');
      c.fillStyle=glow;c.fillRect(0,0,96,96);
      c.fillStyle='#faffee';c.fill(new Path2D('M48 4 L53 43 82 48 53 53 48 92 43 53 14 48 43 43 Z'));
    });
    const strip=quadBatch(grainCount);
    const vertices=strip.attributes.position;
    const target=V(), right=V(), up=V();
    const grains=mesh(group,strip,{map:grainTexture,...transparent});
    grains.visible=false;
    const sealLevel=t=>mix(floor-.075,eye.y+.225,ease(t/.81));
    function seal(t){
      // Keep the portrait motion and the light at the same world-space height.
      burn.value=sealLevel(t);
      grains.visible=t<1.52;
      if(!grains.visible)return;
      card.localToWorld(target.set(0,.024,.006));
      right.copy(X).applyQuaternion(view.quaternion);
      up.copy(Y).applyQuaternion(view.quaternion);
      for(let i=0;i<grainCount;i++){
        const start=(i*31%grainCount)/grainCount*.77;
        const travel=clamp((t-start)/(.54+i%6*.038));
        const a=2*i*pi*.618, k=ease(travel), curve=Math.sin(pi*travel);
        const x=mix(bx+.21*Math.sin(a),target.x,k)+.105*curve*Math.cos(a+travel*3);
        const y=mix(sealLevel(start),target.y,k)+.095*curve*Math.sin(a);
        const z=mix(bz+.12,target.z+.009,k)+.075*curve;
        const r=(.011+i%4*.006)*curve;
        for(let c=0;c<4;c++){
          const u=c%2?r:-r, v=c<2?r:-r;
          vertices.setXYZ(2*i+c%2+(c<2?0:2*grainCount),
            x+right.x*u+up.x*v,y+right.y*u+up.y*v,z+right.z*u+up.z*v);
        }
      }
      vertices.needsUpdate=true;
    }

    function drop(t) {
      const k=clamp((t-.38)/1.24), glide=ease(k);
      // Drift towards the player as the emulsion develops. Keep the bottom edge off the table.
      const pitch=pi*.5*ease((k-.16)/.84);
      const bounce=t-1.62;
      const hop=bounce>0&&bounce<.27?.022*Math.sin(pi*bounce/.27)*Math.exp(-bounce*5):0;
      const size=mix(1.42,1,glide)*ease(t/.34);
      card.visible=shadow.visible=true;
      card.scale.setScalar(size);
      card.rotation.order='YXZ';
      card.rotation.set(-pitch, mix(-.18,.16,glide),.16*Math.sin(k*pi*2)+hop*1.8);
      const edge=.17*size*Math.cos(pitch);
      const y=landing.y+hop+edge+.27*(1-k*k)+.046*Math.sin(k*2*pi);
      card.position.set(mix(bx,landing.x,glide)+.08*Math.sin(2*pi*k),y,
        mix(bz+.32,landing.z,glide));
      shadow.position.set(card.position.x,floor+.0008,card.position.z);
      shadow.material.opacity=clamp(1-(y-floor)*3)*.75;
    }

    // Keep optical defocus below the timing dial, above the raw photo source.
    const lensBlur=document.createElement('div');
    lensBlur.id='duelLens';
    lensBlur.setAttribute('aria-hidden','true');
    const hud=document.createElement('div');
    hud.id='frameHud';
    hud.innerHTML=`
      <div class="exposure"><span class="slate">03 &nbsp; / &nbsp; 最终对决</span>
        <strong></strong><div class="meter"><i></i></div>
        <span class="faults" role="status"></span></div>
      <div class="proof" hidden><canvas width="512" height="512"></canvas><span>底片　01 / 02</span></div>
      <div class="focus" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div>
      <svg class="dial" viewBox="-120 -120 240 240" aria-hidden="true">
        <circle r="96" fill="none" stroke="#10182de0" stroke-width="12"/>
        <circle r="102" stroke="#fce6b7aa" stroke-width=".7"/>
        <circle r="90" stroke="#d6eaff88" stroke-width=".6"/>
        <circle r="96" pathLength="360" stroke-dasharray=".7 3.3" stroke="#e6ecfc95" stroke-width="3"/>
        <circle r="96" pathLength="360" stroke-dasharray=".8 29.2" stroke="#ffedc5" stroke-width="7"/>
        <circle class="zone" r="96" pathLength="360" stroke="#68ffdd" stroke-width="9"/>
        <g class="needle">
          <path d="M-5 -113 H5 L0 -104 Z M0 -88 L4 -82 H-4 Z" fill="#ffda85" stroke="#382436" stroke-width=".8"/>
          <path d="M0 -105 V-87" stroke="#291728" stroke-width="4.5"/>
          <path d="M0 -105 V-87" stroke="#fff1b1" stroke-width="2.6"/>
        </g>
      </svg>
      <div class="focusMarks" aria-label="调焦次数"><i></i><i></i><i></i></div>
      <div class="message" role="status"></div>
      <div class="controls"><button data-key="KeyA" aria-label="向左">◀</button><button data-key="KeyD" aria-label="向右">▶</button></div>
      <button class="snap" aria-label="快门"></button>
      <button class="again">再拍一次</button>
      <div class="blink"></div>`;
    document.body.append(lensBlur,hud);
    const title=hud.querySelector('strong'), meter=hud.querySelector('.meter i');
    const message=hud.querySelector('.message'), blink=hud.querySelector('.blink');
    let state='intro', clock=0, age=0, velocityX=0, velocityZ=0, flash=0;
    let wantsShot=false, framed=false, playing=false;
    let heroYaw=0, pose='Idle', touchX=null;
    const startCam=view.position.clone(),startLook=stage.look.clone(), aimPoint=V(),desired=V();
    const baseView=V(),baseLook=V(),photoView=V(),photoLook=V();
    const camera=V(), look=V(), screen=V(), endPosition=V();
    const duel=new DuelProgress();
    const seconds={intro:2.5,raise:.83,focus:Infinity,proof:2.25,reload:.72,
      develop:1.03,fall:2.68};
    const text={
      intro:['举起相机','等她的白框停住，再跑出去'],
      track:['镜头追踪','等白框锁定，准备闪避'],
      lock:['快跑出白框！','按 A / D 或方向键移出白框'],
      caught:['试印失败','被她拍进了底片。'],
      raise:['闪避成功','轮到你了，准备反拍'],
      focus:['对准她的脸','点击她的脸，或用方向键将她移入取景框'],
      proof:['底片已显影','她还在动……再拍一张，才能把她封进去。'],
      reload:['还有一张！','先别举起相机，躲开她的连拍'],
      lost:['试印失败','三次失焦，底片已曝光。'],
      develop:['定影成功',''],fall:['正在封印',''],end:['封印完成','暗黑希尔薇娅已被封入照片']
    };
    const touch=matchMedia('(pointer:coarse)').matches;
    if(touch){text.lock[1]='按住左右键移出白框';text.focus[1]='轻触她的脸，或拖动取景框瞄准';}
    const slate=hud.querySelector('.slate'), faults=hud.querySelector('.faults');
    const proof=hud.querySelector('.proof'), preview=proof.querySelector('canvas');
    const zone=hud.querySelector('.zone'), needle=hud.querySelector('.needle');
    const marks=[...hud.querySelectorAll('.focusMarks i')];
    const button=hud.querySelector('.snap');
    const tuneHint=touch?'指针进入青色区时，轻触屏幕':'指针进入青色区时，按空格或点击';
    let step='seek', angle=0, pause=0, aligned=0, swept=0;
    const canPress=()=>state==='focus'&&step==='tune'&&framed&&!pause;
    function progress(){
      // Each portrait focuses independently. A miss retains the achieved focus.
      lensBlur.dataset.focus=state==='focus' && step!=='seek'?String(duel.hits):'';
      const n=Math.min(duel.dodges+1,3);
      if(state==='focus'||state==='raise'){
        slate.textContent=duel.final?'反拍  02 / 02  ·  封印':'反拍  01 / 02  ·  显影';
      }else if(['track','lock','caught','reload'].includes(state)){
        slate.textContent='闪避  0'+n+' / 03';
      }else slate.textContent='03   /   最终对决';
      marks.forEach((dot,i)=>dot.classList.toggle('done',i<duel.hits));
      faults.textContent='调焦失误  '+duel.misses+' / '+MISS_LIMIT;
      faults.classList.toggle('danger',duel.misses>=MISS_LIMIT-1);
      proof.hidden=duel.shots!==1||!!duel.failure;
    }
    function setRound(){
      const r=duel.arc;
      zone.setAttribute('stroke-dasharray',r.span+' '+(360-r.span));
      zone.setAttribute('transform','rotate('+(r.center-r.span/2-90)+')');
      swept=0;
      angle=(r.center+360-r.lead)%360;
      needle.setAttribute('transform','rotate('+angle+')');
      hud.classList.remove('inZone');
      meter.style.transform='scaleX(1)';
      message.textContent=tuneHint;
    }
    function reportFocus() {
      if (parent !== window) parent.postMessage({type:'boss-focus',state,
        step:state==='focus'?step:'',final:duel.final,
        photo:storyMode && state==='end' ? exportPhoto(print.material.map?.image) : undefined},
        location.protocol.startsWith('http') ? location.origin : '*');
    }
    function setFocusStep(next){
      step=next; reportFocus(); age=0; aligned=0; pause=0; touchX=null; wantsShot=false;
      hud.dataset.step=step;
      hud.dataset.feedback='';
      button.setAttribute('aria-label',step==='tune'?'调焦':'快门');
      if(step==='seek'){
        hud.classList.remove('framed');
        title.textContent=text.focus[0];
        message.textContent=text.focus[1];
      } else if(step==='tune'){
        keys.clear();
        setRound();pause=duel.final?.30:.38;
        title.textContent='调焦  0 / 3';
        tone(980,1430,.15);
      } else {
        pause=.28;
        title.textContent='完全合焦';
        const action=duel.final?'封入照片':'拍下底片';
        message.textContent=touch?'轻触快门，'+action:'按空格或点快门，'+action;
        tone(1180,1970,.22);
      }
      progress();
    }
    function judge(success){
      const result=duel.judge(success);
      progress();
      if(result==='lost'){enter('lost');return}
      if(result==='ready'){setFocusStep('ready');return}
      hud.dataset.feedback=result;
      if(result==='good'){
        tone(550+duel.hits*185,780+duel.hits*230,.15,.065);
        title.textContent='调焦  '+duel.hits+' / 3';
        message.textContent='合焦成功，准备下一档';
        pause=.44;
      }else{
        tone(325,148,.19);
        message.textContent=duel.misses===2?'再失焦一次，试印就会失败':'错过亮区，重试这一档';
        pause=.78;
      }
    }
    function pressShutter(){
      if(state!=='focus'||pause>0||!framed)return;
      if(step==='ready'){wantsShot=true;return}
      // Use the last visible needle position even with a slow GPU.
      if(canPress())judge(duel.inZone(angle));
    }
    function focusTick(dt){
      if(step==='seek'){
        aligned=framed&&!touchX?aligned+dt:0;
        if(aligned>=.20)setFocusStep('tune');
        return;
      }
      if(pause>0){
        pause=Math.max(0,pause-dt);
        if(!pause&&step==='tune'&&hud.dataset.feedback){
          setRound();
          hud.dataset.feedback='';
        }
        return;
      }
      if(step==='tune'){
        const r=duel.arc;
        swept+=dt*360/r.lap;
        angle=(r.center-r.lead+360+swept)%360;
        needle.setAttribute('transform','rotate('+angle+')');
        hud.classList.toggle('inZone',duel.inZone(angle));
        const end=r.lead+r.span/2;
        meter.style.transform='scaleX('+clamp(1-swept/end)+')';
        // A missed pass consumes exactly one chance, just like an early press.
        if(swept>end)judge(false);
      }
    }

    function tone(pitch,end,duration,gain=.04) {
      const a=stage.audio.ensure(); if(!a)return;
      const node=a.createOscillator(), volume=a.createGain(), t=a.currentTime;
      node.type='triangle';node.frequency.setValueAtTime(pitch,t);node.frequency.exponentialRampToValueAtTime(end,t+duration);
      volume.gain.setValueAtTime(gain,t);volume.gain.exponentialRampToValueAtTime(.0001,t+duration);
      node.connect(volume);volume.connect(a.destination);node.start(t);node.stop(t+duration);
    }
    function shutter(){
      flash=.87;tone(1350,82,.078,.16);
      setTimeout(()=>tone(740,90,.106,.11),78);
    }
    function enter(next) {
      state=next; age=0; wantsShot=false; touchX=null; framed=false;
      if(next!=='focus'){
        velocityX=velocityZ=0;
        hud.classList.remove('framed','inZone');
        delete hud.dataset.step;
        delete hud.dataset.feedback;
      }
      hud.dataset.phase=next;
      title.textContent=text[next][0];message.textContent=text[next][1];
      progress();
      if(next==='track'&&duel.dodges===1){
        title.textContent='镜头加速';
        message.textContent='她要连拍两次，白框一停就跑';
      }
      if(next==='track'&&duel.dodges===2){
        title.textContent='最后一次追踪';
        message.textContent='这一张最快，白框一停就跑';
      }
      if(next==='raise'&&duel.final)message.textContent='调焦加速，把她封入照片！';
      if(next==='lock')tone(710,970,.15);
      if(next==='reload')tone(365,715,.19);
      if(next==='proof')tone(580,1040,.5);
      if(duel.failure){keys.clear();tone(490,115,.72)}
      if(next==='raise')tone(530,1170,.28);
      if(next==='focus'){setFocusStep('seek');tone(1400,1200,.08)}
      if(next!=='focus')reportFocus();
      if(next==='end')tone(660,1320,.58);
    }
    const axis=(a,b)=>Number(keys.has(a)||keys.has(b));
    function move(dt) {
      const dx=axis('KeyD','ArrowRight')-axis('KeyA','ArrowLeft');
      const dz=axis('KeyS','ArrowDown')-axis('KeyW','ArrowUp');
      const running=keys.has('ShiftLeft')||keys.has('ShiftRight');
      const speed=(running ? .9 : .62)/Math.max(1,Math.hypot(dx,dz));
      const k=1-Math.exp(-18*dt);
      velocityX=mix(velocityX,dx*speed,k);velocityZ=mix(velocityZ,dz*speed,k);
      const oldX=feet.x, oldZ=feet.z;
      feet.x=clamp(feet.x+velocityX*dt,cx-.427,cx+.427);
      feet.z=clamp(feet.z+velocityZ*dt,cz-.21,cz+.22);
      pose=Math.hypot(feet.x-oldX,feet.z-oldZ)>.045*dt?'Walk':'Idle';
    }
    // The reticle is fixed on screen. Map a click through the lens onto the boss's plane.
    function point(e) {
      const rect=surface.getBoundingClientRect();
      const ray=V(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height,.5)
        .unproject(view).sub(view.position);
      const v=view.position.clone().addScaledVector(ray,(eye.z-view.position.z)/ray.z);
      desired.set(clamp(v.x,eye.x-.37,eye.x+.37),clamp(v.y,eye.y-.21,eye.y+.21),eye.z);
    }
    function clearDuel(){
      duel.reset();
      hud.hidden=false;
      angle=aligned=pause=swept=flash=0;
      step='seek'; keys.clear();
      print.material.map?.dispose();
      print.material.map=null;
      print.material.needsUpdate=true;
      preview.getContext('2d').clearRect(0,0,512,512);
      card.visible=shadow.visible=false;
      boss.visible=bossCam.visible=true;
      burn.value=-1;grains.visible=false;
      feet.set(cx,floor,cz+.13);
      aim.copy(feet);
    }
    function restart(){
      const retry=!!duel.failure;
      clearDuel();
      heroYaw=pi;
      clock=0;
      startCam.copy(retry?baseView:view.position);
      startLook.copy(retry?baseLook:landing);
      enter('intro');window.focus();
    }
    // Reuse the chapter's torn-photo dialog. The offline version lives in
    // a separate origin, so pass a single crop instead of accessing its DOM.
    function failedPrint(){
      hud.hidden=true;
      keys.clear();
      if(window.parent===window){
        // The print scene can also be opened directly for local preview.
        const dialog=document.createElement('dialog');
        dialog.className='duelFailure';
        dialog.innerHTML='<h2>试印失败</h2><p></p><button autofocus>重新试印</button>';
        dialog.querySelector('p').textContent=text[state][1];
        dialog.oncancel=e=>e.preventDefault();
        dialog.querySelector('button').onclick=()=>{dialog.close();dialog.remove();restart()};
        document.body.append(dialog);
        dialog.showModal();
        return;
      }
      let photo=null;
      if(typeof OffscreenCanvas==='function'){
        const crop=new OffscreenCanvas(690,435);
        const ctx=crop.getContext('2d');
        const caught=state==='caught';
        const target=caught?feet.clone().add(V(0,.09,0)):eye.clone();
        target.project(view);
        const w=Math.min(surface.width,surface.height*(caught?.52:.92)), h=w*435/690;
        const x=clamp(surface.width*(1+target.x)/2-w*.33,0,surface.width-w);
        const y=clamp(surface.height*(1-target.y)/2-h*.5,0,surface.height-h);
        ctx.drawImage(surface,x,y,w,h,0,0,690,435);
        photo=crop.transferToImageBitmap();
      }
      parent.postMessage({type:'duel-failure',reason:duel.failure,photo},
        location.protocol.startsWith('http')?location.origin:'*',photo?[photo]:[]);
    }
    window.addEventListener('message',event=>{
      if(event.source===parent && event.data?.type==='duel-retry' && duel.failure)restart();
    });
    input={key(code){
      if(duel.failure){
        if(code==='Enter'||code==='NumpadEnter')document.querySelector('.duelFailure button')?.click();
        return;
      }
      if(code==='Space'||code==='KeyK'||code==='Enter')pressShutter();
      if(!storyMode && code==='KeyR'&&state==='end')restart();
    }};
    if(storyMode) hud.querySelector('.again').remove();
    else hud.querySelector('.again').onclick=restart;
    button.addEventListener('pointerdown',e=>{
      if(e.button===0){e.preventDefault();pressShutter()}
    });
    button.addEventListener('click',e=>{if(e.detail===0)pressShutter()});
    for(const button of hud.querySelectorAll('[data-key]')){
      const key=button.dataset.key;
      button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);keys.add(key)};
      button.onlostpointercapture=()=>keys.delete(key);
      button.onpointerup=button.onpointercancel=()=>keys.delete(key);
    }
    surface.addEventListener('pointerdown',e=>{
      e.stopImmediatePropagation();
      if(state!=='focus'||e.button!==0)return;
      if(step!=='seek'){pressShutter();return}
      surface.setPointerCapture(e.pointerId);
      touchX=[e.clientX,e.clientY];point(e);
    },true);
    surface.addEventListener('pointermove',e=>{
      if(!touchX||state!=='focus'||step!=='seek')return;
      const dx=e.clientX-touchX[0],dy=e.clientY-touchX[1];
      if(Math.abs(dx)+Math.abs(dy)>3)touchX[2]=true;
      if(touchX[2]){
        desired.x=clamp(desired.x-dx*.001,eye.x-.37,eye.x+.37);
        desired.y=clamp(desired.y+dy*.001,eye.y-.21,eye.y+.21);
        touchX[0]=e.clientX;touchX[1]=e.clientY;
      }
    });
    surface.addEventListener('pointerup',()=>{
      touchX=null;
    });
    surface.addEventListener('pointercancel',()=>touchX=null);

    function direct(pos,look,fov) {
      view.up.set(0,1,0); view.position.copy(pos); view.fov=fov;
      view.lookAt(look); view.updateProjectionMatrix(); view.updateMatrixWorld();
    }
    function frame(dt) {
      if(duel.failure){
        // Render the held pose once for input-triggered misses, which can
        // happen between two frames after WebGL has cleared the backbuffer.
        if(!hud.hidden){stage.render(clock);failedPrint()}
        return;
      }
      if(!playing){
        startCam.copy(view.position);startLook.copy(stage.look);
        stage.ring.visible=false; hud.hidden=false;
        enter('intro');playing=true;
      }
      clock+=dt; age+=dt; flash=Math.max(0,flash-3.6*dt);
      const combat=state==='lock'||state==='track';
      const limit=combat?duel.shutter[state]:(seconds[state]??1);
      const k=clamp(age/limit);
      const ratio=view.aspect;
      // Keep square exposures identical across portrait and landscape screens.
      const square=Math.min(1,ratio);
      const portrait=ease((1-ratio)/.52);
      const wideFov=clamp(45+Math.max(0,1.36-ratio)*41,45,84);
      const focusFov=360/pi*Math.atan(Math.tan(15.5*pi/180)/square);
      const ready=state==='intro'?ease((k-.19)*1.8):1;
      const counter=state==='raise'||state==='focus';
      pose='Idle';
      if(combat)move(dt);
      if (state==='track'||state==='intro'||state==='reload'||state==='proof') {
        // Keep the aim nearer to a player at the edge so they can run inward.
        const x=clamp(feet.x,cx-.38,cx+.38), z=clamp(feet.z,cz-.147,cz+.171);
        const d=Math.hypot(x-aim.x,z-aim.z);
        // Scale the lens with the shorter track so it can still cover the table.
        const lensDt=dt*shutters[0].track/duel.shutter.track;
        const follow=state==='intro'?1:state==='track'
          ? Math.min(1-Math.exp(-lensDt*3.8),.34*lensDt/Math.max(.0001,d))
          : 1-Math.exp(-dt*4.2);
        aim.x=mix(aim.x,x,follow);
        aim.z=mix(aim.z,z,follow);
      }
      const printing=state==='fall'||state==='end';
      let lift=state==='focus'||state==='develop'||printing?0:ready;
      if(state==='raise')lift=1-ease(k*1.75);
      if(state==='proof')lift=ease((k-.36)/.64);
      if(state==='reload')lift=1-.42*Math.sin(pi*k);
      boss.visible=!(state==='end'||(state==='fall'&&age>.82));
      bossCam.visible=boss.visible&&(!printing||age<.19);
      if(boss.visible)poseBoss(clock,lift);

      const aimYaw=pi+Math.atan2(feet.x-bx,feet.z-bz);
      const turn=state==='intro'?ease((k-.21)*2):1;
      heroYaw=mix(.08,aimYaw,turn);
      if(printing){
        const targetYaw=Math.atan2(landing.x-feet.x,landing.z-feet.z);
        const angle=targetYaw-heroYaw;
        heroYaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*(state==='end'?1:ease((age-.57)/1.08));
      }
      player.position.copy(feet);player.rotation.set(0,heroYaw,0);
      stage.shadow.position.set(feet.x,floor+.002,feet.z);
      stage.animate(pose);stage.mixer.update(dt);stage.hair(dt,clock,pose);
      const backing=state==='proof';
      player.visible=heroCam.visible=stage.shadow.visible=state!=='focus'&&
        !(state==='raise'&&k>.62)&&!(state==='develop'&&k<.35)&&!(backing&&k<.28);
      // Keep animation time and hair physics continuous, but skip invisible
      // hand solves. The renderer updates the full skeleton after the grips.
      if(player.visible){
        const heroLift=state==='raise'?mix(.6,1,ease(k*2)):
          state==='develop'?mix(1,.16,ease(k)):backing?mix(1,.6,ease(k*1.6)):printing?.16:ready*.6;
        poseHero(clock,heroLift);
      }

      // Establish both actors and the entire walkable paper before starting the first warning.
      baseView.set(cx+.13*(1-portrait),1.675,8.705+.1*portrait);
      baseLook.set(cx+.06*(1-portrait),1.045,7.16);
      camera.copy(baseView);look.copy(baseLook);
      let fov=wideFov;
      if(state==='intro'){
        const q=ease((k-.08)/.89);
        camera.lerpVectors(startCam,baseView,q);
        look.lerpVectors(startLook,baseLook,q);
        fov=mix(42,wideFov,q);
      }
      if(counter){
        photoView.set(feet.x,feet.y+.135,feet.z-.08);
        const sign=feet.x<cx?-1:1;
        if(state==='raise'){
          desired.copy(eye);desired.x+=sign*.145*clamp(ratio,1,1.3); desired.y-=.045;
          aimPoint.copy(desired);
        } else {
          if(step==='seek'){
            const h=axis('KeyD','ArrowRight')-axis('KeyA','ArrowLeft');
            const v=axis('KeyW','ArrowUp')-axis('KeyS','ArrowDown');
            desired.x=clamp(desired.x+h*.37*dt,eye.x-.37,eye.x+.37);
            desired.y=clamp(desired.y+v*.37*dt,eye.y-.21,eye.y+.21);
          } else {
            // Hold the acquired portrait steady while the player operates the focus ring.
            desired.copy(eye);
          }
          aimPoint.lerp(desired,1-Math.exp(-dt*(step==='seek'?24:10)));
        }
        photoLook.copy(aimPoint);
        let v=state==='raise'?ease(k):1;
        camera.lerp(photoView,v);look.lerp(photoLook,v);fov=mix(wideFov,focusFov,v);
      }
      if(backing||state==='develop'){
        const v=ease(k*(backing?1.62:1));
        camera.lerpVectors(photoView,baseView,v);
        look.lerpVectors(photoLook,baseLook,v);fov=mix(focusFov,wideFov,v);
      }
      if(printing){
        const elapsed=state==='end'?seconds.fall:age;
        drop(elapsed);
        const v=ease((elapsed-.58)/1.86);
        const x=mix(landing.x,feet.x,.414);
        camera.lerp(endPosition.set(x+.028,1.61,cz+.635),v);
        look.lerp(endPosition.set(x,floor+.015,cz+.015),v);
        const halfSpan=Math.max(.35,(Math.abs(landing.x-feet.x)+.38)/2);
        const finishFov=360/pi*Math.atan(Math.max(.335,halfSpan/(.915*ratio)));
        fov=mix(wideFov,finishFov,v);
      }
      direct(camera,look,fov);
      if(printing)seal(state==='end'?seconds.fall:age);
      projector.visible=combat;
      if(combat)beam(state==='lock',clock);
      if(state==='focus'){
        screen.copy(eye).project(view);
        framed=screen.z<1&&Math.abs(screen.x)*ratio<.24*square&&Math.abs(screen.y)<.20*square;
        hud.classList.toggle('framed',framed);
        focusTick(dt);
      }

      stage.render(clock);
      if(state!=='focus')meter.style.transform='scaleX('+(1-k)+')';
      if(state==='focus'&&step==='ready'&&framed&&wantsShot){
        const result=duel.expose();
        if(result){
          shutter();
          if(result==='proof')keepProof();
          else expose();
          enter(result);
        }
      } else if(age>=limit) {
        switch(state){
          case 'intro':case 'proof':case 'reload':enter('track');break;
          case 'track':enter('lock');break;
          case 'lock':{
            const hit=Math.abs(feet.x-aim.x)<=hw && Math.abs(feet.z-aim.z)<=hd;
            shutter();enter(duel.avoid(hit));break;
          }
          case 'raise':keys.clear();enter('focus');break;
          case 'develop':tone(170,880,.6);enter('fall');break;
          case 'fall':enter('end');break;
        }
      }
      blink.style.opacity=String(flash);
    }
    // The kit predates the room renderer's per-object frustum API. All duel props
    // are inside our fixed stage. The articulated meshes have no static bounds.
    group.traverse(o=>{
      if (!o.isMesh) return;
      o.frustumCulled=false;
      o.matrixWorld=view.matrixWorld.clone().copy(o.matrixWorld);
    });
    poseBoss(0,0);heroCam.visible=false;projector.visible=false;hud.hidden=true;
    window.addEventListener('pagehide',()=>avatar.dispose(),{once:true});
    window.cameraDuel={status:()=>({state,age,framed,
      dodges:duel.dodges,shots:duel.shots,misses:duel.misses,
      proof:!proof.hidden,focusStep:state==='focus'?step:null,focusHits:duel.hits,
      needle:angle,arc:step==='tune'&&state==='focus'?{...duel.arc}:null,
      canPress:canPress(),canTune:canPress()&&duel.inZone(angle),
      hero:feet.toArray(),aim:aim.toArray(),eye:eye.clone().project(view).toArray(),
      card:card.visible?card.position.toArray():null,boss:boss.visible,photo:!!print.material.map})};
    return {frame,get failed(){return !!duel.failure}};
  };
})();
