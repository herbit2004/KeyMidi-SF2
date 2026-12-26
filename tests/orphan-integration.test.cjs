'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const R=require('../js/midi-region'),G=require('../js/global-time'),X=require('../js/expression');
function fixture(){
  const chunk=body=>[77,84,114,107,0,0,0,body.length+4,...body,0,255,47,0];
  const raw=[77,84,104,100,0,0,0,6,0,1,0,3,0,96,
    ...chunk([0,255,81,3,7,161,32]),
    ...chunk([0,192,0,0x83,0,144,60,80,96,128,60,23,0,128,60,64]),
    ...chunk([0,193,4,0,145,61,90,96,129,61,34,0,129,61,67])];
  return M.read(Uint8Array.from(raw).buffer,'Fixture').project;
}
const beats=p=>(p.smf?.orphanOffs||[]).map(e=>e.beat);
const exported=p=>M.read(M.write(p,1).buffer).project;
test('Orphan Note Off · global bar insert/delete follow original beat, deleting a bar removes its release',()=>{
  const p=fixture(),edit=(q,action)=>G.edit(q,G.plan(q,{action,bar:2,count:1})).project;
  const shifted=edit(p,'insert');
  assert.deepEqual(beats(p),[1,5]);assert.deepEqual(beats(shifted),[1,9]);
  assert.deepEqual(beats(exported(shifted)),[1,9]);
  assert.deepEqual(beats(exported(edit(shifted,'delete'))),[1,5]);
  assert.deepEqual(beats(exported(edit(p,'delete'))),[1]);
});
test('Orphan Note Off · no leakage into per-track archives, selected tracks, notes, or time slices',()=>{
  const p=fixture(),before=JSON.stringify(p);
  const projections=[R.pick(p,[p.tracks[0]]),R.cut(p,{start:0,end:6}),R.selection(p,p.tracks[0].notes)];
  for(const q of projections){
    assert.deepEqual(beats(q),[]);
    const data=M.exchange(q);
    assert.ok(data.warnings.some(w=>w.includes('孤立抬键')));
    assert.deepEqual(beats(exported(data.project)),[]);
  }
  const zip=R.exportParts(p);
  assert.equal(zip.length,2);
  for(const part of zip){
    assert.ok(part.warnings.some(w=>w.includes('孤立抬键')));
    assert.deepEqual(beats(exported(part.project)),[]);
  }
  assert.equal(JSON.stringify(p),before);
});
test('Orphan Note Off · actual MPE projection strips file-only releases before allocating channels',()=>{
  const p=fixture();
  p.tracks[0].notes[0].expression={range:12,points:[{type:'pressure',at:.5,value:2147483648}]};
  const before=JSON.stringify(p);
  for(const data of [M.exchange(p),X.render(p),X.render(p,{mode:'basic'})]){
    assert.deepEqual(beats(data.project),[]);
    assert.ok(data.warnings.some(w=>w.includes('孤立抬键')));
  }
  assert.deepEqual(beats(exported(p)),[]);
  assert.equal(JSON.stringify(p),before);
});
