'use strict';

// Reference speed is 2,400 rpm = 20 four-stroke cycles per second. Hand off
// pitch changes and all resonant filtering to the native audio thread.
function exhaustLoop(ac,carId){
  const v8=carId===2, cylinders=v8?8:6;
  const cycles=23, rate=ac.sampleRate;
  const sound=ac.createBuffer(1,Math.round(cycles*rate/20),rate);
  const a=sound.getChannelData(0),rand=randomSeries(193+carId);
  // Pressure and travel time through two unequal exhaust manifolds.
  const banks=v8?[1,-1,-1,1,-1,1,1,-1]:[1,-1,1,-1,1,-1];
  const note=[89,115,76][carId],rasp=[.15,.28,.19][carId];
  const strength=banks.map(()=>.85+rand()*.28);
  for(let n=0;n<cycles*cylinders;n++){
    const cylinder=n%cylinders,bank=banks[cylinder];
    const start=Math.round((n/cylinders/20+bank*(v8?.00054:.00022)+rand()*.00014)*rate);
    const amplitude=strength[cylinder]*(.9+.2*rand())*(bank===1?1:v8?.65:.84);
    let rough=0;
    for(let i=0;i<rate*.049;i++){
      const t=i/rate, phase=Math.PI*2*t;
      rough=rough*.74+.26*(rand()*2-1);
      const pulse=Math.sin(phase*note)*Math.exp(-t*143);
      const bark=Math.sin(phase*(note*3.4+bank*15))*Math.exp(-t*306);
      const crack=(Math.sin(phase*697)*.44+rough*2.7)*Math.exp(-t*565);
      const value=amplitude*(pulse+.32*bark+rasp*crack);
      const j=(a.length+i+start)%a.length;
      a[j]+=value;
      a[(j+Math.round(.0031*rate))%a.length]-=.29*value;
    }
  }
  let dc=0;
  for(const sample of a)dc+=sample/a.length;
  for(let j=0;j<a.length;j++)a[j]=Math.tanh(1.7*(a[j]-dc));
  return sound;
}
function audioStart(){
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context||muted)return;
  if(music.ac){music.ac.resume();return}
  const ac=music.ac=new Context();
  ac.resume();
  const master=music.master=ac.createGain();
  master.connect(ac.destination);
  const bus=()=>{
    const gain=ac.createGain();gain.gain.value=0;gain.connect(master);return gain;
  };
  function filter(type,hz,q=1){
    const node=ac.createBiquadFilter();node.type=type;
    node.frequency.value=hz;node.Q.value=q;
    return node;
  }
  music.motor=bus();music.road=bus();music.tires=bus();music.hiss=bus();
  const tone=music.filter=filter('lowpass',620,.25);
  const cabin=filter('peaking',154,.86);
  cabin.gain.value=4;
  const hp=filter('highpass',34,.55);
  hp.connect(cabin).connect(tone).connect(music.motor);
  music.pipe=hp;music.loops=[];
  const noise=music.noise=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate);
  const channel=noise.getChannelData(0);
  for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1;
  const wind=ac.createBufferSource();
  wind.buffer=noise;wind.loop=true;
  wind.connect(filter('bandpass',1530,.9)).connect(music.tires);
  wind.connect(filter('lowpass',690,.1)).connect(music.road);
  wind.connect(filter('bandpass',735,.8)).connect(music.hiss);
  wind.start();
}
function selectExhaust(car){
  const {ac,loops}=music;
  if(music.engine)music.engine.stop();
  if(!loops[car])loops[car]=exhaustLoop(ac,car);
  const node=music.engine=ac.createBufferSource();
  node.buffer=loops[car];node.loop=true;
  node.playbackRate.value=.36;
  node.connect(music.pipe);node.start();
  music.car=car;
}
function noiseBurst(level,hz,tail,seconds,delay=0){
  if(!music.ac||muted)return;
  const ac=music.ac,when=ac.currentTime+delay;
  const src=ac.createBufferSource(),amp=ac.createGain(),filter=ac.createBiquadFilter();
  src.buffer=music.noise;filter.frequency.setValueAtTime(hz,when);
  filter.frequency.exponentialRampToValueAtTime(tail,when+seconds*.67);
  amp.gain.setValueAtTime(level,when);
  amp.gain.exponentialRampToValueAtTime(.0001,when+seconds);
  src.connect(filter).connect(amp).connect(music.master);
  src.start(when,Math.random());src.stop(when+seconds);
}
function impact(){
  noiseBurst(.95,3600,110,.89);noiseBurst(.52,380,75,.48,.055);
  noiseBurst(.26,6200,1400,.47,.12);
}
function audioUpdate(){
  const ac=music.ac;
  if(!ac)return;
  const on=race&&!paused&&!muted&&['intro','ready','run'].includes(race.phase);
  const t=ac.currentTime;
  const adjust=(param,x,s=.045)=>param.setTargetAtTime(x,t,s);
  adjust(music.master.gain,muted||paused||!race?0:.88,.012);
  const inside=on&&race.phase==='intro';
  const power=on?race.load:0;
  adjust(music.motor.gain,on?(inside?.09:.146)+race.rpm*.000014+power*.18:0,.03);
  adjust(music.tires.gain,on?Math.min(.33,Math.abs(race.slip)*.89)*Math.min(1,race.speed/10):0);
  adjust(music.road.gain,on?race.speed*(race.snow?.010:.0032):0,.085);
  adjust(music.hiss.gain,on?power*race.rpm*.000012:0);
  if(!on){music.active=null;return}
  if(music.car!==race.carId)selectExhaust(race.carId);
  // Load opens the throttle and brings out the higher pipe harmonics.
  adjust(music.filter.frequency,275+race.rpm*.13+power*[825,1480,1000][race.carId]);
  const flutter=Math.sin(t*7.9)*.007+Math.sin(t*19.5)*.003;
  adjust(music.engine.playbackRate,race.rpm/2400*(1+flutter*(1-power)),.019);
  if(music.active===race){
    if(inside){
      for(const [at,volume,hz,len] of [[.42,.23,830,.13],[1.1,.09,3520,.4],[2.46,.07,1160,.36],[3.32,.06,1100,.38],[2.06,.18,780,.14]]){
        if(music.elapsed<at&&race.intro>=at)noiseBurst(volume,hz,275,len);
      }
    }else if(race.rpm>2900&&t>=(music.lastPop||0)+.32){
      const shifting=music.shiftId!==race.shiftId;
      if(shifting||music.power>.52&&power<=.52){
        music.lastPop=t;
        noiseBurst(shifting?.45:.31,1050,128,.18);
        if(!shifting&&race.rpm>4100)noiseBurst(.24,745,92,.14,.115);
      }
    }
  }
  music.power=power;music.active=race;music.shiftId=race.shiftId;music.elapsed=race.intro||0;
}
