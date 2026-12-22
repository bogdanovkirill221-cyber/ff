'use strict';

const $=id=>document.getElementById(id);
const scene=$('scene'),ctx=scene.getContext('2d',{alpha:false});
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
let trees,dashboards,glow,sign,texture,shadow;
function billboard(){
  const c=buffer(600,265);
  c.fillStyle='#0a1525';c.fillRect(0,0,600,265);
  if(photo.naturalWidth)c.drawImage(photo,6,6,253,253);
  c.fillStyle='#c0fc35';c.fillRect(260,5,12,255);
  c.transform(1,0,-.15,1,0,0);
  c.font='82px Race';c.fillStyle='#fff';c.fillText('SEVER',307,122);
  c.fillStyle='#c0fc35';c.fillText('RALLY',323,210);
  sign=c.canvas;
}
photo.onload=billboard;
const artReady=Promise.all(['pine','road','e34','e36','e39','map0','map1','map2'].map(loadPic)).then(()=>{
  const pine=keyed(images.pine);
  trees=[0,1,2,3].map(i=>{
    const c=buffer(pine.width/4,pine.height);
    c.drawImage(pine,-i*c.canvas.width,0);
    // Moonlit side of each tree.
    c.globalCompositeOperation='source-atop';
    c.fillStyle='rgba(2,12,29,.46)';c.fillRect(0,0,pine.width,pine.height);
    return c.canvas;
  });
  dashboards=['e34','e36','e39'].map(name=>keyed(images[name]));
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
  for(let i=0;i<v.length;i+=4){
    const lateral=Math.abs(((i/4)%2048)-1024);
    const packed=clamp((338-lateral)/55,0,1);
    const intensity=(v[i+1]-166)*1.6+190-packed*15;
    v[i]=intensity;v[i+1]=intensity+4;v[i+2]=intensity+9;
  }
  t.putImageData(surface,0,0);
  texture=t.canvas;
  const sh=buffer(100,100),fade=sh.createRadialGradient(50,50,0,50,50,50);
  fade.addColorStop(0,'#000717dd');fade.addColorStop(1,'#02133100');
  sh.fillStyle=fade;sh.fillRect(0,0,100,100);shadow=sh.canvas;
  billboard();
});
let W,H,F,horizon,ox,oy,heading,tilt;
function resize(){
  const ratio=Math.min(devicePixelRatio,1500/innerWidth,1000/innerHeight);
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
        const x=w*.5+(b-.5)*w*20/z,y=h*.35+((d+t*.06)%1-.5)*h*18/z;
        const rush=(speed.v*.006)/z;
        c.moveTo(x,y);c.lineTo(x+(x-w*.5)*rush,y+1+(y-h*.35)*rush);
      }
    }
    c.stroke();
  }
  c.restore();
}
function project(r,z){
  const pt=sample(r.road,z),d=z-r.z,scale=F/d;
  return {x:W*.5+(pt.x-ox-heading*d)*scale,y:horizon+(oy-pt.y+tilt*d)*scale,scale};
}
function landscape(r){
  const bg=images['map'+r.id];
  const w=Math.max(W*1.34,H*2.07), h=w/3;
  const y=horizon-h*(r.id===0?.61:.58)+tilt*F*.65;
  ctx.fillStyle=['#243953','#355865','#b58e93'][r.id];ctx.fillRect(0,0,W,H);
  ctx.drawImage(bg,(W-w)/2-heading*W*.34,y,w,h);
  // Project the snowy surface in scanlines for variable elevation and sharp bends.
  let edge=Math.floor(H*.75),prev=1.1;
  for(let d=1.1;d<215;d+=Math.max(.018,d*d/(F*1.7))){
    const p=project(r,r.z+d);
    const top=Math.floor(p.y);
    if(top>=edge)continue;
    const width=p.scale*r.track.width*6.66;
    const texY=(1535-Math.floor((r.z+d)*78)%1536);
    const srcH=Math.min(1536-texY,Math.max(1,78*(d-prev)));
    // Snow, ice and the adjacent shoulders use the same local light field.
    if(p.x-width/2>0 || p.x+width/2<W){
      ctx.fillStyle=['#a0b0c1','#a1baca','#c4b5c5'][r.id];ctx.fillRect(0,top,W,edge-top);
    }
    ctx.drawImage(texture,0,texY,2048,srcH,p.x-width/2,top,width,edge-top);
    edge=top;prev=d;
  }
  ctx.save();
  ctx.beginPath();ctx.rect(0,edge,W,H-edge);ctx.clip();
  // The headlight mask multiplies the snow texture, keeping the ruts visible.
  const far=project(r,r.z+(r.high?98:27)).y;
  const beamY=horizon+F*.16;
  ctx.translate(W*.5,beamY);
  ctx.scale(F*(r.high?.82:.87),Math.max(25,beamY-far)*1.03);
  const light=ctx.createRadialGradient(0,0,0,0,0,1);
  light.addColorStop(0,r.high?'#ffffff':'#fff6df');
  light.addColorStop(.52,r.high?'#fffdf3':'#f1e5d6');
  light.addColorStop(.87,r.high?'#dce4ec':'#9397a0');
  light.addColorStop(1,['#364f77','#3c5a74','#cbabba'][r.id]);
  ctx.globalCompositeOperation='multiply';
  ctx.fillStyle=light;ctx.fillRect(-6,-8,12,16);
  ctx.restore();
}
function scenery(r,t){
  let end=r.first;
  while(end<r.objects.length && r.objects[end].z<r.z+205)end++;
  for(let i=end-1;i>=r.first;i--){
    const obj=r.objects[i],d=obj.z-r.z;
    if(d<.6)continue;
    const p=project(r,obj.z),s=p.scale,x=p.x+obj.x*s;
    if(x<-6*s||x>W+6*s)continue;
    const y=p.y;
    ctx.globalAlpha=clamp((205-d)/118,0,1);
    switch(obj.type){
      case 'tree':{
        const h=s*obj.height,w=h*.444;
        if(x<-w*.5||x>W+w*.5)break;
        ctx.drawImage(shadow,x-w*.43,y-s*.48,w*.86,s*.96);
        ctx.drawImage(trees[obj.variant],x-w/2,y-h,w,h+.025*s);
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
        ctx.fillStyle='#c0fc35';ctx.fillRect(x-(half+.26)*s,y-5.3*s,(half+.26)*2*s,s*1.5);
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
function cabin(r,shock){
  const c=interiors[r.carId],img=dashboards[r.carId], [a,b,y,rad]=c.dials;
  const h=Math.max(H*.81,Math.min(W*.54,H*.86)),w=Math.max(W*1.01,h*1.77);
  ctx.save();ctx.translate((W-w)*.5,H*.249+shock*H*.016);
  ctx.scale(w/750,h/422);
  // Extend the A-pillar beyond the viewport in tall layouts.
  const edge=[79,78,100][r.carId];
  ctx.save();ctx.transform(1,0,.25,1,0,0);
  ctx.drawImage(img,0,1,img.width*(edge-1)/750,2,0,-200,edge,201);
  ctx.restore();
  ctx.drawImage(img,0,0,750,422);
  if(photo.naturalWidth){
    ctx.save();ctx.translate(656,225);ctx.rotate(.105);
    ctx.fillStyle='#0c131dc9';ctx.fillRect(-2,1,55,61);
    ctx.fillStyle='#d2d3cd';ctx.fillRect(-3,-3,54,59);
    ctx.drawImage(photo,0,0,48,48);
    ctx.fillStyle='#ffe2a591';ctx.fillRect(11,-6,26,8);
    ctx.restore();
  }
  gauge(a,y,rad,r.speed*3.6,r.carId===1?280:260,false);
  gauge(b,y,rad,r.rpm,8000,true);
  // Fixed instruments behind a separately clipped rotating steering hub.
  ctx.save();ctx.beginPath();ctx.arc(c.x,c.y,c.r-16,0,7);ctx.clip();
  ctx.fillStyle='#06080b';ctx.fillRect(0,r.carId===0?292:278,750,200);
  ctx.translate(c.x,c.y);ctx.rotate(r.steer*.39);ctx.translate(-c.x,-c.y);
  ctx.clip(new Path2D(c.path));ctx.drawImage(img,0,0,750,422);
  ctx.restore();ctx.restore();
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
  const bounce=Math.sin(r.z*1.8)*r.speed*(r.snow?.00018:.000035);
  horizon=H*(.335+r.pitch*.002+bounce+shock*.12);
  ox=pt.x+r.x;oy=pt.y+1.63;
  heading=pt.dx+r.side*.008+shock*.09;tilt=pt.dy*.83;
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(r.steer*.012+shock*.075);ctx.scale(1.03,1.03);ctx.translate(-W/2,-H/2);
  landscape(r);scenery(r,t);
  snowflakes(ctx,W,H,t,{travel:34000-r.z,v:r.speed});
  if(r.phase==='crash')cracks(r);
  ctx.restore();
  cabin(r,shock);
}
