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
  function capture(t,r,name){
    return {name,notes:copy(t.notes.filter(n=>inside(r,n.startTime))),events:copy(t.events.filter(e=>owns(r,e)))};
  }
  function apply(t,r,index){
    const chosen=r.versions[index];
    if(!chosen)throw Error('找不到所选录音');
    const before=t.notes.filter(n=>!inside(r,n.startTime));
    const outside=t.events.filter(e=>!owns(r,e));
    t.notes=before.concat(copy(chosen.notes));
    const events=copy(chosen.events);
    // Release a pedal ending at B before a new key/pedal event at B.
    t.events=events.concat(outside).sort((a,b)=>a.beat-b.beat);
    r.choice=index;
  }
  // Build candidates separately so opening/previewing a comp never alters history.
  function candidates(t,r){
    const versions=r.versions.slice(),current=capture(t,r,'切换前的编辑'),old=versions[r.choice];
    if(JSON.stringify(current.notes)!==JSON.stringify(old.notes) || JSON.stringify(current.events)!==JSON.stringify(old.events)){
      if(versions.length>=512)throw Error('备选录音太多，请先导出工程');
      versions.push(current);
    }
    return {versions,choice:versions.length===r.versions.length?r.choice:versions.length-1};
  }
  function choose(t,r,index){
    if(!t.takes?.includes(r) || !r.versions[index])throw Error('请重新打开录音列表');
    r.versions=candidates(t,r).versions;
    apply(t,r,index);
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
    return {start:r.start,end:r.end,mode:s.recordMode,armed:new Set(layers.length?layers:[s.current]),tracks:new Map(),seen:new WeakMap()};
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
    const results=[];
    for(const [t,passes] of batch.tracks){
      t.notes=t.notes.filter(n=>!batch.seen.has(n));
      t.events=t.events.filter(e=>!batch.seen.has(e));
      const r={start:batch.start,end:batch.end};
      const original=capture(t,r,'原录音');
      r.versions=[original];let choice=0;
      for(const [pass,part] of [...passes].sort(([a],[b])=>a-b)){
        if(!part.notes.length && !part.events.length)continue;
        const name=batch.mode==='replace'?'替换录音':'第 '+(pass+1)+' 遍';
        r.versions.push(merge(original,part,name,r));
        if(part.notes.length)choice=r.versions.length-1;
      }
      if(r.versions.length<2)continue;
      if(!t.takes)t.takes=[];
      t.takes.push(r);
      // A pedal lift on an otherwise empty final pass should not silence
      // the last played phrase.
      apply(t,r,choice>0?choice:r.versions.length-1);
      results.push({t,r});
    }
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
        if(notes.some(n=>!inside(item,n.startTime)) || cc.some(e=>!owns(item,e)))throw Error('录音超出区间');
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
  return {begin,position,add,finish,apply,choose,parse,inside,owns,candidates,validateComp};
})();
if(typeof module!=='undefined')module.exports=TakeBank;
