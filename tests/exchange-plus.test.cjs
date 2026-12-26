'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),Midi=global.Midi=require('../js/midi');
const X=require('../js/smf-extra'),Lyrics=require('../js/lyrics'),Port=require('../js/devices'),Session=require('../js/session');
const u16=n=>[n>>8,n&255],u32=n=>[...u16(n>>>16),...u16(n&65535)];
const vlq=n=>{const out=[n&127];while(n>>>=7)out.unshift(128|(n&127));return out;};
const text=s=>Array.from(new TextEncoder().encode(s));
const event=(tick,...data)=>[...vlq(tick),...data];
const label=(tick,type,value)=>event(tick,255,type,...vlq(text(value).length),...text(value));
const tempo=(tick,us)=>event(tick,255,81,3,us>>16,(us>>8)&255,us&255);
const packet=(tick,status,data)=>event(tick,status,...vlq(data.length),...data);
const track=(...rows)=>{const data=rows.flat();return [...text('MTrk'),...u32(data.length),...data];};
const smf=(format,division,...chunks)=>new Uint8Array([...text('MThd'),...u32(6),...u16(format),...u16(chunks.length),...u16(division),...chunks.flat()]);
const eot=tick=>event(tick,255,47,0);
const read=bytes=>Midi.read(bytes.buffer,'Test').project;
const round=p=>P.parse(JSON.parse(P.json(p)));
const close=(a,b,d=1e-8)=>assert.ok(Math.abs(a-b)<d,a+' ≠ '+b);
// Inspect output ticks without calling the production MIDI reader.
function inspect(bytes){
  const view=new DataView(bytes.buffer),chunks=[];
  let i=8+view.getUint32(4);
  const byte=()=>bytes[i++];
  const variable=()=>{let n=0,x;do{x=byte();n=(n<<7)+(x&127);}while(x&128);return n;};
  while(i<bytes.length){
    const length=view.getUint32(i+4);i+=8;const end=i+length;
    let tick=0;const events=[];
    while(i<end){
      tick+=variable();
      const status=byte(),type=status===255?byte():null;
      const n=status>=240?variable():[12,13].includes(status>>4)?1:2;
      events.push({tick,status,type,data:Array.from(bytes.subarray(i,i+n))});i+=n;
    }
    assert.equal(i,end);chunks.push(events);
  }
  return chunks;
}
test('F0, F7 continuation and arbitrary F7 escape survive JSON + SMF without entering playback or output',()=>{
  const body=[0x7d,...Array.from({length:129},(_,i)=>i&127)];
  const bytes=smf(1,96,track(tempo(0,500000),eot(384)),track(
    packet(0,240,body),packet(48,247,[0x23,247]),event(48,144,62,91),
    packet(0,247,[248,250,252,255,0]),event(96,128,62,44),packet(0,240,[0x7d,247]),eot(0)));
  const p=round(read(bytes)),expected=inspect(bytes).flat().filter(e=>[240,247].includes(e.status));
  assert.deepEqual(p.smf.sysex.map(e=>e.status),[240,247,247,240]);
  for(const format of [0,1]){
    const written=Midi.write(p,format);
    assert.deepEqual(inspect(written).flat().filter(e=>[240,247].includes(e.status)),expected);
    assert.deepEqual(inspect(written).flat().filter(e=>e.tick===96&&e.status!==255).map(x=>x.status),[144,247]);
    assert.equal(read(written).smf.sysex.length,4);
  }
  const s=new Session({silence(){}},()=>{},()=>{},p),sent=[],port=new Port({send:d=>sent.push(d)});
  const original=X.decode;X.decode=()=>{throw Error('file-only data was decoded by playback');};
  try{
    port.prepare(s);port.seek(0,Infinity);port.schedule(5,0,s.timing,0);
    port.send([240,125,247]);port.send([247,252]);port.stop();
    assert.ok(sent.length>0 && sent.every(d=>d[0]>=128&&d[0]<240));
    for(const row of Midi.messages(p.tracks))for(const m of row.events)assert.ok(m.data[0]<240);
  }finally{X.decode=original;}
});
test('SysEx-only clips round-trip, and invalid lengths, base64 and packet types are rejected',()=>{
  const bytes=smf(0,96,track(packet(0,240,[125,1,247]),packet(20,247,[]),eot(0)));
  const p=read(bytes);assert.equal(p.tracks[0].notes.length,0);
  const events=inspect(Midi.write(p,0))[0].filter(e=>[240,247].includes(e.status));
  assert.deepEqual(events.map(e=>e.data),[[125,1,247],[]]);
  for(const fields of [{data:'***='},{status:144},{beat:-1},{order:0},{source:65535}]){
    const bad=structuredClone(p);Object.assign(bad.smf.sysex[0],fields);assert.throws(()=>P.parse(bad),/SysEx|附加/);
  }
  const malformed=smf(0,96,track(event(0,240,100,125,247),eot(0)));assert.throws(()=>read(malformed),/MIDI/);
});
for(const code of [-24,-25,-29,-30])test('SMPTE '+code+' absolute ticks with conductor tempo, pedals, lyrics, offset and track ending',()=>{
  const division=((code&255)<<8)|40,rate=(code===-29?30000/1001:-code)*40;
  const bytes=smf(1,division,track(event(0,255,84,5,0,1,2,3,4),tempo(0,500000),tempo(500,1000000),
    event(0,255,88,4,3,2,24,8),label(250,6,'A'),eot(1250)),track(
    event(250,144,60,80),label(250,5,'abc'),event(0,176,64,127),event(250,128,60,55),
    packet(125,247,[248,250,252]),event(125,176,64,0),eot(500)));
  const p=round(read(bytes)),clock=P.clock(p),t=p.tracks[0],n=t.notes[0];
  assert.equal(p.smf.division,division);assert.equal(p.ppq,480);
  close(n.startTime,500/rate);close(n.endTime,1500/rate);
  close(clock.seconds(P.events.keyUp(n)),750/rate);close(clock.seconds(n.endTime),1000/rate);
  close(clock.seconds(p.tempos[0].beat),500/rate);close(clock.seconds(p.meters[0].beat),500/rate);
  close(clock.seconds(p.markers[0].beat),750/rate);close(clock.seconds(p.smf.sysex[0].beat),875/rate);
  close(clock.seconds(Lyrics.get(p)[0].beat),500/rate);close(clock.seconds(p.midiEnd),2000/rate);
  close(clock.seconds(t.midiEnd),1500/rate);
  for(const fmt of [0,1]){
    const out=Midi.write(p,fmt),q=read(out),events=inspect(out).flat();
    assert.equal(new DataView(out.buffer).getUint16(12),division);
    assert.equal(events.find(e=>e.status===144).tick,250);
    assert.equal(events.find(e=>e.status===128).tick,750);
    assert.equal(events.find(e=>e.type===5).tick,500);
    assert.deepEqual(events.find(e=>e.type===84).data,[0,1,2,3,4]);
    assert.equal(events.find(e=>e.status===247).tick,875);
    close(P.clock(q).seconds(q.tracks[0].notes[0].endTime),1000/rate);
  }
});
test('SMPTE one-tick and same-tick event ordering survive tempo changes and edits',()=>{
  const p=read(smf(0,0xe728,track(tempo(0,1000000),event(1,144,60,96),event(0,176,66,127),
    event(1,128,60,0),event(998,176,66,0),eot(0))));
  assert.equal(p.tracks[0].notes[0].endTime,1);
  let data=inspect(Midi.write(p,0))[0];
  assert.deepEqual(data.filter(e=>e.tick===1).map(e=>e.status),[144,176]);
  assert.equal(data.find(e=>e.status===128).tick,2);
  p.bpm=120;data=inspect(Midi.write(p,0))[0];
  assert.equal(data.find(e=>e.status===176&&e.data[0]===66&&e.data[1]===0).tick,500);
  for(const d of [0,0xe700,0xe128,0xff08])assert.throws(()=>read(smf(0,d,track(eot(0)))),/时间制/);
});
function pair(division=96){
  return smf(2,division,
    track(label(0,3,'A'),event(0,255,0,2,0,1),tempo(0,500000),event(0,192,4),event(0,144,62,95),
      event(96,62,0),packet(0,240,[125,247]),eot(96)),
    track(label(0,3,'B'),tempo(0,1000000),label(0,5,'two'),event(0,144,73,55),event(48,128,73,22),eot(0)));
}
test('Type 2 reads each pattern independently and round-trips untouched bytes from either selection',()=>{
  const bytes=pair(),out=Midi.read(bytes.buffer,'pair'),p=out.project;
  assert.equal(out.format,2);assert.deepEqual(out.sequences,['A','B']);
  assert.equal(p.bpm,120);assert.equal(p.tracks[0].patch,'0:4');assert.equal(p.tracks[0].notes.length,1);
  assert.deepEqual(Midi.write(round(p),2),bytes);
  const q=round(Midi.selectSequence(p,1));
  assert.equal(q.bpm,60);assert.equal(q.tracks[0].patch,'0:0');
  assert.deepEqual(q.tracks[0].notes.map(n=>n.midiNote),[73]);
  assert.equal(q.smf.sysex,undefined);assert.equal(Lyrics.get(q).length,1);
  assert.deepEqual(Midi.write(q,2),bytes);assert.deepEqual(Midi.original(q),bytes);
  assert.equal(Midi.read(bytes.buffer,'pair',1).project.tracks[0].notes[0].midiNote,73);
  assert.throws(()=>Midi.selectSequence(p,2),/序列/);
});
test('Type 2 edited pattern persists across switches, JSON, SMPTE and export; siblings and original stay byte-identical',()=>{
  for(const division of [96,0xe728]){
    const bytes=pair(division),p=read(bytes);
    const boundary=22+new DataView(bytes.buffer).getUint32(18);
    const q=Midi.selectSequence(p,1);
    q.tracks[0].notes[0].velocity=101;
    Lyrics.edit(q,Lyrics.get(q)[0],.25,'new');
    const first=round(Midi.selectSequence(q,0));
    assert.equal(first.smf.sequence.edits.length,1);
    assert.deepEqual(Midi.original(first),bytes);
    const written=Midi.write(first,2);
    assert.deepEqual(written.subarray(0,boundary),bytes.subarray(0,boundary));
    const second=Midi.selectSequence(read(written),1);
    assert.equal(second.tracks[0].notes[0].velocity,101);
    assert.equal(Lyrics.decode(Lyrics.get(second)[0]),'new');
    assert.equal(Midi.selectSequence(first,1).tracks[0].notes[0].velocity,101);
    const bad=structuredClone(first);
    bad.smf.sequence.edits[0].project.smf={sequence:{}};
    assert.throws(()=>round(bad),/序列/);
  }
});
test('Lyrics keep source bytes on timestamp-only edits, handle Unicode, same-time events, seeks and deletion',()=>{
  const p=P.create();p.meta=[{beat:0,type:89,data:[0,0]},{beat:1,type:5,source:2,data:[0xe9,13]}];
  const first=Lyrics.get(p)[0],moved=Lyrics.edit(p,first,1.25,Lyrics.decode(first).replace(/\r/g,'\n'));
  assert.deepEqual(moved.data,first.data);assert.equal(moved.source,2);
  Lyrics.edit(p,null,1.25,'甲');Lyrics.edit(p,null,4,'乙');
  const rows=Lyrics.groups(p);
  assert.equal(rows.length,2);assert.equal(rows[0].events.length,2);
  assert.equal(Lyrics.at(rows,1),-1);assert.equal(Lyrics.at(rows,1.25),0);assert.equal(Lyrics.at(rows,10),1);
  assert.equal(Lyrics.stamp(59.9999),'01:00.000');assert.equal(Lyrics.seconds('03:07.2'),187.2);
  assert.throws(()=>Lyrics.seconds('1:99'),/分秒/);
  assert.throws(()=>Lyrics.edit(p,null,-1,'x'),/位置/);
  assert.throws(()=>Lyrics.edit(p,null,1,'x'.repeat(8193)),/8192/);
  Lyrics.remove(p,moved);assert.equal(p.meta[0].type,89);
  assert.deepEqual(Lyrics.get(read(Midi.write(round(p),1))).map(Lyrics.decode),['甲','乙']);
});
