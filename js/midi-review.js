'use strict';

I18n.add({'MIDI 导入检查…':'Inspect MIDI import…'});
actionIcons.set('MIDI 导入检查…','search');

// A modeless report, opened on demand. The file picker, audio transport
// and project load do not wait on a sample scan.
const MidiReview=(()=>{
  const tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const count=n=>Number(n).toLocaleString('en-US');
  const range=(lo,hi)=>lo===hi?String(lo):lo+'–'+hi;
  const span=a=>range(a.min,a.max);
  const chan=t=>(t.midiPort?SmfPorts.label(t)+' / ':'')+(t.midiGroup!=null?'G'+(t.midiGroup+1)+' / ':'')+(t.channel==null?tr('自动','Auto'):'CH '+(t.channel+1));
  const pitch=k=>k>=0&&k<=127&&Number.isInteger(k)?Project.noteName(k):'MIDI '+formatted(k);
  const labels={
    gm:['GM 代奏','GM fallback'],binding:['原库待匹配','Bank fallback'],patch:['缺少音色','Missing preset'],
    extension:['同音色延展','Extended range'],sample:['无对应采样','No sample'],program:['程序消息','Program messages'],bank:['音色库选择','Bank select'],
    ump:['MIDI 2.0 控制器','MIDI 2.0 controls'],perNote:['逐音表情点','Per-note controls'],
    bend:['弯音','Pitch bend'],expression:['表情','Expression'],volume:['音量','Volume'],
    damper:['延音踏板','Sustain'],sostenuto:['选择延音','Sostenuto'],soft:['弱音踏板','Soft pedal'],
    mod:['调制','Modulation'],pressure:['通道压力','Channel pressure'],poly:['复音压力','Poly pressure'],
    cc:['其他控制器','Other controls'],tempo:['速度变化','Tempo changes'],meter:['拍号变化','Meter changes']
  };
  const label=k=>labels[k]?tr(...labels[k]):k;
  const pageSize=24;
  let view=null;
  function close(restore=false){
    const v=view;if(!v)return;
    view=null;v.job?.cancel();cancelAnimationFrame(v.frame);
    clearInterval(v.timer);v.observer.disconnect();v.signals.abort();
    v.el.remove();
    if(restore&&$('project').offsetWidth)$('project').focus({preventScroll:true});
  }
  function stale(v){
    if(!v||view!==v)return true;
    if(!v.job?.stale())return false;
    if(s.recording||!v.el.isConnected){close();return true;}
    if(!v.outdated){
      v.outdated=true;v.job.cancel();cancelAnimationFrame(v.frame);
      v.el.setAttribute('aria-busy','false');delete v.el.dataset.ready;
      $('miResult').hidden=$('miProgress').hidden=true;
      $('miNotice').hidden=false;
      $('miNotice').textContent=tr('工程或音色库已变化，请重新检查。','Project or bank changed. Refresh to check again.');
      $('miRefresh').focus({preventScroll:true});
    }
    return true;
  }
  function locate(v,point){
    if(!point||stale(v)||roll.down||trackDrag||s.recording)return;
    const {t,n,beat,event}=point,index=t?s.p.tracks.indexOf(t):-1;
    if(t&&index===-1)return;
    if(Number.isFinite(beat)&&!s.canJump(beat))return;
    close();
    if(!$('stage').hidden)Stage.mode(false);
    if(Arrangement.visible())Arrangement.open(false);
    if(t){
      s.choose(index);
      if(n&&t.visible&&s.owners.get(n)===t){s.selected.add(n);s.change('selection');}
      if(!t.visible)toast(tr('此轨已隐藏，显隐状态保持不变。','Track is hidden. Visibility is unchanged.'));
    }
    if(Number.isFinite(beat)){
      s.seek(beat,{jump:true});
      roll.left=Math.max(0,beat-roll.visible*.32);
    }
    if(t?.visible){
      if(roll.parts?.on)roll.parts.focus(t);
      else if(n){
        roll.updatePitches();
        const k=roll.pitches?roll.pitchIndex[n.midiNote]:n.midiNote;
        if(k>=0)roll.center=k;
      }
    }
    if(event&&['tempo','meter','cc','bend','pressure','poly','program'].includes(event.type))Lanes.select(event.type,event.number);
    roll.draw();
    const ref=s.documentRef;
    requestAnimationFrame(()=>{
      if(ref!==s.documentRef||!t||s.current!==t)return;
      const rail=$('tracks'),row=rail.querySelector('[data-index="'+index+'"]');
      if(!row)return;
      const a=row.getBoundingClientRect(),b=rail.getBoundingClientRect();
      if(a.top<b.top)rail.scrollTop+=a.top-b.top;
      else if(a.bottom>b.bottom)rail.scrollTop+=a.bottom-b.bottom;
      Motion.reveal?.(row.querySelector('.trackDetails'),2);
    });
  }
  function summary(data){
    const source=data.source,tracks=data.tracks.length,raw=source?.format!==2&&source;
    const text=[],marks=[];
    if(source){
      const div=source.division;
      text.push('SMF '+source.format,div&32768?'SMPTE '+((256-(div>>8))===29?'29.97':256-(div>>8))+' fps':div+' PPQ');
      if(source.format===2)marks.push(tr('独立序列 ','Sequence ')+(source.index+1)+' / '+source.total);
      else{
        const terms=[['notes','含音','with notes'],['controls','纯控制','controls only'],['timing','节拍与调性','timing / key'],['other','信息或空轨','metadata / empty']];
        for(const [type,zh,en] of terms)if(source[type])marks.push(count(source[type])+' '+tr(zh,en));
      }
    }else text.push(s.p.midi2?'MIDI 2.0':tr('当前工程','Current project'),s.p.ppq+' PPQ');
    text.push(count(data.notes)+' '+tr('音符','notes'));
    $('miInfo').textContent=text.join(' · ');
    const values=[
      [raw?raw.total:tracks,raw?tr('文件源轨','Source tracks'):tr('编辑轨','Editor tracks')],
      [data.parts,tr('演奏轨','Playing parts')],
      [data.covered,tr('采样完整','Fully mapped')]
    ];
    $('miFlow').innerHTML=values.map(([n,text])=>'<span><b>'+count(n)+'</b>'+text+'</span>').join(icon('right'));
    const facts=[];
    const ports=SmfPorts.group(s.p.tracks);
    if(ports.size>1)facts.push(count(ports.size)+tr(' 个文件端口',' file ports'));
    if(s.p.midiFile)facts.push(tr('含 MIDI 原件','Original MIDI embedded'));
    if(raw)facts.push(count(tracks)+' '+tr('编辑轨','editor tracks'));
    if(data.controls)facts.push(count(data.controls)+' '+tr('纯控制轨','control parts'));
    if(data.drums)facts.push(count(data.drums)+' '+tr('鼓轨','drum parts'));
    if(data.shared)facts.push(count(data.shared)+' '+tr('共用通道','shared channels'));
    if(data.system)facts.push('SysEx ×'+count(data.system.total));
    facts.push(tr('力度 ','Velocity ')+(data.active?span(data.range):'—'));
    $('miOrigin').hidden=!marks.length;
    $('miOrigin').textContent=(raw?tr('源文件  ','Source  '):'')+marks.join(' · ');
    $('miScope').textContent=facts.join(' · ');
    $('miMapping').textContent=tr('采样覆盖 ','Sample coverage ')+count(data.matched)+' / '+count(data.active);
    $('miMapping').classList.toggle('miGap',data.matched<data.active);
    $('miMapping').title=tr('演奏轨含有效按键。按音符起点的音色、音高和力度检查采样，不考虑静音和音量。','Playing parts have active notes. Coverage checks the preset, pitch and velocity at attack, independently of track mute and volume.');
    $('miOrigin').title=tr('一个源轨可按通道和音色拆成多条编辑轨。节拍和文本归入工程。','Channels and programs can split a source track into several editor tracks. Timing and text belong to the project.');
    $('miFirst').hidden=!data.first;
    $('miFirst').innerHTML=icon('cue')+tr('首个问题','First issue');
    $('miFirst').onclick=()=>locate(view,data.first);
  }
  function systemRow(row){
    const {kind,format,kit,ch}=row;
    const percent=x=>formatted(x*100)+'%';
    const port=row.port<256?'P'+(row.port+1):'D'+(row.port-255);
    let title='SysEx',info;
    if(kind==='init'){
      title=format+tr(' 初始化',' initialization');
      info=tr('仅清除本地鼓道与主音量推断','Clears only local part and volume estimates');
    }else if(kind==='role'){
      title=format+' · CH '+(ch+1)+' · '+(kit?tr('鼓组','Drums'):tr('旋律','Melody'));
      info=tr('本机近似，显式银行优先','Local estimate, explicit banks take priority');
    }else if(kind==='volume'){
      title=format+' · '+tr('主音量','Master volume');
      info=(row.min===row.max?percent(row.min):percent(row.min)+'–'+percent(row.max))+(row.zeroBeat!=null?tr(' · 首次静音',' · first mute'):tr(' · 文件设定值',' · file value'));
    }else{
      const why={
        checksum:tr('GS 校验失败','Invalid GS checksum'),
        identity:tr('接收通道保持默认','Default routing retained'),
        routing:tr('接收通道另有分配','Part routing may differ'),
        addressed:tr('指定了其他设备','Different device ID'),
        outside:tr('没有适用的未绑定音轨','No eligible unbound track'),
        muted:tr('原轨全部或部分静音','Source fully or partly muted'),
        other:tr('分包或未支持的内容','Split or unsupported data')
      };
      info=why[kind]+tr(' · 仅保留',' · file only');
    }
    return {...row,beat:row.zeroBeat??row.beat,title,kind:'system-'+kind,detail:port+' · '+info};
  }
  function notices(data){
    const list=(data.source?.warnings||[]).filter(w=>!data.system||w!=='已保留 SysEx，不向设备发送');
    const sys=data.system;
    if(!sys)return list;
    const text=[];
    if(sys.local)text.push(tr('本机近似 ','Local estimate ')+count(sys.local));
    if(sys.init)text.push(tr('识别初始化 ','Profiles ')+count(sys.init));
    if(sys.skipped)text.push(tr('仅保留 ','File only ')+count(sys.skipped));
    list.unshift('SysEx · '+text.join(' · ')+tr('。在「事件」查看，绝不发送至设备。','. See Events. Never sent to devices.'));
    if(sys.rows.some(r=>r.kind==='volume'&&r.min===0))list.push(tr(
      '文件主音量曾设为零，可在「事件」定位。','File master volume reaches zero. Locate it in Events.'));
    return list;
  }
  function events(data){
    const a=data.tempo,b=data.meter,decimal=n=>Math.round(n*100)/100;
    const out=[
      {...a,kind:'tempo',detail:range(decimal(a.min),decimal(a.max))+' BPM',event:{type:'tempo'},beat:a.beat??0},
      {...b,kind:'meter',detail:b.initial+(b.last&&b.last!==b.initial?' → '+b.last:''),event:{type:'meter'},beat:b.beat??0}
    ];
    for(const row of data.system?.rows||[])out.push(systemRow(row));
    for(const key of Object.keys(labels)){
      const item=data.events[key];if(!item)continue;
      const e=item.event||{};
      const parts=[chan(key==='program'&&data.change?data.change.t:item.t)];
      if(e.type==='cc'&&key!=='cc'&&key!=='bank')parts.push('CC '+e.number);
      if(key==='bank')parts.push('CC 0 / 32');
      if(key==='program'){
        parts.push(tr('切换 ','Changes ')+count(data.changes));
        if(data.change)parts.push(data.change.from+' → '+data.change.to);
      }else if(key!=='cc'&&key!=='bank'&&item.min!=null)parts.push(span(item));
      out.push({...item,...(key==='program'?data.change:null),detail:parts.join(' · ')});
    }
    return out;
  }
  function navi(v,button,point){
    if(!point){button.disabled=true;return;}
    button.onclick=()=>locate(v,point);
    const pos=Number.isFinite(point.beat)?tr('第 ','Beat ')+formatted(point.beat)+tr(' 拍',''):'';
    button.title=[button.title||button.textContent,tr('定位','Locate'),pos].filter(Boolean).join(' · ');
    button.setAttribute('aria-label',button.title);
  }
  function item(title,info,badge,ink){
    const b=document.createElement('button');
    b.type='button';b.className='miItem';
    if(ink)b.style.setProperty('--part',ink);
    b.innerHTML='<span class="miName"><strong>'+esc(title)+'</strong><small>'+esc(info)+'</small></span>'+
      '<span class="miBadge">'+esc(badge)+'</span>'+icon('right');
    b.title=[title,info,badge].filter(Boolean).join(' · ');
    return b;
  }
  function trackRow(v,r,issue){
    const {t}=r,focus=issue||r.first;
    const patch=focus||r.patch||{requested:t.patch,actual:t.patch};
    const mapping=patch.requested+(patch.requested===patch.actual?'':' → '+patch.actual);
    const detail=[];
    const src=v.job.result.source;
    if(src&&src.format!==2&&r.source!=null&&r.source<src.total)detail.push(tr('源 ','Src ')+(r.source+1));
    detail.push(chan(t)+(r.channel.count>1?' ↔':''),mapping);
    if(focus)detail.push((focus.edge!=null?pitch(focus.edge)+' → ':'')+pitch(focus.pitch)+' · V'+focus.n.velocity);
    else if(r.active)detail.push('V'+range(r.min,r.max));
    if(r.channel.events.program)detail.push('PC ×'+count(r.channel.events.program.count));
    if(!r.audible)detail.push(tr('静音','Muted'));
    const badge=focus?label(focus.kind)+' ×'+count(r.issues[focus.kind].count):
      r.active?count(r.active)+' '+tr('音符','notes'):r.firstEvent?tr('控制','Controls'):r.notes?tr('已静音','Muted'):tr('空轨','Empty');
    const title=pad(r.index+1)+'  '+displayTrackName(t)+(r.drum?tr(' · 鼓组',' · Drums'):'');
    const b=item(title,detail.join(' · '),badge,t.color);
    b.dataset.trackIndex=r.index;
    if(focus){
      b.dataset.issue=focus.kind;b.classList.add(focus.kind==='gm'||focus.kind==='binding'||focus.kind==='extension'?'substitute':'missing');
      if(focus.kind==='extension')b.title+=' · '+tr('内置音色以边界采样演奏原音高，MIDI 不变','The built-in bank plays the original pitch using the edge sample. MIDI stays unchanged.');
      if(focus.kind==='binding')b.title+=' · '+(t.fontName||t.fontId);
    }
    if(r.programs>1)b.title+=' · '+count(r.programs)+(r.more?'+':'')+' '+tr('音色','presets');
    const n=r.attack||r.firstNote;
    navi(v,b,focus||{t,n,beat:n?.startTime??r.firstEvent?.beat,event:n?null:r.firstEvent});
    return b;
  }
  function eventRow(v,e){
    const b=item(e.title||label(e.kind),e.detail,(e.count?'×'+count(e.count):tr('固定','Fixed')),e.t?.color);
    b.dataset.event=e.kind;navi(v,b,e);return b;
  }

  function curveRow(v,line){
    const target=line.change||line,e=target.event,t=target.t;
    let title=e.type==='cc'?I18n.t(MidiEvents.label(e)):label(e.type);
    if(e.type==='poly')title+=' '+pitch(e.number);
    const raw=line.native?range(line.low,line.high)+' · 32 bit':span(line);
    const prefix=chan(t)+' · ×'+count(line.count)+' · '+displayTrackName(t);
    const changes=line.changes?count(line.changes)+tr(' 次变化',line.changes===1?' change':' changes'):tr('固定','Fixed');
    const b=item(title,prefix,changes,t.color);
    b.dataset.curve=e.type+(e.number??'');
    const detail=document.createElement('small');
    detail.textContent=raw;
    const badge=b.querySelector('.miBadge');
    badge.append(detail);
    const messages=count(line.count)+tr(' 条消息',line.count===1?' message':' messages');
    b.title=[title,chan(t),displayTrackName(t),messages,raw,changes,line.changes?tr('首次变化','First change'):tr('首条消息','First message')].join(' · ');
    if(line.changes){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.classList.add('miPlot');svg.setAttribute('aria-hidden','true');
      svg.setAttribute('viewBox','-1 -1 82 24');
      const y=value=>Math.round(20-18*(value-line.low)/(line.high-line.low));
      let path='M'+line.start*2+' '+y(line.first);
      for(const p of line.points){
        path+='H'+p.x*2+'V'+y(p.lo);
        if(p.hi!==p.lo)path+='V'+y(p.hi)+'V'+y(p.last);
      }
      const graph=document.createElementNS(svg.namespaceURI,'path');
      graph.setAttribute('d',path+'H80');
      svg.append(graph);badge.before(svg);
    }else b.classList.add('miStatic');
    navi(v,b,target);
    return b;
  }
  function curveHeader(data){
    const {cc,bend,pressure,poly}=data.controlTotals;
    const info=document.createElement('p');
    info.className='miCounts';
    info.textContent=[tr('弯音 ','Bend ')+count(bend),'CC '+count(cc),tr('触后 ','Pressure ')+count(pressure+poly)].join(' · ');
    const sub=document.createElement('small');
    sub.textContent=!data.curves.length?tr('没有这些消息。力度见音轨，变速见事件。','None found. See Tracks for velocity and Events for tempo.'):
      !data.moving?tr('每条曲线的值都固定。点击查看首条消息。','All lanes have constant values. Select one to locate its first message.'):
      count(data.moving)+tr(' 条曲线有变化 · 点击定位首次变化',data.moving===1?' changing lane · Select to find the first change':' changing lanes · Select to find the first change');
    info.append(sub);
    info.title=tr('按文件端口、组和通道分别核对相邻消息。图示为各曲线的数值范围与所在通道的事件时间。','Compares consecutive messages per port, group and channel. Each graph spans the lane’s value range and the channel’s event timeline.');
    return info;
  }

  function paint(v,animate=true){
    const d=v.job.result;
    if(!d||stale(v))return;
    const warnings=notices(d);
    const rows=v.tab==='tracks'?d.tracks:v.tab==='check'?d.check:v.tab==='curves'?d.curves:v.events;
    const size=rows.length+(v.tab==='check'?warnings.length:0);
    const list=$('miRows'),top=v.page*pageSize,limit=Math.min(size,top+pageSize);
    const fragment=document.createDocumentFragment();
    if(v.tab==='curves')fragment.append(curveHeader(d));
    for(let i=top;i<limit;i++){
      if(i>=rows.length){
        const text=document.createElement('p');text.className='miWarn';
        text.textContent=I18n.t(warnings[i-rows.length]);fragment.append(text);continue;
      }
      const row=rows[i];
      fragment.append(v.tab==='tracks'?trackRow(v,row):v.tab==='check'?trackRow(v,row.r,row.issue):v.tab==='curves'?curveRow(v,row):eventRow(v,row));
    }
    if(!size&&v.tab!=='curves'){
      const empty=document.createElement('p');
      empty.className='miEmpty';empty.textContent=tr('未发现音色或采样缺口。','No missing presets or samples found.');
      fragment.append(empty);
    }
    list.replaceChildren(fragment);list.scrollTop=0;
    if(animate)Motion.reveal?.(list,3);
    const entries={tracks:[tr('音轨','Tracks'),d.tracks.length],check:[tr('需关注','Review'),d.check.length+warnings.length],
      events:[tr('事件','Events'),v.events.length],curves:[tr('曲线','Curves'),d.curves.length]};
    for(const b of $('miTabs').children){
      const [text,n]=entries[b.dataset.tab];
      const quantity=document.createElement('span');quantity.textContent=' '+count(n);
      b.replaceChildren(text,quantity);b.setAttribute('aria-label',text+' '+count(n));active(b,b.dataset.tab===v.tab);
    }
    $('miPager').hidden=size<=pageSize;
    $('miPage').textContent=count(size?top+1:0)+'–'+count(limit)+' / '+count(size);
    $('miBack').disabled=top===0;$('miNext').disabled=limit===size;
  }
  function localize(v){
    $('miTitle').textContent=tr('MIDI 导入检查','MIDI import check');
    $('miTabs').setAttribute('aria-label',tr('检查内容','Report sections'));
    for(const [id,zh,en] of [
      ['miRefresh','重新检查','Refresh report'],['miClose','关闭','Close'],
      ['miBack','上一页','Previous page'],['miNext','下一页','Next page']]){
      const b=$(id);b.title=tr(zh,en);b.setAttribute('aria-label',b.title);
    }
    if(v.outdated)$('miNotice').textContent=tr('工程或音色库已变化，请重新检查。','Project or bank changed. Refresh to check again.');
    else if(v.job?.done){summary(v.job.result);v.events=events(v.job.result);paint(v,false);}
    else $('miNotice').textContent=tr('正在核对音色和采样…','Checking presets and samples…');
  }
  function scan(v){
    if(s.recording||!v.el.isConnected)return;
    cancelAnimationFrame(v.frame);v.job?.cancel();
    v.outdated=false;v.job=MidiCheck.create(s);v.page=0;
    const progress=$('miProgress'),note=$('miNotice');
    progress.value=0;progress.hidden=note.hidden=false;$('miResult').hidden=true;
    v.el.setAttribute('aria-busy','true');delete v.el.dataset.ready;
    localize(v);
    function step(){
      if(stale(v))return;
      try{
        if(!v.job.advance(1536,4)){
          progress.value=v.job.progress;
          v.frame=requestAnimationFrame(step);
          return;
        }
        const d=v.job.result;
        v.tab=d.check.length||d.source?.warnings?.length||d.system?'check':'tracks';
        progress.hidden=note.hidden=true;note.replaceChildren();$('miResult').hidden=false;
        localize(v);Motion.reveal?.($('miResult'),4);
        v.el.dataset.ready='1';v.el.setAttribute('aria-busy','false');
      }catch{
        v.job.cancel();
        progress.hidden=true;note.hidden=false;$('miResult').hidden=true;
        note.textContent=tr('检查未完成，请重新检查。','Unable to finish. Refresh to try again.');
        v.el.setAttribute('aria-busy','false');
      }
    }
    v.frame=requestAnimationFrame(step);
  }
  function open(){
    if(s.recording||roll.down||trackDrag||dialog.open)return;
    if(view){view.el.focus({preventScroll:true});return;}
    flyouts.close();
    const el=document.createElement('section');
    el.id='midiReview';el.tabIndex=-1;el.translate=false;
    el.setAttribute('role','dialog');el.setAttribute('aria-modal','false');el.setAttribute('aria-labelledby','miTitle');
    el.innerHTML='<div class="miHeader">'+icon('search')+'<h2 id="miTitle"></h2><span class="spacer"></span>'+
      '<button id="miRefresh">'+icon('refresh')+'</button><button id="miClose">'+icon('close')+'</button></div>'+
      '<div id="miNotice" role="status"></div><progress id="miProgress" aria-labelledby="miNotice" max="1"></progress>'+
      '<div id="miResult" hidden><div class="miTop"><div id="miInfo"></div><div id="miFlow"></div>'+
      '<div id="miOrigin"></div><div id="miScope"></div><div class="miStatus"><output id="miMapping"></output>'+
      '<button id="miFirst"></button></div></div><div id="miTabs" role="group">'+
      '<button data-tab="tracks"></button><button data-tab="check"></button><button data-tab="events"></button><button data-tab="curves"></button></div>'+
      '<div id="miRows"></div><div id="miPager" hidden><button id="miBack">'+icon('right')+'</button>'+
      '<output id="miPage"></output><button id="miNext">'+icon('right')+'</button></div></div>';
    document.body.append(el);
    const signals=new AbortController(),opt={signal:signals.signal};
    const observer=new MutationObserver(()=>{
      if(view!==v)return;
      if(dialog.open)close();else localize(v);
    });
    const v=view={el,signals,observer,tab:'tracks',page:0};
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    observer.observe(dialog,{attributes:true,attributeFilter:['open']});
    $('miRefresh').onclick=()=>scan(v);
    $('miClose').onclick=()=>close(true);
    $('miTabs').onclick=e=>{
      const tab=e.target.closest('button')?.dataset.tab;
      if(!tab||v.tab===tab)return;
      v.tab=tab;v.page=0;paint(v);
    };
    $('miBack').onclick=()=>{v.page--;paint(v);};
    $('miNext').onclick=()=>{v.page++;paint(v);};
    el.onkeydown=e=>{
      if(e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return;
      if(e.code==='Space'||e.code==='Enter'){
        if(e.target.closest('button'))e.stopPropagation();
        return;
      }
      if(!['ArrowDown','ArrowUp','PageDown','PageUp','Home','End'].includes(e.code))return;
      e.stopPropagation();e.preventDefault();
      if(!v.job.done||v.outdated)return;
      const next=e.code.endsWith('Down');
      if(e.code.startsWith('Page')){
        const b=$(next?'miNext':'miBack');
        if(!b.disabled)b.click();
      }
      const rows=[...$('miRows').querySelectorAll('button')];
      const i=rows.indexOf(e.target),index=e.code==='End'?rows.length-1:e.code==='Home'||e.code.startsWith('Page')?0:
        i===-1?(next?0:rows.length-1):Math.max(0,Math.min(rows.length-1,i+(next?1:-1)));
      rows[index]?.focus();
    };
    document.addEventListener('keydown',e=>{
      if(e.code!=='Escape'||e.isComposing||dialog.open||flyouts.visible())return;
      e.preventDefault();e.stopImmediatePropagation();close(true);
    },{capture:true,...opt});
    document.addEventListener('pointerdown',e=>{
      if(!el.contains(e.target)&&!e.target.closest('#language,#play,#stop'))close();
    },{capture:true,...opt});
    const position=()=>{
      const top=$('project').getBoundingClientRect().bottom;
      el.style.setProperty('--miTop',Math.max(9,Math.min(top+12,innerHeight*.2))+'px');
    };
    window.addEventListener('resize',position,opt);
    window.addEventListener('pagehide',()=>close(),opt);
    v.timer=setInterval(()=>stale(v),450);
    position();scan(v);el.focus({preventScroll:true});Motion.reveal?.(el,5);
  }
  return {open,close};
})();
