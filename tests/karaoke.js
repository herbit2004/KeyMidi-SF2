'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const track=(...events)=>{
    const data=[...events.flat(),0,255,47,0];
    return [77,84,114,107,0,0,0,data.length,...data];
  };
  const event=(dt,t)=>[dt,255,1,t.length,...new TextEncoder().encode(t)];
  const input=Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,3,0,96,
    ...track(event(0,'@KMIDI KARAOKE FILE'),event(0,'@V0100')),
    ...track(event(0,'@LENGL'),event(0,'@Tprobe'),event(0,'/A'),event(96,'\\B')),
    ...track([0,144,60,80],event(64,'note'),[96,128,60,0])]);
  await importFile(new File([input],'Words.kar'));await paint();
  check(SmfExtra.extension(s.p)==='.kar','KAR archive');
  check($('lyricNow')?.textContent==='A'&&$('lyricAfter').textContent==='B','Header, slash or annotation leaked');
  $('lyricEdit').click();await paint();
  const en=I18n.lang==='en';
  const act=$('karConvert');
  check(act&&act.offsetWidth&&act.textContent.includes(en?'Convert':'转换'),'Conversion missing');
  check($('lyricText').value==='/A'&&$('lyricList').childElementCount===2,'Text lane');
  $('lyricText').value='/C';$('lyricText').dispatchEvent(new Event('input',{bubbles:true}));
  act.click();
  check($('lyricText').value==='/C'&&$('lyricMessage').textContent.includes(en?'Save':'保存')&&
    MidiLyrics.get(s.p)[0].type===1,'Lost pending edit');
  $('lyricLate').click();$('lyricSave').click();await paint();
  check(MidiLyrics.get(s.p)[0].beat>0,'Timing');
  check(MidiLyrics.get(s.p).map(MidiLyrics.decode).join(' ')==='/C \\B','KAR edit');
  act.click();await paint();
  check($('karRow').hidden&&$('lyricText').value==='C','Conversion focus');
  const out=Midi.write(Project.parse(JSON.parse(Project.json(s.p,'',{},0))),1);
  const q=Midi.read(out.buffer,'Probe').project;
  check(MidiLyrics.get(q).every(e=>e.type===5)&&MidiLyrics.get(q).map(MidiLyrics.decode).join('')==='\rC\nB','Export');
  check(q.meta.filter(e=>e.type===1).length===5,'Labels or note dropped');
  $('lyricDone').click();await paint();s.history();await paint();
  check(MidiLyrics.get(s.p).every(e=>e.type===1),'Undo');
  check(Midi.original(s.p).every((b,i)=>b===input[i]),'Archive');
  MidiRegions.quickMerge();await paint();
  check(dialog.open&&$('smfSave').disabled&&$('smfWhy').textContent.includes('KAR'),'Silent type 0 reassignment');
  $('smfSeparate').click();await paint();
  check($('smfType').value==='1'&&!$('smfSave').disabled,'Keep lyric lane separate');
  $('close').click();await paint();
  s.history(true);await paint();
  check(MidiLyrics.get(s.p).length===4,'Redo');
  // If identification depends only on .kar, a standalone .mid has no
  // header. The quick path must offer the same warning as export settings.
  const bare=Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,2,0,96,
    ...track(event(0,'@LENGL'),event(0,'/A'),event(96,'B')),
    ...track([0,144,60,80],[96,128,60,0])]);
  await importFile(new File([bare],'NoHeader.kar'));await paint();
  check(MidiLyrics.get(s.p).length===2,'Extension-only lane');
  download(true,1);await paint();
  check(dialog.open&&$('smfHint')?.textContent.includes('FF 05')&&!$('smfSave').disabled,'Missing standalone warning');
  $('close').click();await paint();
  report('KAR · import, lyric strip, preserve draft, re-time, convert to FF 05, save, undo/redo, original ✓');
};
