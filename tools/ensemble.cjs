'use strict';
// Offline maintainer tool. Builds a small SF2 from Frank Wen's MIT-licensed
// FluidR3 GM. Both the input and our complete license travel independently
// of the editor. No fetching, decoding service or package install is needed.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const check=require('node:assert/strict');
const sha=buf=>crypto.createHash('sha256').update(buf).digest('hex');
const sourceHash='74594e8f4250680adf590507a306655a299935343583256f3b722c48a1bc1cb0';
const programs=[9,19,40,41,42,43,44,45,46,47,48,49,52,53,56,57,59,60,68,69,70,71,72,73];
const license=fs.readFileSync(path.join(__dirname,'../assets/FluidR3-LICENSE.txt'),'utf8');

function word(n){const b=Buffer.alloc(2);b.writeUInt16LE(n&65535);return b;}
function chunk(tag,...parts){
  const data=Buffer.concat(parts),b=Buffer.alloc(8);
  b.write(tag);b.writeUInt32LE(data.length,4);
  return Buffer.concat([b,data,Buffer.alloc(data.length%2)]);
}
const list=(tag,...items)=>chunk('LIST',Buffer.from(tag),...items);
const info=(tag,str)=>chunk(tag,Buffer.from(str+(str.length%2?'\0':'\0\0'),'ascii'));
function read(source){
  check.equal(sha(source),sourceHash,'Expected the original FluidR3_GM.sf2 from Debian 3.1');
  const data={};
  function scan(i,end){
    while(i+8<=end){
      const tag=source.toString('ascii',i,i+4),size=source.readUInt32LE(i+4);
      if(tag==='LIST')scan(i+12,i+8+size);
      else data[tag]=source.subarray(i+8,i+8+size);
      i+=8+size+(size&1);
    }
  }
  scan(12,source.length);
  const rows=(tag,n)=>Array.from({length:data[tag].length/n},(_,i)=>data[tag].subarray(i*n,i*n+n));
  function records(p){
    const preset=p==='p',offset=preset?24:20;
    const headers=preset?rows('phdr',38):rows('inst',22),bags=rows(p+'bag',4);
    const gens=rows(p+'gen',4).map(g=>[g.readUInt16LE(),g.readInt16LE(2)]),mods=rows(p+'mod',10);
    return headers.slice(0,-1).map((header,i)=>{
      const zones=[];
      for(let j=header.readUInt16LE(offset);j<headers[i+1].readUInt16LE(offset);j++){
        const section=(records,pos)=>records.slice(bags[j].readUInt16LE(pos),bags[j+1].readUInt16LE(pos));
        zones.push({g:new Map(section(gens,0)),mods:section(mods,2)});
      }
      return {header:Buffer.from(header),zones};
    });
  }
  return {presets:records('p'),instruments:records('i'),samples:rows('shdr',46),
    pcm:new Int16Array(source.buffer,data.smpl.byteOffset,data.smpl.length/2)};
}
function write(records,prefix){
  const ph=prefix==='p',offset=ph?24:20;
  const head=[],bags=[],gens=[],mods=[];
  const index=()=>bags.push(Buffer.concat([word(gens.length),word(mods.length)]));
  // Key/velocity ranges precede the other generators. The terminal
  // instrument/sample reference must remain last when adding a generator.
  const order=op=>op===43?-2:op===44?-1:op===(ph?41:53)?100:op;
  for(const {header,zones} of records){
    header.writeUInt16LE(bags.length,offset);head.push(header);
    for(const {g,mods:zoneMods} of zones){
      index();
      for(const [op,amount] of [...g].sort(([a],[b])=>order(a)-order(b)))
        gens.push(Buffer.concat([word(op),word(amount)]));
      mods.push(...zoneMods);
    }
  }
  const end=Buffer.alloc(ph?38:22);end.write(ph?'EOP':'EOI');
  end.writeUInt16LE(bags.length,offset);head.push(end);index();
  return [chunk(ph?'phdr':'inst',...head),chunk(prefix+'bag',...bags),
    chunk(prefix+'mod',...mods,Buffer.alloc(10)),chunk(prefix+'gen',...gens,Buffer.alloc(4))];
}

// A low-pass filter before changing rates preserves attacks without aliasing.
// Keep short loops at the original rate. For longer loops use an exact whole
// number of output frames per cycle and store the corresponding sample rate.
function compact(pcm,h,loop){
  const start=h.readUInt32LE(20),end=h.readUInt32LE(24),rate=h.readUInt32LE(36);
  const a=h.readUInt32LE(28)-start,b=h.readUInt32LE(32)-start,n=b-a;
  const input=pcm.subarray(start,end);
  if(rate<=24000 || loop&&n<4096){
    let data=Buffer.from(input.buffer,input.byteOffset,input.byteLength);
    // Keep at least eight valid interpolation points beyond the loop.
    if(loop && input.length-b<8)
      data=Buffer.concat([data.subarray(0,b*2),data.subarray(a*2,(a+8)*2)]);
    return {data,a,b,rate};
  }
  const ratio=loop?Math.round(n*24000/rate)/n:24000/rate;
  const left=Math.round(a*ratio),right=Math.round(b*ratio);
  const count=Math.max(Math.round(input.length*ratio),loop?right+8:0);
  const data=Buffer.alloc(count*2);
  const phases=1024,K=24,cut=ratio*.91;
  const weights=Array.from({length:phases},(_,p)=>{
    const w=new Float64Array(2*K);
    let total=0;
    for(let i=0;i<2*K;i++){
      const x=i-K+1-p/phases,v=Math.PI*x;
      total+=w[i]=(x?Math.sin(v*cut)/v:cut)*(.42+.5*Math.cos(v/K)+.08*Math.cos(2*v/K));
    }
    return w.map(x=>x/total);
  });
  for(let j=0;j<count;j++){
    const pos=j/ratio,i=Math.floor(pos),w=weights[Math.floor((pos-i)*phases)];
    let value=0;
    for(let k=0;k<2*K;k++){
      let src=i-K+1+k;
      if(loop && src>=b)src-=n;
      if(src>=0 && src<input.length)value+=input[src]*w[k];
    }
    data.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(value))),j*2);
  }
  return {data,a:left,b:right,rate:Math.round(rate*ratio)};
}

// One coherent mic per desk. Hard-panned copies, sometimes in opposite
// phase, make a section jump across the stereo field as its pitch changes.
// Retain the less sharp side of each exposed problem zone. Corrections in
// cents refer to this particular PCM layer only, never to the track or SMF.
const right=new Set([1254,1252,1246,1244,1236,1230,1111]);
const cents=new Map([[1254,32],[1252,19],[1249,9],[1247,15],[1246,18],[1244,23],
  [1241,29],[1239,6],[1237,29],[1236,6],[1225,9],[1230,18],[313,-36]]);
// Set only the rate of player-controlled vibrato. The wheel still starts at
// zero. In particular there is no continuous oscillation on every attack.
const vibratoHz={40:5.6,41:5.3,42:5,43:4.6,44:5.2,48:5.4,49:5.1,
  52:5.3,53:5.65,56:5.1,57:4.7,59:5.2,60:4.75,
  68:5.25,69:5.05,70:4.85,71:5.3,72:5.7,73:5.45};
function build(source){
  const {presets,instruments,samples,pcm}=read(source);
  const selected=presets.filter(({header:h})=>!h.readUInt16LE(22)&&programs.includes(h.readUInt16LE(20)))
    .sort((a,b)=>a.header.readUInt16LE(20)-b.header.readUInt16LE(20));
  check.equal(selected.length,programs.length);
  const voices=[],mapping=new Map(),refs=new Map(),heads=[],audio=[];
  let cursor=0;
  for(const preset of selected)for(const {g} of preset.zones){
    if(!g.has(41))continue;
    const id=g.get(41);
    if(!mapping.has(id)){
      mapping.set(id,voices.length);
      const hz=vibratoHz[preset.header.readUInt16LE(20)];
      voices.push({...instruments[id],hz});
    }
    g.set(41,mapping.get(id));
  }
  for(const voice of voices){
    const name=voice.header.toString('ascii',0,20).split('\0')[0];
    const useRight=new Set(voice.zones.filter(({g})=>right.has(g.get(53))).map(({g})=>g.get(43)));
    voice.zones=voice.zones.filter(({g})=>!g.has(53)||!g.get(17)||useRight.has(g.get(43))===(g.get(17)>0));
    for(const {g} of voice.zones){
      if(!g.has(53))continue;
      const id=g.get(53),h=Buffer.from(samples[id]);
      const loop=!!(g.get(54)&1);
      for(const op of [0,1,2,3,4,12,45,50])check.ok(!g.get(op),'Unexpected FluidR3 offset');
      if(!refs.has(id)){
        const {data,a,b,rate}=compact(pcm,h,loop),length=data.length/2;
        if(loop)check.ok(8<=a&&b-a>=32&&b+8<=length);
        h.writeUInt32LE(cursor,20);h.writeUInt32LE(cursor+length,24);
        h.writeUInt32LE(cursor+(loop?a:8),28);h.writeUInt32LE(cursor+(loop?b:length-8),32);
        h.writeUInt32LE(rate,36);h.writeUInt16LE(0,42);h.writeUInt16LE(1,44);
        h.writeInt8(h.readInt8(41)+(cents.get(id)||0),41);
        refs.set(id,heads.length);heads.push(h);audio.push(data,Buffer.alloc(92));cursor+=length+46;
      }
      // Cover written violin and string harmonics, including the missing A#6.
      let lo=g.get(43)&255,hi=g.get(43)>>8;
      if(name==='Violin'&&lo===95)lo=94;
      if(name==='Violin'&&hi===101 || /^(Strings|Slow Strings|Tremolo Strings)$/.test(name)&&hi===96)hi=108;
      if(g.has(43))g.set(43,(hi<<8)+lo);
      g.delete(17);g.set(53,refs.get(id));
      if(voice.hz)g.set(24,Math.round(1200*Math.log2(voice.hz/8.176)));
    }
  }
  const eos=Buffer.alloc(46);eos.write('EOS');
  return chunk('RIFF',Buffer.from('sfbk'),
    list('INFO',chunk('ifil',word(2),word(1)),info('isng','EMU8000'),info('INAM','KeyMidi Ensemble'),
      info('IENG','Frank Wen / KeyMidi'),info('ICOP',license.split('\n')[0]),
      info('ICMT','Edited orchestral subset of FluidR3 GM. MIT license.\r\n'+license.trim().replace(/\n/g,'\r\n'))),
    list('sdta',chunk('smpl',...audio)),
    list('pdta',...write(selected,'p'),...write(voices,'i'),chunk('shdr',...heads,eos)));
}
if(require.main===module){
  const [, ,file,target]=process.argv;
  if(!file||!target)throw Error('node tools/ensemble.cjs <FluidR3_GM.sf2> <KeyMidi-Ensemble.sf2>');
  const bank=build(fs.readFileSync(file));
  const SoundFont=require('../js/sf2'),parsed=new SoundFont(bank.buffer.slice(bank.byteOffset,bank.byteOffset+bank.length));
  check.equal(parsed.presets.length,programs.length);check.ok(Object.values(parsed.issues).every(v=>!v));
  fs.writeFileSync(target,bank);
  console.log(sha(bank),bank.length,parsed.samples.length);
}
