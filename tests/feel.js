'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const assert=(v,m)=>{if(!v)throw Error(m);};
  const near=(a,b,msg,eps=.005)=>assert(Math.abs(a-b)<eps,msg+' · '+a+' / '+b);
  const click=id=>{const b=$(id);assert(b && !b.disabled,'Unavailable #'+id);b.click();};
  const set=(id,value,kind='input')=>{const el=$(id);el.value=value;el.dispatchEvent(new Event(kind,{bubbles:true}));};
  const choose=(id,value)=>set(id,value,'change');
  const open=async(kind='phrase')=>{
    const labels={phrase:['乐句速度…','Phrase tempo…'],groove:['律动模板…','Groove templates…'],practice:['练习倍速…','Practice speed…']};
    click(kind==='practice'?'laneMenu':'editNotes');
    const text=labels[kind][I18n.lang==='en'?1:0];
    const item=$$('#menu button').find(b=>b.textContent.trim().startsWith(text));
    assert(item && !item.disabled && !menu.hidden,'Missing menu action '+text);
    item.click();await wait(240);await frame();
    assert(dialog.open && $('feelCanvas')?.clientWidth>250,'Missing preview');
  };
  const mode=id=>document.querySelector('[data-feel-mode="'+id+'"]').click();
  const drag=(a,b)=>{
    const el=$('feelCanvas'),box=el.getBoundingClientRect();
    for(const [key,p] of [['down',a],['move',b],['up',b]])el.dispatchEvent(new PointerEvent('pointer'+key,
      {clientX:box.left+p[0],clientY:box.top+p[1],pointerId:6,pointerType:'mouse',bubbles:true,cancelable:true}));
  };
  const store=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)
  }});
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;audio.limiter.connect(silent).connect(ctx.destination);
  const note=(startTime,midiNote,velocity=80,d=.2)=>({startTime,endTime:startTime+d,midiNote,velocity});
  const p=Project.create(),ref=Project.create();
  p.tracks=[Project.track('128:0',0,{notes:[note(0,36),note(.5,42),note(1,36),note(1.5,42),note(1.5,38)]})];
  ref.ppq=960;ref.tracks=[Project.track('128:0',0,{notes:[note(.025,36,116,.125),note(.65,42,48,.125),
    note(1.025,36,112,.125),note(1.65,42,53,.125)]})];
  loadProject(p);s.division=2;await frame();
  const before=s.snapshot().data;
  await open('groove');
  const file=$('feelFile');
  Object.defineProperty(file,'files',{configurable:true,value:[new File([Midi.write(ref,1)],'local.mid',{type:'audio/midi'})]});
  file.dispatchEvent(new Event('change',{bubbles:true}));
  for(let i=0;i<50 && !$('feelSource').value.startsWith('file');i++)await wait(20);
  assert($('feelSource').value.startsWith('file'),'Load MIDI as a reference');
  choose('feelDivision',2);choose('feelCycle',1);
  click('feelShelf');$('feelName').value='Browser groove';click('feelSave');
  assert(JSON.parse(store.get('keymidi.sf2.grooves.v1'))[0].name==='Browser groove','Named groove persisted');
  assert(s.snapshot().data===before,'Reference and save must not change project');
  choose('feelPart','d42');set('feelVelocity',0);await frame();
  click('feelBefore');await wait(90);click('feelAfter');await wait(90);click('feelAfter');
  assert(s.snapshot().data===before && !s.running,'A/B preview is disposable');
  click('feelApply');await frame();
  near(s.current.notes[1].startTime,.65,'Transferred swing');
  near(s.current.notes[1].endTime,.775,'Transferred duration');
  assert(s.current.notes[1].velocity===80 && s.current.notes[0].startTime===0 && s.current.notes[4].startTime===1.5,'Isolated hi-hat, velocity off');
  click('undo');await frame();assert(s.snapshot().data===before,'Single undo restores groove');
  await open('groove');
  assert($('feelSource').value==='saved:Browser groove','Template remains available');
  set('feelAmount',50);await frame();click('feelApply');await frame();
  near(s.current.notes[1].startTime,.575,'Half strength');
  assert(s.current.notes[0].velocity===98 && s.current.notes[4].velocity===80,'Velocity blend, unmatched snare untouched');
  report('本机 MIDI 提取、按鼓件和分量混合、切换原版与预览、本机模板、应用与撤销');
  const phrase=Project.create();phrase.tracks[0].notes=[note(0,60,86,12)];
  phrase.tempos=[{beat:2,bpm:90},{beat:4,bpm:120},{beat:8,bpm:75}];
  loadProject(phrase);await frame();
  const baseline=s.snapshot().data,clock=s.timing,undo=async()=>{
    click('undo');await frame();assert(s.snapshot().data===baseline,'Undo restores complete conductor');
  };
  await open();choose('feelRegion','song');
  const width=$('feelCanvas').clientWidth-62,px=b=>46+b*width/12;
  drag([px(1),22],[px(7),22]);await frame();
  near(+$('feelStart').value,1,'Selection start',.035);near(+$('feelEnd').value,7,'Selection end',.035);
  set('feelScale',80);await frame();click('feelApply');await frame();
  near(s.timing.tempo(2).bpm,72,'Relative contour');near(s.timing.tempo(5).bpm,96,'Relative contour second step');
  near(s.timing.tempo(7.5).bpm,120,'Restored after selection');await undo();
  await open();choose('feelRegion','song');mode('bars');await frame();
  const total=clock.seconds(12),xx=46+width*clock.seconds(4)/total;
  drag([xx,55],[xx+width*.06,55]);await frame();
  assert(+$('feelSeconds').value>clock.seconds(4)+.25,'Writable bar line');
  click('feelApply');await frame();near(s.timing.seconds(12),total,'Warp keeps total duration');
  near(s.timing.seconds(4),clock.seconds(4)+total*.06,'Bar alignment',.025);await undo();
  await open();mode('tap');click('feelTap');await wait(230);click('feelTap');await wait(335);click('feelTap');
  assert(!$('feelApply').disabled,'Tap tempo enabled');click('feelApply');await frame();
  assert(s.p.bpm>0 && s.p.tempos.some(e=>e.beat===1),'Distinct beat-by-beat tempo captures');await undo();
  await open();choose('feelRegion','song');mode('ramp');set('feelRampTo',135);await frame();
  click('feelAfter');await wait(80);click('feelAfter');assert(s.snapshot().data===baseline,'Tempo audition is disposable');
  click('feelApply');await frame();assert(s.p.tempos.length>120 && s.timing.tempo(11.9).bpm>100,'Smooth acceleration');await undo();
  await open();choose('feelRegion','song');mode('pause');set('feelPause',720);await frame();click('feelApply');await frame();
  near(s.timing.seconds(12),total+.72,'Hold duration');await undo();
  report('概览拖动选区、按比例变速、拖动小节线、逐拍敲速、渐快和停顿，均可单次撤销');
  await open('practice');set('feelPractice',70);await frame();click('feelApply');await frame();
  near(s.practiceRate,.7,'Practice speed');near(s.clock.seconds(12),total/.7,'Practice clock');
  assert($('click').dataset.practice && +$('bpm').value===120 && s.snapshot().data===baseline,'Practice indicator and score BPM');
  $('click').dispatchEvent(new MouseEvent('contextmenu',{cancelable:true,bubbles:true}));
  set('quickPractice',85);await frame();near(s.practiceRate,.85,'Metronome quick rate');
  click('quickRateReset');await frame();near(s.practiceRate,1,'Restore score speed');
  assert(!$('click').dataset.practice && s.snapshot().data===baseline,'No project edits during practice');
  const host=parent.document.getElementById('subject'),{width:w,height:h}=host.style;
  try{
    for(const kind of ['phrase','groove']){
      await open(kind);
      if(kind==='groove')click('feelShelf');
      for(const [a,b] of [[320,568],[390,760],[568,320],[780,660]]){
        host.style.width=a+'px';host.style.height=b+'px';await wait(90);await frame();
        for(const name of kind==='phrase'?['scale','bars','tap','ramp','pause','practice']:['groove']){
          if(kind==='phrase')mode(name);
          for(const el of [dialog,$('feel'),$('feelFooter')]){
            assert(el.scrollWidth<=el.clientWidth+1,a+'px '+name+' · overflow '+el.id+' '+el.scrollWidth+'/'+el.clientWidth);
          }
        }
      }
      click('close');await frame();
    }
  }finally{host.style.width=w;host.style.height=h;if(dialog.open)dialog.close();}
  report('练习原速可恢复，节拍器快捷调速，四种尺寸和六种速度操作逻辑均可用');
};
