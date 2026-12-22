'use strict';

const tracks = [
  {name:'Полярный лес', region:'Хибины', temp:'−34°C', length:2400, width:4.7, grip:1, level:'Лёгкая'},
  {name:'Белый лёд', region:'Имандра', temp:'−28°C', length:3100, width:4.3, grip:.70, level:'Средняя'},
  {name:'Перевал', region:'Ловозёры', temp:'−19°C', length:3800, width:4, grip:.9, level:'Сложная'}
];
const cars = [
  {name:'BMW E34', model:'535i', hp:211, acceleration:5, max:49, grip:.93, brake:8.4},
  {name:'BMW E36', model:'M3', hp:286, acceleration:6.25, max:54, grip:1.04, brake:9.1},
  {name:'BMW E39', model:'M5', hp:400, acceleration:7.3, max:60, grip:.89, brake:9.5}
];
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
function randomSeries(seed) {
  return () => {
    seed = Math.imul(1664525,seed) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
}
function formatTime(seconds) {
  const num = Math.floor(seconds*100);
  const two = n => String(n).padStart(2,'0');
  return two(Math.floor(num/6000))+':'+two(Math.floor(num/100)%60)+'.'+two(num%100);
}

// Road samples in metres. The driver moves in the local frame of the centreline.
function course(id) {
  const track=tracks[id], rand=randomSeries(841+id);
  const road=[], objects=[];
  let x=0, slope=0, y=0;
  for(let m=0;m<track.length+330;m++){
    const s=Math.max(m-48,0);
    const bend=[
      .30*Math.sin(s/61)+.14*Math.sin(s/32),
      -.45*Math.sin(s/80)+.23*Math.sin(s/40),
      .37*Math.sin(s/39)+.18*Math.sin(s/24)
    ][id];
    const smooth=clamp(s/55,0,1)*clamp((track.length-m)/85,0,1);
    const dx=bend*smooth;
    const dy=[.034*Math.sin(m/71)+.011*Math.sin(m/29),.006*Math.sin(m/90),
      .07*Math.sin(m/59)+.033*Math.sin(m/35)][id];
    road.push({x,y,dx,dy,k:dx-slope});
    x+=dx; slope=dx; y+=dy;
    if(m%16===0)for(let side of [-1,1])objects.push({z:m,type:'post',x:side*(track.width+.2)});
    if(m%190===29 && m<track.length-30)
      objects.push({z:m,x:(m%380===29?1:-1)*(track.width+2.5),type:'banner'});
    if(m%65===23 && id!==1)
      objects.push({z:m,type:'lamp',x:(m%130===23?1:-1)*(track.width+.95)});
    if(m===track.length-5 || (id===1 && m%220===126))
      objects.push({z:m,type:'flare',x:(m%330===14?-1:1)*(track.width+.65)});
    if(m%40===0 && Math.abs(road[m].k)>.0058){
      const sign=Math.sign(road[m].k);
      for(let j=0;j<3;j++)objects.push({z:m+j*6,type:'turn',x:-sign*(track.width+.55),sign});
    }
    for(let side of [-1,1]){
      const open=id===1&&side===1 || id===2&&side===-1;
      if(m%7===0 && m>5 && (m%190<20 || m%190>34 || side!==(m%380<190?1:-1))) {
        objects.push({z:m+rand()*2.5,type:'tree',x:side*(track.width+1.9+rand()*1.75),
          height:(open?3:6)+rand()*(open?2:6),variant:Math.floor(rand()*4)});
      }
      if(!open && m%2===0){
        objects.push({z:m+rand()*2,type:'tree',x:side*(track.width+5+rand()*25),
          height:9+rand()*12,variant:Math.floor(rand()*4)});
      }
    }
  }
  objects.push({type:'finish',x:0,z:track.length});
  objects.sort((a,b)=>a.z-b.z);
  // A pace note marks each sustained change of direction, before the apex.
  const notes=[];
  for(let m=5;m<track.length;){
    const sign=Math.sign(road[m].k);
    if(Math.abs(road[m].k)<.003){m++;continue}
    const z=m;
    let peak=0;
    while(m<track.length && road[m].k*sign>.0018){
      peak=Math.max(peak,Math.abs(road[m++].k));
    }
    if(m-z>12)notes.push({z,sign,limit:Math.min(150,10*Math.round(.36*Math.sqrt(9*track.grip/peak)))});
  }
  return {id,track,road,objects,notes};
}
function sample(road,z) {
  const a=road[Math.floor(z)], t=z%1;
  return {x:a.x+a.dx*t,y:a.y+a.dy*t,dx:a.dx,dy:a.dy,k:a.k};
}
function createRace(map,car){
  return {...course(map),car:cars[car],carId:car,z:0,x:0,speed:0,side:0,steer:0,
    wheel:0,throttle:0,wipers:false,wipe:0,wet:.45,elapsed:0,pitch:0,gear:1,rpm:900,first:0,snow:false,high:false,crash:0,phase:'ready'};
}
function drive(r,keys,dt){
  const {track,car}=r;
  const gas=(keys.has('KeyW')||keys.has('ArrowUp'))?1:r.throttle;
  const brake=keys.has('KeyS')||keys.has('ArrowDown');
  const handbrake=keys.has('Space');
  if(r.phase==='ready'&&gas)r.phase='run';
  if(r.phase!=='run')return;
  r.elapsed+=dt;
  const dir=r.wheel||Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const grip=track.grip*car.grip*(handbrake?.69:1);
  const depth=clamp((Math.abs(r.x)-track.width+.55)/1.3,0,1);
  r.snow=depth>.14;
  r.steer+=(dir-r.steer)*(1-Math.exp(-dt*(dir?6:9)*grip));
  const drag=.5+.00165*r.speed*r.speed + depth*(1.9+.38*r.speed);
  const power=car.acceleration*(1-.18*r.speed/car.max);
  const accel=(brake?-car.brake*grip:handbrake?-6.5:gas*power)-drag;
  r.speed=clamp(r.speed+accel*dt,0,car.max);
  r.pitch+=((r.speed>0?accel:0)-r.pitch)*dt*4;
  r.gear=Math.min(5,1+Math.floor(r.speed/12));
  r.rpm=900+((r.speed-(r.gear-1)*12)+4*(r.gear-1))/(12+4*(r.gear-1))*5900;
  // Tyre grip damps lateral motion. Curvature creates outward acceleration v²/R.
  const k=r.road[Math.floor(r.z)].k;
  const target=r.steer*Math.min(.55*r.speed,9.3)*grip*(handbrake?1.7:1);
  r.side+=((target-r.side)*(2.6*grip+depth*1.6)-k*r.speed*r.speed)*dt;
  r.x+=r.side*dt;
  // Snowbank at the outer edge stops a car slipping between adjacent trunks.
  if(Math.abs(r.x)>track.width+4.4){
    r.x=Math.sign(r.x)*(track.width+4.4);
    r.side=0;
  }
  r.z+=r.speed*dt;
  while(r.first<r.objects.length && r.objects[r.first].z<r.z-2)r.first++;
  for(let i=r.first;i<r.objects.length && r.objects[i].z<r.z+2.5;i++){
    const obj=r.objects[i];
    if(obj.type==='tree'&&Math.abs(obj.x-r.x)<1.12 && obj.z>r.z-.5){
      r.impact=r.speed;
      r.phase='crash';r.speed=0;
      return;
    }
  }
  if(r.z>=track.length){r.z=track.length;r.phase='finish'}
}
