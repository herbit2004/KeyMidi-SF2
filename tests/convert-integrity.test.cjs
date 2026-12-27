'use strict';
// All fixtures use synthetic single-key events. Check raw order as well
// as the editor round trip, without relying on archived notes as ground truth.
const {test}=require('node:test'),assert=require('node:assert/strict'),{smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const E=P.events,S=require('../js/session'),R=require('../js/midi-region');
const on=(tick,v,ch=0,key=60)=>[tick,144|ch,key,v],up=(tick,v,ch=0,key=60)=>[tick,128|ch,key,v];
const cc=(tick,k,v,ch=0)=>[tick,176|ch,k,v],msg=(type,bytes,tick=0)=>[tick,255,type,bytes.length,...bytes];
const name=(s,type=3)=>msg(type,[...Buffer.from(s)]),port=id=>msg(33,[id]),prefix=id=>msg(32,[id]);
const read=b=>M.read(b instanceof ArrayBuffer?b:b.buffer,'Test').project;
const save=(p,f=0)=>M.write(M.exchange(p).project,f);
const round=(p,f=0)=>read(save(p,f));
const disk=p=>P.parse(JSON.parse(P.json(p)));
const session=p=>new S({silence(){}},()=>{},()=>{},p);
const keys=p=>p.tracks.flatMap(t=>t.notes.map(n=>[t.midiPort||0,n.midiNote,n.velocity,
  Math.round(n.startTime*96),Math.round(E.keyUp(n)*96),n.release||0])).sort((a,b)=>a[2]-b[2]);
const voice=b=>scan(b).filter(e=>e.status<240).map(e=>[e.tick,e.status,...e.data]);
const tags=(b,m)=>scan(b).filter(e=>e.meta===m).map(e=>e.data);
const bytes=b=>Uint8Array.from(new Uint8Array(b));
const labelRows=p=>p.tracks.filter(t=>t.notes.length).map(t=>[t.channel,t.name]).sort((a,b)=>a[0]-b[0]);

test('Tied offs retain raw velocity and zero-on encoding across A/B/A patch rows, even after row reversal',()=>{
  for(const last of [up(40,22),on(40,0)]){
    const input=smf([[on(0,70),up(2,0),[8,192,3],on(12,90),[15,192,0],on(18,80),up(40,11),last]]);
    const p=disk(read(input)),expected=keys(p);
    assert.deepEqual(save(p),bytes(input));
    for(const f of [0,1])assert.deepEqual(keys(round(p,f)),expected);
    p.tracks.reverse();assert.deepEqual(save(p),bytes(input));
    p.tracks.find(t=>t.patch==='0:3').notes[0].velocity=95;
    assert.deepEqual(voice(save(p)).slice(-2),[up(40,11),last]);
  }
});

test('Deleting a duplicate does not pull the surviving attack or key-up before expression or damper',()=>{
  const a=[on(0,90),cc(0,11,54),on(0,80),up(24,12),cc(24,64,127),up(24,20),cc(35,64,0)];
  const input=smf([a]),s=session(read(input));
  s.selected.add(s.current.notes[0]);s.remove();
  const edited=save(s.p);
  assert.deepEqual(voice(edited),[a[1],a[2],...a.slice(4)]);
  for(const f of [0,1]){
    const p=round(disk(s.p),f),t=p.tracks[0],n=t.notes[0];
    assert.equal(E.lane(t.events).at(n.startTime,n.onOrder).cc[11],54);
    assert.equal(Math.round(n.tail*96),11);
    assert.equal(n.release,20);
  }
  s.history();assert.deepEqual(save(s.p),bytes(input));
  s.history(true);assert.deepEqual(save(s.p),edited);
});

test('Replacing a deleted key at its tick cannot steal the deleted physical slot or cross an existing controller',()=>{
  for(const pair of [false,true]){
    const p=read(smf([[on(0,90),cc(0,11,54),...(pair?[on(0,80)]:[]),up(20,11),
      ...(pair?[up(40,22)]:[]),on(60,70),up(80,33)]]));
    const t=p.tracks[0];t.notes.shift();t.notes.at(-1).startTime=0;
    const events=voice(save(p));
    assert.deepEqual(events.slice(0,pair?3:2),[cc(0,11,54),...(pair?[on(0,80)]:[]),on(0,70)]);
    assert.deepEqual(keys(round(p)),keys(p));
    assert.equal(M.overlaps(M.exchange(p)),null);
  }
});

test('Duplicate CC and attack ordinals are independent of track order, other ports and SysEx',()=>{
  const b=smf([[port(7),[0,240,2,1,247],cc(0,11,50),on(0,60),cc(0,11,70),on(0,90),up(4,30),up(8,70)],
    [port(5),on(0,70),cc(0,11,31),on(0,99),up(4,20),up(8,60)]]);
  const p=read(b);
  p.tracks.reverse();for(const t of p.tracks)t.notes.reverse();
  assert.deepEqual(save(p,1),bytes(b));
  const target=p.tracks.find(t=>t.midiPort===7);
  target.events.shift();
  const file=save(p,1);
  assert.deepEqual(voice(file).slice(0,3),[on(0,60),cc(0,11,70),on(0,90)]);
  assert.deepEqual(keys(read(file)),keys(p));
});

test('Type 0 reopened and edited into a nested note can use a spare on the same port, including ZIP projection',()=>{
  const source=smf([[port(5),[0,192,21],cc(0,11,70),on(0,90),on(1,80),up(20,11),up(40,22),
    msg(33,[7],40),cc(40,11,33),on(40,99),up(50,0)]]);
  const s=session(disk(read(source)));assert.equal(M.overlaps(M.exchange(s.p)),null);
  s.current.notes[0].endTime=.5;s.commit('length');
  const before=s.snapshot().data;
  for(const f of [0,1]){
    const a=M.exchange(disk(s.p)),risk=M.overlaps(a,f);
    assert.equal(risk.count,2);assert.ok(risk.canIsolate&&risk.internal);
    assert.deepEqual(risk.addresses,[{ch:0,port:5}]);
    const b=M.isolate(a,risk);assert.equal(M.overlaps(b,f),null);
    const q=read(M.write(b.project,f));assert.deepEqual(keys(q),keys(s.p));
    const changed=q.tracks.filter(t=>t.midiPort===5);
    assert.equal(changed.length,2);
    assert.ok(changed.every(t=>t.patch==='0:21'&&t.events.some(e=>e.number===11&&e.value===70)));
    assert.equal(q.tracks.find(t=>t.midiPort===7).events[0].value,33);
  }
  const parts=R.exportParts(s.p);
  assert.equal(parts.length,2);
  const isolated=parts.map(part=>M.overlaps(part,1)?M.isolate(part):part);
  assert.equal(isolated[0].channels.size,2);
  assert.equal(isolated[1].channels.size,1);
  assert.equal(s.snapshot().data,before);
  s.history();assert.deepEqual(save(s.p),bytes(source));s.history(true);assert.equal(s.snapshot().data,before);
});

test('Format-specific checks disregard a separate, safe type 1 drum collision',()=>{
  const p=read(smf([[on(0,80,9),up(50,10,9)],[on(5,90,9),up(30,20,9)],
    [on(0,70),on(12,60),up(20,13),up(40,14)]]));
  p.tracks.find(t=>t.channel===0).notes[0].endTime=.5;
  const plan=M.exchange(p),flat=M.overlaps(plan),split=M.overlaps(plan,1);
  assert.equal(flat.canIsolate,false);assert.equal(flat.count,4);
  assert.equal(split.canIsolate,true);assert.deepEqual(split.sourceChannels,[0]);
  assert.deepEqual(keys(read(M.write(M.isolate(plan,split).project,1))),keys(p));
});

test('Spare lanes are reused by pitch and never take channel 10, a named channel, or another instrument',()=>{
  const p=read(smf([[prefix(1),name('Reserved',4),on(0,60),on(1,61),on(2,62),up(5,15),up(6,16),up(7,17),
    on(20,70,0,61),on(21,71,0,61),up(24,25,0,61),up(27,27,0,61)]]));
  const n=p.tracks[0].notes;n[0].endTime=12/96;n[1].endTime=10/96;n[3].endTime=.5;
  const plan=M.exchange(p),risk=M.overlaps(plan);
  assert.equal(risk.routes.length,2);
  assert.deepEqual(risk.routes.map(r=>r.to),[2,3]);
  const out=M.isolate(plan,risk);
  assert.deepEqual(keys(round(out.project)),keys(p));
  assert.equal(M.overlaps(out),null);
  for(const ch of Array.from({length:13},(_,i)=>i+2))p.tracks.push(P.track('0:0',ch,{channel:ch,notes:[{midiNote:61,velocity:75,startTime:0,endTime:1}]}));
  assert.equal(M.overlaps(M.exchange(p)).canIsolate,false);
});

test('Kit/packet/cross-source constraints veto unsafe reassignment without mutating the source',()=>{
  for(const type of ['kit','packet','foreign','gm2']){
    const ch=type==='kit'?9:0;
    const init=type==='packet'?[[0,240,2,1,247]]:type==='gm2'?[cc(0,0,120),[0,192,0]]:[];
    const p=read(smf([[...init,on(0,90,ch),on(8,80,ch),up(16,3,ch),up(24,9,ch)]]));
    const notes=p.tracks[0].notes;notes[0].endTime=.5;
    if(type==='foreign')notes[0].offSource=1;
    const before=JSON.stringify(p),plan=M.exchange(p),risk=M.overlaps(plan);
    assert.ok(risk&&!risk.canIsolate,type);
    assert.throws(()=>M.isolate(plan,risk));assert.equal(JSON.stringify(p),before);
  }
});

test('Only the first track supplies a sequence title. FF20 + FF04 retains legacy bytes, labels and true descriptions',()=>{
  const raw=[0xd6,0xd0,0xce,0xc4];
  const input=smf([[name('Title'),msg(127,[1,4]),msg(5,[65],2)],
    [msg(3,raw),name('Description',4),on(12,70),up(24,17)],
    [name('B'),cc(0,11,70),on(16,80,1),up(25,18,1)]]);
  const p=read(input),flat=save(disk(p)),q=read(flat);
  assert.deepEqual(save(p,1),bytes(input));
  assert.deepEqual(tags(flat,3),[[...Buffer.from('Title')]]);
  assert.deepEqual(labelRows(q),[[0,'中文'],[1,'B']]);
  assert.ok(tags(flat,4).some(v=>String(v)===String(raw)));
  assert.ok(tags(flat,4).some(v=>Buffer.from(v).toString()==='Description'));
  assert.deepEqual(save(disk(q)),flat);
  const again=save(round(q,1));
  assert.deepEqual(tags(again,3),tags(flat,3));
  assert.equal(tags(again,4).length,tags(flat,4).length);
  assert.deepEqual(labelRows(read(again)),labelRows(q));
  q.tracks.find(t=>t.channel===1).name='Rename';
  const changed=save(disk(q));
  assert.deepEqual(tags(changed,3),tags(flat,3));
  assert.deepEqual(labelRows(read(changed)),[[0,'中文'],[1,'Rename']]);
});

test('A channel prefix for a label never leaks into private metadata, text, a lyric or SysEx',()=>{
  const p=read(smf([[name('Title'),msg(127,[1],1),msg(1,[2],2),msg(5,[3],3),[4,240,2,1,247]],
    [name('A'),on(12,80),up(40,10)],[name('B'),on(15,70,1),up(30,11,1)]]));
  const out=save(p),labels=[];
  let channel;
  for(const e of scan(out)){
    if(e.status<240)channel=undefined;
    else if(e.meta===32)channel=e.data[0];
    else if(e.meta===4)labels.push([channel,e.data[0]]);
    else if([1,5,127].includes(e.meta)||e.status===240)assert.equal(channel,undefined);
  }
  assert.deepEqual(labels,[[0,65],[1,66]]);
  assert.deepEqual(labelRows(read(out)),[[0,'A'],[1,'B']]);
});

test('Shared channel keeps both descriptions, reports ambiguity and offers separate original tracks',()=>{
  const input=smf([[name('Title')],[name('A'),on(0,70),up(8,0)],[name('B'),on(12,80),up(24,1)]]);
  const p=read(input),plan=M.exchange(p);
  assert.equal(M.overlaps(plan),null);
  assert.deepEqual(M.nameConflicts(plan),[0]);
  const flat=M.write(plan.project,0),q=M.read(flat.buffer);
  assert.equal(q.project.tracks[0].name,'');
  assert.ok(q.warnings.some(w=>w.includes('乐器名称')));
  assert.deepEqual(tags(flat,4),[[65],[66]]);
  assert.deepEqual(save(q.project),flat);
  assert.deepEqual(save(p,1),bytes(input));
});

test('Explicit port merge does not reintroduce removed devices or cable numbers via archived names',()=>{
  for(const route of [port,id=>name('Device'+id,9)]){
    const p=read(smf([[name('Song')],[route(1),name('A'),on(0,70),up(18,30)],[route(2),name('B'),on(3,80),up(9,31)]]));
    const plan=M.ports.collapse(M.exchange(p)),out=M.write(plan.project,0);
    assert.deepEqual(tags(out,33),[]);assert.deepEqual(tags(out,9),[]);
    assert.deepEqual(labelRows(read(out)),[[0,'A'],[1,'B']]);
    assert.deepEqual(tags(out,3),[[...Buffer.from('Song')]]);
  }
});

test('Single-key edits exhaust all 729 attack/release time combinations before either format is saved',()=>{
  const src=smf([[on(0,60),cc(0,11,65),on(0,70),on(2,80),up(4,10),up(5,20),up(6,30)]]);
  for(let id=0;id<729;id++){
    const p=read(src),notes=p.tracks[0].notes;
    let code=id;
    for(const n of notes){
      n.startTime=(code%3)/96;code=Math.floor(code/3);
      n.endTime=(4+(code%3))/96;code=Math.floor(code/3);
    }
    if(id%2)notes.reverse();
    const a=M.exchange(p),risk=M.overlaps(a),b=risk?M.isolate(a,risk):a;
    assert.equal(M.overlaps(b),null,'unresolved '+id);
    for(const f of [0,1])assert.deepEqual(keys(read(M.write(b.project,f))),keys(p),'case '+id+', format '+f);
  }
});

test('An edited nested note in a previously merged file can be isolated without renaming the sequence',()=>{
  const original=read(smf([[name('Title')],[name('A'),on(0,90),on(1,80),up(3,35),up(8,44)],
    [name('B'),on(0,95,1),up(78,6,1)]]));
  const p=round(original);p.tracks[0].notes[0].endTime=.5;
  const out=M.write(M.isolate(M.exchange(p)).project,0);
  assert.deepEqual(tags(out,3),[[...Buffer.from('Title')]]);
  assert.deepEqual(labelRows(read(out)),[[0,'A'],[1,'B'],[2,'A']]);
  assert.deepEqual(keys(read(out)),keys(p));
});
