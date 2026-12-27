'use strict';

// Clip boundaries remain lightweight annotations on the original MIDI arrays.
// A generated bar is only a view until it is edited. No sidecar note store.
const Clips=(()=>{
  const local=typeof module!=='undefined',links=local?require('./clip-links'):ClipLinks;
  const E=local?require('./events'):MidiEvents,X=local?require('./expression'):MPE;
  const keys=local?require('./key-pressure'):KeyPressure;
  const eps=1e-8, min=1/480, limit=1e7;
  const duration=u=>u.end-u.start;
  const inside=(u,b)=>b>=u.start-eps && b<u.end-eps;
  const pedal=e=>e.type==='cc' && (e.number===64 || e.number===66 || e.number===67);
  const isLift=e=>pedal(e) && e.value<64;
  const release=(e,beat)=>({beat,type:'cc',number:e.number,value:0});
  const intersects=(a,b)=>a.start<b.end-eps && b.start<a.end-eps;
  function check(u){
    if(!Number.isFinite(u.start) || u.start<0 || !Number.isFinite(u.end) || u.end<u.start+min || u.end>limit)
      throw Error('片段范围无效');
  }
  function unit(t,mark){
    return {t,mark,start:mark.start,end:mark.end,name:mark.name,notes:[],events:[]};
  }
  function row(t,clock){
    const fixed=t.clips.map(m=>unit(t,m)).sort((a,b)=>a.start-b.start);
    // Legacy named windows may overlap. Leave the data intact and route
    // ambiguous edits through the existing marker dialog.
    let prev;
    for(const c of fixed){
      if(prev && intersects(prev,c))c.conflict=prev.conflict=true;
      if(!prev || c.end>prev.end)prev=c;
    }
    const generated=new Map(),releases=new Map();
    for(const c of fixed)releases.set(c.end,c);
    function locate(b){
      let lo=0,hi=fixed.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(fixed[mid].start<=b+eps)lo=mid+1;else hi=mid;}
      const left=fixed[lo-1],right=fixed[lo];
      if(left && inside(left,b))return left;
      const bar=clock.locate(b);
      const start=Math.max(left?.end||0,bar.start);
      const end=Math.min(clock.meter(b).until,bar.start+clock.meter(b).bar,right?.start??limit,limit);
      let c=generated.get(start);
      if(!c){
        c={t,start,end,name:'小节 '+bar.bar,notes:[],events:[]};
        if(end<start+min)c.conflict=true;
        generated.set(start,c);releases.set(end,c);
      }
      return c;
    }
    for(const n of t.notes)locate(n.startTime).notes.push(n);
    for(const e of t.events){
      const original=isLift(e) && releases.get(e.beat);
      (original || locate(e.beat)).events.push(e);
    }
    return [...fixed,...generated.values()].sort((a,b)=>a.start-b.start);
  }
  function bounds(units){
    let start=Infinity,end=0;
    for(const c of units){start=Math.min(start,c.start);end=Math.max(end,c.end);}
    return {start,end};
  }
  // Bind one-shot controls to the note, not to whichever bar or MTrk
  // happens to contain the packet. A separately selected controller-only
  // region is still editable on its own. Do not mutate the row projection.
  function gestures(units,p,session){
    if(!p||!units.some(u=>u.notes.length))return;
    const bound=session?keys.bindings(p,session.pressureState):keys.bindings(p);
    if(!bound?.size)return;
    const owner=new Map(),extra=new Map(),forget=new Map(),retained=new Set();
    for(const u of units)for(const n of u.notes)owner.set(n,u);
    for(const [e,b] of bound){
      const targets=b.rows?new Set(b.rows.map(x=>owner.get(x.note))):new Set([owner.get(b.n)]);
      const shared=targets.delete(undefined);
      if(!targets.size)continue;
      if(!shared){
        if(!forget.has(b.owner))forget.set(b.owner,new Set());
        forget.get(b.owner).add(e);
      }else retained.add(e);
      for(const u of targets){
        if(!extra.has(u))extra.set(u,[]);
        extra.get(u).push(e);
      }
    }
    const events=u=>u.events.filter(e=>!bound.has(e)).concat(extra.get(u)||[]).sort(E.compare);
    return {bound,events,forget,retained};
  }
  function snapshot(units,session){
    const data=gestures(units,session?.p,session);
    return units.map(c=>{
      const out={...c,mark:null,events:[],notes:c.notes.map(n=>links.note(n,0))};
      const byNote=data&&new Map(c.notes.map((n,i)=>[n,out.notes[i]])),pending=[];
      for(const e of data?data.events(c):c.events){
        const b=data?.bound.get(e);
        if(b?.n&&!inside(c,e.beat))pending.push({e,t:out,n:byNote.get(b.n),off:b.off,anchor:true});
        else out.events.push(links.event(e,0));
      }
      if(pending.length)keys.place({tracks:[out]},pending);
      return out;
    });
  }
  // A down in one bar may be released in the next. Keep that gesture
  // intact across adjacent selected bars; otherwise release at the cut.
  function pedalState(held,e){
    if(e.type==='cc' && e.number===121)held.clear();
    else if(pedal(e)){
      if(isLift(e))held.delete(e.number);
      else held.set(e.number,e);
    }
  }
  function endingLifts(units){
    const tracks=new Map(),lifts=new Map();
    for(const u of units){
      if(!tracks.has(u.t))tracks.set(u.t,[]);
      tracks.get(u.t).push(u);
    }
    for(const clips of tracks.values()){
      const held=new Map();
      clips.sort((a,b)=>a.start-b.start);
      for(const [i,u] of clips.entries()){
        for(const e of u.events)pedalState(held,e);
        if(Math.abs((clips[i+1]?.start??Infinity)-u.end)<=eps)continue;
        if(held.size)lifts.set(u,Array.from(held.values(),e=>release(e,u.end)));
        held.clear();
      }
    }
    return lifts;
  }
  function closeSource(t,d){
    // Cutting just the release must not strand its original attack.
    const removed=new Map(),held=new Map();
    for(const u of d.drop)for(const e of u.events)if(isLift(e)||e.type==='cc' && e.number===121)removed.set(e,u.start);
    if(!removed.size)return;
    for(const e of t.events){
      if(!d.remove.has(e)){pedalState(held,e);continue;}
      if(!removed.has(e))continue;
      for(const [k,press] of held){
        if(e.number!==121 && e.number!==k)continue;
        d.events.push(release(press,removed.get(e)));
        held.delete(k);
      }
    }
  }
  // A controller snapshot alone cannot represent ordered gestures. For
  // instance, the same CC6 may program both pitch range and coarse tuning.
  const commands=new Set([0,32,6,38,64,66,96,97,98,99,100,101,121]);
  function crop(u,start,end,ppq=480,data,pending){
    const kept=data&&new Map();
    const notes=[],events=[],edge=[],latest=new Map(),held=new Map();
    for(const n of u.notes){
      if(n.endTime<=start+eps || n.startTime>=end-eps)continue;
      const first=Math.max(n.startTime,start),last=Math.min(n.endTime,end);
      const moved=links.note(n,0);
      moved.startTime=first;moved.endTime=last;
      const up=E.keyUp(n),lift=Math.min(last,up>first?up:first+1/ppq);
      if(lift<last-eps)moved.tail=last-lift;else delete moved.tail;
      if(lift!==up){delete moved.offOrder;delete moved.zeroOn;}
      if(last<n.endTime-eps || up<=first)moved.choke=true;
      X.remapNote(n,moved,b=>b,first,last===n.endTime?Infinity:last);
      if(first===start)edge.push({beat:n.startTime,rank:E.orderAt(n.onOrder,n.startTime)||Infinity,n:moved});
      notes.push(moved);
      kept?.set(n,moved);
    }
    for(const e of data?data.events(u):u.events){
      const b=data?.bound.get(e);
      if(b?.n){
        const n=kept.get(b.n);
        if(!n||b.off&&(b.edge<=start||b.edge>end)||!b.off&&b.edge<start&&e.number===84)continue;
        if(e.beat<start||e.beat===end||b.owner!==u.t){
          pending.push({e,t:b.owner,n,off:b.off,anchor:true});
          continue;
        }
      }else if(b?.rows&&(data.retained.has(e)||!b.rows.some(x=>kept.has(x.note))))continue;
      if(e.beat<start-eps){
        // Channel mode releases belong to the removed material. Replaying
        // them could silence a different part using the same channel.
        if(e.type==='cc'&&E.isModeRelease(e.number))continue;
        const item={beat:e.beat,rank:E.orderAt(e.midiOrder,e.beat),e};
        if(e.type==='program'||e.type==='cc'&&commands.has(e.number))edge.push(item);
        else latest.set(e.type+':'+(e.number??''),item);
      }else if(Math.abs(e.beat-start)<eps)edge.push({beat:start,rank:E.orderAt(e.midiOrder,e.beat),e});
      else if(e.beat<end-eps || ((isLift(e)||b?.rows) && Math.abs(e.beat-end)<eps))events.push(b?{...e}:e);
    }
    // Interleave resumed attacks with their original PCs and CC66 presses.
    // A genuine attack at the cut keeps its place among same-tick events.
    for(const item of latest.values())edge.push(item);
    let rank=0;
    const all=[];
    for(const {n,e} of edge.sort((a,b)=>a.beat-b.beat||a.rank-b.rank)){
      if(n)n.onOrder=[start,++rank];
      else all.push({...e,beat:start,midiOrder:[start,++rank]});
    }
    for(const e of events)all.push(e);
    for(const e of all)pedalState(held,e);
    for(const e of held.values())all.push(release(e,end));
    return {notes,events:all};
  }
  function apply(rows,units,op,opt={}){
    if(op==='link')return links.create(rows,units,opt);
    if(op==='unlink')return links.unlink(opt.allTracks||[...rows.keys()],units);
    const {delta=0,offset=0,count=1}=opt;
    const selected=new Set(units);
    if(!selected.size && op!=='new')throw Error('请先选择片段');
    for(const u of selected)if(u.conflict)throw Error('片段标记有重叠或太短，请先在「段落与片段」调整');
    const targets=[...rows.keys()],drafts=new Map(),result=[];
    const range=bounds(selected);
    function edit(t){
      if(!rows.has(t))throw Error('目标音轨超出范围');
      if(!drafts.has(t))drafts.set(t,{drop:new Set(),notes:[],events:[],add:[],remove:new Set()});
      return drafts.get(t);
    }
    const lifts=['move','copy','paste','repeat'].includes(op)?endingLifts(selected):new Map();
    const copied=['copy','paste','repeat'].includes(op);
    const preserve=['split','join','rename'].includes(op);
    const project=opt.project||{tracks:opt.allTracks||targets};
    const data=!preserve&&op!=='paste'&&gestures(units,project,opt.session);
    // Clipboard rows are detached from their original tracks. Re-read
    // only their own edges, once, before merging into an occupied lane.
    const pasted=op==='paste'&&keys.prefixes(units);
    const pending=[],packets=[],routed=new Map(),sent=new Map();
    function moved(u,destination,events,by){
      const notes=u.notes.map(n=>links.note(n,by,opt.project||opt));
      if(!data&&!pasted?.size)return {notes,events:events.map(e=>links.event(e,by,opt.project||opt))};
      const byNote=new Map(u.notes.map((n,i)=>[n,notes[i]])),points=[];
      const channel=E.channelKey(destination);
      for(const e of events){
        const b=(data?.bound||pasted).get(e);
        const t=b&&op==='move'&&b.owner!==u.t&&E.channelKey(b.owner)===channel?b.owner:destination;
        if(b?.n&&!inside(u,e.beat)){
          packets.push({e,t,n:byNote.get(b.n),off:b.off,force:true});
          continue;
        }
        if(b?.rows){
          if(data.retained.has(e)&&by===0&&E.channelKey(b.owner)===channel)continue;
          if(!sent.has(e))sent.set(e,new Map());
          const channels=sent.get(e);
          if(!channels.has(channel))channels.set(channel,new Set());
          if(channels.get(channel).has(by))continue;
          channels.get(channel).add(by);
        }
        const point=links.event(e,by,opt.project||opt);
        if(b?.n)packets.push({e:point,t,n:byNote.get(b.n),off:b.off});
        if(t===destination)points.push(point);
        else{
          if(!routed.has(t))routed.set(t,[]);
          routed.get(t).push(point);
        }
      }
      return {notes,events:points};
    }
    const indices=new Map(targets.map((t,i)=>[t,i]));
    const memberships=new Map();
    let amount=0;
    function put(t,start,end,name,content,link){
      const c={start,end,name:String(name||'片段').slice(0,56)};
      check(c);
      if(link)c.link=link;
      const d=edit(t);
      d.add.push(c);result.push({t,mark:c});
      if(!content)return;
      for(const n of content.notes){
        if(n.startTime<0 || n.endTime>limit || !(n.endTime>n.startTime))throw Error('音符超出工程范围');
        d.notes.push(n);
      }
      for(const e of content.events)d.events.push(e);
    }
    if(op==='new'){
      put(opt.t,opt.start,opt.end,opt.name);
    }else{
      if(!['move','copy','paste','repeat','delete','trim','split','join','rename'].includes(op))throw Error('未知的片段操作');
      if(!Number.isInteger(count) || count<1 || count>64)throw Error('重复次数须在 1 到 64 之间');
      if(['trim','rename'].includes(op) && selected.size!==1)throw Error('请只选一个片段');
      if(op==='join' && (selected.size<2 || new Set(units.map(c=>c.t)).size>1))throw Error('请在同一轨按 Shift 选择多个片段');
      for(const u of selected){
        const d=op==='paste'?null:edit(u.t);
        if(d && !memberships.has(u.t))memberships.set(u.t,new Set(rows.get(u.t)));
        if(d && !memberships.get(u.t).has(u))throw Error('片段已发生变化，请重新选择');
        if(!copied){
          d.drop.add(u);
          if(!preserve){
            for(const n of u.notes)d.remove.add(n);
            for(const e of u.events)if(!data?.bound.has(e))d.remove.add(e);
          }
        }
        if(op==='join' || op==='delete')continue;
        if(op==='split'){
          put(u.t,u.start,opt.at,u.name);
          put(u.t,opt.at,u.end,u.name+' · 2');
        }else if(op==='rename'){
          put(u.t,u.start,u.end,opt.name,null,u.mark?.link);
        }else if(op==='trim'){
          const {start,end}=opt;
          check(opt);
          if(start<u.start-eps || end>u.end+eps)throw Error('裁剪手柄只能向内拖动');
          put(u.t,start,end,u.name,crop(u,start,end,opt.ppq,data,pending));
        }else{
          const destination=targets[indices.get(u.t)+offset];
          const copies=op==='repeat'?count:1;
          const source=data?data.events(u):u.events;
          amount+=(u.notes.length+source.length+1)*copies;
          if(amount>250000)throw Error('请分批移动或重复片段');
          for(let i=0;i<copies;i++){
            const shift=op==='repeat'?duration(range)*(i+1):delta;
            const first=u.start+shift;
            const at=first<0 && first>-eps?0:first;
            const by=at-u.start;
            const link=op==='move' && u.mark?.link;
            const events=link?source:source.concat(lifts.get(u)||[]);
            put(destination,at,u.end+by,u.name,moved(u,destination,events,by),link);
          }
        }
      }
      if(op==='join')put(units[0].t,range.start,range.end,units.find(c=>c.start===range.start).name);
    }
    // Validate every destination before replacing any track arrays.
    const changes=[];
    for(const [t,d] of drafts){
      if((op==='move'||op==='delete') && d.drop.size)closeSource(t,d);
      const kept=rows.get(t).filter(c=>!d.drop.has(c)),added=new Set(d.add);
      let far=0,inserted=0;
      for(const c of kept.concat(d.add).sort((a,b)=>a.start-b.start)){
        if(c.start<(added.has(c)?far:inserted)-eps)throw Error('目标位置已有片段，原内容已保留');
        far=Math.max(far,c.end);
        if(added.has(c))inserted=Math.max(inserted,c.end);
      }
      const clips=kept.filter(u=>u.mark).map(u=>u.mark).concat(d.add).sort((a,b)=>a.start-b.start);
      const notes=t.notes.filter(n=>!d.remove.has(n)).concat(d.notes);
      const events=t.events.filter(e=>!d.remove.has(e)).concat(d.events);
      if(d.events.length)events.sort((a,b)=>E.compare(a,b)||Number(isLift(b))-Number(isLift(a)));
      changes.push({t,notes,events,clips,added});
    }
    for(const {t,notes,events,clips} of changes)Object.assign(t,{notes,events,clips});
    if(data&&!copied)for(const [t,drop] of data.forget)t.events=t.events.filter(e=>!drop.has(e));
    for(const [t,points] of routed)t.events=t.events.concat(points).sort(E.compare);
    if(!preserve)links.placedOrder(changes.map(({t,added})=>[t,added]));
    if(pending.length)keys.place(project,pending);
    keys.reattach(project,packets);
    if(!copied && units.some(u=>u.mark?.link))links.prune(opt.allTracks||targets);
    return result;
  }
  return {row,inside,apply,bounds,snapshot,duration};
})();
if(typeof module!=='undefined')module.exports=Clips;
