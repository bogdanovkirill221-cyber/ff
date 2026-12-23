'use strict';

const $=id=>document.getElementById(id);
const scene=$('scene'),ctx=scene.getContext('2d');
const photo=new Image();
const images={};
function loadPic(name) {
  const img = images[name]=new Image();
  img.src='assets/'+name+'.webp';
  return img.decode();
}
function buffer(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d');
}
// Remove the green matte from the windshield and from each irregular branch.
function keyed(img){
  const c=buffer(img.width,img.height);
  c.drawImage(img,0,0);
  const pixels=c.getImageData(0,0,img.width,img.height),p=pixels.data;
  for(let i=0;i<p.length;i+=4){
    const spill=p[i+1]-Math.max(p[i],p[i+2]);
    if(spill>4){
      p[i+3]=255-clamp((spill-4)*3.9,0,255);
      p[i+1]=Math.min(p[i+1],(p[i]+p[i+2])/2);
    }
  }
  c.putImageData(pixels,0,0);
  return c.canvas;
}
let trees,nightTrees,lampTrees,dashboards,glow,sign,texture,shadow,windSnow;
function billboard(){
  const c=buffer(600,265);
  c.fillStyle='#0a1525';c.fillRect(0,0,600,265);
  if(photo.naturalWidth)c.drawImage(photo,6,6,253,253);
  c.fillStyle='#d3ab78';c.fillRect(260,5,12,255);
  c.transform(1,0,-.15,1,0,0);
  c.font='82px Race';c.fillStyle='#fff';c.fillText('SEVER',307,122);
  c.fillStyle='#d3ab78';c.fillText('RALLY',323,210);
  sign=c.canvas;
}
photo.onload=billboard;
const artReady=Promise.all(['pine','bough','road','memory','gloves','e34','e36','e39','map0','map1','map2'].map(loadPic)).then(()=>{
  const pine=keyed(images.pine);
  // The same photographed foliage has distinct night and sodium-light
  // treatments. Keep these small enough for mobile and never tint the cabin.
  const treeAtlas=(tone)=>[0,1,2,3].map(i=>{
    const c=buffer(Math.round(pine.width/4*.8),Math.round(pine.height*.8));
    c.drawImage(pine,i*pine.width/4,0,pine.width/4,pine.height,0,0,c.canvas.width,c.canvas.height);
    c.globalCompositeOperation='source-atop';
    c.fillStyle=tone;c.fillRect(0,0,c.canvas.width,c.canvas.height);
    return c.canvas;
  });
  trees=treeAtlas('rgba(2,12,29,.26)');
  nightTrees=treeAtlas('rgba(18,16,12,.57)');
  lampTrees=treeAtlas('rgba(63,40,17,.29)');
  dashboards=['e34','e36','e39'].map(name=>{
    const panel=keyed(images[name]),c=panel.getContext('2d');
    c.globalCompositeOperation='source-atop';
    c.fillStyle='#0908079f';c.fillRect(0,0,panel.width,panel.height);
    return panel;
  });
  const c=buffer(256,256);
  const g=c.createRadialGradient(128,128,0,128,128,128);
  g.addColorStop(0,'#fff');g.addColorStop(.045,'#fff9b7');g.addColorStop(.1,'#ff5520dc');
  g.addColorStop(.24,'#ff341282');g.addColorStop(1,'#f6230000');
  c.fillStyle=g;c.fillRect(0,0,256,256);glow=c.canvas;
  // Pad both snowbanks to make the outside of tight bends continuous.
  const t=buffer(2048,1536);
  t.drawImage(images.road,512,0);
  for(let i=0;i<8;i++){
    t.drawImage(images.road,0,0,64,1536,i*64,0,64,1536);
    t.drawImage(images.road,960,0,64,1536,1536+i*64,0,64,1536);
  }
  const surface=t.getImageData(0,0,2048,1536),v=surface.data;
  // Precompute lateral shading once, rather than evaluating exponentials
  // for every pixel of the road image on a phone.
  const lateralGrade=Array.from({length:2048},(_,x)=>{
    const lateral=Math.abs(x-1024),packed=clamp((338-lateral)/55,0,1);
    const ridge=Math.exp(-(((lateral-358)/92)**2));
    return -packed*10+ridge*7;
  });
  for(let i=0;i<v.length;i+=4){
    // A soft snow blanket: less black gravel, more light packed powder.
    const intensity=(v[i+1]-166)*.90+205+lateralGrade[(i/4)%2048];
    v[i]=intensity;v[i+1]=intensity+2;v[i+2]=intensity+5;
  }
  t.putImageData(surface,0,0);
  // Blend across the edges so the road never ends in a vertical line when
  // the car looks sideways through a curve.
  const blend=t.createLinearGradient(0,0,2048,0);
  blend.addColorStop(0,'#0000');blend.addColorStop(.095,'#000');blend.addColorStop(.905,'#000');blend.addColorStop(1,'#0000');
  t.globalCompositeOperation='destination-in';t.fillStyle=blend;t.fillRect(0,0,2048,1536);
  t.globalCompositeOperation='source-over';texture=t.canvas;
  const sh=buffer(100,100),fade=sh.createRadialGradient(50,50,0,50,50,50);
  fade.addColorStop(0,'#000717dd');fade.addColorStop(1,'#02133100');
  sh.fillStyle=fade;sh.fillRect(0,0,100,100);shadow=sh.canvas;
  // Cached soft snow cloud. Rendering later only scales and translates this
  // original procedural sprite; there is no per-frame pixel processing.
  const sc=buffer(256,96),rnd=randomSeries(144);
  for(let i=0;i<32;i++){
    const x=rnd()*256,y=18+rnd()*60,rad=12+rnd()*34;
    const g=sc.createRadialGradient(x,y,0,x,y,rad);
    g.addColorStop(0,'rgba(239,234,222,.14)');g.addColorStop(1,'rgba(239,234,222,0)');
    sc.fillStyle=g;sc.fillRect(x-rad,y-rad,2*rad,2*rad);
  }
  // Fade all four sprite edges. Scaled mist must never reveal its rectangle.
  sc.globalCompositeOperation='destination-in';
  const wx=sc.createLinearGradient(0,0,256,0);
  wx.addColorStop(0,'#0000');wx.addColorStop(.16,'#000');wx.addColorStop(.84,'#000');wx.addColorStop(1,'#0000');
  sc.fillStyle=wx;sc.fillRect(0,0,256,96);
  const wy=sc.createLinearGradient(0,0,0,96);
  wy.addColorStop(0,'#0000');wy.addColorStop(.24,'#000');wy.addColorStop(.76,'#000');wy.addColorStop(1,'#0000');
  sc.fillStyle=wy;sc.fillRect(0,0,256,96);
  sc.globalCompositeOperation='source-over';windSnow=sc.canvas;
  billboard();
});
let W,H,F,horizon,ox,oy,oz,heading,tilt,camSin,camCos;
function resize(){
  const ratio=Math.min(devicePixelRatio,matchMedia('(any-pointer:coarse)').matches?1.45:2,1500/innerWidth,1000/innerHeight);
  W=scene.width=Math.round(innerWidth*ratio);
  H=scene.height=Math.round(innerHeight*ratio);
  F=Math.min(W*.87,Math.max(W*.66,H*.81));
  $('flakes').width=innerWidth;$('flakes').height=innerHeight;
}
resize();addEventListener('resize',resize);
const flecks=Array.from({length:450},()=>[Math.random(),Math.random(),Math.random()]);
function snowflakes(c,w,h,t,speed,menu=false){
  c.save();
  c.strokeStyle=menu?'#daedff80':'#f3f8ff95';c.lineCap='round';
  for(let j=0;j<3;j++){
    c.beginPath();c.lineWidth=(.6+j*.61)*Math.max(1,w/1550);
    for(let i=j;i<(menu?165:420);i+=3){
      const [a,b,d]=flecks[i],q=.04+.09*d;
      if(menu){
        const x=((a+t*q*.42)%1)*w,y=((b+t*q)%1)*h;
        c.moveTo(x,y);c.lineTo(x+1.3*d,y+1.9*d);
      }else{
        const z=1+(a*34+t*.7+speed.travel)%34;
        const x=w*(.5-speed.turn*.29)+(b-.5)*w*20/z,y=h*.35+((d+t*.06)%1-.5)*h*18/z;
        const rush=(speed.v*.006)/z;
        c.moveTo(x,y);c.lineTo(x+(x-w*.5)*rush,y+1+(y-h*.35)*rush);
      }
    }
    c.stroke();
  }
  c.restore();
}
// True perspective in the 2D fallback: a drifting car's body angle rotates
// the whole view, and roadside objects keep their correct camera depth.
function project(r,z,offset=0,height=0){
  const pt=sample(r.road,Math.max(0,z));
  const dx=pt.x+Math.cos(pt.angle)*offset-ox,dz=pt.forward-Math.sin(pt.angle)*offset-oz;
  const depth=dx*camSin+dz*camCos,side=dx*camCos-dz*camSin;
  const scale=F/Math.max(.7,depth);
  return {x:W*.5+side*scale,y:horizon+(oy-pt.y-height+tilt*depth)*scale,scale,depth};
}
function landscape(r){
  const bg=images['map'+r.id];
  const w=Math.max(W*1.34,H*2.07), h=w/3;
  const y=horizon-h*(r.id===0?.61:.58)+tilt*F*.65;
  ctx.fillStyle=['#171719','#355865','#b58e93'][r.id];ctx.fillRect(0,0,W,H);
  ctx.drawImage(bg,(W-w)/2-clamp(heading,-1.7,1.7)*W*.34,y,w,h);
  // Project the snowy surface in scanlines for variable elevation and sharp bends.
  let edge=Math.floor(H*.83),prev=1.1;const banks=[];
  for(let d=1.1;d<215;d+=Math.max(.018,d*d/(F*1.7))){
    const p=project(r,r.z+d);
    const top=Math.floor(p.y);
    if(p.depth<.75||top>=edge)continue;
    const width=p.scale*r.track.width*5.60;
    const texY=(1535-Math.floor((r.z+d)*78)%1536);
    const srcH=Math.min(1536-texY,Math.max(1,78*(d-prev)));
    // Snow, ice and the adjacent shoulders use the same local light field.
    ctx.fillStyle=['#c2c1ba','#b1c2cd','#c4b5c5'][r.id];ctx.fillRect(0,top,W,edge-top);
    ctx.drawImage(texture,0,texY,2048,srcH,p.x-width/2,top,width,edge-top);
    // Glazed ruts reflect the blue sky over the lake. Break up the bands
    // with broad patches keyed to road position, never to the screen.
    if(r.id===1){
      const sheen=.10+.08*Math.sin((r.z+d)*.35)+.035*Math.cos((r.z+d)*1.5);
      ctx.fillStyle='rgba(159,205,225,'+Math.max(.025,sheen)+')';
      const offset=width*.048;
      for(const side of [-1,1])ctx.fillRect(p.x+side*offset-width*.018,top,width*.036,edge-top);
    }
    if(d<95){
      // A ploughed shoulder rises outside the packed road. Its crest is
      // projected at its true height and moves with the bend, not the HUD.
      banks.push({d,z:r.z+d});
    }
    edge=top;prev=d;
  }
  // Draw contiguous snow ridges far-to-near. Translucent shading allows the
  // existing granular snow texture beneath to remain visible.
  for(let i=banks.length-1;i>0;i--){
    const far=banks[i],near=banks[i-1];
    if(near.d<2.1)continue;
    for(const side of [-1,1]){
      const crest=z=>.38+.15*Math.sin(z*.29+side*1.7)+.09*Math.sin(z*.77+side);
      const x=r.track.width;
      const a=project(r,far.z,side*(x-.06)),b=project(r,near.z,side*(x-.06));
      const c=project(r,near.z,side*(x+.72),crest(near.z)),d=project(r,far.z,side*(x+.72),crest(far.z));
      const e=project(r,near.z,side*(x+1.75)),f=project(r,far.z,side*(x+1.75));
      if(Math.min(a.depth,b.depth,c.depth,d.depth,e.depth,f.depth)<.7||Math.max(a.y,b.y)<0||Math.min(a.y,b.y)>H||Math.max(a.x,b.x,c.x,d.x)<0||Math.min(a.x,b.x,c.x,d.x)>W)continue;
      const amt=1-clamp(near.d/125,0,.8);
      ctx.fillStyle='rgba(232,231,220,'+(.35*amt)+')';
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.fill();
      ctx.fillStyle='rgba(35,37,42,'+(.32*amt)+')';
      ctx.beginPath();ctx.moveTo(d.x,d.y);ctx.lineTo(c.x,c.y);ctx.lineTo(e.x,e.y);ctx.lineTo(f.x,f.y);ctx.closePath();ctx.fill();
    }
  }
  ctx.save();
  ctx.beginPath();ctx.rect(0,edge,W,H-edge);ctx.clip();
  // The headlight mask multiplies the snow texture, keeping the ruts visible.
  const far=project(r,r.z+(r.high?98:27)).y;
  const beamY=horizon+(W<H?H*.165:Math.min(F*.145,H*.17));
  ctx.translate(W*.5,beamY);
  ctx.scale(F*(r.high?.72:.69),Math.max(25,beamY-far)*1.03);
  const light=ctx.createRadialGradient(0,0,0,0,0,1);
  light.addColorStop(0,r.high?'#fffdf5':'#fff0d3');
  light.addColorStop(.46,r.high?'#faf7ed':'#e9d8bd');
  light.addColorStop(.8,r.high?'#aab0b9':'#91867b');
  light.addColorStop(1,['#29282a','#4a7795','#d1b5b9'][r.id]);
  ctx.globalCompositeOperation='multiply';
  ctx.fillStyle=light;ctx.fillRect(-6,-8,12,16);
  ctx.restore();
}
function scenery(r,t){
  let end=r.first;
  while(end<r.objects.length && r.objects[end].z<r.z+205)end++;
  for(let i=end-1;i>=r.first;i--){
    const obj=r.objects[i],d=obj.z-r.z;
    if(d<.6 || obj.type==='lamp')continue;
    const p=project(r,obj.z,obj.x),s=p.scale,x=p.x;
    if(p.depth<.7||x<-8*s||x>W+8*s)continue;
    const y=p.y;
    ctx.globalAlpha=clamp((205-d)/118,0,1);
    switch(obj.type){
      case 'tree':{
        const h=s*obj.height,w=h*.444;
        if(x<-w*.5||x>W+w*.5)break;
        ctx.drawImage(shadow,x-w*.43,y-s*.48,w*.86,s*.96);
        if(r.id===0){
          // The nearest street lamp lights only trees within its pool;
          // the headlights illuminate the lower forest close to the car.
          const index=Math.max(0,Math.round((obj.z-30)/54)),lampZ=30+index*54;
          const lampSide=index%2? -1:1;
          const lampPower=clamp(1-Math.hypot((obj.z-lampZ)*.82, obj.x-lampSide*2.15)/18,0,1);
          const beamPower=clamp((r.high?66:34)-p.depth,0,35)/35*clamp(1-Math.abs(x-W*.5)/(W*.7),0,1);
          ctx.drawImage(nightTrees[obj.variant],x-w/2,y-h,w,h+.025*s);
          const alpha=ctx.globalAlpha;ctx.globalAlpha*=Math.max(lampPower*.83,beamPower*.53);
          ctx.drawImage(lampTrees[obj.variant],x-w/2,y-h,w,h+.025*s);ctx.globalAlpha=alpha;
        }else ctx.drawImage(trees[obj.variant],x-w/2,y-h,w,h+.025*s);
        break;
      }
      case 'post':
        ctx.fillStyle='#a52727';ctx.fillRect(x-s*.044,y-1.42*s,.088*s,1.42*s);
        ctx.fillStyle='#fff4cc';ctx.fillRect(x-s*.048,y-1.33*s,.096*s,.29*s);
        break;
      case 'banner':
        ctx.fillStyle='#222735';
        for(const k of [-1,1])ctx.fillRect(x+k*1.42*s,y-1.15*s,.1*s,1.15*s);
        ctx.drawImage(sign,x-2*s,y-2.48*s,4*s,1.77*s);
        break;
      case 'turn':
        ctx.fillStyle='#111723';ctx.fillRect(x-s*.05,y-2*s,.1*s,2*s);
        ctx.fillStyle='#fff';ctx.fillRect(x-s*.44,y-1.98*s,.88*s,.96*s);
        ctx.save();ctx.translate(x,y-1.5*s);ctx.scale(s*obj.sign,s);
        ctx.fillStyle='#de240a';ctx.beginPath();ctx.moveTo(-.39,-.48);ctx.lineTo(.1,-.48);
        ctx.lineTo(.42,0);ctx.lineTo(.1,.48);ctx.lineTo(-.39,.48);ctx.lineTo(-.04,0);ctx.fill();ctx.restore();break;
      case 'flare':{
        const w=s*(5+Math.sin(t*37)*.31);
        ctx.save();ctx.globalCompositeOperation='lighter';
        ctx.drawImage(glow,x-w/2,y-s*.45-w*.5,w,w);
        ctx.globalAlpha*=.52;ctx.drawImage(glow,x-w*.62,y-w*.15,w*1.24,w*.32);
        ctx.restore();break;
      }
      case 'finish':{
        const half=r.track.width+.4;
        ctx.fillStyle='#131b28';
        for(const k of [-1,1])ctx.fillRect(x+(half*k-.18)*s,y-s*5,.36*s,5*s);
        ctx.fillStyle='#d3ab78';ctx.fillRect(x-(half+.26)*s,y-5.3*s,(half+.26)*2*s,s*1.5);
        ctx.fillStyle='#101524';ctx.font='italic '+s+'px Race';ctx.textAlign='center';ctx.fillText('ФИНИШ',x,y-s*4.2);
        for(let a=0;a<3;a++)for(let b=0;b<20;b++){
          ctx.fillStyle=(a+b)%2?'white':'#152237';
          ctx.fillRect(x+half*s*(b/10-1),y+a*.038*s,half*s*.101,.039*s);
        }break;
      }
    }
  }
  ctx.globalAlpha=1;
}
// Atmosphere is applied to the world alone so that instruments stay readable.
function dusk(r) {
  const falloff=ctx.createLinearGradient(0,0,0,H*.69);
  const dark=r.id===0;
  falloff.addColorStop(0,dark?'#060606f8':'#06091468');
  falloff.addColorStop(.38,dark?'#151313c4':'#0b172a20');
  falloff.addColorStop(.55,dark?'#27221d88':'#1221391c');
  falloff.addColorStop(.72,dark?'#0e0e0f36':'#06091409');
  falloff.addColorStop(1,dark?'#08070665':'#04070d6b');
  ctx.fillStyle=falloff;ctx.fillRect(0,0,W,H);
  // Depth mist around the vanishing point; the near road remains crisp.
  const mist=ctx.createLinearGradient(0,horizon-H*.13,0,horizon+H*.135);
  mist.addColorStop(0,'#00000000');
  mist.addColorStop(.47,['#93806a29','#9ec5de43','#d2becb28'][r.id]);
  mist.addColorStop(1,'#00000000');
  ctx.fillStyle=mist;ctx.fillRect(0,horizon-H*.13,W,H*.265);
  if(dark&&r.high){
    ctx.save();ctx.translate(W/2,horizon);ctx.scale(.45*W,.13*H);
    const beam=ctx.createRadialGradient(0,0,0,0,0,1);
    beam.addColorStop(0,'#ebe6cd41');beam.addColorStop(1,'#fffae600');
    ctx.fillStyle=beam;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  for(let i=r.first;i<r.objects.length;i++){
    const o=r.objects[i],d=o.z-r.z;
    if(d>145)break;
    if(o.type!=='lamp'||d<1.6)continue;
    const foot=project(r,o.z,o.x),top=project(r,o.z,o.x*.39,6.1);
    const {y,scale:s}=foot,u=foot.x,head=top.x,v=top.y;
    if(foot.depth<.7||top.depth<.7)continue;
    if(head<-s*3||head>W+3*s)continue;
    ctx.save();ctx.globalAlpha=clamp((145-d)/72,0,1);
    ctx.strokeStyle='#121519';ctx.lineWidth=Math.max(1,s*.115);ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(u,y);ctx.lineTo(u,v+s*.8);ctx.quadraticCurveTo(u,v-s*.3,head,v);ctx.stroke();
    ctx.fillStyle='#252121';ctx.fillRect(head-s*.32,v-s*.15,s*.64,.21*s);
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha*=r.id===0?1:.52;
    const pool=(x,y,w,h,bright,dim)=>{
      ctx.save();ctx.translate(x,y);ctx.scale(w,h);
      const grad=ctx.createRadialGradient(0,0,0,0,0,1);
      grad.addColorStop(0,bright);grad.addColorStop(.39,dim);grad.addColorStop(1,'#ff994400');
      ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
    };
    pool(head,y,s*7.7,s*1.12,'#ffc075a8','#bd80453b');
    // A soft broken reflection stretches toward the driver on packed snow.
    pool(head,y+s*.43,s*1.45,s*.49,'#ffd9a46e','#d6964825');
    // Broad amber atmospheric scattering around the lamp, plus a small
    // bright core and restrained streak from wet glass.
    pool(head,v+s*2.5,s*9.5+10,s*7+10,'#d8954d78','#b9712938');
    pool(head,v,s*3.4+10,s*2.9+10,'#ffd7a1ee','#e8a05450');
    pool(head,v,s*10+12,s*.09,'#ffda967b','#e9973918');
    ctx.fillStyle='#fff9de';ctx.fillRect(head-s*.27,v,s*.54,Math.max(1,s*.095));
    ctx.restore();
  }
  const shade=ctx.createRadialGradient(W/2,H*.42,H*.10,W/2,H*.42,Math.max(W*.56,H*.62));
  shade.addColorStop(0,'#00000000');shade.addColorStop(1,dark?'#000000c5':'#00040c88');
  ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
}

const dropRandom=randomSeries(2701);
const drops=Array.from({length:1120},()=>[dropRandom(),dropRandom(),dropRandom(),dropRandom()]);
function driftingSnow(r){
  if(!windSnow)return;
  ctx.save();ctx.globalAlpha= r.id===0?.37:r.id===1?.49:.21;
  const size=H*.21,time=r.weatherTime;
  // Thin, low sheets of snow cross the visible road in world time.
  for(let i=0;i<4;i++){
    const p=(time*(r.id===1?.075:.038)+i*.27)%1;
    const x=W*(p*1.7-.35),y=horizon+H*(.025+i*.028);
    ctx.drawImage(windSnow,x-W*.26,y-size*.5,W*.52,size*.68);
  }
  // Rear tyre snow appears along the outside edge of the glass during an
  // oversteer slide, not as a constant effect. It scales with actual slip.
  const drift=clamp(Math.max(r.drift||0,Math.abs(r.slip||0)*2.1)*r.speed/13,0,1);
  if(drift>.06){
    const side=Math.sign(r.slip||r.yawRate||1);
    ctx.globalAlpha=drift*.60;
    const xpos=side>0?-W*.19:W*.69;
    ctx.drawImage(windSnow,xpos,H*.43,W*.53,H*.20);
    ctx.globalAlpha=drift*.25;ctx.drawImage(windSnow,xpos+side*W*.07,H*.37,W*.47,H*.15);
  }
  ctx.restore();
}
function glass(r){
  const w=W,h=H,portrait=h>w;
  const foot=portrait?.61:.59;
  const phase=r.wipe;
  const angle=(1-Math.cos(phase*Math.PI*2))*.93;
  const span=portrait?w*.68:Math.min(w*.37,h*.68);
  const base=h*foot;
  // Beads of water stay fixed on the glass; wipers cut through the wet
  // arc. Upper glass and corners retain smaller glittering droplets.
  ctx.save();
  const shadows=new Path2D(),highlights=new Path2D(),specs=new Path2D();
  const scale=Math.min(1.7,Math.max(.65,h/620));
  const lampAmount=r.id===0?clamp(1-Math.abs(((r.z+24)%54)-30)/24,0,1):.45;
  for(let i=0;i<drops.length;i++){
    const [a,b,size,salt]=drops[i],x=a*w,y=(b*b*.96+.015)*base;
    let swept=false;
    for(const pivot of [.53,.89]){
      const dx=pivot*w-x,dy=base-y;
      if(dx*dx+dy*dy<span*span && Math.atan2(dy,dx)<angle+.045)swept=true;
    }
    const edge=a<.13||a>.90||y<h*.16;
    if(swept||(!edge&&salt>clamp(r.wet*.94,0,1)))continue;
    if(edge&&salt>.80)continue;
    const radius=(.22+size*size*2.05)*scale;
    shadows.moveTo(x+radius,y);shadows.ellipse(x,y,radius*(1.15+.18*salt),radius,.14,0,Math.PI*2);
    highlights.moveTo(x-radius*.70,y-radius*.36);highlights.lineTo(x-radius*.10,y-radius*.55);
    if(size>.72){specs.moveTo(x+radius*.67,y+radius*.47);specs.lineTo(x+radius*.90,y+.9*radius);}
  }
  ctx.fillStyle='#06070d70';ctx.fill(shadows);
  ctx.strokeStyle=r.id===0?'rgba(246,224,190,'+(.34+lampAmount*.25)+')':'rgba(217,239,255,.52)';
  ctx.lineWidth=Math.max(.55,h/1220);ctx.stroke(highlights);
  ctx.strokeStyle='rgba(255,255,255,.27)';ctx.lineWidth=Math.max(.45,h/1550);ctx.stroke(specs);
  for(const pivot of [.53,.89]){
    ctx.save();ctx.translate(w*pivot,base);ctx.rotate(angle);
    ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#090c0f';
    ctx.lineWidth=Math.max(3,span*.017);
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-span*.35,-span*.07);ctx.lineTo(-span*.63,-span*.07);ctx.stroke();
    ctx.lineWidth=Math.max(4,span*.023);ctx.beginPath();ctx.moveTo(-span*.26,-span*.07);ctx.lineTo(-span,-span*.07);ctx.stroke();
    ctx.strokeStyle='#46515d';ctx.lineWidth=.85;ctx.stroke();ctx.restore();
  }
  ctx.restore();
}

// Render a small rearward view using the same road, posts and passing trees.
const rear=buffer(300,88);
function mirrors(r){
  if(W<H*.95)return;
  const c=rear;
  const sky=c.createLinearGradient(0,0,0,88);
  sky.addColorStop(0,'#131617');sky.addColorStop(.48,'#484b4f');sky.addColorStop(1,'#24292f');
  c.fillStyle=sky;c.fillRect(0,0,300,88);
  const rearX=d=>{
    const pt=sample(r.road,Math.max(0,r.z-d));
    return 150+(pt.x-ox+heading*Math.min(d,r.z))*127/d;
  };
  for(let i=1;i<55;i++){
    const d=175/i,u=rearX(d),offset=127*r.track.width/d;
    const ty=((1535-Math.floor((r.z-d)*78))%1536+1536)%1536;
    c.fillStyle='#848991';c.fillRect(0,33+i,300,1.3);
    c.drawImage(texture,0,ty,2048,Math.min(3,1536-ty),u-offset*2,33+i,offset*4,1.35);
  }
  const rearTint=c.createLinearGradient(0,33,0,88);
  rearTint.addColorStop(0,'#25272a98');rearTint.addColorStop(.52,'#1c1c1fa0');rearTint.addColorStop(1,'#24272d80');
  c.fillStyle=rearTint;c.fillRect(0,33,300,55);
  for(let j=0;j<20;j++){
    const d=4+3.5*j+r.z%3.5;
    const u=rearX(d),s=127/d;
    for(const side of [-1,1]){
      const x=u+side*s*(r.track.width+2);
      c.fillStyle='#f8b587';c.fillRect(x,33,1,s*.5);
    }
  }
  for(let i=Math.max(0,r.first-210);i<r.first;i++){
    const o=r.objects[i],d=r.z-o.z;
    if(o.type!=='tree'||d>86 || d<2)continue;
    const size=o.height*127/d,u=rearX(d)+o.x*127/d;
    if(u<-.25*size||u>300+.25*size)continue;
    c.drawImage((r.id===0?nightTrees:trees)[o.variant],u-size*.22,33+175/d-size,size*.44,size);
  }
  if(windSnow&&Math.abs(r.slip||0)>.07){
    c.globalAlpha=clamp(Math.abs(r.slip)*1.2,0,.6);c.drawImage(windSnow,0,35,300,75);c.globalAlpha=1;
  }
  const mirror=(x,y,w,h,side)=>{
    ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,h*.22);
    ctx.lineWidth=h*.29;ctx.strokeStyle='#07090d';ctx.stroke();ctx.clip();
    ctx.drawImage(c.canvas,0,0,side?145:300,88,x,y,w,h);
    const frost=ctx.createLinearGradient(x,y,x,y+h);
    frost.addColorStop(0,'#b4c3ce43');frost.addColorStop(.3,'#22262a16');frost.addColorStop(1,'#b6bfc539');
    ctx.fillStyle=frost;ctx.fillRect(x,y,w,h);
    ctx.strokeStyle='#e3f0ff34';ctx.lineWidth=.65;ctx.beginPath();
    for(let i=0;i<35;i++){
      const [u,v,q]=drops[i],dx=x+u*w,dy=y+v*h;
      ctx.moveTo(dx,dy);ctx.lineTo(dx+.3+q,dy+.3);
    }
    ctx.stroke();ctx.restore();
  };
  const size=Math.min(W*.166,H*.345);
  mirror(W*.643,H*.146,size,size*.24,false);
  mirror(W*.012,H*.443,size*.43,size*.21,true);
}

const interiors=[
  {x:334,y:346,r:181,dials:[294,384,239,38],path:'M162 295 L239 298 Q334 269 421 298 L510 300 510 355 419 350 403 421 261 421 245 349 161 354Z'},
  {x:357,y:342,r:169,dials:[319,397,245,34],path:'M196 332 Q212 315 287 296 Q349 258 424 294 L516 328 521 364 441 363 385 422 332 422 270 363 197 370Z'},
  {x:329,y:342,r:177,dials:[290,370,236,36],path:'M164 338 Q178 311 252 291 Q329 253 411 292 L493 332 487 366 417 365 400 422 260 422 242 365 166 364Z'}
];
function gauge(x,y,r,value,limit,tach){
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle='#100f10';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
  const max=tach?8:limit/20;
  const angle=v=>2.49+4.4*v/max;
  ctx.font='bold 5px sans-serif';ctx.textAlign='center';
  for(let i=0;i<=max*4;i++){
    const a=angle(i/4);
    ctx.save();ctx.rotate(a);
    ctx.fillStyle=tach&&i>25?'#ff3e1e':'#ff922f';
    ctx.fillRect(r-3.5,-.4,i%4===0?3.5:1.55,.8);ctx.restore();
    if(!(i%4)){
      ctx.fillStyle='#ffae52';ctx.fillText(tach?i/4:i*5,(r-9)*Math.cos(a),(r-9)*Math.sin(a)+2);
    }
  }
  ctx.rotate(angle(max*value/limit));ctx.fillStyle='#ff8933';ctx.fillRect(-4,-.68,r,1.36);
  ctx.fillStyle='#242324';ctx.beginPath();ctx.arc(0,0,3,0,7);ctx.fill();
  ctx.restore();
}
// Keep the gauge cluster fixed as the hub, lower spokes and rim marker
// turn together. The original dash artwork ends just below the airbag.
function steeringWheel(r,img,c){
  const angle=r.steeringAngle;
  const radius=[183,177,177][r.carId];
  const high=[195,185,196][r.carId];
  ctx.save();
  ctx.translate(c.x,c.y);
  ctx.scale(1,high/radius);
  ctx.save();
  ctx.beginPath();ctx.arc(0,0,radius-20,0,Math.PI*2);ctx.clip();
  ctx.fillStyle='#07080b';ctx.fillRect(-radius,r.carId===0?-49:-54,2*radius,250);
  ctx.rotate(angle);
  const texture=ctx.createLinearGradient(-70,0,70,0);
  texture.addColorStop(0,'#1d2025');texture.addColorStop(.24,'#0a0a0d');
  texture.addColorStop(.62,'#17171b');texture.addColorStop(1,'#08090d');
  ctx.fillStyle=texture;
  if(r.carId===1){
    const spoke=new Path2D('M-54 42 Q-25 73 -24 165 H24 Q25 73 54 42 Z');
    ctx.fill(spoke);
    ctx.strokeStyle='#252932';ctx.lineWidth=1;ctx.stroke(spoke);
  }else{
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);
      const spoke=new Path2D('M29 52 L71 49 Q59 92 137 113 L102 153 Q42 113 29 52 Z');
      ctx.fill(spoke);ctx.strokeStyle='#24252b';ctx.lineWidth=1;ctx.stroke(spoke);
      ctx.restore();
    }
  }
  ctx.scale(1,radius/high);ctx.translate(-c.x,-c.y);
  ctx.clip(new Path2D(c.path));ctx.drawImage(img,0,0,750,422);
  ctx.restore();
  // A leather centre stripe stays attached to the rim through multiple turns.
  ctx.rotate(angle);
  const stripe=ctx.createRadialGradient(0,0,radius-27,0,0,radius);
  stripe.addColorStop(0,'#674321');stripe.addColorStop(.47,'#d79847');stripe.addColorStop(1,'#fbd794');
  ctx.strokeStyle=stripe;ctx.lineWidth=22;
  ctx.beginPath();ctx.arc(0,0,radius-13,-Math.PI/2-.039,-Math.PI/2+.039);ctx.stroke();
  ctx.restore();
}
function cabin(r,shock){
  const c=interiors[r.carId],img=dashboards[r.carId], [a,b,y,rad]=c.dials;
  const h=H*(W<H?.75:.81),w=clamp(W*1.01,h*1.58,h*1.96);
  ctx.save();ctx.translate((W-w)*.5,H*(W<H?.317:.224)+shock*H*.016);
  ctx.scale(w/750,h/422);
  // Extend only the outer edges of the dashboard on ultra-wide phones,
  // continuing the A-pillar at the same slope all the way to the roof.
  const pad=Math.max(0,(W/w-1)*375+1);
  ctx.save();ctx.translate(-pad,0);ctx.scale(1+pad/129,1);
  ctx.transform(1,0,.4,1,0,0);
  ctx.drawImage(img,0,0,img.width*129/750,2,0,-200,129,201);
  ctx.restore();
  if(pad>0){
    const side=img.width/750;
    ctx.drawImage(img,0,0,side*129,img.height,-pad,0,pad+129,422);
    ctx.drawImage(img,side*552,0,side*198,img.height,552,0,198+pad,422);
    ctx.drawImage(img,side*128,0,side*425,img.height,128,0,425,422);
  }else ctx.drawImage(img,0,0,750,422);
  if(photo.naturalWidth){
    ctx.save();const portrait=W<H;
    const pos=portrait?375+W/w*375-42:Math.min(596+pad*.56,375+W/w*226);
    ctx.translate(pos,portrait?188:204);ctx.rotate(.08);
    if(portrait)ctx.scale(.61,.61);
    ctx.fillStyle='#0c131dc9';ctx.fillRect(-2,1,55,61);
    ctx.fillStyle='#d2d3cd';ctx.fillRect(-3,-3,54,59);
    ctx.drawImage(photo,0,0,48,48);
    ctx.fillStyle='#ffe2a591';ctx.fillRect(11,-6,26,8);
    ctx.restore();
  }
  gauge(a,y,rad,r.speed*3.6,r.carId===1?280:260,false);
  gauge(b,y,rad,r.rpm,8000,true);
  steeringWheel(r,img,c);
  ctx.restore();
}
function cracks(r){
  const t=r.crash,rand=randomSeries(3455);
  ctx.save();ctx.translate(W*.52,H*.34);
  ctx.strokeStyle='#e2f5ffbc';ctx.lineWidth=1.2;
  for(let i=0;i<19;i++){
    const angle=i*2.4,x=Math.cos(angle)*W*.032,y=Math.sin(angle)*W*.032;
    ctx.beginPath();ctx.moveTo(0,0);
    for(let j=1;j<=16;j++){
      const ax=x*j+(rand()-.5)*W*.018,ay=y*j+(rand()-.5)*H*.03;
      if(j<t*60)ctx.lineTo(ax,ay);
      const side=rand()-.5;
      if(j<t*55&&j%3===0){ctx.lineTo(ax+y*side,ay-x*side);ctx.moveTo(ax,ay)}
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle='rgba(235,249,255,'+Math.max(0,.8-t*3)+')';ctx.fillRect(0,0,W,H);
}
function renderRace(r,t){
  const pt=sample(r.road,r.z);
  const shock=r.phase==='crash'?Math.sin(r.crash*37)*Math.exp(-r.crash*4):0;
  const heave=Math.sin(r.z*1.8)+.53*Math.sin(r.z*.83)+.39*Math.sin(r.z*3.1);
  const bounce=heave*Math.min(35,r.speed)*(r.snow?.00019:.000036);
  F=Math.min(W*.82,Math.max(W*.58,H*.72))*(1.015-.0012*r.speed);
  horizon=H*((W<H?.395:.385)+r.pitch*.002+bounce+shock*.12);
  ox=pt.x+Math.cos(pt.angle)*r.x;oz=pt.forward-Math.sin(pt.angle)*r.x;oy=pt.y+1.32;
  const yaw=pt.angle+r.yaw+shock*.08;camSin=Math.sin(yaw);camCos=Math.cos(yaw);
  heading=Math.tan(yaw);tilt=pt.dy*.83;
  ctx.clearRect(0,0,W,H);
  const immersive=World.draw(r,pt,shock,bounce);
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(-r.roll+shock*.075);ctx.scale(1.03,1.03);ctx.translate(-W/2,-H/2);
  if(!immersive){landscape(r);scenery(r,t);dusk(r)}
  if(!immersive)snowflakes(ctx,W,H,t,{travel:34000-r.z,v:r.speed,turn:r.yawRate});
  driftingSnow(r);
  glass(r);
  if(r.phase==='crash')cracks(r);
  ctx.restore();
  cabin(r,shock);
  const roof=ctx.createLinearGradient(0,0,0,H*.19);
  roof.addColorStop(0,'#040609');roof.addColorStop(.31,'#040609ee');roof.addColorStop(1,'#04060900');
  ctx.fillStyle=roof;ctx.fillRect(0,0,W,H*.19);
  mirrors(r);
}
