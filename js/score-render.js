'use strict';

// A page is just the current band of measures. SVG symbols are paths, so
// the offline editor does not depend on installed music fonts.
const ScoreRender=(()=>{
  const N=typeof module!=='undefined'?require('./notation'):Notation;
  const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
  const fmt=v=>Math.round(v*100)/100;
  const path=(d,cls='staffStroke',attrs='')=>'<path class="'+cls+'" d="'+d+'" '+attrs+'/>';
  const line=(x,y,a,b,cls)=>path('M'+fmt(x)+' '+fmt(y)+'L'+fmt(a)+' '+fmt(b),cls);
  const group=(x,y,k,content)=>'<g transform="translate('+fmt(x)+' '+fmt(y)+') scale('+k+')">'+content+'</g>';
  const dot=(x,y,r=1.65)=>'<circle cx="'+fmt(x)+'" cy="'+fmt(y)+'" r="'+r+'" fill="currentColor"/>';
  const txt=(x,y,text,cls='')=>'<text class="'+cls+'" x="'+fmt(x)+'" y="'+fmt(y)+'">'+String(text).replace(/[<>&]/g,'')+'</text>';
  const clefPath={
    G:path('M-4 10C-14 3 0 -3 4 5C9 15 -4 20 -10 12C-17 2 0 -6 2 -15C4 -20 2 -24 0 -25C-8 -20 -4 -9 -2 1L2 18Q4 27 -4 25','staffClef')+dot(-4,23,3.1),
    F:path('M-10 -3C-11 -16 8 -15 3 -1Q2 5 -10 11Q10 5 7 -7C4 -18 -15 -15 -10 -3Z','staffFill')+dot(-8,-4,3.5)+dot(11,-10)+dot(11,-4),
    C:path('M-8 -15V15M-5 -15V15M0 0Q3 -18 9 -13C14 -7 8 -1 3 -4L0 0L3 4C8 1 14 7 9 13Q3 18 0 0','staffClef'),
    percussion:path('M-6 -9h4v18h-4Zm8 0h4v18H2Z','staffFill')
  };
  const accidental={
    1:path('M-2 -6V8M2 -8V6M-4 -1L4 -4M-4 4L4 1'),
    '-1':path('M-2 -10V5Q5 0 2 -2Q0 -4 -2 -1'),
    0:path('M-2 -8V4L2 2V-4L-2 -2M2 2V8'),
    2:path('M-3 -3L3 3M3 -3L-3 3'),
    '-2':path('M-4 -10V5Q3 0 0 -2Q-2 -4 -4 -1M0 -10V5Q7 0 4 -2Q2 -4 0 -1')
  };
  const keySteps={G:[[4,1,5,2,-1,3,0],[0,3,-1,2,-2,1,-3]],F:[[2,-1,3,0,-3,1,-2],[-2,1,-3,0,-4,-1,-5]],
    C:[[3,0,4,1,-2,2,-1],[-1,2,-2,1,-3,0,-4]]};
  function keySymbols(key,x,y,clef){
    const f=N.fifths(key);
    if(!f || clef==='percussion')return '';
    return keySteps[clef][f<0?1:0].slice(0,Math.abs(f)).map((d,i)=>group(x+8*i,y-d*4,.9,accidental[Math.sign(f)])).join('');
  }
  function restSymbol(i){
    if(i.whole||i.type==='whole')return path('M-5 -8H5V-4H-5Z','staffFill');
    if(i.type==='half')return path('M-5 0H5V-4H-5Z','staffFill');
    if(i.type==='quarter')return path('M-2 -9L3 -3L0 1L3 5Q-6 0 -1 10Q-8 4 -1 2L-3 -2L0 -5Z','staffFill');
    const n=Math.max(1,N.types.indexOf(i.type)-2);
    return path('M3 -5L-1 '+(5*n+3))+Array.from({length:n},(_,j)=>group(-1.5*j,5*j,1,dot(-2,-5,1.9)+path('M-3 -5Q0 -1 3 -5'))).join('');
  }
  function render({bars,track,clock,notes,width,height,clefs,selected,chords=[],readable=false}){
    const pages=N.measures(track,clock,bars,notes,clefs,readable),nodes=[],spans=[],chair=[],foreground=[],heads=[],held=new Map();
    const nst=clefs.length,drums=clefs[0]==='percussion',natural=nst>1?192:116;
    const scale=clip(height/natural,.72,1.35),h=Math.max(natural,height/scale);
    const centers=clefs.map((_,i)=>h/2+6+(i-(nst-1)/2)*84);
    const layout=pages.map((bar,index)=>{
      const showKey=!index||bar.key!==pages[index-1].key,showTime=!index||bar.meter!==pages[index-1].meter;
      const indent=(showKey&&!drums?Math.abs(N.fifths(bar.key))*8:0)+(showTime?22:0)+(index?17:42);
      const onset=new Map([[bar.start,20],[bar.end,14]]);
      for(const lane of bar.lanes)for(const i of lane.items){
        const acc=i.entries?.filter(e=>e.acc!=null).length||0;
        const w=i.entries?23+Math.min(3,acc)*7+(i.dots||0)*4:14;
        onset.set(i.beat,Math.max(w,onset.get(i.beat)||0));
      }
      const ticks=[...onset].sort((a,b)=>a[0]-b[0]);
      const base=indent+ticks.reduce((sum,[,w])=>sum+w,0);
      return {bar,showKey,showTime,indent,ticks,base};
    });
    const base=layout.reduce((a,v)=>a+v.base,16),w=Math.max(base,width/scale);
    const extra=(w-base)/layout.length;
    let left=8;
    for(const {bar,showKey,showTime,indent,ticks,base:minimum} of layout){
      const right=left+minimum+extra,span=bar.end-bar.start;
      let cursor=left+indent;
      const points=ticks.map(([beat,slot],i)=>{
        const x=i===ticks.length-1?right:cursor+slot/2+extra*(beat-bar.start)/span;
        cursor+=slot;return {beat,x};
      });
      const pos=beat=>{
        const index=points.findIndex(p=>p.beat>=beat-1e-8);
        if(index<0)return right;
        if(!index||Math.abs(points[index].beat-beat)<1e-8)return points[index].x;
        const a=points[index-1],b=points[index];return a.x+(b.x-a.x)*(beat-a.beat)/(b.beat-a.beat);
      };
      spans.push({left,right,points,start:bar.start,end:bar.end,bar:bar.bar});
      chair.push(txt(left+2,14,bar.bar,'staffNumber'));
      const tempo=clock.tempo(bar.start);
      if(tempo.beat===bar.start)chair.push(txt(left+27,14,'♩ '+fmt(tempo.bpm),'staffTempo'));
      for(const c of chords)if(c.start>=bar.start&&c.start<bar.end)chair.push(txt(pos(c.start),14,c.symbol,'staffHarmony'));
      for(const k of clock.keys)if(k.beat>bar.start&&k.beat<bar.end)chair.push(txt(pos(k.beat),14,k.key,'staffHarmony'));
      for(const [staff,center] of centers.entries()){
        const clef=clefs[staff];
        for(let j=-2;j<=2;j++)chair.push(line(left,center+j*8,right,center+j*8,'staffRule'));
        chair.push(line(left,center-16,left,center+16,'staffBar'),line(right,center-16,right,center+16,'staffBar'));
        if(left===8)chair.push(group(left+16,center,1,clefPath[clef]));
        if(showKey)chair.push(keySymbols(bar.key,left+(left===8?36:7),center,clef));
        if(showTime){
          const x=left+indent-14;
          chair.push(txt(x,center-2,bar.meter.beatsPerMeasure||4,'staffMeter'),txt(x,center+12,bar.meter.denominator,'staffMeter'));
        }
      }
      if(nst>1)chair.push(line(left,centers[0]+16,left,centers[1]-16,'staffBar'),line(right,centers[0]+16,right,centers[1]-16,'staffBar'));
      const crowded=new Map();
      for(const lane of bar.lanes){
        const same=bar.lanes.filter(l=>l.staff===lane.staff),rank=same.indexOf(lane);
        const staff=lane.staff-1,center=centers[staff],clef=clefs[staff],mid=N.middle(clef);
        const beamUnit=bar.meter.unit*((bar.meter.beatsPerMeasure>3 && bar.meter.beatsPerMeasure%3===0 && bar.meter.denominator>=8)?3:1);
        let beam=[];
        function flush(){
          if(!beam.length)return;
          const direction=beam.reduce((a,c)=>a+c.dir,0)>=0?1:-1;
          const baseY=direction>0?Math.max(...beam.map(a=>a.high))+23:Math.min(...beam.map(a=>a.low))-23;
          for(const [j,b] of beam.entries()){
            const x=b.x-direction*4.3,y=direction>0?b.low:b.high;
            foreground.push(line(x,y,x,baseY,'staffStem'));
            if(beam.length>1){
              const next=beam[j+1];
              if(next)foreground.push(line(x,baseY,next.x-direction*4.3,baseY,'staffBeam'));
              for(let k=1;k<b.flags;k++){
                const yy=baseY-direction*k*4.5;
                if(next&&next.flags>k)foreground.push(line(x,yy,next.x-direction*4.3,yy,'staffBeam'));
                else if(!(beam[j-1]?.flags>k))foreground.push(line(x,yy,x+(next?7:-7),yy,'staffBeam'));
              }
            }else for(let k=0;k<b.flags;k++){
              const yy=baseY-direction*k*4;
              foreground.push(path('M'+x+' '+yy+'q8 '+(-direction*4)+' 6 '+(-direction*12),'staffFlag'));
            }
          }
          if(beam.length>1&&beam[0].actual)foreground.push(txt((beam[0].x+beam.at(-1).x)/2,baseY+direction*9+3,beam[0].actual,'staffTuplet'));
          beam=[];
        }
        for(const item of lane.items){
          const x=item.whole?(points[0].x+right)/2:pos(item.beat)-(item.grace?11:0);
          if(!item.entries){
            flush();
            const y=center+(same.length>1?(rank?10:-10):0);
            chair.push(group(x,y,1,restSymbol(item)+(item.dots?dot(7,-4):'')));
            continue;
          }
          const rendered=item.entries.slice().sort((a,b)=>b.degree-a.degree);
          const locations=[];
          let accidental=0,shift=0,last=-100;
          for(const e of rendered){
            let d=e.degree-mid,octave=0;
            while(d>10){d-=7;octave++;}
            while(d< -10){d+=7;octave--;}
            const y=center-d*4;
            const collision=lane.staff+'|'+item.beat+'|'+d;
            const c=crowded.get(collision)||0;crowded.set(collision,c+1);
            shift=last-d===1&&!shift?9:0;last=d;
            const xx=x+shift+c*7,n=e.n,q=n.notation||{};
            for(let row=6;row<=Math.abs(d);row+=2){
              const yy=center-row*Math.sign(d)*4;chair.push(line(xx-8,yy,xx+8,yy,'staffLedger'));
            }
            const art=(q.staccato?dot(0,d>=0?-9:9,1.4):'')+(q.tenuto?line(-4,d>=0?-9:9,4,d>=0?-9:9):'')+
              (q.accent?path('M-4 -13L4 -11L-4 -9'):'')+(q.fermata?path('M-5 -10Q0 -19 5 -10')+dot(0,-11,1.2):'');
            const open=item.type==='whole'||item.type==='half',hollow=open?'staffHollow':'staffFill';
            const head=drums&&[42,44,46,49,51,53,57,59].includes(n.midiNote)?path('M-4 -4L4 4M4 -4L-4 4','staffCross'):
              '<ellipse class="'+hollow+'" rx="'+(item.type==='whole'?5.9:5)+'" ry="3.45" transform="rotate(-18)"/>';
            const dots=Array.from({length:item.dots||0},(_,i)=>dot(8+i*5,d%2?0:-3.5,1.35)).join('');
            const acc=e.acc==null?'':group(-11-shift-accidental++*7,0,.95,accidentalSymbol(e.acc));
            const high=octave?txt(0,octave>0?-9:15,Math.abs(octave)*7+1+(octave>0?'va':'vb'),'staffOctave'):'';
            const index=nodes.push({x:xx,y,n,entry:e,beat:item.beat,voice:lane.voice,staff:lane.staff,octave})-1;
            const on=selected.has(n);
            heads.push('<g data-note="'+index+'" aria-selected="'+on+'" class="staffNote'+(n.muted?' muted':'')+'" transform="translate('+fmt(xx)+' '+fmt(y)+')">'+
              '<ellipse class="staffHalo" rx="10" ry="8"/><circle r="9" fill="transparent"/>'+
              group(0,0,item.grace?.7:1,head+acc+dots+high+art)+'</g>');
            if(e.from||q.slurStop&&!e.to){
              const id=e.from?n:'s'+lane.staff+'|'+lane.voice;
              const a=held.get(id)||{x:Math.max(1,xx-17),y};
              const bias=e.from?7:-10;
              foreground.push(path('M'+(a.x+4)+' '+(a.y+bias)+' Q'+((a.x+xx)/2)+' '+((a.y+y)/2+bias*2)+' '+(xx-4)+' '+(y+bias),'staffTie'));
              held.delete(id);
            }
            if(e.to)held.set(n,{x:xx,y});
            if(q.slurStart&&!e.from)held.set('s'+lane.staff+'|'+lane.voice,{x:xx,y});
            locations.push(y);
          }
          const low=Math.min(...locations),high=Math.max(...locations);
          const dir=same.length>1?(rank%2?1:-1):(low+high)/2<=center?1:-1;
          const flags=Math.max(0,N.types.indexOf(item.type)-2),beatGroup=Math.floor((item.beat-bar.start)/beamUnit+1e-7);
          if(beam.length&&(!flags||beam[0].beatGroup!==beatGroup||item.grace||beam[0].actual!==item.actual))flush();
          if(item.type!=='whole')beam.push({x,low,high,flags,dir,beatGroup,actual:item.actual});
          if(!flags || item.grace)flush();
        }
        flush();
      }
      left=right;
    }
    for(const [id,a] of held)if(typeof id!=='string')foreground.push(path('M'+(a.x+4)+' '+(a.y+7)+' Q'+(a.x+12)+' '+(a.y+14)+' '+(w-7)+' '+(a.y+7),'staffTie'));
    return {width:w*scale,height:h*scale,scale,centers,spans,nodes,clefs,
      html:'<g transform="scale('+scale+')"><g class="staffUnder">'+chair.join('')+'</g><g class="staffInk">'+foreground.join('')+'</g>'+heads.join('')+'</g>'};
  }
  const accidentalSymbol=alter=>accidental[alter]||'';
  function xAt(page,beat){
    const span=page.spans.find(v=>v.end>beat)||page.spans.at(-1),pts=span.points;
    const k=pts.findIndex(p=>p.beat>=beat);
    if(k<1)return (k<0?span.right:pts[0].x)*page.scale;
    const a=pts[k-1],b=pts[k];
    return (a.x+(b.x-a.x)*(beat-a.beat)/(b.beat-a.beat))*page.scale;
  }
  function at(page,x,y){
    x/=page.scale;y/=page.scale;
    const span=page.spans.find(v=>v.right>x)||page.spans.at(-1),pts=span.points;
    const k=pts.findIndex(p=>p.x>=x);
    let beat=span.start;
    if(k<0)beat=span.end;
    else if(k){const a=pts[k-1],b=pts[k];beat=a.beat+(b.beat-a.beat)*(x-a.x)/(b.x-a.x);}
    const staff=page.centers.length>1&&y>(page.centers[0]+page.centers[1])/2?2:1;
    const degree=N.middle(page.clefs[staff-1])+Math.round((page.centers[staff-1]-y)/4);
    return {beat,staff,degree,span};
  }
  return {render,xAt,at};
})();
if(typeof module!=='undefined')module.exports=ScoreRender;
