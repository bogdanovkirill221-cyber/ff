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
