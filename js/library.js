'use strict';

// File names and MIDI numbers can collide across vendors. Only a matching
// content fingerprint may reconnect a saved external bank automatically.
async function bankIdentity(buffer){
  if(globalThis.crypto?.subtle){
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
    return 'sf-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  // Insecure origins lack WebCrypto. Give the user an explicit rebind instead.
  return 'local-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
}
function bindBank(track,font){
  track.fontId=font.id;
  track.fontName=font.filename;
}
function switchBank(font){
  if(!font)return;
  audio.banks.set(font.id,font);
  audio.font=font;
  invalidate('init');
}
let fileRequest=0;
async function importFiles(files,opts){
  if(!files.length||s.recording)return;
  const banks=files.filter(f=>/\.sf[23]$/i.test(f.name));
  const rest=files.filter(f=>!banks.includes(f));
  if(rest.length>1)return toast('一次请打开一个工程，可附带多个 SF2 或 SF3 文件');
  const request=++fileRequest,base=s.last;
  if(rest.length){DocumentIO.cancel();Catalog.interrupt();}
  if(banks.length)await importBanks(banks,{...opts,quiet:!!rest.length});
  if(rest.length&&request===fileRequest&&base===s.last)await importFile(rest[0]);
}
async function importBanks(files,opts={}){
  let last,failed=[],linked=0;
  const project=s.p, lost=new Set(project.tracks.filter(needsBank));
  for(const file of files){
    const job=BankLoader.start(file.name,{userFile:true});
    try{
      const buffer=await BankLoader.read(file,job);
      if(!job.current())return;
      job.set('核对音色库…');
      const id=await bankIdentity(buffer);
      if(!job.current())return;
      const font=audio.banks.get(id) || await BankLoader.parse(buffer,job);
      if(!job.current())return;
      font.id=id;
      if(file instanceof Blob)font.sourceFile=file;
      switchBank(font);last=font;
      for(const t of lost)if(t.fontId===id && font.index.has(t.patch)){linked++;lost.delete(t);}
    }catch(err){
      if(!job.current())return;
      failed.push(file.name+' · '+err.message);
    }finally{job.end();}
  }
  if(last && !opts?.quiet && !s.recording && project===s.p){
    if(linked && !dialog.open){
      toast('已重连 '+linked+' 轨 · '+last.filename);
    }else library(opts?.mode,opts?.index,last);
  }
  if(failed.length){
    const message='导入失败 · '+failed.join(' / ');
    if(dialog.open && $('regionInfo'))$('regionInfo').textContent=message;
    else toast(message);
  }
}
const BankHistory=(()=>{
  let history={favorite:[],recent:[]};
  const storage='keymidi.sf2.library';
  try{
    const data=JSON.parse(localStorage.getItem(storage));
    for(const k of Object.keys(history))if(Array.isArray(data?.[k]))
      history[k]=data[k].filter(t=>typeof t==='string' && t.length<=116).slice(0,512);
  }catch{}
  function key(f,p){return f.id+'/'+p.key;}
  function update(kind,f,p){
    const item=key(f,p),present=history[kind].includes(item);
    const list=history[kind].filter(k=>k!==item);
    if(kind==='recent'||!present)list.unshift(item);
    history[kind]=list.slice(0,kind==='favorite'?512:64);
    try{localStorage.setItem(storage,JSON.stringify(history));}catch{}
  }
  function list(kind,font){
    const prefix=font.id+'/';
    return history[kind].filter(id=>id.startsWith(prefix)).map(id=>font.index.get(id.slice(prefix.length))).filter(Boolean);
  }
  return {update,list,has:(f,p)=>history.favorite.includes(key(f,p))};
})();

function selectPreset(mode,index,font,p){
  const target=s.p.tracks[index];
  if(!target || s.recording)return;
  BankHistory.update('recent',font,p);
  const old=fontFor(target.patch,target);
  // A part name describes the original split. An edited or shared
  // Program Change can select another instrument at the destination.
  const canPlay=(t,notes)=>{
    const lane=s.automation.lanes.get(t);
    if(!lane?.events.some(e=>e.type==='program'))return true;
    for(const n of notes)if(s.program(t,lane.at(n.startTime,n.onOrder))!==p.key)return false;
    return true;
  };
  const collision=t=>t.patch.startsWith('128:') && !Project.events.kit(t) ||
    s.filePlayback?.initial.has(t)&&s.resolve(t)!==t.patch;
  const same=t=>t.patch===p.key && !collision(t) && !needsBank(t) && fontFor(p.key,t)===font &&
    (mode!=='move'||canPlay(t,s.selected));
  let existing=same(target)?target:s.p.tracks.find(same);
  if(mode==='play' && !existing && !target.fontId && target.patch===p.key && !collision(target)){
    // The first explicit selection on an imported MIDI track associates
    // that instrument with its sound bank, without creating an empty track.
    existing=target;
  }
  if(mode==='play' && existing){
    if(existing===target && old!==font)s.allOff();
    bindBank(existing,font);s.choose(s.p.tracks.indexOf(existing));existing.visible=true;
  }else if(mode==='change' || (mode==='play' && !target.notes.length && !target.events.length)){
    s.allOff();
    if(target.color===Project.colorFor(target.patch,index))target.color=Project.colorFor(p.key,index);
    if(target.patch!==p.key || collision(target) || (mode==='change' && !canPlay(target,target.notes))){
      s.overrideProgram(target);
      const drums=p.key.startsWith('128:');
      if(target.patch.startsWith('128:')!==drums || target.channel!=null&&!target.mpe&&(target.channel===9)!==drums)target.channel=null;
      delete target.midiSource;
    }
    target.patch=p.key;bindBank(target,font);
    target.instrument=Project.alias(p.key)?.id || 'sf2:'+p.key;
    target.visible=true;
    s.active=index;s.selected.clear();
  }else{
    let t=mode==='move' && existing;
    if(!t){
      t=Project.track(p.key,s.p.tracks.length);bindBank(t,font);s.p.tracks.push(t);
    }
    if(mode==='move')s.toTrack(t);
    else {s.active=s.p.tracks.length-1;s.selected.clear();}
  }
  audio.font=font;
  s.commit();
  roll.focusTrack(s.current);
  requestAnimationFrame(()=>$('tracks').children[s.trackView.lines.get(s.current)]?.scrollIntoView({block:'nearest'}));
}

// Cache the static zones separately from the crosshair. Pointer movement
// paints only the cursor and reads the actual SF2 regions at that point.
function zoneMap(font){
  const graph=$('zoneMap'),caption=$('regionInfo'),bar=$('zoneCursor');
  const canvas=graph.querySelector('canvas');
  let current,from=0,to=127,focus={pitch:60,velocity:s.velocity},previous,off,pointer;
  const auditionTrack={patch:'',fontId:font.id};
  function pick(preset){
    const n=preset.bank===128?36:60;
    const r=font.match(preset,n,s.velocity)[0]||preset.regions[0];
    return {pitch:bound(n,r.lo,r.hi),velocity:bound(s.velocity,Math.max(1,r.soft),r.hard)};
  }
  function draw(){
    if(!current)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h)return;
    const scale=Math.min(2,devicePixelRatio||1);
    canvas.width=w*scale;canvas.height=h*scale;
    const c=canvas.getContext('2d');c.scale(scale,scale);
    const step=w/(to-from+1);
    const x=k=>(k-from)*step;
    for(let k=from;k<=to;k++){
      if([1,3,6,8,10].includes(k%12)){c.fillStyle='#0004';c.fillRect(x(k),0,step,h);}
      if(k%12===0 && x(k)+24<w){
        c.fillStyle='#afb0bf';c.font='10px monospace';c.fillText(Project.noteName(k),x(k)+2,h-3);
        c.fillStyle='#ffffff19';c.fillRect(x(k),0,1,h);
      }
    }
    for(const [i,r] of current.regions.entries()){
      const a=x(r.lo),b=x(r.hi+1),y=(127-r.hard)/127*(h-16),bottom=(128-Math.max(1,r.soft))/127*(h-16);
      c.fillStyle=['#b3a0ff70','#79dec666','#8cb4ff70','#9cc8ff4f'][i%4];
      c.fillRect(a+.5,Math.max(0,y),Math.max(1,b-a-1),Math.max(1,bottom-y-1));
    }
  }
  function trace({pitch,velocity},sound=false){
    if(!current)return;
    focus={pitch,velocity};
    const matches=font.match(current,pitch,velocity);
    const name=Project.noteName(pitch);
    bar.hidden=false;
    bar.style.left=(pitch+.5-from)/(to-from+1)*100+'%';
    bar.style.top=(1-velocity/127)*(canvas.clientHeight-16)+'px';
    const names=[...new Set(matches.map(r=>r.sample.name))].join(' / ');
    caption.textContent=name+' · 力度 '+velocity+'  ·  '+(matches.length?matches.length+' 层  '+names:'没有采样');
    caption.title=caption.textContent;
    if(!sound)return;
    // Compare with the last audible point so a slow vertical glide still
    // retriggers at each five-point step or when crossing a layer boundary.
    if(previous && previous.pitch===pitch && Math.abs(previous.velocity-velocity)<5 &&
      previous.layers.length===matches.length && matches.every((r,i)=>previous.layers[i]===r))return;
    previous={pitch,velocity,layers:matches};
    off?.();off=null;
    if(matches.length)off=audio.play(auditionTrack,pitch,velocity,undefined,1.5,false,matches);
  }
  function show(p){
    if(!p){
      current=null;graph.hidden=true;caption.textContent='';return;
    }
    if(current===p)return;
    current=p;graph.hidden=false;
    bar.hidden=true;
    let min=127,max=0;
    for(const r of p.regions){min=Math.min(min,r.lo);max=Math.max(max,r.hi);}
    from=Math.max(0,min-2);to=Math.min(127,max+2);
    if(to-from<24){from=bound(Math.floor((min+max)/2)-12,0,103);to=from+24;}
    focus=pick(p);
    auditionTrack.patch=p.key;
    caption.textContent=p.name+'  ·  '+p.regions.length+' 个分区  ·  '+Project.noteName(min)+'–'+Project.noteName(max);
    caption.title=caption.textContent;
    draw();
  }
  function position(e){
    const b=canvas.getBoundingClientRect();
    return {pitch:bound(Math.floor(from+(e.clientX-b.left)/b.width*(to-from+1)),from,to),
      velocity:bound(Math.round(127-127*(e.clientY-b.top)/(b.height-16)),1,127)};
  }
  graph.onpointerdown=e=>{
    if(e.button!==0)return;
    if(e.isTrusted)graph.setPointerCapture(e.pointerId);
    pointer=e.pointerId;previous=null;
    trace(position(e),true);
  };
  graph.onpointermove=e=>{
    trace(position(e),pointer===e.pointerId);
  };
  graph.onpointerup=graph.onpointercancel=graph.onlostpointercapture=e=>{
    if(e.pointerId!==pointer)return;
    pointer=null;off?.();previous=null;
  };
  graph.onkeydown=e=>{
    if(!['Enter','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return;
    e.preventDefault();
    const pitch=bound(focus.pitch+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0),from,to);
    const velocity=bound(focus.velocity+(e.key==='ArrowDown'?-5:e.key==='ArrowUp'?5:0),1,127);
    previous=null;trace({pitch,velocity},true);
  };
  const resize=new ResizeObserver(draw);resize.observe(canvas);
  const monitor=new MutationObserver(()=>{if(!graph.isConnected || !dialog.open){
    resize.disconnect();monitor.disconnect();off?.();
  }});
  monitor.observe(dialog,{childList:true,attributes:true,attributeFilter:['open']});
  return {show,audition(p){show(p);previous=null;trace(pick(p),true);}};
}

function library(mode='play',index=s.active,preferred){
  if(s.recording)return;
  if(!audio.font){$('fontFile').click();return;}
  const target=s.p.tracks[index];
  if(!target)return;
  const font=preferred || audio.banks.get(target.fontId) || audio.font;
  const built=font===audio.builtin || font.id==='ensemble';
  const lost=s.p.tracks.filter(t=>needsBank(t) && t.fontId!=='ensemble');
  const title={add:'添加音轨',move:'为选中音符更换音色',change:'更换整轨音色',play:'选择演奏音色'}[mode];
  modal(title,
    '<div class="bankLine"><div><select id="fontChoice" aria-label="浏览音色库"></select><p id="fontStats"></p></div>'+
    '<div class="spacer"></div><button id="bankOptions" title="音色库管理及重新匹配">'+icon('more')+'</button>'+
    '<button id="loadSF" class="outlined">'+icon('open')+' 载入音色</button></div>'+
    '<div id="bankActions" hidden></div><div id="lostFonts" hidden></div>'+
    '<div class="bankLoad" hidden role="status"><span></span><progress aria-label="音色读取进度" max="100"></progress></div>'+
    '<div class="find">'+icon('search')+'<input id="query" placeholder="搜索乐器、旧音色名或 Bank:Program" autocomplete="off" aria-label="搜索音色"></div>'+
    '<div id="groups" class="row"><button data-group="legacy">原版乐器</button><button data-group="all">全部</button>'+
    '<button data-group="drums">鼓组</button><button data-group="favorite">收藏</button><button data-group="recent">最近</button>'+
    '<span class="spacer"></span><select id="banks" aria-label="筛选 Bank"></select><small id="hits"></small></div>'+
    '<div id="presets"></div><div id="zoneCaption" class="row"><div class="footnote" id="regionInfo"></div><small>横向音高 · 纵向力度</small></div>'+
    '<div id="zoneMap" tabindex="0" role="button" title="移动查看分区，按下试听。方向键移动，回车试听。" aria-label="音色分区试听">'+
    '<canvas></canvas><i id="zoneCursor" hidden></i></div>',true);
  dialog.classList.add('library');
  const files=$('fontChoice'),available=[...audio.banks.values()].sort((a,b)=>Number(b===audio.builtin)-Number(a===audio.builtin));
  for(const bank of available){
    const collision=available.some(other=>other!==bank && other.filename===bank.filename);
    const suffix=collision?' · '+bank.id.slice(-6):'';
    const bundled=bank===audio.builtin||bank.id==='ensemble';
    const option=new Option((bundled?'内置 · ':'')+bank.filename+suffix,bank.id);
    if(!bundled)option.setAttribute('translate','no');
    files.add(option);
  }
  if(!audio.banks.has(Ensemble.id)){
    const option=new Option('内置 · '+Ensemble.name+' · 18 MB',Ensemble.id);
    files.add(option,files.options[1]||null);
  }
  files.value=font.id;
  files.onchange=async()=>{
    if(files.value===Ensemble.id && !audio.banks.has(Ensemble.id)){
      const bank=await Ensemble.load();
      if(bank)invalidate('init');
      if(!files.isConnected||!dialog.open||files.value!==Ensemble.id||s.p.tracks[index]!==target)return;
      if(!bank){files.value=font.id;return toast(Ensemble.warning);}
    }
    library(mode,index,audio.banks.get(files.value));
  };
  function stats(){
    $('fontStats').textContent='SF'+font.major+' · '+font.version+' · '+font.presets.length+' 个预设 · '+font.samples.length+' 个采样 · '+
      (font.encodedCount?font.encodedCount+' 压缩':(font.low?'24':'16')+' bit')+' · 缓存 '+(font.bytes/1048576).toFixed(1)+' MB';
  }
  stats();
  $('loadSF').onclick=()=>{pendingLibrary={mode,index};$('fontFile').click();};
  if(lost.length){
    $('lostFonts').hidden=false;
    $('lostFonts').textContent='待重连 '+[...new Set(lost.map(t=>t.fontName))].join('、')+' · 拖入原文件自动恢复，或在管理中重新匹配。';
  }
  const issues=font.issues;
  if(issues && Object.values(issues).some(Boolean)){
    const en=I18n.lang==='en',note=document.createElement('div');
    note.id='bankIssues';note.setAttribute('role','status');
    note.textContent=[
      issues.rom && (en?'External ROM zones skipped':'跳过外部 ROM 分区')+' × '+issues.rom,
      issues.empty && (en?'Empty zones skipped':'跳过空分区')+' × '+issues.empty,
      issues.loop && (en?'Invalid loops played once':'无效循环改为单次播放')+' × '+issues.loop,
      issues.stereo && (en?'Broken stereo links played independently':'立体声链接不完整，按独立分区播放')+' × '+issues.stereo,
      issues.low && (en?'Unsupported low bytes, using 16-bit PCM':'低位数据不兼容，使用 16 位采样')
    ].filter(Boolean).join(' · ');
    $('lostFonts').hidden=false;$('lostFonts').append(note);
  }
  const area=$('bankActions');
  const candidates=s.p.tracks.filter(t=>font.index.has(t.patch) && t.fontId!==font.id &&
    !(font===audio.builtin && monitorPatch(t.patch,t)!==t.patch));
  const relink=lost.filter(t=>font.index.has(t.patch));
  const inUse=s.p.tracks.filter(t=>t.fontId===font.id);
  $('bankOptions').onclick=()=>{
    area.hidden=!area.hidden;active($('bankOptions'),!area.hidden);
    if(area.hidden)return;
    area.replaceChildren();
    function action(label,fn){
      const btn=document.createElement('button');btn.textContent=label;btn.onclick=fn;area.append(btn);
    }
    function replace(tracks){
      s.allOff();
      for(const t of tracks)bindBank(t,font);
      switchBank(font);s.commit();
      dialog.close();toast('已匹配 '+tracks.length+' 轨 · 可撤销');
    }
    if(!built && font.sourceFile)action('保存到本机',()=>LocalProjects.remember(font).then(()=>stats()));
    action('本机音色库…',()=>LocalProjects.open('fonts'));
    if(relink.length)action('重连缺失的 '+relink.length+' 轨',()=>replace(relink));
    if(candidates.length)action('按编号替换 '+candidates.length+' 轨',()=>replace(candidates));
    action('释放采样缓存',()=>{font.cache.clear();font.bytes=0;stats();});
    if(!built && available.length>1)action('卸载音色库',()=>{
      const remove=()=>{
        s.allOff();audio.dropBank(font);
        if(s.running)s.replan(s.beat);
        invalidate('init');library(mode,index,audio.font);
      };
      if(!inUse.length)return remove();
      area.replaceChildren('有 '+inUse.length+' 轨正在使用。卸载后保留关联，用内置同编号音色临时代替，缺少的音色将静音。');
      action('确认卸载',remove);
      action('取消',()=>{area.hidden=true;active($('bankOptions'),false);});
    });
  };
  const legacy=Project.library.filter(x=>font.index.has(x.patch)).map(x=>font.index.get(x.patch));
  let group=font!==audio.builtin || !legacy.includes(font.index.get(monitorPatch(target.patch,target)))?'all':'legacy';
  const banks=$('banks');
  banks.add(new Option('所有 Bank',''));
  for(const bank of new Set(font.presets.map(p=>p.bank)))banks.add(new Option('Bank '+pad(bank,3),String(bank)));
  banks.hidden=banks.length<3;
  banks.onchange=()=>{group='all';renderList();banks.blur();};
  $('groups').querySelector('[data-group=legacy]').disabled=!legacy.length;
  $('groups').querySelector('[data-group=drums]').disabled=!font.presets.some(p=>p.bank===128);
  const map=zoneMap(font);
  // Vendor-defined banks may reuse a GM number for a completely different
  // sound. Keep those labels verbatim and only add GM names to our stock bank.
  const stockNames=built && typeof GM_NAMES!=='undefined'?GM_NAMES:null;
  // Include the longer GM spellings used by other MIDI editors, e.g.
  // “Acoustic Guitar (nylon)” and “Electric Bass (pick)”.
  const synonyms={
    '0:24':'acoustic 尼龙弦吉他 原声吉他','0:25':'acoustic 原声吉他',
    '0:26':'electric 爵士电吉他','0:28':'闷音电吉他',
    '0:29':'electric','0:30':'electric',
    '0:33':'electric 指弹电贝斯','0:34':'electric 拨片电贝斯','0:35':'electric 无品电贝斯'
  };
  const searchIndex=new Map();
  const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[-‐‑()]+/g,' ').replace(/\bsaxophone\b/g,'sax').trim();
  function searchText(p){
    if(!searchIndex.has(p)){
      const alias=Project.alias(p.key);
      const names=[p.name,p.key,pad(p.bank,3)+':'+pad(p.program,3),alias?.name,alias?.old,alias?.id];
      if(stockNames?.[p.key])names.push(...stockNames[p.key],synonyms[p.key]);
      if(built && alias && typeof I18n!=='undefined')names.push(I18n.en(alias.old));
      searchIndex.set(p,normalize(names.join(' ')));
    }
    return searchIndex.get(p);
  }
  function renderList(){
    const q=normalize($('query').value);
    const terms=q.split(/\s+/).map(word=>/^\d+:\d+$/.test(word)?{key:word.split(':').map(Number).join(':')}:{word});
    const source=q?font.presets:group==='legacy'?legacy:group==='drums'?font.presets.filter(p=>p.bank===128):
      group==='all'?font.presets:BankHistory.list(group,font);
    const list=source.filter(p=>{
      if(banks.value && p.bank!==Number(banks.value))return false;
      if(!q)return true;
      return terms.every(term=>term.key?term.key===p.key:searchText(p).includes(term.word));
    });
    for(const b of $$('#groups button'))active(b,!q && b.dataset.group===group);
    $('hits').textContent=list.length+' 个预设';
    const box=$('presets');
    box.replaceChildren();
    const frag=document.createDocumentFragment();
    let current,lock;
    const local=monitorPatch(target.patch,target);
    for(const p of list){
      const alias=Project.alias(p.key);
      const el=document.createElement('div');
      const selected=local===p.key && fontFor(target.patch,target)===font && ['change','play'].includes(mode);
      if(selected)current=p;
      el.className='preset'+(selected?' chosen':'');
      if(alias && built)el.style.setProperty('--badge',alias.color);
      const names=stockNames?.[p.key],label=names?.[0]||presetName(font,p.key);
      const display=names && typeof I18n!=='undefined' && I18n.lang==='en'?names[1]:label;
      const original=built && p.name!==display?'<em translate="no">'+esc(p.name)+'</em>':'';
      el.innerHTML='<button class="pick"><small>'+pad(p.bank,3)+':'+pad(p.program,3)+'</small><span'+(built?'':' translate="no"')+'>'+
        esc(label)+'</span>'+original+
        (selected?icon('check'):'')+'</button><button class="favorite" title="收藏 '+esc(p.name)+'">'+icon('favorite')+
        '</button><button class="audition" title="试听 '+esc(p.name)+'">'+icon('speaker')+'</button>';
      const [pick,star,listen]=el.children;
      el.onpointerenter=()=>{if(!lock)map.show(p);};
      el.onfocusin=()=>{if(!lock)map.show(p);};
      active(star,BankHistory.has(font,p));
      star.onclick=()=>{
        BankHistory.update('favorite',font,p);
        if(group==='favorite' && !q)renderList();
        else active(star,BankHistory.has(font,p));
      };
      listen.onclick=()=>{
        if(lock)active(lock,false);
        lock=lock===listen?null:listen;
        if(lock)active(lock,true);
        map.audition(p);stats();
      };
      pick.onclick=()=>{dialog.close();selectPreset(mode,index,font,p);};
      frag.append(el);
    }
    box.append(frag);
    if(!list.length)box.textContent=q?'没有匹配的预设':group==='favorite'?'点乐器旁的星标，把常用音色放到这里。':
      group==='recent'?'选用过的音色会出现在这里。':'没有匹配的预设';
    const selected=box.querySelector('.chosen');
    box.scrollTop=selected?Math.max(0,selected.offsetTop-50):0;
    map.show(current||list[0]);
  }
  $('query').oninput=renderList;
  for(const b of $$('#groups button'))b.onclick=()=>{group=b.dataset.group;banks.value='';$('query').value='';renderList();Motion.reveal($('presets'));};
  renderList();
  if(matchMedia('(pointer:fine)').matches)$('query').focus();
}
