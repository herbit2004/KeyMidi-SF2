'use strict';
// Drive the actual preview scheduler and Web Audio parameter graph on the
// same clock as the transport. No hardware, real timers or speaker output.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {P,E,prepare,note,cc}=require('./playback-harness.cjs');
const source=fs.readFileSync(require.resolve('../js/compose'),'utf8');
function preview(p,from=0,to=8,playback=true){
  const {ctx,audio,session:s}=prepare(P.create(),{log:true});
  const {lanes}=E.compile(p),map=P.clock(p);
  let tick,running=false;
  const play=vm.runInNewContext(source+'\nauditionRows',{
    s,audio,Project:P,MidiEvents:E,setInterval:f=>{tick=f;running=true;},
    clearInterval:()=>{running=false;},requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}
  });
  const calls=[],start=audio.play;
  audio.play=function(...args){calls.push(args);return start.apply(this,args);};
  const rows=p.tracks.flatMap(t=>t.notes.map(n=>({t,n})));
  const stop=play(rows,from,to,false,null,null,lanes,100,map,playback);
  function step(now){
    while(running&&ctx.currentTime+.025<=now+1e-9){ctx.currentTime+=.025;ctx.flush();tick();}
  }
  return {ctx,audio,s,calls,step,stop};
}
const pans=ctx=>ctx.nodes.filter(n=>n.kind==='stereo'&&n.pan.events.length)
  .map(n=>n.pan.events.filter(e=>e[0]==='target').map(e=>e[1]));
test('Catalog · the same CC10 points reach each audible release as in transport playback',()=>{
  const p=P.create(),t=p.tracks[0];p.bpm=120;t.patch='0:102';t.channel=3;
  t.notes=[note(60,0,.1)];
  t.events=[cc(0,10,64),cc(.1,10,90),cc(.2,10,40),cc(1,10,41),cc(2.75,10,88),cc(9,10,62)];
  const h=preview(p);
  h.step(3.4);
  const pan=x=>(x-64)/64;
  assert.deepEqual(pans(h.ctx),[[90,40,41,88].map(pan),[90,40].map(pan)]);
  assert.equal(h.s.running,false);
  h.stop();
});
test('Catalog · a held note keeps the original program and its pitch path through a seek',()=>{
  const p=P.create(),t=p.tracks[0];p.bpm=120;t.channel=0;
  t.notes=[note(60,0,2)];
  t.events=[{type:'program',beat:0,value:0},{type:'bend',beat:.05,value:2400},
    {type:'program',beat:.1,value:60},{type:'bend',beat:.2,value:0}];
  const h=preview(p,.5);
  assert.equal(h.calls.length,1);
  const a=h.calls[0];
  assert.equal(a[8],'0:0');assert.equal(a[9],.25);
  assert.equal(a[10]?.n,t.notes[0]);assert.equal(a[10].from,.5);
  assert.equal(a[10].lane.events.length,4);
  assert.ok(a[10].budget.left<=2048);
  h.stop();
});
test('Catalog · dense automation is scheduled in windows and respects the end of the preview',()=>{
  const p=P.create(),t=p.tracks[0];p.bpm=120;t.channel=0;
  t.notes=[note(60,0,1)];t.tone={release:700};
  t.events=Array.from({length:150},(_,i)=>cc(i/100,10,10+i%96));
  const h=preview(p,0,1.25);
  const early=pans(h.ctx)[0].length;
  assert.ok(early>0&&early<=20,'too many initial points '+early);
  h.step(.6);
  const values=pans(h.ctx)[0];
  assert.equal(values.length,124);
  // Compare the actual targets, including the sample's own pan offset.
  const live=prepare(p,{log:true});
  live.seek(0);
  for(let i=1;i<=26;i++){
    live.ctx.currentTime=.025*i;live.ctx.flush();live.session.schedule();
  }
  const targets=pans(live.ctx)[0];
  assert.ok(targets.length>124);
  assert.deepEqual(values,targets.slice(0,124));
  h.stop();
});
test('Editor · a note-only preview still ignores earlier onsets outside its selection',()=>{
  const p=P.create(),t=p.tracks[0];
  t.notes=[note(60,0,1),note(64,.5,2)];t.events=[cc(.9,11,40)];
  const h=preview(p,.5,1.5,false);
  assert.deepEqual(h.calls.map(a=>a[1]),[64]);assert.equal(h.calls[0][5],false);
  h.stop();
});
test('Catalog · switching passages retires the preview tails without stealing live keys',()=>{
  const p=P.create(),t=p.tracks[0];p.bpm=120;t.patch='0:102';t.channel=3;
  t.notes=[note(60,0,.1),note(66,.25,1.2)];t.events=[cc(.25,10,120)];
  const h=preview(p);
  h.audio.play(h.s.current,67,60,0);
  h.step(.12);
  assert.ok([...h.audio.voices].some(v=>v.playback&&v.off<h.ctx.currentTime));
  assert.ok([...h.audio.voices].some(v=>v.playback&&v.at>h.ctx.currentTime));
  h.stop();
  // The test harness has no physical master bus.
  h.audio.update=()=>{};
  h.audio.endPreviewMix(p.tracks);
  assert.ok(h.audio.voices.size>0);
  assert.ok([...h.audio.voices].every(v=>!v.playback&&v.track===h.s.current));
});
