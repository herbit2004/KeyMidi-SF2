'use strict';

const ExpressionUI=(()=>{
  const X=MPE,tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const button=(id,ico,label,caption='')=>'<button type="button" id="'+id+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+
    (ico?icon(ico):'')+(caption?'<span>'+esc(caption)+'</span>':'')+'</button>';
  const select=(id,label,options,chosen)=>'<select id="'+id+'" aria-label="'+esc(label)+'">'+
    options.map(([v,txt])=>'<option value="'+v+'"'+(chosen===v?' selected':'')+'>'+esc(txt)+'</option>').join('')+'</select>';
  const number=(id,label,v,max,min=0,step=1)=>'<label>'+label+'<input required type="number" value="'+v+'" min="'+min+
    '" max="'+max+'" step="'+step+'" id="'+id+'"></label>';
  const tabs=(key,items)=>'<div class="xpTabs">'+items.map(([v,label])=>'<button type="button" data-'+key+'="'+v+'">'+
    esc(label)+'</button>').join('')+'</div>';
  function tabBar(key,selected,change){
    const rows=$$('[data-'+key+']');
    const show=value=>{for(const b of rows)active(b,b.dataset[key]===value);};
    for(const b of rows)b.onclick=()=>{show(b.dataset[key]);change(b.dataset[key]);};
    show(selected);
  }
  const clone=data=>JSON.parse(JSON.stringify(data));
  const checkRecording=()=>{if(s.recording){toast('请先结束录制');return true;}return false;};
  const title=()=>tr('逐音表情…','Per-note expression…');
  const entry=()=>[title(),()=>open(),s.selected.size===1?Project.noteName([...s.selected][0].midiNote)+' · MPE':'MPE',s.selected.size!==1];
  const kind=x=>x.type==='cc'?'cc'+x.number:x.type;
  const closeButton=()=>'<button type="button" id="xpCancel">'+tr('取消','Cancel')+'</button>';
  function open(note=s.selected.values().next().value){
    if(checkRecording()||roll.down)return;
    const t=s.owners.get(note);
    if(!t)return toast(tr('请先选择一个音符。','Select one note first.'));
    const lanes=[['bend',tr('弯音','Pitch')],['pressure',tr('压力','Pressure')],['cc74',tr('亮度','Timbre')],['cc11',tr('表情','Expression')]];
    const draft=clone(note);
    draft.expression??={range:48,points:[]};
    const getExpression=()=>draft.expression;
    let lane='bend',focus=null,drag=null,stop=null,raf=0,previewing='',dirty=false;
    const stack=[],redo=[];
    const noteTitle=Project.noteName(note.midiNote);
    modal(tr('逐音表情','Per-note expression')+' · '+noteTitle,
      '<form id="xpEditor" class="xpPanel" translate="no">'+
      '<div class="xpLine xpIdentity"><strong><i></i>'+esc(displayTrackName(t))+'</strong><span>'+formatted(note.startTime)+' – '+formatted(note.endTime)+
      ' '+tr('拍','beats')+'</span><b>MPE · MIDI 2.0</b></div>'+
      tabs('xplane',lanes)+
      '<div class="xpPlot"><canvas id="xpCanvas" tabindex="0" aria-describedby="xpHint"></canvas><div id="xpPlayhead" hidden></div></div>'+
      '<div class="xpLine xpReadout"><output id="xpValue"></output>'+
      button('xpAdd','plus',tr('加点','Add point'))+button('xpDelete','bin',tr('删除所选点','Delete selected point'))+
      button('xpUndo','undo',tr('撤销本次编辑','Undo edit'))+button('xpRedo','redo',tr('重做本次编辑','Redo edit'))+'</div>'+
      '<p id="xpHint">'+tr('点按加点，拖动调节。方向键微调，Delete 删除。','Click to add. Drag or use arrow keys to adjust. Delete removes a point.')+'</p>'+
      '<details id="xpDetails"><summary>'+tr('精确数值与力度','Precision and velocity')+'</summary><div class="xpFields">'+
      number('xpTime',tr('位置 %','Position %'),0,100,0,'any')+number('xpRaw',tr('数值 · 32 位','Value · 32-bit'),0,X.MAX)+
      number('xpVelocity',tr('按键 · 16 位','Attack · 16-bit'),X.velocity(note),65535)+
      number('xpRelease',tr('抬键 · 16 位','Release · 16-bit'),X.velocity(note,true),65535)+
      number('xpRange',tr('弯音 ± 半音','Bend ± semitones'),getExpression().range,127.99999999,0,'any')+
      '<button type="button" id="xpClear">'+tr('清空本条曲线','Clear lane')+'</button></div></details>'+
      '<div class="buttons">'+button('xpBefore','play',tr('试听原音','Listen to original'),tr('原音','Before'))+
      button('xpAfter','play',tr('试听修改','Listen to edit'),tr('试听','After'))+
      '<span class="xpSpace"></span>'+closeButton()+'<button id="xpApply" class="primary">'+tr('应用','Apply')+'</button></div>'+
      '</form>',true);
    const root=$('xpEditor'),canvas=$('xpCanvas'),head=$('xpPlayhead'),ctx=canvas.getContext('2d');
    dialog.classList.add('xpDialog');
    root.style.setProperty('--xp',t.color);
    const points=()=>getExpression().points.filter(x=>kind(x)===lane);
    const tidy=()=>getExpression().points.sort(X.comparePoints);
    const bounds=()=>({left:40,top:15,w:Math.max(5,canvas.clientWidth-57),h:Math.max(5,canvas.clientHeight-42)});
    // Keep the x-axis fixed throughout a drag, edit and undo. A shortened
    // damper tail can leave still-writable messages past the audible note.
    const late=getExpression().points.reduce((n,x)=>Math.max(n,x.after||0),0);
    const span=Math.max(1e-9,note.endTime-note.startTime);
    const end=late ? .76 : 1;
    const position=x=>x.after?end+(1-end)*x.after/late:x.at*end;
    const setPosition=(p,x)=>{
      if(x<=end){p.at=bound(x/end,0,1);delete p.after;}
      else{p.at=1;p.after=late*bound((x-end)/(1-end),0,1);}
    };
    if(late){
      $('xpTime').max=String(100+100*late/span);
      $('xpHint').textContent=tr('虚线右侧的控制点晚于尾音，仍会写入 MIDI 2.0。向左拖回发声区即可听到。','Points past the dashed line are silent and saved to MIDI 2.0. Drag them left to hear them.');
    }
    const neutral=()=>lane==='cc11'?X.MAX:lane==='pressure'?0:X.MID;
    function label(value){
      if(lane!=='bend')return Math.round(value/X.MAX*1000)/10+'%';
      const v=(value/X.MID-1)*getExpression().range;
      return (v>0?'+':'')+Number(v.toFixed(3))+' '+tr('半音','st');
    }
    const labelY=value=>lane==='bend'?Number(((value*2-1)*getExpression().range).toFixed(1)):Math.round(value*100)+'%';
    function repaint(){
      const d=Math.min(2,devicePixelRatio||1),width=canvas.clientWidth,height=canvas.clientHeight;
      if(!width||!height)return;
      if(canvas.width!==Math.round(width*d)||canvas.height!==Math.round(height*d)){
        canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);
      }
      const c=ctx,{left,top,w,h}=bounds(),a=points();
      const x=p=>left+position(p)*w,y=p=>top+(1-p.value/X.MAX)*h;
      c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,width,height);
      c.font='11px monospace';c.textBaseline='middle';c.lineWidth=1;
      for(let i=0;i<=4;i++){
        const u=i/4,at=left+u*w*end,r=top+(1-u)*h;
        c.fillStyle=i===2?'#4b505d':'#30333c';
        c.fillRect(left,Math.round(r),w,1);c.fillStyle='#30333c';c.fillRect(Math.round(at),top,1,h);
        c.fillStyle='#969ead';c.textAlign='right';
        if(!(i%2))c.fillText(labelY(u),left-7,r,34);
        c.textAlign=i===4?'right':i===0?'left':'center';c.fillText(u*100+'%',at,top+h+14);
      }
      if(late){
        const line=left+w*end;
        c.fillStyle='#080a125c';c.fillRect(line,top,w*(1-end),h);
        c.setLineDash([3,4]);c.strokeStyle='#a6a9b9';
        c.beginPath();c.moveTo(line,top);c.lineTo(line,top+h);c.stroke();c.setLineDash([]);
        c.textAlign='right';c.fillStyle='#a6a9b9';c.fillText(tr('尾音后','After'),left+w,top+h+14,w*(1-end)-3);
      }
      const base=top+(1-neutral()/X.MAX)*h;
      c.beginPath();c.moveTo(left,base);
      let previous=base;
      for(const p of a){c.lineTo(x(p),previous);c.lineTo(x(p),y(p));previous=y(p);}
      c.lineTo(left+w,previous);c.lineWidth=1.8;c.strokeStyle=t.color;c.stroke();
      c.lineTo(left+w,base);c.lineTo(left,base);c.closePath();c.globalAlpha=.12;c.fillStyle=t.color;c.fill();c.globalAlpha=1;
      let px=-12;
      for(const p of a){
        if(p===focus||x(p)-px<5)continue;
        c.beginPath();c.arc(x(p),y(p),3.5,0,Math.PI*2);c.fill();px=x(p);
      }
      if(focus){
        c.globalAlpha=.17;c.beginPath();c.arc(x(focus),y(focus),11,0,Math.PI*2);c.fill();c.globalAlpha=1;
        c.fillStyle='#17181d';c.beginPath();c.arc(x(focus),y(focus),5,0,Math.PI*2);c.fill();c.strokeStyle=t.color;c.lineWidth=2.5;c.stroke();
      }
    }
    function paint(){
      if(!raf)raf=requestAnimationFrame(()=>{raf=0;repaint();});
    }
    function refresh(){
      const a=points();
      if(!a.includes(focus))focus=a[0]||null;
      const position=focus?.after?tr('尾音后 +','After end +')+Number(focus.after.toFixed(3))+tr(' 拍',' beats'):
        Number(((focus?.at||0)*100).toFixed(2))+'%';
      $('xpValue').textContent=focus?position+'  ·  '+label(focus.value)+'  ·  '+(a.indexOf(focus)+1)+' / '+a.length:
        tr('点按添加第一个控制点','Click to add the first point');
      canvas.setAttribute('aria-label',lanes.find(x=>x[0]===lane)[1]+' · '+$('xpValue').textContent);
      $('xpClear').disabled=!a.length;
      $('xpUndo').disabled=!stack.length;$('xpRedo').disabled=!redo.length;
      $('xpDelete').disabled=$('xpTime').disabled=$('xpRaw').disabled=!focus;
      $('xpApply').disabled=!dirty;
      const fields={xpTime:focus?Math.min(+$('xpTime').max,Number((100*focus.at+100*(focus.after||0)/span).toFixed(8))):0,xpRaw:focus?.value||0,
        xpVelocity:X.velocity(draft),xpRelease:X.velocity(draft,true),xpRange:getExpression().range};
      for(const [id,value] of Object.entries(fields))if(document.activeElement!==$(id))$(id).value=value;
      paint();
    }
    const snapshot=()=>({data:clone(draft),index:getExpression().points.indexOf(focus),lane,dirty});
    let memory=0;
    function save(){
      stop?.();
      const record=snapshot(),size=getExpression().points.length+1;
      stack.push(record);memory+=size;redo.length=0;
      while(stack.length>1&&(memory>80000||stack.length>50))memory-=stack.shift().data.expression.points.length+1;
      dirty=true;
    }
    function history(forward){
      const source=forward?redo:stack,target=forward?stack:redo;
      if(!source.length)return;
      stop?.();target.push(snapshot());
      const state=source.pop();
      for(const k of Object.keys(draft))delete draft[k];
      Object.assign(draft,state.data);focus=getExpression().points[state.index]||null;
      lane=state.lane;dirty=state.dirty;
      for(const b of $$('[data-xplane]'))active(b,b.dataset.xplane===lane);
      memory=stack.reduce((v,s)=>v+s.data.expression.points.length+1,0);
      refresh();
    }
    function add(at,value){
      focus={at,value,type:lane.startsWith('cc')?'cc':lane,...(lane.startsWith('cc')?{number:+lane.slice(2)}:{})};
      getExpression().points.push(focus);tidy();
    }
    function remove(clear=false){
      if(!focus)return;
      save();
      getExpression().points=getExpression().points.filter(x=>clear?kind(x)!==lane:x!==focus);
      refresh();
    }
    function move(at,value){
      if(at!=null)setPosition(focus,at);
      focus.value=bound(Math.round(value),0,X.MAX);
      delete focus.midiOrder;delete focus.chased;
      tidy();refresh();
    }
    tabBar('xplane',lane,id=>{
      if(lane===id)return;
      lane=id;focus=null;refresh();Motion.reveal?.(canvas);
    });
    $('xpDetails').ontoggle=()=>{if($('xpDetails').open)Motion.reveal?.(root.querySelector('.xpFields'));};
    $('xpAdd').onclick=()=>{save();add(focus&&focus.at<1?Math.min(1,focus.at+.125):0,focus?.value??neutral());refresh();canvas.focus();};
    $('xpDelete').onclick=()=>remove();$('xpClear').onclick=()=>remove(true);
    $('xpUndo').onclick=()=>history(false);$('xpRedo').onclick=()=>history(true);
    for(const id of ['xpTime','xpRaw','xpVelocity','xpRelease','xpRange'])$(id).onchange=e=>{
      if(!e.target.checkValidity())return;
      const v=+e.target.value;
      save();
      if(id==='xpTime')move(v<=100?v/100*end:end+(v-100)/100*span/late*(1-end),focus.value);
      else if(id==='xpRaw')move(null,v);
      else if(id==='xpRange')getExpression().range=v;
      else{
        const field=id==='xpVelocity'?'velocity':'release';
        draft.midi2={...draft.midi2,[field]:v};
        draft[field]=Math.max(field==='velocity'?1:0,v>>>9);
      }
      refresh();
    };
    function pointer(e){
      const box=canvas.getBoundingClientRect(),{left,top,w,h}=bounds();
      return {at:bound((e.clientX-box.left-left)/w,0,1),value:Math.round(X.MAX*bound(1-(e.clientY-box.top-top)/h,0,1))};
    }
    canvas.onpointerdown=e=>{
      if(drag || e.button!==0)return;
      e.preventDefault();canvas.focus({preventScroll:true});
      const p=pointer(e),{w,h}=bounds();
      let hit=null,r=e.pointerType==='touch'?18:10;
      for(const x of points()){
        const d=Math.hypot((position(x)-p.at)*w,(x.value-p.value)*h/X.MAX);
        if(d<r){r=d;hit=x;}
      }
      if(canvas.hasPointerCapture?.(e.pointerId)===false&&e.isTrusted)canvas.setPointerCapture(e.pointerId);
      if(!hit&&p.at>end)return;
      drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,saved:!hit};
      if(hit)focus=hit;
      else{save();add(p.at/end,p.value);}
      refresh();
    };
    canvas.onpointermove=e=>{
      if(!drag||drag.pointer!==e.pointerId)return;
      if(!drag.saved){
        if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<2)return;
        save();drag.saved=true;
      }
      const p=pointer(e);move(e.shiftKey?null:p.at,p.value);
    };
    canvas.onpointerup=canvas.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId)drag=null;};
    canvas.onpointercancel=e=>{if(drag?.pointer===e.pointerId){if(drag.saved)history(false);drag=null;}};
    canvas.onkeydown=e=>{
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.key==='Enter'||e.key===' '){e.preventDefault();$('xpAdd').click();return;}
      if(!focus)return;
      if(['Backspace','Delete'].includes(e.key)){e.preventDefault();remove();return;}
      if(!e.key.startsWith('Arrow'))return;
      e.preventDefault();
      if(!e.shiftKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
        const a=points();focus=a[(a.indexOf(focus)+(e.key==='ArrowLeft'?-1:1)+a.length)%a.length];refresh();return;
      }
      save();
      const dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
      const dy=e.key==='ArrowDown'?-1:e.key==='ArrowUp'?1:0;
      move(dx?bound(position(focus)+dx*.005*end,0,1):null,focus.value+dy*X.MAX*(e.shiftKey?.001:.01));
    };
    root.onkeydown=e=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input')){
        e.preventDefault();e.stopPropagation();history(e.shiftKey);
      }
    };
    function candidate(){
      const edited=clone(draft);
      if(!edited.expression.points.length&&!note.expression)delete edited.expression;
      return X.finishEdit(note,edited);
    }
    function listen(id){
      const same=previewing===id;stop?.();
      if(same)return;
      const el=$(id),html=el.innerHTML;
      const n=id==='xpBefore'?note:candidate();
      previewing=id;active(el,true);el.innerHTML=icon('stop')+'<span>'+tr('停止','Stop')+'</span>';
      head.hidden=false;
      stop=auditionRows([{t,n:{...n,muted:false}}],n.startTime,n.endTime,false,b=>{
        const {left,w}=bounds();head.style.transform='translateX('+(left+X.fraction(n,b)*w*end)+'px)';
      },()=>{head.hidden=true;stop=null;previewing='';active(el,false);el.innerHTML=html;},s.automation.lanes,60,s.clock,true);
    }
    $('xpBefore').onclick=()=>listen('xpBefore');$('xpAfter').onclick=()=>listen('xpAfter');
    $('xpCancel').onclick=()=>dialog.close();
    root.onsubmit=e=>{
      e.preventDefault();
      if(!dirty||!s.owners.has(note)||s.recording)return;
      stop?.();Object.assign(note,candidate());s.commit();dialog.close();
    };
    const observer=new ResizeObserver(paint);observer.observe(canvas);
    disposeModal(root,()=>{observer.disconnect();cancelAnimationFrame(raf);stop?.();});
    refresh();
  }
  const exportTitle=()=>tr('MIDI 2.0 与 MPE…','MIDI 2.0 & MPE…');
  function downloadClip(data,title){
    const file=new Blob([Midi2.pack(data)],{type:'application/octet-stream'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(file);a.download=title.replace(/[\\/:*?"<>|]/g,'_')+'.midi2';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function exportFile(p=s.p,requested='clip',format=1){
    if(checkRecording())return;
    const modes=[['clip','MIDI 2.0'],['mpe','MPE'],['basic',tr('普通 MIDI','Basic MIDI')]];
    const zone=[[ 'auto',tr('自动分区','Auto zone')],['lower',tr('下区 · CH 1','Lower · CH 1')],['upper',tr('上区 · CH 16','Upper · CH 16')]];
    const formats=[[1,tr('格式 1 · 分轨','Type 1 · Tracks')],[0,tr('格式 0 · 合并','Type 0 · Merge')]];
    const summary=X.describe(p,'clip');
    let mode=requested,plan=null;
    modal(tr('导出 MIDI','Export MIDI'),
      '<form id="xpExport" class="xpPanel" translate="no">'+tabs('xpformat',modes)+
      '<div id="xpReview"><div class="xpLine"><strong id="xpSummary"></strong>'+
      select('xpZone',tr('MPE 分区','MPE zone'),zone,'auto')+select('xpType',tr('文件格式','File format'),formats,format)+
      select('xpGroup',tr('通道组','Group'),[],null)+'</div>'+
      '<div id="xpRoute" class="xpRoute" role="list"></div><p id="xpLegend"></p>'+
      '<label id="xpVelocityOpt" hidden><input id="xpVelocity14" type="checkbox" aria-describedby="xpWarnings">'+
      '<span>'+tr('保留 14 位按键与松键力度','Keep 14-bit attack and release velocities')+'</span><b>CC88</b></label>'+
      '<ul id="xpWarnings" aria-live="polite"></ul>'+
      '<section id="xpSafety" hidden aria-live="polite"><p id="xpIssue"></p><div>'+
      '<button type="button" id="xpSeparate">'+tr('保留分轨','Keep type 1')+'</button>'+
      '<label id="xpSpareOption"><input id="xpSpare" type="checkbox" aria-describedby="xpIssue">'+tr('分配空闲通道','Use spare channels')+'</label>'+
      '<label><input id="xpAccept" type="checkbox" aria-describedby="xpIssue"><span id="xpLoss"></span></label></div></section></div>'+
      '<div class="buttons"><span class="xpSpace" id="xpResolution"></span>'+closeButton()+
      '<button class="primary" id="xpSave"></button></div></form>',true);
    const root=$('xpExport'),route=$('xpRoute'),alerts=$('xpWarnings');
    dialog.classList.add('xpDialog');
    const safety=$('xpSafety'),spare=$('xpSpare'),accept=$('xpAccept'),type=$('xpType');
    const velocity=$('xpVelocity14');
    function chart(){
      route.replaceChildren();$('xpLegend').textContent='';
      if(!plan)return;
      const port=+$('xpGroup').value;
      const zones=Array.from(plan.managers||[]).filter(([id])=>(id>>>4)===port);
      const byCh=new Map();
      for(const [t,id] of plan.routes||[...plan.channels].map(([t,ch])=>[t,16*SmfPorts.port(t)+ch])){
        if((id>>>4)!==Number($('xpGroup').value||0))continue;
        const ch=id&15;
        if(!byCh.has(ch))byCh.set(ch,[]);
        byCh.get(ch).push(t);
      }
      for(let i=0;i<16;i++){
        const cell=document.createElement('div'),tracks=byCh.get(i)||[],manager=zones.some(([id])=>(id&15)===i);
        cell.textContent=i+1;cell.setAttribute('role','listitem');
        if(tracks.length){
          cell.className=manager?'xpManager':'xpUsed';
          cell.style.setProperty('--xp',tracks[0].color);
        }
        cell.title='CH '+(i+1)+' · '+(manager?tr('管理通道','Manager'):tracks.length?tracks.map(t=>displayTrackName(t)).join(' / '):tr('空闲','Free'));
        cell.setAttribute('aria-label',cell.title);route.append(cell);
      }
      $('xpLegend').textContent=zones.length?
        zones.map(([id,n])=>{
          const manager=id&15;
          return tr('管理通道','Manager')+' CH '+(manager+1)+' · '+tr('成员通道','Members')+' CH '+(manager?16-n:2)+
            (n>1?'–'+(manager?15:n+1):'');
        }).join(' / ')+' · '+tr('需要支持 MPE 的接收端','Requires an MPE receiver'):
        byCh.size+' '+tr('个通道','channels')+' · '+summary.taggedCount+' '+tr('个逐音表情','expressive notes');
      if(plan.converted88)$('xpLegend').textContent+=' · '+tr('CC88 已并入 16 位力度','CC88 folded into 16-bit velocities');
    }
    function update(change){
      const hidden=safety.hidden;
      safety.hidden=true;
      if(change!==accept&&change!==spare){spare.checked=false;accept.checked=false;}
      if(change===spare)accept.checked=false;
      if(change===accept)spare.checked=false;
      let blocked=false;
      const isClip=mode==='clip',isMPE=mode==='mpe';
      const velocity14=!isClip&&summary.fineVelocity&&velocity.checked;
      $('xpVelocityOpt').hidden=velocity.disabled=isClip||!summary.fineVelocity;
      $('xpZone').hidden=!isMPE;$('xpType').hidden=isClip;$('xpGroup').hidden=true;
      $('xpGroup').replaceChildren();
      const filename=isClip?'.midi2':'.mid';
      $('xpSave').textContent=tr('导出 ','Export ')+filename;
      $('xpResolution').textContent=isClip?'UMP · 16 / 32 bit':velocity14?'CC88 · 14 bit':'SMF · 7 / 14 bit';
      alerts.replaceChildren();$('xpLegend').textContent='';
      const warn=(message,failed)=>{
        const li=document.createElement('li');li.textContent=message;
        if(failed)li.className='xpFailed';
        alerts.append(li);
      };
      try{
        plan=isClip?Midi2.prepare(p):Midi.expressionPlan(p,{mode,zone:$('xpZone').value,force:isMPE&&!summary.taggedCount,velocity14});
        if(!isClip)plan.channels=Midi.fileAssign(plan.project.tracks);
        if(!isClip&&!plan.project.tracks.some(t=>t.events.length||t.notes.some(n=>!n.muted&&n.velocity>0)))throw Error(tr('没有可写入标准 MIDI 的音符或事件。','No notes or events can be written to SMF.'));
        if(isClip){
          $('xpGroup').setAttribute('aria-label',tr('通道组','Group'));
          const groups=[...new Set([...plan.routes.values()].map(x=>x>>>4))].sort((a,b)=>a-b);
          for(const g of groups)$('xpGroup').add(new Option(tr('组 ','Group ')+(g+1),String(g)));
          $('xpGroup').hidden=groups.length<=1;
          $('xpSummary').textContent='Clip File · '+plan.ppq+' PPQ';
        }else{
          const ports=SmfPorts.group(plan.project.tracks);
          if(ports.size>1&&+type.value===0&&p.midiFile?.format!==0)
            throw Error(tr('多端口工程请保留格式 1。','Keep type 1 for multiple ports.'));
          for(const [key,tracks] of ports)$('xpGroup').add(new Option(SmfPorts.label(tracks[0]),String(key)));
          $('xpGroup').hidden=ports.size<=1;
          $('xpGroup').setAttribute('aria-label',tr('文件端口','File port'));
          const risk=Midi.overlaps(plan,+type.value);
          const canSplit=risk?.canIsolate&&!plan.preserved;
          if(canSplit&&spare.checked)plan=Midi.isolate(plan,risk);
          const names=+type.value===0&&Midi.nameConflicts(plan).length;
          if(risk||names){
            const fixed=canSplit&&spare.checked;
            safety.hidden=false;
            $('xpSeparate').hidden=!!risk?.internal||+type.value!==0;
            $('xpSpareOption').hidden=!canSplit;
            $('xpLoss').textContent=risk&&!fixed?tr('保留通道，接受配对变化','Keep channels and accept changed releases'):
              tr('接受合并轨名','Accept merged names');
            accept.parentElement.hidden=fixed&&!names;
            const issues=[];
            if(risk)issues.push(fixed?
              risk.routes.map(r=>'CH '+(r.from+1)+' → '+(r.to+1)).join(' · ')+tr('，仅调整导出的副本。',' · Changed for export only.'):
              risk.count+tr(' 个同音的时长、抬键力度或踏板衔接会改变。',' overlapping notes would change release or pedalling.'));
            if(names)issues.push(tr('同通道声部的单独轨名会合并。','Part names sharing a channel will be merged.'));
            $('xpIssue').textContent=issues.join(' ');
            blocked=(!fixed||names)&&!accept.checked;
            if(hidden)Motion.reveal?.(safety);
          }
          $('xpSummary').textContent=plan.preserved?tr('沿用原 MPE 分区','Original MPE zones'):plan.count?plan.count+' '+tr('个独立声部','independent voices'):'SMF · '+p.ppq+' PPQ';
        }
        for(const warning of plan.warnings)warn(warning);
        if(isClip&&p.midi2?.extra?.length)warn(tr('含原始 UMP 消息。仅在可信接收端打开。','Includes preserved UMP packets. Use a trusted receiver.'));
        if(!isClip&&plan.managers?.size&&plan.project.tracks.some(t=>t.channel===9&&!t.patch.startsWith('128:')))warn(tr(
          '第 10 通道属于 MPE 分区。普通 GM 播放器可能将其当作鼓组。','Channel 10 is inside the zone and may play as drums on a GM device.'));
      }catch(error){
        plan=null;$('xpSummary').textContent=tr('暂时无法转换','Cannot convert');
        warn(error.message,true);
      }
      $('xpSave').disabled=!plan||blocked;chart();
    }
    tabBar('xpformat',mode,id=>{if(id!==mode){mode=id;update();Motion.reveal?.($('xpReview'));}});
    $('xpSeparate').onclick=()=>{type.value='1';type.focus();update();};
    spare.onchange=accept.onchange=velocity.onchange=e=>update(e.target);
    $('xpGroup').onchange=chart;type.onchange=$('xpZone').onchange=()=>update();$('xpCancel').onclick=()=>dialog.close();
    root.onsubmit=e=>{
      e.preventDefault();if(!plan||$('xpSave').disabled)return;
      try{
        if(mode==='clip')downloadClip(plan,p.title);
        else download(true,+$('xpType').value,plan.project);
        dialog.close();
      }catch(err){alerts.textContent=err.message;}
    };
    update();
  }
  const controllerTitle=()=>tr('MIDI 2.0 控制器…','MIDI 2.0 controls…');
  const controlEntry=()=>[controllerTitle(),()=>controllers(),'32 bit'];
  function controllers(t=s.current){
    if(checkRecording())return;
    const names=[['cc','CC'],['bend',tr('弯音','Pitch bend')],['pressure',tr('通道压力','Channel pressure')],
      ['poly',tr('复音压力','Poly pressure')],['2','RPN'],['3','NRPN'],['4',tr('相对 RPN','Relative RPN')],['5',tr('相对 NRPN','Relative NRPN')]];
    const accessible=e=>e.type!=='program' && !(e.type==='cc'&&[0,32,6,38,98,99,100,101].includes(e.number));
    const handles=t.events.filter(accessible).concat(t.umpControls||[]).sort(MidiEvents.compare);
    const tracks=Array.from({length:16},(_,i)=>[i,'CH '+(i+1)]);
    const groups=tracks.map(([i])=>[i,tr('组 ','Group ')+(i+1)]);
    modal(controllerTitle().replace('…',''),
      '<form id="xpControl" class="xpPanel" translate="no"><div class="xpLine xpIdentity"><strong><i></i>'+esc(displayTrackName(t))+'</strong>'+
      select('xpBankGroup',tr('通道组','Group'),groups,t.midiGroup||0)+
      select('xpChannel',tr('通道','Channel'),[['',tr('自动','Auto')],...tracks],t.channel??'')+
      '</div><div class="xpLine xpPicker">'+button('xpPrevious','right',tr('上一个','Previous'))+
      select('xpEvent',tr('控制器事件','Controller event'),[],null)+button('xpNext','right',tr('下一个','Next'))+
      button('xpNew','plus',tr('新事件','New event'))+button('xpRemove','bin',tr('删除事件','Delete event'))+'</div>'+
      '<div class="xpFields" id="xpParameter"><label>'+tr('类型','Type')+select('xpKind',tr('类型','Type'),names,'cc')+'</label>'+
      number('xpBeat',tr('拍','Beat'),0,1e7,0,'any')+number('xpBank','Bank',0,127)+number('xpIndex',tr('编号','Index'),11,127)+
      number('xpWord',tr('数值 · 32 位','Value · 32-bit'),0,X.MAX)+'<output id="xpHex"></output></div>'+
      '<p id="xpDescription"></p><div class="buttons">'+closeButton()+
      '<button id="xpSet" class="primary">'+tr('应用','Apply')+'</button></div></form>',true);
    dialog.classList.add('xpDialog');
    const root=$('xpControl'),pick=$('xpEvent'),field=$('xpWord'),k=$('xpKind');
    root.style.setProperty('--xp',t.color);
    if(t.mpe){$('xpBankGroup').disabled=true;$('xpChannel').disabled=true;}
    const type=e=>e.type??String(e.status);
    const tag=e=>names.find(([id])=>id===type(e))[1]+(e.status?' '+e.bank+'/'+e.index:e.number!=null?' '+e.number:'');
    let position=-1,modified=false;
    const originalGroup=t.midiGroup||0;
    function hint(){
      const parameter=!!(+k.value),relative=+k.value>=4;
      $('xpBank').disabled=!parameter;
      $('xpIndex').disabled=!parameter&&!['cc','poly'].includes(k.value);
      const word=+field.value;
      $('xpHex').textContent=Number.isInteger(word)&&word>=0&&word<=X.MAX?
        '0x'+word.toString(16).padStart(8,'0').toUpperCase()+(relative?' · '+(word|0):''):'—';
      const reserved=k.value==='cc'&&[0,32,6,38,98,99,100,101].includes(+$('xpIndex').value);
      const group=+$('xpBankGroup').value,ch=$('xpChannel').value;
      const collision=ch!==''&&s.p.tracks.some(other=>other!==t&&(other.midiPort||0)===(t.midiPort||0)&&(other.midiGroup||0)===group&&other.channel===+ch);
      $('xpDescription').textContent=reserved?tr('请用 Bank / Program 或 RPN / NRPN 写入此编号。','Use Bank/Program or RPN/NRPN for this index.'):
        relative?tr('相对参数按 32 位补码保存。仅导出至 MIDI 2.0。','Relative values use 32-bit two’s complement. MIDI 2.0 export only.'):
        collision?tr('同组同通道的音轨将共用控制器。','Tracks on this group and channel share controls.'):
        tr('本地通道控制按 7 或 14 位播放。MIDI 2.0 保留完整数值。','Local channel controls play at 7 or 14 bits. MIDI 2.0 keeps the full value.');
      $('xpSet').disabled=reserved;
    }
    function show(i){
      position=i;
      const e=handles[i];
      pick.replaceChildren();
      // A short moving window keeps long controller recordings responsive.
      const lo=Math.max(0,i-60),hi=Math.min(handles.length,Math.max(120,i+61));
      pick.add(new Option(tr('新事件','New event'),'-1'));
      for(let j=lo;j<hi;j++){
        const item=handles[j];
        pick.add(new Option((j+1)+' / '+handles.length+' · '+formatted(item.beat)+' · '+tag(item),String(j)));
      }
      pick.value=String(i);k.value=e?type(e):'cc';
      $('xpPrevious').disabled=i<=0;$('xpNext').disabled=i>=handles.length-1;$('xpRemove').disabled=!e;
      $('xpBeat').value=e?.beat??s.beat;$('xpBank').value=e?.bank??0;$('xpIndex').value=e?.index??e?.number??11;
      field.value=e?e.status?e.value:X.control(e):X.MAX;
      modified=false;hint();
    }
    function applyRoute(){
      const group=+$('xpBankGroup').value;
      if(group!==originalGroup||t.midiGroup!=null)t.midiGroup=group;
      t.channel=$('xpChannel').value===''?null:+$('xpChannel').value;
    }
    function drop(e){
      if(!e)return;
      if(e.status)t.umpControls=t.umpControls.filter(x=>x!==e);
      else t.events=t.events.filter(x=>x!==e);
    }
    function commit(){
      if(!t.umpControls?.length)delete t.umpControls;
      s.commit();dialog.close();
    }
    $('xpRemove').onclick=()=>{if(position>=0){drop(handles[position]);commit();}};
    $('xpCancel').onclick=()=>dialog.close();
    const jump=i=>{show(i);Motion.reveal?.($('xpParameter'));};
    $('xpNew').onclick=()=>jump(-1);$('xpPrevious').onclick=()=>jump(position-1);$('xpNext').onclick=()=>jump(position+1);
    pick.onchange=()=>jump(+pick.value);
    root.oninput=e=>{
      if(e.target.closest('#xpParameter'))modified=true;
      hint();
    };
    root.onchange=e=>{
      if(e.target.closest('#xpParameter'))modified=true;
      hint();
    };
    root.onsubmit=e=>{
      e.preventDefault();if(s.recording||!s.p.tracks.includes(t))return;
      const moved=originalGroup!==+$('xpBankGroup').value||String(t.channel??'')!==$('xpChannel').value;
      applyRoute();
      if(modified||position<0&&!moved){
        const current=handles[position],beat=+$('xpBeat').value,index=+$('xpIndex').value,raw=+field.value;
        const order=current?.midiOrder?{midiOrder:current.midiOrder}:{};
        drop(current);
        if(+k.value){
          (t.umpControls??=[]).push({beat,status:+k.value,bank:+$('xpBank').value,index,value:raw,...order});
          t.umpControls.sort(MidiEvents.compare);
        }else{
          t.events.push({beat,type:k.value,value:k.value==='bend'?(raw>>>18)-8192:raw>>>25,
            ...(['cc','poly'].includes(k.value)?{number:index}:{}),midi2:raw,...order});
          t.events.sort(MidiEvents.compare);
        }
      }
      commit();
    };
    show(handles.length?Math.max(0,MidiEvents.upper(handles,s.beat)-1):-1);
  }
  return {entry,open,exportTitle,exportFile,controlEntry,controllers};
})();
