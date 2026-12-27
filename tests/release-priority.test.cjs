'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {P,prepare}=require('./playback-harness.cjs');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const track=release=>P.track('0:0',0,{channel:0,tone:{release}});
function crowded(offline,firstRelease,secondRelease){
  const {audio,ctx}=prepare(P.create(),{offline,log:true});
  audio.play(track(firstRelease),60,88,0,.1,true);
  audio.play(track(secondRelease),60,88,0,.1,true);
  const held=track(100);
  for(let k=0;k<142;k++)audio.play(held,60,88,.1,4,true);
  assert.equal(audio.voices.size,144);
  const before=ctx.sources.slice();
  audio.play(held,64,88,.45,1,true);
  for(const s of before.slice(2))near(s.until,4.2);
  return before;
}
for(const offline of [false,true]){
  const clock=offline?'Bounce':'Session';
  test(clock+' · avoid an early cut to a long release while a quieter release can yield its slot',()=>{
    const [fresh,quiet]=crowded(offline,3000,500);
    near(fresh.until,3.1);near(quiet.until,.462);
  });
  test(clock+' · keep attack order when both releases already passed four time constants',()=>{
    const [old,next]=crowded(offline,600,400);
    near(old.until,.462);near(next.until,.5);
  });
}
