'use strict';

// A bounded, read-only view of selected SMF declarations. Neither packets
// nor synthetic MIDI messages enter the transport, project or output port.
// Report rows carry counts and positions, never the original payload.
const FilePlayback=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const label=kind=>({kind});
  const ordinary=()=>label('other');
  const reset=format=>({kind:'init',format});
  const role=(format,ch,kit)=>({kind:'role',format,ch,kit});
  const volume=(format,n,max=127)=>({kind:'volume',format,gain:(n/max)**2,level:n/max});
  function read(packet){
    // One complete F0 event, never reassemble an escape or a bulk dump.
    // Ten decoded bytes is the largest supported body, including EOX.
    const {data,status}=packet;
    if(status!==240||!data||data.length>16||data.length%4)return ordinary();
    let raw;
    try{raw=atob(data);}catch{return ordinary();}
    if(btoa(raw)!==data||raw.charCodeAt(raw.length-1)!==247)return ordinary();
    const a=Array.from(raw.slice(0,-1),c=>c.charCodeAt(0));
    if(a.some(x=>x>127))return ordinary();
    const [vendor,id,model,sub,hi,mid,lo,value,sum]=a;
    if(vendor===0x7e&&a.length===4&&model===9&&(sub===1||sub===3))
      return id===0x7f?reset(sub===1?'GM':'GM2'):label('addressed');
    if(vendor===0x7f&&a.length===6&&model===4&&sub===1)
      return id===0x7f?volume('GM',mid*128+hi,16383):label('addressed');
    if(vendor===0x41&&a.length===9&&model===0x42&&sub===0x12){
      if(id!==0x10)return label('addressed');
      if((hi+mid+lo+value+sum)%128)return label('checksum');
      if(hi!==0x40)return ordinary();
      if(mid===0&&lo===0x7f&&value===0)return reset('GS');
      if(mid===0&&lo===4)return volume('GS',value);
      if((mid&0xf0)===0x10){
        // GS block 0 is part 10. Blocks 1..9 index parts 1..9.
        const block=mid&15,ch=block===0?9:block<10?block-1:block;
        if(lo===2)return label(value===ch?'identity':'routing');
        if(lo===0x15&&value<=2)return role('GS',ch,value!==0);
      }
    }
    if(vendor===0x43&&a.length===7&&model===0x4c){
      if(id!==0x10)return label('addressed');
      // Yamaha has no DT1 command byte. Its three-byte address begins at sub.
      if(sub===0&&hi===0&&mid===0x7e&&lo===0)return reset('XG');
      if(sub===0&&hi===0&&mid===4)return volume('XG',lo);
      if(sub===8&&hi<16){
        if(mid===4)return label(lo===hi?'identity':'routing');
        if(mid===7&&lo<=5)return role('XG',hi,lo!==0);
      }
    }
    return ordinary();
  }
  // Same-tick Note On orders come from the per-port SMF stream. A dragged
  // note whose stamp no longer matches its beat follows all controls there.
  function through(list,beat,stamp,before=false){
    const rank=before?-Infinity:E.orderAt(stamp,beat)||Infinity;
    let lo=0,hi=list.length;
    while(lo<hi){
      const i=(lo+hi)>>>1,x=list[i];
      if(x.beat<beat||x.beat===beat&&x.order<=rank)lo=i+1;else hi=i;
    }
    return lo;
  }
  const compare=(a,b)=>a.beat-b.beat||a.order-b.order;
  function voice(track,roles,clears,state,beat,stamp){
    if(!roles)return null;
    const request=roles[through(roles,beat,stamp)-1];
    if(!request)return null;
    // Profile or part routing changes invalidate earlier assignments. We do
    // not emulate a full device reset, tuning, voices, effects or pedal state.
    const clear=clears[through(clears,beat,stamp)-1];
    if(clear&&compare(request,clear)<=0)return null;
    const bank=state.program==null?0:state.bank;
    if([120,121,126,127].includes(bank>>7))return null; // explicit MIDI bank
    const pg=state.program??+track.patch.split(':')[1];
    return {kit:request.kit,patch:(request.kit?128:bank)+':'+pg};
  }
  // Held and released voices follow the same immutable port curve.
  // A late callback chases one value instead of replaying a missed ramp.
  function gainCursor(values,pos,to,seconds,origin,duration,set){
    const offset=i=>values[i]?.beat<to?seconds(values[i].beat)-origin:Infinity;
    let next=offset(pos);
    return (now,until)=>{
      if(now>=duration-1e-9 || next>=duration)return false;
      if(next<now){
        let lo=pos+1,hi=values.length;
        while(lo<hi){
          const mid=(lo+hi)>>>1;
          if(offset(mid)<now)lo=mid+1;else hi=mid;
        }
        pos=lo;next=offset(pos);
        set(values[pos-1].gain,now);
      }
      while(next<duration && next<=until){
        set(values[pos++].gain,next);
        next=offset(pos);
      }
      return next<duration;
    };
  }
  function master(values,from,to,seconds,stamp,stream){
    if(!values.length||from>=to)return;
    const first=through(values,from,stamp),initial=values[first-1]?.gain??1;
    if(initial===1&&!(values[first]?.beat<to))return;
    const origin=seconds(from);
    return (param,at,life=Infinity)=>{
      param.setValueAtTime(initial,at);
      if(!(values[first]?.beat<to))return;
      const advance=gainCursor(values,first,to,seconds,origin,life,
        (value,offset)=>param.setTargetAtTime(value,at+offset,.004));
      if(stream)return advance;
      advance(0,life);
    };
  }
  function monitor(t,lane,bus){
    const roles=bus.roles.get(t.channel);
    const decorate=(st,beat,stamp)=>{
      st.fileVoice=voice(t,roles,bus.clears,st,beat,stamp);
      return st;
    };
    const at=(beat,stamp)=>decorate(lane.at(beat,stamp),beat,stamp);
    function expression(from,to,seconds,n,reduce=false,stream=false){
      const env=lane.expression(from,to,seconds,n,reduce,stream)||{initial:E.state(),changes:[],fixedRate:true};
      decorate(env.initial,n?.startTime??from,n?.onOrder);
      // A resumed voice takes its timbre from the original attack, but
      // follows the port volume at the seek point.
      env.master=master(bus.volumes,from,to,seconds,n?.onOrder,stream);
      return env;
    }
    function release(from,limit,seconds,stream,key){
      const channel=lane.release(from,limit,seconds,stream,key),values=bus.volumes;
      if(!values.length||values.at(-1).beat<from)return channel;
      // A change exactly at key-up belongs to the release, never both.
      const pos=through(values,from,null,true);
      if(!(values[pos]?.beat<limit))return channel;
      const origin=seconds(from),masterAt=seconds(values[pos].beat)-origin;
      if(masterAt>=12)return channel; // sampler's hard release ceiling
      function follow(duration,update,setLevel){
        const controls=channel?.follow(duration,update);
        if(masterAt>=duration||!setLevel)return controls;
        if(Number.isFinite(limit))duration=Math.min(duration,seconds(limit)-origin);
        const level=gainCursor(values,pos,limit,seconds,origin,duration,setLevel);
        if(!stream){level(0,duration);return;}
        return (now,until)=>{
          const active=controls?.(now,until);
          return level(now,until)||active;
        };
      }
      return {...channel,first:Math.min(masterAt,channel?.first??Infinity),masterAt,follow};
    }
    return {...lane,at,expression,release,fileLocal:true};
  }
  const eligible=t=>t.midiSource!=null&&t.channel!=null&&!t.mpe&&!t.fontId&&t.midiGroup==null;
  function compile(p,original,mix){
    if(!p.smf?.sysex?.length)return;
    const ports=new Map(),hidden=new Set(),lanes=new Map(original),initial=new Map();
    const groups=new Map(),report={total:p.smf.sysex.length,local:0,init:0,skipped:0,rows:[]};
    function bus(port){
      if(!ports.has(port))ports.set(port,{tracks:new Map(),clears:[],roles:new Map(),volumes:[],items:[]});
      return ports.get(port);
    }
    // Same eligibility as heard-only SMF export: if any split of the
    // source is muted, omit that source's packets. Keep conductor-only data.
    for(const t of p.tracks){
      if(t.midiSource==null)continue;
      const active=t.notes.some(n=>!n.muted&&n.velocity>0);
      if(!mix.audible(t)||!active&&(t.notes.length||!t.events?.length&&!t.umpControls?.length))hidden.add(t.midiSource);
      if(!eligible(t))continue;
      const data=bus(t.midiPort||0);
      if(!data.tracks.has(t.channel))data.tracks.set(t.channel,t);
    }
    // Files may repeat a short ramp thousands of times. Bound the cache
    // independently of file size, and never cache escapes or long packets.
    const cache=new Map();
    for(const x of p.smf.sysex){
      const port=x.midiPort||0,data=bus(port);
      let item;
      if(hidden.has(x.source))item=label('muted');
      else if(x.status===240&&x.data.length<=16){
        item=cache.get(x.data)??read(x);
        if(cache.size<512)cache.set(x.data,item);
      }else item=ordinary();
      data.items.push({...item,beat:x.beat,order:x.order,port});
    }
    for(const [port,data] of ports){
      data.items.sort(compare);
      let routed=false;
      for(const x of data.items){
        if(x.kind==='routing'){routed=true;data.clears.push(x);}
        if(x.kind==='role'&&routed)x.kind='routing';
        if(x.kind==='role'&&!data.tracks.has(x.ch)||x.kind==='volume'&&!data.tracks.size)x.kind='outside';
        if(x.kind==='role'){
          if(!data.roles.has(x.ch))data.roles.set(x.ch,[]);
          data.roles.get(x.ch).push(x);report.local++;
        }else if(x.kind==='volume'){
          if(x.gain!==(data.volumes.at(-1)?.gain??1))data.volumes.push(x);
          report.local++;
        }else if(x.kind==='init'){
          routed=false;data.clears.push(x);report.init++;
          // Clear only previous local estimates. An earlier file fade to
          // zero must not silence the next independently initialized part.
          if(data.volumes.length&&data.volumes.at(-1).gain!==1)data.volumes.push({...x,gain:1});
        }else report.skipped++;
        const id=[port,x.kind,x.format,x.ch,x.kit].join('/');
        let row=groups.get(id);
        if(!row){
          row={...x,count:0,t:data.tracks.get(x.ch)};
          groups.set(id,row);report.rows.push(row);
        }
        if(x.kind==='volume'){
          if(x.level===0)row.zeroBeat??=x.beat;
          row.min=Math.min(row.min??1,x.level);
          row.max=Math.max(row.max??0,x.level);
        }
        row.count++;
      }
    }
    report.rows.sort(compare);
    let end=0;
    for(const t of p.tracks){
      if(!eligible(t))continue;
      const data=ports.get(t.midiPort||0),roles=data?.roles.get(t.channel);
      const local=data?.volumes.length||roles;
      if(!local&&!data?.clears.length)continue;
      const curve=local?monitor(t,original.get(t),data):{...original.get(t)};
      // A receiver reset or change of part assignment starts another
      // routing context. Its controls cannot be chased into the old tail.
      if(data.clears.length||roles)curve.releaseLimit=n=>Math.min(
        data.clears[through(data.clears,n.startTime,n.onOrder)]?.beat??Infinity,
        roles?.[through(roles,n.startTime,n.onOrder)]?.beat??Infinity);
      lanes.set(t,curve);
      if(!local)continue;
      let first;
      for(const n of t.notes)if(!n.muted&&n.velocity>0&&(!first||n.startTime<first.startTime))first=n;
      if(first&&mix.audible(t))end=Math.max(end,data.volumes.at(-1)?.beat||0);
      const value=curve.at(first?.startTime??0,first?.onOrder).fileVoice;
      if(value)initial.set(t,value);
    }
    return {lanes,initial,report,end};
  }
  return {compile};
})();
if(typeof module!=='undefined')module.exports=FilePlayback;
