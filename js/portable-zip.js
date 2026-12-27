'use strict';

// Stored ZIP on write. On read, inspect headers and bounds up front, then
// materialize one declared resource at a time. No paths touch the filesystem.
const PortableZip=(()=>{
  const codec=typeof module!=='undefined'?require('./audio-file'):AudioFile;
  const projectModel=typeof module!=='undefined'?require('./project'):Project;
  const MB=1048576,limits={count:128,total:768*MB,font:512*MB,audio:96*MB,project:64*MB,manifest:MB};
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const sf=/^sf-[a-f0-9]{64}$/,ref=/^ref-(?:[a-f0-9]{64}|crc-[a-f0-9]{8}-\d{1,9})$/;
  const title=name=>String(name||'').split(/[\\/]/).at(-1).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,255);
  const invalid='工程包目录或文件格式有误',integrity='文件内容校验失败',oversize='工程包超出大小或文件数量限制';
  const check=(ok,message=invalid)=>{if(!ok)throw Error(message);};
  function pathFor(item){
    const {kind,id,name}=item;
    if(kind==='font'){
      check(sf.test(id),'无法核对音色原件，请用本机版重新载入');
      return 'soundfonts/'+id+(/\.sf3$/i.test(name)?'.sf3':'.sf2');
    }
    const ext=/\.(wav|wave|mp3|m4a|aac|flac|ogg|opus|aif|aiff|webm)$/i.exec(name);
    check(kind==='audio' && ref.test(id) && ext);
    return 'audio/'+id+'.'+ext[1].toLowerCase();
  }
  function required(project){
    const assets=new Map();
    // An edited SMF format-2 sequence may have its own custom bank.
    const projects=[project,...(project.smf?.sequence?.edits||[]).map(e=>e.project)];
    for(const p of projects)for(const t of p.tracks){
      const id=t.fontId;
      if(!id || id==='builtin' || id==='ensemble' || assets.has(id))continue;
      assets.set(id,{id,kind:'font',name:title(t.fontName)||id,color:t.color});
    }
    // Only the active monitor may be included, and only by explicit choice.
    const a=project.reference;
    if(a){
      check(ref.test(a.id) && Number.isSafeInteger(a.size) && a.size>0 && a.size<=limits.audio && !assets.has(a.id));
      assets.set(a.id,{id:a.id,kind:'audio',name:title(a.name),size:a.size});
    }
    check(assets.size<=limits.count-2,oversize);
    return [...assets.values()];
  }
  async function checksum(bytes,signal){
    let crc=0,stamp=performance.now();
    for(let at=0;at<bytes.length;at+=MB){
      codec.cancelled(signal);
      crc=codec.checksum(bytes.subarray(at,at+MB),crc);
      if(performance.now()-stamp>14){await codec.pause();stamp=performance.now();}
    }
    return crc;
  }
  async function verify(item,bytes,crc){
    if(item.id.startsWith('ref-crc-')){
      check(item.id==='ref-crc-'+crc.toString(16).padStart(8,'0')+'-'+bytes.length,integrity);return;
    }
    check(globalThis.crypto?.subtle,'此环境无法核对原件，请用本机版打开');
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    const value=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
    check((item.kind==='font'?'sf-':'ref-')+value===item.id,integrity);
  }
  // All files are supplied by the user or by the local, content-addressed
  // vault. No embedded URLs, script tags, user paths or library identifiers.
  async function pack(text,resources,{signal,progress=()=>{}}={}){
    const files=[],listed=[];
    codec.cancelled(signal);
    const project=new Blob([text]);
    check(project.size>0 && project.size<=limits.project && resources.length<=limits.count-2,oversize);
    let total=project.size;
    const add=async(name,blob,item)=>{
      const bytes=new Uint8Array(await blob.arrayBuffer());
      const crc=await checksum(bytes,signal);
      if(item)await verify(item,bytes,crc);
      codec.cancelled(signal);
      files.push({name,blob,crc});
    };
    await add('project.json',project);
    const seen=new Set();
    for(const resource of resources){
      const {kind,id,blob}=resource,name=title(resource.name)||id;
      check(!seen.has(id) && ['font','audio'].includes(kind));seen.add(id);
      const item={kind,id,name,path:null,size:0};
      if(blob){
        check(blob.size>0 && blob.size<=limits[kind] && (total+=blob.size)<=limits.total,oversize);
        check(kind!=='audio'||blob.size===resource.size,integrity);
        item.path=pathFor(item);item.size=blob.size;
        progress(name,listed.length/resources.length);
        await add(item.path,blob,item);
      }
      listed.push(item);
    }
    const manifest={format:'KeyMidi-SF2',version:1,project:'project.json',resources:listed,
      notice:'Built-in sounds are supplied by KeyMidi. Keep the original files. Check the licenses for custom SoundFonts and audio before sharing.'};
    const info=new Blob([JSON.stringify(manifest,null,2)+'\n']);
    check(info.size<=limits.manifest && total+info.size<=limits.total,oversize);
    await add('manifest.json',info);
    progress('',1);
    return codec.zip(files);
  }
  function limit(name){
    if(name==='project.json')return limits.project;
    if(name==='manifest.json')return limits.manifest;
    if(name==='audio/'||name==='soundfonts/')return 0;
    if(/^soundfonts\/sf-[a-f0-9]{64}\.sf[23]$/.test(name))return limits.font;
    if(/^audio\/ref-(?:[a-f0-9]{64}|crc-[a-f0-9]{8}-\d{1,9})\.(wav|wave|mp3|m4a|aac|flac|ogg|opus|aif|aiff|webm)$/.test(name))return limits.audio;
    throw Error(invalid);
  }
  async function slice(file,start,end){
    check(start>=0 && end>=start && end<=file.size);
    const buffer=await file.slice(start,end).arrayBuffer(),view=new DataView(buffer);
    return {u16:i=>view.getUint16(i,true),u32:i=>view.getUint32(i,true),length:buffer.byteLength,
      name:(i,n)=>decoder.decode(new Uint8Array(buffer,i,n))};
  }
  async function directory(file,signal){
    check(file?.size>=22);check(file.size<=limits.total+3*MB,oversize);
    const tail=await slice(file,Math.max(0,file.size-65557),file.size);
    let e=tail.length-22;
    while(e>=0 && (tail.u32(e)!==0x06054b50||e+22+tail.u16(e+20)!==tail.length))e--;
    check(e>=0 && !tail.u16(e+4) && !tail.u16(e+6));
    const count=tail.u16(e+10),size=tail.u32(e+12),offset=tail.u32(e+16);
    check(count===tail.u16(e+8) && count>=2 && offset+size===file.size-tail.length+e);
    check(count<=limits.count && size<=MB,oversize);
    const dir=await slice(file,offset,offset+size),entries=new Map();
    let pos=0,total=0;
    for(let i=0;i<count;i++){
      codec.cancelled(signal);
      check(pos+46<=size && dir.u32(pos)===0x02014b50);
      const flags=dir.u16(pos+8),method=dir.u16(pos+10),crc=dir.u32(pos+16);
      const packed=dir.u32(pos+20),length=dir.u32(pos+24),n=dir.u16(pos+28);
      const next=pos+46+n+dir.u16(pos+30)+dir.u16(pos+32),local=dir.u32(pos+42);
      const mode=dir.u32(pos+38)>>>28;
      check(n>=1 && n<=160 && next<=size && !dir.u16(pos+34) && local+30+n<=offset);
      const name=dir.name(pos+46,n),max=limit(name);
      check(!entries.has(name) && (mode===0 || mode===(max?8:4)));
      check(!(flags&~(method===8?0x80e:0x808)) && (method===8 || (method===0 && packed===length)));
      check(length<=max && (total+=length)<=limits.total,oversize);
      check(max?length>0:(!length && !packed && !crc));
      const header=await slice(file,local,local+30+n);
      check(header.u32(0)===0x04034b50 && header.u16(6)===flags && header.u16(8)===method &&
        header.u16(26)===n && header.name(30,n)===name);
      const start=local+30+n+header.u16(28);
      let end=start+packed;
      check(end<=offset);
      if(flags&8){
        const desc=await slice(file,end,Math.min(end+16,offset));
        check(desc.length>=12);
        const at=desc.u32(0)===0x08074b50?4:0;
        check(at+12<=desc.length && desc.u32(at)===crc && desc.u32(at+4)===packed && desc.u32(at+8)===length);
        end+=at+12;
      }else check(header.u32(14)===crc && header.u32(18)===packed && header.u32(22)===length);
      entries.set(name,{name,local,end,method,crc,length,source:file.slice(start,start+packed)});
      pos=next;
    }
    check(pos===size);
    let last=0;
    for(const entry of [...entries.values()].sort((a,b)=>a.local-b.local)){
      check(entry.local===last);last=entry.end;
    }
    check(last===offset);
    entries.delete('soundfonts/');entries.delete('audio/');
    return entries;
  }
  async function unpack(entry,signal){
    codec.cancelled(signal);
    let bytes;
    if(!entry.method)bytes=new Uint8Array(await entry.source.arrayBuffer());
    else{
      let stream;
      try{stream=entry.source.stream().pipeThrough(new DecompressionStream('deflate-raw'));}
      catch{throw Error('浏览器不支持此压缩方式，请改用存储模式');}
      const reader=stream.getReader();
      // A declared size is an upper bound, never an instruction to allocate
      // memory before the corresponding bytes have actually arrived.
      let got=0;
      const chunks=[];
      try{
        for(;;){
          codec.cancelled(signal);
          const {done,value}=await reader.read();
          if(done)break;
          check((got+=value.byteLength)<=entry.length,integrity);
          chunks.push(value);
        }
      }catch(e){await reader.cancel().catch(()=>{});throw e;}
      finally{reader.releaseLock();}
      check(got===entry.length,integrity);
      bytes=new Uint8Array(got);let pos=0;
      for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.byteLength;}
    }
    check(bytes.length===entry.length && await checksum(bytes,signal)===entry.crc,integrity);
    return bytes;
  }
  async function inspect(file,{signal,parse=projectModel.parse}={}){
    const entries=await directory(file,signal);
    const read=async name=>{
      check(entries.has(name),'需要 KeyMidi 便携工程包');
      const data=await unpack(entries.get(name),signal);entries.delete(name);
      try{return JSON.parse(decoder.decode(data));}catch{throw Error('工程包 JSON 格式有误');}
    };
    const manifest=await read('manifest.json');
    check(manifest?.format==='KeyMidi-SF2' && manifest.version===1 && manifest.project==='project.json' &&
      Array.isArray(manifest.resources) && manifest.resources.length<=limits.count-2,'需要 KeyMidi 便携工程包');
    const raw=await read('project.json'),project=parse(raw);
    const assets=required(project),byId=new Map(assets.map(a=>[a.id,a]));
    for(const item of manifest.resources){
      const asset=byId.get(item?.id);
      check(asset && item.kind===asset.kind && typeof item.name==='string' &&
        item.name===title(item.name) && item.name.length>0);
      byId.delete(item.id);
      if(item.path===null){check(item.size===0);continue;}
      check(item.path===pathFor(item) && Number.isSafeInteger(item.size) && item.size>0 && item.size<=limits[item.kind]);
      if(item.kind==='audio')check(asset.size===item.size && pathFor(asset)===item.path,integrity);
      const entry=entries.get(item.path);
      if(entry){
        check(entry.length===item.size,integrity);
        asset.entry=entry;asset.name=item.name;entries.delete(item.path);
      }
    }
    check(entries.size===0);
    return {raw,project,assets};
  }
  async function readAsset(item,signal){
    const bytes=await unpack(item.entry,signal);
    await verify(item,bytes,item.entry.crc);codec.cancelled(signal);
    return {bytes,blob:item.entry.method?new Blob([bytes]):item.entry.source};
  }
  return {limits,pack,inspect,readAsset,required,title,verify};
})();
if(typeof module!=='undefined')module.exports=PortableZip;
