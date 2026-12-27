'use strict';
// Hand-authored controller probes. Check both saved data and the emitted
// wire order. No connected interface, samples or external tools required.
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const S=require('../js/session'),Port=require('../js/devices'),Takes=require('../js/takes');
const {Comping}=require('../js/record-plus'),{scan}=require('./smf-wire.cjs');
global.bound=(x,a,b)=>Math.max(a,Math.min(b,x));
const n=(midiNote,startTime,endTime,opts)=>({midiNote,startTime,endTime,velocity:81,...opts});
const a=(beat,value,number=60,opts)=>({beat,type:'poly',number,value,...opts});
const cc=(beat,number,value,rank)=>({beat,type:'cc',number,value,...rank&&{midiOrder:[beat,rank]}});
const lane=(notes=[],events=[],channel=3)=>P.track('0:0',0,{notes,events,channel});
const saved=p=>P.parse(JSON.parse(P.json(p)));
const all=(i=0)=>[{start:4,end:5,source:i}];
const points=v=>v.events.filter(e=>e.type==='poly').map(e=>[e.beat,e.number,e.value]);
const tail=()=>[a(4.125,13),a(4.5,40),a(4.875,56),a(5,71),a(5.5,91),a(6,0)];
function studio(p){
  const ctx={currentTime:0},font={index:new Map([['0:0',{}]]),match:()=>[{}]};
  const audio={font,ctx,bankFor:()=>font,start(){},silence(){},tick(){},play(){return ()=>{};}};
  return new S(audio,()=>{},m=>{throw Error(m);},p);
}
function fixture(events=tail(),note=n(60,4,6),...others){
  const old={name:'Sustained',notes:[note],events},other={name:'Next',notes:[n(71,4.25,4.75)],events:[]};
  const r={start:4,end:5,choice:1,versions:[old,other]};
  const p=P.create();p.ppq=96;p.tracks=[{...lane(structuredClone(other.notes)),takes:[r]},...others];
  return studio(p);
}
const open=s=>Comping.open(s.current,s.current.takes[0],s);
function output(s,expected){
  const source=expected.map(([b,k,v])=>[b*96,163,k,v]);
  const d=new Port({send(){}});d.prepare(s);assert.equal(d.blocked,false);
  assert.deepEqual(d.messages.map(e=>[Math.round(e.beat*96),...e.data]).filter(e=>e[1]===163),source);
  for(const f of [0,1]){
    const bytes=M.write(M.exchange(saved(s.p),{}).project,f);
    const rows=scan(bytes).filter(e=>e.status===163).map(e=>[e.tick,e.status,...e.data]).sort((a,b)=>a[0]-b[0]);
    assert.deepEqual(rows,source,'SMF '+f);
  }
}
test('Pass recording · B and a later reset stay with a held key, through comp, repeat, undo and JSON',()=>{
  const p=P.create(),raw=tail();
  p.ppq=96;p.tracks=[lane([n(60,4,6)]),lane([],structuredClone(raw))];
  const s=studio(p);s.setRange(4,5);s.recordMode='passes';s.start(true);
  const time=b=>{s.audio.ctx.currentTime=s.anchorTime+s.map.seconds(b);s.schedule();};
  try{
    time(.125);s.noteOn('first',72,80);time(.375);s.noteOff('first',12);
    time(1.125);s.noteOn('second',71,73);time(1.875);s.noteOff('second',16);
  }finally{s.stop(false);}
  const r=s.current.takes[0],wanted=points({events:raw});
  assert.equal(r.versions.length,3);assert.equal(r.choice,2);output(s,[]);
  const before=s.snapshot().data,c=open(s);
  assert.deepEqual(points(c.render(all())),wanted);
  assert.equal(s.snapshot().data,before,'preview is read-only');
  c.save(all());s.commit();output(s,wanted);
  const after=s.snapshot().data;s.history();assert.equal(s.snapshot().data,before);
  s.history(true);assert.equal(s.snapshot().data,after);
  for(let i=0;i<3;i++){
    const v=studio(saved(s.p)),group=v.current.takes[0],model=open(v);
    const picked=all(group.choice);
    assert.deepEqual(points(model.render(picked)),wanted);
    model.save(picked);v.commit();output(v,wanted);
    s.load(v.p);
  }
  Takes.choose(s.current,s.current.takes[0],2,s);s.commit();output(s,[]);
});
test('Manual cuts keep only a final resumed voice, never a stolen release or pressure from a previous take',()=>{
  const events=[...tail().slice(0,-1),cc(6,88,51,1),a(6,0,60,{midiOrder:[6,3]})];
  const s=fixture(events,n(60,4,6,{release:36,offOrder:[6,2]})),model=open(s);
  const cut=Comping.paint(all(),4.5,5,1),resume=Comping.paint(cut,4.75,5,0);
  const first=model.render(cut);
  assert.deepEqual(points(first),[[4.125,60,13]]);
  assert.equal(first.events.some(e=>e.number===88),false);
  assert.equal(first.notes[0].endTime,4.5);assert.equal(first.notes[0].release,undefined);
  const keep=points({events}).filter(([b])=>b!==4.5);
  const savedVersion=model.save(resume);s.commit();
  assert.equal(savedVersion.events.filter(e=>e.number===88).length,1);
  assert.equal(savedVersion.notes.at(-1).release,36);output(s,keep);
  const current=open(s);current.save(cut);s.commit();output(s,[[4.125,60,13]]);
});
test('A0 beyond B follows the rendered pedal and channel-mode lifetime on the same port',()=>{
  for(const pedal of [64,66]){
    const down=cc(4.25,pedal,127),up=cc(6,pedal,0),voice=n(60,4,6,{tail:1.5});
    const held=fixture(tail(),voice,lane([],[down,up]));
    assert.deepEqual(points(open(held).render(all())),points({events:tail()}));
    const closed=fixture([down,...tail()].sort(P.events.compare),voice,lane([],[up]));
    const model=open(closed),rendered=model.save(all());closed.commit();
    assert.deepEqual(points(rendered),points({events:tail()}).filter(([b])=>b<5));
    assert.equal(closed.current.notes[0].endTime,5);
    assert.doesNotThrow(()=>saved(closed.p));
  }
  for(const number of [120,123]){
    const kill=lane([],[cc(5.25,number,0)]);
    assert.deepEqual(points(open(fixture(tail(),n(60,4,6),kill)).render(all())),points({events:tail()}).slice(0,4));
    kill.midiPort=1;
    assert.deepEqual(points(open(fixture(tail(),n(60,4,6),kill)).render(all())),points({events:tail()}));
  }
});
test('A0 at a restrike seam is counted once. Intentional repeats and distinct 32-bit pressures survive',()=>{
  const s=fixture([a(4.5,0)],n(60,4,4.5)),r=s.current.takes[0];
  const extra={name:'Restrike',notes:[n(60,4.5,6)],events:[a(4.5,0),a(4.5,0),a(4.5,0,60,{midi2:1}),a(5.5,82)]};
  r.versions.push(extra);
  const c=open(s),parts=Comping.paint(all(),4.5,5,2);
  assert.deepEqual(c.render(parts).events,extra.events);
  c.save(parts);s.commit();assert.deepEqual(points(s.current),points(extra));assert.doesNotThrow(()=>saved(s.p));
});
test('Restoring a tail coalesces only identical existing packets on the same channel and port',()=>{
  const point=a(5.5,91,60,{midi2:0xb600aaff});
  for(const sounding of [false,true])for(const where of ['same','sibling','port','channel','different']){
    const other=lane(sounding?[n(60,5.125,6.5)]:[],[{...point}],where==='channel'?4:3);
    if(where==='port')other.midiPort=1;
    if(where==='different')other.events[0].midi2++;
    const s=fixture([point],n(60,4,6),other);
    if(where==='same'){
      s.current.events=other.events;other.events=[];s.commit();
    }
    const c=open(s);c.save(all());s.commit();
    const expected=['same','sibling'].includes(where)?1:2;
    assert.equal(s.p.tracks.reduce((k,t)=>k+points(t).length,0),expected,where);
    const x=studio(saved(s.p)),again=open(x);
    again.save(again.parts);x.commit();
    assert.equal(x.p.tracks.reduce((k,t)=>k+points(t).length,0),expected,where);
  }
});
test('Ranked tail pressure is retained before the real release or a channel cut. A natural reset survives',()=>{
  const rows=[a(6,58,60,{midiOrder:[6,1]}),a(6,63,60,{midiOrder:[6,3]}),a(6,0,60,{midiOrder:[6,4]})];
  const s=fixture(rows,n(60,4,6,{offOrder:[6,2]})),c=open(s);
  assert.deepEqual(points(c.render(all())),[[6,60,58],[6,60,0]]);
  c.save(all());s.commit();output(s,[[6,60,58],[6,60,0]]);
  for(const number of [120,123]){
    const x=fixture(rows,n(60,4,6.5),lane([],[cc(6,number,0,2)]));
    assert.deepEqual(points(open(x).render(all())),[[6,60,58]]);
  }
});
