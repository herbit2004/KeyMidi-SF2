'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),Q=require('../js/select-plus'),Session=require('../js/session');
const note=(midiNote,startTime=0,length=1,velocity=76)=>({midiNote,startTime,endTime:startTime+length,velocity});
const pitches=rows=>rows.map(r=>r.n.midiNote);
const session=p=>new Session({silence(){}},()=>{},()=>{},p);
const fixture=notes=>{const p=P.create();p.tracks[0].notes=notes;return p;};

test('v2.23 · Pitch spellings, accidental crossings, disjunct names and intersecting constraints',()=>{
  const p=fixture([note(60),note(61,1),note(72,2,.5,120),note(61,3,.25,120),note(59,4)]);
  const ctx=Q.context(p);
  assert.deepEqual(pitches(Q.query(ctx,{names:'C Db4'})),[60,61,72,61]);
  assert.deepEqual(pitches(Q.query(ctx,{names:'B#3, C♭4、C♯4',max:60})),[60,59]);
  assert.deepEqual(pitches(Q.query(ctx,{names:'C, 61',soft:100,short:120,long:180})),[61]);
  assert.deepEqual(pitches(Q.query(ctx,{start:1,end:2})),[61]);
  assert.deepEqual(pitches(Q.query(ctx,{selected:new Set([p.tracks[0].notes[0]])})),[60]);
  for(const names of ['X','B9','Cb-1','128'])assert.throws(()=>Q.query(ctx,{names}));
  assert.throws(()=>Q.query(ctx,{short:180,long:72}));
  assert.throws(()=>Q.query(ctx,{start:4,end:4}));
});

test('v2.23 · Changing meters, early entries, subdivisions and denominator-aware bar positions',()=>{
  const p=fixture([note(60,1),note(61,2.5),note(62,4),note(63,4.5),note(64,4.75),note(65,5+1/6),note(66,6.99),note(67,7)]);
  p.meters=[{beat:4,beatsPerMeasure:6,denominator:8}];
  const ctx=Q.context(p);
  assert.deepEqual(pitches(Q.query(ctx,{parts:'2',rhythm:'on'})),[60,63]);
  assert.deepEqual(pitches(Q.query(ctx,{rhythm:'1/2'})),[61,64]);
  assert.deepEqual(pitches(Q.query(ctx,{rhythm:'1/3',parts:'3'})),[65]);
  assert.deepEqual(pitches(Q.query(ctx,{rhythm:'on',parts:'1',tolerance:5})),[62,66,67]);
  assert.deepEqual(pitches(Q.query(ctx,{rhythm:'off',tolerance:5})),[61,64,65]);
  assert.throws(()=>Q.query(ctx,{parts:'0, 1'}));
});

test('v2.23 · Voice groups precede filters, stay per part, skip drums and never chain',()=>{
  const p=fixture([note(60),note(64),note(67),note(68,.01),note(69,.02),{...note(70),muted:true}]);
  p.tracks.push(P.track('0:33',1,{notes:[note(48),note(50)]}),
    P.track('128:0',2,{transpose:1,notes:[note(35),note(37)]}),P.track('0:0',3,{channel:9,notes:[note(36)]}));
  const ctx=Q.context(p);
  assert.deepEqual(pitches(Q.query(ctx,{voice:'top',max:64})),[50]);
  assert.deepEqual(pitches(Q.query(ctx,{voice:'bottomChord'})),[48,60].reverse());
  assert.deepEqual(pitches(Q.query(ctx,{voice:'topChord',tracks:new Set([0]),tolerance:5})),[68]);
  assert.deepEqual(pitches(Q.query(ctx,{voice:'top',tracks:new Set([0]),tolerance:5})),[68,69]);
  assert.deepEqual(pitches(Q.query(ctx,{kit:36})),[35,36]);
  assert.deepEqual(pitches(Q.query(ctx,{kit:'pitched',state:'off'})),[70]);
});

test('v2.23 · Duplicate extras only, no pedal overlap, no automatic edits to fast ornaments',()=>{
  const p=fixture([note(64,0,.4,55),note(64,0,.5,99),note(64,0,.3,99),
    {...note(60,1,2),tail:1.2},note(60,2,.4),note(60,3,1.5),note(60,4),note(71,5,.018),note(73,5.06,.015),
    note(72,6,.015),note(75,7,.015),note(76,8,.01,0)]);
  p.tempos=[{beat:7,bpm:60}];p.tracks.push(P.track('128:0',1,{notes:[note(39,5,.01)]}));
  const raw=JSON.stringify(p),ctx=Q.context(p);
  assert.deepEqual(Q.query(ctx,{check:'duplicate'}).map(r=>r.n.velocity),[99,55]);
  assert.deepEqual(Q.query(ctx,{check:'overlap'}).map(r=>r.n.startTime),[4]);
  assert.deepEqual(pitches(Q.query(ctx,{check:'short'})),[72]);
  assert.deepEqual(pitches(Q.query(ctx,{check:'short',protect:false})),[71,39,73,72]);
  assert.deepEqual(pitches(Q.query(ctx,{check:'zero'})),[76]);
  assert.equal(JSON.stringify(p),raw);
});

test('v2.23 · Robust velocity anomalies separated from ordinary accents and kit dynamics',()=>{
  const p=fixture([70,70,68,71,69,75,92,114,2].map((v,i)=>note(60+i,i,.5,v)));
  p.tracks.push(P.track('128:0',1,{notes:Array.from({length:8},(_,i)=>[note(42,i,.3,36),note(36,i,.3,108)]).flat()}));
  const ctx=Q.context(p);
  assert.deepEqual(pitches(Q.query(ctx,{check:'velocity'})),[67,68]);
  assert.deepEqual(pitches(Q.query(ctx,{check:'accent'})),[66,67]);
  assert.deepEqual(pitches(Q.query(ctx,{check:'review'})),[67,68]);
});

test('v2.23 · A detached edit plan is a single undo step, no accidental unsilencing or boundary collapse',()=>{
  const p=fixture([note(60,1,.5,125),note(62,2,1,0),{...note(67,3),release:50}]);
  const s=session(p),ctx=Q.context(p),rows=Q.query(ctx,{max:62});
  const untouched=p.tracks[0].notes[2],raw=JSON.stringify(p);
  const plan=Q.plan(ctx,rows,{kind:'edit',pitch:2,scale:50,offset:120,delta:12});
  assert.equal(plan.limited,1);
  assert.equal(JSON.stringify(p),raw);
  assert.throws(()=>Q.plan(ctx,rows,{kind:'edit',pitch:70}));
  assert.throws(()=>Q.plan(ctx,rows,{kind:'edit',offset:-481}));
  assert.ok(Q.apply(s,plan));assert.equal(s.undoList.length,1);
  assert.deepEqual([...s.selected],[note(62,1.25,.25,127),note(64,2.25,.5,0)]);
  assert.equal(s.current.notes[2],untouched);
  s.history();assert.equal(JSON.stringify(s.p),raw);
  assert.equal(Q.apply(s,plan),false);
  s.history(true);assert.equal(s.current.notes[0].midiNote,62);
  const c=Q.context(s.p),next=Q.plan(c,Q.query(c,{check:'zero'}),{kind:'edit',ticks:96,velocity:32});
  assert.equal(next.edits[0].n.velocity,32);
  assert.ok(Math.abs(Q.dur(next.edits[0].n)-.2)<1e-8);
});

test('v2.23 · Extract each source independently with resolved automation and no cloned takes, MIDI links or zones',()=>{
  const p=fixture([note(60),note(64)]);
  Object.assign(p.tracks[0],{channel:1,fontId:'mine',tone:{brightness:3},zone:{...P.baseZone}});
  p.tracks.push(P.track('0:4',1,{notes:[note(72)],channel:1,events:[{beat:0,type:'cc',number:1,value:77}]}));
  const s=session(p),ctx=Q.context(p),rows=Q.query(ctx,{min:64});
  const raw=JSON.stringify(p),plan=Q.plan(ctx,rows,{kind:'extract'});
  assert.equal(plan.targets.size,2);assert.equal(JSON.stringify(p),raw);
  assert.ok(Q.apply(s,plan));assert.equal(s.undoList.length,1);
  assert.deepEqual(p.tracks.map(t=>t.notes.map(n=>n.midiNote)),[[60],[],[64],[72]]);
  assert.equal(s.current.fontId,'mine');assert.equal(s.current.channel,null);
  assert.equal(s.current.zone,undefined);assert.deepEqual(s.current.tone,p.tracks[0].tone);
  assert.deepEqual(s.current.events,p.tracks[1].events);assert.notEqual(s.current.events[0],p.tracks[1].events[0]);
  assert.equal(P.parse(p).tracks.length,4);
  s.history();assert.equal(JSON.stringify(s.p),raw);
});

test('v2.23 · Copy keeps originals, move preserves note identity, select alone leaves history alone',()=>{
  const p=fixture([note(60),note(70)]),s=session(p);
  const run=(q,o)=>{const c=Q.context(p);return Q.apply(s,Q.plan(c,Q.query(c,q),o));};
  run({min:70},{kind:'select'});assert.equal(s.undoList.length,0);
  run({min:70},{kind:'copy'});assert.equal(p.tracks[0].notes.length,2);assert.equal(p.tracks.length,2);
  assert.notEqual(p.tracks[0].notes[1],p.tracks[1].notes[0]);
  const n=p.tracks[0].notes[0];
  run({max:60},{kind:'move',track:1});assert.equal(s.owners.get(n),p.tracks[1]);
  run({max:60},{kind:'mute'});assert.deepEqual([...s.selected],[{...n,muted:true}]);
  assert.equal(P.parse(JSON.parse(P.json(s.p))).tracks[1].notes.length,2);
});
test('批量改拍和移调 · 开启跟随后保留音符与独立表情的相对位置',()=>{
  const p=fixture([note(60,1)]),t=p.tracks[0];
  t.events=[{beat:1.25,type:'bend',value:1280},{beat:1.75,type:'poly',number:60,value:107}];
  const s=session(p),ctx=Q.context(p);s.linkExpression=true;
  Q.apply(s,Q.plan(ctx,Q.query(ctx,{min:60}),{kind:'edit',offset:240,pitch:2}));
  assert.deepEqual(t.events.map(e=>e.beat),[1.75,2.25]);
  assert.equal(t.events.at(-1).number,62);
  assert.equal(s.undoList.length,1);
  s.history();assert.deepEqual(s.current.events.map(e=>e.beat),[1.25,1.75]);
});
