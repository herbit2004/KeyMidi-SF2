'use strict';

// A point is a view onto a note, a tempo, or the actual owner's message.
// No drawing primitives are saved. The same events feed playback and SMF.
const CurveTools=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const X=typeof module!=='undefined'?require('./expression'):MPE;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const tick=(beat,ppq)=>clamp(Math.round(beat*ppq)/ppq,0,1e7);
  const key=e=>e.type+(e.number==null?'':':'+e.number);
  const lane=id=>{
    const [type,number]=id.split(':');
    return number==null?{type}:{type,number:+number};
  };
  const limits=id=>id==='tempo'?[3.58,6000]:id==='bend'?[-8192,8191]:[0,127];
  function round(id,x){
    const [a,b]=limits(id);
    return clamp(id==='tempo'?Math.round(x*1000)/1000:Math.round(x),a,b);
  }
  // Parameter selectors, switches, banks and channel modes keep their
  // original order. Dedicated MIDI event editing remains available for them.
  const channelData=k=>[0,6,32,38,96,97,98,99,100,101].includes(k)||k>=120;
  const followable=e=>['pressure','bend','poly'].includes(e.type)||
    e.type==='cc' && !channelData(e.number) && !(e.number>=64 && e.number<=69);
  const initial=id=>({'cc:7':127,'cc:10':64,'cc:11':127,'cc:71':64,'cc:74':64})[id]??0;
  function at(s,t,id,beat){
    if(id==='tempo')return s.timing.tempo(beat).bpm;
    if(id==='velocity')return s.velocity;
    const {type,number}=lane(id),st=s.automation.lanes.get(t).at(beat);
    return (number==null?st[type]:st[type][number])??initial(id);
  }
  function points(s,t,ids){
    const rows=new Map(ids.map(id=>[id,[]]));
    if(rows.has('velocity')){
      const a=rows.get('velocity');
      for(const n of t.notes)a.push({id:'velocity',beat:n.startTime,value:n.velocity,ref:n,owner:t});
      a.sort(E.compare);
    }
    if(rows.has('tempo')){
      const a=rows.get('tempo');
      a.push({id:'tempo',beat:0,value:s.p.bpm,ref:s.p,base:true});
      for(const e of s.p.tempos)a.push({id:'tempo',beat:e.beat,value:e.bpm,ref:e});
    }
    for(const e of s.automation.lanes.get(t).events){
      const id=key(e);
      rows.get(id)?.push({id,beat:e.beat,value:e.value,ref:e,owner:s.automation.owners.get(e)});
      if(e.type==='cc' && e.number===121)for(const [id,row] of rows){
        if(['velocity','tempo','program','cc:121'].includes(id))continue;
        if(id.startsWith('cc:')&&E.survivesReset(+id.slice(3)))continue;
        row.push({id,beat:e.beat,value:initial(id),reset:true});
      }
    }
    return rows;
  }
  function groups(points){
    const byId=new Map();
    for(const p of points){
      if(!byId.has(p.id))byId.set(p.id,[]);
      byId.get(p.id).push(p);
    }
    for(const a of byId.values())a.sort(E.compare);
    return byId;
  }
  function bounds(points){
    let start=Infinity,end=-Infinity,lo=Infinity,hi=-Infinity;
    for(const p of points){
      start=Math.min(start,p.beat);end=Math.max(end,p.beat);
      lo=Math.min(lo,p.value);hi=Math.max(hi,p.value);
    }
    return {start,end,lo,hi};
  }
  function transform(points,options={}){
    const {time=0,value=0,stretch=1,gain=1,ranges,action='',tolerance=.015,ppq=480}=options;
    const out=[],{start,end}=bounds(points);
    const shift=clamp(time,-start,Math.max(-start,1e7-start-(end-start)*stretch));
    for(const [id,a] of groups(points)){
      const {lo,hi}=bounds(a),mid=(lo+hi)/2;
      const [min,max]=ranges?.get(id)??(id==='tempo'?[20,300]:limits(id));
      let prev;
      for(let i=0;i<a.length;i++){
        const p=a[i],inner=i>0 && i<a.length-1;
        if(action==='simplify' && inner && id!=='velocity'){
          // MIDI is sample-and-hold. Keeping only line endpoints turns a
          // gradual swell into a sudden jump. Bound the held-value error.
          const peak=(p.value-a[i-1].value)*(a[i+1].value-p.value)<0;
          if(!peak && Math.abs(p.value-prev)<=tolerance*(max-min))continue;
        }
        let v=p.value;
        if(action==='smooth' && inner)v=(a[i-1].value+2*v+a[i+1].value)/4;
        if(action==='reverse')v=a[a.length-i-1].value;
        if(action==='invert')v=lo+hi-v;
        // Velocity belongs to the note attack. A horizontal drag here
        // must not inadvertently retime or remove the note itself.
        const moved=!p.base && id!=='velocity' && (shift!==0 || stretch!==1);
        const beat=moved?tick(start+(p.beat-start)*stretch+shift,ppq):p.beat;
        const y=mid+(v-mid)*gain+value*(max-min);
        prev=y===p.value?p.value:round(id,y);
        out.push({...p,beat,value:prev});
      }
    }
    return out;
  }
  const cubic=(a,b,c,d,u)=>a*(1-u)**3+3*b*(1-u)**2*u+3*c*(1-u)*u*u+d*u**3;
  function bezierAt([a,h1,h2,b],beat){
    if(beat<=a.beat)return a.value;
    if(beat>=b.beat)return b.value;
    let lo=0,hi=1;
    for(let i=0;i<24;i++){
      const u=(lo+hi)/2;
      if(cubic(a.beat,h1.beat,h2.beat,b.beat,u)<beat)lo=u;else hi=u;
    }
    return cubic(a.value,h1.value,h2.value,b.value,(lo+hi)/2);
  }
  function handles(a,b){
    const d=(b.beat-a.beat)/3;
    return [a,{beat:a.beat+d,value:a.value},{beat:b.beat-d,value:b.value},b];
  }
  function sample(id,controls,ppq,notes=[]){
    const [a,,,b]=controls,out=[];
    if(!(a.beat<b.beat))return out;
    if(id==='velocity'){
      for(const n of notes)if(n.beat>=a.beat-1e-9 && n.beat<=b.beat+1e-9)
        out.push({...n,value:round(id,bezierAt(controls,n.beat))});
      return out;
    }
    const first=Math.round(a.beat*ppq),last=Math.round(b.beat*ppq);
    const count=Math.min(last-first,4096,Math.ceil((b.beat-a.beat)*32));
    for(let i=0;i<=count && count>0;i++){
      const beat=(first+Math.round((last-first)*i/count))/ppq;
      const value=round(id,bezierAt(controls,i===0?a.beat:i===count?b.beat:beat));
      if(!i || i===count || value!==out.at(-1).value)out.push({beat,value,id});
    }
    return out;
  }
  function copy(data){
    const {start}=bounds(data);
    return data.map(({id,beat,value,ref})=>{
      const out={id,beat:beat-start,value},order=E.orderAt(ref?.midiOrder,beat);
      if(order)out.order=order;
      if(id==='velocity'){
        if(ref?.midi2?.velocity!=null&&ref.velocity===value)out.velocity16=ref.midi2.velocity;
      }else if(ref?.midi2!=null&&ref.value===value)out.raw32=ref.midi2;
      return out;
    });
  }
  function paste(data,beat,ppq,notes=[]){
    const out=[],velocity=new Map();
    for(const p of data){
      const b=tick(beat+p.beat,ppq);
      if(p.id!=='velocity'){out.push({...p,beat:b});continue;}
      const n=Math.round(b*ppq);
      if(!velocity.has(n))velocity.set(n,[]);
      velocity.get(n).push(p);
    }
    const counts=new Map();
    for(const p of notes){
      const n=Math.round(p.beat*ppq),values=velocity.get(n);
      if(!values)continue;
      const i=counts.get(n)||0;
      const value=values[Math.min(i,values.length-1)];
      out.push({...p,value:value.value,...(value.velocity16!=null?{velocity16:value.velocity16}:{})});
      counts.set(n,i+1);
    }
    return out;
  }
  // Replace the selected references, plus collisions on the same lane and
  // destination tick. In-place value edits leave even same-tick ties intact.
  // Callers commit once after the entire gesture, never during the preview.
  function write(s,t,take,put){
    const drop=new Set(),targets=new Set(),picked=new Set(),additions=new Map();
    const ppq=s.p.ppq,slot=(id,beat)=>id+'@'+Math.round(beat*ppq);
    const origins=take.length && put.some(p=>!p.ref && p.id!=='tempo')?new Map():null;
    for(const p of take)if(!p.reset && !p.base && p.id!=='velocity'){
      drop.add(p.ref);
      if(origins && p.ref && p.id!=='tempo')origins.set(slot(p.id,p.beat),p.ref);
    }
    for(const p of put){
      if(p.reset || !Number.isFinite(p.beat) || !Number.isFinite(p.value))continue;
      const {id}=p,beat=clamp(p.beat,0,1e7),v=round(id,p.value);
      // A drawn sample replacing an existing point at the same tick is
      // a value change. Keep its MIDI order (e.g. pedal after release)
      // and its original part, even when editing through a shared lane.
      const ref=p.ref||origins?.get(slot(id,beat));
      if(id==='velocity'){
        if(ref && s.owners.get(ref)===t){
          if(p.velocity16!=null&&Math.max(1,p.velocity16>>>9)===v)ref.midi2={...ref.midi2,velocity:p.velocity16};
          else if(ref.velocity!==v&&ref.midi2?.velocity!=null){
            const {velocity,...rest}=ref.midi2;
            ref.midi2=rest;
          }
          ref.velocity=v;picked.add(ref);
        }
        continue;
      }
      const tempo=id==='tempo';
      if(tempo && (!beat || p.base)){
        s.p.bpm=v;picked.add(s.p);continue;
      }
      if(ref && ref.beat===beat){
        const field=tempo?'bpm':'value';
        if(ref[field]!==p.value){
          if(ref[field]!==v)delete ref.midi2;
          ref[field]=v;
        }
        drop.delete(ref);picked.add(ref);continue;
      }
      const token=slot(id,beat);
      targets.add(token);
      const event=tempo?{beat,bpm:v}:{...lane(id),beat,value:v};
      if(tempo&&ref)for(const k of ['midiTempoTail','midiTempoTailAt'])if(ref[k]!=null)event[k]=ref[k];
      const order=E.orderAt(ref?.midiOrder,ref?.beat)||p.order;
      if(!tempo){
        const raw=ref?.midi2??p.raw32;
        if(raw!=null&&X.control({...event,midi2:raw})===raw)event.midi2=raw;
        if(order)event.midiOrder=[beat,order];
      }
      // Distinct incoming messages may legitimately share one destination tick.
      additions.set(tempo?token:event,{event,owner:tempo?null:p.owner||t});
    }
    if(drop.size || targets.size){
      const filter=(e,id)=>!drop.has(e) && (!targets.size || picked.has(e) || !targets.has(slot(id,e.beat)));
      s.p.tempos=s.p.tempos.filter(e=>filter(e,'tempo'));
      const touched=new Set();
      for(const track of s.p.tracks){
        if(s.automation.lanes.get(track)!==s.automation.lanes.get(t))continue;
        track.events=track.events.filter(e=>filter(e,key(e)));
      }
      for(const {event,owner} of additions.values()){
        const list=owner?owner.events:s.p.tempos;
        touched.add(list);list.push(event);picked.add(event);
      }
      for(const list of touched)list.sort(E.compare);
    }
    return picked;
  }
  // Use the original note geometry, including the key-up before a pedal
  // tail. Shared channel events move once. Unrelated sounding notes take
  // priority if a channel gesture cannot be unambiguously attributed.
  function follow(s,saved,duplicate=false){
    const groups=new Map(),moved=new Set(),changed=new Map();
    let skipped=0;
    for(const [note,before,track] of saved){
      const owner=track||s.owners.get(note);
      if(!owner)continue;
      const stream=s.automation.lanes.get(owner);
      if(!stream)continue;
      if(!groups.has(stream))groups.set(stream,[]);
      groups.get(stream).push({note,before,start:before.startTime,end:E.keyUp(before)});
      moved.add(note);
    }
    for(const [stream,rows] of groups){
      const source=stream.sharedEvents||stream.events;
      if(!source.length)continue;
      rows.sort((a,b)=>a.start-b.start);
      const index=E.intervals(rows,'start','end'),others=[];
      for(const t of s.p.tracks)if(s.automation.lanes.get(t)===stream){
        for(const n of t.notes)if(!moved.has(n) && !n.muted && n.velocity>0)others.push(n);
      }
      const overlap=E.intervals(others.sort((a,b)=>a.startTime-b.startTime));
      for(const e of source){
        if(!followable(e))continue;
        // Session.commit handles key-specific moves and fan-out, including
        // controls stored on another MTrk and same-key pedal overlaps.
        if(s.pressureState&&!duplicate&&e.type==='poly')continue;
        const same=n=>e.type!=='poly' || n.midiNote===e.number;
        const match=index.between(e.beat,e.beat).filter(x=>same(x.before));
        if(!match.length)continue;
        const {note,before}=match[0],delta=note.startTime-before.startTime;
        const pitch=e.type==='poly'?note.midiNote-before.midiNote:0;
        if(!delta && !pitch)continue;
        const beat=clamp(e.beat+delta,0,1e7);
        const conflict=match.some(x=>Math.abs(x.note.startTime-x.before.startTime-delta)>1e-8) ||
          !duplicate && overlap.between(e.beat,e.beat).some(n=>same(n) && n.endTime>e.beat) ||
          overlap.between(beat,beat).some(n=>(e.type!=='poly' || n.midiNote===note.midiNote) && n.endTime>beat);
        if(conflict){skipped++;continue;}
        const owner=s.automation.owners.get(e),next={...e,beat};
        if(!owner||owner.mpe&&owner.channel===owner.mpe.manager){skipped++;continue;}
        if(pitch)next.number=note.midiNote;
        if(e.midiOrder && E.orderAt(e.midiOrder,e.beat))next.midiOrder=[beat,e.midiOrder[1]];
        changed.set(e,{owner,next});
      }
    }
    const affected=new Set();
    for(const [e,{owner,next}] of changed){
      if(duplicate)owner.events.push(next);else Object.assign(e,next);
      affected.add(owner.events);
    }
    for(const events of affected)events.sort(E.compare);
    return {moved:changed.size,skipped};
  }
  function spare(s,t,midi){
    if(E.rhythm(t))return null;
    try{
      const group=s.p.tracks.filter(x=>E.bus(x)===E.bus(t));
      const used=new Set(midi.assign(group.filter(x=>x.channel!=null || x.notes.length || x.events.length||x.umpControls?.length)).values());
      for(const x of group)if(x.mpe)for(let i=0;i<=x.mpe.count;i++)used.add(x.mpe.manager?15-i:i);
      for(let ch=0;ch<16;ch++)if(ch!==9 && !used.has(ch))return ch;
    }catch{}
    return null;
  }
  function separate(s,note,midi,name){
    const t=s.owners.get(note);
    if(!t)return;
    const channel=spare(s,t,midi);
    if(channel==null)return;
    // Chase the source at the attack and retain the exact event order inside
    // the note. Do not borrow the source's take bank, clips or layer zone.
    const stream=s.automation.lanes.get(t),start=note.startTime,end=note.endTime;
    const source=stream.sharedEvents||stream.events,parameters=stream.sharedParameters||[];
    const state=parameters.length?E.lane(source).at(start-1e-9):stream.at(start-1e-9),events=[];
    const precise=X.precisionBefore(source,start);
    const cc=(number,value)=>events.push({beat:start,type:'cc',number,value});
    if(state.program!=null){
      cc(0,state.bank>>7);cc(32,state.bank&127);
      events.push({beat:start,type:'program',value:state.program});
    }
    // Checkpointed voices don't carry an entire parameter history. Build
    // the missing values only for an explicit separation and only from
    // the real channel controls, not a synthetic MIDI 2.0 projection.
    const history=E.state(true);
    for(const e of stream.sharedEvents||stream.events){
      if(e.beat>=start)break;
      if(e.type==='cc')E.apply(history,e);
    }
    state.absolute=history.absolute;
    for(const [k,value] of Object.entries(state.cc)){
      const n=+k;
      if(value!=null && (!channelData(n)||n===0||n===32))cc(n,value);
    }
    for(const [number,value] of E.resumeParameters(state))cc(number,value);
    for(const type of ['bend','pressure']){
      const event=precise({beat:start,type,value:state[type]});
      if(event.value||event.midi2!=null)events.push(event);
    }
    if(state.poly[note.midiNote])events.push({beat:start,type:'poly',number:note.midiNote,value:state.poly[note.midiNote]});
    for(const e of events)precise(e);
    for(let i=E.upper(source,start-1e-9);i<source.length;i++){
      const e=source[i];
      if(e.beat>end)break;
      if(e.type!=='poly' || e.number===note.midiNote)events.push({...e});
    }
    for(const n of [64,66])if(stream.at(end).cc[n]>=64)events.push({beat:end,type:'cc',number:n,value:0});
    const track={...t,channel,events,notes:[note],name,clips:[]};
    for(const field of ['zone','takes','midiSource','midiEnd','mpe','umpControls'])delete track[field];
    if(parameters.length){
      const before=X.parameterHistory(parameters,start).map(({midiOrder,...e})=>({...e,beat:start}));
      track.umpControls=before.concat(parameters.filter(e=>e.beat>=start&&e.beat<=end).map(e=>({...e})));
    }
    t.notes=t.notes.filter(n=>n!==note);
    s.p.tracks.splice(s.p.tracks.indexOf(t)+1,0,track);
    return track;
  }
  return {tick,key,lane,limits,round,channelData,initial,at,points,bounds,groups,transform,
    bezierAt,handles,sample,copy,paste,write,follow,spare,separate};
})();
if(typeof module!=='undefined')module.exports=CurveTools;
