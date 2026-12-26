'use strict';

// Historical projects predate stable track and note IDs. Preserve exact
// matches first, then use unique track identities and explicit note anchors.
// A change in array order alone never counts as a rewritten performance.
const RevisionDiff=(()=>{
  function same(a,b){
    if(a===b)return true;
    if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
    const left=Object.keys(a).filter(k=>k!=='played'),right=Object.keys(b).filter(k=>k!=='played');
    return left.length===right.length && left.every(k=>Object.hasOwn(b,k) && same(a[k],b[k]));
  }
  function pairTracks(left,right){
    const from=left.map(()=>-1),to=right.map(()=>-1);
    function match(i,j){from[i]=j;to[j]=i;}
    function unique(rows,indices,fn){
      const keys=new Map();
      rows.forEach((t,i)=>{
        if(indices[i]>=0)return;
        const value=fn(t);
        if(value!=null)keys.set(value,keys.has(value)?-1:i);
      });
      return keys;
    }
    for(const fn of [t=>t.id,t=>t.midiSource==null?null:t.midiSource+'/'+t.channel,
      t=>t.name?JSON.stringify([t.name,t.channel,t.patch]):null,t=>t.name||null,
      t=>JSON.stringify([t.fontId,t.patch,t.channel,t.color])]){
      const a=unique(left,from,fn),b=unique(right,to,fn);
      for(const [key,i] of a)if(i>=0 && b.get(key)>=0)match(i,b.get(key));
    }
    // A renamed or retimbred track with no remaining stable identity is
    // compared in place. Do not match arbitrary distant tracks by count.
    from.forEach((j,i)=>{if(j<0 && to[i]===-1)match(i,i);});
    return {from,to};
  }
  const noteKeys=['midiNote','startTime','endTime','velocity','release','tail','muted','choke','onOrder','offOrder'];
  const eventKeys=['beat','type','number','value','midiOrder'];
  const identify=keys=>n=>keys.map(k=>n[k]).join('|');
  function difference(before=[],after=[],events=false){
    const result={added:0,removed:0,changed:0,samples:[]};
    if(before.length===after.length && before.every((v,i)=>same(v,after[i])))return result;
    const record=(kind,a,b)=>{
      result[kind]++;
      if(result.samples.length<6)result.samples.push({kind,before:a,after:b});
    };
    let left=before,right=after;
    function pair(key,exact=false){
      const buckets=new Map();
      for(const n of left){
        const k=key(n);
        if(!buckets.has(k))buckets.set(k,[]);
        buckets.get(k).push(n);
      }
      const rest=[];
      for(const n of right){
        const prev=buckets.get(key(n))?.pop();
        if(!prev)rest.push(n);
        else if(!exact || !same(prev,n))record('changed',prev,n);
      }
      right=rest;left=[];
      for(const bucket of buckets.values())for(const n of bucket)left.push(n);
    }
    pair(identify(events?eventKeys:noteKeys),true);
    if(events)pair(identify(['beat','type','number']));
    else {
      pair(identify(['startTime','midiNote']));
      pair(identify(['startTime','endTime']));
      // Treat a short nudge as an edit. Distant additions with the same
      // pitch remain distinct from deleted notes.
      const byPitch=new Map(),found=new Set();
      left.sort((a,b)=>a.startTime-b.startTime);
      for(const n of left){
        if(!byPitch.has(n.midiNote))byPitch.set(n.midiNote,{at:0,notes:[]});
        byPitch.get(n.midiNote).notes.push(n);
      }
      right.sort((a,b)=>a.startTime-b.startTime);
      right=right.filter(n=>{
        const bucket=byPitch.get(n.midiNote);
        if(!bucket)return true;
        const {notes}=bucket;
        while(notes[bucket.at]?.startTime<n.startTime-1)bucket.at++;
        const candidate=notes[bucket.at];
        if(!candidate || candidate.startTime>n.startTime+1)return true;
        bucket.at++;found.add(candidate);record('changed',candidate,n);return false;
      });
      left=left.filter(n=>!found.has(n));
    }
    for(const n of right)record('added',null,n);
    for(const n of left)record('removed',n,null);
    return result;
  }
  function fields(a,b,ignored){
    const keys=new Set([...Object.keys(a),...Object.keys(b)]);
    return [...keys].filter(k=>!ignored.includes(k) && !same(a[k],b[k])).map(key=>({key,before:a[key],after:b[key]}));
  }
  const count=d=>d.added+d.changed+d.removed;
  function compare(a,b){
    const project=fields(a,b,['timestamp','tracks','played']);
    const tracks=[],left=a.tracks,right=b.tracks;
    const {from,to}=pairTracks(left,right);
    const totals={added:0,removed:0,changed:0,events:0};
    const order=from.filter(i=>i>=0),moved=new Set();
    if(order.some((n,i)=>i && n<order[i-1])){
      const sorted=order.slice().sort((x,y)=>x-y);
      order.forEach((n,i)=>{if(n!==sorted[i])moved.add(n);});
    }
    function row(i,j){
      const prev=left[i],next=right[j];
      const notes=difference(prev?.notes,next?.notes);
      const events=difference(prev?.events,next?.events,true);
      const changes=prev && next?fields(prev,next,['notes','events']):[];
      if(moved.has(j))changes.unshift({key:'order',before:i+1,after:j+1});
      if(prev && next && !count(notes) && !count(events) && !changes.length)return;
      for(const key of ['added','removed','changed'])totals[key]+=notes[key];
      totals.events+=count(events);
      const t=next||prev;
      tracks.push({i,j,color:t.color,name:t.name,patch:t.patch,changes,notes,events});
    }
    to.forEach((i,j)=>row(i,j));
    from.forEach((j,i)=>{if(j<0)row(i,j);});
    return {project,tracks,totals};
  }
  return {compare,difference,count,pairTracks};
})();
if(typeof module!=='undefined')module.exports=RevisionDiff;
