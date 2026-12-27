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
const score=require('../js/after-youve-gone');
const source=fs.readFileSync(path.join(dir,'songs/after-youve-gone.json'),'utf8');
const p=Project.parse(JSON.parse(source)),clock=Project.clock(p);
const {at}=score,{keyUp}=Project.events;
const [vibes,guitar,bass]=p.tracks;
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
      s.program??Number(t.patch.split(':')[1]),...ccIds.map(k=>s.cc[k]??0)].join('/'));
  }
  return got.sort();
}
function controllers(project){
  return project.tracks.flatMap(t=>t.events.filter(e=>e.type==='cc'&&ccIds.includes(e.number))
    .map(e=>[t.channel,tick(e.beat),e.number,e.value].join('/'))).sort();
}
const expected=gestures(p);
test('After You’ve Gone · reproducible public project, shelf routes and editable trio',()=>{
  assert.equal(serialize(score),source);
  assert.deepEqual([p.title,p.key,p.ppq,p.beatsPerMeasure,p.denominator,p.midiEnd],['你走之后','C',960,4,4,416]);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch,t.notes.length]),[[0,'0:11',339],[1,'0:26',673],[2,'0:32',419]]);
  assert.ok(p.tracks.every(t=>t.fontId==='builtin'&&t.fontName==='TimGM6mb.sf2'));
  const {rows,errors}=Songbook.manifest(require('../songs/index.json'));
  assert.deepEqual(errors,[]);
  const {row}=Songbook.route(rows,'after-youve-gone');
  assert.equal(row.title,p.title);
  assert.ok(row.tags.includes("After You've Gone"));
  assert.equal(row.file,'after-youve-gone.json');
  assert.equal(row.spots.length,10);
  const {project,warnings}=Songbook.decode(row,JSON.parse(source));
  assert.deepEqual(warnings,[]);
  for(const spot of row.spots){
    assert.equal(Songbook.route(rows,spot.id).spot,spot);
    const track=project.tracks[Songbook.spotTrack(project,spot)];
    assert.ok(track.notes.some(n=>n.startTime===spot.beat),spot.id);
  }
  assert.equal(p.sections.length,16);
  assert.deepEqual(p.sections.map(s=>s.start),p.markers.map(m=>m.beat));
  for(const t of p.tracks)assert.deepEqual(t.clips.map(c=>[c.start,c.end]),p.sections.map(c=>[c.start,c.end]));
  const reopened=Project.parse(JSON.parse(Project.json(project)));
  assert.deepEqual(gestures(reopened),expected);
  assert.deepEqual(controllers(reopened),controllers(p));
  assert.deepEqual(reopened.sections,p.sections);
});
test('After You’ve Gone · 1918 verse, complete 20-bar chorus and return',()=>{
  const chart=score.chart();
  assert.equal(chart.reduce((s,e)=>s+e.keys.length,0),1431);
  assert.deepEqual([...new Set(chart.map(e=>e.m))].sort((a,b)=>a-b),Array.from({length:104},(_,i)=>i+1));
  const nominal=chart.flatMap(e=>e.keys.map(k=>[e.t,e.m,k].join('/'))).sort();
  const played=p.tracks.flatMap((t,i)=>t.notes.map(n=>[i,1+Math.floor(n.startTime/4),n.midiNote].join('/'))).sort();
  assert.deepEqual(played,nominal);
  assert.deepEqual(pitches(vibes,1),[67,69,72,76]);
  assert.deepEqual(pitches(guitar,2),[65,67,71,74,76]);
  assert.deepEqual(pitches(guitar,5),pitches(bass,7).map(k=>k+24));
  const line=(m,part)=>chart.filter(e=>e.m===m&&e.part===part).map(e=>e.keys[0]);
  const q=[67,69,72,67,69,72,69],r=[74,76,74];
  const verse=[
    q,r,q,r,[76,75,74],[72,71,69],[74,73,72],[71,72,74],
    q,r,[74,76,74,72,69],[],[69,71,72,69,71,72,74],[76,72,67],[76,69,69,67],[72,71,72]
  ];
  const a=[69,72,74,76],b=[74,76,74,76,74],c=[64,67,69,71],d=[69,71,69,71,69];
  const refrain=[
    a,b,c,d,[69,76,76],[69,74,74],[67,69,67,71,67,69,67],[72,64,67],
    a,b,c,d,[77,76],[74,68,69,76,74],[75,76,72,74,73,74,71],[72,63,64,71,69],
    [67,69,72,76],[65,67,71,74,76],[76,72,76],[72]
  ];
  for(const [i,bar] of verse.entries())assert.deepEqual(line(i+9,'verse'),bar,'verse '+(i+9));
  for(const m of [25,85])for(const [i,bar] of refrain.entries())assert.deepEqual(line(i+m,'head'),bar,'refrain '+(i+m));
  assert.ok(keyUp(notes(guitar,19).at(-1))>at(20,2.9));
  assert.deepEqual(notes(guitar,20),[]);
  assert.equal(notes(vibes,29).filter(n=>n.midiNote===76).length,2);
  assert.ok(keyUp(notes(vibes,44)[0])<at(44,2.5));
  assert.ok(keyUp(notes(vibes,104)[0])>at(104,2.9));
  assert.deepEqual(pitches(vibes,104),[72,76,79,84]);
  assert.deepEqual(pitches(bass,104),[48,43,36]);
});
test('After You’ve Gone · shared swing, soloists, two-feel and walking bass',()=>{
  const details=Songbook.details(p);
  assert.deepEqual([details.notes,details.bars,details.length],[1431,104,416]);
  assert.ok(details.duration>219&&details.duration<223);
  assert.ok(span(4,5)>span(5,6)&&span(104,105)>span(101,102)+.65);
  assert.equal(clock.tempo(at(25)).bpm,112);
  assert.ok(clock.tempo(at(57,2)).bpm>clock.tempo(at(45)).bpm);
  for(const [i,e] of p.tempos.entries()){
    assert.ok(e.beat>(p.tempos[i-1]?.beat??0));
    assert.notEqual(e.bpm,p.tempos[i-1]?.bpm??p.bpm);
  }
  const grid=(t,m)=>notes(t,m).map(n=>tick(n.startTime-at(m)));
  assert.deepEqual(grid(vibes,25),[0,587,960,1547]);
  assert.ok(grid(guitar,25).includes(1547));
  assert.deepEqual(grid(vibes,29),[0,589,1549]);
  assert.deepEqual(grid(bass,31),[0,1920]);
  for(let m=45;m<=63;m++)assert.deepEqual(grid(bass,m),[0,960,1920,2880]);
  assert.deepEqual(pitches(guitar,45).slice(0,4),[69,72,74,76]);
  assert.deepEqual(pitches(guitar,53).slice(0,6),[65,74,67,76,69,77]);
  assert.deepEqual(pitches(bass,65).slice(0,4),[45,48,50,52]);
  assert.deepEqual(pitches(vibes,61),[79,76,74]);
  assert.deepEqual(pitches(vibes,62),[77]);
  for(const m of [46,47,50,52,54,56,58,60,64,66,68,70,72,78])assert.deepEqual(notes(vibes,m),[]);
  for(const m of [25,26,27,28,29,30,31,32,73,74,75,76]){
    assert.ok(mean(vibes,m)>mean(guitar,m)+25,m+' · mallets above chords');
  }
  for(const m of [45,48,49,51,53,55,57])assert.ok(mean(guitar,m)>mean(vibes,m)+17,m+' · guitar');
  for(const m of [65,66,67,68,69,70,71,72,77,78])assert.ok(mean(bass,m)>mean(guitar,m)+27,m+' · bass');
  for(const t of p.tracks)assert.ok(t.notes.every(n=>n.endTime<at(104,3)));
});
test('After You’ve Gone · four mallets, guitar voicings, single bass and releases',()=>{
  function playable(notes,string=0,pressed=[]){
    if(!notes.length)return true;
    for(let i=string;i<6;i++){
      const fret=notes[0]-[40,45,50,55,59,64][i];
      if(fret<0||fret>20)continue;
      const frets=fret?[...pressed,fret]:pressed;
      if(Math.max(...frets)-Math.min(...frets)>4)continue;
      if(playable(notes.slice(1),i+1,frets))return true;
    }
    return false;
  }
  const active=[[],[],[]],rings=[];
  const seq=p.tracks.flatMap((t,i)=>t.notes.map(n=>({i,n}))).sort((a,b)=>a.n.startTime-b.n.startTime);
  for(const {i,n} of seq){
    assert.ok(keyUp(n)>n.startTime);
    for(let j=0;j<3;j++)active[j]=active[j].filter(prev=>keyUp(prev)>n.startTime);
    active[i].push(n);
    const [v,g,b]=active.map(nn=>nn.map(n=>n.midiNote).sort((a,b)=>a-b));
    assert.ok(playable(g),'guitar at '+n.startTime);
    assert.ok(v.length<=4&&v.every(k=>k>=53&&k<=89));
    assert.ok(b.length<=1);
    for(const keys of [v,g])assert.equal(new Set(keys).size,keys.length);
    // This particular arrangement keeps the rubbed seconds brief.
    for(let j=rings.length-1;j>=0;j--){
      const old=rings[j];
      if(old.endTime<=n.startTime){rings.splice(j,1);continue;}
      const gap=Math.abs(old.midiNote-n.midiNote);
      if(gap===1||gap===13){
        const duration=clock.seconds(Math.min(old.endTime,n.endTime))-clock.seconds(n.startTime);
        assert.ok(duration<.31,'sustained clash at '+n.startTime);
      }
    }
    rings.push(n);
  }
  const pedal=t=>t.events.filter(e=>e.number===64).map(e=>[e.beat,e.value]);
  assert.equal(pedal(vibes).at(-1)[1],0);
  assert.ok(vibes.notes.some(n=>n.tail>0));
  assert.deepEqual(pedal(guitar),[]);
  assert.deepEqual(pedal(bass),[]);
});
test('After You’ve Gone · built-in trio mapping at all played velocities and voice budget',()=>{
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
for(const type of [0,1])test('After You’ve Gone · standard MIDI '+type+' preserves every key and pedal gesture',()=>{
  const bytes=Midi.write(p,type);
  assert.equal(bytes[9],type);
  const {project:q,warnings}=Midi.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),p.title);
  assert.deepEqual(warnings,[]);
  assert.deepEqual([q.ppq,q.key,q.beatsPerMeasure,q.denominator,Songbook.details(q).length],[960,'C',4,4,416]);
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
