'use strict';

// Independent of LocalProjects. A public song is a read-only master. Its
// parsed copy has a new document identity, so opening or auditioning a song
// cannot overwrite a saved version or the last recovery draft.
const Catalog=(()=>{
  const offline=!!$('score-index.json');
  const label=offline?'内置工程库':'云端工程库';
  const lastKey='keymidi.sf2.last-song',resumeKey='keymidi.sf2.resume';
  const resume=()=>{try{return localStorage.getItem(resumeKey)==='1';}catch{return false;}};
  function toggleResume(){
    try{
      const next=!resume();
      localStorage.setItem(resumeKey,next?'1':'0');
      toast(next?'下次启动优先恢复本机草稿':'下次启动随机打开曲库中的乐曲');
    }catch{toast('浏览器不允许保存启动偏好');}
  }
  const last=()=>{try{return localStorage.getItem(lastKey);}catch{}};
  const clock=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
  // Remember which name came from the catalog even after undo or a rename.
  // The project JSON and its public title never need a localization flag.
  const sourceTitles=new WeakMap(),labels=new WeakMap();
  const ownsLabel=(kind,name)=>!!labels.get(s.documentRef)?.[kind].has(name);
  const hasOriginalTitle=(name=s.p.title)=>name===s.p.title && sourceTitles.get(s.documentRef)===name;
  // Ignore Latin accents in search only. Match specific instrument
  // spellings without treating all drums as brushes or all brass as horns.
  const normalize=value=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').toLowerCase()
    .replace(/['’]/g,'').replace(/[.·‐‑()-]/g,' ').replace(/\bsaxophones?\b/g,'sax')
    .replace(/\bvibes\b/g,'vibraphone').replace(/\bbrush(?:es|ed)\b/g,'brush')
    .replace(/鼓刷/g,'刷鼓').replace(/巴松管?/g,'大管').trim();
  // Whole words keep “harp” separate from “sharp” and “bass” from “bassoon”.
  const matches=(text,word)=>word==='harp'?/\bharps?\b/.test(text):
    word==='bass'?/\bbass(?:es)?\b/.test(text):text.includes(word);
  function searchText(row){
    // Index the manifest only. A new song can be discovered by its tags
    // without downloading the project or translating its stored metadata.
    const labels=[row.title,row.style,row.credit,row.tags,...row.tags.split(/\s+/)];
    for(const spot of row.spots){
      labels.push(spot.title);
      if(spot.patch && typeof GM_NAMES!=='undefined' && GM_NAMES[spot.patch])labels.push(...GM_NAMES[spot.patch]);
    }
    if(typeof I18n!=='undefined')labels.push(...labels.map(label=>I18n.en(label)));
    return normalize(labels.join(' '));
  }
  let pending=0, startup=null;
  // The editor is usable while the score, SoundFont and optional draft load.
  // A view change is not an edit. Keep listening after the first harmless tap
  // so a later drag, note, import or recording can still take priority.
  const viewing=[
    '#language','#views','#showFlow','#flowLight','#showRibbon','#position','#scope','#expand',
    '#rack','#mix','#closeMix','#harmony','#quickHarmony','#hideHarmony',
    '#viewMode','#menu.viewModes','#project','#play','#stop','#home','#in','#out','#fit'
  ].join(',');
  // Before installation, an edit vetoes opening a different document. Once
  // installed, the user's edits belong to the score and should stay put while
  // the optional SoundFont arrives. Only the play request can be cancelled.
  const loading=()=>startup && !s.running &&
    (startup.doc?startup.doc===s.documentRef:!s.live.size && startup.start===s.last);
  function endStartup(){
    if(!startup)return;
    startup.events.abort();startup=null;
    invalidate('startup');
  }
  function cancelPlay(){
    if(!startup?.play)return;
    startup.play=false;invalidate('startup');
  }
  function queuePlay(){
    if(!loading())return false;
    if(startup.play)cancelPlay();
    else{
      audio.start(); // Unlock Web Audio inside the original Play gesture.
      startup.play=true;invalidate('startup');
    }
    return true;
  }
  function guard(e){
    const el=e.target;
    if(e.type==='pointerdown'){
      if(el.closest?.(viewing))return;
      if(!el.closest?.('button,input,select,textarea,canvas,[role=slider],.track,#ribbon'))return;
    }
    if(e.type==='keydown'){
      if(e.code==='Escape'){cancelPlay();return;}
      if(e.code==='Enter' || ['Shift','Alt','Meta','Control','CapsLock'].includes(e.key) ||
        (e.code==='Space' && el.closest?.('#language')))return;
    }
    if(startup?.doc)cancelPlay();
    else endStartup();
  }
  function install(data,row,spot,initial=false){
    if(s.recording)return;
    openExample(data,row.id);
    sourceTitles.set(s.documentRef,row.title);
    labels.set(s.documentRef,{
      tracks:new Set(s.p.tracks.map(t=>t.name)),
      folders:new Set((s.p.folders||[]).map(g=>g.name)),
      markers:new Set([...s.p.sections.map(c=>c.name),...s.p.markers.map(c=>c.text),
        ...s.p.tracks.flatMap(t=>(t.clips||[]).map(c=>c.name))])
    });
    if(initial){
      s.undoList.length=s.redoList.length=0;
      if(!data.warnings?.length)$('toast').hidden=true;
    }
    if(spot){
      const lead=Songbook.spotTrack(s.p,spot);
      if(lead>=0)s.choose(lead);
      if(spot.lane){
        const controller={volume:7,expression:11,pedal:64,soft:67}[spot.lane];
        if(controller!=null)Lanes.select('cc',controller);
        else Lanes.select(spot.lane);
      }
      Sections.locate(Math.min(s.length,spot.beat));
      roll.focusTrack(s.current);
    }
    try{localStorage.setItem(lastKey,row.id);}catch{}
  }
  async function prepare(id,safe){
    const {rows}=await Songbook.list();
    const {row,spot}=Songbook.route(rows,id);
    if(id && !row)throw Error('目录里找不到这首乐曲');
    const previous=s.documentRef.song||last();
    const chosen=row||Songbook.random(rows,previous);
    // A failed first request must not immediately reopen the previous
    // song. Keep it available when it is the only readable score.
    const order=row?[row]:[chosen,...rows.filter(r=>r!==chosen&&r.id!==previous),
      ...rows.filter(r=>r!==chosen&&r.id===previous)];
    for(const candidate of order){
      if(!safe())return;
      try{
        const data=await Songbook.copy(candidate);
        const bank=typeof Ensemble!=='undefined' && safe() && Ensemble.needs(data.project)?Ensemble.load():null;
        return [data,candidate,spot,bank];
      }
      catch(e){if(candidate===order.at(-1))throw e;}
    }
  }
  async function load(id){
    if(s.recording)return toast('请先结束录制');
    if(typeof DocumentIO!=='undefined')DocumentIO.cancel();
    endStartup();
    const ticket=++pending,previous=s.last;
    const safe=()=>ticket===pending && s.last===previous && !s.recording;
    try{
      const result=await prepare(id,safe);
      if(!result || !safe())return false;
      const [data,row,spot,bank]=result;
      if(bank && !await bank)data.warnings.push(Ensemble.warning);
      if(!safe())return false;
      install(data,row,spot);
      return true;
    }catch(err){if(safe())toast(err.message);}
    return false;
  }
  async function boot(){
    endStartup();
    const start=s.last,ticket=++pending;
    const job=startup={start,play:false,events:new AbortController()};
    const options={capture:true,signal:job.events.signal};
    for(const name of ['pointerdown','keydown','drop','pagehide'])window.addEventListener(name,guard,options);
    document.addEventListener('visibilitychange',cancelPlay,options);
    const idle=()=>startup===job && (job.doc?job.doc===s.documentRef:ticket===pending) &&
      !s.running && !s.live.size && !s.recording && !dialog.open;
    let opened=false;
    // Old library bookmarks also start with an editable score, no modal.
    const direct=demoLink && demoLink!=='library';
    const online=location.protocol!=='file:'||offline;
    // Start the SF2 and the chosen score in parallel. Never let a slow
    // response win over an edit or a newly opened document.
    const fetchScore=()=>prepare(direct?demoLink:null,()=>idle() && start===s.last).catch(e=>e);
    const restore=resume() && !direct;
    invalidate('startup');
    const score=online && (!restore || !getDraft())?fetchScore():null;
    try{
      // Public arrangements already carry their GM programs. Show them as
      // soon as the small score arrives, even on a first visit with no cache.
      // Personal drafts still resolve their own bank bindings before opening.
      if(!online || restore)await stockReady;
      if(!idle()||start!==s.last || !online)return;
      opened=restore && await LocalProjects.recover(false,idle);
      if(!idle())return;
      if(!opened && start===s.last){
        const result=await (score||fetchScore());
        if(!idle() || start!==s.last)return;
        if(result instanceof Error){
          // A failed public download may fall back to a personal draft.
          // A Play request for the demo must never start that draft.
          cancelPlay();
          await stockReady;
          if(!idle() || start!==s.last)return;
          if(!direct && !restore)opened=await LocalProjects.recover(false,idle);
          if(!opened && idle())toast(result.message);
        }
        else if(result){
          const [data,row,spot,bank]=result;
          install(data,row,spot,true);opened=true;
          job.doc=s.documentRef;
          if(!direct && !data.warnings?.length)introNotice();
          await stockReady;
          if(bank){
            const loaded=await bank;
            // Resolve only the sound. Never reinstall the template, reset
            // the playhead or replace an in-progress edit when the bank lands.
            if(s.documentRef===job.doc && s.p.tracks.some(t=>t.fontId===Ensemble.id)){
              if(loaded && !audio.builtin){
                // Lack of the separate GM kit must not silence the orchestra.
                // Keep existing assignments, including any user-selected bank.
                audio.font??=loaded;
                if(s.p.tracks.some(t=>t.fontId==='builtin'))
                  toast('TimGM 未载入，合奏可播放，鼓组暂时无声。');
              }
              invalidate('bank');
              if(!loaded && audio.builtin && Ensemble.needs(s.p))toast(Ensemble.warning);
            }
          }
        }
      }
    }finally{
      const play=opened && idle() && job.play && !document.hidden;
      if(startup===job)endStartup();
      if(!startup)ready=true;
      if(play && audio.font && s.length)s.start();
    }
  }
  function open(){
    if(s.recording)return toast('请先结束录制');
    if(startup?.doc)cancelPlay();
    else endStartup();
    ++pending;
    modal(label,`<div id="collection">
      <div class="catalogNavigator">
        <div class="catalogFilter">
          <input type="search" id="songFilter" placeholder="曲名、乐器、风格" aria-label="搜索曲目">
          <button id="shuffleSong" title="随机预览一首" aria-label="随机预览一首">${icon('shuffle')}</button>
          <button id="reloadSongs" title="刷新曲库" aria-label="刷新曲库" ${offline?'hidden':''}>${icon('refresh')}</button>
        </div>
        <div id="songList" aria-label="曲目"></div>
      </div>
      <div class="catalogDetail">
        <p id="songState" role="status">正在打开曲库…</p>
        <div id="songDetail" hidden>
          <small id="songCredit"></small>
          <h3 id="songTitle"></h3>
          <div id="songInfo"></div>
          <div id="songMap" role="slider" tabindex="0" aria-label="试听起点" aria-valuemin="0">
            <canvas id="songPlot" aria-hidden="true"></canvas><span id="partBand" aria-hidden="true"></span>
            <span id="cueMarks" aria-hidden="true"></span><i></i><b hidden></b>
          </div>
          <div class="songTransport">
            <button id="previewSong"></button>
            <output id="songTime"></output>
            <div class="bankLoad" hidden role="status"><span></span><progress aria-label="音色读取进度" max="100"></progress></div>
            <span class="spacer"></span>
            <button id="songStart">回到开头</button>
          </div>
          <div id="passageTools" hidden>
            <small>选段试听</small>
            <button id="songFocus" type="button" aria-pressed="false" disabled
              title="只在试听中降低伴奏，再按一次恢复合奏">
              ${icon('speaker')}<span>突出声部</span><span id="partName"></span>
            </button>
          </div>
          <div id="songSpots"></div>
          <div class="songActions">
            <button id="songLink" ${offline?'hidden':''}>${icon('copy')}复制链接</button>
            <button id="songMidi">${icon('save')}MIDI</button>
            <span class="spacer"></span>
            <button id="editSong" class="primary">打开副本</button>
          </div>
        </div>
      </div>
    </div>
    <div class="songFoot"><span>原版保留在曲库。你的修改只存于本机。</span><button id="mySongs">本地工程库 ${icon('right')}</button></div>`,true);
    dialog.classList.add('collectionDialog');
    const root=$('collection'),list=$('songList'),detail=$('songDetail'),status=$('songState'),search=$('songFilter');
    const map=$('songMap'),canvas=$('songPlot'),line=map.querySelector('i'),seek=map.querySelector('b');
    const listen=$('previewSong'),time=$('songTime'),shuffle=$('shuffleSong');
    let entries=[],shown=[],entry,loaded,info,request=0,version=0,cue=0,picked=false,playback;
    const searchIndex=new Map(),marks=$('cueMarks');
    const laneLabel={volume:'音量',expression:'表情',velocity:'力度',bend:'弯音',pedal:'延音',soft:'柔音',tempo:'速度'};
    const durationText=()=>clock(Math.max(1,Math.round(info.duration)));
    const live=()=>dialog.open && root.isConnected;
    function message(text=''){
      status.textContent=text;status.hidden=!text;
      detail.hidden=!!text;
      detail.inert=false;detail.classList.remove('waiting');
      detail.removeAttribute('aria-busy');
    }
    function updatePlay(){
      const playing=!!playback||!!preparing;
      listen.innerHTML=icon(playing?'stop':'play')+(playing?'停止试听':'试听');
      listen.setAttribute('aria-pressed',playing);
    }
    function cursor(beat){
      const b=bound(beat,0,info.length);
      line.style.left=100*b/info.length+'%';
      const secs=info.clock.seconds(b);
      const elapsed=b>=info.length?durationText():clock(secs);
      const value=elapsed+' / '+durationText();
      if(time.textContent!==value)time.textContent=value;
      map.setAttribute('aria-valuenow',Math.round(secs));
      map.setAttribute('aria-valuetext',elapsed);
    }
    const focus=$('songFocus'),band=$('partBand');
    let preparing,lead=null,highlight=false;
    function updatePart(){
      const tracks=loaded.project.tracks;
      const spot=chosenSpot();
      const i=spot && tracks.length>1 ? Songbook.spotTrack(loaded.project,spot) : -1;
      lead=tracks[i];
      if(!lead)highlight=false;
      focus.disabled=!lead;
      focus.setAttribute('aria-pressed',highlight);
      $('partName').textContent=lead?I18n.t(trackName(lead)):'';
      detail.classList.toggle('highlightPart',highlight);
      if(lead){
        detail.style.setProperty('--part',lead.color||entry.accent);
        band.style.setProperty('--rows',tracks.length);
        band.style.setProperty('--row',i);
      }
    }
    focus.onclick=()=>{
      if(!lead||!loaded||!live())return;
      highlight=!highlight;
      updatePart();
      if(playback)audio.previewPart(loaded.project.tracks,highlight?lead:null);
      else if(!preparing)play();
    };
    function stop(){
      preparing=null;
      root.classList.remove('preparing');
      const prev=playback;playback=null;
      prev?.();
      if(loaded){cursor(cue);updatePlay();}
    }
    // Opening the catalog or scrolling its list should not download a bank.
    // Waiting for one must never start the previous title after a new choice.
    async function withBank(start){
      const job=preparing={};
      root.classList.add('preparing');
      updatePlay();
      const bank=await Ensemble.load();
      if(preparing!==job || !live())return;
      stop();
      if(s.recording)return;
      if(!bank)toast(Ensemble.warning);
      start();
    }
    function play(){
      if(!loaded || !live() || s.recording)return;
      if(playback||preparing){stop();return;}
      if(!audio.font)return toast('请先载入音色库');
      if(Ensemble.needs(loaded.project)){
        audio.start();
        return withBank(beginPreview);
      }
      beginPreview();
    }
    function beginPreview(){
      if(cue>=info.length-.02){cue=0;highlight=false;markCue();}
      const {project}=loaded,rows=[];
      const from=cue;
      const mix=Project.folders.mix(project);
      audio.bindGroups(project.tracks,project.folders||[]);
      for(const t of project.tracks){
        if(!mix.audible(t))continue;
        // Preserve each onset so the sampler can resume its decay and the
        // correct program, even when the preview begins in a pedal tail.
        for(const n of t.notes)if(n.endTime>from)rows.push({t,n});
      }
      const lanes=Project.events.compile(project,false).lanes;
      const {fx}=loaded;
      function finish(){
        playback=null;
        audio.endPreviewMix(project.tracks);
        audio.syncMix(s.p.tracks);
        if(live()){cursor(cue);updatePlay();}
      }
      try{
        audio.beginPreviewMix(fx);
        if(highlight)audio.previewPart(project.tracks,lead);
        playback=auditionRows(rows,from,info.length,false,cursor,finish,
          lanes,Math.max(1,info.duration+.1),info.clock,true);
      }catch(e){finish();toast(e.message);return;}
      updatePlay();
    }
    const chosenSpot=()=>picked && entry?.spots.find(p=>p.beat===cue);
    function markCue(){
      updatePart();
      const link=$('songLink');
      link.innerHTML=icon('copy')+'复制链接';
      link.title=chosenSpot()?.id?'复制所选段落链接':'复制整曲链接';
      for(const button of $('songSpots').querySelectorAll('button')){
        const active=picked && +button.dataset.beat===cue;
        button.setAttribute('aria-pressed',active);
        marks.children[button.dataset.marker].classList.toggle('selected',active);
      }
    }
    function jump(beat,preview=false){
      const restart=preview||!!playback||!!preparing;
      if(!preview)highlight=false;
      stop();picked=true;cue=bound(beat,0,info.length);cursor(cue);markCue();
      if(restart)play();
    }
    function plot(){
      if(!loaded || !live() || detail.hidden)return;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const dpr=Math.min(devicePixelRatio||1,2);
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      const c=canvas.getContext('2d'),tracks=loaded.project.tracks;
      c.setTransform(dpr,0,0,dpr,0,0);
      const lane=(h-12)/tracks.length,x=b=>b/info.length*w;
      let j=0;
      for(const section of loaded.project.sections){
        if(j++%2)continue;
        c.fillStyle='#ffffff07';c.fillRect(x(section.start),0,x(section.end-section.start),h);
      }
      for(const [i,t] of tracks.entries()){
        const top=6+lane*i;
        let lo=127,hi=0;
        for(const n of t.notes){lo=Math.min(lo,n.midiNote);hi=Math.max(hi,n.midiNote);}
        c.fillStyle=t.color;
        for(const n of t.notes){
          if(n.muted||!n.velocity)continue;
          c.globalAlpha=.25+.75*n.velocity/127;
          const y=top+1.5+Math.max(1,lane-5)*(hi-n.midiNote)/Math.max(1,hi-lo);
          c.fillRect(x(n.startTime),y,Math.max(1,x(n.endTime-n.startTime)),Math.min(2.25,lane*.55));
        }
      }
      c.globalAlpha=1;
    }
    function buildSpots(row,project){
      const spots=$('songSpots');
      spots.replaceChildren();marks.replaceChildren();
      spots.scrollTop=0;
      detail.parentElement.scrollTop=0;
      for(const spot of row.spots){
        if(spot.beat>=info.length)continue;
        const track=project.tracks[Songbook.spotTrack(project,spot)];
        const start=clock(info.clock.seconds(spot.beat));
        const b=document.createElement('button'),tick=document.createElement('span');
        const voice=track?.color||row.accent;
        b.style.setProperty('--voice',voice);
        tick.style.setProperty('--voice',voice);
        tick.style.left=100*spot.beat/info.length+'%';
        b.dataset.beat=spot.beat;
        b.dataset.marker=marks.childElementCount;
        b.title='从 '+start+' 试听，打开副本时定位到这一段';
        const name=track?I18n.t(trackName(track)):'';
        const lane=laneLabel[spot.lane];
        const detail=[name,lane].filter(Boolean).map(part=>'<span>'+esc(part)+'</span>').join('<em> · </em>');
        b.innerHTML='<time>'+start+'</time><strong>'+esc(spot.title)+'</strong>'+
          (detail?'<small>'+detail+'</small>':'');
        // A quiet, reversible visual link. Only a click changes the cue or audio.
        let hover=false;
        const highlight=()=>tick.classList.toggle('target',hover || b.matches(':focus-visible'));
        b.onpointerenter=e=>{hover=e.pointerType!=='touch';highlight();};
        b.onpointerleave=b.onpointercancel=()=>{hover=false;highlight();};
        b.onfocus=b.onblur=highlight;
        b.onclick=()=>jump(spot.beat,true);
        spots.append(b);marks.append(tick);
      }
      $('passageTools').hidden=!spots.childElementCount;
    }
    function revealSong(){
      const active=list.querySelector('[aria-pressed=true]');
      if(!active || !list.clientWidth || !list.clientHeight)return;
      // Only move the navigator, never the surrounding modal or editor.
      const box=list.getBoundingClientRect(),item=active.getBoundingClientRect();
      const dx=(item.left-box.left)*list.offsetWidth/box.width;
      const dy=(item.top-box.top)*list.offsetHeight/box.height;
      const shift=(origin,size,viewport)=>{
        const inset=bound((viewport-size)/2,0,7);
        return Math.min(0,origin-inset)+Math.max(0,origin+size+inset-viewport);
      };
      list.scrollLeft+=shift(dx,active.offsetWidth,list.clientWidth);
      list.scrollTop+=shift(dy,active.offsetHeight,list.clientHeight);
    }
    function choose(row){
      stop();loaded=null;entry=row;picked=false;lead=null;highlight=false;
      const ticket=++request;
      seek.hidden=true;
      for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.song===row?.id);
      if(!row){message('没有匹配的曲目');return;}
      revealSong();
      // Retain the previous composition until the new one is ready. Do not
      // flash a loading placeholder for a cached or quickly arriving song.
      if(!detail.hidden && info){
        detail.inert=true;detail.classList.add('waiting');
        detail.setAttribute('aria-busy','true');
        setTimeout(()=>{
          if(live() && ticket===request && !loaded && detail.inert)message('正在读取 '+row.title+'…');
        },450);
      }else message('正在读取 '+row.title+'…');
      Songbook.copy(row).then(data=>{
        if(!live()||ticket!==request)return;
        loaded=data;info=Songbook.details(data.project);cue=Math.min(row.cue,info.length);
        const p=data.project;
        $('songTitle').textContent=row.title;
        $('songCredit').replaceChildren(...[row.credit,row.style].filter(Boolean).flatMap((text,i)=>i?['　·　',text]:[text]));
        $('songInfo').textContent=[p.tracks.length+' 轨',info.bars+' 小节',formatted(p.bpm)+' BPM',MidiEvents.keyName(p.key)].join('　');
        root.style.setProperty('--song',row.accent);
        buildSpots(row,p);
        map.setAttribute('aria-valuemax',Math.max(1,Math.round(info.duration)));
        message();cursor(cue);markCue();updatePlay();plot();
        Motion.reveal(detail,0);
      }).catch(err=>{if(live() && ticket===request)message(err.message);});
    }
    function filter(preferred){
      const query=normalize(search.value).split(/\s+/);
      shown=entries.filter(row=>query.every(q=>matches(searchIndex.get(row),q)));
      list.replaceChildren();
      for(const row of shown){
        const b=document.createElement('button');
        b.dataset.song=row.id;b.style.setProperty('--accent',row.accent);
        b.innerHTML='<i>'+icon('collection')+'</i><span><strong>'+esc(row.title)+'</strong><small>'+esc(row.style||row.credit)+'</small></span>';
        b.onclick=()=>choose(row);list.append(b);
      }
      shuffle.disabled=shown.length<2;
      choose(shown.find(r=>r.id===preferred)||shown[0]);
    }
    async function index(refresh=false){
      const ticket=++version;
      const previous=entry?.id||s.documentRef.song;
      ++request;stop();loaded=null;
      entries=[];list.replaceChildren();message('正在读取目录…');shuffle.disabled=true;
      try{
        const {rows,errors}=await Songbook.list(refresh);
        if(!live()||ticket!==version)return;
        entries=rows;
        searchIndex.clear();
        for(const row of rows)searchIndex.set(row,searchText(row));
        if(errors.length)toast('有 '+errors.length+' 条目录记录无效，已跳过');
        filter(previous);
      }catch(err){if(live() && ticket===version)message(err.message);}
    }
    function point(e){
      const r=map.getBoundingClientRect();
      return info.length*bound((e.clientX-r.left)/r.width,0,1);
    }
    map.onpointermove=e=>{
      const b=point(e),sec=info.clock.seconds(b);
      seek.hidden=false;seek.style.left=100*b/info.length+'%';
      time.textContent=clock(sec)+' / '+durationText();
    };
    map.onpointerleave=()=>{seek.hidden=true;if(!playback)cursor(cue);};
    map.onclick=e=>jump(point(e));
    map.onkeydown=e=>{
      const change={ArrowLeft:-5,ArrowRight:5,Home:-Infinity,End:Infinity}[e.key];
      if(change==null)return;
      e.preventDefault();e.stopPropagation();
      jump(info.clock.beat(bound(info.clock.seconds(cue)+change,0,info.duration)));
    };
    const resize=new ResizeObserver(items=>{
      if(items.some(item=>item.target===map))plot();
      if(items.some(item=>item.target===list))revealSong();
    });
    resize.observe(map);resize.observe(list);
    disposeModal(root,()=>{++request;++version;resize.disconnect();stop();});
    listen.onclick=play;
    $('songStart').onclick=()=>jump(0);
    $('mySongs').onclick=()=>{stop();LocalProjects.open();};
    $('reloadSongs').onclick=()=>index(true);
    shuffle.onclick=()=>choose(Songbook.random(shown,entry?.id));
    search.oninput=()=>filter(entry?.id);
    $('songMidi').onclick=()=>download(true,1,loaded.project);
    $('songLink').onclick=async()=>{
      const url=new URL(location.href);
      url.search='';url.hash='';url.searchParams.set('demo',chosenSpot()?.id||entry.id);
      const current=entry,position=cue;
      try{await navigator.clipboard.writeText(url.href);if(live() && current===entry && position===cue)$('songLink').textContent='已复制';}
      catch{
        if(!live() || current!==entry || position!==cue)return;
        stop();
        ask('分享曲目','<label>固定链接<input readonly value="'+esc(url.href)+'"></label>','完成',()=>{});
      }
    };
    $('editSong').onclick=()=>{
      if(!loaded||s.recording)return;
      stop();
      const openCopy=()=>{
        const spot=chosenSpot();
        dialog.close();
        install(loaded,entry,spot || (picked?{beat:cue}:null));
      };
      if(Ensemble.needs(loaded.project))return withBank(openCopy);
      openCopy();
    };
    index();
  }
  $('catalog').title=label;$('catalog').setAttribute('aria-label',label);
  $('catalog').onclick=open;
  return {label,open,load,boot,resume,toggleResume,hasOriginalTitle,ownsLabel,surprise:()=>load(null),
    interrupt:()=>{pending++;endStartup();},queuePlay,cancelPlay,
    get loading(){return !!loading() && !startup.doc;},
    get waitingForBank(){return !!loading() && !!startup.doc;},
    get queued(){return !!loading() && startup.play;}};
})();
Catalog.boot().catch(err=>toast('载入工程失败 · '+err.message));
