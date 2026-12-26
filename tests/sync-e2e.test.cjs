'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),S=require('../js/sync-core');
const D=require('../js/sync-store'),L=require('../js/sync-link');
const Working=require('../js/sync-session'),Session=require('../js/session');
const reference=key=>({id:'ref-'+key.repeat(64),name:'local-'+key+'.wav',size:1234,duration:2,offset:.25,volume:.45,muted:true});
function seed(key){
  const p=P.create();
  p.reference=reference(key);
  p.tracks[0].fontName='private.sf2';
  p.tracks[0].notes=[{midiNote:60,velocity:88,startTime:0,endTime:1}];
  return p;
}
const score=v=>{
  const p=seed('a');p.tracks[0].notes[0].velocity=v;
  return S.capture(p);
};
function edit(p,v){
  const q=S.copy(p);
  q.tracks[0].notes[0].velocity=v;
  return q;
}
async function divergent(){
  const rows=[];
  function folder(){
    return {async append(x){const r=S.validate(x);rows.push(r);return r;},
      async list(){return [...rows];},async read(r){return S.validate(rows.find(x=>x.id===r.id));},close(){}};
  }
  const a=await D.Branch.start(folder(),score(88)),b=new D.Branch(folder(),a.head);
  const x=edit(a.head.score,41),y=edit(b.head.score,104);
  await a.sync(x);await b.sync(y);await a.sync(x);
  assert.ok(a.pending&&b.pending);
  return {a,b,x,y,rows};
}
test('Both folder subscribers may detect one conflict, then observe one immutable resolution',async()=>{
  const {a,b,x,y,rows}=await divergent();
  assert.equal(await a.checkResolution(x),null);
  assert.equal(rows.length,3);
  await a.resolve(x,{[a.pending.conflicts[0].id]:'local'});
  assert.equal(await b.checkResolution(edit(y,91)),null);
  assert.ok(b.pending);
  const resolved=await b.checkResolution(y);
  assert.equal(a.head.id,resolved.id);assert.equal(rows.length,4);
  assert.equal(resolved.score.tracks[0].notes[0].velocity,41);
  assert.equal(b.pending,null);assert.equal(b.busy,false);
});
test('A stale review after remote completion must not append an incompatible second merge',async()=>{
  const {a,b,x,y,rows}=await divergent();
  const stale={[b.pending.conflicts[0].id]:'local'};
  await a.resolve(x,{[a.pending.conflicts[0].id]:'local'});
  await a.sync(edit(x,93));
  const adopted=await b.resolve(y,stale);
  assert.equal(b.followed,true);
  assert.equal(rows.length,5);assert.equal(adopted.id,a.head.id);
  assert.equal(adopted.score.tracks[0].notes[0].velocity,93);
  assert.equal(S.heads(rows).length,1);
});
test('Already-open RTC channels start exactly one handshake even when another open event arrives',async()=>{
  const writes=[],connected=[];
  class FakePC{constructor(){} close(){}}
  const direct=new L.Direct(false,{connect:pair=>connected.push(pair)},FakePC);
  const channel={ordered:true,label:L.protocol,protocol:L.protocol,readyState:'open',send:t=>writes.push(JSON.parse(t)),close(){}};
  direct.pc.ondatachannel({channel});
  await new Promise(done=>setImmediate(done));channel.onopen();
  assert.equal(connected.length,1);assert.equal(writes.length,1);
  assert.equal(writes[0].type,'knock');direct.close();
});
test('Multiple local undo and redo steps replicate without inheriting a private reference or draft',()=>{
  const init=key=>{
    const s=new Session({silence(){}},()=>{},()=>{},seed(key));
    s.documentRef.draft='local-'+key;
    return {s,work:new Working(s),original:s.p,history:s.undoList};
  };
  const a=init('a'),b=init('b'),local=S.copy(a.s.p),out=[];
  const clean=S.capture(local,true);
  a.work.open(S.localize(clean,local));
  const host=new L.Replica(true,m=>out.push(m),p=>a.work.apply(p));
  const guest=new L.Replica(false,()=>{},p=>b.work.current?b.work.apply(p):b.work.open(p));
  function check(value){
    while(out.length){
      const packet=out.shift();
      assert.doesNotMatch(JSON.stringify(packet),/private\.sf2|local-[ab]\.wav|ref-[ab]{64}|reference|fontName/);
      guest.receive(packet);
    }
    assert.equal(b.s.current.notes[0].velocity,value);
    assert.equal(b.s.p.reference,undefined);
    assert.equal(a.s.p.reference.name,'local-a.wav');
  }
  host.start(clean);check(88);
  for(const value of [61,72,83]){
    a.s.current.notes[0].velocity=value;a.s.commit();host.publish(a.work.read());check(value);
  }
  for(const [redo,value] of [[false,72],[false,61],[false,88],[true,61],[true,72],[true,83]]){
    a.s.history(redo);host.publish(a.work.read());check(value);
  }
  for(const client of [a,b]){
    client.work.restore();
    assert.equal(client.s.p,client.original);
    assert.equal(client.s.undoList,client.history);
    assert.ok(client.s.p.reference);
  }
});

const localSDP=candidates=>JSON.stringify({protocol:L.protocol,type:'offer',sdp:[
  'v=0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','a=fingerprint:sha-256 AA:BB',
  'a=ice-ufrag:test','a=ice-pwd:example',...candidates,'a=end-of-candidates',''
].join('\r\n')});
test('A one-shot invitation must contain a local candidate, never an empty or server-reflexive route',()=>{
  const candidate='a=candidate:1 1 udp 1234 host.local 12345 typ host';
  assert.throws(()=>L.description(localSDP([]),'offer'),/noHost/);
  assert.throws(()=>L.description(localSDP([candidate.replace('typ host','typ srflx')]),'offer'),/signal/);
  assert.doesNotThrow(()=>L.description(localSDP([candidate]),'offer'));
});
test('An initial ICE failure reports route unavailability and releases its native endpoint once',()=>{
  let stopped=0;
  class PC{
    close(){stopped++;}
  }
  const notices=[],d=new L.Direct(false,{close:why=>notices.push(why)},PC);
  d.pc.iceConnectionState='failed';d.pc.oniceconnectionstatechange();
  d.pc.connectionState='closed';d.pc.onconnectionstatechange();
  assert.equal(stopped,1);assert.deepEqual(notices,['noRoute']);
});

test('A missing parent cannot silently turn a conflict review into an orphaned merge snapshot',async()=>{
  const {a,x,rows}=await divergent();
  const key=a.pending.conflicts[0].id;
  rows.splice(rows.findIndex(r=>r.id===a.pending.remote.id),1);
  await assert.rejects(()=>a.resolve(x,{[key]:'incoming'}),/missing/);
  assert.equal(rows.length,2);assert.ok(a.pending);assert.equal(a.busy,false);
});
