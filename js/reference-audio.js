'use strict';

// An audio reference is a monitor, never a MIDI track or a render stem.
// Only this small, data-only descriptor can enter a project or undo history.
const ReferenceAudio=(()=>{
  const maxBytes=96*1024*1024,maxPCM=320*1024*1024,maxSeconds=1200;
  function parse(item){
    if(!item || typeof item.name!=='string' || typeof item.id!=='string' || !/^ref-(?:[0-9a-f]{64}|crc-[0-9a-f]{8}-\d{1,9})$/.test(item.id) ||
       !Number.isSafeInteger(item.size)||item.size<1||item.size>maxBytes ||
       !Number.isFinite(item.duration)||item.duration<=0||item.duration>maxSeconds ||
       !Number.isFinite(item.offset)||Math.abs(item.offset)>86400 ||
       !Number.isFinite(item.volume)||item.volume<0||item.volume>1)throw Error('参考音轨信息有误');
    const {id,size,duration,offset,volume}=item;
    return {id,name:item.name.split(/[\\/]/).at(-1).replace(/[\u0000-\u001f]/g,'').slice(0,180),size,duration,offset,volume,muted:item.muted===true};
  }
  const supported=name=>/\.(wav|wave|mp3|m4a|aac|flac|ogg|opus|aif|aiff|webm)$/i.test(name);
  async function fingerprint(bytes,expected){
    if(globalThis.crypto?.subtle && !expected?.id?.startsWith('ref-crc-')){
      const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      return 'ref-'+[...hash].map(n=>n.toString(16).padStart(2,'0')).join('');
    }
    const file=typeof module!=='undefined'?require('./audio-file'):AudioFile;
    return 'ref-crc-'+file.checksum(new Uint8Array(bytes)).toString(16).padStart(8,'0')+'-'+bytes.byteLength;
  }
  // Decode once. The overview uses a fixed-size, two-sided envelope and
  // never reads PCM in an animation frame.
  async function envelope(buffer){
    const bins=Math.min(buffer.length,16384),out=new Float32Array(bins*2),stride=buffer.length/bins;
    let stamp=performance.now();
    for(let channel=0;channel<Math.min(buffer.numberOfChannels,2);channel++){
      const values=buffer.getChannelData(channel);
      for(let i=0;i<bins;i++){
        let lo=0,hi=0;
        const end=Math.floor((i+1)*stride);
        for(let j=Math.floor(i*stride);j<end;j++){
          const sample=values[j];
          if(sample<lo)lo=sample;
          if(sample>hi)hi=sample;
        }
        out[2*i]=Math.max(-1,Math.min(lo,out[2*i]));
        out[2*i+1]=Math.min(1,Math.max(hi,out[2*i+1]));
        if((i&127)===127 && performance.now()-stamp>10){
          await new Promise(done=>setTimeout(done,0));stamp=performance.now();
        }
      }
    }
    return out;
  }
  async function preflight(file){
    if(typeof document==='undefined')return;
    // Check duration before decoding long compressed recordings. A browser
    // may know how to decode a file even if its media metadata is unavailable.
    const audio=document.createElement('audio'),url=URL.createObjectURL(file);
    let timer;
    try{
      const duration=await new Promise(resolve=>{
        timer=setTimeout(resolve,5000);
        audio.preload='metadata';audio.onloadedmetadata=()=>resolve(audio.duration);
        audio.onerror=()=>resolve();audio.src=url;
      });
      if(Number.isFinite(duration)&&duration>maxSeconds)throw Error('参考音频最长 20 分钟');
    }finally{
      clearTimeout(timer);audio.onloadedmetadata=audio.onerror=null;
      audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);
    }
  }
  async function prepare(file,expected,ctx){
    if(!file?.size || file.size>maxBytes)throw Error('请选择不超过 96 MB 的参考音频');
    if(expected && parse(expected).size!==file.size)throw Error('文件与原参考音频不符');
    await preflight(file);
    const bytes=await file.arrayBuffer(),id=await fingerprint(bytes,expected);
    if(expected && id!==expected.id)throw Error('文件与原参考音频不符');
    let buffer;
    try{buffer=await ctx.decodeAudioData(bytes);}
    catch{throw Error('无法解码此音频，请尝试 WAV 或 MP3');}
    if(buffer.duration>maxSeconds || buffer.length*buffer.numberOfChannels*4>maxPCM)throw Error('音频解码后过大，请缩短录音');
    if(expected && Math.abs(buffer.duration-expected.duration)>.2)throw Error('文件与原参考音频不符');
    const descriptor=parse(expected||{id,size:file.size,name:file.name||'Reference',duration:buffer.duration,offset:0,volume:.6,muted:false});
    return {descriptor,file,buffer,peaks:await envelope(buffer)};
  }
  function length(ref,timing){
    return ref?timing.beat(Math.max(0,ref.offset+ref.duration)):0;
  }
  function windowFor(ref,timing,map,base,first,last,now){
    const from=Math.max(first,timing.beat(Math.max(0,ref.offset))),to=Math.min(last,length(ref,timing));
    const start=Math.max(now,base+map.seconds(from)),end=base+map.seconds(to);
    if(start>=end-1e-7)return null;
    const at=map.beat(start-base),offset=Math.max(0,timing.seconds(at)-ref.offset);
    if(offset>=ref.duration)return null;
    return {start,end,offset,at,rate:map.tempo(at).bpm/timing.tempo(at).bpm};
  }
  return {parse,supported,fingerprint,envelope,prepare,length,windowFor,maxPCM,maxBytes,maxSeconds};
})();

class ReferencePlayer {
  constructor(session,resolve){
    this.s=session;this.resolve=resolve;this.sources=new Set();this.epoch=0;
  }
  get asset(){return this.resolve(this.s.p.reference);}
  get end(){return this.asset?ReferenceAudio.length(this.s.p.reference,this.s.timing):0;}
  fade(){
    if(!this.gain)return;
    const ref=this.s.p.reference,value=ref&&!ref.muted?ref.volume:0;
    this.gain.gain.setTargetAtTime(value,this.s.audio.ctx.currentTime,.008);
  }
  stop(){
    this.epoch++;this.pass=undefined;this.mediaRunning=false;
    this.media?.pause();
    for(const src of this.sources){
      src.onended=null;
      try{src.stop();}catch{}
      src.disconnect();
    }
    this.sources.clear();
  }
  leave(){
    this.stop();
    if(this.media){
      this.mediaSource.disconnect();
      this.media.removeAttribute('src');this.media.load();URL.revokeObjectURL(this.url);
      this.media=this.mediaSource=this.url=null;
    }
    this.gain?.disconnect();this.gain=null;this.attached=null;this.mediaFailed=false;
  }
  plan(){
    const asset=this.asset;
    if(asset!==this.attached)this.leave();else this.stop();
    this.attached=asset;
    if(!asset)return;
    if(!this.gain){
      const audio=this.s.audio;
      this.gain=audio.ctx.createGain();this.gain.gain.value=0;this.gain.connect(audio.master);
    }
    this.fade();
  }
  // At changed practice speeds the browser's pitch-preserving media engine
  // keeps the guide in tune. Original-speed, very short loops and unsupported
  // engines use precisely scheduled AudioBufferSourceNodes.
  followMedia(window,pass,now){
    if(typeof Audio==='undefined'||this.mediaFailed||!this.s.audio.ctx.createMediaElementSource)return false;
    if(!this.media){
      const media=new Audio();
      if(!('preservesPitch' in media))return false;
      try{
        media.preload='auto';media.preservesPitch=true;
        this.url=URL.createObjectURL(this.attached.file);media.src=this.url;
        this.mediaSource=this.s.audio.ctx.createMediaElementSource(media);
        this.mediaSource.connect(this.gain);this.media=media;
      }catch{if(this.url)URL.revokeObjectURL(this.url);this.mediaFailed=true;return false;}
    }
    if(window.start>now+.012)return true;
    const media=this.media;
    const restart=!this.mediaRunning||this.pass!==pass;
    const drift=Math.abs(media.currentTime-window.offset);
    try{
      if(restart||drift>.095 && now-this.lastCheck>.4){
        this.lastCheck=now;media.currentTime=window.offset;
      }
      if(media.playbackRate!==window.rate)media.playbackRate=window.rate;
      if(restart){
        this.pass=pass;this.mediaRunning=true;
        const ticket=this.epoch;
        media.play()?.catch(()=>{
          if(this.epoch!==ticket)return;
          this.stop();this.mediaFailed=true;
        });
      }
      return true;
    }catch{this.stop();this.mediaFailed=true;return false;}
  }
  schedule(limit,base,map,now){
    const asset=this.attached;
    if(!asset)return;
    const s=this.s,ref=s.p.reference;
    if(!ref || asset.descriptor.id!==ref.id)return;
    // The external clock can trim the origin between scheduling ticks.
    // A new loop iteration, not a sub-millisecond correction, starts a voice.
    const pass=s.iteration,first=pass===0?s.anchorBeat:s.beginBeat;
    const win=ReferenceAudio.windowFor(ref,s.timing,map,base,first,s.endBeat,now);
    const current=pass===s.passAt(now);
    if(!win || win.at>limit+.0001){
      if(current&&this.mediaRunning){this.media.pause();this.mediaRunning=false;}
      return;
    }
    if(Math.abs(win.rate-1)>1e-6 && (!s.cycling||s.cycleSeconds>.18) && s.externalClock?.mode!=='follow'){
      if(!current || this.followMedia(win,pass,now))return;
    }
    if(this.pass===pass)return;
    this.pass=pass;
    const src=s.audio.ctx.createBufferSource();
    src.buffer=asset.buffer;src.playbackRate.value=win.rate;
    if(s.externalClock?.mode==='follow'){
      for(const m of s.timing.tempos)if(m.beat>win.at && base+map.seconds(m.beat)<win.end){
        src.playbackRate.setValueAtTime(map.tempo(m.beat).bpm/m.bpm,base+map.seconds(m.beat));
      }
    }
    src.connect(this.gain);
    src.onended=()=>{this.sources.delete(src);src.disconnect();};
    this.sources.add(src);
    src.start(win.start,win.offset);src.stop(win.end);
  }
}
if(typeof module!=='undefined')module.exports={ReferenceAudio,ReferencePlayer};
