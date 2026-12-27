'use strict';
// Test two disposable same-origin editors. Storage, picker and local
// snapshots are isolated. Never request WebRTC or a real directory here.
(()=>{
  const check=(ok,reason)=>{if(!ok)throw Error(reason);};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function until(fn,reason){
    for(let i=0;i<320;i++){if(fn())return;await wait(35);}
    throw Error(reason+' · '+($('ksMessage')?.textContent||''));
  }
  function memory(){
    const files=new Map();
    let block=false;
    const file=name=>({kind:'file',name,
      getFile:async()=>new File([files.get(name)],name),
      async createWritable(){
        let data;
        return {write:async text=>{if(block)throw new DOMException('Mock quota','QuotaExceededError');data=text;},
          abort:async()=>{},close:async()=>files.set(name,data)};
      }});
    return {files,name:'Test directory',block:v=>{block=v;},
      async *values(){for(const key of files.keys())yield file(key);},
      async getFileHandle(key,options){
        if(!files.has(key)){
          if(!options?.create)throw new DOMException('Missing','NotFoundError');
          files.set(key,'');
        }
        return file(key);
      }};
  }
  const child=window.name==='keymidi-recovery';
  const local=new Map(),folder=memory();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,String(v)),removeItem:k=>local.delete(k)
  }});
  Object.defineProperty(window,'showDirectoryPicker',{configurable:true,value:async()=>folder});
  const draft=()=>[local.get('keymidi.sf2.draft'),local.get('keymidi.sf2.draft.ref')].join('|');
  const click=id=>{check($(id)&&!$(id).disabled,'Unavailable '+id);$(id).click();};
  const tab=(id,value)=>document.querySelector('[data-'+id+'="'+value+'"]').click();
  let original;
  async function seed(){
    const p=Project.create(),assign=t=>Object.assign(t,{midiPort:256,midiDevice:'Local Router',channel:4});
    assign(p.tracks[0]).notes.push({startTime:0,endTime:1,midiNote:60,velocity:80});
    const events=assign(Project.track('0:0',1));p.tracks.push(events);
    events.events.push({beat:0,type:'cc',number:11,value:50});
    const bytes=Midi.write(p,1);
    const q=Midi.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),child?'Guest':'Host').project;
    check(q.tracks.length===2&&q.tracks.every(t=>t.midiPort===256),'Named port fixture');
    q.tracks[0].fontId='sf-private-A';q.tracks[0].fontName='Private-A.sf2';
    q.velocityProfiles=[{fontId:'sf-private-A',patch:'0:0',points:[1,29,59,97,127]}];
    q.tracks.push(Project.track('0:0',2,{
      clips:[0,2].map(start=>({start,end:start+1,link:'linked-pair',name:'Pair'})),
      notes:[0,2].map(startTime=>({startTime,endTime:startTime+.5,midiNote:65,velocity:77}))
    }));
    loadProject(q);s.setPracticeRate(.75);s.position=.125;s.selected.add(s.current.notes[0]);
    await wait(150);storeDraft();
    original={p:s.p,draft:draft(),history:s.undoList,selection:s.selected,raw:s.snapshot().data};
    check(original.draft.length>3,'Fixture draft');
  }
  async function open(){
    if(!dialog.open || !$('kmSync'))SyncUI.open();
    await wait(180);
  }
  async function back(){
    await open();click('ksReturn');await wait(160);
    check(s.p===original.p&&s.undoList===original.history&&s.selected===original.selection,'Original identity');
    check(s.snapshot().data===original.raw&&draft()===original.draft,'Original content or draft');
    check(s.practiceRate===.75&&!s.recordTools.steps.enabled&&s.position===.125,'Original rate / step entry / cursor');
  }
  function add(track,value){
    s.p.tracks[track].events.push({type:'cc',beat:.5,number:11,value});s.commit();
  }
  function heard(){
    return s.automation.lanes.get(s.p.tracks[0]).at(.75).cc[11];
  }
  const velocity=()=>s.p.tracks[0].notes[0].velocity;
  function edit(v){s.p.tracks[0].notes[0].velocity=v;s.commit();}
  function restoreTab(){
    // Synthetic persisted lifecycle only. No navigation or real BFCache required.
    for(const type of ['pagehide','pageshow'])window.dispatchEvent(new PageTransitionEvent(type,{persisted:true}));
  }
  window.syncRecovery={seed,open,back,get:$,click,tab,s,add,heard,edit,velocity,restoreTab,loaded:()=>ready};
  if(child)return;
  window.addEventListener('load',()=>{
    const loaded=()=>ready?parent.loaded():setTimeout(loaded,40);loaded();
  });
  window.workflow=async report=>{
    const guest=parent.document.createElement('iframe');
    guest.name='keymidi-recovery';guest.allow='autoplay';guest.srcdoc=window.frameElement.srcdoc;
    parent.document.body.append(guest);
    try{
      await until(()=>guest.contentWindow?.syncRecovery?.loaded(),'Guest initialization');
      const b=guest.contentWindow.syncRecovery;
      await seed();await b.seed();await open();await b.open();
      tab('ksmode','room');click('ksSelect');click('ksStart');
      b.tab('ksmode','room');b.tab('ksrole','guest');
      b.get('ksCode').value=document.querySelector('.ksCode').textContent;b.click('ksSelect');b.click('ksStart');
      await until(()=>$('ksConfirm')&&b.get('ksConfirm'),'Handshake');click('ksConfirm');b.click('ksConfirm');
      await until(()=>$('ksEdit')&&b.get('ksEdit'),'Mount');
      const clean=x=>!/(sf-private-A|Private-A\.sf2|Local Router|"midiFile")/i.test(x);
      check(clean(JSON.stringify(b.s.p)),'Private metadata reached guest');
      check(s.p.velocityProfiles[0].fontId==='sf-private-A'&&s.p.tracks[0].midiDevice==='Local Router','Host lost metadata');
      click('ksEdit');b.click('ksEdit');await wait(180);
      add(0,91);b.add(1,68);
      await until(()=>$('syncBadge').classList.contains('ksConflict'),'Simultaneous curve collision');
      await open();
      // Resolve in the same JS turn as a local edit, before the sync
      // debounce can publish it. The stale host head must never win.
      s.p.title='Edited during conflict';s.commit();
      click('ksReview');check($('ksConflicts').textContent.includes('CC 11'),'Control conflict label');
      click('ksTheirs');click('ksResolve');
      check(s.p.title==='Edited during conflict'&&$('ksResolve'),'Lost local edit during fast review');
      await until(()=>$('ksResolve')?.disabled,'Updated conflict needs fresh choices');
      click('ksTheirs');click('ksResolve');
      check(s.p.title==='Edited during conflict','Concurrent host title disappeared');
      // The guest already hears its own value before the host sends the
      // merge. The independent title proves the merge really arrived.
      await until(()=>b.s.p.title==='Edited during conflict'&&heard()===68&&b.heard()===68&&
        b.s.p.tracks.flatMap(t=>t.events).filter(e=>e.number===11&&e.beat===.5).length===1,'Guest missing merged title or curve');
      check(s.p.tracks.flatMap(t=>t.events).filter(e=>e.number===11&&e.beat===.5).length===1,'Host duplicate');
      report('Named SMF port · one shared CC11 after concurrent gestures · private bank and archive isolated');
      restoreTab();
      await until(()=>$('ksReturn')&&!$('ksDisconnect')&&!b.get('syncBadge').textContent.includes('Live')&&
        b.get('syncBadge').textContent===$('syncBadge').textContent,'Persisted page kept a stale link');
      click('ksEdit');await wait(180);edit(107);s.recordTools.steps.enable(true);await wait(420);
      check(b.velocity()===80,'Post-disconnect edit transmitted');
      await back();await b.back();
      await open();tab('ksmode','folder');click('ksLast');click('ksAccept');
      check(velocity()===107&&s.p.midiFile&&s.p.velocityProfiles[0].fontId==='sf-private-A','Private tab recovery');
      const realClick=HTMLAnchorElement.prototype.click;
      let url;
      try{HTMLAnchorElement.prototype.click=function(){url=this.href;};click('ksDownload');}
      finally{HTMLAnchorElement.prototype.click=realClick;}
      const text=await (await fetch(url)).text();URL.revokeObjectURL(url);
      check(clean(text)&&SyncCore.decode(text).score.tracks[0].notes[0].velocity===107,'Unsafe recovered export');
      await back();
      report('Synthetic pagehide/pageshow · disconnect · independent draft · private recovery and re-export');
      await open();tab('ksmode','room');click('ksSelect');click('ksStart');
      restoreTab();check($('ksStart')?.disabled&&!document.querySelector('.ksCode'),'Stale invitation survived');
      tab('ksmode','folder');click('ksSelect');click('ksFolder');
      await until(()=>$('ksFresh'),'Folder');click('ksFresh');
      await until(()=>$('ksPause')&&!$('ksPause').disabled,'Folder ready');click('ksPause');
      click('ksEdit');await wait(180);edit(113);await open();click('ksHistoryOpen');
      await until(()=>$('ksHistory')?.firstElementChild,'History');$('ksHistory').firstElementChild.click();
      await until(()=>$('ksRestore'),'History preview');folder.block(true);click('ksRestore');
      await until(()=>$('ksRestore')&&!$('ksRestore').disabled&&$('ksMessage').textContent.includes(I18n.lang==='en'?'Restore cancelled':'已取消恢复'),'Restore did not stop on save failure');
      check(velocity()===113&&draft()===original.draft,'Edit lost on write failure');
      folder.block(false);click('ksRestore');
      await until(()=>velocity()===80&&$('ksReturn')&&[...folder.files.values()].filter(Boolean).length===3,'Restore retry');
      const saved=[...folder.files.values()].filter(Boolean);
      check(saved.every(clean)&&saved.some(t=>SyncCore.decode(t).score.tracks[0].notes[0].velocity===113),'Missing pre-restore version');
      await back();s.p.tracks[2].notes[0].velocity=102;s.commit();
      check(s.p.tracks[2].notes[1].velocity===102&&s.p.tracks[2].clips.every(m=>m.link),'Original clip link lost');
      report('Quota failure preserved current edit · retry saved it before restore · original links still editable');
    }finally{guest.remove();}
  };
})();
