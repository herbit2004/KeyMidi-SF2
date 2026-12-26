'use strict';

window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const assert=(v,m)=>{if(!v)throw Error(m);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const until=async(fn,label)=>{
    for(let i=0;i<400;i++){if(fn())return;await wait(20);}
    throw Error(label+' · '+($('packInfo')?.textContent||$('compareTotals')?.textContent||$('shelfHint')?.textContent||''));
  };
  const key=(code,mods={},target=document.body,type='keydown')=>target.dispatchEvent(
    new KeyboardEvent(type,{code,bubbles:true,cancelable:true,...mods}));
  const pick=(parent,label)=>{
    const b=$$(parent+' button').find(b=>b.firstElementChild?.textContent===I18n.t(label)||b.textContent===I18n.t(label));
    assert(b,'找不到按钮 '+label);b.click();
  };
  const db=LocalProjects.db,host=window.frameElement,styles=host.style.cssText;
  const narrow=async()=>{
    host.style.width='360px';host.style.height='640px';await paint();
    assert(dialog.scrollWidth<=dialog.clientWidth+1,'窄屏横向溢出 '+dialog.scrollWidth+' > '+dialog.clientWidth);
    host.style.cssText=styles;await paint();
  };
  const storage=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)
  }});
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const mute=ctx.createGain();mute.gain.value=0;audio.limiter.connect(mute).connect(ctx.destination);
  const click=HTMLAnchorElement.prototype.click;
  const downloads=[];
  HTMLAnchorElement.prototype.click=function(){
    if(this.download?.endsWith('.keymidi.zip') && this.href.startsWith('blob:'))downloads.push(fetch(this.href).then(r=>r.blob()));
    else throw Error('非预期下载');
  };
  try{
    assert(testDBName.startsWith('keymidi-qa-') && testDB,'隔离存储');
    await db.database();
    const p=Project.create();p.title='Local <Pack>';
    p.tracks[0].notes.push({midiNote:60,startTime:0,endTime:1,velocity:80});
    loadProject(p);await paint();
    const first=await LocalProjects.save('One');
    s.current.notes[0].velocity=93;s.p.bpm=92;
    s.current.events.push({beat:1,number:7,value:75,type:'cc'});s.commit();
    const work=await LocalProjects.save('Two');
    const snapshot=s.snapshot().data,versions=work.history.length;
    await LocalProjects.open('works',work);
    const row=$$('#localList .shelfRow').at(-1);
    row.querySelector('button').click();
    await until(()=>$('compareRows')?.querySelector('details'),'历史对比');
    assert($('compareFrom').value===first.history[0].id && !$('compareTo').value,'默认版本');
    assert($('compareRows').textContent.includes('92') && $('compareTotals').querySelector('.revEdit').textContent==='~1','音符与速度差异');
    $('compareRows').querySelector('summary').click();await paint();
    assert($('compareRows').textContent.includes('93') && $('compareRows').textContent.includes('CC7'),'力度和控制器明细');
    await narrow();
    $('compareTo').value=work.history[0].id;$('compareTo').dispatchEvent(new Event('change'));
    $('swapCompare').click();await until(()=>$('compareRows').getAttribute('aria-busy')!=='true','对调版本');
    assert($('compareTo').value===first.history[0].id && $('compareFrom').value===work.history[0].id,'左右切换');
    $('compareTo').value=$('compareFrom').value;$('compareTo').dispatchEvent(new Event('change'));
    await until(()=>$('compareRows').querySelector('.shelfEmpty'),'同版无差异');
    $('backToHistory').click();await until(()=>$('localList')?.children.length,'返回版本历史');dialog.close();
    assert(snapshot===s.snapshot().data && (await db.get('works',work.id)).history.length===versions,'比较不可更改版本或编辑');
    report('当前编辑与历史版本 · 任意两版互换 · 音符 / 控制器 / 速度明细 · 返回历史');
    $('mapping').click();pick('#menu','自定义快捷键…');
    const bind=id=>document.querySelector('[data-bind="'+id+'"]');
    const duplicate=bind('duplicate');duplicate.click();
    key('KeyC',{ctrlKey:true},duplicate);
    assert($('shortcutInfo').classList.contains('keyConflict') && $('shortcutInfo').textContent.includes(I18n.t('复制')),'键位冲突');
    key('KeyZ',{},duplicate);
    assert($('shortcutInfo').classList.contains('keyConflict') && duplicate.classList.contains('listening'),'弹奏键保留');
    key('KeyD',{altKey:true,shiftKey:true},duplicate);
    assert(duplicate.classList.contains('keyChanged'),'按键捕获');
    bind('metronome').click();$('shortcutMod').value='';$('shortcutMod').onchange();
    $('shortcutCode').value='F9';$('shortcutSet').click();
    bind('save').click();key('Escape',{},bind('save'));
    assert(dialog.open && $('shortcutEntry').hidden,'Esc 只退出捕获');
    await narrow();$('shortcutSave').click();await paint();
    assert(Shortcuts.shortcut('metronome')==='F9' && storage.get('keymidi.sf2.shortcuts.v1').includes('Alt+Shift+KeyD'),'保存设置');
    const beforeClick=s.metronome;key('F9');assert(s.metronome!==beforeClick,'触控设定快捷键');key('F9');
    key('KeyA',{metaKey:true});assert(s.selected.size===1,'全选');
    key('KeyD',{ctrlKey:true});assert(s.current.notes.length===1,'原绑定已释放');
    key('KeyD',{altKey:true,shiftKey:true});assert(s.current.notes.length===2,'新绑定执行');
    key('KeyZ',{metaKey:true});assert(s.current.notes.length===1,'撤销');
    key('KeyY',{ctrlKey:true});assert(s.current.notes.length===2,'重做别名');
    key('KeyZ',{ctrlKey:true});
    key('KeyZ');assert(s.live.size,'弹奏未受影响');key('KeyZ',{},document.body,'keyup');
    testView('clips');await Motion.settled();key('KeyA',{ctrlKey:true});
    assert(Arrangement.action('duplicate')?.enabled,'片段全选');
    key('KeyD',{altKey:true,shiftKey:true});assert(s.current.notes.length===2,'片段视图使用相同快捷键');
    testView('clips');await Motion.settled();
    const suffix=Shortcuts.shortcut('duplicate');
    assert($('clipRepeat').title.includes(suffix),'工具提示已更新');
    Shortcuts.open();$('shortcutReset').click();$('shortcutCancel').click();
    assert(Shortcuts.shortcut('duplicate')===suffix,'取消保存');
    Shortcuts.open();$('shortcutReset').click();$('shortcutSave').click();
    assert(Shortcuts.match({code:'KeyD',ctrlKey:true})==='duplicate' && !Shortcuts.shortcut('metronome'),'恢复默认');
    report('快捷键冲突与演奏保留 · 触控分配 · 片段与音符双视图 · 提示 / 取消 / 默认');
    const sound=new File([layerFixture()],'Local <Bank>.sf2');
    await importBanks([sound],{quiet:true});const bank=audio.font;
    const project=Project.create();project.title='Packed';
    project.tracks=[Project.track('0:4',0,{notes:[{midiNote:60,startTime:0,endTime:2,velocity:105}]})];
    bindBank(project.tracks[0],bank);loadProject(project);await paint();
    const raw=projectData(true);
    $('save').click();pick('#quick','便携工程包…');
    await until(()=>$('packGo') && !$('packGo').disabled,'打包清单');
    assert($('packFiles').textContent.includes(sound.name) && !$('packFiles').querySelector('bank'),'文件名按文本展示');
    await narrow();$('packGo').click();await until(()=>downloads.length===1,'ZIP 下载');
    const blob=await downloads[0],archive=await PortableZip.inspect(blob);
    assert(archive.assets.length===1 && archive.assets[0].entry,'原件已装入');
    const original=s.snapshot().data,bytes=new Uint8Array(await blob.arrayBuffer());
    bytes[archive.assets[0].entry.end-1]^=1;
    await Portable.importZip(new File([bytes],'Corrupted.zip'));$('packGo').click();
    await until(()=>$('packInfo')?.classList.contains('packError'),'阻止篡改');
    assert(s.snapshot().data===original && !(await db.get('files',bank.id)),'篡改不能替换工程或写缓存');dialog.close();
    loadProject(Project.create());audio.dropBank(bank);
    const incomplete=await PortableZip.pack(raw,PortableZip.required(JSON.parse(raw)));
    await Portable.importZip(incomplete);
    assert($('packFiles').querySelector('.packMissing'),'报告缺失原件');
    $('packGo').click();await until(()=>!dialog.open,'缺件副本');
    assert(needsBank(s.current) && !s.documentRef.work,'缺件保留绑定');
    await importFiles([new File([blob],'Project.keymidi.zip')]);
    assert(!$('packKeep').checked,'默认不缓存');$('packKeep').click();$('packGo').click();
    await until(()=>!dialog.open,'导入 ZIP');await paint();
    assert(s.current.fontId===bank.id && !needsBank(s.current) && (await db.get('files',bank.id))?.blob,'还原缓存');
    audio.dropBank(audio.banks.get(bank.id));await LocalProjects.openRaw(JSON.parse(raw));
    assert(!needsBank(s.current),'JSON 按指纹重连缓存');
    report('可编辑 ZIP · 自选音色 · 缺件与篡改 · 按内容重连 · 原件缓存再打开');
    if(typeof ReferenceTrack!=='undefined'){
      const frames=8000,source=new File([AudioFile.header(frames,16000,1,16),new Uint8Array(frames*2)],'Local.wav',{type:'audio/wav'});
      const asset=ReferenceTrack.register(await ReferenceTrack.prepare(source));
      s.p.reference={...asset.descriptor,offset:.125};s.commit();
      await Portable.open();assert($('packRef') && !$('packRef').checked,'参考音频默认不打包');
      $('packGo').click();await until(()=>downloads.length===2,'仅链接音频');
      const linked=await PortableZip.inspect(await downloads[1]);
      assert(linked.project.reference.offset===.125 && !linked.assets.find(a=>a.kind==='audio').entry,'引用与偏移');
      await Portable.open();$('packRef').click();$('packGo').click();await until(()=>downloads.length===3,'显式加入音频');
      const consent=await downloads[2];
      assert((await PortableZip.inspect(consent)).assets.find(a=>a.kind==='audio').entry,'原件装入');
      await Portable.importZip(consent);$('packKeep').click();$('packGo').click();
      await until(()=>!dialog.open,'参考音频打开');assert(ReferenceTrack.file()?.size===source.size,'参考音频已连接');
      assert((await db.references()).some(r=>r.id===asset.descriptor.id),'音频缓存可管理');
      report('参考音轨 · 默认只存链接 · 显式打包与还原 · 本机副本可管理');
    }
  }finally{
    HTMLAnchorElement.prototype.click=click;
    if(dialog.open)dialog.close();host.style.cssText=styles;
    clearTimeout(draftTimer);savedDraft=true;
    await db.close();
    if(typeof testDBName==='string' && testDBName.startsWith('keymidi-qa-'))await new Promise((resolve,reject)=>{
      const req=testDB.deleteDatabase(testDBName);
      req.onsuccess=resolve;req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('测试库仍被占用'));
    });
  }
};
