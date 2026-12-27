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
const score=require('../js/the-man-i-love');
const source=fs.readFileSync(path.join(dir,'songs/the-man-i-love.json'),'utf8');
const p=Project.parse(JSON.parse(source)),clock=Project.clock(p);
const {at}=score,{keyUp}=Project.events;
const [right,left,guitar]=p.tracks;
const tick=x=>Math.round(x*p.ppq);
const notes=(t,m)=>t.notes.filter(n=>n.startTime>=at(m)&&n.startTime<at(m+1));
const pitches=(t,m)=>notes(t,m).map(n=>n.midiNote);
const mean=(t,m)=>notes(t,m).reduce((s,n)=>s+n.velocity,0)/notes(t,m).length;
const span=(a,b)=>clock.seconds(at(b))-clock.seconds(at(a));
const ccIds=[7,10,11,64,74,91,93];
function gestures(project){
  const {lanes}=Project.events.compile(project),got=[];
  for(const t of project.tracks)for(const n of t.notes){
    const s=lanes.get(t).at(n.startTime,n.onOrder);
    got.push([t.channel,n.midiNote,tick(n.startTime),tick(keyUp(n)),tick(n.endTime),n.velocity,n.release,
      s.bend,s.program??Number(t.patch.split(':')[1]),...ccIds.map(k=>s.cc[k]??0)].join('/'));
  }
  return got.sort();
}
function controllers(project){
  return project.tracks.flatMap(t=>t.events.filter(e=>e.type==='bend'||e.type==='cc'&&ccIds.includes(e.number))
    .map(e=>[t.channel,tick(e.beat),e.type,e.number,e.value].join('/'))).sort();
}
const expected=gestures(p);
test('The Man I Love · reproducible public project, shelf routes and editable duo',()=>{
  assert.equal(serialize(score),source);
  assert.deepEqual([p.title,p.key,p.ppq,p.beatsPerMeasure,p.denominator,p.midiEnd],['我爱的人','Eb',960,4,4,336]);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch,t.notes.length]),[[0,'0:4',580],[1,'0:4',306],[2,'0:24',396]]);
  assert.ok(p.tracks.every(t=>t.fontId==='builtin'&&t.fontName==='TimGM6mb.sf2'));
  const {rows,errors}=Songbook.manifest(require('../songs/index.json'));
  assert.deepEqual(errors,[]);
  const {row}=Songbook.route(rows,'the-man-i-love');
  assert.equal(row.title,p.title);
  assert.ok(row.tags.includes('The Man I Love'));
  assert.equal(row.file,'the-man-i-love.json');
  assert.equal(row.spots.length,10);
  const {project,warnings}=Songbook.decode(row,JSON.parse(source));
  assert.deepEqual(warnings,[]);
  for(const spot of row.spots){
    assert.equal(Songbook.route(rows,spot.id).spot,spot);
    const track=project.tracks[Songbook.spotTrack(project,spot)];
    assert.ok(track.notes.some(n=>n.startTime===spot.beat),spot.id);
  }
  assert.equal(p.sections.length,12);
  assert.deepEqual(p.sections.map(s=>s.start),p.markers.map(m=>m.beat));
  for(const t of p.tracks)assert.deepEqual(t.clips.map(c=>[c.start,c.end]),p.sections.map(c=>[c.start,c.end]));
  const reopened=Project.parse(JSON.parse(Project.json(project)));
  assert.deepEqual(gestures(reopened),expected);
  assert.deepEqual(controllers(reopened),controllers(p));
  assert.deepEqual(reopened.sections,p.sections);
});
test('The Man I Love · Harms 7276-4, opening, verse and the first 32-bar refrain',()=>{
  const chart=score.chart();
  assert.equal(chart.reduce((s,e)=>s+e.keys.length,0),1282);
  assert.deepEqual([...new Set(chart.map(e=>e.m))].sort((a,b)=>a-b),Array.from({length:84},(_,i)=>i+1));
  const nominal=chart.flatMap(e=>e.keys.map(k=>[e.t,e.m,k].join('/'))).sort();
  const played=p.tracks.flatMap((t,i)=>t.notes.map(n=>[i,1+Math.floor(n.startTime/4),n.midiNote].join('/'))).sort();
  assert.deepEqual(played,nominal);
  assert.deepEqual(pitches(right,1),[67,75,75,68,75,69,75]);
  assert.deepEqual(pitches(left,4),[39,46,55]);
  assert.ok(keyUp(notes(left,4)[0])<notes(left,4)[2].startTime);
  assert.ok(notes(left,4)[0].endTime>at(4,3.7));
  const line=(m,part)=>chart.filter(e=>e.m===m&&e.part===part).map(e=>e.keys[0]);
  const eb=[63,63,63,63],g=[67,67,67,67],rise=[62,63,65,67,68];
  const verse=[
    eb,rise,g,[65,67,68,70,72],[70,70,70,70],[68,70,72,74,75,74],[70,72],[67,70],
    eb,rise,g,[69,70,72,74,75],[74,72,70],[72],[70,68,67],[68]
  ];
  const a=[70,72,70,72,70,73],b=[70,72,70,73],c=[68,70,68,72],d=[68,70,68,70,68,71];
  const e=[67,68,67,70,67],f=[63,65,67,66,67,75],h=[75,74,70,71];
  const refrain=[
    a,b,a,c,d,[67,68,67,70,68],[67,67],[67],
    a,b,a,c,d,e,[63,63],[63],
    f,h,[74,72,67,69],[71],f,h,[74,72,70,68],[67,65,67,68],
    a,b,a,c,d,e,[63,63],[63]
  ];
  for(const [i,bar] of verse.entries())assert.deepEqual(line(i+5,'verse'),bar,'verse '+(i+5));
  for(const [i,bar] of refrain.entries())assert.deepEqual(line(i+21,'refrain'),bar,'refrain '+(i+21));
  for(const [i,bar] of refrain.slice(-8).entries())assert.deepEqual(line(i+77,'refrain'),bar,'final A '+(i+77));
  for(const m of [17,19])assert.equal(chart.find(e=>e.m===m&&e.part==='verse').x,1);
  for(let m=29;m<=33;m++)assert.deepEqual(pitches(guitar,m),[70,69,68,67].map(k=>k-(m-29)));
  assert.equal(pitches(guitar,37).at(-1),77);
  assert.equal(pitches(right,41).at(-1),77);
  assert.deepEqual(pitches(left,52),[39,46,56,62,55,61,54,60,53,59]);
  assert.deepEqual(pitches(right,52).slice(-8),[65,72,64,70,63,69,62,68]);
  assert.ok(keyUp(notes(guitar,84)[0])>at(84,2.90));
  assert.deepEqual(pitches(right,84).slice(-8),[75,79,82,87,87,91,94,99]);
});
test('The Man I Love · sixteenth pickups, triplets, lead balance and second ending',()=>{
  const details=Songbook.details(p);
  assert.deepEqual([details.notes,details.bars,details.length],[1282,84,336]);
  assert.ok(details.duration>259&&details.duration<263);
  assert.ok(span(4,5)>span(3,4)+1.3&&span(84,85)>span(83,84));
  assert.equal(clock.tempo(at(21)).bpm,72);
  assert.ok(clock.tempo(at(74)).bpm>clock.tempo(at(76)).bpm);
  for(const [i,e] of p.tempos.entries()){
    assert.ok(e.beat>(p.tempos[i-1]?.beat??0));
    assert.notEqual(e.bpm,p.tempos[i-1]?.bpm??p.bpm);
  }
  const grid=(t,m)=>notes(t,m).map(n=>tick(n.startTime-at(m)));
  assert.deepEqual(grid(guitar,21),[720,960,1680,1920,2640,2880]);
  assert.deepEqual(grid(guitar,22),[720,960,1680,1920]);
  assert.deepEqual(grid(guitar,29),[2880,3120,3360,3600]);
  assert.deepEqual(grid(right,61).slice(-3),[2880,3200,3520]);
  assert.deepEqual(grid(right,62).filter(t=>t>=960&&t<1920),[960,1280,1600]);
  assert.deepEqual(pitches(guitar,53).slice(1,4),[58,60,58]);
  for(const m of [5,6,8,21,24,37,45,53,55,57,69,79])assert.ok(mean(guitar,m)>mean(right,m)+17,m+' · guitar');
  for(const m of [16,29,31,33,41,42,61,65,73,74])assert.ok(mean(right,m)>mean(guitar,m)+8,m+' · piano');
  for(const q of [1,2]){
    const roll=[...notes(left,84),...notes(right,84)].filter(n=>n.startTime>=at(84,q)&&n.startTime<at(84,q+.5));
    assert.equal(roll.length,7);
    const spread=clock.seconds(roll.at(-1).startTime)-clock.seconds(roll[0].startTime);
    assert.ok(spread>.076&&spread<.080);
    assert.ok(roll.every((n,i)=>!i||n.startTime>roll[i-1].startTime));
  }
  for(const t of p.tracks)assert.ok(t.notes.every(n=>n.endTime<at(84,3)),'silent final beat');
});
test('The Man I Love · playable keyboard spans, guitar strings and isolated vibrato',()=>{
  // Check simultaneous stopped notes against standard E A D G B E tuning.
  // A feasible shape is an instantaneous bound, not a full fingering.
  function playable(notes,string=0,pressed=[]){
    if(!notes.length)return true;
    for(let i=string;i<6;i++){
      const fret=notes[0]-[40,45,50,55,59,64][i];
      if(fret<0||fret>18)continue;
      const frets=fret?[...pressed,fret]:pressed;
      if(Math.max(...frets)-Math.min(...frets)>4)continue;
      if(playable(notes.slice(1),i+1,frets))return true;
    }
    return false;
  }
  const active=[[],[],[]];
  const seq=p.tracks.flatMap((t,i)=>t.notes.map(n=>({i,n}))).sort((a,b)=>a.n.startTime-b.n.startTime);
  for(const {i,n} of seq){
    assert.ok(keyUp(n)>n.startTime);
    for(let j=0;j<3;j++)active[j]=active[j].filter(prev=>keyUp(prev)>n.startTime);
    active[i].push(n);
    const [r,l,g]=active.map(nn=>nn.map(n=>n.midiNote).sort((a,b)=>a-b));
    assert.ok(playable(g),'guitar at '+n.startTime);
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
  assert.deepEqual(pedal(guitar),[]);
  const bends=guitar.events.filter(e=>e.type==='bend');
  assert.equal(bends.at(-1).value,0);
  const played=new Map();
  for(const e of bends){
    const on=guitar.notes.filter(n=>n.startTime<=e.beat&&keyUp(n)>e.beat);
    assert.equal(on.length,1);
    assert.ok(Math.abs(e.value)*200/8192<8.1);
    played.set(on[0],e.value);
  }
  assert.equal(played.size,6);
  assert.ok([...played.values()].every(v=>v===0));
});
test('The Man I Love · built-in electric piano and guitar mapping at all played velocities and voice budget',()=>{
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
for(const type of [0,1])test('The Man I Love · standard MIDI '+type+' preserves every key and pedal gesture',()=>{
  const bytes=Midi.write(p,type);
  assert.equal(bytes[9],type);
  const {project:q,warnings}=Midi.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),p.title);
  assert.deepEqual(warnings,[]);
  assert.deepEqual([q.ppq,q.key,q.beatsPerMeasure,q.denominator,Songbook.details(q).length],[960,'Eb',4,4,336]);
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
