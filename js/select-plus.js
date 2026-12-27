'use strict';

// Conditions use MIDI pitches as drawn, note-on times and key-down durations.
// Build the musical context before narrowing the result. A pitch filter must
// not turn the middle of a voicing into the melody or hide a duplicate's peer.
const SelectPlus=(()=>{
  const P=typeof module!=='undefined'?require('./project'):Project;
  const up=P.events.keyUp,eps=1e-8;
  const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
  const drums=t=>P.events.rhythm(t);
  const isOn=n=>n.velocity>0&&!n.muted;
  const dur=n=>up(n)-n.startTime;
  const median=list=>{
    list.sort((a,b)=>a-b);
    return (list[Math.floor(list.length/2)]+list[(list.length-1)>>1])/2;
  };
  function names(text=''){
    const classes=new Set(),pitches=new Set();
    for(const word of text.trim().replaceAll('♯','#').replaceAll('♭','b').split(/[\s,，、]+/).filter(Boolean)){
      if(/^\d{1,3}$/.test(word)&&+word<=127){pitches.add(+word);continue;}
      const m=/^([a-gA-G])([#b]?)(-?\d+)?$/.exec(word);
      if(!m)throw Error('pitch');
      const pc='C D EF G A B'.indexOf(m[1].toUpperCase())+(m[2]==='#'?1:m[2]==='b'?-1:0);
      if(m[3]==null)classes.add((12+pc)%12);
      else{
        const pitch=12*(+m[3]+1)+pc;
        if(pitch<0||pitch>127)throw Error('pitch');
        pitches.add(pitch);
      }
    }
    return n=>!classes.size&&!pitches.size||classes.has(n%12)||pitches.has(n);
  }
  function context(p){
    const map=P.clock(p),ppq=p.ppq||480;
    const tracks=p.tracks.map((t,index)=>{
      const kit=drums(t),stats=new Map(),group=n=>kit?n.midiNote:0;
      const rows=t.notes.map(n=>({n,t,index,kit,seconds:map.seconds(n.startTime),flags:[]}))
        .sort((a,b)=>a.n.startTime-b.n.startTime||a.n.midiNote-b.n.midiNote||
          b.n.velocity-a.n.velocity||dur(b.n)-dur(a.n));
      const live=rows.filter(({n})=>isOn(n));
      let last=new Map(),prev;
      for(const row of live){
        const {n,seconds}=row,k=group(n),pitch=n.midiNote;
        if(!stats.has(k))stats.set(k,[]);
        stats.get(k).push(n.velocity);
        row.ms=(map.seconds(up(n))-seconds)*1000;
        if(prev&&seconds-prev.seconds<.09)prev.near=row.near=true;
        prev=row;
        const prior=last.get(pitch);
        if(prior && Math.abs(prior.start-n.startTime)<eps){
          // The strongest, then longest attack remains the reference note.
          row.flags.push('duplicate');
          prior.until=Math.max(prior.until,up(n));
        }else{
          if(prior && prior.until>n.startTime+eps){
            row.overlap=(map.seconds(prior.until)-seconds)*1000;
          }
          last.set(pitch,{start:n.startTime,until:Math.max(prior?.until??0,up(n))});
        }
      }
      for(const [k,list] of stats){
        const mid=median(list),mad=median(list.map(v=>Math.abs(v-mid)));
        stats.set(k,{mid,mad,count:list.length});
      }
      for(const row of live){
        const ref=stats.get(group(row.n));
        row.delta=row.n.velocity-ref.mid;
        if(ref.count>=6 && Math.abs(row.delta)>=Math.max(36,ref.mad*5))row.flags.push('velocity');
        if(row.delta>=18)row.flags.push('accent');
      }
      return {t,index,kit,rows,live};
    });
    return {p,map,ppq,tracks};
  }
  // Group only simultaneous attacks on each pitched track. The optional
  // tolerance is anchored to the first note, never chained across an arpeggio.
  function voices(track,voice,tolerance){
    const set=new Set(),rows=track.live;
    if(track.kit)return set;
    for(let i=0,j=0;i<rows.length;i=j){
      let lo=127,hi=0;
      while(j<rows.length&&rows[j].n.startTime-rows[i].n.startTime<=tolerance+eps){
        const pitch=rows[j++].n.midiNote;
        lo=Math.min(lo,pitch);hi=Math.max(hi,pitch);
      }
      if(lo===hi&&voice.endsWith('Chord'))continue;
      const pick=voice.startsWith('top')?hi:lo;
      for(let k=i;k<j;k++)if(rows[k].n.midiNote===pick)set.add(rows[k].n);
    }
    return set;
  }
  function criteria(text){
    if(!text?.trim())return null;
    const values=new Set();
    for(const term of text.trim().split(/[\s,，、]+/)){
      if(!/^\d+$/.test(term)||+term<1||+term>255)throw Error('part');
      values.add(+term);
    }
    return values;
  }
  function query(ctx,q={}){
    const {tracks,map,ppq}=ctx,match=names(q.names),parts=criteria(q.parts),rows=[];
    const tol=(q.tolerance??0)/ppq;
    for(const [lo,hi] of [[q.min,q.max],[q.soft,q.loud],[q.short,q.long]]){
      if(lo!=null&&hi!=null&&lo>hi)throw Error('limits');
    }
    if(q.start!=null&&q.end!=null&&q.start>=q.end)throw Error('range');
    const attack=q.rhythm||'any',check=q.check||'any';
    for(const track of tracks){
      const {t,kit,index}=track;
      if(q.tracks&&!q.tracks.has(index))continue;
      if(q.kit==='pitched'&&kit || q.kit==='drums'&&!kit || typeof q.kit==='number'&&!kit)continue;
      const voice=q.voice&&q.voice!=='any'?voices(track,q.voice,tol):null;
      for(const row of track.rows){
        const {n}=row,pitch=n.midiNote,at=n.startTime;
        if(q.selected&&!q.selected.has(n)||voice&&!voice.has(n))continue;
        if(at+eps<(q.start??0)||at+eps>=(q.end??Infinity))continue;
        if(q.state==='on'&&!isOn(n)||q.state==='off'&&isOn(n))continue;
        if(typeof q.kit==='number'&&P.pitch(t,pitch)!==q.kit)continue;
        if(pitch<(q.min??0)||pitch>(q.max??127)||!match(pitch))continue;
        if(n.velocity<(q.soft??0)||n.velocity>(q.loud??127))continue;
        const ticks=dur(n)*ppq;
        if(ticks+eps<(q.short??0)||ticks-eps>(q.long??Infinity))continue;
        if(parts||attack!=='any'){
          // Meter changes can truncate a bar. Test nearby notated beats on
          // both sides for early attacks, including the first beat of a bar.
          const unit=map.meter(at).unit,where=map.locate(at);
          const next=map.ceil(at+eps*2),base=where.start+(where.part-1)*unit;
          let part=where.part;
          if(attack==='on'||attack==='off'){
            const early=next-at<at-base,dist=early?next-at:at-base;
            if(attack==='on'&&dist>tol+eps||attack==='off'&&dist<=tol+eps)continue;
            if(attack==='on'&&early)part=map.locate(next).part;
          }else if(attack!=='any'){
            const [a,b]=attack.split('/').map(Number);
            if(Math.abs(at-base-unit*a/b)>tol+eps)continue;
          }
          if(parts&&!parts.has(part))continue;
        }
        if(check==='any'){rows.push(row);continue;}
        const flags=[...row.flags];
        const safe=q.protect!==false;
        if(row.ms!=null&&row.ms<(q.ms??12)&&!(safe&&(row.near||kit)))flags.push('short');
        if(row.overlap!=null&&(!safe||row.overlap>=18&&!row.near&&!kit))flags.push('overlap');
        if(n.velocity===0)flags.push('zero');
        if(check==='review'?!flags.some(x=>x!=='accent'):!flags.includes(check))continue;
        rows.push({...row,flags});
      }
    }
    return rows.sort((a,b)=>a.n.startTime-b.n.startTime||a.index-b.index||a.n.midiNote-b.n.midiNote);
  }
  function plan(ctx,rows,o={}){
    const {p,ppq}=ctx;
    const kind=o.kind||'select',targets=new Map(),edits=[];
    let limited=0,changed=0,pairs;
    if(kind==='move'&&!p.tracks[o.track])throw Error('track');
    for(const {n:original,t:source,index} of rows){
      let t=source,n=original;
      if(kind==='extract'||kind==='copy'){
        if(!targets.has(source)){
          const clone=P.track(source.patch,p.tracks.length+targets.size);
          for(const k of ['instrument','fontId','fontName','mute','solo','folder',...Object.keys(P.mix)]){
            if(source[k]!=null)clone[k]=source[k];
          }
          if(source.tone)clone.tone={...source.tone};
          if(source.velocityCurve)clone.velocityCurve=[...source.velocityCurve];
          if(source.independentDrum)clone.independentDrum=true;
          const base=o.label||source.name||'#'+(index+1);
          clone.name=String(base).slice(0,52)+(o.label?' · '+(index+1):' · '+(o.suffix||'Split'));
          clone.color=P.colors[(p.tracks.length+targets.size)%P.colors.length];
          // Duplicate the resolved lane, including channel siblings. Do not
          // double CC streams on the original MIDI channel or clone takes.
          const events=p.tracks.filter(track=>track===source||source.channel!=null&&track.channel===source.channel)
            .flatMap(track=>track.events).sort(P.events.compare);
          // One-shot prefixes are copied with selected keys at commit.
          if(events.some(keys.prefix))pairs??=keys.prefixes(p.tracks,p);
          clone.events=JSON.parse(JSON.stringify(pairs?events.filter(e=>!pairs.has(e)):events));
          targets.set(source,clone);
        }
        t=targets.get(source);
        if(kind==='copy')n=JSON.parse(JSON.stringify(original));
      }else if(kind==='move')t=p.tracks[o.track];
      else if(kind==='edit'){
        const pitch=original.midiNote+(o.pitch??0),shift=(o.offset??0)/ppq;
        if(!Number.isInteger(pitch)||pitch<0||pitch>127)throw Error('transpose');
        const start=original.startTime+shift;
        if(start< -eps)throw Error('time');
        const length=o.ticks!=null?o.ticks/ppq:dur(original)*(o.scale??100)/100;
        const resize=Math.abs(length-dur(original))>eps;
        if(!Number.isFinite(start+length)||length<=0||start+length>1e7)throw Error('time');
        const velocity=o.velocity??(original.velocity===0?0:original.velocity+(o.delta||0));
        const level=Math.min(127,Math.max(o.velocity!=null||original.velocity===0?0:1,velocity));
        if(level!==velocity)limited++;
        if(shift||resize||pitch!==original.midiNote||level!==original.velocity){
          n={...original,midiNote:pitch,velocity:level};
          if(shift||resize){
            n.startTime=Math.max(0,start);n.endTime=n.startTime+length;
            delete n.tail;delete n.choke;delete n.offOrder;
            if(shift)delete n.onOrder;
          }
        }
      }else if(kind==='mute'&&!original.muted)n={...original,muted:true};
      if(source!==t || n!==original)changed++;
      edits.push({source,t,original,n});
    }
    return {edits,targets,changed,limited,kind,p};
  }
  function apply(session,plan){
    if(session.recording||session.p!==plan.p||!plan.edits.length)return false;
    const {edits,kind,targets}=plan,selected=new Set(),replace=new Map();
    let reveal=false;
    for(const {source,t,n,original} of edits){
      if(session.owners.get(original)!==source)return false;
      selected.add(n);
      if(kind==='copy')session.pressureState?.clones?.set(original,n);
      if(!t.visible)reveal=true;
      if(kind!=='copy'&&(source!==t||n!==original)){
        replace.set(original,source===t?n:null);
        session.pressureState?.replaced.set(original,n);
      }
    }
    if(replace.size){
      for(const t of new Set(edits.map(e=>e.source)))t.notes=t.notes.map(n=>replace.has(n)?replace.get(n):n).filter(Boolean);
    }
    session.p.tracks.push(...targets.values());
    for(const {source,t,n} of edits){
      if(source!==t)t.notes.push(n);
      t.visible=true;
    }
    if(kind==='edit' && session.linkExpression)session.followExpression(edits.filter(e=>e.n!==e.original).map(e=>[e.n,e.original,e.source]));
    session.selected=selected;
    if(targets.size||kind==='move')session.active=session.p.tracks.indexOf(edits[0].t);
    if(plan.changed||reveal)session.commit();
    else session.change('selection');
    return true;
  }
  return {context,query,names,plan,apply,drums,dur};
})();
if(typeof module!=='undefined')module.exports=SelectPlus;
