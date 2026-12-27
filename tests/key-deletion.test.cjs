'use strict';
// Synthetic messages only. Validate raw status bytes, the actual playback
// plan and undo snapshots independently of the association index.
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const S=require('../js/session'),Port=require('../js/devices'),K=require('../js/key-pressure');
const Edits=require('../js/edits'),Clips=require('../js/clips'),Takes=require('../js/takes');
const {Comping}=require('../js/record-plus'),Time=require('../js/global-time');
const {smf,scan}=require('./smf-wire.cjs');
global.bound=(x,a,b)=>Math.max(a,Math.min(b,x));
const note=(midiNote,startTime,endTime,extra={})=>({midiNote,startTime,endTime,velocity:82,...extra});
const cc=(beat,number,value,rank)=>({type:'cc',number,value,beat,...(rank?{midiOrder:[beat,rank]}:{})});
const poly=(beat,number,value)=>({type:'poly',number,value,beat});
const part=(notes=[],events=[],channel=3,id=0)=>P.track('0:0',id,{channel,notes,events});
const fixture=(...tracks)=>{const p=P.create();p.ppq=96;p.tracks=tracks;return p;};
function studio(p){
  const ctx={currentTime:0},font={index:new Map([['0:0',{}]]),match:()=>[{}]};
  const audio={font,ctx,bankFor:()=>font,start(){},silence(){},tick(){},play(){return ()=>{};}};
  return new S(audio,()=>{},m=>{throw Error(m);},p);
}
const saved=p=>P.parse(JSON.parse(P.json(p)));
const affected=([,st,k])=>[8,9,10].includes(st>>4)||st>>4===11&&[84,88].includes(k);
const wire=(p,format)=>scan(M.write(M.exchange(saved(p),{}).project,format))
  .map(e=>[e.tick,e.status,...e.data]).filter(affected).sort((a,b)=>a[0]-b[0]);
function check(s,expected){
  const port=new Port({send(){}});port.prepare(s);
  assert.equal(port.blocked,false);
  assert.deepEqual(port.messages.map(m=>[Math.round(96*m.beat),...m.data]).filter(affected),expected,'device queue');
  for(const f of [0,1])assert.deepEqual(wire(s.p,f),expected,'SMF '+f);
}
function undoRedo(s,before){
  const after=s.snapshot().data;
  assert.notEqual(after,before);s.history();
  assert.equal(s.snapshot().data,before);s.history(true);assert.equal(s.snapshot().data,after);
}
function rows(s){return new Map(s.p.tracks.map(t=>[t,Clips.row(t,s.clock)]));}
function editClip(s,op,options={},units){
  const r=rows(s);
  Clips.apply(r,units?.(r)||[r.get(s.current).find(u=>u.notes.length)],op,
    {ppq:96,session:s,project:s.p,allTracks:s.p.tracks,...options});
  s.commit();
}
const gestures=()=>[cc(3.5,84,55),cc(3.75,88,13),poly(4.5,60,78),cc(5,88,49,1)];
const voice=()=>note(60,4,5,{release:26,offOrder:[5,2]});
const next=()=>note(64,8,9);
const nextWire=[[768,147,64,82],[864,131,64,0]];
const shared=(sibling=true)=>fixture(part([voice(),next()],sibling?[]:gestures()),part([],sibling?gestures():[],3,1));
const events=p=>p.tracks.flatMap(t=>t.events.filter(e=>e.type==='poly'||K.prefix(e)));

test('Ownership lookup does not change the document, including split MTrk and duplicate key pressure',()=>{
  const p=shared();p.tracks.push(part([voice()],[],3,2));
  const copy=JSON.stringify(p),data=K.bindings(p);
  assert.equal(data.get(p.tracks[1].events[2]).rows.length,2);
  assert.equal(data.get(p.tracks[1].events[0]).n,p.tracks[0].notes[0]);
  assert.equal(JSON.stringify(p),copy);
});
test('Delete, trim, and the eraser path remove only affected controls inside and outside the clip',()=>{
  for(const sibling of [true,false])for(const action of ['delete','trim','erase']){
    const p=shared(sibling);p.tracks[1].events.push(cc(6,11,108));
    const s=studio(p),before=s.snapshot().data;
    if(action==='erase'){
      s.selected=new Set([s.current.notes[0]]);s.remove(false);s.commit();
    }else editClip(s,action,{start:5.25,end:8});
    assert.equal(events(p).length,0,action);check(s,nextWire);
    assert.equal(p.tracks[1].events[0].value,108);undoRedo(s,before);check(s,nextWire);
  }
});
test('Removing a track cleans up both sides of a split before handing off shared channel state',()=>{
  for(const own of [false,true]){
    const p=shared(own),[a,b]=p.tracks;
    a.notes.pop();b.notes.push(next());a.events.push(cc(6,11,101),{beat:7,type:'program',value:25});
    const s=studio(p),before=s.snapshot().data;
    Edits.dropTrack(s,a);assert.equal(s.current,b);
    assert.deepEqual(b.events.map(e=>e.value),[101,25]);check(s,nextWire);
    undoRedo(s,before);assert.equal(s.p.tracks.length,1);check(s,nextWire);
  }
});
test('Overlapping unison pressure stays with the remaining key and is not cloned onto a different port',()=>{
  for(const action of ['delete','trim','track','erase','replace']){
    const touch=poly(4.5,60,91);touch.midi2=0xb600aaff;
    const p=fixture(part([voice()],[touch]),part([voice()],[],3,1),{...part([voice()],[],3,2),midiPort:1});
    const s=studio(p);
    if(action==='track')Edits.dropTrack(s,s.current);
    else if(action==='erase'){s.selected.add(s.current.notes[0]);s.remove();}
    else if(action==='replace')punch(s,71);
    else editClip(s,action,{start:5.25,end:8});
    assert.equal(events(p).length,1,action);
    assert.equal(events(p)[0].midi2,0xb600aaff);assert.equal(p.tracks.at(-1).events.length,0);
    const other=studio(fixture(part([voice()],[poly(4.5,60,71)]),{...part([voice()],[],3,1),midiPort:1}));
    editClip(other,'delete');assert.equal(events(other.p).length,0);
  }
});
test('A clip moved away from a separate controller MTrk keeps its pressure, prefix order and physical release',()=>{
  for(const channel of [3,5]){
    const p=shared();p.tracks.push(part([],[],channel,2));const s=studio(p),before=s.snapshot().data;
    editClip(s,'move',{offset:2,delta:8});
    const to=channel===3?1:2;
    assert.equal(p.tracks[to].events.length,4);assert.equal(p.tracks[0].events.length,0);
    const out=nextWire.concat([[1152,176|channel,84,55],[1152,176|channel,88,13],[1152,144|channel,60,82],
      [1200,160|channel,60,78],[1248,176|channel,88,49],[1248,128|channel,60,26]]);
    check(s,out);undoRedo(s,before);check(s,out);
  }
});
test('Cut then paste across channels keeps the prefix packet next to the intended key',()=>{
  const p=shared();p.tracks.push(part([],[],5,2));const s=studio(p);
  const clipboard=Clips.snapshot([rows(s).get(s.current)[0]],s);
  editClip(s,'delete');editClip(s,'paste',{offset:2,delta:8},()=>clipboard);
  check(s,nextWire.concat([[1152,181,84,55],[1152,181,88,13],[1152,149,60,82],
    [1200,165,60,78],[1248,181,88,49],[1248,133,60,26]]));
});
test('Failed multi-clip move is atomic. A trim keeps Note Off and its exact CC88 on the right edge',()=>{
  const p=fixture(part([voice(),next()],[...gestures().slice(0,3),cc(5,88,49,1)]));
  const s=studio(p),before=s.snapshot().data;
  assert.throws(()=>editClip(s,'move',{delta:4}),/已有片段/);
  assert.equal(s.snapshot().data,before);assert.equal(s.undoList.length,0);
  editClip(s,'trim',{start:4,end:5});
  const expected=[[384,179,84,55],[384,179,88,13],[384,147,60,82],[432,163,60,78],[480,179,88,49],[480,131,60,26],...nextWire];
  check(s,expected);undoRedo(s,before);
});
test('Glue drops inner one-shots without dropping sounding pressure. Split keeps the original release',()=>{
  const first=[[12,176,84,52],[24,176,88,21],[48,144,60,82],[64,160,60,42]],
    inside=[[84,176,88,31],[96,128,60,11],[144,176,84,45],[160,176,88,23],[192,144,60,83]],
    last=[[224,160,60,86],[270,176,88,33],[288,128,60,64],[384,144,61,80],[480,128,61,71]];
  const all=[...first,...inside,...last];
  for(const sibling of [false,true])for(const glue of [false,true]){
    const raw=sibling?[all.filter(r=>r[1]>=160),all.filter(r=>r[1]<160)]:[all];
    const p=M.read(smf(raw),'Edit').project,s=studio(p),before=s.snapshot().data;
    s.selected=new Set(p.tracks.flatMap(t=>t.notes.filter(n=>n.midiNote===60)));
    if(glue)Edits.glue(s);else Edits.split(s,.75);
    const out=glue?[...first,...last]:[...first,[72,128,60,0],[72,144,60,82],...inside,...last];
    check(s,out);undoRedo(s,before);check(s,out);
  }
});
function punch(s,pitch){
  s.setRange(4,5);s.recordMode='replace';s.start(true);
  try{
    const at=b=>s.audio.ctx.currentTime=s.anchorTime+s.map.seconds(b)-s.map.seconds(4);
    at(4.25);s.noteOn('take',pitch,91);at(4.75);s.noteOff('take',44);
    at(5);s.stop(false);
  }finally{if(s.running)s.stop();}
}
test('Recording replaces owned gestures even across A/B. Switching, editing, JSON and undo keep both versions',()=>{
  for(const sibling of [false,true]){
    const p=shared(sibling);p.tracks[0].events.push(cc(4.1,11,78),{beat:4.4,type:'bend',value:201});
    const s=studio(p);s.setRange(4,5);const before=s.snapshot().data;
    punch(s,71);
    const take=[[408,147,71,91],[456,131,71,44],...nextWire];
    check(s,take);assert.equal(events(p).length,0);
    assert.equal(p.tracks[0].events.find(e=>e.number===11).value,78);
    assert.equal(p.tracks[0].events.find(e=>e.type==='bend').value,201);
    undoRedo(s,before);check(s,take);
    const v=studio(saved(s.p)),t=v.current,r=t.takes[0],snapshot=v.snapshot().data;
    Takes.choose(t,r,0,v);v.commit();
    const original=[[336,179,84,55],[360,179,88,13],[384,147,60,82],[432,163,60,78],[480,179,88,49],[480,131,60,26],...nextWire];
    check(v,original);undoRedo(v,snapshot);check(v,original);
    const x=studio(saved(v.p)),row=x.current,group=row.takes[0];
    Takes.choose(row,group,1,x);x.commit();check(x,take);
    assert.equal(group.versions.length,2);
  }
});
test('An arbitrary out-of-window command is still rejected when the old take is parsed',()=>{
  const p=shared(),s=studio(p);punch(s,71);
  p.tracks[0].takes[0].versions[0].events.push(cc(2,7,77));
  assert.throws(()=>saved(p),/录音超出区间/);
});
test('A global bar deletion cannot chase a consumed prefix or exclusive A0 onto the following key',()=>{
  const p=shared(),s=studio(p),before=s.snapshot().data;
  Time.apply(s,{action:'delete',bar:2,count:1});
  check(s,[[384,147,64,82],[480,131,64,0]]);undoRedo(s,before);
});

test('The drum-grid Save transaction marks only removed hits. A cancelled preview has no side effects',()=>{
  const s=studio(shared()),initial=s.snapshot().data,t=s.current;
  const copies=t.notes.map(n=>({...n})),source=new Map(copies.map((n,i)=>[n,t.notes[i]]));
  copies.shift();assert.equal(s.snapshot().data,initial);
  Edits.finishDraft(s,source,copies);t.notes=copies;s.commit();
  check(s,nextWire);undoRedo(s,initial);
});
test('Cleanup retains just the outer attack, final physical release and key pressure through the merged span',()=>{
  const C=require('../js/creative');
  const t=part([note(60,4,4.5,{onOrder:[4,2],release:21}),note(60,4,5,{onOrder:[4,4],release:68}),next()]);
  const b=part([],[cc(4,88,12,1),cc(4,88,32,3),cc(4.25,88,33),poly(4.625,60,96),cc(4.75,88,74)],3,1);
  const s=studio(fixture(t,b)),initial=s.snapshot().data,source=t.notes.map(n=>({t,n}));
  const rows=C.transform(source,'cleanup',{},s.p);
  assert.equal(s.snapshot().data,initial);
  C.apply(s,source,rows);
  check(s,[[384,179,88,12],[384,147,60,82],[444,163,60,96],[456,179,88,74],[480,131,60,68],...nextWire]);
  undoRedo(s,initial);
});
test('A comp keeps the release on B and never chases an old portamento into a different take',()=>{
  for(const sibling of [false,true]){
    const p=shared(sibling),s=studio(p);punch(s,71);
    const t=s.current,r=t.takes[0],initial=s.snapshot().data,model=Comping.open(t,r,s);
    const old=[{start:4,end:5,source:0}];
    assert.deepEqual(model.render(old).events,gestures());
    const swap=[{start:4,end:4.25,source:0},{start:4.25,end:5,source:1}];
    assert.deepEqual(model.render(swap).events,gestures().slice(0,2));
    assert.equal(s.snapshot().data,initial,'preview must not mutate a take');
    model.save(swap);s.commit();
    check(s,[[336,179,84,55],[360,179,88,13],[384,147,60,82],[408,131,60,0],[408,147,71,91],[456,131,71,44],...nextWire]);
    undoRedo(s,initial);
    const x=studio(saved(s.p)),row=x.current,group=row.takes[0];
    Takes.choose(row,group,0,x);x.commit();
    assert.deepEqual(events(x.p),gestures());
  }
});
test('Switching takes after adding another key before A repairs its stolen prefix without modifying the saved take',()=>{
  const p=shared(),s=studio(p);punch(s,71);
  const t=s.current,r=t.takes[0],old=JSON.stringify(r.versions[0]);
  p.tracks[1].notes.push(note(66,3.875,3.9375));s.commit();
  const initial=s.snapshot().data;
  Takes.choose(t,r,0,s);s.commit();
  assert.equal(JSON.stringify(r.versions[0]),old);
  check(s,[[372,147,66,82],[378,131,66,0],[384,179,84,55],[384,179,88,13],[384,147,60,82],
    [432,163,60,78],[480,179,88,49],[480,131,60,26],...nextWire]);
  undoRedo(s,initial);
});
test('Moving a section over a bystander respects the control option and never donates a prefix to that note',()=>{
  const Sections=require('../js/sections');
  for(const sibling of [true,false])for(const controls of [true,false]){
    const p=shared(sibling),s=studio(p),initial=s.snapshot().data;
    Sections.transfer(p,s.current,{start:4,end:5,name:'S'},{to:10,move:true,controls,session:s});s.commit();
    const edge=[[960,179,84,55],[960,179,88,13],[960,147,60,82]];
    const touch=[controls?1008:432,163,60,78];
    const out=[...nextWire,...edge,touch,[1056,179,88,49],[1056,131,60,26]].sort((a,b)=>a[0]-b[0]);
    check(s,out);undoRedo(s,initial);
  }
});
test('Only stolen CC84/88 move to the destination edge, preserving repeated prefixes and the neighbouring packet',()=>{
  for(const stolen of [false,true])for(const action of ['move','copy','paste']){
    const source=[cc(4.25,84,46),cc(4.375,88,9),cc(4.5,88,18)];
    const t=part([note(60,5,6)],source);
    const neighbour=part(stolen?[note(62,12.75,13.25,{onOrder:[12.75,3]})]:[],
      stolen?[cc(12.75,84,47,1),cc(12.75,88,83,2)]:[],3,1);
    const s=studio(fixture(t,neighbour)),initial=s.snapshot().data;
    if(action==='paste'){
      const clipboard=Clips.snapshot([rows(s).get(t)[0]],s);
      editClip(s,'paste',{delta:8},()=>clipboard);
    }else editClip(s,action,{delta:8});
    const out=[];
    if(action!=='move')out.push([408,179,84,46],[420,179,88,9],[432,179,88,18],[480,147,60,82],[576,131,60,0]);
    if(stolen)out.push([1224,179,84,47],[1224,179,88,83],[1224,147,62,82]);
    out.push([stolen?1248:1176,179,84,46],[stolen?1248:1188,179,88,9],[stolen?1248:1200,179,88,18],[1248,147,60,82]);
    if(stolen)out.push([1272,131,62,0]);
    out.push([1344,131,60,0]);
    check(s,out);undoRedo(s,initial);
  }
});
test('A retained key sharing pressure with a trimmed neighbour has exactly one A0 packet, including a reset at B',()=>{
  for(const sibling of [true,false]){
    const t=part([voice()]),u=part([voice()],[],3,1);
    (sibling?u:t).events.push(poly(4.5,60,76),poly(5,60,0));
    const p=fixture(t,u),s=studio(p);
    editClip(s,'trim',{start:4,end:5});
    assert.deepEqual(events(p),[poly(4.5,60,76),poly(5,60,0)]);
    for(const f of [0,1])assert.deepEqual(wire(p,f).filter(m=>m[1]===163),[[432,163,60,76],[480,163,60,0]]);
  }
});
test('Layered punch removes a shared A0 only when all receiving keys were replaced, and only once',()=>{
  for(const both of [false,true]){
    const a=part([voice()]),b=part([voice()],[],3,1),controls=part([],[poly(4.5,60,93)],3,2);
    const p=fixture(a,b,controls);
    p.layers=true;a.zone={...P.baseZone};b.zone={...P.baseZone,high:both?127:65};
    const s=studio(p);s.setRange(4,5);const before=s.snapshot().data;
    punch(s,71);
    assert.equal(a.notes[0].midiNote,71);
    assert.equal(b.notes[0].midiNote,both?71:60);
    assert.equal(events(p).length,both?0:1,'only when the last original unison was replaced');
    if(both)assert.equal([a,b].flatMap(t=>t.takes[0].versions[0].events).length,1);
    undoRedo(s,before);
    if(both){
      const [x,y]=s.p.tracks;
      for(const [t,i] of [[x,0],[y,0],[x,1],[x,0]]){
        Takes.choose(t,t.takes[0],i,s);s.commit();
        assert.equal(events(s.p).length,1,'one shared A0 after switching independently');
      }
      assert.equal(x.takes[0].versions.length,2);
    }
  }
});
test('Both unranked chord members retain their own complete prefixes in either source-track order',()=>{
  for(const swap of [false,true])for(const action of ['move','copy','sections']){
    const a=part([note(60,5,6)],[cc(4.75,84,61),cc(4.75,88,70),cc(4.75,88,80)]);
    const b=part([note(62,13,14)],[cc(12.75,84,63),cc(12.75,88,72),cc(12.75,88,82)],3,1);
    const s=studio(swap?fixture(b,a):fixture(a,b));
    if(action==='sections'){
      require('../js/sections').transfer(s.p,a,{start:4,end:8,name:'A'},{to:12,move:true,session:s});s.commit();
    }else editClip(s,action,{delta:8},r=>[r.get(a)[0]]);
    const queue=new Port({send(){}});queue.prepare(s);
    const rows=queue.messages.map(e=>[Math.round(e.beat*96),...e.data]).filter(affected);
    for(const data of [wire(s.p,0),wire(s.p,1),rows]){
      let pending=[],count=0;
      for(const [,st,k,v] of data){
        if(st===179)pending.push([k,v]);
        else if(st===147){
          assert.deepEqual(pending,[[84,k+1],[88,k+10],[88,k+20]],action+' '+k);
          count++;pending=[];
        }
      }
      assert.equal(count,action==='copy'?3:2);assert.equal(pending.length,0);
    }
  }
});
test('Format 1 orders an unranked key-up before CC88 on a sibling track, without relocating CC84',()=>{
  const before=note(62,1,2),after=note(60,2.5,4);
  const p=fixture(part([after],[cc(2,88,73)]),part([before],[],3,1));
  check(studio(p),[[96,147,62,82],[192,131,62,0],[192,179,88,73],[240,147,60,82],[384,131,60,0]]);
  const one=fixture(part([before,after],[cc(2,88,73)]));
  for(const f of [0,1])assert.deepEqual(wire(one,f),wire(p,0));
  const glide=fixture(part([after],[cc(2,84,73)]),part([before],[],3,1));
  const rows=scan(M.write(M.exchange(saved(glide),{}).project,1));
  const by=(status,key)=>rows.find(e=>e.status===status&&e.data[0]===key);
  assert.equal(by(179,84).track,by(147,60).track);
  assert.notEqual(by(179,84).track,by(131,62).track);
  assert.equal(by(179,84).tick,192);
  // An existing imported order is authoritative, even when a prefix
  // really does precede the release and is meant to lower that edge.
  for(const number of [84,88])for(const reverse of [true,false]){
    const a=[[192,179,number,73],[240,147,60,82],[384,131,60,0]];
    const b=[[96,147,62,82],[192,131,62,0]];
    const tracks=reverse?[b,a]:[a,b],ref=tracks.flat().sort((a,b)=>a[0]-b[0]);
    for(const raw of [smf(tracks),smf([ref])]){
      const imported=M.read(raw,'ordered').project;
      for(const f of [0,1])assert.deepEqual(wire(imported,f),ref);
    }
  }
});
test('Section copies follow each real key across MTrk and through three successive Note Off / On seams',()=>{
  const Sections=require('../js/sections');
  for(const whole of [false,true])for(const external of [false,true])for(const detached of [false,true]){
    const t=part([voice()]),u=part([],[],3,1),owner=external?u:t;
    owner.events.push(...gestures(),{...poly(5,60,0),midiOrder:[5,3]});
    u.events.push(cc(4.25,11,112));u.events.sort(P.events.compare);
    const p=fixture(t,u),s=studio(p),before=s.snapshot().data;
    const original=JSON.stringify([t.notes,owner.events]);
    const copies=Sections.transfer(p,whole?null:t,{name:'A',start:4,end:5},
      {to:8,copies:3,controls:true,session:detached?undefined:s});
    s.commit();
    assert.equal(copies.length,3);
    assert.equal(owner.events.filter(e=>e.number===11).length,external?(whole?4:1):0);
    assert.equal(u.events.filter(e=>e.number===11).length,whole?4:1);
    assert.equal(events(p).length,20);
    assert.equal(events(p).every(e=>owner.events.includes(e)),true,'keep the source controller MTrk');
    assert.equal(JSON.stringify([t.notes.slice(0,1),owner.events.filter(e=>e.beat<=5)]),original);
    const out=[];
    for(const beat of [4,8,9,10]){
      const at=beat*96;
      out.push([beat<9?at-48:at,179,84,55],[beat<9?at-24:at,179,88,13],[at,147,60,82],
        [at+48,163,60,78],[at+96,179,88,49],[at+96,131,60,26],[at+96,163,60,0]);
    }
    check(s,out);undoRedo(s,before);check(s,out);
  }
});
test('A copied section cannot steal a simultaneous member’s prefix or copy that member twice',()=>{
  const Sections=require('../js/sections');
  for(const whole of [true,false])for(const reverse of [false,true]){
    const a=part([note(60,5,6)]),b=part([note(62,13,14)],[],3,1);
    const controls=part([],[cc(4.75,84,61),cc(4.75,88,70),cc(4.75,88,80),cc(5.75,88,90),
      cc(12.75,84,63),cc(12.75,88,72),cc(12.75,88,82),cc(13.75,88,92)],3,2);
    const s=studio(reverse?fixture(controls,b,a):fixture(a,b,controls)),before=s.snapshot().data;
    Sections.transfer(s.p,whole?null:a,{name:'A',start:4,end:8},{to:12,controls:true,session:s});s.commit();
    for(const f of [0,1]){
      let ports=[],velocity=[],count=0;
      for(const [,status,k,v] of wire(s.p,f)){
        if(status===179)(k===84?ports:velocity).push(v);
        if(status===147){assert.deepEqual(ports,[k+1]);ports=[];count++;}
        if(status===147||status===131){
          assert.deepEqual(velocity,status===147?[k+10,k+20]:[k+30]);
          velocity=[];
        }
      }
      assert.equal(count,3);assert.deepEqual([ports,velocity],[[],[]]);
    }
    undoRedo(s,before);
  }
});
test('Single-track and whole-section copies send shared pressure once per address and preserve the source for remaining keys',()=>{
  const Sections=require('../js/sections');
  for(const whole of [false,true])for(const move of [false,true]){
    const a=part([voice()]),b=part([voice()],[],3,1);
    const u=part([],[{...poly(4.5,60,91),midi2:0xb600aaff},poly(5,60,0)],3,2);
    const p=fixture(a,b,u),s=studio(p),before=s.snapshot().data;
    Sections.transfer(p,whole?null:a,{name:'A',start:4,end:5},{to:8,copies:2,move,session:s});s.commit();
    const times=move?(whole?[8]:[4,8]):[4,8,9];
    const expected=times.flatMap(x=>[[(x+.5)*96,163,60,91],[(x+1)*96,163,60,0]]);
    assert.equal(events(p).length,expected.length);
    assert.deepEqual(u.events.filter(e=>e.value).map(e=>e.midi2),times.map(()=>0xb600aaff));
    for(const f of [0,1])assert.deepEqual(wire(p,f).filter(e=>e[1]===163),expected);
    undoRedo(s,before);
  }
});
test('Section copy respects disabled controls, exact next-key ownership outside B, port isolation and rollback',()=>{
  const Sections=require('../js/sections');
  for(const controls of [true,false]){
    const a=part([note(60,4,4.25)],[cc(4.5,84,44),cc(4.75,88,89)]);
    const b=part([note(62,5.25,6)],[],3,1);
    const u=part([],[cc(3.75,88,36),poly(4.125,60,51)],3,2);
    const v={...part([note(60,4,4.25)],[cc(3.75,88,31),poly(4.125,60,21)],3,3),midiPort:1};
    const p=fixture(a,b,u,v),s=studio(p),before=s.snapshot().data,other=JSON.stringify(v);
    assert.throws(()=>Sections.transfer(p,a,{start:4,end:5},{to:1e7,copies:2,session:s}));
    assert.equal(s.snapshot().data,before);
    Sections.transfer(p,a,{name:'A',start:4,end:5},{to:8,copies:2,controls,session:s});s.commit();
    assert.equal(JSON.stringify(v),other);
    assert.deepEqual(a.events.map(e=>e.value),[44,89],'unselected edge remains unique');
    assert.deepEqual(u.events.map(e=>e.value),controls?[36,51,36,51,36,51]:[36,51]);
    const keys=K.bindings(saved(p));
    for(const [e,b] of keys)if(e.number===84||e.number===88)assert.equal(b.n.midiNote,[44,89].includes(e.value)?62:60);
    undoRedo(s,before);
  }
});
