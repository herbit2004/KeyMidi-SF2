'use strict';
importScripts('js/offline-assets.js','js/offline-store.js');
const store=OfflineStore(self.registration.scope);
const index=store.byURL.get(store.root+'index.html');
const latest=store.root+'latest.html';
const metadata=new URL(OfflineAssets.metadata,store.root).href;
const media=new Set(store.data);

// Default waiting lifecycle. No takeover, forced navigation, or access to
// editor state. The previous release can stay open throughout a recording.
self.addEventListener('install',event=>event.waitUntil(store.install()));
self.addEventListener('activate',event=>event.waitUntil(store.prune().catch(()=>{})));
self.addEventListener('message',event=>{
  if(event.data?.type==='keymidi.version')event.ports[0]?.postMessage({version:OfflineAssets.version});
});

function route(req){
  if(req.method!=='GET' || !req.url.startsWith(store.root) || req.headers.has('range') ||
      req.headers.has('authorization') || req.cache==='no-store')return;
  const url=new URL(req.url);
  if(req.mode==='navigate'){
    // A deep link may include demo/lang parameters. Never store the query.
    url.search='';url.hash='';
    if(url.href===latest)return latest;
    if(url.href===store.root || url.href===index.url)return index;
    return;
  }
  if(req.url===metadata)return metadata;
  return store.byURL.get(req.url);
}

// A separate navigation keeps the normal startup offline-first and leaves
// every existing tab on its original build. Do not send the demo query.
async function openLatest(){
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),8000);
  try{
    const page=await fetch(latest,{signal:ctrl.signal,cache:'no-cache',redirect:'error',mode:'same-origin',credentials:'omit'});
    if(page.ok && /^text\/html\b/i.test(page.headers.get('content-type')))return page;
  }catch{}finally{clearTimeout(timer);}
  return await store.match(index) || Response.error();
}

async function serve(e,req,extend){
  const hit=await store.match(e).catch(()=>null);
  // The manifest is independently publishable. Preserve Songbook's explicit
  // Refresh action too; changed online bytes never replace a verified pack.
  const fresh=media.has(e) && (e.path==='songs/index.json' || req.cache==='reload');
  if(hit && !fresh){
    // Reused bytes can still carry an old ?v= in Response.url. A Worker
    // resolves importScripts from its final URL, including location.search.
    // A fresh response adopts the requested URL without refetching the file.
    if(req.destination==='worker' && hit.url && hit.url!==e.url){
      const headers=new Headers(hit.headers);
      headers.delete('content-encoding');headers.delete('content-length');
      return new Response(hit.body,{headers});
    }
    return hit;
  }
  const ctrl=new AbortController();
  const deadline=hit?setTimeout(()=>ctrl.abort(),3000):0;
  try{
    const shell=!media.has(e);
    const response=await fetch(e.url,{signal:ctrl.signal,cache:fresh||shell?'no-cache':'default',
      redirect:'error',mode:'same-origin',credentials:'omit'});
    if(hit){
      if(response.status!==200 || /^text\/html\b/i.test(response.headers.get('content-type')))return hit;
      // A captive portal, maintenance page or malformed 200 must not hide
      // the installed catalog. Independently published lists still work.
      if(e.path==='songs/index.json'){
        const rows=await response.clone().json();
        if(!Array.isArray(rows) || !rows.some(row=>typeof row?.id==='string' && row.id &&
          typeof row.title==='string' && row.title.trim() && typeof row.file==='string' && row.file))return hit;
      }
    }else if(shell){
      // The active page belongs to this exact release. After eviction a
      // server may already have replaced a script at the same path.
      try{await store.save(e,response.clone(),true);}
      catch{return Response.error();}
    }else if(response.ok)extend(store.save(e,response.clone()).catch(()=>{}));
    return response;
  }catch(error){
    if(hit)return hit;
    throw error;
  }finally{clearTimeout(deadline);}
}

self.addEventListener('fetch',event=>{
  const e=route(event.request);
  if(!e)return;
  if(e===latest){
    event.respondWith(openLatest());
    return;
  }
  if(e===metadata){
    // Already installed with this exact worker. Canonical JSON is identical
    // to the generated script and avoids a self-referential digest.
    event.respondWith(new Response('const OfflineAssets='+JSON.stringify(OfflineAssets)+';\n',
      {headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'}}));
    return;
  }
  let save;
  const task=serve(e,event.request,job=>{save=job;});
  event.respondWith(task);
  event.waitUntil(task.then(()=>save,()=>{}));
});
