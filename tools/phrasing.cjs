'use strict';

// Offline notation helpers for the instrumental arrangements. Bar numbers
// start at 1. Steps are sixteenths, lag is in 480 PPQ ticks. Everything in
// the result is editable project data; the player needs none of this file.
const bends={
  lip:    [[0,-1040],[.08,-310],[.17,65],[.27,0]],
  scoop:  [[0,-3270],[.08,-1160],[.15,-225],[.25,64],[.33,0]],
  fall:   [[0,0],[.60,0],[.81,-450],[.94,-1860],[.99,-3480],[1,0]],
  curl:   [[0,0],[.14,540],[.25,1220],[.54,870],[.83,0]],
  fret:   [[0,-4080],[.25,0]],
  half:   [[0,0],[.13,170],[.34,4130],[.42,4096],[.96,4096],[1,0]],
  bend:   [[0,0],[.12,250],[.29,7370],[.37,8191],[.95,8191],[1,0]],
  arch:   [[0,0],[.08,340],[.26,7980],[.34,8191],[.51,8191],[.66,6240],[.81,680],[.88,0]],
  return: [[0,4096],[.28,4096],[.51,3120],[.65,420],[.73,0]]
};
module.exports=function score(Project,{title,bars,form,bpm,tempos,key,meter=[4,4]}){
  const p={...Project.create(),title,key,bpm,tracks:[]};
  [p.beatsPerMeasure,p.denominator]=meter;
  if(meter[2])p.clickClocks=meter[2];
  const width=Project.bar(p),grid=b=>Math.round(b*p.ppq)/p.ppq;
  const at=(bar,step=0,lag=0)=>grid((bar-1)*width+step/4+lag/p.ppq);
  p.tempos=tempos.map(([bar,bpm,step])=>({beat:at(bar,step),bpm}));
  p.sections=form.map(([bar,name],i)=>({name,start:at(bar),end:at(form[i+1]?.[0]||bars+1)}));

  function send(t,number,beat,value){
    const e=number===null?{type:'bend'}:{type:'cc',number};
    t.events.push({...e,beat:grid(beat),value:Math.round(value)});
  }
  function curve(t,number,points){
    let previous;
    const emit=(beat,x)=>{
      const v=Math.round(x);
      if(v!==previous)send(t,number,beat,v);
      previous=v;
    };
    emit(...points[0]);
    for(let i=1;i<points.length;i++){
      const [a,lo]=points[i-1],[b,hi]=points[i];
      if(hi===lo)continue;
      // Sample rapidly on pitch slides. Wide volume moves only need a new
      // message when the rounded 7-bit value actually changes.
      const count=Math.min(Math.abs(hi-lo),Math.max(1,Math.ceil((b-a)*(number===null?44:7))));
      for(let j=1;j<=count;j++)emit(a+(b-a)*j/count,lo+(hi-lo)*j/count);
    }
  }
  const envelope=(t,number,bar,points)=>curve(t,number,points.map(([x,v])=>[at(bar,x),v]));
  const cc=(t,number,bar,x,v)=>send(t,number,at(bar,x),v);
  function part(name,patch,channel,level,volume,pan,roomSend,extra={}){
    const t=Project.track(patch,p.tracks.length,{name,channel,level,roomSend,...extra});
    p.tracks.push(t);
    // Put the panoramic position and part balance into the MIDI as well.
    send(t,7,0,volume);
    if(pan!==64)send(t,10,0,pan);
    if(roomSend)send(t,91,0,Math.round(roomSend*100));
    if(t.chorusSend)send(t,93,0,Math.round(t.chorusSend*90));
    return t;
  }
  function note(t,bar,x,midiNote,duration,velocity,art,lag=0){
    const startTime=at(bar,x,lag),endTime=at(bar,x+duration,lag);
    const n={startTime,endTime,midiNote,velocity};
    t.notes.push(n);
    if(!art)return n;
    if(!bends[art] && art!=='sing')throw Error('Unknown articulation '+art);
    const pos=u=>startTime+(endTime-startTime)*u;
    if(bends[art])curve(t,null,bends[art].map(([u,v])=>[pos(u),v]));
    if(art==='sing' || duration>=5 && art!=='fall'){
      curve(t,1,[[startTime,0],[pos(.39),0],[pos(.74),32],[pos(.95),21],[endTime,0]]);
    }
    return n;
  }
  function line(t,bar,notes,lag=0){
    for(const [x,key,d,v,art,delta=0] of notes)note(t,bar,x,key,d,v,art,lag+delta);
  }
  function finish(){
    for(const t of p.tracks){
      // Leave the instruments ready for another take after the last release.
      if(t.events.some(e=>e.number===11))send(t,11,at(bars+1,0,-1),127);
      t.notes.sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
      t.events.sort(Project.events.compare);
      t.clips=p.sections.filter(({start,end})=>t.notes.some(n=>n.startTime>=start && n.startTime<end)
        || t.events.some(e=>e.beat>=start && e.beat<end)).map(section=>({...section}));
    }
    Project.events.compile(p);
    return p;
  }
  return {part,note,line,envelope,cc,finish};
};
