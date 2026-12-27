'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {nativeFixture,stereoProbe}=require('./sfNative');
const {P,E,SF2,sf,prepare,count}=require('./playback-harness.cjs');
const mod=require('../js/sf-mod');
const read=options=>new SF2(nativeFixture(options));
const engine=(bank,offline=true)=>prepare(P.create(),{bank,offline,log:true});
const near=(x,y,epsilon=1e-9)=>assert.ok(Math.abs(x-y)<epsilon,x+' != '+y);
const region=bank=>bank.presets[0].regions[0];
const track=()=>({patch:'0:0'});
const packed=(a,b)=>a+(b<<8);
const preset=(opts={})=>read({zones:[{gen:[[38,-1200],[54,3],[57,2]]}],...opts});
test('原生分区 · 全局与局部发生器、预设叠加、音域与力度边界、禁止预设偏移',()=>{
  const bank=read({
    global:{gen:[[17,120],[34,-3600],[51,-2]]},
    zones:[{gen:[[43,packed(40,90)],[44,packed(40,100)],[0,8],[1,-9],[2,2],[3,-3],[17,-50],[51,3],[54,1]]}],
    presets:[{gen:[[43,packed(35,70)],[44,packed(20,92)],[0,150],[1,123],[2,222],[3,-220],
      [4,1],[12,-1],[17,100],[34,1200],[45,2],[46,11],[47,51],[50,3],[51,2],[54,0],[57,1],[58,43]]}]
  });
  const r=region(bank),hit=(k,v)=>bank.match(bank.presets[0],k,v).length;
  assert.deepEqual([r.start,r.end,r.ls,r.le,r.mode],[8,951,162,637,1]);
  assert.deepEqual([r.pan,r.attack,r.tune,r.root,r.fixedKey,r.fixedVel,r.group],[.1,-2400,500,60,undefined,undefined,0]);
  for(const [a,b,n] of [[39,70,0],[40,39,0],[40,40,1],[70,92,1],[70,93,0],[71,92,0]])assert.equal(hit(a,b),n);
  assert.equal(hit(72,50),0,'no silent remap for user banks');
});

test('原生采样 · 按 2.04 检查 24 位低字节，损坏或旧版只取有效 16 位',()=>{
  for(const [opts,valid] of [[{low:true},true],[{low:'padded'},false],[{low:true,minor:1},false],[{},false]]){
    const bank=read(opts),r=region(bank),{ctx}=engine(bank);
    const sample=bank.buffer(ctx,r),pcm=sample.getChannelData(0);
    assert.equal(!!bank.low,valid);
    assert.equal(bank.issues.low,+!!(opts.low && !valid));
    for(const frame of [3,19,44,61,88,399,935]){
      const value=Math.round(2400000*Math.sin(2*Math.PI*200*frame/16000));
      assert.equal(pcm[frame],valid?value/8388608:(value>>8)/32768);
    }
    assert.equal(bank.buffer(ctx,r),sample);
    assert.equal(bank.bytes,960*4);
  }
});

test('原生音高 · 非法原调、无音高、固定键、替代原调、音分正负与低采样率补偿',()=>{
  for(const [root,override] of [[72,-1],[255,-1],[133,200],[127,60],[0,0]]){
    const bank=read({samples:[{root,cents:-17,rate:4000}],zones:[{gen:[[46,64],[47,77],[51,-2],[52,13],[56,50],[58,override]]}]});
    const r=region(bank),{audio,ctx}=engine(bank),effective=override>=0 && override<=127?override:root>127?60:root;
    assert.equal(r.root,effective);
    const t={patch:'0:0',transpose:3,detune:7};
    audio.play(t,55,21,0,.02,true);
    const source=ctx.sources[0],expected=2**(((64-effective)*50-200+13-17+7)/1200)/2;
    assert.equal(source.buffer.sampleRate,8000);
    near(source.playbackRate.value,expected);
    near(source.playbackRate.events[0][1],expected);
    const attenuation=mod.evaluate(r,undefined,64,77)[48];
    assert.ok(ctx.nodes.some(n=>n.gain?.events.some(e=>Math.abs(e[1]-10**(-attenuation/200))<1e-8)));
  }
});

test('双声道 · 互链样本按右分区动态校音，双向顺序、跨转调、移位和各自声像',()=>{
  for(const reverse of [false,true]){
    const probe=stereoProbe();
    probe.zones[1].gen.push([7,110],[26,-2500],[52,3]);
    if(reverse)probe.zones.reverse();
    const bank=read(probe),{audio,ctx}=engine(bank);
    const initial=E.state();initial.cc[20]=16;
    const exp={initial,changes:[{event:{type:'cc',number:20,value:127},offset:.25},
      {event:{type:'bend',value:-4096},offset:.35}]};
    count.evaluations=0;
    audio.play({...track(),transpose:2},58,127,.05,.5,true,undefined,exp,undefined,.12);
    assert.equal(ctx.sources.length,2);
    const [l,r]=ctx.sources;
    assert.deepEqual(l.playbackRate.events,r.playbackRate.events);
    assert.deepEqual(l.detune.events,r.detune.events);
    assert.ok(l.detune.events.some(e=>e[1]===110));
    assert.equal(l.playbackRate.events.length,3);
    near(l.playbackRate.events[0][1],2**((1200*16/127+3)/1200));
    near(l.playbackRate.events[1][1],2**(1203/1200));
    near(l.playbackRate.events[2][1],2**(1103/1200));
    near(l.offset,r.offset);
    const pans=ctx.nodes.filter(n=>n.pan).map(n=>n.pan.value);
    assert.deepEqual(pans,reverse?[1,-1]:[-1,1]);
    assert.equal(count.evaluations,8,'each initial zone read once, left follows dynamic pitch');
  }
});

test('双声道 · 只有实际同时触发的对侧才供给音高，错误链接不补造声道',()=>{
  for(const mode of ['silent','broken','absent','single','invalid-rate']){
    const probe=stereoProbe();
    if(mode==='silent')probe.zones[1].gen.unshift([44,packed(90,127)]);
    if(mode==='broken')probe.samples[1].link=1;
    if(mode==='absent')probe.zones.length=1;
    if(mode==='single')probe.samples[0].type=probe.samples[1].type=1;
    if(mode==='invalid-rate')probe.samples[1].rate=24000;
    const bank=read(probe),{audio,ctx}=engine(bank);
    audio.play(track(),60,72,0,.3,true);
    const count=mode==='silent'||mode==='absent'?1:2;
    assert.equal(ctx.sources.length,count);
    assert.equal(!!bank.issues.stereo,!['single','silent'].includes(mode));
    near(ctx.sources[0].playbackRate.value,2**((-2400-33-100)/1200));
  }
});

test('松键退出循环 · 离线提前切音前仍循环，正常松键仅放尾段，预排后截断不遗留源',()=>{
  const bank=preset();
  for(const cutoff of [true,false]){
    const {audio,ctx}=engine(bank);
    const expression={initial:E.state(),changes:[],cut:cutoff?.38:Infinity};
    audio.play(track(),60,127,0,.5,true,undefined,expression);
    const [hold,tail]=ctx.sources;
    assert.equal(hold.loop,true);
    near(hold.loopStart,.01);near(hold.loopEnd,.04);
    if(cutoff){
      assert.equal(tail,undefined);
      near(hold.until,.392);
    }else{
      near(hold.until,.5);near(tail.at,.5);near(tail.offset,.02);
      assert.ok(!tail.loop);
      const voice=[...audio.voices][0];
      voice.stop(.38,true);
      near(hold.until,.392);near(tail.until,.392);
      assert.equal(hold.loop,true);
    }
    ctx.currentTime=.45;ctx.flush();assert.equal(audio.voices.size,0);
  }
  for(const mode of [0,1,2,3]){
    const other=read({zones:[{gen:[[54,mode]]}]}),{audio,ctx}=engine(other,false);
    const stop=audio.play(track(),60,127,0);
    const source=ctx.sources[0];
    assert.equal(!!source.loop,!!(mode&1));
    ctx.currentTime=.2;stop();
    assert.equal(!!source.loop,mode===1);
  }
});

test('独占组 · 同一预设与端口、组、通道内所有分轨共用，自动轨、预设、音色库彼此隔离',()=>{
  const bank=preset({presets:[{program:0},{program:1}]}),duplicate=preset();
  for(const [changes,choke] of [[{},true],[{channel:3},false],[{midiPort:1},false],
    [{midiGroup:2},false],[{patch:'0:1'},false],[{fontId:'second'},false]]){
    const {audio,ctx}=engine(bank);
    audio.banks.set('second',duplicate);
    const a={...track(),channel:0,midiSource:0},b={...a,midiSource:1,...changes};
    audio.play(a,60,127,0,.6,true);
    const first=[...audio.voices][0];
    audio.play(b,61,127,.2,.7,true);
    near(first.until,choke?.212:1.1);
    assert.equal(ctx.sources[0].loop,true);
  }
  const {audio}=engine(bank);
  const a=track(),b=track();
  audio.play(a,60,127,0,.6,true);const first=[...audio.voices][0];
  audio.play(b,61,127,.2,.7,true);near(first.until,1.1);
  audio.play(a,62,127,.25,.7,true,undefined,undefined,'0:1');near(first.until,1.1);
  audio.play(a,63,127,.28,.7,true);near(first.until,.292);
});

test('独占组 · 实按先于已排击键时不能消掉未来起音，同一次左右分区不互切',()=>{
  const probe=stereoProbe();
  for(const z of probe.zones)z.gen.push([57,1]);
  const bank=read(probe),{audio,ctx}=engine(bank,false);
  const t=track();
  audio.play(t,60,127,.075,.3,true);
  const scheduled=[...audio.voices];
  assert.equal(scheduled.length,2);
  ctx.currentTime=.005;audio.play(t,60,127,.005);
  const live=[...audio.voices].slice(2);
  assert.equal(live.length,2);
  for(const v of scheduled)near(v.off,.375);
  for(const v of live){near(v.off,.075);near(v.until,.087);}
});

test('独占组 · 真实 TimGM 开镲与闭镲跨轨处理，不误切别的鼓组或通道',()=>{
  for(const [patch,channel,cut] of [['128:0',9,true],['128:8',9,false],['128:0',8,false]]){
    const a={patch:'128:0',channel:9},b={patch,channel,fontId:'builtin'};
    const {audio}=engine(sf);
    audio.play(a,46,96,0,.4,true);
    const open=[...audio.voices];
    audio.play(b,42,92,.2,.25,true);
    assert.ok(open.length>0);
    for(const v of open)assert.equal(v.until<.25,cut);
  }
});

test('调制器 · 2.04 连续力度映射，旧版本显式关闭的三种写法和通道控制',()=>{
  const current=region(read({})),legacy=region(read({minor:1}));
  const amount=(r,v)=>mod.evaluate(r,undefined,60,v)[8];
  for(const v of [1,35,63,64,90,127]){
    near(amount(current,v),-2400*(1-v/127));
    near(amount(legacy,v),v<64?0:-2400*(1-v/127));
  }
  for(const minor of [1,4])for(const aux of [0,0xc02,0xd02]){
    const r=region(read({minor,zones:[{mod:[[0x102,8,0,aux]]}]}));
    for(const v of [1,63,64,127])assert.equal(amount(r,v),0);
  }
  const r=region(read({global:{mod:[[0x102,8,0,0xd02]]},
    zones:[{mod:[[0x102,8,-600],[10,6,0],[0x587,48,0]]}],
    presets:[{mod:[[0x102,8,-300]]}]}));
  near(amount(r,63),-900*(1-63/127));
  const state=E.state();
  state.poly[60]=127;state.cc[7]=1;
  const evaluate=()=>mod.evaluate(r,state,60,127);
  assert.equal(evaluate()[6],0);assert.equal(evaluate()[48],0);
  state.cc[1]=127;state.pressure=127;
  state.cc[10]=0;state.cc[11]=50;state.cc[91]=127;state.cc[93]=127;
  const a=evaluate();
  assert.equal(a[6],100);assert.equal(a[17],-500);
  assert.ok(a[48]>0);assert.equal(a[16],200);assert.equal(a[15],200);
});

test('TimGM · 136 个预设及 2,063 分区，逐区核对默认覆盖与保留，验证真实样本头',()=>{
  const histogram={};
  const kits=new Set();
  let off=0,n=0,unchanged=0;
  for(const p of sf.presets)for(const r of p.regions){
    n++;
    histogram[r.mode]=(histogram[r.mode]||0)+1;
    assert.equal(r.sample.type,1);
    assert.ok(r.start>=0 && r.end<=sf.pcm.length && r.start<r.end);
    if(r.mode)assert.ok(r.ls>=r.start && r.le<=r.end && r.le>r.ls);
    const disabled=r.imod.some(m=>m.src===0x102 && m.aux===0xd02 && m.dest===8 && !m.value);
    if(disabled){off++;kits.add(p.key);}else unchanged++;
    for(const v of [63,64,97,127]){
      near(mod.evaluate(r,undefined,60,v)[8],disabled || v<64?0:-2400*(1-v/127));
    }
  }
  assert.equal(sf.samples.length,520);assert.equal(sf.presets.length,136);
  assert.equal(n,2063);assert.equal(off,148);assert.equal(kits.size,19);assert.equal(unchanged,1915);
  assert.deepEqual(histogram,{0:398,1:1663,3:2});
  assert.equal(Object.values(sf.issues).reduce((a,b)=>a+b),0);
});

test('不完整音色 · 安全降级分开统计，坏引用或无可用采样时明确拒绝',()=>{
  const bank=read({samples:[{type:4,link:1,le:1200},{type:0x8002},{size:0}],
    zones:[{gen:[[54,1]]},{id:1},{id:2}]});
  assert.deepEqual(bank.issues,{rom:1,stereo:1,loop:1,empty:1,low:0});
  assert.equal(bank.presets[0].regions.length,1);
  assert.equal(region(bank).mode,0);
  assert.throws(()=>read({samples:[{type:0x8001}]}),/外部 ROM/);
  assert.throws(()=>read({samples:[{size:0}]}),/未发现可演奏/);
  assert.throws(()=>read({samples:[{rate:0}]}),/采样越界/);
  assert.throws(()=>read({zones:[{id:1}]}),/引用的采样不存在/);
  assert.throws(()=>read({zones:[{gen:[[1,5000]]}]}),/采样越界/);
});

test('包络 · 实按提早松键仍保留之后的独占组淡出，旧引擎不会重新抬高尾音',()=>{
  const bank=read({zones:[{gen:[[38,-1200],[54,1],[57,1]]}]});
  const {audio,ctx}=engine(bank,false),t=track();
  audio.play(t,61,127,.08,.1,true);
  ctx.currentTime=.005;const stop=audio.play(t,60,127,.005);
  const live=[...audio.voices][1];
  const amp=ctx.nodes.find(n=>n.gain?.events.some(e=>e[0]==='hold' && e[2]===.08));
  assert.ok(amp);
  ctx.currentTime=.025;stop();
  near(live.off,.025);near(live.until,.092);
  assert.deepEqual(amp.gain.events.at(-1),['target',0,.08,.0015]);
  const fallback=engine(bank,false);
  const create=fallback.ctx.createGain.bind(fallback.ctx);
  fallback.ctx.createGain=()=>{const g=create();g.gain.cancelAndHoldAtTime=undefined;return g;};
  fallback.audio.play(t,60,127,0,.2,true);
  const tail=fallback.ctx.nodes.find(n=>n.gain?.events.some(e=>e[0]==='target' && e[2]===.2));
  assert.ok(tail);
  fallback.ctx.currentTime=.4;fallback.audio.play(t,60,127,.4,.2,true);
  const resumed=tail.gain.events.find(e=>e[0]==='initial' && e[2]===.4);
  near(resumed[1],Math.exp(-.2/(.5/8)));
});

test('原始样本越界不能被负偏移掩盖，调制后范围检查先于 AudioBuffer 分配',()=>{
  assert.throws(()=>read({samples:[{size:4000}],zones:[{gen:[[1,-3040]]}]}),/采样越界/);
  const bank=read({}),r=region(bank);
  const ctx={createBuffer(){assert.fail('must not allocate');}};
  for(const [start,end] of [[0,Infinity],[-1,50],[10,10],[0,bank.pcm.length+1]]){
    assert.throws(()=>bank.buffer(ctx,{...r,start,end}),/采样越界/);
  }
});
