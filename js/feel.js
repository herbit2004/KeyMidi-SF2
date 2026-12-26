'use strict';

// Groove templates retain statistics only. A melodic pitch or a source
// sequence is never needed to transfer the timing of an instrumental part.
const Feel=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const divisions=[1,2,3,4,6,8,12,16];
  const drums=t=>t.channel===9 || t.patch.startsWith('128:');
  const part=(t,n)=>drums(t)?'d'+n.midiNote:'notes';
  const valid=(v,lo,hi)=>Number.isFinite(v) && v>=lo && v<=hi;
  const median=values=>{
    if(!values.length)return 0;
    const a=values.slice().sort((a,b)=>a-b),m=a.length>>1;
    return a.length%2?a[m]:(a[m-1]+a[m])/2;
  };
  const mod=(n,m)=>(n%m+m)%m;
  function index(rows,division,cycle,origin){
    const parts=new Map();
    function add(key,entry){
      let values=parts.get(key);
      if(!values)parts.set(key,values=[]);
      values.push(entry);
    }
    for(const {t,n} of rows){
      if(n.muted || !n.velocity)continue;
      const exact=(n.startTime-origin)*division;
      // At exactly 75% swing the offbeat is halfway to the next grid line.
      // Resolve that tie to the earlier odd step.
      const step=Math.floor(exact+.5-1e-8),slot=mod(step,cycle);
      const item={n,slot,odd:mod(step,2),residual:exact-step,gate:(E.keyUp(n)-n.startTime)*division};
      add('all',item);add(part(t,n),item);
    }
    return parts;
  }
  function swingOf(items){
    const odd=[],even=[];
    for(const r of items)(r.odd?odd:even).push(r.residual);
    // A constant, laid-back attack on both halves is not swing. If no
    // offbeat was played, do not infer one from downbeats alone.
    return odd.length?clamp(median(odd)-median(even),-.5,.5):0;
  }
  function extract(rows,{name='Groove',division=4,cycle=16,origin=0}={}){
    if(!divisions.includes(division) || !Number.isInteger(cycle) || !valid(cycle,1,4096) ||
      !valid(origin,0,1e7))throw Error('grid');
    const source=index(rows,division,cycle,origin),parts=[];
    if(!source.size)throw Error('empty');
    for(const [key,items] of source){
      const swing=swingOf(items),bins=new Map();
      for(const r of items){
        if(!bins.has(r.slot))bins.set(r.slot,[]);
        bins.get(r.slot).push(r);
      }
      const steps=Array.from(bins,([slot,bucket])=>({
        slot,count:bucket.length,
        velocity:median(bucket.map(r=>r.n.velocity)),
        gate:median(bucket.map(r=>r.gate)),
        offset:median(bucket.map(r=>r.residual-r.odd*swing))
      })).sort((a,b)=>a.slot-b.slot);
      parts.push({key,swing,steps});
    }
    return {type:'KeyMidi.Groove',version:1,name:String(name).slice(0,64),division,cycle,parts};
  }
  function parse(raw){
    const fail=()=>{throw Error('template');};
    if(raw?.type!=='KeyMidi.Groove' || raw.version!==1 || typeof raw.name!=='string' ||
       !divisions.includes(raw.division) || !Number.isInteger(raw.cycle) || !valid(raw.cycle,1,4096) ||
       !Array.isArray(raw.parts) || raw.parts.length>130)fail();
    const keys=new Set();
    const parts=raw.parts.map(row=>{
      const {key,swing,steps}=row||{};
      if(typeof key!=='string' || !(key==='all' || key==='notes' || /^d(0|[1-9]\d{0,2})$/.test(key) && +key.slice(1)<128) ||
        keys.has(key) || !valid(swing,-.5,.5) || !Array.isArray(steps) || !steps.length || steps.length>raw.cycle)fail();
      keys.add(key);
      const slots=new Set();
      return {key,swing,steps:steps.map(step=>{
        const {slot,count,velocity,gate,offset}=step||{};
        if(!Number.isInteger(slot) || !valid(slot,0,raw.cycle-1) || slots.has(slot) ||
          !Number.isInteger(count) || !valid(count,1,1e8) || !valid(velocity,0,127) ||
          !valid(gate,0,1.6e8) || !valid(offset,-1.001,1.001))fail();
        slots.add(slot);return {slot,count,velocity,gate,offset};
      }).sort((a,b)=>a.slot-b.slot)};
    });
    if(!keys.has('all'))fail();
    return {type:raw.type,version:1,name:raw.name.slice(0,64),division:raw.division,cycle:raw.cycle,parts};
  }
  function apply(rows,template,options={},ppq=480){
    const {division,cycle}=template;
    const {origin=0,separate=true,only='all'}=options;
    const amount=clamp(options.amount??100,0,100)/100;
    const mix=name=>amount*clamp(options[name]??100,0,100)/100;
    const byPart=index(rows,division,cycle,origin);
    const target=new Map(),current=new Map();
    for(const p of template.parts)target.set(p.key,{swing:p.swing,slots:new Map(p.steps.map(r=>[r.slot,r]))});
    const hasDrums=template.parts.some(p=>p.key[0]==='d');
    for(const [key,items] of byPart)current.set(key,swingOf(items));
    const where=new Map((byPart.get('all')||[]).map(r=>[r.n,r]));
    const timing=mix('timing'),swing=mix('swing'),velocity=mix('velocity'),length=mix('length');
    let matched=0,changed=0;
    const next=rows.map(({t,n})=>{
      const out={t,n:{...n}},w=where.get(n),id=part(t,n);
      if(!w || only!=='all' && id!==only)return out;
      const key=separate && hasDrums && drums(t)?id:
        separate && id==='notes' && target.has(id)?id:'all';
      const src=target.get(key);
      if(!src)return out; // No hi-hat in the template means no hi-hat edits.
      const step=src.slots.get(w.slot),own=current.get(key);
      const residue=w.residual-w.odd*own;
      const shift=(step?timing*(step.offset-residue):0)+swing*w.odd*(src.swing-own);
      if(step)matched++;
      const onset=Math.abs(shift)<1e-10?n.startTime:Math.max(0,n.startTime+shift/division);
      const up=E.keyUp(n),held=up-n.startTime;
      const duration=step && length?Math.max(1/ppq,held+(step.gate/division-held)*length):held;
      if(onset+duration>1e7 || !Number.isFinite(onset+duration))throw Error('position');
      if(step && velocity)out.n.velocity=clamp(Math.round(n.velocity+(step.velocity-n.velocity)*velocity),1,127);
      if(Math.abs(onset-n.startTime)>1e-9 || Math.abs(duration-held)>1e-9){
        out.n.startTime=onset;out.n.endTime=onset+duration;
        // Preserve key release separately. Session.refresh re-evaluates
        // pedal tails at the new position after the atomic edit.
        delete out.n.tail;delete out.n.choke;
      }
      if(n.velocity!==out.n.velocity || n.startTime!==out.n.startTime || n.endTime!==out.n.endTime)changed++;
      return out;
    });
    return {rows:next,matched,changed};
  }
  function commit(session,source,rows){
    const saved=[];
    for(let i=0;i<source.length;i++){
      const {n,t}=source[i],after=rows[i].n;
      if(session.linkExpression)saved.push([n,{...n},t]);
      for(const field of ['tail','choke'])if(!(field in after))delete n[field];
      Object.assign(n,after);
    }
    if(saved.length)session.followExpression?.(saved);
    session.selected=new Set(source.map(r=>r.n));session.commit();
  }
  return {part,drums,divisions,extract,parse,apply,commit};
})();

// Tempo tools work in quarter-note beats, even in compound meters. A warp
// redistributes absolute time between anchors. It does not move any score
// events, change a meter, or rewrite the conductor outside the selection.
const PhraseTempo=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const eps=1e-8;
  function checkBpm(bpm){
    if(!Number.isFinite(bpm) || bpm<3.58 || bpm>6000)throw Error('tempo');
    return bpm;
  }
  function range(p,start,end){
    const tick=b=>Math.round(b*p.ppq)/p.ppq;
    start=tick(start);end=tick(end);
    if(!(start>=0 && end>start && end<=1e7))throw Error('range');
    return {start,end};
  }
  const original=p=>({bpm:p.bpm,tempos:p.tempos.slice()});
  function replace(p,from,to,points){
    const {start,end}=range(p,from,to),map=E.clock(p);
    let bpm=p.bpm;
    const data=new Map();
    for(const e of p.tempos)if(e.beat<start-eps || e.beat>=end-eps)data.set(e.beat,e);
    for(const e of points){
      if(!(e.beat>=start-eps && e.beat<end-eps))continue;
      const value=checkBpm(e.bpm);
      if(e.beat===0)bpm=value;else data.set(e.beat,{beat:e.beat,bpm:value});
    }
    // A temporary ramp or scale must not leak into the next phrase.
    const restore=map.tempo(end).bpm;
    if(!data.has(end) && points.length && Math.abs(points.at(-1).bpm-restore)>eps)
      data.set(end,{beat:end,bpm:restore});
    return {bpm,tempos:[...data.values()].sort(E.compare)};
  }
  function scale(p,a,b,factor){
    const {start,end}=range(p,a,b),map=E.clock(p);
    if(factor===1)return original(p);
    const points=[{beat:start,bpm:map.tempo(start).bpm*factor}];
    for(const e of p.tempos)if(e.beat>start && e.beat<end)points.push({beat:e.beat,bpm:e.bpm*factor});
    return replace(p,start,end,points);
  }
  function anchors(p,a,b){
    const {start,end}=range(p,a,b),map=E.clock(p),base=map.seconds(start);
    const list=[{beat:start,sec:0}];
    let beat=start;
    while(beat<end-eps){
      const meter=map.meter(beat);
      const next=Math.min(end,meter.until,map.locate(beat).start+meter.bar);
      if(next<=beat+eps || list.length>2048)throw Error('bars');
      list.push({beat:next,sec:map.seconds(next)-base});beat=next;
    }
    return list;
  }
  function warp(p,marks){
    if(!Array.isArray(marks)||marks.length<2)throw Error('bars');
    const map=E.clock(p),start=marks[0].beat,end=marks.at(-1).beat;
    const parts=[];
    for(let i=1;i<marks.length;i++){
      const a=marks[i-1],b=marks[i],before=map.seconds(b.beat)-map.seconds(a.beat),after=b.sec-a.sec;
      if(!(before>0 && after>0 && Number.isFinite(after)))throw Error('order');
      const factor=Math.abs(before-after)<eps?1:before/after;
      parts.push({beat:a.beat,factor});
    }
    if(parts.every(p=>p.factor===1))return original(p);
    const beats=new Set(parts.map(p=>p.beat));
    for(const e of p.tempos)if(e.beat>=start && e.beat<end)beats.add(e.beat);
    const points=[];
    for(const beat of [...beats].sort((a,b)=>a-b)){
      const {factor}=parts[E.upper(parts,beat)-1];
      const bpm=map.tempo(beat).bpm*factor;
      if(!points.length || Math.abs(points.at(-1).bpm-bpm)>eps || map.tempo(beat).beat===beat)
        points.push({beat,bpm});
    }
    return replace(p,start,end,points);
  }
  function ramp(p,a,b,from,to,smooth=true){
    const {start,end}=range(p,a,b),map=E.clock(p);
    if(from===to)return scale(p,start,end,from);
    const first=Math.round(start*p.ppq),last=Math.round(end*p.ppq)-1;
    const count=Math.min(last-first,4096,Math.ceil((end-start)*16)),beats=new Set([start]);
    for(let i=1;i<=count;i++)beats.add((first+Math.round(i*(last-first)/count))/p.ppq);
    for(const e of p.tempos)if(e.beat>start && e.beat<end)beats.add(e.beat);
    const points=[...beats].sort((a,b)=>a-b).map(beat=>{
      const phase=last===first?1:Math.min(1,(beat-start)*p.ppq/(last-first));
      const u=smooth?phase*phase*(3-2*phase):phase;
      return {beat,bpm:map.tempo(beat).bpm*(from+(to-from)*u)};
    });
    return replace(p,start,end,points);
  }
  function pause(p,a,b,seconds){
    const {start,end}=range(p,a,b),map=E.clock(p);
    if(!(seconds>=0 && Number.isFinite(seconds)))throw Error('pause');
    if(!seconds)return original(p);
    // Standard MIDI tempo cannot be zero. Stretch the shortest safe tail
    // of the selected phrase, preserving the original proportional contour.
    let ticks=Math.max(1,Math.round(p.ppq/8));
    for(;;){
      const from=Math.max(start,Math.round(end*p.ppq-ticks)/p.ppq);
      const duration=map.seconds(end)-map.seconds(from),ratio=duration/(duration+seconds);
      try{return scale(p,from,end,ratio);}
      catch(error){
        if(error.message!=='tempo' || from<=start+eps)throw error;
        ticks*=2;
      }
    }
  }
  function taps(p,a,b,milliseconds,unit='beat'){
    const {start,end}=range(p,a,b),map=E.clock(p),points=[];
    let beat=start;
    for(let i=1;i<milliseconds.length && beat<end-eps;i++){
      const m=map.meter(beat),span=unit==='bar'?map.locate(beat).start+m.bar-beat:unit==='quarter'?1:m.unit;
      const stop=Math.min(m.until,beat+span);
      const delta=(milliseconds[i]-milliseconds[i-1])/1000;
      const bpm=checkBpm((stop-beat)*60/delta);
      points.push({beat,bpm});beat=Math.min(stop,end);
    }
    if(!points.length)throw Error('taps');
    return {...replace(p,start,beat,points),points,until:beat};
  }
  function commit(session,result){
    session.p.bpm=result.bpm;session.p.tempos=result.tempos;session.commit();
  }
  return {range,scale,anchors,warp,ramp,pause,taps,commit};
})();
if(typeof module!=='undefined')module.exports={Feel,PhraseTempo};
