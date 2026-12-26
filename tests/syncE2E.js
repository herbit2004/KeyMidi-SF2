'use strict';

// This fixture runs only inside tests/workflow.html. It uses the actual WebRTC
// transport, native SDP and the editor's own confirmation UI in two documents.
// Never use a system picker, an audio input, a clipboard or a signalling server.
(()=>{
  const guest=window.name==='keymidi-sync-e2e-peer';
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const wait=ms=>new Promise(done=>setTimeout(done,ms));
  const frame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  const tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const privateData=/local-(?:A|B|guest)\.(?:wav|sf2)|ref-[abf]{64}|"reference"\s*:|"font(?:Id|Name)"\s*:/;
  async function until(check,reason,timeout=6500){
    const deadline=performance.now()+timeout;
    do{
      if(check())return;
      await wait(35);
    }while(performance.now()<deadline);
    throw Error(reason);
  }
  function descriptor(id){
    return {id:'ref-'+(id==='A'?'a':id==='B'?'b':'f').repeat(64),name:'local-'+id+'.wav',size:65437,
      duration:2.4375,offset:.1875,volume:.43,muted:true};
  }
  function memoryDirectory(){
    const files=new Map(),activity={A:0,B:0},writes=[],owners=new Map();
    let barrier=null,bad=false;
    function commit(actor,key,value){
      assert(!files.get(key)&&typeof value==='string','Existing snapshot was overwritten');
      const r=SyncCore.decode(value);
      assert(SyncStore.filename(r)===key,'Snapshot identity mismatch');
      assert(!privateData.test(value),'A private reference entered a snapshot');
      files.set(key,value);writes.push([actor,key]);owners.set(key,actor);
    }
    function together(){
      assert(!barrier,'Write barrier already active');
      let release;
      const waiting=new Promise(done=>release=done);
      barrier={pending:[],release,waiting};
    }
    function handle(actor){
      const mark=()=>activity[actor]++;
      function file(key){
        return {kind:'file',name:key,
          async getFile(){mark();return new File([files.get(key)],key);},
          async createWritable(opts){
            mark();assert(opts.mode==='exclusive','A snapshot must request an exclusive writer');
            let value,cancelled=false;
            return {async write(text){mark();value=text;},async abort(){cancelled=true;},
              async close(){
                mark();if(cancelled)return;
                const gate=barrier;
                if(!gate){commit(actor,key,value);return;}
                gate.pending.push([actor,key,value]);
                if(gate.pending.length===2){
                  barrier=null;
                  try{
                    assert(gate.pending[0][0]!==gate.pending[1][0],'Expected two different writers');
                    for(const part of gate.pending)commit(...part);
                  }finally{gate.release();}
                }
                await gate.waiting;
              }};
          }};
      }
      return {name:'In-memory sync fixture',kind:'directory',
        async *values(){
          mark();
          yield {kind:'directory',name:'do-not-descend'};
          yield {kind:'file',name:'unrelated.txt',async getFile(){bad=true;throw Error('Unrelated read');}};
          for(const key of files.keys())yield file(key);
        },
        async getFileHandle(key,options){
          mark();
          if(!SyncStore.entry(key)){bad=true;throw Error('Unrelated access');}
          if(!files.has(key)){
            if(!options?.create)throw new DOMException('Missing','NotFoundError');
            files.set(key,'');
          }
          return file(key);
        }};
    }
    function verify(){
      assert(!bad,'Unrelated files were accessed');
      assert(writes.length===files.size,'A snapshot was replaced or left empty');
      const rows=[...files.entries()].map(([name,value])=>{
        assert(!privateData.test(name+value),'A private resource was persisted');
        return SyncCore.decode(value);
      });
      assert(SyncCore.heads(rows).length===1,'Unresolved folder fork');
      return rows;
    }
    return {files,activity,writes,owners,together,handle,verify,dispose(){barrier?.release();barrier=null;}};
  }
  function editor(){
    const store=new Map(),id=guest?'B':'A';
    const rtc={link:null,parts:0,whole:0,edits:0,handshakes:0,invalid:false,offered:0,hosts:0,errors:0,completed:false};
    const storage={getItem:key=>store.get(key)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
    Object.defineProperty(window,'localStorage',{configurable:true,value:storage});
    let pickerCalls=0,original,watch=false,polls=0,hiddenHandle;
    // Keep the real subscription and its visibility, pause and teardown
    // conditions. Shorten the 10-second interval in this test document only.
    const interval=window.setInterval;
    window.setInterval=function(callback,delay,...args){
      if(!watch||delay!==10000)return interval.call(window,callback,delay,...args);
      return interval.call(window,()=>{polls++;callback(...args);},240);
    };
    Object.defineProperty(window,'showDirectoryPicker',{configurable:true,value:async opts=>{
      assert(hiddenHandle&&opts?.mode==='readwrite','Unexpected directory request');
      pickerCalls++;return hiddenHandle;
    }});
    // Observe messages before encoding and immediately before the real
    // RTCDataChannel send. No SDP, candidate address or packet is logged.
    const direct=SyncLink.Direct.prototype,local=direct.local,write=direct.write,close=direct.close;
    const send=SyncLink.Pair.prototype.send,wire={score:0,edit:0};
    SyncLink.Pair.prototype.send=function(value){
      assert(!privateData.test(JSON.stringify(value)),'Local metadata reached the selected transport');
      if(value.kind==='score'||value.kind==='edit')wire[value.kind]++;
      return send.apply(this,arguments);
    };
    let monitor,start=0,last='',historyStates=[],before='',traffic='';
    const safeFlag=state=>new Set(['new','gathering','complete','checking','connecting','open','closing','connected',
      'disconnected','completed','failed','closed','stable','have-local-offer','have-remote-offer',
      'have-local-pranswer','have-remote-pranswer']).has(state)?state:'-';
    function states(d){
      const pc=d.pc;
      return [pc.signalingState,pc.iceGatheringState,pc.iceConnectionState,pc.connectionState,d.channel?.readyState].map(safeFlag).join('/');
    }
    const elapsed=()=>Math.round((performance.now()-start)/100)/10;
    function record(d){
      if(before)return;
      const state=states(d);
      if(last!==state&&historyStates.length<18){historyStates.push(elapsed()+'s '+state);last=state;}
    }
    async function probe(d){
      try{
        const report=await d.pc.getStats();
        const n={l:0,r:0,p:0,ok:0,s:0,a:0};
        report.forEach(x=>{
          if(x.type==='local-candidate')n.l++;
          if(x.type==='remote-candidate')n.r++;
          if(x.type==='candidate-pair'){
            n.p++;if(x.state==='succeeded')n.ok++;
            n.s+=Number(x.requestsSent)||0;n.a+=Number(x.responsesReceived)||0;
          }
        });
        if(!before)traffic=[n.l,n.r,n.p,n.ok,n.s,n.a].join('/');
      }catch{}
    }
    direct.close=function(reason){
      if(!before){
        record(this);
        const code=['closed','connection','signal','peer','pair','invalid','noRoute','noHost','size'].includes(reason)?reason:'other';
        before=elapsed()+'s '+code+' '+states(this);
        clearInterval(monitor);
      }
      return close.apply(this,arguments);
    };
    let buffer='';
    direct.local=async function(...args){
      rtc.link=this;start=performance.now();record(this);
      for(const type of ['icegatheringstatechange','connectionstatechange','iceconnectionstatechange','signalingstatechange','datachannel']){
        this.pc.addEventListener(type,()=>{record(this);if(!before)probe(this);},true);
      }
      monitor=interval.call(window,()=>{if(!before)probe(this);},360);
      assert(this.pc instanceof window.RTCPeerConnection,'Native RTCPeerConnection required');
      this.pc.addEventListener('icecandidate',e=>{
        if(e.candidate?.type==='host')rtc.hosts++;
        if(!e.candidate)rtc.completed=true;
      });
      this.pc.addEventListener('icecandidateerror',()=>rtc.errors++);
      const cfg=this.pc.getConfiguration();
      assert(!cfg.iceServers?.length,'External ICE services were configured');
      return local.apply(this,args);
    };
    direct.write=function(text){
      const part=JSON.parse(text);
      if(part.type==='part'){
        rtc.parts++;
        buffer+=part.data;
        if(part.i===part.count-1){
          try{
            assert(!privateData.test(buffer),'Private reference in WebRTC payload');
            const decoded=JSON.parse(buffer);
            if(decoded.kind==='score'){
              rtc.whole++;SyncCore.validate(decoded.revision);
            }else if(decoded.kind==='edit')rtc.edits++;
          }catch(e){rtc.invalid=true;throw e;}
          finally{buffer='';}
        }
      }else if(['knock','welcome','ok'].includes(part.type))rtc.handshakes++;
      return write.call(this,text);
    };
    const get=$;
    const item=()=>s.current.notes[0];
    const click=id=>{
      const el=get(id);
      assert(el?.isConnected&&!el.disabled,'Unavailable '+id);el.click();
    };
    const tab=(name,key)=>{
      const el=document.querySelector('[data-'+name+'="'+key+'"]');
      assert(el,'Unavailable tab '+name+'/'+key);el.click();
    };
    function captureDraft(){
      return [store.get('keymidi.sf2.draft'),store.get('keymidi.sf2.draft.ref')].join('|');
    }
    async function seed(handle){
      hiddenHandle=handle;
      const p=Project.create();p.title='Fixture '+id;
      p.reference=descriptor(id);
      p.tracks[0].fontName='local-'+id+'.sf2';
      // Data-only notes. The muted padding exercises ordered chunk delivery.
      p.tracks[0].notes=[{startTime:0,endTime:1,midiNote:60,velocity:88}];
      for(let i=0;i<80;i++)p.tracks[0].notes.push({startTime:2+i*.125,endTime:2.0625+i*.125,midiNote:60,velocity:50,muted:true});
      loadProject(p);s.position=.25;s.selected.add(item());s.copy();
      await frame();storeDraft();
      original={score:s.p,raw:s.snapshot().data,doc:s.documentRef,undo:s.undoList,redo:s.redoList,last:s.last,
        selected:s.selected,clipboard:s.clipboard,position:s.position,draft:captureDraft()};
      assert(original.draft.length>1,'Fixture autosave unavailable');
      assert(!s.documentRef.syncBranch&&get('syncBadge').hidden,'Sharing enabled before opt-in');
    }
    function verify(){
      assert(s.p===original.score&&s.snapshot().data===original.raw,'Original score changed');
      assert(s.documentRef===original.doc&&s.undoList===original.undo&&s.redoList===original.redo&&s.last===original.last,'Original history changed');
      assert(s.selected===original.selected&&s.selected.has(item())&&s.clipboard===original.clipboard,'Selection or clipboard lost');
      assert(s.position===original.position&&get('syncBadge').hidden,'Original cursor or status lost');
      assert(captureDraft()===original.draft,'Original autosave changed');
      assert(s.p.reference.name===descriptor(id).name,'Original reference lost');
    }
    async function open(){
      if(dialog.open&&get('kmSync'))return;
      click('project');
      const entry=$$('#menu button').find(b=>b.textContent.trim().startsWith(SyncUI.label()));
      assert(entry&&!menu.hidden,'Sync command missing');entry.click();
      await until(()=>dialog.open&&get('kmSync'),'No sync dialog');
      await wait(190);await frame();
    }
    async function editView(){
      click('ksEdit');await until(()=>!dialog.open,'Copy editor not visible');await wait(175);
    }
    function edit(fields){
      assert(s.documentRef.syncBranch&&!dialog.open,'Edit outside an active copy');
      Object.assign(item(),fields);s.commit();
    }
    function history(redo=false){
      const key=redo?'redo':'undo';click(key);
      assert(s.documentRef.syncBranch,'Undo left the copy');
    }
    async function back(){
      await open();click('ksReturn');await wait(190);await frame();verify();
    }
    function privateReference(){
      s.p.reference=descriptor('guest');s.commit();
    }
    function rtcOpen(){
      const d=rtc.link;
      return !!d&&(d.pc.connectionState==='connected'||['connected','completed'].includes(d.pc.iceConnectionState))&&
        d.channel?.readyState==='open'&&d.channel.ordered&&d.channel.protocol===SyncLink.protocol&&
        !d.pc.getSenders?.().length&&!d.pc.getReceivers?.().length;
    }
    async function diagnostic(){
      const peer=rtc.link,pc=peer?.pc;
      if(!pc)return id+' · no peer';
      // Whitelisted state labels and aggregate counts only. Never stringify
      // stats objects, candidate values, addresses, session text or errors.
      const flag=safeFlag;
      const count=d=>(d?.sdp?.match(/^a=candidate:/gm)||[]).length;
      const n={local:0,remote:0,pairs:0,nominated:0,succeeded:0};
      try{
        const stats=await Promise.race([pc.getStats(),wait(900).then(()=>null)]);
        stats?.forEach(x=>{
          if(x.type==='local-candidate')n.local++;
          if(x.type==='remote-candidate')n.remote++;
          if(x.type==='candidate-pair'){
            n.pairs++;if(x.nominated)n.nominated++;
            if(x.state==='succeeded')n.succeeded++;
          }
        });
      }catch{}
      return id+' · signal='+flag(pc.signalingState)+' gather='+flag(pc.iceGatheringState)+
        ' candidates(sent/local/remote)='+rtc.offered+'/'+count(pc.localDescription)+'/'+count(pc.remoteDescription)+
        ' events(host/end/error)='+rtc.hosts+'/'+Number(rtc.completed)+'/'+rtc.errors+
        ' ice='+flag(pc.iceConnectionState)+' pc='+flag(pc.connectionState)+' data='+flag(peer.channel?.readyState)+
        ' stats(local/remote/pairs/ok/selected)='+[n.local,n.remote,n.pairs,n.succeeded,n.nominated].join('/')+
        ' pair='+Number(!!peer.pair)+' hellos='+rtc.handshakes+' confirmed='+Number(!!peer.pair?.ready)+
        ' masked='+rtc.masked+'\n  beforeClose='+before+' stats-before(local/remote/pairs/ok/requests/responses)='+traffic+
        '\n  signal/gather/ICE/PC/channel '+historyStates.join(' → ');
    }
    return {get,click,tab,seed,verify,open,editView,edit,item,history,back,privateReference,rtcOpen,diagnostic,rtc,session:s,
      ready:()=>ready,joined:()=>!!s.documentRef.syncBranch,conflict:()=>get('syncBadge').classList.contains('ksConflict'),
      stamp:()=>get('syncBadge').textContent,pickerCalls:()=>pickerCalls,polls:()=>polls,watch:value=>watch=value,
      marker:()=>document.querySelector('.ksChallenge')?.textContent,wire,
      code:()=>document.querySelector('.ksCode')?.textContent,
      available:()=>typeof window.RTCPeerConnection==='function',draftSafe:()=>captureDraft()===original.draft,
      cleanup(){
        watch=false;window.setInterval=interval;
        SyncUI.beforeLoad();if(dialog.open)dialog.close();
        SyncLink.Pair.prototype.send=send;
        clearInterval(monitor);direct.local=local;direct.write=write;direct.close=close;rtc.link?.close();rtc.link=null;buffer='';hiddenHandle=null;
      }};
  }
  window.syncEndpoint=editor();
  if(guest)return;
  window.addEventListener('load',()=>{
    const check=()=>ready?parent.loaded():setTimeout(check,40);check();
  });

  async function subscribe(client,fresh){
    client.watch(true);
    await client.open();
    client.tab('ksmode','folder');
    assert(client.get('ksFolder').disabled&&!client.pickerCalls(),'Folder opened before explicit selection');
    client.click('ksSelect');client.click('ksFolder');
    if(fresh){
      await until(()=>client.get('ksFresh'),'No new folder action');
      client.click('ksFresh');
    }else{
      await until(()=>client.get('ksProjects')?.firstElementChild,'No existing folder project');
      client.get('ksProjects').firstElementChild.click();
    }
    await until(()=>client.joined()&&client.get('ksPause')&&!client.get('ksPause').disabled,'Folder subscription failed');
    client.watch(false);
    assert(client.pickerCalls()===1,'Unexpected chooser count');
    await client.editView();
  }
  async function undoRoundTrip(a,b){
    const start=a.item().velocity;
    for(const velocity of [63,76,94]){
      a.edit({velocity});
      await until(()=>b.item().velocity===velocity,'Edit did not reach the other copy');
    }
    for(const [redo,velocity] of [[false,76],[false,63],[false,start],[true,63],[true,76],[true,94]]){
      await until(()=>!a.get(redo?'redo':'undo').disabled,'History control disabled');
      a.history(redo);
      assert(a.item().velocity===velocity,'Wrong local undo/redo state');
      await until(()=>b.item().velocity===velocity,'History step did not replicate');
      assert(a.draftSafe()&&b.draftSafe(),'Undo or redo overwrote an original draft');
    }
  }
  async function folders(a,b,dir,report){
    await subscribe(a,true);await subscribe(b,false);
    assert(dir.writes.length===1&&a.session.p.reference.name==='local-A.wav','Unexpected initial folder write');
    assert(!b.session.p.reference&&!b.session.current.fontName,'A local reference reached the other folder copy');
    b.privateReference();
    await until(()=>a.polls()>=2&&b.polls()>=2,'The folder subscriptions did not start');
    assert(dir.writes.length===1,'Changing local audio metadata created a shared revision');
    a.edit({velocity:99});
    await until(()=>b.item().velocity===99,'No automatic folder update A → B');
    b.edit({endTime:1.625});
    await until(()=>a.item().endTime===1.625,'No automatic folder update B → A');
    assert(a.session.p.reference.name==='local-A.wav'&&b.session.p.reference.name==='local-guest.wav','Local audio descriptor was replaced');
    assert(a.draftSafe()&&b.draftSafe(),'Folder edits reached original drafts');
    report(tr('两个内存目录订阅者自动接收编辑，参考音频描述与原草稿保持独立',
      'Two folder subscribers receive edits automatically while audio references and original drafts stay private.'));
    const base=dir.writes.length;
    dir.together();
    a.edit({velocity:37});b.edit({velocity:113});
    await until(()=>a.conflict()&&b.conflict(),'Both subscribers must see the same fork');
    assert(dir.writes.length===base+2,'A concurrent edit was lost');
    assert(a.item().velocity===37&&b.item().velocity===113,'A conflicting value was picked without review');
    b.session.p.reference.volume=.67;b.session.commit();
    await a.open();
    a.click('ksReview');
    await until(()=>a.get('ksProgress'),'No conflict details');
    assert(a.get('ksResolve').disabled,'Missing explicit conflict choice');
    a.click('ksTheirs');a.click('ksResolve');
    await until(()=>!a.conflict()&&!b.conflict()&&a.item().velocity===113&&b.item().velocity===113,
      'A second reviewer stayed stuck after the other window resolved both parents');
    const rows=dir.verify();
    assert(b.session.p.reference.volume===.67,'A local reference change was lost during conflict review');
    assert(rows.length===base+3&&rows.at(-1).parents.length===2,'Unexpected number of merge snapshots');
    const parents=new Set(rows.at(-1).parents);
    assert(rows.slice(-3,-1).every(row=>parents.has(row.id)),'Merge omitted a concurrent parent');
    await until(()=>a.get('ksPause')&&!a.get('ksPause').disabled,'Folder controls busy');
    a.click('ksPause');
    b.edit({endTime:1.875});
    await until(()=>dir.writes.length===base+4,'Active subscriber did not save while its peer was paused');
    await wait(580);
    assert(a.item().endTime===1.625,'A paused subscription applied a remote change');
    a.click('ksPause');
    await until(()=>a.item().endTime===1.875,'Resume did not retrieve the latest head');
    await a.editView();
    await undoRoundTrip(a,b);
    assert(a.session.p.reference.name==='local-A.wav'&&b.session.p.reference.name==='local-guest.wav','Folder undo lost local metadata');
    await a.open();a.click('ksDisconnect');
    const stopped=dir.activity.A,count=dir.writes.length;
    b.edit({velocity:82});
    await until(()=>dir.writes.length===count+1,'Connected folder copy no longer saves');
    await wait(550);
    assert(dir.activity.A===stopped&&a.item().velocity===94,'Disconnected copy continued accessing the folder');
    assert(a.pickerCalls()===1&&b.pickerCalls()===1,'Folder access was silently reacquired');
    await a.back();await b.back();dir.verify();
    report(tr('同一冲突只追加一次合并，暂停恢复、三步撤销重做、断开和原工程恢复通过',
      'A single resolution settles both subscribers. Pause, resume, three undo/redo steps and disconnect preserve originals.'));
  }
  function signal(client,role){
    const raw=client.get('ksLocal').value;
    const {sdp}=SyncLink.description(raw,role);
    client.rtc.offered=(sdp.match(/^a=candidate:/gm)||[]).length;
    client.rtc.masked=(sdp.match(/^a=candidate:[^\r\n]*\.local\s/gm)||[]).length;
    assert(!privateData.test(raw)&&!raw.includes('Fixture '),'Score metadata in signalling');
    assert(!/^m=(?:audio|video)\s/m.test(sdp),'Media stream proposed');
    assert(sdp.split(/\r?\n/).filter(line=>line.startsWith('a=candidate:')).every(line=>/\styp host(?:\s|$)/.test(line)),
      'Non-local ICE route');
    return raw;
  }
  async function direct(a,b,report){
    function route(){
      if(a.get('ksUseRoom')||b.get('ksUseRoom')){
        const err=Error('Native WebRTC has no usable local route. Same-browser collaboration remains available.');
        err.unavailable=true;throw err;
      }
      return true;
    }
    await a.open();await b.open();
    a.tab('ksmode','direct');a.tab('ksrole','host');
    b.tab('ksmode','direct');b.tab('ksrole','guest');
    route();
    assert(a.available()&&b.available(),'This browser does not expose native WebRTC.');
    assert(a.get('ksStart').disabled&&b.get('ksStart').disabled&&!a.rtc.link&&!b.rtc.link,'Connection started before opt-in');
    a.click('ksSelect');a.click('ksStart');
    await until(()=>route()&&a.get('ksLocal')?.value,'No native WebRTC invitation. Check local candidate gathering.',16000);
    const offer=signal(a,'offer');
    b.get('ksRemote').value=offer;b.click('ksSelect');b.click('ksStart');
    await until(()=>route()&&b.get('ksLocal')?.value,'No native WebRTC reply. Check local candidate gathering.',16000);
    a.get('ksRemote').value=signal(b,'answer');a.click('ksConnect');
    await until(()=>route()&&a.get('ksConfirm')&&b.get('ksConfirm')&&a.rtcOpen()&&b.rtcOpen(),
      'A native local data channel did not connect. Check host candidates and browser network permissions.',18000);
    assert(a.marker()&&a.marker()===b.marker(),'Mismatched confirmation codes');
    assert(!a.joined()&&!b.joined()&&!a.rtc.parts&&!b.rtc.parts,'Data sent before confirmations');
    a.click('ksConfirm');
    await until(()=>b.get('ksMessage')?.textContent,'Partner confirmation did not arrive');
    assert(!a.joined()&&!b.joined()&&b.session.p.title==='Fixture B'&&!a.rtc.parts&&!b.rtc.parts,
      'One-sided confirmation exposed project data');
    b.click('ksConfirm');
    await until(()=>a.joined()&&b.joined()&&a.get('ksEdit')&&b.get('ksEdit'),'No native RTC score transfer');
    assert(a.rtc.whole===1&&b.rtc.whole===0&&a.rtc.parts>1,'Expected one multi-part host score');
    assert(b.session.p.title==='Fixture A'&&b.session.current.notes.length===81,'Incomplete initial copy');
    assert(!b.session.p.reference&&!b.session.current.fontName,'Private references arrived in the initial copy');
    assert(a.rtc.handshakes>=2&&b.rtc.handshakes>=2,'Missing native peer handshake');
    report(tr('原生 WebRTC 数据通道完成手动邀请、双边确认和分块传输，没有音视频轨或外部 ICE 服务',
      'Native WebRTC uses manual signalling, mutual confirmation and chunked transfer without media tracks or external ICE servers.'));
    await collaborate(a,b,report,true);
  }
  async function useRoom(a,b,report){
    assert(!a.joined()&&!b.joined()&&!a.rtc.parts&&!b.rtc.parts,'Unexpected data before choosing the fallback');
    for(const client of [a,b]){
      if(client.rtc.link)await until(()=>client.rtc.link.closed&&client.get('ksUseRoom'),
        'No clear alternative after failed connectivity check',7000);
      if(client.get('ksUseRoom')){
        assert(client.get('ksMessage').textContent,'Missing local network compatibility notice');
        client.click('ksUseRoom');
      }else client.tab('ksmode','room');
      assert(!client.get('ksSelect').checked&&client.get('ksStart').disabled&&!client.code(),'Consent silently reused for another transport');
    }
    a.click('ksSelect');a.click('ksStart');
    assert(a.code(),'No fresh same-browser code');
    b.get('ksCode').value=a.code();b.click('ksSelect');b.click('ksStart');
    await until(()=>a.get('ksConfirm')&&b.get('ksConfirm'),'No same-browser match');
    assert(a.marker()&&a.marker()===b.marker(),'Same-browser confirmation codes differ');
    a.click('ksConfirm');
    await until(()=>b.get('ksMessage')?.textContent,'No confirmation from the other browser window');
    assert(!a.joined()&&!b.joined()&&!a.wire.score&&!b.wire.score,'Same-browser room shared before consent');
    b.click('ksConfirm');
    await until(()=>a.joined()&&b.joined()&&a.get('ksEdit')&&b.get('ksEdit'),'No same-browser score transfer');
    assert(b.session.p.title==='Fixture A'&&b.session.current.notes.length===81,'Incomplete same-browser copy');
    assert(!b.session.p.reference&&!b.session.current.fontName,'Local metadata in the same-browser copy');
    report(tr('本机 WebRTC 未连通。手动改用同机合编后重新授权，并通过原生 BroadcastChannel 双方确认',
      'Native WebRTC was unavailable. Explicitly switched to This device and reconfirmed both sides over BroadcastChannel.'));
    await collaborate(a,b,report,false);
  }
  async function collaborate(a,b,report,native){
    assert(a.wire.score===1&&b.wire.score===0,'Unexpected score transfer');
    await a.editView();await b.editView();
    const previous=b.wire.edit;
    b.privateReference();await wait(450);
    assert(b.wire.edit===previous,'Private reference-only edit went over the transport');
    a.edit({velocity:98});b.edit({endTime:1.75});
    await until(()=>a.item().endTime===1.75&&b.item().velocity===98,'Crossed edits failed to merge');
    assert(a.item().velocity===98&&b.item().endTime===1.75,'One crossed edit was lost');
    await undoRoundTrip(a,b);
    assert(a.session.p.reference.name==='local-A.wav'&&b.session.p.reference.name==='local-guest.wav','Merge or undo replaced local metadata');
    a.edit({velocity:42});b.edit({velocity:105});
    await until(()=>a.conflict(),'The host did not hold a conflicting real-time edit');
    await a.open();a.click('ksReview');
    await until(()=>a.get('ksProgress'),'No live conflict details');
    assert(a.get('ksResolve').disabled,'Conflict accepted before confirmation');
    a.click('ksTheirs');a.click('ksResolve');
    await until(()=>!a.conflict()&&a.item().velocity===105&&b.item().velocity===105&&b.stamp()===a.stamp(),
      'The guest and host did not converge');
    assert(a.wire.edit>=9&&b.wire.edit>=2,'Missing incremental edits');
    if(native)assert(a.rtc.edits>=9&&b.rtc.edits>=2&&!a.rtc.invalid&&!b.rtc.invalid,'Missing or invalid native edit packets');
    else assert(!a.rtc.parts&&!b.rtc.parts,'The rejected native route carried project data');
    assert(a.draftSafe()&&b.draftSafe(),'Shared edit reached an original autosave');
    a.click('ksDisconnect');
    await until(()=>a.stamp()===b.stamp(),'Other window did not disconnect');
    if(native)await until(()=>a.rtc.link.closed&&b.rtc.link.closed&&a.rtc.link.pc.signalingState==='closed'&&b.rtc.link.pc.signalingState==='closed',
      'Native peer was not released');
    const sent=a.wire.edit;
    await a.editView();a.edit({velocity:49});await wait(420);
    assert(a.wire.edit===sent&&b.item().velocity===105,'Score sent after revocation');
    await a.back();await b.back();
    report((native?'WebRTC':'BroadcastChannel')+' · '+tr('双向增量、并发冲突、连续撤销重做、参考音频隔离和关闭后停止发送通过',
      'Bidirectional edits, conflict resolution, repeated undo/redo, private audio references and peer revocation passed.'));
  }
  window.workflow=async report=>{
    const remote=parent.document.createElement('iframe');
    remote.name='keymidi-sync-e2e-peer';
    remote.srcdoc=window.frameElement.srcdoc;
    const folder=memoryDirectory(),a=window.syncEndpoint;
    let b;
    try{
      parent.document.body.append(remote);
      await until(()=>remote.contentWindow?.syncEndpoint?.ready(),'Second editor initialization timed out',16000);
      b=remote.contentWindow.syncEndpoint;
      await a.seed(folder.handle('A'));await b.seed(folder.handle('B'));
      if(!new URLSearchParams(parent.location.search).has('directOnly'))await folders(a,b,folder,report);
      try{await direct(a,b,report);}
      catch(error){
        const states=await Promise.all([a.diagnostic(),b.diagnostic()]);
        for(const summary of states)report(summary);
        if(!error.unavailable||!new URLSearchParams(parent.location.search).has('fallback'))throw error;
        await useRoom(a,b,report);
      }
    }finally{
      folder.dispose();
      try{a.cleanup();}finally{b?.cleanup();remote.remove();}
    }
  };
})();
