'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const here=path.resolve(__dirname,'..');
const root=here;
const load=name=>require(path.join(root,name));
const P=global.Project=load('js/project'),Midi=global.Midi=load('js/midi');
const SF2=load('js/sf2'),Songbook=load('js/songbook'),Sections=load('js/sections');
const serialize=load('tools/score.cjs'),score=require('../js/barcarolle');
const text=fs.readFileSync(path.join(here,'songs/barcarolle.json'),'utf8');
const p=P.parse(JSON.parse(text)),c=P.clock(p),compiled=P.events.compile(p);
const [right,left]=p.tracks,{beat}=score,{events,pedals}=score.notation();
const all=p.tracks.flatMap(t=>t.notes).sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
const tick=b=>Math.round(b*960);
const onsets=(m,x,track)=>track.notes.filter(n=>Math.abs(n.startTime-beat(m,x))<.05);
const keys=(m,x,track=right)=>onsets(m,x,track).map(n=>n.midiNote).sort((a,b)=>a-b);
const sounding=b=>all.filter(n=>n.startTime<=b&&n.endTime>b);
const byTime=(a,b)=>a[0]-b[0]||a[1]-b[1];
const within=(m,part)=>events.filter(e=>e.m===m&&e.part===part);

test('Barcarolle · all 116 measures, section markers, shelf routes & reproducible project',()=>{
  assert.equal(serialize(score),text);
  assert.deepEqual(P.parse(JSON.parse(P.json(p))),p);
  const {rows,errors}=Songbook.manifest(require('../songs/index.json'));
  assert.deepEqual(errors,[]);
  const {row}=Songbook.route(rows,'barcarolle');
  assert.equal(row.file,'barcarolle.json');assert.equal(row.title,p.title);
  assert.equal(row.spots.length,10);
  for(const spot of row.spots){
    assert.equal(Songbook.route(rows,spot.id).spot,spot);
    const track=p.tracks[Songbook.spotTrack(p,spot)];
    assert.equal(track.channel,spot.channel);assert.equal(track.patch,spot.patch);
    assert.ok(spot.lane&&track.notes.some(n=>n.startTime<spot.beat+3&&n.endTime>spot.beat));
  }
  const s=Songbook.details(p);
  assert.deepEqual([s.length,s.bars,s.notes,s.events],[696,116,4785,1583]);
  assert.ok(Math.abs(s.duration-538.364)<.01);
  assert.deepEqual([p.beatsPerMeasure,p.denominator,p.clickClocks,p.ppq],[12,8,36,960]);
  assert.deepEqual(c.keys.map(k=>[k.beat,k.key]),[[0,'F#'],[228,'A'],[498,'F#']]);
  assert.equal(compiled.end,p.midiEnd);assert.equal(p.midiEnd,beat(117));
  assert.equal(p.sections.length,22);
  for(const [i,s] of p.sections.entries()){
    assert.equal(s.start,p.sections[i-1]?.end??0);
    assert.equal(s.start,c.locate(s.start).start);
    assert.deepEqual(p.markers[i],{beat:s.start,type:6,text:s.name});
    for(const t of p.tracks)assert.deepEqual(t.clips[i],s);
  }
  assert.equal(p.sections.at(-1).end,p.midiEnd);
  for(let m=1;m<=116;m++){
    assert.equal(c.locate(beat(m)).bar,m);
    assert.ok(all.some(n=>n.startTime>=beat(m)&&n.startTime<beat(m+1)),'empty bar '+m);
  }
});

test('Barcarolle · sounding pitches and ornaments across all eleven printed pages',()=>{
  // Each row is a manual reading of a distinct point in the 1846 engraving.
  for(const [m,x,r,l] of [
    [1,0,[],[25,37]],[1,3,[71,75,80],[]],[6,3,[70,73],[54]],[6,7,[69,72],[49]],
    [14,3,[77,85],[68]],[23,6,[70,74],[34,46]],
    [24,0,[70,73],[30,42]],[28,8,[68,70,76],[54,61]],
    [32,10,[75,78,80,87],[66,68,71]],[39,0,[57,69],[33,45]],
    [45,9,[61,71],[44]],[51,6,[69,73,81],[45]],[53,6,[73,75,80],[44]],
    [57,11.5,[54],[]],[58,0,[54],[30,42]],[60,9,[93],[42]],
    [72,2,[58,61],[40,52]],[78,0,[53,61],[37]],[78,3,[80],[]],[78,6,[79],[68]],
    [80,11,[101],[]],[81,0,[97],[37]],[84,0,[70,73],[30,42]],[88,8,[68,70,76],[42,54]],
    [92,10,[75,78,80,83,87],[63,66,68,71]],[93,0,[78,82,90],[30,42]],
    [100,11,[],[52,57,61]],[101,6,[70,73,82],[37,49]],[101,7,[73,78,85],[49,58,61]],
    [103,0,[66,70,78],[30,42]],[108,3,[67,70,76,79],[55,60,64]],
    [110,0,[55,65],[30,42]],[116,0,[],[30]],[116,6,[66,78],[30,42]]
  ]){
    assert.deepEqual(keys(m,x),r,'right hand '+m+' / '+x);
    assert.deepEqual(keys(m,x,left),l,'left hand '+m+' / '+x);
  }
  assert.equal(within(78,'L').filter(e=>e.x<6).length,7);
  assert.equal(within(78,'R').filter(e=>e.x>=6).length,10);
  assert.equal(within(110,'R').length,48);
  assert.equal(within(113,'R').length-1,34);
  assert.equal(within(114,'R').length,48);
  assert.equal(within(115,'R').length,38);assert.equal(within(115,'l').length,18);
  for(const [m,part] of [[71,'o'],[110,'R'],[114,'R'],[115,'l']]){
    const e=within(m,part).at(-1);
    assert.ok(Math.abs(e.x+e.d-12)<1e-7);
  }
  for(const [m,x,key] of [[46,1,71],[53,6,68],[64,1,76],[101,7,82]]){
    const active=right.notes.filter(n=>n.midiNote===key&&n.startTime<beat(m,x)&&P.events.keyUp(n)>beat(m,x));
    assert.equal(active.length,1,'broken tie '+m+' / '+x);
  }
});

test('Barcarolle · phrase breathing, layered touch, repeated keys & playable spans',()=>{
  assert.equal(p.tempos.length,2210);
  const tempo=(m,x=0)=>c.tempo(beat(m,x)).bpm;
  for(const [i,e] of p.tempos.entries()){
    assert.ok(e.beat>(p.tempos[i-1]?.beat??0)&&e.beat<p.midiEnd);
    assert.ok(e.bpm>=28&&e.bpm<=100);
  }
  assert.ok(tempo(1)+20<tempo(2,6));
  assert.ok(tempo(3,7)<tempo(4,3)-17);
  assert.ok(tempo(34,11)<tempo(35,9)-25);
  assert.ok(tempo(78,3)<tempo(78,10)-20);
  assert.ok(tempo(83,11)<tempo(84,7)-20);
  for(const m of [32,92]){
    assert.ok(tempo(m,10.5)<33);
    assert.equal(sounding(beat(m,10.88)).length,0);
    assert.ok(c.seconds(beat(m,11))-c.seconds(beat(m,10.5))>.47);
  }
  const third=onsets(6,3,right);
  assert.ok(third[1].velocity>third[0].velocity+12);
  assert.ok(third[1].velocity>onsets(6,3,left)[0].velocity+15);
  assert.ok(onsets(93,0,right).at(-1).velocity>onsets(113,0,right).at(-1).velocity+40);
  assert.ok(onsets(115,0,right)[0].velocity<onsets(116,0,left)[0].velocity-20);
  const held=new Map();
  for(const n of all){
    const keyUp=tick(P.events.keyUp(n));
    assert.ok(tick(n.startTime)>(held.get(n.midiNote)??-1));
    assert.ok(keyUp>tick(n.startTime));
    assert.ok(n.velocity>0&&n.velocity<=110&&n.release>0);
    held.set(n.midiNote,keyUp);
  }
  for(const t of p.tracks){
    let hand=[];
    for(const n of t.notes){
      hand=hand.filter(q=>P.events.keyUp(q)>n.startTime+.014);hand.push(n);
      assert.ok(hand.length<=5);
      const pitches=hand.map(q=>q.midiNote);
      assert.ok(Math.max(...pitches)-Math.min(...pitches)<=16,'reach at '+n.startTime);
    }
  }
});

test('Barcarolle · identical dampers, refreshed trills and untruncated rest',()=>{
  assert.equal(pedals.length,249);
  const cc64=t=>t.events.filter(e=>e.type==='cc'&&e.number===64);
  const damper=cc64(right);
  assert.deepEqual(cc64(left),damper);
  assert.equal(damper.length,522);
  const up=new Set();
  for(const [i,e] of damper.entries()){
    assert.equal(e.value,i%2===0?127:0);
    assert.ok(e.beat>(damper[i-1]?.beat??-1));
    if(!e.value)up.add(tick(e.beat));
  }
  for(const [,lift] of pedals)assert.ok(up.has(tick(lift)));
  for(const m of [23,24,71]){
    const held=new Map();
    for(const n of right.notes.filter(n=>n.startTime>=beat(m)&&n.startTime<beat(m+1))){
      const copies=(held.get(n.midiNote)||[]).filter(off=>off>n.startTime);
      copies.push(n.endTime);held.set(n.midiNote,copies);
      assert.ok(copies.length<=6,'undamped trill '+m+' / '+n.midiNote);
    }
  }
  for(const t of p.tracks){
    const lane=compiled.lanes.get(t);
    for(const cc of [7,10,11,74,91])assert.ok(lane.at(0).cc[cc]>0);
    assert.ok(t.notes.some(n=>n.tail>.5));
    assert.ok(t.events.filter(e=>e.number===11).length>100);
    assert.equal(lane.at(beat(116,8)).cc[64],0);
  }
  const end=Math.max(...all.map(n=>n.endTime));
  assert.equal(tick(end),tick(beat(116,7.98)));
  assert.ok(c.seconds(p.midiEnd)-c.seconds(end)>2);
});

test('Barcarolle · every attack has a stock piano sample within the playback budget',()=>{
  const bytes=fs.readFileSync(path.join(root,'assets/TimGM6mb.sf2'));
  const bank=new SF2(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const budget=[];
  for(const t of p.tracks){
    assert.equal(t.patch,'0:0');
    for(const n of t.notes){
      const layers=bank.match(bank.index.get(t.patch),n.midiNote,n.velocity);
      assert.ok(layers.length);
      budget.push([c.seconds(n.startTime),layers.length],[c.seconds(n.endTime)+1.15+.175,-layers.length]);
    }
  }
  let voices=0,peak=0;
  for(const [,delta] of budget.sort(byTime)){voices+=delta;peak=Math.max(peak,voices);}
  assert.equal(voices,0);assert.ok(peak<144,'stock piano layers '+peak);
});

for(const format of [0,1])test('Barcarolle · SMF '+format+' keeps pitch, strike, key-up, pedal, tempo & markers',()=>{
  const {project:q,warnings}=Midi.read(Midi.write(p,format).buffer,'barcarolle');
  assert.deepEqual(warnings,[]);assert.equal(q.tracks.length,2);
  const signatures=x=>P.clock(x).keys.map(k=>[tick(k.beat),k.key]);
  const note=n=>[tick(n.startTime),n.midiNote,n.velocity,tick(P.events.keyUp(n)),n.release,tick(n.endTime)];
  const event=e=>[tick(e.beat),e.type,e.number,e.value];
  for(const field of ['key','beatsPerMeasure','denominator','clickClocks','ppq'])assert.equal(q[field],p[field]);
  assert.deepEqual(signatures(q),signatures(p));assert.deepEqual(q.meters,p.meters);
  assert.deepEqual(Sections.passages(q,p.midiEnd),p.sections);
  assert.equal(P.events.compile(q).end,696);
  assert.equal(q.tempos.length,p.tempos.length);
  assert.ok(Math.abs(P.clock(q).seconds(p.midiEnd)-c.seconds(p.midiEnd))<.001);
  for(const [i,e] of p.tempos.entries()){
    assert.equal(tick(q.tempos[i].beat),tick(e.beat));
    assert.ok(Math.abs(6e7/q.tempos[i].bpm-6e7/e.bpm)<.501);
  }
  for(const t of p.tracks){
    const back=q.tracks.find(u=>u.channel===t.channel);
    assert.equal(back.patch,t.patch);
    assert.deepEqual(back.notes.map(note).sort(byTime),t.notes.map(note).sort(byTime));
    // The writer adds bank select MSB, LSB and the initial piano program.
    assert.deepEqual(back.events.slice(3).map(event),t.events.map(event));
  }
});
