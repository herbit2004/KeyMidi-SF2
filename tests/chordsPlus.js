'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const raf=()=>new Promise(requestAnimationFrame),paint=async()=>{await raf();await raf();};
  const assert=(ok,why)=>{if(!ok)throw Error(why);},host=window.frameElement;
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  const note=(midiNote,startTime,length=2)=>({midiNote,startTime,endTime:startTime+length,velocity:84});
  const el=id=>$('ct'+id),set=(key,value)=>{
    const a=el(key);a.value=value;
    a.dispatchEvent(new Event('input',{bubbles:true}));a.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const p=Project.create();
  p.tracks[0].notes=[...[60,64,67,69].map(n=>note(n,0)),...[59,62,65,67].map(n=>note(n,2))];
  p.tracks.push(Project.track('128:0',1,{notes:[note(36,0,4),note(42,2)]}));
  p.range={start:0,end:2};loadProject(p);await paint();
  const raw=s.snapshot().data,initial=roll.h;
  $('chordReveal').click();await paint();
  assert(ChordLane.visible&&roll.h<initial&&s.snapshot().data===raw,'展开和弦轨不更改工程');
  const action=async name=>{
    $('chordOptions').click();
    const b=$$('#menu button').find(x=>x.textContent.startsWith(I18n.t(name)));
    assert(b&&!b.disabled,'菜单项 '+name);b.click();await paint();assert(dialog.open,'打开 '+name);
  };
  const sizes=async()=>{
    for(const [w,h] of [[320,680],[390,844],[844,390],[1280,840]]){
      host.style.width=w+'px';host.style.height=h+'px';await paint();
      for(const a of [dialog,el('Body'),el('Foot')])assert(a.scrollWidth<=a.clientWidth+2,w+' 水平越界 '+a.id+' '+a.scrollWidth+'/'+a.clientWidth);
      const r=el('OK').getBoundingClientRect();
      assert(r.bottom<=innerHeight&&r.left>0&&r.right<=innerWidth,'确认位置 '+w+' '+[r.left,r.top,r.right,r.bottom]);
    }
  };
  await action('分析和弦…');
  assert(el('Range').value==='loop'&&el('Results').children.length===1,'默认 A–B');
  set('Range','all');assert(el('Results').children.length===2,'整曲两段');
  assert(el('Results').textContent.includes('C6')&&el('Results').textContent.includes('Am7/C'),'保留歧义候选');
  await sizes();
  const choose=el('Results').querySelector('select');choose.value='Am7/C';choose.dispatchEvent(new Event('change',{bubbles:true}));
  const initialNotes=JSON.stringify(s.p.tracks);
  el('Play').click();await paint();
  assert(s.snapshot().data===raw,'分析试听前不改动工程');
  el('OK').click();await paint();
  assert(s.p.chords.length===2&&s.p.chords[0].symbol==='Am7/C'&&s.p.chords[0].manual,'人工确认候选');
  assert(s.p.chords[1].symbol==='G7/B'&&JSON.stringify(s.p.tracks)===initialNotes,'鼓组不参与分析，源轨未更改');
  report('A–B 与整曲分析 · 候选确认 · 转位 · 试听不写入');
  const marker=i=>document.querySelector('.chordMark[data-index="'+i+'"]');
  marker(0).click();await paint();
  set('Symbol','H13');assert(el('OK').disabled,'拦截非法和弦');
  set('Symbol','Cmaj9');set('Bass','E');assert(el('Symbol').value==='Cmaj9/E','转位选择');
  assert(el('Tones').textContent.includes('D')&&el('Tones').textContent.includes('A'),'延伸音与和弦外音');
  await sizes();el('OK').click();await paint();
  assert(s.p.chords[0].symbol==='Cmaj9/E','编辑标记');
  const raw2=s.snapshot().data;
  await action('写入伴奏…');set('Style','moving');el('Link').click();
  set('Velocity',81);await sizes();
  el('Play').click();await paint();assert(s.snapshot().data===raw2,'伴奏试听不改工程');
  el('OK').click();await paint();
  assert(s.p.tracks.length===3&&s.current.chordPart.linked&&s.current.notes[0].midiNote%12===4,'写入联动低音');
  const before=s.snapshot().data;
  const drag=(move,cancel=false)=>{
    const b=marker(0),r=b.getBoundingClientRect();
    const dispatch=(el,type,x)=>el.dispatchEvent(new PointerEvent('pointer'+type,
      {pointerId:19,pointerType:'touch',clientX:x,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));
    dispatch(b,'down',r.right-3);dispatch($('chordMarks'),'move',r.right-3+move*roll.ppb);
    dispatch($('chordMarks'),cancel?'cancel':'up',r.right-3+move*roll.ppb);
  };
  drag(.5,true);assert(s.snapshot().data===before,'取消拖动');
  drag(.5);await paint();
  assert(Math.abs(s.p.chords[0].end-2.5)<.01&&s.p.chords[0].end===s.p.chords[1].start,'触控拖动共享边界');
  assert(ChordTrack.pristine(s.p,s.current),'联动更新');
  $('undo').click();await paint();assert(s.snapshot().data===before,'一次撤销恢复和弦及伴奏');
  report('延伸音与内外音 · 触控边界 · 伴奏联动与单步撤销');
  marker(0).click();await paint();set('Symbol','Fmaj7');el('OK').click();await paint();
  assert(s.current.notes[0].midiNote%12===5,'修改和弦后重算低音');
  const part=s.current,backup=JSON.stringify(part.notes);
  marker(0).click();await paint();document.querySelector('#ctLinks input').click();set('Symbol','D7');el('OK').click();await paint();
  assert(!part.chordPart.linked&&JSON.stringify(part.notes)===backup,'取消联动保留原伴奏');
  assert(JSON.stringify(s.p.tracks.slice(0,2))===initialNotes,'普通音轨未改动');
  const restored=Project.parse(JSON.parse(Project.json(s.p)));
  assert(restored.chords[0].symbol==='D7'&&restored.tracks[2].chordPart.style==='moving','JSON 保存内容');
  const changed=s.snapshot().data;
  $('chordReveal').click();await paint();assert(!ChordLane.visible&&s.snapshot().data===changed,'折叠不修改工程');
  $('language').click();await paint();$('chordReveal').click();await paint();
  await action('分析和弦…');
  if(I18n.lang==='en')assert(!/[\u3400-\u9fff]/u.test(el('Body').innerText.replace(displayTrackName(s.current),'')),'英文界面无混排');
  el('Cancel').click();await paint();
  report('指定伴奏轨脱钩 · 原轨保护 · JSON 恢复 · 中英切换 · 四种视口');
};
