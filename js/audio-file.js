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
  async function wav(buffer,opts={},progress=()=>{},signal){
    cancelled(signal);
    const {bits=24,mono=false,start=0,normalize=false}=opts;
    const left=buffer.getChannelData(0),right=buffer.numberOfChannels>1?buffer.getChannelData(1):left;
    const channels=mono?1:2,frames=left.length-start;
    if(!Number.isInteger(start)||start<0)throw Error('无效的音频起点');
    const h=header(frames,buffer.sampleRate,channels,bits),parts=[h];
    let crc=checksum(h),peak=0,stamp=performance.now();
    const block=65536;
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
      crc=checksum(data,crc);parts.push(data);
      await yieldBytes((normalize?.18:0)+(end-start)/frames*(normalize?.82:1));
    }
    if(frames*channels*size%2){
      const pad=new Uint8Array(1);crc=checksum(pad,crc);parts.push(pad);
    }
    cancelled(signal);progress(1);
    return {blob:new Blob(parts,{type:'audio/wav'}),crc};
  }
  function zip(files){
    if(!files.length || files.length>65535)throw Error('分轨数量超过 ZIP 格式限制');
    const parts=[],dir=[];
    let offset=0,dsize=0;
    for(const {name,blob,crc} of files){
      const n=bytes.encode(name);
      if(n.length>65535 || offset+blob.size+n.length+30>0xffffffff)throw Error('分轨文件过大');
      const local=new Uint8Array(30+n.length),view=new DataView(local.buffer);
      view.setUint32(0,0x04034b50,true);view.setUint16(4,20,true);view.setUint16(6,0x800,true);
      view.setUint16(12,33,true);view.setUint32(14,crc,true);
      view.setUint32(18,blob.size,true);view.setUint32(22,blob.size,true);
      view.setUint16(26,n.length,true);local.set(n,30);
      parts.push(local,blob);
      const central=new Uint8Array(46+n.length),dv=new DataView(central.buffer);
      dv.setUint32(0,0x02014b50,true);dv.setUint16(4,20,true);
      central.set(local.subarray(4,30),6);dv.setUint32(42,offset,true);central.set(n,46);
      dir.push(central);dsize+=central.length;offset+=local.length+blob.size;
    }
    if(dsize+offset+22>0xffffffff)throw Error('分轨文件过大');
    const end=new Uint8Array(22),v=new DataView(end.buffer);
    v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);
    v.setUint32(12,dsize,true);v.setUint32(16,offset,true);
    return new Blob([...parts,...dir,end],{type:'application/zip'});
  }
  return {wav,header,zip,checksum,cancelled,pause};
})();
if(typeof module!=='undefined')module.exports=AudioFile;
