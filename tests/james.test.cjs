'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project');
const Clips=require('../js/clips'),Midi=require('../js/midi'),SF2=require('../js/sf2');
const James=require('../js/james'),serialize=require('../tools/score.cjs');
const file=fs.readFileSync(path.join(__dirname,'../songs/james.json'),'utf8');
const p=P.parse(JSON.parse(file));
const bar=i=>3*(i-1),end=bar(73),tick=x=>Math.round(x*480);
function voice(part,first,last){
  const t=p.tracks.find(t=>t.patch==='0:'+part);
  return t.notes.filter(n=>n.startTime>=bar(first) && n.startTime<bar(last+1));
}

test('St. James · 原谱第一节的起拍、连音和音高，第七节三连音，6/8 附点拍',()=>{
  const map=P.clock(p);
  assert.equal(p.key,'Cm');
  assert.equal(p.beatsPerMeasure,6);assert.equal(p.denominator,8);
  assert.equal(map.clickAt(.1),1.5);assert.equal(map.clickAt(1.6),3);
  assert.equal(map.locate(84).bar,29);
  assert.ok(map.seconds(end)>128 && map.seconds(end)<130);
  const theme=voice(59,4,12);
  assert.deepEqual(theme.map(n=>n.midiNote),[
    58,58,67,67,65,67,63,60,60,60,72,72,70,72,67,67,
    72,72,70,72,67,63,60,62,63,63,62,63,60
  ]);
  assert.deepEqual(theme.slice(0,8).map(n=>Math.round(4*(n.startTime-bar(4)))),[10,11,12,16,18,22,24,25]);
  assert.ok(theme[7].endTime-theme[7].startTime>1.8);
  const triplet=voice(59,63,63).slice(1,4);
  assert.deepEqual(triplet.map(n=>n.midiNote),[72,72,72]);
  assert.deepEqual(triplet.map(n=>tick(n.startTime-triplet[0].startTime)),[0,80,160]);
  assert.deepEqual(Array.from({length:7},(_,i)=>voice(32,13+i,13+i)[0].midiNote),[36,35,34,33,32,31,30]);
});

test('St. James · 可复现的工程，实际鼓刷音色、独奏弯音与自动化在每个段落均可安全切入',()=>{
  assert.equal(file,serialize(James));
  const bytes=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const sf=new SF2(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const compiled=P.events.compile(p),map=P.clock(p);
  assert.equal(compiled.end,end);assert.equal(p.sections.length,10);
  assert.equal(p.tracks.length,8);
  const kit=p.tracks.find(t=>t.channel===9);
  assert.equal(kit.patch,'128:40');
  const circles=kit.notes.filter(n=>n.midiNote===40);
  assert.deepEqual(circles.map(n=>map.locate(n.startTime).bar),[2,3,4,45,46,47,48,49,50,51,52]);
  for(const n of circles){
    const b=map.locate(n.startTime).bar;
    assert.equal(n.endTime-n.startTime,b===4 || b===52?1.5:3);
    assert.ok(!kit.notes.some(h=>h.startTime>=n.startTime && h.startTime<n.endTime &&
      [42,46,51].includes(h.midiNote)),'保留刷奏，手鼓和踩镲分开');
  }
  assert.ok(p.tracks.find(t=>t.patch==='0:26').events.some(e=>e.type==='bend' && e.value===8191));
  assert.ok(voice(4,72,72).every(n=>n.tail>1 && n.endTime===end));
  assert.deepEqual(P.parse(JSON.parse(P.json(p,p.font))),p);
  for(const t of p.tracks){
    const clips=Clips.row(t,map),ends=new Map();
    assert.ok(clips.every(c=>c.mark && c.notes.length && !c.conflict && c.end<=end));
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    for(const n of t.notes){
      assert.ok(sf.match(sf.index.get(t.patch),n.midiNote,n.velocity).length);
      assert.ok(n.startTime>=(ends.get(n.midiNote)??0) && n.startTime<P.events.keyUp(n) && n.endTime<=end,t.name);
      ends.set(n.midiNote,n.endTime);
    }
    for(const c of p.sections){
      const state=compiled.lanes.get(t).at(c.end);
      assert.equal(state.bend,0);assert.equal(state.cc[1]??0,0);
      assert.ok((state.cc[64]??0)<64);
      assert.ok(!t.notes.some(n=>n.startTime<c.end && n.endTime>c.end));
    }
  }
});

for(const format of [0,1])test('St. James · SMF '+format+' 保留分轨、时值、表情、拍号和段落',()=>{
  const {project:q,warnings}=Midi.read(Midi.write(p,format).buffer);
  assert.deepEqual(warnings,[]);assert.equal(q.key,p.key);
  assert.equal(q.clickClocks,36);assert.equal(q.markers.length,p.sections.length);
  assert.ok(Math.abs(P.clock(q).seconds(end)-P.clock(p).seconds(end))<.0002);
  const shape=n=>[n.midiNote,n.velocity,tick(n.startTime),tick(P.events.keyUp(n)),tick(n.endTime)];
  for(const t of p.tracks){
    const r=q.tracks.find(x=>x.channel===t.channel);
    assert.equal(r.patch,t.patch);
    assert.deepEqual(r.notes.map(shape),t.notes.map(shape));
    assert.deepEqual(r.events.slice(3),t.events);
  }
});
