'use strict';

// Each note owns a list of full-width values, linked by normalized time.
// No mutable channel allocation or playback state lives in the document.
const MPE=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const MAX=0xffffffff,MID=0x80000000;
  const sizes=[1,1,1,2,2,4,1,1,2,2,2,3,3,4,4,4];
  const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
  const text=(zh,en)=>typeof I18n!=='undefined' && I18n.lang==='en'?en:zh;
  // MIDI 2.0 Appendix A, asymmetric bit replication above the centre.
  function up(v,from=7,to=32){
    const mid=2**(from-1),mul=2**(to-from);
    v=limit(Math.round(v),0,mid*2-1);
    return v*mul+(v>mid?Math.min(mul-1,Math.floor((v-mid)*mul/(mid-1))):0);
  }
  function velocity(n,release=false){
    const raw=n.midi2?.[release?'release':'velocity'],v=release?n.release||0:n.velocity;
    return raw!=null && Math.max(release?0:1,raw>>>9)===Math.round(v)?raw:up(v,7,16);
  }
  // M2-104-UM D.1.4 and D.2.1, CA-031. Discard two low bits,
  // never turn a quiet attack into 9n kk 00. A plain 7-bit value
  // expanded by D.1.3 carries no additional 14-bit information.
  function fineVelocity(n,off){
    const raw=n.midi2?.[off?'release':'velocity'];
    if(raw==null||n.muted||n.velocity<=0||off&&n.zeroOn&&!n.release)return;
    const coarse=Math.round(off?n.release||0:n.velocity);
    if(Math.max(off?0:1,raw>>>9)!==coarse||raw>>>2===up(coarse,7,16)>>>2)return;
    return Math.max(off?0:128,raw>>>2);
  }
  function control(e){
    const bend=e.type==='bend',raw=e.midi2,v=e.value+(bend?8192:0);
    if(raw!=null && raw>>>(bend?18:25)===v)return raw;
    return up(v,bend?14:7);
  }
  const tagged=n=>!!(n.expression || n.midi2?.attributeType===3);
  const has=p=>!!p.midi2 || p.tracks.some(t=>t.mpe || t.midiGroup || t.umpControls?.length || t.events?.some(e=>e.midi2!=null) ||
    t.notes.some(n=>n.midi2 || n.expression));
  const key=E.channelKey;
  function parseNote(n,number){
    const extra={};
    if(n.midi2!=null){
      if(typeof n.midi2!=='object' || Array.isArray(n.midi2))throw Error('MIDI 2.0 · Note');
      const fields={};
      for(const field of ['velocity','release','attributeType','attribute','releaseType','releaseAttribute']){
        if(n.midi2[field]!=null)fields[field]=number(n.midi2[field],0,field.endsWith('Type')?255:65535,'MIDI 2.0 · '+field,true);
      }
      extra.midi2=fields;
    }
    if(n.expression!=null){
      if(!Array.isArray(n.expression.points))throw Error('MPE · Points');
      const range=number(n.expression.range??48,0,127.99999999,'MPE · Range');
      const points=n.expression.points.map(x=>{
        if(!['bend','pressure','cc','assign','manage'].includes(x.type))throw Error('MPE · Type');
        const point={type:x.type,at:number(x.at,0,1,'MPE · Time'),value:number(x.value,0,x.type==='manage'?3:MAX,'MPE · Value',true)};
        if(x.type==='cc'||x.type==='assign')point.number=number(x.number,0,255,'MPE · Index',true);
        if(x.chased!=null)point.chased=number(x.chased,0,1e7,'MIDI 2.0 · Chase');
        if(x.after!=null){
          if(point.at!==1)throw Error('MPE · Release');
          point.after=number(x.after,0,1e7-(n.endTime??n.startTime+.25),'MPE · Release');
        }
        if(x.midiOrder!=null)point.midiOrder=E.parseOrder(x.midiOrder,number);
        return point;
      }).sort(comparePoints);
      extra.expression={range,points};
    }
    // These pitches are absolute wire values. Keep the source key beside
    // them so a key edit transposes every 7.9 / 7.25 value by exactly the
    // same integer number of semitones, including after JSON and undo.
    if(extra.midi2?.attributeType===3||extra.expression?.points.some(isPitch)){
      const pitchKey=number(n.midi2?.pitchKey??n.midiNote,0,127,'MIDI 2.0 · Pitch key',true);
      extra.midi2={...extra.midi2,pitchKey};
    }
    return extra;
  }
  function parseTrack(t,number){
    const fields={};
    if(t.midiGroup!=null)fields.midiGroup=number(t.midiGroup,0,15,'MIDI 2.0 · Group',true);
    if(t.umpControls!=null){
      if(!Array.isArray(t.umpControls))throw Error('UMP · Controllers');
      fields.umpControls=t.umpControls.map(e=>({
        beat:number(e.beat,0,1e7,'UMP · Beat'),status:number(e.status,2,5,'UMP · Controller',true),
        bank:number(e.bank,0,127,'UMP · Bank',true),index:number(e.index,0,127,'UMP · Index',true),
        value:number(e.value,0,MAX,'UMP · Value',true),...(e.midiOrder?{midiOrder:E.parseOrder(e.midiOrder,number)}:{})
      })).sort(E.compare);
    }
    if(t.mpe!=null){
      if(![0,15].includes(t.mpe.manager))throw Error('MPE · Manager');
      fields.mpe={manager:t.mpe.manager,count:number(t.mpe.count,1,15,'MPE · Members',true)};
    }
    return fields;
  }
  function parseClip(value,number){
    if(!Array.isArray(value?.extra))throw Error('MIDI 2.0 · Packets');
    const ppq=number(value.ppq,1,65535,'MIDI 2.0 · DCTPQ',true);
    const extra=value.extra.map(x=>{
      const beat=number(x.beat,0,1e7,'UMP · Beat');
      if(!Array.isArray(x.words)||x.words.length!==sizes[x.words[0]>>>28])throw Error('UMP · Size');
      const words=x.words.map(v=>number(v,0,MAX,'UMP · Word',true));
      // Clock and clip framing are exclusively the writer's responsibility.
      if([3,4].includes(words[0]>>>20)||[0xf020,0xf021].includes(words[0]>>>16))throw Error('UMP · Framing');
      const order=number(x.order??0,0,MAX,'UMP · Order',true);
      return {beat,order,words,...(x.header?{header:true}:{}),...(x.profile&&x.header&&words[0]>>>28===3?{profile:true}:{})};
    });
    return {ppq,extra,...(value.lead?{lead:number(value.lead,0,1e7,'UMP · Lead')}: {})};
  }
  const time=(n,x)=>x.after?n.endTime+x.after:n.startTime+(n.endTime-n.startTime)*x.at;
  const comparePoints=(a,b)=>a.at-b.at||(a.after||0)-(b.after||0);
  const fraction=(n,beat)=>limit((beat-n.startTime)/(n.endTime-n.startTime||1),0,1);
  // Moving a pedal edge does not stretch an existing recording. Retain
  // points beyond a shortened tail as timed, inaudible UMP messages. A
  // later lift can bring those points back into the sounding envelope.
  function placed(n,x,beat){
    const point={...x,at:fraction(n,beat)};
    if(beat>n.endTime+1e-9)point.after=beat-n.endTime;
    else delete point.after;
    return point;
  }
  function pedalExpression(n,endTime){
    if(!n.expression?.points.length||Math.abs(n.endTime-endTime)<1e-9)return n.expression;
    const out={startTime:n.startTime,endTime};
    return {...n.expression,points:n.expression.points.map(x=>placed(out,x,time(n,x)))};
  }
  // A longer pedal can newly expose a key-specific control from another
  // attack, or from a raw packet once outside every voice. Project only
  // anchored, same-route controls into playback. The note and its owner
  // remain unchanged, so this transient view cannot add output packets.
  function tailViews(curve,tracks,extra){
    const expression=curve.expression,cache=new WeakMap();
    let streams;
    function index(){
      streams=new Map();
      function add(k,beat,order,x,owner){
        if(!streams.has(k))streams.set(k,[]);
        streams.get(k).push({beat,order,x,owner});
      }
      for(const t of tracks)for(const n of t.notes){
        if(n.muted||!n.velocity)continue;
        const k=n.midiNote;
        if(!E.orderAt(n.onOrder,n.startTime)){
          // Newly authored envelopes detach an earlier tail at their onset.
          if(n.expression)add(k,n.startTime,1e11,{type:'manage',value:2},n);
          continue;
        }
        for(const x of n.expression?.points||[]){
          if(x.chased!=null)continue;
          const beat=time(n,x),order=E.orderAt(x.midiOrder,beat);
          if(order)add(k,beat,order,x,n);
        }
      }
      const route=key(tracks[0]);
      for(const {words:[w,v],header,beat,order} of extra||[]){
        if(header||w>>>28!==4||((w>>>24&15)*16+(w>>>16&15))!==route)continue;
        const s=w>>>20&15,k=w>>>8&255,b=w&255;
        const type=({0:'cc',1:'assign',6:'bend',15:'manage'})[s];
        if(!type||k>127||s===15&&(b>3||v!==0))continue;
        add(k,beat,order,{type,value:s===15?b:v,...(s<=1?{number:b}:{}),midiOrder:[beat,order]});
      }
      for(const list of streams.values())list.sort((a,b)=>a.beat-b.beat||a.order-b.order);
    }
    function view(n){
      if(!n?.tail||n.choke||!n.midi2||!E.orderAt(n.onOrder,n.startTime))return n;
      if(cache.has(n))return cache.get(n);
      if(!streams)index();
      const list=streams.get(n.midiNote)||[],up=E.keyUp(n);
      const source=n.expression?.points||[],seen=new Set(source.map(x=>x.midiOrder?.[1]));
      const add=[];
      let range=n.expression?.range;
      for(let i=E.upper(list,n.startTime-1e-9);i<list.length;i++){
        const {beat,order,x,owner}=list[i];
        if(beat>=n.endTime)break;
        if(beat===n.startTime&&order<=n.onOrder[1])continue;
        if(x.type==='manage'&&(x.value&2))break;
        if(beat<up||owner===n||seen.has(order))continue;
        seen.add(order);
        const point=placed(n,x,beat);
        if(isPitch(x))point.value+=(pitchKey(n)-(owner?pitchKey(owner):n.midiNote))*2**25;
        add.push(point);
        range??=owner?.expression?.range;
      }
      const out=add.length?{...n,expression:{range:range??48,points:source.concat(add).sort((a,b)=>
        comparePoints(a,b)||(a.midiOrder?.[1]||0)-(b.midiOrder?.[1]||0))}}:n;
      cache.set(n,out);return out;
    }
    curve.expression=(from,to,seconds,n,reduce)=>expression(from,to,seconds,view(n),reduce);
  }
  // Reframe time-relative expression when a region clips a note, or maps
  // seconds nonlinearly. The before-state at a cut belongs at the new onset.
  function remapNote(original,out,map,start=original.startTime,end=original.endTime,carry=false){
    if(!original.expression)return out;
    const previous=new Map(),inside=[];
    const id=x=>x.type+'/'+(x.number??'');
    for(const x of original.expression.points){
      const at=time(original,x);
      if(at<start-1e-9){
        if(x.type==='manage'){if(x.value&1)previous.clear();}
        else previous.set(id(x),x);
        continue;
      }
      if(at>end+1e-9||(end<original.endTime-1e-9||x.after)&&at>=end-1e-9)break;
      const when=map(at),point=placed(out,x,when);
      if(!carry)delete point.chased;
      if(E.orderAt(x.midiOrder,at))point.midiOrder=[when,x.midiOrder[1]];
      else delete point.midiOrder;
      if(Math.abs(start-at)<1e-9){
        if(x.type==='manage'&&(x.value&1))previous.clear();
        else previous.delete(id(x));
      }
      inside.push(point);
    }
    const initial=[...previous.values()].map(x=>{
      const point={...x,at:0};delete point.midiOrder;delete point.after;
      if(carry)point.chased=out.startTime;else delete point.chased;
      return point;
    });
    out.expression={range:original.expression.range,points:initial.concat(inside)};
    return out;
  }
  // Preserve 32-bit controller residuals when a region or split voice
  // synthesizes a 7/14-bit chase at its new origin. A reset selectively
  // clears controllers, matching E.apply.
  function precisionBefore(events,start){
    const recent=new Map(),key=e=>e.type+'/'+(e.number??'');
    for(const e of events){
      if(e.beat>=start)break;
      if(e.type==='cc'&&E.highByte(e.number))recent.delete('cc/'+(e.number+32));
      if(e.type==='cc'&&e.number===121){
        for(const [id,prior] of recent)if(prior.type!=='cc'||!E.survivesReset(prior.number))recent.delete(id);
      }else if(e.midi2!=null)recent.set(key(e),e);
      else recent.delete(key(e));
    }
    return e=>{
      const source=recent.get(key(e));
      if(source&&source.value===e.value)e.midi2=source.midi2;
      return e;
    };
  }
  // Relative RPN/NRPN changes accumulate after the most recent absolute
  // value. Preserve their wire order and never borrow future parameters.
  function parameterHistory(events,start){
    const history=[];
    let i=E.upper(events,start);
    const seen=new Set();
    while(i>0){
      const e=events[--i];
      if(e.beat>=start)continue;
      const id=(e.status&1)+'/'+e.bank+'/'+e.index;
      if(seen.has(id))continue;
      history.push(e);
      if(e.status<4)seen.add(id);
    }
    return history.reverse();
  }
  function cloneNote(n){
    const out={...n};
    if(n.midi2)out.midi2={...n.midi2};
    if(n.expression)out.expression={...n.expression,points:n.expression.points.map(x=>({
      ...x,...(x.midiOrder?{midiOrder:x.midiOrder.slice()}:{})
    }))};
    for(const key of ['onOrder','offOrder'])if(n[key])out[key]=n[key].slice();
    return out;
  }
  const isPitch=x=>x.type==='cc'&&x.number===3;
  const pitchKey=n=>n.midi2?.pitchKey??n.midiNote;
  function absolutePitch(n,value,bits,key=n.midiNote){
    const v=value+(key-pitchKey(n))*2**bits;
    if(v<0||v>=2**(7+bits))throw Error(text(
      '逐音音高超出 MIDI 2.0 范围，请调整移调量。','Per-note pitch exceeds MIDI 2.0 limits. Reduce the transposition.'));
    return v;
  }
  const cents=n=>n.midi2?.attributeType===3?((n.midi2.attribute||0)/512-pitchKey(n))*100:0;
  // Deleting an inherited attack value must also clear the receiver's
  // persistent key state. Keep the sender's earlier packet intact, then
  // reapply any untouched dimensions after the new reset.
  function finishEdit(original,edited){
    const before=original.expression?.points,after=edited.expression?.points;
    if(!before||!after||!original.onOrder||after.some(x=>x.at===0&&x.type==='manage'&&(x.value&1)))return edited;
    const id=x=>x.type+'/'+(x.number??'');
    const retained=new Set(after.filter(x=>x.at===0).map(id));
    if(before.some(x=>x.at===0&&x.type!=='manage'&&!retained.has(id(x)))){
      after.unshift({type:'manage',at:0,value:3});
    }
    return edited;
  }
  const offFields=['release','offOrder','offMode','offSource','zeroTick','zeroOn','tail','choke'];
  const releaseFields=['release','releaseType','releaseAttribute'];
  function splitNote(n,beat,lane,finish=n.endTime){
    const left=cloneNote(n),right=cloneNote(n);
    left.endTime=beat;right.startTime=beat;
    for(const k of offFields)delete left[k];
    if(left.midi2)for(const k of releaseFields)delete left.midi2[k];
    delete right.onOrder;delete right.zeroTick;
    if(n.expression){
      // Keep the first envelope at its original absolute beats even if
      // the damper holds the physical release until after the second attack.
      const lifted=lane?.extend(left,beat,finish);
      if(lifted>beat+1e-8){left.endTime=lifted;left.tail=lifted-beat;}
      // A sostenuto pedal only captures keys already down. A new attack
      // under it cannot reproduce this tail on one channel.
      if(n.tail&&!n.choke&&lane&&lane.extend(right,E.keyUp(n),n.endTime)<n.endTime-1e-8){
        throw Error(text('选择延音踏板会改变分割后的逐音表情，请先调整踏板。','Sostenuto would cut off the second envelope. Adjust the pedal before splitting.'));
      }
      remapNote(n,left,b=>b,n.startTime,beat,true);
      remapNote(n,right,b=>b,beat,Infinity,true);
    }
    return [left,right];
  }
  function joinNotes(notes){
    const first=notes[0],out=cloneNote(first);
    const last=notes.reduce((a,b)=>E.keyUp(a)>E.keyUp(b)?a:b);
    out.endTime=last.endTime;
    for(const k of offFields){
      if(k!=='zeroTick'&&last[k]!=null)out[k]=Array.isArray(last[k])?last[k].slice():last[k];
      else delete out[k];
    }
    for(const k of releaseFields){
      if(last.midi2?.[k]!=null)(out.midi2??={})[k]=last.midi2[k];
      else if(out.midi2)delete out.midi2[k];
    }
    if(!notes.some(tagged))return out;
    const incompatible=()=>{throw Error(text(
      '重叠的逐音表情、不同音高属性或弯音范围无法无损连结。请分开编辑。',
      'Overlapping expression, different pitch attributes or bend ranges cannot be joined losslessly. Edit these notes separately.'));};
    const values=new Map(),points=[];
    const id=x=>x.type+'/'+(x.number??'');
    let range,end=-1;
    for(const n of notes){
      if(n.startTime<end-1e-8||cents(n)!==cents(first))incompatible();
      const source=n.expression?.points||[];
      end=Math.max(E.keyUp(n),source.length?time(n,source.at(-1)):0);
      if(source.some(x=>x.type==='bend')){
        if(range!=null&&range!==n.expression.range)incompatible();
        range=n.expression.range;
      }
      // Joining removes a second Note On. Clear dimensions which would
      // otherwise leak through the junction into a neutral second voice.
      if(values.size){
        const covered=new Set();
        let reset=false;
        for(const x of source){
          if(x.at>1e-9)break;
          if(x.type==='manage'){if(x.value&1)reset=true;}
          else covered.add(id(x));
        }
        if(!reset&&[...values.keys()].some(k=>!covered.has(k))){
          points.push({at:fraction(out,n.startTime),type:'manage',value:1});
          values.clear();
        }
      }
      for(const x of source){
        const at=time(n,x),point=placed(out,x,at);
        if(x.midiOrder)point.midiOrder=x.midiOrder.slice();
        if(isPitch(x))point.value=absolutePitch(n,x.value,25,pitchKey(out));
        if(n!==first&&x.chased!=null&&!x.at){
          if(values.get(id(x))===point.value)continue;
          delete point.chased;delete point.midiOrder;
        }
        if(x.type==='manage'){
          if(n!==first&&!x.at)point.value&=1; // no voice to detach at a join
          if(!point.value&&x.value)continue;
          if(point.value&1)values.clear();
        }else values.set(id(x),point.value);
        points.push(point);
      }
    }
    if(notes.some(n=>n.expression)){
      out.expression={range:range??notes.find(n=>n.expression).expression.range,points};
    }
    return out;
  }
  function local(base,n,from,to,seconds,reduce=false,newer){
    const controlValue=value=>reduce?value>>>25:value*127/MAX;
    if(!tagged(n))return base;
    const {initial,changes}=base;
    let absolute=cents(n),bend=0;
    initial.noteCents=absolute;
    const resets=n.expression?.points.some(x=>x.type==='manage'&&(x.value&1));
    const baseline=resets?E.clone(initial):null,channelChanges=resets?changes.slice():[];
    const touched=new Set();
    let ci=0;
    const attack=E.orderAt(n.onOrder,n.startTime);
    function put(event,beat,order){
      const position=E.orderAt(order,beat);
      const after=attack&&position>attack&&Math.abs(from-n.startTime)<1e-9&&Math.abs(beat-from)<1e-9;
      if(beat<=from+1e-9&&!after){
        // Merge historical points in the same order as continuous playback.
        // An older local pressure/CC cannot undo a more recent channel write.
        if(newer&&(event.type==='cc'||event.type==='pressure')){
          const key=event.type==='cc'?event.number:-1;
          if(newer(key,beat,order,from,n.onOrder))return;
          if(E.highByte(key)&&newer(key+32,beat,order,from,n.onOrder)){
            initial.cc[key]=event.value;
            return;
          }
        }
        E.apply(initial,event);
      }
      else changes.push({event:position?{...event,midiOrder:order}:event,offset:seconds(beat)-seconds(from)});
    }
    for(const x of n.expression?.points||[]){
      const at=time(n,x),beat=E.orderAt(x.midiOrder,at)?x.midiOrder[0]:at;
      if(beat>=to||x.after)break;
      let event;
      if(x.type==='manage' && (x.value&1)){
        const offset=seconds(beat)-seconds(from);
        while(ci<channelChanges.length && channelChanges[ci].offset<=offset)E.apply(baseline,channelChanges[ci++].event);
        bend=0;absolute=cents(n);
        put({type:'noteCents',value:absolute},beat,x.midiOrder);
        put({type:'pressure',value:baseline.pressure},beat,x.midiOrder);
        for(const number of touched){
          put({type:'cc',number,value:baseline.cc[number]},beat,x.midiOrder);
          if(E.highByte(number)&&baseline.cc[number+32]!=null)
            put({type:'cc',number:number+32,value:baseline.cc[number+32]},beat,x.midiOrder);
        }
        touched.clear();continue;
      }
      if(x.type==='bend' || isPitch(x)){
        if(x.type==='bend')bend=(x.value/MID-1)*n.expression.range*100;
        else absolute=(x.value/2**25-pitchKey(n))*100;
        event={type:'noteCents',value:absolute+bend};
      }else if(x.type==='pressure')event={type:'pressure',value:controlValue(x.value)};
      else if(x.type==='cc' && [1,7,10,11,67,71,72,73,74,91,93].includes(x.number)){
        touched.add(x.number);
        event={type:'cc',number:x.number,value:controlValue(x.value)};
      }else continue;
      put(event,beat,x.midiOrder);
    }
    changes.sort((a,b)=>a.offset-b.offset||(a.event.midiOrder?.[1]||0)-(b.event.midiOrder?.[1]||0));
    return base;
  }
  // A member is returned only after its sounding end, including pedal tails.
  // The clock is a caller-supplied monotonic scalar (beats or quantized ticks).
  class Pool {
    constructor(manager=0,count=15){
      if(![0,15].includes(manager)||!Number.isInteger(count)||count<1||count>15)throw Error('MPE · Zone');
      this.manager=manager;
      this.members=Array.from({length:count},(_,i)=>manager===0?i+1:14-i);
      this.active=new Map();this.peak=0;
    }
    release(when){
      for(const [ch,item] of this.active)if(item.end<=when)this.active.delete(ch);
    }
    claim(start,end,owner){
      this.release(start);
      const ch=this.members.find(c=>!this.active.has(c));
      if(ch==null)throw Error(text('MPE 成员通道不足，延音也会占用声部。请减少重叠或导出 MIDI 2.0。',
        'No free MPE members. Sustained voices count. Reduce overlaps or export MIDI 2.0.'));
      this.active.set(ch,{end,owner});
      this.peak=Math.max(this.peak,this.active.size);
      return ch;
    }
  }
  const memberDimension=e=>e.type==='bend'||e.type==='pressure'||e.type==='cc' && (e.number===74||e.number===11);
  // RPN 6 is definitive. Ordinary multichannel files, even those with many
  // pitch bends, are never promoted to MPE by guessing an instrument's intent.
  function restore(p,warnings=new Set()){
    const rows=new Map(),zones=new Map(),setup=new Set();
    for(const t of p.tracks){
      if(t.channel==null)continue;
      const id=key(t);
      if(!rows.has(id))rows.set(id,[]);
      rows.get(id).push(t);
    }
    for(const [id,tracks] of rows){
      const manager=id&15;
      if(manager!==0&&manager!==15)continue;
      let hi,lo,armed=false,rpn=false;
      const shared=new Set();
      for(const e of tracks.flatMap(t=>t.events||[]).sort(E.compare)){
        if(e.type!=='cc')continue;
        if(e.number===101){hi=e;armed=false;rpn=true;}
        if(e.number===100){lo=e;armed=false;rpn=true;}
        if(e.number===121)hi=lo=null;
        if([98,99,121].includes(e.number)){rpn=false;armed=false;}
        if(e.number===6 && rpn && hi?.value===0 && lo?.value===6 && e.value<=15){
          const port=id&~15;
          if(!zones.has(port))zones.set(port,[]);
          zones.get(port).push({beat:e.beat,midiOrder:e.midiOrder,manager,count:e.value});
          setup.add(hi);setup.add(lo);setup.add(e);armed=true;
        }
        if(armed && e.number===38)setup.add(e);
        if(rpn && [6,38,96,97].includes(e.number)&&!setup.has(e)){
          shared.add(hi);shared.add(lo);
        }
      }
      // An address byte reused by a non-setup RPN still belongs to that
      // message, even if the next zone selection sends just its other byte.
      for(const e of shared)setup.delete(e);
    }
    if(!zones.size)return 0;
    // MPE 1.1 §2.2.1 / Appendix B. A newer zone takes the overlapping
    // channels. Shrinking it later does not revive the previous one.
    for(const list of zones.values()){
      let lower=0,upper=0;
      for(const z of list.sort(E.compare)){
        if(z.manager===0)lower=z.count;else upper=z.count;
        if(z.count && lower+upper>14){
          if(z.manager===0)upper=Math.max(0,14-lower);
          else lower=Math.max(0,14-upper);
        }
        z.lower=lower;z.upper=upper;
      }
    }
    const members=new Map();
    for(const [id,tracks] of rows){
      const channel=id&15;
      const list=zones.get(id&~15);
      if(!list)continue;
      let match=null,mixed=false;
      const rank=n=>E.orderAt(n.onOrder,n.startTime)||Infinity;
      const notes=tracks.flatMap(t=>t.notes).sort((a,b)=>a.startTime-b.startTime||rank(a)-rank(b));
      for(const n of notes){
        const active=list[E.through(list,n.startTime,n.onOrder)-1];
        const zone=active&&channel>0&&channel<=active.lower?{manager:0,count:active.lower}:
          active&&channel<15&&15-channel<=active.upper?{manager:15,count:active.upper}:null;
        if(!match)match=zone;
        if(!zone||zone.manager!==match?.manager)mixed=true;
      }
      if(!match)continue;
      if(mixed){
        warnings.add(text('同一通道在 MPE 分区内外切换，已保留该通道的原始事件。','This channel changes MPE zones. Its original events were kept.'));
        continue;
      }
      const {manager,count}=match;
      for(const t of tracks){
        t.mpe={manager,count};
        if(channel===9 && t.patch.startsWith('128:')){
          t.patch='0:'+t.patch.split(':')[1];
          t.instrument=Project.alias(t.patch)?.id||'sf2:'+t.patch;
        }
      }
      for(const t of rows.get((id&~15)+manager)||[])t.mpe={manager,count};
      members.set(id,{notes,tracks,master:rows.get((id&~15)+manager)?.[0]});
    }
    if(!members.size)return 0;
    for(const t of p.tracks)if(t.mpe && t.channel===t.mpe.manager){
      t.events=t.events.filter(e=>!setup.has(e));
    }
    // Extend from the key-up before normalizing any tail points. Manager
    // pedals are heard across the zone by the same lane compiler as playback.
    const {lanes}=E.compile(p);
    let restored=0;
    for(const {notes,tracks,master} of members.values()){
      const manager=lanes.get(master);
      const events=tracks.flatMap(t=>t.events||[]).sort(E.compare);
      // A CC11/43 pair must stay a channel pair. Moving its MSB into a
      // per-note point would clear the LSB again at every note attack.
      const wideExpression=events.some(e=>e.type==='cc'&&e.number===43);
      const dimension=e=>memberDimension(e)&&!(wideExpression&&e.type==='cc'&&e.number===11);
      const st=E.state(),dims=[],latest=new Map();
      st.range=48;
      for(const e of events){
        const previous=st.range;
        E.apply(st,e);
        if(dimension(e)){
          dims.push({...e,range:st.range});
        }else if(st.bend&&st.range!==previous){
          // An RPN 0 change also retunes a wheel already off centre.
          dims.push({type:'bend',beat:e.beat,midiOrder:e.midiOrder,value:st.bend,range:st.range});
        }else if(e.type==='cc'&&e.number===121){
          // CC 121 also resets the state later chased into a new member
          // attack. Do not revive a previous bend or pressure after it.
          const reset={beat:e.beat,range:st.range,midiOrder:e.midiOrder};
          dims.push({...reset,type:'bend',value:0},{...reset,type:'pressure',value:0},
            {...reset,type:'cc',number:74,value:64});
          if(!wideExpression)dims.push({...reset,type:'cc',number:11,value:127});
        }
      }
      let i=0,end=-1;
      const sensitivity=E.lane(events);
      for(const n of notes){
        if(n.startTime<end-1e-8)warnings.add(text('多个音共用了同一 MPE 成员，已沿用共同的表情。','Overlapping notes on one MPE member share its expression.'));
        const up=E.keyUp(n);
        end=Math.max(end,up);
        const order=E.orderAt(n.onOrder,n.startTime)||Infinity;
        while(i<dims.length && (dims[i].beat<n.startTime||dims[i].beat===n.startTime&&E.orderAt(dims[i].midiOrder,n.startTime)<=order)){
          const e=dims[i++];latest.set(e.type+(e.number||0),e);
        }
        const onset=sensitivity.at(n.startTime,n.onOrder);
        const range=onset.hasRange?onset.range:48;
        const points=[];
        const add=e=>{
          const point={type:e.type,at:fraction(n,e.beat),value:control(e)};
          if(e.type==='cc')point.number=e.number;
          if(e.beat>=n.startTime&&E.orderAt(e.midiOrder,e.beat))point.midiOrder=e.midiOrder.slice();
          if(e.type==='bend' && (e.beat>n.startTime || e.beat===n.startTime&&E.orderAt(e.midiOrder,e.beat)>order)
            && range && e.range!==range){
            point.value=limit(Math.round(MID+(point.value-MID)*e.range/range),0,MAX);
            warnings.add(text('音符内改变的弯音范围已折算为起音时的范围。','A mid-note bend range was rescaled to its onset range.'));
          }
          points.push(point);
        };
        for(const e of latest.values()){
          if(e.type!=='bend'&&e.beat<n.startTime&&manager?.newer(e.type==='cc'?e.number:-1,
            e.beat,e.midiOrder,n.startTime,n.onOrder))continue;
          add(e);
        }
        // A released voice sustained by the manager must not inherit the
        // next member attack's setup. Keep existing tail edits until reuse.
        const reuse=n.tail?notes[E.upper(notes,up-Math.min(1e-8,(up-n.startTime)/2),'startTime')]?.startTime:undefined;
        for(let j=i;j<dims.length && dims[j].beat<n.endTime;j++){
          const e=dims[j];
          if(reuse!=null&&e.beat>=reuse&&!(e.beat===up&&E.orderAt(e.midiOrder,up)<E.orderAt(n.offOrder,up)))break;
          add(e);
        }
        n.expression={range,points};
        restored++;
      }
      for(const t of tracks)t.events=t.events.filter(e=>!dimension(e));
    }
    // Drop setup-only rows when there are no remaining manager controls.
    p.tracks=p.tracks.filter(t=>!t.mpe||t.notes.length||t.events?.length);
    if(restored)warnings.add(text('MPE 逐音表情已还原。普通 MIDI 输出端口只播放基础音符与通道控制。','Restored MPE expression. MIDI 1.0 ports play basic notes and channel controls only.'));
    return restored;
  }
  function configuration(beat,count){
    return [[101,0],[100,6],[6,count],[101,127],[100,127]].map(([number,value])=>({type:'cc',beat,number,value}));
  }
  function describe(p,mode,velocity14=false){
    const warnings=[...(p.regionWarnings||[])];
    let taggedCount=0,precise=false,other=false,tail=false,late=false,fine=false,quiet=false;
    for(const t of p.tracks){
      if(t.events?.some(e=>e.midi2!=null))precise=true;
      for(const n of t.notes){
        if(n.midi2){
          precise=true;
          if(fineVelocity(n,false)!=null){
            fine=true;
            if(n.midi2.velocity<512)quiet=true;
          }else if(!fine&&fineVelocity(n,true)!=null)fine=true;
        }
        if(!tagged(n))continue;
        taggedCount++;
        if(n.tail)tail=true;
        if(n.expression?.points.at(-1)?.after)late=true;
        if(n.expression?.points.some(x=>x.type==='assign'||x.type==='manage'||x.type==='cc' && ![3,11,74].includes(x.number)))other=true;
      }
    }
    if(mode==='clip'){
      if(p.smf?.sysex?.length||p.smf?.sequence||p.smf?.orphanOffs?.length)warnings.push(text(
        '独立序列及 SMF 专有数据保留在原文件与工程中。','Other sequences and SMF-only packets stay in the source and project.'));
      if(p.meta?.length||p.markers?.length||p.sections?.length||p.key && p.key!=='C')warnings.push(text(
        'SMF 文本、段落和调号保留在工程中。','SMF text, sections and key signatures stay in the project.'));
    }else{
      if(fine&&velocity14)warnings.push(text(
        '精细力度保留高 14 位，需接收端支持 CC88。其他控制器为 7 位，弯音为 14 位。音符属性保留在工程中。',
        'Fine velocities keep the top 14 bits with CC88 support. Other controls use 7 bits, bends 14. Note attributes stay in the project.'));
      else if(precise||taggedCount)warnings.push(text('力度与控制器降至 7 位，弯音降至 14 位。音符属性保留在工程中。',
        'Velocity and controls reduce to 7 bits, bends to 14. Note attributes stay in the project.'));
      if(quiet)warnings.push(velocity14?text('极轻按键的 14 位力度至少为 128，避免误作松键。','Very soft attacks use a minimum 14-bit velocity of 128 to avoid a Note Off.'):
        text('极轻按键的力度至少为 1，避免误作松键。','Very soft attacks use a minimum velocity of 1 to avoid a Note Off.'));
      if(mode==='basic' && taggedCount)warnings.push(text('将省略逐音表情。','Per-note expression will be omitted.'));
      if(mode!=='basic'&&late)warnings.push(text('尾音结束后的逐音控制仅保存在工程和 MIDI 2.0 中。',
        'Per-note controls after a shortened pedal tail stay in the project and MIDI 2.0 clip.'));
      if(mode!=='basic' && other)warnings.push(text('仅转换逐音弯音、压力、亮度及表情。','Only per-note pitch, pressure, brightness and expression translate to MPE.'));
      if(mode!=='basic' && tail)warnings.push(text('成员通道的踏板尾音将写入音长。','Member pedal tails are folded into note lengths.'));
      if(p.tracks.some(t=>t.midiGroup))warnings.push(text('多个 UMP 组会重新分配到同一组 16 个通道。','UMP groups remap into one set of 16 channels.'));
      if(p.tracks.some(t=>t.events?.some(E.nativeStep)))warnings.push(text(
        'MIDI 2.0 CC96/97 不代表增减量，仅保存在 MIDI 2.0 和工程中。',
        'MIDI 2.0 CC96/97 are independent controls. They stay in MIDI 2.0 and the project.'));
      if(p.tracks.some(t=>t.umpControls?.some(e=>e.status>3)))warnings.push(text('相对控制器仅保存在 MIDI 2.0 和工程中。','Relative controllers stay in MIDI 2.0 and the project.'));
      if(p.midi2?.extra?.length)warnings.push(text('额外的 UMP 消息仅保存在工程和 MIDI 2.0 文件中。','Extra UMP packets stay in the project and MIDI 2.0 clip.'));
    }
    return {taggedCount,warnings,fineVelocity:fine};
  }
  function parameters(t,shared=t.events||[]){
    const result=[],st=E.state();
    let index=0;
    for(const c of t.umpControls||[]){
      if(c.status>3 || c.status===2 && c.bank===0 && c.index===7)continue;
      // Native registered parameters never change the selector in an
      // interleaved MIDI 1.0 stream, including a sibling track's selector.
      while(index<shared.length&&E.compare(shared[index],c)<=0)E.apply(st,shared[index++]);
      const hi=c.status===2?101:99;
      for(const [number,value] of E.scopedParameter(st,hi,c.bank,c.index,c.value>>>25,c.value>>>18&127)){
        result.push({type:'cc',number,value,beat:c.beat,...(c.midiOrder?{midiOrder:c.midiOrder}:{})});
      }
    }
    return result;
  }
  const alive=n=>!n.muted&&n.velocity>0;
  const withoutPrecision=n=>{
    const {expression,midi2,...plain}=n;
    return plain;
  };
  // Work on source-note identities before splitting ports, converting
  // pedal tails, or allocating MPE voices. Never overwrite a user's CC88.
  function velocityPrefixes(p,pairs,keys,enabled,warnings){
    const pending=new Map(),modes=E.modeIndex(),native=new Set(),existing=[new Map(),new Map()];
    for(const t of p.tracks)for(const e of t.events||[]){
      if(e.type==='cc'&&e.number===88&&e.midi2!=null)native.add(key(t));
      if(enabled)modes.add(key(t),e);
    }
    if(native.size)warnings.add(text(
      '原生 MIDI 2.0 CC88 不代表力度低位，仅保留在工程和 MIDI 2.0 中。',
      'Native MIDI 2.0 CC88 is not a velocity prefix. It stays in the project and MIDI 2.0 clip.'));
    if(!enabled)return pending;
    for(const [e,r] of pairs||[])if(e.number===88)existing[+r.off].set(r.n,e.value);
    for(const t of p.tracks)for(const n of t.notes)if(n.midi2&&alive(n)){
      for(const off of [false,true]){
        const wide=fineVelocity(n,off);
        if(wide==null||off&&modes.covers(key(t),n,keys.wireUp(n,p)))continue;
        const value=wide&127,prior=existing[+off].get(n);
        if(native.has(key(t))||prior!=null&&prior!==value)throw Error(text(
          '已有 CC88 与精细力度冲突。请取消 14 位选项或导出 MIDI 2.0。',
          'Existing CC88 conflicts with fine velocity. Turn off 14-bit velocity or export MIDI 2.0.'));
        if(prior!=null)continue;
        if(!pending.has(n))pending.set(n,{});
        pending.get(n)[off?'offOrder':'onOrder']=value;
      }
    }
    return pending;
  }
  // Insert low bytes after routing. Use the writer's actual fallback for
  // unranked edits, including damper-before-release and MPE member reuse.
  // Only projected copies at an affected port/tick receive new ranks.
  function insertVelocities(p,tracks,values,tick,timecode){
    const midi=typeof module!=='undefined'?require('./midi'):Midi;
    const doc=typeof module!=='undefined'?require('./smf-document'):SmfDocument;
    const clock=timecode&&E.clock(p),tc=timecode&&timecode.timecode(p.smf.division);
    const at=i=>tc?clock.beat(i/tc.rate):i/(p.smf?.division||p.ppq||480);
    const times=new Map(),changed=new Set();
    for(const [n,fields] of values){
      const start=tick(n.startTime);
      if(fields.onOrder!=null)times.set(start,[]);
      if(fields.offOrder!=null){
        const up=E.keyUp(n,p),same=n.zeroTick!=null&&Math.abs(up-n.startTime-n.zeroTick)<1e-8;
        times.set(same?start:Math.max(start+1,tick(up)),[]);
      }
    }
    const channels=new Map(tracks.map(t=>[t,t.channel]));
    for(const {t,events} of midi.messages(tracks,channels,tracks,true,p)){
      for(const m of events){
        if(!m.event&&!m.note&&!m.off)continue; // synthetic bank and preset
        let time=tick(m.beat);
        if(m.off&&!m.same&&time<=tick(m.off.startTime)){
          time=tick(m.off.startTime)+1;
          if(!times.has(time))continue;
          // The SMF writer stretches a sub-tick note to one tick. Keep
          // its release prefix there too, even at a new attack.
          m.beat=at(time);
          m.off.endTime=Math.max(m.off.endTime,m.beat);
          if(m.off.tail)m.off.tail=m.off.endTime-m.beat;
        }
        const slot=times.get(time);
        if(slot)slot.push({t,m});
      }
    }
    for(const slot of times.values()){
      let order=0;
      for(const {t,m} of slot.sort((a,b)=>doc.compareOrder(a.m,b.m))){
        const x=m.event||m.note||m.off,k=m.event?'midiOrder':m.note?'onOrder':'offOrder';
        const low=values.get(x)?.[k],beat=m.beat;
        if(low!=null){
          t.events.push({type:'cc',number:88,value:low,beat,midiOrder:[beat,++order]});
          changed.add(t);
        }
        x[k]=[beat,++order];
      }
    }
    for(const t of changed)t.events.sort(E.compare);
  }
  function render(p,{mode='mpe',zone='auto',members=15,force=false,mixTuning=false,velocity14=false}={}){
    const report=describe(p,mode,velocity14),warnings=new Set(report.warnings);
    const {lanes,owners:origins}=E.compile(p,false);
    const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
    const pairs=p.tracks.some(t=>t.events?.some(keys.prefix))?keys.prefixes(p.tracks,p):null;
    const generated=velocityPrefixes(p,pairs,keys,velocity14&&report.fineVelocity,warnings),values=new Map();
    const voiceKeys=new Set(),records=[],ordinary=[],seen=new Set();
    const active=new Set(p.tracks.filter(t=>t.mpe&&t.channel!==t.mpe.manager).map(t=>E.bus(t)*16+t.mpe.manager));
    const managerOnly=t=>t.mpe && t.channel===t.mpe.manager && !t.notes.length&&active.has(key(t));
    if(mode!=='basic')for(const t of p.tracks)if(t.notes.some(n=>alive(n)&&(tagged(n)||force&&!E.kit(t))))voiceKeys.add(key(t));
    for(const t of p.tracks){
      const id=key(t);
      if(managerOnly(t))continue; // propagated by the member lane
      if(voiceKeys.has(id)){
        for(const n of t.notes)if(alive(n))records.push({t,n});
        continue;
      }
      if(!t.notes.some(alive)&&!t.events?.length&&!t.umpControls?.length)continue;
      const {mpe,midiGroup,umpControls,...strip}=t;
      const events=mpe?seen.has(id)?[]:lanes.get(t).playbackEvents:t.events||[];
      seen.add(id);
      const keep10=t.channel===9&&!t.mpe&&!t.fontId&&(t.midiGroup!=null||t.midiSource!=null);
      // A flattened MPE member inherits continuous manager controls,
      // never the manager's one-shot messages.
      const keep=e=>!E.nativeStep(e)&&!(e.type==='cc'&&e.number===88&&e.midi2!=null)&&
        !pairs?.orphans?.has(e)&&(!mpe||!keys.prefix(e)||origins.has(e)&&key(origins.get(e))===id);
      const out={...strip,events:events.filter(keep).map(({midi2,...e})=>e)
        .concat(mpe?[]:parameters(t,lanes.get(t).sharedEvents)).sort(E.compare),notes:t.notes.map(withoutPrecision)};
      if(generated.size)for(const [i,n] of t.notes.entries())if(generated.has(n))values.set(out.notes[i],generated.get(n));
      ordinary.push({id,kit:E.kit(t),keep10,t:out});
    }
    // One-shot controllers belong to the source member's own key, even
    // when its new channel and its pedal-extended note length will differ.
    const movePrefixes=[];
    if(pairs){
      const owners=new Map(records.map(r=>[r.n,r]));
      for(const [e,pair] of pairs){
        const r=owners.get(pair.n);
        if(r)(r.prefixes??=[]).push({e,off:pair.off});
      }
      if(p.tracks.some(t=>(voiceKeys.has(key(t))||managerOnly(t))&&t.events?.some(e=>keys.prefix(e)&&!pairs.has(e))))
        warnings.add(text('重新分配 MPE 时无法匹配到按键或松键的 CC84、CC88 将略过。原消息保留在工程中。',
          'MPE reassignment omits CC84 or CC88 without a matching key press or release. The project retains the original messages.'));
    }
    if(generated.size)for(const r of records)r.velocity=generated.get(r.n);
    const ppq=p.ppq||480;
    const timecode=p.smf?.division&&(typeof module!=='undefined'?require('./smf-extra'):
      typeof SmfExtra!=='undefined'?SmfExtra:null);
    const tick=timecode?timecode.ticks(p,E.clock(p)).at:b=>Math.round(b*ppq);
    // A raw programmatic caller may supply uncompiled pedal messages.
    let finish=p.midiEnd||0;
    for(const lane of new Set(lanes.values()))finish=Math.max(finish,lane.playbackEvents.at(-1)?.beat||0);
    for(const t of p.tracks){
      finish=Math.max(finish,t.midiEnd||0);
      for(const n of t.notes)finish=Math.max(finish,E.keyUp(n));
    }
    for(const r of records){
      const lane=lanes.get(r.t),up=E.keyUp(r.n);
      if(!lane.pedals&&!r.n.tail||r.n.choke)continue;
      const endTime=lane.extend(r.n,up,finish);
      if(Math.abs(endTime-r.n.endTime)>1e-8){
        const expression=pedalExpression(r.n,endTime);
        r.n={...r.n,endTime,tail:endTime-up,...(expression?{expression}:{})};
      }
    }
    records.sort((a,b)=>a.n.startTime-b.n.startTime||a.n.midiNote-b.n.midiNote);
    const pool=new Pool(0,members);
    for(const r of records){
      const start=tick(r.n.startTime),end=Math.max(start+1,tick(r.n.endTime));
      r.index=pool.claim(start,end,r.n);
    }
    // Keep percussion on channel 10. Resolve ordinary collisions separately
    // so MIDI 2.0 groups never silently become the same MIDI 1.0 channel.
    const count=pool.peak,drum=ordinary.some(r=>r.kit && (r.t.channel==null || r.t.channel===9));
    const candidates=(zone==='auto'?[0,15]:[zone==='upper'?15:0]).map(manager=>{
      const used=new Set(count?Array.from({length:count+1},(_,i)=>manager?15-i:i):[]);
      const conflicts=ordinary.reduce((v,r)=>v+Number(used.has(r.t.channel)),0);
      return {manager,used,conflicts};
    }).filter(c=>!drum||!c.used.has(9)).sort((a,b)=>a.conflicts-b.conflicts);
    if(!candidates.length)throw Error(text('MPE 分区与第 10 通道的鼓组重叠。请换分区或导出 MIDI 2.0。',
      'The MPE zone overlaps channel 10 drums. Try the other zone or MIDI 2.0.'));
    const {manager,used}=candidates[0],taken=new Map();
    const claim=(id,ch)=>{taken.set(id,ch);used.add(ch);};
    for(const {id,t,kit} of ordinary)if(kit && (t.channel==null || t.channel===9) && !taken.has(id)){
      if(used.has(9))throw Error(text('无法合并独立鼓组，请导出 MIDI 2.0。','Independent drum groups require MIDI 2.0.'));
      claim(id,9);
    }
    for(const {id,t,keep10} of ordinary)if(t.channel!=null && (t.channel!==9||keep10)&&!used.has(t.channel)&&!taken.has(id))claim(id,t.channel);
    for(const {id,t} of ordinary){
      if(!taken.has(id)){
        const free=Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!used.has(i));
        if(free==null)throw Error(text('独立通道超过 MIDI 1.0 容量，请导出 MIDI 2.0。','Not enough independent channels in MIDI 1.0. Export MIDI 2.0.'));
        claim(id,free);
      }
      if(t.channel!=null && t.channel!==taken.get(id))warnings.add(text('已重新分配通道以防止表情串音。','Channels remapped to isolate controllers.'));
      t.channel=taken.get(id);
    }
    const outputs=new Map(),cache=new Map(),tracks=[];
    const common=new Set([1,5,7,10,11,33,37,39,42,43,65,67,71,72,73,74,91,93]);
    // Revoicing a member must carry the other continuous pairs used in the
    // file too, including breath and foot. Bank and Data Entry have distinct
    // semantics and are handled by patch selection and parameter state.
    if(count)for(const t of p.tracks)for(const e of t.events||[]){
      if(e.type!=='cc'||common.has(e.number))continue;
      // CC84 and CC88 apply to a particular key. They must never be
      // chased as switches on every member attack.
      if(e.number>=64){
        if(e.number>=68&&e.number<=83||e.number>=91&&e.number<=95)common.add(e.number);
        continue;
      }
      const hi=e.number&31;
      if(hi&&hi!==6){common.add(hi);common.add(hi+32);}
    }
    if(count){
      const patch=records[0].t.patch;
      const [bank,program]=patch.split(':').map(Number);
      const setup=configuration(0,count);
      setup.push({beat:0,type:'cc',number:0,value:bank>>7},{beat:0,type:'cc',number:32,value:bank&127},
        {beat:0,type:'program',value:program});
      tracks.push(Project.track(patch,0,{name:'MPE '+(manager?'Upper':'Lower'),channel:manager,events:setup}));
      if(records.some(r=>r.t.patch!==patch))warnings.add(text('此分区内有多种音色。部分 MPE 乐器只使用管理通道的音色。','Some MPE devices use the manager patch for the entire zone.'));
      if(records.some(r=>E.kit(r.t)))warnings.add(text('MPE 成员通道无法保证通用 MIDI 鼓组映射。','MPE members cannot guarantee General MIDI drum mapping.'));
    }
    for(const {t,n,index,prefixes,velocity} of records){
      const ch=manager?15-index:index;
      if(!outputs.has(ch)){
        const out=Project.track(t.patch,tracks.length,{channel:ch,name:(t.name||'MPE')+' · '+(ch+1)});
        tracks.push(out);outputs.set(ch,out);cache.set(ch,{patch:t.patch,cc:new Set()});
      }
      const out=outputs.get(ch),memo=cache.get(ch),beat=n.startTime,end=n.endTime;
      const emit=(type,value,at=beat,number,midiOrder)=>out.events.push({type,value,beat:at,...(number!=null?{number}:{}),...(midiOrder?{midiOrder}:{})});
      const change=(bank,pg,at,order)=>{
        const patch=bank+':'+pg;
        if(memo.patch===patch)return;
        emit('cc',bank>>7,at,0,order);emit('cc',bank&127,at,32,order);emit('program',pg,at,undefined,order);memo.patch=patch;
      };
      const expr=lanes.get(t).expression(beat,end,b=>b,n,true);
      const st=expr?.initial||E.state();
      const [bank,pg]=t.patch.split(':').map(Number);
      change(st.program==null?bank:st.bank,st.program??pg,beat);
      // Member channels are reused across instruments. Recompute absolute
      // pitch for each voice so its tuning never leaks to the next note.
      const offset=mixTuning?t.detune||0:0;
      const pitch=()=>st.bend/8192*st.range+st.coarse+((st.zoneCents||0)+(st.noteCents||0)+st.fine+offset)/100;
      const bends=[{beat,v:pitch()}];
      const defaults={7:127,10:64,11:127,70:64,71:64,72:64,73:64,74:64,75:64,76:64,77:64,78:64,79:64};
      const setCC=(k,v,at,order)=>{emit('cc',limit(Math.round(v),0,127),at,k,order);memo.cc.add(k);};
      for(const k of common){
        // Reset an inherited fine value by sending its MSB. Emit an LSB
        // only when present in this voice, preserving ordinary 7-bit gain.
        const fine=E.highByte(k-32);
        if([11,74].includes(k)||st.cc[k]!=null||!fine&&memo.cc.has(k)||E.highByte(k)&&st.cc[k+32]!=null)
          setCC(k,st.cc[k]??defaults[k]??0,beat);
      }
      emit('pressure',Math.round(st.poly[n.midiNote]??st.pressure));
      const attack=E.orderAt(n.onOrder,beat);
      let anchored=false;
      for(const {event:e,offset} of expr?.changes||[]){
        const at=beat+offset,prev=pitch();
        const order=attack&&Math.abs(offset)<1e-9&&E.orderAt(e.midiOrder,beat)>attack?e.midiOrder:null;
        if(order)anchored=true;
        E.apply(st,e);
        if(pitch()!==prev)bends.push({beat:at,v:pitch(),order});
        if(e.type==='cc'&&common.has(e.number))setCC(e.number,e.value??defaults[e.number]??0,at,order);
        else if(e.type==='cc'&&e.number===121)emit('cc',0,at,121,order);
        else if(e.type==='pressure'||e.type==='poly' && e.number===n.midiNote)emit('pressure',Math.round(e.value),at,undefined,order);
        else if(e.type==='program')change(st.bank,st.program,at,order);
      }
      const max=bends.reduce((m,x)=>Math.max(m,Math.abs(x.v)),0);
      const range=limit(Math.ceil(Math.max(max,n.expression?.range??48)*100)/100,0.01,127.99);
      if(max>range)warnings.add(text('极端逐音弯音超出 MIDI 1.0 范围，已限幅。','Extreme per-note pitch exceeds the MIDI 1.0 range and is clipped.'));
      out.events.push(...E.rangeEvents(beat,range));
      for(const x of bends)emit('bend',limit(Math.floor(x.v*8192/range+1e-8),-8192,8191),x.beat,undefined,x.order);
      const plain=withoutPrecision(n);
      delete plain.tail;if(!anchored)delete plain.onOrder;delete plain.offOrder;
      out.notes.push(plain);
      if(velocity)values.set(plain,velocity);
      if(prefixes)for(const item of prefixes)movePrefixes.push({...item,t:out,n:plain});
      emit('bend',0,end);emit('pressure',0,end);emit('cc',64,end,74);emit('cc',127,end,11);
      if(t.midiEnd)out.midiEnd=Math.max(out.midiEnd||0,t.midiEnd);
    }
    for(const t of outputs.values())t.events.sort(E.compare);
    if(movePrefixes.length)keys.place({tracks,ppq},movePrefixes,true);
    tracks.push(...ordinary.map(r=>r.t));
    if(values.size)insertVelocities(p,tracks,values,tick,timecode);
    const {midi2,...plain}=p;
    if(plain.smf?.orphanOffs?.length){
      plain.smf={...plain.smf};delete plain.smf.orphanOffs;
      warnings.add(text('局部、混音或通道重排导出已略过孤立抬键','Scoped, mixed or remapped exports omit unmatched Note Offs.'));
    }
    return {project:{...plain,tracks},warnings:[...warnings],manager,count,taggedCount:report.taggedCount};
  }
  return {MAX,MID,sizes,up,control,velocity,fineVelocity,tagged,has,key,parseNote,parseTrack,parseClip,time,fraction,cloneNote,remapNote,precisionBefore,parameterHistory,
    isPitch,absolutePitch,comparePoints,placed,pedalExpression,tailViews,finishEdit,splitNote,joinNotes,local,Pool,restore,configuration,parameters,describe,render};
})();
if(typeof module!=='undefined')module.exports=MPE;
