'use strict';
// Artificial channel messages and file-local declarations. No device APIs.
const test=require('node:test'),assert=require('node:assert/strict');
const {P,M,prepare}=require('./playback-harness.cjs'),Check=require('../js/midi-check');
const packet=(...a)=>[0,240,a.length+1,...a,247];
const gm=mode=>packet(126,127,9,mode);
const gain=(level,fine=0)=>packet(127,127,4,1,fine,level);
const gs=(block,address,value)=>packet(65,16,66,18,64,block,address,value,(-64-block-address-value)&127);
const xg=(a,b,c,v)=>packet(67,16,76,a,b,c,v);
const after=(delay,e)=>[delay,...e.slice(1)];
const program=(ch,value)=>[0,192|ch,value];
const on=(ch,key)=>[0,144|ch,key,90],off=(ch,key,ticks=96)=>[ticks,128|ch,key,0];
const route=n=>[0,255,33,1,n];
const voices=(ch=0,pc=8,key=36)=>[program(ch,pc),on(ch,key),off(ch,key)];
function smf(...parts){
  const chunks=parts.flatMap(part=>{
    const d=part.flat().concat(0,255,47,0);
    return [77,84,114,107,0,0,d.length>>8,d.length&255,...d];
  });
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,+(parts.length>1),0,parts.length,0,96,...chunks]);
}
const load=bytes=>M.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)).project;
const json=p=>P.parse(JSON.parse(P.json(p)));
const setup=(...parts)=>prepare(load(smf(...parts)),{log:true});
const check=s=>{
  const job=Check.create(s);
  while(!job.advance(8))assert.ok(!job.cancelled);
  return job.result;
};
const local=(s,t=s.current)=>t.notes.map(n=>{
  const state=s.playbackLanes.get(t).at(n.startTime,n.onOrder);
  return s.resolve(t,state,P.pitch(t,n.midiNote));
});
const env=(s,t=s.current,from=0,stream=false,n=t.notes[0])=>
  s.playbackLanes.get(t).expression(from,n.endTime,s.clock.seconds,n,false,stream);
function level(curve,at=0){
  const changes=[];
  const target={
    setValueAtTime:(value,t)=>changes.push([value,t]),
    setTargetAtTime:(value,t,tau)=>{assert.equal(tau,.004);changes.push([value,t]);}
  };
  const next=curve?.master?.(target,at);
  return {changes,next};
}
test('GS block numbers and XG part indices · local channel roles without a new MIDI event',()=>{
  for(const [decl,ch,pc,key,actual] of [
    [gs(0x11,0x15,1),0,8,36,'128:8'],[gs(0x19,0x15,2),8,0,36,'128:0'],
    [gs(0x10,0x15,0),9,40,60,'0:40'],[gs(0x1a,0x15,1),10,8,36,'128:8'],
    [gs(0x1f,0x15,1),15,40,38,'128:40'],[gs(0x11,0x15,1),0,56,68,'0:125'],
    [xg(8,9,7,0),9,40,60,'0:40'],[xg(8,10,7,1),10,8,36,'128:8'],
    [xg(8,15,7,5),15,0,36,'128:0']
  ]){
    const bytes=smf([decl,...voices(ch,pc,key)]),p=json(load(bytes)),raw=JSON.stringify(p);
    const {session:s}=prepare(p),t=s.current,n=t.notes[0];
    const source=s.automation.lanes.get(t);
    assert.equal(source.events.length,1);
    assert.equal(source.at(0).fileVoice,undefined);
    assert.equal(source.expression(0,1,x=>x,n).initial.fileVoice,undefined);
    assert.deepEqual(local(s),[actual]);
    assert.equal(s.keyPreset(t,key).program,actual);
    assert.equal(s.keyPreset(t,key,n).program,actual);
    assert.equal(s.resolve(t,env(s).initial,key),actual);
    const report=check(s);
    assert.equal(report.matched,1);
    assert.equal(report.tracks[0].patch.actual,actual);
    assert.equal(report.tracks[0].drum,ch!==9);
    assert.equal(report.system.local,1);
    assert.equal(JSON.stringify(p),raw);
    assert.deepEqual(M.original(p),bytes);
    assert.deepEqual(M.write(M.exchange(p).project,0),bytes);
    for(const format of [0,1]){
      const q=load(M.write(p,format));
      assert.deepEqual(q.smf.sysex.map(x=>x.data),p.smf.sysex.map(x=>x.data));
      assert.deepEqual(local(prepare(q).session),[actual]);
    }
  }
});

test('Same tick · each attack retains its own part mode across seek, calibration and restore',()=>{
  const bytes=smf([program(0,8),on(0,36),gs(17,21,1),on(0,38),gs(17,21,0),on(0,41),
    off(0,36),off(0,38,0),off(0,41,0)]);
  const p=json(load(bytes)),{session:s}=prepare(p),t=s.current;
  assert.deepEqual(local(s),['0:8','128:8','0:8']);
  assert.deepEqual(t.notes.map(n=>s.resolve(t,env(s,t,.5,false,n).initial,n.midiNote)),local(s));
  assert.deepEqual(t.notes.map(n=>s.program(t,s.automation.lanes.get(t).at(0,n.onOrder))),['0:8','0:8','0:8']);
  assert.equal(check(s).problems.gm.count,1);
  assert.deepEqual(M.write(p,0),bytes);
  for(const format of [0,1])assert.deepEqual(local(prepare(load(M.write(p,format))).session),local(s));
});

test('Profile declarations only clear older local estimates, keeping PC, CC and voices intact',()=>{
  for(const [init,name] of [[gm(1),'GM'],[gm(3),'GM2'],[gs(0,127,0),'GS'],[xg(0,0,126,0),'XG']]){
    const {session:s}=setup([[0,176,11,78],program(0,8),xg(8,0,7,1),gain(0),on(0,36),
      after(24,init),on(0,60),off(0,60,48),off(0,36,24)]);
    const r=check(s),envelope=env(s);
    assert.equal(r.system.init,1);
    assert.equal(r.system.rows.find(x=>x.kind==='init').format,name);
    assert.deepEqual(local(s),['128:8','0:8']);
    assert.equal(envelope.initial.cc[11],78);
    assert.deepEqual(level(envelope).changes,[[0,0],[1,.125]]);
    assert.equal(s.current.notes[0].endTime,1);
    assert.equal(s.playbackLanes.get(s.current).at(.8).program,8);
    assert.equal(s.playbackLanes.get(s.current).at(.8).cc[11],78);
  }
});

test('Universal 14-bit master gain and GS/XG 7-bit levels · seek, repeatable windows, actual sampler nodes',()=>{
  const events=[gain(65,33),[0,176,7,83],[0,176,11,77],program(0,40),on(0,60),
    after(24,gs(0,4,64)),after(24,xg(0,0,4,32)),after(24,gain(0)),off(0,60,24)];
  const {session:s,ctx,seek}=setup(events);
  const start=((65*128+33)/16383)**2,mid=(64/127)**2,low=(32/127)**2;
  const en=env(s),values=[[start,0],[mid,.125],[low,.25],[0,.375]];
  assert.deepEqual(level(en).changes,values);
  assert.equal(en.initial.cc[7],83);assert.equal(en.initial.cc[11],77);
  assert.equal(s.current.level,1);
  const resumed=env(s,s.current,.5);
  assert.deepEqual(level(resumed).changes,[[low,0],[0,.125]]);
  const time=level(env(s,s.current,0,true),4);
  time.next(0,.11);time.next(0,.11);
  assert.deepEqual(time.changes,[[start,4]]);
  time.next(.3,.44);
  assert.deepEqual(time.changes,[[start,4],[low,4.3],[0,4.375]]);
  seek(0);
  const gainNode=ctx.nodes.find(n=>n.gain?.events[0]?.[1]===start);
  assert.ok(gainNode,'file gain is connected to an actual voice');
  ctx.currentTime=.35;s.schedule();
  assert.equal(gainNode.gain.events.at(-1)[1],0);
  const eager=prepare(load(smf(events)),{offline:true,log:true});
  eager.seek(0);
  const calls=eager.ctx.nodes.find(n=>n.gain?.events[0]?.[1]===start).gain.events;
  assert.deepEqual(calls.map(x=>[x[1],x[2]-calls[0][2]]),values);
});

test('A dense fade shares a real-time cursor with CC automation and avoids one-shot scheduling',()=>{
  const events=[program(0,40),on(0,60)];
  for(let i=1;i<=640;i++)events.push(after(1,gain(i%128)),[0,176,11,i%100+15]);
  events.push(off(0,60,96));
  const {session:s}=setup(events),e=env(s,s.current,0,true);
  assert.ok(e.timeline&&e.master);
  const {changes,next}=level(e);
  next(0,.11);
  assert.ok(changes.length<32);
  const before=changes.length;
  next(2.5,2.61);
  assert.ok(changes.length-before<32);
  const all=level(env(s)).changes;
  assert.equal(all.length,641);
  assert.deepEqual(changes.at(-1),all.filter(v=>v[1]<=2.61).at(-1));
  assert.equal(check(s).system.rows[0].count,640);
});

test('Separate SMF ports and source tracks · independent profiles, role and master gain',()=>{
  const input=smf([route(3),gs(17,21,1),gain(0)],[route(7),gm(3),...voices()],[route(3),...voices()]);
  const p=load(input),{session:s}=prepare(p);
  const a=p.tracks.find(t=>t.midiPort===3),b=p.tracks.find(t=>t.midiPort===7);
  assert.deepEqual(local(s,a),['128:8']);assert.deepEqual(local(s,b),['0:8']);
  assert.deepEqual(level(env(s,a)).changes,[[0,0]]);
  assert.equal(env(s,b).master,undefined);
  assert.equal(check(s).shared,0);
  assert.deepEqual(M.write(p,1),input);
  assert.deepEqual(M.exchange(p,{audible:true}).project.smf.sysex,p.smf.sysex);
  const untouched=P.track('0:8',2,{midiPort:3,channel:0,notes:[{midiNote:36,startTime:0,endTime:1,velocity:80}]});
  p.tracks.push(untouched);s.commit();
  assert.equal(s.playbackLanes.get(untouched),s.automation.lanes.get(untouched));
});

test('Hidden or partly muted sources do not drive other tracks, and normal exports keep the bytes',()=>{
  const input=smf([gs(17,21,1),gain(0),...voices(1,12,60),...voices(2,20,63)],[...voices()]);
  const p=load(input),{session:s}=prepare(p);
  const t=p.tracks.find(t=>t.channel===0),muted=p.tracks.find(t=>t.channel===1);
  assert.deepEqual(local(s,t),['128:8']);
  muted.mute=true;s.commit();
  assert.deepEqual(local(s,t),['0:8']);assert.equal(env(s,t).master,undefined);
  assert.equal(check(s).system.rows[0].kind,'muted');
  assert.equal(M.exchange(p,{audible:true}).project.smf?.sysex,undefined);
  assert.deepEqual(M.write(M.exchange(p).project,1),input);
  muted.mute=false;muted.notes[0].muted=true;s.commit();
  assert.deepEqual(local(s,t),['0:8']);
  muted.notes[0].muted=false;s.commit();
  assert.deepEqual(local(s,t),['128:8']);
});

test('Escapes, partial, malformed, addressed and checksum-invalid data are file-only',()=>{
  const broken=gs(17,21,1);broken[broken.length-2]^=1;
  const other=xg(8,0,7,1);other[4]=17;
  const data=[broken,other,packet(127,5,4,1,0,0),packet(126,127,9,2),packet(65,16,66,18,64,17,21,5,0),
    [0,247,7,127,127,4,1,0,0,247],[0,240,4,127,127,4,1],[0,247,3,0,0,247],
    packet(...Array(20).fill(5)),packet(127,127,4,1,0,255),packet(67,16,76,8,0,7,1,2)];
  const input=smf([...data,...voices()]),p=load(input),s=prepare(p).session,report=check(s).system;
  assert.equal(report.skipped,data.length);
  assert.equal(report.local,0);assert.equal(report.init,0);
  assert.ok(report.rows.some(r=>r.kind==='checksum'));
  assert.ok(report.rows.some(r=>r.kind==='addressed'));
  assert.equal(s.playbackLanes.get(s.current),s.automation.lanes.get(s.current));
  assert.deepEqual(local(s),['0:8']);assert.deepEqual(M.write(p,0),input);
  const rows=M.messages(p.tracks,M.assign(p.tracks)).flatMap(r=>r.events);
  assert.ok(rows.length&&rows.every(e=>e.data[0]<240));
  assert.ok(rows.every(e=>e.data.length<=3));
});

test('Explicit bank requests, re-routed parts, bound sound banks and MPE take priority',()=>{
  for(const [routing,output] of [[gs(17,2,0),'128:8'],[xg(8,0,4,0),'128:8'],[gs(17,2,4),'0:8'],[xg(8,0,4,6),'0:8']]){
    const {session:s}=setup([routing,gs(17,21,1),...voices()]);
    assert.deepEqual(local(s),[output]);
  }
  const {session:s}=setup([gs(17,21,1),[0,176,0,121],...voices(0,40,60)]);
  assert.deepEqual(local(s),['0:40']);
  for(const settings of [{fontId:'builtin'},{mpe:{manager:1,count:3}},{channel:null},{midiGroup:0}]){
    const p=load(smf([gs(17,21,1),gain(0),...voices()]));
    Object.assign(p.tracks[0],settings);
    const {session}=prepare(p);
    assert.equal(session.playbackLanes.get(session.current),session.automation.lanes.get(session.current));
    assert.equal(check(session).system.local,0);
  }
});

test('A future receive-channel change never invalidates an earlier attack',()=>{
  const {session:s}=setup([gs(17,21,1),program(0,8),on(0,36),off(0,36,24),
    xg(8,0,4,6),on(0,37),off(0,37,24),xg(8,0,7,2),on(0,38),off(0,38,24),
    gm(3),gs(17,21,1),on(0,39),off(0,39,24)]);
  assert.deepEqual(local(s),['128:8','0:8','0:8','128:8']);
  assert.equal(check(s).system.skipped,2);
});

test('Format 2 and SMPTE · independent declarations and file timestamps',()=>{
  const bytes=smf([gs(17,21,1),gain(0),...voices()],[...voices()]);
  bytes[9]=2;bytes[12]=0xe7;bytes[13]=40;
  const p=json(load(bytes)),q=json(M.selectSequence(p,1));
  assert.deepEqual(local(prepare(p).session),['128:8']);
  assert.deepEqual(local(prepare(q).session),['0:8']);
  assert.deepEqual(M.write(p,2),bytes);
  assert.deepEqual(M.write(q,2),bytes);
  const input=smf([program(0,40),on(0,60),after(20,gain(0)),off(0,60,80)]);
  input[12]=0xe7;input[13]=40;
  const doc=json(load(input));
  assert.deepEqual(level(env(prepare(doc).session)).changes,[[1,0],[0,.02]]);
  assert.deepEqual(M.write(doc,0),input);
});

test('Preset picks preserve the original imported drum recording',()=>{
  const {session:s}=setup([gs(17,21,1),...voices()]);
  const {audio}=s,t=s.current,bank=audio.builtin;
  const text=require('node:fs').readFileSync(require.resolve('../js/library.js'),'utf8');
  const select=require('node:vm').runInNewContext(text+'\nselectPreset',{
    s,Project:P,audio,roll:{focusTrack(){}},requestAnimationFrame(){},
    fontFor:()=>bank,needsBank:()=>false
  });
  select('play',0,bank,bank.index.get('0:8'));
  assert.equal(s.p.tracks.length,2);assert.equal(t.fontId,undefined);
  assert.deepEqual(local(s,t),['128:8']);
  assert.equal(s.current.fontId,'builtin');
  assert.equal(s.resolve(s.current),'0:8');
});
