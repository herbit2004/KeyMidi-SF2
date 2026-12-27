'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const assert=(v,m)=>{if(!v)throw Error(m);};
  const drafts=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    setItem:(key,value)=>drafts.set(key,value),getItem:key=>drafts.get(key)||null,removeItem:key=>drafts.delete(key)
  }});
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;audio.limiter.connect(silent).connect(ctx.destination);
  const key=(code,mods={})=>document.body.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,...mods}));
  const db=LocalProjects.db;
  const readyWhen=async(pred,msg)=>{
    for(let i=0;i<150;i++){if(pred())return;await wait(20);}
    throw Error(msg+' · '+($('shelfHint')?.textContent||$('localMessage')?.textContent||''));
  };
  const select=(q,text)=>{
    const el=$$(q).find(b=>(b.querySelector('span')?.textContent??b.textContent)===I18n.t(text));
    assert(el,'缺少 '+text);el.click();
  };
  try{
    assert(typeof testDBName==='string' && testDBName.startsWith('keymidi-qa-') && testDB,'隔离数据库不可用');
    await db.database();
    const p=Project.create();p.title='测试工程';
    p.tracks[0].notes.push({midiNote:60,startTime:0,endTime:2,velocity:101});
    loadProject(p);await frame();
    $('save').click();select('#quick button','保存本地版本…');
    $('revisionNote').value='第一版';$('saveLocal').requestSubmit();
    await readyWhen(()=>!dialog.open,'保存工程');
    const work=s.documentRef.work;
    assert(work && (await db.get('works',work)).history.length===1,'写入工程及索引');
    s.p.bpm=95;s.commit();
    await LocalProjects.save('修改速度');
    const second=await db.get('works',work);
    assert(second.history[0].label==='修改速度' && second.history.length===2,'历史顺序');
    $('project').click();select('#menu button','本地工程库…');
    await readyWhen(()=>$('localList')?.children.length,'工程列表');
    $('localSearch').value='missing';$('localSearch').dispatchEvent(new Event('input'));
    await Promise.resolve();
    assert($('localList').textContent.includes(I18n.t('没有匹配的结果')),'过滤');
    $('localSearch').value='';$('localSearch').dispatchEvent(new Event('input'));
    await Promise.resolve();
    select('#localList button','版本历史 2');
    await readyWhen(()=>$('localList')?.textContent.includes('第一版'),'打开历史');
    s.p.bpm=108;s.commit();
    select('#localList button','恢复为新版');
    await readyWhen(()=>!dialog.open && s.p.bpm===120,'旧版恢复');
    const history=(await db.get('works',work)).history;
    assert(history.length===4 && JSON.parse((await db.get('bodies',history[1].id)).text).bpm===108,'保留恢复前的编辑');
    report('本地版本与搜索 · 重开历史 · 保留恢复前编辑 · 恢复为新版');
    await LocalProjects.save('分支副本',true);
    assert(work!==s.documentRef.work && (await db.list('works')).length===2,'同名工程隔离');
    await LocalProjects.open();select('#localList button','归档');
    await readyWhen(()=>$('localList')?.querySelectorAll('.shelfRow').length===1,'归档');
    select('.shelfTools button','已归档');
    await readyWhen(()=>$('localList')?.textContent.includes(I18n.t('移回')),'查看归档');
    select('#localList button','移回');
    await readyWhen(()=>$('localList')?.textContent.includes(I18n.t('没有已归档的工程。')),'取消归档');
    dialog.close();
    const concurrent=new ProjectVault(indexedDB);
    await Promise.all([db.save(work,ProjectVault.describe(s.p,projectData(true)),projectData(true),'窗口一'),
      concurrent.save(work,ProjectVault.describe(s.p,projectData(true)),projectData(true),'窗口二')]);
    await concurrent.close();
    assert((await db.get('works',work)).history.length===6,'多窗口版本不能相互覆盖');
    report('另存副本 · 归档与移回 · 双连接并发保存均保留');
    const raw=layerFixture(),fa=new File([raw],'Same.sf2'),fb=new File([layerFixture({tones:[300,600]})],'Same.sf2');
    await importBanks([fa],{quiet:true});const fontA=audio.font;
    await importBanks([fb],{quiet:true});const fontB=audio.font;
    assert(fontA.id!==fontB.id && fontA.sourceFile,'载入同名异库');
    const project=Project.create();project.tracks=[Project.track('0:4',0,{notes:p.tracks[0].notes.slice()})];
    bindBank(project.tracks[0],fontA);loadProject(project);
    await LocalProjects.save('含音色',false,true);
    await LocalProjects.remember(fontB,true);await LocalProjects.remember(fontA,true);
    assert((await db.list('fonts')).length===2,'去重和保留同名异库');
    const blob=projectData(true);
    audio.dropBank(fontA);audio.dropBank(fontB);
    await db.close();await LocalProjects.openRaw(JSON.parse(blob));
    assert(fontFor('0:4',s.current)?.id===fontA.id && !audio.banks.has(fontB.id),'重连仅载入所需文件');
    const cached=audio.banks.get(fontA.id);audio.dropBank(cached);
    await db.storeBank(fontA,fb);
    await LocalProjects.openRaw(JSON.parse(blob));
    assert(needsBank(s.current) && !audio.banks.has(fontA.id),'不匹配的文件禁止自动连接');
    await LocalProjects.remember(fontA,true);
    report('原始 SF2 持久化、同名隔离、按需重连、内容不一致时拒绝误接');
    s.p.bpm=113;s.commit();
    await wait(690);
    const latest=await db.recent();assert(JSON.parse(latest.text).bpm===113,'自动草稿');
    loadProject(Project.create());drafts.clear();
    assert(await LocalProjects.recover() && s.p.bpm===113 && !needsBank(s.current),'数据库自动恢复');
    const closing=LocalProjects.recover();s.p.bpm=125;s.commit();
    assert(!(await closing) && s.p.bpm===125,'恢复不能覆盖新编辑');
    await db.removeBank(fontA.id);assert(!(await db.get('files',fontA.id)) && (await db.list('fonts')).length===1,'只移除指定副本');
    const blocked=new ProjectVault(null);
    let error;try{await blocked.list('drafts');}catch(e){error=e;}
    assert(error && ProjectVault.message(error).includes('JSON'),'禁用存储降级');
    report('自动草稿与恢复、编辑优先、定向移除音色、禁用存储提示');
  }finally{
    clearTimeout(draftTimer);savedDraft=true;
    await db.close();
    if(typeof testDBName==='string' && testDBName.startsWith('keymidi-qa-'))await new Promise((resolve,reject)=>{
      const req=testDB.deleteDatabase(testDBName);
      req.onsuccess=resolve;req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('测试库仍被占用'));
    });
  }
};
