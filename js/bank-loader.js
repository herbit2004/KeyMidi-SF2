'use strict';

// The old bank stays usable until the incoming data has been validated.
// Only the most recently requested import owns the progress UI.
const BankLoader=(()=>{
  let next=0,visible=0,updateFrame;
  function start(name){
    const id=++next;
    visible=id;
    const root=document.getElementById('bankLoad');
    root.hidden=false;
    const bank=document.getElementById('bank');
    bank.setAttribute('aria-busy','true');
    root.title=name;
    let pending;
    function paint(){
      updateFrame=0;
      if(id!==visible)return;
      const [label,fraction]=pending;
      for(const el of document.querySelectorAll('.bankLoad')){
        el.hidden=false;
        const p=el.querySelector('progress');
        el.firstElementChild.textContent=label;
        p.setAttribute('aria-valuetext',label);
        if(fraction==null)p.removeAttribute('value');
        else p.value=Math.min(100,Math.max(0,fraction*100));
      }
    }
    function set(label,fraction){
      if(id!==visible)return;
      pending=[label,fraction];
      if(!updateFrame)updateFrame=requestAnimationFrame(paint);
    }
    cancelAnimationFrame(updateFrame);updateFrame=0;
    set('读取音色中…');cancelAnimationFrame(updateFrame);paint();
    function bytes(n,total){
      const fraction=total>0 && n<=total?n/total:null;
      const detail=fraction==null?(n/1048576).toFixed(1)+' MB':Math.floor(fraction*100)+'%';
      set('读取音色中 '+detail,fraction);
    }
    function parsing(done=0,total=0){
      set('解析音色'+(total?' '+done+'/'+total:'…'),total?done/total:null);
    }
    function end(){
      if(id!==visible)return;
      cancelAnimationFrame(updateFrame);updateFrame=0;visible=0;
      for(const el of document.querySelectorAll('.bankLoad'))el.hidden=true;
      bank.setAttribute('aria-busy','false');
    }
    return {name,id,bytes,parsing,set,end,current:()=>id===visible};
  }
  async function read(source,ticket,total=source.size){
    const stream=source.body || source.stream?.();
    if(!stream?.getReader){
      const data=await source.arrayBuffer();
      ticket.bytes(data.byteLength,data.byteLength);return data;
    }
    const reader=stream.getReader();
    // Never allocate based solely on a remote Content-Length header.
    let loaded=0;
    const chunks=[];
    try{
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        chunks.push(value);loaded+=value.byteLength;
        ticket.bytes(loaded,total);
      }
    }finally{reader.releaseLock();}
    if(chunks.length===1 && chunks[0].byteOffset===0 && chunks[0].buffer.byteLength===loaded)return chunks[0].buffer;
    const data=new Uint8Array(loaded);
    let index=0;
    for(const c of chunks){data.set(c,index);index+=c.byteLength;}
    return data.buffer;
  }
  async function unpack(encoded,ticket){
    const count=encoded.length,step=512*1024;
    const out=new Uint8Array(count*3/4-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0));
    let offset=0;
    for(let i=0;i<count;i+=step){
      const chunk=atob(encoded.slice(i,i+step));
      for(let j=0;j<chunk.length;j++)out[offset++]=chunk.charCodeAt(j);
      ticket.bytes(offset,out.length);
      if(i%(step*4)===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    return out.buffer;
  }
  async function parse(buffer,ticket){
    const font=await parseHeaders(buffer,ticket);
    if(!font.encodedCount)return font;
    function progress(done,total){
      if(!ticket.current())throw new DOMException('已选择其他音色库','AbortError');
      ticket.set('解码采样 '+done+'/'+total,done/total);
    }
    progress(0,font.encodedCount);
    return font.decodeCompressed(progress);
  }
  async function parseHeaders(buffer,ticket){
    ticket.parsing();
    const direct=()=>new SoundFont(buffer,ticket.name,ticket.parsing);
    if(typeof Worker==='undefined')return direct();
    // Reuse the exact parser in source and single-file builds, transferring
    // sample storage instead of cloning it. A CSP-blocked worker falls back
    // before taking ownership of the ArrayBuffer.
    let worker,url;
    try{
      const code=SoundFont.toString()+'\n'+
        'onmessage=({data:{buffer,name}})=>{try{'+
        'const bank=new SoundFont(buffer,name,(done,total)=>postMessage({done,total}));'+
        'postMessage({bank},[buffer]);'+
        '}catch(e){postMessage({error:e.message});}};postMessage({ready:true});';
      url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      worker=new Worker(url);
      return await new Promise((resolve,reject)=>{
        worker.onerror=e=>{e.preventDefault();reject(Error(e.message||'浏览器无法启动音色解析线程'));};
        worker.onmessageerror=()=>reject(Error('音色解析结果无法读取'));
        worker.onmessage=({data})=>{
          if(data.ready){
            try{worker.postMessage({buffer,name:ticket.name},[buffer]);}catch(err){reject(err);}
          }else if(data.error)reject(Error(data.error));
          else if(data.bank)resolve(Object.setPrototypeOf(data.bank,SoundFont.prototype));
          else ticket.parsing(data.done,data.total);
        };
      });
    }catch(err){
      if(buffer.byteLength)return direct();
      throw err;
    }finally{
      worker?.terminate();if(url)URL.revokeObjectURL(url);
    }
  }
  return {start,read,unpack,parse};
})();
