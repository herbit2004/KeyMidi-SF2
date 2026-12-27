'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const here=path.resolve(__dirname,'..');
const root=here;
const load=name=>require(path.join(root,name));
const P=global.Project=load('js/project'),Midi=global.Midi=load('js/midi');
const Songbook=load('js/songbook'),SF2=load('js/sf2'),Sections=load('js/sections');
const serialize=load('tools/score.cjs');
const {pitch}=require('../js/mahler-score');
const data=fs.readFileSync(path.join(root,'assets/TimGM6mb.sf2'));
const bank=new SF2(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
const {rows,errors}=Songbook.manifest(require('../songs/index.json'));
const tick=x=>Math.round(x*960);
const note=n=>[tick(n.startTime),n.midiNote,n.velocity,tick(P.events.keyUp(n)),n.release,tick(n.endTime)];
const message=e=>[tick(e.beat),e.type,e.number,e.value];
const compare=(a,b)=>a[0]-b[0]||a[1]-b[1];
function suite(id,first,bars,notes,seconds){
  const score=require('../js/'+id),notation=score.notation();
  const raw=fs.readFileSync(path.join(here,'songs',id+'.json'),'utf8');
  const p=P.parse(JSON.parse(raw)),c=P.clock(p),compiled=P.events.compile(p);
  const {at}=notation,track=ch=>p.tracks.find(t=>t.channel===ch);
  const attacks=(ch,m,q=0)=>track(ch).notes.filter(n=>Math.abs(n.startTime-at(m,q))<.055);
  const keys=(ch,m,q)=>attacks(ch,m,q).map(n=>n.midiNote).sort((a,b)=>a-b);
  const active=(ch,m,q=.2)=>track(ch).notes.filter(n=>n.startTime<=at(m,q)&&n.endTime>at(m,q));
  const expr=(ch,m,q=0)=>compiled.lanes.get(track(ch)).at(at(m,q)).cc[11];
  test(id+' · reproducible project, catalogue spots and printed bars',()=>{
    assert.deepEqual(errors,[]);
    assert.equal(serialize(score),raw);
    assert.deepEqual(P.parse(JSON.parse(P.json(p))),p);
    const {row}=Songbook.route(rows,id);
    assert.equal(p.title,row.title);assert.equal(row.file,id+'.json');
    const details=Songbook.details(p);
    assert.deepEqual([details.bars,details.notes,p.key,p.ppq],[bars,notes,'Eb',960]);
    assert.ok(Math.abs(details.duration-seconds)<.4);
    assert.equal(details.length,compiled.end);
    assert.equal(details.length,at(first+bars));
    assert.equal(p.sections.length,p.markers.length);
    for(const [i,x] of p.sections.entries()){
      assert.equal(x.start,p.sections[i-1]?.end??0);
      assert.equal(x.start,c.locate(x.start).start);
      assert.equal(p.markers[i].text,x.name);
      assert.equal(p.markers[i].beat,x.start);
    }
    for(let bar=first;bar<first+bars;bar++){
      assert.equal(c.locate(at(bar)).bar,1+bar-first);
      const time=at(bar)+.25;
      assert.ok(p.tracks.some(t=>t.notes.some(n=>n.startTime<at(bar+1)&&n.endTime>time)),'empty bar '+bar);
    }
    assert.ok(row.spots.length>=3);
    for(const spot of row.spots){
      assert.equal(Songbook.route(rows,spot.id).spot,spot);
      const t=p.tracks[Songbook.spotTrack(p,spot)];
      assert.equal(t.channel,spot.channel);assert.equal(t.patch,spot.patch);
      assert.ok(spot.lane);
      assert.ok(t.notes.some(n=>n.startTime<spot.beat+4&&n.endTime>spot.beat),'empty preview '+spot.id);
    }
    for(const [i,e] of p.tempos.entries())assert.ok(e.beat>(p.tempos[i-1]?.beat??0)&&e.beat<p.midiEnd);
  });
  test(id+' · playable layers including releases and 175 ms schedule margin',()=>{
    assert.ok(p.tracks.length<=16);
    assert.equal(new Set(p.tracks.map(t=>t.channel)).size,p.tracks.length);
    const budget=[];
    for(const t of p.tracks){
      assert.equal(t.patch.startsWith('128:'),t.channel===9);
      assert.ok(t.notes.length);
      const held=new Map(),lane=compiled.lanes.get(t);
      assert.ok(t.events.every(e=>e.type==='cc'&&e.value>=0&&e.value<=127));
      for(const cc of [7,10,11,91])assert.ok(lane.at(0).cc[cc]>0);
      assert.ok(t.events.filter(e=>e.number===11).length>2);
      for(const n of t.notes){
        assert.ok(tick(P.events.keyUp(n))>tick(n.startTime)&&n.endTime<=p.midiEnd);
        assert.ok((held.get(n.midiNote)??-1)<tick(n.startTime),t.name+' '+n.midiNote);
        held.set(n.midiNote,tick(n.endTime));
        const layers=bank.match(bank.index.get(t.patch),n.midiNote,n.velocity);
        assert.ok(layers.length,'silent '+t.name+' '+n.midiNote);
        const tail=t.tone.release*.001;
        assert.ok(tail>0&&tail<5);
        budget.push([c.seconds(n.startTime),layers.length],[c.seconds(n.endTime)+tail+.175,-layers.length]);
      }
    }
    let voices=0,peak=0;
    for(const [,delta] of budget.sort(compare)){voices+=delta;peak=Math.max(peak,voices);}
    assert.equal(voices,0);
    assert.ok(peak<144,'stock soundfont layers '+peak);
  });
  for(const format of [0,1])test(id+' · SMF '+format+' preserves releases, controls, markers, tempo & meter',()=>{
    const {project:q,warnings}=Midi.read(Midi.write(p,format).buffer,id);
    assert.deepEqual(warnings,[]);
    assert.deepEqual([q.key,q.beatsPerMeasure,q.denominator,q.ppq],[p.key,p.beatsPerMeasure,p.denominator,p.ppq]);
    assert.deepEqual(q.meters,p.meters);
    const signatures=x=>P.clock(x).keys.map(({beat,key})=>[tick(beat),key]);
    assert.deepEqual(signatures(q),signatures(p));
    assert.deepEqual(Sections.passages(q,p.midiEnd),p.sections);
    assert.equal(P.events.compile(q).end,p.midiEnd);
    assert.equal(q.tempos.length,p.tempos.length);
    assert.ok(Math.abs(P.clock(q).seconds(p.midiEnd)-c.seconds(p.midiEnd))<.001);
    for(const [i,e] of p.tempos.entries()){
      assert.equal(tick(q.tempos[i].beat),tick(e.beat));
      assert.ok(Math.abs(6e7/q.tempos[i].bpm-6e7/e.bpm)<.501);
    }
    assert.equal(q.tracks.length,p.tracks.length);
    for(const t of p.tracks){
      const back=q.tracks.find(x=>x.channel===t.channel);
      assert.equal(back.patch,t.patch);
      assert.deepEqual(back.notes.map(note).sort(compare),t.notes.map(note).sort(compare));
      // CC0, CC32 and the initial program are added by the SMF writer.
      assert.deepEqual(back.events.slice(3).map(message),t.events.map(message));
    }
  });
  return {p,c,track,at,attacks,active,keys,expr};
}
const finale=suite('mahler-finale',1449,124,3262,307.60);
test('Chorus mysticus · opening harmony, exposed choirs and distant brass',()=>{
  const {p,at,c,track,keys,active,expr}=finale;
  assert.deepEqual([p.beatsPerMeasure,p.denominator],[4,4]);
  assert.deepEqual(p.meters,[{beat:at(1486),beatsPerMeasure:2,denominator:2}]);
  assert.deepEqual(keys(1,1449),[63,67]);
  assert.deepEqual(keys(2,1449),[39,46,51,58]);
  assert.deepEqual(keys(1,1450,1.5),[65,68]);
  assert.deepEqual([1,2,3].map(q=>keys(1,1451,q).at(-1)),[64,65,67]);
  assert.deepEqual([1449,1450,1451,1452].map(b=>keys(6,b)[0]),[39,37,36,35]);
  assert.deepEqual(keys(1,1459,2).at(-1),pitch('C#5'));
  assert.deepEqual(keys(1,1460).at(-1),pitch('E5'));
  assert.equal(keys(0,1464,1)[0],pitch('F4'));
  assert.equal(keys(7,1471,1)[0],keys(8,1471,1).at(-1));
  for(const t of p.tracks.filter(t=>![0,1,2,3,13].includes(t.channel))){
    assert.ok(!t.notes.some(n=>n.startTime<at(1512)-.06&&n.endTime>at(1506)+.06),t.name);
  }
  assert.ok(expr(1,1512)<expr(1,1511,3)-16);
  assert.ok(expr(2,1512,2)>expr(1,1512,2)+12);
  assert.ok(expr(1,1524)<expr(1,1523,3)-17);
  assert.ok(c.tempo(at(1505)).bpm<c.tempo(at(1500)).bpm);
  assert.ok(c.tempo(at(1506)).bpm>c.tempo(at(1505)).bpm+20);
  assert.deepEqual([1528,1529,1530,1531].map(m=>keys(11,m).at(-1)),[75,70,80,79]);
  for(const ch of [0,1,2,3])assert.ok(track(ch).notes.every(n=>n.endTime<=at(1529)+.06));
  const end=at(1573);
  assert.equal(end,496);assert.equal(active(13,1572).length,0);
  assert.ok(active(13,1571).length>5);
  assert.ok(active(6,1568,2).length===0);
  assert.ok(active(15,1572).length);
  assert.ok(Math.max(...p.tracks.flatMap(t=>t.notes.map(n=>n.endTime)))<end-3.4);
  assert.deepEqual(keys(11,1572),[63,67,75]);
});

const opening=suite('mahler-viii',1,80,3063,126.86);
test('Veni · antiphonal entries and the five-flat and four-flat signatures',()=>{
  const {p,c,at,track,keys,expr}=opening;
  assert.deepEqual([p.beatsPerMeasure,p.denominator],[4,4]);
  assert.deepEqual(c.keys.map(x=>[x.beat,x.key]),[[0,'Eb'],[at(46),'Db'],[at(66),'Ab']]);
  assert.deepEqual(p.meters.map(m=>[c.locate(m.beat).bar,m.beatsPerMeasure]),[
    [3,3],[4,2],[5,4],[6,3],[7,4],[32,3],[33,2],[35,3],[36,2],[37,4],
    [74,3],[75,2],[76,4],[79,2],[80,4]
  ]);
  assert.deepEqual(keys(6,1),[27,39]);
  assert.deepEqual(keys(8,1),[39]);
  assert.deepEqual(keys(13,1),[39,51]);
  assert.deepEqual(keys(13,1,2),[55,58,63,67,70,75]);
  for(const ch of [1,2,3])assert.ok(keys(ch,2).includes(ch===2?63:75));
  assert.deepEqual([1,2,3].map(q=>keys(12,5,q)[0]),[51,46,56]);
  assert.deepEqual(keys(11,5,2),[55,58,63]); // F trumpets
  assert.deepEqual(keys(11,35),[67,72,76]); // B-flat trumpets
  for(const ch of [1,2,3])assert.ok(!track(ch).notes.some(n=>n.startTime<at(66)-.05&&n.endTime>at(46)+.05));
  assert.deepEqual(keys(0,46),[68]);
  assert.deepEqual(keys(0,49),[56,78]);
  assert.deepEqual(keys(6,47),[66]);
  assert.deepEqual(keys(14,47),[66]);
  assert.deepEqual(keys(0,67),[67]);
  assert.deepEqual(keys(1,67),[67]);
  assert.deepEqual(keys(1,80),[68,72,75]);
  assert.deepEqual(keys(2,80),[60]);
  assert.ok(c.tempo(at(42)).bpm>c.tempo(at(45)).bpm+30);
  assert.ok(c.tempo(at(46)).bpm>c.tempo(at(45)).bpm+20);
  assert.ok(expr(1,2)>expr(1,66)+32);
  assert.ok(expr(6,21)<expr(2,21)-15);
  assert.ok(Math.max(...p.tracks.flatMap(t=>t.notes.map(n=>n.endTime)))<p.midiEnd-2.5);
});


test('The isolated brass moves back for each call, then returns to its desks',()=>{
  const value=({p,at,track},ch,m,cc)=>P.events.compile(p).lanes.get(track(ch)).at(at(m)).cc[cc];
  for(const ch of [11,12]){
    for(const [section,front,rear,returnAt] of [[opening,1,5.7,8],[finale,1526,1528.25,1538.25]]){
      for(const control of [7,91]){
        const a=value(section,ch,front,control),b=value(section,ch,rear,control);
        assert.ok(control===7?a>b:a<b);
        assert.equal(a,value(section,ch,returnAt,control));
      }
    }
  }
  assert.ok(value(opening,11,5.7,74)+10<value(opening,11,17.25,74));
  assert.ok(value(finale,11,1528.25,74)+10<value(finale,11,1526,74));
  assert.ok(value(finale,11,1561,91)>value(finale,11,1568,91));
  assert.deepEqual(opening.keys(3,3),[60,63,68,80]);
  assert.deepEqual(opening.keys(4,38,2.75),[70]);
  assert.deepEqual(opening.keys(4,42,1.75),[70]);
});
test('Exposed choral overlap and seven eighths of resonant final silence',()=>{
  const {p,c,at,active}=finale;
  assert.ok(active(3,1509,3).length);
  for(const ch of [0,1,2])assert.equal(active(ch,1509,3).length,0);
  assert.ok(active(13,1510,1).length);
  const stop=p.tracks.flatMap(t=>t.notes).filter(n=>n.startTime>at(1572)-.05).map(n=>c.seconds(n.endTime));
  assert.ok(stop.length>20);
  assert.ok(Math.min(...stop)>c.seconds(at(1572))+.29);
  assert.ok(Math.max(...stop)-Math.min(...stop)>.03);
  assert.ok(c.seconds(p.midiEnd)-Math.max(...stop)>2.1);
});
