'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project');
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const score=require('../js/bells'),serialize=require('../tools/score.cjs'),SoundFont=require('../js/sf2');
const data=fs.readFileSync(path.join(__dirname,'../songs/bells.json'),'utf8');
const p=Project.parse(JSON.parse(data)),E=Project.events,clock=Project.clock(p);
const get=ch=>p.tracks.find(t=>t.channel===ch);
const bar=b=>(b-1)*4,tick=b=>Math.round(b*p.ppq),end=bar(81);
const inBars=(ch,b,until=b+1)=>get(ch).notes.filter(n=>n.startTime>=bar(b) && n.startTime<bar(until));
const pitches=(...args)=>inBars(...args).map(n=>n.midiNote);

test('夜雪来信 · 1857 年副歌开头同音动机，变和声、次中音接力与尾声',()=>{
  assert.equal(p.title,'夜雪来信');
  assert.equal(p.key,'Gm');
  assert.deepEqual(p.sections.map(s=>clock.locate(s.start).bar),[1,5,13,21,29,37,45,53,61,69,77]);
  assert.ok(Math.abs(clock.seconds(end)-188.636)<.001);
  assert.ok(clock.tempo(bar(41)).bpm>clock.tempo(bar(5)).bpm);
  assert.ok(clock.tempo(bar(80)+2).bpm<clock.tempo(bar(79)).bpm);
  for(const [ch,b,key] of [[0,5,74],[0,6,74],[0,69,74],[1,70,62],[1,77,62]]){
    const phrase=inBars(ch,b);
    assert.deepEqual(phrase.map(n=>n.midiNote),[key,key,key]);
    assert.deepEqual(phrase.map(n=>Math.round(n.startTime-bar(b))),[0,1,2]);
    assert.ok(phrase[0].velocity>phrase[1].velocity && phrase[2].velocity>phrase[0].velocity);
    assert.ok(phrase[2].endTime-phrase[2].startTime>1);
  }
  assert.deepEqual([pitches(4,5)[0],pitches(4,6)[0]],[31,39]);
  assert.deepEqual(pitches(0,7),[72,69,65,67]);
  assert.deepEqual(pitches(1,13),[62,62,62]);
  assert.ok(inBars(1,13)[1].startTime-bar(13)>1.5);
  // Plate 18200, p. 4. Preserve the printed upper line across the handoff.
  assert.deepEqual([pitches(0,69),pitches(2,70),pitches(1,71),pitches(1,72)],
    [[74,74,74],[77,77,77],[62,62,67,67],[66]]);
  assert.deepEqual(pitches(2,80),[69,74]);
  assert.equal(inBars(2,80).at(-1).endTime,end);
});

test('夜雪来信 · 六人轮流即兴、两小节对答、半小节交接和摇摆拍',()=>{
  for(const [ch,b,until,n] of [[0,21,29,34],[1,29,37,34],[2,37,45,45],[3,45,53,65],
    [4,53,57,22],[9,57,61,36]]){
    const line=inBars(ch,b,until);
    assert.ok(line.length>=n);
    assert.ok(new Set(line.map(n=>n.velocity)).size>=10);
    assert.ok(line.some(n=>n.startTime%1>.58 && n.startTime%1<.72));
    assert.ok(line.some(n=>n.startTime%1>.32 && n.startTime%1<.4));
  }
  for(const ch of [0,1])assert.equal(inBars(ch,37,61).length,0);
  assert.equal(inBars(1,61,63).length,0);
  assert.equal(inBars(0,63,65).length,0);
  for(const b of [65,66]){
    assert.equal(inBars(0,b).length,3);
    assert.equal(inBars(1,b).length,3);
    assert.ok(inBars(0,b).at(-1).endTime<=bar(b)+2);
    assert.ok(inBars(1,b)[0].startTime>bar(b)+2);
  }
  assert.equal(inBars(4,58).length,0);
  assert.equal(inBars(3,58).length,0);
  assert.deepEqual(pitches(9,58).filter(k=>[43,45,47].includes(k)),[47,45,43]);
  for(const [ch,b] of [[0,21],[1,29],[4,53]]){
    const bends=get(ch).events.filter(e=>e.type==='bend' && e.beat>=bar(b) && e.beat<bar(b+1));
    assert.ok(bends.some(e=>e.value< -2500));
    assert.equal(bends.at(-1).value,0);
  }
  for(const [ch,b] of [[0,5],[1,29],[0,61]]){
    const cc=get(ch).events.filter(e=>e.number===11 && e.beat>=bar(b) && e.beat<bar(b+1));
    assert.ok(cc.some(e=>e.value>117) && cc.some(e=>e.value<90));
  }
  assert.ok(inBars(3,45,53).some(n=>n.tail>.3));
});

test('夜雪来信 · 伴奏收轻、鼓独奏保持力度，双管长音留出和声空间',()=>{
  const lanes=E.compile(p).lanes;
  const volume=(ch,b)=>lanes.get(get(ch)).at(bar(b)).cc[7];
  for(const [ch,solo,backing] of [[0,21,29],[1,29,21],[2,37,45],[3,45,37],[4,53,57],[9,57,53]]){
    assert.ok(volume(ch,solo)>volume(ch,backing));
  }
  const peak=(b,until,key)=>Math.max(...inBars(9,b,until).filter(n=>n.midiNote===key).map(n=>n.velocity));
  for(const k of [38,44]){
    const solo=peak(57,61,k);
    assert.ok(peak(5,13,k)<solo && peak(69,77,k)<solo);
  }
  const ride=inBars(9,13,53).filter(n=>n.midiNote===51);
  const inner=ride.filter(n=>n.startTime%1>.32 && n.startTime%1<.36);
  assert.ok(inner.length>=8 && inner.every(n=>n.velocity<60));
  for(const b of [8,20,34,35,43,44,72,74]){
    const lead=[0,1,2].flatMap(ch=>inBars(ch,b));
    for(const p of inBars(3,b))for(const n of lead){
      const overlap=Math.min(p.endTime,n.endTime)-Math.max(p.startTime,n.startTime);
      if(overlap>.5)assert.notEqual(Math.abs(p.midiNote-n.midiNote),1,'bar '+b);
    }
  }
});

test('夜雪来信 · 可复现、逐音匹配真实采样，各段独立剪辑并复位控制器',()=>{
  assert.equal(serialize(score),data);
  assert.deepEqual(Project.parse(JSON.parse(Project.json(p,p.font))),p);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch]),
    [[0,'0:59'],[1,'0:66'],[2,'0:11'],[3,'0:0'],[4,'0:32'],[9,'128:40']]);
  const sf=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new SoundFont(sf.buffer.slice(sf.byteOffset,sf.byteOffset+sf.byteLength));
  assert.match(bank.match(bank.index.get(get(0).patch),74,94)[0].sample.name,/Harmon Mute/);
  assert.match(bank.match(bank.index.get(get(9).patch),38,82)[0].sample.name,/Brush Snare/);
  const performance=E.compile(p);
  assert.equal(performance.end,end);
  for(const t of p.tracks){
    const clips=Clips.row(t,clock),patch=bank.index.get(t.patch),last=new Map();
    assert.equal(t.fontId,'builtin');
    assert.equal(t.fontName,'TimGM6mb.sf2');
    assert.ok(clips.every(c=>c.mark && !c.conflict && c.notes.length && c.end<=end),t.name);
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    for(const n of t.notes){
      assert.ok(n.startTime>=0 && n.startTime<E.keyUp(n) && n.endTime<=end,t.name);
      assert.ok(bank.match(patch,n.midiNote,n.velocity).length,t.name+' '+n.midiNote);
      const key=[0,1,4].includes(t.channel)?'mono':n.midiNote;
      assert.ok((last.get(key)??0)<=n.startTime,t.name+' '+n.startTime);
      last.set(key,n.endTime);
    }
    const lane=performance.lanes.get(t);
    for(const s of p.sections){
      const state=lane.at(s.end-1/p.ppq);
      assert.ok(!t.notes.some(n=>n.startTime<s.end && n.endTime>s.end),t.name+' '+s.name);
      assert.equal(state.bend,0);
      assert.equal(state.cc[1]??0,0);
      assert.ok((state.cc[64]??0)<64);
    }
    assert.equal(lane.at(end).cc[11]??127,127);
  }
});

for(const format of [0,1])test('夜雪来信 · SMF '+format+' 两次导出读回，保留六轨演奏、曲线、段落与变速',()=>{
  let current=p;
  for(let i=0;i<2;i++){
    const {project:q,warnings}=Midi.read(Midi.write(current,format).buffer,p.title);
    assert.deepEqual(warnings,[]);
    assert.equal(q.key,p.key);
    assert.equal(q.tracks.length,p.tracks.length);
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.ok(Math.abs(Project.clock(q).seconds(end)-clock.seconds(end))<.0002);
    assert.deepEqual(q.tempos.map(t=>tick(t.beat)),p.tempos.map(t=>tick(t.beat)));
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
