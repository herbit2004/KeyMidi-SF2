'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project'),E=P.events;
const Midi=require('../js/midi'),Clips=require('../js/clips'),Sections=require('../js/sections');
const SF2=require('../js/sf2'),score=require('../js/habanera'),serialize=require('../tools/score.cjs');
const file=fs.readFileSync(path.join(__dirname,'../songs/habanera.json'),'utf8');
const p=P.parse(JSON.parse(file)),clock=P.clock(p),performance=E.compile(p);
const [cl,vn,fl,ob,bs,pizz,cello,bows]=p.tracks;
const bar=b=>2*(b-1),tick=q=>Math.round(q*p.ppq),end=bar(121);
const notes=(t,b,stop=b+1)=>t.notes.filter(n=>n.startTime>=bar(b)&&n.startTime<bar(stop));
const pitches=(...args)=>notes(...args).map(n=>n.midiNote);
const at=(t,b)=>performance.lanes.get(t).at(bar(b));
const keys=c=>c.keys.map(k=>[c.locate(k.beat).bar,k.key]);

test('Habanera · 1875 年初版的两段主歌、合唱复唱和三次调号变换',()=>{
  assert.equal(serialize(score),file);
  assert.deepEqual(P.parse(JSON.parse(P.json(p,p.font))),p);
  assert.deepEqual([p.title,p.key,p.beatsPerMeasure,p.denominator,p.bpm],['Habanera','Dm',2,4,72]);
  assert.deepEqual(keys(clock),[[1,'Dm'],[20,'D'],[64,'Dm'],[80,'D']]);
  assert.equal(performance.end,end);
  assert.ok(clock.seconds(end)>190&&clock.seconds(end)<205);
  assert.deepEqual(p.sections.map(s=>clock.locate(s.start).bar),
    [1,4,12,20,28,37,44,53,60,64,72,80,88,97,104,113]);
  assert.ok(p.sections.every((s,i)=>s.end===(p.sections[i+1]?.start??end)));
  assert.ok(p.tempos.every((t,i)=>t.beat>(p.tempos[i-1]?.beat??0)&&t.bpm!==(p.tempos[i-1]?.bpm??p.bpm)));
  for(const b of [43,59,103,119]){
    assert.ok(clock.tempo(bar(b)+1.4).bpm<50);
    assert.ok(clock.tempo(bar(b+1)).bpm>60);
    assert.deepEqual(pitches(cello,b),[38]);
  }
});

test('Habanera · 附点低音、第二拍弱起、半音三连音和换气',()=>{
  for(const t of p.tracks.slice(0,6))assert.equal(notes(t,1,4).length,0);
  for(const b of [1,2,3,4,12,64,72]){
    const line=notes(cello,b);
    assert.deepEqual(line.map(n=>n.midiNote),[38,45,53,45]);
    assert.deepEqual(line.map(n=>Math.round((n.startTime-bar(b))*4)),[0,3,4,6]);
    assert.ok(line[0].velocity>line[1].velocity&&line[2].velocity>line[3].velocity);
  }
  assert.deepEqual(pitches(cello,8),[38,46,55,46]);
  assert.deepEqual(pitches(cello,11),[38,45,55,45]);
  assert.deepEqual(pitches(cello,20),[38,45,54,45]);
  assert.deepEqual(pitches(cello,24),[38,47,55,47]);
  assert.ok(at(cello,1).cc[7]>at(cello,4).cc[7]+15);
  assert.ok(at(cello,36).cc[11]>at(cello,37).cc[11]+8);
  for(const [t,b] of [[cl,4],[vn,12],[vn,64],[ob,72]]){
    assert.deepEqual(pitches(t,b),[74,73]);
    const start=notes(t,b)[0].startTime-bar(b);
    assert.ok(start>=1&&start<1.1);
    assert.deepEqual(pitches(t,b+1),[72,72,72,71,70]);
    const row=notes(t,b+1);
    for(const [i,n] of row.slice(0,3).entries()){
      assert.ok(Math.abs(tick(n.startTime-bar(b+1))-160*i)<24);
      assert.ok(E.keyUp(n)<row[i+1].startTime);
    }
    assert.deepEqual(pitches(t,b+2),[69,69,68,67]);
    assert.deepEqual(pitches(t,b+3),[65,67,65,64,65,67,65]);
    assert.equal(pitches(t,b+4)[0],64);
  }
  for(const shift of [0,60]){
    const first=shift?vn:cl,other=shift?ob:vn;
    for(const [number,t] of [[6,first],[10,first],[14,other],[18,first]]){
      const b=number+shift,[a,repeated]=notes(t,b);
      const gap=tick(repeated.startTime-a.endTime);
      assert.ok(number===6?gap>0&&gap<12:gap>=120&&gap<150,'A4 '+b);
      const turn=notes(t,b+1);
      const expected=[0,80,160,240,360,480,720];
      assert.deepEqual(turn.map(n=>n.midiNote),number%8===6?
        [65,67,65,64,65,67,65]:[64,65,64,62,64,65,64]);
      assert.ok(turn.every((n,i)=>Math.abs(tick(n.startTime-bar(b+1))-expected[i])<24));
      if(number===18)continue;
      const tail=notes(t,b+2)[0];
      const release=tick(tail.endTime-bar(b+2));
      assert.ok(number===6?release<240:release>400&&release<480,'句尾 '+(b+2));
    }
  }
  const bend=vn.events.filter(e=>e.type==='bend'&&e.beat>=bar(64)&&e.beat<bar(72));
  assert.ok(bend.some(e=>e.value< -200)&&bend.some(e=>e.value>150));
  assert.ok(bend.every(e=>Math.abs(e.value)<1024));
});

test('Habanera · 独唱与合唱交错，第二回应上行，保留两种华彩',()=>{
  for(const shift of [0,60]){
    const lead=shift?vn:cl,echo=shift?fl:vn,response=shift?ob:vn;
    assert.deepEqual(pitches(lead,20+shift,28+shift),[62,66,69,74,71,64,76,69]);
    assert.deepEqual(pitches(echo,20+shift,22+shift),[86,85,84,84,84,83,82]);
    assert.deepEqual(pitches(lead,28+shift),[74,69,62,64]);
    assert.deepEqual(pitches(lead,31+shift),[69,69,69,69,71,69]);
    for(let i=1;i<8;i++){
      assert.deepEqual(pitches(echo,44+i+shift),pitches(lead,28+i+shift).map(k=>k+12));
    }
    for(const b of [36+shift,52+shift]){
      assert.deepEqual(pitches(response,b).slice(-3),[69,66,69]);
      assert.equal(pitches(response,b+1)[0],74);
      assert.deepEqual(pitches(response,b+4),[71,67,71]);
      assert.equal(pitches(response,b+5)[0],76);
      assert.deepEqual(pitches(fl,b+4),[83,88,90]);
      assert.deepEqual(pitches(bs,b+4),[59,64,66]);
    }
    assert.deepEqual(pitches(lead,43+shift),[73,71,69,67,69,66,64]);
    assert.deepEqual(pitches(lead,55+shift).slice(-3),[73,74,73]);
    assert.deepEqual(pitches(lead,59+shift),[73,71,68,69,78,76,78,76]);
  }
  assert.ok(notes(cl,60)[0].endTime>bar(61));
  assert.deepEqual(pitches(cello,120),[50,38,50]);
  assert.ok(p.tracks.every(t=>t.notes.at(-1).endTime<end));
});

test('Habanera · 八轨逐音匹配 TimGM，片段完整且换段时复位弯音和颤音',()=>{
  const data=fs.readFileSync(path.join(__dirname,'../assets/TimGM6mb.sf2'));
  const sf=new SF2(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  assert.deepEqual(p.tracks.map(t=>[t.channel,t.patch]),
    [[0,'0:71'],[1,'0:40'],[2,'0:73'],[3,'0:68'],[4,'0:70'],[5,'0:45'],[6,'0:42'],[7,'0:44']]);
  assert.equal(new Set(p.tracks.map(t=>t.color)).size,p.tracks.length);
  for(const t of p.tracks){
    assert.equal(t.fontId,'builtin');
    assert.equal(t.fontName,'TimGM6mb.sf2');
    const preset=sf.index.get(t.patch),clips=Clips.row(t,clock),lane=performance.lanes.get(t);
    assert.ok(clips.every(c=>c.mark&&!c.conflict&&c.notes.length&&c.end<=end));
    assert.equal(clips.flatMap(c=>c.notes).length,t.notes.length);
    assert.equal(clips.flatMap(c=>c.events).length,t.events.length);
    const last=new Map();
    for(const n of t.notes){
      assert.ok(n.startTime>=0&&tick(n.startTime)<tick(E.keyUp(n))&&n.endTime<=end);
      assert.ok(Number.isInteger(n.velocity)&&n.velocity>=1&&n.velocity<=127);
      const regions=sf.match(preset,n.midiNote,n.velocity);
      assert.ok(regions.some(r=>r.end>r.start&&r.gain>0),t.name+' '+n.midiNote);
      const channel=lane.at(n.startTime);
      assert.ok(channel.cc[7]>0&&(channel.cc[11]??127)>0);
      const id=t===pizz?n.midiNote:'solo';
      assert.ok((last.get(id)??0)<=n.startTime,t.name+' '+n.startTime);
      last.set(id,n.endTime);
    }
    for(const s of p.sections){
      const state=lane.at(s.end-1/p.ppq);
      assert.equal(state.bend,0);
      assert.equal(state.cc[1]??0,0);
      assert.ok(!t.notes.some(n=>n.startTime<s.end&&n.endTime>s.end),t.name+' '+s.name);
    }
    assert.equal(lane.at(end).cc[11]??127,127);
  }
});

for(const format of [0,1])test('Habanera · SMF '+format+' 两次往返保留音高、触键、调号、分段和控制器',()=>{
  const tempo=t=>[tick(t.beat),Math.round(60000000/t.bpm)];
  const note=n=>[tick(n.startTime),n.midiNote,n.velocity,tick(E.keyUp(n)),n.release,tick(n.endTime)];
  const control=e=>[tick(e.beat),e.type,e.number,e.value];
  let current=p;
  for(let i=0;i<2;i++){
    const {project:q,warnings}=Midi.read(Midi.write(current,format).buffer,p.title);
    assert.deepEqual(warnings,[]);
    const read=P.clock(q);
    assert.deepEqual([q.key,q.beatsPerMeasure,q.denominator,q.tracks.length],['Dm',2,4,8]);
    assert.deepEqual(keys(read),keys(clock));
    assert.deepEqual(Sections.passages(q,end),p.sections);
    assert.equal(E.compile(q).end,end);
    assert.ok(Math.abs(read.seconds(end)-clock.seconds(end))<.0002);
    assert.deepEqual(q.tempos.map(tempo),p.tempos.map(tempo));
    for(const t of p.tracks){
      const back=q.tracks.find(r=>r.channel===t.channel);
      assert.equal(back.patch,t.patch);
      assert.deepEqual(back.notes.map(note),t.notes.map(note));
      assert.deepEqual(back.events.slice(3).map(control),t.events.map(control));
    }
    current=q;
  }
});

test('Habanera · 轻声应答退后，第二遍呼吸和速度独立，长音收弓后不影响下个音',()=>{
  for(const [t,b] of [[vn,20],[fl,80]]){
    assert.ok(at(t,b).cc[7]<at(t,b+4).cc[7]);
    assert.ok(at(t,b+4).cc[7]<at(t,b+9).cc[7]);
  }
  const lapse=(b,beats)=>clock.seconds(bar(b)+beats)-clock.seconds(bar(b));
  assert.ok(lapse(43,2)>lapse(42,2)+.4);
  assert.ok(lapse(103,2)>lapse(43,2));
  assert.ok(lapse(69,4)<lapse(9,4));
  for(const t of p.tracks.slice(0,5)){
    const held=t.notes.filter(n=>n.endTime-n.startTime>1);
    for(const n of held){
      const expression=t.events.filter(e=>e.number===11&&e.beat>=n.startTime&&e.beat<=n.endTime);
      assert.ok(expression.length>=3);
      assert.ok(Math.max(...expression.map(e=>e.value))>expression.at(-1).value);
    }
  }
});

test('Habanera · 同一舞步三种收弓，低弦只托住大提琴，进主歌后留出弱拍',()=>{
  const first=[1,2,3].map(b=>notes(cello,b));
  for(let i=0;i<4;i++){
    const attacks=first.map(row=>row[i]);
    assert.equal(new Set(attacks.map(n=>tick(n.endTime-n.startTime))).size,i===1?1:3);
    assert.ok(new Set(attacks.map(n=>n.velocity)).size>1);
  }
  const lane=performance.lanes.get(cello);
  for(const n of cello.notes){
    const {cc,bend}=lane.at(n.endTime);
    assert.equal(bend,0);
    assert.equal(cc[1]??0,0);
    if([38,45].includes(n.midiNote))assert.equal(lane.at(n.startTime).bend,0);
    if(n.midiNote>=53){
      assert.equal(lane.at(n.startTime).bend,0);
      const crest=lane.at((n.startTime+n.endTime)*.5);
      assert.ok(crest.cc[11]>cc[11]+15);
      assert.ok(crest.cc[74]>cc[74]);
    }
  }
  assert.ok(at(bows,1).cc[7]>at(bows,4).cc[7]+20);
  assert.ok(at(bows,60).cc[7]>at(bows,64).cc[7]+10);
  assert.deepEqual(pitches(bows,1),[38,45,53,45]);
  assert.deepEqual(pitches(bows,4),[38,53]);
  for(const n of bows.notes){
    const partner=cello.notes.find(c=>c.midiNote===n.midiNote&&c.startTime<=n.startTime&&c.endTime>=n.endTime);
    assert.ok(partner&&tick(n.startTime)===tick(partner.startTime));
  }
  assert.equal(lane.at(end).cc[74],64);
  for(const part of [cello,bows,pizz]){
    for(const n of part.notes)assert.ok([0,360,480,720].includes(tick(n.startTime)%960));
  }
  for(const ch of [cl,vn,fl,ob,bs]){
    assert.ok(ch.notes.every(n=>tick(n.startTime)%40===0||tick(n.startTime)%60===0),'连音和三连音共用完整时值');
  }
});
