'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const R=require('../js/midi-region'),X=require('../js/smf-extra'),L=require('../js/lyrics');
const Session=require('../js/session'),Out=require('../js/midi-export');
const meta=(tick,type,text)=>[tick,255,type,Buffer.byteLength(text),...Buffer.from(text)];
const kar=(tick,text)=>meta(tick,1,text),ly=(tick,text)=>meta(tick,5,text);
const header=kar(0,'@KMIDI KARAOKE FILE'),language=kar(0,'@L00'),title=kar(0,'@T!');
const notes=[[0,144,60,75],[192,128,60,20]],other=[[0,145,62,75],[192,129,62,20]];
const src=(...tracks)=>smf(tracks,{ppq:96});
const read=data=>M.read(data,'Probe').project;
const round=p=>P.parse(JSON.parse(P.json(p)));
const write=(p,f=1,o={})=>M.write(M.exchange(p,o).project,f);
const reopen=(p,f=1,o={})=>read(write(p,f,o).buffer);
const words=p=>L.get(p).map(e=>[e.beat,e.type,L.decode(e)]);
const text=p=>L.get(p).map(L.decode);
const wire=bytes=>scan(bytes).filter(e=>e.tick===96&&[1,5,undefined].includes(e.meta))
  .map(e=>[e.meta??e.status,...e.data]);
const row=e=>e[1]===255?[e[2],...e.slice(4)]:e.slice(1);
const prepare=(p,options)=>Out.prepare(p,{type:'1',mode:'all',...options});

test('KAR · remove any tied word without changing the surviving FF 01 / 05 or CC order',()=>{
  for(let mask=0;mask<8;mask++){
    const tied=[0,1,2].flatMap(i=>[
      (mask&(1<<i)?kar:ly)(96,String.fromCharCode(65+i)),[96,176,11+i,40+i]
    ]);
    const input=src([header],[language,notes[0],...tied,notes[1]]);
    const p=round(read(input));
    assert.deepEqual(M.write(p,1),new Uint8Array(input));
    for(let i=0;i<3;i++){
      const q=round(p);
      L.remove(q,L.get(q)[i]);
      const saved=round(q);
      assert.deepEqual(M.original(saved),new Uint8Array(input));
      for(const format of [0,1]){
        const data=write(saved,format);
        assert.deepEqual(wire(data),tied.filter((_,j)=>j!==i*2).map(row));
        assert.deepEqual(words(read(data.buffer)),words(saved));
      }
    }
  }
});

test('KAR · undo, redo and LF/CR conversion keep distinct syllables beside the original CCs',()=>{
  const tied=[kar(96,'/A'),[96,176,11,40],ly(96,'B'),[96,176,7,89],kar(96,'\\C')];
  const input=src([header],[language,notes[0],...tied,notes[1]]);
  const s=new Session({silence(){}},()=>{},()=>{},read(input));
  L.remove(s.p,L.get(s.p)[0]);s.commit();s.history();
  assert.deepEqual(M.write(s.p,1),new Uint8Array(input));
  s.history(true);assert.deepEqual(text(reopen(s.p)),['B','\\C']);
  s.history();L.convert(s.p);s.commit();
  for(const format of [0,1]){
    const data=write(round(s.p),format);
    assert.deepEqual(wire(data),[[5,13],[5,65],[176,11,40],[5,66],[176,7,89],[5,10],[5,67]]);
    assert.deepEqual(words(read(data.buffer)),words(s.p));
  }
  s.history();assert.deepEqual(M.write(s.p,1),new Uint8Array(input));
  s.history(true);assert.deepEqual(M.original(s.p),new Uint8Array(input));
});

test('KAR · edited and converted legacy bytes follow the original port and changing FF 20',()=>{
  const input=src([header],[[0,255,33,1,7],language,
    [96,255,32,1,3],[96,255,1,3,47,0xbb,0xaa],[96,179,11,50],
    [96,255,32,1,1],ly(96,'B'),[96,177,7,55],[96,255,32,1,3],kar(96,'C'),
    [120,147,60,75],[160,131,60,75]]);
  const p=round(read(input));
  assert.deepEqual(M.write(p,1),new Uint8Array(input));
  const routes=p=>L.get(p).map(e=>[e.midiPort,e.midiPrefix,...e.data]);
  L.edit(p,L.get(p)[1],1,'!');
  assert.deepEqual(routes(reopen(round(p))),[[7,3,47,187,170],[7,1,33],[7,3,67]]);
  L.convert(p);
  assert.deepEqual(routes(reopen(round(p))),[[7,3,13],[7,3,187,170],[7,1,33],[7,3,67]]);
  assert.deepEqual(M.original(round(p)),new Uint8Array(input));
});

test('KAR · text-only source and declarations survive an excerpt, track selection and fresh parts',async()=>{
  const input=src([header,kar(0,'!')],[language,title,kar(96,'/A'),ly(120,'B')],notes);
  const p=read(input);
  for(const options of [
    {mode:'time',start:.5,end:1.5},{mode:'current',current:p.tracks[0]},{parts:true},{mode:'heard'}
  ]){
    const job=prepare(p,options);
    assert.equal(job.view.allowed,true);
    const data=await job.write().arrayBuffer(),q=read(data);
    const shift=options.start||0;
    assert.deepEqual(words(q),[[1-shift,1,'/A'],[1.25-shift,5,'B']]);
    const source=L.get(q)[0].source;
    assert.ok(source>0);
    assert.notEqual(source,q.tracks[0].midiSource);
    assert.deepEqual(q.meta.filter(e=>e.source===source&&e.beat===0&&e.type===1).map(L.decode),['@L00','@T!']);
    assert.equal(q.meta.filter(e=>e.type===1&&L.decode(e)==='@KMIDI KARAOKE FILE').length,1);
  }
  assert.deepEqual(M.original(round(p)),new Uint8Array(input));
});

test('FF 05 · a text-only track has no selectable owner, hidden performance lyrics remain hidden',()=>{
  const p=read(src([], [ly(96,'A')],[notes[0],ly(96,'B'),notes[1]],other));
  const t=p.tracks.find(t=>t.channel===1);
  const cut=R.cut(p,{start:.5,end:1.5,tracks:[t]});
  assert.deepEqual(words(reopen(cut)),[[.5,5,'A']]);
  assert.deepEqual(text(reopen(R.pick(p,[t]))),['A']);
  p.tracks.find(t=>t.channel===0).mute=true;
  assert.deepEqual(text(reopen(p,1,{audible:true})),['A']);
});

test('KAR · mute track zero before or after conversion, leave global conductor lyrics intact',()=>{
  const input=src([header,language,title,...notes.slice(0,1),kar(96,'/A'),notes[1]],other);
  const p=round(read(input));
  assert.equal(L.get(p)[0].source,0);
  p.tracks.find(t=>t.midiSource===0).mute=true;
  for(const converted of [false,true]){
    if(converted)L.convert(p);
    assert.deepEqual(text(reopen(round(p),1,{audible:true})),[]);
    assert.deepEqual(text(reopen(R.pick(p,[p.tracks.find(t=>!t.mute)]))),[]);
    const tags=scan(write(p,1,{audible:true})).filter(e=>e.meta===1).map(e=>Buffer.from(e.data).toString());
    assert.deepEqual(tags,['@KMIDI KARAOKE FILE']);
    assert.deepEqual(M.original(round(p)),new Uint8Array(input));
  }
  const conductor=read(src([header,language,kar(96,'/A')],notes,other));
  assert.equal(L.get(conductor)[0].source,undefined);
  conductor.tracks[0].mute=true;
  assert.deepEqual(text(reopen(conductor,1,{audible:true})),['/A']);
});

test('KAR · extension-only file gets first-track routing in DocumentIO before the payload crosses back',async()=>{
  let reply;
  const input=src([language,notes[0],kar(96,'/A'),notes[1]],other);
  const env={MusicXML:{},Project:P,Midi:M,SmfExtra:X,self:{},
    fetch(){assert.fail('No external reads');},postMessage(m){reply=m;}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/document-io.js'),'utf8'),env);
  const file=new File([input],'Probe.kar');
  await env.self.onmessage({data:{file,ext:'kar',title:'Probe',lang:'en'}});
  assert.equal(reply.error,undefined);
  const p=round(JSON.parse(reply.result).project);
  assert.equal(L.get(p)[0].source,0);
  assert.deepEqual(M.original(p),new Uint8Array(input));
  p.tracks[0].mute=true;
  assert.equal(scan(write(p,1,{audible:true})).some(e=>e.meta===1),false);
});

test('KAR · warn only when merging into format 0 would change lyric membership, allow explicit merge',async()=>{
  const input=src([header,kar(0,'!')],[language,kar(96,'/A'),ly(120,'B')],notes);
  const p=read(input);
  assert.equal(M.karConflict(p),true);
  const blocked=prepare(p,{type:'0'});
  assert.equal(blocked.view.kar,true);
  assert.equal(blocked.view.allowed,false);
  const merge=prepare(p,{type:'0',accept:true});
  assert.equal(merge.view.allowed,true);
  assert.deepEqual(text(read(await merge.write().arrayBuffer())),['!','/A','B']);
  assert.equal(prepare(p,{type:'1'}).view.kar,false);
  assert.equal(prepare(p,{type:'0',mode:'time',start:.5,end:1.5}).view.kar,false);
  for(const source of [
    src([header],[language,kar(96,'/A')],notes),
    src([kar(0,'!')],[language,kar(96,'/A')],notes),
    src([header,language,kar(96,'/A')],notes)
  ]){
    const view=prepare(read(source),{type:'0'}).view;
    assert.equal(view.kar,false);
    assert.equal(view.allowed,true);
  }
});

test('KAR · extension-only .mid warning is advisory for quick and worker exports, no synthetic tag',async()=>{
  const input=src([],[language,kar(96,'/A')],notes);
  const p=read(input);p.midiFile.container='kar';
  const env={MusicXML:{},MidiExport:Out,self:{},postMessage(m){env.reply=m;}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/document-io.js'),'utf8'),env);
  const {midiFile,...score}=p,revision={data:JSON.stringify(score),midiFile};
  for(const type of ['0','1']){
    const options={mode:'all',quick:true,type};
    const job=prepare(p,options);
    assert.equal(job.view.karNote,'extension');
    assert.equal(job.view.kar,false);
    assert.equal(job.view.allowed,true);
    await env.self.onmessage({data:{midi:structuredClone(Out.pack(p,options,revision))}});
    assert.equal(env.reply.review.karNote,'extension');
    assert.equal(env.reply.review.allowed,true);
    await env.self.onmessage({data:{midiWrite:true}});
    const data=await env.reply.blob.arrayBuffer();
    assert.deepEqual(data,await job.write().arrayBuffer());
    const raw=scan(new Uint8Array(data)).filter(e=>e.meta===1);
    assert.deepEqual(raw.map(e=>e.data),[language.slice(4),[47,65]]);
    assert.deepEqual(text(read(data)),[]);
  }
  assert.equal(prepare(p,{type:'zip'}).view.karNote,'extension');
  assert.deepEqual(M.original(p),new Uint8Array(input));
  L.convert(p);
  assert.equal(prepare(p,{}).view.karNote,'');
  assert.deepEqual(text(reopen(p)),['\r','A']);
  assert.deepEqual(M.original(p),new Uint8Array(input));
});

test('KAR · an excerpt missing its only slash warns once without changing payload bytes',async()=>{
  const p=read(src([header],[kar(24,'/A'),kar(96,'B')],notes));
  const options={mode:'time',start:.5,end:1.5};
  for(const type of ['0','1']){
    const job=prepare(p,{...options,type});
    assert.equal(job.view.karNote,'context');
    assert.equal(job.view.kar,false);
    assert.equal(job.view.allowed,true);
    const bytes=new Uint8Array(await job.write().arrayBuffer());
    assert.deepEqual(scan(bytes).filter(e=>e.meta===1).map(e=>e.data),[header.slice(4),[66]]);
    assert.deepEqual(text(read(bytes.buffer)),[]);
  }
  assert.equal(prepare(p,{...options,start:0}).view.karNote,'');
  assert.equal(prepare(p,{...options,start:1.25}).view.karNote,'');
  L.convert(p);
  const job=prepare(p,options);
  assert.equal(job.view.karNote,'');
  assert.deepEqual(text(read(await job.write().arrayBuffer())),['B']);
});

test('KAR · a declaration on an omitted instrument follows the remaining lyrics without its private title',async()=>{
  const p=read(src([],[header,title,...notes],[language,kar(96,'/A')],other));
  p.tracks[0].mute=true;
  for(const options of [{mode:'heard'},{mode:'current',current:p.tracks[1]},
    {mode:'time',start:.5,end:1.5,tracks:[p.tracks[1]]}]){
    const job=prepare(p,options);
    assert.equal(job.view.karNote,'');
    const data=await job.write().arrayBuffer();
    assert.deepEqual(text(read(data)),['/A']);
    const raw=scan(new Uint8Array(data)).filter(e=>e.meta===1);
    assert.deepEqual(raw.map(e=>e.data),[header.slice(4),language.slice(4),[47,65]]);
  }
});

test('KAR · a single source stays in lyric order across FF 20 after slicing or adding an unranked CC',()=>{
  const p=read(src([header],[[0,255,33,1,7],language,
    [96,255,32,1,3],kar(96,'/A'),[96,179,11,50],
    [96,255,32,1,1],kar(96,'B'),[96,177,7,55],
    [96,255,32,1,3],ly(96,'C'),[120,147,60,75],[160,131,60,75]]));
  const route=q=>L.get(q).map(e=>[L.decode(e),e.midiPort,e.midiPrefix]);
  const edited=round(p);
  edited.tracks[0].events.push({type:'cc',beat:1,number:1,value:60});
  for(const q of [reopen(edited),reopen(R.pick(p,p.tracks)),reopen(R.cut(p,{start:.5,end:1.5})),
    reopen(p,1,{audible:true})]){
    assert.deepEqual(route(q),[['/A',7,3],['B',7,1],['C',7,3]]);
  }
});
