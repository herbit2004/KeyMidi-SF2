'use strict';
// Performance utilities shared by two independent excerpts from the
// 1921 Éditions Russes de Musique edition, plate R.M.V. 197b.
// The score is entered in the two companion files. No MIDI/recording input.
const Project=require('./project');
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
// Divisible by 16, 5, 7 and 9. Quintuplets, septuplets and nested triplets
// all land on integer MIDI ticks. A bar always starts on a quarter.
const ppq=5040;
const ticks=beat=>Math.round(beat*ppq),grid=beat=>ticks(beat)/ppq;
const nat={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function pitch(name){
  const m=/^([A-G])(bb|[#bx]?)([0-8])$/.exec(name);
  if(!m)throw Error('Unreadable pitch '+name);
  return 12*(+m[3]+1)+nat[m[1]]+({'':0,b:-1,'#':1,x:2,bb:-2})[m[2]];
}
function metre(bars,changes){
  const offsets=[],counts=[],meters=[];
  let count=changes[1],u=0;
  for(let b=1;b<=bars;b++){
    if(changes[b]&&changes[b]!==count){
      count=changes[b];meters.push({beat:u,beatsPerMeasure:count,denominator:4});
    }
    if(!Number.isInteger(count))throw Error('Meter at bar '+b);
    offsets[b]=u;counts[b]=count;u+=count;
  }
  offsets[bars+1]=u;
  const at=(b,x=0)=>{
    if(offsets[b]==null)throw Error('Bar '+b);
    return offsets[b]+x/4;
  };
  return {bars,at,counts,meters,end:u};
}
// DSL. Offsets, units and durations in sixteenths. "A4+B4" = simultaneous,
// "A4,B4|C5" = two small notes before C5. A colon overrides the unit.
// > marcato, ! sforzando, . staccato, _ tenuto, ~ slurred. Written pitches
// are converted immediately to sounding pitches. Rests are hyphens.
function parts(clock){
  const notes=[];
  const part=(id,trans=0,defaultVelocity=78)=>(bar,x,unit,line,velocity=defaultVelocity)=>{
    for(const token of line.trim().split(/\s+/)){
      const [text,ratio]=token.split(':');
      const [num,den=1]=ratio?ratio.split('/').map(Number):[unit];
      const len=num/den;
      if(!Number.isFinite(len)||len<=0||x<0||x>=clock.counts[bar]*4-1e-6)
        throw Error([id,bar,x,token,line].join(' '));
      const mark=(text.match(/^[>!.~_]+/)||[''])[0],core=text.slice(mark.length);
      const data=core.split('|'),chord=data.pop(),grace=data.length?data[0].split(',').map(k=>pitch(k)+trans):[];
      if(chord!=='-'){
        const keys=chord.split('+').map(k=>pitch(k)+trans);
        keys.forEach((key,j)=>{
          if(key<0||key>127)throw Error(id+' '+token);
          notes.push({id,bar,x,beat:clock.at(bar,x),key,len,mark,velocity,grace:j?[]:grace});
        });
      }
      x+=len;
    }
    return x;
  };
  return {notes,part};
}
function curve(at,points){
  const list=points.map(([b,v,x])=>[at(b,x),v]);
  for(let i=1;i<list.length;i++)if(list[i][0]<=list[i-1][0])throw Error('Curve '+points[i]);
  return beat=>{
    let lo=0,hi=list.length;
    while(lo+1<hi){let mid=lo+hi>>1;if(list[mid][0]<=beat)lo=mid;else hi=mid;}
    if(!list[lo+1])return list[lo][1];
    const [a,v]=list[lo],[b,z]=list[lo+1];
    return v+clamp((beat-a)/(b-a),0,1)*(z-v);
  };
}
function perform(id,source,lag,clock,interpret,graceSize,monophonic){
  const pile=new Map(),end=ticks(clock.end);
  function add(n,key,when,off,velocity){
    const begin=Math.max(0,ticks(when)),finish=Math.min(end,ticks(off));
    if(begin>=finish)throw Error('Nonpositive note '+JSON.stringify(n));
    if(!pile.has(begin))pile.set(begin,new Map());
    const chord=pile.get(begin);
    const earlier=chord.get(key),v=clamp(Math.round(velocity),1,126);
    if(earlier){
      earlier.velocity=Math.max(v,earlier.velocity);
      earlier.endTime=Math.max(finish/ppq,earlier.endTime);
    }else chord.set(key,{midiNote:key,startTime:begin/ppq,endTime:finish/ppq,velocity:v});
  }
  for(let n of source)if(n.id===id){
    const {offset=0,gate,velocity}=interpret(n);
    const when=n.beat+lag/1000+offset;
    const size=graceSize(n);
    for(let j=0;j<n.grace.length;j++){
      const delta=(n.grace.length-j)*size;
      add(n,n.grace[j],when-delta,when-delta+size*.91,velocity-16+j*4);
    }
    add(n,n.key,when,when+gate/4,velocity);
  }
  const result=[],prior=new Map();
  for(const [tick,chord] of [...pile].sort((a,b)=>a[0]-b[0])){
    for(const key of [...chord.keys()].sort((a,b)=>a-b)){
      if(monophonic&&chord.size>1)throw Error('Multiple pitches on solo desk '+id+' '+tick);
      const n=chord.get(key),old=monophonic?result.at(-1):prior.get(key);
      // Simultaneous divisi sometimes reach a unison on *different*
      // subdivisions. A single channel cannot pronounce that attack twice
      // in less than one 32nd of a quarter. Keep the composite envelope.
      if(!monophonic&&old&&old.endTime>=n.startTime-.003&&n.startTime-old.startTime<1/32){
        old.endTime=Math.max(old.endTime,n.endTime);
        old.velocity=Math.max(old.velocity,n.velocity);
        continue;
      }
      if(old&&old.endTime>=(tick-2)/ppq)old.endTime=(tick-3)/ppq;
      if(old&&old.endTime<=old.startTime)throw Error('Duplicate '+id+' '+key+' '+tick);
      result.push(n);prior.set(key,n);
    }
  }
  return result;
}
// Only sample active passages. An inactive desk need not carry thousands
// of control changes. Reset special controllers before the next entrance.
function automate(t,id,clock,mix,expression,control){
  const [volume,pan,room]=mix,events=t.events;
  function put(type,value,beat,number){
    const e={beat:grid(beat),type,value:Math.round(value)};
    if(number!=null)e.number=number;
    events.push(e);
  }
  const cc=(number,v,b=0)=>put('cc',clamp(v,0,127),b,number);
  const bend=(cents,b)=>put('bend',clamp(cents*8192/200,-8192,8191),b);
  const pc=(patch,b)=>put('program',patch,b-1/ppq);
  cc(7,volume);cc(10,pan);cc(91,room);
  const sample=new Set([0]);
  for(const n of t.notes){
    sample.add(ticks(Math.min(Math.round(n.startTime*24)/24,n.startTime)));
    for(let b=Math.ceil(n.startTime*8)/8;b<n.endTime-.01;b+=.125)sample.add(ticks(b));
  }
  let current;
  for(const tick of [...sample].sort((a,b)=>a-b)){
    const value=clamp(Math.round(expression(id,tick/ppq)),1,127);
    if(current!==value){cc(11,value,tick/ppq);current=value;}
  }
  control({t,id,cc,bend,pc,volume});
  if(current!==127)cc(11,127,clock.end);
  events.sort(Project.events.compare);
}
function vocabulary(){
  const en={};
  const label=(zh,english)=>{
    if(en[zh]&&en[zh]!==english)throw Error('Duplicate translation '+zh);
    en[zh]=english;
    return zh;
  };
  return {en,label};
}
function realise(song){
  const {entry,clock,desks,notation,tempo,markers,form,key,folders,interpret,graceSize,
    expression,control}=song;
  const {at,counts,meters,end}=clock;
  const p=Object.assign(Project.create(),{
    title:entry.title,bpm:tempo[0][1],key,ppq,font:'TimGM6mb.sf2',midiEnd:end,
    beatsPerMeasure:counts[1],denominator:4,meters,
    tempos:tempo.slice(1).map(([b,bpm,x])=>({beat:grid(at(b,x)),bpm})),
    markers:markers.map(([b,text,x])=>({beat:grid(at(b,x)),text,type:7})),
    folders:Object.entries(folders).map(([id,name])=>({id,name})),tracks:[]
  });
  for(let i=1;i<p.tempos.length;i++)if(p.tempos[i].beat<=p.tempos[i-1].beat)
    throw Error('Unexpected tempo order at '+p.tempos[i].beat);
  const source=notation();
  for(const n of source)if(!desks.some(d=>d[0]===n.id))throw Error('Missing part '+n.id);
  const start=i=>form[i]?grid(at(form[i][0],form[i][2])):end;
  if(song.signatures)p.meta=song.signatures.map(([bar,value])=>({
    beat:at(bar),type:89,data:Project.events.keyBytes(value)
  }));
  p.sections=form.map(([,name],i)=>({name,start:start(i),end:start(i+1)}));
  for(const [id,patch,channel,folder,name,color,volume,pan,room,release,brightness,lag,detune=0,clef='G'] of desks){
    const t=Project.track(patch,p.tracks.length,{
      name,channel,folder,color,level:song.level??1,fontId:'builtin',fontName:p.font,
      tone:{release,brightness},detune,clefs:[clef]
    });
    t.notes=perform(id,source,lag,clock,interpret,graceSize,song.mono?.includes(id));
    if(!t.notes.length)throw Error('Empty track '+name);
    automate(t,id,clock,[volume,pan,room],expression,control);
    t.clips=p.sections.filter(s=>t.notes.some(n=>n.startTime>=s.start&&n.startTime<s.end));
    p.tracks.push(t);
  }
  return Project.parse(require('../tools/ensemble-mix.cjs')(entry.id,p));
}
module.exports={ppq,metre,parts,curve,realise,vocabulary};
