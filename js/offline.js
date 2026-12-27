'use strict';

// No reload path lives here. New versions wait for the last editor using the
// previous worker to close. Drafts, external fonts and audio stay with the app.
window.Offline=(()=>{
  const bundled=!!document.getElementById('score-index.json');
  const pack=typeof OfflineAssets!=='undefined'?OfflineAssets:null;
  const root=/^https?:$/.test(location.protocol)?new URL('./',location.href):null;
  const latest=root && location.pathname===root.pathname+'latest.html';
  let supported=false;
  try{
    supported=!!(!bundled && root && pack && window.isSecureContext && window.caches &&
      window.crypto?.subtle && navigator.serviceWorker && typeof OfflineStore==='function' &&
      (latest || [root.pathname,root.pathname+'index.html'].includes(location.pathname)));
  }catch{}
  const store=supported?OfflineStore(root):null;
  const sw=store?new URL('sw.js',root).href:'';
  const listeners=new Set(),staging=new Set();
  let reg,boot,work,prompt;
  const size=pack?.data.reduce((n,e)=>n+e[1],0)||0,total=pack?.data.length||0;
  let state=Object.freeze({supported,bundled,online:navigator.onLine!==false,version:pack?.version||'',
    phase:bundled?'bundled':supported?'idle':'unsupported',ready:bundled,waiting:'',installable:false,
    examples:pack?.data.filter(([url])=>url.startsWith('songs/')&&url!=='songs/index.json').length||0,
    done:bundled?total:0,total,bytes:bundled?size:0,size,error:''});
  const status=()=>state;
  function publish(change){
    state=Object.freeze({...state,...change});
    for(const fn of listeners)try{fn(state);}catch(error){console.warn(error);}
    return state;
  }
  function subscribe(fn){
    listeners.add(fn);fn(state);
    // The worker can have saved foreground reads since the last inspection.
    // Recheck local keys on panel open, without fetching or racing an action.
    rescan(fn);
    return ()=>listeners.delete(fn);
  }
  function rescan(listener){
    if(!reg?.active || work || state.phase==='installing')return;
    const before=state,current=()=>state===before && !work && (!listener || listeners.has(listener));
    inventory().then(info=>{
      if(!current() || info.ready===state.ready && info.done===state.done && info.bytes===state.bytes)return;
      publish({...info,phase:state.error?'error':info.ready?'ready':'partial'});
    },error=>{if(current())fail(error,{ready:false,bytes:0,done:0});});
  }
  function fail(error,inventory={}){
    const code=['QuotaExceededError','SecurityError','NotAllowedError'].includes(error?.name)?'storage':
      error?.message==='integrity'?'integrity':!state.online?'offline':
      error?.message==='registration'?'registration':'network';
    return publish({...inventory,phase:'error',error:code});
  }
  async function inventory(){
    const {shell,done,bytes}=await store.inspect();
    const ready=!!(reg?.active && shell && done===total);
    return {ready,done,bytes};
  }
  async function inspect(phase){
    const {ready,done,bytes}=await inventory();
    return publish({ready,bytes,done,error:'',phase:phase || (ready?'ready':'partial')});
  }
  function version(worker){
    return new Promise(resolve=>{
      const channel=new MessageChannel();
      const finish=value=>{clearTimeout(id);channel.port1.close();resolve(value);};
      const id=setTimeout(()=>finish(''),3000);
      channel.port1.onmessage=e=>finish(e.data?.version||'');
      try{worker.postMessage({type:'keymidi.version'},[channel.port2]);}catch{finish('');}
    });
  }
  async function waiting(){
    const worker=reg?.waiting;
    const value=worker?await version(worker):'';
    if(worker!==reg?.waiting || state.waiting===value)return;
    publish({waiting:value});
    // A complete shelf can finish upgrading while latest.html is already open.
    if(latest && value===pack.version)rescan();
  }
  function watch(){
    const worker=reg?.installing;
    if(!worker)return;
    worker.addEventListener('statechange',()=>{
      if(['installed','activated','redundant'].includes(worker.state))waiting();
    });
  }
  function installed(worker){
    if(!worker)return Promise.reject(Error('registration'));
    return new Promise((resolve,reject)=>{
      const done=ok=>{
        worker.removeEventListener('statechange',changed);
        clearTimeout(id);
        if(ok)resolve();else reject(Error('registration'));
      };
      const changed=()=>{
        if(worker.state==='activated' || worker.state==='installed' && reg.active)done(true);
        else if(worker.state==='redundant')done(false);
      };
      const id=setTimeout(()=>done(false),90000);
      worker.addEventListener('statechange',changed);changed();
    });
  }
  async function connect(){
    if(!supported)return state;
    if(boot)return boot;
    publish({phase:'installing',error:''});
    boot=(async()=>{
      try{
        reg=await navigator.serviceWorker.register(sw,{scope:root.href,updateViaCache:'none'});
      }catch(error){
        // A network error checking sw.js must not hide a usable installed pack.
        const existing=await navigator.serviceWorker.getRegistration(root.href);
        if(existing?.scope!==root.href || existing.active?.scriptURL!==sw)throw error;
        reg=existing;
      }
      if(reg.scope!==root.href)throw Error('registration');
      reg.addEventListener('updatefound',watch);watch();
      if(!reg.active || reg.active.state!=='activated')await installed(reg.installing||reg.active||reg.waiting);
      if(!reg.active || reg.active.scriptURL!==sw)throw Error('registration');
      await waiting();
      return inspect();
    })().catch(error=>{boot=null;return fail(error);});
    return boot;
  }
  async function check(){
    if(!supported)return state;
    try{
      if(!reg?.active)return await connect();
      if(work)return await work;
      await reg.update();
      if(reg.installing)await installed(reg.installing);
      await waiting();
      return await inspect();
    }catch(error){
      // A failed network check says nothing about what the browser kept.
      return fail(error,await inventory().catch(()=>({ready:false,bytes:0,done:0})));
    }
  }
  // Cache the full library only after the user chooses Download. Opening
  // the editor, regaining focus or reconnecting must never start a bulk transfer.
  function fill(){
    if(!supported)return Promise.resolve(state);
    if(work)return work;
    work=(async()=>{
      await connect();
      if(!reg?.active || !boot)return state;
      publish({phase:'preparing',error:''});
      await Promise.allSettled([...staging]);
      await store.ensure(store.shell,3);
      await inspect('preparing');
      for(const entry of store.data){
        if(await store.match(entry))continue;
        await store.fill(entry);
        await inspect('preparing');
      }
      return inspect();
    })().catch(fail).finally(()=>{work=null;});
    return work;
  }
  // Seed the same content-addressed cache from a cold page's existing requests.
  // Never await cache writes on the playback/score-loading path.
  async function asset(path,options){
    if(!supported)return fetch(path,options);
    const e=store.byURL.get(new URL(path,root).href);
    if(!e || !store.data.includes(e) || options?.method && options.method!=='GET' ||
       options?.cache==='no-store')return fetch(path,options);
    if(options?.headers){
      const headers=new Headers(options.headers);
      if(headers.has('range') || headers.has('authorization'))return fetch(path,options);
    }
    let fallback;
    if(navigator.serviceWorker.controller?.scriptURL===sw){
      if(!latest || e.path==='songs/index.json')return fetch(path,options);
      // A previously installed worker can serve a different orchestration
      // at the very same filename. Reuse only this release's exact bytes.
      fallback=await store.match(e).catch(()=>null);
      if(fallback && options?.cache!=='reload')return fallback;
      options={...options,cache:'no-store'};
    }
    let release;
    const task=new Promise(resolve=>{release=resolve;});
    staging.add(task);
    let save;
    try{
      const response=await fetch(path,options);
      if(fallback && (response.status!==200 || /^text\/html\b/i.test(response.headers.get('content-type'))))return fallback;
      if(response.ok)save=store.save(e,response.clone()).catch(()=>{});
      return response;
    }catch(error){
      if(fallback && !options?.signal?.aborted)return fallback;
      throw error;
    }finally{
      Promise.resolve(save).finally(()=>{
        release();staging.delete(task);
        if(reg?.active && !work && !state.error)inspect().catch(fail);
      });
    }
  }
  async function install(){
    if(!prompt)return false;
    const event=prompt;prompt=null;
    publish({installable:false});
    try{
      const choice=await event.prompt();
      return (choice||await event.userChoice)?.outcome==='accepted';
    }catch{return false;}
  }
  if(supported){
    window.addEventListener('beforeinstallprompt',event=>{
      event.preventDefault();prompt=event;publish({installable:true});
    });
    window.addEventListener('appinstalled',()=>{prompt=null;publish({installable:false});});
    window.addEventListener('offline',()=>publish({online:false}));
    window.addEventListener('online',()=>{
      publish({online:true,error:''});
      if(!work)connect().then(()=>reg?.active && boot?inspect():state).catch(fail);
    });
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden || !reg?.active || work)return;
      waiting();inspect().catch(fail);
    });
    const start=()=>connect();
    if(document.readyState==='complete')start();
    else window.addEventListener('load',start,{once:true});
  }
  return Object.freeze({status,subscribe,asset,check,prepare:()=>fill(),install});
})();
