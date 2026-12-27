'use strict';
// Node-only Web Audio test double. Tracks clock calls without rendering,
// while Session, Sampler, SoundFont decoding and SFMod stay unmodified.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const repo=path.resolve(__dirname,'..');
const source=repo,root=repo;
const get=name=>require(path.join(source,'js',name));
const P=global.Project=get('project'),Session=get('session'),M=global.Midi=get('midi'),SF2=get('sf2'),mod=get('sf-mod');
const E=P.events,buf=fs.readFileSync(path.join(root,'assets/TimGM6mb.sf2'));
const sf=new SF2(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length));
sf.id='builtin';
global.bound=(v,min,max)=>Math.min(max,Math.max(min,v));
const count={evaluations:0};
const SFMod={...mod,evaluate(...args){count.evaluations++;return mod.evaluate(...args);}};
const src=fs.readFileSync(path.join(source,'js/audio.js'),'utf8');
const Sampler=vm.runInNewContext(src+'\nSampler',{SFMod,Project:P,setTimeout,clearTimeout});
class Param {
  constructor(ctx,label){this.ctx=ctx;this.label=label;this.value=1;this.events=[];}
  push(method,value,time,tau){
    if(!Number.isFinite(value)||!Number.isFinite(time)||time<0)throw Error('Invalid '+this.label+' '+time+' '+value);
    this.ctx.params++;
    if(this.ctx.log)this.events.push([method,value,time,tau]);
    return this;
  }
  setValueAtTime(v,t){return this.push('initial',v,t);}
  setTargetAtTime(v,t,tau){return this.push('target',v,t,tau);}
  linearRampToValueAtTime(v,t){return this.push('linear',v,t);}
  exponentialRampToValueAtTime(v,t){return this.push('exp',v,t);}
  cancelScheduledValues(t){return this.push('cancel',0,t);}
  cancelAndHoldAtTime(t){return this.push('hold',0,t);}
}
class Node {
  constructor(ctx,kind,names=[]){
    this.ctx=ctx;this.kind=kind;
    for(const k of names)this[k]=new Param(ctx,kind+'.'+k);
    if(ctx.log)ctx.nodes.push(this);
  }
  connect(n){if(this.ctx.log)(this.connections??=[]).push(n);return n;}
  disconnect(){}
  start(t,offset){this.at=t;this.offset=offset;}
  stop(t=this.ctx.currentTime){this.until=t;}
}
class Clock {
  constructor(log,offline){this.currentTime=0;this.state='running';this.sampleRate=44100;this.params=0;this.sources=[];this.nodes=[];this.log=log;
    if(offline)this.startRendering=()=>{};
  }
  createGain(){return new Node(this,'gain',['gain']);}
  createStereoPanner(){return new Node(this,'stereo',['pan']);}
  createBiquadFilter(){return new Node(this,'filter',['frequency','Q','detune']);}
  createOscillator(){return new Node(this,'osc',['frequency','detune']);}
  createBufferSource(){
    const n=new Node(this,'source',['playbackRate','detune']);
    this.sources.push(n);return n;
  }
  createBuffer(ch,length,sampleRate){
    const data=Array.from({length:ch},()=>new Float32Array(length));
    return {length,duration:length/sampleRate,sampleRate,getChannelData:i=>data[i]};
  }
  // Explicitly separate the audio clock from queued 'ended' callbacks.
  flush(){
    for(const n of this.sources)if(!n.ended&&n.until<=this.currentTime){
      n.ended=true;n.onended?.();
    }
  }
}
function prepare(project,options={}){
  const ctx=new Clock(options.log,options.offline),audio=new Sampler(()=>ctx);
  const bank=options.bank||sf;
  audio.builtin=audio.font=bank;audio.banks.set('builtin',bank);
  audio.ctx=ctx;audio.effects=!!options.wet;audio.buses=[ctx.createGain(),ctx.createGain()];
  if(options.wet){
    // Stub only the downstream effects. Real send automation and per-track
    // send strips still run, including lazy creation from CC91 and CC93.
    audio.room=ctx.createGain();
    audio.returns={roomSend:ctx.createGain(),chorusSend:ctx.createGain(),echoSend:ctx.createGain()};
  }
  if(options.eager)audio.advanceAutomation=undefined;
  const session=new Session(audio,()=>{},e=>{throw Error(e);},project);
  const seek=beat=>{session.running=true;session.seek(beat);};
  return {session,audio,ctx,seek};
}
const note=(key=60,startTime=0,endTime=16)=>({midiNote:key,startTime,endTime,velocity:82});
const cc=(beat,number,value)=>({beat,type:'cc',number,value});
function imported(length=4096,keys=16){
  const p=P.create(),t=p.tracks[0];
  p.ppq=960;t.channel=0;t.patch='0:48';
  t.notes=Array.from({length:keys},(_,k)=>note(48+k,0,length/32+2));
  t.events=[cc(0,11,104),...Array.from({length},(_,i)=>{
    const beat=(i+1)/32;
    switch(i%4){
      case 0:return cc(beat,11,76+(i%46));
      case 1:return {type:'bend',beat,value:i%300-150};
      case 2:return cc(beat,74,52+i%26);
      default:return cc(beat,10,44+i%40);
    }
  })];
  const data=M.write(p,1),result=M.read(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'Dense automation');
  if(result.warnings.length)throw Error(result.warnings.join(' '));
  return result.project;
}
const shelf=id=>P.parse(JSON.parse(fs.readFileSync(path.join(root,'songs',id+'.json'),'utf8')));
module.exports={P,E,M,Session,Sampler,prepare,note,cc,imported,shelf,sf,SF2,count,root,Param};
