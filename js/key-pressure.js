'use strict';

// MIDI 1 poly pressure addresses a port, channel and key, not the MTrk
// holding the A0 packet. Keep this address distinct from Channel Pressure
// and from MIDI 2.0 points already attached to a note by the UMP reader.
const KeyPressure=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const live=n=>!n.muted&&n.velocity>0;
  const has=t=>t.events?.some(e=>e.type==='poly');
  function index(rows,keyOf){
    const byKey=new Map();
    for(const row of rows){
      const k=keyOf(row);
      if(!byKey.has(k))byKey.set(k,[]);
      byKey.get(k).push(row);
    }
    for(const [k,list] of byKey){
      list.sort((a,b)=>a.start-b.start);
      byKey.set(k,{list,windows:E.intervals(list,'start','end')});
    }
    return byKey;
  }
  function sounding(data,e){
    const found=data.windows.between(e.beat,e.beat);
    const rank=E.orderAt(e.midiOrder,e.beat);
    const active=found.filter(r=>{
      if(rank&&r.start===e.beat&&E.orderAt(r.note.onOrder,e.beat)>rank)return false;
      if(r.end>e.beat)return true;
      return rank&&E.orderAt(r.note.offOrder,e.beat)>rank;
    });
    // Many encoders put pressure-zero immediately after Note Off. It
    // still belongs to that key. Include both sides of a restrike reset.
    if(!active.length||!e.value)return found;
    return active;
  }
  function translated(t,k){
    const pitch=k+(t.transpose||0);
    if(pitch<0||pitch>127)throw Error((t.name||t.patch)+' 的移调超出 0–127，请先调整');
    return pitch;
  }
  function mix(group,warnings){
    if(!group.some(t=>t.transpose))return;
    const rows=[],hasPressure=group.some(has);
    for(const t of group){
      if(hasPressure)for(const n of t.notes)if(live(n))rows.push({note:n,start:n.startTime,end:n.endTime,
        from:n.midiNote,to:translated(t,n.midiNote)});
      if(t.transpose)t.notes=t.notes.map(n=>live(n)?{...n,midiNote:translated(t,n.midiNote)}:n);
    }
    if(!hasPressure)return;
    const input=index(rows,r=>r.from),output=index(rows,r=>r.to);
    const en=typeof I18n!=='undefined'&&I18n.lang==='en';
    for(const t of group){
      if(!has(t))continue;
      const next=[];
      for(const e of t.events){
        if(e.type!=='poly'){next.push(e);continue;}
        const data=input.get(e.number),targets=new Set();
        if(data){
          for(const r of sounding(data,e))targets.add(r.to);
          if(!targets.size){
            // Chase before the next attack, or release the previous
            // pressure after Note Off. Never guess a different channel.
            const j=E.upper(data.list,e.beat,'start');
            const nearby=e.value&&j<data.list.length?data.list[j]:data.list[Math.max(0,j-1)];
            targets.add(nearby.to);
          }
        }else targets.add(translated(t,e.number));
        if(targets.size>1)warnings.add(en?
          'Shared key pressure was copied once per transposed pitch.':'同键复音触后已按移调后的不同音高各写入一次。');
        for(const number of targets){
          const dest=output.get(number);
          if(dest&&sounding(dest,e).some(r=>r.from!==e.number)){
            throw Error(en?'Transposition would merge independent key pressure. Choose separate channels or keep original events.':
              '移调会合并不同琴键的复音触后。请先分配独立通道，或保留原始事件。');
          }
          next.push(number===e.number?e:{...e,number});
        }
      }
      t.events=next;
    }
  }

  // Only lanes with A0 packets need a snapshot. Keep object references
  // until the next commit, never serialize IDs or add work to playback.
  function capture(p,automation){
    const streams=new Map();
    for(const t of p.tracks)if(has(t)){
      const lane=automation.lanes.get(t);
      if(!streams.has(lane))streams.set(lane,{rows:[],keys:new Set(),points:[]});
      const g=streams.get(lane);
      for(const e of t.events)if(e.type==='poly'){
        g.keys.add(e.number);
        g.points.push({e,owner:t,at:e.beat,key:e.number});
      }
    }
    if(!streams.size)return;
    for(const t of p.tracks){
      const stream=streams.get(automation.lanes.get(t));
      if(!stream)continue;
      for(const note of t.notes)if(stream.keys.has(note.midiNote)){
        stream.rows.push({note,t,key:note.midiNote,start:note.startTime,end:note.endTime});
      }
    }
    return {p,streams,removed:new Set(),replaced:new Map()};
  }
  function address(stream){
    if(stream.byEvent)return stream.byEvent;
    const keys=index(stream.rows,r=>r.key),map=new Map();
    for(const point of stream.points){
      const data=keys.get(point.key);
      if(data)map.set(point,sounding(data,point.e));
    }
    return stream.byEvent=map;
  }
  function collect(state,notes){
    const saved=new Map(),copies=new Map();
    if(!state)return saved;
    for(const stream of state.streams.values()){
      for(const [{e},rows] of address(stream))for(const {note} of rows){
        if(!notes.has(note))continue;
        if(!saved.has(note))saved.set(note,[]);
        if(!copies.has(e))copies.set(e,{...e});
        saved.get(note).push(copies.get(e));
      }
    }
    return saved;
  }
  function moved(e,number,beat){
    const out={...e,number,beat:Math.max(0,Math.min(1e7,beat))};
    if(E.orderAt(e.midiOrder,e.beat))out.midiOrder=[out.beat,e.midiOrder[1]];
    else delete out.midiOrder;
    return out;
  }
  // Re-anchor the other side of a recorded tie only when its controller
  // actually travels with the key. Other automation stays at the target.
  function moveOrder(n,e,beat){
    if(!n||!E.orderAt(e.midiOrder,e.beat)||beat===e.beat)return;
    if(Math.abs(n.startTime-beat)<1e-8&&E.orderAt(n.onOrder,e.beat))n.onOrder=[n.startTime,n.onOrder[1]];
    // The extra tick used to draw a simultaneous key-up is not part
    // of the wire event. Re-anchor both ranks when its pressure moves.
    const up=E.keyUp(n);
    const release=n.zeroTick!=null&&Math.abs(up-n.startTime-n.zeroTick)<1e-8?n.startTime:up;
    if(Math.abs(release-beat)<1e-8&&E.orderAt(n.offOrder,e.beat))n.offOrder=[beat,n.offOrder[1]];
  }
  function paste(packets,project){
    const seen=new Map(),touched=new Set();
    for(const {t,points,delta,note} of packets){
      const id=E.channelKey(t);
      if(!seen.has(id))seen.set(id,new Set());
      const used=seen.get(id);
      for(const e of points){
        const beat=E.shiftBeat(e.beat,delta,project);
        moveOrder(note,e,beat);
        if(used.has(e))continue;
        used.add(e);
        t.events.push(moved(e,e.number,beat));
        touched.add(t);
      }
    }
    for(const t of touched)t.events.sort(E.compare);
  }

  function edit(s){
    const state=s.pressureState;
    if(!state||state.p!==s.p)return;
    const owners=new Map(),removed=new Map(),changed=new Set();
    for(const t of s.p.tracks)for(const n of t.notes)owners.set(n,t);
    for(const [lane,stream] of state.streams){
      const changes=new Map();
      for(const row of stream.rows){
        const n=state.replaced.get(row.note)||row.note,t=owners.get(n);
        // An explicit delete is different from glue, a replaced clip,
        // or a bulk rebuild that already moved its own MIDI event list.
        if(!t){
          if(state.removed.has(row.note))changes.set(row,null);
          continue;
        }
        const route=t!==row.t&&s.automation.lanes.get(t)!==lane;
        if(route||n.midiNote!==row.key||s.linkExpression&&n.startTime!==row.start){
          changes.set(row,{n,t,route});
        }
      }
      if(!changes.size)continue;
      const original=new Map();
      for(const {owner} of stream.points)if(!original.has(owner))original.set(owner,new Set(owner.events));
      for(const [{e,owner,at,key},rows] of address(stream)){
        if(!original.get(owner).has(e)||e.beat!==at||e.number!==key||e.type!=='poly')continue;
        if(!rows.some(r=>changes.has(r)))continue;
        const targets=new Map();
        for(const row of rows){
          const change=changes.get(row);
          if(change===null)continue;
          // With time linking off, moving time alone leaves the drawn
          // lane untouched. A pitch or channel edit must change address.
          const t=change?.route?change.t:owner;
          const delta=change?change.n.startTime-row.start:0;
          const beat=E.shiftBeat(at,delta,s.p);
          const number=change?change.n.midiNote:key;
          if(change)moveOrder(change.n,e,beat);
          if(!targets.has(t))targets.set(t,new Map());
          targets.get(t).set(number+'/'+beat,moved(e,number,beat));
        }
        if(!removed.has(owner))removed.set(owner,new Set());
        removed.get(owner).add(e);
        for(const [t,points] of targets){
          t.events.push(...points.values());
          changed.add(t);
        }
      }
    }
    for(const [t,list] of removed)t.events=t.events.filter(e=>!list.has(e));
    for(const t of changed)t.events.sort(E.compare);
  }
  return {mix,capture,collect,paste,edit,moveOrder};
})();
if(typeof module!=='undefined')module.exports=KeyPressure;
