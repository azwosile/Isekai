// Only transmit the tree's shadow within the window openings. Wall shadows stay solid.
    if(!originalModel && N.y>.58 && exposed<1. && p.z> -2.4 && p.z<4.03 && p.y<1.3){
      vec3 windowHit=p+L*((-2.6-p.z)/L.z);
      vec3 canopy=p+L*((-4.65-p.z)/L.z);
      vec2 m=abs((windowHit.xy-vec2(.65,1.71))/vec2(1.93,.96));
      float inside=1.-smoothstep(.96,1.,max(m.x,m.y));
      float foliage=1.-smoothstep(.74,1.22,length((canopy.xy-vec2(-1.366,2.276))/vec2(1.98,1.16)));
      vec2 leafUV=canopy.xy*vec2(6.2,8.4)+sin(clock*.72+p.zx*1.36)*.052;
      vec3 sideHit=p+L*((-3.4-p.x)/L.x);
      vec3 lateral=p+L*((-5.899-p.x)/L.x);
      vec2 ms=abs((sideHit.zy-vec2(-.99,1.82))/vec2(1.22,.732));
      float west=(1.-smoothstep(.965,1.,max(ms.x,ms.y)))*(1.-smoothstep(.88,1.3,length((lateral.zy-vec2(-3.63,2.41))/vec2(2.1,1.3))));
      float vents=smoothstep(.45,.686,field(lateral.zy*vec2(5.34,7.9)+sin(clock*.62+p.zx*1.36)*.046));
      light+=west*vents*(1.-exposed)*.92;
      float opening=smoothstep(.516,.687,field(leafUV));
      light+=inside*foliage*opening*(1.-exposed)*.84;
    }else if(!originalModel && N.y>.58 && exposed<1. && p.z>=4.03 && p.z<11.0 && p.x>-4.45 && p.x<4.4 && p.y<1.4){
      vec3 westHit=p+L*((-4.42-p.x)/L.x);
      vec3 canopyW=p+L*((-6.25-p.x)/L.x);
      vec2 mw=abs((westHit.zy-vec2(7.62,1.65))/vec2(2.48,1.12));
      float insideW=1.-smoothstep(.96,1.,max(mw.x,mw.y));
      float foliageW=1.-smoothstep(.72,1.34,length((canopyW.zy-vec2(7.85,2.25))/vec2(2.65,1.45)));
      vec2 leafW=canopyW.zy*vec2(4.9,7.1)+sin(clock*.58+p.zx*1.25)*.048;
      float openW=smoothstep(.47,.69,field(leafW));
      light+=insideW*foliageW*openW*(1.-exposed)*.88;
    }
