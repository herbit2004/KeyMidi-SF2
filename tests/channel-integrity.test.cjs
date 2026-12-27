'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Project=global.Project=require('../js/project'),Midi=global.Midi=require('../js/midi');
const Session=require('../js/session'),Port=require('../js/devices'),Region=require('../js/midi-region');
global.bound=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const fail=m=>{throw Error(m);};
const session=p=>new Session({silence(){},ctx:{currentTime:0}},()=>{},fail,p);
const json=p=>Project.parse(JSON.parse(Project.json(p)));
const library=fs.readFileSync(path.resolve(__dirname,'../js/library.js'),'utf8');
function choose(s,mode,index,key){
  const font={id:'fixture',filename:'fixture.sf2'};
  const select=vm.runInNewContext(library+'\nselectPreset',{s,Project,audio:{font},fontFor:()=>font,
    needsBank:()=>false,roll:{focusTrack(){}},requestAnimationFrame(){}});
  select(mode,index,font,{key});
}

// Short hand-built test events. Independent of both SMF.read and SMF.write.
function input(...rows){
  const chunks=rows.flatMap(row=>{
    assert.ok(row.every(e=>e[0]>=0&&e[0]<128));
    const data=row.flat().concat(0,255,47,0);
    assert.ok(data.length<256);
    return [77,84,114,107,0,0,0,data.length,...data];
  });
  const bytes=Uint8Array.from([77,84,104,100,0,0,0,6,0,+(rows.length>1),0,rows.length,0,96,...chunks]);
  return Midi.read(bytes.buffer,'Channel QA').project;
}
// Decode only the channel records in the writer's explicit-status stream.
// Preserve MTrk order on tied ticks, as an independent sequencer would.
function records(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out=[];
  let i=14;
  const read=()=>v.getUint8(i++);
  const variable=()=>{let b,n=0;do{b=read();n=n*128+(b&127);}while(b>127);return n;};
  for(let k=0;k<v.getUint16(10);k++){
    assert.equal(v.getUint32(i),0x4d54726b);
    const end=i+8+v.getUint32(i+4);i+=8;
    let tick=0;
    while(i<end){
      tick+=variable();
      const status=read();
      if(status===255){read();const n=variable();i+=n;continue;}
      assert.ok(status>=128&&status<240);
      const data=[status,read()];if(![12,13].includes(status>>4))data.push(read());
      out.push({k,tick,data});
    }
    assert.equal(i,end);
  }
  assert.equal(i,bytes.length);
  return out.sort((a,b)=>a.tick-b.tick);
}
const stream=(p,f)=>records(Midi.write(p,f)).map(m=>m.data);
function hardware(p,begin=0,until=99){
  const sent=[],out=new Port({send:d=>sent.push(Array.from(d))},fail);
  out.prepare(session(p));out.seek(begin,Infinity);out.schedule(until,0,Project.clock(p),0);
  return sent;
}
const sorted=rows=>rows.sort((a,b)=>a[0]-b[0]);
function attacks(stream,raw=false){
  const channels=Array.from({length:16},()=>({msb:0,lsb:0,bank:0,program:0})),rows=[];
  for(const [status,a,b] of stream){
    const ch=status&15,kind=status>>4,state=channels[ch];
    if(kind===11&&a===0)state.msb=b;
    if(kind===11&&a===32)state.lsb=b;
    if(kind===12){state.bank=state.msb*128+state.lsb;state.program=a;}
    if(kind===9&&b)rows.push([a,(ch===9&&!raw?128:state.bank)+':'+state.program]);
  }
  return sorted(rows);
}
function local(p){
  const s=session(p);
  return sorted(p.tracks.flatMap(t=>t.notes.filter(n=>!n.muted&&n.velocity).map(n=>{
    const lane=s.automation.lanes.get(t);
    return [n.midiNote,s.program(t,lane.expression(n.startTime,n.endTime,b=>b,n)?.initial)];
  })));
}
function verify(p,expected){
  const q=json(p);
  assert.deepEqual(local(q),expected,'local onset program');
  assert.deepEqual(attacks(hardware(q)),expected,'simulated MIDI port');
  for(const f of [0,1]){
    assert.deepEqual(attacks(stream(q,f)),expected,'independent SMF '+f+' decoder');
    assert.deepEqual(local(Midi.read(Midi.write(q,f).buffer).project),expected,'re-import '+f);
  }
}
const shared=()=>input([[0,176,0,1],[0,176,32,2]],[[0,192,6]],[[0,144,59,88],[96,128,59,13]]);
test('Shared Bank Select and PC survive all six editor permutations, including controls-only MTrks',()=>{
  for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
    const p=shared();p.tracks=order.map(i=>p.tracks[i]);
    const before=JSON.stringify(p);
    verify(p,[[59,'130:6']]);
    for(const f of [0,1])assert.deepEqual(stream(p,f),[[176,0,1],[176,32,2],[192,6],[144,59,88],[128,59,13]]);
    assert.equal(JSON.stringify(p),before);
    assert.equal(new DataView(Midi.write(p,1).buffer).getUint16(10),3,'retain the three original channel chunks, without adding a conductor');
  }
});
test('Pending MSB / LSB wait for the next PC. Editing both bank and program updates the first attack only',()=>{
  const p=input([[0,176,0,1],[0,176,32,2],[0,192,6],[0,176,32,9],[0,144,60,70],[48,128,60,0],
    [0,176,0,0],[0,192,13],[0,144,70,71],[48,128,70,0]]);
  assert.deepEqual(p.tracks.map(t=>t.patch),['130:6','9:13']);
  verify(p,[[60,'130:6'],[70,'9:13']]);
  const s=session(p);
  p.tracks[0].events[1].value=12;p.tracks[0].events[2].value=40;s.commit();
  verify(s.p,[[60,'140:40'],[70,'9:13']]);
  s.history();verify(s.p,[[60,'130:6'],[70,'9:13']]);
  s.history(true);verify(s.p,[[60,'140:40'],[70,'9:13']]);
});
test('Implicit GM defaults are omitted from raw SMF but chased on live ports. A late PC never moves to zero',()=>{
  const p=input([[96,192,46]],[[0,144,55,90],[48,128,55,0],[48,144,76,70],[48,128,76,0]]);
  verify(p,[[55,'0:0'],[76,'0:46']]);
  for(const f of [0,1]){
    const changes=records(Midi.write(p,f)).filter(m=>[11,12].includes(m.data[0]>>4));
    assert.deepEqual(changes.map(m=>[m.tick,...m.data]),[[96,192,46]]);
  }
  const raw=input([[0,176,32,2],[0,144,60,70],[48,128,60,0]]);
  for(const f of [0,1])assert.deepEqual(stream(raw,f),[[176,32,2],[144,60,70],[128,60,0]]);
  assert.deepEqual(hardware(raw).slice(0,3),[[176,0,0],[176,32,0],[192,0]]);
  choose(session(raw),'change',0,'257:13');
  verify(raw,[[60,'257:13']]);
  assert.deepEqual(stream(raw,1).slice(0,3),[[176,0,2],[176,32,1],[192,13]]);
});
test('A same-tick PC after a note remains later, including when the owner is muted, reassigned or deleted',()=>{
  const p=input([[0,176,7,90]],[[0,144,55,90],[48,128,55,0]],[[0,192,46]],[[0,144,74,70],[48,128,74,0]]);
  const want=[[55,'0:0'],[74,'0:46']];
  verify(Region.pick(p,p.tracks.filter((t,i)=>i!==2)),want);
  p.tracks.reverse();
  verify(p,want);
  p.tracks[1].mute=true;
  const q=Midi.exchange(p,{audible:true}).project;
  verify(q,want);
  for(const f of [0,1])assert.equal(stream(q,f).filter(([s])=>s===192).length,1);
  const s=session(p),[owner]=p.tracks.splice(1,1);
  s.transferChannel(owner);s.commit();verify(p,want);
  s.history();assert.equal(s.p.tracks.length,4);verify(s.p,want);
});
const split=()=>input([[0,176,0,1],[0,176,32,2],[0,192,6],[0,176,7,76],[0,176,64,127],[0,176,101,0],[0,176,100,0],
  [0,176,96,0],[0,144,57,80],[48,128,57,12],[0,176,64,0],[0,176,0,0],[0,192,11],[0,224,0,88],
  [0,144,67,95],[48,128,67,0]]);
test('Split a channel from either side, restore the old lane once on rejoin and respect recording lock',()=>{
  for(const index of [0,1])for(const channel of [null,3]){
    const p=split(),s=session(p),part=p.tracks[index],sibling=p.tracks[1-index];
    const want=[[57,'130:6'],[67,'2:11']],before=json(p);
    const old=s.automation.lanes.get(part).events;
    s.recording=true;assert.equal(s.setChannel(part,channel),false);s.recording=false;
    assert.equal(s.setChannel(part,-1),false);assert.equal(s.setChannel(part,0),false);
    assert.equal(s.setChannel(part,channel),true);s.commit();
    assert.equal(part.channel,channel);assert.equal(sibling.channel,0);
    assert.deepEqual(part.events,old);assert.deepEqual(sibling.events,old);
    assert.notEqual(part.events[0],sibling.events[0]);
    const changed=json(p);
    verify(changed,want);
    assert.deepEqual(changed.tracks.map(t=>Project.events.compile(changed).lanes.get(t).at(.75).range),[2.01,2.01]); // CC96 increments RPN 0 by one cent.
    assert.notEqual(...Midi.assign(p.tracks).values());
    assert.equal(s.setChannel(part,0),true);s.commit();
    verify(p,want);assert.equal(s.automation.lanes.get(part).events.length,old.length);
    assert.equal(stream(p,1).filter(d=>d[0]===176&&d[1]===96).length,1);
    s.history();assert.deepEqual(json(s.p),changed);
    s.history();assert.deepEqual(json(s.p),before);
  }
});
test('Changing an imported part keeps the unedited voice and the two independent expression streams',()=>{
  const p=split(),s=session(p),old=p.tracks[0];
  choose(s,'change',0,'0:24');
  assert.equal(old.channel,null);assert.equal(old.midiSource,undefined);
  assert.equal(old.events.some(e=>e.type==='program'||[0,32].includes(e.number)),false);
  assert.deepEqual(old.events.filter(e=>e.number===64).map(e=>e.value),[127,0]);
  assert.deepEqual(old.events.filter(e=>e.type==='bend').map(e=>e.value),[3072]);
  verify(p,[[57,'0:24'],[67,'2:11']]);
  const cc=old.events.find(e=>e.number===7);
  cc.value=36;s.commit();
  assert.equal(p.tracks[1].events.find(e=>e.number===7).value,76);
  s.history();s.history();verify(s.p,[[57,'130:6'],[67,'2:11']]);
});
test('Choosing a displayed preset after an edited PC really changes the voice. Moving to another split part uses the destination onset',()=>{
  let p=split(),s=session(p);
  p.tracks[0].events.find(e=>e.type==='program').value=20;s.commit();
  verify(p,[[57,'130:20'],[67,'2:11']]);
  choose(s,'change',0,'130:6');
  verify(p,[[57,'130:6'],[67,'2:11']]);
  p=split();s=session(p);
  s.selected.add(p.tracks[0].notes[0]);choose(s,'move',0,'2:11');
  verify(p,[[57,'2:11'],[67,'2:11']]);
  assert.equal(s.current.channel,null);assert.equal(s.undoList.length,1);
  s.history();verify(s.p,[[57,'130:6'],[67,'2:11']]);
});
test('GM drum kit programs keep raw Bank 128 and pending bank when seeking past a kit change',()=>{
  const p=input([[0,185,0,1],[0,185,32,0],[0,201,8],[0,153,36,100],[24,185,32,9],[0,201,16],
    [0,153,40,75],[24,185,32,7],[24,201,18],[0,153,42,88],[24,137,42,0],[0,137,40,0],[0,137,36,0]]);
  verify(p,[[36,'128:8'],[40,'128:16'],[42,'128:18']]);
  const raw=[[36,'128:8'],[40,'137:16'],[42,'135:18']];
  for(const f of [0,1])assert.deepEqual(attacks(stream(p,f),true),raw);
  assert.deepEqual(attacks(hardware(p,.625),true),raw);
  assert.deepEqual(Midi.preset('128:8',9),[[185,0,0],[185,32,0],[201,8]],'authored kit uses GM default bank');
  choose(session(p),'change',0,'128:24');
  assert.throws(()=>Midi.write(p,1),/鼓组|drum/i);
});
test('Raw exports ignore strip mix. Applied folder and track levels affect CC7 once. Conflicting strips require separate channels',()=>{
  const p=split(),g=Project.folders.create(p,'Pair',p.tracks);
  g.level=.5;
  for(const t of p.tracks)Object.assign(t,{level:.5,pan:.5,roomSend:.5,chorusSend:.25,transpose:2});
  const before=JSON.stringify(p);
  for(const f of [0,1]){
    assert.deepEqual(stream(Midi.exchange(p).project,f),stream(p,f));
    const mixed=stream(Midi.exchange(p,{mix:true}).project,f);
    assert.deepEqual(attacks(mixed),[[59,'130:6'],[69,'2:11']]);
    for(const [k,v] of [[7,38],[10,96],[91,64],[93,32]])
      assert.deepEqual(mixed.filter(d=>d[0]===176&&d[1]===k),[[176,k,v]]);
  }
  assert.equal(JSON.stringify(p),before);
  p.tracks[1].level=.9;assert.throws(()=>Midi.exchange(p,{mix:true}),/混音|mix/i);
  const s=session(p);s.setChannel(p.tracks[1],3);s.commit();
  assert.doesNotThrow(()=>Midi.exchange(p,{mix:true}));
});
test('Subset and stem exports borrow controls once without moving a PC past simultaneous attacks',()=>{
  const p=input([[0,144,55,90],[48,128,55,0]],[[0,192,46]],[[0,144,74,70],[48,128,74,0]]);
  const want=[[55,'0:0'],[74,'0:46']];
  p.tracks.reverse();
  const before=JSON.stringify(p),q=Region.pick(p,p.tracks.filter(t=>t.notes.length));
  verify(q,want);
  const stems=Region.exportParts(p).filter(x=>x.source.notes.length);
  assert.equal(stems.length,2);
  for(const {source,project} of stems){
    verify(project,want.filter(([n])=>source.notes.some(x=>n===x.midiNote)));
    for(const f of [0,1])assert.equal(stream(project,f).filter(d=>d[0]===192).length,1);
  }
  assert.equal(JSON.stringify(p),before);
});
test('Cutting before a late first PC chases pending bank data without sounding the future preset early',()=>{
  const p=input([[0,176,0,1],[0,176,32,8],[96,192,46]],[[48,144,55,90],[24,128,55,0],[24,144,76,70],[48,128,76,0]]);
  verify(p,[[55,'0:0'],[76,'136:46']]);
  const q=Region.cut(p,{start:.25,end:1.5});
  verify(q,[[55,'0:0'],[76,'136:46']]);
  assert.deepEqual(attacks(hardware(p,.25)),[[55,'0:0'],[76,'136:46']]);
});
