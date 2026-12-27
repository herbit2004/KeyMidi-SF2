'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const P=global.Project=require('../js/project'),Midi=require('../js/midi'),Session=require('../js/session');
const Check=require('../js/midi-check'),Font=require('../js/sf2');
const Sampler=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/audio.js'),'utf8')+'\nSampler');
const note=(midiNote,startTime=0,velocity=80,extra={})=>({midiNote,startTime,endTime:startTime+.25,velocity,...extra});
const cc=(number,value,beat=0)=>({type:'cc',number,beat,value});
const pc=(value,beat=0)=>({type:'program',beat,value});
function engine(p,builtin){
  const audio=new Sampler();
  audio.builtin=audio.font=builtin||{id:'stock',filename:'Stock',
    index:new Map(['0:0','0:5','128:0'].map(k=>[k,{key:k}])),
    calls:0,match(p,pitch,v){this.calls++;return pitch>=30&&pitch<95&&v>=16?[{}]:[];}};
  audio.banks.set(audio.builtin.id,audio.builtin);
  return new Session(audio,()=>{},()=>{},p);
}
function complete(s){
  const before=s.snapshot().data,job=Check.create(s);
  let done=0;
  while(!job.done){
    job.advance(23,10);
    assert.ok(!job.cancelled&&job.progress>=done);done=job.progress;
  }
  assert.equal(done,1);
  assert.equal(s.snapshot().data,before);
  return job.result;
}
function sourceFile(){
  const u32=n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255],tr=a=>[77,84,114,107,...u32(a.length+4),...a,0,255,47,0];
  return Uint8Array.from([77,84,104,100,...u32(6),0,1,0,4,0,96,
    ...tr([0,255,81,3,7,161,32,96,255,88,4,3,2,24,8,96,255,81,3,10,44,43]),
    ...tr([0,176,11,72,0,176,64,127,0,224,0,66,48,176,64,0]),
    ...tr([0,192,0,0,144,61,80,24,128,61,0,24,192,5,0,144,65,90,24,128,65,0,
      0,153,36,42,24,137,36,0]),
    ...tr([0,255,1,1,65])]).buffer;
}
test('Import check separates original MTrk roles from split editor parts and shared playback channels',()=>{
  const {source,project,warnings}=Midi.read(sourceFile(),'Fixture');
  assert.deepEqual(source,{format:1,total:4,division:96,notes:1,controls:1,timing:1,other:1});
  const s=engine(project);
  assert.equal(Check.origin(s),null);
  const saved=s.snapshot().data;
  Check.remember(s.documentRef,source,warnings);warnings.push('later');
  const d=complete(s);
  assert.equal(d.source.warnings.length,0);assert.equal(d.tracks.length,4);
  assert.equal(d.parts,3);assert.equal(d.drums,1);assert.equal(d.controls,1);
  assert.equal(d.covered,3);assert.equal(d.matched,3);assert.equal(d.channels.size,2);assert.equal(d.shared,1);
  assert.equal(d.events.bend.count,1);assert.equal(d.events.damper.count,2);
  assert.equal(d.events.expression.count,1);assert.equal(d.events.program.count,2);
  assert.equal(d.changes,1);assert.equal(d.change.beat,.5);
  assert.equal(d.change.from,'0:0');assert.equal(d.change.to,'0:5');
  assert.equal(d.meter.beat,1);assert.equal(d.tempo.beat,2);
  assert.deepEqual(d.range,{min:42,max:90});
  assert.equal(s.snapshot().data,saved);
  assert.equal(Check.origin(engine(P.create())),null);
});
test('Same-tick ordering, program changes and bank selection use the real shared channel at each note attack',()=>{
  const p=P.create();
  const before=note(60,2,100,{onOrder:[2,1]}),after=note(64,2,80,{onOrder:[2,4]});
  const events=[{...cc(32,7,2),midiOrder:[2,2]},{...pc(5,2),midiOrder:[2,3]},pc(77,4)];
  const a=P.track('0:0',0,{channel:4,midiSource:0,events});
  const b=P.track('0:0',1,{channel:4,midiSource:1,notes:[note(69,5),after,before]});
  p.tracks=[a,b];
  const d=complete(engine(p)),r=d.tracks[1];
  assert.equal(r.issues.gm.count,1);assert.equal(r.issues.gm.n,after);
  assert.equal(r.issues.gm.requested,'7:5');assert.equal(r.issues.gm.actual,'0:5');
  assert.equal(r.issues.patch.requested,'7:77');
  assert.equal(r.matched,2);assert.equal(d.partial,1);assert.equal(d.covered,0);
  assert.equal(d.first.beat,2);assert.equal(d.first.t,b);
  assert.equal(d.events.program.t,a);assert.equal(d.events.program.count,2);
  assert.equal(r.channel.events.program,d.tracks[0].channel.events.program);
});
test('Reconnection, GM fallback and missing velocity or transposed pitch are distinct; silent keys are not faults',()=>{
  const p=P.create();
  p.tracks=[
    P.track('0:0',0,{fontId:'removed',notes:[note(60,1),note(44,2,0),note(5,0,77,{muted:true})]}),
    P.track('123:5',1,{midiSource:1,channel:2,notes:[note(62,4,90),note(64,3,12)]}),
    P.track('0:0',2,{transpose:12,notes:[note(93,.25,86)]}),
    P.track('0:77',3,{notes:[note(56,7)],mute:true}),
    P.track('128:127',4,{midiSource:4,channel:9,notes:[note(38,5)]})
  ];
  const d=complete(engine(p));
  assert.equal(d.notes,8);assert.equal(d.active,6);assert.equal(d.matched,3);
  assert.equal(d.problems.binding.rows,1);assert.equal(d.problems.gm.rows,2);
  assert.equal(d.problems.sample.count,2);assert.equal(d.problems.patch.count,1);
  assert.equal(d.tracks[4].issues.gm.actual,'128:0');
  assert.equal(d.first.kind,'sample');assert.equal(d.first.pitch,105);assert.equal(d.first.beat,.25);
  assert.equal(d.tracks[3].audible,false);
});
test('Jobs are interruptible, use bounded slices and reject stale results on changes to a bank or document',()=>{
  const p=P.create();
  p.tracks[0].notes=Array.from({length:12000},(_,i)=>note(54+i%5,i*.125));
  const s=engine(p),job=Check.create(s);
  let time=0;
  assert.equal(job.advance(1e6,3,()=>time+=4),false);
  assert.ok(job.progress>0&&job.progress<.01);assert.equal(job.result,null);
  job.cancel();assert.equal(job.advance(),false);assert.equal(job.cancelled,true);
  const all=complete(s);assert.equal(all.matched,12000);
  assert.ok(s.audio.builtin.calls<=10,'reuse the same verified sample cells');
  const stale=Check.create(s);s.audio.font=null;stale.advance();assert.equal(stale.cancelled,true);
  const another=Check.create(s);s.documentRef={};another.advance();assert.equal(another.cancelled,true);
  const recording=Check.create(s);s.recording=true;recording.advance();assert.equal(recording.cancelled,true);
});
test('Built-in SF2 matching uses real sample regions without allocating voices or decoding audio',()=>{
  const b=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new Font(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  const p=P.create();
  p.tracks=[
    P.track('0:0',0,{notes:[note(60)]}),
    P.track('128:0',1,{channel:9,midiSource:1,notes:[note(0,0),note(38,1)]})
  ];
  const s=engine(p,bank),d=complete(s);
  assert.equal(d.matched,2);assert.equal(d.tracks[1].issues.sample.pitch,0);
  assert.equal(s.audio.voices.size,0);
});
test('Unbound project and independent sequence metadata are never inferred from a sparse source index',()=>{
  const p=P.create();p.tracks[0].midiSource=938;
  const s=engine(p);assert.equal(complete(s).source,null);
  p.smf={division:0xe728,sequence:{index:1,names:['one','two','three']}};
  assert.deepEqual(Check.origin(s),{format:2,total:3,index:1,division:0xe728});
});
test('Repeated program initialization is not a switch; a newly committed bank and optional UMP controls are tracked',()=>{
  const p=P.create(),t=p.tracks[0];
  t.events=[pc(0),pc(0,1),cc(32,5,2),pc(0,3),pc(0,4)];
  t.umpControls=[{beat:8,status:2,index:3,bank:0,value:225}];
  t.notes=[note(60,.5,77,{expression:{points:[{type:'bend',at:.5,value:0}]}})];
  const d=complete(engine(p));
  assert.equal(d.events.program.count,4);assert.equal(d.changes,1);
  assert.equal(d.change.beat,3);assert.equal(d.change.to,'5:0');
  assert.equal(d.events.ump.count,1);assert.equal(d.events.perNote.n,t.notes[0]);
});
test('Local catalog playback maps both bundled banks without reusing a previous file header',async()=>{
  const book=require('../js/songbook'),read=file=>fs.readFileSync(path.join(__dirname,'../songs/',file));
  global.Midi=Midi;
  const {rows}=book.manifest(JSON.parse(read('index.json')));
  const shelf=book.shelf(async file=>/\.json$/i.test(file)?JSON.parse(read(file)):new Uint8Array(read(file)).buffer);
  const font=new Font(new Uint8Array(fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'))).buffer);
  font.id='builtin';
  const ensemble=new Font(new Uint8Array(fs.readFileSync(path.join(__dirname,'../assets/KeyMidi-Ensemble.sf2'))).buffer);
  ensemble.id='ensemble';
  assert.ok(rows.length);
  for(const entry of rows){
    const {project}=await shelf.copy(entry),s=engine(project,font);
    if(project.tracks.some(t=>t.fontId==='ensemble')){
      const fallback=complete(s);
      assert.equal(fallback.matched,fallback.active,entry.id+' GM fallback');
      assert.ok(fallback.check.some(row=>row.issue.kind==='binding'),entry.id+' marks the absent bank');
      s.audio.banks.set(ensemble.id,ensemble);
    }
    const d=complete(s);
    if(!project.smf?.sequence)assert.equal(d.source,null,entry.id);
    assert.ok(d.active>0,entry.id);
    assert.equal(d.matched,d.active,entry.id);
    assert.equal(d.check.length,0,entry.id);
    assert.equal(s.audio.voices.size,0,entry.id);
  }
});

test('Stock GM extends edge samples without altering the pitch, region table or personal SF2 banks',()=>{
  const bank=new Font(Uint8Array.from(fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'))).buffer);
  const bell=bank.index.get('0:113'),region=bell.regions[0];
  assert.equal(bank.match(bell,92,80).length,0);
  bank.id='builtin';
  assert.equal(bank.match(bell,89,80).extendedFrom,undefined);
  assert.equal(bank.match(bell,92,80).extendedFrom,89);
  assert.equal(bank.match(bell,92,80)[0],region);
  assert.equal(region.hi,89);
  assert.equal(bank.match(bell,93,80).length,0);
  for(const overrides of [{bank:128},{program:125},{regions:[{...region,fixedKey:60}]},
      {regions:[{...region,hard:63}]},{regions:[region,{...region,lo:93,hi:96}]}]){
    assert.equal(bank.match({...bell,...overrides},92,80).length,0);
  }
  const p=P.create();
  p.tracks=[P.track('0:113',0,{midiSource:1,channel:8,notes:[note(92),note(92,1),note(93,2)]})];
  const s=engine(p,bank),d=complete(s);
  assert.equal(d.matched,2);assert.equal(d.problems.extension.count,2);
  assert.equal(d.problems.sample.count,1);
  assert.equal(d.tracks[0].issues.extension.edge,89);
  assert.deepEqual(s.p.tracks[0].notes.map(n=>n.midiNote),[92,92,93]);
});

test('GS effect cues follow their actual keys and retain the original kit and controllers in the file',()=>{
  const bank=new Font(Uint8Array.from(fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'))).buffer);
  bank.id='builtin';
  const p=P.create();
  p.tracks=[P.track('128:56',0,{midiSource:1,channel:9,events:[pc(56),cc(11,53,1)],notes:[note(68),note(81,1),note(36,2)]})];
  const s=engine(p,bank),t=s.p.tracks[0],d=complete(s);
  assert.equal(d.matched,3);assert.equal(d.problems.gm.count,3);
  assert.equal(d.tracks[0].programs,1);
  assert.deepEqual(t.notes.map(n=>s.resolve(t,null,n.midiNote)),['0:125','0:122','128:0']);
  const parts=Midi.read(Midi.write(s.p,1).buffer).project.tracks;
  assert.deepEqual(parts.flatMap(t=>t.notes.map(n=>n.midiNote)),[68,81,36]);
  assert.ok(parts.some(t=>t.events.some(e=>e.type==='program'&&e.value===56)));
  assert.ok(parts.some(t=>t.events.some(e=>e.number===11&&e.value===53)));
  assert.equal(s.resolve({...t,fontId:'pinned'},null,81),'128:56');
  bank.index.set('128:56',{key:'128:56'});
  assert.equal(s.resolve(t,null,81),'128:56');
});

test('Curve report counts messages separately from changes and follows the first edit across shared tracks',()=>{
  const p=P.create();
  p.tracks=[
    P.track('0:0',0,{channel:2,events:[cc(7,66),cc(7,66,1),cc(11,71,2),cc(7,101,4)]}),
    P.track('0:0',1,{channel:2,events:[cc(7,51,3),{type:'bend',value:0,beat:3}]}),
    P.track('0:0',2,{channel:2,midiPort:1,events:[cc(7,127,4)]}),
    P.track('0:0',3,{channel:3,events:[cc(7,95,5),cc(7,95,6)]}),
    P.track('0:0',4,{channel:2,midiGroup:1,events:[cc(7,1),cc(7,1,8)]})];
  const d=complete(engine(p));
  assert.deepEqual(d.controlTotals,{bend:1,pressure:0,poly:0,cc:10});
  assert.equal(d.curves.length,6);assert.equal(d.moving,1);
  const c=d.curves[0];
  assert.deepEqual([c.count,c.changes,c.min,c.max,c.change.beat],[4,2,51,101,3]);
  assert.equal(c.change.t,p.tracks[1]);assert.equal(c.change.event,p.tracks[1].events[0]);
  assert.ok(d.curves.slice(1).every(c=>!c.changes&&!c.points));
});
test('Curve report separates poly pressure by key and preserves 32-bit differences below one MIDI 1.0 step',()=>{
  const p=P.create();
  const poly=(number,value,beat)=>({type:'poly',number,value,beat});
  p.tracks[0].events=[poly(60,17,0),poly(62,35,1),poly(60,17,2),
    {type:'pressure',beat:3,value:64,midi2:0x80000001},{type:'pressure',beat:4,value:64,midi2:0x80000002}];
  const d=complete(engine(p)),c=d.curves[0];
  assert.equal(d.curves.length,3);assert.equal(d.moving,1);
  assert.deepEqual([c.min,c.max,c.low,c.high,c.native,c.change.beat],[64,64,2147483649,2147483650,true,4]);
  assert.deepEqual(d.controlTotals,{bend:0,pressure:2,poly:3,cc:0});
});
test('Curve preview stays bounded, retains both same-tick extremes and ignores repeated values',()=>{
  const p=P.create(),b=(value,beat)=>({type:'bend',beat,value});
  p.tracks[0].events=[b(0,0),b(-8192,0),b(8191,0),b(0,0),...Array.from({length:9000},(_,i)=>b(i%2,i+1))];
  const c=complete(engine(p)).curves[0];
  assert.equal(c.changes,9002);
  assert.equal(c.points.length,41);
  assert.deepEqual([c.points[0].lo,c.points[0].hi],[0,0xffffffff]);
  p.tracks[0].events=p.tracks[0].events.slice(0,4);
  const same=complete(engine(p)).curves[0];
  assert.equal(same.start,20);
  assert.equal(same.points.length,1);
  assert.equal(same.points[0].last,same.first);
});
