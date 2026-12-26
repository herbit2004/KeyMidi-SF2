'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project');
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const score=require('../js/aint'),serialize=require('../tools/score.cjs');
const data=fs.readFileSync(path.join(__dirname,'../songs/aint.json'),'utf8');
const p=Project.parse(JSON.parse(data)),E=Project.events,end=320;
const bar=b=>(b-1)*4,tick=b=>Math.round(b*480);
const get=ch=>p.tracks.find(t=>t.channel===ch);

test('Ain’t Misbehavin’ · 1929 Mills 第 4–5 页两遍副歌、桥段和不同结尾',()=>{
  function staff(b,ch,rows){
    for(const [i,[slots,...pitches]] of rows.entries()){
      const from=bar(b+i);
      const notes=get(ch).notes.filter(n=>n.startTime>=from && n.startTime<from+4);
      assert.deepEqual(notes.map(n=>n.midiNote),pitches,'bar '+(b+i));
      assert.deepEqual(notes.map(n=>Math.round(2*(n.startTime-from))),[...slots].map(Number));
    }
  }
  const hook=['12345',63,65,63,70,70];
  for(const [b,ch,release] of [[1,0,67],[9,1,63],[25,0,75],[73,0,75]]){
    staff(b,ch,[hook,['1234',65,67,65,72],['123457',70,72,70,75,75,74],
      [b===73?'012356':'012357',77,75,72,67,66,65],hook,['123457',65,67,65,72,72,70],
      ['0',release],['']]);
  }
  const figure=['2345',75,72,75,72];
  for(const [b,ch] of [[17,0],[65,1]]){
    staff(b,ch,[figure,figure,figure,['2345',76,72,76,72]]);
    staff(b+4,1-ch,[['246',77,77,77],['0246',77,75,74,72],['04',70,72],['04',67,65]]);
  }
  const cadence=b=>get(0).notes.find(n=>n.startTime===bar(b)).endTime-bar(b);
  assert.ok(cadence(31)<4 && cadence(79)>6.8);
  const head=get(0).notes;
  assert.deepEqual(head.slice(0,5).map(n=>tick(n.startTime)),[295,480,775,960,1255]);
});

test('Ain’t Misbehavin’ · 第 3–4 页主歌交给吉他与单簧管，保留 B 还原及跨拍连音',()=>{
  const line=[67,70,67,71,71,71,67,70,67,71,71,71];
  for(const [ch,b,answer] of [
    [2,33,[67,70,67,71,67,74,72,67,67,72,67,72,72,72]],
    [1,41,[70,75,70,75,75,75,72,72,74,71,67,64,71,67]]
  ]){
    const notes=get(ch).notes.filter(n=>n.startTime>=bar(b) && n.startTime<bar(b+8));
    assert.deepEqual(notes.map(n=>n.midiNote),line.concat(answer));
  }
  const guitar=get(2),solo=guitar.notes.filter(n=>n.startTime>=192 && n.startTime<256);
  assert.ok(solo.length>75 && solo.some((n,i)=>n.startTime===solo[i-1]?.startTime));
  const moves=guitar.events.filter(e=>e.beat>=192 && e.beat<256);
  assert.ok(moves.some(e=>e.type==='bend' && e.value===8191));
  for(const k of [1,7,11])assert.ok(moves.some(e=>e.type==='cc' && e.number===k && e.value>0));
});

test('Ain’t Misbehavin’ · 真实刷鼓、踏板、每音匹配及分段复位，发布版 JSON 可复现',()=>{
  assert.equal(data,serialize(score));
  assert.deepEqual(Project.parse(JSON.parse(Project.json(p,p.font))),p);
  assert.equal(p.key,'Eb');assert.equal(p.tracks.length,8);
  const clock=Project.clock(p),compiled=E.compile(p);
  assert.equal(compiled.end,end);
  assert.equal(p.sections.length,10);
  assert.ok(Math.abs(clock.seconds(end)-178.92)<.01);
  const sf=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new (require('../js/sf2'))(sf.buffer.slice(sf.byteOffset,sf.byteOffset+sf.byteLength));
  assert.equal(get(9).patch,'128:40');
  assert.match(bank.match(bank.index.get(get(9).patch),38,85)[0].sample.name,/Brush/);
  const circles=get(9).notes.filter(n=>n.midiNote===40);
  assert.equal(circles.length,15);
  for(const n of circles){
    assert.ok(n.startTime>=bar(33)&&n.endTime<=bar(41));
    assert.equal(n.endTime-n.startTime,n.startTime===bar(36)+2?1:2);
    assert.ok(!get(9).notes.some(h=>h.startTime>=n.startTime && h.startTime<n.endTime &&
      [42,46,51].includes(h.midiNote)),'画圈时另一只手留给刷击');
  }
  assert.ok(get(3).notes.some(n=>n.tail>.65));
  for(const t of p.tracks){
    const clips=Clips.row(t,clock),seen=new Map(),patch=bank.index.get(t.patch);
    assert.ok(clips.every(c=>c.mark && !c.conflict && c.notes.length && c.end<=end),t.name);
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    assert.ok(new Set(t.notes.map(n=>n.velocity)).size>8);
    for(const [i,n] of t.notes.entries()){
      assert.ok(n.startTime>=0 && n.startTime<E.keyUp(n) && n.endTime<=end,t.name);
      assert.ok(bank.match(patch,n.midiNote,n.velocity).length,t.name+' '+n.midiNote);
      assert.ok((seen.get(n.midiNote)||0)<=n.startTime,t.name+' '+n.startTime);
      seen.set(n.midiNote,n.endTime);
      if(i && [0,1,2,4].includes(t.channel)){
        const prev=t.notes[i-1];
        assert.ok(prev.endTime<=n.startTime || t.channel===2 && prev.startTime===n.startTime);
      }
    }
    const lane=compiled.lanes.get(t);
    for(const s of p.sections){
      const state=lane.at(s.end-1/480);
      assert.ok(!t.notes.some(n=>n.startTime<s.end && n.endTime>s.end),t.name+' '+s.name);
      assert.equal(state.bend,0);assert.equal(state.cc[1]??0,0);assert.ok((state.cc[64]??0)<64);
    }
    assert.equal(lane.at(end).cc[11]??127,127);
  }
});

for(const format of [0,1])test('Ain’t Misbehavin’ · 两轮 SMF '+format+' 还原乐器、曲线、弹奏和时间图',()=>{
  let current=p;
  for(let i=0;i<2;i++){
    const {project:q,warnings}=Midi.read(Midi.write(current,format).buffer,p.title);
    assert.deepEqual(warnings,[]);assert.equal(q.key,p.key);assert.equal(q.tracks.length,p.tracks.length);
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.ok(Math.abs(Project.clock(q).seconds(end)-Project.clock(p).seconds(end))<.0002);
    for(const t of p.tracks){
      const u=q.tracks.find(r=>r.channel===t.channel);
      assert.equal(u.patch,t.patch);
      const shape=n=>[n.midiNote,n.velocity,tick(n.startTime),tick(E.keyUp(n)),tick(n.endTime)];
      assert.deepEqual(u.notes.map(shape),t.notes.map(shape));
      assert.deepEqual(u.events.slice(3),t.events);
    }
    current=q;
  }
});
