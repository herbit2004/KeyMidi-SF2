'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../js/project'),S=require('../js/sync-core'),D=require('../js/sync-store'),L=require('../js/sync-link');
const note=(k=60)=>({midiNote:k,startTime:0,endTime:1,velocity:88});
const make=()=>{
  const score=P.create();score.title='Shared draft';
  score.tracks[0].notes=[note(),note(65)];
  score.tracks[0].events=[{type:'cc',number:11,beat:0,value:77}];
  return S.capture(score);
};
const first=score=>score.tracks[0].notes[0];
const set=(score,fn)=>{const next=S.copy(score);fn(next);return S.capture(next);};
const sleep=()=>new Promise(r=>setImmediate(r));
function directory(){
  const files=new Map(),opens=[];
  const fake=name=>({
    kind:'file',name,
    async getFile(){const text=files.get(name);return {size:text.length,text:async()=>text};},
    async createWritable(opts){
      assert.equal(opts.mode,'exclusive');
      let text='',aborted=false;
      return {write:async v=>{text=v;},abort:async()=>{aborted=true;},close:async()=>{if(!aborted)files.set(name,text);}};
    }
  });
  return {
    name:'Memory only',files,opens,
    async *values(){for(const name of files.keys())yield fake(name);yield {kind:'directory',name:'private'};},
    async getFileHandle(name,o){
      opens.push(name);
      if(!files.has(name)){
        if(!o?.create)throw Object.assign(Error('missing'),{name:'NotFoundError'});
        files.set(name,'');
      }
      return fake(name);
    }
  };
}
test('session documents use validated musical fields and omit file references, raw packets and local IDs',()=>{
  const p=P.create(),t=p.tracks[0];
  t.notes=[note()];t.fontId='sf-private';t.fontName='secret.sf2';p.font='secret.sf2';
  p.reference={name:'private.wav',id:'machine'};p.work='local';p.fx={gain:1};
  p.smf={sysex:[{data:'private'}],sequence:{original:'private'},orphanOffs:[{beat:3,channel:1,key:65,release:52}]};
  p.midi2={ppq:960,extra:[{beat:0,words:[0x11111111]}]};
  p.meta=[{beat:0,type:5,data:[80,88]},{beat:1,type:89,data:[0,1]}];
  const before=JSON.stringify(p),score=S.capture(p);
  assert.equal(JSON.stringify(p),before);
  assert(!JSON.stringify(score).includes('private'));assert(!score.font&&!score.reference&&!score.work&&!score.smf);
  assert.equal(score.meta.length,1);
  assert.deepEqual(score.midi2,{ppq:960,extra:[]});
  const source=S.copy(p);
  const withKeys=S.capture(source,true);
  assert(S.isId(first(source)._km));
  const copy=S.localize(withKeys,source);
  assert.equal(copy.tracks[0].fontName,'secret.sf2');assert.equal(copy.reference.name,'private.wav');
  assert.equal(copy.meta.length,2);assert.equal(copy.smf.sysex[0].data,'private');
  assert.deepEqual(copy.smf.orphanOffs,p.smf.orphanOffs);
  assert.deepEqual(copy.midi2.extra,p.midi2.extra);
  assert.equal(S.localize(withKeys).reference,undefined);
  assert.deepEqual(S.capture(copy),withKeys);
});
test('identity survives reordering and clones receive separate identities',()=>{
  const p=make(),t=p.tracks[0],key=t.notes[0]._km;t.notes.reverse();t.notes.push({...t.notes[1],midiNote:64});
  const next=S.capture(p,true);
  assert.equal(next.tracks[0].notes[1]._km,key);assert.notEqual(next.tracks[0].notes[2]._km,key);
  assert.equal(t.notes[2]._km,next.tracks[0].notes[2]._km);
  assert.deepEqual(S.capture(next,false,true),next);
});
test('three-way merge combines timing, velocity, controls, additions and unrelated rows',()=>{
  const base=make();
  const a=set(base,p=>{first(p).velocity=103;p.tracks[0].notes.push(note(68));p.bpm=118;});
  const b=set(base,p=>{first(p).endTime=1.5;p.tracks[0].events[0].value=90;p.tracks.push(P.track('0:24',1));});
  const {score,conflicts}=S.merge(base,a,b);
  assert.equal(conflicts.length,0);
  assert.equal(first(score).velocity,103);assert.equal(first(score).endTime,1.5);
  assert.equal(score.tracks.length,2);assert.equal(score.tracks[0].notes.length,3);
  assert.equal(score.tracks[0].events[0].value,90);assert.equal(score.bpm,118);
});
test('same-field conflicts retain both values and compare deletion against modification',()=>{
  const base=make(),a=set(base,x=>{first(x).velocity=50;x.bpm=90;});
  const b=set(base,x=>{first(x).velocity=104;x.bpm=100;});
  const report=S.merge(base,a,b);
  assert.equal(report.conflicts.length,2);
  const choices=Object.fromEntries(report.conflicts.map(c=>[c.id,c.path.at(-1)==='velocity'?'incoming':'local']));
  const resolved=S.merge(base,a,b,choices);
  assert.equal(resolved.conflicts.length,0);assert.equal(resolved.score.bpm,90);assert.equal(first(resolved.score).velocity,104);
  const remove=set(base,x=>x.tracks[0].notes.splice(0,1)),gone=S.merge(base,a,remove);
  assert.equal(gone.conflicts.length,1);assert.equal(gone.conflicts[0].incoming,undefined);
  assert.equal(S.merge(base,a,remove,{[gone.conflicts[0].id]:'incoming'}).score.tracks[0].notes.length,1);
});
test('colliding tempo positions and invalid timing combinations do not silently normalize',()=>{
  const base=make(),a=set(base,p=>p.tempos.push({beat:2,bpm:100})),b=set(base,p=>p.tempos.push({beat:2,bpm:125}));
  const report=S.merge(base,a,b);assert.equal(report.conflicts[0].id,'$document');
  assert.equal(S.merge(base,a,b,{$document:'incoming'}).score.tempos[0].bpm,125);
  const left=set(base,p=>first(p).startTime=.75),right=set(base,p=>first(p).endTime=.5);
  assert.equal(S.merge(base,left,right).conflicts[0].id,'$document');
});
test('portable snapshots validate shape, selected project identity, numeric ranges and nested keys',()=>{
  const r=S.revision(make());
  assert.deepEqual(S.decode(S.encode(r)),r);
  for(const edit of [o=>o.score.reference={name:'x'},o=>o.score.tracks[0].notes[1]._km=first(o.score)._km,
    o=>o.parents=[o.id],o=>o.project='../a',o=>first(o.score).velocity=999,o=>o.score.tracks[0].fontName='hidden']){
    const wrong=S.copy(r);edit(wrong);assert.throws(()=>S.decode(JSON.stringify(wrong)));
  }
  assert.throws(()=>S.parse('{"__proto__":{"poisoned":true}}'));
  assert.throws(()=>S.parse('{"x":{"constructor":"x"}}'));
  assert.throws(()=>S.parse('"abc"',3),/size/);
  assert.equal({}.poisoned,undefined);
});
test('strict JSON deltas preserve non-ASCII names and cannot address object paths',()=>{
  const a=S.revision(make()),next=set(a.score,p=>p.title='🌕 中文');
  const b=S.revision(next,a.project,[a.id]),patch=S.delta(a,b);
  assert(patch.insert.length<16);assert.deepEqual(S.patched(a,patch),b);
  assert.throws(()=>S.patched(a,{...patch,start:-1}));
  assert.throws(()=>S.patched(a,{...patch,parent:S.token()}),/base/);
  assert.throws(()=>S.patched(a,{...patch,remove:1e12}));
});
test('folder snapshots are immutable, independently readable and never open another file',async()=>{
  const dir=directory();dir.files.set('secret.txt','ignore');dir.files.set('user.mid','ignore');
  const store=new D.Folder(dir),first=await D.Branch.start(store,make());
  assert.equal((await store.list()).length,1);
  const name=D.filename(first.head);assert.equal(D.entry(name).id,first.head.id);
  assert.deepEqual(await store.read(D.entry(name)),first.head);
  const old=dir.files.get(name);
  await assert.rejects(()=>store.append(first.head),/exists/);
  assert.equal(dir.files.get(name),old);assert(dir.opens.every(x=>D.entry(x)));
  first.close();await assert.rejects(()=>store.list(),/closed/);
});
test('two independent folder writers preserve concurrent snapshots and merge disjoint edits',async()=>{
  const dir=directory(),a=await D.Branch.start(new D.Folder(dir),make()),b=new D.Branch(new D.Folder(dir),a.head);
  const left=set(a.head.score,p=>first(p).velocity=99),right=set(b.head.score,p=>first(p).endTime=2);
  await a.sync(left);await b.sync(right);await a.sync(a.head.score);
  assert.equal(a.head.id,b.head.id);assert(!a.pending&&!b.pending);
  assert.equal(first(a.head.score).velocity,99);assert.equal(first(a.head.score).endTime,2);
  assert.equal(dir.files.size,4);assert.equal(S.heads(await a.folder.list()).length,1);
});
test('folder contention holds for review and refuses resolution against a stale working copy',async()=>{
  const dir=directory(),a=await D.Branch.start(new D.Folder(dir),make()),b=new D.Branch(new D.Folder(dir),a.head);
  const left=set(a.head.score,p=>first(p).velocity=80),right=set(b.head.score,p=>first(p).velocity=94);
  await a.sync(left);await b.sync(right);
  assert.equal(dir.files.size,3);assert.equal(b.pending.conflicts.length,1);
  const key=b.pending.conflicts[0].id;
  await assert.rejects(()=>b.resolve(left,{[key]:'incoming'}),/stale/);
  await assert.rejects(()=>b.resolve(right,{}),/unresolved/);
  await b.resolve(right,{[key]:'incoming'});assert.equal(first(b.head.score).velocity,80);
  await a.sync(left);assert.equal(a.head.id,b.head.id);
  assert.equal(dir.files.size,4);
});
test('revocation cancels a pending stream before commit',async()=>{
  const dir=directory(),store=new D.Folder(dir),get=dir.getFileHandle;
  let writer,release,aborted=false,closed=false;
  const ready=new Promise(r=>writer=r),gate=new Promise(r=>release=r);
  dir.getFileHandle=async(name,o)=>{
    const handle=await get.call(dir,name,o);
    handle.createWritable=async()=>({write:async()=>{writer();await gate;},close:async()=>closed=true,abort:async()=>aborted=true});
    return handle;
  };
  const job=store.append(S.revision(make()));
  await ready;store.close();release();await assert.rejects(()=>job,/closed/);
  assert(aborted&&!closed);
});
function replicas(){
  const toHost=[],toGuest=[],host=new L.Replica(true,m=>toGuest.push(m),()=>{}),guest=new L.Replica(false,m=>toHost.push(m),()=>{});
  const deliver=(r,q)=>{while(q.length)r.receive(q.shift());};
  const hostReads=()=>deliver(host,toHost),guestReads=()=>deliver(guest,toGuest);
  host.start(make());guestReads();return {host,guest,hostReads,guestReads};
}
test('two editors converge after crossed edits and a later edit in flight',()=>{
  const {host,guest,hostReads,guestReads}=replicas();
  host.publish(set(host.head.score,p=>first(p).velocity=70));
  guest.publish(set(guest.head.score,p=>first(p).endTime=2));
  guestReads();assert(guest.waiting);hostReads();
  guest.publish(set(guest.head.score,p=>p.title='More'));
  hostReads();guestReads();assert.equal(host.head.id,guest.head.id);
  assert.equal(first(host.head.score).velocity,70);assert.equal(first(host.head.score).endTime,2);
  assert.equal(host.head.score.title,'More');assert(!guest.waiting);
});
test('colliding edits freeze adoption until host chooses a side, preserving subsequent guest changes',()=>{
  const {host,guest,hostReads,guestReads}=replicas();
  host.publish(set(host.head.score,p=>first(p).velocity=99));
  guest.publish(set(guest.head.score,p=>first(p).velocity=77));
  hostReads();guestReads();assert(host.pending&&guest.waiting);
  guest.publish(set(guest.head.score,p=>p.bpm=88));hostReads();
  assert.equal(host.pending.conflicts[0].incoming,77);
  host.resolve({[host.pending.conflicts[0].id]:'incoming'});guestReads();
  assert.equal(host.head.id,guest.head.id);assert.equal(first(host.head.score).velocity,77);assert.equal(host.head.score.bpm,88);
});
test('pair handshake withholds project data until mutual confirmation and validates ordered chunk delivery',async()=>{
  let sent=0,received,reason;
  const toHost=[],toGuest=[];
  const host=new L.Pair(true,m=>toGuest.push(m),{ready:()=>sent++,close:r=>reason=r});
  const guest=new L.Pair(false,m=>toHost.push(m),{data:x=>received=x});
  guest.start();await sleep();host.receive(toHost.shift());await sleep();guest.receive(toGuest.shift());
  assert.equal(host.challenge,guest.challenge);assert(!host.ready&&!guest.ready);
  host.confirm();await sleep();guest.receive(toGuest.shift());
  assert(!sent);assert.throws(()=>host.send({kind:'score'}),/pair/);
  guest.confirm();await sleep();host.receive(toHost.shift());assert.equal(sent,1);
  const value={kind:'score',body:'文本🎧'.repeat(16000)};
  host.send(value);await sleep();assert(toGuest.length>4);
  for(const msg of toGuest)guest.receive(msg);
  assert.deepEqual(value,received);
  host.close();assert.equal(reason,'closed');assert.throws(()=>host.send(value),/pair/);
});
test('out-of-order chunks terminate the session without applying project data',()=>{
  let delivered=0,closed;
  const target=new L.Pair(false,()=>{},{data:()=>delivered++,close:r=>closed=r});
  target.peer=S.token();target.ready=true;
  target.receive(JSON.stringify({v:1,from:target.peer,to:target.self,type:'part',seq:1,count:2,i:1,data:'{}'}));
  assert.equal(delivered,0);assert.equal(closed,'invalid');
});
test('WebRTC accepts only manually exchanged, data-only host candidates and no discovery servers',async()=>{
  const signal={protocol:L.protocol,type:'offer',sdp:[
    'v=0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','a=fingerprint:sha-256 AA:BB',
    'a=ice-ufrag:abc','a=ice-pwd:password','a=candidate:1 1 udp 123 test.local 4444 typ host',''
  ].join('\r\n')};
  assert.equal(L.description(JSON.stringify(signal),'offer').sdp,signal.sdp);
  for(const sdp of [signal.sdp+'m=audio 9 UDP/TLS/RTP/SAVPF 111',signal.sdp.replace('typ host','typ relay'),signal.sdp.replace('m=application','m=video')]){
    assert.throws(()=>L.description(JSON.stringify({...signal,sdp}),'offer'));
  }
  let options,closed=false;
  class FakePC{
    constructor(o){options=o;this.iceGatheringState='complete';}
    createDataChannel(label,o){return {...o,label,close(){}};}
    async createOffer(){return signal;}
    async setLocalDescription(s){this.localDescription=s;}
    close(){closed=true;}
  }
  const direct=new L.Direct(true,{},FakePC);
  assert.equal((await direct.local()).includes('webrtc-datachannel'),true);
  assert.deepEqual(options.iceServers,[]);direct.close();assert(closed);
});

test('working sessions retain original object identities and restore undo, clipboard, positions and local assets',()=>{
  global.Project=P;
  const Session=require('../js/session'),Working=require('../js/sync-session');
  const s=new Session({silence(){}},()=>{},()=>{}),branch=new Working(s);
  s.p.title='Local original';s.current.notes=[note()];s.current.fontName='local.sf2';
  s.commit();s.documentRef.work='local-only';s.selected.add(s.current.notes[0]);s.position=.35;
  s.clipboard=[{note:'local'}];
  const original=s.p,selected=s.selected,clipboard=s.clipboard,undo=s.undoList,last=s.last;
  branch.open(make());assert(branch.current&&s.documentRef.syncBranch);assert.equal(s.undoList.length,0);
  const unmodified=s.last;branch.read();assert.equal(s.last,unmodified);
  first(s.p).velocity=80;s.commit();branch.read();
  const other=set(branch.read(),p=>first(p).endTime=2);
  s.selected.add(first(s.p));branch.apply(other);
  assert.equal(s.selected.values().next().value.endTime,2);
  s.history();assert.equal(first(s.p).endTime,1);assert.equal(first(s.p).velocity,80);
  s.history();s.history();assert.equal(s.p.title,'Shared draft');
  branch.restore();
  assert.equal(s.p,original);assert.equal(s.current.fontName,'local.sf2');assert.equal(s.selected,selected);
  assert.equal(s.clipboard,clipboard);assert.equal(s.position,.35);assert.equal(s.undoList,undo);assert.equal(s.last,last);
  assert.equal(s.documentRef.work,'local-only');assert(!s.documentRef.syncBranch);
});
test('new local edits during folder review require a fresh comparison against the same remote snapshot',async()=>{
  const dir=directory(),a=await D.Branch.start(new D.Folder(dir),make()),b=new D.Branch(new D.Folder(dir),a.head);
  await a.sync(set(a.head.score,p=>first(p).velocity=61));
  await b.sync(set(b.head.score,p=>first(p).velocity=92));
  const latest=set(b.head.score,p=>p.bpm=82);await b.sync(latest);
  assert.equal(b.pending.conflicts[0].incoming,61);
  await b.resolve(latest,{[b.pending.conflicts[0].id]:'incoming'});
  assert.equal(first(b.head.score).velocity,61);assert.equal(b.head.score.bpm,82);
  const rows=await b.folder.list(b.head.project);assert.equal(rows.length,5);assert.equal(S.heads(rows).length,1);
});
test('cancelled folder writes do not masquerade as the latest usable version',async()=>{
  const dir=directory(),folder=new D.Folder(dir),branch=await D.Branch.start(folder,make());
  const half=S.revision(make(),branch.head.project,[branch.head.id]);
  dir.files.set(D.filename(half),'');
  const rows=await folder.list();
  assert.equal(rows.length,1);assert.equal(rows[0].id,branch.head.id);
});
test('repeated concurrent updates settle on both peers without a timestamp winner',()=>{
  const {host,guest,hostReads,guestReads}=replicas();
  for(let i=1;i<=80;i++){
    host.publish(set(host.head.score,p=>first(p).velocity=i+10));
    guest.publish(set(guest.head.score,p=>p.bpm=i+60));
    if(i%2===0)guestReads();
    hostReads();guestReads();
    assert.equal(host.head.id,guest.head.id);
    assert.equal(first(host.head.score).velocity,i+10);assert.equal(guest.head.score.bpm,i+60);
  }
  assert(host.known.size<=100&&guest.known.size<=100);
});
test('session codes reject malformed IDs and a third endpoint cannot replace an accepted peer',async()=>{
  const pin=L.code();assert.equal(L.normalizeCode(pin.toLowerCase().match(/.{5}/g).join('-')),pin);
  assert.throws(()=>L.normalizeCode('../invite'),/code/);
  const host=new L.Pair(true,()=>{}),one=new L.Pair(false,()=>{}),two=new L.Pair(false,()=>{});
  host.receive(one.envelope('knock'));const initial=host.peer;
  host.receive(two.envelope('knock'));assert.equal(host.peer,initial);
  two.peer=host.self;host.receive(two.envelope('ok',{challenge:host.challenge}));
  assert(!host.theirs);assert(!host.ready);host.close();
});
