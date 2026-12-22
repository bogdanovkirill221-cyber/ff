'use strict';

function read(key,fallback){
  try{return localStorage.getItem('sever.'+key)??fallback}catch{return fallback}
}
function save(key,value){
  try{localStorage.setItem('sever.'+key,value);return true}catch{return false}
}
let trackId=+read('map','0'),carId=+read('car','1'),muted=read('mute','0')==='1';
let race=null,paused=false,loading=false;
const keys=new Set(),modal=$('modal'),music={};
const icon=name=>'<svg><use href="#'+name+'"/></svg>';
const bestKey=()=> 'best.'+trackId+'.'+carId;
const km=track=>(track.length/1000).toFixed(1).replace('.',',')+' км';
function updateMenu(){
  const track=tracks[trackId],car=cars[carId];
  $('region').textContent=track.region;
  $('temp').textContent=track.temp;
  $('trackName').textContent=track.name;
  $('carName').textContent=car.name;
  $('distance').textContent=km(track)+'  ·  '+track.level;
  $('power').textContent=car.model+'  ·  '+car.hp+' л. с.';
  $('trackPic').src='assets/map'+trackId+'.webp';
  $('carPic').src='assets/car'+carId+'.webp';
  $('driver').textContent=read('name','Кирилл');
  $('sound').innerHTML=icon(muted?'mute':'volume');
  $('sound').title=muted?'Включить звук':'Выключить звук';
  $('best').textContent=read(bestKey(),0)?formatTime(+read(bestKey())):'--:--.--';
  $('profile').querySelector('img').src=photo.src;
}
photo.src=read('portrait','assets/pilot.webp');
updateMenu();
function audioStart(){
  if(!window.AudioContext||muted)return;
  if(music.ac){music.ac.resume();return}
  const ac=music.ac=new AudioContext();
  music.motor=ac.createGain();music.motor.gain.value=0;
  music.filter=ac.createBiquadFilter();music.filter.frequency.value=350;
  music.motor.connect(music.filter);music.filter.connect(ac.destination);
  music.osc=[1,2,3].map((n)=>{
    const tone=ac.createOscillator(),gain=ac.createGain();
    tone.type=n===1?'triangle':n===2?'sine':'sawtooth';
    gain.gain.value=n===1?.67:n===2?.35:.155;
    tone.connect(gain);gain.connect(music.motor);tone.start();return tone;
  });
  const noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),channel=noise.getChannelData(0);
  for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1;
  music.noise=noise;
  const wind=ac.createBufferSource(),filter=ac.createBiquadFilter();
  music.road=ac.createGain();music.road.gain.value=0;
  filter.frequency.value=750;wind.buffer=noise;wind.loop=true;
  music.tires=ac.createGain();music.tires.gain.value=0;
  const rasp=ac.createBiquadFilter();rasp.type='bandpass';rasp.frequency.value=1560;
  wind.connect(rasp);rasp.connect(music.tires);music.tires.connect(ac.destination);
  wind.connect(filter);filter.connect(music.road);music.road.connect(ac.destination);wind.start();
}
function audioUpdate(){
  const ac=music.ac;
  if(!ac)return;
  const on=race&&!paused&&!muted&&['ready','run'].includes(race.phase);
  const t=ac.currentTime;
  music.motor.gain.setTargetAtTime(on?.065+race.rpm/93000+race.load*.091:0,t,.05);
  music.tires.gain.setTargetAtTime(on?Math.min(.26,Math.abs(race.slip)*.78)*Math.min(1,race.speed/10):0,t,.045);
  if(on)music.filter.frequency.setTargetAtTime(175+race.rpm*.074+race.load*270,t,.065);
  music.road.gain.setTargetAtTime(on?race.speed*(race.snow?.009:.002):0,t,.08);
  if(on){
    const pulses=race.rpm*(race.carId===2?4:3)/60;
    music.osc.forEach((o,i)=>o.frequency.setTargetAtTime(pulses*[.5,1,1.505][i],t,.04));
  }
}
function impact(){
  if(!music.ac||muted)return;
  const ac=music.ac,hit=ac.createBufferSource(),gain=ac.createGain(),filter=ac.createBiquadFilter();
  hit.buffer=music.noise;filter.frequency.setValueAtTime(3800,ac.currentTime);
  filter.frequency.exponentialRampToValueAtTime(100,ac.currentTime+.35);
  gain.gain.setValueAtTime(.9,ac.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.9);
  hit.connect(filter);filter.connect(gain);gain.connect(ac.destination);hit.start();
}
function mute(){
  muted=!muted;save('mute',muted?'1':'0');audioStart();audioUpdate();updateMenu();
}
$('sound').onclick=mute;
$('fullscreen').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{panel('Полный экран','<p class="info">На iPhone открой меню «Поделиться» в Safari и выбери «На экран Домой». На компьютере можно нажать F11.</p>')}
};
function dismiss(){
  if(modal.open)modal.close();
  paused=false;release();audioUpdate();
}
function panel(title,body,actions=[],close=true){
  const box=$('contents');
  box.innerHTML='<div class="dialogHead"><h2>'+title+'</h2>'+(close?'<button class="square" id="dismiss" aria-label="Закрыть">'+icon('close')+'</button>':'')+'</div>'+body;
  if(close)$('dismiss').onclick=dismiss;
  if(actions.length){
    const row=document.createElement('div');row.className='actions';box.append(row);
    actions.forEach(([label,action],i)=>{
      const btn=document.createElement('button');btn.textContent=label;
      if(!i)btn.className='accent';btn.onclick=action;row.append(btn);
    });
  }
  if(!modal.open)modal.showModal();
}
modal.oncancel=e=>{e.preventDefault();if($('dismiss'))dismiss();else menu()};
modal.onclick=e=>{if(e.target===modal&&$('dismiss'))dismiss()};
function choose(isCar){
  const list=isCar?cars:tracks,active=isCar?carId:trackId;
  panel(isCar?'Автомобиль':'Трасса',list.map((opt,i)=>
    '<button class="option '+(active===i?'active':'')+'"><img class="'+(isCar?'vehicle':'')+'" src="assets/'+(isCar?'car':'map')+i+'.webp" alt=""><span>'+opt.name+'<small>'+
    (isCar?opt.model+' · '+opt.hp+' л. с.':km(opt)+' · '+opt.level)+'</small></span></button>').join(''));
  document.querySelectorAll('.option').forEach((el,i)=>el.onclick=()=>{
    if(isCar)carId=i;else trackId=i;
    save(isCar?'car':'map',i);updateMenu();dismiss();
  });
}
$('trackSelect').onclick=()=>choose(false);
$('carSelect').onclick=()=>choose(true);
function steeringSettings(){
  const ratio=clamp(Number(read('sensitivity','100'))||100,65,135);
  return '<label class="sensitivity"><span>Чувствительность руля <output id="percent">'+ratio+'%</output></span>'+
    '<input type="range" min="65" max="135" step="5" id="sensitivity" value="'+ratio+'"></label>';
}
$('contents').addEventListener('input',event=>{
  if(event.target.id!=='sensitivity')return;
  const n=event.target.valueAsNumber;
  $('percent').textContent=n+'%';
  if(race)race.sensitivity=n/100;
  save('sensitivity',n);
});
$('controls').onclick=()=>panel('Управление',
  steeringSettings()+[['Газ','W / ↑'],['Тормоз','S / ↓'],['Ручник','Пробел'],['Дворники','E'],['Поворот','A D / ← →'],['Ближний / дальний','F'],['Звук','M'],['Заново','R'],['Пауза','Esc / P']].map(([a,b])=>'<div class="keyrow">'+a+'<kbd>'+b+'</kbd></div>').join('')+
  '<p class="info">На телефоне веди левым пальцем по рулю. Справа тяни газ вверх для разгона, вниз для сброса. Для скольжения зажми ручник. Время идёт с первого нажатия на газ.</p>');
$('profile').onclick=()=>{
  let src=photo.src;
  panel('Профиль пилота','<div class="identity"><img class="portrait" id="preview" alt=""><button class="change" id="change">Выбрать фото</button></div><input id="pilot" aria-label="Имя пилота" maxlength="16"><p class="info" id="local">Фото в меню, на баннерах и на финише. Изменения сохраняются только в этом браузере.</p>',
    [['Сохранить',()=>{
      save('name',$('pilot').value.trim()||'Кирилл');
      if(!save('portrait',src)){$('local').textContent='Не удалось сохранить фото. Проверь настройки хранилища.';return}
      photo.src=src;updateMenu();dismiss();
    }],['Сбросить',()=>{$('pilot').value='Кирилл';$('preview').src=src='assets/pilot.webp'}]]);
  $('pilot').value=$('driver').textContent;$('preview').src=src;
  $('change').onclick=()=>$('upload').click();
  $('upload').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      const pic=await createImageBitmap(f),dim=Math.min(pic.width,pic.height),c=buffer(480,480);
      c.drawImage(pic,(pic.width-dim)/2,(pic.height-dim)/2,dim,dim,0,0,480,480);
      $('preview').src=src=c.canvas.toDataURL('image/jpeg',.92);pic.close();
    }catch{if($('local'))$('local').textContent='Не удалось открыть фото. Попробуй PNG или JPG.'}
    e.target.value='';
  };
};
function lights(){
  $('light').innerHTML=icon(race.high?'high':'low');
  $('light').classList.toggle('blue',race.high);
  $('light').title=(race.high?'Дальний':'Ближний')+' свет (F)';
}
$('light').onclick=()=>{race.high=!race.high;lights()};
function menu(){
  race=null;dismiss();$('play').hidden=true;$('menu').hidden=false;updateMenu();
}
async function start(){
  if(loading)return;
  loading=true;audioStart();$('go').setAttribute('aria-busy','true');
  try{await artReady}
  catch{$('go').removeAttribute('aria-busy');panel('Ошибка загрузки','<p>Обнови страницу, чтобы загрузить графику.</p>');loading=false;return}
  $('go').removeAttribute('aria-busy');
  dismiss();race=createRace(trackId,carId);loading=false;
  race.sensitivity=clamp(Number(read('sensitivity','100'))||100,65,135)/100;
  $('menu').hidden=true;$('play').hidden=false;$('hud').hidden=false;
  $('wipe').setAttribute('aria-pressed','false');
  lights();audioUpdate();last=performance.now();
}
$('go').onclick=start;
function pauseGame(){
  if(!race||!['ready','run'].includes(race.phase))return;
  if(paused){dismiss();return}
  paused=true;release();audioUpdate();
  panel('Пауза','<p>'+race.track.name+' · '+race.car.name+'</p><p class="info">'+formatTime(race.elapsed)+' · '+Math.round(race.z)+' м</p>'+steeringSettings(),
    [['Продолжить',dismiss],['Заново',start],['В меню',menu],[muted?'Включить звук':'Выключить звук',()=>{mute();dismiss()}]]);
}
$('stop').onclick=pauseGame;
function endRace(win){
  $('hud').hidden=true;
  const record=win&&race.elapsed<+read(bestKey(),Infinity);
  if(record)save(bestKey(),race.elapsed);
  panel(win?'Финиш':'Столкновение',win?
    '<div class="finish"><img id="finishPhoto" alt="Пилот"><h2>ОТПЕР ЗА</h2><h3>'+formatTime(race.elapsed)+'</h3><p class="info">'+race.track.name+' · '+race.car.name+(record?'<br>Новый рекорд!':'')+'</p></div>':
    '<p>Машина врезалась в дерево.</p><p class="info">Пройдено '+Math.round(race.z)+' м · Скорость удара '+Math.round(race.impact*3.6)+' км/ч</p>',
    [['Ещё раз',start],['В меню',menu]],false);
  if(win)$('finishPhoto').src=photo.src;
}
function release(){
  keys.clear();for(const el of fingers.keys())lift(el);
}
function blurGame(){
  release();if(!paused)pauseGame();
}
window.addEventListener('blur',blurGame);
document.addEventListener('visibilitychange',()=>{if(document.hidden)blurGame()});
addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT')return;
  const k=e.code;
  if(modal.open){
    if(k==='KeyR'&&race&&!e.repeat)start();
    if(k==='KeyP'&&paused&&!e.repeat)dismiss();
    return;
  }
  if(k==='KeyM'&&!e.repeat)mute();
  if(!race){
    if(k==='Enter'&&e.target===document.body)start();
    return;
  }
  if(k.startsWith('Arrow')||k==='Space'||k==='Escape')e.preventDefault();
  if(e.repeat)return;
  keys.add(k);
  if(k==='KeyE')$('wipe').click();
  if(k==='KeyF')$('light').click();
  if(k==='KeyR')start();
  if(k==='Escape'||k==='KeyP')pauseGame();
});
addEventListener('keyup',e=>keys.delete(e.code));
const fingers=new Map();
addEventListener('resize',()=>{
  if(!race)return;
  release();
  if(paused||modal.open)renderRace(race,performance.now()/1000);
});
function pedal(el,e){
  if(!race)return;
  const rect=el.getBoundingClientRect();
  if(el.id==='steer'){
    const offset=clamp((e.clientX-rect.left)/rect.width*2-1,-1,1);
    const deflection=clamp((Math.abs(offset)-.035)/.81,0,1);
    race.wheel=Math.sign(offset)*deflection*(.62+.38*deflection);
    el.style.setProperty('--pos',(50+race.wheel*37)+'%');
  }else if(el.id==='gas'){
    // A normal press gives enough thrust to launch. Slide down to feather the gas.
    race.throttle=clamp((rect.bottom-e.clientY)/rect.height*1.52,.1,1);
    el.style.setProperty('--power',race.throttle*100+'%');
  }
}
function lift(el){
  fingers.delete(el);
  el.classList.remove('down');
  if(el.id==='steer'){
    if(race)race.wheel=0;
    el.style.removeProperty('--pos');
  }else if(el.id==='gas'){
    if(race)race.throttle=0;
    el.style.removeProperty('--power');
  }else keys.delete(el.dataset.key);
}
for(const button of document.querySelectorAll('#touch button')){
  button.addEventListener('pointerdown',e=>{
    if(!race||paused||fingers.has(button)||race.phase==='crash')return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    fingers.set(button,e.pointerId);
    if(button.dataset.key)keys.add(button.dataset.key);
    button.classList.add('down');pedal(button,e);
  });
  button.onpointermove=e=>{if(fingers.get(button)===e.pointerId)pedal(button,e)};
  button.onlostpointercapture=button.onpointerup=button.onpointercancel=e=>{
    if(fingers.get(button)===e.pointerId)lift(button);
  };
}
$('play').addEventListener('contextmenu',e=>e.preventDefault());
$('wipe').onclick=()=>{
  race.wipers=!race.wipers;
  $('wipe').setAttribute('aria-pressed',race.wipers);
};
function advanceGlass(dt){
  if(race.wipers || race.wipe>0){
    race.wipe+=dt/1.26;
    if(race.wipe>=1)race.wipe=0;
    if(race.wipe>.48)race.wet=0;
  }
  race.wet=Math.min(1,race.wet+dt*(.036+race.speed*.001));
}
function directions(){
  const note=race.notes.find(n=>n.z>race.z-4);
  const meters=note?Math.max(0,Math.round(note.z-race.z)):Infinity;
  $('guide').hidden=meters>190;
  if($('guide').hidden)return;
  $('guide').classList.toggle('left',note.sign<0);
  $('guide').classList.toggle('slow',meters<75 && race.speed*3.6>note.limit);
  $('turnIn').textContent=meters+' м';
  $('target').textContent='~ '+note.limit+' км/ч';
}
function hud(){
  directions();
  $('time').textContent=formatTime(race.elapsed);
  $('left').textContent=Math.ceil(race.track.length-race.z)+' м';
  $('progress').style.width=race.z/race.track.length*100+'%';
  $('gear').textContent=race.gear;
  $('kmh').textContent=Math.round(race.speed*3.6);
  $('notice').textContent=race.phase==='ready'?(getComputedStyle($('touch')).display!=='none'?'Потяни газ вверх':'W / ↑  —  Газ'):
    race.snow?'Рыхлый снег':race.track.length-race.z<150?'Финиш близко':'';
}
const flakes=$('flakes').getContext('2d');
let last=performance.now();
function frame(now){
  const dt=clamp((now-last)/1000,0,.2);last=now;
  if(!race){
    flakes.clearRect(0,0,innerWidth,innerHeight);
    snowflakes(flakes,innerWidth,innerHeight,now*.001,null,true);
  }else if(!paused&&!modal.open){
    const prior=race.phase;
    for(let d=dt;d>0;d-=1/120)drive(race,keys,Math.min(d,1/120));
    if(race.phase==='crash'){
      if(prior!=='crash')impact();
      race.crash+=dt;
      if(race.crash>=1.15)endRace(false);
    }
    race.weatherTime+=dt;advanceGlass(dt);renderRace(race,now*.001);hud();audioUpdate();
    if(race.phase==='finish')endRace(true);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
