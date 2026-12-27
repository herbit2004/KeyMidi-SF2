'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const context=audio.start();await context.resume();audio.limiter.disconnect();
  const quiet=context.createGain();quiet.gain.value=0;audio.limiter.connect(quiet).connect(context.destination);
  function fixture(ch,msb,lsb,pc,key){
    const row=[0,176|ch,0,msb,0,176|ch,32,lsb,0,192|ch,pc,0,144|ch,key,88,48,128|ch,key,0,0,255,47,0];
    return Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,row.length,...row]);
  }
  async function compare(id,patch){
    // Render a reference with the same project, controls, timing and TimGM
    // samples. Only the resolver is replaced with an explicit expected key.
    const plan=Bounce.plan(s,{rate:44100,tail:.2,fx:false,normalize:false}),job=plan.jobs[0];
    const out=await Bounce.render(plan,job,()=>{});
    const ref=await Bounce.render({...plan,session:{resolve:()=>patch}},job,()=>{});
    assert(!out.silent&&!ref.silent&&out.buffer.length===ref.buffer.length,id+' 分区或长度');
    let peak=0,err=0;
    for(let i=0;i<2;i++){
      const a=out.buffer.getChannelData(i),b=ref.buffer.getChannelData(i);
      for(let j=0;j<a.length;j++){
        peak=Math.max(peak,Math.abs(a[j]));err=Math.max(err,Math.abs(a[j]-b[j]));
      }
    }
    assert(peak>1e-5&&err<1e-5,id+' PCM peak '+peak+' / err '+err);
    report(id+' · '+patch+' · '+out.buffer.length+' frames · peak '+peak.toFixed(4)+' · Δ '+err.toExponential(2));
  }
  const cases=[
    ['GM2 Room',10,120,0,8,36,'128:8',true],
    ['GM2 Violin',9,121,0,40,60,'0:40',false],
    ['XG Standard',10,127,0,0,36,'128:0',true],
    ['XG SFX',10,126,0,1,36,'0:124',true],
    ['GS CH10',9,1,9,8,36,'128:8',true],
    ['GS Violin',0,1,0,40,60,'0:40',false]
  ];
  for(const [id,ch,msb,lsb,pc,key,patch,kit] of cases){
    const bytes=fixture(ch,msb,lsb,pc,key);
    await importFile(new File([bytes],id+'.mid',{type:'audio/midi'}));await paint();
    assert(!dialog.open&&s.p.tracks.length===1,id+' 导入');
    const t=s.current,n=t.notes[0],onset=s.keyPreset(t,key,n);
    assert(onset.program===patch&&onset.bank===audio.builtin,id+' 键盘预览 '+onset.program);
    const original=audio.play,calls=[];
    try{
      audio.play=function(...v){calls.push(v[8]);return original.apply(this,v);};
      s.preview(t,n,.07);s.noteOn('qa',key,88,t);s.noteOff('qa');
    }finally{audio.play=original;}
    assert(calls.join('/')===patch+'/'+patch,id+' 试听 '+calls.join('/'));
    const q=Project.parse(JSON.parse(projectData()));
    assert(!q.tracks[0].fontId&&Midi.write(q,0).join()===bytes.join(),id+' 保存或 MIDI 改号');
    MidiReview.open();
    for(let i=0;i<100&&!$('midiReview')?.dataset.ready;i++)await frame();
    assert($('midiReview')?.dataset.ready,id+' 检查未完成');
    assert($('miMapping').textContent.includes('1 / 1'),id+' 采样检查 '+$('miMapping').textContent);
    assert($('miRows').textContent.includes(patch),id+' 代奏标记 '+$('miRows').textContent);
    $('miClose').click();await paint();
    MidiRegions.exportDialog();await paint();
    const row=$('smfParts').rows[0],cells=row?.cells;
    assert(cells&&cells[1].textContent===(ch+1)+(kit?(I18n.lang==='en'?' Dr':' 鼓'):'')&&
      cells[2].textContent===msb+' / '+lsb&&cells[3].textContent===String(pc),
      id+' 导出检查 '+row?.textContent+' '+$('smfStatus')?.textContent);
    $('smfCancel').click();await paint();
    if(id==='XG SFX'){
      Drums.open();await paint();
      assert($$('#drumGrid .rowSound').some(b=>b.title.includes('Telephone')),'XG 键名');
      $('stepCancel').click();await paint();
    }
    await compare(id,patch);
  }
  library('change');await paint();
  const find=key=>{$('query').value=key;$('query').dispatchEvent(new Event('input'));return $('presets').querySelector('.preset');};
  assert(find('0:40')?.classList.contains('chosen'),'应选中实际小提琴预设');
  const brush=find('128:40');
  assert(brush&&!brush.classList.contains('chosen'),'不应误选刷鼓');
  brush.querySelector('.pick').click();await paint();
  assert(s.current.fontId==='builtin'&&!s.current.events.length&&s.current.channel==null,'更换鼓组未解除旧通道');
  $('undo').click();await paint();
  assert(s.keyPreset(s.current,60).program==='0:40'&&s.current.channel===0,'撤销未恢复小提琴');
  report('导入、检查、实键、鼓步进、原编号、换音色及撤销通过');
};
