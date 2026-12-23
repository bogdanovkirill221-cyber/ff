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
function mute(){
  muted=!muted;save('mute',muted?'1':'0');audioStart();audioUpdate();updateMenu();
}
$('sound').onclick=mute;
async function lockLandscape(){
  if(!matchMedia('(any-pointer:coarse)').matches)return;
  try{await screen.orientation.lock('landscape')}catch{/* Safari uses device rotation. */}
}
$('fullscreen').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else{await document.documentElement.requestFullscreen();lockLandscape()}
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
const sensitivity=()=>clamp(Number(read('sensitivity','100'))||100,65,135);
function steeringSettings(){
  return '<div class="sensitivity"><span>Чувствительность руля</span><button aria-label="Уменьшить" data-step="-5">−</button>'+
    '<output id="percent">'+sensitivity()+'%</output><button aria-label="Увеличить" data-step="5">+</button></div>';
}
$('contents').addEventListener('click',event=>{
  const step=Number(event.target.dataset.step);
  if(!step)return;
  const n=clamp(parseInt($('percent').textContent)+step,65,135);
  $('percent').textContent=n+'%';
  if(race)race.sensitivity=n/100;
  save('sensitivity',n);
});
$('controls').onclick=()=>panel('Управление',
  steeringSettings()+[['Газ','W / ↑'],['Тормоз','S / ↓'],['Ручник','Пробел'],['Дворники','E'],['Поворот','A D / ← →'],['Ближний / дальний','F'],['Звук','M'],['Заново','R'],['Пауза','Esc / P']].map(([a,b])=>'<div class="keyrow">'+a+'<kbd>'+b+'</kbd></div>').join('')+
  '<p class="info">Поверни телефон горизонтально. Слева держи стрелку для поворота, справа нажимай газ, тормоз или ручник. Для небольших поправок слегка коснись стрелки. Время идёт с первого нажатия на газ.</p>');
const printPhoto=new Image();
printPhoto.src=read('memory',images.memory.src);
$('profile').onclick=()=>{
  let src=photo.src,print=printPhoto.src;
  panel('Профиль пилота','<div class="identity"><img class="portrait" id="preview" alt=""><button class="change" id="change">Фото пилота</button></div>'+
    '<div class="identity"><img id="printPreview" alt=""><button class="change" id="memory">Фото под козырьком</button></div>'+
    '<input id="pilot" aria-label="Имя пилота" maxlength="16"><p class="info" id="local">Фото пилота видно в меню, на баннерах и на финише. Обе фотографии сохраняются в этом браузере.</p>',
    [['Сохранить',()=>{
      save('name',$('pilot').value.trim()||'Кирилл');
      if(!save('portrait',src)||!save('memory',print)){$('local').textContent='Не удалось сохранить фото. Проверь настройки хранилища.';return}
      photo.src=src;printPhoto.src=print;updateMenu();dismiss();
    }],['Сбросить',()=>{
      $('pilot').value='Кирилл';$('preview').src=src='assets/pilot.webp';
      $('printPreview').src=print=images.memory.src;
    }]]);
  $('pilot').value=$('driver').textContent;$('preview').src=src;$('printPreview').src=print;
  let memory=false;
  $('change').onclick=()=>{memory=false;$('upload').click()};
  $('memory').onclick=()=>{memory=true;$('upload').click()};
  $('upload').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    const isPrint=memory;
    try{
      const pic=await createImageBitmap(f);
      const w=isPrint?540:480,h=isPrint?720:480,c=buffer(w,h);
      const scale=Math.max(w/pic.width,h/pic.height);
      c.drawImage(pic,(w-pic.width*scale)*.5,(h-pic.height*scale)*.5,pic.width*scale,pic.height*scale);
      pic.close();
      const url=c.canvas.toDataURL('image/jpeg',.92);
      if(isPrint)$('printPreview').src=print=url;
      else $('preview').src=src=url;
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
  closeIntro();race=null;dismiss();$('play').hidden=true;$('menu').hidden=false;updateMenu();
}
async function start(showIntro=false){
  if(loading)return;
  loading=true;audioStart();
  if(showIntro===true)lockLandscape();
  $('go').setAttribute('aria-busy','true');
  try{await artReady}
  catch{$('go').removeAttribute('aria-busy');panel('Ошибка загрузки','<p>Обнови страницу, чтобы загрузить графику.</p>');loading=false;return}
  $('go').removeAttribute('aria-busy');
  dismiss();race=createRace(trackId,carId);loading=false;
  race.sensitivity=sensitivity()/100;
  $('menu').hidden=true;$('play').hidden=false;$('hud').hidden=false;
  $('wipe').setAttribute('aria-pressed','false');
  if(showIntro===true){
    race.phase='intro';race.intro=0;
    $('hud').hidden=true;$('cinema').hidden=false;
    renderRace(race,0);drawIntro(0);
  }else closeIntro();
  lights();hud();audioUpdate();last=performance.now();
}
$('go').onclick=()=>start(true);
function closeIntro(){
  $('cinema').hidden=true;
  $('scene').style.filter=$('world').style.filter='';
  if(race?.phase==='intro'){
    race.phase='ready';release();$('hud').hidden=false;hud();audioUpdate();
  }
}
$('skip').onclick=closeIntro;
function pauseGame(){
  if(!race||!['intro','ready','run'].includes(race.phase))return;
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
    if(k==='Enter'&&e.target===document.body)start(true);
    return;
  }
  if(k.startsWith('Arrow')||k==='Space'||k==='Escape')e.preventDefault();
  if(e.repeat)return;
  if(race.phase==='intro'&&['Enter','Space','KeyW','ArrowUp'].includes(k)){
    e.preventDefault();closeIntro();
    if(k!=='KeyW'&&k!=='ArrowUp')return;
  }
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
  if(race.phase==='intro')drawIntro(race.intro);
});
function lift(el){
  fingers.delete(el);
  el.classList.remove('down');
  keys.delete(el.dataset.key);
}
for(const button of document.querySelectorAll('#touch button')){
  button.addEventListener('pointerdown',e=>{
    if(!race||paused||fingers.has(button)||race.phase==='crash')return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    fingers.set(button,e.pointerId);
    keys.add(button.dataset.key);
    button.classList.add('down');
  });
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
  $('notice').textContent=race.phase==='ready'?(getComputedStyle($('touch')).display!=='none'?innerHeight>innerWidth?'Поверни телефон или нажми газ':'Нажми газ':'W / ↑  —  Газ'):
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
    if(prior==='intro'){
      race.intro+=Math.min(.1,dt);
      if(race.intro>=introDuration)closeIntro();
      else drawIntro(race.intro);
    }
    for(let d=dt;d>0;d-=1/120)drive(race,keys,Math.min(d,1/120));
    if(race.phase==='crash'){
      if(prior!=='crash')impact();
      race.crash+=dt;
      if(race.crash>=1.15)endRace(false);
    }
    race.weatherTime+=dt;
    advanceGlass(dt);
    // The blurred exterior can refresh less often than the foreground hands.
    if(race.phase!=='intro'||now-(race.backgroundFrame||0)>=80){
      renderRace(race,now*.001);
      race.backgroundFrame=now;
    }
    if(race.phase!=='intro')hud();
    audioUpdate();
    if(race.phase==='finish')endRace(true);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
