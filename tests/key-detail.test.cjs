'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {P,M,prepare,note,cc}=require('./playback-harness.cjs');
const K=require('../js/key-pressure'),{smf}=require('./smf-wire.cjs');
function read(p){
  const pairs=K.prefixes(p.tracks,p),by=new Map();
  for(const [e,{n,off}] of pairs){
    if(!by.has(n))by.set(n,{});
    by.get(n)[off?'release':e.number===84?'source':'attack']=e.value;
  }
  return p.tracks.flatMap(t=>t.notes.map(n=>[n.midiNote,by.get(n)??{}])).sort((a,b)=>a[0]-b[0]);
}
function check(p,expected){
  assert.deepEqual(read(p),expected);
  assert.deepEqual(read(P.parse(JSON.parse(JSON.stringify(p)))),expected);
  for(const type of [0,1]){
    const copy=M.read(M.write(p,type).buffer,'Roundtrip').project;
    assert.deepEqual(read(copy),expected,'SMF '+type);
  }
}
const start=(tracks=1)=>{
  const p=P.create();
  p.tracks=Array.from({length:tracks},(_,i)=>P.track('0:0',i,{channel:3}));
  return p;
};
const all={source:0,attack:107,release:39};
test('Note controls · late chord tone, repeated edit, intentional zero, remove and undo',()=>{
  const p=start(),t=p.tracks[0];t.notes=[60,62,64].map(k=>note(k,0,1));
  const {session:s}=prepare(p);
  const n=t.notes[1];
  const initial=JSON.stringify(p);
  s.commitKey(t,n,all);
  check(p,[[60,{}],[62,all],[64,{}]]);
  const snap=JSON.stringify(p);
  s.commitKey(t,n,{});
  assert.equal(JSON.stringify(p),snap);
  s.commitKey(t,n,{attack:0,source:127,release:127});
  assert.equal(t.events.length,3);
  check(p,[[60,{}],[62,{attack:0,source:127,release:127}],[64,{}]]);
  s.commitKey(t,n,{attack:null,source:null,release:null});
  assert.equal(t.events.length,0);
  s.history();s.history();assert.equal(JSON.stringify(s.p),snap);
  s.history();assert.equal(JSON.stringify(s.p),initial);
});
test('Note controls · retain earlier shared-channel controls and edit only last matching byte',()=>{
  const p=start(2),[a,t]=p.tracks;
  a.events.push(cc(.5,88,38),cc(.7,88,95),cc(1.8,88,31));
  t.notes=[note(60,1,2),note(64,3,4)];
  const {session:s}=prepare(p),n=t.notes[0];
  s.commitKey(t,n,{source:64,attack:42});
  assert.deepEqual(a.events.map(e=>[e.beat,e.value]),[[.5,38],[.7,42],[1.8,31]]);
  check(p,[[60,{source:64,attack:42,release:31}],[64,{}]]);
  n.startTime=.25;n.endTime=1.4;
  s.commitKey(t,n,{release:87,attack:0});
  check(p,[[60,{source:64,attack:0,release:87}],[64,{}]]);
  s.commitKey(t,n,{attack:null});
  check(p,[[60,{source:64,release:87}],[64,{}]]);
});
test('Note controls · incoming on/off ties, program change, pedal, other channel',()=>{
  const input=smf([[[0,144,60,80],[96,176,88,3],[96,128,60,0],[96,192,8],[96,144,61,99],
    [96,176,88,58],[96,144,69,88],[96,192,11],[192,128,69,0],[192,128,61,0]]]);
  const p=M.read(input,'Ties').project;
  const t=p.tracks.find(t=>t.notes.some(n=>n.midiNote===61));
  const n=t.notes.find(n=>n.midiNote===61),{session:s}=prepare(p);
  const before=s.automation.lanes.get(t).at(1,n.onOrder).program;
  s.commitKey(t,n,all);
  assert.equal(s.automation.lanes.get(t).at(1,n.onOrder).program,before);
  check(p,[[60,{release:3}],[61,all],[69,{attack:58}]]);
});
test('Note controls · channel mode release never sends a low byte to the next attack',()=>{
  const p=start(),t=p.tracks[0];t.notes=[note(60,0,1.5),note(61,2,3)];
  t.events=[cc(.5,123,0)];const {session:s}=prepare(p);
  const n=t.notes[0];assert.ok(K.details(p,t,n).noOff);
  assert.equal(s.commitKey(t,n,all),false);
  check(p,[[60,{attack:107,source:0}],[61,{}]]);
});
test('Note controls · tied attack and actual key release keep their neighbours through all 96 cases',()=>{
  let cases=0;
  for(const ped of [false,true])for(const prior of [false,true])for(const multi of [false,true])
    for(const select of [0,1,2])for(const off of [false,true])for(const after of [false,true]){
      const p=start(multi?2:1),[t,sibling=t]=p.tracks;
      const a=[60,61,62].map(k=>note(k,0,1)),b=[70,71,72].map(k=>note(k,1,2));
      t.notes=a;sibling.notes.push(...b);
      if(prior)t.events.push(cc(0,88,98));
      if(ped)sibling.events.push(cc(1,64,127),cc(1.8,64,0));
      if(after)sibling.events.push(cc(1,84,51));
      const {session:s}=prepare(p),goal=read(p);
      const key=(off?a:b)[select],value=off?{release:41}:{attack:51};
      Object.assign(goal.find(([k])=>k===key.midiNote)[1],value);
      s.commitKey(off?t:sibling,key,value);
      check(p,goal);cases++;
    }
  assert.equal(cases,96);
});

test('Note controls · independent channel and second file port are left byte-for-byte untouched',()=>{
  const p=start(3),[t,other,sibling]=p.tracks;
  other.channel=4;sibling.midiPort=2;
  for(const row of p.tracks){
    row.notes=[note(60,0,1),note(62,0,1)];
    row.events=[cc(0,7,89),cc(1,64,127)];
  }
  const {session:s}=prepare(p),before=JSON.stringify([other,sibling]);
  s.commitKey(t,t.notes[1],all);
  assert.equal(JSON.stringify([other,sibling]),before);
  assert.equal(K.prefixes(p.tracks,p).size,3);
});
test('Note controls · an intentional low byte turns a shorthand release into an explicit Note Off, even on zero',()=>{
  for(const v of [0,3,127]){
    const p=M.read(smf([[[0,144,60,90],[87,176,88,7],[96,144,60,0]]]),'Zero').project;
    const t=p.tracks[0],n=t.notes[0],{session:s}=prepare(p);
    assert.ok(n.zeroOn);
    s.commitKey(t,n,{release:v});
    assert.ok(!n.zeroOn);
    const out=M.read(M.write(p,1).buffer,'Reopen').project;
    assert.ok(!out.tracks[0].notes[0].zeroOn);
    assert.deepEqual(read(out),[[60,{release:v}]]);
  }
});
