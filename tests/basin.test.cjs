'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Project=global.Project=require('../js/project');
const Basin=require('../js/basin');
const SoundFont=require('../js/sf2');
const Midi=require('../js/midi');
const Sections=require('../js/sections');
const Clips=require('../js/clips');
const Session=require('../js/session');
const serialize=require('../tools/score.cjs');
const E=Project.events;
const data=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
const bank=new SoundFont(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
const source=fs.readFileSync(path.join(__dirname,'../songs/basin.json'),'utf8');
const open=()=>Project.parse(JSON.parse(source));
const end=68*4;
const tick=x=>Math.round(480*x);
const onGrid=x=>Math.abs(tick(x)-x*480)<1e-6;
const noteRow=n=>[n.midiNote,n.velocity,tick(n.startTime),tick(E.keyUp(n)),tick(n.endTime)];

test('Basin Street Blues · 1929 年印本的主歌、副歌、两个尾房和独奏段落可独立打开',()=>{
  assert.equal(serialize(Basin),source);
  const p=open(),clock=Project.clock(p);
  assert.equal(p.title,'Basin Street Blues');assert.equal(p.ppq,480);assert.equal(p.key,'C');
  assert.equal(p.sections.length,9);assert.equal(p.sections.at(-1).end,end);
  assert.equal(clock.locate(Basin.soloStart).bar,37);assert.equal(clock.locate(Basin.reprise).bar,53);
  assert.ok(clock.seconds(end)>170&&clock.seconds(end)<173);
  p.sections.forEach((c,i)=>assert.equal(c.start,p.sections[i-1]?.end||0));
  const tune=(patch,a,b)=>p.tracks.find(t=>t.patch===patch).notes.filter(n=>n.startTime>=a&&n.startTime<b).map(n=>n.midiNote);
  assert.deepEqual(tune('0:66',14,20),[67,67,64,64,65,66,67]);
  assert.deepEqual(tune('0:59',80,92),[64,64,64,64,64,64,64,64,71,64]);
  assert.deepEqual(tune('0:59',80,112),tune('0:66',208,240));
  assert.deepEqual(tune('0:59',112,144),tune('0:59',240,272));
  assert.deepEqual(tune('0:0',136,140),tune('0:0',264,268));
  assert.notDeepEqual(tune('0:0',140,144),tune('0:0',268,272));
  p.tracks[0].notes[0].midiNote=1;p.tracks[2].events[0].value=0;p.sections[0].name='edited';
  assert.deepEqual(serialize(Basin),source);
  assert.deepEqual(open(),Project.parse(JSON.parse(Project.json(open(),''))));
});

test('八轨逐音匹配 TimGM6mb，管乐单声部、片段与力度无冲突',()=>{
  const p=open(),clock=Project.clock(p);
  assert.equal(p.tracks.length,8);assert.equal(new Set(p.tracks.map(t=>t.channel)).size,8);
  assert.equal(p.tracks.find(t=>t.channel===9).patch,'128:32');
  const compiled=E.compile(p);
  assert.equal(compiled.end,end);
  for(const t of p.tracks){
    const preset=bank.index.get(t.patch),last=new Map(),lane=compiled.lanes.get(t);
    assert.ok(t.visible&&!t.mute&&!t.solo&&t.level>0&&preset,t.name);
    assert.equal(t.fontId,'builtin');assert.equal(t.fontName,'TimGM6mb.sf2');
    const clips=Clips.row(t,clock);
    assert.ok(clips.every(c=>c.mark&&!c.conflict&&c.notes.length&&c.end<=end),t.name);
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    assert.ok(new Set(t.notes.map(n=>n.velocity)).size>=8,t.name);
    for(const [i,n] of t.notes.entries()){
      assert.ok(bank.match(preset,n.midiNote,n.velocity).length,t.name+' '+n.midiNote);
      assert.ok(n.startTime>=0&&n.startTime<E.keyUp(n)&&n.endTime<=end);
      assert.ok([n.startTime,E.keyUp(n),n.endTime].every(onGrid));
      assert.ok((last.get(n.midiNote)||0)<=n.startTime,t.name+' 同音重叠');
      if(i&&['0:66','0:59','0:57'].includes(t.patch))assert.ok(t.notes[i-1].endTime<=n.startTime,t.name);
      last.set(n.midiNote,n.endTime);
    }
    assert.ok(t.events.every((e,i)=>onGrid(e.beat)&&(!i||e.beat>=t.events[i-1].beat)));
    for(const c of p.sections){
      const s=lane.at(c.end);
      assert.equal(s.bend,0,t.name+' '+c.name);assert.equal(s.cc[1]??0,0);
      assert.ok((s.cc[64]??0)<64);assert.ok((s.cc[11]??127)>0);
      assert.ok(!t.notes.some(n=>n.startTime<c.end&&n.endTime>c.end),t.name+' '+c.name);
    }
    assert.equal(lane.at(end).cc[11]??127,127);
  }
});

test('吉他独奏包含双音、推弦、回落和颤音，钢琴延音踏板与鼓的轻重拍可编辑',()=>{
  const p=open(),t=p.tracks.find(t=>t.patch===Basin.leadPatch);
  const solo=t.notes.filter(n=>n.startTime>=Basin.soloStart&&n.startTime<Basin.reprise);
  assert.ok(solo.length>=95);assert.ok(solo.some((n,i)=>n.startTime===solo[i-1]?.startTime));
  const events=t.events.filter(e=>e.beat>=Basin.soloStart&&e.beat<Basin.reprise);
  assert.ok(events.some(e=>e.type==='bend'&&e.value===8191));
  assert.ok(events.some(e=>e.type==='bend'&&e.value<-4096));
  for(const number of [1,7])assert.ok(events.some(e=>e.type==='cc'&&e.number===number&&e.value));
  const keys=p.tracks.find(t=>t.patch==='0:0');
  assert.ok(keys.notes.some(n=>n.tail>1&&n.endTime===end));
  const drums=p.tracks.find(t=>t.channel===9).notes;
  for(const k of [36,37,38,42,44,46,49,51])assert.ok(drums.some(n=>n.midiNote===k));
  const snare=drums.filter(n=>n.midiNote===38);
  assert.ok(snare.some(n=>n.velocity<50)&&snare.some(n=>n.velocity>91));
});

for(const format of [0,1])test('Basin Street Blues · 两次 SMF '+format+' 回读保留八轨、乐器号、速度图、段落和控制事件',()=>{
  const p=open();
  let current=p;
  for(let i=0;i<2;i++){
    const file=Midi.write(current,format),{project:q,warnings}=Midi.read(file.buffer,p.title);
    assert.deepEqual(warnings,[]);assert.equal(q.key,p.key);assert.equal(q.tracks.length,p.tracks.length);
    assert.equal(q.markers.length,p.sections.length);assert.equal(q.tempos.length,p.tempos.length);
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.ok(Math.abs(Project.clock(q).seconds(end)-Project.clock(p).seconds(end))<.0002);
    for(const t of p.tracks){
      const restored=q.tracks.find(r=>r.channel===t.channel);
      assert.equal(restored.patch,t.patch);
      assert.deepEqual(restored.notes.map(noteRow),t.notes.map(noteRow));
      assert.deepEqual(restored.events.slice(3),t.events);
    }
    current=q;
  }
});

test('整曲 22 ms 模拟调度不漏音或重触，段落起点均可以继续播放',()=>{
  const p=open(),fired=[];
  const audio={ctx:{currentTime:0},font:bank,bankFor:()=>bank,silence(){},start(){},
    play(t,key,v,at,duration,playback,regions){
      assert.ok(duration>0&&playback&&regions.length);fired.push([t.channel,key,v,at,duration]);
    }};
  const s=new Session(audio,()=>{},msg=>{throw Error(msg);},p),clock=Project.clock(p);
  s.start();clearInterval(s.timer);
  for(let i=1;s.running&&i<8500;i++){audio.ctx.currentTime=i*.022;s.schedule();}
  assert.equal(s.running,false);assert.equal(s.position,0);
  const expected=p.tracks.flatMap(t=>t.notes.map(n=>[t.channel,n.midiNote,n.velocity,clock.seconds(n.startTime),clock.seconds(n.endTime)-clock.seconds(n.startTime)]));
  expected.sort((a,b)=>a[3]-b[3]);
  assert.equal(fired.length,expected.length);
  for(const [i,n] of expected.entries()){
    assert.deepEqual(fired[i].slice(0,3),n.slice(0,3));
    assert.ok(Math.abs(fired[i][3]-n[3])<1e-6&&Math.abs(fired[i][4]-n[4])<1e-6);
  }
  for(const c of p.sections){
    fired.length=0;s.seek(c.start);s.start();clearInterval(s.timer);
    assert.ok(fired.length&&s.beat===c.start,c.name);s.stop();
  }
});
