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

  // CC84 addresses the next attack, CC88 the next attack or release.
  // The controls stay editable at their source time. Match only within
  // one MIDI port/group/channel, with the same fallbacks as Midi.messages.
  const prefix=e=>e.type==='cc'&&(e.number===84||e.number===88)&&e.midi2==null;
  function wireUp(n,p){
    const up=E.keyUp(n,p);
    return n.zeroTick!=null&&Math.abs(up-n.startTime-n.zeroTick)<1e-8?n.startTime:up;
  }
  function prefixes(tracks,p){
    const lanes=new Map(),paired=new Map(),modes=E.modeIndex(),last=Number.MAX_SAFE_INTEGER;
    for(const t of tracks){
      const id=E.channelKey(t);
      if(!lanes.has(id)&&t.events?.some(prefix))lanes.set(id,{points:[],pedals:new Set()});
    }
    if(!lanes.size)return paired;
    for(const t of tracks){
      const lane=lanes.get(E.channelKey(t));
      if(!lane)continue;
      for(const e of t.events||[])if(e.type==='cc'){
        // Preserve the array order of unranked, hand-drawn resets.
        if(e.number===121||prefix(e))lane.points.push({e,owner:t});
        if((e.number===64||e.number===66)&&e.value>=64)lane.pedals.add(e.beat);
        modes.add(lane,e);
      }
    }
    for(const {points} of lanes.values())points.sort((a,b)=>E.compare(a.e,b.e));
    // Store only the first attack and first velocity in each interval
    // between controls. A sparse CC lane needn't buffer the entire score.
    function offer(lane,edge,order,t,n,off,orphan){
      const points=lane.points;
      let i=0,j=points.length;
      while(i<j){
        const k=(i+j)>>>1,e=points[k].e;
        if(e.beat<edge||e.beat===edge&&E.orderAt(e.midiOrder,edge)+2<=order)i=k+1;
        else j=k;
      }
      if(!i)return;
      const point=points[i-1],before=x=>!x||edge<x.edge||edge===x.edge&&order<x.order;
      const attack=!off&&before(point.attack),velocity=before(point.velocity);
      if(!attack&&!velocity)return;
      const candidate={t,n,edge,order,off,orphan};
      if(attack)point.attack=candidate;
      if(velocity)point.velocity=candidate;
    }
    for(const t of tracks){
      const lane=lanes.get(E.channelKey(t));
      if(!lane)continue;
      for(const n of t.notes){
        const start=n.startTime,up=wireUp(n,p);
        const on=E.orderAt(n.onOrder,start);
        offer(lane,start,on?on+2:last,t,n,false);
        if(modes.covers(lane,n,up))continue;
        const rank=E.orderAt(n.offOrder,up);
        offer(lane,up,rank?rank+2:up===start?last:lane.pedals.has(up)?last-1:1,t,n,true);
      }
    }
    // An unmatched key release in a UMP clip is kept among raw words.
    // It consumes a pending CC88 too. Never donate that low byte to a
    // later note when an SMF conversion drops the raw packet.
    for(const pkt of p?.midi2?.extra||[]){
      const w=pkt.words[0],mt=w>>>28,status=w>>>20&15;
      if(pkt.header||mt!==2&&mt!==4||w&0x8000||mt===2&&(w&128))continue;
      if(status!==8&&!(mt===2&&status===9&&!(w&255)))continue;
      const lane=lanes.get((w>>>24&15)*16+(w>>>16&15));
      if(lane)offer(lane,pkt.beat,pkt.order+2,null,null,true,pkt);
    }
    for(const e of p?.smf?.orphanOffs||[]){
      const lane=lanes.get(E.channelKey(e));
      if(lane)offer(lane,e.beat,e.order+2,null,null,true,e);
    }
    for(const {points} of lanes.values()){
      let attack,velocity;
      for(let i=points.length-1;i>=0;i--){
        const point=points[i];
        if(point.e.number===121){attack=velocity=null;continue;}
        attack=point.attack||attack;
        velocity=point.velocity||velocity;
        point.match=point.e.number===84?attack:velocity;
      }
      // Forward insertion preserves the order of repeated prefixes. An
      // orphan Note Off consumes CC88 even if the output omits both.
      for(const {e,owner,match} of points)if(match){
        if(match.orphan)(paired.orphans??=new Map()).set(e,{owner,beat:e.beat,orphan:match.orphan});
        else paired.set(e,{t:match.t,n:match.n,off:match.off,edge:match.edge,order:match.order,owner,beat:e.beat});
      }
    }
    return paired;
  }

  // Make room only in affected ties. A moved release precedes a restrike,
  // while a copied attack follows the old release. Keep every prefix next
  // to its key, including when a paste lands on occupied sequence numbers.
  function place(p,items,member=false,isolated=false){
    if(!items.length)return;
    const lanes=new Map(),changed=new Set();
    const bus=isolated?E.channelKey:t=>t.channel==null?t:E.bus(t);
    for(const row of items){
      const id=bus(row.t),beat=row.orphan?.beat??(row.off?wireUp(row.n,p):row.n.startTime);
      if(!lanes.has(id))lanes.set(id,new Map());
      const times=lanes.get(id);
      if(!times.has(beat))times.set(beat,{up:new Map(),down:new Map(),existing:[],count:0});
      const slot=times.get(beat);
      slot.count++;
      const key=row.off?'offOrder':'onOrder';
      if(row.orphan||row.anchor&&E.orderAt(row.n[key],beat)){
        // Inserting next to a stationary edge must not move the key
        // across a same-tick program change, reset or another key.
        const fixed=slot.fixed??=new Map(),x=row.orphan||row.n;
        if(!fixed.has(x))fixed.set(x,{});
        (fixed.get(x)[row.orphan?'order':key]??=[]).push(row);
        continue;
      }
      const groups=row.off&&row.n.startTime!==beat?slot.up:slot.down;
      if(!groups.has(row.n))groups.set(row.n,[]);
      groups.get(row.n).push(row);
    }
    for(const t of p.tracks){
      const times=lanes.get(bus(t));
      if(!times)continue;
      const keep=(x,k,at)=>{
        const slot=times.get(at),rank=slot&&E.orderAt(x[k],at);
        if(!rank||k==='onOrder'&&slot.down.has(x)||k==='offOrder'&&
          (slot.up.has(x)||slot.down.get(x)?.some(r=>r.off)))return;
        slot.existing.push([x,k,rank]);
      };
      for(const e of t.events||[])keep(e,'midiOrder',e.beat);
      for(const n of t.notes){keep(n,'onOrder',n.startTime);keep(n,'offOrder',wireUp(n,p));}
    }
    for(const list of [p.smf?.sysex,p.smf?.orphanOffs])for(const e of list||[]){
      const tie=lanes.get(isolated?E.channelKey(e):E.bus(e))?.get(e.beat);
      tie?.existing.push([e,'order',e.order]);
      if(e.boundaryOrder)tie?.existing.push([e,'boundaryOrder',e.boundaryOrder]);
    }
    for(const times of lanes.values())for(const [beat,slot] of times){
      let cursor=0;
      const send=rows=>{
        for(const {e,t} of rows){
          t.events.push({...e,beat,midiOrder:[beat,++cursor]});
          changed.add(t);
        }
      };
      const emit=(n,rows,off)=>{
        send(rows);
        n[off?'offOrder':'onOrder']=[beat,++cursor];
      };
      const down=()=>{
        for(const [n,rows] of slot.down){
          emit(n,rows.filter(r=>!r.off),false);
          const up=rows.filter(r=>r.off);
          if(up.length)emit(n,up,true);
        }
      };
      for(const [n,rows] of slot.up)emit(n,rows,true);
      // A freshly allocated MPE member only has ordered automation
      // after the attack. Keep those controls on that side of the key.
      if(member)down();
      // Keep equal ranks equal, and leave headroom below the uint32 limit
      // even when a historical project already used its largest rank.
      const limit=0xffffffff-3*slot.count-slot.existing.length;
      let last;
      for(const [x,k,rank] of slot.existing.sort((a,b)=>a[2]-b[2])){
        const fixed=slot.fixed?.get(x)?.[k];
        if(fixed){send(fixed);last=undefined;}
        if(rank!==last)cursor=rank>cursor&&rank<=limit?rank:cursor+1;
        if(cursor!==rank)x[k]=Array.isArray(x[k])?[beat,cursor]:cursor;
        last=rank;
      }
      if(!member)down();
    }
    for(const t of changed)t.events.sort(E.compare);
  }

  // Adding a prefix to one key must not make it the first attack of a
  // chord, or move an existing key-up past a pedal. Give otherwise untied
  // edges at this instant their current MIDI wire order before inserting.
  function pinEdge(p,t,n,off,isolated){
    const at=off?wireUp(n,p):n.startTime;
    if(E.orderAt(n[off?'offOrder':'onOrder'],at))return;
    const scope=isolated?E.channelKey:E.bus;
    const tied=[],rows=t.channel==null?[t]:p.tracks.filter(r=>r.channel!=null&&scope(r)===scope(t));
    const late=new Set(),last=Number.MAX_SAFE_INTEGER;
    const add=(x,key,base)=>{
      const rank=E.orderAt(x[key],at);
      tied.push({x,key,rank:rank?rank+2:base});
    };
    for(const row of rows)for(const e of row.events||[])if(e.beat===at){
      add(e,'midiOrder',2);
      if(e.type==='cc'&&(e.number===64||e.number===66)&&e.value>=64)late.add(E.channelKey(row));
    }
    for(const row of rows)for(const q of row.notes){
      if(q.startTime===at)add(q,'onOrder',last);
      if(wireUp(q,p)===at)add(q,'offOrder',q.startTime===at?last:late.has(E.channelKey(row))?last-1:1);
    }
    if(t.channel!=null)for(const list of [p.smf?.sysex,p.smf?.orphanOffs])for(const x of list||[]){
      if(x.beat!==at||scope(x)!==scope(t))continue;
      for(const key of ['order','boundaryOrder'])if(x[key])tied.push({x,key,rank:x[key]+2,raw:true});
    }
    let cursor=0;
    for(const {x,key,raw} of tied.sort((a,b)=>a.rank-b.rank))x[key]=raw?++cursor:[at,++cursor];
  }

  function details(p,t,n,pairs=prefixes(p.tracks,p)){
    const fields={source:[],attack:[],release:[]},modes=E.modeIndex();
    for(const [e,target] of pairs||[])if(target.n===n)
      fields[e.number===84?'source':target.off?'release':'attack'].push({e,owner:target.owner});
    for(const r of p.tracks)if(E.channelKey(r)===E.channelKey(t))
      for(const e of r.events||[])modes.add(t,e);
    return {fields,noOff:modes.covers(t,n,wireUp(n,p))};
  }
  // A missing field is untouched. Null explicitly removes all prefixes for
  // that edge, otherwise the final value wins and earlier events stay put.
  function setDetails(p,t,n,changes){
    const {fields,noOff}=details(p,t,n);
    // A SysEx boundary or an MPE manager can order more than one channel.
    // In the common case leave every unrelated channel untouched.
    const isolated=!t.mpe&&!p.smf?.sysex?.length;
    const items=[];
    for(const name of ['source','attack','release']){
      const value=changes[name],off=name==='release',rows=fields[name];
      if(value===undefined)continue;
      if(value===null){
        for(const {e,owner} of rows){
          const index=owner.events.indexOf(e);
          if(index>=0)owner.events.splice(index,1);
        }
        continue;
      }
      if(!Number.isInteger(value)||value<0||value>127||off&&noOff)continue;
      if(off)delete n.zeroOn;
      if(rows.length){rows.at(-1).e.value=value;continue;}
      pinEdge(p,t,n,off,isolated);
      items.push({t,n,off,anchor:true,e:{type:'cc',number:name==='source'?84:88,value}});
    }
    place(p,items,false,isolated);
    return !noOff||changes.release==null;
  }

  // Check a batch of copied edges once, after all destinations validate.
  // A bystander on another MTrk can consume an early prefix at its new
  // time. Leave every packet in place unless the receiver actually changed.
  function reattach(p,rows){
    if(!rows.length)return;
    const fix=new Map(),drop=new Map(),items=[],expected=new Map();
    const mark=(n,off)=>fix.set(n,(fix.get(n)||0)|(off?2:1));
    let paired;
    for(const row of rows){
      const {e,n,off,force}=row;
      if(!fix.has(n))fix.set(n,0);
      const hit=!force&&(paired??=prefixes(p.tracks,p)).get(e);
      if(hit?.n!==n||hit.off!==off)mark(n,off);
      expected.set(e,row);
    }
    // Giving the other chord member an explicit order on commit can
    // turn the first recipient into the second. Resolve both together.
    if(paired)for(const [e,{n,off}] of paired){
      if(!fix.has(n))continue;
      const planned=expected.get(e);
      if(planned?.n!==n||planned.off!==off)mark(n,off);
    }
    // The last repeated prefix must still win on this edge.
    for(const {t,e,n,off,force} of rows)if(fix.get(n)&(off?2:1)){
      if(!force){
        if(!drop.has(t))drop.set(t,new Set());
        drop.get(t).add(e);
      }
      items.push({t,e,n,off,anchor:true});
    }
    for(const [t,remove] of drop)t.events=t.events.filter(e=>!remove.has(e));
    place(p,items);
  }

  // Only lanes with A0 or one-shot packets need a snapshot. Keep object references
  // until the next commit, never serialize IDs or add work to playback.
  function capture(p,automation){
    const streams=new Map();
    let withPrefixes=false;
    for(const t of p.tracks){
      let g;
      for(const e of t.events||[]){
        if(e.type!=='poly'){
          if(!withPrefixes&&prefix(e))withPrefixes=true;
          continue;
        }
        if(!g){
          const lane=automation.lanes.get(t);
          if(!streams.has(lane))streams.set(lane,{rows:[],keys:new Set(),points:[]});
          g=streams.get(lane);
        }
        g.keys.add(e.number);
        g.points.push({e,owner:t,at:e.beat,key:e.number});
      }
    }
    const pairs=withPrefixes?prefixes(p.tracks,p):null;
    if(!streams.size&&!pairs?.size&&!pairs?.orphans?.size)return;
    if(streams.size)for(const t of p.tracks){
      const stream=streams.get(automation.lanes.get(t));
      if(!stream)continue;
      for(const note of t.notes)if(stream.keys.has(note.midiNote)){
        stream.rows.push({note,t,key:note.midiNote,start:note.startTime,end:note.endTime});
      }
    }
    return {p,streams,removed:new Set(),replaced:new Map(),pairs,clones:pairs?.size?new WeakMap():null};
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
  // Read-only ownership for transactions that replace entire note arrays.
  // Use the session's existing capture when available. For a detached
  // document the route key suffices, without compiling or extending notes.
  function bindings(p,state){
    if(arguments.length===1)state=capture(p,{lanes:{get:E.channelKey}});
    if(!state||state.p!==p)return;
    const byEvent=new Map(state.pairs);
    for(const stream of state.streams.values())for(const [{e,owner},rows] of address(stream))
      if(rows.length)byEvent.set(e,{owner,rows});
    return byEvent;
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
    if(state.pairs)for(const [e,{n,off}] of state.pairs)if(notes.has(n)){
      if(!saved.has(n))saved.set(n,[]);
      saved.get(n).push({prefix:{...e},off});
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
    const seen=new Map(),touched=new Set(),items=[];
    for(const {t,points,delta,note} of packets){
      const id=E.channelKey(t);
      if(!seen.has(id))seen.set(id,new Set());
      const used=seen.get(id);
      for(const e of points){
        if(e.prefix){items.push({e:e.prefix,t,n:note,off:e.off});continue;}
        const beat=E.shiftBeat(e.beat,delta,project);
        moveOrder(note,e,beat);
        if(used.has(e))continue;
        used.add(e);
        t.events.push(moved(e,e.number,beat));
        touched.add(t);
      }
    }
    for(const t of touched)t.events.sort(E.compare);
    place(project,items);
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
    const items=[];
    if(state.pairs){
      const originals=new Map(),rows=[],fix=new Map();
      const present=(e,owner,beat)=>{
        if(!originals.has(owner))originals.set(owner,new Set(owner.events));
        return originals.get(owner).has(e)&&e.beat===beat&&prefix(e);
      };
      const detach=(e,owner)=>{
        if(!removed.has(owner))removed.set(owner,new Set());
        removed.get(owner).add(e);
      };
      let now;
      for(const [e,{n:source,off,t:from,beat,owner,edge}] of state.pairs){
        const n=state.replaced.get(source)||source,t=owners.get(n);
        if(!present(e,owner,beat))continue;
        const copy=state.clones.get(source);
        if(copy&&owners.has(copy))items.push({e,t:owners.get(copy),n:copy,off});
        if(!t&&!state.removed.has(source))continue;
        const route=t!==from&&t&&E.channelKey(t)!==E.channelKey(owner);
        const at=t&&(off?wireUp(n,s.p):n.startTime);
        if(!t){detach(e,owner);continue;}
        if(route||edge===beat&&at!==edge){
          // Placing a tied prefix gives the edge an explicit new rank.
          // It can move behind an unranked simultaneous Note Off.
          fix.set(n,(fix.get(n)||0)|(off?2:1));
          rows.push({e,t:route?t:owner,n,off,owner});
          continue;
        }
        // Keep an early CC at its recorded time as long as it still
        // reaches the same edge. A newly inserted key can steal one
        // even if the original key has not moved.
        const next=(now??=prefixes(s.p.tracks,s.p)).get(e);
        // An explicitly inserted reset cancels the pending CC. Do not
        // bypass it when the intended note itself has not moved.
        if(!next&&!now.orphans?.has(e)&&edge===at)continue;
        if(next?.n!==n||next.off!==off)fix.set(n,(fix.get(n)||0)|(off?2:1));
        rows.push({e,t:owner,n,off,owner,anchor:true});
      }
      // Reattach repeated prefixes in their original order; the last
      // value of each controller must still win.
      for(const row of rows)if(!row.anchor||fix.get(row.n)&(row.off?2:1)){
        detach(row.e,row.owner);
        items.push(row);
      }
      const orphans=state.pairs.orphans&&new Set(s.p.smf?.orphanOffs);
      for(const [e,{owner,beat,orphan}] of state.pairs.orphans||[]){
        if(!present(e,owner,beat)||!orphans.has(orphan))continue;
        const next=(now??=prefixes(s.p.tracks,s.p)).orphans?.get(e);
        if(next?.orphan===orphan||!next&&!now.has(e))continue;
        detach(e,owner);
        items.push({e,t:owner,orphan});
      }
    }
    for(const [t,list] of removed)t.events=t.events.filter(e=>!list.has(e));
    place(s.p,items);
    for(const t of changed)t.events.sort(E.compare);
  }
  return {mix,capture,address,bindings,reattach,collect,paste,edit,moveOrder,prefix,prefixes,place,wireUp,details,setDetails};
})();
if(typeof module!=='undefined')module.exports=KeyPressure;
