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
        else if(ax.z>.69&&abs(p.z+1.752)<.024&&p.x<-.89)q=q.yx;
        vec4 oak=texture2D(swatch,q);
        float grain=oak.r-.5;
        float pore=texture2D(swatch,q*vec2(1.64,2.4)).a-.5;
        float fibre=grain*.66+pore*.22;
        if(floorBoard){
          // Shift grain by board without repeating knots on neighbouring planks.
          c=mix(c,vec3(.933,.704,.494)*(.57+.49*light+.21*uplight),.235*(1.-.65*moon));
          c+=vec3(.053,.029,.012)*tone;
          c*=1.+.72*fibre;
        }else{
          c*=vec3(1.045,.964,.905)+vec3(.96,1.12,1.22)*fibre;
          c+=vec3(.090,.050,.034)*smoothstep(.06,.293,grain)*(.36+.64*uplight);
          // Soft waxed timber sheen — broken by wood pores so it never reads as glossy plastic.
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
          // Matte anodized / powder-coated dark metal with fine bead-blast texture.
          float bead=texture2D(swatch,uv*3.4).b-.5;
          c*=1.+brush*.15+bead*.12;
          c+=strip*vec3(.026,.032,.040)*(.58+.42*uplight);
        }
      }else if(cloth){
        bool rug=p.y<.06&&N.y>.68;
        bool drape=(p.z< -2.08&&i==1&&abs(val-.09)<.004)
          ||(p.x<-3.88&&p.z>4.6&&p.z<10.55&&(i==1||i==11||i==12));
        vec2 q=uv*(rug?1.85:2.85);
        if(drape)q=vec2(p.x+p.z*.38,p.y)*2.45;
        vec4 yarn=texture2D(swatch,q);
        vec4 linen=texture2D(swatch,uv*vec2(.56,.68));
        c*=1.+(yarn.g-.5)*.46+(linen.g-.5)*.14+(linen.b-.5)*.13;
        // Soft velvety/powdery grazing falloff on woven cloth, zero plastic specular lobe.
        c+=vec3(.064,.072,.078)*pow(1.-ndv,2.2)*(.68+.42*yarn.g);
        if(rug)c=mix(c,c.gbr*.64+c*.36,.069);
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
        if(drape){
           float warp=cos((p.z<4.0?p.x:p.z)*71.+(p.z<4.0?p.z:p.x)*12.);
           c*=1.+.024*warp;
           c=mix(c,lights[1],.075+.11*light);
        }
      }else if(i==1&&val>=.3){
        // Matte cotton paper & book pages with fine cellulose tooth.
        vec4 sheet=texture2D(swatch,uv*3.4);
        c*=vec3(1.024,.996,.940)*(1.+.26*(sheet.b-.5)+.13*(sheet.a-.5));
      }else if(i==0||i==1||i==11||i==12){
        // Matte limewash plaster with subtle trowel variation; zero glossy shine.
        vec4 plaster=texture2D(swatch,uv*.74);
        float tooth=texture2D(swatch,uv*2.82).b-.5;
        float tint=texture2D(swatch,uv*.28).b-.5;
        float strength=i==0||i==12?1.08:.62;
        c*=1.+strength*(.235*(plaster.b-.5)+.115*tooth+.155*tint);
        c+=strength*vec3(.055,.030,.011)*tint;
        if(ax.y<.39){
          c*=1.-.082*exp(-5.8*max(0.,p.y-.122));
          c+=vec3(.036,.023,.011)*(.48+.52*light)*(1.-.74*moon);
        }
      }
    }
