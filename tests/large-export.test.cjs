'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {smf}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi'),R=require('../js/midi-region');
const X=require('../js/midi-export'),A=require('../js/audio-file');
const read=name=>readFileSync(path.join(__dirname,'..',name),'utf8');
const bytes=async blob=>new Uint8Array(await blob.arrayBuffer());
const revision=({midiFile,...p})=>({midiFile,data:JSON.stringify(p)});
const opts=(type='1',other={})=>({mode:'all',type,mix:false,keepSysex:true,tuning:true,balance:true,...other});
const note=(startTime,endTime,midiNote=55,velocity=96)=>({startTime,endTime,midiNote,velocity,release:23});
const round=(p,o)=>X.unpack(structuredClone(X.pack(p,o,revision(p))));

// Exercise the actual classic-worker entry without a browser, filesystem
// access from the worker code, or a generated fixture script.
function worker(){
  const replies=[];
  const world=vm.createContext({atob,btoa,TextEncoder,TextDecoder,Blob,performance,structuredClone,
    location:{search:'?v=test'},postMessage:msg=>replies.push(structuredClone(msg))});
  world.self=world;
  world.importScripts=(...sources)=>{
    for(const src of sources){
      const name=src.slice(3).split('?')[0];
      assert.match(name,/^(?:assets\/tonal\.min|js\/[a-z0-9-]+)\.js$/);
      vm.runInContext(read(name),world,{filename:name});
    }
  };
  vm.runInContext(read('js/document-io.js'),world,{filename:'js/document-io.js'});
  assert.deepEqual(replies.splice(0),[{ready:true}]);
  return async data=>{
    await world.onmessage({data:structuredClone(data)});
    return replies.splice(0);
  };
}
function oldZip(parts){
  return A.zip(parts.map(({source,project},i)=>{
    const data=M.write(project,1),name=String(i+1).padStart(2,'0')+' '+source.name+'.mid';
    return {name,blob:new Blob([data],{type:'audio/midi'}),crc:A.checksum(data)};
  }));
}

test('Worker writes the reviewed SMF and ZIP bytes, including per-track names, CRC, volume and ordered CCs',async()=>{
  const p=P.create();
  p.tracks=Array.from({length:4},(_,channel)=>P.track('0:'+channel,channel,{channel,
    name:'声部 '+channel,level:channel===2?1.91:1,detune:channel-2,transpose:channel+1,
    notes:Array.from({length:5200},(_,i)=>({...note(i/4,i/4+.2,52+i%18),onOrder:[i/4,9],offOrder:[i/4+.2,7]})),
    events:Array.from({length:1000},(_,i)=>({type:'cc',number:i%2?7:11,value:95+i%32,beat:i*1.25,midiOrder:[i*1.25,8]}))}));
  const before=revision(p);
  assert.equal(X.large(p),true);
  for(const [type,mix,quick] of [['1',false,true],['0',false,false],['1',true,false],['zip',true,false]]){
    const dispatch=worker(),config=opts(type,{mix,quick});
    const [{review,error}]=await dispatch({midi:X.pack(p,config,before),lang:'en'});
    assert.equal(error,undefined);assert.equal(review.allowed,true);assert.equal(review.rows.length,p.tracks.length);
    assert.ok(review.rows.every(row=>!row.t.notes&&!row.t.events));
    assert.equal(!!review.volume,mix);
    const labels=review.sources?.map(({index})=>p.tracks[index].name);
    const results=await dispatch({midiWrite:true,labels});
    const result=results.pop();
    assert.equal(result.error,undefined);
    if(type==='zip'){
      assert.deepEqual(results.map(item=>item.part),[1,2,3,4]);
      assert.deepEqual(await bytes(result.blob),await bytes(oldZip(R.exportParts(p,{mix}))));
    }else assert.deepEqual(await bytes(result.blob),M.write(quick?p:M.exchange(p,{mix}).project,+type));
    assert.deepEqual(revision(p),before);
  }
});

test('Current, selected parts, notes and clip projections retain source identity, including an equal-onset twin',async()=>{
  const p=P.create(),a=note(1,2),b={...a,release:85};
  const t=P.track('0:0',1,{name:'Keys',channel:3,notes:[a,b,note(3,4,60)]});
  p.range={start:1,end:3};
  p.tracks=[P.track('0:0',0,{channel:3,events:[{beat:.5,type:'bend',value:1222},
    {beat:1,type:'cc',number:11,value:99,midiOrder:[1,1]}]}),t,P.track('0:32',2,{channel:6,notes:[note(1,2,36)]})];
  const before=revision(p);
  for(const scope of [{mode:'current',current:t},{mode:'tracks',tracks:[t,p.tracks[2]]},
    {mode:'notes',notes:new Set([b])},{mode:'clips',clips:[{t,notes:[b],name:'A',start:.5,end:2.5}]},
    {mode:'loop'},{mode:'time',start:1,end:2},{mode:'heard'}]){
    const config=opts('1',{...scope,accept:true});
    const job=round(p,config);
    const expected=M.write(M.exchange(R.scope(p,scope.mode,scope),{audible:scope.mode==='heard'}).project,1);
    const out=await bytes(job.write());
    assert.deepEqual(out,expected,scope.mode);
    if(['notes','clips'].includes(scope.mode)){
      const q=M.read(out.buffer).project;
      assert.deepEqual(q.tracks.flatMap(t=>t.notes.map(n=>n.release)),[85]);
      assert.equal(P.events.compile(q,false).lanes.get(q.tracks[0]).at(.5).bend,1222);
    }
  }
  assert.deepEqual(revision(p),before);
});

test('Type 1 archive survives edited data, nested releases require approval, safe remapping uses projected identities',async()=>{
  const source=smf([[[0,255,3,1,65]],[[0,194,24],[0,178,11,111],[0,146,64,82],[100,130,64,21]],
    [[20,146,64,79],[50,226,3,65],[60,146,64,0]]]);
  const p=M.read(source).project;
  p.tracks[1].notes[0].velocity=91;
  const view=round(p,opts());
  assert.deepEqual(await bytes(view.write()),M.write(M.exchange(p).project,1));
  assert.deepEqual(M.original(p),new Uint8Array(source));
  const unsafe=round(p,opts('0'));
  assert.equal(unsafe.view.allowed,false);
  assert.throws(()=>unsafe.write());
  const dispatch=worker(),[{review}]=await dispatch({midi:X.pack(p,opts('0'),revision(p)),lang:'zh'});
  assert.equal(review.allowed,false);
  assert.ok((await dispatch({midiWrite:true,accept:true}))[0].error);
  const isolated=round(p,opts('0',{isolate:true}));
  assert.ok(isolated.view.allowed&&isolated.view.conflict.routes.length===1);
  const plan=M.exchange(p);
  assert.deepEqual(await bytes(isolated.write()),M.write(M.isolate(plan,M.overlaps(plan)).project,0));
  const accepted=round(p,opts('0',{accept:true}));
  assert.deepEqual(await bytes(accepted.write()),M.write(plan.project,0));
});

test('Port collapse and source layout remain explicit, format 2 preserves independent sequences',async()=>{
  const p=P.create();
  p.tracks=[0,1].map(i=>P.track('0:0',i,{midiPort:i,name:'Tone '+i,channel:2,notes:[note(0,1,57+i)]}));
  const split=round(p,opts('0'));
  assert.equal(split.view.allowed,false);
  assert.equal(split.view.portInfo.canJoin,true);
  assert.throws(()=>split.write());
  const joined=round(p,opts('0',{join:true}));
  assert.deepEqual(await bytes(joined.write()),M.write(M.ports.collapse(M.exchange(p)).project,0));
  const raw=smf([[[0,144,60,88],[24,128,60,12]],[[0,144,66,93],[96,128,66,6]]],{format:2});
  const sequence=M.read(raw).project;
  for(const mode of ['all','tracks','notes','clips'])
    assert.deepEqual(await bytes(round(sequence,opts('2',{mode})).write()),new Uint8Array(raw));
});

test('Built-in projects retain immediate downloads',()=>{
  for(const row of JSON.parse(read('songs/index.json'))){
    const p=P.parse(JSON.parse(read('songs/'+row.file)));
    assert.equal(X.large(p),false,row.file);
  }
});

test('When supported, type 1 keeps the same ordering notice in both contexts', {skip:!M.supportsOrderNotice},async()=>{
  const source=smf([[],[[96,192,3],[128,255,5,1,88]],[[96,144,60,93],[192,128,60,0]]],{ppq:96,format:1});
  const p=M.read(source).project;
  p.tracks[1].patch='0:0';
  p.tracks[0].events[0].midiOrder=[1,2];p.tracks[1].notes[0].onOrder=[1,1];
  const expected=X.prepare(p,opts());
  const out=await bytes(expected.write());
  assert.match(expected.notice,/1 条轨道/);
  const dispatch=worker();
  await dispatch({midi:X.pack(p,opts(),revision(p)),lang:'en'});
  const [{blob,notice}]=await dispatch({midiWrite:true});
  assert.match(notice,/1 track has no channel messages/);
  assert.deepEqual(await bytes(blob),out);
});
