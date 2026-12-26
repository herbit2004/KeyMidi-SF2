'use strict';

// Score geometry uses written steps. Music timing always uses quarter notes.
// The score, roll and playback all reference the same note objects.
const Notation = (() => {
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const steps='CDEFGAB',semitones=[0,2,4,5,7,9,11],epsilon=1e-7;
  const mod=(v,d)=>(v%d+d)%d;
  const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
  const fifths=k=>{const v=E.keyBytes(k)[0];return v>127?v-256:v;};
  const signature=(key,step)=>{
    const n=fifths(key),order=n<0?'BEADGCF':'FCGDAEB';
    return order.slice(0,Math.abs(n)).includes(step)?Math.sign(n):0;
  };
  const pitch=({step,octave,alter=0})=>(octave+1)*12+semitones[steps.indexOf(step)]+alter;
  const degree=({step,octave})=>octave*7+steps.indexOf(step);
  function letter(pos,key='C',acc){
    const step=steps[mod(pos,7)];
    return {step,octave:Math.floor(pos/7),alter:acc??signature(key,step)};
  }
  function spell(midiNote,key='C',hint=null){
    if(hint && pitch(hint)===midiNote)return {step:hint.step,alter:hint.alter||0,octave:hint.octave};
    const octave=Math.floor(midiNote/12)-1,f=fifths(key);
    let best=Infinity,spelling;
    // Include B-sharp/C-flat at octave boundaries in sharp/flat keys.
    for(let pos=octave*7-1;pos<=octave*7+7;pos++){
      const p=letter(pos,key,0),a=midiNote-pitch(p);
      if(Math.abs(a)>1)continue;
      const distance=Math.abs(a-signature(key,p.step))*4+Math.abs(a)+(f<0?a>0:a<0);
      if(distance<best){best=distance;spelling={...p,alter:a};}
    }
    return spelling;
  }
  const drumPositions=new Map([[35,24],[36,25],[38,28],[37,28],[40,29],[41,26],[43,27],[45,29],[47,30],
    [48,31],[50,32],[42,33],[44,23],[46,34],[49,35],[51,32],[53,34],[57,36],[59,33]]);
  const drumPosition=m=>drumPositions.get(m)??(28+mod(m,7)-3);
  const drumPitch=d=>[...drumPositions].find(([m,i])=>i===d)?.[0]??38;
  function clefs(track){
    if(track.patch.startsWith('128:'))return ['percussion'];
    if(track.clefs?.length)return track.clefs;
    let low=127,high=0,total=0;
    for(const n of track.notes){low=Math.min(low,n.midiNote);high=Math.max(high,n.midiNote);total+=n.midiNote;}
    if(low<54 && high>=65)return ['G','F'];
    return [track.notes.length && total/track.notes.length<59?'F':'G'];
  }
  const staffFor=(n,clefs)=>clip(n.notation?.staff??(clefs.length>1 && n.midiNote<60?2:1),1,clefs.length);
  // Diatonic positions of the middle line, C4 = 28.
  const middle=clef=>({G:34,F:22,C:28,percussion:29})[clef]??34;
  const types=['whole','half','quarter','eighth','16th','32nd','64th','128th','256th'];
  const templates=types.flatMap((type,i)=>[[0,1],[1,1.5],[2,1.75],[0,2/3],[0,4/5],[0,4/7]].map(([dots,ratio])=>
    ({type,dots,duration:4*ratio/2**i,...(ratio<1?{actual:ratio===2/3?3:Math.round(4/ratio),normal:ratio===2/3?2:4}:{})})));
  const binary=templates.filter(x=>!x.actual).sort((a,b)=>b.duration-a.duration);
  function duration(d,hint){
    if(hint?.type && types.includes(hint.type)){
      const actual=hint.actual||1,normal=hint.normal||1,dots=hint.dots||0;
      const written=4/2**types.indexOf(hint.type)*(2-1/2**dots);
      if(Math.abs(written*normal/actual-d)<epsilon)
        return {type:hint.type,dots,duration:d,...(actual!==1?{actual,normal}:{})};
    }
    const exact=templates.find(x=>Math.abs(x.duration-d)<epsilon);
    if(exact)return exact;
    const near=templates.reduce((best,x)=>Math.abs(x.duration-d)<Math.abs(best.duration-d)?x:best);
    return {type:near.type,dots:near.dots,duration:d,approximate:true};
  }
  function pieces(start,end,hint){
    const parts=[];
    let beat=start;
    while(beat<end-epsilon){
      const d=end-beat;
      let value=duration(d,hint);
      if(value.approximate && (d>=4||Math.abs(64*d-Math.round(64*d))<epsilon)){
        // Keep natural grouping for compound values, e.g. 1 + 1/4.
        value=binary.find(t=>t.duration<d+epsilon && (!t.dots || d<4))||value;
      }
      parts.push({beat,...value});beat+=value.duration;
    }
    return parts;
  }
  const release=n=>Math.max(n.startTime+1/32760,E.keyUp(n));
  function barAt(clock,beat){
    const {start,bar}=clock.locate(Math.max(0,beat)),meter=clock.meter(start);
    return {bar,start,end:Math.min(meter.until,start+meter.bar),meter,key:clock.signature(start).key};
  }
  function bars(clock,from,to){
    const out=[];
    let at=from;
    while(at<to-epsilon||!out.length){
      if(out.length>=32768)throw Error('MusicXML · too many measures');
      const bar=barAt(clock,at);
      if(bar.end<=at+epsilon)throw Error('MusicXML · invalid meter');
      out.push(bar);at=bar.end;
    }
    return out;
  }
  function voices(notes,clefs,readable=false,clock){
    // Reserve imported voice numbers before assigning free lanes to unlabelled notes.
    const lanes=new Map(),reserved=new Set();
    for(const n of notes)if(n.notation?.voice)reserved.add(String(n.notation.voice));
    let next=1;
    const add=(staff,id)=>{
      while(reserved.has(String(next)))next++;
      const voice=id||String(next++),lane={staff,voice,groups:[],end:-Infinity};
      lanes.set(staff+'|'+voice,lane);
      return lane;
    };
    const sorted=notes.slice().sort((a,b)=>a.startTime-b.startTime||b.midiNote-a.midiNote||release(b)-release(a));
    for(const n of sorted){
      const staff=staffFor(n,clefs),id=n.notation?.voice,grace=!!n.notation?.grace;
      const start=n.startTime,end=grace?start:release(n);
      let lane=id?lanes.get(staff+'|'+id)||add(staff,id):null;
      const matches=g=>g && !grace && !g.grace && Math.abs(g.start-start)<epsilon &&
        Math.abs(g.end-end)<epsilon && !g.notes.some(o=>o.midiNote===n.midiNote);
      if(lane && lane.end>start+epsilon && !matches(lane.groups.at(-1)))lane=null;
      if(!lane){
        for(const item of lanes.values()){
          if(item.staff!==staff)continue;
          if(matches(item.groups.at(-1))){lane=item;break;}
          if(item.end<=start+epsilon && !lane)lane=item;
        }
      }
      if(!lane)lane=add(staff);
      if(matches(lane.groups.at(-1)))lane.groups.at(-1).notes.push(n);
      else lane.groups.push({start,end,notes:[n],grace});
      lane.end=end;
    }
    if(readable){
      // A MIDI performance often leaves a few ticks for the hand to lift.
      // Keep authored rests/voices and real note references. Only the drawing
      // may absorb this space into a preceding held note, never the XML.
      for(const lane of lanes.values())for(let i=0;i+1<lane.groups.length;i++){
        const a=lane.groups[i],b=lane.groups[i+1],gap=b.start-a.end;
        if(gap<=epsilon||a.grace||b.grace||gap>=.125||gap>(a.end-a.start)*.24)continue;
        if(a.notes.some(n=>n.notation)||b.notes.some(n=>n.notation))continue;
        if(clock&&barAt(clock,a.end).end+epsilon<b.start)continue;
        a.end=b.start;
      }
    }
    for(let i=1;i<=clefs.length;i++)if(![...lanes.values()].some(l=>l.staff===i))add(i);
    return [...lanes.values()].sort((a,b)=>a.staff-b.staff||Number(a.voice)-Number(b.voice));
  }
  function measures(track,clock,barList,notes=track.notes,signs=clefs(track),readable=false){
    if(!barList.length)return [];
    const lanes=voices(notes,signs,readable,clock),result=barList.map(bar=>({...bar,lanes:[]}));
    if(lanes.length*barList.length>500000)throw Error('MusicXML · '+(typeof I18n!=='undefined'&&I18n.lang!=='en'?'声部过多':'Too many voices'));
    for(const lane of lanes){
      let left=0;
      for(const bar of result){
        while(left<lane.groups.length && (lane.groups[left].grace?lane.groups[left].start<bar.start-epsilon:lane.groups[left].end<=bar.start+epsilon))left++;
        const items=[];
        let cursor=bar.start;
        const rest=to=>{
          if(to<=cursor+epsilon)return;
          if(cursor===bar.start && to===bar.end)items.push({beat:cursor,duration:to-cursor,whole:true});
          else items.push(...pieces(cursor,to));
          cursor=to;
        };
        for(let j=left;j<lane.groups.length;j++){
          const g=lane.groups[j];
          if(g.start>=bar.end-epsilon)break;
          const start=Math.max(bar.start,g.start),end=Math.min(bar.end,g.end);
          rest(start);
          const values=g.grace?[{beat:start,duration:0,type:g.notes[0].notation?.type||'eighth',dots:0}]:pieces(start,end,g.notes[0].notation);
          for(const part of values){
            const from=g.start<part.beat-epsilon,to=g.end>part.beat+part.duration+epsilon;
            const entries=g.notes.map(n=>{
              const key=clock.signature(n.startTime).key;
              const pos=signs[lane.staff-1]==='percussion'?letter(drumPosition(n.midiNote)):spell(n.midiNote,key,n.notation);
              return {n,pos,degree:degree(pos),from,to};
            });
            items.push({...part,entries,grace:g.grace});
          }
          cursor=end;
        }
        rest(bar.end);
        if(items.length===1 && items[0].whole && bar.lanes.some(l=>l.staff===lane.staff))continue;
        const line={staff:lane.staff,voice:lane.voice,items};
        if(!items[0]?.whole)bar.lanes=bar.lanes.filter(l=>l.staff!==line.staff||!l.items[0].whole);
        bar.lanes.push(line);
      }
    }
    for(const bar of result){
      const active=new Map();
      let key=bar.key;
      const hits=bar.lanes.flatMap(l=>l.items.filter(i=>i.entries).map(i=>({i,l}))).sort((a,b)=>a.i.beat-b.i.beat);
      for(const {i,l} of hits){
        if(signs[l.staff-1]==='percussion')continue;
        const here=clock.signature(i.beat).key;
        if(key!==here){active.clear();key=here;}
        for(const e of i.entries){
          const id=l.staff+'|'+e.degree,prior=active.get(id)??signature(key,e.pos.step);
          if(!e.from && (prior!==e.pos.alter || e.n.notation?.courtesy))e.acc=e.pos.alter;
          if(!e.from)active.set(id,e.pos.alter);
        }
      }
    }
    return result;
  }
  return {steps,types,degree,letter,pitch,spell,signature,fifths,clefs,staffFor,middle,drumPosition,drumPitch,
    duration,pieces,release,barAt,bars,voices,measures};
})();
if(typeof module!=='undefined')module.exports=Notation;
