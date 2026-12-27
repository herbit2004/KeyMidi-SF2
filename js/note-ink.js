'use strict';

// Draw a note in musical time. The roll projects beats into x, the keys
// project the same profile into y using the tempo map. No audio callbacks,
// sampled audio, DOM geometry or MIDI mutations are involved.
const NoteInk=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const {ccUnit}=typeof module!=='undefined'?require('./sf-mod'):SFMod;
  const cache=new WeakMap(),neutral=E.state();
  const clamp=v=>Math.max(0,Math.min(1,v));
  const weight=v=>.58+.42*Math.sqrt(clamp(v/127));
  const opacity=v=>.27+.73*clamp(v/127);
  const width=g=>.54+.46*Math.sqrt(clamp(g));
  const pitch=b=>Math.atan(b*1.04)*.54;
  // The project stores the original track colour. Only the highlights
  // shift hue, keeping custom colours and MIDI/JSON data untouched.
  const palette=new Map();
  function tint(color){
    if(palette.has(color))return palette.get(color);
    const v=parseInt(color.slice(1),16);
    const r=v>>16,g=v>>8&255,b=v&255;
    const high=Math.max(r,g,b),low=Math.min(r,g,b),delta=high-low;
    const pick=(a,b,c)=>'#'+[a,b,c].map(n=>Math.round(Math.max(0,Math.min(255,n))).toString(16).padStart(2,'0')).join('');
    // A little cooler in the blue and green families, warmer in copper.
    // Neutrals, black and white remain neutral.
    const hue=delta?((high===r?(g-b)/delta:high===g?(b-r)/delta+2:(r-g)/delta+4)+6)%6:0;
    const anchors=[[255,92,116],[240,214,119],[97,232,142],[46,225,204],[98,148,255],[186,130,255],[255,92,116]];
    const h=hue>1 && hue<2?1+Math.sqrt(hue-1):hue;
    const bin=Math.floor(h),u=h-bin;
    const mix=Math.min(.76,delta/115)*Math.min(1,high/145);
    const tone=[r,g,b].map((n,i)=>n+(anchors[bin][i]*(1-u)+anchors[bin+1][i]*u-n)*mix);
    const swatch={body:pick(...tone),ice:pick(...tone.map(n=>n+(255-n)*.32)),edge:pick(...tone.map(n=>n*.74))};
    if(palette.size>=128)palette.delete(palette.keys().next().value);
    palette.set(color,swatch);return swatch;
  }
  const supported=new Set([1,6,7,11,33,38,39,43,67,74,96,97,121]);
  function capture(st,k,beat,focus){
    const cc=st.cc;
    const gain=ccUnit(cc,7)*ccUnit(cc,11)*(cc[67]>=64?.68:1);
    const pressure=Math.max(st.poly[k]||0,st.pressure||0);
    const accent=Math.max(ccUnit(cc,1),pressure/127,Math.max(0,(cc[74]??64)-64)/63);
    let value;
    if(focus?.type==='cc')value=cc[focus.number];
    if(focus?.type==='pressure')value=st.pressure;
    if(focus?.type==='poly' && k===focus.number)value=st.poly[k];
    return {beat,gain,bend:st.bend*st.range/8192+(st.coarse||0)+((st.fine||0)+(st.zoneCents||0)+(st.noteCents||0))/100,accent,value};
  }
  function series(){
    return {points:[],bent:false,changing:false,accent:0,focused:false};
  }
  function append(row,p){
    const list=row.points,last=list.at(-1);
    if(last){
      if(p.bend===last.bend && p.gain===last.gain && p.accent===last.accent && p.value===last.value)return;
      if(p.gain!==last.gain)row.changing=true;
      if(p.beat===last.beat)list.pop();
    }
    if(p.bend)row.bent=true;
    if(p.value!=null)row.focused=true;
    row.accent=Math.max(row.accent,p.accent);
    list.push(p);
  }
  const plain=series();
  append(plain,capture(neutral,0,0));
  const identity=b=>b;
  const tagged=n=>!!n.expression||n.midi2?.attributeType===3;
  const active=(lane,n)=>!!lane&&!!((lane.playbackEvents||lane.events)?.length||tagged(n));
  function at(lane,n,beat){
    if(!tagged(n))return lane.at(beat);
    const x=lane.expression(beat,beat+1e-9,identity,n);
    for(const c of x.changes)if(c.offset<=1e-10)E.apply(x.initial,c.event);
    return x.initial;
  }
  function slideProfile(row,slide,start,end){
    if(!slide)return row;
    const {clock,cents,time}=slide,at=clock.seconds(start);
    const dt=Math.min(time,clock.seconds(end)-at);
    if(!(dt>0))return row;
    // Sample only the glide, preserving controller events elsewhere.
    // Fixed musical coordinates avoid shape changes at viewport edges.
    const points=row.points;row.points=[];
    let index=0;
    const put=(p,beat)=>append(row,{...p,beat,bend:p.bend+cents*.01*clamp(1-(clock.seconds(beat)-at)/time)});
    for(let i=0;i<=16;i++){
      const beat=!i?start:Math.min(end,clock.beat(at+dt*i/16));
      while(index<points.length&&points[index].beat<=beat){
        const p=points[index++];put(p,p.beat);
      }
      if(index)put(points[index-1],beat);
    }
    for(;index<points.length;index++)append(row,points[index]);
    return row;
  }
  function read(lane,n,focus){
    if(!active(lane,n))return plain;
    const prior=cache.get(n);
    const start=n.startTime,end=n.endTime,k=n.midiNote;
    if(prior && prior.lane===lane && prior.start===start && prior.end===end &&
      prior.expr===n.expression && prior.attr===n.midi2?.attribute && prior.key===k && prior.focus===focus)return prior.row;
    const row=series(),events=lane.voiceEvents||lane.playbackEvents||lane.events;
    cache.set(n,{lane,start,end,key:k,focus,row,expr:n.expression,attr:n.midi2?.attribute});
    if(tagged(n)){
      // Match the combined manager/channel/per-note stream used by the sampler.
      // Consume every change in order, keep at most one sample per display bin.
      const {initial:st,changes}=lane.expression(start,end,identity,n);
      append(row,capture(st,k,start,focus));
      const stride=Math.max(1,Math.ceil(changes.length/160));
      for(let i=0;i<changes.length;i++){
        const x=changes[i];
        E.apply(st,x.event);
        if((i+1)%stride===0||i===changes.length-1)append(row,capture(st,k,start+x.offset,focus));
      }
      return slideProfile(row,lane.slides?.get(n),start,end);
    }
    // At the exact attack both sides of a controller tie project to one
    // pixel. Read through the tick, exactly as for a seek into that note.
    const st=lane.at(start);
    append(row,capture(st,k,start,focus));
    const first=E.upper(events,start),last=E.upper(events,end);
    if(last-first>160){
      // Bounded even for a pedal drone spanning a very long performance.
      for(let i=1;i<=96;i++){
        const beat=start+(end-start)*i/96;
        append(row,capture(lane.at(beat),k,beat,focus));
      }
    }else for(let i=first;i<last;i++){
      const e=events[i];
      if(e.beat>=end)break;
      E.apply(st,e);
      if(e.type==='cc' && !supported.has(e.number) && e.number!==focus?.number)continue;
      if(e.type==='program' || e.type==='poly' && e.number!==k)continue;
      append(row,capture(st,k,e.beat,focus));
    }
    return slideProfile(row,lane.slides?.get(n),start,end);
  }
  // A live trace has its own audio-clock coordinates and no project state.
  // Only append changes. Coalesce controller bursts below one display pixel.
  const wallClock={seconds:identity,beat:identity};
  function live(row,glide){
    if(!glide)return row;
    if(row.rendered)return row.rendered;
    const start=row.points[0].beat,end=glide.at+glide.time;
    if(end<=start)return row;
    const time=end-start,cents=glide.cents*time/glide.time;
    return row.rendered=slideProfile({...row},{time,cents,clock:wallClock},start,end);
  }
  function observe(row,st,k,now,window){
    if(row.rendered)row.rendered=null;
    const last=row.points.at(-1);
    const point=capture(st||neutral,k,now);
    if(last && row.points.length>1 && now-last.beat<.007)point.beat=last.beat;
    append(row,point);
    if(row.points.length>512){
      let head=1;
      while(row.points[head+1]?.beat<=now-window)head++;
      if(head===1)row.points=row.points.filter((_,i)=>!(i%2) || i===row.points.length-1);
      else row.points.splice(0,head);
    }
  }
  // Horizontal = time right / pitch up. Falling = time up / pitch right.
  // Rising = past at top, time down / pitch right. u is distance in pixels
  // from the start of the visible part, without stretching clipped notes.
  function project(row,at,length,release=Infinity){
    const result=[],list=row.points;
    let prev=list[0];
    const add=(u,p)=>{
      const key=release<=u;
      result.push({u,r:width(p.gain)*(key?.68:1),bend:pitch(p.bend),accent:p.accent,value:p.value});
    };
    let first=0;
    while(first+1<list.length && at(list[first+1].beat)<=0)prev=list[++first];
    add(0,prev);
    function step(u,p){
      const gap=u-result.at(-1).u;
      if(gap>14)add(u-Math.min(7,gap*.27),prev);
      if(u-result.at(-1).u<.55 && result.length>1)result.pop();
      add(u,p);prev=p;
    }
    let pedal=release>0 && release<length;
    for(let i=first+1;i<list.length;i++){
      const p=list[i],u=at(p.beat);
      if(u>=length)break;
      if(pedal && u>=release){step(release,prev);pedal=false;}
      step(u,p);
    }
    if(pedal)step(release,prev);
    add(length,prev);
    return result;
  }
  // A single shape and one centreline for both views. The slot and hit
  // area stay anchored at the written key, including during a large bend.
  function path(c,points,axis,x,y,size,round){
    const a=points[0],b=points.at(-1),half=size*.5;
    const X=(u,v)=>axis?x+v:x+u;
    const Y=(u,v)=>axis?y+axis*u:y-v;
    const radius=Math.min(round,a.r*half,b.r*half,b.u*.4);
    const start=radius,end=b.u-radius;
    const mid=(i,d)=>{
      const p=points[i],u=p.u;
      if(u>start && u<end)c.lineTo(X(u,p.r*half*d),Y(u,p.r*half*d));
    };
    const corner=(u,v,t,z)=>c.quadraticCurveTo(X(u,v),Y(u,v),X(t,z),Y(t,z));
    const r0=a.r*half,r1=b.r*half;
    c.beginPath();c.moveTo(X(start,r0),Y(start,r0));
    for(let i=1;i<points.length-1;i++)mid(i,1);
    c.lineTo(X(end,r1),Y(end,r1));
    corner(b.u,r1,b.u,r1-radius);c.lineTo(X(b.u,-r1+radius),Y(b.u,-r1+radius));
    corner(b.u,-r1,end,-r1);
    for(let i=points.length-2;i>0;i--)mid(i,-1);
    c.lineTo(X(start,-r0),Y(start,-r0));
    corner(0,-r0,0,-r0+radius);c.lineTo(X(0,r0-radius),Y(0,r0-radius));
    corner(0,r0,start,r0);c.closePath();
  }
  function lines(c,row,points,axis,x,y,size,alpha){
    if(!row.bent && !row.focused && !row.accent)return;
    const end=points.at(-1).u;
    const stroke=(channel,weight,color)=>{
      let seen=false;
      c.beginPath();
      for(const p of points){
        const u=Math.max(1.45,Math.min(end-1.45,p.u));
        const v=p.r*(size*.5-.43)*channel(p);
        const a=axis?x+v:x+u,b=axis?y+axis*u:y-v;
        if(!seen){c.moveTo(a,b);seen=true;}
        else c.lineTo(a,b);
      }
      c.lineWidth=weight;c.strokeStyle=color;c.stroke();
    };
    c.save();c.lineJoin='round';c.lineCap='round';
    if(row.bent){
      if(size>10){
        c.globalAlpha=alpha*.32;stroke(()=>0,.85,'#111326');
      }
      c.globalAlpha=alpha*.74;stroke(p=>p.bend,Math.min(3.05,size*.44),'#15142e');
      c.globalAlpha=alpha;stroke(p=>p.bend,Math.min(1.55,size*.215),'#fcffff');
    }
    // Only the selected auxiliary controller is drawn in detail, so pan,
    // modulation and pressure do not obscure the pitch trace by default.
    if(row.focused && (!row.bent || size>=10)){
      c.globalAlpha=alpha*.84;stroke(p=>row.bent?-.94+(p.value??0)/310:((p.value??0)/127-.5)*1.55,1.45,'#181932');
    }else if(row.accent && size>7){
      c.globalAlpha=alpha*(.24+.46*row.accent);
      stroke(p=>.92-.24*p.accent,1.15,'#fff');
    }
    c.restore();
  }
  return {tint,weight,opacity,width,pitch,active,at,capture,series,observe,read,live,project,path,lines};
})();
if(typeof module!=='undefined')module.exports=NoteInk;
