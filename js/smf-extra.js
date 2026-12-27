'use strict';

// File-only data. Never expose these packets through Midi.messages(), device
// routing, the sampler or MIDI learn. F7 can even contain arbitrary bytes.
const SmfExtra=(()=>{
  const ports=typeof module!=='undefined'?require('./smf-ports'):SmfPorts;
  const maxPacketBytes=8*1024*1024,maxPackets=65536,maxOriginal=16*1024*1024,maxPatterns=1024;
  function encode(bytes){
    let raw='';
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(raw);
  }
  function valid(data,limit){
    if(typeof data!=='string'||data.length%4 || data.length>4*Math.ceil(limit/3)||
       !/^[A-Za-z0-9+/]*={0,2}$/.test(data))throw Error('MIDI 附加数据有误');
    const size=data.length*3/4-(data.endsWith('==')?2:data.endsWith('=')?1:0);
    if(size>limit)throw Error('MIDI 附加数据过大');
    return size;
  }
  function decode(data,limit=maxPacketBytes){
    const size=valid(data,limit),raw=atob(data),bytes=new Uint8Array(size);
    for(let i=0;i<size;i++)bytes[i]=raw.charCodeAt(i);
    return bytes;
  }
  function timecode(division){
    if(!Number.isInteger(division)||division<1||division>65535)throw Error('MIDI 时间制有误');
    if(!(division&0x8000))return null;
    const code=(division>>8)-256,ticks=division&255;
    if(![-24,-25,-29,-30].includes(code)||!ticks)throw Error('MIDI SMPTE 时间制有误');
    const fps=code===-29?30000/1001:-code;
    return {code,fps,ticks,rate:fps*ticks};
  }
  function ticks(p,clock){
    const division=p.smf?.division||p.ppq||480,tc=timecode(division);
    return {division,at:tc?b=>Math.round(clock.seconds(b)*tc.rate):b=>Math.round(b*division)};
  }
  function remap(p,rests,clock){
    // SMPTE event positions currently hold seconds. Convert into editor
    // quarter notes after collecting and ordering every tempo change.
    let last=0,beat=0,bpm=p.bpm;
    p.tempos.sort((a,b)=>a.beat-b.beat);
    for(const t of p.tempos){
      beat+=(t.beat-last)*bpm/60;
      bpm=t.bpm;last=t.beat;t.beat=beat;
    }
    const timing=clock(p);
    for(const list of [p.meters,p.markers,p.meta,p.smf.sysex||[]]){
      for(const e of list)e.beat=timing.beat(e.beat);
    }
    for(const [tr,seconds] of rests)rests.set(tr,timing.beat(seconds));
    return timing;
  }
  function packets(values,number){
    if(!Array.isArray(values)||values.length>maxPackets)throw Error('MIDI SysEx 数量有误');
    let bytes=0;
    return values.map(item=>{
      if(!item||![240,247].includes(item.status))throw Error('MIDI SysEx 类型有误');
      bytes+=valid(item.data,maxPacketBytes-bytes);
      return {
        ...ports.parse(item,number),
        beat:number(item.beat,0,1e7,'SysEx'),
        source:number(item.source,0,65534,'SysEx',true),
        status:item.status,data:item.data,
        order:number(item.order,1,0xffffffff,'SysEx',true)
      };
    });
  }
  // Unpaired key releases belong to the file, never to the live event lane.
  // Preserve the original 8n or 9n/0 encoding, but accept no raw status bytes.
  function releases(values){
    const field=(v,max,integer=true)=>{
      if(!Number.isFinite(v) || v<0 || v>max || integer && !Number.isInteger(v))throw Error('MIDI 孤立抬键有误');
      return v;
    };
    if(!Array.isArray(values)||values.length>maxPackets)throw Error('MIDI 孤立抬键数量有误');
    return values.map(e=>{
      if(!e || !e.order || e.zeroOn!=null && (e.zeroOn!==true || e.release!==0) ||
         e.detached!=null && e.detached!==true)throw Error('MIDI 孤立抬键有误');
      const midiPort=field(e.midiPort??0,65535);
      if(midiPort>=256&&(!e.midiDevice||typeof e.midiDevice!=='string'||e.midiDevice.length>1024))throw Error('MIDI 端口名称有误');
      return {...(midiPort?{midiPort}:{}),...(midiPort>=256?{midiDevice:e.midiDevice}:{}),
        beat:field(e.beat,1e7,false),source:field(e.source,65534),channel:field(e.channel,15),
        key:field(e.key,127),release:field(e.release,127),order:field(e.order,0xffffffff),
        ...(e.zeroOn?{zeroOn:true}:{}),...(e.detached?{detached:true}:{})};
    });
  }
  // Check the actual SMF channel and rounded output ticks across ALL tracks.
  // Only inspect pitches with file-only releases. A sweep avoids a quadratic
  // search when many duplicates and long overlapping notes share a key.
  function safeOffs(p,channels,at,E){
    if(!p.smf?.orphanOffs?.length)return [];
    const rows=releases(p.smf.orphanOffs);
    const owners=new Set(),buckets=new Map(),keep=new Set();
    for(const [t,ch] of channels)if(t.midiSource!=null && ch===t.channel)owners.add((t.midiPort||0)*1048576+t.midiSource*16+ch);
    for(const e of rows){
      if(!e.detached && !owners.has((e.midiPort||0)*1048576+e.source*16+e.channel))continue;
      const key=((e.midiPort||0)*16+e.channel)*128+e.key;
      if(!buckets.has(key))buckets.set(key,{offs:[],notes:[]});
      buckets.get(key).offs.push({tick:at(e.beat),e});
    }
    for(const [t,ch] of channels)for(const n of t.notes){
      const group=buckets.get(((t.midiPort||0)*16+ch)*128+n.midiNote);
      if(!group||n.muted||n.velocity<=0)continue;
      const tick=at(n.startTime),end=Math.max(tick+1,at(E.keyUp(n)));
      group.notes.push({tick,end,source:ch===t.channel?t.midiSource:null,order:E.orderAt(n.onOrder,n.startTime)});
    }
    for(const {offs,notes} of buckets.values()){
      offs.sort((a,b)=>a.tick-b.tick);notes.sort((a,b)=>a.tick-b.tick);
      let i=0,last=-1,until=-1,onSource,onOrder;
      for(const {e,tick} of offs){
        if(tick!==last){
          last=tick;
          while(i<notes.length && notes[i].tick<tick)until=Math.max(until,notes[i++].end);
          onSource=notes[i]?.source;onOrder=Infinity;
          // A same-tick attack is safe only if the retained original order
          // places it AFTER this release in the very same SMF track.
          for(let j=i;j<notes.length && notes[j].tick===tick;j++)
            onOrder=notes[j].source===onSource?Math.min(onOrder,notes[j].order):0;
        }
        if(until<=tick && (onOrder===Infinity || onSource===e.source && onOrder>e.order))keep.add(e);
      }
    }
    return rows.filter(e=>keep.has(e));
  }
  function parse(obj,number,parseProject){
    if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('MIDI 附加数据有误');
    const out={};
    if(obj.division!=null){
      if(!timecode(obj.division))throw Error('MIDI SMPTE 时间制有误');
      out.division=obj.division;
    }
    if(obj.sysex!=null)out.sysex=packets(obj.sysex,number);
    if(obj.orphanOffs!=null)out.orphanOffs=releases(obj.orphanOffs);
    if(obj.sequence!=null){
      const {names,original,edits,index}=obj.sequence;
      if(!Array.isArray(names)||!names.length||names.length>maxPatterns || !Array.isArray(edits)||edits.length>=names.length)
        throw Error('MIDI 独立序列有误');
      const source=split(decode(original,maxOriginal));
      if(source.chunks.length!==names.length || source.division!==(out.division||source.division))throw Error('MIDI 独立序列有误');
      number(index,0,names.length-1,'MIDI 序列',true);
      const used=new Set([index]);
      out.sequence={index,names:names.map(x=>String(x).slice(0,128)),original,
        edits:edits.map(edit=>{
          const id=number(edit.index,0,names.length-1,'MIDI 序列',true);
          if(used.has(id)||edit.project?.smf?.sequence!=null)throw Error('MIDI 独立序列有误');
          used.add(id);
          const project=parseProject(edit.project);
          if((project.smf?.division||project.ppq)!==source.division)throw Error('MIDI 序列时间制不一致');
          return {index:id,project};
        })};
    }
    return out;
  }
  function split(bytes){
    const bad=()=>{throw Error('MIDI 格式 2 源文件有误');};
    if(bytes.length<14||bytes.length>maxOriginal)bad();
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(v.getUint32(0)!==0x4d546864||v.getUint32(4)<6||v.getUint16(8)!==2)bad();
    const count=v.getUint16(10),division=v.getUint16(12);
    timecode(division);
    if(!count||count>maxPatterns)bad();
    let pos=8+v.getUint32(4);
    const chunks=[];
    while(chunks.length<count){
      if(pos+8>bytes.length)bad();
      const end=pos+8+v.getUint32(pos+4);
      if(end>bytes.length)bad();
      if(v.getUint32(pos)===0x4d54726b)chunks.push({pos,end});
      pos=end;
    }
    return {bytes,division,chunks};
  }
  function single(source,index){
    const {bytes,chunks}=source,chunk=chunks[index];
    if(!chunk)throw Error('MIDI 独立序列有误');
    const out=new Uint8Array(14+chunk.end-chunk.pos);
    out.set(bytes.subarray(0,14));
    out.set([0,0,0,6,0,0,0,1],4);
    out.set(bytes.subarray(chunk.pos,chunk.end),14);
    return out.buffer;
  }
  function standalone(p){
    const copy={...p,smf:{...p.smf}};
    delete copy.smf.sequence;
    if(!Object.keys(copy.smf).length)delete copy.smf;
    return copy;
  }
  // A plain SMF archive is a private, immutable source for file export.
  // It is never interpreted as Web MIDI input or sent by live collaboration.
  function archive(file){
    if(!file||valid(file.data,maxOriginal)<14)throw Error('MIDI 原件有误');
    const head=atob(file.data.slice(0,20)),fmt=head.charCodeAt(9);
    if(head.slice(0,4)!=='MThd'||head.charCodeAt(8)!==0||fmt>1||file.format!==fmt)throw Error('MIDI 原件有误');
    return {format:fmt,data:file.data,...(file.conductor===true?{conductor:true}:{})};
  }
  function original(p){
    if(!p.smf?.sequence&&p.midiFile)return decode(archive(p.midiFile).data,maxOriginal);
    const sequence=p.smf?.sequence;
    if(!sequence)throw Error('工程没有格式 2 序列');
    const bytes=decode(sequence.original,maxOriginal),source=split(bytes);
    if(source.chunks.length!==sequence.names.length)throw Error('MIDI 独立序列有误');
    return bytes;
  }
  function readPatterns(buffer,title,read,active=0){
    if(buffer.byteLength>maxOriginal)throw Error('格式 2 源文件不能超过 16 MB');
    const source=split(new Uint8Array(buffer)),warnings=new Set(),names=[];
    const {chunks}=source;
    if(!Number.isInteger(active)||!chunks[active])throw Error('MIDI 独立序列有误');
    let project;
    for(let i=0;i<chunks.length;i++){
      const data=read(single(source,i),title,true);
      names.push(data.patternName||'');
      for(const w of data.warnings)warnings.add(w);
      if(i===active)project=data.project;
    }
    project.smf??={};
    project.smf.sequence={index:active,names,original:encode(source.bytes),edits:[]};
    return {project,warnings:[...warnings],format:2,sequences:names.slice()};
  }
  function select(p,index,read,parseProject){
    const seq=p.smf?.sequence;
    if(!Number.isInteger(index)||!seq||index<0||index>=seq.names.length)throw Error('MIDI 独立序列有误');
    if(index===seq.index)return p;
    const source=split(original(p)),edits=seq.edits.filter(edit=>edit.index!==index);
    const previous=standalone(p),baseline=read(single(source,seq.index),p.title,true).project;
    if(JSON.stringify(previous)!==JSON.stringify(baseline))edits.push({index:seq.index,project:previous});
    const stored=seq.edits.find(edit=>edit.index===index);
    const next=stored?parseProject(stored.project):read(single(source,index),p.title,true).project;
    next.title=p.title;next.smf??={};next.smf.sequence={...seq,index,edits};
    return next;
  }
  function writePatterns(p,read,write){
    const source=split(original(p)),seq=p.smf.sequence,changed=new Map();
    for(const entry of [...seq.edits,{index:seq.index,project:standalone(p)}]){
      const {index,project}=entry;
      if((project.smf?.division||project.ppq)!==source.division)throw Error('MIDI 序列时间制不一致');
      // Use the same event-level reconciliation for the edited sequence.
      // Its private mini-file is transient, never embedded in the project.
      const baseline=new Uint8Array(single(source,index));
      const current=write({...project,midiFile:{format:0,data:encode(baseline)}},0,true);
      if(current.length!==baseline.length||!current.every((v,i)=>v===baseline[i]))changed.set(index,current.subarray(14));
    }
    if(!changed.size)return source.bytes;
    const parts=[];
    let last=0;
    for(const [i,{pos,end}] of source.chunks.entries()){
      if(!changed.has(i))continue;
      parts.push(source.bytes.subarray(last,pos),changed.get(i));last=end;
    }
    parts.push(source.bytes.subarray(last));
    const out=new Uint8Array(parts.reduce((n,row)=>n+row.length,0));
    let at=0;
    for(const row of parts){out.set(row,at);at+=row.length;}
    return out;
  }
  return {archive,maxOriginal,encode,decode,timecode,ticks,remap,packets,safeOffs,parse,original,readPatterns,select,writePatterns,maxPackets,maxPacketBytes};
})();
if(typeof module!=='undefined')module.exports=SmfExtra;
