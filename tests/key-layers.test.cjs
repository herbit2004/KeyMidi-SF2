'use strict';
// All events are synthetic. Inspect the actual byte stream so a reader
// with the same pairing convention as the exporter cannot hide a failure.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const X=require('../js/midi-export');
const read=wire=>M.read(wire,'Layer test').project;
const open=(p,options={})=>X.prepare(p,{type:'1',mode:'all',keepSysex:true,separateKeys:true,...options});
const on=(b,v,key=60,c=0)=>[b,144|c,key,v],up=(b,v,key=60,c=0)=>[b,128|c,key,v];
const cc=(b,k,v,c=0)=>[b,176|c,k,v];
const pair=[on(0,80),on(12,97),up(24,10),up(36,21)];
const wire=async job=>job.write().arrayBuffer();

function keys(raw){
  const ports=new Map(),held=new Map(),notes=[];
  for(const {track,tick,status,meta,data:[k,v]} of scan(raw)){
    if(meta===33)ports.set(track,k);
    if(status>>4!==8&&status>>4!==9)continue;
    const ch=status&15,port=ports.get(track)||0,id=[track,port,ch,k].join('/');
    if(status>>4===9&&v){
      assert.ok(!held.has(id),'second press before release in '+id);
      held.set(id,[port,ch,k,tick,v]);
    }else{
      assert.ok(held.has(id),'release on another track '+id);
      notes.push([...held.get(id),tick,v]);held.delete(id);
    }
  }
  assert.equal(held.size,0);
  return notes.sort((a,b)=>a[4]-b[4]);
}

test('Repeated keys can share an extra file track without a new channel or controller copy',async()=>{
  const original=smf([[],[[0,255,3,1,65],[0,192,26],cc(0,11,94),...pair,
    on(48,82,67),on(56,99,67),up(72,40,67),up(84,51,67)]]);
  const p=read(original),before=JSON.stringify(p);
  const normal=open(p,{separateKeys:false});
  assert.equal(normal.view.stacked.active,false);
  assert.deepEqual(await wire(normal),original);
  const job=open(p),out=await wire(job);
  assert.equal(job.view.stacked.count,2);assert.equal(job.view.stacked.active,true);
  assert.equal(new DataView(out).getUint16(10),3);
  assert.deepEqual(keys(out),[[0,0,60,0,80,24,10],[0,0,67,48,82,72,40],
    [0,0,60,12,97,36,21],[0,0,67,56,99,84,51]]);
  assert.deepEqual(scan(out).filter(e=>e.status===192||e.status===176||e.meta===3),
    scan(original).filter(e=>e.status===192||e.status===176||e.meta===3));
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual(await wire(open(read(out))),out);
  const flat=open(p,{type:'0'});
  assert.equal(flat.view.stacked.active,false);
  assert.equal(new Uint8Array(await wire(flat))[9],0);
});

test('Three simultaneous drums keep their port, velocities and channel 10 through a worker round trip',async()=>{
  const p=read(smf([[[0,255,33,1,7],on(2,81,38,9),on(2,82,38,9),on(4,83,38,9),
    up(9,10,38,9),up(10,11,38,9),up(11,12,38,9)]]));
  const {midiFile,...data}=p;
  const options={type:'1',mode:'all',separateKeys:true};
  const job=X.unpack(structuredClone(X.pack(p,options,{data:JSON.stringify(data),midiFile})));
  assert.equal(job.view.stacked.count,2);
  const out=await wire(job);
  assert.deepEqual(keys(out),[[7,9,38,2,81,9,10],[7,9,38,2,82,10,11],[7,9,38,4,83,11,12]]);
  const zip=open(p,{type:'zip'});
  const bytes=await zip.write(['Kit']).arrayBuffer(),view=new DataView(bytes);
  const start=30+view.getUint16(26,true)+view.getUint16(28,true);
  assert.deepEqual(keys(bytes.slice(start,start+view.getUint32(18,true))),keys(out));
});

test('Layer occupancy uses note-off order and does not include a sustain tail',async()=>{
  const a=read(smf([[cc(0,64,127),on(0,80),up(12,10),on(12,97),up(36,21),cc(72,64,0)]]));
  assert.equal(open(a).view.stacked,undefined);
  const b=read(smf([[cc(0,64,127),on(0,80),on(12,97),up(12,10),up(36,21),cc(72,64,0)]]));
  assert.deepEqual(keys(await wire(open(b))),[[0,0,60,0,80,12,10],[0,0,60,12,97,36,21]]);
});

test('An overlapping note around a program change cannot be rejoined by the tie resolver',async()=>{
  const p=read(smf([[on(0,80),on(0,90,65),on(2,91,65),up(8,7,65),on(12,97),[12,192,4],
    on(12,93,65),up(24,10),up(31,21),up(36,41,65),up(48,44,65)]]));
  for(const preserve of [true,false]){
    if(!preserve)delete p.midiFile;
    const raw=await wire(open(p));
    assert.equal(keys(raw).length,5);
    const order=scan(raw).filter(r=>r.tick===12&&r.status<240);
    assert.deepEqual(order.map(e=>[e.status,...e.data]),[[144,60,97],[192,4],[144,65,93]]);
  }
});

test('Simultaneous CC84 and CC88 keep the intended attack and release, including opposite tie orders',async()=>{
  for(const k of [84,88])for(const reversed of [true,false]){
    const releases=[up(36,21),up(36,41,65)];
    if(reversed)releases.reverse();
    const p=read(smf([[on(0,80),cc(12,k,33),on(12,97),on(12,73,65),up(24,10),cc(36,88,39),...releases]]));
    const job=open(p);
    assert.ok(job.view.stacked.active);
    const raw=await wire(job);
    assert.equal(keys(raw).length,3);
    const edges=scan(raw).filter(r=>r.status<240).sort((a,b)=>a.tick-b.tick||a.track-b.track);
    assert.deepEqual(edges.filter(x=>x.tick===12).map(e=>e.data),[[k,33],[60,97],[65,73]]);
    assert.deepEqual(edges.filter(x=>x.tick===36).map(e=>e.data),[[88,39],...releases.map(a=>a.slice(2))]);
  }
});

test('Do not leave lyrics under a stale channel prefix after moving an attack',async()=>{
  const p=read(smf([[on(0,80),[5,255,32,1,5],on(12,97),[14,255,5,1,65],up(24,10),up(36,21)]],{format:1}));
  assert.throws(()=>open(p).write(),/独立|文本|前缀|通道/);
});

test('Cross-track releases, channel modes and manager-controlled MPE are not split',async()=>{
  const mpe=[[cc(0,101,0),cc(0,100,6),cc(0,6,1),cc(0,101,127),cc(0,100,127),
    cc(1,66,0),on(3,92,60,1),[4,225,83,75],on(12,97,60,1),cc(12,66,127),
    up(24,42,60,1),up(36,24,60,1),cc(54,66,0)]];
  for(const rows of [[pair.slice(0,2),pair.slice(2)],[[on(0,80),on(2,91),cc(6,123,0)]],mpe]){
    const original=smf(rows,{format:1}),p=read(original),job=open(p);
    assert.ok(job.view.stacked.linked);assert.equal(job.view.stacked.active,false);
    assert.deepEqual(await wire(job),original);
  }
});

test('CC84 and CC88 on an earlier tick still belong to the first matching edge on that port',async()=>{
  for(const n of [84,88])for(const split of [false,true])for(const reverse of [false,true]){
    const controls=[[0,255,33,1,4],cc(11,n,33),cc(35,88,39)];
    const last=[up(36,21),up(36,41,65)];
    if(reverse)last.reverse();
    const notes=[[0,255,33,1,4],on(0,80),on(12,97),on(12,73,65),up(24,10),...last];
    const rows=split?[controls,notes]:[[...notes,...controls.slice(1)].sort((a,b)=>a[0]-b[0])];
    const p=read(smf(rows,{format:1})),out=await wire(open(p));
    assert.equal(keys(out).length,3);
    const stream=scan(out).filter(e=>e.status<240).sort((a,b)=>a.tick-b.tick||a.track-b.track);
    for(const [k,value,pitch,velocity] of [[n,33,60,97],[88,39,...last[0].slice(2)]]){
      const index=stream.findIndex(x=>x.status===176&&x.data[0]===k&&x.data[1]===value);
      assert.ok(index>=0);
      assert.deepEqual(stream[index+1].data,[pitch,velocity]);
    }
  }
});

test('An ordinary release before an unranked program change stays ahead of the new press',async()=>{
  for(const control of [[192,4],[176,0,4],[176,67,127],[176,74,58]]){
    const original=smf([[...pair,[36,...control],on(36,83,65),up(48,12,65)]],{format:1});
    const raw=await wire(open(read(original)));
    assert.equal(keys(raw).length,3);
    assert.deepEqual(scan(raw).filter(r=>r.tick===36&&r.status<240).map(r=>[r.status,...r.data]),
      [[128,60,21],control,[144,65,83]]);
  }
});
