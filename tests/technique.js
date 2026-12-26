'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const host=window.frameElement;
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  const set=(id,v)=>{
    const el=$(id);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const open=async name=>{
    $('editNotes').click();
    const item=$$('#menu button').find(b=>b.textContent.startsWith(I18n.t(name)));
    assert(item&&!item.disabled,'菜单项 '+name);item.click();await paint();
    assert(dialog.open,'打开 '+name);
  };
  const size=async()=>{
    for(const [w,h] of [[320,680],[390,844],[844,390],[1280,840]]){
      host.style.width=w+'px';host.style.height=h+'px';await paint();
      const fields=dialog.classList.contains('techDialog')?[dialog,$('techBody'),$('techFoot')]:[dialog,$('stepAdvanced')];
      for(const el of fields)assert(el.scrollWidth<=el.clientWidth+2,w+' 水平溢出 '+el.id+' '+el.scrollWidth+'/'+el.clientWidth);
      if($('techApply')){
        const r=$('techApply').getBoundingClientRect();
        assert(r.bottom<=innerHeight&&r.right<=innerWidth&&r.left>0,w+' 确认按钮位置 '+[r.left,r.top,r.right,r.bottom]);
      }
    }
  };
  const p=Project.create(),note=(midiNote,startTime,len=1)=>({midiNote,startTime,endTime:startTime+len,velocity:82});
  p.tracks=[Project.track('0:25',0,{channel:2,notes:[note(60,0),note(64,1)]}),
    Project.track('0:25',1,{channel:2,notes:[note(67,.5)]}),Project.track('128:0',2)];
  loadProject(p);await paint();
  s.selected=new Set([s.current.notes[0]]);s.change('selection');
  const raw=s.snapshot().data;
  await open('乐器演奏法…');set('techMode','slide');
  assert($('techCaution').classList.contains('risk')&&$('techSupport').textContent.includes('MIDI'),'共用通道与标准 MIDI 提示');
  assert($('techScope').value==='selected','默认选区');
  $('techListen').click();await wait(80);
  assert(audio.voices.size&&s.snapshot().data===raw,'弯音试听独立');
  $('techCancel').click();await paint();assert(s.snapshot().data===raw,'取消不写');
  await open('乐器演奏法…');set('techMode','pizz');
  assert($('techSupport').textContent.includes('Pizzicato'),'使用真实拨弦预设');
  set('techMode','custom');set('artcc',11);set('artmod',69);set('artbend',320);set('artprogram','0:45');set('techName','Soft bow');
  await size();
  $('techApply').click();await paint();
  assert(!dialog.open&&s.p.articulations?.[0].name==='Soft bow','自定义预设保存');
  const events=s.current.events;
  assert(events.some(e=>e.type==='bend'&&e.value)&&events.some(e=>e.number===1&&e.value===69)&&
    events.some(e=>e.number===11)&&events.some(e=>e.type==='program'&&e.value===45),'弯音调制、CC 与音色切换');
  assert(s.automation.lanes.get(s.current).at(1).program===25,'音色恢复');
  const project=Project.parse(JSON.parse(Project.json(s.p)));
  assert(project.articulations.length===1&&project.tracks[0].events.length===events.length,'预设 JSON');
  await open('乐器演奏法…');set('techMode','custom');set('techPreset','0');
  assert($('artprogram').value==='0:45'&&$('artbend').value==='320','预设恢复');
  $('close').click();await paint();$('undo').click();await paint();assert(s.snapshot().data===raw,'一键撤销');
  await open('乐器演奏法…');set('techMode','mordent');$('techApply').click();await paint();
  assert(s.current.notes.length===6&&s.p.tracks[1].notes.length===1,'波音只写入目标轨');
  $('undo').click();await paint();
  report('真实 SF2 与 MIDI 近似 · 通道共用提示 · 本地试听 · 预设保存恢复 · 原轨保护');
  await open('力度响应…');set('velocityScope','instrument');set('velocityPreset','light');set('velocityTest',64);
  assert($('velocityPair').textContent==='64 → 93','曲线读数');
  const canvas=$('velocityPlot'),r=canvas.getBoundingClientRect();
  const point=(type,ratio)=>canvas.dispatchEvent(new PointerEvent('pointer'+type,{pointerId:5,pointerType:'touch',button:0,
    clientX:r.left+r.width*.5,clientY:r.top+r.height*ratio,bubbles:true}));
  point('down',.42);point('move',.34);point('up',.34);
  assert($('velocityPreset').value==='custom'&&+$('velocityPoint2').value!==93,'触控拖动曲线');
  set('velocityPreset','light');await size();$('techApply').click();await paint();
  assert(s.inputVelocity(s.p.tracks[1],64)===93&&s.current.notes[0].velocity===82,'同音色共用，旧音符不重复映射');
  s.seek(2);s.start(true);await wait(60);s.noteOn('velocity-test',64,64);
  assert(s.live.get('velocity-test')?.velocity===93,'演奏力度映射');
  await wait(60);s.noteOff('velocity-test');s.stop(false);await paint();
  assert(s.current.notes.at(-1).velocity===93,'录音力度只映射一次');
  report('自定响应点 · 跨轨音色响应 · 实际演奏录制 · 四种视口');
  s.choose(2);s.seek(0);await paint();await open('鼓组步进…');
  const step=(key,n)=>document.querySelector('.stepCell[data-pitch="'+key+'"][data-step="'+n+'"]');
  $('stepExpand').click();set('strokeKind','flam');set('strokeVelocity',100);step(38,0).click();
  set('strokeKind','six');set('strokeAlternate',32);step(42,1).click();
  set('strokeKind','triplet');set('strokeProb',0);step(36,2).click();
  assert(step(36,2).classList.contains('skipped')&&step(42,1).dataset.stroke==='×6','概率静音与六连音');
  assert(!s.current.notes.length,'仅写入临时缓冲');
  await size();$('stepPlay').click();await wait(90);$('stepPlay').click();
  $('stepSave').click();await paint();
  assert(s.current.notes.length===9&&s.current.notes.filter(n=>n.muted).length===1,'Flam + 六连 + 跳过');
  const active=s.current.notes.filter(n=>n.midiNote===42);
  assert(active[0].velocity===100&&active[1].velocity===68,'轻重交替');
  const saved=Project.parse(JSON.parse(Project.json(s.p)));
  assert(saved.tracks[2].notes.at(-1).stroke.prob===0,'高级步进参数保留');
  await open('鼓组步进…');$('stepExpand').click();step(36,2).click();
  assert($('strokeKind').value==='triplet'&&$('strokeProb').value==='0','读取已有步进');
  set('strokeProb',100);$('strokeUpdate').click();$('stepSave').click();await paint();
  assert(s.current.notes.filter(n=>n.midiNote===36&&!n.muted).length===3,'更新三连音');
  const out=Midi.read(Midi.write(s.p).buffer,'QA').project;
  assert(out.tracks.find(t=>t.patch==='128:0')?.notes.length===11,'导出实际鼓点');
  $('language').click();await paint();await open('鼓组步进…');$('stepExpand').click();await paint();
  if(I18n.lang==='en')assert(!/[\u3400-\u9fff]/.test($('stepAdvanced').innerText),'英文高级步进');
  $('stepCancel').click();await paint();
  report('高级步进 · 交替力度 · 概率保留可编辑 · 循环试听与写入 · JSON 和 MIDI');
};
