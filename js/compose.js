'use strict';

// Shared by the note and drum editors. A small lookahead keeps previews local,
// interruptible, and separate from recording, song position and MIDI Output.
function auditionRows(rows,from,to,repeat,progress,ended,curves=s.playbackLanes,maxDuration=16,map=s.clock,playback=false){
  if(s.running)s.stop(false);
  const ctx=audio.start(),base=map.seconds(from);
  const span=map.seconds(to)-base;
  const length=Math.max(.03,Math.min(span,repeat?3600:maxDuration));
  const stream=playback && !!audio.advanceAutomation && !ctx.startRendering;
  const limit=length<span?map.beat(base+length):to;
  const events=rows.filter(({n})=>!n.muted && n.velocity>0 && n.startTime<to &&
    (n.startTime>=from || playback && n.endTime>from))
    .map(({t,n})=>{
      const end=Math.min(curves.get(t)?.soundingEnd(n)??n.endTime,to);
      const start=Math.max(n.startTime,from),time=map.seconds(start);
      const elapsed=start>n.startTime?time-map.seconds(n.startTime):0;
      return {t,n,start,end,elapsed,at:time-base,len:map.seconds(end)-time};
    })
    .filter(e=>e.at<length && e.len>0).sort((a,b)=>a.at-b.at);
  let epoch=ctx.currentTime+.024,next=0,raf,timer,stopped=false,first=epoch;
  const held=new Set();
  function stop(){
    if(stopped)return;
    stopped=true;clearInterval(timer);cancelAnimationFrame(raf);
    for(const e of held)e.release();
    held.clear();ended?.();
  }
  function tick(){
    const now=ctx.currentTime;
    let budget;
    for(const e of held)if(e.until<now)held.delete(e);
    while(!stopped){
      while(next<events.length && epoch+events[next].at<now+.1){
        const {t,n,at,len,start,end,elapsed}=events[next++],when=epoch+at;
        if(when+len<=now)continue;
        const duration=Math.min(len,epoch+length-when);
        // Audition the preview's own score and clock. A natural release
        // still hears the same controls as a note in the main transport.
        const lane=curves.get(t);
        const automation=playback?s.voiceExpression(lane,n,null,start,end,map.seconds,stream):
          lane?.expression(start,end,map.seconds,n);
        if(playback)s.releaseExpression(automation,t,n,lane,start,end,map.seconds,limit,stream);
        const history=elapsed>0 && s.resumeHistory(automation,t,n,lane,start,map.seconds,budget??={left:2048});
        const program=s.resolve(t,automation?.initial,Project.pitch(t,n.midiNote));
        const release=audio.play(t,n.midiNote,n.velocity,Math.max(now,when),duration,playback,null,automation,program,elapsed,history);
        held.add({release,until:when+duration});
      }
      if(!repeat || epoch+length>=now+.1)break;
      epoch+=length;next=0;
    }
    if(stream)audio.advanceAutomation(now,now+.1);
    if(!repeat && now>epoch+length+.05)stop();
  }
  function draw(){
    const elapsed=Math.max(0,ctx.currentTime-first);
    progress?.(map.beat(base+(repeat?elapsed%length:Math.min(length,elapsed))));
    if(!stopped)raf=requestAnimationFrame(draw);
  }
  timer=setInterval(tick,24);tick();draw();
  return stop;
}

function disposeModal(root,cleanup){
  const observer=new MutationObserver(()=>{
    if(!dialog.open || !root.isConnected){observer.disconnect();cleanup();}
  });
  observer.observe(dialog,{attributes:true,attributeFilter:['open'],childList:true});
}

const Compose=(()=>{
  const keyName=MidiEvents.keyName;
  const keyList=()=>[...$('keyChoice').options].map(o=>[o.value,o.textContent]);
  function open(op='quantize'){
    if(s.recording || roll.down)return;
    const chosen=!!s.selected.size;
    const source=[...(chosen?s.selected:s.current.notes)].map(n=>({n,t:s.owners.get(n)}));
    if(!source.length)return toast('先写入音符，或在其他轨道上选择音符');
    const {lo,hi}=Creative.span(source);
    const div=['division','每拍等分',[1,2,3,4,6,8,12,16].map(n=>[n,n+' 等分']),s.division>1 && [2,3,4,6,8].includes(s.division)?s.division:4];
    const both=[['up','上行'],['down','下行']];
    const fields={
      quantize:['量化与摇摆',[div,['strength','量化强度',0,100,85,'%'],['swing','摇摆',50,75,50,'%'],['ends','音尾',[[0,'保留原时长'],[1,'同时量化']],0]],'50% 为均分，增加摇摆会推迟每对网格中的第二拍。'],
      human:['人性化',[['time','时间偏移',0,80,12,' ms'],['amount','力度偏移',0,32,6,'']],'在正负范围内微调，时间按各段的实际速度计算。'],
      dynamics:['力度压缩与扩展',[['spread','动态范围',0,200,65,'%'],['pivot','中心力度',1,127,72],['offset','整体偏移',-64,64,0],['min','最低力度',1,127,1],['max','最高力度',1,127,127]],'100% 保持原动态。低于 100% 时强弱更接近，高于它时强弱对比更大。'],
      ramp:['力度渐变',[['from','起点',1,127,40],['to','终点',1,127,108],['curve','形状',[[1,'直线'],[2,'先慢后快'],[.5,'先快后慢']],1]],'按音符的起点改变力度，同一拍上的音符保持相同力度。'],
      strum:['扫弦',[['direction','方向',[...both,['alternate','交替']],'up'],['delay','相邻间隔',0,130,26,' ms'],['delta','每音力度变化',-12,12,-3],['tolerance','和弦容差',0,Math.max(1,Math.ceil(s.p.ppq/4)),Math.round(s.p.ppq/40),' ticks']],'同轨中接近同时起音的音符组成一组，逐个错开。'],
      arp:['琶音',[div,['direction','方向',[...both,['bounce','往返']],'up'],['gate','发音长度',10,100,83,'%'],['octaves','八度数',1,4,1],['tolerance','和弦容差',0,Math.max(1,Math.ceil(s.p.ppq/4)),Math.round(s.p.ppq/40),' ticks']],'在每组和弦原有的时间内，按选定顺序交替发声。'],
      legato:['连奏',[['gap','提前抬键',0,Math.max(1,Math.ceil(s.p.ppq/4)),0,' ticks']],'同轨同时起音的音符延伸或缩短到下一组起点。最后一组保留原时长。'],
      cleanup:['整理重叠',[],'同轨同音高的重复音合为一枚，保留较大力度和较长时值。相邻音的抬键时间截到下一次起音。'],
      reverse:['时间反转',[],'按所选音符的时间范围左右翻转，保留每个音符的时长。'],
      mirror:['音高镜像',[['pivot','中心音',0,127,Math.round((lo+hi)/2)]],'围绕中心音上下翻转，超出的部分限制到 MIDI 音域。'],
      scale:['对齐调内音',[['key','参考调性',keyList(),s.key],['direction','等距时',[[1,'向上'],[-1,'向下']],1]],'将调外音移到相邻调内音。跳过鼓组并保留工程调性。']
    };
    modal('音符处理','<div class="row" id="opHead"><select id="operation" aria-label="处理方式"></select><div class="spacer"></div>'+
      '<small id="opSource"></small></div><div id="opPlot"><canvas aria-label="原始与处理后音符预览"></canvas><i hidden></i></div>'+
      '<div id="opLegend" class="row"><small>灰色 · 原音符</small><span class="spacer"></span><output></output></div>'+
      '<div id="opFields"></div><p id="opNote"></p><div class="buttons"><button id="opPlay">'+icon('play')+' 试听</button>'+
      '<button id="opReroll">换一组</button><div class="spacer"></div><button id="opCancel">取消</button>'+
      '<button id="opApply" class="primary">应用</button></div>',true);
    dialog.classList.add('transformEditor');
    const select=$('operation'),controls=$('opFields'),plot=$('opPlot'),canvas=plot.firstElementChild,head=plot.lastElementChild;
    const play=$('opPlay'),apply=$('opApply'),message=$('opNote'),count=$('opLegend').lastElementChild;
    let rows,seed=Math.random()*1e4,stop,frame,range;
    for(const [key,[title]] of Object.entries(fields))select.add(new Option(title,key));
    $('opSource').translate=false;
    $('opSource').textContent=(chosen?I18n.t('选区'):displayTrackName(s.current))+' · '+I18n.t(source.length+' 音');
    function draw(){
      if(!rows?.length)return;
      const a=Creative.span(source),b=Creative.span(rows);
      const start=Math.min(a.start,b.start),end=Math.max(a.end,b.end),min=Math.min(a.lo,b.lo),max=Math.max(a.hi,b.hi);
      const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
      if(!w||!h)return;
      canvas.width=w*dpr;canvas.height=h*dpr;
      const c=canvas.getContext('2d');c.scale(dpr,dpr);
      const unit=(w-24)/Math.max(.001,end-start),row=Math.min(17,(h-38)/(max-min+1));
      range={start,end,unit};
      const from=12+(h-38-row*(max-min+1))*.5;
      c.fillStyle='#ffffff0e';
      for(let i=Math.ceil(start);i<end;i+=Math.max(1,Math.ceil(8/unit)))c.fillRect(12+(i-start)*unit,0,1,h);
      for(const [data,ghost] of [[source,true],[rows,false]])for(const {n,t} of data){
        const x=12+(n.startTime-start)*unit,y=from+(max-n.midiNote)*row;
        const length=Math.max(1,(Creative.up(n)-n.startTime)*unit-1);
        c.fillStyle=ghost?'#aaadbf':t.color;
        c.globalAlpha=ghost?.29:n.muted?.12:.28+.72*n.velocity/127;
        c.fillRect(x,y+(ghost?0:row*.18),length,Math.max(1,row*(ghost?.92:.62)));
        c.fillRect(x,h-2,ghost?3:2,-n.velocity*20/127);
      }
    }
    function compute(){
      cancelAnimationFrame(frame);frame=0;stop?.();
      const options={seed};
      for(const input of controls.querySelectorAll('[name]')){
        options[input.name]=Number.isFinite(+input.value)?+input.value:input.value;
      }
      try{
        rows=Creative.transform(source,select.value,options,s.p);
        apply.disabled=play.disabled=!rows.length;
        count.textContent='处理后 · '+rows.length+' 音';
        message.textContent=fields[select.value][2];message.classList.remove('warn');draw();
      }catch(error){
        rows=[];message.textContent=error.message;message.classList.add('warn');
        count.textContent='';apply.disabled=play.disabled=true;
      }
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(compute);}
    function change(){
      const name=select.value;
      controls.replaceChildren();
      $('opReroll').hidden=name!=='human';
      for(const [k,label,low,high,initial,suffix] of fields[name][1]){
        const wrap=document.createElement('label');
        wrap.textContent=label;
        if(Array.isArray(low)){
          const choice=document.createElement('select');choice.name=k;
          for(const [id,text] of low)choice.add(new Option(text,id));
          choice.value=high;choice.onchange=compute;wrap.append(choice);
        }else{
          const input=document.createElement('input'),value=document.createElement('output');
          Object.assign(input,{name:k,type:'range',min:low,max:high,step:1,value:initial});
          const update=()=>{value.textContent=name==='mirror'?Project.noteName(+input.value):input.value+(suffix||'');};
          update();input.oninput=()=>{update();schedule();};
          wrap.append(input,value);
        }
        controls.append(wrap);
      }
      if(Motion.enabled())controls.animate([{opacity:.3,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:160});
      compute();
    }
    play.onclick=()=>{
      if(stop){stop();return;}
      if(frame)compute();
      if(!rows?.length)return;
      play.innerHTML=icon('stop')+' 停止';head.hidden=false;
      stop=auditionRows(rows,range.start,range.end,false,
        b=>{head.style.left=12+(b-range.start)*range.unit+'px';},
        ()=>{stop=null;head.hidden=true;play.innerHTML=icon('play')+' 试听';});
    };
    apply.onclick=()=>{
      if(frame)compute();
      if(!rows?.length)return;
      stop?.();dialog.close();
      Creative.apply(s,source,rows);roll.focusTrack(s.current);
      toast(fields[select.value][0]+' · '+rows.length+' 音，可撤销');
    };
    $('opCancel').onclick=()=>dialog.close();
    $('opReroll').onclick=()=>{seed=Math.random()*1e4;compute();};
    select.value=op;select.onchange=change;
    const observer=new ResizeObserver(draw);observer.observe(canvas);
    disposeModal(plot,()=>{observer.disconnect();cancelAnimationFrame(frame);stop?.();});
    change();
  }
  function pitchMenu(el){
    popup(el,[
      ['高亮调内音',()=>roll.setPitchView('highlight',!roll.highlight),roll.highlight?'✓':''],
      ['画笔和拖动吸附调内音',()=>roll.setPitchView('scaleLock',!roll.scaleLock),roll.scaleLock?'✓':'Alt 暂停'],
      ['只看已用音高',()=>roll.setPitchView('fold',!roll.fold),roll.fold?'✓':''],
      ['对齐调内音…',()=>open('scale'),keyName(s.key)],
      ['工程调性…',()=>Lanes.edit('signature',s.p,{},applied=>{
        if(applied)roll.setPitchView('highlight',true);
      }),keyName(s.p.key)],
      ['插入调号…',()=>Lanes.edit('signature',null,{beat:s.beat}),'播放头']
    ]);
  }
  return {open,pitchMenu};
})();
