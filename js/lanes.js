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
  const short=e=>e.type==='cc'?'CC '+e.number:e.type==='poly'?'按键 '+e.number:e.type==='program'?'音色':E.label(e);
  const select=(type,number)=>{
    if(roll.down)roll.cancel();
    chosen=number==null?{type}:{type,number};
    $('laneName').textContent=short(chosen);
    $('velocity').title=E.label(chosen)+' · 点击收起，右键切换';
    Motion.lane(roll,()=>{roll.lane=true;roll.resize();tools();});
  };
  function menu(anchor){
    const option=(type,number)=>[E.label({type,number}),()=>select(type,number),type===chosen.type && number===chosen.number?'✓':''];
    const entries=[option('velocity'),option('bend'),option('pressure'),
      ['复音触后…',()=>ask('按键触后','<label>MIDI 音高<input type="number" min="0" max="127" step="1" name="n" value="'+(s.selected.values().next().value?.midiNote??60)+'" required></label>','展开',d=>select('poly',+d.get('n')))],
      option('program'),null,...[1,7,10,11,64,66,67,74,91,93].map(k=>option('cc',k)),
      ['其他 CC…',()=>ask('控制器编号','<label>CC 0–127<input type="number" name="n" value="1" min="0" max="127" required></label>','展开',d=>select('cc',+d.get('n')))],
      null,option('tempo'),option('meter'),['变速与变拍列表',()=>list('time')],['MIDI 事件列表',()=>list()]];
    popup(anchor,entries);
  }
  function markers(r){
    const p=r.s.p;
    if(!p.tempos.length && !p.meters.length && !p.markers.length)return;
    const c=r.ctx;
    c.save();c.beginPath();c.rect(r.gutter,r.band,r.w-r.gutter,r.ruler-r.band);c.clip();
    c.textAlign='left';c.font='10px ui-monospace,monospace';
    for(const a of [p.tempos,p.meters,p.markers]){
      let right=0;
      for(let i=E.upper(a,r.left-1e-8);i<a.length;i++){
        const pt=a[i],x=r.x(pt.beat);
        if(x>r.w)break;
        if(x<right)continue;
        c.fillStyle=pt.bpm?Appearance.palette.tempo:pt.text!=null?Appearance.palette.text:Appearance.palette.event;
        const text=pt.bpm?formatted(pt.bpm)+' bpm':pt.text!=null?pt.text:pt.beatsPerMeasure+'/'+pt.denominator;
        const width=Math.min(120,c.measureText(text).width+8);
        c.fillRect(x,r.ruler-3,3,3);
        if(r.ppb>=26){
          c.fillStyle=Appearance.palette.label;c.fillRect(x+21,r.band+2,width,20);
          c.fillStyle=Appearance.palette.labelInk;c.fillText(text,x+25,r.band+12,113);right=x+24+width;
        }
      }
    }
    c.restore();
  }
  const matches=e=>e.type===chosen.type && (chosen.number==null||e.number===chosen.number);
  const count=e=>e.bpm??e.beatsPerMeasure??e.value;
  const labelValue=e=>chosen.type==='meter'?count(e)+'/'+e.denominator:formatted(count(e));
  const isTime=()=>timeType(chosen.type);
  function source(){
    return isTime()?array(chosen.type):s.automation.lanes.get(s.current)?.events||[];
  }
  function col(r,value){
    const [min,max]=range(chosen.type);
    return r.h-8-bound((value-min)/(max-min),0,1)*(r.laneHeight-17);
  }
  function at(r,p,snap=true){
    const [min,max]=range(chosen.type);
    const beat=bound(snap?s.quantize(p.beat):p.beat,0,1e7);
    const value=Math.round(bound(min+(r.h-8-p.y)*(max-min)/(r.laneHeight-17),min,max));
    if(chosen.type==='meter')return {beat,beatsPerMeasure:value,denominator:s.clock.meter(beat).denominator};
    if(chosen.type==='tempo')return {beat,bpm:value};
    return {...chosen,beat,value};
  }
  function draw(r){
    const c=r.ctx,y=r.h-r.laneHeight,g=r.gutter;
    const [min,max]=range(chosen.type),base=chosen.type==='cc'?defaults[chosen.number]||0:0;
    const colr=isTime()?Appearance.palette.time:Appearance.color(s.current.color);
    c.save();
    c.fillStyle=Appearance.palette.laneShade;c.fillRect(0,y,r.w,r.laneHeight);
    c.font='10px ui-monospace,monospace';c.textAlign='center';c.fillStyle=Appearance.palette.value;
    c.fillText(max,g/2,y+10);c.fillText(min,g/2,r.h-11);
    c.fillStyle=colr;c.fillText(short(chosen),g/2,y+r.laneHeight/2,g-5);
    c.beginPath();c.rect(g,y,r.w-g,r.laneHeight);c.clip();
    for(const ratio of [0,.5,1]){c.fillStyle=Appearance.palette.hairline;c.fillRect(g,Math.round(col(r,min+ratio*(max-min))),r.w-g,1);}
    const src=source(),sel=r.down?.type==='curve'?r.down:null;
    const a=E.upper(src,r.left-9/r.ppb),b=E.upper(src,r.left+r.visible+9/r.ppb);
    let value=isTime()?count(activeTime(chosen.type,Math.max(0,r.left-9/r.ppb))):base;
    if(!isTime()){
      const state=s.automation.lanes.get(s.current)?.at(Math.max(0,r.left-9/r.ppb));
      value=chosen.type==='cc'?state?.cc[chosen.number]??base:chosen.type==='poly'?state?.poly[chosen.number]??0:state?.[chosen.type]??0;
    }
    const entries=[];
    for(let i=a;i<b;i++){
      const e=src[i];
      if(!isTime() && !matches(e))continue;
      if(sel && (e===sel.original||sel.eraseSet?.has(e)))continue;
      entries.push(e);
    }
    if(sel)entries.push(...sel.proposed);
    if(sel)entries.sort(E.compare);
    c.beginPath();c.moveTo(g,col(r,value));r.handles=[];
    for(const e of entries){
      const x=r.x(e.beat),h=col(r,count(e));
      c.lineTo(x,col(r,value));c.lineTo(x,h);value=count(e);
      r.handles.push({x,y:h,e});
    }
    c.lineTo(r.w,col(r,value));c.lineWidth=1.5;c.strokeStyle=colr;c.stroke();
    c.lineTo(r.w,r.h);c.lineTo(g,r.h);c.closePath();c.fillStyle=colr+'18';c.fill();
    let prev=-Infinity;
    for(const q of r.handles){
      if(q.x-prev<2 && !sel)continue;
      c.fillStyle=q.e===r.hotEvent || sel?.proposed.includes(q.e)?Appearance.palette.highlight:colr;
      c.beginPath();c.arc(q.x,q.y,q.e===r.hotEvent?4.8:3.1,0,Math.PI*2);c.fill();
      prev=q.x;
    }
    c.restore();
  }
  function hit(r,p){
    let best,distance=11;
    for(const q of r.handles||[]){
      const d=Math.hypot(p.x-q.x,p.y-q.y);
      if(d<distance){distance=d;best=q.e;}
    }
    return best;
  }
  function hover(r,p){
    const e=hit(r,p);
    r.canvas.style.cursor=e?'grab':'crosshair';
    if(r.hotEvent!==e){r.hotEvent=e;r.draw();}
    const pt=e||at(r,p);
    const text=E.label(chosen)+'  '+labelValue(pt)+' · '+formatted(pt.beat)+' 拍';
    r.hover(p,null,text+(e?' · 右键编辑':' · 拖出渐变'));
  }
  function begin(r,d,p,e){
    d.type='curve';d.original=hit(r,p);
    d.from=d.original||at(r,p,!e.altKey);d.proposed=[d.from];
    if(r.tool==='erase'){d.proposed=[];d.erase=true;}
    r.draw();
  }
  function move(r,d,p,e){
    if(d.erase||!d.dragged)return;
    const point=at(r,p,!e.altKey),start=d.from;
    if(chosen.type==='meter')point.denominator=start.denominator;
    d.proposed=[point];
    if((!d.original||e.shiftKey) && Math.abs(point.beat-start.beat)*r.ppb>=8 && !['meter','program'].includes(chosen.type)){
      const left=Math.min(point.beat,start.beat),right=Math.max(point.beat,start.beat);
      const steps=Math.min(128,Math.max(1,Math.ceil((right-left)*16)));
      d.proposed=[];
      let previous;
      for(let i=0;i<=steps;i++){
        const t=i/steps,beat=start.beat+(point.beat-start.beat)*t;
        const v=Math.round(count(start)+(count(point)-count(start))*t);
        if(previous!==v || i===steps)d.proposed.push(chosen.type==='tempo'?{beat,bpm:v}:{...chosen,beat,value:v});
        previous=v;
      }
      const events=source();
      d.eraseSet=new Set(events.slice(E.upper(events,left-1e-8),E.upper(events,right)).filter(x=>isTime()||matches(x)));
    }else d.eraseSet=null;
    r.hover(p,null,short(chosen)+' '+labelValue(point)+' · '+formatted(point.beat)+' 拍');r.draw();
  }
  function remove(e,type=chosen.type){
    const src=timeType(type)?array(type):owner(e).events;
    const i=src.indexOf(e);if(i>=0)src.splice(i,1);
  }
  function insert(e,type,track=s.current,replace=true){
    const events=timeType(type)?array(type):track.events;
    if(timeType(type) && e.beat===0){
      if(type==='tempo')s.p.bpm=e.bpm;
      else{s.p.beatsPerMeasure=e.beatsPerMeasure;s.p.denominator=e.denominator;}
      return;
    }
    if(replace||timeType(type)){
      const i=E.upper(events,e.beat+1e-9)-1;
      for(let j=i;j>=0 && Math.abs(events[j].beat-e.beat)<1e-8;j--){
        if(timeType(type) || events[j].type===type && events[j].number===e.number)events.splice(j,1);
      }
    }
    events.splice(E.upper(events,e.beat),0,e);
  }
  function end(r,d,cancel){
    if(!cancel && (!d.original||d.dragged||d.erase)){
      const t=d.original?owner(d.original):s.current;
      if(d.original)remove(d.original);
      if(d.eraseSet)for(const e of d.eraseSet)remove(e);
      for(const e of d.proposed)insert(e,chosen.type,t);
      s.commit();
    }
    r.hotEvent=null;r.hover();r.draw();
  }
  function wheel(r,p,evt){
    const e=hit(r,p);
    if(!e)return;
    const [lo,hi]=range(chosen.type),key=chosen.type==='tempo'?'bpm':chosen.type==='meter'?'beatsPerMeasure':'value';
    e[key]=bound(e[key]-Math.sign(evt.deltaY)*(chosen.type==='bend'&&!evt.altKey?128:1),lo,hi);
    s.commit('controller');hover(r,p);
  }
  function context(r,p,evt){
    const value=hit(r,p);
    popup(evt,[
      [value?'编辑事件':'添加事件',()=>edit(chosen.type,value,at(r,p))],
      ['删除事件',()=>{remove(value);s.commit();},'',!value],
      ['选择曲线',()=>menu(evt),short(chosen)],
      ['事件列表',()=>list(isTime()?'time':'events')]
    ]);
  }
  const number=(name,label,value,min=0,max=1e7,step='any')=>'<label>'+label+'<input name="'+name+'" type="number" required min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
  function edit(type,item,defaults={},back){
    if(s.recording)return toast('请先结束录制');
    const e=item||defaults;
    const atStart=item===s.p;
    const title={tempo:'速度变化',meter:'拍号',note:'音符',marker:'段落标记',poly:'复音触后',cc:'控制器'}[type]||E.label({type});
    let body=atStart?'<p>工程起点</p>':number('at','位置 · 从第 0 拍开始',formatted(e.beat??e.startTime??s.beat));
    if(type==='meter'){
      body+=number('num','每小节拍数',e.beatsPerMeasure??s.clock.meter(s.beat).beatsPerMeasure,atStart?0:1,255,1)+
        '<label>拍长<select name="den">'+[1,2,4,8,16,32,64,128].map(x=>'<option value="'+x+'" '+(x===(e.denominator??s.clock.meter(s.beat).denominator)?'selected':'')+'>1/'+x+'</option>').join('')+'</select></label>';
    }else if(type==='tempo')body+=number('bpm','BPM',e.bpm??s.clock.tempo(s.beat).bpm,3.58,6000);
    else if(type==='marker')body+='<label>名称<input name="text" required maxlength="80" value="'+esc(e.text??'')+'"></label>';
    else if(type==='note')body+=number('key','音高',e.midiNote??60,0,127,1)+number('len','按键时长 · 拍',item?E.keyUp(item)-item.startTime:s.step,1e-8)+number('vel','力度',e.velocity??s.velocity,0,127,1)+number('release','抬键力度',e.release??0,0,127,1);
    else{
      const [min,max]=range(type);
      if(type==='cc'||type==='poly')body+=number('number',type==='cc'?'控制器编号':'音高',e.number??(type==='cc'?1:60),0,127,1);
      body+=number('value',type==='program'?'Program · 从 0 开始':'数值',e.value??0,min,max,1);
    }
    ask(title,body,'应用',data=>{
      const val=k=>+data.get(k),beat=atStart?0:val('at');
      if(type==='note'){
        const n=item||{};
        delete n.tail;delete n.choke;
        Object.assign(n,{startTime:beat,endTime:beat+val('len'),midiNote:val('key'),velocity:val('vel'),release:val('release')});
        if(!item)s.current.notes.push(n);
        s.selected=new Set([n]);
      }else if(type==='marker'){
        const m=item||{type:6};
        Object.assign(m,{text:data.get('text').trim(),beat});
        if(!item)s.p.markers.push(m);
        s.p.markers.sort(E.compare);
      }else{
        const t=item?owner(item):s.current;
        if(item && !atStart)remove(item,type);
        const point=type==='meter'?{beat,beatsPerMeasure:val('num'),denominator:val('den')}:
          type==='tempo'?{beat,bpm:val('bpm')}:{type,beat,value:val('value'),...(data.has('number')?{number:val('number')}:{})};
        insert(point,type,t,false);
      }
      s.commit();
      if(back)back();
    });
    if(back)$('cancel').onclick=back;
  }
  function editMeter(b){edit('meter',activeTime('meter',b));}
  function list(view='events',page=0,filter=''){
    if(s.recording)return toast('请先结束录制');
    const tabs={events:'通道事件',time:'速度与拍号',notes:'音符',marker:'标记'};
    const options=view==='time'?['tempo','meter']:view==='notes'?['note']:view==='marker'?['marker']:types.slice(1,6);
    const names={cc:'控制器 CC',poly:'复音触后',note:'音符',marker:'标记'};
    let rows=[];
    const add=(item,type,beat=item.beat)=>rows.push({item,type,beat});
    if(view==='time'){
      for(const type of options){add(s.p,type,0);for(const e of array(type))add(e,type);}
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
        case 'marker':return e.text;
        case 'note':return Project.noteName(e.midiNote)+'　'+formatted(E.keyUp(e)-e.startTime)+' 拍　力度 '+e.velocity+(e.tail?'　延音 +'+formatted(e.tail):'');
        default:return E.label(e)+'　'+e.value;
      }
    };
    modal('事件列表',`<div class="eventTabs row">${Object.entries(tabs).map(([k,name])=>'<button data-tab="'+k+'" class="'+(k===view?'on':'')+'">'+name+'</button>').join('')}</div>
      <div class="eventHead row"><small>${view==='events'||view==='notes'?esc(trackName(s.current))+' · '+(s.current.channel==null?'自动通道':'CH '+(s.current.channel+1)):'工程'}　${rows.length} 项</small>
      <span class="spacer"></span>${view==='events'?'<select id="eventFilter" aria-label="筛选消息"><option value="">所有事件</option>'+items+'</select>':''}
      <select id="newType" aria-label="新增类型">${items}</select><button class="primary" id="newPoint">添加</button></div>
      <div class="eventList">${shown.map((e,i)=>'<div data-index="'+i+'"><button title="定位到此处" data-go>'+formatted(e.beat)+' 拍</button><button data-edit>'+esc(describe(e))+'</button><button data-delete title="删除" '+(e.item===s.p?'disabled':'')+'>'+icon('close')+'</button></div>').join('')||'<p>没有事件。选择类型，在播放头处添加。</p>'}</div>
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
        dialog.close();s.seek(beat);roll.follow();
        if(type==='note'){s.selected=new Set([item]);roll.focusTrack(s.current);s.change('selection');}
        else if(!['marker'].includes(type))select(type,item.number);
      };
      row.querySelector('[data-edit]').onclick=()=>edit(type,item,{},back);
      row.querySelector('[data-delete]').onclick=()=>{
        if(type==='note')s.current.notes=s.current.notes.filter(n=>n!==item);
        else if(type==='marker')s.p.markers=s.p.markers.filter(n=>n!==item);
        else remove(item,type);
        s.commit();back();
      };
    });
  }
  return {menu,select,custom,inside,activeTime,markers,draw,hover,context,begin,move,end,wheel,list,editMeter,edit};
})();
