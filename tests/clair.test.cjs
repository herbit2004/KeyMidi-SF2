'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project'),SF2=require('../js/sf2');
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const Clair=require('../js/clair'),serialize=require('../tools/score.cjs');
const file=fs.readFileSync(path.join(__dirname,'../songs/clair.json'),'utf8');
const p=P.parse(JSON.parse(file)),[right,left]=p.tracks;
const c=P.clock(p),compiled=P.events.compile(p),end=324;
const tick=x=>Math.round(x*p.ppq),keyUp=P.events.keyUp;
const at=(bar,slot=0)=>(bar-1)*4.5+slot/4;
function notes(track,bar,slot){
  const b=at(bar,slot);
  if(slot==null)return track.notes.filter(n=>n.startTime>=b&&n.startTime<b+4.5);
  return track.notes.filter(n=>Math.abs(n.startTime-b)<.065);
}
const pitches=(...args)=>notes(...args).map(n=>n.midiNote);
const chord=(...args)=>pitches(...args).sort((a,b)=>a-b);

test('Clair de lune · 1905 初版六页、72 小节和复拍节拍器',()=>{
  assert.equal(serialize(Clair),file);
  assert.deepEqual(P.parse(JSON.parse(P.json(p))),p);
  assert.equal(p.title,'Clair de lune');
  assert.deepEqual([p.key,p.beatsPerMeasure,p.denominator,p.clickClocks],['Db',9,8,36]);
  assert.deepEqual(c.keys.map(k=>[k.beat,k.key]),[[0,'Db'],[at(37),'E'],[at(43),'Db']]);
  assert.deepEqual([c.clickAt(.1),c.clickAt(1.51),c.clickAt(3.01)],[1.5,3,4.5]);
  assert.equal(compiled.end,end);assert.equal(c.locate(end-1/p.ppq).bar,72);
  assert.deepEqual(p.sections.map(s=>c.locate(s.start).bar),[1,9,15,19,27,37,43,51,59,66]);
  assert.ok(c.seconds(end)>310&&c.seconds(end)<328);
  assert.ok(p.tempos.length>170);
  for(const [i,t] of p.tempos.entries()){
    assert.ok(t.beat>(p.tempos[i-1]?.beat??0));
    assert.equal(t.beat%1.5,0);assert.notEqual(t.bpm,p.tempos[i-1]?.bpm??p.bpm);
  }
  assert.ok(c.tempo(at(39)).bpm>c.tempo(at(27)).bpm);
  assert.ok(c.tempo(at(70)).bpm<c.tempo(at(1)).bpm);
  for(let bar=1;bar<=72;bar++)assert.ok(p.tracks.some(t=>notes(t,bar).length),'空小节 '+bar);
});

test('Clair de lune · 弱起、二连音、转部和再现均按谱面音区',()=>{
  // Fromont pp. 14–15. No ghost attack on the first eighth rest or
  // across ties. The Ab in the opening chromatic inner voice becomes A.
  assert.deepEqual(pitches(left,1),[65,68]);
  assert.ok(left.notes[0].startTime>=.5&&left.notes[0].startTime<.55);
  assert.deepEqual(pitches(right,1),[77,80,73,77]);
  assert.deepEqual(pitches(left,2),[66,69]);
  assert.deepEqual(chord(right,2,0),[]);
  assert.ok(keyUp(notes(right,1).at(-1))>at(2,1.5));
  assert.deepEqual(notes(right,3).map(n=>Math.round((n.startTime-at(3))*4)),[2,2,4,4,6,6,9,15]);
  for(const bar of [9,59])assert.deepEqual(chord(left,bar,2),[53,56]);
  assert.deepEqual(chord(left,15,0),[27,39]);
  assert.deepEqual(chord(right,15,3),[77,82,89]);
  assert.deepEqual(chord(right,18,8.44),[87]);
  assert.deepEqual(chord(right,19,0),[]);
  assert.deepEqual(chord(right,19,9),[72,84]);
  assert.deepEqual(pitches(right,25),[80,85,92,80,85,92]);
  assert.deepEqual(pitches(right,26),[80,85,92,68,75,80]);
  // pp. 16–17. Cross-staff rolls, a held bass, four sharps and Calmato.
  assert.deepEqual(pitches(left,27),[37,44,49,53,56,61,41,48,53,56,60,65,44,52,56,59,64,68]);
  assert.deepEqual(chord(right,30,8),[65]);assert.deepEqual(chord(right,30,10),[61]);
  assert.deepEqual(chord(right,37,0),[85]);assert.deepEqual(chord(right,39,16),[97]);
  assert.deepEqual(chord(left,41,12),[64]);
  assert.ok(keyUp(notes(left,41,0)[0])>at(41,16));
  assert.deepEqual(pitches(left,43),Array(9).fill([44,51]).flat());
  // pp. 18–19. The 8va covers only the upper staff, then stops at 54.
  assert.deepEqual(pitches(right,51),[89,92,89]);assert.deepEqual(pitches(left,51),[65,68,72,77,80,84,65]);
  assert.deepEqual(chord(right,54,2),[80,84]);assert.deepEqual(chord(right,55,2),[78,82]);
  assert.deepEqual(pitches(left,63),[41]);assert.ok(keyUp(notes(left,63)[0])>at(63,17));
  assert.deepEqual(pitches(left,71),[37,44,49,53,56,61,65,68,73,77,80,85]);
  const last=[...notes(left,72),...notes(right,72)];
  assert.deepEqual(last.map(n=>n.midiNote),[61,68,73,77,80,85,89,92]);
  assert.ok(last.every((n,i)=>!i||n.startTime>last[i-1].startTime));
  assert.ok(last.every(n=>n.endTime===at(72,12)));
});

test('Clair de lune · 同一台钢琴、分手编辑、音头力度、踏板换气与长音补偿',()=>{
  assert.deepEqual(p.tracks.map(t=>[t.patch,t.channel]),[['0:0',0],['0:0',1]]);
  assert.notEqual(left.color,right.color);
  const data=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new SF2(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  const all=p.tracks.flatMap(t=>t.notes).sort((a,b)=>a.startTime-b.startTime),held=new Map();
  assert.deepEqual(p.tracks.map(t=>t.notes.length),[660,830]);
  const used=new Set();
  for(const n of all){
    assert.ok(bank.match(bank.index.get('0:0'),n.midiNote,n.velocity).length);
    assert.ok(Number.isInteger(n.velocity)&&n.velocity>0&&n.velocity<128);
    assert.ok(tick(keyUp(n))>tick(n.startTime)&&n.endTime<=end);
    assert.ok((held.get(n.midiNote)??-1)<tick(n.startTime),'同一琴键应先抬起 '+n.midiNote);
    held.set(n.midiNote,tick(keyUp(n)));used.add(n.velocity);
  }
  assert.ok(used.size>40);
  assert.ok(notes(right,1)[1].velocity>notes(right,1)[0].velocity);
  assert.ok(Math.max(...notes(right,41).map(n=>n.velocity))>Math.max(...notes(right,72).map(n=>n.velocity))+30);
  const pedals=t=>t.events.filter(e=>e.number===64||e.number===67);
  assert.deepEqual(pedals(left),pedals(right));
  for(const t of p.tracks){
    const clips=Clips.row(t,c),lane=compiled.lanes.get(t);
    assert.ok(clips.length===10&&clips.every(x=>x.mark&&x.notes.length&&!x.conflict));
    assert.equal(clips.flatMap(x=>x.events).length,t.events.length);
    assert.equal(clips.flatMap(x=>x.notes).length,t.notes.length);
    assert.ok(t.events.every(e=>e.type==='cc'));
    assert.ok(t.notes.some(n=>n.tail>1));
    assert.deepEqual([1,19,43,73].map(b=>lane.at(at(b)).cc[67]),[127,0,127,0]);
    for(const section of p.sections)assert.equal(lane.at(section.end).cc[64],0);
    for(const b of [2,4]){
      const v=x=>lane.at(at(b,x)).cc[11];
      assert.ok(v(16)>v(10)&&v(10)>v(6));
      assert.ok(!notes(t,b).some(n=>n.startTime>=at(b,7)));
    }
  }
});

for(const format of [0,1])test('Clair de lune · SMF '+format+' 保留转调、踏板、物理抬键、表情和尾休止',()=>{
  const {project:q,warnings}=Midi.read(Midi.write(p,format).buffer);
  assert.deepEqual(warnings,[]);
  assert.deepEqual([q.key,q.beatsPerMeasure,q.denominator,q.clickClocks],['Db',9,8,36]);
  assert.deepEqual(P.clock(q).keys.map(k=>[k.beat,k.key]),c.keys.map(k=>[k.beat,k.key]));
  assert.deepEqual(Sections.passages(q,end),p.sections);
  assert.equal(P.events.compile(q).end,end);
  assert.ok(Math.abs(P.clock(q).seconds(end)-c.seconds(end))<.0002);
  const key=n=>[tick(n.startTime),n.midiNote,n.velocity,tick(keyUp(n)),n.release,tick(n.endTime)];
  for(const t of p.tracks){
    const back=q.tracks.find(r=>r.channel===t.channel);
    assert.equal(back.patch,'0:0');
    assert.deepEqual(back.notes.map(key),t.notes.map(key));
    // Imported CC64 lifts sharing a tick with key-ups carry local
    // midiOrder metadata. Compare the actual event times, bytes and order.
    const message=e=>[tick(e.beat),e.type,e.number,e.value];
    assert.deepEqual(back.events.slice(3).map(message),t.events.map(message));
  }
});
