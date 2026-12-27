'use strict';
// No network, external MIDI files, browser or audio device are required.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'..');
const root=dir;
const Project=global.Project=require(path.join(root,'js/project'));
const Midi=global.Midi=require(path.join(root,'js/midi'));
const Songbook=require(path.join(root,'js/songbook'));
const SF2=require(path.join(root,'js/sf2'));
const serialize=require(path.join(root,'tools/score.cjs'));
const score=require('../js/tea-for-two');
const source=fs.readFileSync(path.join(dir,'songs/tea-for-two.json'),'utf8');
const p=Project.parse(JSON.parse(source)),clock=Project.clock(p);
const {at}=score,{keyUp}=Project.events;
const [right,left,bass]=p.tracks;
const tick=x=>Math.round(x*p.ppq);
const notes=(t,m)=>t.notes.filter(n=>n.startTime>=at(m)&&n.startTime<at(m+1));
const pitches=(t,m)=>notes(t,m).map(n=>n.midiNote);
const mean=(t,m)=>notes(t,m).reduce((s,n)=>s+n.velocity,0)/notes(t,m).length;
const span=(a,b)=>clock.seconds(at(b))-clock.seconds(at(a));
const ccIds=[7,10,11,64,74,91];
function gestures(project){
  const {lanes}=Project.events.compile(project),got=[];
  for(const t of project.tracks)for(const n of t.notes){
    const s=lanes.get(t).at(n.startTime,n.onOrder);
    got.push([t.channel,n.midiNote,tick(n.startTime),tick(keyUp(n)),tick(n.endTime),n.velocity,n.release,
      s.program??Number(t.patch.split(':')[1]),...ccIds.map(k=>s.cc[k]??0)].join('/'));
  }
  return got.sort();
}
function controllers(project){
  return project.tracks.flatMap(t=>t.events.filter(e=>e.type==='cc'&&ccIds.includes(e.number))
    .map(e=>[t.channel,tick(e.beat),e.number,e.value].join('/'))).sort();
}
const expected=gestures(p);
test('Tea for Two · reproducible public project, shelf routes and editable duo',()=>{
  assert.equal(serialize(score),source);
  assert.deepEqual([p.title,p.key,p.ppq,p.beatsPerMeasure,p.denominator,p.midiEnd],['鸳鸯茶','Ab',960,4,4,352]);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch,t.notes.length]),[[0,'0:0',383],[1,'0:0',530],[2,'0:32',325]]);
  assert.ok(p.tracks.every(t=>t.fontId==='builtin'&&t.fontName==='TimGM6mb.sf2'));
  const {rows,errors}=Songbook.manifest(require('../songs/index.json'));
  assert.deepEqual(errors,[]);
  const {row}=Songbook.route(rows,'tea-for-two');
  assert.equal(row.title,p.title);
  assert.ok(row.tags.includes('Tea for Two'));
  assert.equal(row.file,'tea-for-two.json');
  assert.equal(row.spots.length,10);
  const {project,warnings}=Songbook.decode(row,JSON.parse(source));
  assert.deepEqual(warnings,[]);
  for(const spot of row.spots){
    assert.equal(Songbook.route(rows,spot.id).spot,spot);
    const track=project.tracks[Songbook.spotTrack(project,spot)];
    assert.ok(track.notes.some(n=>n.startTime===spot.beat),spot.id);
  }
  assert.equal(p.sections.length,13);
  assert.deepEqual(p.sections.map(s=>s.start),p.markers.map(m=>m.beat));
  for(const t of p.tracks)assert.deepEqual(t.clips.map(c=>[c.start,c.end]),p.sections.map(c=>[c.start,c.end]));
  const reopened=Project.parse(JSON.parse(Project.json(project)));
  assert.deepEqual(gestures(reopened),expected);
  assert.deepEqual(controllers(reopened),controllers(p));
  assert.deepEqual(reopened.sections,p.sections);
});
test('Tea for Two · Harms 7076-4, verse and complete ABAC refrain',()=>{
  const chart=score.chart();
  assert.equal(chart.reduce((s,e)=>s+e.keys.length,0),1238);
  assert.deepEqual([...new Set(chart.map(e=>e.m))].sort((a,b)=>a-b),Array.from({length:88},(_,i)=>i+1));
  const nominal=chart.flatMap(e=>e.keys.map(k=>[e.t,e.m,k].join('/'))).sort();
  const played=p.tracks.flatMap((t,i)=>t.notes.map(n=>[i,1+Math.floor(n.startTime/4),n.midiNote].join('/'))).sort();
  assert.deepEqual(played,nominal);
  // The unornamented voice is kept separate from the pianist's fills.
  const line=(m,part)=>chart.filter(e=>e.m===m&&e.part===part).map(e=>e.keys[0]);
  const verse=[
    [75,73,72,70,68,70],[72,70,68,70,72,73],[75,73,72,70,68,70],[72],
    [72,70,68,67,65,67],[68,67,65,67,68,70],[72,70,68,67,65,67],[68],
    [65,67,68,70,72,73],[75,75,73,72,70],[73,73,72,70,68],[72],
    [75,73,72,70,68,70],[72,70,68,70,72,73],[75,73,72,70,68,70],[68]
  ];
  const a=[68,65,67,65],b=[68,65,67,63],c=[67,63,65,63];
  const d=[72,72,69,71,71,69],e=[72,72,69,71,71,67],f=[71,71,67,69,69,67];
  const refrain=[
    a,b,c,c,a,b,[72],[],
    d,e,f,f,d,[72,72,69,71,71],[76],[75],
    a,b,c,c,a,b,[75],[],
    [77,77,75,75],[73,73,72,72],[75,75,73,73],[72,72,70,70],a,[68,65,67,72],[68],[]
  ];
  for(const [i,bar] of verse.entries())assert.deepEqual(line(i+3,'verse'),bar,'verse '+(i+3));
  for(const [i,bar] of refrain.entries())assert.deepEqual(line(i+19,'head'),bar,'refrain '+(i+19));
  assert.ok(keyUp(notes(right,25)[0])>at(26,.85));
  assert.ok(keyUp(notes(right,41)[0])>at(42,1.85));
  assert.ok(keyUp(notes(right,81)[0])>at(82,2.30));
  assert.deepEqual(pitches(right,82),[]);
  assert.deepEqual(pitches(bass,51),a.map(k=>k-24));
  assert.deepEqual(pitches(bass,53),c.map(k=>k-24));
  assert.deepEqual(pitches(bass,69),pitches(bass,53));
  assert.deepEqual(pitches(right,75),pitches(right,43));
  assert.deepEqual(pitches(right,83),a);
  assert.deepEqual(pitches(bass,85),c.map(k=>k-24));
  assert.deepEqual(pitches(bass,88),[32]);
  assert.deepEqual(pitches(left,88),[56,60,63,65]);
  assert.deepEqual(pitches(right,88),[70,72,80]);
});
test('Tea for Two · shared swing pulse, traded leads and gradual cadence',()=>{
  const details=Songbook.details(p);
  assert.deepEqual([details.notes,details.bars,details.length],[1238,88,352]);
  assert.ok(details.duration>205&&details.duration<209);
  assert.ok(span(1,3)>span(3,5)&&span(87,89)>span(83,85));
  assert.equal(clock.tempo(at(19)).bpm,102);
  assert.ok(clock.tempo(at(64)).bpm>clock.tempo(at(59)).bpm);
  for(const [i,e] of p.tempos.entries()){
    assert.ok(e.beat>(p.tempos[i-1]?.beat??0));
    assert.notEqual(e.bpm,p.tempos[i-1]?.bpm??p.bpm);
  }
  // A dotted quarter and a dotted eighth use different pickup positions.
  const grid=(t,m)=>notes(t,m).map(n=>tick(n.startTime-at(m)));
  assert.deepEqual(grid(right,19),[0,1530,1920,3450]);
  assert.deepEqual(grid(right,27),[0,960,1723,1920,2880,3643]);
  assert.deepEqual(grid(bass,19),[0,1920]);
  for(let m=27;m<=34;m++)assert.deepEqual(grid(bass,m),[0,960,1920,2880]);
  for(const m of [51,52,53,54,55,56,57,58,69,70,73,74,85,86]){
    assert.ok(mean(bass,m)>mean(right,m)+18,m+' · piano replies');
    assert.ok(mean(bass,m)>mean(left,m)+32,m+' · light shells');
  }
  for(const m of [19,27,32,43,59,63,67,71,75])assert.ok(mean(right,m)>mean(left,m)+18,m+' · piano leads');
  const roll=[...notes(left,88),...notes(right,88)];
  const spread=clock.seconds(roll.at(-1).startTime)-clock.seconds(roll[0].startTime);
  assert.ok(spread>.035&&spread<.037);
  for(const n of roll)assert.ok(n.endTime>=at(88,3.60)&&n.endTime<at(89));
});
test('Tea for Two · independent bass, one piano keyboard and a common damper',()=>{
  const active=[[],[],[]];
  const seq=p.tracks.flatMap((t,i)=>t.notes.map(n=>({i,n}))).sort((a,b)=>a.n.startTime-b.n.startTime);
  for(const {i,n} of seq){
    assert.ok(keyUp(n)>n.startTime);
    for(let j=0;j<3;j++)active[j]=active[j].filter(prev=>keyUp(prev)>n.startTime);
    active[i].push(n);
    const [r,l,b]=active.map(nn=>nn.map(n=>n.midiNote));
    assert.ok(b.length<=1);
    assert.ok(Math.min(...r)>Math.max(...l),'hand crossing at '+n.startTime);
    for(const hand of [r,l]){
      assert.ok(hand.length<=5&&Math.max(...hand)-Math.min(...hand)<=12);
      assert.equal(new Set(hand).size,hand.length);
    }
  }
  const pedal=t=>t.events.filter(e=>e.number===64).map(e=>[e.beat,e.value]);
  assert.deepEqual(pedal(left),pedal(right));
  assert.equal(pedal(right).at(-1)[1],0);
  assert.ok(left.notes.some(n=>n.tail>0)&&right.notes.some(n=>n.tail>0));
  assert.deepEqual(pedal(bass),[]);
  assert.ok(bass.notes.every(n=>!n.tail));
});
test('Tea for Two · built-in piano and bass mapping at all played velocities and voice budget',()=>{
  const buf=fs.readFileSync(path.join(root,'assets/TimGM6mb.sf2'));
  const sf=new SF2(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length)),queue=[];
  for(const t of p.tracks)for(const n of t.notes){
    const layers=sf.match(sf.index.get(t.patch),n.midiNote,n.velocity);
    assert.ok(layers.length,t.name+' pitch '+n.midiNote);
    for(const z of layers)queue.push([clock.seconds(n.startTime),clock.seconds(n.endTime),t.tone?.release/1000||2**(z.release/1200)]);
  }
  for(const rate of [1,2]){
    const changes=queue.flatMap(([a,b,tail])=>[[a/rate,1],[b/rate+tail+.11,-1]]);
    let now=0,peak=0;
    for(const [,d] of changes.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){now+=d;peak=Math.max(now,peak);}
    assert.equal(now,0);
    assert.ok(peak<144,'scheduled layer peak '+peak+' at '+rate+'×');
  }
});
for(const type of [0,1])test('Tea for Two · standard MIDI '+type+' preserves every key and pedal gesture',()=>{
  const bytes=Midi.write(p,type);
  assert.equal(bytes[9],type);
  const {project:q,warnings}=Midi.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),p.title);
  assert.deepEqual(warnings,[]);
  assert.deepEqual([q.ppq,q.key,q.beatsPerMeasure,q.denominator,Songbook.details(q).length],[960,'Ab',4,4,352]);
  assert.deepEqual(gestures(q),expected);
  assert.deepEqual(controllers(q),controllers(p));
  assert.deepEqual(q.markers,p.markers);
  const tempi=[{beat:0,bpm:p.bpm},...p.tempos];
  assert.equal(q.tempos.length,p.tempos.length);
  for(const [i,e] of [{beat:0,bpm:q.bpm},...q.tempos].entries()){
    assert.equal(e.beat,tempi[i].beat);
    assert.ok(Math.abs(60000000/e.bpm-60000000/tempi[i].bpm)<.50001);
  }
  assert.ok(Math.abs(Songbook.details(q).duration-Songbook.details(p).duration)<.0004);
});
