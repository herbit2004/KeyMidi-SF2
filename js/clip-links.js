'use strict';

// A link is only a relationship between equal-length, explicitly marked
// windows. Each member owns real notes and MIDI events. The transient state
// records the last common content, never a second editable source of truth.
const ClipLinks=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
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
      if(local){
        // A real release may intentionally follow a program or pedal.
        // Only unranked releases take the default off/control/on order.
        const held=group.some(x=>pedal(x.o)&&x.o.number!==67&&!lift(x.o));
        if(!held)for(const x of group)
          if(x.key==='offOrder'&&x.close&&!rank(x.o.offOrder,x.b))x.order=-1;
        group.sort((a,b)=>a.order-b.order);
      }else group.sort((a,b)=>Number(b.close)-Number(a.close)||a.order-b.order);
      let i=0;
      for(const {o,key,close} of group){
        if(local){
          if(!relative.has(o))relative.set(o,{});
          relative.get(o)[key]=group.length===1?0:++i;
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
      n.choke?tick(n.endTime-base):null,ordinal(n,'onOrder',n.startTime,relative),ordinal(n,'offOrder',keys.wireUp(n),relative),n.midi2,n.stroke,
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
  // Resolve on the current flat score. A session capture describes the last
  // commit, so using it here would miss a newly inserted or retimed packet.
  function gestures(p){
    const lanes=new Set();
    for(const t of p.tracks)if(t.events.some(e=>keys.prefix(e)||e.type==='poly'))lanes.add(E.channelKey(t));
    if(!lanes.size)return;
    const state=keys.capture(p,{lanes:{get:E.channelKey}});
    // Sync runs before Session.refresh. Resolve pressure on the effective
    // pedal tail at this placement, not on the previous track's cached tail.
    if(state?.streams.size&&p.tracks.some(t=>t.notes.some(n=>n.tail)||t.events.some(pedal))){
      const map=E.compile(p,false);
      let end=map.end;
      for(const t of p.tracks)for(const n of t.notes)end=Math.max(end,E.keyUp(n,p));
      for(const stream of state.streams.values())for(const row of stream.rows){
        if(!row.note.choke)row.end=map.lanes.get(row.t).extend(row.note,E.keyUp(row.note,p),end);
      }
    }
    const bound=keys.bindings(p,state)||new Map();
    // The pressure engine includes both sides of a zero at a restrike.
    // Store this single reset on the closing edge, not on both members.
    for(const [e,b] of bound)if(b.rows&&!e.value&&b.rows.some(r=>r.end===e.beat))
      b.rows=b.rows.filter(r=>r.start!==e.beat||r.end===e.beat);
    return {lanes,bound,orphans:state?.pairs?.orphans};
  }
  // The physical half-open window is still authoritative for automation.
  // A one-shot CC or key pressure belongs only to the note(s) that receive
  // it, even from a different MTrk or beyond the marked window. Never
  // modify Clips.row objects handed to us by the arrangement view.
  function attach(data,units){
    if(!data)return;
    const owner=new Map();
    for(const u of units){
      u.events=u.events.filter(e=>!data.bound.has(e)&&!data.orphans?.has(e));
      for(const n of u.notes)owner.set(n,u);
    }
    for(const [e,b] of data.bound){
      if(b.n){
        const u=owner.get(b.n);
        if(u)(u.keys??=[]).push({e,b,notes:[b.n]});
      }else{
        const parts=new Map();
        for(const {note} of b.rows){
          const u=owner.get(note);
          if(!u)continue;
          if(!parts.has(u))parts.set(u,[]);
          parts.get(u).push(note);
        }
        for(const [u,notes] of parts)(u.keys??=[]).push({e,b,notes});
      }
    }
  }
  function keyData(u){
    if(!u.keys?.length)return '';
    const order=new Map(u.notes.map((n,i)=>[n,i]));
    for(const g of u.keys){
      const {e,b}=g;
      // Lead time is local to the placement. A safe early prefix in the
      // original and one immediately before the copied edge are equivalent.
      // Pressure remains timed, and repeated prefixes keep their wire order.
      g.slot=b.n?[order.get(b.n),+b.off,e.number].join('/'):
        'p/'+g.notes.map(n=>order.get(n)).sort((a,b)=>a-b).join('/');
    }
    u.keys.sort((a,b)=>E.compare(a.e,b.e));
    const ordered=u.keys.slice().sort((a,b)=>a.slot<b.slot?-1:a.slot>b.slot?1:0);
    return JSON.stringify(ordered.map(({slot,e,b})=>[slot,e.value,b.n?null:[tick(e.beat-u.start),e.number,e.midi2]]));
  }
  function signature(u){
    // Equal untimed chord ranks follow the physical track order, not pitch.
    u.events.sort(byBeat);
    // Placing a prefix may number an otherwise unranked chord. Compare
    // the *relative* order within the member, excluding its lead packets.
    const at=boundaries([u]),seen=new Set(u.events.map(e=>tick(e.beat)));
    function include(b,stamp){
      const id=tick(b);
      if(stamp||seen.has(id))at.set(id,b);
      else seen.add(id);
    }
    for(const n of u.notes){
      include(n.startTime,n.onOrder);
      include(keys.wireUp(n),n.offOrder);
    }
    u.relative=orderEdges([[u,at]],true);
    u.sequence=u.notes;
    u.notes=u.notes.slice().sort(byNote);
    const notes=JSON.stringify(u.notes.map(n=>noteData(n,u.start,true,u.relative)));
    const events=JSON.stringify(u.events.map(e=>eventData(e,u.start,u.relative)));
    return {duration:size(u),notes,events,keys:keyData(u)};
  }
  const equal=(a,b)=>same(a.duration,b.duration) && a.notes===b.notes && a.events===b.events && a.keys===b.keys;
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
  function plan(rows,source,opt={}){
    let {to,offset=0,count=1}=opt;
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
    let bound;
    const selected=new Set(units);
    for(const [t,targetsHere] of targets){
      const incoming=new Set(targetsHere);
      let last=0,inserted=0;
      for(const c of [...rows.get(t),...targetsHere].sort(byStart)){
        // A release at the exact right edge can form a generated bar by
        // itself. It is not an occupied clip. Final placement still has to
        // prove that the new key cannot intercept another note's prefix.
        if(!incoming.has(c)&&!selected.has(c)&&!c.mark&&!c.notes.length&&c.events.length&&
            c.events.every(e=>keys.prefix(e)||e.type==='poly')){
          bound??=keys.bindings(opt.project||{tracks:opt.allTracks||tracks})||new Map();
          if(c.events.every(e=>bound.has(e)))continue;
        }
        if(c.start<(incoming.has(c)?last:inserted)-eps)throw Error('目标位置已有片段，原内容已保留');
        last=Math.max(last,c.end);
        if(incoming.has(c))inserted=Math.max(inserted,c.end);
      }
    }
    return {units,copies,tracks,start,end,to,until:to+(end-start)*count};
  }
  // Check both directions. A borrowed pressure event must keep its other
  // recipients. A newly copied event must not address an unrelated key.
  function protectedKeys(before,after,removed,added){
    function check(a,b,ignore){
      for(const [e,hit] of a?.bound||[]){
        const next=b?.bound.get(e);
        if(hit.n){
          if(!ignore.has(hit.n)&&(next?.n!==hit.n||next.off!==hit.off))return false;
        }else{
          const keep=new Set(next?.rows?.map(r=>r.note));
          if(hit.rows.some(r=>!ignore.has(r.note)&&!keep.has(r.note)))return false;
        }
      }
      for(const [e,x] of a?.orphans||[])if(b?.orphans?.get(e)?.orphan!==x.orphan)return false;
      return true;
    }
    return check(before,after,removed)&&check(after,before,added);
  }
  // A copied attack can reuse a rank already occupied by the preceding
  // CC88 and release. Reserve old ranks as read-only placeholders for
  // keys.place and keep the new opening on the far side of that seam.
  function reserve(p,changes,pending,openings){
    const lanes=new Map(),ghosts=new Set();
    for(const t of changes.keys())lanes.set(E.channelKey(t),new Map());
    for(const {owner,n,off} of pending){
      const at=off?keys.wireUp(n,p):n.startTime;
      const lane=lanes.get(E.channelKey(owner));
      if(!lane.has(at))lane.set(at,{d:changes.get(owner),end:0});
    }
    for(const {t,start} of openings){
      const lane=lanes.get(E.channelKey(t));
      if(!lane.has(start))lane.set(start,{d:changes.get(t),end:0});
    }
    for(const t of p.tracks){
      const lane=lanes.get(E.channelKey(t)),d=changes.get(t);
      if(!lane?.size)continue;
      function visit(o,key,at,old,end=false){
        const slot=lane.get(at),order=slot&&rank(o[key],at);
        if(!order)return;
        if(end)slot.end=Math.max(slot.end,order);
        if(old){
          const x={beat:at,midiOrder:o[key]};
          ghosts.add(x);slot.d.events.push(x);
        }
      }
      for(const e of t.events)if(!d?.drop.has(e))visit(e,'midiOrder',e.beat,true);
      for(const n of t.notes)if(!d?.drop.has(n)){
        visit(n,'onOrder',n.startTime,true);
        visit(n,'offOrder',keys.wireUp(n,p),true,true);
      }
      for(const n of d?.notes||[]){
        const edge=keys.wireUp(n,p);
        if(edge!==n.startTime)visit(n,'offOrder',edge,false,true);
      }
    }
    for(const {t,start,items} of openings){
      const floor=lanes.get(E.channelKey(t)).get(start).end;
      if(!floor)continue;
      for(const [o,key] of items){
        const n=rank(o[key],start);
        if(n&&floor+n<=0xffffffff)o[key]=[start,floor+n];
      }
    }
    return ghosts;
  }
  // Stage every write off the original arrays, including ordinal insertion.
  // If a same-channel conflict cannot be resolved, preserve *both* parts.
  function projectKeys(p,data,requests){
    const changes=new Map(),incoming=new Set(),removed=new Set(),prior=new Map();
    const pending=[],sent=new Map(),check=[],openings=[];
    function edit(t){
      if(!changes.has(t))changes.set(t,{...t,notes:[],events:[],drop:new Set(),marks:[]});
      return changes.get(t);
    }
    for(const {target} of requests)if(target)for(const n of target.notes)removed.add(n);
    function copy(old,create){
      if(!old)return create();
      const draft={...old};
      if(old.expression)draft.expression={...old.expression,points:old.expression.points.map(x=>({...x}))};
      prior.set(draft,old);
      return draft;
    }
    for(const {u,t,start,end,target} of requests){
      const d=edit(t),delta=start-u.start,slots=new Map();
      const keepN=target&&reuse(u,target,target.notes,noteData),keepE=target&&reuse(u,target,target.events,eventData);
      const sameNotes=target&&target.data.notes===u.data.notes,sameEvents=target&&target.data.events===u.data.events;
      if(target){
        for(const n of target.notes)d.drop.add(n);
        for(const e of target.events)d.drop.add(e);
        for(const g of (target.keys||[]).slice().reverse()){
          if(!g.b.rows?.some(r=>!removed.has(r.note)))edit(g.b.owner).drop.add(g.e);
          if(!slots.has(g.slot))slots.set(g.slot,[]);
          slots.get(g.slot).push(g);
        }
      }
      // Newly inserted prefixes can explicitly number a whole chord.
      // Carry those ties as a unit, or the second key could become first.
      const adding=target&&u.keys?.some(g=>g.b.n&&!slots.has(g.slot));
      const byNote=new Map(),notes=[],events=[],items=[];
      if(!target)openings.push({t,start,items});
      for(const [i,n] of u.notes.entries()){
        const out=copy(sameNotes&&!adding?target.notes[i]:keepN?.(n),()=>note(n,delta,p));
        if(out.startTime===start){
          items.push([out,'onOrder']);
          if(keys.wireUp(out,p)===start)items.push([out,'offOrder']);
        }
        byNote.set(n,out);incoming.add(out);
      }
      for(const n of u.sequence){
        notes.push(byNote.get(n));d.notes.push(byNote.get(n));
      }
      for(const [i,e] of u.events.entries()){
        const out=copy(sameEvents&&!adding?target.events[i]:keepE?.(e),()=>event(e,delta,p));
        events.push(out);d.events.push(out);
        if(out.beat===start)items.push([out,'midiOrder']);
      }
      d.marks.push({start,end});
      check.push({notes,events,start,end,expect:u.data});
      for(const {e,b,slot} of u.keys||[]){
        const old=slots.get(slot)?.pop(),dest=old?edit(old.b.owner):d;
        if(b.n){
          const out=old?copy(old.e):event(e,delta,p);
          out.value=e.value;
          const n=byNote.get(b.n),edge=b.off?keys.wireUp(n,p):n.startTime;
          const force=old?old.e.beat===old.b.edge&&old.b.edge!==edge:
            b.edge!==e.beat&&(e.beat<u.start-eps||e.beat>=u.end-eps);
          if(out.beat===start)items.push([out,'midiOrder']);
          pending.push({t:dest,owner:old?old.b.owner:t,e:out,n,off:b.off,force,anchor:true});
          if(!force)dest.events.push(out);
          continue;
        }
        // One A0 can cover several overlapping voices. Send it once per
        // destination channel and translation, leaving shared originals
        // in their real MTrk as long as another voice still receives them.
        const channel=E.channelKey(t);
        if(!sent.has(e))sent.set(e,new Map());
        const lanes=sent.get(e);
        if(!lanes.has(channel))lanes.set(channel,new Set());
        if(lanes.get(channel).has(tick(delta)))continue;
        lanes.get(channel).add(tick(delta));
        const fixed=old&&tick(old.e.beat-start)===tick(e.beat-u.start);
        if(fixed&&!dest.drop.has(old.e)&&old.e.number===e.number&&old.e.value===e.value&&old.e.midi2===e.midi2)continue;
        const point=fixed?copy(old.e):event(e,delta,p);
        point.number=e.number;point.value=e.value;
        if(e.midi2==null)delete point.midi2;else point.midi2=e.midi2;
        if(point.beat===start)items.push([point,'midiOrder']);
        dest.events.push(point);
      }
    }
    const drafts=Array.from(changes.values());
    placedOrder(drafts.map(d=>[d,d.marks]));
    function preview(){
      return {...p,tracks:p.tracks.map(t=>{
        const d=changes.get(t);
        if(!d)return t;
        // Keep the old in-tick position of an edited, unranked packet.
        // Appending a repeated prefix behind a reset changes its meaning.
        const index=new Map(t.events.map((e,i)=>[e,i]));
        const position=e=>index.get(prior.get(e)||e)??t.events.length;
        return {...t,notes:t.notes.filter(n=>!d.drop.has(n)).concat(d.notes),
          events:t.events.filter(e=>!d.drop.has(e)).concat(d.events)
            .sort((a,b)=>byBeat(a,b)||position(a)-position(b))};
      })};
    }
    const ghosts=reserve(p,changes,pending,openings);
    if(pending.length){
      // Test the full destination, not just the copied stream. If a key
      // on a sibling MTrk intervenes, move the entire repeated prefix
      // sequence together. Only private copies can be renumbered here.
      const draft=preview(),pairs=keys.prefixes(draft.tracks,draft),fix=new Map();
      const bit=(e,off)=>e.number===84?4:off?2:1;
      for(const {n,e,off,force} of pending){
        const hit=pairs.get(e);
        if(force||hit?.n!==n||hit.off!==off)fix.set(n,(fix.get(n)||0)|bit(e,off));
      }
      if(fix.size){
        const move=pending.filter(r=>fix.get(r.n)&bit(r.e,r.off)),drop=new Set(move.map(r=>r.e));
        for(const d of drafts)d.events=d.events.filter(e=>!drop.has(e));
        keys.place({tracks:drafts,ppq:p.ppq,smf:{division:p.smf?.division}},move,false,true);
      }
    }
    if(ghosts.size)for(const d of drafts)d.events=d.events.filter(e=>!ghosts.has(e));
    const staged=preview(),after=gestures(staged);
    if(!protectedKeys(data,after,removed,incoming))return false;
    attach(after,check);
    if(check.some(u=>!equal(u.expect,signature(u))))return false;
    const keep=x=>{
      const old=prior.get(x);
      if(!old||old.onOrder!==x.onOrder||old.offOrder!==x.offOrder||old.midiOrder!==x.midiOrder||
          old.value!==x.value||old.number!==x.number||old.midi2!==x.midi2||
          old.expression?.points.some((e,i)=>e.midiOrder!==x.expression.points[i].midiOrder))return x;
      return old;
    };
    for(const [i,t] of p.tracks.entries())if(changes.has(t)){
      const next=staged.tracks[i];
      t.notes=next.notes.map(keep);t.events=next.events.map(keep);
    }
    return true;
  }
  function create(rows,source,opt){
    // Build and validate all destinations before promoting generated bars
    // or touching the original notes. Ordinary repeat never enters this path.
    const {units,copies,tracks}=plan(rows,source,opt);
    const p=opt?.project||{...opt,tracks:opt?.allTracks||tracks};
    const data=gestures(p);
    const keyed=data&&copies.some(({u,t})=>data.lanes.has(E.channelKey(u.t))||data.lanes.has(E.channelKey(t)));
    if(keyed){
      const byUnit=new Map(units.map(u=>[u,{...u,notes:u.notes.slice(),events:u.events.slice()}]));
      attach(data,byUnit.values());
      const en=typeof I18n!=='undefined'&&I18n.lang==='en';
      if([...byUnit].every(([old,u])=>old.events.length&&!u.notes.length&&!u.events.length))
        throw Error(en?'Select the clip containing the notes that receive these controls.':'请选择接收这些控制的音符所在的片段');
      for(const u of byUnit.values())u.data=signature(u);
      let cost=0;
      const requests=copies.map(c=>{
        const u=byUnit.get(c.u);
        cost+=1+u.notes.length+u.events.length+(u.keys?.length||0);
        return {...c,u};
      });
      if(cost>maxCopies)throw Error('请分批移动或重复片段');
      if(!projectKeys(p,data,requests))throw Error(en?
        'Key controls would change at the destination. Existing events were kept.':'目标位置无法保留琴键控制的归属，原内容已保留');
    }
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
      if(keyed)continue;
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
    if(!keyed)placedOrder(Array.from(changes,([t,d])=>[t,d.placed]));
    return result;
  }
  function canMirrorVelocity(a,b){
    return a.notes.length===b.notes.length && a.notes.every((n,i)=>
      JSON.stringify(noteData(n,a.start,false,a.relative))===JSON.stringify(noteData(b.notes[i],b.start,false,b.relative)));
  }
  function sync(p,previous=null,{isolate=false}={}){
    const groups=collect(p.tracks),state={project:p,groups:new Map()};
    const data=groups.size?gestures(p):null;
    const pending=[];
    if(data)attach(data,Array.from(groups.values()).flat());
    const baseline=previous?.project===p?previous.groups:null;
    // Reassigning/removing a channel or importing another part can change
    // who receives a packet without an edit to any member. A routing change
    // must never turn into a deletion of another copy's control messages.
    const rerouted=new Set();
    if(groups.size){
      state.routes=new Map(p.tracks.map(t=>[t,E.channelKey(t)]));
      if(baseline&&previous.routes){
        for(const [t,id] of previous.routes)if(state.routes.get(t)!==id)rerouted.add(id);
        for(const [t,id] of state.routes)if(previous.routes.get(t)!==id)rerouted.add(id);
      }
    }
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
    function separate(id,changed,targets){
      changed.forEach(detach);
      if(targets.length>=2)remember(id,targets);
      else targets.forEach(detach);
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
          for(const n of source.sequence)d.notes.push(keep(n)||note(n,delta,p));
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
      const cost=targets.length*(source.notes.length+source.events.length+(source.keys?.length||0)+1);
      let last=0;
      for(const n of source.notes)last=Math.max(last,n.endTime-source.start);
      // A foreign track with a colliding ID is never an edit to an
      // existing linked clip. A newly placed marker can only join a group
      // when its relative contents already match.
      if(isolate || amount+cost>maxCopies ||
          source.data.keys!==base.keys&&changed.some(u=>rerouted.has(E.channelKey(u.t))) ||
          changed.some(u=>!base.marks.has(u.mark) || !equal(source.data,u.data)) ||
          targets.some(u=>u.start+last>limit)){
        // Preserve every user edit if two copies diverge during one commit,
        // or recording reaches a member. Untouched siblings can stay linked.
        separate(id,changed,targets);
        continue;
      }
      amount+=cost;
      if(data&&targets.length&&good.some(u=>data.lanes.has(E.channelKey(u.t)))&&
          (source.data.keys!==base.keys||source.data.events!==base.events||!canMirrorVelocity(source,targets[0]))){
        const requests=targets.map(target=>({u:source,t:target.t,start:target.start,end:target.end,target}));
        pending.push({id,changed,targets,requests,good,source});
      }else{
        for(const u of targets)mirror(source,u);
        remember(id,good,source);
      }
    }
    // A box edit can affect many groups. Resolve the successful path once,
    // including pressure shared by multiple selected members. A collision
    // only disconnects the group that could not be projected safely.
    if(pending.length){
      const ok=projectKeys(p,data,pending.flatMap(x=>x.requests));
      for(const {id,changed,targets,requests,good,source} of pending){
        if(!ok&&(pending.length===1||!projectKeys(p,gestures(p),requests))){
          separate(id,changed,targets);continue;
        }
        report.structural=true;report.mirrored+=targets.length;
        remember(id,good,source);
      }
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
