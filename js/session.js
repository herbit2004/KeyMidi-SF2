'use strict';

// Beat positions always refer to quarter notes, even for a non-quarter meter.
const LinkedData=typeof module!=='undefined'?require('./clip-links'):ClipLinks;
const VoiceKeys=typeof module!=='undefined'?require('./key-voice'):KeyVoice;
const PressureData=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
const RecordingData=typeof module!=='undefined'?require('./takes'):TakeBank;
class Session {
  constructor(audio, change, notify, project=Project.create()) {
    this.audio=audio;
    this.change=change;
    this.notify=notify;
    this.p=project;
    this.documentRef={};this.foldByDocument=new WeakMap();
    this.active=0;
    this.selected=new Set();
    this.linkExpression=false;
    this.clipboard=[];
    this.live=new Map();
    this.layerKeys=new Map();
    this.pedals=new Set();
    this.pedalTargets=new Map();
    this.controls=new Map();
    this.sostenuto=new Set();
    this.playing=[];
    this.recording=false;
    this.running=false;
    this.loop=false;
    this.countIn=0;
    this.recordMode='overdub';
    this.recordGrid='follow';this.recordStrength=100;this.recordOffset=0;
    this.capture=null;
    this.metronome=false;
    this.position=0;this.viewSeek=0;
    this.practiceRate=1;
    this.snap=false;
    this.division=1;
    this.sensitivity=15;
    this.velocity=100;
    this.undoList=[];
    this.redoList=[];
    this.linkState=LinkedData.sync(this.p).state;
    this.refresh();
    this.last=this.snapshot();
  }
  get current(){return this.p.tracks[this.active];}
  get step(){return 1/this.division;}
  get playbackEnd(){return this.practice?.range.end??Math.max(this.length,this.reference?.end||0);}
  get beat(){return this.practice?.waiting?this.practice.frozen:this.running ? this.clockBeat(this.audio.ctx.currentTime) : this.position;}
  // Keep the score's conductor track intact. A practice clock rescales
  // absolute seconds, preserving all tempo changes, loops and controller offsets.
  static scaledClock(timing,rate){
    if(rate===1)return timing;
    const tempos=timing.tempos.map(t=>({...t,sec:t.sec/rate,bpm:t.bpm*rate}));
    return {...timing,tempos,tempo:b=>tempos[Math.max(0,Project.events.upper(tempos,b)-1)],
      seconds:b=>timing.seconds(b)/rate,beat:sec=>timing.beat(sec*rate)};
  }
  playbackClock(){
    const rate=this.recording||this.externalClock?.mode==='follow'?1:this.practiceRate;
    if(rate===1)return this.timing;
    const source=this.timing,cached=this.practiceClock;
    if(cached?.source===source && cached.rate===rate)return cached.clock;
    const clock=Session.scaledClock(source,rate);
    this.practiceClock={source,rate,clock};
    return clock;
  }
  setPracticeRate(rate){
    if(this.recording || this.externalClock?.mode==='follow' || !Number.isFinite(rate) || rate<.25 || rate>2)return false;
    if(this.practiceRate===rate)return true;
    const at=this.beat;
    this.practiceRate=rate;this.practiceClock=null;
    if(this.running)this.replan(at);
    this.change('transport');
    return true;
  }
  get clock(){return this.running?this.map:this.playbackClock();}
  get key(){return this.clock.signature(this.beat).key;}
  get counting(){return this.recording && this.audio.ctx.currentTime<this.anchorTime;}
  // Compensation belongs to captured events only. The transport, monitoring
  // audio and outgoing MIDI continue to use the unmodified hardware clock.
  get recordTime(){return Math.max(this.anchorTime,this.audio.ctx.currentTime-this.recordOffset/1000);}
  get recordBeat(){return this.recording?this.clockBeat(this.recordTime):this.beat;}
  passAt(time){
    return this.cycling?Math.max(0,Math.floor((time-this.origin-this.map.seconds(this.beginBeat)+1e-8)/this.cycleSeconds)):0;
  }
  clockBeat(time){
    if(time<=this.anchorTime)return this.anchorBeat;
    const sec=time-this.origin-this.passAt(time)*this.cycleSeconds;
    return Math.max(0,this.map.beat(sec));
  }
  get clockLocked(){return this.externalClock?.mode==='follow'&&!!this.externalClock.locked;}
  canSetRange(){
    if(this.recording)return false;
    if(this.clockLocked){this.notify('播放位置由外部 MIDI 时钟控制');return false;}
    if(this.practice){this.notify('请先结束练习，再更改 A–B 循环');return false;}
    return true;
  }
  setRange(start,end){
    if(!this.canSetRange())return false;
    if(start==null){delete this.p.range;this.loop=false;}
    else{
      start=Math.max(0,start);end=Math.max(start+1/16,end);
      this.p.range={start,end};this.loop=true;
      if(!this.running)this.position=start;
    }
    this.commit();
    if(this.running && this.cycling!==this.loop)this.replan(this.beat);
    this.change('transport');
    return true;
  }
  indexTrack(t,ordered=false){
    // Keep a separate array even on sorted imports. A recording can append
    // to the source while its block index still covers the old prefix.
    const notes=t.notes.slice();
    if(!ordered)notes.sort((a,b)=>a.startTime-b.startTime);
    const idx=Project.events.intervals(notes);
    idx.original=t.notes;
    this.timeline.set(t,idx);
    return idx;
  }
  get collapsedFolders(){
    if(!this.foldByDocument.has(this.documentRef)){
      const ids=this.readFolds?.(this.p)||[];
      this.foldByDocument.set(this.documentRef,new Set(ids));
    }
    return this.foldByDocument.get(this.documentRef);
  }
  setFolderFold(id,fold,notify=true){
    if(this.recording||!this.p.folders?.some(g=>g.id===id)||this.collapsedFolders.has(id)===fold)return false;
    if(fold)this.collapsedFolders.add(id);else this.collapsedFolders.delete(id);
    this.trackView=Project.folders.layout(this.p,this.collapsedFolders);
    this.saveFold?.(id,fold);
    if(fold)this.limitSelection();
    if(notify)this.change('track');
    return true;
  }
  limitSelection(){
    if(this.inParts?.())for(const n of this.selected)if(!this.trackView.position.has(this.owners.get(n)))this.selected.delete(n);
  }
  refreshTracks(){
    this.output?.routeProject?.(this);
    // An external channel can add its first track while recording. Update
    // only the visible mapping and gates until the take is actually closed.
    this.trackView=Project.folders.layout(this.p,this.collapsedFolders);
    this.folderMix=Project.folders.mix(this.p);
  }
  refresh(){
    this.refreshTracks();
    this.audio.syncMix?.(this.p.tracks,this.p.folders||[]);
    this.timing=Project.clock(this.p);
    // An old playback clock closes over its source document. A stopped
    // session must not retain that entire graph after load or undo. While
    // running, keep the old map until replan has read the current beat.
    if(!this.running){this.map=this.timing;this.practiceClock=null;}
    this.automation=Project.events.compile(this.p);
    // Keep local-only gain and part hints off the editable channel lanes.
    this.filePlayback=this.p.smf?.sysex?.length?
      (typeof module!=='undefined'?require('./file-playback'):FilePlayback).compile(this.p,this.automation.lanes,this.folderMix):null;
    this.playbackLanes=this.filePlayback?.lanes||this.automation.lanes;
    this.pressureState=PressureData.capture(this.p,this.automation);
    this.keyParts=this.keyPlan();
    VoiceKeys.illustrate(this.keyParts,this.automation.lanes,this.timing);
    this.soundingKeys=null;
    // A final, recognized file-volume fade can follow the last key-up.
    this.length=Math.max(this.automation.end,this.filePlayback?.end||0);
    this.owners=new Map();
    this.timeline=new Map();
    for(const t of this.p.tracks){
      let previous=-Infinity,ordered=true;
      for(const n of t.notes){
        this.owners.set(n,t);
        this.length=Math.max(this.length,n.endTime);
        if(n.startTime<previous)ordered=false;
        previous=n.startTime;
      }
      if(t.notes.length>=384)this.indexTrack(t,ordered);
    }
    if(!this.length&&this.p.meta?.length){
      const words=(typeof module!=='undefined'?require('./smf-extra'):SmfExtra).karWords(this.p);
      for(const e of this.p.meta)if(e.type===5||words.has(e))this.length=Math.max(this.length,e.beat+1);
    }
    for (const n of this.selected) if (!this.owners.get(n)?.visible) this.selected.delete(n);
    this.limitSelection();
  }
  keyPlan(accept){
    return VoiceKeys.build(this.p,this.playbackLanes,this.pressureState?.pairs,accept||((n,t)=>this.audible(t)));
  }
  voiceExpression(lane,n,part,from,end,seconds,stream=false){
    return VoiceKeys.expression(lane?.expression(from,end,seconds,n,false,stream),n,part,seconds,end);
  }
  visibleNotes(t,from,to){
    const idx=this.timeline.get(t);
    if(!idx || idx.original!==t.notes)return t.notes;
    const visible=idx.between(from,to);
    // New recorded notes are appended; they are indexed on record stop.
    for(let i=idx.items.length;i<t.notes.length;i++)visible.push(t.notes[i]);
    return visible;
  }
  audible(t) {
    if(this.p.folders?.length)return this.folderMix.audible(t);
    return t.visible && !t.mute && t.level>0 && (t.solo || !this.p.tracks.some(x=>x.solo&&x.visible));
  }
  snapshot(){
    // The immutable source can be large. Share its string across history
    // entries instead of copying it into every drag/velocity snapshot.
    const {midiFile,...score}=this.p;
    return {data:JSON.stringify(score),midiFile,active:this.active,documentRef:this.documentRef};
  }
  commitKey(t,n,changes){
    if(!Object.keys(changes).length){this.commit();return true;}
    // Follow any timing edits before binding controls to their final edges.
    PressureData.edit(this);
    const complete=PressureData.setDetails(this.p,t,n,changes);
    this.commit('',false,'key');
    return complete;
  }
  commit(group='',velocityOnly=group==='velocity',source='edit'){
    // Mirror once, before building indexes and the undo snapshot. Live
    // recording is isolated until stop closes every pedal and held key.
    if(!this.recording){
      if(!velocityOnly&&source==='edit')PressureData.edit(this);
      const links=LinkedData.sync(this.p,this.linkState,{isolate:source==='record'||source==='time',velocityOnly});
      this.linkState=links.state;
      if(links.structural)velocityOnly=false;
      if(links.detached)this.notify(source==='record'?'录制触及的片段已独立，其他副本保留':'关联冲突已解除，各处编辑均已保留');
    }
    if(!velocityOnly)this.refresh();
    const now=performance.now(), snap=this.snapshot();
    if(snap.documentRef===this.last.documentRef && snap.data===this.last.data && snap.midiFile?.data===this.last.midiFile?.data){
      this.last.active=this.active;
      this.change(velocityOnly?'selection':'track');
      return;
    }
    if(this.practice && group!=='reference-volume')this.practice.close();
    if (!group || group!==this.lastGroup || now-this.lastChange>500) {
      this.undoList.push(this.last);
      let characters=0;
      for(let i=this.undoList.length-1;i>=0;i--){
        characters+=this.undoList[i].data.length;
        if(this.undoList.length-i>50 || (i<this.undoList.length-1 && characters>24*1024*1024)){
          this.undoList.splice(0,i+1);break;
        }
      }
    }
    this.redoList.length=0;
    this.lastGroup=group;
    this.lastChange=now;
    this.last=snap;
    // Queued notes are references. Changes to velocity (wheel, stems or
    // numeric entry) must not restart other notes that are still sounding.
    if(this.running && !this.recording && !velocityOnly) this.replan(this.beat);
    this.change(velocityOnly?'velocity':'project');
  }
  history(redo=false){
    const from=redo?this.redoList:this.undoList, to=redo?this.undoList:this.redoList;
    if(this.recording) this.stop(false);
    if(!from.length)return;
    this.practice?.close();this.stop(false);
    this.allOff();
    to.push(this.last);
    this.last=from.pop();
    const prevRange=this.p.range;
    this.p=JSON.parse(this.last.data);
    if(this.last.midiFile)this.p.midiFile=this.last.midiFile;
    this.documentRef=this.last.documentRef;this.controls.clear();
    this.recordTools?.document(this.documentRef);
    if(JSON.stringify(this.p.range)!==JSON.stringify(prevRange))this.loop=!!this.p.range;
    this.active=this.last.active;
    this.linkState=LinkedData.sync(this.p).state;
    this.lastGroup='';
    this.selected.clear();
    this.refresh();
    this.change('project');
  }
  load(p,documentRef={}){
    this.practice?.close();this.stop();
    this.recordMode='overdub';this.capture=null;
    this.allOff();
    this.p=p;this.documentRef=documentRef;this.controls.clear();
    this.practiceRate=1;this.practiceClock=null;
    this.recordTools?.document(documentRef);
    this.loop=!!p.range;
    this.active=0;
    this.selected.clear();
    this.clipboard=[];
    this.commit();
  }
  choose(index,clear=true){
    this.active=index;
    if(this.current?.folder)this.setFolderFold(this.current.folder,false,false);
    if(clear)this.selected.clear();
    if(!this.recording)this.last.active=index;
    this.change('track');
  }
  selectAll(){
    const visible=this.inParts?.()?this.trackView.tracks:this.p.tracks;
    this.selected=new Set(visible.filter(t=>t.visible).flatMap(t=>t.notes));
    this.change('selection');
  }
  quantize(value,force=false){
    const close=Math.round(value/this.step)*this.step;
    return force || this.snap && Math.abs(value-close)<=this.step*this.sensitivity/100 ? close : value;
  }
  snapNotes(duration){
    if(!this.selected.size)return;
    const saved=this.linkExpression && !duration?[...this.selected].map(n=>[n,{...n}]):null;
    for (const n of this.selected){
      if(duration){
        const held=Project.events.keyUp(n,this.p)-n.startTime,q=this.quantize(held,true);
        if(q>=this.step && Math.abs(q-held)>1e-9){
          n.endTime=Project.events.shiftBeat(n.startTime,q,this.p);
          delete n.tail;delete n.choke;
        }
      }else{
        const q=this.quantize(n.startTime,true);
        if(Math.abs(q-n.startTime)<=this.step*this.sensitivity/100){
          Project.events.shiftNote(n,n,q-n.startTime,this.p);
        }
      }
    }
    if(saved)this.followExpression(saved);
    this.commit();
  }
  remove(commit=true){
    if(this.pressureState)for(const n of this.selected)this.pressureState.removed.add(n);
    for (const t of this.p.tracks)t.notes=t.notes.filter(n=>!this.selected.has(n));
    this.selected.clear();
    if(commit)this.commit();
  }
  copyNote(n){
    if(!n.expression&&!n.midi2)return {...n};
    const helper=typeof module!=='undefined'?require('./expression'):MPE;
    return helper.cloneNote(n);
  }
  copy(cut=false){
    if(!this.selected.size)return;
    // History rebuilds track objects. Keep the part's identity at copy time,
    // even if the live track is renamed or reassigned before an undo.
    const origins=new Map(this.p.tracks.map((track,index)=>{
      const {patch,fontId,fontName,channel,midiGroup,midiPort,midiSource,name}=track;
      return [track,{track,index,patch,fontId,fontName,channel,midiGroup:midiGroup||0,midiPort,midiSource,name}];
    }));
    const pressure=PressureData.collect(this.pressureState,this.selected);
    this.clipboard=[...this.selected].map(n=>({note:this.copyNote(n),origin:origins.get(this.owners.get(n)),
      ...(pressure.has(n)?{points:pressure.get(n)}:{})}));
    if(cut)this.remove();
    this.notify((cut?'已剪切 ':'已复制 ')+this.clipboard.length+' 个音符');
  }
  paste(at=this.beat){
    if(!this.clipboard.length)return;
    const start=this.clipboard.reduce((min,it)=>Math.min(min,it.note.startTime),Infinity);
    const offset=this.quantize(at)-start;
    this.selected.clear();
    const destinations=new Map(),tracks=this.p.tracks;
    const pressure=[];
    for(const {origin,note,points} of this.clipboard){
      let target=destinations.get(origin);
      if(!target){
        const {track,index,patch,fontId,fontName}=origin;
        if(tracks.includes(track))target=track;
        else{
          // Two hands can share one piano. Prefer their MIDI routing, then
          // their names and original slots, before the legacy preset fallback.
          let parts=tracks.filter(t=>t.patch===patch && t.fontId===fontId);
          for(const field of ['midiPort','midiGroup','channel','midiSource','name']){
            if(parts.length<2)break;
            const matches=parts.filter(t=>(field==='midiGroup'?t.midiGroup||0:t[field])===origin[field]);
            if(matches.length)parts=matches;
          }
          target=parts.includes(tracks[index])?tracks[index]:parts[0];
        }
        if(!target){target=Project.track(patch,tracks.length,{fontId,fontName});tracks.push(target);}
        if(target.folder && this.inParts?.())this.setFolderFold(target.folder,false,false);
        destinations.set(origin,target);
      }
      const n=this.copyNote(note);
      Project.events.shiftNote(n,note,offset,this.p);
      target.visible=true;
      target.notes.push(n);
      if(points)pressure.push({points,t:target,delta:offset,note:n});
      this.selected.add(n);
    }
    PressureData.paste(pressure,this.p);
    this.commit();
  }
  toTrack(t){
    const moved=[...this.selected];
    this.remove(false);
    t.visible=true;
    for(const n of moved)t.notes.push(n);
    this.selected=new Set(moved);
    this.active=this.p.tracks.indexOf(t);
    if(t.folder)this.setFolderFold(t.folder,false,false);
    this.commit();
  }
  followExpression(saved,duplicate=false){
    if(!this.linkExpression || !saved?.length)return;
    const curves=typeof module!=='undefined'?require('./curve-tools'):CurveTools;
    const result=curves.follow(this,saved,duplicate);
    if(result.skipped)this.notify(typeof I18n!=='undefined' && I18n.lang==='en'?
      'Overlapping notes · '+result.skipped+' shared controls left in place':
      '音符重叠 · 已保留 '+result.skipped+' 个共用控制点');
    return result;
  }
  nudge(time,pitch){
    for(const n of this.selected) {
      time=Math.max(time,-n.startTime);
      pitch=bound(pitch,-n.midiNote,127-n.midiNote);
    }
    const saved=this.linkExpression?[...this.selected].map(n=>[n,{...n}]):null;
    for(const n of this.selected){Project.events.shiftNote(n,n,time,this.p);n.midiNote+=pitch;}
    if(saved)this.followExpression(saved);
    this.commit('nudge');
  }
  setVelocity(value,relative=false,extended=true){
    for(const n of this.selected){
      const limit=extended || n.velocity>100?127:100;
      n.velocity=bound((relative?n.velocity:0)+value,0,limit);
    }
    this.commit(relative?'velocity':'',true);
  }
  channelSibling(t,channel=t.channel,route=t){
    if(channel==null)return null;
    let nearest=null,distance=Infinity;
    for(const x of this.p.tracks){
      if(x===t || x.channel!==channel || Project.events.bus(x)!==Project.events.bus(route))continue;
      const delta=x.midiSource!=null && t.midiSource!=null?Math.abs(x.midiSource-t.midiSource):Infinity;
      if(!nearest || delta<distance){nearest=x;distance=delta;}
    }
    return nearest;
  }
  transferChannel(t){
    // Keep shared events on an adjacent original SMF track when their
    // owner leaves. Concatenation also works with very dense automation.
    const sibling=this.channelSibling(t);
    if(!sibling)return false;
    for(const key of ['events','umpControls'])if(t[key]?.length)
      sibling[key]=(sibling[key]||[]).concat(t[key]).sort(Project.events.compare);
    return true;
  }
  setChannel(t,next,port=t.midiPort||0){
    if(!Number.isInteger(port)||port<0||port>65535)return false;
    const changing=(t.midiPort||0)!==port;
    const device=port>=256?this.p.tracks.find(x=>x.midiPort===port)?.midiDevice:null;
    if(port>=256&&!device)return false;
    if(this.recording || t.channel===next&&!changing || (next!==null && (!Number.isInteger(next)||next<0||next>15)))return false;
    this.output?.liveControls?.remap(this,t);
    this.controls.delete(t);
    const target=this.channelSibling(t,next,{...t,midiPort:port}),lane=this.automation.lanes.get(t);
    if(t.midiSource!=null && this.transferChannel(t)){
      // A part split off an imported channel needs its own pedal, bank,
      // expression and program history. Keep the original stream intact.
      t.events=structuredClone((target?null:lane?.sharedEvents||lane?.events)||t.events);
      const parameters=(target?null:lane?.sharedParameters)||t.umpControls;
      if(parameters?.length)t.umpControls=structuredClone(parameters);
    }
    if(target && t.midiSource!=null){
      // Rejoining an unchanged split must not double CC96/97 or other
      // relative controls. Compare the whole lane, not individual events.
      const existing=this.automation.lanes.get(target);
      for(const [key,list] of [['events',existing?.events],['umpControls',existing?.parameters]]){
        const own=t[key];
        if(own?.length && own.length===list?.length && own.every((e,i)=>JSON.stringify(e)===JSON.stringify(list[i])))t[key]=[];
      }
    }
    // Keep GS variation 1 melodic when switching its route to Auto.
    // Leave the original Bank Select + Program Change on the lane.
    if(next==null && t.patch.startsWith('128:') && !Project.events.kit(t) && !t.mpe){
      t.patch='0:'+t.patch.slice(4);
      t.instrument=Project.alias(t.patch)?.id||'sf2:'+t.patch;
    }
    t.channel=next;delete t.mpe;
    if(changing){
      if(port)t.midiPort=port;else delete t.midiPort;
      if(device)t.midiDevice=device;else delete t.midiDevice;
    }
    return true;
  }
  overrideProgram(t){
    this.controls.delete(t);
    // Split an edited instrument from an imported program-change channel.
    // Preserve controller curves for both the remaining and the edited part.
    const keep=e=>e.type!=='program' && !(e.type==='cc' && (e.number===0||e.number===32));
    const lane=this.automation.lanes.get(t),shared=this.transferChannel(t);
    if(shared){
      t.channel=null;delete t.mpe;
      if(lane?.sharedParameters?.length)t.umpControls=structuredClone(lane.sharedParameters);
    }
    t.events=structuredClone(((shared?lane?.sharedEvents:null)||lane?.events||t.events).filter(keep));
  }
  // One audio block can deliver a pedal, a release and the next attack
  // with the very same clock reading. Keep their arrival order per route,
  // including the original floating-point position of the physical key-up.
  // A lone event needs no stamp. Each route holds just its latest group.
  recordEdge(t,beat,pass,entry,field,zeroOn=false){
    if(!this.recordEdges)return;
    const key=Project.events.channelKey(t);
    let row=this.recordEdges.get(key);
    if(!row || row.beat!==beat || row.pass!==pass){
      row={beat,pass,entry,field,count:1,prefix88:row?.pass===pass&&row?.prefix88};
      this.recordEdges.set(key,row);
    }else{
      if(row.count===1)row.entry[row.field]=[beat,1];
      entry[field]=[beat,++row.count];
    }
    // Track only prefixes actually written to this route in this pass.
    // A zero-velocity Note On consumes CC88 without using its low byte.
    if(field==='midiOrder'){
      if(entry.type==='cc'&&(entry.number===88||entry.number===121))row.prefix88=entry.number===88;
    }else{
      if(zeroOn&&row.prefix88)entry.zeroOn=true;
      row.prefix88=false;
    }
  }
  writeEvent(t,e,at=this.recordBeat){
    if(!this.recording || this.counting)return;
    const closing=e.type==='cc' && [64,66,67].includes(e.number) && e.value<64;
    const beat=bound(at,this.beginBeat,this.endBeat-(this.capture&&!closing?1/480:0));
    const pass=this.passAt(this.recordTime);
    // Repeated values can be distinct commands (Data Increment) or
    // belong to different keys (High Resolution Velocity Prefix).
    const entry={...e,beat};
    this.recordEdge(t,beat,pass,entry,'midiOrder');
    t.events.push(entry);RecordingData.add(this.capture,t,pass,entry,'events');
    this.length=Math.max(this.length,beat);
  }
  control(t,e,write=true,source=null){
    if(write){this.recordTools?.event(t,e);this.writeEvent(t,e);}
    const E=Project.events,cc=e.type==='cc'?e.number:null;
    // Explicit channel assignments share pedal and mode state, including
    // parts split by Program Change. Auto tracks, groups and ports do not.
    const shared=t.channel!=null&&(cc===64 || cc===66 || cc>=120);
    const targets=shared?this.p.tracks.filter(x=>E.channelKey(x)===E.channelKey(t)):[t];
    if(cc===121){
      // Release hardware pedals for this input/channel. The independent
      // UI pedal (a null target) can still be held by another source.
      for(const [id,track] of this.pedalTargets)if(targets.includes(track)||source!=null&&id===source){
        this.pedals.delete(id);this.pedalTargets.delete(id);
      }
      if(write&&this.damped(t))this.writeEvent(t,{type:'cc',number:64,value:127});
    }
    for(const track of targets)this.applyControl(track,e,write&&this.recording&&!this.counting);
    if(E.isModeRelease(cc))for(const [key,voices] of this.layerKeys){
      const down=voices.filter(voice=>this.live.has(voice));
      if(!down.length)this.layerKeys.delete(key);
      else if(down.length!==voices.length)this.layerKeys.set(key,down);
    }
    this.change('live');
  }
  applyControl(t,e,recorded){
    if(!this.controls.has(t))this.controls.set(t,Project.events.state());
    const state=Project.events.apply(this.controls.get(t),e);
    if(e.type==='cc'&&e.number===121){
      delete state.previousKey;
      if(this.damped(t))state.cc[64]=127;
    }
    this.audio.control?.(t,state,e);
    if(this.traceControl)this.traceControl(t,state,this.audio.ctx?.currentTime??0);
    if(e.type==='cc'){
      if(e.number===66){
        if(e.value>=64 && !this.sostenuto.has(t)){
          this.sostenuto.add(t);
          for(const k of this.live.values())if(k.track===t && !k.held)k.captured=true;
        }else if(e.value<64){
          this.sostenuto.delete(t);
          for(const [key,k] of this.live)if(k.track===t){
            k.captured=false;
            if(k.held && !this.damped(t))this.release(key);
          }
        }
      }
      if(Project.events.isModeRelease(e.number)){
        const cut=e.number===120;
        // CC123–127 are ordinary key-ups. A captured or damped tail
        // survives until its pedal lifts. Only CC120 forces silence.
        for(const [id,k] of [...this.live])if(k.track===t && (cut||!k.held)){
          if(recorded&&k.record&&!k.held)k.record.offMode=e.number;
          if(cut)this.release(id);else this.noteOff(id);
        }
        if(cut)this.audio.cutTrack?.(t);
      }
      if(e.number===121){
        // Reset releases both pedals, never a key still physically down.
        this.sostenuto.delete(t);
        for(const [id,k] of this.live)if(k.track===t){
          k.captured=false;
          if(k.held&&!this.damped(t))this.release(id);
        }
      }
    }
  }
  program(t,state){
    if(state?.program==null)return t.patch;
    const channel=t.channel??(Project.events.kit(t)?9:0);
    return Project.events.programKey(channel,state,!!t.mpe);
  }
  resolve(t,state,pitch){
    const hint=state?.fileVoice===undefined && state?.program==null?
      this.filePlayback?.initial.get(t):state?.fileVoice;
    if(hint)return this.audio.localPatch?.(hint.patch,t,pitch,hint.kit)??hint.patch;
    const patch=this.program(t,state);
    const wire=state?.program!=null;
    const kit=wire || t.midiSource!=null || t.midiGroup!=null?Project.events.kit(t,patch,wire):undefined;
    return this.audio.localPatch?.(patch,t,pitch,kit)??patch;
  }
  // Match the sample under a key with the onset used by Session. A held
  // note retains its own program even after a live bank or program change.
  keyPreset(t,pitch,n){
    const at=n?.startTime;
    const state=at==null?this.controls.get(t):this.playbackLanes.get(t)?.at(at,n.onOrder);
    const program=n?.program??this.resolve(t,state,pitch==null?undefined:Project.pitch(t,pitch));
    const bank=this.audio.bankFor(program,t);
    return {program,bank,preset:bank?.index.get(program)};
  }
  // Editor clicks follow the same channel and same-tick patch as playback.
  // They never send a note to a physical output or start a recording.
  preview(t,n,duration,when){
    const lane=this.playbackLanes.get(t),part=this.keyParts?.get(n);
    if(lane&&(n.expression||n.midi2||part)){
      // A short editor preview follows the note's own attack, including
      // its zero-time points. Do not advance a long envelope during a click.
      const env=VoiceKeys.expression(lane.expression(n.startTime,n.startTime+1e-9,b=>b,n),n,part,
        this.timing.seconds,n.startTime+1e-9)||{initial:lane.at(n.startTime,n.onOrder),changes:[]};
      const program=this.resolve(t,env.initial,Project.pitch(t,n.midiNote));
      return this.audio.play(t,n.midiNote,n.velocity,when,duration,false,null,env,program);
    }
    const state=lane?.at(n.startTime,n.onOrder);
    const program=this.resolve(t,state,Project.pitch(t,n.midiNote));
    return this.audio.play(t,n.midiNote,n.velocity,when,duration,false,null,
      state?{initial:state,changes:[]}:undefined,program);
  }
  layerTargets(pitch,velocity=this.velocity){
    const layers=Project.keyLayers(this.p);
    if(!layers.length)return [this.current];
    const mix=this.p.folders?.length?this.folderMix:null;
    const solo=!mix && this.p.tracks.some(t=>t.visible && t.solo);
    return layers.filter(t=>(mix?mix.audible(t):t.visible && !t.mute && t.level>0 && (!solo || t.solo)) &&
      (pitch==null || Project.accepts(t.zone,pitch,velocity)));
  }
  noteOn(id,pitch,velocity=this.velocity,track,edge){
    if(this.live.has(id) || this.layerKeys.has(id))return;
    this.recordTools?.down(id,pitch,velocity);
    const target=this.practice?.input(pitch);
    if(!track && target)track=target;
    if(track || !this.p.layers)return this.startVoice(id,pitch,velocity,track||this.current,false,edge);
    const voices=[];
    if(!edge&&this.output?.liveControls)edge={items:[],sent:new Set()};
    for(const t of this.layerTargets(pitch,velocity)){
      const voice=Symbol();
      this.startVoice(voice,pitch,velocity,t,true,edge);
      if(this.live.has(voice))voices.push(voice);
    }
    if(voices.length)this.layerKeys.set(id,voices);
    else this.notify('此音高或力度没有可用分区');
  }
  inputVelocity(track,velocity,program=track.patch){
    if(!track.velocityCurve&&!this.p.velocityProfiles?.length)return velocity;
    const tech=typeof module!=='undefined'?require('./techniques'):Technique;
    return tech.velocity(this.p,track,velocity,program);
  }
  startVoice(id,pitch,velocity,track,layered=false,edge){
    if(pitch<0 || pitch>127 || this.live.has(id))return;
    const state=this.controls.get(track),program=this.resolve(track,state,Project.pitch(track,pitch));
    // Split zones see the incoming velocity. Apply one track-specific response
    // before sampling, MIDI Thru and capture. Playback reads the saved value.
    velocity=this.inputVelocity(track,velocity,program);
    const font=this.audio.bankFor(program,track), patch=font?.index.get(program);
    if(!patch){if(!layered)this.notify('请选择可用的音色');return;}
    const regions=font.match(patch,Project.pitch(track,pitch),velocity);
    if(!regions.length){if(!layered)this.notify('该音色未覆盖此音高或力度');return;}
    for (const [other,k] of this.live) {
      if(k.held && k.track===track && k.pitch===pitch){
        if(k.record)k.record.choke=true;
        this.release(other);
      }
    }
    const start=this.recordBeat;
    const gesture=VoiceKeys.attack(track,state,pitch,velocity,this.live,this.audio.ctx?.currentTime??0);
    if(gesture.source)this.traceVoice?.('off',gesture.source,this.audio.ctx.currentTime);
    const off=gesture.off||this.audio.play(track,pitch,velocity,undefined,undefined,false,regions,gesture.env,program);
    // A local pedal tail may outlive both the key and its next attack.
    const outputId=this.output?.thru?Symbol():id;
    this.output?.liveOn(outputId,track,pitch,velocity,this.program(track,state),layered?this.layerTargets():undefined,state,edge);
    const k={track,pitch,soundingPitch:Project.pitch(track,pitch),program,velocity,off,held:false};
    if(outputId!==id)k.outputId=outputId;
    if(gesture.glide)k.glide=gesture.glide;
    this.live.set(id,k);
    this.traceVoice?.('on',k,this.audio.ctx.currentTime);
    this.recordTools?.voice('on',k);
    if(this.recording && !this.counting){
      k.pass=this.passAt(this.recordTime);
      const at=bound(RecordingData.position(this,start),this.beginBeat,this.endBeat-1/480);
      k.record={midiNote:pitch,startTime:at,endTime:at+1/480,velocity};
      this.recordEdge(track,at,k.pass,k.record,'onOrder');
      track.visible=true;
      track.notes.push(k.record);RecordingData.add(this.capture,track,k.pass,k.record,'notes');
    }
    this.change('live');
  }
  closeTake(k,end){
    const n=k.record;
    n.endTime=Math.max(n.startTime+1/480,end);
    if(this.cycling || this.capture)n.endTime=Math.min(this.endBeat,n.endTime);
    if(this.cycling && !this.capture)this.takes.push({n,t:k.track,pass:k.pass+1});
    if(k.keyUp!=null && k.keyUp<n.endTime)n.tail=n.endTime-k.keyUp;
    this.length=Math.max(this.length,n.endTime);
  }
  extendTake(k){
    if(!k.record || !this.cycling)return;
    const pass=this.passAt(this.recordTime);
    if(pass<=k.pass)return;
    this.closeTake(k,this.endBeat);
    k.pass=pass;
    k.record={midiNote:k.pitch,velocity:k.velocity,startTime:this.beginBeat,endTime:this.beginBeat+1/480};
    if(k.keyUp!=null)k.keyUp=this.beginBeat+1/480;
    k.track.notes.push(k.record);
    RecordingData.add(this.capture,k.track,k.pass,k.record,'notes');
  }
  release(id){
    if(this.layerKeys.has(id)){
      const ids=this.layerKeys.get(id);this.layerKeys.delete(id);
      for(const voice of ids)this.release(voice);
      return;
    }
    const k=this.live.get(id);
    if(!k)return;
    this.traceVoice?.('off',k,this.audio.ctx.currentTime);
    this.recordTools?.voice('off',k);
    k.off();this.output?.liveOff(k.outputId??id);
    if(k.record){
      this.extendTake(k);
      this.closeTake(k,Math.max(k.record.startTime+1/64,RecordingData.position(this,this.recordBeat)));
    }
    this.live.delete(id);
    this.change('live');
  }
  damped(t){
    for(const source of this.pedals){
      const target=this.pedalTargets.get(source);
      if(!target || Project.events.channelKey(target)===Project.events.channelKey(t))return true;
    }
    return false;
  }
  noteOff(id,velocity=0,edge){
    this.recordTools?.up(id);
    if(this.layerKeys.has(id)){
      const ids=this.layerKeys.get(id);this.layerKeys.delete(id);
      for(const voice of ids)this.noteOff(voice,velocity,edge);
      return;
    }
    const k=this.live.get(id);
    if(!k)return;
    const state=this.controls.get(k.track);
    if(state?.cc[88]!=null)delete state.cc[88];
    this.recordTools?.voice('up',k,velocity);
    // With pedal thru, the receiver needs the physical release now. The
    // local sampler and the recorded tail still use the pedal's full span.
    const held=this.damped(k.track)||k.captured;
    this.output?.liveControls?.keyUp(k.outputId??id,velocity,edge,held);
    if(k.record){
      this.extendTake(k);
      k.keyUp=Math.max(k.record.startTime+1/480,RecordingData.position(this,this.recordBeat));
      this.recordEdge(k.track,k.keyUp,k.pass,k.record,'offOrder',!velocity&&edge?.zeroOn);
      if(velocity)k.record.release=velocity;
    }
    if(held){
      k.held=true;
      this.traceVoice?.('up',k,this.audio.ctx.currentTime);
      // Vacate the physical id for repeated notes while a pedal holds a voice.
      k.outputId??=id;
      this.live.delete(id);
      this.live.set(Symbol(),k);
      this.change('live');
    }else this.release(id);
  }
  sustain(id,on,t=null,value=on?127:0){
    const target=this.pedalTargets.get(id)??t;
    const all=target?[target]:[...this.layerTargets(),...[...this.live.values()].map(k=>k.track)];
    const tracks=[...new Map(all.map(t=>[Project.events.channelKey(t),t])).values()];
    const held=tracks.map(track=>this.damped(track));
    if(on){this.pedals.add(id);this.pedalTargets.set(id,this.output?.liveControls?target:t);}
    else{this.pedals.delete(id);this.pedalTargets.delete(id);}
    this.output?.liveControls?.input(this,tracks.filter(x=>this.damped(x)===on),
      {type:'cc',number:64,value},id,this.p.layers&&!t);
    tracks.forEach((track,i)=>{
      const now=this.damped(track);
      if(held[i]!==now||t && now===on)this.control(track,{type:'cc',number:64,value:now?Math.max(64,value):Math.min(value,63)});
    });
    for(const [key,k] of this.live)if(k.held && !k.captured && !this.damped(k.track))this.release(key);
    this.change('live');
  }
  releaseTrack(t,cut=false){
    for(const [id,k] of this.live)if(k.track===t)this.release(id);
    this.sostenuto.delete(t);
    for(const [id,x] of this.pedalTargets)if(t===x){this.pedalTargets.delete(id);this.pedals.delete(id);}
    if(cut)this.audio.cutTrack?.(t);
  }
  allOff(){
    this.recordTools?.cancelHeld();
    for(const state of this.controls.values()){
      delete state.previousKey;delete state.cc[84];delete state.cc[88];
    }
    for(const source of [...this.pedals])this.sustain(source,false);
    for(const t of [...this.sostenuto])if(this.sostenuto.has(t))this.control(t,{type:'cc',number:66,value:0});
    this.layerKeys.clear();
    for(const id of this.live.keys())this.release(id);
    this.output?.liveControls?.clear();
    this.change('live');
  }
  start(record=false){
    if(this.running)this.stop(false);
    this.practice?.prepare(record);
    if(!this.audio.font && (record||!this.reference?.asset))return this.notify('请先加载音色库');
    if(!record && !this.playbackEnd && !this.p.range)return this.notify('请先录制或添加音符');
    if(!record && !this.practice && this.position>=this.playbackEnd)this.position=0;
    try{this.capture=record?RecordingData.begin(this):null;}
    catch(err){this.notify(err.message);return;}
    if(this.capture)this.position=this.capture.start;
    this.recordTools?.beforeStart();
    this.audio.start();
    this.recording=record;
    this.recordEdges=record?new Map():null;
    this.running=true;
    if(record)this.selected.clear();
    this.replan(this.position,record?this.countIn:0);
    this.timer=setInterval(()=>this.schedule(),22);
    this.practice?.notify();this.change('transport');
  }
  replan(start,count=0){
    this.timing=Project.clock(this.p);
    this.map=this.playbackClock();
    this.map=this.externalClock?.map(this.map)??this.map;
    this.map=this.practice?.map(this.map)??this.map;
    const range=this.p.range;
    this.cycling=this.capture?this.capture.mode==='passes':this.loop && (!this.recording || !!range);
    this.beginBeat=this.capture?.start ?? (this.cycling && range?range.start:0);
    this.endBeat=this.capture?.end ?? (this.cycling?(range?.end ?? (this.map.ceil(this.playbackEnd,true)||this.map.meters[0].bar)):Infinity);
    if(this.practice){
      this.cycling=false;this.beginBeat=this.practice.range.start;this.endBeat=this.practice.range.end;
    }
    if(this.cycling && (start<this.beginBeat || start>=this.endBeat))start=this.beginBeat;
    this.audio.silence(true);
    this.playing=[];
    this.speed=this.map.tempo(start).bpm/60;
    this.cycleSeconds=this.cycling?this.map.seconds(this.endBeat)-this.map.seconds(this.beginBeat):0;
    this.anchorBeat=start;
    this.queues=[];this.takes=[];
    for(const t of this.p.tracks){
      if(!this.audible(t) || this.capture?.armed.has(t) || !t.notes.length)continue;
      let idx=this.timeline.get(t);
      if(!idx || idx.original!==t.notes || idx.items.length!==t.notes.length)idx=this.indexTrack(t);
      this.queues.push({t,idx,cursor:0});
    }
    if(this.keyParts)this.keyParts=this.keyPlan((n,t)=>this.audible(t)&&!this.capture?.armed.has(t)&&!this.practice?.skip(n));
    this.reference?.plan();
    this.output?.prepare(this);
    this.externalClock?.prepare(start);
    this.resetPass(0,start);
    const meter=this.map.meter(start);
    // Match the metronome's compound beat (e.g. three dotted quarters in
    // 9/8). Irregular groups still need an exact whole-bar lead-in.
    const clicks=meter.bar/meter.click;
    this.countBeats=Math.abs(clicks-Math.round(clicks))<1e-8?Math.round(clicks):(meter.beatsPerMeasure||4);
    this.countStep=meter.bar/this.countBeats/this.speed;
    this.countTotal=this.countBeats*count;
    this.nextCount=0;
    this.anchorTime=this.audio.ctx.currentTime+this.countTotal*this.countStep;
    this.origin=this.anchorTime-this.map.seconds(start);
    this.schedule();
  }
  resetPass(pass,beat){
    this.due=[];
    this.soundingKeys=null;
    for(const q of this.queues){
      q.cursor=q.idx.first(beat);
      // Carry only notes still held across the seek / loop boundary. Exact
      // starts are consumed once by the normal look-ahead cursor.
      if(beat>0)for(const n of q.idx.between(beat,beat)){
        if(n.startTime<beat && n.endTime>beat)this.due.push({n,t:q.t,resume:true});
      }
    }
    this.iteration=pass;
    this.nextClick=this.map.clickAt(beat);
    this.output?.seek(beat,this.endBeat);
  }
  // Only the local sampler owns natural release tails. MIDI output, note
  // lengths, seek carries and member-channel reuse retain their old limits.
  releaseExpression(env,t,n,lane,from,end,seconds,limit,stream=false){
    if(!env)return;
    if(lane?.releaseLimit)limit=Math.min(limit,lane.releaseLimit(n));
    if(Number.isFinite(limit)&&env.cut!=null&&env.cut>=seconds(limit)-seconds(from)-1e-8)delete env.cut;
    if(!lane?.release||end>=limit||n.expression||n.midi2||t.mpe)return;
    const release=lane.release(end,limit,seconds,stream,n.midiNote);
    if(release)env.release=release;
  }
  // The sampler consults earlier pitch events only when a resumed one-shot
  // needs a sample offset. A slide has its own integrated trajectory.
  resumeHistory(env,t,n,lane,from,seconds,budget){
    return lane?.events && env && !env.fixedRate && !env.slides &&
      !n.expression && !n.midi2 && !t.mpe && {lane,n,from,seconds,budget};
  }
  trigger(n,t,base,now,resume=false,budget){
    if(n.velocity<=0 || n.muted || this.practice?.skip(n))return;
    const at=Math.max(now,this.anchorTime,base+this.map.seconds(Math.max(this.beginBeat,n.startTime)));
    const part=this.keyParts?.get(n),first=part?.first||part;
    const end=Math.min(this.endBeat,part?.next?.n.startTime??this.playbackLanes.get(t)?.soundingEnd(n)??n.endTime);
    const until=base+this.map.seconds(end);
    if(at>=until-1e-8)return;
    // Keep the exact seek beat. Subtracting two absolute times can put a
    // resumed note just before a controller change at the cursor.
    const from=Math.max(n.startTime,this.beginBeat,at===this.anchorTime&&Number.isFinite(this.anchorBeat)?this.anchorBeat:this.map.beat(at-base));
    const stream=!!this.audio.advanceAutomation && !this.audio.ctx.startRendering;
    const display={n,t,at,until,from,soundingPitch:Project.pitch(t,n.midiNote)};
    // A CC84 continuation moves the original sample without a new attack.
    // The active key and its colour still change at every destination.
    let audioEnd=end;
    if(first?.last){
      if(this.soundingKeys?.has(first)){this.playing.push(display);return;}
      n=first.n;t=first.t;
      audioEnd=Math.min(this.endBeat,first.last.end);
      if(n!==display.n)resume=true;
    }
    const lane=this.playbackLanes.get(t);
    const expression=this.voiceExpression(lane,n,first,from,audioEnd,this.map.seconds,stream);
    this.releaseExpression(expression,t,n,lane,from,audioEnd,this.map.seconds,this.endBeat,stream);
    const program=this.resolve(t,expression?.initial,Project.pitch(t,n.midiNote));
    const font=this.audio.bankFor(program,t),patch=font?.index.get(program);
    if(!patch)return;
    const regions=font.match(patch,Project.pitch(t,n.midiNote),n.velocity);
    if(!regions.length)return;
    // Only a held note crossing a seek, pause or loop needs an offset.
    // Ordinary scheduling jitter must never cut off an instrument's attack.
    const elapsed=resume?Math.max(0,at-base-this.map.seconds(n.startTime)):0;
    const duration=first?.last?base+this.map.seconds(audioEnd)-at:until-at;
    const history=elapsed>0 && this.resumeHistory(expression,t,n,lane,from,this.map.seconds,budget);
    this.audio.play(t,n.midiNote,n.velocity,at,duration,true,regions,expression,program,elapsed,history);
    if(first?.last)(this.soundingKeys??=new Set()).add(first);
    this.playing.push(display);
  }
  // Audio is scheduled in absolute seconds. Frames only move the cursor.
  schedule(){
    if(!this.running)return;
    const now=this.audio.ctx.currentTime;
    if(this.practice?.tick(now))return;
    const horizon=this.practice?Math.min(now+.11,this.origin+this.map.seconds(this.practice.stopAt)):now+.11;
    this.playing=this.playing.filter(e=>e.until>now);
    while(this.nextCount<this.countTotal){
      const at=this.anchorTime-(this.countTotal-this.nextCount)*this.countStep;
      if(at>=horizon)break;
      if(at>=now-.03)this.audio.tick(Math.max(at,now),this.nextCount%this.countBeats===0);
      this.nextCount++;
    }
    if(horizon<this.anchorTime)return;
    if(!this.recording && !this.cycling && !this.practice && now-this.origin>=this.map.seconds(this.playbackEnd)){
      this.running=false;clearInterval(this.timer);this.position=0;this.playing=[];this.queues=[];this.due=[];
      this.reference?.stop();this.output?.stop();this.externalClock?.halt();
      this.change('transport');return;
    }
    const pass=this.passAt(now);
    if(this.capture && (this.cycling?this.passAt(this.recordTime)>=128:Math.min(now,this.recordTime)>=this.origin+this.map.seconds(this.endBeat))){
      this.stop(false);
      if(pass>=128)this.notify('已保存 128 遍循环录音');
      return;
    }
    if(this.iteration<pass)this.resetPass(pass,this.beginBeat);
    if(this.recording && this.cycling){
      for(const k of this.live.values())this.extendTake(k);
      for(const take of this.takes){
        const {n,t}=take;
        take.pass=Math.max(pass,take.pass);
        while(this.origin+take.pass*this.cycleSeconds+this.map.seconds(n.startTime)<horizon){
          if(this.audible(t))this.trigger(n,t,this.origin+take.pass*this.cycleSeconds,now);
          take.pass++;
        }
      }
    }
    let budget;
    for(;;){
      const base=this.origin+this.iteration*this.cycleSeconds;
      const limit=Math.min(this.endBeat,this.map.beat(horizon-base));
      this.externalClock?.schedule(limit,base,this.map,now);
      this.reference?.schedule(limit,base,this.map,now);
      this.output?.schedule(limit,base,this.map,now);
      if(this.map.seconds(this.nextClick)+base<now-.05)this.nextClick=this.map.clickAt(this.map.beat(now-base));
      while(this.nextClick<limit-1e-8){
        const beat=this.nextClick,m=this.map.meter(beat);
        if(this.metronome && (this.recording || this.cycling || beat<this.length)){
          this.audio.tick(Math.max(now,base+this.map.seconds(beat)),Math.abs(beat-this.map.locate(beat).start)<1e-7);
        }
        this.nextClick=Math.min(m.until,this.map.locate(beat).start+m.bar,beat+m.click);
      }
      // Merge just the 110 ms window. Keep track order on simultaneous
      // starts, including percussion groups and sampler voice stealing.
      for(const q of this.queues){
        const notes=q.idx.items;
        while(q.cursor<notes.length && notes[q.cursor].startTime<limit){
          const n=notes[q.cursor++];
          if(!n.muted)this.due.push({n,t:q.t});
        }
      }
      if(this.due.length){
        this.due.sort((a,b)=>a.n.startTime-b.n.startTime);
        for(const {n,t,resume} of this.due){
          if(resume)budget??={left:2048};
          this.trigger(n,t,base,now,resume,budget);
        }
        this.due.length=0;
      }
      if(!this.cycling || base+this.map.seconds(this.endBeat)>=horizon)break;
      this.resetPass(this.iteration+1,this.beginBeat);
    }
    this.audio.advanceAutomation?.(now,horizon);
  }
  // Check before changing selection, closing a panel or resetting a
  // partly answered exercise. Passive replans still use locate's bounds.
  canJump(beat,quiet=false){
    if(this.recording)return false;
    if(this.clockLocked){
      if(!quiet)this.notify('播放位置由外部 MIDI 时钟控制');
      return false;
    }
    const range=this.practice?.range;
    if(!range || (beat>=range.start && beat<range.end))return true;
    if(!quiet)this.notify('练习中只能定位到练习范围内');
    return false;
  }
  seek(beat,{jump=false}={}){
    if(this.recording)return false;
    // An explicit destination (a curve, lyric, score or ruler) wins over
    // an A–B loop. Replans, MIDI clock and bounded scrubbing keep looping.
    if(jump){
      if(!this.canJump(beat))return false;
      const range=!this.practice&&this.loop&&this.p.range;
      if(range&&(beat<range.start||beat>=range.end)){
        this.loop=false;
        this.notify('已暂停区间循环，保留 A–B 范围');
      }
    }
    // Seeking to the final instant is distinct from naturally reaching
    // it. Pause there so the scheduler cannot rewind under the pointer.
    if(jump&&this.running&&!this.practice&&!this.loop&&beat>=this.playbackEnd-1e-8)this.stop(false);
    this.viewSeek++;
    this.position=this.practice?this.practice.locate(beat):Math.max(0,beat);
    if(this.running)this.replan(this.position);
    else this.externalClock?.point(this.position);
    this.change('transport');
    return true;
  }
  stop(reset=true){
    const record=this.recording;
    if(record)this.allOff();
    this.position=reset?0:Math.min(this.beat,this.capture?.end??Infinity);
    this.running=this.recording=false;
    this.recordEdges=null;
    clearInterval(this.timer);
    this.audio.silence(true);
    this.playing=[];this.queues=[];this.due=[];this.takes=[];this.reference?.stop();this.output?.stop();this.externalClock?.halt();
    this.practice?.stopped(reset);
    if(record){
      let results;
      const mode=this.capture?.mode;
      if(this.capture){
        results=RecordingData.finish(this.capture);
        this.capture=null;
        this.recordMode='overdub';
      }
      for(const t of this.p.tracks)t.events.sort(Project.events.compare);
      this.commit('',false,'record');
      if(results)this.onTakes?.(results,mode);
    }
    this.change('transport');
  }
}
if(typeof module!=='undefined') module.exports=Session;
