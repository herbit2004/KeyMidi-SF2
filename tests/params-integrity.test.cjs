'use strict';

// One held synthetic pitch. No recordings, soundbank, MIDI endpoint or network.
// Independent byte reader checks the wire before the editor reads it back.
const {test}=require('node:test'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const root=path.join(__dirname,'..');
const load=name=>require(require('node:path').join(root,'js',name));
const P=global.Project=load('project'),E=P.events,M=global.Midi=load('midi');
const R=load('midi-region'),S=load('session'),Port=load('devices'),C=load('curve-tools'),Mod=load('sf-mod');
const cc=(beat,number,value)=>({type:'cc',number,value,beat});
const apply=(messages,st=E.state(true))=>messages.reduce((s,[k,v],i)=>E.apply(s,cc(i/96,k,v)),st);
const score=(pairs,ch=2)=>M.read(smf([[...pairs.map(([k,v],i)=>[i,176|ch,k,v]),[96,144|ch,60,83],[576,128|ch,60,20]]]),'fixture').project;
const session=p=>new S({silence(){}},()=>{},()=>{},p);
const chase=(p,beat=.75)=>{
 const s=session(p),out=[],port=new Port({send:d=>out.push(d.slice()),clear(){}});
 port.prepare(s);port.seek(beat,8);assert.equal(out.length,0);port.schedule(beat,0,s.timing,0);return out;
};
const controls=list=>list.filter(m=>m[0]>>4===11).map(m=>m.slice(1));
const params=list=>controls(list).filter(([k])=>[6,38,96,97,98,99,100,101].includes(k));
const rpn=id=>[[101,0],[100,id]],nrpn=(h,l)=>[[99,h],[98,l]],absolute=(msb,lsb)=>[[6,msb],...(lsb==null?[]:[[38,lsb]])];
const lane=p=>E.compile(p).lanes.get(p.tracks[0]);

const X=load('expression'),U=load('midi2'),Ink=load('note-ink'),B=load('global-time'),T=load('techniques');
const near=(a,b,delta=1e-9)=>assert(Math.abs(a-b)<delta,a+' / '+b);
const round=(p,f)=>M.read(M.write(p,f).buffer,'Round trip').project;
const variants=p=>[p,P.parse(JSON.parse(P.json(p))),round(p,0),round(p,1),U.read(U.write(p)).project];
const note=(startTime=0,endTime=4)=>({startTime,endTime,midiNote:60,velocity:81});
const unit=(st,k)=>128*(st.cc[k]??0)+(st.cc[k+32]??0);
const stateOf=messages=>apply(controls(messages));
const synthetic=(events,notes=[note()],ppq=96)=>({...P.create(),ppq,bpm:120,tracks:[P.track('0:0',0,{channel:2,events,notes})]});
const list=(beat,pairs)=>pairs.map(([k,v])=>cc(beat,k,v));
const setup=[...rpn(0),...absolute(2,99),[96,127],...rpn(1),...absolute(64,127),[96,0],
  ...rpn(2),[6,66],[97,64],...nrpn(5,14),...absolute(83,71)];
const ready=st=>{
  assert.equal(st.range,3,'2.99 semitones + 1 cent');
  assert.equal(st.fine,128*100/8192,'fine tune 64/127 + 1 unit');
  assert.equal(st.coarse,1,'66 minus one semitone');
};
test('RP-018 · independent RPN units, ignored dummy byte, borrow, carry, saturation and zero',()=>{
  for(const value of [0,1,63,64,127]){
    ready(apply(setup.map(([k,v])=>[k,k===96||k===97?value:v])));
    const st=apply([...rpn(0),...absolute(2,0),[97,value]]);
    assert.equal(st.range,1.99);
    assert.equal(apply([[96,value]],st).range,2);
    assert.equal(apply([...rpn(1),...absolute(64,0),[97,value]]).fine,-100/8192);
    assert.equal(apply([...rpn(2),[6,64],[38,127],[97,value]]).coarse,-1);
  }
  const add=[[96,3],[96,0]],sub=[[97,99],[97,1]];
  for(const [id,key,min,max,lo] of [[0,'range',0,127.99,99],[1,'fine',-100,8191*100/8192,127],[2,'coarse',-64,63,0]]){
    assert.equal(apply([...rpn(id),...absolute(0,0),...sub])[key],min);
    assert.equal(apply([...rpn(id),...absolute(127,lo),...add])[key],max);
  }
  assert.equal(apply([...rpn(0),...absolute(127,127)]).range,127.99);
  const st=apply([...rpn(0),...absolute(0,0)]);
  for(let n=0;n<12799;n++)E.apply(st,cc(1,96,n&127));
  assert.equal(st.range,127.99);
  near(Mod.evaluate({},Object.assign(st,{bend:-8192}),60,90)[59],-12799);
  for(let n=0;n<12799;n++)E.apply(st,cc(2,97,n&127));
  assert.equal(st.range,0);
});

test('Selector halves survive family changes. A new MSB clears a stale LSB, CC121 clears the address but preserves tuning',()=>{
  const st=apply([...rpn(0),...absolute(12,58),[6,2],...rpn(1),...absolute(64,118),[6,64],
    ...nrpn(5,14),[6,49],[100,2],[6,67],[98,7],[6,62],[38,99]]);
  assert.deepEqual([st.range,st.fine,st.coarse],[2,0,3]);
  assert.deepEqual([...st.absolute.nrpn],[[5*128+14,[49]],[5*128+7,[62,99]]]);
  const changed=E.rangeEvents(.75,11.05,st);
  for(const e of changed)E.apply(st,e);
  assert.equal(st.range,11.05);assert.equal(st.selector,'nrpn');
  assert.deepEqual([st.cc[101],st.cc[100],st.cc[99],st.cc[98]],[0,2,5,7]);
  apply([[101,0],[97,123]],st);assert.equal(st.coarse,2);
  apply([[121,0],[6,64],[100,1],[6,98]],st);
  assert.equal(st.cc[101],undefined);assert.equal(st.cc[99],undefined);
  assert.deepEqual([st.range,st.fine,st.coarse],[11.05,0,2]);
  apply([[101,0],[6,63],[38,127],[97,11]],st);
  assert.equal(st.fine,-2*100/8192);
  apply([[101,127],[100,127],[6,8],[38,99],[97,1]],st);
  assert.equal(st.fine,-2*100/8192);
});

test('14-bit local modulation, note shapes, 7-bit legacy values and reset agree',()=>{
  for(let v=0;v<128;v++){
    const st=apply([[1,v],[10,v],[11,v],[7,v]]);
    assert.equal(Mod.source(0x81,st),v/127);
    assert.equal(Mod.source(0x28a,st),(v-64)/64);
    assert.equal(Ink.capture(st,60,0).gain,(v/127)*(v/127));
  }
  const st=apply([[1,36],[33,27],[7,59],[39,53],[10,64],[42,64],[11,81],[43,127],[22,18],[54,51]]);
  const values=Mod.evaluate({},st,60,80);
  near(values[6],50*(36*128+27)/16383);
  near(values[17],500*64/8192);
  near(Mod.source(128+22,st),(18*128+51)/16383);
  const ink=Ink.capture(st,60,0);
  near(ink.gain,(59*128+53)*(81*128+127)/16383**2);
  near(ink.accent,(36*128+27)/16383);
  apply([[7,59],[11,81]],st);
  assert.equal(st.cc[39],undefined);assert.equal(st.cc[43],undefined);
  near(Ink.capture(st,60,0).gain,59*81/127**2);
  apply([[39,99],[43,11],[121,0]],st);
  assert.deepEqual([st.cc[39],st.cc[42],st.cc[33],st.cc[43],st.cc[54]],[99,64,undefined,undefined,undefined]);
  assert.equal(st.cc[11],undefined);assert.equal(st.cc[7],59);
});

test('Checkpoints, all four MIDI projections, byte order, shared controls, port isolation and a real sampler envelope',()=>{
  const voice=vm.runInNewContext(fs.readFileSync(path.join(root,'js/audio.js'),'utf8')+'\nexpressiveVoice',{Project:P,SFMod:Mod});
  const repeated=Array.from({length:95},(_,i)=>[33,i%128]);
  const pairs=[...setup,[1,10],...repeated,[7,55],[39,127],[10,64],[42,96]];
  const events=pairs.map(([k,v],i)=>cc(i/96,k,v));
  events.push({beat:1.5,type:'bend',value:4096},cc(1.75,39,2),cc(2,7,55),cc(2.25,121,0));
  const p=synthetic(events);
  for(const format of [0,1]){
    const rows=scan(M.write(p,format)).filter(e=>e.status===178&&e.tick<pairs.length&&![0,32].includes(e.data[0]));
    assert.deepEqual(rows.map(e=>[e.tick,...e.data]),pairs.map((v,i)=>[i,...v]));
  }
  for(const q of variants(p)){
    const l=lane(q);
    for(const beat of [1.2,1.5,1.99,2.1,2.5])ready(l.at(beat));
    near(l.at(1.5).cc[39],127);assert.equal(l.at(2.1).cc[39],undefined);
    const env=l.expression(0,3,b=>b);
    const param=()=>{const steps=[];return {steps,value:1,setValueAtTime:(v,t)=>steps.push([t,v]),setTargetAtTime:(v,t)=>steps.push([t,v])};};
    const pan=param(),rate=param(),gain=param(),base={pan:0};
    voice({currentTime:0,createGain:()=>({gain})},{playbackRate:rate},{pan,connect(){}},
      null,base,null,{update(){}},{key:60,raw:60,velocity:81,at:0,base,expression:env,values:Mod.evaluate(base,env.initial,60,81),wet:false});
    const at=(p,b)=>p.steps.findLast(([t])=>t<=b)?.[1];
    near(at(rate,1.5),2**((150+100+128*100/8192)/1200));
    near(at(rate,2.5),2**((100+128*100/8192)/1200));
    assert(at(gain,1.75)<at(gain,1.5));assert(at(pan,1.5)>0);
    const calls=[],late=l.expression(0,3,b=>b,null,false,true);
    assert.equal(typeof late.timeline,'function');
    late.timeline((st,time)=>calls.push([time,st.range,st.cc[39]]))(1.55,2.1);
    assert.deepEqual(calls[0],[1.55,3,127]);assert.equal(calls.at(-1)[2],undefined);
  }
  const other=P.track('0:0',1,{channel:2,events:[],notes:[note(1,3)]});
  const separate=P.track('0:0',2,{channel:2,midiPort:1,events:[cc(0,7,89)],notes:[note(1,3)]});
  p.tracks.push(other,separate);
  const lanes=E.compile(p).lanes;
  assert.equal(lanes.get(other),lanes.get(p.tracks[0]));ready(lanes.get(other).at(1.5));
  assert.equal(lanes.get(separate).at(1.5).range,2);
});

test('Physical seek and stop · restoration is absolute, bounded to owned dimensions, never relative or zone setup',()=>{
  const pairs=[...setup,...nrpn(7,4),[6,83],[96,127],...rpn(6),[6,8],
    [100,1],...nrpn(7,9),[6,41],[38,1],[7,39],[39,89],[7,41],[11,88],[43,19],[10,64],[42,74]];
  const p=score(pairs);
  for(const q of variants(p)){
    const data=chase(q),resumed=stateOf(data);
    ready(resumed);
    assert.equal(resumed.cc[39],undefined);assert.equal(resumed.cc[43],19);assert.equal(resumed.cc[42],74);
    assert.equal(resumed.selector,'nrpn');assert.equal(resumed.cc[100],1);
    assert.deepEqual([...resumed.absolute.nrpn],[[654,[83,71]],[905,[41,1]]]);
    assert(!params(data).some(([k,v])=>[96,97].includes(k)||k===100&&v===6));
    apply([[101,0],[6,64]],resumed);assert.equal(resumed.fine,0);
  }
  const relative=score([...rpn(0),[96,59],...rpn(1),[38,17],...rpn(2),[97,20],...nrpn(0,12),[96,0]]);
  assert(!params(chase(relative)).some(([k])=>[6,38,96,97].includes(k)));
  const data=[],port=new Port({send:d=>data.push(d.slice()),clear(){}});
  const send=list=>list.forEach(([k,v])=>port.send([178,k,v]));
  send([...setup,[121,0],...nrpn(0,0),[6,88],[38,25]]);
  data.length=0;port.stop();
  assert.deepEqual(params(data),[...rpn(0),...absolute(2,0),...rpn(1),...absolute(64,0),...rpn(2),[6,64],[101,127],[100,127]]);
  assert(!controls(data).some(([k])=>k===121));
  send([...rpn(1),...nrpn(0,0),[6,20],[101,0],[6,66]]);
  data.length=0;port.stop();
  assert.deepEqual(params(data),[...rpn(1),...absolute(64,0),[101,127],[100,127]]);
  send([...nrpn(0,0),[6,61],[38,92],[96,127]]);
  data.length=0;port.stop();assert.deepEqual(params(data),[]);
});

test('Region chase · omit orphan operations, preserve packets anchored by an MSB, restore the inactive address',()=>{
  const first=[...rpn(2),[6,66],...nrpn(3,9),[96,2],[98,4],[38,17],[98,8],[6,27],[38,63],[97,81]];
  const p=score(first),t=p.tracks[0];
  t.events.push(cc(2,101,0),cc(2,6,67));
  const before=JSON.stringify(p),q=R.cut(p,{start:1.5,end:4});
  assert.match(q.regionWarnings.join(''),/CC6/);
  const data=q.tracks.flatMap(t=>t.events).filter(e=>!e.beat&&e.type==='cc').map(e=>[e.number,e.value]);
  assert.deepEqual(data.filter(([k])=>[96,97,38].includes(k)),[[38,63],[97,81]]);
  for(const target of [q,round(q,0),round(q,1)]){
    assert.equal(lane(target).at(.1).coarse,2);
    assert.equal(lane(target).at(.6).coarse,3);
    assert.equal(lane(target).at(.1).selector,'nrpn');
  }
  assert.equal(JSON.stringify(p),before);
  const clean=R.cut(score([...nrpn(3,9),[96,0],[6,49],[38,4],[6,39]]),{start:1.25,end:3});
  assert.equal(clean.regionWarnings,undefined);
  const valid=clean.tracks[0].events.filter(e=>[6,38,96,97].includes(e.number));
  assert.deepEqual(valid.map(e=>[e.number,e.value]),[[6,39]]);
});

test('A 14-bit ramp rewrites both owners on the output tick grid, preserves unrelated events and undoes as one edit',()=>{
  for(const ppq of [1,7,24,96,9600]){
    const p=synthetic([cc(0,7,64),cc(.1,11,25),cc(1,7,9),cc(2,7,24)],[],ppq);
    const main=P.track('0:0',1,{channel:2,events:[cc(0,39,3),cc(.5,39,5),cc(1,39,1),cc(2,39,71)],notes:[note()]});
    const other=P.track('0:8',2,{channel:3,events:[cc(.25,7,127),cc(.25,39,66)]});
    p.tracks.push(main,other);const s=session(p),before=s.snapshot().data;
    for(const k of [0,6,32,38,96,97,100,101,121])assert.equal(C.pairRamp(s,main,k,0,1,45,68),false);
    assert.equal(C.pairRamp(s,main,7,0,.1/ppq,345,16383),false);
    assert.equal(C.pairRamp(s,main,7,0,1,513,16383,'smooth'),true);s.commit();
    const check=q=>{
      const t=q.tracks.find(t=>t.channel===2&&t.notes.length),l=E.compile(q).lanes.get(t);
      const samples=l.events.filter(e=>e.type==='cc'&&[7,39].includes(e.number)&&e.beat<=1);
      assert.equal(samples.length,2*(1+Math.min(16,ppq)));
      for(let i=0;i<samples.length;i+=2){
        const a=samples[i],b=samples[i+1];
        assert.deepEqual([a.number,b.number],[7,39]);assert.equal(a.beat,b.beat);
        const x=a.beat;
        assert.equal(unit(l.at(x),7),Math.round(513+15870*x*x*(3-2*x)));
      }
      assert.equal(l.at(1).cc[11],25);assert.equal(unit(l.at(2),7),24*128+71);
      assert.equal(unit(E.compile(q).lanes.get(q.tracks.find(t=>t.channel===3)).at(1),7),127*128+66);
    };
    for(const q of variants(p))check(q);
    s.history();assert.equal(s.snapshot().data,before);s.history(true);check(s.p);
  }
});

test('Lower lane above upper lane · clipboard, move and clear points follow the source order',()=>{
  const p=synthetic([cc(0,7,52),cc(0,39,56),cc(.5,39,114),cc(1,7,83),cc(1.5,39,93)]);
  const s=session(p),t=s.current,rows=C.points(s,t,['cc:39','cc:7']),row=rows.get('cc:39');
  assert.deepEqual(row.map(e=>[e.beat,e.value,!!e.reset]),[[0,56,false],[.5,114,false],[1,0,true],[1.5,93,false]]);
  const selected=[...rows.values()].flat();
  const block=C.copy(selected);
  assert.equal(block.length,5,'do not paste synthetic reset markers');
  C.write(s,t,[],C.paste(block,2,p.ppq));s.commit();
  assert.equal(unit(lane(p).at(2),7),52*128+56);
  const originals=selected.filter(x=>!x.reset);
  C.write(s,t,originals,C.transform(originals,{time:4,ppq:p.ppq}));s.commit();
  for(const v of variants(p)){
    const l=lane(v);
    assert.equal(unit(l.at(4),7),52*128+56);assert.equal(unit(l.at(5),7),83*128);
  }
});

test('Mixed and ZIP outputs transform all 14 bits and emit a new high byte when only the low input changed',()=>{
  const p=synthetic([cc(0,7,55),cc(0,10,63),cc(1,7,0),cc(2,7,113)],[]);
  const owner=p.tracks[0];
  owner.mute=true;
  const main=P.track('0:0',1,{channel:2,level:.25,pan:.25,notes:[note()],events:[
    cc(0,39,127),cc(0,42,115),cc(.5,39,1),cc(.5,42,1),cc(1,39,77),cc(2,39,116)]});
  p.tracks.push(main);
  for(const level of [0,.25,1.21]){
    main.level=level;
    const before=JSON.stringify(p),opts={mix:true,audible:level!==0};
    const saved=M.exchange(p,opts);
    const parts=R.exportParts(p,opts).filter(item=>item.source===main);assert.equal(parts.length,1);
    const original=lane(p);
    for(const project of [saved.project,parts[0].project]){
      for(const q of [project,round(project,0),round(project,1)]){
        for(const beat of [0,.5,1,2]){
          const st=lane(q).at(beat),base=original.at(beat);
          assert.equal(unit(st,7),Math.round(unit(base,7)*Math.sqrt(level)));
          assert.equal(unit(st,10),Math.round(unit(base,10)+8191*.25));
          if(level===0)assert.equal(Mod.ccUnit(st.cc,7),0);
        }
      }
    }
    assert.equal(JSON.stringify(p),before);
    for(const f of [0,1])assert.deepEqual(M.write(M.exchange(p).project,f),M.write(p,f));
  }
  const peak=synthetic([cc(0,7,120),cc(0,39,127)]);
  peak.tracks[0].level=1.75;
  const result=M.exchange(peak,{mix:true});
  near(result.volume.factor,16383/((120*128+127)*Math.sqrt(1.75)));
  assert.equal(unit(lane(result.project).at(0),7),16383);
});

test('MIDI clip · retain dependent selector streams as MIDI 1.0 UMP, keep the two CC halves independent',()=>{
  const groups=[[[0,101,0],[0,100,0],[0,6,2],[0,38,99],[.25,96,47]],
    [[0,101,0],[0,100,0],[0,6,12],[.25,6,7]],
    [[0,101,0],[0,100,0],[0,6,2],[0,38,99],[.25,100,2],[.25,6,71],[.5,100,0],[.5,38,43]]];
  for(const [idx,group] of groups.entries()){
    const p=synthetic(group.map(row=>cc(...row)).concat([cc(.75,7,61),cc(.75,39,92)])),out=U.prepare(p);
    const raw=U.unpack(U.write(p)).packets;
    assert.deepEqual(raw.filter(e=>e.words[0]>>>28===2).map(e=>[e.beat,e.words[0]>>8&127,e.words[0]&127]),group);
    assert.equal(raw.filter(e=>e.words[0]>>>20===0x40b).length,2);
    assert(out.warnings.some(m=>m.includes('MIDI 1.0 UMP')));
    const q=U.read(U.write(p)).project;
    for(const v of [q,round(q,0),round(q,1)]){
      const st=lane(v).at(1);
      assert.equal(st.range,[3,7,2.43][idx]);assert.equal(st.coarse,idx===2?7:0);
      assert.equal(unit(st,7),61*128+92);
    }
  }
  const single=synthetic(E.rangeEvents(0,12.75));
  const packet=U.unpack(U.write(single)).packets.find(e=>e.words[0]===0x40220000);
  assert.equal(packet.words[1]>>>18,12*128+75);
  assert.equal(lane(U.read(U.write(single)).project).at(1).range,12.75);
});

test('Mixed UMP channels · native parameters do not hijack a MIDI 1.0 selector. Native CC96 is never a tuning step',()=>{
  const p=synthetic([...list(0,[...rpn(2),[6,66]]),cc(1,6,68),{...cc(1.5,96,64),midi2:0x80000033},cc(2,6,63)]);
  p.tracks[0].umpControls=[{status:2,bank:0,index:0,value:X.up(5*128+11,14),beat:.5}];
  for(const v of variants(p)){
    const l=lane(v);
    assert.equal(l.at(.75).range,5.11);assert.equal(l.at(1).coarse,4);
    assert.equal(l.at(1.5).coarse,4);assert.equal(l.at(2).coarse,-1);
  }
  const raw=U.unpack(U.write(p)).packets.filter(e=>e.words[0]===0x40b26000);
  assert.deepEqual(raw.map(e=>e.words[1]),[0x80000033]);
  assert(M.exchange(p).warnings.some(w=>w.includes('CC96/97')));
  const out=[],s=session(p),port=new Port({send:d=>out.push([...d]),clear(){}});
  port.prepare(s);port.seek(0,4);port.schedule(2.5,0,s.timing,0);
  assert(!params(out).some(([k])=>k===96));assert.equal(stateOf(out).coarse,-1);
});

test('Removing a bar or a temporary articulation cannot leave a stale or missing low byte',()=>{
  const p=synthetic([cc(1,7,88),cc(2,39,115),cc(5,7,88),cc(8.25,39,17)],[note(0,12)]);
  const q=B.edit(p,B.plan(p,{action:'delete',bar:2,count:1})).project;
  for(const v of [q,round(q,0),round(q,1)]){
    const l=lane(v);
    assert.equal(l.at(3.9).cc[39],115);assert.equal(l.at(4).cc[39],undefined);
    assert.equal(l.at(4.5).cc[39],17);
  }
  const piece=synthetic(list(0,[[1,41],[33,57],[11,79],[43,69]]),[note(.25,1.5)]);
  const t=piece.tracks[0],art=T.plan(piece,t,new Set(t.notes),'custom',{mod:73,cc:11,from:33,to:90});
  const after=art.playback.at(1.5);
  assert.equal(unit(after,1),41*128+57);assert.equal(unit(after,11),79*128+69);
});

test('MPE member conversion preserves paired expression, volume and the coarse/fine tuning heard during a bend',()=>{
  const p=synthetic(list(0,[[7,80],[39,91],[11,62],[43,107],...rpn(2),[6,65],...rpn(1),[6,64],[38,8]]));
  const n=p.tracks[0].notes[0];
  n.expression={range:2,points:[{type:'bend',at:.25,value:0xa0000000}]};
  const proposal=X.render(p).project,member=proposal.tracks.find(t=>t.notes.length);
  const st=E.lane(member.events).at(1);
  near(st.bend*st.range/8192,1.5+8/8192,.0005);
  assert.equal(unit(st,7),80*128+91);assert.equal(unit(st,11),62*128+107);
  for(const f of [0,1]){
    const q=round(p,f),t=q.tracks.find(t=>t.notes.length),l=E.compile(q).lanes.get(t);
    const env=l.expression(0,3,b=>b,t.notes[0]);
    assert.equal(unit(env.initial,11),62*128+107);
  }
});

test('An adjacent volume pair is one peak unless a same-tick attack hears the MSB separately',()=>{
  for(const between of [false,true]){
    const p=synthetic([cc(0,7,127),cc(0,39,0)]),t=p.tracks[0];
    t.level=1.01;
    t.events.forEach((e,i)=>e.midiOrder=[0,i*2+1]);
    t.notes[0].onOrder=[0,between?2:4];
    const out=M.exchange(p,{mix:true});
    assert.equal(!!out.volume,between);
    for(const q of [out.project,round(out.project,0),round(out.project,1)]){
      const n=q.tracks[0].notes[0],l=lane(q);
      assert.equal(unit(l.at(.1),7),between?16256:16337);
      assert.equal(l.at(0,n.onOrder).cc[39],between?undefined:81);
    }
  }
});

test('Comp cuts restore incoming absolute tuning, pair order and address without replaying earlier parameter steps',()=>{
  const {Comping}=load('record-plus'),Take=load('takes');
  const t=P.track('0:0',0,{channel:2});
  const r={start:0,end:4,choice:0,versions:[
    {name:'A',notes:[note()],events:list(0,[...rpn(2),[6,65],[7,68],[39,103]])},
    {name:'B',notes:[note()],events:[...list(0,[...nrpn(7,6),[6,38],[96,7],...rpn(1),[6,65],[38,127],[96,23],[7,68]]),cc(2.5,38,66)]}
  ]};
  t.takes=[r];Take.apply(t,r,0);
  const c=Comping.open(t,r),rendered=c.render(Comping.paint(c.parts,2,3,1)),l=E.lane(rendered.events);
  assert.equal(l.at(1).coarse,1);assert.equal(l.at(1).cc[39],103);
  assert.equal(l.at(2.25).coarse,0);assert.equal(l.at(2.25).cc[39],undefined);
  assert.equal(l.at(2.25).fine,256*100/8192);assert.equal(l.at(2.75).fine,(256+66)*100/8192);
  assert.equal(l.at(3.125).fine,0);assert.equal(l.at(3.125).coarse,1);assert.equal(l.at(3.125).cc[39],103);
  assert(!rendered.events.some(e=>e.number===96||e.number===97));
});

test('A focused gesture restores the other byte even with an unselected sibling on the release tick',()=>{
  for(const mode of ['absent','before','same','ordered','reset']){
    const events=[cc(0,11,64)];
    if(mode==='before')events.push(cc(0,43,88));
    if(mode==='reset')events.push(cc(0,43,53),cc(1,121,0));
    const n=note(0,1),p=synthetic(events,[n,note(1,2)]);
    const original=cc(1,43,47);
    if(mode==='ordered')original.midiOrder=[1,7];
    if(mode==='same'||mode==='ordered')p.tracks.push(P.track('0:0',1,{channel:2,events:[original]}));
    const s=session(p),t=s.current;
    const prior=Mod.ccUnit(lane(s.p).at(1).cc,11);
    const changed=mode==='absent'?'cc:43':'cc:11';
    const put=[{id:changed,beat:.5,value:12},...C.noteReturns(s,t,new Set([changed]),1)];
    C.write(s,t,[],put);s.commit();
    if(mode==='same'||mode==='ordered')assert.ok(p.tracks[1].events.includes(original));
    for(const v of [p,round(p,0),round(p,1)])near(Mod.ccUnit(lane(v).at(1.1).cc,11),prior);
  }
});
