'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project');
const E=P.events,C=require('../js/curve-tools'),Session=require('../js/session'),Midi=require('../js/midi'),Edits=require('../js/edits');
global.bound=(x,a,b)=>Math.max(a,Math.min(b,x));
const note=(startTime=1,endTime=2,midiNote=60,velocity=91)=>({startTime,endTime,midiNote,velocity});
const bend=(beat,value=0)=>({beat,type:'bend',value});
const cc=(beat,value=0,number=11)=>({beat,type:'cc',value,number});
const pt=(id,beat,value)=>({id,beat,value});
const session=(notes=[note()],events=[],options={})=>{
  const p=P.create(),t=p.tracks[0];
  Object.assign(t,{events,notes},options);
  const notices=[];
  const s=new Session({silence(){}},()=>{},m=>notices.push(m),p);
  return {s,t,p,notices};
};
test('Bezier handles change both time and value. Discrete output stays on PPQ ticks and bounded',()=>{
  const h=C.handles({beat:0,value:-8192},{beat:2,value:8191});
  assert.ok(Math.abs(C.bezierAt(h,1))<1);
  h[1].beat=.02;h[2].beat=.09;
  assert.ok(C.bezierAt(h,1)>3800);
  for(const ppq of [1,7,48,480,9600]){
    const points=C.sample('bend',h,ppq);
    assert.deepEqual(points[0],pt('bend',0,-8192));assert.deepEqual(points.at(-1),pt('bend',2,8191));
    assert.ok(points.length<=2*ppq+1);
    for(const [i,p] of points.entries()){
      assert.equal(p.beat,Math.round(p.beat*ppq)/ppq);
      if(i)assert.ok(points[i-1].beat<p.beat);
      assert.ok(Number.isInteger(p.value) && p.value>=-8192 && p.value<=8191);
    }
  }
  assert.deepEqual(C.sample('cc:11',C.handles(pt('cc:11',1,2),pt('cc:11',1,127)),480),[]);
  assert.ok(C.sample('tempo',C.handles({beat:0,value:5},{beat:1e7,value:6000}),480).length<=4097);
});
test('Velocity is tied to original attacks. Paste matches simultaneous notes, never removes notes or changes time',()=>{
  const notes=[note(0,1),note(0,1,67),note(1,2),note(2,3),note(2,3,67)];
  const {s,t}=session(notes);
  const old=notes.map(n=>({...n}));
  const row=C.points(s,t,['velocity']).get('velocity');
  const sample=C.sample('velocity',C.handles({beat:0,value:10},{beat:1,value:80}),480,row);
  assert.deepEqual(sample.map(p=>p.value),[10,10,80]);
  assert.deepEqual(C.transform(row,{time:1,stretch:2}).map(p=>p.beat),[0,0,1,2,2]);
  C.write(s,t,row,sample);s.commit();
  assert.deepEqual(t.notes.map(n=>n.velocity),[10,10,80,91,91]);
  const paste=C.paste([pt('velocity',0,67),pt('velocity',0,89)],2,480,row);
  C.write(s,t,[],paste);s.commit();assert.deepEqual(t.notes.map(n=>n.velocity),[10,10,80,67,89]);
  assert.deepEqual(t.notes.map(n=>n.startTime),[0,0,1,2,2]);
  C.write(s,t,row,[]);assert.equal(t.notes.length,5);
  s.history();s.history();assert.deepEqual(s.current.notes,old);
});
test('Multi-lane transforms, non-uniform timing, data limits, RPN ties and endpoint simplification',()=>{
  const a=[pt('cc:1',1,10),pt('bend',1,-8100),pt('cc:1',1.125,127),pt('cc:1',1.5,50),pt('cc:1',2,52),pt('cc:1',3,51)];
  const source=JSON.stringify(a);
  assert.deepEqual(C.transform(a,{action:'reverse'}).filter(p=>p.id==='cc:1').map(p=>p.value),[51,52,50,127,10]);
  assert.equal(C.transform(a,{action:'invert'})[0].value,127);
  assert.equal(C.transform(a,{action:'smooth'})[1].value,79);
  assert.deepEqual(C.transform(a,{time:-9,stretch:2,gain:2}).map(p=>p.beat),[0,.25,1,2,4,0]);
  assert.deepEqual(C.transform(a,{value:1}).map(p=>p.value),[127,127,127,127,127,8191]);
  assert.equal(JSON.stringify(a),source);
  const line=Array.from({length:120},(_,i)=>pt('cc:11',i/50,i));
  const simple=C.transform(line,{action:'simplify'});
  assert.ok(simple.length<line.length && simple.length>2);
  assert.deepEqual(simple[0],line[0]);assert.deepEqual(simple.at(-1),line.at(-1));
  for(const p of line)assert.ok(Math.abs(p.value-simple[E.upper(simple,p.beat)-1].value)<=127*.015);
  assert.equal(C.channelData(101),true);assert.equal(C.channelData(11),false);
});
test('Shared channel edits keep true message owners, other channels, control resets, hidden program data and tempo zero',()=>{
  const first=cc(1,25),second=cc(1,92),other=cc(1,30),reset=cc(3,0,121);
  const {s,p,t}=session([], [bend(1),first,reset],{channel:2});
  const sibling=P.track('0:0',1,{channel:2,events:[second,...E.rangeEvents(2,12)]});
  const foreign=P.track('0:0',2,{channel:3,events:[other]});
  p.tracks.push(sibling,foreign);p.tempos=[{beat:1,bpm:90}];s.commit();
  const rows=C.points(s,t,['cc:11','bend','tempo']);
  const line=rows.get('cc:11');
  assert.deepEqual(line.map(p=>p.value),[25,92,127]);assert.ok(line.at(-1).reset);
  assert.equal(C.at(s,t,'cc:11',3),127);
  const tempo=rows.get('tempo'),before=s.snapshot().data;
  C.write(s,t,[line[1],...tempo],[{...line[1],beat:1.5,value:57},{...tempo[0],value:98},{...tempo[1],beat:2}]);s.commit();
  assert.deepEqual(sibling.events[0],cc(1.5,57));assert.ok(t.events.includes(first));
  assert.deepEqual(E.lane(sibling.events).at(4).range,12);assert.deepEqual(foreign.events,[other]);
  assert.equal(p.bpm,98);assert.deepEqual(p.tempos,[{beat:2,bpm:90}]);
  const row=C.points(s,t,['tempo']).get('tempo');
  C.write(s,t,row,[]);assert.equal(p.bpm,98);assert.deepEqual(p.tempos,[]);
  s.history();assert.equal(s.snapshot().data,before);
});
test('Curves survive JSON and both SMF formats, including negative pitch, pressure, selected CC and conductor tempo',()=>{
  const {s,p,t}=session([note(0,8)]);
  const keys=['bend','cc:11','pressure','poly:60','tempo'];
  const data=keys.flatMap((id,i)=>{
    const [a,b]=[[-6000,5500],[25,100],[10,80],[0,127],[72,172]][i];
    return C.sample(id,C.handles({beat:1,value:a},{beat:5,value:b}),p.ppq);
  });
  C.write(s,t,[],data);s.commit();
  const before=JSON.stringify(p);
  const movies=[P.parse(JSON.parse(before)),...([0,1].map(format=>Midi.read(Midi.write(p,format).buffer,'edited').project))];
  for(const project of movies){
    const restored=project.tracks.flatMap(t=>t.events);
    for(const id of keys){
      const a=data.filter(p=>p.id===id),b=id==='tempo'?project.tempos:restored.filter(e=>C.key(e)===id);
      assert.equal(a.length,b.length,id);
      for(const [i,original] of a.entries()){
        assert.equal(original.beat,b[i].beat);assert.ok(Math.abs(original.value-(b[i].bpm??b[i].value))<.01);
      }
    }
  }
  assert.equal(JSON.stringify(p),before);
});
test('Opt-in expression follows nudge, pitch-specific aftertouch and duplication once, skips pedal, program and RPN',()=>{
  const n=note(1,4);n.tail=2;
  const {s,t}=session([n],[cc(.5,80),cc(1,66),cc(1.25,127,64),bend(1.375,70),
    {beat:1.5,type:'poly',number:60,value:40},{beat:1.6,type:'poly',number:69,value:2},
    {beat:1.75,type:'program',value:32},...E.rangeEvents(1.75,10),bend(2),bend(3),cc(4,0,64)]);
  s.selected.add(n);
  const before=JSON.stringify(t.events);
  s.nudge(.25,0);assert.equal(JSON.stringify(t.events),before);
  s.nudge(-.25,0);s.linkExpression=true;s.lastGroup='';
  s.nudge(.5,2);
  const has=(type,beat,number)=>t.events.some(e=>e.type===type && e.beat===beat && e.number===number);
  assert.ok(has('cc',1.5,11) && has('bend',1.875) && has('poly',2,62) && has('poly',1.6,69));
  assert.ok(has('cc',1.25,64) && has('bend',2.5) && has('bend',3) && has('program',1.75));
  assert.equal(t.events.filter(e=>e.beat===1.75).length,7);
  s.history();assert.equal(JSON.stringify(s.current.events),before);
  const now=s.current;s.selected.add(now.notes[0]);Edits.duplicate(s);
  assert.equal(now.notes.length,2);assert.ok(now.events.filter(e=>e.type==='bend').length>=4);
});
test('Shared note conflicts stay put and a single note can move to a free channel with chased controls',()=>{
  const n=note(1,2),other=note(1,2,67);
  const {s,p,t,notices}=session([n,other],[...E.rangeEvents(.25,6),cc(.5,72),bend(1.25,1234),bend(2)],{channel:1});
  const peer=P.track('0:0',1,{channel:1,events:[{type:'pressure',beat:.75,value:43}]});
  p.tracks.push(peer);s.commit();s.selected.add(n);s.linkExpression=true;
  s.nudge(.5,0);assert.equal(t.events.find(e=>e.type==='bend').beat,1.25);assert.equal(notices.length,1);
  const isolated=C.separate(s,n,Midi,'Solo');
  assert.ok(isolated && isolated.channel!==1 && isolated.channel!==9);
  assert.deepEqual(isolated.notes,[n]);assert.deepEqual(t.notes,[other]);
  const state=E.lane(isolated.events).at(1.5);
  assert.deepEqual([state.cc[11],state.bend,state.range,state.pressure],[72,1234,6,43]);
  assert.ok(Midi.write(p,0).length>50);
  const drums=P.track('128:0',2);assert.equal(C.spare(s,drums,Midi),null);
  for(let channel=0;channel<16;channel++)p.tracks.push(P.track('0:0',3,{channel}));
  assert.equal(C.spare(s,t,Midi),null);assert.equal(C.separate(s,other,Midi,'Solo'),undefined);
});
