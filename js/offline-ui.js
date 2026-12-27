'use strict';

// The browser owns the install and update lifecycle. This view subscribes
// only while open, and never prompts, reloads, stops playback or edits a score.
const OfflinePanel=(()=>{
  const entries=['离线使用…','Use offline…'];
  if(typeof actionIcons!=='undefined')for(const text of entries)actionIcons.set(text,'archive');
  const language=()=>I18n.lang==='en';
  const count=value=>Number.isFinite(value)&&value>0?Math.floor(value):0;
  function bytes(length){
    const n=count(length);
    if(!n)return '0 B';
    const [unit,scale]=n>=1e9?['GB',1e9]:n>=1e6?['MB',1e6]:n>=1e3?['KB',1e3]:['B',1];
    return Number((n/scale).toFixed(n<10*scale?2:1))+' '+unit;
  }
  function describe(state={},en=false,job=''){
    const tr=(zh,english)=>en?english:zh;
    const {phase,error}=state;
    const bundled=!!state.bundled||phase==='bundled',supported=!!state.supported&&!bundled;
    const online=state.online!==false,ready=bundled||!!state.ready;
    const version=v=>typeof v==='string'&&/^\d+\.\d+\.\d+$/.test(v)?'v'+v:'';
    const busy=!!job||['installing','preparing'].includes(phase);
    const total=count(state.total),done=Math.min(total,count(state.done)),size=count(state.size);
    const saved=Math.min(size,count(state.bytes)),remaining=size-saved;
    const fraction=ready?1:Math.min(.99,size?saved/size:total?done/total:0);
    const percent=Math.floor(fraction*100)+'%';
    const waiting=supported&&state.waiting?version(state.waiting)||tr('新版本','New version'):'';
    const checking=job==='check',preparing=phase==='preparing'||job==='prepare';
    const installing=phase==='installing',failed=phase==='error'||!!error;
    const examples=count(state.examples);
    const contents=examples?tr('内置音色与 '+examples+' 个示例工程','Built-in sounds and '+examples+' example '+(examples===1?'project':'projects')):
      tr('内置音色与示例工程','Built-in sounds and example projects');
    const errors={
      storage:tr('浏览器无法保存资料。请检查可用空间和网站存储权限。','Check free space and this site’s storage permissions.'),
      integrity:tr('文件校验未通过。请联网重试，已保存的资料会保留。','A file failed verification. Retry online. Saved files will be kept.'),
      registration:tr('浏览器无法启用离线缓存。请检查网站设置后重试。','Offline storage could not start. Check site settings and retry.'),
      offline:tr('联网后可以继续下载。','Reconnect to continue the download.'),
      network:tr('连接中断。重试时只会下载缺少的文件。','Connection interrupted. Retry to fetch only the missing files.')
    };
    let title=tr('离线资料','Offline library'),summary=contents,notice='',hint='',tone='idle';
    if(bundled){
      title=tr('单文件离线版','Standalone HTML');
      summary=tr('内置音色和示例工程已随文件保存。保留此 HTML 文件即可离线打开。','Sounds and examples are embedded. Keep this HTML file to open KeyMidi offline.');
      hint=tr('内嵌版','Embedded');tone='ready';
    }else if(!supported){
      title=tr('此页面无法保存离线资料','Offline storage unavailable');
      summary=tr('请用支持离线缓存的浏览器通过 HTTPS 打开应用，或使用单文件离线版。','Open the app over HTTPS in a browser with offline storage, or use the standalone HTML file.');
      tone='warn';
    }else if(installing){
      title=tr('正在准备应用…','Setting up the app…');hint=tr('准备中','Preparing');
    }else if(preparing){
      title=tr('正在保存离线资料','Saving offline files');
      notice=tr('可以关闭面板继续编辑。请保持此页面打开。','Keep this page open. You can close this panel and continue editing.');
      hint=percent;
    }else if(ready){
      title=tr('离线资料已就绪','Ready to use offline');
      summary=tr(contents+'均可离线使用。',contents+' are available offline.');
      hint=tr('已就绪','Ready');tone='ready';
      if(failed)notice=error==='storage'||error==='integrity'?errors[error]:
        tr('未能检查更新，现有资料仍可使用。','Could not check for updates. Your saved files are still available.');
    }else if(!online){
      title=tr('离线资料尚未备齐','Offline library incomplete');
      notice=errors.offline;hint=tr('未联网','Offline');
    }else if(failed){
      title=tr('离线准备中断','Offline setup interrupted');
      notice=errors[error]||errors.network;hint=tr('可重试','Retry');tone='warn';
    }else if(done){
      hint=percent;
    }
    const current=!!waiting && waiting===version(state.version);
    if(waiting&&!current)hint=tr('有更新','Update');
    const prepareLabel=preparing?tr('正在保存…','Saving…'):installing?tr('准备中…','Setting up…'):
      failed?tr('重试','Retry'):done?tr('继续下载','Continue download'):tr('下载资料','Download');
    return {bundled,supported,online,ready,version:version(state.version),waiting,title,summary,notice,tone,hint,
      percent,fraction,saved:bytes(saved),size:bytes(size),remaining:bytes(remaining),done,total,failed,
      current,openLatest:!!waiting&&!current&&online,
      showPrepare:supported&&!ready,prepare:supported&&online&&!ready&&!busy,
      check:supported&&online&&!busy&&!waiting,install:supported&&!!state.installable&&!busy,
      prepareLabel,checkLabel:checking?tr('正在检查…','Checking…'):ready&&failed?tr('重试检查','Retry check'):tr('检查更新','Check for updates')};
  }

  let job='',paint,installed=false,requested=false;
  if(typeof window!=='undefined')window.addEventListener('appinstalled',()=>{
    installed=true;requested=false;paint?.();
  });
  function entry(){
    const en=language(),state=describe(window.Offline?.status(),en,job);
    return [entries[en?1:0],open,state.hint];
  }
  function open(){
    const api=window.Offline,en=language(),tr=(zh,english)=>en?english:zh;
    const app=window.matchMedia?.('(display-mode: standalone)');
    const action=(id,name,text='')=>'<button type="button" id="'+id+'">'+icon(name)+'<span>'+text+'</span></button>';
    modal(tr('离线使用','Use offline'),
      '<div id="offlinePanel" translate="no">'+
        '<div class="ofHead"><i id="ofMark" aria-hidden="true"></i>'+
          '<strong id="ofTitle" role="status"></strong><small id="ofNetwork" role="status"></small></div>'+
        '<p id="ofSummary"></p>'+
        '<div id="ofMeter">'+
          '<div class="ofReadout"><span id="ofBytes"></span><span id="ofCount"></span><strong id="ofPercent"></strong></div>'+
          '<div id="ofProgress" role="progressbar" aria-label="'+tr('离线资料进度','Offline files saved')+'" aria-valuemin="0" aria-valuemax="100"><i></i></div>'+
        '</div>'+
        '<p id="ofNotice" role="status" hidden></p>'+
        '<div id="ofActions" class="ofRow"><span id="ofRemaining"></span>'+action('ofPrepare','save')+'</div>'+
        '<div id="ofDevice" class="ofLine"><div class="ofRow"><b id="ofDeviceTitle"></b>'+
          action('ofInstall','plus',tr('安装应用','Install app'))+action('ofHow','down',tr('如何安装','How to install'))+'</div>'+
          '<p id="ofGuide" hidden>'+tr('在浏览器的菜单或“分享”中选择“安装应用”或“添加到主屏幕”。如果没有这些选项，仍可在浏览器中使用已保存的离线资料。',
          'Look for Install app or Add to Home Screen in the browser menu or Share sheet. Saved offline files also work in the browser.')+'</p>'+
          '<p id="ofInstallStatus" role="status" hidden></p></div>'+
        '<div id="ofRelease" class="ofLine"><div class="ofRow"><span id="ofVersion"></span>'+
          action('ofCheck','refresh')+'<b id="ofPending" hidden></b></div>'+
          '<p id="ofUpdate" role="status" hidden></p>'+
          '<a id="ofLatest" href="./latest.html" target="_blank" rel="noopener noreferrer" hidden>'+
            tr('在新标签页打开最新版','Open latest in a new tab')+icon('right')+'</a></div>'+
      '</div>');
    dialog.classList.add('offlineDialog');
    const root=$('offlinePanel'),prepare=$('ofPrepare'),check=$('ofCheck'),install=$('ofInstall');
    const how=$('ofHow'),guide=$('ofGuide'),progress=$('ofProgress');
    how.setAttribute('aria-controls',guide.id);how.setAttribute('aria-expanded','false');
    prepare.className='primary';
    how.onclick=()=>{
      guide.hidden=!guide.hidden;how.setAttribute('aria-expanded',String(!guide.hidden));
      if(!guide.hidden)Motion.reveal?.(guide);
    };
    let previous='',installText='',checkText='',failedJob='';
    const text=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
    const message=(id,value)=>{
      const el=$(id),changed=el.textContent!==value;
      text(el,value);el.hidden=!value;
      if(changed&&value&&previous)Motion.reveal?.(el);
    };
    function refresh(){
      if(!root.isConnected||!dialog.open)return;
      const state=api?.status()||{},m=describe(state,en,job);
      const standalone=app?.matches||navigator.standalone===true;
      const isInstalled=standalone||installed;
      const model=m.tone+'/'+m.title;
      if(previous!==model){
        root.dataset.tone=m.tone;
        $('ofMark').innerHTML=icon(m.tone==='ready'?'check':m.tone==='warn'?'help':'archive');
        text($('ofTitle'),m.title);
        if(previous)Motion.reveal?.($('ofTitle'));
      }
      const network=$('ofNetwork');
      network.hidden=m.bundled;network.dataset.online=String(m.online);
      text(network,m.online?tr('在线','Online'):tr('离线','Offline'));
      text($('ofSummary'),m.summary);
      $('ofMeter').hidden=!m.supported;
      const readout=m.done+' / '+m.total+tr(' 个文件',' files');
      text($('ofBytes'),m.saved+' / '+m.size);text($('ofCount'),readout);text($('ofPercent'),m.percent);
      progress.firstElementChild.style.transform='scaleX('+m.fraction+')';
      progress.setAttribute('aria-valuenow',String(parseInt(m.percent,10)));
      progress.setAttribute('aria-valuetext',m.percent+' · '+readout+' · '+m.saved+' / '+m.size);
      $('ofNotice').classList.toggle('ofWarn',!!failedJob||m.failed);
      message('ofNotice',failedJob||m.notice);
      $('ofActions').hidden=!m.showPrepare;
      text($('ofRemaining'),tr('剩余 ','Remaining ')+m.remaining);
      text(prepare.lastElementChild,m.prepareLabel);
      prepare.disabled=!m.prepare;
      $('ofDevice').hidden=!m.supported;
      text($('ofDeviceTitle'),isInstalled?tr('已安装到设备','App installed'):tr('桌面与主屏幕','Desktop & Home Screen'));
      const prompting=job==='install';
      install.hidden=isInstalled||!state.installable&&!prompting;
      install.className=m.ready?'primary':'outlined';install.disabled=!m.install;
      how.hidden=isInstalled||!!state.installable||prompting;
      if(how.hidden){guide.hidden=true;how.setAttribute('aria-expanded','false');}
      message('ofInstallStatus',isInstalled?'':prompting?tr('请在浏览器中确认。','Confirm in your browser.'):
        requested?tr('已确认，安装由浏览器完成。','Accepted. Your browser will finish installing the app.'):installText);
      const release=m.version||document.querySelector('meta[name=version]')?.content||'';
      $('ofRelease').hidden=!m.supported&&!release;
      text($('ofVersion'),'KeyMidi SF2'+(release?' · '+(/^\d/.test(release)?'v':'')+release:''));
      check.hidden=!m.supported||!!m.waiting;
      check.disabled=!m.check;
      text(check.lastElementChild,m.checkLabel);
      const pending=$('ofPending');pending.hidden=!m.waiting;
      $('ofLatest').hidden=!m.openLatest;
      text(pending,m.current?tr('已打开最新版','Latest open'):m.waiting?m.waiting+tr(' 待启用',' pending'):'');
      message('ofUpdate',m.current?tr('当前页面已是新版。保存工作并关闭所有 KeyMidi 窗口后，常规入口也会使用新版。',
        'This tab is up to date. Save your work and close all KeyMidi windows to update the main shortcut.'):
        m.waiting?tr('保存工程后，关闭所有 KeyMidi 标签页和应用窗口。下次打开时会启用新版本。',
        'Save your work and close all KeyMidi tabs and windows. The next launch will use the new version.'):
        m.failed||!m.supported||!m.online?'':checkText);
      previous=model;
    }
    async function run(name){
      if(job||!api||!root.isConnected||!dialog.open||!describe(api.status(),en)[name])return;
      if(name==='install'&&(install.hidden||installed))return;
      job=name;failedJob='';checkText='';installText='';
      refresh();
      try{
        // Keep install() in this exact click task so the browser can ask
        // for confirmation using the original transient user activation.
        const result=await api[name]();
        if(name==='install'){
          requested=!!result&&!installed;
          if(!result)installText=tr('未安装。可稍后从浏览器菜单操作。','Not installed. You can try again from the browser menu.');
        }
        if(name==='check'&&!result?.waiting&&!result?.error)checkText=tr('检查完成，暂未发现更新。','No update found.');
      }catch{
        failedJob=tr('操作没有完成，请重试。','The action did not finish. Please retry.');
      }finally{
        job='';paint?.();
      }
    }
    prepare.onclick=()=>run('prepare');check.onclick=()=>run('check');install.onclick=()=>run('install');
    paint=refresh;
    const unsubscribe=api?.subscribe(refresh);
    if(!api)refresh();
    app?.addEventListener?.('change',refresh);
    disposeModal(root,()=>{
      unsubscribe?.();app?.removeEventListener?.('change',refresh);
      if(paint===refresh)paint=null;
    });
  }
  return {entry,describe,bytes,open};
})();
if(typeof module!=='undefined')module.exports=OfflinePanel;
