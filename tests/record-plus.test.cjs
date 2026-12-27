'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Project=global.Project=require('../js/project'),Midi=global.Midi=require('../js/midi');
const Session=require('../js/session'),TakeBank=require('../js/takes'),MidiPort=require('../js/devices');
const {Comping,MelodySteps,PerformanceRing}=require('../js/record-plus');
const MidiClock=require('../js/midi-clock');
global.bound=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const close=(a,b,d=.000001)=>assert.ok(Math.abs(a-b)<d,a+' ≠ '+b);
const note=(midiNote,startTime,endTime,extra={})=>({midiNote,startTime,endTime,velocity:84,...extra});
const pedal=(beat,value,number=64)=>({type:'cc',number,value,beat});
function rig(){
  const p=Project.create(),t=p.tracks[0],ctx={currentTime:0},warnings=[];
  const font={index:new Map([['0:0',{}]]),match:()=>[{}]};
  const audio={ctx,font,bankFor:()=>font,start(){return ctx;},silence(){},tick(){},play(){return ()=>{};}};
  const s=new Session(audio,()=>{},v=>warnings.push(v),p);
  return {s,ctx,p,t,warnings};
}
function group(){
  const {s,t,p}=rig();
  const r={start:1,end:6,choice:0,versions:[
    {name:'first',notes:[note(60,1,5,{tail:3.5})],events:[pedal(1.2,127),pedal(5,0)]},
    {name:'second',notes:[note(64,2,5.5,{tail:2.8}),note(67,4,5)],events:[pedal(2.3,100),pedal(5.5,0)]},
    {name:'third',notes:[note(69,2.5,5.5)],events:[]}
  ]};
  t.takes=[r];t.notes.push(note(44,.1,.5),note(66,6,7));TakeBank.apply(t,r,0);s.commit();
  return {s,t,p,r};
}
test('Comp preview is non-destructive, chases the incoming pedal and slices both held voices',()=>{
  const {t,r,p,s}=group(),source=JSON.stringify(p);
  const c=Comping.open(t,r);
  const parts=Comping.paint(c.parts,3,5,1);
  const rendered=c.render(parts);
  assert.equal(JSON.stringify(p),source);
  assert.deepEqual(parts.map(x=>x.source),[0,1,0]);
  assert.deepEqual(rendered.notes.map(n=>[n.midiNote,n.startTime,n.endTime]),[[60,1,3],[64,3,5],[67,4,5]]);
  assert.deepEqual(rendered.events.filter(e=>e.beat===3).map(e=>e.value),[0,100]);
  c.save(parts);s.commit();
  assert.equal(r.choice,3);assert.equal(r.versions.length,4);
  assert.deepEqual(t.notes.map(n=>n.midiNote),[44,66,60,64,67]);
  assert.equal(t.notes.find(n=>n.midiNote===60).endTime,3);
  close(t.notes.find(n=>n.midiNote===64).endTime,5);
  const copy=Project.parse(JSON.parse(Project.json(p)));
  const track=copy.tracks[0],item=track.takes[0];
  assert.deepEqual(item.versions[3].comp,parts);
  assert.deepEqual(Comping.open(track,item).parts,parts);
  TakeBank.choose(track,item,0);assert.deepEqual(track.notes.map(n=>n.midiNote),[44,66,60]);
  TakeBank.choose(track,item,3);assert.equal(track.notes.length,5);
  s.history();assert.equal(JSON.stringify(s.p),source);
});
test('An edited track becomes its own recoverable candidate. Same-source joins do not retrigger.',()=>{
  const {t,r,p}=group();t.notes.at(-1).velocity=120;
  const c=Comping.open(t,r);
  assert.equal(c.choice,3);
  const p1=Comping.paint(c.parts,2.5,4.25,2),p2=Comping.paint(p1,4.25,5.25,2);
  assert.deepEqual(p2.map(x=>x.source),[3,2,3]);
  c.save(p2);assert.equal(r.versions[3].notes[0].velocity,120);
  const raw=JSON.parse(Project.json(p)),comp=raw.tracks[0].takes[0].versions.at(-1).comp;
  comp[0].source=4;assert.throws(()=>Project.parse(raw),/拼接/);
  comp[0].source=3;comp[1].start=.5;assert.throws(()=>Project.parse(raw),/拼接/);
  assert.throws(()=>Comping.paint(c.parts,0,1,1),/录音区间/);
});
test('Sostenuto re-captures only a resumed held note. Other source arrays stay unchanged.',()=>{
  const {t,r,p}=group(),v=r.versions[1];
  v.events=[pedal(2.3,110,66),pedal(5.5,0,66)];
  const before=JSON.stringify(v),c=Comping.open(t,r);
  c.save(Comping.paint(c.parts,3,6,1));Project.events.compile(p);
  const n=t.notes.find(n=>n.midiNote===64);
  assert.equal(n.endTime,5.5);assert.ok(n.tail>2);
  assert.equal(JSON.stringify(v),before);
  assert.ok(Project.parse(JSON.parse(Project.json(p))));
});
test('Recent MIDI is opt-in, bounded by age and capacity, and preserves key-up velocity and tails',()=>{
  const {t,p}=rig();p.tempos=[{beat:2,bpm:60}];
  const ring=new PerformanceRing(6),k={track:t,pitch:61,velocity:83};
  ring.voice('on',k,0);assert.equal(ring.size,0);
  ring.enable(true);ring.voice('on',k,10);
  ring.event(t,pedal(0,127),10.1);ring.voice('up',k,10.5,31);
  ring.event(t,pedal(0,0),11.5);ring.voice('off',k,11.5);
  const [out]=ring.extract(11.5,Project.clock(p),1);
  assert.deepEqual(out.notes,[{midiNote:61,velocity:83,startTime:1,endTime:3,release:31,tail:1}]);
  assert.equal(out.events.length,2);assert.equal(t.notes.length,0);
  for(let i=0;i<20;i++)ring.event(t,pedal(0,i,7),12+i);
  assert.equal(ring.size,6);assert.equal(ring.extract(31,Project.clock(p),0).length,0);
  ring.trim(100);assert.equal(ring.size,0);
  ring.voice('on',k,105);ring.enable(false);assert.equal(ring.size,0);
  assert.ok(!ring.entries.some(Boolean));
});
test('Step entry inserts single notes and released chords, advances dotted rests and undoes each step independently',()=>{
  const {s}=rig(),step=new MelodySteps(s);
  step.down('a',60,80);assert.equal(s.current.notes.length,0);
  step.enable(true);step.duration=.5;step.dotted=true;
  step.down('a',60,80);step.down('a',60,80);step.up('a');close(s.position,.75);
  step.advance(true);close(s.position,1.5);
  step.chord=true;step.down('a',64,70);step.down('b',67,81);step.up('a');
  assert.equal(s.current.notes.length,1);
  step.up('b');assert.equal(s.current.notes.length,3);
  assert.deepEqual(s.current.notes.slice(1).map(n=>[n.startTime,n.endTime]),[[1.5,2.25],[1.5,2.25]]);
  step.undo();close(s.position,1.5);assert.equal(s.current.notes.length,1);
  step.undo();close(s.position,.75);step.undo();close(s.position,0);
  assert.equal(s.current.notes.length,0);
});
test('Signed latency offset is applied before quantization, including note release and pedal across tempo markers',()=>{
  const {p,s,ctx,t}=rig();p.tempos=[{beat:1,bpm:60}];s.recordOffset=100;s.commit();s.start(true);
  try{
    ctx.currentTime=.3;s.noteOn('a',64);close(s.beat,.6);
    ctx.currentTime=.6;s.sustain('p',true);
    ctx.currentTime=.85;s.noteOff('a');
    ctx.currentTime=1.1;s.sustain('p',false);
    s.stop(false);const n=t.notes[0];
    close(n.startTime,.4);close(n.endTime,1.5);close(n.tail,.25);close(t.events[0].beat,1);
    assert.equal(p.recordOffset,undefined);
    s.seek(0);s.recordOffset=-50;s.recordGrid=4;s.start(true);
    ctx.currentTime=1.16;s.noteOn('b',60);ctx.currentTime=1.35;s.noteOff('b');
    close(t.notes.at(-1).startTime,.25);close(t.notes.at(-1).endTime,.5);
  }finally{s.stop();}
});
test('A compensated first-pass note just after the loop wrap stays in the original pass',()=>{
  const {s,t,ctx}=rig();s.setRange(0,2);s.recordMode='passes';s.recordOffset=100;s.start(true);
  try{
    ctx.currentTime=1.02;s.noteOn('k',60);ctx.currentTime=1.07;s.noteOff('k');
    ctx.currentTime=1.2;s.stop();
    assert.equal(t.takes[0].versions[1].name,'第 1 遍');close(t.notes[0].startTime,1.84);
  }finally{s.stop();}
});
test('Clock output defaults off and schedules 24 ppqn with timestamped start, seek, continue and stop',()=>{
  const {s,t,ctx}=rig();t.notes=[note(60,0,8)];s.commit();
  const sent=[],port={id:'out',send:(data,time)=>sent.push({data,time}),clear(){}};
  const clock=s.externalClock=new MidiClock(s);
  s.output=new MidiPort(port);
  try{
    s.start();ctx.currentTime=.1;s.schedule();s.stop();
    assert.equal(sent.filter(m=>m.data[0]>=0xf0).length,0);
    clock.configure('send',port);s.start();
    for(let i=1;i<=20;i++){ctx.currentTime=.1+.02*i;s.schedule();}
    const sync=sent.filter(m=>m.data[0]>=0xf0);assert.equal(sync[0].data[0],0xfa);
    assert.equal(sync.filter(m=>m.data[0]===0xf8).length,25);
    close(sync[2].time-sync[1].time,500/24,.1);
    s.stop(false);assert.equal(sent.at(-1).data[0],0xfc);
    s.seek(1.5);assert.deepEqual(sent.at(-1).data,[0xf2,6,0]);
    s.start();assert.ok(sent.some(m=>m.data[0]===0xfb));
  }finally{s.stop();}
});
test('Clock receive follows only the selected port, changes real transport speed without editing the project, and ignores recording',()=>{
  const {s,t,ctx}=rig();t.notes=[note(61,0,48)];s.commit();
  const port={id:'master'},clock=s.externalClock=new MidiClock(s),state=JSON.stringify(s.p);
  const receive=(data,ms=0,id='master')=>clock.receive({data,timeStamp:ms,target:{id}});
  try{
    receive([0xfa]);assert.equal(s.running,false);
    s.setPracticeRate(.75);close(s.clock.tempo(0).bpm,90);
    clock.configure('follow',port);
    close(s.clock.tempo(0).bpm,120);assert.equal(s.setPracticeRate(.5),false);
    receive([0xfa],0,'other');assert.equal(s.running,false);
    receive([0xf2,12,0]);assert.equal(s.position,3);
    receive([0xfb]);assert.ok(s.running&&!s.recording);
    for(let i=0;i<=24;i++){
      ctx.currentTime=i/24;receive([0xf8],i*1000/24);s.schedule();
    }
    close(s.beat,4,.02);close(s.map.tempo(4).bpm,60);
    receive([0xfc]);assert.equal(s.running,false);close(s.position,4);
    receive([0xfa]);close(s.beat,0);
    receive([0xfc]);assert.equal(JSON.stringify(s.p),state);
    s.start(true);receive([0xfc]);assert.equal(s.recording,true);
    s.stop();clock.configure();close(s.clock.tempo(0).bpm,90);
  }finally{s.stop();}
});

const wire=require('./smf-wire.cjs').scan;
const reopen=p=>Project.parse(JSON.parse(Project.json(p)));
function orderedCapture(at,up,first,cc=64){
  const {s,ctx,p,t}=rig();
  ctx.currentTime=.12266666666666666;
  s.start(true);
  try{
    s.noteOn('a',58,102);
    ctx.currentTime=at;
    const hold=on=>cc===64?s.sustain('kbd',on):s.control(t,pedal(0,on?127:0,cc));
    if(first)hold(true);
    s.noteOff('a',41);
    if(!first)hold(true);
    ctx.currentTime=up;
    hold(false);
  }finally{s.stop();}
  return p;
}
for(const cc of [64,66])for(const first of [true,false])test('Recorded CC'+cc+(first?' before':' after')+' key-up · equal audio times survive project reload and SMF 0/1',()=>{
  // Real Web Audio clock samples from a two-layer pass. The first release
  // falls one ULP above 128/480. The second is off-grid with a long tail.
  for(const [at,up] of [[.256,.35733333333333334],[.276423,3.1203041]]){
    const p=orderedCapture(at,up,first,cc),q=reopen(p);
    const down=p.tracks[0].events[0].beat,release=p.tracks[0].events[1].beat;
    for(const doc of [p,q,reopen(q)]){
      const n=doc.tracks[0].notes[0];
      assert.equal(Project.events.keyUp(n,doc),down);
      assert.equal(n.endTime,first?release:down);
      assert.equal(n.release,41);
    }
    for(const format of [0,1]){
      const data=global.Midi.write(q,format);
      const tied=wire(data).filter(e=>e.status<240&&e.tick===Math.round(down*q.ppq));
      assert.deepEqual(tied.map(e=>e.status>>4),first?[11,8]:[8,11]);
      const probed=global.Midi.read(data.buffer,'loopback').project.tracks.find(x=>x.notes.length);
      assert.equal(!!probed.notes[0].tail,first);
    }
  }
});
test('Capture preserves same-block control changes around two attacks and repeated RPN increments',()=>{
  const {s,t,ctx,p}=rig();
  const cc=(number,value)=>s.control(t,{type:'cc',number,value});
  s.start(true);
  try{
    ctx.currentTime=.25;
    cc(101,0);cc(100,0);cc(96,0);cc(96,0);
    cc(88,32);s.noteOn('a',61,81);cc(88,94);s.noteOn('b',66,104);
    ctx.currentTime=.5;s.noteOff('a',24);s.noteOff('b',39);
  }finally{s.stop();}
  for(const format of [0,1]){
    const data=global.Midi.write(reopen(p),format);
    assert.deepEqual(wire(data).filter(e=>e.status<240&&e.tick===240).map(e=>[e.status>>4,...e.data]),
      [[11,101,0],[11,100,0],[11,96,0],[11,96,0],[11,88,32],[9,61,81],[11,88,94],[9,66,104]]);
  }
});

test('Locked clock ignores manual destinations without disabling the loop or blocking MIDI transport',()=>{
  const {s,t,warnings}=rig();t.notes=[note(61,0,48)];s.commit();
  const port={id:'transport'},clock=s.externalClock=new MidiClock(s);
  const receive=data=>clock.receive({data,target:port});
  try{
    clock.configure('follow',port);s.setRange(8,12);
    receive([0xf2,32,0]);receive([0xfb]);
    const rev=s.viewSeek;
    assert.ok(s.clockLocked&&s.cycling);
    assert.equal(s.seek(40,{jump:true}),false);assert.equal(s.setRange(22,33),false);
    assert.equal(s.viewSeek,rev);close(s.beat,8);assert.ok(s.loop&&s.cycling);
    assert.deepEqual(s.p.range,{start:8,end:12});assert.ok(warnings.length>=1);
    receive([0xf2,36,0]);close(s.anchorBeat,9);assert.ok(s.cycling);
    receive([0xfc]);assert.equal(s.clockLocked,false);assert.equal(s.seek(40,{jump:true}),true);close(s.beat,40);
    assert.equal(s.loop,false);
  }finally{s.stop();}
});
