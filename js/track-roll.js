'use strict';

// Independent pitch axes for a shared time ruler. Rows never enter the
// project or undo history. The piano roll still owns all note gestures.
class TrackRoll {
  constructor(roll){
    this.roll=roll;
    this.on=false;
    this.rows=[];
    this.byTrack=new Map();
    this.offset=0;
    this.scale=1;
    this.total=0;
  }
  get gutter(){
    const w=this.roll.w;
    const ramp=end=>bound((w-end+80)/80,0,1);
    return 67+24*ramp(460)+21*ramp(650)+18*ramp(860);
  }
  get keys(){return bound(19+(this.gutter-91)*.38,19,27);}
  get max(){return Math.max(0,this.total-this.roll.height);}
  get slots(){
    const h=this.roll.height;
    return Math.min(Math.max(1,this.rows.length),Math.max(h>=156?2:1,Math.floor(h/106)));
  }
  open(on){
    const r=this.roll;
    if(this.on===!!on)return;
    r.cancel();r.hover();
    const update=()=>{
      this.on=!!on;
      if(this.on)r.s.limitSelection?.();
      r.gutter=this.on?this.gutter:r.pianoGutter;
      if(this.on && r.w && r.h)this.focus(r.s.current);
      if(!r.suspended)r.draw();
    };
    update();
  }
  reset(){
    this.scale=1;this.offset=0;
    this.timeline=null;this.byTrack.clear();
  }
  // Recompute at project/visibility boundaries, never on each audio or
  // pointer frame. Existing ranges only grow as notes are edited. Fit can
  // recalculate tighter limits, and the mini-keyboard can pan one part.
  range(t,i,old){
    const fold=this.roll.fold;
    let lo=127,hi=0;
    const used=fold?new Set():null;
    for(const n of t.notes){
      lo=Math.min(lo,n.midiNote);hi=Math.max(hi,n.midiNote);
      used?.add(n.midiNote);
    }
    if(used?.size){
      const pitches=[...used].sort((a,b)=>b-a);
      const index=new Int16Array(128).fill(-1);
      pitches.forEach((k,j)=>index[k]=j);
      return {t,i,pitches,index,hi,lo,count:pitches.length};
    }
    if(old && !old.pitches && old.manual)return {...old,i};
    if(lo>hi){
      lo=Project.events.kit(t)?36:51;hi=lo+17;
    }
    if(old && !old.pitches){
      lo=Math.min(old.lo+2,lo);hi=Math.max(old.hi-2,hi);
    }
    const count=Math.min(128,Math.max(18,hi-lo+5));
    lo=bound(Math.floor((hi+lo-count+1)/2),0,128-count);
    return {t,i,lo,hi:lo+count-1,count};
  }
  layout(){
    const r=this.roll,s=r.s;
    if(r.down)return;
    if(s.documentRef!==this.documentRef){
      this.documentRef=s.documentRef;this.reset();
    }
    if(s.timeline!==this.timeline || r.fold!==this.fold || this.view!==s.trackView){
      this.view=s.trackView;
      this.timeline=s.timeline;this.fold=r.fold;
      this.lastHeight=null;
      const old=this.byTrack;
      this.rows=[];
      this.byTrack=new Map();
      (s.trackView?.tracks||s.p.tracks).forEach((t,ordinal)=>{
        if(!t.visible)return;
        const i=s.trackView?.trackIndex.get(t)??ordinal;
        const part=this.range(t,i,old.get(t));
        this.rows.push(part);this.byTrack.set(t,part);
      });
    }
    if(r.height===this.lastHeight && this.scale===this.lastScale)return;
    this.lastHeight=r.height;this.lastScale=this.scale;
    const base=Math.max(54,r.height/this.slots*this.scale);
    let top=0;
    for(const part of this.rows){
      part.start=top;
      part.height=Math.max(base,part.count*2.5+4);
      part.row=Math.min(23,(part.height-4)/part.count);
      top+=part.height;
    }
    this.total=top;
    this.scroll(this.offset);
  }
  scroll(px){
    const r=this.roll;
    this.offset=bound(px,0,this.max);
    for(const part of this.rows){
      part.top=r.ruler+part.start-this.offset;
      part.bottom=part.top+part.height;
      part.grid=part.top+(part.height-part.row*part.count)/2;
      part.visible=part.bottom>r.ruler && part.top<r.ruler+r.height;
    }
  }
  fit(){
    this.reset();this.layout();
    const num=Math.max(1,this.rows.length);
    this.scale=this.slots/num;
  }
  fitTrack(t){
    this.byTrack.delete(t);
    this.timeline=null;
    this.focus(t);
    this.roll.draw();
  }
  focus(t){
    this.layout();
    const part=this.byTrack.get(t);
    if(!part)return;
    const bottom=part.start+part.height;
    if(part.start<this.offset || part.height>this.roll.height)this.scroll(part.start);
    else if(bottom>this.offset+this.roll.height)this.scroll(bottom-this.roll.height);
  }
  zoom(factor,point){
    const r=this.roll,anchor=bound((point?.y??r.ruler+r.height/2)-r.ruler,0,r.height);
    const part=this.rows.find(p=>p.start+p.height>this.offset+anchor);
    if(!part)return;
    const ratio=(this.offset+anchor-part.start)/part.height;
    this.scale=bound(this.scale*factor,.21,6);
    this.layout();
    this.scroll(part.start+part.height*ratio-anchor);
  }
  shift(part,delta){
    if(part.pitches || !delta)return;
    // Accumulate trackpad moves in pixels instead of moving a semitone
    // for every high-frequency one-pixel event.
    part.pending=(part.pending||0)+delta;
    const steps=Math.trunc(part.pending/32);
    if(!steps)return;
    part.pending-=steps*32;
    part.lo=bound(part.lo-steps,0,128-part.count);
    part.hi=part.lo+part.count-1;part.manual=true;
  }
  y(pitch,t){
    const p=this.byTrack.get(t);
    if(!p)return -1e4;
    const idx=p.index?p.index[pitch]:p.hi-pitch;
    return idx<0 || idx>=p.count?-1e4:p.grid+idx*p.row;
  }
  point(x,y){
    const r=this.roll,d=r.down;
    // A dragged note keeps its source scale even when the pointer strays
    // into the next instrument. Box selection still spans multiple rows.
    const locked=d?.point.part && ['move','left','right','key','add','hold'].includes(d.type);
    const part=locked?d.point.part:this.rows.find(p=>y>=p.top&&y<p.bottom);
    if(!part || !locked && (y<r.ruler || y>=r.ruler+r.height))return {blank:true};
    const raw=Math.floor((y-part.grid)/part.row),j=bound(raw,0,part.count-1);
    return {part,pitch:part.pitches?part.pitches[j]:part.hi-j,
      label:x<r.gutter-this.keys,blank:!!part.pitches && raw!==j};
  }
  draw(c,ranges,r=this.roll){
    const {s,gutter:g,w}=r;
    c.fillStyle='#131419';c.fillRect(0,r.ruler,w,r.height);
    if(!this.rows.length){
      c.fillStyle='#adb3c5';c.font='12px system-ui';c.textAlign='center';
      c.fillText(I18n.t('在左侧显示音轨后即可编辑'),w/2,r.ruler+r.height/2);
      return;
    }
    const keys=g-this.keys;
    const sounding=new Map();
    const add=(t,pitch)=>{
      if(!sounding.has(t))sounding.set(t,new Set());
      sounding.get(t).add(pitch);
    };
    if(!r.baking)for(const {track,pitch,linked} of s.live.values())if(!linked)add(track,pitch);
    for(const {t,n} of s.playing)if(r.playNotes?.has(n))add(t,n.midiNote);
    for(const p of this.rows){
      if(!p.visible)continue;
      const {t,top,bottom,row}=p,active=s.current===t;
      const hot=t===r.hotTrack||t===r.hotPart;
      const color=t.color,tones=sounding.get(t);
      c.fillStyle=active?'#21242d':hot?'#1f222a':'#191b21';c.fillRect(0,top,g,p.height);
      c.fillStyle=color+(active?'ff':hot?'bb':'65');c.fillRect(0,top+1,active?4:2,p.height-2);
      c.fillStyle='#101115';c.fillRect(g,top,w-g,p.height);
      const melodic=!Project.events.kit(t),labels=[];
      for(let i=0;i<p.count;i++){
        const pitch=p.pitches?p.pitches[i]:p.hi-i;
        const y=Math.floor(p.grid+i*row),next=Math.floor(p.grid+(i+1)*row);
        if(y>=r.ruler+r.height || next<=r.ruler)continue;
        const black=[1,3,6,8,10].includes(pitch%12);
        const hover=pitch===r.hotPitch && (r.hotPart?t===r.hotPart:active);
        const on=tones?.has(pitch);
        c.fillStyle=black?'#101115':'#16171c';c.fillRect(g,y,w-g,next-y);
        if(melodic)for(const {scale,left,right} of ranges)if(scale.pcs.has(pitch%12)){
          c.fillStyle=scale.root===pitch%12?'#b295ff22':'#a5baff0c';c.fillRect(left,y,right-left,next-y);
        }
        if(hover||on){c.fillStyle=color+(hover?'2c':'17');c.fillRect(g,y,w-g,next-y);}
        if(pitch%12===0){c.fillStyle='#282a32';c.fillRect(g,next-1,w-g,1);}
        c.fillStyle=hover||on?color:black?'#1b1d24':'#2d303a';
        c.fillRect(keys,y,this.keys-1,next-y-(row>6?1:0));
        if(pitch%12===0 && row>=4.4 || hover || on && row>=10)
          labels.push({pitch,y:(y+next)/2,hover,on});
      }
      // Thin pitch rows would otherwise paint over the previous label.
      const hovered=labels.find(l=>l.hover);
      c.textAlign='center';c.font='9px ui-monospace, monospace';
      for(const label of labels){
        if(!label.hover && hovered && Math.abs(hovered.y-label.y)<10)continue;
        if(label.y<top+5 || label.y>bottom-5)continue;
        if(row<10){
          c.fillStyle=label.hover||label.on?color:'#262933';
          c.fillRect(keys,label.y-5,this.keys-1,10);
        }
        c.fillStyle=label.hover||label.on?'#10131b':'#c2c7d2';
        c.fillText(Project.noteName(label.pitch),keys+this.keys/2,label.y,this.keys-3);
      }
      if(active||hot){
        c.fillStyle=color+(active?'0b':'07');c.fillRect(g,top,w-g,p.height);
      }
      c.fillStyle='#353740';c.fillRect(0,Math.floor(top),w,1);
      c.fillRect(0,Math.floor(bottom)-1,w,1);
      const a=Math.max(r.ruler,top),z=Math.min(r.ruler+r.height,bottom);
      if(z-a<24)continue;
      const mid=(a+z)/2,tx=g<100?7:11,limit=keys-tx-5;
      const label=displayTrackName(t);
      c.textAlign='left';
      c.font=(active?'600 ':'500 ')+(g<100?'11':'12')+'px system-ui';
      if(p.label!==label || p.limit!==limit || p.bold!==active){
        Object.assign(p,{label,limit,bold:active});
        const chars=Array.from(label),length=chars.length;
        while(chars.length>1 && c.measureText(chars.join('')+(chars.length<length?'…':'')).width>limit)chars.pop();
        p.name=chars.join('')+(chars.length<length?'…':'');
      }
      c.fillStyle=active?'#f2f4ff':hot?color:'#d0d3dd';
      c.fillText(p.name,tx,mid,limit);
      c.font='10px ui-monospace, monospace';
      if(z-a>51){
        c.fillStyle=color;
        c.fillText(String(p.i+1).padStart(2,'0')+(tones?' •':''),tx,mid-17,limit);
        c.fillStyle='#999fae';
        if(limit>=56)c.fillText(Project.noteName(p.lo)+'–'+Project.noteName(p.hi),tx,mid+17,limit);
      }
    }
  }
}
