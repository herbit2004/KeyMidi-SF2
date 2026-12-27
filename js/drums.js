'use strict';

// Work on a private copy so an audition never replaces a take. Stored notes
// retain microtiming, duration, release velocity and pedal data until edited.
const Drums=(()=>{
  function open(track=s.current){
    if(s.recording || roll.down)return;
    const bank=fontFor(track.patch,track),preset=patchFor(track.patch,track);
    if(!preset)return toast('请先关联可用的音色库');
    const matrix=new Map();
    for(const r of preset.regions){
      const low=Math.max(0,r.lo-track.transpose),high=Math.min(127,r.hi-track.transpose);
      for(let k=low;k<=high;k++){
        if(!matrix.has(k))matrix.set(k,[]);
        matrix.get(k).push(r);
      }
    }
    // Keyed SFX can use a different GM instrument for each row, including
    // pitches above the range of a conventional General MIDI drum kit.
    const effects=new Set(),hint=s.filePlayback?.initial.get(track);
    const kit=hint?.kit??Project.events.kit(track),request=hint?.patch??track.patch;
    if(bank===audio.builtin && kit && Project.events.keyedEffects(request)){
      for(let p=0;p<128;p++){
        const pitch=Project.pitch(track,p),key=audio.localPatch(request,track,pitch,hint?.kit);
        if(key===preset.key)continue;
        const layers=bank.index.get(key)?.regions.filter(r=>pitch>=r.lo&&pitch<=r.hi);
        if(layers?.length){matrix.set(p,layers);effects.add(p);}
      }
    }
    if(!matrix.size)return toast('这个预设在当前移调下没有可用采样');
    let notes=track.notes.map(n=>({...n})),added=new Set();
    const originals=s.pressureState&&new Map(notes.map((n,i)=>[n,track.notes[i]]));
    const divs=[1,2,3,4,6,8];
    let division=4,from=s.clock.locate(s.beat).start,end,step,steps,all=false,grid=[],byPitch;
    let tickId,frame,first,seq,previous=-1,stroke=null,offs=new Set();
    const map=s.clock;
    const common=new Set([36,38,39,42,46,45,48,49,51]);
    const named={35:'大鼓',36:'底鼓',37:'边击',38:'军鼓',39:'拍手',40:'电军鼓',41:'低筒鼓',42:'闭镲',43:'中低筒鼓',44:'踏镲',45:'低嗵鼓',46:'开镲',47:'中嗵鼓',48:'高嗵鼓',49:'强音镲',51:'叮叮镲'};
    const brushes=bank===audio.builtin && preset.key==='128:40';
    const swirl=p=>brushes && Project.pitch(track,p)===40;
    if(brushes){
      Object.assign(named,{38:'高音刷击',39:'低音刷击',40:'画圈刷奏'});
      common.add(40);
    }
    modal('鼓组步进','<div class="row stepTools"><button id="stepBack" title="上一小节">‹</button><output id="stepBar"></output>'+
      '<button id="stepNext" title="下一小节">›</button><select id="subdivision" aria-label="每拍步数"></select>'+
      '<button id="stepRows">全部鼓件</button><button id="stepBrush" aria-pressed="false" title="轻触切换，滑动滚动。开启连画后滑动可一次写入多个鼓点。">连画</button><button id="stepExpand" aria-expanded="false" aria-controls="stepAdvanced">高级步进</button><span class="spacer"></span><small id="stepBank" translate="no"></small></div>'+
      '<div id="stepAdvanced" hidden></div><div id="drumGrid" translate="no"></div><div class="stepFoot row"><small id="stepReadout" translate="no"></small><button id="stepClear">清空本小节</button></div>'+
      '<div class="buttons"><button id="stepPlay">'+icon('play')+' 循环试听</button><span class="spacer"></span>'+
      '<button id="stepCancel">取消</button><button id="stepSave" class="primary">应用</button></div>',true);
    dialog.classList.add('stepEditor');
    const root=$('drumGrid'),play=$('stepPlay'),readout=$('stepReadout');
    for(const num of divs)$('subdivision').add(new Option('每拍 '+num+' 步',num));
    $('subdivision').value=division;
    $('stepBank').textContent=displayTrackName(track);
    const name=p=>{
      const pitch=Project.pitch(track,p);
      if(bank===audio.builtin && kit && !effects.has(p) && named[pitch])return I18n.t(named[pitch]);
      return matrix.get(p)?.[0].sample.name || Project.noteName(p);
    };
    // Cache the per-row SF2 labels and per-column step labels. A grid
    // may contain thousands of cells, and sample names are user data.
    const labels=new Map(),columns=[];
    function desc(p){
      if(!labels.has(p)){
        const pitch=Project.pitch(track,p);
        const text=brushes && pitch>=38 && pitch<=40?name(p):[...new Set((matrix.get(p)||[]).map(r=>r.sample.name))].join(' / ');
        labels.set(p,Project.noteName(p)+' · '+text+(swirl(p)?' · '+I18n.t('默认两拍一圈，音符时值决定圈长'):''));
      }
      return labels.get(p);
    }
    const cellId=(p,i)=>p+'/'+i;
    const anchor=n=>Math.max(0,Technique.anchor(n));
    const within=n=>anchor(n)>=from-1e-8 && anchor(n)<end-1e-8;
    const advanced=TechniqueUI.drumEditor((cell,on)=>write(cell,on,null,true));
    function index(){
      byPitch=new Map();
      for(const n of notes)if(within(n)){
        const pos=(anchor(n)-from)/step,i=bound(n.stroke?Math.floor(pos+1e-7):Math.round(pos),0,steps-1);
        const key=cellId(n.midiNote,i);
        if(!byPitch.has(key))byPitch.set(key,[]);
        byPitch.get(key).push(n);
      }
    }
    function label(){
      readout.textContent=I18n.t('点击或拖动写入、擦除 · 滚轮调力度 · Shift 重音 · '+notes.filter(within).length+' 音');
    }
    const level=(p,v)=>{
      const regions=matrix.get(p)||[];
      const r=regions.find(r=>r.soft<=v && r.hard>=v)||regions[0];
      return r?bound(v,Math.max(1,r.soft),Math.min(127,r.hard)):v;
    };
    const circleEnd=start=>Math.min(end,start+2*division*step);
    const seconds=n=>map.seconds(n.endTime)-map.seconds(n.startTime);
    let preview;
    function stopPreview(){preview?.();preview=null;}
    function sound(p,vel,n,when,beat){
      let len=.22;
      if(swirl(p)){
        len=n?seconds(n):map.seconds(circleEnd(from))-map.seconds(from);
        if(when==null)stopPreview();
        else len=Math.min(len,map.seconds(end)-map.seconds(beat));
      }else if(when!=null)len=Math.min(.6,seconds(n));
      const off=s.preview(track,{midiNote:p,velocity:vel,startTime:n?.startTime??beat??from,onOrder:n?.onOrder},len,when);
      if(when!=null)offs.add({off,until:when+len});
      else if(swirl(p))preview=off;
    }
    function cellPaint(el){
      const p=+el.dataset.pitch,i=+el.dataset.step;
      const hits=byPitch.get(cellId(p,i)),v=hits?.[0]?.velocity||0;
      el.classList.toggle('hit',!!hits?.length);
      el.style.setProperty('--vel',Math.max(.12,v/127).toFixed(2));
      el.setAttribute('aria-pressed',!!hits?.length);
      el.title=desc(p)+' · '+columns[i]+(hits?.length?' · '+I18n.t('力度')+' '+v+(hits.length>1?' · '+I18n.t(hits.length+' 音'):''):'');
      advanced.paint(el,hits);
      el.setAttribute('aria-label',el.title);
    }
    // A circle occupies more than one grid cell. Show its span without
    // introducing extra attacks or extra targets when dragging across it.
    function paintSweeps(){
      if(!brushes)return;
      const cells=root.querySelectorAll('.stepCell[data-pitch="'+(40-track.transpose)+'"]');
      if(!cells.length)return;
      const active=new Int32Array(steps+1);
      for(const n of notes){
        if(!swirl(n.midiNote) || n.muted || n.endTime<=from || n.startTime>=end)continue;
        const a=Math.max(0,Math.round((anchor(n)-from)/step));
        const z=Math.min(steps,Math.ceil((n.endTime-from)/step-1e-8));
        if(a<z){active[a]++;active[z]--;}
      }
      let held=0;
      cells.forEach((el,i)=>el.classList.toggle('sweep',(held+=active[i])>0));
    }
    function render(){
      advanced.focus(null);
      const m=map.meter(from);
      end=Math.min(m.until,from+m.bar);step=m.unit/division;
      steps=Math.max(1,Math.ceil((end-from)/step-1e-7));
      $('stepBar').textContent='第 '+map.locate(from).bar+' 小节 · '+m.beatsPerMeasure+'/'+m.denominator;
      $('stepBack').disabled=from<=0;
      $('stepRows').textContent=all?'常用鼓件':'全部鼓件';
      const used=new Set(notes.filter(within).map(n=>n.midiNote));
      const pitches=[...new Set([...matrix.keys(),...used])].filter(p=>all||used.has(p)||common.has(Project.pitch(track,p)));
      if(!pitches.length)pitches.push(...[...matrix.keys()].slice(0,14));
      // Keep unusually large time signatures usable without blocking the UI.
      if(steps*pitches.length>20000 || steps>512){
        division=Math.max(1,Math.floor(Math.min(512,20000/pitches.length)/(m.beatsPerMeasure||4)));
        division=divs.filter(n=>n<=division).at(-1)||1;
        $('subdivision').value=division;step=m.unit/division;steps=Math.ceil((end-from)/step-1e-7);
      }
      index();label();previous=-1;grid=Array.from({length:steps},()=>[]);
      const content=document.createElement('div');
      content.className='steps';
      content.style.gridTemplateColumns='var(--name) repeat('+steps+',minmax(26px,1fr))';
      content.style.setProperty('--kit',track.color);
      const title=document.createElement('b');title.textContent=I18n.t('音高 · 采样');content.append(title);
      for(let i=0;i<steps;i++){
        columns[i]=I18n.t('第 '+(i+1)+' 步');
        const header=document.createElement('small');header.textContent=i%division?i+1:'● '+(i+1);
        if(i%division===0)header.className='strong';
        content.append(header);grid[i].push(header);
      }
      for(const p of pitches){
        const b=document.createElement('button');b.className='rowSound';b.title=desc(p);
        b.innerHTML='<small>'+Project.noteName(p)+'</small><span>'+esc(name(p))+'</span>';
        b.onclick=()=>sound(p,level(p,s.velocity));content.append(b);
        for(let i=0;i<steps;i++){
          const cell=document.createElement('button');
          cell.className='stepCell'+(i%division===0?' strong':'');
          cell.dataset.pitch=p;cell.dataset.step=i;
          cellPaint(cell);grid[i].push(cell);
          cell.onclick=e=>{
            if(e.detail!==0&&!(e.pointerType==='touch'&&!root.classList.contains('painting')))return;
            if(inspect(cell,e))return;
            write(cell,!byPitch.has(cellId(p,i))||e.shiftKey,e.shiftKey?122:s.velocity);
          };
          content.append(cell);
        }
      }
      root.replaceChildren(content);paintSweeps();
    }
    function inspect(cell,e){
      const pitch=+cell.dataset.pitch,i=+cell.dataset.step,hits=byPitch.get(cellId(pitch,i));
      if(!advanced.open||!hits||swirl(pitch)||e.shiftKey||e.altKey)return false;
      advanced.focus(cell,hits,true);
      if(!tickId)auditionStep(hits,from+i*step);
      return true;
    }
    function auditionStep(hits,at){
      const now=audio.start().currentTime;
      for(const ref of offs)if(ref.until<=now)offs.delete(ref);
      for(const n of hits)if(!n.muted&&n.velocity>0){
        const delta=n.stroke?Math.max(0,map.seconds(n.startTime)-map.seconds(at)):0;
        sound(n.midiNote,n.velocity,n,now+delta,n.startTime);
      }
    }
    function write(cell,on,velocity,replace=false,adjust=false){
      const p=+cell.dataset.pitch,i=+cell.dataset.step,key=cellId(p,i),hits=byPitch.get(key)||[];
      const v=level(p,bound(velocity??s.velocity,1,127));
      const old=hits[0]?.stroke;
      if(on&&!swirl(p)&&(advanced.open||old)){
        if(!matrix.has(p))return;
        const cfg=adjust&&old?{...old}:advanced.open?advanced.read():{...old};
        if(!cfg)return;
        if(adjust||stroke?.accent)cfg.velocity=v;
        const at=from+i*step,remove=new Set(hits);
        const fresh=Technique.hits(map,p,at,Math.min(end,at+step),cfg,level);
        notes=notes.filter(n=>!remove.has(n));notes.push(...fresh);
        fresh.forEach(n=>added.add(n));byPitch.set(key,fresh);
        if(advanced.open)advanced.focus(cell,fresh,adjust);
        if(!tickId)auditionStep(fresh,at);
      }else if(!on){
        if(replace)advanced.focus(null);
        const remove=new Set(hits);notes=notes.filter(n=>!remove.has(n));byPitch.delete(key);
      }else{
        if(!matrix.has(p))return;
        if(!hits.length){
          const startTime=from+i*step;
          let endTime=Math.min(end,startTime+Math.min(.25,step*.83));
          if(swirl(p)){
            // Use notated beats at every resolution, including reverse drags.
            if(stroke?.circle!=null && Math.abs(i-stroke.circle)<2*division)return;
            endTime=circleEnd(startTime);
            for(const n of notes)if(n.midiNote===p && n.endTime>startTime+1e-8){
              if(n.startTime<=startTime+1e-8)return;
              endTime=Math.min(endTime,n.startTime);
            }
          }
          const n={midiNote:p,velocity:v,startTime,endTime};
          notes.push(n);added.add(n);byPitch.set(key,[n]);
        }else for(const n of hits){n.velocity=v;delete n.muted;added.add(n);}
        if(swirl(p) && stroke)stroke.circle=i;
        if(!tickId)sound(p,v,byPitch.get(key)[0]);
      }
      cellPaint(cell);if(swirl(p))paintSweeps();
      readout.textContent=cell.title;
    }
    root.onpointerdown=e=>{
      const cell=e.target.closest('.stepCell');
      if(!cell || e.button!==0 || (e.pointerType==='touch' && !root.classList.contains('painting')))return;
      e.preventDefault();
      if(inspect(cell,e))return;
      if(e.isTrusted)root.setPointerCapture(e.pointerId);
      const on=!cell.classList.contains('hit') || e.shiftKey || e.altKey;
      stroke={id:e.pointerId,on,v:e.shiftKey?122:s.velocity,cell,accent:e.shiftKey};write(cell,on,stroke.v);
    };
    root.onpointermove=e=>{
      if(!stroke){
        const cell=e.target.closest('.stepCell');if(cell)readout.textContent=cell.title;
        return;
      }
      if(stroke.id!==e.pointerId)return;
      const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest('.stepCell');
      if(!cell || cell===stroke.cell || !root.contains(cell))return;
      write(cell,stroke.on,stroke.v);stroke.cell=cell;
    };
    root.onpointerup=root.onlostpointercapture=root.onpointercancel=()=>{stroke=null;label();};
    root.onpointerleave=label;
    root.addEventListener('wheel',e=>{
      const cell=e.target.closest('.stepCell.hit');
      if(!cell || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      e.preventDefault();
      const n=byPitch.get(cellId(+cell.dataset.pitch,+cell.dataset.step))[0];
      write(cell,true,(n.stroke?.velocity??n.velocity)-Math.sign(e.deltaY)*(e.shiftKey?1:5),false,true);
    },{passive:false});
    function mark(i){
      if(i===previous)return;
      for(const el of grid[previous]||[])el.classList.remove('now');
      for(const el of grid[i]||[])el.classList.add('now');
      previous=i;
    }
    function stop(){
      clearInterval(tickId);cancelAnimationFrame(frame);tickId=null;
      stopPreview();
      for(const v of offs)v.off();offs.clear();mark(-1);
      play.innerHTML=icon('play')+' 循环试听';active(play,false);
    }
    function start(){
      if(s.running)s.stop(false);
      stopPreview();
      const ctx=audio.start(),a=map.seconds(from),duration=map.seconds(end)-a;
      first=ctx.currentTime+.025;seq=0;
      const at=i=>first+Math.floor(i/steps)*duration+map.seconds(from+i%steps*step)-a;
      function queue(){
        const now=ctx.currentTime;
        for(const v of offs)if(v.until<=now)offs.delete(v);
        if(now-first>duration*(Math.floor(seq/steps)+1))seq=Math.floor((now-first)/duration)*steps;
        let count=0;
        while(at(seq)<now+.08 && count++<128){
          const i=seq%steps,when=at(seq++);
          if(when<now-.025)continue;
          for(const el of grid[i].slice(1)){
            for(const n of byPitch.get(cellId(+el.dataset.pitch,i))||[]){
              const offset=n.stroke?map.seconds(n.startTime)-map.seconds(from+i*step):0;
              if(!n.muted && n.velocity)sound(n.midiNote,n.velocity,n,when+offset,n.stroke?n.startTime:from+i*step);
            }
          }
        }
      }
      function paint(){
        const beat=map.beat(a+Math.max(0,ctx.currentTime-first)%duration);
        mark(bound(Math.floor((beat-from)/step),0,steps-1));
        frame=requestAnimationFrame(paint);
      }
      play.innerHTML=icon('stop')+' 停止';active(play,true);
      tickId=setInterval(queue,22);queue();paint();
    }
    play.onclick=()=>tickId?stop():start();
    function change(fn){const running=!!tickId;stop();fn();render();if(running)start();}
    $('stepBack').onclick=()=>change(()=>{from=map.locate(Math.max(0,from-1e-5)).start;});
    $('stepNext').onclick=()=>change(()=>{from=end;});
    $('subdivision').onchange=e=>change(()=>{division=+e.target.value;});
    $('stepBrush').onclick=()=>active($('stepBrush'),root.classList.toggle('painting'));
    $('stepRows').onclick=()=>change(()=>{all=!all;});
    $('stepClear').onclick=()=>change(()=>{notes=notes.filter(n=>!within(n));});
    $('stepCancel').onclick=()=>dialog.close();
    $('stepSave').onclick=()=>{
      stop();dialog.close();
      Edits.finishDraft(s,originals,notes);
      track.notes=notes.sort((a,b)=>a.startTime-b.startTime || a.midiNote-b.midiNote);
      track.visible=true;s.choose(s.p.tracks.indexOf(track));
      s.selected=new Set(notes.filter(n=>added.has(n)));
      s.commit();roll.focusTrack(track);
    };
    disposeModal(root,stop);render();
  }
  return {open};
})();
