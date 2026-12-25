'use strict';

// A single canvas in the same content column as the piano. The Web Audio
// clock drives both directions. No sound or scheduler work originates here.
const Waterfall=(()=>{
  const canvas=$('fallCanvas'),c=canvas.getContext('2d'),keys=$('keyboard');
  const stream=new NoteStream(s),reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const span=3.5;
  let on=false,pending=0,dirty=true,w=0,h=0,ratio=1,project;
  let traces=[],pressed=new WeakMap(),columns=new Map(),shade;
  function clear(){
    traces=[];pressed=new WeakMap();
    project=s.p;stream.matches.clear();stream.takes=null;
  }
  function request(){
    if(on && !pending && !document.hidden)pending=requestAnimationFrame(draw);
  }
  function resize(){dirty=true;request();}
  function geometry(){
    if(!dirty || !on)return columns;
    w=canvas.clientWidth;h=canvas.clientHeight;
    if(!w || !h)return columns;
    dirty=false;
    // The stage and keybed can be independently transformed while switching
    // views. Normalize inside the keyboard, ignoring both transient transforms.
    const box=keys.getBoundingClientRect();
    const scale=keys.offsetWidth/(box.width||keys.offsetWidth||1);
    const offset=bed.scrollLeft;
    columns=new Map();
    for(const el of keys.children){
      if(el.disabled)continue;
      const r=el.getBoundingClientRect(),black=el.classList.contains('black');
      const x=(r.left-box.left+r.width/2)*scale-offset;
      const width=r.width*scale;
      columns.set(+el.dataset.pitch,{x,w:width,black,
        size:Math.max(3,Math.min(width*(black?.76:.49),32))});
    }
    ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(3400000/(w*h)));
    const cw=Math.round(w*ratio),ch=Math.round(h*ratio);
    if(canvas.width!==cw)canvas.width=cw;
    if(canvas.height!==ch)canvas.height=ch;
    c.setTransform(cw/w,0,0,ch/h,0,0);
    shade=c.createLinearGradient(0,0,0,Math.min(h*.55,172));
    shade.addColorStop(0,'#17181d');shade.addColorStop(.4,'#17181de6');shade.addColorStop(1,'#17181d00');
    return columns;
  }
  function trace(kind,k,time){
    if(s.p!==project)clear();
    if(kind==='on'){
      const entry={pitch:k.pitch,t:k.track,velocity:k.velocity,start:time,up:Infinity,end:Infinity};
      pressed.set(k,entry);traces.push(entry);
      // Keep short taps even when press and release fall between frames.
      if(traces.length>2048)traces.splice(0,traces.length-2048);
    }else{
      const entry=pressed.get(k);
      if(!entry)return;
      entry.up=Math.min(entry.up,time);
      if(kind==='off'){entry.end=time;pressed.delete(k);}
    }
    request();
  }
  function show(yes){
    if(on===yes){if(on)resize();return;}
    on=yes;
    clear();
    if(!on){
      s.traceVoice=null;
      cancelAnimationFrame(pending);pending=0;
      return;
    }
    s.traceVoice=trace;
    const now=audio.ctx?.currentTime??0;
    for(const k of s.live.values()){
      trace('on',k,now);
      if(k.held)trace('up',k,now);
    }
    resize();
  }
  function rect(x,y,width,height,r,stroke=false){
    c.beginPath();
    if(c.roundRect)c.roundRect(x,y,width,height,Math.min(r,width/2,height/2));
    else c.rect(x,y,width,height);
    if(stroke)c.stroke();else c.fill();
  }
  function grid(time,px){
    c.fillStyle='#16171c';c.fillRect(0,0,w,h);
    for(const [key,{x,w:width,black}] of columns){
      if(black){
        c.fillStyle='#0f10154a';c.fillRect(x-width*.44,0,width*.88,h);
      }else{
        c.fillStyle=key%12===0?'#ffffff14':'#ffffff07';
        c.fillRect(Math.round(x-width/2-1),0,1,h);
      }
    }
    c.font='11px ui-monospace,monospace';c.textBaseline='bottom';c.textAlign='left';
    let last=h+6;
    for(const {time:dt,bar,major,countIn} of stream.grid(time,span)){
      const y=Math.round(h-dt*px);
      if(y>last-5)continue;
      c.fillStyle=countIn?'#ff909443':major?'#ffffff24':'#ffffff0b';
      c.fillRect(0,y,w,1);
      if(major && !countIn && y>74){
        c.fillStyle='#9195a5';c.fillText(String(bar).padStart(2,'0'),9,y-4);
      }
      last=y;
    }
  }
  // One pitch, one center line. Back voices show through as wider rims.
  // Events arrive in attack order. Group only overlapping intervals so a
  // later, unrelated note on this key still gets a normal silhouette.
  function stack(events,live=false){
    const last=new Map(),groups=[];
    for(const e of events){
      let g=last.get(e.pitch);
      if(!g || g.end<=e.start+1e-6){
        g={end:e.end,items:[]};
        last.set(e.pitch,g);groups.push(g);
      }
      g.end=Math.max(e.end,g.end);
      g.items.push(e);
    }
    const result=[];
    for(const {items} of groups){
      if(items.length===1){result.push({e:items[0],depth:0,count:1});continue;}
      // Sorting a separate list leaves the live trail in input order.
      if(live)items.sort((a,b)=>Number(a.up===Infinity)-Number(b.up===Infinity) || a.start-b.start);
      else items.sort((a,b)=>voiceOrder(a.t,a.start,b.t,b.start));
      const layers=new Map();
      for(let i=items.length-1;i>=0;i--){
        const t=items[i].t;
        if(!layers.has(t))layers.set(t,layers.size);
      }
      for(const e of items)result.push({e,depth:layers.get(e.t),count:layers.size});
    }
    return result;
  }
  function bar({e,depth,count},start,end,up,outline,px){
    const col=columns.get(e.pitch);
    if(!col || col.x<0 || col.x>w){
      // Out-of-range notes stay at the edge, never on an unrelated key.
      if(start<=0 && end>0 && (outline||s.running)){
        c.globalAlpha=.82;c.fillStyle=e.t.color;
        const left=col?col.x<0:e.pitch<36+keyOffset();
        c.fillRect(left?0:w-4,h-8-((e.pitch%12)*3),4,2);
      }
      return;
    }
    const size=col.size*(outline?1.26:1);
    const steps=Math.min(3,count-1);
    const rim=steps?Math.min(2.65,col.w*(col.black?.145:.165)/steps):0;
    const width=size+2*Math.min(depth,steps)*rim,x=col.x-width/2;
    const y=h-Math.min(h+14,Math.max(0,end*px)),bottom=h-Math.max(0,start*px);
    if(bottom<=0 || y>h)return;
    const length=Math.max(3,bottom-y),top=bottom-length;
    const color=e.t.color;
    const opacity=.43+.57*e.velocity/127;
    c.fillStyle=c.strokeStyle=color;
    if(outline){
      const fade=Math.min(1,(span-start)/.72);
      c.globalAlpha=.23*fade;rect(x,top,width,length,5);
      c.globalAlpha=opacity*fade;
      c.lineWidth=Math.min(width*.48,2.1);
      rect(x,top,width,length,5,true);
      c.fillRect(x+width*.24,top+1,width*.52,Math.min(3,length));
      if(up>start){
        // A lighter tail distinguishes damper sustain from finger pressure.
        const release=h-up*px;
        c.globalAlpha=.56*fade;c.fillStyle='#16171c';
        c.fillRect(x,Math.max(0,release),width,Math.max(0,bottom-Math.max(0,release)));
        c.globalAlpha=fade;c.fillStyle=color;c.fillRect(x,release,width,1.4);
      }
    }else{
      const radius=Math.min(6,width*.32);
      if(count>1 && depth<count-1){
        // Avoid creating a third, mixed track color through a soft attack.
        c.globalAlpha=1;c.fillStyle='#16171c';rect(x,top,width,length,radius);
        c.fillStyle=color;
      }
      c.globalAlpha=opacity;rect(x,top,width,length,radius);
      if(length>9 && width>4){
        c.globalAlpha=opacity*.55;c.fillStyle='#fff';
        c.fillRect(x+width*.23,bottom-4,width*.54,1.5);
      }
    }
    if(start<=0 && end>0 && (outline || s.running)){
      c.globalAlpha=1;c.fillStyle=color;
      if(!reduced.matches){
        c.globalAlpha=.12;c.fillRect(x-2,h-16,width+4,16);
        c.globalAlpha=.20;c.fillRect(x-3,h-7,width+6,7);
      }
      c.globalAlpha=1;c.fillRect(x-1,h-2.5,width+2,2.5);
    }
  }
  function draw(){
    pending=0;
    if(!on || document.hidden)return;
    if(s.p!==project)clear();
    geometry();
    if(!w || !h)return;
    const now=audio.ctx?.currentTime??0,px=h/span;
    c.globalAlpha=1;
    grid(now,px);
    const playback=stream.playback(now,span);
    for(const layer of stack(playback))bar(layer,layer.e.start,layer.e.end,0,false,px);
    if(traces.length){
      traces=traces.filter(e=>now-e.end<span);
      for(const layer of stack(traces,true)){
        const e=layer.e;
        bar(layer,Math.max(0,now-e.end),Math.max(0,now-e.start),now-e.up,true,px);
      }
    }
    c.globalAlpha=1;c.fillStyle=shade;c.fillRect(0,0,w,h);
    c.fillStyle='#ffffff35';c.fillRect(0,h-1,w,1);
    if(s.running || traces.some(e=>e.end!==Infinity || now-e.start<span || now-e.up<span && Number.isFinite(e.up)))request();
  }
  const observer=new ResizeObserver(resize);
  for(const el of [canvas,keys,bed])observer.observe(el);
  bed.addEventListener('scroll',resize,{passive:true});
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(pending);pending=0;}else resize();});
  return {show,request,resize,geometry,stream,active:()=>!!pending,live:()=>traces};
})();
