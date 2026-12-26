'use strict';

// Two layouts share the same Session. The ribbon is a second playable surface,
// driven by note changes and pointer events only. There is no idle render loop.
const Stage=(()=>{
  const body=document.body,stage=$('stage'),ribbon=$('ribbon');
  const compact=matchMedia('(max-width:900px)');
  function volumePosition(){
    (compact.matches?$('effects'):document.querySelector('.controls')).append($('volumeControls'));
  }
  compact.addEventListener('change',volumePosition);volumePosition();
  const pointers=new Map(),keys=[];
  const base=()=>bound(48+keyOffset(),0,91);
  let hover=-1;
  const motion=matchMedia('(prefers-reduced-motion:reduce)');
  function enter(el){
    if(!motion.matches)el.animate([{opacity:.3,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
  }
  for(let i=0;i<=36;i++){
    const bar=document.createElement('i');
    const x=i/36;
    // The negative space between crests is also a touch target.
    const gain=.18+.45*Math.sin((x*2.1+.12)*Math.PI)**2+.17*Math.cos((x*4.8+.35)*Math.PI)**2;
    const y=Math.sin(x*2.4*Math.PI)*.09;
    bar.style.setProperty('--extent',gain.toFixed(3));
    bar.style.setProperty('--offset',(100*y).toFixed(2)+'%');
    bar.style.setProperty('--tint',Math.round(20+66*x)+'%');
    bar.className=[1,3,6,8,10].includes(i%12)?'accidental':'natural';
    ribbon.append(bar);keys.push(bar);
  }
  let flow=true;
  function update(live,heard,colors){
    if(stage.hidden)return;
    const play=new Set(heard.map(x=>x.n.midiNote)),down=new Set(live.map(x=>x.pitch));
    const lo=base();
    $('stageInstrument').firstElementChild.textContent=displayTone(s.current.patch);
    $('stageBank').textContent=trackName(s.current)===toneName(s.current.patch)?$('patchName').textContent:displayTrackName(s.current);
    stage.style.setProperty('--tone',s.current.color);
    if(flow)Waterfall.request();
    else for(const [i,el] of keys.entries()){
      keyColor(el,colors.get(lo+i));
      el.classList.toggle('live',down.has(lo+i));
      el.classList.toggle('sounding',play.has(lo+i));
    }
    const notes=[...(down.size?down:play)].sort((a,b)=>a-b);
    const label=notes.slice(0,6).map(Project.noteName).join('  ')+(notes.length>6?' …':'');
    if($('stageNote').textContent!==label)$('stageNote').textContent=label;
    $('stageNote').style.color=(live.at(-1)?.track || heard[0]?.t || s.current).color;
    $('stageNote').classList.toggle('live',!!down.size);
    if(hover<0)caption();
  }
  function caption(){
    $('stripPitch').textContent=Project.noteName(base());
    $('stripVelocity').textContent=Project.noteName(base()+36);
  }
  function focus(index){
    if(hover===index)return;
    hover=index;
    for(const [i,el] of keys.entries()){
      const distance=hover<0?50:Math.abs(i-hover);
      el.classList.toggle('aim',distance===0);
      el.classList.toggle('near',distance===1);
      el.classList.toggle('far',distance===2);
    }
    if(index===-1){caption();linkHover();}
  }
  function glide(e){
    const r=ribbon.getBoundingClientRect();
    const id='strip:'+e.pointerId;
    const i=bound(Math.floor((e.clientX-r.left)*keys.length/r.width),0,keys.length-1);
    const pitch=base()+i, velocity=bound(Math.round(127-(e.clientY-r.top)/r.height*120),1,127);
    if(pointers.has(id) && pointers.get(id)!==pitch){
      if(pointers.get(id)!=null)s.noteOff(id);
      s.noteOn(id,pitch,velocity);pointers.set(id,pitch);
    }
    focus(i);linkHover(pitch,s.current);
    $('stripPitch').textContent=Project.noteName(pitch);
    $('stripVelocity').textContent='力度 '+velocity;
  }
  function end(e){
    const id='strip:'+e.pointerId;
    if(pointers.delete(id))s.noteOff(id);
    if(!pointers.size && (e.pointerType!=='mouse'||!ribbon.matches(':hover')))focus(-1);
  }
  function stop(){
    for(const id of pointers.keys())s.noteOff(id);
    pointers.clear();focus(-1);
  }
  ribbon.onpointerdown=e=>{
    if(e.button!==0)return;
    if(e.isTrusted)ribbon.setPointerCapture(e.pointerId);
    pointers.set('strip:'+e.pointerId,null);glide(e);
  };
  ribbon.onpointermove=glide;
  ribbon.onpointerleave=()=>{if(!pointers.size)focus(-1);};
  ribbon.onpointercancel=ribbon.onpointerup=ribbon.onlostpointercapture=end;
  window.addEventListener('blur',stop);
  $('stageInstrument').onclick=()=>$('tone').click();
  function layout(){
    const enabled=!stage.hidden && flow;
    body.classList.toggle('noteFlow',enabled);
    stage.classList.toggle('sheet',flow);
    active($('showFlow'),flow);active($('showRibbon'),!flow);
    Waterfall.show(enabled);
  }
  function surface(next){
    if(flow===next)return;
    stop();flow=next;
    Motion.move('mode',layout);
    Motion.reveal(flow?$('fallCanvas'):ribbon,0);
    refreshLights(true);
  }
  $('showFlow').onclick=()=>surface(true);
  $('showRibbon').onclick=()=>surface(false);
  function mode(on){
    if(on===!stage.hidden)return;
    if(roll.down)roll.cancel();
    Arrangement.cancel();
    if(body.classList.contains('expanded'))$('expand').click();
    stop();
    Motion.move('mode',()=>{
      body.classList.toggle('performing',on);
      stage.hidden=!on;
      layout();
    });
    $('arrangeView').setAttribute('aria-pressed',!on);
    $('performView').setAttribute('aria-pressed',on);
    if(!on){roll.resize();roll.follow();Arrangement.sync();}
    else refreshLights(true);
  }
  $('arrangeView').onclick=()=>mode(false);
  $('performView').onclick=()=>mode(true);
  $('rack').onclick=()=>{
    const open=$('effects').hidden;
    Motion.move('rack',()=>{$('effects').hidden=!open;});
    $('rack').setAttribute('aria-expanded',open);
  };
  $('position').onclick=()=>{showSeconds=!showSeconds;updateHead();};
  $('position').onkeydown=e=>{if(e.key==='Enter'){e.stopPropagation();$('position').click();}};
  return {update,mode,enter};
})();
