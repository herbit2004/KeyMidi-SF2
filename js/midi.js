'use strict';

const Midi = (() => {
  const ascii = str => [...str].map(c=>c.charCodeAt(0));
  const be16 = n => [n>>8,n&255];
  const be32 = n => [...be16(n>>>16),...be16(n&65535)];
  const vlq = n => {
    if (n<0 || n>0x0fffffff) throw Error('MIDI 事件间隔超出范围');
    const result=[n&127];
    while ((n>>>=7)) result.unshift(128|(n&127));
    return result;
  };
  function write(p) {
    const tracks=p.tracks.filter(t=>t.notes.some(n=>!n.muted && n.velocity>0));
    if (!tracks.length) throw Error('没有可导出的音符');
    const channels=new Map(), drums=new Set();
    const bytes=[...ascii('MThd'),0,0,0,6,0,1,...be16(tracks.length+1),1,224];
    function chunk(data) {
      data.push(0,255,47,0);
      bytes.push(...ascii('MTrk'),...be32(data.length));
      for (const b of data) bytes.push(b);
    }
    const tempo=Math.round(6e7/p.bpm);
    chunk([0,255,81,3,tempo>>>16,(tempo>>>8)&255,tempo&255,0,255,88,4,p.beatsPerMeasure||4,Math.log2(p.denominator),24,8]);
    for(const t of tracks) {
      let [bank,pg]=t.patch.split(':').map(Number);
      if (bank>16383 || pg>127) throw Error('音色编号超出标准 MIDI 范围');
      let ch;
      if (bank===128) {
        ch=9;
        drums.add(pg);
        if(drums.size>1) throw Error('MIDI 第 10 通道只能同时使用一种鼓组，请先统一鼓组或导出工程');
        bank=0;
      } else {
        if(!channels.has(t.patch)) channels.set(t.patch,channels.size+(channels.size>=9?1:0));
        ch=channels.get(t.patch);
        if(ch>15) throw Error('超过 15 种旋律音色，请分组导出或保存为工程');
      }
      const name=new TextEncoder().encode(t.name||Project.alias(t.patch)?.name||t.instrument);
      const data=[0,255,3,...vlq(name.length),...name,0,176|ch,0,bank>>7,0,176|ch,32,bank&127,0,192|ch,pg];
      const events=[];
      for(const n of t.notes) {
        if (n.muted || n.velocity<=0) continue;
        const tick=Math.round(n.startTime*480);
        events.push([tick,144|ch,n.midiNote,Math.max(1,Math.round(n.velocity))],
          [Math.max(tick+1,Math.round(n.endTime*480)),128|ch,n.midiNote,0]);
      }
      let last=0;
      for(const [time,...e] of events.sort((a,b)=>a[0]-b[0]||a[1]-b[1])) {
        data.push(...vlq(time-last),...e);
        last=time;
      }
      chunk(data);
    }
    return Uint8Array.from(bytes);
  }
  function read(buffer,title) {
    const v=new DataView(buffer), p=Project.create(), warnings=new Set();
    let i=0, limit=v.byteLength, tempoAt=Infinity, meterAt=Infinity;
    const check=(ok,msg='文件损坏')=>{if(!ok) throw Error('MIDI · '+msg);};
    const byte=()=>{check(i<limit);return v.getUint8(i++);};
    const word=()=>byte()*256+byte(), size=()=>word()*65536+word();
    const text=n=>{check(i+n<=limit);const s=new TextDecoder().decode(new Uint8Array(buffer,i,n));i+=n;return s;};
    const variable=()=>{
      let n=0;
      for(let k=0;k<4;k++){const b=byte();n=n*128+(b&127);if(b<128)return n;}
      throw Error('MIDI 时间值异常');
    };
    check(text(4)==='MThd','缺少 MThd');
    const h=size(), fmt=word(), tracks=word(), ppq=word();
    check(h>=6 && fmt<=1 && ppq>0 && ppq<32768,'支持格式 0 / 1 和 PPQN 时间制');
    i=8+h;
    p.title=title;
    p.tracks=[];
    for(let tr=0;tr<tracks;tr++){
      limit=v.byteLength;
      check(text(4)==='MTrk');
      const length=size();
      check(i+length<=limit);
      limit=i+length;
      const parts=new Map(), channels=Array.from({length:16},()=>({msb:0,lsb:0,pg:0,bank:0,down:new Map(),held:[],pedal:false}));
      let tick=0, running, name='';
      function end(n) {n.endTime=Math.max(n.startTime+1/ppq,tick/ppq);}
      while(i<limit) {
        tick+=variable();
        let status=byte();
        if(status<128){i--;status=running;}
        check(status>=128);
        if(status===255){
          const type=byte(), len=variable(), next=i+len;
          check(next<=limit);
          if(type===3) name=text(Math.min(len,64));
          if(type===81 && len===3){
            if(tempoAt!==Infinity) warnings.add('速度变化按首个 BPM 处理');
            if(tick<tempoAt){
              const bpm=6e7/(byte()*65536+word());
              p.bpm=Math.max(20,Math.min(300,Math.round(bpm*100)/100));tempoAt=tick;
            }
          }
          if(type===88 && len>=2){
            if(meterAt!==Infinity) warnings.add('按首个拍号处理');
            if(tick<meterAt){p.beatsPerMeasure=byte();p.denominator=2**byte();meterAt=tick;}
          }
          i=next;
          if(type===47) break;
          continue;
        }
        if(status===240 || status===247){const len=variable();i+=len;check(i<=limit);running=null;continue;}
        check(status<240);
        running=status;
        const type=status>>4,ch=status&15,c=channels[ch];
        const a=byte(),b=type===12||type===13?0:byte();
        check(a<128 && b<128);
        if(type===12){c.pg=a;c.bank=c.msb*128+c.lsb;}
        if(type===11){
          if(a===0)c.msb=b;
          if(a===32)c.lsb=b;
          if(a===64){c.pedal=b>=64;if(!c.pedal)c.held.splice(0).forEach(end);}
        }
        if(type===9 && b>0){
          const patch=(ch===9?128:c.bank)+':'+c.pg, id=ch+'-'+patch;
          if(!parts.has(id)){
            const t=Project.track(patch,p.tracks.length,{name});
            p.tracks.push(t);parts.set(id,t);
          }
          const n={midiNote:a,velocity:b,startTime:tick/ppq};
          parts.get(id).notes.push(n);
          if(!c.down.has(a))c.down.set(a,[]);
          c.down.get(a).push(n);
        } else if(type===8 || type===9){
          const n=c.down.get(a)?.shift();
          if(n) c.pedal?c.held.push(n):end(n);
        }
      }
      for(const c of channels) {
        c.held.forEach(end);
        for(const q of c.down.values())q.forEach(end);
      }
      i=limit;
    }
    check(p.tracks.length,'未找到音符');
    return {project:Project.parse(p,title),warnings:[...warnings]};
  }
  return {read,write};
})();
if(typeof module!=='undefined') module.exports=Midi;
