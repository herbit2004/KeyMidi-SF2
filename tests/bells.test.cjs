'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project');
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const score=require('../js/bells'),serialize=require('../tools/score.cjs'),SoundFont=require('../js/sf2');
const data=fs.readFileSync(path.join(__dirname,'../songs/bells.json'),'utf8');
const p=Project.parse(JSON.parse(data)),E=Project.events,clock=Project.clock(p);
const get=ch=>p.tracks.find(t=>t.channel===ch);
const bar=b=>(b-1)*4,tick=b=>Math.round(b*p.ppq),end=bar(125);
const inBars=(ch,b,until=b+1)=>get(ch).notes.filter(n=>n.startTime>=bar(b) && n.startTime<bar(until));
const pitches=(...args)=>inBars(...args).map(n=>n.midiNote);

test('夜雪来信 · 开头的五度钟声在尾声倒转，钢琴悬挂和声落到降 B，刷鼓留出首尾',()=>{
  const bpm=beats=>beats.map(beat=>clock.tempo(beat).bpm);
  assert.deepEqual(bpm([0,2,4,6,8,12,16]),[90,96,100,106,112,118,123]);
  assert.deepEqual(bpm([480,484,486,488,490,492,494]),[120,109,99,90,79,72,61]);
  assert.deepEqual(p.tracks.filter(t=>inBars(t.channel,1).length).map(t=>t.channel),[2,3]);
  assert.deepEqual(pitches(2,1),[77,84]);
  assert.deepEqual(pitches(2,121),pitches(2,1).reverse());
  assert.deepEqual(inBars(2,1).map(n=>tick(n.startTime)),[0,480]);
  assert.ok(inBars(2,1)[0].endTime>inBars(2,1)[1].startTime);
  assert.deepEqual(pitches(3,1),[53,60,63,67]);
  assert.deepEqual(pitches(4,2),[41]);
  assert.deepEqual(pitches(9,2),[51,44]);
  assert.deepEqual(pitches(3,4),[51,58,60,67,51,57,62,67]);
  assert.equal(pitches(4,5)[0],34);
  assert.deepEqual(pitches(1,121,123),[67,66]);
  assert.deepEqual(pitches(2,122,124),[78,72,77,75]);
  for(const ch of [0,1,9])assert.equal(inBars(ch,123,125).length,0);
  assert.deepEqual(pitches(4,124),[34]);
  assert.deepEqual(pitches(2,124),[77,82]);
  assert.deepEqual(inBars(2,124).map(n=>tick(n.startTime-bar(124))),[480,960]);
  const ringing=p.tracks.flatMap(t=>t.notes.filter(n=>n.endTime===end));
  assert.deepEqual(ringing,[inBars(2,124).at(-1)]);
});

test('夜雪来信 · 1888 年的完整副歌在钢琴、颤音琴与合奏中各唱八小节，关系小调自然转回',()=>{
  assert.equal(p.title,'夜雪来信');
  assert.deepEqual(clock.keys.map(x=>[clock.locate(x.beat).bar,x.key]),[[1,'Bb'],[37,'Gm'],[55,'Bb']]);
  assert.deepEqual(p.sections.map(s=>clock.locate(s.start).bar),[1,5,13,21,37,53,57,73,89,105,113,121]);
  assert.equal(p.ppq,480);
  assert.equal(clock.locate(end-1/p.ppq).bar,124);
  assert.equal(Math.round(clock.seconds(end)*1000),241206);
  assert.equal(clock.tempo(bar(5)).bpm,123);
  assert.equal(clock.tempo(bar(112)).bpm,clock.tempo(bar(113)).bpm);
  assert.ok(clock.tempo(bar(124)+2).bpm<clock.tempo(bar(123)).bpm);
  const bells=[74,74,74,74,74,74],answer=[74,77,70,72,74];
  const next=[75,75,75,75,75,74,74,74,74];
  const melody=[...bells,...answer,...next,74,72,72,70,72,77,
    ...bells,...answer,...next,77,77,75,72,70];
  const top=(a,b)=>inBars(3,a,b).filter(n=>n.midiNote>=70);
  const first=top(5,13);
  assert.deepEqual(first.map(n=>n.midiNote),melody);
  const offsets=b=>top(b,b+1).map(n=>tick(n.startTime-bar(b)));
  for(const k of [5,9])assert.deepEqual(offsets(k),[0,300,480,960,1260,1440]);
  for(const k of [6,10])assert.deepEqual(offsets(k),[0,300,480,840,960]);
  for(const k of [7,11])assert.deepEqual(offsets(k),[0,300,480,840,960,1260,1440,1680,1800]);
  assert.deepEqual(offsets(8),[0,300,480,780,960,1260]);
  assert.deepEqual(offsets(12),[0,300,480,780,960]);
  assert.deepEqual(top(5,6).map(n=>tick(E.keyUp(n)-n.startTime)),[165,99,389,165,99,408]);
  assert.equal(inBars(0,5,21).length,0);
  assert.equal(inBars(1,5,13).length,0);
  assert.deepEqual(pitches(2,5,13),[74]);
  assert.equal(inBars(0,113,121).length,0);
  assert.deepEqual([27,28,29,53,54,55,111,112,113].map(b=>pitches(4,b)[0]),[33,38,31,36,41,34,41,41,34]);
  assert.deepEqual(pitches(4,5),[34,41]);
  assert.deepEqual(pitches(4,13),[34,38,41,39]);

  // A reply starts under a higher ringing note. A pitch threshold would
  // also remove the B flats from the tune and miss the B–C answer.
  const mallets=inBars(2,13,21);
  const lower=mallets.filter(n=>mallets.some(m=>m.midiNote>n.midiNote &&
    m.startTime<=n.startTime && n.startTime<m.endTime));
  assert.deepEqual(lower.map(n=>[clock.locate(n.startTime).bar,tick(n.startTime%4),n.midiNote]),[
    [14,1260,70],[14,1560,67],[18,960,65],[18,1440,68],[18,1740,71],[19,0,72]
  ]);
  const second=mallets.filter(n=>!lower.includes(n));
  assert.equal(second.length,51);
  assert.ok(second.every((n,i)=>!i||tick(n.startTime-second[i-1].startTime)>=120));
  assert.deepEqual(second.map(n=>n.midiNote),melody);
  const reprise=top(113,121).filter(n=>tick(n.startTime-bar(116))!==1860);
  assert.deepEqual(reprise.map(n=>n.midiNote),melody);
  const shift=second.map((n,i)=>tick(n.startTime-bar(13))-tick(first[i].startTime-bar(5)));
  assert.ok(shift.includes(-60)&&shift.includes(60));
  assert.ok(shift.every(x=>Math.abs(x)<=60));
  assert.deepEqual(second.filter(n=>clock.locate(n.startTime).bar===14).slice(-3).map(n=>n.midiNote),[70,72,74]);
  assert.deepEqual(pitches(2,16),[74,72,72,70,72,77]);
  const bell=inBars(2,16).at(-1);
  assert.ok(bell.endTime-bell.startTime>1.32);
  const guitar=inBars(1,16).at(-1);
  assert.deepEqual([guitar.midiNote,tick(guitar.startTime-bar(16))],[57,1740]);
  assert.ok(guitar.startTime<bell.endTime && guitar.endTime>inBars(2,17)[0].startTime);
  assert.equal(get(2).events.some(e=>e.type==='bend'),false);
  const slide=get(1).events.filter(e=>e.type==='bend'&&e.beat>=bar(13)&&e.beat<bar(21));
  assert.equal(slide[0].beat,guitar.startTime);
  assert.ok(slide[0].value< -3000 && slide.at(-1).beat<bar(17));
  assert.ok(slide.every((e,i)=>!i || e.value>slide[i-1].value));
  assert.equal(slide.at(-1).value,0);
});

const starts=(ch,b,z=b+1)=>inBars(ch,b,z).map(n=>tick(n.startTime-bar(b)));
test('夜雪来信 · 单簧管连线与五连音，爵士吉他换把、跨小节重音、八度和短暂加倍',()=>{
  assert.deepEqual(pitches(0,21),[74,77,70,72,74]);
  assert.deepEqual(starts(0,33).slice(2,7),[480,672,864,1056,1248]);
  assert.ok(inBars(0,33).at(-1).endTime>bar(34));
  assert.deepEqual(pitches(1,36).slice(-3),[57,60,61]);
  assert.deepEqual(pitches(1,37),[62,50,53,55]);
  const cross=inBars(1,38,40).slice(0,13);
  assert.deepEqual(cross.filter(n=>n.velocity>=98).map(n=>tick(n.startTime-bar(38))),[0,780,1440,2220,2880]);
  assert.ok(cross.filter((_,i)=>i%3!==0).every(n=>n.velocity<90));
  assert.deepEqual(starts(1,42).slice(-8),[960,1080,1200,1320,1440,1560,1680,1800]);
  for(const b of [45,46]){
    assert.deepEqual([...new Set(starts(1,b))],(b===45?[0,640,1280]:[160,800,1440]));
    const keys=pitches(1,b);
    for(const i of [0,2,4])assert.equal(keys[i+1]-keys[i],12);
    assert.deepEqual(starts(4,b),[0,480,960,1440]);
  }
  assert.deepEqual(starts(1,48).slice(-7),[1080,1200,1320,1440,1560,1680,1800]);
  for(const ch of [0,2,3,4,9])assert.ok(inBars(ch,48).every(n=>n.endTime<=bar(48)+2));
  assert.equal(pitches(1,52).at(-1),59);
  assert.equal(pitches(2,53)[0],60);
  assert.equal(inBars(2,37,53).length,0);
  assert.equal(inBars(0,37,105).length,0);
  assert.equal(inBars(1,53,105).length,0);
  assert.equal(inBars(2,53,57).length,21);
  assert.ok(inBars(2,53,57).some(n=>n.endTime-n.startTime>1.25));
  assert.equal(inBars(2,57,73).length,0);
});

test('夜雪来信 · 钢琴拆拍时低音仍走四拍，属七解决到降 B 大调后接贝斯独奏',()=>{
  assert.deepEqual(starts(4,57,73),Array.from({length:64},(_,i)=>480*i));
  assert.equal(clock.tempo(bar(57)).bpm,clock.tempo(bar(72)).bpm);
  assert.ok(inBars(3,57).some(n=>n.midiNote>=70&&n.endTime>bar(58)));
  assert.ok(inBars(3,58).some(n=>n.midiNote<60&&n.startTime===bar(58)));
  assert.ok(inBars(3,57,73).some(n=>n.tail>.08));
  assert.equal(get(3).events.some(e=>e.type==='bend'||e.number===1),false);
  const run=inBars(3,60).filter(n=>n.startTime>=bar(60)+2&&n.midiNote>=60);
  assert.deepEqual(run.map(n=>tick(n.startTime-bar(60))),[960,1080,1200,1320,1440,1560,1680,1800]);
  assert.equal(run.at(-1).midiNote-1,pitches(3,61)[2]);
  assert.deepEqual(starts(3,67).filter(t=>t>=480&&t<1440),[480,672,864,1056,1248]);
  assert.deepEqual(inBars(3,68).filter(n=>n.midiNote>70&&n.startTime>=bar(68)+2&&n.startTime<bar(68)+3)
    .map(n=>tick(n.startTime-bar(68))),[960,1040,1120,1200,1280,1360]);
  assert.deepEqual(pitches(3,72).slice(-2),[57,63]);
  assert.deepEqual(pitches(3,73).slice(0,2),[58,62]);
  assert.deepEqual(pitches(4,73).slice(0,4),[34,41,43,46]);
  assert.deepEqual(starts(4,82).slice(-4),[480,600,720,840]);
  const top=Math.max(...pitches(4,73,89));
  assert.ok(Math.min(...pitches(3,73,89))>=top+3,'钢琴给贝斯留音域');
  assert.ok(inBars(2,82)[0].startTime>inBars(4,82).at(-1).endTime);
});

test('夜雪来信 · 贝斯和鼓从两小节换手到两拍，鼓面做节奏应答，不用嗵鼓拼旋律',()=>{
  const drum=get(9),wires=drum.notes.filter(n=>n.midiNote===40);
  assert.ok(wires.length>=38);
  for(const n of wires){
    assert.ok(n.endTime-n.startTime<=2);
    assert.ok(!drum.notes.some(m=>[43,45,47,48,49,50,51,53].includes(m.midiNote)&&
      m.startTime>=n.startTime&&m.startTime<n.endTime),'画圈时腾出另一只手');
  }
  assert.deepEqual([...new Set(pitches(9,89,105))].sort(),[36,37,38,40,43,44,45,48]);
  const toms=inBars(9,89,105).filter(n=>[43,45,48].includes(n.midiNote));
  assert.equal(toms.length,14);
  assert.ok(toms.every(n=>tick(n.endTime-n.startTime)<=82 && n.velocity<80));
  assert.deepEqual([...new Set(toms.map(n=>clock.locate(n.startTime).bar))],[91,92,93,98,100,102,103]);
  const hand=(b,z)=>inBars(9,b,z).filter(n=>[37,38].includes(n.midiNote)&&n.velocity>=85);
  assert.deepEqual(starts(4,89),[0,780,1440]);
  assert.deepEqual(hand(91,92).map(n=>tick(n.startTime-bar(91))),starts(4,89));
  for(const [a,b] of [[89,91],[95,97],[97,98],[99,100]]){
    assert.ok(inBars(4,a,b).length>=5);
    assert.equal(hand(a,b).length,0);
  }
  for(const [a,b] of [[91,93],[93,95],[98,99],[100,101]]){
    assert.ok(inBars(4,a,b).length<=3);
    assert.ok(hand(a,b).length>=2);
  }
  assert.deepEqual(starts(9,93).filter(x=>x>1440),[1520,1600,1680,1760,1840]);
  for(const b of [101,102,103]){
    const first=b!==102;
    assert.ok(inBars(4,b).every(n=>(n.startTime<bar(b)+2)===first));
    assert.ok(hand(b,b+1).some(n=>(n.startTime<bar(b)+2)!==first));
  }
  assert.deepEqual(starts(4,104),[0,780,1260]);
  for(const key of [36,38])assert.deepEqual(inBars(9,104).filter(n=>n.midiNote===key)
    .map(n=>tick(n.startTime-bar(104))),starts(4,104));
  for(const t of p.tracks)assert.ok(inBars(t.channel,104).every(n=>n.endTime<=bar(104)+3));
  assert.equal(inBars(0,105)[0].startTime,bar(105));
});

test('夜雪来信 · 踏镲守住二四拍，手脚线性交替，从前八后十六和反向节型切到三连、十六与六连音',()=>{
  // Ignore the left foot when inspecting the single-stroke line. Matching
  // the ordered drums as well as the offsets catches doubled hand/foot hits.
  const cell=(b,beat,offsets,drums)=>{
    const start=bar(b)+beat-1;
    const line=inBars(9,b).filter(n=>n.midiNote!==44 && n.startTime>=start && n.startTime<start+1);
    assert.deepEqual(line.map(n=>tick(n.startTime-start)),offsets,b+' / '+beat);
    assert.deepEqual(line.map(n=>n.midiNote),drums,b+' / '+beat);
  };
  for(const b of [91,92,93,94,98,100,101,102,103]){
    assert.deepEqual(inBars(9,b).filter(n=>n.midiNote===44).map(n=>tick(n.startTime-bar(b))),[480,1440]);
  }
  const early=[0,120,240],late=[0,240,360],three=[0,160,320];
  const four=[0,120,240,360],six=[0,80,160,240,320,400];
  cell(91,1,late,[38,36,38]);
  cell(91,3,early,[38,48,36]);
  cell(92,1,three,[48,38,36]);
  cell(92,2,three,[38,45,36]);
  cell(93,3,four,[38,36,38,36]);
  cell(93,4,six,[38,38,36,48,38,36]);
  cell(94,3,[],[]);
  cell(98,1,late,[36,38,38]);
  cell(98,2,early,[38,36,38]);
  cell(98,3,three,[48,38,36]);
  cell(100,3,four,[38,38,36,45]);
  cell(100,4,four,[38,36,43,38]);
  cell(101,3,late,[38,38,36]);
  cell(101,4,early,[37,38,36]);
  cell(102,1,three,[38,38,36]);
  cell(102,2,three,[38,45,36]);
  assert.deepEqual(starts(4,102),[960,1120,1280,1440]);
  cell(103,3,four,[37,38,36,48]);
  cell(103,4,six,[38,38,36,45,43,36]);
});

test('夜雪来信 · 乐器交接、合奏切口、起拍和力度',()=>{
  for(const [ch,b,until,n] of [[0,21,37,65],[1,37,53,90],[3,57,73,160],
    [4,73,89,76],[9,89,105,120]]){
    const line=inBars(ch,b,until);
    assert.ok(line.length>=n);
    assert.ok(new Set(line.map(n=>n.velocity)).size>=10);
    const offsets=new Set(line.map(n=>tick(n.startTime)%p.ppq));
    for(const offset of [300,160,320])assert.ok(offsets.has(offset),ch+' / '+offset);
    if(ch!==9){
      assert.ok(line.some(q=>q.endTime-q.startTime>.8));
      assert.ok(line.some(q=>q.endTime-q.startTime<.25));
    }
  }
  assert.equal(inBars(1,105,107).length,0);
  assert.equal(inBars(0,107,109).length,0);
  for(const b of [109,110]){
    assert.equal(inBars(0,b).length,3);
    assert.equal(inBars(1,b).length,3);
    assert.ok(inBars(0,b).at(-1).endTime<=bar(b)+2);
    assert.equal(inBars(1,b)[0].startTime,bar(b)+2);
  }
  for(const ch of [0,1,2,3,4,9]){
    assert.ok(starts(ch,112).includes(780));
    assert.ok(inBars(ch,112).every(n=>n.endTime<=bar(112)+2||ch===0&&n.startTime>=bar(112)+3));
    assert.equal(inBars(ch,113)[0]?.startTime,ch===0||ch===2?undefined:bar(113));
    if(!ch)continue;
    const cut=bar(114)+2.625;
    assert.ok(inBars(ch,114).every(n=>n.endTime<=cut||n.startTime>=cut+1));
    assert.ok(starts(ch,114).includes(1740));
    assert.equal(starts(ch,115).includes(0),false);
    for(const tick of [0,840,1260,1740])assert.ok(starts(ch,119).includes(tick));
  }
  for(const [ch,b] of [[0,21],[1,37],[4,73],[4,78],[4,85]]){
    const bends=get(ch).events.filter(e=>e.type==='bend'&&e.beat>=bar(b)&&e.beat<bar(b+1));
    assert.ok(bends.some(e=>e.value< -2500));
    assert.equal(bends.at(-1).value,0);
  }
  for(const b of [21,29,105]){
    const cc=get(0).events.filter(e=>e.number===11&&e.beat>=bar(b)&&e.beat<bar(b+2));
    assert.ok(cc.some(e=>e.value>117)&&cc.some(e=>e.value<90));
  }
  // Avoid accidental flams where swing and triplet grids almost coincide.
  const onsets=[...new Set(p.tracks.flatMap(t=>t.notes.map(n=>tick(n.startTime))))].sort((x,y)=>x-y);
  for(let i=1;i<onsets.length;i++)assert.ok(onsets[i]-onsets[i-1]>=48);
});

test('夜雪来信 · 单簧管与吉他的初始控制跟随进场，最后一次表情复位在收音之后',()=>{
  for(const [ch,start,until,cc] of [
    [0,21,113,[[7,102],[10,73],[91,23],[11,119]]],
    [1,13,125,[[7,100],[10,54],[91,22],[93,6],[11,119]]]
  ]){
    const t=get(ch),events=t.events;
    assert.equal(t.clips[0].start,bar(start));
    assert.equal(t.clips.at(-1).end,bar(until));
    assert.ok(events.every(e=>e.beat>=bar(start)&&e.beat<bar(until)));
    assert.deepEqual(events.filter(e=>e.beat===bar(start)).map(e=>[e.number,e.value]),cc);
    assert.ok(t.notes.at(-1).endTime<events.at(-1).beat);
    assert.deepEqual(events.at(-1),{type:'cc',number:11,value:127,beat:bar(until)-1/p.ppq});
  }
});

test('夜雪来信 · 伴奏收轻、鼓独奏保持力度，长音留出和声空间',()=>{
  const lanes=E.compile(p).lanes;
  const volume=(ch,b)=>lanes.get(get(ch)).at(bar(b)).cc[7];
  for(const [ch,solo,backing] of [[0,21,105],[1,37,21],[2,13,53],[3,57,53],[4,73,89],[9,89,73]]){
    assert.ok(volume(ch,solo)>volume(ch,backing));
  }
  const peak=(b,until,key)=>Math.max(...inBars(9,b,until).filter(n=>n.midiNote===key).map(n=>n.velocity));
  for(const k of [38,44]){
    const solo=peak(89,105,k);
    assert.ok(peak(5,13,k)<solo && peak(113,121,k)<solo);
  }
  const ride=inBars(9,13,73).filter(n=>n.midiNote===51);
  const inner=ride.filter(n=>n.startTime%1>.32 && n.startTime%1<.36);
  assert.ok(inner.length>=6 && inner.every(n=>n.velocity<60));
  for(let b=1;b<=124;b++){
    const lead=[0,1,2].flatMap(ch=>inBars(ch,b));
    for(const p of inBars(3,b))for(const n of lead){
      const overlap=Math.min(p.endTime,n.endTime)-Math.max(p.startTime,n.startTime);
      if(overlap>.28)assert.notEqual(Math.abs(p.midiNote-n.midiNote),1,'bar '+b);
    }
  }
});

test('夜雪来信 · 可复现、逐音匹配真实采样，各段独立剪辑并复位控制器',()=>{
  assert.equal(serialize(score),data);
  assert.deepEqual(Project.parse(JSON.parse(Project.json(p,p.font))),p);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch]),
    [[0,'0:71'],[1,'0:26'],[2,'0:11'],[3,'0:0'],[4,'0:32'],[9,'128:40']]);
  const sf=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const bank=new SoundFont(sf.buffer.slice(sf.byteOffset,sf.byteOffset+sf.byteLength));
  assert.match(bank.match(bank.index.get(get(0).patch),74,94)[0].sample.name,/Clar/);
  assert.match(bank.match(bank.index.get(get(1).patch),62,94)[0].sample.name,/Jazz Guitar/);
  assert.match(bank.match(bank.index.get(get(9).patch),38,82)[0].sample.name,/Brush Snare/);
  const performance=E.compile(p);
  assert.equal(performance.end,end);
  for(const t of p.tracks){
    const clips=Clips.row(t,clock),patch=bank.index.get(t.patch),last=new Map();
    assert.equal(t.fontId,'builtin');
    assert.equal(t.fontName,'TimGM6mb.sf2');
    assert.ok(clips.every(c=>c.mark && !c.conflict && c.notes.length && c.end<=end),t.name);
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    for(const n of t.notes){
      assert.ok(n.startTime>=0 && n.startTime<E.keyUp(n) && n.endTime<=end,t.name);
      assert.ok(bank.match(patch,n.midiNote,n.velocity).length,t.name+' '+n.midiNote);
      const key=[0,4].includes(t.channel)?'mono':n.midiNote;
      assert.ok((last.get(key)??0)<=n.startTime,t.name+' '+n.startTime);
      last.set(key,n.endTime);
    }
    const lane=performance.lanes.get(t);
    for(const s of p.sections){
      const state=lane.at(s.end-1/p.ppq);
      assert.ok(!t.notes.some(n=>n.startTime<s.end && n.endTime>s.end),t.name+' '+s.name);
      assert.equal(state.bend,0);
      assert.equal(state.cc[1]??0,0);
      assert.ok((state.cc[64]??0)<64);
    }
    assert.equal(lane.at(end).cc[11]??127,127);
  }
});

for(const format of [0,1])test('夜雪来信 · SMF '+format+' 两次导出读回，保留六轨演奏、曲线、段落与变速',()=>{
  let current=p;
  for(let i=0;i<2;i++){
    const {project:q,warnings}=Midi.read(Midi.write(current,format).buffer,p.title);
    assert.deepEqual(warnings,[]);
    assert.deepEqual(Project.clock(q).keys.map(k=>[k.beat,k.key]),clock.keys.map(k=>[k.beat,k.key]));
    assert.equal(q.tracks.length,p.tracks.length);
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.ok(Math.abs(Project.clock(q).seconds(end)-clock.seconds(end))<.0002);
    assert.deepEqual(q.tempos.map(t=>tick(t.beat)),p.tempos.map(t=>tick(t.beat)));
    for(const t of p.tracks){
      const u=q.tracks.find(r=>r.channel===t.channel);
      assert.equal(u.patch,t.patch);
      const shape=n=>[n.midiNote,n.velocity,tick(n.startTime),tick(E.keyUp(n)),tick(n.endTime)];
      assert.deepEqual(u.notes.map(shape),t.notes.map(shape));
      assert.deepEqual(u.events.slice(3),t.events);
    }
    current=q;
  }
});
