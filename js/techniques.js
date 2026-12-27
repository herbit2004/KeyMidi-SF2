'use strict';

// The project continues to own ordinary MIDI notes and channel events. These
// helpers build a detached proposal so audition and export use the same data.
const Technique=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const eps=1e-8,cap=180000;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const int=(v,a,b)=>{
    if(!Number.isInteger(v)||v<a||v>b)throw Error('bounds');
    return v;
  };
  const kit=t=>E.rhythm(t);
  const patch=value=>{
    if(typeof value!=='string'||!/^\d{1,5}:\d{1,3}$/.test(value))throw Error('patch');
    const [bank,program]=value.split(':').map(Number);
    int(bank,0,16383);int(program,0,127);
    return value;
  };
  const linear=[1,32,64,96,127];
  function curve(points){
    if(!Array.isArray(points)||points.length!==5)throw Error('curve');
    return points.map((n,i)=>{
      if(i&&n<points[i-1])throw Error('curve');
      return int(n,1,127);
    });
  }
  function profiles(list){
    if(!Array.isArray(list)||list.length>4096)throw Error('curve');
    return list.map(o=>{
      if(!o||typeof o.fontId!=='string'||!/^[a-zA-Z0-9._:-]{1,100}$/.test(o.fontId))throw Error('curve');
      return {fontId:o.fontId,patch:patch(o.patch),points:curve(o.points)};
    });
  }
  function mapVelocity(points,v){
    if(!points||v<=0)return v;
    v=clamp(v,1,127);
    let i=1;
    while(i<4&&v>linear[i])i++;
    const x=(v-linear[i-1])/(linear[i]-linear[i-1]);
    return Math.round(points[i-1]+(points[i]-points[i-1])*x);
  }
  const instrument=(p,t,program=t.patch)=>p.velocityProfiles?.find(o=>o.patch===program&&o.fontId===(t.fontId||'builtin'));
  const velocity=(p,t,v,program=t.patch)=>mapVelocity(t.velocityCurve||instrument(p,t,program)?.points,v);
  function setCurve(s,t,scope,points,bake=false){
    if(s.recording||!s.p.tracks.includes(t))throw Error('stale');
    const p=s.p,active=points?curve(points):null;
    if(scope==='track'){
      if(active)t.velocityCurve=active;else delete t.velocityCurve;
    }else{
      const old=instrument(p,t),profiles=(p.velocityProfiles||[]).filter(o=>o!==old);
      if(active)profiles.push({fontId:t.fontId||'builtin',patch:t.patch,points:active});
      if(profiles.length)p.velocityProfiles=profiles;else delete p.velocityProfiles;
      // Switch this track to the shared response, preserving other overrides.
      delete t.velocityCurve;
    }
    if(bake)for(const n of t.notes){
      if(bake==='selection'&&!s.selected.has(n))continue;
      n.velocity=velocity(p,t,n.velocity);
    }
    s.commit();
  }
  const reserved=new Set([0,1,6,32,38,64,66,96,97,98,99,100,101]);
  function custom(o){
    if(!o||typeof o!=='object'||Array.isArray(o))throw Error('preset');
    const cfg={cc:int(o.cc??-1,-1,119),from:int(o.from??85,0,127),to:int(o.to??110,0,127),
      bend:int(o.bend??0,-1200,1200),mod:int(o.mod??-1,-1,127),program:o.program?patch(o.program):''};
    if(reserved.has(cfg.cc))throw Error('reserved');
    if(cfg.program.startsWith('128:'))throw Error('patch');
    if(!cfg.bend&&cfg.cc===-1&&cfg.mod===-1&&!cfg.program)throw Error('preset');
    return cfg;
  }
  function presets(list){
    if(!Array.isArray(list)||list.length>128)throw Error('preset');
    return list.map(o=>{
      if(typeof o?.name!=='string'||!o.name.trim()||o.name.length>40)throw Error('name');
      return {name:o.name.trim(),...custom(o)};
    });
  }
  function mergePreset(list,item){
    const fresh=presets([item])[0];
    return [fresh,...(list||[]).filter(o=>o.name!==fresh.name)].slice(0,128);
  }
  // Every generated hit carries its offset from its painted cell, not an
  // absolute beat. A pasted, transposed or moved roll remains editable.
  const strokeTypes=['single','flam','roll','triplet','six'];
  function brush(o={}){
    const kind=o.kind??'single';
    if(!strokeTypes.includes(kind))throw Error('stroke');
    return {kind,count:int(o.count??4,2,16),delay:int(o.delay??23,1,120),
      alternate:int(o.alternate??24,0,100),prob:int(o.prob??100,0,100),
      seed:int(o.seed??1,0,999999),velocity:int(o.velocity??96,1,127)};
  }
  function stroke(o){
    if(!Number.isFinite(o?.offset)||o.offset<0||o.offset>4)throw Error('stroke');
    return {...brush(o),offset:o.offset,index:int(o.index,0,15),...(o.skipped?{skipped:true}:{})};
  }
  const anchor=n=>n.startTime-(n.stroke?.offset||0);
  function chance(seed,pitch,beat){
    // One seeded draw per cell. Changing the velocity, density or preview
    // transport never re-rolls the probability decision.
    let n=(Math.imul(seed+1,1664525)^Math.imul(pitch+11,1013904223)^Math.imul(Math.round(beat*1920),134775813))>>>0;
    n=Math.imul(n^(n>>>16),0x45d9f3b);
    n=Math.imul(n^(n>>>16),0x45d9f3b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  function hits(map,pitch,start,until,o={},level=(_p,v)=>v){
    const cfg=brush(o),span=until-start;
    if(!(span>0&&span<=4+eps&&start>=0&&until<=1e7))throw Error('time');
    const flam=cfg.kind==='flam',count=({single:1,flam:2,roll:cfg.count,triplet:3,six:6})[cfg.kind];
    const skipped=chance(cfg.seed,pitch,start)>=cfg.prob/100;
    const a=map.seconds(start),delay=Math.min(span*.45,map.beat(a+cfg.delay/1000)-start);
    const notes=[];
    for(let i=0;i<(skipped?1:count);i++){
      const offset=flam?i*delay:i*span/count;
      const v=flam?(i?1:.48):(i%2?1-cfg.alternate/100:1);
      const length=flam?(i?span-delay:delay):span/count;
      const velocity=level(pitch,clamp(Math.round(cfg.velocity*v),1,127));
      const n={midiNote:pitch,startTime:start+offset,endTime:start+offset+Math.min(.25,length*.83),velocity,
        stroke:{...cfg,index:i,offset}};
      if(skipped){n.muted=true;n.stroke.skipped=true;}
      notes.push(n);
    }
    return notes;
  }
  function windows(notes){
    const groups=[];
    for(const n of notes){
      const last=groups.at(-1),end=E.keyUp(n);
      if(last&&n.startTime<last.end-eps){last.end=Math.max(last.end,end);last.count++;}
      else groups.push({start:n.startTime,end,count:1});
    }
    return groups;
  }
  function noteEdits(input,mode,o,map,tick,t){
    const out=[],duration=int(o.length??43,5,100);
    const gap=int(o.gap??150,0,1000),overlap=int(o.overlap??24,0,120);
    const ms=int(o.ms??54,10,300),interval=int(o.interval??1,-12,12),rate=int(o.rate??10,2,32);
    function put(n,start,end,pitch=n.midiNote,velocity=n.velocity,release=false){
      if(pitch<0||pitch>127||pitch+(t.transpose||0)<0||pitch+(t.transpose||0)>127)throw Error('pitch');
      if(!Number.isFinite(end)||end<=start||end>1e7)throw Error('time');
      if(out.length>=cap)throw Error('long');
      const copy={...n,startTime:start,endTime:end,midiNote:pitch,velocity};
      delete copy.tail;delete copy.choke;delete copy.stroke;
      if(start!==n.startTime)delete copy.onOrder;
      if(end!==E.keyUp(n))delete copy.offOrder;
      if(!release)delete copy.release;
      out.push(copy);
    }
    if(mode==='legato'||mode==='bow'){
      // Match adjacent onset groups by nearest available pitch. Preserve
      // staves with independent ranges, and release repeated pitches early.
      const groups=[];
      for(const n of input){
        if(!groups.length||n.startTime-groups.at(-1)[0].startTime>eps)groups.push([]);
        groups.at(-1).push(n);
      }
      for(const [i,group] of groups.entries()){
        const next=groups[i+1]||[],free=new Set(next);
        for(const n of group){
          const original=E.keyUp(n);
          let best=null;
          if(free.size)for(const x of free)if(!best||Math.abs(x.midiNote-n.midiNote)<Math.abs(best.midiNote-n.midiNote))best=x;
          if(!best||Math.abs(best.midiNote-n.midiNote)>12||Math.abs(map.seconds(best.startTime)-map.seconds(original))*1000>gap){
            out.push({...n});continue;
          }
          free.delete(best);
          const repeated=next.some(x=>x.midiNote===n.midiNote);
          let end=repeated?best.startTime-tick:map.beat(map.seconds(best.startTime)+overlap/1000);
          end=Math.min(end,E.keyUp(best)-tick,groups[i+2]?.[0].startTime??Infinity);
          if(end<=n.startTime+eps){out.push({...n});continue;}
          put(n,n.startTime,end,n.midiNote,mode==='bow'&&i?Math.max(1,n.velocity-5):n.velocity,true);
        }
      }
      return out;
    }
    for(const n of input){
      const start=n.startTime,end=E.keyUp(n),len=end-start;
      const sec=map.seconds(start),span=map.seconds(end)-sec;
      if(mode==='staccato'){
        put(n,start,start+Math.min(len,Math.max(tick,len*duration/100)),n.midiNote,n.velocity,true);
        continue;
      }
      const grace=mode==='grace'||mode==='mordent';
      if(grace){
        const count=mode==='grace'?1:2;
        if(len<(count+1)*tick){out.push({...n});continue;}
        const brief=Math.min(ms/1000,span/(count+2));
        let at=start;
        for(let i=0;i<count;i++){
          const next=map.beat(sec+brief*(i+1));
          const upper=i===count-1;
          put(n,at,next,n.midiNote+(upper?interval:0),Math.max(1,Math.round(n.velocity*(upper?.68:.91))));
          at=next;
        }
        put(n,at,end,n.midiNote,n.velocity,true);
        continue;
      }
      const count=Math.max(1,Math.min(Math.floor(len/tick),Math.round(span*rate)));
      if(count>4096||out.length+count>cap)throw Error('long');
      for(let i=0;i<count;i++){
        const a=map.beat(sec+i*span/count),z=map.beat(sec+(i+1)*span/count);
        const pitch=n.midiNote+(mode==='trill'&&i%2?interval:0);
        const strength=mode==='roll'?(.64+.36*(i+1)/count)*(i%2?.82:1):i%2?.84:1;
        put(n,a,i===count-1?end:a+(z-a)*.91,pitch,clamp(Math.round(n.velocity*strength),1,127),i===count-1);
      }
    }
    return out;
  }

  const actual={mute:'0:28',harmonic:'0:31',pizz:'0:45',ensemble:'0:44'};
  function eventsFor(p,t,groups,mode,o,map,lane){
    const events=[],cc=(beat,number,value)=>push({type:'cc',beat,number,value});
    const push=e=>{
      if(events.length>=cap)throw Error('long');
      events.push(e);
    };
    const program=(beat,key)=>{
      const [bank,num]=key.split(':').map(Number);
      cc(beat,0,bank>>7);cc(beat,32,bank&127);
      push({type:'program',beat,value:num});
    };
    const cfg=mode==='custom'?custom(o):null;
    const cents=cfg?cfg.bend:mode==='vibrato'?int(o.depth??28,1,120):actual[mode]?0:int(o.cents??200,-1200,1200);
    const speed=int(o.hz??6,2,10),ratio=int(o.rise??45,5,95)/100;
    const patchKey=cfg?.program||actual[mode];
    let touched=0;
    for(const {start,end} of groups){
      const initial=lane.at(start),final=lane.at(end),a=map.seconds(start),seconds=map.seconds(end)-a;
      const beat=f=>map.beat(a+f*seconds);
      const writeBend=(b,v)=>push({type:'bend',beat:b,value:clamp(Math.round(v),-8192,8191)});
      const target=Math.abs(cents)/100,range=Math.max(initial.range,Math.ceil(target));
      if(cents&&range!==initial.range)for(const e of E.rangeEvents(start,range,initial))push(e);
      if(patchKey)program(start,patchKey);
      if(cents){
        const neutral=initial.bend*initial.range/range;
        const magnitude=(cents>0?8191:8192)*cents/100/range;
        if(mode==='vibrato'){
          const steps=Math.min(1024,Math.max(3,Math.round(seconds*speed*10)));
          for(let i=0;i<steps;i++){
            const f=i/steps;
            const depth=Math.min(1,f*5,(1-f)*7);
            writeBend(i?beat(f):start,neutral+Math.sin(f*seconds*speed*2*Math.PI)*depth*magnitude);
          }
        }else{
          const steps=clamp(Math.round(seconds*ratio*64),3,64);
          for(let i=0;i<=steps;i++){
            const f=i/steps,t=f*f*(3-2*f),amount=mode==='slide'?-(1-t):t;
            writeBend(i?beat(f*ratio):start,neutral+amount*magnitude);
          }
        }
      }
      if(cfg?.cc>=0){
        // ramp() supplies coordinates only. Attach the event type/controller
        // at every point and reach the target before restoring the lane.
        const reach=end-Math.min((end-start)*.1,1/(p.ppq||480));
        for(const e of E.ramp(start,reach,cfg.from,cfg.to,'smooth'))cc(e.beat,cfg.cc,e.value);
      }
      if(cfg?.mod>=0)cc(start,1,cfg.mod);
      // Return to the underlying lane at key-up, not a hard-coded center.
      if(cents){
        if(range!==initial.range)for(const e of E.rangeEvents(end,final.range,final))push(e);
        writeBend(end,final.bend);
      }
      const restore=k=>{
        cc(end,k,final.cc[k]??({7:127,10:64,11:127,71:64,74:64})[k]??0);
        if(E.highByte(k)&&final.cc[k+32]!=null)cc(end,k+32,final.cc[k+32]);
      };
      if(cfg?.cc>=0)restore(cfg.cc);
      if(cfg?.mod>=0&&cfg.cc!==1)restore(1);
      if(patchKey){
        program(end,final.program==null?t.patch:final.bank+':'+final.program);
        // An earlier Bank Select can be waiting for a later Program Change.
        cc(end,0,final.cc[0]??0);cc(end,32,final.cc[32]??0);
      }
      const first=E.upper(lane.events,start);
      for(let i=first;i<lane.events.length&&lane.events[i].beat<end-eps;i++){
        const x=lane.events[i];
        if(x.type==='bend'&&cents||patchKey&&(x.type==='program'||x.type==='cc'&&[0,32].includes(x.number))||
          x.type==='cc'&&(x.number===cfg?.cc||x.number===1&&cfg?.mod>=0||cents&&[6,38,96,97,100,101].includes(x.number)))touched++;
      }
    }
    events.sort(E.compare);
    return {events,touched,patchKey};
  }
  const noteModes=new Set(['grace','mordent','trill','tremolo','roll','legato','bow','staccato']);
  const channelModes=new Set(['slide','bend','vibrato','custom',...Object.keys(actual)]);
  function plan(p,t,selected,mode,o={}){
    if(!p.tracks.includes(t))throw Error('stale');
    if(!noteModes.has(mode)&&!channelModes.has(mode))throw Error('mode');
    const source=t.notes.filter(n=>selected.has(n)&&!n.muted&&n.velocity>0).sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
    if(!source.length)throw Error('empty');
    if(kit(t)&&!['roll','tremolo','staccato'].includes(mode))throw Error('kit');
    if(source.length>cap)throw Error('long');
    const originals=new Set(source),map=E.clock(p),tick=1/(p.ppq||480);
    const siblings=p.tracks.filter(v=>v===t||t.channel!=null&&v.channel===t.channel);
    const baseline=siblings.flatMap(v=>v.events).sort(E.compare),lane=E.lane(baseline);
    let notes=source,events=[],other=0,touched=0,chords=0,patchKey;
    if(noteModes.has(mode)){
      notes=noteEdits(source,mode,o,map,tick,t).sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
    }else{
      const groups=windows(source);
      chords=groups.filter(g=>g.count>1).length;
      for(const part of siblings)for(const n of part.notes){
        if(originals.has(n)||n.muted||!n.velocity)continue;
        const j=E.upper(groups,n.startTime,'end');
        if(j<groups.length&&groups[j].start<n.endTime-eps)other++;
      }
      ({events,touched,patchKey}=eventsFor(p,t,groups,mode,o,map,lane));
    }
    const playback=events.length?E.lane([...baseline,...events].sort(E.compare)):lane;
    return {p,t,originals,notes,events,playback,shared:siblings.length-1,other,touched,chords,patchKey,mode};
  }
  function apply(s,proposal,preset=null){
    const {p,t,originals,notes,events}=proposal;
    if(s.recording||s.p!==p||!p.tracks.includes(t))throw Error('stale');
    if(preset)p.articulations=mergePreset(p.articulations,preset);
    if(events.length)t.events=t.events.concat(events).sort(E.compare);
    else t.notes=t.notes.filter(n=>!originals.has(n)).concat(notes).sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
    t.visible=true;s.active=p.tracks.indexOf(t);s.selected=new Set(notes);
    s.commit();
  }
  return {linear,curve,profiles,velocity,instrument,mapVelocity,setCurve,kit,custom,presets,mergePreset,
    brush,stroke,hits,chance,anchor,actual,plan,apply,channelModes,noteModes};
})();
if(typeof module!=='undefined')module.exports=Technique;
