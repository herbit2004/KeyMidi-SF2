'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const U=require('../js/midi2'),X=require('../js/expression'),K=require('../js/key-pressure');
const {smf,scan}=require('./smf-wire.cjs');

// Read channel packets directly, independent of the editor's UMP reader.
// Tests use generated numbers, no files, synthesizers or external devices.
function raw(bytes){
  const data=Buffer.from(bytes),rows=[];
  assert.equal(data.toString('ascii',0,8),'SMF2CLIP');
  let tick=0;
  for(let i=8;i<data.length;){
    const word=data.readUInt32BE(i),mt=word>>>28;
    if(word>>>20===4)tick+=word&0xfffff;
    if(word===0xf0200000)tick=0;
    if(mt===2)rows.push([tick,word]);
    if(mt===4)rows.push([tick,word,data.readUInt32BE(i+4)]);
    i+=4*[1,1,1,2,2,4,1,1,2,2,2,3,3,4,4,4][mt];
  }
  return rows;
}
const clip=(rows,ppq=96)=>U.read(U.pack({ppq,end:rows.at(-1)[0]/ppq,
  packets:rows.map(([t,...words])=>({beat:t/ppq,words}))}),'Numbers').project;
const native=(a=48764,b=317)=>clip([[0,0x40903c00,a*65536],[96,0x40803c00,b*65536]]);
const ump=p=>raw(U.write(p)),wide=p=>ump(p).filter(r=>[8,9].includes(r[1]>>>20&15)).map(r=>r[2]>>>16);
const disk=p=>P.parse(JSON.parse(P.json(p)));
const smfProject=rows=>M.read(smf(rows),'Test').project;
const bytes=(p,format=0)=>scan(M.write(p,format)).filter(e=>e.status<240).map(e=>[e.tick,e.status,...e.data]);
const ctrl=(number,value,beat=0)=>({beat,type:'cc',number,value});
const prefix=([,s,k])=>s>>4===11&&k===88;
const heads=r=>prefix(r)||[8,9].includes(r[1]>>4);
const out=(p,mode='basic',velocity14=true,zone='auto')=>M.expressionPlan(p,{mode,velocity14,zone,force:mode==='mpe'}).project;
const n=(startTime,endTime,midiNote,velocity=48764,release=317)=>({startTime,endTime,midiNote,
  velocity:Math.max(1,velocity>>>9),release:release>>>9,midi2:{velocity,release}});
const single=(notes,events=[])=>{
  const p=P.create();
  p.tracks=[P.track('0:0',0,{channel:0,notes,events})];return p;
};
const up7=x=>x<<9|(x>64?((x&63)<<3)|((x&63)>>>3):0);
const up14=x=>x<<2|(x>8192?(x&8191)>>>11:0);
const is88=([,w])=>(w>>>20&15)===11&&(w>>>8&127)===88;

test('Every 16-bit velocity reduces to the correct 14 bits. Exact 7-bit expansions stay hidden.',()=>{
  for(let v=0;v<65536;v++){
    const a=n(0,1,60,v,v);
    for(const off of [false,true]){
      const hi=off?a.release:a.velocity;
      const low=X.fineVelocity(a,off);
      assert.equal(low??(up7(hi)>>>2),Math.max(off?0:128,v>>>2));
    }
  }
  for(let v=1;v<128;v++){
    const p=single([n(0,1,60,up7(v),up7(127-v))]);
    assert.equal(X.describe(p,'basic').fineVelocity,false);
    assert.equal(bytes(out(p)).filter(prefix).length,0);
  }
  const a=n(0,1,60),p=single([a]);
  a.velocity=80;a.release=72;
  assert.equal(X.describe(p,'basic').fineVelocity,false);
  assert.deepEqual(wide(p),[up7(80),up7(72)]);
  a.muted=true;a.velocity=95;a.release=0;
  assert.equal(X.describe(p,'mpe').fineVelocity,false);
});

test('Conversion is opt-in, preserves source UMP and re-imports all 14 significant bits on Basic and either MPE zone',()=>{
  const p=native(),before=JSON.stringify(p);
  const rows=[[0,0x40903c00,48764*65536],[96,0x40803c00,317*65536]];
  assert.deepEqual(ump(disk(p)),rows);
  for(const [mode,zone,ch] of [['basic','auto',0],['mpe','lower',1],['mpe','upper',14]])for(const format of [0,1]){
    const basic=M.expressionPlan(p,{mode,zone,force:mode==='mpe'}).project;
    const projected=out(p,mode,true,zone),wire=bytes(projected,format);
    assert.deepEqual(wire.filter(r=>!prefix(r)),bytes(basic,format));
    assert.deepEqual(wire.filter(heads),[[0,176+ch,88,31],[0,144+ch,60,95],[96,176+ch,88,79],[96,128+ch,60,0]]);
    const back=disk(M.read(M.write(projected,format).buffer,'Round trip').project);
    assert.deepEqual(wide(back),[48765,316]);
    assert.equal(ump(back).filter(is88).length,0);
    assert.equal(U.prepare(back).converted88,true);
  }
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual(ump(p),rows);
});

test('Zero LSB is significant, quiet attacks never become Note Off and true zero-tick keys retain both prefixes',()=>{
  const p=native(0,100<<9);
  assert.deepEqual(bytes(out(p)).filter(heads),[[0,176,88,0],[0,144,60,1],[96,176,88,0],[96,128,60,100]]);
  assert.match(X.describe(p,'basic',true).warnings.join(' '),/128/);
  for(const [ppq,at] of [[96,0],[65535,1]]){
    const p=clip([[0,0x40903c00,48764*65536],[at,0x40803c00,317*65536]],ppq);
    for(const mode of ['basic','mpe']){
      const q=out(p,mode),wire=bytes(q).filter(heads);
      assert.deepEqual(wire.map(r=>[r[0],r[1]>>4,r.at(-1)]),[[0,11,31],[0,9,95],[at,11,79],[at,8,0]]);
      assert.deepEqual(wide(M.read(M.write(q,0).buffer,'Short').project),[48765,316]);
    }
  }
});

test('Edited release, reset, preset, pedal and retrigger keep their order, including explicit wire stamps',()=>{
  for(const manual of [false,true])for(const pedal of [false,true]){
    const p=single([n(0,1,60,41849,319),n(1,2,62,33871,889)],
      [ctrl(121,0,1),{beat:1,type:'program',value:20},...(pedal?[ctrl(64,127,1),ctrl(64,0,2)]:[])]);
    const t=p.tracks[0];
    if(manual){
      t.notes[0].offOrder=[1,5];t.notes[1].onOrder=[1,2];
      t.events[0].midiOrder=[1,4];t.events[1].midiOrder=[1,3];
    }
    for(const mode of ['basic','mpe'])for(const format of [0,1]){
      const a=bytes(out(p,mode,false),format),b=bytes(out(p,mode),format);
      assert.deepEqual(b.filter(r=>!prefix(r)),a);
      assert.equal(b.filter(prefix).length,4);
      for(const [i,r] of b.entries())if(prefix(r)){
        const next=b.slice(i+1).find(z=>(z[1]&15)===(r[1]&15));
        assert.equal(r[0],next[0]);
        assert.ok([9,8].includes(next[1]>>4));
        assert.equal(r[3],next[2]===60?(next[1]>>4===9?94:79):(next[1]>>4===9?19:94));
      }
    }
  }
});

test('User prefixes are retained once or explicitly conflict. A native MIDI 2.0 CC88 is never a prefix.',()=>{
  for(const mode of ['basic','mpe']){
    const p=single([n(1,2,60)],[ctrl(84,44),ctrl(88,31,.5)]);
    const wire=bytes(out(p,mode));
    assert.deepEqual(wire.filter(prefix).map(r=>r[3]),[31,79]);
    assert.equal(wire.filter(r=>r[1]>>4===11&&r[2]===84).length,1);
    p.tracks[0].events[1].value=32;
    const before=JSON.stringify(p);
    assert.throws(()=>out(p,mode),/CC88/);
    assert.deepEqual(bytes(out(p,mode,false)).filter(prefix).map(r=>r[3]),[32]);
    assert.equal(JSON.stringify(p),before);
    assert.deepEqual(wide(p),[48764,317]);
    assert.deepEqual(ump(p).filter(is88),[[240,0x20b05820]]);
    assert.match(U.prepare(p).warnings.join(' '),/CC88/);
  }
  const rows=[[0,0x40b05800,0x73451234],[2,0x40903c00,0x8c110000],[96,0x40803c00,0x10900000]];
  const p=clip(rows);
  assert.throws(()=>out(p),/CC88/);
  const plan=M.expressionPlan(p,{mode:'basic'});
  assert.match(plan.warnings.join(' '),/CC88/);
  assert.equal(bytes(plan.project).filter(prefix).length,0);
  assert.deepEqual(ump(disk(p)),rows);
});

test('Cross-track CC88 consumes one real key edge. 9n 00 ignores it, 8n 00 retains it, an orphan never donates it.',()=>{
  for(const status of [128,144]){
    const source=[
      [[0,176,88,31],[35,176,88,79],[60,176,88,107]],
      [[24,144,60,95],[48,status,60,0],[48,128,60,54],[64,128,63,0],[84,144,62,87],[96,128,62,5]]
    ];
    const original=smf(source),p=disk(smfProject(source));
    const a=p.tracks.flatMap(t=>t.notes)[0];
    assert.equal(!!a.zeroOn,status===144);
    assert.deepEqual(wide(p),[48765,status===144?0:316,up7(87),up7(5)]);
    assert.equal(ump(p).filter(is88).length,0);
    const [left,right]=X.splitNote(a,.4);
    assert.equal(left.zeroOn,undefined);
    assert.equal(!!right.zeroOn,status===144);
    assert.equal(!!X.joinNotes([left,right]).zeroOn,status===144);
    assert.deepEqual(Buffer.from(M.write(p,1)),Buffer.from(original));
    for(const format of [0,1])assert.deepEqual(wide(M.read(M.write(p,format).buffer,'Back').project),wide(p));
  }
});

test('A reset cancels old CC88, repeated values use the last and a trailing unclaimed value stays a literal MT2',()=>{
  const p=smfProject([[[0,176,88,7],[1,176,121,0],[24,144,61,90],
    [30,176,88,9],[30,176,88,17],[40,128,61,0],[45,176,88,113]]]);
  assert.deepEqual(wide(p),[up7(90),68]);
  assert.deepEqual(ump(p).filter(is88),[[0,0x20b05807],[45,0x20b05871]]);
  assert.ok(U.prepare(p).warnings.filter(m=>m.includes('CC88')).length>=2);
});

test('A native MIDI 1.0 UMP prefix and its original note words survive beside true 16-bit keys and attributes',()=>{
  for(const off of [0x20903c00,0x20803c00]){
    const rows=[[0,0x20b05853],[4,0x20903c6a],[8,0x20b05823],[12,off],
      [16,0x40903e01,0x8711beef],[32,0x40803e02,0x4a452342]];
    const p=disk(clip(rows));
    assert.deepEqual(ump(p),rows);
    assert.deepEqual(ump(disk(U.read(U.write(p),'Again').project)),rows);
    assert.equal(!!p.tracks[0].notes[0].zeroOn,off===0x20903c00);
  }
});

test('Adding a fine release to an old 9n 00 never restores the shortcut over the new real 8n 00',()=>{
  const base=smfProject([[[0,144,60,90],[24,144,60,0]]]);
  assert.equal(bytes(base).at(-1)[1],144);
  base.tracks[0].notes[0].midi2={release:317};
  for(const format of [0,1]){
    const q=out(base);
    assert.deepEqual(bytes(q,format).filter(heads),[[0,144,60,90],[24,176,88,79],[24,128,60,0]]);
    assert.deepEqual(wide(M.read(M.write(q,format).buffer,'Fine').project),[up7(90),316]);
  }
});

test('Overlaps with different low release bytes require isolation. CC84/88 go only to their own layer.',()=>{
  for(const format of [0,1]){
    const a=n(0,3,60),b=n(1,3,60,48164,111);
    a.offOrder=[3,2];b.offOrder=[3,1];
    const p=single([a,b],[ctrl(84,33,.9)]);
    const q=out(p),plan={project:q,channels:M.fileAssign(q.tracks)};
    const conflict=M.overlaps(plan,format);
    assert.ok(conflict?.canIsolate);
    const split=M.isolate(plan,conflict).project,wire=bytes(split,format);
    assert.equal(wire.filter(prefix).length,4);
    const ps=[...K.prefixes(split.tracks,split)];
    assert.deepEqual(ps.map(([e,v])=>[e.number,e.value,v.n.startTime,+v.off]).sort(),
      [[84,33,1,0],[88,31,0,0],[88,79,0,1],[88,9,1,0],[88,27,1,1]].sort());
    assert.deepEqual(wire.filter(z=>z[1]>>4===11&&z[2]===84).map(z=>z[1]&15),
      wire.filter(z=>z[1]>>4===9&&z[0]===480).map(z=>z[1]&15));
  }
});

test('Unmatched UMP key releases consume their own prefix. Native words survive. Converted keys receive no stale byte.',()=>{
  for(const release of [[0x20903c00],[0x20803c0f],[0x40803c00,0x7fff0000]]){
    const rows=[[0,0x20b05853],[0,...release],[0,0x40903e00,48764*65536],[32,0x40803e00,317*65536]];
    const p=disk(clip(rows));
    assert.deepEqual(ump(p),rows);
    for(const mode of ['mpe','basic']){
      assert.equal(bytes(out(p,mode,false)).filter(prefix).length,0);
      assert.deepEqual(bytes(out(p,mode,true)).filter(prefix).map(r=>r[3]),[31,79]);
    }
  }
});

test('MPE manager CC88 stays on its own channel. Forced member allocation and type 0 merge deliver each prefix once.',()=>{
  const original=smf([
    [[0,176,101,0],[0,176,100,6],[0,176,6,2],[0,176,101,127],[0,176,100,127],[3,176,88,121]],
    [[0,177,88,57],[16,178,88,49],[34,177,88,102],[59,178,88,69]],
    [[0,145,60,97],[18,146,61,88],[48,129,60,0],[72,130,61,2]]
  ]);
  const p=disk(M.read(original,'MPE').project);
  assert.deepEqual(Buffer.from(M.write(p,1)),Buffer.from(original));
  assert.deepEqual(ump(p).filter(is88),[[3,0x20b05879]]);
  const expected=[up14(97*128+57),up14(88*128+49),up14(102),up14(2*128+69)];
  assert.deepEqual(wide(p),expected);
  for(const [mode,zone] of [['basic','auto'],['mpe','upper'],['mpe','lower']]){
    const plan=M.expressionPlan(p,{mode,zone,force:true,velocity14:true});
    assert.match(plan.warnings.join(' '),/CC88/);
    for(const format of [0,1]){
      const q=plan.project;
      // The type 1 scanner visits MTrks in file order. All four points
      // have distinct ticks and must appear in this playback order.
      assert.deepEqual(bytes(q,format).filter(prefix).sort((a,b)=>a[0]-b[0]).map(r=>r[3]),[57,49,102,69]);
      assert.deepEqual(wide(M.read(M.write(q,format).buffer,'Members').project),expected);
    }
  }
});

test('Same channel, key and tick on different file ports retain distinct values and shortcut semantics',()=>{
  const a=[[0,255,33,1,1],[0,176,88,17],[2,144,60,95],[32,176,88,12],[32,144,60,0]];
  const b=[[0,255,33,1,2],[0,176,88,33],[2,144,60,95],[32,176,88,46],[32,128,60,0]];
  const p=disk(smfProject([a,b]));
  const rows=ump(p).filter(r=>[8,9].includes(r[1]>>>20&15));
  assert.deepEqual(rows.map(r=>[r[1]>>>24&15,r[2]>>>16]),[[0,up14(95*128+17)],[1,up14(95*128+33)],[0,0],[1,184]]);
  assert.deepEqual(Buffer.from(M.write(p,1)),Buffer.from(smf([a,b])));
});
