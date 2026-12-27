'use strict';
// Exercise the actual service-worker and page scripts with the released files.
// The companion offline.html runs a real service worker on a disposable port.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const scope='https://unit.invalid/keymidi/subproject/';
const file=url=>path.join(root,url.split('?')[0]);
const source=url=>fs.readFileSync(file(url),'utf8');
const pack=vm.runInNewContext(source('js/offline-assets.js')+'\nJSON.parse(JSON.stringify(OfflineAssets))');
const hash=b=>createHash('sha256').update(Buffer.from(b)).digest('hex');
const size=pack.data.reduce((n,e)=>n+e[1],0);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

class MemoryCache {
  entries=new Map();
  async put(key,value){
    assert.match(key,/^https:\/\/unit\.invalid\/keymidi\/subproject\/.+\?keymidi-sha256=[a-f0-9]{64}$/);
    this.entries.set(key,{body:await value.arrayBuffer(),headers:value.headers,url:value.url});
  }
  async match(key){
    const stored=this.entries.get(key);
    if(!stored)return;
    const response=new Response(stored.body.slice(),{headers:stored.headers});
    // Cache Storage preserves the original request's final response URL.
    if(stored.url)Object.defineProperty(response,'url',{value:stored.url});
    return response;
  }
  async keys(){return [...this.entries.keys()].map(url=>({url}));}
  async delete(req){return this.entries.delete(req.url);}
}

function environment(){
  const records=new Map();
  const caches={open:async name=>{
    if(!records.has(name))records.set(name,new MemoryCache());
    return records.get(name);
  }};
  const env={records,caches,traffic:[],updates:new Map(),blocked:false};
  env.fetch=async (value,options={})=>{
    const url=new URL(value,scope);
    assert.ok(url.href.startsWith(scope));
    const key=url.href.slice(scope.length);
    env.traffic.push([key,options.cache]);
    if(env.blocked)throw Error('offline');
    if(env.error)return new Response('unavailable',{status:503});
    const contents=env.updates.get(key)||fs.readFileSync(file(key));
    const type=key.endsWith('.html')?'text/html; charset=utf-8':key.endsWith('json')?'application/json':'application/octet-stream';
    const response=new Response(contents,{headers:{'Content-Type':type}});
    return Object.defineProperty(response,'url',{value:url.href});
  };
  env.globals={caches,crypto:webcrypto,fetch:env.fetch,URL,Request,Response,Headers,MessageChannel,AbortController,console,setTimeout,clearTimeout};
  return env;
}
function worker(env,map=pack){
  const events={};
  const self={registration:{scope},addEventListener:(name,fn)=>{events[name]=fn;}};
  const ctx=vm.createContext({...env.globals,self});
  const script=text=>vm.runInContext(text,ctx);
  ctx.importScripts=(...names)=>names.forEach(name=>script(name==='js/offline-assets.js'?'const OfflineAssets='+JSON.stringify(map)+';':source(name)));
  script(source('sw.js'));
  const store=script('store');
  async function lifecycle(name){
    let task;
    events[name]({waitUntil:promise=>{task=promise;}});
    assert.ok(task,'No waitUntil in '+name);
    await task;
  }
  async function request(path,options={}){
    const url=new URL(path,scope).href;
    const request={url,method:'GET',mode:'same-origin',cache:'default',...options,headers:new Headers(options.headers)};
    let result;
    const work=[];
    events.fetch({request,respondWith:value=>{result=Promise.resolve(value);},waitUntil:value=>work.push(value)});
    const response=await result;
    await Promise.all(work);
    return response;
  }
  return {store,events,request,install:()=>lifecycle('install'),activate:()=>lifecycle('activate')};
}

test('PWA · release map, catalog, hashes, icons, subpath scope and MIME contract',()=>{
  const result=execFileSync('python3',['tools/pwa.py','--check'],{cwd:root,encoding:'utf8'});
  assert.ok(result.includes(pack.version));
  assert.equal('const OfflineAssets='+JSON.stringify(pack)+';\n',source('js/offline-assets.js'));
  const catalog=JSON.parse(source('songs/index.json'));
  assert.deepEqual(catalog.map(e=>e.id).sort(),Object.keys(require('./catalog-cases.json')).sort());
  assert.deepEqual(Array.from(pack.data,e=>e[0]),['songs/index.json',...catalog.map(e=>'songs/'+e.file),
    'assets/KeyMidi-Ensemble.sf2','assets/TimGM6mb.sf2']);
  for(const [url,n,digest] of [...pack.data,...pack.shell]){
    assert.doesNotMatch(url,/^(?:\w+:|\/)|\.\.|^(?:tests|tools|docs|local)\//);
    const bytes=fs.readFileSync(file(url));
    assert.equal(bytes.length,n,url);
    assert.equal(hash(bytes),digest,url);
  }
  const html=source('index.html'),manifest=JSON.parse(source('manifest.webmanifest'));
  assert.equal(source('latest.html'),html,'online entry should be an exact mirror of the published build');
  for(const [,src] of html.matchAll(/<script src="([^"]+)"/g)){
    assert.ok(src===pack.metadata || pack.shell.some(e=>e[0]===src),'Missing '+src);
  }
  for(const field of ['scope','id','start_url'])assert.equal(new URL(manifest[field],scope).href,scope);
  for(const ico of [...manifest.icons,{src:'assets/keymidi-180.png',sizes:'180x180'}]){
    const png=fs.readFileSync(file(ico.src));
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),ico.sizes);
    assert.ok(pack.shell.some(e=>e[0]===ico.src));
  }
  assert.ok(manifest.icons.some(e=>e.purpose==='maskable'));
  assert.ok(manifest.icons.some(e=>e.purpose==='any' && e.sizes==='512x512'));
});

function imports(script,location){
  let urls;
  vm.runInNewContext(script,{self:{},location,postMessage(){},importScripts(...paths){
    urls=paths.map(p=>new URL(p,location).href);
  }});
  assert.ok(urls?.some(u=>u.includes('/js/midi-export.js?')));
  return urls;
}

// Run the actual boot scripts and both halves of a MIDI Worker job. A
// main-thread fallback could otherwise hide a missing offline dependency.
async function documentJob(scripts){
  let reply;
  const ctx={Blob,TextEncoder,TextDecoder,atob,btoa,postMessage:m=>{reply=m;}};
  ctx.self=ctx;
  vm.runInNewContext(scripts.join('\n;\n'),ctx);
  assert.equal(reply.ready,true);
  const raw=new Uint8Array(require('./smf-wire.cjs').smf([[[0,144,61,70],[17,128,61,15]]]));
  await ctx.onmessage({data:{file:new Blob([raw]),title:'IO',ext:'mid',lang:'en'}});
  assert.ifError(reply.error);
  const {midiFile,...p}=JSON.parse(reply.result).project;
  await ctx.onmessage({data:{midi:{midiFile,score:JSON.stringify(p),args:{type:'0',mode:'all'}}}});
  assert.equal(reply.review?.allowed,true,reply.error);
  await ctx.onmessage({data:{midiWrite:true,labels:[]}});
  assert.ifError(reply.error);
  assert.deepEqual(new Uint8Array(await reply.blob.arrayBuffer()),raw);
}

test('PWA · stamping and bundling regenerate the current map, reject foreign URLs and preserve all embedded data',async t=>{
  fs.mkdirSync(file('local'),{recursive:true});
  const dir=fs.mkdtempSync(file('local/test-offline-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const copied=new Set([...pack.shell,...pack.data].map(e=>e[0].split('?')[0]));
  for(const name of [...copied,'sw.js','tools/version.py','tools/build.py','tools/pwa.py']){
    const out=path.join(dir,name);
    fs.mkdirSync(path.dirname(out),{recursive:true});
    fs.copyFileSync(file(name),out);
  }
  const run=(...args)=>execFileSync('python3',args,{cwd:dir,stdio:'pipe'});
  run('tools/version.py','12.34.56');run('tools/pwa.py','--check');
  const stamped=fs.readFileSync(path.join(dir,'index.html'),'utf8');
  const latest=path.join(dir,'latest.html');
  assert.equal(fs.readFileSync(latest,'utf8'),stamped);
  fs.writeFileSync(latest,'stale test entry');
  assert.throws(()=>run('tools/pwa.py','--check'));
  assert.ok(stamped.includes('js/offline-assets.js?v=12.34.56'));
  run('tools/build.py');
  assert.equal(fs.readFileSync(latest,'utf8'),stamped);
  const one=fs.readFileSync(path.join(dir,'local/KeyMidi-SF2.html'),'utf8');
  const scripts=new Map([...one.matchAll(/<script data-km-source="([^"]+)">([\s\S]*?)<\/script>/g)].map(m=>[m[1],m[2]]));
  const entry=scripts.get('js/document-io.js');
  const modules=imports(entry,new URL('js/document-io.js?v=12.34.56',scope)).map(url=>url.slice(scope.length).split('?')[0]);
  await documentJob([...modules.map(name=>{assert.ok(scripts.has(name),name);return scripts.get(name);}),entry]);
  assert.doesNotMatch(one,/<link rel="(?:manifest|apple-touch-icon|stylesheet)"|<script src="/);
  const payload=one.match(/id="inlineBank">([^<]+)</)[1];
  assert.equal(hash(Buffer.from(payload,'base64')),pack.data.at(-1)[2]);
  const ensemble=one.match(/id="inlineEnsemble">([^<]+)</)[1];
  assert.equal(hash(Buffer.from(ensemble,'base64')),pack.data.at(-2)[2]);
  assert.match(one,/id="ensembleLicense">Copyright \(c\) 2000-2002, 2008 Frank Wen/);
  for(const [url] of pack.data.filter(([url])=>url.startsWith('songs/')))assert.ok(one.includes('id="score-'+path.basename(url)+'"'));
  fs.writeFileSync(path.join(dir,'index.html'),stamped.replace('js/offline.js','local/private.js'));
  assert.throws(()=>run('tools/pwa.py'));
  fs.writeFileSync(path.join(dir,'index.html'),stamped);
  fs.writeFileSync(path.join(dir,'songs/index.json'),JSON.stringify([{file:'../personal.json'}]));
  assert.throws(()=>run('tools/pwa.py'));
});

test('PWA · a fresh install reads only the release shell and small catalog, then reuses the foreground bank and score',async()=>{
  const env=environment(),w=worker(env);
  await w.install();await w.activate();
  const stock=w.store.data.at(-1),score=w.store.data[1];
  assert.equal(env.traffic.length,pack.shell.length+1);
  assert.deepEqual(env.traffic.filter(e=>e[0].startsWith('songs/')).map(e=>e[0]),['songs/index.json']);
  assert.equal((await w.store.inspect()).done,1);
  for(const e of [stock,score]){
    const response=await w.request(e.path);
    assert.equal(hash(await response.arrayBuffer()),e.hash);
    assert.equal(hash(await (await w.request(e.path)).arrayBuffer()),e.hash);
  }
  await Promise.all([w.store.ensure(w.store.data),w.store.ensure(w.store.data)]);
  const status=await w.store.inspect();
  assert.equal(status.done,pack.data.length);assert.equal(status.bytes,size);assert.equal(status.shell,true);
  for(const [path] of pack.data)assert.equal(env.traffic.filter(e=>e[0]===path).length,1,path);
  assert.deepEqual([...env.records.keys()],['keymidi.public.v1:'+scope]);
});

test('PWA · no network, complete shell and all published projects, deep links, explicit refresh and partial HTTP failures',async()=>{
  const env=environment(),w=worker(env);
  await w.install();await w.store.ensure(w.store.data);await w.activate();
  env.traffic=[];env.blocked=true;
  for(const name of ['./','index.html?demo=ferry','?demo=solo&lang=en']){
    const html=await w.request(name,{mode:'navigate'});
    assert.equal(await html.text(),source('index.html'));
  }
  const metadata=await w.request(pack.metadata);
  assert.match(metadata.headers.get('content-type'),/javascript/);
  assert.equal(await metadata.text(),source('js/offline-assets.js'));
  for(const [url,,digest] of [...pack.data,...pack.shell]){
    const response=await w.request(url);
    assert.equal(hash(await response.arrayBuffer()),digest,url);
  }
  assert.deepEqual(env.traffic.map(e=>e[0]),['songs/index.json'],'Only the independently published catalog is revalidated.');
  const path=pack.data[1][0];
  assert.equal(hash(await (await w.request(path,{cache:'reload'})).arrayBuffer()),pack.data[1][2]);
  env.blocked=false;env.error=true;
  assert.equal(hash(await (await w.request(path,{cache:'reload'})).arrayBuffer()),pack.data[1][2]);
  env.error=false;env.updates.set(path,Buffer.from('new published score'));
  assert.equal(await (await w.request(path,{cache:'reload'})).text(),'new published score');
  assert.equal(hash(await (await w.request(path)).arrayBuffer()),pack.data[1][2]);
});

test('PWA · only exact public GETs, no arbitrary query, authenticated, range, cross-project, tests, local or draft requests',async()=>{
  const env=environment(),w=worker(env);
  for(const path of ['../index.html','/','/keymidi/subproject2/index.html','https://other.invalid/index.html',
    'tests/workflow.html','local/open.js','docs/example.json','songs/private.json','songs/%72hythm.json',
    'assets/private.sf2','assets/TimGM6mb.sf2?token=mine','js/offline.js?v=invalid','style.css?new=true',
    'file:///tmp/track.wav','blob:https://unit.invalid/recorded','private.wav','sw.js']){
    for(const mode of ['navigate','same-origin'])assert.equal(await w.request(path,{mode}),undefined,path);
  }
  for(const options of [{method:'HEAD'},{method:'POST'},{headers:{Range:'bytes=0-64'}},
    {headers:{Authorization:'Bearer user'}},{cache:'no-store'}])
    assert.equal(await w.request('assets/TimGM6mb.sf2',options),undefined);
  assert.equal(env.records.size,0);assert.equal(env.traffic.length,0);
  assert.doesNotMatch(source('sw.js')+source('js/offline.js')+source('js/offline-store.js'),
    /skipWaiting\s*\(|clients\.claim\s*\(|location\.(?:reload|replace)\s*\(|localStorage|indexedDB/);
});

test('PWA · after an update the cached Worker imports the current release offline, even when its own bytes were reused',async()=>{
  const env=environment(),prev=structuredClone(pack);
  const old=url=>url.replace('?v='+pack.version,'?v=0.0.1');
  prev.version='0.0.1';prev.metadata=old(prev.metadata);
  for(const row of prev.shell){
    row[0]=old(row[0]);
    if(row[0]!=='index.html'&&!row[0].startsWith('js/events.js?'))continue;
    const body=Buffer.from(source(row[0]).replaceAll('?v='+pack.version,'?v=0.0.1')+'\n');
    env.updates.set(row[0],body);row[1]=body.length;row[2]=hash(body);
  }
  const first=worker(env,prev);
  await first.install();await first.activate();
  env.updates.clear();env.traffic=[];
  const next=worker(env),path='js/document-io.js?v='+pack.version;
  await next.install();await next.activate();
  assert.ok(!env.traffic.some(([key])=>key===path),'Unchanged Worker should reuse verified bytes');
  env.traffic=[];env.blocked=true;
  const response=await next.request(path,{destination:'worker'}),entry=await response.text();
  const location=new URL(response.url||new URL(path,scope));
  const scripts=[];
  for(const url of imports(entry,location)){
    assert.ok(next.store.byURL.has(url),'Missing current Worker dependency '+url);
    scripts.push(await (await next.request(url,{destination:'script'})).text());
  }
  await documentJob([...scripts,entry]);
  assert.deepEqual(env.traffic,[]);
});

test('PWA · failed update preserves the old project, new version fetches only changed bytes and prunes its own obsolete keys at activation',async()=>{
  const env=environment(),old=worker(env);
  await old.install();await old.store.ensure(old.store.data);await old.activate();
  const previousCount=(await (await env.caches.open(old.store.name)).keys()).length;
  const sibling=await env.caches.open('keymidi.public.v1:https://unit.invalid/another/');
  sibling.entries.set('sentinel',true);
  env.traffic=[];
  const next=structuredClone(pack);
  next.version='77.88.99';
  for(const row of [next.shell[0],next.data[2]]){
    const bytes=Buffer.concat([fs.readFileSync(file(row[0])),Buffer.from('\n')]);
    row[1]=bytes.length;row[2]=hash(bytes);
  }
  const changed=worker(env,next);
  await assert.rejects(changed.install(),/integrity/);
  assert.equal((await (await env.caches.open(old.store.name)).keys()).length,previousCount);
  assert.deepEqual(env.traffic,[['index.html','force-cache'],['index.html','reload']]);
  const url=next.data[2][0];
  for(const key of ['index.html',url])env.updates.set(key,Buffer.concat([fs.readFileSync(file(key)),Buffer.from('\n')]));
  env.traffic=[];await changed.install();
  assert.deepEqual(env.traffic.map(e=>e[0]),['index.html',url]);
  assert.equal((await old.store.inspect()).done,pack.data.length);
  assert.equal(hash(await (await old.request(url)).arrayBuffer()),pack.data[2][2]);
  assert.equal(hash(await (await changed.request(url)).arrayBuffer()),next.data[2][2]);
  assert.equal((await (await env.caches.open(old.store.name)).keys()).length,previousCount+2);
  await changed.activate();
  assert.equal((await (await env.caches.open(old.store.name)).keys()).length,previousCount);
  assert.ok(sibling.entries.has('sentinel'));
  assert.equal((await changed.store.inspect()).done,pack.data.length);
  assert.equal((await changed.store.inspect()).shell,true);
});

test('PWA · wrong digest, HTML error fallback, failed HTTP and forged response never enter the public store',async()=>{
  const env=environment(),w=worker(env),e=w.store.data[1];
  const wrong=fs.readFileSync(file(e.path));wrong[wrong.length-1]^=1;
  await assert.rejects(w.store.save(e,new Response(wrong)),/integrity/);
  await assert.rejects(w.store.save(e,new Response('<html>404</html>')),/integrity/);
  await assert.rejects(w.store.save(e,new Response(null,{status:404})),/response/);
  await assert.rejects(w.store.save({...e,key:'https://unit.invalid/private'},new Response(wrong)),/response/);
  assert.equal((await w.store.inspect()).done,0);
});

function page(env,{href=scope,bundled=false,blocked=false,saveData=true}={}){
  const handlers={},pending=[];
  let installs=0,requests=0,updates=0;
  const w=worker(env);
  const active={scriptURL:scope+'sw.js',state:'activated',postMessage:(data,ports)=>w.events.message({data,ports})};
  const reg={scope,active:null,addEventListener(){},async update(){updates++;}};
  const serviceWorker={
    controller:null,
    async register(url,settings){
      requests++;
      assert.equal(url,scope+'sw.js');assert.equal(settings.scope,scope);assert.equal(settings.updateViaCache,'none');
      if(blocked)throw Error('registration');
      if(!reg.active){installs++;await w.install();await w.activate();reg.active=active;}
      return reg;
    },
    async getRegistration(url){assert.equal(url,scope);return reg.active?reg:undefined;}
  };
  const document={hidden:false,readyState:'loading',
    getElementById:name=>name==='score-index.json' && bundled?{}:null,
    addEventListener:(name,fn)=>{handlers[name]=fn;}};
  const ctx=vm.createContext({...env.globals,location:new URL(href),document,crypto:webcrypto,
    isSecureContext:true,addEventListener:(name,fn)=>{handlers[name]=fn;},
    navigator:{serviceWorker,onLine:true,connection:{saveData}},
    setTimeout:(fn,delay)=>{
      if(delay===12000){pending.push(fn);return 0;}
      return setTimeout(fn,delay);
    }});
  ctx.window=ctx;
  for(const f of ['js/offline-assets.js','js/offline-store.js','js/offline.js'])vm.runInContext(source(f),ctx);
  return {api:ctx.Offline,handlers,ctx,reg,active,pending,counts:()=>({installs,requests,updates})};
}

test('PWA · actual page API, foreground seeding, overlapping preparation, recheck, staged update and install prompt',async()=>{
  const env=environment(),p=page(env),{api,handlers}=p;
  const notifications=[];
  const stop=api.subscribe(s=>notifications.push(s));
  assert.equal(api.status().phase,'idle');
  assert.ok(Object.isFrozen(api.status()));
  const seeds=[pack.data[0],pack.data[2],pack.data.at(-1)];
  await Promise.all(seeds.map(async ([url,,digest])=>{
    const response=await api.asset(url);
    assert.equal(hash(await response.arrayBuffer()),digest);
  }));
  await handlers.load();
  assert.equal(api.status().phase,'partial');
  assert.equal(p.pending.length,0,'saveData should not fetch unvisited songs');
  const [a,b]=await Promise.all([api.prepare(),api.prepare()]);
  assert.equal(a.ready,true);assert.equal(b.ready,true);assert.equal(a.bytes,size);
  assert.equal(a.total,pack.data.length);assert.equal(a.done,pack.data.length);
  assert.equal(a.error,'');assert.equal(a.waiting,'');
  assert.equal(p.counts().installs,1);
  for(const [url] of seeds)assert.equal(env.traffic.filter(e=>e[0]===url).length,1,url);
  const n=env.traffic.length;
  await api.prepare();assert.equal(env.traffic.length,n);
  assert.ok(notifications.some(s=>s.phase==='preparing'));
  assert.ok(notifications.every(s=>s.done<=s.total && s.bytes<=s.size));
  stop();const count=notifications.length;
  p.reg.waiting={postMessage:({type},ports)=>{assert.equal(type,'keymidi.version');ports[0].postMessage({version:'9.9.9'});}};
  assert.equal((await api.check()).waiting,'9.9.9');
  assert.equal(p.counts().updates,1);assert.equal(notifications.length,count);
  assert.equal(await api.install(),false);
  let suppressed=false,shown=0;
  handlers.beforeinstallprompt({preventDefault:()=>{suppressed=true;},prompt:async()=>{shown++;return {outcome:'accepted'};}});
  assert.equal(api.status().installable,true);
  assert.ok(suppressed && await api.install());
  assert.equal(shown,1);assert.equal(api.status().installable,false);assert.equal(await api.install(),false);
  handlers.offline();assert.equal(api.status().online,false);
  assert.equal(api.status().ready,true);
});

test('PWA · no automatic registration from standalone bundles, file URLs, arbitrary routes or workflow srcdoc',async()=>{
  for(const [href,bundled] of [[scope+'index.html',true],['file:///app/index.html',false],['about:srcdoc',false],
    [scope+'tests/offline.html',false],[scope+'local/private.html',false]]){
    const env=environment(),p=page(env,{href,bundled});
    assert.equal(p.api.status().supported,false);
    assert.equal(p.api.status().ready,bundled);
    assert.equal(p.api.status().phase,bundled?'bundled':'unsupported');
    assert.equal(p.handlers.load,undefined);
    await p.api.prepare();await p.api.check();
    assert.equal(env.traffic.length,0);
    assert.equal(p.counts().requests,0);
  }
});

test('PWA · full data requires an explicit request, including after regaining focus or connectivity',async()=>{
  const env=environment(),p=page(env,{saveData:false});
  await p.handlers.load();
  assert.equal(p.pending.length,0);
  assert.equal(p.api.status().phase,'partial');
  const loaded=env.traffic.length;
  p.handlers.offline();p.handlers.online();p.handlers.visibilitychange();
  await new Promise(r=>setImmediate(r));
  assert.equal(p.pending.length,0,'reconnect and visibility never enqueue full download');
  assert.equal(env.traffic.length,loaded);
  assert.equal(p.api.status().done,1,'only catalog metadata');
  env.error=true;
  const bad=await p.api.prepare();
  assert.equal(bad.phase,'error');assert.equal(bad.ready,false);
  assert.equal(bad.error,'network');
  env.error=false;
  const good=await p.api.prepare();
  assert.equal(good.ready,true);assert.equal(good.error,'');
  const denied=page(environment(),{blocked:true});
  assert.equal((await denied.api.prepare()).error,'registration');
  assert.equal(await (await denied.api.asset('songs/index.json')).text(),source('songs/index.json'));
});

test('PWA · an already installed pack remains identifiable when offline registration fails, and only for the exact scope',async()=>{
  const env=environment(),first=page(env);
  assert.equal((await first.api.prepare()).ready,true);
  env.blocked=true;
  const back=page(env,{blocked:true});
  back.reg.active=back.active;
  await back.handlers.load();
  assert.equal(back.api.status().ready,true);
  assert.equal(back.api.status().error,'');
  const other=page(env,{blocked:true});
  other.reg.active=other.active;other.reg.scope='https://unit.invalid/';
  await other.handlers.load();
  assert.equal(other.api.status().ready,false);
  assert.equal(other.api.status().error,'registration');
});

test('PWA · low storage does not disable deliberate preparation or remove user data',async()=>{
  const env=environment(),p=page(env,{saveData:false});
  p.ctx.navigator.storage={estimate:async()=>({quota:65000000,usage:64000000})};
  await p.handlers.load();
  const n=env.traffic.length;
  assert.equal(p.pending.length,0);
  assert.equal(env.traffic.length,n);
  assert.equal(p.api.status().phase,'partial');
  assert.equal((await p.api.prepare()).ready,true);
});

test('PWA · changed URLs reuse unchanged bytes, a missing new script cannot damage the active release',async()=>{
  const env=environment(),prior=worker(env);
  await prior.install();await prior.store.ensure(prior.store.data);await prior.activate();
  const next=structuredClone(pack),version='45.67.89',stamp=url=>url.replace('?v='+pack.version,'?v='+version);
  next.version=version;next.metadata=stamp(pack.metadata);
  for(const e of next.shell)e[0]=stamp(e[0]);
  const extra='js/new-release.js?v='+version,script=Buffer.from("'use strict';\n");
  const page=Buffer.from(source('index.html').replaceAll(pack.version,version)
    .replace('</body>','<script src="'+extra+'"></script></body>'));
  next.shell[0]=['index.html',page.length,hash(page)];
  next.shell.push([extra,script.length,hash(script)]);
  env.updates.set('index.html',page);
  const changed=worker(env,next);
  env.traffic=[];
  await assert.rejects(changed.install(),/ENOENT/);
  assert.equal((await prior.store.inspect()).shell,true);
  assert.equal(await (await prior.request('./',{mode:'navigate'})).text(),source('index.html'));
  env.updates.set(extra,script);
  await changed.install();
  assert.deepEqual([...new Set(env.traffic.map(r=>r[0]))].sort(),['index.html',extra]);
  await changed.activate();env.blocked=true;
  assert.equal(await (await changed.request('./?demo=solo&lang=en',{mode:'navigate'})).text(),page.toString());
  assert.equal(await (await changed.request(next.metadata)).text(),'const OfflineAssets='+JSON.stringify(next)+';\n');
  assert.equal(await changed.request(pack.metadata),undefined);
  for(const [url,,digest] of next.shell)assert.equal(hash(await (await changed.request(url)).arrayBuffer()),digest,url);
  assert.equal((await changed.store.inspect()).done,next.data.length);
});

test('PWA · a 200 fallback page or malformed catalog cannot hide a verified offline shelf',async()=>{
  const env=environment(),w=worker(env);
  await w.install();await w.activate();
  for(const bad of ['<!doctype html><title>Unavailable</title>','{','[]','{"error":"maintenance"}']){
    env.updates.set('songs/index.json',Buffer.from(bad));
    const response=await w.request('songs/index.json');
    assert.equal(hash(await response.arrayBuffer()),pack.data[0][2],bad);
  }
  const updated=JSON.parse(source('songs/index.json'));updated[0].title='New publication';
  env.updates.set('songs/index.json',Buffer.from(JSON.stringify(updated)));
  assert.equal((await (await w.request('songs/index.json')).json())[0].title,'New publication');
  env.blocked=true;
  assert.equal(hash(await (await w.request('songs/index.json')).arrayBuffer()),pack.data[0][2]);
});

test('PWA · missing shell bytes cannot be replaced in a running page by a different release',async()=>{
  const env=environment(),w=worker(env);
  await w.install();await w.activate();
  const module=w.store.shell.find(e=>e.path.startsWith('js/project.js?'));
  const cache=await env.caches.open(w.store.name);
  cache.entries.delete(module.key);
  env.updates.set(module.path,Buffer.from('different version'));
  const bad=await w.request(module.path);
  assert.equal(bad.ok,false);
  assert.equal((await w.store.inspect()).shell,false);
  env.updates.delete(module.path);
  const put=cache.put;
  cache.put=async()=>{throw new DOMException('Full','QuotaExceededError');};
  assert.equal(hash(await (await w.request(module.path)).arrayBuffer()),module.hash);
  await assert.rejects(w.store.fill(module),{name:'QuotaExceededError'});
  assert.equal((await w.store.inspect()).shell,false);
  cache.put=put;
  assert.equal(hash(await (await w.request(module.path)).arrayBuffer()),module.hash);
  assert.equal((await w.store.inspect()).shell,true);
});

test('PWA · a failed version check also notices an evicted local file and allows repair',async()=>{
  const env=environment(),p=page(env);
  assert.equal((await p.api.prepare()).ready,true);
  const w=worker(env),cache=await env.caches.open(w.store.name);
  const update=p.reg.update;
  p.reg.update=async()=>{throw Error('network');};
  assert.equal((await p.api.check()).ready,true,'Retain a complete installed snapshot');
  cache.entries.delete(w.store.data.at(-1).key);
  const lost=await p.api.check();
  assert.equal(lost.ready,false);
  assert.equal(lost.done,pack.data.length-1);
  assert.equal(lost.error,'network');
  p.reg.update=update;env.traffic=[];
  assert.equal((await p.api.prepare()).ready,true);
  assert.deepEqual(env.traffic.map(e=>e[0]),['assets/TimGM6mb.sf2']);
});

test('PWA · the uncontrolled first visit skips cache seeding for authenticated and ranged reads',async()=>{
  const env=environment(),p=page(env),entry=pack.data[1][0];
  for(const headers of [{Authorization:'test-only'},new Headers({Range:'bytes=0-32'})]){
    const response=await p.api.asset(entry,{headers});
    assert.ok(response.ok);
  }
  await p.handlers.load();
  const w=worker(env);
  assert.equal(await w.store.match(w.store.data[1]),undefined);
  assert.equal((await w.store.inspect()).done,1);
});

test('PWA · a larger catalog upgrades a complete shelf and keeps incomplete installs selective',async()=>{
  const rows=JSON.parse(source('songs/index.json')).slice(0,13);
  const first=Buffer.from(JSON.stringify(rows)),older=structuredClone(pack);
  older.data=[['songs/index.json',first.length,hash(first)],...pack.data.slice(1,rows.length+1),pack.data.at(-1)];
  for(const mode of ['complete','one score','missing bank']){
    const env=environment(),old=worker(env,older);
    env.updates.set('songs/index.json',first);
    await old.install();await old.activate();
    const keep=mode==='complete'?old.store.data:mode==='one score'?
      [old.store.data[1],old.store.data.at(-1)]:old.store.data.slice(0,-1);
    await old.store.ensure(keep);
    const next=worker(env);
    env.updates.clear();env.traffic=[];
    await next.install();
    assert.deepEqual(env.traffic.map(e=>e[0]),['songs/index.json',...(
      mode==='complete'?pack.data.slice(rows.length+1,-1).map(row=>row[0]):[])],mode);
    await next.activate();
    assert.equal((await next.store.inspect()).done,mode==='complete'?pack.data.length:mode==='one score'?3:rows.length+1,mode);
  }
});

test('PWA · reopening the panel reads the current cache without starting any download',async()=>{
  const env=environment(),p=page(env);
  await p.handlers.load();
  const w=worker(env),cache=await env.caches.open(w.store.name);
  await w.request(pack.data[1][0]);
  const count=env.traffic.length,seen=[];
  const stop=p.api.subscribe(state=>seen.push(state));
  await new Promise(r=>setImmediate(r));stop();
  assert.equal(seen.at(-1).done,2,'Include the score opened by a controlled page');
  cache.entries.delete(w.store.data[1].key);
  const again=p.api.subscribe(state=>seen.push(state));
  await new Promise(r=>setImmediate(r));again();
  assert.equal(seen.at(-1).done,1,'Notice partial eviction');
  assert.equal(env.traffic.length,count);
});

test('PWA · latest opens the network release without forwarding the query or replacing a running editor',async()=>{
  const env=environment(),w=worker(env);
  await w.install();await w.activate();
  env.traffic=[];
  env.updates.set('latest.html',Buffer.from('<!doctype html><title>Next</title>'));
  const open=()=>w.request('latest.html?demo=don-juan-call&lang=en',{mode:'navigate'});
  assert.equal(await (await open()).text(),'<!doctype html><title>Next</title>');
  assert.deepEqual(env.traffic,[['latest.html','no-cache']]);
  assert.equal(await (await w.request('./',{mode:'navigate'})).text(),source('index.html'));
  env.error=true;
  assert.equal(await (await open()).text(),source('index.html'));
  env.blocked=true;
  assert.equal(await (await open()).text(),source('index.html'));
  assert.equal(await w.request('latest.html'),undefined);
  assert.equal(await w.request('other/latest.html',{mode:'navigate'}),undefined);
  assert.equal(await w.request('latest.html',{mode:'navigate',headers:{Authorization:'private'}}),undefined);
});

test('PWA · the latest page gets the right orchestration even with an older cached edition at the identical URL',async()=>{
  const env=environment(),prior=structuredClone(pack),path='songs/don-juan-horns.json';
  const row=prior.data.find(e=>e[0]===path),old=Buffer.from('{"old":true}');
  row[1]=old.length;row[2]=hash(old);
  const before=worker(env,prior),asset=before.store.byURL.get(scope+path);
  await before.store.save(asset,new Response(old));
  const p=page(env,{href:scope+'latest.html?demo=don-juan-call'});
  assert.ok(p.api.status().supported);
  p.ctx.navigator.serviceWorker.controller=p.active;
  p.ctx.fetch=async (name,options)=>(await before.request(name,options))||env.fetch(name,options);
  const received=await p.api.asset(path,{cache:'no-cache'});
  assert.equal(await received.text(),source(path));
  assert.deepEqual(env.traffic,[[path,'no-store']]);
  assert.deepEqual(await (await before.request(path)).json(),{old:true});
  const current=worker(env),e=current.store.byURL.get(scope+path);
  for(let i=0;i<150&&!await current.store.match(e);i++)await sleep(3);
  assert.ok(await current.store.match(e),'new score must seed its own cache key');
  env.blocked=true;
  assert.equal(await (await p.api.asset(path,{cache:'no-cache'})).text(),source(path));
  assert.equal(env.traffic.length,1);
  assert.equal(await (await p.api.asset(path,{cache:'reload'})).text(),source(path));
  assert.equal(env.traffic.length,2);
  env.blocked=false;
  env.error=true;
  assert.equal(await (await p.api.asset(path,{cache:'reload'})).text(),source(path));
  assert.equal(env.traffic.length,3);
  env.error=false;
  env.updates.set(path,Buffer.from('{"revised":true}'));
  assert.deepEqual(await (await p.api.asset(path,{cache:'reload'})).json(),{revised:true});
  assert.equal(env.traffic.length,4);
  p.ctx.fetch=async()=>new Response('<!DOCTYPE html>',{headers:{'Content-Type':'text/html; charset=utf-8'}});
  assert.equal(await (await p.api.asset(path,{cache:'reload'})).text(),source(path));
  const ctrl=new AbortController();
  p.ctx.fetch=async()=>{ctrl.abort();throw ctrl.signal.reason;};
  await assert.rejects(p.api.asset(path,{cache:'reload',signal:ctrl.signal}),{name:'AbortError'});
});

test('PWA · installing the current release in a second tab refreshes the menu count without reopening the panel',async()=>{
  const env=environment(),p=page(env,{href:scope+'latest.html'}),w=worker(env);
  let notify;
  const installing={state:'installing',postMessage:p.active.postMessage,
    addEventListener(type,listener){assert.equal(type,'statechange');notify=listener;}};
  p.reg.installing=installing;
  await p.handlers.load();
  assert.equal(p.api.status().ready,false);
  await w.store.ensure(w.store.data);
  const n=env.traffic.length;
  p.reg.waiting=installing;p.reg.installing=null;
  installing.state='installed';notify();
  for(let i=0;i<150 && !p.api.status().ready;i++)await sleep(3);
  assert.equal(p.api.status().waiting,pack.version);
  assert.equal(p.api.status().done,pack.data.length);
  assert.equal(p.api.status().phase,'ready');
  assert.equal(env.traffic.length,n);
});
