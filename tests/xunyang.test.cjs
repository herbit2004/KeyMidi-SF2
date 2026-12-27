'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=require('../js/project'),serialize=require('../tools/score.cjs');
const setting=require('../js/xunyang'),source=require('../js/xunyang-score');
const file=fs.readFileSync(path.join(__dirname,'../songs/xunyang.json'),'utf8');
const p=P.parse(JSON.parse(file)),c=P.clock(p),seconds=c.seconds;
test('Xunyang · the ten headings from pages 15–21 produce exactly the published arrangement',()=>{
  assert.equal(file,serialize(setting));
  assert.deepEqual(source.map(s=>s.page),[15,15,16,16,17,17,18,19,20,20]);
  assert.deepEqual(p.sections.map(s=>s.start/4+1),[1,16,36,48,68,88,116,152,178,192]);
  assert.deepEqual(p.sections.map(s=>s.name),source.map(s=>s.title));
  assert.equal(p.midiEnd,225*4);
  assert.ok(seconds(p.midiEnd)>570&&seconds(p.midiEnd)<571);
  assert.equal(p.folders.length,4);
  assert.deepEqual(p.tracks.map(t=>t.patch),[15,106,107,46,75,73,41,49,42,48,45,116].map((v,i)=>(i===9?'128:':'0:')+v));
});
test('Xunyang · meter, long vowels, grace notes and broken attacks',()=>{
  const read=txt=>setting.line(txt.split(' ')).map(n=>[n.pitch,n.at,n.end]);
  assert.deepEqual(read('四 - 凡六 _'),[[59,0,2],[67,2,2.5],[69,2.5,3]]);
  assert.deepEqual(read('五.仕 ^仜伬 -'),[[71,0,.75],[74,.75,1],[78,1,1.115],[76,1.115,3]]);
  assert.throws(()=>read('_ -'));
  assert.throws(()=>read('上 ？'));
  const body=p.tracks[0].notes;
  for(const strike of p.tracks[11].notes.filter(n=>n.startTime<13)){
    assert.ok(body.some(n=>Math.abs(n.startTime-strike.startTime)<.012));
  }
  const clusters=body.filter(n=>n.startTime>=13&&n.startTime<15);
  assert.deepEqual(clusters.map(n=>n.midiNote),[62,62,62,62,62]);
  for(const [i,ms] of [0,119,212,298,372].entries()){
    const target=c.beat(seconds(13)+(ms+3)/1000);
    assert.ok(Math.abs(clusters[i].startTime-target)<=.500001/p.ppq);
  }
  assert.ok(seconds(clusters.at(-1).endTime)-seconds(clusters.at(-1).startTime)>.8);
  assert.equal(body.at(-1).midiNote,57);
});
test('Xunyang · clean attacks, connected breaths and no pitch left behind at phrase ends',()=>{
  for(const t of p.tracks){
    const last=new Map();
    for(const n of t.notes){
      assert.ok(n.startTime>=0&&n.endTime<=p.midiEnd);
      assert.ok(seconds(n.endTime)-seconds(n.startTime)>.032);
      assert.ok((last.get(n.midiNote)??-1)<n.startTime);
      last.set(n.midiNote,n.endTime);
    }
    const pb=t.events.filter(e=>e.type==='bend');
    if(!pb.length)continue;
    assert.equal(pb.at(-1).value,0);
    for(const e of pb)assert.equal(t.notes.filter(n=>n.startTime<=e.beat&&n.endTime>=e.beat).length,1);
  }
  for(const i of [4,5,6,8]){
    const events=p.tracks[i].events;
    assert.ok(events.filter(e=>e.type==='cc'&&e.number===11).length>450);
  }
});
