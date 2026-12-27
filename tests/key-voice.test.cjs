'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {P,E,M,prepare,sf,root}=require('./playback-harness.cjs');
const K=require('../js/key-voice'),F=require('../js/sf-mod');
const {smf}=require('./smf-wire.cjs');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const near=(a,b,d=1e-8)=>assert.ok(Math.abs(a-b)<d,a+' != '+b);
const score=(rows,extra=[])=>M.read(smf([rows,...extra]),'Key gestures').project;
const chord=[[0,176,5,64],[0,144,60,90],[0,144,64,90],[88,176,84,60],[96,144,62,110],
  [106,128,60,0],[192,128,62,0],[192,128,64,0]];
const duration=K.time({5:64});
const run=(p,start=0)=>{
  const h=prepare(p,{log:true});h.seek(start);
  return h;
};
const glides=ctx=>ctx.sources.filter(n=>n.detune.events.length);
const ramp=ctx=>glides(ctx).map(n=>n.detune.events.map(e=>e.slice(0,3)));
async function bounce(p,opts={},select){
  const {session,audio,ctx}=prepare(p,{offline:true,log:true});
  const B=vm.runInNewContext(fs.readFileSync(path.join(root,'js/bounce.js'),'utf8')+'\nBounce',{
    Project:P,OfflineAudioContext:class {constructor(){return ctx;}},
    Sampler:class {constructor(){return audio;}},Edits:require('../js/edits'),
    AudioFile:{cancelled(){},async pause(){}},performance
  });
  if(select)select(session);
  ctx.startRendering=async()=>({});
  const plan=B.plan(session,{fx:false,tail:.2,...opts});
  const out=await B.render(plan,plan.jobs[0],()=>{});
  assert.equal(out.silent,0);
  return ctx;
}

test('CC84 changes only the named voice in a chord and transfers key-up without replaying the attack',async()=>{
  const p=score(chord),before=JSON.stringify(p);
  const {session:s,ctx}=run(p);
  assert.equal(ctx.sources.length,2);
  assert.equal(glides(ctx).length,1);
  const env=ramp(ctx)[0];assert.deepEqual(env,[['initial',0,0],['initial',0,.5],['linear',200,.5+duration]]);
  near(ctx.sources[0].until,ctx.sources[1].until);
  ctx.currentTime=.505;s.schedule();
  assert.deepEqual(s.playing.map(e=>e.n.midiNote).sort(),[62,64]);
  assert.equal(ctx.sources.length,2);
  const offline=await bounce(p);
  assert.deepEqual(ramp(offline),ramp(ctx));assert.equal(offline.sources.length,2);
  assert.equal(before,JSON.stringify(p));
});
test('CC84 seek on the junction, halfway through the slide, and after arrival restores one voice and remaining glide',()=>{
  for(const [beat,expected] of [[1,0],[1.125,200*.0625/duration],[1.5,200]]){
    const {session:s,ctx}=run(score(chord),beat);
    assert.equal(ctx.sources.length,2);
    assert.deepEqual(s.playing.map(e=>e.n.midiNote).sort(),[62,64]);
    const steps=ramp(ctx)[0];near(steps[0][1],expected);near(steps[0][2],0);
    assert.equal(steps.length,beat===1.5?1:2);
    assert.ok(glides(ctx)[0].offset>0);
  }
});
test('CC84 in another file track, no switch needed. Adjacent re-strike without a prefix attacks normally',async()=>{
  const p=score([[96,144,62,90],[192,128,62,45],[192,144,63,77],[288,128,63,48]],
    [[[0,176,5,64],[48,176,84,60]]]);
  const ctx=await bounce(p);
  assert.equal(ctx.sources.length,2);assert.equal(glides(ctx).length,1);
  assert.deepEqual(ramp(ctx)[0].map(e=>e[1]),[-200,0]);
});
test('A slide interrupted by another slide continues from its actual pitch. A shorter destination owns release',()=>{
  const p=score([[0,176,5,127],[0,144,60,80],[96,176,84,60],[96,144,72,90],[144,176,84,72],[144,144,65,76],
    [192,128,65,0],[288,128,72,0],[384,128,60,0]]);
  const {ctx}=run(p);
  const points=ramp(ctx)[0],middle=1200*.25/K.time({5:127});
  near(points[2][1],middle);near(points[2][2],.75);near(points[3][1],middle);
  near(points.at(-1)[1],500);
  near(ctx.sources[0].until,run(score(chord)).ctx.sources[0].until);
  assert.equal(run(p,2.1).ctx.sources.length,0);
});
test('Pedal-held sources can move. CC121 between prefix and attack cancels the transfer',async()=>{
  const pedal=[[0,176,5,40],[0,144,60,91],[36,176,64,127],[48,128,60,22],[93,176,84,60]];
  const tail=[[96,144,62,92],[144,176,64,0],[192,128,62,39]];
  const a=await bounce(score([...pedal,...tail]));
  assert.equal(a.sources.length,1);assert.equal(glides(a).length,1);
  const b=await bounce(score([...pedal,[94,176,121,0],...tail]));
  assert.equal(b.sources.length,2);assert.equal(glides(b).length,0);
});
test('CC65 follows the last pitch, CC5 and CC37 set the time. Drums and switched-off notes stay put',async()=>{
  const rows=[[0,176,65,127],[0,176,5,64],[0,176,37,125],[0,144,60,88],[72,128,60,0],[96,144,65,89],
    [164,128,65,0],[185,176,65,0],[192,144,69,90],[288,128,69,0]];
  const a=await bounce(score(rows));assert.equal(glides(a).length,1);
  const steps=ramp(a)[0];near(steps[0][1],-500);near(steps.at(-1)[2],.5+K.time({5:64,37:125}));
  const kit=rows.map(([t,s,k,v])=>[t,s+9,k===60?36:k===69?40:k,v]);
  assert.equal(glides(await bounce(score(kit))).length,0);
});
test('Native 16-bit and paired 14-bit velocities feed SF2 velocity modulation, never discrete zone selection',()=>{
  const high=K.velocity({velocity:64},127),low=K.velocity({velocity:64},0);
  near(F.source(2,F.neutral,60,high),8319/16383);near(F.source(2,F.neutral,60,low),8192/16383);
  const a=K.velocity({velocity:64,midi2:{velocity:33123}});
  near(F.source(2,F.neutral,60,a),33123/65535);
  assert.equal(K.velocity({velocity:63,midi2:{velocity:33123}}),undefined);
  const quiet=K.velocity({velocity:1,midi2:{velocity:0}});
  assert.ok(F.source(2,F.neutral,60,quiet)>0);
  assert.equal(K.melodic({channel:1,patch:'0:0'},{fileVoice:{kit:true}}),false);
  assert.equal(K.melodic({channel:9,patch:'128:0'},{fileVoice:{kit:false}}),true);
  const testLow=lsb=>{
    const p=score([[0,176,88,lsb],[0,144,60,64],[30,176,88,120],[48,128,60,27],[96,144,60,64],[144,128,60,0]]);
    const {session:s,ctx}=run(p);ctx.currentTime=.45;s.schedule();
    const t=p.tracks[0];assert.equal(s.keyParts.get(t.notes[0]).low,lsb);
    assert.equal(s.keyParts.has(t.notes[1]),false);
    assert.equal(ctx.sources[0].buffer,ctx.sources[1].buffer);
    const amp=ctx.sources.map(n=>n.connections[0]);
    const out=[];
    for(let node of amp){
      while(node&&!node.pan)node=node.connections?.[0];
      out.push(node.connections[0].gain.events);
    }
    return out;
  };
  const weak=testLow(0),strong=testLow(127);
  assert.notDeepEqual(weak[0],strong[0]);assert.deepEqual(weak[1],strong[1]);
});
test('Live CC84 legato transfers the sampler voice; the old key-up remains an independent physical release',()=>{
  const p=score(chord),t=p.tracks[0],{session:s,ctx}=prepare(p,{log:true});
  s.control(t,{type:'cc',number:5,value:64});s.noteOn('a',60,90,t);
  ctx.currentTime=.5;s.control(t,{type:'cc',number:84,value:60});s.noteOn('b',62,110,t);
  assert.equal(ctx.sources.length,1);assert.equal(s.controls.get(t).cc[84],undefined);
  s.noteOff('a');assert.equal(ctx.sources[0].until,undefined);
  near(ramp(ctx)[0].at(-1)[1],200);
  ctx.currentTime+=duration/2;s.control(t,{type:'cc',number:84,value:62});s.noteOn('c',64,100,t);
  near(ramp(ctx)[0].at(-2)[1],100);near(ramp(ctx)[0].at(-1)[1],400);
  s.noteOff('b');assert.equal(ctx.sources[0].until,undefined);
  s.noteOff('c');assert.ok(ctx.sources[0].until>ctx.currentTime);
});
test('A selection without the legato source plays the destination from the correct pitch',async()=>{
  const p=score(chord);
  const out=await bounce(p,{scope:'selection'},s=>s.selected.add(p.tracks[0].notes.find(n=>n.midiNote===62)));
  assert.equal(out.sources.length,1);assert.deepEqual(ramp(out)[0].map(e=>e[1]),[-200,0]);
});

test('Both note views follow the same interrupted glide and tempo map, without bending bystanders or modifying MIDI',()=>{
  const Ink=require('../js/note-ink');
  const p=score(chord);
  p.tempos=[{beat:0,bpm:120},{beat:1.125,bpm:75}];
  const {session:s}=prepare(p),t=s.p.tracks[0],lane=s.automation.lanes.get(t);
  const n=key=>t.notes.find(x=>x.midiNote===key);
  assert.equal(Ink.read(lane,n(64)).bent,false);
  const row=Ink.read(lane,n(62)),last=row.points.at(-1);
  near(row.points[0].bend,-2);near(last.bend,0);
  near(s.timing.seconds(last.beat)-s.timing.seconds(1),duration);
  assert.equal(Ink.read(lane,n(62)),row);
  assert.equal(lane.at(1).bend,0);
});
test('CC84 obeys file ports and source muting. A new loop iteration sounds the key again',()=>{
  const p=score(chord),t=p.tracks[0],n=t.notes.find(n=>n.midiNote===60);
  n.muted=true;
  const h=run(p);
  h.ctx.currentTime=.5;h.session.schedule();
  assert.equal(h.ctx.sources.length,2);
  assert.equal(glides(h.ctx)[0].at,.5);
  n.muted=false;
  const {session:s,ctx}=run(p);
  s.resetPass(1,0);s.trigger(n,t,3,0);
  assert.equal(glides(ctx).length,2);
  const alt=P.track('0:0',1,{channel:0,midiPort:9,notes:[n]});
  t.notes=t.notes.filter(x=>x!==n);p.tracks.push(alt);
  const {session:v}=prepare(p);
  assert.ok(!v.keyParts.get(n));
  assert.equal(v.keyParts.get(t.notes.find(n=>n.midiNote===62)).from,60);
});
test('High-resolution velocity is consumed once on live release, zero LSB is significant',()=>{
  const {session:s}=prepare(score(chord)),t=s.current,seen=[];
  s.audio.play=(...args)=>{seen.push(args[7]?.velocity);return ()=>{};};
  const low=value=>s.control(t,{type:'cc',number:88,value});
  low(0);s.noteOn('1',60,72);low(127);s.noteOff('1',69);s.noteOn('2',64,74);s.noteOff('2');
  low(113);s.noteOn('3',67,74);s.noteOff('3');s.noteOn('4',71,74);
  assert.deepEqual(seen,[{value:9216,max:16383},undefined,{value:9585,max:16383},undefined]);
});

test('Live trace advances through the same curve, accepts wheel movement and resumes after switching views',()=>{
  const Ink=require('../js/note-ink'),st=E.state(),row=Ink.series();
  const slide={at:2,time:.25,cents:-400};
  Ink.observe(row,st,65,2,6);
  const first=Ink.live(row,slide);assert.equal(first.points[0].bend,-4);
  assert.equal(first.points.at(-1).bend,0);assert.equal(first,Ink.live(row,slide));
  st.bend=4096;Ink.observe(row,st,65,2.125,6);
  const changed=Ink.live(row,slide);assert.notEqual(first,changed);
  near(changed.points.find(p=>p.beat===2.125).bend,-1);
  near(changed.points.at(-1).bend,1);
  const resumed=Ink.series();
  Ink.observe(resumed,st,65,2.125,6);
  near(Ink.live(resumed,slide).points[0].bend,-1);
  const later=Ink.series();
  Ink.observe(later,st,65,2.625,6);
  assert.equal(Ink.live(later,slide),later);
});
test('Live CC84 ownership changes end the old visual key but keep physical note-off data',()=>{
  const {session:s,ctx}=prepare(score(chord),{log:true}),t=s.current,trace=[];
  s.traceVoice=(kind,k,time)=>trace.push([kind,k.pitch,time]);
  s.control(t,{type:'cc',number:5,value:64});s.noteOn('a',60,60,t);
  ctx.currentTime=.2;s.control(t,{type:'cc',number:84,value:60});s.noteOn('b',67,90,t);
  assert.deepEqual(trace,[['on',60,0],['off',60,.2],['on',67,.2]]);
  assert.equal(s.live.get('a').linked,true);
  assert.equal(s.live.get('b').glide.cents,-700);
  ctx.currentTime+=duration/2;s.control(t,{type:'cc',number:84,value:67});s.noteOn('c',72,90,t);
  near(s.live.get('c').glide.cents,-850);
  s.allOff();assert.ok(!s.live.size);
});
