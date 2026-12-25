'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const vm=require('node:vm');
const base=path.join(__dirname,'..');
const bytes=fs.readFileSync(path.join(base,'assets/TimGM6mb.sf2'));
const SoundFont=require('../js/sf2');
const Project=global.Project=require('../js/project');
const Midi=require('../js/midi');
const Session=require('../js/session');
const audioSource=fs.readFileSync(path.join(base,'js/audio.js'),'utf8');
global.bound=vm.runInNewContext(audioSource+'\nbound');
const bank=new SoundFont(bytes.buffer);
const near=(n,m,tol=1e-6)=>assert.ok(Math.abs(n-m)<=tol, n+' should be near '+m);
function stub(){
  const sent=[], ticks=[];
  const audio={
    font:bank,bankFor:()=>bank,ctx:{currentTime:0},start(){},silence(){},
    play(t,pitch,vel,at,dur,playback){
      const entry={id:t.patch,pitch,vel,at,dur,playback};
      sent.push(entry);
      return ()=>{entry.released=audio.ctx.currentTime;};
    },
    tick(time,strong){ticks.push({time,strong});}
  };
  const s=new Session(audio,()=>{},()=>{});
  s.load(Project.create());
  const time=sec=>{audio.ctx.currentTime=sec;if(s.running)s.schedule();};
  return {s,sent,ticks,time};
}
function comparable(t){
  return t.notes.map(n=>[n.midiNote,n.startTime,n.endTime,n.velocity]);
}
test('TimGM6mb 内置文件、所有预设和鼓组键位',()=>{
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),'c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854');
  assert.equal(bank.version,'2.01');
  assert.equal(bank.samples.length,520);
  assert.equal(bank.presets.length,136);
  for(let n=0;n<128;n++)assert.ok(bank.index.get('0:'+n)?.regions.length);
  for(let n=35;n<=81;n++)assert.ok(bank.match(bank.index.get('128:0'),n,100).length);
  assert.ok(bank.match(bank.index.get('0:48'),60,90).length>1);
  assert.equal(bank.match(bank.index.get('0:0'),60,90)[0].mode,1);
  assert.ok(bank.presets.every(p=>p.regions.every(r=>r.lo<=r.hi && r.start>=0 && r.end<=bank.pcm.length && r.end>r.start)));
});
test('自带库不预解码，单音重复触发缓存；坏文件拒绝',()=>{
  const b=new SoundFont(bytes.buffer);
  assert.equal(b.bytes,0);
  const ctx={createBuffer:(channels,length)=>({length,getChannelData:()=>new Float32Array(length)})};
  const r=b.match(b.index.get('0:0'),60,90)[0];
  assert.equal(b.buffer(ctx,r),b.buffer(ctx,r));
  assert.equal(b.bytes,4*(r.end-r.start));
  assert.throws(()=>new SoundFont(new ArrayBuffer(0)),/SF2/);
  assert.throws(()=>new SoundFont(bytes.buffer.slice(0,-100)),/SF2/);
  const bad=Uint8Array.from(bytes);
  bad[bytes.indexOf('ifil')+8]=3;
  assert.equal(new SoundFont(bad.buffer).major,3);
  bad[bytes.indexOf('ifil')+8]=4;
  assert.throws(()=>new SoundFont(bad.buffer),/SF2/);
});
test('22 个 KEYS-MIDI ID，旧格式按拍而非秒，时间戳与加载后重置 played',()=>{
  assert.equal(new Set(Project.library.map(t=>t.patch)).size,22);
  const old={tracks:Project.library.map(t=>({instrument:t.id,notes:[
    {midiNote:60,startTime:1.25,endTime:2,velocity:100,played:true},
    {midiNote:61,startTime:2.5,endTime:2.91,velocity:0}]})),bpm:87,beatsPerMeasure:3};
  const p=Project.parse(old,'旧版');
  assert.equal(p.bpm,87);assert.equal(p.beatsPerMeasure,3);
  const json=JSON.parse(Project.json(p,bank.name));
  for(const [i,t] of p.tracks.entries()){
    assert.equal(t.instrument,old.tracks[i].instrument);
    assert.ok(bank.match(bank.index.get(t.patch),60,100).length);
    assert.deepEqual(comparable(t),[[60,1.25,2,100],[61,2.5,2.91,0]]);
    assert.equal(json.tracks[i].notes[0].played,false);
  }
  assert.equal(json.tracks[16].patch,'128:0');
  assert.equal(Project.parse({tracks:old.tracks}).bpm,120);
  assert.throws(()=>Project.parse({tracks:[{instrument:'piano',notes:[{midiNote:999}]}]}),/音高/);
});
test('键盘实际使用的两套 41 键和转调前基准',()=>{
  const [a,b]=Project.keys;
  assert.equal(a.indexOf('z'),24);assert.equal(b.indexOf('r'),24);
  assert.equal(b.indexOf('Tab'),17);assert.equal(a.indexOf('Backspace'),22);
  assert.equal(a.length,41);assert.equal(new Set(b).size,41);
});
test('MIDI 格式 1，四轨、鼓组、速度、拍号及力度往返误差 ≤ 半个 tick',()=>{
  const p=require('./sample')();
  p.bpm=111.23;p.denominator=8;p.beatsPerMeasure=6;
  p.tracks[0].notes[0].velocity=127;
  p.tracks[1].patch='42:65';
  const raw=Midi.write(p);
  assert.deepEqual([...raw.slice(8,14)],[0,1,0,5,1,224]);
  const round=Midi.read(raw.buffer,'往返').project;
  near(round.bpm,p.bpm,.01);
  assert.equal(round.beatsPerMeasure,6);assert.equal(round.denominator,8);
  assert.equal(round.tracks.length,p.tracks.length);
  for(const [i,t] of p.tracks.entries()){
    const r=round.tracks[i];assert.equal(r.patch,t.patch);
    assert.equal(r.notes.length,t.notes.length);
    for(const [j,n] of t.notes.entries()){
      assert.equal(r.notes[j].midiNote,n.midiNote);
      assert.equal(r.notes[j].velocity,n.velocity);
      near(r.notes[j].startTime,n.startTime,.5/480);
      near(r.notes[j].endTime,n.endTime,.5/480);
    }
  }
  assert.throws(()=>Midi.read(raw.buffer.slice(0,-5)),/MIDI/);
});
test('静音音符留在 JSON，导出 MIDI 跳过；多种鼓组和超出通道限制明确报错',()=>{
  const track=(patch,velocity=88)=>Project.track(patch,0,{notes:[{midiNote:60,startTime:0,endTime:.5,velocity}]});
  const p=Project.create();
  p.tracks=[track('0:0',0)];
  assert.throws(()=>Midi.write(p),/没有可导出/);
  p.tracks[0].notes.push({...p.tracks[0].notes[0],velocity:77});
  assert.equal(Project.parse(JSON.parse(Project.json(p))).tracks[0].notes.length,2);
  assert.deepEqual(comparable(Midi.read(Midi.write(p).buffer).project.tracks[0]),[[60,0,.5,77]]);
  p.tracks=Array.from({length:15},(_,i)=>track('0:'+i));
  p.tracks.push(track('128:0'));
  assert.equal(Midi.read(Midi.write(p).buffer).project.tracks.length,16);
  p.tracks.push(track('128:8'));
  assert.throws(()=>Midi.write(p),/一种鼓组/);
  p.tracks.pop();p.tracks.push(track('0:15'));
  assert.throws(()=>Midi.write(p),/15 种/);
  p.tracks=[track('0:130')];
  assert.throws(()=>Midi.write(p),/编号超出/);
});
test('MIDI 格式 0，running status、CC64、同音重按、换乐器分轨',()=>{
  const data=[0,192,4,0,176,64,127,0,144,60,90,60,60,0,0,60,80,30,60,0,
    30,176,64,0,0,192,5,0,144,67,90,60,128,67,0,0,255,47,0];
  const header=[77,84,104,100,0,0,0,6,0,0,0,1,0,120,77,84,114,107,0,0,0,data.length];
  const p=Midi.read(new Uint8Array([...header,...data]).buffer,'test').project;
  assert.deepEqual(p.tracks.map(t=>t.patch),['0:4','0:5']);
  assert.deepEqual(comparable(p.tracks[0]),[[60,0,1,90],[60,.5,1,80]]);
  assert.deepEqual(comparable(p.tracks[1]),[[67,1,1.5,90]]);
});
test('录制时双手和弦、踏板、再次按同键及释放、切轨、录制整体可撤销',()=>{
  const {s,sent,time}=stub();
  s.p.tracks.push(Project.track('0:4',1));s.commit();
  s.start(true);
  try{
    s.noteOn('z',60);s.noteOn('z',60);s.noteOn('c',64);
    assert.equal(sent.length,2);
    time(.25);s.sustain('space',true);s.noteOff('z');s.noteOff('c');
    time(.5);s.noteOn('z',60);
    assert.equal(sent[0].released,.5);assert.equal(s.live.size,2);
    time(.75);s.sustain('space',false);s.choose(1);s.noteOn('m',71,84);
    time(1);s.stop();
    assert.deepEqual(comparable(s.p.tracks[0]),[[60,0,1,100],[64,0,1.5,100],[60,1,2,100]]);
    assert.deepEqual(comparable(s.current),[[71,1.5,2,84]]);
    assert.equal(s.live.size,0);assert.equal(s.pedals.size,0);
    s.history();assert.equal(s.owners.size,0);s.history(true);assert.equal(s.owners.size,4);
    const before=s.undoList.length;s.start(true);time(2);s.stop();assert.equal(s.undoList.length,before);
  }finally{s.stop();}
});
test('多选、移动、两种量化、力度、复制粘贴、移轨及撤销',()=>{
  const {s}=stub();
  s.division=4;
  s.p.tracks.push(Project.track('0:4',1));
  s.current.notes.push({midiNote:60,velocity:108,startTime:.28,endTime:.7},{midiNote:64,velocity:98,startTime:.52,endTime:1.04});
  s.commit();s.selectAll();s.snapNotes(false);s.snapNotes(true);s.setVelocity(99);s.nudge(-.5,1);
  assert.deepEqual(comparable(s.current),[[61,0,.5,99],[65,.25,.75,99]]);
  s.copy();s.paste(2);s.toTrack(s.p.tracks[1]);
  assert.deepEqual(comparable(s.current),[[61,2,2.5,99],[65,2.25,2.75,99]]);
  s.remove();assert.equal(s.current.notes.length,0);s.history();assert.equal(s.current.notes.length,2);
});
test('回放、暂停、静音/独奏、定位长音，播放期间录制不重复触发',()=>{
  const {s,sent,time}=stub();
  s.load(require('./sample')());s.p.tracks[1].solo=true;
  s.start();
  try{
    assert.deepEqual(sent.map(x=>x.id),['0:33']);
    time(.25);s.stop(false);near(s.beat,.4);
    s.start();near(sent.at(-1).dur,(1.45-.4)*60/s.p.bpm);
    s.stop();
    s.p.tracks[1].mute=true;
    const n=sent.length;
    s.start();time(.6);assert.equal(sent.length,n);
    s.stop();s.start(true);s.noteOn('u',48);time(1);s.noteOff('u');s.stop();
    assert.equal(sent.length,n+1);
  }finally{s.stop();}
});
test('循环回放按整小节且不重复调度，6/8 节拍器第一拍重音',()=>{
  const {s,sent,ticks,time}=stub();
  s.p.beatsPerMeasure=6;s.p.denominator=8;
  s.current.notes.push({midiNote:60,velocity:95,startTime:0,endTime:.5});
  s.commit();s.loop=s.metronome=true;
  try{
    s.start();for(let i=0;i<160;i++)time(i/100);
    assert.equal(sent.length,2);
    near(sent[1].at,1.5);
    assert.deepEqual(ticks.map(t=>t.strong),[true,false,false,false,false,false,true]);
  }finally{s.stop();}
});


test('按住组中间音符的左右端，按固定锚点缩放整个选区',()=>{
  const stretch=require('../js/roll');
  const notes=[1,2,3].map(x=>({startTime:x,endTime:x+1}));
  const saved=notes.map(n=>[n,{...n}]),ref=saved[1][1];
  const range=()=>notes.map(n=>[n.startTime,n.endTime]);
  stretch(saved,ref,false,5);
  assert.deepEqual(range(),[[1,3],[3,5],[5,7]]);
  stretch(saved,ref,true,3);
  assert.deepEqual(range(),[[2.5,3],[3,3.5],[3.5,4]]);
  stretch(saved,ref,true,0);
  assert.equal(notes[0].startTime,0);
  assert.equal(notes[2].endTime,4);
  stretch(saved,ref,false,3);
  assert.deepEqual(range(),[[1,2],[2,3],[3,4]]);
});
test('原版力度 0–100 每步 5，连续滚轮合并撤销，保留高力度 MIDI 扩展',()=>{
  const {s}=stub();
  s.current.notes.push(...[100,40,127].map(velocity=>({midiNote:60,velocity,startTime:0,endTime:1})));
  s.commit();s.selectAll();
  const length=s.undoList.length;
  s.setVelocity(-5,true,false);s.setVelocity(-5,true,false);
  assert.deepEqual(s.current.notes.map(n=>n.velocity),[90,30,117]);
  assert.equal(s.undoList.length,length+1);
  s.history();s.selectAll();s.setVelocity(5,true,false);
  assert.deepEqual(s.current.notes.map(n=>n.velocity),[100,45,127]);
  s.setVelocity(5,true,true);assert.deepEqual(s.current.notes.map(n=>n.velocity),[105,50,127]);
});
test('原版显隐与静音、原轨粘贴、吸附半径和最小时值',()=>{
  const {s}=stub();
  assert.equal(s.snap,false);s.snap=true;
  assert.equal(s.quantize(.14),0);assert.equal(s.quantize(.16),.16);
  s.p.tracks.push(Project.track('0:4',1));s.current.notes.push({midiNote:60,velocity:80,startTime:.18,endTime:.38});
  s.commit();s.selectAll();s.snapNotes(false);s.snapNotes(true);
  near(s.current.notes[0].startTime,.18);near(s.current.notes[0].endTime,.38);
  s.copy();s.choose(1);s.paste(3);
  assert.equal(s.current.notes.length,0);assert.equal(s.p.tracks[0].notes.length,2);
  s.p.tracks[0].visible=false;
  assert.equal(s.audible(s.p.tracks[0]),false);
  assert.equal(s.audible(s.current),true);
});
test('滚轮更新力度不重启延音，零力度在进入排程之前仍可改回',()=>{
  const {s,sent,time}=stub();
  s.current.notes.push({midiNote:60,velocity:100,startTime:0,endTime:4},{midiNote:67,velocity:0,startTime:2,endTime:3});
  s.commit();s.selectAll();
  try{
    s.start();time(.2);
    s.setVelocity(-5,true,false);s.setVelocity(5,true,false);
    assert.deepEqual(sent.map(x=>x.pitch),[60]);
    time(.92);assert.deepEqual(sent.map(x=>[x.pitch,x.vel]),[[60,100],[67,5]]);
    s.setVelocity(69);
    for(const n of s.selected)n.velocity=54;
    s.commit('',true);
    assert.deepEqual(sent.map(x=>x.pitch),[60,67]);
  }finally{s.stop();}
});
test('独立 SF2 2.04 夹具 · 24 位 PCM、高低力度层、键区交集、全局区、循环模式',()=>{
  const font=new SoundFont(require('./sf2-fixture')());
  assert.equal(font.version,'2.04');assert.equal(font.low.length,font.pcm.length);
  assert.equal(font.presets.length,1);
  const p=font.index.get('0:4'),[low,high]=p.regions;
  assert.deepEqual(p.regions.map(r=>[r.lo,r.hi,r.soft,r.hard,r.mode,r.pan]),[[48,64,1,64,1,.1],[52,72,65,127,3,.1]]);
  assert.deepEqual(font.match(p,60,64),[low]);assert.deepEqual(font.match(p,60,65),[high]);
  assert.equal(font.match(p,51,65).length,0);
  assert.equal(font.match(p,65,64).length,0);
  const ctx={createBuffer(channels,length){
    const data=new Float32Array(length);return {length,getChannelData:()=>data};
  }};
  const data=font.buffer(ctx,low).getChannelData(0);
  near(data[20],1234567/8388608,1e-9);
  near(data[60],-1234567/8388608,1e-9);
});
test('长工程按视口查找，边界跨拍长音、逆序输入与录制追加音符均可见',()=>{
  const {s}=stub(),t=s.current;
  for(let i=999;i>=0;i--)t.notes.push({midiNote:60,velocity:88,startTime:i,endTime:i+.3});
  t.notes.push({midiNote:65,velocity:88,startTime:32,endTime:536.1});
  s.commit();
  assert.equal(t.notes[0].startTime,999);
  for(const pos of [0,32.3,520,536,625,999,1200]){
    const hit=n=>n.startTime<=pos+15 && n.endTime>=pos;
    const result=s.visibleNotes(t,pos,pos+15).filter(hit);
    assert.deepEqual(new Set(result), new Set(t.notes.filter(hit)));
  }
  const held={midiNote:53,startTime:728,endTime:741,velocity:78};t.notes.push(held);
  assert.ok(s.visibleNotes(t,730,731).includes(held));
  assert.ok(s.visibleNotes(t,730,731).length<10);
});
test('外部音色键区及力度空洞不加入发声列表',()=>{
  const {s,sent}=stub();
  const alt=new SoundFont(require('./sf2-fixture')());
  s.current.patch='0:4';
  s.audio.bankFor=()=>alt;
  s.current.notes=[48,60,70].map(midiNote=>({midiNote,startTime:0,endTime:2,velocity:65}));
  s.commit();s.start();
  try{
    assert.deepEqual(sent.map(x=>x.pitch),[60,70]);
    assert.equal(s.playing.length,2);
    s.noteOn('outside',48,65);assert.equal(s.live.size,0);
    s.noteOn('inside',48,64);assert.equal(s.live.size,1);
  }finally{s.stop();s.allOff();}
});

const Edits=require('../js/edits');
test('V1.1 剪刀、合并、静音、渐变、多次复制和单步撤销',()=>{
  const {s}=stub();
  s.current.notes.push({midiNote:60,velocity:110,startTime:0,endTime:2});
  s.commit();s.selectAll();Edits.split(s,.5);
  assert.deepEqual(comparable(s.current),[[60,0,.5,110],[60,.5,2,110]]);
  Edits.glue(s);assert.equal(s.current.notes.length,1);
  Edits.duplicate(s);Edits.duplicate(s);Edits.pitches(s);
  Edits.ramp(s.selected,4,110,0,10,2);
  assert.deepEqual(s.current.notes.map(n=>n.velocity),[10,85,110]);
  s.commit();Edits.mute(s);
  assert.throws(()=>Midi.write(s.p),/没有可导出/);
  assert.ok(Project.parse(JSON.parse(Project.json(s.p))).tracks[0].notes.every(n=>n.muted));
  s.history();assert.equal(s.current.notes.some(n=>n.muted),false);
});
test('V1.1 A–B 截断跨界音，区外不发声，每圈重新定位并保留重音',()=>{
  const {s,sent,ticks,time}=stub();
  s.current.notes.push(...[[55,0,.5],[60,.5,1.5],[64,2,4],[67,3,4]].map(([midiNote,startTime,endTime])=>({midiNote,startTime,endTime,velocity:75})));
  s.commit();s.setRange(1,3);s.metronome=true;
  assert.deepEqual(Project.parse(JSON.parse(Project.json(s.p))).range,{start:1,end:3});
  try{
    s.start();for(let i=1;i<=210;i++)time(i/100);
    near(s.beat,1.2);
    assert.deepEqual(sent.map(x=>[x.pitch,x.at,x.dur]),[[60,0,.25],[64,.5,.5],[60,1,.25],[64,1.5,.5],[60,2,.25]]);
    assert.deepEqual(ticks.map(x=>x.time),[0,.5,1,1.5,2]);
  }finally{s.stop();}
});
test('V1.1 预备拍不录音，循环叠录仅从下圈播放，过界长音分段，整次可撤销',()=>{
  const {s,sent,ticks,time}=stub();
  s.countIn=1;s.setRange(2,4);
  try{
    s.start(true);time(.1);s.noteOn('a',66);time(.2);s.noteOff('a');
    for(let i=21;i<=200;i++)time(i/100);
    assert.deepEqual(ticks.map(x=>x.time),[0,.5,1,1.5]);
    assert.equal(s.current.notes.length,0);
    time(2.1);s.noteOn('b',60);time(2.3);s.noteOff('b');
    assert.equal(sent.filter(e=>e.playback).length,0);
    time(2.8);s.noteOn('z',64);time(3.03);time(3.2);s.noteOff('z');
    const playback=sent.filter(e=>e.playback);assert.equal(playback.length,1);near(playback[0].at,3.1);
    s.stop();assert.equal(s.current.notes.length,3);
    near(s.current.notes[1].endTime,4);near(s.current.notes[2].startTime,2);
    s.history();assert.equal(s.current.notes.length,0);
  }finally{s.stop();}
});

test('长音贯穿整曲，64 次跳转只调度交叠与预排窗口内音符',()=>{
  const {s,sent}=stub();
  s.p.bpm=138;
  s.p.tracks=Array.from({length:4},(_,j)=>{
    const t=Project.track('0:0',j);
    t.notes=Array.from({length:8000},(_,i)=>({startTime:i*.25,endTime:i*.25+.22,midiNote:55+j,velocity:85}));
    if(!j)t.notes[0].endTime=2000;
    return t;
  });
  s.commit();
  const trigger=s.trigger.bind(s);
  let examined=0;
  s.trigger=(...args)=>{examined++;trigger(...args);};
  try{
    s.start();sent.length=examined=0;
    for(let i=0;i<64;i++)s.seek(1720+(i*29%230)+.125);
    assert.equal(sent.length,576);
    assert.equal(examined,sent.length);
    assert.equal(s.visibleNotes(s.current,1720,1736).length,66);
    assert.deepEqual(sent.slice(0,9).map(x=>x.pitch),[55,55,56,57,58,55,56,57,58]);
    near(sent[0].dur,(2000-1720.125)*60/138);
    near(sent[5].at,.125*60/138);
  }finally{s.stop();}
});
test('跨越踏板的起拍，精确落点、变速、预备和重复区间各发声一次',()=>{
  const {s,sent,time}=stub(),t=s.current;
  t.notes=[{midiNote:60,velocity:100,startTime:0,endTime:.75},
    {midiNote:62,velocity:100,startTime:1,endTime:1.4},
    {midiNote:67,velocity:100,startTime:2,endTime:3}];
  t.events=[{beat:.3,type:'cc',number:64,value:127},{beat:1.5,type:'cc',number:64,value:0}];
  s.p.tempos=[{beat:1,bpm:60}];s.commit();
  s.seek(1);s.countIn=1;
  try{
    s.start(true);time(3.91);
    assert.deepEqual(sent.map(n=>n.pitch),[60,62]);
    for(const x of sent){near(x.at,4);near(x.dur,.5);}
    s.stop();sent.length=0;
    s.setRange(1,2);s.start();
    for(let i=1;i<=110;i++)time(3.91+i/100);
    assert.deepEqual(sent.map(n=>n.pitch),[60,62,60,62]);
    near(sent[0].at,3.91);near(sent[3].at,4.91);
  }finally{s.stop();}
});

test('旧版双轨工程经分区叠录择优、片段重复和调音后，JSON 可继续编辑，MIDI 只含采用的版本',()=>{
  const {s,time}=stub(),Clips=require('../js/clips'),takes=require('../js/takes');
  const raw={tracks:['sampledRhodes','sampledString'].map((instrument,i)=>({
    instrument,notes:[{midiNote:55+i,startTime:.5,endTime:1.5,velocity:80,played:true}]})),bpm:120,beatsPerMeasure:4};
  const p=Project.parse(raw);
  assert.deepEqual(p.tracks.map(t=>t.patch),['0:4','0:48']);
  p.layers=true;
  for(const t of p.tracks){
    t.zone={...Project.baseZone,low:50,high:75};
    t.clips=[{start:0,end:4,name:'开头'}];
    t.events=[{type:'bend',value:600,beat:.5},{type:'cc',number:7,value:84,beat:1.5}];
    t.tone={attack:30,brightness:-3,release:450,resonance:2};
  }
  s.load(p);s.setRange(0,4);s.recordMode='passes';s.recordGrid=4;
  try{
    s.start(true);
    for(let i=0;i<2;i++){
      time(i*2+.26);s.noteOn(i,60+i*2);time(i*2+.74);s.noteOff(i);
    }
    s.stop();
    assert.ok(p.tracks.every(t=>t.takes[0].versions.length===3));
    takes.choose(p.tracks[0],p.tracks[0].takes[0],1);
    const map=new Map(p.tracks.map(t=>[t,Clips.row(t,Project.clock(p))]));
    Clips.apply(map,[...map.values()].flat(),'repeat');
    const restored=Project.parse(JSON.parse(Project.json(p,'TimGM6mb.sf2')));
    assert.equal(restored.layers,true);
    for(const [i,t] of restored.tracks.entries()){
      assert.equal(t.instrument,raw.tracks[i].instrument);assert.equal(t.tone.brightness,-3);
      assert.equal(t.clips.length,2);assert.equal(t.events.length,4);
      assert.equal(t.takes[0].versions[0].notes[0].midiNote,55+i);
      assert.deepEqual(t.notes.map(n=>[n.midiNote,n.startTime]),[[60+i*2,.5],[60+i*2,4.5]]);
    }
    for(const f of [0,1]){
      const output=Midi.read(Midi.write(restored,f).buffer,'mixed').project;
      assert.deepEqual(output.tracks.flatMap(t=>t.notes.map(n=>n.midiNote)).sort(),[60,60,62,62]);
      assert.equal(output.tracks.flatMap(t=>t.events.filter(e=>e.type==='bend')).length,4);
    }
  }finally{s.stop();}
});
