'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const Ports=require('../js/smf-ports'),Region=require('../js/midi-region'),Sync=require('../js/sync-core'),Session=require('../js/session');
const Output=require('../js/devices'),M2=require('../js/midi2');
const track=(...rows)=>{
  const bytes=rows.flat();
  assert.ok(bytes.length<252);
  return [77,84,114,107,0,0,0,bytes.length+4,...bytes,0,255,47,0];
};
const file=(...tracks)=>Uint8Array.from([77,84,104,100,0,0,0,6,0,+(tracks.length>1),0,tracks.length,0,96,...tracks.flat()]);
const read=bytes=>M.read(bytes.buffer).project;
const reopen=p=>P.parse(JSON.parse(P.json(p)));
const make=p=>new Session({silence(){},ctx:{currentTime:0}},()=>{},()=>{},p);
const named=n=>[0,255,9,n.length,...Buffer.from(n)];
const port=n=>[0,255,33,1,n];
const two=(expression=60)=>file(
  track(port(0),[0,192,24],[0,176,11,111],[0,144,60,89],[96,128,60,42]),
  track(port(1),[0,192,41],[0,176,11,expression],[12,144,60,92],[12,224,0,72],[24,128,60,30]));
const state=(p,t)=>P.events.compile(p).lanes.get(t).at(1);

test('Separate FF21 buses keep independent program, CC, bend and simultaneous key ownership on channel 1',()=>{
  const p=reopen(read(two())),[a,b]=p.tracks;
  assert.deepEqual([a.patch,b.patch],['0:24','0:41']);
  assert.deepEqual(p.tracks.map(t=>t.notes[0].endTime),[1,.5]);
  assert.deepEqual(p.tracks.map(t=>state(p,t).cc[11]),[111,60]);
  assert.deepEqual(p.tracks.map(t=>state(p,t).bend),[0,1024]);
  const plan=M.exchange(p);
  assert.equal(plan.channels.size,2);assert.equal(M.overlaps(plan),null);
  assert.deepEqual(M.write(plan.project),two());
  b.events.find(e=>e.number===11).value=81;
  assert.deepEqual(M.write(reopen(p)),two(81));
  assert.throws(()=>M.write(p,0),/多端口/);
  const flat=Ports.collapse(M.exchange(p));
  const q=read(M.write(flat.project,0));
  assert.deepEqual(q.tracks.map(t=>t.channel),[0,1]);
  assert.deepEqual(q.tracks.map(t=>state(q,t).cc[11]),[111,81]);
  assert.deepEqual(q.tracks.map(t=>t.notes[0].release),[42,30]);
  assert.deepEqual(p.tracks.map(t=>t.channel),[0,0]);
});
test('Explicit selection and file-only port changes keep channel automation in its own group',()=>{
  const p=read(two()),b=p.tracks[1];
  const part=Region.pick(p,[b]);
  assert.equal(part.midiFile,undefined);assert.equal(part.meta.filter(x=>x.type===33).length,1);
  const q=read(M.write(part));
  assert.equal(q.tracks[0].midiPort,1);assert.equal(q.tracks[0].events.length,3);
  const s=make(p);
  s.setChannel(b,0,4);s.commit();
  assert.equal(read(M.write(p)).tracks[1].midiPort,4);
  s.history();assert.deepEqual(M.write(s.p),two());
  s.history(true);assert.equal(s.p.tracks[1].midiPort,4);
});
test('A single track can change output port and return while the first note rings',()=>{
  const raw=file(track(port(7),[0,192,24],[0,144,62,91],port(4),[0,192,52],[0,144,62,71],
    [24,128,62,17],[0,255,33,1,7],[72,128,62,41]));
  const p=reopen(read(raw));
  assert.deepEqual(p.tracks.map(t=>[t.midiPort,t.patch,t.notes[0].release]),[[7,'0:24',41],[4,'0:52',17]]);
  assert.deepEqual(M.write(p,0),raw);
  const q=read(M.write(p,1));
  assert.deepEqual(q.tracks.map(t=>[t.midiPort,t.patch]),[[7,'0:24'],[4,'0:52']]);
});
test('FF09 device names group shared controllers without leaking hardware names to sync',()=>{
  const raw=file(track(named('Private Keys'),[0,176,11,43]),
    track(named('Private Keys'),[0,144,72,90],[96,128,72,11]),
    track(named('Second'),[0,144,72,82],[48,128,72,13]));
  const p=reopen(read(raw));
  assert.equal(state(p,p.tracks[1]).cc[11],43);
  assert.equal(state(p,p.tracks[2]).cc[11],undefined);
  assert.deepEqual(M.write(p),raw);
  const shared=Sync.capture(p,true);
  assert.ok(!JSON.stringify(shared).includes('Private Keys'));
  assert.equal(Sync.localize(shared,p).tracks[0].midiDevice,'Private Keys');
  assert.throws(()=>P.parse({...p,tracks:[{...p.tracks[0],midiDevice:null}]}),/端口/);
});
test('A physical output must choose one source bus, simulated port cannot combine both',()=>{
  const p=read(two()),s=make(p),warnings=[],sent=[];
  const out=new Output({send:msg=>sent.push(msg)},msg=>warnings.push(msg));
  out.prepare(s);assert.ok(out.blocked);assert.equal(out.messages.length,0);assert.ok(warnings[0].includes('端口'));
  out.filePort=1;out.prepare(s);out.seek(0);out.schedule(2,0,P.clock(p),0);
  assert.ok(sent.some(e=>e[0]===144&&e[2]===92));
  assert.ok(!sent.some(e=>e[0]===144&&e[2]===89));
  assert.ok(sent.every(e=>e[0]<240));
});
test('Two drum buses refuse collapse. A fresh 20-part score round-trips without sharing an instrument',()=>{
  const p=P.create();
  p.tracks=Array.from({length:20},(_,i)=>P.track((i%10===9?'128:':'0:')+i,i,{midiPort:i>=10?1:0,
    channel:i%10,notes:[{startTime:0,endTime:1,midiNote:60,velocity:92}]}));
  const q=read(M.write(p)),plan=M.exchange(q);
  assert.equal(plan.channels.size,20);assert.equal(Ports.collapse(plan),null);
  assert.deepEqual(q.tracks.map(t=>t.patch),p.tracks.map(t=>t.patch));
  const ump=M2.prepare(q);
  assert.equal(new Set(ump.routes.values()).size,20);
});
test('Named and numbered orphan Note Offs are isolated from other buses',()=>{
  const raw=file(track(port(0),[0,144,60,96],[96,128,60,11]),track(port(3),[7,128,60,45]),track(named('Test'),[8,128,60,22]));
  const p=reopen(read(raw));
  assert.equal(p.smf.orphanOffs.length,2);
  assert.deepEqual(M.write(M.exchange(p).project),raw);
});

test('A file-only SysEx on another bus cannot reroute the following key after re-export or a JSON save',()=>{
  const raw=file(track(port(2),[0,192,11],[0,144,61,80],port(4),[8,240,3,125,65,247],port(2),[50,128,61,50]));
  const p=reopen(read(raw));
  assert.equal(p.smf.sysex[0].midiPort,4);
  assert.deepEqual(M.write(p,0),raw);
  delete p.midiFile;
  for(const format of [0,1]){
    const q=read(M.write(p,format));
    assert.deepEqual(q.tracks.map(t=>[t.midiPort,t.patch,t.notes[0]?.release]),[[2,'0:11',50]]);
    assert.equal(q.smf.sysex[0].midiPort,4);
    assert.ok(!q.smf.orphanOffs);
  }
});

test('Changing projects does not retain a stale physical filter or auto-pick a new bus',()=>{
  const p=read(two()),s=make(p),out=s.output=new Output({send(){}});
  out.filePort=1;out.prepare(s);assert.equal(out.messages.filter(e=>e.note).length,1);
  s.load(reopen(p));out.prepare(s);
  assert.equal(out.filePort,null);assert.equal(out.messages.length,0);assert.ok(out.blocked);
  out.filePort=1;
  const q=read(two());q.tracks.pop();s.load(q);out.prepare(s);
  assert.equal(out.filePort,null);assert.equal(out.messages.filter(e=>e.note).length,1);
});
