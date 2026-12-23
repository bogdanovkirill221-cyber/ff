const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const sim = vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../race.js'), 'utf8'), sim);

function tick(race, ...buttons) {
  const keys = new Set(buttons);
  for (let i=0; i<12; i++) sim.drive(race,keys,1/120);
}

for (let map=0; map<3; map++) {
  for (let car=0; car<3; car++) {
    const race=sim.createRace(map,car);
    test(race.track.name+' / '+race.car.name,()=>{
      for(let step=0;step<2000;step++) {
        const bend=race.road[Math.floor(race.z+12)].k;
        const error=-race.x-.58*race.side+bend*race.speed**2*.18;
        // Brake before curves using the grip and radius ahead. At a fixed
        // 112 km/h the ice and pass now exceed the tyres' lateral limit.
        let target=33;
        for(let distance=0;distance<90;distance+=3){
          const curvature=Math.abs(race.road[Math.floor(race.z)+distance].k);
          const safeSquared=7.5*race.track.grip*race.car.grip/(curvature+.00001);
          target=Math.min(target,Math.sqrt(safeSquared+Math.max(0,distance-12)*10));
        }
        tick(race,race.speed<target?'KeyW':race.speed>target+.55?'KeyS':'',
          error>.25?'KeyD':error<-.25?'KeyA':'');
        if(race.phase!=='run')break;
      }
      assert.equal(race.phase,'finish');
      assert.equal(race.z,race.track.length);
    });
  }
}
test('Coasting, snow resistance and braking',()=>{
  const coast=sim.createRace(0,1);
  tick(coast);
  assert.equal(coast.elapsed,0);
  coast.speed=25;
  coast.phase='run';
  const snow={...coast,x:5.7};
  const braking={...coast};
  tick(coast);
  tick(snow);
  tick(braking,'KeyS');
  assert.ok(coast.speed<25 && coast.speed>24);
  assert.ok(snow.snow && snow.speed<coast.speed);
  assert.ok(braking.speed<coast.speed);
});
test('Tree collision stops the timer',()=>{
  const race=sim.createRace(0,1);
  for(let i=0;i<200;i++)tick(race,'KeyW','KeyA');
  assert.equal(race.phase,'crash');
  const end=race.elapsed;
  tick(race,'KeyW');
  assert.equal(race.elapsed,end);
  assert.equal(race.speed,0);
  assert.equal(sim.formatTime(100),'01:40.00');
});
test('Touch throttle, steering, handbrake and coasting',()=>{
  const race=sim.createRace(0,1);
  const full={...race,throttle:1};
  race.throttle=.4;
  race.wheel=-.35;
  tick(race);
  tick(full);
  assert.ok(race.speed>0 && race.speed<full.speed);
  assert.ok(race.steer<0 && race.x<0);
  race.wheel=0;
  race.throttle=0;
  const coasting={...race,speed:14};
  const braking={...coasting};
  tick(coasting);
  tick(braking,'Space');
  assert.ok(coasting.speed>braking.speed);
  assert.ok(Math.abs(coasting.steer)<Math.abs(race.steer));
});
test('Turn warnings match the road before the finish',()=>{
  for(let id=0;id<3;id++){
    const {notes,road,track}=sim.createRace(id,1);
    assert.ok(notes.length>5);
    for(const note of notes){
      assert.ok(note.z<track.length && note.limit>0);
      assert.equal(note.sign,Math.sign(road[note.z].k));
    }
  }
});
test('A turn changes heading before translating the car, with mirrored left and right response',()=>{
  const right=sim.createRace(0,1);
  right.phase='run';right.speed=20;
  const left={...right};
  tick(right,'KeyD');tick(left,'KeyA');
  assert.ok(right.yaw>0 && right.courseAngle>0);
  assert.ok(right.x>0 && right.x<.12);
  assert.ok(Math.abs(left.x+right.x)<1e-8);
  assert.ok(Math.abs(left.yaw+right.yaw)<1e-8);
  const x=right.x;
  tick(right);
  assert.ok(right.x>x);
});
test('No sideways movement at rest, and a short steering input can be countered',()=>{
  const r=sim.createRace(0,1);
  r.phase='run';
  for(let i=0;i<5;i++)tick(r,'KeyD');
  assert.equal(r.x,0);assert.equal(r.yaw,0);
  r.speed=22;
  tick(r,'KeyD');tick(r,'KeyD');
  const yaw=r.yaw;
  for(let i=0;i<7;i++)tick(r,'KeyA');
  assert.ok(r.yaw<yaw);
});
test('Tyre slip increases on the handbrake and decays when released',()=>{
  const r=sim.createRace(0,1);
  r.phase='run';r.speed=26;
  const normal={...r};
  for(let i=0;i<4;i++){tick(r,'KeyD','Space');tick(normal,'KeyD')}
  const slip=Math.abs(r.slip);
  assert.ok(slip>Math.abs(normal.slip)*1.5);
  for(let i=0;i<7;i++)tick(r);
  assert.ok(Math.abs(r.slip)<slip*.5);
});
test('Rear-wheel drive produces power oversteer, with more slip on ice',()=>{
  function powered(map,car,gas){
    const r=sim.createRace(map,car);r.phase='run';r.speed=12;
    for(let i=0;i<8;i++)tick(r,gas?'KeyW':'','KeyD');
    return r;
  }
  const coasting=powered(0,1,false),snow=powered(0,1,true),ice=powered(1,1,true);
  assert.ok(snow.drift>.25 && snow.slip>.18);
  assert.ok(ice.drift>snow.drift && ice.slip>snow.slip);
  assert.ok(coasting.drift<.04 && Math.abs(coasting.slip)<.04);
  const e34=powered(0,0,true),e39=powered(0,2,true);
  assert.ok(e39.drift>e34.drift && e39.slip>e34.slip);
});
test('A handbrake slide can be sustained on gas or caught with opposite lock',()=>{
  const r=sim.createRace(0,1);r.phase='run';r.speed=20;r.gear=2;
  for(let i=0;i<5;i++)tick(r,'KeyD','Space');
  assert.ok(r.drift>.85 && r.slip>.18);
  assert.ok(r.yaw>r.courseAngle && r.courseAngle>0);
  const sustaining={...r},coasting={...r},opposite={...r};
  for(let i=0;i<5;i++){
    tick(sustaining,'KeyW');tick(coasting);tick(opposite,'KeyW','KeyA');
  }
  assert.ok(sustaining.drift>.45 && sustaining.slip>r.slip);
  assert.ok(coasting.drift<sustaining.drift && Math.abs(coasting.slip)<sustaining.slip);
  assert.ok(opposite.yawRate<0 && opposite.roadWheel<0);
  // Opposite lock corrects the nose while velocity still carries right.
  assert.ok(opposite.courseAngle>0 && opposite.slip<sustaining.slip);
  assert.ok(Math.abs(opposite.slip-(opposite.yaw-opposite.courseAngle))<1e-10);
});
test('Handbrake alone does not invent a slide on a straight road',()=>{
  const r=sim.createRace(1,1);r.phase='run';r.speed=20;r.gear=2;
  for(let i=0;i<7;i++)tick(r,'Space');
  assert.equal(r.drift,0);assert.equal(r.slip,0);assert.equal(r.x,0);
  assert.ok(r.speed<20 && r.speed>0);
});
test('The same drift inputs mirror left and right',()=>{
  const right=sim.createRace(0,1);right.phase='run';right.speed=20;right.gear=2;
  const left={...right};
  for(let i=0;i<4;i++){tick(right,'KeyD','Space');tick(left,'KeyA','Space')}
  assert.ok(right.drift>.8);
  assert.ok(Math.abs(right.drift-left.drift)<1e-10);
  assert.ok(Math.abs(right.slip+left.slip)<1e-10);
  assert.ok(Math.abs(right.x+left.x)<1e-10);
});
test('Steering sensitivity affects small movements and cornering is traction limited',()=>{
  const r=sim.createRace(0,1);
  r.phase='run';r.speed=22;r.wheel=.35;
  const gentle={...r,sensitivity:.65},sharp={...r,sensitivity:1.35};
  for(let i=0;i<3;i++){tick(gentle);tick(sharp)}
  assert.ok(sharp.yaw>gentle.yaw*1.6);
  const ice={...r,track:{...r.track,grip:.7}};
  for(let i=0;i<6;i++){tick(r,'KeyD');tick(ice,'KeyD')}
  assert.ok(ice.courseAngle<r.courseAngle);
});
test('Road sample advances in one metre steps in world space',()=>{
  const {road}=sim.createRace(2,1);
  for(let i=0;i<road.length-1;i++){
    const a=road[i],b=road[i+1];
    assert.ok(Math.abs(Math.hypot(b.x-a.x,b.forward-a.forward)-1)<1e-8);
  }
});
test('The cutscene never moves the car or consumes race time',()=>{
  const r=sim.createRace(0,1);
  r.phase='intro';
  for(let i=0;i<60;i++)tick(r,'KeyW','KeyD');
  assert.equal(r.elapsed,0);assert.equal(r.z,0);assert.equal(r.steeringAngle,0);
});
test('Rack moves at a finite rate, reaches mechanical lock, and recentres',()=>{
  for(let id=0;id<3;id++){
    const r=sim.createRace(0,id);
    tick(r,'ArrowLeft');
    assert.ok(r.steeringAngle<0 && r.steeringAngle>=-1);
    for(let i=0;i<22;i++)tick(r,'ArrowLeft');
    assert.ok(Math.abs(r.roadWheel*180/Math.PI+r.car.lock)<.05);
    assert.ok(Math.abs(r.steeringAngle)>Math.PI*2);
    assert.equal(r.phase,'ready');assert.equal(r.elapsed,0);
    for(let i=0;i<40;i++)tick(r);
    assert.ok(Math.abs(r.steeringAngle)<.03);
  }
});
test('A button permits smaller steering angles at motorway speed',()=>{
  const slow=sim.createRace(0,1);
  slow.phase='run';slow.speed=3;
  const fast={...slow,speed:32};
  for(let i=0;i<4;i++){tick(fast,'ArrowRight');tick(slow,'ArrowRight')}
  assert.ok(slow.steeringAngle>fast.steeringAngle*3);
  assert.ok(fast.steeringAngle>0);
});
test('Gear change interrupts power and the body pitches under braking',()=>{
  const r=sim.createRace(0,1);
  r.phase='run';r.speed=r.car.gears[0]+.1;r.load=1;
  tick(r,'ArrowUp');
  assert.equal(r.gear,2);assert.ok(r.shift>0 && r.load<.15);
  for(let i=0;i<6;i++)tick(r,'ArrowUp');
  assert.ok(r.pitch>0 && r.load>.9);
  for(let i=0;i<4;i++)tick(r,'ArrowDown');
  assert.ok(r.pitch<0 && r.load<.01);
});
test('Braking and cornering share the available grip',()=>{
  const r=sim.createRace(0,1);
  r.phase='run';r.speed=23;
  const loaded={...r,lateral:9};
  sim.drive(r,new Set(['KeyS']),1/120);
  sim.drive(loaded,new Set(['KeyS']),1/120);
  assert.ok(loaded.speed>r.speed && loaded.speed<23);
});

vm.runInContext(fs.readFileSync(require.resolve('../audio.js'), 'utf8'), sim);
test('Engine loops use the output device sample rate, with distinct and bounded waveforms',()=>{
  for(const sampleRate of [44100,48000]){
    const context={sampleRate,createBuffer(channels,length){
      const samples=new Float32Array(length);
      return {getChannelData:()=>samples};
    }};
    const loops=[0,1,2].map(id=>sim.exhaustLoop(context,id).getChannelData(0));
    for(const samples of loops){
      assert.equal(samples.length,Math.round(sampleRate*23/20));
      assert.ok(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
      assert.ok(samples.some(x=>Math.abs(x)>.5));
    }
    assert.ok(loops[0].some((x,i)=>Math.abs(x-loops[1][i])>.2));
    assert.ok(loops[1].some((x,i)=>Math.abs(x-loops[2][i])>.2));
  }
});
