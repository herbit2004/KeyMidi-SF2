'use strict';
// Synthetic MIDI only. Check the editable association, the flattened
// SMF wire independently of the reader, and the project history.
const test=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const K=require('../js/key-pressure'),C=require('../js/clips'),L=require('../js/clip-links'),Session=require('../js/session');
global.bound=(n,a,b)=>Math.min(b,Math.max(a,n));
const copy=x=>JSON.parse(JSON.stringify(x)),reopen=p=>P.parse(JSON.parse(P.json(p)));
const key=(midiNote,startTime,endTime)=>({midiNote,startTime,endTime,velocity:91,release:44});
const cc=(beat,number,value,rank)=>({type:'cc',beat,number,value,...rank&&{midiOrder:[beat,rank]}});
const poly=(beat,number,value)=>({type:'poly',beat,number,value});
const at=(t,time)=>t.notes.find(n=>n.startTime===time);
const read=(p,t,n)=>Object.fromEntries(Object.entries(K.details(p,t,n).fields)
  .map(([name,list])=>[name,list.map(x=>[x.e.beat,x.e.value])]));
const empty={source:[],attack:[],release:[]};
const mark=(start=4,end=8)=>({start,end,name:'Test'});
const session=(p,log=[])=>new Session({silence(){},ctx:{currentTime:0},font:{}},()=>{},m=>log.push(m),p);
const rows=(p,tracks=p.tracks)=>new Map(tracks.map(t=>[t,C.row(t,P.clock(p))]));
function link(s,src,dst,{to=12,count=1,tracks=s.p.tracks,start=4}={}){
  const p=s.p,r=rows(p,tracks),u=r.get(src).find(u=>u.start===start);
  const opts={to,count,offset:tracks.indexOf(dst)-tracks.indexOf(src),project:p,allTracks:p.tracks,session:s};
  const original=[u.notes.slice(),u.events.slice()];
  const result=C.apply(r,[u],'link',opts);
  assert.deepEqual([u.notes,u.events],original,'Arrangement projection changed');
  s.commit();
  assert.ok(result.every(x=>x.mark.link&&x.mark.link===src.clips.find(c=>c.start===start).link));
  return result;
}
function prepare(){
  const p=P.create();
  p.tracks=[0,0,1,1].map((channel,i)=>P.track('0:0',i,{channel}));
  const [src,ctrl,dst,other]=p.tracks;
  src.clips=[mark()];src.notes=[key(60,4,8)];
  return {p,src,ctrl,dst,other};
}
const control=[[336,176,84,51],[348,176,88,33],[360,176,88,104],[528,160,60,63],[768,176,88,31],[768,160,60,0]];
const melody=[[384,144,60,91],[768,128,60,44]];
function file(){
  const p=M.read(smf([control,melody]),'Links').project;
  const [ctrl,src]=p.tracks,dst=P.track('0:0',2,{channel:1});
  src.clips=[mark()];p.tracks.push(dst);
  return {p,src,ctrl,dst};
}
const wire=(p,format)=>scan(M.write(p,format)).filter(e=>e.status<240&&e.tick)
  .sort((a,b)=>a.tick-b.tick).map(e=>[e.tick,e.status,...e.data]);
const origin=[[336,176,84,51],[348,176,88,33],[360,176,88,104],melody[0],...control.slice(3),melody[1]];
const projected=origin.map(([tick,status,...data])=>[Math.max(tick,384)+768,status+1,...data]);

test('Linked notes carry external CC84, repeated CC88, pressure and terminal release through JSON and SMF 0/1',()=>{
  const {p,src,ctrl,dst}=file(),s=session(p);
  const raw=JSON.stringify(p),external=copy(ctrl),notes=copy(src.notes);
  link(s,src,dst,{tracks:[src,dst]}); // hidden controller track
  assert.deepEqual(ctrl,external);assert.deepEqual(src.notes,notes);
  assert.deepEqual(read(p,dst,dst.notes[0]),{source:[[12,51]],attack:[[12,33],[12,104]],release:[[16,31]]});
  const linked=JSON.stringify(p),again=reopen(p);
  assert.ok(again.tracks[1].clips[0].link);
  for(const f of [0,1]){
    assert.deepEqual(wire(again,f),[...origin,...projected]);
    const flat=M.read(M.write(again,f).buffer).project,t=flat.tracks.find(t=>t.channel===1&&t.notes.length);
    assert.deepEqual(read(flat,t,t.notes[0]),read(p,dst,dst.notes[0]));
  }
  s.history();assert.deepEqual(copy(s.p),JSON.parse(raw));
  s.history(true);assert.deepEqual(copy(s.p),JSON.parse(linked));
});
test('Editing either copy updates the true owner without adding a second prefix or losing selection',()=>{
  const {p,src,ctrl,dst}=file(),s=session(p);
  link(s,src,dst);
  const old=src.notes[0],n=dst.notes[0],before=JSON.stringify(p);
  s.selected.add(old);
  assert.ok(s.commitKey(dst,n,{source:52,attack:9,release:71}));
  assert.ok(s.selected.has(old)&&s.owners.get(old)===src);
  assert.deepEqual(read(p,src,old),{source:[[3.5,52]],attack:[[3.625,33],[3.75,9]],release:[[8,71]]});
  assert.equal(src.events.length,0);
  const changed=copy(origin);changed[0][3]=52;changed[2][3]=9;changed[5][3]=71;
  for(const f of [0,1])assert.deepEqual(wire(reopen(p),f).slice(0,8),changed);
  s.history();assert.deepEqual(copy(s.p),JSON.parse(before));
  s.history(true);
  const [c,a,b]=s.p.tracks;
  c.events.find(e=>e.type==='poly'&&e.value).value=27;s.commit();
  assert.equal(b.events.find(e=>e.type==='poly').value,27);
  s.commitKey(a,a.notes[0],{attack:null,release:null});
  assert.deepEqual(read(s.p,b,b.notes[0]),{...empty,source:[[12,52]]});
  s.commitKey(b,b.notes[0],{attack:0,release:12});
  assert.deepEqual(read(s.p,a,a.notes[0]),{source:[[3.5,52]],attack:[[4,0]],release:[[8,12]]});
  b.notes[0].midiNote=62;s.commit();
  assert.equal(a.notes[0].midiNote,62);
  assert.deepEqual(c.events.filter(e=>e.type==='poly').map(e=>e.number),[62,62]);
  assert.ok(reopen(s.p).tracks[1].clips[0].link);
});
test('A prefix in the source window addressing a different key never crosses into an unrelated voice',()=>{
  const {p,src,ctrl,dst,other}=prepare();
  src.events=[cc(5,84,71),cc(5,88,31),poly(6.25,73,45)];
  ctrl.notes=[key(73,6,7)];other.notes=[key(75,15,15.5)];
  const s=session(p),untouched=copy([src.events,ctrl,other]);
  link(s,src,dst);
  assert.deepEqual(dst.events,[]);assert.deepEqual(read(p,other,other.notes[0]),empty);
  s.commitKey(dst,dst.notes[0],{attack:13,release:21});
  assert.deepEqual(read(p,ctrl,ctrl.notes[0]),{source:[[5,71]],attack:[[5,31]],release:[]});
  assert.deepEqual([src.events.filter(e=>e.beat>=5&&e.beat<8),ctrl,other],untouched);
});
test('Preserve safe early times but move an intercepted sequence to its own edge, on create and later edits',()=>{
  for(const intervene of [false,true]){
    const {p,src,ctrl,dst,other}=prepare();
    src.notes.push(key(64,7,7.5));
    ctrl.events=[cc(5,84,72),cc(5,88,12),cc(6,88,97)];
    if(intervene)other.notes=[key(75,14,14.5)];
    const s=session(p),before=copy([ctrl,other]);
    link(s,src,dst);
    assert.deepEqual(read(p,dst,at(dst,15)),intervene?
      {source:[[15,72]],attack:[[15,12],[15,97]],release:[]}:
      {source:[[13,72]],attack:[[13,12],[14,97]],release:[]});
    if(intervene)assert.deepEqual(read(p,other,other.notes[0]),empty);
    assert.deepEqual([ctrl,other],before);
    ctrl.events[2].value=111;s.commit();
    assert.equal(read(p,dst,at(dst,15)).attack.at(-1)[1],111);
    assert.deepEqual(other,before[1]);assert.ok(reopen(p).tracks[0].clips[0].link);
  }
});
test('A contiguous repeat keeps the terminal release and pressure reset with the closing member',()=>{
  for(const external of [true,false])for(const count of [1,2]){
    const {p,src,ctrl}=prepare();
    const owner=external?ctrl:src;
    Object.assign(src.notes[0],{onOrder:[4,2],offOrder:[8,4]});
    owner.events=[cc(3.5,84,51),cc(8,88,17,1),{...poly(8,60,0),midiOrder:[8,2]}];
    const s=session(p),old=copy([owner.events,src.notes[0]]);
    link(s,src,src,{to:8,count});
    assert.deepEqual([owner.events.filter(e=>e.beat<=8&&e.value!==51||e.beat===3.5),src.notes[0]],old);
    s.commitKey(src,at(src,8),{release:61});
    for(const n of src.notes){
      assert.deepEqual(read(p,src,n),{source:[[n.startTime===4?3.5:n.startTime,51]],attack:[],release:[[n.endTime,61]]});
    }
    assert.ok(reopen(p).tracks[0].clips.every(c=>c.link));
    assert.equal(p.tracks.flatMap(t=>t.events).filter(e=>e.type==='poly').length,count+1);
  }
});
test('An existing early prefix or overlapping pressure voice is never silently reassigned',()=>{
  for(const cause of ['early','pressure','receive']){
    const {p,src,ctrl,dst,other}=prepare();
    if(cause==='early'){other.events=[cc(11,84,71),cc(11,88,23)];other.notes=[key(75,14,15)];}
    if(cause==='pressure'){ctrl.events=[poly(5,60,45)];other.notes=[key(60,12.5,15.5)];}
    if(cause==='receive')other.events=[poly(13,60,19)];
    const s=session(p),before=JSON.stringify(p);
    assert.throws(()=>link(s,src,dst,{count:2}),/目标位置/);
    assert.equal(JSON.stringify(p),before,cause);
  }
});
test('Shared pressure stays audible to the old key. An unsafe reverse edit detaches only the changed copy',()=>{
  const {p,src,ctrl,dst}=prepare();
  ctrl.notes=[key(60,4.5,7)];ctrl.events=[poly(5.5,60,77)];
  const log=[],s=session(p,log),prior=copy(ctrl);
  link(s,src,dst,{count:2});
  dst.events[0].value=46;s.commit();
  assert.deepEqual(ctrl,prior);assert.equal(dst.events[0].value,46);
  assert.ok(!dst.clips[0].link&&src.clips[0].link===dst.clips[1].link&&src.clips[0].link);
  assert.equal(log.length,1);
  s.history();assert.ok(s.p.tracks[2].clips.every(c=>c.link));
});
test('Inconsistent imported relationships and isolated recording never treat an old original as a new edit',()=>{
  const {p,src,ctrl,dst}=file(),s=session(p);
  link(s,src,dst,{count:2});
  const forged=copy(p);forged.tracks[2].events=forged.tracks[2].events.filter(e=>e.beat!==16);
  const detached=P.parse(forged);
  assert.deepEqual(detached.tracks[1].notes,src.notes);
  assert.deepEqual(detached.tracks[0].events,ctrl.events);
  assert.deepEqual(detached.tracks[2].events,forged.tracks[2].events);
  assert.ok(detached.tracks.every(t=>t.clips.every(c=>!c.link)));
  const before=JSON.stringify(p),kept=copy(dst.events);
  s.recording=true;s.commit('mix');ctrl.events[0].value=3;
  assert.ok(src.clips[0].link);
  s.stop(false);assert.deepEqual(dst.events,kept);assert.ok(!src.clips[0].link&&dst.clips.every(c=>c.link));
  s.history();assert.deepEqual(copy(s.p),JSON.parse(before));
});
test('Two changed groups can update independently. Repeated comparisons leave the flat document unchanged',()=>{
  const {p,src,ctrl,dst}=prepare();
  src.clips.push(mark(8,12));src.notes.push(key(62,9,10));
  ctrl.events=[cc(3,84,11),cc(8.5,84,22),poly(9.25,62,8)];
  const s=session(p);
  const r=rows(p);
  C.apply(r,r.get(src),'link',{to:16,offset:2,project:p});s.commit();
  ctrl.events[0].value=41;ctrl.events[1].value=57;s.commit();
  assert.equal(read(p,dst,at(dst,16)).source[0][1],41);
  assert.equal(read(p,dst,at(dst,21)).source[0][1],57);
  assert.ok(dst.clips.every(c=>c.link));
  const before=JSON.stringify(p),stable=L.sync(p,s.linkState);
  assert.equal(stable.mirrored,0);assert.equal(stable.detached,0);assert.equal(JSON.stringify(p),before);
});
test('Channel reassignment, port isolation and pressure after physical key-up respect the actual recipients',()=>{
  for(const field of ['channel','midiPort','midiGroup']){
    const {p,src,ctrl,dst}=prepare();
    ctrl.events=[cc(3.5,88,23),poly(5,60,66)];
    const s=session(p);
    link(s,src,dst,{count:2});
    const before=copy([ctrl.events,dst.events]);
    src[field]=2;s.commit('mix');
    assert.deepEqual([ctrl.events,dst.events],before);
    assert.ok(!src.clips[0].link&&dst.clips.every(c=>c.link));
    s.history();assert.ok(s.p.tracks[0].clips[0].link);
  }
  for(const ownPedal of [true,false]){
    const {p,src,ctrl,dst}=prepare();
    src.notes[0].endTime=6;
    (ownPedal?src:ctrl).events=[cc(5,64,127),cc(8,64,0)];
    ctrl.events.push(poly(7,60,77));ctrl.events.sort(P.events.compare);
    const s=session(p),before=JSON.stringify(p);
    if(!ownPedal){
      assert.throws(()=>link(s,src,dst),/目标位置/);
      assert.equal(JSON.stringify(p),before);continue;
    }
    link(s,src,dst);
    assert.equal(P.events.keyUp(dst.notes[0]),14);assert.equal(dst.notes[0].endTime,16);
    assert.deepEqual(dst.events.find(e=>e.type==='poly'),poly(15,60,77));
    assert.equal(L.sync(p,s.linkState).detached,0);assert.ok(reopen(p).tracks[0].clips[0].link);
  }
});
test('An overdub on the hidden controller MTrk is local until stop and one undo restores every link',()=>{
  const {p,src,ctrl,dst}=prepare();
  ctrl.events=[cc(3.5,88,23)];
  const s=session(p);
  link(s,src,dst,{count:2});
  const before=copy(p),kept=copy(dst.events),ctx={currentTime:0};
  const font={index:new Map([['0:0',{}]]),match:()=>[{}]};
  s.audio={font,bankFor:()=>font,ctx,start(){},silence(){},tick(){},play(){return ()=>{};}};
  s.seek(3.5);s.start(true);
  try{
    ctx.currentTime=.16;s.control(ctrl,{type:'cc',number:88,value:97});
    assert.equal(ctrl.events.length,2);
    assert.ok(src.clips[0].link);assert.deepEqual(dst.events,kept);
  }finally{s.stop(false);}
  assert.equal(read(p,src,src.notes[0]).attack.at(-1)[1],97);
  assert.ok(!src.clips[0].link&&dst.clips.every(c=>c.link));assert.deepEqual(dst.events,kept);
  s.history();assert.deepEqual(copy(s.p),before);
});
test('256 chord and prefix variants keep the intended physical key, wire order and idempotent sync',()=>{
  let cases=0;
  for(const start of [4,4.5])for(const highFirst of [false,true])for(const stamped of [false,true])
    for(const attack of [false,true])for(const release of [false,true])for(const index of [0,1])
      for(const change of ['insert','edit','clear','shorten']){
        const {p,src,ctrl,dst}=prepare();
        src.notes=(highFirst?[65,60]:[60,65]).map((k,i)=>({...key(k,start,8),
          ...stamped&&{onOrder:[start,3+i],offOrder:[8,3+i]}}));
        if(attack)ctrl.events.push(cc(3.5,88,127));
        if(release)ctrl.events.push(cc(7.5,88,51));
        const s=session(p);
        link(s,src,dst);
        const k=src.notes[index].midiNote,n=dst.notes.find(q=>q.midiNote===k);
        if(change==='shorten'){n.endTime-=.25;s.commit();}
        else s.commitKey(dst,n,change==='clear'?{attack:null,release:null}:
          change==='insert'?{source:9,attack:5,release:11}:{attack:4});
        const report=L.sync(p,s.linkState);
        assert.ok(src.clips[0].link);assert.equal(report.mirrored,0);assert.equal(report.detached,0);
        const values=(t,n)=>Object.values(read(p,t,n)).map(field=>field.map(x=>x[1]));
        for(const a of src.notes){
          const b=dst.notes.find(x=>x.midiNote===a.midiNote);
          assert.equal(a.endTime+8,b.endTime);assert.deepEqual(values(src,a),values(dst,b));
        }
        if(change==='insert')assert.deepEqual(values(dst,n),[[9],[5],[11]]);
        for(const format of [0,1]){
          const raw=wire(p,format);
          function edges(ch){
            const out=[];let pitch,low;
            for(const [,status,a,v] of raw){
              if((status&15)!==ch)continue;
              if(status>>4===11&&a===84)pitch=v;
              if(status>>4===11&&a===88)low=v;
              const down=status>>4===9;
              if(down||status>>4===8){
                out.push([a,down,down?pitch:undefined,low]);
                low=undefined;if(down)pitch=undefined;
              }
            }
            return out;
          }
          assert.deepEqual(edges(1),edges(0));
        }
        cases++;
      }
  assert.equal(cases,256);
});
test('A zero-tick release, an early orphan and an explicit reset keep the original MIDI edge semantics',()=>{
  const raw=[[96,176,88,33],[192,128,74,17],[288,176,84,57],[300,176,121,0],[360,176,88,44],
    [384,144,60,91],[384,176,88,31],[384,128,60,42]];
  const p=M.read(smf([raw]),'Zero').project;
  const src=p.tracks[0],dst=P.track('0:0',1,{channel:1});
  src.clips=[mark()];p.tracks.push(dst);
  const s=session(p);link(s,src,dst);
  assert.deepEqual(read(p,dst,dst.notes[0]),{source:[],attack:[[12,44]],release:[[12,31]]});
  for(const f of [0,1]){
    const rows=wire(reopen(p),f);
    assert.deepEqual(rows.filter(x=>(x[1]&15)===0),raw);
    assert.deepEqual(rows.filter(x=>(x[1]&15)===1),[[1152,177,88,44],[1152,145,60,91],[1152,177,88,31],[1152,129,60,42]]);
  }
});
test('A linked move, timed pressure edit and deletion continue to use the external packet owner',()=>{
  const {p,src,ctrl,dst}=file(),s=session(p);
  link(s,src,dst);
  const original=copy(ctrl),id=src.clips[0].link,r=rows(p);
  C.apply(r,[r.get(dst).find(u=>u.mark)],'move',{delta:8,project:p,session:s});
  s.commit();
  assert.deepEqual(ctrl,original);assert.equal(dst.clips[0].link,id);assert.equal(dst.clips[0].start,20);
  const point=dst.events.find(e=>e.type==='poly'&&e.value);
  point.beat=22;point.value=54;s.commit();
  assert.equal(ctrl.events.find(e=>e.type==='poly'&&e.value).beat,6);
  assert.equal(src.events.length,0);assert.ok(reopen(p).tracks[1].clips[0].link);
  const before=copy(p);
  s.selected.add(dst.notes[0]);s.remove();
  assert.equal(src.notes.length+dst.notes.length,0);
  assert.equal(ctrl.events.length+src.events.length+dst.events.length,0);
  s.history();assert.deepEqual(copy(s.p),before);
});
test('A simultaneous pressure conflict leaves an independent linked group editable',()=>{
  const {p,src,ctrl,dst}=prepare();
  src.clips.push(mark(8,12));src.notes.push(key(62,9,10));
  ctrl.notes=[key(60,5,7)];ctrl.events=[poly(6,60,74),cc(8.5,84,22)];
  const s=session(p),r=rows(p);
  C.apply(r,r.get(src),'link',{to:16,offset:2,project:p});s.commit();
  dst.events.find(e=>e.type==='poly').value=11;
  dst.events.find(e=>e.number===84).value=62;s.commit();
  assert.deepEqual(ctrl.events,[poly(6,60,74),cc(8.5,84,62)]);
  assert.ok(!src.clips[0].link&&!dst.clips[0].link&&src.clips[1].link===dst.clips[1].link&&src.clips[1].link);
});
test('An isolated packet-only selection cannot create a misleading empty linked copy',()=>{
  const {p,ctrl,dst}=prepare();
  ctrl.events=[cc(3,84,50),cc(3.5,88,21)];
  const s=session(p),original=copy(p);
  assert.throws(()=>link(s,ctrl,dst,{start:0}),/音符所在/);
  assert.deepEqual(copy(p),original);
  global.I18n={lang:'en'};
  try{assert.throws(()=>link(s,ctrl,dst,{start:0}),/notes that receive/);}
  finally{delete global.I18n;}
  assert.deepEqual(copy(p),original);
  ctrl.events.push(cc(3.75,11,67));
  link(s,ctrl,dst,{start:0});
  assert.deepEqual(dst.events,[cc(15.75,11,67)]);
});
