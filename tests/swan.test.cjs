'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project'),SF2=require('../js/sf2');
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const Swan=require('../js/swan'),serialize=require('../tools/score.cjs');
const file=fs.readFileSync(path.join(__dirname,'../songs/swan.json'),'utf8');
const p=P.parse(JSON.parse(file)),[cello,right,left]=p.tracks;
const clock=P.clock(p),compiled=P.events.compile(p),end=168;
const tick=q=>Math.round(q*p.ppq),keyUp=P.events.keyUp;
const beat=(bar,q=0)=>(bar-1)*6+q;
const notes=(t,b)=>t.notes.filter(n=>n.startTime>=beat(b)&&n.startTime<beat(b+1));
const pitches=(t,b)=>notes(t,b).map(n=>n.midiNote);
const sec=n=>clock.seconds(n.startTime);
const gate=n=>clock.seconds(keyUp(n))-sec(n);
const mean=items=>items.reduce((a,b)=>a+b,0)/items.length;

test('Le Cygne · 圣桑本人版，G 大调 6/4，三声部各有八段可编辑片段',()=>{
  assert.equal(serialize(Swan),file);
  assert.deepEqual(P.parse(JSON.parse(P.json(p))),p);
  assert.deepEqual([p.title,p.key,p.beatsPerMeasure,p.denominator,p.clickClocks],['Le Cygne','G',6,4,72]);
  assert.deepEqual([clock.clickAt(.25),clock.clickAt(3.1)],[3,6]);
  assert.equal(compiled.end,end);assert.equal(clock.locate(end-1/p.ppq).bar,28);
  assert.ok(clock.seconds(end)>153&&clock.seconds(end)<174);
  assert.deepEqual(p.sections.map(s=>clock.locate(s.start).bar),[1,6,10,14,18,21,24,26]);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch,t.notes.length]),[[0,'0:42',113],[1,'0:0',614],[2,'0:0',305]]);
  assert.equal(new Set(p.tracks.map(t=>t.color)).size,3);
  const data=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new SF2(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  for(const t of p.tracks){
    const clips=Clips.row(t,clock);
    assert.equal(clips.length,8);assert.ok(clips.every(c=>c.mark&&c.notes.length&&!c.conflict));
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    for(const n of t.notes){
      assert.ok(Number.isInteger(n.velocity)&&n.velocity>0&&n.velocity<=127);
      assert.ok(bank.match(bank.index.get(t.patch),n.midiNote,n.velocity).length);
      assert.ok(tick(n.startTime)<tick(keyUp(n))&&n.endTime<=end);
    }
    for(const [i,e] of t.events.entries()){
      assert.ok(e.beat>=(t.events[i-1]?.beat??0)&&e.beat<=end);
      assert.ok(Number.isInteger(e.value));
    }
  }
});

test('Le Cygne · D.S. 3767 大提琴分谱，次中音谱号与连续临时记号',()=>{
  // PDF p. 3, seven systems. A tied head extends the previous key.
  // Count the tied G in 26–27 only once and retain the final full rest.
  const part=[
    [],[67,66,59,64,62,55],[57,59,60],
    [52,54,55,57,59,60,62,64,66],[71],[67,66,59,64,62,55],[58,59,61],
    [54,56,58,59,61,62,64,66,68,70],[74],[74,71,67,64,66,67],[62,64,66],
    [72,69,65,62,64,65],[60,62,64],[64,57,59,60,62,64],[66,64],
    [64,57,59,61,62,64],[65,66],[67,66,59,64,62,55],[57,59,60],
    [52,54,55,57,59,60,62,64,66],[71],[71,69,64,67,66,60],[64,62,55,57,59,55],
    [59,60,62,59],[64,64,66,62],[67],[],[]
  ];
  for(const [i,row] of part.entries())assert.deepEqual(pitches(cello,i+1),row,'大提琴 '+(i+1));
  const onsets=b=>notes(cello,b).map(n=>Math.round((n.startTime-beat(b))*2)/2);
  for(const b of [3,7,11,13,19])assert.deepEqual(onsets(b),[0,2.5,3]);
  assert.deepEqual(onsets(8),[0,1.5,2,2.5,3,3.5,4,4.5,5,5.5]);
  for(const b of [5,9])assert.ok(Math.abs(notes(cello,b)[0].endTime-beat(b,3.5))<.05);
  assert.deepEqual(onsets(25),[0,3,4,5]);
  assert.ok(Math.abs(cello.notes.at(-1).endTime-beat(27,3.5))<.05);
  for(const [i,n] of cello.notes.entries())assert.ok((cello.notes[i-1]?.endTime??0)<n.startTime);
});

test('Le Cygne · 伴奏的升降、低音下行、倚音、跨谱表与高八度终点',()=>{
  // Score p. 1. The two As in 7 are sharp. Bar 8 changes both hands
  // while keeping the F-sharp pedal note under the ascending line.
  assert.deepEqual(pitches(right,1).slice(0,4),[59,62,71,67]);
  assert.deepEqual(pitches(left,7),[43,52,58,52,43,52,42,52,58,52,42,52]);
  assert.deepEqual(pitches(right,7).slice(0,4),[61,64,73,70]);
  assert.deepEqual(pitches(right,8).slice(8,16),[59,62,71,66,58,64,70,66]);
  assert.deepEqual(pitches(left,8).slice(6),[42,49,54,49,42,49]);
  // p. 2. Both treble Cs are sharp over B-flat. The following bar
  // returns to C natural, followed by a pair of descending bass octaves.
  assert.deepEqual(pitches(right,10).slice(12,16),[61,64,73,67]);
  assert.deepEqual(pitches(left,10).slice(6),[46,50,58,50,46,50]);
  assert.deepEqual(pitches(right,11).slice(0,4),[60,62,72,67]);
  assert.deepEqual(pitches(left,12).slice(6),[44,48,56,48,44,48]);
  assert.deepEqual(pitches(right,13).slice(8,16),[58,60,70,65,58,60,70,64]);
  assert.deepEqual(pitches(left,17).slice(6),[48,36,47,35,45,33]);
  assert.deepEqual(pitches(right,17).slice(8),[60,62,69,65,60,62,69,66,60,62,71,66,60,62,72,66]);
  // p. 3. Grace D, the M.G. eighth and the reach into the high treble.
  assert.deepEqual(pitches(left,21),[43,50,55,50,41,47,40,47,56,47,40,47]);
  assert.deepEqual(pitches(right,21).slice(8,16),[59,62,71,69,62,68,74,71]);
  assert.deepEqual(pitches(right,23).slice(-3),[57,60,67]);
  assert.deepEqual(pitches(left,24),[38,50,55,59,55,62,59]);
  assert.ok(gate(notes(left,24)[0])<.13);
  assert.deepEqual(pitches(left,25),[38,50,62]);
  assert.deepEqual(pitches(right,25).slice(-2),[69,72]);
  assert.deepEqual(pitches(right,26),[88,91,100,95,86,91,98,95,83,88,95,91,83,86,95,91,76,79,88,83]);
  assert.deepEqual(pitches(left,26),[83,76,83,74,76,71,74,71,71,64]);
  assert.deepEqual(pitches(left,27),[71,62,64,59,62,59,59,52,59,50,55,50]);
  assert.deepEqual([pitches(left,28),pitches(right,28)],[[43],[59]]);
});

test('Le Cygne · 换弓留隙、揉弦、长音起落及两手相同的换踏板',()=>{
  const gap=(a,b)=>sec(b)-clock.seconds(keyUp(a));
  const [g,f,b,e]=notes(cello,2);
  assert.ok(gap(g,f)<.012&&gap(f,b)<.012&&gap(b,e)>.035);
  const high=notes(cello,8).slice(1),times=high.map(sec);
  const spacing=times.slice(1).map((t,i)=>t-times[i]);
  assert.ok(spacing.at(-1)>spacing[3]+.09);
  assert.ok(clock.tempo(beat(25,3)).bpm<clock.tempo(beat(26,2)).bpm-20);
  assert.ok(p.tempos.every((t,i)=>t.beat>(p.tempos[i-1]?.beat??0)&&t.bpm!==(p.tempos[i-1]?.bpm??p.bpm)));
  assert.ok(mean(notes(right,18).map(n=>n.velocity))<mean(notes(right,2).map(n=>n.velocity)));
  assert.ok(gate(notes(cello,21)[0])>5&&gate(notes(cello,26)[0])>8);
  const lane=compiled.lanes.get(cello),state=(b,q)=>lane.at(beat(b,q));
  assert.equal(state(2,1).range,2);
  assert.ok(state(21,4.9).cc[11]>state(21,.4).cc[11]+20);
  const swell=cello.events.filter(e=>e.type==='cc'&&e.number===1&&e.beat>=beat(21)&&e.beat<beat(22));
  const peak=Math.max(...swell.map(e=>e.value));
  assert.ok(peak>swell[0].value+4&&peak>swell.at(-1).value+4);
  assert.ok(state(21,4.9).cc[74]>state(18,1).cc[74]);
  assert.ok(state(26,2).cc[11]>state(27,3.3).cc[11]+30);
  assert.equal(state(28,1).bend,0);assert.equal(state(28,1).cc[1],0);
  const bends=cello.events.filter(e=>e.type==='bend');
  assert.ok(bends.some(e=>e.value< -400)&&bends.some(e=>e.value>200));
  assert.ok(bends.every(e=>Math.abs(e.value)<2048));
  const pedals=t=>t.events.filter(e=>e.number===64);
  assert.deepEqual(pedals(left),pedals(right));assert.ok(!pedals(cello).length);
  for(const t of [right,left]){
    assert.ok(t.notes.some(n=>n.tail>1));
    assert.equal(t.notes.at(-1).endTime,beat(28,2.75));
    for(const s of p.sections)assert.equal(compiled.lanes.get(t).at(s.end).cc[64],0);
  }
  const held=new Map();
  for(const n of [...right.notes,...left.notes].sort((a,b)=>a.startTime-b.startTime)){
    assert.ok((held.get(n.midiNote)??-1)<tick(n.startTime),'钢琴同音需先抬键');
    held.set(n.midiNote,tick(keyUp(n)));
  }
});

for(const format of [0,1])test('Le Cygne · SMF '+format+' 三个通道的演奏、弯音、表情、踏板与尾休止往返',()=>{
  const {project:q,warnings}=Midi.read(Midi.write(p,format).buffer);
  assert.deepEqual(warnings,[]);
  assert.deepEqual([q.key,q.beatsPerMeasure,q.denominator,q.clickClocks],['G',6,4,72]);
  assert.deepEqual(Sections.passages(q,end),p.sections);
  assert.equal(P.events.compile(q).end,end);
  assert.ok(Math.abs(P.clock(q).seconds(end)-clock.seconds(end))<.0002);
  const tempo=t=>[tick(t.beat),Math.round(60000000/t.bpm)];
  assert.deepEqual(q.tempos.map(tempo),p.tempos.map(tempo));
  const note=n=>[tick(n.startTime),n.midiNote,n.velocity,tick(keyUp(n)),n.release,tick(n.endTime)];
  const message=e=>[tick(e.beat),e.type,e.number,e.value];
  for(const t of p.tracks){
    const back=q.tracks.find(r=>r.channel===t.channel);
    assert.equal(back.patch,t.patch);
    assert.deepEqual(back.notes.map(note),t.notes.map(note));
    assert.deepEqual(back.events.slice(3).map(message),t.events.map(message));
  }
});
