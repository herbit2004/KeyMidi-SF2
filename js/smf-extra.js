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
  // SMF text has no mandatory character set. Keep opaque bytes for
  // legacy labels and decode only for display. Never round-trip through
  // a replacement character, even on a machine without the legacy codec.
  const encodings=['auto','gb18030','big5','shift_jis','euc-kr','windows-1252'];
  const readers=new Map();
  function strict(bytes,charset){
    try{
      if(!readers.has(charset))readers.set(charset,new TextDecoder(charset,{fatal:true}));
      return readers.get(charset).decode(bytes);
    }catch{return null;}
  }
  function unicode(bytes){
    if(bytes[0]===255&&bytes[1]===254)return strict(bytes,'utf-16le');
    if(bytes[0]===254&&bytes[1]===255)return strict(bytes,'utf-16be');
    return strict(bytes,'utf-8');
  }
  function decodeText(bytes,charset='auto'){
    const unicodeText=unicode(bytes);
    if(unicodeText!=null)return unicodeText;
    if(charset!=='auto'&&encodings.includes(charset)){
      const text=strict(bytes,charset);
      if(text!=null)return text;
    }
    const gb=strict(bytes,'gb18030'),jp=strict(bytes,'shift_jis');
    // Full-width kana in Shift JIS are more useful evidence than
    // half-width Katakana, which often arise from GB or Big5 pairs.
    if(jp&&/[ぁ-ゖァ-ヺ]/.test(jp)&&bytes.some(v=>v===130||v===131))return jp;
    if(gb!=null&&/[一-鿿]/.test(gb)&&!/[\ue000-\uf8ff]/.test(gb))return gb;
    const big=strict(bytes,'big5');
    if(big&&/[一-鿿]/.test(big)&&!/[\ue000-\uf8ff]/.test(big))return big;
    if(jp&&/[ぁ-ゖァ-ヺ一-鿿]/.test(jp))return jp;
    const west=strict(bytes,'windows-1252');
    if(west!=null)return west;
    let text='';
    for(const b of bytes)text+=String.fromCharCode(b);
    return text;
  }
  // Only non-standard extra bytes travel with tempo/meter edits. Large
  // payloads stay in the private archive, identified by their event offset.
  function suffix(buffer,start,stop,offset,field){
    if(stop<=start)return {};
    if(stop-start>65536)return offset<=maxOriginal?{[field+'At']:offset}:{};
    return {[field]:encode(new Uint8Array(buffer,start,stop-start))};
  }
  function retained(item,field){
    if(item[field]!=null){
      valid(item[field],65536);
      return {[field]:item[field]};
    }
    const key=field+'At',offset=item[key];
    if(offset==null)return {};
    if(!Number.isSafeInteger(offset)||offset<14||offset>maxOriginal)throw Error('MIDI 附加数据有误');
    return {[key]:offset};
  }
  function textFields(item,lyric=false){
    const fields=lyric?{}:retained(item,'midiText');
    if((lyric||fields.midiText)&&item.midiEncoding!=null){
      if(!encodings.includes(item.midiEncoding))throw Error('MIDI 文本编码有误');
      if(item.midiEncoding!=='auto')fields.midiEncoding=item.midiEncoding;
    }
    return fields;
  }
  function caption(bytes,limit){
    const text=decodeText(bytes.subarray(0,65536)).slice(0,limit),utf8=new TextEncoder().encode(text);
    if(bytes.length>65536||bytes.length===utf8.length&&utf8.every((byte,i)=>byte===bytes[i]))return {text};
    return {text,midiText:encode(bytes)};
  }
  function captionBytes(type,text,item){
    if(item?.midiText){
      const bytes=decode(item.midiText,65536);
      if(text===decodeText(bytes,item.midiEncoding).slice(0,type===3?64:256))return bytes;
    }
    return new TextEncoder().encode(text);
  }
  // FF 01 normally carries arbitrary text. Only a declared Soft Karaoke
  // lyric track (or a distinctly delimited KAR line) is eligible. No
  // metadata is relabelled when opening or saving the file.
  function karWords(p){
    const plain=(p.meta||[]).filter(e=>e.type===1&&e.data.length);
    const words=new Set();
    if(!plain.length)return words;
    const tagged=plain.some(e=>e.data[0]===64&&
      /^@KMIDI KARAOKE FILE(?:\s|$)/i.test(String.fromCharCode(...e.data.slice(0,32))));
    if(!tagged&&p.midiFile?.container!=='kar'&&p.smf?.sequence?.container!=='kar')return words;
    const track=e=>e.source??0,declared=new Set(),lines=new Set(),timed=new Set();
    for(const e of plain){
      if(e.data[0]===64){
        if([76,108].includes(e.data[1]))declared.add(track(e));
        continue;
      }
      if(e.beat>0)timed.add(track(e));
      if(e.data[0]===92||e.data[0]===47)lines.add(track(e));
    }
    for(const e of plain)if(e.data[0]!==64&&
      (declared.size?declared.has(track(e)):lines.has(track(e))&&timed.has(track(e))))words.add(e);
    return words;
  }
  function legacyText(p,limit=Infinity){
    const list=[];
    const consider=(item,field,max)=>{
      if(list.length>=limit||field&&!item.midiText)return;
      const bytes=field?decode(item.midiText,65536):Uint8Array.from(item.data);
      if(unicode(bytes)!=null)return;
      if(field&&item[field]!==decodeText(bytes,item.midiEncoding).slice(0,max))return;
      list.push({item,field,max,bytes});
    };
    for(const t of p.tracks){consider(t,'name',64);if(list.length>=limit)return list;}
    for(const m of p.markers||[]){consider(m,'text',256);if(list.length>=limit)return list;}
    const words=karWords(p);
    for(const e of p.meta||[])if(e.type===5||words.has(e)){consider(e,null);if(list.length>=limit)return list;}
    return list;
  }
  function setEncoding(p,charset){
    if(!encodings.includes(charset))throw Error('MIDI 文本编码有误');
    const rows=legacyText(p);
    for(const {item,field,bytes,max} of rows){
      if(field)item[field]=decodeText(bytes,charset).slice(0,max);
      if(charset==='auto')delete item.midiEncoding;
      else item.midiEncoding=charset;
    }
    if(p.meta)p.meta=p.meta.slice();
  }
  // F7 without an open F0 is an independent escape. Keep port and
  // source ownership separate when grouping a multi-packet transfer.
  function packetRuns(packets){
    const open=new Map(),runs=[];
    for(const p of packets||[]){
      const key=p.source+'/'+ports.port(p);
      const tail=atob(p.data.slice(-4));
      const last=tail.charCodeAt(tail.length-1)===247;
      if(p.status===240){
        open.delete(key);
        if(!last){const run=[p];runs.push(run);open.set(key,run);}
      }else if(open.has(key)){
        open.get(key).push(p);
        if(last)open.delete(key);
      }
    }
    return runs.filter(list=>list.length>1);
  }
  // Some writers put a same-tick channel group after an open F0. Keep
  // only the original ranked boundary events when projecting such a file.
  // Record a rank ceiling so moving an unrelated event here is not enough.
  function mixedTransfers(packets,raw){
    const runs=packetRuns(packets);
    if(!runs.length)return false;
    const starts=new Set(runs.map(r=>r[0])),stops=new Set(runs.map(r=>r.at(-1)));
    const active=new Map(),last=new Map();
    let mixed=false;
    for(let i=raw.length-1;i>=0;i--){
      const e=raw[i],{packet,port}=e,count=active.get(port)||0;
      if(stops.has(packet)){
        if(count)mixed=true;else last.delete(port);
        active.set(port,count+1);
      }else if(starts.has(packet)){
        const voice=last.get(port);
        if(voice?.tick===e.tick&&voice.midiOrder)packet.boundaryOrder=voice.midiOrder[1];
        active.set(port,count-1);
      }else if(!packet&&count){
        mixed=true;
        if(last.get(port)?.tick!==e.tick)last.set(port,e);
      }
    }
    return mixed;
  }
  // A different channel event cannot be transmitted during a continued
  // SysEx on the same port. Use actual output ticks, including the order
  // of a key released on either boundary. Independent F7 escapes stay free.
  function transferConflict(runs,rows,conductor,at,E){
    if(!runs.length)return;
    const byPort=new Map(),before=(a,b)=>a.tick-b.tick||a.order-b.order;
    const edge=p=>({tick:at(p.beat),order:p.order+2});
    for(const run of runs){
      const first=run[0],last=run.at(-1),id=ports.port(first);
      if(!byPort.has(id))byPort.set(id,[]);
      byPort.get(id).push({run,start:edge(first),stop:edge(last)});
    }
    for(const spans of byPort.values()){
      spans.sort((a,b)=>before(a.start,b.start));
      for(let i=1;i<spans.length;i++)if(before(spans[i].start,spans[i-1].stop)<0)return spans[i-1].run;
    }
    function check(events,port){
      for(const e of events){
        if(e.data[0]===255)continue;
        const spans=byPort.get(e.port??port);
        if(!spans)continue;
        let tick=at(e.beat);
        if(e.off&&!e.same)tick=Math.max(tick,at(e.off.startTime)+1);
        const pos={tick,order:e.order};
        let a=0,b=spans.length;
        while(a<b){
          const mid=(a+b)>>>1;
          if(before(spans[mid].start,pos)<0)a=mid+1;else b=mid;
        }
        const span=spans[a-1];
        if(!span||before(pos,span.stop)>=0||e.transfer===span.run[0])continue;
        const head=span.run[0];
        if(head.boundaryOrder&&head.beat===e.beat){
          const mark=E.orderAt(e.note?.onOrder||e.off?.offOrder||e.event?.midiOrder,e.beat);
          if(mark>head.order&&mark<=head.boundaryOrder&&e.order===mark+2)continue;
        }
        return span.run;
      }
    }
    for(const row of rows){
      const conflict=check(row.events,ports.port(row.t));
      if(conflict)return conflict;
    }
    return check(conductor,0);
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
        ...(item.midiPrefix!=null?ports.association(item,number):ports.parse(item,number)),
        beat:number(item.beat,0,1e7,'SysEx'),
        source:number(item.source,0,65534,'SysEx',true),
        status:item.status,data:item.data,
        ...(item.status===240&&item.boundaryOrder!=null?{boundaryOrder:number(item.boundaryOrder,1,0xffffffff,'SysEx',true)}:{}),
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
      const {source,tag}=sequenceSource(obj.sequence);
      if(source.division!==(out.division||source.division))throw Error('MIDI 独立序列有误');
      number(index,0,names.length-1,'MIDI 序列',true);
      const used=new Set([index]);
      out.sequence={index,names:names.map(x=>String(x).slice(0,128)),original,...tag,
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
  // The only interpreted RIFF content is one top-level RMID data chunk.
  // Walk by little-endian chunk sizes including the WORD pad. Never descend
  // into DLS, LIST or manufacturer blocks or resolve filenames/links.
  const riff=v=>v.byteLength>=4&&v.getUint32(0)===0x52494646;
  const tooLarge='RMID 原件不能超过 16 MiB';
  const rmidNotice='RMID 仅用 SF2 播放，附带块仅存于原件。常规导出为独立 .mid';
  function payload(bytes){
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(!riff(v))return bytes;
    if(bytes.length>maxOriginal)throw Error(tooLarge);
    if(bytes.length<12||v.getUint32(8)!==0x524d4944)throw Error('需要 RIFF RMID 文件');
    const bad=()=>{throw Error('RMID 块长度或对齐有误');};
    if(v.getUint32(4,true)!==bytes.length-8)bad();
    let start=0,end=0,chunks=0;
    for(let at=12;at<bytes.length;){
      if(at+8>bytes.length)bad();
      if(++chunks>maxPackets)throw Error('RMID 块数量过多');
      const size=v.getUint32(at+4,true),next=at+8+size+(size&1);
      if(next>bytes.length)bad();
      if(v.getUint32(at)===0x64617461){
        if(start)throw Error('RMID 包含多个 data 块');
        start=at+8;end=start+size;
      }
      at=next;
    }
    if(end-start<14||v.getUint32(start)!==0x4d546864)throw Error('RMID 缺少标准 MIDI 数据');
    const size=v.getUint32(start+4),format=v.getUint16(start+8),tracks=v.getUint16(start+10);
    if(size<6||size+8>end-start||format>2||!tracks||(!format&&tracks!==1))throw Error('RMID 缺少标准 MIDI 数据');
    // Copy exactly this range. SMF offsets, private metadata references and
    // future edited exports must all be relative to the MThd at byte zero.
    return new Uint8Array(bytes.subarray(start,end));
  }
  const label=(wrapped,kind)=>wrapped?{container:'rmid'}:kind==='kar'?{container:'kar'}:{};
  function sequenceSource(sequence){
    const bytes=decode(sequence.original,maxOriginal),smf=payload(bytes),source=split(smf);
    if(source.chunks.length!==sequence.names.length)throw Error('MIDI 独立序列有误');
    return {bytes,source,tag:label(bytes!==smf,sequence.container)};
  }
  // Keep one private immutable archive. Its header, not a claimed JSON
  // extension, determines whether an outer RIFF structure must be checked.
  function stored(file,full=false){
    if(!file||valid(file.data,maxOriginal)<14)throw Error('MIDI 原件有误');
    const first=atob(file.data.slice(0,20)),wrapped=first.startsWith('RIFF');
    const bytes=full||wrapped?decode(file.data,maxOriginal):null,smf=wrapped?payload(bytes):bytes;
    const head=wrapped?String.fromCharCode(...smf.subarray(0,14)):first,fmt=head.charCodeAt(9);
    if(head.slice(0,4)!=='MThd'||head.charCodeAt(8)!==0||fmt>1||file.format!==fmt)throw Error('MIDI 原件有误');
    const archive={format:fmt,data:file.data,...label(wrapped,file.container),...(file.conductor===true?{conductor:true}:{})};
    return {archive,bytes,smf};
  }
  const archive=file=>stored(file).archive;
  const midiBytes=p=>stored(p.midiFile,true).smf;
  const extension=p=>{
    const kind=(p.smf?.sequence||p.midiFile)?.container;
    return kind==='rmid'?'.rmi':kind==='kar'?'.kar':'.mid';
  };
  function original(p){
    if(!p.smf?.sequence&&p.midiFile)return stored(p.midiFile,true).bytes;
    const sequence=p.smf?.sequence;
    if(!sequence)throw Error('工程没有格式 2 序列');
    return sequenceSource(sequence).bytes;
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
    const {source}=sequenceSource(seq),edits=seq.edits.filter(edit=>edit.index!==index);
    const previous=standalone(p),baseline=read(single(source,seq.index),p.title,true).project;
    if(JSON.stringify(previous)!==JSON.stringify(baseline))edits.push({index:seq.index,project:previous});
    const stored=seq.edits.find(edit=>edit.index===index);
    const next=stored?parseProject(stored.project):read(single(source,index),p.title,true).project;
    next.title=p.title;next.smf??={};next.smf.sequence={...seq,index,edits};
    return next;
  }
  function writePatterns(p,read,write){
    const seq=p.smf?.sequence,changed=new Map();
    if(!seq)throw Error('工程没有格式 2 序列');
    const {source}=sequenceSource(seq);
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
  return {archive,maxOriginal,encode,decode,timecode,ticks,remap,packets,safeOffs,parse,original,readPatterns,select,writePatterns,maxPackets,maxPacketBytes,
    riff,tooLarge,rmidNotice,payload,midiBytes,extension,
    suffix,retained,encodings,decodeText,textFields,caption,captionBytes,karWords,legacyText,setEncoding,packetRuns,mixedTransfers,transferConflict};
})();
if(typeof module!=='undefined')module.exports=SmfExtra;
