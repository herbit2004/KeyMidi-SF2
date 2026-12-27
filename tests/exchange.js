'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const frame=()=>new Promise(requestAnimationFrame);
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();
  const menuItem=name=>{
    const b=$$('#menu button').find(el=>el.textContent.includes(I18n.t(name)));
    assert(!menu.hidden && b && !b.disabled,'找不到 '+name);
    b.click();
  };
  const p=Project.create(),t=p.tracks[0];
  t.channel=2;t.patch='133:26';t.instrument='sf2:133:26';
  t.notes=[{midiNote:64,startTime:0,endTime:2,velocity:87}];
  t.events=[{type:'bend',beat:.25,value:520}];
  const b=Midi.write(p);
  await importFile(new File([b],'转录.mid'));await frame();
  assert(s.current.patch==='133:26' && monitorPatch(s.current.patch)==='0:26','临时代奏');
  assert($('patchNo').textContent.includes(I18n.t('GM 代奏')) && !!patchFor(s.current.patch),'代奏提示');
  s.noteOn('check',64);
  assert(s.live.size===1,'代奏没有触发音符');s.noteOff('check');
  const raw=JSON.parse(projectData());
  assert(!raw.tracks[0].fontId && raw.tracks[0].midiSource!=null,'临时音色不能覆盖原库');
  await LocalProjects.openRaw(raw);
  const original=s.current.events.map(e=>e.value);
  assert(s.resolve(s.current,s.automation.lanes.get(s.current).at(0))==='0:26','回开后代奏');
  $('laneMenu').click();menuItem('弯音');$('laneMenu').click();menuItem('弯音范围');
  $('ask').elements.span.value='12.25';$('ask').requestSubmit();await frame();
  const current=()=>s.automation.lanes.get(s.current).at(.5);
  assert(current().range===12.25 && current().bend===520,'RPN 范围与弯音');
  const total=s.current.events.length;
  $('laneMenu').click();menuItem('弯音范围');$('ask').elements.span.value='7';
  $('ask').requestSubmit();await frame();
  assert(current().range===7 && total===s.current.events.length,'重复调节范围累积事件');
  $('undo').click();await frame();assert(current().range===12.25,'撤销范围');
  $('undo').click();await frame();assert(s.current.events.map(e=>e.value).join()===original.join(),'组撤销');
  $('redo').click();await frame();
  report('Bank 133 缺少变体时以 0:26 代奏 · 保留原号 · 12.25 半音 · 重设和分组撤销');
  s.current.transpose=-2;s.current.level=.25;s.commit();await frame();
  const before=s.snapshot().data;
  $('project').click();menuItem('MIDI 导出设置…');
  for(const w of [1440,820,700,420,360]){
    window.frameElement.style.width=w+'px';await frame();await frame();
    assert(dialog.scrollWidth<=dialog.clientWidth+1 && dialog.getBoundingClientRect().right<=w+1,'窗口溢出 '+w);
  }
  const parts=$('smfParts');
  assert(parts.rows[0].cells[2].innerText==='1 / 5' && parts.rows[0].cells[3].innerText==='26','Bank 和编号');
  const change=(id,v)=>{$(id).value=v;$(id).dispatchEvent(new Event('change',{bubbles:true}));};
  change('smfBase','1');assert(parts.rows[0].cells[3].innerText==='27','显示编号');
  change('smfMix','mix');change('smfType','0');
  const proto=HTMLAnchorElement.prototype,click=proto.click;
  let url;
  try{proto.click=function(){url=this.href;};$('smfSave').click();}
  finally{proto.click=click;}
  assert(url?.startsWith('blob:') && !dialog.open,'未生成文件');
  const buf=await (await fetch(url)).arrayBuffer();URL.revokeObjectURL(url);
  const out=Midi.read(buf).project;
  const lane=Project.events.compile(out).lanes.get(out.tracks[0]);
  assert(new Uint8Array(buf)[9]===0 && out.tracks[0].patch==='133:26' &&
    out.tracks[0].notes[0].midiNote===62 && lane.at(.5).range===12.25 && lane.at(.5).cc[7]===64,'混音 MIDI 导出不符');
  assert(before===s.snapshot().data,'导出改写了工程');
  report('5 种宽度 · 编号双显 · 合轨导出 · 原 Bank、RPN、移调、CC7 · 原工程未修改');
};
