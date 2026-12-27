'use strict';
// Synthetic SMFs only. Check the wire as well as the editable project;
// re-reading alone can hide a prefix routed to the wrong key.
const test=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const Session=require('../js/session'),Port=require('../js/devices'),Edit=require('../js/edits');
const K=require('../js/key-pressure'),R=require('../js/midi-region'),X=require('../js/expression');
global.bound=(n,min,max)=>Math.min(max,Math.max(min,n));
const first=[[12,176,84,53],[24,176,88,33],[96,144,60,87],[132,176,88,11],[192,128,60,29]];
const second=[[288,144,64,91],[384,128,64,33]],all=[...first,...second];
const session=(rows=[all])=>new Session({silence(){}},()=>{},()=>{},M.read(smf(rows),'Early').project);
const reopen=p=>P.parse(JSON.parse(P.json(p)));
const flat=bytes=>scan(bytes).filter(r=>r.status<240).sort((a,b)=>a.tick-b.tick).map(e=>[e.tick,e.status,...e.data]);
const keys=rows=>rows.filter(([,s,k])=>[8,9].includes(s>>4)||s>>4===11&&[84,88].includes(k));
const wire=(p,format=0,options={})=>keys(flat(M.write(M.exchange(p,options).project,format)));
function devices(s){
  const d=new Port({send(){}});d.prepare(s);assert.equal(d.blocked,false);
  return keys(d.messages.map(m=>[Math.round(m.beat*96),...m.data]));
}
function expected(p,rows){
  const q=reopen(p);
  for(const format of [0,1])assert.deepEqual(wire(q,format),rows);
}
const note=(s,k=60)=>s.p.tracks.flatMap(t=>t.notes).find(n=>n.midiNote===k);
const shift=(a,delta,ch=0)=>a.map(([at,s,...d])=>[at+delta,s|ch,...d]);
const attached=first.map(([,s,...d],i)=>[i<3?96:192,s,...d]);
const split=[first.filter(r=>r[1]===176),all.filter(r=>r[1]!==176)];

test('Early prefixes keep original ticks and bytes across tracks, JSON, a safe move, undo and redo',()=>{
  for(const raw of [[all],split]){
    const s=session(raw),n=note(s),pairs=s.pressureState.pairs;
    assert.equal(pairs.size,3);
    assert.deepEqual([...pairs.values()].map(r=>[r.n===n,r.beat*96,r.edge*96,r.off]),
      [[true,12,96,false],[true,24,96,false],[true,132,192,true]]);
    assert.deepEqual(M.write(reopen(s.p),raw.length-1),new Uint8Array(smf(raw)));
    s.selected.add(n);s.nudge(.125,0);
    const later=all.map(([t,k,...d])=>[t+([96,192].includes(t)?12:0),k,...d]);
    expected(s.p,later);assert.deepEqual(devices(s),later);
    s.history();assert.deepEqual(M.write(s.p,raw.length-1),new Uint8Array(smf(raw)));
    s.history(true);expected(s.p,later);
  }
});

test('Cut, copy, repeat, delete and movement past another key carry the correct attack and physical release',()=>{
  for(const action of ['copy','cut','move','delete','repeat','channel'])for(const link of [true,false]){
    const s=session(split);s.selected.add(note(s));s.linkExpression=link;
    if(action==='repeat')Edit.duplicate(s);
    if(action==='delete')s.remove();
    if(action==='move')s.nudge(5,0);
    if(action==='channel'){
      const t=P.track('0:0',2,{channel:2});s.p.tracks.push(t);s.toTrack(t);
    }
    if(['cut','copy'].includes(action)){s.copy(action==='cut');s.paste(6);}
    const rows=action==='repeat'?[...first,...shift(attached,96),...second]:
      action==='channel'?[...shift(attached,0,2),...second]:
      [...action==='copy'?first:[],...second,...action==='delete'?[]:shift(attached,480)];
    expected(s.p,rows);assert.deepEqual(devices(s),rows);
  }
});

test('Inserting ahead of an unchanged edge keeps its order around a program change and repeated LSBs',()=>{
  const a=[[0,176,84,57],[5,176,88,6],[96,176,88,11],[96,144,60,91],[96,192,27],[96,144,65,89],
    [192,128,60,41],[192,128,65,22],...second];
  for(const move of [true,false]){
    const s=session([a]);
    if(move){s.selected.add(note(s));s.nudge(5,0);}
    else{s.selected.add(note(s,64));s.copy();s.paste(.5);}
    const start=move?576:96;
    const landed=[[start,176,84,57],[start,176,88,6],[start,176,88,11],[start,144,60,91]];
    for(const format of [0,1]){
      const rows=flat(M.write(reopen(s.p),format));
      assert.deepEqual(rows.filter(r=>r[0]===start),move?landed:[...landed,a[4],a[5]]);
      assert.equal(keys(rows).filter(r=>r[1]===176).length,3);
    }
  }
});

test('Selected notes, right boundary releases, mid-note chase, clips and omitted tracks never steal early prefixes',()=>{
  const s=session(split),n=note(s),t=s.owners.get(n),old=JSON.stringify(s.p);
  const range=[[0,176,84,53],[0,176,88,33],[0,144,60,87],[36,176,88,11],[96,128,60,29]];
  expected(R.selection(s.p,[n]),range);
  expected(R.clips(s.p,[{t,start:1,end:2,notes:[n]}]),range);
  expected(R.cut(s.p,{start:0,end:2}),first);
  expected(R.cut(s.p,{start:1.5,end:2}),[[0,176,88,33],[0,144,60,87],[48,176,88,11],[48,128,60,29]]);
  expected(R.cut(s.p,{start:0,end:4,notes:[note(s,64)]}),second);
  expected(R.pick(s.p,[t]),all);
  assert.equal(JSON.stringify(s.p),old);
  s.practice={skip:x=>x===n};assert.deepEqual(devices(s),second);
  s.practice=null;n.muted=true;expected(s.p,second);assert.deepEqual(devices(s),second);
  const v=session([first,second]);v.p.tracks[0].mute=true;
  assert.deepEqual(wire(v.p,1,{audible:true}),second);
  expected(R.pick(v.p,[v.p.tracks[1]]),second);
});

test('CC121 cancels both pending controls, CC84 skips releases and CC88 stops at the first physical release',()=>{
  const a=[[0,144,53,72],[2,176,84,50],[3,176,88,14],[5,176,121,0],
    [12,176,64,127],[16,176,84,53],[24,176,88,0],[48,128,53,20],[90,176,88,81],
    [96,144,60,95],[104,176,88,74],[120,128,60,3],[15000,176,64,0]];
  const s=session([a]);
  const entries=p=>[...K.prefixes(p.tracks,p)].map(([e,r])=>[e.number,e.value,r.n.midiNote,r.off,r.edge*96]);
  assert.deepEqual(entries(s.p),[[84,53,60,false,96],[88,0,53,true,48],[88,81,60,false,96],[88,74,60,true,120]]);
  assert.deepEqual(M.write(reopen(s.p),0),new Uint8Array(smf([a])));
  const reset=session();
  reset.current.events.push({type:'cc',number:121,value:0,beat:.5});reset.commit();
  assert.deepEqual(entries(reset.p),[[88,11,60,true,192]]);
  const modes=session([[[0,144,60,81],[3,176,88,37],[10,176,123,0],...second]]);
  assert.deepEqual(entries(modes.p),[[88,37,64,false,288]]);
});

test('Orphan release consumes CC88 even when omitted from a scoped, mixed, device or remapped projection',()=>{
  for(const status of [128,144]){
    const a=[[0,176,84,48],[6,176,88,90],[24,status,43,status===144?0:12],[48,144,57,91],[60,128,57,77]];
    const s=session([a]),reduced=[a[0],...a.slice(3)],raw=smf([a]);
    assert.deepEqual(M.write(reopen(s.p),0),new Uint8Array(raw));
    assert.deepEqual(devices(s),reduced);
    for(const format of [0,1])for(const options of [{mix:true},{audible:true}])
      assert.deepEqual(wire(s.p,format,options),reduced);
    expected(R.cut(s.p,{start:0,end:1}),reduced);expected(R.pick(s.p,s.p.tracks),reduced);
    assert.deepEqual(wire(X.render(s.p,{mode:'basic'}).project),reduced);
    assert.deepEqual(M.write(s.p,0),new Uint8Array(raw));
    // Deliberately make this file-only release unsafe. Direct write and
    // the regular preview must agree, and neither may mutate the project.
    s.current.notes.push({startTime:1/96,endTime:40/96,midiNote:43,velocity:77});
    const old=JSON.stringify(s.p),out=[[1,144,43,77],[40,128,43,0],a[0],...a.slice(3)].sort((a,b)=>a[0]-b[0]);
    assert.deepEqual(keys(flat(M.write(s.p,0))),out);assert.deepEqual(wire(s.p),out);
    assert.equal(JSON.stringify(s.p),old);
  }
});

test('Upper/lower MPE reallocation routes early attack and release bytes only to the owning member',()=>{
  const s=session(split),old=JSON.stringify(s.p);
  for(const zone of ['upper','lower']){
    const plan=X.render(s.p,{force:true,zone}),ch=zone==='upper'?14:1;
    assert.ok(!plan.warnings.some(msg=>msg.includes('CC88')));
    expected(plan.project,shift([...attached,...second],0,ch));
  }
  assert.equal(JSON.stringify(s.p),old);
});

test('Routes remain isolated across ports, channels, resets and zero-tick notes',()=>{
  const a=[[0,176,84,41],[3,176,88,17],[4,177,121,0],[6,145,75,100],[12,129,75,42],
    [96,144,72,90],[96,176,88,39],[96,128,72,18]];
  const b=[[0,255,33,1,9],[0,176,88,56],[1,144,76,99],[2,128,76,11]];
  const s=session([a,b]);
  const summary=[...s.pressureState.pairs].map(([e,r])=>[r.t.midiPort||0,r.n.midiNote,r.off,e.value]);
  assert.deepEqual(summary,[[0,72,false,41],[0,72,false,17],[0,72,true,39],[9,76,false,56]]);
  assert.deepEqual(M.write(reopen(s.p),1),new Uint8Array(smf([a,b])));
});

test('An early and a tied release prefix remain together when the new Note Off shares an occupied tick',()=>{
  const s=session([[[16,176,84,35],[16,176,88,1],[152,176,88,2]],
    [[96,144,60,80],[96,176,88,3],[144,144,64,81],[192,176,88,4],[192,128,60,18],[216,128,64,16]]]);
  s.selected.add(note(s));s.nudge(.25,0);
  const finish=[[216,128,64,16],[216,176,88,2],[216,176,88,4],[216,128,60,18]];
  for(const f of [0,1])assert.deepEqual(wire(reopen(s.p),f).slice(-4),finish);
  assert.deepEqual(devices(s).slice(-4),finish);
});

test('A one-tick pedal-tail retrigger cannot take a boundary prefix, and a pulse keeps its zero-tick release rank',()=>{
  const s=session([[[0,176,64,127],[0,144,47,74],[15,128,47,9],[48,176,88,3],[48,176,84,47],
    [96,144,60,80],[144,128,60,71],[240,176,64,0]]]);
  expected(R.cut(s.p,{start:.5,end:2}),[[0,144,47,74],[1,128,47,9],[48,176,88,3],[48,176,84,47],[48,144,60,80],[96,128,60,71]]);
  const a=[[12,176,88,73],[96,144,60,80],[96,176,88,4],[96,128,60,3],[96,144,67,90],[145,128,67,11]];
  const v=session([a]);
  for(const start of [.5,1])expected(R.cut(v.p,{start,end:2}),shift([[96,176,88,73],...a.slice(1)],-96*start));
});

test('Inserting between an orphan release and its earlier CC88 never gifts the LSB to the new key',()=>{
  const a=[[0,176,88,45],[24,128,41,12],[48,144,62,77],[54,128,62,19]];
  const s=session([a]);s.selected.add(note(s,62));s.copy();s.paste(12/96);
  const added=shift(a.slice(2),-36);
  expected(s.p,[...added,[24,176,88,45],...a.slice(1)]);
  assert.deepEqual(devices(s),[...added,...a.slice(2)]);
  assert.deepEqual(wire(s.p,1,{mix:true}),[...added,...a.slice(2)]);
});

test('Linked controller moves leave cancelled prefixes at the reset, and per-track export skips an emptied prefix-only track',()=>{
  const a=[[0,144,60,90],[24,176,88,31],[30,176,121,0],[48,128,60,33],...second];
  const s=session([a]);s.linkExpression=true;s.selected.add(note(s));s.nudge(5,0);
  assert.deepEqual(flat(M.write(s.p,0)).filter(r=>r[1]===176),[a[1],a[2]]);
  assert.equal(K.prefixes(s.p.tracks,s.p).size,0);
  const v=session(split),parts=R.exportParts(v.p);
  assert.equal(parts.length,1);
  assert.equal(parts[0].source,v.owners.get(note(v)));
  expected(parts[0].project,all);
});

test('MPE member export never treats a manager prefix as a member velocity or portamento source',()=>{
  const zone=[[0,176,101,0],[0,176,100,6],[0,176,6,1],[0,176,101,127],[0,176,100,127],
    [1,176,84,31],[1,176,88,37],[5,145,60,90],[9,225,12,68],[12,129,60,42]];
  const s=session([zone]),t=s.owners.get(note(s)),member=[zone[7],zone[9]];
  assert.deepEqual(M.write(M.exchange(s.p).project,0),new Uint8Array(smf([zone])));
  for(const mode of ['basic','mpe']){
    const plan=X.render(s.p,{mode,force:true});
    assert.ok(plan.warnings.some(msg=>msg.includes('CC88')));
    assert.deepEqual(wire(plan.project),member);
  }
  assert.deepEqual(wire(R.pick(s.p,[t])),member);
  assert.deepEqual(wire(R.cut(s.p,{tracks:[t],start:0,end:1})),member);
});

test('A remapped MPE member retains all three prefixes, private merge lanes do not duplicate their sibling’s packet',()=>{
  const zone=[[0,176,101,0],[0,176,100,6],[0,176,6,1],[0,176,101,127],[0,176,100,127],
    [1,177,84,31],[1,177,88,37],[5,145,60,90],[9,225,12,68],[10,177,88,42],[12,129,60,42]];
  const s=session([zone]);s.active=s.p.tracks.indexOf(s.owners.get(note(s)));
  assert.deepEqual(M.write(M.exchange(s.p).project,0),new Uint8Array(smf([zone])));
  s.selected.add(note(s));s.nudge(2,0);
  expected(s.p,[[197,177,84,31],[197,177,88,37],[197,145,60,90],[204,177,88,42],[204,129,60,42]]);
  const source=session([[[0,176,84,41],[12,176,88,3],[24,144,60,84],[36,128,60,0]],
    [[48,176,88,5],[96,144,64,74],[100,128,64,23]]]).p;
  const dest=P.create();dest.tracks=Array.from({length:16},(_,channel)=>P.track('0:0',channel,{channel}));
  const plan=R.plan(dest,source);
  assert.deepEqual(plan.tracks.map(t=>[t.channel,t.notes[0].midiNote,t.events.map(e=>e.value)]),[[null,60,[41,3]],[null,64,[5]]]);
});

test('Unranked resets and prefixes respect hand-drawn same-beat order, native MIDI 2 controls stay independent',()=>{
  const p=P.create(),t=P.track('0:0',0,{channel:0});p.tracks=[t];
  const reset={type:'cc',number:121,value:0,beat:0},cc={type:'cc',number:88,value:65,beat:0};
  t.notes=[{startTime:1,endTime:2,midiNote:60,velocity:87}];
  for(const before of [true,false]){
    t.events=before?[reset,cc]:[cc,reset];
    assert.equal(K.prefixes(p.tracks,p).has(cc),before);
    assert.deepEqual(flat(M.write(p,0)).filter(([,s,k])=>s===176&&[88,121].includes(k)).map(r=>r[2]),
      before?[121,88]:[88,121]);
  }
  t.events=[{...cc,midi2:42}];
  assert.equal(K.prefixes(p.tracks,p).size,0);
});
