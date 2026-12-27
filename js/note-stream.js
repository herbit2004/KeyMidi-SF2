'use strict';

// A read-only view into Session. All times returned to the renderer are in
// seconds relative to the supplied AudioContext timestamp, including preroll.
class NoteStream {
  constructor(session){
    this.s=session;
    this.project=typeof module!=='undefined'?require('./project'):Project;
    this.preview=new WeakMap();
    this.matches=new Map();
  }
  // Each pass has its own origin. Never derive a beat from a single BPM:
  // both the current pass and the next one can straddle tempo changes.
  windows(now,seconds,visit){
    const s=this.s,map=s.clock;
    let begin=0,end=Infinity,anchor=s.position,cycle=0,pass=0,origin;
    if(s.running){
      begin=s.beginBeat;end=s.endBeat;anchor=s.anchorBeat;origin=s.origin-now;
      if(s.practice?.waiting)origin=-map.seconds(s.beat);
      if(s.cycling){cycle=s.cycleSeconds;pass=s.passAt(now);}
    }else{
      if(s.loop){
        begin=s.p.range?.start??0;
        end=s.p.range?.end??(map.ceil(s.length,true)||map.meters[0].bar);
        if(anchor<begin || anchor>=end)anchor=begin;
        cycle=map.seconds(end)-map.seconds(begin);
      }
      origin=-map.seconds(anchor);
    }
    // Even a one-tick loop or an extreme imported tempo has a bounded
    // visual cost. This limit never changes the audio scheduler's horizon.
    for(let i=0;i<256;i++,pass++){
      if(s.running && s.capture && pass>=128)break;
      const base=origin+pass*cycle,first=pass?begin:anchor;
      if(base+map.seconds(first)>=seconds)break;
      const lo=Math.max(first,map.beat(-base)),hi=Math.min(end,map.beat(seconds-base));
      if(hi>lo && visit({base,begin,end,first,lo,hi,pass})===false)break;
      if(!(cycle>0) || hi<end)break;
    }
  }
  // Session already owns a sorted interval index for long tracks. While
  // stopped, keep short-track indexes here without changing Session.
  index(t){
    const s=this.s,idx=s.timeline.get(t);
    if(idx?.original===t.notes)return idx;
    const cached=this.preview.get(t);
    if(cached?.timeline===s.timeline && cached.notes===t.notes)return cached.idx;
    const items=t.notes.slice().sort((a,b)=>a.startTime-b.startTime);
    const local=this.project.events.intervals(items);
    this.preview.set(t,{notes:t.notes,timeline:s.timeline,idx:local});
    return local;
  }
  // Overdubs join playback the pass *after* they are released. The
  // scheduler advances each take's pass in place as it queues that note.
  overdubs(){
    const s=this.s;
    if(!s.running || !s.recording || !s.cycling || !s.takes.length){
      this.takes=null;return;
    }
    if(this.takes?.list!==s.takes || this.takes.count!==s.takes.length){
      const rows=new Map(s.takes.map(item=>[item.n,item]));
      const notes=[...rows.keys()].sort((a,b)=>a.startTime-b.startTime);
      this.takes={list:s.takes,count:s.takes.length,rows,idx:this.project.events.intervals(notes)};
    }
    return this.takes;
  }
  // Match the same SF2 program, transposition and velocity layer as
  // Session.trigger. Cache only the current window, never decoded PCM.
  playable(t,n,lane,from,pitch,next){
    const s=this.s;
    let row=next.get(n)||this.matches.get(n);
    if(!row || row.lane!==lane || row.from!==from || row.t!==t){
      // Resolve with Session.trigger's event ordering. A zero-length
      // expression reads the attack bank/program and the cursor's current
      // controls without walking all later automation on a sustained note.
      const state=lane?.expression(from,from,s.clock.seconds,n)?.initial;
      row={t,lane,from,state};
    }
    next.set(n,row);
    const program=s.resolve(t,row.state,pitch);
    const font=s.audio.bankFor(program,t),preset=font?.index.get(program);
    if(!preset)return false;
    if(row.preset!==preset || row.pitch!==pitch || row.velocity!==n.velocity){
      row.preset=preset;row.pitch=pitch;row.velocity=n.velocity;
      row.ok=font.match(preset,pitch,n.velocity).length>0;
    }
    return row.ok;
  }
  playback(now,seconds){
    if(!Number.isFinite(now) || !Number.isFinite(seconds) || seconds<=0)return [];
    const s=this.s,map=s.clock,events=[],scheduled=new Map(),audible=new Map(),next=new Map();
    const allowed=t=>{
      if(!audible.has(t))audible.set(t,!s.capture?.armed.has(t) && s.audible(t));
      return audible.get(t);
    };
    const push=(t,n,start,end,soundingPitch,from=n.startTime)=>{
      if(start>=seconds || end<=0 || end-start<=1e-8)return;
      events.push({t,n,from,pitch:n.midiNote,soundingPitch,velocity:n.velocity,start,end});
    };
    // Actual voices take precedence, including future attacks already
    // scheduled by Web Audio and late starts after a seek or a busy frame.
    if(s.running)for(const {n,t,at,until,soundingPitch,from} of s.playing){
      if(events.length>=4096)break;
      if(until<=now || at>=now+seconds || n.muted || !n.velocity || !allowed(t))continue;
      const pass=s.passAt(at);
      if(!scheduled.has(pass))scheduled.set(pass,new Set());
      scheduled.get(pass).add(n);
      push(t,n,at-now,until-now,soundingPitch??this.project.pitch(t,n.midiNote),from);
    }
    // These queues are snapshots from the start of recording. Newly
    // appended live notes must only travel upward until they are playable.
    const tracks=s.running?s.queues:s.p.tracks.filter(t=>t.notes.length && allowed(t)).map(t=>({t,idx:this.index(t)}));
    const takes=this.overdubs();
    this.windows(now,seconds,({base,begin,end,first,lo,hi,pass})=>{
      const seen=scheduled.get(pass);
      const offer=(t,n)=>{
        if(n.muted || !n.velocity || seen?.has(n))return;
        const start=base+map.seconds(Math.max(s.running?first:begin,n.startTime));
        // A predicted past attack that never reached Session.playing is
        // silent. In paused preview a sustained note can cross the cursor.
        if(start>=seconds || s.running && start<=0)return;
        const lane=(s.playbackLanes||s.automation.lanes).get(t);
        const stop=Math.min(end,s.keyParts?.get(n)?.next?.n.startTime??lane?.soundingEnd(n)??n.endTime);
        const from=Math.max(first,n.startTime);
        if(stop<=from || stop<=lo)return;
        const pitch=this.project.pitch(t,n.midiNote);
        if(this.playable(t,n,lane,from,pitch,next))push(t,n,start,base+map.seconds(stop),pitch,Math.max(s.running?first:begin,n.startTime));
      };
      for(const {t,idx} of tracks){
        if(!allowed(t))continue;
        for(const n of idx.between(lo,hi)){
          if(events.length>=4096)return false;
          offer(t,n);
        }
      }
      if(takes)for(const n of takes.idx.between(lo,hi)){
        if(events.length>=4096)return false;
        const item=takes.rows.get(n);
        if(pass>=item.pass && allowed(item.t))offer(item.t,n);
      }
    });
    this.matches=next;
    return events.sort((a,b)=>a.start-b.start);
  }
  grid(now,seconds){
    if(!Number.isFinite(now) || !Number.isFinite(seconds) || seconds<=0)return [];
    const s=this.s,map=s.clock,lines=[];
    if(s.running && now<s.anchorTime && s.countTotal){
      const start=s.anchorTime-now-s.countTotal*s.countStep;
      const first=Math.max(0,Math.ceil(-start/s.countStep-1e-8));
      const bar=map.locate(s.anchorBeat).bar;
      for(let i=first;i<s.countTotal && lines.length<512;i++){
        const time=start+i*s.countStep;
        if(time>=seconds)break;
        lines.push({time:Math.max(0,time),bar,major:i%s.countBeats===0,countIn:true});
      }
    }
    this.windows(now,seconds,({base,lo,hi})=>{
      // Use the metronome click length, including FF 58 compound meters.
      for(let beat=map.clickAt(lo);beat<hi-1e-8;){
        if(lines.length>=512)return false;
        const m=map.meter(beat),pos=map.locate(beat);
        const time=base+map.seconds(beat);
        if(time>=-1e-8 && time<seconds)lines.push({time:Math.max(0,time),bar:pos.bar,major:Math.abs(beat-pos.start)<1e-7});
        const next=Math.min(m.until,pos.start+m.bar,beat+m.click);
        if(next<=beat)break;
        beat=next;
      }
    });
    return lines;
  }
}
if(typeof module!=='undefined')module.exports=NoteStream;
