'use strict';

const $ = id => document.getElementById(id);
const $$ = query => [...document.querySelectorAll(query)];
const esc = v => String(v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const formatted = n => Number(n.toFixed(3)).toString();
const active = (el,yes) => { el.classList.toggle('on',!!yes);el.setAttribute('aria-pressed',!!yes); };
const pad = (n,w=2)=>String(n).padStart(w,'0');
const buttonIcon=(el,name,title)=>{
  el.innerHTML=icon(name);
  if(title)el.title=title;
  if(el.title)el.setAttribute('aria-label',el.title);
};
for(const el of $$('[data-icon]'))buttonIcon(el,el.dataset.icon);
const audio=new Sampler();
let stockLoading=true;
const demoLink=new URL(document.baseURI).searchParams.get('demo');
const s=new Session(audio,invalidate,toast,Project.create());
const prefs={oct:0,tr:0,map:0};
const keyOffset=()=>prefs.oct*12+prefs.tr;
const monitorPatch=(patch,t=s.current)=>t&&patch===t.patch&&s.filePlayback?.initial.has(t)?
  s.resolve(t):audio.localPatch(patch,t);
const fontFor=(patch,t=s.current)=>audio.bankFor(monitorPatch(patch,t),t);
const patchFor=(patch,t=s.current)=>fontFor(patch,t)?.index.get(monitorPatch(patch,t));
const presetName=(font,patch)=>(font===audio.builtin && Project.alias(patch)?.name)||font?.index.get(patch)?.name||'未匹配 · '+patch;
const toneName=(patch,t=s.current)=>presetName(fontFor(patch,t),monitorPatch(patch,t));
const trackName=t=>t.name || toneName(t.patch,t);
// UI-only names. Never substitute these into editable fields or MIDI metadata.
function displayPreset(font,patch){
  const names=(font?font===audio.builtin || font.id==='ensemble':stockLoading) && GM_NAMES[patch];
  if(names)return names[I18n.lang==='en'?1:0];
  return font?.index.get(patch)?.name||I18n.t('未匹配 · '+patch);
}
const displayTone=(patch,t=s.current)=>displayPreset(fontFor(patch,t),monitorPatch(patch,t));
const displayTitle=()=>s.p.title==='未命名工程'||Catalog.hasOriginalTitle()?I18n.t(s.p.title):s.p.title;
const displayTrackName=t=>!t.name?displayTone(t.patch,t):Catalog.ownsLabel('tracks',t.name)?I18n.t(t.name):t.name;
const displayFolderName=g=>Catalog.ownsLabel('folders',g.name)?I18n.t(g.name):g.name;
const displayMarker=name=>Catalog.ownsLabel('markers',name)?I18n.t(name):name;
const needsBank=t=>t.fontId && !audio.banks.has(t.fontId);
const missingBank=t=>needsBank(t) && !(t.fontId==='builtin' && stockLoading) &&
  !(t.fontId===Ensemble.id && Ensemble.loading);
let drawPending=false, pending=new Set(), toastTimer, draftTimer;
let hoverPitch, hoverTrack, lastKeys='', lastBar='', lastTime='', lastPlay='';
let showSeconds=false;
let ready=false, savedDraft=true;
const dialog=$('dialog'), menu=$('menu');
const roll=new PianoRoll($('roll'),s,linkHover,editMenu);
const flyouts=installMenus();
const scope=new WaveScope(audio,$('wave'),[$('liveTrace'),$('playTrace')]);
function resizeScope(large){
  scope.clearInspection();
  Motion.move('scope',()=>$('scope').classList.toggle('large',large));
  buttonIcon($('waveSize'),large?'collapse':'expand',large?'收起波形':'展开波形');
  $('wave').title=large?'点击收起波形':'点击展开波形';
}
$('wave').onclick=$('waveSize').onclick=()=>resizeScope(!$('scope').classList.contains('large'));
$('wave').onkeydown=e=>{if(e.code==='Enter'){e.stopPropagation();$('wave').click();}};
const chordPanel=$('harmonyPanel');
const keyChoice=$('keyChoice');
let lastHarmony=[], lastHarmonyKey='', harmonyTimer, chordVoicings=[];
const tonalities=MidiEvents.signatures.flat().sort((a,b)=>
  Creative.scale(a).root-Creative.scale(b).root || a.endsWith('m')-b.endsWith('m'));
for(const k of tonalities)keyChoice.add(new Option(MidiEvents.keyName(k),k));
function harmonyUpdate(live,heard){
  // Never scan an arbitrarily large marquee selection in the audio path.
  const selection=s.selected.size<=128?s.selected:[];
  const src=Harmony.sources(live,heard,selection,s.owners);
  const key=[s.key,src.down,src.held,src.play,src.sel,src.disjoint].join('|');
  if(key===lastHarmonyKey)return;
  lastHarmonyKey=key;
  clearTimeout(harmonyTimer);
  harmonyTimer=setTimeout(()=>{
    const cases=Harmony.analyze(src,s.key);
    const info=cases[0];
    if(info && info.items.length)lastHarmony=cases;
    const previous=lastHarmony[0];
    const current=info||previous;
    $('chordSource').textContent=current?((!info?'上次 · ':'')+current.label+
      (current.kind==='ambiguous'?'候选':current.kind==='partial'?'缺音':current.kind==='match'?'和弦':'')):'和弦识别';
    const symbol=I18n.t(Harmony.headline(current));
    if($('chordName').textContent!==symbol && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('chordName').animate([{transform:'translateY(4px)',opacity:.45},{transform:'none',opacity:1}],{duration:170,easing:'ease-out'});
    }
    $('chordName').textContent=symbol;
    $('quickHarmony').textContent=info && ['ambiguous','match'].includes(info.kind)?Harmony.headline(info):'和弦';
    $('lastPitch').textContent=current?.names.join('  ') || '';
    $('harmony').classList.toggle('past',!info);
    harmonyState=cases;
    if(!chordPanel.hidden)renderHarmony(cases);
  },38);
}
let harmonyState=[];
let previewChord=null,previewReset;
for(const [i,offset] of [0,1,1,2,2,3,4,4,5,5,6,6].entries()){
  const dark=[1,3,6,8,10].includes(i);
  const key=document.createElement('span');
  key.style.left=(offset-(dark?.32:0))*100/7+'%';
  key.className=dark?'accidental':'natural';
  key.textContent=Project.noteName(60+i).replace('4','');
  $('chordMap').append(key);
}
function chordLabel(label,notes){
  return '<span>'+esc(label)+'</span><strong>'+esc(notes.join('  '))+'</strong>'+
    (notes.length>1?'<small>● 最低音</small>':'');
}
function drawChordMap(info){
  const pitches=previewChord?.pitches.map(n=>n%12) || info?.names.map(n=>Tonal.Note.chroma(n)) || [];
  const map=$('chordMap');
  const notes=previewChord?.pitches.map(n=>Harmony.midiName(n,s.key)) || info?.names || [];
  const preview=$('chordPreview');
  preview.hidden=!previewChord;
  preview.innerHTML=previewChord?chordLabel('预览 '+previewChord.name,notes):'';
  map.classList.toggle('playback',!previewChord && info?.label==='回放');
  map.classList.toggle('suggested',!!previewChord);
  for(const [i,key] of [...map.children].entries()){
    const note=notes[pitches.indexOf(i)] || Harmony.midiName(60+i,s.key);
    const label=note.replace(/-?\d+$/,'');
    if(key.textContent!==label)key.textContent=label;
    key.classList.toggle('inChord',pitches.includes(i));
    key.classList.toggle('lowest',pitches[0]===i);
  }
}
function previewKeys(voicing=null){
  if(previewReset){clearTimeout(previewReset);previewReset=null;}
  if(previewChord===voicing)return;
  previewChord=voicing;
  const preview=voicing?Harmony.inputNotes(voicing,s.current):[];
  for(const key of $('keyboard').children)key.classList.toggle('suggested',preview.includes(+key.dataset.pitch));
  drawChordMap(harmonyState[0] || lastHarmony[0]);
}
function renderHarmony(current){
  const shown=current.length?current:lastHarmony;
  const info=shown[0],details=$('chordDetails'),others=$('otherSources');
  const source=v=>(current.length?'':'上次')+v.label;
  const state={partial:'音不全',ambiguous:'可能的和弦',disjoint:'没有同时发声',unknown:'暂时无法确定',note:'单音'};
  const origin=$('chordOrigin');
  origin.textContent=info?source(info):'';
  chordPanel.classList.toggle('fromPlayback',info?.label==='回放');
  $('chordNotes').innerHTML=info?.names.length?chordLabel(info.kind==='note'?'音高':'组成音',info.names):
    '<span>键位预览</span><small>可试听下方和弦</small>';
  drawChordMap(info);
  if(!info){
    details.innerHTML='<p>同时弹奏或选中几个音符，即可识别和弦。</p>';
  }else if(info.kind==='match'){
    const [main,...rest]=info.items;
    const more=rest.length?'<details><summary>其他解读</summary><span>'+esc(rest.map(i=>i.symbol).join('、'))+'</span></details>':'';
    const keep=details.querySelector('details[open]') && details.dataset.symbol===main.symbol;
    details.innerHTML='<strong>'+esc(main.symbol)+'</strong><div>'+esc(Harmony.description(main))+more+'</div>';
    details.dataset.symbol=main.symbol;
    if(keep && more)details.querySelector('details').open=true;
  }else{
    const options=info.items.map(i=>i.symbol).join(' 或 ');
    const label=info.kind==='note'?info.names[0]:state[info.kind];
    const hint=options?(info.kind==='partial'?'可能是 ':'')+options:
      info.kind==='disjoint'?'请选择时间有重叠的音符':info.kind==='note'?'单音':info.kind==='partial'?'再加一个音试试':'可调整音符再试';
    details.innerHTML='<div class="uncertain"><b>'+esc(label)+'</b><span>'+esc(hint)+'</span></div>';
  }
  others.hidden=shown.length<2;
  others.innerHTML=shown.slice(1).map(v=>'<div class="row"><span>'+esc(source(v))+'</span><b>'+
    esc(Harmony.headline(v))+'</b><small>'+esc(v.names.join(' '))+'</small></div>').join('');
  const k=s.key;
  if(![...keyChoice.options].some(o=>o.value===k))keyChoice.add(new Option(MidiEvents.keyName(k),k));
  keyChoice.value=k;
  keyChoice.title=s.clock.keys.length>1?'修改播放头所在段的调号':'修改工程调性';
  const {contextual,options:suggestions}=Harmony.optionsFor(k,shown[0]);
  if(chordVoicings.map(v=>v.name).join()!==suggestions.map(v=>v.name).join()){
    if(previewChord)previewKeys();
    chordVoicings=suggestions;
    const list=$('suggestions');
    // A newly inserted chord changes the next suggestions under a stationary
    // pointer. Keep the targets alive so this doesn't preview another chord.
    while(list.childElementCount>suggestions.length)list.lastElementChild.remove();
    for(const [i,voicing] of suggestions.entries()){
      let group=list.children[i];
      if(!group){
        group=document.createElement('div');
        group.innerHTML='<button>'+icon('speaker')+'<span></span></button><button>'+icon('plus')+'插入</button>';
        list.append(group);
      }
      const [preview,insert]=group.children;
      preview.lastElementChild.textContent=voicing.name;
      insert.title='在播放头插入 '+voicing.name;
      // Layout can emit leave/enter with a stationary mouse. Only an actual
      // move (or explicit focus) should cover the current notes with a preview.
      group.onpointermove=e=>{if(e.pointerType==='mouse' && !e.buttons)previewKeys(voicing);};
      group.onpointerleave=group.onpointercancel=()=>{if(previewChord===voicing)previewKeys();};
      preview.onfocus=insert.onfocus=()=>previewKeys(voicing);
      preview.onblur=insert.onblur=e=>{if(previewChord===voicing && !group.contains(e.relatedTarget))previewKeys();};
      preview.setAttribute('aria-label','试听 '+voicing.name);
      insert.setAttribute('aria-label','插入 '+voicing.name);
      preview.title='试听 '+voicing.name+' · '+voicing.pitches.map(Project.noteName).join(' ');
      preview.onclick=e=>{
        const duration=.65;
        previewKeys(voicing);
        // A tap may already have sent pointerleave before the click arrives.
        if(e.pointerType==='touch' || e.pointerType==='pen' || (!e.pointerType && matchMedia('(hover:none)').matches)){
          previewReset=setTimeout(()=>previewKeys(),duration*1000);
        }
        const t=Project.events.kit(s.current)?{patch:'0:0'}:s.current;
        for(const pitch of Harmony.inputNotes(voicing,t))audio.play(t,pitch,s.velocity,undefined,duration);
      };
      insert.onclick=()=>{
        if(previewChord)previewKeys();
        if(s.running || Project.events.kit(s.current))return toast('请暂停并选择旋律音轨');
        const at=s.quantize(s.beat);
        const notes=Harmony.inputNotes(voicing,s.current).map(midiNote=>({midiNote,startTime:at,endTime:at+Number($('chordLength').value)*s.clock.meter(at).unit,velocity:s.velocity}));
        s.current.visible=true;s.current.notes.push(...notes);s.selected=new Set(notes);
        s.commit();roll.focusTrack(s.current);s.seek(notes[0].endTime);
      };
    }
  }
  $('suggestNote').textContent=contextual?'可接在 '+shown[0].items[0].symbol+' 之后':'仅列出调内常用和弦';

}
function openHarmony(show){
  if(show && !$('mixer').hidden)Mixer.open(false);
  if(!show && previewChord)previewKeys();
  $('harmony').setAttribute('aria-expanded',show);
  $('quickHarmony').setAttribute('aria-expanded',show);
  if(show)renderHarmony(harmonyState);
  Motion.dock(chordPanel,show);
}
$('quickHarmony').onclick=$('harmony').onclick=()=>openHarmony(chordPanel.hidden);
$('hideHarmony').onclick=()=>openHarmony(false);
keyChoice.onchange=()=>{
  if(s.recording){keyChoice.value=s.key;return toast('录制结束后可切换调性');}
  MidiEvents.setKey(s.p,keyChoice.value,s.clock.signature(s.beat).beat);
  keyChoice.blur();s.commit();
  renderHarmony(harmonyState);
};
$('chordLength').onchange=e=>e.target.blur();
window.addEventListener('resize',()=>{if(!chordPanel.hidden)openHarmony(true);});

function introNotice(){
  if(!audio.builtin && !stockLoading)return;
  const el=$('toast');
  clearTimeout(toastTimer);
  el.classList.add('introNotice');
  const header=document.createElement('span'),title=document.createElement('strong');
  header.textContent='已随机载入预设工程';title.translate=false;title.textContent=displayTitle();
  const help=document.createElement('small');
  help.textContent='点 ▶ 播放试听　·　点左上角工程名 → 新建工程';
  el.replaceChildren(header,title,help);el.hidden=false;
  toastTimer=setTimeout(dismissIntro,4400);
}
function dismissIntro(){
  const el=$('toast');
  if(!el.classList.contains('introNotice'))return;
  clearTimeout(toastTimer);el.hidden=true;el.classList.remove('introNotice');
}
function toast(message,link=null){
  dismissIntro();
  clearTimeout(toastTimer);
  $('toast').textContent=message;
  if(link){
    link.textContent='再次保存';
    link.onkeydown=e=>e.stopPropagation();
    link.onclick=()=>$('toast').hidden=true;
    $('toast').append(link);
  }
  $('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,link?12000:3500);
}
function popup(anchor,items,decorate){
  Motion.replacing(menu);
  flyouts.close();
  menu.replaceChildren();
  menu.className=decorate?'':'commandMenu';
  menu.menuOwner=anchor instanceof HTMLElement?anchor:null;
  menu.removeAttribute('aria-label');
  for(const item of items){
    if(!item){menu.append(document.createElement('hr'));continue;}
    if(typeof item==='string'){menuGroup(menu,item);continue;}
    const [text,action,hint='',disabled=false,submenu=false]=item;
    const b=document.createElement('button');
    b.innerHTML='<span>'+esc(text)+'</span><small>'+esc(hint)+'</small>';
    b.disabled=disabled;
    b.role='menuitem';
    if(!decorate)styleAction(b,text,hint);
    b.onclick=()=>{flyouts.close();action();};
    if(submenu)flyouts.submenu(b);
    menu.append(b);
  }
  if(anchor===$('project') && !decorate){
    menu.classList.add('projectMenu');menu.setAttribute('aria-label','工程选项');
    anchor.setAttribute('aria-expanded','true');
  }
  decorate?.(menu);
  I18n.prepare(menu);
  menu.hidden=false;
  menu.scrollTop=0;
  const r=anchor.getBoundingClientRect?.();
  const x=r?r.left:anchor.clientX, y=r?r.bottom+6:anchor.clientY;
  menu.style.left=bound(x,8,innerWidth-menu.offsetWidth-8)+'px';
  menu.style.top=bound(y+menu.offsetHeight>innerHeight && r?r.top-menu.offsetHeight-6:y,8,innerHeight-menu.offsetHeight-8)+'px';
}
function modal(title,body,wide=false){
  flyouts.close();
  Motion.replacing(dialog);
  dialog.className=wide?'wide':'';
  dialog.innerHTML='<div class="dialogTitle"><h2>'+esc(title)+'</h2><button id="close" title="关闭">'+icon('close')+'</button></div>'+body;
  $('close').onclick=()=>dialog.close();
  if(!dialog.open)dialog.showModal();
}
function ask(title,body,submit,action){
  modal(title,'<form id="ask">'+body+'<div class="buttons"><button type="button" id="cancel">取消</button><button class="primary">'+esc(submit)+'</button></div></form>');
  $('cancel').onclick=()=>dialog.close();
  $('ask').onsubmit=e=>{
    e.preventDefault();
    const data=new FormData(e.target);
    dialog.close();
    action(data);
  };
  const field=$('ask').querySelector('input:not([type=range])');
  field?.focus();
  field?.select();
}
dialog.addEventListener('pointerdown',e=>{
  const r=dialog.getBoundingClientRect();
  if(e.target===dialog && (e.clientX<r.left || e.clientY<r.top || e.clientX>r.right || e.clientY>r.bottom))dialog.close();
});
document.addEventListener('pointerdown',e=>{
  if(!e.isTrusted || e.button!==0 || !e.target.closest('#play,#record,#previewSong,#midi,#performView,#tone,#stageInstrument,#bank,#harmony,#quickHarmony'))return;
  try{audio.prime();}catch{/* A blocked device can retry on the explicit Play gesture. */}
},{capture:true,passive:true});
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#scope,.performance,.transport,#effects,#harmonyPanel') && $('scope').classList.contains('large'))resizeScope(false);
  if(innerWidth<=850 && !e.target.closest('#harmonyPanel,#harmony,#quickHarmony,.keyBed,#pedal,#play,#stop,#record,#rollPane,.controls') && !chordPanel.hidden)openHarmony(false);
  if(!e.target.closest('input,select,textarea') && document.activeElement?.matches('input,select,textarea'))document.activeElement.blur();
});


function invalidate(kind){
  if(kind==='project' || kind==='velocity'){
    if(s.documentRef.syncBranch)SyncUI.changed();
    else queueDraft();
  }
  pending.add(kind);
  if(!drawPending){
    drawPending=true;
    // The built-in bank can arrive before the mixer and performance scripts
    // on a slow connection. Render the first state after all controls exist.
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>requestAnimationFrame(render),{once:true});
    else requestAnimationFrame(render);
  }
}
const sectionJump=$('sectionJump'),sectionName=$('sectionName');
const sectionProgress=sectionJump.querySelector('.sectionProgress i');
let passages=[],presentSection,progressStep=-1;
function updateSection(beat){
  if(!passages.length)return;
  const c=passages[Project.events.upper(passages,beat,'start')-1];
  const current=c && beat<c.end?c:null;
  if(current!==presentSection){
    presentSection=current;
    const name=current?.name?displayMarker(current.name):I18n.t('段落');
    sectionName.textContent=name;
    sectionJump.title=I18n.t('跳到段落')+(current?' · '+name:'');
    sectionJump.setAttribute('aria-label',sectionJump.title);
    if(!menu.hidden && menu.classList.contains('passages')){
      menu.querySelector('[aria-current]')?.removeAttribute('aria-current');
      menu.children[passages.indexOf(current)]?.setAttribute('aria-current','location');
    }
  }
  const progress=current?Math.floor(100*(beat-current.start)/(current.end-current.start)):0;
  if(progress!==progressStep){
    progressStep=progress;
    sectionProgress.style.transform='scaleX('+progress/100+')';
  }
}
function jumpMenu(anchor){
  if(!passages.length || s.recording || roll.down)return;
  const items=passages.map(c=>{
    const seconds=Math.round(s.clock.seconds(c.start));
    return [displayMarker(c.name),()=>Sections.locate(c.start),'第 '+s.clock.locate(c.start).bar+' 小节　'+Math.floor(seconds/60)+':'+pad(seconds%60)];
  });
  popup(anchor,items,el=>{
    el.className='passages';
    el.setAttribute('aria-label','跳到段落');
    for(const [i,row] of [...el.children].entries()){
      row.title=displayMarker(passages[i].name);
      const label=row.querySelector('span');if(label)label.translate=false;
    }
    if(anchor===sectionJump)sectionJump.setAttribute('aria-expanded','true');
    const current=el.children[passages.indexOf(presentSection)];
    if(current)current.setAttribute('aria-current','location');
  });
  const selected=menu.querySelector('[aria-current]');
  if(selected && menu.scrollHeight>menu.clientHeight)menu.scrollTop=selected.offsetTop-menu.clientHeight/2+selected.offsetHeight/2;
}
sectionJump.onclick=()=>{
  if(!menu.hidden && menu.classList.contains('passages'))return flyouts.close();
  jumpMenu(sectionJump);
};
sectionJump.onkeydown=e=>{
  if(!['Enter','Space','ArrowDown'].includes(e.code))return;
  e.preventDefault();e.stopPropagation();
  if(e.repeat)return;
  jumpMenu(sectionJump);
  if(!menu.hidden)(menu.querySelector('[aria-current]')||menu.querySelector('button'))?.focus();
};
function updateHead(at=s.beat,now=performance.now()){
  const remaining=s.counting?Math.max(1,Math.ceil((s.anchorTime-audio.ctx.currentTime)/s.countStep-1e-8)):0;
  if(remaining!==updateHead.last){
    updateHead.last=remaining;
    $('countdown').hidden=!remaining;
    $('countdown').textContent=remaining?'预备  '+remaining:'';
  }
  // A paint can land after the last audio tick but before the scheduler
  // has returned to zero. Do not flash an empty section or an extra bar.
  // Recording and range loops have their own, possibly longer, timelines.
  const ppq=s.p.ppq,map=s.clock,total=s.playbackEnd;
  const ending=s.running && !s.recording && !s.cycling;
  const b=ending?Math.min(at,Math.max(0,total-1e-8)):at;
  roll.scoreEditor?.follow(b);
  const tick=Math.round(b*ppq);
  const posInfo=map.locate((ending?Math.max(0,Math.min(tick,Math.ceil(total*ppq-1e-8)-1)):tick)/ppq);
  Arrangement.follow(b,false,now);RecordUI.badge();updateSection(b);ReferenceTrack.head(b);ExchangePlus.follow(b);
  const pos=pad(posInfo.bar,3)+'.'+pad(posInfo.part)+'.'+pad(posInfo.tick,3);
  const meter=map.meter(b),tempo=map.tempo(b);
  // The editable field owns the score BPM, even while a practice clock runs.
  const bpm=+((s.practiceRate!==1 || s.externalClock?.locked) && !s.recording?s.timing.tempo(b).bpm:tempo.bpm).toFixed(3);
  if(document.activeElement!==$('bpm') && +$('bpm').value!==bpm)$('bpm').value=bpm;
  const signature=meter.beatsPerMeasure?meter.beatsPerMeasure+'/'+meter.denominator:I18n.t('自由');
  if($('meter').textContent!==signature)$('meter').textContent=signature;
  const time=beat=>{
    const cs=Math.floor(map.seconds(beat)*100);
    return pad(Math.floor(cs/6000))+':'+pad(Math.floor(cs/100)%60)+'.'+pad(cs%100);
  };
  const text=time(b)+'  /  '+time(Math.max(total,s.recording?b:0));
  const stamp=showSeconds?text.split(' ')[0]:pos;
  if(stamp!==lastBar){
    const split=stamp.lastIndexOf('.');
    const main=stamp.slice(0,split),detail=stamp.slice(split);
    const output=$('position');
    if(!output.lastElementChild)output.replaceChildren(document.createTextNode(main),document.createElement('span'));
    if(output.firstChild.data!==main)output.firstChild.data=main;
    output.lastElementChild.textContent=detail;lastBar=stamp;
  }
  if(text!==lastTime){$('clock').textContent=text;lastTime=text;}
  const tip=I18n.t(formatted(b)+' 拍 · 第 '+posInfo.bar+' 小节 · 共 '+formatted(s.length)+' 拍');
  if($('clock').title!==tip)$('clock').title=tip;
}
function showSelection(){
  const n=s.selected.values().next().value;
  let info=s.current.notes.length+' 个音符';
  if(n){
    let start=Infinity,end=0,low=127,high=0,patch=s.owners.get(n)?.patch;
    for(const note of s.selected){
      start=Math.min(start,note.startTime);end=Math.max(end,note.endTime);
      low=Math.min(low,note.velocity);high=Math.max(high,note.velocity);
      if(patch!==s.owners.get(note)?.patch || s.owners.get(note)?.fontId!==s.owners.get(n)?.fontId)patch=null;
    }
    const seconds=b=>s.clock.seconds(b).toFixed(2);
    info=(s.selected.size===1?Project.noteName(n.midiNote):'已选 '+s.selected.size+' 个音符')+
      '  ·  力度 '+(low===high?low:low+'–'+high)+'  ·  '+formatted(start)+' → '+formatted(end)+' 拍  ·  '+
      seconds(start)+' → '+seconds(end)+' s  ·  '+(patch?toneName(patch,s.owners.get(n)):patch===null?'多种音色':trackName(s.current));
  }
  else if(s.recording)info='录制中 · '+trackName(s.current)+' · '+info;
  else info=trackName(s.current)+'  ·  '+info;
  $('selection').hidden=!n && !s.recording;
  $('selection').textContent=info;
  $('selection').title=info;
}
function render(){
  drawPending=false;
  const dirty=pending;
  pending=new Set();
  const full=dirty.has('project') || dirty.has('track') || dirty.has('init');
  const transport=dirty.has('transport');
  if(s.running || s.live.size || dirty.has('project') && !s.documentRef.song)dismissIntro();
  const velocity=dirty.has('velocity');
  // Keep pending playback updates local to the header. Replacing track
  // buttons on pointerdown would swallow the user's following click.
  if(full || dirty.has('startup')){
    const title=Catalog.loading?I18n.t(Catalog.queued?'载入后播放…':'正在载入工程…'):displayTitle();
    $('project').setAttribute('aria-busy',Catalog.loading);
    $('title').textContent=title;
    const notice=document.querySelector('#toast.introNotice strong');
    if(notice)notice.textContent=title;
    const hasDraft=!!s.documentRef.hasDraft && !s.documentRef.draft;
    $('project').classList.toggle('hasDraft',hasDraft);
    $('project').title=title+' · '+I18n.t(hasDraft?'菜单可打开本地草稿':'工程名称和选项');
    document.title=title+' · KeyMidi SF2';
  }
  if(full){
    passages=Sections.passages(s.p,s.length);
    presentSection=undefined;
    sectionJump.hidden=!passages.length;
    $('count').textContent=s.p.tracks.length;
    $('undo').disabled=!s.undoList.length;
    $('redo').disabled=!s.redoList.length;
  }
  if(full || dirty.has('bank')){
    const currentBank=fontFor(s.current.patch) || audio.font, missing=missingBank(s.current);
    $('fontTitle').textContent=missing?'重连 · '+s.current.fontName:currentBank?.filename || '打开音色库';
    $('fontTitle').classList.toggle('unlinked',!!missing);
    $('fontInfo').textContent=currentBank?currentBank.presets.length+' 个预设 · SF'+currentBank.major+' '+currentBank.version:'选择 .sf2 / .sf3 文件';
    $('instrument').textContent=displayTone(s.current.patch);
    $('tone').firstElementChild.innerHTML=icon(patchIcon(monitorPatch(s.current.patch)));
    $('tone').style.setProperty('--tone',s.current.color);
    $('patchName').textContent=patchFor(s.current.patch)?.name || '—';
    const fallback=(audio.font!==currentBank || missing) && currentBank===audio.builtin && !!patchFor(s.current.patch);
    const substitute=monitorPatch(s.current.patch)!==s.current.patch;
    $('patchNo').textContent=substitute?'GM 代奏 · 原 '+s.current.patch:(missing?'待重连 · ':'')+(fallback?'内置 · ':'')+'BANK '+pad(+s.current.patch.split(':')[0],3)+'   PATCH '+pad(+s.current.patch.split(':')[1],3);
    $('patchName').title=fontFor(s.current.patch)?.filename || '未找到音色';
    refreshKeyRanges();
    if(full)renderTracks(dirty.has('track') && !dirty.has('init') && !dirty.has('project'));
    else for(const el of $('tracks').children){
      // A download can finish between pointerdown and click. Keep the row,
      // focus, scroll, open menus and any drag in place.
      if(el.sourceTrack)el.classList.toggle('unlinked',!!missingBank(el.sourceTrack));
    }
    lastKeys='';
  }
  if(velocity && !full){
    $('undo').disabled=!s.undoList.length;
    $('redo').disabled=!s.redoList.length;
  }
  if(full || transport || velocity){
    FolderUI.sync();Mixer.sync();Arrangement.sync();ReferenceTrack.sync();
  }
  if(full || transport || dirty.has('startup') || dirty.has('bank')){
    const queued=Catalog.queued;
    buttonIcon($('play'),s.running||queued?'pause':'play',Shortcuts.tip(queued?'取消待播放':s.running?'暂停':'播放','play'));
    active($('play'),queued || s.running&&!s.recording);
    if(Catalog.waitingForBank)$('play').setAttribute('aria-describedby','bankLoad');
    else $('play').removeAttribute('aria-describedby');
  }
  if(full || transport){
    active($('record'),s.recording);active($('loop'),s.loop);active($('click'),s.metronome);
    RecordUI.sync();
    FeelUI.rateBadge();ExchangePlus.sync();
    $('studio').classList.toggle('recording',s.recording);
    for(const id of ['loop','take','editNotes','home','meter','bpm','add','tone','bank','actions','open','new','catalog','sectionJump'])$(id).disabled=s.recording;
    $('home').disabled=s.recording;
    if(s.practice||s.clockLocked)$('loop').disabled=true;
    $('undo').disabled=s.recording || !s.undoList.length;
    $('redo').disabled=s.recording || !s.redoList.length;
  }
  if(full || velocity || dirty.has('selection') || dirty.has('live') || dirty.has('hover') || transport)showSelection();
  if(full || velocity || dirty.has('selection') || dirty.has('tools') || transport)roll.draw();
  if(transport && !s.running)roll.follow();
  flyouts.sync();
  refreshLights(true);
  updateHead();
  if(s.running && !raf)raf=requestAnimationFrame(frame);
}
let raf=0, recordFrame=0;
function frame(now){
  raf=0;
  if(!s.running)return;
  const beat=s.beat;
  refreshLights();
  if($('stage').hidden)roll.follow(beat,now);
  updateHead(beat,now);
  if(s.recording && now-recordFrame>32){
    recordFrame=now;
    const pos=s.recordBeat;
    for (const k of s.live.values())if(k.record)k.record.endTime=Math.max(k.record.startTime+1/64,pos);
    if($('stage').hidden)roll.draw();
  }
  raf=requestAnimationFrame(frame);
}
// One mapping for the keys, ribbon and waterfall, including unisons.
// Positive means a is in front. In a true unison prefer the selected track,
// then the track higher up in the arrangement. Never reorder Session.playing.
function voiceOrder(a,at,b,bt){
  return at-bt || Number(a===s.current)-Number(b===s.current) ||
    s.p.tracks.indexOf(b)-s.p.tracks.indexOf(a);
}
function keyTracks(live,heard){
  const keys=new Map();
  function add(pitch,t){
    if(!keys.has(pitch))keys.set(pitch,[]);
    const list=keys.get(pitch);
    if(!list.includes(t))list.push(t);
  }
  // Fingers, pedal, then scheduled notes. The last press is on top.
  for(const held of [false,true])for(let i=live.length-1;i>=0;i--){
    const k=live[i];
    if(!!k.held===held)add(k.pitch,k.track);
  }
  for(const e of heard.slice().sort((a,b)=>voiceOrder(b.t,b.at,a.t,a.at)))add(e.n.midiNote,e.t);
  return keys;
}
function keyFill(tracks){
  if(tracks.length===1)return tracks[0].color;
  const step=Math.min(4,16/(tracks.length-1)),stops=[];
  for(let i=tracks.length-1;i>=0;i--){
    const top=(tracks.length-1-i)*step;
    stops.push(tracks[i].color+' '+top+'px '+(i?(top+step)+'px':'100%'));
  }
  return 'linear-gradient(180deg,'+stops.join(',')+')';
}
function keyColor(el,tracks){
  if(!tracks){
    if(el.style.getPropertyValue('--pressed')){
      el.style.removeProperty('--pressed');el.style.removeProperty('--ink');el.style.removeProperty('--keyLight');el.style.removeProperty('--keyBeam');
    }
    return;
  }
  const fill=keyFill(tracks);
  if(el.style.getPropertyValue('--pressed')===fill)return;
  el.style.setProperty('--pressed',fill);
  const tone=NoteInk.tint(tracks[0].color);
  el.style.setProperty('--keyLight',tone.body);
  el.style.setProperty('--keyBeam',tone.ice);
  const rgb=parseInt(tracks[0].color.slice(1),16);
  const luma=(rgb>>16)*.299+((rgb>>8)&255)*.587+(rgb&255)*.114;
  el.style.setProperty('--ink',luma<132?'#fff':'#15161c');
}
function refreshLights(force=false){
  const live=[...s.live.values()].filter(k=>!k.linked), time=audio.ctx?.currentTime ?? 0;
  const heard=s.playing.filter(e=>e.at<=time && e.until>time);
  const liveSet=new Set(live.map(k=>k.pitch)), playSet=new Set(heard.map(e=>e.n.midiNote));
  const light=s.p.tracks.indexOf(s.current)+'|'+s.key+'|'+heard.map(e=>e.at).join()+'|'+live.map(k=>k.pitch+'-'+k.track.patch+(k.held?'*':'')).join()+'/'+heard.map(e=>e.n.midiNote+'-'+e.t.patch).join()+'/'+s.pedals.size;
  if(force || light!==lastKeys){
    harmonyUpdate(live,heard);
    const changed=light!==lastKeys;
    const colors=keyTracks(live,heard);
    if(!$('stage').hidden)Stage.update(live,heard,colors);
    lastKeys=light;
    if(!hoverKey)describeKey(live.at(-1) || heard.find(e=>e.t===s.current)?.n);
    for(const el of $$('#keyboard .key')){
      const n=+el.dataset.pitch;
      if(colors.has(n) || el.classList.contains('live') || el.classList.contains('sounding'))keyColor(el,colors.get(n));
      el.classList.toggle('live',liveSet.has(n));
      el.classList.toggle('sounding',playSet.has(n));
      el.classList.toggle('held',live.some(k=>k.pitch===n && k.held));
    }
    active($('pedal'),s.pedals.size);
    roll.playNotes=new Set(heard.map(e=>e.n));
    roll.playKeys=new Set([...liveSet,...playSet]);
    if(changed && $('stage').hidden){
      if(s.running)roll.lightDirty=true;
      else roll.draw();
    }
  }
  const sounding=new Set([...live.map(k=>k.track),...heard.map(e=>e.t)]);
  const tracks=s.p.tracks.map(t=>sounding.has(t)?1:0).join('');
  if(lastPlay!==tracks){
    lastPlay=tracks;
    $$('#tracks .track').forEach((el,i)=>{
      const row=s.trackView.rows[i];
      el.classList.toggle('playing',row?.members?row.members.some(t=>sounding.has(t)):sounding.has(row?.t));
    });
  }
}
function linkHover(pitch,track){
  if(pitch===hoverPitch && track===hoverTrack)return;
  hoverPitch=pitch;hoverTrack=track;
  for(const el of $$('#keyboard .key'))el.classList.toggle('linked',+el.dataset.pitch===pitch);
  const line=track && s.trackView.lines.get(track);
  $$('#tracks .track').forEach((el,i)=>el.classList.toggle('linked',line===i));
}
let trackHintTimer, trackDrag=null;
function clearTrackHint(){
  clearTimeout(trackHintTimer);
  $('trackHint').hidden=true;
}
function offerTrackHint(el,t){
  clearTrackHint();
  trackHintTimer=setTimeout(()=>{
    if(trackDrag || dialog.open || !el.isConnected || flyouts.visible())return;
    const hint=$('trackHint'), rect=el.getBoundingClientRect();
    hint.style.setProperty('--track',t.color);
    hint.firstElementChild.translate=false;
    hint.firstElementChild.textContent=displayTrackName(t)+' · '+I18n.t(t.notes.length+' 个音符');
    const alone=t.visible && s.p.tracks.every(other=>other===t || !other.visible);
    hint.lastElementChild.textContent=s.recording?'录制中':('单击'+(t.visible?'隐藏':'显示')+' · 右键'+(alone?'显示全部':'独显')+' · 拖出选用');
    I18n.prepare(hint);hint.hidden=false;
    hint.style.left=bound(rect.right+10,6,innerWidth-hint.offsetWidth-6)+'px';
    hint.style.top=bound(rect.top+(rect.height-hint.offsetHeight)/2,6,innerHeight-hint.offsetHeight-6)+'px';
  },240);
}
window.addEventListener('scroll',clearTrackHint,true);
window.addEventListener('resize',clearTrackHint);
window.addEventListener('blur',clearTrackHint);
function renderTracks(selectionOnly=false){
  lastPlay='';
  clearTrackHint();
  roll.hotTrack=null;
  const box=$('tracks'), scroll=box.scrollTop;
  const focused=document.activeElement,owner=focused?.closest('#tracks .track');
  const keepFocus=owner&&document.body.classList.contains('keyNavigation')&&box.documentRef===s.documentRef;
  const buttonIndex=keepFocus?[...owner.querySelectorAll('button')].indexOf(focused):-1;
  let restore;
  // Retain the pointed or focused node while switching instruments. Its
  // buttons, playing indicator and colour transitions can finish in place.
  if(selectionOnly && !s.p.folders?.length && box.children.length===s.p.tracks.length &&
    s.p.tracks.every((t,i)=>box.children[i].sourceTrack===t)){
    for(const el of box.children){
      const selected=el.sourceTrack===s.current;
      if(el.classList.contains('current')===selected)continue;
      const name=el.querySelector('.trackName');
      const initial=Motion.enabled()?parseFloat(getComputedStyle(name).fontSize):0;
      el.classList.toggle('current',selected);
      if(initial){
        const factor=initial/parseFloat(getComputedStyle(name).fontSize);
        if(factor!==1)name.animate([{scale:String(factor)},{scale:'1'}],{duration:205,easing:'cubic-bezier(.22,.75,.24,1)'});
      }
    }
    return;
  }
  const order=s.trackView.rows.map(r=>r.folder?'g'+r.folder.id:'t'+r.index+(r.t.folder||'')).join('/');
  if(box.documentRef===s.documentRef && box.order!==order && (box.grouped || s.p.folders?.length))
    Motion.trackChange(box,Arrangement.visible()?$('clipCanvas'):roll.parts.on?$('roll'):null);
  box.documentRef=s.documentRef;box.order=order;box.grouped=!!s.p.folders?.length;
  box.replaceChildren();
  s.trackView.rows.forEach(row=>{
    if(row.folder){box.append(FolderUI.header(row));return;}
    const {t,index:i}=row,el=document.createElement('div');
    el.dataset.index=i;el.sourceTrack=t;
    el.setAttribute('role','group');el.setAttribute('aria-labelledby','trackName-'+i);
    el.className='track'+(t===s.current?' current':'')+(t.visible?'':' invisible');
    el.style.setProperty('--track',t.color);
    el.classList.toggle('unlinked',!!missingBank(t));
    el.classList.toggle('folderMember',!!t.folder);
    el.innerHTML='<button class="trackIcon" data-track="visible" aria-label="点击显隐 · 右键仅显示此轨 · 拖至键盘选用">'+icon(patchIcon(monitorPatch(t.patch,t)))+'</button><div class="trackDetails">'+
      '<button class="trackName" translate="no" title="'+esc(displayTone(t.patch,t)+' · '+I18n.t('选择本轨，再点更换整轨音色'))+'">'+esc(displayTrackName(t))+'</button>'+
      '<div class="row"><button data-track="mute" title="静音" aria-label="静音">M</button><button data-track="solo" title="独奏" aria-label="独奏">S</button>'+
      '<button data-track="visible" aria-label="显示 / 隐藏音符">'+icon(t.visible?'eye':'hide')+'</button></div></div>'+
      '<button data-track="more" class="more" title="音轨选项">'+icon('more')+'</button>';
    el.querySelector('.trackName').id='trackName-'+i;
    if(keepFocus&&owner.sourceTrack===t)restore=el.querySelectorAll('button')[buttonIndex];
    for(const prop of ['mute','solo'])active(el.querySelector('[data-track="'+prop+'"]'),t[prop]);
    for(const badge of el.querySelectorAll('[data-track="visible"]')){
      badge.setAttribute('aria-pressed',String(!!t.visible));
      badge.onpointerenter=e=>{if(e.pointerType==='mouse' && !e.buttons)offerTrackHint(badge,t);};
      badge.onpointerleave=clearTrackHint;
    }
    el.onpointerenter=()=>{roll.hotTrack=t;roll.draw();};
    el.onpointerleave=()=>{roll.hotTrack=null;roll.draw();};
    el.onclick=e=>{
      if(el.dataset.dragged || el.dataset.cancelled){delete el.dataset.dragged;delete el.dataset.cancelled;return;}
      roll.hotTrack=null;
      const action=e.target.closest('[data-track]')?.dataset.track;
      if(action){
        if(s.recording)return toast('请先结束录制');
        if(action==='more')return trackMenu(e.target.closest('button'),i);
        t[action]=!t[action];s.commit();
      }else{
        const same=t===s.current;
        if(!same){s.choose(i);roll.focusTrack(t);}
        if(same && !s.recording && e.target.closest('.trackName,.trackIcon'))library('change',i);
      }
    };
    el.oncontextmenu=e=>{
      e.preventDefault();
      if(s.recording)return;
      if(e.target.closest('[data-track="visible"]')){
        const alone=t.visible && s.p.tracks.every(other=>other===t || !other.visible);
        for(const other of s.p.tracks)other.visible=alone || other===t;
        roll.hotTrack=null;s.commit();
      }else trackMenu(e,i);
    };
    el.onpointerdown=e=>{delete el.dataset.cancelled;clearTrackHint();startTrackDrag(e,t,el);};
    box.append(el);
  });
  box.scrollTop=scroll;
  if(restore&&restore.offsetWidth&&document.activeElement===document.body)restore.focus({preventScroll:true});
}
function trackMenu(el,i){
  const track=s.p.tracks[i];
  popup(el,[
    '音色与混音',
    ['更换音色',()=>library('change',i)],
    ['混音台',()=>{s.choose(i);Mixer.open(true);}],
    ['分区与音色…',()=>Layers.open(track),track.zone && s.p.layers?'已启用':'叠奏'],
    '音轨设置',
    ...FolderUI.trackActions(track),
    ['鼓组步进…',()=>Drums.open(track)],
    ['乐器演奏法…',()=>TechniqueUI.open(track)],
    ['力度响应…',()=>TechniqueUI.response(track)],
    ['条件筛选…',()=>selectEditor(track)],
    ['导出本轨 MIDI…',()=>midiExport('current',track)],
    ['MIDI 事件',()=>{s.choose(i);Lanes.list();},track.channel==null?'自动':'CH '+(track.channel+1)],
    ['名称、音量和通道',()=>{
      ask('音轨设置','<label>名称<input name="name" maxlength="64" value="'+esc(track.name)+'" placeholder="'+esc(toneName(track.patch,track))+'"></label>'+
        '<label>音量 (%)<input name="level" type="number" min="0" max="200" value="'+Math.round(track.level*100)+'"></label>'+
        '<label>MIDI 通道<select name="channel">'+channelOptions(track.channel)+'</select></label>'+
        '<label>文件端口<select name="midiPort">'+portOptions(track)+'</select></label>'+
        '<label>音轨颜色<input name="color" type="color" value="'+track.color+'"></label>','应用',data=>{
          s.setChannel(track,data.get('channel')===''?null:+data.get('channel'),+data.get('midiPort'));
          if(data.get('name')!==track.name.replace(/[\r\n]/g,''))track.name=data.get('name').trim();
          track.level=+data.get('level')/100;track.color=data.get('color');s.commit();
        });
    }],
    '音符与音轨',
    ['移入选中音符',()=>s.toTrack(track),'',!s.selected.size],
    ['选中此轨音符',()=>{track.visible=true;s.choose(i);s.selected=new Set(track.notes);s.commit();}],
    ['复制音轨',()=>{
      const clone=structuredClone(track);
      for(const mark of clone.clips)delete mark.link;
      clone.channel=null;delete clone.midiSource;delete clone.chordPart;
      if(track.channel!=null)clone.events=structuredClone(s.automation.lanes.get(track).events);
      s.p.tracks.splice(i+1,0,clone);s.active=i+1;s.selected.clear();s.commit();
    }],null,
    ['删除音轨',()=>{
      const drop=()=>Edits.dropTrack(s,track);
      if(track.notes.length)ask('删除音轨','<p>删除「'+esc(trackName(track))+'」及其 '+track.notes.length+' 个音符？可撤销。</p>','删除',drop);else drop();
    }]
  ]);
}

// A first user import may finish before the bundled bank does.
const stock='TimGM6mb.sf2';
async function initBank(){
  const progress=BankLoader.start(stock);
  try {
    let buffer;
    if($('inlineBank')){
      const encoded=$('inlineBank').textContent.trim();
      buffer=await BankLoader.unpack(encoded,progress);
      $('inlineBank').remove();
    }else if(location.protocol==='file:'){
      const launch=document.createElement('script');
      launch.src='local/open.js';
      launch.onerror=()=>toast('请通过「导入」选择 assets/TimGM6mb.sf2，或打开离线版');
      document.head.append(launch);
      invalidate('init');
      return;
    }else buffer=await BankLoader.download('assets/'+stock,progress);
    audio.builtin=await BankLoader.parse(buffer,progress);
    audio.builtin.id='builtin';
    audio.banks.set('builtin',audio.builtin);
    audio.font??=audio.builtin;
  }catch(err){
    console.warn('内置音色库加载失败',err);
    toast('未加载内置库，可打开离线版或手动选择 .sf2 / .sf3 文件');
  }finally{stockLoading=false;progress.end();}
  invalidate(s.documentRef.song?'bank':'init');
}
let pendingLibrary=null;
function projectData(compact=false){
  const source=s.documentRef.syncBranch?Project.parse(s.p):s.p;
  const tracks=source.tracks.map(t=>{
    const bank=fontFor(t.patch,t);
    return t.fontId || !bank || (t.midiSource!=null||t.midiGroup!=null) && bank===audio.builtin? t : {...t,fontId:bank.id,fontName:bank.filename};
  });
  return Project.json({...source,tracks},audio.builtin?.filename || audio.font?.filename,audio.fx,compact?0:2);
}
function queueDraft(){
  if(s.documentRef.syncBranch)return;
  savedDraft=false;
  clearTimeout(draftTimer);
  draftTimer=setTimeout(storeDraft,550);
}
function storeDraft(){
  if(s.documentRef.syncBranch || s.recording || savedDraft)return;
  const blank=!s.p.smf && !s.p.midi2 && !s.p.meta?.length && !s.p.reference && !s.owners.size && !s.p.layers && !s.p.folders?.length && !s.p.sections.length &&
    !s.p.tracks.some(t=>t.events.length||t.umpControls?.length||t.mpe||t.takes?.length||t.clips.length||t.tone||t.clefs) &&
    !s.p.markers.length && !s.p.tempos.length && !s.p.meters.length;
  if(blank && !s.documentRef.work && !s.documentRef.draft)return;
  if(roll.down){queueDraft();return;}
  clearTimeout(draftTimer);
  const text=projectData(true);
  savedDraft=true;
  LocalProjects.draft(text);
}
function getDraft(){
  try{return localStorage.getItem('keymidi.sf2.draft');}catch{return null;}
}
function loadProject(project,fx=null,notes=[],documentRef={}){
  if(typeof MidiReview!=='undefined')MidiReview.close();
  if(typeof SyncUI!=='undefined')SyncUI.beforeLoad();
  storeDraft();
  clearTimeout(harmonyTimer);
  lastHarmony=[];harmonyState=[];lastHarmonyKey='';
  if(previewChord)previewKeys();
  s.load(project,documentRef);Arrangement.reset();
  if(SmfExtra.extension(project)==='.rmi'){
    const notice=I18n.t(SmfExtra.rmidNotice);
    notes=[notice,...notes.map(I18n.t).filter(x=>x!==notice)];
  }
  audio.fx=MasterMix.load(fx,audio.fx);audio.bypass=false;
  audio.update();updateDials();
  roll.fit();
  if(project.font && project.font!==stock && project.tracks.some(t=>!t.fontId)){
    const original=[...audio.banks.values()].filter(f=>f.filename===project.font);
    if(original.length===1){
      for(const t of project.tracks)if(!t.fontId && original[0].index.has(t.patch))bindBank(t,original[0]);
      s.last=s.snapshot();
    }else notes.push('原音色库为 '+project.font+'，请载入并匹配');
  }
  const lost=project.tracks.filter(t=>missingBank(t) && t.fontId!=='ensemble');
  if(Ensemble.needs(project) && !Ensemble.loading && !notes.includes(Ensemble.warning))notes.push(Ensemble.warning);
  if(lost.length)notes.push(lost.length+' 轨待重连 · 拖入原音色库，或点音色名称重选');
  const gm=project.tracks.filter(t=>monitorPatch(t.patch,t)!==t.patch);
  if(gm.length)notes.push(gm.length+' 轨缺少变体，暂用 GM 代奏 · 保留原 MIDI 编号');
  const missing=stockLoading?[]:project.tracks.filter(t=>!patchFor(t.patch,t) && !needsBank(t));
  if(missing.length)notes.push(missing.length+' 轨缺少音色，请重新选择');
  toast(notes.length?notes.join(' · '):'已打开 '+project.title+' · '+s.owners.size+' 个音符');
}
async function importFile(file,opts=null){
  if(!file || s.recording)return;
  DocumentIO.cancel();
  Catalog.interrupt();
  const ext=file.name.split('.').pop().toLowerCase();
  try{
    if(ReferenceAudio.supported(file.name)){
      return await ReferenceTrack.importFile(file);
    }else if(ext==='sf2'||ext==='sf3'){
      return await importBanks([file],opts);
    }else if(ext==='zip'){
      await Portable.importZip(file);
    }else if(/\.kmsync\.json$/i.test(file.name)){
      return await SyncUI.importFile(file);
    }else if(['xml','musicxml','mxl','json','mid','midi','midi2','rmi','rmid','kar'].includes(ext)){
      return await DocumentIO.read(file,({project,fx,warnings,source},allowed)=>{
        if(ext==='json')return LocalProjects.openParsed(project,fx,{allowed});
        if(['xml','musicxml','mxl'].includes(ext)){
          loadProject(project,null,warnings);
          ScoreEditor.show(true);
        }else if(project.smf?.sequence)return ExchangePlus.sequences(project,warnings,true);
        else loadProject(project,null,warnings,MidiCheck.remember({},source,warnings));
      });
    }else throw Error('请选择音色、参考音频、JSON、MIDI、MusicXML 或工程 ZIP');
  }catch(err){
    const message='导入失败 · '+err.message;
    if(dialog.open && $('regionInfo'))$('regionInfo').textContent=message;
    else toast(message);
  }
}
function download(midi=false,format=1,project=s.p){
  if(s.recording)s.stop(false);
  try{
    if(midi&&format!=='original'&&format!==2&&MPE.has(project))return ExpressionUI.exportFile(project,MPE.describe(project,'mpe').taggedCount?'mpe':'basic',format);
    if(midi&&format===1&&project===s.p&&MidiExport.large(project))
      return MidiRegions.exportDialog('all',s.current,'1',true);
    if(midi&&format===1&&project===s.p&&(Midi.karImpact(project)||Midi.overlaps(Midi.exchange(project),1)))
      return MidiRegions.exportDialog('all',s.current,'1');
    let notice;
    const blob=new Blob([midi?(format==='original'?Midi.original(project):Midi.write(project,format,{
      onOrderNotice:info=>{notice=info.message;}
    })):projectData()],{type:midi?'audio/midi':'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    const suffix=!midi?'.json':format==='original'?SmfExtra.extension(project):'.mid';
    a.download=project.title.replace(/[\\/:*?"<>|]/g,'_')+suffix;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    if(notice)toast(notice);
  }catch(err){toast(err.message);}
}
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{importFiles([...e.target.files]);e.target.value='';};
$('fontFile').onchange=e=>{importFiles([...e.target.files],pendingLibrary);pendingLibrary=null;e.target.value='';};
$('fontFile').oncancel=()=>pendingLibrary=null;
document.addEventListener('dragover',e=>{
  if(e.dataTransfer.types.includes('Files')){e.preventDefault();document.body.classList.add('dropping');}
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('dropping');});
document.addEventListener('drop',e=>{
  document.body.classList.remove('dropping');
  if(e.dataTransfer.files.length){
    e.preventDefault();
    if(dialog.open)dialog.close();
    const files=[...e.dataTransfer.files];
    if(e.shiftKey&&files.some(f=>/\.(?:mid|midi2?|rmid?|kar)$/i.test(f.name))){
      if(files.length!==1)return toast(I18n.t('一次只能合并一个 MIDI 文件'));
      MidiRegions.open(files[0]);
    }else importFiles(files);
  }
});
$('new').onclick=()=>loadProject(Project.create());
function openExample({project,fx,warnings=[]},id){
  loadProject(project,fx,[...warnings],{song:id,hasDraft:!!getDraft()});
  // Listening to a built-in score should never replace the last draft.
  // Normal autosave resumes on the first edit, with a fresh document ID.
  clearTimeout(draftTimer);savedDraft=true;
}
$('project').onclick=()=>{
  if(s.recording)return toast('请先结束录制');
  if(!menu.hidden && menu.classList.contains('projectMenu')){flyouts.close();return;}
  const draft=getDraft();
  popup($('project'),[
    ['新建工程',$('new').onclick],['打开文件…',()=>$('open').click()],
    ['合并 MIDI…',()=>$('mergeFile').click(),'Shift 拖入'],
    ['MIDI 导入检查…',()=>MidiReview.open()],
    '当前工程',
    ['重命名',()=>ask('工程名称','<input name="name" required maxlength="80" value="'+esc(s.p.title)+'">','确定',f=>{
      s.p.title=f.get('name').trim()||'未命名工程';s.commit();
    })],
    ['保存本地版本…',()=>LocalProjects.saveDialog(),'本机'],
    ['保存工程 JSON',()=>download(),'⌘ S'],
    ['便携工程包…',()=>Portable.open(),'ZIP'],
    SyncUI.entry(),
    '工程库与草稿',
    [Catalog.label+'…',()=>Catalog.open(),'试听 · 载入'],
    ['随机打开一首',()=>Catalog.surprise()],
    ['本地工程库…',()=>LocalProjects.open(),'工程与历史'],
    ['打开本地草稿',()=>LocalProjects.recover(true),'',!draft && !LocalProjects.available],
    ['启动时优先恢复草稿',Catalog.toggleResume,Catalog.resume()?'✓':'关'],
    OfflinePanel.entry(),
    '编曲与标记',
    ['参考音轨…',ReferenceTrack.open,s.p.reference?'✓':''],
    ...(passages.length?[['跳到段落…',()=>jumpMenu($('project')),presentSection?.name]]:[]),
    ['分区与音色…',()=>Layers.open(),'键盘'],
    ['段落与片段…',()=>Sections.open()],
    ...ExchangePlus.menu(),
    '导出文件',
    ['导出 MusicXML…',()=>ScoreEditor.exportDialog(),'.musicxml · .mxl'],
    [ExpressionUI.exportTitle(),()=>ExpressionUI.exportFile(),'.midi2'],
    ['MIDI 导出设置…',()=>midiExport(),'编号 · 通道'],['导出音频…',()=>Bounce.open(),'WAV · ZIP'],
    null,['命令搜索…',()=>Shortcuts.run('palette'),Shortcuts.shortcut('palette')],
    ['自定义快捷键…',()=>Shortcuts.open()],['使用说明与快捷键',()=>$('help').click()]
  ]);
};
$('add').onclick=()=>library('add');
$('bank').onclick=$('tone').onclick=()=>library();
$('tone').oncontextmenu=e=>{e.preventDefault();Layers.open();};

function loopSelection(){
  const r=Edits.bounds(s.selected);
  if(!r || s.recording)return;
  if(!s.setRange(r.start,r.end))return;
  if(!s.running)s.start();
  else s.seek(r.start);
}
function loopMenu(el){
  if(s.recording)return;
  const r=s.p.range,locked=!!s.practice||s.clockLocked;
  popup(el,[
    '录制',
    ['录音设置…',RecordUI.settings,RecordUI.modes[s.recordMode]],
    ['录音版本…',()=>RecordUI.review(),'试听与择优',!s.p.tracks.some(t=>t.takes?.length)],
    ...RecordTools.menu(),
    '循环回放',
    ['练习模式…',PracticeUI.open,s.practice?'✓':''],
    [s.loop?'关闭循环':'开启循环',()=>$('loop').click(),r?'A–B':'整曲',locked],
    ['循环选区',loopSelection,'⌘ L',locked||!s.selected.size],
    ['导出循环区间…',()=>midiExport('loop'),'MIDI',!r],
    ['设置循环区间',()=>{
      ask('循环区间','<label>起点（拍）<input type="number" step="any" min="0" name="a" value="'+formatted(r?.start??s.beat)+'" required></label><label>终点（拍）<input type="number" step="any" min="0" name="b" value="'+formatted(r?.end??(s.beat+s.clock.meter(s.beat).bar))+'" required></label><p>从第 0 拍开始计数。开启区间循环后录制可逐圈叠加。</p>','应用',data=>{
        const a=+data.get('a'),b=+data.get('b');
        if(b-a<1/16 || b>1e7)return toast('终点应比起点至少晚 1/16 拍');
        s.setRange(a,b);
      });
    },r?formatted(r.start)+'–'+formatted(r.end):'拖动上尺',locked],
    ['清除区间',()=>s.setRange(null),'双击上尺',locked||!r],
    ['段落与片段…',()=>Sections.open(),r?'A–B':'编排'],
    '预备拍',
    ...[0,1,2].map(n=>[n?'预备 '+n+' 小节':'直接录制',()=>{
      s.countIn=n;$('take').dataset.bars=n||'';toast(n?'录制前预备 '+n+' 小节':'已关闭预备拍');
    },s.countIn===n?'✓':''])
  ]);
}
$('take').onclick=()=>loopMenu($('take'));
$('record').oncontextmenu=e=>{e.preventDefault();RecordUI.settings();};
$('loop').oncontextmenu=e=>{e.preventDefault();loopMenu(e);};
function duplicate(){
  Edits.duplicate(s);
  const r=Edits.bounds(s.selected);
  if(r && r.end>roll.left+roll.visible){roll.auto=false;roll.left=Math.max(0,r.end-roll.visible*.9);roll.draw();}
}
function noteTools(el,beat=s.beat){
  const none=!s.selected.size;
  popup(el,[
    '编曲工具',
    ['音符处理…',()=>Compose.open(),'量化 · 力度 · 琶音'],
    ['条件筛选…',()=>selectEditor(),'声部 · 异常'],
    FeelUI.grooveEntry(),FeelUI.phraseEntry(),
    [roll.scoreEditor?.visible?'收起五线谱':'五线谱…',()=>ScoreEditor.show(!ScoreEditor.visible),'MusicXML'],
    [roll.parts.on?'返回叠加卷帘':'分轨卷帘',()=>Arrangement.parts(!roll.parts.on),'分行编辑'],
    ['多轨片段视图',()=>Arrangement.open(true),'拖拽与拼接'],
    ['段落与片段…',()=>Sections.open(),'编排'],
    ['插入或删除小节…',()=>BarEditor.open(beat),'所有音轨'],
    ['和弦轨…',()=>ChordLane.menuAt(el),'分析 · 伴奏'],
    ['乐器演奏法…',()=>TechniqueUI.open(),'弦乐 · 吉他 · 装饰音'],
    ['力度响应…',()=>TechniqueUI.response(),'演奏与录制'],
    ['鼓组步进…',()=>Drums.open(),Project.events.kit(s.current)?'当前鼓组':'当前音轨'],
    ['调性与音高折叠',()=>Compose.pitchMenu(el),s.key+(roll.fold?' · 折叠':'')],
    '编辑所选音符',
    ...(s.selected.size===1?[Lanes.noteEntry()]:[]),
    ['导出选中音符…',()=>midiExport('notes'),'MIDI',none],
    CurvesPlus.noteEntry(),
    ExpressionUI.entry(),
    ['连续复制',duplicate,'⌘ D',none],
    ['从此处切割',()=>Edits.split(s,beat),formatted(beat)+' 拍',none],
    ['合并同音高',()=>Edits.glue(s),'',s.selected.size<2],
    ['静音 / 恢复音符',()=>Edits.mute(s),'',none],
    ['选中同音高',()=>Edits.pitches(s),'',none],
    '循环与力度',
    ['循环选区',loopSelection,'⌘ L',none||!!s.practice||s.clockLocked],
    ['力度渐变',()=>{
      const notes=[...s.selected].sort((a,b)=>a.startTime-b.startTime);
      if(notes[0].startTime===notes.at(-1).startTime)return toast('请选不同起点的音符');
      ask('力度渐变','<label>开始力度<input name="a" type="number" min="0" max="127" value="'+Math.round(notes[0].velocity)+'" required></label><label>结束力度<input name="b" type="number" min="0" max="127" value="'+Math.round(notes.at(-1).velocity)+'" required></label><label>形状<select name="curve"><option value="1">直线</option><option value="2">先慢后快</option><option value=".5">先快后慢</option></select></label><p>也可以在力度区按住 Shift 直接拖出渐变。</p>','应用',f=>{
        Edits.ramp(notes,notes[0].startTime,+f.get('a'),notes.at(-1).startTime,+f.get('b'),+f.get('curve'));
        s.commit('',true);
      });
    },'⇧ 拖动',s.selected.size<2]
  ]);
}
$('editNotes').onclick=()=>noteTools($('editNotes'));
function compactZoom(anchor){
  if($('fit').offsetWidth)return [];
  return [['时间轴缩放',()=>popup(anchor,[
    ['放大',()=>$('in').click()],['适应工程范围',()=>$('fit').click()],['缩小',()=>$('out').click()]
  ]),'−  /  ＋']];
}
function editMenu(el,beat=s.beat){
  if(s.recording)return;
  const empty=!s.selected.size;
  const uniform=fn=>{
    if(empty)return '';
    const values=new Set([...s.selected].map(fn));
    return values.size>1?'混合':String([...values][0]);
  };
  popup(el,[
    ['撤销',()=>s.history(),'⌘ Z',!s.undoList.length],['重做',()=>s.history(true),'⌘ ⇧ Z',!s.redoList.length],
    ['命令搜索…',()=>Shortcuts.run('palette'),Shortcuts.shortcut('palette')],
    ...compactZoom(el),null,
    ['剪切',()=>s.copy(true),'⌘ X',empty],['复制',()=>s.copy(),'⌘ C',empty],
    ['粘贴',()=>s.paste(),'⌘ V',!s.clipboard.length],
    ...(s.clipboard.length && Math.abs(s.beat-beat)>.01?[['粘贴到光标处',()=>s.paste(beat),formatted(beat)+' 拍']]:[]),
    ['删除',()=>s.remove(),'Delete',empty],
    '音符编辑',
    ...(s.selected.size===1?[Lanes.noteEntry(),CurvesPlus.noteEntry()]:[]),
    ['设置力度',()=>ask('音符力度','<label>力度 (0–127)<input type="number" min="0" max="127" name="vel" required value="'+
      s.selected.values().next().value.velocity+'"></label>','应用',data=>s.setVelocity(+data.get('vel'))),uniform(n=>n.velocity),empty],
    ...(s.selected.size===1?[ExpressionUI.entry()]:[]),
    ['改变音色',()=>library('move'),uniform(n=>displayTone(s.owners.get(n)?.patch,s.owners.get(n))),empty,true],
    ['音符处理…',()=>Compose.open(),'量化 · 扫弦 · 琶音'],
    ['条件筛选…',()=>selectEditor(),'声部 · 异常'],
    ['音符工具',()=>noteTools(el,beat),'剪辑与渐变'],
    '视图与编排',
    [roll.scoreEditor?.visible?'收起五线谱':'五线谱…',()=>ScoreEditor.show(!ScoreEditor.visible),'MusicXML'],
    [roll.parts.on?'返回叠加卷帘':'分轨卷帘',()=>Arrangement.parts(!roll.parts.on),'分行编辑'],
    ['多轨片段视图',()=>Arrangement.open(true),'拖拽与拼接'],
    ['段落与片段…',()=>Sections.open(),'编排'],
    ['插入或删除小节…',()=>BarEditor.open(beat),'所有音轨'],
    ['和弦轨…',()=>ChordLane.menuAt(el),'分析 · 伴奏'],
    ['鼓组步进…',()=>Drums.open(),'当前音轨'],
    ['乐器演奏法…',()=>TechniqueUI.open(),'装饰音 · 弯音'],
    '曲线与事件',
    ['控制曲线',()=>Lanes.menu(el),'CC · 弯音'],
    ['MIDI 事件列表',()=>Lanes.list(),'当前通道'],
    ['速度、拍号与调号',()=>Lanes.list('time'),'工程'],
    null,['移至当前轨',()=>s.toTrack(s.current),'',empty],
    ['全选可见音符',()=>s.selectAll(),'⌘ A']
  ]);
}
function placeTool(){
  const el=$(roll.tool);
  if(!el.offsetWidth)return;
  $('tools').style.setProperty('--tool-x',el.offsetLeft+'px');
  $('tools').style.setProperty('--tool-width',el.offsetWidth+'px');
}
new ResizeObserver(placeTool).observe($('tools'));
function tools(){
  for(const key of ['select','hold','pencil','split','erase'])active($(key),roll.tool===key);
  placeTool();
  active($('magnet'),s.snap);
  flyouts.sync();
  active($('velocity'),roll.lane);
  Lanes.sync();
  $('precision').textContent='1/'+s.division+' 拍';
  roll.draw();
}
$('actions').onclick=()=>Arrangement.visible()?Arrangement.menuAt($('actions')):editMenu($('actions'));
for(const key of ['select','hold','pencil','split','erase'])$(key).onclick=()=>{roll.tool=key===roll.tool?'select':key;tools();};
$('laneMenu').onclick=e=>{
  if(!menu.hidden && menu.classList.contains('curves'))return flyouts.close();
  Lanes.menu($('laneMenu'));
  if(!e.detail && e.isTrusted)menu.querySelector('[aria-checked="true"],button')?.focus();
};
$('velocity').oncontextmenu=e=>{e.preventDefault();Lanes.menu($('velocity'));};
$('velocity').onclick=()=>Motion.lane(roll,()=>{roll.lane=!roll.lane;roll.resize();tools();});
$('magnet').onclick=()=>{s.snap=!s.snap;tools();};
$('meter').onclick=()=>Lanes.editMeter(s.beat);
$('meter').oncontextmenu=$('bpm').oncontextmenu=e=>{e.preventDefault();Lanes.list('time');};
$('bpm').onchange=e=>{
  const t=Lanes.activeTime('tempo');
  t.bpm=bound(+e.target.value||120,20,300);e.target.value=t.bpm;s.commit('bpm');
};
$('strength').onchange=e=>{s.velocity=bound(Math.round(+e.target.value)||100,1,127);e.target.value=s.velocity;refreshKeyRanges();};
$('undo').onclick=()=>s.history();
$('redo').onclick=()=>s.history(true);
$('play').onclick=()=>{
  if(s.running)s.stop(false);
  else if(!Catalog.queuePlay())s.start();
};
$('record').onclick=()=>s.recording?s.stop():s.start(true);
$('stop').onclick=()=>{Catalog.cancelPlay();s.stop();};
$('home').onclick=()=>Sections.locate(s.practice?.range.start??0);
$('loop').onclick=()=>{s.loop=!s.loop;if(s.running)s.replan(s.beat);invalidate('transport');};
$('click').onclick=()=>{s.metronome=!s.metronome;invalidate('transport');};
$('in').onclick=()=>Arrangement.visible()?Arrangement.zoom(1.25):roll.zoom(1.25);
$('out').onclick=()=>Arrangement.visible()?Arrangement.zoom(.8):roll.zoom(.8);
$('fit').onclick=()=>Arrangement.visible()?Arrangement.fit():roll.fit(true);
$('expand').onclick=()=>{
  const yes=!document.body.classList.contains('expanded');
  if($('scope').classList.contains('large'))resizeScope(false);
  Motion.move('expand',()=>document.body.classList.toggle('expanded',yes));
  buttonIcon($('expand'),yes?'collapse':'expand',yes?'退出全屏编辑':'全屏编辑');
};
function keyboard(){
  let whites=0;
  const container=$('keyboard');
  container.replaceChildren();
  for(const [i,key] of Project.keys[prefs.map].entries()){
    const pitch=i+36+keyOffset(), black=[1,3,6,8,10].includes(i%12);
    const el=document.createElement('button');
    el.tabIndex=-1;
    el.className='key '+(black?'black':'white');
    el.style.left=(whites-(black?.30:0))*100/24+'%';
    if(!black)whites++;
    el.dataset.pitch=pitch;
    el.dataset.index=i;
    const name=pitch>=0 && pitch<=127?Project.noteName(pitch):'—';
    el.innerHTML='<span>'+(key==='Backspace'?'⌫':key==='Tab'?'Tab':esc(key.toUpperCase()))+'</span>'+
      (!black && (pitch%12===0 || i===0)?'<small>'+name+'</small>':'');
    el.setAttribute('aria-label',name+' · '+key);
    el.disabled=name==='—';
    container.append(el);
  }
  $('oct').textContent=(prefs.oct>0?'+':'')+prefs.oct;
  $('tr').textContent=(prefs.tr>0?'+':'')+prefs.tr;
  $('mapping').querySelector('span').textContent=prefs.map?'映射二':'映射一';
  if(typeof KeyNavigation!=='undefined'&&KeyNavigation.active)KeyNavigation.syncKeys();
  refreshKeyRanges();
  if(!$('stage').hidden)Waterfall.resize();
  lastKeys='';
  refreshLights();
}
function shift(name,amount){
  const max=name==='oct'?3:11;
  prefs[name]=bound(prefs[name]+amount,-max,max);
  keyboard();
}
for(const el of $$('[data-step]'))el.onclick=()=>{
  const [name,n]=el.dataset.step.split(',');shift(name,+n);
};
$('mapping').onclick=()=>popup($('mapping'),[
  ['映射一 · Tab 起音',()=>{prefs.map=0;keyboard();},prefs.map?'':'✓'],
  ['映射二 · Z 起音',()=>{prefs.map=1;keyboard();},prefs.map?'✓':''],
  null,KeyNavigation.entry(),['自定义快捷键…',()=>Shortcuts.open(),'',s.recording]
]);
$('reset').onclick=()=>{prefs.tr=prefs.oct=0;keyboard();};
$('pedal').onclick=()=>s.sustain('lock',!s.pedals.has('lock'));
$('panic').onclick=()=>{s.stop(false);s.allOff();audio.silence();};
const pointerKeys=new Map();
let hoverKey=null;
// Match the zone for this pitch and velocity. Percussion labels below come
// directly from the bank, including drum sets that differ from GM.
function refreshKeyRanges(){
  hoverKey=null;
  $('keyHint').hidden=true;
  const layers=Project.keyLayers(s.p);
  $('tone').classList.toggle('layered',!!layers.length);
  $('tone').title=layers.length?'分区已启用 · '+layers.length+' 轨 · 右键调整':'选择演奏音色，保留已有录音';
  for(const el of $('keyboard').children){
    const pitch=+el.dataset.pitch;
    const voices=layers.length?layerMatches(pitch):[];
    const {program,bank,preset}=layers.length?{}:s.keyPreset(s.current,pitch);
    const usable=layers.length?voices.length:preset && bank.match(preset,Project.pitch(s.current,pitch),s.inputVelocity(s.current,s.velocity,program)).length;
    el.classList.toggle('outside',!!(layers.length||preset) && !usable);
    let line=el.querySelector('.keyLayers');
    if(!voices.length)line?.remove();
    else{
      if(!line){line=document.createElement('i');line.className='keyLayers';el.append(line);}
      line.style.background='linear-gradient(to right,'+voices.map((t,i)=>t.color+' '+i*100/voices.length+'% '+(i+1)*100/voices.length+'%').join(',')+')';
    }
    el.classList.remove('related');
    el.style.setProperty('--tone',s.current.color);
  }
  describeKey();
}
function layerMatches(pitch){
  return s.layerTargets(pitch).filter(t=>{
    const {program,bank,preset}=s.keyPreset(t,pitch);
    return preset && bank.match(preset,Project.pitch(t,pitch),s.inputVelocity(t,s.velocity,program)).length;
  });
}
function describeKey(note,element=null){
  const pitch=note?.pitch ?? note?.midiNote;
  const t=note?.track || s.owners.get(note) || s.current;
  const {program,bank,preset}=s.keyPreset(t,pitch,note);
  const label=$('zoneInfo'),hint=$('keyHint');
  if(!preset || pitch==null){
    label.textContent=preset?I18n.t(preset.regions.length+' 个分区 · '+(bank.encodedCount?'SF3':(bank.low?'24':'16')+' bit')):'';
    label.title='';
    return;
  }
  const regions=bank.match(preset,Project.pitch(t,pitch),note.velocity || s.inputVelocity(t,s.velocity,program));
  const samples=[...new Set(regions.map(r=>r.sample.name).filter(Boolean))];
  const partial=regions.length>1?' · '+I18n.t(regions.length+' 层'):'';
  const sound=note.soundingPitch??Project.pitch(t,pitch);
  const name=Project.noteName(pitch)+(sound!==pitch?' → '+(sound<0 || sound>127?I18n.t('超出音域'):Project.noteName(sound)):'');
  const caption=name+' · '+(regions.length?samples[0]||preset.name:I18n.t('无采样'))+partial;
  label.textContent=caption;label.title=samples.join(' / ');
  if(!element)return;
  const first=regions[0];
  for(const el of $('keyboard').children){
    const p=Project.pitch(t,+el.dataset.pitch);
    el.classList.toggle('related',!!first && p>=first.lo && p<=first.hi);
  }
  if(Project.keyLayers(s.p).length){
    const tracks=layerMatches(pitch);
    hint.textContent=Project.noteName(pitch)+' · '+(tracks.map(displayTrackName).join(' + ')||I18n.t('未分配分区'));
    for(const key of $('keyboard').children)key.classList.toggle('related',tracks.some(t=>Project.accepts(t.zone,+key.dataset.pitch,s.velocity)));
  }else hint.textContent=caption;
  hint.hidden=false;
  const r=element.getBoundingClientRect();
  const left=bound(r.left+r.width/2-hint.offsetWidth/2,5,innerWidth-hint.offsetWidth-5);
  hint.style.setProperty('--tone',s.current.color);
  hint.style.transform='translate('+Math.round(left)+'px,'+Math.round(r.top-35)+'px)';
}
function clearKeyHint(){
  if(!hoverKey)return;
  hoverKey=null;$('keyHint').hidden=true;
  for(const key of $('keyboard').children)key.classList.remove('related');
  describeKey([...s.live.values()].findLast(k=>!k.linked));
}
window.addEventListener('scroll',clearKeyHint,true);
window.addEventListener('resize',clearKeyHint);
window.addEventListener('blur',clearKeyHint);
const bed=document.querySelector('.keyBed');
function shiftKeyView(){
  bed.scrollLeft=(bed.scrollWidth-bed.clientWidth)*Number($('keyView').value)/100;
}
$('keyWidth').onclick=()=>{
  active($('keyWidth'),bed.classList.toggle('wideKeys'));
  shiftKeyView();
};
$('keyView').oninput=shiftKeyView;
$('keyView').onchange=e=>e.target.blur();
new ResizeObserver(shiftKeyView).observe(bed);
function pointKey(e){
  const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('.key');
  const pitch=el && !el.disabled?+el.dataset.pitch:undefined;
  const id='pointer:'+e.pointerId;
  if(pointerKeys.has(e.pointerId) && pitch!==pointerKeys.get(e.pointerId)){
    s.noteOff(id);pointerKeys.set(e.pointerId,pitch);
    if(pitch!=null)s.noteOn(id,pitch);
  }
  if(e.pointerType==='mouse' && hoverKey!==el){
    if(pitch==null)clearKeyHint();
    else {hoverKey=el;describeKey({pitch},el);}
  }
  if(pitch!==roll.hotPitch){roll.hotPitch=pitch;roll.draw();}
}
$('keyboard').onpointerdown=e=>{
  if(e.button!==0)return;
  e.preventDefault();
  $('keyboard').setPointerCapture(e.pointerId);
  pointerKeys.set(e.pointerId,null);pointKey(e);
};
$('keyboard').onpointermove=pointKey;
$('keyboard').onpointerup=$('keyboard').onpointercancel=$('keyboard').onlostpointercapture=e=>{
  if(pointerKeys.delete(e.pointerId))s.noteOff('pointer:'+e.pointerId);
  if(e.pointerType!=='mouse'){roll.hotPitch=null;roll.draw();}
};
$('keyboard').onpointerleave=()=>{clearKeyHint();roll.hotPitch=null;roll.draw();};
const physicalKey=code=>({
  Minus:'-',BracketLeft:'[',BracketRight:']',Equal:'=',Backslash:'\\',Tab:'Tab',Backspace:'Backspace',Comma:',',Period:'.',Semicolon:';',Slash:'/'
})[code] || (code.startsWith('Key')?code.slice(3).toLowerCase():code.startsWith('Digit')?code.slice(5):'');
document.addEventListener('keydown',e=>{
  if(e.isComposing || e.defaultPrevented || dialog.open || e.target.isContentEditable)return;
  if(trackDrag && e.code==='Escape'){trackDrag(e);return;}
  if(typeof KeyNavigation!=='undefined'&&KeyNavigation.native(e))return;
  // Keyboard events can also be dispatched to the document itself.
  if(e.target.closest?.('#quick,#menu,#toneMenu') && ['Enter','Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return;
  if(e.target.matches?.('input,textarea,select')){
    if(['Enter','Escape'].includes(e.key))e.target.blur();
    return;
  }
  const hadMenu=flyouts.visible();
  flyouts.close();
  if(e.code==='Escape' && hadMenu)return;
  const command=e.metaKey||e.ctrlKey;
  const code=e.code;
  if(Arrangement.key(e,command)){e.preventDefault();return;}
  if(roll.down && code==='Escape'){roll.cancel();return;}
  if(code==='Escape'&&DocumentIO.cancel()){e.preventDefault();return;}
  if(roll.down && (command || code.startsWith('Arrow') || ['Delete','Enter','Home'].includes(code)))return;
  if(Shortcuts.handle(e) || command)return;
  if(code==='Escape'){
    if(!$('mixer').hidden)Mixer.open(false);
    else if(!chordPanel.hidden)openHarmony(false);
    else if($('scope').classList.contains('large'))resizeScope(false);
    else if(document.body.classList.contains('expanded'))$('expand').click();
    else if(!$('effects').hidden)$('rack').click();
    else if(!$('stage').hidden)Stage.mode(false);
    else if(s.selected.size){s.selected.clear();invalidate('selection');}
    else $('panic').click();
    return;
  }
  if(code==='Space'){e.preventDefault();if(!e.repeat)s.sustain('space',true);return;}
  if(code.startsWith('Arrow')){
    e.preventDefault();
    const x=(code==='ArrowRight')-(code==='ArrowLeft'),y=(code==='ArrowUp')-(code==='ArrowDown');
    if(s.selected.size && !s.recording)s.nudge(x*(e.shiftKey?.5:.25),y);
    else shift(x?'tr':'oct',x||y);
    return;
  }
  const i=Project.keys[prefs.map].indexOf(physicalKey(code));
  if(i>=0){e.preventDefault();if(!e.repeat)s.noteOn(code,36+i+keyOffset());}
});
document.addEventListener('keyup',e=>{
  if(e.code==='Space'){if(s.pedals.has('space'))s.sustain('space',false);}
  else s.noteOff(e.code);
});
window.addEventListener('blur',()=>{pointerKeys.clear();previewKeys();s.allOff();});
window.addEventListener('pagehide',()=>{roll.cancel();s.stop(false);s.allOff();storeDraft();});
const dials=[...MasterMix.knobs,
  ['volume','主音量','volumeControls',0,1,.01,'%']
];
let tailUpdate;
function updateDials(){
  for(const [id,,,min,max,,unit] of dials){
    const v=audio.fx[id],b=$('knob-'+id);
    b.style.setProperty('--value',(v-min)/(max-min));
    b.setAttribute('aria-valuenow',v);
    const formatted=unit==='%'?Math.round(v*100)+'%':unit==='ms'?Math.round(v*1000)+'ms':
      unit==='Hz'?(v===0?'Off':v>=1000?+(v/1000).toFixed(2)+'kHz':v+'Hz'):
      unit==='dB'?(v>0?'+':'')+(+v.toFixed(1))+'dB':unit===':1'?+v.toFixed(1)+':1':v.toFixed(2)+unit;
    b.setAttribute('aria-valuetext',formatted);
    const out=b.parentNode.querySelector('output');
    if(out.textContent!==formatted)out.textContent=formatted;
  }
  audio.onDials?.();
}
function makeDials(){
  let picked;
  function pick(el){
    picked?.classList.remove('picked');
    picked=el;
    el?.classList.add('picked');
  }
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.dial'))pick(null);});
  for(const [id,label,group,min,max,step] of dials){
    const el=document.createElement('div');
    el.className='dial'+(min===-max?' signed':'');
    el.innerHTML='<div class="knob" id="knob-'+id+'" role="slider" tabindex="0" aria-label="'+label+
      '" aria-valuemin="'+min+'" aria-valuemax="'+max+'"><div></div></div><label>'+label+'</label><output></output>';
    $(group).append(el);
    const b=el.firstElementChild, original=audio.fx[id];
    function set(v){
      audio.fx[id]=+bound(Math.round(v/step)*step,min,max).toFixed(4);
      if(id==='decay'){
        clearTimeout(tailUpdate);tailUpdate=setTimeout(()=>audio.update(),120);
      }else audio.update();
      updateDials();
      queueDraft();
    }
    if(id!=='volume'){
      const out=el.querySelector('output'),unit=dials.find(row=>row[0]===id)[6];
      const factor=unit==='%'?100:unit==='ms'?1000:1;
      out.title='输入数值';
      out.onclick=()=>{
        if(el.querySelector('input'))return;
        const input=document.createElement('input');
        input.className='deskValue';input.type='number';input.inputMode='decimal';
        input.setAttribute('aria-label',b.getAttribute('aria-label'));
        input.min=min*factor;input.max=max*factor;input.step='any';
        input.value=+(audio.fx[id]*factor).toFixed(4);
        let cancel=false;
        input.onkeydown=e=>{
          e.stopPropagation();
          if(e.key==='Enter'||e.key==='Escape'){
            e.preventDefault();cancel=e.key==='Escape';input.blur();
          }
        };
        input.onblur=()=>{
          const v=input.valueAsNumber;input.remove();
          if(!cancel&&Number.isFinite(v))set(v/factor);
        };
        el.append(input);input.focus({preventScroll:true});input.select();
      };
    }
    let drag, moved=false;
    b.title='垂直或水平拖动 · 选中后滚轮调整 · Shift 微调 · 双击重置';
    b.onpointerdown=e=>{
      b.focus();b.setPointerCapture(e.pointerId);
      moved=false;
      drag={x:e.clientX,y:e.clientY,value:audio.fx[id]};
    };
    b.onpointermove=e=>{
      if(drag && (moved || Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>2)){
        if(!moved)pick(el);
        moved=true;
        set(drag.value+((drag.y-e.clientY)+(e.clientX-drag.x))*(max-min)/(e.shiftKey?900:150));
      }
    };
    b.onclick=()=>{if(!moved)pick(picked===el?null:el);};
    b.onlostpointercapture=()=>drag=null;
    b.ondblclick=()=>set(original);
    b.onkeydown=e=>{
      if(e.code==='Home'||e.code==='End'){
        e.preventDefault();e.stopPropagation();set(e.code==='Home'?min:max);return;
      }
      if(e.code.startsWith('Arrow')){
        e.stopPropagation();e.preventDefault();set(audio.fx[id]+(['ArrowUp','ArrowRight'].includes(e.code)?step:-step));
      }
    };
    b.addEventListener('wheel',e=>{
      if(picked!==el)return;
      const legacyStep={delay:.1,feedback:.1,echo:.1,decay:.5,pre:.01,room:.1,volume:.01};
      e.preventDefault();set(audio.fx[id]-Math.sign(e.deltaY)*(e.shiftKey?step:(legacyStep[id]??step)));
    },{passive:false});
  }
  updateDials();
}
makeDials();
tools();
keyboard();
const stockReady=initBank();
// A click on a colored badge still toggles visibility. Moving a few pixels
// starts a ghost gesture without stealing a click or editing the original data.
function startTrackDrag(e,track,el){
  if(e.button!==0 || s.recording || trackDrag || roll.down || e.target.closest('.more,[data-track=mute],[data-track=solo]'))return;
  trackDrag=done;
  const box=$('tracks'), list=[...box.children], origin=list.indexOf(el);
  const rect=el.getBoundingClientRect(), spacing=rect.height+parseFloat(getComputedStyle(el).marginBottom);
  const offsetY=e.clientY-rect.top;
  let ghost, target=origin, zone='list';
  function move(evt){
    if(e.pointerId!==evt.pointerId)return;
    if(!el.isConnected)return done({type:'cancel'});
    const x=evt.clientX,y=evt.clientY, distance=Math.hypot(x-e.clientX,y-e.clientY);
    if(!ghost && distance<=5)return;
    if(!ghost){
      if(evt.type==='pointermove')el.setPointerCapture(e.pointerId);
      ghost=document.createElement('div');
      ghost.className='ghost';
      ghost.innerHTML=icon(patchIcon(monitorPatch(track.patch,track)))+'<span></span>';
      ghost.style.setProperty('--track',track.color);
      document.body.append(ghost);
      el.dataset.dragged='yes';
      box.classList.add('sorting');
    }
    const inBox=element=>{
      const r=element.getBoundingClientRect();
      return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
    };
    zone=inBox(box)?'list':inBox($('rollPane'))||inBox(document.querySelector('aside'))||distance<20?'cancel':'play';
    document.body.classList.toggle('dropTone',zone==='play');
    ghost.lastElementChild.translate=false;
    ghost.lastElementChild.textContent=zone==='play'?(I18n.lang==='en'?'Play ':'选用 ')+displayTrackName(track):
      zone==='cancel'?I18n.t('松开取消'):displayTrackName(track);
    ghost.style.transform='translate('+bound(x+11,4,innerWidth-ghost.offsetWidth-6)+'px,'+bound(y-16,4,innerHeight-40)+'px)';
    $('tone').classList.toggle('drop',zone==='play');
    if(zone==='list'){
      const r=box.getBoundingClientRect();
      if(y>r.bottom-20)box.scrollTop+=8;
      if(y<r.top+20)box.scrollTop-=8;
      target=bound(Math.round((y-r.top-offsetY+box.scrollTop)/spacing),0,list.length-1);
    }else target=origin;
    list.forEach((node,i)=>{
      const delta=i===origin?target-origin:i>origin && i<=target?-1:i<origin && i>=target?1:0;
      node.style.transform='translateY('+delta*spacing+'px)';
    });
  }
  function done(evt){
    if(evt.pointerId!=null && evt.pointerId!==e.pointerId)return;
    for(const name of ['pointerup','pointercancel','blur'])window.removeEventListener(name,done);
    window.removeEventListener('pointermove',move);
    trackDrag=null;
    if(evt.type==='pointerup' && el.isConnected)move(evt);
    if(!ghost)return;
    ghost.remove();
    document.body.classList.remove('dropTone');
    $('tone').classList.remove('drop');
    box.classList.remove('sorting');
    roll.hotTrack=null;
    list.forEach(node=>node.style.transform='');
    // Esc can end a drag while the physical button is still held. Ignore
    // the ensuing click, even if it arrives in a later event loop turn.
    if(evt.type==='keydown')el.dataset.cancelled='yes';
    setTimeout(()=>delete el.dataset.dragged,0);
    if(s.recording || evt.type!=='pointerup' || !el.isConnected || !s.p.tracks.includes(track)){roll.draw();return;}
    if(zone==='list' && target!==origin){
      const current=s.current;
      if(!Project.folders.move(s.p,track,s.trackView.rows[target],s.trackView))return;
      s.active=s.p.tracks.indexOf(current);s.commit();
    }else if(zone==='play'){
      s.choose(s.p.tracks.indexOf(track));
      roll.focusTrack(track);
      toast('演奏音色 · '+displayTone(track.patch,track));
    }else roll.draw();
  }
  for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,done);
  window.addEventListener('pointermove',move);
}

for(const id of ['bpm','meter','strength']){
  $(id).addEventListener('wheel',e=>{
    if(!e.deltaY || $(id).disabled)return;
    e.preventDefault();
    const delta=-Math.sign(e.deltaY);
    if(id==='meter'){const t=Lanes.activeTime('meter');t.beatsPerMeasure=bound(t.beatsPerMeasure+delta,t===s.p?0:1,32);s.commit('meter');}
    if(id==='bpm'){const t=Lanes.activeTime('tempo');t.bpm=bound(t.bpm+delta,20,300);s.commit('bpm');}
    if(id==='strength'){$('strength').value=s.velocity=bound(s.velocity+delta*5,1,127);refreshKeyRanges();}
  },{passive:false});
}

document.addEventListener('DOMContentLoaded',()=>{
  function labels(){
    Shortcuts.syncTips();
    $('performLabel').textContent=I18n.lang==='en'?'Perform':'演奏';
    $('stageInstrument').title=I18n.t('切换音色');
  }
  I18n.bind(()=>{
    labels();
    KeyNavigation.sync();
    lastHarmonyKey=lastKeys='';
    invalidate('init');
  });
  labels();
  if(I18n.lang==='en')document.title=I18n.t(document.title);
});
