'use strict';

// Optional MIDI 1.0 mix projection. Work only on the copies made by
// Midi.exchange and only after port/channel and MPE allocation are known.
// One tuning stream belongs to every sounding part on that output channel.
const SmfTuning=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const heard=t=>t.notes.some(n=>!n.muted && n.velocity>0);
  const text=(zh,en)=>typeof I18n!=='undefined'&&I18n.lang==='en'?en:zh;
  const select=id=>[[101,0],[100,id]];
  const clear=[[101,127],[100,127]];
  const data=(id,v)=>id===2?[[6,v+64]]:[[6,v>>7],[38,v&127]];
  const commands=(beat,order,pairs)=>pairs.map(([number,value])=>({
    beat,type:'cc',number,value,...(order?{midiOrder:order}:{})
  }));

  // Add in 1/8192-semitone units, never by moving note keys or borrowing the
  // pitch wheel. When an existing fine-tune curve crosses the boundary,
  // carry one semitone into RPN 2, keeping both registers representable.
  function target(st,cents){
    let coarse=st.coarse,fine=8192+Math.round((st.fine+cents)*8192/100);
    if(fine===16384&&coarse===63)fine=16383;
    if(fine>16383){coarse++;fine-=8192;}
    if(fine<0){coarse--;fine+=8192;}
    if(coarse>63||coarse< -64||fine<0||fine>16383)throw Error(text(
      '合并微调后超过通道调音范围。请取消「写入微调」或减小音分偏移。',
      'Combined tuning is out of range. Turn off Include fine tuning or reduce the cents offset.'));
    return {coarse,fine};
  }
  function project(rows,cents){
    const st=E.state();
    let current=target(st,cents);
    const initial=[...select(1),...data(1,current.fine)];
    if(current.coarse)initial.push(...select(2),...data(2,current.coarse));
    initial.push(...clear);
    const stream=[],replacements=new Map();
    for(const t of rows){
      for(const [i,e] of t.events.entries()){
        if(e.type==='cc'&&[6,38,96,97,98,99,100,101,121].includes(e.number))stream.push({e,t,i});
      }
    }
    stream.sort((a,b)=>E.compare(a.e,b.e));
    for(const {e,t,i} of stream){
      E.apply(st,e);
      const id=st.cc[100];
      if(st.selector!=='rpn'||st.cc[101]!==0||!(id===1||id===2)||
        ![6,38,96,97].includes(e.number)||(id===2&&e.number===38))continue;
      const next=target(st,cents),pairs=[];
      // A relative change in the source might cross a register boundary.
      // Emit its absolute result at exactly the original event position.
      // Leave the selected parameter unchanged for later Data Entry events.
      const other=id===1?2:1,field=other===1?'fine':'coarse';
      if(current[field]!==next[field])pairs.push(...select(other),...data(other,next[field]),...select(id));
      pairs.push(...data(id,id===1?next.fine:next.coarse));
      if(!replacements.has(t))replacements.set(t,new Map());
      replacements.get(t).set(i,commands(e.beat,e.midiOrder,pairs));
      current=next;
    }
    for(const t of rows){
      const changed=replacements.get(t);
      if(changed)t.events=t.events.flatMap((e,i)=>changed.get(i)||e);
      t.detune=0;
    }
    rows[0].events.unshift(...commands(0,null,initial));
  }
  function apply(tracks,channels){
    const groups=new Map();
    for(const t of tracks){
      const ch=(t.midiPort||0)*16+channels.get(t);
      if(!groups.has(ch))groups.set(ch,[]);
      groups.get(ch).push(t);
    }
    for(const [bus,rows] of groups){
      const offsets=new Set(rows.filter(heard).map(t=>t.detune||0));
      if(offsets.size>1)throw Error(text(
        '第 '+(bus%16+1)+' 通道的声部微调不同。请分配独立通道、按轨导出或取消「写入微调」。',
        'Parts on channel '+(bus%16+1)+' need different tuning. Separate the channels, export per track or turn off Include fine tuning.'));
      const [cents]=offsets;
      if(!cents)continue;
      // The added RPN must not force previously shareable automatic parts
      // onto extra channels during the second allocation in Midi.write.
      if(rows.length>1)for(const t of rows)if(t.channel==null)t.channel=channels.get(t);
      if(rows.every(t=>t.midiSource!=null))rows.sort((a,b)=>a.midiSource-b.midiSource);
      project(rows,cents);
    }
  }
  return {apply};
})();
if(typeof module!=='undefined')module.exports=SmfTuning;
