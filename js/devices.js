'use strict';

// The port is inert until the user chooses a physical or virtual output.
// Translate musical timestamps only at the boundary between the two clocks.
class MidiPort {
  constructor(port,notify=()=>{}){
    this.port=port;this.notify=notify;
    this.touched=new Set();this.live=new Map();this.patches=new Map();
    this.expressive=new Map();this.routed=new Map();
  }
  static channelMessage(data){
    // Opaque SMF F0/F7 packets, UMP words, malformed or concatenated
    // messages never cross the physical channel-voice boundary.
    const status=data?.[0];
    if(!Number.isInteger(status)||status<0x80||status>=0xf0)return false;
    if(data.length!==(status>=0xc0&&status<0xe0?2:3))return false;
    for(let i=1;i<data.length;i++)if(!Number.isInteger(data[i])||data[i]<0||data[i]>127)return false;
    return true;
  }
  remember(data){
    const [status,k,v]=data,ch=status&15,kind=status>>4;
    this.touched.add(ch);
    if(![10,11,13].includes(kind))return;
    if(!this.expressive.has(ch))this.expressive.set(ch,{cc:new Set(),poly:new Set()});
    const st=this.expressive.get(ch);
    if(kind===10)st.poly.add(k);
    else if(kind===13)st.pressure=true;
    else if([1,11,67,74].includes(k))st.cc.add(k);
    else if(k===33||k===43)st.cc.add(k-32);
    else if(k===101){st.rpn=true;st.hi=v;}
    else if(k===100){st.rpn=true;st.lo=v;}
    else if(k===98||k===99)st.rpn=false;
    else if(k===121)st.hi=st.lo=st.rpn=undefined;
    else if(st.rpn&&st.hi===0&&st.lo<=2&&[6,38,96,97].includes(k)&&!(k===38&&st.lo===2)){
      st.tuning=(st.tuning||0)|(1<<st.lo);
    }
  }
  send(data,time,cleanup=false){
    if(!MidiPort.channelMessage(data)||time!=null&&!Number.isFinite(time))return false;
    if(!cleanup&&(this.failed||this.blocked))return false;
    try{
      this.port.send(data,time);
      if(!cleanup)this.remember(data);
      return true;
    }catch(err){
      if(!this.failed){
        this.failed=true;
        try{this.port.clear?.();}catch{}
        if(!cleanup)this.reset();
        this.notify('MIDI 发送中断 · '+err.message);
      }
      return false;
    }
  }
  routeProject(session){
    const tracks=session.p.tracks;
    this.several=tracks.some(t=>(t.midiPort||0)!==(tracks[0].midiPort||0));
    if(!this.several||this.boundDocument&&this.boundDocument!==session.documentRef||
       !tracks.some(t=>(t.midiPort||0)===this.filePort))this.filePort=null;
    this.boundDocument=session.documentRef;
  }
  prepare(session){
    this.stop();this.failed=false;this.routeProject(session);
    const all=session.p.tracks.filter(t=>session.audible(t)&&
      (this.filePort==null||(t.midiPort||0)===this.filePort));
    const tracks=all.filter(t=>!session.capture?.armed.has(t));
    try{
      if(this.several&&this.filePort==null)throw Error(typeof I18n!=='undefined'&&I18n.lang==='en'?
        'Choose one source port in MIDI devices.':'请在 MIDI 设备中选择发送端口');
      this.assignment=Midi.assign(all,session.p.tracks);
      for(const [track,ch] of this.assignment)this.routed.set(ch,Project.events.bus(track));
      this.messages=Midi.messages(tracks,this.assignment,session.p.tracks,false,session.p).flatMap(({t,events})=>{
        const lane=session.automation?.lanes.get(t);
        if(lane)for(const m of events)if(m.note)m.until=lane.soundingEnd(m.note);
        // A native MIDI 2.0 CC96/97 has no safe equivalent on a MIDI
        // 1.0 device. Never turn it into an unintended parameter step.
        return events.filter(m=>!Project.events.nativeStep(m.event)&&!session.practice?.skip(m.note||m.off||m.forKey));
      });
      this.messages.sort((a,b)=>a.beat-b.beat||a.order-b.order);
    }catch(err){
      this.blocked=true;this.assignment=null;this.messages=[];this.notify('MIDI 输出 · '+err.message);
    }
  }
  seek(begin,end){
    this.begin=begin;this.end=end;this.initial=[];
    const chasing=new Map(),notes=new Map();
    const patch=st=>st.bank+':'+(st.program??0);
    let i=0;
    for(;i<this.messages.length && this.messages[i].beat<begin;i++){
      const m=this.messages[i],d=m.data,ch=d[0]&15,kind=d[0]>>4;
      if(!chasing.has(ch))chasing.set(ch,Project.events.state(true));
      const st=chasing.get(ch);
      if(m.note){
        if((m.until??m.note.endTime)>begin)notes.set(m.note,{d,ch,patch:patch(st),velocity:st.cc[88]});
        if(st.cc[84]!=null)delete st.cc[84];if(st.cc[88]!=null)delete st.cc[88];
        continue;
      }
      if(m.off){
        const n=notes.get(m.off);
        if(n){n.off=d;n.release=st.cc[88];}
        if(st.cc[88]!=null)delete st.cc[88];
        continue;
      }
      const ev=Project.events.fromBytes(...d);
      if(kind===11 && (d[1]===66 || d[1]===121 || Project.events.isModeRelease(d[1]))){
        for(const [key,n] of notes)if(n.ch===ch){
          if(d[1]===120)notes.delete(key);
          if(Project.events.isAllNotesOff(d[1])&&!n.off)n.off=[128|ch,n.d[1],0];
          if(d[1]===121 || d[1]===66 && d[2]<64)n.captured=false;
          if(d[1]===66 && d[2]>=64 && !(st.cc[66]>=64) && !n.off)n.captured=true;
        }
      }
      if(ev && !(kind===11 && d[1]>=120 && d[1]!==121))Project.events.apply(st,ev);
    }
    for(const [ch,st] of chasing){
      if(st.program!=null)this.initial.push(...Midi.preset(st.bank+':'+st.program,ch,true));
      for(const [num,val] of Object.entries(st.cc)){
        if(val!=null && ![6,38,66,84,88,96,97,98,99,100,101].includes(+num))this.initial.push([176|ch,+num,val]);
      }
      for(const [num,val] of Project.events.resumeParameters(st,{absoluteOnly:true}))this.initial.push([176|ch,num,val]);
      this.initial.push(Project.events.bytes({type:'bend',value:st.bend},ch),[208|ch,st.pressure]);
      for(const [note,v] of Object.entries(st.poly))this.initial.push([160|ch,+note,v]);
      // Chase each held key under its attack program. Recreate the
      // sostenuto capture before pressing keys played after CC66.
      let current=patch(st),switched=false;
      const select=next=>{
        if(current===next)return;
        this.initial.push(...Midi.preset(next,ch,true));
        current=next;switched=true;
      };
      for(const captured of [true,false]){
        for(const n of notes.values())if(n.ch===ch && !!n.captured===captured){
          select(n.patch);
          if(n.velocity!=null)this.initial.push([176|ch,88,n.velocity]);
          this.initial.push(n.d);
        }
        if(captured && st.cc[66]!=null)this.initial.push([176|ch,66,st.cc[66]]);
        for(const n of notes.values())if(n.ch===ch && !!n.captured===captured && n.off){
          if(n.release!=null)this.initial.push([176|ch,88,n.release]);
          this.initial.push(n.off);
        }
      }
      select(patch(st));
      // A bank select queued for a future PC must survive the chase.
      if(switched)for(const num of [0,32])if(st.cc[num]!=null)this.initial.push([176|ch,num,st.cc[num]]);
      // Only an unconsumed prefix can belong to a future note. Restore
      // it after any held notes, never on an unrelated resumed key.
      for(const num of [84,88])if(st.cc[num]!=null)this.initial.push([176|ch,num,st.cc[num]]);
    }
    this.index=i;this.cut=false;
  }
  schedule(limit,base,map,now){
    const origin=performance.now(),time=b=>origin+Math.max(0,base+map.seconds(b)-now)*1000;
    if(limit<this.begin)return;
    if(this.initial.length){
      const at=time(this.begin);
      for(const d of this.initial)this.send(d,at);
      this.initial.length=0;
    }
    while(this.index<this.messages.length && this.messages[this.index].beat<limit){
      const m=this.messages[this.index++];this.send(m.data,time(m.beat));
    }
    if(!this.cut && limit>=this.end){
      this.reset(time(this.end));this.cut=true;
    }
  }
  liveOn(id,track,pitch,velocity,patch,parts,state){
    if(!this.thru||this.blocked||this.failed||this.several&&this.filePort==null||this.filePort!=null&&(track.midiPort||0)!==this.filePort)return;
    if(parts&&this.filePort!=null)parts=parts.filter(t=>(t.midiPort||0)===this.filePort);
    if(parts && !this.assignment?.has(track)){
      try{this.assignment=Midi.assign(parts);}
      catch(err){this.notify('分区 MIDI 输出 · '+err.message);return;}
    }
    const ch=track.channel??this.assignment?.get(track)??(Project.events.kit(track,patch,state?.program!=null)?9:0);
    const group=Project.events.bus(track);
    if(this.routed.has(ch)&&this.routed.get(ch)!==group){
      this.notify(typeof I18n!=='undefined'&&I18n.lang==='en'?
        'MIDI thru cannot combine groups on this channel.':'透传无法在同一通道混用不同的 MIDI 组。');
      return;
    }
    this.routed.set(ch,group);
    const raw=state?.program!=null,wire=raw?state.bank+':'+state.program:patch;
    const key=raw?'raw/'+wire:wire;
    if(this.patches.get(ch)!==key){
      for(const d of Midi.preset(wire,ch,raw))this.send(d);
      this.patches.set(ch,key);
    }
    if(this.send([144|ch,pitch,velocity]))this.live.set(id,[128|ch,pitch,0]);
  }
  liveOff(id){
    if(this.live.has(id)){this.send(this.live.get(id));this.live.delete(id);}
  }
  reset(at){
    for(const ch of this.touched){
      const send=d=>this.send(d,at,true),st=this.expressive.get(ch);
      for(const n of [64,66,123])send([176|ch,n,0]);
      send([224|ch,0,64]);
      if(!st)continue;
      // A future reset may be cancelled by port.clear() during a seek.
      // Remember every affected dimension until the immediate stop.
      if(st.pressure)send([208|ch,0]);
      for(const key of st.poly)send([160|ch,key,0]);
      for(const k of st.cc)send([176|ch,k,k===11?127:k===74?64:0]);
      if(st.tuning){
        // Restore only the tuning dimensions this output has actually
        // touched. Never send a catch-all CC121 or vendor-specific data.
        const neutral=Project.events.state(true);
        neutral.absolute.rpn=st.tuning;
        for(const [k,v] of Project.events.resumeParameters(neutral))send([176|ch,k,v]);
      }
    }
  }
  stop(){
    if(this.touched.size){
      try{this.port.clear?.();}catch{}
      this.reset();
    }
    this.touched.clear();this.live.clear();this.patches.clear();this.assignment=null;
    this.expressive.clear();this.routed.clear();this.blocked=false;
    this.messages=[];this.initial=[];this.index=0;this.cut=true;
  }
}
if(typeof module!=='undefined')module.exports=MidiPort;

let midiAccess,learning,portId='',route='selected',thru=false;
const learned=new Map();
function channelOptions(ch){
  return '<option value="">自动</option>'+Array.from({length:16},(_,i)=>'<option value="'+i+'" '+(i===ch?'selected':'')+'>'+(i+1)+(i===9?' · 鼓组':'')+'</option>').join('');
}
function portOptions(track,usedOnly=false){
  const values=new Map();
  if(!usedOnly)for(let i=0;i<16;i++)values.set(i,'P'+(i+1));
  for(const t of s.p.tracks)values.set(SmfPorts.port(t),SmfPorts.label(t));
  const selected=typeof track==='number'?track:SmfPorts.port(track);
  return [...values].sort((a,b)=>a[0]-b[0]).map(([id,name])=>
    '<option translate="no" value="'+id+'" '+(id===selected?'selected':'')+'>'+esc(name)+'</option>').join('');
}
function midiMessage(event){
  const [status,key,value]=event.data,type=status>>4,ch=status&15;
  if(type===15){s.externalClock?.receive(event);return;}
  if(!MidiPort.channelMessage(event.data))return;
  const src='midi-'+event.target.id+'-'+ch,id=src+'-'+key;
  if(type===11 && key<120){
    const label=ch+'/'+key;
    if(learning){
      for(const [cc,fx] of learned)if(fx===learning)learned.delete(cc);
      learned.set(label,learning);learning=null;
      if(dialog.open && $('learnTarget'))devicePanel();
      toast('已学习 CH '+(ch+1)+' · CC '+key);
    }
    if(learned.has(label)){
      const [fx,,,min,max,step]=dials.find(d=>d[0]===learned.get(label));
      audio.fx[fx]=bound(Math.round((min+(max-min)*value/127)/step)*step,min,max);
      audio.update();updateDials();queueDraft();return;
    }
  }
  let track=s.current;
  if(route==='channels'){
    track=s.p.tracks.find(t=>t.channel===ch&&Project.events.bus(t)===Project.events.bus(s.current));
    if(!track && s.recording && !s.counting){
      if(s.current.channel==null && !s.current.notes.length && !s.current.events.length){
        track=s.current;track.channel=ch;
        if(ch===9)Object.assign(track,Project.track('128:0',s.active,{channel:ch}));
      }else{
        track=Project.track(ch===9?'128:0':'0:0',s.p.tracks.length,{channel:ch,name:'CH '+(ch+1),
          ...SmfPorts.fields(s.current.midiPort,s.current.midiDevice),...(s.current.midiGroup?{midiGroup:s.current.midiGroup}:{})});
        s.p.tracks.push(track);s.refreshTracks?.();s.change('track');
      }
    }
    if(!track)return;
  }
  if(type===9 && value>0){
    if(s.live.has(id)||s.layerKeys.has(id))s.release(id);
    s.noteOn(id,key,value,route==='channels'?track:undefined);
  }else if(type===8 || type===9)s.noteOff(id,type===8?value:0);
  else if(type===11 && key===64)s.sustain(src,value>=64,route==='channels' || !s.p.layers?track:null,value);
  else{
    const e=Project.events.fromBytes(status,key,value);
    if(e){
      const sent=new Set();
      for(const t of route==='channels'?[track]:s.layerTargets()){
        const channel=Project.events.channelKey(t);
        if(sent.has(channel))continue;
        if(type===11&&(key===66||key>=120))sent.add(channel);
        s.control(t,e,true,src);
      }
    }
  }
}
function midiInputs(){
  s.allOff();s.controls.clear();
  const inputs=[...midiAccess.inputs.values()].filter(t=>t.state!=='disconnected');
  if(!inputs.some(t=>t.id===portId))portId='';
  for(const d of inputs)d.onmidimessage=(!portId||d.id===portId)?midiMessage:null;
  if(s.output && (!midiAccess.outputs.has(s.output.port.id)||s.output.port.state==='disconnected')){
    if(s.externalClock?.mode==='send')s.externalClock.configure();
    s.output.stop();s.output=null;
  }
  if(s.externalClock?.mode==='follow' && s.externalClock.port!==midiAccess.inputs.get(portId))s.externalClock.configure();
  $('midi').title=inputs.filter(d=>d.onmidimessage).map(d=>d.name).join(' · ') || '等待 MIDI 输入设备';
  active($('midi'),!!inputs.length || !!s.output);
}
function disconnectMidi(){
  s.externalClock?.configure();
  learning=null;
  if(midiAccess){
    midiAccess.onstatechange=null;
    for(const d of midiAccess.inputs.values()){d.onmidimessage=null;d.close?.();}
  }
  s.output?.stop();s.output=null;
  midiAccess=null;portId='';s.allOff();s.controls.clear();
  active($('midi'),false);$('midi').title='连接 MIDI 设备';
}
async function connectMidi(){
  if(!navigator.requestMIDIAccess)return toast('当前浏览器不支持 Web MIDI，请使用支持的浏览器');
  try{
    audio.start();
    midiAccess=await navigator.requestMIDIAccess({sysex:false});
    midiAccess.onstatechange=e=>{
      if(!['connected','disconnected'].includes(e.port?.state))return;
      midiInputs();
      if(dialog.open && $('deviceOptions'))devicePanel();
    };
    midiInputs();devicePanel();
  }catch{toast('未获得 MIDI 访问权限，电脑键盘仍可演奏');}
}
function devicePanel(){
  const choices=(list,id)=>[...list?.values()||[]].filter(p=>p.state!=='disconnected').map(p=>
    '<option translate="no" value="'+esc(p.id)+'" '+(p.id===id?'selected':'')+'>'+esc(p.name||p.id)+'</option>').join('');
  const many=SmfPorts.multiple(s.p.tracks),needsRoute=many&&s.output&&s.output.filePort==null;
  const selectedPort=s.output?.filePort??SmfPorts.port(s.current);
  const routeChoices=()=>needsRoute?'<option value="" disabled selected>选择端口</option>'+portOptions(-1,true):portOptions(selectedPort,true);
  modal('MIDI 设备',`<div id="deviceOptions">
    <label>当前音轨通道<select id="trackChannel" ${s.recording?'disabled':''}>${channelOptions(s.current.channel)}</select></label>
    <label>文件端口<select id="trackPort" ${s.recording?'disabled':''}>${portOptions(s.current)}</select></label>
    <p>同一端口内，设为相同通道的音轨共用控制消息。第 10 通道通常用于鼓组。</p>
    ${midiAccess?`<label>输入<select id="inputDevice"><option value="">全部输入</option>${choices(midiAccess.inputs,portId)}</select></label>
      <label>接收方式<select id="routeMode"><option value="selected">当前轨</option><option value="channels">按通道分轨录制</option></select></label>
      <label>输出<select id="outputDevice" ${s.recording?'disabled':''}><option value="">仅本机合成</option>${choices(midiAccess.outputs,s.output?.port.id)}</select></label>
      ${many?'<label>发送哪个端口<select id="sendPort" '+(s.recording?'disabled':'')+'>'+routeChoices()+'</select></label>':''}
      <label><input type="checkbox" id="midiThru" ${thru?'checked':''}> 同时发送实时演奏音符</label>
      <p>按通道分轨时，录制会自动添加缺少的通道。外部输出会发送音符与控制器，接入设备前请避免 MIDI 回路。</p>
      <div class="row"><select id="learnTarget" aria-label="学习目标">${dials.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}</select>
      <button id="startLearn" class="primary">${learning?'取消学习':'学习 CC'}</button></div>
      <p>${learning?'转动硬件控制器…':'学习后，该 CC 在本次会话控制对应效果，不写入音轨。'}</p>
      <div id="learned"></div>`:'<p>连接支持 Web MIDI 的设备后，可以按通道录制、选择外部输出或将硬件旋钮绑定至效果器。</p>'}
    <div class="buttons"><button id="connectMidi" class="outlined">${midiAccess?'断开设备':'连接设备'}</button><button id="doneMidi" class="primary">完成</button></div>
    </div>`);
  if(typeof MPE!=='undefined' && MPE.has(s.p)){
    const info=document.createElement('p');
    info.setAttribute('translate','no');
    info.textContent=I18n.lang==='en'?'This MIDI 1.0 port plays basic notes and channel events at reduced precision. Export MPE or MIDI 2.0 for per-note expression.':
      '普通 MIDI 端口以较低精度播放基础音符与通道事件。要保留逐音表情，请导出 MPE 或 MIDI 2.0。';
    $('trackChannel').closest('label').after(info);
  }
  $('trackChannel').onchange=e=>{
    s.setChannel(s.current,e.target.value===''?null:+e.target.value);s.commit();
  };
  $('trackPort').onchange=e=>{
    s.allOff();s.setChannel(s.current,s.current.channel,+e.target.value);s.commit();
    devicePanel();
  };
  $('doneMidi').onclick=()=>dialog.close();
  $('connectMidi').onclick=()=>midiAccess?(disconnectMidi(),devicePanel()):connectMidi();
  if(!midiAccess)return;
  s.recordTools?.clockPanel();
  $('inputDevice').onchange=e=>{portId=e.target.value;midiInputs();s.recordTools?.syncClock();};
  $('routeMode').value=route;
  $('routeMode').onchange=e=>{s.allOff();route=e.target.value;};
  $('outputDevice').onchange=e=>{
    if(s.externalClock?.mode==='send')s.externalClock.configure();
    s.output?.stop();
    const port=midiAccess.outputs.get(e.target.value);
    s.output=port?new MidiPort(port,toast):null;
    if(s.output){
      s.output.thru=thru;
      if($('sendPort')?.value)s.output.filePort=+$('sendPort').value;
      s.output.routeProject(s);
    }
    s.recordTools?.syncClock();
    if(s.running)s.replan(s.beat);
    active($('midi'),!!s.output || midiAccess.inputs.size>0);
  };
  if($('sendPort'))$('sendPort').onchange=e=>{
    if(!s.output)return;
    s.output.stop();s.output.filePort=+e.target.value;
    if(s.running)s.replan(s.beat);
  };
  $('midiThru').onchange=e=>{thru=e.target.checked;if(s.output)s.output.thru=thru;};
  if(learning)$('learnTarget').value=learning;
  $('startLearn').onclick=()=>{learning=learning?null:$('learnTarget').value;devicePanel();};
  for(const [cc,fx] of learned){
    const [ch,num]=cc.split('/'),b=document.createElement('button');
    b.textContent='CH '+(+ch+1)+'　CC '+num+' → '+dials.find(d=>d[0]===fx)[1]+'　×';
    b.onclick=()=>{learned.delete(cc);devicePanel();};$('learned').append(b);
  }
}
if(typeof document!=='undefined'){
  $('midi').onclick=devicePanel;
  dialog.addEventListener('close',()=>{learning=null;});
  window.addEventListener('pagehide',()=>s.output?.stop());
}
