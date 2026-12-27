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
      s.running===travel.running && s.loop===travel.loop && s.practice===travel.exercise &&
      s.viewSeek===travel.seek && s.practice?.range===travel.range &&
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
    if(go&&(!s.practice||Math.abs(s.beat-beat)>1e-8))s.seek(beat);
    else readout.classList.remove('show');
    request();
  }
  function shift(pixels){
    if(!on || !h || s.recording || s.externalClock?.mode==='follow')return;
    if(travel && !valid())finish(false);
    if(!travel){
      const clock=s.clock,here=s.beat,range=s.practice?.range??(s.loop && s.p.range);
      const lo=range?range.start:0;
      // End on the last practice prompt, not an empty tick which would
      // immediately finish or repeat the exercise. During a wait the
      // preview owns its own beat, independent of the frozen live cursor.
      const last=s.practice?.score.groups.at(-1)?.beat;
      const hi=Math.max(lo,last??(range?range.end:s.playbackEnd)-1/(s.p.ppq||480));
      if(hi<=lo)return;
      const view=Object.create(s,{
        running:{value:false},position:{value:here,writable:true},clock:{value:clock},practice:{value:null}
      });
      travel={p:s.p,start:s.position,origin:s.origin,running:s.running,loop:s.loop,view,
        exercise:s.practice,range:s.practice?.range,seek:s.viewSeek,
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
  let bright=true,detail=false,level=52,exposure=1,lastTime=0;
  try{bright=localStorage.getItem(preference)!=='0';}catch{}
  try{level=bound(+localStorage.getItem(preference+'.level')||52,10,100);}catch{}
  function setLight(value){
    bright=!!value;
    lightButton.setAttribute('aria-pressed',String(bright));
    $('stage').classList.toggle('litFlow',bright);
    backdrop=false;
    if(!bright){wake.clear();delete lightButton.dataset.level;}
    request();
  }
  setLight(bright);
  lightButton.onclick=()=>{
    setLight(!bright);
    try{localStorage.setItem(preference,bright?'1':'0');}catch{}
  };
  let lightHint;
  function adjust(n){
    level=bound(level+n,10,100);
    setLight(true);
    try{localStorage.setItem(preference,'1');localStorage.setItem(preference+'.level',level);}catch{}
    lightButton.dataset.level=level+'%';
    clearTimeout(lightHint);lightHint=setTimeout(()=>delete lightButton.dataset.level,1100);
  }
  lightButton.addEventListener('wheel',e=>{
    if(!e.deltaY || e.ctrlKey || e.metaKey)return;
    e.preventDefault();e.stopPropagation();adjust(-Math.sign(e.deltaY)*4);
  },{passive:false});
  lightButton.addEventListener('keydown',e=>{
    if(e.code!=='ArrowUp' && e.code!=='ArrowDown')return;
    e.preventDefault();e.stopPropagation();adjust(e.code==='ArrowUp'?4:-4);
  });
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
    c.globalAlpha=Math.min(1,alpha);
    c.drawImage(lamp,x-radius,y-height,radius*2,height*2);
  }
  // A visual tail has no voice and cannot trigger or extend a note.
  // Keep the body's exact release, then let the same trail coast through
  // the strike line. Compress its cross-section as it fades.
  function streakAt(x,top,width,color,power,opacity,release=0,space=Infinity){
    const glow=light(color),streak=Math.min(bound(width*1.45+power*10,16,53),Math.max(10,space*.73));
    opacity*=.48+.52*Math.min(1,streak/53);
    if(release){
      const u=bound(release/(.45+.23*power),0,1);
      if(u>=1)return;
      top+=streak*u*(1.12-.12*u);width*=1-u*.7;
      opacity*=1-u*u*(3-2*u);
    }
    if(release)pool(glow,x,h-8,width*.64,82,opacity*.4);
    pool(glow,x,top,width*.75,streak,opacity*.16);
    const tail=c.createLinearGradient(0,top-streak,0,top);
    tail.addColorStop(0,color+'00');tail.addColorStop(1,color+'60');
    c.fillStyle=tail;c.globalAlpha=opacity*.6;
    c.fillRect(x-width*.2,top-streak,width*.4,streak);
    c.globalAlpha=opacity*.92;
    c.fillRect(x-.68,top-streak,1.36,streak);
  }
  // One emitter per physical key, including unisons and live overdubs.
  // The top voice owns the central light. Back voices tint the two edges.
  const recent=new Map();
  function ignite(e,col,now,age,live,tailWidth){
    if(!detail)return;
    const p=recent.get(e.pitch);
    const layer={at:now-age,live,pitch:e.pitch,color:NoteInk.tint(e.t.color).body,power:e.velocity/127,
      width:tailWidth,space:e.space,end:live?Infinity:now+e.end,last:now};
    if(p){
      layer.power=Math.max(p.power,layer.power);
      layer.side=p.color!==layer.color?p.color:p.side;
      layer.far=p.side||p.far;
    }
    recent.set(e.pitch,layer);
  }
  function lights(now){
    let coasting=false;
    if(!detail){wake.clear();return false;}
    for(const [key,layer] of recent){
      const old=wake.get(key);
      // Retrigger only on an attack. Uncovering an older held layer
      // after a short top note must not flash a second strike.
      layer.seed=key*83+Math.round(layer.at*101)%997;
      if(old && old.last>now-.07 && old.at>layer.at)layer.at=old.at;
      wake.set(key,layer);
    }
    // Keep the brightest region at the strike edge, with bounded alpha
    // even for dense chords. Never add multiple channels up to white.
    const amount=exposure/Math.sqrt(1+Math.max(0,recent.size-3)*.16);
    for(const [id,p] of wake){
      const age=now-p.at,release=now-p.last,col=columns.get(p.pitch);
      if(age<0 || release>.88 || !col){wake.delete(id);continue;}
      if(!spinning && audio.ctx?.state==='running' && release>0)coasting=true;
      if(release>0 && (!s.running || p.live))p.end=Math.min(p.end,p.last);
      const left=Math.max(0,now-p.end);
      if(!p.live && left>0 && p.width && left<.7){
        streakAt(col.x,h-3,p.width,p.color,p.power,(.58+.42*p.power)*amount,left,p.space);
      }
      const x=col.x,k=Math.min(col.w,54),lamp=light(p.color),power=(.28+.72*p.power)*amount;
      const attack=Math.exp(-age*10),sustain=Math.exp(-release*6.8),hot=power*(.43+.57*attack)*sustain;
      if(hot>.009){
        pool(lamp,x,h,k*1.9,Math.min(h*.42,86)+attack*24,hot*.47);
        pool(lamp,x,h,k*1.22,24,hot*.82);
        pool(lamp,x,h,Math.min(98,k*2.22),2.6,hot*.86);
        if(p.side){
          const d=Math.min(k*.37,col.size*.6);
          pool(light(p.side),x-d,h,k*.73,37,hot*.85);
          pool(light(p.far||p.side),x+d,h,k*.73,37,hot*.85);
          c.fillStyle=p.side;c.globalAlpha=Math.min(.9,hot*.9+.22*sustain);
          c.fillRect(x-d-2,h-3,2.5,3);
          c.fillStyle=p.far||p.side;c.fillRect(x+d-.5,h-3,2.5,3);
        }
        c.fillStyle=NoteInk.tint(p.color).ice;c.globalAlpha=Math.min(.84,hot+.12*sustain);
        c.fillRect(x-k*.23,h-1.6,k*.46,1.6);
      }
      if(!p.live){
        // Playback arrives like a droplet. Send a pair of fading highlights
        // out along the strike line, never another note back up the column.
        const u=age/.50;
        if(u<1){
          const radius=k*(.22+.75*Math.sqrt(u)),alpha=(1-u)**1.7*power;
          pool(lamp,x,h,radius*1.55,5,alpha*.4);
          for(const sign of [-1,1]){
            const edge=(sign===1 && p.far)||p.side||p.color;
            pool(light(edge),x+sign*radius,h-1,k*.4,4+2*power,alpha*.72);
            c.fillStyle=edge;c.globalAlpha=Math.min(1,alpha);
            c.fillRect(x+sign*radius-2.4,h-2,4.8,1.4);
          }
        }
        continue;
      }
      // The live player's rising bubbles ride a soft twisting wisp.
      if(age<1.25 && recent.size<8){
        const reach=Math.min(h*.38,155)*(.55+p.power*.45);
        for(let i=0;i<11;i++){
          const u=age-i*.021;
          if(u<=0 || u>1.06)continue;
          const dx=Math.sin(p.seed*.4+u*12)*k*(.09+u*.22)+Math.sin(p.seed+u*8)*u*11;
          const radius=(.7+.35*Math.sin(i*2+p.seed))*(.14+u*.28)*k;
          const fade=(1-u/1.06)**2*(1-i/12);
          pool(lamp,x+dx,h-u*reach,radius,radius*1.6,fade*power*.23);
        }
      }
      const n=3+Math.round(Math.min(1,power)*6);
      for(let i=0;i<n;i++){
        const seed=p.seed+97*i;
        const born=(i%4)*.023+Math.floor(i/4)*.046;
        if(born>p.last-p.at+.03)continue;
        const u=(age-born)/(.43+(seed%61)*.011);
        if(u<=0 || u>=1)continue;
        const r=(seed%53)/53,turn=((seed*13)%41)/41-.5;
        const dx=turn*k*(.24+.98*u)+Math.sin(8*u+seed)*k*(.065+u*.22);
        const y=h-(1-(1-u)**1.55)*Math.min(176,h*.52)*(.27+.73*r)*(.55+.45*p.power);
        const radius=.55+((seed*53)%23)*.055,alpha=Math.min(1,power)*(1-u)**1.4;
        pool(lamp,x+dx,y,5*radius,6*radius,alpha*.78);
        c.globalAlpha=alpha;c.fillStyle=i%4?p.color:(p.side||NoteInk.tint(p.color).ice);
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
      const entry={pitch:k.pitch,t:k.track,velocity:k.velocity,start:time,up:Infinity,end:Infinity,ink:NoteInk.series()};
      if(k.glide)entry.glide=k.glide;
      NoteInk.observe(entry.ink,s.controls.get(k.track),k.pitch,time,span);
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
  function control(track,st,time){
    for(const voice of s.live.values()){
      if(voice.track!==track)continue;
      const entry=pressed.get(voice);
      if(entry)NoteInk.observe(entry.ink,st,voice.pitch,time,span);
    }
    request();
  }
  function show(yes){
    if(on===yes){if(on)resize();return;}
    on=yes;
    clear();
    if(!on){
      s.traceVoice=s.traceControl=null;backdrop=false;
      backing.width=backing.height=1;
      cancelAnimationFrame(pending);pending=0;
      return;
    }
    s.traceVoice=trace;s.traceControl=control;
    const now=audio.ctx?.currentTime??0;
    for(const k of s.live.values()){
      if(k.linked)continue;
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
      pool(light('#5372ce'),w*.22,h,w*.64,h*.95,.062);
      pool(light('#26acb8'),w*.64,h,w*.56,h*.74,.045);
      pool(light('#9876df'),w*.91,h*.88,w*.49,h,.043);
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
      for(let i=0;i<items.length;i++){
        const e=items[i],depth=layers.get(e.t),joins=[];
        if(depth){
          // Bound the work even for malformed thousands-of-voices unisons.
          for(let j=i+1;j<Math.min(i+25,items.length);j++){
            const other=items[j];
            if(layers.get(other.t)>=depth)continue;
            const lo=Math.max(e.start,other.start),hi=Math.min(e.end,other.end);
            if(hi<=lo)continue;
            joins.push([lo,hi]);
            if(lo===e.start && hi===e.end)break;
          }
        }
        result.push({e,depth,count:layers.size,joins});
      }
    }
    return result;
  }
  function bar({e,depth,count,joins},start,end,up,outline,px,now){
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
    const profile=outline?NoteInk.live(e.ink,e.glide):NoteInk.read(s.automation.lanes.get(e.t),e.n);
    const first=profile.points[0],clock=travel?.view.clock||s.clock;
    const full=col.size*(outline?1.1:1)*NoteInk.weight(e.velocity);
    // Project the complete musical note, even on a seek into its middle.
    // The canvas clips at the viewport edges. Re-fitting the outline to
    // the visible fraction makes a held crescendo breathe while scrolling.
    const attack=outline?start:e.start-(clock.seconds(e.from)-clock.seconds(e.n.startTime));
    const bottom=h-attack*px;
    if(h-start*px<=0 || end<0)return;
    const length=Math.max(3,(end-attack)*px),top=bottom-length;
    const tint=NoteInk.tint(e.t.color),color=tint.body;
    const power=e.velocity/127,hit=start<=0 && end>0 && (outline || s.running && !travel);
    const opacity=(.22+.78*NoteInk.opacity(e.velocity))*(outline?1:scoreInk)*(.68+.32*Math.sqrt(first.gain));
    const tail=outline?Number.isFinite(e.up):!!e.n.tail;
    const shaped=(profile.changing || tail) && full>=3 && length>=5;
    const drawLine=(profile.bent || profile.accent) && full>3 && length>=9;
    const width=shaped?full:full*NoteInk.width(first.gain),x=col.x-width/2;
    const axis=outline?1:-1,base=outline?top:bottom;
    let points=null,release=Infinity;
    if(drawLine || shaped){
      const origin=outline?e.start:clock.seconds(e.n.startTime);
      const at=outline?time=>(time-origin)*px:beat=>(clock.seconds(beat)-origin)*px;
      if(tail)release=at(outline?e.up:Project.events.keyUp(e.n));
      points=NoteInk.project(profile,at,length,release);
    }
    const cut=!outline && e.start-attack>1e-6;
    if(cut){c.save();c.beginPath();c.rect(0,0,w,h-e.start*px);c.clip();}
    // Show the back voice only as a rim where ranges actually overlap.
    // A future short note entering the window must never resize a long note.
    if(depth && joins){
      const edge=col.size*(outline?.55:.5),r=Math.min(2.45,col.w*.165/Math.min(count-1,3));
      const d=edge+Math.min(depth-1,2)*r;
      c.fillStyle=tint.ice;c.globalAlpha=opacity*.91;
      for(const [lo,hi] of joins){
        const from=h-(outline?now-lo:hi)*px,to=h-(outline?Math.max(0,now-hi):lo)*px;
        for(const sign of [-1,1])rect(col.x+(sign<0?-d-r:d),from,r,Math.max(2,to-from),r*.5);
      }
    }
    const body=(radius,stroke=false)=>{
      if(!shaped)return rect(x,top,width,length,radius,stroke);
      NoteInk.path(c,points,axis,col.x,base,full,radius);
      if(stroke)c.stroke();else c.fill();
    };
    // Glints follow the leading edge of the travelling note. Keep the
    // centre opaque and on pitch, even for soft two-track unisons.
    const trail=detail && !outline && spinning && width>5;
    if(trail && top>0)streakAt(col.x,top,width,color,power,opacity*exposure*(depth?.58:1),0,e.space);
    if(detail && !depth && length>4){
      const lamp=light(color),sun=outline?top:bottom;
      pool(lamp,col.x,sun,width*1.36,Math.max(12,width*1.12),opacity*.19*exposure);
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
      c.globalAlpha=(meeting?.27:.67)*fade;body(Math.min(width*.47,9));
      c.globalAlpha=opacity*fade;
      c.lineWidth=Math.min(width*.48,2.1);
      body(Math.min(width*.47,9),true);
      c.fillStyle='#fff';c.globalAlpha=.66*fade;
      rect(x+width*.22,top+Math.min(3,length*.25),width*.56,Math.min(2,length*.32),1);
      if(up>start){
        // A lighter tail distinguishes damper sustain from finger pressure.
        const release=h-up*px;
        c.save();if(shaped){NoteInk.path(c,points,axis,col.x,base,full,Math.min(width*.47,9));c.clip();}
        c.globalAlpha=(meeting?.23:.56)*fade;c.fillStyle='#11141b';
        c.fillRect(x,Math.max(0,release),width,Math.max(0,bottom-Math.max(0,release)));
        c.globalAlpha=fade;c.fillStyle=color;c.fillRect(x,release,width,1.4);c.restore();
      }
    }else{
      const radius=Math.min(9,width*.46);
      if(count>1 && depth<count-1){
        // Avoid creating a third, mixed track color through a soft attack.
        c.globalAlpha=1;c.fillStyle='#16171c';body(radius);
        c.fillStyle=color;
      }
      if(detail && width>5 && length>7){
        const body=c.createLinearGradient(0,top,0,bottom);
        body.addColorStop(0,tint.edge+'d6');
        body.addColorStop(.54,color+'ee');body.addColorStop(1,tint.ice);
        c.fillStyle=body;
      }
      c.globalAlpha=opacity;body(radius);
      if(release<length){
        c.save();c.clip();c.globalAlpha=.54*scoreInk;c.fillStyle='#101521';
        c.fillRect(x,top,width,length-Math.max(0,release));
        c.globalAlpha=opacity*.85;c.fillStyle=color;
        c.fillRect(x,bottom-release,width,1.25);c.restore();
      }
      if(length>9 && width>4){
        c.fillStyle='#fff';
        if(detail){
          c.globalAlpha=opacity*.48;
          rect(x+width*.20,bottom-Math.min(5,length*.3),width*.60,1.5,1);
          if(shaped){
            c.globalAlpha=opacity*.31;c.strokeStyle='#fff';c.lineWidth=.9;body(radius,true);
          }else{
            c.globalAlpha=opacity*.23;
            rect(x+1.1,top+radius,1,Math.max(1,length-2*radius),.5);
            c.globalAlpha=opacity*.21;rect(x+.8,top+.8,width-1.6,length-1.6,radius,true);
          }
        }else{
          c.globalAlpha=opacity*.48;
          c.fillRect(x+width*.23,bottom-4,width*.54,1.5);
        }
      }
    }
    if(drawLine){
      const alpha=outline?Math.min(1,(span-start)/.72):scoreInk;
      NoteInk.lines(c,profile,points,axis,col.x,base,full,alpha*.96);
    }
    if(cut)c.restore();
    if(hit){
      c.globalAlpha=.89;c.fillStyle=tint.ice;
      c.fillRect(x-.5,h-2,width+1,2);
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
    const density=playback.length+traces.length;
    exposure=(level/72)/Math.sqrt(1+Math.max(0,density-18)*.021);
    detail=bright && !reduced.matches && density<360;
    if(detail && spinning){
      // Preserve dark gaps between repeated attacks (especially hi-hats).
      const next=new Map();
      for(let i=playback.length-1;i>=0;i--){
        const e=playback[i];
        e.space=((next.get(e.pitch)??Infinity)-e.end)*px;
        next.set(e.pitch,e.start);
      }
    }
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
    if(s.running || coasting || traces.some(e=>e.end!==Infinity || now-e.ink.points.at(-1).beat<span || now-e.up<span && Number.isFinite(e.up)))request();
  }
  const observer=new ResizeObserver(resize);
  for(const el of [canvas,keys,bed])observer.observe(el);
  bed.addEventListener('scroll',resize,{passive:true});
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){finish(false);cancelAnimationFrame(pending);pending=0;}else resize();});
  return {show,request,resize,geometry,stream,active:()=>!!pending,live:()=>traces};
})();
