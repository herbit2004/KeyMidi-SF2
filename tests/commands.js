'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const host=window.frameElement;
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const make=()=> {
    const p=Project.create();
    p.tracks[0].notes=[60,64,67,72].map((midiNote,i)=>({midiNote,startTime:i*0.5,endTime:i*0.5+0.4,velocity:88}));
    loadProject(p);s.selected=new Set([s.current.notes[0]]);s.change('selection');
  };
  make();await paint();const original=s.snapshot().data;
  const errors=[];
  window.addEventListener('error',e=>errors.push(e.message));
  window.addEventListener('unhandledrejection',e=>errors.push(e.reason?.message||String(e.reason)));
  const issue=async id=>{
    CommandPalette.open();await frame();
    const input=$('paletteFind'),item=Shortcuts.list().find(c=>c.id===id);
    assert(item&&item.enabled,'unavailable '+id);
    input.value=item.label;input.dispatchEvent(new Event('input',{bubbles:true}));
    const row=$('paletteList').querySelector('[aria-selected="true"]');
    assert(row&&row.dataset.action===id,'unexpected selection '+id+' vs '+row?.dataset.action);
    row.click();await paint();
  };
  for(const [w,group] of [[390,'midi.current midi.tracks midi.notes midi.time bars events lanes noteLanes filter folder.new groove tempo rate chord.add chord.scan techniques velocity step recover offline'],
      [1280,'practice reference lyrics xml mpe.note midi2.controls midi2 sync staff.note process.human process.dynamics process.ramp process.strum process.arp process.legato process.cleanup process.reverse process.mirror process.scale']]){
    host.style.width=w+'px';host.style.height='840px';await paint();
    for(const name of group.split(' ')){
      await issue('editor.'+name);
      if(name==='step'){
        await Motion.settled();
        assert(RecordTools.steps.enabled&&!$('melodySteps').hidden,'未进入步进');
        await issue('editor.step');await Motion.settled();
        assert(!RecordTools.steps.enabled&&$('melodySteps').hidden,'未退出步进');
        continue;
      }
      assert(dialog.open&&!$('paletteFind')&&$('close'),name+' 没有打开预期面板');
      if(name.startsWith('process.'))assert($('operation')?.value===name.split('.')[1],'operation → '+name);
      $('close').click();await paint();
      assert(!dialog.open&&!s.live.size&&!s.running,name+' 残留');
      assert(original===s.snapshot().data,name+' 项目发生变动');
      assert(!errors.length,name+' '+errors.join(' | '));
    }
    report(w+'px · '+group);
  }
  await issue('ui.clips');await Motion.settled();
  const commands=Shortcuts.list(true);
  for(const id of ['editor.split','editor.noteLanes','editor.process.human','editor.pitch','editor.mute','editor.midi.notes']){
    assert(!commands.find(r=>r.id===id).enabled,'hidden selection '+id);
  }
  await issue('ui.roll');await Motion.settled();
  await issue('editor.new');assert(!s.p.tracks.some(t=>t.notes.length),'blank project');
  report('Clip view selection isolation, new project, no unintended changes');
  // Physical release is one tick after the cut, directly before pedal down.
  const track=[0,144,60,95,143,1,128,60,43,0,176,64,127,142,127,176,64,0,0,255,47,0];
  const smf=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,7,128,77,84,114,107,0,0,0,track.length,...track]);
  await importFile(new File([smf],'Precision.mid',{type:'audio/midi'}));
  await paint();s.selectAll();s.seek(1);await paint();
  const stamp=s.snapshot().data;
  await issue('editor.split');await Motion.settled();
  const check=p=>{
    const notes=p.tracks.flatMap(t=>t.notes),tail=notes[1];
    assert(p.ppq===1920&&notes.length===2&&tail.release===43,'1920 PPQ split');
    assert(notes[0].endTime===1&&tail.startTime===1&&tail.endTime===1921/1920,'Pedal captured previous key');
  };
  check(s.p);
  for(const format of [0,1])check(Midi.read(Midi.write(Midi.exchange(s.p).project,format).buffer,'Reopen').project);
  s.history();await paint();assert(s.snapshot().data===stamp&&!errors.length,'Undo split or editor error');
  report('1920 PPQ · cut one tick before physical release · pedal · SMF 0/1 · undo');
};
