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
// Preserve exact score-relative assertions in the caller. Additionally
// schedule a second, independent graph with the *real* compressor lead,
// checking every node, ramp and source against the exported frame origin.
const renderSource=fs.readFileSync(path.join(root,'js/bounce.js'),'utf8')+'\nBounce';
async function checkBounce(h,options){
  const assert=require('node:assert/strict');
  const full=prepare(h.session.p,{offline:true,log:true,bank:h.audio.font});
  let current=h;
  const B=vm.runInNewContext(renderSource,{
    Project:P,OfflineAudioContext:class {constructor(){return current.ctx;}},
    Sampler:class {constructor(){return current.audio;}},Edits:get('edits'),
    AudioFile:{cancelled(){},async pause(){}},performance
  });
  const plan=B.plan(h.session,{fx:false,...options});
  const shift=plan.lead/plan.rate;
  assert.ok(shift>0&&plan.lead%128===0);
  for(current of [h,full]){
    current.ctx.startRendering=async()=>({length:plan.frames+(current===full?plan.lead:0),sampleRate:plan.rate});
    const out=await B.render(current===full?plan:{...plan,lead:0},plan.jobs[0],()=>{});
    assert.equal(out.silent,0);assert.equal(out.buffer.length,plan.frames);
  }
  const equal=(x,y,label)=>{
    if(x!==y&&!(Math.abs(x-y)<1e-8))assert.fail(label+' '+x+' vs '+y);
  };
  const nodes=h.ctx.nodes,warm=full.ctx.nodes;
  assert.equal(warm.length,nodes.length);
  for(let i=0;i<nodes.length;i++){
    const a=nodes[i],b=warm[i];
    assert.equal(a.kind,b.kind);
    for(const k of ['at','until','offset']){
      equal(a[k]==null||k==='offset'?a[k]:a[k]+shift,b[k],a.kind+' '+i+' '+k);
    }
    for(const k of Object.keys(a))if(a[k] instanceof Param){
      const rows=a[k].events,other=b[k].events;
      assert.equal(other.length,rows.length,a[k].label+' '+i);
      for(let j=0;j<rows.length;j++){
        const [op,value,time,tau]=rows[j],[op2,v2,t2,tau2]=other[j];
        assert.equal(op2,op);
        equal(value,v2,a[k].label+' value');
        equal(time+shift,t2,a[k].label+' time');
        equal(tau,tau2,a[k].label+' time constant');
      }
    }
  }
}
module.exports={checkBounce,P,E,M,Session,Sampler,prepare,note,cc,imported,shelf,sf,SF2,count,root,Param};
