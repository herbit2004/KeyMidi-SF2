'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),E=P.events;
const M=global.Midi=require('../js/midi'),Session=require('../js/session');
const R=require('../js/midi-region'),Q=require('../js/select-plus');
global.bound=(n,min,max)=>Math.min(max,Math.max(min,n));
const project=rows=>M.read(smf(rows),'channel').project;
const disk=p=>P.parse(JSON.parse(P.json(p)));
const session=p=>new Session({silence(){}},()=>{},()=>{},p);
const touch=(beat,number,value=91)=>({type:'poly',beat,number,value});
const note=(midiNote,startTime=0,endTime=1)=>({midiNote,startTime,endTime,velocity:76});
const lane=(s,i=0)=>s.automation.lanes.get(s.p.tracks[i]);
const read=(p,format=1,options={mix:true})=>scan(M.write(M.exchange(disk(p),options).project,format));
const points=rows=>rows.filter(e=>(e.status>>4)===10).map(e=>[e.tick,e.status%16,...e.data]);
const keys=s=>s.p.tracks.flatMap(t=>t.events.filter(e=>e.type==='poly').map(e=>[e.beat,t.channel,e.number,e.value]));
const split=()=>project([[[24,160,60,91]],[[0,144,60,69],[96,128,60,11]]]);
test('Pressure · controller-only MTrk follows the performing track in both formats, source is untouched',()=>{
  const p=split();p.tracks[1].transpose=2;
  const original=JSON.stringify(p);
  for(const format of [0,1]){
    const events=read(p,format).filter(e=>[8,9,10].includes(e.status>>4)).sort((a,b)=>a.tick-b.tick);
    assert.deepEqual(events.map(e=>e.data),[[62,69],[62,91],[62,11]]);
    if(format)assert.deepEqual(events.map(e=>e.track),[1,0,1]);
    assert.deepEqual(points(read(p,format,{})),[[24,0,60,91]]);
  }
  assert.equal(JSON.stringify(p),original);
});
test('Pressure · simultaneous unisons use one event per output key, with port isolation and pedal tails',()=>{
  const p=project([[[1,176,64,127],[80,160,60,65],[144,176,64,0]],
    [[0,144,60,85],[48,128,60,3]],[[0,144,60,72],[96,128,60,8]],
    [[0,255,33,1,7],[0,144,60,83],[80,160,60,77],[96,128,60,4]]]);
  p.tracks[1].transpose=2;p.tracks[2].transpose=5;p.tracks[3].transpose=-12;
  assert.equal(p.tracks[1].notes[0].endTime,1.5);
  const a=M.exchange(p,{mix:true});
  assert.ok(a.warnings.some(w=>w.includes('复音触后')));
  assert.deepEqual(points(read(p)),[[80,0,62,65],[80,0,65,65],[80,0,48,77]]);
  p.tracks[2].transpose=2;
  assert.deepEqual(points(read(p)),[[80,0,62,65],[80,0,48,77]]);
  p.tracks[0].mute=true;
  assert.deepEqual(points(read(p,1,{mix:true,audible:true})),[[80,0,62,65],[80,0,48,77]]);
});
test('Pressure · independent keys that would collide are reported before a mixed export',()=>{
  const p=split(),t=p.tracks[1];
  t.transpose=2;
  p.tracks.push(P.track('0:0',2,{channel:0,notes:[note(62)]}));
  assert.throws(()=>M.exchange(p,{mix:true}),/复音触后/);
  assert.equal(points(read(p,1,{})).length,1);
  p.tracks[2].channel=1;
  assert.deepEqual(points(read(p)),[[24,0,62,91]]);
});
test('Pressure · separate occurrences and resets follow the correct output, including orphan keys',()=>{
  const p=P.create();
  p.tracks=[P.track('0:0',0,{channel:3,events:[touch(.5,60),touch(1,60,0),touch(1.2,60,37),touch(2.5,60,64),touch(4,60,0),touch(5,67)]}),
    P.track('0:0',1,{channel:3,notes:[note(60)],transpose:4}),
    P.track('0:0',2,{channel:3,notes:[note(60,2,3)],transpose:-5})];
  assert.deepEqual(points(read(p)).map(a=>a[2]),[64,64,55,55,55,67]);
});
test('Pressure · retune, undo, redo, linked time move, and delete retain unrelated messages',()=>{
  const p=split();p.tracks[0].events.push(touch(.77,76),{type:'pressure',beat:.82,value:27});
  const s=session(p),base=s.last.data;
  s.choose(1);s.selected.add(s.current.notes[0]);s.nudge(0,4);
  assert.equal(lane(s).at(.3).poly[64],91);
  assert.deepEqual(points(read(s.p,0)),[[24,0,64,91],[74,0,76,91]]);
  s.history();assert.equal(s.last.data,base);
  s.history(true);s.selected.add(s.p.tracks[1].notes[0]);s.linkExpression=true;
  s.nudge(1,-7);
  assert.deepEqual(keys(s),[[.77,0,76,91],[1.25,0,57,91]]);
  s.remove();
  assert.deepEqual(keys(s),[[.77,0,76,91]]);
  assert.equal(s.p.tracks[0].events.find(e=>e.type==='pressure').value,27);
});
test('Pressure · shared attacks keep the stationary address, fork on pitch change, and deduplicate a chord move',()=>{
  const p=split();p.tracks.push(P.track('0:0',2,{channel:0,notes:[note(60)]}));
  const s=session(p),a=p.tracks[1].notes[0],b=p.tracks[2].notes[0];
  s.selected.add(a);s.selected.add(b);s.nudge(0,2);
  assert.deepEqual(keys(s),[[.25,0,62,91]]);
  s.selected.delete(b);s.nudge(0,1);
  assert.deepEqual(keys(s).map(e=>e[2]).sort(),[62,63]);
  s.remove();assert.deepEqual(keys(s),[[.25,0,62,91]]);
});
test('Pressure · cut, paste, copy, and track transfer retain exact precision and channel',()=>{
  const p=split();p.tracks[0].events[0].midi2=0xb600aaff;
  p.tracks.push(P.track('0:0',2,{channel:2}));
  const s=session(p);
  s.choose(1);s.selected.add(s.current.notes[0]);
  s.copy(true);assert.deepEqual(keys(s),[]);
  s.paste(2);assert.deepEqual(keys(s),[[2.25,0,60,91]]);
  s.copy();s.nudge(0,1);s.paste(5);
  assert.deepEqual(keys(s),[[2.25,0,61,91],[5.25,0,60,91]]);
  s.toTrack(p.tracks[2]);assert.deepEqual(keys(s),[[2.25,0,61,91],[5.25,2,60,91]]);
  assert.equal(disk(s.p).tracks[2].events[0].midi2,0xb600aaff);
  assert.equal(lane(s,2).at(5.26).poly[60],91);
});
test('Pressure · batch replacements preserve editing and velocity-only changes do not copy events',()=>{
  const s=session(split()),ctx=Q.context(s.p);
  Q.apply(s,Q.plan(ctx,Q.query(ctx,{}),{kind:'edit',pitch:3,offset:96}));
  assert.deepEqual(keys(s),[[1.25,0,63,91]]);
  s.setVelocity(91);s.setVelocity(87);
  assert.equal(keys(s).length,1);
});
for(const mute of [0,1])test('Heard · muted source '+mute+' drops only its own lyric and SysEx without touching shared CC',()=>{
  const input=i=>[[0,240,2,125,65+i],[0,255,5,1,65+i],[0,176,11,72+i],
    [0,144,60+i,93],[24,247,2,70+i,247],[96,128,60+i,22]];
  const bytes=smf([input(0),input(1)]),p=M.read(bytes).project;
  p.tracks[mute].mute=true;
  const edited=JSON.stringify(p),before=M.write(M.exchange(p).project,1);
  assert.deepEqual(before,new Uint8Array(bytes));
  const r=R.scope(disk(p),'heard'),plan=M.exchange(r,{audible:true});
  assert.ok(plan.warnings.some(w=>w.includes('歌词'))&&plan.warnings.some(w=>w.includes('SysEx')));
  for(const format of [0,1]){
    const rows=scan(M.write(plan.project,format));
    assert.deepEqual(rows.filter(e=>e.meta===5).map(e=>e.data[0]),[66-mute]);
    assert.deepEqual(rows.filter(e=>e.status===240||e.status===247).map(e=>e.data),[[125,66-mute],[71-mute,247]]);
    assert.deepEqual(rows.filter(e=>e.status===176&&e.data[0]===11).map(e=>e.data[1]),[72,73]);
  }
  assert.equal(JSON.stringify(p),edited);
});
test('Heard · global conductor lyric and packet stay, partial sources cannot leak split device packets',()=>{
  const p=project([[[0,255,5,1,71],[0,240,2,125,247]],[[0,255,5,1,85],[0,240,2,1,247],
    [0,144,60,83],[0,145,64,77],[96,128,60,0],[96,129,64,0]]]);
  p.tracks[0].solo=true;
  const plan=M.exchange(disk(p),{audible:true});
  assert.deepEqual(plan.project.meta.map(e=>e.data),[[71],[85]]);
  assert.ok(plan.warnings.some(w=>w.includes('元数据')));
  const out=scan(M.write(plan.project,1));
  assert.deepEqual(out.filter(e=>e.status===240).map(e=>e.data),[[125,247]]);
  assert.deepEqual(out.filter(e=>e.status===144).map(e=>e.data),[[60,83]]);
  assert.ok(!out.some(e=>e.status===145));
});
test('Heard · a muted group carrying only lyrics cannot create an export on its own',()=>{
  const p=split();p.meta=[{type:5,source:1,beat:0,data:[65]}];
  p.folders=[{id:'muted',name:'part',mute:true}];for(const t of p.tracks)t.folder='muted';
  assert.throws(()=>M.exchange(p,{audible:true}),/没有可导出/);
});

test('Pressure · a control-only MTrk never overrides the fader of the performing part',()=>{
  const p=split();
  p.tracks[1].transpose=7;
  p.tracks[1].level=.25;
  for(const format of [0,1]){
    const wire=read(p,format);
    assert.deepEqual(points(wire),[[24,0,67,91]]);
    const level=wire.filter(e=>e.status===176&&e.data[0]===7);
    assert.deepEqual(level.map(e=>e.data[1]),[64]);
  }
});
