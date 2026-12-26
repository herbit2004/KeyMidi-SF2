'use strict';

// All distances are musical beats, independent of frame rate or zoom. A
// quadratic shoulder joins the stationary camera to constant-speed travel
// with matching velocity at both ends. Traversing it twice never adds lag.
class TimelineFollow {
  constructor(){this.reset();}
  reset(){
    this.doc=null;this.manual=false;this.rejoin=null;this.last=null;
    this.beat=0;this.origin=0;this.span=0;this.seekId=null;this.run=false;this.blocked=false;
  }
  static shoulder(x,w){
    return x<=-w?0:x>=w?x:(x+w)**2/(4*w);
  }
  // A handoff carries a beat and its screen position, never the zoom of
  // another editor. A manually browsed range can exclude the playhead.
  static anchor(left,span,beat,gutter,ppb,width,held=false,unit=null){
    if(!(span>0&&ppb>0&&width>0))return null;
    const end=left+span;
    let at=beat;
    if(unit&&unit.start<end&&unit.end>left&&(beat<unit.start||beat>=unit.end||beat<left||beat>end)){
      at=(Math.max(left,unit.start)+Math.min(end,unit.end))/2;
    }else if(held||beat<left||beat>end)at=left+span/2;
    return {beat:at,x:(gutter+(at-left)*ppb)/width,held};
  }
  static land(anchor,gutter,ppb,width,right=0){
    const edge=Math.max(gutter,width-right);
    // Keep a little context around a beat that would fall under piano
    // keys after a change of gutter, particularly in portrait layouts.
    const inset=Math.min(18,(edge-gutter)*.12);
    const px=Math.min(edge-inset,Math.max(gutter+inset,anchor.x*width));
    return Math.max(0,anchor.beat-(px-gutter)/ppb);
  }
  hold(s){
    if(s.running){
      this.doc=s.p;this.run=true;this.manual=true;this.rejoin=null;
      this.seekId=s.viewSeek;this.beat=s.beat;
    }
  }
  resume(left,now){
    this.manual=false;this.rejoin={left,now};this.origin=0;
  }
  step(s,beat,left,span,now,blocked=false,reduced=false){
    if(!Number.isFinite(beat+left+span+now) || span<=0)return left;
    const newDoc=this.doc!==s.p,seek=this.seekId!==s.viewSeek;
    const released=this.blocked && !blocked;
    this.blocked=blocked;
    const paused=this.run && !s.running && !newDoc && !seek && beat>0;
    if(newDoc || seek || !s.running || this.run!==s.running){
      this.manual=false;this.rejoin=null;
    }
    const wrap=beat<this.beat-1e-4;
    const first=newDoc || seek || !this.run || wrap;
    const resized=Math.abs(this.span-span)>.00001;
    this.doc=s.p;this.run=s.running;this.seekId=s.viewSeek;
    this.span=span;this.beat=beat;
    const outside=beat<left-1e-7 || beat>left+span-1e-7;
    const landing=Math.max(0,beat-.38*span);
    if(blocked || this.manual){
      this.origin=left;this.last=left;this.rejoin=null;
      return left;
    }
    if(!s.running)return outside && !paused?landing:left;
    if(released || first || resized || this.last!=null && Math.abs(left-this.last)>.00005){
      this.origin=outside?0:Math.min(beat,left);
      if(released && !wrap && !seek)this.rejoin={left,now};
      else if(outside || wrap)this.rejoin=null;
      else if(!this.rejoin && beat-left>span*.36)this.rejoin={left,now};
    }
    const loop=s.cycling && s.endBeat>s.beginBeat;
    const edge=loop?s.endBeat:s.length;
    const w=.082*span;
    let goal;
    if(loop && s.endBeat-s.beginBeat<=span*.9){
      // Hold the whole loop in view instead of panning back every pass.
      const fit=Math.max(0,s.endBeat-span*.95);
      goal=Math.max(fit,Math.min(this.origin,Math.max(0,s.beginBeat-span*.05)));
      if(first && !outside && !wrap && Math.abs(goal-left)>.0001)this.rejoin={left,now};
    }else{
      const travel=TimelineFollow.shoulder(beat-this.origin-.38*span,w);
      const cap=Math.max(0,edge-span*.95-this.origin);
      // A recording can extend the piece. Never stop tracking its new end.
      goal=this.origin+(s.recording && !loop?travel:Math.max(0,travel-TimelineFollow.shoulder(travel-cap,Math.min(w,cap*.5))));
    }
    if(this.rejoin){
      const u=reduced?1:Math.max(0,Math.min(1,(now-this.rejoin.now)/345));
      goal=this.rejoin.left+(goal-this.rejoin.left)*u*u*(3-2*u);
      if(u>=1)this.rejoin=null;
    }
    if(!this.rejoin && (beat<goal || beat>goal+span))goal=landing;
    this.last=Math.max(0,goal);
    return this.last;
  }
}

// A bounded, wider-than-screen surface lets the compositor translate a
// prepainted stretch of notation. No score walk on every moving frame.
class TimeSurface {
  constructor(){
    this.source=document.createElement('canvas');
    this.c=this.source.getContext('2d');this.ready=false;
  }
  clear(){
    this.ready=false;
    if(this.source.width>1)this.source.width=this.source.height=1;
  }
  contains(left,ppb){
    const shift=(left-this.left)*ppb;
    return this.ready && this.ppb===ppb && shift>=-.0001 && shift<=this.pad-.001;
  }
  render(canvas,width,height,left,ppb,draw){
    const dx=canvas.width/width,dy=canvas.height/height;
    const pad=Math.round(Math.min(420,Math.max(136,width*.3))*dx);
    const cw=canvas.width+pad;
    if(this.source.width!==cw)this.source.width=cw;
    if(this.source.height!==canvas.height)this.source.height=canvas.height;
    this.ready=false;
    this.pad=pad/dx;this.ppb=ppb;this.left=left;this.dx=dx;this.dy=dy;
    this.c.setTransform(dx,0,0,dy,0,0);
    this.c.clearRect(0,0,width+this.pad,height);
    draw(this.c,width+this.pad);
    this.ready=true;
  }
  show(c,left,gutter=0,transparent=false){
    const shift=(left-this.left)*this.ppb*this.dx;
    const w=c.canvas.width,h=c.canvas.height,g=Math.round(gutter*this.dx);
    c.save();c.setTransform(1,0,0,1,0,0);
    if(transparent)c.clearRect(0,0,w,h);
    if(g)c.drawImage(this.source,0,0,g,h,0,0,g,h);
    c.drawImage(this.source,g+Math.max(0,shift),0,w-g,h,g,0,w-g,h);
    c.restore();
  }
}
if(typeof module!=='undefined')module.exports=TimelineFollow;
