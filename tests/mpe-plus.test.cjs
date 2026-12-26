'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
global.Project=require('../js/project');
const E=Project.events,Midi=require('../js/midi'),X=require('../js/expression'),U=require('../js/midi2');
const note=(midiNote,startTime=0,endTime=1,expression)=>({midiNote,startTime,endTime,velocity:90,...(expression?{expression}:{})});
const bend=(at,value)=>({type:'bend',at,value});
const expressive=(key=60,start=0,end=1,delta=1024)=>note(key,start,end,{range:12,points:[
  bend(0,X.up(8192+delta,14)),{type:'pressure',at:.25,value:X.up(77)},{type:'cc',number:74,at:.5,value:X.up(106)}
]});
const all=p=>p.tracks.flatMap(t=>t.notes);
const near=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,a+' vs '+b);
const doc=(...notes)=>{const p=Project.create();p.tracks[0].notes=notes;return p;};
const raw=words=>{
  const buffer=new ArrayBuffer(8+4*words.length),data=new DataView(buffer);
  new Uint8Array(buffer).set(Buffer.from('SMF2CLIP'));
  words.forEach((w,i)=>data.setUint32(8+i*4,w));return buffer;
};
const begin=[0x00400000,0x003003c0,0x00400000,0xf0200000,0,0,0];
const stop=[0x00400000,0xf0210000,0,0,0];
const sequence=p=>U.unpack(U.write(p)).packets.filter(x=>!x.header).map(x=>x.words);
test('MIDI min-centre-max bit replication and projection consistency',()=>{
  assert.equal(X.up(0),0);assert.equal(X.up(64),0x80000000);assert.equal(X.up(127),0xffffffff);
  assert.equal(X.up(65),0x82082082);assert.equal(X.up(65,7,16),0x8208);
  assert.equal(X.up(8192,14),0x80000000);assert.equal(X.up(16383,14),0xffffffff);
  for(let i=0;i<16384;i++)assert.equal(X.up(i,14)>>>18,i);
  for(let i=0;i<128;i++){assert.equal(X.up(i)>>>25,i);assert.equal(X.up(i,7,16)>>>9,i);}
});
test('independent local voices chase precise per-note pitch and preserve shared bend',()=>{
  const a=expressive(),b=expressive(62,0,1,-1024),p=doc(a,b);
  p.tracks[0].events=[{type:'bend',beat:0,value:100},{type:'cc',number:64,value:127,beat:.7}];
  const lane=E.compile(p).lanes.get(p.tracks[0]);
  const x=lane.expression(0,1,b=>b*2,a),y=lane.expression(0,1,b=>b*2,b);
  near(x.initial.noteCents,150,.04);near(y.initial.noteCents,-150);assert.equal(x.initial.bend,100);
  assert.equal(x.initial.pressure,0);near(x.changes[0].offset,.5);near(x.changes[1].offset,1);
  const seek=lane.expression(.6,1,b=>b,a);
  near(seek.initial.cc[74],106,.5);near(seek.initial.pressure,77,.5);
  assert.equal(lane.at(.6).cc[74],undefined);
  const attr={...note(60),midi2:{attributeType:3,attribute:60*512+128}};
  near(E.lane([]).expression(.6,1,b=>b,attr).initial.noteCents,25);
});
test('members are isolated while sustaining, recycled at key boundaries, reset before reuse',()=>{
  const p=doc(expressive(60),expressive(62,.5,1),note(64,1,2));
  const old=JSON.stringify(p),report=X.render(p,{zone:'upper'});
  assert.equal(JSON.stringify(p),old);assert.equal(report.manager,15);assert.equal(report.count,2);
  const [master,a,b]=report.project.tracks;
  assert.deepEqual([master.channel,a.channel,b.channel],[15,14,13]);
  assert.deepEqual(a.notes.map(n=>n.midiNote),[60,64]);assert.deepEqual(b.notes.map(n=>n.midiNote),[62]);
  const state=E.lane(a.events).at(1);
  assert.equal(state.bend,0);assert.equal(state.pressure,0);assert.equal(state.cc[74],64);
  p.tracks[0].events=[{type:'cc',number:64,value:127,beat:.8},{type:'cc',number:64,value:0,beat:1.5}];
  E.compile(p);
  assert.equal(X.render(p).count,3);
  assert.throws(()=>X.render(p,{members:2}),/MPE/);
  assert.equal(p.tracks[0].notes[0].tail,.5);
});
test('SMF 0 & 1 restore MPE notes from explicit RPN 6 including channel 10 without touching unrelated notes',()=>{
  const p=doc(...Array.from({length:9},(_,i)=>expressive(50+i,0,1,100*i)));
  for(const format of [0,1]){
    const {project,warnings}=Midi.read(Midi.write(p,format).buffer,'mpe');
    assert(warnings.some(w=>w.includes('MPE')));
    const notes=all(project).sort((a,b)=>a.midiNote-b.midiNote);
    assert.equal(notes.length,9);
    for(const [i,n] of notes.entries()){
      assert.equal(n.expression.range,12);
      const points=n.expression.points;
      assert.equal(points.find(x=>x.type==='bend').value>>>18,8192+100*i);
      assert(points.some(x=>x.type==='cc'&&x.number===74&&x.at===.5&&x.value>>>25===106));
      assert(points.some(x=>x.type==='pressure'&&x.at===.25&&x.value>>>25===77));
    }
    assert.equal(project.tracks.find(t=>t.channel===9).patch,'0:0');
    const again=Midi.read(Midi.write(project,format).buffer);
    assert.equal(all(again.project).length,9);
  }
  const plain=doc(note(48));
  plain.tracks[0].channel=1;plain.tracks[0].events=[{type:'bend',value:999,beat:.3}];
  const copy=Midi.read(Midi.write(plain).buffer).project;
  assert(!all(copy)[0].expression);
  assert(copy.tracks[0].events.some(e=>e.type==='bend'));
});
test('manual upper-zone setup, manager pedal and member before-note pressure are chased',()=>{
  const p=doc();
  p.tracks[0].channel=15;
  p.tracks[0].events=[...X.configuration(0,3),{beat:.5,type:'cc',number:64,value:127},{beat:2,type:'cc',number:64,value:0}];
  p.tracks.push(Project.track('0:0',1,{channel:14,notes:[note(60,.25,1)],events:[
    {beat:.1,type:'pressure',value:55},{beat:1.5,type:'bend',value:-2048}
  ]}));
  const {project}=Midi.read(Midi.write(p).buffer);
  const n=all(project)[0];
  assert.equal(n.endTime,2);assert.equal(n.tail,1);assert.equal(n.expression.range,48);
  assert.equal(n.expression.points[0].value>>>25,55);near(n.expression.points[1].at,1.25/1.75);
});
test('zone overflow fails explicitly, a deliberate basic conversion drops expression without changing the score',()=>{
  const p=doc(...Array.from({length:16},(_,i)=>expressive(i+48)));
  assert.throws(()=>Midi.write(p),/MPE/);
  const {project,warnings}=X.render(p,{mode:'basic'});
  assert(warnings.length>=2);assert(!all(project).some(n=>n.expression));
  assert.equal(all(p).filter(n=>n.expression).length,16);
  assert.equal(all(Midi.read(Midi.write(project).buffer).project).length,16);
});
test('independent external big-endian UMP fixture survives JSON, secondary edits and a MIDI 2.0 rewrite',()=>{
  const bytes=raw([...begin,
    0x00400000,0x43250007,0x18200000,
    0x00400000,0x43c50001,0x19000102,
    0x00400000,0x43b50b00,0xa1456789,
    0x00400000,0x43e50000,0x88abc123,
    0x00400000,0x43d50000,0x00804abc,
    0x00400000,0x43f53c03,0,
    0x00400000,0x43953c03,0xc1337900,
    0x00400060,0x43653c00,0x90010203,
    0x00400060,0x43a53c00,0x007fffff,
    0x00400060,0x43053c4a,0xfe134567,
    0x00400060,0x43153cf1,0xabcdef01,
    0x00400060,0x43350223,0x87654321,
    0x00400060,0x43450324,0xffffffff,
    0x00400060,0x43550325,0xfffffff0,
    0x00400120,0x43853c02,0x34560123,
    ...stop]);
  const imported=U.read(bytes,'Test'),p=Project.parse(JSON.parse(Project.json(imported.project)));
  const t=p.tracks[0],n=t.notes[0],m=n.midi2;
  assert.equal(p.ppq,960);assert.equal(t.midiGroup,3);assert.equal(t.channel,5);assert.equal(t.patch,'130:25');
  assert.equal(n.startTime,0);assert.equal(n.endTime,1);
  assert.equal(m.velocity,0xc133);assert.equal(m.attribute,0x7900);assert.equal(m.attributeType,3);
  assert.equal(m.release,0x3456);assert.equal(m.releaseAttribute,0x0123);assert.equal(m.releaseType,2);
  assert.equal(n.expression.range,12.0625);
  assert.deepEqual(n.expression.points.map(x=>x.type),['manage','bend','pressure','cc','assign']);
  assert.equal(n.expression.points.at(-1).number,241);assert.equal(n.expression.points.at(-1).value,0xabcdef01);
  assert.equal(t.umpControls.length,4);
  const original=U.unpack(bytes).packets,copy=U.unpack(U.write(p)).packets.filter(x=>x.words[0]>>>28===4);
  assert.deepEqual(copy.map(x=>[x.beat,x.words]),original.map(x=>[x.beat,x.words]));
  const cc=t.events.find(e=>e.number===11);cc.value=30;n.velocity=41;
  const next=sequence(p);
  assert.equal(next.find(x=>x[0]===0x43953c03)[1]>>>16,X.up(41,7,16));
  assert.equal(next.find(x=>x[0]===0x43b50b00)[1],X.up(30));
  assert.equal(next.find(x=>x[0]===0x43853c02)[1],0x34560123);
  const basic=Midi.exchange(p);
  assert(!X.has(basic.project)&&basic.warnings.length>=2);
});
test('16-bit zero velocity is a valid MIDI 2.0 note-on and downscales to 1',()=>{
  const p=U.read(raw([...begin,0x00400000,0x40904000,0,0x004003c0,0x40804000,0xffffffff,...stop])).project;
  assert.equal(all(p)[0].velocity,1);assert.equal(all(p)[0].midi2.velocity,0);
  assert.equal(sequence(p).find(w=>w[0]===0x40904000)[1],0);
  assert.equal(all(Midi.read(Midi.write(p).buffer).project)[0].velocity,1);
});
test('multiple UMP groups never share automation and remap to unique SMF channels',()=>{
  const p=doc(expressive());
  p.tracks=[0,1].map((g,i)=>Project.track('0:0',i,{channel:3,midiGroup:g,
    events:[{type:'cc',beat:.2,number:7,value:50+35*g}],notes:[note(60+i)]}));
  const copy=U.read(U.write(p)).project,lanes=E.compile(copy).lanes;
  assert.deepEqual(copy.tracks.map(t=>lanes.get(t).at(.5).cc[7]),[50,85]);
  assert.throws(()=>Midi.assign(copy.tracks),/MIDI/);
  const smf=Midi.read(Midi.write(copy).buffer).project;
  assert.equal(new Set(smf.tracks.map(t=>t.channel)).size,2);
  assert.equal(new Set(Midi.exchange(copy).channels.values()).size,2);
});
test('per-note data follows a move and stretch, CC32 precision and repeated writes remain stable',()=>{
  const p=doc(expressive(),expressive(63));p.ppq=960;p.bpm=122;p.tempos=[{beat:1,bpm:80}];
  p.meters=[{beat:4,beatsPerMeasure:7,denominator:8,notated32:10}];
  p.tracks[0].events=[{beat:.5,type:'cc',number:7,value:64,midi2:0x81001234}];
  const first=U.write(p),copy=U.read(first).project;
  assert.deepEqual(U.write(copy),first);
  const n=all(copy)[0];n.startTime=2;n.endTime=4;
  const bytes=U.write(copy),parsed=U.read(bytes).project;
  const x=all(parsed).find(n=>n.midiNote===60).expression.points.find(x=>x.type==='pressure');
  near(x.at,.25);assert.equal(parsed.tracks[0].events.find(e=>e.number===7).midi2,0x81001234);
  assert.equal(parsed.meters[0].notated32,10);near(parsed.tempos[0].bpm,80);
  assert(U.unpack(bytes).packets.some(x=>x.beat===2.5&&x.words[0]===0x40a03c00));
});
test('DCS overflow, profile lead-in, unknown packets and all 16-bit clock resolutions are preserved',()=>{
  const packets=[{header:true,profile:true,beat:0,order:1,words:[0x30000000,0]},
    {beat:0,order:1,words:[0x20903c40]},{beat:1,order:2,words:[0x20803c20]},
    {beat:2,order:3,words:[0x50000102,0x30405060,0x708090a0,0xb0c0d0e0]}];
  const data=U.pack({ppq:65535,packets,lead:1,end:92}),p=U.read(data).project;
  assert.equal(p.ppq,32767);assert.equal(p.midi2.ppq,65535);assert.equal(p.midi2.extra.length,2);
  const copy=U.unpack(U.write(Project.parse(JSON.parse(JSON.stringify(p)))));
  assert.equal(copy.ppq,65535);assert.equal(copy.end,92);assert.equal(copy.lead,1);
  assert.deepEqual(copy.packets.at(-1).words,packets.at(-1).words);
  assert.equal(copy.packets[0].profile,true);
});
test('malformed framing and injected high-resolution JSON values fail before entering the score',()=>{
  for(const words of [[...begin],[...begin,0x40903c00,1,...stop],[0x00400000,0x00300000,...stop],
    [...begin,0x00400000,0x40903c00],[...begin,...stop,...stop],[...begin,0x00400000,...stop]]){
    assert.throws(()=>U.read(raw(words)),/MIDI 2.0/);
  }
  const p=doc(expressive());p.tracks[0].notes[0].expression.points[0].value=-1;
  assert.throws(()=>Project.parse(p),/MPE/);
  p.tracks[0].notes[0].expression.points[0].value=0;
  p.midi2={ppq:480,extra:[{beat:0,words:[0xf0210000,0,0,0]}]};
  assert.throws(()=>Project.parse(p),/UMP/);
});

test('per-note UMP follows sustained voices and resets precisely while held',()=>{
  const data=raw([...begin,0x00400000,0x40903c00,0x80000000,
    0x00400060,0x40b04000,0xffffffff,
    0x00400060,0x40803c00,0x80000000,
    0x00400060,0x40603c00,0xa0000000,
    0x00400060,0x40f03c01,0,
    0x00400060,0x40b04000,0,...stop]);
  const p=U.read(data).project,n=all(p)[0];
  near(n.endTime,.5);near(n.tail,.3);
  const lane=E.compile(p).lanes.get(p.tracks[0]);
  near(lane.expression(.35,.5,b=>b,n).initial.noteCents,1200);
  near(lane.expression(.45,.5,b=>b,n).initial.noteCents,0);
  const out=U.unpack(U.write(p)).packets.filter(e=>e.words[0]>>>28===4);
  assert.deepEqual(out.map(e=>[e.beat,e.words]),U.unpack(data).packets.map(e=>[e.beat,e.words]));
});
test('controller preceding note-on is chased once without duplicating source words',()=>{
  const data=raw([...begin,0x00400000,0x40603c00,0x85000000,0x004001e0,0x40903c00,0x80000000,
    0x004001e0,0x40803c00,0x80000000,...stop]);
  const p=U.read(data).project;
  assert.equal(all(p)[0].expression.points[0].at,0);
  assert.equal(sequence(p).filter(w=>w[0]===0x40603c00).length,1);
});
test('different bend ranges on one UMP channel are never silently flattened',()=>{
  const p=doc(expressive(55),expressive(60));p.tracks[0].notes[0].expression.range=3;
  assert.throws(()=>U.write(p),/MIDI 2.0/);
  const n=p.tracks[0].notes.pop();
  p.tracks.push(Project.track('0:0',1,{notes:[n]}));
  assert.deepEqual(all(U.read(U.write(p)).project).map(x=>x.expression.range),[3,12]);
});
test('a manager setup is written before program changes, even for an uncompiled pedal tail',()=>{
  const p=doc(expressive(),expressive(67,1,2));
  p.tracks[0].events=[{beat:.25,type:'cc',number:64,value:127},{beat:1.5,type:'cc',number:64,value:0}];
  const report=X.render(p);
  assert.equal(report.count,2);assert.equal(p.tracks[0].notes[0].endTime,1);
  assert.equal(report.project.tracks[1].notes[0].endTime,1.5);
  assert.deepEqual(Midi.messages(report.project.tracks)[0].events.slice(0,3).map(e=>e.data),[[176,101,0],[176,100,6],[176,6,2]]);
});
