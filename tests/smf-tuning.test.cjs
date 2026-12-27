'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const X=require('../js/expression'),R=require('../js/midi-region');
const {wire}=require('../tools/library-audit.cjs');
const cc=(beat,number,value,rank)=>({beat,type:'cc',number,value,...(rank?{midiOrder:[beat,rank]}:{})});
const bend=(beat,value)=>({beat,type:'bend',value});
const rpn=(beat,id,msb,lsb)=>[cc(beat,101,0),cc(beat,100,id),cc(beat,6,msb),...(lsb==null?[]:[cc(beat,38,lsb)])];
const note=(startTime=0,midiNote=62)=>({midiNote,startTime,endTime:startTime+1,velocity:83,release:28});
const part=(detune,o={})=>P.track('0:0',0,{channel:3,notes:[note()],detune,...o});
const doc=(...tracks)=>({...P.create(),tracks});
const mix=(p,o={})=>M.exchange(p,{mix:true,...o}).project;
const read=(p,f)=>M.read(M.write(p,f).buffer,'Round trip').project;
const lane=(p,t=p.tracks.find(t=>t.notes.length))=>E.compile(p,false).lanes.get(t);
const cents=st=>st.coarse*100+st.fine;
const near=(a,b,eps=.00611)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);

test('Wire data · fine tuning on both sides of concert pitch preserves note, bend, pressure and raw output',()=>{
  for(const d of [-100,-50,-2,-1,1,2,50,99,100])for(const f of [0,1]){
    const p=doc(part(d,{events:[bend(0,-127),cc(.25,64,127),{beat:.5,type:'poly',number:62,value:12},cc(1.25,64,0)]}));
    const before=JSON.stringify(p),out=mix(p),q=read(out,f);
    assert.equal(out.tracks[0].detune,0);
    const seq=wire(M.write(out,f)).events,raw=M.write(p,f);
    const fine=Math.round(d*8192/100)+8192;
    if(d<100)assert.deepEqual(seq.filter(r=>r[2]===11&&[101,100,6,38].includes(r[3])).map(r=>r.slice(3)),
      [[101,0],[100,1],[6,fine>>7],[38,fine&127],[101,127],[100,127]]);
    assert.deepEqual(seq.filter(r=>r[2]===9||r[2]===10||r[2]===14),wire(raw).events.filter(r=>r[2]===9||r[2]===10||r[2]===14));
    const st=lane(q).at(.75);near(cents(st),d);assert.equal(st.bend,-127);
    assert.equal(st.cc[100],127);assert.equal(st.cc[101],127);
    assert.deepEqual(M.write(M.exchange(p).project,f),raw);
    assert.deepEqual(M.write(mix(p,{tuning:false}),f),raw);
    assert.equal(JSON.stringify(p),before);
  }
});
test('Original RPN, NRPN, semitone carry and later partial writes remain independent on a sounding channel',()=>{
  for(const offset of [36,-36]){
    const events=[...rpn(0,0,12,35),...rpn(.25,1,120,61),cc(.5,38,5),
      ...rpn(.75,2,69),...rpn(1,1,2,93),cc(1.25,6,102),
      cc(1.5,99,1),cc(1.5,98,10),cc(1.5,6,73),cc(1.5,38,83),cc(1.5,96,0),
      bend(1.75,333),cc(2,121,0),...rpn(2.25,2,63),...rpn(2.5,1,64,0)];
    const p=doc(part(0,{notes:[],events,midiSource:1}),part(offset,{midiSource:2,notes:[{...note(),endTime:3}]}));
    const before=JSON.stringify(p),original=lane(p);
    for(const f of [0,1]){
      const q=read(mix(p),f),dest=lane(q);
      for(let at=0;at<=3;at+=.125){
        const a=original.at(at),b=dest.at(at);
        near(cents(b),cents(a)+offset);
        assert.equal(b.bend,a.bend);assert.equal(b.range,a.range);
      }
      assert.deepEqual(q.tracks.flatMap(t=>t.events.filter(e=>e.beat===1.5).map(e=>[e.number,e.value])),
        [[99,1],[98,10],[6,73],[38,83],[96,0]]);
    }
    assert.equal(JSON.stringify(p),before);
  }
});
test('A same-tick tuning change after an attack remains on the original side of the note',()=>{
  const p=doc(part(11,{notes:[{...note(),onOrder:[0,3]}],events:[cc(0,101,0,1),cc(0,100,1,2),cc(0,6,88,4),cc(0,38,11,5)]}));
  for(const f of [0,1]){
    const orig=read(p,f);orig.tracks[0].detune=11;
    const q=read(mix(orig),f),n=q.tracks[0].notes[0],l=lane(q);
    near(cents(l.at(0,n.onOrder)),11);near(cents(l.at(.01)),11+cents(lane(orig).at(.01)));
  }
});
test('Channel isolation · shared controls once, distinct file ports and separate ZIP tunings',()=>{
  const a=part(-2),b=part(-2,{notes:[note(.1,70)]});
  const p=doc(a,b),out=mix(p);
  assert.equal(out.tracks.flatMap(t=>t.events).filter(e=>e.number===38).length,1);
  b.detune=2;
  assert.throws(()=>mix(p),/微调/);
  assert.doesNotThrow(()=>mix(p,{tuning:false}));
  const rows=R.exportParts(p,{mix:true});
  assert.deepEqual(rows.map(r=>Math.round(cents(lane(read(r.project,1)).at(.5)))),[-2,2]);
  b.midiPort=2;
  assert.throws(()=>M.write(mix(p),0),/多端口/);
  {
    const q=read(mix(p),1);
    assert.deepEqual(q.tracks.filter(t=>t.notes.length).sort((a,b)=>(a.midiPort||0)-(b.midiPort||0)).map(t=>Math.round(cents(lane(q,t).at(.5)))),[-2,2]);
  }
});
test('No wrap beyond both tuning registers, and no conflict from an inaudible channel member',()=>{
  const p=doc(part(100,{events:[...rpn(0,2,127),...rpn(0,1,120,50)]}));
  assert.throws(()=>mix(p),/调音范围/);
  assert.doesNotThrow(()=>mix(p,{tuning:false}));
  const t=part(5,{mute:true});
  const q=read(mix(doc(t,part(-2)),{audible:true}),1);near(cents(lane(q).at(0)),-2);
});
test('Reused MPE member channels receive only the current note tuning',()=>{
  const expr={range:12,points:[{type:'bend',at:0,value:X.up(8192+1024,14)}]};
  const p=doc(part(-12,{notes:[{...note(),expression:expr}]}),part(19,{channel:4,notes:[{...note(2,72),expression:expr}]}));
  const q=mix(p),t=q.tracks.find(t=>t.notes.length);
  assert.equal(t.notes.length,2);
  const l=lane(q,t);
  for(const [at,delta] of [[.125,-12],[2.125,19]]){
    const st=l.at(at);near(cents(st)+st.bend/8192*st.range*100,150+delta,.15);
  }
});
test('Automatic identical instruments may still share a channel after fine tuning is added',()=>{
  const p=doc(...Array.from({length:17},(_,i)=>part(1,{channel:null,notes:[note(i)]})));
  const q=read(mix(p),1);
  assert.equal(q.tracks.flatMap(t=>t.notes).length,17);
  for(const t of q.tracks)if(t.notes.length)near(cents(lane(q,t).at(t.notes[0].startTime)),1);
});

test('Boundary sweep kept channel tuning to one half LSB after export, without mutating the editor',()=>{
  const events=[],checkpoints=[];
  for(let i=0;i<128;i++){
    const at=i/4;
    events.push(...rpn(at,1,i,i*59%128),...rpn(at+.125,2,(i*13)%63+32));
    checkpoints.push(at,at+.125);
  }
  const track=part(0,{events,notes:[{...note(),endTime:32}]});
  const p=doc(track),source=lane(p);
  for(const d of [-100,-99,-62,-3,-2,-1,1,2,3,62,99,100]){
    track.detune=d;
    for(const f of [0,1]){
      const play=lane(read(mix(p),f));
      for(const beat of checkpoints)near(cents(play.at(beat)),cents(source.at(beat))+d);
      assert.equal(track.detune,d);
    }
  }
});
