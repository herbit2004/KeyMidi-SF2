'use strict';
// No audio, devices or existing project data. File and Blob stay in memory.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const settle=async()=>{await frame();await Motion.settled();await frame();};
  const click=id=>{const el=$(id);assert(el&&!el.disabled,'Missing '+id);el.click();};
  const change=(id,value,kind='change')=>{
    $(id).value=value;$(id).dispatchEvent(new Event(kind,{bubbles:true}));
  };
  const choose=async(id,title)=>{
    click(id);await settle();
    const item=$$('#menu button').find(el=>el.querySelector('span')?.textContent===I18n.t(title));
    assert(item&&!item.disabled,'Missing '+title);item.click();await settle();
  };
  const save=async()=>{
    const proto=HTMLAnchorElement.prototype,prior=proto.click;
    let url;
    try{proto.click=function(){url=this.href;};click('smfSave');}finally{proto.click=prior;}
    assert(url?.startsWith('blob:'),'Export did not produce a local Blob');
    const result=await (await fetch(url)).arrayBuffer();URL.revokeObjectURL(url);
    return Midi.read(result,'round trip').project;
  };
  const lyrics=[184,232,180,202,13,10];
  const body=[
    0,255,3,4,214,208,206,196,0,255,6,2,196,227,0,255,7,2,186,195,0,255,5,lyrics.length,...lyrics,
    0,240,2,125,1,131,0,247,1,2,131,0,247,2,3,247,
    131,0,247,1,248,24,144,60,80,32,128,60,0,0,255,47,0];
  const bytes=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,body.length,...body]);
  await importFile(new File([bytes],'format-review.mid'));await settle();
  const label=()=>s.current.name+s.p.markers.map(m=>m.text).join('')+MidiLyrics.display(MidiLyrics.get(s.p)[0]).replace(/[ ↵]/g,'');
  assert(label()==='中文你好歌词','Decoded GBK name, markers and lyric');
  const before=s.snapshot().data;
  await choose('project','MIDI 文本编码…');
  assert($('smfTextPreview').textContent.includes('中文'),'Live text preview');
  change('smfTextEncoding','windows-1252');await settle();
  assert(!signatureChanged()&&!$('smfTextPreview').textContent.includes('中文'),'Preview modified project');
  function signatureChanged(){return s.snapshot().data!==before;}
  const frameEl=window.frameElement,initial=frameEl.style.width;
  for(const width of [320,390,960]){
    frameEl.style.width=width+'px';await frame();
    assert(dialog.scrollWidth<=dialog.clientWidth+1,'Legacy text panel width '+width);
  }
  frameEl.style.width=initial;click('smfTextCancel');await settle();
  assert(!signatureChanged(),'Cancel should leave the project intact');
  await choose('project','MIDI 文本编码…');
  change('smfTextEncoding','windows-1252');click('smfTextApply');await settle();
  assert(label()!=='中文你好歌词'&&s.current.midiEncoding==='windows-1252','Manual override');
  s.history();await settle();
  assert(label()==='中文你好歌词'&&!signatureChanged(),'Undo restores the original encoding');
  await choose('project','歌词与时间戳…');
  $('lyricList').firstElementChild.click();
  change('lyricBeat','1.25','input');click('lyricSave');click('lyricDone');await settle();
  await choose('project','MIDI 导出设置…');
  change('smfType','1');const q=await save();await settle();
  const lyric=MidiLyrics.get(q)[0];
  assert(lyric.beat===1.25&&String(lyric.data)===String(lyrics)&&q.tracks[0].name==='中文','Legacy bytes and CR/LF after a timestamp edit');
  report('GBK display, preview, cancel, undo, time edit, actual SMF 1 Blob and 3 panel widths');
  const checkpoint=s.snapshot().data;
  await choose('actions','插入或删除小节…');
  click('barDelete');change('barStart','2','input');change('barCount','1','input');
  assert($('barApply').disabled&&!$('barEnclose').hidden&&$('barHint').textContent.includes('1–3'),'Packet coverage');
  click('barEnclose');await settle();
  assert(+$('barStart').value===1&&+$('barCount').value===3&&s.snapshot().data===checkpoint,'Only adjust the range');
  click('barApply');await settle();
  const packets=s.p.smf.sysex;
  assert(packets.length===1&&packets[0].status===247&&packets[0].beat===0&&SmfExtra.decode(packets[0].data)[0]===248,'Standalone F7 intact');
  s.history();await settle();
  assert(s.snapshot().data===checkpoint,'Undo restores each packet and time');
  report('Partial SysEx warning, enclosing range, explicit deletion, independent F7 and undo');
};
