'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const Session=require('../js/session'),C=require('../js/curve-tools');
const {smf,scan}=require('./smf-wire.cjs');

const read=bytes=>M.read(bytes.buffer||bytes,'Control probe').project;
const session=p=>new Session({silence(){}},()=>{},()=>{},p);
const voice=p=>p.tracks.find(t=>t.notes.length);
const at=(bytes,tick)=>scan(bytes).filter(e=>e.tick===tick&&e.status<240).map(e=>[e.status,...e.data]);
function edit(s,cc,patch){
  const t=voice(s.p),key='cc:'+cc,x=C.points(s,t,[key]).get(key).find(v=>!v.reset);
  assert.ok(x);
  C.write(s,t,[x],patch?[{...x,...patch}]:[]);
  s.commit();
}
function expr(p){
  const t=voice(p),n=t.notes[0];
  return E.compile(p).lanes.get(t).expression(n.startTime,n.endTime,b=>b,n);
}

for(const cc of [6,7])test('Replacing CC'+cc+' with a moved point must not restore the old MSB/LSB order',()=>{
  const raw=smf([[[0,177,101,0],[0,177,100,0],[0,225,0,96],[0,145,60,84],
    [1,177,cc,12],[4,177,cc,3],[4,177,cc+32,75],[47,129,60,36]]]);
  const s=session(read(raw));
  assert.deepEqual(M.write(s.p,0),new Uint8Array(raw));
  edit(s,cc,{beat:4/96});
  const check=st=>cc===6?assert.equal(st.range,12):assert.deepEqual([st.cc[7],st.cc[39]],[12,undefined]);
  check(s.automation.lanes.get(voice(s.p)).at(4/96));
  for(const fmt of [0,1]){
    const bytes=M.write(M.exchange(s.p).project,fmt),p=read(bytes);
    assert.deepEqual(at(bytes,4),[[177,cc+32,75],[177,cc,12]]);
    check(E.compile(p).lanes.get(voice(p)).at(4/96));
  }
  s.history();
  assert.deepEqual(M.write(s.p,0),new Uint8Array(raw));
});

for(const [cc,v] of [[6,17],[39,70]])test('Same-rank CC'+cc+' moved from a separate MTrk reaches the attack',()=>{
  const raw=smf([[[10,145,60,84],[47,129,60,36]],[
    [0,177,7,67],[0,177,101,0],[0,177,100,0],[0,225,0,80],
    [2,177,cc,v],[2,177,cc,v],[10,177,10,64]]]);
  const s=session(read(raw));
  assert.deepEqual(M.write(s.p,1),new Uint8Array(raw));
  edit(s,cc,{beat:10/96,value:v+10});
  const check=p=>{
    const {initial,changes}=expr(p);
    assert.equal(cc===6?initial.range:initial.cc[39],v+10);
    assert.deepEqual(changes.map(c=>[c.offset,c.event.number]),[[0,10]]);
  };
  check(s.p);
  for(const fmt of [0,1])for(const input of [s.p,{...s.p,midiFile:undefined}]){
    const bytes=M.write(M.exchange(input).project,fmt);
    assert.deepEqual(at(bytes,10),[[177,cc,v+10],[145,60,84],[177,10,64]]);
    check(read(bytes));
  }
});

// Compare actual attack and the state after each tick. Revoicing folds
// member RPN changes into 14-bit bends, so compare the resulting pitch.
function plan(p){
  const {initial:st,changes}=expr(p),rows=new Map();
  function save(tick){
    const pitch=st.bend*st.range/(st.bend>0?8191:8192)+(st.coarse||0)+
      ((st.zoneCents||0)+(st.noteCents||0)+(st.fine||0))/100;
    rows.set(tick,[st.cc[2],st.cc[34],st.cc[4],st.cc[36],st.cc[11],st.cc[43],pitch]);
  }
  save('attack');
  for(const {event,offset} of changes){
    E.apply(st,event);
    save(3+Math.round(96*offset));
  }
  return rows;
}
for(const upper of [false,true])test((upper?'Upper':'Lower')+' MPE revoicing carries edited, moved and deleted fine controls',()=>{
  const rows=[[0,176,101,0],[0,176,100,6],[0,176,6,1],[0,176,101,127],[0,176,100,127],[0,176,7,120],
    [1,177,101,0],[1,177,100,0],[1,177,6,12],[1,177,38,50],
    [2,225,0,80],[2,177,11,119],[2,177,43,81],[2,177,2,68],[2,177,34,127],[2,177,4,77],[2,177,36,33],
    [3,145,60,92],[3,176,11,44],[6,177,43,33],[9,177,6,24],[9,177,38,0],
    [12,224,0,105],[12,225,91,75],[16,129,60,36]];
  const raw=smf([rows.map(([tick,status,...data])=>[tick,upper?status^15:status,...data])]);
  for(const patch of [{value:49},{beat:7/96},null]){
    const s=session(read(raw));
    edit(s,34,patch);
    const expected=plan(s.p);
    assert.deepEqual(expected.get('attack').slice(0,-1),[68,patch?.value,77,33,119,81]);
    assert.deepEqual(expected.get(3).slice(4,6),[44,undefined]);
    assert.deepEqual(expected.get(6).slice(4,6),[44,33]);
    if(patch?.beat)assert.equal(expected.get(7)[1],127);
    for(const fmt of [0,1]){
      const result=plan(read(M.write(M.exchange(s.p).project,fmt)));
      assert.deepEqual([...result.keys()],[...expected.keys()]);
      for(const [tick,row] of expected){
        const observed=result.get(tick);
        assert.deepEqual(observed.slice(0,-1),row.slice(0,-1));
        assert.ok(Math.abs(observed.at(-1)-row.at(-1))<.003,'pitch at '+tick);
      }
    }
  }
});

test('Value-only CC edits keep the authored MPE zone, inactive member setup and unrelated channel data',()=>{
  for(const upper of [false,true])for(const format of [0,1]){
    const ch=upper?12:3,m=upper?15:0,cc=176+ch,master=176+m;
    const manager=[[0,master,101,0],[0,master,100,6],[0,master,6,3],[0,master,101,127],[0,master,100,127],
      [1,master,11,72],[2,master,92,73]];
    const member=[[3,cc,2,45],[3,cc,34,52],[4,ch+224,0,65],[5,ch+144,62,90],[6,ch+208,67],
      [7,cc,70,58],[8,ch+128,62,49],[15,cc,2,1],[16,ch+224,0,64]];
    const rows=format?[manager,member]:[[...manager,...member]];
    const raw=smf(rows,{format}),s=session(read(raw));
    edit(s,34,{value:99});
    const p=P.parse(JSON.parse(P.json(s.p))),plan=M.expressionPlan(p);
    assert.ok(plan.preserved,'unexpected reallocation on CC-only edit');
    const expected=scan(raw);
    const point=expected.find(e=>e.status===cc&&e.data[0]===34);
    point.data[1]=99;
    assert.deepEqual(scan(M.write(M.exchange(p).project,format)),expected);
    assert.equal(voice(read(M.write(p,format))).channel,ch);
  }
});

test('Reallocated member carries switch, sound, general purpose and effects controls during the note',()=>{
  const nums=[68,69,70,75,76,77,78,79,80,81,82,83,92,94,95];
  const rows=[[0,176,101,0],[0,176,100,6],[0,176,6,3],
    ...nums.map(k=>[1,179,k,29]),[2,147,62,76],[6,227,0,69],
    ...nums.map(k=>[7,179,k,100]),[18,131,62,44]];
  const s=session(read(smf([rows])));
  voice(s.p).notes[0].startTime=3/96;
  s.commit();
  assert.ok(!M.expressionPlan(s.p).preserved);
  for(const f of [0,1]){
    const q=read(M.write(M.exchange(s.p).project,f)),lane=E.compile(q).lanes.get(voice(q));
    for(const k of nums){
      assert.equal(lane.at(3/96).cc[k],29,'chased CC'+k);
      assert.equal(lane.at(7/96).cc[k],100,'changed CC'+k);
    }
  }
});
