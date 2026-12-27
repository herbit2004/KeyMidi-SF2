'use strict';

// File routes are independent of UMP groups and of local device permissions.
// FF 21 uses its byte as a port number. FF 09 names occupy a separate range.
// Neither selects a physical output. No port name is used as a DOM selector.
const SmfPorts=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const port=t=>t.midiPort||0;
  const group=tracks=>{
    const out=new Map();
    for(const t of tracks){
      const key=port(t);
      if(!out.has(key))out.set(key,[]);
      out.get(key).push(t);
    }
    return out;
  };
  const multiple=tracks=>!!tracks.length&&tracks.some(t=>port(t)!==port(tracks[0]));
  const label=t=>t.midiDevice||'P'+(port(t)+1);
  function router(){
    const names=new Map(),devices=new Map(),decoder=new TextDecoder('utf-8',{fatal:true});
    function route(type,bytes,current){
      if(type===33&&bytes.length===1)return bytes[0];
      if(type!==9||bytes.length>1024)return current;
      if(!bytes.length)return 0;
      let name;
      try{name=decoder.decode(bytes);}
      catch{name=new TextDecoder('windows-1252').decode(bytes);}
      if(!name)return current;
      if(!names.has(name)){
        if(names.size>=65280)throw Error('MIDI 端口过多');
        names.set(name,256+names.size);
        devices.set(names.get(name),name);
      }
      return names.get(name);
    }
    return {route,devices};
  }
  function fields(id,name){
    if(!id)return {};
    return id<256?{midiPort:id}:{midiPort:id,midiDevice:name};
  }
  function parse(t,number){
    const id=number(t.midiPort??0,0,65535,'MIDI Port',true);
    if(id>=256&&(typeof t.midiDevice!=='string'||!t.midiDevice||t.midiDevice.length>1024))throw Error('MIDI 端口名称有误');
    return fields(id,t.midiDevice);
  }
  function directive(id,name,text){
    if(id<256)return [255,33,1,id];
    if(!name)throw Error('MIDI 端口名称有误');
    return text(9,name);
  }
  // A moved event or a newly created track may not be covered by the old
  // routing messages. Replay the logical port sequence at actual write time.
  function stamp(list,text){
    if(!list.some(e=>e.port||e.route!=null))return list;
    const out=[];
    let port=0;
    for(const e of list){
      if(e.route!=null)port=e.route;
      if(e.port!=null&&port!==e.port){
        port=e.port;out.push({tick:e.tick,data:directive(port,e.device,text)});
      }
      out.push(e);
    }
    return out;
  }
  // Keep the public map keyed by tracks. Its values are channel numbers
  // within the track's port, never a synthetic number above 15.
  function assign(tracks,source,allocate){
    if(!multiple(tracks))return allocate(tracks,source.filter(t=>!tracks.length||port(t)===port(tracks[0])));
    const assigned=new Map(),all=group(source);
    for(const [id,parts] of group(tracks))for(const [t,ch] of allocate(parts,all.get(id)||parts))assigned.set(t,ch);
    return new Map(tracks.map(t=>[t,assigned.get(t)]));
  }
  // An explicit one-port conversion. Claim each original channel once and
  // move only conflicts. Drum channel 10 cannot safely host two ports.
  function collapse(plan){
    const {project:p,channels}=plan;
    if(!multiple(p.tracks))return plan;
    if(p.smf?.sysex?.length||p.smf?.orphanOffs?.length||p.tracks.some(t=>t.mpe))return null;
    const used=new Set(channels.values());
    const spare=Array.from({length:16},(_,i)=>i).filter(i=>i!==9&&!used.has(i));
    const routes=new Map(),taken=new Set(),out=new Map(),tracks=[],changes=[];
    for(const [t,ch] of channels){
      const key=port(t)*16+ch;
      if(!routes.has(key)){
        if(taken.has(ch)){
          if(ch===9||E.kit(t)||!spare.length)return null;
          const next=spare.shift();routes.set(key,next);
          changes.push({name:label(t),from:ch,to:next});
        }else{routes.set(key,ch);taken.add(ch);}
      }
      const {midiPort,midiDevice,...track}=t;
      track.channel=routes.get(key);
      tracks.push(track);out.set(track,track.channel);
    }
    return {...plan,channels:out,changes,project:{...p,tracks,meta:p.meta?.filter(e=>e.type!==9&&e.type!==33)}};
  }
  return {port,label,group,multiple,router,fields,parse,directive,stamp,assign,collapse};
})();
if(typeof module!=='undefined')module.exports=SmfPorts;
