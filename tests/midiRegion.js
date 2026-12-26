'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const pick=(zh,host='menu')=>{
    const b=$$('#'+host+' button').find(b=>b.textContent.startsWith(I18n.t(zh)));
    assert(b&&!b.disabled,'找不到可用菜单 '+zh);b.click();
  };
  const set=(id,value)=>{
    const el=$(id);el.value=value;
    el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const sizes=async key=>{
    const host=window.frameElement;
    for(const [w,h] of [[320,680],[390,844],[844,390],[1280,840]]){
      host.style.width=w+'px';host.style.height=h+'px';await paint();
      for(const el of [dialog,$(key+'Body'),...dialog.querySelectorAll('.midiTracks,.smfScroll,.midiActions')])
        assert(el.scrollWidth<=el.clientWidth+2,w+' 横向溢出 '+el.id+' '+el.scrollWidth+'/'+el.clientWidth);
      const r=$(key+'Save').getBoundingClientRect();
      assert(r.left>0&&r.bottom<innerHeight&&r.right<=innerWidth,w+' 确认位置 '+[r.left,r.top,r.right,r.bottom]);
    }
  };
  const save=async()=>{
    const proto=HTMLAnchorElement.prototype,click=proto.click;
    let name,uri;
    try{proto.click=function(){uri=this.href;name=this.download;};$('smfSave').click();}
    finally{proto.click=click;}
    assert(uri?.startsWith('blob:')&&!dialog.open,'导出文件 '+$('smfStatus')?.textContent);
    try{return {name,bytes:await (await fetch(uri)).arrayBuffer()};}
    finally{URL.revokeObjectURL(uri);}
  };
  const note=(midiNote,startTime=0,len=1)=>({midiNote,startTime,endTime:startTime+len,velocity:91});
  const src=Project.create(),p=Project.create();
  src.bpm=60;src.title='Merge sample';
  src.tracks=[Project.track('0:40',0,{name:'Bow & wind',channel:1,notes:[note(64,1)],
    events:[{type:'program',beat:0,value:40},{type:'bend',beat:.5,value:1700}]}),
    Project.track('128:0',1,{name:'Kit',channel:9,notes:[note(38,0,.25)]})];
  const file=new File([Midi.write(src)],'Merge & notes.mid',{type:'audio/midi'});
  const track=Project.track('0:4',0,{name:'Local',channel:1,notes:[note(61,0,8)],
    events:[{type:'bend',beat:.5,value:-570},{type:'cc',number:11,beat:.65,value:78}]});
  p.tracks=[track];p.range={start:1,end:3};p.key='D';p.meters=[{beat:4,beatsPerMeasure:3,denominator:4}];
  loadProject(p);s.seek(2);await paint();
  const original=s.snapshot().data;
  let opened=false;
  const input=$('mergeFile'),old=input.click;
  try{input.click=()=>{opened=true;};$('project').click();pick('合并 MIDI…');}
  finally{input.click=old;}
  assert(opened,'工程菜单打开合并文件选择器');
  const data=new DataTransfer();data.items.add(file);
  document.dispatchEvent(new DragEvent('drop',{shiftKey:true,bubbles:true,cancelable:true,dataTransfer:data}));
  for(let i=0;i<60&&!dialog.open;i++)await frame();await paint();
  assert(dialog.open&&$('mergeForm')&&s.p===p&&s.snapshot().data===original,'Shift 拖入只预览');
  assert($$('#mergeTracks input').length===2&&$('mergePosition').value==='cursor','源轨与当前位置');
  set('mergePosition','start');assert($('mergeSpan').textContent.startsWith('1.1'),'工程开头');
  set('mergePosition','end');assert($('mergeSpan').textContent.startsWith('3.2'),'工程末尾');
  $('mergeTempo').click();assert($('mergeMsg').classList.contains('risk'),'采用源速度提示');
  $('mergeAll').click();assert($('mergeSave').disabled,'禁止空选择');
  $('mergeAll').click();await sizes('merge');
  $('mergeCancel').click();await paint();assert(!dialog.open&&s.snapshot().data===original,'取消无改动');
  await MidiRegions.open(file);await paint();
  set('mergePosition','bar');set('mergeBar',3);set('mergeAlign','seconds');
  $$('#mergeTracks input')[1].click();
  assert($('mergeSpan').textContent.startsWith('3.1')&&$('mergePicked').textContent==='1 / 2','变拍与选轨预览');
  assert(document.querySelector('#mergeTracks b').classList.contains('changed'),'提示通道改派');
  await sizes('merge');$('mergeSave').click();await paint();
  assert(!dialog.open&&s.p===p&&p.tracks.length===2&&s.current!==track&&s.active===1,'合并仅新增选轨');
  assert(s.current.notes[0].startTime===9&&s.current.notes[0].endTime===11&&s.beat===7,'第三小节按秒对齐');
  assert(s.current.channel!==1&&s.current.patch==='0:40'&&p.bpm===120&&p.key==='D','通道自动避让与原工程保留');
  assert(s.automation.lanes.get(track).at(10).bend===-570&&s.automation.lanes.get(s.current).at(10).bend===1700,'自动化独立');
  const merged=s.snapshot().data;
  $('undo').click();await paint();assert(s.snapshot().data===original&&s.active===0,'单步撤销');
  $('redo').click();await paint();assert(s.snapshot().data===merged,'重做');
  report('工程菜单和 Shift 拖入 · 选轨 · 起点、末尾、游标、小节 · 秒数对齐 · 通道避让与撤销');
  s.selected=new Set([s.current.notes[0]]);s.change('selection');await paint();
  $('editNotes').click();pick('导出选中音符…');await paint();
  assert(dialog.open&&$('smfScope').value==='notes','从音符工具导出所选');
  set('smfType','0');const selected=await save(),a=Midi.read(selected.bytes).project;
  assert(new Uint8Array(selected.bytes)[9]===0&&a.tracks.length===1&&a.tracks[0].notes[0].startTime===0,'选中音符 MIDI 0');
  assert(Project.events.compile(a).lanes.get(a.tracks[0]).at(0).bend===1700,'截取恢复弯音');
  $('take').click();pick('导出循环区间…');await paint();
  assert($('smfScope').value==='loop','循环菜单');
  const loop=await save(),b=Midi.read(loop.bytes).project;
  assert(b.key==='D'&&b.tracks.length===1&&b.tracks[0].notes[0].endTime===2&&Project.events.compile(b).lanes.get(b.tracks[0]).at(0).cc[11]===78,'循环边界');
  $('clipView').click();await Motion.settled();await paint();
  $('clipMore').click();pick('导出选中片段…');await paint();assert($('smfScope').value==='clips','片段菜单');
  const clips=await save(),c=Midi.read(clips.bytes).project;
  assert(c.tracks.length===1&&c.tracks[0].notes[0].midiNote===64,'片段只导出所选轨');
  $('clipView').click();await Motion.settled();await paint();
  report('选中音符、A–B 与片段的 MIDI 0 / 1 数据 · 起拍、力度控制和调号');
  $('save').click();pick('MIDI 导出设置…','quick');await paint();
  set('smfScope','time');set('smfStart',6);set('smfEnd',5);
  assert($('smfSave').disabled,'非法拍位');
  set('smfEnd',9);assert(!$('smfSave').disabled,'指定有效起止拍');
  set('smfScope','current');assert($('smfParts').rows.length===1,'当前轨');
  set('smfScope','tracks');set('smfBase','1');
  $$('#smfTracks input')[0].click();
  assert($('smfParts').rows.length===1&&$('smfParts').rows[0].cells[3].textContent==='41','自选轨 · 1–128 '+$('smfParts').innerText+' / '+$('smfStatus').textContent);
  $('smfAll').click();set('smfType','zip');await sizes('smf');
  const out=await save(),dataView=new DataView(out.bytes),lengths=[];
  let off=0;
  while(dataView.getUint32(off,true)===0x04034b50){
    const size=dataView.getUint32(off+18,true),start=off+30+dataView.getUint16(off+26,true)+dataView.getUint16(off+28,true);
    const part=Midi.read(out.bytes.slice(start,start+size)).project;
    lengths.push(MidiRegion.duration(part));off=start+size;
  }
  assert(out.name.endsWith('.zip')&&lengths.length===2&&lengths.every(n=>n===11),'ZIP 各成员共用起点和总时长 '+lengths);
  assert(s.snapshot().data===merged,'导出不改工程');
  report('当前与自选轨 · 自由拍位范围 · 四种窗口尺寸 · 实读分轨 ZIP · 工程不变');
};
