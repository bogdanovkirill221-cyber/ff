'use strict';

const introDuration=5.35;
function buildVisor(){
  const c=$('visor').getContext('2d');
  c.scale(2,2);
  const slab=(x,y,w,h,r,fill,edge)=>{
    c.beginPath();c.roundRect(x,y,w,h,r);
    c.fillStyle=fill;c.fill();
    if(edge){c.strokeStyle=edge;c.stroke()}
  };
  const vinyl=c.createLinearGradient(0,0,14,185);
  for(const [t,col] of [[0,'#090d14'],[.16,'#181f2a'],[.87,'#242931'],[.94,'#363e4a'],[1,'#080a10']])vinyl.addColorStop(t,col);
  slab(0,0,790,184,24,vinyl,'#070a0f');
  c.setLineDash([2.5,2.1]);c.lineWidth=.85;
  slab(10,9,770,161,19,'#0000','#6c72787a');c.setLineDash([]);
  // Recessed sliding mirror cover and two moulded hinges.
  slab(215,20,360,122,10,'#090c12','#373d46');
  slab(219,24,352,114,8,vinyl,'#484e56');
  slab(367,126,56,4,2,'#090b0f','#303640');
  for(const x of [37,687]){
    slab(x,1,69,32,8,'#0c1016','#484e56');
    slab(x+4,2,61,23,5,'#272c31','#04080e');
  }
  c.save();c.translate(41,58);c.rotate(-.015);
  slab(0,0,145,86,3,'#939799','#080a10');
  slab(0,0,145,20,2,'#c7a355');
  c.fillStyle='#242732';c.font='bold 14px sans-serif';c.fillText('⚠  AIRBAG',7,15);
  for(let i=0;i<5;i++)c.fillRect(61,32+8*i,i===4?51:76,2.5);
  c.lineWidth=3.5;c.strokeStyle='#75231e';c.beginPath();c.arc(31,53,21,0,7);c.moveTo(16,38);c.lineTo(46,68);c.stroke();
  c.restore();
  const grain=buffer(96,96),rand=randomSeries(852);
  for(let i=0;i<3500;i++){
    grain.fillStyle=rand()<.5?'#b8c5e112':'#05051428';
    grain.fillRect(rand()*96,rand()*96,.9,.9);
  }
  slab(0,0,790,184,24,c.createPattern(grain.canvas,'repeat'));
  for(const el of document.querySelectorAll('.glove'))el.style.backgroundImage='url("'+images.gloves.src+'")';
}
function drawIntro(t){
  if(!$('visor').dataset.ready){buildVisor();$('visor').dataset.ready='1'}
  if(t===0)$('memoryPhoto').src=printPhoto.src;
  const ease=(a,b)=>{
    const x=clamp((t-a)/(b-a),0,1);
    return x*x*(3-2*x);
  };
  const flip=ease(0,.52)-ease(1.72,2.18);
  const reach=ease(.34,1.08), pull=ease(1.05,1.83), inspect=ease(1.57,2.3);
  const lower=ease(4.38,5.25);
  const stroke=ease(1.95,2.54)-ease(3.96,4.54);
  const rub=clamp((t-2.52)/1.46,0,1)*Math.PI*4;
  const touch=stroke*(1-Math.cos(rub))*.5;
  const focus=ease(.08,.75)-ease(4.75,introDuration);
  const stage=$('cutscene');
  stage.style.transform='scale('+Math.min(innerHeight/720,innerWidth/572)+')';
  $('cinema').style.opacity=String(Math.min(1,focus*2+.22));
  const blur='blur('+Math.round(Math.min(5,innerHeight/152)*focus)+'px)';
  $('scene').style.filter=$('world').style.filter=blur;
  $('visor').style.transform='rotateX('+(-103*(1-flip))+'deg)';
  // The card slides behind the visor first, then approaches the driver's
  // eye. All hand contact points travel in its local coordinate frame.
  const x=-67+pull*44+inspect*15+inspect*Math.sin(3*t)*4-lower*120;
  const y=-490+ease(0,.52)*277+pull*228-inspect*38+inspect*Math.sin(t*5)*3+lower*670;
  const z=-178+pull*148+inspect*150-lower*135;
  const roll=-6+inspect*2.7+Math.sin(3.5*t)*1.5+lower*22;
  const pitch=9-12*inspect+touch*2;
  const yaw=4+inspect*(Math.cos(3*t)*5-8);
  $('souvenir').style.transform='translate3d('+x+'px,'+y+'px,'+z+'px) rotateZ('+roll+'deg) rotateY('+yaw+'deg) rotateX('+pitch+'deg)';
  $('print').lastElementChild.style.backgroundPosition='0 0,'+(55-yaw*4)+'% 50%';
  const gripX=-79-(1-reach)*264,gripY=89+(1-reach)*782;
  const grip='translate3d('+gripX+'px,'+gripY+'px,';
  const arm='px) rotateZ('+(6-9*reach)+'deg) scale(.66)';
  $('palm').style.transform=grip+'-2'+arm;
  $('thumb').style.transform=grip+'2'+arm;
  const tipX=39+Math.sin(rub)*12+(1-stroke)*393;
  const tipY=-44+touch*77+(1-stroke)*975;
  $('stroke').style.transform='translate3d('+tipX+'px,'+tipY+'px,'+(5+42*(1-stroke))+'px) rotateZ('+(-6-7*touch)+'deg) scale(.75)';
  $('print').style.filter='brightness('+(.58+.42*pull)+')';
  $('print').lastElementChild.style.boxShadow='inset 0 0 26px #14131844';
  $('print').style.setProperty('--tip-x',(tipX+132)+'px');
  $('print').style.setProperty('--tip-y',(tipY+179)+'px');
  $('subtitle').hidden=t<2.58||t>4.65;
}
