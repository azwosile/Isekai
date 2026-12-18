// Direct light, penumbra and reflected light share world coordinates.
export const common=`
  uniform float enhanced;
  uniform vec3 keyLight,keyColor,fillColor;
  uniform sampler2DShadow depthAtlas;
  uniform mat4 sunMatrix;
  float hash(vec2 v){
    vec3 h=fract(vec3(v.xyx)*vec3(.1031,.11369,.13787));
    h+=dot(h,h.zyx+19.19);
    return fract((h.x+h.y)*h.z);
  }
  float ripples(vec2 v){
    vec2 p=floor(v),f=fract(v);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),
               mix(hash(p+vec2(0,1)),hash(p+vec2(1,1)),f.x),f.y);
  }
  float field(vec2 v){
    return .56*ripples(v)+.29*ripples(v*2.31+1.24)+.15*ripples(v*4.82+16.7);
  }
  float tap(vec3 uv,vec2 d,float bias,vec2 slope){
    return textureLod(depthAtlas,vec3(uv.xy+d,uv.z-bias+dot(d,slope)),0.);
  }
  // Slope compensation for the receiving plane matters at grazing light.
  float visibility(vec3 w,vec3 N,float radius){
    vec3 q=(sunMatrix*vec4(w+.016*N,1.)).xyz*.5+.5;
    if(any(greaterThan(abs(q.xy-.5),vec2(.495))))return 1.;
    vec3 basis=mat3(sunMatrix)*N;
    float cosine=abs(dot(N,keyLight));
    vec2 slope=basis.xy*7.234/max(.17,cosine);
    float bias=mix(.00082,.00018,smoothstep(.04,.55,cosine));
    float width=radius/2048.;
    float sum=0.;
    sum+=tap(q,vec2(-1.,-1.)*width,bias,slope);
    sum+=tap(q,vec2(-1.,0.)*width,bias,slope);
    sum+=tap(q,vec2(-1.,1.)*width,bias,slope);
    sum+=tap(q,vec2(0.,-1.)*width,bias,slope);
    sum+=tap(q,vec2(0.,0.)*width,bias,slope);
    sum+=tap(q,vec2(0.,1.)*width,bias,slope);
    sum+=tap(q,vec2(1.,-1.)*width,bias,slope);
    sum+=tap(q,vec2(1.,0.)*width,bias,slope);
    sum+=tap(q,vec2(1.,1.)*width,bias,slope);
    return mix(sum/9.,1.,smoothstep(.415,.493,max(abs(q.x-.5),abs(q.y-.5))));
  }
  float sq(float v){return v*v;}
  float fall(vec3 diff){return 1./(1.+dot(diff,diff));}
  float lampZ(float z){return 1.6+7.2*clamp(floor((z-1.6)/7.2+.5),-1.,1.);}
`

export const skyLight=`
  if(enhanced>.5){
    float high=smoothstep(.015,.46,h);
    vec3 dusk=mix(vec3(1.,.785,.55),vec3(.47,.68,.97),moon);
    vec3 warmth=mix(dusk,keyColor,.39);
    float scatter=exp(-dist*3.02);
    c*=mix(vec3(.97,1.,1.),vec3(.46,.702,.91),high);
    c=mix(c,warmth,scatter*(.89-.31*moon));
    float gold=exp(-dist*6.5);
    c+=vec3(.095,.094,.046)*gold;
    // Layer broad wind streaks above small bands of backlit cloud.
    vec2 cloudUV=vec2(a*5.2+clock*.017,h*31.);
    float cirrus=field(cloudUV+vec2(0.,1.7*sin(1.6*a)));
    c=mix(c,sky[2],smoothstep(.58,.92,cirrus)*smoothstep(.018,.12,h)*(.23-.17*moon));
    float radiance=pow(max(0.,dot(normalize(look),keyLight)),43.);
    vec2 fan=vec2(v.x-keyLight.x,v.y-keyLight.y);
    float shafts=ripples(vec2(atan(fan.y,fan.x)*9.7,clock*.045));
    c+=(.05*shafts+.074)*radiance*keyColor;
    c=mix(c,mix(vec3(1.,.997,.917),vec3(.916,.965,1.),moon),1.-smoothstep(.032,.033,dist));
    if(moon>.5){
      vec2 uv=vec2(a*64.,h*64.);
      float seed=hash(floor(uv));
      float stars=smoothstep(.928,1.,seed)*(1.-smoothstep(.01,.073,length(fract(uv)-.5)));
      c+=vec3(stars*smoothstep(.055,.22,h)*(.8+.2*sin(clock+seed*272.)));
    }
  }
`
export const reflections=`
  if(enhanced>.5){
    vec3 hit=cameraPosition+look;
    vec3 I=normalize(look);
    float slope=clamp(-I.y,0.,1.);
    vec3 waterUV=(sunMatrix*vec4(hit+vec3(0.,.029,0.),1.)).xyz*.5+.5;
    float visible=1.;
    if(all(lessThan(abs(waterUV.xy-.5),vec2(.49)))){
      visible=textureLod(depthAtlas,vec3(waterUV.xy,waterUV.z-.00042),0.);
      visible=mix(visible,1.,smoothstep(.415,.49,max(abs(waterUV.x-.5),abs(waterUV.y-.5))));
    }
    visible=mix(visible,1.,smoothstep(15.,28.,length(p)));
    float farWater=smoothstep(11.,71.,d);
    vec2 flow=vec2(dot(p,vec2(.82,-.37)),dot(p,vec2(.37,.82)));
    float r1=ripples(flow*vec2(1.1,3.1)+clock*vec2(.13,.59));
    float r2=ripples(flow*vec2(1.95,5.02)+clock*vec2(-.33,.19));
    float w0=(u-.5)*.88+(r1-.5)*.28+(r2-.5)*.14;
    float w1=(w-.5)*.92+(r2-.5)*.22;
    vec4 vClip=mirrorMatrix*vec4(hit,1.);
    vec2 uv=.5+.5*vClip.xy/vClip.w;
    vec2 shift=vec2(w1*.026,w0*.057)*(.31+.69*smoothstep(2.,12.,d));
    vec3 reflected=texture2D(reflectMap,clamp(uv+shift,.002,.998)).rgb;
    vec3 deep=mix(sky[3]*vec3(.21,.54,.76),sky[3],visible*.76);
    vec3 shallows=sky[4]*vec3(.64,.99,.98);
    float beach=.26+.17*w+.36*visible*(1.-farWater);
    vec3 sea=mix(deep,shallows,clamp(beach,0.,1.));
    float facing=pow(max(0.,dot(normalize(I.xz),normalize(keyLight.xz))),42.);
    vec3 halfway=normalize(keyLight-I);
    float along=abs(halfway.y);
    float flicker=smoothstep(.62,.8,r1*.4+r2*.14+u*.46);
    float sunbeam=pow(facing,2.)*smoothstep(.62,.88,along);
    float fresnel=.28+.43*pow(1.-slope,2.4);
    c=mix(sea,reflected,fresnel);
    c*=.91+.09*visible;
    c+=.096*(r1+w-.96)*sky[4];
    float sparkle=max(0.,dot(normalize(vec3(w1*.34,1.,w0*.43)),halfway));
    float glitter=pow(sparkle,370.);
    c+=keyColor*(.163*sunbeam+glitter*.96+flicker*.245)*(.07+.93*visible);
    c+=keyColor*(1.-smoothstep(.015,.053,abs(terrace-3.67+.22*w0)))*.7;
    c+=keyColor*(1.-smoothstep(.014,.07,abs(pier-5.04+.21*w1)))*.58;
    c=mix(c,sky[1],smoothstep(30.,109.,d));
  }
`

export const illumination=`
  if(enhanced>.5){
    vec3 V=normalize(cameraPosition-p);
    vec3 H=normalize(L+V);
    float ndv=clamp(dot(N,V),0.,1.);
    float fres=pow(1.-ndv,3.);
    float towards=pow(max(0.,dot(-V,L)),8.);
    float edge=fres*(.21+.79*clamp(dotP+.6,0.,1.));
    float height=clamp(p.y*.21,0.,1.);
    float uplight=clamp(.4+.51*N.y+.16*dotP,0.,1.);
    float pulse=.92+.08*sin(clock*2.14);
    float silhouette=smoothstep(-.18,.11,dotP);
    float uvSun=exposed*silhouette;
    float light=uvSun*(.63+.37*max(dotP,0.));
    // Light transmitted through the crown makes broad, stable pools on the path.
    if(p.y<.29 && N.y>.79 && exposed<1. && p.x<4.9){
      vec3 projection=p+keyLight*(3.61-p.y)/max(.09,keyLight.y);
      float foliage=1.-smoothstep(.96,1.35,length((projection.xz-vec2(-8.5,-4.9))/vec2(3.73,2.94)));
      vec2 leafUV=projection.xz*vec2(2.36,3.14)+sin(clock*.72+p.zx*1.36)*.093;
      float opening=smoothstep(.553,.718,field(leafUV));
      light+=foliage*opening*(1.-exposed)*.81;
    }
    float stone=i==0||i==1||i==11||i==12?1.:0.;
    float farLayer=i==7||i==8||i==13||i==15?1.:0.;

    if(stone>.5||i==11){
      vec3 fill=darks[i]*fillColor*(.68+.24*uplight+.16*height);
      vec3 lit=lights[i]*keyColor;
      float surfaceLight=smoothstep(.0,1.,light*.92+.124+.03*val);
      c=mix(fill,lit,surfaceLight);
      // Skylight bounces into the arch and a gold grazing edge separates it from the sea.
      float arch=1.-smoothstep(.8,1.12,abs(p.z+9.6));
      float bevel=abs(length(p.xy-vec2(0.,3.55))-3.545);
      float keystone=1.-smoothstep(.048,.075,bevel);
      if(p.y>.25){
        float scatter=pow(clamp(.75+N.x*.14+.26*N.y,0.,1.),1.2);
        c=mix(c,.72*lights[i]+.28*sky[1],(.13+.49*height+.12*arch)*scatter*(1.-uvSun)*(.83-.38*moon));
        if(p.y>3.55)c+=arch*keystone*keyColor*(.36+.17*height);
        if(i==1)c+=.105*keyColor*arch;
      }
      c+=vec3(.022,.055,.062)*(1.-height)*(1.-max(0.,N.y));
      c+=vec3(.064,.044,.025)*max(0.,-N.y);
      // Stone joints, narrow polished lips and soft contact at the coping.
      if(N.y>.91 && abs(p.y)<.05 && abs(p.x)<3.21){
        float joint=abs(fract((p.z+1.)*.5)-.5);
        float cut=abs(fract((p.x+.24*mod(floor((p.z+1.)*.5),2.)-.12)/2.26)-.5);
        float line=min(joint,cut);
        float width=clamp(fwidth(line),.0015,.017);
        float sand=field(p.xz*.86);
        c*=.946+.045*sand+.041*val;
        if(i==0){
          c*=1.-.16*(1.-smoothstep(.0015,.004+width,line));
          c+=vec3(.042,.041,.038)*smoothstep(.006,.011,line)*(1.-smoothstep(.011,.019+width,line))*light;
        }
        ao*=1.-.24*smoothstep(2.31,3.04,abs(p.x));
        ao*=1.-.21*exp(-3.3*(sq(abs(p.x)-3.09)+sq(p.z-lampZ(p.z))));
        c+=keyColor*pow(max(0.,dot(N,H)),21.)*.173*light;
      }
      float baseDistance=length(vec2(abs(p.x)-3.14,p.z+9.6));
      if(p.y<.35)ao*=1.-.29*exp(-max(0.,baseDistance-.55)*2.64);
      if(p.y>.35 && baseDistance<1.1){
        ao*=.74+.26*smoothstep(.6,1.84,p.y);
        ao*=1.-.17*exp(-abs(p.y-3.38)*9.);
      }
      float rim=length(vec2(p.x,p.y-3.55));
      if(p.y>3.54&&abs(p.z+9.6)<.9)ao*=.82+.18*smoothstep(.02,.21,abs(rim-2.95));
      c+=keyColor*edge*.136*uvSun;
      if(p.y<.23&&abs(N.y)<.79){
        float caustic=field(p.xz*1.4+p.y*2.3+clock*.19);
        c+=vec3(.05,.11,.138)*smoothstep(.38,.76,caustic);
      }
    }
    if(i==4){
      float crown=field(p.xy*vec2(1.8,3.85)+p.z*vec2(.7,.41));
      float patches=smoothstep(.519,.61,crown+.21*dotP+.16*N.y);
      float trans=clamp(.16+N.y*.29+.33*dotP+patches*.25+.26*exposed+val,0.,1.);
      trans+=.24*height+.067*(patches-.5);
      c=mix(darks[i]*vec3(.62,.49,.63),lights[i]*.994,clamp(trans,0.,1.));
      c+=keyColor*.146*smoothstep(.37,.79,crown)*height;
      c+=lights[i]*(.18*edge+.16*patches*uvSun+.06*height);
      c+=keyColor*exposed*(.24*edge+.13*smoothstep(.62,.79,crown));
    }
    if(i==5||i==6){
      c=mix(darks[i]*.65,lights[i]*keyColor,clamp(.11+.19*uplight+.61*light+val,0.,1.));
      c+=edge*.15*keyColor;
      if(i==5)c+=keyColor*.061*smoothstep(.47,.71,field(vec2(p.x*7.+p.z*4.,p.y*1.34)));
      if(i==6)c*=.71+.29*smoothstep(.0,.29,p.y);
    }
    if(i==2){
      c=mix(darks[i]*.76,lights[i],clamp(.18+.43*light+.22*uplight+.38*val,0.,1.));
      c+=vec3(.22,.146,.035)*edge;
      c+=vec3(.56,.44,.26)*pow(max(0.,dot(H,N)),15.)*exposed;
    }
    if(i==3)c*=.81+.35*light+.14*height;
    if(i==10){
      c*=.87+.14*light+.12*uplight;
      c+=edge*keyColor*.41;
      c*=.84+.16*smoothstep(.0,.47,p.y);
    }
    if(i==9){
      c=mix(darks[9]*.76,lights[9]*1.14,clamp(.44+.38*N.y+.44*dotP,0.,1.));
      c+=.36*vec3(.35,.98,1.)*(fres+.53*exp(-abs(p.y-2.63)*2.9))*pulse;
    }
    if(i==14){
      if(val>1.5)c=mix(vec3(1.,.888,.60),vec3(1.,.99,.77),moon);
      else if(val<-.2)c=mix(vec3(.67,.61,.48)*fillColor,vec3(1.,.988,.851),.46+.51*uvSun+.2*N.y);
      else c=mix(vec3(1.,.883,.53),vec3(.93,1.,1.),moon*.52);
    }
    if(farLayer>.5){
      c=mix(darks[i]*vec3(.51,.64,.79),lights[i]*.965,clamp(.35+dotP*.61+.16*N.y,0.,1.));
      c+=.15*keyColor*edge;
    }
    vec3 toGem=vec3(0.,2.62+.115*sin(clock*1.54),-9.6)-p;
    vec3 toLamp=vec3(sign(p.x)*3.18,1.27,lampZ(p.z))-p;
    float lampFactor=fall(toLamp*1.28)*max(0.,.24+.76*dot(N,normalize(toLamp)));
    float gemFactor=fall(toGem*.664)*(.26+.74*max(0.,dot(N,normalize(toGem))));
    c+=vec3(1.,.56,.18)*lampFactor*(.15+1.95*moon);
    c+=vec3(.065,.57,.61)*pulse*gemFactor*(.88+.96*moon);
    if(i==10&&val>.9)c+=edge*vec3(.42,.32,.13);
    c*=ao;
    c+=towards*keyColor*.047*smoothstep(8.,25.,len);
  }
`
