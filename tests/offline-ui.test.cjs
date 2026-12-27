'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {describe,bytes}=require('../js/offline-ui.js');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const status=Object.freeze({
  supported:true,bundled:false,online:true,phase:'partial',version:'3.0.0',waiting:'',
  ready:false,error:'',installable:false,done:2,total:15,bytes:3600000,size:8000000
});

test('Offline UI · actual release contents distinguish catalog, examples and sound bank',()=>{
  const pack=vm.runInNewContext(source('js/offline-assets.js')+'\nOfflineAssets');
  const examples=JSON.parse(source('songs/index.json'));
  assert.equal(pack.data[0][0],'songs/index.json');
  assert.equal(pack.data.at(-1)[0],'assets/TimGM6mb.sf2');
  const size=pack.data.reduce((n,row)=>n+row[1],0);
  for(const en of [false,true]){
    const {Offline}=vm.runInNewContext(source('js/offline-assets.js')+'\n'+source('js/offline.js')+'\nwindow;',
      {document:{getElementById:()=>null},location:{protocol:'file:'},window:{},navigator:{onLine:true}});
    const full=describe({...status,...Offline.status(),supported:true,ready:true,phase:'ready',bytes:size,done:pack.data.length},en);
    assert.ok(full.summary.includes(String(examples.length)));
    assert.equal(full.remaining,'0 B');
    assert.equal(full.tone,'ready');
    assert.equal(full.fraction,1);
    assert.equal(full.percent,'100%');
    assert.equal(full.saved,bytes(size));
    assert.equal(full.showPrepare,false);
    assert.equal(full.install,false);
    assert.equal(full.check,true);
  }
});

test('Offline UI · saved bytes own completion, with stable clipping and file-count fallback',()=>{
  for(const [n,label] of [[-5,'0 B'],[Infinity,'0 B'],[NaN,'0 B'],[27,'27 B'],[4000,'4 KB'],[3600000,'3.6 MB'],[13234567,'13.2 MB'],[3000000000,'3 GB']])
    assert.equal(bytes(n),label);
  const partial=describe(status,true);
  assert.equal(partial.percent,'45%');
  assert.equal(partial.fraction,.45);
  assert.equal(partial.remaining,'4.4 MB');
  assert.equal(partial.prepareLabel,'Continue download');
  assert.equal(describe({...status,bytes:0,done:0},true).prepareLabel,'Download');
  assert.equal(describe({...status,bytes:undefined,size:0,total:4}).fraction,.5);
  const corrupt=describe({...status,done:999,bytes:99999999});
  assert.equal(corrupt.done,15);
  assert.equal(corrupt.saved,corrupt.size);
  assert.equal(corrupt.percent,'99%','All data alone does not guarantee a working shell');
  assert.equal(corrupt.fraction,.99);
  assert.equal(corrupt.ready,false);
  assert.equal(describe({...status,done:-1,bytes:NaN}).fraction,0);
  assert.match(describe({...status,total:4,examples:1},true).summary,/1 example project$/);
});

test('Offline UI · connection changes, waiting versions and installation never replace offline readiness',()=>{
  const saved={...status,ready:true,done:15,bytes:status.size,phase:'ready'};
  const offline=describe({...saved,online:false},true);
  assert.equal(offline.hint,'Ready');assert.equal(offline.online,false);
  assert.equal(offline.check,false);assert.equal(offline.showPrepare,false);
  const partial=describe({...status,online:false},true);
  assert.equal(partial.showPrepare,true);assert.equal(partial.prepare,false);
  assert.match(partial.notice,/Reconnect/);
  const waiting=describe({...saved,waiting:'3.1.0',installable:true},true);
  assert.equal(waiting.version,'v3.0.0');assert.equal(waiting.waiting,'v3.1.0');
  assert.equal(waiting.hint,'Update');assert.equal(waiting.check,false);
  assert.equal(waiting.openLatest,true);
  assert.equal(describe({...saved,waiting:'3.1.0',online:false}).openLatest,false);
  const current=describe({...saved,version:'3.1.1',waiting:'3.1.1'},true);
  assert.ok(current.current&&!current.openLatest&&current.hint==='Ready');
  assert.equal(waiting.install,true);assert.equal(waiting.tone,'ready');
  const unknown=describe({...saved,waiting:'<script>',version:'malformed'},true);
  assert.equal(unknown.version,'');assert.equal(unknown.waiting,'New version');
  const checkFailed=describe({...saved,error:'network',phase:'error'},true);
  assert.match(checkFailed.notice,/still available/);
  assert.equal(checkFailed.checkLabel,'Retry check');
  assert.equal(checkFailed.showPrepare,false);assert.equal(checkFailed.tone,'ready');
});

test('Offline UI · each active action disables duplicates and cross-action races',()=>{
  const all={...status,installable:true};
  for(const name of ['prepare','check','install'])assert.equal(describe(all)[name],true);
  for(const job of ['prepare','check','install']){
    const busy=describe(all,true,job);
    for(const name of ['prepare','check','install'])assert.equal(busy[name],false,job+' / '+name);
    if(job==='prepare')assert.match(busy.notice,/continue editing/);
    if(job==='check')assert.match(busy.checkLabel,/Checking/);
  }
  for(const phase of ['installing','preparing']){
    const busy=describe({...all,phase});
    assert.ok(!busy.check&&!busy.prepare&&!busy.install);
  }
});

test('Offline UI · distinct localized retry guidance and unsupported / embedded states',()=>{
  const failures={network:/interrupted/i,registration:/settings/i,offline:/reconnect/i,integrity:/verification/i,storage:/free space/i};
  for(const [error,pattern] of Object.entries(failures)){
    const failed={...status,phase:'error',error};
    const en=describe(failed,true),zh=describe(failed,false);
    assert.match(en.notice,pattern);
    assert.equal(en.prepareLabel,'Retry');assert.equal(zh.prepareLabel,'重试');
    assert.match(zh.notice,/[\u3400-\u9fff]/);
    assert.doesNotMatch(JSON.stringify(en),/[\u3400-\u9fff]/);
    assert.equal(en.prepare,true);assert.equal(en.tone,'warn');
  }
  for(const bundled of [true,false]){
    const model=describe({...status,supported:false,bundled,installable:true,waiting:'3.1.0'},true);
    assert.equal(model.ready,bundled);assert.equal(model.waiting,'');
    assert.ok(!model.showPrepare&&!model.check&&!model.install&&!model.prepare);
    assert.match(model.summary,bundled?/HTML/:/HTTPS/);
  }
  assert.equal(describe().supported,false);
});

test('Offline UI · opening the menu is read-only and completely independent of editor state',()=>{
  let queries=0;
  const forbidden=()=>assert.fail('Unexpected browser action');
  const Offline={status:()=>{queries++;return status;},check:forbidden,prepare:forbidden,install:forbidden,subscribe:forbidden};
  const ctx=vm.createContext({window:{Offline,addEventListener(){}},I18n:{lang:'zh'},actionIcons:new Map()});
  vm.runInContext(source('js/offline-ui.js'),ctx);
  for(const [lang,title] of [['zh','离线使用…'],['en','Use offline…']]){
    ctx.I18n.lang=lang;
    const [label,open,hint]=vm.runInContext('OfflinePanel.entry()',ctx);
    assert.equal(label,title);assert.equal(typeof open,'function');
    assert.equal(hint,'45%');assert.equal(ctx.actionIcons.get(label),'archive');
  }
  assert.equal(queries,2);
  assert.doesNotMatch(source('js/offline-ui.js'),/location\.(?:reload|replace)|skipWaiting|localStorage|indexedDB|\.commit\(|\.replan\(/);
});
