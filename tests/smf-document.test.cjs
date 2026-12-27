'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const Region=require('../js/midi-region'),Sync=require('../js/sync-core'),Session=require('../js/session');
const track=(...rows)=>{
  const bytes=rows.flat();
  assert.ok(bytes.length<256);
  return [77,84,114,107,0,0,0,bytes.length,...bytes];
};
const end=(ticks=0)=>[ticks,255,47,0];
const input=(...tracks)=>Uint8Array.from([77,84,104,100,0,0,0,6,0,+(tracks.length>1),0,tracks.length,0,96,...tracks.flat()]);
const project=bytes=>M.read(bytes.buffer).project;
const disk=p=>P.parse(JSON.parse(P.json(p)));
const saved=(p,fmt=p.midiFile.format)=>M.write(M.exchange(p).project,fmt);
const wire=(velocity=87,controller=93)=>input(
  track([0,255,32,1,4],[0,255,81,3,8,2,13],[0,255,81,3,7,161,32],[28,255,127,5,127,13,0,11,7],end(32)),
  track([0,255,3,3,234,239,210],[0,255,33,1,3],[0,255,9,3,106,107,108],
    [0,178,11,controller],[1,146,64,velocity],[34,146,64,0],[0,146,65,84],[0,146,65,0],end(6)),
  track([0,255,8,1,65],[33,255,10,3,8,125,81],[56,255,127,4,0,1,15,207],end(20)),track(end(107)));
test('Source layout · duplicate tempo, routing, named device, binary data, unknown meta, empty MTrk and zero-length pairs',()=>{
  const bytes=wire(),p=disk(project(bytes));
  assert.deepEqual(p.meta.map(e=>e.type),[32,127,33,9,8,10,127]);
  assert.equal(p.bpm,120);
  assert.deepEqual(saved(p),bytes);
  p.tracks[0].notes[0].velocity=97;p.tracks[0].events[0].value=101;
  assert.deepEqual(saved(disk(p)),wire(97,101));
  assert.deepEqual(M.original(p),bytes);
  const n=p.tracks[0].notes[1];
  n.endTime=n.startTime+.5;
  assert.equal(project(saved(p)).tracks[0].notes[1].endTime,83/96);
});
test('Source layout · untouched chunks retain running status after editing a different track',()=>{
  const file=v=>input(track([0,147,60,92,12,61,90,9,60,0,7,61,0],end(0)),
    track([0,148,72,v,36,132,72,51],end()));
  const p=project(file(80));p.tracks[1].notes[0].velocity=30;
  assert.deepEqual(saved(p),file(30));
  const extra=Uint8Array.from([...file(80).subarray(0,14),88,84,82,65,0,0,0,2,41,42,...file(80).subarray(14)]);
  assert.deepEqual(saved(project(extra)),extra);
});
test('Source layout · conductor-only file stays editable without a fake attack or an extra track',()=>{
  const file=tempo=>input(track([0,255,81,3,...tempo],[32,255,6,1,65],end(64)));
  const p=disk(project(file([7,161,32])));
  assert.equal(p.tracks[0].notes.length,0);
  assert.deepEqual(saved(p),file([7,161,32]));
  p.bpm=60;
  assert.deepEqual(saved(p),file([15,66,64]));
});
test('Source layout · explicit zero tick releases, channel mode cuts and ordinary positive note lengths are distinct',()=>{
  const bytes=input(track([0,144,60,81],[0,128,60,12],[17,144,64,70],[30,176,123,0],end()));
  const p=project(bytes);
  assert.deepEqual(saved(p),bytes);
  const n=p.tracks[0].notes[0];
  n.startTime+=.125;n.endTime+=.125;
  const q=project(saved(disk(p)));
  assert.ok(q.tracks[0].notes[0].zeroTick);
  q.tracks[0].events=[];
  assert.equal(project(saved(q)).tracks[0].notes[1].endTime,47/96);
});
test('Source layout · SysEx removal, edits and selections never restore hidden channel messages or a source archive',()=>{
  const bytes=input(track([0,240,3,125,1,247],[0,144,60,95],[25,128,60,20],end()),
    track([0,255,127,4,7,1,0,22],[0,145,71,99],[16,129,71,36],end()));
  const p=project(bytes),shared=Sync.capture(p);
  assert.equal(shared.midiFile,undefined);assert.ok(!shared.smf?.sysex);
  assert.deepEqual(Sync.localize(shared,p).midiFile,p.midiFile);
  const one=Region.pick(p,[p.tracks[0]]);
  assert.ok(!one.midiFile&&!one.meta.length);
  assert.equal(M.exchange(p,{audible:true}).project.midiFile,undefined);
  delete p.smf.sysex;
  p.tracks[1].notes[0].muted=true;
  const copy=project(saved(disk(p)));
  assert.ok(!copy.smf?.sysex);
  assert.deepEqual(copy.tracks.flatMap(t=>t.notes.map(n=>n.midiNote)),[60]);
});
test('Source layout · history shares one immutable source, undo restores the wire data, invalid archives rejected',()=>{
  const file=wire(),s=new Session({silence(){}},()=>{},()=>{},project(file));
  s.current.notes[0].velocity=72;s.commit();
  assert.equal(s.undoList[0].midiFile,s.last.midiFile);
  assert.ok(!s.last.data.includes('midiFile'));
  s.history();assert.deepEqual(saved(s.p),file);
  s.history(true);assert.deepEqual(saved(s.p),wire(72));
  for(const midiFile of [{format:0,data:'AAAA'},{format:0,data:s.p.midiFile.data},{format:1,data:'*'.repeat(64)}])
    assert.throws(()=>P.parse({...s.p,midiFile}),/MIDI/);
});
test('Type 0 collision · preserve shared expression and program while isolating a nested release; never mutate the project',()=>{
  const p=project(input(track([0,194,24],[0,146,64,82],[100,130,64,21],end()),
    track([0,178,11,99],[20,146,64,79],[50,226,3,65],[10,146,64,0],end())));
  const before=JSON.stringify(p),plan=M.exchange(p),problem=M.overlaps(plan);
  assert.deepEqual(problem.sourceChannels,[2]);assert.equal(problem.count,2);
  const split=M.isolate(plan),copy=project(M.write(split.project,0));
  assert.equal(M.overlaps(split),null);
  assert.deepEqual(copy.tracks.flatMap(t=>t.notes.map(n=>[n.velocity,n.endTime])).sort(),[[79,80/96],[82,100/96]]);
  for(const t of copy.tracks){
    assert.equal(t.patch,'0:24');
    assert.equal(t.events.find(e=>e.type==='bend').value,131);
    assert.equal(t.events.find(e=>e.number===11).value,99);
  }
  assert.equal(JSON.stringify(p),before);
  for(const t of p.tracks){t.channel=9;t.patch='128:0';}
  assert.equal(M.overlaps(M.exchange(p)).canIsolate,false);
});
