'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const Session=require('../js/session'),R=require('../js/midi-region'),Clips=require('../js/clips');
const note=(midiNote,startTime=0,len=1,velocity=87)=>({midiNote,startTime,endTime:startTime+len,velocity});
const cc=(beat,number,value)=>({beat,type:'cc',number,value});
const program=(beat,value)=>({beat,type:'program',value});
const bend=(beat,value)=>({beat,type:'bend',value});
const read=(p,fmt=1)=>M.read(M.write(p,fmt).buffer).project;
const lane=(p,t=p.tracks[0])=>E.compile(p,false).lanes.get(t);
const song=(...tracks)=>({...P.create(),tracks});
const same=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,a+' ≠ '+b);
const session=p=>new Session({silence(){}},()=>{},()=>{},p);

test('v2.21 · Merge selected tracks, borrow the omitted channel owner, avoid collisions and undo once',()=>{
  const base=P.track('0:4',0,{midiSource:1,channel:2,notes:[note(74)],events:[bend(.25,501)]}),p=song(base);
  const ctrl=P.track('0:0',0,{midiSource:1,channel:2,events:[program(0,25),bend(.5,1500),cc(.5,1,31)]});
  const a=P.track('0:25',1,{midiSource:2,channel:2,notes:[note(62,.5)]});
  const b=P.track('0:25',2,{midiSource:3,channel:2,notes:[note(65,1)]});
  const src=song(ctrl,a,b),s=session(p),prior=s.snapshot().data,raw=JSON.stringify(src);
  s.selected.add(base.notes[0]);
  const part=R.plan(p,src,{tracks:[a,b],at:3});
  assert.equal(part.borrowed,1);assert.equal(part.renumbered.length,1);
  assert.equal(JSON.stringify(src),raw);assert.equal(s.snapshot().data,prior);
  assert.equal(part.tracks[0].events.length,3);assert.equal(part.tracks[1].events.length,0);
  assert.notEqual(part.tracks[0].channel,2);assert.equal(part.tracks[0].channel,part.tracks[1].channel);
  assert.equal(new Set([base,...part.tracks].map(t=>t.midiSource)).size,3);
  R.apply(s,part);
  assert.equal(s.active,1);assert.equal(s.current.patch,'0:25');assert.equal(s.current.notes[0].startTime,3.5);
  assert.equal(lane(p,base).at(4).bend,501);assert.equal(lane(p,p.tracks[2]).at(4).bend,1500);
  assert.equal(s.selected.size,0);assert.equal(s.undoList.length,1);
  const saved=read(p);
  assert.equal(saved.tracks.reduce((a,t)=>a+t.notes.length,0),3);
  s.history();assert.equal(s.snapshot().data,prior);assert.equal(s.active,0);
  s.history(true);assert.equal(s.p.tracks.length,3);
});

test('v2.21 · Absolute time crosses two tempo maps, including order anchors and pedal key-up',()=>{
  const p=P.create();p.bpm=100;p.tempos=[{beat:1,bpm:120},{beat:5,bpm:90}];
  const src=P.create();src.bpm=70;src.tempos=[{beat:2,bpm:160},{beat:3,bpm:90}];
  const t=src.tracks[0];t.notes=[{...note(60,1,3),tail:.5,onOrder:[1,3],offOrder:[3.5,5]}];
  t.events=[{...cc(1,64,127),midiOrder:[1,2]},cc(4,64,0),bend(4.25,-1000)];t.midiEnd=5;
  const part=R.plan(p,src,{at:.75,timing:'seconds'}),r=part.tracks[0],n=r.notes[0];
  const to=P.clock(p),from=P.clock(src),origin=to.seconds(.75);
  for(const [a,b] of [[n.startTime,1],[n.endTime,4],[E.keyUp(n),3.5],[r.events[2].beat,4.25],[r.midiEnd,5],[part.end,5]])
    same(to.seconds(a)-origin,from.seconds(b));
  assert.equal(E.orderAt(n.onOrder,n.startTime),3);assert.equal(E.orderAt(n.offOrder,E.keyUp(n)),5);
  assert.equal(E.orderAt(r.events[0].midiOrder,r.events[0].beat),2);
  assert.equal(part.tempoPatch,null);
});

test('v2.21 · Beat position, bar indexing and explicitly scoped source tempo adoption',()=>{
  const p=P.create();p.tracks[0].notes=[note(62,0,20)];
  p.tempos=[{beat:1,bpm:105},{beat:6,bpm:128},{beat:14,bpm:91}];
  p.meters=[{beat:4,beatsPerMeasure:5,denominator:8}];
  const src=P.create();src.bpm=78;src.tempos=[{beat:1,bpm:97}];src.tracks[0].notes=[note(69,0,6)];
  assert.equal(R.bars(p,4),9);assert.equal(R.bars(p,1),0);
  const alt=R.plan(p,src,{at:4,tempo:true});
  assert.deepEqual(alt.tempoPatch.tempos,[{beat:1,bpm:105},{beat:4,bpm:78},{beat:5,bpm:97},{beat:10,bpm:128},{beat:14,bpm:91}]);
  assert.equal(R.plan(p,src,{at:0,tempo:true}).tempoPatch.bpm,78);
  const untouched=JSON.stringify(p.tracks[0]),s=session(p);
  R.apply(s,alt);
  assert.equal(JSON.stringify(p.tracks[0]),untouched);
  same(P.clock(p).seconds(10)-P.clock(p).seconds(4),P.clock(src).seconds(6));
  s.history();assert.equal(s.p.tempos.length,3);assert.equal(s.p.bpm,120);
  assert.throws(()=>R.plan(p,src,{tracks:[]}));
});

test('v2.21 · Different drum kits and private overflow lanes cannot take over existing controllers',()=>{
  const d=P.track('128:0',0,{channel:9,notes:[note(38)]}),p=song(d);
  const src=song(P.track('128:8',1,{channel:9,notes:[note(36)],events:[program(0,8),cc(0,7,92)]}));
  const plan=R.plan(p,src),s=session(p);
  assert.equal(plan.isolated.length,1);assert.equal(plan.tracks[0].channel,null);
  R.apply(s,plan);assert.equal(lane(p,d).at(1).program,null);
  assert.equal(lane(p,p.tracks[1]).at(1).program,8);
  const saved=P.parse(JSON.parse(P.json(p)));assert.equal(saved.tracks[1].independentDrum,true);
  assert.throws(()=>M.write(saved),/10/);
  const files=R.exportParts(saved);
  assert.equal(files.length,2);
  for(const [i,row] of files.entries())assert.equal(read(row.project).tracks[0].patch,saved.tracks[i].patch);
  const full=song(...Array.from({length:16},(_,channel)=>P.track('0:0',channel,{channel,notes:[note(60)]})));
  const fresh=song(P.track('0:45',0,{channel:4,events:[bend(0,501)],notes:[note(69)]}));
  const overflow=R.plan(full,fresh);assert.equal(overflow.tracks[0].channel,null);
  assert.equal(overflow.isolated.length,1);assert.equal(overflow.tracks[0].events[0].value,501);
});

test('v2.21 · Cut chases program, pending bank, expression, pitch range, tuning, NRPN, poly and channel pressure',()=>{
  const ctrl=P.track('133:26',0,{channel:3,events:[
    cc(0,0,1),cc(0,32,5),program(0,26),cc(.1,11,89),cc(.2,7,81),cc(.25,10,42),
    ...E.rangeEvents(.3,12.25),cc(.4,101,0),cc(.4,100,1),cc(.4,6,66),cc(.4,38,3),
    cc(.5,101,0),cc(.5,100,2),cc(.5,6,62),cc(.6,99,3),cc(.6,98,20),cc(.6,6,69),
    bend(.75,3005),{type:'poly',number:65,value:55,beat:.9},{type:'pressure',value:64,beat:1},
    cc(1.1,0,0),cc(1.1,32,8),program(1.1,45),cc(1.5,32,35),program(3,5),bend(4.5,0)
  ]});
  const t=P.track('133:26',1,{channel:3,notes:[note(62,.7,2.5),note(65,2.5,.375),note(72,3.25,.25),note(80,4)]});
  const p=song(ctrl,t),before=JSON.stringify(p);
  const q=R.cut(p,{tracks:[t],start:2,end:4});
  assert.equal(q.tracks.length,1);assert.equal(q.tracks[0].notes.length,3);
  for(const fmt of [0,1]){
    const target=read(q,fmt),a=lane(target).at(.1),b=lane(p,t).at(2);
    for(const k of ['bank','program','range','coarse','fine','bend','pressure','selector'])assert.equal(a[k],b[k],k);
    for(const k of [0,32,7,10,11,98,99])assert.equal(a.cc[k],b.cc[k],'cc'+k);
    assert.equal(a.poly[65],55);assert.equal(a.cc[6],69);
    assert.deepEqual(target.tracks.map(t=>t.patch),['133:26','8:45','35:5']);
    assert.equal(lane(target).at(1.3).program,5);
  }
  assert.equal(JSON.stringify(p),before);assert.doesNotThrow(()=>P.parse(JSON.parse(P.json(q))));
});

test('v2.21 · Cut reconstructs held damper and selective sostenuto, closes pedals and excludes the right edge',()=>{
  const t=P.track('0:0',0,{notes:[note(60,0,1),note(62,.75,.6),note(70,3,.25)],events:[cc(.5,66,127),cc(3.25,66,0)]});
  const p=song(t);E.compile(p);same(t.notes[0].endTime,3.25);
  for(const num of [66,64]){
    t.events=[cc(.5,num,127),cc(3.25,num,0)];E.compile(p);
    const part=R.cut(p,{start:1.125,end:3}),q=read(part);
    const a=q.tracks[0].notes.find(n=>n.midiNote===60),b=q.tracks[0].notes.find(n=>n.midiNote===62);
    assert.equal(q.tracks[0].notes.length,2);same(a.startTime,0);same(E.keyUp(a),1/p.ppq);
    same(a.endTime,1.875);same(b.endTime,num===66?.225:1.875);
    assert.equal(lane(q).at(1.875).cc[num],0);
  }
});

test('v2.21 · Meter, clock bytes, tempo, key and section markers chase once at a selected note boundary',()=>{
  const p=P.create();p.bpm=90;p.tempos=[{beat:2,bpm:120},{beat:7,bpm:150}];
  p.meters=[{beat:4,beatsPerMeasure:6,denominator:8,clickClocks:36,notated32:12},{beat:7,beatsPerMeasure:4,denominator:4}];
  E.setKey(p,'Dm',1);E.setKey(p,'Gm',8);
  p.sections=[{name:'In',start:3,end:6},{name:'Out',start:11,end:12}];p.markers=[{beat:7,type:7,text:'Cue'}];
  const chosen=note(66,5,4);
  p.tracks[0].notes=[chosen,note(69,6,1),note(75,9,1)];
  const q=read(R.selection(p,[chosen]));
  assert.equal(q.tracks[0].notes.length,1);
  assert.equal(q.key,'Dm');assert.equal(P.clock(q).signature(3).key,'Gm');assert.equal(q.bpm,120);
  assert.deepEqual(q.tempos,[{beat:2,bpm:150}]);assert.equal(q.clickClocks,36);assert.equal(q.notated32,12);
  assert.equal(q.beatsPerMeasure,6);assert.equal(q.denominator,8);assert.equal(q.meters[0].beat,2);
  assert.deepEqual(q.markers.map(m=>m.text),['In','Cue']);
});

test('v2.21 · Nonadjacent clips preserve gaps, isolate their notes and chase controls at each entry',()=>{
  const p=P.create(),t=p.tracks[0];
  t.notes=[note(60,0),note(66,4),note(69,8)];
  t.events=[cc(1,11,100),cc(5,11,70),cc(6,64,127),cc(11,64,0)];E.compile(p);
  const rows=Clips.row(t,P.clock(p));
  const q=read(R.clips(p,[rows[0],rows[2]]));
  assert.deepEqual(q.tracks[0].notes.map(n=>n.midiNote),[60,69]);
  assert.deepEqual(q.tracks[0].notes.map(n=>n.startTime),[0,8]);
  assert.equal(lane(q).at(7).cc[11],100);assert.equal(lane(q).at(8).cc[11],70);
  assert.equal(lane(q).at(8).cc[64],127);same(q.tracks[0].notes.at(-1).endTime,11);
});

test('v2.21 · Track ZIP members use a common duration and include the channel owner exactly once',()=>{
  const p=song(P.track('0:21',0,{channel:1,events:[program(0,21),cc(.5,11,85)]}),
    P.track('0:21',1,{channel:1,notes:[note(67)]}),P.track('0:0',2,{notes:[note(53,1,5)]}));
  const parts=R.exportParts(p);
  const t=read(parts[1].project);
  assert.equal(t.tracks[0].events.filter(e=>e.type==='program').length,1);
  assert.equal(lane(t).at(.6).cc[11],85);
  for(const part of parts)same(R.duration(read(part.project)),6);
});

test('v2.21 · Catalog projects stay unchanged through merge preview, region cut and SMF round trip',async()=>{
  const Songbook=require('../js/songbook');
  const load=name=>fs.readFileSync(path.join(__dirname,'../songs',name));
  const {rows}=Songbook.manifest(JSON.parse(load('index.json')));
  assert.ok(rows.length>=13);
  const library=Songbook.shelf(async f=>/\.json$/i.test(f)?JSON.parse(load(f)):new Uint8Array(load(f)).buffer);
  for(const row of rows){
    const {project:p}=await library.copy(row);
    const raw=JSON.stringify(p),all=read(p),end=R.duration(p),at=Math.min(row.cue||0,end*.5),until=Math.min(end,at+8);
    const merged=R.plan(P.create(),all,{at:2,timing:'seconds'});
    assert.equal(merged.notes,all.tracks.reduce((n,t)=>n+t.notes.length,0),row.id);
    assert.ok(merged.end>merged.at);
    const slice=R.cut(p,{start:at,end:until});
    for(const fmt of [0,1]){
      const back=read(slice,fmt);
      assert.ok(back.tracks.length,row.id);
      same(R.duration(back),until-at,2/p.ppq);
      const count=z=>z.tracks.reduce((n,t)=>n+t.notes.filter(n=>!n.muted&&n.velocity>0).length,0);
      assert.equal(count(back),count(slice),row.id+' '+fmt);
    }
    assert.equal(JSON.stringify(p),raw,row.id);
  }
});

test('v2.21 · Simultaneous resumed voices keep earlier programs across shared type-1 chunks',()=>{
  const lead=P.track('0:25',0,{channel:2,midiSource:2,events:[program(0,25),program(1,45)],notes:[note(60,1.5,3)]});
  const bass=P.track('0:25',1,{channel:2,midiSource:5,notes:[note(52,0,4.5)]});
  const p=song(lead,bass),part=R.cut(p,{start:2,end:4});
  for(const fmt of [0,1]){
    const q=read(part,fmt),byPitch=new Map(q.tracks.flatMap(t=>t.notes.map(n=>[n.midiNote,t.patch])));
    assert.equal(byPitch.get(52),'0:25','old program for held note · format '+fmt);
    assert.equal(byPitch.get(60),'0:45');
    assert.equal(lane(q).at(.1).program,45);
  }
});

test('v2.21 · Static tracks sharing a patch still export after a cut with no prior controls',()=>{
  const p=song(...Array.from({length:17},(_,i)=>P.track('0:0',i,{notes:[note(44+i,2,3)]})));
  const piece=R.cut(p,{start:1,end:4});
  assert.equal(read(piece).tracks.reduce((sum,t)=>sum+t.notes.length,0),17);
});
