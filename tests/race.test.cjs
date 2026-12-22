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
        tick(race,race.speed<31?'KeyW':'',error>.25?'KeyD':error<-.25?'KeyA':'');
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
