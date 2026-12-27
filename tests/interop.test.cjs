'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const P=global.Project=require('../js/project'),E=P.events;
const Midi=global.Midi=require('../js/midi');
const Session=require('../js/session');
const Songbook=require('../js/songbook');
const cc=(beat,number,value)=>({type:'cc',beat,number,value});
const note=(startTime,midiNote=64)=>({midiNote,startTime,endTime:startTime+.5,velocity:82});
const json=p=>P.parse(JSON.parse(P.json(p)));
function manual(parts,ppq=480){
  const chunks=parts.flatMap(data=>[77,84,114,107,0,0,0,data.length+4,...data,0,255,47,0]);
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,parts.length,ppq>>8,ppq&255,...chunks]).buffer;
}
test('SMF · 不依赖导出器构造的分轨连写、转调、变速、通道跨轨抬键和换音色',()=>{
  const input=manual([
    [0,255,88,4,6,3,36,8,0,255,89,2,254,1,0,255,81,3,9,39,192,
      0x8b,32,255,88,4,4,2,24,12,0,255,81,3,7,83,0],
    [0,178,0,1,0,32,5,0,194,26,0,146,64,100,15,67,75,45,67,0,
      0x8a,100,178,0,0,0,32,0,0,194,4,0,146,69,102,0x83,96,69,0],
    [0x83,96,130,64,48],
    [0,153,36,102,60,36,0,0,42,73,60,42,0]
  ]);
  const q=Midi.read(input).project;
  assert.equal(q.key,'Gm');assert.equal(q.clickClocks,36);assert.equal(q.meters[0].notated32,12);
  assert.equal(q.bpm,100);assert.deepEqual(q.tempos,[{beat:3,bpm:125}]);
  assert.equal(P.clock(q).clickAt(.25),1.5);
  assert.equal(P.clock(q).clickAt(2),3);
  assert.equal(P.clock(q).clickAt(3.3),4);
  assert.deepEqual(q.tracks.map(t=>t.patch),['133:26','0:4','128:0']);
  assert.equal(q.tracks[0].notes[0].endTime,1);assert.equal(q.tracks[0].notes[0].release,48);
  assert.equal(q.tracks[0].notes[1].endTime,.125);
  for(const f of [0,1]){
    const raw=Midi.write(json(q),f);
    assert.equal(raw[11],f?4:1,'换音色拆出的声部需回到同一 MTrk，保留独立抬键轨');
    if(f)assert.deepEqual(raw,new Uint8Array(input));
    const r=Midi.read(raw.buffer).project;
    assert.equal(r.clickClocks,36);assert.deepEqual(r.meters,q.meters);
    assert.deepEqual(r.tracks.map(t=>t.patch).sort(),q.tracks.map(t=>t.patch).sort());
    const a=r.tracks.find(t=>t.patch==='0:4');assert.equal(a.notes[0].startTime,3);
  }
});
test('SMF · 允许额外块，坏长度、坏通道、坏格式不能吞掉整个工程',()=>{
  const file=new Uint8Array(manual([[0,144,60,90,1,60,0]]));
  const extra=[70,79,79,32,0,0,0,3,0xff,0xff,0xff];
  const ok=Midi.read(Uint8Array.from([...file.slice(0,14),...extra,...file.slice(14)]).buffer);
  assert.equal(ok.project.tracks[0].notes.length,1);assert.match(ok.warnings[0],/扩展块/);
  const short=file.slice();short[21]=1;assert.throws(()=>Midi.read(short.buffer),/MIDI/);
  const bad=file.slice();bad[23]=128;bad[24]=0xff;assert.throws(()=>Midi.read(bad.buffer),/MIDI/);
  file[9]=3;assert.throws(()=>Midi.read(file.buffer),/格式/);
  const p=P.create();
  p.tracks.forEach(t=>{t.channel=1;t.notes=[note(0)];});
  p.tracks.push(P.track('0:33',1,{channel:1,notes:[note(1)]}));
  assert.throws(()=>Midi.write(p),/通道有多个音色/);
  p.tracks[0].channel=9;p.tracks[1].channel=null;p.tracks[1].patch='128:8';
  assert.throws(()=>Midi.write(p),/一种鼓组/);
});
test('RPN 0 · 改范围后还原先前的 RPN/NRPN 选择，定位时恢复粗调、微调与弯音范围',()=>{
  const base=[cc(0,101,0),cc(0,100,2),cc(0,6,67),cc(0,100,1),cc(0,6,80),cc(0,38,39)];
  for(const tail of [[],[cc(.5,99,3),cc(.5,98,8)]]){
    const st=E.lane([...base,...tail]).at(1);
    const sequence=E.rangeEvents(1,12.25,st);
    assert.deepEqual(sequence.map(e=>e.number),[101,100,6,38,101,100,...(tail.length?[99,98]:[])]);
    const changed=E.lane([...base,...tail,...sequence,cc(2,6,107)]).at(1.9);
    assert.equal(changed.range,12.25);assert.equal(changed.coarse,3);assert.equal(changed.fine,st.fine);
    const restored=E.lane(E.resumeParameters(changed).map(([n,v])=>cc(0,n,v))).at(1);
    for(const k of ['range','coarse','fine','selector'])assert.equal(restored[k],changed[k]);
    assert.equal(E.apply(restored,cc(2,6,107)).range,12.25);
  }
});
test('MIDI 导出设置 · 原始模式无损，混音模式生成 CC 与移调，静音声部仍可持有踏板事件',()=>{
  const p=P.create(),t=p.tracks[0];
  Object.assign(t,{channel:4,level:.25,transpose:-2,pan:-.5,roomSend:.5,chorusSend:.25,
    events:[cc(0,7,100),cc(1,7,72),{type:'poly',beat:.2,number:64,value:72}],notes:[note(0)]});
  p.tracks.push(P.track('0:4',1,{mute:true,channel:4,events:[cc(.25,64,127),cc(.75,64,0),
    {beat:2,type:'program',value:4}],notes:[note(2,70)]}));
  const before=JSON.stringify(p);
  assert.deepEqual(Midi.write(Midi.exchange(p).project),Midi.write(p));
  assert.throws(()=>Midi.exchange(p,{mix:true}),/不同的混音/);
  const q=Midi.exchange(p,{mix:true,audible:true}).project;
  assert.equal(q.tracks.length,1);const row=q.tracks[0];
  assert.equal(row.notes[0].midiNote,62);
  assert.equal(row.events.find(e=>e.type==='poly').number,62);
  const values=k=>row.events.filter(e=>e.type==='cc' && e.number===k).map(e=>e.value);
  assert.deepEqual(values(7),[50,36]);assert.deepEqual(values(10),[32]);
  assert.deepEqual(values(91),[64]);assert.deepEqual(values(93),[32]);assert.deepEqual(values(64),[127,0]);
  assert.equal(Midi.read(Midi.write(q,0).buffer).project.tracks[0].notes[0].tail,.25);
  assert.equal(JSON.stringify(p),before);
  t.notes[0].midiNote=1;assert.throws(()=>Midi.exchange(p,{mix:true,audible:true}),/超出/);
});
// Use the published files, not a second call to the score generators.
// This exact-event contract applies to our arrangements with dedicated
// channels. Any standalone MIDI or hand-edited JSON remains plug-and-play.
function arrangements(){
  const root=path.join(__dirname,'../songs');
  const jsonFile=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
  const {rows}=Songbook.manifest(jsonFile('index.json'));
  return rows.filter(({file})=>file.endsWith('.json'))
    .map(row=>Songbook.decode(row,jsonFile(row.file)).project);
}
function checkAppleScore(p,format,file,read){
  const tick=beat=>Math.round(beat*p.ppq);
  const bytes=Midi.write(p,format);
  assert.equal(bytes[9],format);
  assert.equal(bytes[10]*256+bytes[11],format?p.tracks.length+1:1);
  assert.equal(bytes[12]*256+bytes[13],p.ppq);
  fs.writeFileSync(file,bytes);
  const result=read(file);
  const byKind=kind=>result.filter(r=>r.kind===kind);
  const meta=type=>byKind('M').filter(r=>r.v[0]===type).map(({b,v})=>[tick(b),...v.slice(1)]);
  // In type 1, keep notes and their automation on the same named part.
  // Core Audio can move conductor events onto its separate tempo track.
  const names=byKind('M').filter(r=>r.v[0]===3);
  if(format)assert.deepEqual(names.map(r=>Buffer.from(r.v.slice(1)).toString('utf8')),p.tracks.map(t=>t.name),'分轨名称');
  else{
    const labels=byKind('M').filter(r=>[32,4].includes(r.v[0]));
    assert.deepEqual(labels.map(({b,v})=>[b,...v]),p.tracks.flatMap(t=>
      [[0,32,t.channel],[0,4,...Buffer.from(t.name)]]),'合轨通道前缀和声部名');
  }
  const trackByChannel=new Map(p.tracks.map((t,i)=>[t.channel,format?names[i].track:0]));
  for(const r of result){
    if(r.kind==='N')assert.equal(r.track,trackByChannel.get(r.v[0]),'音符所在音轨');
    if(r.kind==='C')assert.equal(r.track,trackByChannel.get(r.v[0]&15),'控制消息所在音轨');
  }
  // An FF 51 stores whole microseconds per quarter. Compare on that
  // grid so rounding a fractional BPM in Core Audio is harmless.
  const micros=bpm=>Math.round(60000000/bpm);
  assert.deepEqual(byKind('T').map(({b,v})=>[tick(b),micros(v[0])]),
    [{beat:0,bpm:p.bpm},...p.tempos].map(t=>[tick(t.beat),micros(t.bpm)]),'速度图');
  assert.deepEqual(meta(88),[p,...p.meters].map(m=>[tick(m.beat??0),m.beatsPerMeasure,
    Math.log2(m.denominator),m.clickClocks??Math.round(96/m.denominator),m.notated32??8]),'拍号和节拍器');
  const keys=(p.meta||[]).filter(e=>e.type===89).map(e=>[tick(e.beat),...e.data]);
  if(!keys.some(([tick])=>tick===0) && p.key!=='C'){
    const minor=p.key.endsWith('m');
    const fifths=(minor?'Abm Ebm Bbm Fm Cm Gm Dm Am Em Bm F#m C#m G#m D#m A#m':
      'Cb Gb Db Ab Eb Bb F C G D A E B F# C#').split(' ').indexOf(p.key)-7;
    assert.ok(fifths>=-7,p.key);
    keys.unshift([0,fifths&255,Number(minor)]);
  }
  // An absent key event denotes the default C-major signature.
  assert.deepEqual(meta(89),keys,'调号和转调');
  const markers=meta(6).map(([tick,...value])=>[tick,Buffer.from(value).toString('utf8')]);
  const expected=p.markers.filter(m=>m.type===6).map(m=>[tick(m.beat),m.text]);
  for(const s of p.sections)if(!expected.some(([b,n])=>b===tick(s.start) && n===s.name))expected.push([tick(s.start),s.name]);
  assert.deepEqual(markers,expected.sort((a,b)=>a[0]-b[0]),'段落标记');

  const notes=[],messages=byKind('C');
  let eventCount=0;
  for(const t of p.tracks){
    const ch=t.channel;
    for(const n of t.notes){
      if(n.muted || !n.velocity)continue;
      const start=tick(n.startTime);
      // AudioToolbox reports key-up, not the audible pedal tail.
      const duration=Math.max(1,tick(n.endTime-(n.tail||0))-start);
      notes.push([start,ch,n.midiNote,n.velocity,n.release||0,duration].join(' '));
    }
    // Independently encode the expected status and data bytes. Preserve
    // same-tick order: bank select must precede program change.
    const [bank,pg]=t.patch.split(':').map(Number);
    const select=ch===9 && bank===128?0:bank;
    const events=[[0,176+ch,0,select>>7],[0,176+ch,32,select&127],[0,192+ch,pg,0]];
    for(const e of t.events){
      const time=tick(e.beat),v=e.value;
      switch(e.type){
        case 'cc':events.push([time,176+ch,e.number,v]);break;
        case 'bend':events.push([time,224+ch,(v+8192)&127,(v+8192)>>7]);break;
        case 'poly':events.push([time,160+ch,e.number,v]);break;
        case 'pressure':events.push([time,208+ch,v,0]);break;
        case 'program':events.push([time,192+ch,v,0]);break;
        default:assert.fail('检查未覆盖的消息 '+e.type);
      }
    }
    const got=messages.filter(r=>(r.v[0]&15)===ch).map(({b,v})=>[tick(b),...v]);
    assert.deepEqual(got,events,t.name+' · 通道 '+(ch+1));
    eventCount+=events.length;
  }
  assert.equal(messages.length,eventCount);
  const real=byKind('N').map(({b,v})=>[tick(b),...v.slice(0,4),tick(v[4])].join(' '));
  assert.deepEqual(real.sort(),notes.sort(),'起音、通道、音高、力度、抬键力度和时长');
}
test('Apple AudioToolbox ↔ KeyMidi · 原生写入与已发布的乐队、独奏工程',
  {skip:process.platform!=='darwin'?'Apple AudioToolbox requires macOS':false},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'keymidi-smf-'));
  const bin=path.join(dir,'smf'),source=path.join(dir,'input.mid'),file=path.join(dir,'output.mid');
  const read=target=>execFileSync(bin,['read',target],{encoding:'utf8',maxBuffer:12*1024*1024})
    .trim().split('\n').map(line=>{
      const [track,b,kind,...v]=line.split(' ');
      return {track:+track,b:+b,kind,v:v.map(Number)};
    });
  const musical=rows=>rows.filter(r=>r.kind!=='M'||r.v[0]!==3)
    .map(({b,kind,v})=>[b,kind,...v].join(' ')).sort();
  try{
    execFileSync('xcrun',['clang','-Wall','-Wextra','-framework','AudioToolbox','-framework','CoreFoundation',
      path.join(__dirname,'apple-midi.c'),'-o',bin]);
    execFileSync(bin,['write',source]);
    const apple=read(source);
    const {project:p,warnings}=Midi.read(Uint8Array.from(fs.readFileSync(source)).buffer);
    assert.deepEqual(warnings,[]);
    assert.equal(p.ppq,960);assert.equal(p.bpm,100);assert.equal(p.key,'Gm');
    assert.deepEqual(p.tracks.map(t=>t.patch),['133:26','0:4','128:0']);
    assert.equal(p.tracks[0].notes[0].tail,.625);
    assert.equal(E.compile(p).lanes.get(p.tracks[0]).at(0).range,12.25);
    const bands=arrangements();
    assert.ok(bands.length,'目录中没有可测试的工程');
    for(const f of [0,1]){
      fs.writeFileSync(file,Midi.write(json(p),f));
      const back=read(file);
      const labels=f?[]:['0 M 32 2','0 M 32 9','0 M 4 75 105 116','0 M 4 76 101 97 100'];
      // Type 0 carries both named parts with channel prefixes and
      // instrument names instead of two simultaneous sequence titles.
      assert.deepEqual(musical(back),musical(apple).concat(labels).sort());
      const common=back.filter(r=>r.kind==='C' && r.b===0 && (r.v[0]&15)===2).map(r=>r.v);
      assert.deepEqual(common,apple.filter(r=>r.kind==='C' && r.b===0 && (r.v[0]&15)===2).map(r=>r.v));
      for(const band of bands)await t.test(band.title+' · SMF '+f,()=>checkAppleScore(band,f,file,read));
    }
  }finally{fs.rmSync(dir,{force:true,recursive:true});}
});
