'use strict';

// Retain the original lyric payload and its optional source track. Re-timing
// alone never rewrites a legacy encoding or changes CR/LF control bytes.
const MidiLyrics=(()=>{

  const extra=typeof module!=='undefined'?require('./smf-extra'):SmfExtra;
  const get=p=>{
    const words=extra.karWords(p);
    return (p.meta||[]).filter(e=>e.type===5||words.has(e)).sort((a,b)=>a.beat-b.beat);
  };
  const line=e=>e.type===1?(e.data[0]===92?10:e.data[0]===47?13:0):0;
  const decode=e=>extra.decodeText(Uint8Array.from(e.data),e.midiEncoding);
  const body=e=>line(e)?decode(e).slice(1):decode(e);
  const display=e=>body(e).replace(/[\r\n]+/g,' ↵ ').trim()||'·';
  function stamp(seconds){
    const ms=Math.round(seconds*1000);
    return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
  }
  function seconds(value){
    const match=String(value).trim().match(/^(?:(\d{1,9}):)?(\d{1,9}(?:\.\d{1,6})?)$/);
    if(!match||match[1] && +match[2]>=60)throw Error('请输入秒数或分秒时间');
    return +(match[1]||0)*60+Number(match[2]);
  }
  function at(entries,beat){
    let lo=0,hi=entries.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(entries[mid].beat<=beat+1e-8)lo=mid+1;
      else hi=mid;
    }
    return lo-1;
  }
  function groups(p){
    const rows=[];
    for(const e of get(p)){
      let row=rows.at(-1);
      if(!row || row.beat!==e.beat){
        row={beat:e.beat,events:[],text:''};rows.push(row);
      }
      row.events.push(e);
      if(row.text.length<1024){
        const separate=row.events.length>1&&(e.xmlLyric||row.events.at(-2).xmlLyric);
        row.text+=((separate?' / ':'')+display(e)).slice(0,1024-row.text.length);
      }
    }
    return rows;
  }
  // A KAR file without @L may rely on its sole delimiter or timed event.
  // Do not silently drop an entire lane when one of these is edited away.
  function keepLane(p,entries,size){
    if(size>0&&extra.karWords({...p,meta:entries}).size!==size)
      throw Error('该改动会让 KAR 歌词无法识别，请保留分隔符和时间或先转换为 FF 05');
  }
  function edit(p,e,beat,text){
    if(!Number.isFinite(beat)||beat<0||beat>1e7)throw Error('歌词位置超出范围');
    const entries=(p.meta||[]).slice(),index=entries.indexOf(e);
    const words=extra.karWords(p);
    if(e && (index<0 || e.type!==5&&!words.has(e)))throw Error('歌词已变化，请重新打开');
    const normalized=value=>value.replace(/\r\n?/g,'\n');
    const unchanged=e&&normalized(text)===normalized(decode(e));
    const data=unchanged?e.data:[...new TextEncoder().encode(text)];
    if(!unchanged&&(!data.length||data.length>8192))throw Error('请输入歌词，每条最多 8192 字节');
    // New entries on a KAR-only track should still belong to that
    // track. Conversion to ordinary SMF lyrics is an explicit edit.
    const route={};
    let kind=5;
    if(!e){
      const lane=entries.filter(item=>item.type===5||words.has(item));
      const first=lane[0];
      if(first&&lane.every(item=>item.source===first.source)){
        if(lane.every(item=>item.type===1))kind=1;
        if(first.source!=null)route.source=first.source;
        // Within a source track, a port or channel prefix may change.
        // Borrow the route at the cursor, never an unrelated text tag.
        const anchor=lane[Math.max(0,at(lane,beat))];
        for(const key of ['midiPort','midiDevice','midiPrefix'])if(anchor[key]!=null)route[key]=anchor[key];
      }
    }
    const next={...route,...e,type:e?.type??kind,beat,data};
    if(next.type===1&&data[0]===64)throw Error('KAR 歌词不能以 @ 标签开头');
    if(!unchanged)delete next.midiEncoding;
    if(index<0)entries.push(next);else entries[index]=next;
    if(next.type===1)keepLane(p,entries,words.size+(e?0:1));
    p.meta=entries.sort((a,b)=>a.beat-b.beat);
    return next;
  }
  function remove(p,e){
    const words=extra.karWords(p);
    if((e?.type!==5&&!words.has(e)) || !p.meta?.includes(e))throw Error('歌词已变化，请重新打开');
    const entries=p.meta.filter(x=>x!==e);
    if(e.type===1)keepLane(p,entries,words.size-1);
    p.meta=entries;
  }
  function convert(p,onWord){
    const words=extra.karWords(p);
    if(!words.size)return false;
    // CR and LF are separate FF 05 events. Preserve the following syllable
    // bytes (including legacy encodings), route, tick and original archive.
    p.meta=p.meta.flatMap(e=>{
      if(!words.has(e))return [e];
      const code=line(e);
      const word={...e,type:5,data:code?e.data.slice(1):e.data};
      if(!code){onWord?.(e,word);return [word];}
      const edge={...e,type:5,data:[code]};delete edge.midiEncoding;
      onWord?.(e,word.data.length?word:edge);
      return word.data.length?[edge,word]:[edge];
    });
    return true;
  }
  return {get,decode,display,body,stamp,seconds,at,groups,edit,remove,convert};
})();
if(typeof module!=='undefined')module.exports=MidiLyrics;
