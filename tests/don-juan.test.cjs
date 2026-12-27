'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const opening=require('../tools/don-juan.cjs');
const {base}=opening;
const Project=global.Project=require(path.join(base,'js/project'));
const Midi=require(path.join(base,'js/midi'));
const Songbook=require(path.join(base,'js/songbook'));
const Font=require(path.join(base,'js/sf2'));
const font=new Font(Uint8Array.from(fs.readFileSync(path.join(base,'assets/TimGM6mb.sf2'))).buffer);
const songDir=path.resolve(__dirname,'../songs');
const catalog=Songbook.manifest(JSON.parse(fs.readFileSync(path.join(songDir,'index.json'),'utf8')));
const notes=p=>p.tracks.flatMap(t=>t.notes);
const onGrid=(n,ppq)=>Math.abs(n*ppq-Math.round(n*ppq))<1e-6;

// A Standard MIDI import can separate a part that changes from arco to
// pizzicato. Compare sounding channel, patch and key, not the count of rows.
function performance(p){
  const lanes=Project.events.compile(p).lanes;
  return p.tracks.flatMap(t=>t.notes.map(n=>{
    const {program}=lanes.get(t).at(n.startTime);
    const patch=program==null?t.patch:(t.channel===9?'128:':'0:')+program;
    return [t.channel,patch,n.midiNote,n.velocity,Math.round(n.startTime*p.ppq),Math.round(n.endTime*p.ppq)].join('/');
  })).sort();
}
function controls(p,mix=false){
  const extra=[];
  if(mix)for(const t of p.tracks)if(t.detune){
    const v=Math.round(8192*(1+t.detune/100));
    for(const [number,value] of [[101,0],[100,1],[6,v>>7],[38,v&127],[101,127],[100,127]])
      extra.push([t.channel,0,'cc',number,value].join('/'));
  }
  return p.tracks.flatMap(t=>t.events.filter(e=>e.beat!==0 || e.type==='cc'&&![0,32].includes(e.number))
    .map(e=>[t.channel,Math.round(e.beat*p.ppq),e.type,e.number,e.value].join('/'))).concat(extra).sort();
}
function validate(piece,{count,stations}){
  const {build,entry,at}=piece;
  const p=build();
  const name=entry.id;
  test(name+' | generated project, catalog and section links',()=>{
    const row=catalog.rows.find(item=>item.id===name);
    assert.deepEqual(row,entry);
    const source=JSON.parse(fs.readFileSync(path.join(songDir,entry.file),'utf8'));
    assert.deepEqual(Project.parse(source),p);
    assert.deepEqual(build(),p);
    assert.equal(notes(p).length,count);
    assert.equal(p.sections[0].start,0);
    assert.equal(p.sections.at(-1).end,p.midiEnd);
    for(const [i,s] of p.sections.entries()){
      assert.ok(s.end>s.start);
      if(i>0)assert.equal(p.sections[i-1].end,s.start);
    }
    for(const spot of row.spots){
      const track=p.tracks[Songbook.spotTrack(p,spot)];
      assert.ok(track?.notes.some(n=>n.startTime>=spot.beat&&n.startTime<spot.beat+4),spot.title);
    }
    const clock=Project.clock(p);
    for(const bar of stations)assert.equal(clock.locate(at(bar)).bar,bar);
  });
  test(name+' | independent channels, playable samples and release headroom',()=>{
    const lanes=Project.events.compile(p).lanes;
    assert.equal(new Set(p.tracks.map(t=>t.channel)).size,p.tracks.length);
    assert.ok(p.tracks.length<=16);
    const load=[];
    for(const t of p.tracks){
      assert.ok(t.notes.length && Project.folders.mix(p).audible(t));
      assert.equal(t.patch.startsWith('128:'),t.channel===9);
      assert.ok(t.events.some(e=>e.number===7&&e.value>0));
      assert.ok(t.events.some(e=>e.number===10));
      assert.ok(t.events.some(e=>e.number===11&&e.beat>0));
      const prev=new Map();
      const seconds=Project.clock(p).seconds;
      for(const n of t.notes){
        assert.ok(onGrid(n.startTime,p.ppq)&&onGrid(n.endTime,p.ppq));
        assert.ok(n.endTime>n.startTime&&n.endTime<=p.midiEnd);
        assert.ok(n.startTime>=(prev.get(n.midiNote)??0));
        prev.set(n.midiNote,n.endTime);
        const s=lanes.get(t).at(n.startTime);
        const patch=s.program==null?t.patch:'0:'+s.program;
        const hit=font.match(font.index.get(patch),n.midiNote,n.velocity);
        assert.ok(hit.length,t.name+' '+patch+' '+n.midiNote);
        assert.ok(s.cc[7]>0&&s.cc[11]>0&&n.velocity>0);
        // Session schedules 110 ms ahead. Retain a further 30 ms margin
        // for the callback that frees the voices after their release.
        load.push([seconds(n.startTime),hit.length],[seconds(n.endTime)+t.tone.release/1000+.14,-hit.length]);
      }
    }
    let layers=0,peak=0;
    for(const [,delta] of load.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
      layers+=delta;peak=Math.max(peak,layers);
    }
    assert.ok(peak<=144,'peak voices with look-ahead: '+peak);
    assert.equal(layers,0);
  });
  for(const format of [0,1])test(name+' | SMF '+format+' channels, notes, controllers, key, tempo and meter map',()=>{
    const performanceIn=performance(p);
    for(const mix of [true,false]){
      const exchange=Midi.exchange(p,{mix});
      assert.deepEqual(exchange.warnings,[]);
      const bytes=Midi.write(exchange.project,format);
      assert.equal(bytes[9],format);
      const {project:out,warnings}=Midi.read(bytes.buffer,entry.title);
      assert.deepEqual(warnings,[]);
      assert.equal(out.ppq,p.ppq);
      assert.deepEqual(performance(out),performanceIn);
      assert.deepEqual(controls(out),controls(p,mix));
      assert.deepEqual(out.meters,p.meters);
      assert.equal(out.beatsPerMeasure,p.beatsPerMeasure);
      assert.equal(out.denominator,p.denominator);
      assert.equal(out.key,p.key);
      const timings=q=>[{beat:0,bpm:q.bpm},...q.tempos].map(t=>[t.beat,Math.round(60e6/t.bpm)]);
      assert.deepEqual(timings(out),timings(p));
      const tail=Project.events.compile(out).end;
      assert.equal(tail,p.midiEnd);
      assert.ok(Math.abs(Project.clock(out).seconds(tail)-Project.clock(p).seconds(p.midiEnd))<.0002);
      for(const s of p.sections)assert.ok(out.markers.some(m=>m.beat===s.start&&m.text===s.name));
      for(const m of p.markers)assert.ok(out.markers.some(u=>u.beat===m.beat&&u.text===m.text));
    }
  });
  return p;
}
const first=validate(opening,{count:4334,stations:[1,9,17,23,30,31,37,40,43,48]});
test('Aibl pp. 5–12 | opening, cut time, bar 30 and pp subito',()=>{
  const {at}=opening;
  assert.equal(first.bpm,168);
  assert.equal(first.key,'E');
  assert.deepEqual(first.meters,[
    {beat:116,beatsPerMeasure:3,denominator:4},
    {beat:119,beatsPerMeasure:2,denominator:2}
  ]);
  assert.equal(at(23),88);assert.equal(at(40),155);assert.equal(at(48),187);
  const lane=ch=>first.tracks.find(t=>t.channel===ch);
  const pitchAt=(ch,min,max)=>lane(ch).notes.filter(n=>n.startTime>=min&&n.startTime<max).map(n=>n.midiNote);
  assert.deepEqual(pitchAt(0,0,4),[55,57,55,60,64,67,72,76]);
  assert.deepEqual(pitchAt(0,at(9),at(11)),[80,76,80,85,82,88]);
  assert.deepEqual(pitchAt(15,at(23),at(24)),[100,97,95]);
  assert.ok(notes(first).every(n=>n.startTime<at(36,4)||n.startTime>=at(37,1)));
  const controls=Project.events.compile(first).lanes;
  const pc=(ch,b,x)=>controls.get(lane(ch)).at(at(b,x)).program;
  assert.equal(pc(1,9),48);assert.equal(pc(1,17),40);
  assert.equal(pc(3,9),45);assert.equal(pc(3,16,12),42);
  assert.equal(pc(4,43,12),45);assert.equal(pc(4,46),43);
  const bass=controls.get(lane(4));
  assert.ok(bass.at(at(43,12.1)).cc[11]<bass.at(at(43,10)).cc[11]-20);
  assert.equal(controls.get(lane(0)).at(first.midiEnd).cc[11],127);
});


const horns=require('../tools/don-juan-horns.cjs');
const second=validate(horns,{count:1564,stations:[1,5,6,12,18,23,29,35,41,42,43]});
test('Aibl pp. 54–59 | horn groups, doubling, lower strings and return in D',()=>{
  const {at}=horns;
  assert.equal(second.bpm,138);
  assert.equal(second.key,'C');
  assert.deepEqual(second.meters,[]);
  assert.equal(second.tempos.at(-1).bpm,184);
  const lane=ch=>second.tracks.find(t=>t.channel===ch);
  const keys=(ch,a,b)=>lane(ch).notes.filter(n=>n.startTime>=at(a)&&n.startTime<at(b)).map(n=>n.midiNote);
  const tune=[55,67,65,64,62,65,64,62,64,62,57,55];
  for(const ch of [10,13]){
    assert.deepEqual(keys(ch,6,12),tune);
    assert.deepEqual(keys(ch,22,28),tune);
  }
  assert.deepEqual(keys(8,22,28),tune);
  assert.ok(lane(10).notes[0].startTime<lane(13).notes[0].startTime);
  assert.ok(lane(10).notes[0].endTime>lane(13).notes[0].endTime);
  assert.deepEqual(keys(3,1,2),[42,43,50,55,46]);
  assert.deepEqual(keys(6,18,24),[79,80,82,84,79,79,77,75,75,74,75,77,75,75,74,72,71]);
  assert.deepEqual(keys(7,24,25),[56,68,68,80]);
  assert.deepEqual(keys(3,35,37),[50,62,60,59,57,60]);
  assert.deepEqual(keys(0,42,44).slice(-5),[82,86,90,94,98]);
  const sound=Project.events.compile(second).lanes;
  const step=(ch,b,x=0)=>sound.get(lane(ch)).at(at(b,x)+.05);
  assert.equal(step(0,7).program,44);assert.equal(step(1,7).program,null);
  assert.equal(step(4,12).program,45);assert.equal(step(4,13).program,43);
  for(const ch of [1,2,3,4])assert.equal(step(ch,43).program,45);
  assert.deepEqual(keys(13,43,44),[50,62]);
  for(const ch of [11,12]){
    const ff=step(ch,41).cc[11],p=step(ch,41,4).cc[11],ff2=step(ch,42,8).cc[11];
    assert.ok(ff-p>35&&ff2-p>35);
  }
  const tail=lane(13).notes.at(-1);
  assert.ok(tail.endTime>at(43,8)&&tail.endTime<=second.midiEnd-.75);
  assert.ok(step(13,43,8).cc[11]<step(13,43).cc[11]-20);
});
