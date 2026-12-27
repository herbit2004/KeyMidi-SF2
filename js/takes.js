'use strict';

// A take is a bounded snapshot. Only the chosen version is in the ordinary
// track arrays, so playback, the piano roll and MIDI export cannot double it.
const TakeBank=(()=>{
  const eps=1e-8;
  const inside=(r,b)=>b>=r.start-eps && b<r.end-eps;
  const pedal=e=>e.type==='cc' && [64,66,67].includes(e.number);
  const owns=(r,e)=>inside(r,e.beat) || (pedal(e) && e.value<64 && Math.abs(e.beat-r.end)<eps);
  const copy=list=>list.map(item=>({...item}));
  const lane=e=>e.type+':'+(e.number??'');
  const midi=typeof module!=='undefined'?require('./events'):MidiEvents;
  const keys=()=>typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
  // A punch is bounded by attacks. A prefix may precede A or belong to a
  // release at B, even on a neighbouring SMF track. Do not treat it as
  // background automation. A0 shared by a surviving key stays on the lane.
  function routes(r,state,t,punched){
    const bindings=state?keys().bindings(state.p,state):keys().bindings({tracks:[t]});
    if(!bindings)return;
    const target=new Map(),incoming=new Map(),retained=new Map();
    const remember=e=>{
      const id=signature(e);
      retained.set(id,(retained.get(id)||0)+1);
    };
    for(const [e,b] of bindings){
      const dest=b.rows?b.rows[0].t:b.t;
      const belongs=b.rows?b.rows.every(x=>(x.t===dest||punched?.has(x.t)&&punched.has(dest))&&
        inside(r,x.note.startTime)):inside(r,b.n.startTime);
      target.set(e,belongs?dest:null);
      if(t&&b.rows&&(!belongs||dest!==t)&&midi.channelKey(b.owner)===midi.channelKey(t))remember(e);
      if(!belongs||b.owner===dest)continue;
      if(!incoming.has(dest))incoming.set(dest,[]);
      incoming.get(dest).push([b.owner,e]);
    }
    // A point drawn after B can have no receiver until the long take is
    // restored. Count it only if this swap will leave it on the same lane.
    if(t){
      const keep=e=>{if(e.beat>=r.end-eps&&!bindings.has(e))remember(e);};
      if(state){
        for(const stream of state.streams.values()){
          if(midi.channelKey(stream.points[0].owner)!==midi.channelKey(t))continue;
          for(const {e} of stream.points)keep(e);
        }
      }else for(const e of t.events)if(e.type==='poly')keep(e);
    }
    return {target,incoming,retained};
  }
  // Independently switching two takes of an originally layered unison
  // must not duplicate their one shared A0 or invent an edited version.
  const signature=e=>[e.beat,e.number,e.value,e.midi2,e.midiOrder?.[1]].join('/');
  function shared(info){
    const left=new Map(info.retained);
    return e=>{
      if(e.type!=='poly')return false;
      const id=signature(e),count=left.get(id);
      if(!count)return false;
      left.set(id,count-1);
      return true;
    };
  }
  function takeWindow(t,r,info,borrow=true){
    const active=[],outside=[];
    for(const e of t.events){
      const keep=info?.target.has(e)?info.target.get(e)===t:owns(r,e);
      (keep?active:outside).push(e);
    }
    const extra=borrow&&info?.incoming.get(t);
    if(extra)for(const [,e] of extra)active.push(e);
    if(info?.retained.size&&r.versions){
      const visible=shared(info);
      for(const e of r.versions[r.choice].events)if(visible(e))active.push(e);
    }
    if(extra||info?.retained.size)active.sort(midi.compare);
    return {active,outside,extra,info};
  }
  function capture(t,r,name,zone){
    return {name,notes:copy(t.notes.filter(n=>inside(r,n.startTime))),events:copy(zone.active)};
  }
  function apply(t,r,index,session,zone=takeWindow(t,r,routes(r,session?.pressureState,t)),deferred){
    const chosen=r.versions[index];
    if(!chosen)throw Error('找不到所选录音');
    const before=t.notes.filter(n=>!inside(r,n.startTime));
    const {outside,extra}=zone;
    if(extra){
      const borrowed=new Map();
      for(const [owner,e] of extra){
        if(!borrowed.has(owner))borrowed.set(owner,new Set());
        borrowed.get(owner).add(e);
      }
      for(const [owner,items] of borrowed)owner.events=owner.events.filter(e=>!items.has(e));
    }
    const keep=zone.info?.retained.size&&shared(zone.info);
    const notes=copy(chosen.notes),events=copy(keep?chosen.events.filter(e=>!keep(e)):chosen.events);
    t.notes=before.concat(notes);
    // Release a pedal ending at B before a new key/pedal event at B.
    t.events=events.concat(outside).sort((a,b)=>a.beat-b.beat);
    // An edit since the take was created may have introduced a key
    // between an early controller and the edge it originally addressed.
    if(events.some(keys().prefix)){
      const own={notes,events},packets=deferred||[];
      for(const [e,{n,off}] of keys().prefixes([own]))packets.push({e,n,off,t});
      if(!deferred)keys().reattach(session?.p||{tracks:[t]},packets);
    }
    r.choice=index;
  }
  // Build candidates separately so opening/previewing a comp never alters history.
  function candidates(t,r,state,zone=takeWindow(t,r,routes(r,state,t))){
    const versions=r.versions.slice(),current=capture(t,r,'切换前的编辑',zone),old=versions[r.choice];
    if(JSON.stringify(current.notes)!==JSON.stringify(old.notes) || JSON.stringify(current.events)!==JSON.stringify(old.events)){
      if(versions.length>=512)throw Error('备选录音太多，请先导出工程');
      versions.push(current);
    }
    return {versions,choice:versions.length===r.versions.length?r.choice:versions.length-1};
  }
  function choose(t,r,index,session){
    const state=session?.pressureState;
    if(!t.takes?.includes(r) || !r.versions[index])throw Error('请重新打开录音列表');
    const zone=takeWindow(t,r,routes(r,state,t));
    r.versions=candidates(t,r,state,zone).versions;
    apply(t,r,index,session,zone);
  }
  function position(s,b){
    const q=s.recordGrid;
    if(q==='follow')return s.quantize(b);
    if(!q || !s.recordStrength)return b;
    return b+(Math.round(b*q)/q-b)*s.recordStrength/100;
  }
  function begin(s){
    if(s.recordMode==='overdub')return null;
    const r=s.p.range;
    if(!r || r.end-r.start<1/16)throw Error('请先设置 A–B 录音区间');
    const layers=Project.keyLayers(s.p);
    return {start:r.start,end:r.end,mode:s.recordMode,p:s.p,pressure:s.pressureState,armed:new Set(layers.length?layers:[s.current]),tracks:new Map(),seen:new WeakMap()};
  }
  function add(batch,t,pass,entry,key){
    if(!batch)return;
    if(!batch.tracks.has(t))batch.tracks.set(t,new Map());
    const passes=batch.tracks.get(t);
    if(!passes.has(pass))passes.set(pass,{notes:[],events:[]});
    passes.get(pass)[key].push(entry);
    batch.seen.set(entry,pass);
  }
  function merge(old,input,name,r){
    const changed=new Set(input.events.map(lane));
    // A note-only punch keeps the volume, bend and other original curves.
    // A controller-only punch leaves every existing note in place.
    const events=copy(old.events.filter(e=>!changed.has(lane(e)))).concat(copy(input.events));
    events.sort((a,b)=>a.beat-b.beat);
    const held=new Map();
    for(const e of events)if(pedal(e))held.set(e.number,e);
    for(const e of held.values())if(e.value>=64)events.push({...e,value:0,beat:r.end});
    return {name,notes:copy(input.notes.length?input.notes:old.notes),events};
  }
  function finish(batch){
    const punched=new Set(),packets=[];
    for(const [t,passes] of batch.tracks)if([...passes.values()].some(part=>part.notes.length))punched.add(t);
    const results=[],info=batch.pressure&&batch.tracks.size?routes(batch,batch.pressure,null,punched):null;
    for(const [t,passes] of batch.tracks){
      t.notes=t.notes.filter(n=>!batch.seen.has(n));
      t.events=t.events.filter(e=>!batch.seen.has(e));
      const r={start:batch.start,end:batch.end};
      const punch=punched.has(t);
      const zone=takeWindow(t,r,info,punch),original=capture(t,r,'原录音',zone);
      const background=info&&punch?{...original,events:zone.active.filter(e=>!info.target.has(e))}:original;
      r.versions=[original];let choice=0;
      for(const [pass,part] of [...passes].sort(([a],[b])=>a-b)){
        if(!part.notes.length && !part.events.length)continue;
        const name=batch.mode==='replace'?'替换录音':'第 '+(pass+1)+' 遍';
        r.versions.push(merge(part.notes.length?background:original,part,name,r));
        if(part.notes.length)choice=r.versions.length-1;
      }
      if(r.versions.length<2)continue;
      if(!t.takes)t.takes=[];
      t.takes.push(r);
      // A pedal lift on an otherwise empty final pass should not silence
      // the last played phrase.
      apply(t,r,choice>0?choice:r.versions.length-1,batch,zone,packets);
      results.push({t,r});
    }
    if(packets.length)keys().reattach(batch.p,packets);
    // Session commits recording separately from direct edits. A new key
    // can now precede an untouched sibling's pending velocity prefix.
    if(results.length&&batch.pressure?.pairs?.size)
      keys().edit({p:batch.pressure.p,pressureState:{...batch.pressure,streams:new Map()}});
    return results;
  }
  function parse(groups,number,parseNote,events){
    if(!Array.isArray(groups))throw Error('录音组格式有误');
    return groups.map(item=>{
      const start=number(item.start,0,1e7,'录音起点');
      const end=number(item.end,start+1/16,1e7,'录音终点');
      if(!Array.isArray(item.versions)||!item.versions.length)throw Error('缺少录音版本');
      const choice=number(item.choice,0,item.versions.length-1,'录音选择',true);
      const versions=item.versions.map((v,i)=>{
        if(!Array.isArray(v.notes))throw Error('录音内容有误');
        const notes=v.notes.map(parseNote),cc=events.normalize({events:v.events},number).events;
        if(notes.some(n=>!inside(item,n.startTime)))throw Error('录音超出区间');
        if(cc.some(e=>!owns(item,e))){
          // Permit only a verifiable edge of one of this version's keys.
          const edges=keys().bindings({tracks:[{notes,events:cc}]});
          if(cc.some(e=>!owns(item,e)&&!edges?.has(e)))throw Error('录音超出区间');
        }
        const result={name:String(v.name||'录音').slice(0,56),notes,events:cc};
        if(v.comp!=null)result.comp=validateComp(v.comp,item,i);
        return result;
      });
      return {start,end,choice,versions};
    });
  }
  function validateComp(parts,r,count){
    if(!Array.isArray(parts)||!parts.length||parts.length>256)throw Error('拼接段数有误');
    let position=r.start;
    const result=parts.map(({start,end,source})=>{
      if(start!==position || !Number.isFinite(end) || end-start<1e-8 || end>r.end ||
        !Number.isInteger(source)||source<0||source>=count)throw Error('拼接区间或版本有误');
      position=end;
      return {start,end,source};
    });
    if(position!==r.end)throw Error('拼接区间或版本有误');
    return result;
  }
  return {begin,position,add,finish,apply,choose,parse,inside,owns,candidates,validateComp,pressureKey:signature};
})();
if(typeof module!=='undefined')module.exports=TakeBank;
