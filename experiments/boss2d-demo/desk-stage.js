// The model, its WhiteTide shader and Three.js are bundled together for file:// use.
(() => {
  'use strict';
  const deskY = 0.74, paperY = deskY + 0.002, photoW = 0.385, photoH = photoW * 9 / 16;
  const paperX = -0.127, paperZ = 0.242;
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t));

  window.createSylviaDesk = async function (canvas, paper, room) {
    const T = window.SylviaKit;
    const vec = (x, y, z) => new T.Vector3(x, y, z);
    const quat = () => new T.Quaternion();
    const X = vec(1, 0, 0), Y = vec(0, 1, 0), Z = vec(0, 0, 1);
    const webgl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    const cam = new T.PerspectiveCamera(33, 16 / 9, 0.012, 5);
    const world = new T.Scene();
    const avatar = await T.load();
    avatar.setQuality(0);
    const actor = avatar.root;
    world.add(actor);
    // Keep the skin just below the glove lining when the thumbs are spread.
    const skin = avatar.parts.find(mesh => mesh.name === 'Skin');
    if (skin) {
      const {position, normal, skinIndex} = skin.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const joint = skin.skeleton.bones[skinIndex.getX(i)];
        if (!/^(Hand|Thumb1|Forearm)[LR]$/.test(joint.name)) continue;
        const inset = joint.name.startsWith('Thumb') ? .0025 : .0016;
        position.setXYZ(i, position.getX(i)-inset*normal.getX(i),
          position.getY(i)-inset*normal.getY(i), position.getZ(i)-inset*normal.getZ(i));
      }
      position.needsUpdate = true;
    }
    const light = avatar.uniforms;
    light.bossDark.value = 0.63;
    light.bossReveal.value = 0.36;
    light.bossGlitch.value = 0.32;
    light.rim.value = 0.64;
    light.power.value = 1.13;
    light.lightDir.value.set(-.47,.21,.88);
    light.sun.value.set(1.23, 1.09, 1.12);

    function texture(canvas) {
      const tex = new T.CanvasTexture(canvas);
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }
    function paint(w, h, draw) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      return texture(c);
    }
    function plane(x, y, z, w, h, style) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial(style));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      world.add(m);
      return m;
    }
    world.background = paint(1280, 720, (c,w,h) => {
      c.fillStyle = '#221729'; c.fillRect(0,0,w,h);
      if (room) {
        c.filter = 'blur(4px)';
        c.drawImage(room, -48, -58, w + 96, h * 2.4);
        c.filter = 'none';
        c.fillStyle = 'rgba(35,13,41,0.56)'; c.fillRect(0,0,w,h);
      }
    });

    // Bake wood grain, lamp spill and occlusion once. No per-frame shadow maps.
    const wood = paint(1536, 768, (c,w,h) => {
      const g = c.createRadialGradient(w*.78, h*.16, 25, w*.74, h*.17, w*.64);
      g.addColorStop(0, '#b57850'); g.addColorStop(.48, '#72443b'); g.addColorStop(1, '#301e2a');
      c.fillStyle = g; c.fillRect(0,0,w,h);
      let seed = 31;
      const next = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
      for (let i = 0; i < 4700; i++) {
        const x = next()*w, y = next()*h;
        c.strokeStyle = i%2 ? '#ffca8e14' : '#210d251f';
        c.lineWidth = 0.3 + next() * 1.5;
        c.beginPath(); c.moveTo(x,y);
        c.quadraticCurveTo(x+90,y+next()*7-3,x+next()*380,y+next()*3-1.5); c.stroke();
      }
      for (let j=1; j<6; j++) {
        c.fillStyle = '#210f1c99'; c.fillRect(0,h*j/6,w,2);
        c.fillStyle = '#ffdaab55'; c.fillRect(0,h*j/6+2,w,1);
      }
    });
    plane(0,deskY,.56,2, .96,{map:wood});
    const shade = paint(128,128,c => {
      const g = c.createRadialGradient(64,64,0,64,64,64);
      g.addColorStop(0,'rgba(22,6,28,.88)'); g.addColorStop(.65,'rgba(22,6,28,.36)'); g.addColorStop(1,'rgba(22,6,28,0)');
      c.fillStyle=g; c.fillRect(0,0,128,128);
    });
    const shadow = (x,z,w,h) => plane(x,deskY+.0003,z,w,h,{ map:shade, transparent:true, depthWrite:false });
    shadow(0,.11,.68,.34);
    shadow(paperX,.25,.71,.42);
    const support = shadow(.126,.234,.16,.2);
    support.position.y = paperY + .0001;
    const palmShade = shadow(0,0,.126,.19);
    palmShade.position.y = paperY + .0002;
    // Reverse the dark exposure at the end of Windclock. The same violet
    // photo stays under the hand until the successful third impression.
    const backing = paint(1536,960,(c,w,h) => {
      c.fillStyle = '#24182e'; c.fillRect(0,0,w,h);
      c.strokeStyle = '#b38eae'; c.lineWidth = 3; c.strokeRect(5,5,w-10,h-10);
      c.strokeStyle = '#ffd59f'; c.lineWidth = 1.6;
      c.strokeRect(26,26,w-52,841);
      c.textAlign = 'center'; c.fillStyle = '#edd0ab';
      c.font = 'bold 39px "Songti SC", serif'; c.fillText('03   ·   暗 黑 覆 写',w/2,926);
      for (const dir of [-1,1]) {
        c.save(); c.translate(w/2+dir*174,912); c.scale(dir,1);
        c.fillRect(0,-1,493,2);
        c.translate(508,0); c.rotate(Math.PI/4); c.fillRect(-7,-7,14,14);
        c.restore();
      }
    });
    plane(paperX,paperY-.0005,paperZ+.009,photoW+.021,photoH+.039,{map:backing});
    const live = texture(paper);
    live.generateMipmaps = false; live.minFilter = T.LinearFilter;
    plane(paperX,paperY,paperZ,photoW,photoH,{map:live});
    if (room) {
      const memory = paint(280,220,(c,w,h) => {
        c.fillStyle='#ede1cc'; c.fillRect(0,0,w,h);
        c.drawImage(room,10,10,w-20,h-44);
        c.fillStyle='#43254055'; c.fillRect(10,10,w-20,h-44);
      });
      for (const [x,z,angle] of [[.356,.346,.28],[.32,.182,-.22],[-.51,.22,.23],[-.408,.419,-.13]]) {
        plane(x,deskY+.0006+z*.001,z,.214,.168,{map:memory}).rotation.z=angle;
      }
    }

    const bones = {}, rest = {};
    actor.traverse(b => {
      if (!b.isBone) return;
      bones[b.name] = b;
      rest[b.name] = b.quaternion.clone();
    });
    const pos = b => b.getWorldPosition(vec());
    function offset(name, pitch, yaw=0, roll=0) {
      const b = bones[name];
      b.quaternion.copy(rest[name]);
      b.rotateX(pitch); b.rotateY(yaw); b.rotateZ(roll);
    }
    function orient(b, rotation) {
      b.quaternion.copy(b.parent.getWorldQuaternion(quat()).invert()).multiply(rotation);
    }
    const palmDown = quat().setFromRotationMatrix(new T.Matrix4().makeBasis(vec(-1,0,0), Z, Y));
    function reach(side, wrist, handQ, pole) {
      const upper = bones['UpperArm'+side], lower = bones['Forearm'+side], hand = bones['Hand'+side];
      const arm = lower.position.length(), fore = hand.position.length();
      const shoulder = pos(upper);
      const axis = wrist.clone().sub(shoulder);
      const d = Math.max(.035, Math.min(arm + fore - .0001, axis.length()));
      axis.normalize();
      const along = (arm*arm - fore*fore + d*d)/(2*d);
      const bend = Math.sqrt(Math.max(0,arm*arm - along*along));
      const elbow = shoulder.clone().addScaledVector(axis,along)
        .addScaledVector(pole.projectOnPlane(axis).normalize(), bend);
      const u = elbow.clone().sub(shoulder).normalize();
      const f = shoulder.clone().addScaledVector(axis,d).sub(elbow).normalize();
      const base = upper.parent.getWorldQuaternion(quat()).multiply(rest[upper.name]);
      const swing = quat().setFromUnitVectors(Y.clone().applyQuaternion(base),u);
      orient(upper, swing.multiply(base));
      const wristDir = Y.clone().applyQuaternion(handQ);
      const foreQ = quat().setFromUnitVectors(wristDir, f).multiply(handQ);
      orient(lower,foreQ);
      orient(hand,handQ);
    }

    // All targets are in metres. Keep the palm over the same point of the
    // playable photograph regardless of camera movement or viewport size.
    function animate(sim,pan) {
      const t = sim.time, h = sim.palmHeight;
      const rise = ease(h/.78);
      const retreat = sim.palmStage === 'dodged' ? ease(1-sim.palmTimer/.79) : 0;
      const reachIn = sim.palmStage === 'idle' ? ease((1-h)/.22) : 1;
      const ready = ease((pan-.12)/.8) * (.53 + .47*reachIn) * (1-retreat);
      const press = 1 - ease(h/.6);
      const targetX = paperX + photoW*(sim.palmTargetX/1440-.5);
      const z = paperZ + photoH*(536/810-.5);
      const side = targetX-paperX;
      actor.position.x = side * .26;
      const back = -.095 * (1-ease(pan*2.3));
      actor.position.z = back;
      offset('Spine',.24 + .09*press, -.1, -.03);
      offset('Chest',.19 + .13*press + .01*Math.sin(t*2.4), -.07, -.06);
      offset('Head',-.32 - .10*press, -.07 + side, .04);
      offset('Neck',-.20, .04, .04);
      offset('Hair1L',.05*Math.sin(t*2) + .07*press);
      offset('Hair1R',.05*Math.sin(t*2+.5) + .07*press);
      // Her left palm braces on clear wood beside the photograph. Move it
      // forward as the camera pulls out so the hand stays inside the shot.
      const brace = ease((pan-.09)/.52);
      const leftX = mix(.062,.126,brace);
      const leftZ = mix(.097,.162,brace) + back;
      support.position.set(leftX,deskY+.0005,leftZ+.063);
      const leftQ = quat().setFromAxisAngle(Y,.11).multiply(palmDown)
        .multiply(quat().setFromAxisAngle(X,-.14))
        .multiply(quat().setFromAxisAngle(Y,.23));
      reach('L',vec(leftX,deskY+.021,leftZ),leftQ,vec(1,-.41,-.6));
      offset('Thumb1L',.625,-.03);
      const blink = Math.max(0, 1 - Math.abs((t%3.3)-.23)/.075);
      avatar.face({serious:.64,lookZ:-.65,lookX:-.17+side,blinkR:blink,blinkL:blink});
      light.bossTime.value = t;

      const yaw = -.145 + 1.45*side;
      const handQ = quat().setFromAxisAngle(Y,yaw).multiply(palmDown)
        .multiply(quat().setFromAxisAngle(X,-.14 - .14*rise))
        .multiply(quat().setFromAxisAngle(Y,-.23));
      const centre = vec(.003,.064,.002).applyQuaternion(handQ);
      const wrist = vec(mix(-.258, targetX, ready),paperY+.012+.194*h*(.42+.58*ready),mix(.169+back,z,ready)).sub(centre);
      reach('R', wrist, handQ, vec(-1,-.27,-.5));
      for (const digit of ['Index','Middle','Ring','Little']) {
        const flatten = {Index:-.19,Middle:-.14,Ring:-.04,Little:.065}[digit];
        offset(digit+'1L',flatten);
        offset(digit+'1R',mix(flatten,-.08,rise));
        offset(digit+'2R',-.26*rise);
        offset(digit+'3R',-.12*rise);
      }
      offset('Thumb1R',mix(.62,.32,rise),.03);
      palmShade.position.x = targetX;
      palmShade.position.z = z;
      palmShade.rotation.z = yaw;
      palmShade.material.opacity = .78*(1-rise)*ready;
      actor.updateMatrixWorld(true);
    }

    let scale = 1, slowFrames = 0;
    function draw(sim, width, height, dt) {
      if (dt>.036 && ++slowFrames>=10) {scale=Math.max(.76,scale*.9); slowFrames=0;}
      if (dt<.027) slowFrames=0;
      const ratio = width/height;
      const factor = Math.min(window.devicePixelRatio || 1, Math.sqrt(1920*1080/(width*height))) * scale;
      const w=Math.round(width*factor), h=Math.round(height*factor);
      if (canvas.width!==w || canvas.height!==h) webgl.setSize(w,h,false);
      const pan = ease(sim.deskPan * sim.camera3D);
      animate(sim,pan);
      cam.aspect = ratio;
      const fov = 36.3 + 6 * ease((1.53-ratio)*2);
      cam.fov = fov;
      const d = Math.max(photoH, photoW/ratio) / (2*Math.tan(fov*Math.PI/360));
      const distance = Math.max(1,1.14/ratio);
      // Lift first, then tilt. Without this arc the close edge of the live
      // paper sweeps across the bottom of the frame during the pullback.
      const lift = Math.sin(pan*Math.PI) * .125;
      cam.position.set(mix(paperX,-.09,pan),mix(paperY+d,.877+.493*distance,pan)+lift,mix(paperZ+.0001,.124+.897*distance,pan));
      cam.lookAt(mix(paperX,-.067,pan),mix(paperY,.877,pan),mix(paperZ,.124,pan));
      if (sim.shake>0) {
        cam.position.y += .005*sim.shake*Math.sin(61*sim.time);
        cam.position.x += .004*sim.shake*Math.cos(53*sim.time);
      }
      cam.updateProjectionMatrix();
      live.needsUpdate = true;
      webgl.render(world,cam);
    }
    function dispose() {
      avatar.dispose();
      world.remove(actor);
      world.traverse(b=>{if(b.isMesh){b.geometry.dispose(); b.material.map?.dispose(); b.material.dispose();}});
      world.background.dispose();
      // Replays reuse the same canvas. The last paper upload flips Y, which
      // WebGL forbids when the next renderer allocates its 3D textures.
      const gl = webgl.getContext();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      webgl.resetState();
      webgl.dispose();
    }
    return { draw, dispose };
  };
})();
