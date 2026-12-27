'use strict';

const Arrangement=(()=>{
  const panel=$('clipsPane'),canvas=$('clipCanvas'),ctx=canvas.getContext('2d'),rail=$('tracks');
  const status=$('clipStatus'),scroll=$('clipScroll'),head=$('clipHead');
  const camera=new TimelineFollow(),sheet=new TimeSurface(),back=$('returnHead');
  const layers=document.getElementsByClassName('plotPrevious'),docks=document.getElementsByClassName('dockSliding');
  camera.activity=roll.camera.activity=TimelineFollow.observe(window,()=>{
    if(document.hidden || dialog.open || flyouts.visible() || trackDrag || layers.length || docks.length || Motion.sizing())return true;
    const field=document.activeElement;
    return field?.isContentEditable || field?.matches('textarea,input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button])');
  });
  back.onclick=()=>{
    const now=performance.now();
    if(visible())camera.resume(left,now);
    else roll.camera.resume(roll.left,now);
    back.hidden=true;
  };
  let indexes=new Map(),rows=new Map(),picked=[],clipboard=[],left=0,ppb=40,width=0,height=0,bar=27,lane=64,bottom=0;
  let end=16,session=null,drag=null,hover=null,manual=false,drawing=0;
  const visible=()=>!panel.hidden && $('stage').hidden;
  const x=beat=>12+(beat-left)*ppb;
  const beat=px=>Math.max(0,left+(px-12)/ppb);
  const y=i=>bar+lane*i-rail.scrollTop;
  const span=()=>Math.max(1,width-24)/ppb;
  let projection,allRows,seenSeek;
  const atIndex=i=>s.trackView.tracks[i];
  const color=(t,opacity)=>t.color+opacity;
  function rebuild(restore=picked){
    projection=s.trackView;
    // Folding is a view change. Reuse every cached clip and interval index
    // when the timeline is untouched, including a large hidden arrangement.
    if(restore===picked && session===s.last && allRows?.size===s.p.tracks.length && s.p.tracks.every(t=>allRows.has(t))){
      rows=new Map(projection.tracks.map(t=>[t,allRows.get(t)]));
      picked=restore.filter(u=>rows.has(u.t));hover=null;
      return;
    }
    allRows=new Map(s.p.tracks.map(t=>[t,Clips.row(t,s.clock)]));
    rows=new Map(projection.tracks.map(t=>[t,allRows.get(t)]));
    const memberships=new Map();
    for(const t of s.p.tracks)for(const mark of t.clips)if(mark.link)
      memberships.set(mark.link,(memberships.get(mark.link)||0)+1);
    for(const row of allRows.values())for(const u of row)if(u.mark?.link)u.linked=memberships.get(u.mark.link);
    indexes=new Map();
    for(const [t,row] of allRows)if(row.length>=128)indexes.set(t,MidiEvents.intervals(row,'start','end'));
    session=s.last;
    end=Math.max(s.length,s.p.range?.end||0,8);
    picked=[];
    const markers=new Set(),bars=new Map();
    for(const u of restore){
      if(u.mark)markers.add(u.mark);
      else{
        if(!bars.has(u.t))bars.set(u.t,new Map());
        bars.get(u.t).set(u.start,u.end);
      }
    }
    for(const [t,row] of allRows){
      for(const u of row){
        end=Math.max(end,u.end);
        if(!rows.has(t))continue;
        if(markers.has(u.mark) || bars.get(t)?.get(u.start)===u.end)picked.push(u);
      }
    }
    hover=null;
  }
  // The instrument list owns scrolling. Both columns share physical row
  // heights, including fractional CSS pixels. Never snap or pad the rail.
  let target=null;
  function align(focus=false,paint=true){
    if(!visible() || !rail.clientHeight || !lane || drag)return;
    const count=s.trackView.rows.length;
    if(focus){
      const start=s.trackView.lines.get(s.current)*lane,finish=start+lane;
      if(start<rail.scrollTop)rail.scrollTop=start;
      else if(finish>rail.scrollTop+rail.clientHeight)rail.scrollTop=finish-rail.clientHeight;
    }
    const first=Math.floor((rail.scrollTop+.25)/lane)+1;
    const last=Math.min(count,Math.ceil((rail.scrollTop+rail.clientHeight-.25)/lane));
    const text=first+'–'+last+' / '+count;
    if($('clipPage').textContent!==text)$('clipPage').textContent=text;
    if(paint)schedule();
  }
  function settle(){if(visible())align();}
  function highlight(t){
    const el=t && rail.children[s.trackView.lines.get(t)];
    if(target===el)return;
    target?.classList.remove('clipTarget');target=el;
    target?.classList.add('clipTarget');
  }
  function measure(){
    if(!visible())return;
    const dpr=Math.min(devicePixelRatio||1,2);
    const oldWidth=width;
    width=panel.clientWidth;height=panel.clientHeight;
    if(!width || !height)return;
    const sizing=Motion.sizing(),sliding=sizing || Motion.docking();
    if(!sliding && canvas.width!==Math.round(width*dpr))canvas.width=Math.round(width*dpr);
    if(!canvas.height || !sizing && !$('effects').classList.contains('rackSliding')){
      if(canvas.height!==Math.round(height*dpr))canvas.height=Math.round(height*dpr);
    }
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    bar=parseFloat(getComputedStyle(panel).getPropertyValue('--clipRuler'))||27;
    bottom=Math.max(bar,height-$('clipFooter').offsetHeight);
    lane=parseFloat(getComputedStyle(rail.firstElementChild||rail).height)||64;
    if(!sliding && !$('effects').classList.contains('rackSliding'))align(false,false);
    if(!manual && (width!==oldWidth || !$('effects').classList.contains('rackSliding')))fit();else draw();
  }
  function fit(){
    ppb=bound((width-24)/Math.max(8,end+s.clock.meter(end).bar),.00001,160);
    left=0;manual=false;draw();
  }
  function zoom(factor,px=x(s.beat)){
    if(px<12||px>width-12)px=width/2;
    const keep=beat(px);
    manual=true;ppb=bound(ppb*factor,.00001,360);
    left=Math.max(0,keep-(px-12)/ppb);
    if(s.beat<left || s.beat>left+span())camera.hold(s);
    draw();
  }
  // Resolve project text separately so a custom clip or instrument name
  // that matches a menu action is never treated as an interface string.
  status.translate=false;
  function label(text){
    if(status.textContent!==text)status.textContent=status.title=text;
  }
  function tools(){
    const n=picked.length,solo=picked[0],empty=!n || s.recording;
    $('clipSlice').disabled=empty;
    $('clipJoin').disabled=empty || n<2 || picked.some(u=>u.t!==solo.t);
    $('clipCycle').disabled=empty||!!s.practice||s.clockLocked;
    $('clipRepeat').disabled=empty;
    $('clipMore').disabled=s.recording;
    const link=$('clipLink'),linked=picked.some(u=>u.linked);
    link.disabled=empty;link.classList.toggle('linked',linked);
    link.title=I18n.t(empty?'选择片段后建立关联副本':linked?'关联片段':'关联副本…');
    link.setAttribute('aria-label',link.title);
    if(s.recording)label(I18n.t('录制中')+' · '+displayTrackName(s.current));
    else if(!n)label(I18n.t('拖动片段编排 · 按 Shift 多选 · 双击编辑音符'));
    else if(n===1)label((solo.linked?I18n.t('已关联')+' ×'+solo.linked+' · ':'')+displayMarker(solo.name)+'　'+I18n.t(formatted(solo.start)+' – '+formatted(solo.end)+' 拍　·　'+solo.notes.length+' 音符　'+solo.events.length+' 事件'));
    else label(I18n.t('已选 '+n+' 个片段 · '+formatted(Clips.duration(Clips.bounds(picked)))+' 拍'));
  }
  function grid(c){
    c.fillStyle='#1d1e24';c.fillRect(0,0,width,bar);
    const last=left+span()+12/ppb;
    c.textBaseline='middle';c.font='11px system-ui';c.textAlign='left';
    const meters=s.clock.meters,numbers=[];
    const from=left-12/ppb;
    for(let i=Math.max(0,Project.events.upper(meters,from)-1);i<meters.length;i++){
      const m=meters[i];
      if(m.beat>last)break;
      TimelineFollow.bars(m,from,last,ppb,(b,n,label)=>{
        const a=x(b);
        c.fillStyle=label?'#ffffff1c':'#ffffff0b';c.fillRect(Math.round(a),0,1,bottom);
        if(label)numbers.push({a,text:String(n)});
      });
      if(m.unit*ppb<=11)continue;
      c.fillStyle='#ffffff0a';
      const start=Math.max(0,Math.ceil((from-m.beat)/m.unit));
      for(let k=start;m.beat+k*m.unit<Math.min(m.until,last);k++){
        if(k%(m.beatsPerMeasure||4))c.fillRect(Math.round(x(m.beat+k*m.unit)),bar,1,bottom-bar);
      }
    }
    c.fillStyle='#b5b5bf';
    for(const [i,{a,text}] of numbers.entries()){
      if(a+7+c.measureText(text).width<=(numbers[i+1]?.a??width))c.fillText(text,a+4,bar/2);
    }
    const range=s.p.range;
    if(s.loop && range){
      c.fillStyle='#b398ff38';c.fillRect(x(range.start),0,ppb*(range.end-range.start),bar);
      c.fillStyle='#c0a6ff';c.fillRect(x(range.start),bar-3,ppb*(range.end-range.start),3);
    }
  }
  function paint(u,index,selected,ghost=false,related=false,c=ctx){
    const t=atIndex(index);
    if(!t)return;
    const top=y(s.trackView.lines.get(t))+4,h=lane-8,l=x(u.start),w=Math.max(2,ppb*Clips.duration(u)-2);
    if(l>width || l+w<0)return;
    const rgb=u.conflict?'#ff8888':t.color;
    c.save();
    const audible=s.folderMix.audible(t);
    c.globalAlpha=ghost?.78:audible?1:.42;
    c.beginPath();
    const a=Math.max(-10,l),z=Math.min(width+10,l+w);
    if(c.roundRect)c.roundRect(a,top,z-a,h,Math.min(8,w/2));else c.rect(a,top,z-a,h);
    c.fillStyle=rgb+(selected?'50':related?'3e':hover===u?'38':'23');c.fill();
    c.strokeStyle=selected?'#edeaff':related?rgb:rgb+(hover===u?'aa':'52');c.lineWidth=selected?1.7:1;c.stroke();
    c.clip();
    c.fillStyle=rgb;c.fillRect(l,top,3,h);
    if(w>16){
      c.font='500 11px system-ui';c.textBaseline='middle';
      const inset=u.linked?17:0;
      if(u.linked&&l+25>0&&w>25)LinkedUI.symbol(c,l+7,top+5,rgb);
      const label=w-inset>=48?TimelineFollow.fitCaption(c,displayMarker(u.name),w-16-inset):'';
      if(label)c.fillText(label,l+9+inset,top+12);
      if(!ghost){
        const {lo,hi}=pitchRange(t);
        c.fillStyle=NoteInk.tint(rgb).body;
        const headroom=label||u.linked?22:10;
        for(const n of u.notes){
          const from=x(n.startTime),to=x(n.endTime);
          if(from>width||to<0)continue;
          const py=top+headroom+(hi-n.midiNote)/Math.max(1,hi-lo)*(h-headroom-9);
          const stroke=3.1*NoteInk.weight(n.velocity);
          c.globalAlpha=(audible?1:.5)*(n.muted?.12:NoteInk.opacity(n.velocity));
          const size=Math.max(2,to-from-2),up=n.tail?bound(x(Project.events.keyUp(n))-from,0,size):size;
          c.fillRect(from+2,py+1.4-stroke/2,up,stroke);
          if(up<size){c.globalAlpha*=.54;c.fillRect(from+2+up,py+.8,size-up,1.2);}
        }
        c.globalAlpha=.62;
        for(const e of u.events)c.fillRect(x(e.beat),top+h-3,1.5,2);
      }
    }
    if((selected||hover===u)&&w>14){
      c.globalAlpha=.93;c.fillStyle='#f6f5ff';
      for(const edge of [l+3,l+w-5])c.fillRect(edge,top+h*.35,2,h*.3);
    }
    c.restore();
  }
  const ranges=new WeakMap();
  function pitchRange(t){
    let p=ranges.get(t);
    if(!p || p.session!==session){
      let lo=127,hi=0;
      for(const n of t.notes){lo=Math.min(lo,n.midiNote);hi=Math.max(hi,n.midiNote);}
      p={lo,hi,session};ranges.set(t,p);
    }
    return p;
  }
  function limits(){
    const max=Math.max(end+4,span()*.5+end,s.beat+4);
    left=bound(left,0,Math.max(0,max-span()));
    if(Math.abs(+scroll.max-Math.max(.001,max-span()))>1e-7)scroll.max=Math.max(.001,max-span());
    scroll.value=left;
  }
  function draw(){
    sheet.ready=false;
    if(!visible() || !width || !height)return;
    limits();
    if(s.running && manual && !drag && !Motion.sizing() && !Motion.docking() && canvas.width<12000)pan();
    else{
      if(!s.running && sheet.source.width>1)sheet.clear();
      plot(ctx);
    }
    cursor();
  }
  function pan(){
    if(!sheet.contains(left,ppb) || sheet.top!==rail.scrollTop){
      sheet.render(canvas,width,height,left,ppb,(c,expanded)=>{
        const original=width;
        try{width=expanded;plot(c);}finally{width=original;}
      });
      sheet.top=rail.scrollTop;
    }
    sheet.show(ctx,left,0,true);
  }
  function plot(c){
    c.clearRect(0,0,width,height);grid(c);
    c.save();c.beginPath();c.rect(0,bar,width,Math.max(0,bottom-bar));c.clip();
    const first=Math.max(0,Math.floor(rail.scrollTop/lane));
    const chosen=new Set(picked),related=new Set(picked.filter(u=>u.linked).map(u=>u.mark.link));
    const visibleRow=t=>indexes.get(t)?.between(left-16/ppb,left+span()+12/ppb) || allRows.get(t) || [];
    for(let i=first;i<s.trackView.rows.length && y(i)<bottom;i++){
      const row=s.trackView.rows[i],t=row.t;
      if(row.folder){FolderUI.summary(c,row,y(i),lane,x,width,visibleRow);continue;}
      if(t===s.current){c.fillStyle=color(t,'08');c.fillRect(0,y(i),width,lane);}
      c.fillStyle='#ffffff0e';c.fillRect(0,y(i)+lane-1,width,1);
      for(const u of visibleRow(t))paint(u,row.position,chosen.has(u),false,u.linked && related.has(u.mark.link),c);
    }
    if(drag?.shapes)for(const u of drag.shapes)paint(u,u.index,true,true);
    c.restore();
  }
  function schedule(){
    if(!drawing && visible())drawing=requestAnimationFrame(()=>{drawing=0;draw();});
  }
  function cursor(b=s.beat){
    const px=x(b);
    head.hidden=px<0||px>width;
    head.style.transform='translateX('+px+'px)';
  }
  function follow(b,seek=false,now=performance.now()){
    if(!visible() || !width || !height)return;
    if(seek)camera.reset();
    const jump=seek||seenSeek!==s.viewSeek;
    seenSeek=s.viewSeek;
    if(!manual && !s.recording){back.hidden=true;cursor(b);return;}
    const reduced=!Motion.enabled();
    // A paused timeline must still reveal an explicit jump (for example
    // a reference waveform seek) without snapping back during browsing.
    const next=camera.step(s,b,left,span(),now,!!drag,reduced);
    camera.indicate(back,reduced);
    if((s.running || jump) && !drag && Math.abs(next-left)>1e-7){
      left=next;
      if(s.recording)end=Math.max(end,b+span());
      if(s.running && manual && !Motion.sizing() && !Motion.docking()){
        limits();pan();
      }else if(seek || manual || s.recording)draw();
    }
    cursor(b);
  }
  function sync(){
    if(!visible())return;
    if(s.recording && drag)drag=null;
    const changed=projection!==s.trackView;
    if(session!==s.last || changed){drag=null;highlight(null);rebuild();}
    tools();
    if(changed){
      if(drawing){cancelAnimationFrame(drawing);drawing=0;}
      align(false,false);draw();
    }else settle();
  }
  // Preserve each editor's own magnification and vertical scale. Reversing
  // an unchanged switch restores the exact former origin, including when
  // a fitted song had no room to pan to the other editor's anchor.
  let handoff=null,partsPosition=null;
  function viewpoint(){
    return panel.hidden?
      {mode:roll.parts.on?'parts':'roll',left:roll.left,ppb:roll.ppb,width:roll.w,
        gutter:roll.gutter,span:roll.visible,held:roll.camera.manual}:
      {mode:'clips',left,ppb,width,gutter:12,span:span(),held:camera.manual,selection:picked};
  }
  function focusAt(from,mode){
    const reversing=handoff&&handoff.from===mode&&handoff.project===s.p&&handoff.to===from.mode&&
      handoff.seek===s.viewSeek&&handoff.track===s.current&&handoff.left===from.left&&
      handoff.ppb===from.ppb&&handoff.selection===from.selection;
    if(reversing&&!s.running&&handoff.cursor===s.beat)return null;
    if(reversing&&s.running&&handoff.held&&!manual&&from.mode==='clips')return {restore:true,held:true};
    const clip=!s.running&&from.selection?.at(-1);
    return TimelineFollow.anchor(from.left,from.span,s.beat,from.gutter,from.ppb,from.width,
      s.running&&from.held,clip);
  }
  function remember(from){
    const to=viewpoint();
    handoff={from:from.mode,to:to.mode,left:to.left,ppb:to.ppb,selection:to.selection,held:from.held,
      project:s.p,cursor:s.beat,seek:s.viewSeek,track:s.current};
  }
  function partAnchor(){
    const h=rail.clientHeight,top=rail.scrollTop;
    if(!h||!lane)return;
    const a=Math.floor(top/lane),b=Math.ceil((top+h)/lane);
    let best=null,distance=Infinity;
    for(let i=a;i<b;i++){
      const t=s.trackView.rows[i]?.t;
      if(!t?.visible)continue;
      const center=(i+.5)*lane-top;
      const d=Math.abs(center-h/2);
      if(t===s.current&&center>=0&&center<=h)return {t,ratio:center/h};
      if(d<distance){best={t,ratio:bound(center/h,0,1)};distance=d;}
    }
    // An entire screen can consist of collapsed folders and eye-off rows.
    // Continue from the nearer adjacent instrument without unfolding a
    // folder, changing the active track, or jumping to a stale part.
    if(!best){
      const list=s.trackView.rows,mid=(top+h/2)/lane;
      let prev=a-1,next=b;
      while(prev>=0&&!list[prev]?.t?.visible)prev--;
      while(next<list.length&&!list[next]?.t?.visible)next++;
      if(prev>=0&&(next>=list.length||mid-prev-.5<=next+.5-mid))return {t:list[prev].t,ratio:0};
      if(next<list.length)return {t:list[next].t,ratio:1};
    }
    return best;
  }
  function alignParts(anchor){
    const p=roll.parts,saved=partsPosition;
    if(saved&&saved.view===s.trackView&&saved.top===rail.scrollTop&&saved.current===s.current&&
      saved.height===roll.height&&saved.scale===p.scale){p.scroll(saved.offset);return;}
    const item=anchor&&p.byTrack.get(anchor.t);
    if(!item)return;
    const center=item.start+item.height/2,edge=Math.min(roll.height,item.height)/2;
    p.scroll(center-bound(anchor.ratio*roll.height,edge,roll.height-edge));
  }
  function parts(on){
    if(!panel.hidden)return on?open(false,true):undefined;
    if(roll.parts.on!==on)Motion.switchPlot(()=>{chooseParts(on);syncView();},false);
  }
  function chooseParts(on){
    roll.parts.open(on);
    roll.canvas.setAttribute('aria-label',on?'分轨卷帘，单击选择音轨，双击空白添加音符，滚动左侧小键盘改变音域':'钢琴卷帘，点击时间尺定位，拖动框选，双击空白添加音符');
  }
  function open(on,split=false){
    if(panel.hidden!==on)return;
    Motion.switchPlot(()=>show(on,split));
  }
  function show(on,split){
    if(panel.hidden!==on)return;
    const from=viewpoint(),point=focusAt(from,on?'clips':split?'parts':'roll');
    const track=!on&&split&&partAnchor();
    if(on)partsPosition=roll.parts.on?{view:s.trackView,top:rail.scrollTop,current:s.current,
      height:roll.height,offset:roll.parts.offset,scale:roll.parts.scale}:null;
    seenSeek=s.viewSeek;back.hidden=true;camera.reset();roll.camera.reset();
    if(roll.down)roll.cancel();
    drag=null;
    highlight(null);
    $('score').classList.toggle('clipsMode',on);
    roll.suspended=true;
    if(roll.parts.on!==split)chooseParts(split);
    panel.hidden=!on;$('clipTools').hidden=!on;
    syncView();
    if(on){
      rebuild([]);
      const t=s.current;
      if(s.selected.size)picked=(rows.get(t)||[]).filter(c=>c.notes.some(n=>s.selected.has(n)));
      if(point&&manual)left=TimelineFollow.land(point,12,ppb,panel.clientWidth,12);
      if(point?.held&&manual){camera.hold(s);back.hidden=false;}
      tools();measure();
    }else{
      if(point&&!point.restore&&roll.ppb>0)roll.left=TimelineFollow.land(point,roll.gutter,roll.ppb,roll.w);
      if(point?.held){roll.camera.hold(s);back.hidden=false;}
      if(split)alignParts(track);
      roll.suspended=false;
      roll.resize();placeTool();
    }
    remember(from);
  }
  function run(op,opt={},units=picked){
    if(s.recording||drag)return;
    try{
      const linked=units.some(u=>u.linked);
      const marks=Clips.apply(rows,units,op,{...opt,allTracks:s.p.tracks,ppq:s.p.ppq||480,project:s.p,session:s});
      if(marks.length && op!=='delete'){
        const i=s.p.tracks.indexOf(marks[0].t);
        if(i!==s.active)s.choose(i);
      }
      s.selected.clear();
      s.commit();
      rebuild(marks);
      if(picked.length){
        const range=Clips.bounds(picked);
        if(range.start<left || range.start>left+span() || range.end>left+span() && (op==='repeat'||op==='link'))
          left=Math.max(0,range.start-span()*.15);
      }
      tools();draw();
      if(op==='link'||op==='unlink'){
        toast(op==='link'?'片段内容已关联，可撤销':'已解除关联，片段内容保留');
        Motion.reveal(status,2);
      }else if(linked && ['trim','split','join'].includes(op))toast('所选片段已独立，其他副本保留');
      return true;
    }catch(err){toast(err.message);return false;}
  }
  function select(u,extend=false){
    if(!u){picked=[];tools();draw();return;}
    if(u.t!==s.current)s.choose(s.p.tracks.indexOf(u.t));
    if(extend)picked=picked.includes(u)?picked.filter(c=>c!==u):picked.concat(u);
    else picked=[u];
    tools();draw();
  }
  function edit(u=picked[0]){
    if(s.recording)return;
    if(u){
      if(!s.running&&!s.canJump(u.start))return;
      s.choose(s.p.tracks.indexOf(u.t));s.selected=new Set(u.notes);
      if(!s.running)s.seek(u.start,{jump:true});
    }
    open(false);
    if(u){
      roll.focusTrack(u.t);roll.auto=false;
      roll.left=Math.max(0,u.start-.25);
      roll.ppb=bound((roll.w-roll.gutter-18)/(Clips.duration(u)+.5),.001,160);
      roll.draw();invalidate('selection');
    }
  }
  function split(){
    const at=s.quantize(s.beat,s.snap);
    const sources=picked.filter(u=>u.start+1/480<=at && u.end>=at+1/480);
    if(!sources.length)return toast('先在上方时间尺点选片段内的分割位置');
    run('split',{at},sources);
  }
  function loop(){
    if(!picked.length || s.recording)return;
    const {start,end}=Clips.bounds(picked);if(!s.setRange(start,end))return;
    s.seek(start);if(!s.running)s.start();
  }
  function copy(cut=false){
    if(!picked.length)return;
    const saved=Clips.snapshot(picked,s);
    if(cut&&!run('delete'))return;
    clipboard=saved;toast((cut?'已剪切 ':'已复制 ')+saved.length+' 个片段');
  }
  function paste(b=s.beat){
    if(!clipboard.length)return;
    const pos=s.trackView.position;
    if(!pos.has(s.current)||clipboard.some(u=>!pos.has(u.t)))return toast('请展开相应轨道组，或重新复制片段');
    run('paste',{delta:b-Clips.bounds(clipboard).start,offset:pos.get(s.current)-pos.get(clipboard[0].t)},clipboard);
  }
  const repeat=()=>run('repeat');
  const linkedCopies=()=>LinkedUI.open(rows,picked,run);
  function menuAt(anchor,b=s.beat){
    if(s.recording)return;
    const solo=picked[0],empty=!solo,one=picked.length===1;
    popup(anchor,[
      '片段编辑',
      ['打开钢琴卷帘',()=>edit(),'双击'],...compactZoom(anchor),
      ['在播放头分割',split,'',empty],
      ['拼接选中片段',()=>run('join'),'',picked.length<2 || picked.some(u=>u.t!==solo.t)],
      ['循环试听',loop,'⌘ L',empty||!!s.practice||s.clockLocked],
      ['导出选中片段…',()=>midiExport('clips'),'MIDI',empty],
      ['重复…',()=>ask('重复片段','<label>追加次数<input name="count" type="number" min="1" max="64" value="1" required></label><p>按选区总长度向后重复，保留各轨之间的间隔。每份都能独立修改。</p>','重复',f=>run('repeat',{count:+f.get('count')})),'1 – 64 次',empty],
      ['关联副本…',linkedCopies,'',empty],
      ...(picked.some(u=>u.linked)?[['解除关联',()=>run('unlink')]]:[]),
      ['重命名…',()=>ask('片段名称','<input name="name" maxlength="56" value="'+esc(solo.name)+'" required>','应用',f=>run('rename',{name:f.get('name')})),'',!one],
      '剪贴板',
      ['撤销',()=>s.history(),'⌘ Z',!s.undoList.length],['重做',()=>s.history(true),'⌘ ⇧ Z',!s.redoList.length],
      ['剪切',()=>copy(true),'⌘ X',empty],['复制',()=>copy(),'⌘ C',empty],
      ['粘贴到当前轨',()=>paste(b),formatted(b)+' 拍',!clipboard.length],
      ['删除所选片段和内容',()=>run('delete'),'Delete',empty],
      '标记与视图',
      ['段落与片段标记…',()=>solo?.mark?Sections.open(solo.mark,solo.t):Sections.open()],
      ['插入或删除小节…',()=>BarEditor.open(b),'所有音轨'],
      ['适应工程范围',fit,'缩放']
    ]);
  }
  function hit(e){
    const r=canvas.getBoundingClientRect();
    const px=(e.clientX-r.left)*width/r.width,py=(e.clientY-r.top)*height/r.height;
    const b=beat(px),line=Math.floor((py-bar+rail.scrollTop)/lane);
    const row=py>=bar && py<bottom?s.trackView.rows[line]:null,t=row?.t,i=row?.position;
    const items=t && (indexes.get(t)?.between(b-1e-8,b+1e-8) || rows.get(t));
    const u=py>=bar && py<bottom && items?.find(u=>Clips.inside(u,b));
    const pad=u?Math.min(8,Clips.duration(u)*ppb/4):0;
    const edge=!u?'':px-x(u.start)<pad?'start':x(u.end)-px<pad+1?'end':'';
    return {px,py,b,i,t,u,edge,header:row?.folder?row:null};
  }
  function snap(b,e){
    if(e.altKey)return Math.max(0,b);
    const q=s.quantize(b,true);
    return Math.max(0,(s.snap || Math.abs(q-b)*ppb<6)?q:b);
  }
  function start(e){
    if(e.button!==0 || drag || s.recording)return;
    Motion.settleForEditing();
    const p=hit(e),{u,edge}=p;
    if(p.py>=bottom)return;
    if(p.py<bar){s.seek(snap(p.b,e),{jump:true});cursor();return;}
    if(p.header)return FolderUI.fold(p.header);
    if(!p.t)return;
    if(e.shiftKey && u){select(u,true);return;}
    if(!u || !picked.includes(u) || edge)select(u);
    if(!u && s.current!==p.t)s.choose(s.trackView.trackIndex.get(p.t));
    drag={...p,id:e.pointerId,op:edge?'trim':!u?'new':(e.altKey?'copy':'move'),data:null};
    if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
  }
  function move(e){
    const p=hit(e);
    highlight(p.py>=bar && p.py<bottom?p.t:null);
    if(!drag){
      const u=p.u||null;
      canvas.style.cursor=s.recording?'default':p.py<bar||p.header?'pointer':p.edge?'ew-resize':u?'grab':'crosshair';
      if(hover!==u){hover=u;schedule();}
      if(p.header)label(displayFolderName(p.header.folder)+' · '+I18n.t(p.header.folded?'展开轨道组':'折叠轨道组'));
      else if(u)label(u.conflict?I18n.t('标记重叠 · 请右键调整片段标记'):p.edge?I18n.t(u.linked?'向内裁剪会解除此片段的关联':'向内拖动裁剪 · 可撤销'):
        displayMarker(u.name)+'　·　'+I18n.t(u.linked?'移动保留关联，裁剪后独立':'拖动移动，Alt 拖动复制，双击编辑'));
      else tools();
      return;
    }
    const d=drag;
    if(d.id!==e.pointerId || (!d.data && Math.abs(p.px-d.px)+Math.abs(p.py-d.py)<4))return;
    canvas.style.cursor=d.op==='trim'?'ew-resize':'grabbing';
    if(d.op==='new'){
      const a=snap(d.b,e),b=snap(p.b,e);
      d.data={t:d.t,start:Math.min(a,b),end:Math.max(a,b),name:'新片段'};
      d.shapes=[{...d.data,index:d.i}];
    }else if(d.op==='trim'){
      d.data={start:d.u.start,end:d.u.end};
      d.data[d.edge]=bound(snap(p.b,e),d.u.start,d.u.end);
      d.shapes=[{...d.u,...d.data,index:d.i,linked:false}];
    }else{
      if(!p.t){d.data=null;d.shapes=null;schedule();return;}
      const delta=Math.max(-Clips.bounds(picked).start,snap(d.u.start+p.b-d.b,e)-d.u.start);
      const offset=p.i-d.i;
      d.data={delta,offset};
      d.shapes=picked.map(u=>({...u,linked:d.op==='move' && u.linked,index:s.trackView.position.get(u.t)+offset,start:u.start+delta,end:u.end+delta}));
    }
    const r=Clips.bounds(d.shapes);
    label(I18n.t(({move:'移动',copy:'复制',new:'新建',trim:'裁剪'})[d.op]+'　'+formatted(r.start)+' → '+formatted(r.end)+' 拍　·　Esc 取消'));
    schedule();
  }
  function finish(e,cancel=false){
    const d=drag;
    if(!d || e && d.id!==e.pointerId)return;
    if(e && !cancel && e.clientX!=null)move(e);
    drag=null;highlight(null);canvas.style.cursor='default';
    if(!cancel){
      if(d.data && d.op==='move' && !d.data.delta && !d.data.offset)select(d.u);
      else if(d.data)run(d.op,d.data);
      else if(d.u)select(d.u);
      else s.seek(snap(d.b,e),{jump:true});
    }
    tools();draw();
  }
  canvas.onpointerdown=start;canvas.onpointermove=move;
  canvas.onpointerup=e=>finish(e);
  canvas.onpointercancel=canvas.onlostpointercapture=e=>finish(e,true);
  canvas.onpointerleave=()=>{hover=null;if(!drag){tools();schedule();}};
  window.addEventListener('blur',()=>finish(null,true));
  canvas.oncontextmenu=e=>{
    e.preventDefault();
    if(s.recording)return;
    const p=hit(e);
    if(p.header)return FolderUI.menu(e,p.header);
    if(!p.u || !picked.includes(p.u))select(p.u);
    if(!p.u && p.t)s.choose(s.trackView.trackIndex.get(p.t));
    menuAt(e,snap(p.b,e));
  };
  canvas.ondblclick=e=>{
    const p=hit(e);
    if(p.py<bar||p.py>=bottom||!p.t||s.recording)return;
    if(p.u)edit(p.u);
    else{
      const start=s.clock.locate(p.b).start;
      if(run('new',{t:p.t,start,end:s.clock.ceil(start+1e-4,true),name:'新片段'}))edit();
    }
  };
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    if(drag)return;
    if(e.ctrlKey || e.metaKey)zoom(Math.exp(-bound(e.deltaY,-80,80)*.008),hit(e).px);
    else if(e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY) || rail.scrollHeight<=rail.clientHeight){
      camera.hold(s);left+=((e.shiftKey?e.deltaY:0)||e.deltaX||e.deltaY)/ppb;manual=true;draw();
    }else{
      rail.scrollTop+=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?bottom-bar:1);
      schedule();
    }
  },{passive:false});
  rail.addEventListener('scroll',settle,{passive:true});
  canvas.addEventListener('pointerleave',()=>highlight(null));
  $('clipLocate').onclick=()=>align(true);
  new ResizeObserver(settle).observe(rail);
  scroll.oninput=()=>{camera.hold(s);left=+scroll.value;manual=true;draw();};
  scroll.onchange=()=>scroll.blur();
  const viewButton=$('viewMode'),views=[
    ['roll','overlay','合轨','所有音轨共用一个卷帘'],
    ['parts','parts','分轨','每条音轨单独显示音符'],
    ['clips','clips','片段','按片段移动、复制和循环']
  ];
  const mode=()=>!panel.hidden?'clips':roll.parts.on?'parts':'roll';
  function setView(target){
    if(target===mode()||!views.some(([id])=>id===target))return;
    if(target==='clips')open(true);
    else if(!panel.hidden)open(false,target==='parts');
    else parts(target==='parts');
  }
  function syncView(){
    const [id,symbol,name]=views.find(([id])=>id===mode());
    const label=viewButton.firstElementChild,animate=!!viewButton.dataset.view;
    viewButton.dataset.view=id;
    viewButton.setAttribute('aria-label','音轨视图 · '+name);
    viewButton.title=viewButton.getAttribute('aria-label');
    label.innerHTML=icon(symbol)+'<span>'+esc(name)+'</span>';
    I18n.prepare(viewButton);
    if(animate)Motion.reveal(label,2);
  }
  viewButton.onclick=e=>{
    if(viewButton.getAttribute('aria-expanded')==='true'){flyouts.close();return;}
    popup(viewButton,views.map(([id,,name,description])=>[name,()=>{
      setView(id);viewButton.focus({preventScroll:true});
    },description]),el=>{
      viewButton.setAttribute('aria-expanded','true');
      el.className='viewModes';el.setAttribute('aria-label','音轨视图');
      [...el.children].forEach((b,i)=>{
        const [id,symbol]=views[i];
        b.role='menuitemradio';b.dataset.view=id;
        b.setAttribute('aria-checked',String(id===mode()));
        b.insertAdjacentHTML('afterbegin',icon(symbol));
        b.insertAdjacentHTML('beforeend',icon('check'));
      });
    });
    if(e.detail===0)menu.querySelector('[aria-checked=true]')?.focus({preventScroll:true});
  };
  syncView();
  $('clipRepeat').onclick=repeat;
  $('clipLink').onclick=linkedCopies;
  $('clipSlice').onclick=split;
  $('clipCycle').onclick=loop;
  $('clipJoin').onclick=()=>run('join');
  $('clipMore').onclick=()=>menuAt($('clipMore'));
  new ResizeObserver(()=>{if(width!==panel.clientWidth || height!==panel.clientHeight)measure();}).observe(panel);
  function action(id){
    if(!visible())return null;
    const operations={duplicate:repeat,cycle:loop,selectAll:()=>{picked=[...rows.values()].flat();tools();draw();},
      copy:()=>copy(),cut:()=>copy(true),paste:()=>paste(),delete:()=>run('delete')};
    if(!Object.hasOwn(operations,id))return null;
    return {run:operations[id],enabled:!drag && !s.recording && (id==='selectAll'||(id==='paste'?clipboard.length:picked.length)>0)};
  }
  function key(e,command){
    if(!visible() || s.recording)return false;
    if(drag){if(e.code==='Escape')finish(null,true);return true;}
    if(!command && e.code==='Escape'){
      if(!chordPanel.hidden || !$('mixer').hidden || document.body.classList.contains('expanded'))return false;
      if(picked.length)select(null);else open(false);
      return true;
    }
    if(!command && picked.length && e.code.startsWith('Arrow')){
      const delta=((e.code==='ArrowRight')-(e.code==='ArrowLeft'))*(e.shiftKey?s.clock.meter(picked[0].start).bar:s.step);
      const offset=(e.code==='ArrowDown')-(e.code==='ArrowUp');
      run('move',{delta,offset});return true;
    }
    return false;
  }
  function reset(){handoff=partsPosition=null;rail.scrollTop=0;picked=[];clipboard=[];left=0;manual=false;session=null;drag=null;if(visible()){rebuild();measure();}}
  return {mode,setView,selection:()=>picked.slice(),open,parts,visible,follow,sync,key,action,menuAt,rowY:y,zoom,fit,measure,reset,cancel:()=>finish(null,true)};
})();
