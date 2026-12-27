'use strict';

I18n.add({'乐器演奏法…':'Articulations…','力度响应…':'Velocity response…','高级步进':'Advanced',
  '弦乐 · 吉他 · 装饰音':'Guitar · strings','装饰音 · 弯音':'Ornaments · bend','演奏与录制':'Play & record',
  '演奏预设数据有误':'Invalid performance preset','力度响应曲线有误':'Invalid velocity response','鼓点设置有误':'Invalid drum step'});
actionIcons.set('乐器演奏法…','guitar');actionIcons.set('力度响应…','curve');

const TechniqueUI=(()=>{
  const T=Technique,tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const select=(id,items)=>'<select id="'+id+'">'+items.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select>';
  const input=(id,val,min,max,step=1)=>'<input type="number" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'" required>';
  const label=(name,html)=>'<label><span>'+name+'</span>'+html+'</label>';
  const checkbox=(id,title)=>'<label class="techCheck"><input type="checkbox" id="'+id+'">'+title+'</label>';
  const err=e=>({
    empty:tr('没有可用的音符，请更改范围。','No active notes in this range.'),
    pitch:tr('装饰音超出 MIDI 音域。','Ornament exceeds the MIDI range.'),
    time:tr('无效的音符起点或时长。','Invalid note start or length.'),
    long:tr('过于密集，请缩小选段或降低速率。','Use a shorter region or lower rate.'),
    kit:tr('此演奏法需要非鼓组音轨。','Choose a pitched track.'),
    patch:tr('请选择可用的旋律音色。','Choose an available pitched preset.'),
    stale:tr('工程已切换或正在录制。','Project changed or recording in progress.'),
    name:tr('请输入预设名称。','Enter a preset name.'),
    preset:tr('请选择至少一种控制方式。','Choose at least one controller or program.'),
    reserved:tr('此编号保留给音色库、踏板或参数选择。','Reserved for bank selection, pedals or MIDI parameters.'),
    curve:tr('各点需按力度从小到大排列。','Values must not decrease from left to right.')
  })[e.message]||tr('请检查标出的参数。','Check the highlighted values.');
  const setTrack=t=>{
    const name=$('techTrack');
    name.style.setProperty('--part',t.color);
    name.textContent=(s.p.tracks.indexOf(t)+1)+' · '+displayTrackName(t);
    name.title=displayTone(t.patch,t);dialog.style.setProperty('--tech',t.color);
  };
  function panel(title,body,action){
    modal(title,'<div id="techBody">'+body+'<div id="techMessage" role="status"></div></div>'+
      '<div id="techFoot" class="buttons"><button id="techListen">'+icon('play')+tr('试听','Preview')+'</button>'+
      '<span class="spacer"></span><button id="techCancel">'+tr('取消','Cancel')+'</button><button class="primary" id="techApply">'+action+'</button></div>',true);
    dialog.classList.add('techDialog');
    const root=$('techBody'),play=$('techListen'),save=$('techApply'),status=$('techMessage');
    let stop;
    function clear(){stop?.();stop=null;play.innerHTML=icon('play')+tr('试听','Preview');}
    function message(text,error=false){
      status.textContent=text;status.classList.toggle('warn',error);save.disabled=play.disabled=!!error;
    }
    function preview(fn){
      if(stop){clear();return;}
      play.innerHTML=icon('stop')+tr('停止','Stop');
      try{stop=fn(()=>{stop=null;clear();});}catch(e){clear();message(err(e),true);}
    }
    $('techCancel').onclick=()=>dialog.close();
    disposeModal(root,clear);
    return {root,play,save,message,preview,clear};
  }
  function drumEditor(replace){
    const host=$('stepAdvanced'),button=$('stepExpand');
    const kinds=[['single',tr('单击','Single')],['flam','Flam'],['roll',tr('滚奏','Roll')],['triplet',tr('三连','Triplet')],['six',tr('六连','Sextuplet')]];
    host.innerHTML='<div id="strokeFields">'+label(tr('奏法','Stroke'),select('strokeKind',kinds))+
      label(tr('力度','Velocity'),input('strokeVelocity',s.velocity,1,127))+
      label(tr('击数','Hits'),input('strokeCount',4,2,16))+
      label(tr('间隔','Delay')+' ms',input('strokeDelay',23,1,120))+
      label(tr('弱拍减幅','Alt. cut')+' %',input('strokeAlternate',24,0,100))+
      label(tr('概率','Chance')+' %',input('strokeProb',100,0,100))+
      label(tr('种子','Seed'),input('strokeSeed',1,0,999999))+'</div>'+
      '<div class="strokeActions row"><small id="strokeTarget"></small><span class="spacer"></span>'+
      '<button id="strokeReroll" title="'+tr('换种子','New seed')+'">'+icon('shuffle')+'</button>'+
      '<button id="strokeRemove">'+tr('擦除此步','Clear step')+'</button>'+
      '<button class="outlined" id="strokeUpdate">'+tr('更新此步','Update step')+'</button></div>';
    const config=['kind','velocity','count','delay','alternate','prob','seed'];
    const control=k=>$('stroke'+k[0].toUpperCase()+k.slice(1));
    let cell=null;
    function sync(){
      const kind=control('kind').value;
      control('count').disabled=kind!=='roll';
      control('delay').disabled=kind!=='flam';
      control('alternate').disabled=kind==='flam'||kind==='single';
      $('strokeRemove').disabled=!cell;
      $('strokeUpdate').disabled=!cell||!!host.querySelector('input:invalid');
    }
    function read(){
      const values={};
      for(const key of config){
        const a=control(key);
        values[key]=key==='kind'?a.value:+(a.disabled?a.defaultValue:a.value);
      }
      try{
        if(host.querySelector('input:invalid'))throw Error('bounds');
        return T.brush(values);
      }catch(e){host.querySelector('input:invalid')?.reportValidity();return null;}
    }
    function focus(next,hits=[],load=false){
      cell?.classList.remove('strokeChosen');cell=next;
      cell?.classList.add('strokeChosen');
      const data=hits[0]?.stroke;
      if(load){
        const values=data||T.brush({velocity:bound(Math.round(hits[0]?.velocity||s.velocity),1,127)});
        for(const key of config)control(key).value=values[key];
      }
      const message=!cell?tr('空格写入 · 点已有鼓点编辑','Tap an empty cell to write or a hit to edit'):
        Project.noteName(+cell.dataset.pitch)+' · '+tr('第 ','Step ')+(+cell.dataset.step+1)+tr(' 步','')+
        (data?.skipped?tr(' · 本次跳过',' · skipped'):tr(' · 已写入',' · active'));
      $('strokeTarget').textContent=message;sync();
    }
    function paint(el,hits){
      const cfg=hits?.[0]?.stroke;
      el.classList.toggle('skipped',!!cfg?.skipped);
      if(!cfg){delete el.dataset.stroke;return;}
      const symbol=cfg.skipped?'–':cfg.kind==='flam'?'Fl':cfg.kind==='single'?cfg.prob<100?'%':'•':'×'+hits.length;
      el.dataset.stroke=symbol;
      el.title+=' · '+kinds.find(([k])=>k===cfg.kind)[1]+' · '+cfg.prob+'% · #'+cfg.seed+
        (cfg.skipped?tr(' · 静音保留',' · skipped, retained'):'');
    }
    host.oninput=sync;
    button.onclick=()=>{
      host.hidden=!host.hidden;button.setAttribute('aria-expanded',String(!host.hidden));active(button,!host.hidden);
      if(host.hidden)focus(null);else Motion.reveal?.(host);
    };
    $('strokeUpdate').onclick=()=>{if(cell)replace(cell,true);};
    $('strokeRemove').onclick=()=>{if(cell)replace(cell,false);};
    $('strokeReroll').onclick=()=>{control('seed').value=(+control('seed').value+1)%1000000;sync();};
    focus(null);
    return {read,paint,focus,get open(){return !host.hidden;}};
  }

  function response(t=s.current){
    if(s.recording||roll.down)return;
    const points=T.linear;
    const presets=[['linear',tr('直线','Linear'),points],['light',tr('轻触','Light touch'),[12,58,93,114,127]],
      ['heavy',tr('重触','Heavy touch'),[1,15,39,77,127]],['narrow',tr('压缩','Compressed'),[38,56,74,94,110]],
      ['fixed',tr('固定','Fixed'),[90,90,90,90,90]],['custom',tr('自定','Custom')],['inherit',tr('取消覆盖','Remove override')]];
    const body='<div class="row techHead"><strong id="techTrack" translate="no"></strong><span class="spacer"></span>'+
      '<output id="velocityPair"></output></div><div class="techFields two">'+
      label(tr('作用范围','Scope'),select('velocityScope',[['track',tr('此轨优先','Track override')],['instrument',tr('此工程同音色','Project instrument')]]))+
      label(tr('响应','Response'),select('velocityPreset',presets))+'</div>'+
      '<canvas id="velocityPlot" aria-label="'+tr('拖动力度节点，或编辑下方数字','Drag the points or edit the values below')+'"></canvas>'+
      '<div id="velocityNodes">'+points.map((n,i)=>label(n+' →',input('velocityPoint'+i,n,1,127))).join('')+'</div>'+
      '<div class="velocityActions row">'+label(tr('试弹力度','Test input'),'<input type="range" min="1" max="127" value="'+s.velocity+'" id="velocityTest">')+
      label(tr('已有音符','Existing notes'),select('velocityBake',[['no',tr('保持原样','Leave unchanged')],
        ...(t.notes.some(n=>s.selected.has(n))?[['selection',tr('改写此轨选区','Map selected here')]]:[]),['all',tr('改写此轨全部','Map whole track')]]))+'</div>';
    const ui=panel(tr('力度响应','Velocity response'),body,tr('应用','Apply'));setTrack(t);
    const canvas=$('velocityPlot'),scope=$('velocityScope'),preset=$('velocityPreset'),test=$('velocityTest');
    let values,drag,ratio=1,timer;
    const point=i=>$('velocityPoint'+i);
    const inherited=()=>scope.value==='track'?(T.instrument(s.p,t)?.points||points):points;
    function plot(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h||!values)return;
      ratio=Math.min(devicePixelRatio||1,2);
      canvas.width=w*ratio;canvas.height=h*ratio;
      const c=canvas.getContext('2d');c.scale(ratio,ratio);
      const x=n=>14+(w-28)*(n-1)/126,y=n=>h-14-(h-28)*(n-1)/126;
      c.fillStyle='#ffffff0d';
      for(const v of points){c.fillRect(x(v),10,1,h-20);c.fillRect(12,y(v),w-24,1);}
      c.lineWidth=1;c.strokeStyle='#969cac';c.setLineDash([4,5]);
      c.beginPath();c.moveTo(x(1),y(1));c.lineTo(x(127),y(127));c.stroke();c.setLineDash([]);
      c.beginPath();points.forEach((v,i)=>c.lineTo(x(v),y(values[i])));
      c.strokeStyle=t.color;c.lineWidth=2.4;c.lineJoin='round';c.stroke();
      for(const [i,v] of points.entries()){
        c.beginPath();c.arc(x(v),y(values[i]),5,0,Math.PI*2);c.fillStyle='#17181d';c.fill();c.stroke();
      }
      const input=+test.value,output=T.mapVelocity(values,input);
      c.beginPath();c.arc(x(input),y(output),4,0,Math.PI*2);c.fillStyle='#fff3bc';c.fill();
      $('velocityPair').textContent=input+' → '+output;
    }
    function validate(){
      try{
        if(ui.root.querySelector('input:invalid'))throw Error('bounds');
        values=T.curve(points.map((_,i)=>+point(i).value));
        const target=scope.value==='track'?tr('此轨优先于音色设置。','This track takes priority.'):
          tr('同库同音色共用，清除此轨覆盖，保留其他轨覆盖。','Shared by bank and preset. Clears this track’s override only.');
        ui.message(target+tr('实时演奏与录音映射一次，回放和导出使用已存力度。',' Applied once on live input and recording. Playback and export use stored velocities.'));
        plot();
      }catch(e){ui.message(err(e),true);}
    }
    function load(row){
      points.forEach((_,i)=>point(i).value=row[i]);validate();
    }
    function loadScope(){
      const current=scope.value==='track'?t.velocityCurve:T.instrument(s.p,t)?.points;
      preset.value=current?(presets.find(([, ,v])=>v?.join()===current.join())?.[0]||'custom'):'inherit';
      load(current||inherited());
    }
    scope.onchange=loadScope;
    preset.onchange=()=>{
      const selected=presets.find(([key])=>key===preset.value);
      load(selected?.[2]||(preset.value==='inherit'?inherited():values));
    };
    $('velocityNodes').oninput=()=>{preset.value='custom';validate();};
    test.oninput=plot;
    function move(e){
      if(!drag||drag.id!==e.pointerId)return;
      const r=canvas.getBoundingClientRect(),i=drag.i;
      const y=(e.clientY-r.top)*canvas.clientHeight/r.height;
      const n=bound(Math.round(127-(y-14)*126/(canvas.clientHeight-28)),values[i-1]??1,values[i+1]??127);
      point(i).value=n;preset.value='custom';validate();
    }
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*canvas.clientWidth/r.width;
      drag={id:e.pointerId,i:bound(Math.round((x-14)*4/(canvas.clientWidth-28)),0,4)};
      if(e.isTrusted)canvas.setPointerCapture(e.pointerId);move(e);
    };
    canvas.onpointermove=move;canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null;};
    ui.play.onclick=()=>ui.preview(done=>{
      const pitch=t.notes.find(n=>n.velocity>0)?.midiNote??(T.kit(t)?36:60);
      const release=audio.play(t,pitch,T.mapVelocity(values,+test.value),undefined,.42);
      timer=setTimeout(done,550);
      return ()=>{clearTimeout(timer);release();};
    });
    ui.save.onclick=()=>{
      validate();if(ui.save.disabled)return;
      try{
        const bake=$('velocityBake').value;
        ui.clear();T.setCurve(s,t,scope.value,preset.value==='inherit'?null:values,bake==='no'?false:bake);
        dialog.close();
      }catch(e){ui.message(err(e),true);}
    };
    const observer=new ResizeObserver(plot);observer.observe(canvas);
    disposeModal(canvas,()=>{observer.disconnect();clearTimeout(timer);});
    loadScope();
  }

  const storeKey='keymidi.sf2.techniques.v1';
  function library(){
    let result=[];
    try{result=T.presets(JSON.parse(localStorage.getItem(storeKey)||'[]'));}catch{}
    for(const item of (s.p.articulations||[]).slice().reverse())result=T.mergePreset(result,item);
    return result;
  }
  function open(track=null){
    if(s.recording||roll.down)return;
    const p=s.p,selection=new Set(s.selected);
    let t=track||(s.current.notes.some(n=>selection.has(n))?s.current:s.owners.get(selection.values().next().value))||s.current;
    const modes=[
      ['legato',tr('智能连奏','Smart legato')],['grace',tr('倚音','Grace note')],['mordent',tr('波音','Mordent')],
      ['trill',tr('颤音','Trill')],['tremolo',tr('轮指','Tremolo picking')],['roll',tr('滚奏','Roll')],
      ['slide',tr('吉他 · 滑音','Guitar · slide')],['bend',tr('吉他 · 推弦','Guitar · bend')],['vibrato',tr('吉他 · 揉弦','Guitar · vibrato')],
      ['bow',tr('弦乐 · 连弓','Strings · slur')],['staccato',tr('弦乐 · 断奏','Strings · staccato')],
      ['mute',tr('吉他 · 闷音','Guitar · muted')],['harmonic',tr('吉他 · 泛音','Guitar · harmonics')],
      ['pizz',tr('弦乐 · 拨奏','Strings · pizzicato')],['ensemble',tr('弦乐 · 震音','Strings · tremolo')],
      ['custom',tr('自定义 MIDI','Custom MIDI')]
    ];
    const presets=library(),partList=p.tracks.map((part,i)=>[i,(i+1)+' · '+displayTrackName(part)]);
    const body='<div class="techFields three">'+label(tr('音轨','Track'),select('techPart',partList))+label(tr('范围','Range'),select('techScope',[]))+
      label(tr('奏法','Articulation'),select('techMode',[]))+'</div>'+
      '<div class="row techHead"><strong id="techTrack" translate="no"></strong><span class="spacer"></span><output id="techCount"></output></div>'+
      '<canvas id="techPlot" aria-label="'+tr('按键与控制器事件预览','Notes and MIDI controllers')+'"></canvas>'+
      '<div id="techFields" class="techFields"></div><small id="techSupport"></small><small id="techCaution"></small>';
    const ui=panel(tr('乐器演奏法','Articulations'),body,tr('应用','Apply'));
    const canvas=$('techPlot'),scope=$('techScope'),mode=$('techMode'),fields=$('techFields');
    let proposal=null,frame=0;
    const descriptions={
      legato:tr('连接相邻声部，保留长停顿与同音重击。','Join nearby voices, retaining rests and repeated attacks.'),
      bow:tr('相邻音略微重叠，减轻续弓起音。','A small overlap and softer attacks connect adjacent notes.'),
      staccato:tr('缩短按键时间，踏板仍可延音。','Shortens key-down time. Pedals can still sustain the note.'),
      slide:tr('从目标音下方滑入。负值从上方滑入。','Glide up to the note. A negative value glides down.'),
      bend:tr('在指定时间内推至目标音程，抬键时恢复。','Bend to the target interval and restore at key-up.'),
      vibrato:tr('按实际速度写入渐入渐出的弯音。','Writes a time-based pitch oscillation with a soft entrance and exit.'),
      grace:tr('占用原音开头，时长不足时自动缩短。','Borrows time from the main note and scales to fit.'),
      mordent:tr('从主音到邻音再回到主音。','Main note, neighbor, then main note.'),
      trill:tr('在主音和邻音之间交替。','Alternates the original pitch with a neighbor.'),
      tremolo:tr('同音反复，交替轻重。','Repeats the pitch with alternating accents.'),
      roll:tr('同音快速交替，按原时值渐强。','Alternating strokes grow stronger over the original duration.'),
      custom:tr('抬键时恢复原曲线和音色。MIDI 编号从 0 开始。','Restores controls and program at key-up. MIDI numbers start at zero.')
    };
    function draw(){
      const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(2,devicePixelRatio||1);
      if(!w||!h)return;
      canvas.width=w*r;canvas.height=h*r;
      if(!proposal)return;
      const c=canvas.getContext('2d');c.scale(r,r);
      const {notes,originals,events}=proposal,bounds=Edits.bounds(notes);
      const start=bounds.start,end=Math.min(bounds.end,start+Math.max(4,s.clock.meter(start).bar*3));
      const scale=(w-24)/Math.max(.01,end-start),x=b=>12+(b-start)*scale;
      let lo=127,hi=0;
      for(const n of notes){
        if(n.startTime>=end)break;
        lo=Math.min(lo,n.midiNote);hi=Math.max(hi,n.midiNote);
      }
      const bottom=events.length?h*.54:h-25,row=Math.min(13,(bottom-8)/(hi-lo+1));
      const y=(bottom-(hi-lo+1)*row)/2;
      c.fillStyle='#ffffff0e';
      for(let k=Math.ceil(start);k<end;k+=Math.max(1,Math.ceil(20/scale)))c.fillRect(x(k),0,1,h);
      for(const list of [originals,notes])for(const n of list){
        if(n.startTime>=end)break;
        const ghost=list===originals;
        c.fillStyle=ghost?'#a4abbf':t.color;c.globalAlpha=ghost?.25:.42+n.velocity/240;
        c.fillRect(x(n.startTime),y+(hi-n.midiNote)*row+(ghost?0:row*.16),
          Math.max(1.5,(Project.events.keyUp(n)-n.startTime)*scale-1),Math.max(1,row*(ghost?.95:.66)));
        if(!events.length&&!ghost)c.fillRect(x(n.startTime),h-4,2,-n.velocity*18/127);
      }
      c.globalAlpha=1;
      if(!events.length)return;
      c.fillStyle='#ffffff16';c.fillRect(0,bottom,w,1);
      const lines=new Map();
      for(const e of events){
        if(e.beat>end+1e-8)break;
        if(e.type==='cc'&&[0,32,101,100,6,38,98,99].includes(e.number))continue;
        const kind=e.type==='cc'?'CC '+e.number:e.type==='program'?'PC':'PB';
        if(!lines.has(kind))lines.set(kind,[]);
        lines.get(kind).push(e);
      }
      let n=0;
      for(const [name,events] of lines){
        const color=['#c3afff','#7cdcc3','#f1b992','#a7c3ff'][n%4];
        c.lineWidth=1.6;c.strokeStyle=c.fillStyle=color;
        c.font='10px ui-monospace,monospace';c.fillText(name,12+n*45,h-5);
        c.beginPath();
        let last;
        for(const event of events){
          const f=event.type==='bend'?(event.value+8192)/16383:event.value/127;
          const top=bottom+4+(1-f)*(h-bottom-21);
          if(last!=null)c.lineTo(x(event.beat),last);
          c.lineTo(x(event.beat),top);last=top;
        }
        c.stroke();n++;
      }
    }
    function support(data){
      const track=data.t,first=data.notes[0],state=data.playback.at(first.startTime,first.onOrder);
      const key=data.patchKey||s.resolve(track,state,Project.pitch(track,first.midiNote));
      const bank=audio.bankFor(key,track),preset=bank?.index.get(key);
      const native=!!T.actual[data.mode]&&bank===audio.builtin;
      const region=preset&&bank.match(preset,Project.pitch(track,first.midiNote),first.velocity)[0];
      const type=native?tr('SF2 预设','SF2 preset'):tr('标准 MIDI 近似','MIDI approximation');
      const details=region?(preset.name+' · '+region.sample.name):tr('此键无本地采样','No local sample for this key');
      const missing=[];
      if(region&&data.events.length){
        const controls=new Set(SFMod.rules(region).flatMap(m=>[m.src&255,m.aux&255]));
        if(data.events.some(e=>e.type==='bend')&&!controls.has(14))missing.push('PB');
        const cc=new Set(data.events.filter(e=>e.type==='cc').map(e=>e.number));
        for(const k of cc)if(![0,32,101,100,6,38,98,99,71,74,91,93,67].includes(k)&&!controls.has(128+k))missing.push('CC '+k);
      }
      $('techSupport').textContent=type+' · '+details+(missing.length?' · '+tr('未映射 ','Unmapped ')+missing.join(', '):'');
      const caution=[];
      if(data.events.length){
        caution.push(tr('控制器作用于整条 MIDI 通道','Controls affect the full MIDI channel'));
        if(data.shared)caution.push(data.shared+tr(' 条共用轨',' other tracks share it'));
        if(data.other)caution.push(data.other+tr(' 个其他音可能受影响',' other notes may change'));
        if(data.chords)caution.push(tr('重叠选音共用包络','Overlapping notes share an envelope'));
        if(data.touched)caution.push(tr('已有自动化会叠加','Existing automation remains active'));
      }
      const line=$('techCaution');line.textContent=caution.join(' · ');line.hidden=!caution.length;
      line.classList.toggle('risk',!!(data.shared||data.other||data.chords||data.touched));
    }
    function compute(){
      cancelAnimationFrame(frame);frame=0;ui.clear();proposal=null;
      $('techSupport').textContent='';$('techCaution').hidden=true;$('techCount').textContent='';
      const m=mode.value,config={};
      try{
        if(fields.querySelector('input:invalid'))throw Error('bounds');
        for(const a of fields.querySelectorAll('[data-option]'))config[a.dataset.option]=a.dataset.option==='program'?a.value:+a.value;
        if(['slide','bend'].includes(m)&&!config.cents)throw Error('bounds');
        if(['grace','trill','mordent'].includes(m)&&!config.interval)throw Error('bounds');
        const target=scope.value==='selected'?selection:new Set(t.notes.filter(n=>scope.value==='all'||n.startTime>=p.range.start&&n.startTime<p.range.end));
        proposal=T.plan(p,t,target,m,config);
        support(proposal);
        const {originals,notes,events}=proposal;
        $('techCount').textContent=originals.size+' → '+notes.length+tr(' 音',' notes')+(events.length?' · '+events.length+tr(' 事件',' events'):'');
        ui.message(descriptions[m]||tr('使用内置音库的真实音色，结束后恢复原音色。','Uses the actual bundled preset, then restores the original program.'));
      }catch(e){ui.message(err(e),true);proposal=null;}
      draw();
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(compute);}
    function build(){
      const m=mode.value;
      const param=(key,name,val,min,max)=>label(name,input('art'+key,val,min,max).replace('<input ','<input data-option="'+key+'" '));
      const interval=param('interval',tr('邻音 · 半音','Interval · st'),m==='grace'?-1:1,-12,12);
      const rate=param('rate',tr('每秒击数','Notes per sec'),m==='roll'?16:10,2,32);
      const timing=param('ms',tr('单音','Note')+' · ms',50,10,300);
      const slur=param('gap',tr('最大间隙','Max gap')+' · ms',m==='bow'?250:150,0,1000)+param('overlap',tr('重叠','Overlap')+' · ms',m==='bow'?48:12,0,120);
      const bend=param('cents',tr('音程 · 音分','Shift · cents'),200,-1200,1200)+param('rise',tr('滑动时长','Rise')+' %',m==='slide'?35:55,5,95);
      const options={grace:interval+timing,mordent:interval+timing,trill:interval+rate,roll:rate,tremolo:rate,
        legato:slur,bow:slur,slide:bend,bend,staccato:param('length',tr('时值','Length')+' %',43,5,100),
        vibrato:param('depth',tr('幅度 · 音分','Depth · cents'),28,1,120)+param('hz',tr('速率','Rate')+' · Hz',6,2,10)};
      fields.classList.toggle('custom',m==='custom');
      if(m==='custom'){
        const bank=fontFor(t.patch,t);
        const programs=[['',tr('沿用音色','Keep program')]];
        for(const a of bank?.presets||[])if(!a.key.startsWith('128:')&&+a.key.split(':')[0]<=16383&&+a.key.split(':')[1]<128)programs.push([a.key,a.key+' · '+a.name]);
        const ccs=[[-1,tr('不写入','None')]];
        for(let i=2;i<120;i++)if(![6,32,38,64,66,96,97,98,99,100,101].includes(i))ccs.push([i,'CC '+i+' '+I18n.t(MidiEvents.ccNames[i]||'')]);
        fields.innerHTML=label(tr('预设','Preset'),select('techPreset',[['new',tr('自定','Custom')],...presets.map((o,i)=>[i,o.name])]))+
          label(tr('切换音色','Program'),select('artprogram',programs).replace('<select ','<select data-option="program" '))+
          label(tr('控制器','Controller'),select('artcc',ccs).replace('<select ','<select data-option="cc" '))+
          param('from',tr('起始值','From'),84,0,127)+param('to',tr('目标值','To'),114,0,127)+
          param('bend',tr('推弦 · 音分','Bend · cents'),0,-1200,1200)+param('mod',tr('调制 · −1 关闭','Mod · −1 off'),-1,-1,127)+
          '<div class="techPresetRow">'+checkbox('techKeep',tr('应用时保存','Save on apply'))+'<input id="techName" maxlength="40" placeholder="'+tr('预设名称','Preset name')+'"></div>';
        $('artcc').value=11;
        $('techName').setAttribute('aria-label',tr('预设名称','Preset name'));
        $('techName').oninput=()=>{$('techKeep').checked=!!$('techName').value.trim();};
        $('techPreset').onchange=()=>{
          const cfg=presets[+$('techPreset').value]||{name:'',cc:11,from:84,to:114,bend:0,mod:-1,program:''};
          if(cfg.program&&!programs.some(([k])=>k===cfg.program))$('artprogram').add(new Option(cfg.program+' · MIDI',cfg.program));
          for(const a of fields.querySelectorAll('[data-option]'))a.value=cfg[a.dataset.option];
          $('techName').value=cfg.name;$('techKeep').checked=false;compute();
        };
      }else fields.innerHTML=options[m]||'';
      compute();Motion.reveal?.(fields);
    }
    function loadTrack(){
      t=p.tracks[+$('techPart').value];setTrack(t);
      scope.replaceChildren();mode.replaceChildren();
      if(t.notes.some(n=>selection.has(n)))scope.add(new Option(tr('此轨所选','Selection here'),'selected'));
      if(p.range)scope.add(new Option('A–B','loop'));
      scope.add(new Option(tr('整轨','Whole track'),'all'));
      const builtin=fontFor(t.patch,t)===audio.builtin;
      for(const [k,text] of modes){
        if(T.kit(t)&&!['staccato','roll','tremolo'].includes(k))continue;
        if(T.actual[k]&&(!builtin||!audio.builtin?.index.has(T.actual[k])))continue;
        mode.add(new Option(text,k));
      }
      build();
    }
    $('techPart').value=p.tracks.indexOf(t);$('techPart').onchange=loadTrack;
    mode.onchange=build;scope.onchange=compute;
    fields.oninput=schedule;fields.onchange=compute;
    ui.play.onclick=()=>{
      if(frame)compute();if(!proposal)return;
      ui.preview(done=>{
        const {notes,playback}=proposal,b=Edits.bounds(notes);
        return auditionRows(notes.map(n=>({n,t})),b.start,b.end,false,null,done,new Map([[t,playback]]));
      });
    };
    ui.save.onclick=()=>{
      if(frame)compute();if(!proposal)return;
      try{
        let preset;
        if(mode.value==='custom'&&$('techKeep').checked){
          const o={name:$('techName').value};
          for(const a of fields.querySelectorAll('[data-option]'))o[a.dataset.option]=a.dataset.option==='program'?a.value:+a.value;
          preset=T.presets([o])[0];
        }
        ui.clear();T.apply(s,proposal,preset);
        if(preset)try{localStorage.setItem(storeKey,JSON.stringify(T.mergePreset(presets,preset)));}
        catch{toast(tr('预设已保存在工程中，本机储存不可用。','Preset saved in the project. Local storage unavailable.'));}
        dialog.close();roll.focusTrack(t);
      }catch(e){ui.message(err(e),true);}
    };
    const observer=new ResizeObserver(draw);observer.observe(canvas);
    disposeModal(canvas,()=>{observer.disconnect();cancelAnimationFrame(frame);});
    loadTrack();
  }
  return {open,response,drumEditor};
})();
