'use strict';

const tracks = [
  {name:'Полярный лес', region:'Хибины', temp:'−34°C', length:2400, width:4.7, grip:1, level:'Лёгкая'},
  {name:'Белый лёд', region:'Имандра', temp:'−28°C', length:3100, width:4.3, grip:.70, level:'Средняя'},
  {name:'Перевал', region:'Ловозёры', temp:'−19°C', length:3800, width:4, grip:.9, level:'Сложная'}
];
const cars = [
  {name:'BMW E34', model:'535i', hp:211, wheelbase:2.76, acceleration:5, max:49, grip:.93, brake:8.4, ratio:16.5, lock:33, redline:6150, gears:[14,24,36,49,61]},
  {name:'BMW E36', model:'M3', hp:286, wheelbase:2.70, acceleration:6.25, max:54, grip:1.04, brake:9.1, ratio:15.4, lock:32, redline:7050, gears:[16,27,40,52,66]},
  {name:'BMW E39', model:'M5', hp:400, wheelbase:2.83, acceleration:7.3, max:60, grip:.89, brake:9.5, ratio:15.9, lock:34, redline:6800, gears:[17,29,43,56,70,83]}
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
  let x=0, slope=0, y=0, forward=0;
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
    road.push({x,y,forward,dx:Math.sin(dx),dz:Math.cos(dx),dy,angle:dx,k:dx-slope});
    x+=Math.sin(dx);forward+=Math.cos(dx);slope=dx;y+=dy;
    if(m%16===0)for(let side of [-1,1])objects.push({z:m,type:'post',x:side*(track.width+.2)});
    if(m%190===29 && m<track.length-30)
      objects.push({z:m,x:(m%380===29?1:-1)*(track.width+2.5),type:'banner'});
    if(m%54===30 && id!==1)
      objects.push({z:m,type:'lamp',x:(m%108===30?1:-1)*(track.width+.95)});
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
          height:(open?3:5.7)+rand()*(open?3:7.8),variant:Math.floor(rand()*4)});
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
    if(m-z>12)notes.push({z,sign,limit:Math.min(150,10*Math.round(.36*Math.sqrt(7.5*track.grip/peak)))});
  }
  return {id,track,road,objects,notes};
}
function sample(road,z) {
  const a=road[Math.floor(z)], t=z%1;
  const b=road[Math.floor(z)+1];
  return {x:a.x+a.dx*t,y:a.y+a.dy*t,forward:a.forward+a.dz*t,dx:a.dx,dy:a.dy,
    angle:a.angle+(b.angle-a.angle)*t,k:b.k};
}
function createRace(map,car){
  return {...course(map),car:cars[car],carId:car,z:0,x:0,speed:0,side:0,steer:0,
    weatherTime:0,wheel:0,sensitivity:1,throttle:0,yaw:0,courseAngle:0,yawRate:0,steeringAngle:0,roadWheel:0,shift:0,shiftId:0,
    pitchRate:0,rollRate:0,lateral:0,slip:0,drift:0,roll:0,load:0,wipers:false,wipe:0,wet:.45,elapsed:0,pitch:0,gear:1,rpm:900,first:0,snow:false,high:false,crash:0,phase:'ready'};
}
// Handwheel and road wheel angles are radians. The driver has a finite
// hand-over-hand speed even at a standstill. A tap at speed uses only a
// fraction of the mechanical rack, with quicker return as caster builds.
function steerCar(r,keys,dt){
  const digital=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const dir=r.wheel||digital, v=r.speed, {ratio,lock}=r.car;
  const limit=lock*Math.PI/180;
  const cruiseTravel=limit/(1+.0136*v*v)+.013;
  // A sliding rear axle needs considerably more opposite rack angle than a
  // tyre already gripping at the same speed. Do not deaden countersteer.
  const catching=dir*r.slip<0?Math.min(.24,Math.abs(r.slip)*.78)*r.drift:0;
  const travel=Math.min(limit,cruiseTravel+catching);
  const target=clamp(dir*travel*r.sensitivity,-limit,limit)*ratio;
  const overLock=Math.abs(r.steeringAngle)>travel*ratio*1.03;
  const response=overLock?.048:!dir?.083+.29/(1+.11*v*v):dir*r.steeringAngle<0?.08:r.wheel?.095:.18;
  const rate=overLock?9.8+Math.min(v*.45,9):dir?9.8:5.8+Math.min(v*.55,6);
  const step=(target-r.steeringAngle)*(1-Math.exp(-dt/response));
  r.steeringAngle+=clamp(step,-rate*dt,rate*dt);
  r.roadWheel=r.steeringAngle/ratio;
  r.steer=r.roadWheel/limit;
}
function drive(r,keys,dt){
  if(r.phase!=='ready'&&r.phase!=='run')return;
  steerCar(r,keys,dt);
  const {track,car}=r;
  const gas=(keys.has('KeyW')||keys.has('ArrowUp'))?1:r.throttle;
  const brake=keys.has('KeyS')||keys.has('ArrowDown');
  const handbrake=keys.has('Space');
  if(r.phase==='ready'&&gas)r.phase='run';
  if(r.phase!=='run')return;
  r.elapsed+=dt;
  const pt=sample(r.road,r.z);
  const depth=clamp((Math.abs(r.x)-track.width+.55)/1.3,0,1);
  r.snow=depth>.14;
  const grip=track.grip*car.grip*(1-.28*depth);
  const oldSpeed=r.speed;
  // Sliding across the tread scrubs speed even with the accelerator down.
  const scrub=r.speed*.31*Math.abs(Math.sin(r.slip))*r.drift;
  const drag=.32+.00152*r.speed*r.speed + depth*(2.15+.39*r.speed)+scrub;
  const limits=car.gears;
  r.shift=Math.max(0,r.shift-dt);
  if(!r.shift){
    const previous=r.gear;
    if(r.gear<limits.length&&r.speed>limits[r.gear-1])r.gear++;
    if(r.gear>1&&r.speed<limits[r.gear-2]*.73)r.gear--;
    if(previous!==r.gear){r.shift=r.gear>previous?.185:.14;r.shiftId++}
  }
  const pedal=brake||handbrake||r.shift?0:gas;
  r.load+=(pedal-r.load)*(1-Math.exp(-dt*(pedal?12:24)));
  const revs=r.speed/limits[r.gear-1];
  const engine=clamp(revs*car.redline+80*r.load,850+r.load*890,car.redline+80);
  r.rpm+=(engine-r.rpm)*(1-Math.exp(-dt*13));

  // Contact patches share their available force between cornering and
  // acceleration. Weight moves onto the driven rear axle under power.
  const available=10.9*grip;
  const cornerUse=clamp(r.lateral/available,-1,1);
  const rearLoad=clamp(.555+.018*r.pitch,.44,.69);
  const traction=available*rearLoad*Math.sqrt(1-.78*cornerUse**2)*(1-.16*r.drift);
  const torque=(1-.39*(revs-.68)**2)*(1-.24*r.speed/car.max);
  const driveForce=Math.min(traction,car.acceleration*torque*r.load);
  const coast=(!gas&&!r.shift)?Math.min(r.speed*.075,.18+.85*revs):0;
  const braking=car.brake*grip*Math.sqrt(1-.6*cornerUse**2);
  const force=brake?-braking:handbrake?-5.7*grip:driveForce-coast;
  const accel=force-drag-9.81*pt.dy;
  r.speed=clamp(r.speed+accel*dt,0,car.max);
  const v=(oldSpeed+r.speed)*.5;
  // Damped pitch and roll, including rebound when braking to a stop.
  const load=(r.speed-oldSpeed)/dt;
  r.pitchRate+=((load-r.pitch)*104-14*r.pitchRate)*dt;
  r.pitch+=r.pitchRate*dt;

  const wheelAngle=r.roadWheel;
  // Driven rear tyres spend their available friction on longitudinal force
  // as well as turning. A fast steering input at lower speed plus throttle,
  // or a locked rear axle, breaks rear grip; the front axle stays steerable.
  // Grip recovery is progressive (particularly on polished ice), not an
  // instantaneous switch that snaps the vehicle to its direction of travel.
  const cornerForce=available*Math.sqrt(Math.max(.12,1-(force/available)**2));
  const yawLimit=cornerForce/Math.max(3,v);
  const targetYaw=v*Math.tan(wheelAngle)/car.wheelbase;
  const desired=clamp(targetYaw,-yawLimit*1.14,yawLimit*1.14);
  const wheelDemand=clamp((Math.abs(wheelAngle)-.072)/.115,0,1);
  const powerUse=car.acceleration*torque*r.load/Math.max(.1,available*rearLoad);
  const speedWindow=clamp((v-5)/4,0,1)*clamp((27-v)/7,0,1);
  const powerSlide=wheelDemand*clamp((powerUse-.52)/.40,0,1)*speedWindow
    *clamp(1.38-grip*.42,.75,1.12);
  const sustaining=gas&&!brake?clamp(Math.abs(r.slip)/.36,0,1)*r.drift*.92:0;
  const locking=handbrake&&v>3?clamp(Math.abs(wheelAngle)*16+Math.abs(r.slip)*4,0,1):0;
  const requested=brake?0:Math.max(powerSlide,sustaining,locking);
  const relax=requested>r.drift?(handbrake?8:3.6):(gas&&!brake?2.3:5.4)*grip;
  r.drift+=(requested-r.drift)*(1-Math.exp(-dt*relax));
  r.drift=clamp(r.drift,0,1);

  const sliding=r.drift;
  // The nose can rotate more rapidly when rear grip is lost, while the
  // actual trajectory lags behind. Opposite lock reverses the yaw moment.
  const yawResponse=(handbrake?6:11)*(.6+.4*grip)*(1-.32*sliding);
  const opposite=wheelAngle*r.slip<0;
  const yawTarget=desired*(1+sliding*(opposite?.55:2.05));
  r.yawRate+=(yawTarget-r.yawRate)*(1-Math.exp(-dt*yawResponse));
  if(v>.01)r.yaw+=r.yawRate*dt;

  // Direction of travel and body heading are independent. Sliding tyres
  // cannot redirect momentum instantly. The front wheel still generates a
  // lateral force, while reduced rear grip limits how quickly it bites.
  const gripTime=(.072+v*.0018+sliding*.90)/grip;
  if(v<.01){r.yawRate=0;r.courseAngle=r.yaw;r.drift=0}
  const cornerScale=1-.63*sliding;
  const velocityTurn=clamp((r.yaw+(.38+.68*sliding)*wheelAngle*Math.min(1,v/5)-r.courseAngle)/gripTime,
    -yawLimit*cornerScale,yawLimit*cornerScale);
  r.courseAngle+=velocityTurn*dt;
  r.slip=r.yaw-r.courseAngle;
  const selfAlign=(2.25*(1-sliding)+.24*sliding)*(opposite?1.38:1);
  r.yaw-=r.slip*(1-Math.exp(-dt*selfAlign));
  r.slip=r.yaw-r.courseAngle;
  r.lateral=velocityTurn*v;
  r.rollRate+=((-.00295*r.lateral-r.roll)*78-11*r.rollRate)*dt;
  r.roll+=r.rollRate*dt;

  r.side=v*Math.sin(r.courseAngle);
  r.x+=r.side*dt;
  r.z+=v*Math.cos(r.courseAngle)*dt/(1-pt.k*r.x);
  const delta=sample(r.road,r.z).angle-pt.angle;
  r.yaw=clamp(r.yaw-delta,-1.23,1.23);
  r.courseAngle=clamp(r.courseAngle-delta,-1.22,1.22);
  r.slip=r.yaw-r.courseAngle;
  // A deep bank arrests sideways travel if the car passes between trunks.
  if(Math.abs(r.x)>track.width+4.4){
    r.x=Math.sign(r.x)*(track.width+4.4);
    r.courseAngle*=Math.exp(-dt*5);r.yaw*=Math.exp(-dt*4);
    r.slip=r.yaw-r.courseAngle;
  }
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
