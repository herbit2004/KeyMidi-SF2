'use strict';

// Reconcile the exported performance with the physical MTrk layout. A message
// must still be present in the editor to survive. An unchanged track can reuse
// its original chunk, including running status, after an event-by-event check.
const SmfDocument=(()=>{
  const ports=typeof module!=='undefined'?require('./smf-ports'):SmfPorts;
  const extra=typeof module!=='undefined'?require('./smf-extra'):SmfExtra;
  const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  const release=d=>d[0]>>4===9&&!d[2];
  const code=d=>release(d)?d[0]-16:d[0];
  const channelKey=(tr,tick,d,port=0)=>{
    const status=code(d),hasKey=status<192;
    return tr+':'+tick+':'+port+':'+status+(hasKey?':'+d[1]:'');
  };
  function enqueue(map,key,item){
    let list=map.get(key);
    if(!list){list=[];list.next=0;map.set(key,list);}
    list.push(item);
  }
  const take=list=>list&&list.next<list.length?list[list.next++]:null;
  function write(doc,{format,division,at,rows,conductor,end,text,vlq,be32,be16,rawPorts}){
    const same=doc.format===format,split=format&&!doc.format;
    // Archive events are timed with the original tempo map. In particular
    // the same musical beat need not have the same SMPTE frame after edits.
    const tickOf=division===doc.division&&division<32768?tick=>tick:tick=>at(doc.toBeat(tick));
    const decode=(e,limit)=>extra.decodeText(e.payload.subarray(0,65536)).slice(0,limit);
    const previous=(e,limit)=>new TextDecoder().decode(e.payload.subarray(0,4*limit)).slice(0,limit);
    const channels=new Map(),metadata=new Map(),oversized=new Map();
    const result=doc.tracks.map(()=>({events:[],end:0}));
    // Rows can be visited in first-note order, which need not agree with
    // the order of their names, lyrics or channel prefixes on the wire.
    const metaKey=(type,tick,source,e)=>type+':'+tick+':'+(source??'')+
      (e.prefix!=null?':'+(e.port||0)+'/'+e.prefix:'');
    const isRouted=type=>![0,2,3,6,7,81,84,88,89].includes(type);
    let position=0;
    for(const src of doc.tracks){
      src.names=[];
      for(const event of src.events){
        const {data:d,tr}=event,tick=tickOf(event.tick);
        event.position=position++;event.outputTick=tick;
        if(d[0]!==255){
          if(d[0]<240)src.musical=true;
          enqueue(channels,channelKey(tr,tick,d,event.port),event);
        }else if(d[1]===3)src.names.push(event);
        else if(d[1]>127||event.payload.length>65536&&![6,7,81,88].includes(d[1])){
          // Larger binary packets stay isolated from the editable JSON.
          // A recognized event with a long payload must be matched only once.
          result[tr].events.push({...event,tick});
        }else{
          if(event.payload.length>65536)oversized.set(event.data.byteOffset,event);
          const routing=isRouted(d[1])?tr:null;
          enqueue(metadata,metaKey(d[1],tick,routing,event),event);
        }
      }
      // Preserve a pause on a conductor/empty chunk even when it is shorter
      // than the last performance. A regular delta-zero EOT follows edits.
      if(!src.musical&&src.rest)result[src.source].end=tickOf(src.tick);
    }
    // A source can name several channels with FF 20 + FF 03. Its last
    // unscoped name is a fallback only, not a rename of all those channels.
    const titleKey=(id,port,ch)=>ch==null?id:id+'/'+(port*16+ch),lastTitle=new Map();
    for(const src of doc.tracks)for(const name of src.names)
      lastTitle.set(titleKey(src.source,name.port,name.prefix),name);
    const owner=new Map(),assigned=new Set(),targets=new Map(),byPrefix=new Map();
    const append=()=>result.push({events:[],end:0})-1;
    for(const row of rows){
      const {t,midiEnd}=row,id=t.midiSource;
      const original=doc.tracks[id],index=split||!original?append():id;
      targets.set(row,index);
      const key=titleKey(id,ports.port(t),row.ch);
      const named=lastTitle.has(key),slot=named?key:id,primary=!owner.has(slot);
      const addr=ports.port(t)*16+row.ch;
      if(split&&id===0&&!byPrefix.has(addr))byPrefix.set(addr,index);
      if(original&&primary)owner.set(slot,t);
      if(original)assigned.add(id);
      if(!original || (split&&(!named||!primary))){
        if(format&&t.name)result[index].events.push({tick:0,order:-1,position:-1,data:text(3,t.name,t)});
      }
      result[index].end=Math.max(result[index].end,at(midiEnd));
    }
    function routedIndex(port,prefix){
      const addr=(port||0)*16+prefix;
      if(!byPrefix.has(addr))byPrefix.set(addr,append());
      return byPrefix.get(addr);
    }
    for(const src of doc.tracks){
      const id=src.source;
      if(!src.musical||assigned.has(id))for(const name of src.names){
        const slot=titleKey(id,name.port,name.prefix),t=owner.get(slot);
        const dest=split&&name.prefix!=null?routedIndex(name.port,name.prefix):id;
        const current={...name,tick:name.outputTick};
        if(t&&name===lastTitle.get(slot)&&(t.midiText?!equal(extra.captionBytes(3,t.name,t),name.payload):
          t.name!==decode(name,64)&&t.name!==previous(name,64))){
          if(t.name)result[dest].events.push({...current,data:text(3,t.name,t)});
        }else result[dest].events.push(current);
      }
      const fallback=owner.get(id);
      if(!src.names.length&&fallback?.name&&!split)result[id].events.push({tick:0,order:-1,data:text(3,fallback.name,fallback)});
    }
    const defaults=new Map([[81,[255,81,3,7,161,32]],[88,[255,88,4,4,2,24,8]]]);
    function place(e,source,index){
      const d=e.data;
      let tick=at(e.beat);
      if(e.off&&!e.same)tick=Math.max(tick,at(e.off.startTime)+1);
      e.tick=tick;
      if(d[0]===255){
        const type=d[1],list=metadata.get(metaKey(type,tick,isRouted(type)?source:null,e));
        if(defaults.has(type)){
          if(!list&&e.ref==null&&tick===0&&equal(d,defaults.get(type)))return;
          // Earlier simultaneous tempo/meter events are real messages, even
          // though only the last one determines the local tempo or meter.
          while(list?.next<list?.length-1){
            const earlier=take(list);
            result[earlier.tr].events.push({...earlier,tick});
          }
        }
        const archived=oversized.get(e.ref),matched=take(list);
        const old=archived?.data[1]===type?archived:matched;
        if(old){
          e.position=old.position;
          if(type===33||type===9)e.route=old.port;
          index=old.tr;
          // Preserve the source encoding of unchanged text (including
          // non-UTF-8 names) without letting it replace a changed caption.
          if((type===6||type===7)&&!e.caption&&(equal(d,text(type,decode(old,256)))||equal(d,text(type,previous(old,256)))))e.data=old.data;
          if(type===81&&old.payload.length>=3){
            const [hi,mid,lo]=old.payload,us=hi*65536+mid*256+lo;
            const tempo=Math.round(6e7/Math.max(3.58,Math.min(6000,6e7/us)));
            let i=2;while(d[i++]&128){}
            const suffix=d.length-i===3||equal(old.payload.subarray(3),d.slice(i+3));
            if(us&&suffix&&tempo===d[i]*65536+d[i+1]*256+d[i+2])e.data=old.data;
          }
          // Read the standard fields, then leave any extension bytes alone.
          const size=type===81?3:type===88?4:0;
          if(size&&d.length===size+3&&old.payload.length>size&&e.data===d){
            e.data=old.data.slice();
            e.data.set(d.slice(3,3+size),old.data.length-old.payload.length);
          }
        }else index=result[source]?source:0;
      }else{
        const old=take(channels.get(channelKey(source,tick,d,e.port)));
        if(old){
          e.position=old.position;
          if(release(old.data)&&code(old.data)===d[0]&&d[2]===0)e.data=old.data;
        }
        if((e.source!=null||e.off?.offSource!=null)&&result[source]&&!split)index=source;
      }
      const prefix=e.transfer?e.transfer.midiPrefix:e.prefix;
      if(split&&prefix!=null)index=routedIndex(e.port,prefix);
      result[index].events.push(e);
    }
    // A detached release and its real counterpart may share both tick and
    // key. Match in MIDI order, even when the former lives on the conductor.
    const queue=conductor.map(e=>({e,index:0,source:e.source??0}));
    for(const row of rows)for(const e of row.events){
      if(e.data[0]<240&&e.port==null){
        e.port=ports.port(row.t);e.device=row.t.midiDevice;
      }
      queue.push({e,index:targets.get(row),source:e.source??e.off?.offSource??row.t.midiSource});
    }
    queue.sort((a,b)=>a.e.beat-b.e.beat||a.e.order-b.e.order);
    for(const {e,index,source} of queue)place(e,source,index);

    const tail=at(end);
    if(tail){
      for(const src of doc.tracks)if(!src.musical&&src.rest)result[src.source].end=Math.min(result[src.source].end,tail);
      if(!result.some(r=>r.end>=tail))result[0].end=Math.max(result[0].end,tail);
    }
    let tracks=result;
    if(!format){
      const flat={events:[],end:0};
      for(const row of result){
        flat.end=Math.max(flat.end,row.end);
        for(const e of row.events)flat.events.push(e);
      }
      tracks=[flat];
    }
    if(tracks.length>65535)throw Error('超过 MIDI 文件的音轨数限制');
    const header=doc.bytes.slice(0,doc.head);
    header.set([...be16(format),...be16(tracks.length),...be16(division)],8);
    const parts=[header];
    let last=doc.head;
    for(const [i,row] of tracks.entries()){
      const src=same&&doc.tracks[i],slot=doc.tracks[i];
      let list=row.events;
      if(slot){
        if(slot.begin>last)parts.push(doc.bytes.subarray(last,slot.begin));
        last=slot.end;
      }
      // New messages follow the same pedal, off/CC/on and recorded order as
      // a fresh export. A wholly anchored set can use exact wire order.
      list.sort((a,b)=>a.tick-b.tick||(a.order??-1)-(b.order??-1));
      for(let first=0,next=0;first<list.length;first=next){
        let anchored=true;
        while(next<list.length&&list[next].tick===list[first].tick)
          if(list[next++].position==null)anchored=false;
        if(anchored&&next-first>1){
          const block=list.slice(first,next).sort((a,b)=>a.position-b.position);
          for(let j=0;j<block.length;j++)list[first+j]=block[j];
        }
      }
      list=ports.stamp(list,text,rawPorts,!format&&doc.format===1);
      const stop=Math.max(row.end,list.at(-1)?.tick||0);
      if(src?.terminal&&src.tick===stop&&src.events.length===list.length&&
         list.every((e,j)=>e.tick===src.events[j].tick&&equal(e.data,src.events[j].data))){
        parts.push(doc.bytes.subarray(src.begin,src.end));
        continue;
      }
      const data=[];
      let tick=0;
      for(const e of list){
        data.push(...vlq(e.tick-tick));
        for(const byte of e.data)data.push(byte);
        tick=e.tick;
      }
      data.push(...vlq(stop-tick),255,47,0);
      parts.push([77,84,114,107,...be32(data.length)],data);
    }
    // Type 1 -> 0 can remove track slots but not foreign chunks between them.
    for(let i=tracks.length;i<doc.tracks.length;i++){
      const slot=doc.tracks[i];
      if(slot.begin>last)parts.push(doc.bytes.subarray(last,slot.begin));
      last=slot.end;
    }
    if(last<doc.bytes.length)parts.push(doc.bytes.subarray(last));
    const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
    let pos=0;
    for(const bytes of parts){out.set(bytes,pos);pos+=bytes.length;}
    return out;
  }
  // Type 0 loses MTrk ownership. FIFO at a shared pitch then releases the
  // wrong attack when a later note ends before the earlier one. Isolate
  // complete source parts on spare channels, copying their shared controls.
  // Only offer that choice where a second GM channel is a faithful option.
  function overlap(project,channels,at,E){
    if(ports.multiple(project.tracks))return null;
    const parts=new Map(),groups=new Map(),busy=new Set([9]);
    let ordinal=0;
    for(const [t,ch] of channels){
      const source=t.midiSource??(65535+ordinal++);
      busy.add(ch);
      if(!parts.has(ch))parts.set(ch,[]);
      parts.get(ch).push({t,source});
      for(const n of t.notes){
        if(n.muted||n.velocity<=0)continue;
        const key=ch*128+n.midiNote;
        if(!groups.has(key))groups.set(key,[]);
        const begin=at(n.startTime),up=E.keyUp(n);
        const zero=n.zeroTick!=null&&Math.abs(up-n.startTime-n.zeroTick)<1e-8;
        groups.get(key).push({n,source,begin,stop:zero?begin:Math.max(begin+1,at(up)),
          rank:E.orderAt(n.onOrder,n.startTime)||Infinity,release:n.release||0});
      }
    }
    const collisions=new Set(),owners=new Set();
    let internal=false;
    for(const [key,notes] of groups){
      if(notes.length<2)continue;
      notes.sort((a,b)=>a.begin-b.begin||a.source-b.source||a.rank-b.rank);
      const prev=new Map();
      let max;
      for(const n of notes){
        const older=prev.get(n.source);
        if(older&&older.stop>n.stop)internal=true;
        if(!older||older.stop<n.stop)prev.set(n.source,n);
        if(max&&(max.stop>n.stop||max.stop===n.stop&&max.source>n.source&&max.release!==n.release)){
          collisions.add(max.n);collisions.add(n.n);owners.add(key>>7);
        }
        if(!max||max.stop<n.stop)max=n;
      }
    }
    if(!collisions.size)return null;
    const sourceChannels=[...owners],spare=Array.from({length:16},(_,i)=>i).filter(i=>!busy.has(i));
    const count=collisions.size,routes=[];
    let possible=!internal&&!owners.has(9)&&!project.smf?.sysex?.length&&!project.smf?.orphanOffs?.length&&
      !project.tracks.some(t=>t.mpe||t.umpControls?.length||t.notes.some(n=>n.offSource!=null))&&
      !project.meta?.some(e=>e.type===33);
    for(const ch of owners){
      const list=parts.get(ch),sources=[...new Set(list.filter(x=>x.t.notes.length).map(x=>x.source))].sort((a,b)=>a-b);
      for(const id of sources.slice(1)){
        const to=spare.shift();
        if(to==null){possible=false;break;}
        routes.push({id,from:ch,to});
      }
    }
    return {count,sourceChannels,internal,canIsolate:!!(possible&&routes.length),routes,parts};
  }
  function isolate(plan,conflict,E){
    if(!conflict?.canIsolate)throw Error('无法隔离重叠音符');
    const updates=new Map(),channels=new Map();
    for(const ch of conflict.sourceChannels){
      const list=conflict.parts.get(ch).slice().sort((a,b)=>a.source-b.source);
      const controls=list.flatMap(({t})=>t.events).sort(E.compare);
      const remap=new Map(conflict.routes.filter(r=>r.from===ch).map(r=>[r.id,r.to]));
      const emitted=new Set();
      for(const {t,source} of list){
        const id=remap.get(source)??ch;
        updates.set(t,{...t,channel:id,events:emitted.has(id)?[]:controls.slice()});
        emitted.add(id);
      }
    }
    const tracks=plan.project.tracks.map(t=>{
      const v=updates.get(t);
      channels.set(v||t,v?v.channel:plan.channels.get(t));
      return v||t;
    });
    const meta=plan.project.meta?.map(e=>{
      if(e.midiPrefix==null)return e;
      const route=conflict.routes.find(r=>r.id===(e.source??0)&&r.from===e.midiPrefix);
      if(!route)return e;
      return {...e,midiPrefix:route.to,...(e.type===32?{data:[route.to,...e.data.slice(1)]}:{})};
    });
    return {...plan,project:{...plan.project,tracks,meta},channels};
  }
  return {write,overlap,isolate};
})();
if(typeof module!=='undefined')module.exports=SmfDocument;
