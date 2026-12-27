'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Follow=require('../js/follow');
const E=require('../js/events'),P=require('../js/project');
const state=()=>({p:P.create(),running:true,viewSeek:0,length:120,beat:0});
const near=(v,w,e=.000001)=>assert.ok(Math.abs(v-w)<=e,v+' != '+w);
test('跟随 · 30 / 60 / 120 Hz 与变速，平滑进入卷动，片尾停稳，同拍同位置',()=>{
  const s=state();s.p.tempos=[{beat:13,bpm:210},{beat:69,bpm:70}];
  const clock=P.clock(s.p);
  const views=[];
  for(const fps of [30,60,120]){
    const view=new Follow(),sample=[];let left=0,last=0;
    for(let i=0;i<clock.seconds(s.length)*fps;i++){
      const beat=clock.beat(i/fps);
      const next=view.step(s,beat,left,16,1000*i/fps);
      assert.ok(next>=left-1e-8 && next-left<=beat-last+1e-7,'滞后或跑过游标');
      assert.ok(beat-next>=0 && beat-next<=16);
      if(beat>9 && beat<105)near(beat-next,16*.38);
      if(i%fps===0)sample.push(next);
      left=next;last=beat;
    }
    near(left,120-16*.95);
    views.push(sample);
  }
  assert.deepEqual(views[0],views[1]);assert.deepEqual(views[0],views[2]);
});
test('跟随 · 暂停手动横移，主动返回、拖动锁定、用户定位与重新播放',()=>{
  const s=state(),v=new Follow();
  let x=v.step(s,15,0,10,0);near(x,11.2);
  v.hold(s);x=v.step(s,16,50,10,1000);near(x,50);
  near(v.step(s,21,x,10,30000),50);
  v.resume(x,30000);near(v.step(s,21,x,10,30000),50);
  x=v.step(s,21.1,x,10,30150);assert.ok(x<50 && x>17);
  near(v.step(s,21.3,x,10,30380),17.5);
  near(v.step(s,24,17.5,10,31000,true),17.5);
  v.hold(s);s.viewSeek++;near(v.step(s,98,17.5,10,31000),94.2);
  s.running=false;near(v.step(s,0,90,10,31010),0);assert.ok(!v.manual);
});
test('跟随 · 小循环视口保持固定，大循环回到起点，录音超过旧结尾',()=>{
  const s=state(),v=new Follow();s.cycling=true;s.beginBeat=20;s.endBeat=24;
  let left=0;
  for(let i=0;i<60;i++){
    left=v.step(s,20+(i%8)*.5,left,12,i*50);
    assert.ok(left>=12 && left<=20);
    if(i===0)s.at=left;else near(left,s.at);
  }
  s.endBeat=60;left=v.step(s,59.9,left,12,4000);assert.ok(left>47);
  left=v.step(s,20,left,12,4050);assert.ok(left<20 && left>12);
  s.cycling=false;s.recording=true;near(v.step(s,140,left,12,5000),140-12*.38);
  const v2=new Follow();s.recording=false;s.length=10;
  for(let i=0;i<=10;i++)near(v2.step(s,i,0,16,i*500),0);
});
test('跟随 · 播放中拖动松手不跳帧，手动查看时暂停保留窗口',()=>{
  const s=state(),v=new Follow();
  v.step(s,14,11,10,0);
  near(v.step(s,18,11,10,1000,true),11);
  near(v.step(s,18.01,11,10,1010),11);
  near(v.step(s,19,11,10,1400),15.2);
  v.hold(s);s.running=false;near(v.step(s,19.4,42,10,1500),42);
  s.viewSeek++;near(v.step(s,0,42,10,1600),0);
});

test('ruler · labels keep the same phase when moving, even at a nonintegral low zoom',()=>{
  const map=P.clock({...P.create(),meters:[{beat:30,denominator:8,beatsPerMeasure:7},{beat:48,denominator:8,beatsPerMeasure:9}]});
  const capture=(from,to,ppb)=>{
    const ids=[],all=[];
    for(const m of map.meters){
      Follow.bars(m,from,to,ppb,(b,n,visible)=>{
        assert.ok(b>=from-1e-7&&b<=to+1e-7);
        assert.equal(map.locate(b).bar,n);
        all.push(b);
        if(visible)ids.push(b);
      });
    }
    assert.deepEqual(all,[...new Set(all)]);
    return ids;
  };
  for(const ppb of [.00009,.002,.033,.33,1,6.99,8.97,10.55,22,138.4,360]){
    const end=48+1280/ppb,shift=48+137/ppb;
    const all=capture(0,end,ppb),later=capture(shift,end,ppb);
    assert.deepEqual(all.filter(b=>b>=shift),later);
    assert.ok(all.includes(30)&&all.includes(48));
    if(ppb<1){
      assert.ok(later.length>=8&&later.length<=33,'legible, bounded count '+later.length);
      for(let i=1;i<later.length;i++)assert.ok((later[i]-later[i-1])*ppb>=36-1e-6);
    }
  }
});
test('ruler · clipped and multilingual titles are elided at native type width, with bounded reuse',()=>{
  let calls=0;
  const c={font:'11px system-ui',measureText(s){calls++;return {width:[...s].length*7};}};
  assert.equal(Follow.fitCaption(c,'A long name',20),'A…');
  assert.equal(Follow.fitCaption(c,'弦乐过门',22),'弦乐…');
  assert.equal(Follow.fitCaption(c,'🎶🎶🎶',14),'🎶…');
  if(Follow.graphemes)assert.equal(Follow.fitCaption(c,'A\u0301BC',14),'');
  assert.equal(Follow.fitCaption(c,'弦乐过门',28),'弦乐过门');
  const previous=calls;
  assert.equal(Follow.fitCaption(c,'弦乐过门',28.4),'弦乐过门');
  assert.equal(calls,previous);
  assert.equal(Follow.fitCaption(c,'x',2),'');
  for(let i=0;i<1000;i++)Follow.fitCaption(c,'Take '+i,31);
  assert.ok(Follow.captions.size<=768);
});
