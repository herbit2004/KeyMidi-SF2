'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Diff=require('../js/revision-diff'),Project=require('../js/project'),sample=require('./sample');
const note=(midiNote,startTime,velocity=95)=>({midiNote,startTime,endTime:startTime+.5,velocity});
test('Reordering duplicate notes, played flags and timestamps do not generate a false revision',()=>{
  const a=sample(),b=structuredClone(a);
  a.timestamp=123;b.timestamp=456;
  a.tracks[0].notes.push(note(60,0),note(60,0));b.tracks[0].notes.push(note(60,0),note(60,0));
  for(const t of b.tracks)t.notes.reverse().forEach(n=>n.played=true);
  const original=JSON.stringify(b);
  assert.deepEqual(Diff.compare(a,b),{tracks:[],project:[],totals:{added:0,removed:0,changed:0,events:0}});
  assert.equal(JSON.stringify(b),original);
});
test('Pitch, dynamics, duration, short moves, pedal tails and remote replacements are distinguished',()=>{
  const a=[note(48,0),note(48,0),note(55,1),note(61,2),note(74,3),note(77,4),note(88,5)];
  const b=[note(48,0,90),note(48,0),note(56,1),{...note(61,2),endTime:3},note(74,3.25),{...note(77,4),tail:.3},note(88,10)];
  const change=Diff.difference(a,b);
  assert.deepEqual([change.added,change.removed,change.changed],[1,1,5]);
  assert.equal(change.samples.length,6);
  const reversed=Diff.difference(b,a);
  assert.deepEqual([reversed.added,reversed.removed,reversed.changed],[1,1,5]);
});
test('Track moves, new and removed tracks, CC edits, mixer and reference changes have stable summaries',()=>{
  const a=sample(),b=structuredClone(a);a.tracks[0].name=b.tracks[0].name='Custom';
  const cc={type:'cc',beat:1,number:7,value:77};
  a.tracks[0].events=[cc];b.tracks[0].events=[{...cc,value:92},{...cc,beat:3}];
  b.tracks[0].level=.66;b.tracks[0].name='New name';
  b.bpm=117;b.reference={name:'file.wav',offset:.2};
  [b.tracks[0],b.tracks[1]]=[b.tracks[1],b.tracks[0]];
  b.tracks.push(Project.track('0:41',4,{notes:[note(97,1)]}));
  const diff=Diff.compare(a,b);
  assert.deepEqual(diff.project.map(x=>x.key),['bpm','reference']);
  assert.equal(diff.tracks.length,3);assert.equal(diff.totals.events,2);
  assert.equal(diff.tracks[1].i,0);assert.equal(diff.tracks[1].j,1);
  assert.deepEqual(diff.tracks[1].changes.map(x=>x.key),['order','name','level']);
  assert.equal(diff.tracks.at(-1).i,-1);assert.equal(diff.totals.added,1);
  const reverse=Diff.compare(b,a);
  assert.equal(reverse.tracks.at(-1).j,-1);assert.equal(reverse.totals.removed,1);
});
test('Inserting a new track before unchanged tracks and changing archived takes avoid note inflation',()=>{
  const a=sample(),b=structuredClone(a);
  b.tracks.unshift(Project.track('0:27',1));b.tracks[1].takes=[{versions:[{notes:[note(60,0)]}]}];
  const result=Diff.compare(a,b);
  assert.equal(result.tracks.length,2);
  assert.equal(result.tracks[1].changes[0].key,'takes');
  assert.equal(Diff.count(result.totals),0);
});
test('Large repeated phrases preserve multiplicity and bound example output',()=>{
  const a=Array.from({length:12500},(_,i)=>note(60,i/4)),b=a.map(n=>({...n,velocity:n.velocity-1}));
  const result=Diff.difference(a,b);
  assert.equal(result.changed,a.length);assert.equal(result.samples.length,6);
});
