'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),Session=require('../js/session'),Midi=require('../js/midi');
const {Feel:F,PhraseTempo:T}=require('../js/feel');
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);
const n=(startTime,velocity=80,length=.3,midiNote=60)=>({midiNote,startTime,endTime:startTime+length,velocity});
const rows=(notes,t=P.track('0:0',0))=>notes.map(n=>({t,n}));
const grid={division:2,cycle:2,origin:0,name:'A'};
const source=()=>rows([n(.02,111,.32),n(.67,54,.18),n(1.02,109,.28),n(1.67,56,.22)]);
const target=()=>rows([n(0,77,.5),n(.5,77,.5),n(1,77,.5),n(1.5,77,.5)]);
const conductor=()=>{
  const p=P.create();p.ppq=960;p.bpm=120;
  p.tempos=[{beat:1,bpm:96},{beat:2,bpm:132},{beat:4,bpm:105},{beat:6,bpm:112},{beat:11,bpm:83}];
  p.tracks[0].notes=[n(0,90,12)];return p;
};
const session=p=>new Session({ctx:{currentTime:0},font:{},silence(){},start(){},tick(){}},()=>{},()=>{},p);
test('Template decomposition separates pocket, swing, velocity and key length. Repeating an edit is deterministic',()=>{
  const a=source(),b=target(),snapshot=JSON.stringify([a,b]);
  const g=F.extract(a,grid),part=g.parts.find(p=>p.key==='notes');
  near(part.swing,.3);assert.deepEqual(part.steps.map(x=>x.velocity),[110,55]);
  near(part.steps[0].offset,.04);near(part.steps[1].offset,.04);
  const r=F.apply(b,g);assert.equal(r.changed,4);assert.equal(r.matched,4);
  for(const [i,{n}] of r.rows.entries()){
    near(n.startTime,a[i].n.startTime);near(n.endTime-n.startTime,i%2?.2:.3);
    assert.equal(n.velocity,i%2?55:110);
  }
  assert.deepEqual(F.apply(b,g),r);assert.deepEqual(F.apply(r.rows,g).rows,r.rows);
  assert.deepEqual(F.apply(b,g,{amount:0}).rows,b);
  const swing=F.apply(b,g,{timing:0,velocity:0,length:0}).rows;
  near(swing[0].n.startTime,0);near(swing[1].n.startTime,.65);near(swing[1].n.endTime,1.15);
  assert.equal(swing[1].n.velocity,77);
  const timing=F.apply(b,g,{swing:0,length:0,velocity:50}).rows;
  near(timing[0].n.startTime,.02);near(timing[1].n.startTime,.52);assert.equal(timing[1].n.velocity,66);
  assert.equal(JSON.stringify([a,b]),snapshot);
});
test('Drums use independent GM pitch profiles. Unmatched parts, muted and velocity-zero hits stay intact',()=>{
  const kit=P.track('128:0',0),sample=rows([n(0,120,.12,36),n(.035,44,.08,42),n(.65,63,.07,42)],kit);
  const b=rows([n(.01,80,.2,36),n(.02,80,.1,38),n(.5,85,.2,42),n(1,0,.3,36),{...n(1,60,.1,42),muted:true}],kit);
  const groove=F.extract(sample,grid);
  const a=F.apply(b,groove);
  assert.equal(a.rows[0].n.velocity,120);assert.equal(a.rows[2].n.velocity,63);
  near(a.rows[2].n.startTime,.65);
  for(const i of [1,3,4])assert.deepEqual(a.rows[i],b[i]);
  const kick=F.apply(b,groove,{only:'d36'});
  assert.equal(kick.changed,1);assert.deepEqual(kick.rows[2],b[2]);
  assert.notEqual(F.apply(b,groove,{separate:false}).rows[1].n.velocity,80);
});
test('Extraction from MIDI at another PPQ excludes pedal tails and template data contains no score sequence',()=>{
  const p=P.create();p.ppq=960;p.tracks[0].notes=source().map(r=>r.n);
  p.tracks[0].events=[{type:'cc',number:64,beat:0,value:127},{type:'cc',number:64,beat:3,value:0}];
  const back=Midi.read(Midi.write(p,1).buffer,'test').project;
  const data=F.extract(rows(back.tracks[0].notes),grid);
  near(data.parts[0].steps[0].gate,.6,.003);
  const text=JSON.stringify(data);
  assert.doesNotMatch(text,/midiNote|startTime|endTime|patch/);
  assert.deepEqual(F.parse(JSON.parse(text)),data);
  for(const bad of [{...data,version:2},{...data,cycle:0},{...data,parts:[]},{...data,parts:[...data.parts,data.parts[0]]},
    {...data,parts:[{key:'all',swing:0,steps:[{slot:0,count:1,gate:-1,velocity:100,offset:0}]}]}])
    assert.throws(()=>F.parse(bad),/template/);
  assert.throws(()=>F.extract([],grid),/empty/);
  assert.throws(()=>F.extract(source(),{division:0}),/grid/);
});
test('Groove application preserves identity and release data, recalculates tails and commits exactly once',()=>{
  const p=P.create(),t=p.tracks[0];t.notes=target().map(r=>({...r.n,release:65}));
  t.events=[{type:'cc',number:64,beat:0,value:127},{type:'cc',number:64,beat:3,value:0}];
  const s=session(p),a=rows(t.notes,t),old=s.snapshot().data;
  const result=F.apply(a,F.extract(source(),grid));
  assert.equal(s.snapshot().data,old);
  F.commit(s,a,result.rows);
  assert.equal(s.undoList.length,1);assert.equal(s.selected.size,4);
  assert.equal(t.notes[0],a[0].n);assert.equal(t.notes[0].release,65);
  near(P.events.keyUp(t.notes[0]),.32);near(t.notes[0].endTime,3);
  s.history();assert.equal(s.snapshot().data,old);
});
test('Scale preserves relative rubato and restores boundary tempo including mid-event cuts and beat zero',()=>{
  const p=conductor(),before=JSON.stringify(p),map=P.clock(p);
  const q=T.scale(p,.5,5.25,.8),after=P.clock({...p,...q});
  for(const beat of [0,.49,.5,1,1.5,2,3.8,4,5.24,5.25,5.5,6,7,11,12])
    near(after.tempo(beat).bpm,map.tempo(beat).bpm*(beat>=.5 && beat<5.25?.8:1));
  near(after.seconds(5.25)-after.seconds(.5),(map.seconds(5.25)-map.seconds(.5))/.8);
  const start=T.scale(p,0,4,1.2);
  near(start.bpm,144);assert.ok(start.tempos.every(t=>t.beat>0));
  assert.equal(start.tempos.filter(t=>t.beat===4).length,1);
  assert.equal(JSON.stringify(p),before);
  assert.throws(()=>T.scale(p,0,1,.001),/tempo/);assert.throws(()=>T.scale(p,2,2,1),/range/);
});
test('Bar-line warp redistributes absolute seconds, retains intra-bar tempo ratios and handles a shortened meter',()=>{
  const p=conductor();p.meters=[{beat:6,beatsPerMeasure:6,denominator:8}];
  const anchors=T.anchors(p,0,12),base=P.clock(p);
  assert.deepEqual(anchors.map(m=>m.beat),[0,4,6,9,12]);
  const old=anchors[1].sec;anchors[1].sec+=.35;
  const q=T.warp(p,anchors),map=P.clock({...p,...q});
  near(map.seconds(4),old+.35);near(map.seconds(6),base.seconds(6));near(map.seconds(12),base.seconds(12));
  near(map.tempo(2).bpm/map.tempo(1).bpm,132/96);
  near(map.tempo(7).bpm,base.tempo(7).bpm);
  anchors[1].sec=anchors[2].sec;assert.throws(()=>T.warp(p,anchors),/order/);
  const unchanged=T.warp(p,T.anchors(p,2.25,8.5));
  assert.deepEqual(unchanged.tempos,p.tempos);
});
test('A tap is one metrical unit. Taps preserve uncaptured score, ramps and fermatas leave later tempos intact',()=>{
  const p=conductor();p.meters=[{beat:6,beatsPerMeasure:6,denominator:8}];
  const t=T.taps(p,6,10,[25,275,675,875]);
  assert.deepEqual(t.points.map(p=>p.beat),[6,6.5,7]);assert.deepEqual(t.points.map(p=>p.bpm),[120,75,150]);
  near(t.until,7.5);near(P.clock({...p,...t}).tempo(7.5).bpm,112);
  assert.throws(()=>T.taps(p,6,7,[0,0]),/tempo/);
  assert.throws(()=>T.taps(p,6,7,[0]),/taps/);
  const base=P.clock(p);
  for(const factor of [1.5,.7]){
    const r=T.ramp(p,2,6,1,factor),map=P.clock({...p,...r});
    near(map.tempo(2).bpm,132);near(map.tempo(6-1/960).bpm,105*factor);
    near(map.tempo(6).bpm,112);near(map.tempo(8).bpm,112);
  }
  for(const extra of [.05,.45,2,4.8]){
    const h=T.pause(p,3,6,extra),map=P.clock({...p,...h});
    near(map.seconds(6),base.seconds(6)+extra);near(map.seconds(9),base.seconds(9)+extra);
    near(map.tempo(6).bpm,112);near(map.seconds(3),base.seconds(3));
  }
});
test('Tempo changes round-trip in both SMF formats and undo leaves every note, marker and controller intact',()=>{
  const p=conductor();p.markers=[{type:6,text:'A',beat:2}];
  const s=session(p),old=s.snapshot().data;
  T.commit(s,T.ramp(p,1.125,6,1.1,.7));
  assert.equal(s.undoList.length,1);
  for(const f of [0,1]){
    const q=Midi.read(Midi.write(p,f).buffer,'test').project;
    for(const b of [0,1.125,2,4,5,6,7,11])near(P.clock(q).tempo(b).bpm,s.timing.tempo(b).bpm,.001);
    assert.equal(q.markers[0].text,'A');
  }
  s.history();assert.equal(s.snapshot().data,old);
});
test('Practice clock is reversible, live replan retains the cursor, recording uses score timing, load resets speed',()=>{
  const p=conductor();p.tracks[0].notes=[];p.tracks[0].events=[{type:'bend',beat:14,value:42}];
  const s=session(p),snapshot=s.snapshot().data,binary=Midi.write(p),map=s.timing;
  for(const rate of [.25,.58,.75,1,1.5,2]){
    assert.ok(s.setPracticeRate(rate));assert.equal(s.playbackClock(),s.clock);
    for(const b of [0,.5,1,2,4,6.9,12]){
      near(s.clock.seconds(b),map.seconds(b)/rate);near(s.clock.tempo(b).bpm,map.tempo(b).bpm*rate);
      near(s.clock.beat(s.clock.seconds(b)),b);
    }
  }
  for(const rate of [0,NaN,Infinity,4])assert.equal(s.setPracticeRate(rate),false);
  try{
    s.start();s.audio.ctx.currentTime=.3;const at=s.beat;
    s.setPracticeRate(.5);near(s.beat,at);near(s.map.seconds(2),map.seconds(2)*2);
    s.stop();s.start(true);
    assert.equal(s.map,s.timing);assert.equal(s.setPracticeRate(.75),false);
    assert.equal(s.practiceRate,.5);
  }finally{s.stop();}
  near(s.clock.seconds(3),map.seconds(3)*2);
  assert.equal(s.snapshot().data,snapshot);assert.deepEqual(Midi.write(p),binary);assert.equal(s.undoList.length,0);
  s.load(P.create());assert.equal(s.practiceRate,1);
});
