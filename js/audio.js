'use strict';

const bound = (v, min, max) => Math.min(max,Math.max(min,v));
const seconds = tc => tc <= -32768 ? 0 : 2 ** (bound(tc,-12000,8000)/1200);
const releaseLength=(track,r)=>bound(track.tone?.release?track.tone.release/1000:seconds(r.release),.018,12);

// These three specific TimGM zones sustain one cycle in six frames. Their
// nominal -21 cent correction puts a horn D5 at 539.7 Hz instead of 587.3.
// Retain the small relative detunings and leave the bank's data untouched.
const brassLoopOffset=1200*Math.log2(440*2**((107-69)/12)/(22050/6))+21;
function stockBrassLoop(r){
  if(r.mode!==1 || r.le-r.ls!==6 || r.root!==107 || r.sample.rate!==22050 ||
      r.tune< -23 || r.tune> -21)return false;
  const {index,name}=r.sample;
  return index===217 && name==='Soft Trumpet C6' ||
    index===484 && name==='French Horns C6' || index===201 && name==='Brass C6';
}

// A one-shot may finish well before key-up. Account for its own pitch
// envelope on a seek using the same four stages as the detune automation.
function modulationTimes(shape,k,origin){
  const t0=origin+seconds(shape.modDelay),t1=t0+seconds(shape.modAttack);
  const t2=t1+seconds(shape.modHold+shape.modKeyHold*(60-k));
  const t3=t2+seconds(shape.modDecay+shape.modKeyDecay*(60-k))*(1-shape.modSustain);
  return {t0,t1,t2,t3};
}
function pitchDuration(r,key,elapsed){
  const {t0,t1,t2,t3}=modulationTimes(r,key,0);
  return keySlide([{a:t0,b:t1,initial:0,target:r.modPitch},
    {a:t2,b:t3,initial:r.modPitch,target:r.modPitch*r.modSustain}]).distance(0,elapsed);
}

// Web Audio detune is in cents. This keeps modulation on the audio clock,
// including when the UI thread is busy or a note is released mid-attack.
function modulation(ctx,src,filter,region,key,at,canTremolo=false,elapsed=0,linked) {
  const r=region,p=linked?.r||r,envelopes=[],oscillators=[];
  function envelope(param,amount,shape,k) {
    if(!amount || !param)return;
    const {t0,t1,t2,t3}=modulationTimes(shape,k,at-elapsed);
    const stage=t=>t<t0?0:t<t1?(t-t0)/(t1-t0):t<=t2?1:
      t<t3?1-(1-shape.modSustain)*(t-t2)/(t3-t2):shape.modSustain;
    if(elapsed)param.setValueAtTime(amount*stage(at),at);
    if(t0>=at)param.setValueAtTime(0,t0);
    if(t1>=at)param.linearRampToValueAtTime(amount,t1);
    if(t2>=at)param.setValueAtTime(amount,t2);
    if(t3>t2 && t3>at)param.linearRampToValueAtTime(amount*shape.modSustain,t3);
    envelopes.push(time=>{
      const v=stage(time);
      param.cancelScheduledValues(time);
      param.linearRampToValueAtTime(v*amount,time);
      param.linearRampToValueAtTime(0,time+seconds(shape.modRelease)*v);
    });
  }
  envelope(filter?.detune,r.modCutoff,r,key);
  envelope(src.detune,p.modPitch,p,linked?.key??key);
  const tremolo=r.lfoVolume||canTremolo?ctx.createGain():null;
  const depths=new Map(),sources=new Map();
  function update(amounts,time,first,pitchAmounts=amounts){
    function setLfo(group,delay,hz,target,param,depth){
      if(!param)return;
      if(!depth && !depths.has(target))return;
      let osc=sources.get(group);
      if(!osc){
        osc=ctx.createOscillator();
        osc.type='triangle';osc.frequency.value=bound(hz,.01,100);
        osc.start(Math.max(time,at-elapsed+seconds(delay)));
        sources.set(group,osc);oscillators.push(osc);
      }
      let item=depths.get(target);
      if(!item){
        const scale=ctx.createGain();scale.gain.value=0;
        osc.connect(scale).connect(param);
        item={p:scale.gain,scale};depths.set(target,item);
      }
      if(item.value===depth)return;
      item.value=depth;
      if(first)item.p.setValueAtTime(depth,time);
      else item.p.setTargetAtTime(depth,time,.004);
    }
    setLfo(linked?2:0,p.lfoDelay,p.lfoHz,5,src.detune,bound(p.lfoPitch+pitchAmounts[5],-12000,12000));
    setLfo(0,r.lfoDelay,r.lfoHz,10,filter?.detune,bound(r.lfoCutoff+amounts[10],-12000,12000));
    setLfo(0,r.lfoDelay,r.lfoHz,13,tremolo?.gain,Math.tanh((r.lfoVolume+amounts[13])*Math.LN10/200));
    setLfo(1,p.vibDelay,p.vibHz,6,src.detune,bound(p.vibPitch+pitchAmounts[6],-12000,12000));
  }
  return {
    tremolo,update,
    retarget(next) {
      src=next;
      for(const id of [5,6])depths.get(id)?.scale.connect(src.detune);
    },
    release(time) {
      for(const release of envelopes)release(time);
    },
    dispose(){for(const osc of oscillators)osc.stop();}
  };
}

function tuningRatio(m,state=SFMod.neutral){
  const cents=m[51]*100+m[52]+m[59]+(state.coarse||0)*100+(state.fine||0)+(state.zoneCents||0)+(state.noteCents||0);
  return 2**(cents/1200);
}
function tunedRate(rate,m,state){
  return bound(rate*tuningRatio(m,state),.001,512);
}
// Reuse the distance travelled by one key across its eligible sample layers.
// Only the stock pitch wheel and tuning controls may affect its rate here.
// A bank can replace the wheel, remap a CC or move a sample's start address.
function stockWheel(region){
  let wheel;
  for(const m of SFMod.rules(region)){
    if(m.dest===59 && m.src===0x20e && m.aux===16 && m.value===12700 && !m.shape && !wheel)wheel=m;
    else if(m.dest===6 && !m.aux && (m.src===10||m.src===13||m.src===129))continue;
    else if(![8,9,10,11,13,15,16,17,48].includes(m.dest))return;
  }
  return wheel;
}

function pitchHistory({lane,n,from,seconds,budget},wheel,elapsed){
  const E=Project.events,list=lane.events;
  const start=E.through(list,n.startTime,n.onOrder),end=E.through(list,from,n.onOrder);
  // Never use just the last part of a long history as if it were complete.
  // Refuse before scanning. A schedule pass shares its allowance across keys.
  const count=end-start;
  if(count>1024 || budget&&count>budget.left)return null;
  if(!count)return {steady:true};
  if(budget)budget.left-=count;
  const s=lane.at(n.startTime,n.onOrder),origin=seconds(n.startTime);
  const vibrato=()=>s.pressure||s.poly[n.midiNote]||s.cc[1]||s.cc[33];
  if(vibrato())return null;
  const m={51:0,52:0};
  function ratio(){
    m[59]=SFMod.source(wheel.src,s)*SFMod.source(wheel.aux,s)*wheel.value;
    return tuningRatio(m,s);
  }
  let target=ratio(),rate=target,lo=target,hi=target,pos=0,last=0;
  // Integrate setTargetAtTime, including unfinished 4 ms transitions.
  function advance(t){
    const dt=t-last,delta=(rate-target)*-Math.expm1(-dt/.004);
    pos+=dt*target+delta*.004;
    rate-=delta;last=t;
  }
  for(let i=start;i<end;i++){
    E.apply(s,list[i]);
    if(vibrato())return null;
    const next=ratio();
    if(next===target)continue;
    advance(bound(seconds(list[i].beat)-origin,last,elapsed));
    target=next;lo=Math.min(lo,next);hi=Math.max(hi,next);
  }
  advance(elapsed);
  return {steady:lo===hi,pos,lo,hi};
}

function loopOffset(src,time){
  if(!src.loop || time<src.loopEnd)return time;
  const span=src.loopEnd-src.loopStart;
  return span>0?src.loopStart+(time-src.loopStart)%span:time;
}

// TimGM6mb's Brush E2 stacks a very short snap over a loop of friction
// noise. Shape the loop as a sweep. The tap keys keep their own attacks.
// This is a control signal, not a replacement sample. The two sides of
// the circle differ in pressure and brightness. No per-frame JS work.
const brushWaves=new WeakMap();
function brushMotion(ctx,filter,amp,at,duration,elapsed){
  let wave=brushWaves.get(ctx);
  if(!wave){
    wave=ctx.createBuffer(1,512,ctx.sampleRate);
    const row=wave.getChannelData(0);
    for(let i=0;i<row.length;i++){
      const phase=i/row.length*Math.PI*2;
      row[i]=.215*Math.cos(2*phase+.27*Math.sin(phase))-.18*Math.cos(phase-.12)+.045*Math.sin(3*phase);
    }
    brushWaves.set(ctx,wave);
  }
  const span=duration+elapsed;
  const period=Number.isFinite(span)?Math.max(.26,span/Math.max(1,Math.ceil(span/2.1))):.98;
  const hand=ctx.createBufferSource(),colour=ctx.createGain();
  hand.buffer=wave;hand.loop=true;
  hand.playbackRate.value=wave.duration/period;
  colour.gain.value=1550;
  hand.connect(colour).connect(filter.detune);
  hand.connect(amp.gain);
  hand.start(at,(elapsed%period)*wave.duration/period);
  return hand;
}

// A pitch slide runs on the audio clock in cents. For long samples and
// offline loop release, integrate the actual ramp rather than pretending
// its final pitch applied to the entire note. Times are relative to attack.
function keySlide(segments){
  if(!segments?.length)return;
  const targetAt=(s,t)=>t>=s.b?s.target:s.initial+(s.target-s.initial)*(t-s.a)/(s.b-s.a);
  const ratio=v=>2**(v/1200);
  function startIndex(t){
    let lo=0,hi=segments.length;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(segments[mid].a<=t)lo=mid+1;else hi=mid;
    }
    return lo-1;
  }
  function cents(t){
    const i=startIndex(t);
    return i<0?0:targetAt(segments[i],t);
  }
  function distance(from,to){
    let result=0;
    for(let i=startIndex(from);from<to;i++){
      const s=segments[i],end=Math.min(to,segments[i+1]?.a??Infinity);
      if(!s){result+=end-from;from=end;continue;}
      if(from<s.b){
        const right=Math.min(s.b,end),leftPitch=targetAt(s,from);
        const logStep=(targetAt(s,right)-leftPitch)*Math.LN2/1200;
        result+=(right-from)*ratio(leftPitch)*(logStep?Math.expm1(logStep)/logStep:1);
        from=right;
      }
      result+=(end-from)*ratio(s.target);from=end;
    }
    return result;
  }
  function schedule(param,at,elapsed){
    param.setValueAtTime(cents(elapsed),at);
    for(let i=Math.max(0,startIndex(elapsed));i<segments.length;i++){
      const s=segments[i],a=Math.max(elapsed,s.a),b=Math.min(s.b,segments[i+1]?.a??Infinity);
      if(a>elapsed)param.setValueAtTime(targetAt(s,a),at+(a-elapsed));
      if(b>a)param.linearRampToValueAtTime(targetAt(s,b),at+(b-elapsed));
    }
  }
  return {schedule,distance,rate:t=>ratio(cents(t))};
}

// A voice has a dedicated expression gain. This lets a held note follow
// pressure, pitch, dynamic sends and CCs without rewriting its volume envelope.
function expressiveVoice(ctx,src,pan,filter,region,getReturn,mod,settings){
  const {raw,key,velocity,at,expression,values,base,wet,linked}=settings;
  const gain=ctx.createGain(),rate=src.playbackRate.value;
  let master,masterGain;
  if(expression?.master||settings.tailGain){
    const level=ctx.createGain();
    pan.connect(level);level.connect(gain);
    masterGain=level.gain;
    master=expression.master?.(masterGain,at,settings.life);
  }else pan.connect(gain);
  let bankRoom,room,chorus,lastRate=rate,continuation=1;
  // Only offline loop-until-release needs the complete pitch history.
  const last=new Map(),bends=ctx.startRendering && region.mode===3?[]:null;
  function update(state,time=ctx.currentTime,first=false,shared){
    const m=first?values:shared||SFMod.evaluate(base,state,key,velocity,raw);
    const cc=state.cc;
    const set=(param,val)=>{
      if(!param||last.get(param)===val)return;
      last.set(param,val);
      if(first)param.setValueAtTime(val,time);
      else param.setTargetAtTime(val,time,.004);
    };
    const pitch=linked?(first?linked.values:SFMod.evaluate(linked.base,state,linked.key,linked.vel,raw)):m;
    mod.update(m,time,first,pitch);
    const next=tunedRate(rate,pitch,state);
    if(bends && (first || lastRate!==next))bends.push([time,next]);
    lastRate=next;set(src.playbackRate,next*continuation);
    set(pan.pan,bound(region.pan+m[17]/500,-1,1));
    set(gain.gain,m[48]>=960?0:10**(-bound(m[48],-120,1440)/200)*(cc[67]>=64?.68:1));
    if(filter){
      const cents=region.cutoff+m[8]+((cc[74]??64)-64)*75;
      set(filter.frequency,bound(8.176*2**(cents/1200),22,ctx.sampleRate*.48));
      set(filter.Q,bound(((region.resonance+m[9])/10-3)+((cc[71]??64)-64)/5,-3,20));
    }
    if(!wet)return m;
    // Preset ambience follows the room knob, including notes already held.
    // Additional CC91 and mixer sends have their own level before the same IR.
    const send=(node,amount,dest)=>{
      const value=bound(amount/1000,0,1);
      if(!node && value){
        node=ctx.createGain();node.gain.value=0;
        gain.connect(node).connect(getReturn(dest));
      }
      set(node?.gain,value);
      return node;
    };
    bankRoom=send(bankRoom,region.room+Math.min(m[16],0),'bank');
    room=send(room,m[16],91);
    chorus=send(chorus,region.chorus+m[15],93);
    return m;
  }
  update(expression?.initial||SFMod.neutral,at,true);
  if(expression?.changes.length){
    const state=Project.events.clone(expression.initial);
    for(const {event,offset} of expression.changes){
      if(offset>=settings.life)break;
      Project.events.apply(state,event);update(state,at+offset);
    }
  }
  function position(time){
    let pos=settings.offset||0;
    for(let i=0;i<(bends?.length||0);i++){
      const [from,r]=bends[i];
      if(from>=time)break;
      const end=Math.min(time,bends[i+1]?.[0]??time);
      pos+=r*(settings.slide?settings.slide.distance(from-at+settings.elapsed,end-at+settings.elapsed):end-from);
    }
    return {pos,rate:lastRate*(settings.slide?.rate(time-at+settings.elapsed)??1)};
  }
  const controls=expression?.timeline?.((state,offset)=>update(state,at+offset));
  const advance=master&&controls?(now,until)=>{controls(now,until);master(now,until);}:master||controls;
  function retarget(next){
    // Offline mode 3 continues on a new, non-looping source after key-up.
    continuation=next.playbackRate.value/lastRate;
    src=next;last.set(src.playbackRate,src.playbackRate.value);mod.retarget(next);
  }
  return {output:gain,masterGain,update,position,advance,retarget};
}

// A stacked key often has several regions using the very same operators.
// Only the modulator output can be shared. Each region still has its own
// generators, pan, rate, envelope, filter and effect sends. Linked modulator
// graphs are distinct unless the bank supplied the same operator object.
function equalReleaseRules(a,b){
  if(!a||a.length!==b.length)return false;
  return b.every((m,i)=>{
    const n=a[i];
    return m===n || (!m.inputs&&!n.inputs&&m.src===n.src&&m.dest===n.dest&&
      m.value===n.value&&m.aux===n.aux&&m.shape===n.shape);
  });
}

// A single lane scan feeds all active layers of one released key. Static
// defaults have no response to bank/selector, pedal or unrelated CC writes.
// Custom modulators can name arbitrary controller sources, so retain those.
const releaseCC=new Set([1,6,7,10,11,33,38,39,42,43,67,71,74,91,93,96,97,121]);
function followRelease(sampler,track,program,font,layers,start,plan){
  let end=start;
  for(const v of layers)if(v.releaseEnd>end)end=v.releaseEnd;
  if(end<=start)return;
  const setLevel=plan.masterAt!=null?(value,offset)=>{
    const time=start+offset;
    for(const v of layers)if(v.releaseEnd>time+1e-9)v.expression.masterGain?.setTargetAtTime(value,time,.004);
  }:null;
  const advance=plan.follow(end-start,(state,offset,event)=>{
    const time=start+offset,custom=event?.type==='cc'&&!releaseCC.has(event.number);
    let rules,values;
    for(const v of layers){
      if(!(v.releaseEnd>time+1e-9)||custom&&!v.customCC)continue;
      const same=rules&&rules===v.releaseRules;
      values=v.expression.update(state,time,false,same?values:null);
      rules=v.releaseRules;
    }
  },setLevel);
  if(!advance)return;
  const ctx=sampler.ctx,route=Project.events.channelKey(track),binding=track.fontId,device=track.midiDevice;
  function run(now,until){
    if(ctx===sampler.ctx && device===track.midiDevice && route===Project.events.channelKey(track) && binding===track.fontId &&
      sampler.bankFor(program,track)===font && advance(now-start,until-start))return;
    for(const v of layers)if(v.follow===run)delete v.follow;
  }
  for(const v of layers)if(v.releaseEnd>start)v.follow=run;
}

// A compressor can overshoot during its attack. Keep all ordinary samples
// linear up to 0.90, then bend smoothly toward 0.99. No lookahead,
// resampling or UI-thread callback. One shared stereo stage per master bus.
let ceilingTable;
function peakGuard(ctx,source){
  if(!ctx.createWaveShaper)return source;
  if(!ceilingTable){
    ceilingTable=new Float32Array(8193);
    for(let i=0;i<ceilingTable.length;i++){
      const v=4*(i/4096-1),a=Math.abs(v);
      ceilingTable[i]=a<=.90?v:Math.sign(v)*(.90+.09*Math.tanh((a-.90)/.09));
    }
  }
  const trim=ctx.createGain(),guard=ctx.createWaveShaper();
  trim.gain.value=.25;
  guard.curve=ceilingTable;
  source.connect(trim).connect(guard);
  return guard;
}

// Factory scenes use the same parameters for monitoring, saved work and
// offline mixes. Volume and the metronome belong to the player, not a scene.
const MasterMix=(()=>{
  const knobs=[
    ['delay','延迟时间','echoControls',.01,1.2,.01,'s'],
    ['feedback','反馈','echoControls',0,.88,.01,'%'],
    ['echo','延迟强度','echoControls',0,1,.01,'%'],
    ['decay','混响衰减','roomControls',.1,6,.05,'s'],
    ['pre','预延迟','roomControls',0,.2,.001,'ms'],
    ['room','混响强度','roomControls',0,1,.01,'%'],
    ['cut','低切','bassControls',0,180,1,'Hz'],
    ['eqLow','低频','bassControls',-12,12,.5,'dB'],
    ['midHz','中频频点','bassControls',180,4000,10,'Hz'],
    ['eqMid','中频','trebleControls',-12,12,.5,'dB'],
    ['eqHigh','高频','trebleControls',-12,12,.5,'dB'],
    ['width','声场宽度','trebleControls',0,1.5,.01,'%'],
    ['threshold','阈值','compControls',-48,0,.5,'dB'],
    ['ratio','压缩比','compControls',1,20,.1,':1'],
    ['knee','拐点宽度','compControls',0,30,.5,'dB'],
    ['attack','启动','envControls',.001,.1,.001,'ms'],
    ['release','释放时间','envControls',.02,1,.005,'ms'],
    ['trim','补偿增益','envControls',-12,12,.5,'dB']
  ];
  const legacy={delay:.22,feedback:.24,echo:0,decay:1.55,pre:.012,room:.12,
    cut:0,eqLow:0,midHz:360,eqMid:0,eqHigh:0,width:1,
    threshold:-10,ratio:9,knee:7,attack:.002,release:.16,trim:0};
  const natural={...legacy,decay:1.65,pre:.019,room:.14,cut:25,eqMid:-.5,eqHigh:-.5,width:1.04,
    ratio:6,knee:9,attack:.004,release:.18};
  const scenes={
    natural,
    studio:{...natural,decay:.75,pre:.008,room:.05,cut:34,eqLow:.5,eqHigh:1,width:1,ratio:4,attack:.012,release:.14},
    chamber:{...natural,decay:2.05,pre:.026,room:.16,cut:23,eqMid:-.5,eqHigh:0,width:1.10,threshold:-8,ratio:4,attack:.016,release:.25},
    late:{...natural,decay:1.05,room:.07,cut:45,eqHigh:-1.5,width:.94,threshold:-18,ratio:5,knee:15,attack:.004,release:.26,trim:-2},
    legacy
  };
  // Old files only stored delay and room. Never inherit EQ from the last song.
  function load(raw,prev={}){
    const value=(key,def,min,max)=>Math.max(min,Math.min(max,Number.isFinite(raw?.[key])?raw[key]:def));
    const scene=raw&&typeof raw==='object'?legacy:natural;
    const fx={volume:value('volume',prev.volume??.72,0,1),click:value('click',prev.click??-22,-60,0)};
    for(const [key,,,min,max] of knobs)fx[key]=value(key,scene[key],min,max);
    return fx;
  }
  function build(ctx,master,limiter){
    const filter=(type,hz,q)=>{
      const node=ctx.createBiquadFilter();
      node.type=type;node.frequency.value=hz;
      if(q!=null)node.Q.value=q;
      return node;
    };
    const cut=filter('highpass',0,-3.01),low=filter('lowshelf',130);
    const mid=filter('peaking',360,.8),high=filter('highshelf',5700);
    const split=ctx.createChannelSplitter(2),join=ctx.createChannelMerger(2);
    master.channelCountMode='explicit';master.channelCount=2;
    master.connect(cut).connect(low).connect(mid).connect(high).connect(split);
    // Mid/Side width, with unity centre and an unchanged mono sum.
    const matrix=[];
    for(let source=0;source<2;source++)for(let target=0;target<2;target++){
      const g=ctx.createGain();
      split.connect(g,source);g.connect(join,0,target);
      matrix.push([g.gain,source===target?1:-1]);
    }
    const makeup=ctx.createGain();
    join.connect(limiter).connect(makeup);
    return {cut,low,mid,high,matrix,makeup};
  }
  function apply(chain,limiter,f,set){
    set(chain.cut.frequency,f.cut);
    set(chain.low.gain,f.eqLow);set(chain.mid.frequency,f.midHz);
    set(chain.mid.gain,f.eqMid);set(chain.high.gain,f.eqHigh);
    for(const [gain,sign] of chain.matrix)set(gain,(1+sign*f.width)/2);
    for(const k of ['threshold','ratio','knee','attack','release'])set(limiter[k],f[k]);
    set(chain.makeup.gain,10**(f.trim/20));
  }
  return {knobs,scenes,load,build,apply};
})();

// TimGM approximations of selected Yamaha XG SFX kit keys. Use the
// transposed sounding pitch. Unmapped keys keep the standard kit fallback.
const xgEffects=[
  {36:120,37:120,39:120,52:121,68:122,69:122,70:122,71:122,72:122,86:123},
  {36:124,39:120,40:120,42:124,52:125,54:125,55:127,57:125,58:125,59:125,
    60:127,68:126,69:126,84:127,85:127,86:127,87:127}
];
class Sampler {
  constructor(createContext=()=>new AudioContext({latencyHint:'interactive'})) {
    this.createContext=createContext;
    this.voices = new Set();
    this.banks=new Map();
    this.effects=true;
    this.mixers=new Map();
    this.fx=MasterMix.load();this.bypass=false;
  }
  localPatch(patch,track,pitch,kit){
    // Explicit preset bindings are authoritative. An unbound import or
    // live bank selection uses the stock GM set, independent of the last
    // external bank browsed. Never rewrite the original channel messages.
    if(!track || track.fontId || kit==null && track.midiSource==null && track.midiGroup==null)return patch;
    kit??=Project.events.kit(track,patch);
    const has=key=>this.builtin?.index.has(key);
    if(has(patch) && (kit || !patch.startsWith('128:')))return patch;
    // GS SFX (kit 57, zero-based PC 56) uses the key as an effect ID.
    // Prefer sustained ambience for its train and wind, not a short
    // timbale or triangle. A real SFX bank always wins above. The import
    // inspector identifies these as GM approximations for each key.
    if(kit&&patch==='128:56'&&pitch!=null){
      const gmFX=({47:120,48:120,49:120,58:126,68:125,69:125,70:125,
        72:127,75:127,78:123,79:122,81:122,82:122,83:122})[pitch];
      if(gmFX!=null&&this.builtin?.index.has('0:'+gmFX))return '0:'+gmFX;
    }
    // XG SFX kits use individual key assignments, not piano programs 0/1.
    if(kit && pitch!=null && (patch==='16128:0' || patch==='16128:1')){
      const id=patch==='16128:0'?xgEffects[0][pitch]:xgEffects[1][pitch];
      if(id!=null && has('0:'+id))return '0:'+id;
    }
    const gm=(kit?'128:':'0:')+patch.split(':')[1];
    if(has(gm))return gm;
    return kit && has('128:0')?'128:0':patch;
  }
  bankFor(patch,track) {
    // Loading a new file must not silently change a different instrument.
    // Unbound GM tracks use the bundled set. A pinned missing bank can
    // temporarily use that same GM patch, never an unrelated user's file.
    const chosen=track?.fontId?this.banks.get(track.fontId):
      track && this.builtin?.index.has(patch)?this.builtin:this.font;
    if(chosen?.index.has(patch))return chosen;
    if(this.builtin?.index.has(patch))return this.builtin;
  }
  dropBank(bank){
    if(!bank || this.builtin===bank)return;
    this.banks.delete(bank.id);
    if(this.font===bank)this.font=this.builtin || this.banks.values().next().value;
    bank.cache.clear();bank.bytes=0;
  }
  // Two independent dry paths feed the live/playback analysers. Only
  // tracks actually heard get a strip, and sends are made on first use.
  mixFor(t){
    let strip=this.mixers.get(t);
    if(!strip){
      strip={dry:[],sends:new Map(),midi:new Map()};
      this.mixers.set(t,strip);
    }
    return strip;
  }
  // Membership is local to this engine. An offline bounce and a catalog
  // audition can each bind their own track objects without editing the song.
  bindGroups(tracks,folders){
    const byId=new Map(folders.map(g=>[g.id,g]));
    this.folderFor??=new WeakMap();
    for(const t of tracks){
      if(byId.has(t.folder))this.folderFor.set(t,byId.get(t.folder));
      else this.folderFor.delete(t);
    }
  }
  // A catalog preview owns different track objects from the open document.
  // Keep its listening balance separate from all saved faders and CC curves.
  previewPart(tracks,lead){
    if(!lead && !this.previewBed)return;
    this.previewBed=lead?new Set(tracks.filter(t=>t!==lead)):null;
    for(const t of tracks)this.applyMix(t,false,.035);
  }
  gainFor(t){
    const monitor=this.previewBed?.has(t) ? .28 : 1;
    return (t.level??1)*(this.folderFor?.get(t)?.level??1)*monitor;
  }
  route(t,output){
    const c=this.ctx,pan=c.createStereoPanner(),level=c.createGain();
    pan.pan.value=t.pan??0;level.gain.value=this.gainFor(t);
    pan.connect(level).connect(output);
    return {pan,level};
  }
  inputFor(t,playback){
    const index=Number(playback);
    if(!t.notes && !t.pan && t.level==null && !t.roomSend && !t.echoSend && !t.chorusSend)return this.buses[index];
    const strip=this.mixFor(t);
    if(!strip.dry[index]){
      const route=strip.dry[index]=this.route(t,this.buses[index]);
      for(const send of strip.sends.values())route.level.connect(send);
      if(strip.meter)route.level.connect(strip.meter);
      this.applyMix(t,true);
    }
    return strip.dry[index].pan;
  }
  midiSend(t,cc){
    if(!t.notes && !t.pan && t.level==null)return this.enableSend(cc);
    const strip=this.mixFor(t);
    if(!strip.midi.has(cc))strip.midi.set(cc,this.route(t,this.enableSend(cc)));
    return strip.midi.get(cc).pan;
  }
  applyMix(t,init=false,smoothing=.008){
    const strip=this.mixers.get(t);
    if(!strip)return;
    const c=this.ctx;
    // No scheduling work when another unrelated track was edited.
    const level=this.gainFor(t);
    if(!init && strip.last && Object.keys(strip.last).every(k=>strip.last[k]===(k==='level'?level:t[k])))return;
    strip.last={pan:t.pan,level,echoSend:t.echoSend,roomSend:t.roomSend,chorusSend:t.chorusSend};
    const set=(param,value)=>{
      if(init)param.value=value;
      else param.setTargetAtTime(value,c.currentTime,smoothing);
    };
    if(!init)for(const r of [...strip.dry,...strip.midi.values()]){
      if(!r)continue;
      set(r.pan.pan,t.pan??0);set(r.level.gain,level);
    }
    if(!this.effects)return;
    for(const [name,id] of [['roomSend',91],['chorusSend',93],['echoSend',94]]){
      let send=strip.sends.get(name);
      if(!send && t[name]){
        send=c.createGain();send.gain.value=0;
        send.connect(this.enableSend(id));
        strip.sends.set(name,send);
        for(const route of strip.dry)route?.level.connect(send);
      }
      if(send)set(send.gain,t[name]||0);
    }
  }
  meter(t,enabled){
    const strip=this.mixers.get(t);
    if(!strip)return;
    if(enabled && !strip.meter){
      strip.meter=this.ctx.createAnalyser();strip.meter.fftSize=512;
      for(const route of strip.dry)route?.level.connect(strip.meter);
    }else if(!enabled && strip.meter){
      for(const route of strip.dry)route?.level.disconnect(strip.meter);
      strip.meter=null;
    }
    return strip.meter;
  }
  syncMix(tracks,folders){
    if(folders)this.bindGroups(tracks,folders);
    if(!this.mixers.size)return;
    const keep=new Set(tracks);
    for(const [t,strip] of this.mixers){
      if(keep.has(t)){this.applyMix(t);continue;}
      for(const r of [...strip.dry,...strip.midi.values()]){
        r?.level.disconnect();r?.pan.disconnect();
      }
      for(const send of strip.sends.values())send.disconnect();
      this.mixers.delete(t);
    }
  }
  // Warm the real graph between an audio-related gesture and the first
  // attack. Never queue an artificial note or make a key wait on a timer.
  prime() {
    if(this.ctx && !this.primeDormant)return;
    const ctx=this.start();
    if(ctx.startRendering || !ctx.suspend)return;
    this.primeTimer=setTimeout(()=>{
      this.primeTimer=0;
      if(ctx!==this.ctx || ctx.state==='closed' || this.voices.size)return;
      this.primeDormant=true;
      ctx.suspend().catch(()=>{});
    },1600);
  }
  start() {
    if(this.primeTimer){clearTimeout(this.primeTimer);this.primeTimer=0;}
    if (!this.ctx) {
      const ctx = this.ctx = this.createContext();
      const input = this.input = ctx.createGain(), master = this.master = ctx.createGain();
      const limiter = this.limiter = ctx.createDynamicsCompressor();
      this.wet=ctx.createGain();this.wet.connect(master);
      input.connect(master);
      this.desk=MasterMix.build(ctx,master,limiter);
      this.output=peakGuard(ctx,this.desk.makeup);
      this.output.connect(ctx.destination);
      this.buses = [0,1].map(()=>ctx.createGain());
      this.scopes = this.buses.map(bus=>{
        const scope=ctx.createAnalyser();
        scope.fftSize=2048;
        bus.connect(input);
        // Monitoring is a side tap. The analyser never feeds the mix.
        bus.connect(scope);
        return scope;
      });
      this.echo = ctx.createGain();
      this.delay = ctx.createDelay(2);
      this.feedback = ctx.createGain();
      input.connect(this.delay).connect(this.echo).connect(this.wet);
      this.delay.connect(this.feedback).connect(this.delay);
      this.room = ctx.createGain();
      this.pre = ctx.createDelay();
      this.reverb = ctx.createConvolver();
      input.connect(this.room).connect(this.pre).connect(this.reverb).connect(this.wet);
      // Additional MIDI sends. These nodes are made on demand.
      this.returns={};
      ctx.addEventListener?.('statechange',()=>{
        if(ctx.state==='running' && this.voices.size)this.onSound?.();
      });
      this.update(true);
    }
    // suspend() may still be in flight when an attack takes ownership.
    if ((this.primeDormant || this.ctx.state==='suspended') && !this.ctx.startRendering) {
      this.primeDormant=false;
      this.ctx.resume()?.catch(()=>{});
    }
    return this.ctx;
  }
  // The library can play a public mix without writing its faders into the
  // document, a draft, or the undo stack. Monitor level stays with the user.
  beginPreviewMix(fx){
    // Songs without a stored scene use the same defaults as Open copy.
    this.auditionFX=MasterMix.load(fx,this.fx);
    this.update();
  }
  endPreviewMix(tracks){
    // Muting an obsolete strip alone leaves scheduled notes and release
    // curves consuming the voice budget when switching passages quickly.
    const preview=new Set(tracks);
    for(const v of this.voices)if(v.playback && preview.has(v.track))v.stop(this.ctx.currentTime,true);
    this.previewBed=null;
    this.auditionFX=null;
    this.update();
  }
  update(initial=false) {
    const c=this.ctx, f=this.auditionFX||this.fx;
    if (!c) return;
    const dry=(!this.auditionFX && this.bypass)||!this.effects,now=c.currentTime;
    const set=(param,value)=>{
      if(initial)param.value=value;
      else if(this.targets.get(param)!==value){
        param.cancelScheduledValues(now);param.setTargetAtTime(value,now,.012);
      }
      this.targets.set(param,value);
    };
    this.targets??=new Map();
    set(this.wet.gain,dry?0:1);
    MasterMix.apply(this.desk,this.limiter,dry?MasterMix.scenes.legacy:f,set);
    for (const [param, value] of [[this.master.gain,this.fx.volume*1.65],[this.echo.gain,f.echo],
      [this.delay.delayTime,f.delay],[this.feedback.gain,f.feedback],[this.room.gain,f.room],[this.pre.delayTime,f.pre]]) {
      set(param,value);
    }
    if(this.returns.echoSend){
      set(this.returns.echoSend.delayTime,f.delay);
      set(this.returns.echoFeedback.gain,f.feedback);
    }
    if ((f.room>0 || this.returns.roomSend) && this.decay !== f.decay) {
      this.decay=f.decay;
      const ir=c.createBuffer(2,Math.round(c.sampleRate*f.decay),c.sampleRate);
      // Reusing the same room response keeps successive offline stems aligned.
      let seed=48271;
      for (let k=0;k<2;k++) {
        const a=ir.getChannelData(k);
        for (let i=0;i<a.length;i++) {seed=seed*16807%2147483647;a[i]=(2*seed/2147483647-1)*(1-i/a.length)**3;}
      }
      this.reverb.buffer=ir;
    }
  }
  chorusDelay(delay){
    const c=this.ctx;
    if(Number.isFinite(this.projectFrame) && c.startRendering && delay.delayTime.setValueCurveAtTime){
      // Offline sends can first appear *after* a suspend/resume or a long
      // silence. Anchor the modulation to the score, not to graph creation
      // or the number of audio blocks the browser decided to process.
      const rate=c.sampleRate,first=Math.round(c.currentTime*rate);
      const blocks=Math.max(1,Math.ceil((c.length-first)/128));
      const curve=new Float32Array(blocks+1);
      for(let i=0;i<=blocks;i++){
        const t=(this.projectFrame+first+128*i)/rate;
        curve[i]=.019+.003*Math.sin(2*Math.PI*.82*t);
      }
      delay.delayTime.setValueCurveAtTime(curve,first/rate,blocks*128/rate);
    }else{
      const lfo=c.createOscillator(),depth=c.createGain();
      delay.delayTime.value=.019;lfo.frequency.value=.82;depth.gain.value=.003;
      lfo.connect(depth).connect(delay.delayTime);lfo.start();
    }
  }
  enableSend(cc){
    if(!this.ctx)return;
    const ctx=this.ctx,r=this.returns;
    if(cc==='bank')return this.room;
    if(cc===91 && !r.roomSend){
      r.roomSend=this.pre;
      if(!this.reverb.buffer)this.update();
    }
    if(cc===94 && !r.echoSend){
      const fx=this.auditionFX||this.fx;
      r.echoSend=ctx.createDelay(2);r.echoSend.delayTime.value=fx.delay;
      r.echoFeedback=ctx.createGain();r.echoFeedback.gain.value=fx.feedback;
      r.echoSend.connect(r.echoFeedback).connect(r.echoSend);
      r.echoSend.connect(this.wet);
    }
    if(cc===93 && !r.chorusSend){
      r.chorusSend=ctx.createGain();
      const delay=ctx.createDelay(.1);
      r.chorusSend.gain.value=.57;
      this.chorusDelay(delay);
      r.chorusSend.connect(delay).connect(this.wet);
    }
    return cc===91?r.roomSend:cc===93?r.chorusSend:r.echoSend;
  }
  control(track,state,e){
    if(e.type==='cc' && e.value>0 && (e.number===91||e.number===93))this.enableSend(e.number);
    for(const v of this.voices)if(!v.playback && v.track===track)v.expression?.update?.(state);
  }
  advanceAutomation(now,horizon){
    let tails;
    for(const v of this.voices){
      if(v.expression?.advance && v.off>now && v.until>now)v.expression.advance(now-v.at,Math.min(horizon,v.off,v.until)-v.at);
      if(v.follow&&v.off<=horizon&&v.releaseEnd>now)(tails??=new Set()).add(v.follow);
    }
    // All layers finish their held events before the shared cursor advances.
    if(tails)for(const run of tails)run(now,horizon);
  }
  cutTrack(track){
    for(const v of this.voices)if(v.track===track)v.stop(this.ctx.currentTime,true);
  }
  tick(when, strong) {
    const c=this.ctx, osc=c.createOscillator(), amp=c.createGain();
    osc.frequency.value=strong ? 1550 : 990;
    amp.gain.value=0;
    amp.gain.setValueAtTime(10**(this.fx.click/20),when);
    amp.gain.exponentialRampToValueAtTime(.00001,when+.045);
    osc.connect(amp).connect(this.master);
    osc.start(when);
    osc.stop(when+.05);
    osc.onended=()=>this.voices.delete(voice);
    const voice={playback:true,until:when+.05,stop:()=>{osc.stop();this.voices.delete(voice);}};
    this.voices.add(voice);
  }
  // Resolve all layers, including separately panned stereo samples, once per note.
  play(track, pitch, velocity, when, duration, playback=false, matched, expression, program, elapsed=0, history) {
    const c=this.start();
    pitch+=track.transpose||0;
    program??=this.localPatch(track.patch,track,pitch);
    const font=this.bankFor(program,track), preset=font?.index.get(program);
    if (!preset || velocity<=0 || this.gainFor(track)===0) return () => {};
    const at=Math.max(c.currentTime,when ?? 0);
    const regions=matched ?? font.match(preset,pitch,velocity);
    const brush=font===this.builtin && program==='128:40';
    const swirl=brush && pitch===40 &&
      regions.find(r=>r.sample.name==='Ocean Wave' && r.mode===1);
    if(!regions.length)return ()=>{};
    const input=this.inputFor(track,playback);
    let groups,rights,nextHits,distance;
    for(const base of regions){
      if(base.group)(groups??=new Set()).add(base.group);
      if(base.stereo && (base.sample.type&2)){
        rights??=new Map();
        // Multiple simultaneous right zones for one pair are ambiguous.
        rights.set(base.stereo,rights.has(base.stereo)?null:{base});
      }
    }
    const channel=groups?Project.events.channelKey(track):null;
    const now=c.startRendering?at:c.currentTime;
    for (const v of this.voices){
      // The audio clock can outpace queued 'ended' callbacks while seeking.
      if(v.until<=now){this.voices.delete(v);continue;}
      if(!groups || v.preset!==preset || v.channel!==channel || !groups.has(v.group))continue;
      // A live key can precede a kit hit already queued by lookahead.
      if(v.at<=at)v.stop(at,true);
      else{
        nextHits??=new Map();
        nextHits.set(v.group,Math.min(v.at,nextHits.get(v.group)??Infinity));
      }
    }
    const layers=[],slide=keySlide(expression?.slides),strength=expression?.velocity??velocity;
    for (const base of regions) {
      if(swirl && base!==swirl)continue;
      const key=base.fixedKey>=0?base.fixedKey:pitch;
      const vel=base.fixedVel>=0?base.fixedVel:strength;
      const raw=pitch-(track.transpose||0);
      // Derive only pitch from the right-hand zone, whichever side
      // appears first in the file. Each keeps its own pan, filter, gain
      // and sample data. Inactive sides do not supply any generators.
      const pair=base.stereo && rights?.get(base.stereo);
      if(pair && !pair.r){
        const b=pair.base;
        pair.key=b.fixedKey>=0?b.fixedKey:pitch;
        pair.vel=b.fixedVel>=0?b.fixedVel:strength;
        pair.values=SFMod.evaluate(b,expression?.initial,pair.key,pair.vel,raw);
        pair.r=SFMod.prepare(b,pair.values);
      }
      const own=pair?.base===base?pair:null,linked=own?null:pair;
      const values=own?.values??SFMod.evaluate(base,expression?.initial,key,vel,raw);
      const r=own?.r??SFMod.prepare(base,values);
      if(font===this.builtin && stockBrassLoop(r))r.tune+=brassLoopOffset;
      // Let the wires lead D2 at low velocities. The sharp layer comes
      // forward on accents. D#2 keeps the heavier attack at any pressure.
      if(brush && pitch===38 && base.sample.name==='Filter Snap')r.gain*=bound((velocity-52)/64,.12,1);
      if(swirl){
        // Reuse the actual noise loop. Leave the bank and other kits intact.
        r.attack=-6450;r.release=-2200;r.sustain=1;r.cutoff=11950;r.modCutoff=0;
        r.tune+=3*(velocity-80);
      }
      // SFMod.prepare returns a voice-local copy. Tone settings therefore
      // leave shared samples, generators and other tracks on this bank intact.
      if(font===this.builtin&&track.channel===9&&track.midiSource!=null&&
        (track.patch==='128:56'&&expression?.initial?.program==null||expression?.initial?.program===56)){
        if(program==='0:125'&&pitch===68){
          // Slower rolling loop, without changing other helicopter voices.
          r.tune-=1110;r.cutoff=9250;r.gain*=.75;
        }
        if(program==='0:122'){
          r.attack=-1850;r.release=-840;r.gain*=.4;
          if(pitch===81){r.tune-=385;r.cutoff=10800;}
        }
      }
      if(track.tone){
        r.cutoff+=100*(track.tone.brightness||0);
        r.resonance=(r.resonance||0)+10*(track.tone.resonance||0);
      }
      const src=c.createBufferSource(), amp=c.createGain(), pan=c.createStereoPanner();
      src.buffer=font.buffer(c,r);
      const tuning=linked?.r||r;
      const cents=((linked?.key??key)-tuning.root)*tuning.scale+tuning.tune+(track.detune||0);
      src.playbackRate.value=bound(2**(cents/1200)*r.sample.rate/src.buffer.sampleRate,.001,512);
      if (r.mode & 1) {
        src.loop=true;
        src.loopStart=(r.ls-r.start)/src.buffer.sampleRate;
        src.loopEnd=(r.le-r.start)/src.buffer.sampleRate;
      }
      // Loop phase and compound pitch sources retain the current-pitch
      // estimate. Only one-shots can fall silent at the buffer boundary.
      let offset=0;
      if(elapsed>0){
        const rate=src.playbackRate.value,current=tunedRate(rate,linked?.values||values,expression?.initial);
        offset=loopOffset(src,(slide?slide.distance(0,elapsed):elapsed)*current);
        if(!src.loop && !slide && !linked && !r.lfoPitch && !r.vibPitch && !values[5] && !values[6] &&
          (history || r.modPitch && (!expression || expression.fixedRate))){
          const wheel=stockWheel(base);
          if(wheel){
            if(history && distance===undefined)distance=pitchHistory(history,wheel,elapsed);
            if(!history || distance?.steady){
              if(r.modPitch)offset=pitchDuration(r,key,elapsed)*current;
            }else if(distance && !r.modPitch && rate*distance.lo>=.001 && rate*distance.hi<=512){
              offset=rate*distance.pos;
            }
          }
        }
      }
      if(offset>=src.buffer.duration)continue;
      if(this.voices.size>=144){
        // Reserve a slot at the attack, not at the lookahead callback.
        // Earlier layers can finish between now and that attack. They
        // remain cancellable and keep receiving their automation meanwhile.
        let count=0,victim,best=Infinity;
        for(const v of this.voices){
          if(v.until<=at || v.stolen<=at || v.at>at)continue;
          count++;
          // Prefer attenuated releases. After four time constants (~35 dB)
          // keep FIFO so a stream of nearly finished short tails doesn't
          // repeatedly displace longer ones. Held and live ranks stay put.
          const rank=v.off<=at?Math.max(-.5,(v.off-at)/(v.fade||.012)):v.playback?1:2;
          if(rank<best-1e-9){victim=v;best=rank;}
        }
        if(count>=144){
          victim.stop(at,true);
          if(at>now && victim.at<at)victim.stolen=at;
          else this.voices.delete(victim);
        }
      }
      let node=src,filter;
      if (swirl || r.cutoff+values[8]<13500 || r.modCutoff || r.lfoCutoff || values[10] || values[9] || r.resonance || !playback || expression) {
        filter=c.createBiquadFilter();
        filter.frequency.value=bound(8.176 * 2**(r.cutoff/1200),25,c.sampleRate*.48);
        filter.Q.value=bound((r.resonance ?? 0)/10-3,-3,18);
        node=node.connect(filter);
      }
      const mod=modulation(c,src,filter,r,key,at,SFMod.rules(base).some(m=>m.dest===13),elapsed,linked);
      let pitchControl;
      function controller(){
        if(tuning.modPitch && c.createConstantSource && !pitchControl){
          pitchControl=c.createConstantSource();
          pitchControl.connect(src.detune);pitchControl.start(Math.max(at,c.currentTime));
        }
        return pitchControl?.offset||src.detune;
      }
      if(slide){
        // Preserve an independent SoundFont modulation envelope on detune.
        slide.schedule(controller(),at,elapsed);
      }
      const afterSource=node;
      if(mod.tremolo)node=node.connect(mod.tremolo);
      let hand;
      if(swirl){
        node=node.connect(c.createGain());
        hand=brushMotion(c,filter,node,at,duration,elapsed);
      }
      pan.pan.value=bound(r.pan,-1,1);
      node.connect(amp).connect(pan);
      const timed=playback&&Number.isFinite(duration),plan=timed&&expression?.release;
      const custom=(plan||timed&&r.mode!==1)&&(base.imod?.some(m=>m.value)||base.pmod?.some(m=>m.value)||
        linked?.base.imod?.some(m=>m.value)||linked?.base.pmod?.some(m=>m.value));
      let spent=Infinity,life=Infinity;
      // Fixed-rate one-shots can run out long before their nominal release.
      // Bound automation and slot accounting, never the native source. Keep
      // a render quantum of headroom for sample alignment and rate rounding.
      if(timed && r.mode!==1 && (!expression||expression.fixedRate||plan?.fixedRate) &&
        !custom && !linked && !slide && !r.modPitch && !r.lfoPitch && !r.vibPitch && !values[5] && !values[6]){
        const rate=tunedRate(src.playbackRate.value,values,expression?.initial);
        if(r.mode===3){
          // A live mode-3 loop exits on a timer. Don't predict its slot end.
          const pos=loopOffset(src,offset+duration*rate);
          spent=duration+(src.buffer.duration-pos)/rate;
        }else{
          spent=(src.buffer.duration-offset)/rate;
          life=spent+128/c.sampleRate;
        }
      }
      const tailGain=plan?.masterAt!=null && plan.masterAt<Math.min(
        releaseLength(track,r),spent-duration,(expression.cut??Infinity)-duration);
      const controls=expressiveVoice(c,src,pan,filter,r,cc=>this.midiSend(track,cc),mod,
        {key,raw,velocity:vel,at,offset,expression,values,base,linked,wet:this.effects,slide,elapsed,life,tailGain});
      controls.output.connect(input);
      const peak=bound(r.gain,.000001,2);
      const t0=at-elapsed+seconds(r.delay), t1=t0+seconds(r.attack)+(track.tone?.attack||0)/1000, t2=t1+seconds(r.hold+r.keyHold*(60-key));
      const decay=seconds(r.decay+r.keyDecay*(60-key));
      const sustain=Math.max(.00001,r.sustain);
      const t3=t2+decay*(-Math.log10(sustain)/5);
      const g=amp.gain;
      const level=time=>time<t0?0:time<t1?peak*(time-t0)/(t1-t0):
        time<=t2?peak:time<t3?peak*sustain**((time-t2)/(t3-t2)):peak*sustain;
      // A short fade prevents a click when entering a non-zero waveform.
      const fade=elapsed>0?.004:0,resume=at+fade;
      // A scheduled source can round an onset to the sample immediately
      // before its first parameter event. Silence that sample too, even in
      // banks whose first PCM value is nonzero.
      g.value=0;
      g.setValueAtTime(0,at);
      if(fade)g.linearRampToValueAtTime(level(resume),resume);
      if(t0>=resume)g.setValueAtTime(0,t0);
      if(t1>=resume)g.linearRampToValueAtTime(peak,t1);
      if(t2>=resume)g.setValueAtTime(peak,t2);
      if(t3>t2 && t3>resume)g.exponentialRampToValueAtTime(peak*sustain,t3);
      src.start(at,offset);
      const voice={track,playback,preset,channel,group:r.group,expression:controls,at,off:Infinity,until:Infinity};
      let timer,releaseSource,exit,releaseLevel,choke=Infinity;
      const dispose=()=>{clearTimeout(timer);pitchControl?.stop();mod.dispose();if(voice.follow)voice.releaseEnd=0;this.voices.delete(voice);};
      if(!playback && duration==null){
        let previous=slide;
        voice.move=(time,keyDistance,duration)=>{
          const param=controller(),t=time-at;
          const current=previous?1200*Math.log2(previous.rate(t)):0,target=keyDistance*100;
          param.cancelScheduledValues(time);
          if(duration>0){
            param.setValueAtTime(current,time);
            param.linearRampToValueAtTime(target,time+duration);
          }else param.setValueAtTime(target,time);
          previous=keySlide([{a:t,b:t+duration,initial:current,target}]);
        };
      }
      voice.stop=(time=c.currentTime,cut=false)=>{
        if(cut && time<=c.currentTime)this.voices.delete(voice);
        if(voice.until<=time || (voice.off<=time && !cut) || time>=choke)return;
        if(cut){choke=time;if(voice.releaseEnd)voice.releaseEnd=Math.min(voice.releaseEnd,time);}
        else mod.release(time);
        voice.off=Math.min(voice.off,time);
        const tail=cut ? .012 : releaseLength(track,r);
        if(cut && time<=at){
          // A cancelled lookahead attack has no sounding level to hold.
          g.cancelScheduledValues(time);g.setValueAtTime(0,time);
        }else if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(time);
        else {
          const fading=releaseLevel && releaseLevel.at<=time;
          const value=fading?releaseLevel.peak*Math.exp((releaseLevel.at-time)/releaseLevel.tau):
            time<=at?0:time<resume?level(resume)*(time-at)/fade:level(time);
          g.cancelScheduledValues(time);
          if(fading)g.setValueAtTime(value,time);
          else g.linearRampToValueAtTime(value,time);
          if(!cut)releaseLevel={at:time,peak:value,tau:tail/8};
        }
        g.setTargetAtTime(0,time,tail/8);
        if(!cut)voice.fade=tail;
        voice.until=Math.min(voice.until,time+tail);
        // An earlier, manual key-up cancels scheduled gain events. Keep
        // the pending kit hit's short fade rather than chopping a long tail.
        if(!cut && choke<voice.until)g.setTargetAtTime(0,choke,.0015);
        hand?.stop(voice.until);
        pitchControl?.stop(voice.until);
        if(releaseSource){
          releaseSource.stop(voice.until);
          if(voice.until<exit)src.stop(voice.until);
        }else src.stop(voice.until);
        // A choke fades the active loop. Changing loop=false offline
        // would also remove every repetition *before* the choke.
        if (r.mode===3 && !cut) {
          clearTimeout(timer);
          if(c.startRendering && time>at){
            // loop is a boolean rather than an AudioParam. During offline
            // rendering schedule a nonlooping continuation on the audio clock.
            const {pos,rate}=controls.position(time);
            const offset=loopOffset(src,pos);
            if(offset<src.buffer.duration){
              releaseSource=c.createBufferSource();releaseSource.buffer=src.buffer;
              releaseSource.playbackRate.value=rate;
              releaseSource.connect(afterSource===src?mod.tremolo||amp:afterSource);
              exit=time;src.stop(time);releaseSource.start(time,offset);releaseSource.stop(voice.until);
              releaseSource.onended=dispose;
            }
          }else if(c.startRendering || time<=c.currentTime)src.loop=false;
          else timer=setTimeout(()=>{src.loop=false;},1000*(time-c.currentTime));
        }
      };
      src.onended=()=>{if(!releaseSource)dispose();};
      this.voices.add(voice);
      layers.push(voice);
      if(duration!=null){
        const cut=expression?.cut??Infinity;
        voice.stop(at+Math.min(duration,cut),cut<=duration+1e-8);
        // An earlier note can still be in its release when CC120 arrives.
        // Preserve the scheduled loop exit but retire its slot after the fade.
        if(cut>duration+1e-8 && at+cut<voice.until)voice.stop(at+cut,true);
      }
      const hit=nextHits?.get(r.group);
      if(hit!=null && hit<voice.until)voice.stop(hit,true);
      voice.until=Math.min(voice.until,at+life);
      if(plan){
        const start=at+duration,end=Math.min(voice.until,choke,at+(expression.cut??Infinity),at+spent);
        if(end>start+plan.first+1e-9){
          voice.releaseEnd=end;voice.customCC=custom;
          if(regions.length>1 && !linked && !(base.fixedKey>=0) && !(base.fixedVel>=0)){
            const prev=layers.at(-2)?.releaseRules,rules=SFMod.rules(base);
            voice.releaseRules=equalReleaseRules(prev,rules)?prev:rules;
          }
          if(releaseSource)controls.retarget(releaseSource);
        }
      }
    }
    if(expression?.release)followRelease(this,track,program,font,layers,at+duration,expression.release);
    if(layers.length)this.onSound?.();
    const release=()=>layers.forEach(v=>v.stop());
    if(!playback && duration==null)release.move=(key,duration)=>{
      const time=c.currentTime;
      let moved=false;
      for(const v of layers)if(this.voices.has(v)&&v.off>time){
        v.move(time,key+(track.transpose||0)-pitch,duration);moved=true;
      }
      return moved;
    };
    return release;
  }
  silence(onlyPlayback=false) {
    for (const v of this.voices) if (!onlyPlayback || v.playback) v.stop(this.ctx.currentTime,true);
    if(!onlyPlayback)this.onSilence?.();
  }
}
