'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Project=global.Project=require('../js/project');
global.bound=(v,a,b)=>Math.max(a,Math.min(b,v));
const Session=require('../js/session');
const NoteStream=require('../js/note-stream');
const SoundFont=require('../js/sf2');
const bytes=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
const font=new SoundFont(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const cc=(beat,number,value)=>({type:'cc',beat,number,value});
const note=(startTime,endTime,midiNote=60,velocity=90)=>({startTime,endTime,midiNote,velocity});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const round=x=>Math.round(x*1e6)/1e6;
const rows=items=>items.map(e=>[e.pitch,round(e.start),round(e.end)]);
function fixture(p){
  const fired=[],clicks=[];
  const audio={
    ctx:{currentTime:10},font,bankFor:()=>font,silence(){},start(){},
    tick(at,major){clicks.push([at,major]);},
    play(t,k,v,at,length,playback,regions,expression,program,elapsed=0){
      if(playback)fired.push({t,k,v,at,length,expression,program,elapsed});
      return ()=>{};
    }
  };
  const s=new Session(audio,()=>{},m=>{throw Error(m);},p);
  const stream=new NoteStream(s);
  const start=(record=false)=>{s.start(record);clearInterval(s.timer);};
  const step=dt=>{audio.ctx.currentTime=10+dt;s.schedule();};
  return {s,stream,fired,clicks,start,step};
}

test('音流 · 暂停预览从光标冻结，延音跨越变速点，键位与移调后的采样音高分别保留',()=>{
  const p=Project.create(),t=p.tracks[0];
  t.transpose=12;
  t.notes=[note(2.5,4,67),note(0,2,60),note(1,1.5,63,0),{...note(1,4,68),muted:true},note(1,2,123)];
  p.tempos=[{beat:2,bpm:60}];
  const extra=Project.track('0:33',1,{notes:[note(0,2,36)],mute:true});
  p.tracks.push(extra,Project.track('128:32',2,{notes:[note(1,2,12)]}));
  const {s,stream,fired}=fixture(p);
  s.seek(.75);
  const before=s.snapshot().data;
  const a=stream.playback(1,2);
  assert.deepEqual(rows(a),[[60,-.375,.625],[67,1.125,2.625]]);
  assert.deepEqual(a.map(e=>e.soundingPitch),[72,79]);
  assert.equal(a[0].n,t.notes[1]);assert.equal(a[0].t,t);
  assert.deepEqual(stream.playback(300,2),a);
  assert.equal(s.snapshot().data,before);assert.equal(fired.length,0);assert.equal(s.timeline.size,0);
  extra.mute=false;extra.solo=true;
  assert.deepEqual(rows(stream.playback(2,1)),[[36,-.375,.625]]);
  extra.visible=false;
  assert.deepEqual(rows(stream.playback(2,1)),[[60,-.375,.625]]);
  t.level=0;assert.deepEqual(stream.playback(2,1),[]);
});

test('音流 · 预备拍不提前落键，6/8 附点节拍、变速变拍及跨小节线对齐引擎',()=>{
  const p=Project.create();
  Object.assign(p,{beatsPerMeasure:6,denominator:8,clickClocks:36,
    tempos:[{beat:3,bpm:60}],meters:[{beat:3,beatsPerMeasure:3,denominator:4}]});
  p.tracks[0].notes=[note(0,1),note(3,4,67)];
  const {s,stream,start,step,clicks}=fixture(p);
  s.countIn=1;s.metronome=true;start(true);
  const grid=stream.grid(10,6.1);
  assert.deepEqual(grid.filter(e=>e.countIn).map(e=>[e.time,e.major]),
    [[0,true],[.75,false]]);
  assert.deepEqual(grid.filter(e=>!e.countIn).map(e=>[e.time,e.bar,e.major]),
    [[1.5,1,true],[2.25,1,false],[3,2,true],[4,2,false],[5,2,false],[6,3,true]]);
  assert.deepEqual(stream.playback(10,1),[]);
  assert.deepEqual(rows(stream.playback(10,4)),[[60,1.5,2],[67,3,4]]);
  s.noteOn('test',65);s.noteOff('test');assert.equal(p.tracks[0].notes.length,2);
  for(let i=1;i<=300;i++)step(i*.02);
  assert.deepEqual(clicks.map(([t,m])=>[round(t-10),m]),grid.map(e=>[e.time,e.major]));
  s.stop();
});

test('音流 · 已调度的提前起音、定位补发及繁忙帧后的迟发均采用实际音频时间',()=>{
  const p=Project.create();
  p.tracks[0].notes=[note(0,3),note(1.4,2,64),note(2,3,67),note(2.5,4,71)];
  const {s,stream,start,step,fired}=fixture(p);
  s.seek(1.25);start();
  assert.equal(fired.length,2);
  assert.deepEqual(rows(stream.playback(10,.5)),[[60,0,.875],[64,.075,.375],[67,.375,.875]]);
  step(.4);
  assert.deepEqual(rows(stream.playback(10.45,.5)),[[60,-.45,.425],[67,-.05,.425],[71,.175,.925]]);
  assert.equal(fired.length,3);
  s.seek(3.25);
  assert.deepEqual(rows(stream.playback(10.4,1)),[[71,0,.375]]);
  s.stop(false);
  assert.deepEqual(rows(stream.playback(500,1)),[[71,-.375,.375]]);
});

test('音流 · 跨轨共享通道的 CC123、延音与 CC120 截断收尾，缺失程序与无法命中的音不显示',()=>{
  const p=Project.create(),t=p.tracks[0];
  t.channel=2;t.notes=[note(0,6),note(1.2,1.4,61),note(1.5,2,62),note(4,5,63)];
  p.tracks.push(Project.track('0:0',1,{channel:2,events:[
    cc(.25,64,127),cc(1,123,0),cc(1.5,120,0),cc(3,64,0),cc(3.75,0,1),{beat:4,type:'program',value:108}
  ]}));
  const {s,stream,start,step}=fixture(p);
  const expected=[[60,0,.75],[61,.6,.75],[62,.75,1.5]];
  assert.deepEqual(rows(stream.playback(10,5)),expected);
  start();assert.deepEqual(rows(stream.playback(10,5)),expected);
  step(.8);
  assert.deepEqual(rows(stream.playback(10.8,5)),[[62,0,.7]]);
  s.seek(3);assert.deepEqual(stream.playback(10.8,5),[]);
  s.stop();
});

test('音流 · 同 tick 换库前后发音各自取样，定位与跨 A 的长音追赶当前表情和弯音',()=>{
  const p=Project.create(),t=p.tracks[0];
  // Notes 60 and 61 straddle a switch to a bank absent from TimGM6mb.
  // At beat 2 the channel switches back. Neither existing voice changes bank.
  t.channel=3;
  t.notes=[{...note(1,4,60),onOrder:[1,2]},{...note(1,4,61),onOrder:[1,5]},note(2,4,64)];
  p.tracks.push(Project.track('0:4',1,{channel:3,events:[
    {beat:1,type:'program',value:26,midiOrder:[1,1]},
    {...cc(1,0,1),midiOrder:[1,3]},{beat:1,type:'program',value:26,midiOrder:[1,4]},
    cc(1.25,11,51),{beat:1.5,type:'bend',value:-2048},
    cc(2,0,0),{beat:2,type:'program',value:4},cc(2.25,11,88)
  ]}));
  const {s,stream,start,fired}=fixture(p);
  const before=s.snapshot().data;
  assert.deepEqual(rows(stream.playback(10,3)),[[60,.5,2],[64,1,2]]);
  s.seek(1.75);
  assert.deepEqual(rows(stream.playback(10,1)),[[60,-.375,1.125],[64,.125,1.125]]);
  s.seek(2.5);
  assert.deepEqual(rows(stream.playback(10,1)),[[60,-.75,.75],[64,-.25,.75]]);
  assert.equal(s.snapshot().data,before);assert.equal(fired.length,0);
  const resolve=s.resolve.bind(s),seen=[];
  s.resolve=(track,state)=>{
    const id=resolve(track,state);
    if(track===t)seen.push([id,state.cc[11],state.bend]);
    return id;
  };
  s.setRange(1.75,3);s.seek(2.5);
  const prediction=stream.playback(10,.8);
  assert.deepEqual(rows(prediction),[[60,-.375,.25],[64,-.25,.25],[60,.25,.875],[64,.375,.875]]);
  assert.ok(seen.some(([id,exp,bend])=>id==='0:26' && exp===88 && bend===-2048));
  assert.ok(seen.some(([id,exp,bend])=>id==='0:26' && exp===51 && bend===-2048));
  start();
  try{
    assert.deepEqual(fired.map(f=>[f.k,f.program,f.expression.initial.cc[11]]),[[60,'0:26',88],[64,'0:4',88]]);
    assert.deepEqual(rows(stream.playback(10,.8)),[[60,0,.25],[64,0,.25],[60,.25,.875],[64,.375,.875]]);
  }finally{s.stop();}
});

test('音流 · 单 tick 内强制停音与踏板次序准确，定位不扫描长音后的整段自动化',()=>{
  const p=Project.create(),t=p.tracks[0];
  t.notes=[{...note(1,2,60),onOrder:[1,1]},{...note(1,2,61),onOrder:[1,3],offOrder:[2,4]},
    {...note(1,2,62),onOrder:[1,5],offOrder:[2,6]},note(4,100,64)];
  let reads=0;
  t.events=[{...cc(1,120,0),midiOrder:[1,2]},{...cc(2,64,127),midiOrder:[2,5]},cc(3,64,0),
    ...Array.from({length:5507},(_,i)=>({type:'cc',number:11,value:30+i%90,get beat(){reads++;return 5+i/64;}}))];
  const {s,stream}=fixture(p);
  assert.deepEqual(rows(stream.playback(10,2)),[[61,.5,1],[62,.5,1.5]]);
  s.seek(6);reads=0;
  assert.deepEqual(rows(stream.playback(10,.5)),[[64,-1,47]]);
  assert.ok(reads<100,'曲线事件访问量 '+reads);
  reads=0;stream.playback(11,.5);
  assert.equal(reads,0);
});

test('音流 · A–B 从区间中部开始，下轮补发跨 A 的长音，在 B 截断，边界不会重复',()=>{
  const p=Project.create();
  p.tempos=[{beat:3,bpm:60}];p.range={start:2,end:5};
  p.tracks[0].notes=[note(1,3.2,64),note(4.75,5.5,65),note(5,6,66)];
  const {s,stream,start,step}=fixture(p);
  s.loop=true;s.seek(4.8);start();
  assert.deepEqual(rows(stream.playback(10,3)),[[65,0,.2],[64,.2,.9],[65,2.45,2.7],[64,2.7,3.4]]);
  assert.deepEqual(stream.grid(10,3).map(e=>[round(e.time),e.bar,e.major]),
    [[.2,1,false],[.7,1,false],[1.7,2,true],[2.7,1,false]]);
  step(.12);
  assert.deepEqual(rows(stream.playback(10.12,.7)),[[65,-.12,.08],[64,.08,.78]]);
  step(.21);
  assert.deepEqual(rows(stream.playback(10.21,.7)),[[64,-.01,.69]]);
  s.stop();s.seek(12);
  assert.deepEqual(rows(stream.playback(95,1)),[[64,0,.7]]);
});

test('音流 · 短循环中同一音符的不同轮次不能去重，极端时钟不无限展开',()=>{
  const p=Project.create();
  p.range={start:0,end:1/16};p.tracks[0].notes=[note(0,1)];
  const {s,stream,start}=fixture(p);
  s.loop=true;start();
  assert.equal(s.playing.length,4);
  const events=stream.playback(10,.17);
  assert.equal(events.length,6);
  events.forEach((e,i)=>{close(e.start,i/32);close(e.end,(i+1)/32);});
  s.stop();
  p.bpm=6000;s.commit();
  assert.equal(stream.grid(10,1000).length,256);
  assert.equal(stream.playback(10,1000).length,256);
  for(const seconds of [0,-1,Infinity,NaN]){
    assert.deepEqual(stream.grid(10,seconds),[]);assert.deepEqual(stream.playback(10,seconds),[]);
  }
});

test('音流 · 本轮录入只上行，叠录下一轮可见；替换与分遍录音仅显示伴奏',()=>{
  const p=Project.create();
  p.range={start:0,end:2};
  p.tracks[0].notes=[note(.5,1,60)];
  p.tracks.push(Project.track('0:33',1,{notes:[note(.5,1,36)]}));
  const {s,stream,start,step}=fixture(p);
  s.loop=true;start(true);step(.05);s.noteOn('new',65);
  const takes=()=>rows(stream.playback(s.audio.ctx.currentTime,1.3)).filter(e=>e[0]===65);
  assert.deepEqual(takes(),[]);
  step(.18);s.noteOff('new');
  assert.deepEqual(takes(),[[65,.87,1]]);
  step(.98);assert.deepEqual(takes(),[[65,.07,.2],[65,1.07,1.2]]);
  step(1.08);assert.deepEqual(takes(),[[65,-.03,.1],[65,.97,1.1]]);
  s.stop();
  for(const mode of ['replace','passes']){
    s.recordMode=mode;start(true);
    assert.ok(stream.playback(11.08,2.1).length>0);
    assert.ok(stream.playback(11.08,2.1).every(e=>e.t===p.tracks[1]));
    s.stop();
  }
});

test('音流 · 仅查询窗口索引，修改及撤销后清除旧音域和力度缓存',()=>{
  const p=Project.create(),t=p.tracks[0];
  let reads=0;
  t.notes=Array.from({length:5507},(_,i)=>({get startTime(){reads++;return i;},endTime:i+.5,midiNote:60,velocity:93}));
  const {s,stream}=fixture(p);
  s.seek(3000);reads=0;
  const preview=stream.playback(25,2);
  assert.equal(preview.length,4);assert.ok(reads<150,'窗口访问 '+reads);
  t.notes=[note(3001,3002,64,67)];s.commit();
  assert.deepEqual(rows(stream.playback(25,2)),[[64,.5,1]]);
  t.notes[0].velocity=0;s.commit('velocity',true);
  assert.deepEqual(stream.playback(25,2),[]);
  s.history();s.seek(3000);assert.deepEqual(rows(stream.playback(25,2)),[[64,.5,1]]);
});

test('音流 · 实际九轨音符与 22 ms 音频调度窗口逐帧一致，预读过程无额外发声',()=>{
  const p=Project.parse(JSON.parse(fs.readFileSync(path.join(__dirname,'../songs/rhythm.json'),'utf8')));
  const {s,stream,start,step,fired}=fixture(p);
  start();
  for(const beat of [0,63.8,121.5,180,333.3,482.2]){
    s.seek(beat);
    const base=s.audio.ctx.currentTime;
    for(let j=0;j<18;j++){
      const now=base+.022*j;step(now-10);
      const count=fired.length,events=stream.playback(now,2.5);
      assert.equal(fired.length,count);
      const queued=events.filter(e=>e.start<.11-1e-8);
      const expected=s.playing.filter(a=>a.at<now+.11-1e-8 && a.until>now);
      assert.equal(queued.length,expected.length);
      for(const a of expected){
        const row=queued.find(e=>e.n===a.n && e.t===a.t);
        assert.ok(row);close(row.start,a.at-now);close(row.end,a.until-now);
      }
    }
  }
  s.stop();
});

test('定位到踏板和长音中间时传入真实经过秒数，变速与循环均不重复音头',()=>{
  const p=Project.create();
  p.bpm=120;p.tempos=[{beat:1,bpm:60}];
  const t=p.tracks[0];
  t.notes=[note(0,.5,60),note(.5,4,64),note(2,3,67)];
  t.events=[cc(.25,64,127),cc(3.75,64,0)];
  const {s,start,fired,step}=fixture(p);
  s.setRange(1.5,3);s.seek(2);start();
  try{
    assert.deepEqual(fired.map(e=>[e.k,round(e.elapsed),round(e.length)]),[[60,1.5,1],[64,1.25,1],[67,0,1]]);
    step(.94);
    assert.deepEqual(fired.slice(3).map(e=>[e.k,round(e.elapsed),round(e.length)]),[[60,1,1.5],[64,.75,1.5]]);
    s.seek(2.5);
    assert.deepEqual(fired.slice(5).map(e=>[e.k,round(e.elapsed)]),[[60,2],[64,1.75],[67,.5]]);
  }finally{s.stop();}
});
