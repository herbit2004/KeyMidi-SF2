'use strict';
// tests/workflow.html?ensembleUI (also &package&en). All audio goes into
// a muted last bus inside the temporary, storage-isolated workflow frame.
window.addEventListener('load',()=>{
  function loaded(){if(!ready||!audio.builtin)return setTimeout(loaded,35);parent.loaded();}
  loaded();
});
window.workflow=async(report,bundled)=>{
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const until=async(fn,msg)=>{for(let i=0;i<220;i++){if(fn())return;await wait(25);}throw Error(msg);};
  const selected=id=>!$('songDetail')?.hidden&&!$('songDetail')?.inert&&
    document.querySelector('#songList [aria-pressed=true]')?.dataset.song===id;
  async function select(id){
    await until(()=>document.querySelector('[data-song="'+id+'"]'),'no row '+id);
    document.querySelector('[data-song="'+id+'"]').click();
    await until(()=>selected(id),'no detail '+id);
  }
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();
  assert(s.documentRef.song==='rhythm'&&!audio.banks.has('ensemble'),'ordinary startup parsed the optional set');
  const previous=audio.font,original=s.snapshot().data,undo=s.undoList.length;
  audio.fx.volume=.32;audio.fx.click=-36;audio.fx.decay=1.25;audio.bypass=true;audio.update();
  const fx=JSON.stringify(audio.fx);
  const parse=BankLoader.parse;
  let release,parses=0;
  const gate=new Promise(resolve=>{release=resolve;});
  BankLoader.parse=async(bytes,ticket)=>{
    if(ticket.name===Ensemble.name){parses++;await gate;}
    return parse(bytes,ticket);
  };
  $('catalog').click();await select('gaelic');
  assert(!audio.banks.has('ensemble')&&parses===0,'browsing should be lightweight');
  $('previewSong').click();
  await until(()=>parses===1,'no async parse');
  assert($('collection').classList.contains('preparing')&&!document.querySelector('.songTransport .bankLoad').hidden,'missing progress');
  const pending=Ensemble.load();
  await select('rhythm');release();
  const bank=await pending;
  BankLoader.parse=parse;
  await wait(105);
  assert(bank&&bank===audio.banks.get('ensemble')&&bank.presets.length===24&&parses===1,'load/parse once');
  assert(audio.font===previous&&!audio.auditionFX&&!audio.voices.size&&
    !$('collection').classList.contains('preparing')&&$('previewSong').getAttribute('aria-pressed')==='false',
    'late preview, session mutation or stale progress');
  if(bundled)assert(!$('inlineEnsemble'),'unused copy of large base64');
  report('普通工程与浏览曲库无需解析合奏库 · 读取时换曲不会串音 · 加载请求合并');
  $('previewSong').click();
  await until(()=>audio.auditionFX,'no default scene for a song without a stored mix');
  assert(audio.auditionFX.decay===MasterMix.load().decay&&audio.auditionFX.volume===.32&&audio.bypass,
    'preview of a plain song inherited the previous room');
  $('previewSong').click();await wait(90);
  assert(!audio.auditionFX&&JSON.stringify(audio.fx)===fx&&audio.bypass,'plain preview did not restore monitor');
  report('未指定混响的曲目采用与打开副本相同的默认场景 · 退出试听还原原工程');
  await select('gaelic');
  const heard=[],play=audio.play;
  audio.play=function(track,...args){heard.push(track.fontId);return play.call(this,track,...args);};
  try{
    $('previewSong').click();await until(()=>heard.includes('ensemble'),'preview did not play ensemble');
    assert(audio.auditionFX?.decay===2.3&&audio.fx.volume===.32&&audio.bypass,'preview master');
    $('previewSong').click();
    assert(![...audio.voices].some(v=>v.playback),'old preview still occupies voices');
    await wait(90);
    assert(!audio.auditionFX&&audio.bypass&&JSON.stringify(audio.fx)===fx,'audition changed session effects');
    assert(!s.running&&s.snapshot().data===original&&s.undoList.length===undo,'audition mutated score');
    assert($('songFocus').disabled,'no target before cue choice');
    $('songSpots').querySelectorAll('button')[6].click();
    await until(()=>!$('songFocus').disabled&&audio.auditionFX,'no focusable cue');
    const top=$('editSong').getBoundingClientRect().top;
    const started=+$('songMap').getAttribute('aria-valuenow');
    const focused=$('songFocus');
    focused.click();
    assert(focused.getAttribute('aria-pressed')==='true' && $('songDetail').classList.contains('highlightPart') &&
      $('partName').textContent.length>0 && audio.previewBed?.size===14,'spotlight not engaged');
    const bed=[...audio.previewBed],other=bed.map(t=>[t,audio.gainFor(t),t.level]);
    assert(other.every(([t])=>!s.p.tracks.includes(t))&&$('editSong').getBoundingClientRect().top===top,'focus affects document or layout');
    await wait(650);focused.click();
    assert(!audio.previewBed&&$('previewSong').getAttribute('aria-pressed')==='true'&&
      +$('songMap').getAttribute('aria-valuenow')>=started,'spotlight interrupted playback');
    for(const [t,dimmed,fader] of other){
      assert(Math.abs(audio.gainFor(t)*.28-dimmed)<1e-6&&t.level===fader,'fader changed');
    }
    focused.click();
    $('songSpots').querySelectorAll('button')[8].click();
    assert(audio.previewBed?.size===14&&![...audio.previewBed].some(t=>t.channel===2),'target did not follow cue');
    $('songMap').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    assert(!audio.previewBed&&focused.disabled,'manual seek left preview dimmed');
    $('songSpots').querySelector('button').click();
    focused.click();
    assert(audio.previewBed?.size===14,'no focus at first cue');
    $('songStart').click();
    assert(!audio.previewBed&&focused.getAttribute('aria-pressed')==='false','restart inherited previous emphasis');
    report('突出选段声部 · 保留播放位置、静态推子与布局 · 换段跟随 · 自由定位恢复完整合奏');
    await select('mahler-finale');
    $('songSpots').querySelectorAll('button')[5].click();
    await until(()=>audio.auditionFX&&$('previewSong').getAttribute('aria-pressed')==='true','no cue preview');
    assert(focused.getAttribute('aria-pressed')==='false','carried accent across titles');
    focused.click();
    const at=+$('songSpots').querySelectorAll('button')[5].dataset.beat;
    $('editSong').click();
    await until(()=>!dialog.open&&s.documentRef.song==='mahler-finale','did not open cue');
    assert(!audio.auditionFX&&!audio.previewBed&&!audio.bypass&&s.beat===at&&audio.fx.volume===.32&&audio.fx.click===-36,
      'stale preview, wrong monitor or wrong cue');
    assert(s.current.fontId==='ensemble'&&fontFor(s.current.patch)===bank,'active cue bank');
    assert(PortableZip.required(s.p).length===0,'stock data in private ZIP manifest');
    report('现场试听 · 工程效果与监听音量分离 · 关闭还原 · 试听中直接打开远处铜管段落');
  }finally{audio.play=play;}
  const saved=JSON.parse(Project.json(s.p,previous.filename,audio.fx,0));
  if(!bundled){
    audio.dropBank(bank);
    assert(Ensemble.needs(s.p)&&fontFor(s.current.patch)===previous,'missing GM fallback');
  }
  assert(await LocalProjects.openRaw(saved,{quiet:true}),'reopen');
  const pinned=s.p.tracks.find(t=>t.fontId==='ensemble');
  assert(pinned&&audio.banks.has('ensemble')&&audio.bankFor(pinned.patch,pinned).id==='ensemble','lost association');
  assert(s.p.tracks.every(t=>t.fontId===(t.patch.startsWith('128:')?'builtin':'ensemble')),'lost kit');
  $('bank').click();await until(()=>$('fontChoice')?.value==='ensemble','library bank');
  assert($('fontStats').textContent.includes('24')&&$('fontStats').textContent.includes('246'),'bank metadata');
  const change=async id=>{
    $('fontChoice').value=id;
    await $('fontChoice').onchange();
    await until(()=>$('fontChoice').value===id,'switch bank');
  };
  await change('builtin');await change('ensemble');
  assert($('presets').querySelectorAll('.pick').length===24,'missing patch list');
  $('close').click();await wait(260);
  assert(audio.font===previous&&fontFor(s.current.patch).id==='ensemble','browsing rebound track');
  report('重开工程后恢复合奏库 · 鼓组单独保留 · 工程包无需重复附带 · 音色库 24 个预设');
  if(!bundled){
    audio.dropBank(audio.banks.get(Ensemble.id));
    $('bank').click();
    await until(()=>$('fontChoice')?.value==='builtin','unloaded bank fallback');
    await change(Ensemble.id);
    assert(audio.banks.has(Ensemble.id)&&$('presets').querySelectorAll('.pick').length===24,
      'manual browser could not load optional presets');
    $('close').click();
    report('从音色下拉菜单重新载入合奏库');
  }
};
