'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Project=global.Project=require('../js/project');
const Session=require('../js/session');
const {ReferenceAudio,ReferencePlayer}=require('../js/reference-audio');
const {PracticeSession,PracticeScore}=require('../js/practice');
global.bound=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const close=(a,b,d=1e-7)=>assert.ok(Math.abs(a-b)<d,a+' ≠ '+b);
const note=(midiNote,startTime,endTime=startTime+.18)=>({midiNote,startTime,endTime,velocity:82});
const reference=(fields={})=>({id:'ref-'+'a'.repeat(64),name:'guide.wav',duration:3,volume:.6,offset:0,muted:false,size:1024,...fields});
function rig(p=Project.create()){
  const heard=[],sources=[],warnings=[];
  const font={index:new Map([['0:0',{}]]),match:()=>[{}]};
  const ctx={currentTime:0,createGain:()=>({gain:{setTargetAtTime(v){this.value=v;}},connect(){},disconnect(){}}),
    createBufferSource:()=>{
      const src={playbackRate:{value:1},connect(){},disconnect(){},start(time,offset){this.startAt=time;this.offset=offset;},stop(time=ctx.currentTime){this.stopAt=time;}};
      sources.push(src);return src;
    }};
  const audio={ctx,font,bankFor:()=>font,start:()=>ctx,silence(){},tick(){},play(t,pitch,v,at,duration,playback){if(playback)heard.push({t,pitch,at,duration});return ()=>{};}};
  const s=new Session(audio,()=>{},v=>warnings.push(v),p);
  const asset={descriptor:p.reference,buffer:{duration:p.reference?.duration}};
  const player=s.reference=new ReferencePlayer(s,ref=>ref?asset:null);
  const time=seconds=>{ctx.currentTime=seconds;s.schedule();};
  return {s,p,t:p.tracks[0],ctx,time,heard,sources,player,warnings};
}
function coach(s,params={}){
  const c=new PracticeSession(s,{tracks:[0],hand:'both',wait:true,repeat:false,rate:1,range:{start:0,end:4},...params});
  c.enter();return c;
}
test('Reference JSON stores a bounded descriptor only, validates input, and has no effect on MIDI',()=>{
  const p=Project.create();p.tracks[0].notes=[note(62,1)];
  const Midi=require('../js/midi'),before=Midi.write(p,1);
  p.reference=reference({offset:-.25});
  const parsed=Project.parse(JSON.parse(Project.json(p)));
  assert.deepEqual(parsed.reference,p.reference);assert.deepEqual(Midi.write(p,1),before);
  for(const fields of [{duration:Infinity},{size:-1},{volume:1.2},{offset:86401},{id:'https://example.org/x.wav'}]){
    assert.throws(()=>Project.parse({...p,reference:reference(fields)}),/参考音轨/);
  }
  assert.equal(ReferenceAudio.parse(reference({name:'../test.wav'})).name,'test.wav');
});
test('Prepare checks file content, validates decoded audio, and produces a bounded stereo overview',async()=>{
  const values=Float32Array.from([0,.5,-.3,.6,0]);
  const ctx={decodeAudioData:async()=>({numberOfChannels:2,length:5,duration:1,getChannelData:()=>values})};
  const f=new Blob(['MIDI']),asset=await ReferenceAudio.prepare(f,null,ctx);
  assert.equal(asset.peaks.length,10);close(asset.peaks[3],.5);close(asset.peaks[4],-.3);
  await ReferenceAudio.prepare(f,asset.descriptor,ctx);
  await assert.rejects(()=>ReferenceAudio.prepare(new Blob(['MIDX']),asset.descriptor,ctx),/不符/);
  await assert.rejects(()=>ReferenceAudio.prepare(new Blob(),null,ctx),/96 MB/);
  await assert.rejects(()=>ReferenceAudio.prepare(f,null,{decodeAudioData:()=>Promise.reject(Error('bad'))}),/解码/);
});
test('Reference keeps native seconds through tempo changes and positive/negative alignment with practice scaling',()=>{
  const p=Project.create();p.tempos=[{beat:2,bpm:60}];
  const timing=Project.clock(p),map=PracticeScore.scale(timing,.5);
  const ref=reference({offset:1});
  close(ReferenceAudio.length(ref,timing),5);
  const a=ReferenceAudio.windowFor(ref,timing,map,5,0,Infinity,5);
  close(a.start,7);close(a.offset,0);close(a.rate,.5);close(a.end,13);
  const b=ReferenceAudio.windowFor(reference({offset:-.25}),timing,map,5,0,3,7);
  close(b.start,7);close(b.offset,1.25);close(b.end,9);
  assert.equal(ReferenceAudio.windowFor(ref,timing,map,5,0,1,5),null);
});
test('Reference-only transport supports playback, mute, seek, A–B loop, pause, stop and natural end',()=>{
  const p=Project.create();p.reference=reference({offset:.1});
  const {s,sources,time,player}=rig(p);
  try{
    s.start();assert.ok(s.running);assert.equal(s.length,0);close(s.playbackEnd,6.2);
    close(sources[0].startAt,.1);close(sources[0].offset,0);
    p.reference.muted=true;player.fade();assert.equal(player.gain.gain.value,0);
    p.reference.muted=false;player.fade();close(player.gain.gain.value,.6);
    time(.5);s.seek(2);close(sources.at(-1).offset,.9);close(sources[0].stopAt,.5);
    s.stop(false);close(s.position,2);assert.equal(player.sources.size,0);
    s.setRange(1,2);s.start();close(sources.at(-1).offset,.4);
    const count=sources.length;time(.95);
    assert.equal(sources.length,count+1);close(sources.at(-1).startAt,1);close(sources.at(-1).offset,.4);
    s.stop();close(s.position,0);s.setRange(null);s.start();time(4.1);
    assert.equal(s.running,false);assert.equal(player.sources.size,0);
  }finally{s.stop();}
});
test('All bundled projects expose playable groups. Named hands take precedence over split pitch.',()=>{
  const rows=require('../songs/index.json');assert.equal(rows.length,Object.keys(require('./catalog-cases.json')).length);
  for(const row of rows){
    const p=Project.parse(require('../songs/'+row.file)),range={start:0,end:1e7},original=JSON.stringify(p);
    const tracks=p.tracks.map((t,i)=>i);
    const all=PracticeScore.group(p,range,{tracks});
    assert.ok(all.groups.length>20 && all.total>=all.groups.length,row.id);
    for(const hand of ['left','right']){
      const set=PracticeScore.group(p,range,{tracks,hand});
      assert.ok(set.total>0,row.id+' '+hand);
      for(const group of set.groups)for(const voices of group.notes.values())for(const {n,t} of voices){
        const assigned=PracticeScore.hand(t);
        assert.equal(assigned||(n.midiNote<60?'left':'right'),hand,row.id);
      }
    }
    assert.equal(JSON.stringify(p),original);
  }
});
test('Wait mode freezes the clock, guide and accompaniment for a chord. Unisons count once and wrong keys never advance.',()=>{
  const p=Project.create();p.reference=reference();
  p.tracks[0].notes=[note(60,0),note(64,.025),note(67,1)];
  p.tracks.push(Project.track('0:0',1,{notes:[note(60,0)]}),Project.track('0:0',2,{notes:[note(45,.3),note(47,2)]}));
  const {s,time,heard,player,sources}=rig(p),old=s.snapshot().data;
  const c=coach(s,{tracks:[0,1]});
  try{
    assert.equal(c.score.total,3);assert.ok(c.waiting);
    time(1);close(s.beat,0);assert.equal(heard.length,0);
    s.noteOn('wrong',61);s.noteOff('wrong');assert.equal(c.wrong,1);assert.ok(c.waiting);
    s.noteOn('a',60);s.noteOff('a');s.noteOn('again',60);s.noteOff('again');
    assert.equal(c.correct,1);assert.ok(c.waiting);
    s.noteOn('b',64);s.noteOff('b');assert.equal(c.waiting,false);assert.ok(sources.length);
    time(1.12);assert.deepEqual(heard.map(m=>m.pitch),[45]);
    time(1.51);assert.equal(c.waiting,true);assert.equal(player.sources.size,0);
    time(3);close(s.beat,1);
    s.noteOn('c',67);s.noteOff('c');assert.equal(c.correct,3);
    time(4.6);assert.equal(s.running,false);assert.equal(c.done,true);assert.equal(c.grade,75);
    assert.deepEqual(c.hardest(),{start:0,end:4});
    assert.equal(s.snapshot().data,old);
  }finally{c.close();s.stop();}
});
test('Timing tolerance accepts early notes inside the window, reports missing notes and closes on edit',()=>{
  const {s,t,time}=rig();t.notes=[note(60,1),note(64,2),note(67,3)];s.commit();
  const c=coach(s,{wait:false,tolerance:100});
  try{
    time(.25);c.input(60);assert.equal(c.wrong,1);
    time(.41);c.input(60);assert.equal(c.correct,1);
    time(1.16);assert.equal(c.missed,1);assert.equal(c.next.beat,3);
    time(1.55);c.input(67);assert.equal(c.correct,2);
    time(2.1);assert.equal(c.done,true);assert.equal(c.grade,50);
    t.notes.push(note(61,7));s.commit();assert.equal(s.practice,null);
  }finally{c.close();s.stop();}
});
test('Successful repeats raise tempo gradually and restore the prior rate and loop without project edits',()=>{
  const {s,t,time,p}=rig();t.notes=[note(60,0)];s.setRange(1,4);
  const old=JSON.stringify(p);
  const c=coach(s,{rate:.75,increment:.1,repeat:true,range:{start:0,end:1}});
  try{
    close(s.map.tempo(0).bpm,90);assert.equal(s.loop,false);
    c.input(60);time(.7);close(c.rate,.85);assert.equal(c.round,2);assert.equal(c.waiting,true);
    c.input(60);time(1.4);close(c.rate,.95);
    c.input(60);time(2.1);close(c.rate,1);
    c.close();assert.equal(s.loop,true);close(s.clock.tempo(0).bpm,120);assert.equal(JSON.stringify(p),old);
  }finally{c.close();s.stop();}
});

test('Clock trims do not retrigger a reference track, and practice excludes external clock',()=>{
  const p=Project.create();p.reference=reference();p.tracks[0].notes=[note(60,1)];
  const {s,time,sources}=rig(p);
  s.externalClock=new (require('../js/midi-clock'))(s);
  try{
    s.start();time(.1);
    for(let step=1;step<=8;step++){s.origin+=.0002;time(.1+step*.05);}
    assert.equal(sources.length,1);
    s.stop();
    const run=coach(s,{rate:.8});
    assert.equal(s.externalClock.configure('follow',{}),false);
    assert.equal(s.externalClock.configure('send',{}),false);
    assert.equal(s.externalClock.mode,'off');
    run.close();
    assert.equal(s.externalClock.configure('follow',{}),true);
    assert.throws(()=>coach(s),/时钟/);
  }finally{s.stop();}
});
