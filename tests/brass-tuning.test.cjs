'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {P,prepare,sf}=require('./playback-harness.cjs');
const hz=k=>440*2**((k-69)/12);
function render(patch,key,{custom=false,offline=false,tuning=0,elapsed=0,playback=true}={}){
  const {ctx,audio}=prepare(P.create(),{log:true,offline});
  // Same bytes imported separately must retain their actual generator values.
  if(custom)audio.builtin=null;
  const t=P.track(patch,0,{detune:tuning});
  const regions=sf.match(sf.index.get(patch),key,89);
  audio.play(t,key,89,0,2,playback,regions,undefined,patch,elapsed);
  assert.equal(ctx.sources.length,regions.length);
  return regions.map((r,i)=>{
    const s=ctx.sources[i],rate=s.playbackRate.events[0][1];
    return {id:r.sample.index,rate,hz:rate/(s.loopEnd-s.loopStart),
      expected:r.sample.rate/s.buffer.sampleRate*2**(((key-r.root)*r.scale+r.tune+tuning)/1200)};
  });
}
for(const [key,playback,offline,elapsed,tuning] of [[74,true,false,0,0],[75,true,true,0,0],[75,true,false,.28,-18],[75,false,false,0,17]]){
  test('TimGM horn · correct one detuned layer without retuning the other three · '+[key,playback,offline,elapsed,tuning],()=>{
    const layers=render('0:60',key,{playback,offline,elapsed,tuning});
    assert.equal(layers.length,4);
    const actual=layers.find(v=>v.id===217).hz;
    assert.ok(Math.abs(actual-hz(key)*2**(tuning/1200))<.02,'sustained frequency '+actual);
    for(const layer of layers)if(layer.id!==217)assert.ok(Math.abs(layer.rate-layer.expected)<1e-9);
  });
}
test('TimGM · six-frame brass cycles across presets, custom bank and adjacent keys stay independent',()=>{
  for(const [program,key] of [[57,96],[58,98],[59,98],[60,98],[61,95],[62,96],[63,98]]){
    const patch='0:'+program,cycles=render(patch,key).filter(v=>[201,217,484].includes(v.id));
    assert.equal(cycles.length,program===60?2:1);
    for(const cycle of cycles)assert.ok(Math.abs(1200*Math.log2(cycle.hz/hz(key)))<2.1);
    for(const layer of render(patch,key,{custom:true}))assert.ok(Math.abs(layer.rate-layer.expected)<1e-9);
  }
  for(const layer of render('0:60',72))assert.ok(Math.abs(layer.rate-layer.expected)<1e-9);
  assert.equal(sf.index.get('0:60').regions.find(r=>r.sample.index===217).tune,-21);
});
