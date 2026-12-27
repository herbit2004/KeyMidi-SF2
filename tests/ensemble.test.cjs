'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {P,prepare,root,SF2,sf}=require('./playback-harness.cjs');
const data=fs.readFileSync(path.join(root,'assets/KeyMidi-Ensemble.sf2'));
const ensemble=new SF2(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'KeyMidi-Ensemble.sf2');
ensemble.id='ensemble';
const ids=['mahler-viii','mahler-finale','don-juan','don-juan-horns','gaelic','rite-opening','rite-augurs'];
const source=id=>require('../songs/'+id+'.json');

test('Ensemble · independent GM program numbers, mono sample guards, complete key and velocity ranges',()=>{
  assert.equal(ensemble.name,'KeyMidi Ensemble');
  assert.deepEqual(ensemble.presets.map(p=>p.program),[9,19,40,41,42,43,44,45,46,47,48,49,52,53,56,57,59,60,68,69,70,71,72,73]);
  assert.equal(ensemble.samples.length,246);
  assert.deepEqual(Object.values(ensemble.issues).filter(Boolean),[]);
  const samples=new Set(),sustain=new Set();
  for(const p of ensemble.presets){
    assert.equal(p.bank,0);
    for(const z of p.regions){
      const s=z.sample;
      samples.add(s.index);
      assert.equal(s.type,1);
      assert.ok(z.end-z.start>=48);
      assert.ok(ensemble.pcm.length>=s.end+46);
      assert.ok(ensemble.pcm.subarray(s.end,s.end+46).every(x=>x===0));
      if(z.mode){
        sustain.add(s.index);
        assert.ok(z.ls>=z.start+8 && z.le<=z.end-8 && z.le-z.ls>=32,s.name);
      }
    }
    const lo=Math.min(...p.regions.map(z=>z.lo)),hi=Math.max(...p.regions.map(z=>z.hi));
    for(let k=lo;k<=hi;k++)for(let v=1;v<=127;v++){
      const hit=ensemble.match(p,k,v);
      if(hit.length!==1 || hit.extendedFrom!=null)assert.fail([p.name,k,v,hit.length].join(' / '));
    }
  }
  assert.equal(samples.size,ensemble.samples.length);
  assert.equal(sustain.size,229);
  const license=fs.readFileSync(path.join(root,'assets/FluidR3-LICENSE.txt'),'utf8').trim();
  assert.ok(data.includes(license.replace(/\r?\n/g,'\r\n')));
});

// Count every playing layer, every release, pedal extensions and 140ms of
// scheduling headroom. These stock titles must not need voice stealing.
function peak(notes,speed){
  const edges=notes.flatMap(([start,end,release,layers])=>[[start/speed,layers],[end/speed+.14+release,-layers]]);
  let live=0,max=0;
  for(const [,count] of edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]))max=Math.max(max,live+=count);
  assert.equal(live,0);
  return max;
}
for(const id of ids)test('Ensemble · '+id+' · program changes, note coverage, headroom and GM fallback',t=>{
  const raw=source(id),p=P.parse(raw),{session,audio}=prepare(p);
  assert.ok(raw.fx.room>0 && raw.fx.decay>0 && raw.fx.volume==null);
  const clock=P.clock(p),lanes=P.events.compile(p).lanes,rows=[],fallback=[];
  audio.banks.set('ensemble',ensemble);
  for(const track of p.tracks){
    const lane=lanes.get(track),bank=track.patch.startsWith('128:')?sf:ensemble;
    assert.equal(track.fontId,bank.id);
    const wheel=track.events.filter(e=>e.type==='cc'&&e.number===1);
    if(wheel.length)assert.equal(wheel.at(-1).value,0,track.name);
    for(const n of track.notes){
      const key=P.pitch(track,n.midiNote),patch=session.resolve(track,lane.at(n.startTime,n.onOrder),key);
      assert.equal(audio.bankFor(patch,track),bank);
      const found=bank.match(bank.index.get(patch),key,n.velocity);
      assert.ok(found.length>0 && found.extendedFrom==null,[track.name,key,n.startTime].join(' '));
      const gm=sf.match(sf.index.get(patch),key,n.velocity);
      assert.ok(gm.length>0);
      const times=[clock.seconds(n.startTime),clock.seconds(lane.soundingEnd(n)),track.tone.release/1000];
      rows.push([...times,found.length]);fallback.push([...times,gm.length]);
    }
  }
  const counts=[peak(rows,1),peak(rows,2),peak(fallback,1)];
  t.diagnostic('peak layers · normal / 2x / GM normal = '+counts.join(' / '));
  assert.ok(counts.every(v=>v<=144));
  audio.banks.delete('ensemble');
  for(const track of p.tracks)assert.equal(audio.bankFor(track.patch,track),sf);
});

test('Gaelic · retain the concert-pitch trill, muted string swell and the sforzando on timpani only once',()=>{
  const p=P.parse(source('gaelic')),clock=P.clock(p),channels=new Map(p.tracks.map(t=>[t.channel,t]));
  const at=(channel,beat)=>channels.get(channel).notes.filter(n=>Math.abs(n.startTime-beat)<1e-5).map(n=>n.velocity);
  const trill=channels.get(10).notes.filter(n=>clock.locate(n.startTime).bar===21&&n.endTime-n.startTime<.35);
  assert.deepEqual([...new Set(trill.map(n=>n.midiNote))].sort(),[60,62]);
  const lane=P.events.compile(p).lanes.get(channels.get(10));
  const bow=channels.get(10).notes.find(n=>clock.locate(n.startTime).bar===186);
  const level=f=>lane.at(bow.startTime+(bow.endTime-bow.startTime)*f).cc[11];
  assert.ok(level(0)<.6*level(.4)&&level(.97)<.75*level(.4));
  assert.equal(at(8,563.5).length,1);
  assert.equal(at(8,568).length+at(8,571).length,0);
  assert.ok(at(10,563.5)[0]>at(11,563.5)[0] && at(10,563.5)[0]>at(13,563.5)[0]);
  for(const ch of [10,11,12,13,14]){
    const top=beat=>Math.max(...at(ch,beat));
    // The first low-string response is already marked piano under the sf.
    if(ch>=13)assert.ok(top(563.5)<at(11,563.5)[0]);
    else assert.ok(top(563.5)>top(568));
    assert.ok(top(568)>top(571),'dim. on channel '+ch);
  }
});

// Give the real loader a split response with an untrusted content length.
// No downloads, service worker or mutation of the user's selected bank.
function loader(){
  const bank={setAttribute(k,v){this[k]=v;}},meter={setAttribute(){},removeAttribute(){}};
  const el={hidden:true,firstElementChild:{},querySelector:()=>meter};
  const audio={banks:new Map([['builtin',sf]]),font:sf};
  let requests=0,serve=()=>new Response(data);
  const env={audio,SoundFont:SF2,window:{Offline:{asset:()=>{requests++;return serve();}}},
    OfflineAssets:{data:[['assets/KeyMidi-Ensemble.sf2',data.length]]},
    setTimeout,clearTimeout,AbortController,requestAnimationFrame:()=>1,cancelAnimationFrame(){},console:{warn(){}},
    document:{getElementById:id=>id==='bank'?bank:id==='bankLoad'?el:null,querySelectorAll:()=>[el]}};
  const code=fs.readFileSync(path.join(root,'js/bank-loader.js'),'utf8');
  return {...vm.runInNewContext(code+'\n;({Ensemble,BankLoader})',env),audio,bank,el,
    count:()=>requests,respond:fn=>{serve=fn;}};
}
test('Ensemble · a failed or short download remains retryable and concurrent requests share a parse',async()=>{
  const {Ensemble:E,audio,count,respond,el}=loader();
  assert.ok(!E.needs(source('rhythm'))&&E.needs(source('gaelic')));
  assert.ok(E.needs({tracks:[],smf:{sequence:{edits:[{project:source('mahler-viii')}]}}}));
  respond(()=>new Response(null,{status:503}));
  assert.equal(await E.load(),null);assert.ok(el.hidden);
  respond(()=>new Response(data.subarray(0,-1)));
  assert.equal(await E.load(),null);assert.ok(E.needs(source('gaelic')));
  respond(()=>new Response(new ReadableStream({start(c){c.enqueue(data.subarray(0,6));c.enqueue(data.subarray(6));c.close();}})));
  const [a,b]=await Promise.all([E.load(),E.load()]);
  assert.equal(a,b);assert.equal(a.id,'ensemble');assert.equal(a.presets.length,24);
  assert.equal(await E.load(),a);assert.equal(count(),3);
  assert.equal(audio.font,sf);assert.ok(!E.needs(source('gaelic'))&&el.hidden);
});
test('Ensemble · automatic loading in either order cannot supersede a user import',async()=>{
  for(const first of [true,false]){
    const {Ensemble:E,BankLoader:B,bank,el}=loader();
    const pending=first?E.load():null;
    const user=B.start('My own bank.sf2',{userFile:true});
    await (pending||E.load());
    assert.ok(user.current() && !el.hidden && el.title===user.name);
    assert.equal(bank['aria-busy'],'true');
    user.end();
    assert.ok(el.hidden);
    assert.equal(bank['aria-busy'],'false');
  }
});

test('Ensemble · concurrent stock transfers restore their last byte count, never a superseded manual import',()=>{
  const {BankLoader:B,bank,el}=loader();
  const stock=B.start('TimGM6mb.sf2');
  const group=B.start('KeyMidi-Ensemble.sf2');
  const first=B.start('first.sf3',{userFile:true});
  const second=B.start('second.sf2',{userFile:true});
  stock.bytes(1,5);group.bytes(2,5);
  first.end();
  assert.ok(second.current() && !first.current());
  second.end();
  assert.ok(group.current() && el.firstElementChild.textContent.includes('40%'));
  group.end();
  assert.ok(stock.current() && el.firstElementChild.textContent.includes('20%'));
  assert.equal(bank['aria-busy'],'true');
  stock.end();
  assert.ok(el.hidden && bank['aria-busy']==='false');
});
