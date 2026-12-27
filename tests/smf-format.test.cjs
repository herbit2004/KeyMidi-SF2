'use strict';

// Independent SMF packet writer and scanner. Fixtures contain only minimal
// note/control events and short synthetic labels. No external files or MIDI I/O.
const test=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const L=require('../js/lyrics'),S=require('../js/smf-extra'),Ports=require('../js/smf-ports');
const Session=require('../js/session'),Sync=require('../js/sync-core'),GT=require('../js/global-time');
const Region=require('../js/midi-region');
global.bound=(n,min,max)=>Math.min(max,Math.max(min,n));
const session=p=>new Session({silence(){}},()=>{},()=>{},p);
const disk=p=>P.parse(JSON.parse(P.json(p)));
const write=(p,format=1)=>M.write(M.exchange(disk(p)).project,format);
const rows=(p,format=1)=>scan(write(p,format));
const repack=(p,format=1)=>M.read(write(p,format).buffer,'round trip').project;
const be16=n=>[n>>8,n&255];
const be32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255];
const ascii=s=>[...Buffer.from(s,'ascii')];
function vlq(n){
  assert.ok(Number.isInteger(n)&&n>=0&&n<=0xfffffff);
  const bytes=[n&127];
  while((n>>>=7))bytes.unshift(128|(n&127));
  return bytes;
}
function smf(tracks,{ppq=96,format=tracks.length===1?0:1}={}){
  const bytes=[...ascii('MThd'),0,0,0,6,...be16(format),...be16(tracks.length),...be16(ppq)];
  for(const rows of tracks){
    const track=[];let last=0;
    for(const [tick,...data] of rows){
      track.push(...vlq(tick-last),...data);last=tick;
    }
    if(rows.at(-1)?.[1]!==255||rows.at(-1)?.[2]!==47)track.push(0,255,47,0);
    bytes.push(...ascii('MTrk'),...be32(track.length),...track);
  }
  return Uint8Array.from(bytes).buffer;
}
function scan(input){
  const bytes=Buffer.from(input),out=[];
  assert.equal(bytes.toString('ascii',0,4),'MThd');
  let i=8+bytes.readUInt32BE(4),seq=0;
  while(i<bytes.length){
    const type=bytes.toString('ascii',i,i+4),size=bytes.readUInt32BE(i+4);
    i+=8;
    const end=i+size;
    if(type!=='MTrk'){i=end;continue;}
    let last=0,tick=0;
    const variable=()=>{
      let n=0;
      for(let j=0;j<4;j++){
        const b=bytes[i++];n=128*n+(b&127);
        if(b<128)return n;
      }
      throw Error('bad VLQ');
    };
    while(i<end){
      tick+=variable();let status=bytes[i++];
      if(status<128){assert.ok(last);i--;status=last;}
      const e={track:seq,tick,status};
      if(status===255){e.meta=bytes[i++];last=0;}
      if(status>=240)last=0;else last=status;
      const len=status>=240?variable():[12,13].includes(status>>4)?1:2;
      e.data=Array.from(bytes.subarray(i,i+len));i+=len;
      out.push(e);
    }
    seq++;assert.equal(i,end);
  }
  return out;
}

const u8=s=>[...Buffer.from(s,'utf8')];
const meta=(t,type,data)=>[t,255,type,...vlq(data.length),...data];
const packet=(t,status,data)=>[t,status,...vlq(data.length),...data];
const end=t=>[t,255,47,0];
const tempo=(t,us,more=[])=>meta(t,81,[us>>>16,us>>8&255,us&255,...more]);
const meter=(t,b=4,power=2,more=[])=>meta(t,88,[b,power,24,8,...more]);
const chan=(tick,n)=>meta(tick,32,[n]),port=(tick,n)=>meta(tick,33,[n]);
const on=(t,key=60,ch=0,v=64)=>[t,144|ch,key,v],off=(t,key=60,ch=0,v=23)=>[t,128|ch,key,v];
const read=(rows,params={})=>M.read(smf(rows,params),'probe').project;

const tags=(list,type)=>list.filter(e=>e.meta===type);
const chinese=[214,208,206,196],a=[196,227],b=[186,195],line=[184,232,180,202,13,10];
const legacy=()=>read([[meta(0,3,chinese),meta(12,6,a),meta(24,7,b),meta(36,5,line),
  on(48),on(60,61,1),off(72),off(84,61,1)]]);
function associated(list){
  const values=[];
  let track,port,prefix;
  for(const e of list){
    if(e.track!==track){track=e.track;port=0;prefix=undefined;}
    if(e.status<240)prefix=undefined;
    else if(e.meta===32)prefix=e.data[0];
    else if(e.meta===33)port=e.data[0];
    else if(e.meta===5||e.status===240||e.status===247)values.push([e.tick,e.track,port,prefix,e.data]);
  }
  return values.sort((x,y)=>x[0]-y[0]);
}


test('GBK labels and lyric CR/LF survive retiming, JSON, child tracks, formats 0/1 and re-import',()=>{
  const p=legacy();
  assert.deepEqual(p.tracks.map(t=>t.name),['中文','中文']);
  assert.deepEqual(p.markers.map(m=>m.text),['你','好']);
  assert.equal(L.decode(L.get(p)[0]),'歌词\r\n');
  for(const m of p.markers)m.beat++;
  const lyric=L.get(p)[0];
  L.edit(p,lyric,1.375,'歌词\n');
  for(const format of [0,1]){
    const all=rows(p,format),q=repack(p,format);
    assert.deepEqual(tags(all,6).map(e=>[e.tick,e.data]),[[108,a]]);
    assert.deepEqual(tags(all,7).map(e=>[e.tick,e.data]),[[120,b]]);
    assert.deepEqual(tags(all,5).map(e=>[e.tick,e.data]),[[132,line]]);
    assert.equal(tags(all,3).length,format===1?3:1);
    for(const t of tags(all,3))assert.deepEqual(t.data,chinese);
    assert.deepEqual(q.markers.map(m=>m.text),['你','好']);
    assert.equal(L.decode(L.get(q)[0]),'歌词\r\n');
  }
  delete p.midiFile;
  for(const t of tags(rows(p),3))assert.deepEqual(t.data,chinese);
});

test('Manual legacy decoding is undoable and changes no payload. User text edits become UTF-8',()=>{
  const s=session(legacy()),original=write(s.p,0);
  S.setEncoding(s.p,'windows-1252');s.commit();
  assert.notEqual(s.current.name,'中文');
  assert.deepEqual(write(s.p,0),original);
  s.history();assert.equal(s.current.name,'中文');
  s.history(true);assert.equal(s.current.midiEncoding,'windows-1252');
  S.setEncoding(s.p,'gb18030');
  s.current.name='新名称';
  s.p.markers[0].text='新';
  L.edit(s.p,L.get(s.p)[0],1,'替换');
  const result=rows(s.p,0);
  assert.deepEqual(tags(result,3)[0].data,u8('新名称'));
  assert.deepEqual(tags(result,6)[0].data,u8('新'));
  assert.deepEqual(tags(result,7)[0].data,b);
  assert.deepEqual(tags(result,5)[0].data,u8('替换'));
  assert.equal(L.get(s.p)[0].midiEncoding,undefined);
  assert.throws(()=>S.setEncoding(s.p,'unsupported'),/编码/);
  assert.throws(()=>P.parse({...s.p,markers:[{beat:0,midiText:'***='}]}),/MIDI/);
  assert.throws(()=>P.parse({...s.p,meta:[{type:5,beat:0,data:[255],midiEncoding:'?'}]}),/编码/);
});

test('Decoder handles UTF BOMs, Shift JIS, Big5 and Windows-1252. Long lyrics can move without rewriting',()=>{
  const data=Array(8193).fill(65),p=read([[meta(0,3,[255,254,45,78,135,101]),meta(0,6,[239,187,191,65]),
    meta(2,7,[130,160]),meta(5,5,data),on(8),off(16)]]);
  assert.equal(p.tracks[0].name,'中文');
  assert.deepEqual(p.markers.map(m=>m.text),['A','あ']);
  assert.equal(S.decodeText(Uint8Array.of(164,164,164,229),'big5'),'中文');
  assert.equal(S.decodeText(Uint8Array.of(233)),'é');
  S.setEncoding(p,'windows-1252');
  assert.equal(p.tracks[0].name,'中文');
  const e=L.get(p)[0];L.edit(p,e,.75,L.decode(e));
  const result=rows(p,0);
  assert.deepEqual(tags(result,3)[0].data,[255,254,45,78,135,101]);
  assert.deepEqual(tags(result,6)[0].data,[239,187,191,65]);
  assert.deepEqual(tags(result,5).map(e=>[e.tick,e.data]),[[72,data]]);
});

test('FF01 and FF04 on non-conductor tracks retain their source. Global copyright survives partial exports',()=>{
  const p=read([[meta(0,1,[65]),meta(0,4,[66]),end(96)],
    [meta(0,1,[67]),meta(0,4,chinese),meta(0,2,[69]),meta(0,5,line),on(10),off(24)],
    [meta(0,1,[70]),meta(0,4,[71]),on(20,61,1),off(36,61,1)]]);
  assert.deepEqual(p.meta.map(e=>[e.type,e.source]),[[1,undefined],[4,undefined],[1,1],[4,1],[2,undefined],[5,1],[1,2],[4,2]]);
  for(const file of [p,{...p,midiFile:undefined}]){
    const list=rows(file);
    for(const type of [1,4])assert.deepEqual(tags(list,type).map(e=>e.track),[0,1,2]);
    assert.deepEqual(tags(list,4)[1].data,chinese);
  }
  const part=Region.pick(p,[p.tracks[1]]);
  assert.deepEqual(part.meta.map(m=>m.data[0]),[65,66,69,70,71]);
  assert.deepEqual(tags(rows(part),2)[0].data,[69]);
});

test('Channel prefixes end on a voice. Type 0 -> 1 keeps the lyric and F0/F7 on the matching tracks',()=>{
  const p=read([[chan(0,1),meta(0,5,[65]),on(10,60,1),meta(20,5,[66]),off(50,60,1),
    chan(60,2),packet(61,240,[125,1]),packet(72,247,[2,247]),on(84,62,2),off(96,62,2)]]);
  const list=rows(p,1);
  const expected=[[0,1,0,1,[65]],[20,0,0,undefined,[66]],[61,2,0,2,[125,1]],[72,2,0,2,[2,247]]];
  assert.deepEqual(associated(list),expected);
  assert.deepEqual(associated(rows(repack(p,1),0)),expected.map(([t,,...rest])=>[t,0,...rest]));
  assert.deepEqual(associated(rows({...p,midiFile:undefined},1)),expected);
  assert.throws(()=>P.parse({...p,meta:[{beat:0,type:5,data:[1],midiPrefix:16}]}),/Prefix/);
});

test('A different source voice clears FF20 when merging. Reinstate the prefix before its next lyric',()=>{
  const p=read([[chan(0,3),meta(16,5,[65]),on(30,61,3),off(52,61,3)],
    [on(6,60,2),off(12,60,2)]]);
  assert.deepEqual(associated(rows(p,0)),[[16,0,0,3,[65]]]);
  assert.deepEqual(tags(rows(p,0),32).map(e=>[e.tick,e.data[0]]),[[0,3],[16,3]]);
  const other=read([[chan(0,2),meta(16,5,[65]),on(18,60,2),off(40,60,2)],
    [meta(8,5,[66]),on(20,61,1),off(30,61,1)]]);
  assert.throws(()=>write(other,0),/格式 1/);
  assert.deepEqual(associated(rows(other,1)).map(e=>e[3]),[undefined,2]);
});

test('Numeric and named ports remain separate. Explicit port collapse also remaps the prefix',()=>{
  const p=read([[port(0,2),chan(0,1),meta(0,5,[65]),on(12,60,1),off(48,60,1)],
    [port(0,7),chan(0,1),meta(1,5,[66]),on(20,60,1),off(32,60,1)]]);
  assert.throws(()=>write(p,0),/端口/);
  const plan=Ports.collapse(M.exchange(p));
  const result=scan(M.write(plan.project,0)),channels=result.filter(e=>e.status>>4===9).map(e=>e.status&15);
  assert.notEqual(channels[0],channels[1]);
  assert.deepEqual(associated(result).map(e=>e[3]),channels);
  assert.deepEqual(p.tracks.map(t=>[t.midiPort,t.channel]),[[2,1],[7,1]]);
  const named=read([[meta(0,9,chinese),on(0),off(24)],[meta(0,9,u8('中文')),on(0),off(48)]]);
  assert.deepEqual(named.tracks.map(t=>t.midiDevice),['中文','中文']);
  for(const file of [named,{...named,midiFile:undefined}]){
    assert.deepEqual(tags(rows(file),9).map(e=>e.data),[chinese,u8('中文')]);
    const q=repack(file);assert.notEqual(q.tracks[0].midiPort,q.tracks[1].midiPort);
  }
});


for(const code of [-24,-25,-29,-30])test('SMPTE '+code+' remaps a conductor rest, tempo, meter, lyric, binary meta and F7 with a new musical clock',()=>{
  const division=(code&255)<<8|40,rate=40*(code===-29?30000/1001:-code);
  const raw=smf([[meta(0,84,[32,1,2,3,4]),tempo(0,500000),tempo(500,1000000),meter(750,3,3,[91]),end(4000)],
    [on(125),off(625),meta(750,5,chinese),meta(800,127,[0,255,17]),packet(1200,247,[248]),end(1750)]],{ppq:division});
  const p=M.read(raw,'test').project;
  assert.deepEqual(write(p,1),new Uint8Array(raw));
  p.bpm=240;p.tempos[0].bpm=120;
  const q=disk(p),clock=P.clock(q);
  assert.ok(Math.abs(clock.seconds(p.midiEnd)-2000/rate)<1e-9);
  for(const format of [0,1]){
    const bytes=write(p,format),list=scan(bytes);
    assert.equal(new DataView(bytes.buffer).getUint16(12),division);
    assert.deepEqual(tags(list,81).map(e=>e.tick),[0,250]);
    assert.deepEqual(tags(list,88).map(e=>[e.tick,e.data]),[[375,[3,3,24,8,91]]]);
    assert.deepEqual(tags(list,84).map(e=>[e.tick,e.data]),[[0,[32,1,2,3,4]]]);
    assert.deepEqual(tags(list,5).map(e=>[e.tick,e.data]),[[375,chinese]]);
    assert.deepEqual(tags(list,127).map(e=>[e.tick,e.data]),[[400,[0,255,17]]]);
    assert.equal(list.find(e=>e.status===247).tick,600);
    assert.deepEqual(tags(list,47).map(e=>e.tick),format?[2000,875]:[2000]);
    assert.ok(Math.abs(list.find(e=>e.status===144).tick-125/2)<=.5);
    assert.ok(Math.abs(list.find(e=>e.status===128).tick-625/2)<=.5);
  }
});

test('Bar edit at the beginning retains sequence number, timecode offset and extended key metadata',()=>{
  const p=read([[meta(0,0,[0,7]),meta(0,84,[32,1,2,0,0]),meta(0,89,[2,0,19]),on(4),off(1152),end(1536)]]);
  const s=session(p);
  GT.apply(s,{action:'insert',bar:1,count:1});
  const list=rows(s.p,0);
  assert.deepEqual([0,84,89].map(t=>tags(list,t)[0].tick),[0,0,0]);
  assert.deepEqual(tags(list,89)[0].data,[2,0,19]);
  assert.equal(list.find(e=>e.status===144).tick,388);
  GT.apply(s,{action:'delete',bar:1,count:1});
  assert.deepEqual(write(s.p,0),write(p,0));
});

test('Extended FF51/58/59 read the defined fields. Edits move their opaque suffixes with and without an archive',()=>{
  const raw=smf([[tempo(0,1000000,[1]),meter(0,3,2,[11,22]),meta(0,89,[1,0,33]),
    tempo(96,600000,[44]),meter(96,2,2,[55]),meta(96,89,[255,1,66]),on(120),off(240)]]);
  const p=M.read(raw,'test').project;
  assert.deepEqual([p.bpm,p.beatsPerMeasure,p.key,P.clock(p).signature(1).key],[60,3,'G','Dm']);
  assert.deepEqual(write(p,0),new Uint8Array(raw));
  p.bpm=120;p.beatsPerMeasure=5;p.tempos[0].beat=1.75;p.meters[0].beat=1.75;
  E.setKey(p,'D',1.75,p.meta[1]);
  for(const file of [p,{...p,midiFile:undefined}]){
    const list=rows(file);
    assert.deepEqual(tags(list,81).map(e=>[e.tick,e.data]),[[0,[7,161,32,1]],[168,[9,39,192,44]]]);
    assert.deepEqual(tags(list,88).map(e=>[e.tick,e.data]),[[0,[5,2,24,8,11,22]],[168,[2,2,24,8,55]]]);
    assert.deepEqual(tags(list,89).map(e=>[e.tick,e.data]),[[0,[1,0,33]],[168,[2,0,66]]]);
  }
  assert.throws(()=>P.parse({...p,midiTempoTail:'invalid!'}),/MIDI/);
  assert.throws(()=>P.parse({...p,midiMeterTail:undefined,midiMeterTailAt:-7}),/MIDI/);
});

test('Large markers are emitted once, survive a time move, and can be replaced or deleted without resurrecting hidden bytes',()=>{
  const data=Array(65537).fill(65),raw=smf([[meta(12,6,data),on(24),off(36)]]);
  const p=M.read(raw,'test').project;
  assert.deepEqual(write(p,0),new Uint8Array(raw));
  assert.equal(p.markers[0].text.length,256);
  assert.ok(JSON.stringify(p.markers).length<512);
  p.markers[0].beat=1.25;
  const list=rows(p);
  assert.deepEqual(tags(list,6).map(e=>[e.tick,e.data.length]),[[120,65537]]);
  assert.deepEqual(tags(list,6)[0].data,data);
  p.markers[0].text='A';assert.deepEqual(tags(rows(p),6)[0].data,[65]);
  p.markers=[];assert.equal(tags(rows(p),6).length,0);
});

test('Outer chunks and large opaque payloads survive format and PPQ changes',()=>{
  const opaque=Array(65537).fill(211);
  const source=Buffer.from(smf([[tempo(0,500000),end(120)],[on(0),meta(24,127,opaque),off(96)]]));
  const split=14+8+source.readUInt32BE(18);
  const chunk=(tag,value)=>Buffer.from([...ascii(tag),0,0,0,2,165,value]);
  const unknown=[chunk('PRE!',3),chunk('MID!',8),chunk('END!',14)];
  const raw=Uint8Array.from(Buffer.concat([source.subarray(0,14),unknown[0],source.subarray(14,split),unknown[1],
    source.subarray(split),unknown[2]]));
  const p=M.read(raw.buffer,'chunks').project;
  assert.deepEqual(write(p,1),raw);
  p.ppq=192;
  const flat=write(p,0),splitAgain=write(M.read(flat.buffer).project,1);
  for(const file of [flat,splitAgain]){
    const bytes=Buffer.from(file);
    for(const item of unknown)assert.ok(bytes.includes(item));
    assert.deepEqual(tags(scan(file),127).map(e=>[e.tick,e.data.length]),[[48,65537]]);
  }
});


test('Global delete must include the complete F0–F7 message on each affected port. Standalone escapes are independent',()=>{
  const source=read([[port(0,3),packet(12,240,[125,1]),packet(398,247,[2]),packet(802,247,[3,247]),
    packet(1200,247,[248]),on(1350),off(1420)]]);
  const original=write(source,0);
  for(const bar of [1,2,3]){
    const s=session(disk(source)),before=s.snapshot().data;
    assert.throws(()=>GT.apply(s,{action:'delete',bar,count:1}),err=>{
      assert.match(err.message,/1–3/);
      assert.deepEqual(err.enclose,{bar:1,count:3});return true;
    });
    assert.equal(s.snapshot().data,before);
    assert.equal(s.undoList.length,0);
  }
  const s=session(disk(source));
  GT.apply(s,{action:'delete',bar:1,count:3});
  assert.deepEqual(associated(rows(s.p,0)),[[48,0,3,undefined,[248]]]);
  s.history();assert.deepEqual(write(s.p,0),original);
  s.history(true);assert.equal(s.p.smf.sysex.length,1);
  s.history();
  GT.apply(s,{action:'delete',bar:4,count:1});
  assert.deepEqual(s.p.smf.sysex.map(e=>e.status),[240,247,247]);
});

test('Transitive enclosure includes all touched messages and distinguishes port and original source',()=>{
  const p=read([[port(0,1),packet(4,240,[125,1]),packet(396,247,[2,247])],
    [port(0,2),packet(400,240,[125,2]),packet(792,247,[3,247])],
    [port(0,3),packet(804,240,[125,3]),packet(1192,247,[4,247])]]);
  assert.throws(()=>GT.plan(p,{action:'delete',bar:2,count:1}),err=>{
    assert.deepEqual(err.enclose,{bar:1,count:4});return true;
  });
  const q=read([[packet(12,240,[125,1]),packet(780,247,[2,247])],[packet(400,247,[248])]]);
  assert.equal(S.packetRuns(q.smf.sysex).length,1);
  assert.equal(GT.plan(q,{action:'delete',bar:2,count:1}).count,1);
});

test('Same-port edits inside a transfer are blocked with beat bounds. Touching its end or using another port is safe',()=>{
  const p=read([[packet(12,240,[125,1]),packet(108,247,[2,247]),on(150),off(195)]]);
  const initial=write(p,0);
  p.tracks[0].notes[0].startTime=.625;
  for(const fmt of [0,1])assert.throws(()=>write(p,fmt),/0\.125–1\.125/);
  assert.deepEqual(M.original(p),initial);
  const omit={...p,smf:{...p.smf,sysex:[]}};
  assert.equal(rows(omit).find(e=>e.status===144).tick,60);
  p.tracks[0].notes[0].startTime=1.125;
  assert.deepEqual(rows(p,0).filter(e=>e.tick===108).map(e=>e.status),[247,144]);
  p.tracks[0].events.push({type:'cc',number:1,value:21,beat:.5});
  assert.throws(()=>write(p),/SysEx/);
  const separate=read([[port(0,4),packet(12,240,[125,1]),packet(108,247,[2,247])],
    [port(0,9),on(24),off(48)]]);
  assert.deepEqual(associated(rows(separate)).map(e=>e[2]),[4,4]);
  assert.deepEqual(M.messages(separate.tracks).flatMap(row=>row.events).map(e=>e.data[0]).filter(s=>s>=240),[]);
});

test('Legacy payloads, port names and unknown suffixes stay local during synchronization',()=>{
  const p=read([[meta(0,9,chinese),chan(0,1),meta(0,3,chinese),meta(0,6,a),meta(0,5,line),meta(0,89,[1,0,199]),
    tempo(0,500000,[17]),meter(0,4,2,[18]),tempo(24,600000,[19]),meter(24,3,2,[20]),on(48,61,1),off(64,61,1)]]);
  S.setEncoding(p,'gb18030');
  const visible=Sync.capture(p,true);
  assert.doesNotMatch(JSON.stringify(visible),/midiText|midiPrefix|midiEncoding|midiFile|midiTempoTail|midiMeterTail/);
  assert.deepEqual(visible.meta.map(e=>e.data),[[1,0]]);
  assert.equal(visible.tracks[0].name,'中文');
  assert.notEqual(visible.tracks[0].midiDevice,'中文');
  const local=Sync.localize(visible,p);
  assert.deepEqual(write(local,0),write(p,0));
  assert.deepEqual(local.meta.find(e=>e.type===89).data,[1,0,199]);
  assert.equal(local.markers[0].midiText,p.markers[0].midiText);
  assert.equal(local.midiTempoTail,p.midiTempoTail);
  assert.equal(local.meters[0].midiMeterTail,p.meters[0].midiMeterTail);
  assert.equal(Sync.localize(visible,null).midiFile,undefined);
});


test('A generated child name does not disturb simultaneous prefix, lyric and marker order',()=>{
  const p=read([[meta(0,3,chinese),chan(0,1),meta(0,5,a),meta(0,6,b),on(4,60,1),off(30,60,1)]]);
  const all=rows(p,1);
  assert.deepEqual(all.filter(e=>e.track===1&&e.tick===0).map(e=>e.meta),[3,32,5,6]);
  S.setEncoding(p,'windows-1252');
  p.tracks[0].name='中文';p.markers[0].text='好';
  const changed=rows(p,0);
  assert.deepEqual(tags(changed,3)[0].data,u8('中文'));
  assert.deepEqual(tags(changed,6)[0].data,u8('好'));
});


test('Existing mixed SysEx warns on import. Only recorded same-tick ranks survive a projection',()=>{
  const raw=smf([[packet(12,240,[125,1]),[12,176,11,64],on(12),packet(108,247,[2,247]),off(121)]]);
  const {project,warnings}=M.read(raw,'mixed');
  assert.ok(warnings.some(w=>w.includes('SysEx')&&w.includes('发送顺序')));
  const p=disk(project);delete p.midiFile;
  assert.deepEqual(rows(p,0).filter(e=>e.tick===12&&e.status<255).map(e=>e.status),[240,176,144]);
  const n=p.tracks[0].notes[0];
  n.startTime=.5;
  assert.throws(()=>write(p,1),/SysEx/);
  n.startTime=.125;n.onOrder=[.5,3];
  assert.throws(()=>write(p,0),/SysEx/);
  n.onOrder=[.125,80];
  assert.throws(()=>write(p,0),/SysEx/);
  n.onOrder=[.125,3];
  assert.doesNotThrow(()=>write(p,0));
  const plain=smf([[packet(12,240,[125]),packet(108,247,[247]),on(194),off(240)]]);
  const good=M.read(plain,'untouched');
  assert.ok(!good.warnings.some(w=>w.includes('发送顺序')));
  good.project.tracks[0].notes[0].startTime=.125;
  good.project.tracks[0].notes[0].onOrder=[.125,3];
  assert.throws(()=>write(good.project,0),/SysEx/);
});

test('Merging track headers keeps independent FF7F and track names clear of other-track FF20',()=>{
  const tracks=[
    [meta(0,3,[65]),tempo(0,500000)],
    [meta(0,127,[1]),chan(0,1),meta(0,3,[66]),on(60,60,1),off(90,60,1)],
    [meta(0,127,[2]),meta(0,3,[67]),chan(0,2),meta(0,4,[70]),on(50,61,2),off(95,61,2)],
    [meta(0,127,[3]),chan(0,3),meta(0,3,[68]),meta(0,5,[71]),on(58,62,3),off(96,62,3)],
    [meta(0,5,[72]),on(59,63,4),off(97,63,4)]
  ];
  const p=read(tracks);
  assert.deepEqual(Buffer.from(write(p,1)),Buffer.from(smf(tracks)));
  for(const doc of [p,{...p,midiFile:undefined}]){
    let ch;
    const names={},independent=[],list=rows(doc,0);
    for(const e of list){
      if(e.status<240)ch=undefined;
      if(e.meta===32)ch=e.data[0];
      if(e.meta===127){assert.equal(ch,undefined);independent.push(e.data[0]);}
      if([3,4,5].includes(e.meta))names[e.data[0]]=ch;
    }
    assert.deepEqual(independent,[1,2,3]);
    assert.equal(names[70],2);assert.equal(names[71],3);assert.equal(names[72],undefined);
    if(doc.midiFile)assert.deepEqual(names,{65:undefined,66:1,67:undefined,68:3,70:2,71:3,72:undefined});
    assert.deepEqual(list.filter(e=>e.status<240).map(e=>e.tick),[50,58,59,60,90,95,96,97]);
  }
});

test('FF20-prefixed names follow each channel through type 0, renaming and type 1, with one prefix per label',()=>{
  const src=smf([[meta(0,3,[65]),chan(0,2),meta(0,3,chinese),meta(0,5,[70]),
    chan(0,4),meta(0,3,[67]),meta(0,5,[71]),on(5,63,4),on(6,61,2),on(8,50,0),
    off(27,63,4),off(33,61,2),off(37,50,0)]]);
  const p=M.read(src,'source').project;
  const names=p=>p.tracks.map(t=>[t.channel,t.name]).sort((a,b)=>a[0]-b[0]);
  assert.deepEqual(names(p),[[0,'A'],[2,'中文'],[4,'C']]);
  assert.deepEqual(Buffer.from(write(p,0)),Buffer.from(src));
  assert.equal(tags(rows(p,1),32).length,2);
  assert.deepEqual(names(repack(p,1)),names(p));
  p.tracks.find(t=>t.channel===4).name='Other';
  for(const format of [0,1]){
    const out=rows(p,format);
    assert.equal(tags(out,32).length,2);
    assert.equal(tags(out,3).filter(e=>e.data.join()===chinese.join()).length,1);
    assert.deepEqual(names(repack(p,format)),names(p));
  }
});
