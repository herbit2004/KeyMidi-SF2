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
  return track.notes.filter(n=>tick(n.startTime)===tick(b));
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
  const span=(a,b)=>c.seconds(at(b))-c.seconds(at(a));
  assert.ok(c.seconds(end)>265&&c.seconds(end)<270);
  assert.ok(span(1,9)>30.7&&span(1,9)<32);
  assert.ok(Math.abs(span(27,51)-81.286)<.01);
  assert.ok(span(51,59)>27&&span(51,59)<span(1,9)-3.1);
  assert.ok(span(66,73)/7>span(1,9)/8);
  assert.ok(span(1,9)/8>span(37,43)/6*1.25);
  assert.ok(p.tempos.filter(t=>t.beat%1.5!==0).length>180);
  for(const [i,t] of p.tempos.entries()){
    assert.ok(t.beat>(p.tempos[i-1]?.beat??0));
    assert.notEqual(t.bpm,p.tempos[i-1]?.bpm??p.bpm);
  }
  assert.ok(c.tempo(at(39)).bpm>c.tempo(at(27)).bpm);
  assert.ok(c.tempo(at(70)).bpm<c.tempo(at(1)).bpm);
  for(let bar=1;bar<=72;bar++)assert.ok(p.tracks.some(t=>notes(t,bar).length),'空小节 '+bar);
});

test('Clair de lune · 只在谱面琶音展开和弦，连奏和回应走同一条速度线',()=>{
  const seconds=n=>c.seconds(n.startTime);
  const onset=(track,b,x,k)=>seconds(notes(track,b,x).find(n=>n.midiNote===k));
  const v=(track,b,x,k)=>notes(track,b,x).find(n=>n.midiNote===k).velocity;
  const rolls=[[25,0],[25,12],[26,0],[26,12],[55,12],[57,12],[72,0]].map(([b,x])=>at(b,x));
  for(const t of p.tracks){
    for(const n of t.notes){
      if(t===right&&n.midiNote===87&&Math.abs(n.startTime-at(18,8.72))<1/p.ppq)continue;
      if(rolls.some(r=>n.startTime>=r&&n.startTime<r+.48))continue;
      assert.equal(tick(n.startTime)%(p.ppq/4),0,'落键偏离谱面 '+n.midiNote+' · '+n.startTime);
    }
  }
  for(const [bar,x,low,high] of [[1,4,77,80],[9,6,77,80],[51,6,89,92],[59,6,77,80]]){
    assert.equal(onset(right,bar,x,high),onset(right,bar,x,low));
    assert.ok(v(right,bar,x,high)>v(right,bar,x,low)+12);
  }
  assert.ok(v(right,51,6,92)<v(right,1,4,80));
  assert.ok(v(right,1,4,80)>v(left,1,2,68)+18);
  assert.ok(v(right,3,9,77)>v(right,3,2,73)+12);
  assert.ok(compiled.lanes.get(right).at(0).cc[74]<compiled.lanes.get(right).at(at(3)).cc[74]);
  const pickup=onset(right,1,4,80)-onset(left,1,2,68);
  assert.ok(pickup>.45&&pickup<.65);
  for(const b of [3,53]){
    const span=(i,j)=>c.seconds(at(b,j))-c.seconds(at(b,i));
    assert.ok(span(0,2)>span(2,4)&&span(0,2)>span(4,6));
    assert.ok(span(9,15)>span(0,6)+(b===3?.75:.45));
    assert.ok(span(9,15)>span(15,18)*1.9);
    assert.ok(span(15,18)>span(0,2)*(b===3?2.6:1.8));
  }
  // Repeat E-flat with both hands. The rate moves forward before the
  // exchange of harmony. A short grace leads to D-flat in bar 18.
  const repeat=notes(right,15).filter(n=>n.midiNote===87);
  const [a,b,d]=repeat.map(seconds);
  assert.ok(b-a>d-b+.06&&d-b>.34);
  assert.ok(repeat[0].velocity>repeat[2].velocity&&repeat[2].velocity>repeat[1].velocity);
  const gate=n=>c.seconds(keyUp(n))-seconds(n);
  assert.ok(gate(repeat[0])>gate(repeat[1])+.075&&gate(repeat[1])>gate(repeat[2])+.025);
  assert.equal(onset(right,15,3,89),onset(left,15,3,65));
  assert.equal(onset(right,15,10,87),onset(left,15,10,63));
  const grace=onset(right,18,9,85)-onset(right,18,8.72,87);
  assert.ok(grace>.05&&grace<.15);
  // The 8va arrives after a decelerating and receding sweep.
  const sweep=notes(left,51).slice(0,6);
  assert.ok(sweep.every((n,i)=>!i||n.velocity<sweep[i-1].velocity));
  const times=[...sweep.map(seconds),onset(right,51,6,92)];
  const gaps=times.slice(1).map((t,i)=>t-times[i]);
  assert.ok(gaps[5]>gaps[4]&&gaps[4]>gaps[3]&&gaps[3]>gaps[2]);
  assert.ok(gaps[5]-gaps[1]>.06);
});

test('Clair de lune · 第一小节留住降 D 和 F，短句接住长音，四次陈述有不同的时值',()=>{
  const sec=(b,x=0)=>c.seconds(at(b,x));
  const ring=b=>sec(b+1)-sec(b,12);
  const turn=b=>sec(b,6)-sec(b);
  assert.deepEqual(chord(right,1,12),[73,77]);
  assert.ok(ring(1)>2&&ring(1)<2.25);
  assert.ok(ring(1)>sec(1,12)-sec(1,4)+.2);
  assert.ok(sec(2)-sec(1)>sec(3)-sec(2)+1);
  assert.ok(turn(2)>.9&&turn(2)<1.05);
  assert.ok(notes(right,1,4).every(n=>n.endTime<=at(1,12)));
  for(const b of [1,9,51,59]){
    const next=b+1;
    assert.ok(ring(b)>1.3&&ring(b)>turn(next)*1.25);
    // The two-note arrival is not released when the left hand changes.
    // End the tie just before the next right hand attack, without carrying
    // its D-flat into the new C below it.
    const voices=notes(right,b,12);
    assert.equal(voices.length,b===51?1:2);
    for(const n of voices){
      assert.ok(keyUp(n)>at(next));
      assert.ok(Math.abs(sec(next,2)-c.seconds(n.endTime))<.03);
      assert.ok(c.seconds(keyUp(n))-sec(b,12)>ring(b)+.23);
    }
    assert.ok(sec(next+1)-sec(next,6)>1.95*turn(next));
    assert.ok(sec(next,4)-sec(next,2)<sec(next,6)-sec(next,4));
  }
  assert.ok(ring(1)>ring(9)+.35&&ring(9)>ring(51)+.2);
  assert.ok(ring(1)>ring(51)+.6);
  // Bars 2–4 take a breath, press on and then open up again. The
  // reprise still has that shape but flows through the long notes.
  const settle=b=>sec(b+1)-sec(b,6);
  assert.ok(turn(3)<turn(2)-.12&&turn(4)>turn(2)+.12);
  assert.ok(turn(53)<turn(52)&&turn(54)>turn(52));
  assert.ok(turn(54)-turn(53)<turn(4)-turn(3)-.07);
  assert.ok(settle(4)>settle(2)+.45&&settle(54)>settle(52)+.3);
  assert.ok(settle(52)<settle(2)-.25&&settle(54)<settle(4)-.4);
  assert.ok(settle(60)<settle(10)-.2);
  assert.ok(sec(59,12)-sec(59,6)>sec(9,12)-sec(9,6)+.2);
  assert.ok(turn(63)>turn(64)+.1&&turn(65)>turn(64)+.1);
  assert.ok(ring(65)>ring(64)+.5);
});

test('Clair de lune · 已核谱的每小节各手音高顺序',()=>{
  const snapshot=fs.readFileSync(path.join(__dirname,'clair-pitches.txt'),'utf8')
    .trim().split(/\r?\n/).filter(s=>!s.startsWith('#'));
  assert.equal(snapshot.length,72);
  for(const [i,row] of snapshot.entries()){
    const [b,...hands]=row.split(' | ');
    assert.equal(Number(b),i+1);
    assert.deepEqual(hands,p.tracks.map(t=>pitches(t,i+1).join(' ')),'第 '+b+' 小节');
  }
});

test('Clair de lune · 同时起奏的声部长短独立，踏板不会抹去半音交接',()=>{
  const voice=(t,b,x,k)=>notes(t,b,x).find(n=>n.midiNote===k);
  const length=(...args)=>{
    const n=voice(...args);
    return (keyUp(n)-n.startTime)*4;
  };
  for(const b of [8,58]){
    assert.ok(length(left,b,12,54)>5.8&&length(left,b,12,51)<3);
  }
  assert.ok(length(left,58,12,60)>5.8);
  for(const b of [21,23]){
    assert.ok(length(right,b,3,73)>5.5&&length(left,b,3,58)>5.5);
  }
  for(const b of [31,32])assert.ok(length(left,b,16,60)>1.85);
  for(const [b,k] of [[34,56],[38,65]]){
    assert.ok(length(left,b,12,k)>5.5);
    assert.ok(length(left,b,12,b===34?60:66)<1);
  }
  assert.ok(voice(left,38,12,66).endTime<at(38,13));
  assert.ok(voice(left,59,6,59).velocity>voice(left,59,4,68).velocity+9);
  for(const t of p.tracks){
    const lane=compiled.lanes.get(t);
    assert.equal(lane.at(0).cc[64],127);
    assert.equal(lane.at(0).cc[67],127);
    assert.equal(lane.at(at(1,12)).cc[64],0);
    if(t===right)assert.ok(lane.at(at(1,17)).cc[11]>lane.at(at(1,12)).cc[11]);
  }
});

test('Clair de lune · 两小节一个呼吸，下行回应收轻，经过半音不被延音踏板拖住',()=>{
  const span=(bar,x,y)=>c.seconds(at(bar,y))-c.seconds(at(bar,x));
  const duration=b=>span(b,0,18);
  const v=(bar,x)=>Math.max(...notes(right,bar,x).map(n=>n.velocity));
  for(const i of [0,50]){
    for(const b of [5+i,7+i]){
      assert.ok(span(b,0,2)>span(b,2,4));
      assert.ok(span(b,8,10)>span(b,12,14)+.08);
      assert.ok(duration(b+1)>duration(b)+(b===5+i?.2:1.25));
      assert.ok(v(b,8)>v(b,2)+7&&v(b,8)>v(b,16)+7);
    }
    assert.ok(duration(5+i)>duration(7+i)+.12);
    assert.ok(duration(8+i)>duration(6+i)+.7);
    assert.ok(v(7+i,8)<v(5+i,8));
  }
  // The held lower voice is still under the fingers when the upper
  // neighbour is played dry. Catch the longer resolution afterwards.
  for(const b of [2,3,4,5,6,7,8,10,11,12,13,14]){
    const lane=compiled.lanes.get(right);
    assert.ok((lane.at(at(b,4)).cc[64]??0)<64);
    assert.ok(lane.at(at(b,7)).cc[64]>=64);
  }
  // Clearing the neighbour figure must leave the long bass sounding
  // until the third pulse. In bars 13–14 it fills all three.
  for(const b of [10,11,12,13,14,52,53,54,60,61,62]){
    const bass=notes(left,b,0)[0],off=at(b,b===13||b===14?18:12);
    assert.ok(keyUp(bass)<at(b,3));
    assert.ok(Math.abs(c.seconds(bass.endTime)-c.seconds(off))<.12);
  }
  const all=p.tracks.flatMap(t=>t.notes).sort((a,b)=>a.startTime-b.startTime);
  for(const [i,n] of all.entries()){
    if(n.endTime===keyUp(n))continue;
    for(let j=i+1;j<all.length&&all[j].startTime<n.endTime;j++){
      const next=all[j];
      if(next.startTime<keyUp(n)||Math.abs(n.midiNote-next.midiNote)!==1)continue;
      const overlap=c.seconds(Math.min(next.endTime,n.endTime))-c.seconds(next.startTime);
      assert.ok(overlap<.2,'抬键后经过半音重叠过长 · '+c.locate(next.startTime).bar);
    }
  }
});

test('Clair de lune · 和弦逐次收紧，换踏板时低音继续响',()=>{
  const time=n=>c.seconds(n.startTime);
  const repeat=notes(right,20).filter(n=>n.midiNote===78).slice(0,4);
  assert.equal(repeat.length,4);
  const [a,b,d]=repeat.slice(1).map((n,i)=>time(n)-time(repeat[i]));
  assert.ok(a>b+.08&&b>d+.04&&d>.27);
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
  assert.deepEqual(catches.map(e=>e.value),Array(24).fill([127,0]).flat());
  for(let i=0;i<catches.length;i+=2){
    const {beat}=catches[i];
    const held=left.notes.filter(n=>n.startTime<beat&&keyUp(n)>beat);
    assert.ok(held.length>0&&held.length<=2,'选择延音时应只按住低音 · '+c.locate(beat).bar);
    assert.ok(held.every(n=>n.endTime>=catches[i+1].beat-1/p.ppq));
  }
  // Three consecutive pairs. Every octave arrives sooner, then the
  // four arpeggiated chords give way to a new pulse on bar 27.
  const length=b=>c.seconds(at(b+1))-c.seconds(at(b));
  for(let b=20;b<=24;b++){
    const saved=length(b-1)-length(b);
    assert.ok(saved>.15&&saved<.4,'渐快失去连续性 · '+b);
  }
  for(const b of [19,20,21,22]){
    for(const x of [0,3,6,9,12,15]){
      assert.ok(c.tempo(at(b+2,x)).bpm>c.tempo(at(b,x)).bpm,'下次应答要有推动力 · '+b+' / '+x);
    }
  }
  assert.ok(length(25)>length(24)+1&&length(26)>length(25)+.55);
  assert.ok(length(27)<length(26)-1);
  const pair=b=>c.seconds(at(b+2))-c.seconds(at(b));
  assert.ok(pair(19)>pair(21)+.8&&pair(21)>pair(23)+.6);
});

test('Clair de lune · Un poco mosso 双手同拍，琶音穿过拍点再放宽',()=>{
  const seconds=n=>c.seconds(n.startTime);
  const fig=notes(left,27),next=notes(left,28);
  const gaps=fig.slice(1).map((n,i)=>seconds(n)-seconds(fig[i]));
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
  assert.ok(mean(gaps.slice(0,2))>mean(gaps.slice(7,10))+.16);
  assert.ok(gaps[0]>.34&&gaps[8]<.15&&gaps.at(-1)>.25);
  assert.ok(mean(gaps.slice(14,17))>mean(gaps.slice(7,10))+.045);
  assert.ok(gaps[0]-(seconds(next[1])-seconds(next[0]))>.055);
  for(const [b,x] of [[27,0],[27,12],[28,0],[28,12],[35,0],[36,0]]){
    assert.equal(notes(right,b,x)[0].startTime,notes(left,b,x)[0].startTime);
  }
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
  assert.deepEqual(chord(right,18,8.72),[87]);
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
    if(t===right)for(const b of [2,4]){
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
