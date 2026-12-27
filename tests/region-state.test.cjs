'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const C=require('../js/clips'),G=require('../js/global-time'),R=require('../js/midi-region');
const Session=require('../js/session');
global.bound=(x,a,b)=>Math.max(a,Math.min(b,x));

const read=raw=>M.read(raw,'events').project;
const one=events=>read(smf([events],{ppq:96,format:0}));
const file=p=>P.parse(JSON.parse(P.json(p)));
const session=p=>new Session({silence(){}},()=>{},()=>{},p);
const rows=p=>new Map(p.tracks.map(t=>[t,C.row(t,P.clock(p))]));
const removeBar=p=>G.edit(p,G.plan(p,{action:'delete',bar:2,count:1})).project;
const write=(p,f)=>M.write(M.exchange(p).project,f);
const wire=(p,f)=>scan(write(p,f)).filter(e=>e.status<240).sort((a,b)=>a.tick-b.tick);
const round=(p,f)=>read(write(p,f).buffer);
function variants(p){
  E.compile(p);
  const saved=file(p);
  return [p,saved,round(saved,0),round(saved,1)];
}
function voices(p){
  const automation=E.compile(p);
  return p.tracks.flatMap(t=>t.notes.map(n=>{
    const lane=automation.lanes.get(t),st=lane.at(n.startTime,n.onOrder);
    return {n,t,st,up:E.keyUp(n),end:lane.soundingEnd(n),lane};
  })).sort((a,b)=>a.n.startTime-b.n.startTime||a.n.midiNote-b.n.midiNote);
}
function apply(p,op,options){
  const r=rows(p),units=[r.get(p.tracks[0])[0]];
  return C.apply(r,op==='paste'?C.snapshot(units):units,op,options);
}

test('Clip transfers preserve PC before and after the attack, pressure, expression and CC66 capture',()=>{
  for(const op of ['copy','move','paste','repeat','link']){
    const p=one([[0,192,3],[0,144,60,80],[0,192,8],[0,208,55],[0,160,60,70],[0,176,66,127],
      [24,128,60,25],[96,176,121,0]]);
    apply(p,op,{to:4,delta:4,count:1});
    for(const q of variants(p)){
      const {n,up,end,st,lane}=voices(q).at(-1);
      assert.deepEqual([n.startTime,up,end,n.release,st.program,st.pressure,st.poly[60]??0],[4,4.25,5,25,3,0,0],op);
      const live=lane.at(4);
      assert.deepEqual([live.program,live.pressure,live.poly[60],live.cc[66]],[8,55,70,127],op);
    }
    for(const f of [0,1])assert.deepEqual(wire(p,f).filter(x=>x.tick===384).map(x=>x.status),
      [192,144,192,208,160,176],op);
  }
});

test('Ordinary clip copies own pressure points, order stamps and per-note data',()=>{
  const p=one([[0,144,60,90],[0,160,60,71],[96,128,60,0]]);
  const t=p.tracks[0],n=t.notes[0];
  n.expression={range:24,points:[{at:0,type:'bend',value:1200,midiOrder:[0,3]}]};
  const r=rows(p),saved=C.snapshot(r.get(t));
  C.apply(r,saved,'paste',{delta:4});
  const [a,b]=t.notes;
  assert.notEqual(saved[0].notes[0].onOrder,a.onOrder);
  assert.notEqual(saved[0].events[0].midiOrder,t.events[0].midiOrder);
  assert.deepEqual(b.expression.points[0].midiOrder,[4,3]);
  b.expression.points[0].value=0;
  assert.equal(a.expression.points[0].value,1200);
  assert.equal(saved[0].notes[0].expression.points[0].value,1200);
});

test('Adjacent repeated clips lift the preceding pedal before a new capture, retaining linked edits and undo',()=>{
  for(const pedal of [64,66])for(const op of ['repeat','link']){
    const p=one([[0,144,60,80],[0,176,pedal,127],[24,128,60,25],[48,144,63,92],[96,144,65,92],
      [384,128,63,20],[384,128,65,20],[384,176,pedal,0]]);
    const s=session(p),before=s.snapshot().data;
    apply(p,op,{to:4,count:2});s.commit();
    for(const q of variants(p))assert.deepEqual(voices(q).map(x=>x.end),[4,4,4,8,8,8,12,12,12]);
    for(const f of [0,1])assert.deepEqual(wire(p,f).filter(e=>e.tick===384).map(e=>[e.status,e.data[1]]),
      [[128,20],[128,20],[176,0],[144,80],[176,127]]);
    if(op==='link'){
      const t=p.tracks[0];
      assert.ok(t.clips.every(c=>c.link&&c.link===t.clips[0].link));
      t.notes.find(n=>n.startTime===4).velocity=54;s.commit();
      assert.deepEqual(t.notes.filter(n=>n.midiNote===60).map(n=>n.velocity),[54,54,54]);
      t.events.find(e=>e.beat===8&&e.value===127).value=99;s.commit();
      assert.deepEqual(t.events.filter(e=>e.value).map(e=>e.value),[99,99,99]);
      s.history();s.history();
    }
    s.history();assert.equal(s.snapshot().data,before);
    s.history(true);assert.deepEqual(voices(s.p).map(x=>x.end),[4,4,4,8,8,8,12,12,12]);
  }
});

test('Left trim preserves bank latch, pending bank, independent RPN, opaque NRPN and pedal history',()=>{
  const p=one([[0,176,0,1],[0,176,32,2],[0,192,3],[0,176,101,0],[0,176,100,0],[0,176,6,12],
    [12,176,101,0],[12,176,100,2],[12,176,6,66],[24,144,60,74],[32,192,8],
    [36,176,0,3],[36,176,32,4],[40,176,66,127],[48,176,99,1],[48,176,98,2],
    [48,176,6,75],[48,176,38,25],[48,176,96,0],[60,224,68,72],[72,160,60,87],
    [144,128,60,18],[240,176,66,0]]);
  apply(p,'trim',{start:1,end:3});
  for(const q of variants(p)){
    const {st,n,up,end,lane}=voices(q)[0],now=lane.at(1);
    assert.deepEqual([n.startTime,up,end,st.bank,st.program,st.range,st.coarse],[1,1.5,2.5,130,3,12,2]);
    assert.deepEqual([now.bank,now.program,now.cc[0],now.cc[32],now.selector,now.poly[60],now.bend],
      [130,8,3,4,'nrpn',87,1092]);
  }
  for(const f of [0,1])assert.deepEqual(wire(p,f).filter(e=>e.status===176&&[99,98,6,38,96].includes(e.data[0]))
    .map(e=>e.data).slice(-5),[[99,1],[98,2],[6,75],[38,25],[96,0]]);
});

test('Piano-roll cut, paste and linked nudge leave ranked key pressure after the attack',()=>{
  for(const op of ['copy','cut','nudge']){
    const p=one([[0,144,60,95],[0,160,60,84],[0,224,52,77],[96,128,60,0],[96,160,60,0]]);
    const s=session(p),before=s.snapshot().data;
    s.selected.add(p.tracks[0].notes[0]);
    if(op==='nudge'){s.linkExpression=true;s.nudge(2,0);}
    else{s.copy(op==='cut');s.paste(2);}
    for(const f of [0,1]){
      const target=wire(p,f).filter(e=>e.tick===192).map(e=>e.status);
      assert.deepEqual(target,op==='nudge'?[144,160,224]:[144,160]);
    }
    for(const q of variants(p)){
      const {st,lane}=voices(q).at(-1);
      assert.equal(st.poly[60]??0,0);assert.equal(lane.at(2).poly[60],84);
      if(op==='nudge')assert.equal(st.bend,0);
    }
    s.history();if(op==='cut')s.history();assert.equal(s.snapshot().data,before);
  }
});

test('Delete one bar across 1056 release orders, pedal handoffs and CC121 resets',()=>{
  let count=0;
  for(const a of [64,66])for(const b of [64,66])for(const c of [64,66,121]){
    for(const up of [3,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5])for(const releaseFirst of [false,true]){
      for(const series of [
        [[2,a,127],[5,a,0],[6,b,127],[7,c,0]],
        [[2,a,127],[5,b,127],[6,a,0],[7,c,0]],
        [[5,a,127],[6,b,127],[7,c,0]],
        [[2,a,127],[4,a,0],[8,b,127],[7,c,0]]
      ]){
        const events=series.map(([beat,k,v])=>[beat*96,176,k,v]);
        events[releaseFirst?'unshift':'push']([96*up,128,60,20]);
        const p=one([[96,144,60,88],...events,[864,176,64,0],[912,176,66,0]].sort((a,b)=>a[0]-b[0]));
        const old=voices(p)[0],q=removeBar(p);
        const mapped=beat=>beat<4?beat:Math.max(4,beat-4);
        const expected=[mapped(old.up),mapped(old.end),20];
        for(const out of [q,round(q,0),round(q,1)]){
          const now=voices(out)[0];
          assert.deepEqual([now.up,now.end,now.n.release],expected,JSON.stringify({up,series,releaseFirst}));
        }
        count++;
      }
    }
  }
  assert.equal(count,1056);
});

test('Separated clip export chases the omitted reset or explicit zero without replaying skipped notes',()=>{
  for(const gap of [
    [[480,176,121,0]],
    [[480,224,0,64],[480,208,0],[480,160,60,0],[480,176,11,127]]
  ]){
    const p=one([[0,224,40,75],[0,208,70],[0,160,60,68],[0,176,11,76],[0,176,7,90],
      [0,176,101,0],[0,176,100,0],[0,176,6,11],[24,144,60,67],[48,128,60,3],
      ...gap,[576,144,60,22],[600,128,60,6],[816,144,60,65],[840,128,60,23]]);
    const r=rows(p).get(p.tracks[0]),before=JSON.stringify(p),part=R.clips(p,[r[0],r.at(-1)]);
    assert.equal(JSON.stringify(p),before);
    for(const q of variants(part)){
      const notes=voices(q);
      assert.deepEqual(notes.map(x=>x.n.velocity),[67,65]);
      const {st}=notes[1];
      assert.deepEqual([st.bend,st.pressure,st.poly[60]??0,st.cc[11]??127,st.cc[7],st.range],[0,0,0,127,90,11]);
    }
    for(const f of [0,1]){
      const resets=wire(part,f).filter(e=>e.status===176&&e.data[0]===121);
      assert.deepEqual(resets.map(e=>e.tick),gap.length===1?[768]:[]);
    }
  }
});

test('Spliced banks, pending selectors, NRPN increments and pressure survive the next same-tick attack',()=>{
  const p=one([[0,192,1],[0,176,101,0],[0,176,100,0],[0,176,6,12],[0,176,7,72],[48,176,39,65],
    [408,176,7,72],[432,176,0,2],[432,176,32,5],[440,192,3],[441,176,32,13],[445,176,100,2],
    [478,176,6,67],[510,176,99,1],[510,176,98,4],[520,176,6,72],[540,176,38,45],[570,176,96,0],
    [600,176,96,0],[620,176,97,0],[630,224,104,78],[638,160,60,45],[640,208,47],
    [768,144,60,84],[768,192,9],[768,160,60,85],[768,176,6,90],[864,128,60,35]]);
  const q=removeBar(p);
  for(const out of variants(q)){
    const {n,st,lane}=voices(out)[0],next=lane.at(4);
    assert.deepEqual([n.startTime,st.bank,st.program,st.cc[32],st.range,st.coarse,st.selector,st.cc[39]],
      [4,261,3,13,12,3,'nrpn',undefined]);
    assert.deepEqual([st.cc[99],st.cc[98],st.bend,st.pressure,st.poly[60],next.poly[60],next.bank,next.program],
      [1,4,1896,47,45,85,269,9]);
  }
  for(const f of [0,1])assert.deepEqual(wire(q,f).filter(e=>e.status===176&&[96,97].includes(e.data[0]))
    .map(e=>e.data[0]),[96,96,97]);
});

test('Format 1 orders a later PC from an earlier MTrk correctly, preserving names, lyrics and other ports',()=>{
  for(const otherPort of [false,true]){
    const tracks=[[],[[0,255,3,1,65],[576,192,3],[888,255,5,1,88],[888,144,60,91],[912,128,60,2]],
      [[0,255,3,1,66],[480,192,8]]];
    if(otherPort)tracks.push([[0,255,33,1,7],[480,192,45],[888,144,60,82],[912,128,60,1]]);
    const bytes=smf(tracks,{ppq:96,format:1}),p=read(bytes);
    assert.deepEqual(M.write(p,1),new Uint8Array(bytes));
    const q=removeBar(p),state=JSON.stringify(q);
    for(const proj of [q,{...q,midiFile:undefined}]){
      for(const f of otherPort?[1]:[0,1]){
        const after=round(proj,f),notes=voices(after);
        assert.equal(notes.find(x=>x.n.velocity===91).st.program,3);
        if(otherPort)assert.equal(notes.find(x=>x.n.velocity===82).st.program,45);
      }
      const data=scan(write(proj,1));
      assert.deepEqual(data.filter(e=>e.meta===5).map(e=>[e.track,e.tick,e.data]),[[1,504,[88]]]);
      assert.deepEqual(data.filter(e=>e.meta===3).slice(0,2).map(e=>e.data),[[65],[66]]);
      assert.deepEqual(data.filter(e=>e.status===192&&e.tick===384).map(e=>e.data[0]),otherPort?[8,3,45]:[8,3]);
    }
    assert.equal(JSON.stringify(q),state);
  }
});

test('Format 1 can place a recovered pedal between releases from opposite MTrks',()=>{
  const p=read(smf([[],[[96,144,60,77],[672,128,60,41]],[[96,144,61,88],[480,128,61,42]],
    [[576,176,64,127],[864,176,64,0]]],{ppq:96,format:1}));
  const q=removeBar(p);
  for(const out of variants(q))assert.deepEqual(voices(out).map(x=>[x.n.midiNote,x.up,x.end,x.n.release]),
    [[60,4,5,41],[61,4,4,42]]);
  for(const f of [0,1])assert.deepEqual(wire(q,f).filter(e=>e.tick===384).map(e=>[e.status,...e.data]),
    [[128,61,42],[176,64,127],[128,60,41]]);
});

test('Crossed starts straddling a PC are ordered without corrupting same-key pairings',()=>{
  for(const key of [60,61]){
    const p=read(smf([[],[[0,144,60,77],[120,128,60,41]],[[0,144,key,88],[96,128,key,42]],
      [[0,192,3],[0,192,7]]],{ppq:96,format:1}));
    p.tracks[0].notes[0].onOrder=[0,4];p.tracks[1].notes[0].onOrder=[0,2];
    p.tracks[2].events.forEach((e,i)=>e.midiOrder=[0,1+i*2]);
    const before=JSON.stringify(p);
    for(const out of variants(p))assert.deepEqual(voices(out).map(x=>[x.n.velocity,x.st.program,x.up,x.n.release])
      .sort((a,b)=>a[0]-b[0]),[[77,7,1.25,41],[88,3,1,42]]);
    assert.equal(JSON.stringify(p),before);
  }
});

test('Trimming inside a pedal tail retriggers one project tick before the shortened lift',()=>{
  for(const k of [64,66]){
    const p=one([[0,144,60,73],[24,176,k,127],[48,128,60,3],[288,176,k,0]]);
    apply(p,'trim',{start:1,end:2.5,ppq:p.ppq});
    for(const out of variants(p)){
      const {n,up,end}=voices(out)[0];
      assert.equal(n.startTime,1);assert.equal(Math.round(up*96),97);assert.equal(end,2.5);
    }
  }
});

test('Nested shared-key releases with unsafe projected pairings identify the splice instead of swapping releases',()=>{
  const p=read(smf([[],[[0,144,60,77],[672,128,60,41]],[[96,144,60,88],[576,128,60,42]],
    [[192,144,60,66],[480,128,60,43]],[[528,176,64,127],[624,176,64,0]]],{ppq:96,format:1}));
  const q=removeBar(p),before=JSON.stringify(q);
  assert.throws(()=>write(q,1),/第 4 拍通道 1/);
  const old=global.I18n;
  try{
    global.I18n={lang:'en'};
    assert.throws(()=>write(q,1),/beat 4, channel 1/);
  }finally{global.I18n=old;}
  assert.equal(JSON.stringify(q),before);
});

test('Returning to tick zero never revives orders already stale at the clipboard source',()=>{
  const p=one([[0,144,60,73],[0,176,66,127],[24,128,60,4],[96,176,66,0]]);
  const t=p.tracks[0];
  for(const n of t.notes){n.startTime+=4;n.endTime+=4;}
  for(const e of t.events)e.beat+=4;
  assert.equal(voices(p)[0].end,4.25);
  apply(p,'move',{delta:-4});
  for(const out of variants(p))assert.equal(voices(out)[0].end,.25);
});

test('A separate unranked automation track is retained even at the only attack of another track',()=>{
  for(const imported of [false,true])for(const [type,number,value] of [['cc',11,0],['cc',7,40],['cc',10,85],['bend',null,-520],['pressure',null,44]]){
    const p=P.create();p.tracks.push(P.track('0:0',1));
    p.tracks.forEach((t,i)=>Object.assign(t,{name:i?'Control':'Notes',channel:4,...(imported?{midiSource:i}:{midiPort:256,midiDevice:'Local Router'})}));
    p.tracks[0].notes.push({midiNote:60,startTime:0,endTime:1,velocity:85});
    p.tracks[1].events.push({type,beat:0,value,...(number==null?{}:{number})});
    const edited=round(p,1);
    assert.equal(edited.tracks.length,2);
    assert.equal(edited.tracks[1].events[0].value,value);
    assert.equal(edited.tracks[1].events[0].type,type);
    assert.deepEqual(edited.tracks.map(t=>t.name),['Notes','Control']);
  }
});

test('Format 1 keeps both controller slots so FF20 ends before independent lyrics, text, unknown meta and SysEx',()=>{
  assert.equal(M.supportsOrderNotice,true);
  const bytes=smf([[],[[0,255,3,1,65],[0,255,32,1,2],[0,255,4,1,84],[576,192,3],
    [888,255,5,1,88],[890,255,1,1,85],[891,255,127,1,79],[892,240,2,125,247],
    [900,144,60,91],[912,128,60,2]],[[0,255,3,1,66],[480,192,8]]],{ppq:96,format:1});
  const p=read(bytes),untouched=[];
  assert.deepEqual(M.write(p,1,{onOrderNotice:x=>untouched.push(x)}),new Uint8Array(bytes));
  assert.deepEqual(untouched,[]);
  const q=removeBar(p);
  for(const proj of [q,{...q,midiFile:undefined}]){
    const reports=[],out=M.write(proj,1,{onOrderNotice:x=>reports.push(x)});
    assert.equal(reports.length,1);
    const {message,...info}=reports[0];
    assert.match(message,/2 条消息/);
    assert.deepEqual(info,{count:2,controls:2,attacks:0,releases:0,firstBeat:4,channels:[{port:0,channel:0}],emptied:0});
    assert.deepEqual(out,M.write(proj,1));
    assert.equal(Object.hasOwn(out,'midiOrderNotice'),false);
    assert.deepEqual(scan(out).filter(x=>x.status===192).map(x=>[x.track,x.tick,x.data[0]]),[[1,384,8],[2,384,3]]);
    const z=read(out.buffer);
    assert.equal(voices(z)[0].st.program,3);
    assert.deepEqual(z.tracks.map(t=>t.name),['A','B']);
    assert.equal(z.meta.find(x=>x.type===4).midiPrefix,2);
    assert.deepEqual(z.meta.filter(x=>[1,5,127].includes(x.type)).map(x=>[x.type,x.source,x.midiPrefix,...x.data]),
      [[5,1,undefined,88],[1,1,undefined,85],[127,1,undefined,79]]);
    assert.deepEqual(z.smf.sysex.map(e=>[e.source,e.midiPrefix]),[[1,undefined]]);
  }
});

test('An impossible FF20 cancellation reports its beat without firing a success notice',()=>{
  const old=global.I18n;
  try{
    for(const prefixed of [true,false]){
      const start=prefixed?[[0,255,32,1,2],[0,255,4,1,84]]:[];
      const p=read(smf([[],[...start,[96,192,3],[128,255,5,1,88]],
        [[96,144,60,93],[192,128,60,0]]],{ppq:96,format:1}));
      p.tracks[1].patch='0:0';
      p.tracks[0].events[0].midiOrder=[1,2];p.tracks[1].notes[0].onOrder=[1,1];
      for(const proj of [p,{...p,midiFile:undefined}])for(const lang of ['zh','en']){
        global.I18n={lang};
        const notices=[],emit=()=>M.write(proj,1,{onOrderNotice:v=>notices.push(v)});
        if(prefixed){
          assert.throws(emit,lang==='en'?/beat 1\.333333/:/第 1\.333333 拍/);
          assert.deepEqual(notices,[]);
        }else{
          const out=emit();
          assert.deepEqual(scan(out).filter(e=>e.tick===96).map(e=>e.status),[144,192]);
          assert.equal(notices.length,1);assert.equal(notices[0].emptied,1);
          assert.match(notices[0].message,lang==='en'?/1 track has no channel messages/:/1 条轨道将不再包含通道消息/);
        }
      }
    }
  }finally{global.I18n=old;}
});

test('Format 0 and client projects with an ordinary CC11 lane produce no relocation notices',()=>{
  const p=P.create(),calls=[];
  p.tracks=[P.track('0:0',0,{channel:0,notes:[{startTime:0,endTime:1,midiNote:60,velocity:80}]}),
    P.track('0:0',1,{channel:0,events:[{beat:0,type:'cc',number:11,value:75}]})];
  for(const form of [1,0]){
    const a=M.write(p,form,{onOrderNotice:n=>calls.push(n)}),b=M.write(p,form);
    assert.deepEqual(a,b);
  }
  assert.deepEqual(calls,[]);
});

function prefixSplice({crossed=false,sharedPacket=false}={}){
  const tracks=[[],[[492,176,6,12],[768,144,60,79],[936,128,60,44]],
    [[408,176,0,1],[432,192,7]],[[468,176,100,0],[486,176,101,0]]];
  tracks[crossed?3:2].push([420,176,32,2]);
  for(let i=1;i<4;i++){
    const t=tracks[i];
    t.unshift([0,255,3,1,64+i],[0,255,32,1,3+i],[0,255,4,1,69+i]);
    t.push([860+i*4,255,5,1,79+i],[sharedPacket?884:861+i*4,240,3,125,89+i,247]);
    t.sort((a,b)=>a[0]-b[0]);
  }
  return removeBar(read(smf(tracks,{ppq:96,format:1})));
}

test('An isolated splice can reorder complete tracks while retaining performer, lyrics, prefix and key owners',()=>{
  for(const crossed of [false,true]){
    const q=prefixSplice({crossed}),saved=JSON.stringify(q);
    for(const proj of [q,{...q,midiFile:undefined}]){
      const notices=[],bytes=M.write(proj,1,{onOrderNotice:v=>notices.push(v)});
      const z=read(bytes.buffer),events=scan(bytes);
      assert.deepEqual(z.tracks.map(t=>t.name),['B','C','A']);
      assert.deepEqual(events.filter(e=>e.status===144||e.status===128).map(e=>[e.track,e.tick,e.data[1]]),
        [[3,384,79],[3,552,44]]);
      const {n,t,st}=voices(z)[0];
      assert.deepEqual([t.name,n.release,st.bank,st.program,st.range],['A',44,130,7,12]);
      assert.equal(n.offSource,undefined);
      for(const [index,track] of z.tracks.entries()){
        const letter=track.name.charCodeAt(0),meta=z.meta.filter(e=>e.source===index+1);
        const label=meta.find(e=>e.type===4),word=meta.find(e=>e.type===5);
        assert.deepEqual([label.midiPrefix,label.data[0],word.midiPrefix,word.data[0]],[letter-61,letter+5,undefined,letter+15]);
        const packet=events.find(e=>e.track===index+1&&e.status===240);
        assert.deepEqual(packet.data,[125,letter+25,247]);
      }
      assert.equal(notices.length,1);
      const info=notices[0];
      assert.deepEqual([info.tracksReordered,info.firstBeat,info.attacks,info.releases,info.emptied],[3,4,0,0,0]);
      assert.equal(info.count,crossed?2:0);assert.equal(info.count,info.controls);
      assert.deepEqual(info.channels,[{port:0,channel:0}]);
      assert.match(info.message,/3 条完整轨道/);
    }
    assert.equal(JSON.stringify(q),saved);
  }
});

test('Reordering is unsafe when the adjacent tracks also exchange simultaneous SysEx or a cross-track release',()=>{
  for(const sharedPacket of [false,true]){
    const q=prefixSplice({sharedPacket});
    if(!sharedPacket)voices(q)[0].n.offSource=2;
    for(const proj of [q,{...q,midiFile:undefined}]){
      const notices=[],saved=JSON.stringify(proj);
      assert.throws(()=>M.write(proj,1,{onOrderNotice:x=>notices.push(x)}),/独立文字或 SysEx/);
      assert.deepEqual(notices,[]);
      assert.equal(JSON.stringify(proj),saved);
    }
  }
});
