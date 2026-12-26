'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const M=vm.runInNewContext(fs.readFileSync(require.resolve('../js/audio'),'utf8')+'\nMasterMix');

test('Master bus · scenes are complete, quantised and independent of transport levels',()=>{
  assert.equal(new Set(M.knobs.map(k=>k[0])).size,18);
  for(const f of Object.values(M.scenes)){
    assert.equal(Object.keys(f).length,18);
    for(const [key,,,min,max,step] of M.knobs){
      assert.ok(Number.isFinite(f[key])&&f[key]>=min&&f[key]<=max,key);
      assert.ok(Math.abs(f[key]/step-Math.round(f[key]/step))<1e-7,key);
    }
    const loaded=M.load(JSON.parse(JSON.stringify(f)),{click:-52,volume:.32});
    assert.equal(loaded.click,-52);assert.equal(loaded.volume,.32);
    for(const k in f)assert.equal(loaded[k],f[k]);
  }
});
test('Master bus · inherited levels, old dry curves and invalid filter settings',()=>{
  const prev={...M.scenes.chamber,volume:.5,click:-28};
  const legacy=M.load({room:.2,feedback:.33,volume:.8},prev);
  assert.equal(legacy.room,.2);assert.equal(legacy.feedback,.33);
  for(const [k,v] of Object.entries(M.scenes.legacy))if(!['room','feedback'].includes(k))assert.equal(legacy[k],v);
  assert.equal(legacy.volume,.8);assert.equal(legacy.click,-28);
  assert.equal(M.load(null,prev).width,M.scenes.natural.width);
  const bad=M.load({width:12,cut:-10,attack:NaN,release:'1',gain:10,trim:77,click:-100});
  assert.equal(bad.width,1.5);assert.equal(bad.cut,0);assert.equal(bad.attack,.002);
  assert.equal(bad.release,.16);assert.equal(bad.click,-60);assert.equal(bad.trim,12);assert.ok(!('gain' in bad));
});
