'use strict';
window.addEventListener('load',()=>{
  const check=()=>{
    if(!ready)return setTimeout(check,40);
    // Capture the real startup frame. The operator may start this
    // workflow after the short notice has already faded out.
    requestAnimationFrame(()=>{
      const notice=$('toast');
      window.startupNotice={at:performance.now(),showing:!notice.hidden&&notice.classList.contains('introNotice'),
        header:notice.querySelector('span')?.textContent,title:notice.querySelector('strong')?.textContent,
        help:notice.querySelector('small')?.textContent};
      parent.loaded();
    });
  };
  check();
});
window.workflow=async(report,offline)=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const assert=(v,m)=>{if(!v)throw Error(m);};
  const until=async(fn,m)=>{for(let i=0;i<100;i++){if(fn())return;await wait(40);}throw Error(m+' · '+($('songState')?.textContent||''));};
  const loaded=id=>until(()=>!$('songDetail')?.hidden && !$('songDetail')?.inert && document.querySelector('#songList [aria-pressed=true]')?.dataset.song===id,'读取 '+id);
  const storage=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    setItem:(key,value)=>storage.set(key,value),getItem:key=>storage.get(key)||null,removeItem:key=>storage.delete(key)
  }});
  const {rows}=await Songbook.list(),initial=s.documentRef.song,language=I18n.lang;
  assert(rows.length>1 && rows.some(r=>r.id===initial) && !s.undoList.length && !s.running && savedDraft,'随机启动');
  assert(!dialog.open && !$('roll').hidden && !!s.owners.size && s.beat===0 && s.p.title===rows.find(r=>r.id===initial).title,
    '应直接看到随机载入的可编辑工程，不能弹出曲库或跳到试听段落');
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();await frame();
  await frame();
  assert($('roll').clientWidth>0 && !$('play').disabled && $('title').textContent===displayTitle() && !dialog.open,'首屏未进入编辑器');
  const intro=$('toast');
  const first=window.startupNotice,elapsed=performance.now()-first.at;
  assert(first.showing && first.title===displayTitle() && first.header===I18n.t('已随机载入预设工程') &&
    first.help===I18n.t('点 ▶ 播放试听　·　点左上角工程名 → 新建工程'),'缺少随机载入提示 '+JSON.stringify(first));
  if(elapsed<3900)assert(!intro.hidden && intro.classList.contains('introNotice'),'随机载入提示过早消失');
  if(elapsed>4900)assert(intro.hidden,'随机载入提示未自动收起');
  $('play').click();await until(()=>s.running && s.beat>0,'启动后可直接播放');
  await until(()=>intro.hidden,'试听后应自动收起提示');
  $('stop').click();await frame();
  await Catalog.surprise();await frame();
  assert(s.documentRef.song!==initial && savedDraft,'避开上一首');
  assert(await Catalog.load(rows[0].id),'随机回退起点');
  const copy=Songbook.copy,requests=[];
  try{
    Songbook.copy=async row=>{
      requests.push(row.id);
      if(requests.length===1)throw Error('模拟某一首读取失败');
      return copy(row);
    };
    assert(await Catalog.surprise()&&requests.length===2&&!requests.includes(rows[0].id),'首选失败要继续避开上一首');
  }finally{Songbook.copy=copy;}
  report('随机启动、首次不自动播放、随机换曲与读取失败回退均避免连续重复');
  const p=sampleProject();p.title='独立的本地草稿';loadProject(p);
  s.documentRef.work='local-project';storeDraft();await frame();
  const before=getDraft(),snap=s.snapshot().data,undo=s.undoList.length;
  assert(JSON.parse(before).title===p.title,'草稿准备');
  $('catalog').click();await loaded(rows[0].id);
  assert(offline===$('reloadSongs').hidden && offline===$('songLink').hidden,'离线控制');
  assert($('songPlot').width>0 && $('songPlot').height>0 && $('songMap').getAttribute('aria-valuemax')>120,'轨道缩略图');
  const number=$$('#songList button').length;
  await wait(260);await frame();
  const initialTop=$('songFilter').getBoundingClientRect().top;
  if(!offline){$('reloadSongs').click();await loaded(rows[0].id);}
  const filter=str=>{$('songFilter').value=str;$('songFilter').dispatchEvent(new Event('input'));};
  filter('no song found');await frame();assert($('songDetail').hidden,'空搜索');
  for(const [query,expected] of [
    ['鼓刷','james,aint,bells'],['刷鼓','james,aint,bells'],['brushed drums','james,aint,bells'],
    ['小号 唐璜','don-juan,don-juan-horns'],['harp','don-juan,mahler-finale,xunyang'],
    ['Frederic Chopin','winter-wind,barcarolle']
  ]){
    filter(query);await frame();
    assert($$('#songList button').map(b=>b.dataset.song).join()===expected,'搜索 '+query);
  }
  filter('摇摆 Rhythm');await loaded('rhythm');
  assert($$('#songList button').length===1 && $('shuffleSong').disabled,'搜索');
  assert(Math.abs($('songFilter').getBoundingClientRect().top-initialTop)<.5,'筛选时输入框位置改变');
  filter('');await loaded('rhythm');
  document.querySelector('[data-song=bells]').click();await loaded('bells');await frame();
  assert($$('#songSpots button').length===10,'缺少后半段选段');
  const cues=$('songSpots'),openPosition=$('editSong').getBoundingClientRect().top;
  cues.scrollTop=cues.scrollHeight;await frame();
  assert(cues.lastElementChild.getBoundingClientRect().bottom<=cues.getBoundingClientRect().bottom+1,'最后一条选段不可见');
  assert(Math.abs($('songFilter').getBoundingClientRect().top-initialTop)<.5,'多选段搜索框位移');
  document.querySelector('[data-song=rhythm]').click();await loaded('rhythm');await frame();
  assert(!cues.scrollTop && Math.abs($('editSong').getBoundingClientRect().top-openPosition)<.5,'切曲后试听位置与操作栏');
  $('shuffleSong').click();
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
  const cue=$('songSpots').querySelector('button'),marker=$('cueMarks').firstElementChild;
  const at=$('songMap').getAttribute('aria-valuenow');
  assert(cue.querySelector('time').textContent && cue.querySelector('small').textContent.includes(I18n.t('主奏吉他')),'选段应注明开始时间和乐器');
  cue.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
  assert(marker.classList.contains('target') && !marker.classList.contains('selected'),'悬停预览线');
  assert($('songMap').getAttribute('aria-valuenow')===at && $('previewSong').getAttribute('aria-pressed')==='false','悬停不应切换位置或发声');
  cue.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
  assert(!marker.classList.contains('target'),'悬停离开仍有预览线');
  cue.click();await wait(100);
  assert(marker.classList.contains('selected') && $('previewSong').getAttribute('aria-pressed')==='true','点击应选中并从此处试听');
  if(!offline){
    let link;
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{link=value;}}});
    $('songLink').click();await frame();
    assert(new URL(link).searchParams.get('demo')==='solo','应复制所选段落的直达链接');
    delete navigator.clipboard;
  }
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
      if(spot.id){
        assert(await Catalog.load(spot.id),'专属链接 '+spot.id);await frame();
        assert(s.beat===spot.beat && s.documentRef.song===item.id,'段落定位 '+spot.id);
        if(spot.patch)assert(s.current.patch===spot.patch,'段落音色 '+spot.id);
        if(spot.channel!=null)assert(s.current.channel===spot.channel,'段落声部 '+spot.id);
        const labels={velocity:'力度',bend:'弯音',expression:'表情',volume:'音量',tempo:'速度',pedal:'延音',soft:'柔音'};
        if(spot.lane)assert(roll.lane && $('laneName').textContent===I18n.t(labels[spot.lane]),'曲线类型 '+spot.id+' '+$('laneName').textContent);
      }else{
        s.seek(spot.beat);
        const index=Songbook.spotTrack(s.p,spot);
        if(index>=0)s.choose(index);
      }
      s.start();
      try{
        const id=spot.id||item.id;
        assert(s.running && s.anchorBeat===spot.beat,'播放起点 '+id);
        // Background Web Audio may report the same render quantum on two
        // successive frames. Require clock progress from the exact cue.
        await until(()=>s.running && s.beat>spot.beat,'段落时钟 '+id);
      }finally{s.stop(false);}
      ++spots;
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
  // Hold the network reply until a real pointer/keyboard gesture has run.
  // This test only shadows the disposable iframe's library, never a real draft.
  const press=id=>{
    $(id).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    $(id).click();
  };
  const delayed=async (interact,fail=false)=>{
    loadProject(Project.create());await frame();
    let release,arrived;
    const gate=new Promise(r=>release=r),blocked=new Promise(r=>arrived=r),copy=Songbook.copy;
    Songbook.copy=async row=>{
      arrived();await gate;
      if(fail)throw Error('模拟曲库读取失败');
      return copy(row);
    };
    try{
      const loading=Catalog.boot();
      await blocked;
      try{await interact();}finally{release();}
      await loading;await frame();
    }finally{Songbook.copy=copy;release();}
  };
  await delayed(async()=>{
    press('harmony');press('language');await frame();
  });
  assert(!!s.documentRef.song && !chordPanel.hidden && I18n.lang!==language && !s.running,
    '下载期间打开和弦助手或切换语言造成空白工程');
  press('hideHarmony');press('language');
  await delayed(async()=>{
    press('mix');press('performView');press('rack');await frame();
    assert($('project').getAttribute('aria-busy')==='true','缺少载入状态');
  });
  assert(s.owners.size && !$('mixer').hidden && !$('stage').hidden && !$('effects').hidden && !s.running,
    '切换视图取消了载入或重置了面板');
  press('rack');press('arrangeView');press('closeMix');await Motion.settled();
  await delayed(async()=>{testView('parts');press('play');await frame();
    assert(!s.running && $('play').getAttribute('aria-pressed')==='true','未就绪时的播放请求丢失');
  });
  assert(roll.parts.on && s.running && s.owners.size && $('project').getAttribute('aria-busy')!=='true','提前播放后未开始');
  press('stop');testView('parts');
  await delayed(async()=>{press('play');press('stop');press('language');await frame();
    assert($('title').textContent===I18n.t('正在载入工程…'),'未就绪时切换语言的状态错误');
  });
  assert(s.owners.size && !s.running,'停止应取消待播放，保留载入');
  press('language');
  await delayed(()=>{press('play');press('play');});
  assert(s.owners.size && !s.running,'再次点击播放应取消待播放');
  const key=code=>document.body.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
  await delayed(()=>{key('Enter');key('Escape');});
  assert(s.owners.size && !s.running,'Esc 没有取消提前播放');
  await delayed(()=>{key('Enter');document.dispatchEvent(new Event('visibilitychange'));});
  assert(s.owners.size && !s.running,'切到后台仍会自动出声');
  await delayed(()=>{press('play');},true);
  assert(s.p.title==='副本' && !s.running && s.owners.size,'读取失败后误播本地草稿');
  await delayed(()=>{press('play');press('new');});
  assert(!s.documentRef.song && !s.running && !s.owners.size,'新建工程被覆盖');
  await delayed(async()=>{
    press('harmony');
    const name=$('tracks').querySelector('.trackName');
    name.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    await frame();
    assert(name.isConnected,'取消载入时销毁了鼠标正按住的轨道');
    name.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));
    name.click();
  });
  assert(dialog.open && !s.documentRef.song && !s.running,'选音色时被切换工程');
  $('close').click();
  await delayed(()=>{press('play');press('record');});
  assert(s.recording && !s.documentRef.song,'已开始的录音被覆盖');
  press('stop');
  await delayed(()=>{
    press('play');
    key('KeyZ');document.body.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyZ',bubbles:true}));
  });
  assert(!s.documentRef.song && !s.live.size && !s.running,'键盘实弹后被抢占');
  await delayed(()=>{press('play');s.p.title='已经编辑';s.commit();});
  assert(s.p.title==='已经编辑' && !s.running && !s.documentRef.song,'编辑被网络响应覆盖');
  report('慢速启动 · 切换界面与双语保留工程，提前播放、取消与新建、选音色、录音、编辑保护');
  $('catalog').click();await loaded(rows[0].id);
  const host=window.frameElement;
  const finalRow=rows.at(-1);
  document.querySelector('[data-song="'+finalRow.id+'"]').click();await loaded(finalRow.id);
  filter(finalRow.title);await loaded(finalRow.id);filter('');await loaded(finalRow.id);
  for(const size of [1440,850,758,670,610,495,444,390,375,320,1440]){
    host.width=size;host.style.width=size+'px';await frame();
    const box=$('songList').getBoundingClientRect();
    const item=$('songList').querySelector('[aria-pressed=true]').getBoundingClientRect();
    assert(item.left>=box.left-2 && item.right<=box.right+2 && item.top>=box.top-2 && item.bottom<=box.bottom+2,
      '当前曲目应在列表内可见 '+size+' px');
    for(const label of $$('#songSpots button :is(strong,small)')){
      assert(label.scrollWidth<=label.clientWidth+1,'选段标签未完整显示 '+label.textContent+' '+size);
    }
    for(const name of ['dialog','collection','songDetail','songSpots'])assert($(name).scrollWidth<=$(name).clientWidth+1,name+' 在 '+size+'px 超出宽度');
  }
  $('editSong').click();await frame();
  assert(!dialog.open && s.beat===0 && s.documentRef.song===finalRow.id,'直接打开完整副本应从开头开始');
  report('320–1440 px 目录布局和横纵滚动定位，打开完整副本从头开始');
};
