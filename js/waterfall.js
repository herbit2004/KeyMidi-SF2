'use strict';

// A single canvas in the same content column as the piano. The Web Audio
// clock drives both directions. No sound or scheduler work originates here.
const Waterfall=(()=>{
  const canvas=$('fallCanvas'),c=canvas.getContext('2d'),keys=$('keyboard');
  const stream=new NoteStream(s),reduced=matchMedia('(prefers-reduced-motion:reduce)');
  let span=3.5;
  // Scrubbing reads events from an independent, stopped view of the same
  // timeline. Only the landing position is sent to the audio scheduler.
  const readout=$('flowPosition');
  let travel=null,drag=null,wheelTimer,fadeTimer;
  function badge(value,fraction){
    if(readout.firstElementChild.textContent!==value)readout.firstElementChild.textContent=value;
    readout.style.setProperty('--progress',Math.round(1000*bound(fraction,0,1))/10+'%');
    readout.classList.add('show');
    clearTimeout(fadeTimer);
    fadeTimer=setTimeout(()=>readout.classList.remove('show'),860);
  }
  function valid(){
    return on && !s.recording && s.externalClock?.mode!=='follow' && s.p===travel?.p &&
      s.running===travel.running && s.loop===travel.loop &&
      (s.running?s.origin===travel.origin:s.position===travel.start);
  }
  function finish(commit=true){
    clearTimeout(wheelTimer);
    canvas.classList.remove('scrub');
    const pointer=drag?.id;
    drag=null;
    if(pointer!=null && canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
    if(!travel)return;
    const go=commit && valid(),beat=travel.view.position;
    travel=null;wake.clear();
    if(go)s.seek(beat);
    else readout.classList.remove('show');
    request();
  }
  function shift(pixels){
    if(!on || !h || s.recording || s.externalClock?.mode==='follow')return;
    if(travel && !valid())finish(false);
    if(!travel){
      const clock=s.clock,here=s.beat,range=s.loop && s.p.range;
      const lo=range?range.start:0;
      const hi=Math.max(lo,(range?range.end:s.length)-1/(s.p.ppq||480));
      if(hi<=lo)return;
      const view=Object.create(s,{
        running:{value:false},position:{value:here,writable:true},clock:{value:clock}
      });
      travel={p:s.p,start:s.position,origin:s.origin,running:s.running,loop:s.loop,view,
        from:clock.seconds(lo),to:clock.seconds(hi),stream:new NoteStream(view)};
      wake.clear();
    }
    const {view,from,to}=travel,map=view.clock;
    const prev=map.seconds(view.position),elapsed=bound(prev+pixels*span/h,from,to);
    view.position=map.beat(elapsed);
    const loc=map.locate(view.position);
    badge(pad(loc.bar,3)+'.'+pad(loc.part)+'   ·   '+Math.floor(elapsed/60)+':'+pad(Math.floor(elapsed%60))+'.'+Math.floor(elapsed*10)%10,(elapsed-from)/(to-from));
    canvas.classList.add('scrub');request();
  }
  canvas.addEventListener('wheel',e=>{
    if(!on || !e.deltaY || Math.abs(e.deltaY)<Math.abs(e.deltaX))return;
    e.preventDefault();
    if(drag || s.recording || s.externalClock?.mode==='follow')return;
    const delta=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?h:1);
    if(e.ctrlKey || e.metaKey){
      finish();
      span=bound(span*Math.exp(bound(delta,-140,140)*.004),1.2,9);
      badge(span.toFixed(1)+' s',(span-1.2)/7.8);request();
      return;
    }
    shift(-delta*(e.altKey?.18:1));
    clearTimeout(wheelTimer);wheelTimer=setTimeout(finish,112);
  },{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(!on || drag || e.button!==0 || s.recording || s.externalClock?.mode==='follow')return;
    finish();drag={id:e.pointerId,y:e.clientY,moving:false};
    if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
  });
  const slide=e=>{
    if(!drag || e.pointerId!==drag.id)return;
    const delta=e.clientY-drag.y;
    if(!drag.moving && Math.abs(delta)<3)return;
    drag.y=e.clientY;drag.moving=true;
    if(delta)shift(delta*(e.altKey?.18:1));
  };
  canvas.addEventListener('pointermove',slide);
  canvas.addEventListener('pointerup',e=>{
    if(e.pointerId===drag?.id){slide(e);finish();}
  });
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{
    if(e.pointerId===drag?.id)finish(false);
  });
  canvas.addEventListener('keydown',e=>{
    if(!['PageUp','PageDown','Home','End'].includes(e.code))return;
    e.preventDefault();e.stopPropagation();
    shift((['Home','End'].includes(e.code)?1e12:h*.75)*(e.code==='PageUp'||e.code==='End'?1:-1));finish();
  });
  document.addEventListener('keydown',e=>{
    if(!travel && !drag)return;
    if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(false);}
    else if(e.code==='Enter' || e.code==='Space')finish();
  },true);
  document.addEventListener('pointerdown',e=>{if(travel && e.target!==canvas)finish();},true);
  window.addEventListener('blur',()=>finish(false));

  let on=false,pending=0,dirty=true,w=0,h=0,ratio=1,project;
  let traces=[],pressed=new WeakMap(),columns=new Map(),shade,sky,backdrop;
  const backing=document.createElement('canvas');
  // Small sprites carry the falloff. No per-note filters, blurred shadows or
  // particle timers. The audio clock sets the position even after a lost frame.
  const lamps=new Map(),wake=new Map();
  const lightButton=$('flowLight'),preference='keymidi.sf2.flow-light';
  let bright=true,detail=false,budget=0,lastTime=0;
  try{bright=localStorage.getItem(preference)!=='0';}catch{}
  function setLight(value){
    bright=!!value;
    lightButton.setAttribute('aria-pressed',String(bright));
    $('stage').classList.toggle('litFlow',bright);
    backdrop=false;
    if(!bright)wake.clear();
    request();
  }
  setLight(bright);
  lightButton.onclick=()=>{
    setLight(!bright);
    try{localStorage.setItem(preference,bright?'1':'0');}catch{}
  };
  reduced.addEventListener('change',()=>{wake.clear();request();});
  function light(color){
    let lamp=lamps.get(color);
    if(lamp)return lamp;
    if(lamps.size>=64)lamps.delete(lamps.keys().next().value);
    lamp=document.createElement('canvas');
    lamp.width=lamp.height=80;
    const pen=lamp.getContext('2d'),glow=pen.createRadialGradient(40,40,0,40,40,40);
    for(const [at,a] of [[0,'ff'],[.09,'ce'],[.25,'72'],[.5,'2e'],[.8,'08'],[1,'00']]){
      glow.addColorStop(at,color+a);
    }
    pen.fillStyle=glow;pen.fillRect(0,0,80,80);lamps.set(color,lamp);
    return lamp;
  }
  function pool(lamp,x,y,radius,height,alpha){
    c.globalAlpha=alpha;
    c.drawImage(lamp,x-radius,y-height,radius*2,height*2);
  }
  // A visual tail has no voice and cannot trigger or extend a note.
  // Keep the body's exact release, then let the same trail coast through
  // the strike line. Compress its cross-section as it fades.
  function streakAt(x,top,width,color,power,opacity,release=0,space=Infinity){
    const glow=light(color),streak=Math.min(bound(width*2.8+power*17,18,90),Math.max(13,space*.85));
    opacity*=.48+.52*Math.min(1,streak/53);
    if(release){
      const u=bound(release/(.45+.23*power),0,1);
      if(u>=1)return;
      top+=streak*u*(1.55-.55*u);width*=1-u*.76;
      opacity*=1-u*u*(3-2*u);
    }
    pool(glow,x,top,width*.87,streak,opacity*.22);
    const tail=c.createLinearGradient(0,top-streak,0,top);
    tail.addColorStop(0,color+'00');tail.addColorStop(1,color+'64');
    c.fillStyle=tail;c.globalAlpha=opacity*.83;
    c.fillRect(x-width*.29,top-streak,width*.58,streak+3);
    c.globalAlpha=opacity*.9;
    c.fillRect(x-.72,top-streak,1.44,streak);
    if(width>10){
      c.globalAlpha=opacity*.42;
      for(const sign of [-1,1])c.fillRect(x+sign*width*.19,top-streak*.65,1,streak*.65);
    }
  }
  const recent=new Map();
  function ignite(e,col,now,age,live,tailWidth){
    if(!detail || budget<=0)return;
    budget--;
    const id=live?e:e.n;
    let pulse=wake.get(id);
    if(!pulse || Math.abs(pulse.at-(now-age))>.01){
      pulse={at:now-age,live,seed:(e.pitch*83+Math.round((now-age)*101))%997};
      wake.set(id,pulse);
    }
    pulse.pitch=e.pitch;pulse.color=e.t.color;pulse.power=e.velocity/127;pulse.last=now;
    pulse.width=tailWidth;pulse.space=e.space;
    if(!live){
      pulse.end=now+e.end;
      recent.set(e.pitch,id);
    }
  }
  function lights(now){
    let coasting=false;
    if(!detail){wake.clear();return false;}
    c.globalCompositeOperation='lighter';
    let limit=44;
    for(const [id,p] of wake){
      const age=now-p.at,release=now-p.last,col=columns.get(p.pitch);
      if(age<0 || release>.94 || !col || limit--<=0){wake.delete(id);continue;}
      if(!p.live && !spinning && audio.ctx?.state==='running')coasting=true;
      if(!p.live && release>0 && !s.running)p.end=Math.min(p.end,p.last);
      const left=Math.max(0,now-p.end);
      const overlap=recent.has(p.pitch) && recent.get(p.pitch)!==id && !p.live;
      if(!p.live && left>0 && p.width && left<.7){
        c.globalCompositeOperation='source-over';
        streakAt(col.x,h-3,p.width,p.color,p.power,(.58+.42*p.power)*(overlap?.36:1),left,p.space);
        c.globalCompositeOperation='lighter';
      }
      const x=col.x,k=Math.min(col.w,54),lamp=light(p.color),power=.28+.72*p.power;
      const attack=Math.exp(-age*9),sustain=Math.exp(-release*(overlap?15:6.6)),hot=power*(.52+.48*attack)*sustain;
      if(hot>.015){
        pool(lamp,x,h,k*2.8,Math.min(h*.7,132)+attack*36,hot*.62);
        pool(lamp,x,h,k*1.85,28,hot*.94);
        pool(lamp,x,h,Math.min(148,k*3.4),2.4,hot);
        pool(lamp,x,h,k*.42,11,hot);
        c.fillStyle='#efffff';c.globalAlpha=Math.min(.94,hot+.16*sustain);
        c.fillRect(x-k*.33,h-1.5,k*.66,1.5);
      }
      if(!p.live){
        // Playback arrives like a droplet. Send a pair of fading highlights
        // out along the strike line, never another note back up the column.
        const u=age/.50;
        if(u<1){
          const radius=k*(.21+1.12*Math.sqrt(u)),alpha=(1-u)**1.7*power;
          pool(lamp,x,h,radius*1.95,5,alpha*.7);
          for(const sign of [-1,1]){
            pool(lamp,x+sign*radius,h-1,k*.47,4+2*power,alpha*.82);
            c.fillStyle=p.color;c.globalAlpha=alpha;
            c.fillRect(x+sign*radius-2.4,h-2,4.8,1.4);
          }
        }
        continue;
      }
      // The live player's rising bubbles ride a soft twisting wisp.
      if(age<1.25){
        const reach=Math.min(h*.58,260)*(.55+power*.45);
        for(let i=0;i<11;i++){
          const u=age-i*.021;
          if(u<=0 || u>1.06)continue;
          const dx=Math.sin(p.seed*.4+u*12)*k*(.09+u*.22)+Math.sin(p.seed+u*8)*u*11;
          const radius=(.7+.35*Math.sin(i*2+p.seed))*(.14+u*.28)*k;
          const fade=(1-u/1.06)**2*(1-i/12);
          pool(lamp,x+dx,h-u*reach,radius,radius*1.6,fade*power*.36);
        }
      }
      const n=7+Math.round(power*11);
      for(let i=0;i<n;i++){
        const seed=p.seed+97*i;
        const born=(i%4)*.023+Math.floor(i/4)*.046;
        if(born>p.last-p.at+.03)continue;
        const u=(age-born)/(.43+(seed%61)*.011);
        if(u<=0 || u>=1)continue;
        const r=(seed%53)/53,turn=((seed*13)%41)/41-.5;
        const dx=turn*k*(.24+.98*u)+Math.sin(8*u+seed)*k*(.065+u*.22);
        const y=h-(1-(1-u)**1.55)*Math.min(245,h*.68)*(.27+.73*r)*(.55+.53*power);
        const radius=.55+((seed*53)%23)*.055,alpha=power*(1-u)**1.4;
        pool(lamp,x+dx,y,5*radius,6*radius,alpha*.78);
        c.globalAlpha=alpha;c.fillStyle=i%4?p.color:'#eeffff';
        c.beginPath();c.arc(x+dx,y,radius,0,Math.PI*2);c.fill();
      }
    }
    c.globalCompositeOperation='source-over';c.globalAlpha=1;
    return coasting;
  }

  function clear(){
    finish(false);readout.classList.remove('show');
    traces=[];pressed=new WeakMap();wake.clear();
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
    dirty=false;backdrop=false;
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
    ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(2250000/(w*h)));
    const cw=Math.round(w*ratio),ch=Math.round(h*ratio);
    if(canvas.width!==cw)canvas.width=cw;
    if(canvas.height!==ch)canvas.height=ch;
    c.setTransform(cw/w,0,0,ch/h,0,0);
    shade=c.createLinearGradient(0,0,0,Math.min(h*.55,172));
    shade.addColorStop(0,'#14161ffb');shade.addColorStop(.38,'#14161ee0');shade.addColorStop(1,'#14161e00');
    sky=c.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#14161f');sky.addColorStop(.51,'#10131c');sky.addColorStop(1,'#0c1018');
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
      s.traceVoice=null;backdrop=false;
      backing.width=backing.height=1;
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
    if(!backdrop){
      drawFloor();
      backing.width=canvas.width;backing.height=canvas.height;
      backing.getContext('2d',{alpha:false}).drawImage(canvas,0,0);
      backdrop=true;
    }else c.drawImage(backing,0,0,w,h);
    drawRuler(time,px);
  }
  function drawFloor(){
    c.fillStyle=sky;c.fillRect(0,0,w,h);
    if(bright){
      pool(light('#5372ce'),w*.22,h,w*.64,h*.95,.11);
      pool(light('#26acb8'),w*.64,h,w*.56,h*.74,.075);
      pool(light('#9876df'),w*.91,h*.88,w*.49,h,.07);
      c.globalAlpha=1;
    }
    for(const [key,{x,w:width,black}] of columns){
      if(black){
        c.fillStyle='#05070e34';c.fillRect(x-width*.44,0,width*.88,h);
      }else{
        c.fillStyle=key%12===0?'#ffffff14':'#ffffff07';
        c.fillRect(Math.round(x-width/2-1),0,1,h);
      }
    }
  }
  function drawRuler(time,px){
    c.font='11px ui-monospace,monospace';c.textBaseline='bottom';c.textAlign='left';
    let last=h+6;
    for(const {time:dt,bar,major,countIn} of (travel?.stream||stream).grid(time,span)){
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
  function bar({e,depth,count},start,end,up,outline,px,now){
    const col=columns.get(e.pitch);
    if(!col || col.x<0 || col.x>w){
      // Out-of-range notes stay at the edge, never on an unrelated key.
      if(start<=0 && end>0 && (outline||s.running && !travel)){
        c.globalAlpha=.82;c.fillStyle=e.t.color;
        const left=col?col.x<0:e.pitch<36+keyOffset();
        c.fillRect(left?0:w-4,h-8-((e.pitch%12)*3),4,2);
      }
      return;
    }
    const size=col.size*(outline?1.10:1);
    const steps=Math.min(3,count-1);
    const rim=steps?Math.min(2.65,col.w*(col.black?.145:.165)/steps):0;
    const width=size+2*Math.min(depth,steps)*rim,x=col.x-width/2;
    const y=h-Math.min(h+14,Math.max(0,end*px)),bottom=h-Math.max(0,start*px);
    if(bottom<=0 || y>h)return;
    const length=Math.max(3,bottom-y),top=bottom-length;
    const color=e.t.color;
    const power=e.velocity/127,hit=start<=0 && end>0 && (outline || s.running && !travel);
    const opacity=(.58+.42*power)*(outline?1:scoreInk);
    // Glints follow the leading edge of the travelling note. Keep the
    // centre opaque and on pitch, even for soft two-track unisons.
    const trail=detail && !outline && !depth && count===1 && spinning && width>5;
    if(trail && top>0)streakAt(col.x,top,width,color,power,opacity,0,e.space);
    if(detail && !depth && count===1 && length>4){
      const lamp=light(color),sun=outline?top:bottom;
      pool(lamp,col.x,sun,width*1.75,Math.max(16,width*1.45),opacity*.23);
      if(length>22)pool(lamp,col.x,(top+bottom)/2,width*1.7,length*.87,opacity*.15);
    }
    c.fillStyle=c.strokeStyle=color;
    if(outline){
      const fade=Math.min(1,(span-start)/.72);
      const meeting=intersections.has(e.pitch);
      if(detail && width>5 && length>7){
        const ink=c.createLinearGradient(0,top,0,bottom);
        ink.addColorStop(0,color+'e6');ink.addColorStop(.28,color+'9c');
        ink.addColorStop(1,color+'56');c.fillStyle=ink;
      }
      c.globalAlpha=(meeting?.27:.67)*fade;rect(x,top,width,length,Math.min(width*.47,9));
      c.globalAlpha=opacity*fade;
      c.lineWidth=Math.min(width*.48,2.1);
      rect(x,top,width,length,Math.min(width*.47,9),true);
      c.fillStyle='#fff';c.globalAlpha=.66*fade;
      rect(x+width*.22,top+Math.min(3,length*.25),width*.56,Math.min(2,length*.32),1);
      if(up>start){
        // A lighter tail distinguishes damper sustain from finger pressure.
        const release=h-up*px;
        c.globalAlpha=(meeting?.23:.56)*fade;c.fillStyle='#11141b';
        c.fillRect(x,Math.max(0,release),width,Math.max(0,bottom-Math.max(0,release)));
        c.globalAlpha=fade;c.fillStyle=color;c.fillRect(x,release,width,1.4);
      }
    }else{
      const radius=Math.min(9,width*.46);
      if(count>1 && depth<count-1){
        // Avoid creating a third, mixed track color through a soft attack.
        c.globalAlpha=1;c.fillStyle='#16171c';rect(x,top,width,length,radius);
        c.fillStyle=color;
      }
      if(detail && width>5 && length>7){
        const body=c.createLinearGradient(0,top,0,bottom);
        body.addColorStop(0,color+(count>1?'d0':'7c'));
        body.addColorStop(.6,color+'ec');body.addColorStop(1,color);
        c.fillStyle=body;
      }
      c.globalAlpha=opacity;rect(x,top,width,length,radius);
      if(length>9 && width>4){
        c.fillStyle='#fff';
        if(detail){
          c.globalAlpha=opacity*.34;
          rect(x+width*.20,bottom-Math.min(5,length*.3),width*.60,1.5,1);
          c.globalAlpha=opacity*.23;
          rect(x+1.1,top+radius,1,Math.max(1,length-2*radius),.5);
          c.globalAlpha=opacity*.21;rect(x+.8,top+.8,width-1.6,length-1.6,radius,true);
        }else{
          c.globalAlpha=opacity*.48;
          c.fillRect(x+width*.23,bottom-4,width*.54,1.5);
        }
      }
    }
    if(hit){
      c.globalAlpha=1;c.fillStyle=color;
      c.fillRect(x-1,h-2.5,width+2,2.5);
      ignite(e,col,now,outline?now-e.start:-start,outline,trail?width:0);
    }
  }
  let scoreInk=1,spinning=false;
  const intersections=new Set();
  function draw(){
    pending=0;
    if(!on || document.hidden)return;
    if(s.p!==project)clear();
    geometry();
    if(!w || !h)return;
    const now=audio.ctx?.currentTime??0,px=h/span;
    c.globalAlpha=1;
    if(travel && !valid())finish(false);
    grid(now,px);
    const playback=(travel?.stream||stream).playback(now,span);
    intersections.clear();recent.clear();
    spinning=s.running && !travel;
    scoreInk=1;
    if(traces.length){
      if(!s.running && !travel){
        // A silent, stationary score should step back when the user plays.
        // Ease back to the score while the last released trail fades.
        for(const e of traces){
          const inTime=bound((now-e.start)/.14,0,1),outTime=bound(1-(now-e.end-.35)/.54,0,1);
          scoreInk=Math.min(scoreInk,1-.82*Math.min(inTime,outTime));
        }
      }
      for(const e of playback)if(e.start<=0 && e.end>0 && spinning)intersections.add(e.pitch);
    }
    detail=bright && !reduced.matches && playback.length+traces.length<280;
    if(detail && spinning){
      // Preserve dark gaps between repeated attacks (especially hi-hats).
      const next=new Map();
      for(let i=playback.length-1;i>=0;i--){
        const e=playback[i];
        e.space=((next.get(e.pitch)??Infinity)-e.end)*px;
        next.set(e.pitch,e.start);
      }
    }
    budget=40;
    if(now-lastTime>.35 || now<lastTime)wake.clear();
    lastTime=now;
    c.lineWidth=1;
    for(const layer of stack(playback))bar(layer,layer.e.start,layer.e.end,0,false,px,now);
    if(traces.length){
      traces=traces.filter(e=>now-e.end<span);
      for(const layer of stack(traces,true)){
        const e=layer.e;
        bar(layer,Math.max(0,now-e.end),Math.max(0,now-e.start),now-e.up,true,px,now);
      }
    }
    c.globalAlpha=.13;c.fillStyle='#bbd4ff';c.fillRect(0,h-1.5,w,1.5);
    const coasting=lights(now);
    c.globalAlpha=1;c.fillStyle=shade;c.fillRect(0,0,w,h);
    c.fillStyle='#ffffff35';c.fillRect(0,h-1,w,1);
    if(s.running || coasting || traces.some(e=>e.end!==Infinity || now-e.start<span || now-e.up<span && Number.isFinite(e.up)))request();
  }
  const observer=new ResizeObserver(resize);
  for(const el of [canvas,keys,bed])observer.observe(el);
  bed.addEventListener('scroll',resize,{passive:true});
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){finish(false);cancelAnimationFrame(pending);pending=0;}else resize();});
  return {show,request,resize,geometry,stream,active:()=>!!pending,live:()=>traces};
})();
