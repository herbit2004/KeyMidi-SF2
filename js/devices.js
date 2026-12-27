'use strict';

// The port is inert until the user chooses a physical or virtual output.
// Translate musical timestamps only at the boundary between the two clocks.
class MidiPort {
  constructor(port,notify=()=>{}){
    this.port=port;this.notify=notify;
    this.touched=new Set();this.live=new Map();this.patches=new Map();
    this.expressive=new Map();this.routed=new Map();
  }
  get thru(){return !!this.notesThru;}
  set thru(value){
    if(!value&&this.notesThru){
      this.thruControls=false;
      for(const id of this.live.keys())this.liveOff(id);
    }
    this.notesThru=!!value;
  }
  get thruControls(){return !!this.liveControls;}
  set thruControls(value){
    if(value&&this.thru)this.liveControls??=new LiveThru(this);
    else if(this.liveControls){
      this.liveControls.clear();
      this.liveControls=null;
    }
  }
  static channelMessage(data){
    // Opaque SMF F0/F7 packets, UMP words, malformed or concatenated
    // messages never cross the physical channel-voice boundary.
    const status=data?.[0];
    if(!Number.isInteger(status)||status<0x80||status>=0xf0)return false;
    if(data.length!==(status>=0xc0&&status<0xe0?2:3))return false;
    for(let i=1;i<data.length;i++)if(!Number.isInteger(data[i])||data[i]<0||data[i]>127)return false;
    return true;
  }
  remember(data){
    const [status,k,v]=data,ch=status&15,kind=status>>4;
    this.touched.add(ch);
    if(![10,11,13].includes(kind))return;
    if(!this.expressive.has(ch))this.expressive.set(ch,{cc:new Set(),poly:new Set()});
    const st=this.expressive.get(ch);
    if(kind===10)st.poly.add(k);
    else if(kind===13)st.pressure=true;
    else if([1,11,67,74].includes(k))st.cc.add(k);
    else if(k===33||k===43)st.cc.add(k-32);
    else if(k===101){st.rpn=true;st.hi=v;}
    else if(k===100){st.rpn=true;st.lo=v;}
    else if(k===98||k===99)st.rpn=false;
    else if(k===121)st.hi=st.lo=st.rpn=undefined;
    else if(st.rpn&&st.hi===0&&st.lo<=2&&[6,38,96,97].includes(k)&&!(k===38&&st.lo===2)){
      st.tuning=(st.tuning||0)|(1<<st.lo);
    }
  }
  send(data,time,cleanup=false,manual=false){
    if(!MidiPort.channelMessage(data)||time!=null&&!Number.isFinite(time))return false;
    if(!cleanup&&(this.failed||this.blocked))return false;
    try{
      this.port.send(data,time);
      if(!cleanup&&!manual)this.remember(data);
      return true;
    }catch(err){
      if(!this.failed){
        this.failed=true;
        try{this.port.clear?.();}catch{}
        if(!cleanup||this.liveControls){this.liveControls?.clear(null,{stopping:true});this.reset();}
        this.notify('MIDI 发送中断 · '+err.message);
      }
      return false;
    }
  }
  routeProject(session){
    const tracks=session.p.tracks;
    this.several=tracks.some(t=>(t.midiPort||0)!==(tracks[0].midiPort||0));
    if(!this.several||this.boundDocument&&this.boundDocument!==session.documentRef||
       !tracks.some(t=>(t.midiPort||0)===this.filePort))this.filePort=null;
    if(this.several&&this.filePort==null)this.thruControls=false;
    this.boundDocument=session.documentRef;
  }
  prepare(session){
    this.stop();this.failed=false;this.routeProject(session);
    const all=session.p.tracks.filter(t=>session.audible(t)&&
      (this.filePort==null||(t.midiPort||0)===this.filePort));
    const tracks=all.filter(t=>!session.capture?.armed.has(t));
    try{
      if(this.several&&this.filePort==null)throw Error(typeof I18n!=='undefined'&&I18n.lang==='en'?
        'Choose one source port in MIDI devices.':'请在 MIDI 设备中选择发送端口');
      this.assignment=Midi.assign(all,session.p.tracks);
      for(const [track,ch] of this.assignment)this.routed.set(ch,Project.events.bus(track));
      this.messages=Midi.messages(tracks,this.assignment,session.p.tracks,false,session.p).flatMap(({t,events})=>{
        const lane=session.automation?.lanes.get(t);
        if(lane)for(const m of events)if(m.note)m.until=lane.soundingEnd(m.note);
        // A native MIDI 2.0 CC96/97 has no safe equivalent on a MIDI
        // 1.0 device. Never turn it into an unintended parameter step.
        return events.filter(m=>!Project.events.nativeStep(m.event)&&!session.practice?.skip(m.note||m.off||m.forKey));
      });
      this.messages.sort((a,b)=>a.beat-b.beat||a.order-b.order);
    }catch(err){
      this.blocked=true;this.assignment=null;this.messages=[];this.notify('MIDI 输出 · '+err.message);
    }
  }
  seek(begin,end){
    this.begin=begin;this.end=end;this.initial=[];
    const chasing=new Map(),notes=new Map();
    const patch=st=>st.bank+':'+(st.program??0);
    let i=0;
    for(;i<this.messages.length && this.messages[i].beat<begin;i++){
      const m=this.messages[i],d=m.data,ch=d[0]&15,kind=d[0]>>4;
      if(!chasing.has(ch))chasing.set(ch,Project.events.state(true));
      const st=chasing.get(ch);
      if(m.note){
        if((m.until??m.note.endTime)>begin)notes.set(m.note,{d,ch,patch:patch(st),velocity:st.cc[88]});
        if(st.cc[84]!=null)delete st.cc[84];if(st.cc[88]!=null)delete st.cc[88];
        continue;
      }
      if(m.off){
        const n=notes.get(m.off);
        if(n){n.off=d;n.release=st.cc[88];}
        if(st.cc[88]!=null)delete st.cc[88];
        continue;
      }
      const ev=Project.events.fromBytes(...d);
      if(kind===11 && (d[1]===66 || d[1]===121 || Project.events.isModeRelease(d[1]))){
        for(const [key,n] of notes)if(n.ch===ch){
          if(d[1]===120)notes.delete(key);
          if(Project.events.isAllNotesOff(d[1])&&!n.off)n.off=[128|ch,n.d[1],0];
          if(d[1]===121 || d[1]===66 && d[2]<64)n.captured=false;
          if(d[1]===66 && d[2]>=64 && !(st.cc[66]>=64) && !n.off)n.captured=true;
        }
      }
      if(ev && !(kind===11 && d[1]>=120 && d[1]!==121))Project.events.apply(st,ev);
    }
    for(const [ch,st] of chasing){
      if(st.program!=null)this.initial.push(...Midi.preset(st.bank+':'+st.program,ch,true));
      for(const [num,val] of Object.entries(st.cc)){
        if(val!=null && ![6,38,66,84,88,96,97,98,99,100,101].includes(+num))this.initial.push([176|ch,+num,val]);
      }
      for(const [num,val] of Project.events.resumeParameters(st,{absoluteOnly:true}))this.initial.push([176|ch,num,val]);
      this.initial.push(Project.events.bytes({type:'bend',value:st.bend},ch),[208|ch,st.pressure]);
      for(const [note,v] of Object.entries(st.poly))this.initial.push([160|ch,+note,v]);
      // Chase each held key under its attack program. Recreate the
      // sostenuto capture before pressing keys played after CC66.
      let current=patch(st),switched=false;
      const select=next=>{
        if(current===next)return;
        this.initial.push(...Midi.preset(next,ch,true));
        current=next;switched=true;
      };
      for(const captured of [true,false]){
        for(const n of notes.values())if(n.ch===ch && !!n.captured===captured){
          select(n.patch);
          if(n.velocity!=null)this.initial.push([176|ch,88,n.velocity]);
          this.initial.push(n.d);
        }
        if(captured && st.cc[66]!=null)this.initial.push([176|ch,66,st.cc[66]]);
        for(const n of notes.values())if(n.ch===ch && !!n.captured===captured && n.off){
          if(n.release!=null)this.initial.push([176|ch,88,n.release]);
          this.initial.push(n.off);
        }
      }
      select(patch(st));
      // A bank select queued for a future PC must survive the chase.
      if(switched)for(const num of [0,32])if(st.cc[num]!=null)this.initial.push([176|ch,num,st.cc[num]]);
      // Only an unconsumed prefix can belong to a future note. Restore
      // it after any held notes, never on an unrelated resumed key.
      for(const num of [84,88])if(st.cc[num]!=null)this.initial.push([176|ch,num,st.cc[num]]);
    }
    this.index=i;this.cut=false;
  }
  schedule(limit,base,map,now){
    const origin=performance.now(),time=b=>origin+Math.max(0,base+map.seconds(b)-now)*1000;
    if(limit<this.begin)return;
    if(this.initial.length){
      const at=time(this.begin);
      for(const d of this.initial)this.send(d,at);
      this.initial.length=0;
    }
    while(this.index<this.messages.length && this.messages[this.index].beat<limit){
      const m=this.messages[this.index++];this.send(m.data,time(m.beat));
    }
    if(!this.cut && limit>=this.end){
      this.reset(time(this.end));this.cut=true;
    }
  }
  liveWarning(message){
    const controls=this.liveControls;
    if(controls){
      const now=performance.now();
      if(controls.warning===message&&now-controls.warned<1500)return;
      controls.warning=message;controls.warned=now;
    }
    this.notify(message);
  }
  liveChannel(track,patch,parts,state){
    if(!this.thru||this.blocked||this.failed||this.several&&this.filePort==null||this.filePort!=null&&(track.midiPort||0)!==this.filePort)return;
    if(parts && !this.assignment?.has(track)){
      if(this.filePort!=null)parts=parts.filter(t=>(t.midiPort||0)===this.filePort);
      try{this.assignment=Midi.assign(parts);}
      catch(err){this.liveWarning('分区 MIDI 输出 · '+err.message);return;}
    }
    const ch=track.channel??this.assignment?.get(track)??(Project.events.kit(track,patch,state?.program!=null)?9:0);
    const group=Project.events.bus(track);
    if(this.routed.has(ch)&&this.routed.get(ch)!==group){
      this.liveWarning(typeof I18n!=='undefined'&&I18n.lang==='en'?
        'MIDI thru cannot combine groups on this channel.':'透传无法在同一通道混用不同的 MIDI 组。');
      return;
    }
    this.routed.set(ch,group);
    return ch;
  }
  liveOn(id,track,pitch,velocity,patch,parts,state,edge){
    const ch=this.liveChannel(track,patch,parts,state);
    if(ch==null||edge?.sent.has(ch))return;
    const raw=state?.program!=null,wire=raw?state.bank+':'+state.program:patch;
    const key=raw?'raw/'+wire:wire;
    if(this.patches.get(ch)!==key){
      for(const d of Midi.preset(wire,ch,raw))this.send(d);
      this.patches.set(ch,key);
    }
    this.liveControls?.beforeKey(ch,edge);
    if(!this.send([144|ch,pitch,velocity]))return;
    this.live.set(id,[128|ch,pitch,0]);
    this.liveControls?.pressed(id,ch,edge);
  }
  liveOff(id,velocity=0,zeroOn=false){
    const off=this.live.get(id);
    if(!off)return;
    this.live.delete(id);
    const later=this.liveControls?.deferred.get(id);
    if(later){
      this.liveControls.deferred.delete(id);
      this.liveControls.beforeKey(off[0]&15,later.edge);
      velocity=later.velocity;zeroOn=later.edge?.zeroOn;
    }
    // CC88 is consumed by both forms of release, but only an 8n
    // release has a velocity low byte. Keep the incoming wire status.
    this.send(zeroOn&&!velocity?[off[0]+16,off[1],0]:velocity?[off[0],off[1],velocity]:off);
    this.liveControls?.released(id,off);
  }
  reset(at){
    for(const ch of this.touched){
      const send=d=>this.send(d,at,true),st=this.expressive.get(ch);
      for(const n of [64,66,123])send([176|ch,n,0]);
      send([224|ch,0,64]);
      if(!st)continue;
      // A future reset may be cancelled by port.clear() during a seek.
      // Remember every affected dimension until the immediate stop.
      if(st.pressure)send([208|ch,0]);
      for(const key of st.poly)send([160|ch,key,0]);
      for(const k of st.cc)send([176|ch,k,k===11?127:k===74?64:0]);
      if(st.tuning){
        // Restore only the tuning dimensions this output has actually
        // touched. Never send a catch-all CC121 or vendor-specific data.
        const neutral=Project.events.state(true);
        neutral.absolute.rpn=st.tuning;
        for(const [k,v] of Project.events.resumeParameters(neutral))send([176|ch,k,v]);
      }
    }
  }
  stop(){
    if(this.touched.size)try{this.port.clear?.();}catch{}
    if(this.liveControls){
      this.liveControls.deferred.clear();
      for(const id of this.live.keys())this.liveOff(id);
    }
    this.liveControls?.clear(null,{stopping:true});
    if(this.touched.size)this.reset();
    this.touched.clear();this.live.clear();this.patches.clear();this.assignment=null;
    this.expressive.clear();this.routed.clear();this.blocked=false;
    this.messages=[];this.initial=[];this.index=0;this.cut=true;
  }
}
// Live input is separate from file playback. Allocate state only while a
// selected output has both switches on. Learned controls never arrive here.
class LiveThru {
  constructor(out){
    this.out=out;this.sent=new Map();this.pending=new Map();this.deferred=new Map();
    this.prefixes=new Map();this.hands=new Map();this.keys=new Map();
    this.dampers=new Map();this.sostenuto=new Map();
    this.window=0;this.count=0;
  }
  // Only performance dimensions with a well-defined release value.
  // No arbitrary bank, parameter, device, channel-mode or local commands.
  static neutral(k){
    if(k===7)return 100;
    if(k===11)return 127;
    if(k===8||k===10||k>=70&&k<=79)return 64;
    if(k===91)return 40;
    if([1,2,4,5,33,34,36,37,39,40,42,43].includes(k)||
      k>=64&&k<=69||k>=92&&k<=95)return 0;
  }
  static key(d){
    return d[0]*128+(d[0]<192?d[1]:0);
  }
  routes(s,tracks,layered){
    const channels=new Set(),parts=layered?s.layerTargets():undefined;
    for(const t of tracks){
      const state=s.controls.get(t);
      const ch=this.out.liveChannel(t,s.program(t,state),parts,state);
      if(ch!=null)channels.add(ch);
    }
    return channels;
  }
  remap(s,t){
    const ch=t.channel??this.out.assignment?.get(t)??(Project.events.kit(t)?9:0);
    if(this.out.routed.get(ch)!==Project.events.bus(t))return;
    this.clear(new Set([ch]));
    if(s.running)return;
    this.out.assignment=null;
    if(![...this.out.live.values()].some(d=>(d[0]&15)===ch)){
      this.out.routed.delete(ch);this.out.patches.delete(ch);
    }
  }
  input(s,tracks,e,src,layered){
    this.session=s;
    const cc=e.type==='cc'?e.number:null;
    if(e.type==='program'||cc!=null&&cc!==84&&cc!==88&&cc!==120&&cc!==121&&LiveThru.neutral(cc)==null)return;
    // Key pressure follows the physical destinations of that exact input
    // key. Another zone under the same hand may be silent at this velocity.
    let channels=e.type==='poly'?this.hands.get(src+'-'+e.number):this.routes(s,tracks,layered);
    if(cc===64){
      // A global pedal can go down and back up on different selections.
      // Remember each physical destination even with no keys held there.
      const previous=this.dampers.get(src);
      if(e.value>=64){
        if(previous)for(const ch of previous)channels.add(ch);
        if(channels.size)this.dampers.set(src,channels);
      }else{
        this.dampers.delete(src);
        if(previous)channels=previous;
        for(const others of this.dampers.values())for(const ch of others)channels.delete(ch);
      }
    }
    if(cc===121){
      const reset=new Set(tracks.map(t=>Project.events.channelKey(t)));
      for(const [source,targets] of this.sostenuto){
        const kept=targets.filter(t=>!reset.has(Project.events.channelKey(t)));
        if(kept.length)this.sostenuto.set(source,kept);
        else this.sostenuto.delete(source);
      }
      for(const source of this.dampers.keys())if(!s.pedals.has(source))this.dampers.delete(source);
    }
    if(!channels?.size)return;
    if(cc===120||cc===121){
      const hold=cc===121?this.routes(s,tracks.filter(t=>s.damped(t)),layered):null;
      this.clear(channels,{cut:cc===120,reset:cc===121,hold});
      return;
    }
    if(cc===84||cc===88){
      // A prefix is never put on the wire on its own. A note rejected by
      // a zone, a different source, or a missing patch cannot inherit it.
      if(!this.prefixes.has(src))this.prefixes.set(src,new Map());
      const pending=this.prefixes.get(src);
      pending.delete(cc);pending.set(cc,{channels,value:e.value});
      return;
    }
    for(const ch of channels)this.change(Project.events.bytes(e,ch));
  }
  learn(s,src,k){
    // A pedal learned halfway through a gesture no longer gets a physical
    // up message on this lane. End the old gesture before mapping the CC.
    if(k===64&&s.pedals.has(src))s.sustain(src,false);
    if(k===66&&this.sostenuto.has(src)){
      const targets=this.sostenuto.get(src),up={type:'cc',number:66,value:0};
      this.sostenuto.delete(src);this.input(s,targets,up,src,s.p.layers);
      for(const t of targets)if(s.sostenuto.has(t))s.control(t,up,true,src);
    }
    this.prefixes.get(src)?.delete(k);
  }
  edge(src,key,on){
    const id=src+'-'+key,pending=this.prefixes.get(src),items=[];
    if(pending){
      for(const [cc,item] of pending)if(on||cc===88){
        items.push([cc,item]);pending.delete(cc);
      }
      if(!pending.size)this.prefixes.delete(src);
    }
    // A source can still have an old key down when the current track
    // changes. Its next release owns CC88 on the original output channel.
    if(!on)for(const [,item] of items)for(const ch of this.hands.get(id)||[])item.channels.add(ch);
    return {id,items,sent:new Set()};
  }
  beforeKey(ch,edge){
    this.flush(ch);
    if(edge)for(const [cc,item] of edge.items)if(item.channels.has(ch))this.out.send([176|ch,cc,item.value]);
  }
  pressed(id,ch,edge){
    if(!edge)return;
    edge.sent.add(ch);
    if(edge.id==null)return;
    this.hands.set(edge.id,edge.sent);this.keys.set(id,edge.id);
  }
  released(id,off){
    const ch=off[0]&15,hand=this.keys.get(id),channels=this.hands.get(hand);
    if(channels){
      channels.delete(ch);this.keys.delete(id);
      if(!channels.size)this.hands.delete(hand);
    }
    const poly=[160|ch,off[1],0],key=LiveThru.key(poly);
    if(!this.sent.has(key)&&!this.pending.has(key))return;
    for(const held of this.out.live.values())if(held[0]===off[0]&&held[1]===off[1])return;
    this.pending.delete(key);this.wake();
    if(this.sent.has(key))this.emit(poly);
  }
  keyUp(id,velocity,edge,held){
    const off=this.out.live.get(id);
    if(!off)return;
    const ch=off[0]&15;
    // When enabling halfway through a held chord the device did not see
    // the original pedal-down. Complete that gesture in software only.
    if(held&&![64,66].some(k=>this.sent.get((176|ch)*128+k)?.d[2]>=64)){
      this.deferred.set(id,{velocity,edge});
      return;
    }
    this.beforeKey(ch,edge);
    this.out.liveOff(id,velocity,edge?.zeroOn);
  }
  emit(d){
    const id=LiveThru.key(d),cc=d[0]>>4===11?d[1]:null;
    const low=cc!=null&&cc<32&&this.sent.has(id+32);
    if(!low&&this.sent.get(id)?.d.every((n,i)=>n===d[i]))return;
    if(!this.out.send(d,undefined,false,true))return;
    if(low)this.sent.delete(id+32);
    this.sent.set(id,{d,at:performance.now()});
  }
  change(d){
    const id=LiveThru.key(d),cc=d[0]>>4===11?d[1]:null;
    const prev=this.sent.get(id),now=performance.now();
    // Keep pedal transitions and the ordering at note boundaries exact.
    // Continuous sweeps keep the last sample in a short burst. A new
    // coarse value cancels the previous fine value, including a queued one.
    if(cc!=null&&cc<32)this.pending.delete(id+32);
    const low=cc>=33&&cc<=63;
    const switchEdge=cc>=64&&cc<=69&&(!prev||(prev.d[2]>=64)!==(d[2]>=64));
    if(now-this.window>=8){this.window=now;this.count=0;}
    if(switchEdge||(!(low&&this.pending.has(id-32))&&this.count<8&&(!prev||now-prev.at>=8))){
      this.pending.delete(id);
      this.emit(d);this.count++;
      return;
    }
    this.pending.set(id,d);
    this.wake();
  }
  wake(){
    if(this.pending.size){
      if(this.timer==null)this.timer=setTimeout(()=>this.flush(),8);
    }else if(this.timer!=null){
      clearTimeout(this.timer);this.timer=null;
    }
  }
  flush(ch){
    if(ch==null){this.timer=null;this.window=performance.now();this.count=0;}
    for(const [id,d] of this.pending){
      if(ch!=null&&(d[0]&15)!==ch)continue;
      if(ch==null&&this.count>=8)break;
      this.pending.delete(id);this.emit(d);this.count++;
    }
    this.wake();
  }
  clear(channels,{cut=false,stopping=false,reset=false,hold}={}){
    const applies=d=>(!channels||channels.has(d[0]&15))&&
      !(d[0]>>4===11&&(reset&&Project.events.survivesReset(d[1])||d[1]===64&&hold?.has(d[0]&15)));
    const pedal=d=>d[0]>>4===11&&[64,66,69].includes(d[1]);
    for(const [id,d] of this.pending)if(applies(d)&&(!cut||pedal(d)))this.pending.delete(id);
    this.wake();
    for(const [id,items] of this.prefixes){
      for(const [cc,item] of items){
        if(channels)for(const ch of channels)item.channels.delete(ch);
        if(!channels||!item.channels.size)items.delete(cc);
      }
      if(!items.size)this.prefixes.delete(id);
    }
    for(const [source,targets] of this.dampers){
      if(channels)for(const ch of channels)if(!hold?.has(ch))targets.delete(ch);
      if(!channels||!targets.size)this.dampers.delete(source);
    }
    if(!channels){
      this.hands.clear();this.keys.clear();this.sostenuto.clear();this.deferred.clear();
      this.count=0;this.warning=null;
    }
    // Restore only dimensions actually forwarded. Never clear Web MIDI's
    // playback queue or send All Notes Off to change a thru preference.
    const session=this.session,states=new Map();
    if(!stopping&&session?.running&&this.sent.size)for(const [t,ch] of this.out.assignment||[]){
      if(states.has(ch))continue;
      const lane=session.automation?.lanes.get(t);
      if(lane)states.set(ch,lane.at(session.beat));
    }
    for(const [id,{d}] of this.sent){
      if(!applies(d)||cut&&!pedal(d))continue;
      this.sent.delete(id);
      const ch=d[0]&15,st=states.get(ch),type=d[0]>>4,k=d[1];
      if(stopping&&this.out.touched.has(ch)&&(type===14||type===11&&(k===64||k===66)))continue;
      const neutral=type===14?Project.events.bytes({type:'bend',value:st?.bend??0},ch):
        type===13?[d[0],st?.pressure??0]:type===10?[d[0],k,st?.poly[k]??0]:
        [d[0],k,st?.cc[k]??LiveThru.neutral(k)];
      if(!neutral.every((v,i)=>v===d[i]))this.out.send(neutral,undefined,true);
      // An MSB clears its lower half even when equal to the old MSB.
      if(type===11&&k<32&&st?.cc[k+32]!=null){
        this.sent.delete(id+32);
        this.out.send([d[0],k+32,st.cc[k+32]],undefined,true);
      }
    }
  }
}
if(typeof module!=='undefined')module.exports=MidiPort;

let midiAccess,learning,portId='',route='selected',thru=false;
const learned=new Map();
function channelOptions(ch){
  return '<option value="">自动</option>'+Array.from({length:16},(_,i)=>'<option value="'+i+'" '+(i===ch?'selected':'')+'>'+(i+1)+(i===9?' · 鼓组':'')+'</option>').join('');
}
function portOptions(track,usedOnly=false){
  const values=new Map();
  if(!usedOnly)for(let i=0;i<16;i++)values.set(i,'P'+(i+1));
  for(const t of s.p.tracks)values.set(SmfPorts.port(t),SmfPorts.label(t));
  const selected=typeof track==='number'?track:SmfPorts.port(track);
  return [...values].sort((a,b)=>a[0]-b[0]).map(([id,name])=>
    '<option translate="no" value="'+id+'" '+(id===selected?'selected':'')+'>'+esc(name)+'</option>').join('');
}
function midiMessage(event){
  // Ignore events already in the browser queue when an input is disabled.
  if(event.target?.state==='disconnected'||portId&&event.target?.id!==portId)return;
  const [status,key,value]=event.data,type=status>>4,ch=status&15;
  if(type===15){s.externalClock?.receive(event);return;}
  if(!MidiPort.channelMessage(event.data))return;
  const src='midi-'+event.target.id+'-'+ch,id=src+'-'+key;
  if(type===11 && key<120){
    const label=ch+'/'+key;
    if(learning){
      for(const [cc,fx] of learned)if(fx===learning)learned.delete(cc);
      learned.set(label,learning);learning=null;
      if(dialog.open && $('learnTarget'))devicePanel();
      toast('已学习 CH '+(ch+1)+' · CC '+key);
    }
    if(learned.has(label)){
      s.output?.liveControls?.learn(s,src,key);
      const [fx,,,min,max,step]=dials.find(d=>d[0]===learned.get(label));
      audio.fx[fx]=bound(Math.round((min+(max-min)*value/127)/step)*step,min,max);
      audio.update();updateDials();queueDraft();return;
    }
  }
  const controls=s.output?.liveControls,on=type===9&&value>0;
  let edge=type===8||type===9?controls?.edge(src,key,on):undefined;
  if(type===9&&!on&&(edge||s.recording)){
    edge??={};edge.zeroOn=true;
  }
  let track=s.current;
  if(route==='channels'){
    const held=controls&&type===11&&(key===64?s.pedalTargets.get(src):key===66?controls.sostenuto.get(src)?.[0]:null);
    track=held||s.p.tracks.find(t=>t.channel===ch&&Project.events.bus(t)===Project.events.bus(s.current));
    if(!track && s.recording && !s.counting){
      if(s.current.channel==null && !s.current.notes.length && !s.current.events.length){
        track=s.current;track.channel=ch;
        if(ch===9)Object.assign(track,Project.track('128:0',s.active,{channel:ch}));
      }else{
        track=Project.track(ch===9?'128:0':'0:0',s.p.tracks.length,{channel:ch,name:'CH '+(ch+1),
          ...SmfPorts.fields(s.current.midiPort,s.current.midiDevice),...(s.current.midiGroup?{midiGroup:s.current.midiGroup}:{})});
        s.p.tracks.push(track);s.refreshTracks?.();s.change('track');
      }
    }
    if(!track){
      if(edge&&!on)s.noteOff(id,type===8?value:0,edge);
      return;
    }
  }
  if(on){
    if(s.live.has(id)||s.layerKeys.has(id))s.release(id);
    s.noteOn(id,key,value,route==='channels'?track:undefined,edge);
  }else if(type===8 || type===9)s.noteOff(id,type===8?value:0,edge);
  else if(type===11 && key===64)s.sustain(src,value>=64,route==='channels' || !s.p.layers?track:null,value);
  else{
    const e=Project.events.fromBytes(status,key,value);
    if(e){
      const sent=new Set(),layered=route!=='channels'&&s.p.layers;
      let targets=route==='channels'?[track]:s.layerTargets();
      if(controls&&type===11&&key===66){
        // A change of selected track must not strand a captured chord.
        targets=controls.sostenuto.get(src)??targets;
        if(value>=64)controls.sostenuto.set(src,targets);
        else{
          controls.sostenuto.delete(src);
          const held=new Set();
          for(const others of controls.sostenuto.values())for(const t of others)held.add(Project.events.channelKey(t));
          if(held.size)targets=targets.filter(t=>!held.has(Project.events.channelKey(t)));
        }
      }
      for(const t of targets){
        const channel=Project.events.channelKey(t);
        if(sent.has(channel))continue;
        if(type===11&&(key===66||key>=120))sent.add(channel);
        s.control(t,e,true,src);
      }
      controls?.input(s,targets,e,src,layered);
    }
  }
}
function midiInputs(){
  s.allOff();s.controls.clear();
  const inputs=[...midiAccess.inputs.values()].filter(t=>t.state!=='disconnected');
  if(!inputs.some(t=>t.id===portId))portId='';
  for(const d of midiAccess.inputs.values())d.onmidimessage=d.state!=='disconnected'&&(!portId||d.id===portId)?midiMessage:null;
  if(s.output && (!midiAccess.outputs.has(s.output.port.id)||s.output.port.state==='disconnected')){
    if(s.externalClock?.mode==='send')s.externalClock.configure();
    s.output.stop();s.output=null;
  }
  if(s.externalClock?.mode==='follow' && s.externalClock.port!==midiAccess.inputs.get(portId))s.externalClock.configure();
  $('midi').title=inputs.filter(d=>d.onmidimessage).map(d=>d.name).join(' · ') || '等待 MIDI 输入设备';
  active($('midi'),!!inputs.length || !!s.output);
}
function disconnectMidi(){
  s.externalClock?.configure();
  learning=null;
  if(midiAccess){
    midiAccess.onstatechange=null;
    for(const d of midiAccess.inputs.values()){d.onmidimessage=null;d.close?.();}
  }
  s.output?.stop();s.output=null;
  midiAccess=null;portId='';s.allOff();s.controls.clear();
  active($('midi'),false);$('midi').title='连接 MIDI 设备';
}
async function connectMidi(){
  if(!navigator.requestMIDIAccess)return toast('当前浏览器不支持 Web MIDI，请使用支持的浏览器');
  try{
    audio.start();
    midiAccess=await navigator.requestMIDIAccess({sysex:false});
    midiAccess.onstatechange=e=>{
      if(!['connected','disconnected'].includes(e.port?.state))return;
      midiInputs();
      if(dialog.open && $('deviceOptions'))devicePanel();
    };
    midiInputs();devicePanel();
  }catch{toast('未获得 MIDI 访问权限，电脑键盘仍可演奏');}
}
function devicePanel(){
  const choices=(list,id)=>[...list?.values()||[]].filter(p=>p.state!=='disconnected').map(p=>
    '<option translate="no" value="'+esc(p.id)+'" '+(p.id===id?'selected':'')+'>'+esc(p.name||p.id)+'</option>').join('');
  const many=SmfPorts.multiple(s.p.tracks),needsRoute=many&&s.output&&s.output.filePort==null;
  const selectedPort=s.output?.filePort??SmfPorts.port(s.current);
  const routeChoices=()=>needsRoute?'<option value="" disabled selected>选择端口</option>'+portOptions(-1,true):portOptions(selectedPort,true);
  modal('MIDI 设备',`<div id="deviceOptions">
    <label>当前音轨通道<select id="trackChannel" ${s.recording?'disabled':''}>${channelOptions(s.current.channel)}</select></label>
    <label>文件端口<select id="trackPort" ${s.recording?'disabled':''}>${portOptions(s.current)}</select></label>
    <p>同一端口内，设为相同通道的音轨共用控制消息。第 10 通道通常用于鼓组。</p>
    ${midiAccess?`<label>输入<select id="inputDevice"><option value="">全部输入</option>${choices(midiAccess.inputs,portId)}</select></label>
      <label>接收方式<select id="routeMode"><option value="selected">当前轨</option><option value="channels">按通道分轨录制</option></select></label>
      <label>输出<select id="outputDevice" ${s.recording?'disabled':''}><option value="">仅本机合成</option>${choices(midiAccess.outputs,s.output?.port.id)}</select></label>
      ${many?'<label>发送哪个端口<select id="sendPort" '+(s.recording?'disabled':'')+'>'+routeChoices()+'</select></label>':''}
      <div class="liveThru">
        <label><input type="checkbox" id="midiThru" aria-controls="midiThruControls" ${thru?'checked':''}> 同时发送实时演奏音符</label>
        <label><input type="checkbox" id="midiThruControls" aria-describedby="midiThruHelp" disabled> 同时透传演奏控制</label>
        <small id="midiThruHelp">弯音、触后、踏板、松键力度及常用控制器。请先选择输出并开启实时音符。</small>
      </div>
      <p>按通道分轨时，录制会自动添加缺少的通道。外部输出会发送音符与控制器，接入设备前请避免 MIDI 回路。</p>
      <div class="row"><select id="learnTarget" aria-label="学习目标">${dials.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}</select>
      <button id="startLearn" class="primary">${learning?'取消学习':'学习 CC'}</button></div>
      <p>${learning?'转动硬件控制器…':'学习后，该 CC 在本次会话控制对应效果，不写入音轨。'}</p>
      <div id="learned"></div>`:'<p>连接支持 Web MIDI 的设备后，可以按通道录制、选择外部输出或将硬件旋钮绑定至效果器。</p>'}
    <div class="buttons"><button id="connectMidi" class="outlined">${midiAccess?'断开设备':'连接设备'}</button><button id="doneMidi" class="primary">完成</button></div>
    </div>`);
  if(typeof MPE!=='undefined' && MPE.has(s.p)){
    const info=document.createElement('p');
    info.setAttribute('translate','no');
    info.textContent=I18n.lang==='en'?'This MIDI 1.0 port plays basic notes and channel events at reduced precision. Export MPE or MIDI 2.0 for per-note expression.':
      '普通 MIDI 端口以较低精度播放基础音符与通道事件。要保留逐音表情，请导出 MPE 或 MIDI 2.0。';
    $('trackChannel').closest('label').after(info);
  }
  $('trackChannel').onchange=e=>{
    s.setChannel(s.current,e.target.value===''?null:+e.target.value);s.commit();
  };
  $('trackPort').onchange=e=>{
    s.allOff();s.setChannel(s.current,s.current.channel,+e.target.value);s.commit();
    devicePanel();
  };
  $('doneMidi').onclick=()=>dialog.close();
  $('connectMidi').onclick=()=>midiAccess?(disconnectMidi(),devicePanel()):connectMidi();
  if(!midiAccess)return;
  s.recordTools?.clockPanel();
  const syncThru=()=>{
    const input=$('midiThruControls'),out=s.output;
    input.disabled=!out||!out.thru||out.several&&out.filePort==null;
    input.checked=!!out?.thruControls;
  };
  syncThru();
  $('inputDevice').onchange=e=>{portId=e.target.value;midiInputs();s.recordTools?.syncClock();};
  $('routeMode').value=route;
  $('routeMode').onchange=e=>{s.allOff();route=e.target.value;};
  $('outputDevice').onchange=e=>{
    if(s.externalClock?.mode==='send')s.externalClock.configure();
    s.output?.stop();
    const port=midiAccess.outputs.get(e.target.value);
    s.output=port?new MidiPort(port,toast):null;
    if(s.output){
      s.output.thru=thru;
      if($('sendPort')?.value)s.output.filePort=+$('sendPort').value;
      s.output.routeProject(s);
    }
    syncThru();s.recordTools?.syncClock();
    if(s.running)s.replan(s.beat);
    active($('midi'),!!s.output || midiAccess.inputs.size>0);
  };
  if($('sendPort'))$('sendPort').onchange=e=>{
    if(!s.output)return;
    s.output.stop();s.output.thruControls=false;s.output.filePort=+e.target.value;syncThru();
    if(s.running)s.replan(s.beat);
  };
  $('midiThru').onchange=e=>{
    thru=e.target.checked;
    if(s.output)s.output.thru=thru;
    syncThru();
  };
  $('midiThruControls').onchange=e=>{
    if(s.output&&!e.target.disabled)s.output.thruControls=e.target.checked;
    syncThru();
  };
  if(learning)$('learnTarget').value=learning;
  $('startLearn').onclick=()=>{learning=learning?null:$('learnTarget').value;devicePanel();};
  for(const [cc,fx] of learned){
    const [ch,num]=cc.split('/'),b=document.createElement('button');
    b.textContent='CH '+(+ch+1)+'　CC '+num+' → '+dials.find(d=>d[0]===fx)[1]+'　×';
    b.onclick=()=>{learned.delete(cc);devicePanel();};$('learned').append(b);
  }
}
if(typeof document!=='undefined'){
  $('midi').onclick=devicePanel;
  dialog.addEventListener('close',()=>{learning=null;});
  window.addEventListener('pagehide',()=>s.output?.stop());
}
