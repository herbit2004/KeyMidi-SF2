'use strict';

I18n.add({
  '录音补偿':'Input offset','录晚了就填正值，录早了填负值。本次会话有效。':'Late notes? Use a positive value. Use a negative value for early notes. Session only.',
  '分段拼接':'Comp takes','拼接录音':'Comp','分段拼接录音':'Comp takes',
  '请选择录音区间内的起止拍':'Choose a start and end inside the take.',
  '一个版本最多拼接 256 段':'A comp can contain up to 256 segments.',
  '拼接内容过多，请缩短区间':'Too many events. Choose a shorter range.',
  '拼接区间或版本有误':'Invalid comp range or source.','拼接段数有误':'Invalid number of segments.',
  '录音来源':'Source take','从此拍':'From beat','到此拍':'To beat','拼接吸附':'Snap cuts to',
  '使用这段':'Use section','保存为新版':'Save new take','已保存拼接，可撤销':'Comp saved. Undo available.',
  '在音符上拖选，或输入起止拍。原录音会保留。':'Drag over the notes or enter beats. Your original takes stay intact.',
  '试听拼接':'Play comp','试听所选':'Play selection','返回版本':'All takes','撤销拼接':'Undo cut','恢复整遍':'Reset comp',
  '小节线':'Bar lines','自由选取':'Free','当前组合':'Comp','试听位置':'Preview position','没有录入音符':'No recorded notes',
  '步进录入':'Step input','步进录入…':'Step input…','结束步进录入':'End step input','步进时值':'Note value','步进':'Step',
  '附点':'Dotted','和弦模式':'Chord mode','休止':'Rest','撤销一步':'Undo step','松开全部琴键写入和弦':'Release all keys to enter the chord.',
  '每次按键写入当前轨并前进':'Each key adds a note to the current track and advances the cursor.',
  '追溯录音…':'Recent playing…','追溯录音':'Recent playing','缓存最近演奏':'Remember recent playing',
  '仅缓存本页的 MIDI 演奏。关闭、换工程或离开页面即清空。':'Only your live MIDI is kept in this tab. Turning this off, switching projects or leaving clears it.',
  '仅在开启后生效。找回时从光标处另建音轨。':'Starts when enabled. Recovered notes go on new tracks at the cursor.',
  '最近时长':'Recent window','清空缓存':'Clear buffer','已清空缓存':'Buffer cleared.','找回演奏':'Recover',
  '已添加到新轨，可撤销':'Recovered to new tracks. Undo available.','尚无演奏':'No notes yet','已缓存':'Buffer on',
  '关闭时钟':'Off','跟随输入':'Follow input','发送时钟':'Send clock','输入设备':'Input device',
  '先选择单个输入或输出设备。时钟不会启动录音。':'Choose one input or output first. Clock messages never start recording.',
  '外部时钟中断，已暂停':'External clock lost. Playback paused.','MIDI 时钟输出已断开':'MIDI clock output disconnected.',
  '等待时钟':'Waiting for clock','超出工程时间范围':'Outside the project timeline.','录音与循环 · 已缓存最近演奏':'Recording & loop · Recent playing enabled',
  '已开启':'On','开始与结束拍':'Start and end beats','拍位':'Beat','回到全部版本':'Back to all takes'
});
const RecordTools=(()=>{
  const text=x=>I18n.t(x),steps=new MelodySteps(s),ring=new PerformanceRing();
  const clock=s.externalClock=new MidiClock(s);
  let ref=s.documentRef,sweep=0;
  const now=()=>performance.now()/1000;
  const takeTitle=$('take').title;
  function sync(){
    $('take').classList.toggle('remembering',ring.enabled);
    const tip=ring.enabled?text('录音与循环 · 已缓存最近演奏'):text(takeTitle);
    $('take').title=tip;$('take').setAttribute('aria-label',tip);
    renderSteps();
  }
  function remembering(on){
    clearInterval(sweep);ring.enable(on);
    if(on)sweep=setInterval(()=>ring.trim(now()),1000);
    sync();
  }
  function cancelHeld(){
    if(!steps.enabled)return;
    steps.pending.clear();steps.held.clear();renderSteps();
  }
  function switchDocument(next){
    if(ref!==next){ref=next;remembering(false);steps.enable(false);}
  }
  function menu(){
    return [[steps.enabled?'结束步进录入':'步进录入…',toggleSteps,steps.enabled?'✓':''],
      ['追溯录音…',recover,ring.enabled?'已开启':'']];
  }
  actionIcons.set('步进录入…','note');actionIcons.set('结束步进录入','close');actionIcons.set('追溯录音…','history');
  function syncClock(){
    const el=$('midiClockMode');
    if(!el)return;
    el.querySelector('[value=follow]').disabled=!portId;
    el.querySelector('[value=send]').disabled=!s.output;
    el.value=clock.mode;el.disabled=s.recording;
    $('midiClockRate').textContent=clock.mode==='follow'?(clock.bpm?clock.bpm.toFixed(1)+' BPM':text('等待时钟')):'';
  }
  function clockPanel(){
    $('outputDevice').parentElement.insertAdjacentHTML('afterend',
      '<label>MIDI Clock<select id="midiClockMode"><option value="off">关闭时钟</option><option value="follow">跟随输入</option><option value="send">发送时钟</option></select></label>'+
      '<output id="midiClockRate"></output><p id="midiClockHelp">先选择单个输入或输出设备。时钟不会启动录音。</p>');
    $('midiClockMode').onchange=()=>{
      const mode=$('midiClockMode').value;
      clock.configure(mode,mode==='send'?s.output?.port:mode==='follow'?midiAccess.inputs.get(portId):null);
      syncClock();
    };
    syncClock();
  }
  clock.changed=syncClock;
  function buildSteps(){
    const bar=document.createElement('div');
    bar.id='melodySteps';bar.className='row';bar.setAttribute('role','group');bar.setAttribute('aria-label','步进录入');
    bar.innerHTML='<strong>步进</strong><output id="stepAt"></output><span id="stepTrack" translate="no"></span><div class="spacer"></div>'+
      '<select id="stepValue" aria-label="步进时值">'+[1,2,4,8,16,32,64].map(n=>'<option value="'+4/n+'">1/'+n+'</option>').join('')+'</select>'+
      '<button id="stepDot">附点</button><button id="stepChord" title="和弦模式">和弦</button><span class="rule"></span>'+
      '<button id="stepRest">休止</button><button id="stepUndo" title="撤销一步">'+icon('undo')+'</button>'+
      '<button id="stepClose" title="结束步进录入">'+icon('close')+'</button>';
    bar.hidden=true;$('editor').append(bar);
    $('stepUndo').setAttribute('aria-label','撤销一步');$('stepClose').setAttribute('aria-label','结束步进录入');
    $('stepValue').value=String(steps.duration);
    $('stepValue').onchange=e=>{steps.duration=+e.target.value;e.target.blur();renderSteps();};
    $('stepDot').onclick=()=>{steps.dotted=!steps.dotted;renderSteps();};
    $('stepChord').onclick=()=>{
      cancelHeld();steps.chord=!steps.chord;renderSteps();
      toast(steps.chord?'松开全部琴键写入和弦':'每次按键写入当前轨并前进');
    };
    $('stepRest').onclick=()=>{cancelHeld();steps.advance(true);};
    $('stepUndo').onclick=()=>steps.undo();
    $('stepClose').onclick=()=>{steps.enable(false);$('take').focus({preventScroll:true});};
    bar.onkeydown=e=>{
      if(e.target.matches('button')&&['Space','Enter'].includes(e.code))e.stopPropagation();
    };
    bar.addEventListener('click',e=>{if(e.detail && e.target.closest('button'))e.target.closest('button').blur();});
  }
  function renderSteps(){
    if(!steps.enabled&&!$('melodySteps'))return;
    if(!$('melodySteps'))buildSteps();
    const el=$('melodySteps'),pos=s.timing.locate(s.position);
    if(el.hidden===steps.enabled)Motion.inset(document.querySelector('.workspace'),el,()=>{el.hidden=!steps.enabled;});
    if(!steps.enabled)return;
    el.style.setProperty('--track',s.current.color);
    active($('stepDot'),steps.dotted);active($('stepChord'),steps.chord);
    $('stepUndo').disabled=!steps.canUndo();
    $('stepAt').textContent=pad(pos.bar,3)+'.'+pad(pos.part)+'.'+pad(pos.tick,3);
    $('stepTrack').textContent=steps.pending.size?[...steps.pending.keys()].map(Project.noteName).join(' · '):displayTrackName(s.current);
    $('stepTrack').title=$('stepTrack').textContent;
  }
  function toggleSteps(){
    if(s.recording)return;
    if(s.running)s.stop(false);
    if(!steps.enabled){s.allOff();toast('每次按键写入当前轨并前进');}
    steps.enable(!steps.enabled);
  }
  steps.changed=renderSteps;
  document.addEventListener('keydown',e=>{
    if(!steps.enabled||dialog.open||e.isComposing||flyouts.visible()||roll.down)return;
    if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();$('stepClose').click();return;}
    if(e.target.matches?.('input,textarea,select') && !e.target.closest('#melodySteps'))return;
    if(Shortcuts.match(e)==='undo' && steps.canUndo()){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)steps.undo();
    }
  },true);
  function recover(){
    if(s.recording)return;
    if(s.running)s.stop(false);
    modal('追溯录音','<div id="recentCapture">'+
      '<label class="row"><input type="checkbox" id="recentEnable">缓存最近演奏</label>'+
      '<p>仅缓存本页的 MIDI 演奏。关闭、换工程或离开页面即清空。</p>'+
      '<div class="row"><select id="recentLength" aria-label="最近时长">'+[15,30,60,120].map(n=>'<option value="'+n+'">'+n+' s</option>').join('')+
      '</select><output id="recentStatus" role="status"></output><button id="recentClear">清空缓存</button></div>'+
      '<canvas id="recentPlot" aria-hidden="true"></canvas><p>仅在开启后生效。找回时从光标处另建音轨。</p>'+
      '<div class="buttons"><button id="recentPlay">'+icon('play')+' 试听</button><div class="spacer"></div>'+
      '<button id="recentCancel">取消</button><button id="recentUse" class="primary">找回演奏</button></div></div>');
    const enable=$('recentEnable'),length=$('recentLength'),root=$('recentCapture'),project=s.documentRef;
    enable.checked=ring.enabled;length.value=String(ring.seconds);
    let preview=[],stop;
    function refresh(){
      if(!root.isConnected||!dialog.open||stop)return;
      const items=ring.extract(now(),s.timing,s.position);
      preview=items.map(({tone,notes,events},i)=>Project.track(tone.patch,s.p.tracks.length+i,{...tone,notes,events}));
      const count=preview.reduce((n,t)=>n+t.notes.length,0);
      $('recentStatus').textContent=count?text(count+' 个音符'):text('尚无演奏');
      $('recentUse').disabled=$('recentPlay').disabled=!count;
      $('recentClear').disabled=!ring.size;
      const plot=$('recentPlot'),{c,w,h}=canvas(plot);
      if(count){
        const max=preview.reduce((end,t)=>t.notes.reduce((max,n)=>Math.max(max,n.endTime),end),s.position);
        for(const t of preview)notes(c,t.notes,w,h,s.position,max,t.color);
      }
    }
    length.onchange=()=>{stop?.();ring.seconds=+length.value;refresh();};
    enable.onchange=()=>{stop?.();remembering(enable.checked);refresh();};
    $('recentClear').onclick=()=>{stop?.();ring.clear();refresh();$('recentStatus').textContent=text('已清空缓存');};
    $('recentCancel').onclick=()=>dialog.close();
    $('recentPlay').onclick=()=>{
      if(stop){stop();return;}
      const button=$('recentPlay'),rows=preview.flatMap(t=>t.notes.map(n=>({t,n})));
      const end=rows.reduce((b,{n})=>Math.max(b,n.endTime),s.position);
      const lanes=new Map(preview.map(t=>[t,Project.events.lane(t.events)]));
      active(button,true);button.innerHTML=icon('stop')+text('停止');
      stop=auditionRows(rows,s.position,end,false,null,()=>{
        stop=null;active(button,false);button.innerHTML=icon('play')+text('试听');
      },lanes,Infinity,s.timing);
    };
    $('recentUse').onclick=()=>{
      stop?.();
      if(!preview.length || project!==s.documentRef || s.recording)return;
      if(preview.some(t=>t.notes.some(n=>n.endTime>1e7)||t.events.some(e=>e.beat>1e7)))return toast('超出工程时间范围');
      const first=s.p.tracks.length;
      s.p.tracks.push(...preview);s.active=first;s.selected=new Set(preview.flatMap(t=>t.notes));s.commit();
      dialog.close();toast('已添加到新轨，可撤销');
    };
    const timer=setInterval(refresh,800);
    disposeModal(root,()=>{clearInterval(timer);stop?.();preview=[];});
    refresh();
  }
  function canvas(el){
    const rect=el.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
    const d=Math.min(devicePixelRatio||1,2);
    if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){
      el.width=Math.round(w*d);el.height=Math.round(h*d);
    }
    const c=el.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
    return {c,w,h};
  }
  function notes(c,list,w,h,start,end,color,low=32,high=96){
    const x=b=>(b-start)/(end-start)*w;
    for(const n of list){
      c.globalAlpha=n.muted ? .2 : .55+.45*n.velocity/127;
      c.fillStyle=color;
      c.fillRect(x(n.startTime),4+bound((high-n.midiNote)/Math.max(1,high-low),0,1)*(h-11),Math.max(1.5,x(n.endTime)-x(n.startTime)),3);
    }
    c.globalAlpha=1;
  }
  function comp(t,r,initial){
    if(s.recording)return;
    if(s.running)s.stop(false);
    let model;
    try{model=Comping.open(t,r,s);}catch(err){$('takeInfo').textContent=text(err.message);return;}
    const map=s.timing,undo=[],total=r.end-r.start;
    let parts=model.parts,source=initial??model.choice,stop,drag=null,paintFrame;
    const name=i=>{
      const value=model.versions[i].name;
      return (i+1)+' · '+(/^(?:拼接录音|录音|原录音|替换录音|切换前的编辑|第 \d+ 遍)$/.test(value)?text(value):value);
    };
    modal('分段拼接录音','<div id="compEditor">'+
      '<div class="row compHead"><span id="compTrack" translate="no"></span><button id="compReset" title="恢复整遍">'+icon('refresh')+' 恢复整遍</button>'+
      '<button id="compUndo" title="撤销拼接" aria-label="撤销拼接">'+icon('undo')+'</button></div>'+
      '<div id="compMap"><canvas id="compRuler" aria-label="当前组合"></canvas><div id="compParts"></div>'+
      '<div id="compRange"></div><div id="compPlayhead" hidden></div></div>'+
      '<div id="compRows"></div>'+
      '<p id="compHelp" role="status">在音符上拖选，或输入起止拍。原录音会保留。</p>'+
      '<form id="compForm"><div class="row compFields"><select id="compSource" aria-label="录音来源" translate="no"></select>'+
      '<select id="compSnap" aria-label="拼接吸附"><option value="bar">小节线</option><option value="1">1 拍</option>'+
      '<option value="4">1/4 拍</option><option value="0">自由选取</option></select></div>'+
      '<div class="row compFields"><label>A<input type="number" step="any" id="compStart" aria-label="从此拍" required></label>'+
      '<label>B<input type="number" step="any" id="compEnd" aria-label="到此拍" required></label>'+
      '<button class="outlined" id="compAdd">'+icon('join')+' 使用这段</button></div></form>'+
      '<div class="buttons"><button id="compPreview">'+icon('play')+' 试听拼接</button><button id="compSolo" title="试听所选">'+icon('play')+' 试听所选</button>'+
      '<span class="spacer"></span><button id="compBack">返回版本</button><button id="compSave" class="primary">保存为新版</button></div></div>',true);
    dialog.classList.add('compSheet');
    const host=$('compEditor'),list=$('compRows'),select=$('compSource'),a=$('compStart'),b=$('compEnd'),snap=$('compSnap');
    host.style.setProperty('--track',t.color);$('compTrack').textContent=displayTrackName(t);
    a.min=b.min=a.value=String(r.start);b.max=a.max=b.value=String(r.end);
    snap.value=total>=map.meter(r.start).bar*2?'bar':total>2?'1':'4';
    function message(value='在音符上拖选，或输入起止拍。原录音会保留。'){$('compHelp').textContent=text(value);}
    const percent=beat=>100*(beat-r.start)/total+'%';
    const color=i=>i===0?t.color:Project.colors[(i-1)%Project.colors.length];
    function highlight(){
      const x=a.valueAsNumber,y=b.valueAsNumber;
      const valid=x>=r.start&&y<=r.end&&y-x>=1e-8;
      $('compRange').hidden=!valid;$('compAdd').disabled=!valid;$('compSolo').disabled=!valid;
      if(!valid)return;
      $('compRange').style.left=percent(x);$('compRange').style.right=100*(r.end-y)/total+'%';
      for(const row of list.children){
        const band=row.lastElementChild.lastElementChild;
        band.hidden=+row.dataset.source!==source;
        band.style.left=percent(x);band.style.right=100*(r.end-y)/total+'%';
      }
    }
    function pick(i,scroll=false){
      source=i;select.value=String(i);
      for(const el of list.children)active(el.firstElementChild,+el.dataset.source===i);
      if(scroll)list.children[i]?.scrollIntoView({block:'nearest'});
      highlight();
    }
    function draw(){
      const {c,w,h}=canvas($('compRuler'));
      c.fillStyle='#a5abbe';c.font='11px monospace';
      const px=beat=>(beat-r.start)/total*w;
      let mark=r.start,last=-100;
      while(mark<r.end){
        const x=px(mark),p=map.locate(mark);
        if(x-last>54){c.fillText(p.bar+'.'+p.part,x+4,14);last=x;}
        c.fillStyle='#555768';c.fillRect(Math.floor(x),18,1,h-18);c.fillStyle='#a5abbe';
        const next=map.ceil(mark+Math.max(1e-6,total*9/w),true);
        if(next<=mark)break;
        mark=next;
      }
      const visible=list.getBoundingClientRect();
      for(const row of list.children){
        const rect=row.getBoundingClientRect();
        if(rect.bottom<visible.top||rect.top>visible.bottom)continue;
        const i=+row.dataset.source,canvasEl=row.querySelector('canvas');
        const plot=canvas(canvasEl);
        notes(plot.c,model.versions[i].notes,plot.w,plot.h,r.start,r.end,color(i),low,high);
      }
    }
    function redraw(){if(!paintFrame)paintFrame=requestAnimationFrame(()=>{paintFrame=0;if(host.isConnected)draw();});}
    function render(){
      const target=$('compParts');target.replaceChildren();
      for(const p of parts){
        const el=document.createElement('button');
        el.title=name(p.source)+' · '+formatted(p.start)+' – '+formatted(p.end);
        el.setAttribute('aria-label',el.title);el.translate=false;
        el.textContent=String(p.source+1);el.style.setProperty('--source',color(p.source));
        el.style.width=100*(p.end-p.start)/total+'%';
        el.onclick=()=>{stop?.();a.value=p.start;b.value=p.end;pick(p.source,true);};
        target.append(el);
      }
      $('compUndo').disabled=!undo.length;
      $('compSave').disabled=!undo.length;
      highlight();redraw();
    }
    function commit(next){
      stop?.();
      if(JSON.stringify(next)===JSON.stringify(parts))return;
      undo.push(parts);if(undo.length>100)undo.shift();
      parts=next;message();render();
    }
    function apply(){
      try{commit(Comping.paint(parts,a.valueAsNumber,b.valueAsNumber,source));}
      catch(err){message(err.message);}
    }
    function beatAt(event){
      const box=drag.canvas.getBoundingClientRect();
      const raw=r.start+bound((event.clientX-box.left)/box.width,0,1)*total;
      let value=raw;
      if(snap.value==='bar'){
        const lo=map.locate(raw).start,hi=map.ceil(raw,true);
        value=raw-lo<hi-raw?lo:hi;
      }else if(+snap.value)value=Math.round(raw*+snap.value)/+snap.value;
      if(event.clientX<=box.left+2)value=r.start;
      if(event.clientX>=box.right-2)value=r.end;
      return bound(value,r.start,r.end);
    }
    function move(e){
      if(!drag || drag.id!==e.pointerId)return;
      const at=beatAt(e);
      if(Math.abs(at-drag.start)<1e-8)return;
      a.value=Math.min(at,drag.start);b.value=Math.max(at,drag.start);highlight();
    }
    let low=128,high=-1;
    for(const [i,v] of model.versions.entries()){
      for(const n of v.notes){low=Math.min(low,n.midiNote);high=Math.max(high,n.midiNote);}
      select.add(new Option(name(i),i));
      const row=document.createElement('div');
      row.className='compLane';row.dataset.source=i;row.style.setProperty('--source',color(i));
      row.innerHTML='<button translate="no"></button><div><canvas aria-hidden="true"></canvas><i hidden></i></div>';
      const button=row.firstElementChild,plot=row.querySelector('canvas');
      button.textContent=button.title=name(i);
      button.onclick=()=>{stop?.();pick(i);};
      plot.onpointerdown=e=>{
        if(drag || e.button!==0)return;
        stop?.();e.preventDefault();pick(i);
        drag={id:e.pointerId,canvas:plot,old:[a.value,b.value]};
        plot.setPointerCapture(e.pointerId);drag.start=beatAt(e);
      };
      plot.onpointermove=move;
      plot.onpointerup=e=>{if(drag?.id===e.pointerId){move(e);drag=null;}};
      plot.onpointercancel=plot.onlostpointercapture=e=>{
        if(drag?.id===e.pointerId){[a.value,b.value]=drag.old;drag=null;highlight();}
      };
      list.append(row);
    }
    if(high-low<9){low-=5;high+=5;}
    a.oninput=b.oninput=()=>{stop?.();highlight();};
    select.onchange=()=>{stop?.();pick(+select.value,true);};
    $('compForm').onsubmit=e=>{e.preventDefault();apply();};
    $('compReset').onclick=()=>commit([{start:r.start,end:r.end,source}]);
    $('compUndo').onclick=()=>{stop?.();if(undo.length){parts=undo.pop();render();}};
    host.onkeydown=e=>{
      if((e.metaKey||e.ctrlKey) && e.code==='KeyZ' && !e.target.matches('input')){
        e.preventDefault();$('compUndo').click();
      }
    };
    function preview(solo){
      const el=$(solo?'compSolo':'compPreview'),was=el.classList.contains('on');
      stop?.();if(was)return;
      let v;
      try{v=solo?model.versions[source]:model.render(parts);}catch(err){message(err.message);return;}
      const from=solo?a.valueAsNumber:r.start,to=solo?b.valueAsNumber:r.end;
      const rows=v.notes.filter(n=>n.startTime<to&&n.endTime>from&&!n.muted&&n.velocity).map(n=>({n,t}));
      if(!rows.length){message('没有录入音符');return;}
      const points=(s.automation.lanes.get(t)?.events||[]).filter(e=>!TakeBank.owns(r,e)).concat(v.events).sort(Project.events.compare);
      const curve=Project.events.lane(points),head=$('compPlayhead');
      const old=el.innerHTML;active(el,true);el.innerHTML=icon('stop')+text('停止');
      head.hidden=false;
      stop=auditionRows(rows,from,to,false,beat=>head.style.left=percent(beat),()=>{
        active(el,false);el.innerHTML=old;head.hidden=true;stop=null;
      },new Map([[t,curve]]),Infinity,s.clock,true);
    }
    $('compPreview').onclick=()=>preview(false);$('compSolo').onclick=()=>preview(true);
    $('compBack').onclick=()=>{stop?.();RecordUI.review(t,r);};
    $('compSave').onclick=()=>{
      stop?.();
      try{model.save(parts);}catch(err){message(err.message);return;}
      s.choose(s.p.tracks.indexOf(t));s.commit();s.seek(r.start);dialog.close();toast('已保存拼接，可撤销');
    };
    const resize=new ResizeObserver(redraw);resize.observe(host);
    list.onscroll=redraw;
    disposeModal(host,()=>{stop?.();resize.disconnect();cancelAnimationFrame(paintFrame);});
    pick(source,true);render();
  }
  window.addEventListener('pagehide',()=>{remembering(false);clock.configure();steps.enable(false);});
  return s.recordTools={
    sync,menu,comp,recover,steps,ring,clockPanel,syncClock,cancelHeld,document:switchDocument,
    down(id,pitch,v){if(steps.enabled&&!dialog.open)steps.down(id,pitch,s.inputVelocity(s.current,v,s.resolve(s.current,s.controls.get(s.current),Project.pitch(s.current,pitch))));},
    up(id){if(steps.enabled)steps.up(id);},
    voice(event,k,release){if(ring.enabled&&!s.recording&&!steps.enabled)ring.voice(event,k,now(),release);},
    event(t,e){if(ring.enabled&&!s.recording&&!steps.enabled)ring.event(t,e,now());},
    beforeStart(){if(steps.enabled)steps.enable(false);}
  };
})();
