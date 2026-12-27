'use strict';

// Beat positions are quarter notes, including in an eighth-note meter.
const MidiEvents=(()=>{
  function upper(list,beat,key='beat'){
    let a=0,b=list.length;
    while(a<b){
      const i=(a+b)>>>1;
      if(list[i][key]<=beat)a=i+1;else b=i;
    }
    return a;
  }
  const last=(list,beat,key)=>list[Math.max(0,upper(list,beat,key)-1)];
  const empty=Object.freeze([]);
  // Only non-trivial SMF ties carry [original beat, sequence]. Ignore
  // stale positions after an edit, including a copy moved to another beat.
  const orderAt=(stamp,beat)=>stamp && Math.abs(stamp[0]-beat)<1e-8?stamp[1]:0;
  const compare=(a,b)=>a.beat-b.beat||orderAt(a.midiOrder,a.beat)-orderAt(b.midiOrder,b.beat);
  function parseOrder(stamp,number){
    if(!Array.isArray(stamp) || stamp.length!==2)throw Error('MIDI 同刻顺序有误');
    return [number(stamp[0],0,1e7,'MIDI 同刻位置'),number(stamp[1],1,0xffffffff,'MIDI 同刻顺序',true)];
  }
  function through(list,beat,stamp){
    const rank=orderAt(stamp,beat);
    if(!rank)return upper(list,beat);
    let a=0,b=list.length;
    while(a<b){
      const i=(a+b)>>>1,e=list[i];
      if(e.beat<beat || e.beat===beat && orderAt(e.midiOrder,beat)<=rank)a=i+1;else b=i;
    }
    return a;
  }
  // SMF FF 59 02 sf mi. The count of fifths is a *signed* byte.
  const signatures=[
    'Cb Gb Db Ab Eb Bb F C G D A E B F# C#'.split(' '),
    'Abm Ebm Bbm Fm Cm Gm Dm Am Em Bm F#m C#m G#m D#m A#m'.split(' ')
  ];
  const keyName=k=>k.endsWith('m')?k.slice(0,-1)+' 小调':k+' 大调';
  function signature(meta){
    if(meta.type!==89 || !(meta.data?.length>=2))return;
    const [sf,mi]=meta.data;
    return signatures[mi]?.[(sf>127?sf-256:sf)+7];
  }
  function keyBytes(key){
    const minor=Number(key.endsWith('m')),row=signatures[minor];
    let index=row.indexOf(key);
    // Older JSON could contain e.g. Db minor (eight flats).
    // Use a representable enharmonic spelling in the exported MIDI only.
    if(index<0){
      const pitch=k=>('C D EF G A B'.indexOf(k[0])+12+(k[1]==='#'?1:k[1]==='b'?-1:0))%12;
      index=row.findIndex(k=>pitch(k)===pitch(key));
    }
    return [(index-7)&255,minor];
  }
  function setKey(p,key,beat=0,old=null){
    const data=keyBytes(key);
    if(beat===0)p.key=key;
    // Keep explicit C-major and all unknown metadata on round-trip.
    // Changing a point never rewrites later signatures or pitches.
    if(beat || p.meta){
      let replaced=false,previous;
      const meta=(p.meta||[]).filter(e=>{
        if(e.beat===beat && signature(e)){replaced=true;previous=e;return false;}
        return e!==old;
      });
      const suffix=(old?.type===89?old:previous)?.data.slice(2);
      if(suffix?.length)data.push(...suffix);
      if(beat || replaced||old?.type===89)meta.push({beat,type:89,data});
      p.meta=meta.sort(compare);
    }
  }
  // Intervals must be sorted by start. A small tree of block maxima skips
  // whole ranges, even if one sustained note spans the entire project.
  function intervals(items,start='startTime',end='endTime'){
    const block=32;
    let base=1;
    while(base*block<items.length)base*=2;
    const ends=new Float64Array(base*2);
    for(let i=0;i<items.length;i++){
      const index=base+Math.floor(i/block);
      ends[index]=Math.max(ends[index],items[i][end]);
    }
    for(let i=base-1;i;i--)ends[i]=Math.max(ends[i*2],ends[i*2+1]);
    function first(beat){
      let a=0,b=items.length;
      while(a<b){
        const mid=(a+b)>>>1;
        if(items[mid][start]<beat)a=mid+1;else b=mid;
      }
      return a;
    }
    function between(from,to){
      const result=[];
      function scan(node,lo,hi){
        if(lo>=items.length || ends[node]<from || items[lo][start]>to)return;
        if(node>=base){
          for(let i=lo;i<hi && i<items.length && items[i][start]<=to;i++){
            if(items[i][end]>=from)result.push(items[i]);
          }
          return;
        }
        const mid=(lo+hi)>>>1;
        scan(node*2,lo,mid);scan(node*2+1,mid,hi);
      }
      scan(1,0,block*base);
      return result;
    }
    return {items,first,between};
  }
  // FF 58 also carries clocks per metronome tick and notated 32nds per
  // quarter. Keep uncommon values on the meter that owns them.
  const defaultClocks=m=>Math.max(1,Math.round(96/(m.denominator||4)));
  const timingBytes=m=>[m.clickClocks??defaultClocks(m),m.notated32??8];
  function meterOptions(m,number){
    const extra={};
    if(m.clickClocks!=null && m.clickClocks!==defaultClocks(m))extra.clickClocks=number(m.clickClocks,0,255,'节拍器时钟',true);
    if(m.notated32!=null && m.notated32!==8)extra.notated32=number(m.notated32,0,255,'记谱单位',true);
    return extra;
  }
  function clock(p){
    const tempos=[{beat:0,bpm:p.bpm,sec:0}],meters=[];
    const keys=[{beat:0,key:p.key||'C'}];
    for(const event of p.meta||[]){
      const key=signature(event);
      if(key && event.beat>0)keys.push({beat:event.beat,key,event});
    }
    keys.sort(compare);
    for(const t of p.tempos||[]){
      const prev=tempos.at(-1);
      tempos.push({...t,sec:prev.sec+(t.beat-prev.beat)*60/prev.bpm});
    }
    for(const m of [{beat:0,beatsPerMeasure:p.beatsPerMeasure,denominator:p.denominator,clickClocks:p.clickClocks},...p.meters||[]]){
      const prev=meters.at(-1),unit=4/m.denominator;
      const first=prev?prev.first+Math.ceil((m.beat-prev.beat)/prev.bar-1e-8):1;
      if(prev)prev.until=m.beat;
      meters.push({...m,unit,first,click:m.clickClocks?m.clickClocks/24:unit,bar:(m.beatsPerMeasure||4)*unit,until:Infinity});
    }
    const tempo=b=>last(tempos,b),meter=b=>last(meters,b);
    function seconds(beat){const t=tempo(beat);return t.sec+(beat-t.beat)*60/t.bpm;}
    function beat(sec){const t=last(tempos,sec,'sec');return t.beat+(sec-t.sec)*t.bpm/60;}
    function locate(b){
      const m=meter(b),index=Math.floor((b-m.beat)/m.bar+1e-9);
      const start=m.beat+index*m.bar,inner=Math.floor((b-start)/m.unit+1e-9);
      return {bar:m.first+index,part:inner+1,start,tick:Math.round((b-start-inner*m.unit)*(p.ppq||480))};
    }
    function ceil(b,byBar=false){
      const m=meter(b),d=byBar?m.bar:m.unit;
      return Math.min(m.until,m.beat+Math.ceil((b-m.beat)/d-1e-8)*d);
    }
    function clickAt(b){
      const m=meter(b),start=locate(b).start;
      return Math.min(m.until,start+m.bar,start+Math.ceil((b-start)/m.click-1e-8)*m.click);
    }
    return {tempos,meters,keys,tempo,meter,clickAt,signature:b=>last(keys,b),seconds,beat,locate,ceil};
  }
  function normalize(obj,number,initial=false){
    const list=(values,fn)=>{
      if(!Array.isArray(values??[]))throw Error('事件列表格式错误');
      return (values||[]).map(e=>({beat:number(e.beat,0,1e7,'事件位置'),...fn(e)})).sort(compare);
    };
    if(initial){
      const retain=(entry,field)=>entry[field]!=null||entry[field+'At']!=null?
        (typeof module!=='undefined'?require('./smf-extra'):SmfExtra).retained(entry,field):{};
      const timingOrder=e=>e.midiOrder==null?{}:{midiOrder:parseOrder(e.midiOrder,number)};
      const unique=entries=>[...new Map(entries.filter(e=>e.beat>0).map(e=>[e.beat,e])).values()];
      return {
        ...meterOptions(obj,number),...retain(obj,'midiMeterTail'),...retain(obj,'midiTempoTail'),
        ppq:number(obj.ppq??480,1,32767,'PPQ',true),
        tempos:unique(list(obj.tempos,e=>({bpm:number(e.bpm,3.58,6000,'变速'),...timingOrder(e),...retain(e,'midiTempoTail')}))),
        meters:unique(list(obj.meters,e=>{
          if(![1,2,4,8,16,32,64,128].includes(e.denominator))throw Error('变拍分母错误');
          return {beatsPerMeasure:number(e.beatsPerMeasure,1,255,'变拍',true),denominator:e.denominator,...meterOptions(e,number),...timingOrder(e),...retain(e,'midiMeterTail')};
        })),
        markers:list(obj.markers,e=>({text:String(e.text??'').slice(0,256),type:e.type===7?7:6,
          ...(e.midiPrefix!=null?(typeof module!=='undefined'?require('./smf-ports'):SmfPorts).association(e,number):{}),
          ...(e.midiText!=null||e.midiTextAt!=null?(typeof module!=='undefined'?require('./smf-extra'):SmfExtra).textFields(e):{})}))
      };
    }
    return {
      channel:obj.channel==null?null:number(obj.channel,0,15,'MIDI 通道',true),
      events:list(obj.events,e=>{
        const type=e.type;
        if(!['cc','pressure','poly','bend','program'].includes(type))throw Error('未知 MIDI 事件');
        const value=type==='bend'?number(e.value,-8192,8191,'弯音',true):number(e.value,0,127,'事件数值',true);
        const extra=type==='cc'||type==='poly'?{number:number(e.number,0,127,'事件编号',true)}:{};
        if(e.midi2!=null)extra.midi2=number(e.midi2,0,0xffffffff,'MIDI 2.0 · Controller',true);
        if(e.midiOrder!=null)extra.midiOrder=parseOrder(e.midiOrder,number);
        return {type,value,...extra};
      })
    };
  }
  // MIDI 1.0 Channel Mode. Omni and Mono/Poly changes also lift all
  // keys. Only CC120 silences the envelopes through active pedals.
  const isAllNotesOff=k=>Number.isInteger(k)&&k>=123&&k<=127;
  const isModeRelease=k=>k===120||isAllNotesOff(k);
  // GM Level 1 Developer Guidelines, second revision, p. 5. Keep
  // both bytes of channel volume/pan as well as the sound and effect
  // settings. Saved mode values are never chased as device commands.
  const survivesReset=k=>k===0||k===32||k===7||k===39||k===10||k===42||
    (k>=70&&k<=79)||(k>=91&&k<=95)||k===120||(k>=122&&k<=127);
  // Index only transmitted controls, after routing and track selection.
  // A mode already lifting a key must not be followed by its obsolete
  // scheduled Note Off: that packet could truncate a later reattack.
  // Removing the command restores the release from the unedited note.
  function modeIndex(){
    const scopes=new Map();
    function add(scope,e){
      if(e.type!=='cc'||!isModeRelease(e.number))return;
      let row=scopes.get(scope);
      if(!row)scopes.set(scope,row={list:[],sort:false});
      if(row.list.length&&compare(row.list.at(-1),e)>0)row.sort=true;
      row.list.push(e);
    }
    function covers(scope,n,up){
      const row=scopes.get(scope);
      if(!row)return false;
      if(row.sort){row.list.sort(compare);row.sort=false;}
      const mode=row.list[through(row.list,n.startTime,n.onOrder)];
      if(!mode)return false;
      if(Math.abs(mode.beat-up)>1e-8)return mode.beat<up;
      // Preserve a real Note Off that preceded a simultaneous command.
      return isModeRelease(n.offMode)||orderAt(mode.midiOrder,mode.beat)<orderAt(n.offOrder,up);
    }
    return {add,covers};
  }
  const ccNames={0:'Bank MSB',1:'调制',5:'滑音时间',6:'数据 MSB',7:'音量',10:'声像',11:'表情',32:'Bank LSB',
    38:'数据 LSB',64:'延音',65:'滑音',66:'选择延音',67:'柔音',71:'共振',72:'释放',73:'起音',74:'亮度',
    37:'滑音时间低位',84:'滑音起点',88:'力度低位',91:'混响',93:'合唱',96:'数据增一',97:'数据减一',98:'NRPN LSB',99:'NRPN MSB',100:'RPN LSB',101:'RPN MSB',120:'全部静音',121:'复位控制器',122:'本机控制',123:'全部抬键',
    124:'全通道模式关',125:'全通道模式开',126:'单音模式',127:'复音模式'};
  const label=e=>e.type==='cc'?'CC '+e.number+(ccNames[e.number]?' '+ccNames[e.number]:''):e.type==='poly'?'复音触后 '+e.number:
    ({bend:'弯音',pressure:'通道触后',program:'音色切换',tempo:'速度',meter:'拍号',velocity:'力度'})[e.type];
  function fromBytes(status,a,b){
    switch(status>>4){
      case 10:return {type:'poly',number:a,value:b};
      case 11:return {type:'cc',number:a,value:b};
      case 12:return {type:'program',value:a};
      case 13:return {type:'pressure',value:a};
      case 14:return {type:'bend',value:(a|(b<<7))-8192};
    }
  }
  function bytes(e,ch){
    switch(e.type){
      case 'poly':return [160|ch,e.number,e.value];
      case 'cc':return [176|ch,e.number,e.value];
      case 'program':return [192|ch,e.value];
      case 'pressure':return [208|ch,e.value];
      case 'bend':return [224|ch,(e.value+8192)&127,(e.value+8192)>>7];
    }
  }
  function state(chase=false){
    const st={cc:{},poly:{},pressure:0,bend:0,range:2,coarse:0,fine:0,bank:0,program:null};
    // Only an explicit locate needs this history. Keep the ordinary voice,
    // recording and 32-event checkpoint states as light as before.
    if(chase===true)st.absolute={rpn:0,nrpn:new Map()};
    return st;
  }
  function remember(st,k,v){
    const log=st.absolute;
    if(k===121){log.nrpn.clear();return;}
    if(k!==6 && k!==38 && k!==96 && k!==97)return;
    if(st.selector==='rpn'){
      // A sender can establish a new absolute value even when it is neutral.
      // No zone configuration or unrelated registered commands on locate.
      const id=st.cc[100];
      if(st.cc[101]===0 && id<=2 && k===6)log.rpn|=1<<id;
      return;
    }
    if(st.selector!=='nrpn'||st.cc[99]==null||st.cc[98]==null)return;
    const id=(st.cc[99]<<7)+st.cc[98];
    if(id===16383)return;
    // A vendor's relative step or a lone low byte has no known absolute
    // value. Only a subsequent Data Entry MSB makes a safe chase possible.
    const old=log.nrpn.get(id);
    log.nrpn.delete(id);
    if(k===6)log.nrpn.set(id,[v]);
    if(k===38 && old)log.nrpn.set(id,[old[0],v]);
  }
  // A new MSB replaces both halves of a continuous control. Bank Select
  // addresses a program by two independent bank fields. CC6/38 address the
  // selected parameter, so also apply the rule to its own stored value.
  const highByte=k=>k>0&&k<32;
  function tune(st,k,v){
    if(st.selector!=='rpn'||st.cc[101]!==0)return;
    const id=st.cc[100],step=k===96?1:k===97?-1:0;
    // The increment/decrement data byte is a dummy. Work in integral
    // parameter units so a long sweep crosses boundaries without drift.
    if(id===0){
      const n=Math.round(st.range*100);
      const cents=step?n+step:k===6?v*100:n-n%100+Math.min(99,v);
      st.range=Math.max(0,Math.min(12799,cents))/100;
      st.hasRange=true;
    }else if(id===1){
      const n=Math.round(st.fine*8192/100)+8192;
      const fine=step?n+step:k===6?v<<7:(n&16256)+v;
      st.fine=(Math.max(0,Math.min(16383,fine))-8192)*100/8192;
    }else if(id===2 && k!==38){
      st.coarse=step?Math.max(-64,Math.min(63,st.coarse+step)):v-64;
    }
  }
  // M2-104-UM D.3.3: a native MIDI 2.0 CC96/97 is an independent
  // controller. It is not the MIDI 1.0 relative Data Entry operation.
  const nativeStep=e=>e?.type==='cc'&&e.midi2!=null&&(e.number===96||e.number===97);
  // A manager's RPN 0 and wheel are independent of every member's.
  // Only the compiled playback view carries these snapshots. Keep source
  // events and their channel identity intact for editing and MIDI output.
  const wheel=Symbol('MPE pitch');
  function zonePitch(events,manager){
    const global=state(),local=state();
    local.range=48;
    return events.map(e=>{
      if(e.type!=='bend' && !(e.type==='cc'&&[6,38,96,97,98,99,100,101,121].includes(e.number)))return e;
      apply(manager.has(e)?global:local,e);
      const zoneCents=global.bend*global.range*100/(global.bend>0?8191:8192);
      return {...e,[wheel]:{zoneCents,bend:local.bend,range:local.range}};
    });
  }
  function apply(st,e){
    const {type,number:k,value:v}=e;
    if(type==='cc'){
      if(nativeStep(e)){st.cc[k]=v;return st;}
      if(st.absolute)remember(st,k,v);
      if(k===121){
        const kept={};
        for(const n in st.cc)if(survivesReset(+n))kept[n]=st.cc[n];
        st.cc=kept;st.bend=st.pressure=0;st.poly={};delete st.selector;
        return e[wheel]?Object.assign(st,e[wheel]):st;
      }
      if(highByte(k) && st.cc[k+32]!=null)delete st.cc[k+32];
      st.cc[k]=v;
      // RPN and NRPN each retain their own MSB/LSB registers. Either
      // address byte reselects its family, never the other family's data.
      if(k===98||k===99)st.selector='nrpn';
      if(k===100||k===101)st.selector='rpn';
      if(k===6||k===38||k===96||k===97)tune(st,k,v);
    }else if(type==='poly')st.poly[k]=v;
    else if(type==='program'){
      st.program=v;st.bank=(st.cc[0]||0)*128+(st.cc[32]||0);
    }else st[type]=v;
    return e[wheel]?Object.assign(st,e[wheel]):st;
  }
  // Restore an inactive address too, since the next selection can be just
  // one byte. When no address is selected explicitly leave Data Entry null.
  function restoreSelection(st,rpn,nrpn){
    const data=[],active=st.selector==='nrpn'?99:101;
    const address=hi=>[[hi,st.cc[hi]??127],[hi-1,st.cc[hi-1]??127]];
    const inactive=active===99?101:99,hi=st.cc[inactive],lo=st.cc[inactive-1];
    const replaced=inactive===101?rpn:nrpn,prior=(hi??127)<<7|(lo??127);
    // If the inactive address was incomplete, restore the known half too:
    // a single later CC can be the missing half. Null any overwritten half.
    if(replaced!==false && prior!==replaced && (prior!==16383||replaced!=null))data.push(...address(inactive));
    data.push(...address(active));
    return data;
  }
  const parameter=(id,msb,lsb)=>[[101,0],[100,id],[6,msb],...(lsb==null?[]:[[38,lsb]])];
  function scopedParameter(st,hi,a,b,msb,lsb){
    // Only the selected family is overwritten by this temporary operation.
    const rpn=hi===101?a<<7|b:false;
    const nrpn=hi===99?a<<7|b:false;
    return [[hi,a],[hi-1,b],[6,msb],[38,lsb],...restoreSelection(st,rpn,nrpn)];
  }
  function rangeEvents(beat,value,st=state()){
    const cents=Math.max(0,Math.min(12799,Math.round(value*100)));
    return scopedParameter(st,101,0,0,Math.floor(cents/100),cents%100)
      .map(([number,value])=>({type:'cc',beat,number,value}));
  }
  function resumeParameters(st,{absoluteOnly=false,packets}={}){
    const data=[],rpn=st.absolute?.rpn||0;
    let lastRPN,lastNRPN;
    if(!packets && st.absolute)for(const [id,[msb,lsb]] of st.absolute.nrpn){
      data.push([99,id>>7],[98,id&127],[6,msb]);
      if(lsb!=null)data.push([38,lsb]);
      lastNRPN=id;
    }
    if(!absoluteOnly && st.range!==2 || (rpn&1)){
      const amount=Math.round(st.range*100);
      data.push(...parameter(0,Math.floor(amount/100),amount%100));
      lastRPN=0;
    }
    if(!absoluteOnly && st.fine || (rpn&2)){
      const amount=Math.round(st.fine*8192/100+8192);
      data.push(...parameter(1,amount>>7,amount&127));
      lastRPN=1;
    }
    if(!absoluteOnly && st.coarse || (rpn&4)){
      data.push(...parameter(2,st.coarse+64));
      lastRPN=2;
    }
    // A new standalone excerpt can include unknown parameter packets
    // which have a complete base. Physical seeks must never use this path.
    if(packets && !absoluteOnly)for(const packet of packets){
      const [[hi,a],[,b]]=packet;
      if(hi===101)lastRPN=a<<7|b;else lastNRPN=a<<7|b;
      for(const pair of packet)data.push(pair);
    }
    if(data.length || st.selector)data.push(...restoreSelection(st,lastRPN,lastNRPN));
    return data;
  }
  function clone(st){
    const copy={...st,cc:{...st.cc},poly:{...st.poly}};
    if(st.absolute)copy.absolute={...st.absolute,nrpn:new Map(st.absolute.nrpn)};
    return copy;
  }
  function lane(events){
    // Sparse checkpoints avoid replaying an entire song when seeking or
    // creating a voice, without storing 128 controller values per event.
    const snapshots=[],steps=[[],[]],cuts=[],releases=[],st=state();
    let lastControl=-Infinity,pitchMotion=false;
    for(let i=0;i<events.length;i++){
      const e=events[i];
      if(i%32===0)snapshots.push(clone(st));
      apply(st,e);
      if(e.type!=='program')lastControl=e.beat;
      // Merely configuring bend sensitivity (or resetting the wheel)
      // does not invalidate the natural end of a fixed-rate one-shot.
      if(!pitchMotion&&(st.bend||st.coarse||st.fine||st.pressure||st.cc[1]||st.cc[33]||
        e.type==='poly'&&e.value||st.zoneCents))pitchMotion=true;
      if(e.type!=='cc')continue;
      if(e.number===120)cuts.push(e);
      if(isAllNotesOff(e.number))releases.push(e);
      for(const [j,k] of [64,66].entries()){
        if(e.number!==k && e.number!==121)continue;
        const intervals=steps[j],open=intervals.at(-1)?.end===Infinity;
        if(!open && st.cc[k]>=64)intervals.push({beat:e.beat,midiOrder:e.midiOrder,end:Infinity});
        if(open && !(st.cc[k]>=64)){
          intervals.at(-1).end=e.beat;
          intervals.at(-1).endOrder=e.midiOrder;
        }
      }
    }
    function read(end){
      if(!end)return state();
      const block=Math.floor((end-1)/32);
      const s=clone(snapshots[block]);
      for(let i=block*32;i<end;i++)apply(s,events[i]);
      return s;
    }
    const at=(b,stamp)=>read(through(events,b,stamp));
    // A note point earlier than the cursor can have been superseded by a
    // channel write. Index only on demand for voices that actually need it.
    let controls;
    function newer(number,beat,stamp,from,onOrder){
      if(!controls){
        controls=new Map();
        for(const e of events){
          if(e.type!=='cc'&&e.type!=='pressure')continue;
          const key=e.type==='pressure'?-1:e.number;
          if(!controls.has(key))controls.set(key,[]);
          controls.get(key).push(e);
        }
      }
      const later=k=>{
        const list=controls.get(k);
        if(!list)return false;
        const last=list[through(list,from,onOrder)-1];
        return !!last&&(last.beat>beat+1e-9||Math.abs(last.beat-beat)<1e-9&&
          orderAt(last.midiOrder,last.beat)>orderAt(stamp,beat));
      };
      return later(number)||!survivesReset(number)&&later(121);
    }
    const next=(list,n)=>list[through(list,n.startTime,n.onOrder)];
    function extend(n,up,end,stamp=n.offOrder){
      // A same-tick release is drawn at least one tick wide. A pedal
      // pressed later in that tick must not catch an already lifted key.
      let release=n.zeroTick!=null&&Math.abs(up-n.startTime-n.zeroTick)<1e-8?n.startTime:up;
      for(let j=1;j>=0;j--){
        const spans=steps[j],interval=spans[through(spans,release,stamp)-1];
        if(!interval || interval.end<release)continue;
        // A CC66 lift after key-up can hand off to CC64 within one tick.
        if(interval.end===release && orderAt(interval.endOrder,release)<=orderAt(stamp,release))continue;
        // Sostenuto captures only keys already down at the instant of CC66.
        if(j && (interval.beat<n.startTime || interval.beat===n.startTime &&
          orderAt(interval.midiOrder,n.startTime)<=(orderAt(n.onOrder,n.startTime)||Infinity)))continue;
        release=Math.min(end,interval.end);
        stamp=interval.endOrder;
      }
      // CC120 silences even a sustained voice. Unlike CC121 it does not
      // lift the pedal, so the next attack can still sustain.
      if(cuts.length)release=Math.min(release,next(cuts,n)?.beat??Infinity);
      return Math.max(up,release);
    }
    // A newly drawn channel-mode message must affect playback without
    // destroying the underlying key length if the user moves it again.
    function soundingEnd(n){
      const off=releases.length?next(releases,n):null;
      const end=off && off.beat<keyUp(n)?extend(n,off.beat,n.endTime,off.midiOrder):n.endTime;
      return cuts.length?Math.min(end,next(cuts,n)?.beat??Infinity):end;
    }
    function expression(from,to,seconds,n,reduce=false,stream=false){
      const perNote=n?.expression || n?.midi2?.attributeType===3;
      if(!events.length&&!perNote)return;
      if(n && Math.abs(from-n.startTime)<1e-8)from=n.startTime;
      const first=through(events,from,n?.onOrder),initial=read(first),changes=[];
      // A seek chases continuous controls at the cursor. An existing voice
      // keeps the bank/program selected at its original attack.
      if(n && from>n.startTime){
        const onset=at(n.startTime,n.onOrder);
        initial.bank=onset.bank;initial.program=onset.program;
      }
      const origin=seconds(from);
      const cut=cuts.length?cuts[through(cuts,from,n?.onOrder)]:null;
      const base=cut?{initial,changes,cut:seconds(cut.beat)-origin}:{initial,changes};
      if(!pitchMotion&&!perNote)base.fixedRate=true;
      // A long channel lane can span thousands of events per held note.
      // Real-time samplers read only their current window. Offline, MPE,
      // MIDI output and small envelopes retain the full ordered array.
      if(stream && !perNote && events[first+64]?.beat<to){
        base.timeline=update=>{
          let cursor=first,st=clone(initial);
          return (now,until)=>{
            // On a late timer tick recover the last channel snapshot, not
            // every parameter target whose audio-clock time already passed.
            if(cursor<events.length && events[cursor].beat<to && seconds(events[cursor].beat)-origin<now){
              let lo=cursor+1,hi=events.length;
              while(lo<hi){
                const mid=(lo+hi)>>>1,e=events[mid];
                if(e.beat<to && seconds(e.beat)-origin<now)lo=mid+1;else hi=mid;
              }
              cursor=lo;st=read(cursor);update(st,now);
            }
            while(cursor<events.length && events[cursor].beat<to){
              const e=events[cursor],offset=seconds(e.beat)-origin;
              if(offset>until)break;
              cursor++;apply(st,e);update(st,offset);
            }
          };
        };
        return base;
      }
      for(let i=first;i<events.length && events[i].beat<to;i++){
        const e=events[i];
        changes.push({event:e,offset:seconds(e.beat)-origin});
      }
      if(!perNote)return base;
      const helper=typeof module!=='undefined'?require('./expression'):MPE;
      return helper.local(base,n,from,to,seconds,reduce,newer);
    }
    // One cursor per released key, shared by its actual SF2 layers. The
    // boundaries here are half open: the held portion owns events before
    // key/pedal-up and the release owns the rest up to the transport edge.
    function release(from,limit,seconds,stream,key){
      if(from>=limit||from>lastControl)return;
      let a=0,b=events.length;
      while(a<b){
        const i=(a+b)>>>1;
        if(events[i].beat<from)a=i+1;else b=i;
      }
      if(!(events[a]?.beat<limit))return;
      const origin=seconds(from),offset=i=>events[i]?.beat<limit?seconds(events[i].beat)-origin:Infinity;
      const first=offset(a);
      function follow(duration,update){
        // A late timer can wake up in the next lap or after a device
        // reset. Never chase an old control at a time outside this pass.
        if(Number.isFinite(limit))duration=Math.min(duration,seconds(limit)-origin);
        if(first>=duration)return;
        let cursor=a,next=first,st;
        function advance(now,until){
          if(now>=duration-1e-9)return false;
          // After a suspended timer chase once from a sparse checkpoint.
          if(next<now){
            let lo=cursor+1,hi=events.length;
            while(lo<hi){
              const mid=(lo+hi)>>>1;
              if(offset(mid)<now)lo=mid+1;else hi=mid;
            }
            cursor=lo;next=offset(cursor);
            st=read(cursor);update(st,now);
          }
          while(next<duration && next<=until){
            const event=events[cursor++],k=event.number;
            // An identical MSB may still discard an LSB. Always apply
            // parameter/data operations and resets in their exact order.
            const repeat=st&&event.type==='cc'&&k<96&&k!==6&&k!==38&&st.cc[k]===event.value&&
              (!highByte(k)||st.cc[k+32]==null);
            if(!st)st=read(cursor);else apply(st,event);
            // New programs select later attacks. Other keys' polyphonic
            // pressure cannot affect this one.
            if(!repeat&&event.type!=='program'&&(event.type!=='poly'||event.number===key))update(st,next,event);
            next=offset(cursor);
          }
          return next<duration;
        }
        if(stream)return advance;
        advance(0,duration);
      }
      return {first,follow,fixedRate:!pitchMotion};
    }
    return {events,at,extend,expression,release,soundingEnd,newer,pedals:steps.some(x=>x.length)};
  }
  // The plotted ramp and the saved MIDI messages have the same samples.
  function ramp(beat,end,a,b,shape='linear',ppq=0){
    // A MIDI lane cannot interpolate between two messages at the same tick.
    // Evaluate the shape at the actual output tick, including reverse draws.
    const first=Math.round(beat*ppq),last=Math.round(end*ppq);
    if(ppq && first===last)return [{beat:last/ppq,value:b}];
    const steps=Math.min(128,ppq?Math.abs(last-first):Infinity,Math.max(1,Math.ceil(Math.abs(end-beat)*16)));
    const result=[];
    for(let i=0;i<=steps;i++){
      const tick=Math.round(first+(last-first)*i/steps);
      const t=ppq?(tick-first)/(last-first):i/steps;
      const amount=shape==='slow'?t*t:shape==='fast'?1-(1-t)**2:shape==='smooth'?t*t*(3-2*t):t;
      const value=Math.round(a+(b-a)*amount);
      if(value!==result.at(-1)?.value || i===steps)
        result.push({beat:ppq?tick/ppq:i===steps?end:beat+(end-beat)*t,value});
    }
    return result;
  }
  // An edit can land one floating-point step either side of an exact
  // PPQ position (e.g. 2/3 + 1 vs 160/96). Canonicalize that result only,
  // never compare two events approximately. Preserve intentional sub-tick
  // timing, recorded order and SMPTE. Bound the error to four machine
  // epsilons at the operand scale, capped at 1e-8 quarter notes.
  function shiftBeat(source,delta,p){
    const beat=source+delta;
    if(!delta||!p?.ppq||p.smf?.division)return beat;
    const exact=Math.round(beat*p.ppq)/p.ppq;
    const error=Math.min(1e-8,4*Number.EPSILON*Math.max(1,Math.abs(beat),Math.abs(source)));
    return Math.abs(beat-exact)<=error?exact:beat;
  }
  function shiftNote(n,from,delta,p){
    const end=shiftBeat(from.endTime,delta,p);
    // A long shift towards zero can expose subtraction error from a
    // distant pedal lift. Translate the physical key-up independently.
    if(from.tail&&p?.ppq&&!p.smf?.division)
      n.tail=delta?Math.max(0,end-shiftBeat(keyUp(from,p),delta,p)):from.tail;
    n.startTime=shiftBeat(from.startTime,delta,p);
    n.endTime=end;
  }
  function keyUp(n,p){
    const up=Math.max(n.startTime+1e-9,n.endTime-(n.tail||0));
    // Subtracting a long pedal tail can round an imported key-up to
    // either side of its event. Recover the exact original PPQ boundary.
    if(orderAt(n.offOrder,up) && n.offOrder[0]>n.startTime)return n.offOrder[0];
    // A newly captured release has no source stamp. Undo only the
    // subtraction error, including after a JSON round-trip.
    return n.tail&&p?Math.max(n.startTime+1e-9,shiftBeat(n.endTime,-n.tail,p)):up;
  }
  // Bank Select takes effect at the following Program Change. Use the
  // latched bank, never pending CC0 / CC32 or opaque SysEx packets.
  function programKey(channel,st,mpe=false){
    const bank=st.bank||0,msb=bank>>7;
    // Retain the conventional GM kit key for ordinary channel 10 banks.
    // Explicit GM2 / XG roles must stay distinguishable, even on CH10.
    const gmKit=channel===9 && !mpe && msb!==120 && msb!==121 && msb!==126 && msb!==127;
    return (gmKit?128:bank)+':'+(st.program??0);
  }
  function kit(t,key=t.patch||'',wire=false){
    if(t.mpe)return false;
    if(!t.fontId && (wire || t.midiSource!=null || t.midiGroup!=null)){
      const bank=+key.slice(0,key.indexOf(':')),msb=bank>>7;
      if(msb===121)return false; // GM2 melody
      if(msb===120 || msb===126 || msb===127)return true; // GM2 / XG kits
      // GS variation 1 + map 0 collides numerically with SF2 bank 128.
      if(bank===128)return t.channel==null?t.patch.startsWith('128:'):t.channel===9;
    }
    return key.startsWith('128:');
  }
  // Preserve channel 10 as a rhythm hint for unbound hand-authored rows.
  // A bound SF2/SF3 preset and explicit imported MIDI roles take precedence.
  const rhythm=t=>kit(t)||t.channel===9&&!t.fontId&&!t.mpe&&t.midiSource==null&&t.midiGroup==null;
  const keyedEffects=patch=>patch==='128:56'||patch==='16128:0'||patch==='16128:1';
  const bus=t=>(t.midiPort||0)*16+(t.midiGroup||0);
  const channelKey=t=>t.channel==null?t:bus(t)*16+t.channel;
  function compile(p,update=true){
    const byChannel=new Map(),lanes=new Map(),owners=new Map();
    let end=0,rest=p.midiEnd||0;
    for(const t of p.tracks){
      const key=channelKey(t);
      if(!byChannel.has(key))byChannel.set(key,{events:[],tracks:[],parameters:[]});
      const group=byChannel.get(key);
      group.tracks.push(t);
      if(t.notes.length || t.events?.length)rest=Math.max(rest,t.midiEnd||0);
      if(t.umpControls?.length){
        for(const e of t.umpControls){group.parameters.push(e);owners.set(e,t);end=Math.max(end,e.beat);}
      }
      for(const e of t.events||empty){group.events.push(e);owners.set(e,t);end=Math.max(end,e.beat);}
      if(update)for(const n of t.notes)end=Math.max(end,keyUp(n,p));
    }
    // A non-zero FF 2F delta can contain the final rests of a loop.
    // An empty document, including a cleared take, has no playable range.
    if(end>0)end=Math.max(end,rest);
    for(const group of byChannel.values()){
      // The editable stream must contain only real events belonging to this
      // group. A member hears its manager but cannot move the shared controls.
      const member=group.tracks.find(t=>t.mpe&&t.channel!==t.mpe.manager);
      const master=member&&byChannel.get(bus(member)*16+member.mpe.manager);
      const manager=master?.tracks.some(t=>t.mpe&&t.channel===t.mpe.manager)?master:null;
      const own=group.events.sort(compare);
      const parameters=group.parameters.sort(compare);
      const shared=manager?manager.events.concat(own).sort(compare):own;
      const allParameters=manager?manager.parameters.concat(parameters).sort(compare):parameters;
      const pitch=manager && (manager.events.some(e=>e.type==='bend')||own.some(e=>e.type==='bend'))?
        new Set(manager.events):null;
      let playback=shared;
      if(allParameters.length){
        const helper=typeof module!=='undefined'?require('./expression'):MPE;
        if(pitch){
          const masterControls=helper.parameters({umpControls:manager.parameters.slice().sort(compare)},manager.events.slice().sort(compare));
          for(const e of masterControls)pitch.add(e);
          playback=shared.concat(masterControls,helper.parameters({umpControls:parameters},own)).sort(compare);
        }else playback=shared.concat(helper.parameters({umpControls:allParameters},shared)).sort(compare);
      }
      const curve=lane(pitch?zonePitch(playback,pitch):playback);
      if(pitch)curve.voiceEvents=curve.events;
      curve.events=own;curve.parameters=parameters;
      curve.playbackEvents=playback;curve.sharedEvents=shared;curve.sharedParameters=allParameters;
      if(p.midi2&&curve.pedals){
        const helper=typeof module!=='undefined'?require('./expression'):MPE;
        helper.tailViews(curve,group.tracks,p.midi2.extra);
      }
      for(const t of group.tracks){
        lanes.set(t,curve);
        if(!update)continue;
        for(const n of t.notes){
          if(!curve.pedals && !n.tail)continue;
          const up=keyUp(n,p);
          const off=n.choke?n.endTime:curve.extend(n,up,end);
          if(n.expression&&off!==n.endTime){
            const helper=typeof module!=='undefined'?require('./expression'):MPE;
            n.expression=helper.pedalExpression(n,off);
          }
          if(off-up>1e-8)n.tail=off-up;
          else delete n.tail;
          n.endTime=off;
        }
      }
    }
    return {lanes,owners,end};
  }
  return {bus,programKey,kit,rhythm,keyedEffects,upper,through,intervals,compare,orderAt,parseOrder,clock,timingBytes,signatures,signature,keyBytes,keyName,setKey,
    normalize,isAllNotesOff,isModeRelease,survivesReset,modeIndex,highByte,nativeStep,scopedParameter,ccNames,label,fromBytes,bytes,state,rangeEvents,resumeParameters,clone,apply,lane,ramp,keyUp,shiftBeat,shiftNote,channelKey,compile};
})();
if(typeof module!=='undefined')module.exports=MidiEvents;
