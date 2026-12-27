'use strict';

// A region references either the shared smpl block or one decoded SF3 sample.
class SoundFont {
  constructor(buffer, filename = 'SoundFont', onProgress) {
    const v = new DataView(buffer);
    const check = (ok, what) => { if (!ok) throw Error('SF2 / SF3 文件不完整或不支持 · ' + what); };
    const u16 = i => v.getUint16(i, true), i16 = i => v.getInt16(i, true), u32 = i => v.getUint32(i, true);
    const str = (i, n = 4) => new TextDecoder().decode(new Uint8Array(buffer, i, n)).split('\0')[0].trim();
    check(v.byteLength >= 12 && str(0) === 'RIFF' && str(8) === 'sfbk', '需要 RIFF sfbk 音色库');
    const chunks = new Map();
    function scan(pos, end, group = '') {
      check(end <= v.byteLength, 'RIFF 长度');
      while (pos + 8 <= end) {
        const tag = str(pos), size = u32(pos + 4), offset = pos + 8;
        check(offset + size <= end, tag);
        if (tag === 'LIST' && !group && size >= 4) scan(offset + 4, offset + size, str(offset));
        else chunks.set(group + tag, {offset, size});
        // Some SF3 writers omit the pad byte for smpl and its LIST.
        pos=offset+size;
        if(size&1 && pos<end && v.getUint8(pos)===0)pos++;
      }
    }
    scan(12, 8 + u32(4));
    const info = chunks.get('INFOifil'), name = chunks.get('INFOINAM');
    check(info?.size >= 4 && [2,3].includes(u16(info.offset)), '需要 SF2 或 SF3 音色库');
    this.major=u16(info.offset);
    this.filename = filename;
    this.name = name ? str(name.offset, Math.min(name.size, 150)) : filename;
    const minor=u16(info.offset+2),sf24=this.major===2 && minor>=4;
    this.version = this.major+'.' + String(minor).padStart(2, '0');
    this.issues={rom:0,empty:0,loop:0,stereo:0,low:0};
    const data = chunks.get('sdtasmpl'), low = chunks.get('sdtasm24');
    check(data?.size,'未找到内嵌采样，外部 ROM 不可用');
    check(this.major===3 || data.size>=4 && !(data.size&1) && str(data.offset)!=='OggS','采样数据错误');
    function table(tag, width, read) {
      const chunk = chunks.get('pdta' + tag);
      check(chunk && !(chunk.size % width), tag);
      return Array.from({length: chunk.size / width}, (_, n) => read(chunk.offset + n * width));
    }
    this.samples = table('shdr', 46, i => ({
      name:str(i,20), start:u32(i+20), end:u32(i+24), loopStart:u32(i+28), loopEnd:u32(i+32),
      rate:u32(i+36), root:v.getUint8(i+40), correction:v.getInt8(i+41), link:u16(i+42), type:u16(i+44)
    }));
    this.samples.pop(); // EOS
    let prefix=data.size;
    this.encodedCount=0;
    for(const [i,s] of this.samples.entries()){
      s.index=i;
      if(s.type&16){
        check(this.major===3 && s.start<s.end && s.end<data.size,'压缩采样长度');
        check(s.rate>=8000 && s.rate<=96000,'压缩采样率');
        prefix=Math.min(prefix,s.start);
        this.encodedCount++;
      }
    }
    check(!(prefix&1) && (!prefix || !(data.offset&1)),'未对齐的 PCM 数据');
    if(this.encodedCount)this.encoded=new Uint8Array(buffer,data.offset,data.size);
    this.pcm=prefix?new Int16Array(buffer,data.offset,prefix/2):new Int16Array(0);
    // SF2.04 §6.2. An unrelated or malformed low-byte plane must not
    // corrupt valid 16-bit PCM. Hybrid SF3 uses only its leading PCM block.
    const frames=this.pcm.length;
    this.low=frames && low && (this.major===3?low.size>=frames:sf24 && low.size===frames+(frames&1))
      ?new Uint8Array(buffer,low.offset,frames):null;
    if(frames && low && !this.low)this.issues.low++;
    const merge=(global,local)=>{
      if(!global.length)return local;
      if(!local.length)return global;
      const byKey=new Map();
      for(const m of [...global,...local])byKey.set([m.src,m.dest,m.aux,m.shape].join('/'),m);
      return [...byKey.values()];
    };
    const zones = (preset, headers) => {
      const prefix = preset ? 'p' : 'i', target = preset ? 41 : 53;
      const bags = table(prefix+'bag', 4, i=>({gen:u16(i),mod:u16(i+2)}));
      const mods = table(prefix+'mod',10,i=>({
        src:u16(i),dest:u16(i+2),value:i16(i+4),aux:u16(i+6),shape:u16(i+8)
      }));
      this[prefix+'modCount']=bags.at(-1)?.mod||0;
      const gens = table(prefix+'gen', 4, i => [u16(i), i16(i+2)]);
      let prev={gen:0,mod:0};
      for(const bag of bags){
        check(bag.gen>=prev.gen && bag.gen<=gens.length && bag.mod>=prev.mod && bag.mod<=mods.length,prefix+'bag');
        prev=bag;
      }
      return headers.slice(0,-1).map((header, index) => {
        const end = headers[index+1].bag, list = [];
        check(header.bag <= end && end < bags.length, prefix+'gen');
        let global = {mods:[]};
        for (let b = header.bag; b < end; b++) {
          const first=bags[b],next=bags[b+1];
          const local=Object.fromEntries(gens.slice(first.gen,next.gen));
          check(next.mod-first.mod<=2048,'单个分区的调制器过多');
          const block=mods.slice(first.mod,next.mod);
          for(const m of block){
            if(!(m.dest&32768))continue;
            const dest=block[m.dest&32767];
            if(dest)(dest.inputs??=[]).push(m);
          }
          local.mods=merge(global.mods,block.filter(m=>!(m.dest&32768)));
          if (local[target] != null) list.push({...global, ...local});
          else if (b === header.bag) global = local;
        }
        return {...header, list};
      });
    };
    const instruments = zones(false, table('inst', 22, i => ({name:str(i,20), bag:u16(i+20)})));
    const patches = zones(true, table('phdr', 38, i => ({
      name:str(i,20), program:u16(i+20), bank:u16(i+22), bag:u16(i+24)
    })));
    this.presets = [];
    this.index = new Map();
    let count = 0;
    let processed=0;
    for (const patch of patches) {
      if(onProgress && ++processed%Math.max(1,Math.ceil(patches.length/32))===0)onProgress(processed,patches.length);
      const regions = [];
      for (const p of patch.list) {
        const instrument = instruments[p[41] & 65535];
        check(instrument, '预设引用的乐器不存在');
        let pairs;
        for (const z of instrument.list) {
          check(++count <= 500000, '区域过多');
          const sample = this.samples[z[53] & 65535];
          check(sample, '乐器引用的采样不存在');
          if(sample.type&0x8000){this.issues.rom++;continue;} // external ROM
          const amount = (op, fallback = 0) => (p[op] ?? 0) + (z[op] ?? fallback);
          const min = op => Math.max((p[op] ?? 0) & 255, (z[op] ?? 0) & 255);
          const max = op => Math.min(127,((p[op] ?? 0x7f00) >>> 8)&255,((z[op] ?? 0x7f00) >>> 8)&255);
          if (min(43) > max(43) || min(44) > max(44)) continue;
          // §8.5: sample offsets are absolute instrument generators. A
          // stray preset offset must never reach into an adjacent sample.
          const offset=(fine,coarse)=>(z[fine]||0)+32768*(z[coarse]||0);
          const encoded=!!(sample.type&16);
          // A negative instrument offset must not disguise an invalid
          // sample header. Modulators still use the original bounds.
          if(!encoded)check(sample.start<=sample.end && sample.end<=this.pcm.length,'采样越界');
          const start = (encoded?0:sample.start) + offset(0,4);
          const end = (encoded?0:sample.end) + offset(1,12);
          const ls = sample.loopStart + offset(2,45);
          const le = sample.loopEnd + offset(3,50);
          check(start>=0 && (encoded || end<=this.pcm.length) && sample.rate>0,'采样越界');
          if(!encoded && end<=start){this.issues.empty++;continue;}
          let mode=z[54]&1?z[54]&3:0;
          if(mode && !encoded && (ls<start || le>end || le<=ls)){mode=0;this.issues.loop++;}
          const region={
            sample, instrument:instrument.name, start, end, ls, le,
            lo:min(43), hi:max(43), soft:min(44), hard:max(44),
            mode,
            imod:z.mods,pmod:p.mods,chorus:amount(15),room:amount(16),
            root:z[58]>=0 && z[58]<=127 ? z[58] : sample.root>127 ? 60 : sample.root,
            scale:amount(56,100), tune:amount(51)*100 + amount(52) + sample.correction,
            fixedKey:z[46]<=127?z[46]:undefined,fixedVel:z[47]<=127?z[47]:undefined,
            pan:amount(17)/500,group:z[57]>0 && z[57]<=127?z[57]:0,
            // EMU-compatible initial attenuation. Separate from envelope centibels.
            gain:10 ** (-.4*Math.max(0, amount(48))/200), cutoff:amount(8,13500), resonance:amount(9),
            modPitch:amount(7), modCutoff:amount(11), modDelay:amount(25,-12000),
            modAttack:amount(26,-12000), modHold:amount(27,-12000), modDecay:amount(28,-12000),
            modSustain:Math.max(0,Math.min(1,1-amount(29)/1000)), modRelease:amount(30,-12000),
            modKeyHold:amount(31), modKeyDecay:amount(32),
            lfoDelay:amount(21,-12000), lfoHz:8.176*2**(amount(22)/1200),
            lfoPitch:amount(5), lfoCutoff:amount(10), lfoVolume:amount(13),
            vibDelay:amount(23,-12000), vibHz:8.176*2**(amount(24)/1200), vibPitch:amount(6),
            delay:amount(33,-12000), attack:amount(34,-12000), hold:amount(35,-12000),
            decay:amount(36,-12000), sustain:10 ** (-Math.max(0, amount(37))/200),
            release:amount(38,-12000), keyHold:amount(39), keyDecay:amount(40)
          };
          if(sf24)region.sf24=true;
          // §7.10. A reciprocal stereo link describes two real zones of
          // one instrument. It does not itself create another voice.
          const side=sample.type&15;
          if(side===2 || side===4){
            const other=this.samples[sample.link];
            if(other && !(other.type&0x8000) && other.link===sample.index &&
                (other.type&15)===6-side && other.rate===sample.rate){
              const right=side===2?sample.index:other.index;
              pairs??=new Map();
              if(!pairs.has(right))pairs.set(right,{id:count,sides:0});
              const pair=pairs.get(right);
              pair.sides|=side;region.stereo=pair.id;
            }else this.issues.stereo++;
          }
          regions.push(region);
        }
        if(pairs)for(const pair of pairs.values())if(pair.sides!==6)this.issues.stereo++;
      }
      if (!regions.length) continue;
      const {bank,program,name} = patch;
      const key = bank + ':' + program;
      const preset = {key,bank,program,name,regions};
      this.presets.push(preset);
      this.index.set(key,preset);
    }
    this.presets.sort((a,b) => a.bank - b.bank || a.program - b.program);
    check(this.presets.length,this.issues.rom?'未找到内嵌采样，外部 ROM 不可用':'未发现可演奏的预设');
    this.cache = new Map();
    this.bytes = 0;
  }
  async decodeCompressed(report=()=>{},makeContext=rate=>new OfflineAudioContext(1,1,rate)){
    if(!this.encoded)return this;
    const contexts=new Map(),samples=this.samples.filter(s=>s.type&16);
    let done=0,next=0,decodedBytes=0,failed=false;
    const decode=async()=>{
      while(!failed && next<samples.length){
        const sample=samples[next++],rate=sample.rate;
        const bytes=this.encoded.slice(sample.start,sample.end+1);
        if(!contexts.has(rate)){
          if(contexts.size>=4)contexts.delete(contexts.keys().next().value);
          contexts.set(rate,makeContext(rate));
        }
        let audio;
        try{audio=await contexts.get(rate).decodeAudioData(bytes.buffer);}
        catch{throw Error('浏览器无法解码 SF3 采样「'+sample.name+'」，请使用兼容的 SF2 文件');}
        if(failed)return;
        if(!audio.length || audio.numberOfChannels!==1)throw Error('SF3 需要独立的单声道采样');
        decodedBytes+=audio.length*4;
        if(decodedBytes>512*1024*1024)throw Error('SF3 解码超过 512 MiB，请选择较小的音色库');
        sample.data=audio.getChannelData(0);
        report(++done,samples.length);
      }
    };
    try{await Promise.all([decode(),decode()]);}
    catch(err){failed=true;throw err;}
    for(const p of this.presets)for(const r of p.regions){
      if(!(r.sample.type&16))continue;
      r.end+=r.sample.data.length;
      if(r.start>=r.end || r.end>r.sample.data.length)throw Error('SF3 解码后采样范围有误');
      if(r.mode && (r.ls<r.start || r.le>r.end || r.le<=r.ls)){r.mode=0;this.issues.loop++;}
    }
    this.decodedBytes=decodedBytes;
    delete this.encoded;
    return this;
  }
  match(preset, pitch, velocity) {
    const hit=preset.regions.filter(r=>pitch>=r.lo&&pitch<=r.hi&&velocity>=r.soft&&velocity<=r.hard);
    // TimGM has hard key limits even on chromatic GM programs. Extend the
    // edge by at most a minor third. Sampler still plays the requested key.
    // Never fill an internal split, a velocity gap, a kit or a user bank.
    if(hit.length||this.id!=='builtin'||preset.bank!==0||preset.program>=120||pitch<0||pitch>127)return hit;
    let lo=128,hi=-1;
    for(const region of preset.regions){
      lo=Math.min(lo,region.lo);
      hi=Math.max(hi,region.hi);
    }
    const edge=pitch<lo?lo:pitch>hi?hi:null;
    if(edge==null||Math.abs(edge-pitch)>3)return hit;
    const near=preset.regions.filter(r=>edge>=r.lo&&edge<=r.hi&&velocity>=r.soft&&velocity<=r.hard);
    if(!near.length||near.some(r=>r.scale!==100||r.fixedKey>=0))return hit;
    near.extendedFrom=edge;
    return near;
  }
  buffer(ctx, region) {
    const {start, end, sample} = region;
    const key = [sample.index,start,end,sample.rate].join('/');
    if (this.cache.has(key)) {
      const buf = this.cache.get(key);
      this.cache.delete(key);
      this.cache.set(key,buf);
      return buf;
    }
    if(!(start>=0 && start<end && end<=(sample.data?.length??this.pcm.length)))
      throw Error('SF2 / SF3 文件不完整或不支持 · 采样越界');
    const buf = ctx.createBuffer(1, end-start, Math.min(96000,Math.max(8000,sample.rate)));
    const channel = buf.getChannelData(0);
    if(sample.data)channel.set(sample.data.subarray(start,end));
    else for (let j=0; j<channel.length; j++) {
      channel[j] = this.pcm[start+j]/32768 + (this.low ? this.low[start+j]/8388608 : 0);
    }
    this.cache.set(key,buf);
    this.bytes += buf.length*4;
    while (this.bytes > 64*1024*1024 && this.cache.size > 1) {
      const first = this.cache.keys().next().value;
      this.bytes -= this.cache.get(first).length*4;
      this.cache.delete(first);
    }
    return buf;
  }
}
if (typeof module !== 'undefined') module.exports = SoundFont;
