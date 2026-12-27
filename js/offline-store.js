'use strict';

// Only public release assets reach this store. A separate namespace per scope
// allows two GitHub Pages projects (or a QA build) to share the same origin.
function OfflineStore(scope,pack=OfflineAssets){
  const root=new URL('./',scope).href;
  const name='keymidi.public.v1:'+root;
  function index([path,size,hash]){
    const url=new URL(path,root),key=new URL(url);
    key.search='?keymidi-sha256='+hash;
    return {path,url:url.href,key:key.href,size,hash};
  }
  const shell=pack.shell.map(index),data=pack.data.map(index),all=[...shell,...data];
  const byURL=new Map(all.map(e=>[e.url,e]));
  const keys=new Set(all.map(e=>e.key));
  const reading=new Map();
  const open=()=>caches.open(name);
  const match=async e=>(await open()).match(e.key);
  async function save(e,response,optionalWrite=false){
    if(!e || byURL.get(e.url)!==e || !response || response.status!==200 || response.redirected ||
       response.type==='opaque' || (response.url && response.url!==e.url))throw Error('response');
    const bytes=await response.clone().arrayBuffer();
    if(bytes.byteLength!==e.size)throw Error('integrity');
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    if([...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('')!==e.hash)throw Error('integrity');
    try{
      const cache=await open();
      await cache.put(e.key,response);
    }catch(error){
      // A verified response can still open the editor when the device is
      // out of space. Explicit downloads must always report write errors.
      if(!optionalWrite)throw error;
    }
  }
  async function request(e,cache='force-cache',timeout=45000){
    const ctrl=new AbortController(),id=setTimeout(()=>ctrl.abort(),timeout);
    try{
      const response=await fetch(e.url,{redirect:'error',mode:'same-origin',credentials:'omit',cache,signal:ctrl.signal});
      await save(e,response);
    }finally{clearTimeout(id);}
  }
  // Cache keys exclude the release number. Identical bytes survive releases.
  // If the HTTP cache has an older copy, verify it before retrying once.
  function fill(e){
    if(reading.has(e.key))return reading.get(e.key);
    const promise=(async()=>{
      if(await match(e))return;
      try{await request(e);}
      catch(error){
        if(!['response','integrity'].includes(error?.message))throw error;
        await request(e,'reload');
      }
    })().finally(()=>reading.delete(e.key));
    reading.set(e.key,promise);
    return promise;
  }
  async function inventory(){
    const cache=await open();
    return new Set((await cache.keys()).map(r=>r.url));
  }
  async function inspect(){
    const have=await inventory(),found=data.filter(e=>have.has(e.key));
    return {shell:shell.every(e=>have.has(e.key)),done:found.length,bytes:found.reduce((a,e)=>a+e.size,0)};
  }
  async function ensure(entries,limit=1,advance=()=>{}){
    const have=await inventory(),missing=entries.filter(e=>!have.has(e.key));
    async function next(){
      while(missing.length){
        const e=missing.shift();
        await fill(e);
        await advance(e);
      }
    }
    await Promise.all(Array.from({length:Math.min(limit,missing.length)},next));
  }
  async function install(){
    // If the previous release had a complete shelf, keep that promise when
    // installing an update. Never remove old bytes inside an install event.
    const cache=await open(),have=await inventory();
    const paths=new Set([...have].map(key=>new URL(key).pathname));
    const oldIndex=[...have].find(key=>new URL(key).pathname===new URL(data[0].url).pathname);
    let complete=false;
    // The release map ends in the stock bank. A list of scores alone is
    // still a partial install and cannot opt into downloading new titles.
    if(oldIndex && paths.has(new URL(data.at(-1).url).pathname)){
      try{
        const list=await (await cache.match(oldIndex)).json();
        complete=list.length>0 && list.every(row=>paths.has(new URL('songs/'+row.file,root).pathname));
      }catch{}
    }
    await ensure(shell,4);
    // The first install only needs the index. Foreground reads of the bank
    // and selected score seed the same cache while the app is starting up.
    // A complete older shelf may predate an additional orchestral bank.
    // Include it during the upgrade so those scores still play offline.
    await ensure(data.filter((e,i)=>complete || !i || paths.has(new URL(e.url).pathname)));
  }
  async function prune(){
    const cache=await open();
    for(const key of await cache.keys()){
      if(key.url.startsWith(root) && /^\?keymidi-sha256=[0-9a-f]{64}$/.test(new URL(key.url).search) && !keys.has(key.url))
        await cache.delete(key);
    }
  }
  return {root,name,shell,data,byURL,match,save,fill,ensure,inspect,install,prune};
}
