'use strict';
// Real file encoders, deterministic small PCM fixtures and a seekable memory
// sink. Only the catalogue planner sees long projects. It allocates no PCM.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const Edits=require('../js/edits'),AudioFile=require('../js/audio-file'),Session=require('../js/session'),Book=require('../js/songbook');
const load=name=>fs.readFileSync(path.join(__dirname,'..',name));
const MiB=1024*1024;
const font={id:'builtin',index:new Map([['0:0',{}]]),match:()=>[{}]};
function pcm(frames,rate,channels=2){
  assert(frames<2*rate,'No large audio allocation in tests');
  const data=Array.from({length:channels},(_,channel)=>{
    const lane=new Float32Array(frames);
    for(let i=0;i<frames;i++)lane[i]=i===0?1.15:(i%127-63)/100*(channel?.4:1);
    return lane;
  });
  return {length:frames,numberOfChannels:channels,sampleRate:rate,getChannelData:i=>data[i]};
}
function harness(){
  const calls=[],contexts=[];
  const Bounce=vm.runInNewContext(load('js/bounce.js')+'\nBounce',{
    Project:P,AudioFile,Edits,performance,trackName:t=>t.name,
    OfflineAudioContext:class{
      constructor(channels,frames,rate){this.channels=channels;this.frames=frames;this.rate=rate;contexts.push(this);}
      async startRendering(){return pcm(this.frames,this.rate,this.channels);}
    },
    Sampler:class{
      start(){}
      bindGroups(){}
      bankFor(){return font;}
      play(...args){calls.push(args);}
    }
  });
  return {Bounce,calls,contexts};
}
function session(p){
  const audio={font,builtin:font,banks:new Map([[font.id,font]]),fx:{volume:.7},silence(){}};
  return new Session(audio,()=>{},()=>{},p);
}
const note=(startTime,endTime,midiNote=60)=>({midiNote,startTime,endTime,velocity:93});
const cc=(beat,number,value)=>({type:'cc',beat,number,value});
function short(){
  const p=P.create();p.title='样本 / QA';p.bpm=120;p.tempos=[{beat:.5,bpm:60}];
  p.range={start:.375,end:1.5};
  p.tracks=[
    P.track('0:0',0,{name:'延音',notes:[note(0,.25)],events:[cc(.125,64,127),cc(1.25,64,0)]}),
    P.track('0:0',1,{name:'静音',mute:true,notes:[note(0,1.5)]}),
    P.track('0:0',2,{name:'Later',notes:[note(.75,1.6,64)]}),
    P.track('0:0',3,{name:'隐藏',visible:false,notes:[note(0,1.5)]}),
    P.track('0:0',4,{name:'零音量',level:0,notes:[note(0,1.5)]})];
  return session(p);
}
function target(options={}){
  const state={length:0,pointer:0,aborts:0,closes:0,active:0,writes:0,seeks:0,maxBlock:0};
  const chunks=[];
  const sink={
    async write(data){
      assert.equal(state.active,0,'Concurrent writes');state.active++;
      await Promise.resolve();
      assert(data.byteLength<=65536*8&&state.pointer+data.byteLength<8*MiB,'Oversized test write');
      state.maxBlock=Math.max(state.maxBlock,data.byteLength);
      state.writes++;
      if(options.failAt===state.writes)throw new DOMException('Full','QuotaExceededError');
      if(options.stopAt===state.writes)options.controller.abort();
      chunks.push([state.pointer,Buffer.from(data)]);
      state.pointer+=data.byteLength;
      state.length=Math.max(state.length,state.pointer);state.active--;
    },
    async seek(position){
      assert(position>=0&&position<=state.length);state.seeks++;
      if(options.stopAfterSeek===state.seeks)options.controller.abort();
      if(options.seekError)throw Error('seek failed');
      state.pointer=position;
    },
    async close(){state.closes++;if(options.closeError)throw Error('Cannot commit');},
    async abort(){state.aborts++;}
  };
  const handle={name:'picked.zip',async createWritable(opts){
    assert.equal(opts.mode,'exclusive');
    if(options.deny)throw new DOMException('Denied','NotAllowedError');
    if(options.lateCancel)options.controller.abort();
    return sink;
  }};
  function output(){
    const result=Buffer.alloc(state.length);
    for(const [at,chunk] of chunks)chunk.copy(result,at);
    return result;
  }
  return {state,sink,handle,output};
}
const raw=async blob=>Buffer.from(await blob.arrayBuffer());
function inspect(bytes,names){
  let position=0;
  const entries=[];
  for(const name of names){
    const at=position;
    assert.equal(bytes.readUInt32LE(at),0x04034b50);
    assert.equal(bytes.readUInt16LE(at+6),0x800);
    const size=bytes.readUInt32LE(at+18),n=bytes.readUInt16LE(at+26),start=at+30+n;
    assert.equal(bytes.readUInt32LE(at+22),size);
    assert.equal(bytes.toString('utf8',at+30,start),name);
    const wav=bytes.subarray(start,start+size),crc=AudioFile.checksum(wav);
    assert.equal(bytes.readUInt32LE(at+14),crc);
    assert.equal(wav.toString('ascii',0,4),'RIFF');
    assert.equal(wav.readUInt32LE(4)+8,wav.length);
    entries.push({at,size,n,crc});position=start+size;
  }
  const directory=position;
  for(const {at,size,n,crc} of entries){
    assert.equal(bytes.readUInt32LE(position),0x02014b50);
    assert.equal(bytes.readUInt32LE(position+16),crc);
    assert.equal(bytes.readUInt32LE(position+20),size);
    assert.equal(bytes.readUInt32LE(position+42),at);
    position+=46+n;
  }
  assert.equal(bytes.readUInt32LE(position),0x06054b50);
  assert.equal(bytes.readUInt32LE(position+16),directory);
  assert.equal(bytes.readUInt32LE(position+12),position-directory);
  assert.equal(bytes.readUInt16LE(position+10),names.length);
  assert.equal(position+22,bytes.length);
}

for(const bits of [16,24,32])for(const mono of [false,true])test(bits+'-bit '+(mono?'mono':'stereo')+' · streamed WAV and ZIP match downloads, including nonzero crop and normalization',async()=>{
  const {Bounce,calls}=harness(),s=short(),before=s.snapshot().data;
  for(const mode of ['mix','stems']){
    const p=Bounce.plan(s,{mode,scope:'range',mono,bits,tail:.125,normalize:true,rate:44100,fx:false});
    assert.equal(p.crop,8269);assert.equal(p.frames,60638);assert.equal(p.output,52369);
    assert.equal(p.jobs.length,mode==='stems'?2:1);
    const sink=target(),progress=[];
    const streamed=await Bounce.save(p,sink.handle,value=>progress.push(value)),blob=await Bounce.run(p);
    const bytes=sink.output();
    assert.equal(bytes.length,p.estimate);assert.equal(streamed.size,p.estimate);
    assert.equal(streamed.skipped,0);assert.equal(streamed.name,'picked.zip');
    assert.ok(bytes.equals(await raw(blob.blob)));
    const compact=await Bounce.run({...p,compact:true});
    assert.ok(bytes.equals(await raw(compact.blob)),'Immutable Blob chunks changed bytes');
    assert.equal(sink.state.closes,1);assert(!sink.state.aborts);
    assert(progress.every((v,i)=>i===0||v>=progress[i-1]));assert.equal(progress.at(-1),1);
    if(mode==='stems'){
      inspect(bytes,['01 延音.wav','03 Later.wav']);assert.equal(sink.state.seeks,4);
    }else{
      assert.equal(bytes.readUInt16LE(34),bits);assert.equal(bytes.readUInt16LE(22),mono?1:2);
      assert.equal(bytes.readUInt32LE(bits===32?52:40),p.output*(mono?1:2)*bits/8);
      if(mono&&bits===24)assert.equal(bytes.at(-1),0);
    }
  }
  assert(calls.some(([t,,,,length])=>t.name==='延音'&&length===1));
  const lead=128*Math.ceil(.258*44100/128)/44100;
  assert(calls.some(([t,,,at,length])=>t.name==='Later'&&at===.5+lead&&length===.75));
  assert.equal(s.snapshot().data,before);
});

test('A single write is at most one block and streamed normalization scans the complete crop before emission',async()=>{
  const buffer=pcm(83001,48000),sink=target();
  const opts={start:2,bits:32,normalize:true};
  const encoded=await AudioFile.wav(buffer,opts,undefined,undefined,d=>sink.sink.write(d));
  assert.equal(sink.state.maxBlock,65536*8);assert.equal(sink.state.writes,3);
  const bytes=sink.output();
  assert.equal(sink.state.length,encoded.size);assert.equal(encoded.crc,AudioFile.checksum(bytes));
  assert.ok(bytes.equals(await raw((await AudioFile.wav(buffer,opts)).blob)));
  let peak=0;for(let i=56;i<bytes.length;i+=4)peak=Math.max(peak,Math.abs(bytes.readFloatLE(i)));
  assert(Math.abs(peak-.98)<1e-6);
});

test('Abort, write errors and permission changes never commit a partial ZIP or mutate the project',async()=>{
  const {Bounce}=harness(),s=short(),before=s.snapshot().data;
  const p=Bounce.plan(s,{mode:'stems',tail:0});
  for(const options of [{stopAt:1},{stopAt:3},{stopAfterSeek:1},{failAt:2},{seekError:true},{lateCancel:true},{closeError:true},{deny:true}]){
    const controller=new AbortController(),sink=target({...options,controller});
    const failure=options.stopAt||options.lateCancel||options.stopAfterSeek?{name:'AbortError'}:options.failAt?{name:'QuotaExceededError'}:
      options.deny?{name:'NotAllowedError'}:options.seekError?/seek/:/commit/;
    await assert.rejects(Bounce.save(p,sink.handle,()=>{},controller.signal),failure);
    assert.equal(sink.state.aborts,options.deny?0:1);
    if(options.stopAfterSeek)assert.equal(sink.state.writes,3,'No CRC write after cancellation');
    assert.equal(sink.state.closes,options.closeError?1:0);
    assert.equal(s.snapshot().data,before);
  }
  const next=target();
  await Bounce.save(p,next.handle);assert.equal(next.state.closes,1);
  const canceled=target();
  await assert.rejects(Bounce.save(p,canceled.handle,undefined,AbortSignal.abort()),{name:'AbortError'});
  assert.equal(canceled.state.writes+canceled.state.closes+canceled.state.aborts,0);
});

test('The memory fallback exports independently readable ZIPs with identical WAV contents and original track numbers',async()=>{
  const {Bounce}=harness(),s=short(),before=s.snapshot().data;
  const all=Bounce.plan(s,{mode:'stems',bits:32,tail:.125,rate:96000});
  const baseline=await Bounce.run(all);
  const budget=all.frames*8+2*all.wavSize+512;
  const route=Bounce.layout(all.jobs,all.frames,all.wavSize,true,budget);
  const limited={...all,...route};
  assert(!limited.download);assert.equal(limited.batches.length,2);
  await assert.rejects(Bounce.run(limited),/分包/);
  assert.throws(()=>Bounce.part(limited,2),/分包/);
  for(let i=0;i<limited.batches.length;i++){
    const part=Bounce.part(limited,i),out=await Bounce.run(part);
    assert(part.memory<=budget);assert.equal(out.blob.size,part.estimate);
    assert.equal(part.output,all.output);assert.equal(part.frames,all.frames);
    assert(out.name.endsWith('0'+(i+1)+'-02.zip'));
    assert((await raw(out.files[0].blob)).equals(await raw(baseline.files[i].blob)));
    inspect(await raw(out.blob),[baseline.files[i].name]);
  }
  assert.equal(s.snapshot().data,before);
});

test('Preflight all available catalogue projects at 44.1 kHz / 24-bit without allocating audio',async()=>{
  const {Bounce,contexts}=harness(),manifest=Book.manifest(JSON.parse(load('songs/index.json')));
  const library=Book.shelf(async file=>/\.json$/i.test(file)?JSON.parse(load('songs/'+file)):new Uint8Array(load('songs/'+file)).buffer);
  let split=0;
  for(const row of manifest.rows){
    const {project}=await library.copy(row);
    const s=session(project),before=s.snapshot().data;
    const mix=Bounce.plan(s,{}),stems=Bounce.plan(s,{mode:'stems'});
    assert(mix.download,row.id);
    assert.equal(mix.output,stems.output);assert.equal(mix.rate,44100);assert.equal(mix.bits,24);
    assert.equal(stems.streamBytes,(stems.frames+stems.lead)*8+MiB+8*(1+Math.ceil((stems.frames+stems.lead)/128)));
    assert(stems.streamBytes<512*MiB&&!stems.zipOverflow,row.id);
    assert.equal(stems.estimate,AudioFile.zipSize(stems.files));
    if(!stems.download){
      split++;
      assert(stems.batches.length>1,row.id);
      let next=0;
      for(const [i,g] of stems.batches.entries()){
        const part=Bounce.part(stems,i);
        assert.equal(g.start,next);next=g.end;
        assert(part.memory<=512*MiB);assert.equal(part.estimate,AudioFile.zipSize(part.files));
        assert.equal(part.output,mix.output);
      }
      assert.equal(next,stems.jobs.length);
    }
    assert.equal(s.snapshot().data,before);
  }
  assert(manifest.rows.length>0&&split>0);assert.equal(contexts.length,0);
});

test('ZIP32 checks precede output and an oversized collection still offers per-part downloads',async()=>{
  const {Bounce,contexts}=harness(),s=short();
  const jobs=Array.from({length:128},(_,i)=>({name:'轨 '+(i+1)}));
  const size=50*MiB,plan=Bounce.layout(jobs,8*MiB,size,true);
  assert(plan.estimate>0xffffffff&&plan.zipOverflow&&!plan.download);
  assert(plan.batches.length>1);
  let opened=0;
  await assert.rejects(Bounce.save({...plan,jobs,mode:'stems'},{createWritable(){opened++;}}),/4 GiB/);
  assert.equal(opened,0);
  const sink=target();
  await assert.rejects(AudioFile.writeZip(sink.sink,[{name:'x',size:0xffffffff}],()=>{}),/过大/);
  assert.equal(sink.state.writes,0);
  await assert.rejects(AudioFile.writeZip(sink.sink,[{name:'bad.wav',size:3}],async()=>({crc:0,size:0})),/长度/);
  s.p.tracks[0].notes.push(note(2,100000));s.refresh();
  assert.throws(()=>Bounce.plan(s,{}),/512 MiB/);
  assert.equal(contexts.length,0);
});

test('A late A–B slice skips only silent leading quanta and retains the controller timeline and original sample positions',()=>{
  const {Bounce,contexts}=harness(),p=P.create();
  p.bpm=120;p.tempos=[{beat:20,bpm:80}];p.range={start:4096.003,end:4097.234};
  p.tracks[0].events=[cc(2000,11,83),cc(4095,64,127),cc(4097,64,0)];
  p.tracks[0].notes=[note(4094,4095.25),note(4096.1,4097.5)];
  const s=session(p),c=s.timing,before=s.snapshot().data;
  assert.throws(()=>Bounce.plan(s,{}),/512 MiB/);
  const q=Bounce.plan(s,{scope:'range',fx:false,tail:.1});
  const skip=Math.round(q.offset*q.rate);
  assert(q.offset>0&&q.frames<200000);assert.equal(skip%128,0);
  assert.equal(q.crop+skip,Math.round(c.seconds(p.range.start)*q.rate));
  assert.equal(q.frames+skip,Math.ceil((c.seconds(p.range.end)+.1)*q.rate-1e-7));
  assert(q.offset<=c.seconds(4094));
  assert.equal(q.automation.lanes.get(p.tracks[0]).at(4095).cc[11],83);
  assert.equal(p.tracks[0].notes[0].endTime,4097);
  assert.equal(s.snapshot().data,before);assert.equal(contexts.length,0);
});

test('Selection, solo, zero-level, hidden and cut tracks do not leak into the export jobs',()=>{
  const {Bounce}=harness(),s=short(),p=s.p;
  s.selected=new Set([p.tracks[2].notes[0]]);
  const selected=Bounce.plan(s,{scope:'selection',mode:'stems',tail:0});
  assert.equal(selected.jobs.length,1);assert.equal(selected.crop,22050%128);
  assert.equal(selected.offset,(22050-selected.crop)/44100);
  assert.equal(selected.jobs[0].name,'03 Later');
  p.tracks[0].solo=true;s.refresh();
  assert.equal(Bounce.plan(s,{mode:'stems'}).jobs.length,1);
  p.tracks[0].solo=false;
  const t=P.track('0:0',5,{name:'Cut',notes:[note(0,1.5)],events:[cc(.125,120,0)]});
  p.tracks.push(t);s.refresh();
  assert.equal(Bounce.plan(s,{scope:'range',mode:'stems'}).jobs.length,2);
});

test('A twelve-minute MIDI retains full resolution for browser-only mix and individual stems, no PCM created',()=>{
  const {Bounce,contexts}=harness(),p=P.create();p.bpm=120;
  p.tracks=Array.from({length:12},(_,i)=>P.track('0:0',i,{name:'A'+i,notes:[note(0,1432.26)]}));
  const s=session(p),mix=Bounce.plan(s,{}),stems=Bounce.plan(s,{mode:'stems'});
  assert.equal(mix.output,Math.ceil(718.13*44100-1e-7));
  assert(mix.compact&&mix.download&&mix.memory<=512*MiB);
  assert(!stems.download&&stems.compact&&stems.batches.length===12);
  assert(stems.estimate>2*1024*MiB&&!stems.zipOverflow);
  assert(stems.frames*8+2*stems.wavSize>512*MiB);
  for(const [i] of stems.batches.entries()){
    const q=Bounce.part(stems,i);
    assert.equal(q.bits,24);assert.equal(q.rate,44100);
    assert(q.memory<=512*MiB&&q.compact&&q.download);
    assert.equal(q.jobs.length,1);assert.equal(q.jobs[0].rows[0].t,p.tracks[i]);
  }
  assert.equal(contexts.length,0);
});
test('Dense multitrack preflight sorts each stem by onset and keeps original indexing without allocating PCM',()=>{
  const {Bounce,contexts}=harness(),p=P.create();p.bpm=120;
  p.tracks=Array.from({length:128},(_,i)=>P.track('0:0',i%16,{name:'Stem '+i,
    notes:Array.from({length:320},(_,j)=>note(319-j,319.25-j))}));
  p.tracks[2].mute=true;
  const s=session(p),before=s.snapshot().data,z=Bounce.plan(s,{mode:'stems'});
  assert.equal(z.jobs.length,127);assert.equal(z.jobs[2].name,'04 Stem 3');
  for(const job of z.jobs){
    assert.equal(job.rows.length,320);
    assert(job.rows.every(({n,t},i)=>t===job.rows[0].t&&n.startTime===i));
  }
  assert(z.zipOverflow&&z.batches.length>1);
  assert.equal(s.snapshot().data,before);assert.equal(contexts.length,0);
});

for(const rate of [44100,48000,96000])test('Compressor warm-up · event positions, block phase, crop and memory at '+rate,async()=>{
  const {Bounce,calls,contexts}=harness(),s=short();
  for(const release of [.02,.18,.25,1]){
    s.audio.fx.release=release;
    const r=Bounce.plan(s,{scope:'range',rate,fx:true,tail:.125});
    const lead=128*Math.ceil((1.3*release+.05)*rate/128);
    assert.equal(r.lead,lead);assert.equal(r.frames-r.crop,r.output);
    assert.equal(r.streamBytes,(r.frames+lead)*8+MiB+8*(1+Math.ceil((r.frames+lead)/128)));
    assert.equal(r.estimate,44+6*r.output);
    const dry=Bounce.plan(s,{scope:'range',rate,fx:false,tail:.125});
    assert.equal(dry.lead,128*Math.ceil(.258*rate/128));
    assert.equal(dry.streamBytes,(dry.frames+dry.lead)*8+MiB);
    assert.equal(r.crop,dry.crop);assert.equal(r.frames,dry.frames);
    assert.equal(r.estimate,dry.estimate);
    assert.equal(r.output,dry.output);
    if(release===1)continue;
    calls.length=0;
    const {buffer}=await Bounce.render(r,r.jobs[0],()=>{});
    assert.equal(contexts.at(-1).frames,r.frames+lead);
    assert.equal(buffer.length,r.frames);assert.equal(buffer.getChannelData(0).length,r.frames);
    assert.equal(buffer.getChannelData(0).byteOffset,4*lead);
    assert.equal(buffer.duration,r.frames/rate);assert.equal(buffer.sampleRate,rate);
    assert.equal(calls[0][3],lead/rate);assert.equal(calls[0][4],1);
    assert.equal(calls[1][3],lead/rate+.5);assert.equal(calls[1][4],.75);
  }
});

test('Exporting selected notes keeps native pitch modulation on the same render blocks as the mix',()=>{
  const {Bounce}=harness();
  for(const rate of [44100,48000,96000])for(const seconds of [0,6.4,6.5,36.720104,44+127.9/rate,3272.37]){
    const p=P.create();p.bpm=120;
    p.tracks[0].notes=[note(seconds*2,seconds*2+.625)];
    const s=session(p);s.selected=new Set(p.tracks[0].notes);
    const q=Bounce.plan(s,{scope:'selection',rate,tail:.105});
    const skip=Math.round(q.offset*rate);
    assert.equal(skip%128,0);assert(q.offset<=seconds+1e-12);
    assert(q.crop>=0&&q.crop<=128);
    assert.equal(skip+q.crop,Math.round(seconds*rate));
    assert.equal(q.output,Math.ceil((.3125+.105)*rate-1e-7));
    assert.equal(q.output+q.crop,q.frames);
  }
});
