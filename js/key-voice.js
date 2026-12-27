'use strict';

// SoundFont-side interpretation of MIDI key gestures. Neither the score nor
// the MIDI wire format is rewritten to make a particular sampler perform them.
const KeyVoice=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;

  // Layer selection is still discrete. Only velocity-sourced modulators
  // see extra resolution, and only if it actually arrived with this key.
  function velocity(n,low){
    const raw=n.midi2?.velocity;
    // A zero-velocity MIDI 2 Note On is still an attack. Preserve the
    // quietest playable level instead of converting it to silence.
    if(raw!=null && Math.max(1,raw>>>9)===n.velocity)return {value:Math.max(512,raw),max:65535};
    if(low!=null)return {value:n.velocity*128+low,max:16383};
  }
  function time(cc){
    // Rate curves differ between synths. Keep 0 immediate, the midpoint
    // close to a short slide, and a little over one second at maximum.
    const u=cc[37]==null?(cc[5]||0)/127:((cc[5]||0)*128+cc[37])/16383;
    return .018*(2**(6*u)-1);
  }
  function melodic(t,s){
    if(s?.fileVoice)return !s.fileVoice.kit;
    const changed=s?.program!=null;
    return !(changed?E.kit(t,E.programKey(t.channel,s,!!t.mpe),true):E.rhythm(t));
  }

  function build(p,lanes,pairs,accept){
    const routes=new Map(),parts=new Map();
    for(const [e,{n,t,off}] of pairs||[]){
      if(off)continue;
      if(!parts.has(n))parts.set(n,{n,t});
      const part=parts.get(n);
      if(e.number===88)part.low=e.value;
      if(e.number===84){part.source=e.value;routes.set(E.channelKey(t),[]);}
    }
    for(const t of p.tracks)if(t.events?.some(e=>e.type==='cc'&&e.number===65&&e.value>=64))
      routes.set(E.channelKey(t),[]);
    if(!routes.size)return parts.size?parts:null;
    // No per-note sorting on the common path. Only routes that request
    // portamento need to look up the sounding source of a destination.
    for(const t of p.tracks){
      const list=routes.get(E.channelKey(t));
      if(!list)continue;
      for(const n of t.notes)if(!n.muted&&n.velocity>0&&(!accept||accept(n,t))){
        const part=parts.get(n)||{n,t};
        part.order=E.orderAt(n.onOrder,n.startTime)||Infinity;
        list.push(part);
      }
    }
    for(const list of routes.values()){
      const sounding=new Map();
      let last;
      list.sort((a,b)=>a.n.startTime-b.n.startTime||a.order-b.order);
      for(const part of list){
        const {t,n}=part,beat=n.startTime,lane=lanes.get(t);
        const state=lane.at(beat,n.onOrder);
        if(!melodic(t,state)){sounding.clear();last=null;continue;}
        const source=part.source,explicit=source!=null;
        const prior=explicit?sounding.get(source):last;
        const duration=time(state.cc);
        if(explicit||prior&&state.cc[65]>=64&&duration>0&&prior.n.startTime<beat){
          part.from=explicit?source:prior.n.midiNote;
          part.time=duration;
          parts.set(n,part);
          // CC84 aliases an already sounding key. Only that voice moves.
          // Its envelope keeps running. The destination owns the release.
          // Independent per-note controllers must keep their own voice.
          if(explicit && prior && !prior.n.expression&&!n.expression&&!n.midi2&&!prior.n.midi2 &&
            !t.mpe&&!prior.t.mpe && (prior.t.transpose||0)===(t.transpose||0) &&
            (prior.end>beat||prior.end===beat&&E.orderAt(prior.n.offOrder,beat)>part.order)){
            const first=prior.first||prior;
            prior.next=part;
            part.first=first;
            first.last=part;
            parts.set(prior.n,prior);
            sounding.delete(source);
          }
        }
        part.end=lane.soundingEnd(n);
        if(part.end>beat){
          last=part;
          sounding.set(n.midiNote,part);
        }
      }
    }
    return parts.size?parts:null;
  }

  // Each segment begins exactly on a Note On. The duration, unlike the
  // distance between key events, is in seconds, independent of the tempo map.
  function trajectory(first,seconds,end=Infinity,onPoint){
    const key=first.n.midiNote,start=seconds(first.n.startTime),segments=[];
    let a=0,b=0,initial=100*((first.from??key)-key),target=initial;
    for(let k=first;k && k.n.startTime<end;k=k.next){
      const x=seconds(k.n.startTime)-start;
      const y=x>=b?target:initial+(target-initial)*(x-a)/(b-a);
      a=x;b=x+(k.time||0);initial=y;target=100*(k.n.midiNote-key);
      if(onPoint && b>a && initial!==target)onPoint(k,initial-target);
      if(initial!==target || segments.length)segments.push({a,b,initial,target});
    }
    return segments;
  }

  function illustrate(parts,lanes,clock){
    if(!parts)return;
    const mark=({n,t,time},cents)=>{
      // The destination owns the outline. Keep the horizontal and
      // vertical profiles on the same tempo map, outside saved JSON.
      const lane=lanes.get(t);
      (lane.slides??=new WeakMap()).set(n,{clock,cents,time});
    };
    for(const part of parts.values())if(!part.first&&(part.next||part.from!=null))
      trajectory(part,clock.seconds,Infinity,mark);
  }

  function expression(env,n,part,seconds,end){
    const fine=velocity(n,part?.low);
    if(!fine && !part?.next && part?.from==null)return env;
    env=env||{initial:E.state(),changes:[]};
    if(fine)env.velocity=fine;
    if(part?.next||part?.from!=null)env.slides=trajectory(part,seconds,end);
    return env;
  }
  function attack(t,state,pitch,velocity,live,now){
    if(!state)return {};
    const env={initial:state,changes:[]},cc=state.cc,explicit=cc[84];
    const low=cc[88];
    if(low!=null)env.velocity={value:velocity*128+low,max:16383};
    if(low!=null)delete cc[88];
    if(explicit!=null)delete cc[84];
    const prior=state.previousKey;state.previousKey=pitch;
    if((explicit==null && !(cc[65]>=64)) || !melodic(t,state))return {env};
    const duration=time(cc);
    let source;
    for(const k of live.values())if(k.track===t && !k.linked && (explicit==null||k.pitch===explicit))source=k;
    const glide=(from,previous)=>{
      if(!duration||from==null)return;
      const remainder=previous?previous.cents*Math.max(0,1-(now-previous.at)/previous.time):0;
      const cents=(from-pitch)*100+remainder;
      if(cents)return {at:now,cents,time:duration};
    };
    if(explicit!=null && source?.off?.move?.(pitch,duration)){
      const off=source.off;
      // Still record and forward the source key's physical release.
      // Only the destination may now release the local sounding voice.
      source.off=()=>{};source.linked=true;
      return {off,source,glide:glide(source.pitch,source.glide)};
    }
    const from=explicit??prior??source?.pitch;
    if(from!=null && from!==pitch && duration>0)env.slides=[{a:0,b:duration,initial:(from-pitch)*100,target:0}];
    return {env,glide:glide(from)};
  }
  return {build,time,melodic,velocity,expression,trajectory,illustrate,attack};
})();
if(typeof module!=='undefined')module.exports=KeyVoice;
