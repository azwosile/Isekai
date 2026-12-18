import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync,unlinkSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const tw=480,th=360,cols=8,W=tw*cols,H=th*8
function drawAtlas(canvas){
 const ctx=canvas.getContext('2d'), TAU=Math.PI*2
 function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296}
 function mix(a,b,t){const q=n=>parseInt(n,16),v=[0,1,2].map(i=>Math.round(q(a.slice(1+i*2,3+i*2))*(1-t)+q(b.slice(1+i*2,3+i*2))*t));return '#'+v.map(n=>n.toString(16).padStart(2,'0')).join('')}
 function grad(a,b){const g=ctx.createLinearGradient(0,0,0,th);g.addColorStop(0,a);g.addColorStop(1,b);return g}
 function poly(p,c){ctx.beginPath();ctx.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);ctx.closePath();ctx.fillStyle=c;ctx.fill()}
 function hill(r,y,c){const p=[0,th,0,y];for(let x=0;x<=tw+50;x+=26)p.push(x,y-r()*60-r()*44);p.push(tw,th);poly(p,c)}
 function sea(r,y,a,b,c){ctx.fillStyle=grad(a,b);ctx.fillRect(0,y,tw,th-y);ctx.strokeStyle=c;for(let j=0;j<19;j++){ctx.globalAlpha=.09+.12*r();ctx.beginPath();const yy=y+16+j*14+r()*7;for(let x=0;x<tw;x+=20)ctx.lineTo(x,yy+r()*5);ctx.stroke()}ctx.globalAlpha=1}
 function sky(r,n,c){for(let i=0;i<n;i++){ctx.fillStyle=c;ctx.globalAlpha=.2+.8*r();ctx.beginPath();ctx.arc(r()*tw,r()*th*.48,.5+r()*1.5,0,TAU);ctx.fill()}ctx.globalAlpha=1}
 function clouds(r){for(let i=0;i<2;i++){ctx.fillStyle='#fff6e2';ctx.globalAlpha=.15+.15*r();ctx.beginPath();ctx.ellipse(90+i*210,76+r()*40,72,16,0,0,TAU);ctx.ellipse(45+i*210,80+r()*40,35,13,0,0,TAU);ctx.fill()}ctx.globalAlpha=1}
 function city(r,c,l){for(let i=0;i<20;i++){const x=i*25+r()*16-8,w=19+r()*28,h=34+r()*112;ctx.fillStyle=c;ctx.fillRect(x,230-h,w,h);for(let y=240-h;y<220;y+=16)if(r()>.32){ctx.fillStyle=l;ctx.globalAlpha=.35+.55*r();ctx.fillRect(x+4+r()*(w-8),y,4+r()*5,4+r()*5)}}ctx.globalAlpha=1}
 function pines(r,x,y,n,s,a,b){for(let i=0;i<n;i++){const xx=x+(r()-.5)*n*s*1.2,h=s*(.6+.8*r());ctx.fillStyle=a;ctx.beginPath();ctx.moveTo(xx,y-h);ctx.lineTo(xx-s*.35,y);ctx.lineTo(xx+s*.27,y);ctx.closePath();ctx.fill();ctx.fillStyle=b;ctx.beginPath();ctx.moveTo(xx+s*.06,y-h*.75);ctx.lineTo(xx+s*.42,y);ctx.lineTo(xx+s*.1,y);ctx.closePath();ctx.fill()}}
 function refl(r,x,y,w,c){ctx.globalAlpha=.16;ctx.fillStyle=c;poly([x-w,y,x+w,y,x+w*.56,y+52+r()*28,x-w*.45,y+52+r()*28],c);ctx.globalAlpha=1}
 function tile(i){
  const row=Math.floor(i/cols),col=i%cols,r=rng(9173+i*177+row*31),type=i%8,x=col*tw,y=row*th
  ctx.save();ctx.translate(x,y)
  const pal=[['#b8dce0','#f2d2b3','#486b76','#e6ad6b'],['#496884','#dca276','#1d3148','#f0b761'],['#182b48','#6f7899','#101a31','#9db4d5'],['#a1c5bc','#e5e3cf','#315a55','#94b789'],['#f8c582','#eb9875','#536c71','#ffe4a4'],['#20284a','#8e718d','#161e3c','#d18c9c'],['#bbd7df','#d5dfda','#44646b','#c4d5ca'],['#d9c3a7','#f1deb0','#405c5f','#ca9c68']][(row+type)%8]
  ctx.fillStyle=grad(pal[0],pal[1]);ctx.fillRect(0,0,tw,th)
  if(type===0){clouds(r);hill(r,190,pal[2]);hill(r,210,mix(pal[2],pal[1],.3));sea(r,210,pal[3],pal[2],pal[1]);for(let j=0;j<3;j++){const xx=62+j*170+r()*30;ctx.fillStyle='#6a5c4a';ctx.fillRect(xx,171-r()*12,5,60);ctx.fillStyle='#a9694e';ctx.beginPath();ctx.arc(xx+2,164-r()*14,19,Math.PI,TAU);ctx.fill();refl(r,xx,231,16,'#d4866b')}ctx.fillStyle='#68524b';ctx.fillRect(0,313,tw,47)
  }else if(type===1){ctx.fillStyle=grad(pal[0],pal[1]);ctx.fillRect(0,0,tw,230);sky(r,55,'#ffe6c2');city(r,pal[2],pal[3]);sea(r,237,pal[2],mix(pal[2],pal[1],.3),pal[1]);for(let j=0;j<8;j++){const xx=24+j*63+r()*18;ctx.fillStyle=pal[3];ctx.fillRect(xx,240,4,54);refl(r,xx,294,12,pal[3])}ctx.fillStyle='#172532';ctx.fillRect(0,322,tw,38)
  }else if(type===2){ctx.fillStyle=grad(pal[0],pal[1]);ctx.fillRect(0,0,tw,220);sky(r,85,'#f7e6d1');ctx.fillStyle='#e5c4cc';ctx.globalAlpha=.62;ctx.beginPath();ctx.arc(365,75,34,0,TAU);ctx.fill();ctx.globalAlpha=1;hill(r,186,'#202940');hill(r,208,'#293b5b');sea(r,211,'#2e496d','#0d1b35','#829db8');ctx.fillStyle='#172039';ctx.fillRect(0,320,tw,40);for(let j=0;j<6;j++){const xx=50+j*78;ctx.strokeStyle='#d28b6c';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(xx,317);ctx.lineTo(xx,283-r()*22);ctx.stroke();ctx.fillStyle='#d28b6c';ctx.beginPath();ctx.arc(xx,278-r()*22,6,0,TAU);ctx.fill()}
  }else if(type===3){ctx.fillStyle=grad(pal[0],pal[1]);ctx.fillRect(0,0,tw,190);hill(r,174,'#547b77');hill(r,196,'#355a55');sea(r,198,'#628d83','#173a40','#abc4a4');pines(r,35,312,18,95,'#193b36','#52745d');pines(r,334,313,13,112,'#22443b','#6c9070');ctx.fillStyle='#3c3128';ctx.fillRect(0,320,tw,40)
  }else if(type===4){clouds(r);hill(r,192,'#a8756c');hill(r,212,'#765863');sea(r,213,'#d18d75','#4e5c60','#ffd1a0');ctx.fillStyle='#604038';ctx.fillRect(0,318,tw,42);for(let j=0;j<10;j++){const xx=24+j*48+r()*17;ctx.fillStyle='#b0654a';ctx.fillRect(xx,274-r()*34,7,45);ctx.fillStyle='#e3a14c';ctx.beginPath();ctx.arc(xx+3,268-r()*34,8,0,TAU);ctx.fill()}
  }else if(type===5){ctx.fillStyle=grad(pal[0],pal[1]);ctx.fillRect(0,0,tw,220);sky(r,110,'#ead7c4');ctx.fillStyle='#efc1c0';ctx.globalAlpha=.6;ctx.beginPath();ctx.arc(95,82,27,0,TAU);ctx.fill();ctx.globalAlpha=1;hill(r,202,'#282d4b');hill(r,215,'#17223b');sea(r,218,'#2b4569','#081429','#6b98ba');for(let j=0;j<5;j++){const xx=40+j*102+r()*30;ctx.fillStyle='#30273a';ctx.fillRect(xx,260,6,53);ctx.fillStyle='#d58b6a';ctx.beginPath();ctx.arc(xx+3,252,8,0,TAU);ctx.fill()}ctx.fillStyle='#0c162b';ctx.fillRect(0,321,tw,39)
  }else if(type===6){clouds(r);hill(r,185,'#718f91');hill(r,204,'#4f7277');sea(r,205,'#8aaead','#355c64','#c4d9ca');for(let j=0;j<4;j++){const xx=40+j*120+r()*26;ctx.fillStyle='#e8ddd0';ctx.fillRect(xx,162-r()*19,34,27);ctx.fillStyle='#7d7a6c';ctx.fillRect(xx+5,168-r()*19,23,3)}ctx.fillStyle='#526967';ctx.fillRect(0,304,tw,56);pines(r,80,313,10,74,'#294d4d','#64827a')
  }else{clouds(r);hill(r,176,'#6c7673');hill(r,194,'#4c5d5a');sea(r,195,'#919f8a','#324b50','#e5c18a');ctx.fillStyle='#8b674d';poly([0,300,102,265,220,294,336,253,tw,286,tw,th,0,th],'#8b674d');ctx.fillStyle='#d2a66c';for(let j=0;j<7;j++)ctx.fillRect(18+j*69,310+r()*27,45,5)}
  const wash=ctx.createLinearGradient(0,0,tw,th);wash.addColorStop(0,'rgba(255,255,245,.07)');wash.addColorStop(1,'rgba(9,15,28,.16)');ctx.fillStyle=wash;ctx.fillRect(0,0,tw,th);ctx.globalAlpha=.065;for(let j=0;j<120;j++){ctx.fillStyle=r()>.5?'#fff':'#07111d';ctx.fillRect(r()*tw,r()*th,1+r()*2,1+r()*2)}ctx.globalAlpha=1;ctx.restore()
 }
 for(let i=0;i<64;i++)tile(i)
}
mkdirSync(new URL('./dist',import.meta.url),{recursive:true})
const html='<!doctype html><canvas id="atlas" width="'+W+'" height="'+H+'"></canvas><script>('+drawAtlas.toString()+')(document.querySelector("#atlas"))</script>'
const temp=new URL('./dist/prints-atlas.html',import.meta.url)
writeFileSync(temp,html)
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1})
 await page.goto(pathToFileURL(temp.pathname).href)
 const data=await page.evaluate(()=>document.querySelector('#atlas').toDataURL('image/jpeg',.92))
 writeFileSync(new URL('./dist/prints.jpg',import.meta.url),Buffer.from(data.split(',')[1],'base64'))
}finally{await browser.close();if(existsSync(temp))unlinkSync(temp)}
console.log('prints.jpg',W+'x'+H)
