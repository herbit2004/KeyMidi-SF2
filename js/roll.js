'use strict';

// Use the original geometry for every drag frame. A note in the middle of
// a selection can act as the handle without accumulating rounding errors.
function stretchSelection(saved,reference,left,beat,ppq=480){
  let first=Infinity,last=0,shortest=Infinity;
  for(const [,n] of saved){
    first=Math.min(first,n.startTime);
    last=Math.max(last,n.endTime);
    // A long pedal tail can hide a one-tick key. The guard is based on
    // the actual key length even when the drawing extends to pedal-up.
    shortest=Math.min(shortest,n.endTime-(n.tail||0)-n.startTime);
  }
  const anchor=left?last:first;
  const edge=left?reference.startTime:reference.endTime;
  if(anchor===edge || !(shortest>0))return;
  const ticks=shortest*ppq,nearest=Math.round(ticks);
  // Avoid perturbing an exact ratio (e.g. 2 ticks to 1) just because a
  // fractional onset and the note end differ by a few floating-point bits.
  const size=Math.abs(ticks-nearest)<1e-8?nearest:ticks;
  const ratio=bound((beat-anchor)/(edge-anchor),size<=1?1:1/size,
    left?last/(last-first):Infinity);
  for(const [n,start] of saved){
    n.startTime=Math.max(0,anchor+(start.startTime-anchor)*ratio);
    n.endTime=anchor+(start.endTime-anchor)*ratio;
    if(start.tail)n.tail=start.tail*ratio;
  }
}
if(typeof module!=='undefined')module.exports=stretchSelection;

class PianoRoll {
  constructor(canvas,session,onHover,onMenu){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.s=session;
    this.onHover=onHover;
    this.onMenu=onMenu;
    this.head=document.getElementById('head');
    this.preview=document.getElementById('preview');
    this.hint=document.getElementById('hint');
    this.horiz=document.getElementById('horizontal');
    this.vert=document.getElementById('vertical');
    this.tool='select';
    this.lane=false;
    this.left=0;
    this.center=60;
    this.row=14;
    this.highlight=false;this.scaleLock=false;this.fold=false;
    this.pitches=null;this.pitchIndex=null;
    this.ppb=60;
    this.ruler=40;this.band=14;
    this.gutter=50;
    this.notes=[];
    this.camera=new TimelineFollow();
    this.sheet=new TimeSurface();
    this.auto=true;
    this.down=null;
    this.parts=typeof TrackRoll==='undefined'?null:new TrackRoll(this);
    this.playKeys=new Set();
    canvas.onpointerdown=e=>this.begin(e);
    canvas.onpointermove=e=>this.move(e);
    canvas.onpointerup=e=>this.end(e);
    canvas.onpointercancel=e=>this.end(e,true);
    canvas.onlostpointercapture=e=>this.end(e,true);
    window.addEventListener('blur',()=>this.cancel());
    canvas.onpointerleave=()=>{ if(!this.down)this.hover(); };
    canvas.ondblclick=e=>this.double(e);
    canvas.oncontextmenu=e=>this.context(e);
    canvas.addEventListener('wheel',e=>this.wheel(e),{passive:false});
    this.scrollbar(this.horiz,false);
    this.scrollbar(this.vert,true);
    new ResizeObserver(()=>this.resize()).observe(canvas);
    this.resize();
  }
  get height(){return this.h-this.ruler-this.laneHeight;}
  get top(){return this.center+this.height/this.row/2;}
  get pianoGutter(){return bound(36+(this.w-430)*.2,36,50);}
  // Ease between the two screen densities instead of dropping eight beats
  // in one frame as a drawer passes the old 430 px breakpoint.
  autoScale(span){
    const beats=bound(8+(this.w-330)*.08,8,this.w>=700?20:16);
    return bound((this.w-this.gutter-10)/Math.min(beats,span),3,160);
  }
  get visible(){return (this.w-this.gutter)/this.ppb;}
  get total(){return Math.max(Math.max(this.s.length,this.s.p.range?.end||0,this.s.p.chords?.at(-1)?.end||0)+Project.bar(this.s.p)*2,this.s.beat+4,this.visible*1.2,32);}
  x(beat){return this.gutter+(beat-this.left)*this.ppb;}
  get pitchCount(){return this.pitches?.length||128;}
  y(pitch,track=this.s.current){
    if(this.parts?.on)return this.parts.y(pitch,track);
    const idx=this.pitchIndex?this.pitchIndex[pitch]:pitch;
    return idx<0?-1e4:this.ruler+(this.top-idx-.5)*this.row;
  }
  setPitchView(name,value){
    if(this.down)this.cancel();
    Motion.lane(this,()=>{
      if(name==='fold'){
        this.fold=value;this.rowsFor=null;this.updatePitches();
        $('grid').classList.toggle('fold',value);
      }else{
        this[name]=value;
        if(name==='scaleLock' && value)this.highlight=true;
      }
      $('grid').title=(this.fold?'已折叠音高 · ':'')+(this.scaleLock?'调内吸附 · ':'')+'网格与量化';
      $('grid').classList.toggle('tonal',this.scaleLock||this.highlight);
      this.draw();
    });
  }
  updatePitches(){
    if(this.down || this.rowsFor===this.s.timeline)return;
    this.rowsFor=this.s.timeline;
    if(!this.fold && !this.pitches)return;
    const used=new Set();
    if(this.fold)for(const [n,t] of this.s.owners)if(t.visible)used.add(n.midiNote);
    const pitches=used.size?[...used].sort((a,b)=>a-b):null;
    if(pitches?.join()===this.pitches?.join())return;
    if(!this.pitches)this.fullRows={center:this.center,row:this.row,fitSpan:this.fitSpan};
    this.pitches=pitches;this.pitchIndex=null;
    if(pitches){
      this.pitchIndex=new Int16Array(128).fill(-1);
      pitches.forEach((n,i)=>this.pitchIndex[n]=i);
      this.center=(pitches.length-1)/2;
      this.fitSpan=pitches.length;
      this.row=bound(this.height/pitches.length,1,32);
    }else if(this.fullRows){Object.assign(this,this.fullRows);}
  }
  inputPitch(raw,alt,direction=1,beat=this.s.beat){
    if(!this.scaleLock || alt || this.pitches || Project.events.kit(this.s.current))return raw;
    return Creative.snapPitch(raw,this.s.clock.signature(beat).key,direction);
  }
  resize(){
    const ratio=Math.min(devicePixelRatio||1,2);
    const oldW=this.w,oldH=this.h;
    this.w=this.canvas.clientWidth;
    this.h=this.canvas.clientHeight;
    if(!this.w || !this.h)return;
    this.gutter=this.parts?.on?this.parts.gutter:this.pianoGutter;
    const width=Math.round(this.w*ratio),height=Math.round(this.h*ratio);
    const sizing=Motion.sizing(),sliding=sizing || Motion.docking();
    if((!sliding || !this.canvas.width) && this.canvas.width!==width)this.canvas.width=width;
    // Reuse the current texture through the short rack reveal. Backing
    // pixels are replaced once at rest instead of reallocating every frame.
    if(!this.canvas.height || !sizing && !$('effects').classList.contains('rackSliding')){
      if(this.canvas.height!==height)this.canvas.height=height;
    }
    this.ctx.setTransform(this.canvas.width/this.w,0,0,this.canvas.height/this.h,0,0);
    this.laneHeight=this.lane?(Lanes.custom()?bound(Math.round(this.h*.24),64,130):bound(Math.round(this.h*.16),36,72)):0;
    // Vertical changes must not reset left to beat zero or reselect a new
    // pitch span while the playhead is following a later section.
    if(sliding && oldW && (sizing || oldH===this.h)){
      if(sizing && this.fitSpan && this.height>0)this.row=bound(this.height/this.fitSpan,Math.max(1,this.height/128),this.pitches?32:20);
      // Resizing a side panel cannot change the pitch range. In particular,
      // do not scan every note of a large imported score every frame.
      if(this.auto)this.ppb=this.autoScale(this.autoSpan||16);
      this.draw();
    }else if(this.auto && (!oldH || !oldW || oldW!==this.w)){
      const anchor=this.left;
      this.fit(false,anchor);
    }else{
      if(this.fitSpan && this.height>0)this.row=bound(this.height/this.fitSpan,Math.max(1,this.height/128),this.pitches?32:20);
      this.draw();
    }
  }
  fit(full=false,anchor=0){
    if(!this.w||!this.h){this.auto=true;return;}
    this.left=anchor;
    if(full && this.parts?.on)this.parts.fit();
    this.updatePitches();
    const bar=Project.bar(this.s.p);
    const span=Math.max(8,Math.ceil(Math.max(this.s.length,this.s.p.range?.end||0,this.s.p.chords?.at(-1)?.end||0)/bar)*bar || 16);
    this.autoSpan=span;
    this.ppb=full?bound((this.w-this.gutter-10)/span,.001,160):this.autoScale(span);
    let lo=127,hi=0;
    for(const t of this.s.p.tracks)if(t.visible && !Project.events.kit(t)) for(const n of t.notes){
      lo=Math.min(lo,n.midiNote);hi=Math.max(hi,n.midiNote);
    }
    this.auto=!full;this.fitSpan=0;
    if(this.s.owners.size){
      let allLow=127,allHigh=0;
      for (const [n,t] of this.s.owners) if(t.visible){allLow=Math.min(allLow,n.midiNote);allHigh=Math.max(allHigh,n.midiNote);}
      if(full || lo>hi || this.height/(allHigh-allLow+3)>=6.7){lo=allLow;hi=allHigh;}
    }
    if(this.pitches){
      this.center=(this.pitchCount-1)/2;
      this.fitSpan=this.pitchCount;
      this.row=bound(this.height/this.pitchCount,1,32);
      this.draw();return;
    }
    if(lo>hi){lo=52;hi=71;}
    this.center=(hi+lo)/2;
    this.fitSpan=hi-lo+3;
    this.row=bound(this.height/this.fitSpan,Math.max(1,this.height/128),20);
    this.draw();
  }
  focusTrack(t){
    if(this.parts?.on){this.parts.focus(t);this.draw();return;}
    this.updatePitches();
    const values=t.notes.map(n=>n.midiNote).sort((a,b)=>a-b);
    const pitch=values.length?values[values.length>>1]:Project.events.kit(t)?42:60;
    if(this.y(pitch)<this.ruler || this.y(pitch)>this.h-this.laneHeight-this.row) {
      if(!this.pitches || this.pitchIndex[pitch]>=0)this.center=this.pitches?this.pitchIndex[pitch]:pitch;
      this.auto=false;
    }
    this.draw();
  }
  zoom(factor,vertical=false,point){
    this.auto=false;
    if(vertical && this.parts?.on)this.parts.zoom(factor,point);
    else if(vertical){
      this.fitSpan=0;
      const fromCenter=point?(this.ruler+this.height/2-point.y):0;
      const ref=this.center+fromCenter/this.row;
      this.row=bound(this.row*factor,Math.max(3,this.height/128),36);
      this.center=ref-fromCenter/this.row;
    }else{
      const origin=point?point.x:this.gutter;
      const ref=this.left+(origin-this.gutter)/this.ppb;
      this.ppb=bound(this.ppb*factor,.001,750);
      this.left=ref-(origin-this.gutter)/this.ppb;
      if(point && (this.s.beat<this.left || this.s.beat>this.left+this.visible))this.camera.hold(this.s);
    }
    this.draw();
  }
  scrollbar(box,vertical){
    let start;
    box.onpointerdown=e=>{
      if(!vertical)this.camera.hold(this.s);
      const r=box.getBoundingClientRect(), length=vertical?r.height:r.width;
      const pos=vertical?e.clientY:e.clientX;
      if(e.isTrusted)box.setPointerCapture(e.pointerId);
      if(e.target===box) {
        const f=(pos-(vertical?r.top:r.left))/length;
        if(vertical && this.parts?.on)this.parts.scroll(f*this.parts.total-this.height/2);
        else if(vertical)this.center=this.pitchCount-1-f*this.pitchCount;
        else this.left=this.total*f-this.visible/2;
        this.draw();
      }
      this.auto=false;
      start={pos,length,center:this.center,left:this.left,total:this.total,offset:this.parts?.offset};
    };
    box.onpointermove=e=>{
      if(!start)return;
      const delta=((vertical?e.clientY:e.clientX)-start.pos)/start.length;
      if(vertical && this.parts?.on)this.parts.scroll(start.offset+delta*this.parts.total);
      else if(vertical)this.center=start.center-delta*this.pitchCount;
      else this.left=start.left+delta*start.total;
      this.draw();
    };
    box.onpointerup=box.onpointercancel=()=>start=null;
  }
  draw(){
    if(this.suspended || !this.w || !this.h)return;
    this.sheet.ready=false;
    this.updatePitches();
    this.parts?.on && this.parts.layout();
    this.left=bound(this.left,0,Math.max(0,this.total-this.visible));
    if(this.canScroll())this.scrollScene();
    else{
      if(!this.s.running && this.sheet.source.width>1)this.sheet.clear();
      this.plot();
      this.bars();
    }
    this.cursor();
    this.scoreEditor?.sync();
  }
  canScroll(){
    return this.s.running && !this.down && !Motion.sizing() && !Motion.docking() &&
      this.canvas.width>0 && this.canvas.height>0 && this.canvas.width<12000;
  }
  scrollScene(){
    const {ctx:c,s,gutter:g,sheet}=this;
    if(!sheet.contains(this.left,this.ppb) || sheet.timeline!==s.timeline || this.highlight && sheet.key!==s.key){
      // A view object isolates the overdraw width from the actual zoom,
      // scrollbar range and pointer geometry. Its pitch index is shared.
      sheet.render(this.canvas,this.w,this.h,this.left,this.ppb,(ctx,w)=>{
        const view=Object.create(this);
        Object.assign(view,{ctx,w,baking:true,playKeys:new Set(),playNotes:null});
        view.plot();
        this.notes=view.notes;this.stems=view.stems;this.curvePlot=view.curvePlot;this.handles=view.handles;
        this.center=view.center;
      });
      sheet.timeline=s.timeline;sheet.key=s.key;
    }
    sheet.show(c,this.left,g);
    this.sounding();
    this.bars();
    this.lightDirty=false;
  }
  sounding(){
    const {ctx:c,s,gutter:g,w,ruler:r}=this,active=s.current;
    const parts=this.parts?.on?this.parts:null;
    const line=(x,y,xx,yy,color)=>{
      c.fillStyle=color;c.fillRect(Math.floor(x),Math.floor(y),Math.max(1,xx-x),Math.max(1,yy-y));
    };
    const lit=new Set();
    c.save();c.beginPath();c.rect(0,r,w,this.height);c.clip();
    const key=(t,pitch)=>{
      const part=parts?.byTrack.get(t);
      if(parts && !part?.visible)return;
      const y=this.y(pitch,t),row=part?.row||this.row;
      if(!Number.isFinite(y) || y+row<r || y>r+this.height)return;
      const id=parts?part.i*128+pitch:pitch;
      if(lit.has(id))return;
      lit.add(id);
      const keys=parts?parts.keys:g;
      const tone=NoteInk.tint(t.color);
      c.fillStyle=tone.ice+'12';c.fillRect(g,y,w-g,row);
      c.fillStyle=tone.ice;c.fillRect(g-keys,Math.floor(y),keys-1,Math.max(1,Math.floor(y+row)-Math.floor(y)-1));
      if(!parts || row>=9){
        c.fillStyle='#121927';c.font='600 '+bound(Math.floor(row*.77),9,12)+'px ui-monospace, monospace';
        c.textAlign='center';c.textBaseline='middle';
        c.fillText(Project.noteName(pitch),g-keys*.5,y+row*.5,keys-2);
      }else{c.fillStyle=tone.body;c.fillRect(0,y,4,row);}
    };
    for(const {track,pitch,linked} of s.live.values())if(!linked)key(track,pitch);
    if(this.playNotes)for(const n of this.playNotes){
      const t=s.owners.get(n);
      if(t?.visible)key(t,n.midiNote);
    }
    c.beginPath();c.rect(g,r,w-g,this.height);c.clip();
    if(this.playNotes)for(const n of this.playNotes){
      const t=s.owners.get(n),part=parts?.byTrack.get(t);
      if(!t?.visible || parts && !part?.visible || n.startTime>this.left+this.visible || n.endTime<this.left)continue;
      const x=this.x(n.startTime),y=this.y(n.midiNote,t),row=part?.row||this.row;
      if(y+row<r || y>r+this.height)continue;
      const width=Math.max(4,(n.endTime-n.startTime)*this.ppb-1.6);
      const lane=s.automation.lanes.get(t);
      const focus=t===active && this.lane && ['cc','pressure','poly'].includes(Lanes.active.type)?Lanes.active:undefined;
      this.glyph(c,n,t,x,y,width,row,parts,active,s.selected.has(n),1,lane,focus,NoteInk.tint(t.color),line);
    }
    c.restore();
    if(this.lane && !Lanes.custom() && this.playNotes?.size){
      c.fillStyle='#fff';
      for(const n of this.playNotes){
        const x=this.x(n.startTime)+2;
        if(x<g || x>w || (!s.selected.has(n) && s.owners.get(n)!==active))continue;
        c.beginPath();c.arc(x,this.h-4-(this.laneHeight-10)*n.velocity/127,3,0,Math.PI*2);c.fill();
      }
    }
  }
  plot(){
    this.updatePitches();
    const {s,ctx:c,w,h,row,gutter:g,ruler:r}=this;
    if(!w || !h)return;
    const bottom=h-this.laneHeight;
    const parts=this.parts?.on?this.parts:null;
    parts?.layout();
    if(!this.baking)this.left=bound(this.left,0,Math.max(0,this.total-this.visible));
    const half=this.height/row/2;
    const count=this.pitchCount;
    this.center=half*2>=count?(count-1)/2:bound(this.center,half-.5,count-.5-half);
    c.fillStyle='#18191d';c.fillRect(0,0,w,h);
    c.textAlign='center';c.textBaseline='middle';
    const line=(x,y,xx,yy,color)=>{
      c.fillStyle=color;c.fillRect(Math.floor(x),Math.floor(y),Math.max(1,xx-x),Math.max(1,yy-y));
    };
    c.save();
    c.beginPath();c.rect(0,r,w,this.height);c.clip();
    const ranges=[];
    if(this.highlight && (parts || !Project.events.kit(s.current))){
      const keys=s.clock.keys;
      for(let j=Math.max(0,Project.events.upper(keys,this.left)-1);j<keys.length;j++){
        const left=Math.max(g,Math.round(this.x(keys[j].beat)));
        if(left>=w)break;
        const right=j+1<keys.length?Math.min(w,Math.round(this.x(keys[j+1].beat))):w;
        if(right>left)ranges.push({scale:Creative.scale(keys[j].key),left,right});
      }
    }
    const current=ranges.length?Creative.scale(s.key):null;
    if(parts)parts.draw(c,ranges,this);
    else for(let i=Math.min(count-1,Math.ceil(this.top));i>=Math.max(0,this.top-2*half-1);i--){
      const pitch=this.pitches?this.pitches[i]:i;
      const y=Math.floor(this.y(pitch)),end=Math.floor(this.ruler+(this.top-i+.5)*row);
      const black=[1,3,6,8,10].includes(pitch%12), natural=pitch%12===0;
      const hot=this.hotPitch===pitch, sounding=this.playKeys.has(pitch);
      c.fillStyle=black?'#101114':'#141518';c.fillRect(g,y,w,end-y);
      for(const {scale,left,right} of ranges)if(scale.pcs.has(pitch%12)){
        c.fillStyle=scale.root===pitch%12?'#b295ff22':'#a5baff0c';c.fillRect(left,y,right-left,end-y);
      }
      if(hot || sounding){c.fillStyle=hot?'#60dbff14':'#66eaca0f';c.fillRect(g,y,w,end-y);}
      c.fillStyle=hot||sounding?'#b9eddf':black?'#191a1f':'#212228';
      c.fillRect(0,y,g-1,end-y-1);
      if(current?.pcs.has(pitch%12)){
        c.fillStyle=current.root===pitch%12?'#c3b4ff':'#9086bf';c.fillRect(0,y,3,end-y);
      }
      if(natural)line(g,end-1,w,end-1,'#2a2b31');
      if(natural || hot || sounding || (row>12 && (this.pitches || !black))) {
        c.font=(natural?'600 ':'')+bound(Math.floor(row*.77),9,12)+'px ui-monospace, monospace';
        c.fillStyle=hot||sounding?'#11232b':natural?'#f2f5fa':'#aeb4be';
        c.fillText(Project.noteName(pitch),g/2,(y+end)/2);
      }
    }
    c.restore();
    c.fillStyle='#191a1f';c.fillRect(0,0,w,r-1);
    c.fillStyle='#16171b';c.fillRect(0,bottom,w,h-bottom);
    const map=s.clock;
    let minor=s.snap?s.step:.25;
    while(minor*this.ppb<8) minor*=2;
    const lines=(every,fn)=>{
      const stride=Math.max(1,Math.ceil(3/(every*this.ppb)));
      for(let k=Math.ceil(this.left/every/stride)*stride;k*every<=this.left+this.visible+.0001;k+=stride)fn(this.x(k*every),k);
    };
    lines(minor,x=>line(x,r,x,h,s.snap?'#ffffff0b':'#ffffff04'));
    const endBeat=this.left+this.visible,numbers=[];
    for(let mi=Math.max(0,Project.events.upper(map.meters,this.left)-1);mi<map.meters.length;mi++){
      const m=map.meters[mi];
      if(m.beat>endBeat)break;
      const end=Math.min(m.until-1e-8,endBeat+1e-8);
      const first=Math.max(0,Math.ceil((this.left-m.beat)/m.unit));
      if(m.unit*this.ppb>=4)for(let k=first;m.beat+k*m.unit<=end;k++){
        const x=this.x(m.beat+k*m.unit);
        line(x,r-4,x,h,'#ffffff0b');
        const part=k%(m.beatsPerMeasure||4);
        if(m.unit*this.ppb>50 && part)numbers.push({x,text:String(part+1)});
      }
      TimelineFollow.bars(m,this.left,endBeat,this.ppb,(beat,number,label)=>{
        const x=this.x(beat);
        line(x,r-7,x,h,'#373840');
        if(label)numbers.push({x,text:String(number),bar:true});
      });
    }
    c.fillStyle='#191a1f';c.fillRect(0,0,w,this.band);
    c.font='bold 9px ui-monospace,monospace';c.fillStyle='#8c91a7';c.fillText('A–B',g/2,this.band/2);
    const range=this.down?.range || s.p.range;
    if(range){
      const a=this.x(range.start),b=this.x(range.end),active=s.loop || this.down?.range;
      c.save();c.beginPath();c.rect(g,0,w-g,h);c.clip();
      c.fillStyle=active?'#a494ff0d':'#ffffff04';c.fillRect(a,this.band,b-a,h);
      c.fillStyle=active?'#bcadff':'#5e6377';c.fillRect(a,0,b-a,this.band);
      for(const x of [a,b])line(x,this.band,x,h,active?'#b7a6ff75':'#ffffff24');
      c.fillStyle='#1a1928';c.textAlign='center';
      if(b-a>24){c.fillText('A',a+8,7);c.fillText('B',b-8,7);}
      if(b-a>138)c.fillText(I18n.t(formatted(range.end-range.start)+' 拍'),(a+b)/2,7);
      c.restore();
    }else{
      for(let x=g;x<w;x+=6)line(x,7,x+2,8,'#34353e');
    }
    Sections.draw(this);
    Lanes.ruler(this,numbers);
    if(this.lane && !Lanes.custom()){
      line(0,bottom,w,bottom,'#434751');
      c.fillStyle='#9da5b2';c.fillText('127',g/2,bottom+11);c.fillText('0',g/2,h-11);
      line(g,bottom+this.laneHeight/2,w,bottom+this.laneHeight/2,'#ffffff12');
    }
    this.notes=[];
    this.stems=[];
    const active=s.current;
    const anySolo=s.p.tracks.some(t=>t.visible&&t.solo);
    const available=parts && s.trackView?s.trackView.tracks:s.p.tracks;
    const tracks=available.filter(t=>t.visible && t!==active);
    if(active.visible && available.includes(active))tracks.push(active);
    c.save();c.beginPath();c.rect(g,r,w-g,this.height);c.clip();
    for(const t of tracks) {
      const part=parts?.byTrack.get(t);
      // A selected track may have velocity stems visible below the grid
      // even when its pitch lane has been scrolled out of view.
      const showStems=this.lane && !Lanes.custom();
      if(parts && !part?.visible && !showStems)continue;
      const row=part?.row??this.row;
      const fade=this.hotTrack && this.hotTrack!==t;
      const silent=s.p.folders?.length?!s.audible(t):t.mute || (anySolo && !t.solo) || t.level===0;
      const dim=fade?.32:silent?.45:1;
      const lane=s.automation.lanes.get(t),tone=NoteInk.tint(t.color);
      const focus=t===active && this.lane && ['cc','pressure','poly'].includes(Lanes.active.type)?Lanes.active:undefined;
      const moving=this.down && ['move','left','right'].includes(this.down.type);
      const to=this.left+this.visible;
      const entries=moving?t.notes:s.visibleNotes(t,this.left,to);
      for(const n of entries) {
        if(n.endTime<this.left || n.startTime>this.left+this.visible)continue;
        const x=this.x(n.startTime),y=this.y(n.midiNote,t);
        const width=Math.max(4,(n.endTime-n.startTime)*this.ppb-1.6);
        const chosen=s.selected.has(n);
        if(showStems && (t===active || chosen))this.stems.push({x:x+2,y:h-4-(this.laneHeight-10)*n.velocity/127,t,n});
        if(y+row<r || y>bottom)continue;
        this.notes.push({x,y,width,n,t,row});
        this.glyph(c,n,t,x,y,width,row,parts,active,chosen,dim,lane,focus,tone,line);
      }
    }
    c.restore();
    this.chordLane?.overlay(this);
    if(this.lane && Lanes.custom())Lanes.draw(this);
    for(const {x,y,n,t} of this.stems){
      if(x<g)continue;
      c.fillStyle=s.selected.has(n)?'#ffd352':t.color;
      c.globalAlpha=.68;c.fillRect(x-1.5,y,3,h-y-3);
      c.globalAlpha=1;c.beginPath();c.arc(x,y,this.hotNote===n?4:3,0,Math.PI*2);c.fill();
      if(this.playNotes?.has(n)){c.fillStyle='#fff';c.fill();}
      if(this.hotNote===n){c.strokeStyle='#fff';c.lineWidth=1;c.stroke();}
    }
    if(this.down?.type==='ramp'){
      const {point:a,now:b,curve}=this.down;
      c.save();c.beginPath();c.rect(g,bottom,w-g,h-bottom);c.clip();
      c.beginPath();c.moveTo(a.x,a.y);
      for(let k=1;k<=40;k++)c.lineTo(a.x+(b.x-a.x)*k/40,a.y+(b.y-a.y)*(k/40)**curve);
      c.strokeStyle='#fff1b7';c.lineWidth=1.5;c.stroke();c.restore();
    }
    if(this.down?.type==='box'){
      const {point:a,now:b}=this.down;
      c.fillStyle='#54d8ff3d';c.strokeStyle='#5bdefa';
      c.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);c.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
  }
  glyph(c,n,t,x,y,width,row,parts,active,chosen,dim,lane,focus,tone,line){
    const s=this.s;
    const prominent=parts || t===active || chosen || this.hotTrack===t;
    const space=prominent?.68:Math.min(row*.31,2.8);
    const height=Math.max(2,(row-space)*NoteInk.weight(n.velocity));
    const profile=NoteInk.read(lane,n,focus);
    const first=profile.points[0],cy=y+row*.5,left=x+.8;
    const at=b=>(b-n.startTime)*width/(n.endTime-n.startTime);
    const release=n.tail?at(Project.events.keyUp(n)):Infinity;
    const drawLine=width>=9 && height>=3.2 && (profile.bent||profile.focused||profile.accent);
    const shaped=width>=6 && (profile.changing || n.tail);
    const points=drawLine||shaped?NoteInk.project(profile,at,width,release):null;
    const body=Math.max(2,height*NoteInk.width(first.gain)),inset=(row-body)*.5;
    const round=Math.min(3.5,body*.34);
    if(shaped)NoteInk.path(c,points,0,left,cy,height,round);
    else{c.beginPath();c.roundRect(left,y+inset,width,body,round);}
    const intensity=n.muted?.085:NoteInk.opacity(n.velocity)*(.62+.38*Math.sqrt(first.gain))*(prominent?1:.76);
    c.globalAlpha=dim*(this.down?.type==='hold' && n===this.down.n ? .6 : intensity);
    c.fillStyle=tone.body;c.fill();
    c.globalAlpha=dim;
    if(this.hotTrack===t){c.lineWidth=1.6;c.strokeStyle=t.color;c.stroke();}
    if(this.hotNote===n && !s.selected.size){c.fillStyle='#ffffff32';c.fill();}
    c.lineWidth=chosen?1.5:1;
    c.strokeStyle=chosen?'#ffd352':this.hotNote===n?'#ffffffcc':tone.ice+(n.muted?'38':'59');
    c.stroke();
    const sounding=this.playNotes?.has(n);
    if(sounding){
      c.fillStyle=tone.ice+'ac';c.fill();
      c.strokeStyle=tone.ice;c.lineWidth=1.25;c.stroke();
    }
    if(n.tail && release<width){
      c.save();c.clip();c.fillStyle='#13141a9c';c.fillRect(left+release,y,width-release,row);
      if(!drawLine)line(left+release,cy,left+width,cy,t.color);
      c.restore();
    }
    if(drawLine && !n.muted)NoteInk.lines(c,profile,points,0,left,cy,height,dim);
    if(n.muted)line(left,cy,left+width,cy+1,'#f6f6fc99');
    if(chosen && s.selected.size===1 && width>=10){
      if(row>=9){
        c.beginPath();
        for(const px of [x+.8,x+width+.8])for(const py of [y+inset,y+row-inset]){
          c.moveTo(px+2.5,py);c.arc(px,py,2.5,0,Math.PI*2);
        }
        c.fillStyle='#141518';c.fill();c.strokeStyle='#ffd352';c.lineWidth=1.3;c.stroke();
      }else{
        c.fillStyle='#ffd352';
        c.fillRect(x-1,y-1,4,4);c.fillRect(x+width-1,y-1,4,4);
      }
    }
    if(n.velocity>100 && !n.muted && width>5 && body>3){
      c.fillStyle='#ffffffaa';
      c.fillRect(x+2,cy-body*.5+.55,Math.max(0,Math.min(release,width)-3)*(n.velocity-100)/27,Math.min(1.6,height*.2));
    }
    if(row>=13 && width>27 && (!drawLine || !profile.bent && !profile.focused) && release>=24) {
      c.fillStyle=intensity<.55?'#e6f4ff':'#0f1a23';c.textAlign='left';c.font='600 '+Math.min(12,Math.max(8,Math.floor(body*.78)))+'px ui-monospace,monospace';
      c.fillText(Project.noteName(n.midiNote),x+5,y+row*.53);
    }
  }
  bars(){
    const {s,gutter:g,ruler:r}=this,parts=this.parts?.on?this.parts:null;
    const half=this.height/this.row/2,count=this.pitchCount;
    this.horiz.style.left=g+'px';
    this.vert.style.top=r+'px';this.vert.style.bottom=this.laneHeight+'px';
    const xBar=this.horiz.firstElementChild.style,yBar=this.vert.firstElementChild.style;
    xBar.width=100*this.visible/this.total+'%';xBar.left=100*this.left/this.total+'%';
    if(parts){
      const total=Math.max(parts.total,this.height,1);
      yBar.height=100*this.height/total+'%';yBar.top=100*parts.offset/total+'%';
    }else{
      yBar.height=Math.min(100,200*half/count)+'%';yBar.top=Math.max(0,100*(count-.5-this.top)/count)+'%';
    }
  }
  cursor(beat=this.s.beat){
    const x=this.x(beat);
    this.chordLane?.paint();
    this.chordLane?.follow(beat,x);
    if(this.lane && Lanes.custom())Lanes.follow(this,beat);
    this.head.hidden=x<this.gutter || x>this.w;
    this.head.style.transform='translateX('+x+'px)';
  }
  follow(beat=this.s.beat,now=performance.now()){
    if(this.suspended || !this.w || !this.h)return;
    const reduced=!Motion.enabled();
    const next=this.camera.step(this.s,beat,this.left,this.visible,now,!!this.down,reduced);
    this.camera.indicate(document.getElementById('returnHead'),reduced);
    const changed=Math.abs(next-this.left)>1e-7;
    if(changed)this.left=next;
    if(changed || this.lightDirty){
      if(this.canScroll())this.scrollScene();
      else{this.lightDirty=false;this.draw();}
    }
    this.cursor(beat);
  }
  point(e){
    const rect=this.canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)*this.w/rect.width,y=(e.clientY-rect.top)*this.h/rect.height;
    const beat=Math.max(0,this.left+(x-this.gutter)/this.ppb);
    if(this.parts?.on)return {x,y,beat,alt:e.altKey,...this.parts.point(x,y)};
    const raw=Math.round(this.top-(y-this.ruler)/this.row);
    const idx=bound(raw,0,this.pitchCount-1);
    return {x,y,beat,
      pitch:this.pitches?this.pitches[idx]:idx,blank:!!this.pitches && idx!==raw,alt:e.altKey};
  }
  hit(p){
    if(p.y>=this.h-this.laneHeight && this.lane){
      if(Lanes.custom())return;
      let closest,dist=Infinity;
      for(const stem of this.stems){
        const x=this.x(stem.n.startTime)+2,dx=Math.abs(x-p.x);
        if(dx>8)continue;
        const d=dx*2+Math.abs(stem.y-p.y);
        if(d<=dist){closest={...stem,x};dist=d;}
      }
      return closest;
    }
    if(p.x<this.gutter || p.y<this.ruler)return;
    for(let k=this.notes.length-1;k>=0;k--){
      const a=this.notes[k],x=this.x(a.n.startTime);
      if(p.x>=x && p.x<=x+a.width+1 && p.y>=a.y && p.y<a.y+a.row)return {...a,x};
    }
  }
  hover(p,hit,info){
    const curve=p && (Lanes.inside(this,p)||this.down?.type==='curve');
    const n=hit?.n, part=p?.part?.t;
    const pitch=p && !curve?(n?.midiNote ?? (p.label||p.blank?undefined:p.pitch)):undefined;
    if(!curve && this.hotEvent){this.hotEvent=null;this.draw();}
    this.preview.hidden=!(p && !p.blank && !n && !this.down && p.x>=this.gutter);
    if(!this.preview.hidden)this.preview.style.transform='translateX('+p.x+'px)';
    if(pitch!=null && !curve && !n && !this.s.selected.size){
      const b=p.beat, bar=this.s.clock.locate(b).bar;
      document.getElementById('selection').textContent=I18n.t(Project.noteName(pitch)+' · '+this.s.clock.seconds(b).toFixed(2)+' s · '+formatted(b)+' 拍 · 第 '+bar+' 小节');
    }else if(!p && this.hotPitch!=null)this.s.change('hover');
    if(this.hotPitch!==pitch || this.hotNote!==n || this.hotPart!==part){
      this.hotPart=part;
      this.hotPitch=pitch;
      this.hotNote=n;
      this.onHover(pitch,hit?.t||part);
      this.draw();
    }
    this.hint.hidden=!info;
    if(info){
      // Position the tooltip after translating it, with its final rendered width.
      const text=I18n.t(info);
      if(this.hint.textContent!==text)this.hint.textContent=text;
      this.hint.style.transform='translate('+Math.max(2,Math.min(this.w-this.hint.offsetWidth-6,p.x+14))+'px,'+
        (p.y<44?p.y+19:p.y-34)+'px)';
    }
  }
  rulerPointer(p,seek=false){
    const beat=seek?this.s.quantize(p.beat):p.beat;
    if(seek)this.s.seek(beat,{jump:true});
    if(p.x<this.gutter)return this.hover();
    this.hover({x:p.x,y:this.ruler-15,blank:true},null,Lanes.rulerHint(this,beat));
  }
  info(n,beat=n.startTime){
    const label=Project.noteName(n.midiNote)+'  ·  '+(+n.startTime.toFixed(3))+' → '+(+n.endTime.toFixed(3))+' 拍  ·  力度 '+n.velocity;
    const lane=this.s.automation.lanes.get(this.s.owners.get(n));
    const part=this.s.keyParts?.get(n);
    if(!NoteInk.active(lane,n)&&n.midi2?.velocity==null)return label;
    const at=bound(beat,n.startTime,n.endTime-1e-9);
    const state=NoteInk.at(lane,n,at),details=n.expression?['MPE']:[];
    const point=NoteInk.capture(state,n.midiNote,at,Lanes.active);
    if(part?.from!=null)details.push((part.source!=null?'CC84 ':'CC65 ')+Project.noteName(part.from)+' → '+Project.noteName(n.midiNote)+' '+Math.round(part.time*1000)+' ms');
    if(n.midi2?.velocity!=null)details.push('16 bit '+MPE.velocity(n));
    else if(part?.low!=null)details.push('14 bit '+(n.velocity*128+part.low));
    if(point.bend)details.push('PB '+(point.bend>0?'+':'')+Math.round(point.bend*100)+'¢');
    const chosen=this.lane && Lanes.active.type==='cc'?Lanes.active.number:null;
    for(const id of new Set([chosen,7,11]))if(id!=null && id!==84 && id!==88 && state.cc[id]!=null)details.push('CC'+id+' '+(+state.cc[id].toFixed(2)));
    if(this.lane && ['pressure','poly'].includes(Lanes.active.type) && point.value!=null)details.push('AT '+(+point.value.toFixed(2)));
    return details.length?[I18n.t(label),...details].join(' · '):label;
  }
  context(e){
    e.preventDefault();
    if(this.s.recording || this.down)return;
    const p=this.point(e), h=this.hit(p);
    if(p.y<this.ruler)return loopMenu(e);
    if(Lanes.inside(this,p))return Lanes.context(this,p,e);
    if(p.part && p.part.t!==this.s.current)this.s.choose(p.part.i,!h || !this.s.selected.has(h.n));
    if(h && !this.s.selected.has(h.n)){
      this.s.selected=new Set([h.n]);this.s.choose(this.s.p.tracks.indexOf(h.t),false);
    }
    this.hover();
    this.onMenu(e,p.beat);
  }
  wheel(e){
    e.preventDefault();
    const p=this.point(e), h=this.hit(p),s=this.s;
    if(this.down)return;
    if(e.ctrlKey||e.metaKey){
      // The legacy roll used a 10% time step, or a 50 px change over all
      // 128 pitches with Shift. Keep the position under the pointer fixed.
      const direction=-Math.sign(e.deltaY);
      const factor=e.shiftKey && !this.parts?.on?1+direction*50/(128*this.row):1.1**direction;
      this.zoom(factor,e.shiftKey,p);
    }
    else if(Lanes.inside(this,p) && !s.recording && !e.shiftKey && e.deltaY && !e.deltaX)return Lanes.wheel(this,p,e);
    else if(h && s.selected.has(h.n) && !s.recording && e.deltaY && Math.abs(e.deltaY)>=Math.abs(e.deltaX)){
      s.setVelocity(-Math.sign(e.deltaY)*5,true,e.shiftKey);
      let min=127,max=0;
      for(const n of s.selected){min=Math.min(min,n.velocity);max=Math.max(max,n.velocity);}
      this.hover(p,h,(s.selected.size>1?s.selected.size+' 音 · ':'')+'力度 '+(min===max?min:min+'–'+max));
      return;
    }
    else{
      this.auto=false;
      if(e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY)){
        this.camera.hold(this.s);this.left+=(e.deltaX||e.deltaY)/this.ppb;
      }
      else if(this.parts?.on){
        const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?this.height:1);
        if(p.part && !p.label && p.x<this.gutter && !p.part.pitches)this.parts.shift(p.part,delta);
        else this.parts.scroll(this.parts.offset+delta);
      }else this.center-=e.deltaY/this.row;
      this.draw();
    }
    this.hover();
  }
  add(p,hold=false){
    const s=this.s, start=s.quantize(p.beat);
    const n={startTime:start,endTime:start+(hold?1/480:s.step),midiNote:this.inputPitch(p.pitch,p.alt,1,start),velocity:s.velocity};
    s.current.visible=true;s.current.notes.push(n);s.selected=new Set([n]);
    return n;
  }
  double(e){
    const p=this.point(e);
    if(Lanes.inside(this,p))return;
    if(p.label && !this.down)return this.parts.fitTrack(p.part.t);
    if(!this.s.recording && p.y<this.band && this.s.p.range){this.s.setRange(null);this.draw();return;}
    if(!this.s.recording && !p.blank && this.tool==='select' && !this.hit(p) && p.x>this.gutter && p.y>this.ruler && p.y<this.h-this.laneHeight){
      if(p.part && p.part.t!==this.s.current)this.s.choose(p.part.i);
      const n=this.add(p);
      this.s.preview(this.s.current,n,.24);
      this.s.commit();
    }
  }
  edge(hit,x){
    const size=Math.min(5,hit.width*.28);
    if(x<hit.x+size)return 'left';
    if(x>hit.x+hit.width-size)return 'right';
    return 'move';
  }
  holdTime(d){
    const elapsed=(performance.now()-d.time)/1000;
    const map=this.s.clock;
    d.n.endTime=Math.max(d.n.startTime+1/480,map.beat(map.seconds(d.n.startTime)+elapsed));
  }
  holdFrame(d){
    if(d!==this.down || d.type!=='hold')return;
    this.holdTime(d);
    this.draw();
    this.hover(d.point,{n:d.n,t:this.s.current},this.info(d.n));
    d.frame=requestAnimationFrame(()=>this.holdFrame(d));
  }
  bandHit(p){
    const range=this.s.p.range;
    if(!range)return 'new';
    const a=this.x(range.start),b=this.x(range.end);
    if(Math.min(Math.abs(p.x-a),Math.abs(p.x-b))<=7)return Math.abs(p.x-a)<Math.abs(p.x-b)?'a':'b';
    return p.x>a && p.x<b?'move':'new';
  }
  begin(e){
    if(e.button!==0 || this.down)return;
    Motion.settleForEditing();
    const s=this.s, p=this.point(e), hit=this.hit(p);
    if(s.recording)return;
    if(e.isTrusted)this.canvas.setPointerCapture(e.pointerId);
    const d=this.down={id:e.pointerId,point:p,now:p,track:s.current,wasVisible:s.current.visible,
      previous:new Set(s.selected),active:s.active};
    this.preview.hidden=true;
    const extend=e.shiftKey || e.metaKey || e.ctrlKey;
    if(p.y<this.ruler && (p.y<this.band || e.shiftKey)){
      d.type='range';d.startRange=s.p.range;d.edge=e.shiftKey?'new':this.bandHit(p);
      if(p.x<this.gutter){this.down=null;loopMenu(e);}
      return;
    }
    if(p.y<this.ruler){
      d.type='seek';return this.rulerPointer(p,true);
    }
    if(p.y>=this.h-this.laneHeight){
      if(p.x<this.gutter){this.down=null;return Lanes.menu(e);}
      if(Lanes.custom())return Lanes.begin(this,d,p,e);
      const stem=hit;
      if((!stem || e.shiftKey) && p.x>=this.gutter){
        d.type='ramp';d.curve=1;
        d.targets=s.selected.size?[...s.selected]:s.visibleNotes(s.current,this.left,this.left+this.visible);
        d.saved=d.targets.map(n=>[n,{velocity:n.velocity}]);return;
      }
      if(stem){
        d.type='velocity';d.n=stem.n;
        if(!s.selected.has(d.n))s.selected=new Set([d.n]);
        d.saved=Array.from(s.selected,n=>[n,{velocity:n.velocity}]);
        this.move(e);
      }
      return;
    }
    if(this.parts?.on){
      if(!p.part){this.down=null;return;}
      if(p.label){
        this.down=null;
        if(p.part.t!==s.current)s.choose(p.part.i);
        return;
      }
      d.track=p.part.t;d.wasVisible=d.track.visible;
      if(d.track!==s.current)s.choose(p.part.i,false);
    }
    if(p.blank && (p.x<this.gutter || ['hold','pencil'].includes(this.tool))){this.down=null;return;}
    if(p.x<this.gutter){
      if(extend){Edits.pitches(s,p.pitch);return;}
      d.type='key';s.noteOn('roll-key',p.pitch);return;
    }
    if(this.tool==='split'){
      if(hit){
        if(!s.selected.has(hit.n))s.selected=new Set([hit.n]);
        Edits.split(s,e.altKey?p.beat:s.quantize(p.beat));
      }
      return;
    }
    if(this.tool==='erase'){
      d.type='erase';
      d.before=s.p.tracks.map(t=>[t,t.notes]);
      if(hit){s.selected=new Set([hit.n]);s.remove(false);this.draw();}
      return;
    }
    if(!hit && this.tool==='hold' && !extend){
      d.type='hold';d.time=performance.now();d.wasVisible=s.current.visible;
      d.n=this.add(p,true);d.off=s.preview(s.current,d.n);
      this.holdFrame(d);
    }else if(!hit && this.tool==='pencil' && !extend){
      d.type='add';d.n=this.add(p);d.off=s.preview(s.current,d.n);
    }else if(hit){
      const {n,t}=hit;
      const wasSelected=s.selected.has(n);
      const copy=e.altKey && e.shiftKey;
      if(extend && !copy){
        if(wasSelected)s.selected.delete(n);else s.selected.add(n);
        s.change('selection');return;
      }
      if(!wasSelected)s.selected.clear();
      d.deselect=wasSelected && !extend;
      s.selected.add(n);
      s.choose(s.p.tracks.indexOf(t),false);
      d.copy=copy;d.type=copy?'move':this.edge(hit,p.x);
      d.n=n;
      d.ref={...n};
      d.saved=[...s.selected].map(note=>[note,{...note}]);
      if(!s.running)s.preview(t,n,.16);
    }else{
      d.type='box';
      if(!extend)s.selected.clear();
      d.saved=new Set(s.selected);
    }
    s.change('selection');
  }
  move(e){
    const p=this.point(e), d=this.down, s=this.s, h=this.hit(p);
    if(!d){
      const piano=p.x<this.gutter || p.y<this.ruler, lane=p.y>=this.h-this.laneHeight;
      if(p.y<this.band){
        const edge=this.bandHit(p);
        this.canvas.style.cursor=edge==='new'?'crosshair':edge==='move'?'grab':'ew-resize';
        return this.hover(p,null,'拖动划定循环 · 双击清除');
      }
      if(Lanes.inside(this,p))return Lanes.hover(this,p);
      if(lane){
        this.canvas.style.cursor=h?'ns-resize':'default';
        return h?this.hover(p,h,Project.noteName(h.n.midiNote)+' · 力度 '+h.n.velocity):this.hover(p,null,'拖出力度渐变 · Alt 弯曲');
      }
      const edge=h && this.edge(h,p.x);
      this.canvas.style.cursor=piano?'pointer':this.tool==='split'?'crosshair':lane?'ns-resize':this.tool==='erase'?'crosshair':h?
        (edge==='left'?'w-resize':edge==='right'?'e-resize':'move'):this.tool!=='select'?'crosshair':'default';
      if(p.y<this.ruler)return this.rulerPointer(p);
      if(this.parts?.on && !p.part)return this.hover();
      if(p.label)return this.hover(p,null,displayTrackName(p.part.t)+' · '+I18n.t('点击选用 · 双击适配音域'));
      if(p.part && p.x<this.gutter && !p.blank)return this.hover(p,null,Project.noteName(p.pitch)+
        (p.part.pitches?' · 点击试听':' · 点击试听 · 滚轮移音域'));
      if(p.blank)return this.hover();
      this.hover(p,h,h?this.info(h.n,p.beat)+(this.chordLane?.hint(h,p.beat)||''):this.tool==='pencil'||this.tool==='hold'?Project.noteName(p.pitch)+' · '+(+p.beat.toFixed(2))+' 拍':null);
      return;
    }
    if(d.id!==e.pointerId)return;
    const a=d.point;
    d.now=p;
    const snap=x=>e.altKey?x:s.quantize(x);
    if(Math.hypot(p.x-a.x,p.y-a.y)>2)d.dragged=true;
    if(d.type==='curve')return Lanes.move(this,d,p,e);
    if(d.type==='hold'){
      if(Math.max(Math.abs(p.x-a.x),Math.abs(p.y-a.y))<=Math.max(3,(a.part?.row??this.row)/2))return;
      cancelAnimationFrame(d.frame);
      d.off();d.off=null;
      s.current.notes=s.current.notes.filter(n=>n!==d.n);
      s.current.visible=d.wasVisible;
      d.n=null;d.type='box';d.saved=new Set();
      this.hover();
    }
    if(d.type==='range'){
      if(!d.dragged)return;
      const b=snap(p.beat),r=d.startRange;
      if(d.edge==='a')d.range={start:bound(b,0,r.end-1/16),end:r.end};
      else if(d.edge==='b')d.range={start:r.start,end:Math.max(b,r.start+1/16)};
      else if(d.edge==='move'){
        const start=Math.max(0,snap(r.start+p.beat-a.beat));
        d.range={start,end:start+r.end-r.start};
      }else{
        const start=Math.min(snap(a.beat),b),end=Math.max(snap(a.beat),b);
        d.range={start,end:Math.max(start+1/16,end)};
      }
      this.draw();return;
    }
    if(d.type==='ramp' && d.dragged){
      const val=y=>bound((this.h-4-y)*127/(this.laneHeight-10),0,127);
      for(const [n,v] of d.saved)n.velocity=v.velocity;
      d.curve=e.altKey?2:1;
      Edits.ramp(d.targets,a.beat,val(a.y),p.beat,val(p.y),d.curve);
      this.hover(p,null,'力度 '+Math.round(val(a.y))+' → '+Math.round(val(p.y)));
    }
    if(d.type==='seek')return this.rulerPointer(p,true);
    if(d.type==='key' && p.pitch!==d.point.pitch){s.noteOff('roll-key');s.noteOn('roll-key',p.pitch);d.point=p;}
    if(d.type==='erase' && h){s.selected=new Set([h.n]);s.remove(false);}
    if(d.type==='velocity'){
      for(const n of s.selected)n.velocity=bound(Math.round((this.h-4-p.y)*127/(this.laneHeight-10)),0,127);
    }
    if(d.type==='box'){
      this.canvas.style.cursor='crosshair';
      const left=Math.min(a.x,p.x),right=Math.max(a.x,p.x),top=Math.min(a.y,p.y),bottom=Math.max(a.y,p.y);
      s.selected=new Set(d.saved);
      for(const obj of this.notes){
        const x=this.x(obj.n.startTime);
        if(x<=right && x+obj.width>=left && obj.y<=bottom && obj.y+obj.row>=top)s.selected.add(obj.n);
      }
    }
    if(d.type==='add' && Math.abs(p.x-a.x)>3) d.n.endTime=Math.max(d.n.startTime+1/64,snap(p.beat));
    if((d.type==='left' || d.type==='right') && d.dragged){
      const left=d.type==='left';
      stretchSelection(d.saved,d.ref,left,snap((left?d.ref.startTime:d.ref.endTime)+p.beat-a.beat),s.p.ppq);
    }
    if(d.type==='move' && d.dragged){
      if(d.copy && !d.cloned){
        d.cloned=true;
        const index=[...s.selected].indexOf(d.n);
        d.before=s.p.tracks.map(t=>[t,t.notes.slice()]);
        const owners=[...s.selected].map(n=>s.owners.get(n));
        Edits.clone(s);
        d.n=[...s.selected][index];d.saved=[...s.selected].map((n,i)=>[n,{...n},owners[i]]);
      }
      const ref=d.ref.startTime;
      let dt=Math.abs(p.x-a.x)>2?snap(ref+p.beat-a.beat)-ref:0, dp=p.pitch-a.pitch;
      for(const [,v] of d.saved){dt=Math.max(dt,-v.startTime);dp=bound(dp,-v.midiNote,127-v.midiNote);}
      if(dp && !this.pitches){
        dp=this.inputPitch(d.ref.midiNote+dp,e.altKey,Math.sign(dp),ref+dt)-d.ref.midiNote;
        for(const [,v] of d.saved)dp=bound(dp,-v.midiNote,127-v.midiNote);
      }
      for(const [n,v] of d.saved){
        Project.events.shiftNote(n,v,dt,s.p);n.midiNote=v.midiNote+dp;
      }
      if(dp!==(d.dp||0) && !s.running)s.preview(s.current,d.n,.12);
      d.dp=dp;
    }
    if(d.n)this.hover(p,{n:d.n,t:s.current},this.info(d.n));
    s.change('selection');
  }
  cancel(){
    if(this.down)this.end({pointerId:this.down.id},true);
  }
  end(e,cancel=false){
    const d=this.down,s=this.s;
    if(!d || d.id!==e.pointerId)return;
    // The last pointermove can be coalesced away during a fast flick. Apply
    // the release coordinates to the same gesture before saving its history.
    if(!cancel && d.type && e.clientX!=null){
      const last=this.point(e);
      if(d.now.x!==last.x || d.now.y!==last.y)this.move(e);
    }
    this.down=null;d.off?.();
    cancelAnimationFrame(d.frame);
    if(d.type==='curve')return Lanes.end(this,d,cancel);
    if(d.type==='key')s.noteOff('roll-key');
    if(cancel){
      if(d.type==='hold' || d.type==='add'){
        d.track.notes=d.track.notes.filter(n=>n!==d.n);
        d.track.visible=d.wasVisible;
      }else if(d.before){
        for(const [track,notes] of d.before)track.notes=notes;
      }else if(Array.isArray(d.saved)){
        for(const [n,v] of d.saved)Object.assign(n,v);
      }
      s.selected=d.previous;
      s.choose(d.active,false);
      this.hover();this.draw();return;
    }
    if(d.type==='move' && d.dragged && s.linkExpression)s.followExpression(d.saved,d.copy);
    if(d.type==='hold')this.holdTime(d);
    if(d.deselect && !d.dragged)s.selected.delete(d.n);
    if(d.type==='box' && Math.hypot(d.now.x-d.point.x,d.now.y-d.point.y)<5){
      s.selected=d.saved;
      s.seek(s.quantize(d.point.beat),{jump:true});
    }
    if(d.type==='range' && d.range)s.setRange(d.range.start,d.range.end);
    else if(d.type==='velocity' || d.type==='ramp')s.commit('',true);
    else if(['hold','add','erase'].includes(d.type) || d.dragged && d.n)s.commit();
    else s.change('selection');
    this.hover();
    this.draw();
  }
}
