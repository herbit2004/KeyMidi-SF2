'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Project=global.Project=require('../js/project');
global.Midi=require('../js/midi');
const Session=require('../js/session'),MidiPort=require('../js/devices');
global.bound=(n,a,b)=>Math.max(a,Math.min(n,b));
function studio(){
  const p=Project.create(),fired=[],released=[];
  p.layers=true;
  const zone={...Project.baseZone};
  p.tracks[0].zone={...zone,low:60};
  p.tracks.push(Project.track('0:33',1,{zone:{...zone,high:59}}),Project.track('0:48',2,{zone:{...zone,min:80},transpose:12}));
  const font={index:new Map(p.tracks.map(t=>[t.patch,{}])),match:(p,n)=>n<0||n>127?[]:[{}]};
  const audio={font,ctx:{currentTime:0},bankFor:()=>font,start(){},silence(){},tick(){},
    play(t){fired.push(t);return ()=>released.push(t);}};
  const s=new Session(audio,()=>{},()=>{});
  s.load(p);
  return {s,p,fired,released};
}
test('左右分区和力度层按输入键过滤，叠奏按实音显示，踏板与重触无悬挂',()=>{
  const {s,p,fired,released}=studio();
  const [a,b,c]=p.tracks;
  s.noteOn('l',59,79);s.noteOn('r',60,80);
  assert.deepEqual(fired,[b,a,c]);assert.deepEqual([...s.live.values()].map(k=>k.soundingPitch),[59,60,72]);
  s.sustain('k',true);s.noteOff('l');s.noteOff('r');assert.equal(s.live.size,3);
  s.noteOn('r',60,95);assert.equal(released.length,2);
  s.sustain('k',false);s.noteOff('r');
  assert.equal(s.live.size+s.layerKeys.size,0);assert.equal(released.length,5);
  b.mute=true;assert.deepEqual(s.layerTargets(46,68),[]);
  c.solo=true;assert.deepEqual(s.layerTargets(68,92),[c]);
  s.noteOn('channel',72,88,b);assert.equal(s.live.size,1);s.allOff();
});
test('录入每个参与层，回放不重复路由，多层区间替换可独立恢复',()=>{
  const {s,p,fired}=studio();
  try{
    s.recordMode='replace';s.setRange(0,2);s.start(true);
    s.noteOn('a',64,114);s.audio.ctx.currentTime=.2;s.noteOff('a');s.stop();
    assert.deepEqual(p.tracks.map(t=>t.notes.length),[1,0,1]);
    assert.ok(p.tracks[0].takes && p.tracks[2].takes);
    fired.length=0;s.start();assert.equal(fired.length,2);
    s.stop();s.history();assert.equal(s.owners.size,0);
  }finally{s.stop();}
});
test('声部设置 JSON 校验与 MIDI 直通分配独立通道',()=>{
  const {s,p}=studio();p.tracks[0].tone={attack:120,release:600,brightness:-24,resonance:6};
  const restored=Project.parse(JSON.parse(Project.json(p)));
  assert.deepEqual(restored.tracks[0].tone,p.tracks[0].tone);
  assert.equal(restored.layers,true);assert.equal(restored.tracks[2].zone.min,80);
  const bytes=[];
  s.output=new MidiPort({send:d=>bytes.push(d)});s.output.thru=true;
  s.noteOn('a',68,114);s.noteOff('a');
  assert.deepEqual(bytes.filter(d=>d[0]>>4===9).map(d=>d[0]),[144,146]);
  assert.equal(bytes.filter(d=>d[0]>>4===8).length,2);
  p.tracks[0].tone.attack=30000;assert.throws(()=>Project.parse(p),/起音/);
  delete p.tracks[0].tone;p.tracks[0].zone.high=30;assert.throws(()=>Project.parse(p),/分区/);
});
