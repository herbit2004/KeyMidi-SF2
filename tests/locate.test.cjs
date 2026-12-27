'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {P,prepare,note,cc}=require('./playback-harness.cjs');
const Port=require('../js/devices'),Check=require('../js/midi-check');

function setup(){
  const p=P.create(),t=p.tracks[0];t.patch='0:0';t.channel=0;t.notes=[note(60,0,8)];
  t.events=[cc(0,11,100),cc(5,11,26)];p.range={start:1,end:2};
  const h=prepare(p),s=h.session,sent=[],notice=[];
  s.notify=text=>notice.push(text);
  s.output=new Port({send:d=>sent.push(d)},msg=>{throw Error(msg);});s.loop=true;
  return {...h,s,sent,notice};
}

for(const running of [true,false]){
  test('Locate '+(running?'during playback':'at rest')+' · outside A–B, retain range and follow the actual CC11 target',()=>{
    const {s,seek,sent,notice}=setup();
    if(running)seek(1);
    sent.length=0;
    const data=s.snapshot().data,scan=Check.create(s);
    while(!scan.done)scan.advance();
    const change=scan.result.curves[0].change;
    assert.equal(change.beat,5);assert.equal(sent.length,0);
    s.seek(change.beat,{jump:true});
    assert.equal(s.beat,5);assert.equal(s.loop,false);
    assert.equal(s.snapshot().data,data);assert.equal(s.undoList.length,0);
    assert.equal(notice.length,1);
    if(running){
      assert.equal(s.anchorBeat,5);
      assert.equal(s.cycling,false);
      assert.equal(sent.filter(d=>d[0]===144).length,1);
      assert.equal(sent.filter(d=>d[0]===176&&d[1]===11).at(-1)?.[2],26);
    }else assert.equal(sent.length,0);
  });
}
test('Locate · respect A, exclude B, preserve ordinary seeks and guard recording',()=>{
  const {s,seek,notice}=setup();seek(1.5);
  for(const beat of [1,1.3,2-1/480]){
    s.seek(beat,{jump:true});
    assert.equal(s.anchorBeat,beat);assert.ok(s.loop&&s.cycling);
  }
  s.seek(5);assert.equal(s.anchorBeat,1);assert.ok(s.loop&&s.cycling);
  s.recording=true;
  s.seek(2,{jump:true});assert.equal(s.anchorBeat,1);assert.ok(s.loop&&s.cycling);
  s.recording=false;assert.equal(notice.length,0);
  s.seek(2,{jump:true});assert.equal(s.anchorBeat,2);assert.ok(!s.loop&&!s.cycling);
  s.loop=true;s.seek(.9,{jump:true});assert.equal(s.anchorBeat,.9);assert.ok(!s.loop&&!s.cycling);
  delete s.p.range;s.loop=true;s.seek(.2,{jump:true});assert.equal(s.beat,.2);assert.ok(s.loop);
  assert.equal(notice.length,2);
});
test('Locate · an active exercise retains its own navigation limits',()=>{
  const {s,notice}=setup();s.loop=false;
  s.practice={range:{start:1,end:2},locate:x=>Math.max(1,Math.min(2-1e-8,x))};
  s.seek(1.8,{jump:true});assert.equal(s.beat,1.8);assert.equal(notice.length,0);
  const id=s.viewSeek;
  for(const b of [.5,2,60]){
    assert.equal(s.seek(b,{jump:true}),false);
    assert.equal(s.beat,1.8);assert.equal(s.viewSeek,id);
  }
  assert.equal(notice.length,3);
  s.seek(.5);assert.equal(s.beat,1);
  assert.ok(s.practice);assert.deepEqual(s.p.range,{start:1,end:2});
});
