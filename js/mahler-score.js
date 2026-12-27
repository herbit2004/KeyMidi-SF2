'use strict';
// Gustav Mahler, VIII. Symphonie. Universal Edition, 1911, plate 2772/3000.
// Shared score reader for the two reductions. No audio, MIDI or external libraries.
// A bar number always refers to the printed score, a beat to a quarter note.
const PITCH={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function pitch(name){
  if(typeof name==='number')return name;
  const m=/^([A-G])([b#]*)(-?\d)$/.exec(name);
  if(!m)throw Error('Bad written pitch '+name);
  return (1+Number(m[3]))*12+PITCH[m[1]]+(m[2].startsWith('b')?-1:1)*m[2].length;
}
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const TICK=960;
const tick=x=>Math.round(x*TICK)/TICK;
function ribbon(table){
  const data=[...table].sort((a,b)=>a[0]-b[0]);
  if(!data.length)return ()=>0;
  for(let i=1;i<data.length;i++)if(data[i-1][0]===data[i][0])throw Error('Double anchor at '+data[i][0]);
  return time=>{
    if(time<=data[0][0])return data[0][1];
    if(time>=data.at(-1)[0])return data.at(-1)[1];
    let lo=0,hi=data.length-1;
    while(hi>lo+1){
      const mid=(lo+hi)>>1;
      if(time>=data[mid][0])lo=mid;
      else hi=mid;
    }
    const [a,x]=data[lo],[b,y]=data[hi],u=(time-a)/(b-a);
    return x+(y-x)*u;
  };
}
// GM 1, zero based. Pan and room are sent as MIDI controls so an SMF keeps
// the spatial plan. The separate choirs do not share an expression channel.
// id / name / patch / channel / colour / CC7 / CC10 / CC91 / velocity trim / attack ms
const seats=[
  ['S','独唱与童声',53,0,'#ffceab',103,65,34,  3,  4],
  ['A','第一合唱团 · 女声',52,1,'#f194b4',94,50,38,  2,  2],
  ['B','第一合唱团 · 男声',52,2,'#d79ff1',91,58,38,  0,  7],
  ['Q','第二合唱团',52,3,'#ffb292',88,80,42, -2, 11],
  ['V','第一小提琴',48,4,'#8fc6ff',106,39,31, -2, -8],
  ['W','第二小提琴与中提琴',49,5,'#a6a5ff',105,53,28, -3,-13],
  ['C','大提琴与低音提琴',42,6,'#75e5d4',80,81,26, -2, -5],
  ['F','长笛与高音木管',73,7,'#92e7b4',75,57,32, -2,  6],
  ['L','单簧管与低音木管',71,8,'#9cd184',83,75,31, -4,  9],
  ['D','大鼓与镲',-1,9,'#ef8c85',92,74,30,  1,  0],
  ['H','圆号',60,10,'#f6c771',78,42,37, -2,  8],
  ['T','小号与远处铜管',56,11,'#f39b6f',91,76,44, -3, 14],
  ['R','长号与大号',57,12,'#cc975d',92,88,37, -5, 10],
  ['O','管风琴与簧风琴',19,13,'#bac5ef',97,64,35, -6, 13],
  ['P','竖琴与钢片琴',46,14,'#e6a7f4',69,48,32,  4,  3],
  ['K','定音鼓',47,15,'#ef9b89',91,60,30,  0,  0]
];
// The stock choir and strings contain several simultaneous layers.
// Shape their releases here so divisi and rolls fit in the 144-voice
// playback budget even through the transition at rehearsal 218.
const tails={S:485,A:445,B:425,Q:455,V:428,W:435,C:325,F:264,L:228,D:1350,
  H:384,T:470,R:370,O:490,P:610,K:328};
function score({first,last,title,meters=[[first,4,4]],key='Eb',keys=[],conduct,form,balance={},labels={},patches={},levels={},releases={},colours={}}){
  const notes=[],controllers=[],head={},length={},changes=[];
  let total=0,unit;
  for(let i=first;i<=last;i++){
    const next=meters.find(([bar])=>bar===i);
    if(next){
      const [,beatsPerMeasure,denominator,clickClocks]=next;
      changes.push({beat:total,beatsPerMeasure,denominator,...(clickClocks?{clickClocks}:{})});
      unit=beatsPerMeasure*4/denominator;
    }
    if(!unit)throw Error('Missing initial meter');
    head[i]=total;length[i]=unit;total+=unit;
  }
  head[last+1]=total;
  // Fractions in conductor tables are portions of one bar. In note lists
  // an explicit :duration and an offset are always measured in quarters.
  function at(bar,offset=0){
    const i=Math.floor(bar);
    if(head[i]==null)throw Error('Outside score '+bar);
    return head[i]+(length[i]||0)*(bar-i)+offset;
  }
  function add(id,bar,q,d,key,shift=0,weight=0,style=''){
    if(!seats.some(([k])=>k===id))throw Error('Unknown part '+id);
    const left=at(bar,q);
    if(!(d>0&&q>=0&&left+d<=total+1e-6))throw Error(id+' bar '+bar+' beat '+q+' duration '+d);
    const names=Array.isArray(key)?key:typeof key==='string'?key.split('+'):[key];
    const chord=names.map(x=>pitch(x)+shift);
    if(!chord.every(n=>n>=0&&n<=127&&Number.isInteger(n)))throw Error('Impossible register at '+bar);
    const event={id,bar,q,d,left,chord,weight,style};
    notes.push(event);
    return event;
  }
  function span(id,a,b,name,shift=0,weight=0,style=''){
    return add(id,Math.floor(a),at(a)-at(Math.floor(a)),at(b)-at(a),name,shift,weight,style);
  }
  function cc(id,bar,number,value,offset=0){controllers.push({id,beat:tick(at(bar,offset)),type:'cc',number,value});}
  // In each bar, lengths omitted share the remaining beats equally.
  // A hyphen is a rest, a tilde continues the exact preceding voicing.
  // ! accent, ^ tenuto, ' separated bow, , breath, . staccato, @n local trim.
  function line(id,bar,text,shift=0,weight=0){
    let previous=null;
    for(const raw of text.trim().split('|')){
      const items=raw.trim().split(/\s+/).map(word=>{
        const [sound,size]=word.split(':'),[name,w]=sound.split('@');
        const [n,v]=size?size.split('/').map(Number):[];
        const style=name.match(/[!^',.]+$/)?.[0]||'';
        return {name:name.slice(0,name.length-style.length),style,d:size?(v?n/v:n):0,w:w?Number(w):0};
      });
      const count=items.filter(i=>!i.d).length;
      const left=length[bar]-items.reduce((s,i)=>s+i.d,0);
      if(!(count?left>1e-8:Math.abs(left)<1e-7))throw Error(id+' length '+bar+' ('+raw+')');
      let q=0;
      for(const {name,style,d,w} of items){
        const len=d||left/count;
        if(name==='~'){
          if(!previous)throw Error('Orphan tie '+bar+' '+id);
          previous.d+=len;
          if(style)previous.style+=style;
        }else previous=name==='-'?null:add(id,bar,q,len,name,shift,w+weight,style);
        q+=len;
      }
      bar++;
    }
    return bar;
  }
  function roll(id,bar,q,d,key,number,from,to,shift=0){
    // Unequal rebounds and slight acceleration as the roll opens up.
    // The sum still reaches the exact end of the notated span.
    const widths=Array.from({length:number},(_,i)=>{
      const u=i/Math.max(1,number-1);
      return 1+clamp((to-from)*.016,-.14,.14)*(.5-u)+(i%2?.018:-.018);
    });
    const scale=d/widths.reduce((a,b)=>a+b,0);
    let offset=q;
    for(let i=0;i<number;i++){
      const v=from+(to-from)*i/Math.max(1,number-1),dt=widths[i]*scale;
      add(id,bar,offset,dt,key,shift,v+(i%2?-3:1),"'");
      offset+=dt;
    }
  }
  // Distinct conducting and section-dynamic tables keep a sustained chord
  // alive during a tempo change without repeating its attack.
  const tempo=ribbon(conduct.filter(x=>x[1]!=null).map(([b,t])=>[at(b),t]));
  const energy=ribbon(conduct.filter(x=>x[2]!=null).map(([b,,x])=>[at(b),x]));
  const shades=Object.entries(balance).map(([ids,table])=>[ids,ribbon(table.map(([b,x])=>[at(b),x]))]);
  const colourBySeat=new Map(Object.entries(colours).map(([id,table])=>[id,ribbon(table.map(([b,v])=>[at(b),v]))]));
  const expression=(id,pos)=>clamp(energy(pos)+shades.reduce((s,[ids,fn])=>s+(ids.includes(id)?fn(pos):0),0),28,124);
  function create(Project){
    const [{beat:_,...meter},...others]=changes;
    const sections=form.map(([b,name],i)=>({name,start:at(b),end:form[i+1]?at(form[i+1][0]):total}));
    const p={...Project.create(),...meter,title,key,ppq:TICK,bpm:tempo(0),midiEnd:total,
      meters:others,sections,markers:sections.map(({start,name})=>({beat:start,type:6,text:name})),tracks:[]};
    for(const [bar,name] of keys)Project.events.setKey(p,name,at(bar));
    let prev=p.bpm;
    const times=new Set(conduct.map(([bar])=>at(bar)));
    for(let i=.5;i<total;i+=.5)times.add(i);
    for(const beat of [...times].sort((a,b)=>a-b)){
      const bpm=Math.round(tempo(beat)*10)/10;
      if(beat>0&&beat<total&&prev!==bpm)p.tempos.push({beat:tick(beat),bpm});
      prev=bpm;
    }
    const clock=Project.clock(p);
    const delay=(beat,ms)=>clamp(tick(clock.beat(Math.max(0,clock.seconds(beat)+ms*.001))),0,total);
    for(const [id,name,gm,channel,color,vol,pan,room,trim,late] of seats){
      const events=notes.filter(e=>e.id===id).sort((a,b)=>a.left-b.left);
      if(!events.length)continue;
      const t=Project.track(gm<0?'128:0':'0:'+(patches[id]??gm),channel,{name:labels[id]||name,channel,color,
        tone:{attack:'SABQ'.includes(id)?19:'HTR'.includes(id)?9:0,release:releases[id]??tails[id],brightness:id==='F'?-3:0,resonance:0}});
      p.tracks.push(t);
      const send=(beat,number,value)=>t.events.push({type:'cc',beat:tick(beat),number,value:clamp(Math.round(value),0,127)});
      send(0,7,levels[id]??vol);send(0,10,pan);send(0,91,room);
      const choir='SABQ'.includes(id),string='VWC'.includes(id),brass='HTR'.includes(id),pit='KD'.includes(id);
      const high='SFV'.includes(id),ledger=new Map();
      for(const {bar,q,left,d,chord,weight,style,offsetMs=0,liftMs=0} of events){
        const tail=left+d,body=clock.seconds(tail)-clock.seconds(left);
        const x=expression(id,left),future=expression(id,Math.min(tail,left+1));
        const attack=style.includes('!'),tenuto=style.includes('^'),separate=style.includes("'"),breath=style.includes(',');
        const clipped=style.includes('.'),fast=d<=.34;
        const pulse=Math.abs(q)<1e-6?2:Math.abs(q%2)<1e-6?1:Math.abs(q%1)<1e-6?0:-2;
        const strength=43+.395*x+trim+pulse+weight+(attack?7:tenuto?3:0)+clamp((future-x)*.22,-3,3);
        const approach=clamp((future-x)*.6,-6,6);
        const lag=(left===0?0:late+(breath?3:0)-(attack?3:0)-approach)*(fast?.45:1);
        const gap=clipped?body*520:separate?Math.min(body*320,118):breath?Math.min(body*295,165):
          tenuto?5:choir?Math.min(body*35,17):brass?Math.min(body*88,41):string?Math.min(body*34,14):pit?13:id==='O'?6:24;
        // Additional millisecond offsets are reserved for entrances, breaths
        // and the staggered cutoff of the final chord.
        const startTime=delay(left,lag+offsetMs),stop=delay(tail,lag-gap+offsetMs-liftMs);
        for(const k of new Set(chord)){
          const edge=k===Math.max(...chord);
          const balance=chord.length>1?(edge?1:-3):0;
          const velocity=clamp(Math.round(strength+balance-(high&&k>84?3:0)),23,110);
          const n={midiNote:k,startTime,endTime:Math.max(stop,startTime+2/TICK),velocity,
            release:Math.round(24+velocity*.36+(breath?13:0))};
          const last=ledger.get(k);
          // Several original desks can converge in one GM section. Collapse
          // their unison, or lift before the next attack of the same key.
          if(last&&Math.abs(last.startTime-startTime)<Math.min(.046,d/3)){
            last.endTime=Math.max(last.endTime,n.endTime);last.velocity=Math.max(last.velocity,n.velocity);
          }else{
            if(last&&last.endTime>=startTime)last.endTime=Math.max(last.startTime+1/TICK,delay(startTime,-(fast?5:14)));
            t.notes.push(n);ledger.set(k,n);
          }
        }
      }
      t.notes.sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
      // Controllers stay sparse in rests. Restore expression just ahead of
      // each entry including anticipations of slow strings.
      const points=new Set([0]);
      for(const event of events){
        const start=Math.max(0,Math.floor((event.left-.07)*4)*.25);
        for(let x=start;x<event.left+event.d;x+=.25)points.add(x);
      }
      let lastX=-1,lastT=-1;
      for(const pos of [...points].sort((a,b)=>a-b)){
        const x=Math.round(expression(id,pos));
        if(x!==lastX)send(pos,11,x);
        const tint=colourBySeat.get(id)?.(pos)||0;
        const colour=Math.round(52+(x-60)*.22+(string?-2:brass?2:0)+tint);
        if(!pit&&(lastT<0||Math.abs(lastT-colour)>=4)){send(pos,74,colour);lastT=colour;}
        lastX=x;
      }
      for(const {id:dest,...event} of controllers)if(dest===id)t.events.push(event);
      t.events.sort(Project.events.compare);
    }
    require('../tools/ensemble-mix.cjs')(first===1?'mahler-viii':'mahler-finale',p);
    Project.events.compile(p);
    return p;
  }
  return {add,line,span,roll,cc,notes,at,create};
}
module.exports={score,pitch,seats};
