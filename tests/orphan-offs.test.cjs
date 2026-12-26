'use strict';
// Short synthetic SMF fixtures. No external file is needed for these tests.
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const Session=require('../js/session'),Port=require('../js/devices');
const be=n=>[n>>8,n&255];
const part=(...events)=>{
  const data=events.flatMap(([delta,...bytes])=>[...(delta<128?[delta]:[128|delta>>7,delta&127]),...bytes]);
  data.push(0,255,47,0);
  return [77,84,114,107,0,0,...be(data.length),...data];
};
const smf=(format,ppq,...parts)=>Uint8Array.from([77,84,104,100,0,0,0,6,0,format,...be(parts.length),...be(ppq),...parts.flat()]);
const one=(...rows)=>smf(0,96,part(...rows));
const original=()=>one([0,192,0],[0,144,60,80],[96,128,60,32],[0,60,64],[96,144,61,0]);
const read=bytes=>M.read(bytes.buffer,'Fixture').project;
const round=p=>P.parse(JSON.parse(P.json(p)));
const note=(key,startTime,endTime)=>({midiNote:key,startTime,endTime,velocity:100});
const offs=p=>p.smf?.orphanOffs||[];
const safe=p=>offs(M.exchange(p).project);
const shape=e=>[e.tick,e.status,...e.data];
// Standalone inspection including running status, release velocity and ties.
function events(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out=[];
  let pos=8+view.getUint32(4),source=0;
  const byte=()=>bytes[pos++];
  const vlq=()=>{let v=0,b;do{b=byte();v=v*128+(b&127);}while(b&128);return v;};
  while(pos<view.byteLength){
    assert.equal(view.getUint32(pos),0x4d54726b);
    const end=pos+8+view.getUint32(pos+4);pos+=8;
    let tick=0,running;
    while(pos<end){
      tick+=vlq();
      let status=byte();
      if(status<128){status=running;pos--;}
      assert.ok(status>=128);
      running=status<240?status:null;
      const type=status===255?byte():null;
      const count=status>=240?vlq():[12,13].includes(status>>4)?1:2;
      const data=Array.from(bytes.subarray(pos,pos+count));pos+=count;
      out.push({source,tick,status,type,data});
    }
    assert.equal(pos,end);source++;
  }
  return out;
}
const channel=bytes=>events(bytes).filter(e=>e.status<240).map(shape);
const releases=bytes=>events(bytes).filter(e=>e.status>>4===8||e.status>>4===9&&!e.data[1]).map(shape);

test('Orphan Note Off · repeated key-up, original release velocity, running status and zero-velocity Note On survive JSON and SMF 0/1',()=>{
  const input=original(),data=M.read(input.buffer,'Test');
  assert.ok(data.warnings.some(w=>w.includes('孤立抬键')));
  const p=round(data.project),before=JSON.stringify(p);
  assert.equal(p.tracks[0].notes.length,1);
  assert.deepEqual(offs(p).map(e=>[e.beat,e.source,e.channel,e.key,e.release,!!e.zeroOn]),[[1,0,0,60,64,false],[2,0,0,61,0,true]]);
  for(const format of [0,1]){
    const bytes=M.write(M.exchange(p).project,format);
    assert.deepEqual(channel(bytes),channel(input));
    assert.equal(offs(read(bytes)).length,2);
  }
  assert.equal(JSON.stringify(p),before);
});

test('Orphan Note Off · file-only release never reaches live messages, playback plan or a simulated output device',()=>{
  const p=read(original()),events=M.messages(p.tracks).flatMap(r=>r.events);
  assert.deepEqual(events.filter(e=>e.off).map(e=>e.data),[[128,60,32]]);
  const s=new Session({silence(){}},()=>{},()=>{},p),sent=[];
  const port=new Port({send:bytes=>sent.push(Array.from(bytes))});
  port.prepare(s);sent.length=0;
  port.seek(0,Infinity);port.schedule(4,0,s.timing,0);
  assert.deepEqual(sent.filter(r=>r[0]>>4===8),[[128,60,32]]);
  assert.ok(!sent.some(r=>r[0]>>4===9 && !r[2]));
  assert.equal(s.owners.size,1);
});

test('Orphan Note Off · overlapping notes on the same output channel suppress only the risky releases, including after preview and undo',()=>{
  const p=read(original()),s=new Session({silence(){}},()=>{},()=>{},p);
  const preview=M.exchange(s.p).project;
  s.p.tracks[0].notes.push(note(60,.5,2.5));s.commit();
  const out=M.exchange(s.p);
  assert.deepEqual(offs(out.project).map(e=>e.key),[61]);
  assert.ok(out.warnings.some(w=>w.includes('可能截断')));
  for(const q of [s.p,preview,out.project])for(const f of [0,1])
    assert.ok(!releases(M.write(q,f)).some(([,,,velocity])=>velocity===64));
  assert.equal(offs(s.p).length,2);
  s.history();assert.equal(safe(s.p).length,2);
  s.history(true);assert.equal(safe(s.p).length,1);
  const second=read(original());
  second.tracks.push(P.track('0:0',1,{channel:0,notes:[note(61,0,3)]}));
  assert.deepEqual(safe(second).map(e=>e.key),[60]);
  second.tracks[1].channel=1;assert.equal(safe(second).length,2);
  second.tracks[1].channel=0;second.tracks[1].notes[0].muted=true;
  assert.equal(safe(second).length,2);
});

test('Orphan Note Off · an original same-tick reattack remains ordered, new or cross-track ties are blocked at actual SMF ticks',()=>{
  const input=one([0,192,0],[0,144,60,88],[96,128,60,8],[0,60,64],[0,144,60,92],[48,128,60,12]);
  const p=round(read(input));
  for(const f of [0,1])assert.deepEqual(channel(M.write(p,f)),channel(input));
  p.tracks[0].notes[1].startTime+=.001;
  assert.equal(safe(p).length,0,'A stale stamp in the same output tick cannot prove order');
  p.tracks[0].notes[1].startTime+=.01;assert.equal(safe(p).length,1);
  p.tracks.push(P.track('0:0',1,{channel:0,midiSource:1,notes:[{...note(60,1,2),onOrder:[1,99]}]}));
  assert.equal(safe(p).length,0,'No same-tick order guarantee across source chunks');
});

test('Orphan Note Off · pedal tails use actual key-up, all-notes-off clears the queue, unrelated channel edits stay independent',()=>{
  const input=one([0,192,0],[0,144,60,88],[48,176,64,127],[48,176,123,0],[24,128,60,46],[72,176,64,0]);
  const p=round(read(input));
  assert.equal(P.events.keyUp(p.tracks[0].notes[0]),1);
  assert.equal(p.tracks[0].notes[0].endTime,2);assert.equal(safe(p).length,1);
  assert.ok(releases(M.write(p)).some(([tick,,,v])=>tick===120&&v===46));
  p.tracks[0].channel=4;assert.equal(safe(p).length,0);
  assert.ok(!releases(M.write(p)).some(([,,,v])=>v===46));
});

test('Orphan Note Off · a projection never writes uncertain release data or changes the original JSON',()=>{
  const p=read(original()),before=JSON.stringify(p);
  for(const options of [{mix:true},{audible:true},{mix:true,audible:true}]){
    const {project,warnings}=M.exchange(p,options);
    assert.equal(offs(project).length,0);
    assert.ok(warnings.some(w=>w.includes('孤立抬键')));
    assert.deepEqual(releases(M.write(project)),[[96,128,60,32]]);
  }
  assert.equal(JSON.stringify(p),before);
});

test('Orphan Note Off · SMPTE timing and SysEx stay independent, even for an isolated release-only channel',()=>{
  const input=smf(1,0xe728,part([0,255,81,3,7,161,32]),part(
    [250,240,2,125,247],[250,132,40,11],[500,148,70,0]));
  const p=round(read(input));
  assert.equal(p.smf.division,0xe728);assert.ok(offs(p).every(e=>e.detached));
  assert.deepEqual(offs(p).map(e=>e.beat),[1,2]);
  for(const f of [0,1]){
    const bytes=M.write(p,f);
    assert.deepEqual(releases(bytes),releases(input));
    assert.deepEqual(events(bytes).filter(e=>e.status===240).map(shape),[[250,240,125,247]]);
  }
  p.tracks[0].channel=4;p.tracks[0].notes.push(note(40,.5,1.5));
  assert.deepEqual(safe(p).map(e=>e.key),[70]);
});

test('Orphan Note Off · type 2 retains unedited bytes and only the edited sequence loses its colliding release',()=>{
  const input=smf(2,96,part([0,192,0],[0,144,60,72],[96,128,60,9],[0,60,64]),
    part([0,193,1],[0,145,64,83],[48,129,64,7],[0,64,35]));
  let p=round(read(input));
  assert.deepEqual(M.write(p,2),input);
  p=M.selectSequence(p,1);assert.deepEqual(M.write(round(p),2),input);
  p.tracks[0].notes.push(note(64,.25,1));
  p=round(M.selectSequence(p,0));
  const edited=M.write(p,2);
  assert.deepEqual(M.original(p),input);
  assert.deepEqual(events(edited).filter(e=>e.source===0),events(input).filter(e=>e.source===0));
  assert.ok(!releases(edited).some(([,,,v])=>v===35));
  assert.equal(offs(M.selectSequence(p,1)).length,1);
});

test('Orphan Note Off · metadata is bounded and does not admit arbitrary status or malformed payloads',()=>{
  const p=read(original()),release=offs(p)[0];
  for(const pair of [{channel:16},{beat:-1},{beat:Infinity},{key:128},{source:65535},{order:0},{release:222},{zeroOn:true},{detached:'yes'}]){
    const q={...p,smf:{orphanOffs:[{...release,...pair}]}};
    assert.throws(()=>P.parse(q),/孤立抬键/);
    assert.throws(()=>M.write(q),/孤立抬键/);
  }
  assert.throws(()=>P.parse({...p,smf:{orphanOffs:Array(65537).fill(release)}}),/孤立抬键/);
  release.status=255;release.data=[255,47,0];
  assert.equal(round(p).smf.orphanOffs[0].status,undefined);
  assert.deepEqual(releases(M.write(p)),releases(original()));
});

test('Orphan Note Off · a program split rejoins its source track exactly once when the same channel has another owner',()=>{
  const input=smf(1,96,part([0,255,81,3,7,161,32]),
    part([0,192,0],[0,144,60,75],[96,128,60,7],[0,60,64],[96,192,4],[0,144,62,99],[96,128,62,8]),
    part([0,144,67,64],[96,128,67,33]));
  const p=round(read(input));
  assert.equal(p.tracks.filter(t=>t.midiSource===1).length,2);
  const q=M.write(M.exchange(p).project,1);
  const duplicate=events(q).filter(e=>e.status===128 && e.data[1]===64);
  assert.deepEqual(duplicate.map(e=>[e.source,e.tick]),[[1,96]]);
  assert.equal(offs(read(q)).length,1);
});

// Optional, local-only test on the supplied Mutopia sample. Keep the MIDI
// outside the tracked tests. No fixture is downloaded or written to disk.
if(process.env.KEYMIDI_ORPHAN_SAMPLE)test('Orphan Note Off · optional authorized file, 47,948 channel and selected metadata events match at the original PPQ',()=>{
  const input=Uint8Array.from(require('node:fs').readFileSync(process.env.KEYMIDI_ORPHAN_SAMPLE));
  const selected=raw=>events(raw).filter(e=>e.status!==255 || [81,88,89,5,6].includes(e.type));
  const canonical=raw=>selected(raw).map(e=>{
    const status=e.status>>4===9&&!e.data[1]?e.status-16:e.status;
    return [e.tick,status,e.type,...e.data].join(',');
  }).sort();
  const ppq=raw=>(raw[12]<<8)+raw[13];
  const expected=canonical(input),p=read(input);
  assert.equal(ppq(input),384);assert.equal(expected.length,47948);assert.equal(offs(p).length,18);
  assert.equal(releases(input).length,23299);
  assert.equal(p.tracks.reduce((count,t)=>count+t.notes.length,0),23281);
  for(const q of [p,round(p)])for(const f of [0,1]){
    const output=M.write(M.exchange(q).project,f),actual=canonical(output);
    assert.equal(ppq(output),384);assert.equal(actual.length,expected.length);
    assert.ok(actual.every((value,i)=>value===expected[i]),'MIDI channel event multiset differs, format '+f);
  }
});
