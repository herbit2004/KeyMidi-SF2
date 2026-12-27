'use strict';

// Mix parameters live on the project tracks. Input events update AudioParams
// immediately. A completed gesture contributes just one history entry.
const Mixer=(()=>{
  const panel=$('mixer'),list=$('mixList'),detail=$('mixDetail');
  let shown=[],current,display='',raf=0,time=0;
  const samples=new Float32Array(512);
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const meters=new Map();
  const oldWake=audio.onSound;
  audio.onSound=()=>{oldWake?.();wake();};
  function wake(){
    if(!raf && !panel.hidden && !document.hidden)raf=requestAnimationFrame(measure);
  }
  document.addEventListener('visibilitychange',wake);
  function measure(now){
    raf=0;
    if(panel.hidden || document.hidden)return;
    const active=audio.voices.size && audio.ctx?.state==='running';
    let falling=false;
    if(now-time>(reduced.matches?100:40)){
      time=now;
      for(const [t,m] of meters){
        const meter=audio.meter(t,!!active);
        let peak=0;
        if(meter){
          meter.getFloatTimeDomainData(samples);
          for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));
        }
        const value=Math.max(peak,m.last*.68);
        if(m.last===0 && value<.001)continue;
        m.last=value<.001?0:value;
        falling||=m.last>0;
        const fraction=bound(1+Math.log10(m.last||.001)/3,0,1);
        m.bar.style.transform='scaleX('+fraction.toFixed(3)+')';
        m.bar.classList.toggle('peak',peak>=1);
      }
    }else falling=true;
    if(active || falling)wake();
  }
  function clearMeters(){
    for(const [t,m] of meters){
      audio.meter(t,false);m.last=0;m.bar.style.transform='scaleX(0)';
    }
  }
  const group=(t,k)=>'mix'+s.p.tracks.indexOf(t)+k;
  const number=(k,n)=>k==='pan'?n===0?'中':(n<0?'L ':'R ')+Math.abs(n):
    (n>0 && (k==='transpose'||k==='detune')?'+':'')+n+Project.mix[k][4];
  const showValue=(slider,t)=>{
    const k=slider.dataset.mix,def=Project.mix[k],v=Math.round(t[k]*def[5]);
    if(+slider.value!==v)slider.value=v;
    slider.style.setProperty('--value',100*(v-Number(slider.min))/(slider.max-slider.min)+'%');
    const value=I18n.t(number(k,v));
    if(slider.nextElementSibling.textContent!==value){
      slider.setAttribute('aria-valuetext',value);
      slider.nextElementSibling.textContent=value;
    }
    slider.disabled=s.recording;
  };
  function describe(slider,name){
    slider.setAttribute('aria-label',name+' '+I18n.t(Project.mix[slider.dataset.mix][0]));
    slider.title=I18n.t('拖动调整，双击复位，聚焦时可用滚轮');
  }
  function fader(t,k){
    const [label,lo,hi,zero,,factor]=Project.mix[k];
    const field=document.createElement('label');
    field.className='mixField field-'+k;
    field.innerHTML=(k==='level'?'':'<span>'+label+'</span>')+
      '<input translate="no" type="range" data-mix="'+k+'" min="'+lo*factor+'" max="'+hi*factor+'" step="1"><output translate="no"></output>';
    const input=field.querySelector('input');
    let wasZero=t.level===0;
    showValue(input,t);
    function apply(){
      if(s.recording)return;
      t[k]=+input.value/factor;
      showValue(input,t);
      if(k!=='transpose' && k!=='detune')audio.applyMix(t);
    }
    function save(){
      if(s.recording)return;
      const tune=k==='transpose'||k==='detune',replan=tune || (k==='level' && (t.level===0)!==wasZero);
      s.commit(group(t,k),!replan);
      wasZero=t.level===0;
      if(tune)refreshKeyRanges();
    }
    input.oninput=apply;
    input.onchange=save;
    input.ondblclick=()=>{input.value=zero*factor;apply();save();};
    input.onwheel=e=>{
      if(input!==document.activeElement || s.recording)return;
      e.preventDefault();
      input.value=+input.value-Math.sign(e.deltaY)*(e.shiftKey?1:factor===1?1:3);apply();save();
    };
    input.onpointerup=()=>input.blur();
    return field;
  }
  function toggle(t,k){
    if(s.recording)return;
    if(k==='solo')t.visible=true;
    t[k]=!t[k];s.commit();
  }
  function buildList(){
    clearMeters();meters.clear();
    const scroll=list.scrollTop;
    list.replaceChildren();
    shown=s.trackView.rows.map(row=>row.t||row.folder);
    for(const row of s.trackView.rows){
      if(row.folder){list.append(FolderUI.strip(row));continue;}
      const {t}=row;
      const strip=document.createElement('div');
      strip.className='strip';
      strip.innerHTML='<button class="mixName" translate="no"></button><div class="meterTrack"><i></i></div>'+
        '<button class="mixMute" title="静音" aria-label="静音">M</button><button class="mixSolo" title="独奏" aria-label="独奏">S</button>';
      strip.querySelector('.mixName').onclick=()=>{s.choose(s.p.tracks.indexOf(t));roll.focusTrack(t);};
      strip.querySelector('.mixMute').onclick=()=>toggle(t,'mute');
      strip.querySelector('.mixSolo').onclick=()=>toggle(t,'solo');
      strip.append(fader(t,'level'));
      strip.onpointerenter=()=>{roll.hotTrack=t;roll.draw();};
      strip.onpointerleave=()=>{roll.hotTrack=null;roll.draw();};
      list.append(strip);
      meters.set(t,{bar:strip.querySelector('i'),last:0});
    }
    list.scrollTop=scroll;
  }
  function inspector(t){
    current=t;display=displayTrackName(t);
    detail.innerHTML='<div class="row"><b translate="no" title="'+esc(display)+'">'+esc(display)+'</b><span class="spacer"></span>'+
      '<button id="mixLayers" title="分区与音色">分区</button>'+
      '<button id="mixCC" title="在控制区编辑音量、声像或效果发送">自动化 '+icon('down')+'</button>'+
      '<button id="mixReset" title="重置这一轨的混音">'+icon('reset')+'</button></div>';
    for(const name of ['pan','transpose','detune','echoSend','roomSend','chorusSend'])detail.append(fader(t,name));
    $('mixLayers').onclick=()=>Layers.open(t);
    $('mixReset').onclick=()=>{
      if(s.recording)return;
      Object.assign(t,Project.mixDefaults);s.commit();
    };
    $('mixCC').onclick=()=>popup($('mixCC'),[7,10,11,91,93].map(num=>[
      MidiEvents.label({type:'cc',number:num}),()=>{
        if(!$('stage').hidden)Stage.mode(false);
        if(innerWidth<1250)open(false);
        if(Arrangement.visible())Arrangement.open(false);
        Lanes.select('cc',num);
      }
    ]));
    Motion.reveal(detail);
  }
  function sync(){
    if(panel.hidden)return;
    const rows=s.trackView.rows;
    const rebuild=shown.length!==rows.length || shown.some((t,i)=>t!==(rows[i].t||rows[i].folder));
    const changed=current!==s.current;
    if(rebuild)buildList();
    $('mixCount').textContent=s.p.tracks.length+' 轨';
    if(changed || display!==displayTrackName(s.current))inspector(s.current);
    for(const [i,t] of shown.entries()){
      const el=list.children[i];
      if(rows[i].folder){FolderUI.syncStrip(el,rows[i]);continue;}
      el.style.setProperty('--track',t.color);
      el.classList.toggle('selected',t===s.current);
      el.classList.toggle('silent',!s.audible(t));
      const b=el.querySelector('.mixName');
      b.textContent=displayTrackName(t);b.title=(t.visible?'':I18n.t('当前轨已隐藏')+' · ')+b.textContent;
      const f=el.querySelector('input');describe(f,b.textContent);showValue(f,t);
      for(const [name,on] of [['.mixMute',t.mute],['.mixSolo',t.solo]]){
        const button=el.querySelector(name);active(button,on);button.disabled=s.recording;
      }
    }
    if(changed||rebuild){
      // The drawer can still be outside the viewport. scrollIntoView would
      // also scroll the clipped workspace sideways to chase the selected row.
      const row=list.children[s.trackView.lines.get(s.current)]?.getBoundingClientRect(),box=list.getBoundingClientRect();
      if(row){
        if(row.top<box.top)list.scrollTop+=row.top-box.top;
        else if(row.bottom>box.bottom)list.scrollTop+=row.bottom-box.bottom;
      }
    }
    panel.style.setProperty('--track',s.current.color);
    for(const slider of detail.querySelectorAll('input')){describe(slider,display);showValue(slider,s.current);}
    $('mixReset').disabled=$('mixCC').disabled=s.recording;
    wake();
  }
  function open(on){
    if(on && !chordPanel.hidden)openHarmony(false);
    Motion.dock(panel,on);
    $('mix').setAttribute('aria-expanded',on);active($('mix'),on);
    if(on)sync();
    else{
      clearMeters();cancelAnimationFrame(raf);raf=0;
      roll.hotTrack=null;roll.draw();
    }
  }
  $('mix').onclick=()=>open(panel.hidden);
  $('closeMix').onclick=()=>open(false);
  return {sync,open};
})();
