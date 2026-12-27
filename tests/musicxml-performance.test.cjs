'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events,M=require('../js/midi'),X=require('../js/musicxml');

const bar=(i,content)=>'<measure number="'+i+'">'+content+'</measure>';
const part=(content,id='P')=>'<part id="'+id+'">'+content+'</part>';
const score=(bars,details='')=>'<score-partwise version="4.0"><part-list><score-part id="P"><part-name>Test</part-name>'+
  details+'</score-part></part-list>'+part(bars)+'</score-partwise>';
const pitch=step=>'<pitch><step>'+step+'</step><octave>4</octave></pitch>';
const note=(step,ticks,rest='',attr='')=>'<note'+attr+'>'+pitch(step)+'<duration>'+ticks+'</duration>'+rest+'</note>';
const voiced=(voice,staff=1)=>'<voice>'+voice+'</voice><staff>'+staff+'</staff>';
const barline=(mark,left)=>'<barline location="'+(left?'left':'right')+'">'+mark+'</barline>';
const start=barline('<repeat direction="forward"/>',true);
const back=(times='')=>barline('<repeat direction="backward"'+(times?' times="'+times+'"':'')+'/>');
const pedal=(type,extra='')=>'<direction><direction-type><pedal type="'+type+'" line="yes"/></direction-type>'+extra+'</direction>';
const attrs=content=>'<attributes>'+content+'</attributes>';
const divisions=n=>'<divisions>'+n+'</divisions>';
const meter=(b,d=4)=>'<time><beats>'+b+'</beats><beat-type>'+d+'</beat-type></time>';
const pc=(id,value)=>'<midi-instrument id="'+id+'"><midi-program>'+value+'</midi-program></midi-instrument>';
const keyboard='<score-instrument id="K"><instrument-name>Keys</instrument-name></score-instrument>';
const smf=(p,format)=>M.read(M.write(p,format).buffer,'test').project;
const project=b=>X.read(score(b)).project;
const notes=p=>p.tracks.flatMap(t=>t.notes.filter(n=>!n.muted)).sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
const cc=(p,n)=>p.tracks.flatMap(t=>t.events.filter(e=>e.type==='cc'&&e.number===n).map(e=>[e.beat,e.value]));
const rounds=p=>[p,smf(p,0),smf(p,1)];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);

test('The SMF clock covers later divisions and tuplets, even after a one-division first measure',()=>{
  const p=project(bar(1,attrs(divisions(1))+note('D',4))+bar(2,attrs(divisions(3))+note('C',1)+note('C',1)+note('C',1))+
    bar(3,attrs(divisions(7))+note('G',1)));
  assert.equal(p.ppq%21,0);
  for(const q of rounds(p)){
    const ns=notes(q);
    assert.equal(ns.length,5);
    [0,4,4+1/3,4+2/3,8].forEach((x,i)=>near(ns[i].startTime,x));
    near(ns.at(-1).endTime,8+1/7);
  }
  const z=P.create();z.ppq=960;z.tracks[0].notes=[{startTime:1/960,endTime:483/960,midiNote:60,velocity:74}];
  for(const q of rounds(X.read(X.write(z)).project)){
    near(notes(q)[0].startTime,1/960);near(notes(q)[0].endTime,483/960);
  }
});

test('Cue notes consume written time but stay silent. Staff transpositions and a cross-staff tie preserve concert pitch',()=>{
  const tr=(i,n)=>'<transpose number="'+i+'"><chromatic>'+n+'</chromatic></transpose>';
  const p=project(bar(1,attrs(divisions(1)+'<key><fifths>2</fifths></key>'+meter(4)+'<staves>2</staves>'+tr(1,-2)+tr(2,-7))+
    '<note><cue/>'+pitch('A')+'<duration>1</duration>'+voiced(1)+'</note>'+
    note('C',3,'<tie type="start"/>'+voiced(1))+'<backup><duration>4</duration></backup>'+note('C',4,voiced(2,2)))+
    bar(2,note('F',1,'<tie type="stop"/>'+voiced(1,2),' end-dynamics="50"')+
    note('F',1,voiced(1,2)+'<notations><slur type="start"/></notations>')+
    note('F',1,voiced(1,2)+'<notations><slur type="stop"/></notations>')));
  assert.equal(p.tracks[0].notes.filter(n=>n.muted).length,1);
  assert.equal(p.key,'C');
  for(const q of [...rounds(p),X.read(X.write(p)).project]){
    assert.deepEqual(notes(q).map(n=>[n.midiNote,n.startTime,n.endTime]),[[53,0,4],[58,1,5],[58,5,6],[58,6,7]]);
    assert.equal(notes(q)[1].release,45);
  }
});

test('Dynamics follow beat, voice and staff after backup. Explicit velocity and sound offsets take precedence',()=>{
  const level=(v,scope,where='',inside='')=>'<direction><direction-type><dynamics><ff/></dynamics></direction-type>'+
    where+scope+'<sound dynamics="'+v+'">'+inside+'</sound></direction>';
  const offset='<offset sound="yes">1</offset>',plain='<offset>2</offset>';
  const p=project(bar(1,attrs(divisions(1)+'<staves>2</staves>')+
    level(50,'',offset)+level(80,voiced(1),offset,plain)+level(60,voiced(2,2),plain)+
    note('D',1,voiced(1))+note('F',1,voiced(1))+note('G',1,voiced(1))+note('A',1,voiced(1),' dynamics="100"')+
    '<backup><duration>4</duration></backup>'+note('C',1,voiced(2,2))+note('C',1,voiced(2,2))+
    '<direction><direction-type><dynamics><pp/></dynamics></direction-type>'+voiced(2,2)+'</direction>'+note('C',1,voiced(2,2))));
  for(const q of rounds(p)){
    const vel=step=>notes(q).filter(n=>step?n.midiNote===60:n.midiNote!==60).map(n=>n.velocity);
    assert.deepEqual(vel(true),[54,45,36]);assert.deepEqual(vel(false),[90,45,72,90]);
  }
});

test('Tempo offsets preserve both cursor time and specified sounding time',()=>{
  const mark=(bpm,offset,inside='')=>'<direction><direction-type><words>Tempo</words></direction-type>'+offset+
    '<sound tempo="'+bpm+'">'+inside+'</sound></direction>';
  const plain='<offset>3</offset>',yes='<offset sound="yes">1</offset>';
  const p=project(bar(1,attrs(divisions(1))+mark(100,plain)+mark(110,yes)+mark(120,yes,plain)+note('G',4)));
  const xml=X.write(p);
  assert.match(xml,/<offset sound="yes">\d+<\/offset><sound tempo="110"/);
  for(const q of [...rounds(p),X.read(xml).project]){
    const clock=P.clock(q);
    [100,110,110,120].forEach((v,i)=>near(Math.round(clock.tempo(i).bpm),v));
  }
});

test('Written pedal changes retake at the same beat. Explicit pedal controls, key-ups and the last lift survive XML and MIDI',()=>{
  const p=project(bar(1,attrs(divisions(2))+pedal('start','<sound damper-pedal="80" soft-pedal="50"/>')+
    note('C',2)+'<forward><duration>2</duration></forward>'+pedal('change')+note('D',2)+
    '<forward><duration>2</duration></forward>'+pedal('stop','<sound damper-pedal="no" soft-pedal="no"/>')));
  const xml=X.write(p);
  assert.match(xml,/<pedal type="start"/);assert.match(xml,/<offset sound="yes">/);
  for(const q of [...rounds(p),...rounds(X.read(xml).project)]){
    assert.deepEqual(cc(q,64),[[0,102],[2,0],[2,127],[4,0]]);
    assert.deepEqual(cc(q,67),[[0,64],[4,0]]);
    assert.deepEqual(notes(q).map(n=>[n.startTime,E.keyUp(n),n.endTime]),[[0,1,2],[2,3,4]]);
  }
});

test('A sostenuto line catches held keys only, with no duplicate sustain CC',()=>{
  const p=project(bar(1,attrs(divisions(2))+pedal('sostenuto','<offset sound="yes">1</offset><sound sostenuto-pedal="yes"/>')+
    note('D',2)+note('F',2)+'<forward><duration>2</duration></forward>'+pedal('stop')));
  for(const q of [...rounds(p),X.read(X.write(p)).project]){
    assert.deepEqual(cc(q,64),[]);
    assert.deepEqual(cc(q,66),[[.5,127],[3,0]]);
    assert.deepEqual(notes(q).map(n=>[E.keyUp(n),n.endTime]),[[1,3],[2,2]]);
  }
});

test('Mix-only MIDI instruments do not reset a patch. All 128 pan and volume steps survive the XML projection',()=>{
  const desc=keyboard+'<midi-instrument id="K"><midi-channel>3</midi-channel><midi-program>42</midi-program>'+
     '<volume>50</volume><pan>-90</pan></midi-instrument>';
  const mix='<sound><midi-instrument id="K"><volume>100</volume><pan>90</pan></midi-instrument><offset>1</offset></sound>';
  const p=X.read(score(bar(1,attrs(divisions(1))+mix+note('C',1)+note('E',1)),desc)).project;
  for(const q of [...rounds(p),X.read(X.write(p)).project]){
    const t=q.tracks.find(t=>t.notes.length);
    assert.equal(t.patch,'0:41');assert.equal(t.channel,2);
    assert.deepEqual(cc(q,7),[[0,64],[1,127]]);
    assert.deepEqual(cc(q,10),[[0,0],[1,127]]);
  }
  const t=p.tracks[0];t.events=[];
  for(let v=0;v<=127;v++)for(const k of [7,10,64,66,67])t.events.push({type:'cc',number:k,value:v,beat:v/32});
  const back=X.read(X.write(p)).project;
  for(const k of [7,10,64,66,67])assert.deepEqual(cc(back,k),cc(p,k));
});

test('When exporting only a playing track, keep pedal, program and mix from its shared silent controller track exactly once',()=>{
  const p=P.create(),t=p.tracks[0];t.channel=3;
  t.notes=[{startTime:0,endTime:1,midiNote:65,velocity:74},{startTime:3,endTime:4,midiNote:70,velocity:88}];
  const controls=[{type:'cc',number:64,value:127,beat:0},{type:'cc',number:10,value:18,beat:.5},
    {type:'program',beat:1.5,value:40},{type:'cc',number:64,value:0,beat:2}];
  p.tracks.push(P.track(t.patch,1,{channel:3,events:controls}),P.track(t.patch,2,{channel:5,events:[{type:'cc',number:10,value:80,beat:0}]}));
  const before=JSON.stringify(p);
  const q=X.read(X.write(p,[t])).project;
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual(cc(q,10),[[.5,18]]);
  assert.deepEqual(cc(q,64),[[0,127],[2,0]]);
  assert.deepEqual(q.tracks[0].events.filter(e=>e.type==='program').map(e=>[e.beat,e.value]),[[1.5,40]]);
  assert.equal(notes(q)[0].endTime,2);
  const r=X.read(X.write(p)).project;
  assert.deepEqual(cc(r,64),[[0,127],[2,0]]);
});

test('At a backward repeat restore divisions, transposition, key, meter, dynamics, tempo, program, volume and pedal',()=>{
  const changes=attrs(divisions(2)+'<key><fifths>1</fifths></key>'+meter(3)+'<transpose><chromatic>-2</chromatic></transpose>')+
    '<sound tempo="83" dynamics="50" damper-pedal="yes"><midi-instrument id="K"><midi-program>41</midi-program>'+
    '<volume>25</volume></midi-instrument></sound>';
  const xml=score(bar(1,attrs(divisions(1)+meter(4))+'<sound tempo="105"/>'+note('D',4))+
    bar(2,start+note('E',4))+bar(3,changes+note('G',2)+back())+
    bar(4,'<sound damper-pedal="no"/>'+note('A',6)),keyboard+pc('K',1));
  const result=X.read(xml);assert.deepEqual(result.warnings,[]);
  for(const q of [...rounds(result.project),X.read(X.write(result.project)).project]){
    const c=P.clock(q);
    assert.deepEqual(notes(q).map(n=>[n.midiNote,n.startTime,E.keyUp(n),n.endTime,n.velocity]),[
      [62,0,4,4,90],[64,4,8,11,90],[65,8,9,11,45],[64,11,15,18,90],[65,15,16,18,45],[67,18,21,21,45]]);
    assert.deepEqual(cc(q,7),[[8,32],[11,127],[15,32]]);
    assert.deepEqual(cc(q,64),[[8,127],[11,0],[15,127],[18,0]]);
    assert.deepEqual(q.tracks.flatMap(t=>t.events.filter(e=>e.type==='program'&&e.beat>0).map(e=>[e.beat,e.value])),
      [[8,40],[11,0],[15,40]]);
    assert.deepEqual([8,11,15].map(b=>[c.meter(b).beatsPerMeasure,c.signature(b).key,Math.round(c.tempo(b).bpm)]),
      [[3,'F',83],[4,'C',105],[3,'F',83]]);
  }
});

test('Partwise and timewise scores share one route through first, second and multiple endings',()=>{
  const begin=n=>barline('<ending number="'+n+'" type="start"/>',true);
  const end=(n,turn)=>barline('<ending number="'+n+'" type="'+(turn?'stop':'discontinue')+'"/>'+(turn?'<repeat direction="backward"/>':''));
  for(const [first,second,expected] of [['1','2',[60,62,60,64,65]],['1, 2','3',[60,62,60,62,60,64,65]]]){
    const a=[start+attrs(divisions(1)+meter(1))+note('C',1),begin(first)+note('D',1)+end(first,true),
      begin(second)+note('E',1)+end(second,false),note('F',1)];
    const b=['G','A','B','C'].map((s,i)=>(i?'':attrs(divisions(1)+meter(1)))+note(s,1));
    const list='<part-list><score-part id="P"><part-name>A</part-name></score-part><score-part id="Q"><part-name>B</part-name></score-part></part-list>';
    const partwise='<score-partwise>'+list+part(a.map((v,i)=>bar(i+1,v)).join(''))+part(b.map((v,i)=>bar(i+1,v)).join(''),'Q')+'</score-partwise>';
    const timewise='<score-timewise>'+list+a.map((v,i)=>bar(i+1,part(v)+part(b[i],'Q'))).join('')+'</score-timewise>';
    for(const xml of [partwise,timewise]){
      const {project:p,warnings}=X.read(xml);
      assert.deepEqual(warnings,[]);
      const tracks=p.tracks.map(t=>t.notes.map(n=>n.midiNote));
      assert.deepEqual(tracks[0],expected);
      assert.deepEqual(tracks[1],expected.map(n=>({60:67,62:69,64:71,65:60})[n]));
      for(const t of p.tracks)assert.deepEqual(t.notes.map(n=>n.startTime),expected.map((_,i)=>i));
    }
  }
});

test('Implicit repeat start and time-only on notes, sound and ties affect only their specified pass',()=>{
  const p=project(bar(1,attrs(divisions(1)+meter(4))+'<sound dynamics="50" time-only="2"/>'+
    note('C',1,'<tie type="start" time-only="1"/>')+note('C',1,'<tie type="stop" time-only="1"/>')+
    note('D',1,'',' time-only="2"')+note('F',1,'',' time-only="1,3"')+back(3)));
  for(const q of rounds(p))assert.deepEqual(notes(q).map(n=>[n.startTime,n.endTime,n.velocity]),
    [[0,2,90],[3,4,90],[4,5,45],[5,6,45],[6,7,45],[8,9,90],[9,10,90],[11,12,90]]);
});

test('Unsafe or ambiguous repeats fall back to one written traversal with a warning',()=>{
  for(const bars of [bar(1,note('D',4)+back(2000000)),bar(1,start+note('D',4))+bar(2,start+note('E',4)+back())+bar(3,note('F',4)+back()),
    bar(1,note('D',4)+'<sound dacapo="yes"/>'),bar(1,start+note('D',4))]){
    const {project:p,warnings}=X.read(score(bars));
    assert.ok(warnings.length);assert.equal(notes(p).length,(bars.match(/<note>/g)||[]).length);
  }
});

test('An exact pedal down on beat two catches the last of six triplets. A grace cue cannot shorten another note',()=>{
  const cue='<note><grace steal-time-following="25"/><cue/>'+pitch('A')+'</note>';
  const p=project(bar(1,attrs(divisions(3))+'<sound damper-pedal="yes"><offset>6</offset></sound>'+
    '<sound damper-pedal="no"><offset>9</offset></sound>'+cue+note('C',1).repeat(6)));
  for(const q of [...rounds(p),X.read(X.write(p)).project]){
    const ns=notes(q);
    assert.equal(ns.length,6);assert.equal(ns[0].startTime,0);
    assert.equal(E.keyUp(ns.at(-1)),2);assert.equal(ns.at(-1).endTime,3);
  }
});

test('A deferred patch for the same instrument ID takes effect at its sounding position even after a backup',()=>{
  const n=note('D',1,'<instrument id="K"/>');
  const mark=d=>'<sound>'+pc('K',41)+'<offset>'+d+'</offset></sound>';
  for(const body of [mark(2)+n.repeat(4),n.repeat(4)+mark(-2),n.repeat(4)+'<backup><duration>4</duration></backup>'+mark(2)]){
    const p=X.read(score(bar(1,attrs(divisions(1))+body),keyboard+pc('K',1))).project;
    for(const q of [...rounds(p),X.read(X.write(p)).project]){
      const list=q.tracks.flatMap(t=>t.events.filter(e=>e.type==='program'&&e.value===40).map(e=>e.beat));
      assert.deepEqual(list,[2]);
    }
  }
});

test('Reserve assigned channels before allocating automatic MusicXML parts, without wrapping a sixteenth melodic part',()=>{
  const p=P.create();
  const add=midiNote=>[{midiNote,startTime:0,endTime:1,velocity:84}];
  p.tracks[0].notes=add(62);p.tracks[0].channel=1;
  p.tracks.push(P.track('0:40',1,{notes:add(65)}),P.track('128:0',2,{notes:add(38)}));
  const result=X.read(X.write(p)).project;
  assert.deepEqual(result.tracks.map(t=>t.channel),[1,0,9]);
  for(const q of rounds(result))assert.deepEqual(q.tracks.filter(t=>t.notes.length).map(t=>t.patch).sort(),['0:0','0:40','128:0']);
  for(let i=0;i<14;i++)p.tracks.push(P.track('0:'+(10+i),i+3,{notes:add(60+i)}));
  const more=X.read(X.write(p)).project;
  assert.equal(more.tracks.at(-1).channel,null);
  assert.equal(new Set(more.tracks.slice(0,-1).map(t=>t.channel)).size,16);
});

test('An unmarked barline defaults to the right edge of its measure',()=>{
  const p=project(bar(1,attrs(divisions(1)+meter(1))+note('D',1)+'<barline><repeat direction="forward"/></barline>')+
    bar(2,note('C',1)+back()));
  assert.deepEqual(notes(p).map(n=>n.midiNote),[62,60,60]);
});

test('A reset on a shared channel lifts active pedals, leaving the volume and pan alone',()=>{
  const p=P.create(),t=p.tracks[0];t.channel=1;
  t.notes=[{midiNote:62,startTime:0,endTime:1,velocity:85},{midiNote:65,startTime:3,endTime:4,velocity:90}];
  t.events=[7,10,64,67].map(number=>({type:'cc',number,value:87,beat:0}));
  p.tracks.push(P.track(t.patch,1,{channel:1,events:[{type:'cc',number:121,value:0,beat:2}]}));
  for(const selected of [p.tracks,[t]]){
    const q=X.read(X.write(p,selected)).project;
    for(const k of [64,67])assert.deepEqual(cc(q,k),[[0,87],[2,0]]);
    for(const k of [7,10])assert.deepEqual(cc(q,k),[[0,87]]);
    assert.deepEqual(cc(q,66),[]);assert.equal(notes(q)[0].endTime,2);
  }
});

test('Written chord root and inversion follow the sounding notes on a transposing staff',()=>{
  const h='<harmony><root><root-step>D</root-step></root><kind>minor</kind><bass><bass-step>A</bass-step></bass><staff>2</staff></harmony>';
  const p=project(bar(1,attrs(divisions(1)+'<staves>2</staves><transpose number="2"><chromatic>-2</chromatic></transpose>')+
    h+note('D',4,voiced(1,2))));
  for(const q of [p,X.read(X.write(p)).project]){
    assert.equal(q.chords[0].symbol,'Cm/G');assert.equal(notes(q)[0].midiNote,60);
  }
});
