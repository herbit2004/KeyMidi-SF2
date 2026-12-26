'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),R=require('../js/midi-region'),B=require('../js/global-time');
const Session=require('../js/session'),Clips=require('../js/clips'),Q=require('../js/select-plus');
const session=p=>new Session({silence(){}},()=>{},()=>{},p);
function setup(){
  const p=P.create(),t=p.tracks[0];
  t.level=1;t.notes=[{startTime:1,endTime:1.5,midiNote:62,velocity:75}];
  t.events=[{beat:1,type:'cc',number:11,value:63}];
  const rows=new Map([[t,Clips.row(t,P.clock(p))]]);
  Clips.apply(rows,[rows.get(t)[0]],'link',{count:2});
  p.tracks.push(P.track('0:33',1,{notes:[{startTime:2,endTime:3,midiNote:45,velocity:59}]}));
  const g=P.folders.create(p,'Keys',[t]);g.level=.5;
  return {p,t,g};
}
test('Groups · MIDI stems and region copies respect solo, mute and the original group gain',()=>{
  const {p,t,g}=setup();
  g.mute=true;
  assert.deepEqual(R.exportParts(p,{audible:true}).map(r=>r.source),[p.tracks[1]]);
  g.mute=false;g.solo=true;
  const stems=R.exportParts(p,{audible:true,mix:true});
  assert.deepEqual(stems.map(r=>r.source),[t]);
  assert.ok(stems[0].project.tracks[0].events.some(e=>e.number===7&&e.value===90));
  const slice=R.cut(p,{start:.5,end:4});
  assert.equal(P.folders.mix(slice).level(slice.tracks[0]),.5);
  assert.notEqual(slice.folders[0],g);
});
test('Groups · importing a second copy isolates its links and membership without touching either original',()=>{
  const {p,t,g}=setup(),src=P.parse(JSON.parse(P.json(p))),s=session(p),before=JSON.stringify(src);
  const part=R.plan(p,src,{tracks:[src.tracks[0]],at:16});
  R.apply(s,part);
  assert.equal(JSON.stringify(src),before);
  assert.notEqual(s.current.folder,g.id);
  assert.ok(p.folders.some(f=>f.id===s.current.folder));
  assert.ok(s.current.clips[0].link);
  assert.notEqual(s.current.clips[0].link,t.clips[0].link);
  assert.equal(new Set(s.current.clips.map(c=>c.link)).size,1);
  s.history();assert.equal(s.p.folders.length,1);assert.equal(s.p.tracks.length,2);
});
test('Groups · global time and batch selection preserve unaffected links and membership',()=>{
  const {p,g}=setup();
  const q=B.edit(p,B.plan(p,{action:'delete',bar:2,count:1})).project;
  const [a,b]=q.tracks[0].clips;
  assert.ok(a.link);assert.equal(b.link,a.link);assert.equal(b.start,4);
  const s=session(q),ctx=Q.context(q);
  Q.apply(s,Q.plan(ctx,Q.query(ctx,{names:'62'}),{kind:'copy'}));
  assert.equal(s.current.folder,g.id);
  assert.equal(P.folders.mix(s.p).level(s.current),.5);
  assert.equal(s.current.notes.length,2);
});
