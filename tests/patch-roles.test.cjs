'use strict';
// Standalone artificial messages. TimGM is real; the offline audio clock
// and the MIDI port are spies so the suite runs without any devices.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),js=name=>require(path.join(root,'js',name));
const P=global.Project=js('project'),M=global.Midi=js('midi'),E=P.events;
const Session=js('session'),Port=js('devices'),Check=js('midi-check'),SF2=js('sf2');
const SFMod=js('sf-mod'),M2=js('midi2'),XML=js('musicxml'),R=js('midi-region');
global.bound=(v,a,b)=>Math.max(a,Math.min(b,v));
const Sampler=vm.runInNewContext(fs.readFileSync(path.join(root,'js','audio.js'),'utf8')+'\nSampler',{Project:P,SFMod,clearTimeout,setTimeout});
const bytes=fs.readFileSync(path.join(root,'assets/TimGM6mb.sf2'));
const stock=new SF2(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));stock.id='builtin';stock.filename='TimGM6mb.sf2';
const be32=v=>[v>>>24,v>>>16&255,v>>>8&255,v&255];
function file(...parts){
  const chunk=events=>{
    const data=events.flat().concat(0,255,47,0);
    return [77,84,114,107,...be32(data.length),...data];
  };
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,+(parts.length>1),0,parts.length,0,96,...parts.flatMap(chunk)]);
}
function session(p){
  const audio=new Sampler();audio.builtin=audio.font=stock;audio.banks.set('builtin',stock);
  return new Session(audio,()=>{},e=>{throw Error(e);},p);
}
const read=bytes=>M.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'Probe').project;
function sound(s,t,n){
  const st=s.automation.lanes.get(t).at(n.startTime,n.onOrder),q=P.pitch(t,n.midiNote);
  const req=s.program(t,st),actual=s.resolve(t,st,q);
  const sf=s.audio.bankFor(actual,t),preset=sf?.index.get(actual);
  const layers=preset?sf.match(preset,q,n.velocity):[];
  return {ch:t.channel+1,port:t.midiPort||0,msb:st.bank>>7,lsb:st.bank&127,pc:st.program,
    patch:t.patch,requested:req,actual,name:preset?.name,key:q,sample:layers[0]?.sample.name,voices:layers.length};
}
const attacks=s=>s.p.tracks.flatMap(t=>t.notes.map(n=>sound(s,t,n)));
const testBank=(ch,msb,lsb,pc,pitch=36)=>[
  [0,176|ch,0,msb],[0,176|ch,32,lsb],[0,192|ch,pc],[0,144|ch,pitch,88],[24,128|ch,pitch,0]
];
const json=p=>P.parse(JSON.parse(P.json(p)));
const inspect=s=>{
  const job=Check.create(s);
  while(!job.advance(32))assert.equal(job.cancelled,false);
  return job.result;
};
const monitor=s=>attacks(s).map(q=>[q.key,q.actual]);
const source=name=>fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
function hardware(s,at=0){
  const sent=[],out=new Port({send:d=>sent.push([...d])},msg=>{throw Error(msg);});
  out.prepare(s);out.seek(at,Infinity);out.schedule(2,0,P.clock(s.p),0);
  return sent;
}
function choose(s,mode,id,font=stock){
  const select=vm.runInNewContext(source('library')+'\nselectPreset',{
    s,Project:P,audio:s.audio,roll:{focusTrack(){}},requestAnimationFrame(){},
    fontFor:(key,t)=>s.audio.bankFor(s.audio.localPatch(key,t),t),
    needsBank:t=>t.fontId&&!s.audio.banks.has(t.fontId)
  });
  select(mode,s.active,font,font.index.get(id));
}
const cases=[
  ['GM drum',9,0,0,0,36,true,'128:0','Bass Drum New'],
  ['GM2 Room',10,120,0,8,36,true,'128:8','Bass Drum New'],
  ['GM2 melody on 10',9,121,0,40,60,false,'0:40','Violin Bb2'],
  ['XG standard',10,127,0,0,36,true,'128:0','Bass Drum New'],
  ['XG Room',10,127,0,8,36,true,'128:8','Bass Drum New'],
  ['GS variation 1',0,1,0,40,60,false,'0:40','Violin Bb2'],
  ['GS variation 1 kit channel',9,1,0,40,60,true,'128:40','E Bongo Rim'],
  ['XG effects 2',10,126,0,1,36,true,'0:124','Telephone']
];
test('GM, GM2, GS, XG · real TimGM regions, import review and raw MIDI routes agree',()=>{
  for(const [name,ch,msb,lsb,pc,key,kit,patch,sample] of cases){
    const events=testBank(ch,msb,lsb,pc,key),original=file(events);
    const p=json(read(original)),s=session(p),t=s.current,[row]=attacks(s);
    assert.equal(row.actual,patch,name);
    assert.equal(row.sample,sample,name);
    assert.equal(E.kit(t),kit,name);
    const report=inspect(s),[part]=report.tracks;
    assert.equal(report.matched,1,name);
    assert.equal(report.drums,+kit,name);
    assert.equal(part.drum,kit,name);
    assert.equal(part.patch.actual,patch,name);
    assert.equal(part.issues.gm?.count||0,+(patch!==row.requested),name);
    assert.deepEqual(hardware(s),events.map(e=>e.slice(1)),name);
    assert.deepEqual(M.write(p,0),original,name);
    assert.deepEqual(M.original(p),original,name);
    const ump=json(M2.read(M2.write(p)).project);
    for(const input of [p,ump]){
      const warnings=M.exchange(input).warnings;
      assert.equal(warnings.some(w=>w.includes('第 10 通道')),(ch===9)!==kit,name);
    }
    const stem=R.exportParts(p)[0].project;
    for(const q of [ump,stem,read(M.write(p,1)),read(M.write(ump,0)),read(M.write(stem,1))]){
      const [actual]=attacks(session(q));
      assert.deepEqual([actual.ch-1,actual.msb,actual.lsb,actual.pc,actual.key,actual.actual],
        [ch,msb,lsb,pc,key,patch],name);
    }
    const notation=XML.read(XML.write(p)).project,[xml]=attacks(session(notation));
    assert.equal(xml.actual,msb===126?'128:0':patch,name);
    assert.ok(xml.voices,name);
  }
});

const mixed=[
  [0,181,0,120],[0,181,32,0],[0,197,8],[0,149,36,90],
  [12,181,0,121],[0,149,39,91],[0,197,40],[0,149,60,92],
  [12,181,11,79],[24,133,36,21],[0,133,39,22],[0,133,60,29]
];
const expected=[[36,'128:8'],[39,'128:8'],[60,'0:40']];
test('Pending bank and same-tick program change · click, seek, render, reconstruct, export',async()=>{
  const s=session(json(read(file(mixed)))),{p}=s;
  const calls=[],keys=()=>calls.map(v=>[v[1],v[8]]);
  s.audio.play=(...v)=>{calls.push(v);return ()=>{};};
  s.audio.ctx={currentTime:0};
  assert.deepEqual(monitor(s),expected);
  assert.equal(inspect(s).changes,1);
  assert.equal(p.tracks.length,2);
  for(const t of p.tracks)for(const n of t.notes)s.preview(t,n,.2);
  assert.deepEqual(keys(),expected);
  assert.ok(calls.every(v=>v[5]===false));
  calls.length=0;
  const start=.375,time=s.timing.seconds(start);
  Object.assign(s,{map:s.timing,beginBeat:0,endBeat:1,anchorBeat:start,anchorTime:time});
  for(const t of p.tracks)for(const n of t.notes)s.trigger(n,t,0,time,true);
  assert.deepEqual(keys(),expected);
  assert.ok(calls.every(v=>v[7].initial.cc[11]===79&&v[9]>0));
  assert.deepEqual(hardware(s),mixed.map(e=>e.slice(1)));
  for(const format of [0,1])assert.deepEqual(monitor(session(read(M.write(p,format)))),expected);
  calls.length=0;
  const bounce=vm.runInNewContext(source('bounce')+'\nBounce',{
    Project:P,performance,AudioFile:{cancelled(){},async pause(){}},
    OfflineAudioContext:class{async startRendering(){return {};}},
    Sampler:class extends Sampler{start(){} play(...v){calls.push(v);}}
  });
  const plan=bounce.plan(s,{}),result=await bounce.render(plan,plan.jobs[0],()=>{});
  assert.equal(result.silent,0);
  assert.deepEqual(keys(),expected);
  assert.deepEqual(calls.map(v=>v[6].map(r=>r.sample.name)),[
    ['Bass Drum New','Bass Drum New'],['Claps 808ish','Bass Drum New'],['Violin Bb2']
  ]);
});

test('XG effects are per sounding pitch · transpose, review cache and input keyboard',()=>{
  const events=testBank(3,126,0,1,35).concat([[1,147,51,90],[8,131,51,0]]);
  const s=session(read(file(events))),t=s.current;
  t.transpose=1;s.commit();
  assert.deepEqual(monitor(s),[[36,'0:124'],[52,'0:125']]);
  const result=inspect(s);
  assert.equal(result.matched,2);
  assert.equal(result.problems.gm.count,2);
  assert.equal(result.first.actual,'0:124');
  const keys=[];
  s.audio.play=(...v)=>{keys.push(v[8]);return ()=>{};};
  for(const [pitch,key] of [[35,'0:124'],[51,'0:125']]){
    s.startVoice(pitch,pitch,80,t);
    assert.equal(s.live.get(pitch).program,key);
    assert.equal(s.keyPreset(t,pitch).preset.key,key);
    assert.equal(s.keyPreset(t,pitch,s.live.get(pitch)).program,key);
    s.noteOff(pitch);
  }
  assert.deepEqual(keys,['0:124','0:125']);
});

test('File ports and controller-only tracks stay isolated · opaque resets are file-only',()=>{
  const route=port=>[0,255,33,1,port],reset=[0,240,5,126,127,9,1,247];
  const original=file([route(3),reset,...testBank(4,120,0,8).slice(0,3)],
    [route(7),...testBank(4,1,0,40,60)], [route(3),...testBank(4,0,0,0).slice(3)]);
  const source=read(original);
  for(const p of [source,json(source),read(M.write(source,1))]){
    const s=session(p);
    assert.deepEqual(attacks(s).map(q=>[q.port,q.actual]).sort(),[[3,'128:8'],[7,'0:40']]);
    assert.equal(inspect(s).matched,2);
    assert.equal(p.smf.sysex.length,1);
  }
  const s=session(read(file([reset,...testBank(4,120,0,8)])));
  assert.deepEqual(hardware(s),testBank(4,120,0,8).map(e=>e.slice(1)));
});

test('Selecting an actual SF2 brush never hijacks a GS violin part with the same 128:40 number',()=>{
  const input=()=>session(read(file(testBank(0,1,0,40,60))));
  let s=input();
  choose(s,'play','128:40');
  assert.equal(s.p.tracks.length,2);
  assert.deepEqual(monitor(s),[[60,'0:40']]);
  assert.equal(s.current.fontId,'builtin');
  assert.equal(s.current.patch,'128:40');
  s=input();choose(s,'change','128:40');
  assert.deepEqual(monitor(s),[[60,'128:40']]);
  assert.equal(s.current.channel,null);
  assert.equal(s.current.events.length,0);
  assert.equal(M.assign([s.current]).get(s.current),9);
  assert.deepEqual(monitor(session(read(M.write(s.p,1)))),[[60,'128:40']]);
  s.history();
  assert.deepEqual(monitor(s),[[60,'0:40']]);
  assert.ok(s.setChannel(s.current,null));s.commit();
  assert.deepEqual(monitor(s),[[60,'0:40']]);
  assert.deepEqual(monitor(session(read(M.write(s.p,0)))),[[60,'0:40']]);
  s=session(read(file(testBank(9,121,0,40,60))));
  choose(s,'change','0:40');
  assert.equal(s.current.channel,null);
  assert.notEqual(M.assign([s.current]).get(s.current),9);
  assert.deepEqual(monitor(session(read(M.write(s.p,0)))),[[60,'0:40']]);
});

test('Unbound MIDI monitors use TimGM. Explicit external banks keep ownership, even when missing',()=>{
  const s=session(read(file(testBank(10,120,0,8)))),t=s.current,a=s.audio;
  const patch=t.patch,custom={id:'custom',filename:'kit.sf2',index:new Map([[patch,{key:patch,name:'User kit'}]]),
    match:()=>[{sample:{name:'Test user mapping'}}]};
  a.font=custom;a.banks.set(custom.id,custom);
  assert.equal(attacks(s)[0].actual,'128:8');
  assert.equal(a.localPatch(patch,t),'128:8');
  assert.equal(s.resolve(P.track('0:0',1),{bank:15360,program:8},36),'128:8');
  choose(s,'change',patch,custom);
  assert.equal(t.fontId,'custom');
  assert.equal(attacks(s)[0].sample,'Test user mapping');
  a.banks.delete(custom.id);a.font={...custom,id:'other'};
  assert.equal(attacks(s)[0].voices,0);
  assert.equal(inspect(s).problems.patch.count,1);
});

test('Thru sends the raw latched bank on CH10 while TimGM hears the same local room kit',()=>{
  const s=session(read(file(testBank(9,0,0,8)))),notes=[],t=s.current;
  s.audio.play=(...v)=>{notes.push(v[8]);return ()=>{};};
  const sent=[],out=s.output=new Port({send:d=>sent.push([...d])},msg=>{throw Error(msg);});
  out.thru=true;
  for(const d of [[185,0,1],[185,32,9],[201,8],[185,32,3]])s.control(t,E.fromBytes(...d),false);
  s.startVoice('a',36,84,t);
  assert.deepEqual(sent,[[185,0,1],[185,32,9],[201,8],[153,36,84]]);
  s.control(t,E.fromBytes(201,8),false);s.startVoice('b',37,84,t);
  assert.deepEqual(sent.slice(4),[[185,0,1],[185,32,3],[201,8],[153,37,84]]);
  assert.deepEqual(notes,['128:8','128:8']);
});
