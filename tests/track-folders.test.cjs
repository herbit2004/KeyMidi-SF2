'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const Project=global.Project=require('../js/project'),Folders=Project.folders;
const Session=require('../js/session'),Clips=require('../js/clips'),Midi=require('../js/midi');
global.bound=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const file=name=>fs.readFileSync(path.join(__dirname,'../js/'+name+'.js'),'utf8');
const Sampler=vm.runInNewContext(file('audio')+'\nSampler');
const project=()=>{
  const p=Project.create();
  p.tracks=['A','B','C','D'].map((name,i)=>Project.track('0:0',i,{name,
    notes:[{midiNote:60+i,startTime:1+i/8,endTime:2+i/8,velocity:75}],
    events:[{beat:.5,type:'cc',number:11,value:99}]}));
  return p;
};
const setup=()=>{
  const p=project(),[a,b,c,d]=p.tracks;
  const g=Folders.create(p,'Strings',[a,c]);
  const sampler={silence(){},ctx:{currentTime:1},font:{}};
  const s=new Session(sampler,()=>{},()=>{},p);
  return {s,p,g,a,b,c,d};
};
const labels=arr=>Array.from(arr,t=>t.name).join('');
const audible=s=>labels(s.p.tracks.filter(t=>s.audible(t)));
test('Folder JSON is optional, validates every reference and never persists UI state',()=>{
  const p=project(),before=JSON.stringify(p);
  assert.equal(Project.parse(p).folders,undefined);
  assert.equal(JSON.stringify(p),before);
  const g=Folders.create(p,'  <Bass>  ',[p.tracks[3],p.tracks[1]]);
  Object.assign(g,{level:1.25,solo:true,folded:true});
  const q=Project.parse(JSON.parse(Project.json(p)));
  assert.deepEqual(q.folders,[{id:g.id,name:'<Bass>',level:1.25,mute:false,solo:true}]);
  assert.deepEqual(q.tracks.map(t=>t.folder),[undefined,g.id,undefined,g.id]);
  for(const folders of [{},[null],[{...g,name:''}],[{...g,id:'?'}],[{...g,level:NaN}],[{...g,level:2.1}],[g,g],[]]){
    assert.throws(()=>Project.parse({...p,folders}));
  }
  assert.equal(JSON.stringify(project()),before);
});
test('Non-contiguous membership is a view. Folding omits member lanes, retains their header and never changes playback',()=>{
  const {s,p,a,b,c,d,g}=setup(),before=s.snapshot();
  const view=s.trackView;
  assert.equal(labels(p.tracks),'ABCD');assert.equal(labels(view.tracks),'ACBD');
  assert.deepEqual(view.rows.map(r=>r.folder?.name??r.index),['Strings',0,2,1,3]);
  assert.deepEqual(view.rows[0].members,[a,c]);
  assert.equal(view.lines.get(b),3);assert.equal(view.position.get(b),2);assert.equal(view.trackIndex.get(b),1);
  s.setFolderFold(g.id,true);
  assert.deepEqual(s.trackView.tracks,[b,d]);
  assert.equal(s.trackView.lines.get(c),0);assert.equal(s.trackView.position.has(c),false);
  assert.equal(audible(s),'ABCD');assert.equal(s.undoList.length,0);
  assert.deepEqual(s.snapshot(),before);
  s.choose(2);assert.equal(s.current,c);assert.equal(s.trackView.position.get(c),1);
  s.recording=true;assert.equal(s.setFolderFold(g.id,true),false);assert.equal(s.trackView.tracks.length,4);
});
test('Fold preferences survive history locally and apply to split selection, never to the overlay',()=>{
  const {g,s}=setup();
  s.selectAll();s.setFolderFold(g.id,true);assert.equal(s.selected.size,4);
  s.inParts=()=>true;s.limitSelection();assert.equal(s.selected.size,2);
  s.selectAll();assert.equal(s.selected.size,2);
  g.mute=true;s.commit();assert.equal(audible(s),'BD');
  s.history();assert.equal(audible(s),'ABCD');assert.equal(labels(s.trackView.tracks),'BD');
  s.history(true);assert.equal(audible(s),'BD');assert.equal(labels(s.trackView.tracks),'BD');
  s.load(structuredClone(s.p));assert.equal(labels(s.trackView.tracks),'ACBD');
  s.history();assert.equal(labels(s.trackView.tracks),'BD');
});
test('Reassignments preserve zero-member folders, member settings and all track data on dissolve',()=>{
  const {p,g,a,b,c,s}=setup();
  const h=Folders.create(p,'Bass',[a,b]);s.commit();
  assert.equal(labels(s.trackView.rows[0].members),'AB');
  assert.equal(s.trackView.rows[3].folder,g);
  Folders.setMembers(p,h,[a,b,c]);s.commit();
  assert.equal(s.trackView.rows.at(-1).folder,g);
  assert.equal(s.trackView.rows.at(-1).members.length,0);
  assert.equal(Folders.remove(p,g),true);assert.equal(Folders.remove(p,h),true);s.commit();
  assert.deepEqual(p,project());
  s.history();assert.equal(s.p.folders.length,2);
  s.history(true);assert.equal(s.p.folders,undefined);
});
test('Drag targets resolve by visible line, never by an accidental numeric project slot',()=>{
  const {p,g,a,b,c,d}=setup();
  const view=Folders.layout(p);
  assert.ok(Folders.move(p,c,view.rows[3],view));
  assert.equal(labels(p.tracks),'ABCD');assert.equal(c.folder,undefined);
  const folded=Folders.layout(p,new Set([g.id]));
  assert.ok(Folders.move(p,d,folded.rows[0],folded));
  assert.equal(labels(p.tracks),'DABC');assert.equal(d.folder,g.id);
  const open=Folders.layout(p);
  assert.ok(Folders.move(p,b,open.rows[2],open));
  assert.equal(labels(p.tracks),'DBAC');assert.equal(b.folder,g.id);
  assert.equal(Folders.move(p,a,Folders.layout(p).rows[3]),false);
  const raw=project(),old=Folders.layout(raw);
  Folders.move(raw,raw.tracks[1],old.rows[3],old);
  assert.equal(labels(raw.tracks),'ACDB');
});
test('Importing multiple projects cannot route one project through an unrelated folder',()=>{
  const {p,g}=setup(),incoming=structuredClone(p),other=Folders.create(incoming,'Winds',[incoming.tracks[1]]);
  const original=JSON.stringify(p),ids=Folders.rekey(incoming,p);
  assert.notEqual(ids[0].id,g.id);assert.equal(ids[1],other);
  assert.equal(incoming.tracks[0].folder,ids[0].id);
  assert.equal(incoming.tracks[2].folder,ids[0].id);
  assert.equal(incoming.tracks[1].folder,other.id);assert.equal(JSON.stringify(p),original);
  p.folders.push(...ids);p.tracks.push(...incoming.tracks);
  assert.equal(Project.parse(p).folders.length,3);
});
test('Folder gates and track gates compose. A solo in another folder cannot silence a soloed group',()=>{
  const {s,p,g,a,b,c,d}=setup();
  const h=Folders.create(p,'winds',[b,d]);
  p.layers=true;for(const t of p.tracks)t.zone={...Project.baseZone};
  for(const [change,want] of [
    [()=>g.solo=true,'AC'],[()=>b.solo=true,'AC'],[()=>c.solo=true,'C'],[()=>h.solo=true,'BC'],
    [()=>g.mute=true,'B'],[()=>b.solo=false,'BD'],[()=>h.level=0,''],[()=>h.level=.2,'BD'],
    [()=>b.visible=false,'D'],[()=>d.mute=true,''],[()=>g.mute=false,'C']
  ]){
    change();s.commit();assert.equal(audible(s),want);
    assert.equal(labels(s.layerTargets(60,85)),want);
    if(want)assert.equal(labels(Midi.exchange(p,{audible:true}).project.tracks),want);
    else assert.throws(()=>Midi.exchange(p,{audible:true}));
  }
  assert.equal(a.level,1);assert.equal(c.level,1);
});
test('MIDI leaves raw events intact and projects the product of group and track levels including shared channels',()=>{
  const {p,g,a,b,c}=setup();
  a.level=.5;c.level=.5;g.level=.5;g.solo=true;
  a.events.push({beat:1,type:'cc',number:7,value:80});
  const state=JSON.stringify(p);
  const projected=Midi.exchange(p,{audible:true,mix:true}).project;
  const vol=t=>t.events.filter(e=>e.number===7).map(e=>e.value);
  assert.equal(labels(projected.tracks),'AC');
  assert.deepEqual(vol(projected.tracks[0]),[64,40]);assert.deepEqual(vol(projected.tracks[1]),[64]);
  assert.deepEqual(vol(Midi.exchange(p).project.tracks[0]),[80]);
  const flat=Midi.read(Midi.write(p).buffer).project;
  assert.equal(flat.tracks.reduce((n,t)=>n+t.notes.length,0),4);assert.equal(flat.folders,undefined);
  assert.equal(JSON.stringify(p),state);
  a.channel=b.channel=3;b.level=.25;
  assert.doesNotThrow(()=>Midi.exchange(p,{mix:true}));
  b.level=.5;assert.throws(()=>Midi.exchange(p,{mix:true}),/混音/);
});
test('Local sampler routes dry, playback and effect levels through the same gain, releasing old bindings',()=>{
  const {g,p,a,b}=setup(),engine=new Sampler(),scheduled=[];
  const param=()=>({value:0,setTargetAtTime(v){this.value=v;scheduled.push(v);}});
  const node=()=>({gain:param(),pan:param(),connect(to){return to;},disconnect(){}});
  engine.ctx={currentTime:0,createStereoPanner:node,createGain:node};engine.buses=[node(),node()];
  engine.effects=false;engine.enableSend=node;
  a.level=.75;g.level=.5;
  engine.syncMix(p.tracks,p.folders);engine.inputFor(a,false);engine.inputFor(a,true);engine.midiSend(a,91);
  const strip=engine.mixers.get(a);
  const levels=()=>Array.from([...strip.dry,...strip.midi.values()],r=>r.level.gain.value);
  assert.deepEqual(levels(),[.375,.375,.375]);assert.equal(engine.gainFor(b),1);
  g.level=.25;engine.applyMix(a);assert.deepEqual(levels(),[.1875,.1875,.1875]);
  scheduled.length=0;engine.syncMix(p.tracks);assert.equal(scheduled.length,0);
  Folders.remove(p,g);engine.syncMix(p.tracks,[]);
  assert.deepEqual(levels(),[.75,.75,.75]);assert.equal(a.level,.75);
});
test('Offline stems snapshot folder gain and follow the group audible set',async()=>{
  const {s,g,a}=setup(),played=[];
  const font={index:new Map([['0:0',{}]]),match:()=>[{}]};
  const Bounce=vm.runInNewContext(file('bounce')+'\nBounce',{
    Project,performance,trackName:t=>t.name,AudioFile:{cancelled(){},async pause(){}},
    OfflineAudioContext:class{async startRendering(){return {};}},
    Sampler:class extends Sampler{start(){}bankFor(){return font;}play(t){played.push([t.name,this.gainFor(t)]);}}
  });
  a.level=.8;g.level=.5;g.solo=true;s.commit();
  const plan=Bounce.plan(s,{mode:'stems'});
  assert.equal(plan.jobs.length,2);
  g.level=.25;
  for(const job of plan.jobs)await Bounce.render(plan,job,()=>{});
  assert.deepEqual(played,[['A',.4],['C',.5]]);
});
test('Linked copies keep hidden siblings and use visible destination slots even after selection changes',()=>{
  const {p,s,g,a,b,c,d}=setup();
  const rows=()=>new Map(s.trackView.tracks.map(t=>[t,Clips.row(t,s.clock)]));
  let r=rows();Clips.apply(r,[r.get(b)[0]],'link',{offset:-1,to:4,allTracks:p.tracks});s.commit();
  assert.equal(c.clips[0].link,b.clips[0].link);assert.ok(c.clips[0].link);
  s.setFolderFold(g.id,true);
  r=rows();Clips.apply(r,[r.get(b)[0]],'move',{offset:1,delta:4,allTracks:p.tracks});s.commit();
  assert.equal(d.clips[0].link,c.clips[0].link);assert.ok(d.clips[0].link);
  d.notes.find(n=>n.startTime>=4).velocity=52;s.commit('velocity');
  assert.equal(c.notes.find(n=>n.startTime>=4).velocity,52);
  assert.equal(c.folder,g.id);assert.equal(a.notes.length,1);
  s.history();assert.equal(s.p.tracks[2].notes.find(n=>n.startTime>=4).velocity,75);
});
test('Pasting notes in parts reveals their original track while preserving collapsed selection isolation',()=>{
  const {s,g,a}=setup();
  s.inParts=()=>true;s.selected.add(a.notes[0]);s.copy();
  s.setFolderFold(g.id,true);assert.equal(s.selected.size,0);
  s.paste(5);assert.equal(s.trackView.position.get(a),0);assert.equal(s.selected.size,1);
  assert.equal(a.notes.at(-1).startTime,5);
});
