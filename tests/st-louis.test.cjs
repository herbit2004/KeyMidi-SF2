'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project');
const Clips=require('../js/clips'),Sections=require('../js/sections'),Midi=require('../js/midi');
const score=require('../js/st-louis'),serialize=require('../tools/score.cjs');
const sf=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
const bank=new (require('../js/sf2'))(sf.buffer.slice(sf.byteOffset,sf.byteOffset+sf.byteLength));
const ticks=b=>Math.round(480*b);
const E=Project.events,p=score.create(Project),end=320;

test('St. Louis Blues · 80 小节、两次调号变化，发布数据可重现且保存无损',()=>{
  assert.equal(fs.readFileSync(path.join(__dirname,'../songs/st-louis.json'),'utf8'),serialize(score));
  assert.deepEqual(Project.parse(JSON.parse(Project.json(p,'TimGM6mb.sf2'))),{...p,font:'TimGM6mb.sf2'});
  assert.deepEqual(p,score.create(Project));
  assert.equal(p.tracks.length,8);
  assert.equal(new Set(p.tracks.map(t=>t.channel)).size,8);
  assert.equal(p.tracks.find(t=>t.channel===9).patch,'128:0');
  const map=Project.clock(p);
  assert.deepEqual(map.keys.map(k=>[k.beat,k.key]),[[0,'G'],[112,'Gm'],[176,'G']]);
  assert.deepEqual(p.sections.map(s=>s.start),[0,16,64,112,144,176,224,272,304]);
  assert.ok(Math.abs(map.seconds(end)-186.04)<.01);
  assert.equal(E.compile(p).end,end);
});
test('St. Louis Blues · 1914 年孟菲斯版 The St. L. B. 4 第 2–5 页旋律与连线',()=>{
  // Each digit is a written sixteenth. In bar 40 the mute finishes
  // answering the sax before picking up the vocal on the fourth beat.
  function staff(b,channel,rows){
    const t=p.tracks.find(t=>t.channel===channel);
    rows.forEach(([slots,...pitches],i)=>{
      const bar=b+i,zero=(bar-1)*4;
      const melody=t.notes.filter(n=>n.startTime>=zero+(bar===40 && channel===1?3:0) && n.startTime<zero+4);
      const wanted=Array.from(slots,(s,j)=>[pitches[j],Number(s)*240+((bar<29||bar>=45)&&s%2?48:0)]);
      assert.deepEqual(melody.map(n=>[n.midiNote,ticks(n.startTime-zero)]),wanted,'bar '+bar);
    });
  }
  const a=['12345',63,64,67,70,69],b=['2345',70,70,70,69],hold=['0',67],rest=[''];
  staff(5,0,[['0123',71,74,71,67],a,hold,rest,['123',64,67,69],['12345',64,67,69,70,69],
    hold,rest,['01234',66,69,66,62,62],b,hold,rest]);
  staff(17,1,[['01235',71,74,71,67,67],a,hold,rest,['1235',64,67,69,69],a,
    hold,rest,['0123',66,69,66,62],b,hold,rest]);
  staff(28,0,[['567',74,74,74],['01',74,74],['12345',72,72,73,74,70],['0',69],rest]);
  staff(32,1,[['567',72,72,72],['01',72,72],['2345',72,73,74,69],hold,rest]);
  staff(37,0,[['01',74,74],['1345',72,73,74,70],['0',69],rest]);
  staff(40,1,[['67',72,72],['013',72,72,72],['2345',72,73,74,69],['04',67,69],['0',74]]);
  const pickup=['67',70,71];
  for(const [first,ch] of [[44,0],[68,1]])staff(first,ch,[pickup,
    ['023467',67,70,71,67,70,71],['0234567',67,70,71,67,70,71,67],rest,pickup,
    ['023467',69,67,64,67,69,70],['0234567',69,67,64,67,70,71,67],rest,pickup,
    ['0234567',74,70,71,62,70,71,60],['123567',70,71,62,70,71,67],rest,rest]);
});
test('St. Louis Blues · 逐音验证 SF2、分段、乐句呼吸与控制器归位',()=>{
  const {lanes}=E.compile(p);
  for(const t of p.tracks){
    const patch=bank.index.get(t.patch),seen=new Map(),lane=lanes.get(t);
    const clips=Clips.row(t,Project.clock(p));
    assert.ok(clips.every(c=>c.mark && !c.conflict && c.notes.length),t.name);
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    assert.ok(new Set(t.notes.map(n=>n.velocity)).size>=8);
    for(const [i,n] of t.notes.entries()){
      assert.ok(bank.match(patch,n.midiNote,n.velocity).length,t.name+' '+n.midiNote);
      assert.ok(n.startTime>=0 && E.keyUp(n)>n.startTime && n.endTime<=end);
      assert.ok((seen.get(n.midiNote)||0)<=n.startTime,t.name+' '+n.startTime);
      seen.set(n.midiNote,n.endTime);
      if(i && [0,1,2,4].includes(t.channel)){
        const prev=t.notes[i-1];
        assert.ok(prev.endTime<=n.startTime || t.channel===2 && prev.startTime===n.startTime);
      }
    }
    for(const s of p.sections){
      assert.ok(!t.notes.some(n=>n.startTime<s.end && n.endTime>s.end));
      const state=lane.at(s.end-1/480);
      assert.equal(state.bend,0);assert.ok((state.cc[64]??0)<64);
      assert.equal(state.cc[1]??0,0);
    }
    assert.equal(lane.at(end).cc[11]??127,127);
  }
  const guitar=p.tracks.find(t=>t.patch==='0:26');
  const bends=guitar.events.filter(e=>e.beat>=224 && e.beat<272 && e.type==='bend');
  assert.ok(bends.some(e=>e.value===8191) && bends.some(e=>e.value<=-4096));
  assert.ok(p.tracks.find(t=>t.patch==='0:4').notes.some(n=>n.tail>.5));
});
for(const format of [0,1])test('St. Louis Blues · 两轮 SMF '+format+' 保留音色、控制曲线、音符、段落及调号',()=>{
  let current=p;
  for(let i=0;i<2;i++){
    const {project:q,warnings}=Midi.read(Midi.write(current,format).buffer,p.title);
    assert.deepEqual(warnings,[]);assert.equal(q.tracks.length,p.tracks.length);
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.deepEqual(Project.clock(q).keys,Project.clock(p).keys);
    assert.ok(Math.abs(Project.clock(q).seconds(end)-Project.clock(p).seconds(end))<.0002);
    for(const t of p.tracks){
      const u=q.tracks.find(r=>r.channel===t.channel);
      assert.equal(u.patch,t.patch);
      const shape=n=>[n.midiNote,n.velocity,ticks(n.startTime),ticks(E.keyUp(n)),ticks(n.endTime)];
      assert.deepEqual(u.notes.map(shape),t.notes.map(shape));
      // File ordinals anchor simultaneous messages on import. Verify both
      // their physical order and every original controller field.
      const original=u.events.slice(3);
      for(let j=0;j<original.length;j++){
        const now=original[j],prev=original[j-1];
        if(now.midiOrder)assert.equal(now.midiOrder[0],now.beat);
        if(prev?.beat===now.beat&&prev?.midiOrder&&now.midiOrder)
          assert.ok(prev.midiOrder[1]<now.midiOrder[1]);
      }
      assert.deepEqual(original.map(({midiOrder,...data})=>data),t.events);
    }
    current=q;
  }
});
