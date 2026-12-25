'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
global.Tonal=require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/tonal.min.js'),'utf8')+'\nTonal');
const H=require('../js/harmony');
const read=notes=>H.headline(H.identify(notes));
test('真实 Tonal 浏览器包 · 转位按最低音去重，根音与低音分开',()=>{
  assert.equal(read([72,64,60,67,76]),'C');
  assert.equal(read([64,67,72]),'C/E');
  assert.equal(read([60,64,55]),'C/G');
  assert.equal(read([59,62,65,67]),'G7/B');
  assert.equal(read([60,64,67,70]),'C7');
  assert.equal(read([60,64,69]),'Am/C');
});
test('转位歧义和省略音不会给出单一确定答案',()=>{
  for(const pitches of [[60,64,67,69],[60,65,67],[60,63,66,69],[64,68,72]]){
    const info=H.identify(pitches);
    assert.equal(info.kind,'ambiguous');
    assert.match(H.headline(info),/ · /);
    assert.equal(H.optionsFor('C',info).contextual,false);
  }
  assert.match(read([60,64,67,69]),/C6 · Am7\/C/);
  assert.equal(H.identify([60,60,72]).kind,'note');
  assert.equal(H.identify([60,67,72]).kind,'partial');
  assert.equal(H.identify([60,64,70]).kind,'partial');
  assert.match(read([60,64,70]),/\?/);
  assert.equal(read([60,67,70]),'待确认');
  assert.equal(read([]),'—');
});
const piano={patch:'0:0',level:1}, drums={patch:'128:0',level:1};
const live=(pitch,held=false,track=piano)=>({track,pitch,held});
test('延音单列，旧和声不挤掉新按键，踏板松开后恢复，鼓与回放独立',()=>{
  const now=[live(64),live(67),live(72),live(38,false,drums)];
  const bass=[live(57,true)];
  const playback=[60,63,67].map(midiNote=>({t:piano,n:{midiNote}}));
  const analyze=events=>H.analyze(H.sources(events,playback,[],null),'C');
  const all=analyze(now.concat(bass));
  assert.deepEqual(all.map(i=>i.label),['演奏','含延音','回放']);
  assert.equal(H.headline(all[0]),'C/E');
  assert.equal(all[1].kind,'ambiguous');
  assert.equal(H.headline(all[2]),'Cm');
  assert.deepEqual(analyze(now).map(i=>i.label),['演奏','回放']);
  const partial=analyze([live(60),live(64),live(67,true)]);
  assert.equal(H.headline(partial[0]),'C');
  assert.equal(partial[0].label,'含延音');
  assert.equal(partial[1].kind,'partial');
  assert.equal(analyze([live(36,false,drums)])[0].label,'回放');
});
test('选区必须有共同响起的时段，忽略零力度和鼓组',()=>{
  const notes=[60,64,67,46,45].map((midiNote,i)=>({midiNote,startTime:0,endTime:1,velocity:i===3?0:99}));
  const owners=new Map(notes.map((n,i)=>[n,i===4?drums:piano]));
  const selected=()=>H.analyze(H.sources([],[],notes,owners),'C')[0];
  assert.equal(H.headline(selected()),'C');
  notes[1].startTime=1;notes[1].endTime=2;
  assert.equal(selected().kind,'disjoint');
});
test('调内建议覆盖 24 个调，歧义、缺音、调外和弦只给通用选项',()=>{
  for(const tonic of ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B']){
    for(const mode of ['','m']){
      const result=H.optionsFor(tonic+mode);
      assert.equal(result.options.length,3);
      for(const v of result.options){
        assert.ok(v.name && v.pitches.length===3);
        assert.ok(v.pitches.every(n=>Number.isInteger(n)&&n>=54&&n<=75));
      }
    }
  }
  const g=H.optionsFor('C',H.identify([59,62,65,67]));
  assert.equal(g.contextual,true);assert.equal(g.options[0].name,'C');
  assert.equal(H.optionsFor('C',H.identify([60,64,70])).contextual,false);
  assert.equal(H.optionsFor('C',H.identify([60,64,67,70])).contextual,false);
  assert.equal(H.optionsFor('C',H.identify([60,63,67])).contextual,false);
});

test('混音台移调后的实音与和弦建议一致，插入时反向换回卷帘音高',()=>{
  const t={...piano,transpose:2};
  const notes=[60,64,67].map(midiNote=>({midiNote,startTime:2,endTime:3,velocity:80}));
  const owners=new Map(notes.map(n=>[n,t]));
  const result=H.sources(notes.map(n=>live(n.midiNote,false,t)),notes.map(n=>({n,t})),notes,owners);
  assert.deepEqual(H.analyze(result,'D').map(H.headline),['D','D','D']);
  const chord=H.optionsFor('D').options[0];
  assert.deepEqual(H.inputNotes(chord,t).map(n=>n+t.transpose),chord.pitches);
  const moving=live(60,false,t);moving.soundingPitch=61;
  assert.deepEqual(H.sources([moving],[],[],owners).down,[61]);
  t.transpose=36;notes[0].midiNote=100;
  assert.equal(H.sources([],[],notes,owners).sel.length,2);
});
