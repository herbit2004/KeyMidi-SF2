'use strict';

// Reuse an imported MPE zone only after comparing it with the current
// project. Import extracts the member gestures and can hide setup-only
// rows. Allocating a fresh zone for a velocity edit would otherwise change
// ports, the order of member resets and even the number of tracks.
const MpeSource=(()=>{
  const X=typeof module!=='undefined'?require('./expression'):MPE;
  const E=Project.events;
  const ports=typeof module!=='undefined'?require('./smf-ports'):SmfPorts;
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const id=t=>t.midiSource+'/'+E.channelKey(t)+'/'+t.patch;
  const dim=e=>e.type==='pressure'||e.type==='bend'||e.type==='cc'&&(e.number===74||e.number===11);
  const address=(t,e)=>[E.channelKey(t),e.type,e.number??'',e.beat].join('/');
  const route=t=>[t.channel,t.midiPort,t.midiDevice,t.midiGroup,t.umpControls,t.mpe,t.midiSource,t.patch];
  const shape=n=>[n.startTime,n.endTime,n.tail,n.zeroTick,n.choke,n.onOrder,n.offOrder,n.offMode,n.offSource,n.midi2,
    !!n.muted||!n.velocity,n.expression?.range];
  const field=x=>[x.at,x.after,x.type,x.number,x.midiOrder];
  // A private working copy. The caller retains no parallel event list after
  // export. MPE restoration updates duration and filters some event arrays.
  function capture(p){
    const raw=p.tracks.map(t=>({...t,notes:t.notes.map(n=>({...n})),events:t.events.slice()}));
    const position=new Map(p.tracks.map((t,i)=>[t,i]));
    // Visible controls still point to the individual messages of the
    // original stream, even when restore hid zone setup or gestures.
    return result=>({raw,position:result.tracks.map(t=>position.get(t)),visible:result.tracks.map(t=>t.events)});
  }
  function project(p,read,state){
    if(!p.midiFile||p.midi2||!p.tracks.some(t=>t.mpe))return null;
    const {project:ref,origin}=read(p,capture);
    if(!origin||!ref.tracks.some(t=>t.mpe))return null;
    // Setup rows can disappear from the editor if their only messages
    // configure a zone. Keep their physical slot available for revoicing.
    const visible=new Set(origin.position);
    state.hidden=origin.raw.filter((t,i)=>!visible.has(i)&&!t.notes.length);
    if(ref.tracks.length!==p.tracks.length)return null;
    const {raw,position}=origin;
    const current=new Map(p.tracks.map(t=>[id(t),t]));
    if(current.size!==p.tracks.length)return null;
    let gestures,changed=false,controls=false;
    // Match by original source, port, channel and program, independently
    // of the order of the visible rows. A changed address, timing or gesture
    // shape requires the ordinary allocator, never a stale original file.
    for(const [i,before] of ref.tracks.entries()){
      const t=current.get(id(before)),out=raw[position[i]];
      if(!t||!equal(route(t),route(before))||t.notes.length!==before.notes.length)return null;
      if(!equal(t.events,before.events)){
        // For a level edit, keep inactive resets, member numbers and
        // unrelated controls. Do not guess which parameter, instrument
        // or zone a changed selector/data-entry message should affect.
        if(before.events.length!==t.events.length)return null;
        for(let j=0;j<t.events.length;j++){
          const was=before.events[j],e=t.events[j];
          if(equal(e,was))continue;
          if(e.type!=='cc'||e.number>=120||[0,32,6,38,96,97,98,99,100,101].includes(e.number)||
             !equal({...e,value:was.value},was))return null;
          const original=origin.visible[i][j];
          if(!original||address(t,original)!==address(t,was)||original.value!==was.value||
             !equal(original.midiOrder,was.midiOrder))return null;
          original.value=e.value;
          controls=changed=true;
        }
      }
      for(const k of ['name','midiText','midiEncoding','midiTextAt','midiEnd'])out[k]=t[k];
      for(const [j,n] of t.notes.entries()){
        const original=before.notes[j],target=out.notes[j];
        if(!equal(shape(n),shape(original)))return null;
        target.midiNote=n.midiNote;target.velocity=n.velocity;target.release=n.release;
        const points=n.expression?.points||[],prev=original.expression?.points||[];
        if(points.length!==prev.length)return null;
        for(const [k,x] of points.entries()){
          const old=prev[k];
          if(!equal(field(x),field(old)))return null;
          if(x.value===old.value)continue;
          // Only an unambiguous existing channel message is editable in
          // place. A chased onset or a reset may have no such message.
          if(!gestures){
            gestures=new Map();
            for(const a of raw)for(const e of a.events)if(dim(e)){
              const key=address(a,e);
              if(!gestures.has(key))gestures.set(key,[]);
              gestures.get(key).push(e);
            }
          }
          const at=X.time(n,x);
          const beat=p.smf?.division?at:Math.round(at*p.ppq)/p.ppq;
          const group=gestures.get(address(t,{...x,beat}));
          const matches=group?.filter(e=>X.control(e)===old.value&&equal(e.midiOrder,old.midiOrder));
          if(matches?.length!==1)return null;
          matches[0].value=x.type==='bend'?(x.value>>>18)-8192:x.value>>>25;
          changed=true;
        }
      }
    }
    const result={...p,tracks:raw};
    if(changed){
      // A member can carry several ringing notes. Re-extract the proposed
      // events and reject edits that would affect another note on the same
      // member or be rescaled by mid-note bend sensitivity changes.
      const check=Project.parse(result);
      X.restore(check);
      if(controls&&check.tracks.length!==current.size)return null;
      for(const t of check.tracks){
        const wanted=current.get(id(t));
        if(!wanted||wanted.notes.length!==t.notes.length)return null;
        if(controls&&!equal(wanted.events,t.events))return null;
        for(const [j,n] of t.notes.entries()){
          if(controls&&!equal(shape(n),shape(wanted.notes[j])))return null;
          const a=n.expression?.points||[],b=wanted.notes[j].expression?.points||[];
          if(a.length!==b.length||a.some((x,k)=>{
            const shift=x.type==='bend'?18:25;
            return !equal(field(x),field(b[k]))||x.value>>>shift!==b[k].value>>>shift;
          }))return null;
        }
      }
    }
    return result;
  }
  // MPE allocates 16 channels per output, not across the entire file.
  // A numeric port or named device must follow a newly allocated member.
  function convert(p,options={},native=null,state={}){
    const managers=new Map(),warnings=new Set(),tracks=[];
    const groups=ports.group(p.tracks);
    if(native){
      for(const t of p.tracks)if(t.mpe){
        const {manager,count}=t.mpe;
        managers.set(ports.port(t)*16+manager,count);
      }
      return {project:native,preserved:true,managers,warnings:[]};
    }
    if(!groups.size)return X.render(p,options);
    let count=0,base;
    for(const [port,rows] of groups){
      const local={...p,tracks:rows},label=ports.fields(port,rows[0].midiDevice);
      let plan;
      const oldManagers=new Set(rows.filter(t=>t.mpe).map(t=>t.mpe.manager));
      if(oldManagers.size===1&&(!options.zone||options.zone==='auto')&&options.mode!=='basic'){
        const zone=oldManagers.has(15)?'upper':'lower';
        try{plan=X.render(local,{...options,zone});}catch{/* Try the other zone if channel 10 is occupied. */}
      }
      if(!plan)plan=X.render(local,options);
      if(!base)base=plan.project;
      for(const word of plan.warnings)warnings.add(word);
      // A member returned by the allocator has no port or archived MTrk.
      // Reuse its previous physical channel's slot where the source is
      // clear, keeping independently routed metadata in the right track.
      if(plan.count){
        count+=plan.count;managers.set(port*16+plan.manager,plan.count);
        const source=new Map(rows.filter(t=>t.mpe&&t.midiSource!=null).map(t=>[t.channel,t]));
        if(!source.has(plan.manager)){
          const hidden=state.hidden?.find(t=>ports.port(t)===port&&t.channel===plan.manager);
          if(hidden)source.set(plan.manager,hidden);
        }
        for(const t of plan.project.tracks.slice(0,plan.count+1)){
          Object.assign(t,label);
          const old=source.get(t.channel);
          if(old&&p.midiFile){
            t.midiSource=old.midiSource;
            if(old.name)t.name=old.name;
          }
        }
      }
      tracks.push(...plan.project.tracks);
    }
    if(p.tracks.some(t=>t.mpe)&&options.mode!=='basic')warnings.add(
      typeof I18n!=='undefined'&&I18n.lang==='en'?
        'Rebuilding MPE members and resets to follow the edited gestures.':
        '将按当前表情重新分配 MPE 成员并生成复位消息。');
    return {project:{...base,tracks},warnings:[...warnings],managers,count};
  }
  return {project,convert};
})();
if(typeof module!=='undefined')module.exports=MpeSource;
