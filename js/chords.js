'use strict';

// A chord lane is a set of non-overlapping, half-open time intervals in
// quarter-note beats. Tonal's bundled dictionary is the only theory source.
const ChordTrack=(()=>{
  const project=()=>typeof module!=='undefined'?require('./project'):Project;
  let localTheory;
  function theory(){
    if(typeof Tonal!=='undefined')return Tonal;
    // The browser bundle is a global script, also exercised by the Node suite.
    if(typeof module!=='undefined')return localTheory??=require('node:vm').runInNewContext(
      require('node:fs').readFileSync(require.resolve('../assets/tonal.min.js'),'utf8')+'\nTonal');
    throw Error('tonal');
  }
  const eps=1e-8,limit=1e7,cache=new Map();
  const drums=t=>t.channel===9||t.patch.startsWith('128:');
  const at=(chords,beat)=>{
    if(!chords?.length)return;
    const row=chords[project().events.upper(chords,beat,'start')-1];
    return row&&beat<row.end?row:undefined;
  };
  function describe(input){
    if(typeof input!=='string'||!input.trim()||input.length>40)throw Error('symbol');
    let symbol=input.trim().replaceAll('♭','b').replaceAll('♯','#').replaceAll('Δ','maj')
      .replace(/^([a-g])/,s=>s.toUpperCase()).replace(/\/([a-g])(?=[#b]*$)/,s=>s.toUpperCase());
    if(/^(N\.?C\.?|–|—)$/i.test(symbol))symbol='N.C.';
    if(symbol==='N.C.'||symbol==='?')return {symbol,silent:true,pcs:new Set(),tones:[],notes:[]};
    if(cache.has(symbol))return cache.get(symbol);
    if(!/^[A-G][a-zA-Z0-9+#°ø()/♮,.\-^]*$/.test(symbol))throw Error('symbol');
    const T=theory(),slash=symbol.match(/\/([A-G][#b]{0,2})$/),bass=slash?.[1];
    let stem=slash?symbol.slice(0,slash.index):symbol;
    stem=stem.replace(/^([A-G][#b]?)M$/,'$1');
    const type=T.Chord.get(stem);
    if(type.empty||!type.tonic||type.notes.length<2||!stem.startsWith(type.tonic))throw Error('symbol');
    const tonic=type.tonic,bassName=bass||tonic;
    const root=T.Note.chroma(tonic),low=T.Note.chroma(bassName);
    if(!Number.isInteger(root)||!Number.isInteger(low))throw Error('symbol');
    const tones=Array.from(type.notes,n=>T.Note.chroma(n)),pcs=new Set([low,...tones]);
    const notes=Array.from(type.notes);
    if(!tones.includes(low))notes.unshift(bassName);
    const description={symbol:stem+(bass?'/'+bass:''),stem,tonic,bass:bassName,root,low,
      tones,pcs,notes,inversion:tones.indexOf(low),type:type.type,quality:stem.slice(tonic.length)};
    if(cache.size>=1024)cache.clear();
    cache.set(symbol,description);
    return description;
  }
  function parse(values){
    if(!Array.isArray(values)||values.length>50000)throw Error('chords');
    const chords=values.map(c=>{
      if(!c||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end>limit||c.end-c.start<eps)throw Error('time');
      const row={start:c.start,end:c.end,symbol:describe(c.symbol).symbol};
      if(c.candidates!=null){
        if(!Array.isArray(c.candidates)||c.candidates.length>8)throw Error('chords');
        const names=new Set(c.candidates.map(s=>describe(s).symbol));
        if(names.size)row.candidates=Array.from(names);
      }
      if(c.manual)row.manual=true;
      if(c.uncertain||row.symbol==='?')row.uncertain=true;
      return row;
    }).sort((a,b)=>a.start-b.start);
    for(let i=1;i<chords.length;i++){
      if(chords[i].start<chords[i-1].end-eps)throw Error('overlap');
      if(chords[i].start<chords[i-1].end)chords[i].start=chords[i-1].end;
    }
    return chords;
  }
  // Overlay each phrase once. Both arrays are sorted and disjoint internally.
  // A change inside a longer annotation retains both untouched tails.
  function overlay(base,insert){
    const rows=[];let i=0;
    for(const old of base){
      let a=old.start;
      while(i<insert.length&&insert[i].end<=a+eps)i++;
      for(let j=i;j<insert.length&&insert[j].start<old.end-eps;j++){
        const c=insert[j];
        if(c.start>a+eps)rows.push({...old,start:a,end:c.start});
        a=Math.max(a,c.end);
      }
      if(old.end>a+eps)rows.push({...old,start:a});
    }
    return rows.concat(insert).sort((a,b)=>a.start-b.start);
  }
  function replace(base,start,end,rows,protect=true){
    const old=[],locked=[];
    for(const c of base||[]){
      if(c.start>=end-eps||c.end<=start+eps)old.push(c);
      else if(protect&&c.manual)locked.push(c);
      else{
        if(c.start<start-eps)old.push({...c,end:start});
        if(c.end>end+eps)old.push({...c,start:end});
      }
    }
    return parse(old.concat(overlay(rows,locked)));
  }
  function edit(base,original,input){
    const rest=(base||[]).filter(c=>c!==original);
    if(!input)return rest;
    const c=parse([{...input,manual:true}])[0];
    return parse(overlay(rest,[c]));
  }
  function drag(chords,original,edge,delta,ppq=480){
    const i=chords.indexOf(original);
    if(i<0||!Number.isFinite(delta))throw Error('time');
    const result=chords.slice(),a=original.start,b=original.end,tick=Math.min(1/ppq,b-a);
    const prev=result[i-1],next=result[i+1];
    const low=prev?Math.min(prev.end,prev.start+tick):0,high=next?Math.max(next.start,next.end-tick):limit;
    const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
    const shift=clamp(delta,low-a,high-b);
    const start=edge==='move'?a+shift:edge==='start'?clamp(a+delta,low,b-tick):a;
    const end=edge==='move'?b+shift:edge==='end'?clamp(b+delta,a+tick,high):b;
    if(Math.abs(start-a)<eps&&Math.abs(end-b)<eps)return chords;
    if(prev&&(start<prev.end||edge==='start'&&Math.abs(prev.end-a)<eps))result[i-1]={...prev,end:start};
    if(next&&(end>next.start||edge==='end'&&Math.abs(next.start-b)<eps))result[i+1]={...next,start:end};
    result[i]={...original,start,end,manual:true};
    return result;
  }
  const spell=(pc,key)=>{
    const sharp=/^(?:G|D|A|E|B|F#|C#|Em|Bm|F#m|C#m|G#m|D#m|A#m)$/.test(key);
    return (sharp?'C C# D D# E F F# G G# A A# B':'C Db D Eb E F Gb G Ab A Bb B').split(' ')[pc];
  };
  let templates;
  function dictionary(){
    if(templates)return templates;
    templates=[];
    for(const quality of ['','m','7','maj7','m7','dim','aug','sus2','sus4','m7b5','dim7','6','m6','add9','9','m9','maj9','7sus4']){
      const tones=describe('C'+quality).tones;
      for(let pc=0;pc<12;pc++)templates.push({pc,quality,tones:tones.map(x=>(pc+x)%12)});
    }
    return templates;
  }
  function alternatives(pcs,bass,key,max=3){
    const choices=[];
    for(const {pc,quality,tones} of dictionary()){
      if(!pcs.has(pc)||!tones.includes(bass))continue;
      const shared=tones.filter(n=>pcs.has(n)).length,miss=tones.length-shared;
      if(shared<2||miss>1)continue;
      // Penalize invented tones, especially when a complete voicing exists.
      const score=shared*4-(pcs.size-shared)*2-miss*2+(pc===bass?.42:0);
      const symbol=spell(pc,key)+quality+(pc===bass?'':'/'+spell(bass,key));
      choices.push({symbol,score});
    }
    return choices.sort((a,b)=>b.score-a.score).slice(0,max).map(c=>c.symbol);
  }
  // Weight the overlap with the analysis window. A grace note cannot claim
  // the bass just by being lower, nor can octave doublings dominate support.
  function identify(input,start,end,key='C'){
    const weight=new Float64Array(12),lowest=new Int16Array(12).fill(128);
    let peak=0;
    for(const a of input){
      const duration=Math.min(a.end,end)-Math.max(a.start,start);
      if(duration<=eps)continue;
      const pc=a.pitch%12,value=duration*(.55+.45*a.velocity/127);
      if(value>=weight[pc]*.32)lowest[pc]=Math.min(lowest[pc],a.pitch);
      if(value>weight[pc]*3.2)lowest[pc]=a.pitch;
      weight[pc]=Math.max(weight[pc],value);peak=Math.max(peak,value);
    }
    if(!peak)return null;
    const pitches=Array.from(weight,(_,i)=>i).filter(i=>weight[i]>=peak*.24).sort((a,b)=>lowest[a]-lowest[b]);
    if(pitches.length<2)return {symbol:'?',uncertain:true};
    const T=theory(),bass=pitches[0],pcs=new Set(pitches),candidates=[];
    let unknown=false;
    if(pcs.size>=3&&pcs.size<=7){
      const names=pitches.map(pc=>spell(pc,key)+(Math.floor(lowest[pc]/12)-1));
      for(const symbol of T.Chord.detect(names)){
        try{
          const d=describe(symbol);
          if(d.low!==bass||d.type==='minor augmented')continue;
          candidates.push(d);
        }catch{} // Tonal can return a rare alias that it cannot read back.
      }
    }
    candidates.sort((a,b)=>Number(!a.type)-Number(!b.type));
    let symbols=[...new Set(candidates.map(c=>c.symbol))];
    if(!symbols.length||/no[35]|omit/i.test(symbols[0])){
      unknown=true;
      if(pcs.size<=5)symbols=[...new Set([...symbols,...alternatives(pcs,bass,key)])];
    }
    if(!symbols.length)return {symbol:'?',uncertain:true};
    const row={symbol:symbols[0]};
    if(unknown||symbols.length>1||peak<(end-start)*.08)row.uncertain=true;
    if(symbols.length>1)row.candidates=symbols.slice(0,6);
    return row;
  }
  function analyze(p,o={}){
    const P=project(),map=P.clock(p),source=[];
    let max=0;
    for(const t of p.tracks){
      if(drums(t)||t.chordPart||o.tracks&&!o.tracks.has(t))continue;
      for(const n of t.notes){
        if(n.muted||n.velocity<=0||o.selected&&!o.selected.has(n))continue;
        const pitch=P.pitch(t,n.midiNote),end=P.events.keyUp(n);
        if(pitch<0||pitch>127||end<=(o.start??0)||n.startTime>=(o.end??Infinity))continue;
        source.push({start:n.startTime,end,pitch,velocity:n.velocity});
        max=Math.max(max,end);
      }
    }
    const from=o.start??0,to=o.end??max,rows=[];
    if(!source.length)return rows;
    if(!Number.isFinite(from+to)||from<0||to>limit||to<=from)throw Error('time');
    source.sort((a,b)=>a.start-b.start);
    const spans=P.events.intervals(source,'start','end'),cuts=[];
    let cursor=from;
    while(cursor<to-eps){
      if(cuts.length>16000)throw Error('long');
      const m=map.meter(cursor),bar=map.locate(cursor).start;
      const count=m.beatsPerMeasure||4,mode=o.mode||'auto';
      const step=mode==='bar'?m.bar:mode==='beat'?m.unit:mode==='half'?m.bar/2:
        count>3&&count%3===0&&m.denominator>=8?3*m.unit:count%2?m.bar:m.bar/2;
      const index=Math.floor((cursor-bar)/step+eps);
      const end=Math.min(to,m.until,bar+m.bar,bar+(index+1)*step);
      if(end<=cursor+eps)throw Error('time');
      cuts.push(cursor);cursor=end;
    }
    if((o.mode||'auto')==='auto'){
      // Split at off-grid blocks of three or more sustained notes. Anchor
      // the group to its first onset, so rolled ornaments cannot chain.
      for(let i=0,j=0;i<source.length;i=j){
        const start=source[i].start,unit=map.meter(start).unit;
        const pcs=new Set(),sec=map.seconds(start);
        while(j<source.length&&map.seconds(source[j].start)-sec<=.038){
          const n=source[j++];if(n.end-n.start>=unit*.18)pcs.add(n.pitch%12);
        }
        if(pcs.size<3||start<=from+eps||start>=to-eps)continue;
        // Exact duplicates are removed below. Avoid phantom windows from
        // a chord played a few milliseconds either side of the grid.
        const bar=map.locate(start).start,m=map.meter(start),count=m.beatsPerMeasure||4;
        const step=count>3&&count%3===0&&m.denominator>=8?3*m.unit:count%2?m.bar:m.bar/2;
        if(Math.abs(start-(bar+Math.round((start-bar)/step)*step))>unit*.08)cuts.push(start);
      }
      cuts.sort((a,b)=>a-b);
    }
    if(cuts.length>16000)throw Error('long');
    cuts.push(to);
    let visits=0;
    for(let i=0;i<cuts.length-1;i++){
      const start=cuts[i],end=cuts[i+1];
      if(end-start<eps)continue;
      const notes=spans.between(start,end);
      if((visits+=notes.length)>2000000)throw Error('long');
      const result=identify(notes,start,end,map.signature(start).key);
      if(!result)continue;
      const old=rows.at(-1);
      if(old&&Math.abs(old.end-start)<eps&&old.symbol===result.symbol&&old.uncertain===result.uncertain&&
        String(old.candidates)===String(result.candidates))old.end=end;
      else rows.push({start,end,...result});
    }
    return rows;
  }

  const styles={bass:'0:33',moving:'0:32',piano:'0:0',broken:'0:0',offbeat:'0:4',pad:'0:48'};
  function settings(o={}){
    if(!o||typeof o!=='object'||Array.isArray(o))throw Error('style');
    const style=o.style??'piano';
    if(typeof style!=='string'||!Object.hasOwn(styles,style))throw Error('style');
    const integer=(v,lo,hi)=>{
      if(!Number.isInteger(v)||v<lo||v>hi)throw Error('style');
      return v;
    };
    return {style,velocity:integer(o.velocity??78,1,127),octave:integer(o.octave??0,-1,1),
      gate:integer(o.gate??88,20,100),linked:!!o.linked,includeUncertain:!!o.includeUncertain};
  }
  function nearest(pc,ref,lo=33,hi=50){
    let best=null;
    for(let k=pc;k<=hi;k+=12)if(k>=lo&&(best===null||Math.abs(ref-k)<Math.abs(ref-best)))best=k;
    return best;
  }
  // Enumerate inversions in a playable register, selecting the upper part
  // with minimum motion. Retain common notes, thirds, sevenths and colors.
  function voices(d,previous=[]){
    if(d.silent)return [];
    let tones=d.tones.slice();
    if(tones.length>4)tones=tones.filter(pc=>pc!==(d.root+7)%12);
    if(tones.length>5)tones=tones.filter(pc=>pc!==d.low);
    tones.sort((a,b)=>a-b);
    let best,cost=Infinity;
    for(let k=0;k<tones.length;k++){
      const first=tones[k],pcs=tones.slice(k).concat(tones.slice(0,k));
      for(let base=first+36;base<=72;base+=12){
        const notes=pcs.map(pc=>base+(pc-first+12)%12);
        if(notes[0]<49||notes.at(-1)>80)continue;
        const score=ns=>{
          let value=Math.abs((ns[0]+ns.at(-1))/2-62)*.44;
          for(let i=1;i<ns.length;i++)if(ns[i]-ns[i-1]===1&&ns[i]<60)value+=3;
          if(previous.length){
            for(const n of ns)value+=Math.min(...previous.map(m=>Math.abs(n-m)));
            for(const n of previous)value+=Math.min(...ns.map(m=>Math.abs(n-m)))*.72;
            value+=Math.abs(previous.at(-1)-ns.at(-1))*.55;
          }
          if(value<cost){best=ns;cost=value;}
        };
        score(notes);
        if(notes.length>=4&&notes.at(-2)>=62){
          const open=notes.slice();open.unshift(open.splice(-2,1)[0]-12);
          if(open.at(-1)-open[0]<=16)score(open);
        }
      }
    }
    return best||[];
  }
  function generate(p,chords,options={}){
    const o=settings(options),P=project(),map=P.clock(p),notes=[];
    const tick=1/(p.ppq||480),bassMode=o.style==='bass'||o.style==='moving';
    let prev=[],lastBass=null,priorEnd=null,visits=0;
    const add=(pitch,start,duration,accent=0)=>{
      if(!Number.isFinite(duration)||duration<eps)return;
      if(notes.length>=180000)throw Error('long');
      const length=Math.min(duration,Math.max(tick,duration*o.gate/100));
      notes.push({midiNote:pitch+o.octave*12,startTime:start,endTime:start+length,
        velocity:Math.round(Math.max(1,Math.min(127,o.velocity+accent)))});
    };
    const usable=c=>c&&(!c.uncertain||o.includeUncertain)&&!describe(c.symbol).silent;
    for(const [index,c] of chords.entries()){
      if(!usable(c))continue;
      if(priorEnd!=null&&c.start-priorEnd>map.meter(c.start).bar*.5){prev=[];lastBass=null;}
      const d=describe(c.symbol),next=chords[index+1],len=c.end-c.start;
      const low=nearest(d.low,lastBass??41),high=bassMode?[]:voices(d,prev);
      const fifthPc=d.tones.find(pc=>pc===(d.root+7)%12)??d.tones.at(-1);
      const fifth=nearest(fifthPc===d.low?d.root:fifthPc,low+3);
      const chord=(beat,duration,accent=0)=>{
        for(const [i,pitch] of high.entries())add(pitch,beat,duration,accent+(i===high.length-1?3:-2));
      };
      const arrivals=usable(next)&&Math.abs(next.start-c.end)<eps?describe(next.symbol):null;
      const endGoal=arrivals?nearest(arrivals.low,low):low;
      let start=c.start;
      if(o.style==='pad'){
        add(low,start,len,-9);chord(start,len,-3);
        start=c.end;
      }
      while(start<c.end-eps){
        if(++visits>90000)throw Error('long');
        const m=map.meter(start),loc=map.locate(start);
        const stop=Math.min(c.end,m.until,loc.start+m.bar),span=stop-start;
        if(span<=eps)throw Error('time');
        const triple=m.denominator>=8&&m.beatsPerMeasure>3&&m.beatsPerMeasure%3===0;
        const pulse=triple?m.unit*3:m.unit;
        const step=o.style==='broken'?(triple?m.unit:pulse/2):pulse;
        const count=Math.ceil(span/step-eps);
        if(count>180000)throw Error('long');
        const stride=Math.max(1,Math.ceil(count/2));
        for(let i=0;i<count;i++){
          const at=start+i*step,duration=Math.min(stop-at,step),anchor=i===0;
          const accent=anchor?5:i%2?-5:0,second=i===stride&&count>=3;
          if(o.style==='bass'){
            if(anchor||second)add(anchor?low:fifth,at,Math.min(stop-at,step*stride),accent);
          }else if(o.style==='moving'){
            let pitch=anchor?low:second?fifth:nearest(d.tones[1]??d.root,lastBass??low);
            if(!anchor&&i===count-1&&arrivals&&stop===c.end){
              // Approach the next bass by the nearest current chord tone.
              const options=d.tones.flatMap(pc=>[nearest(pc,endGoal-2),nearest(pc,endGoal+2)]).filter(n=>n!==endGoal);
              if(options.length)pitch=options.sort((a,b)=>Math.abs(a-endGoal)-Math.abs(b-endGoal)||Math.abs(a-lastBass)-Math.abs(b-lastBass))[0];
            }
            add(pitch,at,duration,accent);lastBass=pitch;
          }else if(o.style==='piano'){
            if(anchor||second){
              const length=Math.min(stop-at,step*stride);
              add(anchor?low:fifth,at,length,-6);
              chord(at,length*(anchor?.88:.66),anchor?1:-5);
            }
          }else if(o.style==='offbeat'){
            const offset=duration*.5;
            if(anchor)add(low,at,duration*.76,-8);
            chord(at+offset,duration-offset,i%2?-1:-7);
          }else if(o.style==='broken'){
            const line=[low,...high,...high.slice(0,-1).reverse()];
            add(line[i%line.length],at,duration,accent);
          }
        }
        start=stop;
      }
      prev=high;if(o.style!=='moving')lastBass=low;
      priorEnd=c.end;
    }
    return notes.sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
  }
  function makePart(p,o={},chords=p.chords||[]){
    const chordPart=settings(o),P=project();
    return P.track(styles[chordPart.style],p.tracks.length,{chordPart,notes:generate(p,chords,chordPart)});
  }
  // Hand edits to an accompaniment must never disappear on the next drag.
  // Compare against a replay of the *old* chord lane before replacing it.
  function pristine(p,t){
    if(!t.chordPart||drums(t))return false;
    const expected=generate(p,p.chords||[],t.chordPart);
    if(expected.length!==t.notes.length)return false;
    const keys=new Set(['midiNote','startTime','endTime','velocity','tail','played']);
    return t.notes.every((n,i)=>{
      if(Object.keys(n).some(k=>!keys.has(k)))return false;
      const a=expected[i];
      return a.midiNote===n.midiNote&&a.velocity===n.velocity&&!n.muted&&!n.choke&&!n.release&&
        Math.abs(n.startTime-a.startTime)<eps&&Math.abs(project().events.keyUp(n)-a.endTime)<eps;
    });
  }
  function change(session,chords,links){
    if(session.recording)throw Error('record');
    const p=session.p,next=parse(chords),changes=[],skipped=[];
    // Validate and render all target parts before touching any project data.
    for(const t of p.tracks){
      if(!t.chordPart)continue;
      const want=links?links.has(t):t.chordPart.linked;
      let notes;
      if(want){
        if(pristine(p,t))notes=generate(p,next,t.chordPart);
        else skipped.push(t);
      }
      changes.push({t,notes,linked:!!notes});
    }
    p.chords=next;
    for(const {t,notes,linked} of changes){
      t.chordPart={...t.chordPart,linked};
      if(notes)t.notes=notes;
    }
    session.commit();
    return {skipped,updated:changes.filter(c=>c.notes).length};
  }
  function write(session,part,target){
    if(session.recording)throw Error('record');
    if(!part?.notes?.length||!part.chordPart)throw Error('empty');
    if(target){
      if(!session.p.tracks.includes(target)||!pristine(session.p,target))throw Error('changed');
      target.notes=part.notes;target.chordPart=part.chordPart;
      target.visible=true;
    }else session.p.tracks.push(part);
    session.active=session.p.tracks.indexOf(target||part);
    session.selected=new Set(part.notes);session.commit();
  }
  return {describe,parse,edit,drag,replace,overlay,at,drums,identify,analyze,styles,settings,voices,generate,makePart,pristine,change,write};
})();
if(typeof module!=='undefined')module.exports=ChordTrack;
