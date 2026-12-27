'use strict';

// A lane is a view of the same discrete messages that go to the sampler,
// external devices and SMF. The ramp tool writes real intermediate values.
const Lanes=(()=>{
  const E=MidiEvents;
  const types=['velocity','cc','bend','pressure','poly','program','tempo','meter'];
  const range=type=>type==='bend'?[-8192,8191]:type==='tempo'?[20,300]:type==='meter'?[1,16]:[0,127];
  const defaults={7:127,10:64,11:127,74:64,71:64};
  let chosen={type:'velocity'};
  const custom=()=>chosen.type!=='velocity';
  const inside=(r,p)=>custom() && r.lane && p.y>=r.h-r.laneHeight;
  const owner=point=>s.automation.owners.get(point)||s.current;
  const timeType=type=>type==='tempo'||type==='meter';
  const array=type=>type==='tempo'?s.p.tempos:type==='meter'?s.p.meters:s.current.events;
  const activeTime=(type,at=s.beat)=>{const a=array(type);return a[E.upper(a,at)-1]||s.p;};
  const short=e=>e.type==='cc'?E.ccNames[e.number]||'CC '+e.number:e.type==='poly'?'按键 '+e.number:e.type==='program'?'音色':E.label(e);
  const tint=()=>chosen.type==='bend'?'#c2a5ff':chosen.type==='cc' && chosen.number===7?'#61e1ca':
    timeType(chosen.type)?'#efbf7a':s.current.color;
  const select=(type,number)=>{
    if(roll.down)roll.cancel();
    if(!$('stage').hidden)Stage.mode(false);
    if(Arrangement.visible())Arrangement.open(false);
    roll.hotEvent=null;roll.hover();
    chosen=number==null?{type}:{type,number};
    Motion.lane(roll,()=>{roll.lane=true;roll.resize();tools();});
  };
  function sync(){
    $('laneName').textContent=short(chosen);
    $('velocity').title=E.label(chosen)+' · 点击'+(roll.lane?'收起':'展开')+'，右键切换';
    $('velocity').setAttribute('aria-label',E.label(chosen));
    $('laneReading').hidden=!roll.lane || !custom();
    if(!roll.lane || !custom())$('curveDot').hidden=true;
  }
  function chooseCC(number){
    if(Number.isInteger(number)&&number>=0&&number<=127)return select('cc',number);
    ask('控制器编号','<label>CC 0–127<input type="number" name="n" value="'+(chosen.number??1)+'" min="0" max="127" required></label>',
      '展开',d=>select('cc',+d.get('n')));
  }
  function menu(anchor){
    const ids=new Map(),id=e=>e.type+'-'+(e.number??'');
    const events=s.automation.lanes.get(s.current)?.events||[];
    for(const e of events)ids.set(id(e),e);
    const entries=[],options=[],groups=[];
    const group=(label,detail='')=>groups.push([entries.length,label,detail]);
    const option=(type,number)=>{
      const e={type,number},current=id(e)===id(chosen);
      const used=type==='velocity'?s.current.notes.length:timeType(type)?array(type).length:ids.has(id(e));
      options.push({index:entries.length,e,current,used});
      entries.push([E.label(e),()=>select(type,number)]);
    };
    if(!s.recording)entries.push(CurvesPlus.entry(chosen),CurvesPlus.noteEntry());
    if(canRamp() && roll.lane && !s.recording){
      const at=s.beat;
      group(short(chosen)+' · 第 '+formatted(at)+' 拍');
      entries.push(['精确渐变…',()=>precise(at)]);
      if(chosen.type==='bend')entries.push(['弯音范围…',()=>bendRange(at),spanAt(at)]);
      entries.push(isTime()?['编辑速度…',()=>edit('tempo',activeTime('tempo',at))]:[resetName(),()=>resetAt(at),String(initial())]);
    }
    group(s.current.channel==null?'当前音轨':'通道 '+(s.current.channel+1),'有数据');
    option('velocity');option('bend');
    for(const n of [7,11,10,64,1])option('cc',n);
    option('program');
    group('演奏与音色');
    option('pressure');
    entries.push(['复音触后…',()=>ask('按键触后','<label>MIDI 音高<input type="number" min="0" max="127" step="1" name="n" value="'+(s.selected.values().next().value?.midiNote??60)+'" required></label>','展开',d=>select('poly',+d.get('n')))]);
    for(const n of [66,67,74,91,93])option('cc',n);
    entries.push(['其他 CC…',()=>chooseCC()]);
    const standard=new Set(options.map(x=>id(x.e)));
    const extra=new Map(ids);
    if(chosen.type==='poly'||chosen.type==='cc')extra.set(id(chosen),chosen);
    for(const key of standard)extra.delete(key);
    if(extra.size){
      group('其他控制器与按键');
      for(const e of extra.values())option(e.type,e.number);
    }
    group('整个工程');
    option('tempo');option('meter');
    if(!s.recording)entries.push(FeelUI.phraseEntry(),FeelUI.practiceEntry());
    entries.push(['变速与变拍列表',()=>list('time')],['MIDI 事件列表',()=>list()],ExpressionUI.controlEntry());
    popup(anchor,entries,el=>{
      el.className='curves';el.setAttribute('aria-label','控制曲线与 MIDI 事件');
      $('laneMenu').setAttribute('aria-expanded','true');
      const buttons=[...el.children];
      for(const {index,e,current,used} of options){
        const b=buttons[index];
        b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked',current);
        b.setAttribute('aria-label',E.label(e));
        b.classList.toggle('hasPoints',!!used);
        b.title=E.label(e)+(used?' · 已有数据':'');
        if(e.type==='cc' && E.ccNames[e.number]){
          b.innerHTML='<small>CC '+e.number+' </small><span>'+esc(E.ccNames[e.number])+'</span>';
        }else b.lastElementChild.remove();
      }
      for(const [index,label,detail] of groups){
        const header=document.createElement('div');
        header.className='curveHeading';
        header.innerHTML='<span>'+esc(label)+'</span>'+(detail?'<small>'+esc(detail)+'</small>':'');
        el.insertBefore(header,buttons[index]);
      }
    });
  }
  function rulerHint(r,beat){
    const {clock,p}=r.s;
    if(!p.tempos.length && !p.meters.length && !p.markers.length && clock.keys.length===1)return;
    const {bar,part,tick}=clock.locate(Math.round(beat*p.ppq)/p.ppq),meter=clock.meter(beat);
    const info=[pad(bar,3)+'.'+pad(part)+'.'+pad(tick,3),formatted(clock.tempo(beat).bpm)+' BPM',
      meter.beatsPerMeasure?meter.beatsPerMeasure+'/'+meter.denominator:I18n.t('自由'),clock.signature(beat).key];
    const mark=p.markers[E.upper(p.markers,beat)-1];
    if(mark && (beat-mark.beat)*r.ppb<15)info.push(displayMarker(mark.text).slice(0,50));
    return info.join(' · ');
  }
  function ruler(r,numbers){
    const {ctx:c,s:{p,clock:{keys}}}=r;
    c.save();c.beginPath();c.rect(r.gutter,r.band,r.w-r.gutter,r.ruler-r.band);c.clip();
    const y=(r.ruler+r.band)/2,small='10px ui-monospace,monospace';
    // The bar and beat numbers own their space, even for three-digit bars
    // or a meter change in the middle of a measure.
    c.textAlign='left';
    numbers.sort((a,b)=>a.x-b.x);
    for(const [i,n] of numbers.entries()){
      c.font=n.bar?'bold 12px ui-monospace,monospace':small;
      const start=n.x+5;
      n.end=start+c.measureText(n.text).width;
      if(n.end>(numbers[i+1]?.x??r.w)-2)continue;
      c.fillStyle=n.bar?'#edf0f6':'#8d96a3';
      c.fillText(n.text,start,y);
    }
    if(!p.tempos.length && !p.meters.length && !p.markers.length && keys.length===1){
      c.restore();return;
    }
    c.font=small;
    // Keep a tick for every event. In a dense tempo curve, only label
    // downbeats. Inspecting the ruler gives the exact value in between.
    const points=new Map();
    for(const a of [p.markers,keys,p.meters,p.tempos]){
      for(let i=E.upper(a,r.left-1e-8);i<a.length;i++){
        const pt=a[i],x=r.x(pt.beat);
        if(x>r.w)break;
        if(pt.key && !pt.beat && keys.length===1)continue;
        c.fillStyle=pt.bpm?'#c1afff':pt.text!=null?'#f2ca86':'#6be6cd';
        c.fillRect(x,r.ruler-3,3,3);
        if(r.ppb<26)continue;
        const next=E.upper(numbers,x+1e-5,'x'),prev=numbers[next-1];
        const aligned=prev && Math.abs(prev.x-x)<1e-5;
        if(pt.bpm && !(aligned&&prev.bar) &&
          Math.min(pt.beat-(a[i-1]?.beat??-Infinity),(a[i+1]?.beat??Infinity)-pt.beat)*r.ppb<65)continue;
        const text=pt.bpm?formatted(pt.bpm)+' bpm':pt.key??(pt.text!=null?displayMarker(pt.text):pt.beatsPerMeasure+'/'+pt.denominator);
        let item=points.get(pt.beat);
        if(!item){
          const start=aligned?prev.end+7:x+4;
          if(!aligned && prev && start<prev.end+5)continue;
          item={x,start,end:Math.min(start+140,(numbers[next]?.x??r.w)-3),parts:[]};
          points.set(pt.beat,item);
        }
        if(item.parts.length<4)item.parts.push(text);
      }
    }
    let right=0;
    for(const {start,end,parts} of [...points.values()].sort((a,b)=>a.x-b.x)){
      if(start<right)continue;
      let text=parts.join(' · ');
      while(text && c.measureText(text).width>end-start){
        parts.pop();text=parts.join(' · ');
      }
      if(!text)continue;
      c.fillStyle='#b6b2c6';c.fillText(text,start,y);
      right=start+c.measureText(text).width+8;
    }
    c.restore();
  }
  const matches=e=>e.type===chosen.type && (chosen.number==null||e.number===chosen.number);
  const count=e=>chosen.type==='meter'?e.beatsPerMeasure:chosen.type==='tempo'?e.bpm:e.value;
  const labelValue=e=>chosen.type==='meter'?count(e)+'/'+e.denominator:formatted(count(e));
  const isTime=()=>timeType(chosen.type);
  function source(){
    return isTime()?array(chosen.type):s.automation.lanes.get(s.current)?.events||[];
  }
  function initial(){
    if(chosen.type==='cc')return defaults[chosen.number]??0;
    if(chosen.type==='program')return Number(s.current.patch.split(':')[1]);
    return 0;
  }
  function valueAt(beat){
    if(isTime())return count(activeTime(chosen.type,beat));
    const state=s.automation.lanes.get(s.current)?.at(beat);
    if(!state)return initial();
    if(chosen.type==='cc'||chosen.type==='poly')return state[chosen.type][chosen.number]??initial();
    return state[chosen.type]??initial();
  }
  function valueText(point){
    const v=count(point);
    if(chosen.type==='bend'){
      const span=s.automation.lanes.get(s.current)?.at(point.beat)?.range??2;
      return (v>0?'+':'')+Number((v*span/8192).toFixed(2))+' 半音  ('+v+')';
    }
    if(chosen.type==='cc' && [64,66,67].includes(chosen.number))return (v>=64?'开  ':'关  ')+v;
    return labelValue(point);
  }
  // Re-use the visible points. Following playback moves one child of the
  // playhead and only changes the numeric readout when its value changes.
  function follow(r,beat){
    const view=r.curvePlot;
    if(!view || !custom() || !r.lane || r.suspended)return;
    const e=view.entries[E.upper(view.entries,beat)-1];
    const value=e?count(e):view.base;
    const meter=chosen.type==='meter'?e||activeTime('meter',beat):null;
    if(view.value===value && view.denominator===meter?.denominator)return;
    view.value=value;view.denominator=meter?.denominator;
    const text=meter?labelValue(meter):chosen.type==='bend' && value>0?'+'+value:formatted(value);
    if(view.reading.textContent!==text)view.reading.textContent=text;
    view.dot.style.transform='translateY('+col(r,value)+'px)';
  }
  function col(r,value){
    const [min,max]=range(chosen.type);
    return r.h-8-bound((value-min)/(max-min),0,1)*(r.laneHeight-17);
  }
  function at(r,p,snap=true){
    const [min,max]=range(chosen.type);
    const position=bound(snap?s.quantize(p.beat):p.beat,0,1e7);
    const beat=isTime()?position:Math.round(position*s.p.ppq)/s.p.ppq;
    const value=Math.round(bound(min+(r.h-8-p.y)*(max-min)/(r.laneHeight-17),min,max));
    if(chosen.type==='meter')return {beat,beatsPerMeasure:value,denominator:s.clock.meter(beat).denominator};
    if(chosen.type==='tempo')return {beat,bpm:value};
    return {...chosen,beat,value};
  }
  function draw(r){
    const c=r.ctx,y=r.h-r.laneHeight,g=r.gutter;
    const [min,max]=range(chosen.type);
    const colr=tint(),mid=chosen.type==='bend';
    const dot=$('curveDot'),reading=$('laneReading');
    dot.hidden=false;dot.style.background=reading.style.color=colr;
    c.save();
    c.fillStyle='#14151bdc';c.fillRect(0,y,r.w,r.laneHeight);
    c.font='10px ui-monospace,monospace';c.textAlign='center';c.fillStyle='#9da4b1';
    c.fillText(max,g/2,y+10);c.fillText(min,g/2,r.h-11);
    let name=chosen.type==='cc'?'CC '+chosen.number:I18n.t(short(chosen));
    if(I18n.lang==='en' && c.measureText(name).width>g-5){
      name=({bend:'Bend',pressure:'AT',poly:'K '+chosen.number,meter:'Meter'})[chosen.type]||name;
    }
    c.fillStyle=colr;c.fillText(name,g/2,y+r.laneHeight/2,g-5);
    c.beginPath();c.rect(g,y,r.w-g,r.laneHeight);c.clip();
    for(const ratio of [0,.5,1]){c.fillStyle='#ffffff12';c.fillRect(g,Math.round(col(r,min+ratio*(max-min))),r.w-g,1);}
    const src=source(),sel=r.down?.type==='curve'?r.down:null;
    const a=E.upper(src,r.left-9/r.ppb),b=E.upper(src,r.left+r.visible+9/r.ppb);
    let value=valueAt(r.left-9/r.ppb);
    const entries=[];
    for(let i=a;i<b;i++){
      const e=src[i];
      if(!isTime() && !matches(e)){
        if(e.type==='cc' && (e.number===121 && chosen.type!=='program' &&
          !(chosen.type==='cc' && E.survivesReset(chosen.number)) ||
          E.highByte(e.number) && chosen.type==='cc' && chosen.number===e.number+32)){
          entries.push({beat:e.beat,value:initial(),reset:true});
        }
        continue;
      }
      if(sel && (e===sel.original || sel.cut && e.beat>=sel.cut.low && e.beat<=sel.cut.high))continue;
      entries.push(e);
    }
    if(sel)entries.push(...sel.proposed);
    if(sel)entries.sort(E.compare);
    r.curvePlot={entries,base:value,dot,reading};
    if(mid){c.fillStyle='#ffffff35';c.fillRect(g,Math.round(col(r,0)),r.w-g,1);}
    c.beginPath();c.moveTo(g,col(r,value));r.handles=[];
    for(const e of entries){
      const x=r.x(e.beat),h=col(r,count(e));
      c.lineTo(x,col(r,value));c.lineTo(x,h);value=count(e);
      if(!e.reset)r.handles.push({x,y:h,e});
    }
    c.lineTo(r.w,col(r,value));c.lineWidth=1.5;c.strokeStyle=colr;c.stroke();
    const baseline=mid?col(r,0):r.h;
    c.lineTo(r.w,baseline);c.lineTo(g,baseline);c.closePath();c.fillStyle=colr+'18';c.fill();
    let prev=-Infinity;
    const proposed=sel && new Set(sel.proposed);
    for(const q of r.handles){
      const highlighted=q.e===r.hotEvent || proposed?.has(q.e);
      if(q.x-prev<2 && !highlighted)continue;
      c.fillStyle=highlighted?'#fff':colr;
      c.beginPath();c.arc(q.x,q.y,q.e===r.hotEvent?4.8:3.1,0,Math.PI*2);c.fill();
      prev=q.x;
    }
    c.restore();
  }
  function hit(r,p){
    let best,distance=11;
    const handles=r.handles||[],x=p.x+(r.sheet?.ready?(r.left-r.sheet.left)*r.ppb:0);
    for(let i=E.upper(handles,x-distance,'x');i<handles.length;i++){
      const q=handles[i];
      if(q.x>x+distance)break;
      const d=Math.hypot(x-q.x,p.y-q.y);
      if(d<distance){distance=d;best=q.e;}
    }
    return best;
  }
  function hover(r,p){
    if(p.x<r.gutter){
      r.canvas.style.cursor='pointer';r.hover(p,null,'切换曲线');return;
    }
    const e=hit(r,p);
    r.canvas.style.cursor=e?'grab':'crosshair';
    if(r.hotEvent!==e){r.hotEvent=e;r.draw();}
    const pt=e||at(r,p);
    const text=E.label(chosen)+'  '+valueText(pt)+' · '+formatted(pt.beat)+' 拍';
    r.hover(p,null,text+(e?' · 右键编辑':canRamp()?' · 拖出渐变':' · 点击添加'));
  }
  function begin(r,d,p,e){
    d.type='curve';d.original=hit(r,p);
    d.from=d.original||at(r,p,!e.altKey);d.proposed=[d.from];
    if(r.tool==='erase'){d.proposed=[];d.erase=true;}
    r.draw();
  }
  // Data selectors, bank changes and channel modes are discrete commands.
  // Drawing an interpolation across adjacent selectors can rewrite unrelated
  // parameters or send a series of channel-mode commands.
  const discrete=e=>e.type==='cc' && CurveTools.channelData(e.number);
  const canRamp=()=>custom() && !['meter','program'].includes(chosen.type) && !discrete(chosen);
  function transition(beat,end,a,b,shape){
    const ppq=s.p.ppq;
    const cut={low:Math.round(Math.min(beat,end)*ppq)/ppq-1e-8,high:Math.round(Math.max(beat,end)*ppq)/ppq+1e-9};
    const proposed=E.ramp(beat,end,a,b,shape,ppq).map(p=>chosen.type==='tempo'?{beat:p.beat,bpm:p.value}:{...chosen,...p});
    return {proposed,cut};
  }
  function move(r,d,p,e){
    if(d.erase||!d.dragged)return;
    const point=at(r,p,!e.altKey),start=d.from;
    // An up/down edit must not quantize an imported event to the view grid.
    if(d.original && d.point && Math.abs(p.x-d.point.x)<=2)point.beat=d.original.beat;
    if(chosen.type==='meter')point.denominator=start.denominator;
    const gradient=canRamp() && (!d.original||e.shiftKey) && Math.abs(point.beat-start.beat)*r.ppb>=8;
    if(gradient)Object.assign(d,transition(start.beat,point.beat,count(start),count(point)));
    else{d.proposed=[point];d.cut=null;}
    const text=short(chosen)+' '+(gradient?labelValue(start)+' → ':'')+valueText(point)+' · '+formatted(point.beat)+' 拍';
    r.hover(p,null,text);r.draw();
  }
  function remove(e,type=chosen.type){
    const src=timeType(type)?array(type):owner(e).events;
    const i=src.indexOf(e);if(i>=0)src.splice(i,1);
  }
  function insert(e,type,track=s.current,replace=true){
    const events=timeType(type)?array(type):track.events;
    if(timeType(type) && e.beat===0){
      const tail=type==='tempo'?'midiTempoTail':'midiMeterTail';
      if(e[tail]!=null||e[tail+'At']!=null){
        delete s.p[tail];delete s.p[tail+'At'];
        Object.assign(s.p,SmfExtra.retained(e,tail));
      }
      if(type==='tempo')s.p.bpm=e.bpm;
      else{
        s.p.beatsPerMeasure=e.beatsPerMeasure;s.p.denominator=e.denominator;
        for(const k of ['clickClocks','notated32'])if(e[k]!=null)s.p[k]=e[k];else delete s.p[k];
      }
      return;
    }
    if(replace&&!discrete(e)||timeType(type)){
      const i=E.upper(events,e.beat+1e-9)-1;
      for(let j=i;j>=0 && Math.abs(events[j].beat-e.beat)<1e-8;j--){
        if(timeType(type) || events[j].type===type && events[j].number===e.number)events.splice(j,1);
      }
    }
    const index=E.upper(events,e.beat);
    if(!timeType(type) && index && events[index-1].beat===e.beat && !e.midiOrder){
      const order=E.orderAt(events[index-1].midiOrder,e.beat);
      if(order)e.midiOrder=[e.beat,Math.min(0xffffffff,order+1)];
    }
    events.splice(index,0,e);
  }
  function setControlValue(item,value){
    if(item.value!==value){item.value=value;delete item.midi2;}
  }
  // Numeric edits stay in the original array position. In particular, two
  // CC6 messages at one tick may belong to different parameter selectors.
  function controlPoint(item,point,t,replace){
    if(!item)return insert(point,point.type,t,replace);
    setControlValue(item,point.value);
    if(point.number!=null)item.number=point.number;
    if(item.beat===point.beat)return;
    remove(item,item.type);
    item.beat=point.beat;delete item.midiOrder;
    insert(item,item.type,t,replace);
  }
  function apply(d){
    const t=d.original?owner(d.original):s.current;
    if(!isTime()){
      if(d.cut){
        // Draw through the same owner and tick rules as the multi-lane editor.
        // Resolve the covered references once, at pointer-up.
        const events=source(),id=CurveTools.key(chosen),take=[];
        for(let i=E.upper(events,d.cut.low);i<events.length && events[i].beat<=d.cut.high;i++){
          const ref=events[i];
          if(matches(ref))take.push({id,beat:ref.beat,ref});
        }
        CurveTools.write(s,t,take,d.proposed.map(e=>({id,beat:e.beat,value:e.value,owner:t})));
      }else if(d.proposed.length)controlPoint(d.original,d.proposed[0],t,true);
      else if(d.original)remove(d.original);
      s.commit();return;
    }
    if(d.cut){
      const events=source(),first=E.upper(events,d.cut.low);
      events.splice(first,E.upper(events,d.cut.high)-first);
    }else if(d.original)remove(d.original);
    for(const e of d.proposed)insert(e,chosen.type,t);
    s.commit();
  }
  function end(r,d,cancel){
    if(!cancel && (!d.original||d.dragged||d.erase))apply(d);
    r.hotEvent=null;r.hover();r.draw();
  }
  function precise(beat,original){
    if(s.recording)return toast('请先结束录制');
    const [min,max]=range(chosen.type),start=Math.round(bound(original?count(original):valueAt(beat),min,max));
    const finish=Math.min(1e7,beat+s.clock.meter(beat).bar);
    const end=chosen.type==='tempo'?start:chosen.type==='bend'?(start?0:8191):
      start===initial()?(start===max?min:max):initial();
    const k=chosen.number,high=chosen.type==='cc'&&!discrete(chosen)?
      (E.highByte(k)?k:E.highByte(k-32)?k-32:0):0;
    const en=I18n.lang==='en',shared=s.current.channel!=null&&!isTime();
    const pair='CC '+high+' + '+(high+32);
    const depth=high?'<label>'+(en?'Resolution':'分辨率')+'<select name="depth">'+
      '<option value="7">'+(en?'7 bit':'7 位')+' · CC '+k+'</option>'+
      '<option value="14">'+(en?'14 bit':'14 位')+' · '+pair+'</option></select></label>':'';
    const hint=wide=>(wide?pair+' · 0–16383':('CC '+k+' · 0–127'))+
      (en?(wide?'. Both lanes are replaced in this range.':'. Replace this lane in the range.')+(shared?' Shared channel.':''):
        (wide?'。同时替换区间内两条曲线。':'。替换区间内的当前曲线。')+(shared?'同通道音轨共享。':''));
    ask(short(chosen)+'渐变',
      '<div class="curveRange">'+number('from','开始拍',beat)+number('to','结束拍',finish)+
      number('a','起始值',start,min,max,1)+number('b','结束值',end,min,max,1)+'</div>'+depth+
      '<label>形状<select name="shape"><option value="linear">直线</option><option value="smooth">平滑 S 形</option>'+
      '<option value="slow">先慢后快</option><option value="fast">先快后慢</option></select></label>'+
      (high?'<p id="rampHint">'+hint(false)+'</p>':
        '<p>'+esc(E.label(chosen))+' · '+min+' 到 '+max+'。从第 0 拍开始计数，替换区间内的同类事件。'+
        (shared?'同一通道的音轨共用曲线。':'')+'</p>'),'应用渐变',data=>{
        const first=+data.get('from'),last=+data.get('to');
        if(last<=first)return toast('结束拍要大于开始拍');
        const a=+data.get('a'),b=+data.get('b'),shape=data.get('shape');
        if(high&&data.get('depth')==='14'){
          if(!CurveTools.pairRamp(s,s.current,high,first,last,a,b,shape))return toast('结束拍要大于开始拍');
          s.commit();
        }else apply(transition(first,last,a,b,shape));
        if(!s.running){s.seek(first);roll.follow();}
      });
    const fields=$('ask').elements;
    function validate(){
      const scale=fields.depth?.value==='14'?s.p.ppq:0;
      const tick=f=>scale?Math.round(+f.value*scale):+f.value;
      fields.to.setCustomValidity(tick(fields.to)>tick(fields.from)?'':scale?
        (en?'Use at least two MIDI ticks.':'起止位置须落在不同的 MIDI 刻度上。'):I18n.t('结束拍要大于开始拍'));
    }
    if(high){
      const saved={};
      fields.depth.onchange=()=>{
        const wide=fields.depth.value==='14';
        saved[wide?7:14]=[fields.a.value,fields.b.value];
        if(!saved[14]){
          const cc=s.automation.lanes.get(s.current).at(+fields.from.value).cc;
          const pack=(hi,lo)=>hi*128+(lo??(hi===127?127:0));
          const begin=k===high?pack(+fields.a.value,cc[high+32]):pack(cc[high]??defaults[high]??0,+fields.a.value);
          const base=pack(defaults[high]??0),target=begin===base?(begin===16383?0:16383):base;
          saved[14]=[begin,+fields.b.value===end?target:k===high?pack(+fields.b.value):pack(begin>>7,+fields.b.value)];
        }
        fields.a.max=fields.b.max=wide?16383:max;
        [fields.a.value,fields.b.value]=saved[wide?14:7];
        const note=$('rampHint');
        note.textContent=hint(wide);
        Motion.reveal?.(note);
        validate();
      };
    }
    fields.from.oninput=fields.to.oninput=validate;validate();
  }
  const spanAt=beat=>'±'+formatted(s.automation.lanes.get(s.current).at(beat).range)+' 半音';
  function bendRange(at=s.beat){
    if(s.recording)return toast('请先结束录制');
    const lane=s.automation.lanes.get(s.current);
    // Default to the real MIDI tick, preserving high-PPQ positions.
    const point=Math.round(at*s.p.ppq)/s.p.ppq;
    ask('弯音范围',number('at','起始拍 · 0 为曲首',point)+
      number('span','上下各多少半音',+lane.at(point).range.toFixed(2),0,127.99,.01)+
      '<p>从此处生效，直至下一次范围变化。写入标准 RPN 0，保留原弯音曲线。'+
      (s.current.channel==null?'':'同一通道的各轨共用。')+'</p>','应用',form=>{
        const beat=+form.get('at'),value=+form.get('span'),state=lane.at(beat);
        if(Math.abs(state.range-value)<.0001)return;
        // Append to the last same-tick owner, even on a shared channel.
        const index=E.upper(lane.events,beat),last=lane.events[index-1];
        const track=last?.beat===beat?owner(last):s.current;
        const at=E.upper(track.events,beat);
        const msgs=E.rangeEvents(beat,value,state);
        const recent=track.events.slice(Math.max(0,at-msgs.length),at);
        // Reopen and change a range without piling up duplicate RPN groups.
        const replace=recent.length===msgs.length && recent.every((e,i)=>e.beat===beat && e.type==='cc' &&
          e.number===msgs[i].number && (i===2||i===3||e.value===msgs[i].value));
        if(replace && recent.every((e,i)=>lane.events[index-msgs.length+i]===e)){
          setControlValue(recent[2],msgs[2].value);
          setControlValue(recent[3],msgs[3].value);
        }else{
          // Untagged controls sort before imported, explicitly ordered ones.
          // Keep this whole RPN group after the last existing selector.
          const order=E.orderAt(last?.midiOrder,beat);
          if(order)msgs.forEach((e,i)=>e.midiOrder=[beat,Math.min(0xffffffff,order+i+1)]);
          track.events.splice(at,0,...msgs);
        }
        s.commit();toast('弯音范围 · '+spanAt(beat));
      });
    const fields=$('ask').elements;
    fields.at.onchange=()=>{fields.span.value=+lane.at(+fields.at.value).range.toFixed(2);};
  }
  function resetAt(beat,original){
    if(s.recording)return toast('请先结束录制');
    apply({original,proposed:[{...chosen,beat,value:initial()}]});
  }
  const resetName=()=>chosen.type==='bend'?'弯音回正':short(chosen)+'复位';
  function wheel(r,p,evt){
    const e=hit(r,p);
    if(!e || p.x<r.gutter)return;
    const [lo,hi]=range(chosen.type),key=chosen.type==='tempo'?'bpm':chosen.type==='meter'?'beatsPerMeasure':'value';
    const v=bound(e[key]-Math.sign(evt.deltaY)*(chosen.type==='bend'&&!evt.altKey?128:1),lo,hi);
    if(key==='value')setControlValue(e,v);else e[key]=v;
    s.commit('controller');hover(r,p);
  }
  function context(r,p,evt){
    const value=hit(r,p),beat=value?.beat??at(r,p).beat;
    popup(evt,[
      ...(canRamp() || chosen.type==='bend'?['曲线编辑']:[]),
      ...(canRamp()?[['精确渐变…',()=>precise(beat,value),short(chosen)]]:[]),
      ...(canRamp() && !isTime()?[[resetName(),()=>resetAt(beat,value),String(initial())]]:[]),
      ...(chosen.type==='bend'?[['弯音范围…',()=>bendRange(beat),spanAt(beat)]]:[]),
      '事件操作',
      [value?'编辑事件':'添加事件',()=>edit(chosen.type,value,at(r,p))],
      ['删除事件',()=>{remove(value);s.commit();},'',!value],
      '曲线与列表',
      CurvesPlus.entry(chosen,beat),
      ['选择曲线',()=>menu(evt),short(chosen)],
      ['事件列表',()=>list(isTime()?'time':'events')]
    ]);
  }
  const number=(name,label,value,min=0,max=1e7,step='any')=>'<label>'+label+'<input name="'+name+'" type="number" required min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
  function noteEntry(){
    const n=s.selected.size===1?s.selected.values().next().value:null;
    return [I18n.lang==='en'?'Note properties…':'音符属性…',()=>edit('note',n),n?Project.noteName(n.midiNote):'',!n];
  }
  // These controls are MIDI 1 events on a channel. Show their effective
  // value beside the key they address without moving or re-writing them.
  function noteFields(t,item,e){
    const tr=(zh,en)=>I18n.lang==='en'?en:zh;
    const info=item?KeyPressure.details(s.p,t,item,s.pressureState?.pairs||null):{fields:{}};
    const field=k=>info.fields[k]?.at(-1)?.e.value;
    const low=(k,high)=>field(k)==null?'':k==='release'&&zero?0:high*128+field(k);
    const vel=e.velocity??s.velocity,release=e.release??0;
    const head=tr('滑音与精细力度','Glide and fine velocity');
    const zero=e.zeroOn&&!release;
    const native=e.midi2?.velocity!=null||e.midi2?.release!=null;
    const extra=(key,name,v,max,enabled=true,min=0,placeholder='—')=>
      '<label><span>'+name+'</span><input name="'+key+'" type="number" min="'+min+'" max="'+max+'" step="1" placeholder="'+placeholder+'" value="'+v+'"'+(enabled?'':' disabled')+'></label>';
    const body='<div id="keyDetails" translate="no">'+
      '<div class="kdHeader"><output id="kdPitch"></output><span>'+esc(displayTrackName(t))+'</span>'+
        number('key',tr('音高','Pitch'),e.midiNote??60,0,127,1)+'</div>'+
      '<div class="kdPair">'+number('at',tr('起点 · 拍，从 0 开始','Start · beats from 0'),e.startTime??s.beat)+
      number('len',tr('按键时长 · 拍','Key duration · beats'),item?E.keyUp(item,s.p)-item.startTime:s.step,1e-8)+
      number('vel',tr('按键力度','Velocity'),vel,0,127,1)+number('release',tr('抬键力度','Release velocity'),release,0,127,1)+'</div>'+
      '<button type="button" id="kdToggle" aria-controls="kdExtra" aria-expanded="false"><span>'+head+'</span>'+
      '<span id="kdBadge"></span>'+icon('down')+'</button>'+
      '<div id="kdExtra" inert aria-hidden="true"><div><div class="kdInner">'+
        extra('source',tr('滑音起点','Glide from')+' · CC84 <span id="kdFrom" aria-hidden="true"></span>',field('source')??'',127)+
        extra('attack',tr('按键 · 14 位','Attack · 14-bit')+' · CC88',low('attack',vel),16383,!native,128)+
        extra('lift',tr('抬键 · 14 位','Release · 14-bit')+' · CC88',low('release',release),16383,!native&&!info.noOff)+
        '<p id="kdHint"></p></div></div></div></div>';
    function bind(){
      const form=$('ask'),f=form.elements;
      $('keyDetails').style.setProperty('--kd',t.color);
      const toggle=$('kdToggle'),extra=$('kdExtra');
      toggle.onclick=()=>{
        extra.inert=!extra.inert;
        extra.setAttribute('aria-hidden',String(extra.inert));
        toggle.setAttribute('aria-expanded',String(!extra.inert));
      };
      const refresh=()=>{
        const name=x=>x.value!==''&&x.validity.valid?Project.noteName(+x.value):'—';
        $('kdPitch').textContent=name(f.key);
        $('kdFrom').textContent=f.source.value===''?'':name(f.source);
        $('kdBadge').textContent=[f.source.value!==''?'CC84':'',f.attack.value!==''||f.lift.value!==''?'CC88':''].filter(Boolean).join(' · ');
        const own=info.noOff?tr('通道指令已代替松键。','Channel mode releases this key.'):
          native?tr('16 位力度请在「逐音表情」中编辑。','Edit 16-bit velocity in Per-note expression.'):
          zero&&f.lift.value===f.lift.defaultValue&&+f.release.value===0?
            tr('原文件用零力度按键松开。填入新值会改用松键消息。','Zero-velocity Note On. A new value uses Note Off.'):
            tr('清空可移除对应指令。','Clear a field to remove its control.');
        const at=+f.at.value,lane=s.playbackLanes.get(t),state=lane?.at(at,e.onOrder);
        const ms=state&&Math.round(KeyVoice.time(state.cc)*1000);
        const hint=f.source.value===''||!state?tr('滑音时间由 CC5 控制。','Set glide time with CC5. '):
          !KeyVoice.melodic(t,state)?tr('鼓组不应用滑音。','Glide is off for drums. '):
          ms?tr('当前滑音约 '+ms+' ms。','Glide ≈ '+ms+' ms. '):
          tr('CC5 为 0，直接换音。','CC5 is zero. No slide. ');
        $('kdHint').textContent=hint+own;
      };
      for(const [high,fine] of [[f.vel,f.attack],[f.release,f.lift]]){
        high.oninput=()=>{
          if(!fine.disabled&&high.value!==''&&high.validity.valid&&fine.value!=='')
            fine.value=high===f.vel&&!+high.value?'':+high.value*128+(+fine.value&127);
          refresh();
        };
        fine.oninput=()=>{
          if(fine.value!==''&&fine.validity.valid)high.value=(+fine.value)>>>7;
          refresh();
        };
      }
      f.at.oninput=f.source.oninput=f.key.oninput=refresh;
      form.addEventListener('invalid',event=>{
        if(extra.contains(event.target)&&extra.inert)toggle.click();
      },true);
      refresh();
    }
    function changes(data){
      const result={};
      for(const [name,k] of [['source','source'],['attack','attack'],['lift','release']]){
        if(!data.has(name))continue;
        const raw=data.get(name),v=raw===''?null:+raw&127;
        if(k==='release'&&zero&&+data.get('release')===0&&raw==='0')continue;
        if(v!==(field(k)??null)||k==='release'&&zero&&raw!==''&&+raw!==+low(k,release))result[k]=v;
      }
      return result;
    }
    return {body,bind,changes};
  }
  function edit(type,item,defaults={},back){
    if(s.recording)return toast('请先结束录制');
    const e=item||defaults;
    const atStart=item===s.p;
    const track=item?s.owners.get(item):s.current;
    const key=type==='note'?noteFields(track,item,e):null;
    const title={tempo:'速度变化',meter:'拍号',signature:'调号',note:'音符',marker:'段落标记',poly:'复音触后',cc:'控制器'}[type]||E.label({type});
    let body=atStart?'<p>工程起点</p>':number('at','位置 · 从第 0 拍开始',e.beat??e.startTime??s.beat);
    if(type==='signature'){
      const key=atStart?s.p.key:E.signature(e)||s.clock.signature(e.beat??s.beat).key;
      const choices=tonalities.includes(key)?tonalities:[key,...tonalities];
      body+='<label>调性<select name="key">'+choices.map(k=>'<option value="'+k+'" '+(k===key?'selected':'')+'>'+E.keyName(k)+'</option>').join('')+'</select></label>'+
        '<p>和弦建议和调内音高亮会跟随调号。已有音符保持原来的音高。</p>';
    }else if(type==='meter'){
      body+=number('num','每小节拍数',e.beatsPerMeasure??s.clock.meter(s.beat).beatsPerMeasure,atStart?0:1,255,1)+
        '<label>拍长<select name="den">'+[1,2,4,8,16,32,64,128].map(x=>'<option value="'+x+'" '+(x===(e.denominator??s.clock.meter(s.beat).denominator)?'selected':'')+'>1/'+x+'</option>').join('')+'</select></label>';
    }else if(type==='tempo')body+=number('bpm','BPM',e.bpm??s.clock.tempo(s.beat).bpm,3.58,6000);
    else if(type==='marker')body+='<label>名称<input name="text" required maxlength="256" value="'+esc(e.text??'')+'"></label>';
    else if(key)body=key.body;
    else{
      const [min,max]=range(type);
      if(type==='cc'||type==='poly')body+=number('number',type==='cc'?'控制器编号':'音高',e.number??(type==='cc'?1:60),0,127,1);
      body+=number('value',type==='program'?'Program · 从 0 开始':'数值',e.value??0,min,max,1);
    }
    ask(key?(I18n.lang==='en'?'Note properties':'音符属性'):title,body,'应用',data=>{
      const val=k=>+data.get(k),beat=atStart?0:val('at');
      if(type==='note'){
        const n=item||{};
        // A velocity or release edit must not change a recorded choke or
        // substitute the pedal lift for the original key-up time.
        if(!item || beat!==n.startTime || val('len')!==E.keyUp(n,s.p)-n.startTime){
          delete n.tail;delete n.choke;
          n.startTime=beat;n.endTime=beat+val('len');
        }
        if(n.midi2 && (n.velocity!==val('vel') || (n.release||0)!==val('release'))){
          n.midi2={...n.midi2};
          if(n.velocity!==val('vel'))delete n.midi2.velocity;
          if((n.release||0)!==val('release'))delete n.midi2.release;
        }
        Object.assign(n,{midiNote:val('key'),velocity:val('vel')});
        if(n.release!=null||val('release'))n.release=val('release');
        if(n.release)delete n.zeroOn;
        if(!item)track.notes.push(n);
        s.selected=new Set([n]);
        if(!s.commitKey(track,n,key.changes(data)))
          toast(I18n.lang==='en'?'Channel mode releases this key. Release CC88 skipped.':'通道指令已代替松键，未写入抬键 CC88');
        back?.(true);
        return;
      }else if(type==='signature'){
        E.setKey(s.p,data.get('key'),beat,item);
      }else if(type==='marker'){
        const m=item||{type:6};
        const value=data.get('text');
        if(!item||value!==m.text.replace(/[\r\n]/g,''))m.text=value.trim();
        m.beat=beat;
        if(!item)s.p.markers.push(m);
        s.p.markers.sort(E.compare);
      }else{
        const t=item?owner(item):s.current;
        if(item && !atStart && timeType(type))remove(item,type);
        const point=type==='meter'?{beat,beatsPerMeasure:val('num'),denominator:val('den'),
          ...(e.denominator===val('den')?{clickClocks:e.clickClocks,notated32:e.notated32}:{})}:
          type==='tempo'?{beat,bpm:val('bpm')}:{type,beat,value:val('value'),...(data.has('number')?{number:val('number')}:{})};
        if(timeType(type)){
          Object.assign(point,SmfExtra.retained(e,type==='tempo'?'midiTempoTail':'midiMeterTail'));
          insert(point,type,t,false);
        }
        else controlPoint(item,point,t,false);
      }
      s.commit();
      if(back)back(true);
    });
    key?.bind();
    if(back)$('cancel').onclick=()=>{dialog.close();back(false);};
  }
  function editMeter(b){edit('meter',activeTime('meter',b));}
  function list(view='events',page=0,filter=''){
    if(s.recording)return toast('请先结束录制');
    const tabs={events:'通道事件',time:'速度、拍号与调号',notes:'音符',marker:'标记'};
    const options=view==='time'?['tempo','meter','signature']:view==='notes'?['note']:view==='marker'?['marker']:types.slice(1,6);
    const names={cc:'控制器 CC',poly:'复音触后',note:'音符',marker:'标记',signature:'调号'};
    let rows=[];
    const add=(item,type,beat=item.beat)=>rows.push({item,type,beat});
    if(view==='time'){
      for(const type of ['tempo','meter']){add(s.p,type,0);for(const e of array(type))add(e,type);}
      for(const k of s.clock.keys)add(k.event||s.p,'signature',k.beat);
    }else if(view==='notes')for(const n of s.current.notes)add(n,'note',n.startTime);
    else if(view==='marker')for(const m of s.p.markers)add(m,'marker');
    else for(const e of s.automation.lanes.get(s.current)?.events||[])if(!filter||e.type===filter)add(e,e.type);
    rows.sort(E.compare);
    const size=24,pages=Math.max(1,Math.ceil(rows.length/size));
    page=bound(page,0,pages-1);
    const shown=rows.slice(page*size,(page+1)*size);
    const items=options.map(k=>'<option value="'+k+'">'+(names[k]||E.label({type:k}))+'</option>').join('');
    const describe=({item:e,type})=>{
      switch(type){
        case 'meter':return '拍号　'+(e.beatsPerMeasure?e.beatsPerMeasure+'/'+e.denominator:'自由');
        case 'tempo':return '速度　'+formatted(e.bpm)+' BPM';
        case 'signature':return '调号　'+E.keyName(e===s.p?s.p.key:E.signature(e));
        case 'marker':return displayMarker(e.text);
        case 'note':return Project.noteName(e.midiNote)+'　'+formatted(E.keyUp(e)-e.startTime)+' 拍　力度 '+e.velocity+(e.tail?'　延音 +'+formatted(e.tail):'');
        default:return E.label(e)+'　'+e.value;
      }
    };
    modal('事件列表',`<div class="eventTabs row">${Object.entries(tabs).map(([k,name])=>'<button data-tab="'+k+'" class="'+(k===view?'on':'')+'">'+name+'</button>').join('')}</div>
      <div class="eventHead row"><small translate="no">${view==='events'||view==='notes'?esc(displayTrackName(s.current))+' · '+(s.current.channel==null?I18n.t('自动通道'):'CH '+(s.current.channel+1)):I18n.t('工程')}　${I18n.t(rows.length+' 项')}</small>
      <span class="spacer"></span>${view==='events'?'<select id="eventFilter" aria-label="筛选消息"><option value="">所有事件</option>'+items+'</select>':''}
      <select id="newType" aria-label="新增类型">${items}</select><button class="primary" id="newPoint">添加</button></div>
      <div class="eventList">${shown.map((e,i)=>'<div data-index="'+i+'"><button title="定位到此处" data-go>'+formatted(e.beat)+' 拍</button><button data-edit translate="no">'+esc(e.type==='marker'?describe(e):I18n.t(describe(e)))+'</button><button data-delete title="删除" '+(e.item===s.p?'disabled':'')+'>'+icon('close')+'</button></div>').join('')||'<p>没有事件。选择类型，在播放头处添加。</p>'}</div>
      <div class="row eventPages"><small>${s.p.ppq} PPQ</small><span class="spacer"></span><button id="prevPage">上一页</button><span>${page+1} / ${pages}</span><button id="nextPage">下一页</button></div>`,true);
    const back=()=>list(view,page,filter);
    $('prevPage').disabled=!page;$('nextPage').disabled=page===pages-1;
    $('prevPage').onclick=()=>list(view,page-1,filter);$('nextPage').onclick=()=>list(view,page+1,filter);
    if($('eventFilter')){
      $('eventFilter').value=filter;
      if(filter)$('newType').value=filter;
      $('eventFilter').onchange=e=>list(view,0,e.target.value);
    }
    $$('#dialog [data-tab]').forEach(b=>b.onclick=()=>list(b.dataset.tab));
    $('newPoint').onclick=()=>edit($('newType').value,null,{},back);
    $$('.eventList [data-index]').forEach(row=>{
      const {item,type,beat}=shown[+row.dataset.index];
      row.querySelector('[data-go]').onclick=()=>{
        if(!s.canJump(beat))return;
        dialog.close();Sections.locate(beat);
        if(type==='note'){s.selected=new Set([item]);roll.focusTrack(s.current);s.change('selection');}
        else if(type!=='marker' && type!=='signature')select(type,item.number);
      };
      row.querySelector('[data-edit]').onclick=()=>edit(type,item,{},back);
      row.querySelector('[data-delete]').onclick=()=>{
        if(type==='note'){
          s.pressureState?.removed.add(item);
          s.current.notes=s.current.notes.filter(n=>n!==item);
        }
        else if(type==='marker')s.p.markers=s.p.markers.filter(n=>n!==item);
        else if(type==='signature')s.p.meta=s.p.meta.filter(e=>e!==item);
        else remove(item,type);
        s.commit();back();
      };
    });
  }
  return {get active(){return chosen;},noteEntry,menu,select,chooseCC,sync,follow,custom,inside,activeTime,ruler,rulerHint,draw,hover,context,begin,move,end,wheel,list,editMeter,edit,bendRange};
})();
