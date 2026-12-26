'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{deflateRawSync}=require('node:zlib');
const Project=require('../js/project'),Zip=require('../js/portable-zip'),Audio=require('../js/audio-file');
const fixture=require('./sf2-fixture'),SoundFont=require('../js/sf2');
const id=(prefix,buffer)=>prefix+createHash('sha256').update(new Uint8Array(buffer)).digest('hex');
const file=(name,value)=>{
  const data=Buffer.from(value);
  return {name,blob:new Blob([data]),crc:Audio.checksum(data)};
};
const make=()=>{
  const bytes=fixture(),p=Project.create();p.title='Local <test> & 轨';
  const bank={fontId:id('sf-',bytes),fontName:'键盘.sf2'};
  Object.assign(p.tracks[0],bank);p.tracks.push(Project.track('0:4',1,bank));
  return {p,bytes,item:{...Zip.required(p)[0],blob:new Blob([bytes])}};
};
test('ZIP uses stored UTF-8 paths, editable JSON and one original file per bank identity',async()=>{
  const {p,item,bytes}=make();
  const text=Project.json(p,'TimGM6mb.sf2',{volume:.3}),blob=await Zip.pack(text,[item]);
  const raw=Buffer.from(await blob.arrayBuffer());
  assert.equal(raw.readUInt32LE(),0x04034b50);
  assert.equal(raw.readUInt16LE(raw.length-12),3);
  assert.equal(raw.readUInt16LE(8),0);
  const out=await Zip.inspect(blob);
  assert.equal(out.project.title,p.title);assert.equal(out.raw.fx.volume,.3);
  assert.deepEqual(out.raw,JSON.parse(text));
  assert.equal(out.assets.length,1);assert.equal(out.assets[0].name,item.name);
  const unpacked=await Zip.readAsset(out.assets[0]);
  assert.deepEqual(unpacked.bytes,new Uint8Array(bytes));assert.ok(new SoundFont(unpacked.bytes.buffer).presets.length);
  assert.equal(Zip.required(Project.create()).length,0);
});
test('Banks with identical original filenames stay distinct. Inactive sequence edits keep their bank.',async()=>{
  const {p,item}=make(),other=fixture({tones:[302,901]});
  const tr=Project.track('0:0',1,{fontId:id('sf-',other),fontName:item.name});
  p.smf={sequence:{edits:[{project:{tracks:[tr]}}]}};
  assert.equal(Zip.required(p).length,2);delete p.smf;
  p.tracks.push(tr);
  const items=Zip.required(p);items[0].blob=item.blob;items[1].blob=new Blob([other]);
  const out=await Zip.inspect(await Zip.pack(JSON.stringify(p),items));
  assert.notEqual(out.assets[0].entry.name,out.assets[1].entry.name);
  for(const a of out.assets)assert.equal(id('sf-',(await Zip.readAsset(a)).bytes),a.id);
});
test('Reference audio stays linked unless its file is explicitly provided. Missing banks remain addressable.',async()=>{
  const {p,item}=make(),voice=Buffer.from('local fixture');
  const reference={id:id('ref-',voice),name:'monitor.wav',size:voice.length,offset:.125,duration:1,volume:.6,muted:false};
  p.reference=reference;
  const parse=raw=>({...Project.parse(raw),reference:raw.reference});
  const links=Zip.required(p);
  const missing=await Zip.inspect(await Zip.pack(JSON.stringify(p),links),{parse});
  assert.equal(missing.assets.length,2);assert.ok(missing.assets.every(i=>!i.entry));
  assert.equal(missing.assets[0].id,item.id);assert.equal(missing.project.reference.offset,.125);
  links[1].blob=new Blob([voice]);
  const included=await Zip.inspect(await Zip.pack(JSON.stringify(p),links),{parse});
  assert.equal(included.assets[1].entry.name,'audio/'+reference.id+'.wav');
  assert.deepEqual(Buffer.from((await Zip.readAsset(included.assets[1])).bytes),voice);
  links[1].blob=new Blob([Buffer.alloc(voice.length)]);
  await assert.rejects(Zip.pack(JSON.stringify(p),links),/校验/);
});
test('Wrong original and altered ZIP are rejected. CRC-correct replacement still needs the right resource identity.',async()=>{
  const {p,item}=make();
  await assert.rejects(Zip.pack(JSON.stringify(p),[{...item,blob:new Blob(['x'])}]),/校验/);
  const blob=await Zip.pack(JSON.stringify(p),[item]),data=Buffer.from(await blob.arrayBuffer());
  const asset=(await Zip.inspect(blob)).assets[0];
  data[asset.entry.end-1]^=0x40;
  const broken=await Zip.inspect(new Blob([data]));
  await assert.rejects(Zip.readAsset(broken.assets[0]),/校验/);
  const wrong=file(asset.entry.name,'altered original');
  const meta={format:'KeyMidi-SF2',version:1,project:'project.json',
    resources:[{id:item.id,kind:item.kind,name:item.name,path:wrong.name,size:wrong.blob.size}]};
  const altered=Audio.zip([wrong,file('project.json',JSON.stringify(p)),file('manifest.json',JSON.stringify(meta))]);
  await assert.rejects(Zip.readAsset((await Zip.inspect(altered)).assets[0]),/校验/);
  data[30+12]^=1;
  await assert.rejects(Zip.inspect(new Blob([data])),/校验/);
});
test('Reject traversal, duplicate names, unknown files, devices, symlinks, overlap and oversized declarations',async()=>{
  const blank=await Zip.pack(JSON.stringify(Project.create()),[]);
  const manifest=file('manifest.json','{}'),project=file('project.json','{}');
  for(const name of ['../project.json','x\\bad.sf2','/tmp/x','C:/bad','project.json','bad.sf3','audio/../../evil','index.html']){
    await assert.rejects(Zip.inspect(Audio.zip([project,manifest,file(name,'x')])),/目录/);
  }
  for(const mutate of [
    (b,d)=>b.writeUInt32LE(0xa0000000,d+38),
    (b,d)=>b.writeUInt16LE(1,d+8),
    (b,d)=>b.writeUInt16LE(99,d+10),
    (b,d)=>b.writeUInt32LE(2,d+42),
    (b,d)=>b.writeUInt16LE(65535,b.length-12),
    (b,d)=>{b.writeUInt32LE(0x7fffffff,d+24);b.writeUInt32LE(0x7fffffff,d+20);},
    b=>b.writeUInt8('a'.charCodeAt(0),30)
  ]){
    const bytes=Buffer.from(await blank.arrayBuffer());mutate(bytes,bytes.readUInt32LE(bytes.length-6));
    await assert.rejects(Zip.inspect(new Blob([bytes])));
  }
  const ac=new AbortController();ac.abort();
  await assert.rejects(Zip.inspect(blank,{signal:ac.signal}),{name:'AbortError'});
  await assert.rejects(Zip.pack('{}',[],{signal:ac.signal}),{name:'AbortError'});
});
// Independent ZIP writer to exercise native deflate and trailing descriptors.
function compressed(project,short=false){
  const stream=[],directory=[];
  let offset=0;
  const manifest={format:'KeyMidi-SF2',version:1,project:'project.json',resources:[]};
  for(const [name,content] of [['manifest.json',manifest],['project.json',project]]){
    const data=Buffer.from(JSON.stringify(content)),compressed=deflateRawSync(data),crc=Audio.checksum(data);
    const size=short && name==='project.json'?10:data.length;
    const h=Buffer.alloc(30+name.length);
    h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(8,6);h.writeUInt16LE(8,8);h.writeUInt16LE(name.length,26);h.write(name,30);
    const descriptor=Buffer.alloc(16);descriptor.writeUInt32LE(0x08074b50);descriptor.writeUInt32LE(crc,4);
    descriptor.writeUInt32LE(compressed.length,8);descriptor.writeUInt32LE(size,12);
    const c=Buffer.alloc(46+name.length);
    c.writeUInt32LE(0x02014b50);h.copy(c,6,4,30);descriptor.copy(c,16,4);c.writeUInt32LE(offset,42);c.write(name,46);
    directory.push(c);stream.push(h,compressed,descriptor);offset+=h.length+compressed.length+descriptor.length;
  }
  const end=Buffer.alloc(22),central=Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(2,8);end.writeUInt16LE(2,10);
  end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
  return new Blob([...stream,central,end]);
}
test('Deflated, descriptor-based ZIP and streamed expansion limit',async()=>{
  const p=Project.create();p.title='Deflate';
  assert.equal((await Zip.inspect(compressed(p))).project.title,p.title);
  await assert.rejects(Zip.inspect(compressed(p,true)),/校验/);
  await assert.rejects(Zip.inspect(compressed({title:'Invalid'})),/tracks/);
});
