'use strict';
// Exercise the real file menus. All synthetic scores and downloads stay in memory.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const settle=async()=>{await Motion.settled();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));};
  const note=(step,ticks,cue='')=>'<note>'+cue+'<pitch><step>'+step+'</step><octave>4</octave></pitch><duration>'+ticks+'</duration></note>';
  const xml='<score-partwise version="4.0"><part-list><score-part id="P"><part-name>Test</part-name>'+
    '<score-instrument id="I"><instrument-name>Clarinet</instrument-name></score-instrument>'+
    '<midi-instrument id="I"><midi-channel>2</midi-channel><midi-program>72</midi-program><volume>50</volume></midi-instrument>'+
    '</score-part></part-list><part id="P"><measure number="1"><barline location="left"><repeat direction="forward"/></barline>'+
    '<attributes><divisions>3</divisions><key><fifths>2</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time>'+
    '<transpose><chromatic>-2</chromatic></transpose></attributes><sound dynamics="100" tempo="100" damper-pedal="yes"/>'+
    note('A',1,'<cue/>')+note('D',2)+note('E',1)+note('F',1)+'<note><rest/><duration>1</duration></note><sound damper-pedal="no"/></measure>'+
    '<measure number="2"><barline location="left"><ending type="start" number="1"/></barline>'+
    '<attributes><divisions>1</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>'+
    '<sound dynamics="50" tempo="70"/>'+note('G',3)+'<barline location="right"><ending type="stop" number="1"/><repeat direction="backward"/></barline></measure>'+
    '<measure number="3"><barline location="left"><ending type="start" number="2"/></barline>'+
    '<attributes><divisions>3</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>'+
    note('E',6)+'<barline location="right"><ending type="discontinue" number="2"/></barline></measure></part></score-partwise>';
  const change=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));};
  const save=async format=>{
    const score=format==='musicxml';
    $(score?'save':'project').click();await settle();
    const label=I18n.t(score?'导出 MusicXML…':'MIDI 导出设置…');
    const item=$$(score?'#quick button':'#menu button').find(b=>b.textContent.trim().startsWith(label));
    assert(item&&!item.disabled,label);item.click();await settle();
    change(score?'staffFormat':'smfType',format);
    const target=$(score?'staffApply':'smfSave'),proto=HTMLAnchorElement.prototype,click=proto.click;
    assert(target&&!target.disabled,'Export button '+format);
    let href,name;
    try{proto.click=function(){href=this.href;name=this.download;};target.click();}finally{proto.click=click;}
    assert(href?.startsWith('blob:'),'Missing local Blob '+format);
    try{return new File([await (await fetch(href)).blob()],name);}finally{URL.revokeObjectURL(href);}
  };
  const check=(p,where)=>{
    const notes=p.tracks.flatMap(t=>t.notes.filter(n=>!n.muted)).sort((a,b)=>a.startTime-b.startTime);
    const times=notes.map(n=>Math.round(n.startTime*3));
    assert(times+''==='1,3,4,6,16,18,19,21',where+' onsets '+times);
    assert(notes.map(n=>n.midiNote)+''==='60,62,63,65,60,62,63,62',where+' concert pitch');
    assert(notes.map(n=>n.velocity)+''==='90,90,90,45,90,90,90,90',where+' dynamics');
    assert(Math.abs(Project.events.keyUp(notes[0])-1)<1e-7&&Math.abs(notes[0].endTime-2)<1e-7&&Math.abs(notes[4].endTime-7)<1e-7,where+' pedal tails');
    assert(p.tracks.some(t=>t.channel===1&&t.patch==='0:71'),where+' instrument');
    assert(p.tracks.some(t=>t.events.some(e=>e.type==='cc'&&e.number===7&&e.value===64)),where+' CC7');
    const c=Project.clock(p);
    assert(c.meter(2).beatsPerMeasure===3&&c.meter(5).beatsPerMeasure===2&&
      [0,2,5].map(b=>Math.round(c.tempo(b).bpm))+''==='100,70,100',where+' tempo and meter');
  };
  await importFile(new File([xml],'interchange.musicxml'));await settle();
  assert(ScoreEditor.visible&&s.current.notes.filter(n=>n.muted).length===2,'Cue rests');
  check(s.p,'Original XML');report('Partwise · cue · first and second endings · concert pitch · tempo and meter');
  const before=s.snapshot().data;
  for(const f of ['0','1']){
    const file=await save(f);await settle();
    const buf=await file.arrayBuffer();
    assert(new DataView(buf).getUint16(8)===+f,'SMF format '+f);
    check(Midi.read(buf,file.name).project,'SMF '+f);
    assert(s.snapshot().data===before,'MIDI export modified the source');
  }
  report('Project menu · SMF 0 and 1 Blobs · tick positions · damper · program · volume');
  const file=await save('musicxml');await settle();
  assert(s.snapshot().data===before,'MusicXML export modified the source');
  const doc=new DOMParser().parseFromString(await file.text(),'application/xml');
  assert(!doc.querySelector('parsererror')&&doc.querySelector('sound[damper-pedal]')&&doc.querySelector('midi-instrument volume'),'Sound directions');
  await importFile(file);await settle();check(s.p,'Reopened MusicXML');
  assert(!s.current.notes.some(n=>n.muted),'Reopened the exported score');
  const hint=MusicXML.read(xml.replace('direction="backward"','direction="backward" times="999"')).warnings[0];
  assert(I18n.lang==='en'?/repeat/i.test(hint):hint?.includes('反复'),'Localized fallback');
  report('Saved XML · independent DOM parser · reopened performance · localized fallback');
};
