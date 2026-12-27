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
    return list;
  }
  const take=list=>list&&list.next<list.length?list[list.next++]:null;
  // A moved CC can carry the same recorded rank as an attack from another
  // part. MidiEvents.through includes that control in the attack state.
  // Keep the original rank for archive matching and transfer boundaries.
  const ranked=e=>e.order>2&&e.order<=0xffffffff+2;
  const compareOrder=(a,b)=>(a.order??-1)-(b.order??-1)||
    (ranked(a)?Number(!!a.note)-Number(!!b.note):0);
  // A replacement attack moved onto a deleted key's tick must not
  // inherit its position before a surviving controller. In a recorded
  // channel tie either every voice has an order, or none of them do.
  function consistent(block,ordered,start){
    const ranks=new Map(),attacks=new Map();
    // Two different CCs at one tick need not have recorded ranks. A moved
    // point can match the archived slot of the value it replaced. Never
    // reverse the edited order of MSB/LSB or selector/data on one channel.
    let controls;
    for(let i=start;i<start+block.length;i++){
      const e=ordered[i];
      if((e.data[0]>>4)!==11)continue;
      const id=(e.port||0)*16+(e.data[0]&15);
      if(controls?.get(id)>e.position)return false;
      (controls??=new Map()).set(id,e.position);
    }
    for(const e of block){
      if(e.data[0]>=240)continue;
      const id=(e.port||0)*16+(e.data[0]&15);
      const rank=ranked(e)?e.order:0;
      // A controller recorded after an attack always has a rank. A new
      // unranked pair at its old tick must use the edited off/CC/on order.
      if(e.data[0]>=160&&attacks.has(id)&&(!rank||attacks.get(id)===rank))return false;
      if(e.note)attacks.set(id,rank);
      const previous=ranks.get(id);
      if(previous!=null&&(!!previous!==!!rank||rank<previous))return false;
      ranks.set(id,rank);
    }
    return true;
  }
  // FF 03 in a type 0 track is the *sequence* name. A part can instead
  // be described by an FF 04 associated with its channel using FF 20.
  // Respect pre-existing descriptions and never infer one from FF 09.
  function instruments(meta,sole){
    const named=new Map();
    let first;
    for(const e of meta||[])if(e.type===4&&e.data.length){
      first??=e;
      if(e.midiPrefix==null)continue;
      const bus=ports.port(e)*16+e.midiPrefix,prior=named.get(bus);
      if(!named.has(bus))named.set(bus,e);
      else if(prior&&!equal(prior.data,e.data))named.set(bus,null);
    }
    // In a one-channel file with no FF 03, a leading track-wide FF 04
    // can name the part independently from a channel's instrument.
    if(sole!=null&&first&&!first.beat&&first.midiPrefix==null&&
      (!first.midiPort||first.midiPort===(sole>>4))&&named.get(sole)!==null)
      named.set(sole,first);
    return named;
  }
  function nameConflicts(plan){
    if(plan.project.midiFile?.format===0)return [];
    const names=new Map(),conflicts=new Set();
    for(const [t,ch] of plan.channels){
      if(!t.name||!t.notes.some(n=>!n.muted&&n.velocity>0))continue;
      const bus=ports.port(t)*16+ch;
      if(names.has(bus)&&names.get(bus)!==t.name)conflicts.add(bus);
      names.set(bus,t.name);
    }
    return [...conflicts];
  }
  function mergeNames(list,rows,text,archived){
    const bySource=new Map(),known=new Map(),labels=[],kept=[],sounding=new Set();
    const title=archived&&list.find(e=>e.tr===0&&!e.part&&e.prefix==null&&e.data[0]===255&&e.data[1]===3);
    for(const row of rows){
      const id=row.t.midiSource,bus=ports.port(row.t)*16+row.ch;
      // A track may also carry automation for an unrelated channel.
      // Never assign its part name to that other instrument.
      if(!row.t.notes.some(n=>!n.muted&&n.velocity>0))continue;
      if(!bySource.has(id))bySource.set(id,new Map());
      bySource.get(id).set(bus,row);
      sounding.add(bus);
    }
    for(const row of rows){
      const id=row.t.midiSource,bus=ports.port(row.t)*16+row.ch;
      if(sounding.has(bus))continue;
      if(!bySource.has(id))bySource.set(id,new Map());
      bySource.get(id).set(bus,row);
    }
    for(const e of list)if(e.data[0]===255&&e.data[1]===4&&e.prefix!=null){
      const bus=(e.port||0)*16+e.prefix;
      if(!known.has(bus))known.set(bus,[]);
      known.get(bus).push(e.data);
    }
    // With one part and an existing instrument description, keep its
    // separate original track name as the first track-wide description.
    // Never manufacture a sequence title or put a new prefix over lyrics.
    const single=archived&&!title&&bySource.size===1&&bySource.values().next().value.size===1;
    const initial=single&&list.find(e=>e.data[0]===255&&e.data[1]===4&&e.data.length>3);
    const header=initial&&list.find(e=>e.data[0]===255&&e.data[1]===3&&e.prefix==null&&
      !e.tick&&bySource.has(e.tr));
    const describe=(data,row,tick=0)=>{
      const port=ports.port(row.t),bus=port*16+row.ch;
      const existing=known.get(bus);
      // Type 0 -> 1 creates an editable track header. Do not multiply
      // matching instrument names on every subsequent format switch.
      if(existing?.some(d=>equal(data,d)))return;
      labels.push({tick,data,port,device:row.t.midiDevice,associated:true,...(!existing?{prefix:row.ch}:{})});
    };
    for(const row of rows)if(row.t.name&&(!archived||row.t.midiSource==null)){
      const data=text(3,row.t.name,row.t);data[1]=4;
      describe(data,row);
    }
    for(const e of list){
      if(!archived||e.data[0]!==255||e.data[1]!==3){kept.push(e);continue;}
      // Retain an original first-track title. A port merge must not
      // re-introduce a removed FF 21 or device just to deliver a name.
      if(e===title){kept.push({...e,port:undefined});continue;}
      if(title&&e.prefix==null&&equal(title.data,e.data))continue;
      const data=e.data.slice();data[1]=4;
      if(e===header){
        if(initial.tick||!equal(initial.data,data)){
          // Preserve leading sequence number, copyright and timing data.
          const first=kept.findIndex(x=>x.data[0]!==255||[4,9,32,33].includes(x.data[1]));
          kept.splice(first<0?kept.length:first,0,{data,tick:0,associated:true});
        }
        continue;
      }
      const targets=bySource.get(e.tr);
      if(!targets?.size){kept.push({...e,data,port:undefined});continue;}
      if(e.prefix!=null){
        const row=targets.get((e.port||0)*16+e.prefix)||
          (targets.size===1?targets.values().next().value:null);
        kept.push(row?{...e,data,port:ports.port(row.t),device:row.t.midiDevice,prefix:row.ch}:{...e,data});
      }else for(const row of targets.values())describe(data,row,e.tick);
    }
    // Splitting type 0 can put a previously adjacent header *after*
    // the only opening voice on a different track. A following lyric
    // must stay unscoped when those tracks are merged a second time.
    let write=0,route;
    for(let i=0;i<kept.length;i++){
      const e=kept[i],d=e.data,next=kept[i+1],after=kept[i+2];
      // A split can require identical FF 09/21 declarations on both
      // tracks. Re-merging must not add another copy on every round trip.
      if(archived&&e.route!=null){
        const duplicate=route&&route.tick===e.tick&&route.source!==e.source&&
          route.route===e.route&&equal(route.data,d);
        route=e;
        if(duplicate)continue;
      }else if(route&&e.port!=null&&e.port!==route.route)route=null;
      if(d[0]===255&&d[1]===32&&d.length===4&&d[2]===1&&d[3]<16&&
        next?.data[0]===255&&next.data[1]===4&&next.tick===e.tick&&next.prefix===d[3]&&
        after?.associated&&after.prefix==null){
        labels.push(next);i++;continue;
      }
      kept[write++]=e;
    }
    kept.length=write;
    if(!labels.length)return kept;
    // Place new prefixes immediately before a cancelling voice or prefix.
    // Neither a lyric, a private header nor a SysEx can inherit a label.
    labels.sort((a,b)=>a.tick-b.tick||Number(a.prefix!=null)-Number(b.prefix!=null));
    const out=[];
    let next=0;
    function flush(tick){
      while(next<labels.length&&labels[next].tick<=tick){
        const label=labels[next++];
        label.tick=Math.max(label.tick,out.at(-1)?.tick||0);
        out.push(label);
      }
    }
    for(const e of kept){
      if(e.data[0]<240||e.data[0]===255&&e.data[1]===32)flush(e.tick);
      out.push(e);
    }
    flush(Infinity);
    return out;
  }
  // A single attack can force every preceding command into its MTrk.
  // If this would strand a prefix on an adjacent controls-only track,
  // try ordering the complete chunks instead. No note changes owner.
  function orderParts(rows,items,block,time,tick,doc,events){
    const first=items[0].index,last=items.at(-1).index;
    if(doc&&(doc.format!==1||!first||last>=doc.tracks.length))return;
    const onset=block.findIndex(x=>!x.control);
    if(onset<=0||block[onset-1].e.order>=block[onset].e.order||
      block.slice(onset).some(x=>!x.e.note||x.index!==first))return;
    // All slots in this consecutive run must already own a command
    // on the same port, channel and tick. Keep the musical part intact.
    const slots=new Set(block.slice(0,onset).map(x=>x.index));
    if(slots.size!==last-first+1)return;
    const members=new Set(items.map(x=>x.e)),other=new Map();
    for(let i=first+1;i<=last;i++)if(rows[i].events.some(e=>e.data[0]<240&&!members.has(e)))return;
    // Require one closed set of channel owners. Cross-MTrk releases,
    // mode releases and unpaired keys keep their existing source slots.
    for(const list of events.values())for(const {index,e,control} of list){
      if(index<first||index>last)return;
      const note=e.note||e.off;
      if(!control&&(!note||note.offSource!=null||note.offMode!=null))return;
    }
    let threatened=false;
    for(let i=first;i<=last;i++){
      if(doc&&i>first&&doc.tracks[i-1].end!==doc.tracks[i].begin)return;
      let prefix=false,independent=false;
      for(const e of rows[i].events){
        if(members.has(e))continue;
        const d=e.data,at=tick(e);
        if(d[0]===255){
          // Title, port and prefix descriptions stay with their source.
          if(e.prefix!=null||d[1]===32)prefix||=at<=time;
          if([3,4,9,32,33].includes(d[1]))continue;
          if(![1,5,127].includes(d[1]))return;
          if(e.prefix==null&&at>time)independent=true;
        }else if(d[0]<240){
          if(i!==first||e.off?.offSource!=null)return;
        }else{
          if(e.transfer)return;
          if(e.prefix==null&&at>time)independent=true;
        }
        // A packet, release or private record with another cross-track
        // dependency makes the source order significant. Leave it alone.
        if(at===time||other.has(at)&&other.get(at)!==i)return;
        other.set(at,i);
      }
      if(i!==first&&prefix&&independent)threatened=true;
    }
    if(!threatened)return;
    const part=rows[first];
    for(let i=first;i<last;i++)rows[i]=rows[i+1];
    rows[last]=part;
    return last-first+1;
  }
  // SMF 1 has no inter-track ordinal. A splice can put a later PC from
  // MTrk 1 after an earlier PC from MTrk 2 at one tick. Keep the source
  // chunks and their metadata, moving only conflicting channel messages.
  function weave(rows,at,doc,allowReorder=true){
    if(rows.length<2)return;
    const owner=new Map(),shared=new Map(),packets=new Map(),prefixRows=new Set();
    const strict=new Set();
    const port=(e,row)=>e.port??row.t?.midiPort??0;
    const bus=(e,row)=>port(e,row)*16+(e.data[0]&15);
    const tick=e=>e.tick??(e.off&&!e.same?Math.max(at(e.beat),at(e.off.startTime)+1):at(e.beat));
    for(const [index,row] of rows.entries())for(const e of row.events){
      if(e.prefix!=null||e.data[0]===255&&e.data[1]===32)prefixRows.add(index);
      if(e.data[0]===255)continue;
      if(e.data[0]>=240){
        enqueue(packets,port(e,row)+'/'+tick(e),{e,index,packet:true});
        continue;
      }
      const key=bus(e,row);
      if(row.t?.keyLayer||row.layer)strict.add(key);
      if(!owner.has(key))owner.set(key,index);
      else if(owner.get(key)!==index&&!shared.has(key))shared.set(key,new Map());
    }
    if(!shared.size)return;
    for(const [index,row] of rows.entries())for(const e of row.events){
      if(e.data[0]>=240)continue;
      const events=shared.get(bus(e,row));
      if(events)enqueue(events,tick(e),{e,index,control:e.data[0]>=160});
    }
    // Normally all note positions are fixed. If two tracks have notes
    // straddling one PC in reverse order, allow just a release to move
    // first, then an attack. Never change a shared-key pairing or orphan.
    function problem(e){
      const beat=+e.beat.toFixed(6),ch=1+(e.data[0]&15);
      throw Error(typeof I18n!=='undefined'&&I18n.lang==='en'?
        'Format 1 cannot preserve simultaneous controls and key pairings at beat '+beat+', channel '+ch+'. Separate these parts onto different channels.':
        '格式 1 无法同时保留第 '+beat+' 拍通道 '+ch+' 的控制顺序和同键配对。请把相关声部分到不同通道。');
    }
    // When two same-key attacks straddle a PC, keep one slot per
    // original owner so nested releases can still find their own key.
    function slots(block){
      const byKey=new Map();
      for(const x of block)if(x.e.note)enqueue(byKey,x.e.data[1],x);
      for(const attacks of byKey.values())if(attacks.length>1){
        const indices=attacks.map(x=>x.index).sort((a,b)=>a-b);
        attacks.forEach((x,i)=>x.slot=indices[i]);
      }
    }
    function arrange(block,allow){
      let upper=Infinity;
      for(let j=block.length-1;j>=0;j--){
        const x=block[j],{e,index}=x;
        const note=e.off||allow>1&&e.note;
        x.free=x.control||allow&&note&&note.offMode==null&&note.offSource==null;
        if(!x.free)upper=index;
        x.upper=upper;
      }
      let lower=0;
      // Place the minimum required note edges before choosing CC owners.
      // An out-of-order PC must not drag both of the neighbouring attacks.
      for(const x of block)if(!x.control){
        if(x.upper<lower)return false;
        x.target=lower=x.free?Math.max(lower,Math.min(x.slot??x.index,x.upper)):x.index;
      }
      upper=Infinity;
      for(let j=block.length-1;j>=0;j--){
        const x=block[j];
        if(!x.control)upper=x.target;
        x.upper=upper;
      }
      // Reuse the original controller slots whenever possible. Pushing
      // everything into the last MTrk can erase an automation-only part
      // and remove the channel message that ended a preceding FF 20.
      const slots=block.filter(x=>x.control).map(x=>x.index).sort((a,b)=>a-b);
      let i=0;
      lower=0;
      for(const x of block){
        if(x.control)x.target=Math.max(lower,Math.min(slots[i++],x.upper));
        lower=x.target;
      }
      return true;
    }
    const destinations=new Map(),movedAttacks=new Map(),orderedEdges=new Set(),verify=new Map();
    for(const [key,events] of shared){
      for(const [time,items] of events){
        if(items.length<2||items[0].index===items.at(-1).index||!items.some(x=>x.control))continue;
        // Unordered continuous automation (e.g. a separate expression
        // MTrk) acts for the whole tick. Hoisting it into a note track
        // can empty the automation track and lose its identity on import.
        // Recorded ranks and articulation latches still take precedence.
        if(items.every(({e,control})=>!(e.order>2&&e.order<=0xffffffff+2)&&(!control||e.order===0||
          e.data[0]>>4>=13||e.data[0]>>4===11&&[1,7,10,11,33,39,42,43,91,93].includes(e.data[1]))))continue;
        // Without a recorded rank an ordinary release and a concurrent
        // pressure reset are independent. CC88 still observes the order
        // of releases across tracks, even with no ranks.
        if(!items.some(({e})=>e.note||e.order>2&&e.order<=0xffffffff+2||
          e.data[0]>>4===11&&[64,66,88,120,121,123,124,125,126,127].includes(e.data[1])))continue;
        const block=items.concat(packets.get((key>>4)+'/'+time)||[]).sort((a,b)=>compareOrder(a.e,b.e));
        // Notes uninterrupted by a controller or a packet need no new
        // relative order between physical tracks.
        const oneShot=block.some(({e})=>e.data[0]>>4===11&&(e.data[1]===84||e.data[1]===88));
        for(let i=0,j=0;!oneShot&&i<block.length;i=j){
          if(block[i].packet||block[i].control){j=i+1;continue;}
          while(j<block.length&&!block[j].packet&&!block[j].control)j++;
          if(j>i+1){
            const notes=block.slice(i,j).sort((a,b)=>a.index-b.index);
            for(let k=i;k<j;k++)block[k]=notes[k-i];
          }
        }
        const fixed=arrange(block,0);
        if(!fixed&&strict.has(key))problem(items[0].e);
        if(!fixed&&!arrange(block,1)){
          slots(block);
          if(!arrange(block,2))problem(items[0].e);
        }
        if(allowReorder&&block.some(x=>x.control&&x.target!==x.index&&prefixRows.has(x.index))){
          const tracksReordered=orderParts(rows,items,block,time,tick,doc,events);
          if(tracksReordered){
            // Recompute the physical slots once, before moving any events.
            const info=weave(rows,at,doc,false);
            const en=typeof I18n!=='undefined'&&I18n.lang==='en';
            const message=(en?
              'To keep channel prefixes and event order, format 1 changes the order of '+tracksReordered+' complete tracks. ':
              '为保留通道前缀和同刻顺序，格式 1 将调整 '+tracksReordered+' 条完整轨道的先后。')+
              (info?.message??(en?'The project is unchanged.':'工程保持原样。'));
            const channels=info?.channels||[],firstBeat=Math.min(items[0].e.beat,info?.firstBeat??Infinity);
            if(!channels.some(x=>x.port*16+x.channel===key))channels.push({port:key>>4,channel:key&15});
            return {count:0,controls:0,attacks:0,releases:0,emptied:0,...info,channels,firstBeat,tracksReordered,message};
          }
        }
        for(const {e,index,target} of block){
          if(e.off)orderedEdges.add(e);
          if(index===target)continue;
          if(e.note)movedAttacks.set(e.note,target);
          if(e.note||e.off){
            if(!verify.has(key))verify.set(key,new Set());
            verify.get(key).add(e.data[1]);
          }
          destinations.set(e,target);
        }
      }
    }
    if(!destinations.size)return;
    if(movedAttacks.size)for(const row of rows)for(const e of row.events)
      if(e.off&&movedAttacks.has(e.off)&&!orderedEdges.has(e))destinations.set(e,movedAttacks.get(e.off));
    // Match each affected release just like the reader, including its
    // same-MTrk preference. Never silently swap a nested unison's lengths.
    const dest=x=>destinations.get(x.e)??x.index;
    for(const [key,keys] of verify){
      const down=new Map(),events=shared.get(key);
      for(const time of [...events.keys()].sort((a,b)=>a-b)){
        const group=events.get(time).sort((a,b)=>dest(a)-dest(b)||compareOrder(a.e,b.e));
        for(const x of group){
          const {e}=x,k=e.data[1];
          if(x.control){
            if(e.data[0]>>4===11&&(k===120||k>=123))down.clear();
            continue;
          }
          if(!keys.has(k))continue;
          if(e.note){enqueue(down,k,x);continue;}
          const notes=down.get(k);
          const match=notes?.length?notes.splice(Math.max(0,notes.findIndex(n=>dest(n)===dest(x))),1)[0]:null;
          if(match?.e.note!==e.off)problem(e);
        }
      }
    }
    const affected=new Set(),addresses=new Map();
    let controls=0,attacks=0,releases=0,firstBeat=Infinity;
    for(const row of rows)row.events=row.events.filter(e=>{
      if(!destinations.has(e))return true;
      affected.add(row);affected.add(rows[destinations.get(e)]);
      if(e.note)attacks++;
      else if(e.off)releases++;
      else controls++;
      firstBeat=Math.min(firstBeat,e.beat);
      const key=bus(e,row);
      if(!addresses.has(key))addresses.set(key,{port:port(e,row),channel:key&15});
      if(e.port==null){e.port=port(e,row);e.device=row.t?.midiDevice;}
      return false;
    });
    for(const [e,index] of destinations){
      delete e.position;
      rows[index].events.push(e);
    }
    let emptied=0;
    for(const row of affected){
      row.reordered=true;
      if(!row.events.some(e=>e.data[0]<240))emptied++;
    }
    const count=destinations.size,channels=[...addresses.values()];
    const en=typeof I18n!=='undefined'&&I18n.lang==='en';
    const message=en?
      'To keep simultaneous events in order, format 1 moves '+count+' message'+(count===1?'':'s')+' between tracks.'+
        (emptied?' '+emptied+' track'+(emptied===1?' has':'s have')+' no channel messages left.':'')+
        ' The project is unchanged.':
      '为保留同刻顺序，格式 1 将调整 '+count+' 条消息的轨道归属。'+
        (emptied?'其中 '+emptied+' 条轨道将不再包含通道消息。':'')+'工程保持原样。';
    return {count,controls,attacks,releases,firstBeat,channels,emptied,message};
  }
  // An FF 20 is cancelled only by another prefix or a channel voice
  // in this MTrk. Never add a dummy controller to cancel it.
  function checkPrefix(list){
    let active=false;
    for(const e of list){
      const d=e.data;
      if(d[0]<240)active=false;
      else if(e.prefix!=null||d[0]===255&&d[1]===32&&d.length>=4&&d[3]<16)active=true;
      else if(active&&(e.associated||d[0]===255&&d[1]===3)){
        const en=typeof I18n!=='undefined'&&I18n.lang==='en';
        const when=e.beat==null?'tick '+e.tick:en?'beat '+(+e.beat.toFixed(6)):'第 '+(+e.beat.toFixed(6))+' 拍';
        throw Error(en?'Track order would assign independent text or SysEx at '+when+' to a MIDI channel. Separate the parts before exporting format 1.':
          '格式 1 调整轨序后，'+when+'的独立文字或 SysEx 会被误分配通道。请先为相关声部分配独立通道。');
      }
    }
  }
  // FF 01 and FF 05 share a reading order. Reusing separate per-type
  // queues can move a surviving word into a deleted word's old position.
  // Keep the physical slots between CCs, including a CR/LF split from KAR.
  function alignWords(slots,vlq){
    const words=slots.words;
    if(!words?.length)return;
    words.sort((a,b)=>a.beat-b.beat||a.textIndex-b.textIndex);
    let i=0;
    for(let j=0;j<words.length;j++){
      const e=words[j],last=slots.length-(words.length-j);
      // Match retained bytes first when earlier entries have disappeared.
      while(i<last&&!equal(e.data,slots[i].data))i++;
      if(i===slots.length){
        e.position=slots.at(-1).position+.5+(j+1)/(2*(words.length+1));
        continue;
      }
      const old=slots[i++],data=old.payload;
      e.position=old.position;
      if(words.length-j<=slots.length-i+1||old.data[1]!==1||data.length<2||e.data[1]!==5||e.data.length!==4)continue;
      const code=data[0]===92?10:data[0]===47?13:0,next=words[j+1];
      if(code&&e.data[3]===code&&next?.data[1]===5&&
        next.data.length===data.length+1+vlq(data.length-1).length&&
        equal(next.data.slice(1-data.length),data.subarray(1))){
        next.position=old.position+.5;j++;
      }
    }
  }
  function write(doc,{format,division,at,rows,conductor,end,text,vlq,be32,be16,rawPorts,instruments,onOrderNotice}){
    const same=doc.format===format,split=format&&!doc.format;
    // Archive events are timed with the original tempo map. In particular
    // the same musical beat need not have the same SMPTE frame after edits.
    const tickOf=division===doc.division&&division<32768?tick=>tick:tick=>at(doc.toBeat(tick));
    const decode=(e,limit)=>extra.decodeText(e.payload.subarray(0,65536)).slice(0,limit);
    const previous=(e,limit)=>new TextDecoder().decode(e.payload.subarray(0,4*limit)).slice(0,limit);
    const channels=new Map(),metadata=new Map(),oversized=new Map(),ties=new Map();
    const result=doc.tracks.map(()=>({events:[],end:0})),originalBuses=new Set(),added=[];
    // Rows can be visited in first-note order, which need not agree with
    // the order of their names, lyrics or channel prefixes on the wire.
    const metaKey=(type,tick,source,e)=>type===1||type===5?'text:'+tick+':'+(source??0):
      type+':'+tick+':'+(source??'')+
      (e.prefix!=null?':'+(e.port||0)+'/'+e.prefix:'');
    const isRouted=type=>![0,2,3,6,7,81,84,88,89].includes(type);
    let position=0;
    for(const src of doc.tracks){
      src.names=[];
      for(const event of src.events){
        const {data:d,tr}=event,tick=tickOf(event.tick);
        event.position=position++;event.outputTick=tick;
        if(d[0]!==255){
          if(d[0]<240){
            src.musical=true;
            if(!doc.format)originalBuses.add((event.port||0)*16+(d[0]&15));
          }
          const group=enqueue(channels,channelKey(tr,tick,d,event.port),event);
          if(group.length===2){
            group.orders=new Map();
            for(const item of group)ties.set(item.tick,new Map());
          }else if(group.orders&&!ties.has(event.tick))ties.set(event.tick,new Map());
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
    // An edited group may have fewer messages than its source. The
    // surviving second key is not the first archived key. Count only
    // voice/SysEx messages on the same port, exactly as markTies does.
    if(ties.size){
      for(const src of doc.tracks)for(const e of src.events){
        const count=ties.get(e.tick);
        if(!count||e.data[0]===255)continue;
        const rank=(count.get(e.port)||0)+1;
        count.set(e.port,rank);
        e.wireOrder=rank+2;
      }
      for(const group of channels.values())if(group.orders)
        for(const item of group)group.orders.set(item.wireOrder,item);
    }
    // A source can name several channels with FF 20 + FF 03. Its last
    // unscoped name is a fallback only, not a rename of all those channels.
    const titleKey=(id,port,ch)=>ch==null?id:id+'/'+(port*16+ch),lastTitle=new Map();
    for(const src of doc.tracks)for(const name of src.names)
      lastTitle.set(titleKey(src.source,name.port,name.prefix),name);
    const owner=new Map(),assigned=new Set(),targets=new Map(),byPrefix=new Map();
    const instrumentOwners=new Map(),opening=new Map();
    // A named device at the head of a type 0 file belongs at the head
    // of each mapped type 1 child, even if its first packet comes later.
    if(split)for(const e of doc.tracks[0].events){
      if(e.tick)break;
      if(e.port&&e.data[0]===255&&(e.data[1]===9||e.data[1]===33))opening.set(e.port,e.data);
    }
    const append=()=>result.push({events:[],end:0})-1;
    for(const row of rows){
      const {t,midiEnd}=row,id=t.midiSource;
      const original=doc.tracks[id],index=split||!original?append():id;
      targets.set(row,index);
      if(row.reordered)result[index].reordered=true;
      if(t.keyLayer)result[index].layer=true;
      const key=titleKey(id,ports.port(t),row.ch);
      const named=lastTitle.has(key),slot=named?key:id,primary=!owner.has(slot);
      const addr=ports.port(t)*16+row.ch;
      if(split&&id===0&&!byPrefix.has(addr))byPrefix.set(addr,index);
      if(!doc.format&&!originalBuses.has(addr)&&!named){
        // A spare added to an existing type 0 file has no archived
        // header. Its inherited part name must not replace the title.
        if(t.name&&!format)added.push(row);
      }else if(!doc.format&&id===0&&!named&&instruments?.has(addr)){
        if(instruments.get(addr)&&!instrumentOwners.has(addr))instrumentOwners.set(addr,t);
      }else if(original&&primary)owner.set(slot,t);
      if(original)assigned.add(id);
      if(!original || (split&&(!named||!primary))){
        if(format&&t.name&&!t.keyLayer)result[index].events.push({tick:0,order:-1,position:-1,data:text(3,t.name,t)});
      }
      const route=ports.port(t);
      if(opening.has(route))result[index].events.push({tick:0,order:-1,position:-1,route,data:opening.get(route)});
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
      if(!src.names.length&&fallback?.name&&!split)result[id].events.push({tick:0,tr:id,part:true,order:-1,data:text(3,fallback.name,fallback)});
    }
    const defaults=new Map([[81,[255,81,3,7,161,32]],[88,[255,88,4,4,2,24,8]]]);
    function place(e,source,index){
      const d=e.data;
      let tick=at(e.beat);
      if(e.off&&!e.same)tick=Math.max(tick,at(e.off.startTime)+1);
      e.tick=tick;
      if(d[0]===255){
        const type=d[1],list=metadata.get(metaKey(type,tick,isRouted(type)?source:null,e));
        if(list&&(type===1||type===5))(list.words??=[]).push(e);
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
          if(type===4){
            const bus=e.prefix==null?doc.sole:(e.port||0)*16+e.prefix;
            const t=instrumentOwners.get(bus),label=instruments?.get(bus);
            if(t&&label&&label.midiPrefix===e.prefix&&equal(label.data,old.payload)&&
               equal(d,old.data)&&!equal(extra.captionBytes(3,t.name,t),old.payload)){
              e.data=text(3,t.name,t);e.data[1]=4;
            }
          }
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
        const group=channels.get(channelKey(source,tick,d,e.port));
        const old=group?.orders?group.orders.get(e.order):take(group);
        if(old&&group.orders)group.orders.delete(e.order);
        if(old){
          e.position=old.position;
          if(!e.explicitRelease&&release(old.data)&&code(old.data)===d[0]&&d[2]===0)e.data=old.data;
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
    queue.sort((a,b)=>a.e.beat-b.e.beat||compareOrder(a.e,b.e));
    for(const {e,index,source} of queue)place(e,source,index);
    for(const list of metadata.values())if(list.words)alignWords(list,vlq);
    const notice=format&&weave(result,at,doc);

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
      list.sort((a,b)=>a.tick-b.tick||compareOrder(a,b));
      for(let first=0,next=0;first<list.length;first=next){
        let anchored=true;
        while(next<list.length&&list[next].tick===list[first].tick)
          if(list[next++].position==null)anchored=false;
        if(anchored&&next-first>1){
          const block=list.slice(first,next).sort((a,b)=>a.position-b.position);
          if(consistent(block,list,first))for(let j=0;j<block.length;j++)list[first+j]=block[j];
        }
      }
      if(!format&&doc.format===1)list=mergeNames(list,rows,text,true);
      else if(!format&&added.length)list=mergeNames(list,added,text,false);
      if(row.reordered)checkPrefix(list);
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
    if(notice)onOrderNotice?.(notice);
    return out;
  }
  // A shared key in a flat stream is a FIFO. A type 1 reader can prefer
  // releases from the attack's source MTrk. Compare the *actual* receivers
  // of releases, including equal-tick velocity and pedal boundaries.
  const orderOn=(a,b)=>a.begin-b.begin||a.on-b.on||a.slot-b.slot||a.seq-b.seq;
  const orderUp=(a,b)=>a.stop-b.stop||a.off-b.off||a.slot-b.slot||a.seq-b.seq;
  function mismatches(notes,collisions){
    let reversed=false;
    for(let i=1;i<notes.length;i++)if(orderUp(notes[i-1],notes[i])>0){reversed=true;break;}
    if(!reversed)return false;
    const ends=notes.slice().sort(orderUp);
    let wrong=false;
    for(let i=0;i<notes.length;i++){
      const a=notes[i],b=ends[i];
      if(a.stop===b.stop&&a.release===b.release&&a.side===b.side)continue;
      collisions.add(a.n);wrong=true;
    }
    return wrong;
  }
  // Reuse the same spare for different pitches. Within one pitch choose
  // the latest compatible FIFO tail, leaving earlier tails available to
  // shorter notes. A port has at most 15 melodic lanes.
  function splitKeys(groups,limit){
    const moved=new Map();
    let depth=0;
    for(const notes of groups){
      const tails=[];
      for(const note of notes){
        let lane=-1;
        for(let k=0;k<tails.length;k++)if(orderUp(tails[k],note)<=0&&(lane<0||orderUp(tails[lane],tails[k])<0))lane=k;
        if(lane<0)lane=tails.length;
        if(lane>limit)return null;
        tails[lane]=note;
        if(lane>0)moved.set(note.n,lane-1);
        depth=Math.max(depth,lane);
      }
    }
    return {depth,moved};
  }
  // A player pairing the newest key-down first (e.g. MusicSequence) can
  // give different durations even for a perfectly FIFO-compatible file.
  // Only consider actual key occupancy, not sound sustained by the pedal.
  // Allocate an extra MTrk to a second press, keeping its original channel.
  // Release before attack at a shared tick unless the file says otherwise.
  const upBefore=(a,b)=>a.stop<b.begin||a.stop===b.begin&&a.off<=b.on;
  function layerKeys(notes,layers){
    if(notes.every((n,i)=>!i||upBefore(notes[i-1],n)))return;
    const ends=notes.slice().sort(orderUp),slots=new Map(),free=[];
    let head=0,depth=0,available=true;
    for(const key of notes){
      while(head<ends.length&&upBefore(ends[head],key)){
        const prior=ends[head];
        if(!slots.has(prior))break;
        const lane=slots.get(prior);
        if(lane)free.push(lane);else available=true;
        slots.delete(prior);head++;
      }
      const lane=available?0:free.pop()||++depth;
      slots.set(key,lane);
      if(lane){
        layers.moved.set(key.n,lane);
        if(key.n.offSource!=null||key.n.offMode!=null)layers.linked=true;
      }else available=false;
    }
  }
  // A simultaneous PC, pedal or one-shot prefix may require key A to be
  // written before key B. Promote the whole B pair if necessary. Advancing
  // by a full set of layers preserves the non-overlap of every pitch.
  function orderLayers(groups,parts,layers,at,E){
    const ties=new Map(),graph=new Map(),{moved}=layers;
    const affected=new Set(),prefixBuses=new Set();
    for(const [key,notes] of groups)
      if(notes.some(row=>moved.has(row.n)))affected.add(key>>7);
    const group=(bus,time,create)=>{
      const key=bus+':'+time;
      if(create&&!ties.has(key))ties.set(key,{first:Infinity,last:-Infinity,bus,edges:[]});
      return ties.get(key);
    };
    let width=1;
    for(const lane of moved.values())width=Math.max(width,lane+1);
    // A prefix can wait past its own tick. On a channel with CC84/88
    // preserve the order of tied keys even when there is no CC at the
    // consuming tick, and even if the CC is on a controller-only MTrk.
    for(const bus of affected)for(const {t} of parts.get(bus))for(const e of t.events){
      const tie=group(bus,at(e.beat),true);
      // Mirror messages(): ordinary release, controller, ranked events,
      // damper-held release, attack. A stored positive rank starts at 1.
      const rank=E.orderAt(e.midiOrder,e.beat)||.5;
      tie.first=Math.min(tie.first,rank);tie.last=Math.max(tie.last,rank);
      if(e.type==='cc'&&(e.number===84||e.number===88))prefixBuses.add(bus);
    }
    for(const [key,notes] of groups){
      const bus=key>>7;
      if(!affected.has(bus))continue;
      for(const row of notes){
        group(bus,row.begin,prefixBuses.has(bus))?.edges.push({row,rank:row.on});
        group(bus,row.stop,prefixBuses.has(bus))?.edges.push({row,rank:row.off});
      }
    }
    const node=row=>{
      if(!graph.has(row))graph.set(row,{row,lane:moved.get(row.n)||0,prev:0,next:[]});
      return graph.get(row);
    };
    for(const {edges,first,last,bus} of ties.values()){
      if(edges.length<2)continue;
      edges.sort((a,b)=>a.rank-b.rank||a.row.seq-b.row.seq);
      if(!prefixBuses.has(bus)&&(first>edges.at(-1).rank||last<edges[0].rank))continue;
      for(let i=1;i<edges.length;i++){
        const a=node(edges[i-1].row),b=node(edges[i].row);
        if(a===b)continue;
        a.next.push(b);b.prev++;
      }
    }
    const ready=Array.from(graph.values()).filter(v=>!v.prev);
    for(const v of ready)for(const next of v.next){
      if(next.lane<v.lane)next.lane+=Math.ceil((v.lane-next.lane)/width)*width;
      if(!--next.prev)ready.push(next);
    }
    // If two different keys must stay in opposite orders on press and
    // release, they must share a track. Keep an unresolved cycle and its
    // dependants together, without joining overlapping copies of one key.
    if(ready.length<graph.size){
      const stuck=[];
      let layer=1,conflict=false;
      for(const v of graph.values()){
        if(!v.prev)layer=Math.max(layer,v.lane+1);
        else{
          stuck.push(v);
          if(v.next.some(x=>x.lane<v.lane))conflict=true;
        }
      }
      if(conflict){
        const last=new Map();
        for(const v of stuck.sort((a,b)=>orderOn(a.row,b.row))){
          const id=v.row.key+'/'+v.row.source;
          if(last.has(id)&&!upBefore(last.get(id),v.row)){layers.orderBlocked=true;return;}
          last.set(id,v.row);v.lane=Math.max(width,layer);
        }
      }
    }
    for(const {row,lane} of graph.values()){
      if(!lane)continue;
      moved.set(row.n,lane);
      if(row.n.offSource!=null||row.n.offMode!=null)layers.linked=true;
    }
  }
  function separateKeys(plan,layers){
    // Keep controllers, metadata and track names on their original tracks.
    // A synthetic source outside the 16-bit MTrk range tells the archived
    // writer to append a row even for parts split by Program Change.
    const channels=new Map(),tracks=[],extra=[],ids=new Map();
    let next=65536;
    for(const t of plan.project.tracks){
      const ch=plan.channels.get(t);
      if(ch==null){tracks.push(t);continue;}
      const buckets=new Map(),keep=[];
      for(const n of t.notes){
        const lane=layers.moved.get(n);
        if(!lane)keep.push(n);
        else enqueue(buckets,lane,n);
      }
      const main={...t,channel:ch,notes:keep,layerSource:!!buckets.size};
      tracks.push(main);channels.set(main,ch);
      for(const [lane,notes] of buckets){
        const tag=(t.midiSource??('t'+tracks.length))+'/'+ports.port(t)+'/'+ch+'/'+lane;
        if(!ids.has(tag))ids.set(tag,next++);
        const v={...t,notes,events:[],channel:ch,midiSource:ids.get(tag),keyLayer:lane};
        extra.push(v);channels.set(v,ch);
      }
    }
    extra.sort((a,b)=>a.keyLayer-b.keyLayer);
    // Assign sources in the final physical order. Output rows can combine
    // adjacent program changes in the same layer.
    const sources=new Map();
    for(const t of extra){
      if(!sources.has(t.midiSource))sources.set(t.midiSource,65536+sources.size);
      t.midiSource=sources.get(t.midiSource);
    }
    return {...plan,channels,project:{...plan.project,tracks:tracks.concat(extra)}};
  }
  function overlap(project,channels,at,E,format=0,layers=null){
    const parts=new Map(),groups=new Map(),busy=new Map(),pedals=new Map();
    // Equal coarse releases can still differ in their CC88 low bytes.
    let lows;
    if(project.tracks.some(t=>t.events.some(e=>e.type==='cc'&&e.number===88&&e.midi2==null))){
      const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
      lows=new Map();
      for(const [e,{n,off}] of keys.prefixes(project.tracks,project))
        if(off&&e.number===88&&(!n.zeroOn||n.release))lows.set(n,e.value);
    }
    const reserve=(port,ch)=>{
      if(!busy.has(port))busy.set(port,new Set([9]));
      busy.get(port).add(ch);
    };
    for(const a of [project.meta,project.markers])for(const e of a||[])
      if(e.midiPrefix!=null)reserve(ports.port(e),e.midiPrefix);
    let ordinal=0,seq=0;
    for(const [t,ch] of channels){
      const port=ports.port(t),bus=port*16+ch,source=t.midiSource??(65535+ordinal);
      const slot=project.midiFile?source:ordinal;
      ordinal++;
      reserve(port,ch);
      if(!parts.has(bus))parts.set(bus,[]);
      parts.get(bus).push({t,source});
      for(const e of t.events)if(e.type==='cc'&&(e.number===64||e.number===66||e.number===121)){
        const key=bus+':'+at(e.beat);
        if(!pedals.has(key))pedals.set(key,{edges:[],down:new Set()});
        const lane=pedals.get(key);
        lane.edges.push(E.orderAt(e.midiOrder,e.beat));
        if(e.number!==121&&e.value>=64)lane.down.add(e.beat);
      }
      for(const n of t.notes){
        if(n.muted||n.velocity<=0)continue;
        const key=bus*128+n.midiNote;
        if(!groups.has(key))groups.set(key,[]);
        const begin=at(n.startTime),up=E.keyUp(n,project);
        const zero=n.zeroTick!=null&&Math.abs(up-n.startTime-n.zeroTick)<1e-8;
        const stop=zero?begin:Math.max(begin+1,at(up));
        groups.get(key).push({n,source,slot,seq:seq++,begin,stop,...(layers?{key}:{}),
          on:E.orderAt(n.onOrder,n.startTime)||Infinity,release:(n.release||0)*128+(lows?.get(n)||0),
          off:E.orderAt(n.offOrder,zero?n.startTime:up)||(zero?Infinity:0)});
      }
    }
    for(const {edges} of pedals.values())edges.sort((a,b)=>a-b);
    const flat=new Set(),same=new Set(),owners=new Map();
    for(const [key,notes] of groups){
      if(notes.length<2)continue;
      const bus=key>>7,bySource=new Map();
      notes.sort(orderOn);
      for(const row of notes){
        const boundaries=pedals.get(bus+':'+row.stop);
        if(boundaries){
          if(!row.off)row.off=boundaries.down.has(E.keyUp(row.n,project))?Number.MAX_SAFE_INTEGER-1:-1;
          row.side=E.upper(boundaries.edges,row.off,x=>x);
        }
        if(!bySource.has(row.source))bySource.set(row.source,[]);
        bySource.get(row.source).push(row);
      }
      const merged=!format&&mismatches(notes,flat);
      let internal=false;
      for(const list of bySource.values()){
        if(mismatches(list,same))internal=true;
        if(layers&&list.length>1)layerKeys(list,layers);
      }
      if(!merged&&!internal)continue;
      if(!owners.has(bus))owners.set(bus,{groups:[],internal:false});
      const owner=owners.get(bus);
      owner.internal||=internal;
      owner.groups.push(notes);
    }
    if(layers?.moved.size)orderLayers(groups,parts,layers,at,E);
    if(!owners.size)return null;
    const routes=[],splits=new Map(),sourceChannels=new Set(),addresses=[];
    let possible=!project.smf?.sysex?.length&&!project.smf?.orphanOffs?.length&&
      !project.tracks.some(t=>t.mpe||t.umpControls?.length||t.notes.some(n=>n.offSource!=null));
    for(const [bus,owner] of owners){
      const ch=bus&15,port=bus>>4,list=parts.get(bus),taken=busy.get(port);
      sourceChannels.add(ch);addresses.push({port,ch});
      if(ch===9||list.some(({t})=>E.kit(t))){possible=false;continue;}
      const spare=Array.from({length:16},(_,i)=>i).filter(i=>!taken.has(i));
      const sources=[...new Set(list.filter(x=>x.t.notes.some(n=>!n.muted&&n.velocity>0)).map(x=>x.source))].sort((a,b)=>a-b);
      const route=id=>{
        const to=spare.shift();
        taken.add(to);
        routes.push({id,from:ch,to,port});
        return to;
      };
      if(!owner.internal&&sources.length-1<=spare.length){
        for(const id of sources.slice(1))route(id);
      }else{
        const split=splitKeys(owner.groups,spare.length);
        if(!split?.depth){possible=false;continue;}
        const targets=Array.from({length:split.depth},()=>route(null));
        splits.set(bus,{targets,moved:split.moved});
      }
    }
    return {count:flat.size||same.size,internalCount:same.size,sourceChannels:[...sourceChannels],addresses,
      internal:!!same.size,canIsolate:!!(possible&&routes.length),routes,parts,splits};
  }
  function isolate(plan,conflict,E){
    if(!conflict?.canIsolate)throw Error('无法隔离重叠音符');
    const updates=new Map(),channels=new Map();
    for(const {port,ch} of conflict.addresses){
      const bus=port*16+ch,list=conflict.parts.get(bus).slice().sort((a,b)=>a.source-b.source);
      const split=conflict.splits.get(bus);
      if(split){
        // Keep each controller in its source, including a controls-only
        // row. Clone it once per new channel, preserving ties with notes.
        for(const {t} of list){
          const slots=[ch,...split.targets],notes=slots.map(()=>[]);
          for(const n of t.notes)notes[(split.moved.get(n)??-1)+1].push(n);
          const copies=[];
          for(const [i,channel] of slots.entries())if(notes[i].length||t.events.length)
            copies.push({...t,channel,notes:notes[i],events:t.events.slice()});
          updates.set(t,copies);
        }
      }else{
        const controls=list.flatMap(({t})=>t.events).sort(E.compare);
        const remap=new Map(conflict.routes.filter(r=>r.from===ch&&r.port===port).map(r=>[r.id,r.to]));
        const emitted=new Set();
        for(const {t,source} of list){
          const id=remap.get(source)??ch;
          updates.set(t,[{...t,channel:id,events:emitted.has(id)?[]:controls.slice()}]);
          emitted.add(id);
        }
      }
    }
    const tracks=plan.project.tracks.flatMap(t=>{
      const copies=updates.get(t);
      if(!copies){channels.set(t,plan.channels.get(t));return [t];}
      for(const v of copies)channels.set(v,v.channel);
      return copies;
    });
    // Spare channels inherit continuous controls. A one-shot prefix
    // must follow just its key, even when the CC was on a sibling MTrk.
    const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
    if([...updates.keys()].some(t=>t.events.some(keys.prefix))){
      const pairs=keys.prefixes(plan.project.tracks,plan.project),dest=new Map();
      for(const copies of updates.values())for(const t of copies)for(const n of t.notes)dest.set(n,t.channel);
      for(const [source,copies] of updates)for(const t of copies)t.events=t.events.filter(e=>
        !keys.prefix(e)||t.channel===(pairs.has(e)?dest.get(pairs.get(e).n):plan.channels.get(source)));
    }
    const meta=plan.project.meta?.map(e=>{
      if(e.midiPrefix==null)return e;
      const route=conflict.routes.find(r=>r.id===(e.source??0)&&r.port===ports.port(e)&&r.from===e.midiPrefix);
      if(!route)return e;
      return {...e,midiPrefix:route.to,...(e.type===32?{data:[route.to,...e.data.slice(1)]}:{})};
    });
    return {...plan,project:{...plan.project,tracks,meta},channels};
  }
  return {write,overlap,isolate,separateKeys,instruments,mergeNames,nameConflicts,weave,checkPrefix,compareOrder};
})();
if(typeof module!=='undefined')module.exports=SmfDocument;
