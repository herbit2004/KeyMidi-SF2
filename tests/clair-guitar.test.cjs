'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project');
const guitar=require('../js/clair-guitar'),piano=require('../js/clair'),serialize=require('../tools/score.cjs');
const file=fs.readFileSync(path.join(__dirname,'../songs/clair-guitar.json'),'utf8');
const p=P.parse(JSON.parse(file)),clock=P.clock(p),notes=guitar.performance(clock);
const time=(bar,x=0)=>clock.seconds((bar-1)*4.5+x/4);
const name=n=>'m.'+n.bar+' +'+n.x+' '+n.tab;
test('Guitar moonlight · independent edition and all 72 measures',()=>{
  assert.equal(serialize(guitar),file);
  assert.equal(serialize(piano),fs.readFileSync(path.join(__dirname,'../songs/clair.json'),'utf8'));
  assert.equal(p.key,'D');
  assert.deepEqual([p.beatsPerMeasure,p.denominator,p.midiEnd],[9,8,324]);
  assert.deepEqual(p.tracks.map(t=>[t.patch,t.channel,t.notes.length]),[['0:24',0,282],['0:24',1,688],['0:24',2,172]]);
  assert.ok(p.tracks.every(t=>t.events.every(e=>e.number!==64)));
  assert.ok(Math.abs(time(73)-251.34)<.01);
});
test('Guitar moonlight · sung pitch classes include the acciaccatura and m.55',()=>{
  const score=piano.notation();
  for(let b=1;b<=72;b++){
    const attacks=score.filter(n=>n.bar===b),g=notes.filter(n=>n.bar===b);
    const allowed=new Set(attacks.flatMap(a=>a.keys.map(k=>(k+1)%12)));
    for(const n of g)assert.ok(allowed.has(n.key%12),name(n));
    const high=attacks.filter(n=>n.part==='R').sort((a,b)=>a.at-b.at);
    assert.deepEqual(g.filter(n=>!n.part).map(n=>[n.x,n.key%12]),
      high.map(n=>[n.at,(Math.max(...n.keys)+1)%12]),'bar '+b);
  }
  assert.equal(notes.find(n=>n.bar===55&&!n.part&&n.x===8).key,64);
});
test('Guitar moonlight · no two voices own the same sounding string',()=>{
  const tuning=[null,64,59,55,50,45,38];
  for(const n of notes){
    const active=notes.filter(q=>q.note.startTime<=n.note.startTime&&q.note.endTime>n.note.startTime);
    assert.ok(active.length<=6&&active.length>0,name(n));
    assert.equal(new Set(active.map(q=>q.s)).size,active.length,name(n));
    assert.equal(new Set(active.map(q=>q.key)).size,active.length,name(n));
    const stopped=active.filter(q=>q.f).map(q=>q.f);
    assert.ok(Math.max(...stopped)-Math.min(...stopped)<=4,name(n));
    let fingers=0;
    for(const fret of new Set(stopped)){
      let held=false;
      for(const q of active.slice().sort((u,v)=>u.s-v.s)){
        if(q.f<fret)held=false;
        if(q.f===fret&&!held){fingers++;held=true;}
      }
    }
    assert.ok(fingers<=4,name(n));
    assert.equal(n.key,tuning[n.s]+n.f);
    assert.ok(n.off-n.on>.035,name(n));
    assert.ok(n.f>=0&&n.f<=17,name(n));
  }
});
test('Guitar moonlight · growing questions, released chord, flowing reprise',()=>{
  const bar=b=>time(b+1)-time(b);
  assert.ok(time(2)-time(1,12)>1.6);
  assert.ok(bar(1)>bar(2)&&bar(3)<bar(4)&&bar(51)<bar(1)-.7);
  for(const b of [19,20,21,22])assert.ok(bar(b)>bar(b+2)+.25);
  assert.ok(bar(25)>bar(24)+1&&bar(26)>bar(25));
  for(const b of [25,26,72]){
    const roll=notes.filter(n=>n.bar===b&&n.x===0);
    assert.ok(roll.at(-1).on-roll[0].on>=.13);
  }
  assert.ok(Math.max(...notes.map(n=>n.off))<time(72,12));
});
test('Guitar moonlight · vibrato never crosses to the next attack or an open string',()=>{
  const events=p.tracks[0].events.filter(e=>e.type==='bend');
  assert.equal(events.length,2156);
  assert.ok(p.tracks.slice(1).every(t=>t.events.every(e=>e.type!=='bend')));
  for(const row of events){
    const n=notes.find(q=>!q.part&&q.note.startTime<row.beat&&q.note.endTime>row.beat);
    assert.ok(n&&n.f>0&&n.art==='~'&&Math.abs(row.value)<300);
  }
  for(const n of notes.filter(q=>!q.part)){
    const last=events.filter(e=>e.beat<n.note.endTime).at(-1);
    if(last)assert.equal(last.value,0,name(n));
  }
});
