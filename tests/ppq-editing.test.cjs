'use strict';

// Entirely synthetic channel messages. smf-wire reads delta times and
// status bytes independently of the application importer and clock.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const E=P.events,Session=require('../js/session'),Edits=require('../js/edits');
const stretch=require('../js/roll'),Sections=require('../js/sections');
const Clips=require('../js/clips'),Curves=require('../js/curve-tools');
global.bound=(v,min,max)=>Math.max(min,Math.min(max,v));
const rates=[96,240,480,960,1440,1920];
const on=(tick,key=60)=>[tick,144,key,80],off=(tick,key=60,release=43)=>[tick,128,key,release];
const cc=(tick,k,value)=>[tick,176,k,value];
const round=p=>P.parse(JSON.parse(P.json(p)));
function session(q,...tracks){
  const input=smf(tracks,{ppq:q});
  const p=M.read(input,'PPQ').project;
  const s=new Session({silence(){}},()=>{},m=>{s.warning=m;},p);
  s.selectAll();
  return s;
}
const geometry=p=>p.tracks.flatMap(t=>t.notes.map(n=>[n.midiNote,...[n.startTime,E.keyUp(n),n.endTime]
  .map(beat=>Math.round(beat*p.ppq)),n.release||0])).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
function check(s,expected,messages,formats=[0,1]){
  assert.deepEqual(geometry(s.p),expected);
  const p=round(s.p);
  assert.deepEqual(geometry(p),expected);
  for(const format of formats){
    const bytes=M.write(M.exchange(p).project,format);
    assert.equal(bytes[8]*256+bytes[9],format);
    assert.equal(bytes[12]*256+bytes[13],p.ppq);
    const wire=scan(bytes).filter(e=>e.status<240).sort((a,b)=>a.tick-b.tick)
      .map(e=>[e.tick,e.status,...e.data]);
    if(messages)assert.deepEqual(wire,messages,'SMF '+format+' · '+p.ppq+' PPQ');
    assert.deepEqual(geometry(M.read(bytes.buffer,'Reopened').project),expected);
  }
}
const shape=(saved,left,beat,q)=>stretch(saved,saved[left?0:saved.length-1][1],left,beat,q);
for(const q of rates){
  test('Roll · 2-tick key and a longer note shrink together from either edge · '+q,()=>{
    const s=session(q,[on(0),off(q),on(2*q,61),off(2*q+2,61)]);
    const saved=[...s.selected].map(n=>[n,{...n}]),end=2*q+2;
    for(const left of [false,true]){
      shape(saved,left,end/(2*q),q);
      s.commit();
      const x=left?end/2:0;
      check(s,[[60,x,x+q/2,x+q/2,43],[61,x+q,x+q+1,x+q+1,43]],
        [on(x),off(x+q/2),on(x+q,61),off(x+q+1,61)]);
    }
    s.history();s.history();
    assert.deepEqual(geometry(s.p),[[60,0,q,q,43],[61,2*q,2*q+2,2*q+2,43]]);
  });

  test('Scissors · split a tick from key-up, retain the release and exact CC boundary · '+q,()=>{
    const s=session(q,[on(0),cc(q-1,11,59),off(q+1),cc(q+1,64,127),cc(2*q,64,0)]);
    const before=s.snapshot().data;
    Edits.split(s,1);
    assert.equal(s.warning,undefined);
    check(s,[[60,0,q,q,0],[60,q,q+1,q+1,43]],
      [on(0),cc(q-1,11,59),off(q,60,0),on(q),off(q+1),cc(q+1,64,127),cc(2*q,64,0)]);
    s.history();assert.equal(s.snapshot().data,before);
    s.history(true);assert.equal(s.current.notes.length,2);
  });

  test('Scissors · keep a pedal tail and never split a one-tick key or its tail · '+q,()=>{
    const s=session(q,[on(0),cc(q+1,64,127),off(q+1),cc(2*q,64,0)]);
    Edits.split(s,1);
    check(s,[[60,0,q,q,0],[60,q,q+1,2*q,43]],
      [on(0),off(q,60,0),on(q),cc(q+1,64,127),off(q+1),cc(2*q,64,0)]);
    const before=s.snapshot().data;
    Edits.split(s,1+.5/q);Edits.split(s,1.5);
    assert.equal(s.snapshot().data,before);
    const first=session(q,[on(q-1),off(q+1)]);
    Edits.split(first,1);
    check(first,[[60,q-1,q,q,0],[60,q,q+1,q+1,43]],
      [on(q-1),off(q,60,0),on(q),off(q+1)]);
  });

  test('Roll · a pedal tail cannot hide sub-tick key compression · '+q,()=>{
    const s=session(q,[cc(0,64,127),on(0),off(2),cc(2*q,64,0)]);
    const saved=[...s.selected].map(n=>[n,{...n}]);
    shape(saved,false,.1,q);s.commit();
    assert.ok(Math.abs(E.keyUp(s.current.notes[0])*q-1)<1e-7);
    check(s,[[60,0,1,2*q,43]],[cc(0,64,127),on(0),off(1),cc(2*q,64,0)]);
  });

  test('Curves · moving adjacent CCs by one project tick leaves both edges and the note intact · '+q,()=>{
    const s=session(q,[on(0),cc(q,11,23),cc(q+1,11,33),cc(q+3,11,55),off(2*q)]);
    const before=s.snapshot().data,points=Curves.points(s,s.current,['cc:11']).get('cc:11').slice(0,2);
    Curves.write(s,s.current,points,Curves.transform(points,{time:1/q,ppq:q}));
    s.commit();
    check(s,[[60,0,2*q,2*q,43]],[on(0),cc(q+1,11,23),cc(q+2,11,33),cc(q+3,11,55),off(2*q)]);
    s.history();assert.equal(s.snapshot().data,before);
  });
}

test('Sections · copy or move preserves Note Off vs. CC64 and Note On vs. CC66 in either order',()=>{
  for(const q of rates)for(const k of [64,66])for(const catchKey of [true,false])for(const move of [false,true]){
    const beat=q+1,press=cc(beat,k,127),lift=cc(2*q,k,0);
    const attack=k===64?0:beat,up=k===64?beat:beat+1;
    const source=k===64?[on(0),...(catchKey?[press,off(up)]:[off(up),press]),lift]:
      [...(catchKey?[on(attack),press]:[press,on(attack)]),off(up),lift];
    const s=session(q,source),before=s.snapshot().data;
    Sections.transfer(s.p,null,{start:0,end:2,name:'Fixture'},{to:4,move});s.commit();
    const offsets=move?[4*q]:[0,4*q];
    check(s,offsets.map(x=>[60,x+attack,x+up,x+(catchKey?2*q:up),43]),
      offsets.flatMap(x=>source.map(([tick,...message])=>[tick+x,...message])));
    s.history();assert.equal(s.snapshot().data,before);
  }
});

function repeat(s,op,start,end){
  const p=s.p;
  if(op==='section')Sections.transfer(p,null,{start,end,name:'Fixture'},{to:end,copies:2});
  else{
    for(const t of p.tracks)t.clips=[{start,end,name:'Fixture'}];
    const rows=new Map(p.tracks.map(t=>[t,Clips.row(t,P.clock(p))]));
    Clips.apply(rows,[...rows.values()].flat(),op,{ppq:p.ppq,to:end,count:2});
  }
  s.commit();
}
test('Sections · exact joins on integer and fractional beats, including two independent same-tick orders',()=>{
  for(const q of rates)for(const k of [64,66])for(const start of [0,1,7,q-1,q+1]){
    for(const downFirst of [true,false])for(const upFirst of [true,false]){
      const end=start+2*q,down=cc(start,k,127),up=cc(end,k,0);
      const source=[...(downFirst?[down,on(start)]:[on(start),down]),...(upFirst?[up,off(end)]:[off(end),up])];
      const s=session(q,source);
      repeat(s,'section',start/q,end/q);
      check(s,[0,2*q,4*q].map(x=>[60,x+start,x+end,x+end,43]),
        [0,2*q,4*q].flatMap(x=>source.map(([b,...data])=>[b+x,...data])));
    }
  }
});
test('Shared channel · finish both releases before adjacent notes and pedals on separate MTrks',()=>{
  for(const q of [96,960,1440,1920])for(const k of [64,66]){
    for(const op of ['section','repeat','link'])for(const pedalFirst of [false,true]){
      const notes=[on(0),off(2*q)],pedals=[cc(0,k,127),cc(2*q,k,0)];
      const s=session(q,...(pedalFirst?[pedals,notes]:[notes,pedals]));
      repeat(s,op,0,2);
      const source=[0,1].flatMap(i=>pedalFirst?[pedals[i],notes[i]]:[notes[i],pedals[i]]);
      check(s,[0,2*q,4*q].map(x=>[60,x,x+2*q,x+2*q,43]),
        [0,2*q,4*q].flatMap(x=>source.map(([b,...data])=>[b+x,...data])));
      if(op==='link')for(const t of s.p.tracks){
        assert.ok(t.clips[0].link);assert.ok(t.clips.every(c=>c.link===t.clips[0].link));
      }
    }
  }
});

test('Sections · keep separate port, disabled controls and stale order isolated',()=>{
  const q=1920,s=session(q,[[0,255,33,1,4],cc(0,64,127),cc(2*q,64,0)],
    [[0,255,33,1,5],on(0),off(2*q)]);
  repeat(s,'section',0,2);
  const t=s.p.tracks.find(t=>t.notes.length);
  assert.ok(t.notes.every(n=>!n.onOrder&&!n.offOrder));
  check(s,[0,2*q,4*q].map(x=>[60,x,x+2*q,x+2*q,43]),null,[1]);
  const single=session(q,[on(0),off(q),cc(q,64,127),cc(2*q,64,0)]);
  single.current.notes[0].offOrder=[.25,2];
  const [copy]=Sections.transfer(single.p,null,{start:0,end:2,name:'Fixture'},{to:4,controls:false});
  single.commit();
  assert.equal(copy.offOrder,undefined);
  assert.deepEqual(single.current.events.map(e=>[e.beat,e.value]),[[1,127],[2,0]]);
});
test('Sections · merging a phrase never reorders a destination-only pedal gesture',()=>{
  const q=960,s=session(q,[on(q/2),off(3*q/4),on(3*q,62),cc(4*q,64,127),off(4*q,62),cc(5*q,64,0)]);
  Sections.transfer(s.p,null,{start:0,end:2,name:'Fixture'},{to:4});s.commit();
  check(s,[[60,480,720,720,43],[62,2880,3840,4800,43],[60,4320,4560,4800,43]],
    [on(480),off(720),on(2880,62),cc(3840,64,127),off(3840,62),on(4320),off(4560),cc(4800,64,0)]);
});
test('Joins · a zero-tick release stays with the new note even after an older release at the seam',()=>{
  for(const q of rates)for(const i of [0,1,2])for(const op of ['section','repeat','link']){
    const source=[on(0),off(0),on(q,64),cc(2*q,64,0),off(2*q,64)];
    source.splice(i,0,cc(0,64,127));
    const s=session(q,source);
    repeat(s,op,0,2);
    check(s,[0,2*q,4*q].flatMap(x=>[[60,x,x+1,x+(i===2?1:2*q),43],[64,x+q,x+2*q,x+2*q,43]]),
      [0,2*q,4*q].flatMap(x=>source.map(([beat,...data])=>[beat+x,...data])));
  }
});
