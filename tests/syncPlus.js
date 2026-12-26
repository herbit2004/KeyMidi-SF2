'use strict';

// Two independently initialized, same-origin editors. The only directory
// available to this fixture is a Map. No system directory or WebRTC is opened.
(()=>{
  const assert=(value,msg)=>{if(!value)throw Error(msg);};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  async function until(check,reason,ms=4500){
    for(let t=0;t<ms;t+=30){if(check())return;await wait(30);}
    throw Error(reason+' · '+($('ksMessage')?.textContent||''));
  }
  const secondary=window.name==='keymidi-test-guest';
  function memoryDirectory(){
    const files=new Map(),name='In-memory directory';
    const handle=key=>({kind:'file',name:key,getFile:async()=>new File([files.get(key)],key),
      async createWritable(){
        let body,stopped=false;
        return {write:async v=>{body=v;},abort:async()=>{stopped=true;},close:async()=>{if(!stopped)files.set(key,body);}};
      }});
    return {name,files,async *values(){for(const key of files.keys())yield handle(key);},
      async getFileHandle(key,opts){
        if(!files.has(key)){
          if(!opts?.create)throw new DOMException('missing','NotFoundError');
          files.set(key,'');
        }
        return handle(key);
      }};
  }
  function api(){
    let baseline,undo,original,prior,requests=0;
    const storage=new Map();
    Object.defineProperty(window,'localStorage',{configurable:true,value:{
      getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
    }});
    const click=id=>{assert($(id)&&!$(id).disabled,'Unavailable '+id);$(id).click();};
    const tab=(name,value)=>{
      const b=document.querySelector('[data-'+name+'="'+value+'"]');assert(b,'No '+name+'/'+value);b.click();
    };
    const note=()=>s.current.notes[0];
    const picker=folder=>Object.defineProperty(window,'showDirectoryPicker',{configurable:true,value:folder?async()=>{requests++;return folder;}:undefined});
    async function seed(title,folder){
      picker(folder);
      const p=Project.create();p.title=title;
      p.tracks[0].notes=[{startTime:0,endTime:1,midiNote:60,velocity:88}];
      p.tracks[0].fontName='not-shared.sf2';
      loadProject(p);await frame();storeDraft();
      baseline=s.snapshot().data;undo=s.undoList;original=s.p;
      prior=storage.get('keymidi.sf2.draft');
    }
    async function open(){
      click('project');
      const label=I18n.lang==='en'?'Sync & collaborate…':'同步与协作…';
      const item=$$('#menu button').find(b=>b.textContent.trim().startsWith(label));
      assert(item&&!menu.hidden,'Missing project action '+label);item.click();await wait(200);await frame();
      assert(dialog.open&&$('kmSync'),'No sync panel');
    }
    function verify(){
      assert(!s.documentRef.syncBranch&&s.p===original&&s.snapshot().data===baseline,'Original document changed');
      assert(s.undoList===undo,'Original undo stack replaced');
      assert(storage.get('keymidi.sf2.draft')===prior,'Original autosave changed');
    }
    function edit(fields){Object.assign(note(),fields);s.commit();}
    async function narrow(){
      for(const width of [720,360,1280]){
        window.frameElement.style.width=width+'px';await frame();
        assert(dialog.scrollWidth<=dialog.clientWidth+1&&dialog.getBoundingClientRect().right<=width+1,'Overflow '+width);
      }
    }
    return {click,tab,seed,open,verify,edit,narrow,note,picker,get:$,session:s,portable:()=>projectData(true),requests:()=>requests,
      joined:()=>!!s.documentRef.syncBranch,isReady:()=>ready,load:file=>importFile(file)};
  }
  window.syncFixture=api();
  if(secondary)return;
  window.addEventListener('load',()=>{
    const check=()=>ready?parent.loaded():setTimeout(check,40);check();
  });
  window.workflow=async report=>{
    const remote=parent.document.createElement('iframe');
    remote.name='keymidi-test-guest';remote.allow='autoplay';
    remote.srcdoc=window.frameElement.srcdoc;parent.document.body.append(remote);
    try{
      await until(()=>remote.contentWindow?.syncFixture?.isReady(),'Second editor did not initialize',15000);
      const a=window.syncFixture,b=remote.contentWindow.syncFixture;
      const folder=memoryDirectory();
      await a.seed('Window A',folder);await b.seed('Window B',folder);
      await a.open();await b.open();
      assert(a.get('ksFolder').disabled&&a.get('ksDownload').disabled&&!a.requests()&&!b.requests(),'Access before project selected');
      await a.narrow();
      a.tab('ksmode','room');a.click('ksSelect');a.click('ksStart');
      const code=document.querySelector('.ksCode').textContent;
      b.tab('ksmode','room');b.tab('ksrole','guest');
      b.get('ksCode').value=code;b.click('ksSelect');b.click('ksStart');
      await until(()=>a.get('ksConfirm')&&b.get('ksConfirm'),'No match');
      a.click('ksConfirm');await wait(100);
      assert(!a.joined()&&!b.joined()&&b.session.p.title==='Window B','Data sent before mutual confirmation');
      b.click('ksConfirm');
      await until(()=>a.joined()&&b.joined()&&b.get('ksEdit'),'No guest copy');
      assert(b.session.p.title==='Window A'&&!b.session.current.fontName,'Unexpected file references');
      assert(!a.portable().includes('"_km"')&&!b.portable().includes('"_km"'),'Private sync identity leaked into project JSON');
      a.click('ksEdit');b.click('ksEdit');await wait(200);
      a.edit({velocity:103});b.edit({endTime:1.625});
      await until(()=>a.note().endTime===1.625&&b.note().velocity===103,'Disjoint edits did not converge');
      assert(a.note().velocity===103&&b.note().endTime===1.625,'Convergence lost one branch');
      a.edit({velocity:44});b.edit({velocity:111});
      await until(()=>a.get('syncBadge').classList.contains('ksConflict'),'Host did not request conflict review');
      await a.open();a.click('ksReview');await a.narrow();
      assert(a.get('ksResolve').disabled,'Review requires a decision');
      a.click('ksTheirs');a.click('ksResolve');
      await until(()=>a.note().velocity===111&&b.note().velocity===111,'Resolution did not converge');
      a.click('ksDisconnect');
      await until(()=>b.get('syncBadge').textContent===a.get('syncBadge').textContent,'Guest did not disconnect');
      a.click('ksEdit');a.edit({velocity:53});await wait(380);
      assert(b.note().velocity===111,'Data leaked after revocation');
      await a.open();await b.open();a.click('ksReturn');b.click('ksReturn');await wait(140);
      a.verify();b.verify();
      report('双窗口真实配对、双向合编、并发冲突逐项确认、停止共享和自动草稿隔离');
      async function chooseFolder(client,create){
        await client.open();client.tab('ksmode','folder');client.click('ksSelect');client.click('ksFolder');
        if(create){
          await until(()=>client.get('ksFresh'),'No start option');client.click('ksFresh');
        }else{
          await until(()=>client.get('ksProjects')?.firstElementChild,'Folder project not listed');
          client.get('ksProjects').firstElementChild.click();
        }
        await until(()=>client.get('ksPause')&&!client.get('ksPause').disabled,'No folder controls');
        client.click('ksPause');client.click('ksEdit');await wait(180);
      }
      await chooseFolder(a,true);await chooseFolder(b,false);
      assert(folder.files.size===1&&a.requests()===1&&b.requests()===1,'Folder authorization count');
      a.edit({velocity:72});b.edit({velocity:110});await a.open();a.click('ksSync');
      await until(()=>folder.files.size>=2&&!a.get('ksSync').disabled,'First append failed');
      await b.open();b.click('ksSync');await until(()=>b.get('ksReview'),'Expected sibling versions');
      b.click('ksReview');b.click('ksMine');b.click('ksResolve');
      await until(()=>folder.files.size===4&&b.get('ksHistoryOpen')&&!b.get('ksHistoryOpen').disabled,'Missing merge snapshot');
      a.click('ksSync');await until(()=>a.note().velocity===110,'Folder fast-forward failed');
      b.click('ksHistoryOpen');await until(()=>b.get('ksHistory')?.children.length===4,'History unavailable');
      b.get('ksHistory').lastElementChild.click();await until(()=>b.get('ksRestore'),'No history preview');b.click('ksRestore');
      await until(()=>b.note().velocity===88&&folder.files.size===5,'Restore did not append a new snapshot');
      a.click('ksReturn');b.click('ksReturn');await wait(150);a.verify();b.verify();
      report('内存目录隔离、并发追加版本、手动同步、解决冲突和版本恢复');
      a.picker(null);await a.open();a.tab('ksmode','folder');
      assert(!a.get('ksFolder'),'Unavailable folder picker should be hidden');
      assert(a.get('ksRecoverMine')&&a.get('ksRecoverIncoming'),'Last conflict copies were not preserved');
      a.click('ksSelect');
      const old=HTMLAnchorElement.prototype.click;
      let href,name;
      try{HTMLAnchorElement.prototype.click=function(){href=this.href;name=this.download;};a.click('ksDownload');}
      finally{HTMLAnchorElement.prototype.click=old;}
      const text=await (await fetch(href)).text();URL.revokeObjectURL(href);
      assert(!text.includes('not-shared.sf2')&&name.endsWith('.kmsync.json'),'Portable snapshot leaked metadata');
      await b.load(new File([text],name));
      assert(b.get('ksAccept')&&!b.joined(),'Snapshot requires a separate confirmation');
      b.click('ksAccept');assert(b.joined()&&b.session.p.title==='Window A','Snapshot import failed');
      b.click('ksReturn');b.verify();a.click('close');
      report('不支持目录 API 的快照下载与回开、显式接收、原工程恢复');
    }finally{remote.remove();}
  };
})();
