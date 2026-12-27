'use strict';

const RecordUI=(()=>{
  const modes={overdub:'叠录',replace:'区间替换',passes:'多遍择优'};
  const notes={overdub:'保留已有音符。开启 A–B 循环后，每一圈都会叠加。',
    replace:'到 B 自动停止，提前结束也会替换整个 A–B。没有新音符时保留原音符。',
    passes:'在 A–B 循环录制，每一遍独立保存。停止后可以逐遍试听，选择要保留的一遍。'};
  function sync(){
    const button=$('record'),armed=s.recordMode!=='overdub';
    button.dataset.mode=armed?modes[s.recordMode].slice(0,1):'';
    button.title=s.recording?'结束录制':'录制 · '+modes[s.recordMode]+' · 右键设置';
    button.setAttribute('aria-label',s.recording?'结束录制':armed?'录制 · '+modes[s.recordMode]:'录制 / 完成录制');
    $('take').dataset.bars=s.countIn||'';
    $('take').classList.toggle('hasTakes',!!s.current.takes?.length);
    s.recordTools?.sync();
  }
  function badge(){
    const el=$('takeCounter');
    if(!s.recording || !s.capture || s.counting){el.hidden=true;return;}
    const text=I18n.t(s.capture.mode==='replace'?'替换录音':'第 '+(s.passAt(audio.ctx.currentTime)+1)+' 遍');
    if(el.textContent!==text)el.textContent=text;
    el.hidden=false;
  }
  function settings(){
    if(s.recording)return;
    const r=s.p.range || Edits.bounds(s.selected) || {start:s.beat,end:s.beat+s.clock.meter(s.beat).bar*2};
    modal('录音设置','<form id="recordForm">'+
      '<div id="recordModes" class="row">'+Object.entries(modes).map(([key,title])=>'<button type="button" data-mode="'+key+'">'+title+'</button>').join('')+'</div>'+
      '<p id="recordHelp"></p><div id="recordBounds" class="row">'+
      '<label>A 起拍<input type="number" step="any" min="0" max="10000000" id="recA" required></label>'+
      '<label>B 终点<input type="number" step="any" min="0" max="10000000" id="recB" required></label></div>'+
      '<label>预备拍<select id="recCount"><option value="0">直接录制</option><option value="1">1 小节</option><option value="2">2 小节</option></select></label>'+
      '<label>录音量化<select id="recGrid"><option value="follow">跟随卷帘吸附</option><option value="0">关闭，保留原始时间</option>'+
      [1,2,3,4,6,8,12,16].map(n=>'<option value="'+n+'">1/'+n+' 拍</option>').join('')+'</select></label>'+
      '<label id="recAmount">量化强度<input type="range" min="0" max="100" step="1" id="recStrength"><output id="recPercent"></output></label>'+
      '<label id="recOffsetLabel">录音补偿<span><input type="number" min="-250" max="500" step="1" id="recOffset" required> ms</span></label>'+
      '<small>录晚了就填正值，录早了填负值。本次会话有效。</small>'+
      '<p id="recTip"></p><div class="buttons"><button type="button" id="recHistory">录音版本</button><span class="spacer"></span>'+
      '<button type="button" id="recCancel">取消</button><button class="primary">应用设置</button></div></form>');
    const a=$('recA'),b=$('recB'),grid=$('recGrid'),strength=$('recStrength');
    a.value=r.start;b.value=r.end;$('recOffset').value=s.recordOffset;
    grid.value=s.recordGrid;strength.value=s.recordStrength;$('recCount').value=s.countIn;
    let mode=s.recordMode;
    const update=()=>{
      for(const el of $$('#recordModes button'))active(el,mode===el.dataset.mode);
      $('recordHelp').textContent=notes[mode];
      $('recordBounds').hidden=a.disabled=b.disabled=mode==='overdub';
      $('recAmount').hidden=!(+grid.value>0);$('recPercent').textContent=strength.value+'%';
      $('recTip').textContent=mode==='overdub'?'量化仅调整新录音符的起止时间。':
        '点红圆开始。完成后恢复叠录，备选版本保存在工程 JSON 中。';
    };
    $('recHistory').hidden=!s.p.tracks.some(t=>t.takes?.length);
    $('recHistory').onclick=()=>review();
    $('recCancel').onclick=()=>dialog.close();
    for(const el of $$('#recordModes button'))el.onclick=()=>{mode=el.dataset.mode;update();};
    grid.onchange=strength.oninput=update;
    $('recordForm').onsubmit=e=>{
      e.preventDefault();
      const start=a.valueAsNumber,end=b.valueAsNumber;
      if(mode!=='overdub'){
        if(end<start+1/16){$('recTip').textContent='B 终点至少要比 A 起拍晚 1/16 拍。';b.focus();return;}
        if(!s.canSetRange())return;
        if(s.running)s.stop(false);
        s.setRange(start,end);
      }
      s.recordMode=mode;s.countIn=+$('recCount').value;s.recordOffset=$('recOffset').valueAsNumber;
      s.recordStrength=+strength.value;s.recordGrid=grid.value==='follow'?'follow':+grid.value;
      sync();dialog.close();toast('已设置'+modes[mode]+' · 点红圆开始');
    };
    update();
  }
  function review(target=s.current,group=null){
    if(s.recording)return;
    const groups=[];
    for(const t of s.p.tracks)for(const r of (t.takes||[]).slice().reverse())groups.push({t,r});
    if(!groups.length)return toast('还没有区间录音');
    const picked=groups.find(item=>item.t===target && (!group||item.r===group))||groups[0];
    const {t,r}=picked;
    modal('选择录音','<div id="takeBrowser"><select id="takeGroup" aria-label="音轨与录音区间"></select>'+
      '<p>点播放按钮试听，选中一遍后点「采用」。原录音和其他版本都会保留。</p>'+
      '<div id="takeList"></div><div class="buttons"><span id="takeInfo" translate="no"></span><span class="spacer"></span>'+
      '<button id="takeComp">'+icon('join')+' 分段拼接</button><button id="takeClose">关闭</button><button id="takeUse" class="primary">采用</button></div></div>');
    const list=$('takeList'),select=$('takeGroup');
    groups.forEach(({t,r},i)=>{
      const info=I18n.t(formatted(r.start)+' – '+formatted(r.end)+' 拍 · 录音组 '+(t.takes.indexOf(r)+1));
      const option=new Option(displayTrackName(t)+' · '+info,i);
      option.translate=false;select.add(option);
    });
    const takeName=({name})=>/^(?:拼接录音|录音|原录音|替换录音|切换前的编辑|第 \d+ 遍)$/.test(name)?I18n.t(name):name;
    select.value=groups.indexOf(picked);
    let stop=null,selected=r.choice;
    select.onchange=()=>{stop?.();const item=groups[+select.value];review(item.t,item.r);};
    function choose(i){
      selected=i;
      [...list.children].forEach((el,j)=>active(el.lastElementChild,i===j));
      $('takeInfo').textContent=takeName(r.versions[i]);
    }
    r.versions.forEach((v,i)=>{
      const row=document.createElement('div');
      row.className='row';
      const name=esc(takeName(v));
      row.innerHTML='<button translate="no" title="'+I18n.t('试听')+' '+name+'">'+icon('play')+'</button><button><b translate="no">'+name+'</b>'+
        (i===r.choice?'<small>已采用</small>':'')+'<span class="spacer"></span><small>'+v.notes.length+' 音符 · '+v.events.length+' 事件</small></button>';
      list.append(row);
      const play=row.firstElementChild;
      play.disabled=!v.notes.some(n=>n.velocity && !n.muted);
      play.onclick=()=>{
        const was=play.classList.contains('on');stop?.();if(was)return;
        choose(i);
        const points=(s.automation.lanes.get(t)?.events||[]).filter(e=>!TakeBank.owns(r,e)).concat(v.events).sort(Project.events.compare);
        const lane=Project.events.lane(points);
        active(play,true);play.innerHTML=icon('stop');
        stop=auditionRows(v.notes.map(n=>({t,n})),r.start,r.end,false,null,()=>{
          active(play,false);play.innerHTML=icon('play');stop=null;
        },new Map([[t,lane]]),Infinity);
      };
      row.lastElementChild.onclick=()=>{stop?.();choose(i);};
    });
    choose(selected);
    $('takeComp').onclick=()=>{stop?.();RecordTools.comp(t,r,selected);};
    $('takeClose').onclick=()=>dialog.close();
    $('takeUse').onclick=()=>{
      stop?.();if(s.running)s.stop(false);
      try{TakeBank.choose(t,r,selected,s);}catch(err){$('takeInfo').textContent=I18n.t(err.message);return;}
      s.choose(s.p.tracks.indexOf(t));s.commit();s.seek(r.start);
      dialog.close();toast(I18n.t('已采用')+' '+takeName(r.versions[selected])+' · '+I18n.t('可撤销'));
    };
    disposeModal($('takeBrowser'),()=>stop?.());
    list.children[selected].scrollIntoView({block:'nearest'});
  }
  s.onTakes=(results,mode)=>{
    if(!results.length)return toast('未录入内容，原录音已保留');
    const {t,r}=results.find(x=>x.t===s.current)||results[0];
    if(mode==='replace')return toast('替换录音完成 · 可从录音版本恢复');
    queueMicrotask(()=>{if(!s.running && !dialog.open && s.p.tracks.includes(t) && !document.hidden)review(t,r);});
  };
  return {sync,badge,settings,review,modes};
})();
