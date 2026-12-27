'use strict';

// Transform detached notes. The same result is used for the drawing,
// audition and final transaction, including every random deviation.
const Creative=(()=>{
  const up=n=>Math.max(n.startTime+1e-9,n.endTime-(n.tail||0));
  const clamp=(n,l,h)=>Math.min(h,Math.max(l,n));
  const pitchClass=key=>({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[key[0]]+(key[1]==='#'?1:key[1]==='b'?-1:0)+12)%12;
  function scale(key){
    const root=pitchClass(key);
    const degrees=key.endsWith('m')?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
    return {root,pcs:new Set(degrees.map(n=>(n+root)%12))};
  }
  function snapPitch(pitch,key,direction=1){
    const pcs=typeof key==='string'?scale(key).pcs:key.pcs;
    if(pcs.has(pitch%12))return pitch;
    if(direction<0 && pitch>0 || pitch===127)return pitch-1;
    return pitch+1;
  }
  function span(rows){
    let start=Infinity,end=0,lo=127,hi=0;
    for(const {n} of rows){
      start=Math.min(start,n.startTime);end=Math.max(end,up(n));
      lo=Math.min(lo,n.midiNote);hi=Math.max(hi,n.midiNote);
    }
    return {start,end,lo,hi};
  }
  function group(rows,pitch=false){
    const tracks=new Map();
    for(const row of rows){
      const {n,t}=row;
      const k=pitch?n.midiNote:0;
      if(!tracks.has(t))tracks.set(t,new Map());
      const m=tracks.get(t);
      if(!m.has(k))m.set(k,[]);
      m.get(k).push(row);
    }
    return [...tracks.values()].flatMap(m=>[...m.values()].map(arr=>arr.sort((a,b)=>a.n.startTime-b.n.startTime || a.n.midiNote-b.n.midiNote)));
  }
  function chords(rows,tolerance){
    const clusters=[];
    for(const r of rows){
      if(!clusters.length || r.n.startTime-clusters.at(-1)[0].n.startTime>tolerance)clusters.push([]);
      clusters.at(-1).push(r);
    }
    return clusters;
  }
  function transform(source,op,o={},p){
    const tick=1/Math.max(1,p.ppq||480);
    const rows=source.map(({t,n})=>({t,n:{...n}}));
    if(!rows.length)return [];
    const notes=rows.map(r=>r.n);
    const {start,end}=span(rows);
    const set=(n,at,until)=>{
      const length=Math.max(tick,until-at);
      n.startTime=Math.max(0,at);n.endTime=n.startTime+length;
      if(n.endTime>1e7 || !Number.isFinite(n.endTime))throw Error('编辑超出时间范围');
      delete n.tail;delete n.choke;
    };
    const shift=(n,d)=>set(n,n.startTime+d,up(n)+d);
    const step=1/Math.max(1,o.division||4);
    const signed=(i,k)=>{
      // Fixed, repeatable for an entire preview. Used only for musical timing.
      const f=Math.sin((o.seed||1)+i*23.17+k*137.9)*43758.5453;
      return 2*(f-Math.floor(f))-1;
    };
    const vel=(n,v)=>{if(n.velocity>0)n.velocity=clamp(Math.round(v),1,127);};
    if(op==='quantize'){
      const strength=(o.strength??100)/100,swing=(o.swing??50)/100;
      const origin=o.anchor==='first'?start:0;
      const align=x=>{
        const i=Math.round((x-origin)/step);
        return origin+(i+(i%2?2*swing-1:0))*step;
      };
      if(!strength)return rows;
      for(const n of notes){
        const from=n.startTime,until=up(n);
        const a=from+(align(from)-from)*strength;
        const b=o.ends?until+(align(until)-until)*strength:a+(until-from);
        if(Math.abs(a-from)+Math.abs(b-until)>1e-9)set(n,a,b);
      }
    }else if(op==='human'){
      const map=Project.clock(p);
      notes.forEach((n,i)=>{
        const d=signed(i,0)*(o.time||0)/1000;
        if(d)shift(n,map.beat(Math.max(0,map.seconds(n.startTime)+d))-n.startTime);
        vel(n,n.velocity+signed(i,1)*(o.amount||0));
      });
    }else if(op==='dynamics'){
      const min=o.min??1,max=o.max??127;
      if(min>max)throw Error('最低力度不能高于最高力度');
      for(const n of notes){
        const center=o.pivot??64;
        const scaled=center+(n.velocity-center)*(o.spread??100)/100+(o.offset||0);
        vel(n,clamp(scaled,min,max));
      }
    }else if(op==='ramp'){
      const last=notes.reduce((m,n)=>Math.max(n.startTime,m),start);
      for(const n of notes){
        const f=last===start?0:(n.startTime-start)/(last-start);
        vel(n,o.from+(o.to-o.from)*f**o.curve);
      }
    }else if(op==='reverse'){
      for(const n of notes)set(n,start+end-up(n),start+end-n.startTime);
    }else if(op==='mirror'){
      for(const n of notes)n.midiNote=clamp(2*o.pivot-n.midiNote,0,127);
    }else if(op==='scale'){
      const key=scale(o.key||p.key);
      for(const {t,n} of rows)if(!Project.events.kit(t))n.midiNote=snapPitch(n.midiNote,key,o.direction);
    }else if(op==='legato'){
      for(const track of group(rows)){
        const groups=chords(track,1e-7);
        for(let i=0;i+1<groups.length;i++){
          const to=groups[i+1][0].n.startTime-(o.gap||0)*tick;
          for(const {n} of groups[i])set(n,n.startTime,to);
        }
      }
    }else if(op==='cleanup'){
      // Keep origin references on preview rows only, never in the score.
      for(let i=0;i<rows.length;i++)rows[i].origin=source[i].n;
      const discard=new Set();
      for(const track of group(rows,true)){
        let prev,retained;
        for(const row of track){
          const {n}=row;
          if(prev){
            if(Math.abs(prev.startTime-n.startTime)<1e-8){
              (retained.merged??=[retained.origin]).push(row.origin);
              if(up(n)>=up(prev)){
                if(up(n)>up(prev))set(prev,prev.startTime,up(n));
                // Match the terminal release chosen by Edits.joinEdges.
                for(const k of ['release','zeroOn','offOrder','offMode','offSource']){
                  if(n[k]!=null)prev[k]=n[k];else delete prev[k];
                }
              }
              prev.velocity=Math.max(prev.velocity,n.velocity);
              if(!n.muted)delete prev.muted;
              discard.add(row);continue;
            }
            if(up(prev)>n.startTime)set(prev,prev.startTime,n.startTime);
          }
          prev=n;retained=row;
        }
      }
      return rows.filter(r=>!discard.has(r));
    }else if(op==='strum' || op==='arp'){
      const out=[];
      const map=Project.clock(p);
      for(const track of group(rows)){
        const sets=chords(track,(o.tolerance??12)*tick);
        for(const [idx,cluster] of sets.entries()){
          const {start:a,end:b}=span(cluster);
          const ordered=cluster.slice().sort((x,y)=>x.n.midiNote-y.n.midiNote);
          if(op==='strum'){
            if(o.direction==='down'||(o.direction==='alternate' && idx%2))ordered.reverse();
            ordered.forEach(({n},i)=>{
              const at=map.beat(map.seconds(a)+i*(o.delay||0)/1000);
              const length=up(n)-n.startTime;
              set(n,at,at+length);vel(n,n.velocity+i*(o.delta||0));
            });
            out.push(...ordered);
          }else{
            let sequence=[];
            for(let octave=0;octave<(o.octaves||1);octave++)for(const {t,n} of ordered){
              const midiNote=n.midiNote+12*octave;
              if(midiNote<=127)sequence.push({t,n:{...n,midiNote}});
            }
            if(o.direction==='down')sequence.reverse();
            if(o.direction==='bounce')sequence.push(...sequence.slice(1,-1).reverse());
            const until=Math.min(b,sets[idx+1]?.[0].n.startTime??Infinity);
            const count=Math.ceil((until-a)/step-1e-8);
            if(count+out.length>200000)throw Error('琶音过长，请分段处理或降低密度');
            for(let i=0;i<count;i++){
              const event=sequence[i%sequence.length],at=a+i*step;
              const n={...event.n};
              set(n,at,Math.min(until,at+step*(o.gate??85)/100));
              out.push({t:event.t,n});
            }
          }
        }
      }
      return out;
    }
    return rows;
  }
  function apply(s,source,rows){
    const originals=new Set(source.map(r=>r.n)),tracks=new Set(source.map(r=>r.t));
    if(s.pressureState&&rows[0]?.origin){
      const edits=typeof module!=='undefined'?require('./edits'):Edits,groups=[];
      for(const {origin,n,merged} of rows){
        if(merged)groups.push(merged);
        s.pressureState.replaced.set(origin,n);
      }
      if(groups.length)edits.joinEdges(s,groups);
    }
    for(const t of tracks)t.notes=t.notes.filter(n=>!originals.has(n));
    for(const {t,n} of rows)t.notes.push(n);
    s.selected=new Set(rows.map(r=>r.n));
    s.commit();
  }
  return {scale,snapPitch,span,transform,apply,up};
})();
if(typeof module!=='undefined')module.exports=Creative;
