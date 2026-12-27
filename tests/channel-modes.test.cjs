'use strict';
// No external equipment. The fixtures are small sequences of key/control events.
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const Session=require('../js/session'),Port=require('../js/devices'),U=require('../js/midi2');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.bound=(n,a,b)=>Math.max(a,Math.min(n,b));
const modes=[123,124,125,126,127],allModes=[120,...modes];
const cc=(beat,number,value=number===126?4:0)=>({beat,type:'cc',number,value});
const note=(pitch=60,endTime=4)=>({startTime:0,endTime,midiNote:pitch,velocity:90});
const be=v=>[v>>8,v&255];
function smf(...parts){
  const tracks=parts.flatMap(rows=>{
    const data=rows.flatMap(([delta,...rest])=>[...(delta<128?[delta]:[128|delta>>7,delta&127]),...rest]);
    data.push(0,255,47,0);
    return [77,84,114,107,0,0,...be(data.length),...data];
  });
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,parts.length>1?1:0,...be(parts.length),0,96,...tracks]);
}
const read=bytes=>M.read(bytes.buffer,'Mode');
const round=p=>P.parse(JSON.parse(P.json(p)));
const notes=p=>p.tracks.flatMap(t=>t.notes);
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b);
const on=(key=60,delta=0)=>[delta,144,key,90];
const ctrl=(delta,k,v=k===126?4:0)=>[delta,176,k,v];
const rest=[96,255,1,0];
// Read the physical event stream directly so a symmetric codec bug cannot
// hide an extra Note Off. The result includes source track and absolute tick.
function wire(bytes){
  const out=[],view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let i=8+view.getUint32(4),source=0;
  function varlen(){
    let n=0,b;
    do{b=bytes[i++];n=n*128+(b&127);}while(b>=128);
    return n;
  }
  while(i<view.byteLength){
    assert.equal(view.getUint32(i),0x4d54726b);
    const end=i+8+view.getUint32(i+4);i+=8;
    let tick=0,status;
    while(i<end){
      tick+=varlen();
      if(bytes[i]>=128)status=bytes[i++];
      assert(status>=128);
      if(status>=240){
        if(status===255)i++;
        const n=varlen();i+=n;status=null;continue;
      }
      const data=[status,bytes[i++]];
      if(![12,13].includes(status>>4))data.push(bytes[i++]);
      out.push({source,tick,data});
    }
    assert.equal(i,end);source++;
  }
  return out.sort((a,b)=>a.tick-b.tick);
}
const messages=bytes=>wire(bytes).map(e=>[e.tick,...e.data]);
const offs=bytes=>messages(bytes).filter(([,s,,v])=>s>>4===8||s>>4===9&&!v);
const sound=(p,t=p.tracks[0])=>E.compile(p).lanes.get(t).soundingEnd(t.notes[0]);
function studio(p){
  const played=[],released=[],cut=[];
  const font={index:new Map(p.tracks.map(t=>[t.patch,{}])),match:()=>[{}]};
  const audio={ctx:{currentTime:0},font,bankFor:()=>font,start(){},silence(){},tick(){},
    play(...params){played.push(params);return ()=>released.push(params[1]);},cutTrack:t=>cut.push(t)};
  const s=new Session(audio,()=>{},()=>{},p);
  return {s,played,released,cut,ctx:audio.ctx};
}
for(const k of allModes)test('CC'+k+' closes every down key at the control, without an invented Note Off in SMF 0 or 1',()=>{
  const input=smf([on(),on(64),on(60),ctrl(96,k),rest]),data=read(input);
  assert.ok(!data.warnings.some(w=>w.includes('缺少抬键')));
  const p=round(data.project);
  assert.deepEqual(notes(p).map(n=>[E.keyUp(n),n.endTime,n.offMode]),Array(3).fill([1,1,k]));
  assert.equal(M.messages(p.tracks).flatMap(row=>row.events).filter(e=>e.off).length,0);
  for(const source of [true,false]){
    if(!source)delete p.midiFile;
    for(const format of [0,1]){
      const bytes=M.write(M.exchange(p).project,format);
      assert.deepEqual(offs(bytes),[]);
      assert.deepEqual(messages(bytes),messages(input));
      assert.deepEqual(notes(read(bytes).project).map(n=>n.offMode),[k,k,k]);
    }
  }
});

test('CC123–127 obey both pedals, CC120 kills the tails without lifting the damper, CC121 releases only pedal tails',()=>{
  for(const k of modes){
    const rows=[on(),ctrl(24,66,127),on(64,24),ctrl(48,k),ctrl(96,121),rest];
    const p=round(read(smf(rows)).project);
    assert.deepEqual(notes(p).map(n=>[E.keyUp(n),n.endTime]),[[1,2],[1,1]]);
    const q=read(smf([on(),ctrl(24,64,127),ctrl(72,k),ctrl(48,120),on(62,24),
      ctrl(24,k),on(65),ctrl(96,121),[96,128,65,35],rest])).project;
    assert.deepEqual(notes(q).map(n=>[E.keyUp(n),n.endTime]),[[1,1.5],[2,3],[4,4]]);
    assert.deepEqual(offs(M.write(q,0)),[[384,128,65,35]]);
  }
});

test('CC121 and CC122 do not release down keys or change bank, program, channel mix or programmed bend range',()=>{
  const input=smf([ctrl(0,0,2),ctrl(0,32,4),[0,192,7],ctrl(0,7,93),ctrl(0,10,52),ctrl(0,101),ctrl(0,100),
    ctrl(0,6,12),on(),ctrl(0,1,83),ctrl(0,11,80),ctrl(0,64,127),ctrl(0,66,127),[0,224,0,90],
    [0,208,87],[0,160,60,71],ctrl(48,122),ctrl(48,121),ctrl(48,122,127),[48,128,60,29],rest]);
  const p=round(read(input).project),t=p.tracks[0],lane=E.compile(p).lanes.get(t);
  assert.equal(lane.soundingEnd(t.notes[0]),2);assert.equal(t.notes[0].offMode,undefined);
  const before=lane.at(.75),after=lane.at(1);
  assert.deepEqual([before.bend,before.pressure,before.poly[60],before.cc[64]],[3328,87,71,127]);
  assert.deepEqual([after.bend,after.pressure,after.poly,after.cc[64],after.cc[66]],[0,0,{},undefined,undefined]);
  assert.deepEqual([after.bank,after.program,after.range,after.cc[7],after.cc[10]],[260,7,12,93,52]);
  assert.equal(after.selector,undefined);assert.equal(after.cc[11],undefined);
  for(const f of [0,1])assert.deepEqual(messages(M.write(p,f)),messages(input));
});

test('Ordering within a tick decides whether a pedal catches a mode release, including a zero-length key',()=>{
  for(const k of modes)for(const same of [false,true])for(const before of [false,true]){
    const control=ctrl(0,k),pedal=ctrl(0,64,127);
    const pair=before?[pedal,control]:[control,pedal];
    pair[0][0]=same?0:96;
    const input=smf([on(),...pair,ctrl(96,64),rest]);
    const p=round(read(input).project),n=notes(p)[0];
    near(n.endTime,before?(same?1:2):same?1/96:1);
    assert.equal(n.offMode,k);
    for(const format of [0,1]){
      const bytes=M.write(p,format);
      assert.deepEqual(messages(bytes),messages(input));
      near(notes(read(bytes).project)[0].endTime,n.endTime);
    }
  }
});

test('Same-tick reattack and explicit orphan release retain their original order and velocity',()=>{
  for(const k of allModes){
    const input=smf([on(),ctrl(96,k),[0,128,60,57],on(),[96,128,60,19],rest]);
    const p=round(read(input).project);
    assert.deepEqual(notes(p).map(n=>[n.offMode,n.endTime]),[[k,1],[undefined,2]]);
    assert.equal(p.smf.orphanOffs.length,1);
    assert.deepEqual(M.messages(p.tracks).flatMap(r=>r.events).filter(e=>e.off).map(e=>e.data),[[128,60,19]]);
    for(const f of [0,1])assert.deepEqual(messages(M.write(p,f)),messages(input));
  }
});

test('One controller track lifts all parts on its own channel and port, preserving the format-1 sources',()=>{
  const input=smf([[0,192,0],on(),[24,192,8],on(65),rest],
    [on(64),[0,145,67,90],[144,129,67,31],rest],
    [ctrl(96,126,3),rest],
    [[0,255,33,1,2],on(60),[144,128,60,20],rest]);
  const p=round(read(input).project);
  assert.equal(p.tracks.length,6);
  assert.deepEqual(notes(p).map(n=>[n.midiNote,E.keyUp(n),n.offMode]),
    [[60,1,126],[65,1,126],[64,1,126],[67,1.5,undefined],[60,1.5,undefined]]);
  const bytes=M.write(p,1);
  assert.deepEqual(offs(bytes),[[144,129,67,31],[144,128,60,20]]);
  assert.deepEqual(wire(bytes),wire(input));
  assert.throws(()=>M.write(p,0),/多端口/);
  p.tracks.pop();delete p.midiFile;
  const merged=M.write(p,0);
  assert.deepEqual(offs(merged),[[144,129,67,31]]);
  assert.equal(notes(read(merged).project).filter(n=>n.offMode===126).length,3);
});

test('Removing, retiming or rerouting a controller restores individual releases and undo restores the originals',()=>{
  const input=smf([on(),rest],[ctrl(96,125),rest]);
  const {s}=studio(round(read(input).project));
  const count=()=>offs(M.write(s.p,1)).length;
  for(const edit of [t=>t.events=[],t=>t.events[0].beat+=.5,t=>t.channel=2]){
    assert.equal(count(),0);edit(s.p.tracks[1]);s.commit();
    assert.equal(count(),1);
    assert.equal(notes(read(M.write(s.p,0)).project)[0].endTime,1);
    s.history();assert.equal(count(),0);
    s.history(true);assert.equal(count(),1);
    s.history();
  }
  s.p.tracks[0].notes[0].endTime=.75;s.commit();
  assert.deepEqual(offs(M.write(s.p,0)),[[72,128,60,0]]);
  s.history();assert.equal(count(),0);
  s.p.tracks[1].events[0].number=120;s.commit();assert.equal(count(),0);
  assert.equal(notes(read(M.write(s.p,0)).project)[0].offMode,120);
  s.history();
  const n=s.p.tracks[0].notes[0];
  for(const invalid of [121,122,123.5,128,'124',{},null]){
    n.offMode=invalid;
    assert.equal(notes(round(s.p))[0].offMode,undefined);
  }
});

test('Editing a mode point changes playback duration and seek without destroying key length',()=>{
  for(const k of modes){
    const p=P.create(),t=p.tracks[0],n=note();
    t.notes.push(n);
    p.tracks.push(P.track('0:0',1,{channel:0,events:[cc(1,k)]}));t.channel=0;
    const {s,played}=studio(p);
    try{
      s.start();
      assert.equal(played.length,1);near(played[0][4],s.map.seconds(1));
      played.length=0;s.seek(1.5);assert.equal(played.length,0);
      s.stop(false);
      const a=p.tracks[1];
      a.events=[cc(.25,64,127),cc(1,k),cc(2.5,64)];s.commit();
      assert.equal(sound(p),2.5);
      s.seek(1.5);s.start();
      assert.equal(played.length,1);
      near(played[0][4],s.map.seconds(2.5)-s.map.seconds(1.5));
      near(played[0][9],s.map.seconds(1.5));
      s.stop(false);
      a.events.splice(2,0,cc(1.75,120));s.commit();
      assert.equal(sound(p),1.75);
      a.events=[];s.commit();assert.equal(sound(p),4);assert.equal(n.endTime,4);
    }finally{s.stop();}
  }
});

test('Web MIDI seek reconstructs pedal-held releases and never replays a previous mode or kills an earlier release velocity',()=>{
  for(const k of modes)for(const pedal of [64,66]){
    const p=read(smf([on(),on(64),ctrl(24,pedal,127),[24,128,60,26],
      ctrl(48,k),ctrl(96,120),ctrl(96,pedal),rest])).project;
    const {s}=studio(p),sent=[],port=new Port({send:d=>sent.push([...d])});
    port.prepare(s);sent.length=0;
    port.seek(0,Infinity);port.schedule(1.5,0,s.timing,0);
    assert.deepEqual(sent.filter(d=>d[0]===128),[[128,60,26]]);
    assert.equal(sent.filter(d=>d[0]===176&&d[1]===k).length,1);
    port.seek(1.5,Infinity);
    const a=port.initial;
    assert.deepEqual(a.filter(d=>d[0]===128),[[128,60,26],[128,64,0]]);
    assert.equal(a.filter(d=>d[0]===144).length,2);
    const down=a.findIndex(d=>d[0]===176&&d[1]===pedal&&d[2]>=64);
    assert.ok(down>=0&&down<a.findIndex(d=>d[0]===128));
    if(pedal===66)assert.ok(down>a.findLastIndex(d=>d[0]===144));
    assert(!a.some(d=>d[0]===176&&d[1]>=120));
    port.seek(2.5,Infinity);assert.ok(!port.initial.some(d=>[128,144].includes(d[0])));
  }
});

test('Live modes follow explicit channels across parts, with separate ports, groups and automatic tracks unaffected',()=>{
  for(const k of modes){
    const p=P.create(),a=p.tracks[0];a.channel=4;
    p.tracks.push(...[{channel:4},{channel:5},{channel:4,midiPort:2},{channel:4,midiGroup:3},{}].map((props,i)=>P.track('0:0',i+1,props)));
    const {s,released,cut}=studio(p),b=p.tracks[1];
    p.tracks.forEach((t,i)=>s.noteOn(i,60+i,90,t));
    s.sustain('pedal',true,a);
    assert(s.damped(b));assert.ok(p.tracks.slice(2).every(t=>!s.damped(t)));
    s.control(b,cc(0,k));assert.equal(released.length,0);
    assert.equal([...s.live.values()].filter(v=>v.held).length,2);
    s.sustain('pedal',false,a);assert.deepEqual(released,[60,61]);
    assert.equal(s.live.size,4);
    s.sustain('pedal',true,a);s.noteOn('again',66,90,b);
    s.control(a,cc(0,120));assert.equal(s.live.size,4);
    assert.deepEqual(cut,[a,b]);assert(s.damped(b));
    s.allOff();assert.equal(s.live.size,0);
  }
});

test('Live reset lifts damper and sostenuto without releasing a physical key or the independent UI pedal',()=>{
  const p=P.create(),t=p.tracks[0],{s,released}=studio(p);
  s.noteOn('a',60);s.noteOn('b',62);
  s.sustain('midi',true,t);s.control(t,cc(0,66,127));s.noteOff('a');
  s.control(t,cc(0,122,0));assert.equal(s.live.size,2);
  s.control(t,cc(0,121));assert.deepEqual(released,[60]);
  assert.equal(s.live.get('b').captured,false);assert(!s.sostenuto.size&&!s.damped(t));
  s.sustain('space',true);s.sustain('midi',true,t);s.noteOff('b');
  s.control(t,cc(0,121),true,'midi');
  assert.deepEqual(released,[60]);assert(s.damped(t));assert.equal(s.controls.get(t).cc[64],127);
  s.sustain('space',false);assert.deepEqual(released,[60,62]);assert.equal(s.live.size,0);
});

test('A layered input can immediately reattack after a mode change, and its own MIDI pedal resets on CC121',()=>{
  const p=P.create();p.layers=true;p.tracks[0].channel=1;
  p.tracks.push(P.track('0:0',1,{channel:1}));
  for(const t of p.tracks)t.zone={...P.baseZone};
  const {s,released,played}=studio(p);
  const src=fs.readFileSync(path.join(__dirname,'../js/devices.js'),'utf8');
  const incoming=vm.runInNewContext(src+'\nmidiMessage',{s,Project:P});
  const send=(...data)=>incoming({target:{id:'synth'},data});
  send(144,60,90);send(176,64,127);send(176,124,0);
  assert.equal(s.live.size,2);assert.equal(s.layerKeys.size,0);
  send(144,60,100);
  assert.equal(played.length,4);assert.equal(released.length,2);
  send(176,121,0);
  assert.equal(s.live.size,2);assert.equal(s.pedals.size,0);
  send(128,60,10);
  assert.equal(released.length,4);assert.equal(s.live.size+s.layerKeys.size,0);
});

test('Recording preserves real key duration across CC121 and stores a mode release once, even with a pedal tail',()=>{
  for(const k of allModes){
    const p=P.create(),a=p.tracks[0];a.channel=0;
    p.tracks.push(P.track('0:0',1,{channel:0}));
    const {s,ctx}=studio(p);
    const at=beat=>ctx.currentTime=s.anchorTime+s.map.seconds(beat);
    try{
      s.start(true);s.noteOn('a',60,96,a);
      at(.25);s.sustain('pedal',true,a);s.control(a,cc(0,66,127));
      at(.5);s.control(a,cc(0,121));assert.ok(s.live.has('a'));
      at(.75);s.sustain('pedal',true,a);s.noteOn('b',65,85,p.tracks[1]);
      at(1);s.control(a,cc(0,k));at(2);s.sustain('pedal',false,a);s.stop(false);
      const q=round(s.p);
      assert.deepEqual(notes(q).map(n=>[E.keyUp(n),n.endTime,n.offMode]),Array(2).fill([1,k===120?1:2,k]));
      for(const f of [0,1]){
        const bytes=M.write(q,f);
        assert.equal(messages(bytes).filter(([,s,num])=>s===176&&num===k).length,1);
        assert.deepEqual(offs(bytes),[]);
        assert.deepEqual(notes(read(bytes).project).map(n=>[E.keyUp(n),n.endTime]),Array(2).fill([1,k===120?1:2]));
      }
    }finally{s.stop();}
  }
});

test('Deleting a bar removes one-shot release commands. A slice starting in their tail keeps the pedal, not the old command',()=>{
  const B=require('../js/global-time'),R=require('../js/midi-region');
  for(const k of allModes){
    const p=P.create(),t=p.tracks[0];
    t.notes=[note(60,10)];t.events=[cc(5,k)];
    const q=B.edit(p,B.plan(p,{action:'delete',bar:2,count:1})).project;
    assert.deepEqual(q.tracks[0].events,[]);assert.equal(sound(q),6);
  }
  for(const k of modes){
    const p=read(smf([on(),ctrl(24,64,127),ctrl(72,k),ctrl(192,121),rest])).project;
    const q=R.cut(p,{start:1.5,end:3.5});
    assert.equal(notes(q).length,1);
    assert.equal(notes(q)[0].endTime,1.5);
    for(const f of [0,1]){
      const bytes=M.write(q,f);
      assert(!messages(bytes).some(([,s,num])=>s===176&&num===k));
      assert.equal(offs(bytes).length,1);
      assert.equal(notes(read(bytes).project)[0].endTime,1.5);
    }
  }
});

test('MIDI 1.0 UMP channel voice and MIDI 2.0 controllers release the same key at the same beat',()=>{
  for(const k of allModes)for(const midi1 of [true,false]){
    const cc=(number,value=0)=>midi1?[0x23b50000|(number<<8)|value]:[0x43b50000|(number<<8),value===127?0xffffffff:value<<25];
    const words=[0x00400000,0x003003c0,0x00400000,0xf0200000,0,0,0,
      0x00400000,...(midi1?[0x23953c60]:[0x43953c00,0xc0000000]),
      0x004001e0,...cc(64,127),0x004001e0,...cc(k,k===126?4:0),
      0x004003c0,...cc(121),0x004003c0,0xf0210000,0,0,0];
    const buffer=new ArrayBuffer(8+words.length*4),data=new DataView(buffer);
    new Uint8Array(buffer).set(Buffer.from('SMF2CLIP'));
    words.forEach((w,i)=>data.setUint32(8+i*4,w));
    const p=round(U.read(buffer,'Modes').project),n=notes(p)[0];
    assert.deepEqual([E.keyUp(n),n.endTime,n.offMode],[1,k===120?1:2,k]);
  }
});

test('GM1 reset preserves sound and effect controllers, channel volume / pan LSB and the full resolution of a sliced lane',()=>{
  const C=require('../js/curve-tools'),R=require('../js/midi-region');
  const kept=[0,32,7,39,10,42,...Array.from({length:10},(_,i)=>70+i),91,92,93,94,95];
  const cleared=[1,11,64,65,66,67,98,99,100,101];
  const p=P.create(),t=p.tracks[0];t.channel=0;t.notes=[note()];
  const raw=(103<<25)>>>0;
  t.events=[...kept.map(k=>cc(.125,k,k===74?103:40)),...cleared.map(k=>cc(.25,k,98)),
    cc(.375,122,127),cc(.5,121)];
  t.events.find(e=>e.number===74).midi2=raw+987;
  const {s}=studio(p);
  const curve=s.automation.lanes.get(t),snapshot=curve.at(1);
  const ids=kept.concat(cleared).map(k=>'cc:'+k);
  const lines=C.points(s,t,ids);
  for(const k of kept){
    assert.equal(snapshot.cc[k],k===74?103:40);
    assert(!lines.get('cc:'+k).some(p=>p.reset));
  }
  for(const k of cleared){
    assert.equal(snapshot.cc[k],undefined);
    assert(lines.get('cc:'+k).some(p=>p.reset));
  }
  assert.equal(snapshot.cc[122],127);
  const port=new Port({send(){}});port.prepare(s);port.seek(1,Infinity);
  assert(!port.initial.some(d=>d[0]===176&&d[1]>=120));
  for(const k of kept)assert(port.initial.some(d=>d[0]===176&&d[1]===k&&d[2]===snapshot.cc[k]));
  const q=R.cut(p,{start:1,end:2}),events=q.tracks.flatMap(t=>t.events);
  assert.equal(events.find(e=>e.type==='cc'&&e.number===74).midi2,raw+987);
  assert(!events.some(e=>e.type==='cc'&&e.number>=120));
  for(const k of [70,74,79,91,93,95])assert(events.some(e=>e.number===k&&e.value===snapshot.cc[k]));
  for(const f of [0,1]){
    const q=read(M.write(p,f)).project,end=E.compile(q).lanes.get(q.tracks[0]).at(1);
    for(const k of kept)assert.equal(end.cc[k],snapshot.cc[k]);
  }
});

test('An earlier mode edit never leaves a scheduled release that would truncate a new attack on the same key',()=>{
  for(const k of allModes){
    const p=P.create(),t=p.tracks[0];
    t.notes=[note(60,2),{...note(60,3),startTime:1.5,release:28}];
    t.events=[cc(1,k)];
    const {s}=studio(p);
    for(const f of [0,1]){
      const bytes=M.write(p,f),q=read(bytes);
      assert.deepEqual(notes(q.project).map(n=>n.endTime),[1,3]);
      assert.deepEqual(offs(bytes),[[3*p.ppq,128,60,28]]);
      assert(!q.project.smf?.orphanOffs?.length);
    }
    assert.equal(t.notes[0].endTime,2);
    t.events=[];s.commit();
    assert.equal(offs(M.write(s.p,0)).length,2);
    s.history();assert.equal(offs(M.write(s.p,0)).length,1);
    const original=smf([on(),[96,128,60,33],ctrl(0,k),on(),[96,128,60,27],rest]);
    assert.deepEqual(messages(M.write(round(read(original).project),0)),messages(original));
  }
});
