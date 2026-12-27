'use strict';

// Only the isolated srcdoc receives the fake browser lifecycle below. Never
// request installation, register a worker, fetch a pack or read real drafts.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const en=I18n.lang==='en',local=(zh,english)=>en?english:zh;
  const click=id=>{
    const el=$(id);
    assert(el&&!el.disabled&&el.getClientRects().length,'Unavailable #'+id);
    el.click();
  };
  const visible=id=>$(id)?.getClientRects().length>0;
  const listeners=new Set(),pending={},hits=[];
  const original=window.Offline,initial=window.frameElement.style.width;
  const {total,examples}=original.status();
  assert(examples>0 && examples===(await Songbook.list()).rows.length && total>examples,'Missing or inconsistent release inventory');
  const score=s.p,before=s.snapshot().data,undo=s.undoList.length,redo=s.redoList.length;
  let state=Object.freeze({supported:true,bundled:false,phase:'partial',ready:false,error:'',
    version:'3.0.0',online:true,waiting:'',installable:false,done:2,total,examples,bytes:160000,size:8000000});
  const update=change=>{
    state=Object.freeze({...state,...change});
    for(const fn of listeners)fn(state);
  };
  const operation=(name,change)=>()=>{
    hits.push(name);update(change);
    return new Promise(resolve=>{pending[name]=resolve;});
  };
  window.Offline={
    status:()=>state,
    subscribe:fn=>{listeners.add(fn);fn(state);return ()=>listeners.delete(fn);},
    prepare:operation('prepare',{phase:'preparing',error:''}),
    check:operation('check',{}),install:operation('install',{installable:false})
  };
  const noLeaks=()=>{
    if(en)assert(!/[\u3400-\u9fff]/.test($('offlinePanel').innerText),'Chinese text in English offline panel');
  };
  const open=async()=>{
    click('project');
    const title=local('离线使用…','Use offline…');
    const el=$$('#menu button').find(b=>b.textContent.trim().startsWith(title));
    assert(!menu.hidden && el && el.querySelector('svg'),'Missing project menu entry '+title);
    el.click();await wait(220);await frame();
    assert(dialog.open && visible('offlinePanel') && listeners.size===1,'Offline panel did not subscribe once');
    noLeaks();
  };
  const close=async()=>{
    click('close');await wait(200);await frame();
    assert(!dialog.open && !listeners.size,'Panel observer not released');
  };
  const width=async n=>{
    window.frameElement.style.width=n+'px';await frame();
    assert(dialog.scrollWidth<=dialog.clientWidth+1 && dialog.getBoundingClientRect().right<=n+1,
      'Offline dialog overflow at '+n+'px, width '+dialog.scrollWidth+'/'+dialog.clientWidth);
    for(const b of dialog.querySelectorAll('#offlinePanel button,#offlinePanel a')){
      if(b.getClientRects().length)assert(b.scrollWidth<=b.clientWidth+1,'Clipped button #'+b.id);
    }
  };
  const resolve=async(name,change={},value=null)=>{
    update(change);pending[name](value??state);delete pending[name];await frame();
  };
  try{
    await open();assert(!hits.length && visible('ofPrepare'),'Opening must not start a transfer');
    assert($('ofPercent').textContent==='2%' && $('ofSummary').textContent.includes(String(examples)),'Initial saved data and example count');
    for(const n of [1280,360,320])await width(n);
    update({online:false});
    assert($('ofPrepare').disabled && $('ofCheck').disabled && $('ofNetwork').dataset.online==='false','Offline actions');
    update({online:true});assert(!hits.length,'Going online must not start a transfer');
    click('ofPrepare');
    assert($('ofPrepare').disabled && $('ofCheck').disabled && hits.join()==='prepare','Duplicate actions while saving');
    update({done:7,bytes:3600000});
    assert($('ofProgress').getAttribute('aria-valuenow')==='45' && $('ofCount').textContent.includes('7 / '+total),'Saved-byte progress');
    noLeaks();await close();
    update({done:9,bytes:4400000});await width(1280);await open();
    assert($('ofPercent').textContent==='55%' && $('ofPrepare').disabled && hits.length===1,'Reopen must resume progress');
    await resolve('prepare',{phase:'error',error:'integrity'});
    assert(visible('ofNotice') && $('ofPrepare').textContent.trim()===local('重试','Retry'),'Verified file error with retry');
    noLeaks();click('ofPrepare');
    await resolve('prepare',{phase:'ready',ready:true,done:total,bytes:8000000});
    assert($('ofPercent').textContent==='100%' && !visible('ofPrepare') && hits.length===2,'Retry finished');
    update({online:false});
    assert($('offlinePanel').dataset.tone==='ready' && $('ofCheck').disabled && !visible('ofPrepare'),'Offline availability survives disconnection');
    update({online:true});await frame();
    report('PASS · '+local('资料下载需确认、进度恢复、校验失败重试、离线可用','Explicit download, resume progress, retry verification, offline readiness'));

    click('ofHow');await frame();
    assert(visible('ofGuide') && $('ofHow').getAttribute('aria-expanded')==='true','Manual install guide');
    await width(320);noLeaks();
    update({installable:true});
    assert(!visible('ofGuide') && visible('ofInstall') && hits.length===2,'Install is always an explicit choice');
    click('ofInstall');
    assert($('ofInstall').disabled && visible('ofInstallStatus') && !visible('ofHow'),'One active browser prompt');
    await resolve('install',{},false);
    assert(visible('ofHow') && visible('ofInstallStatus'),'Canceled install returns to manual guide');
    update({installable:true});click('ofInstall');await resolve('install',{},true);
    assert(visible('ofInstallStatus') && $('ofDeviceTitle').textContent!==local('已安装到设备','App installed'),'Acceptance is not installation');
    window.dispatchEvent(new Event('appinstalled'));await frame();
    assert($('ofDeviceTitle').textContent===local('已安装到设备','App installed') &&
      !visible('ofHow')&&!visible('ofInstall')&&!visible('ofInstallStatus'),'Browser install completion');
    click('ofCheck');assert($('ofCheck').disabled,'Double update check');
    await resolve('check');
    assert(visible('ofUpdate') && !visible('ofPending'),'No update result');
    click('ofCheck');await resolve('check',{waiting:'3.0.1'});
    assert(!visible('ofCheck') && $('ofPending').textContent.includes('3.0.1') &&
      $('ofUpdate').textContent.includes(local('保存工程','Save your work')),'Waiting version and safe next launch');
    const jump=$('ofLatest');
    assert(visible('ofLatest') && jump.getAttribute('href')==='./latest.html' && jump.target==='_blank' &&
      jump.relList.contains('noopener'),'Keep the current editor open when previewing the new release');
    await width(320);noLeaks();
    update({online:false});assert(!visible('ofLatest'),'Do not promise an online update while offline');
    update({online:true,version:'3.0.1'});
    assert(!visible('ofLatest') && $('ofPending').textContent===local('已打开最新版','Latest open'),'Preview must not prompt a second preview');
    assert(hits.join()==='prepare,prepare,install,install,check,check','Unexpected browser operation');
    await width(360);noLeaks();
    report('PASS · '+local('手动安装、取消、安装完成和下次启动更新','Manual installation, cancellation, completion and pending update'));

    update({waiting:'',supported:false,ready:false,phase:'unsupported'});
    assert(!visible('ofMeter')&&!visible('ofDevice')&&!visible('ofPrepare')&&!visible('ofCheck') &&
      $('ofSummary').textContent.includes('HTTPS'),'Unsupported storage fallback');
    update({bundled:true,phase:'bundled',ready:true});
    assert(!visible('ofNetwork')&&!visible('ofPrepare')&&!visible('ofCheck') &&
      $('ofSummary').textContent.includes('HTML'),'Embedded HTML fallback');
    await width(320);noLeaks();await close();
    assert(s.p===score && s.snapshot().data===before && s.undoList.length===undo && s.redoList.length===redo,'Project or undo history changed');
    report('PASS · '+local('小屏布局、单文件版、工程与撤销记录保持原样','Compact layout, standalone HTML, score and undo history intact'));
  }finally{
    if(dialog.open)dialog.close();
    window.frameElement.style.width=initial;window.Offline=original;
  }
};
