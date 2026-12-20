// Passage photo stock shader. Both the EP6 and WhiteTide shaders already output display RGB.
import * as T from 'three'
import { ground, smooth, WIDTH } from './paper.ts'

export function layer(i: number, bg: T.Texture, portrait: T.Texture, profile: T.Texture) {
  const u = {
    bg: { value: bg },
    scanMap: { value: null as T.Texture | null },
    scanBounds: { value: new T.Vector4() },
    hero: { value: portrait },
    clock: { value: 0 },
    chem: { value: 0 },
    panel: { value: i },
    bump: { value: 0 },
    blend: { value: 0 },
    center: { value: new T.Vector2() },
    size: { value: 0 },
    dir: { value: 1 },
    gate: { value: new T.Vector2() },
    sheet: { value: new T.Vector2(1, 1) },
    tile: { value: new T.Vector2() },
    flash: { value: 0 },
    foot: { value: ground },
    ink: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
    varying vec2 p;
    uniform sampler2D bg,hero,scanMap;
    uniform vec4 scanBounds;
    uniform float blend,clock,chem,panel,bump,size,dir,flash,foot,ink;
    uniform vec2 center,gate,sheet,tile;
    vec4 figure(vec2 q){
      vec2 v=(q+tile)/sheet;
      vec4 px=texture2D(hero,v);
      vec3 col=clamp(px.rgb/max(.001,px.a),0.,1.);
      if(panel<.5)return vec4(col,px.a);
      // Hand-inked contours. The lit study becomes flat paper cutouts with
      // a cool limited palette in the second exposure.
      vec2 d=vec2(.0031)/sheet;
      vec4 l=texture2D(hero,v-vec2(d.x,0.)),r=texture2D(hero,v+vec2(d.x,0.));
      vec4 a=texture2D(hero,v+vec2(0.,d.y)),b=texture2D(hero,v-vec2(0.,d.y));
      float outA=max(max(a.a,b.a),max(l.a,r.a));
      vec2 di=d*.55;
      float inA=min(min(texture2D(hero,v+vec2(0.,di.y)).a,texture2D(hero,v-vec2(0.,di.y)).a),
                    min(texture2D(hero,v-vec2(di.x,0.)).a,texture2D(hero,v+vec2(di.x,0.)).a));
      float g=dot(col,vec3(.27,.57,.16));
      float aa=.63*max(abs(dFdx(g)),abs(dFdy(g)));
      vec3 dark=vec3(.052,.102,.205),blue=vec3(.113,.275,.36),jade=vec3(.156,.54,.566);
      vec3 gold=vec3(.99,.628,.183);
      vec3 dye=mix(dark,blue,smoothstep(.172-aa,.196+aa,g));
      dye=mix(dye,jade,smoothstep(.335-aa,.37+aa,g));
      dye=mix(dye,vec3(.32,.67,.84),smoothstep(.512-aa,.53+aa,g));
      dye=mix(dye,vec3(.657,.796,.984),smoothstep(.695-aa,.71+aa,g));
      dye=mix(dye,vec3(.961,.982,1.),smoothstep(.892-aa,.91+aa,g));
      float warm=smoothstep(.037,.135,col.r-col.b);
      vec3 ruby=mix(vec3(.227,.163,.134),gold,smoothstep(.344-aa,.47+aa,g));
      ruby=mix(ruby,vec3(1.,.81,.589),smoothstep(.658-aa,.683+aa,g));
      ruby=mix(ruby,vec3(1.,.94,.788),smoothstep(.827-aa,.849+aa,g));
      dye=mix(dye,ruby,warm);
      dye=mix(dye,col,.27);
      float lines=smoothstep(.56,1.03,max(length(l.rgb-r.rgb),length(a.rgb-b.rgb)));
      dye=mix(dye,dark,lines*.31);
      dye=mix(dark,dye,smoothstep(.36,.99,inA));
      if(outA<.925){
        vec2 w=d*2.15;
        float trim=max(max(texture2D(hero,v+vec2(w.x,0.)).a,texture2D(hero,v-vec2(w.x,0.)).a),
                       max(texture2D(hero,v+vec2(0.,w.y)).a,texture2D(hero,v-vec2(0.,w.y)).a));
        dye=mix(vec3(1.,.89,.605),dye,smoothstep(.15,.88,outA));
        outA=max(outA,trim*.94);
      }
      return vec4(dye,max(px.a,outA));
    }
    void main(){
      vec2 xy=vec2(p.x,1.-p.y)*vec2(1920.,1080.);
      vec2 b=vec2(xy.x,1920.-xy.x);
      vec2 margin=b-vec2(86.)*(vec2(1.)-gate);
      if(min(margin.x,margin.y)<-.01)discard;
      vec4 bgc=texture2D(bg,p);
      // Fully developed paper needs neither the portrait taps nor the chemistry pass.
      if(blend>=1.){
        if(scanBounds.z>0.){
          vec2 uv=(p-scanBounds.xy)/scanBounds.zw;
          if(all(greaterThanEqual(uv,vec2(0.))) && all(lessThanEqual(uv,vec2(1.))))
            bgc=texture2D(scanMap,uv);
        }
        gl_FragColor=vec4(bgc.rgb,1.);
        return;
      }
      vec3 rgb=bgc.rgb;

      if(size<0.){
        vec4 person=figure(p);
        rgb=mix(rgb,person.rgb,person.a);
      }else if(size>0.){
        vec2 q=(xy-center)/size;
        float shadow=length(vec2(q.x*5.4,(xy.y-foot-1.)/size*36.));
        rgb*=1.-.48*exp(-shadow*shadow*1.74);
        q=vec2(.5+dir*q.x,.0807-q.y);
        if(all(lessThan(abs(q-.5),vec2(.491)))){
          vec4 person=figure(q);
          rgb=mix(rgb,person.rgb,person.a);
        }
      }
      float grain=fract(sin(dot(floor(p*vec2(1504.,846.)),vec2(31.2,11.7)))*525.97);
      float wave=sin(16.*p.y+2.*sin(p.x*9.)+clock)+.25*sin(61.*p.y+20.*p.x);
      float edge=smoothstep(.45,1.4,length((p-.5)*2.));
      rgb=rgb*mix(vec3(1.025,1.,.965)*(.997-.162*edge),vec3(1.),ink)+.009*grain;
      float wet=smoothstep(0.,.58,1.18*chem-.33*p.y-.142*edge+.036*wave+grain*.025);
      vec3 sepia=vec3(.92,.711,.522)*dot(rgb,vec3(.27,.61,.12));
      rgb=mix(vec3(.175,.157,.182),mix(sepia,rgb,smoothstep(.14,.94,chem)),wet);
      rgb+=vec3(.42,.8,1.)*bump*.027;
      float rim=min(margin.x,margin.y);
      float opened=b.x<b.y?gate.x:gate.y;
      float gateLight=opened*(.139+.316*flash)*exp(-rim*.057);
      rgb+=vec3(1.,.716,.221)*gateLight;
      rgb=mix(rgb,vec3(1.,.925,.644),opened*(1.-smoothstep(.7,2.24,rim)));
      gl_FragColor=vec4(mix(rgb,bgc.rgb,blend),1.);
    }`,
  })

  const shots = [4.89, 8.53, 9.266, 10.005]
  function update(t: number, x: number, size: number, hit: number, blend: number, clear = false) {
    u.clock.value = t
    u.bump.value = i === 0 ? hit : 0
    u.chem.value = smooth(shots[i]!, shots[i]! + (i === 0 ? 1.446 : 0.908), t)
    const open = smooth(11.113, 11.664, t)
    u.gate.value.set(i === 1 ? open : 0, i === 0 ? open : 0)
    if (i === 1 && blend > 0) u.gate.value.y = blend
    u.ink.value = i === 0 ? 0 : smooth(10.86, 11.71, t)
    u.flash.value = Math.max(
      Math.exp(-(((t - 11.65) / 0.36) ** 2)),
      Math.exp(-(((t - 13.34) / 0.2) ** 2)),
      Math.exp(-(((t - 14.32) / 0.22) ** 2)),
      Math.exp(-((x / 89) ** 2)),
    )
    u.center.value.set(x - (i - 1) * WIDTH, ground)
    u.hero.value = size < 0 ? portrait : profile
    u.size.value = clear || i > 1 || (i === 1 && size < 0) ? 0 : size
    u.blend.value = i === 1 ? blend : 0
  }
  function setScanPatch(map: T.Texture | null, bounds: T.Vector4) {
    u.scanMap.value = map
    u.scanBounds.value.copy(bounds)
  }
  return { material, update, setScanPatch }
}
