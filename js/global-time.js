'use strict';

// Every edit is in musical time (quarter notes). Resolve bar numbers once
// against the original map, including short bars before a meter change.
const GlobalTime=(()=>{
  const local=typeof module!=='undefined',P=local?require('./project'):Project,E=P.events;
  const R=local?require('./midi-region'):MidiRegion;
  const eps=1e-8;
  const fail=(zh,en)=>{throw Error(typeof I18n!=='undefined' && I18n.lang==='en'?en:zh);};
  function guardPackets(p,clock,bar,count){
    if(!p.smf?.sysex?.length)return;
    const smf=local?require('./smf-extra'):SmfExtra;
    const positions=[];
    for(const run of smf.packetRuns(p.smf.sysex)){
      const bars=run.map(e=>clock.locate(e.beat).bar);
      const first=bars.reduce((a,b)=>Math.min(a,b)),last=bars.reduce((a,b)=>Math.max(a,b));
      if(first===last)continue;
      for(const at of bars)positions.push({at,first,last});
    }
    if(!positions.length)return;
    // An expanded range may meet a transfer on a different port. Traverse
    // each packet at most once to include every affected transfer.
    positions.sort((a,b)=>a.at-b.at);
    let first=bar,last=bar+count-1;
    let left=E.upper(positions,bar-1,'at'),right=left;
    while(left&&positions[left-1].at>=first||right<positions.length&&positions[right].at<=last){
      const part=left&&positions[left-1].at>=first?positions[--left]:positions[right++];
      first=Math.min(first,part.first);last=Math.max(last,part.last);
    }
    if(first===bar&&last===bar+count-1)return;
    const range=first+'–'+last;
    const error=Error(typeof I18n!=='undefined'&&I18n.lang==='en'?
      'Partial SysEx. Include bars '+range+' or avoid the transfer.':
      '将截断 SysEx。请包含第 '+range+' 小节，或避开整条消息。');
    if(last-first<4096)error.enclose={bar:first,count:last-first+1};
    throw error;
  }
  function plan(p,{action,bar,count,hold=false}){
    if(!['insert','delete'].includes(action) || !Number.isInteger(bar) || bar<1 || !Number.isInteger(count) || count<1 || count>4096)
      fail('请填写有效的起始小节与数量','Enter a valid first bar and count');
    const start=R.bars(p,bar),insert=action==='insert',clock=P.clock(p);
    const end=insert?start+count*clock.meter(start).bar:R.bars(p,bar+count);
    if(end>1e7 || end<=start)fail('小节范围超出限制','Bar range out of bounds');
    if(!insert)guardPackets(p,clock,bar,count);
    const delta=(insert?1:-1)*(end-start);
    const move=b=>b<start?b:insert?b+delta:Math.max(start,b+delta);
    const last=b=>insert && b===start?start:move(b);
    return {start,end,count,bar,insert,delta,move,last,hold:!!hold};
  }
  const between=(b,a,z)=>b>=a&&b<z;
  function spans(rows,d,min=1/480){
    const list=[];
    for(const r of rows||[]){
      const start=d.move(r.start),end=d.last(r.end);
      if(end-start>=min)list.push({...r,start,end});
    }
    return list;
  }
  function conductor(p,d){
    const {start:a,end:z,move,insert}=d,clock=P.clock(p);
    const shift=rows=>(rows||[]).filter(e=>insert || !between(e.beat,a,z)).map(e=>({...e,beat:move(e.beat)}));
    p.markers=shift(p.markers);p.sections=spans(p.sections,d);
    if(p.range){
      const r=spans([p.range],d,1/16)[0];
      if(r)p.range=r;else delete p.range;
    }
    if(p.chords){
      // Inserting silence through a long chord leaves a real gap. An explicit
      // hold is the only mode in which an existing chord spans the insertion.
      const rows=insert&&!d.hold?p.chords.flatMap(r=>r.start<a && r.end>a?
        [{...r,end:a},{...r,start:a}]:[r]):p.chords;
      p.chords=spans(rows,d);
    }
    if(p.midi2?.extra)p.midi2.extra=p.midi2.extra.filter(e=>e.header||e.profile||insert||!between(e.beat,a,z))
      .map(e=>e.header||e.profile?e:{...e,beat:move(e.beat)});
    if(p.smf?.sysex)p.smf.sysex=shift(p.smf.sysex);
    if(p.smf?.orphanOffs)p.smf.orphanOffs=shift(p.smf.orphanOffs);
    const time=(rows,names)=>{
      const old=rows.filter(e=>e.beat<a);
      const region=rows.filter(e=>insert?e.beat===a:e.beat>=a && e.beat<=z);
      if(region.length){
        const state=region.at(-1);
        if(a)old.push({...state,beat:a});
        else for(const k of names){if(k in state)p[k]=state[k];else delete p[k];}
      }
      for(const e of rows)if(e.beat>(insert?a:z))old.push({...e,beat:move(e.beat)});
      return old;
    };
    p.tempos=time(p.tempos,['bpm','midiTempoTail','midiTempoTailAt']);
    p.meters=time(p.meters,['beatsPerMeasure','denominator','clickClocks','notated32','midiMeterTail','midiMeterTailAt']);
    const meta=p.meta||[],signature=meta.filter(m=>E.signature(m)).sort(E.compare);
    const tags=meta.filter(m=>!E.signature(m)).map(m=>{
      const spans=m.xmlLyric?.extend;
      if(!spans?.length)return m;
      const extend=spans.map(span=>m.beat+span).filter(b=>insert||!between(b,a,z))
        .map(b=>move(b)-move(m.beat)).filter(span=>span>eps);
      return {...m,xmlLyric:{...m.xmlLyric,extend}};
    });
    // Sequence number and SMPTE origin must precede the first performance.
    const header=m=>m.beat===0 && [0,2,4,84].includes(m.type);
    const items=[...tags.filter(header),...shift(tags.filter(m=>!header(m)))];
    const key=clock.signature(insert?a:z).key;
    if(!a)p.key=key;
    const signatures=time(signature,[]);
    if(!a){
      const initial=signature.filter(e=>e.beat<=(insert?a:z)).at(-1);
      if(initial)signatures.unshift({...initial,beat:0});
    }
    if(p.meta || signatures.length)p.meta=[...items,...signatures].sort(E.compare);
    if(p.midiEnd!=null)p.midiEnd=move(p.midiEnd);
    if(insert)p.midiEnd=Math.max(p.midiEnd||0,z);
  }
  // A deleted attack also removes its early or late one-shot packets.
  // Controller data may be on a different MTrk, outside the cut itself.
  function discardKeys(p,d){
    if(d.insert)return;
    const keys=local?require('./key-pressure'):KeyPressure;
    const bound=keys.bindings(p);
    if(!bound?.size)return;
    const gone=n=>between(n.startTime,d.start,d.end),removed=new Map();
    for(const [e,b] of bound){
      if(!(b.n?gone(b.n):b.rows.every(r=>gone(r.note))))continue;
      if(!removed.has(b.owner))removed.set(b.owner,new Set());
      removed.get(b.owner).add(e);
    }
    for(const [t,drop] of removed)t.events=t.events.filter(e=>!drop.has(e));
  }
  function notes(row,d,stats,releases){
    const {insert,move,start:a,end:z,hold}=d;
    const result=[];
    for(const original of row.notes){
      if(!insert && between(original.startTime,a,z)){if(stats)stats.removed++;continue;}
      const crossing=original.startTime<a,cut=insert && crossing && !hold;
      const n=original.endTime<=a?original:R.timeNote(original,d);
      // A release inside the cut is still an audible edge. Interleave it
      // with the restored pedals, including a release exactly at the cut.
      if(!insert && crossing){
        const up=E.keyUp(original);
        if(between(up,a,z))releases.set(n,{beat:up,rank:E.orderAt(original.offOrder,up)||Infinity});
      }
      if(n===original){result.push(n);continue;}
      if(n.endTime<=n.startTime)continue;
      if(stats){
        if(crossing)stats.crossing++;
        else stats.moved++;
      }
      if(cut || releases.has(n))delete n.offOrder;
      result.push(n);
    }
    row.notes=result;
    if(row.midiEnd!=null)row.midiEnd=move(row.midiEnd);
    if(row.clips)row.clips=spans(row.clips,d);
    if(row.umpControls)row.umpControls=R.timeParameters(row.umpControls,d);
  }
  // Compress ordinary automation to the last value at the splice. Bank,
  // program, RPN / NRPN and reset operations must keep their original order.
  function controls(group,d,releases,bounded){
    const {insert,move,start:a,end:z}=d;
    if(!group.events.length)return;
    const joins=new Map(),pending=[],owners=new Map();
    for(const t of group.parts){
      for(const e of t.events)owners.set(e,t);
      t.events=[];
    }
    // Repeating an unchanged continuous value at a splice creates a synthetic
    // controller inside a neighbouring linked clip. Leave its content intact.
    const prior=new Map(),continuous=new Set([1,7,10,11,91,93]);
    const pedal=new Map(),important=new Set([0,32,6,38,64,66,84,88,96,97,98,99,100,101]);
    for(const e of group.events){
      const t=owners.get(e);
      if(!t)continue;
      if(e.beat<a){
        t.events.push(e);
        if(e.type==='cc'){
          if(e.number===121){pedal.clear();prior.clear();}
          if(continuous.has(e.number))prior.set(e.number,e);
          // A subsequent repeat of this MSB may be the only event which
          // clears a previously transmitted LSB at the deletion boundary.
          if(E.highByte(e.number-32))prior.delete(e.number-32);
          if([64,66,69].includes(e.number))pedal.set(e.number,e);
        }
      }else if(!insert && e.beat<z){
        if(e.type==='cc' && E.isModeRelease(e.number))continue;
        if(e.type==='cc' && E.highByte(e.number-32))prior.delete(e.number-32);
        if(e.type==='cc' && e.number===121){joins.clear();prior.clear();}
        else if(e.type!=='program' && (e.type!=='cc'||!important.has(e.number))){
          const k=e.type+':'+(e.number??'');
          if(joins.has(k))pending[joins.get(k)]=null;
          joins.set(k,pending.length);
        }
        pending.push(e);
      }else t.events.push(R.eventAt(e,move(e.beat)));
    }
    if(insert && !d.hold && !bounded){
      for(const [number,e] of pedal){
        if(e.value<64)continue;
        const t=owners.get(e);
        t.events.push({type:'cc',number,value:0,beat:a});
        pending.push(e);
      }
    }
    const k=insert?z:a,carry=pending.filter(e=>{
      if(!e)return false;
      const prev=!insert&&e.type==='cc'&&prior.get(e.number);
      return !prev||e.value!==prev.value||e.midi2!=null||prev.midi2!=null;
    });
    const boundary=releases.size && group.events.some(e=>e.beat===z);
    if((carry.length||boundary) && (!bounded || k<bounded.end)){
      // Re-rank only this one simultaneous group. Orders must fit uint32.
      const ties=[];
      for(const t of group.parts){
        for(const e of t.events)if(e.beat===k)ties.push([e,'midiOrder',E.orderAt(e.midiOrder,k)]);
        for(const e of t.umpControls||[])if(e.beat===k)ties.push([e,'midiOrder',E.orderAt(e.midiOrder,k)]);
        for(const n of t.notes){
          for(const e of n.expression?.points||[])if(E.orderAt(e.midiOrder,k))ties.push([e,'midiOrder',e.midiOrder[1]]);
          if(n.startTime===k && E.orderAt(n.onOrder,k))ties.push([n,'onOrder',n.onOrder[1]]);
          if(!releases.has(n)&&Math.abs(E.keyUp(n)-k)<eps){
            const rank=E.orderAt(n.offOrder,k);
            // An unmarked release on the original right edge comes after
            // the inserted pedal history, including a CC66 to CC64 handoff.
            if(rank||!insert&&n.startTime<k)ties.push([n,'offOrder',rank||Infinity]);
          }
        }
      }
      let rank=0;
      const edges=carry.map(e=>({e,beat:e.beat,rank:E.orderAt(e.midiOrder,e.beat)}));
      for(const [n,source] of releases)edges.push({n,...source});
      // A lift followed by a new press must release the old voices, even
      // though both CCs and some physical key-ups now share a single tick.
      for(const {n,e} of edges.sort((a,b)=>a.beat-b.beat||a.rank-b.rank)){
        if(n)n.offOrder=[k,++rank];
        else owners.get(e).events.push({...e,beat:k,midiOrder:[k,++rank]});
      }
      for(const [o,key] of ties.sort((a,b)=>a[2]-b[2]))o[key]=[k,++rank];
    }
    for(const t of group.parts)t.events.sort(E.compare);
  }
  function takes(t,d){
    if(!t.takes?.length)return;
    const keep=[];
    for(const r of t.takes){
      const out=spans([r],d,1/16)[0];
      if(!out)continue;
      for(const v of out.versions){
        const releases=new Map();
        discardKeys({tracks:[v]},d);
        notes(v,d,null,releases);
        controls({parts:[v],events:v.events.slice().sort(E.compare)},d,releases,out);
        if(v.comp){
          const parts=spans(v.comp,d,eps);
          for(let i=1;i<parts.length;i++)parts[i-1].end=parts[i].start;
          if(parts.length)parts.at(-1).end=out.end;
          if(parts.length)v.comp=parts;else delete v.comp;
        }
      }
      keep.push(out);
    }
    t.takes=keep;
  }
  function edit(source,d){
    const p=typeof structuredClone==='function'?structuredClone(source):JSON.parse(JSON.stringify(source));
    const stats={moved:0,removed:0,crossing:0};
    const oldDuration=P.clock(p).seconds(d.start);
    const links=local?require('./clip-links'):ClipLinks;
    links.beforeTimeEdit(p,d.start,d.insert?undefined:d.end);
    discardKeys(p,d);
    conductor(p,d);
    for(const g of R.groups(p,new Set(p.tracks))){
      const releases=new Map();
      for(const t of g.parts){notes(t,d,stats,releases);takes(t,d);}
      controls(g,d,releases);
    }
    if(p.reference && p.reference.offset>=oldDuration){
      const before=P.clock(source),after=P.clock(p);
      p.reference.offset=after.seconds(d.move(before.beat(p.reference.offset)));
    }
    if(p.chords && p.tracks.some(t=>t.chordPart?.linked)){
      const C=local?require('./chords'):ChordTrack;
      for(const [i,t] of p.tracks.entries())if(t.chordPart?.linked){
        // A hand-edited accompaniment is ordinary musical material. Keep
        // the transformed notes exactly and never regenerate over edits.
        if(!C.pristine(source,source.tracks[i]))t.chordPart.linked=false;
        else if(!C.pristine(p,t))t.notes=C.generate(p,p.chords,t.chordPart);
      }
    }
    const project=P.parse(p);
    return {project,stats};
  }
  function apply(s,options){
    if(s.recording)fail('请先结束录制','Finish recording first');
    const d=plan(s.p,options),out=edit(s.p,d);
    if(s.running)s.stop(false);
    s.allOff();s.selected.clear();s.controls.clear();
    s.p=out.project;
    if(!s.p.range)s.loop=false;
    s.position=d.start;s.viewSeek++;
    s.commit('',false,'time');s.change('transport');
    return out;
  }
  return {plan,edit,apply,spans};
})();
if(typeof module!=='undefined')module.exports=GlobalTime;
