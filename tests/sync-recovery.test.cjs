'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=global.Project=require('../js/project'),S=require('../js/sync-core'),L=require('../js/sync-link');
const Session=require('../js/session'),Working=require('../js/sync-session'),M=require('../js/midi');
const cc=(value,beat=.5,number=11)=>({type:'cc',number,value,beat});
const edit=(score,fn)=>{const q=S.copy(score);fn(q);return S.capture(q);};
const first=p=>p.tracks[0];
const audible=(p,index=0)=>P.events.compile(p).lanes.get(p.tracks[index]).at(.75).cc[11];
const engine=p=>new Session({silence(){}},()=>{},()=>{},p);
function seed(){
  const p=P.create();
  p.tracks.push(P.track('0:0',1));
  for(const [i,t] of p.tracks.entries())Object.assign(t,{channel:4,midiPort:256,midiDevice:'Lab Router',midiSource:i});
  first(p).notes.push({midiNote:60,startTime:0,endTime:1,velocity:80});
  p.tracks[1].events.push(cc(55,0));
  return p;
}
const privateProject=()=>{
  const p=seed(),t=first(p);
  t.fontId='sf-local-bank';t.fontName='My private bank.sf2';
  const local={fontId:t.fontId,patch:t.patch,points:[1,30,57,94,127]};
  p.velocityProfiles=[local,{fontId:'builtin',patch:'0:71',points:[2,32,63,96,126]}];
  p.tracks[1].velocityCurve=[3,45,69,100,127];
  p.meta=[{beat:0,type:89,data:[1,0,9],midiPort:256,midiDevice:t.midiDevice,midiPrefix:4,source:1},
    {beat:0,type:5,data:[22,44],source:1}];
  return p;
};
test('端口 · 共享的 MIDI 曲线与内置力度预设保留，外部库指纹和文件路由只在本机恢复',()=>{
  const p=privateProject(),publicScore=S.capture(p,true);
  const wire=S.encode(S.validate(S.revision(publicScore)));
  assert.doesNotMatch(wire,/sf-local-bank|Lab Router|private bank|midiPrefix/);
  assert.equal(publicScore.velocityProfiles.length,1);
  assert.equal(publicScore.velocityProfiles[0]._km,p.velocityProfiles[1]._km);
  assert.equal(p.velocityProfiles[0]._km,undefined);
  assert.deepEqual(publicScore.tracks[1].velocityCurve,p.tracks[1].velocityCurve);
  assert.deepEqual(publicScore.meta,[{beat:0,type:89,data:[1,0]}]);
  const restored=S.localize(S.decode(wire).score,p);
  assert.deepEqual(restored.meta,p.meta);
  assert.equal(first(restored).fontId,'sf-local-bank');
  assert.equal(restored.tracks[1].midiDevice,'Lab Router');
  assert.deepEqual(restored.velocityProfiles.find(x=>x.fontId===first(restored).fontId),p.velocityProfiles[0]);
  assert.deepEqual(S.capture(restored),publicScore);
  const next=edit(publicScore,q=>q.tracks.push({...q.tracks[1],_km:S.token(),events:[]}));
  const host=S.localize(next,p),guest=S.localize(next);
  assert.equal(host.tracks[2].midiDevice,'Lab Router');
  assert.equal(guest.tracks[2].midiDevice,'Port 257');
  assert.equal(guest.tracks[2].fontId,undefined);
  const forged=JSON.parse(wire);forged.score.velocityProfiles[0].fontId='sf-untrusted';
  assert.throws(()=>S.decode(JSON.stringify(forged)),/schema/);
});
test('导入 SMF 1 · 共享端口名字与原件只在原机；远端曲线编辑回传后播放和写回保留归属',()=>{
  const p=seed(),bytes=M.write(p,1),raw=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const source=M.read(raw,'Imported').project,base=S.capture(source,true),remote=S.localize(base);
  assert.equal(remote.tracks.length,2);assert.equal(remote.midiFile,undefined);
  assert.equal(remote.tracks[0].midiPort,remote.tracks[1].midiPort);
  const parent=S.revision(base),change=edit(remote,q=>q.tracks[1].events.push(cc(99)));
  const delta=S.delta(parent,S.revision(change,parent.project,[parent.id]));
  assert.doesNotMatch(JSON.stringify(delta),/Lab Router|midiFile/);
  const settled=S.localize(S.patched(parent,delta).score,source);
  assert.equal(audible(settled),99);
  assert.deepEqual(require('../js/smf-extra').original(settled),new Uint8Array(raw));
  const out=M.write(settled,1),again=M.read(out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength),'After').project;
  assert.equal(audible(again),99);
  assert.equal(first(again).midiDevice,'Lab Router');
  assert.equal(again.tracks[1].events.filter(x=>x.number===11 && x.value===99).length,1);
});

test('逐音表情 · 两个松键后的点沿用各自时间和编辑标识，尾段移动不改邻点',()=>{
  const p=seed(),n=first(p).notes[0];
  n.expression={points:[{type:'bend',at:1,after:.45,value:540},
    {type:'bend',at:1,after:.2,value:210},{type:'pressure',at:.6,value:420}]};
  const base=S.capture(p,true),pts=p=>first(p).notes[0].expression.points;
  for(const point of n.expression.points)assert.equal(point._km,pts(base).find(x=>x.value===point.value)._km);
  const a=edit(base,q=>pts(q)[2].after=.18),b=edit(base,q=>pts(q)[1].value=77);
  const result=S.merge(base,a,b);
  assert.equal(result.conflicts.length,0);
  assert.deepEqual(pts(result.score).map(x=>[x.after,x.value]),[[undefined,420],[.18,540],[.2,77]]);
  assert.equal(pts(result.score)[1]._km,pts(base)[2]._km);
});

test('同地址的新增事件 · 双向合编按逻辑通道显示一处冲突，保留所选来源及两端独立修改',()=>{
  const base=S.capture(seed());
  const a=edit(base,q=>{first(q).events.push(cc(75));q.title='Local';});
  const b=edit(base,q=>{q.tracks[1].events.push(cc(88));q.bpm=103;});
  const before=JSON.stringify([base,a,b]);
  const pending=S.merge(base,a,b);
  assert.equal(pending.conflicts.length,1);
  const guard=pending.conflicts[0];
  assert.equal(guard.path.at(-1),'$point');
  assert.deepEqual([guard.local.value,guard.incoming.value],[75,88]);
  for(const decision of ['local','incoming']){
    const merged=S.merge(base,a,b,{[guard.id]:decision});
    assert.equal(merged.conflicts.length,0);
    const score=merged.score;
    assert.equal(audible(score),decision==='local'?75:88);
    assert.equal(score.tracks.flatMap(t=>t.events).filter(e=>e.beat===.5).length,1);
    assert.equal(score.tracks[decision==='local'?0:1].events.at(-1).beat,.5);
    assert.equal(score.title,'Local');assert.equal(score.bpm,103);
  }
  assert.equal(JSON.stringify([base,a,b]),before,'merge mutated a source');
});

test('不同端口、UMP 组、自动轨、不同控制号、原始有序叠置和连续增量互不覆盖',()=>{
  for(const change of [
    t=>{t.midiPort=257;},t=>{t.midiGroup=1;},t=>{t.channel=2;},t=>{t.channel=null;},
    (t,e)=>e.number=7,(t,e)=>e.midiOrder=[.5,2],(t,e)=>e.beat=.75
  ]){
    const p=seed(),event=cc(87);change(p.tracks[1],event);
    const base=S.capture(p),a=edit(base,q=>first(q).events.push(cc(79))),b=edit(base,q=>q.tracks[1].events.push(event));
    const r=S.merge(base,a,b);
    assert.equal(r.conflicts.length,0);assert.equal(r.score.tracks.flatMap(t=>t.events).length,3);
  }
  const base=S.capture(seed());
  for(const [number,expected] of [[11,2],[96,3],[97,3],[101,3],[120,3]]){
    const a=edit(base,q=>first(q).events.push(cc(77,.5,number)));
    const b=edit(base,q=>q.tracks[1].events.push(cc(77,.5,number)));
    const r=S.merge(base,a,b);
    assert.equal(r.conflicts.length,0);assert.equal(r.score.tracks.flatMap(t=>t.events).length,expected);
  }
});

test('控制点移轨与改值同时发生，选择改值后不能保留移轨旧值并覆盖实际播放',()=>{
  const p=seed();first(p).events.push(cc(64));
  const base=S.capture(p);
  const moved=edit(base,q=>q.tracks[1].events.push(first(q).events.pop()));
  const changed=edit(base,q=>first(q).events[0].value=85);
  for(const flip of [true,false]){
    const a=flip?moved:changed,b=flip?changed:moved;
    const {conflicts}=S.merge(base,a,b);
    assert.equal(conflicts.length,1);
    for(const wantEdit of [true,false]){
      const decision=wantEdit===flip?'incoming':'local';
      const merged=S.merge(base,a,b,{[conflicts[0].id]:decision});
      assert.equal(merged.conflicts.length,0);
      assert.equal(merged.score.tracks.flatMap(t=>t.events).filter(e=>e.beat===.5).length,1);
      assert.equal(audible(merged.score),wantEdit?85:64);
    }
  }
});

test('同一控制点同时移到两个新轨需整体核对，不伪造新身份造成重复发声',()=>{
  const p=seed();first(p).events.push(cc(64));p.tracks.push(P.track('0:24',2));
  const base=S.capture(p);
  const a=edit(base,q=>q.tracks[1].events.push(first(q).events.pop()));
  const b=edit(base,q=>q.tracks[2].events.push(first(q).events.pop()));
  const r=S.merge(base,a,b);
  assert.equal(r.conflicts[0]?.id,'$document');
  const chosen=S.merge(base,a,b,{$document:'incoming'});
  assert.equal(chosen.conflicts.length,0);assert.deepEqual(chosen.score,b);
});

test('恢复原工程 · 原关联编辑基准、撤销、练习倍率和录音工具归属保持隔离',()=>{
  const p=P.create(),t=first(p);
  t.clips=[0,2].map(start=>({start,end:start+1,name:'cell',link:'pair'}));
  t.notes=[0,2].map(startTime=>({midiNote:60,velocity:75,startTime,endTime:startTime+.5}));
  const s=engine(p);s.setPracticeRate(.72);s.position=.22;s.documentRef.draft='local-only';
  const original=s.documentRef,history=s.undoList,links=s.linkState;
  let current=original,held=false;
  s.recordTools={cancelHeld(){},document(ref){if(current!==ref){current=ref;held=false;}}};
  const work=new Working(s);
  for(let i=0;i<2;i++){
    work.open(S.capture(seed()));held=true;
    assert.equal(s.practiceRate,1);
    assert.equal(current,s.documentRef);assert.notEqual(current,original);
    work.restore();
    assert.equal(s.documentRef,original);assert.equal(s.documentRef.draft,'local-only');
    assert.equal(s.undoList,history);assert.equal(s.linkState,links);
    assert.equal(current,original);assert.equal(held,false);
    assert.equal(s.practiceRate,.72);assert.equal(s.position,.22);
  }
  first(s.p).notes[0].velocity=98;s.commit();
  assert.deepEqual(s.current.clips.map(c=>c.link),['pair','pair']);
  assert.deepEqual(s.current.notes.map(n=>n.velocity),[98,98]);
  s.history();
  assert.deepEqual(s.current.notes.map(n=>n.velocity),[75,75]);
});

test('真实副本协议 · 冲突中来宾再次写入曲线和独立字段，断开后以新身份继续',()=>{
  const a=engine(privateProject()),b=engine(P.create()),wa=new Working(a),wb=new Working(b);
  const source=S.copy(a.p),shared=S.capture(source,true);
  wa.open(S.localize(shared,source));
  const toHost=[],toGuest=[];
  const deliver=(replica,arr)=>{while(arr.length)replica.receive(arr.shift());};
  const host=new L.Replica(true,m=>toGuest.push(m),score=>wa.apply(score));
  const guest=new L.Replica(false,m=>toHost.push(m),score=>wb.current?wb.apply(score):wb.open(S.localize(score)));
  host.start(shared);deliver(guest,toGuest);
  first(a.p).events.push(cc(60));a.commit();host.publish(wa.read());
  b.p.tracks[1].events.push(cc(84));b.commit();guest.publish(wb.read());
  deliver(host,toHost);deliver(guest,toGuest);
  assert.ok(host.pending&&guest.waiting);
  b.p.tracks[1].events.at(-1).value=111;b.p.bpm=94;b.commit();guest.publish(wb.read());
  deliver(host,toHost);
  assert.equal(host.pending.conflicts[0].incoming.value,111);
  host.resolve({[host.pending.conflicts[0].id]:'incoming'});
  assert.doesNotMatch(JSON.stringify(toGuest),/Lab Router|sf-local-bank|private bank/);
  deliver(guest,toGuest);
  assert.deepEqual(host.head.score,guest.head.score);assert.equal(audible(a.p),111);assert.equal(audible(b.p),111);
  assert.equal(a.p.bpm,94);
  const resumed=new L.Replica(true,()=>{},()=>{});resumed.start(wa.read());
  assert.notEqual(resumed.head.id,host.head.id);assert.notEqual(resumed.head.project,host.head.project);
  assert.equal(audible(resumed.head.score),111);
  assert.equal(a.p.velocityProfiles.length,2);assert.equal(b.p.velocityProfiles.length,1);
  wa.restore();wb.restore();
});

test('旧文件快照 · 只在文件入口迁移外部音色力度标识，不降低实时消息的验证',async()=>{
  const D=require('../js/sync-store');
  const original=S.revision(S.capture(privateProject()));
  const prior=S.copy(original);
  prior.score.velocityProfiles.unshift({_km:S.token(),fontId:'sf-local-bank',patch:'0:0',points:[2,30,60,88,120]});
  const body=JSON.stringify(prior);
  assert.throws(()=>S.decode(body),/schema/);
  const loaded=await D.readFile({size:body.length,text:async()=>body});
  assert.deepEqual(loaded,original);
  assert.doesNotMatch(S.encode(loaded),/sf-local-bank/);
  prior.score.tracks[0].fontName='outside the exception';
  await assert.rejects(()=>D.readFile({size:body.length,text:async()=>JSON.stringify(prior)}),/schema/);
});

test('直连状态 · 已确认会话短暂断开后恢复，持续中断只关闭一次，无新候选或重连服务',()=>{
  // Deterministic timers and an explicitly fake local transport. No native
  // RTCPeerConnection, real address, network discovery or device involved.
  const timers=new Map(),notices=[],send=[],options=[];
  let counter=0,instances=0,closes=0;
  class PC{
    constructor(cfg){options.push(cfg);instances++;}
    createDataChannel(label,cfg){
      return {...cfg,label,readyState:'connecting',close(){},send(text){send.push(text);}};
    }
    close(){closes++;}
  }
  const ctx={module:{exports:{}},require:name=>{assert.equal(name,'./sync-core');return S;},
    setTimeout:(fn,ms)=>{timers.set(++counter,{fn,ms});return counter;},clearTimeout:id=>timers.delete(id)};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/sync-link.js'),'utf8'),ctx);
  const Direct=ctx.module.exports.Direct;
  const link=new Direct(true,{interrupted:lost=>notices.push(lost),close:reason=>notices.push(reason)},PC);
  link.channel.readyState='open';link.channel.onopen();link.pair.ready=true;
  const state=(value,ice=value)=>{
    Object.assign(link.pc,{connectionState:value,iceConnectionState:ice});
    link.pc.onconnectionstatechange();link.pc.oniceconnectionstatechange();
  };
  state('disconnected');
  assert.deepEqual(notices,[true]);assert.equal(timers.size,1);assert.equal(link.closed,false);
  state('connected','completed');
  assert.deepEqual(notices,[true,false]);assert.equal(timers.size,0);
  state('disconnected');
  const timeout=[...timers.values()][0];assert.equal(timeout.ms,20000);
  timeout.fn();state('failed');link.close();
  assert.equal(timers.size,0);assert.deepEqual(notices,[true,false,true,'connection']);
  assert.equal(instances,1);assert.equal(closes,1);assert.equal(send.length,0);
  assert.deepEqual(JSON.parse(JSON.stringify(options)),[{iceServers:[],bundlePolicy:'max-bundle'}]);
});
