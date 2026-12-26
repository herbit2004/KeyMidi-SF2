'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const assert=(v,m)=>{if(!v)throw Error(m);};
  const click=id=>{const el=$(id);assert(el && !el.disabled,'Unavailable #'+id);el.click();};
  const pick=(zh,en)=>{
    const name=I18n.lang==='en'?en:zh;
    const b=$$('#menu button').find(b=>b.textContent.trim().startsWith(name));
    assert(b && !b.disabled && !menu.hidden,'Missing '+name);b.click();
  };
  const action=value=>{
    $('cvProcess').value=value;$('cvProcess').dispatchEvent(new Event('change',{bubbles:true}));
  };
  const open=async()=>{
    click('laneMenu');pick('多曲线编辑器','Multi-lane editor');
    await wait(240);await frame();
    assert(dialog.open && $('cvCanvas')?.clientHeight>200,'Multi-lane canvas');
  };
  const pointer=(el,a,b,mods={})=>{
    for(const [event,p] of [['down',a],['move',b],['up',b]]){
      el.dispatchEvent(new PointerEvent('pointer'+event,{...p,...mods,pointerId:17,pointerType:'mouse',bubbles:true,cancelable:true}));
    }
  };
  const press=(code,mods={})=>$('cvCanvas').dispatchEvent(new KeyboardEvent('keydown',{code,...mods,bubbles:true,cancelable:true}));
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;audio.limiter.connect(silent).connect(ctx.destination);
  const p=Project.create(),t=p.tracks[0];
  t.notes=Array.from({length:8},(_,i)=>({midiNote:60,startTime:i/2,endTime:i/2+.4,velocity:60+i}));
  t.events=[{beat:1,value:70,type:'cc',number:11},{beat:2,value:110,type:'cc',number:11}];
  loadProject(p);await frame();s.snap=false;Lanes.select('velocity');await Motion.settled();
  const old=s.snapshot().data;await open();click('cvFit');await frame();
  const cv=$('cvCanvas');
  const xy=(beat,row,ratio)=>{
    const r=cv.getBoundingClientRect(),g=r.width<560?69:104,h=(r.height-54)/5;
    return {clientX:r.left+g+beat/9.28*(r.width-g),clientY:r.top+(row<0?9:54+(row+1)*h-13-ratio*(h-26))};
  };
  const bend=()=>s.current.events.filter(e=>e.type==='bend');
  click('cvCompare');click('cvBezier');
  pointer(cv,xy(.25,1,.4),xy(2.5,1,.8));
  assert(!$('cvCommit').hidden && !$('cvWrite').disabled && s.snapshot().data===old,'Non-destructive Bézier draft');
  pointer(cv,xy(1,1,.4),xy(1.3,1,.95));
  click('cvPlay');await wait(75);click('cvPlay');
  assert(s.snapshot().data===old && !s.running,'Audition stays out of history');
  click('cvWrite');await frame();const written=s.snapshot().data;
  assert(bend().length>25 && bend().some(e=>e.beat<1.15 && e.value>1100),'Bézier handle alters shape');
  click('cvUndo');assert(s.snapshot().data===old,'One Bézier undo');
  click('cvRedo');assert(s.snapshot().data===written,'Bézier redo');
  click('cvDraw');pointer(cv,xy(.4,3,.04),xy(2.6,3,.89));
  assert(s.current.events.some(e=>e.number===1 && e.value>90),'Pencil writes CC 1');
  const original=s.snapshot().data;
  click('cvSelect');pointer(cv,xy(.1,1,1.04),xy(2.9,3,-.05));await frame();
  assert(!$('cvCopy').disabled && !$('cvTime').disabled,'Multi-lane box selection');
  $('cvTime').value='120';$('cvGain').value='85';$('cvAdjust').requestSubmit();await frame();
  assert(bend().at(-1).beat>2.78 && s.current.events.find(e=>e.number===11).beat>1.08,'Group scale across lanes');
  for(const name of ['smooth','reverse','invert','simplify'])action(name);
  const data=s.snapshot().data,count=s.current.events.length;
  assert(data!==original && count<JSON.parse(original).tracks[0].events.length,'Shape and simplify');
  press('KeyC',{ctrlKey:true});pointer(cv,xy(4,-1,0),xy(4,-1,0));press('KeyV',{metaKey:true});
  assert(s.current.events.length>count && s.current.events.some(e=>e.type==='bend' && e.beat>=4),'Copy to ruler cursor');
  press('Delete');assert(s.snapshot().data===data,'Delete pasted selection');
  for(const format of [0,1]){
    const q=Midi.read(Midi.write(s.p,format).buffer,'roundtrip').project;
    assert(q.tracks.flatMap(x=>x.events).filter(e=>e.type==='bend').length===bend().length,'SMF '+format);
  }
  report('拖出贝塞尔并调手柄，试听不写工程，撤销重做、跨行框选、缩放、平滑、反转、简化、复制粘贴和 MIDI 0 / 1 回读');
  click('cvLayers');
  const cc=$('cvOptions').querySelector('[data-lane="cc:7"]');assert(cc,'CC picker');
  cc.click();assert($('cvOptions').querySelector('[data-lane="cc:7"]').getAttribute('aria-pressed')==='true','Additional comparison lane');
  press('Escape');assert(dialog.open && $('cvLanes').hidden,'Escape closes lane picker');
  click('cvIn');click('cvOut');click('cvLink');click('close');await frame();
  const q=Project.create();q.tracks[0].notes=[{midiNote:62,startTime:0,endTime:2,velocity:95}];
  q.tracks[0].events=[{type:'cc',number:1,value:31,beat:.25}];
  loadProject(q);s.selected.add(s.current.notes[0]);await frame();
  document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowRight',bubbles:true,cancelable:true}));
  assert(s.current.notes[0].startTime===.25 && s.current.events[0].beat===.5,'Roll arrow moves linked CC');
  s.current.notes.push({midiNote:67,startTime:0,endTime:3,velocity:86});s.commit();await frame();
  click('editNotes');pick('选中音符的通道曲线','Channel curves for note');await wait(220);await frame();
  assert(!$('cvNote').hidden && $('cvNote').classList.contains('cvWarning'),'Shared-note warning');
  const previous=s.snapshot().data;click('cvIsolate');await frame();
  assert(s.current.channel!=null && s.p.tracks.length===2 && s.current.notes.length===1,'Separate channel');
  click('cvBezier');click('cvWrite');await frame();
  assert(bend().length>10 && bend().at(-1).value===0 && !s.p.tracks[0].events.some(e=>e.type==='bend'),'Focused bend restores channel value');
  click('cvUndo');click('cvUndo');assert(s.snapshot().data===previous,'Undo focused expression and isolate');
  click('close');await frame();await open();
  const host=parent.document.getElementById('subject'),{width,height}=host.style;
  try{
    for(const [w,h] of [[390,768],[320,568],[568,320],[820,658]]){
      host.style.width=w+'px';host.style.height=h+'px';await wait(100);await frame();
      for(const el of [dialog,$('cvRoot'),$('cvBar'),$('cvEdit')]){
        assert(el.scrollWidth<=el.clientWidth+1,w+'px · overflow '+el.id+' '+el.scrollWidth+'/'+el.clientWidth);
      }
      assert($('cvCanvas').clientWidth>=270 && $('cvViewport').clientHeight>=160,'Editable canvas '+w);
    }
  }finally{host.style.width=width;host.style.height=height;click('close');}
  report('扩展曲线、方向键跟随、单音冲突提示、独立通道、音尾复位、撤销、320 / 390 / 568 / 820 像素');
};
