'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Project=global.Project=require('../js/project');
const Rhythm=require('../js/rhythm');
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

test('I Got Rhythm · 每次打开均为独立的九轨工程，旧练习和空白工程仍然可用',()=>{
  const p=Rhythm.create(Project),q=Rhythm.create(Project);
  assert.deepEqual(p,q);
  p.tracks[0].notes[0].midiNote=1;p.tracks[3].events[0].value=0;p.sections[0].name='edited';
  assert.deepEqual(q,Rhythm.create(Project));
  assert.equal(count(Project.create()),0);assert.equal(count(Project.create(true)),76);
  assert.equal(q.tracks.length,9);assert.equal(new Set(q.tracks.map(t=>t.channel)).size,9);
  assert.equal(q.tracks.find(t=>t.patch==='128:0').channel,9);
  assert.ok(count(q)>5000);assert.equal(q.key,'Bb');assert.equal(q.ppq,480);
  assert.ok(Project.clock(q).seconds(544)>181 && Project.clock(q).seconds(544)<183);
  assert.equal(q.sections.length,14);assert.equal(q.sections.at(-1).end,544);
  assert.equal(q.sections.find(c=>c.name==='吉他独奏').start,Rhythm.soloStart);
  assert.equal(Project.clock(q).locate(Rhythm.soloStart).bar,63);
  q.sections.forEach((c,i)=>assert.equal(c.start,q.sections[i-1]?.end||0));
});

test('九轨逐音匹配内置 SF2，片段覆盖所有事件，不重叠同音、不多出第 137 小节',()=>{
  const p=Rhythm.create(Project);
  for(const t of p.tracks){
    const patch=bank.index.get(t.patch),seen=new Map();
    assert.ok(patch && t.visible && !t.mute && !t.solo && t.level>0);
    assert.ok(new Set(t.notes.map(n=>n.velocity)).size>6,t.name);
    const clips=Clips.row(t,Project.clock(p));
    assert.ok(clips.every(c=>c.mark && !c.conflict && c.notes.length && c.end<=544),t.name);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    for(const n of t.notes){
      assert.ok(bank.match(patch,n.midiNote,n.velocity).length,t.name+' '+n.midiNote);
      assert.ok(n.velocity>0 && n.velocity<=127 && n.startTime<E.keyUp(n) && n.endTime<=544);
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
  const p=Rhythm.create(Project);
  const lead=p.tracks.find(t=>t.patch===Rhythm.leadPatch);
  const solo=lead.notes.filter(n=>n.startTime>=248 && n.startTime<376);
  assert.ok(solo.length>170);
  assert.ok(solo.some((n,i)=>n.startTime===solo[i-1]?.startTime));
  const gestures=lead.events.filter(e=>e.beat>=248 && e.beat<376);
  assert.ok(gestures.some(e=>e.type==='bend' && e.value>8100));
  assert.ok(gestures.some(e=>e.type==='bend' && e.value<-4000));
  for(const number of [1,7,11])assert.ok(gestures.some(e=>e.type==='cc' && e.number===number && e.value));
  const compiled=E.compile(p);
  assert.equal(compiled.end,544);
  for(const t of p.tracks){
    const lane=compiled.lanes.get(t);
    for(const c of p.sections){
      const end=lane.at(c.end-1/480);
      assert.ok(!t.notes.some(n=>n.startTime<c.end && n.endTime>c.end),t.name+' '+c.name+' 跨段落的音符');
      assert.equal(end.bend,0,t.name+' '+c.name);assert.ok((end.cc[64]||0)<64);
      assert.ok((end.cc[11]??127)>0);
    }
    assert.equal(lane.at(544).cc[11]??127,127);
    assert.equal(lane.at(544).cc[1]??0,0);
  }
  assert.ok(p.tracks.find(t=>t.patch==='0:4').notes.some(n=>n.tail>.5));
  assert.ok(p.tracks.some(t=>t.notes.some(n=>n.endTime===544)));
});

test('JSON 保存后逐轨还原效果器、段落、延音与控制事件',()=>{
  const p=Rhythm.create(Project);
  const q=Project.parse(JSON.parse(Project.json(p,'TimGM6mb.sf2')));
  assert.deepEqual(q,{...p,font:'TimGM6mb.sf2'});
});
for(const format of [0,1])test('SMF '+format+' 两次回读保留调性、时间图、段落、音符与演奏控制',()=>{
  const p=Rhythm.create(Project);
  let current=p;
  for(let i=0;i<2;i++){
    const file=Midi.write(current,format),{project:q,warnings}=Midi.read(file.buffer,p.title);
    assert.deepEqual(warnings,[]);assert.equal(q.key,p.key);assert.equal(q.tracks.length,p.tracks.length);
    assert.equal(q.markers.length,p.sections.length);
    assert.deepEqual(Sections.passages(q,544),p.sections);
    assert.ok(Math.abs(Project.clock(q).seconds(544)-Project.clock(p).seconds(544))<.0002);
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

test('模拟音频时钟按 22 ms 调度整曲，每个起音只触发一次，任意段落可重新开始',()=>{
  const p=Rhythm.create(Project),fired=[];
  const audio={ctx:{currentTime:0},font:bank,bankFor:()=>bank,silence(){},start(){},
    play(t,key,v,at,duration,playback,regions){
      assert.ok(duration>0 && playback && regions.length);fired.push([t.channel,key,v,at,duration]);
    }};
  const s=new Session(audio,()=>{},msg=>{throw Error(msg);},p);
  const map=Project.clock(p);
  s.start();clearInterval(s.timer);
  for(let i=1;s.running && i<9500;i++){audio.ctx.currentTime=i*.022;s.schedule();}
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

test('按 S-354-4 第 2–5 页复核两次 34 小节副歌与 24 小节主歌，连线不再起音',()=>{
  const p=Rhythm.create(Project);
  // Read from the vocal staff independently of the chart. Odd eighth
  // numbers arrive 48 ticks late in the band arrangement.
  const byChannel=new Map(p.tracks.map(t=>[t.channel,t]));
  const check=(bar,channel,pitches,eighths)=>{
    const start=(bar-1)*4;
    const sung=byChannel.get(channel).notes.filter(n=>n.startTime>=start && n.startTime<start+4 &&
      onTick(n.startTime) && [0,288].includes(tick(n.startTime)%480));
    assert.deepEqual(sung.map(n=>[n.midiNote,tick(n.startTime-start)]),
      pitches.map((k,j)=>[k,eighths[j]*240+(eighths[j]%2)*48]),'第 '+bar+' 小节');
  };
  const a=[[65,67],[70,72],[72,70],[67,65],[65,67],[70,72,75,72],[74,74,72,74,72],[70]];
  const b=[[74,74],[74,76],[74,74],[74,67],[72,72],[72,74],[72,72],[72]];
  for(const start of [1,103]){
    const ending=[[74,74,72,74,75],[77,75,71],[74,74,72,74,72],[70]];
    for(const [j,notes] of [...a,...a,...b,...a.slice(0,6),...ending].entries()){
      const ch=start===1?(j>=8 && j<12 || j>=16 && j<20?1:0):
        (j>=8 && j<16 || j>=24 && j!==33?1:0);
      const slots={1:[0],2:j%2?[0,3]:[2,5],3:[0,5,7],4:[0,3,5,7],5:[0,2,4,5,6]};
      check(start+j,ch,notes,slots[notes.length]);
    }
  }
  const opening=[[70,67,70],[72,72,67],[70,67,70],[73],[70,67,70]];
  const call=[[74,62,62],[65,65,62],[63,65,67,70]];
  const verse=[...opening,[74,74,70],[67],[],...opening,[74,74,74],[70],[],...call,[73],...call,[72]];
  for(const [j,notes] of verse.entries()){
    const ch=j<8?2:j<16?6:j<20?0:1;
    const slots=j>=16 && j%4===0?[0,4,6]:j<16 && j%4===1?[0,2,6]:[0,2,4,6];
    check(37+j,ch,notes,slots);
  }
});

test('独立管乐与贝斯单音不重叠，吉他双音同时落指，弯音在结束时复位',()=>{
  const p=Rhythm.create(Project);
  for(const t of p.tracks.filter(t=>[0,1,2,4,7].includes(t.channel))){
    for(let i=1;i<t.notes.length;i++){
      const prev=t.notes[i-1],n=t.notes[i];
      assert.ok(n.startTime>=prev.endTime || t.channel===2 && n.startTime===prev.startTime,t.name+' '+n.startTime);
    }
    const events=t.events.filter(e=>e.type==='bend');
    if(events.length)assert.equal(events.at(-1).value,0,t.name);
    for(const e of events)if(e.value)assert.ok(t.notes.some(n=>n.startTime<=e.beat && n.endTime>e.beat),t.name+' '+e.beat);
  }
});
