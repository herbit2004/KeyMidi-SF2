'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const assert=(v,m)=>{if(!v)throw Error(m);};
  const drafts=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    setItem:(key,value)=>drafts.set(key,value),getItem:key=>drafts.get(key)||null,removeItem:key=>drafts.delete(key)
  }});
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;audio.limiter.connect(silent).connect(ctx.destination);
  const p=Project.create();
  p.tracks=[Project.track('0:16',0,{notes:[{startTime:0,endTime:8,midiNote:60,velocity:85}]})];
  loadProject(p);await frame();
  const menuItem=zh=>{
    const label=I18n.t(zh);
    const item=$$('#menu button').find(b=>b.getAttribute('aria-label')===label || b.querySelector('span')?.textContent===label);
    assert(item && !item.disabled && !menu.hidden,'入口 '+label);
    item.click();
  };
  const lane=async name=>{
    $('laneMenu').click();
    assert($('laneMenu').getAttribute('aria-expanded')==='true','曲线菜单状态');
    menuItem(name);await Motion.settled();await frame();
    assert(roll.lane && !$('curveDot').hidden && $('laneMenu').getAttribute('aria-expanded')==='false','展开 '+name);
  };
  const ramp=async (from,to,a,b,shape)=>{
    const before=s.undoList.length;
    $('laneMenu').click();menuItem('精确渐变…');
    const form=$('ask'),f=form.elements;
    for(const [key,value] of Object.entries({from,to,a,b,shape}))f[key].value=value;
    f.to.dispatchEvent(new Event('input'));
    assert(form.checkValidity(),'渐变输入');
    form.requestSubmit();await frame();
    assert(!dialog.open && s.undoList.length===before+1,'单次提交');
  };
  await lane('弯音');await ramp(1,2,0,8191,'smooth');
  await ramp(3,4,8191,0,'linear');
  assert(s.current.events.length===34 && roll.handles.length===34,'弯音事件');
  s.seek(2.5);await frame();
  assert($('laneReading').textContent==='+8191','弯音播放头');
  const tip={x:roll.x(2),y:roll.h-roll.laneHeight+9,beat:2,pitch:2};
  Lanes.hover(roll,tip);
  assert($('hint').textContent.includes(I18n.t('+2 半音')) && roll.hotPitch==null,'半音读数或错误的琴键联动');
  const original=s.snapshot().data;
  $('laneMenu').click();menuItem('弯音回正');await frame();
  assert(s.current.events.some(e=>e.beat===2.5 && e.value===0),'弯音回正');
  s.history();await frame();
  assert(s.snapshot().data===original,'回正撤销');
  await lane('CC 7 音量');await ramp(4,7,127,0,'linear');
  assert(roll.handles.length===49 && s.current.events.length===83,'音量与弯音独立');
  s.seek(5.5);await frame();
  assert($('laneReading').textContent==='64','音量播放头 '+$('laneReading').textContent);
  $('velocity').click();await Motion.settled();
  assert(!roll.lane && $('curveDot').hidden && $('laneReading').hidden,'随动标记未隐藏');
  $('velocity').click();await Motion.settled();
  assert(roll.lane && !$('curveDot').hidden && $('laneName').textContent===I18n.t('音量'),'恢复原曲线');
  const before=s.snapshot().data;
  const raw=JSON.parse(projectData(true)),again=Project.parse(raw);
  const curves=p=>p.tracks.flatMap(t=>t.events).filter(e=>e.type==='bend' || e.type==='cc' && e.number===7)
    .map(e=>[e.type,e.beat,e.value]);
  const check=JSON.stringify(curves(s.p));
  assert(check===JSON.stringify(curves(again)),'JSON 回读');
  for(const format of [0,1]){
    const q=Midi.read(Midi.write(again,format).buffer,'probe').project;
    assert(check===JSON.stringify(curves(q)),'MIDI 格式 '+format+' 回读 '+curves(q).length);
  }
  report('曲线菜单、精确渐变、弯音回正、撤销、随动数值、JSON 与 MIDI 0 / 1 共 83 条消息核对一致');
  const plan=Bounce.plan(s,{bits:24,tail:0,fx:false});
  const result=await Bounce.run(plan);
  const temp=new OfflineAudioContext(2,1,44100);
  const wave=(await temp.decodeAudioData(await result.blob.arrayBuffer())).getChannelData(0);
  function sample(t){
    const from=Math.round(44100*t);
    let best=Infinity,lag,energy=0;
    for(let i=0;i<7000;i++)energy+=wave[from+i]**2;
    for(let k=138;k<182;k++){
      let d=0;
      for(let i=0;i<7000;i++)d+=(wave[from+i+k]-wave[from+i])**2;
      if(d<best){best=d;lag=k;}
    }
    return [+(44100/lag).toFixed(2),+Math.sqrt(energy/7000).toFixed(6)];
  }
  const sig=[.25,1.19,2.08,2.75,3.64].map(sample);
  report('TimGM6mb 0:16 · WAV 估算频率 '+sig.slice(0,3).map(row=>row[0]).join(' → ')+' Hz · 渐弱 RMS '+sig.slice(2).map(row=>row[1]).join(' → '));
  assert(sig[0][1]>.01 && sig[1][0]>sig[0][0]*1.09 && Math.abs(sig[0][0]-sig[2][0])<5,'合成弯音');
  assert(sig[2][1]>.01 && sig[3][1]>0 && sig[3][1]<sig[2][1]*.6 && sig[4][1]<.00005,'CC7 渐弱');
  assert(s.snapshot().data===before,'渲染改动工程');
  const c=roll.canvas;c.setPointerCapture=()=>{};
  const at=(b,f)=>{const r=c.getBoundingClientRect();return {clientX:r.left+roll.x(b),clientY:r.bottom-8-(roll.laneHeight-17)*f};};
  function drag(a,b){
    for(const [event,point] of [['down',a],['move',b],['up',b]]){
      c.dispatchEvent(new PointerEvent('pointer'+event,{...point,bubbles:true,pointerId:9,altKey:true}));
    }
  }
  s.snap=false;
  drag(at(.11,.17),at(1.9,.83));await frame();
  assert(s.current.events.length>101,'音量拖画');
  const after=s.current.events.length;await lane('弯音');
  drag(at(5.9,.75),at(4.18,.5));await frame();
  assert(s.current.events.length>after+16,'反向弯音拖画');
  s.history();s.history();await frame();
  assert(s.snapshot().data===before,'连续曲线撤销');
  await lane('CC 7 音量');
  await ramp(4,7,67,100,'fast');
  assert(s.current.events.filter(e=>e.type==='bend').length===34 && s.current.events.at(-1).value===100,'只替换音量');
  s.history();await frame();assert(s.snapshot().data===before,'替换可恢复');
  s.seek(1.5);
  try{
    s.start();await wait(220);
    assert(s.playing.length===1 && s.playing[0].n.midiNote===60,'跨长音定位');
    s.seek(5);await wait(180);
    const reading=+$('laneReading').textContent;
    assert(s.playing.length===1 && reading<86 && reading>20,'回放追踪音量 '+reading);
  }finally{s.stop();}
  testView('clips');await Motion.settled();
  Lanes.list();$$('[data-go]')[0].click();await Motion.settled();await frame();
  assert(!Arrangement.visible() && roll.lane && $('laneName').textContent===I18n.t('弯音'),'列表定位回到卷帘');
  report('正反向拖画、局部替换、撤销、长音中途定位、音量随动与跨视图编辑');
  await lane('速度');
  $('laneMenu').click();
  assert($$('#menu [aria-label="'+I18n.t('速度')+'"]').length===1 && $$('#menu [aria-checked="true"]').length===1,'速度入口只出现一次');
  menuItem('拍号');await Motion.settled();
  assert($('laneReading').textContent==='4/4','初始拍号 '+$('laneReading').textContent);
  s.p.meters.push({beat:3,beatsPerMeasure:6,denominator:8});s.commit();
  s.seek(3.5);await frame();
  assert($('laneReading').textContent==='6/8','变拍后读数 '+$('laneReading').textContent);
  const exercise=await (await fetch('docs/examples/KeyMidi-Curves.json')).json();
  loadProject(Project.parse(exercise));await frame();
  assert(curves(s.p).length===84 && JSON.stringify(curves(s.p).slice(0,-1))===check,'随附工程的弯音和音量');
  await lane('CC 7 音量');s.seek(8);await frame();
  assert($('laneReading').textContent==='127','示例末尾音量恢复');
  const shared=Project.create(),track=shared.tracks[0];
  track.channel=0;
  track.events=[{type:'bend',value:4096,beat:1},{type:'cc',number:121,value:0,beat:2}];
  shared.tracks.push(Project.track('0:4',1,{channel:0,events:[{type:'cc',number:23,value:70,beat:3},{type:'cc',number:23,value:55,beat:4}]}));
  loadProject(shared);await frame();await lane('弯音');
  s.seek(2.25);await frame();
  assert($('laneReading').textContent==='0' && roll.handles.length===1,'控制器复位与实际弯音一致');
  await lane('CC 23');
  assert(roll.handles.length===2,'其他已用控制器直接选择');
  await ramp(2,3,0,127,'slow');
  // A new sample belongs to the selected part. Replacing a point on an
  // existing tick must preserve its original MTrk and controller order.
  const expected=[[2,0],...Array.from({length:15},(_,i)=>[2+(i+2)/16,Math.round(127*((i+2)/16)**2)]),[4,55]];
  const samples=p=>p.tracks.flatMap(t=>t.events.filter(e=>e.type==='cc'&&e.number===23))
    .sort((a,b)=>a.beat-b.beat).map(e=>[e.beat,e.value]);
  const check23=(p,what)=>assert(JSON.stringify(samples(p))===JSON.stringify(expected),what+' · '+JSON.stringify(samples(p)));
  const other=shared.tracks[1].events;
  assert(track.events[0].type==='bend' && track.events[0].value===4096 && track.events[1].number===121 &&
    track.events[1].beat===2 && other.length===2 && other[0].beat===3 && other[0].value===127 &&
    other[1].beat===4 && other[1].value===55,'共用通道保留原有点的来源与覆盖范围外的值');
  check23(shared,'共用通道渐变值');
  // The fixture has two conflicting static programs on channel one.
  // Preserve the guard and align just the patches in a separate export copy.
  const exported=Project.parse(JSON.parse(projectData(true)));
  let conflict=false;
  try{Midi.write(exported);}catch(err){conflict=/通道有多个音色/.test(err.message);}
  assert(conflict,'同一通道同时指定两个固定音色必须提醒');
  for(const key of ['patch','instrument'])exported.tracks[1][key]=exported.tracks[0][key];
  for(const format of [0,1])check23(Midi.read(Midi.write(exported,format).buffer,'CC 23').project,'CC23 SMF '+format);
  report('速度与拍号、84 条事件示例、复位事件、共享通道与自定义 CC');
};
