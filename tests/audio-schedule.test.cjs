'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {P,E,prepare,note,cc,imported,count,Param,SF2,shelf}=require('./playback-harness.cjs');
const near=(x,y,d=1e-9)=>assert.ok(Math.abs(x-y)<d,x+' != '+y);
const one=(bank='0:0')=>{
  const p=P.create(),t=p.tracks[0];p.bpm=120;t.patch=bank;t.notes=[note()];
  return {p,t};
};
function params(ctx,until){
  // Lazy pressure oscillators may be created after the next note. Compare
  // the full time/value/method sequence for each parameter, ignoring node
  // allocation order. Keep all repeated parameters in the multiset.
  return ctx.nodes.flatMap(n=>Object.values(n).filter(v=>v instanceof Param && v.events.length)
    .map(v=>JSON.stringify([v.label,v.events.filter(e=>e[2]<=until)]))).sort();
}
function comparePlan(p,beat,seconds,rate=1,loop=false){
  const run=eager=>{
    const {session:s,ctx,seek}=prepare(p,{log:true,eager,wet:true});
    s.setPracticeRate(rate);s.loop=loop;ctx.currentTime=15.125;seek(beat);
    for(let i=1;i*.022<seconds;i++){
      ctx.currentTime=15.125+i*.022;
      ctx.flush();s.schedule();
    }
    // A looping reference preloads the rest of its last pass as well.
    const through=loop?ctx.currentTime+.11:Infinity;
    return {logs:params(ctx,through),notes:ctx.sources.map(x=>[x.at,x.offset,x.until,x.playbackRate.events.filter(e=>e[2]<=through)])};
  };
  const a=run(true),b=run(false);
  assert.ok(a.notes.length && a.logs.length);
  assert.deepEqual(b.notes,a.notes);
  assert.equal(b.logs.length,a.logs.length);
  for(let i=0;i<a.logs.length;i++)assert.equal(b.logs[i],a.logs[i],'parameter '+i);
}

test('SMF 持续音 · 真实 TimGM 各采样层只预排 110 ms 的 CC 与弯音，同一窗口不重复',()=>{
  const p=imported(2048,4),{session:s,audio,ctx,seek}=prepare(p,{log:true});
  count.evaluations=0;seek(4);
  assert.equal(s.playing.length,4);
  const layers=audio.voices.size;
  assert.ok(layers>=4);
  const lane=s.automation.lanes.get(p.tracks[0]);
  const events=lane.playbackEvents.filter(e=>e.beat>4 && s.map.seconds(e.beat)-s.map.seconds(4)<=.11);
  assert.ok(events.length && events.length<10);
  assert.equal(count.evaluations,layers*(1+events.length));
  assert.ok(ctx.sources.every(n=>n.playbackRate.events.every(e=>e[2]<=.11)));
  const before=ctx.params;
  s.schedule();s.schedule();assert.equal(ctx.params,before);
  ctx.currentTime=.079;s.schedule();assert.ok(ctx.params>before);
});

test('连贯窗口 · 变拍速、练习倍率、同刻控制、压力、RPN 与音色交接逐参数对照完整排程',()=>{
  const p=imported(250,2),t=p.tracks[0];
  p.tempos=[{beat:1.375,bpm:74},{beat:4,bpm:166}];
  t.notes[0].onOrder=[0,3];
  t.events.push({...cc(0,11,60),midiOrder:[0,4]},
    cc(.875,101,0),cc(.875,100,0),cc(.875,6,7),cc(1.5,1,30),cc(1,91,36),cc(1,93,24),cc(2,91,0),cc(4,93,0),
    {type:'poly',number:48,value:64,beat:2.25},{type:'pressure',value:95,beat:3},
    {type:'program',value:4,beat:3.125},cc(3.25,121,0),cc(6,67,127));
  t.notes.push(note(72,3.25,8.5));t.events.sort(E.compare);
  comparePlan(p,0,6,1.35);
  comparePlan(p,2.75,6,.85);
});

test('演奏循环 · A–B 跨界长音的每一遍均追踪新窗口，停止于循环末拍之前',()=>{
  const p=imported(256,1);
  p.range={start:1.5,end:6};
  comparePlan(p,2,5.4,1.23,true);
});

test('控制器追踪 · 确切拍点优先于浮点秒反算，音色仍取原起音',()=>{
  const {p,t}=one();
  p.bpm=113;t.channel=0;
  t.events=[{type:'program',value:0,beat:0},cc(0,11,62),
    {type:'program',value:48,beat:2},cc(4,11,2)];
  const {ctx,session:s,audio,seek}=prepare(p,{log:true});
  ctx.currentTime=100;seek(4);
  assert.equal(s.playing[0].from,4);
  assert.equal(audio.voices.size,1,'held piano, not a retriggered string ensemble');
  const [layer]=audio.voices;
  const levels=layer.expression.output.gain.events;
  assert.equal(levels.length,1);assert.equal(levels[0][0],'initial');
  assert.ok(levels[0][1]<.001,'new CC11 must be audible at the first sample');
});

test('延迟调度 · 追到已过期的 CC、RPN 与弯音，再按原时钟继续，避免塞回全部历史目标',()=>{
  const p=imported(1024,1),t=p.tracks[0];
  t.events.push(cc(5,101,0),cc(5,100,0),cc(5,6,12));t.events.sort(E.compare);
  const {ctx,session:s,audio,seek}=prepare(p,{log:true});
  seek(0);
  const now=8.017;
  ctx.currentTime=now;count.evaluations=0;s.schedule();
  assert.ok(count.evaluations>0 && count.evaluations<=audio.voices.size*10);
  const ref=prepare(p,{log:true});ref.ctx.currentTime=now;ref.seek(s.map.beat(now));
  const latest=v=>v.events.at(-1)[1];
  for(let i=0;i<ctx.sources.length;i++){
    const a=ctx.sources[i].playbackRate,b=ref.ctx.sources[i].playbackRate;
    assert.ok(a.events.every(e=>e[2]<=.11 || e[2]>=now));
    near(latest(a),latest(b));
    near(latest([...audio.voices][i].expression.output.gain),
      latest([...ref.audio.voices][i].expression.output.gain));
  }
});

test('逐音表情 · MIDI 2.0 音高属性和 MPE 保留完整、有序的合并控制点',()=>{
  const p=imported(200,2),t=p.tracks[0];
  t.notes[0].midi2={attributeType:3,attribute:48*512+128};
  t.notes[1].expression={range:12,points:[
    {at:.05,type:'bend',value:0xc0000000},{at:.25,type:'pressure',value:0x60000000},
    {at:.6,type:'manage',value:1}
  ]};
  const lane=E.compile(p).lanes.get(t);
  for(const n of t.notes){
    const x=lane.expression(0,n.endTime,b=>b,n,false,true);
    assert.equal(x.timeline,undefined);assert.ok(x.changes.length>=200);
  }
  comparePlan(p,.75,4.5,1.2);
});

test('离线排程 · SF2 mode 3 的释放采样位置包含先前弯音，保持完整预排',()=>{
  const fixture=require('./sf2-fixture'),bank=new SF2(fixture());
  const {p,t}=one('0:4');
  t.notes=[note(60,0,1)];
  t.events=Array.from({length:96},(_,i)=>cc(i/96,11,55+i%65));
  t.events.push({type:'bend',value:4096,beat:.5});t.events.sort(E.compare);
  const {ctx,seek}=prepare(p,{log:true,offline:true,bank});seek(0);
  assert.equal(ctx.sources.length,2);
  const [loop,tail]=ctx.sources;
  near(loop.until,.5);near(tail.at,.5);
  assert.equal(loop.playbackRate.events.length,2);
  const ratio=2**(1/12);
  near(tail.playbackRate.value,ratio);
  const expected=loop.loopStart+(.25*(1+ratio)-loop.loopStart)%(loop.loopEnd-loop.loopStart);
  near(tail.offset,expected);
});

test('连续拖动 · 延迟 ended 回调不占复音名额，保留实按长音与主动弯音',()=>{
  const p=imported(64,20),t=p.tracks[0],{ctx,session:s,audio,seek}=prepare(p,{log:true});
  s.noteOn('held',64,77,t);
  const held=[...audio.voices];
  assert.ok(held.length);const layers=ctx.sources.length;
  let expected;
  for(const b of [.25,.75,1,1.5,.25,1.25,1.625,.5]){
    seek(b);
    expected??=audio.voices.size;
    assert.ok(expected<144 && expected>72);
    assert.ok(held.every(v=>audio.voices.has(v) && v.until===Infinity),'held layers must survive');
    assert.equal(audio.voices.size,expected,'only new plan and live layers');
  }
  ctx.currentTime=.022;ctx.flush();
  assert.equal(audio.voices.size,expected,'old onended callbacks cannot remove the new plan');
  const rates=ctx.sources.slice(0,layers).map(src=>src.playbackRate);
  const bases=rates.map(rate=>rate.events[0][1]);
  s.control(t,{type:'bend',value:4096},false);
  rates.forEach((rate,i)=>near(rate.events.at(-1)[1]/bases[i],2**(1/12)));
  s.stop(false);assert.equal(audio.voices.size,layers);
  s.noteOff('held');ctx.currentTime=20;ctx.flush();
  assert.equal(audio.voices.size,0);
});

test('复音预算 · 到期和释放尾音先让位，其次回放，最后才是实按键',()=>{
  const {p,t}=one(),{audio,ctx}=prepare(p);
  t.tone={release:500};
  const attack=(duration=20,playback=true)=>audio.play(t,60,88,0,duration,playback);
  audio.play(t,60,88);
  const [held]=audio.voices;
  for(let k=0;k<141;k++)attack();
  attack(.02);attack(.55);
  const [,first]=audio.voices,[expired,tail]=[...audio.voices].slice(-2);
  assert.equal(audio.voices.size,144);
  ctx.currentTime=.7;
  assert.ok(expired.until<ctx.currentTime && tail.until>ctx.currentTime);
  attack();
  assert.ok(!audio.voices.has(expired) && audio.voices.has(tail));
  attack();
  assert.ok(!audio.voices.has(tail) && audio.voices.has(first));
  attack();
  assert.ok(!audio.voices.has(first) && audio.voices.has(held));
  assert.equal(held.until,Infinity);assert.equal(audio.voices.size,144);
  // A spent one-shot encountered mid-note must not steal a real layer.
  const before=[...audio.voices];
  audio.play(t,60,90,.7,1,true,undefined,undefined,'0:120',60);
  assert.equal(audio.voices.size,144);
  assert.ok(before.every(v=>audio.voices.has(v)));
});

test('预排取消 · 还没响的攻击在停止时从零保持，后续回调不再发送自动化',()=>{
  const p=imported(256,1),t=p.tracks[0];
  t.notes[0].startTime=.01;
  const {audio,ctx,seek,session:s}=prepare(p,{log:true});
  seek(0);assert.ok(ctx.sources.every(n=>n.at>0 && n.at<.012));
  s.stop();
  assert.equal(audio.voices.size,0);
  const amps=ctx.nodes.filter(n=>n.gain?.events.some(e=>e[0]==='cancel' && e[2]===0));
  assert.equal(amps.length,ctx.sources.length);
  for(const amp of amps){
    assert.equal(amp.gain.value,0,'A source rounding its first sample down must never use unity gain');
    const last=amp.gain.events.slice(-3);
    assert.deepEqual(last.map(e=>e.slice(0,3)),[['cancel',0,0],['initial',0,0],['target',0,0]]);
  }
  const calls=ctx.params;
  ctx.currentTime=.005;audio.advanceAutomation?.(.005,.25);
  assert.equal(ctx.params,calls);
});

test('预排上限 · 组内切音和实时全静音不会延长已有释放尾部，节拍器正常回收',()=>{
  const {p,t}=one('128:0'),{audio,ctx}=prepare(p);
  t.tone={release:100};
  audio.play(t,46,92,0,.2,true);
  const open=[...audio.voices];assert.ok(open.length && open.every(v=>v.group));
  ctx.currentTime=.294;audio.play(t,42,90,.294,.1,true);
  assert.ok(open.every(v=>v.until<=.3000001 && !audio.voices.has(v)));
  assert.ok(audio.voices.size>0);audio.tick(.37,true);
  audio.silence(true);assert.equal(audio.voices.size,0);
});

test('大编制乐段 · 六个随附工程的最大持续音重叠拍，反复定位保持每个实按层与全部回放层',()=>{
  for(const id of ['gaelic','don-juan','mahler-viii','mahler-finale','rite-augurs','winter-wind']){
    const p=shelf(id),{session:s,audio,seek,ctx}=prepare(p);
    const edges=p.tracks.flatMap(t=>t.notes.flatMap(n=>[[n.startTime,1],[n.endTime,-1]]))
      .sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let peak=0,beat=0,total=0;
    for(const [b,d] of edges)if((total+=d)>peak){peak=total;beat=b;}
    assert.ok(peak>=20,id);
    const live=P.track('0:0',0);
    s.noteOn('held',60,84,live);
    const held=[...audio.voices];assert.equal(held.length,1,id);
    ctx.currentTime=45;seek(beat);
    const layers=audio.voices.size,notes=s.playing.map(e=>e.n);
    assert.ok(layers>20 && layers<144 && notes.length>=peak,id);
    for(let k=0;k<6;k++){
      seek(beat);
      assert.equal(audio.voices.size,layers,id);
      assert.ok(audio.voices.has(held[0]),id);
      assert.deepEqual(s.playing.map(e=>e.n),notes,id);
    }
    s.stop();s.allOff();ctx.currentTime+=15;ctx.flush();
    assert.equal(audio.voices.size,0,id);
  }
});
