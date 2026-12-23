'use strict';

// World coordinates in metres. +Z runs down the stage and +Y points up.
// A shared depth buffer handles both the road and the roadside geometry.
const World=(()=>{
  const vertex=`#version 300 es
    precision highp float;
    layout(location=0) in vec3 position;
    layout(location=1) in vec2 st;
    layout(location=2) in vec3 colour;
    layout(location=3) in float kind;
    uniform vec3 eye;
    uniform mat3 view;
    uniform vec3 lens;
    out vec2 uv;
    out vec3 tint, local, pos;
    flat out int material;
    void main(){
      uv=st;tint=colour;material=int(kind+.1);
      pos=position-eye;
      local=view*pos;
      gl_Position=vec4(local.x*lens.x,local.y*lens.y+lens.z*local.z,local.z*1.001-.16,local.z);
    }`;
  const fragment=`#version 300 es
    precision highp float;
    in vec2 uv;
    in vec3 tint,local,pos;
    flat in int material;
    uniform sampler2D roadTex, branches, pines, banner, finishTex;
    uniform vec3 fog, moon;
    uniform float highBeam,seconds,iceCover,fogDensity,night;
    uniform vec3 eye;
    uniform vec3 lamps[4];
    out vec4 pixel;
    float hash(vec2 p){
      vec3 h=fract(vec3(p.xyx)*.1031);
      h+=dot(h,h.yzx+33.33);
      return fract((h.x+h.y)*h.z);
    }
    void main(){
      vec3 base=tint;
      float reflectance=0.,powder=0.,sparkle=0.,fresnel=0.;
      vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
      vec3 reflected=vec3(0.);
      float distanceToCar=length(pos);
      if(material==0){
        // A single photo atlas supplies packed snow, coarse powder and the
        // small ice crystals; each is sampled in a different coordinate space.
        vec2 ground=pos.xz+eye.xz;
        float detail=1.-smoothstep(42.,105.,distanceToCar);
        float v=uv.y+.012*sin(uv.y*3.1);
        float u=uv.x+.0035*sin(uv.y*6.)+.005*cos(uv.y*2.);
        float outside=smoothstep(.30,.39,abs(uv.x-.5));
        vec3 road=texture(roadTex,vec2(clamp(u,.015,.985),v)).rgb;
        float fine=texture(roadTex,ground*.38).g;
        float broad=texture(roadTex,ground*.053).g;
        float bank=texture(roadTex,vec2(.045+.055*fract(ground.x*.37),ground.y*.27)).g;
        float grain=mix(fine,.73,1.-detail);
        float snow=mix(road.g,bank,outside)+.32*(grain-.71)+.22*(broad-.72);
        // A cover of loose white powder softens the photographed grit. The
        // packed tracks remain distinct, the rest no longer looks like asphalt.
        snow=mix(snow,.82+.22*(broad-.72)+.16*(fine-.70),.26+.26*outside);
        // Uneven ruts collect grey, compressed snow. Their edges retain a
        // lighter ridge, with broken tread marks rather than painted stripes.
        float rut=abs(abs(u-.5)-.075);
        float polished=(1.-smoothstep(.009,.028,rut))*(1.-outside);
        float ridge=smoothstep(.012,.029,rut)*(1.-smoothstep(.032,.050,rut))*(1.-outside);
        float tread=(1.-smoothstep(.18,.48,abs(fract(v*79.+u*21.)-.5)))*detail*polished;
        snow+=ridge*.065-tread*.04;
        if(n.y<0.)n=-n;
        vec2 bump=vec2(texture(roadTex,ground*.38+vec2(.019,0.)).g-fine,
          texture(roadTex,ground*.38+vec2(0.,.019)).g-fine);
        vec3 snowNormal=normalize(mix(n,vec3(0.,1.,0.),outside*.63)+vec3(bump.x,0.,bump.y)*mix(1.6,.65,iceCover)*detail);
        // Vertex tint supplies the broad snowbank relief. Limit flat
        // triangle-normal contrast so a curved bank doesn't look polygonal.
        float slopeLight=clamp(.87+n.y*.13-.055*n.x+.038*n.z,.73,1.08);
        base*=clamp((snow-.48)*1.32+.51,.20,1.10)*slopeLight;
        base*=mix(vec3(.98,.99,1.01),vec3(.85,.96,1.08),iceCover*.55);
        base=mix(base,vec3(dot(base,vec3(.299,.587,.114))),night*.45);
        // Scuffed, wind-polished ice has irregular edges and a directional
        // reflection. The more exposed lake has much larger glazed patches.
        float glaze=smoothstep(.62,.79,broad+.045*sin(ground.y*.8+ground.x*2.7));
        reflectance=(1.-outside)*clamp(.10+.35*iceCover+polished*.43+glaze*.43,0.,.94);
        reflectance*=1.-.33*ridge;
        // Lake ice is a darker, smoother material, visible as broken
        // blue-grey patches amid the snow rather than a uniform blue road.
        float icePatch=glaze*(.38+.62*polished)*iceCover*(1.-outside);
        base=mix(base,vec3(.52,.63,.71)*(.76+.24*grain),icePatch*.43);
        reflected=reflect(normalize(pos),snowNormal);
        fresnel=pow(1.-clamp(dot(snowNormal,-normalize(pos)),0.,1.),4.);
        base*=1.-reflectance*.27;
        base+=vec3(.24,.36,.53)*reflectance*fresnel*.56;
        sparkle=smoothstep(.76,.92,fine)*smoothstep(.65,.84,broad)*detail;
        // Thin moving sheets of snow hug the ground instead of obscuring
        // the entire windscreen. The long ridges are aligned with the wind.
        vec2 wind=vec2(-.34,.045)*seconds;
        float drift=texture(roadTex,ground*vec2(.047,.23)+wind*.39).r;
        float cloud=texture(roadTex,ground*vec2(.083,.46)+wind).r;
        powder=smoothstep(1.34,1.61,drift+cloud)*(.065+.12*outside+.06*iceCover);
      }else if(material==1||material==2){
        vec4 sprig=material==1?texture(branches,uv):texture(pines,uv);
        if(sprig.a<.32)discard;
        vec3 leaf=sprig.rgb/max(sprig.a,.3);
        // Cool shadows in the needles, bright neutral snow on upper boughs.
        float snowcap=smoothstep(.28,.65,max(leaf.r,max(leaf.g,leaf.b)));
        float face=.82+.18*abs(dot(n,normalize(vec3(-.6,.72,.28))));
        vec3 neutral=mix(vec3(dot(leaf,vec3(.299,.587,.114))),leaf,.32);
        leaf=mix(leaf,neutral*vec3(.98,1.00,.91),night);
        base*=leaf*face*mix(vec3(.86,.95,1.06),vec3(1.15,1.13,1.10),snowcap);
      }else if(material==3){
        float grain=hash(floor(uv*vec2(25.,3.)));
        float bark=texture(roadTex,vec2(fract(uv.x*.19),uv.y*.63)).r;
        float frost=smoothstep(.61,.92,bark)*smoothstep(.35,.8,grain);
        base*=.50+.34*grain+.31*bark;
        base=mix(base,vec3(.65,.73,.81),frost*.55);
      }else if(material==4){
        base*=texture(banner,uv).rgb;
      }else if(material==7){
        base*=texture(finishTex,uv).rgb;
      }
      vec3 light=moon;
      float reach=mix(44.,108.,highBeam);
      float depth=max(.1,local.z);
      float x=abs(local.x)-.78;
      float spread=1.15+.15*depth;
      float left=(local.x+.78+depth*.04)/spread;
      float right=(local.x-.78-depth*.04)/spread;
      float leftSpot=exp(-left*left),rightSpot=exp(-right*right);
      float centre=clamp((leftSpot+rightSpot)*.72,0.,1.);
      // The dipped beam steps up on the passenger side.
      float stepUp=.034*depth*smoothstep(-.8,2.4,local.x)*(1.-highBeam);
      float side=x/(2.4+depth*mix(.44,.34,highBeam));
      float upper=(local.y+.58-stepUp+depth*mix(.028,-.032,highBeam))/(.34+depth*mix(.054,.095,highBeam));
      float cone=(1.-smoothstep(.37,1.12,side))*(1.-smoothstep(-.05,1.,upper));
      float beam=cone*(1.-smoothstep(4.,reach,distanceToCar));
      float cutoff=smoothstep(.6,9.,depth);
      beam*=(.73+.43*centre)*mix(.21,1.,cutoff)*(1.-.7*smoothstep(.34,.75,moon.r));
      light+=beam*mix(vec3(1.20,1.03,.82),vec3(1.08,1.09,1.06),highBeam);
      light*=mix(vec3(1.),vec3(.98,.91,.83),night*.25);
      if(material==1||material==2||material==3){
        light+=moon*.13*(1.-smoothstep(0.,85.,distanceToCar));
      }
      vec3 spec=vec3(0.),air=vec3(0.);
      vec3 ray=pos/max(distanceToCar,.01);
      for(int i=0;i<4;i++){
        vec3 delta=lamps[i]-pos;
        float dist2=dot(delta,delta);
        float pool=max(0.,1.-dist2/420.);
        vec3 lamp=mix(vec3(1.,.70,.41),vec3(1.,.57,.23),night);
        light+=lamp*pool*pool*clamp(delta.y*.18,.16,1.)*mix(1.03,1.42,night);
        // Analytic scattering along the camera ray, limited to lamps in front
        // of the surface. The warm cloud belongs to the world, not a HUD flare.
        if(night>.5 && lamps[i].y>-100.){
          float along=dot(lamps[i],ray);
          if(along>0. && along<distanceToCar+5.){
            vec3 perpendicular=lamps[i]-ray*along;
            float rayD2=dot(perpendicular,perpendicular);
            float visible=smoothstep(0.,9.,along)*(1.-smoothstep(distanceToCar-5.,distanceToCar+5.,along));
            float scatter=exp(-rayD2*.027)*visible/(1.+along*along*.00012);
            air+=lamp*scatter*.205;
          }
        }
        if(material==0){
          float glint=clamp(dot(normalize(delta),reflected),0.,1.);
          float stripe=pow(glint,18.)*.55+1.65*pow(glint,mix(50.,110.,iceCover));
          spec+=lamp*reflectance*stripe*max(0.,1.-dist2/1150.);
        }
      }
      vec3 rgb=base*light+spec;
      if(material==0){
        rgb+=beam*sparkle*vec3(.57,.68,.85)*.65;
        rgb+=beam*reflectance*fresnel*vec3(.25,.33,.41)*(.38+.55*iceCover);
        // Low sunset reflects in the polished surface of the mountain road.
        float sun=pow(max(0.,dot(reflected,normalize(vec3(-.65,.18,.74)))),16.);
        rgb+=vec3(.93,.56,.27)*sun*reflectance*smoothstep(.55,.78,moon.r)*.27;
        rgb=mix(rgb,light*vec3(.85,.91,.98),powder);
      }
      // Fine snow suspended in the beam catches a little light at range.
      rgb+=vec3(.68,.77,.94)*cone*smoothstep(5.,30.,depth)*
        (1.-smoothstep(.55*reach,1.55*reach,depth))*(.058+.047*highBeam);
      if(material==6)rgb+=tint*.78;
      if(material==4||material==7)rgb+=base*.24;
      // Filmic shoulder retains snow detail where lamps and beams overlap.
      vec3 over=max(rgb-.55,vec3(0.));
      rgb=min(rgb,vec3(.55))+.45*(1.-exp(-over*2.15));
      // Ground fog is denser below the treetops and varies by stage.
      float groundFog=mix(1.15,.72,smoothstep(-1.,8.,pos.y));
      float haze=1.-exp(-fogDensity*groundFog*(distanceToCar*.0085+distanceToCar*distanceToCar*.000047));
      rgb=mix(rgb,fog,haze);
      rgb+=air*(1.-.37*haze);
      // Soft film curve keeps the white snow, orange bulbs and black forest
      // in the same frame, without clipping out the texture.
      rgb=rgb/(vec3(1.)+max(vec3(0.),rgb-.77)*.42);
      pixel=vec4(rgb,1.);
    }`;
  const screen=`#version 300 es
    out vec2 coords;
    void main(){
      vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(p,.99999,1.);coords=p;
    }`;
  const sky=`#version 300 es
    precision highp float;
    in vec2 coords;
    uniform vec3 lens, fog;
    uniform mat3 view;
    uniform sampler2D panorama;
    uniform float daylight;
    out vec4 pixel;
    void main(){
      vec3 dir=transpose(view)*vec3(coords.x/lens.x,(coords.y-lens.z)/lens.y,1.);
      float phi=atan(dir.x,dir.z);
      float theta=asin(normalize(dir).y);
      float x=abs(fract(.25+phi*.157)*2.-1.);
      vec3 horizon=texture(panorama,vec2(x,clamp(.596-theta*1.12,.01,.59))).rgb;
      pixel=vec4(mix(fog,horizon*daylight,smoothstep(-.024,.09,theta)),1.);
    }`;

  // Build static sections only as they approach the camera. One buffer per section.
  const length=32;
  function geometry(r,section){
    const from=section*length,to=from+length;
    const seed=randomSeries(417+section*127+r.id);
    const data=[];
    const nearTrees=r.objects.filter(o=>o.type==='tree'&&o.z>from-9&&o.z<to+9);
    const width=r.track.width;
    function put(p,u,v,c,k){
      data.push(p[0],p[1],p[2],u,v,c[0],c[1],c[2],k);
    }
    function quad(a,b,c,d,colour,kind=5,l=0,t=0,u=1,v=1){
      put(a,l,t,colour,kind);put(b,u,t,colour,kind);put(c,u,v,colour,kind);
      put(c,u,v,colour,kind);put(d,l,v,colour,kind);put(a,l,t,colour,kind);
    }
    function world(z,x,h){
      const p=sample(r.road,Math.max(0,z));
      return [p.x+Math.cos(p.angle)*x,p.y+h,p.forward-Math.sin(p.angle)*x];
    }
    function relief(z,x){
      const a=Math.abs(x),edge=a-width;
      const rut=Math.exp(-((a-.87)**2)*7);
      const hills=.85*Math.sin(.24*z+x)+.52*Math.cos(z*.67-.4*x)+.28*Math.sin(z*1.32+a)
        +.28*Math.sin(z*.09+x*.52)+.19*Math.sin(z*2.2+x*1.81);
      if(edge<-.45)return -.034*rut+.005*hills+.022*Math.cos(1.4*x);
      const bank=clamp((edge+.45)*1.26,0,1);
      const crest=.74+.25*hills+.18*Math.cos(z*.19+x*.18);
      const drift=crest*Math.sin(bank*Math.PI*.5)*(1-clamp((edge-1.2)*.40,0,1));
      const rough=clamp(edge*.31,0,1)*(.19*hills+.33);
      const rise=r.id===2&&x>0?Math.max(0,edge-3)*(.32+.2*Math.cos(z*.035)):0;
      const rocks=Math.max(0,Math.sin(.51*z+x*.75)*Math.sin(x*.72-.89*z));
      return drift+rise+rough+rocks*clamp(edge,0,1)*.39;
    }
    const half=[0,.58,.9,1.2,2,width-1,width-.56,width-.38,width-.2,width,width+.26,width+.58,width+.89,width+1.3,width+1.8,width+2.35,width+3,width+3.9,width+5,width+6.5,width+9,width+13,width+20,width+31,48,75];
    const cross=half.slice(1).reverse().map(x=>-x).concat(half);
    function row(z){
      return cross.map(x=>{
        const offset=clamp(Math.abs(x)-width+1,0,1)*(.18*Math.sin(z*1.31+x*.12)+.14*Math.sin(z*.73+x*.39));
        const u=x+offset;
        const edge=Math.abs(x)-width;
        let shade=clamp(.99-.055*edge,.57,1.03);
        if(edge>-.8){
          // Soft contact shadows and occlusion at the base of each tree.
          for(const tree of nearTrees){
            const dx=x-tree.x,dz=z-tree.z;
            if(Math.abs(dx)+Math.abs(dz)<6)shade*=1-.76*Math.exp(-dx*dx*.50-dz*dz*.44);
            if(r.id===0&&Math.abs(dx)<6&&Math.abs(dz)<5){
              shade*=1-.18*Math.exp(-((dx-.33*dz)**2)*.22-dz*dz*.12);
            }
            // Soft, elongated snow shadows from the low mountain sun.
            if(r.id===2&&dx>0&&dx<8&&Math.abs(dz+dx*.5)<2.8){
              const off=dz+dx*.5,fade=1-dx/8;
              shade*=1-.27*fade*Math.exp(-off*off*1.1);
            }
          }
          const slope=(relief(z,u+.2)-relief(z,u-.2))/.4;
          shade*=clamp(1+.22*slope*Math.sign(u),.68,1.24);
        }
        return [world(z,u,relief(z,u)),.5+.385*x/width,-z/17,[shade,shade,shade],0];
      });
    }
    let previous=row(from);
    for(let z=from;z<to;z+=.5){
      const line=row(z+.5);
      for(let j=1;j<cross.length;j++){
        put(...line[j-1]);put(...line[j]);put(...previous[j]);
        put(...previous[j]);put(...previous[j-1]);put(...line[j-1]);
      }
      previous=line;
    }
    function trunk(p,radius,height,colour,sides,bark=false){
      const [x,y,z]=p;
      const pt=(i,h)=>[x+Math.cos(i)*radius*(h?.76:1),y+h,z+Math.sin(i)*radius*(h?.76:1)];
      for(let i=0;i<sides;i++){
        const a=i*Math.PI*2/sides,b=(i+1)*Math.PI*2/sides;
        const shade=.76+.24*Math.cos(a+.8);
        quad(pt(a,height),pt(b,height),pt(b,0),pt(a,0),colour.map(v=>v*shade),bark?3:5,a,0,b,height);
      }
    }
    const white=[1,1,1];
    // Radial tiers of separate, drooping limbs around a tapered solid trunk.
    function fir(p,h,variant,close){
      const [x,y,z]=p;
      const height=h*(.91+.18*seed()),radius=height*(.19+.10*seed());
      const shade=.68+seed()*.48;
      if(close){
        trunk(p,Math.min(.33,.028*height),height*.96,[.24,.19,.16],7,true);
        const tiers=height>7?14:9;
        for(let l=0;l<tiers;l++){
          const level=l/tiers, base=(.104+.872*level)*height;
          const count=8-Math.floor(level*3);
          for(let a=0;a<count;a++){
            const angle=2*Math.PI*a/count+l*2.39+seed()*.4;
            const size=radius*(1-level*.87)*(.69+seed()*.48);
            const top=base+seed()*.43;
            const down=seed()*.25;
            const tint=shade*(.69+seed()*.39);
            const side=(seed()>.5?0:.5);
            const bough=(u,v)=>[x+Math.cos(angle)*u*size,
              y+top+size*(.15-.48*v-u*down),z+Math.sin(angle)*u*size];
            quad(bough(-.045,0),bough(1,0),bough(1,1),bough(-.045,1),[tint,tint,tint],1,0,side,1,side+.5);
            // A second oblique plane gives nearby low branches a genuine
            // silhouette from above and from the side as they pass the car.
            if(l<tiers*.67 && a%2===0){
              const sideAngle=angle+.52;
              const twig=(u,v)=>[x+Math.cos(sideAngle)*u*size*.86,
                y+top+size*(.14-.35*v-u*down),z+Math.sin(sideAngle)*u*size*.86];
              quad(twig(0,0),twig(1,0),twig(1,1),twig(0,1),[tint*.92,tint*.94,tint*.96],1,0,side,1,side+.5);
            }
          }
        }
      }
      // Interlocking crowns fill the canopy and the more distant tree line.
      for(let a=0;a<2;a++){
        const angle=a*Math.PI/2+.24+variant*.29;
        const size=radius*(close?.61:1.04);
        const dx=size*Math.cos(angle),dz=size*Math.sin(angle);
        const floor=close?height*.09:0;
        quad([x-dx,y+height,z-dz],[x+dx,y+height,z+dz],[x+dx,y+floor,z+dz],[x-dx,y+floor,z-dz],
        [shade,shade,shade],2,variant*.25+.001,0,variant*.25+.249,1);
      }
    }
    for(const obj of r.objects){
      if(obj.z<from)continue;
      if(obj.z>=to)break;
      const {z,x}=obj;
      const p=world(z,x,relief(z,x)-.22);
      const pt=(a,h,d=0)=>world(z+d,x+a,h);
      const sign=(half,y,h,k,colour=white)=>quad(pt(-half,y+h),pt(half,y+h),pt(half,y),pt(-half,y),colour,k);
      switch(obj.type){
        case 'tree':
          fir(p,obj.height,obj.variant,Math.abs(x)<width+6);break;
        case 'post':
          trunk(p,.054,1.34,[.64,.094,.035],5);
          trunk(pt(0,1.1),.064,.24,[1,.91,.72],5);
          trunk(pt(0,1.17),.066,.084,[1,.22,.07],5);break;
        case 'lamp':{
          trunk(p,.11,6.6,[.19,.175,.16],7);
          const arm=-x*.61;
          for(let j=0;j<4;j++){
            const a=j/4,b=a+.25;
            const y=v=>5.26+Math.sin(v*Math.PI*.69)*.99;
            quad(pt(arm*a,y(a)),pt(arm*b,y(b)),pt(arm*b,y(b)-.10),pt(arm*a,y(a)-.10),[.19,.18,.17]);
          }
          quad(pt(arm-.41,6.23),pt(arm+.41,6.23),pt(arm+.41,6.02),pt(arm-.41,6.02),[.13,.14,.15]);
          quad(pt(arm-.38,6.02,-.25),pt(arm+.38,6.02,-.25),pt(arm+.38,6.02,.25),pt(arm-.38,6.02,.25),[1.6,1.3,1],6);
          break;
        }
        case 'turn':
          trunk(p,.055,2.1,[.16,.16,.19],4);
          sign(.57,1.12,1.03,5,[.92,.93,.91]);
          for(const d of [-1,1]){
            const q=(a,y)=>pt(a*obj.sign,1.635+d*y,-.022);
            quad(q(-.44,.515),q(.06,.515),q(.5,0),q(0,0),[.97,.11,.016]);
          }break;
        case 'banner':
          for(const side of [-1,1])trunk(pt(side*1.62,0),.078,2.42,[.23,.20,.16],5);
          sign(2,.92,1.77,4);sign(2.04,2.69,.085,5);break;
        case 'finish':
          for(const side of [-1,1])trunk(pt(side*(width+.5),0),.21,5.74,[.1,.1,.13],6);
          sign(width+.77,4.2,1.62,7);break;
        case 'flare':trunk(p,.06,.65,[1,.22,.04],4);break;
      }
    }
    return new Float32Array(data);
  }
  function program(gl,vs,fs){
    const p=gl.createProgram();
    function attach(type,source){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,source);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p,sh);gl.deleteShader(sh);
    }
    attach(gl.VERTEX_SHADER,vs);attach(gl.FRAGMENT_SHADER,fs);
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
    const locations={};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(p,i).name;
      locations[name.split('[')[0]]=gl.getUniformLocation(p,name);
    }
    return {p,u:locations};
  }
  function compile(canvas,gl){
    const solid=program(gl,vertex,fragment),skybox=program(gl,screen,sky);
    const chunks=new Map(),textures=new Map();
    const weather=[
      {fog:[.040,.041,.045],moon:[.095,.108,.122],day:.30,density:1.36},
      {fog:[.12,.25,.34],moon:[.33,.45,.58],day:.91,density:1.21},
      {fog:[.61,.53,.60],moon:[.79,.72,.77],day:1,density:.77}
    ];
    let current=-1,quality=1,slow=0,fast=0,stamp=0;
    function bind(unit,name,source,repeat=false,shader=solid){
      gl.activeTexture(gl.TEXTURE0+unit);
      let slot=textures.get(name);
      if(!slot){
        slot={tex:gl.createTexture()};
        textures.set(name,slot);
      }
      gl.bindTexture(gl.TEXTURE_2D,slot.tex);
      if(slot.source!==source){
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        if(repeat){
          const ext=gl.getExtension('EXT_texture_filter_anisotropic');
          if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        }
        slot.source=source;
      }
      gl.uniform1i(shader.u[name],unit);
    }
    const finish=buffer(768,128);
    finish.fillStyle='#d3ab78';finish.fillRect(0,0,768,128);
    finish.fillStyle='#0c1521';finish.font='italic 72px Race';finish.textAlign='center';
    finish.fillText('ФИНИШ',384,91);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)if((i+j)%2===0){
      finish.fillRect(i*32,j*32,32,32);finish.fillRect(640+i*32,j*32,32,32);
    }
    const limbs=keyed(images.bough),crowns=keyed(images.pine);
    function upload(r,i){
      const vertices=geometry(r,i),buf=gl.createBuffer(),vao=gl.createVertexArray();
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      for(const [index,count,offset] of [[0,3,0],[1,2,12],[2,3,20],[3,1,32]]){
        gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,count,gl.FLOAT,false,36,offset);
      }
      chunks.set(i,{buf,vao,count:vertices.length/9});
      gl.bindVertexArray(null);
    }
    // Keep only nearby meshes resident, sharing cached textures between stages.
    function stream(r){
      const first=Math.max(0,Math.floor((r.z-24)/length)),last=Math.floor((r.z+206)/length);
      for(const [i,c] of chunks){
        if(i<first||i>last||current!==r.id){
          gl.deleteVertexArray(c.vao);gl.deleteBuffer(c.buf);chunks.delete(i);
        }
      }
      current=r.id;
      for(let i=first;i<=last;i++)if(!chunks.has(i))upload(r,i);
    }
    // Particles occupy a repeating volume in world space, not screen space.
    // The projected velocity determines how much a flake streaks across the glass.
    const rng=randomSeries(906);
    const dust=Array.from({length:1050},()=>[rng()*23,rng()*8,rng()*26,rng()]);
    function snowfall(r,eye,m,focal,center,lamps){
      const seconds=r.weatherTime;
      const speed=r.speed;
      ctx.save();
      ctx.lineCap='round';
      const buckets=[new Path2D(),new Path2D(),new Path2D(),new Path2D()];
      for(const [a,b,c,phase] of dust){
        const x=a+Math.sin(seconds*.87+phase*6)*.66+seconds*(r.id===1?.85:.44)-eye[0];
        const y=b-seconds*(.82+phase*.47)-eye[1];
        const z=c-eye[2];
        const dx=x-23*Math.round(x/23),dy=y-8*Math.floor((y+1.23)/8),dz=z-26*Math.floor((z-1.6)/26);
        const depth=m[2]*dx+m[5]*dy+m[8]*dz;
        if(depth<1.6||depth>26)continue;
        const u=(m[0]*dx+m[3]*dy+m[6]*dz)*focal/depth;
        const v=-(m[1]*dx+m[4]*dy+m[7]*dz)*focal/depth;
        const px=W*.5+u,py=center+v;
        if(px<0||px>W||py<0||py>H*.66)continue;
        const inBeam=dy<.5+depth*.04&&Math.abs(u)<.52*focal;
        const lit=lamps.some(([lx,ly,ld])=>Math.abs(ld-depth)<5&&Math.abs(lx-px)<focal*5/depth);
        const cat=lit||inBeam?(depth<3.8?3:depth<9?2:1):0;
        const length=Math.min(.085,(speed*.008)/depth);
        buckets[cat].moveTo(px,py);
        buckets[cat].lineTo(px+u*length-r.yawRate*focal*.005,py+v*length+focal*.009/depth);
      }
      for(let i=0;i<4;i++){
        ctx.strokeStyle=(r.id===0?['#a4a8b02e','#f2d4b366','#fff0d4b5','#fff5e0dc']:['#c5d6ef42','#dbe9ff77','#fff9deba','#fff9e6d9'])[i];
        ctx.lineWidth=Math.max(.60,(.00059+.00052*i)*W);
        ctx.stroke(buckets[i]);
      }
      ctx.restore();
    }
    function render(r,pt,shock,bounce){
      if(gl.isContextLost())return false;
      const now=performance.now();
      const interval=now-stamp;
      if(r.phase!=='intro'&&interval<250){
        slow=interval>36?slow+1:Math.max(0,slow-1);
        fast=interval<21?fast+1:0;
        if(slow>14){quality=Math.max(.65,quality*.85);slow=0}
        if(fast>150){quality=Math.min(1,quality+.07);fast=0}
      }
      stamp=now;
      const w=Math.round(W*quality),h=Math.round(H*quality);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const {fog,moon,day,density}=weather[r.id];
      const yaw=pt.angle+r.yaw+shock*.08;
      const pitch=Math.atan(pt.dy)+r.pitch*.0024+bounce+shock*.096;
      const roll=r.roll+shock*.067;
      const sn=Math.sin(yaw),cs=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
      const sr=Math.sin(roll),cr=Math.cos(roll);
      const matrix=[
        cs*cr-sn*sp*sr, -cs*sr-sn*sp*cr, sn*cp,
        cp*sr, cp*cr, sp,
        -sn*cr-cs*sp*sr, sn*sr-cs*sp*cr, cs*cp
      ];
      const depth=clamp(Math.abs(r.x)-r.track.width+.5,0,1.3);
      const eye=[pt.x+Math.cos(pt.angle)*r.x,pt.y+1.32+Math.min(.27,depth*.29),
        pt.forward-Math.sin(pt.angle)*r.x];
      const focal=Math.min(W*.82,Math.max(W*.58,H*.72))*(1.015-.0012*r.speed);
      const center=H*(W<H?.395:.385);
      const lens=[2*focal/W,2*focal/H,1-2*center/H];
      function transform(shader){
        gl.useProgram(shader.p);
        gl.uniform3fv(shader.u.lens,lens);gl.uniform3fv(shader.u.fog,fog);
        gl.uniformMatrix3fv(shader.u.view,false,matrix);
      }
      stream(r);
      const lights=[],halos=[];
      for(let i=Math.max(0,r.first-120);i<r.objects.length;i++){
        const o=r.objects[i];
        if(o.z>r.z+185)break;
        if(o.z<r.z-24 || (o.type!=='lamp'&&o.type!=='flare'))continue;
        const p=sample(r.road,o.z),flare=o.type==='flare',offset=o.x*(flare?1:.39);
        const x=p.x+Math.cos(p.angle)*offset-eye[0],y=p.y+(flare?.65:6.02)-eye[1],z=p.forward-Math.sin(p.angle)*offset-eye[2];
        if(!flare && lights.length<12)lights.push(x,y,z);
        const project=j=>matrix[j]*x+matrix[j+3]*y+matrix[j+6]*z;
        const d=project(2);
        if(d>2)halos.push([W*.5+project(0)*focal/d,center-project(1)*focal/d,d,flare]);
      }
      while(lights.length<12)lights.push(0,-500,0);
      gl.viewport(0,0,w,h);gl.clearColor(...fog,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);gl.scissor(0,Math.floor(h*.22),w,h);
      gl.disable(gl.DEPTH_TEST);
      transform(skybox);
      bind(5,'panorama',images['map'+r.id],false,skybox);
      gl.uniform1f(skybox.u.daylight,day);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);
      transform(solid);
      gl.uniform1f(solid.u.seconds,r.weatherTime);gl.uniform1f(solid.u.iceCover,r.id===1?1:0);
      gl.uniform1f(solid.u.fogDensity,density);gl.uniform1f(solid.u.night,r.id===0?1:0);
      gl.uniform3fv(solid.u.eye,eye);gl.uniform3fv(solid.u.moon,moon);
      gl.uniform3fv(solid.u.lamps,lights);gl.uniform1f(solid.u.highBeam,r.high?1:0);
      bind(0,'roadTex',images.road,true);bind(1,'branches',limbs);
      bind(2,'pines',crowns);bind(3,'banner',sign);bind(4,'finishTex',finish.canvas);
      for(const c of chunks.values()){
        gl.bindVertexArray(c.vao);gl.drawArrays(gl.TRIANGLES,0,c.count);
      }
      gl.bindVertexArray(null);gl.disable(gl.SCISSOR_TEST);
      // The glass layer carries optical scatter, distinct from lighting the snow.
      ctx.save();ctx.globalCompositeOperation='lighter';
      for(const [x,y,d,flare] of halos){
        const radius=focal/d*(flare?3.5:(r.id===0?9.8:6.7));
        if(y<-radius||x<-radius||x>W+radius||y>H*.68)continue;
        ctx.save();ctx.translate(x,y);
        ctx.globalAlpha=clamp((178-d)/115,0,1)*(r.id===2?.55:1);
        if(flare)ctx.drawImage(glow,-radius,-radius,2*radius,2*radius);
        else{
          const g=ctx.createRadialGradient(0,0,0,0,0,radius);
          g.addColorStop(0,'#fffaeaff');g.addColorStop(.04,'#ffce87cf');
          g.addColorStop(.105,'#ffb35557');g.addColorStop(.28,'#ffae4331');g.addColorStop(1,'#ffb14500');
          ctx.fillStyle=g;ctx.fillRect(-radius,-radius,radius*2,radius*2);
          ctx.save();ctx.scale(1.48,.028);ctx.fillRect(-radius,-radius,radius*2,radius*2);ctx.restore();
          const cone=ctx.createRadialGradient(0,radius*.61,0,0,radius*.61,radius*.8);
          cone.addColorStop(0,r.id===0?'#ffc07832':'#ffd49017');cone.addColorStop(1,'#ffb25e00');
          ctx.fillStyle=cone;ctx.fillRect(-radius,0,2*radius,radius*1.4);
        }
        ctx.restore();
      }
      ctx.restore();
      snowfall(r,eye,matrix,focal,center,halos);
      return true;
    }
    return render;
  }
  let renderer,disabled=false;
  return {draw(r,pt,shock,bounce){
    const canvas=$('world');
    if(disabled)return false;
    try{
      if(!renderer){
        const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
        if(!gl){disabled=true;canvas.hidden=true;return false}
        canvas.onwebglcontextlost=e=>{e.preventDefault();canvas.hidden=true};
        canvas.onwebglcontextrestored=()=>{renderer=null;canvas.hidden=false};
        renderer=compile(canvas,gl);
      }
      return renderer(r,pt,shock,bounce);
    }catch(error){
      console.error('3D rendering unavailable',error);canvas.hidden=true;disabled=true;
      return false;
    }
  }};
})();
