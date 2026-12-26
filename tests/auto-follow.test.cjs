'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Follow=require('../js/follow');
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b);
function rig(){
  const s={p:{},running:true,beat:35,length:250,viewSeek:0};
  const host=new EventTarget();host.document=new EventTarget();
  let clock=0,busy=false,left=110;
  const view=new Follow();
  view.activity=Follow.observe(host,()=>busy,()=>clock);
  view.hold(s,0);
  function step(now,{blocked=false,reduced=false,beat=s.beat}={}){
    clock=now;s.beat=beat;
    return left=view.step(s,beat,left,12,now,blocked,reduced);
  }
  function send(now,type,data={}){
    clock=now;
    const el=type==='visibilitychange'?host.document:host;
    el.dispatchEvent(Object.assign(new Event(type),data));
  }
  return {view,step,send,s,occupied:v=>busy=v};
}

test('Idle return · 4.5 seconds of real elapsed time then a smooth 345 ms rejoin at different frame rates',()=>{
  for(const fps of [24,60,120]){
    const r=rig(),v=r.view;
    for(let i=0;i<4.5*fps;i++){
      close(r.step(i*1000/fps),110);assert.equal(v.manual,true);
    }
    close(r.step(4500),110);assert.ok(!v.manual && v.rejoin?.automatic);
    close(r.step(4672.5),(110+(35-.38*12))/2);
    close(r.step(4845,{beat:36}),36-.38*12);assert.equal(v.rejoin,null);
    close(r.step(5200,{beat:37}),37-.38*12);
  }
});

test('Idle return · additional scrolling, typing, input and clicks reset the delay, hover does not',()=>{
  const r=rig();
  for(const [i,name] of ['wheel','keydown','keyup','input','click'].entries()){
    const t=4000*(i+1);
    r.send(t,name);close(r.step(t+3000),110);assert.equal(r.view.manual,true);
  }
  r.send(24499,'pointermove',{pointerId:8,buttons:0});
  close(r.step(24499),110);assert.equal(r.view.manual,true);
  close(r.step(24500),110);assert.equal(r.view.manual,false);
});

test('Idle return · overlapping touch contacts, dragging, modal editing, visibility and pointer release all protect the view',()=>{
  const r=rig(),pointer=(at,type,id)=>r.send(at,type,{pointerId:id});
  pointer(4000,'pointerdown',1);pointer(4001,'pointerdown',2);
  close(r.step(15000),110);assert.equal(r.view.manual,true);
  pointer(15001,'pointerup',1);close(r.step(20000),110);assert.equal(r.view.manual,true);
  pointer(20010,'pointercancel',2);close(r.step(20020),110);
  close(r.step(24499,{blocked:true}),110);
  close(r.step(40499,{blocked:true}),110);
  close(r.step(40500),110);
  r.occupied(true);close(r.step(44999),110);close(r.step(60000),110);
  r.occupied(false);close(r.step(60020),110);assert.equal(r.view.manual,true);
  r.send(64500,'visibilitychange');close(r.step(68999),110);assert.equal(r.view.manual,true);
  close(r.step(69000),110);assert.equal(r.view.manual,false);
});

test('Idle return · releasing outside the window and cancelling a pan do not leave the camera stuck',()=>{
  for(const action of ['blur','pointermove']){
    const r=rig();
    r.send(100,'pointerdown',{pointerId:4});r.step(7300);
    r.send(7310,action,{pointerId:4,buttons:0});r.step(7320);
    r.step(11820);const midway=r.step(11980);
    assert.ok(midway>35&&midway<110);
    r.send(11985,'wheel');
    close(r.step(11990),midway);assert.equal(r.view.manual,true);
    close(r.step(16484),midway);
    close(r.step(16485),midway);assert.equal(r.view.manual,false);
    close(r.step(16830),35-12*.38);
  }
});

test('Idle return · reduced motion lands in one frame and the immediate button bypasses the idle wait',()=>{
  const r=rig();
  close(r.step(4499,{reduced:true}),110);
  close(r.step(4500,{reduced:true}),35-12*.38);assert.equal(r.view.rejoin,null);
  const t=rig();t.step(100);t.view.resume(110,101);
  close(t.step(101),110);assert.ok(!t.view.manual);
  close(t.step(446),35-12*.38);
});

test('Idle return · pause and stopped browsing stay put, explicit seek or a new document invalidates the wait',()=>{
  const r=rig();
  r.step(4300);r.s.running=false;
  close(r.step(4400),110);assert.equal(r.view.manual,false);assert.equal(r.view.rejoin,null);
  // A paused editor does not run the follow animation loop.
  r.view.hold(r.s,6000);assert.equal(r.view.manual,false);
  for(const op of ['seek','load']){
    const a=rig();
    a.step(4400);if(op==='seek')a.s.viewSeek++;else a.s.p={};
    close(a.step(4500,{beat:74}),74-.38*12);
    assert.equal(a.view.manual,false);assert.equal(a.view.rejoin,null);
  }
});

test('Idle return · short loops may wrap repeatedly during the wait and during the pan without snapping or restarting it',()=>{
  const r=rig();
  Object.assign(r.s,{cycling:true,beginBeat:34,endBeat:36});
  for(let i=0;i<45;i++)close(r.step(100*i,{beat:34+(i%3)*.8}),110);
  close(r.step(4500,{beat:34}),110);
  const during=r.step(4650,{beat:35.9});assert.ok(during>35&&during<110);
  const wrapped=r.step(4750,{beat:34.1});assert.ok(wrapped>24.6&&wrapped<during);
  const final=r.step(4845,{beat:35});close(final,36-12*.95);
  close(r.step(4900,{beat:34}),final);assert.equal(r.view.rejoin,null);
});

test('Idle return · button cue only updates on visible progress during motion-enabled manual browsing',()=>{
  const r=rig(),writes=[];
  const el={hidden:true,style:{setProperty:(name,value)=>writes.push([name,+value])}};
  const paint=(t,reduced=false)=>{r.step(t,{reduced});r.view.indicate(el,reduced);};
  paint(0);paint(1);paint(10);paint(20);
  assert.equal(el.hidden,false);assert.deepEqual(writes,[['--head-remaining',1]]);
  paint(2250);assert.equal(writes.at(-1)[1],.5);
  paint(3000,true);assert.equal(writes.length,2);
  paint(4500);assert.equal(el.hidden,true);assert.equal(writes.length,2);
});
