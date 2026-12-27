'use strict';

// A large view of the existing roll's channel. Edits go through Session's
// normal history. Only pending gestures and Bézier handles live in this view.
const CurvesPlus=(()=>{
  const C=CurveTools,E=MidiEvents;
  const tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const common=['velocity','bend','cc:11','cc:1','tempo','cc:7','cc:10','cc:64','cc:74','pressure','cc:91','cc:93'];
  const allowed=id=>['velocity','tempo','pressure','bend'].includes(id) || id.startsWith('poly:') ||
    id.startsWith('cc:') && !C.channelData(C.lane(id).number);
  const label=id=>I18n.t(E.label(C.lane(id))).trim();
  const button=(id,glyph,text,caption='')=>'<button id="cv'+id+'" title="'+esc(text)+'" aria-label="'+esc(text)+'">'+
    (glyph?icon(glyph):'')+(caption?'<span>'+esc(caption)+'</span>':'')+'</button>';
  const field=(id,text,min,max,value=100)=>'<label>'+text+'<input type="number" step="any" id="cv'+id+
    '" min="'+min+'" max="'+max+'" required value="'+value+'"></label>';
  let separator=null;
  function entry(chosen,beat){
    return [tr('多曲线编辑器…','Multi-lane editor…'),()=>open(chosen,null,beat)];
  }
  function noteEntry(){
    return [tr('选中音符的通道曲线…','Channel curves for note…'),()=>open({type:'bend'},s.selected.values().next().value),'CC · PB',s.selected.size!==1];
  }
  function open(initial={type:'velocity'},note=null,beat=s.beat){
    if(s.recording || roll.down)return;
    if(note && !s.owners.has(note))return;
    if(s.running)s.stop(false);
    let t=note?s.owners.get(note):s.current;
    let current=allowed(C.key(initial))?C.key(initial):'cc:11';
    const ids=[...new Set([current,...(note?['bend','cc:11','cc:74','poly:'+note.midiNote]:common.slice(0,5))])];
    let left=roll.left,span=roll.visible||16,anchor=beat,mode='Select',compare=false,rows,ranges,
      W,H,G,rowH,scale,drag,hover,selected=[],clipboard=[],draft,preview=[],stop,infoTimer;
    const ruler=54,margin=13;
    const mono=getComputedStyle(document.documentElement).getPropertyValue('--mono');
    const noteSpan=()=>note?{start:note.startTime,end:note.endTime}:null;
    let focus=note && {midiNote:note.midiNote,start:note.startTime};
    const originalDoc=s.documentRef;
    const editTitle=tr('多曲线编辑器','Multi-lane editor');
    const canvasTip=tr('拖动框选，双击加点，拖点移动。点音符聚焦，点左侧选择整行。','Drag a box to select, double-click to add, drag points to move. Click a note to focus or a label to select its row.');
    const choose=tr('选择曲线','Choose lanes'),link=tr('移动音符时带走连续控制点。共用控制点留在原位，复音触后始终跟随改键。','Move continuous controls with notes. Shared channel data stays put. Key pressure always follows pitch edits.');
    modal(editTitle,
      '<div id="cvRoot" translate="no"><div id="cvBar" class="row">'+
      '<div class="cvTools row">'+button('Select','select',tr('框选与移动','Select & move'))+
      button('Draw','pencil',tr('画点或拖出直线','Draw a point or drag a line'))+
      button('Bezier','curve',tr('贝塞尔曲线 · 拖出两端再调节手柄','Bézier · drag a span, then adjust the handles'),tr('贝塞尔','Bézier'))+
      button('Pan','arrow',tr('拖动平移时间轴 · 空格','Drag to pan · Space'))+'</div>'+
      button('Layers','parts',choose,tr('曲线','Lanes'))+
      button('Compare','eye',tr('叠加其他曲线对照','Overlay other lanes'),tr('对照','Compare'))+
      '<span class="spacer"></span>'+button('Link','join',link,tr('跟随音符','Link notes'))+
      '<div class="row cvZoom">'+button('Out','minus',tr('缩小','Zoom out'))+
      button('Fit','fit',tr('适应选区或工程','Fit selection or song'))+
      button('In','plus',tr('放大','Zoom in'))+'</div></div>'+
      '<div id="cvLanes" hidden><div id="cvOptions"></div><div class="row"><select id="cvCustom" aria-label="'+choose+'"></select>'+
      button('Add','plus',tr('添加曲线','Add lane'))+'</div></div>'+
      '<div id="cvNote" class="row" hidden><b></b><small></small><span class="spacer"></span>'+
      button('Voice','curve',tr('逐音表情 · 保持同通道其他音符不变','Per-note expression · leave other notes on this channel unchanged'),'MPE')+
      button('Isolate','parts',tr('移到独立 MIDI 通道，并带上原来的控制信息','Move this note and its controls to a separate MIDI channel'),tr('独立通道','Isolate'))+
      button('Unfocus','close',tr('退出单音编辑','Leave note focus'))+'</div>'+
      '<div id="cvViewport"><div id="cvPlot"><canvas tabindex="0" id="cvCanvas" aria-label="'+canvasTip+'"></canvas><i id="cvHead" hidden></i></div></div>'+
      '<div class="row" id="cvTimeline"><output id="cvPosition"></output><input id="cvScroll" type="range" min="0" step="any" aria-label="'+tr('横向平移','Pan timeline')+'"></div>'+
      '<div class="row" id="cvEdit"><output id="cvCount"></output><div class="row" id="cvActions">'+
      button('All','select',tr('选中视窗内的所有点 · ⌘ A','Select all visible points · ⌘ A'))+
      button('Copy','copy',tr('复制 · ⌘ C','Copy · ⌘ C'))+button('Paste','paste',tr('粘贴到标尺光标 · ⌘ V','Paste at ruler cursor · ⌘ V'))+
      button('Delete','bin',tr('删除控制点，力度恢复默认值 · Delete','Delete points or reset velocity · Delete'))+
      '<select id="cvProcess" aria-label="'+tr('处理所选点','Process selected points')+'">'+
      [['',tr('处理选区','Transform')],['smooth',tr('平滑','Smooth')],['simplify',tr('简化','Simplify')],
        ['reverse',tr('反转顺序','Reverse values')],['invert',tr('上下翻转','Invert values')]].map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select></div>'+
      '<span class="spacer"></span><form id="cvAdjust" class="row" hidden>'+
      '<div class="row" id="cvSingle">'+field('Beat',tr('拍','Beat'),0,1e7,0)+field('Value',tr('值','Value'),-8192,8191)+'</div>'+
      '<div class="row" id="cvMulti">'+field('Time',tr('时长 %','Time %'),1,1600)+field('Gain',tr('幅度 %','Range %'),0,1600)+'</div>'+
      button('AdjustPoint','check',tr('应用数值','Apply changes'))+'</form>'+
      '<div id="cvCommit" class="row" hidden>'+button('Cancel',null,tr('取消','Cancel'),tr('取消','Cancel'))+
      button('Write','check',tr('写入 MIDI 事件 · Enter','Write MIDI events · Enter'),tr('写入','Write'))+'</div></div>'+
      '<div id="cvHelp" role="status"></div></div>',true);
    dialog.classList.add('curvesEditor');
    $('close').insertAdjacentHTML('beforebegin','<div id="cvTitle" class="row" translate="no"><b></b><span class="spacer"></span>'+
      button('Undo','undo',tr('撤销 · ⌘ Z','Undo · ⌘ Z'))+button('Redo','redo',tr('重做 · ⌘ ⇧ Z','Redo · ⌘ ⇧ Z'))+
      button('Play','play',tr('试听 · Enter','Audition · Enter'))+'</div>');
    const root=$('cvRoot'),viewport=$('cvViewport'),canvas=$('cvCanvas'),c=canvas.getContext('2d');
    const head=$('cvHead'),position=$('cvPosition'),help=$('cvHelp'),scroll=$('cvScroll'),panel=$('cvLanes');
    const palette={'cc:11':'#68e1c2',bend:'#c3a3ff',tempo:'#ebb972','cc:1':'#86b6ff','cc:7':'#92d49e',
      'cc:74':'#72cbee',pressure:'#f091b9','cc:10':'#fab597','cc:64':'#e6b57c'};
    const color=id=>id==='velocity'?t.color:palette[id]||Project.colors[(C.lane(id).number||0)%Project.colors.length];
    const x=b=>G+(b-left)*scale;
    const y=(i,v)=>{
      const [lo,hi]=ranges.get(ids[i]);
      return ruler+(i+1)*rowH-margin-(v-lo)/(hi-lo)*(rowH-2*margin);
    };
    const lastBeat=()=>Math.max(s.length,s.p.tempos.at(-1)?.beat||0,s.p.range?.end||0,8);
    const limit=()=>Math.min(1e7,Math.max(lastBeat()+8,span*1.15,anchor+span*.5,left+span));
    const shared=()=>t.channel!=null && s.p.tracks.some(track=>track!==t && track.channel===t.channel);
    function hint(text=''){
      if(text){
        clearTimeout(infoTimer);help.textContent=text;
        infoTimer=setTimeout(()=>{infoTimer=null;hint();},3100);return;
      }
      if(infoTimer)return;
      help.textContent=draft?tr('拖白色手柄调整弧度，空心点是将写入的采样。Enter 写入，Esc 取消。','Drag the white handles to shape the curve. Open dots are MIDI samples. Enter writes, Esc cancels.'):
        mode==='Bezier'?tr('在一行中拖出曲线，再调节两端手柄。','Drag across a lane, then shape the curve with its handles.'):
        mode==='Draw'?tr('点击加点，拖动替换这段曲线。Alt 临时关闭吸附。','Click to add or drag to redraw a span. Hold Alt to bypass snap.'):
        mode==='Pan'?tr('左右拖动平移，按住 Ctrl 或 ⌘ 滚动缩放。','Drag left or right to pan. Ctrl or ⌘ + wheel zooms.'):
        selected.some(p=>p.id==='velocity')?tr('力度跟随起音。左右移动只作用于控制点，删除将恢复默认力度。','Velocity stays at the note attack. Delete restores the default velocity.'):
        shared()?tr('共用 MIDI 通道，控制点会影响同一通道的其他音轨。','Shared MIDI channel. Edits affect other tracks on this channel.'):canvasTip;
    }
    function noteInfo(){
      $('cvNote').hidden=!note;
      if(!note)return;
      const n=noteSpan(),overlap=s.p.tracks.some(track=>s.automation.lanes.get(t)===s.automation.lanes.get(track) &&
        track.notes.some(o=>o!==note && !o.muted && o.velocity>0 && o.startTime<n.end && o.endTime>n.start));
      const bar=$('cvNote'),warn=bar.querySelector('small');
      bar.querySelector('b').textContent=Project.noteName(note.midiNote)+' · '+formatted(n.start)+'–'+formatted(n.end);
      warn.textContent=overlap?tr('同通道有重叠音，弯音和 CC 会一起改变。','Bend and CC also affect the overlapping notes.'):
        shared()?tr('共用通道 · 音尾自动还原','Shared channel · Restores at note end'):
        tr('音尾自动还原弯音与表情','Restores bend and expression at note end');
      bar.classList.toggle('cvWarning',overlap||shared());
      $('cvIsolate').hidden=t.channel!=null && !shared() && t.notes.length===1;
      $('cvIsolate').disabled=!$('cvIsolate').hidden && !separator && C.spare(s,t,Midi)==null;
      if($('cvIsolate').disabled)warn.textContent+=' · '+tr('无可用旋律通道','No free melodic channel');
    }
    function update(){
      if(!root.isConnected)return;
      const clicked=selected.length,one=selected[0],pending=!!draft;
      for(const id of ['Select','Draw','Bezier','Pan'])active($('cv'+id),mode===id);
      active($('cvLink'),s.linkExpression);active($('cvCompare'),compare);
      active($('cvLayers'),!panel.hidden);$('cvLayers').setAttribute('aria-expanded',String(!panel.hidden));
      $('cvUndo').disabled=!s.undoList.length || s.undoList.at(-1)?.documentRef!==originalDoc;
      $('cvRedo').disabled=!s.redoList.length || s.redoList.at(-1)?.documentRef!==originalDoc;
      $('cvCount').textContent=pending?preview.length+tr(' 个采样',' samples'):clicked?clicked+tr(' 点',' points'):label(current);
      $('cvActions').hidden=pending;$('cvCommit').hidden=!pending;
      $('cvAdjust').hidden=pending || !clicked;
      $('cvSingle').hidden=clicked!==1;$('cvMulti').hidden=clicked===1;
      $('cvCopy').disabled=!clicked;$('cvPaste').disabled=!clipboard.length;
      $('cvDelete').disabled=!selected.some(p=>!p.base);
      $('cvProcess').disabled=clicked<2;
      if(clicked===1){
        const [min,max]=C.limits(one.id);
        Object.assign($('cvBeat'),{value:one.beat,disabled:!!one.base || one.id==='velocity'});
        Object.assign($('cvValue'),{value:one.value,min,max});
      }
      $('cvTime').value=$('cvGain').value=100;
      $('cvTime').disabled=selected.every(p=>p.id==='velocity' || p.base);
      $('cvWrite').disabled=!preview.length;
      hint();
    }
    function rebuild(refs=new Set()){
      rows=C.points(s,t,ids);selected=[];ranges=new Map();
      for(const [id,pts] of rows){
        for(const p of pts)if(p.ref && refs.has(p.ref))selected.push(p);
        const {lo,hi}=C.bounds(pts);
        ranges.set(id,id==='tempo'?[Math.min(20,lo),Math.max(300,hi)]:C.limits(id));
      }
      $('cvTitle').querySelector('b').textContent=displayTrackName(t)+(t.channel!=null?' · CH '+(t.channel+1):'');
      dialog.style.setProperty('--cv-color',t.color);
      noteInfo();update();measure();
    }
    function measure(){
      const width=viewport.clientWidth,height=viewport.clientHeight;
      if(!width || !height)return;
      W=width;G=W<560?69:104;
      rowH=Math.max(84,(height-ruler)/ids.length);
      H=Math.round(ruler+rowH*ids.length);
      const dpr=Math.min(2,window.devicePixelRatio||1);
      canvas.style.height=H+'px';
      if(canvas.width!==Math.round(W*dpr))canvas.width=Math.round(W*dpr);
      if(canvas.height!==Math.round(H*dpr))canvas.height=Math.round(H*dpr);
      c.setTransform(dpr,0,0,dpr,0,0);draw();
    }
    function frame(start,end){
      const w=Math.max(end-start,4/s.p.ppq);
      left=Math.max(0,start-w*.08);span=w*1.16;
    }
    function fit(){
      const b=selected.length>1?C.bounds(selected):noteSpan();
      if(b && b.start<b.end)frame(b.start,b.end);else frame(0,lastBeat());
      draw();
    }
    function zoom(factor,center=left+span/2){
      const old=span;
      span=bound(span/factor,4/s.p.ppq,1e7);
      left=Math.max(0,center-(center-left)*span/old);draw();
    }
    function scrub(beat){
      head.hidden=beat<left || beat>left+span;
      if(!head.hidden)head.style.transform='translateX('+x(beat)+'px)';
      position.textContent=formatted(beat)+tr(' 拍',' beats');
    }
    function grid(){
      c.fillStyle='#17181d';c.fillRect(0,0,W,H);
      c.textBaseline='middle';c.textAlign='left';c.font='11px monospace';
      for(let i=0;i<ids.length;i++){
        const top=ruler+i*rowH,id=ids[i];
        c.fillStyle=id===current?color(id)+'0b':(i%2?'#ffffff03':'#00000008');
        c.fillRect(0,top,W,rowH);
        c.fillStyle='#ffffff0c';
        for(const f of [0,.5,1])c.fillRect(G,Math.round(top+margin+f*(rowH-2*margin)),W-G,1);
        c.fillStyle='#ffffff14';c.fillRect(0,Math.round(top),W,1);
      }
      c.save();c.beginPath();c.rect(G,0,W-G,H);c.clip();
      const n=noteSpan();
      if(n){
        c.fillStyle=t.color+'10';c.fillRect(x(n.start),ruler,x(n.end)-x(n.start),H-ruler);
        c.fillStyle=t.color+'66';for(const b of [n.start,n.end])c.fillRect(x(b),ruler,1,H-ruler);
      }
      c.font='11px '+mono;
      // Meter changes can cut a bar short. Skip subpixel beats on zoomed-out
      // songs and cap ruler work at roughly one column per ten pixels.
      let prevLabel=-Infinity;
      for(const m of s.timing.meters){
        if(m.until<left || m.beat>left+span)continue;
        let step=m.bar;
        if(m.unit*scale>15)step=m.unit;
        if(step*scale>100 && s.step*scale>=12 && Number.isInteger(m.unit/s.step))step=Math.min(m.unit,s.step);
        if(step*scale<12)step*=Math.ceil(12/(step*scale));
        const from=Math.max(0,Math.ceil((left-m.beat)/step-1e-8));
        for(let i=from;i<=from+W/10+1;i++){
          const beat=m.beat+i*step;
          if(beat>=m.until-1e-8 || beat>left+span)break;
          const xx=Math.round(x(beat)),loc=s.timing.locate(beat),bar=Math.abs(loc.start-beat)<1e-7;
          c.fillStyle=bar?'#ffffff24':'#ffffff0b';c.fillRect(xx,0,1,H);
          const unit=loc.tick===0 && m.unit*scale>49 && Math.min(m.until,loc.start+m.bar)-beat>42/scale;
          if(xx>prevLabel+42 && (bar || unit)){
            c.fillStyle=bar?'#e3e4eb':'#989bad';
            c.fillText(bar?String(loc.bar):loc.bar+'.'+loc.part,xx+5,13);
            prevLabel=xx;
          }
        }
      }
      const notes=s.visibleNotes(t,left,left+span);
      let low=127,high=0;
      for(const n of notes)if(n.endTime>=left && n.startTime<=left+span){
        low=Math.min(low,n.midiNote);high=Math.max(high,n.midiNote);
      }
      ribbon=[];
      for(const n of notes){
        if(n.endTime<left || n.startTime>left+span)continue;
        const start=x(n.startTime),end=Math.max(start+2,x(n.endTime)-1),yy=high===low?36:28+16*(high-n.midiNote)/(high-low);
        c.fillStyle=n===note?'#ffffff':t.color+(n.muted?'30':'ae');c.fillRect(start,yy,end-start,5);
        ribbon.push({n,start,end,yy:yy+2.5});
      }
      c.restore();
    }
    let ribbon=[],dots=[],handles=[],space=false,changed,chosen,newPoints;
    function view(id){
      const row=rows.get(id),begin=E.upper(row,left-1e-9),end=E.upper(row,left+span);
      const visible=row.slice(Math.max(0,begin-1),end);
      if(!preview.length)return visible;
      return visible.filter(p=>p.reset || !changed.has(p.ref)).concat(preview.filter(p=>p.id===id)).sort(E.compare);
    }
    function trace(id,i,other=false){
      const line=view(id),ink=color(id),[lo,hi]=ranges.get(id);
      const yy=val=>other?ruler+(i+1)*rowH-margin-(val-lo)/(hi-lo)*(rowH-2*margin):y(i,val);
      const start=ruler+i*rowH;
      c.save();c.beginPath();c.rect(G,start,W-G,rowH);c.clip();
      c.globalAlpha=other?.3:1;
      c.strokeStyle=ink;c.lineWidth=other?1:1.6;
      c.beginPath();
      if(id==='velocity'){
        for(const p of line){
          const xx=x(p.beat);
          c.moveTo(xx,start+rowH-margin);c.lineTo(xx,yy(p.value));
        }
      }else{
        let v=id==='tempo'?s.p.bpm:C.initial(id);
        if(line[0]?.beat<left)v=line[0].value;
        c.moveTo(G,yy(v));
        for(const p of line){
          const xx=x(p.beat);
          if(xx<G)continue;
          c.lineTo(xx,yy(v));c.lineTo(xx,yy(p.value));v=p.value;
        }
        c.lineTo(W,yy(v));
      }
      c.stroke();
      if(other){c.restore();return;}
      if(id!=='velocity'){
        const base=id==='bend'?yy(0):start+rowH-margin;
        c.lineTo(W,base);c.lineTo(G,base);c.closePath();c.fillStyle=ink+'11';c.fill();
      }
      let last=-Infinity;
      for(const p of line){
        const xx=x(p.beat),h=yy(p.value);
        if(p.reset || xx<G || xx>W)continue;
        const picked=chosen.has(p),fresh=newPoints.has(p);
        if(!fresh)dots.push({x:xx,y:h,p});
        if(xx-last<2 && id!=='velocity' && !picked && p!==hover?.hit)continue;
        const big=picked || p===hover?.hit;
        c.beginPath();c.arc(xx,h,big?4.2:fresh?2.5:3.1,0,Math.PI*2);
        c.fillStyle=big?'#f8f8ff':fresh?'#19191f':ink;c.fill();
        if(fresh || picked){c.strokeStyle=ink;c.lineWidth=1.5;c.stroke();}
        last=xx;
      }
      if(draft && draft.id===id){
        const controls=draft.controls;
        const pts=controls.map((p,j)=>({x:x(p.beat),y:yy(p.value),j}));
        handles.push(...pts);
        c.beginPath();c.moveTo(pts[0].x,pts[0].y);
        c.bezierCurveTo(pts[1].x,pts[1].y,pts[2].x,pts[2].y,pts[3].x,pts[3].y);
        c.strokeStyle=ink;c.lineWidth=2.5;c.stroke();
        c.beginPath();
        for(const j of [0,3]){
          const h=pts[j===0?1:2];
          c.moveTo(pts[j].x,pts[j].y);c.lineTo(h.x,h.y);
        }
        c.lineWidth=1;c.strokeStyle='#eeeefd';c.stroke();
        for(const p of pts){
          const inner=p.j===1 || p.j===2;
          c.beginPath();
          if(inner)c.arc(p.x,p.y,5.4,0,Math.PI*2);else c.rect(p.x-4.8,p.y-4.8,9.6,9.6);
          c.fillStyle=inner?'#fff':ink;c.fill();c.strokeStyle='#101114';c.stroke();
        }
      }
      c.restore();
    }
    function draw(){
      if(!W || !canvas.isConnected)return;
      span=bound(span,4/s.p.ppq,1e7);left=bound(left,0,1e7-span);
      scale=(W-G)/span;
      changed=preview.length?new Set(covered().map(p=>p.ref)):null;
      chosen=new Set(selected);newPoints=new Set(preview);
      dots=[];handles=[];grid();
      c.font='11px system-ui';c.fillStyle='#a0a5b7';
      c.fillText(tr('小节','Bar'),12,14);c.fillStyle=t.color;c.fillText(tr('单音','Notes'),12,37);
      for(let i=0;i<ids.length;i++){
        const id=ids[i],top=ruler+i*rowH,ink=color(id);
        if(compare && id===current)for(const other of ids)if(other!==id)trace(other,i,true);
        trace(id,i);
        c.font='600 12px system-ui';c.fillStyle=ink;
        const desc=id.startsWith('cc:')?'CC '+C.lane(id).number:id.startsWith('poly:')?'AT '+Project.noteName(C.lane(id).number):label(id);
        const value=hover?.id===id?(hover.hit?.value??hover.value):C.at(s,t,id,anchor);
        const secondary=id.startsWith('cc:')?I18n.t(E.ccNames[C.lane(id).number]||''):id==='tempo'?'BPM':
          id==='bend'?'±'+formatted(s.automation.lanes.get(t).at(anchor).range)+tr(' 半音',' st'):id==='velocity'?tr('起音','Attack'):'';
        c.fillText(desc,12,top+rowH/2-(secondary?16:9),G-19);
        if(secondary){c.font='11px system-ui';c.fillStyle='#a5a9bb';c.fillText(secondary,12,top+rowH/2+1,G-19);}
        c.font='12px monospace';c.fillStyle='#ecedf6';
        c.fillText((id==='bend' && value>0?'+':'')+formatted(value),12,top+rowH/2+(secondary?19:10),G-18);
        if(id===current){c.fillStyle=ink;c.fillRect(0,top+10,3,rowH-20);}
      }
      if(hover && hover.x>=G && !drag){
        c.fillStyle='#ffffff42';c.fillRect(hover.x,0,1,H);
        if(hover.id){
          const p=hover.hit||hover;
          const text=formatted(p.beat)+'  ·  '+formatted(p.value)+(hover.id==='bend'?'  '+formatted(p.value*s.automation.lanes.get(t).at(p.beat).range/8192)+tr(' 半音',' st'):'');
          c.font='11px monospace';
          const w=Math.min(W-G,c.measureText(text).width+16);
          const xx=bound(hover.x+12,G,W-w),yy=hover.y<60?hover.y+20:hover.y-30;
          c.fillStyle='#30323e';c.fillRect(xx,yy-11,w,22);c.fillStyle='#ffffff';c.fillText(text,xx+8,yy,w-16);
        }
      }
      if(drag?.op==='box'){
        const a=drag.start,b=drag.now;
        c.fillStyle='#c4baff24';c.strokeStyle='#c4baff';c.lineWidth=1;
        c.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);c.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
      }
      scroll.max=Math.max(0,limit()-span);scroll.value=left;
      if(!stop)scrub(anchor);
    }
    function pt(e){
      const box=canvas.getBoundingClientRect();
      const px=(e.clientX-box.left)*W/box.width,py=(e.clientY-box.top)*H/box.height;
      const i=bound(Math.floor((py-ruler)/rowH),0,ids.length-1);
      const beat=bound(left+(px-G)/scale,0,1e7),id=py>=ruler?ids[i]:null;
      const p={x:px,y:py,beat,id,i};
      if(id)p.value=valueAt(id,py);
      if(!drag){
        let distance=e.pointerType==='touch'?15:9;
        for(const dot of dots){
          if(dot.p.id!==id)continue;
          const d=Math.hypot(px-dot.x,py-dot.y);
          if(d<distance){distance=d;p.hit=dot.p;}
        }
        distance=14;
        for(const h of handles){
          const d=Math.hypot(px-h.x,py-h.y);
          if(d<distance){distance=d;p.handle=h.j;}
        }
      }
      return p;
    }
    function valueAt(id,py){
      const [lo,hi]=ranges.get(id),i=ids.indexOf(id);
      return C.round(id,lo+(hi-lo)*bound((ruler+(i+1)*rowH-margin-py)/(rowH-2*margin),0,1));
    }
    function snap(b,alt=false,id=current){
      if(!alt)b=s.quantize(b);
      if(note && id!=='tempo'){
        const a=Math.ceil(note.startTime*s.p.ppq-1e-8)/s.p.ppq;
        b=bound(b,a,Math.max(a,(Math.ceil(note.endTime*s.p.ppq-1e-8)-1)/s.p.ppq));
      }
      return C.tick(b,s.p.ppq);
    }
    const inFocus=p=>!note || p.id==='tempo' || p.beat>=note.startTime-1e-9 && p.beat<note.endTime-1e-9;
    const shown=p=>p.ref && p.beat>=left-1e-8 && p.beat<=left+span+1e-8 && inFocus(p);
    function select(data){
      selected=data;
      if(selected.length===1)current=selected[0].id;
      update();draw();
    }
    function covered(){
      if(!draft)return drag?.op==='draw'?drag.take:selected;
      const [a,,,b]=draft.controls;
      return rows.get(draft.id).filter(p=>p.ref && inFocus(p) && p.beat>=a.beat-1e-9 && p.beat<=b.beat+1e-9);
    }
    function commit(take,put){
      if(s.recording || s.documentRef!==originalDoc || !s.p.tracks.includes(t))return;
      stop?.();
      // End a focused gesture at the channel's previous value, not a fixed
      // default. Never replace another note's controller at that boundary.
      if(note){
        const touched=new Set();
        for(const p of [...take,...put])if(p.id!=='velocity' && p.id!=='tempo')touched.add(p.id);
        put=put.map(p=>inFocus(p)?p:{...p,beat:snap(p.beat,true,p.id)});
        for(const id of touched){
          const beat=Math.ceil(note.endTime*s.p.ppq-1e-8)/s.p.ppq;
          if(rows.get(id)?.some(p=>Math.round(p.beat*s.p.ppq)===Math.round(beat*s.p.ppq)))continue;
          put.push({id,beat,value:C.at(s,t,id,beat)});
        }
      }
      const refs=C.write(s,t,take,put);
      s.commit();preview=[];draft=null;hover=null;rebuild(refs);
    }
    function transform(options){
      return C.transform(selected,{ranges,ppq:s.p.ppq,...options});
    }
    function copy(){
      if(!selected.length || draft)return;
      clipboard=C.copy(selected);update();hint(tr('已复制，点击标尺定位后粘贴。','Copied. Click the ruler to choose a paste point.'));
    }
    function paste(){
      if(!clipboard.length || draft)return;
      const velocities=rows.get('velocity')||(clipboard.some(p=>p.id==='velocity')?C.points(s,t,['velocity']).get('velocity'):[]);
      const data=C.paste(clipboard,anchor,s.p.ppq,velocities);
      const put=data.filter(inFocus);
      if(!put.length)return hint(tr('此处没有对应起音，或位置超出单音范围。','No matching note attacks here, or the target is outside note focus.'));
      const needed=[...new Set(put.map(p=>p.id))].filter(id=>!ids.includes(id));
      if(needed.length+ids.length>8)return hint(tr('请先收起其他曲线，再粘贴所需曲线。','Hide a lane to make room for the clipboard.'));
      ids.push(...needed);
      commit([],put);
    }
    function remove(){
      if(!selected.length || draft)return;
      commit(selected,selected.filter(p=>p.id==='velocity').map(p=>({...p,value:s.velocity})));
    }
    function cancel(){
      if(drag){
        if(drag.op==='move' || drag.op==='box')selected=drag.original;
        if(drag.op==='pan')left=drag.left;
        if(drag.op==='bezier')draft=null;
        if(drag.op==='handle'){
          draft.controls=drag.saved;preview=C.sample(current,draft.controls,s.p.ppq,rows.get(current));
        }
        drag=null;
      }else if(draft)draft=null;
      if(!draft)preview=[];
      hover=null;update();draw();
    }
    function history(redo){
      if((redo?$('cvRedo'):$('cvUndo')).disabled)return;
      if(draft || drag)return cancel();
      stop?.();s.history(redo);
      if(s.documentRef!==originalDoc)return dialog.close();
      t=s.current;hover=null;preview=[];
      if(note){
        note=t.notes.find(n=>n.midiNote===focus?.midiNote && n.startTime===focus.start);
        if(note)s.selected=new Set([note]);
      }
      rebuild();
    }
    function bezier(id,controls){
      draft={id,controls};
      preview=C.sample(id,controls,s.p.ppq,rows.get(id));update();draw();
    }
    function setMode(next){
      if(drag)return;
      draft=null;preview=[];mode=next;
      if(next==='Bezier'){
        const a=selected.filter(p=>p.id===current).sort(E.compare);
        if(a.length>=2 && a[0].beat<a.at(-1).beat)return bezier(current,C.handles({...a[0]},{...a.at(-1)}));
        if(note && current!=='velocity'){
          const start=snap(note.startTime,true),end=snap(note.endTime,true);
          if(end>start){
            const v=C.at(s,t,current,start),u=C.at(s,t,current,end);
            const pts=C.handles({beat:start,value:v},{beat:end,value:u});
            pts[1].value=pts[2].value=current==='bend'?4096:Math.max(0,v-30);
            return bezier(current,pts);
          }
        }
      }
      update();draw();
    }
    function paint(d,last,alt){
      const {start}=d,id=start.id;
      let a={id,beat:snap(start.beat,d.alt,id),value:start.value};
      let b={id,beat:snap(last.beat,alt,id),value:valueAt(id,last.y)};
      if(a.beat>b.beat)[a,b]=[b,a];
      if(d.op==='bezier'){
        if(a.beat!==b.beat)bezier(id,C.handles(a,b));
        return;
      }
      const row=rows.get(id),single=a.beat===b.beat;
      if(single && id==='velocity'){
        const limit=12/scale;
        const nearby=row.filter(p=>inFocus(p) && Math.abs(p.beat-a.beat)<=limit);
        nearby.sort((x,y)=>Math.abs(x.beat-a.beat)-Math.abs(y.beat-a.beat));
        d.take=nearby.filter(p=>p.beat===nearby[0]?.beat);
        preview=d.take.map(p=>({...p,value:b.value}));
      }else{
        d.take=row.filter(p=>p.ref && inFocus(p) && p.beat>=a.beat-1e-9 && p.beat<=b.beat+1e-9);
        if(single)preview=[b];
        else{
          const controls=C.handles(a,b);
          controls[1].value=a.value+(b.value-a.value)/3;controls[2].value=a.value+2*(b.value-a.value)/3;
          preview=C.sample(id,controls,s.p.ppq,row);
        }
      }
      draw();
    }
    function begin(e){
      if(drag || e.button>1)return;
      e.preventDefault();canvas.focus({preventScroll:true});panel.hidden=true;
      const p=pt(e);
      let op;
      if(space || mode==='Pan' || e.button===1)op='pan';
      else if(!p.id){
        const hit=p.y>=23 && ribbon.find(r=>p.x>=r.start && p.x<=r.end && Math.abs(p.y-r.yy)<5);
        if(hit && !draft){
          note=hit.n;anchor=note.startTime;focus={midiNote:note.midiNote,start:note.startTime};
          ids.splice(0,ids.length,'bend','cc:11','cc:74','poly:'+note.midiNote);current='bend';
          frame(note.startTime,note.endTime);rebuild();return;
        }
        op='seek';
      }else if(draft && p.handle!=null)op='handle';
      else if(draft)return hint(tr('先写入或取消当前曲线。','Write or cancel the current curve first.'));
      else if(p.x<G){
        current=p.id;
        const range=rows.get(current).filter(shown);
        select(e.shiftKey?[...new Set([...selected,...range])]:range);return;
      }else if(mode==='Draw')op='draw';
      else if(mode==='Bezier')op='bezier';
      else if(p.hit && inFocus(p.hit))op='move';
      else op='box';
      if(op!=='pan' && op!=='seek' && op!=='handle')current=p.id;
      hover=null;
      const d=drag={op,id:e.pointerId,start:p,now:p,original:selected,left,alt:e.altKey,shift:e.shiftKey};
      if(op==='move'){
        if(e.shiftKey && selected.includes(p.hit)){
          drag=null;return select(selected.filter(q=>q!==p.hit));
        }
        if(!selected.includes(p.hit))selected=e.shiftKey?[...selected,p.hit]:[p.hit];
      }
      if(op==='box' && !e.shiftKey)selected=[];
      if(op==='handle')d.saved=draft.controls.map(h=>({...h}));
      if(op==='draw'){selected=[];paint(d,p,e.altKey);}
      if(op==='seek'){anchor=C.tick(p.beat,s.p.ppq);stop?.();}
      if(op==='bezier')selected=[];
      if(canvas.hasPointerCapture(e.pointerId) || e.isTrusted)canvas.setPointerCapture(e.pointerId);
      update();draw();
    }
    function move(e){
      const p=pt(e),d=drag;
      if(!d){
        hover=p;canvas.style.cursor=space||mode==='Pan'?'grab':p.handle!=null?'move':p.x<G || !p.id?'pointer':
          mode==='Select' && p.hit?'move':'crosshair';draw();return;
      }
      if(d.id!==e.pointerId)return;
      const a=d.start;
      d.now=p;d.moved ||= Math.hypot(a.x-p.x,a.y-p.y)>2;
      if(d.op==='seek'){anchor=C.tick(p.beat,s.p.ppq);draw();return;}
      if(!d.moved)return;
      if(d.op==='pan')left=bound(d.left+(a.x-p.x)/scale,0,1e7-span);
      if(d.op==='box'){
        const lo=Math.min(a.x,p.x),hi=Math.max(a.x,p.x),top=Math.min(a.y,p.y),bottom=Math.max(a.y,p.y);
        selected=[...new Set([...(d.shift?d.original:[]),...dots.filter(h=>
          h.x>=lo && h.x<=hi && h.y>=top && h.y<=bottom && inFocus(h.p)).map(h=>h.p)])];
        update();
      }
      if(d.op==='move'){
        const time=Math.abs(a.x-p.x)>2?snap(a.hit.beat+(p.x-a.x)/scale,e.altKey)-a.hit.beat:0;
        preview=transform({time,value:(a.y-p.y)/(rowH-2*margin)});
      }
      if(d.op==='draw' || d.op==='bezier')return paint(d,p,e.altKey);
      if(d.op==='handle'){
        const points=d.saved.map(h=>({...h})),j=a.handle;
        const h=points[j],inner=j===1||j===2;
        const next=inner?p.beat:snap(p.beat,e.altKey);
        const min=j?points[j-1].beat:0,max=j<3?points[j+1].beat:1e7;
        h.beat=bound(next,min,max);h.value=valueAt(current,p.y);
        return bezier(current,points);
      }
      draw();
    }
    function end(e){
      const d=drag;
      if(!d || d.id!==e.pointerId)return;
      if(e.type!=='pointerup'){
        if(d.op==='bezier')draft=null;
        cancel();return;
      }
      move(e);drag=null;
      if(d.op==='move' && d.moved && preview.length)return commit(selected,preview);
      if(d.op==='draw' && preview.length)return commit(d.take,preview);
      if(d.op==='draw' && !preview.length)hint(tr('请在音符起点上调整力度。','Draw velocity at an existing note attack.'));
      if(d.op==='box' && !d.moved)anchor=C.tick(d.start.beat,s.p.ppq);
      update();draw();
    }
    canvas.onpointerdown=begin;canvas.onpointermove=move;
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=end;
    canvas.onpointerleave=()=>{if(!drag){hover=null;draw();}};
    canvas.ondblclick=e=>{
      const p=pt(e);
      if(mode==='Select' && !p.hit && p.id && p.x>=G){
        const d={op:'draw',start:p,alt:e.altKey};
        paint(d,p,e.altKey);
        if(preview.length)commit(d.take,preview);
      }
    };
    canvas.addEventListener('wheel',e=>{
      if(drag)return;
      if(e.ctrlKey || e.metaKey){e.preventDefault();zoom(Math.pow(1.18,-Math.sign(e.deltaY)),pt(e).beat);return;}
      if(!e.shiftKey && Math.abs(e.deltaY)>Math.abs(e.deltaX) && viewport.scrollHeight>viewport.clientHeight+1)return;
      e.preventDefault();left=bound(left+(e.deltaX||e.deltaY)/scale,0,1e7-span);draw();
    },{passive:false});
    function changeLanes(id,show){
      if(drag || draft)return;
      if(show && !ids.includes(id)){
        if(ids.length>=8){hint(tr('最多并排查看 8 条曲线。','Show up to 8 lanes at once.'));return;}
        ids.push(id);
      }
      if(!show && ids.length>1 && ids.includes(id))ids.splice(ids.indexOf(id),1);
      current=show?id:ids.includes(current)?current:ids[0];
      Motion.canvasChange(canvas,()=>{
        rebuild(new Set(selected.map(p=>p.ref)));options();
        if(show)viewport.scrollTop=Math.max(0,ruler+(ids.indexOf(current)+1)*rowH-viewport.clientHeight);
      });
      const pick=[...$('cvOptions').children].find(b=>b.dataset.lane===id);
      if(pick)pick.focus({preventScroll:true});
    }
    function options(){
      const list=$('cvOptions'),custom=$('cvCustom');
      const used=s.automation.lanes.get(t).events.map(C.key).filter(allowed);
      const entries=[...new Set([...ids,...common,...used])];
      list.replaceChildren();custom.replaceChildren();
      for(const id of entries){
        const b=document.createElement('button');b.textContent=label(id);
        b.style.setProperty('--cv-ink',color(id));b.dataset.lane=id;
        active(b,ids.includes(id));b.disabled=ids.length===1 && ids.includes(id);
        b.onclick=()=>changeLanes(id,!ids.includes(id));list.append(b);
      }
      for(const type of ['cc','poly'])for(let n=0;n<128;n++){
        const id=type+':'+n;
        if(allowed(id) && !ids.includes(id))custom.add(new Option(label(id),id));
      }
    }
    $('cvLayers').onclick=()=>{
      if(draft){hint(tr('先写入或取消当前曲线。','Write or cancel the current curve first.'));return;}
      panel.hidden=!panel.hidden;if(!panel.hidden){options();Motion.reveal(panel);}update();
    };
    $('cvAdd').onclick=()=>changeLanes($('cvCustom').value,true);
    $('cvCompare').onclick=()=>Motion.canvasChange(canvas,()=>{compare=!compare;update();draw();});
    $('cvLink').onclick=()=>{
      s.linkExpression=!s.linkExpression;update();
      hint(s.linkExpression?link:tr('移动音符时保留原有控制点。','Controls stay in place when notes move.'));
    };
    $('cvVoice').onclick=()=>{
      if(!note||drag)return;
      if(draft)return hint(tr('先写入或取消当前曲线。','Write or cancel the current curve first.'));
      stop?.();ExpressionUI.open(note);
    };
    $('cvIsolate').onclick=()=>{
      if(!note || draft || drag)return;
      stop?.();
      const isolated=separator?separator(s,note):C.separate(s,note,Midi,Project.noteName(note.midiNote)+' · CH '+(C.spare(s,t,Midi)+1));
      if(!isolated)return;
      s.active=s.p.tracks.indexOf(isolated);s.selected=new Set([note]);t=isolated;
      s.commit();rebuild();
      hint(tr('已移到独立通道，撤销可还原。','Moved to a separate channel. Undo to restore.'));
    };
    $('cvUnfocus').onclick=()=>{if(!drag){cancel();note=null;frame(0,lastBeat());rebuild();}};
    for(const name of ['Select','Draw','Bezier','Pan'])$('cv'+name).onclick=()=>setMode(name);
    $('cvOut').onclick=()=>zoom(1/1.6);$('cvFit').onclick=fit;$('cvIn').onclick=()=>zoom(1.6);
    scroll.oninput=()=>{left=+scroll.value;draw();};
    $('cvUndo').onclick=()=>history(false);$('cvRedo').onclick=()=>history(true);
    $('cvAll').onclick=()=>select([...rows.values()].flatMap(row=>row.filter(shown)));
    $('cvCopy').onclick=copy;$('cvPaste').onclick=paste;$('cvDelete').onclick=remove;
    $('cvProcess').onchange=e=>{
      const action=e.target.value;e.target.value='';
      if(action && selected.length)commit(selected,transform({action}));
    };
    $('cvAdjust').onsubmit=e=>{
      e.preventDefault();
      if(selected.length===1){
        const p=selected[0],beat=$('cvBeat').disabled?p.beat:snap(+$('cvBeat').value,true);
        commit(selected,[{...p,value:+$('cvValue').value,beat}]);
      }else if(selected.length)commit(selected,transform({stretch:+$('cvTime').value/100,gain:+$('cvGain').value/100}));
    };
    $('cvCancel').onclick=cancel;
    $('cvWrite').className='primary';$('cvWrite').onclick=()=>{if(draft && preview.length)commit(covered(),preview);};
    function audition(){
      if(stop)return stop();
      const from=note?.startTime??(anchor>=left && anchor<left+span?anchor:left);
      const to=note?.endTime??Math.min(left+span,Math.max(s.length,from+1));
      const notes=note?[note]:s.visibleNotes(t,from,to);
      const source=notes.map(n=>({n,t}));
      let map=s.clock,curves=s.automation.lanes;
      if(draft){
        // Audition a disposable lane. Program changes and other parts of
        // the shared channel are still chased exactly as during playback.
        const remove=new Set(covered().map(p=>p.ref));
        if(current==='velocity'){
          const byNote=new Map(preview.map(p=>[p.ref,p.value]));
          for(const row of source)if(byNote.has(row.n))row.n={...row.n,velocity:byNote.get(row.n)};
        }else if(current==='tempo'){
          const tempos=s.p.tempos.filter(e=>!remove.has(e));
          for(const p of preview)if(p.beat>0)tempos.push({beat:p.beat,bpm:p.value});
          map=E.clock({...s.p,bpm:preview[0]?.beat===0?preview[0].value:s.p.bpm,tempos:tempos.sort(E.compare)});
        }else{
          const events=curves.get(t).events.filter(e=>!remove.has(e));
          for(const {beat,value} of preview)events.push({...C.lane(current),beat,value});
          curves=new Map([[t,E.lane(events.sort(E.compare))]]);
        }
      }
      if(!source.some(({n})=>n.startTime<to && n.endTime>from))return hint(tr('当前范围没有音符。','No notes in this span.'));
      buttonIcon($('cvPlay'),'stop',tr('停止试听','Stop audition'));active($('cvPlay'),true);
      stop=auditionRows(source,from,to,false,scrub,()=>{
        stop=null;if(!root.isConnected)return;
        buttonIcon($('cvPlay'),'play',tr('试听 · Enter','Audition · Enter'));active($('cvPlay'),false);scrub(anchor);
      },curves,60,map,true);
    }
    $('cvPlay').onclick=audition;
    function keys(e){
      if(!dialog.open || !root.isConnected || e.isComposing)return;
      const command=e.metaKey || e.ctrlKey;
      const action=fn=>{e.preventDefault();e.stopPropagation();fn();};
      if(e.code==='Escape'){
        if(!panel.hidden)return action(()=>{panel.hidden=true;update();$('cvLayers').focus();});
        if(drag || draft)return action(cancel);
        if(stop)return action(stop);
        return;
      }
      if(e.target.closest('input,select,textarea'))return;
      if(command){
        const fn={KeyA:()=>$('cvAll').click(),KeyC:copy,KeyX:()=>{copy();remove();},KeyV:paste,
          KeyZ:()=>history(e.shiftKey),KeyY:()=>history(true)}[e.code];
        if(fn && !e.repeat && !drag)return action(fn);
      }
      if(e.target.closest('button') && ['Enter','Space'].includes(e.code))return;
      if(e.code==='Space')return action(()=>{space=true;canvas.style.cursor='grab';});
      if(drag)return;
      if(e.code==='Enter')return action(draft?()=>$('cvWrite').click():audition);
      if(e.code==='Delete' || e.code==='Backspace')return action(remove);
      if(!draft && e.code.startsWith('Arrow') && selected.length){
        const dx=(e.code==='ArrowRight')-(e.code==='ArrowLeft'),dy=(e.code==='ArrowUp')-(e.code==='ArrowDown');
        action(()=>{
          const data=transform({time:dx*(e.shiftKey?s.step:1/s.p.ppq)});
          if(dy)for(const p of data)p.value=C.round(p.id,p.value+dy*(e.shiftKey?10:1));
          commit(selected,data);
        });
      }
    }
    const release=e=>{if(e.code==='Space'){space=false;canvas.style.cursor='';}};
    const blur=()=>{space=false;if(drag)cancel();};
    function outside(e){
      if(!panel.hidden && !panel.contains(e.target) && !$('cvLayers')?.contains(e.target)){
        panel.hidden=true;update();
      }
    }
    dialog.addEventListener('keydown',keys);dialog.addEventListener('keyup',release);
    dialog.addEventListener('pointerdown',outside);window.addEventListener('blur',blur);
    const observer=new ResizeObserver(measure);observer.observe(viewport);
    disposeModal(root,()=>{
      observer.disconnect();stop?.();clearTimeout(infoTimer);
      dialog.removeEventListener('keydown',keys);dialog.removeEventListener('keyup',release);
      dialog.removeEventListener('pointerdown',outside);window.removeEventListener('blur',blur);
      dialog.style.removeProperty('--cv-color');
    });
    if(note){anchor=note.startTime;frame(note.startTime,note.endTime);}
    else if(beat<left || beat>left+span)left=Math.max(beat-span*.2,0);
    rebuild();canvas.focus({preventScroll:true});
  }
  return {entry,noteEntry,open,setSeparator:fn=>{separator=fn;}};
})();
