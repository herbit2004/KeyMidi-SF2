'use strict';

// Suspend the real optional bank parser in an isolated score. The shipped
// loading path, UI, document history and transport all run unmodified.
window.addEventListener('load',()=>{
  const check=()=>ready && audio.builtin?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async(report,bundled)=>{
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const press=id=>{
    $(id).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    $(id).click();
  };
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();
  const route=Songbook.route,parse=BankLoader.parse,inline=$('inlineEnsemble');
  assert(!audio.banks.has(Ensemble.id),'Optional bank downloaded for ordinary startup');
  Songbook.route=rows=>route(rows,'don-juan-call');
  async function delayed(interact,fail=false){
    audio.dropBank(audio.banks.get(Ensemble.id));
    if(bundled && !inline.isConnected)document.body.append(inline);
    loadProject(Project.create());await frame();
    let resume;
    const wait=new Promise(resolve=>resume=resolve);
    let held=false;
    BankLoader.parse=async(bytes,ticket)=>{
      if(ticket.name===Ensemble.name){
        ticket.bytes(3,4);held=true;
        await wait;
        if(fail)throw Error('QA missing bank');
      }
      return parse(bytes,ticket);
    };
    const opening=Catalog.boot();
    try{
      for(let i=0;i<200 && !held;i++)await new Promise(r=>setTimeout(r,30));
      assert(held,'Optional request missing');await frame();
      assert(Catalog.waitingForBank && !Catalog.loading && Ensemble.loading,'Score must open before optional audio');
      assert(s.documentRef.song==='don-juan-horns' && s.beat===22 && s.owners.size>1400,'Missing score or cue');
      assert($('title').textContent===displayTitle() && $('bpm').value==='147','Missing title or tempo during download');
      assert($('play').getAttribute('aria-describedby')==='bankLoad' && $('bankLoad').querySelector('progress').value===75,
        'Playback must expose the pending sound, even in compact layouts');
      assert(!$('tracks').querySelector('.unlinked') && !$('fontTitle').classList.contains('unlinked'),'Loading is not a missing instrument');
      assert(!s.running && !s.undoList.length && savedDraft,'Opening created playback, history or a draft');
      await interact();
    }finally{resume();await opening;BankLoader.parse=parse;await frame();}
    assert(!Catalog.waitingForBank && !Catalog.queued && !Ensemble.loading && !$('play').hasAttribute('aria-describedby'),'Waiting state left behind');
  }
  try{
    let snapshot,row,doc;
    await delayed(async()=>{
      press('play');await frame();
      assert(Catalog.queued && !s.running && $('play').getAttribute('aria-pressed')==='true','Playback must wait for the correct samples');
      $('bpm').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
      $('bpm').value='137';$('bpm').dispatchEvent(new Event('change',{bubbles:true}));
      await frame();
      assert(!Catalog.queued && s.undoList.length===1,'Editing did not cancel old play intent');
      Sections.locate(25);s.choose(0);await frame();
      row=$('tracks').querySelector('.trackName');doc=s.documentRef;snapshot=s.snapshot().data;
      if(!bundled)row.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    });
    assert(row.isConnected && s.documentRef===doc && s.snapshot().data===snapshot && s.beat===25 && !s.running,
      'Late audio reset the edit, replaced a pointer target or moved the playhead');
    assert(s.undoList.length===1 && fontFor(s.current.patch).id===Ensemble.id,'Audio arrival broke history or bank binding');
    s.history();await frame();assert(Lanes.activeTime('tempo',22).bpm===147,'Undo must restore the original tempo');
    report('首次合奏载入 · 先显示圆号主题和落点 · 修改速度、定位与撤销 · 保留交互中的轨道节点');
    await delayed(async()=>{press('play');press('stop');});
    assert(!s.running && !s.beat,'Stop must cancel and rewind while loading');
    await delayed(async()=>{press('play');document.dispatchEvent(new Event('visibilitychange'));});
    assert(!s.running,'Hidden page played after download');
    await delayed(async()=>{press('play');press('new');});
    assert(!s.running && !s.owners.size && !s.documentRef.song,'New file overwritten by stale startup');
    report('停止、后台与新建工程均取消待播放，下载完成不覆盖新工程');
    await delayed(async()=>{
      Bounce.open();await frame();
      assert($('bounceStart').disabled && $('bounceInfo').textContent===I18n.t('音色载入完成后即可导出音频。'),
        'Do not offer an early bounce with the wrong sounds');
      const rate=$('bounceForm').elements.rate;
      rate.value='48000';rate.dispatchEvent(new Event('input',{bubbles:true}));
      assert($('bounceStart').disabled,'Adjusting the export must keep waiting for audio');
    });
    assert(!$('bounceStart').disabled && $('bounceForm').elements.rate.value==='48000' &&
      $('bounceInfo').textContent.includes('WAV'),'Export did not recover when audio arrived');
    $('bounceCancel').click();await new Promise(r=>setTimeout(r,210));
    report('导出音频等待真实采样，自动恢复导出选项，不使用临时代奏渲染');
    await delayed(async()=>{press('play');},false);
    assert(s.running && fontFor(s.current.patch).id===Ensemble.id,'Play when ready must use the new bank');
    press('stop');
    await delayed(async()=>{},true);
    assert(!s.running && Ensemble.needs(s.p) && $('fontTitle').classList.contains('unlinked') &&
      fontFor(s.current.patch)===audio.builtin && !$('toast').hidden,'Failed bank needs an explicit GM fallback notice');
    report('准备完毕后按原请求播放 · 音色载入失败时保留乐谱并明确提示代奏');
  }finally{Songbook.route=route;BankLoader.parse=parse;}
};
