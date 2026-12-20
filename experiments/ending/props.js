const tableY=.846;
function printShop(){
 let lamp=grp(home,-1.94,desk,-.4);
 disc(lamp,0,.03,0,.264,.06,navy,.244);disc(lamp,0,.063,0,.23,.012,brass);
 path(lamp,[[0,.06,0],[0,.66,0],[.18,.85,0],[.36,.83,0]],.019,brass);
 disc(lamp,.36,.74,0,.208,.224,0x185f65,.105);disc(lamp,.36,.634,0,.203,.015,amber);
 ball(lamp,.36,.612,0,.047,amber);glow(lamp,.36,.57,0,.72,0xffb356,.64);
 for(let i=0;i<23;i++){
 let x=-3.07+rnd()*1.07,z=-.92+rnd()*1.58;paper(x,desk+.0006*i,z,.275,.21,rnd()-.5,deskMap)}
 
 for(let i=0;i<4;i++)paper(-1.54+i*.36,.843+i*.0004,.706,.29,.21,rnd()-.5,deskMap)
 // Keep the two textures extracted from a completed duel unchanged and flat.
 const stills=[deskMap,corridorMap,...[0,1,2,3].map(j=>canvas(420,278,(g,w,h)=>{
 const bg=g.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,['#262340','#4c2e4e','#0b2349','#152938'][j]);
 bg.addColorStop(1,['#715382','#ffc578','#737cae','#669ba3'][j]);
 g.fillStyle=bg;g.fillRect(0,0,w,h);
 g.fillStyle='#f9ce8e';g.beginPath();g.arc(275-j*37,75,24,0,tau);g.fill();
 for(let i=0;i<30;i++)g.fillRect(rnd()*w,rnd()*135,2,2);
 for(let k=0;k<3;k++){
 g.fillStyle=['#28244164','#23213d9a','#111229'][k];g.beginPath();g.moveTo(0,h);
 for(let n=0;n<=10;n++)g.lineTo(n*42,95+rnd()*110+k*28);
 g.lineTo(w,h);g.fill()}
 if(j%2)for(let i=0;i<11;i++){
 const y=37+25*sin(i*PI*.1);g.fillStyle='#543747';g.fillRect(i*41,0,2,y);g.fillStyle='#ffce7f';g.fillRect(i*41-4,y,10,7)}
 }))];
 for(let i=0;i<7;i++)paper(-1.84+i*.31,.843+i*.0003,-.87,.254,.189,rnd()*.62-.31,stills[(i+2)%6])
 for(let j=0;j<4;j++)for(let i=0;i<6;i++){
  let ix=j*6+i;
  const s=paper(-1.86+i*.38+.11*rnd(),.841+ix*.000094,-.57+j*.29+.072*rnd(),.41,.307,rnd()*1.2-.6,stills[(ix*7+j*3)%6]);
  s.material.color.set(0x9fa8ce);
 }
 const frame02=grp(home,-.848,.844,.032);
 box(frame02,0,0,0,1.032,.002,.65,bright(0xbbcce2));
 sheet(frame02,0,.00128,-.021,.968,.5445,corridorMap,true);
 sheet(frame02,0,.0013,.286,.948,.063,canvas(1470,98,(g,w,h)=>{
 g.fillStyle='#bbcce2';g.fillRect(0,0,w,h);g.fillStyle='#2f4961';g.font='55px KaiTi';g.fillText('金 叶 回 廊',18,66);
 g.textAlign='right';g.font='bold 36px Microsoft YaHei';g.fillText('02  ·  相纸原地升维',1458,65);
 }),true);
 photo03=grp(world,-1.058,.848,.018);photo03.rotation.y=.16;
 ao(photo03,0,-.0023,.003,.42,.5,.85);
 box(photo03,0,-.001,0,.265,.0019,.326,bright(0xe3d8c0));
 sheet(photo03,0,0,0,.265,.326,portraitMap,true);
 const border=new T.MeshBasicMaterial({color:0x3498bb,opacity:.7,transparent:true,blending:T.NormalBlending,depthWrite:false});
 readBar=box(photo03,0,.0019,.136,.245,.0006,.0009,border);
 for(let i=0;i<4;i++){
 let m=glow(photo03,(403+22.2*i-260)*.265/520,.0029,.105,.021,[0xff6b95,0xffc349,0x36faff,0x8fbeff][i],0);
 markers.push(m)
 }
 let knob=grp(home,-2.62,.84,-.75);
 disc(knob,0,.083,0,.082,.166,0x587d8c);for(let i=0;i<12;i++){let x=rnd()*.09-.045;disc(knob,x,.17,rnd()*.09-.045,.009,.18+rnd()*.18,[gold,0xd75c4b,teal,0x864593][i%4]).rotation.z=x*5}
 cup=grp(home,-.19,.84,.74);disc(cup,0,.066,0,.057,.132,ivory,.066);disc(cup,0,.134,0,.061,.001,0x422431);
 ring(cup,0,.134,0,.065,.003,brass);ring(cup,-.066,.068,0,.036,.009,ivory,false);
 for(let y of [.022,.036])ring(cup,0,y,0,.059,.002,teal);
 ao(home,-.19,.843,.74,.33,.27);
 ao(home,.627,.844,.72,.68,.245);
 ao(home,-1.93,.844,-.408,.91,.82);
 for(let j=0;j<3;j++){let t=grp(home,.25+.084*j,.854,-.52+.14*j);t.rotation.y=.42+j*.16;let pen=disc(t,0,0,0,.008,.29,[0xe7b781,0x6086bc,0xa66477][j]);pen.rotation.z=PI/2;disc(t,.157,0,0,.008,.024,ivory,.001).rotation.z=-PI/2;ao(home,t.position.x,.844,t.position.z,.34,.09,.5)}
 
 let c=grp(home,.628,desk,-.02);c.position.z=.763;
 box(c,0,.076,0,.34,.15,.093,0x8c5354,.019);
 clockFace=sheet(c,0,.077,.048,.31,.122,clockTexture(false));clockFace.userData.after=clockTexture(true);
 for(let i=0;i<2;i++)disc(c,i*.18-.09,.157,0,.016,.012,brass);
 let img=canvas(450,450,(g,w,h)=>{g.drawImage(deskMap.image,0,0,450,450);g.fillStyle='#37204099';g.fillRect(0,0,450,450);g.fillStyle='#ffe9bf';g.font='bold 60px Georgia';g.fillText('01',18,69);g.strokeStyle='#ffd98c';g.lineWidth=4;g.strokeRect(148,85,155,289)});
 let card=paper(.003,.844,.719,.217,.29,.18,img);
 const shot=canvas(450,450,(g,w,h)=>{
 g.fillStyle='#5b445e';g.fillRect(0,0,w,h);g.drawImage(skyTex().image,392,98,910,624,0,0,w,277);
 for(let x of [0,113,300,435]){g.fillStyle='#271e3e';g.fillRect(x,0,9,300)}
 g.fillStyle='#b27357';g.fillRect(0,301,450,149);g.fillStyle='#f6d6a2';g.fillRect(13,332,200,65);g.fillRect(291,361,156,56);
 g.fillStyle='#fff8e1';g.font='bold 65px Georgia';g.fillText('01',18,72)
 });
 card.userData.after=shot;polaroid=card;
 // instant camera, optical axis +Z
 shutter=grp(world,-.66,.926,.156);shutter.scale.setScalar(.193);
 box(shutter,0,0,0,.204,.146,.103,ivory,.021);
 box(shutter,0,-.039,.002,.208,.065,.109,0xf9ebd4,.014);
 box(shutter,0,.05,-.018,.192,.079,.079,0x87c5c5,.014);
 box(shutter,-.047,.061,.025,.072,.035,.012,navy,.004);
 box(shutter,-.047,.061,.032,.058,.024,.004,amber,.004);
 box(shutter,.072,.06,.024,.034,.024,.017,navy,.003);
 box(shutter,0,.09,-.018,.145,.006,.01,dark);
 disc(shutter,-.073,.081,.01,.012,.019,0xed6e44);
 for(let [r,z,m] of [[.055,.053,brass],[.049,.069,navy],[.042,.079,brass],[.039,.082,dark],[.026,.085,0x165179]])disc(shutter,.01,-.006,z,r,.014,m).rotation.x=PI/2;
 ball(shutter,.019,.006,.094,.006,ice);ball(shutter,-.068,-.018,.064,.014,0xff7545);
 glass=ball(shutter,.076,.014,.054,.006,pink);lensGlow=glow(shutter,.01,-.006,.096,.343,0x9cfdff,0);
 tinyAO=ao(world,-.666,.84568,.155,.095,.075,.72);
 
 for(let i=0;i<8;i++){
 let x=1.1+.055*i,y=.84-.032*(i+1);
 box(home,x+.0275,y-.022,.16,.058,.044,.328,ivory,.004);
 box(home,x+.051,y-.002,.16,.009,.006,.328,ice)
 }
 for(let z of [.03,.29]){path(home,[[1.07,.795,z],[1.31,.653,z],[1.57,.49,z]],.016,navy)}
 for(let i=0;i<8;i++){
 let w=1.02-i*.073,x=1.76-i*.033,y=.018+i*.071;
 book(home,x,y,.16,w,.071,.59-i*.022,i)
 }
 for(let i=0;i<7;i++)book(home,-2.45,.846+.06*i,.34,.54,.06,.39,i)
 // parallel insulated cable run
 for(let i=-4;i<=4;i++)path(home,[[1.773,.544,.16+i*.033],[1.896,.528,.16+i*.033],[2.84,.061,.16+i*.033],[3.05,.035,.16+i*.033],[3.68,.035,-.1+i*.033]],.019,i===-4||i===4?brass:i%2?0x645e79:0x393556)
 for(let x=1.95;x<2.89;x+=.163){let e=box(home,x,.517-(x-1.95)*.492,.16,.035,.01,.295,ice);e.rotation.z=-.46}
 box(home,3.47,.059,.16,.49,.11,.32,navy,.02);
 box(home,3.47,.119,.16,.49,.012,.32,brass,.005);
 for(let i=0;i<3;i++)box(home,3.08+i*.1,.031+i*.024,.16,.106,.042,.34,ivory,.008);
 merge(home)
}
function paper(x,y,z,w,h,angle,img){
 let p=grp(home,x,y,z);p.rotation.y=angle;
 box(p,0,0,0,w,.002,h,ivory);
 return sheet(p,0,.0014,-h*.059,w*.919,h*.771,img,true)
}
function book(p,x,y,z,w,h,d,i){
 let c=[0x516090,0xc95c50,0x3f7371,0x844061][i%4],a=grp(p,x,y,z);
 a.rotation.y=sin(i*7)*.036;
 box(a,0,h/2,0,w-.008,h-.012,d-.018,ivory);
 for(let yy of [.004,h-.004])box(a,0,yy,0,w,.008,d,c);
 box(a,0,h/2,d/2,w,h,.016,c,.006);
 for(let s of [-1,1])for(let n=0;n<2;n++)box(a,(w/2-.034-n*.013)*s,h/2,d/2+.009,.005,h,.002,brass)
}
function clockTexture(after){
 return canvas(512,200,(g,w,h)=>{g.fillStyle='#180e21';g.fillRect(0,0,w,h);g.shadowBlur=16;g.shadowColor='#ff7a24';g.fillStyle='#ffda91';g.textAlign='center';g.font='bold 142px Consolas,monospace';g.fillText(after?'02:18':'02:17',256,149)})
}
function machine(){
 pr=grp(world,X,0,Z);
 let hull=grp(pr,0,0,0);energy=bright(0x393247);
 for(let [r,y,h,m] of [[.748,.049,.087,navy],[.725,.099,.023,brass],[.702,.112,.021,ivory],[.564,.123,.005,dark],[.466,.125,.003,0x294768],[.76,2.239,.106,ivory],[.728,2.163,.047,navy],[.72,2.131,.019,brass],[.655,2.302,.03,brass],[.56,2.334,.055,navy]]){
 disc(hull,0,y,0,r,h,m,r,88)
 }
 for(let [r,y] of [[.715,.09],[.53,.127],[.405,.127],[.366,.127],[.71,2.14],[.553,2.11],[.397,2.112]])ring(hull,0,y,0,r,.006,energy);
 for(let i=0;i<36;i++){
 let a=i*tau/36;let b=box(hull,sin(a)*.49,.128,cos(a)*.49,.011,.003,i%3?.03:.067,energy);
 b.rotation.y=a;
 let c=box(hull,sin(a)*.73,2.18,cos(a)*.73,.016,.032,.016,brass);c.rotation.y=a
 }
 for(let sign of [-1,1]){
 let p=grp(hull,sign*.679,0,-.036);
 box(p,0,1.153,0,.166,2.11,.244,ivory,.04);
 box(p,0,1.149,.121,.094,1.94,.031,navy,.014);
 box(p,0,1.146,.141,.022,1.83,.009,energy);
 for(let y of [.19,.355,1.988,2.101]){
 box(p,0,y,0,.186,.068,.267,brass,.012)
 }
 for(let i=0;i<5;i++){
 let b=bright(0x433955);buttons.push(b);box(p,0,.544+i*.12,.15,.063,.039,.009,b,.003)}
 disc(p,-.121*sign,1.14,0,.019,2.05,brass);
 disc(p,-.121*sign,1.14,-.031,.013,2,energy)
 }
 box(hull,0,1.13,-.665,.92,2.04,.075,navy,.037);
 for(let i=-2;i<=2;i++)box(hull,i*.2,1.136,-.621,.005,1.922,.012,brass);
 for(let r of [.34,.377])ring(hull,0,1.565,-.621,r,.005,brass,false);
 for(let i=0;i<10;i++){let a=i*PI/5;box(hull,.377*sin(a),1.565+.377*cos(a),-.61,.024,.024,.01,energy).rotation.z=PI/4}
 // slotted canopy, brass plate and floating scanner
 box(hull,0,2.218,.752,.623,.144,.054,navy,.014);
 sheet(hull,0,2.22,.781,.56,.107,label('✦   S Y L V I A   ·   0 1   ✦','#22243b','#ffdf96',46));
 for(let sign of [-1,1]){let a=mesh(hull,new T.CylinderGeometry(.643,.643,1.92,46,1,true,sign>0?.97:-2.81,1.84),new T.MeshBasicMaterial({color:0x58cdff,opacity:.065,transparent:true,depthWrite:false,side:T.DoubleSide}),0,1.126,0)}
 scanner=grp(pr,0,.16,0);
 for(let [r,y,w,m] of [[.572,0,.019,ivory],[.581,.018,.006,brass],[.554,-.012,.009,energy],[.536,0,.004,energy]])ring(scanner,0,y,0,r,w,m);
 for(let sign of [-1,1]){box(scanner,sign*.568,0,0,.147,.108,.155,navy,.013);box(scanner,sign*.57,0,.08,.068,.038,.012,brass)}
 screenTex=sheet(hull,.74,1.04,.196,.269,.155,label('1 : 1','#10162d','#98ffff',93));
 box(hull,.74,1.04,.152,.313,.202,.081,navy,.019);
 ao(pr,0,.009,0,2.35,1.9);
 beam=light(pr,0,.52,.17,0x42d9ff,0,2.75);downGlow=glow(pr,0,.48,-.351,1.82,0x41cdff,0);
 merge(hull);
}

