'use strict';
// Verify AudioParam targets with the Node clock. No output, audio device,
// browser or hardware MIDI is used.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {P,E,M,prepare,note,cc,root,SF2,count,sf}=require('./playback-harness.cjs');
const {nativeFixture}=require('./sfNative');
const {smf}=require('./smf-wire.cjs');
const near=(a,b,d=1e-8)=>assert.ok(Math.abs(a-b)<d,a+' != '+b);
const project=(events=[],end=.1,program='0:102')=>{
  const p=P.create(),t=p.tracks[0];p.bpm=120;t.patch=program;t.channel=3;
  t.notes=[note(60,0,end)];t.events=events;
  return p;
};
const zone=(release=-1200,mode=1,extra={})=>({id:0,gen:[[38,release],[54,mode]],...extra});
const bank=(...zones)=>new SF2(nativeFixture({zones:zones.length?zones:[zone()]}));
const pans=ctx=>ctx.nodes.filter(n=>n.kind==='stereo'&&n.pan.events.length).map(n=>n.pan.events);
const targets=rows=>rows.filter(x=>x[0]==='target').map(x=>x[1]);
const panTarget=n=>(n-64)/64;
function step(h,seconds,dt=.025){
  const {session,ctx}=h;
  for(let k=1;k*dt<=seconds+1e-9;k++){
    ctx.currentTime=k*dt;ctx.flush();session.schedule();
  }
}
async function bounce(h,scope='all',tail=2){
  const {session,audio,ctx}=h;
  const B=vm.runInNewContext(fs.readFileSync(path.join(root,'js/bounce.js'),'utf8')+'\nBounce',{
    Project:P,OfflineAudioContext:class {constructor(){return ctx;}},
    Sampler:class {constructor(){return audio;}},
    AudioFile:{cancelled(){},async pause(){}},performance
  });
  ctx.startRendering=async()=>({});
  const plan=B.plan(session,{fx:false,tail,scope});
  const out=await B.render(plan,plan.jobs[0],()=>{});
  assert.equal(out.silent,0);
}
test('Natural release · TimGM Echo Drops voices follow CC10 for their own envelope lengths, Session and Bounce agree',async()=>{
  const p=project([cc(0,10,64),cc(.1,10,90),cc(.2,10,40),cc(1,10,41),cc(2.75,10,88),cc(9,10,62)]);
  const live=prepare(p,{log:true}),offline=prepare(p,{log:true,offline:true});
  const snap=JSON.stringify(p);
  live.seek(0);step(live,4.25);
  await bounce(offline);
  const layers=pans(live.ctx);
  assert.equal(layers.length,2);
  assert.deepEqual(layers,pans(offline.ctx));
  assert.deepEqual(targets(layers[0]),[90,40,41,88].map(panTarget));
  assert.deepEqual(targets(layers[1]),[90,40].map(panTarget));
  near(layers[0][1][2],.05);
  assert.equal(JSON.stringify(p),snap);
});
test('Release window · use effective SF2 release after velocity/controller modulation and track override',()=>{
  const mixed=bank(zone(-4800,1,{mod:[[128+74,38,3600]]}),zone(-4800));
  for(const override of [0,140]){
    const p=project([cc(0,74,127),cc(.2,10,0),cc(.3,10,1),cc(.4,10,2),cc(1.1,10,3)],.1,'0:0');
    if(override)p.tracks[0].tone={release:override};
    const h=prepare(p,{bank:mixed,log:true});h.seek(0);step(h,.6);
    const [a,b]=pans(h.ctx);
    assert.deepEqual(targets(a),(override?[0,1]:[0,1,2]).map(panTarget));
    assert.deepEqual(targets(b),(override?[0,1]:[0]).map(panTarget));
  }
});
test('One-shot · ignore controllers after the sample has run out, even with a long release generator',()=>{
  const hit=bank(zone(1200,0));
  for(const length of [.02,.2]){
    const p=project([cc(.06,10,100),cc(.2,10,40),cc(.4,10,120)],length,'0:0');
    const h=prepare(p,{bank:hit,log:true});
    h.seek(0);step(h,.3);
    const [a]=pans(h.ctx);near(h.ctx.sources[0].buffer.duration,.06);
    assert.deepEqual(targets(a),[panTarget(100)]);
  }
});
test('Range · no effects from CC120, CC10 or CC121 at or beyond B, including the next pass',async()=>{
  const p=project([cc(.3,10,110),cc(.5,10,0),cc(.5,120,0),cc(.6,121,0)]);
  p.range={start:0,end:.5};
  const h=prepare(p,{log:true}),off=prepare(p,{log:true,offline:true});
  h.session.loop=true;h.seek(0);step(h,.76);await bounce(off,'range');
  const first=pans(h.ctx).slice(0,2);
  assert.deepEqual(first,pans(off.ctx));
  for(const a of pans(h.ctx))assert.deepEqual(targets(a).slice(0,1),a[0][2]+.15<=h.ctx.currentTime+.11?[panTarget(110)]:[]);
  assert.ok(pans(h.ctx).every(a=>a.length<=2));
  for(const ctx of [off.ctx,h.ctx]){
    assert.ok(!ctx.nodes.some(n=>n.kind==='gain'&&n.gain.events.some(e=>e[3]===.0015)));
  }
});
test('Late channel reset and hard mute · CC121 resets expression and detune, CC120 stops all further release writes',async()=>{
  const p=project([cc(0,11,20),{type:'bend',beat:0,value:4096},
    cc(.2,121,0),cc(.3,10,80),cc(.4,120,0),cc(.4,10,32),cc(.5,10,83)]);
  const h=prepare(p,{log:true}),off=prepare(p,{log:true,offline:true});
  h.seek(0);
  const old=[...h.audio.voices].map(v=>v.expression.output.gain.events);
  step(h,.25);await bounce(off);
  for(const voice of old){
    assert.equal(voice.length,2);near(voice[1][2],.1);
    assert.ok(voice[1][1]>voice[0][1]);
  }
  for(const ctx of [h.ctx,off.ctx]){
    assert.ok(ctx.nodes.some(n=>n.kind==='gain'&&n.gain.events.some(e=>e[2]===.2&&e[3]===.0015)));
    for(const src of ctx.sources){
      const rates=src.playbackRate.events;
      near(rates[0][1]/rates[1][1],2**(1/12));near(rates[1][2],.1);
    }
    for(const a of pans(ctx))assert.deepEqual(targets(a),[panTarget(80)]);
  }
});
test('Late timer · one sparse chase per key, no replay of missed frames and no advance after a manual stop',()=>{
  const events=Array.from({length:4096},(_,i)=>cc(.101+i*.0005,10,10+i%112));
  const p=project(events,.1,'0:48'),h=prepare(p,{log:true});
  count.evaluations=0;h.seek(0);
  const n=h.audio.voices.size;
  assert.ok(n>=4);assert.ok(count.evaluations<=n*242);
  for(const a of pans(h.ctx))assert.ok(a.every(e=>e[2]<=.11));
  const before=count.evaluations;h.session.schedule();assert.equal(count.evaluations,before);
  h.ctx.currentTime=.655;count.evaluations=0;h.session.schedule();
  assert.ok(count.evaluations>0&&count.evaluations<=n*443);
  for(const a of pans(h.ctx)){
    assert.ok(a.every(e=>e[2]<=.11||e[2]>=.655));
    near(a.find(e=>e[2]>=.655)[2],.655);
  }
  h.session.stop();assert.equal(h.audio.voices.size,0);
  const params=h.ctx.params;
  h.audio.advanceAutomation(.7,1);
  assert.equal(h.ctx.params,params);
});


test('Locate · after a pedal seek follow the release at practice speed, without resurrecting lifted keys',()=>{
  const p=project([cc(0,64,127),cc(.3,10,90),cc(.8,64,0),cc(.95,10,23),cc(2,10,62)],.2);
  p.tempos=[{beat:.85,bpm:86}];
  const h=prepare(p,{log:true}),s=h.session;
  s.setPracticeRate(.75);h.seek(.6);
  const [first]=pans(h.ctx);
  assert.equal(first[0][1],panTarget(90));
  step(h,.45);
  near(first[1][2],s.map.seconds(.95)-s.map.seconds(.6));
  assert.equal(first[1][1],panTarget(23));
  const size=pans(h.ctx).length;
  h.seek(1.1);
  assert.equal(pans(h.ctx).length,size);
  assert.equal(h.audio.voices.size,0);
});
test('Program, loop and channel boundaries · a held preset does not change, another port cannot control it',()=>{
  const p=project([{beat:.12,type:'program',value:40},cc(.2,10,7)]);
  const t=p.tracks[0];t.midiSource=1;t.midiPort=4;
  const other=P.track('0:0',1,{midiSource:2,channel:3,midiPort:5,events:[cc(.21,10,98)]});
  p.tracks.push(other);
  const h=prepare(p,{log:true});
  h.seek(0);
  for(const a of pans(h.ctx))assert.deepEqual(targets(a),[panTarget(7)]);
  assert.ok([...h.audio.voices].every(v=>v.preset===sf.index.get('0:102')));
});
test('Interrupted tails · switching receiver, bank or context stops the old release cursor',()=>{
  for(const change of ['midiPort','channel','midiDevice','fontId','context']){
    const p=project([cc(.25,10,30),cc(.35,10,60),cc(2,10,70)]),t=p.tracks[0];
    const h=prepare(p,{log:true});
    h.seek(0);
    if(change==='context')h.audio.ctx={...h.ctx};else t[change]=change==='fontId'||change==='midiDevice'?'changed':7;
    h.audio.advanceAutomation(.105,.27);
    for(const a of pans(h.ctx))assert.deepEqual(targets(a),[],change);
  }
});
test('File routing · GM reset and XG part role changes close the previous release context',()=>{
  for(const data of [[126,127,9,1,247],[67,16,76,8,3,7,1,247]]){
    const p=M.read(smf([[[0,195,102],[0,147,60,80],[12,131,60,44],
      [14,179,10,13],[16,240,data.length,...data],[17,179,10,22],[18,179,120,0]]])).project;
    const h=prepare(p,{log:true});h.seek(0);
    for(const a of pans(h.ctx))assert.deepEqual(targets(a),[panTarget(13)]);
    assert.ok(!h.ctx.nodes.some(n=>n.kind==='gain'&&n.gain.events.some(e=>e[3]===.0015)));
  }
});
test('Member reuse and per-note curves · no post-release bleed into MPE or MIDI 2.0 voices',()=>{
  for(const kind of ['mpe','note','attribute']){
    const p=project([cc(.2,10,124)]),t=p.tracks[0],n=t.notes[0];
    if(kind==='mpe')t.mpe={manager:0};
    if(kind==='note')n.expression={range:12,points:[{type:'bend',at:0,value:0x80000000}]};
    if(kind==='attribute')n.midi2={attributeType:3,attribute:60*512+128};
    const h=prepare(p,{log:true});h.seek(0);
    for(const a of pans(h.ctx))assert.deepEqual(targets(a),[],kind);
  }
});
test('Offline SF2 mode 3 · release bend targets the replacement source, keeping its original exit rate',async()=>{
  const p=project([{type:'bend',beat:.22,value:4096},cc(.23,10,5)],.2,'0:0');
  const h=prepare(p,{offline:true,log:true,bank:bank(zone(-1200,3))});
  await bounce(h);
  assert.equal(h.ctx.sources.length,2);
  const [held,tail]=h.ctx.sources;
  near(held.until,.1);near(tail.at,.1);
  assert.equal(held.playbackRate.events.length,1);
  assert.equal(tail.playbackRate.events.length,1);
  near(tail.playbackRate.events[0][2],.11);
  near(tail.playbackRate.events[0][1]/tail.playbackRate.value,2**(1/12));
  assert.deepEqual(targets(pans(h.ctx)[0]),[panTarget(5)]);
});
test('Low-cost tails · one shared release scan for five layers, ignore unrelated controls, retain custom SF2 mappings',()=>{
  const events=Array.from({length:4096},(_,i)=>cc(.2+i*.00002,20,64+i%2));
  const p=project(events,.1,'0:48');
  const h=prepare(p,{log:true});
  const lane=h.session.playbackLanes.get(p.tracks[0]),release=lane.release;
  let scans=0,visits=0;
  lane.release=(...args)=>{
    const plan=release(...args),follow=plan.follow;
    plan.follow=(duration,update)=>{
      scans++;return follow(duration,(...values)=>{visits++;update(...values);});
    };
    return plan;
  };
  count.evaluations=0;
  h.seek(0);step(h,.15);
  assert.equal(scans,1);assert.equal(visits,4096);
  assert.equal(h.ctx.sources.length,5);
  assert.equal(count.evaluations,5);
  const custom=bank(zone(-1200,1,{mod:[[128+20,17,500]]}));
  const use=prepare(project([cc(.2,20,127)],.1,'0:0'),{log:true,bank:custom});
  use.seek(0);assert.deepEqual(targets(pans(use.ctx)[0]),[1]);
});
test('Shared matrices · fixed velocities and custom modulator overrides must keep their own targets',()=>{
  const fixed=zone(-1200,1,{gen:[[47,42],[38,-1200],[54,1]]});
  const custom=zone(-1200,1,{mod:[[128+7,48,100]]});
  const b=bank(zone(),zone(),fixed,custom);
  const h=prepare(project([cc(.15,7,70)],.1,'0:0'),{log:true,bank:b});
  count.evaluations=0;h.seek(0);
  const gains=[...h.audio.voices].map(v=>v.expression.output.gain.events.at(-1)[1]);
  assert.equal(gains.length,4);near(gains[0],gains[1]);
  assert.ok(gains[0]>gains[2]&&gains[0]>gains[3]);
  assert.equal(count.evaluations,4+3,'four attacks and three distinct release matrices');
});
test('Repeated CC · preserve MSB/LSB resets, skip only genuinely redundant updates',()=>{
  const events=[cc(.11,7,46),cc(.12,39,121),cc(.13,7,46),cc(.14,7,46),cc(.15,7,46)];
  const h=prepare(project(events,.1,'0:0'),{log:true,bank:bank()});
  count.evaluations=0;h.seek(0);
  const values=targets([...h.audio.voices][0].expression.output.gain.events);
  assert.equal(values.length,3);near(values[0],values[2]);assert.notEqual(values[0],values[1]);
  assert.equal(count.evaluations,4);
});
test('Exclusive group retires an older layer before its future tail controls',()=>{
  const p=project([cc(.42,10,127),cc(.56,10,17)],.1,'0:0');
  p.tracks[0].notes.push(note(60,.4,.5));
  const kit=bank(zone(-1200,1,{gen:[[38,-1200],[54,1],[57,3]]}));
  const h=prepare(p,{log:true,bank:kit});
  h.seek(0);step(h,.32);
  const [first,second]=pans(h.ctx);
  assert.deepEqual(targets(first),[]);
  assert.deepEqual(targets(second),[panTarget(127),panTarget(17)]);
});

test('Late wake-up past B · never chase the previous lap’s deferred messages into a new pass',()=>{
  const p=project([cc(.42,10,108),cc(.5,10,6),cc(.52,121,0)]);
  p.range={start:0,end:.5};
  const h=prepare(p,{log:true});
  h.session.loop=true;h.seek(0);
  const first=pans(h.ctx);
  assert.ok(first.every(a=>!targets(a).length));
  h.ctx.currentTime=.29;h.session.schedule();
  assert.ok(first.every(a=>!targets(a).length),'older tails must retain their last audible position');
  h.ctx.currentTime=.37;h.session.schedule();
  const second=pans(h.ctx).slice(2,4);
  assert.equal(second.length,2);
  for(const a of second){
    assert.deepEqual(targets(a),[panTarget(108)]);near(a[1][2],.46);
  }
});
test('Loop · CC120 cuts a release inside each lap, CC121 resets live tail levels before that mute',()=>{
  const p=project([cc(.9,11,25),cc(1.2,121,0),cc(1.32,10,83),cc(1.4,120,0),cc(1.45,10,19)],1.1);
  p.tracks[0].notes[0].startTime=1.01;
  p.range={start:1,end:1.5};
  const h=prepare(p,{log:true});h.session.loop=true;h.seek(1);
  step(h,.61);
  const layers=pans(h.ctx).slice(0,6);
  assert.equal(layers.length,6);
  for(const [i,a] of layers.entries()){
    assert.deepEqual(targets(a),[panTarget(83)]);
    near(a[1][2],Math.floor(i/2)*.25+.16);
  }
  const cuts=h.ctx.nodes.flatMap(n=>n.kind==='gain'?n.gain.events.filter(e=>e[3]===.0015):[]);
  for(let i=0;i<3;i++)assert.equal(cuts.filter(e=>Math.abs(e[2]-(.2+.25*i))<1e-8).length,2);
});

// Optional, authorized local QA corpus. No notes or music files are bundled.
// Read CC10 independently from the input SMF and compare the actual engine's
// long-loop layer in both renderers. No reported values identify a melody.
if(process.env.KEYMIDI_RELEASE_SAMPLE)test('Korp · actual 32 key releases and 376 post-release CC10 changes',async()=>{
  const bytes=Uint8Array.from(fs.readFileSync(process.env.KEYMIDI_RELEASE_SAMPLE));
  const rows=require('./smf-wire.cjs').scan(bytes),tempos=rows.filter(e=>e.meta===81);
  assert.equal(tempos.length,1);assert.equal(tempos[0].tick,0);
  const tick=tempos[0].data.reduce((n,v)=>n*256+v,0)/1e6/(bytes[12]*256+bytes[13]);
  const keys=[],pan=[],down=new Map();
  for(const e of rows){
    const [k,v]=e.data;
    if(e.status===179&&k===10)pan.push({tick:e.tick,value:panTarget(v)});
    if(e.status===147&&v){
      if(!down.has(k))down.set(k,[]);
      const item={start:e.tick};down.get(k).push(item);keys.push(item);
    }else if(e.status===131||e.status===147)down.get(k).shift().end=e.tick;
  }
  assert.equal(keys.length,384);assert.ok(keys.every(k=>k.end>=k.start));
  const tau=Math.max(...sf.index.get('0:102').regions.map(r=>2**(r.release/1200)))/8;
  const checks=[];
  for(const item of keys){
    const old=pan.findLast(e=>e.tick<item.end)?.value??0;
    for(const e of pan){
      if(e.tick<=item.end||(e.tick-item.end)*tick>tau||Math.abs(old-e.value)<=.5)continue;
      if(keys.some(k=>k.start<=e.tick&&k.end>e.tick))continue;
      checks.push({item,e});
    }
  }
  assert.equal(new Set(checks.map(x=>x.item)).size,32);
  assert.equal(new Set(checks.map(x=>x.e)).size,376);
  const result={};
  for(const offline of [false,true]){
    const p=M.read(bytes.buffer,'Release QA').project,h=prepare(p,{log:true,offline});
    const call=h.audio.play.bind(h.audio),history=new Map();
    h.audio.play=(...args)=>{
      const [t,,,at,,,regions]=args,start=h.ctx.nodes.length,stop=call(...args);
      if(t.channel===3){
        const controls=h.ctx.nodes.slice(start).filter(n=>n.kind==='stereo'&&n.pan.events.length);
        const long=regions.findIndex(r=>Math.abs(2**(r.release/1200)-tau*8)<1e-8);
        assert.ok(long>=0);assert.equal(controls.length,regions.length);
        history.set(Math.round(at/tick),controls[long].pan.events);
      }
      return stop;
    };
    if(offline)await bounce(h);
    else{h.seek(0);step(h,checks.at(-1).e.tick*tick+.1,.05);}
    const mismatches=checks.filter(({item,e})=>{
      const list=history.get(item.start);assert.ok(list?.length);
      const target=list.findLast(x=>x[2]<=e.tick*tick+1e-8);
      return !target||Math.abs(target[1]-e.value)>1e-8;
    });
    result[offline?'bounce':'session']={checked:checks.length,misses:mismatches.length,
      keys:new Set(mismatches.map(x=>x.item)).size,events:new Set(mismatches.map(x=>x.e)).size};
  }
  assert.deepEqual(result,{session:{checked:checks.length,misses:0,keys:0,events:0},
    bounce:{checked:checks.length,misses:0,keys:0,events:0}});
});
