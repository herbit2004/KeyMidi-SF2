'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi'),R=require('../js/midi-region');
const note=(startTime=0,endTime=2,midiNote=60)=>({startTime,endTime,midiNote,velocity:84,release:37});
const cc=(beat,value,number=7)=>({type:'cc',beat,number,value});
const part=(channel,level,volume,opts={})=>P.track('0:0',channel||0,{name:'part '+channel,channel,level,
  notes:[note(0,2,60+(channel||0))],events:volume==null?[]:[cc(0,volume)],...opts});
const doc=(...tracks)=>({...P.create(),tracks});
const volume=t=>t.events.filter(e=>e.type==='cc'&&e.number===7).map(e=>e.value);
const levels=p=>p.tracks.map(volume);
const roundTrip=(p,f)=>M.read(M.write(p,f).buffer,'Test').project;
const balanced=p=>M.exchange(p,{mix:true});
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' / '+b);
const fixture=()=>doc(part(0,1.76,121,{transpose:2}),part(1,1.61,119),part(2,1.27,107,{patch:'0:32'}));

test('One square-law CC7 factor preserves the part balance, transpose and all key velocities, raw mode is untouched',()=>{
  const p=fixture(),before=JSON.stringify(p);
  const saved=balanced(p),hard=M.exchange(p,{mix:true,balance:false}),raw=M.exchange(p,{balance:true});
  close(saved.volume.factor,127/(121*Math.sqrt(1.76)));
  close(saved.volume.db,-4.0695193307027235);
  assert.equal(saved.volume.balance,true);assert.equal(hard.volume.balance,false);assert.equal(raw.volume,undefined);
  assert.deepEqual(saved.volume.affected.map(({t,peak})=>[t.name,Math.round(peak)]),[['part 0',161],['part 1',151]]);
  assert.equal(saved.warnings.length,0);assert(hard.warnings.some(x=>x.includes('127')));
  for(const f of [0,1]){
    const q=roundTrip(saved.project,f);
    assert.deepEqual(levels(q),[[127],[119],[95]]);
    assert.deepEqual(levels(roundTrip(hard.project,f)),[[127],[127],[121]]);
    assert.deepEqual(M.write(raw.project,f),M.write(p,f));
    assert.deepEqual(q.tracks.map(t=>t.notes[0].midiNote),[62,61,62]);
    for(const t of q.tracks)assert.deepEqual(t.notes.map(n=>[n.velocity,n.release,n.startTime,n.endTime]),[[84,37,0,2]]);
  }
  assert.equal(JSON.stringify(p),before);
});
test('Per-track ZIP uses the same scale in every file, including an ordinary part with implicit volume',()=>{
  const p=fixture();p.tracks.push(part(3,1),part(9,1,undefined,{patch:'128:0'}));
  const before=JSON.stringify(p);
  for(const balance of [true,false]){
    const opts={mix:true,balance};
    const mix=M.exchange(p,opts),parts=R.exportParts(p,opts);
    assert.equal(parts.length,5);
    const actual=parts.map(row=>{close(row.volume.factor,mix.volume.factor);return volume(roundTrip(row.project,1).tracks[0]);});
    assert.deepEqual(actual,levels(mix.project));
    assert.deepEqual(actual[4],balance?[100]:[]);
    assert.equal(parts[2].source,p.tracks[2]);
  }
  const raw=R.exportParts(p);assert(raw.every(item=>!item.volume));
  assert.deepEqual(raw.map(({project})=>volume(project.tracks[0])),levels(p));
  assert.equal(JSON.stringify(p),before);
});
test('CC7 and CC39 scale together, preserving positive low steps, explicit zero, bends, CC11 and velocities',()=>{
  const p=doc(part(0,2,null,{events:[cc(0,72),cc(.5,120),cc(.75,61),cc(1,0),cc(1.25,127)]}),
    part(1,.5,null,{events:[cc(0,1),cc(.1,0),cc(.2,88,11),cc(.3,57,39),{beat:.4,type:'bend',value:-821}]}));
  const data=balanced(p),q=roundTrip(data.project,1);
  close(data.volume.factor,Math.SQRT1_2);
  assert.deepEqual(levels(q),[[72,120,61,0,127],[1,0]]);
  const other=t=>t.events.filter(e=>e.type==='bend'||[11,39].includes(e.number)).map(e=>[e.type,e.beat,e.number,e.value]);
  const unchanged=other(p.tracks[1]);
  unchanged.find(e=>e[2]===39)[3]=29; // 57 × sqrt(0.5) × sqrt(0.5)
  assert.deepEqual(other(q.tracks[1]),unchanged);
  const lane=P.events.compile(q).lanes.get(q.tracks[0]);
  assert.equal(lane.at(.49).cc[7],72);assert.equal(lane.at(.5).cc[7],120);
});
test('Only selected channels and the half-open clip or beat range determine headroom, including chased levels and folder gain',()=>{
  const a=part(0,1.25,null,{events:[cc(0,127),cc(.75,70),cc(3,127)],notes:[note(1,2.5)]});
  const b=part(1,2,127,{notes:[note(0,4)],mute:true});
  const p=doc(a,b);P.folders.create(p,'Keys',[a]).level=1.6;
  const before=JSON.stringify(p);
  close(balanced(R.scope(p,'current',{current:a})).volume.factor,Math.SQRT1_2);
  for(const raw of [
    R.scope(p,'time',{start:1,end:3,tracks:[a]}),
    R.scope(p,'clips',{clips:[{t:a,start:1,end:3,notes:a.notes}]}),
    R.scope(p,'notes',{notes:new Set(a.notes)})]){
    const item=balanced(raw);
    assert.equal(item.volume,undefined);
    assert.deepEqual(levels(item.project),[[99]]);
  }
  const picked=R.scope(p,'time',{start:1,end:3});
  assert.equal(M.exchange(picked,{mix:true,audible:true}).volume,undefined);
  assert.equal(R.exportParts(picked,{mix:true,audible:true})[0].volume,undefined);
  assert.equal(balanced(picked).volume.affected[0].t.name,b.name);
  const inRange=R.cut(p,{tracks:[a],start:1,end:3.5});
  close(balanced(inRange).volume.factor,Math.SQRT1_2);
  assert.equal(JSON.stringify(p),before);
});
test('A controller-only or muted source contributes automation once, using the sounding track fader',()=>{
  const owner=part(1,.5,111,{notes:[],mute:true,name:'CC'});
  const strings=part(1,1.6,null,{name:'Strings'});
  const bass=part(2,1,97);
  const p=doc(owner,strings,bass),before=JSON.stringify(p);
  for(const audible of [true,false]){
    const mixed=M.exchange(p,{mix:true,audible});
    close(mixed.volume.factor,127/(111*Math.sqrt(1.6)));
    assert.deepEqual(mixed.volume.affected.map(x=>x.t.name),['Strings']);
    assert.deepEqual(levels(mixed.project).flat(),[127,88]);
  }
  assert.deepEqual(levels(balanced(R.pick(p,[strings,bass])).project),[[127],[88]]);
  assert.equal(JSON.stringify(p),before);
});
test('An opening controller before an attack only initializes it. An ordered attack that precedes CC7 still receives the fader',()=>{
  const t=part(1,2,undefined,{events:[cc(.875,80)],notes:[note(1,2)]}),p=doc(t);
  const set=balanced(p);
  assert(!set.volume&&!set.warnings.length);
  assert.deepEqual(levels(set.project),[[127,113]],'Silent placeholder must not lower the other channels');
  t.events=[{...cc(0,80),midiOrder:[0,2]}];t.notes=[{...note(0,1),onOrder:[0,1]}];
  for(const f of [0,1]){
    const early=balanced(p),q=roundTrip(early.project,f),n=q.tracks[0].notes[0];
    close(early.volume.factor,Math.SQRT1_2);
    const lane=P.events.compile(q).lanes.get(q.tracks[0]);
    assert.equal(lane.at(0,n.onOrder).cc[7],127);
    assert.equal(lane.at(.1).cc[7],80);
  }
  t.notes[0].onOrder=[0,3];
  assert.equal(balanced(p).volume,undefined);
  assert.deepEqual(levels(balanced(p).project),[[113]]);
});
test('Common scaling does not exhaust GM channels for otherwise shareable automatic parts',()=>{
  const p=doc(part(0,2,127),...Array.from({length:16},(_,i)=>part(null,1,null,{notes:[note(i,i+.25,51+i)]})));
  const before=JSON.stringify(p),mix=balanced(p);
  for(const f of [0,1]){
    const q=roundTrip(mix.project,f);
    assert.equal(q.tracks.flatMap(t=>t.notes).length,17);
    assert(q.tracks.every(t=>t.channel!==9));
    for(const t of q.tracks)assert(volume(t).every(v=>v===(t.channel===0?127:90)));
  }
  assert.equal(JSON.stringify(p),before);
});
