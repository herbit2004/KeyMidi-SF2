'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const Session=require('../js/session'),Edits=require('../js/edits'),Port=require('../js/devices');
global.bound=(x,a,b)=>Math.max(a,Math.min(b,x));
const read=buffer=>M.read(buffer,'Timing').project;
const disk=p=>P.parse(JSON.parse(P.json(p)));
function fixture(rows,ppq=96){
  const s=new Session({silence(){},play:(...args)=>args},()=>{},()=>{},read(smf(rows,{ppq})));
  s.selected.add(s.current.notes[0]);return s;
}
function voice(p,tick){
  const {lanes}=E.compile(p);
  for(const t of p.tracks)for(const n of t.notes)if(Math.round(n.startTime*p.ppq)===tick){
    const lane=lanes.get(t);
    return {n,t,lane,state:lane.at(n.startTime,n.onOrder),up:Math.round(E.keyUp(n)*p.ppq),
      end:Math.round(lane.soundingEnd(n)*p.ppq)};
  }
  assert.fail('Missing attack at '+tick);
}
// Inspect the actual channel bytes independently of the SMF reader. Include
// a JSON reload and another pedal compilation before writing either format.
function verify(s,tick,expected,check){
  check(s.p);
  const p=disk(s.p);check(p);
  const port=new Port({send(){}},m=>assert.fail(m));port.prepare(s);
  assert.deepEqual(port.messages.filter(e=>Math.round(e.beat*p.ppq)===tick).map(e=>e.data),expected);
  const before=JSON.stringify(p);
  for(const f of [0,1]){
    const data=M.write(M.exchange(p).project,f);
    const tied=scan(data).filter(e=>e.status<240&&e.tick===tick);
    assert.deepEqual(tied.map(e=>[e.status,...e.data]),expected,'SMF '+f+' @ '+tick);
    check(read(data.buffer));
  }
  assert.equal(JSON.stringify(p),before);
}
const program=[[0,192,12],[64,144,60,100],[96,128,60,43],
  [160,192,42],[160,176,11,35],[160,224,0,80],[240,144,65,72],[288,128,65,10]];
function drag(s,copy){
  const Roll=vm.runInNewContext(fs.readFileSync(require.resolve('../js/roll'),'utf8')+'\nPianoRoll',
    {Project:P,Edits,bound,cancelAnimationFrame(){}});
  const n=s.current.notes[0],point={x:100,y:100,pitch:60,beat:1};
  const roll=Object.assign(Object.create(Roll.prototype),{s,point:e=>e,hit(){},hover(){},info(){},draw(){},
    down:{id:1,n,type:'move',copy,point,ref:{...n},saved:[[n,{...n}]]}});
  roll.move({...point,pointerId:1,x:196,beat:2});roll.end({pointerId:1});
}

test('Note edits · triplet landing uses the new program, expression and bend at exactly the destination tick',()=>{
  for(const op of ['copy','cut','nudge','drag','drag-copy']){
    const s=fixture([program]),before=s.snapshot().data;
    if(op==='nudge')s.nudge(1,0);
    else if(op.startsWith('drag'))drag(s,op==='drag-copy');
    else{s.copy(op==='cut');s.paste(160/96);}
    const [note]=s.selected,preview=s.preview(s.current,note,.1);
    assert.equal(preview[8],'0:42',op);
    verify(s,160,[[192,42],[176,11,35],[224,0,80],[144,60,100]],p=>{
      const {n,state,up}=voice(p,160);
      assert.deepEqual([state.program,state.cc[11],state.bend,up,n.release],[42,35,2048,192,43],op);
    });
    s.history();if(op==='cut')s.history();assert.equal(s.snapshot().data,before);
  }
});

test('Note edits · copied, repeated and snapped releases keep the entire damper tail',()=>{
  for(const [op,a,b,start,down] of [
    ['paste',8,16,480,488],['cut',8,24,96,112],['duplicate',8,48,48,88],
    ['nudge',8,56,104,152],['shorten',56,161,56,152],['lengthen',56,147,56,152]
  ])for(const scale of [1,5]){
    const rows=[[a,144,60,100],[b,128,60,42],[down,176,64,127],[down+384,176,64,0]];
    const s=fixture([rows.sort((a,b)=>a[0]-b[0]).map(([t,...d])=>[t*scale,...d])],96*scale);
    const before=s.snapshot().data;
    if(op==='duplicate')Edits.duplicate(s);
    else if(op==='nudge')s.nudge(1,0);
    else if(op==='paste'||op==='cut'){s.copy(op==='cut');s.paste(start/96);}
    else s.snapNotes(true);
    verify(s,down*scale,[[176,64,127],[128,60,42]],p=>{
      const {n,up,end}=voice(p,start*scale);
      assert.deepEqual([up,end,n.release],[down*scale,(down+384)*scale,42],op);
    });
    s.history();if(op==='cut')s.history();assert.equal(s.snapshot().data,before);
  }
});

test('Note edits · moving a pedal-held key back to beat zero preserves its physical duration',()=>{
  const s=fixture([[[16,176,64,127],[144,176,64,0],[1600,144,60,85],[1604,176,64,127],
    [1616,128,60,44],[1728,176,64,0]]]);
  s.copy();s.paste(0);
  verify(s,16,[[176,64,127],[128,60,44]],p=>{
    for(const [start,stop] of [[0,144],[1600,1728]]){
      const {n,up,end}=voice(p,start);
      assert.deepEqual([up,end,n.release],[start+16,stop,44]);
    }
  });
});

test('Note edits · moving between tracks adopts the destination pedal without changing physical release',()=>{
  const s=fixture([[[56,144,60,80],[152,128,60,47]],[[0,193,21],[152,177,64,127],[536,177,64,0]]]);
  const before=s.snapshot().data;
  s.toTrack(s.p.tracks[1]);
  verify(s,152,[[177,64,127],[129,60,47]],p=>{
    const {n,t,state,up,end}=voice(p,56);
    assert.deepEqual([t.channel,state.program,up,end,n.release],[1,21,152,536,47]);
  });
  s.toTrack(s.p.tracks[0]);
  const {up,end}=voice(s.p,56);assert.deepEqual([up,end],[152,152]);
  s.history();s.history();assert.equal(s.snapshot().data,before);
});

test('Note edits · poly pressure and linked bends keep their explicit positions after a moved attack',()=>{
  for(const op of ['cut','linked']){
    const s=fixture([[[0,192,12],[64,144,60,100],[64,160,60,87],[64,224,0,67],
      [96,128,60,76],[112,160,60,0],[160,192,42]]]);
    if(op==='linked'){s.linkExpression=true;s.nudge(1,0);}
    else{s.copy(true);s.paste(160/96);}
    const expected=[[192,42],[144,60,100],[160,60,87]];
    if(op==='linked')expected.push([224,0,67]);
    verify(s,160,expected,p=>{
      const {n,state,lane}=voice(p,160);
      assert.deepEqual([state.program,state.poly[60],state.bend],[42,0,op==='linked'?0:384]);
      assert.deepEqual([lane.at(n.startTime).poly[60],lane.at(n.startTime).bend],[87,384]);
    });
  }
});

test('Note edits · zero-tick Off and poly pressure keep both original ranks when copied',()=>{
  for(const order of [0,1]){
    const edges=[[64,128,60,76],[64,160,60,87]];if(order)edges.reverse();
    const s=fixture([[[64,144,60,100],...edges]]);
    s.copy(true);s.paste(160/96);
    verify(s,160,[[144,60,100],...edges.map(e=>e.slice(1))],p=>{
      const {n}=voice(p,160);
      assert.ok(n.zeroTick>0);assert.equal(n.release,76);
    });
  }
});

test('Note edits · existing release ranks override the default damper rule, even after cutting back in place',()=>{
  for(const held of [false,true]){
    const edges=[[152,128,60,76],[152,176,64,127]];if(held)edges.reverse();
    const s=fixture([[[0,192,3],[64,144,60,100],[64,192,42],...edges,[536,176,64,0]]]);
    s.copy(true);s.paste(64/96);
    verify(s,152,edges.map(e=>e.slice(1)),p=>{
      const {state,up,end}=voice(p,64);
      assert.deepEqual([state.program,up,end],[3,152,held?536:152]);
    });
  }
});

test('Note edits · intentionally off-grid input stays on its own side of the boundary',()=>{
  for(const d of [-1e-10,1e-10]){
    const s=fixture([program]);s.copy();s.paste(160/96+d);
    const {n,state}=voice(s.p,160);
    assert.ok(Math.abs(n.startTime-(160/96+d))<1e-14);
    assert.equal(state.program,d<0?12:42);
    const pedal=fixture([[[8,144,60,100],[16,128,60,42],[488,176,64,127],[872,176,64,0]]]);
    pedal.copy();pedal.paste(5+d);
    const v=voice(disk(pedal.p),480);
    assert.ok(Math.abs(E.keyUp(v.n)-(488/96+d))<1e-14);
    assert.equal(v.end,d<0?488:872);
  }
});

test('Section, clip and linked repeats · the same triplet landing honors controls from a different MTrk',()=>{
  const Sections=require('../js/sections'),Clips=require('../js/clips');
  for(const op of ['section','repeat','link','move','copy']){
    const s=fixture([program.filter(e=>e[0]!==160),program.filter(e=>e[0]===160)]);
    const p=s.p,t=p.tracks.find(t=>t.notes.length);
    const clip={start:0,end:1,name:'Triplet'};
    t.clips=[clip];
    if(op==='section')Sections.transfer(p,t,clip,{to:1,controls:false});
    else{
      const rows=new Map(p.tracks.map(x=>[x,Clips.row(x,P.clock(p))]));
      Clips.apply(rows,[rows.get(t)[0]],op,{delta:1,to:1,count:1,ppq:p.ppq,project:p});
    }
    s.commit();
    verify(s,160,[[192,42],[176,11,35],[224,0,80],[144,60,100]],p=>{
      const {n,state}=voice(p,160);
      assert.equal(n.startTime,160/96,op);
      assert.deepEqual([state.program,state.cc[11],state.bend],[42,35,2048],op);
    });
  }
});
