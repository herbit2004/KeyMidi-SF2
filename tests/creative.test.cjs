'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project');
const C=require('../js/creative'),Sections=require('../js/sections');
const Session=require('../js/session');
const note=(midiNote,startTime,length=1,velocity=72)=>({midiNote,startTime,endTime:startTime+length,velocity});
const near=(v,target)=>assert.ok(Math.abs(v-target)<1e-7,v+' vs '+target);
const fixture=()=>{
  const p=P.create(),t=p.tracks[0];
  const source=(...ns)=>ns.map(n=>({n,t}));
  return {p,t,source,run:(ns,key,opts)=>C.transform(source(...ns),key,opts,p).map(r=>r.n)};
};

test('v1.4 网格强度、摇摆、独立音尾以及无操作预览',()=>{
  const {run}=fixture();
  const n={...note(60,.42,.81),tail:.21};
  const [a]=run([n],'quantize',{division:2,strength:50,swing:60});
  near(a.startTime,.51);near(a.endTime,.51+.6);assert.ok(!a.tail);
  const [b]=run([n],'quantize',{division:2,strength:100,swing:60,ends:1});
  near(b.startTime,.6);near(b.endTime,1);
  assert.deepEqual(run([n],'quantize',{strength:0})[0],n);
  near(n.startTime,.42);near(n.tail,.21);
});

test('v1.4 人性化随机种子可重放，跨速度段按毫秒限幅，力度零保持静音',()=>{
  const {p,run}=fixture();
  p.tempos=[{beat:2,bpm:55}];const clock=P.clock(p);
  const ns=[note(36,0),note(40,1.99),note(44,3),note(45,5,1,0)];
  const opts={seed:360,time:25,amount:8};
  const a=run(ns,'human',opts),b=run(ns,'human',opts);
  assert.deepEqual(a,b);assert.notDeepEqual(a,run(ns,'human',{...opts,seed:12}));
  a.forEach((n,i)=>{
    assert.ok(n.startTime>=0 && Math.abs(clock.seconds(n.startTime)-clock.seconds(ns[i].startTime))<=.025001);
    assert.ok(Math.abs(n.velocity-ns[i].velocity)<=8);
  });
  assert.equal(a.at(-1).velocity,0);
});

test('v1.4 力度伸缩、夹限与曲线渐变，取消保持原对象',()=>{
  const {run}=fixture();
  const ns=[note(65,0,1,44),note(64,1,1,64),note(62,2,1,84)];
  const levels=(op,options)=>run(ns,op,options).map(n=>n.velocity);
  assert.deepEqual(levels('dynamics',{pivot:64,spread:50}),[54,64,74]);
  assert.deepEqual(levels('dynamics',{pivot:64,spread:200,min:40,max:90}),[40,64,90]);
  assert.throws(()=>levels('dynamics',{min:110,max:32}));
  assert.deepEqual(levels('ramp',{from:10,to:110,curve:2}),[10,35,110]);
  assert.deepEqual(ns.map(n=>n.velocity),[44,64,84]);
});

test('v1.4 扫弦按轨聚类，琶音上行、下行、往返和越界防护',()=>{
  const {run}=fixture();
  const ns=[note(60,0),note(64,0),note(67,0)];
  const down=run(ns,'strum',{direction:'down',delay:50,delta:-4});
  assert.deepEqual(down.map(n=>n.midiNote),[67,64,60]);
  near(down[1].startTime,.1);assert.equal(down[2].velocity,64);
  const arp=direction=>run(ns,'arp',{direction,octaves:1,division:4,gate:80}).map(n=>n.midiNote);
  assert.deepEqual(arp('up'),[60,64,67,60]);assert.deepEqual(arp('down'),[67,64,60,67]);
  assert.deepEqual(arp('bounce'),[60,64,67,64]);
  assert.ok(run([note(126,0)],'arp',{octaves:4}).every(n=>n.midiNote===126));
  assert.throws(()=>run([note(65,0,200000)],'arp',{division:16}));
});

test('v1.4 连奏仅到下一组，清理仅合并同轨同音高的重复和交叠',()=>{
  const {run}=fixture();
  const ns=[note(60,0,.25),note(65,0,.5),note(60,1,1.5),note(60,1,.25,117),note(60,2,1)];
  const legato=run(ns,'legato',{gap:12});
  near(legato[0].endTime,1-12/480);near(legato[1].endTime,1-12/480);
  near(legato.at(-1).endTime,3);
  const clean=run(ns,'cleanup');
  assert.equal(clean.length,4);assert.equal(clean[2].velocity,117);near(clean[2].endTime,2);
});

test('v1.4 反向和镜像保留时长，调内对齐忽略鼓轨，24 个大小调均覆盖边界音',()=>{
  const {t,run}=fixture();const ns=[note(61,2,1),note(65,4,.25)];
  assert.deepEqual(run(ns,'reverse').map(n=>n.startTime),[3.25,2]);
  assert.deepEqual(run(ns,'mirror',{pivot:64}).map(n=>n.midiNote),[67,63]);
  assert.equal(run(ns,'scale',{key:'C',direction:-1})[0].midiNote,60);
  t.patch='128:0';assert.equal(run(ns,'scale',{key:'C',direction:-1})[0].midiNote,61);
  for(const k of ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'])for(const suffix of ['','m']){
    const scale=C.scale(k+suffix);assert.equal(scale.pcs.size,7);
    for(let i=0;i<128;i++)for(const direction of [-1,1]){
      const out=C.snapPitch(i,scale,direction);
      assert.ok(out>=0 && out<=127 && scale.pcs.has(out%12));
    }
  }
});

test('v1.4 预览整组应用可一次撤销',()=>{
  const {t,p,source}=fixture();
  const s=new Session({silence(){}},()=>{},()=>{});
  t.notes=[note(60,1),note(64,1)];s.load(p);
  const rows=source(...t.notes),next=C.transform(rows,'arp',{division:8},p);
  assert.equal(t.notes.length,2);
  C.apply(s,rows,next);assert.equal(t.notes.length,8);assert.equal(s.selected.size,8);
  s.history();assert.equal(s.current.notes.length,2);s.history(true);assert.equal(s.current.notes.length,8);
});

test('v1.4 段落按起音归属，复制跨尾长音与边界踏板，保留其他轨与速度图',()=>{
  const {t,p}=fixture();
  const other=P.track('0:4',1);p.tracks.push(other);
  t.notes=[note(60,0,2),note(64,1,2),note(65,2)];other.notes=[note(76,1)];
  t.events=[{type:'cc',number:64,value:127,beat:1},{type:'cc',number:64,value:0,beat:2},{type:'cc',number:1,value:61,beat:2}];
  p.tempos=[{beat:1,bpm:132}];
  const clip={name:'桥段',start:1,end:2};
  const copies=Sections.transfer(p,t,clip,{to:4,copies:2});
  assert.deepEqual(copies.map(n=>[n.startTime,n.endTime]),[[4,6],[5,7]]);
  assert.equal(t.events.length,7);
  assert.equal(t.events.at(-1).beat,6);assert.equal(t.events.at(-1).value,0);
  assert.equal(other.notes.length,1);assert.equal(p.tempos.length,1);
  assert.deepEqual(P.parse(JSON.parse(P.json(p))).tracks[0].clips,t.clips);
  const saved=JSON.stringify(p);assert.throws(()=>Sections.transfer(p,t,clip,{to:-1}));
  assert.equal(JSON.stringify(p),saved);
  const result=Sections.transfer(p,null,clip,{to:10,move:true,controls:false});
  assert.equal(result.length,2);assert.equal(t.events[0].beat,1);
  assert.equal(p.sections[0].start,10);assert.equal(other.notes[0].startTime,10);
  assert.equal(P.parse(p).sections[0].end,11);
  assert.throws(()=>P.parse({...p,sections:[{start:2,end:1}]}));
});
