'use strict';

// All bulk edits operate on notes by identity. Leaving a tool or undoing
// once returns to the state before the entire gesture, across all tracks.
const Edits = (()=>{
  const X=typeof module!=='undefined'?require('./expression'):MPE;
  function dropTrack(s,t){
    const i=s.p.tracks.indexOf(t);
    if(i<0)return;
    s.allOff();s.p.tracks.splice(i,1);
    // Purge only gestures owned by removed keys, on either side of a
    // split channel, before transferring the surviving channel events.
    if(s.pressureState&&t.notes.length){
      for(const n of t.notes)s.pressureState.removed.add(n);
      const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
      keys.edit(s);
      s.pressureState=null;
    }
    s.transferChannel(t);
    if(!s.p.tracks.length)s.p.tracks.push(Project.track('0:0',0));
    s.active=bound(s.active-(s.active>i?1:0),0,s.p.tracks.length-1);
    s.selected.clear();s.commit();
  }
  function replace(target,note){
    for(const key of Object.keys(target))if(!(key in note))delete target[key];
    Object.assign(target,note);
  }
  function bounds(notes){
    let start=Infinity,end=-Infinity;
    for(const n of notes){start=Math.min(start,n.startTime);end=Math.max(end,n.endTime);}
    return start<end?{start,end}:null;
  }
  function clone(s,delta=0){
    const copies=new Set();
    for(const n of s.selected){
      const k=X.cloneNote(n);
      s.pressureState?.clones?.set(n,k);
      Project.events.shiftNote(k,n,delta,s.p);
      s.owners.get(n).notes.push(k);copies.add(k);
    }
    s.selected=copies;
  }
  function duplicate(s){
    const r=bounds(s.selected);
    if(!r)return;
    const origin=s.linkExpression?[...s.selected]:null;
    clone(s,r.end-r.start);
    if(origin)s.followExpression([...s.selected].map((n,i)=>[n,origin[i],s.owners.get(origin[i])]),true);
    s.commit();
  }
  // Both parts need one project tick of key-down time after the cut.
  // Allow floating-point residue from subtracting a sustained tail.
  function canSplit(n,beat,ppq=480){
    return Math.min(beat-n.startTime,Project.events.keyUp(n)-beat)>=1/ppq-1e-8;
  }
  function split(s,beat){
    const plans=[];
    try{
      for(const n of s.selected){
        if(!canSplit(n,beat,s.p.ppq))continue;
        const t=s.owners.get(n);
        plans.push([n,t,...X.splitNote(n,beat,s.automation?.lanes.get(t),s.automation?.end)]);
      }
    }catch(error){return s.notify(error.message);}
    if(!plans.length)return s.notify('请将播放头或剪刀放在音符内部');
    if(s.pressureState?.pairs?.size){
      const releases=new Map(plans.map(([n,,,right])=>[n,right]));
      for(const pair of s.pressureState.pairs.values())
        if(pair.off&&releases.has(pair.n))pair.n=releases.get(pair.n);
    }
    for(const [n,t,left,right] of plans){
      replace(n,left);
      t.notes.push(right);
      s.selected.add(right);
    }
    s.commit();
  }
  function groups(s,byPitch=true,selected=s.selected){
    const sorted=new Map();
    for(const n of selected){
      const t=s.owners.get(n);
      if(!sorted.has(t))sorted.set(t,new Map());
      const map=sorted.get(t), key=byPitch?n.midiNote:0;
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(n);
    }
    return [...sorted.values()].flatMap(map=>[...map.values()].map(ns=>ns.sort((a,b)=>a.startTime-b.startTime)));
  }
  function joinEdges(s,groups){
    if(s.pressureState?.pairs?.size){
      // The outer edges survive. Interior attacks and releases no longer
      // exist, while key pressure inside the joined span still sounds.
      const joined=new Map(),drop=new Map();
      for(const notes of groups){
        const last=notes.reduce((a,b)=>Project.events.keyUp(a)>Project.events.keyUp(b)?a:b);
        for(const n of notes)joined.set(n,{first:notes[0],last});
      }
      for(const [e,pair] of s.pressureState.pairs){
        const group=joined.get(pair.n);
        if(!group)continue;
        if(pair.n===(pair.off?group.last:group.first))pair.n=group.first;
        else{
          if(!drop.has(pair.owner))drop.set(pair.owner,new Set());
          drop.get(pair.owner).add(e);
        }
      }
      for(const [t,events] of drop)t.events=t.events.filter(e=>!events.has(e));
    }
  }
  // Drum grid drafts are detached so cancel/preview cannot mutate the roll.
  function finishDraft(s,originals,notes){
    if(!originals||!s.pressureState)return;
    const kept=new Set(notes);
    for(const [copy,n] of originals){
      if(kept.has(copy))s.pressureState.replaced.set(n,copy);
      else s.pressureState.removed.add(n);
    }
  }
  function glue(s,selected=s.selected){
    const remove=new Set(),plans=[];
    // Validate all groups before touching any of them. A rejected join
    // must leave the score, selection and undo stack intact.
    try{
      for(const notes of groups(s,true,selected)){
        if(notes.length<2)continue;
        plans.push([notes[0],X.joinNotes(notes),notes]);
        for(const n of notes.slice(1))remove.add(n);
      }
    }catch(error){return s.notify(error.message);}
    if(!remove.size)return s.notify('请选择同一轨道上的同音高音符');
    if(s.pressureState?.pairs?.size)joinEdges(s,plans.map(plan=>plan[2]));
    for(const [n,note] of plans)replace(n,note);
    s.selected=new Set([...selected].filter(n=>!remove.has(n)));
    for(const t of s.p.tracks)t.notes=t.notes.filter(n=>!remove.has(n));
    s.commit();
  }
  function mute(s){
    const muted=[...s.selected].some(n=>!n.muted);
    for(const n of s.selected)if(muted)n.muted=true;else delete n.muted;
    s.commit();
  }
  function pitches(s,pitch){
    const pitches=pitch==null?new Set([...s.selected].map(n=>n.midiNote)):new Set([pitch]);
    const tracks=pitch==null?new Set([...s.selected].map(n=>s.owners.get(n))):[s.current];
    s.selected=new Set();
    for(const t of tracks)for(const n of t.notes)if(pitches.has(n.midiNote))s.selected.add(n);
    s.change('selection');
  }
  function ramp(notes,x1,y1,x2,y2,curve=1){
    if(x1===x2)return;
    for(const n of notes){
      const u=(n.startTime-x1)/(x2-x1);
      if(u<-.000001 || u>1.000001)continue;
      n.velocity=bound(Math.round(y1+(y2-y1)*Math.max(0,u)**curve),0,127);
    }
  }
  return {bounds,clone,duplicate,canSplit,split,groups,glue,mute,pitches,ramp,dropTrack,joinEdges,finishDraft};
})();
if(typeof module!=='undefined')module.exports=Edits;
