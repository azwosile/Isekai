// Direct light, penumbra and reflected light share world coordinates.
export const common=`
  uniform float enhanced;
  uniform vec3 keyLight,keyColor,fillColor;
  uniform sampler2DShadow depthAtlas;
  uniform mat4 sunMatrix;
  #ifdef ACTOR_SHADOW
  uniform sampler2DShadow actorDepthAtlas;
  uniform mat4 actorSunMatrix;
  uniform float hasActorShadow;
  #endif
  #ifndef SHADOW_TAPS
  #define SHADOW_TAPS 9
  #endif
  #ifndef FINISH_QUALITY
  #define FINISH_QUALITY 2
  #endif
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
  #ifdef ACTOR_SHADOW
  float actorVisibility(vec3 w,vec3 N,float radius){
    if(hasActorShadow<.5)return 1.;
    vec3 q=(actorSunMatrix*vec4(w+.008*N,1.)).xyz*.5+.5;
    if(q.z<=0.||q.z>=1.||any(greaterThan(abs(q.xy-.5),vec2(.49))))return 1.;
    float cosine=abs(dot(N,keyLight));
    float bias=mix(.0016,.0004,smoothstep(.04,.55,cosine));
    #if SHADOW_TAPS >= 4
    float width=radius/512.;
    float sum=textureLod(actorDepthAtlas,vec3(q.xy+vec2(-.5,-.5)*width,q.z-bias),0.)
             +textureLod(actorDepthAtlas,vec3(q.xy+vec2(.5,-.5)*width,q.z-bias),0.)
             +textureLod(actorDepthAtlas,vec3(q.xy+vec2(-.5,.5)*width,q.z-bias),0.)
             +textureLod(actorDepthAtlas,vec3(q.xy+vec2(.5,.5)*width,q.z-bias),0.);
    float vis=sum*.25;
    #else
    float vis=textureLod(actorDepthAtlas,vec3(q.xy,q.z-bias),0.);
    #endif
    return mix(vis,1.,smoothstep(.42,.49,max(abs(q.x-.5),abs(q.y-.5))));
  }
  #endif
  float sampleStaticShadow(vec3 q,vec3 basis,vec3 N,float radius){
    if(any(greaterThan(abs(q.xy-.5),vec2(.495))))return 1.;
    float cosine=abs(dot(N,keyLight));
    float bias=mix(.00056,.00012,smoothstep(.04,.55,cosine));
    #if SHADOW_TAPS <= 1
    float vis=textureLod(depthAtlas,vec3(q.xy,q.z-bias),0.);
    #elif SHADOW_TAPS <= 4
    vec2 slope=basis.xy*3.15/max(.17,cosine);
    float width=radius/2048.;
    float sum=tap(q,vec2(-.72,-.38)*width,bias,slope)
             +tap(q,vec2(.38,-.72)*width,bias,slope)
             +tap(q,vec2(.72,.38)*width,bias,slope)
             +tap(q,vec2(-.38,.72)*width,bias,slope);
    float vis=sum*.25;
    #else
    vec2 slope=basis.xy*3.15/max(.17,cosine);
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
    float vis=sum/9.;
    #endif
    return mix(vis,1.,smoothstep(.415,.493,max(abs(q.x-.5),abs(q.y-.5))));
  }
  // Slope compensation for the receiving plane matters at grazing light.
  float visibility(vec3 w,vec3 N,float radius){
    vec3 q=(sunMatrix*vec4(w+.005*N,1.)).xyz*.5+.5;
    vec3 basis=mat3(sunMatrix)*N;
    float vis=sampleStaticShadow(q,basis,N,radius);
    #ifdef ACTOR_SHADOW
    vis=min(vis,actorVisibility(w,N,radius));
    #endif
    return vis;
  }
  float visibilityPre(vec3 sunPos,vec3 basis,vec3 w,vec3 N,float radius){
    vec3 q=sunPos+.0025*basis;
    float vis=sampleStaticShadow(q,basis,N,radius);
    #ifdef ACTOR_SHADOW
    vis=min(vis,actorVisibility(w,N,radius));
    #endif
    return vis;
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

export const illumination=`
  if(enhanced>.5){
    vec3 V=normalize(cameraPosition-p);
    vec3 H=normalize(L+V);
    float ndv=clamp(dot(N,V),0.,1.);
    float fres=pow(1.-ndv,3.);
    float edge=fres*(.21+.79*clamp(dotP+.6,0.,1.));
    float height=clamp(p.y*.21,0.,1.);
    float uplight=clamp(.4+.51*N.y+.16*dotP,0.,1.);
    float silhouette=smoothstep(-.18,.11,dotP);
    float uvSun=exposed*silhouette;
    float light=uvSun*(.63+.37*max(dotP,0.));

    #ifdef ZONE_EXTERIOR
    if(i==14){
      if(val>1.5)c=mix(vec3(1.,.888,.60),vec3(1.,.99,.77),moon);
      else if(val<-.2)c=mix(vec3(.67,.61,.48)*fillColor,vec3(1.,.988,.851),.46+.51*uvSun+.2*N.y);
      else c=mix(vec3(1.,.883,.53),vec3(.93,1.,1.),moon*.52);
    }else{
      c=mix(darks[i]*vec3(.51,.64,.79),lights[i]*.965,clamp(.35+dotP*.61+.16*N.y,0.,1.));
      c+=.15*keyColor*edge;
    }
    #elif defined(ZONE_FOLIAGE)
    if(i==4){
      #if FINISH_QUALITY >= 2
      float crown=field(p.xy*vec2(1.8,3.85)+p.z*vec2(.7,.41));
      #else
      float crown=ripples(p.xy*vec2(1.8,3.85)+p.z*vec2(.7,.41));
      #endif
      float patches=smoothstep(.519,.61,crown+.21*dotP+.16*N.y);
      float trans=clamp(.16+N.y*.29+.33*dotP+patches*.25+.26*exposed+val,0.,1.);
      trans+=.24*height+.067*(patches-.5);
      c=mix(darks[i]*vec3(.62,.49,.63),lights[i]*.994,clamp(trans,0.,1.));
      c+=keyColor*.146*smoothstep(.37,.79,crown)*height;
      c+=lights[i]*(.18*edge+.16*patches*uvSun+.06*height);
      c+=keyColor*exposed*(.24*edge+.13*smoothstep(.62,.79,crown));
    }else{
      c=mix(darks[i]*.65,lights[i]*keyColor,clamp(.11+.19*uplight+.61*light+val,0.,1.));
      c+=edge*.15*keyColor;
    }
    #else
    float towards=pow(max(0.,dot(-V,L)),8.);
    float pulse=.92+.08*sin(clock*2.14);

// Only transmit the tree's shadow within the window openings. Wall shadows stay solid.
    #ifndef ZONE_LIVING
    if(!originalModel && N.y>.58 && exposed<1. && p.z>-2.4 && p.z<4.03 && p.y<1.3){
      vec3 windowHit=p+L*((-2.6-p.z)/L.z);
      vec2 m=abs((windowHit.xy-vec2(.65,1.71))/vec2(1.93,.96));
      float inside=1.-smoothstep(.96,1.,max(m.x,m.y));
      if(inside>.001){
        vec3 canopy=p+L*((-4.65-p.z)/L.z);
        float foliage=1.-smoothstep(.74,1.22,length((canopy.xy-vec2(-1.366,2.276))/vec2(1.98,1.16)));
        if(foliage>.001){
          vec2 leafUV=canopy.xy*vec2(6.2,8.4)+sin(clock*.72+p.zx*1.36)*.052;
          float opening=smoothstep(.516,.687,field(leafUV));
          light+=inside*foliage*opening*(1.-exposed)*.84;
        }
      }
      vec3 sideHit=p+L*((-3.4-p.x)/L.x);
      vec2 ms=abs((sideHit.zy-vec2(-.99,1.82))/vec2(1.22,.732));
      float westMask=1.-smoothstep(.965,1.,max(ms.x,ms.y));
      if(westMask>.001){
        vec3 lateral=p+L*((-5.899-p.x)/L.x);
        float west=westMask*(1.-smoothstep(.88,1.3,length((lateral.zy-vec2(-3.63,2.41))/vec2(2.1,1.3))));
        if(west>.001){
          float vents=smoothstep(.45,.686,field(lateral.zy*vec2(5.34,7.9)+sin(clock*.62+p.zx*1.36)*.046));
          light+=west*vents*(1.-exposed)*.92;
        }
      }
    }
    #endif
    #ifndef ZONE_BEDROOM
    #ifndef ZONE_LIVING
    else
    #endif
    if(!originalModel && N.y>.58 && exposed<1. && p.z>=4.03 && p.z<11.0 && p.x>-4.45 && p.x<4.4 && p.y<1.4){
      vec3 westHit=p+L*((-4.42-p.x)/L.x);
      vec2 mw=abs((westHit.zy-vec2(7.62,1.65))/vec2(2.48,1.12));
      float insideW=1.-smoothstep(.96,1.,max(mw.x,mw.y));
      if(insideW>.001){
        vec3 canopyW=p+L*((-6.25-p.x)/L.x);
        float foliageW=1.-smoothstep(.72,1.34,length((canopyW.zy-vec2(7.85,2.25))/vec2(2.65,1.45)));
        if(foliageW>.001){
          vec2 leafW=canopyW.zy*vec2(4.9,7.1)+sin(clock*.58+p.zx*1.25)*.048;
          float openW=smoothstep(.47,.69,field(leafW));
          light+=insideW*foliageW*openW*(1.-exposed)*.88;
        }
      }
    }
    #endif

    if(i==0||i==1||i==11||i==12){
      vec3 fill=darks[i]*fillColor*(.68+.24*uplight+.16*height);
      vec3 lit=lights[i]*keyColor;
      float surfaceLight=smoothstep(.0,1.,light*.92+.124+.03*val);
      c=mix(fill,lit,surfaceLight);
      float bounce=pow(clamp(.85+.14*N.x+.26*N.y,0.,1.),1.2);
      #ifdef ZONE_LIVING
      float windowSky=exp(-.16*length(p-vec3(-4.42,1.68,7.62)));
      #elif defined(ZONE_BEDROOM)
      float windowSky=exp(-.18*length(p-vec3(.64,1.82,-2.5)));
      #else
      float windowSky=max(exp(-.18*length(p-vec3(.64,1.82,-2.5))),exp(-.16*length(p-vec3(-4.42,1.68,7.62))));
      #endif
      c=mix(c,.72*lights[i]+.28*sky[1],(.115+.39*height+.44*windowSky)*bounce*(1.-uvSun)*(.91-.48*moon));
      c+=vec3(.018,.032,.044)*(1.-height)*(1.-max(0.,N.y));
      c+=keyColor*edge*.11*uvSun;
      if(i==11)c*=.91;
      c+=val*vec3(.138,.134,.124);
      if(N.y>.92 && abs(p.y)<.012){
        vec2 uv=p.xz*vec2(.52,4.55);
        uv.x+=hash(vec2(floor(uv.y),3.));
        vec2 seam=.5-abs(fract(uv)-.5);
        vec2 w=max(fwidth(uv),vec2(.0001));
        vec2 ink=1.-smoothstep(vec2(0.),w+vec2(.003,.016),seam);
        c=mix(c,lights[2]*vec3(1.,.91,.84),.11+.21*light);
        #if FINISH_QUALITY >= 2
        float plankVar=field(uv*vec2(3.3,7.));
        #else
        float plankVar=ripples(uv*vec2(3.3,7.));
        #endif
        c*=.87+.079*hash(floor(uv))+.091*plankVar;
        c*=1.-.165*max(ink.x,ink.y);
        c+=keyColor*pow(max(0.,dot(N,H)),16.)*.048*light;
      }
    }else if(i==5||i==6){
      c=mix(darks[i]*.65,lights[i]*keyColor,clamp(.11+.19*uplight+.61*light+val,0.,1.));
      c+=edge*.15*keyColor;
      if(i==5){
        #if FINISH_QUALITY >= 2
        c+=keyColor*.061*smoothstep(.47,.71,field(vec2(p.x*7.+p.z*4.,p.y*1.34)));
        #else
        c+=keyColor*.061*smoothstep(.47,.71,ripples(vec2(p.x*7.+p.z*4.,p.y*1.34)));
        #endif
      }else{
        c*=.71+.29*smoothstep(.0,.29,p.y);
      }
    }else if(i==2){
      c=mix(darks[i]*.76,lights[i],clamp(.18+.43*light+.22*uplight+.38*val,0.,1.));
      c+=vec3(.22,.146,.035)*edge;
      c+=vec3(.30,.23,.13)*pow(max(0.,dot(H,N)),11.)*exposed;
    }else if(i==3){
      float tint3=.32+.27*day+.15*dotP;
      c=mix(darks[3],lights[3],clamp(tint3+val,0.,1.))+vec3(.04,.08,.08)*moon;
      c*=.81+.35*light+.14*height;
    }else if(i==10){
      float tint10=.14+.39*smoothstep(.14,.26,dotP)+.26*dotP;
      c=mix(darks[10],lights[10],clamp(tint10+val,0.,1.));
      if(val>.9)c=mix(vec3(.54,.71,.76),vec3(.97,.982,.96),smoothstep(.06,.16,dotP)*.7+.3*max(0.,N.y));
      c*=.87+.14*light+.12*uplight;
      c+=edge*keyColor*.41;
      c*=.84+.16*smoothstep(.0,.47,p.y);
    }else if(i==4){
      #if FINISH_QUALITY >= 2
      float crown=field(p.xy*vec2(1.8,3.85)+p.z*vec2(.7,.41));
      #else
      float crown=ripples(p.xy*vec2(1.8,3.85)+p.z*vec2(.7,.41));
      #endif
      float patches=smoothstep(.519,.61,crown+.21*dotP+.16*N.y);
      float trans=clamp(.16+N.y*.29+.33*dotP+patches*.25+.26*exposed+val,0.,1.);
      trans+=.24*height+.067*(patches-.5);
      c=mix(darks[i]*vec3(.62,.49,.63),lights[i]*.994,clamp(trans,0.,1.));
      c+=keyColor*.146*smoothstep(.37,.79,crown)*height;
      c+=lights[i]*(.18*edge+.16*patches*uvSun+.06*height);
      c+=keyColor*exposed*(.24*edge+.13*smoothstep(.62,.79,crown));
    }else if(i==9){
      c=mix(darks[9]*.76,lights[9]*1.14,clamp(.44+.38*N.y+.44*dotP,0.,1.));
      c+=.36*vec3(.35,.98,1.)*(fres+.53*exp(-abs(p.y-2.63)*2.9))*pulse;
    }else if(i==14){
      if(val>1.5)c=mix(vec3(1.,.888,.60),vec3(1.,.99,.77),moon);
      else if(val<-.2)c=mix(vec3(.67,.61,.48)*fillColor,vec3(1.,.988,.851),.46+.51*uvSun+.2*N.y);
      else c=mix(vec3(1.,.883,.53),vec3(.93,1.,1.),moon*.52);
    }else{
      c=mix(darks[i]*vec3(.51,.64,.79),lights[i]*.965,clamp(.35+dotP*.61+.16*N.y,0.,1.));
      c+=.15*keyColor*edge;
    }

// Local occlusion in metres. Large shadows still use the cached depth pass.
    #ifndef ZONE_LIVING
    if(p.z>-3.1 && p.z<4.03 && p.x<5.8 && p.x>-3.51){
      if(p.y<.055&&N.y>.7){
        vec2 bed=max(abs(p.xz-vec2(-2.05,-.25))-vec2(1.05,1.59),0.);
        vec2 desk=max(abs(p.xz-vec2(.74,-1.52))-vec2(.29,.34),0.);
        ao*=1.-.57*exp(-6.*length(bed));
        ao*=1.-.55*exp(-7.*length(desk));
        ao*=1.-.36*exp(-3.9*sq(length(p.xz-vec2(1.91,-.13))));
        ao*=1.-.39*exp(-9.*max(0.,p.z+2.29));
        ao*=1.-.41*exp(-12.*max(0.,3.34-abs(p.x)));
        if(i==3){
          vec2 q=abs(p.xz-vec2(-.15,.25));
          float edgeDist=min(2.375-q.x,1.275-q.y);
          float edging=1.-smoothstep(.004,.009,min(abs(edgeDist-.071),abs(edgeDist-.129)));
          float woven=abs(fract((q.x+q.y)*7.)-.5);
          c=mix(c,lights[1],.47*edging+.36*step(.08,edgeDist)*step(edgeDist,.12)*step(woven,.22));
          #if FINISH_QUALITY >= 2
          c*=.96+.045*field(p.xz*26.);
          #else
          c*=.96+.045*ripples(p.xz*26.);
          #endif
          vec2 polar=p.xz-vec2(.343,.232);
          float r=length(polar);
          float phi=atan(polar.y,polar.x);
          float compass=min(abs(r-.623),abs(r-.682));
          float ring=1.-smoothstep(.003,.006+fwidth(r),compass);
          float rose=pow(.5+.5*cos(8.*phi),6.);
          float ray=.15+.415*rose*(.773+.227*cos(4.*phi));
          float star=1.-smoothstep(.0,.017+fwidth(r),abs(ray-r));
          float marks=step(.632,r)*step(r,.669)*smoothstep(.54,.9,cos(phi*48.));
          c=mix(c,lights[2]*mix(.446,.96,light),.58*max(star,max(marks,ring)));
          c=mix(c,lights[1]*.727,.215*(1.-smoothstep(ray-.006,ray,r)));
          c*=.78+.22*smoothstep(.12,.72,p.z+1.25);
        }
      }
      if(!originalModel&&N.y>.87&&abs(p.y-.87)<.004){
        vec2 base=max(abs(p.xz-vec2(1.78,-1.66))-vec2(.26,.095),0.);
        vec2 kb=max(abs(p.xz-vec2(1.68,-1.19))-vec2(.386,.104),0.);
        ao*=1.-.32*exp(-14.*length(base))-.44*exp(-28.*length(kb));
        ao*=1.-.49*exp(-7.*length(p.xz-vec2(2.83,-1.4)));
        ao*=1.-.45*exp(-10.*length(p.xz-vec2(.62,-1.57)));
      }
      if(i==5)c=mix(c,lights[2],.09+.13*uplight+.16*light+.1*val);
      if(i==3||i==6||i==5||i==10)c+=sky[1]*.052*uplight+keyColor*.14*light;
      if(i==3&&val>0.5)c=mix(c,lights[1],.32);
      if(i==10&&val<-.39)c*=.56;
      if(i==4&&val<-.6)c=mix(vec3(.63,.176,.14),vec3(1.,.61,.34),.36*uplight+.54*light);
      if(i==14&&val>1.5)c=vec3(1.,.862,.565);
      // Room bounce, occlusion under the desk and the near-wall falloff.
      if(i!=14&&i!=9){
        vec3 bedL=originalModel?vec3(-.55,1.67,-1.55)-p:vec3(-.55,1.46,-1.55)-p;
        float b2=dot(bedL,bedL);
        vec3 deskL=originalModel?vec3(.42,1.93,-1.46)-p:vec3(.425,1.492,-1.61)-p;
        float d2=dot(deskL,deskL);
        vec3 entryL=vec3(4.26,2.26,-.3)-p;
        float e2=dot(entryL,entryL);
        float pools=(1./(1.+4.1209*b2))*max(.085,.29+.71*dot(N,bedL)*inversesqrt(b2+1e-6))
                   +(1./(1.+7.0225*d2))*max(.065,.22+.78*dot(N,deskL)*inversesqrt(d2+1e-6))
                   +(1./(1.+2.2201*e2))*max(0.,.23+.77*dot(N,entryL)*inversesqrt(e2+1e-6));
        vec3 warmth=vec3(1.,.532,.183);
        float ambient=smoothstep(-.22,2.56,p.y);
        float direct=max(light,.05);
        float indirect=clamp(1.-.926*direct,0.,1.);
        float cavity=exp(-.7*abs(p.x-1.85))*smoothstep(.24,1.18,-p.z)*(1.-smoothstep(.55,.89,p.y));
        float ceiling=smoothstep(2.39,2.866,p.y);
        c*=1.-indirect*(.212-.19*ambient+.23*moon+.255*ceiling+.49*cavity);
        c*=1.-.112*(1.-uplight);
        c+=light*vec3(.18,.162,.068)*(.97-.69*moon);
        c+=vec3(.075,.061,.043)*exp(-1.98*abs(p.y-1.51))*(1.-moon);
        c+=vec3(.061,.12,.19)*exp(-1.93*abs(p.z+2.3))*uplight;
        if(p.x<-1.4)c+=vec3(.113,.092,.039)*exp(-1.91*abs(p.x+3.31))*(1.-moon);
        c+=warmth*pools*(.52+1.25*moon);
      }
      vec3 screenL=originalModel?vec3(1.75,1.95,-1.3)-p:vec3(1.78,1.39,-1.46)-p;
      float s2=dot(screenL,screenL);
      c+=vec3(.05,.52,.61)*pulse*(1./(1.+7.5625*s2))*(.28+.72*max(0.,dot(N,screenL)*inversesqrt(s2+1e-6)))*(.37+.72*moon);
      ao*=1.-.25*exp(-p.y*7.)*(1.-max(N.y,0.));
      if(p.z<-2.49)ao*=1.-.21*exp(-11.*abs(p.y-2.81));
      if(i==3 && val>.12 && p.x>1.26&&p.x<2.2&&p.y>.53&&p.y<1.31&&p.z>-.51){
        float u=dot(p.xz-vec2(1.765,-.13),vec2(.925,.38));
        c*=.908+.092*smoothstep(-.35,.33,u)+.146*smoothstep(.66,1.21,p.y);
        c*=1.-.137*exp(-sq(sin(u*31.4)*4.5));
      }
      if(i==12 && val<-.26 && N.y>.82){
        c*=.954+.053*sin(p.z*21.4)*cos((p.x+2.05)*11.);
        c+=vec3(.026,.041,.047);
      }
      float window=exp(-.56*abs(p.z+2.54)-.28*abs(p.x-.68));
      c+=vec3(.119,.078,.036)*window*(1.-moon)*(.31+.69*uplight);
      c+=vec3(.08,.075,.027)*smoothstep(.074,.79,light)*(1.-moon);
      if(i!=14)c*=1.-.18*(1.-smoothstep(.0,.12,abs(p.y-.88)))*smoothstep(.5,.77,p.z*-.96)*step(p.x,-1.);
      c*=ao;
      c+=towards*keyColor*.053*smoothstep(1.2,5.,len);
    }
    #endif
    #ifndef ZONE_BEDROOM
    #ifndef ZONE_LIVING
    else if(p.z>=4.03 && p.z<11.28 && p.x>-4.65 && p.x<4.65 && p.y<3.2)
    #else
    if(p.z>=3.94 && p.z<11.28 && p.x>-4.65 && p.x<4.65 && p.y<3.2)
    #endif
    {
      // Expanded Living Room: rich midnight blue depth paired with controlled golden pools over the photo table.
      if(p.y<.055&&N.y>.7){
        vec2 tbl=max(abs(p.xz-vec2(.18,7.52))-vec2(2.14,.98),0.);
        vec2 sofa=max(abs(p.xz-vec2(.18,10.28))-vec2(1.78,.56),0.);
        vec2 chair=max(abs(p.xz-vec2(3.47,10.20))-vec2(.68,.66),0.);
        vec2 shelf=max(abs(p.xz-vec2(4.21,7.64))-vec2(.25,1.86),0.);
        vec2 giantP=max(abs(p.xz-vec2(-2.57,4.58))-vec2(.92,.44),0.);
        ao*=1.-.50*exp(-4.8*length(tbl));
        ao*=1.-.54*exp(-6.2*length(sofa));
        ao*=1.-.46*exp(-6.0*length(chair));
        ao*=1.-.46*exp(-7.2*length(shelf));
        ao*=1.-.52*exp(-6.2*length(giantP));
        ao*=1.-.36*exp(-10.*max(0.,4.48-abs(p.x)));
        ao*=1.-.36*exp(-10.*max(0.,11.06-p.z));
        if(i==3){
          vec2 q=abs(p.xz-vec2(.18,7.52));
          float edgeDist=min(3.01-q.x,1.679-q.y);
          float border=1.-smoothstep(.004,.010,min(abs(edgeDist-.085),abs(edgeDist-.155)));
          float inner=1.-smoothstep(.004,.010,abs(edgeDist-.29));
          float woven=abs(fract((q.x+q.y)*6.5)-.5);
          c=mix(c,lights[1],.42*border+.26*inner+.30*step(.095,edgeDist)*step(edgeDist,.145)*step(woven,.22));
          #if FINISH_QUALITY >= 2
          c*=.95+.05*field(p.xz*24.);
          #else
          c*=.95+.05*ripples(p.xz*24.);
          #endif
          vec2 corner=abs(q-vec2(2.71,1.38));
          float motif=1.-smoothstep(.005,.011,abs(max(corner.x,corner.y)-.10));
          c=mix(c,lights[2]*mix(.52,.94,light),.46*motif*step(edgeDist,.34));
        }
      }
      // Subtle contact occlusion on the giant photo table top under props.
      if(!originalModel && N.y>.84 && abs(p.y-.827)<.022 && abs(p.x-.18)<2.24 && abs(p.z-7.52)<1.06){
        vec2 mp=max(abs(p.xz-vec2(-1.56,6.94))-vec2(.17,.17),0.);
        vec2 bk=max(abs(p.xz-vec2(1.38,7.98))-vec2(.22,.16),0.);
        ao*=1.-.46*exp(-14.*length(mp));
        ao*=1.-.38*exp(-14.*length(bk));
        ao*=1.-.44*exp(-9.*length(p.xz-vec2(-1.58,8.12)));
        ao*=1.-.46*exp(-11.*length(p.xz-vec2(1.84,6.92)));
      }
      if(i==5)c=mix(c,lights[2],.07+.11*uplight+.14*light+.08*val);
      if(i==3||i==6||i==5||i==10)c+=sky[1]*.048*uplight+keyColor*.13*light;
      if(i==3&&val>0.5)c=mix(c,lights[1],.32);
      if(i==10&&val<-.39)c*=.56;
      if(i==4&&val<-.6)c=mix(vec3(.63,.176,.14),vec3(1.,.61,.34),.36*uplight+.54*light);
      if(i==14&&val>1.5)c=vec3(1.,.862,.565);
      // Focused warm pools over the photo table & reading corner; shared dot/inversesqrt avoids 11 redundant ops!
      if(i!=14&&i!=9){
        vec3 pendL=vec3(-.78,1.98,7.52)-p; float pl2=dot(pendL,pendL); float plInv=inversesqrt(pl2+1e-6);
        vec3 pendC=vec3(.18,1.98,7.52)-p;  float pc2=dot(pendC,pendC); float pcInv=inversesqrt(pc2+1e-6);
        vec3 pendR=vec3(1.14,1.98,7.52)-p; float pr2=dot(pendR,pendR); float prInv=inversesqrt(pr2+1e-6);
        vec3 taskL=vec3(-1.28,1.29,taskLampZ)-p; float tl2=dot(taskL,taskL); float tlInv=inversesqrt(tl2+1e-6);
        vec3 floorL=vec3(-1.94,1.72,10.27)-p; float fl2=dot(floorL,floorL); float flInv=inversesqrt(fl2+1e-6);
        vec3 wallL=vec3(-.15,2.22,4.28)-p; float wl2=dot(wallL,wallL); float wlInv=inversesqrt(wl2+1e-6);
        float coneL=smoothstep(-.25,.75,pendL.y*plInv);
        float coneC=smoothstep(-.25,.75,pendC.y*pcInv);
        float coneR=smoothstep(-.25,.75,pendR.y*prInv);
        float rawPools=
           .54*(1./(1.+2.1025*pl2))*(.28+.72*coneL)*max(.10,.26+.74*dot(N,pendL)*plInv)
          +.62*(1./(1.+1.9044*pc2))*(.28+.72*coneC)*max(.10,.26+.74*dot(N,pendC)*pcInv)
          +.54*(1./(1.+2.1025*pr2))*(.28+.72*coneR)*max(.10,.26+.74*dot(N,pendR)*prInv)
          +.56*(1./(1.+6.0025*tl2))*max(.08,.22+.78*dot(N,taskL)*tlInv)
          +.68*(1./(1.+2.7225*fl2))*max(.08,.24+.76*dot(N,floorL)*flInv)
          +.34*(1./(1.+3.8025*wl2))*max(.05,.24+.76*dot(N,wallL)*wlInv);
        float pools=rawPools/(1.+.68*rawPools);
        vec3 warmth=vec3(1.,.545,.205);
        float ambient=smoothstep(-.22,2.56,p.y);
        float direct=max(light,.05);
        float indirect=clamp(1.-.926*direct,0.,1.);
        float underTable=exp(-1.1*length(max(abs(p.xz-vec2(.18,7.52))-vec2(1.95,.82),0.)))*(1.-smoothstep(.45,.82,p.y));
        float ceiling=smoothstep(2.39,2.87,p.y);
        c*=1.-indirect*(.212-.18*ambient+.235*moon+.26*ceiling+.45*underTable);
        c*=1.-.108*(1.-uplight);
        c+=light*vec3(.17,.155,.068)*(.96-.66*moon);
        c+=vec3(.072,.059,.042)*exp(-1.90*abs(p.y-1.48))*(1.-moon);
        float westBounce=exp(-.52*abs(p.x+4.42)-.14*abs(p.z-7.62));
        c+=vec3(.055,.114,.198)*westBounce*(.36+.64*uplight)*(.65+.55*moon);
        c+=vec3(.105,.076,.038)*westBounce*(1.-moon)*(.32+.68*uplight);
        c+=warmth*pools*(.38+.88*moon);
      }
      // Subtle cyan standby glow from mini 3D printer on table and corner giant 3D printer.
      vec3 miniPL=vec3(-1.56,.99,6.94)-p; float mp2=dot(miniPL,miniPL);
      vec3 giantPL=vec3(-2.62,1.52,4.76)-p; float gp2=dot(giantPL,giantPL);
      float cyanPools=
         .88*(1./(1.+10.89*mp2))*(.26+.74*max(0.,dot(N,miniPL)*inversesqrt(mp2+1e-6)))
        +1.18*(1./(1.+2.4964*gp2))*(.26+.74*max(0.,dot(N,giantPL)*inversesqrt(gp2+1e-6)));
      c+=vec3(.06,.54,.64)*pulse*cyanPools*(.38+.82*moon);
      ao*=1.-.24*exp(-p.y*7.)*(1.-max(N.y,0.));
      c+=vec3(.075,.070,.028)*smoothstep(.08,.79,light)*(1.-moon);
      c*=ao;
      c+=towards*keyColor*.048*smoothstep(1.2,5.,len);
    }
    #endif

// Apply real-world scales in metres. A mipmapped tile keeps the fine fibres stable
// when the camera moves, and suppresses fine grain when it becomes sub-pixel.
    if(!originalModel && p.y>-.22 && p.y<3.36 && p.x>-4.73 && p.x<5.94 && p.z>-2.9 && p.z<11.26){
      vec3 ax=abs(N);
      vec2 uv=ax.y>.62?p.xz:(ax.x>ax.z?p.zy:p.xy);
      bool floorBoard=i==0&&N.y>.91&&abs(p.y)<.012;
      bool cloth=(i==12&&val<-.21)||(i==3&&val>-.28)
        ||(i==1&&val>.055&&val<.29)||(i==4&&val<-.65);
      if(i==5||floorBoard){
        vec2 q=uv*vec2(.72,1.64);
        float board=floor(q.y*2.72);
        float tone=hash(vec2(board,2.11))-.5;
        if(floorBoard)q.x+=tone*1.916;
        #ifndef ZONE_LIVING
        else if(ax.z>.69&&abs(p.z+1.752)<.024&&p.x<-.89)q=q.yx;
        #endif
        vec4 oak=texture2D(swatch,q);
        float grain=oak.r-.5;
        #if FINISH_QUALITY >= 2
        float pore=texture2D(swatch,q*vec2(1.64,2.4)).a-.5;
        #else
        float pore=oak.a-.5;
        #endif
        float fibre=grain*.66+pore*.22;
        if(floorBoard){
          c=mix(c,vec3(.933,.704,.494)*(.57+.49*light+.21*uplight),.235*(1.-.65*moon));
          c+=vec3(.053,.029,.012)*tone;
          c*=1.+.72*fibre;
        }else{
          c*=vec3(1.045,.964,.905)+vec3(.96,1.12,1.22)*fibre;
          c+=vec3(.090,.050,.034)*smoothstep(.06,.293,grain)*(.36+.64*uplight);
          float sheen=pow(clamp(dot(H,N),0.,1.),6.)*(.012+.026*oak.a)*(.2+.8*light);
          c+=sheen*keyColor;
        }
      }else if(i==2||i==10){
        float brush=texture2D(swatch,uv*vec2(1.9,2.2)).a-.5;
        vec3 r=reflect(-V,N);
        float strip=exp(-sq((r.y-.31+brush*.045)*7.))+.42*exp(-sq((r.y+.48)*20.));
        if(i==2){
          c=c*vec3(.97,.927,.856)*(1.+brush*.26)+vec3(.14,.095,.046)*strip;
          c+=keyColor*(.010+.038*light)*max(0.,r.y);
        }else{
          #if FINISH_QUALITY >= 2
          float bead=texture2D(swatch,uv*3.4).b-.5;
          #else
          float bead=brush*.65;
          #endif
          c*=1.+brush*.15+bead*.12;
          c+=strip*vec3(.026,.032,.040)*(.58+.42*uplight);
        }
      }else if(cloth){
        bool rug=p.y<.06&&N.y>.68;
        bool drape=(p.z<-2.08&&i==1&&abs(val-.09)<.004)
          ||(p.x<-3.88&&p.z>4.6&&p.z<10.55&&(i==1||i==11||i==12));
        vec2 q=uv*(rug?1.85:2.85);
        if(drape)q=vec2(p.x+p.z*.38,p.y)*2.45;
        vec4 yarn=texture2D(swatch,q);
        #if FINISH_QUALITY >= 2
        vec4 linen=texture2D(swatch,uv*vec2(.56,.68));
        c*=1.+(yarn.g-.5)*.46+(linen.g-.5)*.14+(linen.b-.5)*.13;
        #else
        c*=1.+(yarn.g-.5)*.54+(yarn.b-.5)*.15;
        #endif
        c+=vec3(.064,.072,.078)*pow(1.-ndv,2.2)*(.68+.42*yarn.g);
        if(rug)c=mix(c,c.gbr*.64+c*.36,.069);
        #ifndef ZONE_LIVING
        // Stitched, quilted chevrons on the bedspread.
        if(i==12&&val<-.26&&p.z<1.65&&p.x<-.885&&p.y>.41){
          vec2 stitch=vec2(p.x+2.05,p.z+max(0.,1.03-p.y)*.925);
          vec2 seam=(stitch*mat2(1.,1.,1.,-1.))*3.47;
          vec2 dist=abs(fract(seam)-.5);
          float line=min(dist.x,dist.y);
          float soft=min(.09,fwidth(line));
          c*=1.-.13*(1.-smoothstep(.0,.047+soft,line));
          c+=vec3(.04,.056,.061)*(1.-smoothstep(.0,.054+soft,abs(line-.069)));
          float thread=.5+.5*cos((dist.x+dist.y)*125.6637);
          c+=vec3(.084,.106,.118)*(1.-smoothstep(.0,.016+soft,line))*thread*(1.-smoothstep(.008,.029,soft));
        }
        #endif
        if(drape){
           float warp=cos((p.z<4.0?p.x:p.z)*71.+(p.z<4.0?p.z:p.x)*12.);
           c*=1.+.024*warp;
           c=mix(c,lights[1],.075+.11*light);
        }
      }else if(i==1&&val>=.3){
        vec4 sheet=texture2D(swatch,uv*3.4);
        c*=vec3(1.024,.996,.940)*(1.+.26*(sheet.b-.5)+.13*(sheet.a-.5));
      }else if(i==0||i==1||i==11||i==12){
        vec4 plaster=texture2D(swatch,uv*.74);
        #if FINISH_QUALITY >= 2
        float tooth=texture2D(swatch,uv*2.82).b-.5;
        float tint=texture2D(swatch,uv*.28).b-.5;
        #elif FINISH_QUALITY == 1
        float tooth=plaster.a-.5;
        float tint=texture2D(swatch,uv*.28).b-.5;
        #else
        float tooth=plaster.a-.5;
        float tint=(plaster.b-.5)*.8;
        #endif
        float strength=i==0||i==12?1.08:.62;
        c*=1.+strength*(.235*(plaster.b-.5)+.115*tooth+.155*tint);
        c+=strength*vec3(.055,.030,.011)*tint;
        if(ax.y<.39){
          c*=1.-.082*exp(-5.8*max(0.,p.y-.122));
          c+=vec3(.036,.023,.011)*(.48+.52*light)*(1.-.74*moon);
        }
      }
    }
    #endif
  }
`
