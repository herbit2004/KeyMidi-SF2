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
  assert.equal(tune(35).at(-1),67);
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
  const tremolo=notes.filter(q=>q.touch==='t');
  assert.deepEqual([...new Set(tremolo.map(q=>q.bar))],[15,29,30,31]);
  const calls=[29,30,31].map(b=>tremolo.filter(q=>q.bar===b).map(q=>q.note));
  assert.deepEqual(calls.map(a=>a.length),[6,12,12]);
  assert.ok(calls[1].at(-1).velocity>calls[1][0].velocity);
  assert.ok(calls[2].at(-1).endTime-calls[2].at(-1).startTime>1);
  const bends=p.tracks[0].events.filter(e=>e.type==='bend');
  assert.ok(bends.some(e=>e.value>100)&&bends.some(e=>e.value<-100));
  assert.ok(bends.every(e=>Math.abs(e.value)<350));
  for(const e of bends.filter(e=>e.value))assert.ok(notes.some(({voice,fret,note:n})=>
    voice===0&&fret>0&&n.startTime<=e.beat&&n.endTime>e.beat));
});

test('尾和弦 · 先收弦并留足释放时间，再还原 CC11，不在余音上突然提高表情',()=>{
  const p=open(),clock=Project.clock(p),compiled=Project.events.compile(p);
  assert.equal(compiled.end,end);
  const chord=p.tracks.flatMap(t=>t.notes.filter(n=>n.startTime>=130));
  assert.equal(chord.length,5);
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
