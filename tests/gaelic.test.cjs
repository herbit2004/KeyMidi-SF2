'use strict';
// Local source audit, library integration and SMF round-trip tests.
// Run with node --test tests/gaelic.test.cjs. No network or audio device.
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const dir=path.resolve(__dirname,'..');
const root=dir;
const Project=global.Project=require(path.join(root,'js/project'));
const Midi=global.Midi=require(path.join(root,'js/midi'));
const SF2=require(path.join(root,'js/sf2'));
const Songbook=require(path.join(root,'js/songbook'));
const serialize=require(path.join(root,'tools/score.cjs'));
const score=require('../js/gaelic');
const {notation,pitch,edges}=require('../js/gaelic-score');
const source=fs.readFileSync(path.join(dir,'songs/gaelic.json'),'utf8');
const p=Project.parse(JSON.parse(source)),clock=Project.clock(p);
const {at,order}=score;
const details=Songbook.details(p);
const chan=n=>p.tracks.find(t=>t.channel===n);
const eventAt=(t,b,type='cc',number=11)=>t.events.findLast(e=>e.type===type&&e.beat<=b&&(e.number===number||type!=='cc'));
function gestures(project){
  const {lanes}=Project.events.compile(project),got=[];
  for(const t of project.tracks)for(const n of t.notes){
    const s=lanes.get(t).at(n.startTime,n.onOrder);
    got.push([t.channel,n.midiNote,Math.round(n.startTime*project.ppq),Math.round(n.endTime*project.ppq),
      n.velocity,s.program??Number(t.patch.split(':')[1]),...[7,10,11,74,91].map(k=>s.cc[k])].join('/'));
  }
  return got.sort();
}
const expected=gestures(p);
test('Gaelic II · reproducible public project, complete shelf routes and editable JSON',()=>{
  assert.equal(serialize(score),source);
  assert.equal(p.title,score.title);
  assert.equal(p.tracks.length,15);
  assert.equal(new Set(p.tracks.map(t=>t.channel)).size,15);
  assert.equal(p.folders.length,4);
  assert.ok(p.tracks.every(t=>p.folders.some(g=>g.id===t.folder)&&
    (t.channel===9?t.fontId==='builtin'&&t.fontName==='TimGM6mb.sf2':
      t.fontId==='ensemble'&&t.fontName==='KeyMidi-Ensemble.sf2')));
  const {rows,errors}=Songbook.manifest(require('../songs/index.json'));
  assert.deepEqual(errors,[]);
  const {row}=Songbook.route(rows,'gaelic');
  assert.equal(row.title,p.title);
  assert.equal(row.file,'gaelic.json');
  assert.equal(row.spots.length,10);
  const {project,warnings}=Songbook.decode(row,JSON.parse(source));
  assert.deepEqual(warnings,[]);
  for(const s of row.spots){
    assert.ok(s.id);
    assert.equal(Songbook.route(rows,s.id).spot,s);
    const t=project.tracks[Songbook.spotTrack(project,s)];
    assert.ok(t.notes.some(n=>n.startTime===s.beat),s.id);
  }
  const reopened=Project.parse(JSON.parse(Project.json(project)));
  assert.deepEqual(gestures(reopened),expected);
  assert.deepEqual(reopened.folders,p.folders);
  assert.deepEqual(reopened.sections,p.sections);
  assert.deepEqual(reopened.tracks.map(t=>t.clips),p.tracks.map(t=>t.clips));
});
test('Gaelic II · written grid, repeat endings, transposition, meter and conductor',()=>{
  const written=notation();
  assert.equal(order.length,231);
  assert.equal(written.length,8821);
  assert.deepEqual(chan(10).notes.filter(n=>n.startTime>=at(19)&&n.startTime<at(27)).map(n=>n.midiNote),
    Array.from({length:96},(_,i)=>i%2?62:60),'p. 81 continuous C–D trill');
  assert.equal(details.notes,9481);
  assert.equal(details.notes,written.length+written.filter(n=>n.m>=36&&n.m<=52).length);
  assert.deepEqual([...new Set(written.map(x=>x.m))].sort((a,b)=>a-b),
    Array.from({length:214},(_,i)=>i).filter(i=>i!==167));
  assert.deepEqual([at(1),at(19),at(36),at(53),at(36,0,true),at(56),at(168),at(195),at(214)],
    [.5,108.5,142.5,176.5,182.5,216.5,440.5,602.5,640.5]);
  for(const edge of [36,53,56])assert.ok(!written.some(n=>n.pos<edges[edge]&&n.pos+n.d>edges[edge]+1e-6));
  for(const [part,key,n] of [['Cl','F4',64],['Cl','Fn4',63],['H','D4',55],['Eh','C5',65],
    ['Pic','C6',96],['Db','F2',29],['I','B4',70],['Va','Bn3',59]])assert.equal(pitch(part,key),n);
  assert.deepEqual(chan(0).notes.slice(0,4).map(n=>[n.startTime,n.midiNote]),[[0,55],[.5,60],[1.25,62],[1.5,60]]);
  assert.deepEqual([p.key,p.ppq,p.bpm,p.beatsPerMeasure,p.denominator],['F',960,60,1,8]);
  assert.deepEqual(p.meters.map(e=>[e.beat,e.beatsPerMeasure,e.denominator,e.clickClocks??24]),
    [[.5,12,8,36],[108.5,2,4,24],[440.5,12,8,36],[602.5,2,4,24]]);
  const bpm=m=>p.tempos.findLast(e=>e.beat<=at(m))?.bpm??p.bpm;
  assert.deepEqual([19,156,160,164,166,167,168,195].map(bpm),[132,132,139,146,151,71,60,132]);
  assert.equal(p.sections.length,28);
  assert.equal(p.markers.length,39);
  assert.equal(p.midiEnd,640.5);
  assert.equal(details.bars,231);
  assert.ok(details.duration>445&&details.duration<446);
  assert.ok(p.tracks.every(t=>!t.notes.some(n=>n.startTime<at(168)&&n.endTime>at(167))));
  assert.ok(p.tracks.every(t=>t.notes.at(-1).endTime<=at(213,2)));
});
test('Gaelic II · independent desks, articulations, dynamics and actual TimGM6mb layers',()=>{
  const data=fs.readFileSync(path.join(root,'assets/TimGM6mb.sf2'));
  const sf=new SF2(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  const {lanes}=Project.events.compile(p),intervals=[];
  for(const t of p.tracks){
    const lane=lanes.get(t),last=new Map(),changes=t.events.filter(e=>e.type==='program');
    assert.equal(t.channel===9,t.patch==='128:0');
    for(const n of t.notes){
      assert.ok(n.velocity>=1&&n.velocity<=127&&n.startTime>=0&&n.startTime<n.endTime);
      assert.ok((last.get(n.midiNote)??0)<=n.startTime,t.name+' overlapping key '+n.midiNote);
      last.set(n.midiNote,n.endTime);
      assert.ok(!changes.some(c=>c.beat>n.startTime&&c.beat<n.endTime),t.name+' program during sustain');
      const s=lane.at(n.startTime,n.onOrder),pg=s.program==null?t.patch:'0:'+s.program;
      const layers=sf.match(sf.index.get(pg),n.midiNote,n.velocity).length;
      assert.ok(layers,t.name+' missing TimGM6mb layer for '+pg+' at '+n.midiNote);
      assert.ok([7,10,11,74,91].every(k=>Number.isInteger(s.cc[k])));
      intervals.push([clock.seconds(n.startTime),clock.seconds(n.endTime),t.tone.release/1000,layers]);
    }
  }
  const first=chan(10),trill=first.notes.filter(n=>n.startTime>=at(19)&&n.startTime<at(27));
  assert.equal(first.patch,'0:48');
  assert.ok(!first.events.some(e=>e.type==='program'&&e.beat>=at(19)&&e.beat<at(27)));
  assert.equal(eventAt(first,at(27),'program').value,40);
  for(const [i,n] of trill.entries()){
    if(i%24===0)assert.equal(n.startTime,at(19+i/12));
    if(i<95)assert.ok(n.endTime>trill[i+1].startTime,'continuous two-finger trill');
    if(i<94)assert.ok(n.endTime<trill[i+2].startTime,'no repeated key overlap');
  }
  assert.ok(trill[1].startTime-trill[0].startTime>trill[17].startTime-trill[16].startTime);
  assert.equal(eventAt(chan(10),at(36),'program').value,45);
  assert.equal(eventAt(chan(10),at(168,12),'program').value,48);
  assert.equal(eventAt(chan(10),at(168,12),'cc',74).value,47);
  assert.equal(eventAt(chan(10),at(178),'cc',74).value,64);
  assert.ok(chan(2).events.filter(e=>e.type==='cc'&&e.number===11&&e.beat>=at(188,6)&&e.beat<at(189)).length>=8);
  // Count all matched sample layers, even unlooped ones that may already
  // be silent. Include instrument tails and the scheduler's 110 ms horizon.
  for(const rate of [1,2]){
    const queue=intervals.flatMap(([a,b,r,k])=>[[a/rate,k],[b/rate+r+.11,-k]]);
    let now=0,max=0;
    for(const [,k] of queue.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){now+=k;max=Math.max(max,now);}
    assert.equal(now,0);
    assert.ok(max<144,'layer budget at '+rate+'× exceeded by peak '+max);
  }
});
for(const type of [0,1])test('Gaelic II · SMF '+type+' retains every onset, release, program and controller state',()=>{
  const bytes=Midi.write(p,type);
  assert.equal(bytes[9],type);
  const {project:q,warnings}=Midi.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),p.title);
  assert.deepEqual(warnings,[]);
  assert.deepEqual(gestures(q),expected);
  assert.deepEqual([q.ppq,q.key,q.beatsPerMeasure,q.denominator,Songbook.details(q).length],[960,'F',1,8,640.5]);
  assert.deepEqual(q.meters,p.meters);
  assert.deepEqual(q.markers,p.markers);
  assert.equal(q.bpm,p.bpm);
  assert.equal(q.tempos.length,p.tempos.length);
  for(const [i,e] of q.tempos.entries()){
    assert.equal(e.beat,p.tempos[i].beat);
    assert.ok(Math.abs(60000000/e.bpm-60000000/p.tempos[i].bpm)<.50001);
  }
  assert.ok(Math.abs(Songbook.details(q).duration-details.duration)<.0004);
});
