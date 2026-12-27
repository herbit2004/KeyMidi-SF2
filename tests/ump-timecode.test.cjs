'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const U=require('../js/midi2'),E=P.events;
const {smf}=require('./smf-wire.cjs');
const tempo=(tick,us)=>[tick,255,81,3,us>>>16,us>>>8&255,us&255];
const meter=(tick,n=3,pow=2)=>[tick,255,88,4,n,pow,24,8];
const restore=p=>P.parse(JSON.parse(P.json(p)));
const read=(rows,ppq)=>M.read(smf(rows,{ppq}),'Synthetic clock').project;
const close=(a,b,delta=1e-9)=>assert.ok(Math.abs(a-b)<=delta,a+' vs '+b);

// Inspect actual TPQ, clockstamps, padding and packets independently
// of Midi2.unpack. All source events are synthetic and kept in memory.
function wire(bytes){
  const buf=Buffer.from(bytes);
  assert.equal(buf.toString('ascii',0,8),'SMF2CLIP');
  let ppq=0,tick=0,body=false,padding=0;
  const rows=[];
  for(let pos=8;pos<buf.length;){
    const dc=buf.readUInt32BE(pos);pos+=4;
    assert.equal(dc>>>20,4);
    tick+=dc&0xfffff;
    const w=buf.readUInt32BE(pos),mt=w>>>28;
    const len=[1,1,1,2,2,4,1,1,2,2,2,3,3,4,4,4][mt];
    if(w>>>20===3)ppq=w&65535;
    if(w===0xf0210000)return {ppq,rows,end:tick,padding};
    if(!w)padding++;
    else if(body)rows.push([tick,...Array.from({length:len},(_,j)=>buf.readUInt32BE(pos+j*4))]);
    if(w===0xf0200000){body=true;tick=0;}
    pos+=4*len;
  }
  assert.fail('End of Clip');
}
const volume=(p,k,key=60)=>{
  const t=p.tracks.find(t=>t.notes.some(n=>n.midiNote===key)),n=t.notes.find(n=>n.midiNote===key);
  const cc=E.compile(p,false).lanes.get(t).at(n.startTime,n.onOrder).cc;
  return [cc[k],cc[k+32]];
};
const channel=rows=>rows.filter(x=>[2,4].includes(x[1]>>>28));
const down=([t,w,v])=>[t,w>>>16&255,w>>>8&127,v>>>25];

test('SMPTE SMF 0 and 1 choose an exact grid for coarse/fine changes across adjacent source frames',()=>{
  for(const [division,expected] of [[0xe750,1000],[0xe264,1500]])for(const k of [1,7,10,11]){
    for(const format of [0,1]){
      const a=[[0,176,k,100]],b=[[0,176,k+32,117],[1,176,k,20],[100,144,60,96],[500,128,60,0]];
      const rows=format?[a,b]:[[[0,144,55,81],...a,...b.slice(0,2),[10,128,55,0],...b.slice(2)]];
      const original=smf(rows,{ppq:division}),p=restore(M.read(original,'Source').project),before=JSON.stringify(p);
      const plan=U.prepare(p),bytes=U.pack(plan),clock=wire(bytes);
      assert.equal(p.ppq,480);
      assert.equal(plan.ppq,expected);assert.equal(clock.ppq,expected);
      assert.equal(clock.end,500);assert.equal(clock.padding,0);
      assert.ok(!plan.warnings.some(m=>m.includes('SMPTE')));
      assert.deepEqual(channel(clock.rows).filter(x=>x[1]>>>20===0x40b).map(down),
        [[0,176,k,100],[0,176,k+32,117],[1,176,k,20]]);
      const q=restore(U.read(bytes,'Clip').project);
      assert.deepEqual(volume(q,k),[20,undefined]);
      for(const f of [0,1]){
        const r=M.read(M.write(M.expressionPlan(q,{mode:'basic'}).project,f).buffer,'Again').project;
        assert.deepEqual(volume(r,k),[20,undefined]);
      }
      assert.equal(JSON.stringify(p),before);
      assert.deepEqual(Buffer.from(M.write(p,format)),Buffer.from(original));
    }
  }
});

test('Four frame rates and a tempo map preserve elapsed time, different rests and the note’s real key-up',()=>{
  for(const code of [-24,-25,-29,-30]){
    const rate=(code===-29?30000/1001:-code)*80;
    const p=read([[tempo(0,500000),tempo(33,750000),meter(81),[305,255,47,0]],
      [[1,144,60,87],[24,176,64,127],[45,128,60,25],[70,176,64,0],[104,255,47,0]]],(code&255)<<8|80);
    const plan=U.prepare(p),bytes=U.pack(plan),data=wire(bytes);
    const q=restore(U.read(bytes,'Clock').project),clock=P.clock(q),n=q.tracks[0].notes[0];
    const tolerance=code===-29?2/data.ppq:1e-10;
    assert.equal(plan.warnings.some(w=>w.includes('SMPTE')),code===-29);
    close(clock.seconds(q.tempos[0].beat),33/rate,tolerance);
    close(clock.seconds(q.meters[0].beat),81/rate,tolerance);
    close(clock.seconds(n.startTime),1/rate,tolerance);
    close(clock.seconds(E.keyUp(n,q)),45/rate,tolerance);
    close(clock.seconds(n.endTime),70/rate,tolerance);
    close(clock.seconds(data.end/data.ppq),305/rate,tolerance);
  }
});

test('Collapsed SMPTE frames keep prefixes, attacks, bends, tempo, meter, releases, RPN and pedal order on disk and re-save',()=>{
  // At 3.75 BPM there are 122400 subframes per quarter. No legal
  // DCTPQ can give each subframe its own tick.
  const p=read([[tempo(0,16000000),tempo(2,15000000),meter(2,5,3),tempo(4,16000000),tempo(5,15500000)],[
    [1,176,84,44],[1,176,88,31],[1,144,60,95],[1,176,7,100],[1,176,39,117],[1,224,31,65],
    [2,176,7,20],[3,176,88,79],[3,128,60,0],[3,176,84,60],[3,176,88,88],[3,144,64,95],
    [4,128,64,17],[4,176,101,0],[4,176,100,0],[4,176,6,2],[4,176,38,32],[5,176,11,10],
    [7,144,66,88],[8,128,66,15],[8,176,64,127],[10,176,64,0],[101,255,47,0]]],0xe2ff);
  const before=JSON.stringify(p),plan=U.prepare(p);
  assert.ok(plan.warnings.some(m=>m.includes('SMPTE')&&m.includes('取整')));
  const prev=global.I18n;
  try{
    global.I18n={lang:'en'};
    assert.ok(U.prepare(p).warnings.some(m=>m.includes('SMPTE')&&m.includes('rounded')));
  }finally{if(prev===undefined)delete global.I18n;else global.I18n=prev;}
  const bytes=U.pack(plan),data=wire(bytes);
  assert.ok(data.ppq>60000&&data.ppq<=65535);
  const body=data.rows.filter(x=>x[0]>0);
  assert.deepEqual(body.map(([t,w])=>[t,w]),[
    [1,0x40b05400],[1,0x40903c00],[1,0x40b00700],[1,0x40b02700],[1,0x40e00000],
    [1,0xd0100000],[1,0xd0100001],[1,0x40b00700],
    [2,0x40803c00],[2,0x40b05400],[2,0x40904000],[2,0xd0100000],[2,0x40804000],[2,0x40200000],
    [3,0xd0100000],[3,0x40b00b00],[4,0x40904200],[4,0x40804200],[4,0x40b04000],[5,0x40b04000]
  ]);
  assert.deepEqual(body.filter(r=>r[1]===0x40b05400).map(r=>r[2]>>>25),[44,60]);
  assert.deepEqual(body.filter(r=>r[1]===0x40b00700).map(r=>r[2]>>>25),[100,20]);
  assert.deepEqual(body.filter(r=>r[1]===0xd0100000).map(r=>r[2]),[1500000000,1600000000,1550000000]);
  assert.equal(body.find(r=>r[1]===0x40e00000)[2]>>>18,65*128+31);
  assert.equal(body.find(r=>r[1]===0x40200000)[2]>>>18,2*128+32);
  assert.deepEqual(body.filter(r=>[8,9].includes(r[1]>>>20&15)).map(r=>r[2]>>>18),
    [95*128+31,79,95*128+88,17*128,88*128+48,15*128]);
  const q=restore(U.read(bytes,'Collision').project);
  assert.deepEqual(volume(q,7,64),[20,undefined]);
  assert.ok(q.tracks[0].notes[1].zeroTick);
  assert.ok(q.tracks[0].notes[2].zeroTick);
  assert.equal(q.tracks[0].notes[2].tail,undefined);
  assert.deepEqual(U.write(q),bytes);
  assert.equal(JSON.stringify(p),before);
});

test('RPN and NRPN split across SMPTE subframes stay in original order when later bytes share one output tick',()=>{
  for(const high of [101,99]){
    const p=read([[tempo(0,16000000),[1,176,high,0],[1,176,high-1,1],[1,144,60,90],
      [2,176,6,65],[2,176,38,44],[3,128,60,55],[4,176,96,0],[4,176,97,0]]],0xe2ff);
    const data=wire(U.write(p));
    assert.deepEqual(channel(data.rows).filter(r=>r[0]>0).map(r=>[r[0],r[1]]),[
      [1,0x20b00000+(high<<8)],[1,0x20b00001+((high-1)<<8)],[1,0x40903c00],
      [1,0x20b00641],[1,0x20b0262c],[2,0x40803c00],[2,0x20b06000],[2,0x20b06100]
    ]);
  }
});

test('PPQ projects, exact SMPTE clocks and native 16-bit DCTPQ retain their original grid',()=>{
  for(const base of [1,96,480,960,32767]){
    const p=read([[[1,176,10,60],[2,144,60,80],[3,128,60,1]]],base);
    assert.equal(wire(U.write(p)).ppq,base);
    p.tracks[0].events[0].beat+=.000001;
    assert.equal(U.prepare(p).ppq,base);
    assert.ok(!U.prepare(p).warnings.some(m=>m.includes('SMPTE')));
  }
  const p=read([[[0,144,60,80],[100,128,60,1]]],0xe750);
  assert.equal(U.prepare(p).ppq,480);
  const q=U.read(U.pack({ppq:65535,end:1,packets:[
    {beat:1/65535,words:[0x40903c00,0x90120000]},{beat:2/65535,words:[0x40803c00,0x80560000]}]}),'Native').project;
  assert.equal(q.ppq,32767);assert.equal(U.prepare(q).ppq,65535);
  assert.deepEqual(channel(wire(U.write(q)).rows).map(r=>r[0]),[1,2]);
});

test('Sparse SMPTE clips limit padding without dropping the last rest or moving a later coarse change ahead of an attack',()=>{
  for(const end of [50000,10000000]){
    const p=read([[[0,144,55,81],[0,176,7,100],[0,176,39,117],[1,176,7,20],
      [10,128,55,0],[100,144,60,96],[500,128,60,0]]],0xe750);
    p.midiEnd=end;
    const plan=U.prepare(p),bytes=U.pack(plan),data=wire(bytes);
    const original=U.pack({...plan,ppq:p.ppq});
    assert.ok(bytes.length<=original.length+8192);assert.equal(data.end,end*data.ppq);
    assert.equal(plan.warnings.some(m=>m.includes('SMPTE')),end===10000000);
    assert.equal(data.ppq,end===50000?1000:480);
    assert.deepEqual(channel(data.rows).filter(r=>(r[1]>>>20&15)===11).map(r=>r[2]>>>25),[100,117,20]);
    assert.deepEqual(volume(U.read(bytes,'Sparse').project,7),[20,undefined]);
  }
});

test('Ordered UMP tempo and meter metadata validate, survive JSON and ignore a stale beat after editing',()=>{
  const packets=[
    {beat:1,words:[0x40b00700,0x91000000]},{beat:1,words:[0xd0100001,0x05030800,0,0]},
    {beat:1,words:[0xd0100000,600000000,0,0]},{beat:1,words:[0x40b02700,0x78000000]},
    {beat:2,words:[0x40b00700,0x7a000000]}
  ];
  const p=restore(U.read(U.pack({ppq:96,packets,end:3}),'Tie').project);
  assert.deepEqual(wire(U.write(p)).rows.filter(r=>r[0]===96).map(r=>r[1]),packets.slice(0,4).map(r=>r.words[0]));
  for(const list of ['tempos','meters']){
    const invalid=structuredClone(p);invalid[list][0].midiOrder=[1,0];
    assert.throws(()=>P.parse(invalid));
  }
  p.tempos[0].beat=2;
  assert.deepEqual(wire(U.write(p)).rows.filter(r=>r[0]===192).map(r=>r[1]),[0xd0100000,0x40b00700]);
  const old=P.create();
  old.tempos=[{beat:1,bpm:100}];old.meters=[{beat:1,beatsPerMeasure:5,denominator:8,notated32:7}];
  const q=restore(old);
  assert.deepEqual(q.tempos,old.tempos);assert.deepEqual(q.meters,old.meters);
});
