'use strict';

// A link is only a relationship between equal-length, explicitly marked
// windows. Each member owns real notes and MIDI events. The transient state
// records the last common content, never a second editable source of truth.
const ClipLinks=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const eps=1e-8,limit=1e7,maxCopies=250000;
  const valid=id=>typeof id==='string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
  const same=(a,b)=>Math.abs(a-b)<eps;
  const size=u=>u.end-u.start;
  const overlaps=(a,b)=>a.start<b.end-eps && b.start<a.end-eps;
  const pedal=e=>e.type==='cc' && (e.number===64||e.number===66||e.number===67);
  const lift=e=>pedal(e) && e.value<64;
  const byBeat=(a,b)=>E.compare(a,b)||Number(lift(b))-Number(lift(a));
  const byNote=(a,b)=>a.startTime-b.startTime || a.midiNote-b.midiNote || E.keyUp(a)-E.keyUp(b) ||
    (a.release||0)-(b.release||0) || a.velocity-b.velocity;
  const byStart=(a,b)=>a.start-b.start;
  const tick=n=>Math.round(n*1e8);
  const rank=(stamp,beat)=>E.orderAt(stamp,beat)||0;
  // Never clamp a stale old ordinal back onto an unrelated first tick.
  const pointTime=(n,x)=>x.after?n.endTime+x.after:n.startTime+(n.endTime-n.startTime)*x.at;
  function shift(o,key,beat,delta,p){
    const order=rank(o[key],beat);
    if(order)o[key]=[Math.max(0,Math.min(limit,E.shiftBeat(beat,delta,p))),order];
    else delete o[key];
  }
  let next=0;
  function fresh(used){
    let id;
    do{
      const unique=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      id='KL-'+unique+'-'+(++next).toString(36);
    }while(used.has(id));
    used.add(id);return id;
  }
  function rekey(incoming,existing=[]){
    const used=new Set(),renamed=new Map();
    for(const t of existing)for(const m of t.clips||[])if(m.link)used.add(m.link);
    for(const t of incoming)for(const m of t.clips||[])if(m.link){
      if(!renamed.has(m.link))renamed.set(m.link,fresh(used));
      m.link=renamed.get(m.link);
    }
    prune(incoming);
    return renamed;
  }
  const instant=(n,up)=>n.zeroTick!=null&&Math.abs(up-n.startTime-n.zeroTick)<eps;
  function note(n,delta,p){
    const copy={...n};
    E.shiftNote(copy,n,delta,p);
    copy.startTime=Math.max(0,copy.startTime);
    if(n.onOrder)shift(copy,'onOrder',n.startTime,delta,p);
    if(n.offOrder){
      const up=E.keyUp(n,p),sameTick=instant(n,up);
      shift(copy,'offOrder',sameTick?n.startTime:up,delta,p);
    }
    if(n.midi2)copy.midi2={...n.midi2};
    if(n.stroke)copy.stroke={...n.stroke};
    if(n.expression)copy.expression={...n.expression,points:n.expression.points.map(e=>{
      const point={...e};
      if(e.midiOrder)shift(point,'midiOrder',pointTime(n,e),delta,p);
      if(e.chased!=null)point.chased=Math.max(0,E.shiftBeat(e.chased,delta,p));
      return point;
    })};
    return copy;
  }
  function event(e,delta,p){
    const copy={...e,beat:Math.max(0,E.shiftBeat(e.beat,delta,p))};
    if(e.midiOrder)shift(copy,'midiOrder',e.beat,delta,p);
    return copy;
  }
  // An adjacent copy brings its own tick-local ordinals. At a seam the
  // old releases have to finish before a fresh pedal can capture any key.
  // Within each half retain PC, pedal, key and pressure order exactly.
  function boundaries(marks){
    const at=new Map();
    for(const m of marks){
      at.set(tick(m.start),m.start);
      at.set(tick(m.end),m.end);
    }
    return at;
  }
  function placedOrder(entries){
    // Pedals can be on a separate MTrk. Collect only the participating
    // parts and keep ports, groups and auto-assigned tracks independent.
    const groups=new Map();
    for(const [t,marks] of entries){
      const at=boundaries(marks);
      if(!at.size)continue;
      const key=E.channelKey(t);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push([t,at]);
    }
    for(const parts of groups.values())orderEdges(parts,false);
  }
  function edgeOrder(t,marks,local=false){
    return orderEdges([[t,boundaries(marks)]],local);
  }
  function orderEdges(parts,local){
    const edges=new Map(),relative=local?new Map():null;
    if(!local&&!parts.some(([t,at])=>t.events.some(e=>pedal(e)&&!lift(e)&&at.has(tick(e.beat)))))return;
    for(const [t,at] of parts){
      function add(o,key,b,close,fallback=0){
        const id=tick(b);
        if(!at.has(id))return;
        if(!edges.has(id))edges.set(id,{beat:at.get(id),group:[]});
        edges.get(id).group.push({o,key,close,order:rank(o[key],b)||fallback,b});
      }
      for(const e of t.events)add(e,'midiOrder',e.beat,lift(e));
      for(const n of t.notes){
        add(n,'onOrder',n.startTime,false,Number.MAX_SAFE_INTEGER);
        // A simultaneous Note Off belongs to the new key, despite its
        // visible one-tick duration. Never move it in front of that key.
        const up=E.keyUp(n),zero=instant(n,up);
        add(n,'offOrder',zero?n.startTime:up,!zero,Number.MAX_SAFE_INTEGER-(zero?0:1));
        for(const x of n.expression?.points||[])if(x.midiOrder){
          const b=pointTime(n,x);
          if(rank(x.midiOrder,b))add(x,'midiOrder',b,b!==n.startTime);
        }
      }
    }
    let changed=false;
    for(const {beat,group} of edges.values()){
      if(!local){
        let last=-1,first=Infinity,press=false;
        for(const x of group){
          if(x.close)last=Math.max(last,x.order);
          else{
            if(pedal(x.o))press=true;
            first=Math.min(first,x.order);
          }
        }
        if(!press||last<0||last<first&&group.every(x=>x.b===beat))continue;
      }
      // A linked sibling may have a different number of releases on
      // its left. Compare only ranks relative to the member's own events.
      group.sort((a,b)=>Number(b.close)-Number(a.close)||a.order-b.order);
      let i=0;
      for(const {o,key,close} of group){
        if(local){
          if(!relative.has(o))relative.set(o,{});
          relative.get(o)[key]=++i;
        }else{
          // a + (b - a) can miss b by one ULP. Reconcile the actual
          // boundary as well as its rank for playback and SMF writing.
          if(key==='midiOrder'&&o.beat!=null)o.beat=beat;
          else if(key==='onOrder')o.startTime=beat;
          else if(key==='offOrder'&&close&&!o.tail)o.endTime=beat;
          o[key]=[beat,++i];changed=true;
        }
      }
    }
    if(changed)for(const [t] of parts)t.events.sort(E.compare);
    return relative;
  }
  const ordinal=(o,key,beat,relative)=>relative?.get(o)?.[key]??rank(o[key],beat);
  function closed(events){
    const held=new Set();
    for(const e of events){
      if(e.type==='cc' && e.number===121){held.clear();continue;}
      if(!pedal(e))continue;
      if(!lift(e))held.add(e.number);
      else if(!held.delete(e.number))return false;
    }
    return !held.size;
  }
  // A link must not capture a release belonging to an earlier gesture.
  // Pedal-up at the right edge belongs to the window it closes. All other
  // points belong to the half-open interval containing their onset.
  function locate(units,beat,release=false){
    let lo=0,hi=units.length;
    const threshold=beat+(release?-eps:eps);
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(units[mid].start<=threshold)lo=mid+1;else hi=mid;
    }
    const u=units[lo-1];
    if(!u || (release?beat>u.end+eps:beat>=u.end-eps))return null;
    return u;
  }
  function collect(tracks){
    const groups=new Map();
    for(const t of tracks){
      if(!t.clips?.some(m=>m.link))continue;
      const units=[];
      let far;
      for(const mark of t.clips.slice().sort(byStart)){
        const u={t,mark,start:mark.start,end:mark.end,notes:[],events:[]};
        if(far && overlaps(far,u))far.conflict=u.conflict=true;
        if(!far || far.end<u.end)far=u;
        if(!mark.link)continue;
        if(!groups.has(mark.link))groups.set(mark.link,[]);
        groups.get(mark.link).push(u);units.push(u);
      }
      for(const n of t.notes)locate(units,n.startTime)?.notes.push(n);
      for(const e of t.events)locate(units,e.beat,lift(e))?.events.push(e);
    }
    return groups;
  }
  // Pedal tails are derived by the channel compiler and can differ when
  // tracks have different automation. Compare key-up, not that derived tail.
  function noteData(n,base,velocity=true,relative){
    return [tick(n.startTime-base),tick(E.keyUp(n)-base),n.midiNote,velocity?n.velocity:0,n.release,!!n.zeroOn,!!n.muted,
      n.choke?tick(n.endTime-base):null,ordinal(n,'onOrder',n.startTime,relative),ordinal(n,'offOrder',E.keyUp(n),relative),n.midi2,n.stroke,
      n.expression && [n.expression.range,n.expression.points.map(e=>[
        tick((n.endTime-n.startTime)*e.at+(e.after||0)),e.type,e.number,e.value,relative?.get(e)?.midiOrder??e.midiOrder?.[1]])]];
  }
  const eventData=(e,base,relative)=>[tick(e.beat-base),e.type,e.number,e.value,ordinal(e,'midiOrder',e.beat,relative),e.midi2];
  // Moving an onset far down the timeline and subtracting that same offset
  // is not bit-exact. Reuse unchanged target items, preserving their original
  // positions, same-tick order, object identity and pedal release boundaries.
  function reuse(source,target,items,data){
    const slots=new Map();
    for(let i=items.length-1;i>=0;i--){
      const key=JSON.stringify(data(items[i],target.start));
      if(!slots.has(key))slots.set(key,[]);
      slots.get(key).push(items[i]);
    }
    return item=>slots.get(JSON.stringify(data(item,source.start)))?.pop();
  }
  function signature(u){
    u.notes.sort(byNote);u.events.sort(byBeat);
    u.relative=edgeOrder(u,[u],true);
    const notes=JSON.stringify(u.notes.map(n=>noteData(n,u.start,true,u.relative)));
    const events=JSON.stringify(u.events.map(e=>eventData(e,u.start,u.relative)));
    return {duration:size(u),notes,events};
  }
  const equal=(a,b)=>same(a.duration,b.duration) && a.notes===b.notes && a.events===b.events;
  function prune(tracks){
    const groups=new Map();
    for(const t of tracks)for(const m of t.clips||[]){
      if(!m.link)continue;
      groups.set(m.link,groups.has(m.link)?null:m);
    }
    for(const mark of groups.values())if(mark)delete mark.link;
  }
  function unlink(tracks,units){
    const result=[];
    for(const u of units)if(u.mark?.link){
      delete u.mark.link;
      result.push({t:u.t,mark:u.mark});
    }
    prune(tracks);
    return result;
  }
  function isolate(tracks,start,end=start){
    let count=0;
    // Inserting exactly at a clip boundary translates its placement only.
    // A cut through the interior changes its content and must be local.
    const window={start,end};
    for(const t of tracks)for(const mark of t.clips||[]){
      if(!mark.link)continue;
      if(overlaps(mark,window)){delete mark.link;count++;}
    }
    return count;
  }
  function beforeTimeEdit(p,start,end=start){
    let count=0;
    for(const group of collect(p.tracks).values())for(const u of group){
      const held=u.notes.some(n=>n.startTime<start-eps && E.keyUp(n)>start+eps);
      if(held || overlaps(u,{start,end})){delete u.mark.link;count++;}
    }
    if(count)prune(p.tracks);
    return count;
  }
  function validSelection(rows,units){
    if(!units.length)throw Error('请先选择片段');
    const membership=new Map();
    for(const u of units){
      if(!membership.has(u.t))membership.set(u.t,new Set(rows.get(u.t)));
      if(!membership.get(u.t).has(u))throw Error('片段已发生变化，请重新选择');
      if(u.conflict || size(u)<1/480)throw Error('片段标记有重叠或太短，请先在「段落与片段」调整');
      if(!closed(u.events.slice().sort(byBeat)) || u.events.some(e=>lift(e)&&same(e.beat,u.start)))
        throw Error('请先在片段内配对踏板的按下与抬起');
    }
  }
  function plan(rows,source,{to,offset=0,count=1}={}){
    const units=[...new Set(source)];
    validSelection(rows,units);
    let start=Infinity,end=0;
    for(const u of units){start=Math.min(start,u.start);end=Math.max(end,u.end);}
    if(to==null)to=end;
    if(!Number.isInteger(count)||count<1||count>64)throw Error('重复次数须在 1 到 64 之间');
    if(!Number.isInteger(offset) || !Number.isFinite(to) || to<0 || to+(end-start)*count>limit)
      throw Error('片段范围无效');
    const tracks=[...rows.keys()],indexes=new Map(tracks.map((t,i)=>[t,i]));
    const targets=new Map(),copies=[];
    let amount=0;
    for(const u of units){
      const t=tracks[indexes.get(u.t)+offset];
      if(!t)throw Error('目标音轨超出范围');
      if(!targets.has(t))targets.set(t,[]);
      amount+=count*(u.notes.length+u.events.length+1);
      if(amount>maxCopies)throw Error('请分批移动或重复片段');
      let last=u.end;
      for(const n of u.notes)last=Math.max(last,n.endTime);
      for(let k=0;k<count;k++){
        const shift=to-start+(end-start)*k;
        if(last+shift>limit)throw Error('音符超出工程范围');
        const copy={u,t,start:Math.max(0,u.start+shift),end:u.end+shift};
        copies.push(copy);targets.get(t).push(copy);
      }
    }
    for(const [t,targetsHere] of targets){
      const incoming=new Set(targetsHere);
      let last=0,inserted=0;
      for(const c of [...rows.get(t),...targetsHere].sort(byStart)){
        if(c.start<(incoming.has(c)?last:inserted)-eps)throw Error('目标位置已有片段，原内容已保留');
        last=Math.max(last,c.end);
        if(incoming.has(c))inserted=Math.max(inserted,c.end);
      }
    }
    return {units,copies,tracks,start,end,to,until:to+(end-start)*count};
  }
  function create(rows,source,opt){
    // Build and validate all destinations before promoting generated bars
    // or touching the original notes. Ordinary repeat never enters this path.
    const {units,copies,tracks}=plan(rows,source,opt);
    const used=new Set(),ids=new Map(),changes=new Map(),result=[];
    for(const t of opt?.allTracks||tracks)for(const m of t.clips)if(m.link)used.add(m.link);
    for(const u of units)ids.set(u,u.mark?.link||fresh(used));
    function edit(t){
      if(!changes.has(t))changes.set(t,{notes:[],events:[],clips:[],placed:[]});
      return changes.get(t);
    }
    for(const {u,t,start,end} of copies){
      const mark={start,end,name:u.name,link:ids.get(u)},delta=start-u.start;
      const d=edit(t);
      d.clips.push(mark);d.placed.push(mark);result.push({t,mark});
      for(const n of u.notes)d.notes.push(note(n,delta,opt?.project||opt));
      for(const e of u.events)d.events.push(event(e,delta,opt?.project||opt));
    }
    for(const u of units){
      if(u.mark)u.mark.link=ids.get(u);
      else edit(u.t).clips.push({start:u.start,end:u.end,name:u.name,link:ids.get(u)});
    }
    for(const [t,d] of changes){
      t.clips=t.clips.concat(d.clips).sort(byStart);
      if(d.notes.length)t.notes=t.notes.concat(d.notes);
      if(d.events.length)t.events=t.events.concat(d.events).sort(byBeat);
    }
    placedOrder(Array.from(changes,([t,d])=>[t,d.placed]));
    return result;
  }
  function canMirrorVelocity(a,b){
    return a.notes.length===b.notes.length && a.notes.every((n,i)=>
      JSON.stringify(noteData(n,a.start,false,a.relative))===JSON.stringify(noteData(b.notes[i],b.start,false,b.relative)));
  }
  function sync(p,previous=null,{isolate=false}={}){
    const groups=collect(p.tracks),state={project:p,groups:new Map()};
    const baseline=previous?.project===p?previous.groups:null;
    const edits=new Map(),report={state,detached:0,mirrored:0,structural:false};
    let amount=0;
    function remember(id,units,reference=units[0]){
      state.groups.set(id,{...reference.data,marks:new WeakSet(units.map(u=>u.mark))});
    }
    function edit(t){
      if(!edits.has(t))edits.set(t,{remove:new Set(),notes:[],events:[],changedNotes:false,changedEvents:false,placed:new Set()});
      return edits.get(t);
    }
    function detach(u){
      if(u.mark.link){delete u.mark.link;report.detached++;}
    }
    function mirror(source,target){
      const delta=target.start-source.start;
      if(source.data.notes!==target.data.notes){
        if(canMirrorVelocity(source,target)){
          // Preserve scheduled note objects and any active note selections.
          source.notes.forEach((n,i)=>target.notes[i].velocity=n.velocity);
        }else{
          const d=edit(target.t);d.changedNotes=true;d.placed.add(target.mark);report.structural=true;
          for(const n of target.notes)d.remove.add(n);
          const keep=reuse(source,target,target.notes,noteData);
          for(const n of source.notes)d.notes.push(keep(n)||note(n,delta,p));
        }
      }
      if(source.data.events!==target.data.events){
        const d=edit(target.t);d.changedEvents=true;d.placed.add(target.mark);report.structural=true;
        for(const e of target.events)d.remove.add(e);
        const keep=reuse(source,target,target.events,eventData);
        for(const e of source.events)d.events.push(keep(e)||event(e,delta,p));
      }
      report.mirrored++;
    }
    for(const [id,members] of groups){
      const base=baseline?.get(id);
      const good=[];
      for(const u of members){
        if(!valid(id) || u.conflict || base && !same(size(u),base.duration)){detach(u);continue;}
        u.data=signature(u);
        if(!closed(u.events)){detach(u);continue;}
        good.push(u);
      }
      if(good.length<2){good.forEach(detach);continue;}
      if(!base){
        // Imported links are never authority to rewrite divergent material.
        if(good.some(u=>!equal(good[0].data,u.data)))good.forEach(detach);
        else remember(id,good);
        continue;
      }
      const changed=good.filter(u=>!equal(base,u.data));
      if(!changed.length){remember(id,good);continue;}
      const source=changed[0],targets=good.filter(u=>equal(base,u.data));
      const cost=targets.length*(source.notes.length+source.events.length+1);
      let last=0;
      for(const n of source.notes)last=Math.max(last,n.endTime-source.start);
      // A foreign track with a colliding ID is never an edit to an
      // existing linked clip. A newly placed marker can only join a group
      // when its relative contents already match.
      if(isolate || amount+cost>maxCopies || changed.some(u=>!base.marks.has(u.mark) || !equal(source.data,u.data)) ||
          targets.some(u=>u.start+last>limit)){
        // Preserve every user edit if two copies diverge during one commit,
        // or recording reaches a member. Untouched siblings can stay linked.
        changed.forEach(detach);
        if(targets.length>=2)remember(id,targets);
        else targets.forEach(detach);
        continue;
      }
      amount+=cost;
      for(const u of targets)mirror(source,u);
      remember(id,good,source);
    }
    for(const [t,d] of edits){
      if(d.changedNotes)t.notes=t.notes.filter(n=>!d.remove.has(n)).concat(d.notes);
      if(d.changedEvents)t.events=t.events.filter(e=>!d.remove.has(e)).concat(d.events).sort(byBeat);
    }
    placedOrder(Array.from(edits,([t,d])=>[t,d.placed]));
    return report;
  }
  return {valid,plan,create,unlink,prune,isolate,beforeTimeEdit,rekey,sync,note,event,edgeOrder,placedOrder};
})();
if(typeof module!=='undefined')module.exports=ClipLinks;
