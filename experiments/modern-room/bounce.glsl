float bounce=pow(clamp(.85+.14*N.x+.26*N.y,0.,1.),1.2);
      float windowSky=max(exp(-.18*length(p-vec3(.64,1.82,-2.5))),exp(-.16*length(p-vec3(-4.42,1.68,7.62))));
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
        c*=.87+.079*hash(floor(uv))+.091*field(uv*vec2(3.3,7.));
        c*=1.-.165*max(ink.x,ink.y);
        c+=keyColor*pow(max(0.,dot(N,H)),16.)*.048*light;
      }
