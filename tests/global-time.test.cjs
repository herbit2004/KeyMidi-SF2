'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events,M=require('../js/midi');
const Session=require('../js/session'),B=require('../js/global-time'),R=require('../js/midi-region');
const note=(startTime,endTime,midiNote=63)=>({midiNote,startTime,endTime,velocity:88});
const cc=(beat,number,value)=>({beat,type:'cc',number,value});
const edit=(p,action,bar,count=1,hold=false)=>B.edit(p,B.plan(p,{action,bar,count,hold})).project;
const read=p=>M.read(M.write(p,1).buffer).project;
const sample=()=>{
  const p=P.create();
  p.tempos=[{beat:4,bpm:93},{beat:7,bpm:110},{beat:14,bpm:98}];
  p.meters=[{beat:4,beatsPerMeasure:3,denominator:4},{beat:10,beatsPerMeasure:6,denominator:8}];
  p.meta=[{beat:0,type:2,data:[32]},{beat:6,type:5,data:[92]},{beat:7,type:5,data:[37]}];
  E.setKey(p,'G',5);E.setKey(p,'Bb',13);
  p.markers=[{beat:4,text:'A'},{beat:7,text:'B'}];
  p.sections=[{start:0,end:4,name:'A'},{start:4,end:10,name:'B'}];
  p.range={start:4,end:10};p.midiEnd=17;
  Object.assign(p.tracks[0],{
    notes:[note(2,6),note(4,7,65),note(7,8,67),note(9,10,66)],
    clips:[{start:2,end:10,name:'part'}],
    events:[cc(3,7,48),cc(4.25,7,60),cc(4.5,7,71),cc(6,7,88),cc(7,10,23),{beat:8,type:'bend',value:900}]});
  return p;
};
test('全局小节 · 变拍边界、抬键、长音选择、区间独立、标记、标准 MIDI',()=>{
  const p=sample(),before=JSON.stringify(p);
  const q=edit(p,'insert',2,2);
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual(q.tracks[0].notes.map(n=>[n.startTime,n.endTime]),[[2,4],[10,13],[13,14],[15,16]]);
  assert.deepEqual(q.range,{start:10,end:16});
  assert.equal(q.sections[0].end,4);assert.equal(q.sections[1].start,10);
  assert.equal(q.tracks[0].clips[0].end,16);assert.equal(q.midiEnd,23);
  assert.equal(q.markers[1].beat,13);
  assert.equal(P.clock(q).signature(11).key,'G');
  assert.equal(P.clock(q).meter(10).beatsPerMeasure,3);
  assert.equal(P.clock(q).meter(16).beatsPerMeasure,6);
  assert.equal(P.clock(q).tempo(6).bpm,93);
  assert.equal(P.clock(q).tempo(13).bpm,110);
  assert.equal(edit(p,'insert',2,2,true).tracks[0].notes[0].endTime,12);
  const copy=read(q);
  assert.deepEqual(copy.tracks.flatMap(t=>t.notes).map(n=>n.startTime),[2,10,13,15]);
  assert.equal(P.clock(copy).signature(18).key,'G');
});
test('全局小节 · 删除接缝追随 CC 与调号，精确保留下个小节的初始事件',()=>{
  const p=sample(),q=edit(p,'delete',2);
  assert.deepEqual(q.tracks[0].notes.map(n=>n.startTime),[2,4,6]);
  assert.deepEqual(q.range,{start:4,end:7});
  assert.equal(q.meters[1].beat,7);assert.equal(q.tempos[0].bpm,110);
  assert.deepEqual(q.markers.map(e=>e.text),['B']);
  assert.equal(P.clock(q).signature(4).key,'G');
  assert.equal(q.meta.find(e=>e.type===5).beat,4);
  const lane=E.compile(q,false).lanes.get(q.tracks[0]);
  assert.equal(lane.at(3).cc[7],48);assert.equal(lane.at(4).cc[7],88);assert.equal(lane.at(4).cc[10],23);
  assert.equal(q.tracks[0].events.filter(e=>e.number===7).length,2);
  const initial=edit(p,'delete',1,2);
  assert.equal(initial.key,'G');assert.equal(initial.bpm,110);assert.equal(initial.beatsPerMeasure,3);
  assert.equal(initial.meta.filter(e=>e.type===2).length,1);
  assert.equal(initial.meters[0].beat,3);
  assert.equal(P.clock(read(initial)).signature(0).key,'G');
});
test('全局小节 · 跨轨踏板在空白段释放，后续恢复，录音所有版本独立移动',()=>{
  const p=P.create();
  const t=p.tracks[0];t.channel=1;t.notes=[note(1,2),note(6,7)];
  t.takes=[{start:4,end:8,choice:0,versions:[{name:'A',notes:[note(6,7)],events:[cc(5,11,66)]},{name:'B',notes:[note(7,8)],events:[]}]}];
  p.tracks.push(P.track('0:0',1,{channel:1,events:[cc(1.2,64,127),cc(8,64,0)]}));
  E.compile(p);
  assert.equal(t.notes[0].endTime,8);
  const q=edit(p,'insert',2);
  assert.equal(q.tracks[0].notes[0].endTime,4);
  assert.equal(q.tracks[0].notes[0].tail,2);
  assert.equal(q.tracks[0].notes[1].endTime,12);
  const [g]=q.tracks[0].takes;
  assert.equal(g.start,8);assert.equal(g.end,12);assert.equal(g.versions[0].events[0].beat,9);
  assert.equal(g.versions[1].notes[0].startTime,11);
  assert.deepEqual(edit(p,'delete',2).tracks[0].takes,[]);
});
test('全局小节 · 拍号改变前不完整小节，保留连接处 Program / RPN 与同拍顺序',()=>{
  const p=sample(),t=p.tracks[0];
  p.meters[1].beat=9;
  t.events=[cc(5,101,0),cc(5,100,0),cc(5,6,12),{beat:6,type:'program',value:14},
    {beat:7,type:'program',value:21,midiOrder:[7,3]}];
  t.notes[2].onOrder=[7,2];
  const q=edit(p,'delete',2),n=q.tracks[0].notes[1],st=E.compile(q,false).lanes.get(q.tracks[0]).at(4,n.onOrder);
  assert.equal(st.range,12);assert.equal(st.program,14);assert.equal(q.tracks[0].events.at(-1).value,21);
  const out=edit(p,'delete',3);assert.equal(out.meters[1].beat,7);assert.equal(out.midiEnd,15);
  assert.throws(()=>B.plan(p,{action:'insert',bar:0,count:2}));
});
test('全局小节 · 录制锁定、撤回与重做、无效输入不改工程',()=>{
  const s=new Session({silence(){}},()=>{},()=>{},sample());
  const prev=s.snapshot().data,op={action:'delete',bar:2,count:2};
  s.recording=true;assert.throws(()=>B.apply(s,op));s.recording=false;
  assert.throws(()=>B.apply(s,{...op,count:0}));assert.equal(s.snapshot().data,prev);
  B.apply(s,op);const after=s.snapshot().data;
  assert.notEqual(after,prev);assert.equal(s.undoList.length,1);
  s.history();assert.equal(s.snapshot().data,prev);s.history(true);assert.equal(s.snapshot().data,after);
});
test('全局小节 · 曲库的变拍、变速、表达性事件，空白插入后再删除',async()=>{
  const Shelf=require('../js/songbook'),load=n=>require('node:fs').readFileSync(__dirname+'/../songs/'+n);
  const {rows}=Shelf.manifest(JSON.parse(load('index.json'))),shelf=Shelf.shelf(async f=>/\.json$/.test(f)?JSON.parse(load(f)):new Uint8Array(load(f)).buffer);
  for(const row of rows){
    const {project:p}=await shelf.copy(row),raw=JSON.stringify(p);
    const q=edit(p,'insert',3,3,true),r=edit(q,'delete',3,3);
    assert.equal(JSON.stringify(p),raw);
    for(const [i,t] of p.tracks.entries()){
      const u=r.tracks[i];
      assert.equal(u.notes.length,t.notes.length,row.id);assert.equal(u.events.length,t.events.length,row.id);
      assert.equal(u.patch,t.patch);
      for(const [j,n] of t.notes.entries()){
        assert.ok(Math.abs(n.startTime-u.notes[j].startTime)<1e-6,row.id);
        assert.ok(Math.abs(E.keyUp(n)-E.keyUp(u.notes[j]))<1e-6,row.id+' '+i);
      }
    }
    for(const bar of [1,3,4,16])assert.ok(Math.abs(P.clock(p).seconds(R.bars(p,bar))-P.clock(r).seconds(R.bars(r,bar)))<1e-5,row.id);
  }
});
