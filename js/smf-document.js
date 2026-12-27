'use strict';

// Reconcile the exported performance with the physical MTrk layout. A message
// must still be present in the editor to survive. An unchanged track can reuse
// its original chunk, including running status, after an event-by-event check.
const SmfDocument=(()=>{
  const ports=typeof module!=='undefined'?require('./smf-ports'):SmfPorts;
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
  function write(doc,{format,division,at,rows,conductor,end,text,vlq,be32,be16}){
    const same=doc.format===format,split=format&&!doc.format;
    const decoder=new TextDecoder(),decode=(e,len)=>decoder.decode(e.payload.subarray(0,len));
    const channels=new Map(),metadata=new Map(),modes=new Set();
    const result=doc.tracks.map(()=>({events:[],end:0}));
    const metaKey=(type,tick,source)=>type+':'+tick+':'+(source??'');
    const isRouted=type=>![0,1,2,3,4,6,7,81,84,88,89].includes(type);
    let position=0;
    for(const src of doc.tracks){
      src.names=[];
      for(const event of src.events){
        const {data:d,tr,tick}=event;
        event.position=position++;
        if(d[0]!==255){
          if(d[0]<240)src.musical=true;
          enqueue(channels,channelKey(tr,tick,d,event.port),event);
        }else if(d[1]===3)src.names.push(event);
        else if(d[1]>127||event.payload.length>65536){
          // Larger binary packets stay isolated from the editable JSON.
          if(doc.division===division)result[tr].events.push(event);
        }else{
          const routing=isRouted(d[1])?tr:null;
          enqueue(metadata,metaKey(d[1],tick,routing),event);
        }
      }
      // Preserve a pause on a conductor/empty chunk even when it is shorter
      // than the last performance. A regular delta-zero EOT follows edits.
      if(!src.musical&&src.rest&&doc.division===division)result[src.source].end=src.tick;
    }
    const owner=new Map(),assigned=new Set(),targets=new Map();
    const append=()=>result.push({events:[],end:0})-1;
    for(const row of rows){
      const {t,midiEnd,events}=row,id=t.midiSource;
      const original=doc.tracks[id],index=split||!original?append():id;
      targets.set(row,index);
      if(original&&!owner.has(id))owner.set(id,t);
      if(original)assigned.add(id);
      if(!original || split){
        if(format&&t.name)result[index].events.push({tick:0,order:-1,data:text(3,t.name)});
      }
      result[index].end=Math.max(result[index].end,at(midiEnd));
      for(const e of events)if(e.event?.type==='cc'&&[120,123].includes(e.event.number))
        modes.add(ports.port(t)+':'+e.data[0]%16+':'+at(e.beat)+':'+e.event.number);
    }
    for(const src of doc.tracks){
      const id=src.source,t=owner.get(id),last=src.names.at(-1);
      const saved=last?decode(last,256).slice(0,64):'';
      if(!src.musical||assigned.has(id))for(const name of src.names){
        if(t&&name===last&&t.name!==saved){
          if(t.name)result[id].events.push({...name,data:text(3,t.name)});
        }else result[id].events.push(name);
      }
      if(!last&&t?.name&&!split)result[id].events.push({tick:0,order:-1,data:text(3,t.name)});
    }
    const defaults=new Map([[81,[255,81,3,7,161,32]],[88,[255,88,4,4,2,24,8]]]);
    function place(e,source,index){
      const d=e.data;
      let tick=at(e.beat);
      if(e.off&&!e.same)tick=Math.max(tick,at(e.off.startTime)+1);
      if(e.off?.offMode&&modes.has((e.port||0)+':'+(d[0]&15)+':'+tick+':'+e.off.offMode))return;
      e.tick=tick;
      if(d[0]===255){
        const type=d[1],list=metadata.get(metaKey(type,tick,isRouted(type)?source:null));
        if(defaults.has(type)){
          if(!list&&tick===0&&equal(d,defaults.get(type)))return;
          // Earlier simultaneous tempo/meter events are real messages, even
          // though only the last one determines the local tempo or meter.
          while(list?.next<list?.length-1){
            const earlier=take(list);
            result[earlier.tr].events.push(earlier);
          }
        }
        const old=take(list);
        if(old){
          e.position=old.position;
          if(type===33||type===9)e.route=old.port;
          index=old.tr;
          // Preserve the source encoding of unchanged text (including
          // non-UTF-8 names) without letting it replace a changed caption.
          if((type===6||type===7)&&equal(d,text(type,decode(old,1024).slice(0,256))))e.data=old.data;
          if(type===81&&old.payload.length===3){
            const [hi,mid,lo]=old.payload,us=hi*65536+mid*256+lo;
            const tempo=Math.round(6e7/Math.max(3.58,Math.min(6000,6e7/us)));
            if(us&&tempo===d[3]*65536+d[4]*256+d[5])e.data=old.data;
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
    if(tail&&!result.some(r=>r.end>=tail))result[0].end=Math.max(result[0].end,tail);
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
      const src=same&&doc.tracks[i];
      let list=row.events;
      if(src){
        if(src.begin>last)parts.push(doc.bytes.subarray(last,src.begin));
        last=src.end;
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
      list=ports.stamp(list,text);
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
    if(same&&last<doc.bytes.length)parts.push(doc.bytes.subarray(last));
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
    return {...plan,project:{...plan.project,tracks},channels};
  }
  return {write,overlap,isolate};
})();
if(typeof module!=='undefined')module.exports=SmfDocument;
