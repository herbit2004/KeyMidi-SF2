'use strict';

I18n.add({
  '参考音频未连接':'Reference missing','便携工程包…':'Portable project…','导出便携工程包':'Export portable project','打开便携工程包':'Open portable project',
  '导入工程、MIDI（含 RMI 与 KAR）、MusicXML、音色库或参考音频':'Import a project, MIDI (including RMI and KAR), MusicXML, a SoundFont or reference audio',
  '请选择音色、参考音频、JSON、MIDI 或工程 ZIP':'Choose a SoundFont, reference audio, JSON, MIDI or a project ZIP.',
  '检查工程包…':'Checking archive…','检查本机文件…':'Checking local files…',
  '打包中…':'Packing files…','检查原件…':'Verifying files…','解码采样…':'Decoding samples…',
  '正在打开工程…':'Opening project…','已生成便携工程包':'Portable project ready',
  '导出 ZIP':'Export ZIP','打开副本':'Open copy','导出缺件包':'Export with gaps','仍然打开':'Open anyway',
  '内置音色随应用提供。':'Built-in sounds come with the app.',
  '请保留原件。分享前请确认自选音色和参考音频的许可。':'Keep your originals. Check the licenses for custom sounds and audio before sharing.',
  '缺失项只保留引用，可稍后重连。':'Missing files keep their links. You can reconnect them later.',
  '从本机补齐':'Locate file','缺少原件':'Missing','仅引用':'Link only','包内':'Included','已连接':'Connected',
  '本机缓存':'Cached','已补齐':'Located','外部音色':'SoundFont','参考音频':'Reference audio',
  '打包参考音频原件':'Include original reference audio','将包中音色和参考音频保存在此浏览器':'Keep sounds and reference audio in this browser',
  '将包中音色保存在此浏览器':'Keep SoundFonts in this browser',
  '可在工程库的「音色库」中移除本机副本。':'Remove copies under SoundFonts in the project library.',
  '未保存缓存，本次仍可使用':'Could not cache files. Available for this session.',
  '移除本机音频':'Remove cached audio','仅移除本机缓存。原始文件和当前已连接的参考音轨仍可使用。':'This removes the browser copy. Your original and the connected track stay available.',
  '工程包目录或文件格式有误':'Invalid project ZIP directory or file format.',
  '文件内容校验失败':'File contents do not match.','工程包超出大小或文件数量限制':'Project ZIP exceeds the file count or size limit.',
  '无法核对音色原件，请用本机版重新载入':'Use the local edition to reload and verify this SoundFont.',
  '此环境无法核对原件，请用本机版打开':'Use the local edition to verify the original files.',
  '浏览器不支持此压缩方式，请改用存储模式':'Compression not supported here. Use a stored ZIP.',
  '需要 KeyMidi 便携工程包':'Choose a KeyMidi portable project ZIP.','工程包 JSON 格式有误':'Invalid project ZIP JSON.',
  '当前工程已改变，请重新打开':'Project changed. Reopen this dialog.',
  '此版本不支持参考音轨':'This version cannot open reference audio.',
  '该音色无法核对，请重新载入原件':'Reload the original SoundFont to verify it.',
  '已选择其他文件':'A different file was selected.','数据校验失败，请核对原件':'Could not verify files. Check the originals.',
  '解压后的大小':'Unpacked size','本机恢复':'Local recovery'
});

const Portable=(()=>{
  actionIcons.set('便携工程包…','archive');
  const t=I18n.t,zip=PortableZip;
  const size=n=>n<1048576?Math.max(1,Math.ceil(n/1024))+' KB':(n/1048576).toFixed(1)+' MB';
  const strong=id=>/^(?:sf|ref)-[0-9a-f]{64}$/.test(id);
  async function cached(id){
    if(!LocalProjects.available || !strong(id))return null;
    try{return (await LocalProjects.db.get('files',id))?.blob||null;}catch{return null;}
  }
  async function restoreReference(p,current){
    if(!p.reference || typeof ReferenceTrack==='undefined' || ReferenceTrack.file(p))return;
    const source=await cached(p.reference.id);
    if(!source || !current())return;
    const asset=await ReferenceTrack.prepare(new File([source],p.reference.name),p.reference);
    if(current())ReferenceTrack.register(asset);
  }
  async function sources(items,p,reading){
    for(const a of items){
      if(a.entry){a.origin='包内';continue;}
      const audioItem=a.kind==='audio';
      if(audioItem && typeof ReferenceTrack!=='undefined')a.blob=ReferenceTrack.file(p);
      if(!audioItem){
        const f=audio.banks.get(a.id);
        if(f && strong(a.id)){
          a.blob=f.sourceFile;
          a.name=zip.title(f.filename)||a.name;
          if(reading)a.connected=true;
        }
      }
      if(a.blob || a.connected){a.origin='已连接';continue;}
      a.blob=await cached(a.id);
      a.origin=a.blob?'本机缓存':'缺少原件';
    }
  }
  function downloadPackage(blob,title){
    const link=document.createElement('a');
    link.download=(zip.title(title).replace(/[\\/:*?"<>|]/g,'_')||'KeyMidi')+'.keymidi.zip';
    link.href=URL.createObjectURL(blob);link.click();
    toast(t('已生成便携工程包'),link);
    setTimeout(()=>URL.revokeObjectURL(link.href),120000);
  }
  async function run(file){
    if(s.recording)return toast('请先结束录制');
    const reading=!!file,doc=s.documentRef,last=s.last;
    modal(reading?'打开便携工程包':'导出便携工程包',
      '<div id="portable"><div id="packBody"></div><div class="packFeedback">'+
      '<progress id="packProgress" max="1"></progress><p role="status" id="packInfo"></p></div>'+
      '<div class="buttons"><button id="packCancel">取消</button><button id="packGo" class="primary" disabled>'+
      t(reading?'打开副本':'导出 ZIP')+'</button></div></div>',true);
    const host=$('portable'),body=$('packBody'),go=$('packGo'),info=$('packInfo'),progress=$('packProgress');
    const controller=new AbortController(),signal=controller.signal;
    const live=()=>!signal.aborted && dialog.open && host.isConnected;
    const guard=()=>{
      if(!live())throw new DOMException('','AbortError');
      if(doc!==s.documentRef || last!==s.last || s.recording)throw Error('当前工程已改变，请重新打开');
    };
    const report=(label,amount,name)=>{
      if(!live())return;
      info.classList.remove('packError');info.textContent=t(label)+(name?' · '+name:'');
      if(typeof amount==='number')progress.value=amount;
      else progress.removeAttribute('value');
    };
    const busy=on=>{go.disabled=on;body.inert=on;progress.hidden=!on;host.setAttribute('aria-busy',String(on));};
    const error=e=>{
      if(!live())return;
      busy(false);info.classList.add('packError');info.textContent=t(e.message||'数据校验失败，请核对原件');
    };
    disposeModal(host,()=>controller.abort());
    $('packCancel').onclick=()=>dialog.close();
    busy(true);report(reading?'检查工程包…':'检查本机文件…');
    let text,p,raw,items;
    try{
      if(reading){
        ({project:p,raw,assets:items}=await zip.inspect(file,{signal}));
        if(raw.reference && typeof ReferenceTrack==='undefined')throw Error('此版本不支持参考音轨');
      }else{
        text=projectData(true);raw=JSON.parse(text);p=raw;items=zip.required(p);
      }
      guard();await sources(items,p,reading);guard();
    }catch(e){error(e);go.disabled=true;return;}
    const jsonSize=new Blob([reading?JSON.stringify(raw):text]).size;
    const audioItem=items.find(a=>a.kind==='audio');
    const initial=!reading && audioItem;
    const row=(kind,name,badge,color='',index='')=>
      '<div class="packRow"'+(color?' style="--tone:'+esc(color)+'"':'')+'>'+icon(kind)+
      '<b translate="no" title="'+esc(name)+'">'+esc(name)+'</b><span class="packState" data-file="'+index+'">'+esc(badge)+'</span></div>';
    body.innerHTML='<div class="packHead"><strong translate="no">'+esc(p.title)+'</strong><output id="packTotal" title="解压后的大小"></output></div>'+
      '<div id="packFiles">'+row('list','project.json',size(jsonSize))+
      items.map((a,i)=>row(a.kind==='font'?'bank':'wave',a.name,'',a.color,i)).join('')+'</div>'+
      (initial?'<label><input id="packRef" type="checkbox">打包参考音频原件</label>':'')+
      (reading && LocalProjects.available?'<label id="packKeepWrap"><input type="checkbox" id="packKeep"><span>'+
      (audioItem?'将包中音色和参考音频保存在此浏览器':'将包中音色保存在此浏览器')+'</span></label>':'')+
      '<p class="packCaution">'+(reading?'内置音色随应用提供。':'请保留原件。分享前请确认自选音色和参考音频的许可。')+'</p>'+
      '<input id="packPicker" type="file" hidden>';
    const states=$$('#packFiles .packState').slice(1),include=$('packRef'),keep=$('packKeep'),picker=$('packPicker');
    const absent=a=>!a.entry && !a.blob && !a.connected;
    const included=a=>reading||a.kind==='font'||include.checked;
    let target=null;
    function refresh(){
      if(include)include.disabled=absent(audioItem);
      if(keep)$('packKeepWrap').hidden=!items.some(a=>a.entry || a.origin==='已补齐');
      let total=jsonSize;
      const missing=items.some(absent);
      for(const [i,a] of items.entries()){
        const node=states[i],lost=absent(a);
        const bytes=a.entry?.length || a.blob?.size || 0;
        node.classList.toggle('packMissing',lost);
        if(included(a) && (!reading||a.entry))total+=bytes;
        node.textContent=lost?t('缺少原件'):!included(a)?t('仅引用'):
          (reading?t(a.origin)+(bytes?' · ':''):'')+(bytes?size(bytes):'');
        if(lost && (strong(a.id)||a.kind==='audio')){
          const b=document.createElement('button');b.innerHTML=icon('open');
          b.title=t('从本机补齐');b.setAttribute('aria-label',b.title+' · '+a.name);
          b.onclick=()=>{
            target=a;picker.accept=a.kind==='font'?'.sf2,.sf3':'audio/*';picker.value='';picker.click();
          };
          node.append(b);
        }
      }
      $('packTotal').textContent=size(total);
      go.textContent=t(missing?(reading?'仍然打开':'导出缺件包'):(reading?'打开副本':'导出 ZIP'));
      info.classList.toggle('packError',missing);
      info.textContent=t(missing?'缺失项只保留引用，可稍后重连。':reading?
        (keep?.checked?'可在工程库的「音色库」中移除本机副本。':''):'内置音色随应用提供。');
    }
    picker.onchange=async()=>{
      const source=picker.files[0],a=target;
      if(!source || !a || !live())return;
      try{
        busy(true);report('检查原件…',0,source.name);
        if(!source.size || source.size>zip.limits[a.kind])throw Error('工程包超出大小或文件数量限制');
        const bytes=new Uint8Array(await source.arrayBuffer());
        const crc=a.id.startsWith('ref-crc-')?AudioFile.checksum(bytes):0;
        await zip.verify(a,bytes,crc);guard();
        a.blob=source;a.origin='已补齐';
        if(a.kind==='font')a.name=zip.title(source.name);
        states[items.indexOf(a)].previousElementSibling.textContent=a.name;
        busy(false);refresh();go.focus();
      }catch(e){error(e);}
    };
    if(include)include.onchange=refresh;
    if(keep)keep.onchange=refresh;
    refresh();busy(false);Motion.reveal?.(body);
    async function openCopy(){
      // Verify and prepare every resource before touching the active bank map,
      // reference player, document or persistent cache.
      const banks=[],notes=[];
      let reference=null;
      for(const [i,a] of items.entries()){
        guard();
        if(absent(a) || a.connected)continue;
        const fraction=i/items.length;
        report('检查原件…',fraction,a.name);
        const stored=a.entry?await zip.readAsset(a,signal):{blob:a.blob};
        guard();
        if(a.kind==='audio'){
          reference=await ReferenceTrack.prepare(new File([stored.blob],a.name),p.reference);
        }else{
          const bytes=stored.bytes || new Uint8Array(await stored.blob.arrayBuffer());
          if(!a.entry)await zip.verify(a,bytes);
          guard();
          const job={name:a.name,current:live,set:()=>report('解码采样…',fraction,a.name),
            parsing:()=>report('正在打开工程…',fraction,a.name)};
          const bank=await BankLoader.parse(bytes.buffer,job);
          bank.id=a.id;bank.sourceFile=stored.blob;banks.push(bank);
        }
      }
      guard();
      if(Ensemble.needs(p))await Ensemble.load();
      guard();
      if(keep?.checked){
        try{await LocalProjects.db.storeResources(banks,reference);}
        catch{notes.push(t('未保存缓存，本次仍可使用'));}
      }
      guard();
      if(reference)ReferenceTrack.register(reference);
      if(audioItem && absent(audioItem))notes.push(t('参考音频未连接'));
      for(const bank of banks)audio.banks.set(bank.id,bank);
      loadProject(p,raw.fx,notes,{});
      dialog.close();
    }
    go.onclick=async()=>{
      if(go.disabled)return;
      try{
        guard();busy(true);
        report(reading?'正在打开工程…':'打包中…',0);
        if(reading)return await openCopy();
        const resources=items.map(a=>({...a,blob:included(a)?a.blob:null}));
        const blob=await zip.pack(text,resources,{signal,progress:(name,n)=>report('打包中…',n,name)});
        guard();dialog.close();downloadPackage(blob,p.title);
      }catch(e){error(e);}
    };
  }
  return {open:()=>run(),importZip:run,restoreReference};
})();
