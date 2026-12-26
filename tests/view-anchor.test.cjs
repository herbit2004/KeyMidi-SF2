'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Follow=require('../js/follow');
test('The same playhead survives a change of gutter without copying the source zoom',()=>{
  for(const w of [234,324,477,980,1440])for(const zoom of [1,8,31,63,160]){
    const clip=(w-24)/48,at=210;
    const point=Follow.anchor(at-24,48,at,12,clip,w);
    assert.equal(point.beat,at);
    const gutter=w<460?67:130;
    const left=Follow.land(point,gutter,zoom,w);
    const x=gutter+(at-left)*zoom;
    assert.ok(left>=0&&x>=gutter-1e-7&&x<=w+1e-7);
    if(left>0)assert.ok(Math.abs(x-w*.5)<1e-7);
  }
});
test('A manual browse or out-of-frame playhead carries its viewed range, a selected clip carries its visible portion',()=>{
  assert.equal(Follow.anchor(80,32,92,12,20,664,true).beat,96);
  assert.equal(Follow.anchor(80,32,225,12,20,664).beat,96);
  assert.equal(Follow.anchor(80,32,84,12,20,664,false,{start:105,end:120}).beat,108.5);
  assert.equal(Follow.anchor(80,32,106,12,20,664,false,{start:105,end:120}).beat,106);
  assert.equal(Follow.anchor(80,32,92,12,20,664,false,{start:200,end:204}).beat,92);
  assert.equal(Follow.land(Follow.anchor(0,32,0,12,20,664),130,32,664),0);
  assert.equal(Follow.anchor(0,32,0,12,20,0),null);
});
