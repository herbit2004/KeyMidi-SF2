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
    const names=new Map(),devices=new Map();
    const extra=typeof module!=='undefined'?require('./smf-extra'):SmfExtra;
    function route(type,bytes,current){
      if(type===33&&bytes.length>=1)return bytes[0];
      if(type!==9||bytes.length>1024)return current;
      if(!bytes.length)return 0;
      const name=extra.decodeText(bytes);
      if(!name)return current;
      // Distinct wire labels can decode to the same display text.
      const key=String.fromCharCode(...bytes);
      if(!names.has(key)){
        if(names.size>=65280)throw Error('MIDI 端口过多');
        names.set(key,256+names.size);
        devices.set(names.get(key),name);
      }
      return names.get(key);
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
  function association(item,number){
    if(item.midiPrefix==null)return {};
    return {...parse(item,number),midiPrefix:number(item.midiPrefix,0,15,'MIDI Channel Prefix',true)};
  }
  function directive(id,name,text){
    if(id<256)return [255,33,1,id];
    if(!name)throw Error('MIDI 端口名称有误');
    return text(9,name);
  }
  // When merging MTrks, an earlier track's FF 20 can spill into the next
  // track's unprefixed labels and private data at the SAME tick. Move those
  // independent meta events before the first prefix in this meta-only run.
  // Never cross a voice, packet, port directive or tick, or synthesize a CC
  // just to cancel a prefix. Keep source ordering within the two groups.
  function alignMetadata(list){
    const independent=e=>e.associated&&e.prefix==null;
    const meta=e=>e.data[0]===255&&e.route==null;
    for(let at=0;at<list.length;){
      if(!meta(list[at])){at++;continue;}
      const tick=list[at].tick;
      let from=-1,shuffle=false;
      do{
        const e=list[at++];
        if(from<0 && (e.prefix!=null||e.data[1]===32))from=at-1;
        else if(from>=0 && independent(e))shuffle=true;
      }while(at<list.length&&list[at].tick===tick&&meta(list[at]));
      if(!shuffle)continue;
      const segment=list.slice(from,at);
      for(const e of segment)if(independent(e))list[from++]=e;
      for(const e of segment)if(!independent(e))list[from++]=e;
    }
  }
  // A moved event or a newly created track may not be covered by the old
  // routing messages. Replay the logical port sequence at actual write time.
  function stamp(list,text,raw,flatten=false){
    if(!list.some(e=>e.port||e.route!=null||e.prefix!=null||e.data[0]===255&&e.data[1]===32))return list;
    if(flatten)alignMetadata(list);
    const out=[];
    let port=0,prefix;
    for(const e of list){
      if(e.route!=null)port=e.route;
      if(e.port!=null&&port!==e.port){
        port=e.port;out.push({tick:e.tick,data:raw?.get(port)||directive(port,e.device,text)});
      }
      // FF 20 lasts until another prefix or a channel voice on THIS track.
      // Re-establish it after interleaving a voice from another source.
      const d=e.data;
      if(d[0]<240)prefix=undefined;
      else if(d[0]===255&&d[1]===32&&d.length>=4&&d[3]<16)prefix=d[3];
      else if(e.prefix!=null&&prefix!==e.prefix){
        prefix=e.prefix;
        out.push({tick:e.tick,data:[255,32,1,prefix]});
      }else if(flatten&&prefix!=null&&e.prefix==null&&e.associated){
        throw Error('格式 0 会把独立文字或 SysEx 关联到其他通道，请保留格式 1');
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
    const remap=e=>{
      const {midiPort,midiDevice,...copy}=e;
      if(e.midiPrefix!=null){
        copy.midiPrefix=routes.get(port(e)*16+e.midiPrefix)??e.midiPrefix;
        if(e.type===32)copy.data=[copy.midiPrefix,...e.data.slice(1)];
      }
      return copy;
    };
    const meta=p.meta?.filter(e=>e.type!==9&&e.type!==33).map(remap);
    return {...plan,channels:out,changes,project:{...p,tracks,meta,markers:p.markers?.map(remap)}};
  }
  return {port,label,group,multiple,router,fields,parse,association,directive,stamp,assign,collapse};
})();
if(typeof module!=='undefined')module.exports=SmfPorts;
