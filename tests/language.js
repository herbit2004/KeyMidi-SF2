'use strict';

// Loaded into the same disposable, isolated editor as tests/workflow.js.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async(report,bundled)=>{
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const assert=(test,label)=>{if(!test)throw Error(label);};
  const until=async(test,label)=>{
    for(let i=0;i<140;i++){if(test())return;await wait(35);}
    throw Error(label);
  };
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();await frame();

  // Run every independent check even when a previous panel contains an
  // untranslated label. Report each distinct problem once, with its origin.
  const leaks=new Map(),failures=[];
  let views=0,values=0;
  const title='我的夜航 91',track='手写轨名 42',lang=()=>document.documentElement.lang;
  const text=el=>el.textContent.trim();
  const label=el=>el.id?'#'+el.id:el.localName+(el.classList.length?'.'+el.classList[0]:'');
  function inspect(stage,el,key,value){
    if(!value?.trim())return;
    values++;
    // User names must survive all switches, including in compound tooltips.
    const raw=value.replaceAll(title,'').replaceAll(track,'');
    if(!/[\u3400-\u9fff、]/u.test(raw))return;
    const path=(el.id?'':label(el.parentElement)+' ')+label(el)+' '+key;
    const sample=value.trim().replace(/\s+/g,' ').slice(0,180);
    const signature=path+' '+sample.replace(/\d+/g,'#');
    if(!leaks.has(signature))leaks.set(signature,stage+' · '+path+' · '+sample);
  }
  function scan(stage){
    assert(lang()==='en','Unexpected language in '+stage);
    views++;
    inspect(stage,document.querySelector('title'),'text',document.title);
    for(const el of document.body.querySelectorAll('*')){
      if(el.matches('script,style,template,svg,svg *'))continue;
      // Option rows often have no DOMRect even when the select is visible.
      const box=el.closest('select')||el;
      if(!box.getClientRects().length || getComputedStyle(box).visibility!=='visible')continue;
      for(const attr of ['title','aria-label','aria-valuetext','placeholder'])inspect(stage,el,attr,el.getAttribute(attr));
      for(const n of el.childNodes)if(n.nodeType===Node.TEXT_NODE)inspect(stage,el,'text',n.data);
    }
    for(const [selector,part] of [['body','after'],['#record','after'],['#tone','after'],
      ['#volumeControls label','before'],['#chordSource','before']]){
      const el=document.querySelector(selector);
      if(el?.getClientRects().length)inspect(stage,el,'::'+part,getComputedStyle(el,'::'+part).content);
    }
  }
  // The production observer translates after each DOM batch. Never call
  // a translation routine to patch the UI from the test.
  async function visit(stage,animated=false){
    if(animated)await Motion.settled();
    await frame();scan(stage);
  }
  function click(id){
    const el=$(id);assert(el && !el.disabled,'Unavailable #'+id);
    el.click();return el;
  }
  function input(id,value,event='input'){
    const el=$(id);assert(el,'Missing #'+id);
    el.value=value;el.dispatchEvent(new Event(event,{bubbles:true}));
  }
  function key(code,up=false,mods={}){
    document.body.dispatchEvent(new KeyboardEvent(up?'keyup':'keydown',{bubbles:true,cancelable:true,code,...mods}));
  }
  function pick(zh,root='menu'){
    const translated=I18n.t(zh);
    const target=$$('#'+root+' button').find(b=>{
      const labels=[b.getAttribute('aria-label'),text(b),...Array.from(b.querySelectorAll(':scope > span'),text)];
      return labels.includes(translated)||labels.includes(zh);
    });
    assert(!$(root).hidden && target && !target.disabled,'Unavailable '+root+' action '+translated);
    target.click();
  }
  async function close(){
    if(dialog.open)click('close');
    flyouts.close();await frame();
  }
  async function language(next){
    if(lang()!==next)click('language');
    await frame();assert(lang()===next,'Language switch to '+next);
  }
  async function phase(name,run){
    try{await run();report('✓ '+name);}
    catch(error){failures.push(name+' · '+error.message+' · '+(error.stack?.split('\n')[1]?.trim()||''));}
    finally{
      if(s.running)s.stop();
      s.allOff();
      if(dialog.open)dialog.close();
      flyouts.close();await frame();
    }
  }
  const more=i=>$('tracks').children[i].querySelector('[data-track=more]').click();
  const signature=()=>JSON.stringify([s.snapshot().data,s.undoList.length,s.redoList.length,s.active]);
  const sameBytes=(a,b)=>a.length===b.length && a.every((v,i)=>b[i]===v);
  const before=signature(),beforeMidi=Midi.write(s.p);
  await language('zh-CN');
  assert(s.documentRef.song==='rhythm' && audio.builtin.index.size===136,'Expected the rhythm demo and TimGM6mb');
  assert(text($('new'))==='新建' && I18n.en('新建')==='New','Initial CH labels');
  await language('en');scan('Startup');
  assert(text($('new'))==='New' && I18n.t('新建')==='New','EN labels');
  await language('zh-CN');
  assert(text($('new'))==='新建' && I18n.t('新建')==='新建','CH restored');
  await language('en');
  assert(before===signature() && sameBytes(beforeMidi,Midi.write(s.p)),'Language changed the demo or its history');

  await phase('File drop, SoundFont loading progress and accessibility',async()=>{
    const drag=new Event('dragover',{bubbles:true,cancelable:true});
    Object.defineProperty(drag,'dataTransfer',{value:{types:['Files']}});
    document.dispatchEvent(drag);
    try{
      assert(drag.defaultPrevented && document.body.classList.contains('dropping'),'Missing file drop overlay');
      await visit('File drop');
    }finally{document.dispatchEvent(new Event('dragleave'));}
    // Exercise the same progress updates as both local and streamed banks.
    // Leave the real TimGM6mb bank loaded throughout.
    const ticket=BankLoader.start('progress.sf2'),bar=$('bankLoad').querySelector('progress');
    try{
      await visit('Reading bank');
      ticket.bytes(25,100);await visit('Reading by percent');
      assert(bar.value===25 && bar.getAttribute('aria-valuetext').includes('25%'),'SoundFont percentage');
      ticket.bytes(1048576);await visit('Reading by size');
      ticket.parsing(3,10);await visit('Parsing');
      assert(bar.value===30 && bar.getAttribute('aria-valuetext').includes('3/10'),'Parsing progress');
    }finally{ticket.end();}
    assert($('bankLoad').hidden && $('bank').getAttribute('aria-busy')==='false','Load status not cleared');
  });

  await phase('Header, project menu, local projects and full help',async()=>{
    // A direct demo link bypasses the random startup notice.
    introNotice();await visit('Startup notice');dismissIntro();
    click('project');await visit('Project menu');pick('重命名');await visit('Rename');
    assert($('ask').elements.namedItem('name').value===s.p.title,'Rename field changed');
    await close();
    click('project');await visit('Jump entry');pick('跳到段落…');await visit('Section jump');
    assert(menu.children.length===passages.length,'Section list count');flyouts.close();
    click('project');await visit('Project entries');pick('本地工程库…');await visit('Local library');
    for(const tab of $$('.shelfTools [data-tab]').map(b=>b.dataset.tab)){
      document.querySelector('.shelfTools [data-tab="'+tab+'"]').click();await visit('Local '+tab);
    }
    click('storeVersion');await visit('Local version');await close();
    click('help');
    const topics=$$('.guide details:not(.license)');
    assert(topics.length>10,'Help topics missing');
    for(const d of topics)d.open=true;
    await visit('Expanded help');await close();
  });

  await phase('Console, performance view, key mappings, metronome and waveform',async()=>{
    click('rack');await visit('Console',true);
    click('mapping');await visit('Key maps');flyouts.close();
    $('click').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    await visit('Click settings');flyouts.close();
    click('rack');await Motion.settled();
    click('performView');await visit('Note stream',true);
    click('showRibbon');await visit('Glide',true);
    const r=$('ribbon').getBoundingClientRect();
    assert(r.width && r.height,'Glide surface hidden');
    $('ribbon').dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:r.left+r.width/3,clientY:r.top+r.height/2}));
    await visit('Glide velocity');
    $('ribbon').dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
    click('showFlow');await visit('Back to note stream',true);
    click('arrangeView');await visit('Arrange',true);
    click('waveSize');await visit('Waveform',true);
    click('play');await wait(220);
    const w=$('wave').getBoundingClientRect();
    $('wave').dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:w.left+w.width/2,clientY:w.top+5}));
    await visit('Playing');
    assert(s.running && s.beat>0,'Playback did not start');
    inspect('Playing',$('clock'),'title',$('clock').title);
    const began=s.anchorTime,beat=s.beat,playing=signature(),bytes=Midi.write(s.p);
    await language('zh-CN');await language('en');
    assert(s.running && s.anchorTime===began,'Language switch restarted playback');
    await until(()=>s.running && s.beat>beat,'Transport stalled after language switch');
    assert(s.running && s.anchorTime===began && s.beat>beat && signature()===playing &&
      sameBytes(bytes,Midi.write(s.p)),'Language switch changed the running transport, history or MIDI');
    await visit('Language switched during playback');
    click('stop');click('waveSize');await visit('Stopped',true);
  });

  await phase('Track settings, drum grid, mixer, layers and track hint',async()=>{
    const badge=$('tracks').firstElementChild.querySelector('.trackIcon');
    badge.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
    await wait(280);await visit('Track hint');badge.dispatchEvent(new PointerEvent('pointerleave'));
    more(0);await visit('Track menu');pick('名称、音量和通道');await visit('Track settings');
    assert($('ask').elements.namedItem('name').value===s.p.tracks[0].name,'Track form translated data');
    await close();
    more(0);await frame();pick('删除音轨');await visit('Delete confirmation');click('cancel');
    const drums=s.p.tracks.findIndex(t=>t.patch.startsWith('128:'));
    more(drums);await frame();pick('鼓组步进…');await visit('Drum rows');
    click('stepRows');await visit('All drums');click('stepCancel');
    click('mix');await visit('Mixer',true);
    click('mixCC');await visit('Mixer automation');flyouts.close();
    click('mixLayers');await visit('Zones');
    click('leftRight');await visit('Split zones');
    click('stackAll');await visit('Layered zones');click('layerCancel');
    click('closeMix');await Motion.settled();
  });

  await phase('Piano roll, clips, selection, edit tools, grid and sections',async()=>{
    click('partView');await visit('Split Tracks',true);
    assert(roll.parts.on,'Split Tracks unavailable');
    click('clipView');await visit('Clips',true);
    click('clipMore');await visit('Clip menu');flyouts.close();
    click('clipNotes');await visit('Overlay',true);
    click('grid');await visit('Grid');pick('调性与音高折叠','quick');await visit('Pitch folding');flyouts.close();
    click('meter');await visit('Meter editor');await close();
    click('take');await visit('Loop and count-in');pick('设置循环区间');await visit('Loop range');await close();
    click('take');await frame();pick('段落与片段…');await visit('Sections');await close();
    more(0);await frame();pick('选中此轨音符');await visit('Selection');
    assert(s.selected.size===s.current.notes.length && s.selected.size>0,'Select notes on track');
    click('actions');await visit('Edit menu');flyouts.close();
    click('editNotes');await visit('Notes menu');pick('力度渐变');await visit('Velocity ramp');await close();
    click('editNotes');await frame();pick('音符处理…');await visit('Note Tools');
    for(const option of Array.from($('operation').options)){
      input('operation',option.value,'change');await visit('Tool '+option.value);
    }
    click('opCancel');key('Escape');
  });

  await phase('Pitch Bend, CC automation and the MIDI event list',async()=>{
    click('laneMenu');await visit('Lane menu');pick('弯音');await visit('Pitch Bend',true);
    assert(text($('laneName'))==='Pitch Bend','Pitch Bend heading');
    for(const prompt of ['弯音范围…','精确渐变…','其他 CC…','复音触后…']){
      click('laneMenu');await visit('Pitch controls');pick(prompt);await visit(prompt);await close();
    }
    click('laneMenu');await frame();pick('CC 7 音量');await visit('Volume CC',true);
    click('laneMenu');await frame();pick('MIDI 事件列表');await visit('MIDI events');
    for(const k of ['cc','bend','poly','program','pressure']){
      input('eventFilter',k,'change');await visit('Filter '+k);
      click('newPoint');await visit('Add '+k);click('cancel');await frame();
    }
    for(const tab of ['notes','marker','time']){
      document.querySelector('.eventTabs [data-tab="'+tab+'"]').click();await visit('Events '+tab);
      for(const k of Array.from($('newType').options,o=>o.value)){
        input('newType',k,'change');click('newPoint');await visit('Add '+k);click('cancel');await frame();
      }
    }
    await close();click('laneMenu');await frame();pick('力度');await visit('Velocity',true);
  });

  await phase('MIDI, audio export and SoundFont search in both languages',async()=>{
    click('save');await visit('Save menu');pick('MIDI 导出设置…','quick');await visit('MIDI settings');
    for(const [field,value] of [['smfType','0'],['smfScope','heard'],['smfMix','mix'],['smfBase','1']]){
      input(field,value,'change');await visit('MIDI '+field);
    }
    click('smfCancel');
    click('save');await frame();pick('导出音频…','quick');await visit('WAV');
    $('bounceForm').elements.namedItem('mode').value='stems';
    $('bounceForm').dispatchEvent(new Event('input'));await visit('Stems');click('bounceCancel');
    click('bank');await visit('SoundFont');
    for(const group of ['all','drums','favorite','recent','legacy']){
      document.querySelector('#groups [data-group="'+group+'"]').click();
      await visit('Presets '+group);
      if(group==='all')assert($$('#presets .pick').length===136,'All presets');
      if(group==='drums')assert($$('#presets .pick').length===8,'Drum presets');
    }
    input('query','no such preset xyz');await visit('No presets');
    assert(!$$('#presets .pick').length,'Empty preset search');
    for(const query of ['三角钢琴','Acoustic Grand Piano','sampledPiano','000:000']){
      input('query',query);await visit('Search '+query);
      assert($$('#presets .pick small').some(n=>text(n)==='000:000'),'Preset search '+query);
    }
    document.querySelector('#presets .audition').click();await visit('Zone audition');
    click('bankOptions');await visit('SoundFont options');await close();
    assert(signature()===before && sameBytes(beforeMidi,Midi.write(s.p)),'Browsing modified the demo');
  });

  await phase('Library, translated song search, preview and editable copy',async()=>{
    const chosen=id=>!$('songDetail')?.hidden && document.querySelector('#songList [aria-pressed=true]')?.dataset.song===id;
    click('catalog');
    await until(()=>$('songDetail') && !$('songDetail').hidden,'Load catalog');
    await visit('Song library');
    assert($('reloadSongs').hidden===bundled,'Offline controls');
    const rows=$$('#songList [data-song]').map(row=>row.dataset.song);
    assert(rows.includes('rhythm') && rows.includes('ferry'),'Library entries');
    for(const id of rows){
      document.querySelector('#songList [data-song="'+id+'"]').click();
      await until(()=>chosen(id),'Open '+id);await visit('Catalog '+id);
      if(['clair','dorma','georgia','james','swan','ferry','aint','bells','habanera-jazz','habanera'].includes(id)){
        const host=window.frameElement,old=host.style.width;
        try{
          for(const width of [320,390,440,441,491,549,666,758,811,1024]){
            host.style.width=width+'px';await frame();
            for(const item of $$('#songSpots button :is(strong,small,small span)')){
              if(!item.clientWidth)continue;
              assert(item.scrollWidth<=item.clientWidth+1,
                id+' cue label at '+width+'px: '+text(item)+' '+item.scrollWidth+' / '+item.clientWidth);
            }
            assert($('dialog').scrollWidth<=$('dialog').clientWidth+1,'English catalog overflow '+width);
          }
        }finally{host.style.width=old;await frame();}
      }
    }
    input('songFilter','no song xyz');await visit('No songs');
    assert($('songDetail').hidden,'Empty search retained old song');
    for(const [id,query] of [['dorma','classical guitar'],['dorma','今夜无人如睡'],['dorma','图兰朵'],['clair','Debussy'],['clair','月光'],['swan','The Swan'],['swan','圣桑'],['bells','Jingle Bells'],['bells','夜雪来信'],['bells','Letters in Snow'],['habanera-jazz','Bossa nova'],['habanera-jazz','波萨诺瓦'],['habanera','chamber septet'],['habanera','chamber ensemble'],['habanera','低弦轻弓'],['habanera','室内乐']]){
      if(!rows.includes(id))continue;
      input('songFilter',query);await until(()=>chosen(id),'Song search '+query);
      await visit('Found '+id);
    }
    for(const query of ['Last Ferry','末班渡轮']){
      input('songFilter',query);
      await until(()=>chosen('ferry'),'Song search '+query);await visit('Found Ferry');
      assert(text($('songTitle'))==='Last Ferry','Ferry title in English');
    }
    click('previewSong');await wait(160);await visit('Song preview');
    assert(!s.running && signature()===before,'Preview changed the active project');
    click('editSong');await visit('Open copy');
    assert(!dialog.open && s.documentRef.song==='ferry' && s.p.title==='末班渡轮','Opened project data must retain its title');
    const original=signature();await language('zh-CN');
    assert(text($('title'))==='末班渡轮','Chinese project title');
    await language('en');scan('Ferry restored to English');
    assert(text($('title'))==='Last Ferry' && original===signature(),'English display must leave project data intact');
  });

  await phase('Live input, incomplete chords, inversions and sustain',async()=>{
    click('new');await visit('Blank project');
    click('tone');await frame();input('query','0:4');await frame();
    document.querySelector('#presets .pick').click();await visit('Select Rhodes');
    assert(s.current.patch==='0:4' && !s.current.notes.length,'Preset selection failed');
    click('harmony');await visit('Chord Assistant',true);
    const suggestion=$('suggestions').firstElementChild;
    suggestion.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse'}));
    await visit('Suggested chord');suggestion.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
    for(const pitch of [52,55])s.noteOn('probe'+pitch,pitch);
    await wait(80);await visit('Incomplete chord');
    assert(harmonyState[0]?.kind==='partial','Two notes should be incomplete');
    s.noteOn('probe60',60);await wait(80);await visit('Inversion');
    assert(text($('chordName'))==='C/E','Expected C/E');
    click('pedal');
    for(const pitch of [52,55,60])s.noteOff('probe'+pitch);
    await wait(80);await visit('Sustain');
    assert(s.live.size===3 && text($('chordName'))==='C/E','Pedal should retain the inversion');
    click('pedal');await wait(80);await visit('Previous chord');
    assert(!s.live.size && !s.current.notes.length,'Live input unexpectedly recorded notes');
    click('hideHarmony');await Motion.settled();
  });

  await phase('Recording modes, count-in, keyboard recording and playback',async()=>{
    $('record').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    await visit('Recording settings');
    for(const mode of ['replace','passes','overdub']){
      document.querySelector('#recordModes [data-mode="'+mode+'"]').click();
      input('recGrid','4','change');await visit('Mode '+mode);
    }
    input('recGrid','0','change');input('recCount','1','change');
    $('recordForm').requestSubmit();await visit('Armed');
    input('bpm','240','change');await frame();
    assert(s.countIn===1 && s.recordMode==='overdub','Count-in setting');
    click('record');
    await until(()=>s.counting && !$('countdown').hidden,'Count-in did not appear');
    await visit('Count-in');
    assert(/Count-in/i.test(text($('countdown'))),'Count-in label');
    await until(()=>s.recording && !s.counting,'Count-in did not finish');
    for(const code of ['KeyZ','KeyC','KeyB'])key(code);
    await wait(145);await visit('Recording');
    assert(s.live.size===3 && s.recording,'Keyboard input during recording');
    const voices=new Map(s.live),began=s.anchorTime,activeTake=s.capture;
    await language('zh-CN');await language('en');
    assert(s.recording && s.capture===activeTake && s.anchorTime===began &&
      [...voices].every(([id,k])=>s.live.get(id)===k && k.record),'Held voice or take lost on language switch');
    await visit('Language switched with three notes held');
    key('Space');
    for(const code of ['KeyZ','KeyC','KeyB'])key(code,true);
    await wait(110);await visit('Recording with sustain');
    await language('zh-CN');await language('en');
    assert(s.live.size===3 && [...s.live.values()].every(k=>k.held) && s.pedals.size && s.recording,
      'Language switch interrupted pedal sustain');
    key('Space',true);click('stop');await visit('Recorded');
    assert(s.current.notes.length===3 && !s.live.size && !s.pedals.size,'Recorded note count');
    assert(s.current.notes.map(n=>n.midiNote).sort((a,b)=>a-b).join()==='60,64,67','Keyboard mapping');
    click('play');await until(()=>s.playing.length,'Recorded note playback');
    await visit('Playing take');click('stop');
  });

  await phase('Editing, undo/redo, Pitch Bend and user-provided names',async()=>{
    key('KeyA',false,{ctrlKey:true});await visit('Selected take');
    assert(s.selected.size===3,'Select All');
    const old=s.snapshot().data;
    click('actions');await frame();pick('设置力度');await visit('Set Velocity');
    $('ask').elements.namedItem('vel').value='93';
    $('ask').requestSubmit();await frame();
    const updated=s.snapshot().data;
    assert(updated!==old && s.current.notes.every(n=>n.velocity===93),'Applying velocity');
    click('undo');await frame();assert(old===s.snapshot().data,'Undo');
    click('redo');await frame();assert(updated===s.snapshot().data,'Redo');
    click('laneMenu');await frame();pick('MIDI 事件列表');await frame();
    input('newType','bend','change');click('newPoint');await visit('New Pitch Bend');
    const fields=$('ask').elements;
    fields.namedItem('at').value='0.125';fields.namedItem('value').value='2048';
    $('ask').requestSubmit();await visit('Edited event list');
    assert(s.current.events.some(e=>e.type==='bend' && e.value===2048),'Pitch Bend edit');
    await close();
    click('project');await frame();pick('重命名');
    $('ask').elements.namedItem('name').value=title;$('ask').requestSubmit();await frame();
    more(0);await frame();pick('名称、音量和通道');
    $('ask').elements.namedItem('name').value=track;$('ask').requestSubmit();
    await visit('Custom names');
    const state=signature(),bytes=Midi.write(s.p);
    for(const lang of ['zh-CN','en']){
      await language(lang);
      assert(s.p.title===title && s.current.name===track && text($('title'))===title &&
        text(document.querySelector('#tracks .trackName'))===track,'User text translated');
      assert(signature()===state && sameBytes(bytes,Midi.write(s.p)),'Switch altered user data or MIDI');
    }
    scan('Custom names after switch');
  });

  // Intercept downloads in this iframe. Validate actual output from both
  // translated menu entries without writing files or sending MIDI externally.
  await phase('JSON and MIDI save, reopen and retained source names',async()=>{
    const download=async zh=>{
      click('save');await frame();
      let uri,filename;
      const proto=HTMLAnchorElement.prototype,original=proto.click;
      try{
        proto.click=function(){uri=this.href;filename=this.download;};
        pick(zh,'quick');
      }finally{proto.click=original;}
      assert(uri?.startsWith('blob:'),'Missing download for '+zh);
      try{return new File([await (await fetch(uri)).blob()],filename);}
      finally{URL.revokeObjectURL(uri);}
    };
    const saved=await download('保存工程 JSON'),mid=await download('导出 MIDI');
    assert(saved.name===title+'.json' && mid.name===title+'.mid','Translated filenames');
    const raw=JSON.parse(await saved.text()),smf=Midi.read(await mid.arrayBuffer()).project;
    assert(raw.title===title && raw.tracks[0].name===track && raw.tracks[0].notes.length===3,'Saved JSON');
    assert(smf.tracks.some(t=>t.patch==='0:4' && t.notes.length===3 && t.notes.every(n=>n.velocity===93)) &&
      smf.tracks.some(t=>t.events.some(e=>e.type==='bend' && e.value===2048)),'Saved MIDI data');
    click('new');await frame();await importFile(saved);await visit('Reopened JSON');
    assert(s.current.name===track && s.current.patch==='0:4' && s.current.notes.length===3 && s.p.title===title,'Reopened JSON data');
    await importFile(mid);await visit('Reopened MIDI');
    assert(s.current.name===track && s.current.patch==='0:4' && s.current.notes.length===3,'Reopened MIDI data');
    await importFile(new File([new Uint8Array([1,2])],'invalid.mid'));await visit('Import error');
    assert(!($('toast').hidden) && /import/i.test(text($('toast'))),'Import error did not appear');
  });
  await phase('Layer badges, range recording and take selection',async()=>{
    click('new');await frame();
    $('tone').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    click('stackAll');input('tone-attack',220);await visit('Zone adjustments');
    click('layerApply');await visit('Layer badges');
    assert(s.p.layers && s.p.tracks.length===2 && $('tone').classList.contains('layered'),'Enable layers');
    click('new');await frame();
    for(const mode of ['replace','passes']){
      $('record').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
      document.querySelector('#recordModes [data-mode="'+mode+'"]').click();
      input('recA','0');input('recB','1.5');input('recCount','0','change');
      $('recordForm').requestSubmit();await visit('Armed '+mode);
      assert(s.recordMode===mode && s.p.range?.end===1.5,'Apply '+mode);
      click('record');await until(()=>ctx.currentTime>s.anchorTime+.05,'Audio clock');
      s.noteOn('take',62);await wait(100);s.noteOff('take');await visit('Capturing '+mode);
      if(mode==='replace')await until(()=>!s.running,'End of recording range');
      else{
        await until(()=>s.passAt(ctx.currentTime)>=1,'Second pass');
        s.noteOn('take',64);await wait(100);s.noteOff('take');await visit('Second pass');
        click('stop');await until(()=>dialog.open && $('takeList')?.children.length>=3,'Take selector');
        await visit('Takes');const row=$('takeList').children[1];
        row.firstElementChild.click();await visit('Preview take');row.lastElementChild.click();
        click('takeUse');await visit('Use take');
        assert(s.current.notes.some(n=>n.midiNote===62) && !s.current.notes.some(n=>n.midiNote===64),'Take selection');
      }
    }
  });
  await phase('Local SF2, favorites, velocity zones and relinking',async()=>{
    click('new');await frame();
    await importFile(new File([layerFixture()],'zones.sf2'));
    await visit('Local SoundFont');
    const local=audio.font;
    assert(local!==audio.builtin && local.index.has('0:4') && dialog.open,'SF2 import');
    document.querySelector('#presets .favorite').click();
    document.querySelector('#groups [data-group=favorite]').click();await visit('Favorites');
    assert($$('#presets .pick').length===1,'Favorite preset missing');
    for(const code of ['ArrowUp','ArrowDown']){
      $('zoneMap').dispatchEvent(new KeyboardEvent('keydown',{code,key:code,bubbles:true}));
      await visit('Sample zone '+code);
    }
    document.querySelector('#presets .pick').click();await visit('Local bank selected');
    assert(s.current.fontId===local.id && s.current.patch==='0:4','Local preset is not bound');
    click('tone');await frame();click('bankOptions');await visit('Manage local SoundFont');
    pick('卸载音色库','bankActions');await visit('Unload confirmation');
    pick('确认卸载','bankActions');await visit('Missing bank');
    assert(needsBank(s.current),'Missing SoundFont not reported');
    click('bankOptions');await visit('Relink options');
    pick('重连缺失的 1 轨','bankActions');await visit('Relinked');
    assert(!needsBank(s.current) && s.current.fontId===audio.builtin.id,'Relink by program');
    await importFiles(['a.sf2','b.sf3'].map(name=>new File([new Uint8Array(20)],name)));
    await visit('Multiple invalid SoundFonts');
    assert(['a.sf2','b.sf3'].every(name=>text($('toast')).includes(name)),'Bank failure message');
  });
  await phase('Local names matching translated UI words stay literal',async()=>{
    const fixture=Project.create();
    fixture.title='保存';fixture.tracks[0].name='音量';
    fixture.sections=[{start:0,end:4,name:'删除'}];
    fixture.tracks[0].notes=[{midiNote:64,startTime:0,endTime:1,velocity:80}];
    loadProject(fixture);await frame();const raw=signature();
    for(const lang of ['zh-CN','en']){
      await language(lang);
      assert(text($('title'))==='保存' && text(document.querySelector('#tracks .trackName'))==='音量' &&
        text($('sectionName'))==='删除' && document.title==='保存 · KeyMidi SF2' && signature()===raw,
        'Local names were interpreted as UI commands');
    }
  });
  audio.silence();await language('zh-CN');
  report(views+' English UI states · '+values+' text and accessibility values · '+leaks.size+' untranslated strings');
  if(leaks.size || failures.length){
    report([...failures,...leaks.values()].join('\n'));
    throw Error(failures.length+' workflow failures, '+leaks.size+' untranslated strings');
  }
};
