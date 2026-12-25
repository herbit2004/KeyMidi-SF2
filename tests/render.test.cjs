'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const SoundFont=require('../js/sf2'), SFMod=require('../js/sf-mod');
const MidiEvents=require('../js/events'),AudioFile=require('../js/audio-file');
const fixture=require('./sf2-fixture');
const cc=(number,value)=>({type:'cc',number,value});
const ogg=fs.readFileSync(path.join(__dirname,'fixture-tone.ogg'));

test('SF2 调制器按本地覆盖全局、预设叠加、重复控制不累加',()=>{
  const make=v=>[149,52,v,0,0];
  const bank=new SoundFont(fixture({imod:[make(100)],local:[make(10)],pmod:[make(30)]}));
  const [soft,hard]=bank.presets[0].regions;
  assert.equal(bank.imodCount,2);assert.equal(bank.pmodCount,1);
  const state=MidiEvents.apply(MidiEvents.state(),cc(21,127));
  const fine=r=>SFMod.evaluate(r,state,60,90)[52];
  assert.equal(fine(soft),40);assert.equal(fine(hard),130);
  assert.equal(fine(soft),40);
  MidiEvents.apply(state,cc(21,0));
  assert.equal(fine(soft),0);assert.equal(fine(hard),0);
  const muted=new SoundFont(fixture({imod:[[0x502,48,0,0,0]]}));
  assert.equal(SFMod.evaluate(muted.presets[0].regions[0],state,60,30)[48],0);
  assert.ok(SFMod.evaluate(soft,state,60,30)[48]>0);
});

test('曲线、双极性、源乘积、绝对值、联动输入与触后',()=>{
  const state=MidiEvents.state();
  state.pressure=127;state.poly[57]=95;
  state.cc[10]=0;
  const source=code=>SFMod.source(code,state,60,64,57);
  assert.equal(source(0x28a),-1);assert.equal(source(0x38a),1);
  state.cc[10]=64;
  assert.equal(source(0x28a),0);
  assert.equal(source(0xc02),1);assert.equal(source(0xd02),0);
  assert.equal(source(0x02),64/127);
  assert.equal(source(0x03),60/127);
  assert.ok(SFMod.curve(.5,1)<.5 && SFMod.curve(.5,2)>.5);
  const bank=new SoundFont(fixture({imod:[
    [13,32769,127,0,0],[127,52,-254,10,2],[13,51,12,0,0],[13,17,300,0,99]
  ]}));
  const a=SFMod.evaluate(bank.presets[0].regions[0],state,60,64,57);
  assert.equal(a[51],12);assert.equal(a[52],190);assert.equal(a[17],0);
  assert.equal(SFMod.evaluate({},state,60,64,57)[6],50+50*95/127);
  const r=bank.presets[0].regions[0];
  const delta=new Float64Array(60);delta[0]=4;delta[1]=-20;delta[33]=1800;delta[3]=10000;
  const adj=SFMod.prepare(r,delta);
  assert.equal(adj.start,r.start+4);assert.equal(adj.end,r.end-20);
  assert.equal(adj.delay,r.delay+1800);assert.equal(adj.mode,0);
  assert.equal(r.mode,1);
});

test('RPN 音高范围、粗调与微调分别保留，NRPN 不误改',()=>{
  const state=MidiEvents.state();
  const send=(...pairs)=>pairs.forEach(pair=>MidiEvents.apply(state,cc(...pair)));
  send([101,0],[100,0],[6,12],[38,35],[100,1],[6,96],[38,1],[100,2],[6,61]);
  assert.equal(state.range,12.35);assert.equal(state.coarse,-3);
  assert.equal(state.fine,50+100/8192);
  send([99,10],[98,1],[6,127],[38,127]);
  assert.equal(state.coarse,-3);assert.equal(state.fine,50+100/8192);
  state.bend=-8192;
  assert.ok(Math.abs(SFMod.evaluate({},state,60,90)[59]+1235)<1e-6);
  send([121,0]);assert.equal(state.bend,0);
});

test('SF3 压缩字节边界、循环相对位置、混合 PCM 和缓存释放',async()=>{
  const file=new SoundFont(fixture({ogg})),samples=new Float32Array(6400).fill(.25),progress=[];
  const decoder=rate=>({decodeAudioData:async bytes=>{
    assert.equal(rate,16000);assert.deepEqual(Buffer.from(bytes),ogg);
    return {length:samples.length,numberOfChannels:1,getChannelData:()=>samples};
  }});
  await file.decodeCompressed((...v)=>progress.push(v),decoder);
  const [a,b]=file.presets[0].regions;
  assert.equal(file.major,3);assert.equal(file.encodedCount,1);assert.equal(file.decodedBytes,25600);
  assert.equal(file.pcm.length,846);assert.equal(file.low.length,846);assert.equal(a.end,800);
  assert.equal(b.start,0);assert.equal(b.end,6400);assert.equal(b.ls,80);assert.equal(b.le,3200);assert.equal(b.mode,3);
  assert.deepEqual(progress,[[1,1]]);assert.equal(file.encoded,undefined);
  const ctx={createBuffer:(_,length)=>{const data=new Float32Array(length);return {length,getChannelData:()=>data};}};
  assert.equal(file.buffer(ctx,b).getChannelData(0)[3],.25);
  assert.equal(file.buffer(ctx,b),file.buffer(ctx,b));assert.equal(file.bytes,25600);
  assert.equal(await file.decodeCompressed(),file);assert.equal(b.end,6400);
  const invalid=new SoundFont(fixture({ogg}));
  await assert.rejects(invalid.decodeCompressed(undefined,()=>({decodeAudioData:async()=>{throw Error();}})),/无法解码/);
  await assert.rejects(invalid.decodeCompressed(undefined,()=>({decodeAudioData:async()=>({numberOfChannels:2,length:80})})),/单声道/);
});

const buffer=(a,b=a)=>({numberOfChannels:2,sampleRate:48000,getChannelData:i=>i?b:a});
const bytes=async blob=>Buffer.from(await blob.arrayBuffer());
test('WAV 格式、裁切、符号、交错、单声道奇数字节填充与归一化',async()=>{
  const signal=buffer([.1,-1,0,1],[.1,1,0,-1]);
  const integer=await bytes((await AudioFile.wav(signal,{start:1,bits:16})).blob);
  assert.equal(integer.length,56);assert.equal(integer.toString('ascii',0,4),'RIFF');
  assert.equal(integer.readUInt32LE(24),48000);assert.equal(integer.readUInt32LE(28),192000);
  assert.equal(integer.readInt16LE(44),-32768);assert.equal(integer.readInt16LE(46),32767);
  const raw=await AudioFile.wav(buffer([-1,0,1]),{mono:true});
  const data=await bytes(raw.blob);
  assert.equal(data.length,54);assert.equal(data.readUInt32LE(4),46);assert.equal(data.readUInt32LE(40),9);
  assert.equal(data.readIntLE(44,3),-8388608);assert.equal(data.readIntLE(50,3),8388607);assert.equal(data[53],0);
  assert.equal(raw.crc,AudioFile.checksum(data));
  const normalized=await bytes((await AudioFile.wav(buffer([0,.001,-.002]),{normalize:true,bits:32})).blob);
  assert.equal(normalized.readUInt16LE(20),3);assert.equal(normalized.toString('ascii',36,40),'fact');
  assert.equal(normalized.readUInt32LE(44),3);
  assert.ok(Math.abs(normalized.readFloatLE(72)+.98)<1e-6);
  await assert.rejects(AudioFile.wav(signal,{start:4}),/格式/);
  await assert.rejects(AudioFile.wav(buffer([NaN])),/无效/);
  await assert.rejects(AudioFile.wav(signal,{},undefined,AbortSignal.abort()),{name:'AbortError'});
});

test('分轨 ZIP 的 CRC32、UTF-8、中央目录与长度限制',async()=>{
  const crc=AudioFile.checksum(Buffer.from('123456789'));
  assert.equal(crc,0xcbf43926);
  const entry={name:'01 钢琴.wav',blob:new Blob(['123456789']),crc};
  const zip=await bytes(AudioFile.zip([entry,{...entry,name:'02 鼓.wav'}]));
  assert.equal(zip.readUInt32LE(),0x04034b50);assert.equal(zip.readUInt16LE(6),0x800);
  assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length-12),2);
  const dir=zip.readUInt32LE(zip.length-6);
  assert.equal(zip.readUInt32LE(dir),0x02014b50);assert.equal(zip.readUInt32LE(dir+16),crc);
  assert.equal(zip.toString('utf8',dir+46,dir+46+zip.readUInt16LE(dir+28)),entry.name);
  assert.throws(()=>AudioFile.zip([]),/数量/);
  assert.throws(()=>AudioFile.header(0xffffffff,48000,2,32),/过大/);
});
