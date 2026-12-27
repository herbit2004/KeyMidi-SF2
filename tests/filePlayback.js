'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const quiet=ctx.createGain();quiet.gain.value=0;audio.limiter.connect(quiet).connect(ctx.destination);
  const packet=(...bytes)=>[0,240,bytes.length+1,...bytes,247];
  const gs=packet(65,16,66,18,64,17,21,1,25);
  const bad=packet(65,16,66,18,64,17,21,1,26);
  const xg=packet(67,16,76,8,9,7,0);
  const init=packet(126,127,9,3);
  const mute=packet(127,127,4,1,0,0),half=packet(127,127,4,1,0,64);
  function file(channel,program,pitch,packets){
    const data=[...packets.flat(),0,192|channel,program,0,144|channel,pitch,68,72,128|channel,pitch,0,0,255,47,0];
    return Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,data.length,...data]);
  }
  const cases=[
    ['GS Kit',0,8,36,[init,gs],'128:8',1],
    ['XG Melody',9,40,60,[init,xg],'0:40',1],
    ['GM Volume',0,40,60,[half],'0:40',(8192/16383)**2],
    ['GM Zero',0,40,60,[mute],'0:40',0],
    ['Bad Checksum',0,8,36,[bad],'0:8',1]
  ];
  for(const [id,ch,pc,key,packets,patch,scale] of cases){
    const bytes=file(ch,pc,key,packets);
    await importFile(new File([bytes],id+'.mid',{type:'audio/midi'}));await paint();
    assert(!dialog.open&&s.p.tracks.length===1,id+' 导入');
    const t=s.current;
    assert(monitorPatch(t.patch,t)===patch&&s.keyPreset(t,key).program===patch,id+' 键盘音色 '+monitorPatch(t.patch,t));
    const q=Project.parse(JSON.parse(projectData()));
    assert(!q.tracks[0].fontId&&Midi.write(q,0).join()===bytes.join(),id+' 保存或 MIDI 改写');
    // Same raw lane, one explicitly selected reference preset. Apply only
    // the expected master scalar to that reference after rendering.
    const plan=Bounce.plan(s,{rate:44100,tail:.25,fx:false,normalize:false}),job=plan.jobs[0];
    const {buffer:out,silent}=await Bounce.render(plan,job,()=>{});
    const {buffer:ref}=await Bounce.render({...plan,playbackLanes:s.automation.lanes,
      session:{resolve:()=>patch}},job,()=>{});
    assert(!silent&&out.length===ref.length,id+' 离线帧数');
    let peak=0,diff=0;
    for(let i=0;i<2;i++){
      const a=out.getChannelData(i),b=ref.getChannelData(i);
      for(let j=0;j<a.length;j++){
        peak=Math.max(peak,Math.abs(b[j]));diff=Math.max(diff,Math.abs(a[j]-scale*b[j]));
      }
    }
    assert(peak>1e-5&&diff<1e-5,id+' PCM '+peak+' / '+diff);
    report(id+' · '+patch+' · '+out.length+' frames · Δ '+diff.toExponential(2));
  }
  // A delayed declaration, a zero-volume command and a bad checksum.
  const later=gs.slice();
  const early=half.slice();early[0]=12;
  const firstZero=mute.slice();firstZero[0]=12;
  const again=mute.slice();again[0]=24;
  const bytes=file(0,8,36,[init,early,firstZero,bad,later,half,again]);
  await importFile(new File([bytes],'Review.mid',{type:'audio/midi'}));await paint();
  MidiReview.open();
  for(let i=0;i<100&&!$('midiReview')?.dataset.ready;i++)await frame();
  const list=$('miRows');
  assert($('midiReview')?.dataset.ready&&list.textContent.includes('SysEx'),list?.textContent||'检查未完成');
  assert(list.textContent.includes(I18n.lang==='en'?'reaches zero':'设为零'),'音量警示 '+list.textContent);
  document.querySelector('#miTabs [data-tab="events"]').click();await paint();
  for(const name of ['init','volume','checksum','role'])assert(
    list.querySelector('[data-event="system-'+name+'"]'),'缺少诊断 '+name);
  assert(list.textContent.includes(I18n.lang==='en'?'Invalid GS checksum':'GS 校验失败'),'本地化 '+list.textContent);
  const volume=list.querySelector('[data-event="system-volume"]');
  assert(volume.textContent.includes(I18n.lang==='en'?'first mute':'首次静音'),'未标出首次静音');
  volume.click();await paint();
  assert(!$('midiReview')&&s.beat===.25,'应定位到第一次静音 '+s.beat);
  MidiReview.open();
  for(let i=0;i<100&&!$('midiReview')?.dataset.ready;i++)await frame();
  document.querySelector('#miTabs [data-tab="events"]').click();await paint();
  $('miRows').querySelector('[data-event="system-role"]').click();await paint();
  assert(!$('midiReview')&&Math.abs(s.beat-.25)<1e-7,'定位到声明 '+s.beat);
  assert(Midi.write(s.p,0).join()===bytes.join(),'检查改变原文件');
  report('双语诊断、同端口定位和原始数据通过');
};
