'use strict';

// Integration coverage for the published catalog. Open the actual files with
// production parsers. Do not regenerate songs or write any musical artifacts.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project'),E=Project.events;
const Midi=global.Midi=require('../js/midi');
const Songbook=require('../js/songbook'),Session=require('../js/session');
const SoundFont=require('../js/sf2'),MusicXML=require('../js/musicxml');
const Midi2=require('../js/midi2'),MPE=require('../js/expression');
const Select=require('../js/select-plus'),Curve=require('../js/curve-tools');
const {Feel}=require('../js/feel'),Chords=require('../js/chords');
const Links=require('../js/clip-links'),Clips=require('../js/clips');
const {PracticeScore}=require('../js/practice');
const ProjectVault=require('../js/vault'),Diff=require('../js/revision-diff'),Zip=require('../js/portable-zip');
global.bound=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));

const source=file=>fs.readFileSync(path.join(__dirname,'..',file));
const published=file=>JSON.parse(source('songs/'+file).toString('utf8'));
const catalog=Songbook.manifest(published('index.json'));
const bytes=source('assets/TimGM6mb.sf2');
const font=new SoundFont(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'TimGM6mb.sf2');
// The expected track, note and channel-message counts are deliberately
// independent of the decoded object, the SMF reader and the score generators.
const cases=require('./catalog-cases.json');
const json=JSON.stringify;
const live=n=>!n.muted && n.velocity>0;
const pack=p=>Project.json(p,p.font,undefined,0);
const parsed=p=>Project.parse(JSON.parse(pack(p)));
const tracks=p=>new Map(p.tracks.map(t=>[t.channel,t]));
const all=p=>p.tracks.flatMap(t=>t.notes);
const session=p=>new Session({silence(){}},()=>{},msg=>assert.fail(msg),p);
const same=(a,b,message)=>assert.ok(json(a)===json(b),message);
function sameRows(left,right,what){
  assert.equal(right.length,left.length,what+' count');
  for(let i=0;i<left.length;i++)if(left[i]!==right[i])assert.fail(what+' mismatch #'+i+' at '+left[i]+' vs '+right[i]);
}
function near(actual,expected,eps,what){
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=eps,what+' error '+Math.abs(actual-expected));
}
test('Published corpus · known IDs, independent counts and TimGM6mb regions',()=>{
  assert.deepEqual(catalog.errors,[]);
  assert.equal(new Set(catalog.rows.map(r=>r.id)).size,catalog.rows.length);
  assert.equal(font.index.size,136);
  assert.deepEqual(catalog.rows.map(r=>r.id).sort(),Object.keys(cases).sort());
  for(const [id,counts] of Object.entries(cases)){
    const row=catalog.rows.find(r=>r.id===id);
    assert.equal(row?.file,id+'.json');
    assert.equal(counts.length,4);
    assert.ok(counts.every(n=>Number.isInteger(n)&&n>0),id+' · counts and PPQ');
  }
});
function project(id){
  const row=catalog.rows.find(r=>r.id===id),raw=published(row.file);
  const baseline=json(raw),{project:p}=Songbook.decode(row,raw),info=Songbook.details(p);
  assert.ok(json(raw)===baseline,'Opening changed the published source');
  assert.deepEqual([p.tracks.length,info.notes,info.events],cases[id].slice(0,3));
  assert.equal(tracks(p).size,p.tracks.length,'Dedicated channels expected for the published corpus');
  assert.ok(p.tracks.every(t=>Number.isInteger(t.channel)));
  assert.equal(p.ppq,cases[id][3]);
  return p;
}
function conductor(p,q,kind){
  const original=Project.clock(p),decoded=Project.clock(q);
  const tick=b=>Math.round(b*p.ppq);
  const units=kind==='UMP'?6e9:6e7;
  const tempos=c=>c.tempos.map(e=>[tick(e.beat),Math.round(units/e.bpm)]);
  const meters=c=>c.meters.map(e=>[tick(e.beat),e.beatsPerMeasure,e.denominator]);
  const keys=c=>c.keys.map(e=>[tick(e.beat),e.key]);
  same(tempos(decoded),tempos(original),kind+' tempo map');
  same(meters(decoded),meters(original),kind+' meter map');
  if(kind!=='UMP')same(keys(decoded),keys(original),kind+' key map');
}
// Compare each note including release and pedal end as a multiset. Do not
// infer correctness from track counts alone or depend on simultaneous order.
// Independent program walk at each attack. A Program Change introduces a
// separate editor part on SMF read, but shares the original channel lane.
function instrument(t,events=t.events){
  const programs=[];
  let bank=t.patch.split(':')[0]*1;
  for(const e of events){
    if(e.type==='cc'&&e.number===0)bank=(e.value<<7)|(bank&127);
    if(e.type==='cc'&&e.number===32)bank=(bank&16256)|e.value;
    if(e.type==='program')programs.push({beat:e.beat,patch:(t.channel===9?128:bank)+':'+e.value});
  }
  return n=>programs.findLast(e=>e.beat<=n.startTime+1e-8)?.patch??t.patch;
}
function compareMidi(p,q,kind){
  conductor(p,q,kind);
  assert.equal(q.ppq,p.ppq,kind+' PPQ');
  const target=tracks(q),lanes=E.compile(q,false).lanes,tick=b=>Math.round(b*p.ppq);
  assert.equal(target.size,p.tracks.length,kind+' channel count');
  assert.equal(q.tracks.length,kind==='UMP'?p.tracks.length:p.tracks.reduce((sum,t)=>{
    const patch=instrument(t);
    return sum+Math.max(1,new Set(t.notes.filter(live).map(patch)).size);
  },0),kind+' part count');
  // The same events can yield different sound if a controller overtakes an
  // attack on its own tick. Check the state the actual player sees, including
  // shared program splits. CC0/32 emitted for setup are checked separately.
  const source=E.compile(p,false).lanes,origin=Project.clock(p),decoded=Project.clock(q);
  const notes=(t,patch,map)=>t.notes.filter(live).map(n=>{
    const state=map.get(t).at(n.startTime,n.onOrder);
    const {0:bankHigh,32:bankLow,...cc}=state.cc;
    if(map===lanes)for(const b of [n.startTime,E.keyUp(n),n.endTime]){
      // Tempo is integral microseconds per quarter in SMF, 10 ns in UMP.
      const tolerance=1e-8+.5*(kind==='UMP'?1e-8:1e-6)*b;
      near(decoded.seconds(b),origin.seconds(b),tolerance,kind+' timing at '+b);
    }
    return [
      n.midiNote,n.velocity,n.release??0,tick(n.startTime),tick(E.keyUp(n)),tick(n.endTime),patch(n),
      state.bend,state.range,state.fine,state.coarse,state.pressure,state.poly[n.midiNote]??0,json(cc)
    ].join('/');
  });
  const event=e=>[tick(e.beat),e.type,e.number??'',e.value].join('/');
  for(const t of p.tracks){
    const back=target.get(t.channel),label=kind+' · CH '+(t.channel+1);
    assert.ok(back,label+' missing');
    const parts=q.tracks.filter(x=>x.channel===t.channel);
    const active=instrument(back,lanes.get(back).playbackEvents);
    if(kind==='UMP')assert.equal(back.patch,t.patch,label+' program');
    else for(const x of parts){
      if(kind==='SMF 1')assert.equal(x.name,t.name,label+' name');
      assert.ok(x.notes.every(n=>x.patch===active(n)),label+' wrong instrument at attack');
    }
    sameRows(notes(t,instrument(t),source).sort(),parts.flatMap(x=>notes(x,active,lanes)).sort(),label+' notes');
    // UMP stores RPN as a registered controller. Expand the decoded logical
    // playback stream to compare the exact channel order against the source.
    const events=lanes.get(back).playbackEvents;
    const [bank,program]=t.patch.split(':').map(Number),id=t.channel===9&&bank===128?0:bank;
    const init=[{beat:0,type:'cc',number:0,value:id>>7},{beat:0,type:'cc',number:32,value:id&127},
      {beat:0,type:'program',value:program}];
    sameRows(init.concat(t.events).map(event),events.map(event),label+' controls');
  }
}
function interchange(p){
  const before=json(p);
  for(const format of [0,1]){
    const raw=Midi.write(p,format),label='SMF '+format;
    assert.equal(Buffer.from(raw.subarray(0,4)).toString('ascii'),'MThd');
    assert.equal(raw[8]*256+raw[9],format);
    assert.equal(raw[10]*256+raw[11],format?p.tracks.length+1:1);
    assert.equal(raw[12]*256+raw[13],p.ppq);
    const q=Midi.read(raw.buffer,p.title).project;
    compareMidi(p,q,label);
    if(format){
      const primary=[...new Set(q.tracks.map(t=>t.midiSource))];
      assert.deepEqual(primary,p.tracks.map((_,i)=>i+1),label+' track order');
    }
  }
  const report=Midi2.prepare(p),file=Midi2.pack(report);
  assert.equal(Buffer.from(file.subarray(0,8)).toString('ascii'),'SMF2CLIP');
  if(p.key!=='C'||p.meta?.length||p.markers.length||p.sections.length){
    assert.ok(report.warnings.some(w=>/调号|key signature/i.test(w)),'Missing UMP metadata warning');
  }
  const q=Midi2.read(file,p.title).project;
  compareMidi(p,q,'UMP');
  assert.ok(json(p)===before,'Exchange changed the open project');
}
function notation(p){
  const before=json(p),xml=MusicXML.write(p),q=MusicXML.read(xml,p.title).project;
  assert.match(xml,/<score-partwise version="4\.0">/);
  conductor(p,q,'MusicXML');
  assert.equal(q.tracks.length,p.tracks.length);
  // MusicXML preserves notated key length. SMF pedal tails and controllers
  // belong to the other test. Group by source tick before comparing raw beats
  // to avoid swapping simultaneous notes due to decimal division conversion.
  const rows=t=>t.notes.filter(live).slice().sort((a,b)=>
    Math.round(a.startTime*p.ppq)-Math.round(b.startTime*p.ppq)||a.midiNote-b.midiNote||
    a.velocity-b.velocity||E.keyUp(a)-E.keyUp(b));
  p.tracks.forEach((t,i)=>{
    const back=q.tracks[i],a=rows(t),b=rows(back),label='MusicXML · part '+(i+1);
    assert.equal(back.patch,t.patch,label+' program');
    assert.equal(back.channel,t.channel,label+' channel');
    assert.equal(b.length,a.length,label+' tied notes');
    for(let k=0;k<a.length;k++){
      assert.equal(b[k].midiNote,a[k].midiNote,label+' pitch #'+k);
      assert.equal(b[k].velocity,a[k].velocity,label+' velocity #'+k);
      near(b[k].startTime,a[k].startTime,1e-7,label+' onset #'+k);
      near(E.keyUp(b[k]),E.keyUp(a[k]),1e-7,label+' key release #'+k);
    }
  });
  assert.ok(json(p)===before,'Writing notation changed the open project');
}
function performancePlan(p){
  const clock=Project.clock(p),baseline=json(p),info=Songbook.details(p);
  const score=PracticeScore.group(p,{start:0,end:info.length},{tracks:p.tracks.map((_,i)=>i),hand:'both',chordMs:35});
  const owners=new Map(p.tracks.flatMap(t=>t.notes.map(n=>[n,t]))),seen=new Set();
  let previous=-1,presses=0;
  for(const item of score.groups){
    assert.ok(item.time>=previous);previous=item.time;presses+=item.notes.size;
    for(const [pitch,voices] of item.notes)for(const row of voices){
      assert.equal(row.t,owners.get(row.n));
      assert.equal(pitch,row.n.midiNote);assert.ok(score.excluded.has(row.n));
      assert.ok(!seen.has(row.n),'Duplicate practice voice');seen.add(row.n);
      assert.ok(row.time>=item.time && row.time<=item.time+.035000001);
    }
  }
  assert.equal(seen.size,info.notes);assert.equal(presses,score.total);
  const calls=[],stamp=t=>Math.round(t*1e7);
  const entry=(t,pitch,v,at,until,patch)=>[t.channel,pitch,v,stamp(at),stamp(until),patch].join('/');
  const expected=p.tracks.flatMap(t=>{
    const patch=instrument(t);
    return t.notes.filter(live).map(n=>
      entry(t,n.midiNote,n.velocity,clock.seconds(n.startTime),clock.seconds(n.endTime),patch(n)));
  });
  const audio={font,ctx:{currentTime:0},start(){},silence(){},bankFor:()=>font,
    play(t,pitch,v,at,len,scheduled,regions,expression,patch,elapsed){
      assert.ok(scheduled && regions.length && len>0 && !elapsed);
      calls.push(entry(t,pitch,v,at,at+len,patch));
    }};
  const s=new Session(audio,()=>{},message=>assert.fail(message),p);
  assert.ok(s.setPracticeRate(.75));
  near(s.clock.seconds(info.length),info.duration/.75,1e-8,'Temporary playback rate');
  assert.ok(s.setPracticeRate(1));
  try{
    s.start();
    assert.ok(s.running);
    // 80 ms steps stay below the scheduler look-ahead of 110 ms. The clock
    // is virtual. Region matching and scheduling are the production paths.
    for(let i=1;i<=Math.ceil(info.duration/.08)+1 && s.running;i++){
      audio.ctx.currentTime=i*.08;s.schedule();
    }
    assert.equal(s.running,false,'Playback did not reach its natural ending');
  }finally{s.stop();}
  sameRows(expected.sort(),calls.sort(),'Full playback schedule');
  assert.ok(json(p)===baseline,'Practice or playback changed the project');
}
for(const id of Object.keys(cases)){
  test('Library · '+id+' · SMF 0/1 and MIDI 2.0 UMP',()=>interchange(project(id)));
  test('Library · '+id+' · MusicXML voices and timing',()=>notation(project(id)));
  test('Library · '+id+' · practice targets and full SF2 scheduling',()=>performancePlan(project(id)));
}

function expressionPair(p){
  // Retain the pitch, attack, key release and velocity of two actual
  // overlapping voices. Add independent test controls to this disposable copy.
  const pitched=p.tracks.filter(t=>t.channel!==9).flatMap(t=>t.notes.filter(n=>
    live(n) && E.keyUp(n)-n.startTime>.1).map(n=>({t,n}))).sort((a,b)=>a.n.startTime-b.n.startTime);
  for(let i=0;i<pitched.length;i++){
    const a=pitched[i];
    for(let j=i+1;j<pitched.length;j++){
      const b=pitched[j];
      if(b.n.startTime>=E.keyUp(a.n)-.02)break;
      if(a.n.midiNote===b.n.midiNote)continue;
      const q=Project.create();q.ppq=p.ppq;
      q.tracks=[a,b].map(({t,n},index)=>{
        const expression={range:12,points:[
          {at:0,type:'bend',value:MPE.up(index?8123:8397,14)+13},
          {at:.25,type:'pressure',value:MPE.up(index?80:62)+21},
          {at:.5,type:'cc',number:74,value:MPE.up(index?43:87)+37}
        ]};
        const voice={midiNote:n.midiNote,startTime:n.startTime,endTime:E.keyUp(n),velocity:n.velocity,
          midi2:{velocity:(n.velocity<<9)+33},expression};
        return Project.track(t.patch,index,{notes:[voice]});
      });
      return q;
    }
  }
  assert.fail('No overlapping pitched voices found');
}
function checkExpression(p){
  const q=parsed(expressionPair(p)),before=json(q);
  assert.equal(MPE.render(q).count,2,'MPE member allocation');
  for(const format of [0,1,'UMP']){
    const data=format==='UMP'?Midi2.read(Midi2.write(q)):Midi.read(Midi.write(q,format).buffer);
    const restored=parsed(data.project),voices=all(restored);
    assert.equal(voices.length,2);
    if(format!=='UMP')assert.ok(data.warnings.some(w=>w.includes('MPE')),'No MPE zone reconstructed');
    for(const n of all(q)){
      const back=voices.find(m=>m.midiNote===n.midiNote);
      assert.ok(back?.expression,'Missing per-note controls');
      assert.equal(back.velocity,n.velocity);
      near(back.startTime,n.startTime,.5001/q.ppq,'Expressive onset');
      near(E.keyUp(back),n.endTime,.5001/q.ppq,'Expressive release');
      assert.equal(back.expression.range,n.expression.range);
      if(format==='UMP')assert.equal(back.midi2.velocity,n.midi2.velocity,'16-bit attack velocity');
      for(const point of n.expression.points){
        const expected=MPE.time(n,point),shift=format==='UMP'?0:point.type==='bend'?18:25;
        const match=back.expression.points.find(x=>x.type===point.type && x.number===point.number &&
          (x.value>>>shift)===(point.value>>>shift) && Math.abs(MPE.time(back,x)-expected)<1.001/q.ppq);
        assert.ok(match,'Per-note '+point.type+' timing or value · '+format);
      }
    }
  }
  assert.ok(json(q)===before,'Per-note conversion changed the source');
}
function roundTripHistory(s,before,label){
  const after=s.snapshot().data;
  assert.ok(before!==after,label+' did not change anything');
  s.history();assert.ok(s.snapshot().data===before,label+' undo');
  s.history(true);assert.ok(s.snapshot().data===after,label+' redo');
  s.history();assert.ok(s.snapshot().data===before,label+' restore');
}
function editTools(p){
  const s=session(p),before=s.snapshot().data,ctx=Select.context(p);
  const pitched=p.tracks.find(t=>t.channel!==9 && t.notes.some(live));
  const sample=pitched.notes.find(live),index=p.tracks.indexOf(pitched);
  const start=sample.startTime,end=start+s.clock.meter(start).bar*4;
  const query={tracks:new Set([index]),names:String(sample.midiNote),soft:Math.max(1,sample.velocity-10),
    loud:Math.min(127,sample.velocity+10),state:'on',start,end};
  const rows=Select.query(ctx,query),wanted=new Set(pitched.notes.filter(n=>live(n) && n.midiNote===sample.midiNote &&
    n.velocity>=query.soft && n.velocity<=query.loud && n.startTime+1e-8>=start && n.startTime+1e-8<end));
  assert.ok(wanted.size && rows.length===wanted.size && rows.every(r=>wanted.delete(r.n)) && !wanted.size,'Filter membership');
  const plan=Select.plan(ctx,rows,{kind:'edit',delta:sample.velocity===127?-1:1});
  assert.ok(plan.changed>0 && s.snapshot().data===before,'Filter preview was empty or modified document');
  assert.ok(Select.apply(s,plan));
  const diff=Diff.compare(JSON.parse(before),s.p);
  assert.equal(diff.totals.changed,plan.changed);
  assert.equal(diff.totals.added+diff.totals.removed+diff.totals.events,0);
  roundTripHistory(s,before,'Filter');

  const source=Select.query(Select.context(s.p),{state:'on'});
  const template=Feel.parse(JSON.parse(json(Feel.extract(source,{division:4,cycle:16}))));
  assert.equal(template.parts.find(t=>t.key==='all').steps.reduce((n,x)=>n+x.count,0),source.length);
  const dry=Feel.apply(source,template,{amount:0},s.p.ppq);
  assert.equal(dry.changed,0,'Zero-strength groove changed note data');
  const groove=Feel.apply(source,template,{timing:0,swing:0,length:0,velocity:80},s.p.ppq);
  assert.equal(groove.matched,source.length);
  assert.ok(groove.changed>0 && s.snapshot().data===before,'Groove preview');
  for(const [i,{t,n}] of groove.rows.entries()){
    const old=source[i];
    assert.equal(t,old.t);assert.equal(n.midiNote,old.n.midiNote);assert.equal(n.startTime,old.n.startTime);
    assert.equal(n.endTime,old.n.endTime);assert.ok(n.velocity>0&&n.velocity<128);
  }
  Feel.commit(s,source,groove.rows);
  assert.ok(source.every(({n},i)=>n.velocity===groove.rows[i].n.velocity),'Committed groove differs from preview');
  roundTripHistory(s,before,'Groove');

  const chords=Chords.analyze(s.p);
  assert.ok(chords.length>0 && s.snapshot().data===before,'Chord analysis');
  assert.ok(chords.some(c=>!Chords.describe(c.symbol).silent));
  for(const [i,c] of chords.entries()){
    assert.ok(c.end>c.start && (!i||c.start>=chords[i-1].end-1e-8),'Invalid or overlapping chord ranges');
  }
  const result=Chords.change(s,chords);
  assert.equal(result.updated,0,'Analysis created unintended accompaniment');
  same(s.p.tracks,JSON.parse(before).tracks,'Analysis changed voices');
  same(parsed(s.p).chords,s.p.chords,'Chord lane JSON');
  roundTripHistory(s,before,'Chord lane');
}
for(const id of Object.keys(cases)){
  test('Library · '+id+' · MPE isolation and 32-bit UMP expression',()=>checkExpression(project(id)));
  test('Library · '+id+' · filtering, groove, chords and revision history',()=>editTools(project(id)));
}

const deepSame=require('node:util').isDeepStrictEqual;
function linkTarget(s){
  const rows=new Map(s.trackView.tracks.map(t=>[t,Clips.row(t,s.clock)]));
  const to=s.clock.ceil(s.length+8,true);
  for(const [t,clips] of rows){
    if(t.channel===9)continue;
    const offset=t===s.p.tracks[0]?1:-1;
    const opt={offset,to,allTracks:s.p.tracks};
    for(const u of clips){
      if(!u.notes.length)continue;
      try{
        const plan=Links.plan(rows,[u],opt);
        return {rows,u,opt,t,destination:plan.copies[0].t};
      }catch(error){
        // Never bypass the product guard against an open pedal. For a
        // sustained piano phrase, select the next self-contained window.
        if(!/踏板|pedal/i.test(error.message))throw error;
      }
    }
  }
  assert.fail('No self-contained pitched clip');
}
async function linkedEditing(p){
  const s=session(p),history=[s.snapshot().data];
  const save=()=>{
    const state=s.snapshot().data;
    assert.ok(state!==history.at(-1),'No edit committed');
    history.push(state);
  };
  const {rows,u,opt,t,destination}=linkTarget(s);
  const sourceIndex=p.tracks.indexOf(t),destIndex=p.tracks.indexOf(destination);
  const oldLevel=t.level,other=destination.level,originalCount=all(p).length;
  const g=Project.folders.create(p,'QA',[t]);
  g.level=.5;s.commit();save();
  assert.equal(s.folderMix.level(t),.5*oldLevel);
  assert.equal(s.folderMix.level(destination),other);
  const [copy]=Clips.apply(rows,[u],'link',opt);
  assert.equal(copy.t,destination);
  s.commit();save();
  const id=copy.mark.link,shift=copy.mark.start-u.start;
  assert.ok(id && t.clips.some(m=>m.link===id));
  assert.equal(all(p).length,originalCount+u.notes.length);
  assert.ok(s.setFolderFold(g.id,true));
  assert.ok(!s.trackView.position.has(t)&&s.trackView.position.has(destination));
  assert.ok(s.snapshot().data===history.at(-1),'Folding changed the project');

  const points=Curve.points(s,destination,['velocity']).get('velocity');
  const velocity=points.find(x=>x.beat>=opt.to);
  assert.ok(velocity,'No velocity point in the copy');
  const next=velocity.value===127?126:velocity.value+1;
  const span=u.end-u.start,lane='cc:12';
  const controls=Curve.handles({beat:opt.to+span*.25,value:21},{beat:opt.to+span*.75,value:113});
  controls[1].value=100;
  const curve=Curve.sample(lane,controls,p.ppq);
  assert.ok(curve.length>2);
  Curve.write(s,destination,[velocity],[{...velocity,value:next},...curve]);
  s.commit();save();
  const matches=(track,delta,value)=>track.notes.some(n=>n.midiNote===velocity.ref.midiNote &&
    Math.abs(n.startTime-velocity.beat+delta)<1e-8 && n.velocity===value);
  assert.ok(matches(t,shift,next) && matches(destination,0,next),'Hidden linked velocity was not updated');
  for(const point of curve){
    assert.equal(Curve.at(s,destination,lane,point.beat+1e-7),point.value);
    assert.equal(Curve.at(s,t,lane,point.beat-shift+1e-7),point.value,'Hidden linked CC was not updated');
  }
  const diff=Diff.compare(JSON.parse(history.at(-2)),s.p);
  assert.equal(diff.totals.changed,2,'Two edited velocity points expected');
  assert.equal(diff.totals.added+diff.totals.removed,0,'Velocity accidentally changed the note count');
  assert.equal(diff.totals.events,curve.length*2,'Only the mirrored control points should differ');
  assert.equal(t.level,oldLevel);assert.equal(destination.level,other);
  const full=Midi.read(Midi.write(s.p,1).buffer).project;
  assert.equal(all(full).length,all(s.p).length);
  assert.ok(!full.folders && full.tracks.every(t=>t.clips.every(m=>!m.link)),'SMF must be flat');
  const imported=tracks(full);
  for(const [part,delta] of [[t,shift],[destination,0]]){
    const back=imported.get(part.channel),at=E.compile(full,false).lanes.get(back).at;
    for(const point of curve)assert.equal(at(point.beat-delta+1e-7).cc[12],point.value,'Exported CC curve');
  }

  g.mute=true;s.commit();save();
  const projected=Midi.exchange(s.p,{audible:true,mix:true}).project;
  assert.equal(projected.tracks.length,p.tracks.length-1);
  assert.ok(!tracks(projected).has(t.channel)&&tracks(projected).has(destination.channel));
  const text=pack(s.p),info=ProjectVault.describe(s.p,text);
  assert.equal(info.bytes,Buffer.byteLength(text));assert.equal(info.notes,all(s.p).length);
  assert.equal(info.tracks,p.tracks.length);assert.equal(info.title,p.title);
  const zip=await Zip.pack(text,[]),opened=await Zip.inspect(zip);
  assert.equal(opened.assets.length,0,'Built-in patches should not require external files');
  assert.ok(deepSame(opened.raw,JSON.parse(text)),'Portable JSON differs from saved snapshot');
  assert.ok(deepSame(opened.project,s.p),'Project normalization changed linked data');
  const reopened=session(opened.project);
  assert.ok(!reopened.collapsedFolders.size && !reopened.audible(reopened.p.tracks[sourceIndex]));
  const reborn=reopened.p.tracks[destIndex].notes.find(n=>n.midiNote===velocity.ref.midiNote &&
    Math.abs(n.startTime-velocity.beat)<1e-8 && n.velocity===next);
  assert.ok(reborn);
  reopened.selected.add(reborn);reopened.setVelocity(velocity.value);
  assert.ok(matches(reopened.p.tracks[sourceIndex],shift,velocity.value),'Reopened link no longer editable');
  // A structural edit to one note also retains the remaining objects, even
  // when the copied window is hundreds of beats from the original.
  const a=reopened.p.tracks[sourceIndex],refs=a.notes.slice();
  reborn.release=((reborn.release||0)+1)%128;
  reopened.commit();
  const retained=new Set(a.notes);
  assert.equal(refs.filter(n=>!retained.has(n)).length,1,'Unchanged source notes were rebuilt');
  assert.equal(a.notes.length,refs.length);
  assert.ok(a.notes.some(n=>n.midiNote===reborn.midiNote && n.release===reborn.release &&
    Math.abs(n.startTime-reborn.startTime+shift)<1e-8),'Release edit did not reach its partner');
  assert.ok(s.snapshot().data===history.at(-1),'Opening the bundle changed the live project');
  for(let i=history.length-2;i>=0;i--){
    s.history();assert.ok(s.snapshot().data===history[i],'Undo state #'+i);
  }
  for(let i=1;i<history.length;i++){
    s.history(true);assert.ok(s.snapshot().data===history[i],'Redo state #'+i);
  }
}
for(const id of Object.keys(cases)){
  test('Library · '+id+' · linked curves, folder mix, history and ZIP snapshot',()=>linkedEditing(project(id)));
}
