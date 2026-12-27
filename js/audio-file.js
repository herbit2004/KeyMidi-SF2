'use strict';

// Browser-native WAV and ZIP (stored) encoders. One PCM stream is in memory
// at a time. The ZIP references Blob parts rather than re-copying every stem.
const AudioFile=(()=>{
  const bytes=new TextEncoder();
  const put=(data,offset,text)=>data.set(bytes.encode(text),offset);
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    let value=n;
    for(let bit=0;bit<8;bit++)value=(value>>>1)^(value&1?0xedb88320:0);
    return value>>>0;
  });
  function checksum(data,crc=0){
    let value=crc^0xffffffff;
    for(let i=0;i<data.length;i++)value=crcTable[(value^data[i])&255]^(value>>>8);
    return (value^0xffffffff)>>>0;
  }
  const cancelled=signal=>{if(signal?.aborted)throw new DOMException('已取消','AbortError');};
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
  function header(frames,sr,channels,bits){
    if(![16,24,32].includes(bits) || ![1,2].includes(channels) || !Number.isInteger(frames) || frames<=0)
      throw Error('WAV 输出格式有误');
    const align=channels*bits/8,size=frames*align;
    const floating=bits===32,offset=floating?56:44;
    if(size+offset>0xffffffff)throw Error('WAV 文件过大，请缩短区间');
    const h=new Uint8Array(offset),v=new DataView(h.buffer);
    put(h,0,'RIFF');v.setUint32(4,size+offset-8+(size&1),true);
    put(h,8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,floating?3:1,true);
    v.setUint16(22,channels,true);v.setUint32(24,sr,true);v.setUint32(28,sr*align,true);
    v.setUint16(32,align,true);v.setUint16(34,bits,true);
    if(floating){put(h,36,'fact');v.setUint32(40,4,true);v.setUint32(44,frames,true);}
    put(h,offset-8,'data');v.setUint32(offset-4,size,true);
    return h;
  }
  // Direct saves and browser downloads share one encoder. Await each
  // write before allocating another PCM block, even on a slow drive.
  const block=65536;
  async function wav(buffer,opts={},progress=()=>{},signal,write){
    cancelled(signal);
    const {bits=24,mono=false,start=0,normalize=false,compact=false}=opts;
    const left=buffer.getChannelData(0),right=buffer.numberOfChannels>1?buffer.getChannelData(1):left;
    const channels=mono?1:2,frames=left.length-start;
    if(!Number.isInteger(start)||start<0)throw Error('无效的音频起点');
    const h=header(frames,buffer.sampleRate,channels,bits),parts=[];
    let crc=0,peak=0,stamp=performance.now(),length=0;
    const emit=async data=>{
      cancelled(signal);
      crc=checksum(data,crc);
      length+=data.length;
      if(write){await write(data);cancelled(signal);}
      // A large browser download keeps immutable chunks. The final Blob
      // combines Blob parts, so JS never retains a second WAV-sized set
      // of mutable typed arrays beside the completed file.
      else parts.push(compact?new Blob([data]):data);
    };
    await emit(h);
    const yieldBytes=async(fraction)=>{
      if(performance.now()-stamp>12){
        progress(fraction);await pause();cancelled(signal);stamp=performance.now();
      }
    };
    if(normalize){
      for(let at=start;at<left.length;at+=block){
        const end=Math.min(at+block,left.length);
        for(let i=at;i<end;i++){
          peak=mono?Math.max(peak,Math.abs((left[i]+right[i])/2)):Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
        }
        await yieldBytes((end-start)/frames*.18);
      }
    }
    const multiplier=peak>0?.98/peak:1,size=bits/8;
    for(let at=start;at<left.length;at+=block){
      const end=Math.min(at+block,left.length);
      const data=new Uint8Array((end-at)*channels*size),v=new DataView(data.buffer);
      let cursor=0;
      for(let i=at;i<end;i++)for(let ch=0;ch<channels;ch++){
        let sample=(mono?(left[i]+right[i])*.5:ch?right[i]:left[i])*multiplier;
        if(!Number.isFinite(sample))throw Error('渲染结果包含无效的采样');
        if(bits===32)v.setFloat32(cursor,sample,true);
        else{
          sample=Math.min(1,Math.max(-1,sample));
          const max=bits===16?32768:8388608;
          const n=Math.round(sample*(sample<0?max:max-1));
          if(bits===16)v.setInt16(cursor,n,true);
          else {data[cursor]=n;data[cursor+1]=n>>8;data[cursor+2]=n>>16;}
        }
        cursor+=size;
      }
      await emit(data);
      await yieldBytes((normalize?.18:0)+(end-start)/frames*(normalize?.82:1));
    }
    if(frames*channels*size%2){
      await emit(new Uint8Array(1));
    }
    cancelled(signal);progress(1);
    return write?{size:length,crc}:{blob:new Blob(parts,{type:'audio/wav'}),crc};
  }
  // ZIP32 with stored entries. The seekable writer fills in each local
  // CRC after its WAV is complete. Readers see the exact Blob layout,
  // including the UTF-8 flag, known sizes and no data descriptors.
  function zipSize(files){
    let size=22;
    for(const f of files)size+=76+2*bytes.encode(f.name).length+(f.size??f.blob.size);
    return size;
  }
  function directory(files){
    if(!files.length || files.length>=65535)throw Error('分轨数量超过 ZIP 格式限制');
    const entries=[];
    let offset=0,dsize=0;
    for(const file of files){
      const {name,crc}=file,n=bytes.encode(name),size=file.size??file.blob.size;
      if(n.length>65535 || !Number.isSafeInteger(size) || size<0 || offset+size+n.length+30>=0xffffffff)
        throw Error('分轨文件过大');
      const local=new Uint8Array(30+n.length),view=new DataView(local.buffer);
      view.setUint32(0,0x04034b50,true);view.setUint16(4,20,true);view.setUint16(6,0x800,true);
      view.setUint16(12,33,true);view.setUint32(14,crc??0,true);
      view.setUint32(18,size,true);view.setUint32(22,size,true);
      view.setUint16(26,n.length,true);local.set(n,30);
      const central=new Uint8Array(46+n.length),dv=new DataView(central.buffer);
      dv.setUint32(0,0x02014b50,true);dv.setUint16(4,20,true);
      central.set(local.subarray(4,30),6);dv.setUint32(42,offset,true);central.set(n,46);
      entries.push({local,central,offset,size});dsize+=central.length;offset+=local.length+size;
    }
    if(dsize+offset+22>=0xffffffff)throw Error('分轨文件过大');
    const end=new Uint8Array(22),v=new DataView(end.buffer);
    v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);
    v.setUint32(12,dsize,true);v.setUint32(16,offset,true);
    return {entries,end,size:offset+dsize+end.length};
  }
  function zip(files){
    const {entries,end}=directory(files),parts=[];
    for(const [i,e] of entries.entries())parts.push(e.local,files[i].blob);
    return new Blob([...parts,...entries.map(e=>e.central),end],{type:'application/zip'});
  }
  async function writeZip(stream,files,encode,signal){
    const {entries,end,size}=directory(files);
    if(typeof stream.seek!=='function')throw Error('当前环境不能直接写入 ZIP，请改用浏览器下载');
    for(const [index,e] of entries.entries()){
      cancelled(signal);
      await stream.write(e.local);
      cancelled(signal);
      let written=0;
      const actual=await encode(index,async data=>{
        cancelled(signal);
        written+=data.byteLength;
        if(written>e.size)throw Error('音频长度与预估不符');
        await stream.write(data);
      });
      cancelled(signal);
      if(written!==e.size || actual?.size!==written || !Number.isInteger(actual.crc) || actual.crc<0 || actual.crc>0xffffffff)
        throw Error('音频长度与预估不符');
      new DataView(e.central.buffer).setUint32(16,actual.crc,true);
      await stream.seek(e.offset+14);cancelled(signal);
      await stream.write(e.central.subarray(16,20));cancelled(signal);
      await stream.seek(e.offset+e.local.length+written);
    }
    for(const e of entries){cancelled(signal);await stream.write(e.central);}
    cancelled(signal);await stream.write(end);cancelled(signal);
    return size;
  }
  // No handle is retained. A canceled operation never commits its temporary
  // file. A subsequent save asks for the destination again in a fresh click.
  async function save(handle,produce,signal){
    cancelled(signal);
    const stream=await handle.createWritable({mode:'exclusive'});
    let aborting,closing=false;
    const abort=()=>{
      if(!closing&&!aborting){
        try{aborting=Promise.resolve(stream.abort()).catch(()=>{});}
        catch{aborting=Promise.resolve();}
      }
    };
    signal?.addEventListener('abort',abort,{once:true});
    try{
      cancelled(signal);
      const result=await produce(stream);
      cancelled(signal);
      // close() is the commit point. Do not race it against abort().
      closing=true;
      try{await stream.close();}
      catch(error){closing=false;throw error;}
      return result;
    }catch(error){
      abort();await aborting;
      cancelled(signal);
      throw error;
    }finally{signal?.removeEventListener('abort',abort);}
  }
  return {wav,header,zip,zipSize,writeZip,save,checksum,cancelled,pause,block};
})();
if(typeof module!=='undefined')module.exports=AudioFile;
