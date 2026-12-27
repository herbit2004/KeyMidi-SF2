'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Project=global.Project=require('../js/project'),E=Project.events;
const Midi=global.Midi=require('../js/midi');
global.bound=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const Port=require('../js/devices'),Session=require('../js/session');
const SFMod=require('../js/sf-mod'),SF2=require('../js/sf2'),fixture=require('./sf2-fixture');
const json=p=>Project.parse(JSON.parse(Project.json(p)));
const makeSession=(p,audio={silence(){}})=>new Session(audio,()=>{},msg=>{throw Error(msg);},p);
const cc=(beat,number,value)=>({type:'cc',beat,number,value});
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);

// Hand-built 96 PPQN fixtures. Each row starts with a delta tick count.
// Neither the fixture nor the output event reader uses the production SMF codec.
function smf(...tracks){
  const chunks=tracks.flatMap(rows=>{
    const body=rows.flatMap(([dt,...data])=>dt<128?[dt,...data]:[(dt>>7)|128,dt&127,...data]);
    assert.ok(body.length<256);
    return [77,84,114,107,0,0,0,body.length,...body];
  });
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,+(tracks.length>1),0,tracks.length,0,96,...chunks]).buffer;
}
const eot=dt=>[dt,255,47,0];
function chunks(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),tracks=[];
  let i=14;
  const byte=()=>v.getUint8(i++);
  function variable(){
    let n=0,b;
    do{b=byte();n=n*128+(b&127);}while(b&128);
    return n;
  }
  while(i<v.byteLength){
    i+=4;
    const end=i+4+v.getUint32(i);i+=4;
    const data=[];let tick=0;
    while(i<end){
      tick+=variable();
      const s=byte();
      if(s===255){
        const type=byte(),n=variable();i+=n;
        if(type===47)break;
      }else data.push([tick,s,byte(),...([12,13].includes(s>>4)?[]:[byte()])]);
    }
    assert.equal(i,end);
    tracks.push({tick,data});
  }
  return tracks;
}

test('SMF 轨尾 · 两小节循环最后七拍半的休止跨 JSON 与两种 MIDI 格式保留',()=>{
  const input=smf([[0,144,60,88],[48,128,60,34],eot(720)]);
  const p=json(Midi.read(input).project);
  assert.equal(makeSession(p).length,8);
  assert.equal(p.tracks[0].notes[0].endTime,.5);
  for(const format of [0,1]){
    const bytes=Midi.write(p,format);
    assert.equal(chunks(bytes).at(-1).tick,768);
    const q=Midi.read(bytes.buffer).project;
    assert.equal(E.compile(q).end,8);
    q.tracks[0].notes[0].endTime=9;
    assert.equal(chunks(Midi.write(q,format)).at(-1).tick,864);
  }
  const q=Midi.read(smf([[0,144,60,90],[96,128,60,0],eot(0)])).project;
  q.tracks[0].notes[0].endTime=.25;
  assert.equal(makeSession(q).length,.25);
  assert.equal(chunks(Midi.write(q,0))[0].tick,24);
  p.tracks[0].notes=[];
  assert.equal(makeSession(p).length,0);
  assert.equal(makeSession(Project.create()).length,0);
  assert.throws(()=>Project.parse({...p,midiEnd:-1}),/尾拍/);
});

test('SMF 轨尾 · 指挥轨、乐器轨各自的休止与未放开的踏板',()=>{
  const input=smf([eot(768)],[[0,144,62,85],[24,176,64,127],[24,128,62,80],eot(144)],
    [[0,145,64,86],[96,129,64,10],eot(288)]);
  const p=json(Midi.read(input).project);
  assert.equal(E.compile(p).end,8);
  assert.equal(p.tracks[0].notes[0].endTime,8);
  assert.equal(E.keyUp(p.tracks[0].notes[0]),.5);
  assert.deepEqual(chunks(Midi.write(p,1)).map(t=>t.tick),[768,192,384]);
  assert.equal(chunks(Midi.write(p,0))[0].tick,768);
});

test('时长吸附只改实际按键时长，保留短音，按 CC64 重算踏板尾部，支持撤销',()=>{
  const input=smf([[0,144,60,93],[6,176,64,127],[6,128,60,45],[84,144,62,84],
    [66,128,62,52],[54,176,64,0],eot(0)]);
  const p=Midi.read(input).project,s=makeSession(p);
  s.selectAll();s.snapNotes(true);
  const shape=track=>track.notes.map(n=>[n.midiNote,E.keyUp(n),n.endTime,n.release]);
  const expected=[[60,.125,2.25,45],[62,2,2.25,52]];
  assert.deepEqual(shape(s.current),expected);
  assert.deepEqual(shape(Midi.read(Midi.write(s.p).buffer).project.tracks[0]),expected);
  s.history();
  assert.equal(E.keyUp(s.current.notes[1]),1.6875);
  s.history(true);assert.deepEqual(shape(s.current),expected);
});

test('模拟 Web MIDI · 独奏换音色拆出的声部时，共享弯音、踏板、音量各发一次',()=>{
  const input=smf([[0,192,26],[0,176,7,85],[0,144,60,91],[96,128,60,45],[0,192,4],
    [0,176,64,127],[0,224,0,96],[0,144,64,100],[48,128,64,45],[48,176,64,0],
    [0,192,11],[0,144,65,86],[96,128,65,0],eot(0)]);
  const p=Midi.read(input).project,s=makeSession(p),sent=[];
  const out=new Port({send:d=>sent.push(d)},msg=>{throw Error(msg);});
  p.tracks[1].solo=true;
  for(const multiple of [false,true]){
    p.tracks[2].solo=multiple;
    const before=JSON.stringify(p);
    out.prepare(s);sent.length=0;
    out.seek(0,Infinity);out.schedule(5,0,Project.clock(p),0);
    const file=Midi.write(Midi.exchange(p,{audible:true}).project,0);
    assert.deepEqual(sent,chunks(file)[0].data.map(row=>row.slice(1)));
    assert.equal(sent.filter(d=>d[0]===224).length,1);
    assert.deepEqual(sent.filter(d=>d[0]===176),[[176,7,85],[176,64,127],[176,64,0]]);
    assert.deepEqual(sent.filter(d=>d[0]===144).map(d=>d[1]),multiple?[64,65]:[64]);
    assert.equal(out.assignment.get(p.tracks[1]),0);
    assert.equal(JSON.stringify(p),before);
  }
});

test('CC123 在本通道抬键且遵守踏板，CC120 截断尾音，其他通道和后续按键独立',()=>{
  const input=smf([[0,144,60,91],[0,145,65,96],[12,176,64,127],[36,144,62,87],
    [48,176,123,0],[24,144,67,89],[24,176,120,0],[48,144,69,92],[24,128,69,43],
    [48,176,64,0],[24,129,65,49],eot(0)]);
  const {project:p,warnings}=Midi.read(input);
  assert.deepEqual(warnings,[]);
  for(const project of [p,json(p),Midi.read(Midi.write(p).buffer).project]){
    const a=project.tracks.find(t=>t.channel===0),b=project.tracks.find(t=>t.channel===1);
    assert.deepEqual(a.notes.map(n=>[n.midiNote,E.keyUp(n),n.endTime]),
      [[60,1,1.5],[62,1,1.5],[67,1.5,1.5],[69,2.25,2.75]]);
    assert.equal(b.notes[0].endTime,3);
    const lane=E.compile(project).lanes.get(a);
    assert.equal(lane.expression(0,1.5,x=>x/2).cut,.75);
    assert.equal(lane.expression(2,2.75,x=>x/2).cut,undefined);
  }
});

test('编辑器加入的通道停音消息可移动和移除，不破坏长音，也不截断实时踏板下的 CC123',()=>{
  const p=Project.create(),t=p.tracks[0],n={startTime:0,endTime:5,midiNote:60,velocity:90};
  t.notes.push(n);t.events=[cc(.5,64,127),cc(1,123,0),cc(2,120,0),cc(3,64,0)];
  assert.equal(E.compile(p).lanes.get(t).soundingEnd(n),2);
  t.events.splice(2,1);
  assert.equal(E.compile(p).lanes.get(t).soundingEnd(n),3);
  t.events=[];
  assert.equal(E.compile(p).lanes.get(t).soundingEnd(n),5);
  const log=[],s=makeSession(p,{cutTrack:()=>log.push('cut')});
  s.live.set('key',{track:t,pitch:60,off:()=>log.push('off')});
  s.sustain('pedal',true,t);s.control(t,cc(0,123,0),false);
  assert.equal(s.live.size,1);assert.deepEqual(log,[]);
  s.control(t,cc(0,120,0),false);
  assert.deepEqual(log,['off','cut']);assert.equal(s.live.size,0);
  assert.equal(s.damped(t),true);
});

test('SF2 自动释放 · 调度 CC120 时采用快速收音，早先的松键保留原循环释放调度',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../js/audio.js'),'utf8');
  const Sampler=vm.runInNewContext(src+'\nSampler',{SFMod,Project,clearTimeout});
  const bank=new SF2(fixture());
  bank.buffer=()=>({sampleRate:16000,duration:.05});
  function plan(duration,cut,velocity=48){
    const stops=[],targets=[];
    const param=()=>({setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},
      cancelAndHoldAtTime(){},setTargetAtTime:(...a)=>targets.push(a)});
    const node=()=>({connect:x=>x,gain:param(),playbackRate:param(),pan:param(),frequency:param(),
      detune:param(),Q:param(),start(){},stop:t=>stops.push(t)});
    const ctx={currentTime:0,sampleRate:44100,startRendering(){},createGain:node,createStereoPanner:node,
      createBufferSource:node,createBiquadFilter:node,createOscillator:node};
    const engine=new Sampler();
    engine.font=bank;engine.start=()=>ctx;engine.inputFor=()=>({});engine.effects=false;
    engine.play({patch:'0:4',tone:{release:600}},60,velocity,0,duration,true,undefined,
      {initial:E.state(),changes:[],cut});
    return {stops,targets};
  }
  near(plan(.4).stops.at(-1),1);
  near(plan(.4,.4).stops.at(-1),.412);
  near(plan(.4,.2).stops.at(-1),.212);
  const tail=plan(.08,.4,92);
  assert.ok(tail.targets.some(([v,t])=>v===0 && t===.4));
  assert.ok(tail.stops.includes(.08)); // original loop exits on key-up
  near(tail.stops.at(-2),.68); // the continuation first gets its natural end
  near(tail.stops.at(-1),.412); // CC120 then retires it after its 12 ms fade
});

const sameTickProgram=[
  [0,176,0,1],[0,176,32,5],[0,192,26],[0,144,60,95],
  [0,176,0,0],[0,176,32,0],[0,192,4],[0,176,11,65],[0,144,67,81],
  [48,176,11,79],[48,192,56],[0,144,64,94],[0,192,25],[0,144,72,88],
  [24,176,32,7],[72,128,60,33],[0,128,67,39],[0,128,64,43],[0,128,72,51],eot(0)
];
const phrases=p=>p.tracks.flatMap(t=>t.notes.map(n=>[n.midiNote,t.patch]));
const patches=[[60,'133:26'],[67,'0:4'],[64,'0:56'],[72,'0:25']];
function hardware(p,begin=0,limit=5){
  const sent=[],port=new Port({send:d=>sent.push(d)},msg=>{throw Error(msg);});
  port.prepare(makeSession(p));port.seek(begin,Infinity);port.schedule(limit,0,Project.clock(p),0);
  return sent;
}

test('同 tick 换音色 · 同通道四个声部分拆编辑、JSON、格式 0 / 1 和 Web MIDI 顺序一致',()=>{
  const p=json(Midi.read(smf(sameTickProgram)).project);
  const wire=sameTickProgram.slice(0,-1).map(r=>r.slice(1));
  assert.deepEqual(hardware(p),wire);
  for(const format of [0,1]){
    let q=p;
    for(let i=0;i<2;i++){
      assert.deepEqual(phrases(q),patches);
      const bytes=Midi.write(q,format),out=chunks(bytes);
      assert.equal(out.length,format+1);
      assert.deepEqual(out.at(-1).data.map(r=>r.slice(1)),wire);
      q=json(Midi.read(bytes.buffer).project);
    }
    assert.deepEqual(phrases(q),patches);
  }
  // An earlier attack gets its own program during a seek. The final
  // CC32 is a pending bank change, not part of any sounding voice.
  const st=E.state(),heard=[];
  for(const d of hardware(p,1.5,1.75)){
    const ev=E.fromBytes(...d);
    if(ev)E.apply(st,ev);
    if(d[0]===144)heard.push([d[1],st.bank+':'+st.program]);
  }
  assert.deepEqual(heard,patches);
  assert.equal(st.program,25);assert.equal(st.cc[32],7);
});

test('同 tick 换音色 · 实时预排、从长音中间定位与离线导出均按起音取样，连续表情按游标读取',async()=>{
  const p=json(Midi.read(smf(sameTickProgram)).project);
  const font={index:new Map(patches.map(([,id])=>[id,{}])),match:()=>[{}]};
  const calls=[],audio={font,start(){},silence(){},bankFor:()=>font,ctx:{currentTime:0},play:(...args)=>calls.push(args)};
  const s=makeSession(p,audio);
  const voices=()=>calls.map(v=>[v[1],v[8]]);
  try{
    s.start();
    assert.deepEqual(voices(),patches.slice(0,2));
    assert.equal(calls[0][7].initial.cc[11],undefined);
    assert.equal(calls[0][7].changes[0].offset,0);
    assert.equal(calls[1][7].initial.cc[11],65);
    audio.ctx.currentTime=.49;s.schedule();
    assert.deepEqual(voices(),patches);
    calls.length=0;s.seek(1.5);
    assert.deepEqual(voices(),patches);
    assert.ok(calls.every(v=>v[7].initial.cc[11]===79));
  }finally{s.stop();}
  calls.length=0;
  const src=fs.readFileSync(path.join(__dirname,'../js/bounce.js'),'utf8');
  const bounce=vm.runInNewContext(src+'\nBounce',{Project,performance,AudioFile:{cancelled(){},async pause(){}},
    OfflineAudioContext:class{async startRendering(){return {};}},
    Sampler:class{start(){} bankFor(){return font;} play(...args){calls.push(args);}}});
  const plan=bounce.plan(s,{});
  await bounce.render(plan,plan.jobs[0],()=>{});
  assert.deepEqual(voices(),patches);
});

test('同 tick 踏板 · CC64 前抬键与之后抬键音长不同，零力度抬键、非整数拍与两次往返',()=>{
  const p=Midi.read(smf([[0,144,60,91],[0,144,64,79],[19,144,60,0],[0,176,64,127],
    [0,128,64,47],[365,176,64,0],eot(0)])).project;
  const expected=[[128,60,0],[176,64,127],[128,64,47]];
  for(const format of [0,1]){
    let q=json(p);
    for(let i=0;i<2;i++){
      const [a,b]=q.tracks[0].notes;
      assert.equal(a.endTime,19/96);assert.equal(E.keyUp(b),19/96);assert.equal(b.endTime,4);
      assert.deepEqual(hardware(q).slice(-4,-1),expected);
      const bytes=Midi.write(q,format);
      assert.deepEqual(chunks(bytes).at(-1).data.filter(r=>r[0]===19).map(r=>r.slice(1)),
        [[144,60,0],...expected.slice(1)],'保留源文件的零力度 Note On，实时输出使用标准 Note Off');
      q=Midi.read(bytes.buffer).project;
    }
  }
  const draft=Project.create(),t=draft.tracks[0];
  t.notes.push({midiNote:60,startTime:0,endTime:1,velocity:90});
  t.events=[cc(1,64,127),cc(2,64,0)];
  E.compile(draft);
  assert.equal(t.notes[0].endTime,2);
  assert.equal(Midi.read(Midi.write(draft).buffer).project.tracks[0].notes[0].endTime,2);
});

test('同 tick 选择延音 · CC66 仅捕获先按下的键，双踏板交接也依次执行',()=>{
  const down=[176,64,127],up=[176,66,0];
  for(const overlap of [true,false]){
    const p=json(Midi.read(smf([[0,144,60,91],[0,176,66,127],[0,144,64,79],[0,144,67,81],
      [24,128,60,25],[0,128,64,31],[48,128,67,42],[24,...(overlap?down:up)],[0,...(overlap?up:down)],
      [96,176,64,0],eot(0)])).project);
    for(const q of [p,Midi.read(Midi.write(p).buffer).project]){
      assert.deepEqual(q.tracks[0].notes.map(n=>n.endTime),[overlap?2:1,.25,.75]);
      const chase=hardware(q,.5,.6).filter(d=>d[0]===144 || d[0]===128 || d[0]===176 && d[1]===66);
      assert.deepEqual(chase,[[144,60,91],[176,66,127],[128,60,25],[144,67,81]]);
    }
  }
});

test('同刻锚点仅对源拍位生效，移动与撤销不污染其他拍位，拒绝损坏的顺序字段',()=>{
  const s=makeSession(Midi.read(smf(sameTickProgram)).project);
  const n=s.current.notes[0];
  s.selected.add(n);s.nudge(1,0);
  const moved=json(s.p);
  const one=chunks(Midi.write(moved,0))[0].data.filter(r=>r[0]===96);
  assert.equal(one.at(-1)[2],60);
  assert.equal(Midi.read(Midi.write(moved,0).buffer).project.tracks.find(t=>t.notes.some(n=>n.midiNote===60)).patch,'0:25');
  s.history();
  assert.deepEqual(hardware(s.p),sameTickProgram.slice(0,-1).map(r=>r.slice(1)));
  s.history(true);
  assert.deepEqual(json(s.p),moved);
  moved.tracks[0].notes[0].onOrder=[1,-1];
  assert.throws(()=>Project.parse(moved),/同刻/);
  delete moved.tracks[0].notes[0].onOrder;
  moved.tracks[0].events[0].midiOrder='bad';
  assert.throws(()=>Project.parse(moved),/同刻/);
});

test('同 tick 踏板交接 · 捕获、抬键、踩延音、松选择延音可以前后相接，CC121 先复位则结束',()=>{
  const release=[128,60,44],down=[176,64,127],up=[176,66,0],reset=[176,121,0];
  for(const [steps,expected] of [
    [[release,down,up],2],[[release,up,down],1],[[release,reset,down],1],[[release,down,reset],1]
  ]){
    const rows=[[0,144,60,88],[24,176,66,127],...steps.map((d,i)=>[i?0:72,...d]),[96,176,64,0],eot(0)];
    const p=json(Midi.read(smf(rows)).project);
    for(const q of [p,Midi.read(Midi.write(p,1).buffer).project]){
      const n=q.tracks[0].notes[0];
      assert.equal(E.keyUp(n),1);assert.equal(n.endTime,expected);
    }
  }
  // No key event occurs when the held pedal is reset and the damper depressed.
  const p=Midi.read(smf([[0,144,60,88],[24,176,66,127],[24,...release],[48,...reset],[0,...down],
    [96,176,64,0],eot(0)])).project;
  assert.equal(p.tracks[0].notes[0].endTime,1);
  assert.equal(Midi.read(Midi.write(p,0).buffer).project.tracks[0].notes[0].endTime,1);
});
