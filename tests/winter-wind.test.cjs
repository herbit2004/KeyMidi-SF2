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
const score=require('../js/winter-wind'),notation=require('../js/winter-wind-score');
const source=fs.readFileSync(path.join(dir,'songs/winter-wind.json'),'utf8');
const p=Project.parse(JSON.parse(source)),clock=Project.clock(p);
const {at}=score,{keyUp}=Project.events;
const [right,left]=p.tracks;
const tick=x=>Math.round(x*p.ppq);
const notes=(t,m)=>t.notes.filter(n=>n.startTime>=at(m)&&n.startTime<at(m+1));
const keys=(t,m,x)=>notes(t,m).filter(n=>tick(n.startTime)===tick(at(m,x))).map(n=>n.midiNote);
const pitches=(t,m)=>notes(t,m).map(n=>n.midiNote);
const mean=(t,m)=>notes(t,m).reduce((s,n)=>s+n.velocity,0)/notes(t,m).length;
const span=(a,b)=>clock.seconds(at(b))-clock.seconds(at(a));
const ccIds=[7,10,11,64,66,67,74,91];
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
test('Winter Wind · reproducible public project, shelf routes and editable hands',()=>{
  assert.equal(serialize(score),source);
  assert.deepEqual([p.title,p.key,p.ppq,p.beatsPerMeasure,p.denominator,p.midiEnd],['Winter Wind','Am',1680,4,4,384]);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch,t.notes.length]),[[0,'0:0',2080],[1,'0:0',1093]]);
  assert.ok(p.tracks.every(t=>t.fontId==='builtin'&&t.fontName==='TimGM6mb.sf2'));
  const {rows,errors}=Songbook.manifest(require('../songs/index.json'));
  assert.deepEqual(errors,[]);
  const {row}=Songbook.route(rows,'winter-wind');
  assert.equal(row.title,p.title);
  assert.equal(row.file,'winter-wind.json');
  assert.equal(row.spots.length,10);
  const {project,warnings}=Songbook.decode(row,JSON.parse(source));
  assert.deepEqual(warnings,[]);
  for(const spot of row.spots){
    assert.equal(Songbook.route(rows,spot.id).spot,spot);
    const track=project.tracks[Songbook.spotTrack(project,spot)];
    assert.ok(track.notes.some(n=>n.startTime===spot.beat),spot.id);
  }
  assert.equal(p.sections.length,24);
  assert.deepEqual(p.sections.map(s=>s.start),p.markers.map(m=>m.beat));
  for(const t of p.tracks)assert.deepEqual(t.clips.map(c=>[c.start,c.end]),p.sections.map(c=>[c.start,c.end]));
  const reopened=Project.parse(JSON.parse(Project.json(project)));
  assert.deepEqual(gestures(reopened),expected);
  assert.deepEqual(controllers(reopened),controllers(p));
  assert.deepEqual(reopened.sections,p.sections);
});
test('Winter Wind · page landmarks, ties, hand exchange and 96 complete measures',()=>{
  const attacks=notation();
  assert.equal(attacks.reduce((s,e)=>s+e.keys.length,0),3173);
  assert.deepEqual([...new Set(attacks.map(e=>e.m))].sort((a,b)=>a-b),Array.from({length:96},(_,i)=>i+1));
  for(const e of attacks){
    const group=notes(e.hand==='R'?right:left,e.m);
    for(const key of e.keys){
      const n=group.find(n=>n.midiNote===key&&tick(n.startTime)>=tick(at(e.m,e.at)));
      assert.ok(n&&clock.seconds(n.startTime)-clock.seconds(at(e.m,e.at))<.058,e.hand+' m.'+e.m+' @'+e.at+' '+key);
    }
  }
  // Plate p. 3 and p. 4. The return D in m. 10 reappears in m. 74.
  assert.deepEqual(pitches(right,1),[64,64,64,64,65]);
  assert.deepEqual(notes(right,1).map(n=>tick(n.startTime)),[0,1680,2940,3360,5040]);
  assert.deepEqual(keys(right,3,0),[55,60,64]);
  assert.deepEqual(pitches(right,5).slice(0,6),[101,96,100,93,99,96]);
  assert.deepEqual(keys(left,5,6),[57,60,64]);
  assert.deepEqual(keys(right,10,12),[86]);
  assert.deepEqual(keys(right,74,12),[86]);
  assert.deepEqual(keys(right,19,16),[93]);
  assert.deepEqual(keys(right,21,8),[100]);
  assert.deepEqual(keys(left,28,11),[51,59]);
  // Plate pp. 5–7. The ties retain one key-down; staccato chords cut off.
  assert.deepEqual(pitches(right,34).slice(-6),[57,50,58,55,59,53]);
  assert.deepEqual(keys(right,38,12),[94]);
  assert.deepEqual(pitches(left,41).slice(0,6),[69,64,67,61,65,61]);
  assert.deepEqual(keys(right,41,6),[67,76,79]);
  assert.deepEqual(keys(right,51,12),[101]);
  assert.equal(notes(left,59).filter(n=>n.midiNote===40).length,1);
  assert.ok(keyUp(notes(left,59)[0])>at(60,23));
  for(const m of [62,64])for(const t of p.tracks)assert.ok(notes(t,m).every(n=>n.endTime<at(m,15)));
  // Plate pp. 8–9. The printed interruption in 65, chromatic bass and
  // the last octave of the unmeasured scale.
  assert.deepEqual(pitches(right,65),[77,74,76,68,77,74,76,68]);
  assert.deepEqual(pitches(left,67),Array.from({length:24},(_,i)=>65-i));
  for(let b=5;b<=14;b++)for(const t of p.tracks)assert.deepEqual(pitches(t,b),pitches(t,b+64));
  assert.deepEqual(keys(right,82,6),[85]);
  assert.deepEqual(pitches(left,92),Array.from({length:12},(_,i)=>45-i));
  assert.deepEqual(pitches(right,95).slice(-7),[81,83,84,86,88,90,92]);
  assert.deepEqual(pitches(right,95).slice(-28),pitches(left,95).slice(-28).map(k=>k+12));
  assert.deepEqual(pitches(right,96),[93]);
  assert.deepEqual(pitches(left,96),[81]);
});
test('Winter Wind · measured grid, breathing, independent voicing and physical key releases',()=>{
  const details=Songbook.details(p);
  assert.deepEqual([details.notes,details.bars,details.length],[3173,96,384]);
  assert.ok(details.duration>185&&details.duration<190);
  assert.ok(span(2,3)>span(1,2)+1&&span(4,5)>span(3,4)+1);
  assert.equal(clock.tempo(at(5)).bpm,138);
  assert.ok(clock.tempo(at(68)).bpm>clock.tempo(at(65)).bpm);
  assert.ok(clock.tempo(at(95,18)).bpm>clock.tempo(at(95,6)).bpm);
  for(const [i,e] of p.tempos.entries()){
    assert.ok(e.beat>(p.tempos[i-1]?.beat??0));
    assert.notEqual(e.bpm,p.tempos[i-1]?.bpm??p.bpm);
  }
  for(const m of [5,6,7,8,13,14,23,31,69,77])assert.ok(mean(left,m)>mean(right,m)+14);
  for(const m of [41,42,43,44])assert.ok(mean(right,m)>mean(left,m)+14);
  for(const m of [61,63,66,67,68,85,86]){
    for(const t of p.tracks)assert.deepEqual(notes(t,m).map(n=>tick(n.startTime-at(m))),Array.from({length:24},(_,i)=>i*280));
  }
  assert.ok(mean(left,65)<mean(left,61)-28);
  assert.ok(mean(left,68)>mean(left,66)+20);
  assert.ok(mean(right,8)<mean(right,5)-10);
  const roll=notes(left,17).filter(n=>n.startTime>=at(17,12)&&n.startTime<at(17,13));
  assert.equal(roll.length,4);
  const spread=clock.seconds(roll.at(-1).startTime)-clock.seconds(roll[0].startTime);
  assert.ok(spread>.051&&spread<.053);
  const down=new Map();
  for(const n of p.tracks.flatMap(t=>t.notes).sort((a,b)=>a.startTime-b.startTime)){
    assert.ok(keyUp(n)>n.startTime);
    assert.ok((down.get(n.midiNote)??-1)<n.startTime,'overlap on key '+n.midiNote+' at '+n.startTime);
    down.set(n.midiNote,keyUp(n));
  }
  assert.ok(notes(left,5)[0].tail>1.9);
  for(const t of p.tracks){
    assert.ok(t.notes.at(-1).endTime<at(96,6));
    for(const n of [64,67,...(t===left?[66]:[])])assert.equal(t.events.findLast(e=>e.number===n).value,0);
  }
});
test('Winter Wind · built-in piano mapping at all played velocities and voice budget',()=>{
  const buf=fs.readFileSync(path.join(root,'assets/TimGM6mb.sf2'));
  const sf=new SF2(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length)),queue=[];
  for(const t of p.tracks)for(const n of t.notes){
    const layers=sf.match(sf.index.get(t.patch),n.midiNote,n.velocity);
    assert.ok(layers.length,t.name+' pitch '+n.midiNote);
    for(const z of layers)queue.push([clock.seconds(n.startTime),clock.seconds(n.endTime),2**(z.release/1200)]);
  }
  for(const rate of [1,2]){
    const changes=queue.flatMap(([a,b,tail])=>[[a/rate,1],[b/rate+tail+.11,-1]]);
    let now=0,peak=0;
    for(const [,d] of changes.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){now+=d;peak=Math.max(now,peak);}
    assert.equal(now,0);
    assert.ok(peak<144,'scheduled layer peak '+peak+' at '+rate+'×');
  }
});
for(const type of [0,1])test('Winter Wind · standard MIDI '+type+' preserves every key and pedal gesture',()=>{
  const bytes=Midi.write(p,type);
  assert.equal(bytes[9],type);
  const {project:q,warnings}=Midi.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),p.title);
  assert.deepEqual(warnings,[]);
  assert.deepEqual([q.ppq,q.key,q.beatsPerMeasure,q.denominator,Songbook.details(q).length],[1680,'Am',4,4,384]);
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
