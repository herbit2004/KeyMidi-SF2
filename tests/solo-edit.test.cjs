'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),Session=require('../js/session'),Midi=require('../js/midi');
const note=(startTime,velocity)=>({startTime,endTime:startTime+.25,midiNote:60,velocity});
function setup(p){
  const ctx={currentTime:0},clicks=[];
  const audio={ctx,font:{},start(){},silence(){},tick(at,strong){clicks.push([at,strong]);}};
  const s=new Session(audio,()=>{},()=>{},p);
  return {s,ctx,clicks};
}

test('同一钢琴的多声部同音，撤销重排后粘贴仍保留各自通道、力度与踏板',()=>{
  const p=P.create();
  p.tracks=[0,1,2].map(channel=>P.track('0:0',channel,{
    channel,fontId:'builtin',notes:[note(0,50+channel)],
    events:[{beat:2,type:'cc',number:64,value:127},{beat:3+channel,type:'cc',number:64,value:0}]
  }));
  const {s}=setup(p);
  p.tracks.reverse();s.commit();s.selectAll();s.copy();s.history();
  s.paste(2);
  assert.equal(s.selected.size,3);
  const check=project=>{
    for(const channel of [0,1,2]){
      const t=project.tracks.find(t=>t.channel===channel);
      assert.equal(t.notes.length,2);
      const n=t.notes[1];
      assert.deepEqual([n.startTime,P.events.keyUp(n),n.endTime,n.velocity],[2,2.25,3+channel,50+channel]);
    }
  };
  check(s.p);
  for(const format of [0,1])check(Midi.read(Midi.write(s.p,format).buffer).project);
});

test('同库尼龙吉他剪切后撤销，区分 MIDI 原轨、声部名和无名自动通道',()=>{
  for(const field of ['midiSource','name','index']){
    const p=P.create();
    p.tracks=[0,1].map(i=>P.track('0:24',i,{fontId:'builtin',notes:[note(i,60+i)],
      ...(field==='name'?{name:'声部'+i}:field==='midiSource'?{channel:0,midiSource:i}:{})}));
    const {s}=setup(p);
    if(field!=='index'){p.tracks.reverse();s.commit();}
    s.selected.add(p.tracks[field==='index'?1:0].notes[0]);s.copy(true);
    s.history();
    if(field!=='index')s.history();
    s.paste(4);
    assert.deepEqual(s.p.tracks.map(t=>t.notes.length),[1,2],field);
    assert.equal(s.p.tracks[1].notes.at(-1).velocity,61);
  }
});

test('复制后改音色，原轨仍在时跟随原轨，撤销后按复制时的声部定位',()=>{
  const p=P.create(),t=P.track('0:0',1,{channel:1,notes:[note(0,72)]});
  p.tracks.push(t);
  const {s}=setup(p);
  s.selected.add(t.notes[0]);s.copy();
  t.patch='0:24';s.commit();s.paste(2);
  assert.equal(t.notes.length,2);
  s.history();s.history();s.paste(4);
  assert.deepEqual(s.p.tracks.map(t=>[t.patch,t.notes.length]),[['0:0',0],['0:0',2]]);
});

test('9/8 两小节预备拍与附点四分节拍器连续，第一拍按整小节准时进入',()=>{
  const p=P.create();
  p.meters=[{beat:4,beatsPerMeasure:9,denominator:8,clickClocks:36}];
  const {s,ctx,clicks}=setup(p);
  s.seek(4);s.countIn=2;s.metronome=true;
  try{
    s.start(true);
    assert.deepEqual([s.countBeats,s.countTotal,s.countStep,s.anchorTime],[3,6,.75,4.5]);
    for(let i=1;i<=275;i++){ctx.currentTime=i*.02;s.schedule();}
    assert.deepEqual(clicks,Array.from({length:8},(_,i)=>[i*.75,i%3===0]));
  }finally{s.stop();}
});

test('无显式节拍和无法均分小节的时钟都保留完整的预备小节',()=>{
  for(const [beats,denominator,clickClocks] of [[4,4,undefined],[6,8,0],[5,8,36]]){
    const p=Object.assign(P.create(),{beatsPerMeasure:beats,denominator,clickClocks,bpm:96});
    const {s}=setup(p);
    s.countIn=1;
    try{
      s.start(true);
      assert.equal(s.countBeats,beats);
      assert.equal(s.anchorTime,P.bar(p)*60/p.bpm);
    }finally{s.stop();}
  }
});
