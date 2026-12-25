'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Project=require('../js/project'),Clips=require('../js/clips');
const inspect=p=>new Map(p.tracks.map(t=>[t,Clips.row(t,Project.clock(p))]));
function sample(){
  const p=Project.create(),t=p.tracks[0];
  t.notes.push({midiNote:60,startTime:0,endTime:1.75,velocity:97,release:44},
    {midiNote:64,startTime:2,endTime:3.5,velocity:69,muted:true});
  t.events=[{type:'bend',value:256,beat:.5},{type:'cc',number:7,value:47,beat:1},
    {type:'cc',number:64,value:127,beat:2.25},{type:'cc',number:64,value:0,beat:4}];
  p.tracks.push(Project.track('0:6',1));
  return p;
}
test('自动片段按拍号分组，末端抬踏板留在前段，预览不改旧工程',()=>{
  const p=sample(),t=p.tracks[0];
  p.meters=[{beat:4,beatsPerMeasure:3,denominator:8}];
  t.notes.push({midiNote:45,startTime:4,endTime:4.25,velocity:22});
  const before=JSON.stringify(p),[first,second]=inspect(p).get(t);
  assert.equal(first.events.length,4);
  assert.equal(second.start,4);assert.equal(second.end,5.5);
  assert.equal(JSON.stringify(p),before);
});
test('跨轨移动与 JSON 回读保留音符、控制事件、抬键力度和静音标志',()=>{
  const p=sample(),[a,b]=p.tracks,r=inspect(p);
  Clips.apply(r,r.get(a),'move',{offset:1,delta:3.25});
  assert.equal(a.notes.length+a.events.length+a.clips.length,0);
  assert.equal(b.notes[0].release,44);assert.equal(b.notes[1].muted,true);
  assert.deepEqual(b.events.map(e=>e.beat),[3.75,4.25,5.5,7.25]);
  const opened=Project.parse(JSON.parse(Project.json(p))).tracks[1];
  assert.deepEqual(opened.clips,b.clips);assert.equal(opened.notes[1].endTime,7.25);
});
test('左右裁剪截断长音并保留控制状态和踏板终点',()=>{
  const p=sample(),t=p.tracks[0],r=inspect(p);
  Clips.apply(r,r.get(t),'trim',{start:1.25,end:3});
  assert.deepEqual(t.notes.map(n=>[n.startTime,n.endTime]),[[1.25,1.75],[2,3]]);
  assert.equal(t.notes[1].choke,true);
  assert.deepEqual(t.events.map(e=>[e.beat,e.value]),[[1.25,256],[1.25,47],[2.25,127],[3,0]]);
  assert.equal(Project.parse(p).tracks[0].notes[1].endTime,3);
});
test('拆分和拼接不改变声音，重复出独立副本，多轨范围按相对位置粘贴',()=>{
  const p=sample(),[a,b]=p.tracks;
  let r=inspect(p);
  Clips.apply(r,r.get(a),'split',{at:1});
  assert.equal(a.clips.length,2);assert.equal(a.notes[0].endTime,1.75);
  r=inspect(p);Clips.apply(r,r.get(a),'join');
  assert.equal(a.clips.length,1);assert.equal(a.events.length,4);
  r=inspect(p);Clips.apply(r,r.get(a),'repeat',{count:2});
  assert.equal(a.notes.length,6);assert.notEqual(a.notes[0],a.notes[2]);
  assert.equal(a.notes[4].startTime,8);
  r=inspect(p);const saved=Clips.snapshot(r.get(a).slice(0,2));
  Clips.apply(r,saved,'paste',{offset:1,delta:8});
  assert.equal(b.clips.length,2);assert.equal(b.notes[2].startTime,12);
  r=inspect(p);Clips.apply(r,[r.get(a)[1],r.get(b)[0]],'repeat',{count:1});
  assert.equal(a.notes.at(-1).startTime,14);assert.equal(b.notes.at(-1).startTime,18);
});
test('碰撞、无效偏移、超大复制和旧标记重叠时整批操作不改工程',()=>{
  const p=require('./sample')(),[a,b]=p.tracks,r=inspect(p),before=JSON.stringify(p);
  for(const [op,opt] of [['repeat',{count:65}],['move',{offset:-1}],['move',{delta:-1}],['move',{delta:4}],['copy',{delta:0}],['split',{at:0}]]){
    assert.throws(()=>Clips.apply(r,[r.get(a)[0],r.get(b)[0]],op,opt));
    assert.equal(JSON.stringify(p),before);
  }
  a.clips=[{name:'a',start:0,end:5},{name:'b',start:3,end:6}];
  const overlaps=inspect(p);
  assert.throws(()=>Clips.apply(overlaps,overlaps.get(a).slice(0,1),'delete'),/重叠/);
  assert.equal(a.notes.length,32);
});

function sustained(){
  const p=Project.create(),a=p.tracks[0],b=Project.track('0:4',1);
  p.tracks.push(b);
  a.notes=[{midiNote:60,startTime:3,endTime:3.5,velocity:88}];
  a.events=[{type:'cc',number:64,beat:3.25,value:127},{type:'cc',number:64,beat:5,value:0}];
  b.notes=[{startTime:9,endTime:10,midiNote:54,velocity:70},{startTime:12,endTime:14,midiNote:65,velocity:89}];
  Project.events.compile(p);
  return {p,a,b,r:inspect(p)};
}
test('单独搬动或复制踏板起点不延长目标轨后续内容，整组搬动保留跨界踏板',()=>{
  for(const op of ['move','copy','paste'])for(const whole of [false,true]){
    const {p,a,b,r}=sustained(),units=r.get(a).slice(0,whole?2:1);
    Clips.apply(r,op==='paste'?Clips.snapshot(units):units,op,{offset:1});
    Project.events.compile(p);
    assert.deepEqual(b.events.map(e=>e.beat),[3.25,whole?5:4]);
    assert.deepEqual(b.notes.map(n=>n.endTime),[10,14,whole?5:4]);
    if(op!=='move')assert.equal(a.notes[0].endTime,5);
    assert.deepEqual(Project.parse(p).tracks[1].events,b.events);
  }
});
test('移走或删除后半段的抬踏板不会遗留前半段的延音，控制器复位可代替抬起',()=>{
  for(const op of ['move','delete']){
    const {p,a,r}=sustained();
    Clips.apply(r,[r.get(a)[1]],op,{offset:1});
    Project.events.compile(p);
    assert.deepEqual(a.events.map(e=>[e.beat,e.value]),[[3.25,127],[4,0]]);
    assert.equal(a.notes[0].endTime,4);
  }
  const {p,a,b}=sustained();
  a.events[1]={type:'cc',number:121,value:0,beat:3.75};
  const r=inspect(p);
  Clips.apply(r,r.get(a),'copy',{offset:1});
  assert.deepEqual(b.events.map(e=>e.number),[64,121]);
});
