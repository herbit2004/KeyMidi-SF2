'use strict';

// Beat positions always refer to quarter notes, even for a non-quarter meter.
class Session {
  constructor(audio, change, notify) {
    this.audio=audio;
    this.change=change;
    this.notify=notify;
    this.p=Project.create(true);
    this.active=0;
    this.selected=new Set();
    this.clipboard=[];
    this.live=new Map();
    this.pedals=new Set();
    this.playing=[];
    this.recording=false;
    this.running=false;
    this.loop=false;
    this.metronome=false;
    this.position=0;
    this.snap=false;
    this.division=1;
    this.sensitivity=15;
    this.velocity=100;
    this.undoList=[];
    this.redoList=[];
    this.refresh();
    this.last=this.snapshot();
  }
  get current(){return this.p.tracks[this.active];}
  get step(){return 1/this.division;}
  get beat(){return this.running ? this.clockBeat(this.audio.ctx.currentTime) : this.position;}
  clockBeat(time){
    const pos=this.anchorBeat+(time-this.anchorTime)*this.speed;
    return this.cycling ? pos%this.period : pos;
  }
  refresh(){
    this.length=0;
    this.owners=new Map();
    this.timeline=new Map();
    for(const t of this.p.tracks){
      for(const n of t.notes){
        this.owners.set(n,t);
        this.length=Math.max(this.length,n.endTime);
      }
      if(t.notes.length<384)continue;
      // Keep file order unchanged. A running maximum end time includes any
      // long note starting to the left of the current viewport.
      const notes=t.notes.slice().sort((a,b)=>a.startTime-b.startTime);
      const ends=new Float64Array(notes.length);
      let last=0;
      for(let i=0;i<notes.length;i++)ends[i]=last=Math.max(last,notes[i].endTime);
      this.timeline.set(t,{notes,ends,original:t.notes});
    }
    for (const n of this.selected) if (!this.owners.get(n)?.visible) this.selected.delete(n);
  }
  visibleNotes(t,from,to){
    const idx=this.timeline.get(t);
    if(!idx || idx.original!==t.notes)return t.notes;
    let lo=0,hi=idx.notes.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(idx.ends[mid]<from)lo=mid+1;else hi=mid;
    }
    const first=lo;
    hi=idx.notes.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(idx.notes[mid].startTime<=to)lo=mid+1;else hi=mid;
    }
    const visible=idx.notes.slice(first,lo);
    // New recorded notes are appended; they are indexed on record stop.
    for(let i=idx.notes.length;i<t.notes.length;i++)visible.push(t.notes[i]);
    return visible;
  }
  audible(t) {return t.visible && !t.mute && t.level>0 && (t.solo || !this.p.tracks.some(x=>x.solo&&x.visible));}
  snapshot(){ return {data:JSON.stringify(this.p), active:this.active}; }
  commit(group='',velocityOnly=group==='velocity'){
    if(!velocityOnly)this.refresh();
    const now=performance.now(), snap=this.snapshot();
    if(snap.data===this.last.data){
      this.last.active=this.active;
      this.change(velocityOnly?'selection':'track');
      return;
    }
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
    this.stop(false);
    this.allOff();
    to.push(this.last);
    this.last=from.pop();
    this.p=JSON.parse(this.last.data);
    this.active=this.last.active;
    this.lastGroup='';
    this.selected.clear();
    this.refresh();
    this.change('project');
  }
  load(p){
    this.stop();
    this.allOff();
    this.p=p;
    this.active=0;
    this.selected.clear();
    this.clipboard=[];
    this.commit();
  }
  choose(index,clear=true){
    this.active=index;
    if(clear)this.selected.clear();
    if(!this.recording)this.last.active=index;
    this.change('track');
  }
  selectAll(){
    this.selected=new Set(this.p.tracks.filter(t=>t.visible).flatMap(t=>t.notes));
    this.change('selection');
  }
  quantize(value,force=false){
    const close=Math.round(value/this.step)*this.step;
    return force || this.snap && Math.abs(value-close)<=this.step*this.sensitivity/100 ? close : value;
  }
  snapNotes(duration){
    if(!this.selected.size)return;
    for (const n of this.selected){
      const len=n.endTime-n.startTime;
      if(duration){
        const q=this.quantize(len,true);
        if(q>=this.step)n.endTime=n.startTime+q;
      }else{
        const q=this.quantize(n.startTime,true);
        if(Math.abs(q-n.startTime)<=this.step*this.sensitivity/100){
          n.startTime=q;n.endTime=q+len;
        }
      }
    }
    this.commit();
  }
  remove(commit=true){
    for (const t of this.p.tracks)t.notes=t.notes.filter(n=>!this.selected.has(n));
    this.selected.clear();
    if(commit)this.commit();
  }
  copy(cut=false){
    if(!this.selected.size)return;
    this.clipboard=[...this.selected].map(n=>({note:{...n},track:this.owners.get(n)}));
    if(cut)this.remove();
    this.notify((cut?'已剪切 ':'已复制 ')+this.clipboard.length+' 个音符');
  }
  paste(at=this.beat){
    if(!this.clipboard.length)return;
    const start=this.clipboard.reduce((min,it)=>Math.min(min,it.note.startTime),Infinity);
    const offset=this.quantize(at)-start;
    this.selected.clear();
    for(const {track,note} of this.clipboard){
      let target=this.p.tracks.includes(track)?track:this.p.tracks.find(t=>t.patch===track.patch);
      if(!target){target=Project.track(track.patch,this.p.tracks.length);this.p.tracks.push(target);}
      const n={...note,startTime:note.startTime+offset,endTime:note.endTime+offset};
      target.visible=true;
      target.notes.push(n);
      this.selected.add(n);
    }
    this.commit();
  }
  toTrack(t){
    const moved=[...this.selected];
    this.remove(false);
    t.visible=true;
    for(const n of moved)t.notes.push(n);
    this.selected=new Set(moved);
    this.active=this.p.tracks.indexOf(t);
    this.commit();
  }
  nudge(time,pitch){
    for(const n of this.selected) {
      time=Math.max(time,-n.startTime);
      pitch=bound(pitch,-n.midiNote,127-n.midiNote);
    }
    for(const n of this.selected){n.startTime+=time;n.endTime+=time;n.midiNote+=pitch;}
    this.commit('nudge');
  }
  setVelocity(value,relative=false,extended=true){
    for(const n of this.selected){
      const limit=extended || n.velocity>100?127:100;
      n.velocity=bound((relative?n.velocity:0)+value,0,limit);
    }
    this.commit(relative?'velocity':'',true);
  }
  noteOn(id,pitch,velocity=this.velocity){
    if(pitch<0 || pitch>127 || this.live.has(id))return;
    const track=this.current;
    const font=this.audio.bankFor(track.patch), patch=font?.index.get(track.patch);
    if(!patch){this.notify('请选择可用的 SF2 音色');return;}
    const regions=font.match(patch,pitch,velocity);
    if(!regions.length){this.notify('该音色未覆盖此音高或力度');return;}
    for (const [other,k] of this.live) {
      if(k.held && k.track===track && k.pitch===pitch)this.release(other);
    }
    const start=this.beat;
    const off=this.audio.play(track,pitch,velocity,undefined,undefined,false,regions);
    const k={track,pitch,velocity,off,held:false};
    this.live.set(id,k);
    if(this.recording){
      k.record={midiNote:pitch, startTime:this.quantize(start),endTime:start, velocity};
      track.visible=true;
      track.notes.push(k.record);
    }
    this.change('live');
  }
  release(id){
    const k=this.live.get(id);
    if(!k)return;
    k.off();
    if(k.record){
      k.record.endTime=Math.max(k.record.startTime+1/64,this.quantize(this.beat));
      this.length=Math.max(this.length,k.record.endTime);
    }
    this.live.delete(id);
    this.change('live');
  }
  noteOff(id){
    const k=this.live.get(id);
    if(!k)return;
    if(this.pedals.size){
      k.held=true;
      // Vacate the physical key id so a repeated key can retrigger under sustain.
      this.live.delete(id);
      this.live.set(Symbol(),k);
      this.change('live');
    }else this.release(id);
  }
  sustain(id,on){
    if(on)this.pedals.add(id); else this.pedals.delete(id);
    if(!this.pedals.size)for(const [key,k] of this.live)if(k.held)this.release(key);
    this.change('live');
  }
  allOff(){
    this.pedals.clear();
    for(const id of this.live.keys())this.release(id);
    this.change('live');
  }
  start(record=false){
    if(this.running)this.stop(false);
    if(!this.audio.font)return this.notify('请先加载 SF2 音色库');
    if(!record && !this.length)return this.notify('请先录制或添加音符');
    if(!record && this.position>=this.length)this.position=0;
    this.audio.start();
    this.recording=record;
    this.running=true;
    if(record)this.selected.clear();
    this.replan(this.position);
    this.timer=setInterval(()=>this.schedule(),22);
    this.change('transport');
  }
  replan(start){
    const bar=Project.bar(this.p);
    this.period=Math.max(bar,Math.ceil((this.length-1e-7)/bar)*bar);
    this.cycling=this.loop && !this.recording;
    if(this.cycling)start%=this.period;
    this.audio.silence(true);
    this.playing=[];
    this.speed=this.p.bpm/60;
    this.anchorBeat=start;
    this.nextClick=Math.ceil(start/Project.unit(this.p)-1e-7);
    this.queue=[];
    for (const t of this.p.tracks) {
      if(!this.audible(t) || !this.audio.bankFor(t.patch)?.index.has(t.patch))continue;
      for (const n of t.notes) {
        this.queue.push({n,t});
      }
    }
    this.queue.sort((a,b)=>a.n.startTime-b.n.startTime);
    this.cursor=0;
    this.iteration=0;
    this.anchorTime=this.audio.ctx.currentTime;
    this.schedule();
  }
  // The audio clock and the lookahead timer do not depend on animation frames.
  schedule(){
    if(!this.running)return;
    const now=this.audio.ctx.currentTime;
    const current=this.anchorBeat+(now-this.anchorTime)*this.speed;
    const limit=current+.11*this.speed;
    const timeAt=b=>this.anchorTime+(b-this.anchorBeat)/this.speed;
    const unit=Project.unit(this.p);
    this.playing=this.playing.filter(e=>e.until>now);
    if(!this.recording && !this.cycling && current>=this.length){
      this.running=false;
      clearInterval(this.timer);
      this.position=0;
      this.playing=[];
      this.change('transport');
      return;
    }
    this.nextClick=Math.max(this.nextClick,Math.floor(current/unit));
    while(this.nextClick*unit<limit){
      if(this.metronome && (this.recording || this.cycling || this.nextClick*unit<this.length)){
        this.audio.tick(Math.max(now,timeAt(this.nextClick*unit)),this.nextClick%this.p.beatsPerMeasure===0);
      }
      this.nextClick++;
    }
    if(this.cycling && this.iteration<Math.floor(current/this.period)){
      this.cursor=0;
      this.iteration=Math.floor(current/this.period);
    }
    while(this.queue.length) {
      if(this.cursor===this.queue.length){
        if(!this.cycling || (this.iteration+1)*this.period>=limit)break;
        this.cursor=0;
        this.iteration++;
      }
      const {n,t}=this.queue[this.cursor];
      const base=this.iteration*this.period;
      if(n.startTime+base>=limit)break;
      this.cursor++;
      if(n.velocity<=0 || n.endTime+base<=current)continue;
      const font=this.audio.bankFor(t.patch);
      const regions=font.match(font.index.get(t.patch),n.midiNote,n.velocity);
      if(!regions.length)continue;
      const at=Math.max(now,timeAt(n.startTime+base)), until=timeAt(n.endTime+base);
      this.audio.play(t,n.midiNote,n.velocity,at,until-at,true,regions);
      this.playing.push({n,t,at,until});
    }
  }
  seek(beat){
    if(this.recording)return;
    this.position=Math.max(0,beat);
    if(this.running)this.replan(this.position);
    this.change('transport');
  }
  stop(reset=true){
    const record=this.recording;
    if(record)this.allOff();
    this.position=reset?0:this.beat;
    this.running=this.recording=false;
    clearInterval(this.timer);
    this.audio.silence(true);
    this.playing=[];
    if(record)this.commit();
    this.change('transport');
  }
}
if(typeof module!=='undefined') module.exports=Session;
