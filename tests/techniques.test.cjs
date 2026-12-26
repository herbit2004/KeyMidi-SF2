'use strict';
const {test}=require('node:test');
global.bound=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),T=require('../js/techniques'),Session=require('../js/session');
const Midi=require('../js/midi'),SF=require('../js/sf2'),Mod=require('../js/sf-mod');
const fs=require('node:fs'),buffer=fs.readFileSync(require.resolve('../assets/TimGM6mb.sf2'));
const bank=new SF(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
const note=(midiNote,startTime=0,len=1,velocity=90)=>({midiNote,startTime,endTime:startTime+len,velocity});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);
const fixture=(notes=[note(64)],patch='0:25')=>{
  const p=P.create(),t=P.track(patch,0,{notes});p.tracks=[t];
  const session=new Session({silence(){}},()=>{},()=>{},p);
  const plan=(m,o={},source=t.notes)=>T.plan(p,t,new Set(source),m,o);
  return {p,t,session,plan};
};

test('v2.28 · Local SF2 has real guitar and string switches, pitch and modulation routes',()=>{
  const {plan}=fixture();
  for(const [type,key] of Object.entries(T.actual)){
    const preset=bank.index.get(key),r=bank.match(preset,64,90)[0];
    assert.ok(r?.sample?.name,key);
    assert.equal(plan(type).playback.at(0).program,+key.split(':')[1]);
    assert.equal(plan(type).playback.at(1).program,25);
  }
  const region=bank.match(bank.index.get('0:25'),64,90)[0];
  const bend=plan('bend'),slide=plan('slide'),vib=plan('vibrato');
  assert.ok(Mod.evaluate(region,bend.playback.at(.9),64,90)[59]>0);
  assert.ok(slide.playback.at(0).bend<0);assert.equal(slide.playback.at(.9).bend,0);
  assert.ok(vib.events.some(e=>e.value>0)&&vib.events.some(e=>e.value<0));
  const mod=plan('custom',{mod:127});
  assert.ok(Mod.evaluate(region,mod.playback.at(.5),64,90)[6]>0);
});

test('v2.28 · Restores prior range, bend, RPN/NRPN selection, program, pending Bank Select, CC1 and CC11',()=>{
  const {t,plan}=fixture([note(64,1,2)]);
  t.events=[{beat:0,type:'program',value:27},{beat:0,type:'bend',value:-1024},
    ...[[0,3],[32,2],[1,12],[11,98],[99,7],[98,25]].map(([number,value])=>({beat:0,type:'cc',number,value}))];
  const raw=JSON.stringify(t),data=plan('custom',{program:'0:45',mod:72,bend:440,cc:11,from:20,to:115});
  const mid=data.playback.at(2.5),after=data.playback.at(3);
  assert.equal(mid.program,45);assert.equal(mid.bank,0);assert.equal(mid.range,5);assert.equal(mid.cc[1],72);
  assert.ok(mid.cc[11]>20&&mid.cc[11]<115);assert.ok(mid.bend>0);
  assert.equal(after.program,27);assert.equal(after.bank,0);assert.equal(after.cc[0],3);assert.equal(after.cc[32],2);
  assert.equal(after.bend,-1024);assert.equal(after.range,2);assert.equal(after.selector,'nrpn');
  assert.equal(after.cc[99],7);assert.equal(after.cc[98],25);
  assert.equal(after.cc[1],12);assert.equal(after.cc[11],98);assert.equal(JSON.stringify(t),raw);
  assert.throws(()=>plan('custom',{cc:101}));assert.throws(()=>plan('custom',{program:'128:0'}));
});

test('v2.28 · One envelope per simultaneous block, warnings include sibling tracks, pedal tails and existing controls',()=>{
  const {p,t,plan}=fixture([note(60),note(64),note(67,.25),note(71,2)]);
  t.channel=3;t.events=[{type:'bend',beat:.25,value:1536}];
  p.tracks.push(P.track('0:25',1,{channel:3,notes:[note(61,.75,.5),note(52,1)]}));
  const data=plan('bend',{},t.notes.slice(0,2));
  assert.equal(data.shared,1);assert.equal(data.other,2);assert.equal(data.chords,1);assert.equal(data.touched,1);
  assert.equal(data.events.filter(e=>e.beat===0&&e.type==='bend').length,1);
  assert.equal(data.playback.at(1).bend,1536);
  assert.equal(p.tracks[1].events.length,0);
});

test('v2.28 · Ornaments borrow the original duration, follow tempo and keep unselected notes unchanged',()=>{
  const {p,t,plan,session}=fixture([{...note(60,0,2),release:62},note(67,3)]);
  p.tempos=[{beat:1,bpm:60}];session.commit();
  const chosen=[t.notes[0]],raw=session.snapshot().data,untouched=t.notes[1];
  for(const mode of ['grace','mordent','trill','tremolo','roll']){
    const data=plan(mode,{interval:2,ms:50,rate:10},chosen),notes=data.notes;
    near(notes[0].startTime,0);near(notes.at(-1).endTime,2);assert.equal(notes.at(-1).release,62);
    assert.ok(notes.every(n=>n.endTime>n.startTime&&n.velocity>0&&n.velocity<=127));
    assert.equal(notes.length,mode==='grace'?2:mode==='mordent'?3:15);
    if(mode==='trill')assert.deepEqual(notes.slice(0,4).map(n=>n.midiNote),[60,62,60,62]);
    if(mode==='grace')near(notes[1].startTime,.1);
    if(mode==='roll')assert.ok(notes.at(-1).velocity>notes[0].velocity);
  }
  const data=plan('mordent',{interval:-1},chosen);
  assert.equal(session.snapshot().data,raw);
  T.apply(session,data);assert.equal(t.notes.length,4);assert.equal(t.notes.at(-1),untouched);
  session.history();assert.equal(session.snapshot().data,raw);
  assert.throws(()=>fixture([note(127)]).plan('trill',{interval:2}),/pitch/);
  assert.throws(()=>fixture([note(60,0,1e6)]).plan('roll'),/long/);
});

test('v2.28 · Legato preserves rests and repeated notes. Slur overlaps, staccato shortens, drums are protected',()=>{
  const {plan}=fixture([note(60,0,.9),note(62,1,.85),note(62,2,.7),note(64,5)]);
  const a=plan('legato',{gap:100,overlap:20}).notes;
  near(a[0].endTime,1.04);near(a[1].endTime,2-1/480);near(a[2].endTime,2.7);
  const b=plan('bow',{gap:150,overlap:40}).notes;
  assert.ok(b[1].velocity<a[1].velocity);
  near(plan('staccato',{length:35}).notes[0].endTime,.9*.35);
  assert.throws(()=>fixture([note(36)],'128:0').plan('slide'),/kit/);
});

test('v2.28 · Drum timetables, velocity alternation, exact flam spacing and per-cell reproducible probability',()=>{
  const p=P.create(),map=P.clock(p),make=(kind,o={})=>T.hits(map,38,0,.25,{kind,velocity:100,...o});
  near(map.seconds(make('flam')[1].startTime),.023);
  assert.deepEqual(make('flam').map(n=>n.velocity),[48,100]);
  assert.deepEqual(make('roll',{alternate:33}).map(n=>n.velocity),[100,67,100,67]);
  for(const [kind,count] of [['triplet',3],['six',6],['single',1],['roll',4]]){
    const hits=make(kind);
    assert.equal(hits.length,count);assert.ok(hits.every(n=>n.endTime<=.25&&n.endTime>n.startTime));
    assert.ok(hits.every(n=>Math.abs(T.anchor(n))<1e-7));
  }
  const a=make('roll',{prob:47,seed:81});
  assert.deepEqual(a,make('roll',{prob:47,seed:81}));
  assert.ok(make('six',{prob:0})[0].muted);
  const values=Array.from({length:1000},(_,i)=>T.chance(i,38,2));
  assert.ok(values.filter(v=>v<.5).length>400&&values.filter(v=>v<.5).length<600);
  const moved={...a[0],startTime:a[0].startTime+2};near(T.anchor(moved),2);
});

test('v2.28 · Stroke metadata and custom presets survive JSON. MIDI writes active subhits only',()=>{
  const p=P.create(),map=P.clock(p);
  p.tracks=[P.track('128:0',0,{notes:[
    ...T.hits(map,38,0,.25,{kind:'six'}),...T.hits(map,36,.5,.75,{kind:'flam'}),
    ...T.hits(map,42,1,1.25,{kind:'roll',prob:0})]})];
  p.articulations=T.mergePreset([],{name:'Glow',mod:46,program:'0:45',bend:200,cc:11,from:84,to:117});
  const json=P.parse(JSON.parse(P.json(p)));
  assert.deepEqual(json.tracks[0].notes,p.tracks[0].notes);
  assert.deepEqual(json.articulations,p.articulations);
  const round=Midi.read(Midi.write(json).buffer,'steps').project;
  assert.equal(round.tracks[0].notes.length,8);
  assert.equal(round.tracks[0].notes.filter(n=>n.midiNote===38).length,6);
  assert.ok(round.tracks[0].notes.every(n=>n.midiNote!==42));
  p.tracks[0].notes[0].stroke.count=91;assert.throws(()=>P.parse(p));
});

test('v2.28 · Velocity profiles isolate banks and track overrides. Baking is explicit and undoable',()=>{
  const {p,t,session}=fixture([note(60,0,1,64),note(64,1,1,0)]);
  const sibling=P.track(t.patch,1),external=P.track(t.patch,2,{fontId:'custom'});
  p.tracks.push(sibling,external);
  const light=[12,58,93,114,127],fixed=[77,77,77,77,77];
  T.setCurve(session,t,'instrument',light);
  assert.equal(T.velocity(p,t,64),93);assert.equal(T.velocity(p,sibling,64),93);
  assert.equal(T.velocity(p,external,64),64);assert.equal(t.notes[0].velocity,64);
  T.setCurve(session,sibling,'track',fixed);assert.equal(T.velocity(p,sibling,100),77);assert.equal(T.velocity(p,t,64),93);
  T.setCurve(session,t,'track',fixed,'all');assert.equal(t.notes[0].velocity,77);assert.equal(t.notes[1].velocity,0);
  const restored=P.parse(JSON.parse(P.json(p)));assert.equal(T.velocity(restored,restored.tracks[0],77),77);
  session.history();assert.equal(session.current.notes[0].velocity,64);
  assert.throws(()=>T.curve([1,30,70,60,127]));
});

test('v2.28 · Sample lookup, MIDI Thru and recorded note all receive the same once-mapped live input after layer routing',()=>{
  const p=P.create(),t=p.tracks[0],observed=[];
  t.zone={low:0,high:127,min:1,max:65};p.layers=true;t.velocityCurve=[10,55,94,115,127];
  const audio={ctx:{currentTime:0},bankFor:()=>({index:new Map([['0:0',{}]]),match:(a,b,v)=>{observed.push(v);return [{}];}}),
    play:(a,b,v)=>{observed.push(v);return ()=>{};},silence(){}};
  const s=new Session(audio,()=>{},()=>{},p);
  s.output={liveOn:(_id,_t,_pitch,v)=>observed.push(v),liveOff:()=>{}};
  Object.assign(s,{running:true,recording:true,beginBeat:0,endBeat:4,origin:0,anchorBeat:0,anchorTime:0,map:s.timing,cycleSeconds:0});
  audio.ctx.currentTime=s.timing.seconds(1);
  s.noteOn('test',60,64);
  assert.deepEqual(observed,[94,94,94]);assert.equal(t.notes[0].velocity,94);
  audio.ctx.currentTime=s.timing.seconds(1.5);s.noteOff('test');assert.equal(t.notes[0].endTime,1.5);
  assert.equal(T.mapVelocity(t.velocityCurve,0),0);
});

test('v2.28 · A custom articulation writes complete CC events through JSON and MIDI',()=>{
  const {p,t,session,plan}=fixture();
  const cfg={name:'Soft bow',cc:11,from:54,to:109,mod:69,bend:320,program:'0:45'};
  T.apply(session,plan('custom',cfg),cfg);
  const x=P.parse(JSON.parse(P.json(p)));
  assert.deepEqual(x.tracks[0].events,t.events);
  const values=t.events.filter(e=>e.type==='cc'&&e.number===11);
  assert.equal(values[0].value,54);
  assert.equal(values.at(-2).value,109);
  assert.equal(values.at(-1).value,127);
  assert.ok(values.at(-2).beat<1);
  const back=Midi.read(Midi.write(x).buffer).project;
  assert.ok(back.tracks.flatMap(t=>t.events).some(e=>e.type==='cc'&&e.number===11&&e.value===109));
});

test('Linked drum hits preserve their editing parameters, with independent objects. Splitting copies the track response.',()=>{
  const Clips=require('../js/clips'),Q=require('../js/select-plus');
  const {p,t,session}=fixture([note(38,1,.25)],'128:0');
  t.velocityCurve=[2,15,44,83,120];
  t.notes[0].stroke=T.stroke({kind:'single',offset:0,index:0,velocity:90,prob:93});
  const rows=new Map([[t,Clips.row(t,P.clock(p))]]);
  Clips.apply(rows,[rows.get(t)[0]],'link',{count:1});session.commit();
  assert.notEqual(t.notes[0].stroke,t.notes[1].stroke);
  t.notes[1].stroke.prob=60;session.commit();
  assert.equal(t.notes[0].stroke.prob,60);
  const ctx=Q.context(p);Q.apply(session,Q.plan(ctx,Q.query(ctx,{}),{kind:'copy'}));
  assert.deepEqual(session.current.velocityCurve,t.velocityCurve);
  assert.notEqual(session.current.velocityCurve,t.velocityCurve);
});
