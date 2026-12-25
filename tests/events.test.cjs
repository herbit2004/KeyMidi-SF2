'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Project=global.Project=require('../js/project');
const Midi=global.Midi=require('../js/midi');
const Port=require('../js/devices');
const Session=require('../js/session');
global.bound=(x,a,b)=>Math.min(b,Math.max(x,a));
const E=Project.events;
const near=(a,b,d=1e-7)=>assert.ok(Math.abs(a-b)<d,[a,b].join(' != '));
const cc=(beat,number,value)=>({beat,type:'cc',number,value});
const note=(startTime,endTime,midiNote=60)=>({midiNote,startTime,endTime,velocity:97});
function setup(){
  const p=Project.create(),t=p.tracks[0];
  p.ppq=960;p.bpm=120;p.tempos=[{beat:2,bpm:60},{beat:5,bpm:180}];
  p.meters=[{beat:4,beatsPerMeasure:6,denominator:8},{beat:7,beatsPerMeasure:3,denominator:4}];
  p.markers=[{beat:4,text:'段落 A',type:6}];
  p.meta=[{beat:0,type:89,data:[255,1]}];
  t.channel=4;t.notes=[{...note(0,1),release:39},note(2+1/960,4.5,65),note(5,8,62)];
  t.events=[cc(0,0,0),cc(0,32,0),{beat:0,type:'program',value:0},
    cc(.25,64,127),cc(.5,1,45),cc(.75,7,110),cc(1,10,6),cc(1,11,63),cc(1.75,64,0),
    {beat:2,type:'bend',value:-8192},{beat:2.5,type:'pressure',value:73},
    {beat:2.75,type:'poly',number:65,value:55},{beat:3,type:'bend',value:8191},
    cc(3,91,64),cc(3.25,93,30),{beat:5,type:'program',value:4}];
  return p;
}
test('V1.2 速度分段、非整小节变拍、定位和反算',()=>{
  const p=setup(),map=E.clock(p);
  for(const b of [0,1.1,2,2.1,4,5,7,10,411])near(map.beat(map.seconds(b)),b);
  near(map.seconds(4),3);near(map.seconds(8),5);
  assert.deepEqual(map.locate(6.75),{bar:2,part:6,start:4,tick:240});
  assert.equal(map.locate(7).bar,3);assert.equal(map.ceil(6.1),6.5);
  p.meters[0].beat=2.25;const odd=E.clock(p);
  assert.equal(odd.ceil(2.1),2.25);assert.equal(odd.locate(2.25).bar,2);
});
for(const format of [0,1])test('V1.2 格式 '+format+' · 原 PPQ、弯音双端、触后、控制器、踏板及换音色往返两次',()=>{
  const p=setup();
  let next=p;
  for(let iteration=0;iteration<2;iteration++){
    const binary=Midi.write(next,format);
    assert.equal(binary[9],format);
    const {project:q,warnings}=Midi.read(binary.buffer,'roundtrip');
    assert.deepEqual(warnings,[]);assert.equal(q.ppq,960);
    assert.deepEqual(q.meters,p.meters);near(q.tempos[1].bpm,180,.001);
    assert.deepEqual(q.markers,p.markers);assert.deepEqual(q.meta,p.meta);
    assert.deepEqual(q.tracks.map(t=>t.patch),['0:0','0:4']);
    assert.ok(q.tracks.every(t=>t.channel===4));
    const n=q.tracks[0].notes[0];near(n.endTime,1.75);near(E.keyUp(n),1);assert.equal(n.release,39);
    near(q.tracks[0].notes[1].startTime,2+1/960);
    assert.deepEqual(q.tracks.flatMap(t=>t.events),p.tracks[0].events);
    next=Project.parse(JSON.parse(Project.json(q)));
  }
});
test('V1.2 选择延音只捕获踏板按下时的键，编辑或删除踏板重新计算尾部',()=>{
  const p=Project.create(),t=p.tracks[0];
  t.notes=[note(0,.5),note(.4,.9,62),note(1.2,1.5,64)];
  t.events=[cc(.25,66,127),cc(1,64,127),cc(1.65,66,0),cc(2,64,0)];
  E.compile(p);assert.deepEqual(t.notes.map(n=>n.endTime),[2,.9,2]);
  t.events[3].beat=3;E.compile(p);near(t.notes[0].endTime,3);near(E.keyUp(t.notes[0]),.5);
  t.events=[];E.compile(p);assert.deepEqual(t.notes.map(n=>n.endTime),[.5,.9,1.5]);
});
test('V1.2 检查点跨越 RPN、NRPN、Pitch Bend 和 CC 复位',()=>{
  const events=[cc(0,101,0),cc(0,100,0),cc(0,6,12),cc(0,38,50)];
  for(let k=0;k<100;k++)events.push(cc(k/25,11,k));
  events.push(cc(4,99,1),cc(4,6,48),{beat:4,type:'bend',value:-610},cc(5,121,0));
  const l=E.lane(events);
  near(l.at(4).range,12.5);assert.equal(l.at(4).bend,-610);
  assert.equal(l.at(2.2).cc[11],55);assert.equal(l.at(5).bend,0);
  assert.equal(l.at(5).cc[11],undefined);
  const env=l.expression(1,1.3,b=>b/2);
  assert.equal(env.initial.cc[11],25);near(env.changes[0].offset,.02);
});
test('V1.2 外部端口中途播放恢复音色和踏板，结束清理，不在关闭时透传',()=>{
  const out=[];let clears=0;
  const port=new Port({send:(d,time)=>out.push([d,time]),clear(){clears++;}});
  const p=setup();E.compile(p);const map=Project.clock(p);
  port.prepare({p,audible:()=>true});port.seek(1.25,2.2);
  port.schedule(2.2,0,map,.6);
  assert.ok(out.some(([d])=>d.join()==='196,0'));
  assert.ok(out.some(([d])=>d.join()==='180,64,127'));
  assert.ok(out.some(([d])=>d.join()==='148,60,97'));
  assert.ok(out.some(([d])=>d.join()==='228,0,0'));
  assert.ok(out.some(([d])=>d.join()==='180,123,0'));
  assert.ok(out.every(([,time])=>Number.isFinite(time)));
  port.stop();assert.equal(clears,1);
  out.length=0;port.liveOn('k',p.tracks[0],60,95,'0:4');assert.equal(out.length,0);
  port.thru=true;port.liveOn('k',p.tracks[0],60,95,'0:4');port.liveOff('k');
  assert.deepEqual(out.slice(-2).map(x=>x[0]),[[148,60,95],[132,60,0]]);
});
test('V1.2 定位变速后的持续音，通道中途切换音色，变拍重音排程',()=>{
  const calls=[],clicks=[],font={index:new Map([['0:0',{}],['0:4',{}]]),match:()=>[{}]};
  const audio={font,bankFor:()=>font,ctx:{currentTime:0},start(){},silence(){},play(...args){calls.push(args);return ()=>{};},tick:(...x)=>clicks.push(x)};
  const s=new Session(audio,()=>{},()=>{});s.load(setup());s.seek(3);s.metronome=true;
  s.start();
  try{
    near(calls[0][4],1.5);assert.equal(calls[0][7].initial.bend,8191);
    for(let i=1;i<147;i++){audio.ctx.currentTime=i/50;s.schedule();}
    assert.ok(clicks.some(([time,strong])=>strong && Math.abs(time-1)<1e-6));
    assert.ok(clicks.some(([time,strong])=>strong && Math.abs(time-8/3)<1e-6));
    assert.equal(calls[1][8],'0:4');
    near(calls[1][3],2);near(calls[1][4],1);
  }finally{s.stop();}
});
test('V1.2 非法控制器、分母和 PPQ 拒绝导入',()=>{
  const p=setup();
  p.tracks[0].events.push(cc(0,128,0));assert.throws(()=>Project.parse(p),/编号/);
  p.tracks[0].events.pop();p.meters[0].denominator=3;assert.throws(()=>Project.parse(p),/分母/);
  p.meters=[];p.ppq=-1;assert.throws(()=>Project.parse(p),/PPQ/);
});

test('曲线直线、缓入缓出、逆向手势和精确边界，限制中间事件数',()=>{
  const sample=(shape,t)=>E.ramp(3,4,0,100,shape).find(e=>e.beat===t).value;
  assert.equal(sample('linear',3.25),25);
  assert.equal(sample('smooth',3.25),16);
  assert.equal(sample('smooth',3.75),84);
  assert.equal(sample('slow',3.5),25);
  assert.equal(sample('fast',3.5),75);
  const long=E.ramp(400,1.1,8191,-8192);
  assert.equal(long.length,129);assert.deepEqual(long.at(-1),{beat:1.1,value:-8192});
  assert.deepEqual(E.ramp(0,64,20,20),[{beat:0,value:20},{beat:64,value:20}]);
});
test('片段区间索引在相接边界和嵌套长片段上与完整扫描一致',()=>{
  const items=Array.from({length:2400},(_,i)=>({start:i,end:i%55?i+1:i+900}));
  const query=E.intervals(items,'start','end');
  for(const beat of [0,1,1.5,56,620,1299.5,2403,4500]){
    assert.equal(query.first(beat),Math.min(items.length,Math.ceil(beat)));
    assert.deepEqual(query.between(beat,beat+12),items.filter(u=>u.start<=beat+12 && u.end>=beat));
  }
});

test('随附四秒工程，弯音有返回点，音量渐弱后还原，MIDI 两种格式可重开',()=>{
  const sample=Project.parse(require('../docs/examples/KeyMidi-Curves.json'));
  for(const p of [sample,...[0,1].map(format=>Midi.read(Midi.write(sample,format).buffer,'test').project)]){
    const track=p.tracks[0],lane=E.compile(p).lanes.get(track);
    assert.equal(track.patch,'0:16');
    near(Project.clock(p).seconds(track.notes[0].endTime),4);
    assert.equal(lane.at(2).bend,8191);
    assert.equal(lane.at(4).bend,0);
    assert.equal(lane.at(5.5).cc[7],64);
    assert.equal(lane.at(7).cc[7],0);
    assert.equal(lane.at(8).cc[7],127);
  }
});
