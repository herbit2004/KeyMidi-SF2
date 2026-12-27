'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi'),Session=require('../js/session');
global.bound=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const session=()=>new Session({font:{},ctx:{currentTime:0},start(){},silence(){}},()=>{},msg=>assert.fail(msg));
const note=i=>({midiNote:60+i%3,startTime:2+i/4,endTime:2.1875+i/4,velocity:86});
function large(){
  const p=P.create();
  p.tracks=Array.from({length:16},(_,channel)=>{
    const t=P.track(channel===9?'128:0':'0:0',channel,{channel,midiSource:channel+1});
    for(let i=0;i<6250;i++){
      t.notes.push(note(i));
      if(!(i%16))t.events.push({beat:2+i/4,type:'cc',number:11,value:i%40+78});
    }
    return t;
  });
  for(let i=0;i<6250;i+=4)p.tempos.push({beat:2.125+i/4,bpm:112+i%21});
  return p;
}
function saved(p,indent=0){
  const font='TimGM6mb.sf2',fx={volume:.5,room:.04};
  const actual=P.json(p,font,fx,indent),raw=JSON.parse(actual);
  // Compare exact bytes with the previous serializer, including property
  // order and indentation. Use the same timestamp for both sides.
  const expected=JSON.stringify({...p,font,fx,timestamp:raw.timestamp},
    (key,val)=>key==='notes'?val.map(n=>({...n,played:false})):val,indent);
  assert.ok(actual===expected,'project JSON changed');
  return raw;
}
test('100,000 notes · save, reopen, clear after playback, undo and redo preserve all rows and control lanes',()=>{
  const s=session(),p=P.parse(large()),doc={work:'test-only'},n=p.tracks[2].notes[243];
  s.load(p,doc);
  assert.equal(s.owners.size,100000);assert.equal(s.automation.owners.size,6256);
  assert.equal(s.timing.tempos.length,1564);assert.equal(s.timeline.size,16);
  const original=s.last.data;
  const at=n.startTime;
  s.choose(2);s.selected.add(n);s.nudge(.125,2);
  assert.equal(n.startTime,at+.125);
  const edited=s.last.data;
  s.history();assert.ok(s.last.data===original);assert.equal(s.active,2);
  s.history(true);assert.ok(s.last.data===edited);
  s.setPracticeRate(.75);s.start();s.stop();
  const previous=s.map,raw=saved(s.p);
  assert.ok(s.snapshot().data===edited);
  s.load(P.create());
  assert.equal(s.owners.size,0);assert.equal(s.timeline.size,0);assert.equal(s.length,0);
  assert.notEqual(s.map,previous);assert.equal(s.map,s.timing);assert.equal(s.practiceClock,null);
  s.history();
  assert.equal(s.owners.size,100000);assert.ok(s.last.data===edited);
  assert.equal(s.documentRef,doc);assert.equal(s.active,2);
  s.history(true);assert.equal(s.owners.size,0);
  const q=P.parse(raw);
  s.load(q);assert.equal(s.owners.size,100000);
  assert.equal(s.automation.owners.size,6256);assert.equal(s.timing.tempos.length,1564);
  assert.deepEqual(s.visibleNotes(q.tracks[2],at,at+.2),[q.tracks[2].notes[243]]);
  assert.equal(q.tracks[2].notes[243].startTime,at+.125);
  assert.equal(q.tracks[2].notes[243].played,undefined);
});
test('Sorted and shuffled tracks · stable ties, untouched source order, appended recording and changed end times',()=>{
  const p=P.create(),s=session(),t=p.tracks[0];
  for(let i=0;i<800;i++)t.notes.push({...note(i>>>2),midiNote:40+i%4});
  t.notes[0].endTime=300;
  s.load(p);
  for(let pass=0;pass<2;pass++){
    const original=t.notes.slice(),idx=s.timeline.get(t);
    assert.notEqual(idx.items,t.notes);
    const expected=original.slice().sort((a,b)=>a.startTime-b.startTime);
    for(let i=0;i<expected.length;i++)assert.equal(idx.items[i],expected[i]);
    for(const from of [2.09,5,9,34,150])assert.deepEqual(s.visibleNotes(t,from,from+2),
      expected.filter(n=>n.startTime<=from+2&&n.endTime>=from));
    assert.deepEqual(t.notes,original);
    const extra=note(45);t.notes.push(extra);
    assert.ok(s.visibleNotes(t,extra.startTime,extra.endTime).includes(extra));
    t.notes[0].endTime=3;t.notes.reverse();s.refresh();
  }
});
test('JSON · legacy played flags in active notes, alternate takes and inactive edited SMF 2 sequences are byte-identical',()=>{
  const track=k=>[77,84,114,107,0,0,0,12,0,144,k,86,48,128,k,22,0,255,47,0];
  const bytes=Uint8Array.from([77,84,104,100,0,0,0,6,0,2,0,2,0,96,...track(63),...track(66)]);
  const p=M.read(bytes.buffer).project,t=p.tracks[0];
  t.notes[0].velocity=101;
  t.takes=[{start:0,end:1,choice:0,versions:[{name:'旧录音',events:[],notes:[{...t.notes[0],played:true}]}]}];
  const q=M.selectSequence(p,1),n=q.tracks[0].notes[0];
  n.expression={range:12,points:[{type:'pressure',at:.125,value:325829232}]};
  n.played=true;
  const prior=JSON.stringify(q);
  for(const indent of [0,2]){
    const raw=saved(q,indent),old=raw.smf.sequence.edits[0].project.tracks[0];
    assert.equal(raw.tracks[0].notes[0].played,false);
    assert.equal(old.takes[0].versions[0].notes[0].played,false);assert.equal(old.notes[0].played,false);
    const reopened=P.parse(raw);
    assert.deepEqual(M.original(reopened),bytes);
    assert.equal(M.selectSequence(reopened,0).tracks[0].notes[0].velocity,101);
    assert.equal(JSON.stringify(q),prior);
  }
});
test('Only musical note lists gain the legacy played field · annotations and effect metadata remain ordinary JSON',()=>{
  const p=P.create(),fx={notes:'console setting'},t=p.tracks[0];
  t.notes=[note(1)];
  // Simulate unrelated annotations on an in-memory document. This checks
  // the serializer only. The project reader still validates its own schema.
  t.description={notes:['x',{played:true,comment:'mark'},null]};
  p.annotations={notes:23};p.source={notes:[{title:'instructions'}]};
  const raw=JSON.parse(P.json(p,undefined,fx,0));
  assert.equal(raw.tracks[0].notes[0].played,false);
  assert.deepEqual(raw.tracks[0].description,t.description);
  assert.deepEqual(raw.source,p.source);assert.deepEqual(raw.annotations,p.annotations);
  assert.deepEqual(raw.fx,fx);assert.equal(t.notes[0].played,undefined);
});
test('Clock lifetime · recording at score tempo, paused practice, waiting, live replan, stop, switch and undo',()=>{
  const {PracticeSession}=require('../js/practice');
  const s=session(),p=P.create(),ctx=s.audio.ctx;
  p.tracks[0].notes=[note(0),note(8)];s.load(p);s.setPracticeRate(.75);
  const bpm=()=>s.clock.tempo(0).bpm;
  try{
    assert.equal(bpm(),90);
    s.start(true);assert.equal(bpm(),120);assert.equal(s.setPracticeRate(.8),false);
    ctx.currentTime=.125;s.stop(false);assert.equal(bpm(),90);assert.equal(s.position,.25);
    s.refresh();assert.equal(bpm(),90);assert.equal(s.clock,s.practiceClock.clock);
    s.start();ctx.currentTime=.375;const cursor=s.beat,old=s.map;
    p.bpm=100;s.refresh();
    assert.equal(s.map,old);assert.equal(s.beat,cursor);
    s.commit();
    assert.notEqual(s.map,old);assert.equal(bpm(),75);assert.equal(s.beat,cursor);
    s.stop();
    const coach=new PracticeSession(s,{tracks:[0],range:{start:2,end:5},rate:.5,wait:true});
    coach.enter();assert.equal(bpm(),50);assert.equal(s.beat,2);assert.ok(coach.waiting);
    ctx.currentTime=1;s.stop(false);s.refresh();
    assert.equal(s.position,2);assert.equal(bpm(),50);assert.equal(s.practice,coach);
    s.start();assert.ok(coach.waiting);coach.input(60);
    assert.equal(coach.waiting,false);assert.equal(bpm(),50);
    ctx.currentTime=1.3;s.stop(false);
    assert.ok(Math.abs(s.position-2.25)<1e-8);
    s.start();assert.ok(Math.abs(s.beat-2.25)<1e-8);
    coach.close();assert.equal(bpm(),75);assert.equal(s.practice,null);
    s.load({...P.create(),bpm:132});
    assert.equal(s.practiceRate,1);assert.equal(bpm(),132);assert.equal(s.map,s.timing);
    s.history();assert.equal(bpm(),100);assert.equal(s.map,s.timing);assert.equal(s.practiceClock,null);
  }finally{s.stop();}
});
