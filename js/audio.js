'use strict';

const bound = (v, min, max) => Math.min(max,Math.max(min,v));
const seconds = tc => tc <= -32768 ? 0 : 2 ** (bound(tc,-12000,8000)/1200);

// Web Audio detune is in cents. This keeps modulation on the audio clock,
// including when the UI thread is busy or a note is released mid-attack.
function modulation(ctx,src,filter,region,key,at) {
  const r=region, envelopes=[], oscillators=[];
  const t0=at+seconds(r.modDelay);
  const t1=t0+seconds(r.modAttack);
  const t2=t1+seconds(r.modHold+r.modKeyHold*(60-key));
  const t3=t2+seconds(r.modDecay+r.modKeyDecay*(60-key))*(1-r.modSustain);
  function envelope(param,amount) {
    if(!amount || !param)return;
    param.setValueAtTime(0,t0);
    param.linearRampToValueAtTime(amount,t1);
    param.setValueAtTime(amount,t2);
    if(t3>t2)param.linearRampToValueAtTime(r.modSustain*amount,t3);
    envelopes.push([param,amount]);
  }
  envelope(filter?.detune,r.modCutoff);
  envelope(src.detune,r.modPitch);
  let tremolo;
  if(r.lfoVolume)tremolo=ctx.createGain();
  function lfo(delay,hz,targets) {
    if(!targets.some(([param,depth])=>param&&depth))return;
    const osc=ctx.createOscillator();
    osc.type='triangle';
    osc.frequency.value=bound(hz,.01,100);
    for (const [param,depth] of targets){
      if(!param || !depth)continue;
      const scale=ctx.createGain();
      scale.gain.value=depth;
      osc.connect(scale).connect(param);
    }
    osc.start(at+seconds(delay));
    oscillators.push(osc);
  }
  lfo(r.lfoDelay,r.lfoHz,[[src.detune,r.lfoPitch],[filter?.detune,r.lfoCutoff],
    [tremolo?.gain,Math.tanh(r.lfoVolume*Math.LN10/200)]]);
  lfo(r.vibDelay,r.vibHz,[[src.detune,r.vibPitch]]);
  return {
    tremolo,
    release(time) {
      if(!envelopes.length)return;
      const v=time<=t0?0:time<t1?(time-t0)/(t1-t0):time<=t2?1:
        time<t3?1-(time-t2)/(t3-t2)*(1-r.modSustain):r.modSustain;
      for(const [param,amount] of envelopes){
        param.cancelScheduledValues(time);
        param.linearRampToValueAtTime(v*amount,time);
        param.linearRampToValueAtTime(0,time+seconds(r.modRelease)*v);
      }
    },
    dispose(){for(const osc of oscillators)osc.stop();}
  };
}

// A separate gain stage keeps CC7/11 independent of the SF2 volume envelope.
// Bend multiplies playbackRate so program LFOs and envelopes can own detune.
function expressiveVoice(ctx,src,pan,node,filter,region,getReturn,key,at,expression,live){
  if(!expression && !live)return {output:node};
  const gain=ctx.createGain(),rate=src.playbackRate.value,cutoff=filter?.frequency.value;
  node.connect(gain);
  let vibrato,depth,room,chorus;
  const last=new Map();
  function update(state,time=ctx.currentTime,first=false){
    const {cc,poly,pressure,range,bend}=state;
    const set=(param,val)=>{
      if(!param||last.get(param)===val)return;
      last.set(param,val);
      if(first)param.setValueAtTime(val,time);
      else param.setTargetAtTime(val,time,.004);
    };
    const amount=Math.max(cc[1]||0,pressure,poly[key]||0);
    if(amount && !vibrato){
      vibrato=ctx.createOscillator();depth=ctx.createGain();depth.gain.value=0;
      vibrato.frequency.value=5.5;
      vibrato.connect(depth).connect(src.detune);vibrato.start(time);
    }
    set(depth?.gain,amount*50/127);
    set(src.playbackRate,rate*2**(bend*range/(8192*12)));
    set(pan.pan,bound(region.pan+((cc[10]??64)-64)/64,-1,1));
    set(gain.gain,((cc[7]??127)*(cc[11]??127)/(127**2))**1.6*(cc[67]>=64?.68:1));
    if(filter){
      set(filter.frequency,bound(cutoff*2**(((cc[74]??64)-64)/16),22,ctx.sampleRate*.48));
      set(filter.Q,bound(((region.resonance||0)/10-3)+((cc[71]??64)-64)/5,-3,20));
    }
    for(const ccNo of [91,93]){
      let send=ccNo===91?room:chorus;
      if(!send && cc[ccNo]){
        send=ctx.createGain();send.gain.value=0;
        gain.connect(send).connect(getReturn(ccNo));
        if(ccNo===91)room=send;else chorus=send;
      }
      set(send?.gain,(cc[ccNo]||0)/127);
    }
  }
  if(expression){
    const state=expression.initial;
    update(state,at,true);
    if(expression.changes.length){
      const next=Project.events.clone(state);
      for(const {event,offset} of expression.changes){
        Project.events.apply(next,event);
        update(next,at+offset);
      }
    }
  }
  return {output:gain,update,dispose:()=>vibrato?.stop()};
}

class Sampler {
  constructor(createContext=()=>new AudioContext({latencyHint:'interactive'})) {
    this.createContext=createContext;
    this.voices = new Set();
    this.banks=new Map();
    this.mixers=new Map();
    this.fx = {volume:.72, delay:.22, feedback:.24, echo:0, decay:1.55, pre:.012, room:.12, click:-22};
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
  route(t,output){
    const c=this.ctx,pan=c.createStereoPanner(),level=c.createGain();
    pan.pan.value=t.pan??0;level.gain.value=t.level??1;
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
    const strip=this.mixFor(t);
    if(!strip.midi.has(cc))strip.midi.set(cc,this.route(t,this.enableSend(cc)));
    return strip.midi.get(cc).pan;
  }
  applyMix(t,init=false){
    const strip=this.mixers.get(t);
    if(!strip)return;
    const c=this.ctx;
    // No scheduling work when another unrelated track was edited.
    if(!init && strip.last && Object.keys(strip.last).every(k=>strip.last[k]===t[k]))return;
    strip.last={pan:t.pan,level:t.level,echoSend:t.echoSend,roomSend:t.roomSend,chorusSend:t.chorusSend};
    const set=(param,value)=>{
      if(init)param.value=value;
      else param.setTargetAtTime(value,c.currentTime,.008);
    };
    if(!init)for(const r of [...strip.dry,...strip.midi.values()]){
      if(!r)continue;
      set(r.pan.pan,t.pan??0);set(r.level.gain,t.level??1);
    }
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
  syncMix(tracks){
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
  start() {
    if (!this.ctx) {
      const ctx = this.ctx = this.createContext();
      const input = this.input = ctx.createGain(), master = this.master = ctx.createGain();
      const limiter = this.limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value=-10;
      limiter.ratio.value=9;
      limiter.knee.value=7;
      limiter.attack.value=.002;
      limiter.release.value=.16;
      input.connect(master).connect(limiter).connect(ctx.destination);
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
      input.connect(this.delay).connect(this.echo).connect(master);
      this.delay.connect(this.feedback).connect(this.delay);
      this.room = ctx.createGain();
      this.pre = ctx.createDelay();
      this.reverb = ctx.createConvolver();
      input.connect(this.pre).connect(this.reverb).connect(this.room).connect(master);
      // Additional MIDI sends. These nodes are made on demand.
      this.returns={};
      ctx.addEventListener?.('statechange',()=>{
        if(ctx.state==='running' && this.voices.size)this.onSound?.();
      });
      this.update(true);
    }
    if (this.ctx.state === 'suspended' && !this.ctx.startRendering) this.ctx.resume();
    return this.ctx;
  }
  update(initial=false) {
    const c=this.ctx, f=this.fx;
    if (!c) return;
    for (const [param, value] of [[this.master.gain,f.volume*1.65],[this.echo.gain,f.echo],
      [this.delay.delayTime,f.delay],[this.feedback.gain,f.feedback],[this.room.gain,f.room],[this.pre.delayTime,f.pre]]) {
      if(initial)param.value=value;
      else param.setTargetAtTime(value,c.currentTime,.012);
    }
    if(this.returns.roomSend)this.returns.roomSend.delayTime.setTargetAtTime(f.pre,c.currentTime,.012);
    if(this.returns.echoSend){
      this.returns.echoSend.delayTime.setTargetAtTime(f.delay,c.currentTime,.012);
      this.returns.echoFeedback.gain.setTargetAtTime(f.feedback,c.currentTime,.012);
    }
    if ((f.room>0 || this.returns.roomSend) && this.decay !== f.decay) {
      this.decay=f.decay;
      const ir=c.createBuffer(2,Math.round(c.sampleRate*f.decay),c.sampleRate);
      for (let k=0;k<2;k++) {
        const a=ir.getChannelData(k);
        for (let i=0;i<a.length;i++) a[i]=(Math.random()*2-1)*(1-i/a.length)**3;
      }
      this.reverb.buffer=ir;
      if(this.returns.roomConvolver)this.returns.roomConvolver.buffer=ir;
    }
  }
  enableSend(cc){
    if(!this.ctx)return;
    const ctx=this.ctx,r=this.returns;
    if(cc===91 && !r.roomSend){
      r.roomSend=ctx.createDelay();
      r.roomSend.delayTime.value=this.fx.pre;
      r.roomConvolver=ctx.createConvolver();
      if(!this.reverb.buffer)this.update();
      r.roomConvolver.buffer=this.reverb.buffer;
      r.roomSend.connect(r.roomConvolver).connect(this.master);
    }
    if(cc===94 && !r.echoSend){
      r.echoSend=ctx.createDelay(2);r.echoSend.delayTime.value=this.fx.delay;
      r.echoFeedback=ctx.createGain();r.echoFeedback.gain.value=this.fx.feedback;
      r.echoSend.connect(r.echoFeedback).connect(r.echoSend);
      r.echoSend.connect(this.master);
    }
    if(cc===93 && !r.chorusSend){
      r.chorusSend=ctx.createGain();
      const delay=ctx.createDelay(.1),lfo=ctx.createOscillator(),depth=ctx.createGain();
      delay.delayTime.value=.019;lfo.frequency.value=.82;depth.gain.value=.003;
      r.chorusSend.gain.value=.57;
      lfo.connect(depth).connect(delay.delayTime);lfo.start();
      r.chorusSend.connect(delay).connect(this.master);
    }
    return cc===91?r.roomSend:cc===93?r.chorusSend:r.echoSend;
  }
  control(track,state,e){
    if(e.type==='cc' && e.value>0 && (e.number===91||e.number===93))this.enableSend(e.number);
    for(const v of this.voices)if(!v.playback && v.track===track)v.expression?.update?.(state);
  }
  cutTrack(track){
    for(const v of this.voices)if(v.track===track)v.stop(this.ctx.currentTime,true);
  }
  tick(when, strong) {
    const c=this.ctx, osc=c.createOscillator(), amp=c.createGain();
    osc.frequency.value=strong ? 1550 : 990;
    amp.gain.setValueAtTime(10**(this.fx.click/20),when);
    amp.gain.exponentialRampToValueAtTime(.00001,when+.045);
    osc.connect(amp).connect(this.master);
    osc.start(when);
    osc.stop(when+.05);
    osc.onended=()=>this.voices.delete(voice);
    const voice={playback:true,stop:()=>osc.stop()};
    this.voices.add(voice);
  }
  // Resolve all layers, including separately panned stereo samples, once per note.
  play(track, pitch, velocity, when, duration, playback=false, matched, expression, program=track.patch) {
    const c=this.start();
    const font=this.bankFor(program,track), preset=font?.index.get(program);
    pitch+=track.transpose||0;
    if (!preset || velocity<=0 || track.level===0) return () => {};
    const at=Math.max(c.currentTime,when ?? 0);
    const regions=matched ?? font.match(preset,pitch,velocity);
    if(!regions.length)return ()=>{};
    const input=this.inputFor(track,playback);
    const groups=new Set(regions.map(r=>r.group).filter(Boolean));
    for (const v of this.voices) if (v.track===track && groups.has(v.group)) v.stop(at,true);
    const layers=[];
    for (const r of regions) {
      if (this.voices.size>=144) {
        const oldest=this.voices.values().next().value;
        oldest.stop(c.currentTime,true);
        this.voices.delete(oldest);
      }
      const key=r.fixedKey >= 0 ? r.fixedKey : pitch;
      const vel=r.fixedVel >= 0 ? r.fixedVel : velocity;
      const src=c.createBufferSource(), amp=c.createGain(), pan=c.createStereoPanner();
      src.buffer=font.buffer(c,r);
      src.playbackRate.value=bound(2**(((key-r.root)*r.scale+r.tune+(track.detune||0))/1200)*r.sample.rate/src.buffer.sampleRate, .001, 512);
      if (r.mode & 1) {
        src.loop=true;
        src.loopStart=(r.ls-r.start)/src.buffer.sampleRate;
        src.loopEnd=(r.le-r.start)/src.buffer.sampleRate;
      }
      let node=src,filter;
      if (r.cutoff < 13500 || r.modCutoff || r.lfoCutoff || !playback || expression) {
        filter=c.createBiquadFilter();
        filter.frequency.value=bound(8.176 * 2**(r.cutoff/1200),25,c.sampleRate*.48);
        filter.Q.value=bound((r.resonance ?? 0)/10-3,-3,18);
        node=node.connect(filter);
      }
      const mod=modulation(c,src,filter,r,key,at);
      if(mod.tremolo)node=node.connect(mod.tremolo);
      pan.pan.value=bound(r.pan,-1,1);
      node.connect(amp).connect(pan);
      const controls=expressiveVoice(c,src,pan,pan,filter,r,cc=>this.midiSend(track,cc),pitch-(track.transpose||0),at,expression,!playback);
      controls.output.connect(input);
      const peak=bound(r.gain*(vel/127)**1.6,.000001,2);
      const t0=at+seconds(r.delay), t1=t0+seconds(r.attack), t2=t1+seconds(r.hold+r.keyHold*(60-key));
      const decay=seconds(r.decay+r.keyDecay*(60-key));
      const sustain=Math.max(.00001,r.sustain);
      const t3=t2+decay*(-Math.log10(sustain)/5);
      const g=amp.gain;
      g.setValueAtTime(0,at);
      g.setValueAtTime(0,t0);
      g.linearRampToValueAtTime(peak,t1);
      g.setValueAtTime(peak,t2);
      if (t3>t2) g.exponentialRampToValueAtTime(peak*sustain,t3);
      src.start(at);
      const voice={track,playback,group:r.group,expression:controls};
      let off=Infinity, timer;
      voice.stop=(time=c.currentTime,cut=false)=>{
        if (off<=time && !cut) return;
        if(!cut)mod.release(time);
        off=time;
        const tail=cut ? .012 : bound(seconds(r.release),.018,12);
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(time);
        else {
          const value=time<t0 ? 0 : time<t1 ? peak*(time-t0)/(t1-t0) :
            time<=t2 ? peak : time<t3 ? peak*sustain**((time-t2)/(t3-t2)) : peak*sustain;
          g.cancelScheduledValues(time);
          g.linearRampToValueAtTime(value,time);
        }
        g.setTargetAtTime(0,time,tail/8);
        src.stop(time+tail);
        if (r.mode===3) {
          clearTimeout(timer);
          if (time<=c.currentTime) src.loop=false;
          else timer=setTimeout(()=>{src.loop=false;},1000*(time-c.currentTime));
        }
      };
      src.onended=()=>{ clearTimeout(timer); controls.dispose?.();mod.dispose(); this.voices.delete(voice); };
      this.voices.add(voice);
      layers.push(voice);
      if (duration!=null) voice.stop(at+duration);
    }
    if(layers.length)this.onSound?.();
    return () => layers.forEach(v=>v.stop());
  }
  silence(onlyPlayback=false) {
    for (const v of this.voices) if (!onlyPlayback || v.playback) v.stop(this.ctx.currentTime,true);
  }
}
