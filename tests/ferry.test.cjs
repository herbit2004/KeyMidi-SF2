'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Project=global.Project=require('../js/project');
const Ferry=require('../js/ferry');
const SoundFont=require('../js/sf2');
const Midi=require('../js/midi');
const Session=require('../js/session');
const Sections=require('../js/sections');
const Clips=require('../js/clips');
const bytes=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
const bank=new SoundFont(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const E=Project.events;
const count=p=>p.tracks.reduce((a,t)=>a+t.notes.length,0);
const tick=b=>Math.round(480*b);
const onTick=b=>Math.abs(tick(b)-480*b)<1e-6;

test('末班渡轮 · 每次打开均为独立的八轨工程，空白工程仍然可用',()=>{
  const p=Ferry.create(Project),q=Ferry.create(Project);
  assert.deepEqual(p,q);
  p.tracks[0].notes[0].midiNote=1;p.tracks[3].events[0].value=0;p.sections[0].name='edited';
  assert.deepEqual(q,Ferry.create(Project));
  assert.equal(count(Project.create()),0);
  assert.equal(q.tracks.length,8);assert.equal(new Set(q.tracks.map(t=>t.channel)).size,8);
  assert.equal(q.tracks.find(t=>t.patch==='128:0').channel,9);
  assert.ok(count(q)>4300);assert.equal(q.key,'D');assert.equal(q.ppq,480);
  assert.ok(Project.clock(q).seconds(384)>237.8 && Project.clock(q).seconds(384)<237.9);
  assert.equal(q.sections.length,13);assert.equal(q.sections.at(-1).end,384);
  assert.equal(q.sections.find(c=>c.name==='吉他独奏').start,Ferry.soloStart);
  assert.equal(Project.clock(q).locate(Ferry.soloStart).bar,33);
  q.sections.forEach((c,i)=>assert.equal(c.start,q.sections[i-1]?.end||0));
});

test('八轨逐音匹配内置 SF2，片段覆盖所有事件，不重叠同音、不多出第 97 小节',()=>{
  const p=Ferry.create(Project);
  for(const t of p.tracks){
    const patch=bank.index.get(t.patch),seen=new Map();
    assert.ok(patch && t.visible && !t.mute && !t.solo && t.level>0);
    assert.ok(new Set(t.notes.map(n=>n.velocity)).size>6,t.name);
    const clips=Clips.row(t,Project.clock(p));
    assert.ok(clips.every(c=>c.mark && !c.conflict && c.notes.length && c.end<=384),t.name);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    for(const n of t.notes){
      assert.ok(bank.match(patch,n.midiNote,n.velocity).length,t.name+' '+n.midiNote);
      assert.ok(n.velocity>0 && n.velocity<=127 && n.startTime<E.keyUp(n) && n.endTime<=384);
      assert.ok(onTick(n.startTime) && onTick(n.endTime));
      assert.ok((seen.get(n.midiNote)||0)<=n.startTime,t.name+' 同音重叠 '+n.startTime);
      seen.set(n.midiNote,n.endTime);
    }
    assert.ok(t.events.every((e,i)=>onTick(e.beat) && (!i || e.beat>=t.events[i-1].beat)));
  }
  const kit=p.tracks.find(t=>t.patch==='128:0').notes;
  for(const note of [36,37,38,42,44,46,49,51,54])assert.ok(kit.some(n=>n.midiNote===note));
  const snare=kit.filter(n=>n.midiNote===38);
  assert.ok(snare.some(n=>n.velocity<50) && snare.some(n=>n.velocity>95));
});

test('独奏包含推弦、回落、双音和调制，段落边界无挂弯音、表情静音或残留踏板',()=>{
  const p=Ferry.create(Project);
  const lead=p.tracks.find(t=>t.patch===Ferry.leadPatch);
  const solo=lead.notes.filter(n=>n.startTime>=128 && n.startTime<192);
  assert.equal(solo.length,115);
  assert.ok(solo.some((n,i)=>n.startTime===solo[i-1]?.startTime));
  const gestures=lead.events.filter(e=>e.beat>=128 && e.beat<192);
  assert.equal(gestures.length,570);
  assert.ok(gestures.some(e=>e.type==='bend' && e.value>8100));
  assert.ok(gestures.some(e=>e.type==='bend' && e.value<-4000));
  for(const number of [1,7,11])assert.ok(gestures.some(e=>e.type==='cc' && e.number===number && e.value));
  const compiled=E.compile(p);
  assert.equal(compiled.end,384);
  for(const t of p.tracks){
    const lane=compiled.lanes.get(t);
    for(const c of p.sections){
      const end=lane.at(c.end);
      assert.ok(!t.notes.some(n=>n.startTime<c.end && n.endTime>c.end),t.name+' '+c.name+' 跨段落的音符');
      assert.equal(end.bend,0,t.name+' '+c.name);assert.ok((end.cc[64]||0)<64);
      assert.ok((end.cc[11]??127)>0);
    }
    assert.equal(lane.at(384).cc[11]??127,127);
    assert.equal(lane.at(384).cc[1]??0,0);
  }
  assert.ok(p.tracks[0].notes.some(n=>n.tail>1));
  assert.ok(p.tracks[0].notes.some(n=>n.tail && n.endTime===384));
});

test('JSON 保存后逐轨还原效果器、段落、延音与控制事件',()=>{
  const p=Ferry.create(Project);
  const q=Project.parse(JSON.parse(Project.json(p,'TimGM6mb.sf2')));
  assert.deepEqual(q,{...p,font:'TimGM6mb.sf2'});
});
for(const format of [0,1])test('SMF '+format+' 两次回读保留调性、时间图、段落、音符与演奏控制',()=>{
  const p=Ferry.create(Project);
  let current=p;
  for(let i=0;i<2;i++){
    const file=Midi.write(current,format),{project:q,warnings}=Midi.read(file.buffer,p.title);
    assert.deepEqual(warnings,[]);assert.equal(q.key,p.key);assert.equal(q.tracks.length,p.tracks.length);
    assert.equal(q.markers.length,p.sections.length);
    assert.deepEqual(Sections.passages(q,384),p.sections);
    assert.ok(Math.abs(Project.clock(q).seconds(384)-Project.clock(p).seconds(384))<.0002);
    for(const t of p.tracks){
      const restored=q.tracks.find(tr=>tr.channel===t.channel);
      assert.equal(restored.patch,t.patch);assert.equal(restored.notes.length,t.notes.length);
      const shape=n=>[n.midiNote,n.velocity,tick(n.startTime),tick(E.keyUp(n)),tick(n.endTime)];
      assert.deepEqual(restored.notes.map(shape),t.notes.map(shape));
      assert.deepEqual(restored.events.slice(3),t.events);
    }
    current=q;
  }
});

test('MIDI 同名同拍只写一次段落，保留独立提示、歌词及原始调号元数据',()=>{
  const p=require('./sample')();
  p.sections=[{start:0,end:16,name:'A'}];
  p.markers=[{beat:0,type:6,text:'A'},{beat:0,type:7,text:'A'},{beat:4,type:6,text:'B'}];
  p.meta=[{beat:0,type:89,data:[253,1]},{beat:8,type:89,data:[5,0]}];
  const q=Midi.read(Midi.write(p).buffer).project;
  assert.equal(q.key,'Cm');assert.deepEqual(q.meta,p.meta);assert.deepEqual(q.markers,p.markers);
  assert.deepEqual(Sections.passages(q,16),[{start:0,end:4,name:'A'},{start:4,end:16,name:'B'}]);
  assert.deepEqual(Sections.passages(p,16),Sections.passages(q,16));
  assert.deepEqual(p.sections,[{start:0,end:16,name:'A'}]);
});

test('模拟音频时钟按 22 ms 调度整曲，每个起音只触发一次，任意段落可重新开始',()=>{
  const p=Ferry.create(Project),fired=[];
  const audio={ctx:{currentTime:0},font:bank,bankFor:()=>bank,silence(){},start(){},
    play(t,key,v,at,duration,playback,regions){
      assert.ok(duration>0 && playback && regions.length);fired.push([t.channel,key,v,at,duration]);
    }};
  const s=new Session(audio,()=>{},msg=>{throw Error(msg);},p);
  const map=Project.clock(p);
  s.start();clearInterval(s.timer);
  for(let i=1;s.running && i<12000;i++){audio.ctx.currentTime=i*.022;s.schedule();}
  assert.equal(s.running,false);assert.equal(s.position,0);
  const expected=p.tracks.flatMap(t=>t.notes.map(n=>[t.channel,n.midiNote,n.velocity,map.seconds(n.startTime),map.seconds(n.endTime)-map.seconds(n.startTime)]));
  expected.sort((a,b)=>a[3]-b[3]);
  assert.equal(fired.length,expected.length);
  for(const [i,n] of expected.entries()){
    assert.deepEqual(fired[i].slice(0,3),n.slice(0,3));
    assert.ok(Math.abs(fired[i][3]-n[3])<1e-6 && Math.abs(fired[i][4]-n[4])<1e-6);
  }
  for(const c of p.sections){
    fired.length=0;s.seek(c.start);s.start();clearInterval(s.timer);
    assert.ok(fired.length && s.beat===c.start,c.name);s.stop();
  }
});

test('末班渡轮 · 序奏与尾声以同一组四度信号相接，首尾留给无鼓的和声',()=>{
  const p=Ferry.create(Project);
  const bar=(patch,m)=>p.tracks.find(t=>t.patch===patch).notes
    .filter(n=>Math.floor(n.startTime/4)+1===m).map(n=>n.midiNote);
  assert.deepEqual(bar('0:11',1),[76,71]);
  assert.deepEqual(bar('0:26',2),[74,69]);
  assert.deepEqual(bar('0:11',3),[71,66]);
  assert.deepEqual(bar('0:11',95),bar('0:11',1));
  assert.deepEqual(bar('0:11',96),[74]);
  assert.deepEqual(bar('0:33',96),[38]);
  assert.deepEqual(bar('128:0',1),[]);
  assert.ok(bar('128:0',2).length>0);
  assert.deepEqual(bar('128:0',96),[]);
});

test('末班渡轮 · 电钢、颤音琴与爵士吉他接力，萨克斯只在四处答句',()=>{
  const p=Ferry.create(Project),clock=Project.clock(p);
  const notes=patch=>p.tracks.find(t=>t.patch===patch).notes;
  const bar=n=>Math.floor(n.startTime/4)+1;
  const melody=(patch,m,v=1)=>notes(patch).filter(n=>bar(n)===m && n.velocity>=v).map(n=>n.midiNote);
  assert.ok(!p.tracks.some(t=>t.patch==='0:27'));
  assert.deepEqual(melody('0:4',5,75),[66,64,71,69,66]);
  assert.deepEqual(melody('0:11',9),[74,71,78,76,74]);
  assert.deepEqual(melody('0:26',21).slice(0,4),melody('0:11',81));
  const sax=notes('0:66');
  assert.deepEqual([...new Set(sax.map(bar))],[22,40,81,87]);
  assert.ok(sax.length<=14 && sax.reduce((s,n)=>s+clock.seconds(n.endTime)-clock.seconds(n.startTime),0)<4);
});

// Positions inside one 4/4 bar, in 480 PPQ ticks. The lower string or
// the top of a rolled chord carries the pulse, not every simultaneous tone.
function feature(){
  const p=Ferry.create(Project);
  const notes=(track,m,end=m)=>p.tracks[track].notes.filter(n=>n.startTime>=(m-1)*4 && n.startTime<end*4);
  const on=n=>tick(n.startTime%4);
  const offsets=(track,m,select=()=>true)=>notes(track,m).filter(select).map(on);
  return {p,notes,on,offsets};
}

test('末班渡轮 · 吉他的返拨双音、击勾弦、八度与三连音分清发音方向',()=>{
  const {notes,offsets}=feature();
  const rake=notes(3,42);
  assert.deepEqual(rake.slice(0,5).map(n=>n.midiNote),[68,71,66,71,68]);
  assert.deepEqual(offsets(3,42).slice(0,5),[4,15,318,369,377]);
  assert.ok(rake[2].velocity<55 && tick(rake[2].endTime-rake[2].startTime)<40);
  assert.deepEqual(offsets(3,42).slice(-4),[964,1124,1284,1444]);
  assert.deepEqual(notes(3,43).slice(0,4).map(n=>n.midiNote),[61,73,64,76]);
  assert.deepEqual(offsets(3,45).filter(x=>x%640===4),[4,644,1284]);
  assert.deepEqual(offsets(3,46).slice(1,6),[484,580,676,772,868]);
});

test('末班渡轮 · 电钢独奏重述主题，三对四、五连音及内声部踏板各自落在谱面位置',()=>{
  const {p,notes,on,offsets}=feature();
  assert.deepEqual(p.sections.slice(7,13).map(c=>[c.start/4+1,c.name]),[
    [49,'电钢琴独奏'],[57,'电钢琴变奏'],[65,'贝斯独奏'],[73,'贝斯与鼓'],[81,'主题再现'],[89,'尾声']
  ]);
  for(const lane of [3,4,6,7])assert.equal(notes(lane,49,80).length,0);
  for(let m=49;m<=64;m++){
    const rows=notes(0,m);
    assert.ok(rows.some(n=>n.midiNote<61 && n.velocity<77),'左手 '+m);
    assert.ok(rows.some(n=>n.midiNote>63 && n.velocity>=89),'右手 '+m);
  }
  const call=notes(0,49).filter(n=>n.velocity>=83 && ![865].includes(on(n)));
  assert.deepEqual(call.map(n=>n.midiNote),[66,64,71]);
  assert.deepEqual(notes(0,61).filter(n=>n.velocity>=94).slice(0,3).map(n=>n.midiNote),[78,76,83]);
  assert.deepEqual(offsets(0,57,n=>n.velocity>=94),[18,658,1298]);
  assert.deepEqual(offsets(1,57),[2,482,962,1442]);
  assert.deepEqual(offsets(2,57,n=>n.midiNote===36),[0,480,960,1440]);
  assert.deepEqual(offsets(0,58,n=>n.velocity>=83 && on(n)>480),[492,684,876,1068,1260]);
  assert.deepEqual(notes(0,59).filter(n=>on(n)>480 && on(n)<960 && n.midiNote>=70).map(n=>n.midiNote),[76,75,76,71]);
  assert.deepEqual([...new Set(notes(0,49,64).filter(n=>n.tail>0).map(n=>1+Math.floor(n.startTime/4)))],[51,53,61]);
});

test('末班渡轮 · 贝斯保持单线条，与鼓交换半小节，复现后音量、表情及滤波复位',()=>{
  const {p,notes,on,offsets}=feature();
  const bass=notes(1,65,80),kit=notes(2,65,80);
  assert.ok(bass.every((n,i)=>!i || n.startTime>=bass[i-1].endTime));
  assert.ok(bass.some(n=>n.velocity<55 && tick(n.endTime-n.startTime)<60));
  assert.ok(bass.some(n=>n.midiNote>=54) && bass.some(n=>n.midiNote===28));
  assert.ok(p.tracks[1].events.some(e=>e.type==='bend' && e.beat>=256 && e.beat<320 && e.value < -5000));
  assert.deepEqual(offsets(1,69).slice(0,3),[3,643,1283]);
  assert.deepEqual(offsets(1,75).slice(2,7),[488,584,680,776,872]);
  assert.ok(!kit.some(n=>[41,43,45,47,48,50].includes(n.midiNote)));
  const snare=(m,a,b)=>notes(2,m).filter(n=>n.midiNote===38 && on(n)>=a && on(n)<b).length;
  assert.equal(notes(1,73).filter(n=>on(n)>=960 && on(n)<1680).length,0);
  assert.ok(snare(73,960,1790)>=4 && snare(74,0,960)>=4);
  assert.ok(notes(1,74).filter(n=>on(n)>=960).length>=6);
  assert.ok(snare(77,480,1680)>=6);
  for(const i of [0,1,5])assert.ok(notes(i,77).every(n=>n.endTime<=305 || n.startTime>=307.25));
  const compiled=E.compile(p);
  for(const i of [0,1,2,5]){
    const lane=compiled.lanes.get(p.tracks[i]);
    for(const n of [7,11,74])assert.equal(lane.at(320).cc[n]??(n===74?64:127),lane.at(191.99).cc[n]??(n===74?64:127));
  }
});
