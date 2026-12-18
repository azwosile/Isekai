// Local occlusion in metres. Large shadows still use the cached depth pass.
    if(p.z> -3.1 && p.z<4.03 && p.x<5.8 && p.x> -3.51){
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
          c*=.96+.045*field(p.xz*26.);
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
      if(i==5){
        c=mix(c,lights[2],.09+.13*uplight+.16*light+.1*val);
      }
      if(i==3||i==6||i==5||i==10)c+=sky[1]*.052*uplight+keyColor*.14*light;
      if(i==3&&val>0.5)c=mix(c,lights[1],.32);
      if(i==10&&val<-.39)c*=.56;
      if(i==4&&val<-.6)c=mix(vec3(.63,.176,.14),vec3(1.,.61,.34),.36*uplight+.54*light);
      if(i==14&&val>1.5)c=vec3(1.,.862,.565);
      // Two warm pools, cool monitor spill, and a dim utility light.
      vec3 bedL=originalModel?vec3(-.55,1.67,-1.55)-p:vec3(-.55,1.46,-1.55)-p;
      vec3 deskL=originalModel?vec3(.42,1.93,-1.46)-p:vec3(.425,1.492,-1.61)-p;
      vec3 entryL=vec3(4.26,2.26,-.3)-p;
      vec3 screenL=originalModel?vec3(1.75,1.95,-1.3)-p:vec3(1.78,1.39,-1.46)-p;
      float pools=fall(bedL*2.03)*max(.085,.29+.71*dot(N,normalize(bedL)))
         +fall(deskL*2.65)*max(.065,.22+.78*dot(N,normalize(deskL)))
         +fall(entryL*1.49)*max(0.,.23+.77*dot(N,normalize(entryL)));
      vec3 warmth=vec3(1.,.532,.183);
      // Room bounce, occlusion under the desk and the near-wall falloff.
      float ambient=smoothstep(-.22,2.56,p.y);
      float direct=max(light,.05);
      float indirect=clamp(1.-.926*direct,0.,1.);
      float cavity=exp(-.7*abs(p.x-1.85))*smoothstep(.24,1.18,-p.z)*(1.-smoothstep(.55,.89,p.y));
      float ceiling=smoothstep(2.39,2.866,p.y);
      if(i!=14&&i!=9){
        c*=1.-indirect*(.212-.19*ambient+.23*moon+.255*ceiling+.49*cavity);
        c*=1.-.112*(1.-uplight);
        c+=light*vec3(.18,.162,.068)*(.97-.69*moon);
        c+=vec3(.075,.061,.043)*exp(-1.98*abs(p.y-1.51))*(1.-moon);
        c+=vec3(.061,.12,.19)*exp(-1.93*abs(p.z+2.3))*uplight;
        if(p.x< -1.4)c+=vec3(.113,.092,.039)*exp(-1.91*abs(p.x+3.31))*(1.-moon);
        c+=warmth*pools*(.52+1.25*moon);
      }
      c+=vec3(.05,.52,.61)*pulse*fall(screenL*2.75)*(.28+.72*max(0.,dot(N,normalize(screenL))))*(.37+.72*moon);
      ao*=1.-.25*exp(-p.y*7.)*(1.-max(N.y,0.));
      if(p.z< -2.49)ao*=1.-.21*exp(-11.*abs(p.y-2.81));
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
    }else if(p.z>=4.03 && p.z<11.28 && p.x>-4.65 && p.x<4.65 && p.y<3.2){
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
          c*=.95+.05*field(p.xz*24.);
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
      if(i==5){
        c=mix(c,lights[2],.07+.11*uplight+.14*light+.08*val);
      }
      if(i==3||i==6||i==5||i==10)c+=sky[1]*.048*uplight+keyColor*.13*light;
      if(i==3&&val>0.5)c=mix(c,lights[1],.32);
      if(i==10&&val<-.39)c*=.56;
      if(i==4&&val<-.6)c=mix(vec3(.63,.176,.14),vec3(1.,.61,.34),.36*uplight+.54*light);
      if(i==14&&val>1.5)c=vec3(1.,.862,.565);
      // Focused warm pools over the photo table & reading corner; tighter falloff keeps midnight blue walls deep!
      vec3 pendL=vec3(-.78,1.98,7.52)-p;
      vec3 pendC=vec3(.18,1.98,7.52)-p;
      vec3 pendR=vec3(1.14,1.98,7.52)-p;
      vec3 taskL=vec3(-1.28,1.29,7.90)-p;
      vec3 floorL=vec3(-1.94,1.72,10.27)-p;
      vec3 wallL=vec3(-.15,2.22,4.28)-p;
      vec3 miniPL=vec3(-1.56,.99,6.94)-p;
      vec3 giantPL=vec3(-2.62,1.52,4.76)-p;
      // Downward-biased pendant cones illuminate the photo table cleanly without washing out the ceiling or far walls.
      float coneL=smoothstep(-.25,.75,normalize(pendL).y);
      float coneC=smoothstep(-.25,.75,normalize(pendC).y);
      float coneR=smoothstep(-.25,.75,normalize(pendR).y);
      float rawPools=
         .54*fall(pendL*1.45)*(.28+.72*coneL)*max(.10,.26+.74*dot(N,normalize(pendL)))
        +.62*fall(pendC*1.38)*(.28+.72*coneC)*max(.10,.26+.74*dot(N,normalize(pendC)))
        +.54*fall(pendR*1.45)*(.28+.72*coneR)*max(.10,.26+.74*dot(N,normalize(pendR)))
        +.56*fall(taskL*2.45)*max(.08,.22+.78*dot(N,normalize(taskL)))
        +.68*fall(floorL*1.65)*max(.08,.24+.76*dot(N,normalize(floorL)))
        +.34*fall(wallL*1.95)*max(.05,.24+.76*dot(N,normalize(wallL)));
      // Smooth soft-shoulder tone curve prevents oak tabletop from clipping to blown-out yellow-white!
      float pools=rawPools/(1.+.68*rawPools);
      vec3 warmth=vec3(1.,.545,.205);
      float ambient=smoothstep(-.22,2.56,p.y);
      float direct=max(light,.05);
      float indirect=clamp(1.-.926*direct,0.,1.);
      float underTable=exp(-1.1*length(max(abs(p.xz-vec2(.18,7.52))-vec2(1.95,.82),0.)))*(1.-smoothstep(.45,.82,p.y));
      float ceiling=smoothstep(2.39,2.87,p.y);
      if(i!=14&&i!=9){
        c*=1.-indirect*(.212-.18*ambient+.235*moon+.26*ceiling+.45*underTable);
        c*=1.-.108*(1.-uplight);
        c+=light*vec3(.17,.155,.068)*(.96-.66*moon);
        c+=vec3(.072,.059,.042)*exp(-1.90*abs(p.y-1.48))*(1.-moon);
        // Cool moonlight / sky bounce coming from the panoramic west window.
        float westBounce=exp(-.52*abs(p.x+4.42)-.14*abs(p.z-7.62));
        c+=vec3(.055,.114,.198)*westBounce*(.36+.64*uplight)*(.65+.55*moon);
        c+=vec3(.105,.076,.038)*westBounce*(1.-moon)*(.32+.68*uplight);
        c+=warmth*pools*(.38+.88*moon);
      }
      // Subtle cyan standby glow from mini 3D printer on table and corner giant 3D printer.
      float cyanPools=
         .88*fall(miniPL*3.3)*(.26+.74*max(0.,dot(N,normalize(miniPL))))
        +1.18*fall(giantPL*1.58)*(.26+.74*max(0.,dot(N,normalize(giantPL))));
      c+=vec3(.06,.54,.64)*pulse*cyanPools*(.38+.82*moon);
      ao*=1.-.24*exp(-p.y*7.)*(1.-max(N.y,0.));
      c+=vec3(.075,.070,.028)*smoothstep(.08,.79,light)*(1.-moon);
      c*=ao;
      c+=towards*keyColor*.048*smoothstep(1.2,5.,len);
    }
