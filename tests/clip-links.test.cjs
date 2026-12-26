'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Project=global.Project=require('../js/project'),Clips=require('../js/clips'),Links=require('../js/clip-links');
const Session=require('../js/session'),Midi=require('../js/midi'),Sections=require('../js/sections');
global.bound=(v,min,max)=>Math.max(min,Math.min(max,v));
const rows=p=>new Map(p.tracks.map(t=>[t,Clips.row(t,Project.clock(p))]));
const note=(midiNote,startTime,duration=.75,velocity=87)=>({startTime,endTime:startTime+duration,midiNote,velocity});
const cc=(beat,value,number=11)=>({type:'cc',number,beat,value});
const times=t=>t.notes.map(n=>n.startTime).sort((a,b)=>a-b);
const noteAt=(t,start)=>t.notes.find(n=>n.startTime===start);
function setup(){
  const p=Project.create(),a=p.tracks[0],b=Project.track('0:33',1);
  a.notes.push(note(60,.25),note(64,2,2.5));a.events=[cc(1,75),{type:'bend',beat:2.5,value:700}];
  b.notes=[note(48,12)];b.events=[cc(13,91)];p.tracks.push(b);
  const messages=[];
  const s=new Session({silence(){},font:{},ctx:{currentTime:0}},()=>{},m=>messages.push(m),p);
  function create(opt={}){
    const r=rows(p),marks=Clips.apply(r,[r.get(a)[0]],'link',opt);
    s.commit();return marks;
  }
  return {p,a,b,s,messages,create};
}
test('Generated bars become explicit only after linking. Linked repeats are flat, editable, and one undo step.',()=>{
  const {p,a,b,s,create}=setup();
  const initial=JSON.stringify(p),outside=JSON.stringify(b);
  const r=rows(p);Links.plan(r,[r.get(a)[0]],{count:2});assert.equal(JSON.stringify(p),initial);
  create({count:2});const linked=JSON.stringify(p);
  assert.deepEqual(a.clips.map(c=>c.start),[0,4,8]);assert.equal(new Set(a.clips.map(c=>c.link)).size,1);
  assert.ok(a.clips[0].link);assert.deepEqual(times(a),[.25,2,4.25,6,8.25,10]);
  assert.equal(noteAt(a,10).endTime,12.5);assert.notEqual(noteAt(a,.25),noteAt(a,4.25));
  assert.equal(JSON.stringify(b),outside);
  s.history();assert.equal(JSON.stringify(s.p),initial);
  s.history(true);assert.equal(JSON.stringify(s.p),linked);
  const again=Project.parse(JSON.parse(Project.json(s.p)));
  assert.deepEqual(again.tracks[0].clips,a.clips);
  const flat=Midi.read(Midi.write(again).buffer).project;
  const melody=flat.tracks.find(t=>t.notes.length===6);
  assert.deepEqual(times(melody),times(a));
  assert.ok(!flat.tracks.some(t=>t.clips.some(m=>m.link)));
});
test('Linked notes, velocity, release, controller edits, additions and deletions flow from any member',()=>{
  const {a,b,s,create}=setup();create({count:2});
  const original=noteAt(a,.25),beyond=noteAt(a,8.25),src=noteAt(a,4.25);
  s.selected=new Set([src]);s.setVelocity(99);
  assert.equal(original.velocity,99);assert.equal(beyond.velocity,99);
  assert.equal(s.owners.get(original),a);assert.equal(noteAt(a,.25),original);
  src.release=24;src.muted=true;src.midiNote=61;src.endTime+=.5;
  a.events.find(e=>e.beat===5).value=119;a.events.push(cc(7,64,1));s.commit();
  for(const start of [0,4,8]){
    const n=noteAt(a,start+.25);
    assert.equal(n.midiNote,61);assert.equal(n.release,24);assert.equal(n.endTime,start+1.5);assert.ok(n.muted);
    assert.equal(a.events.find(e=>e.beat===start+1).value,119);
    assert.equal(a.events.find(e=>e.beat===start+3).number,1);
  }
  const edited=JSON.stringify(s.p);
  a.notes.push(note(72,8.5));a.events=a.events.filter(e=>e.beat!==11);s.commit();
  assert.deepEqual(times(a),[.25,.5,2,4.25,4.5,6,8.25,8.5,10]);
  assert.equal(a.events.filter(e=>e.number===1).length,0);
  s.selected=new Set([noteAt(a,4.5)]);s.remove();assert.equal(a.notes.length,6);
  assert.deepEqual(times(b),[12]);
  s.history();s.history();assert.equal(JSON.stringify(s.p),edited);
});
test('Cross-track clones use their own patch, mixer, visibility and group. Unlink keeps content and preserves the other copies.',()=>{
  const {p,a,b,s,create}=setup();b.level=.24;b.pan=.2;b.group='g';b.mute=true;
  create({offset:1,to:2,count:2});
  const outside=noteAt(b,12);
  assert.deepEqual(times(b),[2.25,4,6.25,8,12]);
  assert.equal(b.level,.24);assert.equal(b.pan,.2);assert.equal(b.patch,'0:33');assert.equal(b.group,'g');assert.equal(b.mute,true);
  noteAt(b,2.25).midiNote=69;s.commit();
  assert.equal(noteAt(a,.25).midiNote,69);assert.equal(noteAt(b,6.25).midiNote,69);
  const r=rows(p);Clips.apply(r,[r.get(b)[0]],'unlink');s.commit();
  assert.ok(!b.clips[0].link && b.clips[1].link);
  noteAt(a,.25).velocity=40;s.commit();
  assert.equal(noteAt(b,2.25).velocity,87);assert.equal(noteAt(b,6.25).velocity,40);
  assert.equal(noteAt(b,12),outside);assert.deepEqual(b.events.find(e=>e.beat===13),cc(13,91));
  assert.equal(a.level,1);assert.equal(a.mute,false);
});
test('Move and rename retain links. Trim, split, join, deletion and ordinary copy do not propagate to siblings.',()=>{
  for(const op of ['trim','split','delete','repeat','copy','join']){
    const {p,a,b,s,create}=setup();create({count:3});
    let r=rows(p);
    Clips.apply(r,[r.get(a)[0]],'move',{delta:3,offset:1});s.commit();assert.ok(b.clips[0].link);
    r=rows(p);Clips.apply(r,[r.get(b)[0]],'rename',{name:'New'});s.commit();
    assert.ok(b.clips[0].link);assert.equal(b.clips[0].name,'New');
    const protectedCopy=JSON.stringify(b.notes),prior=JSON.stringify(p);
    r=rows(p);const u=r.get(a)[op==='repeat'?2:0];
    Clips.apply(r,op==='join'?r.get(a).slice(0,2):[u],op,{start:4.5,end:7,at:6,delta:12});s.commit();
    assert.equal(JSON.stringify(b.notes),protectedCopy,op);
    if(op==='copy'||op==='repeat')assert.equal(a.clips.at(-1).link,undefined);
    if(['trim','split','join'].includes(op))assert.equal(a.clips[0].link,undefined);
    s.history();assert.equal(JSON.stringify(s.p),prior);
  }
});
test('A simultaneous conflicting edit retains all changes and only disconnects the divergent copies',()=>{
  const {a,s,create,messages}=setup();create({count:3});
  noteAt(a,.25).velocity=37;noteAt(a,4.25).velocity=89;s.commit();
  assert.equal(noteAt(a,.25).velocity,37);assert.equal(noteAt(a,4.25).velocity,89);
  assert.equal(noteAt(a,8.25).velocity,87);assert.ok(a.clips.slice(0,2).every(m=>!m.link));
  assert.ok(a.clips.slice(2).every(m=>m.link));assert.equal(messages.length,1);
  noteAt(a,8.25).velocity=100;s.commit();assert.equal(noteAt(a,12.25).velocity,100);
  assert.equal(noteAt(a,.25).velocity,37);
});
test('Recording is isolated across live edits and on stop. An untouched pass stays linked.',()=>{
  const {a,s,create}=setup();create({count:2});
  s.recording=true;s.commit('mix');s.stop(false);
  assert.ok(a.clips.every(m=>m.link));
  s.recording=true;
  a.notes.push(note(72,5));s.commit('mix');
  assert.equal(a.notes.length,7);assert.ok(a.clips.every(m=>m.link));
  s.stop(false);
  assert.equal(a.notes.length,7);assert.equal(a.clips[1].link,undefined);
  assert.ok(a.clips[0].link && a.clips[2].link);
});
test('Batch collision, invalid destination, count and dangling pedals leave the entire source unchanged',()=>{
  const {p,a,b,create}=setup();
  const raw=JSON.stringify(p);
  for(const opt of [{to:0},{to:-1},{offset:2},{offset:-1},{count:65},{offset:1,to:4,count:3},{to:1e7-4}])
    assert.throws(()=>create(opt));
  assert.equal(JSON.stringify(p),raw);
  a.events.push(cc(3,127,64));const before=JSON.stringify(p);
  assert.throws(()=>create(),/踏板/);assert.equal(JSON.stringify(p),before);
  a.events.push(cc(4,0,64));create();
  assert.deepEqual(a.events.filter(e=>e.number===64).map(e=>e.beat),[3,4,7,8]);
  assert.deepEqual(times(b),[12]);
});
test('Malformed old or unrelated projects keep their own flat notes and controls, even with a forged link',()=>{
  const {p,a,b}=setup();a.clips=[{name:'A',start:0,end:4,link:'same'}];b.clips=[{name:'B',start:12,end:16,link:'same'}];
  const read=Project.parse(p);
  assert.equal(read.tracks[0].notes[0].midiNote,60);assert.equal(read.tracks[1].notes[0].midiNote,48);
  assert.ok(read.tracks.every(t=>!t.clips[0].link));
  a.clips[0].link='invalid/';delete b.clips[0].link;
  const before=JSON.stringify(p),old=Project.parse(p);assert.equal(JSON.stringify(p),before);assert.ok(!old.tracks[0].clips[0].link);
  for(const t of old.tracks)assert.ok(!t.clips.some(m=>Object.hasOwn(m,'link')));
});
test('Time edits and marker-merges detach touched windows without copying the edit into unrelated material',()=>{
  const {p,a,s,create}=setup();create({count:3});
  assert.equal(Links.beforeTimeEdit(p,0),0);
  assert.equal(Links.beforeTimeEdit(p,5),1);
  assert.ok(!a.clips[1].link);assert.ok(a.clips[2].link);
  const prior=noteAt(a,12.25);
  Sections.transfer(p,a,a.clips[0],{to:8});s.commit();
  assert.equal(noteAt(a,12.25),prior);assert.ok(!a.clips.find(c=>c.start===8).link);
});
test('Time insertion inside a held note unlinks only the crossed source. A whole-window translation keeps matching copies.',()=>{
  const {p,a,s,create}=setup();create({count:3});
  assert.equal(Links.beforeTimeEdit(p,4),1);
  assert.equal(a.clips[0].link,undefined);
  assert.ok(a.clips.slice(1).every(c=>c.link));
  const id=a.clips[1].link;
  for(const m of a.clips)if(m.start>=4){m.start+=4;m.end+=4;}
  for(const n of a.notes){if(n.startTime>=4)n.startTime+=4;if(n.endTime>4)n.endTime+=4;}
  for(const e of a.events)if(e.beat>=4)e.beat+=4;
  s.commit('',false,'time');
  assert.equal(noteAt(a,2).endTime,8.5);assert.equal(noteAt(a,10).endTime,12.5);
  assert.ok(a.clips.slice(1).every(c=>c.link===id));
  s.history();assert.ok(s.current.clips.every(c=>c.link===id));
});
test('Importing a project copy gets fresh group identities. Untrusted colliding IDs cannot rewrite an existing group.',()=>{
  const {p,a,s,create}=setup();create();
  const foreign=structuredClone(a);foreign.notes[0].velocity=1;
  const originalId=a.clips[0].link,original=JSON.stringify(a);
  p.tracks.push(foreign);s.commit();
  assert.equal(JSON.stringify(a),original);assert.equal(foreign.notes[0].velocity,1);
  assert.ok(!foreign.clips[0].link);
  const copy=structuredClone(a);
  Links.rekey([copy],p.tracks);p.tracks.push(copy);s.commit();
  assert.notEqual(copy.clips[0].link,originalId);assert.equal(copy.clips[0].link,copy.clips[1].link);
  copy.notes[0].midiNote=23;s.commit();
  assert.equal(JSON.stringify(a),original);assert.equal(noteAt(copy,4.25).midiNote,23);
});
test('Live simulated note input and CC during overdub detach just the recorded member, with one-step undo',()=>{
  const {p,a,s,create}=setup();create({count:2});
  const font={index:new Map([['0:0',{}],['0:33',{}]]),match:()=>[{}]};
  const ctx={currentTime:0};
  s.audio={font,bankFor:()=>font,ctx,start(){},silence(){},tick(){},play(){return ()=>{};}};
  const before=JSON.stringify(p);
  s.seek(4);s.start(true);
  try{
    ctx.currentTime=.1;s.noteOn('input',77,96);s.control(a,{type:'cc',number:1,value:55});
    assert.equal(a.notes.filter(n=>n.midiNote===77).length,1);
    assert.ok(a.clips.every(c=>c.link));
    ctx.currentTime=.25;s.noteOff('input',33);
  }finally{s.stop(false);}
  assert.equal(a.notes.filter(n=>n.midiNote===77).length,1);
  assert.equal(a.events.filter(e=>e.number===1).length,1);
  assert.equal(a.clips[1].link,undefined);assert.ok(a.clips[0].link && a.clips[2].link);
  s.history();assert.equal(JSON.stringify(s.p),before);
});
test('Pedal endpoints and MIDI tie order are translated without sharing nested note arrays',()=>{
  const {a,s,create}=setup();
  a.notes[0].onOrder=[.25,3];a.notes[0].offOrder=[1,4];a.events[0].midiOrder=[1,5];
  a.events.push(cc(1.5,127,64),cc(4,0,64));
  create({count:2});
  const copy=noteAt(a,4.25);assert.deepEqual(copy.onOrder,[4.25,3]);assert.deepEqual(copy.offOrder,[5,4]);
  assert.deepEqual(a.events.find(e=>e.beat===5).midiOrder,[5,5]);
  assert.notEqual(copy.onOrder,a.notes[0].onOrder);
  a.events.find(e=>e.beat===5.5).value=115;s.commit();
  assert.deepEqual(a.events.filter(e=>e.number===64).map(e=>e.value),[115,0,115,0,115,0]);
  assert.ok(a.clips.every(m=>m.link));
});
