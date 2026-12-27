'use strict';

// Loaded before the application in the workflow's isolated web frame. Hold
// both real SoundFont responses until the score is visible and can be edited.
(()=>{
  const params=new URLSearchParams(parent.location.search),plain=params.has('plain');
  const original=window.fetch,holds=new Map();
  window.fetch=(url,opts)=>{
    const path=String(url);
    if(!path.endsWith('.sf2'))return original(url,opts);
    const key=path.includes('TimGM')?'stock':'ensemble';
    if(holds.has(key))throw Error('Duplicate '+key+' request');
    let release;
    const gate=new Promise(r=>release=r);
    holds.set(key,release);
    return gate.then(()=>key==='stock' && params.has('missingKit')?
      new Response(null,{status:503}):original(url,opts));
  };
  window.addEventListener('load',()=>parent.loaded());
  window.workflow=async report=>{
    const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
    const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const until=async(fn,msg)=>{
      for(let i=0;i<130;i++){if(fn())return;await new Promise(r=>setTimeout(r,30));}
      throw Error(msg);
    };
    try{
      const id=plain?'rhythm':'don-juan-horns';
      await until(()=>Catalog.waitingForBank && s.documentRef.song===id,'Failed to display the score before either bank arrived');
      await frame();
      assert(!audio.builtin && !audio.banks.size && holds.size===(plain?1:2),'Cold start should request only required banks');
      assert($('title').textContent===displayTitle() && s.owners.size && $('roll').clientWidth,'The roll or title was empty');
      assert(!$('tracks').querySelector('.unlinked') && !$('fontTitle').classList.contains('unlinked'),'Waiting is not a lost reference');
      assert(GM_NAMES[s.current.patch].includes($('instrument').textContent),'Show the labeled GM instrument before the samples arrive');
      const doc=s.documentRef,beat=s.beat,first=$('tracks').querySelector('.trackName');
      const ctx=audio.start(),silent=ctx.createGain();
      silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
      $('play').click();await frame();
      assert(!s.running && Catalog.queued && $('play').getAttribute('aria-describedby')==='bankLoad','Early play was not queued');
      if(!plain){
        $('catalog').click();await frame();
        assert(!Catalog.queued,'Opening the catalog must cancel automatic play');
        $('close').click();await new Promise(r=>setTimeout(r,250));
        $('play').click();await frame();
        assert(!s.running && Catalog.queued,'Closing the catalog must still allow queued playback');
        const ensembleFirst=params.has('reversed');
        holds.get(ensembleFirst?'ensemble':'stock')();
        await until(()=>audio.banks.size===1,'First sound did not arrive');await frame();
        assert(!s.running && Catalog.queued && !$('bankLoad').hidden,'Premature playback or missing progress with only one bank');
        assert($('bankLoad').title===(ensembleFirst?stock:Ensemble.name),'Progress belongs to the wrong bank');
        holds.get(ensembleFirst?'stock':'ensemble')();
      }else holds.get('stock')();
      await until(()=>ready && s.running,'Playback did not start after both dependencies resolved');await frame();
      assert(s.documentRef===doc && first.isConnected && s.beat>=beat && !s.undoList.length && savedDraft,'Reloaded or rewound the score');
      const missing=params.has('missingKit');
      assert(!Catalog.queued && $('bankLoad').hidden && audio.banks.size===holds.size-Number(missing),'Missing bank or stale indicator');
      assert(plain?audio.banks.size===1:fontFor(s.current.patch).id==='ensemble','Wrong final sound');
      if(missing)assert(!audio.builtin && audio.font.id==='ensemble' && !$('toast').hidden &&
        $('toast').textContent.includes(I18n.lang==='en'?'drum kit':'鼓组'),'Missing kit must be reported while available parts play');
      $('stop').click();
      report('首访 · '+id+' · 无音色缓存时先显示总谱 · '+holds.size+' 个音色库各读取一次 · 完成后从指定位置播放');
    }finally{
      window.fetch=original;
      for(const release of holds.values())release();
    }
  };
})();
