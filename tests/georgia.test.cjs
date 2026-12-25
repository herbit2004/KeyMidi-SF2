'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project'),SF2=require('../js/sf2');
const Clips=require('../js/clips'),Midi=require('../js/midi'),Sections=require('../js/sections');
const Georgia=require('../js/georgia'),serialize=require('../tools/score.cjs');
const file=fs.readFileSync(path.join(__dirname,'../songs/georgia.json'),'utf8');
const p=P.parse(JSON.parse(file)),end=336;
const tick=beat=>Math.round(beat*p.ppq),bar=i=>4*(i-1);
function notes(program,first,last){
  const t=p.tracks.find(t=>t.patch==='0:'+program);
  return t.notes.filter(n=>n.startTime>=bar(first)&&n.startTime<bar(last+1));
}
function pitches(program,first,last){
  return notes(program,first,last).map(n=>n.midiNote);
}

test('Georgia · Southern Music 1930 序唱、AABA、回应句、还原 B 和两种结尾逐音核对',()=>{
  assert.equal(p.key,'F');assert.equal(p.beatsPerMeasure,2);assert.equal(p.denominator,2);
  assert.equal(P.clock(p).clickAt(.1),2);
  const verse=[69,69,69,60,69,69,69,61,69,69,70,66,69,67,72,69,72,69,67,65,69,74,62,69,69];
  assert.deepEqual(pitches(26,5,12),[...verse,65,72]);
  assert.deepEqual(pitches(65,13,20),[...verse,65]);
  const opening=[69,72,69,67,69,74,69,67,65,67,69,72,76,74,70];
  assert.deepEqual(pitches(65,21,27),[...opening,74,69,67,72]);
  assert.deepEqual(pitches(73,28,28),[74,74,74,74,68]);
  const ending=[...opening,62,69,69,65];
  for(const b of [29,45,77])assert.deepEqual(pitches(65,b,b+7),ending);
  const bridge=[62,65,67,69,65,62,65,62,65,67,69,72,69,71,62,65,67,69,72,74,76,74,72,69,72,72,69,67];
  assert.deepEqual([...pitches(73,37,40).map(n=>n-12),...pitches(65,41,44)],bridge);
  assert.deepEqual(pitches(65,69,76),bridge);
  assert.deepEqual(notes(65,21,23).map(n=>Math.round((n.startTime-bar(21))*4)),[0,2,16,18,36,40,44]);
  const close=b=>notes(65,b,b+1)[0].endTime-bar(b);
  assert.ok(close(35)>4.5 && close(35)<5);
  assert.ok(close(51)>3 && close(51)<4);
  assert.ok(close(83)>6.5 && close(83)<7.1);
});

test('Georgia · 八轨音色、十六小节吉他独奏、尾奏踏板、曲线和片段',()=>{
  assert.equal(serialize(Georgia),file);
  assert.deepEqual(P.parse(JSON.parse(P.json(p,p.font))),p);
  const sf=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new SF2(sf.buffer.slice(sf.byteOffset,sf.byteOffset+sf.byteLength));
  const compiled=P.events.compile(p),clock=P.clock(p);
  assert.equal(p.tracks.length,8);assert.equal(compiled.end,end);
  assert.equal(p.sections.length,11);
  assert.ok(clock.seconds(end)>223 && clock.seconds(end)<225);
  assert.equal(p.tracks.find(t=>t.channel===9).patch,'128:0');
  const solo=notes(26,53,68);
  assert.ok(solo.length>100 && solo.some((n,i)=>solo[i-1]?.startTime===n.startTime));
  const lane=p.tracks.find(t=>t.patch==='0:26').events.filter(e=>e.beat>=bar(53) && e.beat<bar(69));
  assert.ok(lane.some(e=>e.type==='bend' && e.value===8191));
  assert.ok(lane.some(e=>e.type==='bend' && e.value<=-4000));
  assert.ok(notes(4,84,84).some(n=>n.endTime===end && n.tail>1));
  for(const t of p.tracks){
    const clips=Clips.row(t,clock),last=new Map();
    assert.ok(clips.every(c=>c.mark && c.notes.length && !c.conflict && c.end<=end),t.name);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    for(const n of t.notes){
      assert.ok(bank.match(bank.index.get(t.patch),n.midiNote,n.velocity).length,t.name);
      assert.ok(n.startTime>=(last.get(n.midiNote)??0) && n.startTime<P.events.keyUp(n) && n.endTime<=end,t.name);
      last.set(n.midiNote,n.endTime);
    }
    for(const c of p.sections){
      const state=compiled.lanes.get(t).at(c.end);
      assert.equal(state.bend,0);assert.equal(state.cc[1]??0,0);
      assert.ok((state.cc[64]??0)<64);
      assert.ok(!t.notes.some(n=>n.startTime<c.end && n.endTime>c.end));
    }
  }
});

for(const format of [0,1])test('Georgia · 标准 MIDI '+format+' 逐轨重读保留节拍、音色与表情曲线',()=>{
  const {project:q,warnings}=Midi.read(Midi.write(p,format).buffer);
  assert.deepEqual(warnings,[]);assert.equal(q.key,p.key);
  assert.equal(q.beatsPerMeasure,2);assert.equal(q.denominator,2);
  assert.deepEqual(Sections.passages(q,end),p.sections);
  assert.ok(Math.abs(P.clock(q).seconds(end)-P.clock(p).seconds(end))<.0002);
  const shape=n=>[n.midiNote,n.velocity,tick(n.startTime),tick(P.events.keyUp(n)),tick(n.endTime)];
  for(const t of p.tracks){
    const r=q.tracks.find(x=>x.channel===t.channel);
    assert.equal(r.patch,t.patch);
    assert.deepEqual(r.notes.map(shape),t.notes.map(shape));
    assert.deepEqual(r.events.slice(3),t.events);
  }
});
