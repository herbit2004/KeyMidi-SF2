'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const check=(ok,label)=>{if(!ok)throw Error(label);};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const choose=(id,value)=>{
    const el=$(id);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const click=id=>{check($(id)&&!$(id).disabled,'Missing control '+id);$(id).click();};
  const ctx=audio.start();await ctx.resume();
  const mute=ctx.createGain();mute.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(mute).connect(ctx.destination);
  const p=Project.create();p.tracks[0].channel=3;loadProject(p);await frame();
  const before=s.snapshot().data,log=[];
  const input={id:'sim-in',state:'connected',name:'MIDI In'};
  const output=id=>({id,name:id+' long virtual output port used only for an isolated panel test',state:'connected',
    send:d=>log.push([id,...d]),clear(){}});
  const send=(...d)=>input.onmidimessage({target:input,data:Uint8Array.from(d)});
  const host=parent.document.getElementById('subject'),prior=host.style.width;
  check(!midiAccess&&!s.output,'Unrequested port connection');
  midiAccess={inputs:new Map([[input.id,input]]),outputs:new Map(['A','B'].map(id=>[id,output(id)]))};
  midiInputs();
  try{
    devicePanel();await frame();
    const notes=$('midiThru'),controls=$('midiThruControls');
    check(!notes.checked&&controls.disabled&&!controls.checked,'Defaults');
    const label=controls.closest('label');
    check(label.textContent.trim()===(I18n.lang==='en'?'Also send live controls':'同时透传演奏控制'),'Control label');
    check(controls.getAttribute('aria-describedby')==='midiThruHelp'&&$('midiThruHelp').textContent.trim(),'Description');
    if(I18n.lang==='en')check(!/[\u3400-\u9fff]/.test($('midiThruHelp').textContent),'Description locale');
    for(const width of [360,1280]){
      host.style.width=width+'px';await frame();
      check(label.clientHeight>=32&&dialog.scrollWidth<=dialog.clientWidth+1,'Panel overflow '+width);
    }
    click('midiThru');check(controls.disabled,'No physical output');
    choose('outputDevice','A');check(!controls.disabled&&!controls.checked,'Output selection');
    controls.focus();check(document.activeElement===controls,'Keyboard focus');
    send(224,0,90);check(!log.length,'Opt-in protection');
    click('midiThruControls');click('doneMidi');await frame();
    report('Live controls · opt-in, keyboard focus, locale and 360/1280 px layout');
    send(176,84,39);send(176,88,41);send(144,60,86);
    send(224,8,77);send(208,71);send(160,60,52);
    send(176,64,127);send(176,88,91);send(128,60,51);
    const packets=log.map(d=>d.slice(1).join(','));
    const on=packets.indexOf('147,60,86'),off=packets.indexOf('131,60,51');
    check(packets[on-2]==='179,84,39'&&packets[on-1]==='179,88,41'&&packets[off-1]==='179,88,91','Prefix adjacency');
    check(s.live.size===1&&s.output.live.size===0&&off>on,'Key-up before local pedal tail');
    check(['227,8,77','211,71','163,60,52','179,64,127'].every(d=>packets.includes(d)),'Expression address');
    send(176,64,0);check(!s.live.size&&log.filter(x=>x[1]===131).length===1,'No second release');
    report('Simulated channel 4 · pressure, pitch, CC84/88 and independent pedal release');
    send(176,74,88);send(176,74,44);devicePanel();click('midiThruControls');
    const n=log.length;await wait(35);
    check(log.length===n&&log.some(d=>d.join()==='A,227,0,64')&&log.some(d=>d.join()==='A,179,74,64'),'Cleanup and throttle cancellation');
    click('midiThruControls');send(176,88,71);choose('outputDevice','B');
    check(!$('midiThruControls').checked,'New output inherited enabled controls');
    send(224,7,91);check(!log.some(d=>d[0]==='B'),'Old controls crossed outputs');
    click('midiThruControls');send(144,62,90);
    check(!log.some(d=>d[0]==='B'&&d[2]===88),'Stale prefix');
    click('midiThru');check($('midiThruControls').disabled&&!$('midiThruControls').checked,'Parent switch');
    send(128,62,51);
    check(log.filter(d=>d[0]==='B'&&d[1]===131).length===1,'Active key cleanup');
    check(s.snapshot().data===before,'Settings leaked to project');
    report('Output switch · cancel queued controls, clear pending prefixes, release keys and leave the project unchanged');
  }finally{
    if(dialog.open)dialog.close();
    disconnectMidi();host.style.width=prior;
  }
};
