'use strict';

// Inspect the same attack-time state as Session.trigger. Read the existing
// compiled lanes. Recompiling with pedal updates would modify note tails.
const MidiCheck=(()=>{
  const imports=new WeakMap();
  function remember(ref,source,warnings=[]){
    if(ref&&source)imports.set(ref,{...source,warnings:warnings.slice()});
    return ref;
  }
  function origin(s){
    const seq=s.p.smf?.sequence;
    if(seq)return {format:2,total:seq.names.length,index:seq.index,division:s.p.smf?.division||s.p.ppq};
    return imports.get(s.documentRef)||null;
  }
  const keys={0:'bank',32:'bank',1:'mod',7:'volume',11:'expression',64:'damper',66:'sostenuto',67:'soft'};
  const rank={patch:0,sample:1,binding:2,gm:3,extension:4};
  function record(events,e,t){
    const kind=e.type==='cc'?keys[e.number]||'cc':e.type;
    const item=events[kind]??={kind,count:0,min:e.value,max:e.value,beat:e.beat,t,event:e};
    if(e.beat<item.beat){item.beat=e.beat;item.t=t;item.event=e;}
    item.count++;item.min=Math.min(item.min,e.value);item.max=Math.max(item.max,e.value);
  }
  const expression=typeof module!=='undefined'?require('./expression'):MPE;
  // A stream represents an output route, including all of its source parts.
  // Constant setup values on two independent channels are not a fade.
  // Keep a sparse envelope for the inline previews. Dense bursts retain
  // their extrema and exit value without retaining a second event array.
  function contour(data,lines,events,e,t){
    const {type,number,beat}=e;
    if(type!=='cc'&&type!=='bend'&&type!=='pressure'&&type!=='poly')return;
    data.controlTotals[type]++;
    const key=type+(number??''),value=expression.control(e);
    let line=lines.get(key);
    if(!line){
      line={event:e,t,beat,count:1,changes:0,min:e.value,max:e.value,last:value,
        native:e.midi2!=null,low:value,high:value,first:value,points:null};
      lines.set(key,line);
      return;
    }
    line.count++;
    if(e.midi2!=null)line.native=true;
    if(value===line.last)return;
    if(!line.changes++){
      line.change={event:e,t,beat};
      line.points=[];
      data.moving++;
    }
    line.min=Math.min(line.min,e.value);line.max=Math.max(line.max,e.value);
    line.low=Math.min(line.low,value);line.high=Math.max(line.high,value);
    line.last=value;
    const start=events[0].beat,duration=events.at(-1).beat-start;
    if(line.changes===1)line.start=duration?Math.round((line.beat-start)*40/duration):20;
    const x=duration?Math.round((beat-start)*40/duration):20;
    const p=line.points.at(-1);
    if(!p || p.x!==x)line.points.push({x,lo:value,hi:value,last:value});
    else{p.lo=Math.min(p.lo,value);p.hi=Math.max(p.hi,value);p.last=value;}
  }
  const earlier=(a,b)=>!b||a.beat<b.beat||a.beat===b.beat&&rank[a.kind]<rank[b.kind];
  function create(session){
    const s=session,p=s.p,audio=s.audio,lanes=s.automation.lanes;
    const saved=s.last,ref=s.documentRef,bank=audio.font,stock=audio.builtin,bankCount=audio.banks.size;
    const stale=()=>s.p!==p||s.last!==saved||s.documentRef!==ref||s.recording||
      audio.font!==bank||audio.builtin!==stock||audio.banks.size!==bankCount;
    const data={
      source:origin(s),system:s.filePlayback?.report,tracks:[],check:[],channels:new Map(),events:Object.create(null),problems:Object.create(null),
      curves:[],moving:0,controlTotals:{bend:0,cc:0,pressure:0,poly:0},
      notes:0,active:0,matched:0,parts:0,covered:0,partial:0,controls:0,drums:0,shared:0,changes:0,
      range:{min:128,max:0},tempo:{initial:p.bpm,min:p.bpm,max:p.bpm,count:0},
      meter:{initial:p.beatsPerMeasure+'/'+p.denominator,count:0}
    };
    const cache=new WeakMap();
    let cached=0,solo=false;
    const possible=(sound,preset,pitch,velocity)=>{
      const k=Number.isInteger(pitch)?pitch*128+velocity:pitch+'/'+velocity;
      let matched=cache.get(preset);
      if(matched?.has(k))return matched.get(k);
      const hit=sound.match(preset,pitch,velocity);
      const ok=!hit.length?false:hit.extendedFrom??true;
      if(cached<16384){
        if(!matched)cache.set(preset,matched=new Map());
        matched.set(k,ok);cached++;
      }
      return ok;
    };
    function issue(r,kind,n,patch,pitch,edge){
      const impact={kind,n,beat:n.startTime,t:r.t,requested:patch.requested,actual:patch.actual,pitch};
      if(edge!=null)impact.edge=edge;
      const prior=r.issues[kind];
      if(!prior||earlier(impact,prior))r.issues[kind]={...impact,count:(prior?.count||0)+1};
      else prior.count++;
      if(earlier(impact,r.first))r.first=impact;
      if(earlier(impact,data.first))data.first=impact;
      const problem=data.problems[kind]??={count:0,rows:0};
      if(!prior)problem.rows++;
      problem.count++;
    }
    function extra(kind,count,t,beat,n){
      const item=data.events[kind]??={kind,count:0,t,beat,n};
      if(beat<item.beat){item.t=t;item.beat=beat;item.n=n;}
      item.count+=count;
    }
    function* examine(){
      const fixed=[];
      let bpm=p.bpm,meter=data.meter.initial;
      for(const e of p.tempos){
        const a=data.tempo;
        if(e.bpm!==bpm){a.count++;a.beat??=e.beat;bpm=e.bpm;}
        a.min=Math.min(a.min,e.bpm);a.max=Math.max(a.max,e.bpm);
        yield;
      }
      for(const e of p.meters){
        const sig=e.beatsPerMeasure+'/'+e.denominator,a=data.meter;
        if(sig!==meter){a.count++;a.beat??=e.beat;meter=sig;a.last=sig;}
        yield;
      }
      // Count each event once even when its lane drives multiple parts.
      for(const [index,t] of p.tracks.entries()){
        const key=lanes.get(t)||t;
        let channel=data.channels.get(key);
        if(!channel){
          data.channels.set(key,channel={id:t.channel,count:0,events:Object.create(null),first:t});
          // Use the compiled chronological order, including simultaneous
          // controls carried on a different source track of this channel.
          const state=Project.events.state(),lines=new Map();
          let last;
          for(const event of key.events){
            const owner=s.automation.owners.get(event)||t;
            contour(data,lines,key.events,event,owner);
            record(data.events,event,owner);record(channel.events,event,owner);
            if(event.type==='cc'||event.type==='program')Project.events.apply(state,event);
            if(event.type==='program'){
              const current=s.program(owner,state);
              if(last!=null&&last!==current){
                data.changes++;
                if(!data.change||event.beat<data.change.beat)
                  data.change={t:owner,event,beat:event.beat,from:last,to:current};
              }
              last=current;
            }
            yield;
          }
          for(const line of lines.values()){
            (line.changes?data.curves:fixed).push(line);
            yield;
          }
        }
        if(++channel.count===2)data.shared++;
        if(t.solo&&t.visible)solo=true;
        const row={t,index,channel,drum:Project.events.kit(t),source:t.midiSource,
          issues:Object.create(null),notes:t.notes.length,active:0,matched:0,min:128,max:0};
        row.firstEvent=t.events[0]||t.umpControls?.[0];
        if(t.umpControls?.length)extra('ump',t.umpControls.length,t,t.umpControls[0].beat);
        data.tracks.push(row);data.notes+=t.notes.length;
        yield;
      }
      for(const line of fixed){data.curves.push(line);yield;}
      for(const r of data.tracks){
        const t=r.t,lane=(s.playbackLanes||lanes).get(t),patches=new Map();
        r.audible=p.folders?.length?s.folderMix.audible(t):!!(t.visible&&!t.mute&&t.level>0&&(!solo||t.solo));
        const check=n=>{
          if(n.expression?.points?.length)extra('perNote',n.expression.points.length,t,n.startTime,n);
          if(!r.firstNote||n.startTime<r.firstNote.startTime)r.firstNote=n;
          if(n.muted||n.velocity<=0||(lane?.soundingEnd(n)??n.endTime)<=n.startTime)return;
          if(!r.attack||n.startTime<r.attack.startTime)r.attack=n;
          r.active++;data.active++;
          r.min=Math.min(r.min,n.velocity);r.max=Math.max(r.max,n.velocity);
          const state=lane?.fileLocal||lane?.playbackEvents.length?lane.at(n.startTime,n.onOrder):undefined;
          const requested=s.program(t,state),pitch=Project.pitch(t,n.midiNote);
          const hint=state?.fileVoice;
          const keyed=Project.events.keyedEffects(hint?.patch??requested);
          const key=hint?requested+'/'+hint.patch+'/'+hint.kit:requested;
          const cacheKey=keyed?key+'/'+pitch:key;
          let patch=patches.get(cacheKey);
          if(!patch){
            const actual=s.resolve(t,state,pitch),sound=audio.bankFor(actual,t),preset=sound?.index.get(actual);
            patch={requested,actual,sound,preset};
            if(patches.size<64)patches.set(cacheKey,patch);
            else r.more=true;
          }
          if(!r.patch || n===r.attack){
            r.patch=patch;r.drum=hint?.kit??Project.events.kit(t,requested,state?.program!=null);
          }
          if(!patch.preset){
            issue(r,'patch',n,patch,pitch);return;
          }
          if(patch.actual!==requested)issue(r,'gm',n,patch,pitch);
          if(t.fontId&&audio.banks.get(t.fontId)!==patch.sound)issue(r,'binding',n,patch,pitch);
          const match=possible(patch.sound,patch.preset,pitch,n.velocity);
          if(match===false){
            issue(r,'sample',n,patch,pitch);return;
          }
          if(match!==true)issue(r,'extension',n,patch,pitch,match);
          r.matched++;data.matched++;
        };
        for(const n of t.notes){check(n);yield;}
        r.programs=new Set(Array.from(patches.values(),x=>x.requested)).size;
        for(const issue of Object.values(r.issues))data.check.push({r,issue});
        if(r.active){
          data.parts++;
          if(r.drum)data.drums++;
          if(r.matched===r.active)data.covered++;
          else if(r.matched)data.partial++;
          data.range.min=Math.min(data.range.min,r.min);data.range.max=Math.max(data.range.max,r.max);
        }else if(!r.notes&&r.firstEvent)data.controls++;
        yield;
      }
      return data;
    }
    const max=Math.max(1,s.owners.size+s.automation.owners.size+p.tracks.length*2+p.tempos.length+p.meters.length);
    const iterator=examine();
    let count=0,done=false,cancelled=false;
    function advance(limit=2048,budget=5,now=()=>performance.now()){
      if(done||cancelled)return done;
      if(stale()){cancel();return false;}
      const start=now();
      for(let i=0;i<limit;i++){
        if(iterator.next().done){done=true;return true;}
        count++;
        if((i&15)===15&&now()-start>=budget)break;
      }
      return false;
    }
    function cancel(){cancelled=true;iterator.return();}
    return {advance,cancel,stale,get cancelled(){return cancelled;},get done(){return done;},
      get progress(){return done?1:Math.min(.995,count/max);},get result(){return done?data:null;}};
  }
  return {remember,origin,create};
})();
if(typeof module!=='undefined')module.exports=MidiCheck;
