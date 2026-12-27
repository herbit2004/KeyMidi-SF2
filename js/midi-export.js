'use strict';

// The same projection runs for small synchronous downloads and in DocumentIO.
// Keep Maps keyed by the actual projected tracks and notes until the file is
// encoded. Only the rows needed to paint the export dialog cross back to it.
const MidiExport=(()=>{
  const node=typeof module!=='undefined',P=node?require('./project'):Project,E=P.events;
  const R=node?require('./midi-region'):MidiRegion,M=node?require('./midi'):Midi;
  const A=node?require('./audio-file'):AudioFile,ports=M.ports;
  const large=p=>p.tracks.reduce((n,t)=>n+t.notes.length+t.events.length+(t.umpControls?.length||0),0)>=24576;
  const brief=({notes,events,umpControls,clips,takes,...t})=>t;
  const safeName=s=>String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/^\.+|[ .]+$/g,'').slice(0,72)||'Track';

  // Selections in the editor use object identity. Never match on onset or
  // pitch: identical notes can have different releases, owners or ordering.
  function pack(p,options,revision){
    const {current,tracks,notes,clips,...args}=options;
    // SMF 2 always contains every sequence. Ignore disabled scope fields.
    if(args.type==='2')args.mode='all';
    if(args.mode==='current')args.current=p.tracks.indexOf(current);
    if(args.mode==='tracks')args.tracks=tracks.map(t=>p.tracks.indexOf(t));
    if(args.mode==='notes'){
      args.notes=[];
      for(const [i,t] of p.tracks.entries()){
        const indexes=[];
        for(let j=0;j<t.notes.length;j++)if(notes.has(t.notes[j]))indexes.push(j);
        if(indexes.length)args.notes.push([i,Uint32Array.from(indexes)]);
      }
    }
    if(args.mode==='clips'){
      const slots=new Map();
      args.clips=clips.map(({t,notes,start,end,name})=>{
        if(!slots.has(t)){
          const index=new Map();
          for(let j=0;j<t.notes.length;j++)index.set(t.notes[j],j);
          slots.set(t,index);
        }
        const index=slots.get(t);
        return {track:p.tracks.indexOf(t),start,end,name,notes:Uint32Array.from(notes,n=>index.get(n)??-1)};
      });
    }
    return {score:revision.data,midiFile:revision.midiFile,args};
  }
  function unpack({score,midiFile,args}){
    const p=JSON.parse(score);
    if(midiFile)p.midiFile=midiFile;
    const options={...args};
    const pick=(i,j)=>{
      const n=p.tracks[i]?.notes[j];
      if(!n)throw Error('工程已变化，请重试');
      return n;
    };
    if(args.mode==='current')options.current=p.tracks[args.current];
    if(args.tracks)options.tracks=args.tracks.map(i=>p.tracks[i]);
    if(args.notes)options.notes=new Set(args.notes.flatMap(([i,ids])=>Array.from(ids,j=>pick(i,j))));
    if(args.clips)options.clips=args.clips.map(({track,notes,...c})=>({...c,t:p.tracks[track],notes:Array.from(notes,j=>pick(track,j))}));
    return prepare(p,options);
  }
  function project(p,options){
    const {mode,parts,keepSysex}=options;
    let raw=R.scope(p,mode,options);
    if(parts){
      const original=raw.tracks;
      raw={...raw,tracks:raw.tracks.map((t,i)=>({...t,midiSource:i+1}))};
      delete raw.midiFile;
      const ids=new Map();
      original.forEach((t,i)=>{if(t.midiSource!=null&&!ids.has(t.midiSource))ids.set(t.midiSource,i+1);});
      let last=original.length;
      for(const e of raw.meta||[])if((e.type===1||e.type===5)&&e.source>0&&!ids.has(e.source))ids.set(e.source,++last);
      const reroute=m=>m.source==null?m:{...m,source:ids.get(m.source)??0};
      if(raw.meta)raw.meta=raw.meta.map(reroute);
      if(raw.smf)raw.smf={...raw.smf,...(raw.smf.sysex?{sysex:raw.smf.sysex.map(reroute)}:{}),
        ...(raw.smf.orphanOffs?{orphanOffs:raw.smf.orphanOffs.map(reroute)}:{})};
    }
    if(raw.smf?.sysex&&!keepSysex){
      const smf={...raw.smf};delete smf.sysex;
      raw={...raw,smf};
    }
    return raw;
  }
  function table(data){
    const lanes=E.compile(data.project,false).lanes;
    return Array.from(data.channels,([t,ch])=>{
      const first=t.notes.find(n=>!n.muted&&n.velocity>0);
      const start=first&&(lanes.get(t)||E.lane(t.events)).at(first.startTime,first.onOrder);
      const raw=start?.program!=null,active=raw?E.programKey(ch,start,!!t.mpe):t.patch;
      const kit=E.kit(t,active,raw);
      const [msb,lsb,pg]=M.preset(raw?start.bank+':'+start.program:t.patch,ch,raw);
      // A merged track can initialize its existing patch after beat zero.
      let switches=0,playing=t.patch;
      const state=E.state();
      for(const event of t.events){
        E.apply(state,event);
        if(event.type!=='program')continue;
        const patch=E.programKey(ch,state,!!t.mpe);
        if(event.beat>0&&playing!==patch)switches++;
        playing=patch;
      }
      return {t:brief(t),ch,kit,msb:msb[2],lsb:lsb[2],pg:pg[1],switches};
    });
  }
  function prepare(p,options){
    const {mode,type,mix,balance,tuning,join,isolate,accept,quick}=options;
    if(type==='2')return {view:{allowed:true,karNote:M.karImpact(p)},write:()=>file(p,2)};
    const raw=project(p,options),audible=mode==='heard',config={mix,audible,balance,tuning};
    const buses=mix&&audible?P.folders.mix(raw):null;
    const offsets=mix?raw.tracks.filter(t=>t.detune&&(!buses||buses.audible(t))&&
      t.notes.some(n=>!n.muted&&n.velocity>0)).map(t=>t.detune):[];
    let data,portInfo,conflict,blocked=false;
    const parts=type==='zip'?R.exportParts(raw,config):null;
    if(parts){
      const channels=new Map(),warnings=new Set();
      for(const part of parts){
        for(const [t,ch] of part.channels)channels.set(t,ch);
        for(const w of part.warnings)warnings.add(w);
      }
      data={project:raw,channels,warnings:[...warnings],volume:parts[0].volume};
    }else{
      data=M.exchange(raw,config);
      const size=ports.group(data.project.tracks).size;
      if(size>1){
        const flatten=type==='0'&&p.midiFile?.format!==0;
        const merged=flatten?ports.collapse(data):null;
        portInfo={size,flatten,canJoin:!!merged};
        if(merged&&join){data=merged;portInfo.changes=merged.changes;}
        else blocked=flatten;
      }
    }
    const jobs=parts||[data],issues=[],checks=[];
    // The normal pairing guard protects FIFO readers. Some hosts prefer
    // the most recent press, so normal overlaps can also benefit from a
    // separate physical track, without changing channels or shortening notes.
    let stacked;
    if(!blocked)for(const [i,part] of jobs.entries()){
      const layers={moved:new Map()};
      const risk=M.overlaps(part,type==='0'?0:1,layers);
      checks.push({i,risk,layers});
      if(layers.moved.size){
        stacked??={count:0,linked:false,active:false};
        stacked.count+=layers.moved.size;
        stacked.linked||=!!(layers.linked||layers.orderBlocked||raw.tracks.some(t=>t.mpe)||
          part.project.smf?.orphanOffs?.length||
          part.project.tracks.some(t=>t.mpe||t.notes.some(n=>n.offSource!=null)));
      }
    }
    if(stacked)stacked.active=!!(options.separateKeys&&type!=='0'&&!stacked.linked);
    for(const {i,risk,layers} of checks){
      if(stacked?.active&&layers.moved.size){
        jobs[i]=M.separateKeys(jobs[i],layers);
        if(M.overlaps(jobs[i],1))throw Error('无法隔离重叠音符');
      }else if(risk&&(type==='0'||risk.internal))issues.push({i,risk});
    }
    if(stacked?.active){
      if(parts)data.channels=new Map(jobs.flatMap(job=>[...job.channels]));
      else data=jobs[0];
    }
    if(issues.length){
      const canIsolate=issues.every(x=>x.risk.canIsolate);
      conflict={internal:issues.some(x=>x.risk.internal),canIsolate,
        affected:issues.reduce((n,x)=>n+(type==='0'?x.risk.count:x.risk.internalCount),0),
        addresses:issues.flatMap(x=>x.risk.addresses)};
      if(canIsolate&&isolate){
        for(const {i,risk} of issues)jobs[i]=M.isolate(jobs[i],risk);
        if(parts)data.channels=new Map(jobs.flatMap(job=>[...job.channels]));
        else data=jobs[0];
        conflict.routes=issues.flatMap(x=>x.risk.routes);
      }
    }
    const names=!blocked&&type==='0'?M.nameConflicts(data):[];
    // ZIP members can have different lyrics. Report a single note for the
    // whole download and review the actual target of a quick download.
    let impact='';
    if(!blocked)for(const job of jobs){
      impact=M.karImpact(p,quick||options.parts?p:job.project,type==='0');
      if(impact)break;
    }
    const kar=impact==='merge',karNote=kar?'':impact;
    const allowed=!blocked&&(!conflict||!!conflict.routes||!!accept)&&(!names.length&&!kar||!!accept);
    const volume=data.volume&&{...data.volume,affected:data.volume.affected.map(({t,peak})=>({t:brief(t),peak}))};
    const start=mode==='notes'?R.bounds(options.notes).start:mode==='clips'?Math.min(...options.clips.map(c=>c.start)):
      mode==='loop'?p.range.start:mode==='time'?options.start:null;
    const view={allowed,volume,portInfo,conflict,stacked,names,kar,karNote,offsets,start,total:R.duration(raw),
      division:{ppq:raw.ppq,smf:{division:raw.smf?.division}},warnings:data.warnings,
      rows:table(data),multi:ports.multiple(data.project.tracks),count:data.project.tracks.length,
      sources:parts?.map(({source})=>({index:p.tracks.indexOf(source),t:brief(source)}))};
    let notice;
    const onOrderNotice=info=>{notice??=info.message;};
    return {view,get notice(){return notice;},write(labels,progress){
      if(!allowed)throw Error('请先确认导出设置');
      if(parts)return zip(parts,labels,progress,onOrderNotice);
      // Quick download historically writes the directly edited project.
      // The settings dialog instead serializes its exact reviewed projection.
      return file(quick&&!stacked?.active?p:data.project,+type,onOrderNotice);
    }};
  }
  function encode(project,type,onOrderNotice){
    return type===1&&M.supportsOrderNotice&&onOrderNotice?M.write(project,1,{onOrderNotice}):M.write(project,type);
  }
  function file(project,type,onOrderNotice){
    return new Blob([encode(project,type,onOrderNotice)],{type:'audio/midi'});
  }
  function zip(parts,labels,progress,onOrderNotice){
    const width=Math.max(2,String(parts.length).length);
    const files=parts.map(({project},i)=>{
      progress?.(i+1,parts.length);
      const data=encode(project,1,onOrderNotice);
      const name=String(i+1).padStart(width,'0')+' '+safeName(labels[i])+'.mid';
      return {blob:new Blob([data],{type:'audio/midi'}),name,crc:A.checksum(data)};
    });
    return A.zip(files);
  }
  return {large,pack,unpack,prepare,zip,safeName};
})();
if(typeof module!=='undefined')module.exports=MidiExport;
