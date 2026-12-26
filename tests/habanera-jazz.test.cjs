'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project');
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const score=require('../js/habanera-jazz'),serialize=require('../tools/score.cjs'),SoundFont=require('../js/sf2');
const data=fs.readFileSync(path.join(__dirname,'../songs/habanera-jazz.json'),'utf8');
const p=Project.parse(JSON.parse(data)),E=Project.events,clock=Project.clock(p);
const get=ch=>p.tracks.find(t=>t.channel===ch);
const bar=b=>(b-1)*4,tick=b=>Math.round(b*p.ppq),end=bar(81);
const inBars=(ch,b,until=b+1)=>get(ch).notes.filter(n=>n.startTime>=bar(b) && n.startTime<bar(until));
const pitches=(...args)=>inBars(...args).map(n=>n.midiNote);

test('哈巴涅拉夜场版 · 三连音、半音下行与再现的换手',()=>{
  assert.equal(p.title,'Habanera · After Hours');
  assert.equal(p.key,'Dm');
  assert.deepEqual(p.sections.map(s=>clock.locate(s.start).bar),[1,5,13,17,25,29,37,45,53,61,69,77]);
  assert.ok(Math.abs(clock.seconds(end)-198.796)<.001);
  assert.ok(clock.tempo(bar(57)).bpm>clock.tempo(bar(5)).bpm);
  assert.ok(clock.tempo(bar(80)+2).bpm<clock.tempo(bar(79)).bpm);
  const descent=[72,72,72,71,70,69,69,68,67];
  for(const [ch,b,offset] of [[0,5,0],[1,61,12]]){
    assert.deepEqual(pitches(ch,b-1).slice(-2),[74+offset,73+offset]);
    assert.deepEqual(pitches(ch,b),descent.map(n=>n+offset));
    const notes=inBars(ch,b);
    for(const i of [1,2]){
      assert.ok(Math.abs(notes[i].startTime-notes[i-1].startTime-1/3)<.04);
      assert.ok(notes[i].startTime>notes[i-1].endTime);
    }
    assert.ok(notes[1].velocity<Math.min(notes[0].velocity,notes[2].velocity));
  }
  assert.notDeepEqual(pitches(0,8),pitches(0,64));
  assert.deepEqual(pitches(2,80),[50,57,62,65,71,76]);
});

test('哈巴涅拉夜场版 · 贝斯与康加鼓对话、四段独奏和呼吸空间',()=>{
  const lanes=E.compile(p).lanes;
  const gain=(ch,b)=>lanes.get(get(ch)).at(bar(b)).cc[7];
  for(const [ch,b,until,back] of [[4,25,29,29],[9,25,29,29],[2,29,37,37],
     [3,37,45,29],[1,45,53,37],[0,53,61,45]]){
    assert.ok(gain(ch,b)>gain(ch,back));
    const notes=inBars(ch,b,until);
    assert.ok(new Set(notes.map(n=>n.velocity)).size>15);
    assert.ok(notes.some((n,i)=>i && n.startTime-notes[i-1].endTime>.3));
  }
  assert.deepEqual(pitches(4,25),[38,45,48,50,53,52,50]);
  assert.deepEqual(new Set(pitches(9,25,29)),new Set([44,60,61,62,63,64]));
  assert.equal(inBars(0,25,29).length,0);
  assert.equal(inBars(0,37,45).length,0);
  for(const [ch,b] of [[1,45],[0,53]]){
    const events=get(ch).events.filter(e=>e.beat>=bar(b)&&e.beat<bar(b+8));
    const expr=events.filter(e=>e.number===11).map(e=>e.value);
    assert.ok(Math.max(...expr)-Math.min(...expr)>30);
    assert.ok(events.some(e=>e.type==='bend'&&e.value< -1000));
    assert.ok(events.some(e=>e.number===1&&e.value>0));
  }
  assert.ok(inBars(3,37,45).some(n=>n.tail>1));
  for(const t of [0,1,2,4].map(get)){
    const rpn=t.events.filter(e=>e.beat===0&&[6,38,100,101].includes(e.number));
    assert.deepEqual(rpn.map(e=>[e.number,e.value]),[[101,0],[100,0],[6,2],[38,0],[101,127],[100,127]]);
  }
});

// Short chromatic approaches are part of the arrangement. A held minor
// second in the lead register would mask the line in this particular mix.
test('哈巴涅拉夜场版 · 伴奏避开两支管乐的持续小二度',()=>{
  for(const ch of [0,1])for(const n of get(ch).notes){
    for(const t of p.tracks.slice(ch+1,-1))for(const k of t.notes){
      if(k.startTime>=n.endTime)break;
      const dt=Math.min(n.endTime,k.endTime)-Math.max(n.startTime,k.startTime);
      if(dt>.28)assert.notEqual(Math.abs(n.midiNote-k.midiNote),1,t.name+' '+clock.locate(k.startTime).bar);
    }
  }
});

test('哈巴涅拉夜场版 · 可复现、逐音匹配真实采样，各段独立剪辑并复位控制器',()=>{
  assert.equal(serialize(score),data);
  assert.deepEqual(Project.parse(JSON.parse(Project.json(p,p.font))),p);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch]),
    [[0,'0:65'],[1,'0:73'],[2,'0:24'],[3,'0:4'],[4,'0:32'],[9,'128:0']]);
  const sf=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new SoundFont(sf.buffer.slice(sf.byteOffset,sf.byteOffset+sf.byteLength));
  assert.match(bank.match(bank.index.get(get(0).patch),74,94)[0].sample.name,/Alto/);
  assert.match(bank.match(bank.index.get(get(2).patch),50,82)[0].sample.name,/N Guitar/);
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

for(const format of [0,1])test('哈巴涅拉夜场版 · SMF '+format+' 两次导出读回，保留六轨演奏、曲线、段落与变速',()=>{
  let current=p;
  for(let i=0;i<2;i++){
    const {project:q,warnings}=Midi.read(Midi.write(current,format).buffer,p.title);
    assert.deepEqual(warnings,[]);
    assert.equal(q.key,p.key);
    assert.deepEqual(q.meta.filter(e=>e.type===89).map(e=>[e.beat,...e.data]),
      [[0,255,1],[48,2,0],[96,255,1],[272,2,0],[304,255,1]]);
    assert.equal(q.tracks.length,p.tracks.length);
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.ok(Math.abs(Project.clock(q).seconds(end)-clock.seconds(end))<.0002);
    assert.deepEqual(q.tempos.map(t=>tick(t.beat)),p.tempos.map(t=>tick(t.beat)));
    for(const t of p.tracks){
      const u=q.tracks.find(r=>r.channel===t.channel);
      assert.equal(u.patch,t.patch);
      const shape=n=>[n.midiNote,n.velocity,n.release||0,tick(n.startTime),tick(E.keyUp(n)),tick(n.endTime)];
      assert.deepEqual(u.notes.map(shape),t.notes.map(shape));
      assert.deepEqual(u.events.slice(3),t.events);
    }
    current=q;
  }
});
