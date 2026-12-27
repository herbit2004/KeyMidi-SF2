'use strict';

// The browser shelf is optional. Opening a portable JSON never inherits an
// external project's local ID, even when the title happens to match.
const LocalProjects=(()=>{
  let factory;
  try{factory=window.indexedDB;}catch{}
  const db=new ProjectVault(factory);
  const id=ProjectVault.key,detail=ProjectVault.describe,message=ProjectVault.message;
  const fallbackKey='keymidi.sf2.draft';
  const date=(n,lang=typeof I18n==='undefined'?'zh-CN':I18n.lang)=>new Date(n).toLocaleString(lang,
    {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  const size=n=>n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(1)+' MB';
  const summary=row=>row.tracks+' 轨 · '+row.notes+' 音符 · '+size(row.bytes);
  let request=0;
  function draft(text){
    if(s.documentRef.syncBranch)return Promise.resolve();
    const ref=s.documentRef;
    ref.draft??='draft-'+id();
    const meta=detail(s.p,text),key=ref.draft,work=ref.work;
    let fallback=false;
    try{
      localStorage.setItem(fallbackKey,text);fallback=true;
      localStorage.setItem(fallbackKey+'.ref',JSON.stringify({key,work,when:meta.when}));
    }catch{}
    return db.draft(key,work,meta,text).catch(err=>{
      if(!fallback && ref===s.documentRef){
        savedDraft=false;toast(message(err));
      }
    });
  }
  async function latest(){
    let recent;
    try{recent=await db.recent();}catch{}
    let fallback;
    try{
      const text=getDraft();
      if(text){
        const raw=JSON.parse(text),when=Date.parse(raw.timestamp)||0;
        let ref;
        try{ref=JSON.parse(localStorage.getItem(fallbackKey+'.ref'));}catch{}
        fallback={text,when,project:Math.abs((ref?.when||0)-when)<1000?ref?.work:null};
      }
    }catch{}
    return !recent || (fallback && fallback.when>recent.when)?fallback:recent;
  }
  const external=font=>font && font!==audio.builtin && font.id!=='ensemble';
  async function remember(font,silent=false){
    try{
      if(font && !external(font))return true;
      if(!font.sourceFile || !font.id.startsWith('sf-'))throw Error('此音色无法核对原文件，请通过 HTTPS 或本机版重新载入');
      const buffer=await font.sourceFile.arrayBuffer();
      if(await bankIdentity(buffer)!==font.id)throw Error('音色文件已改变，请重新载入');
      await db.storeBank(font,new Blob([buffer]));
      if(!silent)toast('已保存到本机 · '+font.filename);
      return true;
    }catch(e){if(silent)throw e;toast(message(e));return false;}
  }
  async function loadBank(key){
    if(audio.banks.has(key))return audio.banks.get(key);
    const meta=await db.get('fonts',key);
    if(!meta)return null;
    const stored=await db.get('files',key);
    if(!stored?.blob)throw Error('音色数据缺失');
    const job=BankLoader.start(meta.filename);
    try{
      const buffer=await BankLoader.read(stored.blob,job);
      if(!job.current())return null;
      job.set('核对本机音色…');
      if(await bankIdentity(buffer)!==key)throw Error('文件内容不符，已跳过 '+meta.filename);
      if(!job.current())return null;
      const font=await BankLoader.parse(buffer,job);
      if(!job.current())return null;
      font.id=key;font.sourceFile=stored.blob;
      audio.banks.set(key,font);
      return font;
    }finally{job.end();}
  }
  async function openRaw(raw,{title,work,quiet=false,allowed=()=>true}={}){
    return openParsed(Project.parse(raw,title),raw.fx,{work,quiet,allowed});
  }
  async function openParsed(p,fx,{work,quiet=false,allowed=()=>true}={}){
    const origin=s.last;
    if(allowed() && Ensemble.needs(p))await Ensemble.load();
    const refs=[...new Set(p.tracks.map(t=>t.fontId).filter(k=>k?.startsWith('sf-') && !audio.banks.has(k)))];
    const notes=[];
    for(const key of refs){
      if(!allowed())return false;
      try{if(factory)await loadBank(key);}catch(err){notes.push(message(err));}
    }
    if(factory && p.reference && allowed() && typeof Portable!=='undefined'){
      try{await Portable.restoreReference(p,()=>allowed() && origin===s.last && !s.recording);}
      catch(err){notes.push(message(err));}
    }
    if(s.recording || !allowed() || origin!==s.last)return false;
    loadProject(p,fx,notes,{work});
    if(quiet){savedDraft=true;clearTimeout(draftTimer);}
    return true;
  }
  async function recover(manual=false,allowed=()=>true){
    const at=s.last;
    const ok=()=>at===s.last && allowed() && !s.recording && (manual || (!dialog.open && !s.running && !s.live.size));
    try{
      const data=await latest();
      if(!data?.text){if(manual)toast('还没有可恢复的草稿');return false;}
      if(!ok())return false;
      const raw=JSON.parse(data.text);
      const loaded=await openRaw(raw,{work:data.project,quiet:true,allowed:ok});
      if(loaded && !s.p.tracks.some(needsBank))toast('已恢复草稿 · '+s.p.title);
      return loaded;
    }catch(e){toast('草稿无法恢复 · '+message(e));return false;}
  }
  async function save(label='',fork=false,include=false){
    if(s.recording)throw Error('请先结束录制');
    const ref=s.documentRef;
    const text=projectData(true),info=detail(s.p,text);
    if(include){
      const fonts=new Set(s.p.tracks.map(t=>fontFor(t.patch,t)).filter(external));
      for(const f of fonts)await remember(f,true);
    }
    const work=await db.save(fork?null:ref.work,info,text,label);
    if(ref===s.documentRef){
      ref.work=work.id;
      if(!s.recording)await draft(projectData(true));
    }
    return work;
  }
  function saveDialog(fork=false){
    if(s.recording)return toast('请先结束录音');
    const more=!!s.documentRef.work,hasFonts=s.p.tracks.some(t=>external(fontFor(t.patch,t)));
    const defaultTitle=s.p.title==='未命名工程' || (s.documentRef.song && Catalog.hasOriginalTitle());
    modal('保存本地版本','<form id="saveLocal"><h3'+(defaultTitle?'':' translate="no"')+'>'+esc(s.p.title)+'</h3>'+
      '<label>版本备注<input type="text" maxlength="64" id="revisionNote" placeholder="可留空"></label>'+
      (more?'<label>另存为独立工程<input type="checkbox" id="asCopy" '+(fork?'checked':'')+'></label>':'')+
      (hasFonts?'<label>同时保存已使用的外部音色库<input type="checkbox" id="keepFonts"></label>':'')+
      '<p id="localMessage">此版本只保存在当前浏览器。重要工程请同时导出 JSON 并保留原始音色文件。</p>'+
      '<div class="buttons"><button id="saveCancel" type="button">取消</button><button class="primary" id="saveRevision">保存版本</button></div></form>');
    const form=$('saveLocal'),info=$('localMessage'),button=$('saveRevision');
    $('saveCancel').onclick=()=>dialog.close();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(button.disabled)return;
      button.disabled=true;info.textContent='正在保存…';
      try{
        const work=await save($('revisionNote').value.trim(),!!$('asCopy')?.checked,!!$('keepFonts')?.checked);
        if(form.isConnected)dialog.close();
        toast('本机已保存 · '+work.title+' · 第 '+work.history.length+' 版');
      }catch(e){button.disabled=false;info.textContent=message(e);}
    };
    $('revisionNote').focus();
  }
  async function open(tab='works',work=null){
    if(s.recording)return toast('请先结束录音');
    const ticket=++request;
    modal(work?'版本历史':'本地工程库','<div id="projectShelf">'+
      '<div class="row shelfTools">'+(work?'<button id="backToWorks">‹ 所有工程</button><b translate="no">'+esc(work.title)+'</b>':
      [['works','工程'],['drafts','自动草稿'],['fonts','音色库'],['archive','已归档']].map(([k,v])=>
        '<button data-tab="'+k+'" class="'+(k===tab?'on':'')+'">'+v+'</button>').join(''))+
      '<span class="spacer"></span><button id="storeVersion">'+icon('plus')+'保存版本</button></div>'+
      '<input type="search" id="localSearch" aria-label="搜索本地内容" placeholder="搜索名称或版本备注">'+
      '<div id="localList"></div><p id="shelfHint" role="status">正在读取…</p></div>',true);
    const list=$('localList'),info=$('shelfHint'),filter=$('localSearch');
    if(!work){
      const link=document.createElement('button');
      link.className='shelfCloud';link.textContent=Catalog.label;
      link.onclick=()=>Catalog.open();dialog.firstElementChild.insertBefore(link,$('close'));
    }
    const current=()=>ticket===request && list.isConnected && dialog.open;
    $('storeVersion').onclick=()=>saveDialog();
    if(work)$('backToWorks').onclick=()=>open(tab);
    else for(const b of $$('.shelfTools [data-tab]'))b.onclick=()=>open(b.dataset.tab);
    function row(name,description,generated=false){
      const el=document.createElement('div');el.className='shelfRow';
      el.innerHTML='<div><b'+(generated?'':' translate="no"')+' title="'+esc(name)+'">'+esc(name)+'</b><small>'+esc(description)+'</small></div>';
      list.append(el);return el;
    }
    function button(el,name,action,main=false){
      const b=document.createElement('button');
      b.textContent=name;if(main)b.className='shelfPrimary';
      b.onclick=async()=>{
        if(!current() || list.inert)return;
        list.inert=true;
        try{await action();}catch(e){info.textContent=message(e);}
        finally{list.inert=false;}
      };
      el.append(b);
    }
    async function read(item,owner,restore=false){
      const found=await db.get('bodies',item.id);
      if(!found?.text)throw Error('版本内容不存在');
      const raw=JSON.parse(found.text);
      if(!current())return;
      if(restore){
        const p=Project.parse(raw);
        if(owner===s.documentRef.work)await save('恢复前的编辑');
        if(!current())return;
        // The generated history label has a stable stored format in both UIs.
        await db.save(owner,detail(p,found.text),found.text,'恢复自 '+date(item.when,'zh-CN'));
      }
      if(await openRaw(raw,{work:owner,allowed:current})){
        dialog.close();
        if(restore && !s.p.tracks.some(needsBank))toast('已恢复为新版本 · '+s.p.title);
      }
    }
    function history(item,i){
      const n=work.history.length-i;
      const el=row('第 '+n+' 版'+(item.label?'　'+item.label:''),date(item.when)+' · '+summary(item),true);
      button(el,'对比',()=>Revisions.open(work,item,()=>open(tab,work)));
      button(el,'打开副本',()=>read(item,null));
      button(el,i===0?'打开':'恢复为新版',()=>read(item,work.id,i>0),true);
    }
    function project(item){
      const el=row(item.title,date(item.when)+' · '+summary(item));
      button(el,item.archived?'移回':'归档',async()=>{
        await db.archive(item.id,!item.archived);
        if(current())open(tab);
      });
      button(el,'版本历史 '+item.history.length,()=>open(tab,item));
      button(el,'打开',()=>read(item.history[0],item.id),true);
    }
    function auto(item){
      const el=row(item.title,date(item.when)+' · '+summary(item));
      button(el,'恢复草稿',()=>read(item,item.project),true);
    }
    function bank(item){
      if(item.kind==='audio'){
        const audioRow=row(item.filename,I18n.t('参考音频')+' · '+size(item.bytes)+' · '+item.id.slice(-8));
        button(audioRow,'移除本机副本',()=>ask('移除本机音频','<p>仅移除本机缓存。原始文件和当前已连接的参考音轨仍可使用。</p>','移除',async()=>{
          try{await db.removeBank(item.id);open('fonts');}catch(e){toast(message(e));}
        }));
        return;
      }
      const el=row(item.filename,item.presets+' 个预设 · '+size(item.bytes)+' · '+item.id.slice(-8));
      button(el,'移除本机副本',async()=>{
        ask('移除本机音色','<p>删除浏览器保存的「'+esc(item.filename)+'」。原始文件和当前加载的音色仍可用，下次打开关联工程需要重新载入。</p>','移除',async()=>{
          try{await db.removeBank(item.id);open('fonts');}catch(e){toast(message(e));}
        });
      });
      button(el,'载入',async()=>{
        const f=await loadBank(item.id);
        if(current() && f){switchBank(f);library('play',s.active,f);}
      },true);
    }
    try{
      const items=work?work.history:(await db.list(tab==='archive'?'works':tab)).filter(d=>
        tab==='archive'?d.archived:!d.archived);
      if(!work && tab==='fonts' && typeof ReferenceTrack!=='undefined')items.push(...await db.references());
      if(!current())return;
      info.textContent=work?'恢复时会新增版本。打开副本可单独编辑。':({
        works:'保存在当前浏览器内。清理网站数据会删除本地内容，请另存 JSON。',
        drafts:'自动保留最近 8 份草稿。手动保存的工程版本单独保留。',
        fonts:'音色文件按内容匹配。可从音色库管理菜单中选择「保存到本机」。',
        archive:'归档不会删除工程或版本，点「移回」即可恢复显示。'
      })[tab];
      const display=work?history:({works:project,archive:project,fonts:bank,drafts:auto})[tab];
      const search=items.map((item,i)=>{
        const revision=work?'第 '+(items.length-i)+' 版':'';
        const fields=[item.title,item.filename,item.label,revision];
        if(typeof I18n!=='undefined'){
          if(work)fields.push(I18n.en(revision));
          if(item.title)fields.push(I18n.en(item.title));
          if(item.label==='恢复前的编辑' || item.label?.startsWith('恢复自 '))fields.push(I18n.en(item.label));
        }
        return fields.join(' ').toLowerCase();
      });
      function render(){
        list.replaceChildren();
        const query=filter.value.trim().toLowerCase();
        items.forEach((item,i)=>{
          if(search[i].includes(query))display(item,i);
        });
        if(!list.children.length)list.innerHTML='<p class="shelfEmpty">'+(query?'没有匹配的结果':work?'没有历史版本':
          ({works:'当前工程尚未存入本机。点「保存版本」开始。',drafts:'弹奏并录制后，会在这里保留草稿。',fonts:'尚未保存外部音色库。内置音色随应用提供。',archive:'没有已归档的工程。'})[tab])+'</p>';
      }
      filter.oninput=render;render();
    }catch(err){if(current())info.textContent=message(err);}
  }
  return {db,available:!!factory,draft,recover,openRaw,openParsed,save,saveDialog,open,remember,loadBank};
})();
