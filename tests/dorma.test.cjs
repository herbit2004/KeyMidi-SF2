'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Project=global.Project=require('../js/project');
const Midi=require('../js/midi');
const Session=require('../js/session');
const Sections=require('../js/sections');
const Clips=require('../js/clips');
const SoundFont=require('../js/sf2');
const score=require('../js/dorma');
const serialize=require('../tools/score.cjs');
const data=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
const bank=new SoundFont(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
const source=fs.readFileSync(path.join(__dirname,'../songs/dorma.json'),'utf8');
const open=()=>Project.parse(JSON.parse(source));
const end=134;
const tick=x=>Math.round(x*480);
const onGrid=x=>Math.abs(tick(x)-x*480)<1e-6;
const row=n=>[tick(n.startTime),n.midiNote,n.velocity,tick(n.endTime),n.release];

test('Nessun dorma · 1926 年 Ricordi 版原调、三个短小节、乐段及吉他收束',()=>{
  assert.equal(serialize(score),source);
  const p=open(),map=Project.clock(p);
  assert.equal(p.title,'Nessun dorma');
  assert.equal(p.key,'G');
  assert.equal(p.ppq,480);
  assert.deepEqual(p.sections.map(c=>c.start),[0,12,36,50,62,82,92,108,120]);
  assert.deepEqual(p.sections.map(c=>c.end),[12,36,50,62,82,92,108,120,end]);
  assert.deepEqual(p.meters.map(m=>[m.beat,m.beatsPerMeasure,m.denominator]),[
    [40,2,4],[42,4,4],[86,2,4],[88,4,4],[120,2,4],[122,4,4]]);
  assert.deepEqual(p.meters.filter(m=>m.beatsPerMeasure===2).map(m=>map.locate(m.beat).bar),[11,23,32]);
  assert.equal(map.locate(end).bar,36);
  assert.ok(map.seconds(end)>155&&map.seconds(end)<161);
  assert.ok(p.tempos.every(({beat},i)=>onGrid(beat)&&beat>(p.tempos[i-1]?.beat||0)));
  assert.ok(p.tempos.every(({bpm})=>bpm>=20&&bpm<=300));
  assert.deepEqual(p,Project.parse(JSON.parse(Project.json(p,''))));
  p.tracks[0].notes.length=0;p.sections[0].name='changed';
  assert.equal(serialize(score),source);
});

test('第 291–295 页 · 两次呼唤、三连音、女声跨小节连线与高音 B 的原谱拍位',()=>{
  const p=open(),clock=Project.clock(p);
  const lead=score.performance().filter(q=>q.voice===0&&q.touch!=='t');
  const bar=i=>lead.filter(q=>q.bar===i).map(q=>q.note);
  const tune=i=>bar(i).map(n=>n.midiNote);
  assert.deepEqual([1,2,3].flatMap(tune),[62,62,62,62,50,50,50,50]);
  assert.deepEqual(tune(5),[59,59,59,59,59,58,54]);
  const triplets=bar(5).slice(2,5).map(n=>Math.round((n.startTime-18)*3));
  assert.deepEqual(triplets,[0,1,2]);
  assert.deepEqual(tune(10),[62,64,66,64,62,64,61]);
  assert.deepEqual(tune(12),[64,66,67,66,64,66,62]);
  for(const b of [10,11,12])assert.deepEqual(tune(b),tune(b+12));
  assert.ok(bar(23)[0].endTime>88&&bar(23)[0].endTime<88.5);
  assert.deepEqual([29,30,31].flatMap(tune),[62,59,62,67,62,71,69]);
  const high=bar(30).at(-1);
  assert.ok(high.startTime>=115.75&&high.startTime<115.78&&high.endTime<=116);
  assert.ok(clock.seconds(high.endTime)-clock.seconds(high.startTime)>.7);
  assert.equal(high.velocity,Math.max(...p.tracks[0].notes.map(n=>n.velocity)));
  assert.deepEqual(tune(33),[59,64,66,67,66,64,66,62]);
  assert.deepEqual(tune(33).slice(1),tune(12));
  assert.deepEqual(tune(34),[61,62,64,66,67]);
  // Ricordi p. 295 ends with the orchestral ascent. The standalone
  // guitar cadence continues that ascent up to the singer's final A.
  const bass=score.performance().filter(q=>q.voice===2&&q.bar===34);
  assert.deepEqual(bass.map(q=>[q.note.startTime-126,q.note.midiNote]),[[0,45],[1,47],[2,49],[3,45],[3.5,43]]);
  assert.deepEqual(tune(35),[69]);
  assert.equal(tune(35)[0],tune(31)[0]);
});

test('单把 Drop D 古典吉他 · 六弦逐音互斥、按弦跨度和分声部可编辑性',()=>{
  const p=open(),notes=score.performance(),clock=Project.clock(p);
  const tuning=[null,64,59,55,50,45,38];
  let sounding=[];
  assert.deepEqual(p.tracks.map(t=>t.channel),[0,1,2]);
  assert.equal(new Set(p.tracks.map(t=>t.color)).size,3);
  for(const {note:n,bar,string,fret} of notes){
    const where='第 '+bar+' 小节，第 '+string+' 弦第 '+fret+' 品';
    assert.equal(n.midiNote,tuning[string]+fret,where);
    assert.ok(fret>=0&&fret<=10&&Number.isInteger(fret),where);
    assert.ok(n.startTime>=0&&n.endTime<=end&&onGrid(n.startTime)&&onGrid(n.endTime),where);
    assert.ok(clock.seconds(n.endTime)-clock.seconds(n.startTime)>.075,where);
    sounding=sounding.filter(q=>q.note.endTime>n.startTime);
    assert.ok(!sounding.some(q=>q.string===string||q.note.midiNote===n.midiNote),where);
    sounding.push({note:n,string,fret});
    const stopped=sounding.filter(q=>q.fret).map(q=>q.fret);
    assert.ok(sounding.length<=6&&stopped.length<=4,where);
    assert.ok(!stopped.length||Math.max(...stopped)-Math.min(...stopped)<=4,where);
  }
  const lanes=Project.events.compile(p);
  assert.equal(lanes.end,end);
  for(const t of p.tracks){
    assert.equal(t.patch,'0:24');assert.equal(t.fontName,'TimGM6mb.sf2');
    assert.equal(t.fontId,'builtin');assert.ok(t.visible&&!t.mute&&t.name);
    assert.deepEqual(notes.filter(q=>q.voice===t.channel).map(q=>q.note),t.notes);
    const preset=bank.index.get(t.patch);
    for(const n of t.notes){
      const matches=bank.match(preset,n.midiNote,n.velocity);
      assert.ok(matches.length&&matches.every(r=>r.instrument==='Nylon Guitar'));
    }
    const clips=Clips.row(t,clock);
    assert.equal(clips.length,p.sections.length);
    assert.ok(clips.every(c=>c.mark&&!c.conflict&&c.notes.length));
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    assert.ok(t.events.every((e,i)=>onGrid(e.beat)&&(!i||e.beat>=t.events[i-1].beat)));
    assert.ok(!t.events.some(e=>e.type==='cc'&&e.number===64));
    const lane=lanes.lanes.get(t);
    assert.ok(lane.at(84).cc[11]<lane.at(115.75).cc[11]);
    assert.equal(lane.at(end).cc[11],127);
    for(const c of p.sections){
      assert.equal(lane.at(c.end).bend,0);
      assert.ok(!t.notes.some(n=>n.startTime<c.end&&n.endTime>c.end));
    }
  }
  const lead=notes.filter(q=>q.voice===0);
  assert.ok(lead.every(({note:n},i)=>!i||n.startTime>=lead[i-1].note.endTime));
  const bends=p.tracks[0].events.filter(e=>e.type==='bend');
  assert.ok(bends.some(e=>e.value>400)&&bends.some(e=>e.value<-400));
  // Keep the fretting hand within 15 cents at the GM default bend range.
  assert.ok(bends.every(e=>Math.abs(e.value)*200/8192<15));
  for(const e of bends.filter(e=>e.value))assert.ok(notes.some(({voice,fret,note:n})=>
    voice===0&&fret>0&&n.startTime<=e.beat&&n.endTime>e.beat));
});

test('旋律和伴奏独立呼吸，轮指随乐句聚散，与低音交错时也不断流',()=>{
  const p=open(),clock=Project.clock(p),lanes=Project.events.compile(p).lanes;
  const treble=score.performance().filter(q=>q.voice===0);
  const lane=lanes.get(p.tracks[0]);
  const seconds=clock.seconds;
  const first=treble.filter(q=>q.bar<4).map(q=>q.note);
  assert.ok(seconds(first[0].startTime)-seconds(3)>.08);
  assert.ok(first[1].startTime<3.75);
  assert.ok(first[0].velocity-first[1].velocity>10);
  assert.ok(seconds(2)-seconds(1)<(seconds(3)-seconds(2))*.75);
  assert.ok(seconds(first[4].startTime)-seconds(first[3].endTime)>1.25);
  const calls=b=>treble.filter(q=>q.bar===b).map(q=>q.note);
  const high=calls(30).at(-1),answer=calls(32)[0];
  assert.equal(high.midiNote,answer.midiNote);
  assert.ok(high.velocity-answer.velocity>=18);
  assert.ok(lane.at(answer.startTime).cc[74]<lane.at(high.startTime).cc[74]);
  // The tied F# and the first call ring on one string, without a second
  // sampled attack. The hand opens up, then settles at the original pitch.
  for(const [bar,length] of [[15,2.6],[29,3]]){
    const n=calls(bar)[0];
    assert.ok(seconds(n.endTime)-seconds(n.startTime)>length);
    const bends=lane.expression(n.startTime,n.endTime,seconds,n).changes
      .filter(c=>c.event.type==='bend').map(c=>c.event.value);
    assert.ok(Math.max(...bends)>400&&Math.min(...bends)<-400);
    assert.equal(bends.at(-1),0);
  }
  const strokes=treble.filter(q=>q.touch==='t');
  assert.deepEqual([...new Set(strokes.map(q=>q.bar))],[30,31]);
  for(const b of [30,31]){
    const initial=calls(b)[0],ns=strokes.filter(q=>q.bar===b).map(q=>q.note);
    assert.equal(ns.length,b===30?15:30);
    assert.ok(ns.every(n=>n.midiNote===initial.midiNote&&n.velocity<=initial.velocity*.6));
    assert.ok(ns.every(n=>lane.at(n.startTime).cc[74]<40));
    const firstStroke=seconds(ns[0].startTime)-seconds(initial.startTime);
    assert.ok(b===30?firstStroke>1.5:firstStroke>.75&&firstStroke<.9);
    const gaps=ns.slice(1).map((n,i)=>seconds(n.startTime)-seconds(ns[i].startTime));
    assert.ok(gaps.every(v=>v>.078&&v<.132));
    assert.ok(Math.min(...gaps)<.09&&gaps[0]>.1&&gaps.at(-1)>.1);
    const peak=Math.max(...ns.map(n=>n.velocity)),last=ns.at(-1);
    const ring=seconds(last.endTime)-seconds(last.startTime);
    if(b===30){
      assert.ok(peak-ns[0].velocity>20&&peak-last.velocity<4);
      assert.ok(ring>.4&&ring<.6);
    }else{
      assert.ok(peak-last.velocity>12);
      assert.ok(ring>.8&&ring<1);
      const rest=seconds(calls(32)[0].startTime)-seconds(last.endTime);
      assert.ok(rest>.1&&rest<.2);
    }
  }
  for(const t of p.tracks)assert.equal(lanes.get(t).at(end).cc[74],64);
});

test('尾和弦 · 先收弦并留足释放时间，再还原 CC11，不在余音上突然提高表情',()=>{
  const p=open(),clock=Project.clock(p),compiled=Project.events.compile(p);
  assert.equal(compiled.end,end);
  const chord=p.tracks.flatMap(t=>t.notes.filter(n=>n.startTime>=130));
  chord.sort((a,b)=>a.startTime-b.startTime);
  assert.deepEqual(chord.map(n=>n.midiNote),[38,45,54,57,62,69]);
  assert.ok(chord.every((n,i)=>!i||n.startTime>chord[i-1].startTime));
  assert.ok(chord.slice(0,-1).every(n=>n.velocity<chord.at(-1).velocity));
  const spread=clock.seconds(chord.at(-1).startTime)-clock.seconds(chord[0].startTime);
  assert.ok(spread>.15&&spread<.25);
  assert.ok(chord.every(n=>n.endTime===chord[0].endTime));
  for(const t of p.tracks){
    const lane=compiled.lanes.get(t),reset=t.events.at(-1);
    assert.deepEqual(reset,{beat:end-1/480,type:'cc',number:11,value:127});
    for(const n of t.notes.filter(n=>n.startTime>=130)){
      const off=lane.soundingEnd(n);
      assert.ok(clock.seconds(reset.beat)-clock.seconds(off)>.61);
      const {changes}=lane.expression(n.startTime,off,clock.seconds,n);
      const fade=changes.filter(c=>c.event.type==='cc'&&c.event.number===11).map(c=>c.event.value);
      assert.ok(fade.length>1&&fade.every((v,i)=>!i||v<fade[i-1]));
      assert.equal(fade.at(-1),16);
    }
  }
});

for(const format of [0,1])test('Nessun dorma · 两次 SMF '+format+' 往返保留三声部、音色、指触、表情和拍号',()=>{
  const p=open(),clock=Project.clock(p);
  let current=p;
  for(let i=0;i<2;i++){
    const {project:q,warnings}=Midi.read(Midi.write(current,format).buffer,p.title);
    assert.deepEqual(warnings,[]);
    assert.equal(q.key,p.key);assert.equal(q.tracks.length,p.tracks.length);
    assert.deepEqual(q.meters,p.meters);assert.equal(q.tempos.length,p.tempos.length);
    assert.equal(Project.events.compile(q).end,end);
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.ok(Math.abs(Project.clock(q).seconds(end)-clock.seconds(end))<.0001);
    for(const t of p.tracks){
      const copy=q.tracks.find(other=>other.channel===t.channel);
      assert.equal(copy.patch,t.patch);
      if(format===1)assert.equal(copy.name,t.name);
      assert.deepEqual(copy.notes.map(row),t.notes.map(row));
      assert.deepEqual(copy.events.slice(0,3).map(e=>[e.type,e.number,e.value]),
        [['cc',0,0],['cc',32,0],['program',undefined,24]]);
      assert.deepEqual(copy.events.slice(3),t.events);
    }
    current=q;
  }
});

test('Nessun dorma · 22 毫秒模拟调度完整播放及从各段落跳入',()=>{
  const p=open(),played=[],clock=Project.clock(p);
  const audio={ctx:{currentTime:0},font:bank,bankFor:()=>bank,silence(){},start(){},
    play(t,key,v,at,duration,playback,regions){
      assert.ok(duration>0&&playback&&regions.length);
      played.push([t.channel,key,v,at,duration]);
    }};
  const session=new Session(audio,()=>{},msg=>{throw Error(msg);},p);
  session.start();clearInterval(session.timer);
  for(let i=1;session.running&&i<8000;i++){audio.ctx.currentTime=i*.022;session.schedule();}
  assert.equal(session.running,false);assert.equal(session.position,0);
  const expected=p.tracks.flatMap(t=>t.notes.map(n=>[
    t.channel,n.midiNote,n.velocity,clock.seconds(n.startTime),clock.seconds(n.endTime)-clock.seconds(n.startTime)]));
  expected.sort((a,b)=>a[3]-b[3]);
  assert.equal(played.length,expected.length);
  for(const [i,n] of expected.entries()){
    assert.deepEqual(played[i].slice(0,3),n.slice(0,3));
    assert.ok(Math.abs(played[i][3]-n[3])<1e-6&&Math.abs(played[i][4]-n[4])<1e-6);
  }
  for(const c of p.sections){
    played.length=0;session.seek(c.start);session.start();clearInterval(session.timer);
    assert.ok(played.length&&session.beat===c.start,c.name);session.stop();
  }
});
