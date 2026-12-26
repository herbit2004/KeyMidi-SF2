'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../js/project'),E=P.events,N=require('../js/notation'),M=require('../js/musicxml');
const note=(midiNote,startTime=0,len=1,velocity=83,notation)=>({midiNote,startTime,endTime:startTime+len,velocity,...(notation?{notation}:{})});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);
function sameNotes(a,b){
  const sort=t=>t.notes.filter(n=>!n.muted).sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote||a.endTime-b.endTime);
  const left=sort(a),right=sort(b);assert.equal(left.length,right.length);
  left.forEach((n,i)=>{
    const z=right[i];assert.equal(n.midiNote,z.midiNote);assert.equal(n.velocity,z.velocity);
    near(n.startTime,z.startTime);near(E.keyUp(n),z.endTime);
  });
}
test('v2.29.3 · Pitch spelling honors keys, enharmonic boundaries and manual spellings',()=>{
  for(const key of E.signatures.flat())for(let midi=0;midi<=127;midi++)assert.equal(N.pitch(N.spell(midi,key)),midi);
  assert.deepEqual(N.spell(61,'F'),{step:'D',alter:-1,octave:4});
  assert.deepEqual(N.spell(60,'C#'),{step:'B',alter:1,octave:3});
  assert.deepEqual(N.spell(59,'Cb'),{step:'C',alter:-1,octave:4});
  const stored=N.letter(29,'C',-1);
  assert.deepEqual(N.spell(61,'C',stored),stored);
  assert.equal(N.pitch(N.spell(63,'C',stored)),63);
  assert.equal(N.degree(N.letter(31)),31);
  assert.equal(N.duration(1/3).actual,3);assert.equal(N.duration(.75).dots,1);
  assert.equal(N.duration(.73).approximate,true);
  assert.deepEqual(N.pieces(0,1.25).map(p=>p.duration),[1,.25]);
});

test('v2.29.3 · Accidentals cancel in the same octave and reset at a bar or key change',()=>{
  const p=P.create(),t=p.tracks[0];p.key='G';
  t.notes=[note(66),note(65,1),note(65,2),note(66,3),note(66,4),note(66,5)];
  E.setKey(p,'C',5);
  const clock=P.clock(p),bars=N.measures(t,clock,N.bars(clock,0,8));
  const signs=bars.flatMap(m=>m.lanes[0].items.flatMap(i=>i.entries?.map(e=>e.acc)??[]));
  assert.deepEqual(signs,[undefined,0,undefined,1,undefined,1]);
  const xml=M.write(p),back=M.read(xml).project;
  assert.match(xml,/<accidental>natural/);assert.match(xml,/<accidental>sharp/);
  assert.equal(P.clock(back).signature(5).key,'C');sameNotes(t,back.tracks[0]);
});

test('v2.29.3 · Polyphony, ties, tuplets, slurs, rests, dynamics, spare voices and escaping',()=>{
  const p=P.create(),t=p.tracks[0];p.title='坐标 & <steps>';t.name='"A" & B';
  t.clefs=['G','F'];t.patch='0:40';t.channel=4;
  t.notes=[note(60,0,1/3,110,{slurStart:true}),note(64,0,1/3),note(63,1/3,1/3),note(65,2/3,1/3,67,{slurStop:true}),
    note(72,0,3,34),note(43,0,5.25,101),note(62,1,1.5,89),note(67,1,1.5),note(62,1,2.25),note(80,5,.815,61)];
  t.notes[4].release=77;
  const raw=JSON.stringify(p),xml=M.write(p),back=M.read(xml).project,t2=back.tracks[0];
  assert.equal(JSON.stringify(p),raw);
  for(const text of ['<backup>','<staves>2</staves>','<chord/>','<tie type="stop"/>','<tied type="start"/>','<slur type="start"/>',
    '<tuplet type="start"/>','<actual-notes>3</actual-notes>','<dot/>','&lt;steps&gt;'])assert.ok(xml.includes(text),text);
  sameNotes(t,t2);assert.equal(t2.name,t.name);assert.equal(back.title,p.title);
  assert.equal(t2.patch,t.patch);assert.equal(t2.channel,4);assert.equal(t2.notes.find(n=>n.midiNote===72).release,77);
  const json=P.parse(JSON.parse(P.json(back)));
  assert.deepEqual(json.tracks[0].clefs,t2.clefs);assert.deepEqual(json.tracks[0].notes,t2.notes);
  sameNotes(t,M.read(M.write(json)).project.tracks[0]);
});

test('v2.29.3 · Pickups, changing meter, minor keys, tempo, drum mapping and instrument changes',()=>{
  const p=P.create();
  p.key='Cm';p.bpm=80;p.tempos=[{beat:1.5,bpm:100}];
  p.meters=[{beat:1,beatsPerMeasure:3,denominator:4},{beat:4,beatsPerMeasure:5,denominator:8}];
  E.setKey(p,'Bm',4);
  p.chords=[{start:0,end:4,symbol:'Cm7/Eb'},{start:4,end:6.5,symbol:'Bm9'}];
  const t=P.track('0:25',0,{notes:[note(67,0,5),note(60,1),note(65,3,1),note(71,4,1.5)]});
  t.events=[{type:'program',value:45,beat:1.5},{type:'program',value:25,beat:3.5}];
  const drums=P.track('128:0',1,{notes:[note(42,0,.125),note(36,0,.25),note(38,4.5,.125)]});
  p.tracks=[t,drums];
  const xml=M.write(p),back=M.read(xml).project;
  assert.match(xml,/implicit="yes"/);assert.match(xml,/<midi-unpitched>43/);
  sameNotes(t,back.tracks[0]);sameNotes(drums,back.tracks[1]);
  assert.deepEqual(back.tempos,p.tempos);assert.equal(back.bpm,80);
  assert.deepEqual(back.meters,p.meters);assert.equal(back.key,'Cm');assert.equal(P.clock(back).signature(4).key,'Bm');
  assert.equal(back.tracks[1].patch,'128:0');
  assert.deepEqual(back.tracks[0].events.filter(e=>e.type==='program'),t.events);
  assert.deepEqual(back.chords.map(c=>c.symbol),['Cm7/Eb','Bm9']);
});

test('v2.29.3 · Timewise documents accept public DOCTYPE, additive meter, written transposition, backup and tied only',()=>{
  const xml='<?xml version="1.0"?><!DOCTYPE score-timewise PUBLIC "MusicXML" "urn:never-fetched">'+
    '<score-timewise><part-list><score-part id="A"><part-name><![CDATA[X & Y]]></part-name></score-part></part-list>'+
    '<measure number="1"><part id="A"><attributes><divisions>8</divisions><key><fifths>2</fifths></key>'+
    '<time><beats>3+2</beats><beat-type>8</beat-type></time><transpose><chromatic>-2</chromatic></transpose></attributes>'+
    '<direction><direction-type><dynamics><mp/></dynamics></direction-type></direction>'+
    '<note><pitch><step>D</step><octave>4</octave></pitch><duration>20</duration><voice>top</voice><notations><tied type="start"/></notations></note>'+
    '<backup><duration>20</duration></backup><forward><duration>8</duration></forward>'+
    '<note dynamics="100"><pitch><step>A</step><octave>3</octave></pitch><duration>12</duration><voice>2</voice></note></part></measure>'+
    '<measure number="2"><part id="A"><note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><voice>top</voice>'+
    '<notations><tied type="stop"/></notations></note><note><rest/><duration>12</duration></note></part></measure></score-timewise>';
  const p=M.read(xml).project,t=p.tracks[0];
  assert.equal(t.name,'X & Y');assert.equal(t.notes.length,2);assert.equal(p.key,'C');
  assert.equal(p.beatsPerMeasure,5);assert.equal(p.denominator,8);
  sameNotes({notes:[note(60,0,3.5,64),note(55,1,1.5,90)]},t);
  assert.equal(t.notes[0].notation.voice,'top');
  sameNotes(t,M.read(M.write(p)).project.tracks[0]);
});

test('v2.29.3 · MXL archive, XML byte input, malformed files, disabled entities and invalid timing',async()=>{
  const p=P.create();p.tracks[0].notes.push(note(60));
  const xml=M.write(p),archive=M.archive(xml);
  assert.equal(archive.type,M.media);sameNotes(p.tracks[0],(await M.open(archive)).project.tracks[0]);
  sameNotes(p.tracks[0],(await M.open(new Blob([xml]))).project.tracks[0]);
  const broken=new Uint8Array(await archive.arrayBuffer());broken[broken.length-120]^=1;
  await assert.rejects(M.open(new Blob([broken])));
  for(const doc of ['<score-partwise>','<score-partwise/>','<!DOCTYPE a [<!ENTITY x "xx">]><a>&x;</a>',
    '<not-score/>',xml.replace('<divisions>10080','<divisions>0'),xml.replace('<part id="P1">','<part id="P1"><measure><backup><duration>1</duration></backup></measure>')])
    assert.throws(()=>M.read(doc),/MusicXML/);
});

test('v2.29.3 · Pedal tails, muted notes and explicit track selection stay distinct',()=>{
  const p=P.create();p.tracks[0].notes=[note(67,0,6)];
  const t=P.track('0:42',1,{notes:[{...note(43,0,1.75),tail:.75},{...note(47,2),muted:true}]});
  p.tracks.push(t);
  const result=M.read(M.write(p,[t])).project;
  assert.equal(result.tracks.length,1);sameNotes(t,result.tracks[0]);
});

test('v2.29.3 · Responsive SVG keeps original note references and invertible beat positions',()=>{
  const render=require('../js/score-render'),p=P.create(),t=p.tracks[0],clock=P.clock(p);
  t.notes=[note(34,0,4.25),note(62,0,1/3),note(63,1/3,1/3),note(66,2/3,1/3),note(69,1,2),note(74,1,2),note(59,5,.5)];
  const options={bars:N.bars(clock,0,8),track:t,notes:t.notes,clefs:N.clefs(t),clock,selected:new Set([t.notes[1]])};
  for(const [width,height] of [[210,114],[346,172],[1100,216]]){
    const page=render.render({...options,width,height});
    assert.equal(page.nodes.filter(x=>x.n===t.notes[0]).length,2);
    assert.ok(page.html.includes('aria-selected="true"'));
    assert.ok(page.html.includes('staffBeam'));assert.ok(page.html.includes('staffTie'));
    assert.ok(page.width>=width-1e-7);assert.doesNotMatch(page.html,/NaN|undefined|Infinity/);
    for(let b=0;b<=7.99;b+=.125)near(render.at(page,render.xAt(page,b),40).beat,b);
    const node=page.nodes.find(x=>x.n===t.notes[1]);
    const pos=render.at(page,node.x*page.scale,node.y*page.scale);
    assert.equal(pos.degree,node.entry.degree);assert.equal(pos.staff,node.staff);
  }
});

test('Readable staff only absorbs tiny performance gaps, never changes source notes, written rests or MIDI timing',()=>{
  const p=P.create(),t=p.tracks[0],a=note(60,1,1.50416667),b=note(62,2.6,.7);
  t.notes=[a,b];const clock=P.clock(p),bars=N.bars(clock,0,4),before=JSON.stringify(p);
  const render=readable=>N.measures(t,clock,bars,t.notes,['G'],readable)[0].lanes[0].items;
  const gap=() => render(true).some(i=>!i.entries&&i.beat>2&&i.beat<2.6);
  assert.ok(!gap());assert.ok(render(false).some(i=>!i.entries&&i.beat>2&&i.beat<2.6));
  assert.equal(render(true).find(i=>i.entries).entries[0].n,a);
  assert.equal(JSON.stringify(p),before);
  b.notation={type:'eighth'};assert.ok(gap());
  delete b.notation;a.endTime=2.4;assert.ok(gap());
});
