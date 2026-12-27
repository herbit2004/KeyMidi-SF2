'use strict';

window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const frame=()=>new Promise(requestAnimationFrame);
  const label=I18n.t;
  const menuItem=name=>{
    const b=$$('#menu button').find(el=>el.firstElementChild.textContent===name);
    assert(!menu.hidden && b && !b.disabled,'没有可用的「'+name+'」');
    b.click();
  };
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();await frame();
  const initial=s.snapshot().data;
  assert(s.p.title==='I Got Rhythm' && s.p.tracks.length===9 && s.owners.size>5000,'默认工程');
  assert(!s.running && !s.undoList.length && savedDraft,'初始状态被修改或自动播放');
  assert(audio.builtin?.index.size===136 && s.p.tracks.every(t=>patchFor(t.patch,t)),'内置库');
  assert(sectionName.textContent===label('主题') && !sectionJump.hidden,'初始段落');
  report(s.p.title+' · '+s.owners.size+' 个音符 · '+s.p.tracks.length+' 轨 · '+s.p.sections.length+' 段');
  if(new URLSearchParams(parent.location.search).has('realtime')){
    // Run for the actual duration. Never route the test to the speakers.
    const start=audio.play.bind(audio),read=scope.read.bind(scope);
    const lead=[],wave=[],parts=new Set(),attacks=[];
    const watch=new MutationObserver(()=>parts.add(sectionName.textContent));
    parts.add(sectionName.textContent);
    watch.observe(sectionName,{childList:true,subtree:true,characterData:true});
    let triggered=0,peak=0;
    audio.play=(...args)=>{
      if(args[5]){
        triggered++;
        attacks.push([args[0].channel,args[1],args[2]]);
        if(args[3]>s.anchorTime+.11)lead.push(1000*(args[3]-ctx.currentTime));
      }
      return start(...args);
    };
    scope.read=()=>{
      const stamp=performance.now();read();wave.push(performance.now()-stamp);
      peak=Math.max(peak,scope.peaks[1]);
    };
    $('play').click();
    const deadline=performance.now()+215000,reported=new Set();
    try{
      while(s.running && performance.now()<deadline){
        if(!reported.has(sectionName.textContent)){
          reported.add(sectionName.textContent);
          report(sectionName.textContent+' · '+triggered+' 次起音');
        }
        await wait(180);
      }
      assert(!s.running && s.position===0 && !s.playing.length,'播放未自然结束');
      const sorted=wave.slice().sort((a,b)=>a-b);
      report('实时调度 '+triggered+' 次 · 最小预排余量 '+Math.min(...lead).toFixed(1)+' ms · 波形 '+wave.length+
        ' 帧，p95 '+(sorted[Math.floor(.95*sorted.length)]||0).toFixed(2)+' ms');
      assert(triggered===s.owners.size && [...parts].join('|')===s.p.sections.map(x=>label(x.name)).join('|'),'起音计数或段落顺序不符 '+[...parts].join('、'));
      const expected=s.p.tracks.flatMap(t=>t.notes.map(n=>[t.channel,n.midiNote,n.velocity,n.startTime]));
      expected.sort((a,b)=>a[3]-b[3]);
      assert(attacks.every((row,i)=>row.every((v,j)=>v===expected[i][j])),'起音音轨、顺序或力度不符');
      assert(peak>0 && Math.min(...lead)>0,'波形或音频预排余量异常');
      assert(savedDraft && initial===s.snapshot().data,'仅回放写入了工程');
    }finally{
      if(s.running)s.stop();
      watch.disconnect();audio.play=start;scope.read=read;
    }
    return;
  }
  const parentFrame=window.frameElement;
  const size=async w=>{
    parentFrame.style.width=w+'px';await frame();await frame();
    assert(innerWidth===w,'测试窗口宽度 '+innerWidth+' / '+w);
  };
  const clipped=[];
  for(const width of [320,379,390,540,700,701,825,900,901,1000,1171,1279,1280,1320,1321,1410,1411,1440,1451,1500,1800]){
    await size(width);
    const name=$('title'),jump=sectionJump.getClientRects().length;
    if(name.clientWidth<name.scrollWidth-1)clipped.push(width+'px '+name.clientWidth+'/'+name.scrollWidth);
    if(jump)assert(sectionName.clientWidth>=sectionName.scrollWidth-1,width+' 段落名被遮挡');
  }
  assert(!clipped.length,'曲名显示不全 '+clipped.join(' · '));
  await size(1440);
  assert(sectionJump.getClientRects().length,'宽屏段落入口');
  sectionJump.click();
  assert(menu.children.length===14 && sectionJump.ariaExpanded==='true','十四段入口');
  menuItem(label('吉他独奏'));await frame();
  assert(s.position===248 && !s.running && sectionName.textContent===label('吉他独奏'),'独奏定位');
  assert(sectionJump.ariaExpanded==='false' && roll.left<=248 && roll.left+roll.visible>248,'显示播放头');
  $$('#tracks .trackName').find(el=>el.textContent===label('主奏吉他')).click();await frame();
  $('laneMenu').click();menuItem(label('弯音'));await Motion.settled();await frame();
  assert(roll.lane && roll.handles.length>5 && s.current.patch==='0:26','选轨并显示弯音');
  $('play').click();await wait(620);
  assert(s.running && s.beat>248 && s.playing.some(e=>e.t===s.current),'独奏起音');
  sectionJump.click();menuItem(label('独奏高潮'));await wait(180);
  assert(s.running && s.beat>=344 && sectionName.textContent===label('独奏高潮'),'播放中跳段');
  const signal=()=>{
    const x=new Float32Array(1024);
    return audio.scopes.map(node=>{node.getFloatTimeDomainData(x);return x.some(v=>Math.abs(v)>.0001);});
  };
  assert(signal().join()==='false,true','回放分路');
  s.noteOn('qa-live',62,92);await wait(100);
  assert(signal().join()==='true,true','实时弹奏与回放双路');
  s.noteOff('qa-live');$('stop').click();await frame();
  assert(savedDraft && s.snapshot().data===initial && s.position===0,'导航与演奏不改谱');
  // Deterministically cover the brief gap between a paint and the timer
  // that stops the audio transport when the playhead crosses the end.
  s.seek(s.length-.03);s.start();
  const clockBeat=s.clockBeat;
  try{
    s.clockBeat=()=>s.length+.02;
    updateHead();
    assert(sectionName.textContent===label('全奏终曲') && $('position').textContent==='136.04.479','归位前不能闪出第 137 小节');
  }finally{s.clockBeat=clockBeat;s.stop();}
  await frame();
  assert(sectionName.textContent===label('主题') && $('position').textContent==='001.01.000','归位后回到开头');
  report('跳到第 63 小节 · 主奏吉他弯音 · 播放中换段 · 演奏与回放双路');
  // Check that this is an ordinary editable project, including the solo.
  const lead=s.current,phrase=lead.notes.find(n=>n.startTime>=248);
  const v=phrase.velocity,original=s.snapshot().data;
  s.selected.add(phrase);s.setVelocity(-7,true);await frame();
  const edit=Project.parse(JSON.parse(projectData(true)));
  const exported=Midi.read(Midi.write(s.p).buffer,'导出').project;
  for(const score of [edit,exported]){
    const tr=score.tracks.find(t=>t.channel===lead.channel);
    assert(tr.notes.find(n=>n.startTime===phrase.startTime).velocity===v-7,'独奏力度编辑回读');
    const bends=t=>JSON.stringify(t.events.filter(e=>e.type==='bend').map(e=>[e.beat,e.value]));
    assert(bends(tr)===bends(lead),'修改力度不影响推弦');
  }
  $('undo').click();await frame();
  assert(s.snapshot().data===original,'撤销还原整曲');
  report('独奏首音力度修改与撤销 · JSON 与 MIDI 保留原有弯音');
  await size(390);
  assert(!sectionJump.getClientRects().length,'小屏入口收起');
  $('project').click();menuItem(label('跳到段落…'));menuItem(label('全奏终曲'));await frame();
  assert(s.position===504 && sectionName.textContent===label('全奏终曲'),'小屏跳段');
  await size(1280);testView('clips');await Motion.settled();await frame();
  assert(Arrangement.visible(),'片段视图');
  sectionJump.click();menuItem(label('小调间奏'));await frame();
  assert(s.position===136 && !$('clipHead').hidden,'片段视图跳段');
  s.setRange(136,248);await frame();
  sectionJump.click();menuItem(label('吉他独奏'));await frame();
  assert(!s.loop && s.position===248 && s.p.range.start===136 && s.p.range.end===248,'区间外跳转保留原范围');
  s.setRange(null);await frame();
  testView('roll');await frame();
  const data=JSON.parse(projectData(true));
  assert(Project.parse(data).tracks.every(t=>t.fontId==='builtin'),'保存内置库信息');
  const copy=Midi.read(Midi.write(s.p).buffer,'MIDI').project;
  loadProject(copy);await frame();
  // Reopened file markers are literal user data, even in the English UI.
  assert(sectionName.textContent==='主题' && copy.key==='Bb','段落与调性回读');
  sectionJump.click();menuItem('吉他独奏');await frame();
  assert(s.beat===248,'MIDI 段落跳转');
  report('小屏菜单、片段视图、JSON 音色映射与 MIDI 段落回读');
  const storage=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  $('new').click();await frame();
  assert(s.current.notes.length===0 && sectionJump.hidden,'空白工程');
  s.p.title='应保留的草稿';s.current.notes.push({midiNote:66,startTime:0,endTime:1,velocity:79});s.commit();
  storeDraft();const draft=getDraft();
  await Catalog.load('ferry');await frame();
  assert(s.p.title==='末班渡轮' && s.owners.size>1000,'原创曲');
  await Catalog.load('rhythm');await frame();await wait(610);
  assert(s.p.title==='I Got Rhythm' && savedDraft && draft===getDraft(),'浏览示范不写草稿');
  $('project').click();menuItem(label('打开本地草稿'));await wait(70);
  assert(s.p.title==='应保留的草稿' && s.owners.size===1 && s.current.notes[0].velocity===79,'草稿优先');
  report('空白工程与两首乐队曲 · 未编辑的示范工程不覆盖已有草稿');
};
