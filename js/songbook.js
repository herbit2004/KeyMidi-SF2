'use strict';

// The public shelf is data-only. New .mid / .json files can be published
// independently of the application binary, and cannot import executable code.
const Songbook=(()=>{
  const ident=/^[a-z0-9][a-z0-9-]{0,63}$/;
  const filename=/^[a-z0-9][a-z0-9_-]*\.(?:json|midi?)$/i;
  const midi=name=>/\.midi?$/i.test(name);
  function manifest(raw){
    if(!Array.isArray(raw))throw Error('无法读取曲目目录');
    const ids=new Set(['library']),rows=[],errors=[];
    for(const row of raw){
      if(!row || typeof row.id!=='string'||!ident.test(row.id)||ids.has(row.id)||
        typeof row.title!=='string'||!row.title.trim() || typeof row.file!=='string'||
        !filename.test(row.file)||row.file.toLowerCase()==='index.json'){
        errors.push(row?.id||'?');continue;
      }
      ids.add(row.id);
      const entry={id:row.id,file:row.file,title:row.title.slice(0,80),credit:String(row.credit||'').slice(0,100),
        style:String(row.style||'').slice(0,72),tags:String(row.tags||'').slice(0,300),
        accent:/^#[a-f0-9]{6}$/i.test(row.accent)?row.accent:'#b69cf8',
        cue:Number.isFinite(row.cue)&&row.cue>0?row.cue:0,spots:[]};
      for(const spot of (Array.isArray(row.spots)?row.spots:[]).slice(0,10)){
        if(!spot?.title||!Number.isFinite(spot.beat)||spot.beat<0)continue;
        const alias=typeof spot.id==='string' && ident.test(spot.id) && !ids.has(spot.id)?spot.id:null;
        if(alias)ids.add(alias);
        entry.spots.push({id:alias,title:String(spot.title).slice(0,32),beat:spot.beat,
          patch:/^\d+:\d+$/.test(spot.patch)?spot.patch:null,
          channel:Number.isInteger(spot.channel)&&spot.channel>=0&&spot.channel<16?spot.channel:null,
          lane:['bend','velocity','expression','volume','pedal','soft','tempo'].includes(spot.lane)?spot.lane:null});
      }
      rows.push(entry);
    }
    if(!rows.length)throw Error('曲库中没有有效的工程');
    return {rows,errors};
  }
  function route(rows,id){
    if(!id)return {};
    for(const row of rows){
      if(row.id===id)return {row};
      const spot=row.spots.find(s=>s.id===id);
      if(spot)return {row,spot};
    }
    return {};
  }
  // Two hands or several guitar parts can use one preset. The channel is
  // zero-based like a project track and independent of the visual track order.
  function spotTrack(project,spot){
    if(!spot.patch && spot.channel==null)return -1;
    return project.tracks.findIndex(t=>(!spot.patch || t.patch===spot.patch) &&
      (spot.channel==null || t.channel===spot.channel));
  }
  function random(rows,last,rand=Math.random){
    const next=rows.length>1?rows.filter(r=>r.id!==last):rows;
    return next[Math.floor(rand()*next.length)];
  }
  function decode(entry,source){
    if(midi(entry.file)){
      const {project,warnings}=Midi.read(source,entry.title);
      return {project,warnings};
    }
    const project=Project.parse(source,entry.title);
    project.title=entry.title;
    return {project,warnings:[],fx:source.fx};
  }
  function details(project){
    const clock=Project.clock(project);
    let length=project.midiEnd||0,notes=0,events=0;
    for(const t of project.tracks){
      notes+=t.notes.length;events+=t.events.length;
      length=Math.max(length,t.midiEnd||0);
      for(const n of t.notes)length=Math.max(length,n.endTime);
      for(const e of t.events)length=Math.max(length,e.beat);
    }
    return {clock,notes,events,length,duration:clock.seconds(length),bars:clock.locate(Math.max(0,length-1e-6)).bar};
  }
  async function request(name,refresh=false){
    const inline=document.getElementById('score-'+name);
    if(inline)return midi(name)?Uint8Array.from(atob(inline.textContent),c=>c.charCodeAt(0)).buffer:JSON.parse(inline.textContent);
    if(document.getElementById('score-index.json'))throw Error('离线版未收录此工程');
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    try{
      const r=await (globalThis.Offline?.asset||fetch)('songs/'+name,{cache:refresh?'reload':'no-cache',signal:controller.signal});
      if(!r.ok)throw Error('未找到文件');
      return await (midi(name)?r.arrayBuffer():r.json());
    }catch(e){throw Error('暂时无法读取 '+name+'，请重试');}
    finally{clearTimeout(timer);}
  }
  function shelf(fetchFile=request){
    let catalog,revision=0;
    const cache=new Map();
    function list(refresh=false){
      if(refresh){catalog=null;cache.clear();revision++;}
      if(!catalog){
        const ticket=revision;
        catalog=fetchFile('index.json',refresh).then(manifest).catch(err=>{
          if(ticket===revision)catalog=null;
          throw err;
        });
      }
      return catalog;
    }
    async function copy(entry){
      if(!entry || !filename.test(entry.file))throw Error('工程文件名无效');
      const cacheRef=cache,name=entry.file;
      if(!cacheRef.has(name)){
        const task=fetchFile(name,revision>0);
        cacheRef.set(name,task);
        if(cacheRef.size>3)cacheRef.delete(cacheRef.keys().next().value);
      }
      const task=cacheRef.get(name);
      try{
        const data=decode(entry,await task);
        const mix=Project.folders.mix(data.project);
        if(!data.project.tracks.some(t=>mix.audible(t) && t.notes.some(n=>!n.muted && n.velocity>0)))throw Error('工程没有可试听的音符');
        return data;
      }catch(err){if(cacheRef.get(name)===task)cacheRef.delete(name);throw err;}
    }
    return {list,copy};
  }
  return {manifest,route,spotTrack,random,decode,details,shelf,...shelf()};
})();
if(typeof module!=='undefined')module.exports=Songbook;
