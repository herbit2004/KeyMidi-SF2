'use strict';

// Clip boundaries remain lightweight annotations on the original MIDI arrays.
// A generated bar is only a view until it is edited. No sidecar note store.
const Clips=(()=>{
  const links=typeof module!=='undefined'?require('./clip-links'):ClipLinks;
  const eps=1e-8, min=1/480, limit=1e7;
  const duration=u=>u.end-u.start;
  const inside=(u,b)=>b>=u.start-eps && b<u.end-eps;
  const pedal=e=>e.type==='cc' && (e.number===64 || e.number===66 || e.number===67);
  const isLift=e=>pedal(e) && e.value<64;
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
  function snapshot(units){
    return units.map(c=>({...c,mark:null,events:c.events.map(e=>({...e})),notes:c.notes.map(n=>({...n}))}));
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
        if(held.size)lifts.set(u,Array.from(held.values(),e=>({...e,value:0,beat:u.end})));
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
        d.events.push({...press,value:0,beat:removed.get(e)});
        held.delete(k);
      }
    }
  }
  function crop(u,start,end){
    const notes=[];
    for(const n of u.notes){
      if(n.endTime<=start+eps || n.startTime>=end-eps)continue;
      const first=Math.max(n.startTime,start),last=Math.min(n.endTime,end);
      const moved={...n,startTime:first,endTime:last};
      const release=n.endTime-(n.tail||0);
      if(n.tail){
        if(release<last && release>first)moved.tail=last-release;
        else delete moved.tail;
      }
      if(last<n.endTime-eps || release<=first)moved.choke=true;
      notes.push(moved);
    }
    const events=[],carry=new Map(),held=new Map();
    for(const e of u.events){
      if(e.beat<start-eps){
        const key=e.type+':'+(e.number??e.note??'');
        carry.delete(key);carry.set(key,e);
      }else if(e.beat<end-eps || (isLift(e) && Math.abs(e.beat-end)<eps))events.push(e);
    }
    // Carry an existing curve value across the new left edge. Closing an
    // abbreviated pedal avoids sustaining the following clip by accident.
    const all=[...[...carry.values()].map(e=>({...e,beat:start})),...events];
    for(const e of all)pedalState(held,e);
    for(const e of held.values())all.push({...e,beat:end,value:0});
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
            for(const e of u.events)d.remove.add(e);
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
          put(u.t,start,end,u.name,crop(u,start,end));
        }else{
          const destination=targets[indices.get(u.t)+offset];
          const copies=op==='repeat'?count:1;
          amount+=(u.notes.length+u.events.length+1)*copies;
          if(amount>250000)throw Error('请分批移动或重复片段');
          for(let i=0;i<copies;i++){
            const shift=op==='repeat'?duration(range)*(i+1):delta;
            const first=u.start+shift;
            const at=first<0 && first>-eps?0:first;
            const by=at-u.start;
            const link=op==='move' && u.mark?.link;
            put(destination,at,u.end+by,u.name,link?{
              notes:u.notes.map(n=>links.note(n,by)),events:u.events.map(e=>links.event(e,by))
            }:{
              notes:u.notes.map(n=>({...n,startTime:Math.max(at,n.startTime+by),endTime:n.endTime+by})),
              events:u.events.concat(lifts.get(u)||[]).map(e=>({...e,beat:Math.max(at,e.beat+by)}))
            },link);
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
      if(d.events.length)events.sort((a,b)=>a.beat-b.beat || Number(isLift(b))-Number(isLift(a)));
      changes.push({t,notes,events,clips});
    }
    for(const {t,notes,events,clips} of changes)Object.assign(t,{notes,events,clips});
    if(!copied && units.some(u=>u.mark?.link))links.prune(opt.allTracks||targets);
    return result;
  }
  return {row,inside,apply,bounds,snapshot,duration};
})();
if(typeof module!=='undefined')module.exports=Clips;
