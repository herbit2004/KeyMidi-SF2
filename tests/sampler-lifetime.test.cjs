'use strict';
// TimGM, mocked audio clock only. Native ended callbacks may legitimately
// arrive after all the attacks in a lookahead or offline rendering window.
const test=require('node:test'),assert=require('node:assert/strict');
const {P,E,SF2,prepare,cc,note,count}=require('./playback-harness.cjs');
const {nativeFixture}=require('./sfNative');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const track=(patch='0:0',channel=0,release=2000)=>P.track(patch,0,{channel,tone:{release}});
function setup(offline,bank){
  return prepare(P.create(),{offline,bank,log:true});
}
function notePlan(cut,stream=false){
  const lane=E.lane([cc(0,10,64),cc(cut,120,0)]),n=note(60,0,.05);
  const view=lane.expression(0,.05,t=>t,n,false,stream);
  view.release=lane.release(.05,Infinity,t=>t,stream,60);
  return view;
}
for(const offline of [false,true]){
  const render=offline?'Bounce clock':'Session clock';
  test(render+' · spent TimGM one-shots do not evict the held melodic layer',()=>{
    const {audio,ctx}=setup(offline);
    const held=track(),drums=track('128:0',9);
    audio.play(held,60,80,0,4,true);
    const [first]=audio.voices;
    assert.equal(audio.voices.size,1);assert.ok(ctx.sources[0].loop);
    for(let i=0;i<143;i++)audio.play(drums,60,88,0,4,true);
    assert.equal(audio.voices.size,144);
    const hit=ctx.sources.at(-1);
    assert.ok(!hit.loop);
    const natural=hit.buffer.duration/hit.playbackRate.events[0][1];
    assert.ok(natural>.2&&natural<.24);
    assert.ok(hit.until>4,'do not chop or rewrite the native source');
    audio.play(held,64,77,.25,4,true);
    assert.ok(audio.voices.has(first));near(first.off,4);
    near(ctx.sources[0].until,6);
    if(offline){
      assert.equal(audio.voices.size,2,'monotonic offline scheduling removes spent hits');
    }else{
      // A seek in the realtime lookahead also has to cancel the queued drums.
      audio.silence(true);assert.equal(audio.voices.size,0);
      assert.ok(ctx.sources.every(x=>x.until<=.012+1e-8));
    }
  });
  test(render+' · CC120 on a released key retires that layer without stealing another channel',()=>{
    const {audio,ctx}=setup(offline),keep=track(),mute=track('0:0',2);
    audio.play(keep,60,88,0,.05,true);
    const [first]=audio.voices;
    const expression=notePlan(.12,!offline);
    for(let i=0;i<143;i++)audio.play(mute,60,88,0,.05,true,undefined,expression);
    assert.equal(audio.voices.size,144);
    near(ctx.sources.at(-1).until,.132);
    audio.play(keep,65,88,.2,1,true);
    assert.ok(audio.voices.has(first));near(first.until,2.05);
  });
  test(render+' · dense held controls stop at a known sample end even before callbacks arrive',()=>{
    const p=P.create(),t=p.tracks[0];p.bpm=120;t.patch='128:0';t.channel=9;
    t.notes=[note(60,0,12)];
    t.events=Array.from({length:2048},(_,i)=>cc(i/192,10,i%128));
    const h=prepare(p,{log:true,offline});
    count.evaluations=0;h.seek(0);
    if(!offline)for(let k=1;k<60;k++){h.ctx.currentTime=k/10;h.session.schedule();}
    const pan=h.ctx.nodes.find(x=>x.kind==='stereo'&&x.pan.events.length).pan;
    assert.ok(pan.events.length>80&&pan.events.length<98);
    assert.ok(pan.events.every(e=>e[2]<.243));
    assert.ok(count.evaluations<100);
  });
}
test('Dynamic pitch and live controls are never retired using a fixed one-shot duration',()=>{
  const p=P.create(),t=p.tracks[0];p.bpm=120;t.patch='128:0';t.channel=9;
  t.notes=[note(60,0,1)];
  t.events=[cc(0,101,0),cc(0,100,0),cc(0,6,12),{type:'bend',beat:.02,value:-8192},cc(.7,10,30)];
  const h=prepare(p,{log:true,offline:true});
  h.seek(0);
  const [sample]=h.ctx.sources,rate=sample.playbackRate.events;
  near(rate[0][1]/rate[1][1],2);
  const pan=h.ctx.nodes.find(x=>x.kind==='stereo'&&x.pan.events.length).pan;
  near(pan.events.at(-1)[2],.35);
  assert.ok([...h.audio.voices][0].until>.5);
  const live=setup(false);
  live.audio.play(t,60,90,0);
  assert.equal([...live.audio.voices][0].until,Infinity);
});
test('Mode 3 · a hard mute after loop exit stops the offline continuation but preserves the loop',()=>{
  const sf=new SF2(nativeFixture({zones:[{id:0,gen:[[38,1200],[54,3]]}]}));
  const {audio,ctx}=setup(true,sf);
  audio.play(track(),60,88,0,.05,true,undefined,notePlan(.065));
  assert.equal(ctx.sources.length,2);
  const [loop,tail]=ctx.sources;
  assert.ok(loop.loop);near(loop.until,.05);near(tail.at,.05);
  near(tail.until,.077);near([...audio.voices][0].until,.077);
});
