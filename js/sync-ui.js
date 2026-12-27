'use strict';

const SyncUI=(()=>{
  const S=SyncCore,D=SyncStore,L=SyncLink;
  const tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const label=()=>tr('同步与协作…','Sync & collaborate…');
  const local=()=>tr('我的版本','Mine'),other=()=>tr('传入版本','Incoming');
  const formatDate=n=>new Date(n).toLocaleString(I18n.lang==='en'?'en':'zh-CN',
    {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  const message=err=>({
    invalid:tr('消息未通过验证。','Message validation failed.'),
    schema:tr('快照与当前版本不兼容。','Incompatible snapshot version.'),
    identity:tr('快照内的标识不一致。','Snapshot identities do not match.'),
    size:tr('协作副本上限为 8 MB，请先拆分工程。','The 8 MB copy limit was reached. Split this project first.'),
    peer:tr('对方已断开。','Your partner disconnected.'),
    closed:tr('已断开授权。','Access disconnected.'),
    connection:tr('连接已断开。','Connection lost.'),
    unsupported:tr('当前浏览器不支持该方式，可导入或导出快照。','Unavailable here. Use snapshot import or export.'),
    pair:tr('双方都需确认。','Both people need to confirm.'),
    code:tr('请填写完整的 20 位配对码。','Enter the 20-character code.'),
    signal:tr('请检查直连信息和本机网络。','Check the direct connection details and local network.'),
    noHost:tr('浏览器未提供本机直连地址。同一浏览器可用同机合编，跨设备可交换工程快照。',
      'The browser provided no local route. Use This device in the same browser or exchange snapshots across devices.'),
    noRoute:tr('无法建立直连。请确认双方网络允许设备互访，或在同一浏览器使用同机合编。',
      'No direct route. The network must allow peers to reach one another. In the same browser, use This device instead.'),
    unresolved:tr('请为每项差异选择一个版本。','Choose one version for every conflict.'),
    stale:tr('编辑已更新，请重新核对差异。','There are newer edits. Check the differences again.'),
    unsaved:tr('当前编辑未能保存，已取消恢复。请检查目录权限或先另存副本。','Restore cancelled. Current edits could not be saved. Check folder access or save a copy.'),
    busy:tr('请先结束播放、录音或当前编辑。','Finish playback, recording or the current edit first.'),
    exists:tr('快照已存在，未覆盖。','This snapshot already exists. It was left intact.'),
    missing:tr('同步目录缺少上次的快照，请重新选择副本。','The last snapshot is missing. Choose the copy again.'),
    base:tr('版本相距过远，请另存副本并重新连接。','Revisions are too far apart. Save a copy and reconnect.'),
    denied:tr('目录权限失效，本页已停止读写。','Folder permission was lost. This page stopped reading and writing.'),
    aborted:tr('已取消选择。','Selection cancelled.')
  })[typeof err==='string'?err:err?.message]||tr('操作未完成，请检查文件、权限或连接。','Check the snapshot, permissions or connection.');
  const errorCode=e=>['NotAllowedError','SecurityError'].includes(e?.name)?'denied':e?.name==='AbortError'?'aborted':e?.message;
  const button=(id,text,primary=false,ico='')=>'<button type="button" id="'+id+'"'+(primary?' class="primary"':'')+'>'+
    (ico?icon(ico):'')+esc(text)+'</button>';
  const action=(id,fn)=>{const el=$(id);if(el)el.onclick=fn;};
  const page=()=>dialog.open&&$('kmSync')?.isConnected;
  const compact=score=>{
    const d=S.describe(score);
    return d.tracks+' '+tr('轨','tracks')+' · '+d.notes+' '+tr('音符','notes')+' · '+d.events+' '+tr('事件','events');
  };
  const selectCopy=(score,label)=>'<label class="ksProject"><input type="checkbox" id="ksSelect">'+
    '<span><b>'+esc(label)+'</b><small>'+esc(score.title)+' · '+esc(compact(score))+'</small></span></label>';
  const identity=score=>'<div class="ksIdentity"><span><b>'+esc(score.title)+'</b><small>'+esc(compact(score))+'</small></span></div>';
  const tabs=(items,field,active)=>'<div class="ksTabs">'+items.map(([id,text])=>'<button type="button" data-'+field+
    '="'+id+'" class="'+(active===id?'on':'')+'" aria-pressed="'+(active===id)+'">'+esc(text)+'</button>').join('')+'</div>';
  const details=()=>tr('只共享乐谱、控制事件和音轨参数。音频、音色库及设备专用数据留在本机。',
    'Shares score, controls and track settings. Audio, banks and device data stay local.');
  const originalNotice=()=>tr('在独立副本中编辑。原工程和自动草稿保持不变。',
    'Edits use a separate copy. Your original and autosave stay intact.');
  let ctx=null,mode='folder',role='host',view='',rendered='',latest=null,recovery=null;
  function status(text='',error=false){
    if(!page())return;
    $('ksMessage').textContent=text;$('ksMessage').classList.toggle('ksError',!!error);
  }
  function connectionIssue(code){
    if(!page())return;
    status(message(code),true);
    if(!['noHost','noRoute','unsupported'].includes(code)||mode!=='direct'||typeof BroadcastChannel!=='function'||$('ksUseRoom'))return;
    const actions=$('ksBody').querySelector('.ksActions');
    if(!actions)return;
    actions.insertAdjacentHTML('afterbegin',button('ksUseRoom',tr('改用同机合编','Use This device')));
    action('ksUseRoom',()=>{
      if(ctx?.work)return;
      if(ctx)finish(false);
      mode='room';home();
      // Consent is per transport. This button opens the tab but never
      // authorizes a copy, allocates a code or joins a room.
      $('ksSelect')?.focus();
    });
  }
  function body(id,html){
    if(!page())return;
    const root=$('ksBody'),transition=rendered!==id;
    root.innerHTML=html;rendered=id;view=id;status();
    if(transition)Motion.reveal?.(root);
  }
  function conflicts(c){
    return c?.localPending||c?.replica?.pending||c?.branch?.pending;
  }
  function state(c=ctx){
    if(!c)return tr('关闭','Off');
    if(c.offline)return tr('独立副本','Private copy');
    if(c.interrupted)return tr('连接中断','Interrupted');
    if(conflicts(c))return tr('有冲突','Conflict');
    if(!c.work)return tr('待确认','Pending');
    if(c.replica?.waiting)return tr('待合并','Awaiting merge');
    if(c.kind==='folder')return c.paused?tr('已暂停','Paused'):c.busy?tr('同步中','Syncing'):tr('已连接','Linked');
    return tr('合编中','Live');
  }
  const entry=()=>[label(),open,state()];
  function badge(){
    const el=$('syncBadge');if(!el)return;
    el.hidden=!ctx;
    el.textContent=ctx?'● '+state():'';
    el.classList.toggle('ksConflict',!!conflicts(ctx));
    el.title=ctx?label():'';
  }
  const current=c=>ctx===c&&!!c&&!c.finished;
  const safe=c=>current(c)&&!s.recording&&!s.live.size&&!s.running&&!roll.down&&(!dialog.open||page());
  function report(c,err){
    if(!current(c))return;
    const text=message(errorCode(err));
    c.error=text;badge();
    if(page())status(text,true);else toast(text);
  }
  function snapshot(c){
    const score=c?.work?.current?c.work.read():S.capture(s.p);
    const head=c?.branch?.head||c?.replica?.head||c?.imported;
    return S.revision(score,head?.project,head?[head.id]:[]);
  }
  function download(r){
    const file=new Blob([S.encode(r)],{type:'application/json'}),a=document.createElement('a');
    a.href=URL.createObjectURL(file);a.download=D.filename(r);a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function create(kind){
    if(ctx||s.recording||s.running||roll.down)throw Error('busy');
    const c=ctx={kind,origin:s.documentRef,host:role==='host',epoch:0,received:[],receivedSize:0,changes:0,paused:false,offline:false};
    badge();return c;
  }
  function mount(c,score,prior=null){
    if(!current(c)||c.origin!==s.documentRef||s.recording||roll.down)throw Error('stale');
    storeDraft();
    c.ui={saved:savedDraft,roll:Object.fromEntries(['left','auto','center','row','ppb','fitSpan','autoSpan'].map(k=>[k,roll[k]]))};
    clearTimeout(draftTimer);savedDraft=true;
    c.work=new SyncSession(s);
    c.work.open(S.localize(score,prior));
    clearTimeout(c.timeout);
    Arrangement.reset();roll.fit();invalidate('init');badge();
  }
  function repaint(c){
    if(!current(c))return;
    badge();
    if(!page())return;
    if(view==='review'&&conflicts(c)){review();return;}
    if(c.work)dashboard();
    else pairing();
  }
  function applied(c,score){
    if(!current(c))return;
    if(!c.work)mount(c,score);
    else c.work.apply(score);
    c.updated=Date.now();c.changes++;
    if(view==='review'&&!conflicts(c))view='active';
    repaint(c);
  }
  function mark(c,why){
    if(!current(c))return;
    if(why==='conflict'&&c.work?.current){
      const alternate=conflicts(c)?.remote?.score;
      if(alternate){
        try{recovery={mine:snapshot(c),incoming:S.revision(S.copy(alternate))};}catch{}
      }
    }
    if(why==='conflict'&&!page())toast(tr('有同时修改的内容，请在工程菜单核对。','Concurrent changes need review in the project menu.'));
    repaint(c);
  }
  function release(c){
    clearTimeout(c.timer);clearTimeout(c.timeout);clearInterval(c.poll);
    const head=c.branch?.head||c.replica?.head;
    if(head)c.imported={project:head.project,id:head.id};
    c.offline=true;c.interrupted=false;c.branch?.close();c.folder?.close();
    c.pair?.close();c.direct?.close();
    c.received=[];c.receivedSize=0;c.folder=null;c.branch=null;c.direct=null;c.pair=null;
    c.replica=null;c.pin='';c.offer='';c.answer='';c.localPending=null;c.remote=null;
  }
  function disconnect(c,reason='closed'){
    if(!current(c)||c.offline)return;
    release(c);
    c.error=message(reason);
    if(!c.work){finish(false);if(page()){home();connectionIssue(reason);}return;}
    badge();
    if(page())dashboard();else toast(c.error+' '+tr('已保留本页副本。','This tab keeps its copy.'));
  }
  function finish(keep=false){
    const c=ctx;if(!c)return;
    let split;
    if(c.work?.current){
      if(keep)split=Project.parse(s.p);
      // Retain one detached, tab-private document, even if it outgrew
      // the wire limit. Every export still goes through capture().
      const h=c.branch?.head||c.replica?.head||c.imported;
      latest={score:s.p,created:Date.now(),head:h?{project:h.project,id:h.id}:null};
    }
    c.finished=true;
    release(c);ctx=null;badge();
    if(c.work?.current){
      c.work.restore();
      savedDraft=c.ui.saved;clearTimeout(draftTimer);
      Arrangement.reset();
      Object.assign(roll,c.ui.roll);
      roll.resize();invalidate('init');
      if(!savedDraft)queueDraft();
    }
    if(split)loadProject(split);
  }
  function beforeLoad(){
    if(ctx&&!ctx.work?.applying)finish(false);
  }
  function schedule(c,delay=150){
    if(!current(c)||c.offline)return;
    clearTimeout(c.timer);c.timer=setTimeout(()=>pump(c),delay);
  }
  function changed(){
    const c=ctx;
    if(!c||c.work?.applying||c.offline||!c.work?.current)return;
    c.epoch++;c.dirty=true;
    if(c.kind!=='folder'||!c.paused)schedule(c,c.kind==='folder'?1450:150);
  }
  function route(c,packet){
    if(!current(c)||c.offline)return;
    c.receivedSize+=JSON.stringify(packet).length;
    if(c.receivedSize>24*1024*1024||c.received.length>=128)return disconnect(c,'size');
    c.received.push(packet);schedule(c,0);
  }
  function rebase(c){
    if(!c.remote||!safe(c))return;
    const {base,score}=c.remote,now=c.work.read();
    c.remote=null;
    const result=S.merge(base,now,score);
    if(result.conflicts.length){
      c.localPending={base:{score:base},remote:{score},conflicts:result.conflicts};
      mark(c,'conflict');
    }else if(!S.equal(now,result.score))applied(c,result.score);
  }
  async function pump(c,manual=false){
    if(!current(c)||c.offline||c.interrupted||c.busy)return;
    if(!safe(c)){schedule(c,350);return;}
    c.busy=true;
    try{
      if(c.branch){
        rebase(c);
        const pending=!!c.branch.pending&&!manual;
        if(c.localPending||c.paused&&!manual||pending&&page()&&view==='review')return;
        const local=c.work.read(),epoch=c.epoch;
        // A private reference adjustment marks the editor dirty but does
        // not change the shareable score. It cannot block a peer resolution.
        if(pending&&!S.equal(local,c.branch.head.score))return;
        c.dirty=false;badge();
        const remote=pending?await c.branch.checkResolution(local):await c.branch.sync(local);
        if(!current(c)||c.offline||!remote)return;
        if(!S.equal(remote.score,local)){
          c.remote={base:local,score:remote.score};
          rebase(c);
        }
        c.updated=Date.now();c.error='';
        if(c.branch.pending)mark(c,'conflict');
        if(c.epoch!==epoch||c.remote)schedule(c,300);
      }else if(c.replica){
        if(c.dirty&&c.work){
          c.dirty=false;c.replica.publish(c.work.read());c.updated=Date.now();
        }
        while(c.received.length&&safe(c)){
          const next=c.received.shift();
          c.receivedSize-=JSON.stringify(next).length;
          c.replica.receive(next);
        }
      }
    }catch(e){
      if(!current(c)||c.offline)return;
      if(c.kind!=='folder'||errorCode(e)==='denied')disconnect(c,errorCode(e));
      else{c.paused=true;report(c,e);}
    }finally{
      c.busy=false;
      if(current(c)){
        badge();
        if(page()&&view==='active')dashboard();
        if(c.received.length||c.remote||c.dirty&&!conflicts(c)&&!c.paused)schedule(c,250);
      }
    }
  }
  function home(){
    if(!page())return;
    if(ctx&&ctx.work)return dashboard();
    const isFolder=mode==='folder',host=role==='host',room=mode==='room';
    const picker=typeof window.showDirectoryPicker==='function';
    const available=room?typeof BroadcastChannel==='function':typeof RTCPeerConnection==='function';
    const choices=[['folder',tr('个人同步','My folder')],['room',tr('同机合编','This device')],['direct',tr('手动直连','Direct link')]];
    const roles=[['host',tr('创建会话','Host')],['guest',tr('加入会话','Join')]];
    const grant=host||isFolder?selectCopy(s.p,tr('选择当前工程副本','Use a copy of this project')):
      '<label class="ksProject"><input id="ksSelect" type="checkbox"><span><b>'+tr('接收为独立副本','Receive a separate copy')+
      '</b><small>'+tr('不会分享当前工程','Your current project will stay private')+'</small></span></label>';
    const hint=isFolder?tr('仅访问你选择的文件夹。每次保存都会新增版本，不覆盖已有文件。','Only the chosen folder is used. Each save adds a new version.'):
      room?tr('两个同源窗口输入同一配对码并确认。请只把码交给可信的人。','Two windows on this origin pair by code. Share it only with someone you trust.'):
      tr('手动传递邀请和应答，其中含本机网络候选地址。仅与可信的人连接，通常需同一网络。','Invitations and replies contain local network candidates. Connect only with someone you trust, usually on the same network.');
    body('home-'+mode+'-'+role,tabs(choices,'ksmode',mode)+(!isFolder?tabs(roles,'ksrole',role):'')+
      '<p>'+hint+'</p>'+grant+
      (!host&&!isFolder?(room?'<label class="ksField">'+tr('配对码','Pairing code')+
      '<input id="ksCode" autocomplete="off" spellcheck="false" maxlength="30" placeholder="XXXXX-XXXXX-XXXXX-XXXXX"></label>':
      '<label class="ksField">'+tr('粘贴邀请','Paste invitation')+'<textarea id="ksRemote" maxlength="65536" spellcheck="false"></textarea></label>'):'')+
      '<small class="ksSafe">'+details()+'</small>'+
      (isFolder?'<div class="ksActions">'+
        '<input id="ksFile" type="file" hidden accept=".kmsync.json,application/json">'+
        button('ksFileOpen',tr('导入快照','Import snapshot'))+button('ksDownload',tr('导出快照','Export snapshot'),!picker)+
        (picker?button('ksFolder',tr('选择文件夹','Choose folder'),true,'open'):'')+'</div>'+
        (!picker?'<small class="ksSafe">'+tr('此环境可用快照文件同步。','Use portable snapshots in this browser.')+'</small>':''):
        '<div class="ksActions">'+button('ksStart',room?(host?tr('创建配对码','Create code'):tr('请求加入','Request to join')):
          host?tr('生成邀请','Create invitation'):tr('连接并生成应答','Connect and reply'),true)+'</div>')+
      ((latest||recovery)&&isFolder?'<details class="ksRecovery"><summary>'+tr('本页恢复副本','Recovery copies in this tab')+'</summary>'+
          (latest?button('ksLast',tr('找回上次副本','Recover last copy'),'','history'):'')+
          (recovery?'<small>'+tr('最近一次冲突','Last conflict')+' · '+formatDate(recovery.mine.created)+'</small><div class="ksTools">'+
            button('ksRecoverMine',local())+button('ksRecoverIncoming',other())+'</div>':'')+
          button('ksForget',tr('清除本页恢复副本','Clear recovery copies'))+'</details>':''));
    for(const b of $$('[data-ksmode]'))b.onclick=()=>{mode=b.dataset.ksmode;home();};
    for(const b of $$('[data-ksrole]'))b.onclick=()=>{role=b.dataset.ksrole;home();};
    const enable=()=>{
      for(const id of ['ksStart','ksDownload','ksFolder'])if($(id))$(id).disabled=!$('ksSelect').checked||!isFolder&&!available;
    };
    $('ksSelect').onchange=enable;enable();
    if(!available&&!isFolder)connectionIssue('unsupported');
    action('ksLast',()=>preview(latest,true));
    action('ksRecoverMine',()=>preview(recovery.mine));action('ksRecoverIncoming',()=>preview(recovery.incoming));
    action('ksForget',()=>{latest=recovery=null;home();});
    action('ksDownload',()=>{try{download(snapshot(null));}catch(e){status(message(e),true);}});
    action('ksFileOpen',()=>$('ksFile').click());
    if($('ksFile'))$('ksFile').onchange=async e=>{
      const input=e.target,file=input.files[0];if(!file)return;
      try{
        const row=await D.readFile(file);
        if(page()&&input.isConnected)preview(row);
      }catch(err){status(message(err),true);}
      finally{input.value='';}
    };
    action('ksFolder',pickFolder);
    action('ksStart',startPair);
  }
  function preview(r,localRecovery=false){
    if(!page())return;
    body('preview','<h3>'+tr('打开快照','Open snapshot')+'</h3>'+identity(r.score)+
      '<p>'+formatDate(r.created)+' · '+originalNotice()+'</p>'+
      '<div class="ksActions">'+button('ksBack',tr('返回','Back'))+button('ksAccept',tr('打开独立副本','Open copy'),true)+'</div>');
    action('ksBack',home);
    action('ksAccept',()=>{
      try{
        const c=create('snapshot');c.offline=true;c.imported=localRecovery?r.head:r;
        mount(c,r.score);dashboard();
      }catch(e){finish(false);status(message(e),true);}
    });
  }
  async function pickFolder(){
    if(!$('ksSelect').checked)return;
    let c;
    try{
      c=create('folder');
      const handle=await window.showDirectoryPicker({mode:'readwrite'});
      if(!current(c)||!page())return;
      c.folder=new D.Folder(handle);
      c.name=handle.name;
      body('folder-list','<h3>'+esc(c.name)+'</h3><p>'+tr('查找工程快照…','Looking for snapshots…')+'</p>');
      const rows=await c.folder.list();
      if(!current(c)||!page())return;
      const groups=new Map();
      for(const x of rows){
        if(!groups.has(x.project))groups.set(x.project,[]);
        groups.get(x.project).push(x);
      }
      body('folder-list','<h3>'+esc(c.name)+'</h3>'+identity(s.p)+
        '<div class="ksActions">'+button('ksBack',tr('取消','Cancel'))+button('ksFresh',tr('新建同步副本','Start new copy'),true,'plus')+'</div>'+
        (groups.size?'<h3>'+tr('打开现有工程','Open existing project')+'</h3><div class="ksHistory" id="ksProjects"></div>':'')+
        '<p>'+originalNotice()+' '+tr('只读取本应用的快照文件。','Only KeyMidi snapshots are read.')+'</p>');
      action('ksBack',()=>{finish(false);home();});
      action('ksFresh',()=>connectFolder(c));
      let skipped=0;
      for(const lines of groups.values()){
        if(!current(c)||!page()||!$('ksProjects'))return;
        try{
          const latest=D.entry(D.filename(S.heads(lines)[0]));
          const row=await c.folder.read(latest);
          if(!current(c)||!page()||!$('ksProjects'))return;
          const el=document.createElement('button');el.type='button';
          el.innerHTML='<span><b>'+esc(row.score.title)+'</b><small>'+formatDate(row.created)+' · '+esc(compact(row.score))+'</small></span>'+
            '<small>'+lines.length+' '+tr('版','versions')+'</small>'+icon('right');
          el.onclick=()=>connectFolder(c,row);$('ksProjects').append(el);
        }catch{skipped++;}
      }
      if(skipped)status(tr('部分快照未通过验证，已跳过。','Skipped snapshots that failed validation.'),true);
    }catch(error){
      if(c&&current(c)){finish(false);home();}
      status(message(errorCode(error)),true);
    }
  }
  async function connectFolder(c,existing){
    if(c.busy||!current(c))return;
    c.busy=true;status(tr('正在打开…','Opening…'));
    const prior=existing?null:S.copy(s.p);
    try{
      c.branch=existing?new D.Branch(c.folder,existing):await D.Branch.start(c.folder,S.capture(prior,true));
      if(!current(c))return;
      mount(c,c.branch.head.score,prior);
      c.updated=Date.now();
      c.poll=setInterval(()=>{
        if(current(c)&&!c.paused&&!document.hidden&&!c.localPending)pump(c);
      },10000);
      dashboard();schedule(c,0);
    }catch(error){
      if(current(c)){finish(false);home();status(message(errorCode(error)),true);}
    }finally{c.busy=false;}
  }
  async function history(c){
    if(!current(c)||!c.branch)return;
    body('history','<h3>'+tr('版本快照','Version snapshots')+'</h3><div class="ksHistory" id="ksHistory"></div>'+
      '<p>'+tr('恢复会生成新版本，原文件保留。','Restoring creates a new version. Original snapshots remain intact.')+'</p>'+
      '<div class="ksActions">'+button('ksBack',tr('返回','Back'))+'</div>');
    action('ksBack',dashboard);
    try{
      const rows=await c.folder.list(c.branch.head.project),list=$('ksHistory');
      if(!list||!current(c))return;
      let count=0;
      function batch(){
        const end=Math.min(count+40,rows.length);
        for(;count<end;count++){
          const row=rows[count],el=document.createElement('button');
          el.innerHTML='<span><b>'+formatDate(row.created)+'</b><small>'+row.id.slice(0,8)+'</small></span>'+
            (row.id===c.branch.head.id?tr('当前版本','Current'):icon('right'));
          el.onclick=async()=>{
            try{
              const r=await c.folder.read(row);
              if(!current(c)||!list.isConnected)return;
              body('history-check','<h3>'+formatDate(r.created)+'</h3>'+identity(r.score)+
                '<p>'+tr('恢复时会先保留当前编辑。','Current edits will be saved before restoring.')+'</p>'+
                '<div class="ksActions">'+button('ksBack',tr('返回','Back'))+button('ksDownload',tr('导出快照','Export snapshot'))+
                button('ksRestore',tr('恢复为新版','Restore as new'),true)+'</div>');
              action('ksBack',()=>history(c));action('ksDownload',()=>download(r));
              action('ksRestore',async()=>{
                if(c.busy||!safe(c))return status(message('busy'));
                $('ksRestore').disabled=true;
                try{
                  await pump(c,true);if(!current(c)||!c.branch)return;
                  if(c.error)throw Error('unsaved');
                  if(conflicts(c))return review();
                  if(c.dirty || c.remote || !safe(c) || !S.equal(c.work.read(),c.branch.head.score))throw Error('stale');
                  c.work.apply(r.score);c.dirty=true;await pump(c,true);dashboard();
                }catch(e){if($('ksRestore'))$('ksRestore').disabled=false;report(c,e);}
              });
            }catch(e){report(c,e);}
          };
          list.append(el);
        }
        if(count<rows.length){
          const more=document.createElement('button');more.textContent=tr('显示更多','Load more');
          more.onclick=()=>{more.remove();batch();};list.append(more);
        }
      }
      batch();
    }catch(e){report(c,e);}
  }
  async function startPair(){
    if(!$('ksSelect').checked||ctx)return;
    let c;
    try{
      c=create(mode);
      const handlers={
        connect:pair=>{if(current(c)){c.pair=pair;pairing();}else pair.close();},
        state:()=>{if(current(c)&&!c.work)pairing();},
        ready:()=>{
          if(!current(c)||!c.pair?.ready)return;
          // The receiver is not mounted until the first validated score.
          clearTimeout(c.timeout);c.timeout=setTimeout(()=>disconnect(c,'connection'),180000);
          if(c.origin!==s.documentRef||s.recording||s.running||roll.down)return disconnect(c,'stale');
          try{
            c.replica=new L.Replica(c.host,msg=>c.pair.send(msg),score=>applied(c,score),why=>mark(c,why));
            if(c.host){
              const source=S.copy(s.p),score=S.capture(source,true);
              mount(c,score,source);c.replica.start(score);c.updated=Date.now();
              dashboard();
            }else pairing();
          }catch(e){disconnect(c,errorCode(e));}
        },
        data:msg=>route(c,msg),
        interrupted:lost=>{
          if(!current(c)||c.offline)return;
          c.interrupted=lost;
          if(!lost)schedule(c,0);
          badge();if(page()&&view==='active')dashboard();
        },
        close:why=>disconnect(c,why)
      };
      c.timeout=setTimeout(()=>disconnect(c,c.kind==='direct'&&!c.pair?'noRoute':'connection'),180000);
      if(mode==='room'){
        c.pin=c.host?L.code():L.normalizeCode($('ksCode').value);
        c.pair=L.sameBrowser(c.pin,c.host,handlers);pairing();
      }else{
        const remote=$('ksRemote')?.value.trim()||'';
        if(!c.host)L.description(remote,'offer');
        c.direct=new L.Direct(c.host,handlers);
        pairing();
        const local=await c.direct.local(remote);
        if(!current(c)||c.offline)return;
        if(c.host)c.offer=local;else c.answer=local;
        pairing();
      }
    }catch(error){
      if(c&&!current(c))return;
      if(c){finish(false);home();}
      connectionIssue(errorCode(error));
    }
  }
  function pairing(){
    const c=ctx;if(!c||!page())return;
    if(c.work)return dashboard();
    const pair=c.pair,ready=!!pair?.challenge,link=c.kind==='direct',host=c.host;
    const signal=host?c.offer:c.answer;
    let section='';
    if(ready){
      section='<small class="ksSafe">'+tr('核对两边显示的匹配码','Check that both matching codes agree')+'</small>'+
        '<div class="ksChallenge">'+esc(pair.challenge.slice(0,4)+' '+pair.challenge.slice(4))+'</div>'+
        '<p>'+(host?tr('双方确认后，会分享以下工程的独立副本。','Both confirmations will share a copy of this project.'):
          tr('双方确认后，将接收独立副本。当前工程保留在本机。','Both confirmations will open a separate copy. Your project remains local.'))+'</p>'+
        (host?identity(s.p):'')+'<small class="ksSafe">'+details()+'</small>';
    }else if(!link){
      section='<p>'+(host?tr('在同一站点的另一个窗口选择「加入会话」，输入此码。','In another window on this site, choose Join and enter this code.'):
        tr('等待创建者回应…','Waiting for the host…'))+'</p>'+
        '<div class="ksCode">'+esc(c.pin.match(/.{1,5}/g).join('-'))+'</div>';
    }else if(signal){
      section='<p>'+(host?tr('把邀请交给对方，再粘贴收到的应答。','Send the invitation manually, then paste the reply.'):
        tr('把应答交给创建者，等待直连。','Return the reply to the host and wait for a direct link.'))+'</p>'+
        '<label class="ksField">'+(host?tr('邀请','Invitation'):tr('应答','Reply'))+
        '<textarea id="ksLocal" readonly spellcheck="false">'+esc(signal)+'</textarea></label>'+
        (host&&!c.submitted?'<label class="ksField">'+tr('粘贴应答','Paste reply')+
          '<textarea id="ksRemote" maxlength="65536" spellcheck="false"></textarea></label>':'');
    }else section='<p>'+tr('生成本地连接信息…','Preparing local connection details…')+'</p>';
    body(ready?'pair-confirm':'pair-offer',section+
      '<div class="ksActions">'+button('ksCancel',tr('取消配对','Cancel pairing'))+
      (ready?button('ksConfirm',pair.mine?(pair.ready?tr('接收中…','Receiving…'):tr('等待对方','Waiting')):
        host?tr('确认分享','Confirm sharing'):tr('确认接收','Confirm join'),true):
        (link?signal?button('ksCopy',tr('复制','Copy')):'':host?button('ksCopy',tr('复制配对码','Copy code'),true):'')+
        (link&&host&&signal&&!c.submitted?button('ksConnect',tr('连接','Connect'),true):''))+'</div>');
    action('ksCancel',()=>{finish(false);home();});
    action('ksCopy',async()=>{
      const local=$('ksLocal');
      if(local)local.select();
      try{
        await navigator.clipboard.writeText(signal||c.pin);
        status(tr('已复制，信息只交给可信的人。','Copied. Share only with someone you trust.'));
      }catch{status(tr('请手动选择并复制。','Select and copy manually.'));}
    });
    action('ksConnect',async()=>{
      const connect=$('ksConnect');connect.disabled=true;
      try{
        await c.direct.answer($('ksRemote').value.trim());
        if(current(c)&&!c.work){c.submitted=true;pairing();}
      }catch(error){
        if(!current(c))return;
        connect.disabled=false;
        connectionIssue(errorCode(error)==='noHost'?'noHost':'signal');
      }
    });
    if(ready){
      $('ksConfirm').disabled=pair.mine;
      action('ksConfirm',()=>{try{pair.confirm();}catch(e){report(c,e);}});
      if(pair.theirs&&!pair.mine)status(tr('对方已确认，请核对匹配码。','Your partner confirmed. Verify the code.'));
    }
  }
  function dashboard(){
    const c=ctx;
    if(!page())return;
    if(!c?.work?.current)return home();
    const folder=!!c.branch,conflict=conflicts(c),connected=!c.offline;
    const stateTitle=folder?esc(c.name):connected?c.kind==='room'?tr('同机合编','This device'):tr('手动直连','Direct link'):tr('本页独立副本','Private copy in this tab');
    const inline=folder?
      button('ksSync',tr('立即同步','Sync now'),'')+button('ksPause',c.paused?tr('恢复同步','Resume'):tr('暂停同步','Pause'))+
      button('ksHistoryOpen',tr('版本历史','History'),'','history'):'';
    const helper=folder?tr('仅此页可见时自动检查版本。断开后本页不再读写，浏览器授权可在站点设置中移除。',
      'Auto-checks run while visible. Disconnect stops this page’s access. Remove browser grants in site settings.'):
      connected?tr('编辑、撤销与重做会同步。回放、录制和拖动结束后接收修改。','Edits and undo/redo sync. Incoming changes wait until playback, recording or dragging ends.'):
        tr('离开页面前，请保存需要保留的版本。','Save any work you need before leaving this page.');
    const signature=[folder,!!conflict,!!c.paused,connected,c.replica?.waiting].join('-');
    if(view!=='active'||$('ksTools')?.dataset.signature!==signature){
      body('active','<div class="ksSummary"><strong>'+stateTitle+'</strong><span id="ksStatus"></span></div>'+
        '<div id="ksWork"></div><p id="ksStamp"></p>'+
        '<div class="ksTools" id="ksTools" data-signature="'+signature+'">'+
        (conflict?button('ksReview',tr('核对冲突','Review conflicts'),true,'split'):'')+inline+
        (connected?button('ksDisconnect',folder?tr('断开文件夹','Disconnect folder'):tr('停止共享','Stop sharing')):'')+'</div>'+
        '<p>'+helper+'</p><small class="ksSafe">'+originalNotice()+'</small>'+
        '<div class="ksTools">'+button('ksDownload',tr('导出快照','Export snapshot'),'','save')+
        button('ksKeep',tr('转为本地副本','Keep as local copy'))+'</div>'+
        '<div class="ksActions">'+button('ksReturn',tr('返回原工程','Return to original'))+
        button('ksEdit',tr('继续编辑','Edit copy'),true)+'</div>');
      action('ksEdit',()=>dialog.close());
      action('ksReview',review);action('ksHistoryOpen',()=>history(c));
      action('ksDownload',()=>{try{download(snapshot(c));}catch(e){report(c,e);}});
      action('ksKeep',()=>{try{finish(true);dialog.close();}catch(e){report(c,e);}});
      action('ksReturn',()=>{
        finish(false);dialog.close();toast(tr('已恢复原工程。本页副本可从同步菜单找回。','Original restored. Reopen this tab’s copy from Sync.'));
      });
      action('ksDisconnect',()=>disconnect(c));
      action('ksSync',()=>pump(c,true));
      action('ksPause',()=>{
        c.paused=!c.paused;
        if(c.paused)clearTimeout(c.timer);else schedule(c,0);
        dashboard();
      });
    }
    $('ksStatus').textContent=state();
    $('ksWork').innerHTML=identity(s.p);
    $('ksStamp').textContent=c.interrupted?tr('编辑保留在本页，等待现有连接恢复。','Edits stay in this tab while the existing connection recovers.'):
      c.replica?.waiting?tr('已保留编辑，等待创建者合并。','Edits preserved. Waiting for the host to merge.'):
      c.dirty?tr('有待同步的编辑。','Edits pending.'):(c.updated?tr('最近同步 ','Last sync ')+formatDate(c.updated):'');
    if(folder)for(const id of ['ksHistoryOpen','ksSync','ksPause'])$(id).disabled=c.busy||!!conflict;
    if(c.error)status(c.error,true);else status();
    badge();
  }
  function fieldName(k){
    return ({
      title:tr('工程名','Title'),bpm:'BPM',tempo:tr('速度','Tempo'),meters:tr('拍号','Meter'),
      tracks:tr('音轨','Track'),notes:tr('音符','Note'),events:tr('控制器','Control'),chords:tr('和弦','Chord'),
      velocity:tr('力度','Velocity'),startTime:tr('起拍','Start'),endTime:tr('结束拍','End'),midiNote:tr('音高','Pitch'),
      name:tr('名称','Name'),level:tr('音量','Level'),pan:tr('声像','Pan'),value:tr('数值','Value'),mute:tr('静音','Mute'),
      $point:tr('同拍控制点','Coincident control'),$order:tr('顺序','Order'),$document:tr('整体工程','Whole document')
    })[k]||k;
  }
  function conflictName(item,c){
    const score=s.p;
    const path=item.path.slice(),labels=[];
    if(path[0]==='tracks'){
      const index=score.tracks.findIndex(t=>t._km===path[1]),track=score.tracks[index];
      labels.push(track?.name||tr('音轨 ','Track ')+(index>=0?index+1:'…'));
      if(path[2]==='notes'){
        const n=track?.notes.find(x=>x._km===path[3])||item.local||item.incoming;
        if(Number.isInteger(n?.midiNote))labels.push(Project.noteName(n.midiNote)+' @ '+formatted(n.startTime));
      }
      if(path[2]==='events'||path[2]==='umpControls'){
        const e=track?.[path[2]]?.find(x=>x._km===path[3])||item.local||item.incoming;
        if(Number.isFinite(e?.beat))labels.push((e.type==='cc'?'CC '+e.number:
          e.status!=null?'UMP '+e.bank+'/'+e.index:tr(Project.events.label(e),e.type))+' @ '+formatted(e.beat));
      }
    }
    labels.push(fieldName(path.slice().reverse().find(k=>!S.isId(k))||'$document'));
    return labels.join(' · ');
  }
  function showValue(value){
    if(value==null)return tr('已删除','Deleted');
    if(typeof value==='boolean')return value?tr('开','On'):tr('关','Off');
    if(typeof value!=='object')return String(value).slice(0,100);
    if(value.tracks)return value.title+' · '+compact(value);
    if(value.midiNote!=null)return Project.noteName(value.midiNote)+' · '+formatted(value.startTime)+'–'+formatted(value.endTime)+' · '+value.velocity;
    if(value.notes)return (value.name||value.patch)+' · '+value.notes.length+' '+tr('音符','notes');
    if(Array.isArray(value))return value.map(x=>typeof x==='string'?x.slice(-4):x?.name||x?.beat||'…').slice(0,8).join(' › ');
    return Object.entries(value).filter(([k,v])=>k!=='_km'&&typeof v!=='object').map(([k,v])=>fieldName(k)+' '+v).join(' · ').slice(0,100);
  }
  function review(){
    const c=ctx,pending=conflicts(c);
    if(!pending||!page())return dashboard();
    const localScore=c.work.read(),incoming=pending.remote.score;
    if(c.branch?.pending===pending&&!S.equal(localScore,c.branch.head.score)){
      if(c.busy)return;
      pump(c,true).then(()=>{if(current(c)&&page()&&c.branch&&!c.error)review();});
      return;
    }
    if(c.localPending===pending){
      const result=S.merge(pending.base.score,localScore,incoming);
      if(!result.conflicts.length){
        c.localPending=null;c.work.apply(result.score);c.dirty=true;schedule(c);dashboard();return;
      }
      pending.conflicts=result.conflicts;
    }
    const list=pending.conflicts,answers={};
    let start=0;
    body('review','<div class="ksSummary"><strong>'+list.length+' '+tr('处需核对','conflicts')+'</strong>'+
      button('ksBack',tr('返回','Back'))+'</div>'+
      '<p>'+tr('不同位置的编辑已自动合并。请为以下冲突选择要保留的版本。','Independent edits merge automatically. Choose a version for each conflict.')+'</p>'+
      '<div class="ksCompare"><div>'+button('ksMine',tr('全部选我的','All mine'))+button('ksFromMine',tr('导出我的快照','Export mine'))+'</div>'+
      '<div>'+button('ksTheirs',tr('全部选传入','All incoming'))+button('ksFromThem',tr('导出传入快照','Export incoming'))+'</div></div>'+
      '<div id="ksConflicts"></div><div class="ksActions">'+button('ksPrev',tr('上一页','Prev'))+'<small id="ksProgress"></small>'+
      button('ksNext',tr('下一页','Next'))+button('ksResolve',tr('合并','Merge'),true)+'</div>');
    function progress(){
      const total=Object.keys(answers).length;
      $('ksProgress').textContent=total+' / '+list.length;
      $('ksResolve').disabled=total!==list.length;
      $('ksPrev').hidden=start===0;$('ksNext').hidden=start+16>=list.length;
    }
    function rows(){
      const panel=$('ksConflicts');
      panel.innerHTML=list.slice(start,start+16).map((x,i)=>{
        const choice=which=>'<button type="button" data-side="'+which+'" data-pick="'+(i+start)+'" aria-pressed="'+(answers[x.id]===which)+'"'+
          (answers[x.id]===which?' class="on"':'')+'><small>'+(which==='local'?local():other())+'</small><span>'+esc(showValue(x[which]))+'</span></button>';
        const base=x.path.at(-1)==='$point'?tr('同时新增的控制点','Both added a control point'):tr('原值 ','Base ')+esc(showValue(x.base));
        return '<section><b>'+esc(conflictName(x,c))+'</b><small>'+base+'</small>'+
          '<div class="ksCompare">'+choice('local')+choice('incoming')+'</div></section>';
      }).join('');
      for(const b of panel.querySelectorAll('button'))b.onclick=()=>{
        answers[list[+b.dataset.pick].id]=b.dataset.side;
        for(const el of b.parentNode.children)active(el,el===b);
        progress();
      };
      progress();
    }
    action('ksBack',dashboard);
    action('ksMine',()=>{for(const x of list)answers[x.id]='local';rows();});
    action('ksTheirs',()=>{for(const x of list)answers[x.id]='incoming';rows();});
    action('ksFromMine',()=>download(S.revision(localScore)));action('ksFromThem',()=>download(S.revision(incoming)));
    action('ksPrev',()=>{start-=16;rows();$('ksConflicts').scrollTop=0;});
    action('ksNext',()=>{start+=16;rows();$('ksConflicts').scrollTop=0;});
    action('ksResolve',async()=>{
      if(c.interrupted)return status(tr('等待现有连接恢复。','Wait for the current connection to recover.'),true);
      if(c.busy||!safe(c))return status(message('busy'),true);
      try{
        $('ksResolve').disabled=true;
        if(conflicts(c)!==pending||!S.equal(localScore,c.work.read()))throw Error('stale');
        if(c.localPending){
          const result=S.merge(pending.base.score,localScore,incoming,answers);
          if(result.conflicts.length)throw Error('unresolved');
          c.localPending=null;c.work.apply(result.score);c.dirty=true;schedule(c);
        }else if(c.branch){
          c.busy=true;
          const merged=await c.branch.resolve(localScore,answers);
          if(!current(c)||c.offline)return;
          c.remote={base:localScore,score:merged.score};rebase(c);
          if(c.branch?.followed)toast(tr('另一窗口已合并这两个版本，已载入结果。','Another window already merged these versions. Loaded its result.'));
        }else if(c.replica){
          // A very fast review can open before the pending local edit
          // reaches the host head. Recompute before accepting choices.
          if(c.received.length || !S.equal(localScore,c.replica.head.score)){
            c.dirty=true;schedule(c,0);throw Error('stale');
          }
          c.replica.resolve(answers);
        }
        dashboard();
      }catch(e){if($('ksResolve'))$('ksResolve').disabled=false;report(c,e);}
      finally{c.busy=false;if(current(c)&&page()&&view==='active')dashboard();}
    });
    rows();
  }
  function open(){
    if(s.recording||roll.down)return toast(message('busy'));
    modal(tr('同步与协作','Sync & collaborate'),'<div id="kmSync" translate="no"><div id="ksBody"></div>'+
      '<div id="ksMessage" role="status" aria-live="polite"></div></div>',true);
    dialog.classList.add('ksDialog');rendered='';
    const root=$('kmSync');
    if(ctx?.work)dashboard();
    else if(ctx)pairing();
    else home();
    disposeModal(root,()=>{
      if(ctx&&!ctx.work&&!page())finish(false);
    });
  }
  async function importFile(file){
    if(s.recording)return;
    try{
      const row=await D.readFile(file);
      if(ctx||s.recording||roll.down)throw Error('busy');
      open();preview(row);
    }catch(e){toast(message(e));}
  }
  window.addEventListener('pagehide',e=>{
    if(!ctx)return;
    if(!ctx.work?.current){finish(false);return;}
    // A page in the back-forward cache retains its JS objects. Revoke
    // access now and return as a private copy, never as a stale live room.
    ctx.finished=!e.persisted;release(ctx);
  });
  window.addEventListener('pageshow',e=>{
    if(!e.persisted)return;
    badge();
    if(page()){if(ctx?.work?.current)dashboard();else home();}
  });
  return {entry,label,open,changed,beforeLoad,importFile,state};
})();
