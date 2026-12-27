'use strict';

// Detached previews use the same timing and note transformations as Apply.
// Keep template storage separate from the score and the local project vault.
const FeelUI=(()=>{
  const tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const storageKey='keymidi.sf2.grooves.v1';
  const saved=new Map();
  try{
    const records=JSON.parse(localStorage.getItem(storageKey)||'[]');
    if(Array.isArray(records))for(const row of records){
      try{const g=Feel.parse(row);saved.set(g.name,g);}catch{}
    }
  }catch{}
  function store(){
    try{
      const value=JSON.stringify([...saved.values()]);
      localStorage.setItem(storageKey,value);
      return localStorage.getItem(storageKey)===value;
    }catch{return false;}
  }
  const eventLabel=()=>tr('乐句速度…','Phrase tempo…');
  const grooveEntry=()=>[tr('律动模板…','Groove templates…'),groove];
  const phraseEntry=()=>[eventLabel(),()=>phrase()];
  const practiceEntry=()=>[tr('练习倍速…','Practice speed…'),()=>phrase('practice')];
  function rateBadge(){
    const button=$('click');
    if(s.practiceRate!==1 && !s.recording && s.externalClock?.mode!=='follow'){
      button.dataset.practice=formatted(s.practiceRate)+'×';
      button.title=tr('练习倍速 ','Practice speed ')+button.dataset.practice+tr(' · 右键调节',' · Right-click to adjust');
    }else{
      delete button.dataset.practice;button.title=I18n.t('节拍器 · 悬停或右键调音量');
    }
    button.setAttribute('aria-label',button.title);
  }
  const msg=error=>({
    empty:tr('参考中没有可用的起音。','No active notes in this reference.'),
    grid:tr('请选择较短的循环或较疏的网格。','Choose a shorter cycle or a coarser grid.'),
    position:tr('处理后超出工程范围。','The result would exceed the project limit.'),
    template:tr('无法读取律动模板。','Could not read this groove template.'),
    tempo:tr('速度会超出 MIDI 范围，请缩小变化量。','This change would exceed MIDI tempo limits. Reduce the amount.'),
    range:tr('结束位置至少要比起点晚一个 tick。','Choose a range of at least one tick.'),
    bars:tr('请缩小选区以调整小节边界。','Select a shorter phrase to adjust its bar lines.'),
    order:tr('相邻小节边界不能交叉。','Adjacent bar lines cannot cross.'),
    taps:tr('敲击两次开始记录速度。','Tap twice to start capturing tempo.'),
    pause:tr('请输入有效的停顿时长。','Enter a valid hold duration.')
  })[error?.message]||tr('无法读取此文件，请检查 MIDI 或模板。','Could not read the MIDI file or template.');
  const button=(id,glyph,text,caption='')=>'<button type="button" id="'+id+'" title="'+esc(text)+'" aria-label="'+esc(text)+'">'+
    (glyph?icon(glyph):'')+(caption?'<span>'+esc(caption)+'</span>':'')+'</button>';
  const select=(id,text)=>'<select id="'+id+'" aria-label="'+esc(text)+'"></select>';
  const options=(id,items,value)=>{
    const el=$(id);el.replaceChildren();
    for(const [key,text] of items)el.add(new Option(text,key));
    if(value!=null)el.value=String(value);
  };
  const field=(id,title,min,max,value,step='any')=>'<label>'+title+
    '<input type="number" id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'" step="'+step+'" required></label>';
  const slider=(id,title,value=100,min=0,max=100,step=1)=>'<label><span>'+title+'</span><input id="'+id+
    '" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"><output for="'+id+'"></output></label>';
  function bindSlider(id,onChange,suffix='%'){
    const el=$(id);
    const change=()=>{
      const text=el.value+suffix;
      el.nextElementSibling.textContent=text;
      el.setAttribute('aria-valuetext',text);
      el.style.setProperty('--feel-fill',100*(el.value-el.min)/(el.max-el.min)+'%');
    };
    el.oninput=()=>{change();onChange();};change();
  }
  function modalFrame(title,body,tip){
    modal(title,'<div id="feel" translate="no">'+body+
      '<div id="feelHint" role="status"></div><div class="row" id="feelFooter">'+
      button('feelBefore','play',tr('试听原版','Audition original'),tr('原版','Original'))+
      button('feelAfter','play',tr('试听处理后','Audition preview'),tr('试听','Preview'))+
      '<span class="spacer"></span>'+button('feelCancel',null,tr('取消','Cancel'),tr('取消','Cancel'))+
      button('feelApply','check',tr('应用','Apply'),tr('应用','Apply'))+'</div></div>',true);
    dialog.classList.add('feelEditor');$('feelApply').className='primary';
    const root=$('feel'),canvas=$('feelCanvas'),head=$('feelHead');
    root.style.setProperty('--feel-track',s.current.color);
    canvas.setAttribute('aria-label',tip);
    let stop,activeButton,pending=0,draw;
    const observer=new ResizeObserver(()=>draw?.());observer.observe(canvas);
    const info=(text,warn=false)=>{
      $('feelHint').textContent=text;$('feelHint').classList.toggle('warn',warn);
    };
    function plot(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w || !h)return;
      const d=Math.min(2,devicePixelRatio||1);
      if(canvas.width!==Math.round(w*d))canvas.width=Math.round(w*d);
      if(canvas.height!==Math.round(h*d))canvas.height=Math.round(h*d);
      const c=canvas.getContext('2d');
      c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
      c.textBaseline='middle';c.font='11px monospace';c.textAlign='left';c.lineWidth=1;c.globalAlpha=1;
      return {c,w,h};
    }
    function listen(id,getData){
      $(id).onclick=()=>{
        const previous=activeButton;
        stop?.();
        if(previous===id)return;
        const data=getData();
        if(!data)return;
        const {rows,start,end,map,x,curves}=data;
        if(!rows.some(({n})=>!n.muted && n.velocity>0 && n.startTime<end && n.endTime>start))
          return info(tr('这段没有可试听的音符。','There are no audible notes in this range.'),true);
        const el=$(id),html=el.innerHTML;
        activeButton=id;active(el,true);el.innerHTML=icon('stop')+'<span>'+tr('停止','Stop')+'</span>';
        head.hidden=false;
        stop=auditionRows(rows,start,end,false,b=>{head.style.transform='translateX('+x(b)+'px)';},()=>{
          stop=null;activeButton=null;head.hidden=true;active(el,false);el.innerHTML=html;
        },curves||s.automation.lanes,60,map,true);
      };
    }
    const schedule=fn=>{stop?.();cancelAnimationFrame(pending);pending=requestAnimationFrame(()=>{pending=0;fn();});};
    const flush=()=>{cancelAnimationFrame(pending);pending=0;stop?.();};
    $('feelCancel').onclick=()=>dialog.close();
    const key=e=>{
      if(e.code==='Escape' && stop){e.preventDefault();stop();return;}
      if(e.target.closest('input,select,button') || e.repeat || e.isComposing)return;
      if(e.code==='Enter'){e.preventDefault();$('feelAfter').click();}
    };
    dialog.addEventListener('keydown',key);
    disposeModal(root,()=>{flush();observer.disconnect();dialog.removeEventListener('keydown',key);});
    return {root,canvas,info,plot,listen,schedule,flush,observe:fn=>{draw=fn;}};
  }
  function plotBody(){
    return '<div id="feelPlot"><canvas id="feelCanvas" tabindex="0"></canvas><i id="feelHead" hidden></i></div>'+
      '<div id="feelLegend" class="row"><small>'+tr('原版','Original')+'</small><small>'+tr('预览','Preview')+
      '</small><span class="spacer"></span><output id="feelCount"></output></div>';
  }
  const rowsOf=t=>t.notes.map(n=>({n,t}));
  const startOf=rows=>rows.reduce((a,{n})=>Math.min(a,n.startTime),Infinity);
  const originOf=(rows,map,division)=>rows.length?map.locate(startOf(rows)+.5/division).start:0;
  const labelTrack=(t,i)=>String(i+1).padStart(2,'0')+' · '+displayTrackName(t);
  const names={35:['大鼓','Acoustic kick'],36:['底鼓','Kick'],37:['边击','Side stick'],38:['军鼓','Snare'],39:['拍手','Clap'],
    40:['电军鼓','Electric snare'],42:['闭镲','Closed hat'],44:['踏镲','Pedal hat'],46:['开镲','Open hat'],49:['强音镲','Crash'],51:['叮叮镲','Ride']};
  function drumName(id){
    if(id==='all')return tr('全部鼓件','All drums');
    if(id==='notes')return tr('旋律音符','Melody');
    const n=+id.slice(1),name=names[n];
    return n+' · '+(name?tr(...name):Project.noteName(n));
  }
  function groove(){
    if(s.recording || roll.down)return;
    const selected=[...s.selected].map(n=>({n,t:s.owners.get(n)})).filter(r=>r.t);
    const full=rowsOf(s.current),ab=s.p.range,whole=ab?full.filter(({n})=>n.startTime>=ab.start && n.startTime<ab.end):[];
    const targets=new Map();
    if(selected.length)targets.set('selection',selected);
    if(whole.length)targets.set('range',whole);
    targets.set('track',full);
    const ui=modalFrame(tr('律动模板','Groove templates'),
      '<div class="row feelTop">'+select('feelSource',tr('参考或模板','Reference or template'))+
      button('feelImport','open',tr('从本机 MIDI 或模板提取','Load a local MIDI file or template'),tr('导入','Import'))+
      '<input hidden id="feelFile" type="file" accept=".mid,.midi,.json">'+
      button('feelShelf','save',tr('保存或管理模板','Save or manage templates'))+'</div>'+
      '<div class="row" id="feelSaveRow" hidden><input id="feelName" type="text" maxlength="64" aria-label="'+tr('模板名称','Template name')+'">'+
      button('feelSave',null,tr('保存到本机','Save locally'),tr('保存','Save'))+
      button('feelDownload','archive',tr('导出 JSON 模板','Export JSON template'))+
      button('feelDelete','bin',tr('移除所选模板','Remove selected template'))+'</div>'+
      '<div class="row feelLine" id="feelGrid">'+select('feelDivision',tr('参考网格','Source grid'))+
      select('feelCycle',tr('循环小节数','Cycle length'))+'<span id="feelStats"></span></div>'+plotBody()+
      '<div class="row feelLine" id="feelTargetLine"><b>'+tr('应用到','Apply to')+'</b>'+select('feelTarget',tr('目标','Target'))+
      select('feelPart',tr('鼓件','Drum voice'))+'<label id="feelDrumMode"><input type="checkbox" id="feelSeparate" checked>'+
      tr('按鼓件','Match drums')+'</label></div>'+
      '<div class="feelSliders" id="feelMix">'+slider('feelAmount',tr('整体','Amount'))+
      slider('feelTiming',tr('时差','Timing'))+slider('feelVelocity',tr('力度','Velocity'))+
      slider('feelLength',tr('音长','Length'))+slider('feelSwing','Swing')+'</div>',
      tr('参考节奏的偏移与强弱，下方对照原音和处理后的音长。','Reference timing and accents above. Original and preview note lengths below.'));
    const namesTarget={selection:tr('卷帘选区','Selection'),range:tr('当前轨 A–B','Track A–B'),track:tr('当前音轨','Current track')};
    options('feelTarget',[...targets].map(([id,r])=>[id,namesTarget[id]+' · '+r.length]));
    options('feelDivision',Feel.divisions.map(n=>[n,tr('网格 1/','Grid 1/')+4*n]),s.division>1 && Feel.divisions.includes(s.division)?s.division:4);
    options('feelCycle',[1,2,4,8].map(i=>[i,i+tr(' 小节',i===1?' bar':' bars')]),1);
    const input=$('feelSource'),file=$('feelFile'),name=$('feelName'),source=new Map();
    let imported,template,target,result,view,settings,request=0;
    function list(preferred){
      source.clear();input.replaceChildren();
      const add=(id,label,item)=>{source.set(id,item);input.add(new Option(label,id));};
      for(const [key,model] of saved)add('saved:'+key,'★ '+key,{model});
      if(imported?.template)add('file','JSON · '+imported.template.name,{model:imported.template});
      if(imported?.p){
        const {p}=imported,map=Project.clock(p);
        const populated=p.tracks.filter(t=>t.notes.length);
        if(populated.length>1)add('file','MIDI · '+p.title,{rows:populated.flatMap(rowsOf),map,name:p.title});
        for(const [i,t] of p.tracks.entries())if(t.notes.length){
          const title=t.name||displayTone(t.patch,t);
          add('file:'+i,'MIDI · '+(i+1)+' · '+title,{rows:rowsOf(t),map,name:title});
        }
      }
      if(selected.length)add('selection',tr('从卷帘选区提取','Extract from selection'),{rows:selected,map:s.timing,name:s.p.title});
      for(const [i,t] of s.p.tracks.entries())if(t.notes.length)
        add('track:'+i,labelTrack(t,i),{rows:rowsOf(t),map:s.timing,name:displayTrackName(t)});
      if(source.has(preferred))input.value=preferred;
      refreshSource();
    }
    function refreshTarget(){
      target=targets.get($('feelTarget').value);
      const parts=[...new Set(target.map(({t,n})=>Feel.part(t,n)))];
      const hasDrums=parts.some(k=>k!=='notes');
      $('feelPart').hidden=$('feelDrumMode').hidden=!hasDrums;
      options('feelPart',['all',...parts].map(k=>[k,drumName(k)]));
    }
    function refreshSource(){
      const reference=source.get(input.value);
      name.value=(reference?.model?.name||reference?.name||'Groove').slice(0,64);
      $('feelDelete').disabled=!input.value.startsWith('saved:');
      $('feelDivision').hidden=$('feelCycle').hidden=!!reference?.model;
      extract();Motion.reveal?.($('feelGrid'));
    }
    function extract(){
      const reference=source.get(input.value);
      try{
        ui.flush();
        if(!reference)throw Error('empty');
        if(reference.model)template=reference.model;
        else{
          const division=+$('feelDivision').value,origin=originOf(reference.rows,reference.map,division);
          const cycle=Math.max(1,Math.round(reference.map.meter(origin).bar*division*(+$('feelCycle').value)));
          template=Feel.extract(reference.rows,{division,cycle,origin,name:name.value});
        }
        $('feelSave').disabled=$('feelDownload').disabled=false;
        compute();
      }catch(error){
        template=null;result=null;
        $('feelStats').textContent=$('feelCount').textContent='';
        $('feelSave').disabled=$('feelDownload').disabled=$('feelBefore').disabled=$('feelAfter').disabled=$('feelApply').disabled=true;
        ui.info(reference?msg(error):tr('请选择参考音轨，或从本机 MIDI 提取。','Choose a reference track or load a MIDI file.'),true);draw();
      }
    }
    function compute(){
      ui.flush();if(!template)return;
      try{
        const {division,cycle}=template;
        const only=$('feelPart').value||'all';
        settings={only,separate:$('feelSeparate').checked,origin:originOf(target,s.timing,division)};
        for(const key of ['Amount','Timing','Velocity','Length','Swing'])settings[key.toLowerCase()]=+$('feel'+key).value;
        result=Feel.apply(target,template,settings,s.p.ppq);
        const part=template.parts.find(p=>p.key===only)||template.parts[0];
        $('feelStats').textContent='1/'+4*division+' · '+cycle+tr(' 步',' steps')+' · Swing '+formatted(50+part.swing*50)+'%';
        $('feelCount').textContent=result.changed+' / '+target.length+tr(' 音变化',' changed');
        $('feelBefore').disabled=$('feelAfter').disabled=!target.length;
        $('feelApply').disabled=!result.changed;
        ui.info(!target.length?tr('可先保存模板，再选择目标音符。','Save the template, then choose target notes.'):
          !result.matched?tr('没有匹配的节奏位置或鼓件，请调整参考网格。','No matching steps or drum voices. Adjust the reference grid.'):
          !result.changed?tr('当前参考与目标相同，可保存模板或更换参考。','No changes. Save this template or choose a different reference.'):
          tr('按循环匹配起音。时差控制细小偏移，Swing 单独控制反拍。','Attacks match by cycle. Timing blends small deviations, Swing controls offbeats.'));
        draw();
      }catch(error){result=null;ui.info(msg(error),true);$('feelApply').disabled=$('feelAfter').disabled=true;draw();}
    }
    function draw(){
      const plot=ui.plot();if(!plot || !template || !result)return;
      const {c,w,h}=plot,ink=s.current.color;
      const reference=template.parts.find(p=>p.key===settings.only)||template.parts[0],scale=(w-32)/template.cycle;
      c.fillStyle='#ffffff0a';c.fillRect(0,0,w,52);
      for(let i=0;i<template.cycle;i+=Math.max(1,Math.ceil(5/scale))){
        const x=16+i*scale;
        c.fillStyle=i%template.division===0?'#ffffff30':'#ffffff0f';c.fillRect(x,5,1,40);
      }
      for(const step of reference.steps){
        const x=16+step.slot*scale,to=x+(step.offset+reference.swing*(step.slot%2))*scale;
        c.fillStyle='#9397aa';c.fillRect(x,40,to-x,1);
        c.fillStyle='#b7aaff';c.fillRect(to-1.5,43-step.velocity*32/127,3,step.velocity*32/127);
      }
      if(!target.length)return;
      const a=Creative.span(target),b=Creative.span(result.rows),start=Math.min(a.start,b.start),end=Math.max(a.end,b.end);
      const unit=(w-32)/Math.max(1/s.p.ppq,end-start);
      view={start,end,x:beat=>16+(beat-start)*unit};
      const pitches=[...new Set(target.map(({n})=>n.midiNote))].sort((a,b)=>b-a);
      const row=Math.min(18,(h-84)/pitches.length),top=57+(h-83-row*pitches.length)/2;
      for(let i=Math.ceil(start);i<end;i+=Math.max(1,Math.ceil(14/unit))){
        c.fillStyle='#ffffff0e';c.fillRect(view.x(i),52,1,h-52);
      }
      const indices=new Map(pitches.map((p,i)=>[p,i]));
      for(const [data,before] of [[target,true],[result.rows,false]]){
        for(const {n,t} of data){
          const x=view.x(n.startTime),y=top+indices.get(n.midiNote)*row,len=Math.max(1,(MidiEvents.keyUp(n)-n.startTime)*unit-.75);
          c.fillStyle=before?'#afb4c8':t.color||ink;c.globalAlpha=before?.37:n.muted?.1:.3+n.velocity/190;
          c.fillRect(x,y+(before?0:row*.25),len,Math.max(1,row*.62));
          c.fillRect(x,h-4,2,-18*n.velocity/127);
        }
      }
      c.globalAlpha=1;
    }
    $('feelImport').onclick=()=>file.click();
    file.onchange=async()=>{
      const chosen=file.files[0];file.value='';if(!chosen)return;
      const seq=++request;ui.flush();DocumentIO.cancel();
      try{
        const data=/\.json$/i.test(chosen.name)?{template:Feel.parse(JSON.parse(await chosen.text()))}:
          await DocumentIO.read(chosen,({project})=>({p:project}));
        if(!data)return;
        if(!ui.root.isConnected || seq!==request || !dialog.open)return;
        imported=data;
        const first=data.p?.tracks.findIndex(t=>t.notes.length);
        list(data.template || data.p.tracks.filter(t=>t.notes.length).length>1?'file':'file:'+first);
      }catch(error){
        if(ui.root.isConnected && seq===request)ui.info(msg(error),true);
      }
    };
    $('feelShelf').onclick=()=>{
      const row=$('feelSaveRow');row.hidden=!row.hidden;
      active($('feelShelf'),!row.hidden);
      if(!row.hidden){Motion.reveal?.(row);name.focus();name.select();}
    };
    const model=()=>({...template,name:name.value.trim()||template.name||'Groove'});
    $('feelSave').onclick=()=>{
      if(!template)return;
      const item=model();saved.set(item.name,item);const ok=store();
      list('saved:'+item.name);
      ui.info(ok?tr('模板已保存在本机。','Template saved locally.'):
        tr('本机存储不可用。模板仅本次有效，可导出 JSON。','Storage is unavailable. Export JSON to keep this template.'),!ok);
    };
    $('feelDelete').onclick=()=>{
      if(!template || !input.value.startsWith('saved:'))return;
      const item=template;saved.delete(item.name);
      const ok=store();imported={template:item};list('file');
      ui.info(ok?tr('已从本机列表移除，点保存可以恢复。','Removed locally. Click Save to restore.'):
        tr('本次已移除，本机存储未更新。','Removed for this session. Local storage was not updated.'),!ok);
    };
    $('feelDownload').onclick=()=>{
      if(!template)return;
      const item=model(),a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(item,null,2)],{type:'application/json'}));
      a.download=item.name.replace(/[\\/:*?"<>|]/g,'_')+'.groove.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    };
    input.onchange=refreshSource;
    $('feelTarget').onchange=()=>{refreshTarget();compute();Motion.reveal?.($('feelTargetLine'));};
    $('feelDivision').onchange=$('feelCycle').onchange=extract;
    $('feelSeparate').onchange=$('feelPart').onchange=compute;
    for(const key of ['Amount','Timing','Velocity','Length','Swing'])bindSlider('feel'+key,()=>ui.schedule(compute));
    ui.listen('feelBefore',()=>target.length && view?{...view,rows:target,map:s.clock}:null);
    ui.listen('feelAfter',()=>{
      compute();if(!target.length || !result || !view)return;
      // Recompile a detached copy for preview. Pedal tails and optionally
      // linked expression must match the subsequent Session.refresh.
      const changed=new Map(target.map((r,i)=>[r.n,result.rows[i].n]));
      const tracks=new Map(s.p.tracks.map(t=>[t,{...t,notes:t.notes.map(n=>({...(changed.get(n)||n)})),events:t.events.map(e=>({...e}))}]));
      const p={...s.p,tracks:[...tracks.values()]},moved=[],rows=[];
      for(const [t,copy] of tracks){
        for(let i=0;i<t.notes.length;i++)if(changed.has(t.notes[i])){
          moved.push([copy.notes[i],t.notes[i],copy]);rows.push({t,n:copy.notes[i]});
        }
      }
      if(s.linkExpression && typeof CurveTools!=='undefined')CurveTools.follow({p,automation:MidiEvents.compile(p,false)},moved);
      const lanes=MidiEvents.compile(p).lanes;
      const curves=new Map([...tracks].map(([track,copy])=>[track,lanes.get(copy)]));
      return {...view,rows,map:s.clock,curves};
    });
    $('feelApply').onclick=()=>{
      compute();
      if(!result?.changed || $('feelApply').disabled || s.recording)return;
      ui.flush();dialog.close();Feel.commit(s,target,result.rows);roll.focusTrack(s.current);
      toast(tr('律动已应用，可撤销。','Groove applied. Undo to restore.'));
    };
    ui.observe(draw);refreshTarget();
    list(saved.size?'saved:'+Array.from(saved.keys()).at(-1):selected.length?'selection':'track:'+s.active);
  }

  function phrase(mode='scale'){
    if(s.recording || roll.down)return;
    const P=PhraseTempo,p=s.p,clock=s.timing;
    const selection=Edits.bounds(s.selected),base=clock.locate(s.beat).start;
    const reference=selection||p.range||{start:base,end:Math.max(Math.min(s.length,base+clock.meter(base).bar*4),base+clock.meter(base).bar*2)};
    const modes=[['scale',tr('整体变速','Scale')],['bars',tr('小节边界','Bar lines')],['tap',tr('敲击','Tap')],
      ['ramp',tr('渐快渐慢','Ramp')],['pause',tr('停顿','Hold')],['practice',tr('练习倍速','Practice')]];
    const tip=tr('上方拖动框选区间。切换到小节边界可拖动下方的节线。','Drag in the upper strip to select. In Bar lines mode, drag boundaries in the lower chart.');
    const ui=modalFrame(tr('乐句速度','Phrase tempo'),
      '<div class="row" id="feelTabs" role="group" aria-label="'+tr('速度工具','Tempo tools')+'">'+
      modes.map(([key,title])=>'<button data-feel-mode="'+key+'">'+title+'</button>').join('')+'</div>'+
      '<div id="feelRange" class="row feelLine">'+field('feelStart',tr('起拍','Start'),0,1e7,reference.start)+
      field('feelEnd',tr('结束拍','End'),0,1e7,reference.end)+'<span class="spacer"></span>'+
      select('feelRegion',tr('范围','Range'))+'</div>'+plotBody()+
      '<div id="feelSettings">'+
      '<div data-feel-panel="scale" class="feelSliders">'+slider('feelScale',tr('速度','Speed'),90,25,200)+'</div>'+
      '<div data-feel-panel="bars" class="row feelLine" hidden>'+select('feelLine',tr('小节线','Bar line'))+
      field('feelSeconds',tr('秒','Seconds'),0,1e9,0)+button('feelResetBars','reset',tr('重置小节时间','Reset bar timing'))+'</div>'+
      '<div data-feel-panel="tap" class="row feelLine" hidden>'+button('feelTap','click',tr('敲击或按空格','Tap or press Space'),tr('敲击 · 空格','Tap · Space'))+
      select('feelTapUnit',tr('每次敲击的单位','Tap unit'))+'<output id="feelTapped"></output><span class="spacer"></span>'+
      button('feelClearTaps','reset',tr('重新敲击','Clear taps'))+'</div>'+
      '<div data-feel-panel="ramp" class="feelSliders" hidden>'+slider('feelRampFrom',tr('起速','Start'),100,25,200)+
      slider('feelRampTo',tr('尾速','End'),75,25,200)+'</div>'+
      '<div data-feel-panel="pause" class="feelSliders" hidden>'+slider('feelPause',tr('延长','Add'),450,50,5000,10)+'</div>'+
      '<div data-feel-panel="practice" class="feelSliders" hidden>'+slider('feelPractice',tr('倍速','Speed'),Math.round(s.practiceRate*100),25,200)+
      button('feelNormal','reset',tr('恢复原速','Original speed'),'1×')+'</div></div>',
      tip);
    const start=$('feelStart'),end=$('feelEnd'),line=$('feelLine'),secs=$('feelSeconds'),canvas=ui.canvas;
    const projectEnd=Math.min(1e7,Math.max(s.length,reference.end,p.tempos.at(-1)?.beat||0,clock.meter(0).bar));
    const regions={custom:null,selection,range:p.range,song:{start:0,end:projectEnd}};
    const regionNames={custom:tr('自选范围','Custom'),selection:tr('音符选区','Selected notes'),range:'A–B',song:tr('整曲','Whole song')};
    options('feelRegion',Object.keys(regions).filter(k=>k==='custom'||regions[k]).map(k=>[k,regionNames[k]]),
      selection?'selection':p.range?'range':'custom');
    options('feelTapUnit',[['beat',tr('每拍','Beat')],['quarter',tr('四分音符','Quarter')],['bar',tr('每小节','Bar')]]);
    let segment,marks=[],times=[],result,preview,chart,drag,picked=1;
    const controls=()=>({start:+start.value,end:+end.value});
    const val=id=>+$('feel'+id).value/100;
    function barInput(){
      const exists=marks.length>2;
      line.disabled=secs.disabled=!exists;
      if(!exists){secs.value=0;return;}
      picked=bound(picked,1,marks.length-2);line.value=picked;
      secs.value=+marks[picked].sec.toFixed(5);
      secs.min=marks[picked-1].sec+.00001;secs.max=marks[picked+1].sec-.00001;
    }
    function reset(){
      marks=[];times=[];picked=1;
      if(mode==='bars'){
        const {start:a,end:b}=controls();
        try{marks=P.anchors(p,a,b);}catch{}
        options('feelLine',marks.slice(1,-1).map((m,i)=>[i+1,tr('第 ','Bar ')+clock.locate(m.beat).bar+tr(' 小节','')]));
        barInput();
      }
      compute();
    }
    function compute(){
      ui.flush();result=null;preview=null;
      const practice=mode==='practice';
      try{
        if(!practice && (!start.value || !end.value))throw Error('range');
        segment=practice?{start:0,end:projectEnd}:P.range(p,+start.value,+end.value);
        const {start:a,end:b}=segment;
        let message;
        if(mode==='scale'){
          result=P.scale(p,a,b,val('Scale'));
          message=tr('拖动上方概览框选乐句。每个速度点按相同比例改变，保留原有起伏。','Drag in the overview to select a phrase. Every tempo changes by the same ratio.');
        }else if(mode==='bars'){
          if(marks.length<2)throw Error('bars');
          result=P.warp(p,marks);
          message=marks.length<3?tr('请至少选到一条内部小节线。','Select a phrase that spans a bar line.'):
            tr('拖下图的小节线。两侧时长互补，整个乐句时长保持不变。','Drag a bar line below. Adjacent bars share time while the phrase keeps its total duration.');
        }else if(mode==='ramp'){
          result=P.ramp(p,a,b,val('RampFrom'),val('RampTo'));
          message=tr('按原速度的百分比平滑过渡，选区结束恢复原速。','Smoothly blend between two percentages of the original tempo. Resume the score tempo at the end.');
        }else if(mode==='pause'){
          result=P.pause(p,a,b,+$('feelPause').value/1000);
          message=tr('拉长选区尾部，保持按住的音，推迟后续起音。','Extend the end of the phrase. Held notes last longer and later attacks wait.');
        }else if(mode==='tap'){
          $('feelTapped').textContent=times.length+tr(' 次',' taps');
          if(times.length>1){
            result=P.taps(p,a,b,times,$('feelTapUnit').value);
            $('feelTapped').textContent=result.points.length+' · '+formatted(result.points.at(-1).bpm)+' BPM';
          }
          message=times.length<2?msg(Error('taps')):result.until>=b-1e-8?
            tr('已覆盖整个选区。','The tap sequence fills the selection.'):
            tr('每个间隔写入一个速度点，未敲到的部分不变。','Each tap interval writes one tempo. The rest of the phrase stays unchanged.');
        }else{
          message=tr('只改变本次回放。录音、工程和导出保留原速。','Playback only. Recording, saved projects and exports keep the score tempo.');
        }
        preview=practice?Session.scaledClock(clock,val('Practice')):result?Project.clock({...p,bpm:result.bpm,tempos:result.tempos}):clock;
        const duration=map=>map.seconds(b)-map.seconds(a);
        $('feelCount').textContent=duration(clock).toFixed(2)+' → '+duration(preview).toFixed(2)+' s';
        ui.info(message);
        $('feelBefore').disabled=$('feelAfter').disabled=!s.length;
        const locked=practice && s.externalClock?.mode==='follow';
        if(locked)ui.info(tr('当前跟随外部 MIDI 时钟。关闭跟随后可设置练习倍速。','Following the MIDI clock. Disable clock follow to set practice speed.'));
        $('feelApply').disabled=locked || !practice && (!result || mode==='bars' && marks.length<3);
        draw();
      }catch(error){
        preview=clock;result=null;ui.info(msg(error),true);
        $('feelApply').disabled=$('feelBefore').disabled=$('feelAfter').disabled=true;
        $('feelCount').textContent='';draw();
      }
    }
    function draw(){
      const plot=ui.plot();if(!plot || !segment || !preview)return;
      const {w,h,c}=plot,{start:a,end:b}=segment,margin=w<450?33:46,width=w-margin-16;
      const total=Math.max(projectEnd,b),overview=beat=>margin+beat/total*width;
      const projectMap=map=>{
        const from=map.seconds(a),span=map.seconds(b)-from;
        return beat=>margin+(map.seconds(beat)-from)*width/span;
      };
      const x=projectMap(preview),beforeX=projectMap(clock),ink=s.current.color;
      chart={x,beforeX,overview,width,margin,total,handles:[]};
      c.fillStyle='#ffffff08';c.fillRect(0,0,w,43);c.fillStyle='#9e9fad';c.fillText('A–B',8,22);
      const top=64,bottom=h-24;
      function knots(map){
        const list=[{beat:a,bpm:map.tempo(a).bpm}];
        for(let i=MidiEvents.upper(map.tempos,a);i<map.tempos.length && map.tempos[i].beat<b;i++)
          list.push(map.tempos[i]);
        return list;
      }
      let low=Infinity,high=0;
      const original=knots(clock),after=knots(preview);
      for(const list of [original,after])for(const point of list){low=Math.min(low,point.bpm);high=Math.max(high,point.bpm);}
      const pad=Math.max(6,(high-low)*.18);low=Math.max(0,Math.floor(low-pad));high=Math.ceil(high+pad);
      const y=bpm=>bottom-(bpm-low)/(high-low)*(bottom-top);
      let max=0;
      for(const pt of clock.tempos)max=Math.max(max,pt.bpm);
      c.beginPath();c.moveTo(margin,37);
      let last=clock.tempos[0].bpm;
      for(const p of clock.tempos){
        if(p.beat>total)break;
        c.lineTo(overview(p.beat),37-last/max*27);c.lineTo(overview(p.beat),37-p.bpm/max*27);last=p.bpm;
      }
      c.lineTo(overview(total),37-last/max*27);c.lineTo(overview(total),37);c.closePath();c.fillStyle='#8b90ad44';c.fill();
      c.fillStyle=ink+'26';c.fillRect(overview(a),3,Math.max(1,overview(b)-overview(a)),37);
      c.fillStyle=ink;for(const beat of [a,b])c.fillRect(overview(beat),3,2,37);
      c.fillStyle='#a1a5b4';c.fillText('BPM',6,51);
      for(const bpm of [low,Math.round((low+high)/2),high]){
        c.fillStyle='#ffffff12';c.fillRect(margin,y(bpm),width,1);
        c.fillStyle='#acaebe';c.fillText(String(bpm),6,y(bpm),margin-8);
      }
      c.fillStyle='#a1a5b4';c.fillText(formatted(a),margin,bottom+13);
      c.textAlign='right';c.fillText(formatted(b)+tr(' 拍',' beats'),w-13,bottom+13);c.textAlign='left';
      const trace=(pts,time,color,pen)=>{
        c.strokeStyle=color;c.lineWidth=pen;
        c.beginPath();let v=pts[0].bpm;c.moveTo(margin,y(v));
        for(const p of pts){c.lineTo(time(p.beat),y(v));c.lineTo(time(p.beat),y(p.bpm));v=p.bpm;}
        c.lineTo(time(b),y(v));c.stroke();
      };
      trace(original,beforeX,'#888da8',3.5);trace(after,x,ink,1.8);
      if(mode==='bars'){
        let prev=-Infinity;
        for(let i=1;i<marks.length-1;i++){
          const mark=marks[i],xx=margin+mark.sec/marks.at(-1).sec*width;
          const selected=i===picked;
          chart.handles.push({i,x:xx});c.fillStyle=selected?'#ece8ff':'#b6a7ff';
          c.fillRect(xx,49,selected?2:1,bottom-49);
          c.beginPath();c.arc(xx,55,selected?5:4,0,2*Math.PI);c.fill();
          if(xx-prev>38 && xx>margin+34 && xx<w-80){
            c.fillText(String(clock.locate(mark.beat).bar),xx+4,bottom+13);prev=xx;
          }
        }
      }else{
        const step=Math.max(1,Math.ceil(after.length/60));
        for(let i=0;i<after.length;i+=step){
          const p=after[i];c.fillStyle=ink;c.beginPath();c.arc(x(p.beat),y(p.bpm),2.6,0,2*Math.PI);c.fill();
        }
      }
    }
    function tab(next){
      mode=next;
      for(const b of $$('#feelTabs button'))active(b,b.dataset.feelMode===mode);
      for(const body of $$('#feelSettings [data-feel-panel]'))body.hidden=body.dataset.feelPanel!==mode;
      $('feelRange').hidden=mode==='practice';
      $('feelApply').innerHTML=icon('check')+'<span>'+(mode==='practice'?tr('设为练习倍速','Set speed'):tr('应用','Apply'))+'</span>';
      $('feelApply').setAttribute('aria-label',$('feelApply').textContent);
      reset();Motion.reveal?.($('feelSettings'));
    }
    for(const b of $$('#feelTabs button'))b.onclick=()=>{if(mode!==b.dataset.feelMode)tab(b.dataset.feelMode);};
    $('feelRegion').onchange=e=>{
      const region=regions[e.target.value];
      if(region){start.value=region.start;end.value=region.end;reset();}
    };
    start.oninput=end.oninput=()=>{$('feelRegion').value='custom';reset();};
    for(const id of ['Scale','RampFrom','RampTo','Pause','Practice'])bindSlider('feel'+id,()=>ui.schedule(compute),id==='Pause'?' ms':'%');
    line.onchange=()=>{picked=+line.value;barInput();draw();};
    secs.onchange=()=>{
      if(!marks[picked])return;
      if(!secs.checkValidity()){barInput();ui.info(msg(Error('order')),true);return;}
      marks[picked].sec=+secs.value;compute();
    };
    $('feelResetBars').onclick=reset;
    $('feelNormal').onclick=()=>{$('feelPractice').value=100;$('feelPractice').oninput();};
    $('feelTapUnit').onchange=$('feelClearTaps').onclick=reset;
    function tap(time){
      if(mode!=='tap' || result?.until>=segment?.end-1e-8)return;
      if(times.length && time-times.at(-1)<60)return;
      times.push(time);compute();
      if(Motion.enabled())$('feelTap').animate([{transform:'scale(.97)',opacity:.74},{transform:'scale(1)',opacity:1}],{duration:135});
    }
    $('feelTap').onclick=()=>tap(performance.now());
    const tapKey=e=>{
      if(mode==='tap' && e.code==='Space' && !e.target.closest('input,select')){
        e.preventDefault();
        if(!e.repeat)tap(performance.now());
      }
    };
    dialog.addEventListener('keydown',tapKey);
    disposeModal(ui.root,()=>dialog.removeEventListener('keydown',tapKey));
    function coordinates(e){
      const box=canvas.getBoundingClientRect();
      return {x:(e.clientX-box.left)*canvas.clientWidth/box.width,y:(e.clientY-box.top)*canvas.clientHeight/box.height};
    }
    const hitBar=x=>chart.handles.filter(h=>Math.abs(h.x-x)<14).sort((a,b)=>Math.abs(x-a.x)-Math.abs(x-b.x))[0];
    canvas.onpointerdown=e=>{
      if(!chart || mode==='practice' || drag || e.button!==0)return;
      const pt=coordinates(e),bar=mode==='bars' && pt.y>43?hitBar(pt.x):null;
      if(!bar && pt.y>43)return;
      e.preventDefault();canvas.focus({preventScroll:true});
      if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,pt,chart,bar,original:controls(),previous:bar?marks[bar.i].sec:null};
      if(bar){picked=bar.i;barInput();draw();}
    };
    function move(e){
      if(!chart)return;
      const pt=coordinates(e);
      if(!drag){
        canvas.style.cursor=mode!=='practice' && pt.y<=43?'crosshair':mode==='bars' && hitBar(pt.x)?'ew-resize':'default';return;
      }
      if(e.pointerId!==drag.id)return;
      const {bar,chart:plot}=drag;
      if(bar){
        const total=marks.at(-1).sec;
        const min=marks[bar.i-1].sec,max=marks[bar.i+1].sec,gap=Math.min(.02,(max-min)*.2);
        marks[bar.i].sec=bound(drag.previous+(pt.x-drag.pt.x)/plot.width*total,min+gap,max-gap);
        barInput();compute();
      }else if(Math.abs(pt.x-drag.pt.x)>3){
        const beat=x=>bound((x-plot.margin)/plot.width*plot.total,0,plot.total);
        const tick=x=>Math.round(beat(x)*p.ppq)/p.ppq;
        const a=tick(Math.min(pt.x,drag.pt.x)),b=tick(Math.max(pt.x,drag.pt.x));
        if(b<=a)return;
        start.value=a;end.value=b;$('feelRegion').value='custom';reset();
      }
    }
    function finish(e){
      if(!drag || drag.id!==e.pointerId)return;
      if(e.type==='pointerup')move(e);
      else if(drag.bar){marks[drag.bar.i].sec=drag.previous;barInput();compute();}
      else{start.value=drag.original.start;end.value=drag.original.end;reset();}
      drag=null;
    }
    canvas.onpointermove=move;canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=finish;
    const escape=e=>{
      if(e.code==='Escape' && drag){e.preventDefault();finish({pointerId:drag.id});}
    };
    dialog.addEventListener('keydown',escape);disposeModal(ui.root,()=>dialog.removeEventListener('keydown',escape));
    function listen(before){
      compute();
      if(!segment || $('feelAfter').disabled)return;
      const {start,end}=segment;
      const rows=p.tracks.filter(t=>s.audible(t)).flatMap(t=>s.visibleNotes(t,start,end).map(n=>({n,t})));
      return {rows,start,end,map:before?clock:preview,x:before?chart.beforeX:chart.x};
    }
    ui.listen('feelBefore',()=>listen(true));ui.listen('feelAfter',()=>listen(false));
    $('feelApply').onclick=()=>{
      compute();
      if($('feelApply').disabled || s.recording || p!==s.p)return;
      ui.flush();
      if(mode==='practice'){
        s.setPracticeRate(val('Practice'));
        toast(tr('临时练习倍速 · ','Practice speed · ')+formatted(s.practiceRate)+'×');
      }else{
        P.commit(s,result);
        toast(tr('已更新乐句速度，可撤销。','Phrase tempo applied. Undo to restore.'));
      }
      dialog.close();
    };
    ui.observe(draw);tab(mode);
  }
  return {groove,phrase,grooveEntry,phraseEntry,practiceEntry,rateBadge};
})();
