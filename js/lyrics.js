'use strict';

// Retain the actual FF 05 payload and its optional source track. Re-timing
// alone never rewrites a legacy encoding or changes CR/LF control bytes.
const MidiLyrics=(()=>{
  const get=p=>(p.meta||[]).filter(e=>e.type===5).sort((a,b)=>a.beat-b.beat);
  const extra=typeof module!=='undefined'?require('./smf-extra'):SmfExtra;
  const decode=e=>extra.decodeText(Uint8Array.from(e.data),e.midiEncoding);
  const display=e=>decode(e).replace(/[\r\n]+/g,' ↵ ').trim()||'·';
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
  function edit(p,e,beat,text){
    if(!Number.isFinite(beat)||beat<0||beat>1e7)throw Error('歌词位置超出范围');
    const entries=(p.meta||[]).slice(),index=entries.indexOf(e);
    if(e && (index<0 || e.type!==5))throw Error('歌词已变化，请重新打开');
    const normalized=value=>value.replace(/\r\n?/g,'\n');
    const unchanged=e&&normalized(text)===normalized(decode(e));
    const data=unchanged?e.data:[...new TextEncoder().encode(text)];
    if(!unchanged&&(!data.length||data.length>8192))throw Error('请输入歌词，每条最多 8192 字节');
    const next={...e,type:5,beat,data};
    if(!unchanged)delete next.midiEncoding;
    if(index<0)entries.push(next);else entries[index]=next;
    p.meta=entries.sort((a,b)=>a.beat-b.beat);
    return next;
  }
  function remove(p,e){
    if(e?.type!==5 || !p.meta?.includes(e))throw Error('歌词已变化，请重新打开');
    p.meta=p.meta.filter(x=>x!==e);
  }
  return {get,decode,display,stamp,seconds,at,groups,edit,remove};
})();
if(typeof module!=='undefined')module.exports=MidiLyrics;
