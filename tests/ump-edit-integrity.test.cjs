'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events;
const M=global.Midi=require('../js/midi'),U=require('../js/midi2'),X=require('../js/expression');
const Edits=require('../js/edits'),Session=require('../js/session');
global.bound=(n,a,b)=>Math.min(b,Math.max(a,n));

// Independent SMF2CLIP assembler and raw channel-voice scanner. Test values
// are synthetic control words, without MIDI file fixtures, audio or ports.
const be32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255];
const ascii=s=>[...Buffer.from(s,'ascii')];
function clip(rows,ppq=96){
  const values=[0x00400000,0x00300000+ppq,0x00400000,0xf0200000,0,0,0];
  let last=0;
  for(const [tick,...words] of rows){
    values.push(0x00400000+tick-last,...words);last=tick;
  }
  values.push(0x00400000,0xf0210000,0,0,0);
  return Uint8Array.from([...ascii('SMF2CLIP'),...values.flatMap(be32)]).buffer;
}
function voices(input){
  const bytes=Buffer.from(input),rows=[];
  assert.equal(bytes.toString('ascii',0,8),'SMF2CLIP');
  let tick=0,body=false;
  for(let i=8;i<bytes.length;){
    const w=bytes.readUInt32BE(i),kind=w>>>28;
    if(w>>>20===4)tick+=w&0xfffff;
    if(w===0xf0200000){body=true;tick=0;}
    if(body&&kind===4)rows.push([tick,w,bytes.readUInt32BE(i+4)]);
    const width=[1,1,1,2,2,4,1,1,2,2,2,3,3,4,4,4][kind];i+=4*width;
  }
  return rows;
}

const notes=p=>p.tracks.flatMap(t=>t.notes);
const disk=p=>P.parse(JSON.parse(P.json(p)));
const read=rows=>U.read(clip(rows),'Synthetic').project;
const write=p=>voices(U.write(disk(p)));
const reopen=p=>U.read(U.write(disk(p)),'Back').project;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
const heard=(p,t,n,beat=n.startTime)=>E.compile(p).lanes.get(t).expression(beat,n.endTime,b=>b,n)?.initial;
function session(p){
  const notices=[];
  const s=new Session({silence(){}},()=>{},m=>notices.push(m),p);
  s.notices=notices;s.selectAll();return s;
}
const ON=0x40903c00,OFF=0x40803c00,BEND=0x40603c00,PRESS=0x40a03c00;
const DOWN=0xffffffff,DAMPER=0x40b04000,SOSTENUTO=0x40b04200,MANAGE=0x40f03c00;
const raw=0x92345678,end=0xa12b0234;

test('A shared UMP control is written once across same-key voices, repeated original words remain distinct',()=>{
  for(const overlap of ['damper','sostenuto','down']){
    const rows=[
      [0,ON,0x90000000],
      ...(overlap==='down'?[]:[[19,overlap==='damper'?DAMPER:SOSTENUTO,DOWN],[48,OFF,0x23000000]]),
      [96,ON,0xa0000000],
      [144,PRESS,0x78765432],[144,PRESS,0x78765432],[144,BEND,raw],
      [144,0x40003c4a,0x91000005],[144,0x40103cfe,0xf123abcd],[144,MANAGE+1,0],
      ...(overlap==='down'?[[150,OFF,0x23000000]]:[]),
      [192,OFF,0x01000000],
      ...(overlap==='down'?[]:[[240,overlap==='damper'?DAMPER:SOSTENUTO,0]])
    ];
    let p=read(rows);
    for(let pass=0;pass<4;pass++){
      assert.deepEqual(notes(p).map(n=>n.expression.points.length),[6,6],overlap);
      const before=JSON.stringify(p);
      assert.deepEqual(write(p),rows,overlap+' pass '+pass);
      assert.equal(JSON.stringify(p),before);
      p=reopen(p);
    }
    notes(p)[0].muted=true;
    assert.equal(write(p).filter(r=>r[1]===PRESS).length,2);
  }
});

test('A physical source is unique per key and group, never per payload alone',()=>{
  const rows=[[0,ON,0x90000000],[24,BEND,raw],[96,OFF,0]];
  const p=read(rows),t=p.tracks[0],n=t.notes[0];
  t.notes.push({...X.cloneNote(n),midiNote:61});
  p.tracks.push({...structuredClone(t),midiGroup:2});
  const actual=write(p).filter(r=>r[2]===raw);
  assert.deepEqual(actual.map(r=>r[1]).sort(),[0x40603c00,0x40603d00,0x42603c00,0x42603d00]);
});

test('A chased bend survives source removal, source mute, channel or key changes, and a new note-local edit',()=>{
  const rows=[[0,ON,0x12340000],[36,BEND,raw],[48,OFF,0x23340000],[96,ON,0x12340000],[144,OFF,0x23340000]];
  for(const action of ['keep','remove','mute','route','move','edit']){
    const s=session(read(rows)),p=s.p,[a,b]=notes(p);
    s.selected=new Set([a]);
    if(action==='remove')s.remove();
    if(action==='mute')Edits.mute(s);
    if(action==='route'){
      p.tracks.push(P.track('0:0',1,{channel:1}));
      s.selected=new Set([b]);s.toTrack(p.tracks[1]);
    }
    if(action==='move'){s.selected=new Set([b]);s.nudge(0,2);}
    if(action==='edit')b.expression.points.push({type:'pressure',at:.25,value:0x12345678});
    if(action==='keep')assert.deepEqual(write(p),rows);
    const back=reopen(p),n=notes(back).at(-1);
    const x=n.expression.points.find(e=>e.type==='bend');
    assert.equal(x.value,raw,action);assert.equal(x.at,0);
    assert.deepEqual(write(back),write(p),action);
  }
});

test('Same-tick Note Off precedes the retrigger and keeps the real release velocity and attribute',()=>{
  const rows=[[0,ON,0x12340000],[0,PRESS,0x1234],[0,OFF+2,end],[0,ON,0x13340000],[48,OFF,0x23340000]];
  const p=read(rows),n=notes(p)[0];
  assert.ok(n.endTime>n.startTime);
  assert.deepEqual(write(p),rows);assert.deepEqual(write(reopen(p)),rows);
  n.endTime=.25;
  assert.deepEqual(write(p).find(r=>r[1]===OFF+2),[24,OFF+2,end]);
});

test('Same-tick preparation heard by a sounding sibling is chased at the new attack only once',()=>{
  const rows=[[0,ON,0x90000000],[48,BEND,raw],[48,ON,0x90000000],[48,OFF,0],[96,OFF,0]];
  const p=read(rows),[a,b]=notes(p);
  assert.equal(a.expression.points[0].at,1);
  assert.equal(b.expression.points[0].at,0);
  assert.equal(b.expression.points[0].value,raw);
  assert.equal(heard(p,p.tracks[0],b).noteCents,(raw/2**31-1)*4800);
  assert.deepEqual(write(p),rows);assert.deepEqual(write(reopen(p)),rows);
});


test('Nudging a 7.9 pitch and 7.25 controller retains residual bits through JSON, undo, MPE and UMP',()=>{
  const pitch=60*512+257,fine=60*2**25+0x1234567;
  const rows=[[0,ON+3,0x90010000+pitch],[24,0x40003c03,fine],[48,0x40103c03,0xf0010004],[96,OFF+2,end]];
  const s=session(read(rows));
  s.nudge(0,2);
  const p=disk(s.p),t=p.tracks[0],n=t.notes[0];
  assert.equal(n.midiNote,62);
  near(heard(p,t,n).noteCents,257/512*100);
  near(heard(p,t,n,.4).noteCents,(fine/2**25-60)*100);
  const expected=[
    [0,ON+0x203,0x90010000+pitch+1024],
    [24,0x40003e03,fine+2*2**25],
    [48,0x40103e03,0xf0010004],
    [96,OFF+0x202,end]
  ];
  assert.deepEqual(write(s.p),expected);assert.deepEqual(write(reopen(s.p)),expected);
  s.history();assert.deepEqual(write(s.p),rows);
  s.history(true);assert.deepEqual(write(s.p),expected);
  const smf=M.read(M.write(s.p,1).buffer,'MPE').project,track=smf.tracks.find(t=>t.notes.length),note=track.notes[0];
  assert.equal(note.midiNote,62);
  assert.ok(Math.abs(heard(smf,track,note).noteCents-257/512*100)<.6);
  const again=session(reopen(p));again.nudge(0,-2);
  assert.deepEqual(write(again.p),rows);
});

test('A note using a key as an address transposes by the key delta, without 16/32-bit wraparound',()=>{
  const s=session(read([[0,ON+3,0xbeef0201],[48,OFF,0]])); // key 60 addresses pitch 1 + 1/512
  s.nudge(0,-2);
  assert.throws(()=>U.write(disk(s.p)),/MIDI 2.0/);
  s.nudge(0,2);
  assert.equal(write(s.p)[0][2],0xbeef0201);
  const q=session(read([[0,ON,0xa0000000],[24,0x40003c03,0xffffffff],[96,OFF,0]]));
  q.nudge(0,1);assert.throws(()=>U.write(disk(q.p)),/MIDI 2.0/);
  q.history();assert.equal(write(q.p)[1][2],0xffffffff);
});

test('A cut keeps physical beats and exact low bits, a tie rejoins the envelope with the real final release',()=>{
  const rows=[[0,ON+3,0xa1217900],[48,BEND,raw],[71,PRESS,0x87123456],[144,BEND,0x88000321],[192,OFF+2,end]];
  const s=session(read(rows)),first=notes(s.p)[0];
  Edits.split(s,1);
  const [a,b]=notes(s.p);
  assert.equal(a,first);assert.notEqual(a.expression,b.expression);assert.notEqual(a.midi2,b.midi2);
  assert.equal(a.midi2.release,undefined);assert.equal(a.offOrder,undefined);
  assert.equal(b.midi2.release,0xa12b);assert.equal(b.onOrder,undefined);
  assert.deepEqual(a.expression.points.map(x=>Math.round(X.time(a,x)*96)),[48,71]);
  assert.deepEqual(b.expression.points.map(x=>Math.round(X.time(b,x)*96)),[96,96,144]);
  const bend=()=>write(s.p).filter(x=>x[1]===BEND);
  assert.deepEqual(bend(),[[48,BEND,raw],[96,BEND,raw],[144,BEND,0x88000321]]);
  assert.equal(write(s.p).at(-1)[2],end);
  s.history();assert.deepEqual(write(s.p),rows);
  s.history(true);assert.deepEqual(bend().map(r=>r[0]),[48,96,144]);
  s.selectAll();Edits.glue(s);
  assert.equal(notes(s.p).length,1);
  assert.deepEqual(write(s.p),rows);
  s.history();assert.equal(notes(s.p).length,2);
  s.history(true);assert.deepEqual(write(s.p),rows);
});

test('A point exactly on the cut belongs to the new attack and is not overwritten by the outgoing reset',()=>{
  const rows=[[0,ON,0x90000000],[48,BEND,raw],[96,BEND,0x83400321],[192,OFF,0]];
  const s=session(read(rows));Edits.split(s,1);
  const wire=write(s.p);
  const early=wire.filter(r=>r[0]===96).map(r=>r[1]);
  assert.deepEqual(early,[OFF,0x40200007,MANAGE+3,BEND,ON]);
  assert.deepEqual(wire.filter(x=>x[1]===BEND).map(x=>x[0]),[48,96]);
  const back=reopen(s.p),right=notes(back)[1];
  near(heard(back,back.tracks[0],right).noteCents,(0x83400321/2**31-1)*4800);
  Edits.glue(s);
  assert.deepEqual(write(s.p),rows);
});

test('The second independent envelope survives glue and a subsequent split of the same selection',()=>{
  const rows=[[0,ON,0x90000000],[48,BEND,raw],[96,OFF,0],[96,ON,0x91000000],[144,BEND,0x88000001],[192,OFF+2,end]];
  const s=session(read(rows));
  Edits.glue(s,notes(s.p));
  assert.deepEqual(write(s.p),[rows[0],rows[1],rows[4],rows[5]]);
  Edits.split(s,1);assert.deepEqual(write(s.p).filter(r=>r[1]===BEND).map(r=>r[0]),[48,96,144]);
  const [first,second]=notes(s.p);
  second.expression.points[0].value=1;second.midi2.velocity=100;
  assert.equal(first.expression.points[0].value,raw);
  assert.equal(first.midi2.velocity,0x9000);
});

test('Duplicate and clone create independent velocity, order and per-note data',()=>{
  const rows=[[0,ON+3,0x91237900],[48,BEND,raw],[96,OFF+2,end]];
  const s=session(read(rows));
  Edits.duplicate(s);
  const [a,b]=notes(s.p);
  b.expression.points[0].value=11;b.expression.points[0].midiOrder[1]=27;
  b.midi2.velocity=4000;b.offOrder[1]=83;
  assert.equal(a.expression.points[0].value,raw);
  assert.equal(a.expression.points[0].midiOrder[1],2);
  assert.equal(a.midi2.velocity,0x9123);assert.equal(a.offOrder[1],3);
  s.history();assert.deepEqual(write(s.p),rows);
});


test('A cut through a sustained key keeps its pedal tail and all pre-cut, post-cut and tail points at physical ticks',()=>{
  const rows=[[0,ON,0x90000000],[24,DAMPER,DOWN],[48,BEND,raw],[144,BEND,0x88000000],
    [192,OFF+2,end],[215,PRESS,0xf0123456],[240,DAMPER,0]];
  const s=session(read(rows));Edits.split(s,1);
  const [a,b]=notes(s.p);
  assert.deepEqual([E.keyUp(a),a.endTime,E.keyUp(b),b.endTime],[1,2.5,2,2.5]);
  assert.equal(X.time(a,a.expression.points[0]),.5);
  const wire=write(s.p);
  assert.deepEqual(wire.filter(r=>r[1]===BEND).map(r=>r[0]),[48,96,144]);
  assert.deepEqual(wire.filter(r=>r[1]===PRESS),[rows[5]]);
  const back=reopen(s.p);
  assert.deepEqual(notes(back).map(n=>[E.keyUp(n),n.endTime]),[[1,2.5],[2,2.5]]);
  assert.deepEqual(write(back),wire);
  Edits.glue(s);assert.deepEqual(write(s.p),rows);
});

test('Incompatible sostenuto capture and disjoint bend ranges refuse the whole gesture before changing any group',()=>{
  const rows=[[0,ON,0x90000000],[24,SOSTENUTO,DOWN],[48,BEND,raw],
    [192,OFF+2,end],[215,PRESS,0xf0123456],[240,SOSTENUTO,0]];
  const s=session(read(rows)),ordinary={midiNote:61,startTime:0,endTime:2,velocity:71};
  s.current.notes.unshift(ordinary);s.commit();s.selectAll();
  const unchanged=(s,edit)=>{
    const before=JSON.stringify(s.p),old=s.undoList.length,selected=[...s.selected];
    edit();
    assert.equal(JSON.stringify(s.p),before);
    assert.equal(s.undoList.length,old);assert.deepEqual([...s.selected],selected);
    assert.ok(s.notices.at(-1));
  };
  unchanged(s,()=>Edits.split(s,1));
  const t=session(read([[0,ON,0x90000000],[48,BEND,raw],[96,OFF,0],
    [96,ON,0x91000000],[144,BEND,0x88000001],[192,OFF+2,end]]));
  notes(t.p)[1].expression.range=2;
  t.current.notes.unshift({...ordinary,endTime:1},{...ordinary,startTime:1});
  t.commit();t.selectAll();
  unchanged(t,()=>Edits.glue(t));
});

test('Joining into a plain note clears the preceding pressure, preserving all real initial and final note attributes',()=>{
  const s=session(read([[0,ON,0x91370000],[48,PRESS,0x89abcdef],[96,OFF,0],
    [96,ON,0x91000000],[192,OFF+2,end]]));
  delete notes(s.p)[1].expression;
  Edits.glue(s);
  const p=reopen(s.p),n=notes(p)[0];
  assert.equal(n.midi2.velocity,0x9137);assert.equal(n.midi2.release,0xa12b);
  assert.ok(heard(p,p.tracks[0],n,.75).pressure>0);
  assert.equal(heard(p,p.tracks[0],n,1.25).pressure,0);
});


const lifted=(p,number=DAMPER)=>p.tracks[0].events.find(e=>e.number===(number>>>8&127)&&e.value===0);
const stamp=n=>n.expression.points.map(x=>Math.round(96*X.time(n,x)));
const pedalRows=(pedal=DAMPER,middle=PRESS)=>[[0,ON,0x90000000],[24,pedal,DOWN],[48,BEND,raw],
  [96,OFF+2,end],[144,middle,0x78765432],[192,pedal,0]];
test('Moving a pedal lift and an actual note stretch use different clocks, with no mutation during rendering',()=>{
  for(const pedal of [DAMPER,SOSTENUTO]){
    const rows=pedalRows(pedal),s=session(read(rows));
    const [n]=notes(s.p),track=s.current;
    lifted(s.p,pedal).beat=3;s.commit();
    assert.deepEqual([E.keyUp(n),n.endTime,n.tail],[1,3,2]);
    assert.deepEqual(stamp(n),[48,144]);
    assert.deepEqual(write(s.p),rows.slice(0,-1).concat([[288,pedal,0]]));
    near(heard(s.p,track,n,1.6).pressure,0x78765432*127/X.MAX);
    const before=JSON.stringify(s.p),mpe=X.render(s.p);
    const member=mpe.project.tracks.find(t=>t.notes.length);
    assert.ok(member.events.some(e=>e.type==='pressure'&&e.beat===1.5&&e.value===0x78765432>>>25));
    assert.equal(JSON.stringify(s.p),before);
    for(let i=0;i<3;i++){
      const result=reopen(s.p);assert.deepEqual(write(result),write(s.p));
      assert.deepEqual(stamp(notes(result)[0]),[48,144]);
    }
    s.history();assert.deepEqual(write(s.p),rows);
    s.history(true);assert.deepEqual(stamp(notes(s.p)[0]),[48,144]);
  }
  const q=session(read([[0,ON,0x90000000],[48,BEND,raw],[96,OFF,0]]));
  notes(q.p)[0].endTime=2;q.commit();
  assert.deepEqual(stamp(notes(q.p)[0]),[96]); // deliberate duration edit stretches the expression
});

test('An early lift keeps inaudible points at their original ticks through JSON, UMP and reopening the pedal',()=>{
  for(const middle of [PRESS,BEND,0x40003c4a,0x40103cfe]){
    const rows=pedalRows(DAMPER,middle),s=session(read(rows));
    const [n]=notes(s.p);
    lifted(s.p).beat=.75;s.commit();
    assert.deepEqual([E.keyUp(n),n.endTime,n.tail],[1,1,undefined]);
    assert.deepEqual(stamp(n),[48,144]);
    assert.equal(n.expression.points.at(-1).after,.5);
    const expr=s.automation.lanes.get(s.current).expression(0,3,t=>t,n);
    assert.deepEqual(expr.changes.filter(x=>x.offset>1).map(x=>x.offset),[]);
    assert.ok(X.describe(s.p,'mpe').warnings.some(w=>w.includes('尾音结束')||w.includes('shortened pedal')));
    const expected=rows.slice(0,-1).concat([[72,DAMPER,0]]).sort((a,b)=>a[0]-b[0]);
    assert.deepEqual(write(disk(s.p)),expected);
    assert.deepEqual(write(reopen(s.p)),expected);
    lifted(s.p).beat=2;s.commit();
    assert.deepEqual(write(s.p),rows);
    assert.equal(n.expression.points.at(-1).after,undefined);
    assert.deepEqual(stamp(n),[48,144]);
    s.history();assert.deepEqual(write(s.p),expected);
    s.history(true);assert.deepEqual(write(s.p),rows);
  }
});

test('A pedal lift moved across a second attack exposes its native point to both voices without doubling the wire count',()=>{
  const rows=[[0,ON,0x90000000],[24,DAMPER,DOWN],[48,BEND,raw],[96,OFF,0],[144,DAMPER,0],
    [168,ON,0xa0000000],[192,PRESS,0x78765432],[216,OFF+2,end]];
  const s=session(read(rows)),[a,b]=notes(s.p);
  lifted(s.p).beat=3;s.commit();
  const saved=JSON.stringify(s.p);
  for(const n of [a,b])near(heard(s.p,s.current,n,2.1).pressure,0x78765432*127/X.MAX);
  assert.equal(JSON.stringify(s.p),saved);
  const back=reopen(s.p),wire=write(s.p);
  assert.equal(wire.filter(r=>r[1]===PRESS).length,1);
  for(const n of notes(back))near(heard(back,back.tracks[0],n,2.1).pressure,0x78765432*127/X.MAX);
  assert.deepEqual(write(back),wire);
  const unheld=session(back);lifted(unheld.p).beat=1.5;unheld.commit();
  assert.deepEqual(write(unheld.p),rows);
  assert.deepEqual(write(reopen(unheld.p)),rows);
  const detached=session(read([...rows.slice(0,5),[168,MANAGE+3,0],...rows.slice(5)]));
  lifted(detached.p).beat=3;detached.commit();
  near(heard(detached.p,detached.current,notes(detached.p)[0],2.1).pressure,0);
});

test('A tail shortened, saved as UMP, reopened and held again uses the retained physical bend without copying it into the note',()=>{
  const rows=pedalRows(DAMPER,BEND),src=session(read(rows));
  lifted(src.p).beat=.75;src.commit();
  const s=session(reopen(src.p)),[n]=notes(s.p);
  assert.equal(n.expression.points.length,1);
  lifted(s.p).beat=2;s.commit();
  const before=JSON.stringify(s.p);
  near(heard(s.p,s.current,n,1.6).noteCents,(0x78765432/2**31-1)*4800);
  assert.equal(JSON.stringify(s.p),before);
  assert.deepEqual(write(s.p),rows);
});

test('Dormant point times survive splitting, joining, moving and global time shifts, without escaping the selected export window',()=>{
  const R=require('../js/midi-region');
  const rows=pedalRows(DAMPER,BEND),s=session(read(rows));
  lifted(s.p).beat=.75;s.commit();
  const expected=write(s.p);
  Edits.split(s,.625);
  assert.equal(stamp(notes(s.p)[1]).at(-1),144);
  Edits.glue(s);
  assert.deepEqual(write(s.p),expected);
  const moved=R.timeNote(notes(s.p)[0],{insert:true,start:0,end:2,move:b=>b+2});
  assert.deepEqual(stamp(moved),[240,336]);
  for(const [end,expectedTicks] of [[1.25,[48]],[1.75,[48,144]]]){
    const cut=R.cut(s.p,{start:0,end});
    assert.deepEqual(write(cut).filter(r=>r[1]===BEND).map(r=>r[0]),expectedTicks);
  }
  s.nudge(1,0);
  assert.deepEqual(stamp(notes(s.p)[0]),[144,240]);
  const bad=JSON.parse(P.json(s.p));
  notes(bad)[0].expression.points[0].after=1;
  assert.throws(()=>P.parse(bad),/MPE/);
});


test('Clearing an inherited curve resets just this attack and reapplies other full-width dimensions',()=>{
  const rows=[[0,ON,0x12340000],[36,BEND,raw],[36,PRESS,0x40506070],[48,OFF,0x23340000],
    [96,ON,0x12340000],[144,OFF,0x23340000]];
  const s=session(read(rows)),n=notes(s.p)[1],draft=X.cloneNote(n);
  draft.expression.points=draft.expression.points.filter(x=>x.type!=='bend');
  Object.assign(n,X.finishEdit(n,draft));s.commit();
  const wire=write(s.p),back=reopen(s.p),t=back.tracks[0],last=notes(back)[1];
  assert.deepEqual(wire.filter(r=>r[0]===96).map(r=>r[1]),[MANAGE+3,PRESS,ON]);
  near(heard(back,t,last).noteCents,0);
  near(heard(back,t,last).pressure,0x40506070*127/X.MAX);
  assert.deepEqual(write(back),wire);
  s.history();assert.deepEqual(write(s.p),rows);
  const early=read([[0,BEND,raw],[48,ON,0x12340000],[96,OFF,0x23340000]]);
  const source=notes(early)[0],edit=X.cloneNote(source);
  edit.expression.points=[];
  Object.assign(source,X.finishEdit(source,edit));
  const clean=reopen(early);
  assert.deepEqual(write(clean).map(r=>r[1]),[BEND,MANAGE+3,ON,OFF]);
  near(heard(clean,clean.tracks[0],notes(clean)[0]).noteCents,0);
});


test('Ordinary notes keep first attack, last release and their own track selection when tied from the score',()=>{
  const p=P.create(),t=p.tracks[0];
  const a={midiNote:60,startTime:0,endTime:1,velocity:73,onOrder:[0,2],release:6,offOrder:[1,3]};
  const b={midiNote:60,startTime:1,endTime:2,velocity:53,release:17,offOrder:[2,8]};
  const c={midiNote:61,startTime:1,endTime:2,velocity:62};
  t.notes=[a,b,c];
  const s=session(p);Edits.glue(s,[a,b]);
  assert.deepEqual(s.current.notes,[a,c]);assert.deepEqual([...s.selected],[a]);
  assert.equal(a.velocity,73);assert.equal(a.release,17);
  assert.deepEqual(a.onOrder,[0,2]);assert.deepEqual(a.offOrder,[2,8]);
  assert.equal(a.midi2,undefined);assert.equal(a.expression,undefined);
  Edits.split(s,1);assert.equal(s.current.notes.length,3);
  assert.equal(a.release,undefined);assert.equal(a.offOrder,undefined);
  Edits.glue(s);assert.equal(s.current.notes.length,2);
  Edits.duplicate(s);assert.equal(s.current.notes.length,3);
  s.history();assert.equal(s.current.notes.length,2);
});
