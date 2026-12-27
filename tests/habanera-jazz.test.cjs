'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project');
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const score=require('../js/habanera-jazz'),serialize=require('../tools/score.cjs'),SoundFont=require('../js/sf2');
const data=fs.readFileSync(path.join(__dirname,'../songs/habanera-jazz.json'),'utf8');
const p=Project.parse(JSON.parse(data)),E=Project.events,clock=Project.clock(p),performance=E.compile(p);
const get=ch=>p.tracks.find(t=>t.channel===ch),state=(ch,x)=>performance.lanes.get(get(ch)).at(x);
const bar=b=>(b-1)*4,tick=b=>Math.round(b*p.ppq),end=bar(105);
const inBars=(ch,b,z=b+1)=>get(ch).notes.filter(n=>n.startTime>=bar(b)&&n.startTime<bar(z));
const sounding=(ch,a,z)=>get(ch).notes.filter(n=>n.startTime<z&&n.endTime>a);
const pitches=(...args)=>inBars(...args).map(n=>n.midiNote);
const on=(ch,b,k)=>inBars(ch,b).filter(n=>k==null||n.midiNote===k).map(n=>tick(n.startTime-bar(b)));
const times=(ch,b)=>[...new Set(on(ch,b))];
const controls=(ch,b,z)=>get(ch).events.filter(e=>e.beat>=bar(b)&&e.beat<bar(z));
const describe=(t,n)=>t.name+' '+n.midiNote+' · '+clock.locate(n.startTime).bar+' 小节 +'+tick(n.startTime%4);
const sf=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
const bank=new SoundFont(sf.buffer.slice(sf.byteOffset,sf.byteOffset+sf.byteLength));

test('哈巴涅拉夜场版 · 104 小节，三次完整独奏和一次客席独奏，末段渐慢',()=>{
  assert.equal(p.title,'Habanera · After Hours');
  assert.deepEqual([p.key,p.ppq,p.beatsPerMeasure,p.denominator],['Dm',480,4,4]);
  assert.equal(performance.end,end);
  assert.equal(clock.locate(end-1/p.ppq).bar,104);
  assert.deepEqual(clock.keys.map(k=>[clock.locate(k.beat).bar,k.key]),[[1,'Dm'],[13,'D'],[25,'Dm'],[93,'D'],[101,'Dm']]);
  assert.deepEqual(p.sections.map(s=>clock.locate(s.start).bar),[1,5,13,17,25,29,45,61,77,85,93,101]);
  assert.deepEqual(p.sections.slice(5,9).map(s=>(s.end-s.start)/4),[16,16,16,8]);
  assert.deepEqual(p.sections.map(s=>s.end),[...p.sections.slice(1).map(s=>s.start),end]);
  assert.ok(Math.abs(clock.seconds(end)-281.089559)<.001);
  assert.deepEqual([1,5,17,29,45,61,77,81,85,93].map(b=>clock.tempo(bar(b)).bpm),[84,86,88,90,92,91,93,94,86,88]);
  assert.deepEqual(clock.tempos.filter(t=>t.beat>=bar(101)).map(t=>t.bpm),[83,78,73,68,62,55]);
});

test('哈巴涅拉夜场版 · 开放弦引子，钢琴和长笛换手，主题再现和尾声',()=>{
  assert.deepEqual(pitches(2,1),[45,52,64,59,62,57,59]);
  assert.deepEqual(pitches(4,1,5),[34,41,31,38,40,34,33,40,33]);
  assert.deepEqual(inBars(0,1,5).map(n=>[n.midiNote,n.startTime]),[[74,15],[73,15.5]]);
  assert.equal(inBars(1,1,3).length,0);
  assert.equal(inBars(9,1).length,0);
  assert.equal(inBars(9,2)[0].startTime,6);
  const descent=[72,72,72,71,70,69,69,68,67];
  for(const [ch,b,shift] of [[0,5,0],[1,9,12],[1,85,12]]){
    assert.deepEqual(pitches(ch,b-1).slice(-2),[74+shift,73+shift]);
    assert.deepEqual(pitches(ch,b),descent.map(n=>n+shift));
    assert.deepEqual(on(ch,b).slice(0,6),[0,160,320,480,720,960]);
    const [first,soft,last]=inBars(ch,b);
    assert.ok(first.endTime<soft.startTime&&soft.endTime<last.startTime);
    assert.ok(soft.velocity<Math.min(first.velocity,last.velocity));
  }
  const melody=(ch,b,shift)=>inBars(ch,b,b+4).map(n=>[tick(n.startTime-bar(b)),n.midiNote-shift]);
  assert.deepEqual(melody(0,5,0),melody(1,9,12));
  assert.notDeepEqual(pitches(0,8),pitches(0,88));
  assert.deepEqual(pitches(1,3),pitches(1,102));
  assert.deepEqual([0,1,2,4].map(ch=>pitches(ch,104)),[[53,74],[62],[50,57,59,64],[38]]);
});

test('哈巴涅拉夜场版 · 贝斯先给三连，康加鼓用同一鼓面回答，电钢琴托住换手',()=>{
  assert.deepEqual(pitches(4,25),[38,45,53,45,48,48,48,47,46]);
  assert.deepEqual(on(4,25,48),[960,1120,1280]);
  assert.deepEqual(on(9,26,63).filter(x=>x>=960&&x<1440),[960,1120,1280]);
  assert.deepEqual(new Set(pitches(9,25,29)),new Set([36,44,62,63,64,69]));
  assert.ok(!get(9).notes.some(n=>[41,43,45,47,48,50].includes(n.midiNote)));
  for(const ch of [0,1,5])assert.equal(inBars(ch,25,29).length,0);
  for(const b of [25,26,27,28]){
    assert.ok(inBars(2,b).length);
    const held=inBars(3,b).filter(n=>n.midiNote>=55);
    assert.ok(held.some(n=>n.startTime===bar(b)&&n.endTime>bar(b)+1.85));
    assert.ok(held.some(n=>n.endTime>bar(b)+3.85));
  }
  assert.deepEqual([25,26,27,27].map((b,i)=>Math.max(...inBars(3,b)
    .filter(n=>n.startTime===bar(b)+(i===3?2:0)).map(n=>n.midiNote))),[62,60,59,58]);
  for(const [a,z] of [[25,29],[81,84]]){
    let last=bar(a);
    for(const n of inBars(3,a,z)){
      assert.ok(n.startTime-last<.125);
      last=Math.max(last,n.endTime);
    }
    assert.ok(bar(z)-last<.125);
  }
});

test('哈巴涅拉夜场版 · 行进贝斯，二四拍踩镲，半拍感与三连音回拍',()=>{
  for(let b=5;b<=100;b++){
    if(b>=25&&b<=28)continue;
    const half=b>=53&&b<=56;
    for(const x of half||b===84?[0]:[0,960]){
      assert.ok(on(4,b).includes(x)&&on(9,b,36).includes(x),'第 '+b+' 小节低音与底鼓');
    }
    if(b<29||b>83)continue;
    if(half){
      assert.deepEqual(on(9,b,36),[0]);
      assert.deepEqual(on(9,b,37),[960]);
      assert.deepEqual(on(9,b,44),[]);
      assert.equal(clock.tempo(bar(b)).bpm,92);
    }else assert.deepEqual(on(9,b,44),b===40?[480]:[480,1440]);
  }
  assert.deepEqual(on(4,29),[0,960,1740]);
  assert.deepEqual(pitches(4,33),[38,41,45,48]);
  assert.deepEqual(pitches(4,37),[50,48,45,41]);
  assert.deepEqual(pitches(4,45,48),[38,36,33,32,31,34,36,40,41,45,48,46]);
  assert.deepEqual(on(9,56,38),[1440,1600,1760]);
  assert.deepEqual(on(4,57),[0,480,960,1440]);
  assert.deepEqual(on(4,61),[0,960]);
  assert.deepEqual(on(9,77,63),[1440,1600,1760]);
});

test('哈巴涅拉夜场版 · 套鼓分段换镲，半拍感只留闭镲，转段用吊镲提示',()=>{
  const drums=inBars(9,29,85);
  assert.deepEqual(drums.filter(n=>n.midiNote===49).map(n=>clock.locate(n.startTime).bar),
    [37,45,57,65,77,81]);
  for(const [a,z,key] of [[29,41,51],[41,43,42],[45,53,59],[53,57,42],
    [57,61,59],[61,65,42],[65,77,51],[77,84,51]]){
    const phrase=inBars(9,a,z).filter(n=>[42,51,59].includes(n.midiNote));
    assert.ok(phrase.length>=3*(z-a)&&phrase.every(n=>n.midiNote===key),'第 '+a+' 小节换镲');
    assert.ok(new Set(phrase.map(n=>n.velocity)).size>2);
  }
  assert.equal(clock.tempo(bar(84)+2).bpm,91);
  assert.equal(clock.tempo(bar(84)+3).bpm,clock.tempo(bar(85)).bpm);
});

test('哈巴涅拉夜场版 · 各独奏有取舍和换气，第二轮展开，伴奏音量退后',()=>{
  const volume=(ch,b)=>state(ch,bar(b)).cc[7];
  for(const [ch,b,z,back] of [[4,25,29,29],[9,25,29,29],[2,29,45,45],
    [3,45,61,29],[1,61,77,45],[5,77,85,61]]){
    const line=inBars(ch,b,z),name=get(ch).name;
    if(ch===5){
      assert.equal(volume(ch,back),undefined);
      assert.equal(volume(ch,b),108);
    }else assert.ok(volume(ch,b)>volume(ch,back),name+' 独奏音量');
    assert.ok(new Set(line.map(n=>n.velocity)).size>15,name+' 力度');
    let until=bar(b),rest=0;
    for(const n of line){
      rest=Math.max(rest,n.startTime-until);
      until=Math.max(until,n.endTime);
    }
    assert.ok(rest>.3,name+' 句间换气');
    if(b<29)continue;
    const offsets=new Set(line.map(n=>tick(n.startTime)%p.ppq));
    assert.ok(offsets.has(300),name+' 摇摆反拍');
    assert.ok(line.some(n=>E.keyUp(n)-n.startTime<.25),name+' 短音');
    assert.ok(line.some(n=>n.endTime-n.startTime>.8),name+' 长音');
    if(z-b===16){
      const phrase=a=>inBars(ch,a,a+8).map(n=>[tick(n.startTime-bar(a)),n.midiNote]);
      const first=phrase(b),second=phrase(b+8);
      assert.ok(first.length>20&&second.length>20,name+' 两轮独奏');
      assert.notDeepEqual(first,second,name+' 两轮的节奏与音高');
    }
  }
});

test('哈巴涅拉夜场版 · 尼龙吉他独奏留白，推弦不带动其他弦',()=>{
  assert.deepEqual(pitches(2,28).slice(-2),[74,73]);
  assert.deepEqual(inBars(2,29).filter(n=>n.startTime===bar(29)).map(n=>n.midiNote),[50,72]);
  assert.deepEqual(times(2,33).filter(x=>x>=480&&x<1440),[480,600,720,840,960,1080,1200,1320]);
  // These double stops divide the whole bar into three against the four bass beats.
  assert.deepEqual(on(2,37),[0,0,640,640,1280,1280]);
  assert.deepEqual(on(4,37),[0,480,960,1440]);
  assert.ok(inBars(3,41).some(n=>n.endTime>bar(42)));
  for(const ch of [0,1,3,4,5,9])assert.equal(sounding(ch,bar(40)+3,bar(41)).length,0,get(ch).name);
  assert.deepEqual(on(2,40).slice(-4),[1440,1560,1680,1800]);
  assert.deepEqual([...pitches(2,40).slice(-4),pitches(2,41)[0]],[62,60,57,61,62]);
  assert.deepEqual(on(0,42),[1440,1740]);
  const guitar=get(2),bends=controls(2,29,45).filter(e=>e.type==='bend');
  assert.ok(bends.some(e=>Math.abs(e.value)>=1000));
  assert.equal(bends.at(-1).value,0);
  // MIDI pitch bend affects every note on its channel. Check both
  // the moment a second string joins and changes under a held chord.
  const checks=new Set(guitar.notes.map(n=>n.startTime));
  for(const e of guitar.events)if(e.type==='bend')checks.add(e.beat);
  let doubleStops=0;
  for(const beat of checks){
    const voices=sounding(2,beat,beat+.5/p.ppq);
    if(voices.length<2)continue;
    assert.ok(voices.length<=6);
    assert.equal(state(2,beat).bend,0,'吉他复音推弦 · '+clock.locate(beat).bar+' 小节');
    if(beat>=bar(29)&&beat<bar(45))doubleStops++;
  }
  assert.ok(doubleStops>0);
});

test('哈巴涅拉夜场版 · 两台琴无推弦，电钢琴双手分工和换踏板',()=>{
  for(const ch of [0,3]){
    const t=get(ch);
    assert.ok(!t.events.some(e=>e.type==='bend'||e.number===1),t.name);
    const solo=ch===3?inBars(ch,45,61):inBars(ch,1,25);
    assert.ok(solo.some(n=>n.tail>.08),t.name+' 有实际延长的踏板音');
  }
  assert.equal(inBars(0,45,61).length,0);
  assert.equal(sounding(2,bar(44)+3,bar(45)).length,0);
  assert.deepEqual(pitches(3,44).slice(-2),[64,67]);
  assert.deepEqual(on(3,44).slice(-2),[1440,1740]);
  const pedal=controls(3,45,61).filter(e=>e.number===64);
  assert.ok(pedal.length>=8&&pedal.length%2===0);
  for(const [i,e] of pedal.entries())assert.equal(e.value>=64,i%2===0);
  const rhodes=inBars(3,53,57);
  assert.ok(rhodes.some(n=>n.midiNote<60)&&rhodes.some(n=>n.midiNote>=65));
  assert.ok(rhodes.some(n=>n.midiNote>=65&&sounding(3,n.startTime,n.endTime).some(q=>q.midiNote<60)));
  // Keep the right hand down as the left changes voicing. Release the
  // pedal before the quintuplet and leave the double-time run dry.
  const right=inBars(3,48).find(n=>n.midiNote===69);
  assert.ok(E.keyUp(right)>bar(48)+780/p.ppq&&on(3,48,53).includes(780));
  assert.deepEqual(times(3,55).slice(-5),[960,1152,1344,1536,1728]);
  assert.deepEqual(times(3,56).slice(-3),on(9,56,38));
  assert.deepEqual(times(3,58).slice(-6),[1200,1320,1440,1560,1680,1800]);
  for(const b of [55,58])assert.ok(inBars(3,b).filter(n=>n.startTime>=bar(b)+2).every(n=>!n.tail));
  assert.equal(sounding(3,bar(60)+3,bar(61)).length,0);
  assert.deepEqual(on(1,60),[1440,1740]);
  assert.deepEqual(pitches(1,60,62).slice(0,3),[76,77,81]);
  assert.deepEqual(inBars(0,94).filter(n=>n.midiNote<60).map(n=>n.midiNote),[50,55,49,55]);
  assert.ok(inBars(0,94).filter(n=>n.midiNote<60).every(n=>n.velocity<=62));
});

test('哈巴涅拉夜场版 · 长笛给尼龙双音、钢琴回答让位，管乐各有自己的呼吸和调制',()=>{
  for(const [ch,b,z] of [[1,61,77],[5,77,85]]){
    const events=controls(ch,b,z);
    const expr=events.filter(e=>e.number===11).map(e=>e.value);
    assert.ok(Math.max(...expr)-Math.min(...expr)>30,get(ch).name+' 气息');
    assert.ok(events.some(e=>e.number===1&&e.value>0),get(ch).name+' 颤音');
    assert.ok(events.some(e=>e.type==='bend'&&e.value< -1000),get(ch).name+' 起音或落音');
  }
  assert.deepEqual(times(1,65).slice(1,5),[480,600,720,840]);
  assert.ok(inBars(1,65).at(-1).endTime>bar(66)+.75);
  assert.deepEqual(times(1,66).slice(0,3),[480,640,800]);
  assert.ok(inBars(2,69).some(n=>n.endTime>bar(70)));
  for(const b of [69,73]){
    const strings=inBars(2,b,b+2),answer=inBars(0,b+2,b+4);
    assert.ok(strings.length>=6&&answer.length>=2);
    assert.ok(strings.some((n,i)=>i&&n.startTime===strings[i-1].startTime));
    assert.equal(sounding(2,bar(b+2),bar(b+4)).length,0);
    assert.equal(sounding(1,bar(b)+2,bar(b+1)+2.5).length,0);
    assert.ok(on(2,b).includes(960)&&on(2,b+1).some(x=>x<960));
    assert.deepEqual(on(1,b+1),[1260,1440,1740]);
    assert.equal(sounding(1,bar(b+2)+2,bar(b+3)+2).length,0);
    assert.ok(on(0,b+2).includes(960)&&on(0,b+3).includes(0));
  }
  assert.equal(on(1,72)[0],960);
  assert.equal(on(1,76).length,0);
});

test('哈巴涅拉夜场版 · 客席中音萨克斯只在一段出现，齐奏后停整拍，长笛单独弱起',()=>{
  const alto=get(5),pickup=bar(77)-1;
  assert.equal(alto.clips.length,1);
  assert.equal(alto.notes[0].startTime,pickup);
  assert.ok(alto.notes.every(n=>n.startTime>=pickup&&n.endTime<=bar(85)));
  assert.ok(alto.events.every(e=>e.beat>=pickup-1/p.ppq&&e.beat<bar(85)));
  assert.deepEqual(pitches(5,76,78).slice(0,3),[74,73,72]);
  assert.deepEqual(on(5,78).slice(0,3),on(9,77,63).map(x=>x-1440));
  assert.deepEqual(on(5,80).slice(-4),[1440,1560,1680,1800]);
  for(const b of [81,82])assert.deepEqual(on(1,b),on(5,b));
  assert.deepEqual(on(5,83),[0,300,480,780]);
  assert.deepEqual(on(1,83),on(5,83).map(x=>x+960));
  assert.deepEqual(times(3,83),[0,960]);
  assert.ok(inBars(3,83).every(n=>n.endTime-n.startTime>1.85));
  for(const ch of [1,2,3,4,5,9])assert.deepEqual(times(ch,84).filter(x=>x<1440),[0,300,480,780]);
  for(const t of p.tracks){
    const ch=t.channel;
    assert.equal(sounding(ch,bar(84)+2,bar(84)+3).length,0,t.name);
    if(ch!==1)assert.equal(sounding(ch,bar(84)+3,bar(85)).length,0,t.name);
  }
  assert.deepEqual(on(1,84).slice(-2),[1440,1680]);
  assert.deepEqual(on(4,85).slice(0,4),[0,360,480,720]);
  assert.deepEqual(pitches(4,85).slice(0,4),[38,45,53,45]);
  assert.deepEqual(pitches(4,93).slice(0,4),[38,45,54,45]);
});

test('哈巴涅拉夜场版 · 预设可复现，七轨匹配实际采样，控制器与剪辑完整',()=>{
  assert.equal(serialize(score),data);
  assert.deepEqual(Project.parse(JSON.parse(Project.json(p,p.font))),p);
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch]),
    [[0,'0:0'],[1,'0:73'],[2,'0:24'],[3,'0:4'],[4,'0:32'],[5,'0:65'],[9,'128:0']]);
  assert.equal(new Set(p.tracks.map(t=>t.color)).size,p.tracks.length);
  assert.match(bank.match(bank.index.get(get(5).patch),74,94)[0].sample.name,/Alto/);
  assert.match(bank.match(bank.index.get(get(2).patch),50,82)[0].sample.name,/N Guitar/);
  for(const t of p.tracks){
    const ch=t.channel,lane=performance.lanes.get(t),clips=Clips.row(t,clock),patch=bank.index.get(t.patch);
    assert.equal(t.fontId,'builtin');
    assert.equal(t.fontName,'TimGM6mb.sf2');
    assert.ok(clips.every(c=>c.mark&&!c.conflict&&c.notes.length&&c.end<=end),t.name);
    assert.deepEqual(clips.flatMap(c=>c.notes),t.notes);
    assert.deepEqual(clips.flatMap(c=>c.events),t.events);
    for(const n of t.notes){
      assert.ok(Number.isInteger(n.velocity)&&n.velocity>=1&&n.velocity<=127);
      assert.ok(bank.match(patch,n.midiNote,n.velocity).some(r=>r.end>r.start&&r.gain>0),describe(t,n));
      const start=lane.at(n.startTime);
      assert.ok(start.cc[7]>0&&(start.cc[11]??127)>0,describe(t,n));
      assert.equal(start.cc[1]??0,0,describe(t,n)+' 起音残留颤音');
    }
    if([1,2,4,5].includes(ch)){
      const prep=ch===5?bar(77)-1-1/p.ppq:0;
      const rpn=t.events.filter(e=>e.beat===prep&&[6,38,100,101].includes(e.number));
      assert.deepEqual(rpn.map(e=>[e.number,e.value]),[[101,0],[100,0],[6,2],[38,0],[101,127],[100,127]]);
      assert.equal(lane.at(prep).range,2);
      const bends=t.events.filter(e=>e.type==='bend'&&e.value);
      assert.ok(bends.length);
      for(const e of bends)assert.equal(sounding(ch,e.beat,e.beat+.5/p.ppq).length,1,
        t.name+' 弯音对应单个乐音 · '+clock.locate(e.beat).bar+' 小节');
    }
    for(const s of p.sections){
      const at=lane.at(s.end-1/p.ppq);
      assert.ok(!t.notes.some(n=>n.startTime<s.end&&n.endTime>s.end),t.name+' '+s.name);
      assert.equal(at.bend,0);
      assert.equal(at.cc[1]??0,0);
      assert.ok((at.cc[64]??0)<64);
    }
    assert.equal(lane.at(end).cc[11]??127,127);
  }
});

test('哈巴涅拉夜场版 · 检查实际按键时长、单声部重叠和跨乐器的持续半音冲突',()=>{
  const held=[];
  for(const t of p.tracks){
    const last=new Map();
    for(const n of t.notes){
      const key=[1,4,5].includes(t.channel)?'mono':n.midiNote;
      const down=tick(n.startTime),up=tick(E.keyUp(n));
      assert.ok(down>=0&&up>=down+48&&up<=tick(n.endTime)&&n.endTime<=end,describe(t,n));
      assert.ok((last.get(key)??0)<=down,describe(t,n)+' 同音或单声部重叠');
      last.set(key,tick(n.endTime));
      if(t.channel!==9)held.push({n,t});
    }
  }
  // Short approach notes are intentional. A sustained minor second in
  // the same octave masks the lead, including notes held by the pedal.
  held.sort((a,b)=>a.n.startTime-b.n.startTime);
  for(const [i,{n,t}] of held.entries()){
    for(let j=i+1;j<held.length&&held[j].n.startTime<n.endTime;j++){
      const {n:m,t:u}=held[j];
      if(u===t||Math.abs(n.midiNote-m.midiNote)!==1)continue;
      const length=Math.min(n.endTime,m.endTime)-m.startTime;
      assert.ok(length<=.28,describe(t,n)+' / '+describe(u,m)+' · '+tick(length)+' ticks');
    }
  }
});

test('哈巴涅拉夜场版 · 独奏的三连、五连与摇摆反拍之间无误叠的双击',()=>{
  const attacks=new Set(p.tracks.flatMap(t=>inBars(t.channel,29,85).map(n=>tick(n.startTime))));
  const ordered=[...attacks].sort((a,b)=>a-b),flams=[];
  for(let i=1;i<ordered.length;i++){
    const x=ordered[i],d=x-ordered[i-1];
    if(d<48)flams.push([clock.locate(x/p.ppq).bar,x%(4*p.ppq),d]);
  }
  assert.deepEqual(flams,[],'小节，第二次起音的 tick，两次起音间隔');
});

for(const format of [0,1])test('哈巴涅拉夜场版 · SMF '+format+' 两次往返，逐音、曲线、音色编号与变速保留',()=>{
  const tempo=t=>[tick(t.beat),Math.round(60000000/t.bpm)];
  const note=n=>[tick(n.startTime),n.midiNote,n.velocity,tick(E.keyUp(n)),n.release||0,tick(n.endTime)];
  let current=p;
  for(let i=0;i<2;i++){
    const {project:q,warnings}=Midi.read(Midi.write(current,format).buffer,p.title);
    assert.deepEqual(warnings,[]);
    const read=Project.clock(q);
    assert.deepEqual([q.key,q.ppq,q.beatsPerMeasure,q.denominator,q.tracks.length],['Dm',480,4,4,7]);
    assert.deepEqual(q.meta.filter(e=>e.type===89).map(e=>[e.beat,...e.data]),
      [[0,255,1],[48,2,0],[96,255,1],[368,2,0],[400,255,1]]);
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.equal(E.compile(q).end,end);
    assert.ok(Math.abs(read.seconds(end)-clock.seconds(end))<.0002);
    assert.deepEqual(read.tempos.map(tempo),clock.tempos.map(tempo));
    for(const t of p.tracks){
      const u=q.tracks.find(r=>r.channel===t.channel);
      assert.equal(u.patch,t.patch);
      assert.deepEqual(u.notes.map(note),t.notes.map(note));
      assert.deepEqual(u.events.slice(0,3).map(e=>[e.type,e.number,e.value]),
        [['cc',0,0],['cc',32,0],['program',undefined,Number(t.patch.split(':')[1])]]);
      // File ordinals anchor simultaneous messages on import. Verify both
      // their physical order and every original controller field.
      const original=u.events.slice(3);
      for(let j=0;j<original.length;j++){
        const now=original[j],prev=original[j-1];
        if(now.midiOrder)assert.equal(now.midiOrder[0],now.beat);
        if(prev?.beat===now.beat&&prev?.midiOrder&&now.midiOrder)
          assert.ok(prev.midiOrder[1]<now.midiOrder[1]);
      }
      assert.deepEqual(original.map(({midiOrder,...data})=>data),t.events);
    }
    current=q;
  }
});

test('哈巴涅拉夜场版 · 22 毫秒模拟调度，完整播放与跨小节跳转不漏音、不重击',()=>{
  const Session=require('../js/session'),played=[];
  const audio={ctx:{currentTime:0},font:bank,bankFor:()=>bank,start(){},silence(){},
    play(t,key,v,at,duration,playback,regions,expression,program,elapsed){
      assert.ok(duration>0&&playback&&regions.length);
      assert.equal(program,t.patch);
      played.push([t.channel,key,v,at,duration,elapsed]);
    }};
  const session=new Session(audio,()=>{},msg=>assert.fail(msg),Project.parse(JSON.parse(data)));
  function start(beat){
    played.length=0;
    session.seek(beat);
    try{session.start();}finally{clearInterval(session.timer);}
    assert.ok(session.running);
  }
  start(0);
  for(let i=1;session.running&&i*.022<clock.seconds(end)+1;i++){
    audio.ctx.currentTime=i*.022;
    session.schedule();
  }
  assert.equal(session.running,false);
  assert.equal(session.position,0);
  const expected=p.tracks.flatMap(t=>t.notes.map(n=>[t.channel,n.midiNote,n.velocity,
    clock.seconds(n.startTime),clock.seconds(n.endTime)-clock.seconds(n.startTime),0]));
  expected.sort((a,b)=>a[3]-b[3]);
  assert.equal(played.length,expected.length);
  for(const [i,n] of expected.entries()){
    assert.deepEqual(played[i].slice(0,3),n.slice(0,3));
    for(const j of [3,4,5])assert.ok(Math.abs(played[i][j]-n[j])<1e-6);
  }
  // The chords across these bar lines must resume from the old sample,
  // while the beat of silence must remain silent after seeking into it.
  for(const [b,ch] of [[42,3],[66,1],[70,2]]){
    start(bar(b));
    const resumed=played.filter(r=>r[0]===ch&&r[5]>0);
    const held=get(ch).notes.filter(n=>n.startTime<bar(b)&&n.endTime>bar(b));
    assert.ok(held.length);
    assert.deepEqual(resumed.map(r=>r[1]),held.map(n=>n.midiNote));
    for(const [i,n] of held.entries()){
      assert.ok(Math.abs(resumed[i][5]-(clock.seconds(bar(b))-clock.seconds(n.startTime)))<1e-6);
      assert.ok(Math.abs(resumed[i][4]-(clock.seconds(n.endTime)-clock.seconds(bar(b))))<1e-6);
    }
    session.stop();
  }
  start(bar(84)+2);
  assert.equal(played.length,0);
  session.stop();
});

test('哈巴涅拉夜场版 · 长笛采样起音、句内换指、句末换气与浅颤音',()=>{
  const Mod=require('../js/sf-mod');
  const t=get(1),region=bank.index.get(t.patch),lane=E.compile(p).lanes.get(t);
  const sample=(k,v)=>bank.match(region,k,v)[0];
  for(const key of new Set(t.notes.map(n=>n.midiNote))){
    assert.equal(sample(key,30),sample(key,100));
    assert.ok(sample(key,30).mode&1);
  }
  const rise=key=>{
    const r=sample(key,75),d=bank.pcm.slice(r.start,r.end);
    for(let i=0;i<d.length-100;i+=100){
      const sum=d.slice(i,i+100).reduce((a,x)=>a+x*x,0);
      if(Math.sqrt(sum/100)>3276)return i/r.sample.rate;
    }
  };
  assert.ok(rise(81)>rise(79)+.01);
  const intro=t.events.filter(e=>e.beat<bar(29)||e.beat>=bar(85)-1);
  const depth=t.events.filter(e=>e.number===1);
  assert.ok(intro.some(e=>e.number===1&&e.value>0));
  assert.ok(depth.every(e=>e.value<=11));
  assert.ok(!intro.some(e=>e.type==='bend'));
  const r=sample(74,82),sum=(v,c,m)=>Mod.evaluate(r,{...Mod.neutral,cc:{1:m,11:c}},74,v);
  assert.ok(sum(80,80,0)[48]>sum(80,115,0)[48]);
  assert.ok(sum(80,115,11)[6]>0&&sum(80,115,11)[6]<4.4);
  assert.ok(sum(75,115,0)[48]>sum(83,115,0)[48]);
  const cc=b=>lane.at(b).cc[11];
  assert.ok(cc(bar(8)+3)<cc(bar(9))&&cc(bar(10)+2.5)<cc(bar(9)+2));
  assert.ok(cc(bar(20)+3.45)<cc(bar(20)+1));
  assert.ok(cc(bar(104)+2.27)<60);
  assert.ok(inBars(1,18).at(-1).endTime<bar(19)-.2);
  assert.ok(inBars(1,8).at(-1).endTime>bar(9)-.05);
  assert.notDeepEqual(inBars(1,9).map(n=>n.velocity),inBars(1,85).map(n=>n.velocity));
});
