'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events;
const X=require('../js/expression'),U=require('../js/midi2'),M=global.Midi=require('../js/midi');
const C=require('../js/curve-tools'),R=require('../js/midi-region');
const Port=require('../js/devices'),Session=require('../js/session'),Extra=require('../js/smf-extra');

const note=(midiNote=60,startTime=0,endTime=1)=>({midiNote,startTime,endTime,velocity:80});
const cc=(beat,number,value,others={})=>({beat,type:'cc',number,value,...others});
const param=(beat,value,index=2,status=2,bank=0)=>({beat,status,index,bank,value});
const expr=()=>({range:12,points:[{type:'bend',at:.25,value:0x90000000},{type:'bend',at:.75,value:0x60000000}]});
const tagged=(...args)=>({...note(...args),expression:expr()});
const song=(...notes)=>{const p=P.create();p.tracks[0].notes=notes;return p;};
const notes=p=>p.tracks.flatMap(t=>t.notes);
const events=p=>p.tracks.flatMap(t=>t.events).sort(E.compare);
const clip=p=>U.read(U.write(p)).project;
const standard=p=>M.read(M.write(p).buffer).project;
const mock=p=>({p,automation:E.compile(p),owners:new Map(p.tracks.flatMap(t=>t.notes.map(n=>[n,t])))});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
const zone=()=>{
  const p=song();
  p.tracks=[0,1,2].map((channel,index)=>P.track('0:0',index,{channel,mpe:{manager:0,count:2},
    events:channel?[]:[cc(.5,11,90)],notes:channel?[tagged(60+index)]:[]}));
  return p;
};
test('UMP default pedal and note-off order matches SMF, explicit wire anchors win',()=>{
  for(const pedal of [64,66]){
    const p=song(note());
    p.tracks[0].events=[cc(1,pedal,127),cc(2,pedal,0)];
    E.compile(p);
    near(notes(p)[0].endTime,2);
    near(notes(clip(p))[0].endTime,2);
    near(notes(standard(p))[0].endTime,2);
    p.tracks[0].notes=[{...note(),offOrder:[1,1]}];
    p.tracks[0].events[0].midiOrder=[1,2];
    near(notes(clip(p))[0].endTime,1);
  }
});
test('UMP revised per-note range replaces only the outgoing same-tick RPN 7',()=>{
  const p=clip(song(tagged()));
  notes(p)[0].expression.range=2;
  const before=JSON.stringify(p),result=clip(p);
  assert.equal(notes(result)[0].expression.range,2);
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual(result.tracks[0].umpControls.filter(c=>c.index===7).map(c=>c.value),[2*2**25]);
  const q=clip(result);
  assert.equal(notes(q)[0].expression.range,2);
  assert.equal(q.tracks[0].umpControls.length,1);
});
test('UMP range placed after an onset remains scoped to later notes',()=>{
  const packets=[
    U.voice(0,2,0,7,12*2**25),U.voice(0,6,60,0,0x87000000),U.voice(0,9,60,0,0x80000000),
    U.voice(0,2,0,7,7*2**25),U.voice(0,8,60,0,0),U.voice(0,6,61,0,0x92000000),
    U.voice(0,9,61,0,0x84000000),U.voice(0,8,61,0,0)
  ].map((words,i)=>({beat:[0,0,0,0,1,1,1,2][i],order:i+1,words}));
  const p=U.read(U.pack({ppq:480,packets})).project;
  assert.deepEqual(notes(p).map(n=>n.expression.range),[12,7]);
  assert.deepEqual(notes(clip(p)).map(n=>n.expression.range),[12,7]);
  notes(p)[0].expression.range=5;
  assert.deepEqual(notes(clip(p)).map(n=>n.expression.range),[5,7]);
});
test('Region selection, merge preview, source rows and program override distinguish UMP groups',()=>{
  const p=song(),a=P.track('0:0',0,{channel:3,midiGroup:0,midiSource:1,events:[cc(.5,7,100)],notes:[note(60)]});
  const b=P.track('0:0',1,{channel:3,midiGroup:2,midiSource:1,events:[cc(.5,7,11)],notes:[note(62)]});
  p.tracks=[a,b];
  assert.equal(R.sourceRows(p).length,2);
  assert.deepEqual(events(R.scope(p,'current',{current:a})).map(e=>e.value),[100]);
  assert.deepEqual(events(R.cut(p,{start:.25,end:.9,tracks:[b]})).filter(e=>e.number===7).map(e=>e.value),[11]);
  const dest=song();
  dest.tracks[0].channel=3;
  const plan=R.plan(dest,p),preview=R.plan(dest,p,{preview:true});
  assert.notEqual(plan.tracks[0].channel,3);
  assert.equal(plan.tracks[1].channel,3);
  assert.deepEqual(plan.tracks.map(t=>t.channel),preview.tracks.map(t=>t.channel));
  const s=new Session({silence(){}},()=>{},()=>{},p);
  s.overrideProgram(a);
  assert.equal(a.channel,3);
  assert.deepEqual(b.events,[cc(.5,7,11)]);
});
test('Moving and pasting ordered high-resolution curve ties retains low bits until an actual edit',()=>{
  const p=song(note()),t=p.tracks[0];
  t.events=[cc(.5,7,100,{midi2:0xc9864321,midiOrder:[.5,4]}),cc(.5,7,100,{midi2:0xc8109876,midiOrder:[.5,5]})];
  const s=mock(p),points=C.points(s,t,['cc:7']).get('cc:7'),saved=C.copy(points);
  C.write(s,t,points,C.transform(points,{time:.25}));
  C.write(s,t,[],C.paste(saved,1,480));
  assert.deepEqual(t.events.map(e=>[e.midi2,e.midiOrder]),[
    [0xc9864321,[.75,4]],[0xc8109876,[.75,5]],[0xc9864321,[1,4]],[0xc8109876,[1,5]]
  ]);
  assert.deepEqual(events(clip(p)).filter(e=>e.number===7).map(e=>e.midi2),t.events.map(e=>e.midi2));
  const a=C.points(mock(p),t,['cc:7']).get('cc:7')[0];
  C.write(mock(p),t,[a],[{...a,value:101}]);
  assert.equal(t.events[0].midi2,undefined);assert.equal(t.events[1].midi2,0xc8109876);
  assert.equal(events(clip(p)).find(e=>e.number===7).midi2,X.up(101));
});
test('Velocity clipboard keeps the 16-bit source and the target attribute and release',()=>{
  const a={...note(),midi2:{velocity:0xa1fe}},b={...note(61,1,2),midi2:{velocity:0xa00b,release:27,attributeType:3,attribute:31233}};
  const p=song(a,b),t=p.tracks[0],s=mock(p);
  const row=C.points(s,t,['velocity']).get('velocity');
  C.write(s,t,[],C.paste(C.copy([row[0]]),1,p.ppq,row));
  assert.deepEqual(b.midi2,{velocity:0xa1fe,release:27,attributeType:3,attribute:31233});
  assert.equal(notes(clip(p))[1].midi2.velocity,0xa1fe);
  C.write(s,t,[],[{...row[1],value:90}]);
  assert.equal(b.midi2.velocity,undefined);assert.equal(b.midi2.release,27);
});

test('Slicing retains absolute expression times, pre-roll precision and only relevant UMP controls',()=>{
  const n=tagged(60,0,4),p=song(n),t=p.tracks[0];
  n.expression.points[1].midiOrder=[3,81];
  n.expression.points.push({at:.875,type:'pressure',value:5});
  t.umpControls=[param(.3,5),param(.4,7,2,4),param(.5,8),param(.6,11,2,4),param(.7,18,2,3),
    {...param(1.75,0x80000011),midiOrder:[1.75,51]},param(3.5,99),param(3.9,116)];
  t.events=[cc(.5,7,100,{midi2:0xc9864321}),{type:'pressure',value:0,beat:.7,midi2:17}];
  p.ppq=32767;p.midi2={ppq:60000,extra:[]};
  const before=JSON.stringify(p);
  const q=R.cut(p,{start:1.5,end:3.5}),out=notes(q)[0];
  assert.deepEqual(out.expression.points.map(x=>X.time(out,x)),[0,1.5]);
  assert.deepEqual(out.expression.points[1].midiOrder,[1.5,81]);
  assert.deepEqual(q.tracks[0].umpControls.map(e=>[e.beat,e.value]),[[0,8],[0,11],[0,18],[.25,0x80000011]]);
  assert.deepEqual(q.tracks[0].umpControls.at(-1).midiOrder,[.25,51]);
  assert.equal(events(q).find(e=>e.number===7).midi2,0xc9864321);
  assert.equal(events(q).find(e=>e.type==='pressure').midi2,17);
  assert.equal(U.unpack(U.write(q)).ppq,60000);
  assert.equal(JSON.stringify(p),before);
  const body=notes(clip(q))[0];
  assert.deepEqual(body.expression.points.filter(x=>x.type==='bend').map(x=>X.time(body,x)),[0,1.5]);
});
test('Merging seconds through a tempo boundary remaps nested expression and parameter anchors',()=>{
  const n=tagged(61,0,4),src=song(n),dest=song();
  src.bpm=90;src.tempos=[{beat:1,bpm:60}];
  dest.bpm=72;dest.tempos=[{beat:2,bpm:200}];
  n.expression.points[1].midiOrder=[3,10];
  src.tracks[0].umpControls=[{...param(3,8),midiOrder:[3,9]}];
  const plan=R.plan(dest,src,{at:.5,timing:'seconds'}),out=plan.tracks[0].notes[0],t=plan.tracks[0];
  const a=P.clock(src),b=P.clock(dest);
  for(const [i,x] of out.expression.points.entries())near(b.seconds(X.time(out,x))-b.seconds(.5),a.seconds(i?3:1));
  const x=out.expression.points[1];
  assert.equal(E.orderAt(x.midiOrder,X.time(out,x)),10);
  near(t.umpControls[0].beat,X.time(out,x));
  assert.equal(E.orderAt(t.umpControls[0].midiOrder,t.umpControls[0].beat),9);
});
test('Member lane hears the manager but follows only owned controls, never synthetic RPN data',()=>{
  const p=zone(),[manager,member]=p.tracks;
  member.events=[cc(.25,74,78)];
  member.umpControls=[param(.2,3*2**25,0)];
  const s=mock(p),lane=s.automation.lanes.get(member);
  assert.equal(lane.at(.7).cc[11],90);assert.equal(lane.at(.7).range,3);
  assert.equal(lane.events.length,1);assert.equal(lane.parameters.length,1);
  assert.equal(lane.playbackEvents.length,8);
  const n=member.notes[0],before={...n};
  n.startTime++;n.endTime++;
  assert.deepEqual(C.follow(s,[[n,before,member]]),{moved:1,skipped:1});
  assert.equal(member.events[0].beat,1.25);assert.equal(manager.events[0].beat,.5);
  assert.equal(member.umpControls[0].beat,.2);
  assert.equal(C.points(s,member,['cc:11']).get('cc:11').length,0);
});
test('A separate solo voice chases manager and native parameter state without claiming its zone',()=>{
  const p=zone(),[manager,member]=p.tracks;
  manager.events=[cc(.1,11,90,{midi2:0xb40000ff})];
  member.notes=[tagged(64,.5,1.5)];
  member.umpControls=[param(.05,6),param(.4,9),param(.75,17),param(2,98)];
  const solo=C.separate(mock(p),member.notes[0],M,'solo');
  assert.equal(solo.mpe,undefined);assert.equal(solo.channel,3);
  assert.equal(solo.events.find(e=>e.number===11).midi2,0xb40000ff);
  assert.deepEqual(solo.umpControls.map(e=>[e.beat,e.value]),[[.5,9],[.75,17]]);
  solo.umpControls[0].value=99;
  assert.equal(member.umpControls[1].value,9);
});
test('MPE ZIP skips manager-only stems and conserves common controls in solo or remapped parts',()=>{
  const p=standard(song(tagged()));
  const manager=p.tracks.find(t=>t.channel===t.mpe?.manager);
  manager.events.push(cc(.5,11,88));
  const member=p.tracks.find(t=>t.notes.length);
  const stems=R.exportParts(p);
  assert.equal(stems.length,1);assert.equal(stems[0].source,member);
  assert.equal(notes(standard(stems[0].project)).length,1);
  assert.ok(events(stems[0].project).some(e=>e.number===11&&e.value===88));
  member.solo=true;manager.mute=true;
  const audible=M.exchange(p,{audible:true}).project;
  assert.ok(events(audible).some(e=>e.number===11&&e.value===88));
  const dest=song(note(65));dest.tracks[0].channel=manager.channel;
  const merged=R.plan(dest,p).tracks;
  assert.ok(merged.every(t=>!t.mpe));
  assert.equal(events({tracks:merged}).filter(e=>e.number===11&&e.value===88).length,1);
});
test('A scoped region never carries a different source lyric, embedded sequence or partial packet stream',()=>{
  const p=song(note()),t=p.tracks[0];t.midiSource=1;
  p.tracks.push(P.track('0:0',1,{midiSource:2,notes:[note(62)]}));
  p.smf={division:0xe728,sequence:{original:'private source'},sysex:[
    {source:1,status:240,beat:.1,order:1,data:'9w=='},{source:2,status:247,beat:.2,order:2,data:'AQ=='}]};
  p.meta=[{type:5,beat:.1,source:1,data:[65]},{type:5,beat:.2,source:2,data:[66]}];
  p.midi2={ppq:480,extra:[{beat:.2,words:[0x30010000,0],order:4}]};
  const part=R.pick(p,[t]);
  assert.deepEqual(part.meta.map(e=>e.source),[1]);
  assert.deepEqual(part.smf.sysex.map(e=>e.source),[1]);
  assert.equal(part.smf.sequence,undefined);assert.deepEqual(part.midi2.extra,[]);
  const q=R.cut(p,{tracks:[t],start:0,end:.8});
  assert.deepEqual(q.smf,{division:0xe728});
  assert.deepEqual(q.meta.map(e=>e.source),[1]);
  assert.deepEqual(q.midi2.extra,[]);
  assert.ok(M.exchange(q).warnings.some(w=>w.includes('SysEx')&&w.includes('UMP')));
  assert.equal(p.smf.sequence.original,'private source');
});

test('SMPTE allocation uses physical ticks for member reuse at a short boundary',()=>{
  const p=song(tagged(60,0,.04),tagged(62,.04,.08));
  p.smf={division:0xe701};
  const timing=Extra.ticks(p,P.clock(p));
  assert.equal(timing.at(.04),1);
  assert.equal(X.render(p).count,1);
  p.tracks[0].notes=[tagged(60,0,.01),tagged(62,.01,.08)];
  assert.equal(timing.at(.01),0);assert.equal(X.render(p).count,2);
});
test('MPE reduction truncates native per-note pressure and brightness while the sampler retains detail',()=>{
  const n=tagged();
  n.expression.points=[{at:0,type:'pressure',value:0x01ffffff},{at:0,type:'cc',number:74,value:0x81ffffff}];
  const p=song(n),state=E.compile(p).lanes.get(p.tracks[0]).expression(0,1,x=>x,n).initial;
  assert.ok(state.pressure>.95);
  const reduced=X.render(p).project.tracks.find(t=>t.notes.length);
  assert.equal(reduced.events.find(e=>e.type==='pressure'&&!e.beat).value,0);
  assert.equal(reduced.events.find(e=>e.number===74&&!e.beat).value,64);
});
test('Channel-only boundary rejects malformed, concatenated, SMF escape, SysEx and raw UMP data',()=>{
  const bytes=[],port=new Port({send:d=>bytes.push([...d])});
  for(const data of [[],[0x80],[0x90,60],[-1,60,1],[0xf0,125,247],[0xf7,252],
    [0xb0,256,1],[0xb0,-1,0],[0x90,60,0,0x80,60,0],[0xc0,12,0],[0xd0,12.1],[0xb0,0,NaN],U.voice(1,9,60,0,0x80000000)]){
    port.send(data);
  }
  assert.equal(bytes.length,0);
  port.send(Uint8Array.from([0xc0,12]));port.send([0x9f,60,1]);
  assert.deepEqual(bytes,[[0xc0,12],[0x9f,60,1]]);
});
test('A refused group assignment cannot leak through live thru, even with a stale schedule',()=>{
  const bytes=[],notifications=[],port=new Port({send:d=>bytes.push(d)},e=>notifications.push(e));
  const p=song(note()),t=p.tracks[0];t.channel=0;
  const u=P.track('0:0',1,{channel:0,midiGroup:2,notes:[note(65)]});
  p.tracks.push(u);port.thru=true;
  port.prepare({p,audible:()=>true});
  port.liveOn('k',t,60,90,t.patch);port.seek(0,1);port.schedule(2,0,P.clock(p),0);
  assert.equal(notifications.length,1);assert.equal(bytes.length,0);
  port.stop();port.prepare({p,audible:x=>x===t});port.seek(0,1);
  port.liveOn('foreign',u,65,90,u.patch);
  assert.equal(bytes.length,0);
  port.stop();port.schedule(2,0,P.clock(p),0);
  assert.equal(bytes.length,0);
});
test('Seek and stop clear only touched expressive controls, including parameter sensitivity and poly pressure',()=>{
  const bytes=[],port=new Port({send:(d,t)=>bytes.push({d,t})});
  for(const e of E.rangeEvents(0,48))port.send(E.bytes(e,3));
  for(const d of [[211,88],[163,60,90],[179,11,50],[179,74,80],[147,60,80],[148,61,80]])port.send(d);
  bytes.length=0;
  port.reset(500);
  assert.ok(bytes.every(e=>e.t===500));
  bytes.length=0;port.stop();
  const seen=d=>bytes.some(x=>x.d.join()===d.join());
  for(const d of [[211,0],[163,60,0],[179,11,127],[179,74,64],[179,6,2],[179,101,127],[179,100,127],[180,123,0]])assert.ok(seen(d),d.join());
  assert.ok(!seen([180,11,127])&&!seen([180,6,2])&&!seen([179,121,0]));
  assert.ok(bytes.every(e=>e.t===undefined));
});
test('A transient send failure cancels queued messages and still attempts an immediate release',()=>{
  const result=[],warnings=[];let failed=false,cleared=0;
  const port=new Port({clear(){cleared++;},send(d){
    if(d[0]===0x80&&!failed){failed=true;throw Error('paused');}
    result.push(d);
  }},e=>warnings.push(e));
  port.send([0x90,60,80]);
  port.send([0x80,60,0]);
  port.send([0x90,60,80]);
  assert.equal(cleared,1);assert.equal(warnings.length,1);
  assert.ok(result.some(d=>d.join()==='176,123,0'));
  assert.equal(result.filter(d=>d[0]===0x90).length,1);
});

test('Global bar edits move normalized points once, chase spliced state and retain an anchored release',()=>{
  const n={...tagged(60,0,12),offOrder:[12,88]};
  n.expression.points=[1,5,6,7,8,10].map(t=>({type:t===6?'pressure':'bend',value:t*100,at:t/12,midiOrder:[t,20+t]}));
  const original=JSON.stringify(n);
  const del={insert:false,start:4,end:8,move:b=>b<4?b:Math.max(4,b-4)};
  const ins={insert:true,start:4,end:8,move:b=>b<4?b:b+4};
  const shape=n=>n.expression.points.map(x=>[X.time(n,x),x.value]);
  const cut=R.timeNote(n,del);
  assert.equal(cut.endTime,8);assert.deepEqual(cut.offOrder,[8,88]);
  assert.deepEqual(shape(cut),[[1,100],[4,600],[4,800],[6,1000]]);
  assert.equal(cut.expression.points[1].midiOrder,undefined);
  assert.deepEqual(cut.expression.points[2].midiOrder,[4,28]);
  const clipped=R.timeNote(n,ins);
  assert.equal(clipped.endTime,4);
  assert.deepEqual(shape(clipped),[[1,100]]);
  const held=R.timeNote(n,{...ins,hold:true});
  assert.equal(held.endTime,16);
  assert.deepEqual(shape(held),[[1,100],[9,500],[10,600],[11,700],[12,800],[14,1000]]);
  assert.deepEqual(held.expression.points[1].midiOrder,[9,25]);
  assert.equal(JSON.stringify(n),original);
});
test('Global UMP parameter splices retain independent relative operations and shift tie positions',()=>{
  const events=[param(1,10),param(4,20),param(5,30,2,4),param(6,40),param(7,50,2,4),param(9,60)];
  for(const e of events)e.midiOrder=[e.beat,e.beat+10];
  const d={insert:false,start:4,end:8,move:b=>b<4?b:Math.max(4,b-4)};
  const cut=R.timeParameters(events,d);
  assert.deepEqual(cut.map(e=>[e.beat,e.value]),[[1,10],[4,40],[4,50],[5,60]]);
  assert.deepEqual(cut.at(-1).midiOrder,[5,19]);
  const inserted=R.timeParameters(events,{insert:true,move:b=>b<4?b:b+4});
  assert.deepEqual(inserted[1].midiOrder,[8,14]);
  assert.deepEqual(events[1].midiOrder,[4,14]);
});

test('Default-group parameter data survives project parse and still rejects malformed values',()=>{
  const p=song(note());
  p.tracks[0].umpControls=[param(.5,0xdeadbeef)];
  assert.deepEqual(P.parse(p).tracks[0].umpControls,p.tracks[0].umpControls);
  p.tracks[0].umpControls[0].value=-1;
  assert.throws(()=>P.parse(p));
});
test('Undo-rebuilt tracks receive independent note clipboards only in their original UMP group',()=>{
  const n={...tagged(),midi2:{velocity:0xa001}},p=song();
  p.tracks=[0,2].map((midiGroup,i)=>P.track('0:0',i,{midiGroup,channel:4,notes:i?[n]:[]}));
  const s=new Session({silence(){}},()=>{},()=>{},p);
  s.selected.add(n);s.copy();
  n.expression.points[0].value=100;
  s.p.tracks=structuredClone(s.p.tracks).reverse();s.refresh();s.paste(2);
  const t=s.p.tracks[0];
  assert.equal(t.midiGroup,2);assert.equal(t.notes.length,2);
  assert.equal(t.notes[1].expression.points[0].value,0x90000000);
  t.notes[1].expression.points[0].value=70;
  t.notes[1].midi2.velocity=1;
  s.paste(3);
  assert.equal(t.notes[2].expression.points[0].value,0x90000000);
  assert.equal(t.notes[2].midi2.velocity,0xa001);
});
test('Program packing leaves the first attack ahead of a later same-tick PC',()=>{
  const n={...note(),onOrder:[0,2]},p=song(n),t=p.tracks[0];
  t.events=[cc(0,0,0,{midiOrder:[0,1]}),cc(0,32,0,{midiOrder:[0,1]}),{type:'program',value:50,beat:0,midiOrder:[0,3]}];
  const q=clip(p),a=q.tracks[0],lane=E.compile(q).lanes.get(a);
  assert.equal(a.patch,'0:0');assert.equal(lane.at(0,a.notes[0].onOrder).program,null);
  assert.equal(lane.at(.1).program,50);
});
test('Cut pre-roll orders parameters before the attack and bounds maximum-width wire orders',()=>{
  const n={...tagged(64,1,3),onOrder:[1,0xffffffff]},p=song(n),t=p.tracks[0];
  t.umpControls=[param(.3,12*2**25,7)];
  t.events=[cc(.5,7,95),cc(1,11,116,{midiOrder:[1,0xfffffffe]})];
  const q=R.cut(p,{start:1,end:3});
  assert.doesNotThrow(()=>P.parse(q));
  assert.ok(q.tracks[0].umpControls[0].midiOrder[1]<notes(q)[0].onOrder[1]);
  assert.ok(events(q).find(e=>e.number===11).midiOrder[1]<notes(q)[0].onOrder[1]);
  assert.equal(notes(clip(q))[0].expression.range,12);
});

test('Same-tick pressure stays on its original side of Note On through UMP and SMF',()=>{
  const n={...note(),onOrder:[0,8],expression:{range:12,points:[
    {type:'pressure',at:0,value:X.up(41),midiOrder:[0,7]},
    {type:'pressure',at:0,value:X.up(92),midiOrder:[0,9]}
  ]}};
  const p=song(n);
  p.tracks[0].events=[{type:'poly',number:61,beat:0,value:23,midi2:0x2e00aaff}];
  assert.equal(events(clip(p)).find(e=>e.type==='poly').midi2,0x2e00aaff);
  for(const result of [p,standard(p),clip(p),standard(clip(p)),clip(standard(p))]){
    const track=result.tracks.find(t=>t.notes.length),a=track.notes[0];
    const envelope=E.compile(result).lanes.get(track).expression(0,1,x=>x,a,true);
    assert.equal(envelope.initial.pressure,41);
    assert.ok(envelope.changes.some(c=>c.offset===0&&c.event.type==='pressure'&&c.event.value===92));
  }
});
test('An intervening reset cannot revive a prior MPE member bend or pressure',()=>{
  const p=song();
  p.tracks=[P.track('0:0',0,{channel:0,events:X.configuration(0,2)}),
    P.track('0:0',1,{channel:1,notes:[note(),note(62,1,2)],events:[
      {type:'bend',beat:.25,value:1200},{type:'pressure',beat:.4,value:85},cc(.75,74,88),cc(.9,121,0)]})];
  assert.equal(X.restore(p),2);
  const member=p.tracks.find(t=>t.notes.length),lane=E.compile(p).lanes.get(member);
  const envelope=lane.expression(1,2,x=>x,member.notes[1],true);
  assert.equal(envelope.initial.noteCents,0);
  assert.equal(envelope.initial.pressure,0);
  assert.equal(envelope.initial.cc[74],64);
});
