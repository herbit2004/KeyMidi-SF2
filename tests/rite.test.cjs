'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const opening=require('../js/rite-opening');
const base=path.resolve(__dirname,'..');
const Project=global.Project=require(path.join(base,'js/project'));
const Midi=require(path.join(base,'js/midi'));
const Songbook=require(path.join(base,'js/songbook'));
const Font=require(path.join(base,'js/sf2'));
const font=new Font(Uint8Array.from(fs.readFileSync(path.join(base,'assets/TimGM6mb.sf2'))).buffer);
const songDir=path.resolve(__dirname,'../songs');
const catalog=Songbook.manifest(JSON.parse(fs.readFileSync(path.join(songDir,'index.json'),'utf8')));
const notes=p=>p.tracks.flatMap(t=>t.notes);
const onGrid=(n,ppq)=>Math.abs(n*ppq-Math.round(n*ppq))<1e-6;

// A Standard MIDI import can separate a part that changes from bass to
// cello. Compare sounding channel, patch and key, not the count of rows.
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
    .map(e=>[t.channel,Math.round(e.beat*p.ppq),e.type,e.number,mix&&e.type==='cc'&&e.number===7?Math.min(127,Math.round(e.value*Math.sqrt(t.level))):e.value].join('/'))).concat(extra).sort();
}
function validate(piece,{count,stations}){
  const {create:build,entry,at}=piece;
  const p=build();
  const name=entry.id;
  test(name+' | generated project, catalog and section links',()=>{
    const words=[p.title,entry.credit,entry.style,entry.tags,...entry.spots.map(s=>s.title),
      ...p.sections.map(s=>s.name),...p.folders.map(f=>f.name),...p.tracks.map(t=>t.name),
      ...p.markers.filter(m=>/[\u4e00-\u9fff]/.test(m.text)).map(m=>m.text)];
    for(const label of words){
      assert.ok(piece.en[label],label);
      assert.ok(!/[\u4e00-\u9fff]/.test(piece.en[label]));
    }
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
      const keyMap=q=>Project.clock(q).keys.map(({beat,key})=>[beat,key]);
      assert.deepEqual(keyMap(out),keyMap(p));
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
const first=validate(opening,{count:3360,stations:[1,4,10,13,20,25,28,39,46,52,57,62,66,69,75]});

test('R.M.V. 197b pp. 3–11 | metre, written transpositions and rehearsal marks',()=>{
  const {at,clock}=opening;
  assert.equal(clock.bars,75);
  assert.equal(first.bpm,50);
  assert.ok(first.tracks.every(t=>t.level===1.48));
  assert.equal(first.midiEnd,175);
  assert.equal(first.ppq,5040);
  assert.equal(first.meters.length,25);
  assert.deepEqual(first.sections.map(s=>s.start),[0,11,26,32,48,60,66,88,102,114,127,138,149,157]);
  assert.equal(first.tempos.find(t=>t.beat===at(14))?.bpm,66);
  assert.equal(first.tempos.find(t=>t.beat===at(66))?.bpm,50);
  const lane=ch=>first.tracks.find(t=>t.channel===ch);
  const span=(ch,a,b)=>lane(ch).notes.filter(n=>n.startTime>=a&&n.startTime<b);
  const keys=(ch,a,b)=>span(ch,at(a),at(b)).map(n=>n.midiNote);
  const solo=keys(0,1,4);
  assert.deepEqual(solo,[72,71,72,71,67,64,71,69,72,71,72,71,67,64,71,
    69,72,71,72,71,69,74,67,69,72,71,72,71,67,64,71,69,72]);
  const reprise=keys(0,66,69);
  assert.deepEqual(reprise.map(n=>n+1),[...solo.slice(0,7),...solo.slice(15,-1)]);
  assert.deepEqual(keys(7,29,30).slice(-8),[40,43,50,54,52,58,50,43]);
  assert.deepEqual(keys(12,61,62),[80,77,70,75,78,80]);
  assert.deepEqual(keys(14,57,66),[35,40,47,52,56,62]);
  assert.deepEqual(keys(15,69,76),Array(8).fill([61,58,63,58]).flat());
  for(const ch of [0,3,6,12]){
    const notes=lane(ch).notes;
    for(let i=1;i<notes.length;i++)assert.ok(notes[i-1].endTime<=notes[i].startTime);
  }
  const events=Project.events.compile(first).lanes;
  assert.equal(events.get(lane(13)).at(at(62)).program,41);
  assert.equal(events.get(lane(14)).at(at(57)).program,42);
  assert.equal(events.get(lane(0)).at(at(69)).bend,0);
  for(const t of first.tracks){
    const s=events.get(t).at(first.midiEnd);
    assert.equal(s.cc[11],127);
    assert.equal(s.cc[1]??0,0);
  }
});
test('R.M.V. 197b pp. 3–11 | independent figures, vertical chords and fermatas',()=>{
  const {at}=opening,score=opening.notation();
  const inBar=(id,bar,unit)=>score.filter(n=>n.id===id&&n.bar===bar&&Math.abs(n.len-unit)<.0001);
  assert.equal(inBar('bn',3,4/5).length,5);
  assert.equal(inBar('fl',50,.5).length,16);
  assert.equal(inBar('fl',56,2/7).length,7);
  assert.equal(inBar('ob',60,2/7).length,14);
  const time=Project.clock(first).seconds;
  assert.ok(time(at(1,4))>1.55);
  assert.ok(time(at(66,4))-time(at(66))>1.55);
  assert.ok(time(at(76))>179&&time(at(76))<183);
  assert.ok(notes(first).every(n=>time(n.endTime)-time(n.startTime)>.021));
});


const augurs=require('../js/rite-augurs');
const second=validate(augurs,{count:11529,stations:[1,9,17,23,30,35,43,52,60,72,78,83,89,99,107,113,114,115,125,133,141,149,157,161,165,169,172]});
test('R.M.V. 197b pp. 11–27 | rehearsal marks, two fermatas, metre and changing signature',()=>{
  const {at,clock}=augurs,p=second;
  assert.equal(clock.bars,172);
  assert.equal(p.midiEnd,346);
  assert.equal(p.ppq,5040);
  assert.equal(p.bpm,112);
  assert.equal(p.beatsPerMeasure,2);
  assert.deepEqual(p.meters,[
    {beat:224,beatsPerMeasure:3,denominator:4},
    {beat:230,beatsPerMeasure:2,denominator:4}
  ]);
  assert.deepEqual(p.sections.map(s=>s.start),[
    0,16,32,44,58,68,84,102,118,142,154,164,
    176,196,212,230,250,266,282,298,314,322,330,338
  ]);
  assert.deepEqual(Project.clock(p).keys.map(x=>[x.beat,x.key]),[[0,'Eb'],[282,'C']]);
  const {seconds}=Project.clock(p);
  for(const bar of [70,71])assert.ok(seconds(at(bar+1))-seconds(at(bar))>1.55);
  assert.ok(seconds(p.midiEnd)>184&&seconds(p.midiEnd)<188);
  assert.ok(notes(p).every(n=>seconds(n.endTime)-seconds(n.startTime)>.024));
  for(const n of augurs.notation())assert.ok(n.beat+n.len/4<=p.midiEnd);
});
test('R.M.V. 197b p. 11 | eight-note sonority and six off-centre horn attacks',()=>{
  const t=ch=>second.tracks.find(t=>t.channel===ch);
  const chord=[40,44,47,52,55,58,61,63],accent=[9,11,17,20,24,29];
  const first32=ch=>t(ch).notes.filter(n=>n.startTime<16);
  assert.equal(first32(0).length,0);
  assert.equal(first32(12).length,48);
  const horn=first32(12),strings=[1,2,3,4].flatMap(first32);
  const hit=(seq,i)=>seq.filter(n=>Math.round(n.startTime*2)===i);
  const keys=ns=>ns.map(n=>n.midiNote).sort((a,b)=>a-b);
  for(let i=0;i<32;i++){
    assert.deepEqual(keys(hit(strings,i)),chord);
    assert.deepEqual(keys(hit(horn,i)),accent.includes(i)?chord:[]);
    if(accent.includes(i)){
      assert.ok(hit(strings,i).every(n=>n.velocity>=98));
      assert.ok(hit(strings,i).every(n=>n.endTime-n.startTime>.32));
    }else assert.ok(hit(strings,i).every(n=>n.endTime-n.startTime<.3));
  }
  const motif=[61,58,63,58];
  const figure=(ch,bar)=>t(ch).notes.filter(n=>n.startTime>=augurs.at(bar)&&n.startTime<augurs.at(bar+1)).map(n=>n.midiNote);
  assert.deepEqual(figure(8,9),motif);
  assert.deepEqual(figure(13,78),motif.map(note=>note+12));
  assert.deepEqual(figure(12,107),motif);
});
test('R.M.V. 197b pp. 16–27 | program boundaries, tuned percussion, grace attacks and chromatic tuplets',()=>{
  const {at}=augurs,p=second,lanes=Project.events.compile(p).lanes;
  const t=ch=>p.tracks.find(t=>t.channel===ch);
  const prog=(ch,b,x)=>lanes.get(t(ch)).at(at(b,x)).program;
  for(const track of p.tracks){
    for(const ev of track.events.filter(e=>e.type==='program')){
      assert.ok(!track.notes.some(n=>n.startTime<ev.beat&&n.endTime>ev.beat),track.name);
    }
    const s=lanes.get(track).at(p.midiEnd);
    assert.equal(s.cc[11],127);
    assert.equal(s.cc[1]??0,0);
  }
  assert.equal(prog(0,35),48);
  assert.equal(prog(4,73),40);
  assert.equal(prog(4,115),45);
  assert.equal(prog(4,133),43);
  assert.equal(prog(4,157),45);
  assert.equal(prog(4,161),43);
  assert.equal(prog(8,125),9);
  assert.equal(prog(8,141),69);
  assert.equal(prog(13,104),59);
  assert.equal(prog(13,119),56);
  const notesOf=(ch,a,b)=>t(ch).notes.filter(n=>n.startTime>=at(a)&&n.startTime<at(b)).map(n=>n.midiNote);
  assert.deepEqual(notesOf(9,71,72),[36]);
  assert.deepEqual(notesOf(9,125,133),Array(16).fill(81));
  assert.deepEqual(notesOf(8,125,133),Array(8).fill([80,82]).flat());
  assert.deepEqual(notesOf(15,115,116),[49,46,51,46]);
  assert.deepEqual(notesOf(6,157,158).filter(n=>n<79),Array.from({length:14},(_,i)=>65+i));
  assert.deepEqual(notesOf(5,72,73).slice(0,3),[93,96,98]);
  const grace=t(0).notes.filter(n=>n.startTime>=at(77,6)&&n.startTime<at(78));
  assert.equal(grace.length,3);
  for(const n of grace)assert.equal(lanes.get(t(0)).at(n.startTime).program,40);
});

test('R.M.V. 197b pp. 3–11 | clarinet, alto flute subdivisions and the horn cadence',()=>{
  const rows=opening.notation();
  const part=(id,bar,condition=()=>true)=>rows.filter(n=>n.id===id&&n.bar===bar&&condition(n));
  const pitch=notes=>notes.map(n=>n.key);
  assert.deepEqual(pitch(part('eh',11)),[63,61,66,68,63,66,61]);
  assert.deepEqual(pitch(part('cl',27,n=>n.len===.5)),[76,75,74,73,75,73,72,71,69,77,76,75,74,73,72,71]);
  assert.deepEqual(pitch(part('fl',50,n=>n.len===.5)),[62,64,69,67,66,64,66,62,64,66,69,67,66,64,66,62]);
  assert.equal(part('fl',51,n=>n.len===.5).length,8);
  assert.deepEqual(pitch(part('fl',51,n=>n.len===.4)),[64,66,69,67,66,64,66,62,64,60]);
  assert.deepEqual(pitch(part('fl',52,n=>n.len===.4)),[62,64,66,69,67,66,64,62,64,60]);
  const ob=part('ob',54);
  assert.deepEqual(pitch(ob),[77,77,75,77,75,77,75,77,72]);
  assert.equal(ob[1].x,4);
  assert.equal(ob.at(-1).x,10);
  assert.ok(Math.abs(ob.at(-1).x+ob.at(-1).len-12-part('ob',55)[0].x)<1e-6);
  assert.deepEqual(pitch(part('horn',73)),[63,67]);
});

test('R.M.V. 197b pp. 15–27 | grace notes, octave signs and transposed solos',()=>{
  const rows=augurs.notation();
  const part=(id,bar,condition=()=>true)=>rows.filter(n=>n.id===id&&n.bar===bar&&condition(n));
  const pitch=notes=>notes.map(n=>n.key);
  const byBeat=(id,bar,x)=>pitch(part(id,bar,n=>n.x===x)).sort((a,b)=>a-b);
  let grace=0;
  for(let b=62;b<=69;b++){
    const lower=part('ob',b,n=>n.key<72),upper=part('ob',b,n=>n.key>=72);
    assert.deepEqual(lower.map(n=>[n.x,n.key+12]),upper.map(n=>[n.x,n.key]));
    for(const n of lower)if(n.grace.length){
      assert.deepEqual(n.grace,[n.key-2]);
      grace++;
    }
  }
  assert.equal(grace,13);
  assert.deepEqual(byBeat('low',71,4),[29,41]);
  assert.deepEqual(part('pic',72).flatMap(n=>n.grace),[93,96,98,93,88,86]);
  assert.deepEqual(part('fl',72).flatMap(n=>n.grace),[92,88,86]);
  assert.deepEqual(pitch(part('cl',73)),[79,84,79,76,72,67,60]);
  assert.deepEqual(pitch(part('horn',89)),[67,69,65,67,72]);
  assert.deepEqual(pitch(part('horn',90)),[70,69,67,69,65]);
  assert.equal(part('horn',91).at(-1).key,69);
  assert.equal(part('horn',95)[0].key,69);
  assert.deepEqual(byBeat('ob',156,4),[71,74,77,79]);
  assert.deepEqual(byBeat('ob',160,0),[72,75,79,83]);
  for(let b=161;b<=172;b++){
    for(const x of new Set(part('ob',b).map(n=>n.x)))assert.ok(byBeat('ob',b,x).length<=4);
  }
  for(const b of [162,166])assert.deepEqual(byBeat('tr',b,1),[84]);
  for(const b of [164,168,172]){
    assert.deepEqual(byBeat('v1',b,7),[b===172?79:91]);
    assert.deepEqual(byBeat('v2',b,7),[79]);
  }
});
