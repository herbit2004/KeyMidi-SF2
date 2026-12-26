'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),C=require('../js/chords'),Session=require('../js/session'),Midi=require('../js/midi');
const mark=(start,end,symbol,extra={})=>({start,end,symbol,...extra});
const note=(midiNote,startTime=0,length=1,velocity=78)=>({midiNote,startTime,endTime:startTime+length,velocity});
const span=(at,length,...pcs)=>pcs.map(n=>note(n,at,length));
const session=p=>new Session({silence(){}},()=>{},()=>{},p);

test('v2.26 · Tonal extensions, slash bass, enharmonic spelling and strict label parsing',()=>{
  for(const [symbol,bass,tones] of [['C/E',4,[0,4,7]],['D/F♯',6,[2,6,9]],['Cmaj9/E',4,[0,4,7,11,2]],
    ['C6/9/E',4,[0,4,7,9,2]],['C13',0,[0,4,7,10,2,9]],['F#ø7',6,[6,9,0,4]],['C/Bb',10,[0,4,7]]]){
    const d=C.describe(symbol);assert.equal(d.low,bass);assert.deepEqual(d.tones,tones);assert.ok(d.pcs.has(bass));
  }
  assert.equal(C.describe('Am/C').inversion,1);
  assert.equal(C.describe('N.C.').silent,true);
  for(const invalid of ['','A<script>','Afoobar','XX','?1',{},'C/G1','C'.repeat(50)])assert.throws(()=>C.describe(invalid));
  assert.throws(()=>C.parse([mark(0,2,'C'),mark(1,3,'Dm')]));
  assert.throws(()=>C.parse([mark(0,1,'C',{candidates:['C','X']})]));
  assert.throws(()=>C.parse([mark(-1,1,'C')]));
});

test('v2.26 · Tonal ambiguity, incomplete harmony, muted notes, percussion and detached selection analysis',()=>{
  const p=P.create(),t=p.tracks[0];
  t.notes=[...span(0,2,60,64,67,69),...span(2,2,60,67),...span(4,2,59,62,65,67),note(49,4,.02),
    {...note(45,4,2),muted:true},note(55,4,2,0),note(70,6,1)];
  p.tracks.push(P.track('128:0',1,{notes:[note(38,0,8)]}),P.track('0:0',2,{channel:9,notes:[note(36,0,8)]}),
    P.track('0:0',3,{chordPart:C.settings(),notes:[note(48,0,6)]}));
  const raw=JSON.stringify(p),list=C.analyze(p);
  assert.deepEqual(list[0].candidates,['C6','Am7/C']);assert.equal(list[0].uncertain,true);
  assert.equal(list[1].uncertain,true);assert.ok(list[1].candidates.length>1);
  assert.equal(list[2].symbol,'G7/B');assert.equal(list[3].symbol,'?');
  assert.equal(JSON.stringify(p),raw);
  const sel=new Set(t.notes.slice(0,3));
  assert.deepEqual(C.analyze(p,{start:.5,end:1.5,selected:sel}),[mark(.5,1.5,'C')]);
  assert.deepEqual(C.analyze(p,{tracks:new Set([p.tracks[1]])}),[]);
});

test('v2.26 · Auto catches off-grid changes, excludes pedal tails and respects transposition and meter changes',()=>{
  const p=P.create(),t=p.tracks[0];
  t.transpose=2;t.notes=[...span(0,1,60,64,67),...span(1,3,62,65,69),...span(4,1.5,65,69,72),...span(5.5,1.5,67,71,74)];
  Object.assign(t.notes[0],{endTime:6,tail:5});
  p.meters=[{beat:4,beatsPerMeasure:6,denominator:8}];
  const list=C.analyze(p);
  assert.deepEqual(list,[mark(0,1,'D'),mark(1,4,'Em'),mark(4,5.5,'G'),mark(5.5,7,'A')]);
  assert.equal(C.at(list,1).symbol,'Em');assert.equal(C.at(list,7),undefined);
  assert.deepEqual(C.analyze(p,{start:4.2,end:5.75,mode:'beat'}),[mark(4.2,5.5,'G'),mark(5.5,5.75,'A')]);
  assert.throws(()=>C.analyze(p,{start:0,end:1e7,mode:'beat'}),/long/);
});

test('v2.26 · Region overlays preserve outside material and manual markers, including a marker spanning both edges',()=>{
  const a=mark(0,8,'C'),b=mark(8,12,'F',{manual:true}),c=mark(12,16,'G');
  const next=C.replace([a,b,c],4,14,[mark(4,14,'Am')]);
  assert.deepEqual(next,[mark(0,4,'C'),mark(4,8,'Am'),b,mark(12,14,'Am'),mark(14,16,'G')]);
  assert.deepEqual(C.replace([b],8.5,10,[mark(8.5,10,'D')]),[b]);
  assert.deepEqual(C.replace([b],8.5,10,[mark(8.5,10,'D')],false),
    [mark(8,8.5,'F',{manual:true}),mark(8.5,10,'D'),mark(10,12,'F',{manual:true})]);
  assert.deepEqual(C.edit([a],null,mark(2,4,'D/F#')),[mark(0,2,'C'),mark(2,4,'D/F#',{manual:true}),mark(4,8,'C')]);
  assert.deepEqual(C.edit([a,b],a,null),[b]);
  assert.deepEqual(a,mark(0,8,'C'));
});

test('v2.26 · Moving shared edges is reversible and cannot erase a neighbor',()=>{
  const chords=[mark(0,2,'C'),mark(2,4,'F'),mark(4,8,'G7')];
  const resize=C.drag(chords,chords[1],'end',.5);
  assert.equal(resize[1].end,4.5);assert.equal(resize[2].start,4.5);assert.equal(chords[2].start,4);
  const start=C.drag(chords,chords[1],'start',-.75);
  assert.equal(start[1].start,1.25);assert.equal(start[0].end,1.25);
  const moved=C.drag(chords,chords[1],'move',42);
  assert.equal(moved[1].end-moved[1].start,2);
  assert.ok(moved[2].end>moved[2].start);assert.equal(moved[2].start,moved[1].end);
  assert.equal(C.parse(moved).length,3);
});

test('v2.26 · Six backing patterns honor slash bass, rests, uncertainty, meter, gate and local voice leading',()=>{
  const p=P.create();
  p.meters=[{beat:4,beatsPerMeasure:6,denominator:8}];
  p.chords=[mark(0,2,'C/E'),mark(2,4,'Fmaj7'),mark(4,7,'G7/B'),mark(7,8,'N.C.'),mark(8,9,'Am',{uncertain:true}),mark(9,10,'?')];
  for(const style of Object.keys(C.styles)){
    const o={style,velocity:86,gate:89},notes=C.generate(p,p.chords,o);
    assert.deepEqual(notes,C.generate(p,p.chords,o));
    assert.ok(notes.length>=3);
    assert.equal(notes[0].midiNote%12,4,style);
    for(const n of notes){
      const chord=C.at(p.chords,n.startTime);
      assert.ok(n.startTime<7&&n.endTime>n.startTime&&n.endTime<=chord.end+1e-8);
      assert.ok(C.describe(chord.symbol).pcs.has(n.midiNote%12),style+' '+n.midiNote);
      assert.ok(Number.isInteger(n.velocity)&&n.velocity>=1&&n.velocity<=127);
    }
    const extra=C.generate(p,p.chords,{...o,includeUncertain:true});
    assert.ok(extra.some(n=>n.startTime===8));assert.ok(extra.every(n=>n.startTime<9));
  }
  const a=C.voices(C.describe('C')),b=C.voices(C.describe('Fmaj7'),a);
  assert.ok(b.includes(60)&&b.includes(64));assert.ok(Math.abs(a.at(-1)-b.at(-1))<5);
  assert.throws(()=>C.generate(p,[mark(0,1e7,'Dm')],{style:'broken'}),/long/);
});

test('v2.26 · Linked changes update only chosen generated tracks and share a single undo step',()=>{
  const p=P.create();p.tracks[0].notes=[note(52)];
  p.chords=[mark(0,4,'C')];
  const s=session(p),part=C.makePart(p,{style:'bass',linked:true}),manual=C.makePart(p,{style:'broken',linked:true});
  C.write(s,part);C.write(s,manual);
  const raw=s.snapshot().data,plain=p.tracks[0].notes,priorPart=part.notes,priorManual=manual.notes;
  const count=s.undoList.length;
  const change=C.change(s,[mark(0,4,'Dm')],new Set([part]));
  assert.equal(change.updated,1);assert.notEqual(part.notes,priorPart);assert.equal(part.notes[0].midiNote%12,2);
  assert.equal(manual.notes,priorManual);assert.equal(manual.chordPart.linked,false);assert.equal(p.tracks[0].notes,plain);
  assert.equal(s.undoList.length,count+1);
  s.history();assert.equal(s.snapshot().data,raw);
  const edited=s.p.tracks[2];edited.notes[0].velocity=24;s.commit();
  assert.equal(C.pristine(s.p,edited),false);
  const result=C.change(s,[mark(0,4,'G')]);assert.deepEqual(result.skipped,[edited]);
  assert.equal(edited.notes[0].velocity,24);assert.equal(edited.chordPart.linked,false);
  assert.throws(()=>C.write(s,C.makePart(s.p),s.p.tracks[0]),/changed/);
});

test('v2.26 · Project JSON retains annotations, alternatives and playback settings. SMF carries real note events',()=>{
  const p=P.create();p.chords=[mark(0,2,'Am/C',{manual:true,candidates:['Am/C','C6']}),mark(2,4,'G9')];
  p.tracks.push(C.makePart(p,{style:'piano',linked:true,velocity:72,gate:85}));
  const restored=P.parse(JSON.parse(P.json(p)));
  assert.deepEqual(restored.chords,p.chords);
  assert.deepEqual(restored.tracks[1].chordPart,p.tracks[1].chordPart);
  assert.ok(C.pristine(restored,restored.tracks[1]));
  const reloaded=Midi.read(Midi.write(restored).buffer,'Test').project;
  assert.equal(reloaded.tracks.reduce((n,t)=>n+t.notes.length,0),p.tracks[1].notes.length);
  assert.throws(()=>P.parse({...p,chords:[mark(0,1,'<b>')]}));
  assert.throws(()=>P.parse({...p,tracks:[{...p.tracks[0],chordPart:{style:'invalid'}}]}));
});

test('A new bar leaves a rest in a linked accompaniment, without regenerating hand edits',()=>{
  const B=require('../js/global-time'),R=require('../js/midi-region');
  const p=P.create();p.chords=[mark(0,8,'Fmaj7')];
  const a=C.makePart(p,{style:'moving',linked:true}),b=C.makePart(p,{style:'piano',linked:true});
  p.tracks.push(a,b);b.notes[0].velocity=19;
  const q=B.edit(p,B.plan(p,{action:'insert',bar:2,count:1})).project;
  assert.deepEqual(q.chords.map(c=>[c.start,c.end]),[[0,4],[8,12]]);
  assert.ok(!q.tracks[1].notes.some(n=>n.startTime>=4&&n.startTime<8));
  assert.ok(C.pristine(q,q.tracks[1]));assert.ok(q.tracks[1].chordPart.linked);
  assert.ok(!q.tracks[2].chordPart.linked);assert.equal(q.tracks[2].notes[0].velocity,19);
  const imported=R.plan(P.create(),p,{tracks:[a],at:4}).tracks[0];
  assert.ok(!imported.chordPart);assert.equal(imported.notes.length,a.notes.length);
  assert.equal(a.chordPart.linked,true);
});
