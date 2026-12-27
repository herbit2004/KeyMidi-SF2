'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi'),X=require('../js/smf-extra');
const Session=require('../js/session'),Sync=require('../js/sync-core');
const {smf,scan}=require('./smf-wire.cjs');
const text=s=>[...Buffer.from(s)];
const le=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
const chunk=(id,data)=>[...text(id),...le(data.length),...data,...(data.length&1?[0]:[])];
const form=(...chunks)=>Uint8Array.from(chunk('RIFF',[...text('RMID'),...chunks.flat()]));
const vendor=text('https://invalid.example/private-bank');
const wrap=mid=>form(chunk('JUNK',[11,22,33]),chunk('LIST',[...text('INFO'),...chunk('INAM',vendor)]),
  chunk('data',mid),chunk('RIFF',[...text('DLS '),...chunk('data',[0,144,99,88])]));
const body=(k=60)=>[[0,255,1,1,65],[0,192,4],[0,144,k,88],[48,128,k,17]];
const fixture=(format,ppq=96)=>new Uint8Array(smf(format?[body(),body(64)]:[body()],{format,ppq}));
const first=p=>p.tracks.find(t=>t.notes.length).notes[0];
const round=p=>P.parse(JSON.parse(P.json(p,'',{},0)));
const read=bytes=>M.read(bytes.buffer,'Probe');
for(const format of [0,1,2])for(const ppq of [96,0xe728]){
  test('RMID · standard file '+format+' · '+(ppq===96?'PPQ':'SMPTE')+' · byte-accurate wrapper and ordinary export after edit',()=>{
    const mid=fixture(format,ppq),file=wrap(mid),result=read(file);
    assert.equal(result.source?.format??result.format,format);assert.ok(result.warnings.includes(X.rmidNotice));
    let p=round(result.project);
    assert.equal(X.extension(p),'.rmi');assert.deepEqual(M.original(p),file);
    assert.deepEqual(M.write(p,format),mid);
    assert.equal(p.tracks.flatMap(t=>t.notes).length,format===1?2:1);
    assert.equal(p.tracks[0].patch,'0:4');
    assert.ok(p.meta.some(e=>e.type===1&&e.data[0]===65));
    if(format===2){
      first(p).velocity=89;
      p=round(M.selectSequence(p,1));assert.equal(first(p).midiNote,64);
      assert.equal(X.extension(p),'.rmi');assert.deepEqual(M.original(p),file);
    }
    first(p).velocity=103;
    const data=M.write(round(p),format),out=read(data).project;
    assert.equal(Buffer.from(data).toString('ascii',0,4),'MThd');
    assert.equal(Buffer.from(data).includes(Buffer.from(vendor)),false);
    if(format===2){
      assert.equal(first(out).velocity,89);
      assert.equal(first(M.selectSequence(out,1)).velocity,103);
      assert.equal(first(M.selectSequence(round(p),0)).velocity,89);
    }else{
      assert.equal(first(out).velocity,103);
      assert.equal(first(read(M.write(M.exchange(p).project,format)).project).velocity,103);
      assert.ok(scan(data).some(e=>e.meta===1&&e.data[0]===65));
    }
    assert.deepEqual(M.original(p),file);assert.equal(X.extension(out),'.mid');
  });
}
test('MPE plus ports · source reconciliation still reads the MThd at offset zero, never the RIFF header',()=>{
  const mid=new Uint8Array(smf([[[0,255,33,1,5],[0,176,101,0],[0,176,100,6],[0,176,6,2]],
    [[0,255,33,1,5],[0,225,0,65],[1,145,60,101],[12,209,91],[24,129,60,7]]]));
  const outer=wrap(mid),p=round(read(outer).project);
  const n=first(p);
  assert.ok(n.expression);assert.deepEqual(M.write(p,1),mid);
  n.velocity=73;
  const expected=scan(mid);
  expected.find(e=>e.status===145).data[1]=73;
  assert.deepEqual(scan(M.write(M.exchange(p).project,1)),expected);
  assert.deepEqual(M.original(p),outer);
});
test('Private metadata offsets are relative to the inner SMF · a 65,537-byte marker can move or be replaced',()=>{
  const opaque=Array(65537).fill(65);
  const mid=new Uint8Array(smf([[[0,255,6,132,128,1,...opaque],...body()]]));
  const outer=wrap(mid),p=round(read(outer).project);
  assert.deepEqual(M.write(p,0),mid);
  assert.ok(p.markers[0].midiTextAt>14);
  p.markers[0].beat=1.25;
  const marker=()=>scan(M.write(M.exchange(round(p)).project,0)).filter(e=>e.meta===6);
  const moved=marker();
  assert.equal(moved.length,1);assert.equal(moved[0].tick,120);assert.deepEqual(moved[0].data,opaque);
  p.markers[0].text='B';assert.deepEqual(marker()[0].data,[66]);
  assert.deepEqual(M.original(p),outer);
});
test('Carrier blocks are inert · no recursive lookup, external fetch, sampler or output events',()=>{
  const inner=fixture(0),external=wrap(inner),p=read(external).project;
  const rows=M.messages(p.tracks,M.assign(p.tracks));
  assert.deepEqual(rows.flatMap(r=>r.events.map(e=>e.data)),[[192,4],[144,60,88],[128,60,17]]);
  assert.ok(p.tracks.every(t=>!t.fontId));
  const file=JSON.stringify(p.midiFile);delete p.midiFile;
  assert.ok(file.includes('rmid'));assert.ok(!JSON.stringify(p).includes('private-bank'));
  assert.throws(()=>read(form(chunk('LIST',[...text('INFO'),...chunk('data',inner)]))),/RMID/);
  assert.throws(()=>read(form(chunk('data',external))),/RMID/);
});
test('Private archives stay local across sync, save, undo and a new editing session',()=>{
  for(const format of [0,1,2]){
    const outer=wrap(fixture(format)),p=read(outer).project;
    const source=p.smf?.sequence?.original||p.midiFile.data;
    const s=new Session({silence(){}},()=>{},()=>{},p);
    first(s.p).velocity=95;s.commit();
    s.load(P.create());s.history();
    assert.equal(first(s.p).velocity,95);assert.deepEqual(M.original(s.p),outer);
    const q=round(s.p),shared=Sync.capture(q,true);
    assert.equal(shared.midiFile,undefined);assert.equal(shared.smf?.sequence,undefined);
    assert.ok(!JSON.stringify(shared).includes(source));assert.ok(!JSON.stringify(shared).includes('rmid'));
    assert.ok(!shared.meta?.some(e=>e.type===1));
    assert.deepEqual(M.original(Sync.localize(shared,q)),outer);
    assert.equal(Sync.localize(shared).midiFile,undefined);
  }
});
test('JSON · the header takes precedence over missing, stale or fabricated wrapper labels',()=>{
  for(const format of [0,2]){
    const mid=fixture(format),outer=wrap(mid);
    const p=read(outer).project,carrier=p.smf?.sequence||p.midiFile;
    for(const flag of [undefined,'kar','../../x']){
      carrier.container=flag;
      const q=round(p);assert.equal(X.extension(q),'.rmi');assert.deepEqual(M.original(q),outer);
    }
    const plain=read(mid).project,file=plain.smf?.sequence||plain.midiFile;
    file.container='rmid';
    assert.equal(X.extension(round(plain)),'.mid');
    file.container='kar';assert.equal(X.extension(round(plain)),'.kar');
    file.container='.html';assert.equal(X.extension(round(plain)),'.mid');
    const damaged=outer.slice();damaged[4]++;
    carrier[format?'original':'data']=X.encode(damaged);
    assert.throws(()=>round(p),/RMID/);
  }
});
test('Reject bad form, truncated headers, padding errors, missing or duplicated data and excessive chunk counts',()=>{
  const mid=fixture(0),data=chunk('data',mid);
  const fake=Uint8Array.from(chunk('RIFF',[...text('WAVE'),...data]));
  const overflow=form(data);overflow.fill(255,16,20);
  const tail=form(data);tail[4]--;
  const empty=form(chunk('data',[]));
  const odd=form(chunk('JUNK',[1]),data);odd[16]=3;
  const truncated=form(data);truncated[4]+=2;
  const badHead=mid.slice();badHead.fill(255,4,8);
  for(const file of [fake,overflow,tail,empty,odd,truncated,form(data,data),
    form(chunk('DATA',mid)),wrap(badHead),form(chunk('data',mid.slice(0,11))),form(data,[1,2,3,4])]){
    assert.throws(()=>read(file),/RIFF|RMID/);
  }
  const huge=new Uint8Array(X.maxOriginal+1);huge.set(text('RIFF'));
  assert.throws(()=>read(huge),/16 MiB/);
  const many=new Uint8Array(12+(X.maxPackets+1)*8);
  many.set([...text('RIFF'),...le(many.length-8),...text('RMID')]);
  assert.throws(()=>read(many),/RMID.*数量/);
});
async function worker(file,ext){
  let reply;
  const env={MusicXML:{},Project:P,Midi:M,SmfExtra:X,self:{},
    fetch(){assert.fail('No external reads');},postMessage(m){reply=m;}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/document-io.js'),'utf8'),env);
  assert.equal(reply.ready,true);
  await env.self.onmessage({data:{file,ext,title:'Probe',lang:'en'}});
  if(reply.error)throw Error(reply.error);
  return JSON.parse(reply.result);
}
test('Worker · KAR uses only MThd and local private extension · no lyric conversion or URL resolution',async()=>{
  for(const format of [0,2]){
    const mid=fixture(format),result=await worker(new File([mid],'Probe.KAR'),'kar');
    let p=round(result.project);
    if(format===2)p=round(M.selectSequence(p,1));
    assert.equal(X.extension(p),'.kar');
    assert.ok(p.meta.some(e=>e.type===1&&e.data[0]===65));
    assert.ok(!p.meta.some(e=>e.type===5));
    assert.deepEqual(M.write(p,format),mid);assert.deepEqual(M.original(p),mid);
    assert.ok(!JSON.stringify(Sync.capture(p,true)).includes('kar'));
    const disguised=await worker(new File([wrap(mid)],'Probe.kar'),'kar');
    assert.equal(X.extension(disguised.project),'.rmi');
    assert.equal(X.extension((await worker(new File([mid],'Probe.rmi'),'rmi')).project),'.mid');
  }
  await assert.rejects(worker(new File(['https://invalid.example/private-bank'],'Probe.kar'),'kar'),/MThd/);
});
test('Worker · decline RMID over the archive limit before reading its body · ordinary SMF unchanged',async()=>{
  let full=0;
  function mock(magic){
    return {size:X.maxOriginal+10,
      slice(a,b){assert.equal(a,0);assert.equal(b,4);return new Blob([magic]);},
      async arrayBuffer(){full++;return fixture(1).buffer;}};
  }
  await assert.rejects(worker(mock('RIFF'),'mid'),{message:X.tooLarge});assert.equal(full,0);
  const res=await worker(mock('MThd'),'mid');
  assert.equal(full,1);assert.equal(res.source.format,1);
});
