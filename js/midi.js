'use strict';

const Midi = (() => {
  const pressure=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
  const ports=typeof module!=='undefined'?require('./smf-ports'):SmfPorts;
  const Doc=typeof module!=='undefined'?require('./smf-document'):SmfDocument;
  const extra=typeof module!=='undefined'?require('./smf-extra'):SmfExtra;
  const fileEvents=(p,offs=p.smf?.orphanOffs)=>p.smf?.sysex?.length||offs?.length||p.meta?.some(e=>e.type===5)||
    p.midiFile&&(p.markers?.length||p.meta?.length||p.tempos?.length||p.meters?.length||p.midiFile.conductor);
  const mpe=typeof module!=='undefined'?require('./expression'):MPE;
  const ascii = str => [...str].map(c=>c.charCodeAt(0));
  const be16 = n => [n>>8,n&255];
  const be32 = n => [...be16(n>>>16),...be16(n&65535)];
  const vlq = n => {
    if (n<0 || n>0x0fffffff) throw Error('MIDI 事件间隔超出范围');
    const result=[n&127];
    while ((n>>>=7)) result.unshift(128|(n&127));
    return result;
  };
  const fileAssign=(tracks,source=tracks)=>ports.assign(tracks,source,assign);
  function assign(tracks,source=tracks){
    if(ports.multiple(tracks))throw Error('多个文件端口不能直接发送到同一个 MIDI 输出');
    const groups=new Map();
    for(const t of tracks)if(t.channel!=null){
      if(groups.has(t.channel)&&groups.get(t.channel)!==(t.midiGroup||0)){
        throw Error(typeof I18n!=='undefined'&&I18n.lang==='en'?
          'This MIDI 1.0 port cannot isolate multiple groups on the same channel. Use separate channels.':
          '普通 MIDI 端口无法隔离不同组的相同通道，请分配独立通道。');
      }
      groups.set(t.channel,t.midiGroup||0);
    }
    const reserved=new Set(tracks.map(t=>t.channel).filter(ch=>ch!=null));
    const free=Array.from({length:16},(_,i)=>i).filter(i=>i!==9 && !reserved.has(i));
    const result=new Map(),used=new Map(),drums=new Set();
    for(const t of tracks){
      const [bank,pg]=t.patch.split(':').map(Number);
      if(bank>16383 || pg>127)throw Error('音色编号超出标准 MIDI 范围');
      if(t.channel!=null){result.set(t,t.channel);continue;}
      if(Project.events.kit(t)){
        drums.add(pg);
        if(drums.size>1)throw Error('MIDI 第 10 通道只能同时使用一种鼓组，请先统一鼓组或导出工程');
        result.set(t,9);continue;
      }
      const shareable=!t.events?.length&&!t.umpControls?.length,part=(t.midiGroup||0)+'/'+t.patch;
      const ch=free.shift()??(shareable?used.get(part):undefined);
      if(ch==null)throw Error('超过 15 种旋律音色或没有独立通道，请分组导出或保存为工程');
      result.set(t,ch);
      if(shareable)used.set(part,ch);
    }
    const channels=new Map();
    for(const [t,ch] of result){
      let group=channels.get(ch);
      if(!group)channels.set(ch,group=[]);
      group.push(t);
    }
    for(const [ch,group] of channels){
      if(ch===9&&group.length>1&&group.some(t=>t.independentDrum&&t.channel==null))
        throw Error('独立鼓组共用第 10 通道，请单轨或分轨 ZIP 导出');
      if(new Set(group.map(t=>t.midiGroup||0)).size>1)throw Error(typeof I18n!=='undefined'&&I18n.lang==='en'?
        'MIDI 1.0 cannot combine groups on one channel.':'普通 MIDI 端口无法合并多组的同一通道。');
      // An imported program-change stream may have several editable parts.
      // Unrelated static instruments, however, cannot own one MIDI channel.
      if(new Set(group.map(t=>t.patch)).size<=1)continue;
      const changing=source.some(t=>t.channel===ch&&(t.midiGroup||0)===(group[0].midiGroup||0)&&t.events?.some(e=>e.type==='program'));
      if(!changing || group.some(t=>t.channel==null))throw Error(ch===9?
        '第 10 通道只能同时使用一种鼓组，请先统一鼓组':
        '第 '+(ch+1)+' 通道有多个音色，请在音轨设置中改为自动分配');
    }
    return result;
  }
  function preset(patch,ch,rawBank=false){
    let [bank,pg]=patch.split(':').map(Number);
    if(!rawBank && bank===128 && ch===9)bank=0;
    return [[176|ch,0,bank>>7],[176|ch,32,bank&127],[192|ch,pg]];
  }
  // A hidden part can own all program changes, bends and pedal events
  // for a shared channel. Transfer hidden events once, to an adjacent
  // surviving part in source order, so an intervening attack on another
  // MTrk stays on the correct side of a simultaneous program change.
  function projectControls(source,parts,field='events'){
    const events=new Map(parts.map(t=>[t,[]]));
    const rows=source.every(t=>t.midiSource!=null)?source.slice().sort((a,b)=>a.midiSource-b.midiSource):source;
    let owner=rows.find(t=>events.has(t));
    if(!owner)return events;
    for(const t of rows){
      if(events.has(t))owner=t;
      const list=events.get(owner);
      for(const e of t[field]||[])list.push(e);
    }
    for(const list of events.values())list.sort(Project.events.compare);
    return events;
  }
  function sharedEvents(tracks,source,field='events'){
    const events=new Map(tracks.map(t=>[t,t[field]||[]]));
    if(source===tracks)return events;
    const hidden=new Set();
    for(const t of source)if(t.channel!=null && !events.has(t) && t[field]?.length)hidden.add(mpe.key(t));
    for(const ch of hidden){
      const rows=source.filter(t=>mpe.key(t)===ch),parts=tracks.filter(t=>mpe.key(t)===ch);
      if(!parts.length)continue;
      for(const [t,list] of projectControls(rows,parts,field))events.set(t,list);
    }
    return events;
  }
  function messages(tracks,assignments=assign(tracks),source=tracks,file=false,project){
    if(ports.multiple(tracks)){
      const byTrack=new Map(),all=ports.group(source);
      for(const [id,rows] of ports.group(tracks))
        for(const row of messages(rows,assignments,all.get(id)||rows,file,project))byTrack.set(row.t,row);
      return tracks.map(t=>byTrack.get(t));
    }
    const E=Project.events,opening=new Map(),initialized=new Set();
    const controls=sharedEvents(tracks,source),pedals=new Map(),modes=E.modeIndex();
    let pairs;
    for(const t of tracks){
      const ch=assignments.get(t);
      if(!opening.has(ch))opening.set(ch,{imported:true});
      const start=opening.get(ch);
      start.imported&&=t.midiSource!=null && t.channel!=null;
      for(const e of controls.get(t)){
        modes.add(ch,e);
        if(!pairs&&pressure.prefix(e))pairs=pressure.prefixes(source,project);
        if(e.type==='program' && (!start.pc || E.compare(e,start.pc)<0))start.pc=e;
        if(e.type==='cc' && (e.number===64 || e.number===66) && e.value>=64)
          pedals.set(e.beat,(pedals.get(e.beat)||0)|(1<<ch));
      }
    }
    // An archived 9n kk 00 cannot stand in for a real 8n kk 00
    // once a low byte for release velocity has been added in the editor.
    let explicit;
    if(file&&pairs)for(const [e,r] of pairs)if(e.number===88&&r.off&&!r.n.zeroOn)
      (explicit??=new Set()).add(r.n);
    // A controller-only part can be labelled with the *last* program.
    // Choose a starting voice only from attacks preceding the first PC.
    for(const t of tracks){
      const start=opening.get(assignments.get(t)),pc=start.pc;
      if(start.patch || (pc?.beat===0 && !E.orderAt(pc.midiOrder,0)))continue;
      if(t.notes.some(n=>!n.muted && n.velocity>0 && (!pc || n.startTime<pc.beat ||
        (n.startTime===pc.beat && (E.orderAt(n.onOrder,n.startTime)||Infinity)<E.orderAt(pc.midiOrder,pc.beat)))))start.patch=t.patch;
    }
    // Keep one order for the Web MIDI port and both SMF formats. The
    // default is off / control / on, except a damper drawn exactly at
    // release, which also holds the key in the local piano roll.
    const last=Number.MAX_SAFE_INTEGER;
    const rank=(stamp,beat,otherwise)=>{
      const position=E.orderAt(stamp,beat);
      return position?2+position:otherwise;
    };
    return tracks.map(t=>{
      const ch=assignments.get(t),events=[];
      const push=(beat,order,data,extra)=>events.push({beat,order,data,...extra});
      if(!initialized.has(ch)){
        const {pc,patch,imported}=opening.get(ch),gm=ch===9?'128:0':'0:0';
        const initial=patch||(imported?gm:t.patch);
        // Preserve implicit GM defaults in SMF. A live port may still hold
        // a previous instrument, so explicitly reset it before an attack.
        if((pc?.beat!==0 || patch) && !(file && imported && initial===gm))
          for(const data of preset(initial,ch))push(0,0,data);
      }
      initialized.add(ch);
      for(const e of controls.get(t)){
        if(!file&&pairs?.orphans?.has(e))continue;
        const pair=pairs?.get(e);
        if(pair&&(!controls.has(pair.t)||pair.n.muted||pair.n.velocity<=0||
          pair.off&&modes.covers(ch,pair.n,pair.edge)))continue;
        push(e.beat,rank(e.midiOrder,e.beat,2),E.bytes(e,ch),pair&&!file?{event:e,forKey:pair.n}:{event:e});
      }
      for(const n of t.notes){
        if(n.muted || n.velocity<=0)continue;
        const key=n.midiNote,release=E.keyUp(n,project);
        const same=n.zeroTick!=null&&Math.abs(release-n.startTime-n.zeroTick)<1e-8;
        const up=same?n.startTime:release;
        push(n.startTime,rank(n.onOrder,n.startTime,last),[144|ch,key,Math.max(1,Math.round(n.velocity))],{note:n});
        if(modes.covers(ch,n,up))continue;
        push(up,rank(n.offOrder,up,same?last:pedals.get(up)&(1<<ch)?last-1:1),[(n.zeroOn&&!n.release?144:128)|ch,key,n.release||0],{off:n,same,...(explicit?.has(n)?{explicitRelease:true}:{})});
      }
      return {t,ch,events,midiEnd:t.midiEnd||0,...(t.layerSource?{reordered:true}:{})};
    });
  }
  // Rejoin *only* the parts split from one source track by Program Change.
  // Otherwise a sequencer isolating each MTrk can play later passages with
  // its default piano, or strip the shared control events on import.
  function outputTracks(tracks,format,project){
    const rows=messages(tracks,fileAssign(tracks),tracks,true,project);
    if(!format)return rows;
    const joined=new Map(),result=[];
    for(const row of rows){
      const {t,ch}=row;
      const id=t.midiSource!=null && t.channel!=null?t.midiSource+'-'+ports.port(t)+'-'+ch:null;
      if(id!=null && joined.has(id)){
        const previous=joined.get(id);
        previous.midiEnd=Math.max(previous.midiEnd,row.midiEnd);
        if(row.reordered)previous.reordered=true;
        for(const e of row.events)previous.events.push(e);
      }else{
        if(id!=null)joined.set(id,row);
        result.push(row);
      }
    }
    // Our SMF 1 reader breaks ties by source chunk. Keep that order
    // for tied controls on a shared channel even after a visual row move.
    const slots=new Map();
    result.forEach(({t,ch},i)=>{
      if(t.midiSource==null || t.channel==null)return;
      const id=16*ports.port(t)+ch;
      if(!slots.has(id))slots.set(id,[]);
      slots.get(id).push(i);
    });
    for(const indexes of slots.values()){
      if(indexes.length<2)continue;
      const rows=indexes.map(i=>result[i]);
      if(!rows.some(row=>row.events.some(m=>m.event && Project.events.orderAt(m.event.midiOrder,m.beat))))continue;
      rows.sort((a,b)=>a.t.midiSource-b.t.midiSource);
      indexes.forEach((i,j)=>result[i]=rows[j]);
    }
    return result;
  }
  const hasData=t=>t.notes.some(n=>!n.muted && n.velocity>0)||t.events?.length;
  // A file-only Note Off also consumes a velocity prefix. safeOffs
  // validates and copies the packets, so use their wire address and rank.
  function droppedPrefixes(p,safe){
    if(safe.length===p.smf.orphanOffs.length||!p.tracks.some(t=>t.events?.some(pressure.prefix)))return;
    const id=e=>[Project.events.channelKey(e),e.source,e.beat,e.order,e.key].join('/');
    const kept=new Set(safe.map(id)),drop=new Set();
    for(const [e,{orphan}] of pressure.prefixes(p.tracks,p).orphans||[])
      if(!kept.has(id(orphan)))drop.add(e);
    return drop.size?drop:null;
  }
  // This is an export projection. Keep the editable source intact for undo.
  function projectOffs(p,channels,warnings,omit=false){
    const original=p.smf?.orphanOffs;
    if(!original?.length)return p;
    const safe=omit?[]:extra.safeOffs(p,channels,extra.ticks(p,Project.clock(p)).at,Project.events);
    if(safe.length===original.length)return p;
    warnings.add(omit?'局部、混音或通道重排导出已略过孤立抬键':'已略过可能截断新音符或失去原轨的孤立抬键');
    const drop=droppedPrefixes(p,safe);
    if(drop)for(const t of p.tracks)t.events=t.events.filter(e=>!drop.has(e));
    return {...p,smf:{...p.smf,orphanOffs:safe}};
  }
  // A muted source cannot quietly become conductor data when rebuilding
  // heard tracks. Keep stand-alone conductor tracks (even with no notes)
  // and shared channel controls, but never cut a multi-packet transfer.
  function heardData(p,q,keep,warnings){
    delete q.midiFile;
    const selected=new Set(keep),present=new Set(),hidden=new Set();
    for(const t of p.tracks){
      if(t.midiSource==null)continue;
      const audible=selected.has(t)&&(!t.notes.length||t.notes.some(n=>!n.muted&&n.velocity>0));
      (audible?present:hidden).add(t.midiSource);
    }
    const en=typeof I18n!=='undefined'&&I18n.lang==='en';
    if(p.meta?.length){
      let shared=false;
      q.meta=p.meta.filter(e=>{
        if(!hidden.has(e.source)||karHeader(e))return true;
        if(!present.has(e.source))return false;
        shared=true;
        return true;
      });
      if(q.meta.length!==p.meta.length)warnings.add(en?
        'Lyrics and metadata on muted source tracks were omitted.':'已略过静音原轨上的歌词和元数据。');
      if(shared)warnings.add(en?'A source track is partly muted. Its shared metadata is included.':
        '原轨中只有部分声部静音，已保留共用的元数据。');
    }
    if(p.smf){
      const smf={...p.smf};
      delete smf.sequence;
      if(smf.sysex?.some(e=>hidden.has(e.source))){
        smf.sysex=smf.sysex.filter(e=>!hidden.has(e.source));
        if(!smf.sysex.length)delete smf.sysex;
        warnings.add(en?'SysEx on muted or partly muted source tracks was omitted.':
          '已略过静音或部分静音原轨上的 SysEx。');
      }
      if(Object.keys(smf).length)q.smf=smf;else delete q.smf;
    }
    if(keep.length!==p.tracks.length&&p.midi2?.extra?.length){
      q.midi2={ppq:p.midi2.ppq,extra:[]};
      warnings.add(en?'UMP packets without a track assignment were omitted.':'已略过无法归属到音轨的 UMP 包。');
    }
  }
  // Count adjacent MSB+LSB samples just once, at their true combined
  // level. An ordered attack between them can hear the coarse value too.
  function ccStream(group,k){
    const stream=group.flatMap(x=>x.events.filter(e=>e.type==='cc'&&(e.number===k||e.number===k+32)));
    if(!stream.some(e=>e.number===k+32))return {stream};
    const paired=new Map();
    for(const x of group)for(const n of x.notes){
      if(!n.muted&&n.velocity>0&&Project.events.orderAt(n.onOrder,n.startTime))
        stream.push({beat:n.startTime,midiOrder:n.onOrder});
    }
    stream.sort(Project.events.compare);
    let previous;
    for(const e of stream){
      if(e.number===k+32&&previous?.number===k&&previous.beat===e.beat){
        paired.set(e,previous);paired.set(previous,e);
      }
      previous=e;
    }
    return {stream:stream.filter(e=>e.type==='cc'),paired};
  }
  // Measure the actual projection after slicing, channel-control transfer
  // and visibility filtering. No samples, UMP sources or live tracks change.
  function fader(group,performers,t,level){
    let start=Infinity,rank=Infinity,first=Infinity,order=Infinity,high=0;
    const E=Project.events;
    for(const x of performers)for(const n of x.notes){
      if(n.muted||n.velocity<=0||n.startTime>start)continue;
      const at=E.orderAt(n.onOrder,n.startTime)||Infinity;
      if(n.startTime<start)rank=at;else rank=Math.min(rank,at);
      start=n.startTime;
    }
    const volumeStream=ccStream(group,7);
    let high14=0,msb=127;
    for(const e of volumeStream.stream){
      if(e.number===39)high14=Math.max(high14,msb*128+e.value);
      else{
        msb=e.value;
        if(!volumeStream.paired?.has(e))high=Math.max(high,msb);
      }
      if(e.beat>first)continue;
      const at=E.orderAt(e.midiOrder,e.beat)||0;
      if(e.beat<first)order=at;else order=Math.min(order,at);
      first=e.beat;
    }
    // A chased or explicitly set volume before the first attack wins.
    // A later, same-tick change must not erase that attack's default.
    const opening=first>start||first===start&&order>rank;
    const scale=Math.sqrt(level);
    const peak14=performers.length?high14*scale:0;
    const peak=performers.length?Math.max((opening?127:high)*scale,peak14*127/16383):0;
    return {group,performers,t,scale,opening,peak,peak14,volumeStream};
  }
  // A low-byte-only change may cross a coarse byte boundary after a
  // fader or pan shift. Reconstruct the input on the shared channel and
  // emit an extra MSB only where the target coarse byte actually changes.
  function mixPairs(group,controls,t,scale,factor,warnings,volumeStream){
    const result=new Map();
    for(const k of [7,10]){
      if(!controls.has(k))continue;
      const {stream,paired}=k===7?volumeStream:ccStream(group,k);
      if(!paired)continue;
      const [def,scale7]=controls.get(k);
      let high=def,out=null;
      const coarse=value=>Math.min(127,Math.max(0,Math.round(value)));
      for(const e of stream){
        if(e.number===k){
          high=e.value;out=coarse(scale7(high));
          continue;
        }
        const input=high*128+e.value;
        let value=k===7?input*scale*factor:input+t.pan*(t.pan<0?8192:8191);
        if(k===7&&factor<1&&input*scale>=.5)value=Math.max(1,value);
        if(value<-.5||value>=16383.5)warnings.add(typeof I18n!=='undefined'&&I18n.lang==='en'?
          'Some paired CC values were limited to 0–16383.':'部分成对 CC 数值已限制在 0–16383。');
        value=Math.min(16383,Math.max(0,Math.round(value)));
        const {midi2,...base}=e,low={...base,value:value&127};
        const next=value>>7;
        const together=paired.get(e);
        if(together){
          const {midi2,...msb}=together;
          result.set(together,[{...msb,value:next}]);
        }
        result.set(e,together||out===next?[low]:[{...base,number:k,value:next},low]);
        out=next;
      }
    }
    return result;
  }
  const mpeFiles=()=>typeof module!=='undefined'?require('./mpe-source'):MpeSource;
  function mpeSource(p,state){
    if(!p.midiFile||!p.tracks.some(t=>t.mpe))return null;
    return mpeFiles().project(p,(q,capture)=>read(extra.midiBytes(q).buffer,q.title,false,null,capture),state);
  }
  function expressionPlan(p,options={}){
    const state={};
    const original=options.mode!=='basic'&&(!options.zone||options.zone==='auto')?mpeSource(p,state):null;
    return mpeFiles().convert(p,options,original,state);
  }
  function prepareExchange(p,{mix=false,audible=false,tuning=true}={}){
    const expressionState={};
    if(!mix&&!audible)p=mpeSource(p,expressionState)||p;
    const selected=p.tracks.filter(t=>hasData(t)||t.umpControls?.length);
    const buses=Project.folders.mix(p);
    const included=t=>!audible || buses.audible(t);
    const keep=audible?selected.filter(included):selected;
    if(audible&&selected.length&&!keep.length)throw Error('没有可导出的音符或事件');
    const controls=sharedEvents(keep,selected),parameters=sharedEvents(keep,selected,'umpControls');
    if(keep.length!==p.tracks.length&&p.tracks.some(t=>t.events?.some(pressure.prefix))){
      const pairs=pressure.prefixes(p.tracks,p);
      for(const [t,events] of controls)controls.set(t,events.filter(e=>!pairs.has(e)||controls.has(pairs.get(e).t)));
    }
    const tracks=keep.map(t=>({...t,events:controls.get(t).slice(),
      ...(parameters.get(t).length?{umpControls:parameters.get(t).slice()}:{})}));
    // A muted manager can still own the expression heard by a solo member.
    // Bring only its controls into the projection, never its notes.
    const active=new Set(keep.filter(t=>t.mpe&&t.channel!==t.mpe.manager).map(t=>Project.events.bus(t)*16+t.mpe.manager));
    const includedKeys=new Set(keep.map(mpe.key));
    for(const t of selected)if(t.mpe&&active.has(mpe.key(t))&&!includedKeys.has(mpe.key(t))){
      tracks.push({...t,notes:[],events:(t.events||[]).slice()});
    }
    if(!tracks.length&&!fileEvents(p))throw Error('没有可导出的音符或事件');
    const byChannel=new Map(),warnings=new Set(p.regionWarnings||[]);
    for(const t of tracks){
      const ch=mpe.key(t);
      if(!byChannel.has(ch))byChannel.set(ch,[]);
      byChannel.get(ch).push(t);
    }
    const mixers=[];
    for(const group of byChannel.values()){
      if(group.length>1)warnings.add('同一通道上的各轨共享音色和控制器');
      if(!mix)continue;
      // A control-only MTrk has no signal through its local fader. Use
      // the sounding part for mix translation, even if it comes second.
      const performers=group.filter(x=>x.notes.some(n=>!n.muted&&n.velocity>0));
      const t=performers[0]||group[0];
      if(performers.some(x=>buses.level(x)!==buses.level(t)||['pan','roomSend','chorusSend'].some(k=>x[k]!==t[k])))throw Error(
        '第 '+(t.channel+1)+' 通道有不同的混音设置。请先分配独立通道，或保留原始事件。');
      pressure.mix(group,warnings);
      mixers.push(fader(group,performers,t,buses.level(t)));
    }
    return {p,mix,audible,tracks,keep,warnings,mixers,expressionState,tune:mix&&tuning&&tracks.some(t=>t.detune)};
  }
  function finishExchange({p,mix,audible,tracks,keep,warnings,mixers,expressionState,tune},volume){
    const bounded=value=>{
      if(value<-.5 || value>=127.5)warnings.add('部分控制值已限制在 0–127');
      return Math.max(0,Math.min(127,Math.round(value)));
    };
    const common=new Set();
    for(const {group,t,performers,scale,opening,volumeStream} of mixers){
      const controls=new Map();
      // CC7 normally controls squared amplitude. Keep positive values
      // positive when a common reduction would round an audible step to 0.
      const factor=performers.length&&volume?.balance?volume.factor:1;
      if(scale!==1||factor!==1)controls.set(7,[127,v=>{
        const value=v*scale;
        return factor<1&&value>=.5?Math.max(1,value*factor):value*factor;
      }]);
      if(t.pan)controls.set(10,[64,v=>v+t.pan*(t.pan<0?64:63)]);
      if(t.roomSend)controls.set(91,[0,v=>v+127*t.roomSend]);
      if(t.chorusSend)controls.set(93,[0,v=>v+127*t.chorusSend]);
      const first=new Set(controls.keys());
      // A common CC7 alone must not turn otherwise identical automatic
      // instruments into independent channels and exhaust the 15 GM slots.
      if(factor<1&&scale===1&&controls.size===1&&t.channel==null&&!t.events.length&&!t.umpControls?.length)
        common.add(t);
      const pairs=mixPairs(group,controls,t,scale,factor,warnings,volumeStream);
      for(const x of group)x.events=x.events.flatMap(e=>{
        if(e.type!=='cc')return e;
        if(pairs.has(e)){
          const output=pairs.get(e),k=output[0].number;
          if(!e.beat&&(k!==7||!opening))first.delete(k);
          return output;
        }
        if(!controls.has(e.number))return e;
        if(!e.beat&&(e.number!==7||!opening))first.delete(e.number);
        return {...e,value:bounded(controls.get(e.number)[1](e.value))};
      });
      for(const number of first){
        const [def,scale]=controls.get(number);
        // Preserve the traditional tick-zero placeholder before a later
        // initialization. It is silent, so never lower the whole mix for it.
        const value=number===7&&!opening&&performers.length?Math.min(127,scale(def)):scale(def);
        t.events.unshift({beat:0,type:'cc',number,value:bounded(value)});
      }
    }
    if(common.size&&tracks.length>15&&!tracks.some(t=>t.mpe||t.notes.some(n=>n.expression))){
      const view=tracks.map(t=>common.has(t)?{...t,events:[]}:t),channels=fileAssign(view);
      for(const [i,t] of tracks.entries())if(common.has(t))t.channel=channels.get(view[i]);
    }
    const prepared={...p,tracks};
    if(audible)heardData(p,prepared,keep,warnings);
    const advanced=mpe.has(prepared)?mpeFiles().convert(prepared,{mixTuning:tune},null,expressionState):null;
    for(const message of advanced?.warnings||[])warnings.add(message);
    let project=advanced?.project||prepared;
    const channels=fileAssign(project.tracks);
    if(tune)(typeof module!=='undefined'?require('./smf-tuning'):SmfTuning).apply(project.tracks,channels);
    for(const [t,ch] of channels){
      // A MIDI 1.0 projection has already dropped the original UMP groups.
      const kit=Project.events.kit(t,t.patch,!!(advanced&&p.midi2));
      if(ch===9 && !kit)warnings.add('第 10 通道会被 GM 乐器识别为鼓组');
      if(ch!==9 && kit)warnings.add('GM 播放器通常只在第 10 通道敲鼓');
    }
    project=projectOffs(project,channels,warnings,mix||audible);
    if(!tracks.length && !fileEvents(project))throw Error('没有可导出的音符或事件');
    return {project,channels,warnings:[...warnings],...(volume?{volume}:{})};
  }
  // A ZIP consists of separate files but is one mix. Find the largest
  // required CC7 once, before rounding or writing any channel.
  function exchangeMany(projects,options={}){
    const prepared=projects.map(p=>prepareExchange(p,options));
    let peak=127;
    const affected=[];
    for(const {mixers} of prepared)for(const row of mixers){
      if(Math.round(row.peak)<=127&&Math.round(row.peak14)<=16383)continue;
      peak=Math.max(peak,row.peak);
      for(const t of row.performers)affected.push({t,peak:row.peak});
    }
    const factor=127/peak;
    const volume=affected.length?{balance:options.balance!==false,factor,db:40*Math.log10(factor),affected}:null;
    return prepared.map(row=>finishExchange(row,volume));
  }
  function exchange(p,options){return exchangeMany([p],options)[0];}
  // A KAR lyric on a real first performance track follows that source
  // through muting and conversion. Leave conductor text and file tags global.
  function routeKar(p){
    if(!p.meta?.some(e=>e.type===1&&e.source==null)||!p.tracks.some(t=>t.midiSource===0))return;
    const words=extra.karWords(p);
    if(!p.meta.some(e=>e.source==null&&words.has(e)))return;
    for(const e of p.meta)if(e.source==null&&e.type===1&&
      (words.has(e)||e.data[0]===64&&[76,84,108,116].includes(e.data[1])))e.source=0;
  }
  const karHeader=e=>e.type===1&&e.data[0]===64&&/^@KMIDI KARAOKE FILE(?:\s|$)/i.test(String.fromCharCode(...e.data.slice(0,32)));
  // Compare only FF 01 events that survive the requested scope. A .mid
  // loses the .kar extension, and a cut can omit the only line separator.
  // Do not synthesize headers or delimiters to change the user's text.
  function karImpact(p,q=p,merge=false){
    if(!q.meta?.some(e=>e.type===1&&e.data.length&&e.data[0]!==64))return '';
    const words=extra.karWords(p),sources=new Set();
    for(const e of words)sources.add(e.source??0);
    const plain=q.meta.filter(e=>e.type===1),hasHeader=plain.some(karHeader);
    const expected=e=>sources.has(e.source??0)&&e.data.length&&e.data[0]!==64;
    if(!hasHeader)return plain.some(expected)?'extension':'';
    const rows=merge?plain.map(e=>({...e,source:0})):plain;
    const actual=extra.karWords({meta:rows});
    let gain=false;
    for(const [i,e] of plain.entries()){
      if(expected(e)&&!actual.has(rows[i]))return 'context';
      if(!expected(e)&&actual.has(rows[i]))gain=true;
    }
    return gain?(merge?'merge':'comments'):'';
  }
  const karConflict=p=>!!karImpact(p,p,true);
  // A text-only MTrk owns no editable instrument. A fresh type 1 file
  // needs a physical slot for its language/title tags and lyric stream.
  function lyricRows(rows,p){
    const used=new Set(rows.map(r=>r.t.midiSource)),ids=new Set();
    for(const e of p.meta||[])if((e.type===1||e.type===5)&&e.source>0&&!used.has(e.source))ids.add(e.source);
    if(!ids.size)return;
    const pending=[...ids].sort((a,b)=>a-b);
    const original=rows.splice(0);
    let i=0;
    function before(index){
      while(i<pending.length&&pending[i]<index)rows.push({
        t:{midiSource:pending[i++]},events:[],textOnly:true
      });
    }
    for(const row of original){
      if(row.t.midiSource!=null)before(row.t.midiSource);
      rows.push(row);
    }
    before(Infinity);
  }
  function write(p,format=1,options=false){
    const pattern=options===true,onOrderNotice=options?.onOrderNotice;
    let notice;
    if(format===2)return extra.writePatterns(p,read,write);
    if(mpe.has(p))p=expressionPlan(p).project;
    const tracks=p.tracks.filter(hasData);
    if(!tracks.length && !pattern && !fileEvents(p))throw Error('没有可导出的音符或事件');
    if(format!==0 && format!==1)throw Error('请选择 MIDI 0 或 1');
    const {division,at}=extra.ticks(p,Project.clock(p)),rows=outputTracks(tracks,format,p);
    // Direct writes bypass exchange. Recheck before building source maps.
    const safe=p.smf?.orphanOffs?.length?extra.safeOffs(p,fileAssign(tracks),at,Project.events):null;
    const drop=safe&&droppedPrefixes(p,safe);
    if(drop)for(const row of rows)row.events=row.events.filter(m=>!drop.has(m.event));
    if(format&&!p.midiFile)lyricRows(rows,p);
    if(!format&&ports.multiple(tracks)&&p.midiFile?.format!==0)
      throw Error('多端口工程请保留格式 1，或先合并端口');
    if(rows.length>=65535 && format)throw Error('超过 MIDI 文件的音轨数限制');
    const bytes=[...ascii('MThd'),0,0,0,6,0,format,...be16(format?rows.length+1:1),...be16(division)];
    const text=(type,name,item)=>{const b=extra.captionBytes(type,name,item);return [255,type,...vlq(b.length),...b];};
    const route=m=>m.midiPort!=null||m.midiPrefix!=null?{prefix:m.midiPrefix,port:ports.port(m),device:m.midiDevice}:{};
    const rawPorts=new Map();
    for(const e of p.meta||[])if(e.type===9&&e.midiPort>=256)rawPorts.set(e.midiPort,[255,9,...vlq(e.data.length),...e.data]);
    const directive=t=>rawPorts.get(t.midiPort)||ports.directive(t.midiPort,t.midiDevice,text);
    function chunk(events,midiEnd=0,reordered=false){
      const data=[];let last=0;
      for(const e of events){
        e.tick=at(e.beat);
        if(e.off&&!e.same)e.tick=Math.max(e.tick,at(e.off.startTime)+1);
      }
      const sorted=events.sort((a,b)=>a.tick-b.tick||Doc.compareOrder(a,b));
      const list=!format&&!pattern?Doc.mergeNames(sorted,rows,text,false):sorted;
      if(reordered)Doc.checkPrefix(list);
      for(const e of ports.stamp(list,text,rawPorts,!format)){
        data.push(...vlq(e.tick-last));
        for(const b of e.data)data.push(b);
        last=e.tick;
      }
      data.push(...vlq(Math.max(0,at(midiEnd)-last)),255,47,0);
      bytes.push(...ascii('MTrk'),...be32(data.length));
      for(const b of data)bytes.push(b);
    }
    const conductor=[];
    const timing=(type,body,item,field)=>{
      if(item[field])body.push(...extra.decode(item[field],65536));
      return {beat:item===p?0:item.beat,order:-1,ref:item[field+'At'],data:[255,type,...vlq(body.length),...body]};
    };
    for(const t of [p,...p.tempos||[]]){
      const us=Math.min(0xffffff,Math.max(1,Math.round(60000000/t.bpm)));
      conductor.push(timing(81,[us>>>16,us>>>8&255,us&255],t,'midiTempoTail'));
    }
    for(const m of [p,...p.meters||[]]){
      conductor.push(timing(88,[m.beatsPerMeasure||4,Math.log2(m.denominator),...Project.events.timingBytes(m)],m,'midiMeterTail'));
    }
    for(const m of p.markers||[])conductor.push({beat:m.beat,order:-1,associated:true,ref:m.midiTextAt,caption:!!m.midiText,...route(m),data:text(m.type||6,m.text,m)});
    // Standard MIDI has cue points but no section spans. Derive the names
    // at export so moving or renaming a section cannot leave a stale marker.
    if(p.sections?.length){
      const markerKey=(beat,name)=>at(beat)+'/'+name;
      const written=new Set((p.markers||[]).filter(m=>m.type!==7).map(m=>markerKey(m.beat,m.text)));
      for(const {start,name} of p.sections){
        const key=markerKey(start,name);
        if(!name || written.has(key))continue;
        conductor.push({beat:start,order:-1,data:text(6,name)});
        written.add(key);
      }
    }
    // Preserve raw imported signatures, including later changes. A new
    // editor score can carry its home key without manufacturing raw meta.
    if(p.key && p.key!=='C' && !p.meta?.some(m=>m.beat===0 && Project.events.signature(m))){
      conductor.push({beat:0,order:-1,data:[255,89,2,...Project.events.keyBytes(p.key)]});
    }
    const bySource=new Map(),byPrefix=new Map(),byPort=new Map();
    if(format)for(const row of rows)if(row.t.midiSource!=null){
      const source=row.t.midiSource,id=source+'/'+ports.port(row.t);
      if(!bySource.has(source))bySource.set(source,row.events);
      if(!byPort.has(id))byPort.set(id,row.events);
      byPrefix.set(id+'/'+row.ch,row.events);
    }
    function targetFor(e){
      if(e.source==null&&e.midiPrefix==null)return conductor;
      const id=(e.source??0)+'/'+ports.port(e);
      return (e.midiPrefix!=null&&byPrefix.get(id+'/'+e.midiPrefix))||
        (e.midiPort!=null&&byPort.get(id))||bySource.get(e.source)||conductor;
    }
    // A language declaration belongs with the entire lyric stream even
    // when FF 20 changes inside one tick. Keep the prefix on each word.
    const words=extra.karWords(p),lanes=new Set();
    if(words.size||p.meta?.some(karHeader))for(const e of p.meta||[]){
      if(e.source!=null&&(e.type===5||words.has(e)))lanes.add(e.source);
    }
    let textIndex=0;
    for(const m of p.meta||[]){
      // A partial export can omit a device that was present in the file.
      // Rebuild routing from the selected tracks for a fresh projection.
      if(!p.midiFile&&[9,33].includes(m.type)&&tracks.some(t=>t.midiPort))continue;
      const sameLane=(m.type===1||m.type===5)&&lanes.has(m.source);
      const dest=sameLane?bySource.get(m.source)||conductor:targetFor(m);
      const associated=![0,2,9,32,33,84,89].includes(m.type);
      const fields=m.type===9||m.type===33?{route:m.midiPort}:route(m);
      dest.push({beat:m.beat,source:m.source,associated,...fields,order:m.type===0?-3:m.type===84?-2:-1,
        ...(m.type===1||m.type===5?{textIndex:textIndex++}:{}),data:[255,m.type,...vlq(m.data.length),...m.data]});
    }
    if(safe){
      // Device playback never sees these file-only key releases.
      const target=new Map();
      if(format)for(const row of rows)if(row.t.midiSource!=null && row.t.channel===row.ch)
        target.set(row.t.midiSource*16+row.ch,row.events);
      if(!rows.length && !pattern && !fileEvents(p,safe))throw Error('没有可导出的音符或事件');
      for(const e of safe){
        const events=target.get(e.source*16+e.channel)||bySource.get(e.source)||conductor;
        events.push({beat:e.beat,source:e.source,port:ports.port(e),device:e.midiDevice,order:e.order+2,data:[(e.zeroOn?144:128)|e.channel,e.key,e.release]});
      }
    }
    // File output always uses the original F0/F7 packet bodies.
    // Keep packet boundaries, source track, status and simultaneous order.
    const runs=extra.packetRuns(p.smf?.sysex),transfers=new Map();
    for(const run of runs)for(const packet of run)transfers.set(packet,run[0]);
    for(const packet of p.smf?.sysex||[]){
      if(![240,247].includes(packet.status))throw Error('MIDI SysEx 类型有误');
      const bytes=extra.decode(packet.data),prefix=[packet.status,...vlq(bytes.length)];
      const data=new Uint8Array(prefix.length+bytes.length);
      data.set(prefix);data.set(bytes,prefix.length);
      const transfer=transfers.get(packet);
      targetFor(transfer||packet).push({beat:packet.beat,source:packet.source,associated:true,transfer,prefix:packet.midiPrefix,
        port:ports.port(packet),device:packet.midiDevice,order:packet.order+2,data});
    }
    const conflict=extra.transferConflict(runs,rows,conductor,at,Project.events);
    let end=p.midiEnd||0;
    if(p.midiFile){
      const doc=read(extra.midiBytes(p).buffer,'',false,{});
      const instruments=!doc.format?Doc.instruments(p.meta,doc.sole):null;
      const out=Doc.write(doc,{format,division,at,rows,conductor,end,text,vlq,be32,be16,rawPorts,instruments,
        onOrderNotice:info=>{notice=info;}});
      // Preserve a byte-exact pre-existing file even if its author mixed
      // messages on one output during a continued transfer.
      if(!conflict||out.length===doc.bytes.length&&out.every((b,i)=>b===doc.bytes[i])){
        if(notice)onOrderNotice?.(notice);
        return out;
      }
    }
    if(conflict){
      const range=[conflict[0],conflict.at(-1)].map(p=>+p.beat.toFixed(6)).join('–');
      throw Error(typeof I18n!=='undefined'&&I18n.lang==='en'?
        'Move events outside the SysEx on this port at beats '+range+', or clear Keep SysEx.':
        '同端口事件插入了第 '+range+' 拍的连续 SysEx。请移开事件，或取消保留 SysEx。');
    }
    // Without a source archive, a file-only packet or release can still
    // switch ports inside an editor track. Restore the part before its
    // next message instead of letting the packet retarget its notes.
    if(format){
      notice=Doc.weave(rows,at);
      chunk(conductor,end);
    }
    for(const {t,events,midiEnd,reordered,textOnly} of rows){
      if(textOnly){chunk(events,midiEnd,reordered);continue;}
      for(const e of events)if(e.data[0]<240&&e.port==null){e.port=ports.port(t);e.device=t.midiDevice;}
      if(format){
        if(t.midiPort)events.unshift({beat:0,order:-1,route:t.midiPort,data:directive(t)});
        const gs=t.patch.startsWith('128:')&&!Project.events.kit(t)&&!t.mpe;
        const key=gs?'0:'+t.patch.slice(4):t.patch;
        if(!t.keyLayer)events.unshift({beat:0,order:-1,data:text(3,t.name||Project.alias(key)?.name||t.instrument,t)});
        chunk(events,midiEnd,reordered);
      }else{
        end=Math.max(end,midiEnd);
        for(const e of events)conductor.push(e);
      }
    }
    if(!format){
      const routed=tracks.find(t=>t.midiPort);
      if(routed)conductor.unshift({beat:0,order:-1,route:routed.midiPort,data:directive(routed)});
      if(pattern && p.tracks[0]?.name)conductor.push({beat:0,order:-2,data:text(3,p.tracks[0].name)});
      chunk(conductor,end);
    }
    const out=Uint8Array.from(bytes);
    if(notice)onOrderNotice?.(notice);
    return out;
  }
  // Mark only ties whose playback depends on order. Keep these anchors
  // across a split into program parts, without tagging every note in a song.
  function markTies(raw,toBeat){
    // If a key release has no owner, retain the whole same-channel tie,
    // including a re-attack that follows it at the exact same tick.
    const down=new Uint32Array(16*128),source=new Int32Array(16),last=new Uint32Array(8*16*128);
    const managers=new Map(),members=[0,0];
    // A portamento source waits for the next attack. The high-resolution
    // velocity prefix also applies to a release. Preserve the order on
    // the consuming tick, even if the CC is earlier or in a different row.
    let pending84=0,pending88=0;
    for(let i=0,j=0;i<raw.length;i=j){
      let on=0,off=0,damper=0,sostenuto=0,marked=0;
      let seen=0,shared=0,controls=0,prefixes=0;
      let lower=members[0],upper=members[1],setup=false;
      while(j<raw.length && raw[j].tick===raw[i].tick){
        const {tr,status,a,b,packet}=raw[j++],type=status>>4,ch=status&15,bit=1<<ch;
        if(packet){marked=65535;packet.order=j-i;continue;}
        if((seen&bit) && source[ch]!==tr)shared|=bit;
        seen|=bit;source[ch]=tr;
        if(type>=10)controls|=bit;
        const offset=ch*128;
        // A repeated voice can be split between two patch rows, or one
        // occurrence can be deleted. Its ordinal distinguishes surviving
        // attacks, release velocities and controls at the same address.
        const family=type===9&&!b?8:type;
        const slot=((family-8)*16+ch)*128+(family<12?a:0);
        if(last[slot]===i+1)marked|=bit;
        last[slot]=i+1;
        if(type===9 && b){
          marked|=(pending84|pending88)&bit;
          pending84&=~bit;pending88&=~bit;
          on|=bit;down[offset+a]++;
        }
        else if(type===8 || type===9){
          marked|=(on|pending88)&bit;
          // CA-031: 9n kk 00 consumes CC88 but ignores its low bits.
          // Only that case differs from an ordinary 8n kk 00 release.
          if(type===9&&pending88&bit)raw[j-1].zeroOn=true;
          pending88&=~bit;
          off|=bit;
          if(down[offset+a])down[offset+a]--;else marked|=bit;
        }
        else{
          // A control or program following Note On must not be hoisted.
          marked|=on&bit;
          if(type===11){
            // A one-shot prefix must remain on the correct side of a
            // Note Off, including a same-tick reattack.
            if(a===84){prefixes|=bit;pending84|=bit;}
            if(a===88){prefixes|=bit;pending88|=bit;}
            if(a===121){pending84&=~bit;pending88&=~bit;}
            // RPN 6 makes controls on a different channel order-sensitive
            // too. Mark only actual manager/member ties on this file port.
            if((ch===0||ch===15)&&[6,98,99,100,101,121].includes(a)){
              if(!managers.has(ch))managers.set(ch,Project.events.state());
              const st=Project.events.apply(managers.get(ch),Project.events.fromBytes(status,a,b));
              if(a===6&&b<=15&&st.selector==='rpn'&&st.cc[101]===0&&st.cc[100]===6){
                setup=true;
                if(ch===0)lower|=members[0]=((1<<b)-1)<<1;
                else upper|=members[1]=((1<<b)-1)<<(15-b);
              }
            }
            if(Project.events.isModeRelease(a)){off|=bit;marked|=bit;down.fill(0,offset,offset+128);}
            if(a===64)damper|=bit;
            if(a===66 || a===121)sostenuto|=bit; // Reset also lifts CC66.
          }
        }
      }
      // A damper can take over a sostenuto tail only if it goes down
      // before the other pedal lifts, even with no note at that tick.
      // A later row move must not put Program Change before Bank Select.
      marked|=(shared&controls)|(off&damper)|((on|off|damper)&sostenuto);
      marked|=prefixes;
      if((controls&1)&&(seen&lower))marked|=1|(seen&lower);
      if((controls&0x8000)&&(seen&upper))marked|=0x8000|(seen&upper);
      if(setup&&(seen&0x8001)===0x8001)marked|=0x8001;
      if(!marked)continue;
      for(let k=i;k<j;k++)if(marked&(1<<(raw[k].status&15)))raw[k].midiOrder=[toBeat(raw[k].tick),k-i+1];
    }
  }
  function read(buffer,title,pattern=false,layout=null,capture=null) {
    const v=new DataView(buffer), p=Project.create(), warnings=new Set();
    if(!layout&&!capture&&pattern!==true&&extra.riff(v)){
      // payload() requires MThd at the start, so wrappers cannot nest.
      const bytes=new Uint8Array(buffer),smf=extra.payload(bytes);
      const result=read(smf.buffer,title,smf[9]===2?pattern:false);
      const sequence=result.project.smf?.sequence,archive=sequence||result.project.midiFile;
      archive[sequence?'original':'data']=extra.encode(bytes);
      archive.container='rmid';
      result.warnings.unshift(extra.rmidNotice);
      return result;
    }
    let i=0, limit=v.byteLength;
    const check=(ok,msg='文件损坏')=>{if(!ok) throw Error('MIDI · '+msg);};
    const byte=()=>{check(i<limit);return v.getUint8(i++);};
    const word=()=>byte()*256+byte(), size=()=>word()*65536+word();
    const text=n=>{check(i+n<=limit);const s=new TextDecoder().decode(new Uint8Array(buffer,i,n));i+=n;return s;};
    const variable=()=>{
      let n=0;
      for(let k=0;k<4;k++){const b=byte();n=n*128+(b&127);if(b<128)return n;}
      throw Error('MIDI 时间值异常');
    };
    check(text(4)==='MThd','缺少 MThd');
    const h=size(),fmt=word(),tracks=word(),division=word();
    check(h>=6 && h+8<=limit && fmt<=2 && tracks>0 && (fmt!==0 || tracks===1),'格式或音轨数有误');
    const tc=extra.timecode(division),ppq=tc?.rate||division;
    if(layout){
      check(fmt<=1,'原件格式有误');
      Object.assign(layout,{format:fmt,division,head:8+h,tracks:[],bytes:new Uint8Array(buffer)});
    }
    if(fmt===2)return extra.readPatterns(buffer,title,read,Number.isInteger(pattern)?pattern:0);
    if(tc)p.smf={division};
    i=8+h;
    p.title=title;
    p.tracks=[];p.ppq=tc?480:division;p.meta=[];
    // An untitled type 0 file with a single destination can describe
    // its only part without a channel prefix. Use the original addresses
    // both on import and when reconciling a later edit with the archive.
    let bytesSeen=0,sole;
    const raw=[],names=[],labels=[],channelNames=new Map(),ends=[],rests=new Map(),E=Project.events,router=ports.router();
    const tempos=new Map(),meters=new Map();
    // The editor splits channels/programs and omits conductor-only chunks.
    // Read the physical layout only on export. Never store an array of
    // duplicate events in document history or use file bytes for playback.
    const source={format:fmt,total:tracks,division:v.getUint16(12),notes:0,controls:0,timing:0,other:0};
    for(let tr=0;tr<tracks;tr++){
      limit=v.byteLength;
      let tag=text(4);
      while(tag!=='MTrk'){
        // SMF permits extra chunks identified by their length.
        const extra=size();check(i+extra+8<=limit,'未找到完整音轨');
        i+=extra;tag=text(4);warnings.add('非音轨扩展块仅用于文件往返');
      }
      const length=size();
      check(i+length<=limit);
      limit=i+length;
      const track=layout&&{source:tr,begin:i-8,end:limit,events:[]};
      if(track)layout.tracks.push(track);
      let tick=0,running,role='other',port=0,prefix;
      const route=()=>({...ports.fields(port,router.devices.get(port)),...(prefix==null?{}:{midiPrefix:prefix})});
      while(i<limit) {
        const delta=variable();
        tick+=delta;
        const start=i;
        let status=byte();
        if(status<128){i--;status=running;}
        check(status>=128);
        if(status===255){
          const type=byte(), len=variable(), next=i+len;
          check(next<=limit);
          if(type===3&&len)sole=null;
          if(type===9||type===33)port=router.route(type,new Uint8Array(buffer,i,len),port);
          if(type===32&&len&&v.getUint8(i)<16)prefix=v.getUint8(i);
          if(track){
            if(type===47){track.rest=delta>0;track.terminal=next===limit&&!len;break;}
            if(tc&&type===81&&len>=3){
              const us=v.getUint8(i)*65536+v.getUint16(i+1);
              if(us)tempos.set(tick/ppq,{beat:tick/ppq,bpm:Math.max(3.58,Math.min(6000,6e7/us))});
            }
            // Keep a name's source FF 20 association when several headers
            // at tick zero are merged into a single track.
            const edge=type===3 || len>65536?{prefix,associated:true}:
              prefix!=null&&![0,2,9,33,81,84,88,89].includes(type)?{prefix}:{};
            track.events.push({tick,tr,port,...edge,data:new Uint8Array(buffer,start,next-start),payload:new Uint8Array(buffer,i,len)});
            i=next;continue;
          }
          if(role==='other'&&(type===81||type===88||type===89))role='timing';
          const beat=tick/ppq;
          if(len>65536&&[3,6,7,81,88].includes(type))warnings.add('超长或未定义的元数据仅用于原轨导出');
          const suffix=key=>extra.suffix(buffer,i,next,start,key);
          if(type===3){
            const label=extra.caption(new Uint8Array(buffer,i,len),64);
            const bytes=label.midiText?{midiText:label.midiText}:{};
            if(prefix!=null)channelNames.set(tr+'/'+(port*16+prefix),{name:label.text,...bytes});
            else{names[tr]=label.text;labels[tr]=bytes;}
          }else if(type===81 && len>=3){
            const us=byte()*65536+word();
            check(us>0,'速度事件为零');
            const bpm=6e7/us;
            if(bpm>6000 || bpm<3.58)warnings.add('极端速度已限制');
            tempos.set(beat,{beat,bpm:Math.max(3.58,Math.min(6000,bpm)),...suffix('midiTempoTail')});
          }else if(type===88 && len>=2){
            const beatsPerMeasure=byte(),power=byte();
            const clickClocks=len>=3?byte():undefined,notated32=len>=4?byte():undefined;
            if(power<=7 && beatsPerMeasure)meters.set(beat,{beat,beatsPerMeasure,denominator:2**power,clickClocks,notated32,...suffix('midiMeterTail')});
            else warnings.add('异常拍号已跳过');
          }else if(type===6 || type===7)p.markers.push({beat,type,...(prefix==null?{}:route()),
            ...(len>65536&&start<=extra.maxOriginal?{midiTextAt:start}:{}),...extra.caption(new Uint8Array(buffer,i,len),256)});
          else if(type<128 && ![47,81,88].includes(type) && len<=65536){
            const routed=type===5 || (tr>0&&(type===1||type===4)) || ![0,1,2,4,84,89].includes(type);
            const origin=type===9||type===33?ports.fields(port,router.devices.get(port)):routed||type===1||type===4?route():{};
            p.meta.push({type,beat,data:[...new Uint8Array(buffer,i,len)],...origin,...(routed&&(tr||type!==5)?{source:tr}:{})});
            if(type===89 && !tick)p.key=E.signature(p.meta.at(-1))||p.key;
          }else if(type!==47)warnings.add('超长或未定义的元数据仅用于原轨导出');
          i=next;
          if(type===47){
            if(delta>0)rests.set(tr,beat);
            break;
          }
          continue;
        }
        if(status===240 || status===247){
          const len=variable();check(i+len<=limit);bytesSeen+=len;
          if(track){
            track.events.push({tick,tr,port,data:new Uint8Array(buffer,start,i+len-start)});
            i+=len;running=null;continue;
          }
          p.smf??={};p.smf.sysex??=[];
          check(bytesSeen<=extra.maxPacketBytes && p.smf.sysex.length<extra.maxPackets,'SysEx 附加数据过大');
          const packet={beat:tick/ppq,source:tr,...route(),status,data:extra.encode(new Uint8Array(buffer,i,len))};
          p.smf.sysex.push(packet);raw.push({tr,tick,status,packet,port});
          warnings.add('已保留 SysEx，不向设备发送');
          i+=len;running=null;continue;
        }
        check(status<240);
        running=status;prefix=undefined;
        if(!fmt&&sole!==null){
          const addr=port*16+(status&15);
          if(sole===undefined)sole=addr;
          else if(sole!==addr)sole=null;
        }
        const type=status>>4;
        const a=byte(),b=type===12||type===13?0:byte();
        check(a<128 && b<128);
        if(track){
          track.events.push({tick,tr,port,data:type===12||type===13?[status,a]:[status,a,b]});
          continue;
        }
        if(type===9&&b)role='notes';
        else if(type>9&&role!=='notes')role='controls';
        raw.push({tr,tick,status,a,b,port});
      }
      if(track)track.tick=tick;
      // FF 05 on a real first performance track has source 0. A lyric
      // on a separate conductor track remains global in partial exports.
      if(!tr&&!layout&&fmt===1&&tracks>1&&(role==='notes'||role==='controls')){
        for(const e of p.meta)if(e.type===5)e.source=0;
      }
      source[role]++;
      ends.push(tick);
      i=limit;
    }
    if(tempos.has(0)){
      const {beat,...initial}=tempos.get(0);Object.assign(p,initial);tempos.delete(0);
    }
    if(meters.has(0)){
      const {beat,...initial}=meters.get(0);Object.assign(p,initial);meters.delete(0);
    }
    p.tempos=[...tempos.values()];p.meters=[...meters.values()];
    const timing=tc?extra.remap(p,rests,E.clock):null;
    const toBeat=timing?tick=>timing.beat(tick/ppq):tick=>tick/ppq;
    if(layout)return Object.assign(layout,{toBeat,sole});
    if(!pattern && buffer.byteLength<=extra.maxOriginal)p.midiFile={format:fmt,data:extra.encode(new Uint8Array(buffer))};
    else if(!pattern)warnings.add('原件超过 16 MB，未附加原始文件');
    const nextTick=timing?beat=>timing.beat(timing.seconds(beat)+1/ppq):beat=>beat+1/ppq;
    if(!fmt)for(const [bus,description] of Doc.instruments(p.meta,sole)){
      const bytes=description?.data;
      const key='0/'+bus;
      if(channelNames.has(key))continue;
      if(!bytes){
        channelNames.set(key,{name:''});
        warnings.add('同一通道有多个乐器名称，已保留全部文字');
      }else{
        const {text,...fields}=extra.caption(Uint8Array.from(bytes),64);
        channelNames.set(key,{name:text,...fields});
      }
    }
    const states=new Map(),parts=new Map(),down=new Map(),data=new Map();
    const make=(tr,ch,patch,port)=>{
      const id=tr+'-'+(port*16+ch)+'-'+patch;
      if(!parts.has(id))parts.set(id,{tr,t:Project.track(patch,parts.size,
        {...(channelNames.get(tr+'/'+(port*16+ch))||{name:names[tr]||'',...labels[tr]}),
          channel:ch,midiSource:tr,...ports.fields(port,router.devices.get(port))})});
      return parts.get(id).t;
    };
    // MIDI channels span chunks. Preserve the original track order for ties,
    // and split separate instruments for editing while sharing channel controls.
    raw.sort((a,b)=>a.tick-b.tick);
    if(raw.some(e=>e.port)){
      const streams=new Map();
      for(const e of raw){
        if(!streams.has(e.port))streams.set(e.port,[]);
        streams.get(e.port).push(e);
      }
      for(const stream of streams.values())markTies(stream,toBeat);
    }else markTies(raw,toBeat);
    if(extra.mixedTransfers(p.smf?.sysex,raw))warnings.add('同一端口的连续 SysEx 中夹有其他消息，请检查原文件的发送顺序');
    for(const {tr,tick,status,a,b,midiOrder,packet,port,zeroOn} of raw){
      if(packet)continue;
      const type=status>>4,ch=status&15,bus=port*16+ch,beat=toBeat(tick);
      if(!states.has(bus))states.set(bus,E.state());
      const c=states.get(bus);
      const e=E.fromBytes(status,a,b);
      if(e){
        if(midiOrder)e.midiOrder=midiOrder;
        // Some sequencers use a channel mode command in place of
        // individual note-offs. All Notes Off still obeys the pedal.
        // All Sound Off also cuts already released tails in the lane.
        if(e.type==='cc' && E.isModeRelease(a)){
          for(let k=0;k<128;k++){
            const id=bus+'-'+k;
            const q=down.get(id);
            if(!q)continue;
            for(const {n} of q){
              n.endTime=Math.max(nextTick(n.startTime),beat);
              if(n.startTime===beat)n.zeroTick=n.endTime-beat;
              n.offMode=a;
              if(midiOrder)n.offOrder=midiOrder;
            }
            down.delete(id);
          }
        }
        E.apply(c,e);
        const id=tr+'-'+bus;
        if(!data.has(id))data.set(id,{tr,ch,port,events:[]});
        data.get(id).events.push({beat,...e});continue;
      }
      const key=bus+'-'+a;
      if(type===9 && b>0){
        const t=make(tr,ch,E.programKey(ch,c),port);
        const n={midiNote:a,velocity:b,startTime:beat};
        if(midiOrder)n.onOrder=midiOrder;
        t.notes.push(n);
        if(!down.has(key))down.set(key,[]);
        down.get(key).push({tr,n});
      }else if(type===8 || type===9){
        // Prefer same-track counterparts when two tracks share a channel.
        const q=down.get(key);
        const item=q?.length?q.splice(Math.max(0,q.findIndex(x=>x.tr===tr)),1)[0]:null;
        if(item){
          item.n.endTime=Math.max(nextTick(item.n.startTime),beat);
          if(item.n.startTime===beat)item.n.zeroTick=item.n.endTime-beat;
          if(item.tr!==tr)item.n.offSource=tr;
          if(midiOrder)item.n.offOrder=midiOrder;
          if(b)item.n.release=b;
          if(zeroOn)item.n.zeroOn=true;
        }else{
          p.smf??={};p.smf.orphanOffs??=[];
          check(p.smf.orphanOffs.length<extra.maxPackets,'孤立抬键数量过多');
          p.smf.orphanOffs.push({beat,source:tr,channel:ch,...ports.fields(port,router.devices.get(port)),key:a,release:b,order:midiOrder[1],...(type===9?{zeroOn:true}:{})});
          warnings.add('孤立抬键仅保留在文件中，不参与播放');
        }
      }
    }
    for(const q of down.values())for(const {tr,n} of q){
      n.endTime=Math.max(nextTick(n.startTime),toBeat(ends[tr]));warnings.add('缺少抬键的音符已在轨尾结束');
    }
    const index=new Map();
    for(const {tr,t} of parts.values()){
      const id=tr+'-'+(ports.port(t)*16+t.channel);
      if(!index.has(id))index.set(id,t);
    }
    for(const [id,{tr,ch,port,events}] of data){
      const c=states.get(port*16+ch);
      const t=index.get(id)||make(tr,ch,E.programKey(ch,c),port);
      t.events=events;
    }
    for(const e of p.smf?.orphanOffs||[]){
      const id=e.source+'-'+(ports.port(e)*16+e.channel);
      if(!index.has(id)&&!data.has(id))e.detached=true;
    }
    p.tracks=[...parts.values()].sort((a,b)=>a.tr-b.tr).map(x=>x.t);
    // Store only genuine trailing silence. An ordinary zero-delta EOT
    // must not force a fixed length after shortening the last note.
    let musicEnd=0;
    for(const t of p.tracks){
      if(rests.has(t.midiSource))t.midiEnd=rests.get(t.midiSource);
      musicEnd=Math.max(musicEnd,t.midiEnd||0,t.events.at(-1)?.beat||0);
      for(const n of t.notes)musicEnd=Math.max(musicEnd,n.endTime);
    }
    // Format 1 can carry the loop end solely on its conductor track.
    for(const beat of rests.values())if(beat>musicEnd)p.midiEnd=Math.max(beat,p.midiEnd||0);
    if(p.midiFile&&!p.tracks.length&&!p.smf?.orphanOffs?.length)p.midiFile.conductor=true;
    check(p.tracks.length||fileEvents(p)||pattern,'未找到音符');
    if(!p.tracks.length)p.tracks.push(Project.track('0:0',0,{name:names[0]||'',...labels[0]}));
    if(fmt===1&&tracks>1)routeKar(p);
    const projectOrigin=capture?.(p);
    mpe.restore(p,warnings);
    return {project:Project.parse(p,title),...(projectOrigin?{origin:projectOrigin(p)}:{}),warnings:[...warnings],source,...(pattern?{patternName:names[0]}:{})};
  }
  const overlaps=(plan,format=0,layers)=>Doc.overlap(plan.project,plan.channels,
    extra.ticks(plan.project,Project.clock(plan.project)).at,Project.events,format,layers);
  const isolate=(plan,conflict=overlaps(plan))=>Doc.isolate(plan,conflict,Project.events);
  const selectSequence=(p,index)=>extra.select(p,index,read,Project.parse);
  return {read,write,routeKar,karHeader,karImpact,karConflict,supportsOrderNotice:true,exchange,exchangeMany,expressionPlan,overlaps,isolate,separateKeys:Doc.separateKeys,nameConflicts:Doc.nameConflicts,assign,fileAssign,ports,messages,preset,projectControls,selectSequence,original:extra.original};
})();
if(typeof module!=='undefined') module.exports=Midi;
