'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Project=global.Project=require('../js/project');
const Midi=require('../js/midi');
const Sections=require('../js/sections');
const E=Project.events;
const reopened=(p,fmt=1)=>Midi.read(Midi.write(p,fmt).buffer,'MIDI').project;
const sig=(beat,...data)=>({beat,type:89,data});
const segment=(start,end,name)=>({start,end,name});

test('30 个标准大小调支持正负七个升降号，旧工程的等音拼写按 MIDI 可表达的调号导出',()=>{
  for(const mode of [0,1])for(let n=-7;n<=7;n++){
    const key=E.signatures[mode][n+7],data=[n&255,mode];
    assert.deepEqual(E.keyBytes(key),data);
    assert.equal(E.signature(sig(0,...data)),key);
    const p=require('./sample')();p.key=key;
    assert.equal(reopened(p).key,key);assert.equal(reopened(p,0).key,key);
  }
  const p=require('./sample')();p.key='Dbm';
  assert.equal(reopened(p).key,'C#m');assert.equal(p.key,'Dbm');
  assert.equal(E.signature(sig(0,248,1)),undefined);
  assert.equal(E.signature(sig(0,7,2)),undefined);
});

for(const format of [0,1])test('MIDI '+format+' 导入、修改起始调、移动中途调号，保留其他元数据与音符',()=>{
  const p=require('./sample')();
  p.meta=[sig(0,254,0),{type:1,beat:0,data:[65]},sig(4,4,1),sig(8,251,0),sig(10,8,0),sig(12,0,0)];
  const q=reopened(p,format),original=JSON.stringify(q.tracks);
  assert.equal(q.key,'Bb');assert.deepEqual(q.meta,p.meta);
  const map=Project.clock(q);
  assert.deepEqual([0,3.999,4,7,8,11,12].map(t=>map.signature(t).key),['Bb','Bb','C#m','C#m','Db','Db','C']);
  E.setKey(q,'C');
  E.setKey(q,'Gm',6,map.signature(4).event);
  E.setKey(q,'Gb',8);
  assert.equal(JSON.stringify(q.tracks),original);
  const r=reopened(Project.parse(JSON.parse(Project.json(q))),format);
  assert.equal(r.key,'C');
  assert.deepEqual(Project.clock(r).keys.map(k=>[k.beat,k.key]),[[0,'C'],[6,'Gm'],[8,'Gb'],[12,'C']]);
  assert.deepEqual(r.meta.filter(e=>!E.signature(e)),[p.meta[1],p.meta[4]]);
  assert.equal(r.meta.filter(e=>e.type===89 && e.beat===0).length,1);
  assert.deepEqual(reopened(r,format).meta,r.meta);
});

test('旧工程中显式 MIDI 调号与默认值不同时，打开、修改与再导出保持一致',()=>{
  const old=require('./sample')();
  old.meta=[sig(0,254,0),sig(0,1,1),sig(0,8,1),sig(6,3,0)];
  const p=Project.parse(old);
  assert.equal(p.key,'Em');assert.equal(reopened(p).key,p.key);
  E.setKey(p,'Gm');
  assert.equal(reopened(p).key,'Gm');
  assert.deepEqual(Project.clock(p).keys.map(k=>k.key),['Gm','A']);
  assert.equal(Project.parse({...old,key:['E'],meta:[]}).key,'C');
});

test('段落与 MIDI 标记可共存，导航去重且不会把提示、歌词或分轨片段变成段落',()=>{
  const p=require('./sample')();
  p.sections=[segment(8,10,'副歌'),segment(0,8,'主歌')];
  p.tracks[0].clips=[segment(2,4,'钢琴')];
  p.markers=[{beat:0,type:6,text:'主歌'},{beat:0,type:7,text:'主歌'},
    {beat:4,type:6,text:'回答'},{beat:7,type:6,text:'   '},{beat:12,type:6,text:'尾声'}];
  p.meta=[{type:5,beat:6,data:[65]}];
  const before=JSON.stringify(p);
  assert.deepEqual(Sections.passages(p,16),[segment(0,4,'主歌'),segment(4,8,'回答'),segment(8,10,'副歌'),segment(12,16,'尾声')]);
  for(const format of [0,1]){
    const q=reopened(p,format);
    assert.equal(q.markers.filter(m=>m.type===6 && m.text==='主歌').length,1);
    assert.equal(q.markers.filter(m=>m.type===7).length,1);
    assert.deepEqual(q.meta,p.meta);
    assert.deepEqual(Sections.passages(q,16),[segment(0,4,'主歌'),segment(4,8,'回答'),segment(8,12,'副歌'),segment(12,16,'尾声')]);
    assert.deepEqual(reopened(q,format).markers,q.markers);
  }
  assert.equal(JSON.stringify(p),before);
});

test('段落名称与位置在导出时生成，移动后不留旧标记，按实际 PPQ 判定重复',()=>{
  const p=require('./sample')();
  p.ppq=96;
  p.sections=[segment(3,4,'旧段落')];
  assert.equal(reopened(p).markers[0].beat,3);
  p.sections[0]=segment(4.001,6,'新段落');
  p.markers=[{beat:4,type:6,text:'新段落'}];
  assert.deepEqual(reopened(p).markers,p.markers);
  assert.deepEqual(Sections.passages({markers:[{type:7,beat:1,text:'提示'}]},0),[]);
});
