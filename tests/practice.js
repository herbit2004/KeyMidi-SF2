'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const assert=(ok,label)=>{if(!ok)throw Error(label);};
  const until=async (fn,label,timeout=3200)=>{
    const end=performance.now()+timeout;
    while(!fn() && performance.now()<end)await wait(20);
    assert(fn(),label);
  };
  const click=id=>{const el=$(id);assert(el&&!el.disabled,'Unavailable '+id);el.click();};
  const edit=(id,value,kind='change')=>{const el=$(id);el.value=value;el.dispatchEvent(new Event(kind,{bubbles:true}));};
  const key=(code,up=false)=>document.body.dispatchEvent(new KeyboardEvent(up?'keyup':'keydown',{bubbles:true,code,cancelable:true}));
  const tap=code=>{key(code);key(code,true);};
  const choose=(id,zh)=>{
    click(id);const b=$$('#menu button').find(el=>el.querySelector('span')?.textContent===I18n.t(zh));
    assert(b&&!b.disabled,'Missing '+zh);b.click();
  };
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const gain=ctx.createGain();gain.gain.value=0;audio.limiter.connect(gain).connect(ctx.destination);
  const note=(midiNote,startTime,endTime=startTime+.15)=>({midiNote,startTime,endTime,velocity:83});
  const p=Project.create();p.tracks[0].name='Right hand';p.tracks[0].notes=[note(60,0),note(64,.02),note(62,.6),note(65,2.3)];
  p.tracks.push(Project.track('0:0',1,{name:'Left hand',notes:[note(60,0),note(55,1.4)]}));
  p.tracks.push(Project.track('0:0',2,{name:'Backing',notes:[note(44,.25),note(48,2.5)]}));
  loadProject(p);await frame();
  const rawTracks=JSON.stringify(p.tracks);
  // Local, non-musical test impulses. No external audio request or download.
  async function fixture(name,level){
    const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=buffer.getChannelData(0);
    for(let i=16;i<data.length;i+=997)data[i]=level;
    const {blob}=await AudioFile.wav(buffer,{bits:16,mono:true});
    return new File([blob],name,{type:'audio/wav'});
  }
  const wave=await fixture('test.wav',.25);
  function supply(file){
    const input=$('refFile');
    Object.defineProperty(input,'files',{configurable:true,value:[file]});
    input.dispatchEvent(new Event('change'));
  }
  choose('project','参考音轨…');assert(dialog.open&&$('refPick'),'Reference menu');
  supply(wave);await until(()=>!dialog.open&&!!s.p.reference,'Local WAV import',9000);await frame();
  assert(ReferenceTrack.file()===wave && JSON.stringify(s.p.tracks)===rawTracks,'Attachment preserves original tracks');
  const plot=$('refWave'),c=plot.getContext('2d');
  assert(c.getImageData(0,0,plot.width,plot.height).data.some(v=>v>150),'Waveform rendered');
  click('refSettings');edit('refOffset',.2);edit('refLevel',45,'input');click('refSave');await frame();
  assert(s.p.reference.offset===.2 && s.p.reference.volume===.45,'Offset and level');
  click('refMute');assert(s.p.reference.muted,'Mute');click('refMute');edit('refVolume',50,'input');
  s.seek(0);click('play');await wait(310);
  assert(s.running&&s.reference.sources.size>0,'Reference running');click('play');await frame();
  assert(!s.running&&!s.reference.sources.size&&s.position>0,'Pause and clean up');
  plot.setPointerCapture=()=>{};
  const drag=(a,b,shiftKey=false)=>{
    const box=plot.getBoundingClientRect();
    for(const [kind,at] of [['down',a],['move',b],['up',b]])plot.dispatchEvent(new PointerEvent('pointer'+kind,
      {pointerId:3,button:0,clientX:box.left+box.width*at,clientY:box.top+10,shiftKey,bubbles:true,cancelable:true}));
  };
  drag(.1,.5);assert(Math.abs(s.position-3.2)<.03,'Drag waveform to seek');
  drag(.2,.4,true);assert(s.loop&&s.p.range.end>s.p.range.start,'Shift-drag A–B');s.setRange(null);s.seek(0);
  click('play');await frame();
  plot.dispatchEvent(new KeyboardEvent('keydown',{code:'End',bubbles:true,cancelable:true}));
  await wait(110);
  assert(!s.running&&Math.abs(s.position-s.playbackEnd)<1e-7,'Seeking to reference end rewound');
  click('home');await frame();
  const raw=JSON.parse(projectData(true)),other=await fixture('guide.wav',.1);
  assert(Object.keys(raw.reference).sort().join()==='duration,id,muted,name,offset,size,volume','Metadata-only JSON');
  raw.reference=(await ReferenceTrack.prepare(other)).descriptor;
  loadProject(Project.parse(raw));await frame();assert(!$('refMissing').hidden&&!ReferenceTrack.file(),'Missing on reopen');
  click('refMissing');const input=$('refFile');input.click=()=>{};click('refRelink');supply(wave);
  await until(()=>$('refPanel')?.getAttribute('aria-busy')==='false','Wrong-content rejection',9000);
  assert(!ReferenceTrack.file()&&dialog.open,'Wrong file not linked');
  supply(other);await until(()=>!dialog.open&&!!ReferenceTrack.file(),'Reconnect correct file',9000);await frame();
  assert(ReferenceTrack.file()===other&&!$('refLane').classList.contains('missing'),'Audio relink');
  report('Reference track · local WAV, waveform, alignment, seek, loop, pause, volume, JSON, mismatch and relink');
  const original=s.snapshot().data,oldRate=s.practiceRate??1;
  choose('take','练习模式…');
  document.querySelector('#prHands [data-hand=right]').click();
  assert($$('#prParts input:checked').length===1 && $('prParts').querySelector('input').checked,'Right hand detected');
  document.querySelector('#prHands [data-hand=both]').click();
  $('prParts').children[1].querySelector('input').click();
  edit('prRate',80,'input');edit('prA',0,'input');edit('prB',1,'input');
  if(!$('prRepeat').checked)click('prRepeat');edit('prGain',.05);
  click('prStart');await frame();
  assert(s.running&&s.practice?.waiting && s.practice.score.total===3,'Chord gate and unison');
  assert($$('#practiceNotes b').length===2 && $$('#keyboard .practiceTarget').length===2,'Keyboard targets');
  tap('KeyV');assert(s.practice.wrong===1 && s.practice.waiting,'Wrong note holds playhead');
  tap('KeyZ');assert(s.practice.hits.size===1 && s.practice.waiting,'Partial chord');
  const frozen=s.viewSeek;
  Sections.locate(80);await frame();
  assert(s.practice?.waiting&&s.viewSeek===frozen&&s.practice.hits.size===1&&s.practice.wrong===1,
    'Out-of-range navigation cleared the held chord or score');
  drag(.78,.81);await frame();
  assert(s.practice?.waiting&&s.viewSeek===frozen&&s.practice.hits.size===1,
    'Out-of-range waveform seek affected a held chord');
  assert(!s.setRange(4,8)&&s.practice?.waiting&&s.practice.hits.size===1,'Loop changed in practice');
  Lanes.list('notes');const outside=$$('.eventList [data-go]').at(-1);
  assert(outside.textContent.includes('2.3'),'Missing out-of-range event');
  outside.click();await frame();
  assert(dialog.open&&s.practice?.waiting&&s.practice.hits.size===1,'Event outside exercise changed selection');
  dialog.close();
  tap('KeyC');assert(!s.practice.waiting,'Chord releases gate');
  await until(()=>s.practice.waiting,'Wait at second target');assert(Math.abs(s.beat-.6)<.001,'Frozen time');
  assert(s.reference.sources.size===0&&!s.reference.mediaRunning,'Reference pauses for held gate');
  tap('KeyX');await until(()=>s.practice.round===2,'Repeat first round');
  assert(s.practice.rate===.8,'Error does not speed up');
  tap('KeyZ');tap('KeyC');await until(()=>s.practice.waiting,'Wait at second target again');tap('KeyX');
  await until(()=>s.practice.round===3,'Repeat successful round');assert(Math.abs(s.practice.rate-.85)<.0001,'Automatic acceleration');
  tap('KeyV');click('practiceHard');assert(s.practice.repeat&&s.practice.range.end<=1,'Tricky bar');
  click('performView');await Motion.settled();await frame();
  const stepFlow=code=>$('fallCanvas').dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
  assert(Waterfall.active(),'Practice waterfall');
  stepFlow('End');await frame();
  assert(s.practice?.waiting&&Math.abs(s.beat-.6)<1e-6,'Flow End should land on last prompt');
  stepFlow('Home');await frame();tap('KeyZ');stepFlow('Home');
  assert(s.practice?.waiting&&s.practice.hits.size===1,'No movement should leave a partially held chord alone');
  click('arrangeView');await Motion.settled();click('practiceClose');await frame();
  report('Practice guard · score and chord preserved · flow follows prompt bounds · rewind and reference end');
  assert(!s.practice&&!s.running&&(s.practiceRate??1)===oldRate&&s.snapshot().data===original,'Leave practice without touching project');
  choose('take','练习模式…');document.querySelector('#prMode [data-wait=no]').click();
  if($('prRepeat').checked)click('prRepeat');
  edit('prRate',100,'input');click('prStart');
  await until(()=>s.practice?.done,'In-time completion');assert(!s.running && s.practice.missed===3,'Miss count');
  tap('Escape');assert(!s.practice,'Escape closes practice');
  report('Practice · hands, unisons, chord hold, note tolerance, no drift during waits, repeat, acceleration and restore');
};
