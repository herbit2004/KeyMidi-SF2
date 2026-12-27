'use strict';

// SMF2CLIP stores UMP words in network byte order. The packet reader and
// writer are deliberately independent of Web MIDI and never open a port.
const Midi2=(()=>{
  const X=typeof module!=='undefined'?require('./expression'):MPE;
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const text=(zh,en)=>typeof I18n!=='undefined' && I18n.lang==='en'?en:zh;
  const magic='SMF2CLIP',START=0xf0200000,END=0xf0210000,DCS=0x00400000,TPQ=0x00300000;
  const stamp=(beat,order)=>[beat,order];
  const check=(ok,message)=>{if(!ok)throw Error('MIDI 2.0 · '+message);};
  const isRange=e=>e.status===2&&e.bank===0&&e.index===7;
  function unpack(input){
    const data=ArrayBuffer.isView(input)?new DataView(input.buffer,input.byteOffset,input.byteLength):new DataView(input);
    let offset=0,ppq=0,delta=null,tick=0,order=0,started=false,ended=false,lead=0;
    const packets=[];
    check(data.byteLength>=8&&data.byteLength%4===0,'UMP length');
    for(const c of magic)check(data.getUint8(offset++)===c.charCodeAt(0),magic);
    while(offset<data.byteLength){
      check(!ended,'End of Clip');
      const w=data.getUint32(offset),size=X.sizes[w>>>28],words=[];
      check(offset+size*4<=data.byteLength,'Incomplete UMP');
      for(let i=0;i<size;i++,offset+=4)words.push(data.getUint32(offset));
      if(w>>>20===4){
        check(delta==null,'Duplicate DCS');
        delta=w&0xfffff;
        continue;
      }
      if(!ppq&&delta==null&&w>>>28===3){
        // Optional profile setup precedes DCTPQ without a delta.
        packets.push({beat:0,order:++order,words,header:true,profile:true});
        continue;
      }
      check(delta!=null,'Missing DCS');
      tick+=delta;
      delta=null;
      if(w>>>20===3){
        check(!ppq&&!tick&&!(w&0xf0000)&&!!(w&0xffff),'DCTPQ');
        ppq=w&0xffff;
        continue;
      }
      check(ppq&&tick/ppq<=1e7,'DCTPQ / time');
      if(w===START){
        check(!started,'Duplicate Start of Clip');
        started=true;lead=tick/ppq;tick=order=0;
      }else if(w===END){
        check(started,'Missing Start of Clip');
        ended=true;
      }else if(w!==0){
        packets.push({beat:tick/ppq,order:++order,words,...(!started?{header:true}:{})});
      }
    }
    check(started&&ended&&delta==null,'Missing End of Clip');
    return {ppq,packets,lead,end:tick/ppq};
  }
  // A MIDI 1 source rank is local to its physical tick. If two SMPTE
  // ticks collapse on a Clip grid, the earlier tick still comes first.
  // Ordinary PPQ files and native clips retain their usual tie ordering.
  const packetOrder=ppq=>(a,b)=>Math.round(a.beat*ppq)-Math.round(b.beat*ppq)||
    (a.smpteTick||0)-(b.smpteTick||0)||(a.order||0)-(b.order||0);
  function pack({ppq,packets,lead=0,end=0}){
    check(Number.isInteger(ppq)&&ppq>=1&&ppq<=65535,'DCTPQ');
    const out=[0x534d4632,0x434c4950];
    let previous=0;
    const emit=(at,words)=>{
      check(words.length===X.sizes[words[0]>>>28] && words.every(n=>Number.isInteger(n)&&n>=0&&n<=X.MAX),'Word');
      const tick=Math.round(at*ppq);
      check(Number.isFinite(tick)&&tick>=previous&&at<=1e7,'Time');
      let delta=tick-previous;
      while(delta>0xfffff){out.push(DCS+0xfffff,0);delta-=0xfffff;}
      out.push(DCS+delta,...words);previous=tick;
    };
    const compare=packetOrder(ppq);
    for(const pkt of packets)if(pkt.header&&pkt.profile)out.push(...pkt.words);
    emit(0,[TPQ+ppq]);
    for(const pkt of packets.filter(x=>x.header&&!x.profile).sort(compare))emit(pkt.beat,pkt.words);
    emit(Math.max(lead,previous/ppq),[START,0,0,0]);
    previous=0;
    for(const pkt of packets.filter(x=>!x.header).sort(compare))emit(pkt.beat,pkt.words);
    emit(Math.max(end,previous/ppq),[END,0,0,0]);
    const data=new DataView(new ArrayBuffer(out.length*4));
    for(let i=0;i<out.length;i++)data.setUint32(i*4,out[i]);
    return new Uint8Array(data.buffer);
  }
  const voice=(id,status,a,b,v)=>[(0x40000000|((id>>>4)<<24)|(status<<20)|((id&15)<<16)|(a<<8)|b)>>>0,v>>>0];
  const midi1=(id,[status,a=0,b=0])=>[0x20000000|((id>>>4)<<24)|(status<<16)|(a<<8)|b];
  const tempo=bpm=>[0xd0100000,Math.round(6e9/bpm),0,0];
  const meter=m=>[0xd0100001,(((m.beatsPerMeasure||4)<<24)|(Math.log2(m.denominator)<<16)|((m.notated32??8)<<8))>>>0,0,0];
  function read(buffer,title){
    const {ppq,packets,lead,end}=unpack(buffer),p=Project.create();
    const warnings=new Set(),parts=new Map(),tempos=new Map(),meters=new Map(),attached=[];
    p.midi2={ppq,extra:[],...(lead?{lead}:{})};
    p.tracks=[];p.title=title;
    p.ppq=Math.min(ppq,32767);
    if(ppq>32767)warnings.add(text('工程网格使用 32767 PPQ。导出 MIDI 2.0 时会恢复文件精度。','The grid uses 32767 PPQ. MIDI 2.0 export keeps the file resolution.'));
    function part(id){
      if(!parts.has(id)){
        const t=Project.track((id%16===9?'128:':'0:')+'0',parts.size,{channel:id%16,midiGroup:id>>>4,umpControls:[]});
        parts.set(id,{t,range:48,keys:new Map(),pedal:false,sostenuto:false});
        p.tracks.push(t);
      }
      return parts.get(id);
    }
    function slot(row,key){
      if(!row.keys.has(key))row.keys.set(key,{down:[],tails:[],pending:[],held:new Map()});
      return row.keys.get(key);
    }
    function release(row,q,beat,order,velocity,attributeType,attribute,mode){
      const note=q.down.shift();
      if(!note)return false;
      note.endTime=Math.max(note.startTime+1/ppq,beat);
      if(note.startTime===beat)note.zeroTick=note.endTime-beat;
      note.offOrder=stamp(beat,order);
      if(E.isModeRelease(mode))note.offMode=mode;
      if(row.pedal||row.sostenuto&&note.captured)q.tails.push(note);
      if(velocity){note.release=velocity>>>9;}
      if(attributeType!=null){
        note.midi2={...note.midi2,release:velocity,releaseType:attributeType,releaseAttribute:attribute};
      }
      return true;
    }
    function spare(packet){
      p.midi2.extra.push(packet);
      warnings.add(text('未映射的 UMP 消息按原始字保留，回放时忽略。','Unmapped UMP packets are preserved as raw words and skipped during playback.'));
    }
    function point(q,packet,x){
      const {beat,order}=packet,manage=x.type==='manage',detach=manage&&(x.value&2);
      if(manage && x.value&1)q.held.clear();
      const targets=q.down.concat(q.tails).filter(n=>!n.detached);
      if(detach)for(const n of targets)n.detached=true;
      const data={...x,beat,packet,midiOrder:stamp(beat,order)};
      if(targets.length&&!detach){
        for(const n of targets)n.pending.push(data);
      }else q.pending.push(data);
      if(!manage)q.held.set(x.type+'/'+(x.number??''),data);
    }
    // Poly pressure at the same tick may precede the associated Note On.
    // Scan each affected tick once and leave genuinely unpaired pressures
    // in the editable channel stream.
    let until=0;
    const attacks=new Map();
    function pendingAttack(i,w){
      if(i>=until){
        attacks.clear();until=i;
        while(until<packets.length&&packets[until].beat===packets[i].beat){
          const pkt=packets[until],word=pkt.words[0],kind=word>>>28;
          if(!pkt.header&&(kind===4||kind===2&&(word&255))&&(word>>>20&15)===9){
            attacks.set(word&0x0f0fff00,until);
          }
          until++;
        }
      }
      return attacks.get(w&0x0f0fff00)>i;
    }
    // A tempo or meter can fall between two control messages. The
    // initial declarations still belong to the clip header.
    function timingOrder(i){
      const {header,beat,order}=packets[i];
      return !header&&beat>0&&(packets[i-1]?.beat===beat||packets[i+1]?.beat===beat)?
        {midiOrder:stamp(beat,order)}:{};
    }
    for(let i=0;i<packets.length;i++){
      const pkt=packets[i],{beat,words,order,header}=pkt,[w,v]=words,mt=w>>>28;
      if(w===0xd0100000 && v && 6e9/v>=3.58&&6e9/v<=6000){
        const at=header?0:beat;
        tempos.set(at,{beat:at,bpm:6e9/v,...timingOrder(i)});continue;
      }
      if(w===0xd0100001 && v>>>24 && (v>>>16&255)<=7){
        const at=header?0:beat;
        meters.set(at,{beat:at,beatsPerMeasure:v>>>24,denominator:2**(v>>>16&255),notated32:v>>>8&255,...timingOrder(i)});continue;
      }
      if(header || mt!==4&&mt!==2){spare(pkt);continue;}
      const id=(w>>>24&15)*16+(w>>>16&15),s=w>>>20&15,a=w>>>8&255,b=w&255;
      if(s===7||mt===2&&s<8||a>127||mt===2&&b>127){spare(pkt);continue;}
      const row=part(id),{t}=row,one=mt===2;
      const push=e=>t.events.push({...e,beat,midiOrder:stamp(beat,order)});
      if(s===9&&(!one||b)){
        row.prefix88=false;
        const q=slot(row,a);
        const note={midiNote:a,startTime:beat,onOrder:stamp(beat,order),velocity:one?b:Math.max(1,v>>>25),pitchRange:row.range,pending:[]};
        if(!one)note.midi2={velocity:v>>>16,attributeType:b,attribute:v&65535};
        for(const x of q.pending){
          if(x.beat===beat)note.pending.push(x);
          else spare(x.packet);
        }
        // Controller state persists until a reset. Chase that state locally
        // even if the sender prepared a per-note controller long in advance.
        if(q.held.size){
          // A pre-attack message can have been consumed by a sounding
          // sibling, including an older release tail at this very tick.
          const own=new Set(note.pending);
          for(const x of q.held.values())if(!own.has(x))note.pending.unshift({...x,beat,chased:beat});
        }
        q.pending=[];
        q.down.push(note);t.notes.push(note);attached.push(note);
        continue;
      }
      if(s===8||s===9){
        const q=slot(row,a);
        if(one&&s===9&&row.prefix88&&q.down.length)q.down[0].zeroOn=true;
        row.prefix88=false;
        if(!release(row,q,beat,order,one?b<<9:v>>>16,one?null:b,v&65535))spare(pkt);
        continue;
      }
      if(!one && (s<=1||s===6||s===15||s===10&&(row.keys.get(a)?.pending.length||row.keys.get(a)?.down.concat(row.keys.get(a).tails).some(n=>!n.detached)||pendingAttack(i,w)))){
        const type=({0:'cc',1:'assign',6:'bend',10:'pressure',15:'manage'})[s];
        if(s===15&&(b>3||v!==0)){spare(pkt);continue;}
        point(slot(row,a),pkt,{type,value:s===15?b:v,...(s<=1?{number:b}:{})});
        if(s===1||s===0&&![1,3,7,10,11,67,71,72,73,74,91,93].includes(b))warnings.add(text(
          '扩展逐音控制器已保留，本地音色不解释其音色映射。','Additional per-note controllers were kept without local instrument mapping.'));
        continue;
      }
      if(!one && s>=2 && s<=5){
        if(b>127){spare(pkt);continue;}
        const c={beat,status:s,bank:a,index:b,value:v,midiOrder:stamp(beat,order)};
        t.umpControls.push(c);
        if(isRange(c)){
          if(row.range!==v/2**25&&[...row.keys.values()].some(q=>q.down.length))warnings.add(text(
            '本地回放以起音时的逐音弯音灵敏度为准。','Local voices use the per-note bend range at onset.'));
          row.range=v/2**25;
        }else if(s>3||c.bank||c.index>2)warnings.add(text(
          '未映射的通道参数保留在 MIDI 2.0 控制器列表中。','Unmapped channel parameters stay in the MIDI 2.0 control list.'));
        continue;
      }
      let event;
      if(one)event=E.fromBytes(w>>>16&255,a,b);
      else if(s===12){
        if(b&1){
          push({type:'cc',number:0,value:v>>>8&127});
          push({type:'cc',number:32,value:v&127});
        }
        event={type:'program',value:v>>>24&127};
      }else if(s>=10&&s<=14){
        event={type:({10:'poly',11:'cc',13:'pressure',14:'bend'})[s],midi2:v,
          value:s===14?(v>>>18)-8192:v>>>25,...(s<=11?{number:a}:{})};
      }
      if(!event){spare(pkt);continue;}
      if(event.type==='cc'){
        if(one&&event.number===88)row.prefix88=true;
        if(event.number===121)row.prefix88=false;
      }
      if(event.type==='cc' && ([64,66,121].includes(event.number)||E.isModeRelease(event.number))){
        const {number:k,value}=event;
        if(k===64)row.pedal=value>=64;
        if(k===66 && !row.sostenuto && value>=64){
          for(const q of row.keys.values())for(const n of q.down)n.captured=true;
        }
        if(k===66)row.sostenuto=value>=64;
        if(k===121)row.sostenuto=row.pedal=false;
        for(const q of row.keys.values()){
          if(E.isModeRelease(k))while(q.down.length)release(row,q,beat,order,0,null,0,k);
          if(!row.sostenuto)for(const n of q.down.concat(q.tails))delete n.captured;
          if(k===120)q.tails=[];
          else if(!row.pedal)q.tails=q.tails.filter(n=>n.captured);
        }
      }
      push(event);
    }
    for(const {t,keys} of parts.values()){
      for(const q of keys.values()){
        for(const x of q.pending)spare(x.packet);
        for(const n of q.down){
          n.endTime=Math.max(n.startTime+1/ppq,end);
          warnings.add(text('缺少抬键的音符已在片段末尾结束。','Open notes end at the end of the clip.'));
        }
      }
      const st=E.lane(t.events).at(t.notes[0]?.startTime||0,t.notes[0]?.onOrder);
      if(st.program!=null){
        t.patch=E.programKey(t.channel,st);
        t.instrument=Project.alias(t.patch)?.id||'sf2:'+t.patch;
      }
      if(!t.umpControls.length)delete t.umpControls;
    }
    if(tempos.has(0)){p.bpm=tempos.get(0).bpm;tempos.delete(0);}
    if(meters.has(0)){const {beat,...initial}=meters.get(0);Object.assign(p,initial);meters.delete(0);}
    p.tempos=[...tempos.values()];p.meters=[...meters.values()];
    p.midiEnd=end;
    E.compile(p);
    for(const n of attached){
      if(n.pending.length)n.expression={range:n.pitchRange,points:n.pending.map(({beat,packet,...value})=>({...value,at:X.fraction(n,beat)}))};
      delete n.pending;delete n.pitchRange;delete n.detached;delete n.captured;
    }
    warnings.add(text('工程与 MIDI 2.0 保留原始精度。普通 MIDI 端口只播放基础音符与通道事件。','Project and MIDI 2.0 keep full precision. MIDI 1.0 ports play basic notes and channel events only.'));
    return {project:Project.parse(p,title),warnings:[...warnings]};
  }
  function routes(tracks){
    const result=new Map(),reserved=new Set();
    const buses=[...new Set(tracks.map(E.bus))].sort((a,b)=>a-b);
    check(buses.length<=16,text('MIDI 2.0 最多容纳 16 组独立端口。','MIDI 2.0 supports up to 16 groups.'));
    const groups=new Map(buses.filter(b=>b<16).map(b=>[b,b]));
    const spare=Array.from({length:16},(_,i)=>i).filter(i=>!groups.has(i));
    for(const bus of buses)if(bus>=16)groups.set(bus,spare.shift());
    for(const t of tracks)if(t.channel!=null){
      const id=groups.get(E.bus(t))*16+t.channel;
      result.set(t,id);reserved.add(id);
    }
    for(const t of tracks)if(!result.has(t)){
      const drum=E.kit(t);
      let id=-1;
      for(let i=0;i<256;i++){
        const next=(groups.get(E.bus(t))*16+i)%256;
        if((next%16===9)===drum&&!reserved.has(next)){id=next;break;}
      }
      check(id!==-1,text('没有可用的独立通道','No free group/channel'));
      result.set(t,id);reserved.add(id);
    }
    return result;
  }
  const orderFor=(anchor,beat,otherwise=0)=>E.orderAt(anchor,beat)*10||otherwise;
  const initialPC=(id,patch)=>{
    let [bank,program]=patch.split(':').map(Number);
    check(bank<16384&&program<128,'Bank / Program');
    if(bank===128&&id%16===9)bank=0;
    return voice(id,12,0,1,(program<<24)|((bank>>>7)<<8)|(bank&127));
  };
  const parameterByte=e=>e.type==='cc'&&[6,38,96,97,98,99,100,101].includes(e.number)&&!E.nativeStep(e);
  function needsParameterStream(controls){
    // Native RPN/NRPN packets are self-contained. Folding one group
    // discards the address still needed by a later single-byte selection,
    // Data Entry or increment. Preserve such a channel's parameter stream
    // as MIDI 1.0 UMP in the clip. Never reinterpret CC96/97 as MIDI 2.0
    // Relative Registered or Assignable Controllers (M2-104-UM D.3.3).
    for(let i=0;i<controls.length;i++){
      const e=controls[i];
      if(!parameterByte(e))continue;
      const cc=(d,k)=>controls[i+d]?.beat===e.beat&&controls[i+d].type==='cc'&&controls[i+d].number===k;
      const k=e.number;
      if((k!==101&&k!==99)||!cc(1,k-1)||!cc(2,6))return true;
      if(e.value===127&&controls[i+1].value===127)return true;
      if(k===101&&!e.value&&controls[i+1].value===7)return true;
      if(cc(3,38)){
        const order=d=>E.orderAt(controls[i+d].midiOrder,e.beat);
        // An attack can fall between the two Data Entry bytes.
        if(order(3)>order(2)+1)return true;
        i+=3;
      }else i+=2;
      if(cc(1,101)&&controls[i+1].value===127&&cc(2,100)&&controls[i+2].value===127)i+=2;
    }
    return false;
  }
  // MIDI 2.0 has a real 16-bit velocity field. Do not turn a 1.0
  // velocity prefix into a MIDI 2.0 CC88 (M2-104-UM §7.4.6).
  function velocities(p,warnings){
    const prefix=e=>e.type==='cc'&&e.number===88&&e.midi2==null;
    if(!p.tracks.some(t=>t.events?.some(prefix)))return;
    const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
    const pairs=keys.prefixes(p.tracks,p),notes=new Map(),omit=new Set();
    let loose=false,conflict=false,repeated=false,converted=false;
    for(const t of p.tracks)for(const e of t.events||[])if(prefix(e)&&!pairs.has(e)){
      const orphan=pairs.orphans?.get(e)?.orphan;
      if(!orphan)loose=true;
      else if(!orphan.words)omit.add(e); // raw UMP releases survive in p.midi2.extra
    }
    // Prefixes in the Map are chronological, including between MTrks.
    for(const [e,{t,n,off}] of pairs)if(e.number===88){
      if(n.muted||n.velocity<=0){omit.add(e);continue;}
      const field=off?'release':'velocity',raw=n.midi2?.[field];
      if(raw!=null&&X.velocity(n,off)===raw){
        // A native note can coexist with an explicit MIDI 1.0 packet in
        // the same clip. Retain both, never lower its original precision.
        conflict=true;continue;
      }
      if(!notes.has(n))notes.set(n,{});
      const values=notes.get(n);
      if(p.midi2&&t.midiGroup!=null&&raw==null){
        // Preserve a prefixed MIDI 1.0 UMP pair on native clip re-save.
        values.on1=n.midi2?.velocity==null;
        values.off1=n.midi2?.release==null;
        continue;
      }
      omit.add(e);
      const msb=off?n.release||0:Math.round(n.velocity);
      // A 9n kk 00 shortcut ignores the pending low byte (CA-031).
      const shortcut=off&&n.zeroOn&&!msb;
      const value=shortcut?0:X.up((msb<<7)|e.value,14,16);
      if(!shortcut)converted=true;
      if(values[field]!=null&&values[field]!==value)repeated=true;
      values[field]=value;
    }
    if(loose)warnings.add(text('未匹配按键的 CC88 保留为 MIDI 1.0 UMP。',
      'Unmatched CC88 messages stay in MIDI 1.0 UMP.'));
    if(conflict)warnings.add(text('已有原生 16 位力度，保留它及原 MIDI 1.0 CC88 消息。',
      'Existing 16-bit velocities and their original MIDI 1.0 CC88 messages are retained.'));
    if(repeated)warnings.add(text('同一按键边界有多个 CC88，采用最后一个低位值。',
      'Repeated CC88 values on one key edge use the final low byte.'));
    return {notes,omit,converted};
  }
  function channel(id,events,send,warnings,omit){
    const controls=events.slice().sort(E.compare),ch=id%16;
    const literal=needsParameterStream(controls);
    if(literal)warnings.add(text(
      '跨事件选择或增减量依赖原顺序，相关 RPN/NRPN 保留为 MIDI 1.0 UMP。',
      'RPN/NRPN sequences with dependent selectors or steps stay in MIDI 1.0 UMP order.'));
    for(let i=0;i<controls.length;i++){
      const e=controls[i],{beat,number:k}=e;
      if(omit?.has(e))continue;
      const at=d=>controls[i+d]?.beat===beat?controls[i+d]:null;
      const cc=(d,num)=>at(d)?.type==='cc' && at(d).number===num;
      const order=orderFor(e.midiOrder,beat,-20);
      if(e.type==='cc'){
        if(k===0&&cc(1,32)&&at(2)?.type==='program'){
          send(beat,orderFor(at(2).midiOrder,beat,order),voice(id,12,0,1,(at(2).value<<24)|(e.value<<8)|at(1).value));
          i+=2;continue;
        }
        if(k===88&&e.midi2==null||literal&&parameterByte(e)){
          send(beat,order,midi1(id,E.bytes(e,ch)));
          continue;
        }
        if((k===101||k===99)&&cc(1,k-1)&&cc(2,6)){
          const wide=cc(3,38),v=(at(2).value<<7)|(wide?at(3).value:0);
          send(beat,orderFor(at(2).midiOrder,beat,order),voice(id,k===101?2:3,e.value,at(1).value,X.up(v,14)));
          i+=wide?3:2;
          if(cc(1,101)&&at(1).value===127&&cc(2,100)&&at(2).value===127)i+=2;
          continue;
        }
        if([0,32,6,38,98,99,100,101].includes(k)){
          send(beat,order,midi1(id,E.bytes(e,ch)));
          warnings.add(text('未配对的 Bank 或 RPN 控制器保留为 MIDI 1.0 UMP。','Unpaired Bank/RPN controls are kept as MIDI 1.0 UMP.'));
          continue;
        }
      }
      const status=({cc:11,bend:14,poly:10,pressure:13,program:12})[e.type];
      send(beat,order,voice(id,status,k||0,0,status===12?e.value<<24:X.control(e)));
    }
  }
  // An incoming key-specific packet can be heard by several sounding
  // notes. Only reunite copies of the same anchored source packet. Two
  // equal words at the same tick but with different wire orders both count.
  function notePackets(id,n,timing,send,reset,damper,originals,modes,values){
    const {ppq,tick,physical}=timing;
    const attr=n.midi2||{},key=n.midiNote,beat=n.startTime,up=E.keyUp(n);
    const same=n.zeroTick!=null&&Math.abs(up-beat-n.zeroTick)<1e-8;
    // Preserve an actual SMPTE key-up until the output grid is chosen.
    // A very short key can land on its attack tick. Keep the ordered pair
    // there instead of delaying its release past another controller.
    const end=same?beat:physical?up:Math.max(up,(tick(beat)+1)/ppq);
    // Mirror SMF's unmarked damper/keyup rule. An imported key release
    // with an explicit position always keeps that relative order.
    const on=orderFor(n.onOrder,beat,1e11);
    const fallback=same||physical&&tick(beat)===tick(end)?on+1:damper.has(tick(end))?1e11-8:-40;
    const off=orderFor(n.offOrder,end,fallback);
    const points=n.expression?.points||[];
    let first=on;
    for(const x of points)if(!x.at&&x.chased==null)first=Math.min(first,orderFor(x.midiOrder,beat,on));
    if(reset)send(beat,first-4,voice(id,15,key,3,0));
    for(const x of points){
      const at=X.time(n,x),status=({cc:0,assign:1,bend:6,pressure:10,manage:15})[x.type];
      const early=tick(at)===tick(beat);
      const late=tick(at)===tick(end);
      const chase=x.at===0&&x.chased!=null;
      const source=chase?0:orderFor(x.midiOrder,at);
      const order=source||(status===15&&!x.at?first-4:chase?first-3:early?on-2:late?off-1:-10);
      const value=X.isPitch(x)?X.absolutePitch(n,x.value,25):x.value;
      const words=voice(id,status,key,status===15?value:x.number||0,status===15?0:value);
      if(source){
        const tag=source+'/'+tick(at)+'/'+words[0]+'/'+words[1];
        const other=originals.get(tag);
        if(other&&other!==n)continue;
        originals.set(tag,n);
      }
      send(at,order,words,false,chase);
    }
    const pitch=attr.attributeType===3?X.absolutePitch(n,attr.attribute||0,9):attr.attribute||0;
    send(beat,on,values?.on1?midi1(id,[144|(id&15),key,Math.round(n.velocity)]):
      voice(id,9,key,attr.attributeType||0,(values?.velocity??X.velocity(n))*65536+pitch));
    if(!modes?.covers(id,n,same?beat:up)){
      send(end,off,values?.off1?midi1(id,[(n.zeroOn&&!n.release?144:128)|(id&15),key,n.release||0]):
        voice(id,8,key,attr.releaseType||0,(values?.release??X.velocity(n,true))*65536+(attr.releaseAttribute||0)));
    }
  }
  // Keep a chased starting value only if the actual outgoing stream no
  // longer supplies it. This also covers a deleted/muted source, a new
  // channel or key, a management reset, and retained raw pre-roll packets.
  function resolveChases(packets,chases,ppq){
    if(!chases.size)return packets;
    const states=new Map(),skip=new Set(),slot=w=>w&0x0f0fff00;
    for(const x of chases)states.set(slot(x.words[0]),new Map());
    const ordered=packets.filter(({words:[w],header})=>!header&&w>>>28===4&&states.has(slot(w))&&
      [0,1,6,10,15].includes(w>>>20&15)).sort(packetOrder(ppq));
    for(const x of ordered){
      const [w,v]=x.words,values=states.get(slot(w));
      if((w>>>20&15)===15){if(w&1)values.clear();continue;}
      if(chases.has(x)&&values.get(w)===v)skip.add(x);
      else values.set(w,v);
    }
    return packets.filter(x=>!skip.has(x));
  }
  // M2-104-UM §7.2.3: a Clip has a single 1..65535 DCTPQ and a
  // 20-bit delta. SMF timecode has no intrinsic PPQ. Try to represent
  // the actual output packets (including tempo changes and end rests)
  // exactly, without touching the project's editable grid.
  function clipGrid(p,packets,end,{ppq,tick},warnings){
    // Tolerate only the same tiny beat error as the edit anchors.
    // It is far below one SMPTE subtick even at 3.58 BPM, 30 x 255.
    const fits=(b,q)=>Math.abs(b-Math.round(b*q)/q)<1e-8;
    let span=0,original=true,step=1;
    function include(beat){
      span=Math.max(span,beat);
      if(original&&!fits(beat,ppq))original=false;
      if(!step||fits(beat,step))return;
      // Find a common denominator. Each successful search at least
      // doubles the previous step, so the total search is bounded.
      let next=step*2;
      while(next<=65535&&!fits(beat,next))next+=step;
      step=next<=65535?next:0;
    }
    include(end);
    for(const m of packets)if(!m.header)include(m.beat);
    if(original)return ppq;
    // Every additional 0xfffff ticks in a gap costs one 8-byte NOP.
    // Bound all such padding on an enlarged grid to 8 KiB, even for
    // a sparse concert-length or very long silent clip.
    const limit=p.midi2?ppq:Math.max(ppq,Math.min(65535,Math.floor(1024*0xfffff/Math.max(1,span))));
    const exact=step&&step*Math.ceil(ppq/step);
    if(exact&&exact<=limit&&fits(end,exact)&&packets.every(m=>m.header||fits(m.beat,exact)))return exact;
    // A multiple retains every manually edited point on the old grid.
    const target=Math.floor(limit/ppq)*ppq;
    for(const m of packets)if(!m.header)m.smpteTick=tick(m.beat);
    warnings.add(text('SMPTE 时间已按 '+target+' PPQ 取整。合到同一刻的消息仍按原顺序写入。',
      'SMPTE times are rounded to '+target+' PPQ. Messages sharing a tick keep their source order.'));
    return target;
  }
  function prepare(p){
    const base=p.midi2?.ppq>32767&&p.ppq===32767?p.midi2.ppq:p.ppq||480;
    const physical=!!(p.smf?.division&0x8000);
    const tick=physical?(typeof module!=='undefined'?require('./smf-extra'):SmfExtra).ticks(p,E.clock(p)).at:
      beat=>Math.round(beat*base);
    const timing={ppq:base,tick,physical};
    const packets=[],warnings=new Set(X.describe(p,'clip').warnings);
    const chases=new Set();
    const send=(beat,order,words,header=false,chase=false)=>{
      const packet={beat,order,words,header};
      packets.push(packet);
      if(chase)chases.add(packet);
    };
    for(const head of [true,false]){
      send(0,-90,tempo(p.bpm),head);
      send(0,-89,meter(p),head);
    }
    for(const x of p.tempos||[])send(x.beat,orderFor(x.midiOrder,x.beat,-90),tempo(x.bpm));
    for(const x of p.meters||[])send(x.beat,orderFor(x.midiOrder,x.beat,-89),meter(x));
    for(const pkt of p.midi2?.extra||[])packets.push({...pkt,order:pkt.order*10});
    const fine=velocities(p,warnings);
    const tracks=p.tracks.filter(t=>t.notes.some(n=>!n.muted&&n.velocity>0)||t.events?.length||t.umpControls?.length);
    const grouped=new Map(),routing=routes(tracks);
    if(tracks.some(t=>t.midiPort))warnings.add(text('文件端口已映射到独立 UMP 组，设备名称保留在工程中。','File ports are mapped to separate UMP groups. Device names stay in the project.'));
    let end=p.midiEnd||0;
    const active=new Set(tracks.filter(t=>t.mpe&&t.channel!==t.mpe.manager).map(t=>E.bus(t)*16+t.mpe.manager));
    for(const t of tracks){
      const id=routing.get(t);
      if(t.mpe&&t.channel===t.mpe.manager&&!t.notes.length&&active.has(X.key(t))){
        channel(id,t.events.filter(e=>e.type==='cc'&&e.number===88),send,warnings,fine?.omit);
        continue;
      }
      if(!grouped.has(id))grouped.set(id,[]);
      grouped.get(id).push(t);
      end=Math.max(end,t.midiEnd||0);
    }
    for(const [id,list] of grouped){
      const member=list.find(t=>t.mpe&&t.channel!==t.mpe.manager);
      const master=member?tracks.filter(t=>t.mpe&&t.channel===member.mpe.manager&&E.bus(t)===E.bus(member)):[];
      // Shared MPE controls are continuous. A manager's one-shot
      // velocity byte cannot apply to one or more member channels.
      const events=master.flatMap(t=>t.events.filter(e=>e.type!=='cc'||e.number!==88))
        .concat(list.flatMap(t=>t.events||[])).sort(E.compare);
      const parameters=master.concat(list).flatMap(t=>t.umpControls||[]).sort(E.compare);
      const notes=list.flatMap(t=>t.notes).filter(n=>!n.muted&&n.velocity>0).sort((a,b)=>a.startTime-b.startTime||
        orderFor(a.onOrder,a.startTime,1e11)-orderFor(b.onOrder,b.startTime,1e11));
      const damper=new Set(events.filter(e=>e.type==='cc'&&(e.number===64||e.number===66)&&e.value>=64).map(e=>tick(e.beat)));
      check(new Set(list.map(t=>t.patch)).size===1||events.some(e=>e.type==='program'),text(
        '同一组同一通道的音色冲突，请修改通道。','Conflicting patches. Change group or channel.'));
      if(!events.some(e=>e.type==='program'&&!e.beat)&&(!p.midi2||list[0].patch!==(id%16===9?'128:0':'0:0'))){
        send(0,-60,initialPC(id,list[0].patch));
      }
      channel(id,events,send,warnings,fine?.omit);
      const ranges=[],last=new Map(),originals=new Map(),modes=E.modeIndex?.();
      if(modes)for(const e of events)modes.add(id,e);
      for(const c of parameters){
        const order=orderFor(c.midiOrder,c.beat,-18),words=voice(id,c.status,c.bank,c.index,c.value);
        send(c.beat,order,words);
        if(isRange(c))ranges.push({at:tick(c.beat),order,words});
      }
      ranges.sort((a,b)=>a.at-b.at||a.order-b.order);
      let ri=0,range=null,occupied=0,living=null;
      for(const n of notes){
        const previous=last.get(n.midiNote);
        const points=n.expression?.points||[],authored=!n.onOrder||!E.orderAt(n.onOrder,n.startTime);
        const reset=(points.length||previous?.expression) && !points.some(x=>x.type==='manage'&&!x.at) && (authored||points.some(x=>!x.midiOrder));
        // A released tail without further points can be detached safely.
        // A still-held key or a continuing old curve cannot be reassigned.
        const lastPoint=previous?.expression?.points.at(-1);
        const detaching=reset||points.some(x=>x.type==='manage'&&!x.at&&(x.value&2)&&!x.midiOrder);
        if(previous&&detaching&&(E.keyUp(previous)>n.startTime+1e-8||
          lastPoint&&X.time(previous,lastPoint)>n.startTime+1e-8)){
          throw Error(text('同一通道的同音高逐音曲线重叠，请分开通道。','Overlapping expression on the same key requires separate channels.'));
        }
        last.set(n.midiNote,n);
        const at=tick(n.startTime),on=orderFor(n.onOrder,n.startTime,1e11);
        let same=null;
        while(ri<ranges.length && (ranges[ri].at<at||ranges[ri].at===at&&ranges[ri].order<on)){
          const message=ranges[ri++];
          range=message.words[1];
          if(message.at===at)same=message;
        }
        if(points.some(x=>x.type==='bend')){
          const next=Math.min(X.MAX,Math.round(n.expression.range*2**25));
          check(n.startTime>=occupied||living===next,text(
            '同时发声的逐音弯音需使用相同范围或独立通道。','Simultaneous bends require one range per channel.'));
          if(range!==next && (range!=null||authored||points.some(x=>!x.midiOrder)||next!==48*2**25)){
            // Sensitivity applies to the whole channel, not an individual key.
            // Update the output packet only. A redundant early override
            // would be immediately cancelled by the imported RPN 7.
            if(same)same.words[1]=next;
            else send(n.startTime,-28,voice(id,2,0,7,next));
            range=next;
          }
          occupied=Math.max(occupied,n.endTime);living=next;
        }
        notePackets(id,n,timing,send,reset,damper,originals,modes,fine?.notes.get(n));
      }
    }
    const ppq=physical?clipGrid(p,packets,end,timing,warnings):base;
    return {ppq,packets:resolveChases(packets,chases,ppq),end,lead:p.midi2?.lead||0,warnings:[...warnings],routes:routing,...(fine?.converted?{converted88:true}:{})};
  }
  function write(p){return pack(prepare(p));}
  return {read,write,pack,unpack,prepare,routes,voice};
})();
if(typeof module!=='undefined')module.exports=Midi2;
