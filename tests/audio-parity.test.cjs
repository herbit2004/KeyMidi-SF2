'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {P,E,M,prepare,note,cc,root}=require('./playback-harness.cjs');
const X=require('../js/expression'),Ink=require('../js/note-ink');
const bend=(beat,value)=>({type:'bend',beat,value}),pressure=(beat,value)=>({type:'pressure',beat,value});
const near=(x,y,epsilon=.01)=>assert.ok(Math.abs(x-y)<epsilon,x+' != '+y);
const pitch=st=>st.bend*st.range/8192+(st.coarse||0)+((st.fine||0)+(st.zoneCents||0)+(st.noteCents||0))/100;
const stateAt=(lane,n,beat,seek=false)=>{
  const {initial,changes}=lane.expression(seek?beat:n.startTime,n.endTime,b=>b,n);
  for(const e of changes)if((seek?beat:n.startTime)+e.offset<=beat+1e-9)E.apply(initial,e.event);
  return initial;
};
const voices=p=>p.tracks.flatMap(t=>t.notes.map(n=>({t,n}))).sort((a,b)=>a.n.midiNote-b.n.midiNote);
function score(manager=0,format=1){
  const p=P.create();p.bpm=120;
  const first=manager?14:1,second=manager?13:2;
  p.tracks=[
    P.track('0:0',0,{channel:manager,events:[...X.configuration(0,2),...E.rangeEvents(0,2),
      bend(.5,4096),cc(.75,11,40),pressure(.75,12),cc(.75,74,43)]}),
    P.track('0:0',1,{channel:first,events:[...E.rangeEvents(0,48),bend(.25,1024),cc(.625,11,120),
      pressure(.625,80),cc(.625,74,86)],notes:[note(60,0,2)]}),
    P.track('0:0',2,{channel:second,events:[...E.rangeEvents(0,48),bend(.25,-1024)],notes:[note(65,0,2)]})
  ];
  return M.read(M.write(p,format).buffer).project;
}
for(const format of [0,1])for(const manager of [0,15]){
  test('SMF '+format+' · '+(manager?'upper':'lower')+' manager bend, independent members, seek, note ink, JSON and re-export',()=>{
    const p=score(manager,format),q=P.parse(JSON.parse(JSON.stringify(p)));
    const snapshot=JSON.stringify(q);
    for(const [i,doc] of [p,q,M.read(M.write(q,format).buffer).project].entries()){
      const {lanes}=E.compile(doc),rows=voices(doc);
      assert.equal(rows.length,2);
      for(const [k,{t,n}] of rows.entries()){
        assert.ok(n.expression);
        if(i<2)assert.equal(t.mpe.manager,manager);
        const lane=lanes.get(t),current=stateAt(lane,n,1),located=stateAt(lane,n,1,true);
        near(pitch(stateAt(lane,n,.375)),k?-6:6);
        near(pitch(current),k?-5:7);
        near(pitch(located),pitch(current),1e-8);
        near(current.cc[11],40,.6);near(current.pressure,12,.6);near(current.cc[74],43,.6);
        assert.deepEqual(located.cc,current.cc);assert.equal(located.pressure,current.pressure);
        near(Ink.read(lane,n).points.at(-1).bend,k?-5:7);
      }
    }
    assert.equal(JSON.stringify(q),snapshot);
  });
}
// Hand-packed SMF 0. All deltas here are below 128 ticks at 96 PPQ.
function file(...messages){
  const data=[...messages.flat(),0,255,47,0];
  return M.read(Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,
    data.length>>8,data.length&255,...data]).buffer);
}
const zone=(ch,count,delta=0)=>[delta,176|ch,101,0,0,176|ch,100,6,0,176|ch,6,count];
const key=(ch,k,dt=0)=>[dt,144|ch,k,88],up=(ch,k,dt=0)=>[dt,128|ch,k,0];
test('Two RPN 6 configurations at one tick · later zone wins the overlap without reviving stolen channels',()=>{
  for(const last of [15,0]){
    const lower=zone(0,7),upper=zone(15,11);
    const {project:p}=file(last?lower:upper,last?upper:lower,
      [0,224,0,96],[0,239,0,32],key(2,60),key(6,61),key(14,62),
      up(2,60,48),up(6,61),up(14,62),zone(last,0,24),key(5,63),up(5,63,48));
    const rows=voices(p),lanes=E.compile(p).lanes;
    assert.deepEqual(rows.map(({t})=>t.mpe?.manager),[0,last,15,undefined]);
    for(const [i,{t,n}] of rows.slice(0,3).entries())
      near(pitch(stateAt(lanes.get(t),n,0)),[1,last?-1:1,-1][i]);
    assert.equal(rows[3].n.expression,undefined);
  }
});
test('Channel inside and outside an MPE zone, including a pre-setup attack at the same tick · raw channel retained',()=>{
  const {project:p,warnings}=file(key(1,62),zone(0,1),[0,225,0,88],up(1,62,24),
    key(1,63,24),up(1,63,24),zone(0,0),key(1,64),up(1,64,24));
  const rows=voices(p);
  assert.ok(warnings.some(w=>/分区内外|changes MPE zones/.test(w)));
  assert.ok(rows.every(({n,t})=>!n.expression&&!t.mpe&&t.events.some(e=>e.type==='bend')));
});
test('Cross-channel ties · pressure, brightness, program and pedal respect the intended side of the attack',()=>{
  const {project:p}=file(zone(0,1),[0,192,40],[0,177,74,40],[0,208,5],key(1,60),
    [0,192,48],[0,176,74,55],[0,209,84],[24,209,28],[0,208,40],
    [24,208,30],[0,209,94],up(1,60,24),[0,176,64,127],key(1,65,12),up(1,65,12),[24,176,64,0]);
  const [a,b]=voices(p),lane=E.compile(p).lanes.get(a.t);
  const expr=lane.expression(0,a.n.endTime,x=>x,a.n);
  assert.equal(expr.initial.program,40);
  near(expr.initial.cc[74],40,.6);near(expr.initial.pressure,5,.6);
  assert.deepEqual(expr.changes.filter(c=>!c.offset).map(c=>c.event.type),['program','cc','pressure']);
  assert.equal(a.n.tail||0,0);near(b.n.tail,.25);
  for(const [beat,expected] of [[0,84],[.25,40],[.5,94]]){
    const continuous=stateAt(lane,a.n,beat),located=stateAt(lane,a.n,beat,true);
    near(continuous.pressure,expected,.6);near(located.pressure,expected,.6);
    near(located.cc[74],55,.6);
    if(beat>0)assert.equal(located.program,40);
  }
  assert.equal(stateAt(lane,b.n,b.n.startTime).program,48);
});
test('Member reuse while sustained · keep old expression and new attack separate, global wheel still moves both',()=>{
  const {project:p}=file(zone(0,1),[0,225,0,72],[0,177,74,45],key(1,60),
    [12,176,64,127],up(1,60,12),[0,225,0,56],[0,177,74,108],key(1,64),
    [24,224,0,96],up(1,64,24),[24,176,64,0]);
  const rows=voices(p),lane=E.compile(p).lanes.get(rows[0].t);
  for(const [i,{n}] of rows.entries()){
    near(n.endTime,1);
    for(const seek of [true,false]){
      const st=stateAt(lane,n,.625,seek);
      near(pitch(st),i?-5:7);near(st.cc[74],i?108:45,.6);
    }
  }
});
test('RPN 0 mid-note retunes a held member and manager independently, including opposite wheel directions',()=>{
  const {project:p}=file(zone(0,1),[0,224,0,96],[0,225,0,56],key(1,60),
    [24,177,101,0,0,177,100,0,0,177,6,24],
    [24,176,101,0,0,176,100,0,0,176,6,12],up(1,60,48));
  const [{t,n}]=voices(p),lane=E.compile(p).lanes.get(t);
  for(const [beat,expected] of [[0,-5],[.25,-2],[.5,3]]){
    near(pitch(stateAt(lane,n,beat)),expected);
    near(pitch(stateAt(lane,n,beat,true)),expected);
  }
});
test('Editor preview, key attack and same-beat member changes use the same pitch but do not send hardware MIDI',()=>{
  const {project:p}=file(zone(0,1),[0,224,0,96],[0,225,0,72],key(1,60),[0,225,0,56],up(1,60,96));
  const [{t,n}]=voices(p),{session,ctx,seek}=prepare(p,{log:true});
  let sent=0;session.output={noteOn(){sent++;}};
  session.preview(t,n,.1,0);assert.equal(sent,0);session.output=null;
  const preview=ctx.sources[0].playbackRate.events;
  assert.equal(preview.length,2);
  near(12*Math.log2(preview[1][1]/preview[0][1]),-12);
  seek(0);assert.deepEqual(ctx.sources.at(-1).playbackRate.events,preview);
});

// Real Bounce planner + renderer; the only replacement is the harness clock.
// These tests compare source and AudioParam schedules, not physical speaker PCM.
async function bounce(p){
  const {session,audio,ctx}=prepare(p,{offline:true,log:true});
  const B=vm.runInNewContext(fs.readFileSync(path.join(root,'js/bounce.js'),'utf8')+'\nBounce',{
    Project:P,OfflineAudioContext:class {constructor(){return ctx;}},
    Sampler:class {constructor(){return audio;}},
    AudioFile:{cancelled(){},async pause(){}},performance
  });
  ctx.startRendering=async()=>({});
  const plan=B.plan(session,{fx:false,tail:.2});
  const out=await B.render(plan,plan.jobs[0],()=>{});
  assert.equal(out.silent,0);
  return ctx;
}
function schedule(ctx){
  return ctx.sources.map(n=>[n.at,n.offset,n.until,n.playbackRate.events]);
}
function chord(held){
  const p=P.create();p.bpm=120;
  const t=p.tracks[0];t.patch='0:48';t.tone={release:18};
  for(let k=0;k<2;k++)for(let i=0;i<16;i++)t.notes.push(note(48+i,k*.16,held?1:k*.16+.04));
  return p;
}
for(const held of [false,true]){
  test('TimGM · 80+80 layers 80 ms apart · Session against Bounce · '+(held?'handoff at saturation':'gap between chords'),async()=>{
    const p=chord(held),offline=await bounce(p),{ctx,seek,audio}=prepare(p,{log:true});
    seek(0);
    assert.deepEqual(schedule(ctx),schedule(offline));
    const first=ctx.sources.filter(n=>n.at===0);
    assert.equal(first.length,80);assert.equal(ctx.sources.length,160);
    if(held){
      assert.equal(first.filter(n=>n.until<.1).length,16);
      assert.ok(first.every(n=>n.until>=.092-1e-8));
    }else for(const n of first)near(n.until,.038,1e-8);
    // Stop in the lookahead window: both retiring layers and every pending
    // attack must still be silenced, even before 'ended' callbacks run.
    ctx.currentTime=.01;audio.silence(true);
    assert.equal(audio.voices.size,0);
    assert.ok(ctx.sources.every(n=>n.until<=.022+1e-8));
  });
}
test('Real Sampler with TimGM · per-layer playback rates match WAV jobs and repeated loop chases',async()=>{
  const p=score(),offline=await bounce(p),live=prepare(p,{log:true});
  live.seek(0);
  assert.equal(live.ctx.sources.length,2);
  assert.deepEqual(schedule(live.ctx),schedule(offline));
  const base=live.ctx.sources.map(n=>n.playbackRate.events[0][1]);
  for(const [i,n] of live.ctx.sources.entries())
    near(12*Math.log2(n.playbackRate.events.at(-1)[1]/base[i]),i?-5:7);
  p.range={start:1,end:1.5};
  const {session,ctx,seek}=prepare(p,{log:true});session.loop=true;seek(1);
  for(let i=1;i<=24;i++){ctx.currentTime=i*.02;ctx.flush();session.schedule();}
  assert.equal(ctx.sources.length,6);
  for(const [i,n] of ctx.sources.entries()){
    near(n.at,Math.floor(i/2)*.25,1e-8);
    near(12*Math.log2(n.playbackRate.events[0][1]/base[i%2]),i%2?-5:7);
  }
});
test('Per-note CC seek respects 14-bit fine writes and CC121, without losing persistent volume',()=>{
  const n={...note(63,0,2),expression:{range:12,points:[
    {type:'cc',number:11,at:0,value:X.up(60)},{type:'cc',number:7,at:0,value:X.up(41)},
    {type:'pressure',at:.125,value:X.up(110)}]}};
  const lane=E.lane([cc(.25,43,19),cc(.5,39,111),cc(1,121,0)]);
  for(const beat of [.25,.5,1,1.5]){
    const continuous=stateAt(lane,n,beat),located=stateAt(lane,n,beat,true);
    assert.deepEqual(located.cc,continuous.cc);assert.equal(located.pressure,continuous.pressure);
    if(beat>=1){assert.equal(located.cc[11],undefined);assert.equal(located.cc[39],111);}
  }
});
