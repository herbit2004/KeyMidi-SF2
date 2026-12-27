'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const Session=require('../js/session'),Port=require('../js/devices'),Edit=require('../js/edits');
const R=require('../js/midi-region'),Select=require('../js/select-plus');
global.bound=(n,min,max)=>Math.min(max,Math.max(min,n));
const first=[[0,176,84,57],[0,176,88,94],[0,144,60,88],[96,176,88,37],[96,128,60,42]];
const second=[[192,144,65,91],[288,128,65,33]],all=[...first,...second];
const shift=(rows,ticks)=>rows.map(([t,...d])=>[t+ticks,...d]);
const session=(tracks=[all])=>new Session({silence(){}},()=>{},()=>{},M.read(smf(tracks),'Prefix').project);
const reopen=p=>P.parse(JSON.parse(P.json(p)));
const wire=(p,format=0,opts={})=>scan(M.write(M.exchange(p,opts).project,format)).filter(e=>e.status<240)
  .sort((a,b)=>a.tick-b.tick).map(e=>[e.tick,e.status,...e.data]);
const channel=(rows,ch=0)=>rows.filter(([t,s,k])=>(s&15)===ch&&([8,9].includes(s>>4)||s>>4===11&&[84,88].includes(k)));
const forKey=(s,k=60)=>s.p.tracks.flatMap(t=>t.notes).find(n=>n.midiNote===k);
const out=s=>{const d=new Port({send(){}});d.prepare(s);assert.equal(d.blocked,false);return d;};
const prepared=s=>out(s).messages.map(m=>[m.beat*96,...m.data]);
function expect(s,rows,ch=0){
  const p=reopen(s.p);
  for(const format of [0,1])assert.deepEqual(channel(wire(p,format),ch),rows);
  assert.deepEqual(channel(prepared(s),ch),rows);
}

test('SMF one-shot controls stay editable, in order on the wire and byte-exact before editing',()=>{
  for(const tracks of [[all],[first.filter(r=>r[1]===176),all.filter(r=>r[1]!==176)]]){
    const s=session(tracks);
    assert.deepEqual(s.p.tracks.flatMap(t=>t.events.map(e=>e.number)),[84,88,88]);
    assert.deepEqual(s.p.tracks.flatMap(t=>t.notes.map(n=>[n.velocity,n.release])),[[88,42],[91,33]]);
    assert.deepEqual(M.write(reopen(s.p),tracks.length-1),new Uint8Array(smf(tracks)));
    expect(s,all);
    const detached=reopen(s.p);delete detached.midiFile;
    for(const f of [0,1])assert.deepEqual(channel(wire(detached,f)),all);
  }
});
test('Nudge, cut and paste, copy, remove, undo and redo preserve exactly the selected note prefixes',()=>{
  for(const linked of [false,true])for(const action of ['move','cut','copy','remove']){
    const s=session();s.selected.add(forKey(s));s.linkExpression=linked;
    if(action==='move')s.nudge(3,0);
    else if(action==='remove')s.remove();
    else{s.copy(action==='cut');s.paste(3);}
    const expected=[...action==='copy'?first:[],...second,...action==='remove'?[]:shift(first,288)];
    expect(s,expected);
    s.history();if(action==='cut')s.history();
    assert.deepEqual(M.write(s.p,0),new Uint8Array(smf([all])));
    s.history(true);if(action==='cut')s.history(true);
    expect(s,expected);
  }
});
test('Repeat and drag-copy join prefix groups without assigning a release to the adjacent attack',()=>{
  for(const linked of [false,true]){
    const s=session();s.linkExpression=linked;s.selected.add(forKey(s));
    Edit.duplicate(s);expect(s,[...first,...shift(first,96),...second]);
    const v=session();v.selected.add(forKey(v));
    Edit.clone(v);
    for(const n of v.selected)P.events.shiftNote(n,n,3,v.p);
    v.commit();expect(v,[...all,...shift(first,288)]);
  }
});
test('CC84 skips releases, CC88 applies to a single attack or release even in a shared-channel chord',()=>{
  const a=[[0,144,74,58],[96,176,84,59],[96,176,88,1],[96,128,74,48]];
  const b=[[96,176,88,2],[96,144,64,81],[192,176,88,3],[192,128,64,48]];
  const c=[[96,176,84,44],[96,176,88,4],[96,144,67,72],[192,176,88,5],[192,128,67,25]];
  const s=session([a,[...b.slice(0,2),...c.slice(0,3),...b.slice(2),...c.slice(3)]]);
  s.selected.add(forKey(s,64));s.nudge(3,0);
  expect(s,[a[0],a[2],a[3],...c,...shift([a[1],...b],288)]);
});
test('Moving the key-up onto a ranked reattack never cuts the new note or overflows the JSON order',()=>{
  const next=[[192,176,88,2],[192,144,60,89],[288,176,88,10],[288,128,60,43]];
  const s=session([[...first,...next]]);
  s.current.notes[1].onOrder=[2,0xffffffff];s.refresh();
  s.selected.add(forKey(s));s.nudge(1,0);
  expect(s,[...shift(first,96),...next]);
});
test('Changing channel or extracting/copying filtered notes never duplicates a sibling prefix',()=>{
  const sibling=[[192,176,88,47],...second];
  for(const kind of ['copy','extract','move']){
    const s=session([[...first,...sibling]]);
    if(kind==='move'){
      s.selected.add(forKey(s));const t=P.track('0:0',1,{channel:1});s.p.tracks.push(t);s.toTrack(t);
    }else{
      const ctx=Select.context(s.p);
      assert.ok(Select.apply(s,Select.plan(ctx,Select.query(ctx,{max:60}),{kind})));
    }
    expect(s,kind==='copy'?[...first,...sibling]:sibling);
    expect(s,first.map(([t,k,...d])=>[t,k+1,...d]),1);
  }
});
test('Seek chases held and sustained velocities on their own keys, never spent CC84 or CC88',()=>{
  const s=session(),d=out(s);
  const chase=(port,beat)=>{
    port.seek(beat,Infinity);
    return channel(port.initial.map(e=>[0,...e])).map(e=>e.slice(1));
  };
  assert.deepEqual(chase(d,.5),[[176,88,94],[144,60,88]]);
  assert.deepEqual(chase(d,1.5),[]);
  assert.deepEqual(chase(d,2.5),[[144,65,91]]);
  const pedal=session([[[0,176,64,127],...first,[144,176,64,0],...second]]);
  assert.deepEqual(chase(out(pedal),1.25),[[176,88,94],[144,60,88],[176,88,37],[128,60,42]]);
  const pending=session([[[0,144,47,80],[12,176,84,42],[15,176,88,0],[96,144,55,80],[160,128,47,4],[160,128,55,54]]]);
  assert.deepEqual(chase(out(pending),.5),[[144,47,80],[176,84,42],[176,88,0]]);
});
test('Scoped, muted, practice and pedal-tail projections keep only owned prefixes, including the right boundary',()=>{
  const s=session();
  const slice=(start,end)=>channel(wire(R.cut(s.p,{start,end})));
  assert.deepEqual(slice(0,1),first);
  assert.deepEqual(slice(.5,1),[first[1],first[2],...shift(first.slice(3),-48)]);
  assert.deepEqual(slice(1.5,3),shift(second,-144));
  const n=forKey(s);
  s.practice={skip:k=>k===n};
  assert.deepEqual(channel(prepared(s)),second);
  s.practice=null;n.muted=true;
  expect(s,second);
  const chord=session([[...first.slice(0,3),[0,176,88,101],[0,144,66,97],...first.slice(3),[96,176,88,11],[96,128,66,87]]]);
  assert.deepEqual(channel(wire(R.selection(chord.p,[forKey(chord)]))),first);
});
test('Port isolation, null-prefix fallback, and unmodified legacy projects',()=>{
  const s=session([all,[[0,255,33,1,9],...all]]);
  const t=s.p.tracks.find(t=>t.midiPort===9);
  s.selected.add(t.notes[0]);s.nudge(3,0);
  assert.deepEqual(t.events.map(e=>e.beat),[3,3,4]);
  assert.deepEqual(s.p.tracks.find(t=>!t.midiPort).events.map(e=>e.beat),[0,0,1]);
  const v=session([second]);
  assert.equal(v.pressureState,undefined);
  v.selected.add(forKey(v,65));Edit.duplicate(v);
  expect(v,[...second,...shift(second,96)]);
  const saved=session().p;
  for(const e of saved.tracks[0].events)delete e.midiOrder;
  for(const n of saved.tracks[0].notes){delete n.onOrder;delete n.offOrder;}
  assert.deepEqual(M.write(reopen(saved),0),new Uint8Array(smf([all])));
});
test('Releases follow physical key-up even for exact-tick notes and very long sustain',()=>{
  const pulse=[[0,176,88,3],[0,144,61,94],[0,176,88,4],[0,128,61,24]];
  const s=session([pulse]);s.selected.add(forKey(s,61));Edit.duplicate(s);
  expect(s,[...pulse,...shift(pulse,1)]);
  const z=session([[[0,176,64,127],...first,[15000,176,64,0]]]);
  z.selected.add(forKey(z));z.nudge(1,0);
  expect(z,shift(first,96));
});
test('A hidden source cannot redirect prefixes to a surviving sibling, MPE stays on its own import path',()=>{
  const s=session([first,second]);
  s.p.tracks[0].mute=true;
  assert.deepEqual(channel(prepared(s)),second);
  assert.deepEqual(channel(wire(s.p,1,{audible:true})),second);
  assert.deepEqual(channel(wire(R.pick(s.p,[s.p.tracks[1]]))),second);
  const zone=[[0,176,101,0],[0,176,100,6],[0,176,6,1],[0,176,101,127],[0,176,100,127],
    [1,177,84,47],[1,177,88,88],[1,145,60,90],[2,225,12,68],[12,177,88,39],[12,129,60,42]];
  const v=session([zone]);
  assert.ok(v.p.tracks.every(t=>t.mpe));
  assert.equal(v.pressureState.pairs.size,3);
  assert.deepEqual(M.write(M.exchange(v.p).project,0),new Uint8Array(smf([zone])));
});

const X=require('../js/expression');
test('Revoicing preserves each same-time prefix on reused lower and upper MPE members, never on their manager',()=>{
  const next=[[96,176,88,111],[96,144,62,75],[120,176,88,52],[120,128,62,17]];
  const p=session([[...first,...next,...second]]).p;
  const old=JSON.stringify(p);
  for(const zone of ['lower','upper']){
    const ch=zone==='lower'?1:14;
    const plan=X.render(p,{force:true,zone});
    assert.equal(plan.count,1);
    assert.ok(!plan.warnings.some(x=>x.includes('CC88')));
    assert.equal(plan.project.tracks[0].events.filter(e=>e.number===88||e.number===84).length,0);
    const expect=[...first,...next,...second].map(([at,s,...tail])=>[at,s|ch,...tail]);
    for(const fmt of [0,1]){
      const bytes=M.write(plan.project,fmt);
      const rows=scan(bytes).filter(e=>e.status<240).map(e=>[e.tick,e.status,...e.data]);
      assert.deepEqual(channel(rows,ch),expect);
      const loaded=M.read(bytes.buffer,'test').project;
      assert.deepEqual(channel(wire(reopen(loaded),fmt),ch),expect);
    }
  }
  assert.equal(JSON.stringify(p),old);
});
test('MPE · moved note preserves both velocity bytes, only unmatched cross-time controls need a warning',()=>{
  const zone=[[0,176,101,0],[0,176,100,6],[0,176,6,1],[0,176,101,127],[0,176,100,127],
    [1,177,84,47],[1,177,88,88],[1,145,60,90],[2,225,12,68],[12,177,88,39],[12,129,60,42]];
  const v=session([zone]);
  const t=v.p.tracks.find(t=>t.notes.length);
  v.active=v.p.tracks.indexOf(t);v.selected.add(forKey(v));v.nudge(1,0);
  const result=M.exchange(reopen(v.p));
  assert.ok(!result.warnings.some(x=>x.includes('CC88')));
  assert.deepEqual(channel(wire(v.p),1),[[97,177,84,47],[97,177,88,88],[97,145,60,90],[108,177,88,39],[108,129,60,42]]);
  const early=session([[[0,176,88,91],[5,144,60,90],[20,128,60,9]]]).p;
  const plan=X.render(early,{force:true});
  assert.ok(!plan.warnings.some(x=>x.includes('CC88')));
  assert.deepEqual(channel(wire(plan.project),1),[[5,177,88,91],[5,145,60,90],[20,129,60,9]]);
  const loose=session([[[5,144,60,90],[20,128,60,9],[21,176,88,91]]]).p;
  assert.ok(X.render(loose,{force:true}).warnings.some(x=>x.includes('CC88')));
  assert.equal(M.exchange(loose).warnings.some(x=>x.includes('CC88')),false);
});
