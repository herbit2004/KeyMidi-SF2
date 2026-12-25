'use strict';

// A SoundFont owns one immutable PCM store. A region only points into that store.
class SoundFont {
  constructor(buffer, filename = 'SoundFont', onProgress) {
    const v = new DataView(buffer);
    const check = (ok, what) => { if (!ok) throw Error('SF2 文件不完整或不支持 · ' + what); };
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
        pos = offset + size + (size & 1);
      }
    }
    scan(12, 8 + u32(4));
    const info = chunks.get('INFOifil'), name = chunks.get('INFOINAM');
    check(info?.size >= 4 && u16(info.offset) === 2, '仅支持未压缩的 SF2 v2.x');
    this.filename = filename;
    this.name = name ? str(name.offset, Math.min(name.size, 150)) : filename;
    this.version = '2.' + String(u16(info.offset + 2)).padStart(2, '0');
    const data = chunks.get('sdtasmpl'), low = chunks.get('sdtasm24');
    check(data?.size && !(data.size & 1) && str(data.offset) !== 'OggS', '需要 PCM 采样');
    this.pcm = new Int16Array(buffer, data.offset, data.size / 2);
    this.low = low && low.size >= this.pcm.length ? new Uint8Array(buffer, low.offset, this.pcm.length) : null;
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
    const zones = (preset, headers) => {
      const prefix = preset ? 'p' : 'i', target = preset ? 41 : 53;
      const bags = table(prefix+'bag', 4, u16);
      const gens = table(prefix+'gen', 4, i => [u16(i), i16(i+2)]);
      let prev = 0;
      for (const bag of bags) { check(bag >= prev && bag <= gens.length, prefix+'bag'); prev = bag; }
      return headers.slice(0,-1).map((header, index) => {
        const end = headers[index+1].bag, list = [];
        check(header.bag <= end && end < bags.length, prefix+'gen');
        let global = {};
        for (let b = header.bag; b < end; b++) {
          const local = Object.fromEntries(gens.slice(bags[b], bags[b+1]));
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
        for (const z of instrument.list) {
          check(++count <= 500000, '区域过多');
          const sample = this.samples[z[53] & 65535];
          check(sample, '乐器引用的采样不存在');
          if (sample.type & 0x8000) continue; // external ROM
          const amount = (op, fallback = 0) => (p[op] ?? 0) + (z[op] ?? fallback);
          const min = op => Math.max((p[op] ?? 0) & 255, (z[op] ?? 0) & 255);
          const max = op => Math.min((p[op] ?? 0x7f00) >>> 8, (z[op] ?? 0x7f00) >>> 8);
          if (min(43) > max(43) || min(44) > max(44)) continue;
          const start = sample.start + amount(0) + amount(4)*32768;
          const end = sample.end + amount(1) + amount(12)*32768;
          const ls = sample.loopStart + amount(2) + amount(45)*32768;
          const le = sample.loopEnd + amount(3) + amount(50)*32768;
          check(start >= 0 && end <= this.pcm.length && sample.rate > 0, '采样越界');
          if (end <= start) continue;
          regions.push({
            sample, instrument:instrument.name, start, end, ls, le,
            lo:min(43), hi:max(43), soft:min(44), hard:max(44),
            mode: ls >= start && le <= end && le > ls ? (z[54] & 3) : 0,
            root:z[58] >= 0 ? z[58] : sample.root === 255 ? 60 : sample.root,
            scale:amount(56,100), tune:amount(51)*100 + amount(52) + sample.correction,
            fixedKey:z[46], fixedVel:z[47], pan:amount(17)/500, group:z[57] || 0,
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
          });
        }
      }
      if (!regions.length) continue;
      const {bank,program,name} = patch;
      const key = bank + ':' + program;
      const preset = {key,bank,program,name,regions};
      this.presets.push(preset);
      this.index.set(key,preset);
    }
    this.presets.sort((a,b) => a.bank - b.bank || a.program - b.program);
    check(this.presets.length, '未发现可演奏的预设');
    this.cache = new Map();
    this.bytes = 0;
  }
  match(preset, pitch, velocity) {
    return preset.regions.filter(r => pitch >= r.lo && pitch <= r.hi && velocity >= r.soft && velocity <= r.hard);
  }
  buffer(ctx, region) {
    const {start, end, sample} = region;
    const key = [start,end,sample.rate].join('/');
    if (this.cache.has(key)) {
      const buf = this.cache.get(key);
      this.cache.delete(key);
      this.cache.set(key,buf);
      return buf;
    }
    const buf = ctx.createBuffer(1, end-start, Math.min(96000,Math.max(8000,sample.rate)));
    const channel = buf.getChannelData(0);
    for (let j=0; j<channel.length; j++) {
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
