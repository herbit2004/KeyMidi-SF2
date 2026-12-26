'use strict';

I18n.add({'条件筛选…':'Filter notes…','筛选与批处理':'Filter & batch edit','声部 · 异常':'Voices · checks'});
actionIcons.set('条件筛选…','search');

function selectEditor(track=null){
  if(s.recording||roll.down)return;
  const ctx=SelectPlus.context(s.p),p=ctx.p,ppq=ctx.ppq,original=new Set(s.selected);
  const tr=(ch,en)=>I18n.lang==='en'?en:ch,any=tr('不限','Any');
  const tracks=p.tracks.map((t,i)=>[i,(i+1)+' · '+displayTrackName(t)+(t.visible?'':' ◌')]);
  const instruments=new Map();
  for(const t of ctx.tracks.filter(t=>t.kit)){
    const preset=patchFor(t.t.patch,t.t);
    for(const {n} of t.rows){
      const k=Project.pitch(t.t,n.midiNote);
      if(!instruments.has(k)){
        const r=preset?.regions.find(r=>r.lo<=k&&r.hi>=k&&r.soft<=n.velocity&&r.hard>=n.velocity);
        instruments.set(k,k+' · '+(r?.sample.name||Project.noteName(n.midiNote)));
      }
    }
  }
  const number=(key,min,max,ph='',value='',step=1)=>'<input id="sp'+key+'" type="number" min="'+min+'" max="'+max+
    '" step="'+step+'" placeholder="'+ph+'" value="'+value+'">';
  const choice=(key,options)=>'<select id="sp'+key+'">'+options.map(([key,label])=>'<option value="'+key+'">'+esc(label)+'</option>').join('')+'</select>';
  const field=(label,body)=>'<label><span>'+label+'</span>'+body+'</label>';
  const pair=(label,from,to)=>'<div class="spPair"><span>'+label+'</span>'+from.replace('<input ','<input aria-label="'+label+tr(' 下限',' minimum')+'" ')+'<i>–</i>'+
    to.replace('<input ','<input aria-label="'+label+tr(' 上限',' maximum')+'" ')+'</div>';
  const tabNames=[tr('音符','Notes'),tr('节奏与声部','Rhythm & voice'),tr('检查','Checks')];
  const flags={review:tr('全部疑点','All warnings'),duplicate:tr('同刻重复','Duplicates'),overlap:tr('同音重叠','Overlaps'),
    short:tr('超短音','Very short'),velocity:tr('异常力度','Velocity outliers'),zero:tr('零力度','Zero velocity'),accent:tr('重音','Accents')};
  const kinds={select:tr('仅选中','Select only'),edit:tr('批量调整','Adjust notes'),extract:tr('提取到新轨','Extract to new track'),
    copy:tr('复制到新轨','Copy to new track'),move:tr('移入其他轨','Move to track'),mute:tr('静音','Mute notes')};
  const errors={pitch:tr('音名示例  C、Eb、G4 或 60','Try C, Eb, G4 or 60'),part:tr('拍位从 1 开始，用逗号分隔','Use beat numbers from 1, separated by commas'),
    limits:tr('下限不能大于上限','Minimum exceeds maximum'),range:tr('终点需晚于起点','End must follow start'),
    transpose:tr('移调超出 MIDI 音域','Pitch exceeds the MIDI range'),time:tr('调整后超出时间范围','Time outside the project range'),
    bad:tr('请检查标出的数值','Check the highlighted values'),track:tr('请选择目标轨道','Choose a target track')};
  const range=p.range;
  const scopeOptions=[['current',tr('当前轨','Current track')],['visible',tr('可见音轨','Visible tracks')],['all',tr('全部音轨','All tracks')],['custom',tr('指定多轨','Pick tracks')],...tracks];
  if(original.size)scopeOptions.unshift(['selected',tr('原选区','Initial selection')]);
  const windowOptions=[['full',tr('全部时间','All time')],...(range?[['loop','A–B']]:[]),['bounds',tr('自定起止','Custom range')]];
  const total=p.tracks.reduce((count,t)=>count+t.notes.length,0);
  const filters=[
    pair(tr('音高','Pitch'),number('min',0,127,'0'),number('max',0,127,'127'))+
    field(tr('音名','Names'),'<input id="spnames" maxlength="256" placeholder="C, Eb, G4, 60" autocomplete="off" spellcheck="false">')+
    pair(tr('力度','Velocity'),number('soft',0,127,'0'),number('loud',0,127,'127'))+
    pair(tr('时值','Duration')+' · ticks',number('short',0,1e11,'0','','any'),number('long',0,1e11,'∞','','any'))+
    field(tr('鼓件','Drum'),choice('kit',[['any',any],['pitched',tr('非鼓组','Pitched only')],['drums',tr('所有鼓件','All drums')],...[...instruments].sort(([a],[b])=>a-b)]))+
    field(tr('状态','Status'),choice('state',[['any',any],['on',tr('有效音符','Active notes')],['off',tr('静音或零力度','Muted or zero')]]))+
    '<small>♩ = '+ppq+' ticks · '+tr('时值不含踏板延音','Duration excludes pedal tails')+'</small>',
    field(tr('声部','Voice'),choice('voice',[['any',any],['top',tr('最高音','Highest')],['bottom',tr('最低音','Lowest')],
      ['topChord',tr('仅和弦最高音','Chord tops only')],['bottomChord',tr('仅和弦最低音','Chord bottoms only')]]))+
    field(tr('小节内拍位','Beat in bar'),'<input id="spparts" maxlength="128" placeholder="1, 3" inputmode="text">')+
    field(tr('拍内位置','Subdivision'),choice('rhythm',[['any',any],['on',tr('正拍','On the beat')],['off',tr('非正拍','Off the beat')],
      ['1/2',tr('后半拍','Half beat')],['1/3',tr('三连音 · 2','Triplet · 2')],['2/3',tr('三连音 · 3','Triplet · 3')],['1/4',tr('四等分 · 2','Quarter · 2')],['3/4',tr('四等分 · 4','Quarter · 4')]]))+
    field(tr('容差','Tolerance')+' · ticks',number('tolerance',0,ppq,'0',0))+
    '<small>'+tr('按本地拍号从第 1 拍计数。声部只比较同轨同时起音的非鼓音符。','Beats start at 1 in each meter. Voices compare simultaneous attacks per track, excluding drums.')+'</small>',
    field(tr('查找','Find'),choice('check',[['any',any],...Object.entries(flags)]))+
    field(tr('超短阈值','Shorter than')+' · ms',number('ms',1,500,'12',12))+
    '<label class="spGuard"><input type="checkbox" id="spprotect" checked>'+tr('跳过密集起音和鼓组的超短与重叠','Skip fast runs and drums for short notes and overlaps')+'</label>'+
    '<small id="spExplanation"></small>'
  ];
  modal('筛选与批处理','<div id="spMain"><section id="spFilters"><div class="spSource">'+
    field(tr('范围','Source'),choice('scope',scopeOptions))+field(tr('时间','Time'),choice('window',windowOptions))+'</div>'+
    '<div id="spTracks" hidden>'+tracks.map(([k,v])=>'<label translate="no"><input type="checkbox" value="'+k+'" '+(p.tracks[k].visible?'checked':'')+'>'+esc(v)+'</label>').join('')+'</div>'+
    '<div id="spTime" hidden>'+pair(tr('起止拍','Beats')+' · ♩',number('start',0,1e7,'0','','any'),number('end',0,1e7,'∞','','any'))+'</div>'+
    '<div id="spTabs">'+tabNames.map((v,i)=>'<button aria-controls="spPanel'+i+'" data-tab="'+i+'">'+v+'</button>').join('')+'</div>'+
    filters.map((f,i)=>'<div class="spPanel" id="spPanel'+i+'" hidden>'+f+'</div>').join('')+'</section>'+
    '<section id="spReview"><div class="row"><output id="spCount" role="status"></output><span class="spacer"></span>'+
    '<button id="spAll">'+tr('全部勾选','Check all')+'</button></div>'+
    '<canvas id="spPlot" aria-label="'+tr('匹配音符与处理后预览','Matching notes and edits')+'"></canvas>'+
    '<div class="row spPaging"><small>'+tr('小节.拍 · 音高 · 力度 · 时值','Bar.beat · pitch · vel · ticks')+'</small><span class="spacer"></span>'+
    '<button id="spPrev" title="'+tr('上一页','Previous page')+'">‹</button><output id="spPage"></output><button id="spNext" title="'+tr('下一页','Next page')+'">›</button></div>'+
    '<div id="spHits"></div></section>'+
    '<section id="spBatch">'+field(tr('操作','Action'),choice('kind',Object.entries(kinds)))+
    '<div id="spEdit" hidden>'+field(tr('移调','Semitones'),number('pitch',-127,127,'0'))+field(tr('位移','Shift')+' · ticks',number('offset',-1e10,1e10,'0'))+
    '<div class="spChange">'+choice('velocityType',[['delta',tr('力度 ±','Velocity ±')],['velocity',tr('力度 =','Velocity =')]])+number('value',-127,127,'0')+'</div>'+
    '<div class="spChange">'+choice('lengthType',[['scale',tr('时值 %','Duration %')],['ticks',tr('时值 ticks','Set ticks')]])+number('length',1,1e10,'100')+'</div></div>'+
    '<div id="spExtract" hidden>'+field(tr('轨道名','Track name'),'<input id="splabel" maxlength="52" placeholder="'+tr('沿用原名','Use source name')+'">')+'</div>'+
    '<div id="spMove" hidden>'+field(tr('目标','Target'),choice('track',tracks))+'</div><small id="spHint"></small></section></div>'+
    '<div class="buttons" id="spFoot"><button id="spReset">'+icon('reset')+tr('重置','Reset')+'</button><button id="spPlay"></button><span class="spacer"></span>'+
    '<button id="spCancel">'+tr('取消','Cancel')+'</button><button class="primary" id="spOK"></button></div>',true);
  dialog.classList.add('selectEditor');
  const el=k=>$('sp'+k),val=k=>el(k).value,num=k=>val(k)===''?undefined:+val(k);
  const root=el('Main'),canvas=el('Plot'),panel=el('Hits'),ok=el('OK'),play=el('Play'),hint=el('Hint');
  const omitted=new Set(),pageSize=4;
  let page=0,found=[],filterError='',plan=null,stop,frame,accepted=false,selected=original;
  const checked=row=>!omitted.has(row.n);
  const now=()=>s.p===p&&dialog.open&&root.isConnected;
  const setPlay=on=>{play.innerHTML=icon(on?'stop':'play')+(on?tr('停止','Stop'):tr('试听','Preview'));};
  setPlay(false);
  for(const [key,label] of [['velocityType',tr('力度模式','Velocity mode')],['lengthType',tr('时值模式','Duration mode')],['value',tr('力度值','Velocity')],['length',tr('目标时长','Duration')]])el(key).setAttribute('aria-label',label);
  function tab(index){
    for(const button of el('Tabs').children){
      const i=+button.dataset.tab;
      active(button,i===index);el('Panel'+i).hidden=i!==index;
    }
  }
  for(const b of el('Tabs').children){
    b.onclick=()=>tab(+b.dataset.tab);
    b.onkeydown=e=>{
      if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
      e.preventDefault();
      const next=(+b.dataset.tab+(e.key==='ArrowRight'?1:2))%3;
      tab(next);el('Tabs').children[next].focus();
    };
  }
  function read(){
    const scope=val('scope'),q={};
    if(scope==='selected')q.selected=original;
    else if(scope==='visible')q.tracks=new Set(ctx.tracks.filter(r=>r.t.visible).map(r=>r.index));
    else if(scope==='custom')q.tracks=new Set($$('#spTracks input:checked').map(i=>+i.value));
    else if(scope!=='all')q.tracks=new Set([scope==='current'?s.active:+scope]);
    if(val('window')==='loop')Object.assign(q,range);
    if(val('window')==='bounds'){q.start=num('start');q.end=num('end');}
    for(const key of ['min','max','soft','loud','short','long','tolerance','ms'])q[key]=num(key);
    for(const key of ['names','state','voice','parts','rhythm','check'])q[key]=val(key);
    q.protect=el('protect').checked;
    q.kit=Number.isFinite(+val('kit'))?+val('kit'):val('kit');
    return q;
  }
  function controls(){
    const kind=val('kind'),edit=kind==='edit',copy=kind==='copy'||kind==='extract';
    el('Time').hidden=val('window')!=='bounds';
    el('Tracks').hidden=val('scope')!=='custom';
    el('Edit').hidden=!edit;el('Extract').hidden=!copy;el('Move').hidden=kind!=='move';
    el('value').min=val('velocityType')==='delta'?-127:0;
    el('length').placeholder=val('lengthType')==='scale'?'100':tr('保持','Keep');
    const explanations={
      duplicate:tr('同轨同音高同刻起音时，仅标记多余的音符，优先保留力度大、时值长的一枚。','Same track, pitch and onset. The strongest, then longest note stays unmarked.'),
      overlap:tr('同轨同音高再次起音时前一音仍未抬键。忽略踏板尾音。','The same pitch is struck while its previous key is still down. Pedal tails are ignored.'),
      velocity:tr('至少 6 枚音符。与中位数相差至少 36，且达到中位绝对偏差的 5 倍。鼓按鼓件分组。','At least six notes. Difference from the median ≥ 36 and ≥ 5 median absolute deviations. Drums use per-piece groups.'),
      accent:tr('比本轨或本鼓件力度中位数高至少 18。','At least 18 above the track or drum-piece median.'),
      short:tr('按实际速度与抬键计算。开启保护时，90 ms 内有其他起音的音符会跳过。','Uses local tempo and key-up. Protection skips attacks within 90 ms of another note.')
    };
    el('Explanation').textContent=explanations[val('check')]||tr('重音不计入疑点。检查只列出候选，可在结果中逐一取消勾选。','Accents are separate from warnings. Review candidates and uncheck any you want to keep.');
    for(const [i,panel] of $$('#spFilters .spPanel').entries()){
      el('Tabs').children[i].classList.toggle('used',[...panel.querySelectorAll('input,select')].some(a=>a.type==='checkbox'?!a.checked:a.type==='select-one'?a.selectedIndex!==0:a.value!==a.defaultValue));
    }
  }
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    canvas.width=w*dpr;canvas.height=h*dpr;
    const c=canvas.getContext('2d');c.scale(dpr,dpr);
    if(!found.length){
      c.font='12px system-ui';c.textAlign='center';c.fillStyle='#a0a5b7';
      c.fillText(tr('没有匹配音符','No matches'),w/2,h/2+4);return;
    }
    let a=Infinity,b=0,lo=127,hi=0;
    const preview=plan?.edits||[];
    for(const list of [found,preview])for(const {n} of list){
      a=Math.min(a,n.startTime);b=Math.max(b,Project.events.keyUp(n));lo=Math.min(lo,n.midiNote);hi=Math.max(hi,n.midiNote);
    }
    const x=(w-24)/Math.max(.05,b-a),step=Math.min(13,(h-36)/(hi-lo+1)),y=(h-20-(hi-lo+1)*step)/2;
    c.fillStyle='#ffffff0e';
    for(let i=Math.ceil(a);i<b;i+=Math.max(1,Math.ceil(24/x)))c.fillRect(12+(i-a)*x,0,1,h);
    for(const list of [found,preview])for(const {n,t} of list){
      const ghost=list===found,pos=12+(n.startTime-a)*x;
      c.fillStyle=ghost?'#bfc6d6':t.color;c.globalAlpha=ghost?.25:n.muted?.32:.55+.45*n.velocity/127;
      c.fillRect(pos,y+(hi-n.midiNote)*step+(ghost?0:step*.12),Math.max(2,SelectPlus.dur(n)*x-.8),Math.max(1,step*(ghost?.94:.66)));
      c.fillRect(pos,h-4,2,-n.velocity*14/127);
    }
  }
  function renderPage(){
    const pages=Math.max(1,Math.ceil(found.length/pageSize));
    page=bound(page,0,pages-1);
    el('Page').textContent=(page+1)+' / '+pages;el('Prev').disabled=!page;el('Next').disabled=page+1>=pages;
    panel.replaceChildren();
    for(const row of found.slice(page*pageSize,(page+1)*pageSize)){
      const {n,t,index}=row,where=ctx.map.locate(n.startTime),label=document.createElement('label');
      const reason=val('check')==='any'?'':val('check')==='review'?flags[row.flags.find(k=>k!=='accent')]:flags[val('check')];
      const details=pad(where.bar)+'.'+where.part+'  '+Project.noteName(n.midiNote)+'  '+Math.round(n.velocity)+'  '+Math.round(SelectPlus.dur(n)*ppq);
      label.style.setProperty('--part',t.color);
      label.innerHTML='<input type="checkbox"><b>'+details+'</b><span translate="no">'+esc(reason||(index+1)+' · '+displayTrackName(t))+'</span>';
      label.title=displayTrackName(t)+' · '+where.bar+'.'+where.part+'.'+where.tick+' · '+formatted(n.startTime)+' ♩';
      const box=label.firstElementChild;box.checked=checked(row);
      box.onchange=()=>{if(box.checked)omitted.delete(n);else omitted.add(n);compute(false);};
      panel.append(label);
    }
  }
  function compute(filter=true){
    cancelAnimationFrame(frame);frame=0;
    if(!now())return;
    stop?.();controls();
    plan=null;let error=filter?'':filterError;
    if(filter){
      page=0;
      try{
        if([...el('Filters').querySelectorAll('input:invalid')].some(i=>!i.closest('#spTime[hidden]')))throw Error('bad');
        found=SelectPlus.query(ctx,read());
      }catch(e){found=[];error=errors[e.message]||errors.bad;}
      filterError=error;renderPage();
    }
    const rows=found.filter(checked),kind=val('kind'),o={kind,track:+val('track'),label:val('label').trim(),suffix:tr('提取','Split')};
    if(kind==='edit'){
      o.pitch=num('pitch');o.offset=num('offset');o[val('velocityType')]=num('value');o[val('lengthType')]=num('length');
      if(el('Edit').querySelector('input:invalid'))error=errors.bad;
    }
    if(!error)try{plan=SelectPlus.plan(ctx,rows,o);}catch(e){error=errors[e.message]||errors.bad;}
    selected=new Set(rows.map(r=>r.n));s.selected=selected;s.change('selection');
    const hidden=plan?.edits.some(e=>!e.t.visible);
    const warn=plan?.limited?plan.limited+tr(' 音力度已限幅',' velocities clamped'):hidden?tr('应用时会显示命中的隐藏轨。','Matched hidden tracks will become visible.'):'';
    const desc=kind==='move'?tr('音符将使用目标轨音色与控制曲线。','Moved notes use the target sound and automation.'):
      kind==='copy'||kind==='extract'?tr('每个来源轨新建一轨，保留音色与控制曲线。','One new track per source, retaining sound and automation.'):
      kind==='edit'?tr('灰色为原音，轨色为预览。调整时长会重算延音。','Grey shows the original. Changes use track colors. Pedal tails are recalculated.'):
      tr('所有条件同时生效。取消可恢复原选区。','All filters apply together. Cancel restores the initial selection.');
    hint.textContent=error||warn||desc;hint.classList.toggle('warn',!!(error||warn));
    el('Count').textContent=rows.length+' / '+found.length+tr(' 已勾选',' checked')+' · '+total+tr(' 音',' total');
    el('All').disabled=rows.length===found.length;
    ok.textContent=kind==='select'?tr('选中','Select'):tr('应用','Apply');
    ok.disabled=!rows.length||!!error||kind!=='select'&&!plan?.changed;
    play.disabled=!plan?.edits.some(({n})=>n.velocity>0&&!n.muted);
    draw();
  }
  function reset(){
    for(const input of root.querySelectorAll('input')){
      if(input.type==='checkbox')input.checked=input.defaultChecked;
      else input.value=input.defaultValue;
    }
    for(const select of root.querySelectorAll('select'))select.selectedIndex=0;
    if(track)el('scope').value=p.tracks.indexOf(track);
    else if(!original.size&&!s.current.notes.length)el('scope').value='visible';
    el('track').value=p.tracks.findIndex(t=>t!==s.current);
    if(el('track').selectedIndex===-1)el('track').selectedIndex=0;
    omitted.clear();tab(0);compute();
  }
  root.oninput=e=>{
    if(e.target.closest('#spHits'))return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>compute(!e.target.closest('#spBatch')));
  };
  root.onchange=e=>{
    if(e.target.closest('#spHits'))return;
    if([el('velocityType'),el('lengthType')].includes(e.target))el(e.target===el('velocityType')?'value':'length').value='';
    compute(!e.target.closest('#spBatch'));
    const fields={kind:{edit:'Edit',extract:'Extract',copy:'Extract',move:'Move'},scope:{custom:'Tracks'},window:{bounds:'Time'}};
    const next=fields[e.target.id.slice(2)]?.[e.target.value];
    if(next)Motion.reveal(el(next),3);
  };
  function turn(step){page+=step;renderPage();Motion.reveal(panel,2);}
  el('Prev').onclick=()=>turn(-1);
  el('Next').onclick=()=>turn(1);
  el('All').onclick=()=>{omitted.clear();renderPage();compute(false);};
  el('Reset').onclick=reset;el('Cancel').onclick=()=>dialog.close();
  play.onclick=()=>{
    if(stop)return stop();
    if(frame)compute();
    if(play.disabled)return;
    const rows=plan.edits.filter(({n})=>!n.muted&&n.velocity>0),r=Creative.span(rows);
    setPlay(true);stop=auditionRows(rows,r.start,r.end,false,null,()=>{stop=null;setPlay(false);});
  };
  ok.onclick=()=>{
    if(frame)compute();
    if(ok.disabled||!now())return;
    stop?.();accepted=SelectPlus.apply(s,plan);
    if(!accepted)return;
    dialog.close();
    const first=plan.edits[0];
    if(!s.running&&(first.n.startTime<roll.left||first.n.startTime>=roll.left+roll.visible)){
      roll.auto=false;roll.left=Math.max(0,first.n.startTime-roll.visible*.15);
    }
    roll.focusTrack(first.t);
  };
  const observer=new ResizeObserver(draw);observer.observe(canvas);
  disposeModal(root,()=>{
    cancelAnimationFrame(frame);observer.disconnect();stop?.();
    if(!accepted&&s.p===p&&s.selected===selected){s.selected=original;s.change('selection');}
  });
  reset();
}
