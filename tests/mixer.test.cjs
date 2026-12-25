'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const Project=global.Project=require('../js/project');
const Session=require('../js/session');
const source=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const Sampler=vm.runInNewContext(source('js/audio.js')+'\nSampler');
const bank=(id,patches)=>({id,index:new Set(patches),cache:new Map(),bytes:5});

test('v1.3 同编号预设固定在各自的音色库，卸载后只回退内置',()=>{
  const sampler=new Sampler();
  const a=bank('a',['0:0','3:4']),b=bank('b',['0:0','3:4']);
  const piano=sampler.builtin=bank('builtin',['0:0']);
  sampler.banks.set(a.id,a);sampler.banks.set(b.id,b);sampler.font=b;
  const t=Project.track('0:0',0,{fontId:'a'});
  assert.equal(sampler.bankFor('0:0',t),a);
  assert.equal(sampler.bankFor('0:0',Project.track('0:0',1)),piano);
  assert.equal(sampler.bankFor('0:0',{fontId:b.id}),b);
  sampler.dropBank(a);
  assert.equal(a.bytes,0);assert.equal(sampler.bankFor('0:0',t),piano);
  assert.equal(sampler.bankFor('3:4',t),undefined);
  sampler.banks.set(a.id,a);assert.equal(sampler.bankFor('3:4',t),a);
});

test('v1.3 混音与音色关联 JSON 无损，旧轨默认值与非法参数',()=>{
  const p=Project.create();
  const params={level:.86,pan:-.51,transpose:12,detune:-41,echoSend:.5,roomSend:.24,chorusSend:1,fontId:'sf-abc',fontName:'Test.sf2'};
  Object.assign(p.tracks[0],params);
  const restored=Project.parse(JSON.parse(Project.json(p))).tracks[0];
  for(const [k,v] of Object.entries(params))assert.equal(restored[k],v);
  const legacy=Project.parse({tracks:[{instrument:'sampledPiano',notes:[]}]}).tracks[0];
  for(const [k,v] of Object.entries(Project.mixDefaults))assert.equal(legacy[k],v);
  for(const [k,v] of Object.entries({pan:1.1,detune:-101,transpose:.1,echoSend:-1,roomSend:2,chorusSend:NaN,fontId:'@@'})){
    assert.throws(()=>Project.parse({tracks:[{...legacy,[k]:v}]}));
  }
});

test('v1.3 选区剪贴在撤销后仍按乐器库路由，移调仅影响试听坐标',()=>{
  const audio={syncMix(){},bankFor:()=>({index:new Map([['0:0',{}]]),match:(_,n)=>{assert.equal(n,72);return [{}];}}),play:()=>()=>{},silence(){}};
  const s=new Session(audio,()=>{},()=>{});
  const p=Project.create();
  const a=p.tracks[0],b=Project.track('0:0',1,{fontId:'b',transpose:12});
  a.fontId='a';p.tracks.push(b);
  b.notes.push({midiNote:60,startTime:0,endTime:1,velocity:70});
  s.load(p);s.choose(1);s.noteOn('t',60);
  assert.equal(s.live.get('t').pitch,60);
  s.selected.add(b.notes[0]);s.copy();s.allOff();
  b.level=.77;s.commit();s.history();s.paste(3);
  assert.equal(s.p.tracks[0].notes.length,0);assert.equal(s.p.tracks[1].notes.length,2);
});

test('页签图标与页头使用同一组 K 形路径和颜色',()=>{
  const html=source('index.html');
  const path=html.match(/<link rel="icon" type="image\/svg\+xml" sizes="any" href="([^"]+)"/)[1];
  assert.equal(path,'assets/keymidi.svg');
  const svg=source(path).trim();
  const mark=html.match(/<svg class="mark".*?<\/svg>/)[0];
  assert.equal(svg.slice(svg.indexOf('viewBox')),mark.slice(mark.indexOf('viewBox')));
});
