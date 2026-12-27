'use strict';

// Half-open ranges in quarter notes. Keep all edits on a separate projection:
// a channel can have controller data on a track the user did not select.
const MidiRegion=(()=>{
  const local=typeof module!=='undefined',P=local?require('./project'):Project,E=P.events;
  const M=local?require('./midi'):Midi,X=local?require('./expression'):MPE;
  const links=local?require('./clip-links'):ClipLinks;
  const keys=local?require('./key-pressure'):KeyPressure;
  const extra=local?require('./smf-extra'):SmfExtra;
  const eps=1e-8,limit=1e7;
  const copy=obj=>typeof structuredClone==='function'?structuredClone(obj):JSON.parse(JSON.stringify(obj));
  const has=t=>t.notes.some(n=>!n.muted&&n.velocity>0)||t.events.length>0||!!t.umpControls?.length;
  const clip=(n,a,b)=>Math.max(a,Math.min(b,n));
  const channel=E.channelKey;
  const managerKey=t=>E.bus(t)*16+t.mpe.manager;
  const stamp=(e,k,from,to)=>{
    const index=E.orderAt(e[k],from);
    if(index)e[k]=[to,index];else delete e[k];
  };
  function bounds(notes){
    let start=Infinity,end=0;
    for(const n of notes){start=Math.min(start,n.startTime);end=Math.max(end,n.endTime);}
    return {start,end};
  }
  function duration(p){
    let end=p.midiEnd||0;
    for(const t of p.tracks){
      for(const n of t.notes)end=Math.max(end,n.endTime);
      for(const e of t.events)end=Math.max(end,e.beat);
      for(const e of t.umpControls||[])end=Math.max(end,e.beat);
      end=Math.max(end,t.midiEnd||0);
    }
    return end;
  }
  function bars(p,number){
    if(!Number.isInteger(number)||number<1)throw Error('小节编号无效');
    const map=P.clock(p),m=map.meters[E.upper(map.meters,number,'first')-1];
    return m.beat+(number-m.first)*m.bar;
  }
  function groups(p,tracks){
    const buckets=new Map(),managers=new Map();
    for(const t of p.tracks)if(tracks.has(t)){
      const key=channel(t);
      if(!buckets.has(key))buckets.set(key,{parts:[],events:[],parameters:[],source:[],key});
      buckets.get(key).parts.push(t);
    }
    for(const t of p.tracks){
      if(t.mpe&&t.channel===t.mpe.manager){
        if(!managers.has(channel(t)))managers.set(channel(t),[]);
        managers.get(channel(t)).push(t);
      }
      const group=buckets.get(channel(t));
      if(!group)continue;
      group.source.push(t);
      for(const e of t.events){
        group.events.push(e);
        if(keys.prefix(e))group.hasPrefix=true;
      }
      for(const e of t.umpControls||[])group.parameters.push(e);
    }
    for(const g of buckets.values()){
      const member=g.parts.find(t=>t.mpe&&t.channel!==t.mpe.manager);
      const master=member&&managers.get(managerKey(member));
      if(master){
        if(buckets.has(managerKey(member))){
          buckets.get(managerKey(member)).hasMembers=true;
          // The manager gets its own output track. It still contributes to
          // the member's sounding duration during the cut.
          g.playback=master.flatMap(t=>t.events).concat(g.events).sort(E.compare);
        }else{
          // A manager's one-shot packets never address member keys.
          const shared=master.map(t=>t.events.some(keys.prefix)?{...t,events:t.events.filter(e=>!keys.prefix(e))}:t);
          g.source.push(...shared);
          g.events=shared.flatMap(t=>t.events).concat(g.events);
          g.parameters=master.flatMap(t=>t.umpControls||[]).concat(g.parameters);
        }
      }
      if(g.hasPrefix)g.pairs=keys.prefixes(g.source,p);
      g.events.sort(E.compare);
      g.parameters.sort(E.compare);
    }
    return [...buckets.values()];
  }
  function shell(t){
    const {notes,events,clips,takes,umpControls,...rest}=t;
    return {...copy(rest),notes:[],events:[],clips:[]};
  }
  function eventAt(e,beat){
    const out={...e,beat};stamp(out,'midiOrder',e.beat,beat);
    return out;
  }
  function mapped(n,map,expressionEnd=Infinity){
    const out=copy(n),up=E.keyUp(n);
    out.startTime=map(n.startTime);out.endTime=map(n.endTime);
    if(out.tail)out.tail=Math.max(0,out.endTime-map(up));
    stamp(out,'onOrder',n.startTime,out.startTime);
    stamp(out,'offOrder',up,map(up));
    return X.remapNote(n,out,map,n.startTime,expressionEnd);
  }
  // Apply the same transformation once to the key, release, and normalized
  // points. The caller has already discarded attacks removed by the splice.
  function timeNote(n,d){
    const crossing=n.startTime<d.start&&n.endTime>d.start;
    const cut=crossing&&d.insert&&!d.hold,trim=cut||crossing&&!d.insert&&n.endTime<=d.end;
    const map=cut?b=>Math.min(b,d.start):d.move;
    let source=n;
    if(n.expression&&crossing&&!d.insert&&!trim){
      const before=[],after=[],held=new Map();
      const key=x=>x.type+'/'+(x.number??'');
      for(const x of n.expression.points){
        const at=X.time(n,x);
        if(at<d.start-eps)before.push(x);
        else if(at<d.end-eps){
          if(x.type==='manage'&&(x.value&1))held.clear();
          held.set(key(x),x);
        }else{
          if(Math.abs(at-d.end)<eps){
            if(x.type==='manage'&&(x.value&1))held.clear();
            held.delete(key(x));
          }
          after.push(x);
        }
      }
      const carried=[...held.values()].map(({midiOrder,chased,...x})=>X.placed(n,x,d.end));
      source={...n,expression:{...n.expression,points:before.concat(carried,after)}};
    }
    const out=mapped(source,map,trim?d.start:Infinity);
    if(out.expression&&!out.expression.points.length)delete out.expression;
    return out;
  }
  function timeParameters(events,d){
    if(d.insert)return events.map(e=>eventAt(e,d.move(e.beat)));
    const prior=events.filter(e=>e.beat<d.start);
    const changed=X.parameterHistory(events.filter(e=>e.beat>=d.start),d.end);
    // Unmarked chase values precede any unchanged, explicitly ordered body.
    const carry=changed.map(({midiOrder,...e})=>({...e,beat:d.start}));
    const next=events.filter(e=>e.beat>=d.end).map(e=>eventAt(e,d.move(e.beat)));
    return prior.concat(carry,next);
  }
  function trimMarks(rows,start,end){
    const out=[];
    for(const r of rows||[]){
      const a=Math.max(r.start,start),b=Math.min(r.end,end);
      if(b-a>=1/480)out.push({...copy(r),start:a-start,end:b-start});
    }
    return out;
  }
  // Keep the declaration that makes timed FF 01 text a lyric in an excerpt.
  const {karHeader}=M;
  function declarations(p,start,end){
    if(!start||!p.meta?.length||(!p.meta.some(karHeader)&&p.midiFile?.container!=='kar'&&
        p.smf?.sequence?.container!=='kar'))return [];
    const words=extra.karWords(p),sources=new Set();
    for(const e of p.meta)if(e.beat>=start&&e.beat<end&&(words.has(e)||e.type===5))sources.add(e.source??0);
    if(!sources.size)return [];
    const roots=new Set(p.meta.filter(karHeader).map(e=>e.source??0));
    return p.meta.filter(e=>e.beat<start&&e.type===1&&e.data[0]===64&&
      (karHeader(e)||[76,84,108,116].includes(e.data[1])&&(sources.has(e.source??0)||roots.has(e.source??0))))
      .map(e=>({...copy(e),beat:0}));
  }
  // A projection cannot carry another track's lyrics, an embedded SMF-2
  // source, or half a continued F0/F7 or UMP transfer. Keep the time base.
  function restrict(p,q,selected,slice){
    const sources=new Set([...selected].map(t=>t.midiSource).filter(i=>i!=null));
    if(q.meta){
      // A lyric-only MTrk has no selectable instrument. Keep it distinct
      // from the conductor, but never restore a hidden performance owner.
      const owners=new Set(p.tracks.map(t=>t.midiSource));
      const words=extra.karWords(p),lyrics=new Set();
      for(const e of p.meta||[])if((e.type===5||words.has(e)||karHeader(e))&&!owners.has(e.source))lyrics.add(e.source);
      q.meta=q.meta.filter(e=>e.source==null||sources.has(e.source)||karHeader(e)||
        (e.type===1||e.type===5)&&lyrics.has(e.source));
    }
    const warnings=[],complete=!slice&&p.tracks.every(t=>selected.has(t));
    if(p.smf){
      const smf=p.smf.division?{division:p.smf.division}:{};
      if(p.smf.orphanOffs?.length)warnings.push(typeof I18n!=='undefined' && I18n.lang==='en'?'Unmatched Note Off':'孤立抬键');
      if(p.smf.sysex?.length){
        const hidden=new Set(p.tracks.filter(t=>!selected.has(t)).map(t=>t.midiSource));
        const packets=complete?p.smf.sysex:slice?[]:p.smf.sysex.filter(e=>sources.has(e.source)&&!hidden.has(e.source));
        if(packets.length)smf.sysex=copy(packets);
        if(packets.length<p.smf.sysex.length)warnings.push('SysEx');
      }
      if(Object.keys(smf).length)q.smf=smf;
    }
    if(p.midi2){
      q.midi2=complete?copy(p.midi2):{ppq:p.midi2.ppq,extra:[]};
      if(!complete&&p.midi2.extra?.length)warnings.push('UMP');
    }
    if(warnings.length){
      const en=typeof I18n!=='undefined'&&I18n.lang==='en';
      Object.defineProperty(q,'regionWarnings',{value:[warnings.join(' / ')+(en?
        ' packets outside this selection or with uncertain scope were omitted.':
        ' 已排除超出选区或归属不明的附加数据。')]});
    }
    return q;
  }
  function conductor(p,start,end,selected=new Set(p.tracks)){
    const map=P.clock(p),meter=map.meter(start);
    const entries=(xs,strict=false)=>(xs||[]).filter(x=>(strict?x.beat>start:x.beat>=start)&&x.beat<end)
      .map(x=>({...copy(x),beat:x.beat-start}));
    const q={...P.create(),title:p.title,tracks:[],ppq:p.ppq,key:map.signature(start).key,bpm:map.tempo(start).bpm,
      beatsPerMeasure:meter.beatsPerMeasure,denominator:meter.denominator,
      tempos:entries(p.tempos,true),meters:entries(p.meters,true),markers:entries(p.markers),meta:declarations(p,start,end).concat(entries(p.meta)),
      sections:trimMarks(p.sections,start,end),midiEnd:end-start};
    if(meter.clickClocks!=null)q.clickClocks=meter.clickClocks;
    if(meter.notated32!=null)q.notated32=meter.notated32;
    if(!start)for(const name of ['clickClocks','notated32'])if(p[name]!=null)q[name]=p[name];
    if(start>0&&!q.meta.some(m=>!m.beat&&E.signature(m)))q.meta.unshift({type:89,beat:0,data:E.keyBytes(q.key)});
    if(p.chords)q.chords=trimMarks(p.chords,start,end);
    if(p.folders)q.folders=copy(p.folders);
    return restrict(p,q,selected,true);

  }
  // Reproduce parameter values, rather than chasing CC6 on its own. RPN and
  // NRPN can share data-entry bytes but have independent selected parameters.
  function chase(events,start,base,carry=[],previousEnd=Infinity){
    const state=E.state(true),opaque=new Map(),unresolved=new Set(),first=[];
    const set=new Set([6,38,84,88,96,97,98,99,100,101]);
    const changed=new Set();
    let pedal=null,sequence=0,reset;
    for(const e of events){
      if(e.beat>=start)break;
      const k=e.number,v=e.value;
      // The preceding selected span is still sounding on this channel.
      // A reset or return to zero in the omitted gap must reach it too.
      if(e.beat>=previousEnd){
        if(e.type==='cc'&&k===121){reset=e;changed.clear();}
        if(e.type==='bend'||e.type==='pressure')changed.add(e.type);
      }
      if(e.type==='cc'){
        if(k===66&&v>=64&&!(state.cc[66]>=64))pedal=e;
        if(k===121||k===66&&v<64)pedal=null;
        if([6,38,96,97].includes(k)&&state.selector&&!E.nativeStep(e)){
          const [hi,lo]=state.selector==='nrpn'?[99,98]:[101,100];
          const a=state.cc[hi],b=state.cc[lo];
          if(a!=null&&b!=null&&!(hi===101&&a===0&&b<=2)&&!(a===127&&b===127)){
            const key=hi+'/'+a+'/'+b;
            if(k===6){
              // A new absolute value supersedes every previous LSB and
              // relative edit of this parameter, including a stale orphan.
              opaque.delete(key);
              opaque.set(key,[[hi,a],[lo,b],[k,v]]);
              unresolved.delete(key);
            }else if(!opaque.has(key))unresolved.add(key);
            else{
              const data=opaque.get(key);
              if(k===38&&data.at(-1)[0]===38)data.pop();
              data.push([k,v]);
            }
          }
        }
      }
      E.apply(state,e);
    }
    const precise=X.precisionBefore(events,start);
    const send=e=>first.push(precise({...e,beat:0,midiOrder:[0,++sequence]}));
    const cc=(number,value)=>send({type:'cc',number,value});
    const patch=(st,t=base)=>{
      if(st.program!=null)return st.bank+':'+st.program;
      return E.kit(t) && t.patch.startsWith('128:')?'0:'+t.patch.slice(4):t.patch;
    };
    let active;
    function preset(key){
      if(active===key)return;
      const [bank,program]=key.split(':').map(Number);
      cc(0,bank>>7);cc(32,bank&127);send({type:'program',value:program});active=key;
    }
    // Before the first imported PC, the controls-only row can describe
    // a later instrument. Its pending bank is restored after the seed.
    const implicit=state.program==null && base.midiSource!=null && events.some(e=>e.type==='program');
    const current=implicit?'0:0':patch(state);
    if(reset)cc(121,reset.value);
    preset(current);
    for(const [number,value] of Object.entries(state.cc)){
      const k=+number;
      if(value!=null&&k<120&&k!==0&&k!==32&&k!==66&&!set.has(k))cc(k,value);
    }
    for(const [k,v] of E.resumeParameters(state,{packets:opaque.values()}))cc(k,v);
    for(const type of ['bend','pressure']){
      const event=precise({type,value:state[type]});
      if(event.value||event.midi2!=null||changed.has(type))send(event);
    }
    for(const [k,v] of Object.entries(state.poly))send({type:'poly',number:+k,value:v});
    // A sostenuto press captures only keys down when it went down. Give
    // resumed notes their original patches before chasing the current patch.
    const captured=({n})=>pedal && (n.startTime<pedal.beat||n.startTime===pedal.beat&&
      (E.orderAt(n.onOrder,n.startTime)||Infinity)<E.orderAt(pedal.midiOrder,pedal.beat))&&
      (E.keyUp(n)>pedal.beat||E.keyUp(n)===pedal.beat&&
        (E.orderAt(n.offOrder,pedal.beat)||Infinity)>=E.orderAt(pedal.midiOrder,pedal.beat));
    function attack(a){
      preset(patch(a.onset,a.t));
      if(a.velocity!=null)cc(88,a.velocity);
      a.out.onOrder=[0,++sequence];
    }
    carry.sort((a,b)=>a.n.startTime-b.n.startTime||a.n.midiNote-b.n.midiNote);
    for(const a of carry)if(captured(a))attack(a);
    if(state.cc[66]!=null)cc(66,state.cc[66]);
    for(const a of carry)if(!captured(a))attack(a);
    preset(current);
    // Bank Select after the last Program Change is pending for the next one.
    if(state.cc[0]!=null&&state.cc[0]!==state.bank>>7)cc(0,state.cc[0]);
    if(state.cc[32]!=null&&state.cc[32]!== (state.bank&127))cc(32,state.cc[32]);
    return {events:first,state,sequence,unresolved:unresolved.size};
  }
  function sliceChannel(q,g,targets,start,end,origin,notes,ppq,previousEnd){
    const gate=end-start,offset=start-origin,body=[],carry=[],boundary=[];
    const curve=g.curve??=E.lane(g.playback||g.events);
    const included=g.pairs?.size?new Map():null,pending=[];
    const endPoint=beat=>beat-origin;
    let owns=false;
    for(const t of g.parts){
      const target=targets.get(t);
      for(const n of t.notes){
        if(notes&&!notes.has(n)||n.startTime>=end||n.endTime<=start)continue;
        const sounding=curve.soundingEnd(n);
        if(sounding<=start)continue;
        const up=E.keyUp(n),first=Math.max(start,n.startTime),last=Math.min(sounding,end);
        if(last<=first)continue;
        const out=copy(n);
        out.startTime=endPoint(first);out.endTime=endPoint(last);
        X.remapNote(n,out,endPoint,first,last===n.endTime?end:last);
        // If the cut begins in a pedal tail, trigger a short key and leave
        // the actual release to the chased pedal rather than losing the tail.
        const release=Math.min(last,up>first?up:first+1/ppq);
        delete out.tail;
        if(release<last-eps)out.tail=last-release;
        if(first===n.startTime)stamp(out,'onOrder',first,out.startTime);else delete out.onOrder;
        if(release===up){
          const wire=keys.wireUp(n);
          stamp(out,'offOrder',wire,endPoint(wire));
        }else delete out.offOrder;
        if(first===start&&n.startTime<start)carry.push({n,out,t,onset:curve.at(n.startTime,n.onOrder)});
        else if(first===start)boundary.push(out);
        target.notes.push(out);owns=true;included?.set(n,out);
      }
    }
    if(carry.length&&included){
      const held=new Map(carry.map(a=>[a.n,a]));
      for(const [e,{n,off}] of g.pairs)if(e.number===88&&!off&&held.has(n))held.get(n).velocity=e.value;
    }
    const deferred=new Map();
    const retrigger=included&&carry.some(({n})=>E.keyUp(n)<=start);
    for(const e of g.events){
      const pair=g.pairs?.get(e);
      if(g.pairs?.orphans?.has(e))continue;
      if(pair){
        const {n,off,edge}=pair,out=included.get(n);
        if(!out||edge<start||edge>end)continue;
        // Re-send a prefix excluded by the left cut on the real edge,
        // never on a resumed note. Keep a chain of updates in order.
        const bit=off?2:1;
        // The extra one-tick key-up used for a pedal tail can consume
        // an in-range CC88. Keep the actual velocity with its own key.
        if(e.beat<start||deferred.get(n)&bit||retrigger&&e.number===88&&e.beat<=start+1/ppq){
          deferred.set(n,(deferred.get(n)||0)|bit);
          pending.push({e,t:targets.get(pair.t),n:out,off,anchor:true});
          continue;
        }
      }
      // The half-open range still carries an included key's Note Off.
      if(e.beat>=start&&(e.beat<end||e.beat===end&&pair?.off))body.push(eventAt(e,e.beat-start));
    }
    const parameters=g.parameters.filter(e=>e.beat>=start&&e.beat<end).map(e=>eventAt(e,e.beat-start));
    if(!owns&&!body.length&&!parameters.length&&!g.hasMembers)return;
    const target=targets.get(g.parts[0]);
    const need=start>0 && (g.events[0]?.beat<start||carry.length&&g.events[0]?.beat===start);
    // No controllers means a static patch. Keep its channel reusable, even
    // in a project with more than 15 tracks sharing the same instrument.
    const prior=need?chase(g.events,start,g.parts[0],carry,previousEnd):{events:[],sequence:0,state:E.state()};
    if(prior.unresolved){
      const warning=typeof I18n!=='undefined'&&I18n.lang==='en'?
        'Some earlier RPN/NRPN steps or low bytes have no known absolute value. Expand the selection to include Data Entry MSB (CC6).':
        '选区前的部分 RPN/NRPN 增减或低位缺少绝对值，未在起点重发。可从相应的数据高位 CC6 开始选择。';
      if(!q.regionWarnings)Object.defineProperty(q,'regionWarnings',{value:[]});
      if(!q.regionWarnings.includes(warning))q.regionWarnings.push(warning);
    }
    const history=X.parameterHistory(g.parameters,start).map((e,i)=>({...e,beat:0,midiOrder:[0,i+1]}));
    if(history.length){
      for(const e of prior.events)e.midiOrder[1]+=history.length;
      for(const {out} of carry)if(out.onOrder)out.onOrder[1]+=history.length;
      prior.sequence+=history.length;
    }
    if(g.parts.length>1&&(prior.sequence&&carry.length||body.some(e=>e.midiOrder))){
      // SMF 1 has no cross-track event order. Only coalesce this channel's
      // export chunks when attacks must interleave with same-tick controls.
      // The editable tracks and per-track ZIP projections remain separate.
      const key=g.parts[0].midiSource??0;
      for(const t of g.parts)targets.get(t).midiSource=key;
    }
    if(prior.sequence){
      // Dense ranks keep valid uint32 anchors even when the source uses
      // 0xffffffff. Preserve equal-order ties and original relative order.
      const ties=[];
      for(const e of [...body,...parameters])if(!e.beat)ties.push([e,'midiOrder',0]);
      for(const n of boundary){
        if(n.onOrder)ties.push([n,'onOrder',offset]);
        if(n.zeroTick!=null&&E.orderAt(n.offOrder,offset))ties.push([n,'offOrder',offset]);
        for(const x of n.expression?.points||[])if(x.at===0&&x.midiOrder)ties.push([x,'midiOrder',offset]);
      }
      const ranks=[...new Set(ties.map(([e,key,at])=>E.orderAt(e[key],at)))].sort((a,b)=>a-b);
      const index=new Map(ranks.map((rank,i)=>[rank,prior.sequence+1+i]));
      for(const [e,key,at] of ties)e[key]=[at,index.get(E.orderAt(e[key],at))];
    }
    const state=prior.state;
    for(const e of body)E.apply(state,e);
    for(const number of [64,66,67])if(state.cc[number]>=64)body.push({beat:gate,type:'cc',number,value:0});
    for(const e of [...prior.events,...body])target.events.push(eventAt(e,e.beat+offset));
    for(const a of carry)if(a.out.onOrder)a.out.onOrder[0]=offset;
    keys.place(q,pending);
    if(history.length||parameters.length){
      target.umpControls??=[];
      for(const e of [...history,...parameters])target.umpControls.push(eventAt(e,e.beat+offset));
    }
    return true;
  }
  function cut(p,{tracks=p.tracks,start=0,end=duration(p),notes=null}={}){
    if(!Number.isFinite(start)||start<0||!Number.isFinite(end)||end<=start||end>limit)throw Error('请先选择有效的时间范围');
    const requested=new Set(tracks),chosen=notes==null?null:new Set(notes);
    if(chosen)for(const t of requested)if(!t.notes.some(n=>chosen.has(n)))requested.delete(t);
    const q=conductor(p,start,end,requested),targets=new Map();
    for(const t of p.tracks)if(requested.has(t)){
      const target=shell(t);target.midiEnd=end-start;target.clips=trimMarks(t.clips,start,end);
      targets.set(t,target);q.tracks.push(target);
    }
    for(const g of groups(p,requested))sliceChannel(q,g,targets,start,end,start,chosen,p.midi2?.ppq>32767&&p.ppq===32767?p.midi2.ppq:p.ppq||480);
    if(!q.tracks.some(has))throw Error('没有可导出的音符或事件');
    return q;
  }

  function pick(p,tracks,preview=false){
    const chosen=new Set(tracks),{tracks:omit,smf,midi2,midiFile,...info}=p;
    const q={...(preview?info:copy(info)),tracks:[]},targets=new Map();
    for(const t of p.tracks)if(chosen.has(t)){
      const target=shell(t);
      target.notes=preview?t.notes:copy(t.notes);target.clips=preview?t.clips:copy(t.clips||[]);
      q.tracks.push(target);targets.set(t,target);
    }
    for(const g of groups(p,chosen)){
      // A MIDI 1 file may keep all automation on a separate conductor part.
      // Import those controls once if any original owner was omitted.
      const missing=g.source.some(t=>!chosen.has(t)&&(t.events.length||t.umpControls?.length));
      const params=missing&&g.parameters.length?M.projectControls(g.source,g.parts,'umpControls'):null;
      const controls=missing?M.projectControls(g.source,g.parts):null;
      for(const t of g.parts){
        let events=controls?.get(t)||t.events;
        if(g.pairs)events=events.filter(e=>!g.pairs.orphans?.has(e)&&(!g.pairs.has(e)||chosen.has(g.pairs.get(e).t)));
        targets.get(t).events=preview?events:copy(events);
        const parameters=params?.get(t)||t.umpControls;
        if(parameters?.length)targets.get(t).umpControls=preview?parameters:copy(parameters);
      }
    }
    return restrict(p,q,chosen,false);
  }
  function clips(p,units){
    if(!units?.length)throw Error('请先选择片段');
    const byTrack=new Map();
    let start=Infinity,end=0;
    for(const c of units){
      if(!byTrack.has(c.t))byTrack.set(c.t,[]);
      byTrack.get(c.t).push(c);
      start=Math.min(c.start,start);end=Math.max(c.end,end);
    }
    if(!Number.isFinite(start)||start<0||!Number.isFinite(end)||end<=start||end>limit)throw Error('片段范围无效');
    const q=conductor(p,start,end,new Set(byTrack.keys())),targets=new Map();
    for(const t of p.tracks)if(byTrack.has(t)){
      const target=shell(t);target.midiEnd=end-start;
      target.clips=trimMarks(byTrack.get(t).map(c=>({start:c.start,end:c.end,name:c.name})),start,end);
      targets.set(t,target);q.tracks.push(target);
    }
    for(const g of groups(p,new Set(byTrack.keys()))){
      const list=g.parts.flatMap(t=>byTrack.get(t)).sort((a,b)=>a.start-b.start);
      const combined=[];
      for(const c of list){
        if(!combined.length||c.start>combined.at(-1).end+eps)combined.push({start:c.start,end:c.end,notes:new Set()});
        const span=combined.at(-1);span.end=Math.max(span.end,c.end);
        for(const n of c.notes)span.notes.add(n);
      }
      const ppq=p.midi2?.ppq>32767&&p.ppq===32767?p.midi2.ppq:p.ppq||480;
      let previousEnd;
      for(const u of combined){
        if(sliceChannel(q,g,targets,u.start,u.end,start,u.notes,ppq,previousEnd))previousEnd=u.end;
      }
    }
    if(!q.tracks.some(has))throw Error('没有可导出的音符或事件');
    return q;
  }
  function selection(p,notes){
    const chosen=new Set(notes);
    if(!chosen.size)throw Error('请先选择音符');
    return cut(p,{...bounds(chosen),notes:chosen});
  }
  function scope(p,mode,options={}){
    switch(mode){
      case 'heard':case 'all':return p;
      case 'current':return pick(p,[options.current]);
      case 'tracks':return pick(p,options.tracks);
      case 'notes':return selection(p,options.notes);
      case 'loop':
        if(!p.range)throw Error('请先设置循环区间');
        return cut(p,p.range);
      case 'clips':return clips(p,options.clips);
      case 'time':return cut(p,{start:options.start,end:options.end,tracks:options.tracks||p.tracks});
      default:throw Error('请选择导出范围');
    }
  }
  function exportParts(p,options={}){
    const max=duration(p),out=[],mix=P.folders.mix(p),parts=[],sources=[];
    for(const t of p.tracks){
      if(!has(t)||t.mpe&&t.channel===t.mpe.manager&&!t.notes.length)continue;
      if(options.audible && !mix.audible(t))continue;
      const q=pick(p,[t]);
      // A CC-only track can be empty after all its prefixes were
      // transferred to their notes in another ZIP entry.
      if(!has(q.tracks[0]))continue;
      q.midiEnd=max;
      q.tracks[0].midiEnd=max;
      parts.push(q);sources.push(t);
    }
    const projected=M.exchangeMany(parts,{mix:options.mix,balance:options.balance,tuning:options.tuning});
    for(const [i,data] of projected.entries()){
      if(data.project.tracks.some(t=>t.events.length||t.notes.some(n=>!n.muted&&n.velocity>0)))out.push({...data,source:sources[i]});
    }
    if(!out.length)throw Error('没有可导出的音符或事件');
    return out;
  }
  function overlayTempo(dest,source,at,end){
    const clock=P.clock(dest),was=clock.tempo(end).bpm;
    const bpm=at===0?source.bpm:dest.bpm;
    const list=dest.tempos.filter(e=>e.beat<at||e.beat>=end).map(e=>({...e}));
    if(at)list.push({beat:at,bpm:source.bpm});
    for(const t of source.tempos)if(t.beat>0&&t.beat+at<end)list.push({beat:t.beat+at,bpm:t.bpm});
    if(duration(dest)>end&&!list.some(e=>e.beat===end))list.push({beat:end,bpm:was});
    return {bpm,tempos:list.sort(E.compare)};
  }
  function sourceRows(p){
    const map=new Map();
    for(const [i,t] of p.tracks.entries()){
      const key=t.midiSource==null?String(i):t.midiSource+'|'+E.bus(t)+'|'+String(t.channel);
      let row=map.get(key);
      if(!row){
        row={parts:[],notes:0,events:0,channel:t.channel,midiGroup:t.midiGroup||0,name:t.name||'',patch:t.patch,color:t.color};
        map.set(key,row);
      }
      row.parts.push(t);row.notes+=t.notes.length;row.events+=t.events.length+(t.umpControls?.length||0);
    }
    return [...map.values()];
  }
  function plan(dest,source,{tracks=source.tracks,at=0,timing='beats',tempo=false,preview=false}={}){
    if(!Number.isFinite(at)||at<0||at>=limit)throw Error('合并位置超出范围');
    if(!['beats','seconds'].includes(timing))throw Error('请选择对齐方式');
    const selected=new Set(tracks),src=pick(source,selected,preview);
    if(!src.tracks.some(has))throw Error('请选择含音符或事件的轨道');
    const span=duration(src),from=P.clock(source),to=P.clock(dest),origin=to.seconds(at);
    const map=timing==='seconds'&&!tempo?beat=>!beat?at:to.beat(origin+from.seconds(beat)):beat=>at+beat;
    const end=map(span);
    if(!Number.isFinite(end)||end>limit)throw Error('合并位置超出范围');
    const tempoPatch=tempo&&span>0?overlayTempo(dest,source,at,end):null;
    const ids=new Set(),banks=new Map();
    for(const t of dest.tracks)if(t.midiSource!=null)ids.add(t.midiSource);
    function occupied(group){
      if(banks.has(group))return banks.get(group);
      const rows=dest.tracks.filter(t=>E.bus(t)===group),used=rows.filter(has);
      const reserved=new Set(rows.map(t=>t.channel).filter(ch=>ch!=null));
      for(const t of rows)if(t.mpe)for(let i=0;i<=t.mpe.count;i++)reserved.add(t.mpe.manager?15-i:i);
      try{for(const ch of M.assign(used).values())reserved.add(ch);}catch{
        // Private sampler lanes remain editable even in an overfull bank.
        for(const t of used)if(t.channel==null){
          if(E.kit(t))reserved.add(9);
          else for(let i=0;i<16;i++)if(i!==9&&!reserved.has(i)){reserved.add(i);break;}
        }
      }
      banks.set(group,reserved);
      return reserved;
    }
    const mapping=new Map(),fixed=groups(src,new Set(src.tracks)),isolated=[],renumbered=[];
    for(const g of fixed){
      const t=g.parts[0],reserved=occupied(E.bus(t));
      const drums=E.kit(t);
      // Keep an explicit GM2 / XG drum channel if it is free.
      let ch=drums && (t.channel==null || t.patch.startsWith('128:'))?9:t.channel;
      if(drums && reserved.has(ch) && !reserved.has(9))ch=9;
      const melodic10=ch===9&&!drums&&!t.mpe&&t.midiSource==null&&t.midiGroup==null;
      if(ch==null||reserved.has(ch)||melodic10){
        ch=null;
        if(!drums)for(let i=0;i<16;i++)if(i!==9&&!reserved.has(i)){ch=i;break;}
      }
      if(ch!=null)reserved.add(ch);
      const row={from:t.channel,to:ch,drums,parts:g.parts};
      if(ch==null)isolated.push(row);
      else if(t.channel!==ch)renumbered.push(row);
      for(const v of g.parts){
        mapping.set(v,row);
        if(ch==null){
          // Null channels are private lanes in the local sampler. Duplicate
          // the one source stream for each independent program part.
          if(!preview){
            v.events=g.events.filter(e=>!g.pairs?.has(e)||g.pairs.get(e).t===v).map(e=>({...e}));
            if(g.parameters.length)v.umpControls=g.parameters.map(e=>({...e}));
          }
          if(drums)v.independentDrum=true;
        }
      }
    }
    // Remapping any occupied member breaks the original contiguous MPE
    // zone. Carry its manager stream into each surviving channel exactly
    // once. Existing note expressions remain independent and renderable.
    const byKey=new Map(fixed.map(g=>[g.key,g])),flatten=new Set();
    for(const [t,row] of mapping)if(t.mpe&&(row.to!==row.from||!byKey.has(managerKey(t))))flatten.add(managerKey(t));
    for(const g of fixed){
      const t=g.parts[0];
      if(!t.mpe||!flatten.has(managerKey(t)))continue;
      const manager=byKey.get(managerKey(t));
      if(manager&&manager!==g&&!preview){
        for(const v of g.parts){
          v.events=manager.events.filter(e=>!keys.prefix(e)).concat(v.events).sort(E.compare);
          if(manager.parameters.length)v.umpControls=manager.parameters.concat(v.umpControls||[]).sort(E.compare);
          if(mapping.get(v).to!=null)break;
        }
      }
      if(manager===g&&g.hasMembers&&!g.parts.some(v=>v.notes.length)){
        for(const v of g.parts){v.events=[];delete v.umpControls;}
      }
      for(const v of g.parts)delete v.mpe;
    }
    const idMap=new Map();
    let fresh=0;
    for(const t of src.tracks){
      t.channel=mapping.get(t).to;
      if(t.midiSource!=null){
        if(!idMap.has(t.midiSource)){
          while(ids.has(fresh))fresh++;
          if(fresh>65534)throw Error('MIDI 原轨编号已用尽');
          ids.add(fresh);idMap.set(t.midiSource,fresh++);
        }
        t.midiSource=idMap.get(t.midiSource);
      }
      if(preview)continue;
      // Selected-track imports do not replace the destination chord lane.
      if(t.chordPart)delete t.chordPart;
      t.notes=t.notes.map(n=>mapped(n,map));
      t.events=t.events.map(e=>eventAt(e,map(e.beat)));
      if(t.umpControls)t.umpControls=t.umpControls.map(e=>eventAt(e,map(e.beat)));
      if(t.clips)t.clips=t.clips.map(c=>({...c,start:map(c.start),end:map(c.end)})).filter(c=>c.end-c.start>=1/480);
      const tail=Math.max(src.midiEnd||0,t.midiEnd||0);
      if(tail)t.midiEnd=map(tail);
    }
    const original=source.tracks.filter(t=>selected.has(t));
    const routes=new Map(original.map((t,i)=>[t,mapping.get(src.tracks[i])]));
    const borrowed=groups(source,selected).filter(g=>g.source.some(t=>!selected.has(t)&&(t.events.length||t.umpControls?.length))).length;
    const idsUsed=new Set(src.tracks.map(t=>t.folder));
    const folders=(src.folders||[]).filter(g=>idsUsed.has(g.id));
    if(!preview){
      P.folders.rekey({folders,tracks:src.tracks},dest);
      links.rekey(src.tracks,dest.tracks);
    }
    return {dest,source,tracks:src.tracks,folders,at,end,tempoPatch,mapping:routes,preview,isolated,renumbered,borrowed,
      notes:src.tracks.reduce((a,t)=>a+t.notes.length,0)};
  }
  function apply(s,proposal){
    if(proposal.preview||proposal.dest!==s.p||s.recording)throw Error('工程已变化，请重试');
    const first=s.p.tracks.length;
    if(proposal.tempoPatch)Object.assign(s.p,proposal.tempoPatch);
    if(proposal.folders.length)(s.p.folders??=[]).push(...proposal.folders);
    for(const t of proposal.tracks)s.p.tracks.push(t);
    s.active=first;s.selected.clear();s.commit();
  }
  return {bounds,duration,bars,groups,has,conductor,chase,cut,pick,clips,selection,scope,exportParts,sourceRows,plan,apply,mapped,eventAt,timeNote,timeParameters};
})();
if(typeof module!=='undefined')module.exports=MidiRegion;
