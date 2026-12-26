'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,label)=>{if(!ok)throw Error(label);};
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const click=id=>{const el=$(id);assert(el&&!el.disabled,'Unavailable '+id);el.click();};
  const edit=(id,value,kind='input')=>{const el=$(id);el.value=value;el.dispatchEvent(new Event(kind,{bubbles:true}));};
  const choose=zh=>{
    click('project');const b=$$('#menu button').find(el=>el.querySelector('span')?.textContent===I18n.t(zh));
    assert(b&&!b.disabled,'Missing '+zh);b.click();
  };
  const save=async id=>{
    const proto=HTMLAnchorElement.prototype,previous=proto.click;
    let url;
    try{proto.click=function(){url=this.href;};click(id);}finally{proto.click=previous;}
    assert(url?.startsWith('blob:'),'No local file produced');
    const bytes=await (await fetch(url)).arrayBuffer();URL.revokeObjectURL(url);return new Uint8Array(bytes);
  };
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const gain=ctx.createGain();gain.gain.value=0;audio.limiter.connect(gain).connect(ctx.destination);
  const header=[77,84,104,100,0,0,0,6,0,2,0,2,0xe7,40];
  const track=body=>[77,84,114,107,0,0,0,body.length+4,...body,0,255,47,0];
  const data=new Uint8Array([...header,...track([
    0,255,3,1,65,0,255,81,3,7,161,32,0,240,3,125,1,247,
    0,144,60,91,0x87,0x68,128,60,33]),
    ...track([0,255,3,1,66,0,255,81,3,15,66,64,0,255,5,1,88,
      0,144,68,55,0x81,0x7a,255,5,1,89,0x85,0x6e,128,68,8])]);
  const exact=bytes=>bytes.length===data.length&&bytes.every((x,i)=>x===data[i]);
  const before=s.snapshot().data;
  await importFile(new File([data],'patterns.mid'));await frame();
  assert(dialog.open&&$('sequenceList')?.children.length===2,'Sequence chooser');
  assert(s.snapshot().data===before,'Chooser must not replace the project yet');
  click('sequenceCancel');await frame();
  assert(s.snapshot().data===before,'Cancel import');
  await importFile(new File([data],'patterns.mid'));await frame();
  $('sequenceList').children[1].click();click('sequenceOpen');await frame();
  assert(s.p.bpm===60&&s.current.notes[0].midiNote===68&&s.p.smf.division===0xe728,'Independent sequence with SMPTE division');
  assert(Math.abs(s.current.notes[0].endTime-1)<.0001,'1,000 ticks = 1 s at 25 fps × 40');
  choose('MIDI 导出设置…');
  assert($('smfType').value==='2' && $('smfMix').disabled,'All sequences as type 2');
  assert(exact(await save('smfSave')),'Byte exact original type 2 round trip');
  report('Type 2 selection and cancellation · SMPTE timing and exact download');
  s.seek(0);await frame();
  assert($('lyricNow')?.textContent==='X'&&$('lyricAfter').textContent==='Y','Initial lyric group');
  click('play');await wait(395);await frame();
  assert($('lyricNow').textContent==='Y','Playback follows lyric timestamps');
  click('play');click('lyricPrev');await frame();assert($('lyricNow').textContent==='X','Previous timestamp');
  click('lyricNext');await frame();assert($('lyricNow').textContent==='Y','Next timestamp');
  click('lyricEdit');edit('lyricText','<tag>');edit('lyricTime','00:00.350');click('lyricLate');click('lyricSave');await frame();
  let rows=MidiLyrics.get(s.p);assert(Math.abs(rows[1].beat-.4)<.0001&&MidiLyrics.decode(rows[1])==='<tag>','Timestamp edit');
  click('lyricNew');edit('lyricText','Z');edit('lyricBeat',.65);click('lyricSave');
  assert(MidiLyrics.get(s.p).length===3,'Add lyric');click('lyricDelete');assert(MidiLyrics.get(s.p).length===2,'Delete lyric');
  click('lyricDone');s.seek(.45);await frame();
  assert($('lyricNow').textContent==='<tag>'&&!$('lyricNow').querySelector('tag'),'Lyrics are plain text');
  click('lyricHide');assert(!$('lyricFollow'),'Hide follow strip');
  choose('歌词与时间戳…');click('lyricShow');click('lyricDone');await frame();assert($('lyricFollow'),'Show follow strip');
  report('Timed lyrics · playback follow, previous/next, time and beat edits, insert, delete, escape and visibility');
  choose('独立序列…');$('sequenceList').children[0].click();click('sequenceOpen');await frame();
  assert(s.p.bpm===120&&s.p.smf.sysex.length===1&&s.current.notes[0].midiNote===60,'Independent pattern controls');
  const sent=[],port=new MidiPort({send:d=>sent.push(d),clear(){}});
  s.output=port;s.seek(0);click('play');await wait(85);click('stop');s.output=null;
  assert(sent.length&&sent.every(d=>d[0]<240),'No SysEx sent');
  choose('MIDI 导出设置…');assert($('smfKeepSysex').disabled,'Original sequence guard');
  assert(exact(await save('smfOriginal')),'Explicit original after edits');
  const updated=await save('smfSave'),q=Midi.read(updated.buffer).project;
  assert(!exact(updated)&&MidiLyrics.decode(MidiLyrics.get(Midi.selectSequence(q,1))[1])==='<tag>','Updated selected sequence survives export');
  choose('MIDI 导出设置…');edit('smfType','0','change');click('smfKeepSysex');
  const noPackets=await save('smfSave');
  assert(noPackets[9]===0&&!Midi.read(noPackets.buffer).project.smf.sysex,'Optional file-only omission');
  const raw=JSON.parse(projectData(true));await LocalProjects.openRaw(raw);await frame();
  choose('独立序列…');$('sequenceList').children[1].click();click('sequenceOpen');await frame();
  assert(MidiLyrics.decode(MidiLyrics.get(s.p)[1])==='<tag>','Switched pattern edits survive JSON');
  report('SysEx stays file-only · exact archive after edits, editable type 2 re-export, optional type 0 omission and JSON restore');
};
