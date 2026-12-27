'use strict';

// Comp decisions use half-open quarter-note coordinates. Source versions stay
// immutable, including when a user re-edits an already saved comp.
const Comping=(()=>{
  const bank=typeof module!=='undefined'?require('./takes'):TakeBank;
  const midi=typeof module!=='undefined'?require('./events'):MidiEvents;
  function paint(parts,start,end,source){
    if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end || start<parts[0].start || end>parts.at(-1).end)
      throw Error('请选择录音区间内的起止拍');
    const next=[];
    function append(a,b,id){
      if(b<=a)return;
      if(next.at(-1)?.source===id)next.at(-1).end=b;
      else next.push({start:a,end:b,source:id});
    }
    for(const p of parts){
      append(p.start,Math.min(start,p.end),p.source);
      append(Math.max(start,p.start),Math.min(end,p.end),source);
      append(Math.max(end,p.start),p.end,p.source);
    }
    if(next.length>256)throw Error('一个版本最多拼接 256 段');
    return next;
  }
  const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
  function open(t,r,session){
    const {versions,choice}=bank.candidates(t,r,session?.pressureState);
    const parts=versions[choice].comp?.map(p=>({...p})) || [{start:r.start,end:r.end,source:choice}];
    const indices=new Map();
    function index(source){
      if(!indices.has(source)){
        const v=versions[source],notes=v.notes.slice().sort((a,b)=>a.startTime-b.startTime);
        const events=v.events.slice().sort(midi.compare);
        const edges=new Map(),bound=keys.bindings({tracks:[v]});
        let hasTail=false;
        if(bound)for(const [e,b] of bound){
          if(!b.n){if(e.beat>=r.end)hasTail=true;continue;}
          if(!edges.has(b.n))edges.set(b.n,[]);
          edges.get(b.n).push([e,b]);
        }
        indices.set(source,{notes:midi.intervals(notes),events,curve:midi.lane(events),edges,bound,hasTail});
      }
      return indices.get(source);
    }
    // A take only owns the controllers in its window. Pedals and channel
    // cuts on neighbouring tracks still affect the actual sounding end.
    const release=e=>e.type==='cc'&&([64,66,121].includes(e.number)||midi.isModeRelease(e.number));
    let outside;
    function tailPressure(events,rows,kept){
      if(!rows.length)return;
      const lane=session?.automation?.lanes.get(t),owners=session?.automation?.owners;
      outside??=(lane?.sharedEvents||t.events).filter(e=>release(e)&&
        ((owners?.get(e)||t)!==t||!bank.owns(r,e)));
      const controls=outside.concat(events.filter(release)).sort(midi.compare);
      const curve=midi.lane(controls),ends=new Map(),stops=new Map();
      for(const e of controls)if(e.beat>=r.end&&!stops.has(e.beat)&&
        (midi.isModeRelease(e.number)||e.number===121||e.value<64))
        stops.set(e.beat,midi.orderAt(e.midiOrder,e.beat));
      function hears(row,e){
        const n=kept.get(row.note);
        if(!n)return false;
        if(!ends.has(n)){
          let end=curve.soundingEnd(n);
          if(n.tail&&!n.choke)end=Math.min(end,curve.extend(n,midi.keyUp(n),n.endTime));
          ends.set(n,end);
        }
        const end=ends.get(n);
        if(e.beat!==end)return e.beat<end;
        const rank=midi.orderAt(e.midiOrder,end);
        if(end<row.end)return rank&&rank<stops.get(end);
        // A zero following the real key-up is its reset. A positively
        // ranked press after that release must not hit a following key.
        const off=midi.orderAt(n.offOrder,end);
        return !e.value||!rank||!off||rank<=off;
      }
      for(const [e,bindings] of rows)if(bindings.some(row=>hears(row,e)))events.push({...e});
    }
    function render(parts){
      const comp=bank.validateComp(parts,r,versions.length);
      const events=[],notes=[],state=midi.state(),histories=new Map();
      const target={notes,events},packets=[],tail=[];
      let carry,kept;
      // The comp is chronological. Visit each take's parameter history at
      // most once per render, even when the user alternates many slices.
      function parameters(idx,start,before){
        if(!histories.has(idx))histories.set(idx,{i:0,st:midi.state(true)});
        const h=histories.get(idx);
        while(h.i<idx.events.length&&idx.events[h.i].beat<start){
          const e=idx.events[h.i++];
          if(e.type==='cc')midi.apply(h.st,e);
        }
        const reset=(state.range!==before.range?1:0)|(state.fine!==before.fine?2:0)|(state.coarse!==before.coarse?4:0);
        const absolute={...h.st.absolute,rpn:h.st.absolute.rpn|reset};
        const data=midi.resumeParameters({...before,absolute});
        if(!data.length&&state.selector&&!before.selector)data.push([101,127],[100,127]);
        for(const [number,value] of data)add({type:'cc',number,value,beat:start});
      }
      function add(e){events.push(e);midi.apply(state,e);}
      // Close outgoing pedals first. This also prevents a damped tail from
      // one take being captured by the incoming pedal at the same instant.
      const pedals=[64,66,67];
      function clear(beat){
        for(const number of pedals)if(state.cc[number]>0)add({type:'cc',number,beat,value:0});
      }
      for(const {source,start,end} of comp){
        const idx=index(source),last=end===r.end;
        if(last&&idx.hasTail)kept=new Map();
        let outgoing;
        if(start>r.start){
          clear(start);
          const before=idx.curve.at(start-1e-9);
          // Chase continuous lanes, but never replay an all-notes-off or
          // an increment/decrement message from outside the chosen region.
          const cc=new Set([...Object.keys(before.cc),...Object.keys(state.cc)].map(Number));
          const defaults={7:100,10:64,11:127};
          for(const n of cc)if(midi.highByte(n-32))cc.add(n-32);
          for(const number of [...cc].sort((a,b)=>a-b)){
            if(number>=120 || [6,38,84,88,96,97,98,99,100,101].includes(number))continue;
            const value=before.cc[number]??defaults[number]??0;
            const reset=midi.highByte(number)&&state.cc[number+32]!=null&&before.cc[number+32]==null;
            if(reset||(state.cc[number]??defaults[number]??0)!==value){
              const e={type:'cc',number,value,beat:start};
              if(number===66 && value>=64)e.midiOrder=[start,2];
              add(e);
            }
          }
          parameters(idx,start,before);
          for(const type of ['pressure','bend'])if(state[type]!==before[type])add({beat:start,type,value:before[type]});
          if(state.program!==before.program)add({beat:start,type:'program',value:before.program??+t.patch.split(':')[1]});
        }
        for(const n of idx.notes.between(start,end)){
          if(n.startTime>=end||n.endTime<=start)continue;
          const a=Math.max(n.startTime,start),b=end===r.end?n.endTime:Math.min(end,n.endTime);
          const note={...n,startTime:a,endTime:b};
          if(a>n.startTime){
            delete note.onOrder;
            const hold=idx.curve.at(start-1e-9).cc[66]>=64 && n.tail;
            if(hold)note.onOrder=[a,1];
          }
          if(b<midi.keyUp(n)||a>=midi.keyUp(n)){delete note.offOrder;delete note.release;delete note.zeroOn;}
          const up=Math.max(a+Math.min(1/480,(b-a)/2),midi.keyUp(n));
          delete note.tail;
          if(up<b && n.tail)note.tail=b-up;
          if(n.endTime>end && end<r.end)note.choke=true;
          notes.push(note);
          if(last)kept?.set(n,note);
          // A prefix is not a sustained CC. Select it with its attack or
          // physical key-up, including the outgoing Note Off at a seam.
          for(const [src,edge] of idx.edges.get(n)||[]){
            if(edge.off?(edge.edge<=start&&n.startTime<start||edge.edge>end&&end<r.end)
              :n.startTime<start&&src.number===84)continue;
            const force=src.beat<start&&start>r.start,e={...src};
            if(!force)events.push(e);
            packets.push({e,n:note,t:target,off:edge.off,force});
          }
          if(notes.length>200000)throw Error('拼接内容过多，请缩短区间');
        }
        for(let i=midi.upper(idx.events,start-1e-9);i<idx.events.length;i++){
          const e=idx.events[i];
          const binding=idx.bound?.get(e);
          if(e.beat>=end){
            if(last){
              if(binding?.rows)tail.push([e,binding.rows]);
            }else if(e.beat>end)break;
            else if(binding?.rows?.some(row=>row.start<end&&row.end===end)){
              const k=bank.pressureKey(e);
              outgoing??=new Map();
              outgoing.set(k,(outgoing.get(k)||0)+1);
              add({...e});
            }
            continue;
          }
          if(binding?.n||binding?.rows?.every(row=>row.end<=start))continue;
          // A shared reset on both sides of a restrike is one A0. Preserve
          // extra repeats, explicit order, key and full MIDI 2 pressure.
          if(carry&&e.type==='poly'&&e.beat===start){
            const k=bank.pressureKey(e),count=carry.get(k);
            if(count){carry.set(k,count-1);continue;}
          }
          if(e.beat>=start)add({...e});
        }
        carry=outgoing;
        if(events.length>200000)throw Error('拼接内容过多，请缩短区间');
      }
      clear(r.end);
      tailPressure(events,tail,kept);
      events.sort(midi.compare);
      keys.reattach({tracks:[target]},packets);
      if(target.events.length>200000)throw Error('拼接内容过多，请缩短区间');
      return {name:'拼接录音',notes,events:target.events,comp};
    }
    function save(parts){
      const current=bank.candidates(t,r,session?.pressureState);
      if(!t.takes?.includes(r)||current.versions.length!==versions.length||current.choice!==choice)throw Error('请重新打开录音列表');
      if(versions.length>=512)throw Error('备选录音太多，请先导出工程');
      const version=render(parts);
      r.versions=[...versions,version];bank.apply(t,r,versions.length,session);
      return version;
    }
    return {parts,versions,choice,render,save};
  }
  return {open,paint};
})();

// A deliberately volatile, opt-in ring. Each entry only retains the MIDI
// performance and a compact sound descriptor, never a voice or whole project.
class PerformanceRing {
  constructor(capacity=16384){
    this.capacity=capacity;this.enabled=false;this.seconds=60;this.clear();
  }
  clear(){
    this.entries=new Array(this.capacity);this.from=0;this.size=0;
    this.tones=new WeakMap();this.voices=new WeakMap();
  }
  enable(value){this.clear();this.enabled=!!value;}
  trim(now){
    while(this.size && this.entries[this.from].time<now-this.seconds){
      this.entries[this.from]=undefined;
      this.from=(this.from+1)%this.capacity;this.size--;
    }
  }
  push(t,time,data){
    this.trim(time);
    let tone=this.tones.get(t);
    if(!tone || tone.patch!==t.patch || tone.fontId!==t.fontId || tone.transpose!==t.transpose){
      const {patch,fontId,fontName,transpose,name}=t;
      this.tones.set(t,tone={patch,fontId,fontName,transpose,name});
    }
    this.entries[(this.from+this.size)%this.capacity]={tone,time,data};
    if(this.size===this.capacity)this.from=(this.from+1)%this.capacity;
    else this.size++;
  }
  voice(event,k,time,release){
    if(!this.enabled)return;
    if(event==='on'){
      const note={midiNote:k.pitch,velocity:k.velocity};
      this.voices.set(k,note);this.push(k.track,time,note);
    }else{
      const n=this.voices.get(k);
      if(!n)return;
      if(event==='up'){n.up=time;if(release)n.release=release;}
      if(event==='off'){n.end=time;this.voices.delete(k);}
    }
  }
  event(t,e,time){
    if(this.enabled && (e.type!=='cc' || e.number<120))this.push(t,time,{...e});
  }
  extract(now,map,start,seconds=this.seconds){
    this.trim(now);
    const items=[],first=new Map(),tracks=new Map(),pedals=new Map();
    let zero=Infinity;
    for(let i=0;i<this.size;i++){
      const entry=this.entries[(this.from+i)%this.capacity];
      const {time,tone,data}=entry;
      if(time<now-seconds||time>now)continue;
      items.push(entry);
      if(data.midiNote!=null){
        zero=Math.min(zero,time);
        if(!first.has(tone))first.set(tone,time);
      }
    }
    if(!Number.isFinite(zero))return [];
    const sec=map.seconds(start),beat=time=>map.beat(sec+Math.max(0,time-zero));
    for(const {tone,time,data} of items){
      if(!first.has(tone))continue;
      let track=tracks.get(tone);
      if(!track){
        track={tone,notes:[],events:[]};tracks.set(tone,track);pedals.set(tone,new Map());
      }
      if(data.midiNote==null){
        const e={...data,beat:beat(time)};
        track.events.push(e);
        if(e.type==='cc' && [64,66,67].includes(e.number))pedals.get(tone).set(e.number,e.value);
      }else{
        const startTime=beat(time),endTime=Math.max(startTime+1/480,beat(data.end??now));
        const n={midiNote:data.midiNote,velocity:data.velocity,startTime,endTime};
        if(data.release)n.release=data.release;
        const up=data.up!=null?Math.max(startTime+1/480,beat(data.up)):endTime;
        if(up<endTime)n.tail=endTime-up;
        track.notes.push(n);
      }
    }
    for(const [tone,t] of tracks)for(const [number,v] of pedals.get(tone)){
      if(v>=64)t.events.push({type:'cc',number,value:0,beat:beat(now)});
    }
    // Decide the tail from the state at release, after collecting *all*
    // pedal changes. A press can follow the attack and precede the release.
    const midi=typeof module!=='undefined'?require('./events'):MidiEvents;
    for(const t of tracks.values()){
      const lane=midi.lane(t.events);
      for(const n of t.notes)if(n.tail && Math.abs(lane.extend(n,midi.keyUp(n),beat(now))-n.endTime)>1e-8)n.choke=true;
    }
    return [...tracks.values()];
  }
}

class MelodySteps {
  constructor(session){
    this.s=session;this.duration=1;this.dotted=false;this.chord=false;
    this.enabled=false;this.pending=new Map();this.held=new Set();this.steps=[];
  }
  get length(){return this.duration*(this.dotted?1.5:1);}
  reset(){
    this.pending.clear();this.held.clear();this.steps=[];this.ref=this.s.documentRef;
  }
  enable(enabled){
    this.enabled=enabled;this.reset();this.changed?.();
  }
  down(id,pitch,velocity){
    if(!this.enabled||this.s.running||this.held.has(id)||pitch<0||pitch>127)return;
    this.held.add(id);this.pending.set(pitch,velocity);
    if(!this.chord)this.advance();
    else this.changed?.();
  }
  up(id){
    if(!this.held.delete(id)||!this.chord||this.held.size||!this.pending.size)return;
    this.advance();
  }
  advance(rest=false){
    const s=this.s;
    if(!this.enabled||s.running || (!rest&&!this.pending.size))return;
    const startTime=s.position,endTime=startTime+this.length;
    if(endTime>1e7){s.notify('超出工程时间范围');return;}
    if(!rest){
      const notes=[...this.pending].map(([midiNote,velocity])=>({midiNote,velocity,startTime,endTime}));
      s.current.visible=true;s.current.notes.push(...notes);s.selected=new Set(notes);s.commit();
    }
    this.pending.clear();
    this.steps.push({startTime,endTime,rest,snapshots:new WeakSet([s.last])});
    if(this.steps.length>100)this.steps.shift();
    s.seek(endTime);this.changed?.();
  }
  canUndo(){
    const step=this.steps.at(-1);
    return !!step && step.snapshots.has(this.s.last) && (step.rest || this.s.undoList.length>0);
  }
  undo(){
    if(!this.enabled || this.s.running || !this.canUndo())return;
    const step=this.steps.pop();this.pending.clear();this.held.clear();
    if(!step.rest)this.s.history();
    this.s.seek(step.startTime);this.changed?.();
  }
}
if(typeof module!=='undefined')module.exports={Comping,MelodySteps,PerformanceRing};
