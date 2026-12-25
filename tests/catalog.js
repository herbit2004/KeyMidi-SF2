'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async(report,offline)=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const assert=(v,m)=>{if(!v)throw Error(m);};
  const until=async(fn,m)=>{for(let i=0;i<100;i++){if(fn())return;await wait(40);}throw Error(m+' · '+($('songState')?.textContent||''));};
  const loaded=id=>until(()=>!$('songDetail')?.hidden && document.querySelector('#songList [aria-pressed=true]')?.dataset.song===id,'读取 '+id);
  const storage=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    setItem:(key,value)=>storage.set(key,value),getItem:key=>storage.get(key)||null,removeItem:key=>storage.delete(key)
  }});
  const {rows}=await Songbook.list(),initial=s.documentRef.song;
  assert(rows.length>1 && rows.some(r=>r.id===initial) && !s.undoList.length && !s.running && savedDraft,'随机启动');
  assert(!dialog.open && !$('roll').hidden && !!s.owners.size && s.beat===0 && s.p.title===rows.find(r=>r.id===initial).title,
    '应直接看到随机载入的可编辑工程，不能弹出曲库或跳到试听段落');
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();await frame();
  await frame();
  assert($('roll').clientWidth>0 && !$('play').disabled && $('title').textContent===s.p.title && !dialog.open,'首屏未进入编辑器');
  const intro=$('toast');
  assert(!intro.hidden && intro.classList.contains('introNotice') && intro.textContent.includes(s.p.title) &&
    intro.textContent.includes('随机载入预设工程') && intro.textContent.includes('新建工程') && intro.textContent.includes('播放试听'),'缺少随机载入提示');
  $('play').click();await until(()=>s.running && s.beat>0,'启动后可直接播放');
  await until(()=>intro.hidden,'试听后应自动收起提示');
  $('stop').click();await frame();
  await Catalog.surprise();await frame();
  assert(s.documentRef.song!==initial && savedDraft,'避开上一首');
  report('随机启动、首次不自动播放、随机换曲避免连续重复');
  const p=sampleProject();p.title='独立的本地草稿';loadProject(p);
  s.documentRef.work='local-project';storeDraft();await frame();
  const before=getDraft(),snap=s.snapshot().data,undo=s.undoList.length;
  assert(JSON.parse(before).title===p.title,'草稿准备');
  $('catalog').click();await loaded(rows[0].id);
  assert(offline===$('reloadSongs').hidden && offline===$('songLink').hidden,'离线控制');
  assert($('songPlot').width>0 && $('songPlot').height>0 && $('songMap').getAttribute('aria-valuemax')>120,'轨道缩略图');
  const number=$$('#songList button').length;
  if(!offline){$('reloadSongs').click();await loaded(rows[0].id);}
  const filter=str=>{$('songFilter').value=str;$('songFilter').dispatchEvent(new Event('input'));};
  filter('no song found');await frame();assert($('songDetail').hidden,'空搜索');
  filter('摇摆 Rhythm');await loaded('rhythm');
  assert($$('#songList button').length===1 && $('shuffleSong').disabled,'搜索');
  filter('');await loaded('rhythm');$('shuffleSong').click();
  await until(()=>!$('songDetail').hidden && $('songTitle').textContent!=='I Got Rhythm','随机换曲');
  assert($$('#songList button').length===number,'全部曲目');
  report(number+' 首 · 搜索、刷新、随机切换和分轨缩略图');
  document.querySelector('[data-song=ferry]').click();await loaded('ferry');
  $('previewSong').click();await wait(240);
  assert(!s.running && !s.live.size && $('previewSong').getAttribute('aria-pressed')==='true' && [...audio.voices].some(v=>v.playback),'试听需走回放声道');
  $('songStart').click();await wait(120);
  assert($('songTime').textContent.startsWith('0:00'),'回到开头');
  $('songMap').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));await wait(110);
  assert($('songTime').textContent.startsWith('0:05'),'键盘试听定位');
  $('close').click();await wait(240);
  assert(s.snapshot().data===snap && getDraft()===before && undo===s.undoList.length && !s.running && !s.beat,'试听改写工程或播放头');
  assert([...audio.mixers.keys()].every(t=>s.p.tracks.includes(t)),'试听残留通道');
  report('选段与试听 · 停止无残留，原工程、位置、草稿与历史不变');
  $('catalog').click();await loaded(rows[0].id);
  document.querySelector('[data-song=rhythm]').click();await loaded('rhythm');
  $('songSpots').firstElementChild.nextElementSibling.click();await wait(100);
  $('editSong').click();await frame();await wait(590);
  assert(!dialog.open && s.documentRef.song==='rhythm' && s.beat===248 && s.current.patch==='0:26' && !s.documentRef.work,'打开独奏');
  assert(getDraft()===before && savedDraft,'打开示范覆盖草稿');
  const pristine=s.snapshot().data;
  s.current.notes[0].velocity=21;s.p.title='副本';s.commit();storeDraft();
  assert(!s.documentRef.work && !!s.documentRef.draft && JSON.parse(getDraft()).title==='副本','本机副本');
  await Catalog.load('solo');await frame();
  assert(s.snapshot().data===pristine && s.beat===248,'专属链接与原曲复原');
  await LocalProjects.recover(true);await frame();
  assert(s.p.title==='副本','恢复副本草稿');
  const opened=Catalog.load('rhythm');
  loadProject(Project.create());await opened;
  assert(!s.documentRef.song && !s.owners.size,'异步载入覆盖用户操作');
  const previousDraft=getDraft();
  let spots=0;
  for(const item of rows){
    assert(await Catalog.load(item.id),'无法打开 '+item.id);await frame();
    assert(s.p.title===item.title && !s.running && s.beat===0 && s.owners.size>0 && !s.undoList.some(h=>!h.data),'曲目直达 '+item.id);
    assert(s.p.tracks.every(t=>!needsBank(t) && patchFor(t.patch,t)),'实际音色匹配 '+item.id);
    for(const spot of item.spots){
      s.seek(spot.beat);
      const hit=s.p.tracks.find(t=>t.patch===spot.patch)||s.current;
      s.choose(s.p.tracks.indexOf(hit));
      s.start();await wait(110);
      assert(s.running && s.beat>spot.beat,'段落时钟 '+item.id);
      s.stop(false);++spots;
    }
    assert(previousDraft===getDraft(),'切曲写入草稿');
  }
  report(rows.length+' 首 · 各曲直达及 '+spots+' 个段落定位播放');
  await Catalog.boot();await frame();
  assert(s.documentRef.song && previousDraft===getDraft() && !Catalog.resume(),'有旧草稿也应随机启动并保留草稿');
  Catalog.toggleResume();
  await Catalog.boot();await frame();
  assert(!s.documentRef.song && s.p.title==='副本' && Catalog.resume(),'可选恢复草稿');
  Catalog.toggleResume();
  report('独奏直达、曲库原版隔离、首次编辑自动保存、本机恢复与慢请求竞态');
  $('catalog').click();await loaded(rows[0].id);
  const host=window.frameElement;
  for(const size of [1440,850,670,610,444,375,320]){
    host.width=size;host.style.width=size+'px';await frame();
    for(const name of ['dialog','collection','songDetail','songSpots'])assert($(name).scrollWidth<=$(name).clientWidth+1,name+' 在 '+size+'px 超出宽度');
  }
  $('close').click();report('320–1440 px 目录布局');
};
