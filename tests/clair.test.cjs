'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project'),SF2=require('../js/sf2');
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const Clair=require('../js/clair'),serialize=require('../tools/score.cjs');
const file=fs.readFileSync(path.join(__dirname,'../songs/clair.json'),'utf8');
const p=P.parse(JSON.parse(file)),[right,left]=p.tracks;
const c=P.clock(p),compiled=P.events.compile(p),end=324;
const tick=x=>Math.round(x*p.ppq),keyUp=P.events.keyUp;
const at=(bar,slot=0)=>(bar-1)*4.5+slot/4;
function notes(track,bar,slot){
  const b=at(bar,slot);
  if(slot==null)return track.notes.filter(n=>n.startTime>=b&&n.startTime<b+4.5);
  // Both hands can lead. Accommodate the written-out spread of a chord,
  // but keep the matching window below half a sixteenth on either side.
  return track.notes.filter(n=>Math.abs(n.startTime-b)<.11);
}
const pitches=(...args)=>notes(...args).map(n=>n.midiNote);
const chord=(...args)=>pitches(...args).sort((a,b)=>a-b);

test('Clair de lune · 1905 初版六页、72 小节和复拍节拍器',()=>{
  assert.equal(serialize(Clair),file);
  assert.deepEqual(P.parse(JSON.parse(P.json(p))),p);
  assert.equal(p.title,'Clair de lune');
  assert.deepEqual([p.key,p.beatsPerMeasure,p.denominator,p.clickClocks],['Db',9,8,36]);
  assert.deepEqual(c.keys.map(k=>[k.beat,k.key]),[[0,'Db'],[at(37),'E'],[at(43),'Db']]);
  assert.deepEqual([c.clickAt(.1),c.clickAt(1.51),c.clickAt(3.01)],[1.5,3,4.5]);
  assert.equal(compiled.end,end);assert.equal(c.locate(end-1/p.ppq).bar,72);
  assert.deepEqual(p.sections.map(s=>c.locate(s.start).bar),[1,9,15,19,27,37,43,51,59,66]);
  assert.ok(c.seconds(end)>285&&c.seconds(end)<316);
  assert.ok(p.tempos.filter(t=>t.beat%1.5!==0).length>180);
  for(const [i,t] of p.tempos.entries()){
    assert.ok(t.beat>(p.tempos[i-1]?.beat??0));
    assert.notEqual(t.bpm,p.tempos[i-1]?.bpm??p.bpm);
  }
  assert.ok(c.tempo(at(39)).bpm>c.tempo(at(27)).bpm);
  assert.ok(c.tempo(at(70)).bpm<c.tempo(at(1)).bpm);
  for(let bar=1;bar<=72;bar++)assert.ok(p.tracks.some(t=>notes(t,bar).length),'空小节 '+bar);
});

test('Clair de lune · 起句换气、和弦问答与再现的迟到高音',()=>{
  const seconds=n=>c.seconds(n.startTime);
  const onset=(track,b,x,k)=>seconds(notes(track,b,x).find(n=>n.midiNote===k));
  const v=(track,b,x,k)=>notes(track,b,x).find(n=>n.midiNote===k).velocity;
  // Let the first upper third emerge from the left-hand resonance, then
  // gather pace before the long E-flat, without restriking its tie.
  assert.ok(onset(right,1,4,80)-onset(left,1,2,68)>.7);
  // The soprano can arrive after the other hand without making a grace
  // note out of the lower key in the same right-hand third.
  for(const [bar,x,low,high] of [[1,4,77,80],[9,6,77,80],[51,6,89,92],[59,6,77,80]]){
    const spread=onset(right,bar,x,high)-onset(right,bar,x,low);
    assert.ok(spread>.01&&spread<.035,'右手和音应是一记触键 · '+bar);
  }
  assert.ok(v(right,51,6,92)<v(right,1,4,80));
  const first=onset(right,2,2,75),second=onset(right,2,4,77),third=onset(right,2,6,75);
  assert.ok(third-second>second-first+.12);
  assert.ok(v(right,3,9,77)>v(right,1,4,80)+8);
  assert.ok(compiled.lanes.get(right).at(0).cc[74]<compiled.lanes.get(right).at(at(3)).cc[74]);
  // Same pitch three times, different arrival, response and release.
  const repeat=notes(right,15).filter(n=>n.midiNote===87);
  const [a,b,d]=repeat.map(seconds);
  assert.ok(b-a>d-b+.075);
  assert.ok(repeat[0].velocity>repeat[2].velocity&&repeat[2].velocity>repeat[1].velocity);
  const gate=n=>c.seconds(keyUp(n))-seconds(n);
  assert.ok(gate(repeat[0])>gate(repeat[1])+.09);
  assert.ok(onset(right,15,3,89)>onset(left,15,3,65)+.07);
  assert.ok(onset(right,15,10,87)<onset(left,15,10,63)-.02);
  // The 8va arrives after a decelerating and receding sweep.
  const sweep=notes(left,51).slice(0,6);
  assert.ok(sweep.every((n,i)=>!i||n.velocity<sweep[i-1].velocity));
  const times=[...sweep.map(seconds),onset(right,51,6,92)];
  const gaps=times.slice(1).map((t,i)=>t-times[i]);
  assert.ok(gaps[5]>gaps[4]&&gaps[4]>gaps[3]&&gaps[3]>gaps[2]);
  assert.ok(gaps[5]-gaps[1]>.13);
});

test('Clair de lune · 和弦逐次收紧，换踏板时低音继续响',()=>{
  const time=n=>c.seconds(n.startTime);
  const repeat=notes(right,20).filter(n=>n.midiNote===78).slice(0,4);
  assert.equal(repeat.length,4);
  const [a,b,d]=repeat.slice(1).map((n,i)=>time(n)-time(repeat[i]));
  assert.ok(a>b+.10&&b>d+.06&&d>.27);
  const [v1,v2,v3,v4]=repeat.map(n=>n.velocity);
  assert.ok(v1>v2+10&&v2<v3&&v3<v4);
  // Only the first two attacks share this damper. The player moves from
  // a bass octave to the chords, leaving that octave on the middle pedal.
  assert.equal(repeat[0].endTime,repeat[1].endTime);
  assert.ok(repeat[1].endTime<repeat[2].startTime);
  const octave=notes(left,20,0);
  assert.deepEqual(chord(left,20,0),[33,45]);
  assert.ok(octave.every(n=>keyUp(n)<repeat[0].startTime&&n.endTime>repeat[3].endTime));
  assert.ok(!right.events.some(e=>e.number===66));
  const catches=left.events.filter(e=>e.number===66);
  assert.deepEqual(catches.map(e=>e.value),Array(16).fill([127,0]).flat());
  for(let i=0;i<catches.length;i+=2){
    const {beat}=catches[i];
    const held=left.notes.filter(n=>n.startTime<beat&&keyUp(n)>beat);
    assert.ok(held.length>0&&held.length<=2,'选择延音时应只按住低音 · '+c.locate(beat).bar);
    assert.ok(held.every(n=>n.endTime>=catches[i+1].beat-1/p.ppq));
  }
  assert.ok(c.seconds(at(20))-c.seconds(at(19))>c.seconds(at(22))-c.seconds(at(21))+.6);
});

test('Clair de lune · Un poco mosso 两手交换领奏，琶音穿过拍点再放宽',()=>{
  const seconds=n=>c.seconds(n.startTime);
  const fig=notes(left,27),next=notes(left,28);
  const gaps=fig.slice(1).map((n,i)=>seconds(n)-seconds(fig[i]));
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
  assert.ok(mean(gaps.slice(0,2))>mean(gaps.slice(7,10))+.16);
  assert.ok(gaps[0]>.36&&gaps[8]<.15&&gaps.at(-1)>.25);
  assert.ok(mean(gaps.slice(14,17))>mean(gaps.slice(7,10))+.045);
  assert.ok(gaps[0]-(seconds(next[1])-seconds(next[0]))>.055);
  const lead=(b,x,pitch)=>c.seconds(notes(right,b,x).find(n=>n.midiNote===pitch).startTime)
    -seconds(notes(left,b,x)[0]);
  assert.ok(lead(27,0,68)>.05&&lead(27,12,71)<-.025&&lead(28,0,68)<-.025);
  assert.ok(mean(fig.map(n=>n.velocity))+25<mean(notes(right,27).map(n=>n.velocity)));
  assert.ok(fig[0].velocity>fig[6].velocity&&fig[12].velocity>fig[6].velocity);
  const gates=fig.filter((n,i)=>i%6).map(n=>c.seconds(keyUp(n))-seconds(n));
  assert.ok(Math.max(...gates)-Math.min(...gates)>.055);
  const [r,l]=p.tracks.map(t=>compiled.lanes.get(t).at(at(27)).cc[74]);
  assert.ok(l<r&&r<64);
});

test('Clair de lune · 弱起、二连音、转部和再现均按谱面音区',()=>{
  // Fromont pp. 14–15. No ghost attack on the first eighth rest or
  // across ties. The Ab in the opening chromatic inner voice becomes A.
  assert.deepEqual(pitches(left,1),[65,68]);
  assert.ok(left.notes[0].startTime>=.5&&left.notes[0].startTime<.55);
  assert.deepEqual(pitches(right,1),[77,80,73,77]);
  assert.deepEqual(pitches(left,2),[66,69]);
  assert.deepEqual(chord(right,2,0),[]);
  assert.ok(keyUp(notes(right,1).at(-1))>at(2,1.5));
  assert.deepEqual(notes(right,3).map(n=>Math.round((n.startTime-at(3))*4)),[2,2,4,4,6,6,9,15]);
  for(const bar of [9,59])assert.deepEqual(chord(left,bar,2),[53,56]);
  assert.deepEqual(chord(left,15,0),[27,39]);
  assert.deepEqual(chord(right,15,3),[77,82,89]);
  assert.deepEqual(chord(right,18,8.44),[87]);
  assert.deepEqual(chord(right,19,0),[]);
  assert.deepEqual(chord(right,19,9),[72,84]);
  assert.deepEqual(pitches(right,25),[80,85,92,80,85,92]);
  assert.deepEqual(pitches(right,26),[80,85,92,68,75,80]);
  // pp. 16–17. Cross-staff rolls, a held bass, four sharps and Calmato.
  assert.deepEqual(pitches(left,27),[37,44,49,53,56,61,41,48,53,56,60,65,44,52,56,59,64,68]);
  assert.deepEqual(chord(right,30,8),[65]);assert.deepEqual(chord(right,30,10),[61]);
  assert.deepEqual(chord(right,37,0),[85]);assert.deepEqual(chord(right,39,16),[97]);
  assert.deepEqual(chord(left,41,12),[64]);
  const tiedBass=notes(left,41,0)[0];
  assert.ok(tiedBass.endTime>at(41,16));
  assert.ok(keyUp(tiedBass)<at(41,3));
  assert.deepEqual(pitches(left,43),Array(9).fill([44,51]).flat());
  // pp. 18–19. The 8va covers only the upper staff, then stops at 54.
  assert.deepEqual(pitches(right,51),[89,92,89]);assert.deepEqual(pitches(left,51),[65,68,72,77,80,84,65]);
  assert.deepEqual(chord(right,54,2),[80,84]);assert.deepEqual(chord(right,55,2),[78,82]);
  // The whole answer in 55, including the peak, is bar 5 one octave up.
  const tune=(bar)=>[2,4,6,8,10,12,14,16].map(x=>Math.max(...chord(right,bar,x)));
  assert.deepEqual(tune(55),[82,84,82,87,82,80,82,80]);
  assert.deepEqual(tune(55),tune(5).map(n=>n+12));
  assert.deepEqual(tune(57),tune(7).map(n=>n+12));
  assert.deepEqual(pitches(left,63),[41]);assert.ok(keyUp(notes(left,63)[0])>at(63,17));
  assert.deepEqual(pitches(left,71),[37,44,49,53,56,61,65,68,73,77,80,85]);
  const last=[...notes(left,72),...notes(right,72)];
  assert.deepEqual(last.map(n=>n.midiNote),[61,68,73,77,80,85,89,92]);
  assert.ok(last.every((n,i)=>!i||n.startTime>last[i-1].startTime));
  assert.ok(last.every(n=>n.endTime===at(72,12)));
});

test('Clair de lune · 内声重新落键，转调前的还原记号和两条上加线',()=>{
  // Fromont p. 14, Schirmer p. 16. Two dotted values, with no tie.
  for(const [bar,pitch] of [[5,66],[6,63]]){
    const middle=notes(right,bar).filter(n=>n.midiNote===pitch);
    assert.deepEqual(middle.map(n=>Math.round((n.startTime-at(bar))*4)),[0,12]);
    assert.ok(middle[1].velocity<middle[0].velocity);
  }
  assert.equal(pitches(right,7).filter(k=>k===61).length,1);
  // Fromont p. 16, Schirmer p. 18. Check each of the six slots against
  // its printed notes. The double stem on G#5 is one attack.
  for(const [i,[low,high]] of [
    [[56,59],[80,83]],[[64],[]],[[68],[]],[[71],[]],[[],[80]],[[76],[]]
  ].entries()){
    assert.deepEqual(chord(left,36,i+12),low);
    assert.deepEqual(chord(right,36,i+12),high);
    const below=chord(left,28,i+12).concat(chord(right,28,i+12)).map(k=>k+12);
    // Bar 36 also doubles the soprano two octaves below at the start.
    if(!i)below.splice(1,0,high[1]-24);
    assert.deepEqual(low.concat(high),below);
  }
});

test('Clair de lune · 同一台钢琴、分手编辑、音头力度、踏板换气与长音补偿',()=>{
  assert.deepEqual(p.tracks.map(t=>[t.patch,t.channel]),[['0:0',0],['0:0',1]]);
  assert.notEqual(left.color,right.color);
  const data=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new SF2(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  const all=p.tracks.flatMap(t=>t.notes).sort((a,b)=>a.startTime-b.startTime),held=new Map();
  assert.deepEqual(p.tracks.map(t=>t.notes.length),[662,830]);
  const used=new Set();
  for(const n of all){
    assert.ok(bank.match(bank.index.get('0:0'),n.midiNote,n.velocity).length);
    assert.ok(Number.isInteger(n.velocity)&&n.velocity>0&&n.velocity<128);
    assert.ok(tick(keyUp(n))>tick(n.startTime)&&n.endTime<=end);
    assert.ok((held.get(n.midiNote)??-1)<tick(n.startTime),'同一琴键应先抬起 '+n.midiNote);
    held.set(n.midiNote,tick(keyUp(n)));used.add(n.velocity);
  }
  assert.ok(used.size>40);
  assert.ok(notes(right,1)[1].velocity>notes(right,1)[0].velocity);
  assert.ok(Math.max(...notes(right,41).map(n=>n.velocity))>Math.max(...notes(right,72).map(n=>n.velocity))+30);
  const pedals=t=>t.events.filter(e=>e.number===64||e.number===67);
  assert.deepEqual(pedals(left),pedals(right));
  for(const t of p.tracks){
    const clips=Clips.row(t,c),lane=compiled.lanes.get(t);
    assert.ok(clips.length===10&&clips.every(x=>x.mark&&x.notes.length&&!x.conflict));
    assert.equal(clips.flatMap(x=>x.events).length,t.events.length);
    assert.equal(clips.flatMap(x=>x.notes).length,t.notes.length);
    assert.ok(t.events.every(e=>e.type==='cc'));
    assert.ok(t.notes.some(n=>n.tail>1));
    assert.deepEqual([1,19,43,73].map(b=>lane.at(at(b)).cc[67]),[127,0,127,0]);
    for(const section of p.sections)assert.equal(lane.at(section.end).cc[64],0);
    for(const b of [2,4]){
      const v=x=>lane.at(at(b,x)).cc[11];
      assert.ok(v(16)>v(10)&&v(10)>v(6));
      assert.ok(!notes(t,b).some(n=>n.startTime>=at(b,7)));
    }
  }
});

for(const format of [0,1])test('Clair de lune · SMF '+format+' 保留转调、踏板、物理抬键、表情和尾休止',()=>{
  const {project:q,warnings}=Midi.read(Midi.write(p,format).buffer);
  assert.deepEqual(warnings,[]);
  assert.deepEqual([q.key,q.beatsPerMeasure,q.denominator,q.clickClocks],['Db',9,8,36]);
  assert.deepEqual(P.clock(q).keys.map(k=>[k.beat,k.key]),c.keys.map(k=>[k.beat,k.key]));
  assert.deepEqual(Sections.passages(q,end),p.sections);
  assert.equal(P.events.compile(q).end,end);
  assert.ok(Math.abs(P.clock(q).seconds(end)-c.seconds(end))<.0002);
  const key=n=>[tick(n.startTime),n.midiNote,n.velocity,tick(keyUp(n)),n.release,tick(n.endTime)];
  for(const t of p.tracks){
    const back=q.tracks.find(r=>r.channel===t.channel);
    assert.equal(back.patch,'0:0');
    assert.deepEqual(back.notes.map(key),t.notes.map(key));
    // Imported CC64 lifts sharing a tick with key-ups carry local
    // midiOrder metadata. Compare the actual event times, bytes and order.
    const message=e=>[tick(e.beat),e.type,e.number,e.value];
    assert.deepEqual(back.events.slice(3).map(message),t.events.map(message));
  }
});
