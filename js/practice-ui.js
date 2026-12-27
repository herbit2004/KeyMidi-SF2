'use strict';

I18n.add({
  '自定义':'Custom','暂停':'Paused','练习模式…':'Practice…','练习模式':'Practice','练习声部':'Practice parts','分界音':'Split pitch',
  '左右手':'Both hands','练习范围':'Practice range','按轨练习':'By track','练习轨道':'Target tracks',
  '选中的音轨由你弹，其他音轨作伴奏。':'Play the selected parts. The other tracks accompany you.',
  '已按轨名识别左右手，可调整选择。':'Hand parts detected by track name. Adjust the selection as needed.',
  '未标记左右手的轨道按分界音分开。':'Unlabelled parts split at the selected pitch.',
  '等我弹对':'Wait for notes','跟着节拍':'In time','首轮速度':'Start speed','循环提速':'Speed up',
  '每轮准确率达到 90% 且无漏音时提速，最高原速。':'Speed rises with 90% accuracy and no missed notes, up to original tempo.',
  '保留示范声部':'Hear target parts','重复练习':'Repeat','判定容差':'Timing window',
  '起音合并':'Group attacks','开始练习':'Start practice','结束练习':'End practice','高级选项':'Options',
  '先选择练习音轨':'Select at least one part.','这个范围没有待练音符':'No target notes in this range.',
  '请先停止录音或外部时钟':'Stop recording or external sync first.','难点循环':'Repeat tricky bar',
  '练习进度':'Practice progress','下一组音':'Next notes','已弹对':'Correct','弹错':'Wrong',
  '漏音':'Missed','太早':'Early','等待':'Waiting','已完成':'Complete','练习设置':'Practice settings',
  '再练一遍':'Try again','全曲练习':'Whole piece','对齐光标所在小节':'Current bar','按选区练习':'Selection',
  '暂停练习':'Pause practice','继续练习':'Resume practice','当前轮次':'Round','本轮准确率':'Accuracy',
  '保持速度':'Same speed','临时练习速度':'Practice speed','选择练习段落':'Choose a passage',
  '左手分练':'Left hand','右手分练':'Right hand','练习方案':'Practice mode',
  '同拍同音只需弹一次。':'Unisons need one key press.','按每拍时值设置起止位置。':'Enter the range in quarter notes.',
  '起拍需早于终点。':'Start must be before end.','本轮':'Round','余音':'Ending','正确率':'Accuracy',
  '上轮':'Last round','跟拍':'In time','进行中':'Playing','弹奏':'Play','练习目标':'Target notes'
});
const PracticeUI=(()=>{
  actionIcons.set('练习模式…','piano');
  const text=x=>I18n.t(x);
  const preferences=new WeakMap();let practiced=null;
  const activeTracks=()=>s.p.tracks.map((t,i)=>({t,i})).filter(({t})=>t.notes.some(n=>!n.muted&&n.velocity));
  function open(){
    if(s.recording)return;
    if(s.running)s.stop(false);
    const tracks=activeTracks();
    if(!tracks.length)return toast('这个范围没有待练音符');
    const p=s.p,original=s.practice;
    const settings=original?.settings||preferences.get(p)||{};
    const recognized=tracks.some(({t})=>PracticeScore.hand(t));
    const barStart=s.timing.locate(s.position).start;
    const ranges=[{name:text('全曲练习'),start:0,end:s.length}];
    if(s.p.range)ranges.push({name:'A–B',...s.p.range});
    const selection=Edits.bounds(s.selected);
    if(selection)ranges.push({name:text('按选区练习'),...selection});
    ranges.push({name:text('对齐光标所在小节'),start:barStart,end:s.timing.ceil(barStart+1e-5,true)});
    for(const section of Sections.passages(p,s.length)){
      if(section.end>section.start)ranges.push({...section,name:displayMarker(section.name)});
    }
    modal('练习模式','<form id="practiceForm">'+
      '<div class="row prSwitch" id="prMode" role="group" aria-label="练习方案">'+
      '<button type="button" data-wait="yes">等我弹对</button><button type="button" data-wait="no">跟着节拍</button></div>'+
      '<div class="row prSwitch" id="prHands" role="group" aria-label="练习声部">'+
      '<button type="button" data-hand="both">按轨练习</button><button type="button" data-hand="left">左手分练</button><button type="button" data-hand="right">右手分练</button></div>'+
      '<div id="prParts" aria-label="练习轨道"></div><small id="prHint"></small>'+
      '<div class="row prFields"><select id="prRange" aria-label="练习范围" translate="no"></select>'+
      '<label>A<input type="number" min="0" max="10000000" step="any" id="prA" aria-label="起拍" required></label>'+
      '<label>B<input type="number" min="0" max="10000000" step="any" id="prB" aria-label="终点" required></label></div>'+
      '<div class="row prMain"><label>首轮速度<input type="range" id="prRate" min="25" max="150" step="5"><output id="prPercent"></output></label>'+
      '<label><input type="checkbox" id="prRepeat">重复练习</label></div>'+
      '<div class="row prRamp" id="prRamp"><label>循环提速<select id="prGain">'+
      '<option value="0">保持速度</option><option value="0.025">+2.5%</option><option value="0.05">+5%</option><option value="0.1">+10%</option></select></label>'+
      '<small>每轮准确率达到 90% 且无漏音时提速，最高原速。</small></div>'+
      '<details><summary>高级选项</summary><div class="prAdvanced">'+
      '<label>分界音<select id="prSplit"></select></label>'+
      '<label>判定容差<select id="prTolerance">'+[60,100,150,220,300].map(n=>'<option value="'+n+'">±'+n+' ms</option>').join('')+'</select></label>'+
      '<label>起音合并<select id="prChord">'+[0,15,35,60,90].map(n=>'<option value="'+n+'">'+n+' ms</option>').join('')+'</select></label>'+
      '<label><input type="checkbox" id="prGuide">保留示范声部</label>'+
      '</div></details><output id="prInfo" role="status"></output>'+
      '<div class="buttons">'+(original?'<button id="prLeave" type="button">结束练习</button>':'')+
      '<span class="spacer"></span><button type="button" id="prCancel">取消</button><button class="primary" id="prStart">开始练习</button></div></form>',true);
    dialog.classList.add('practiceSheet');
    const form=$('practiceForm'),list=$('prParts'),range=$('prRange'),a=$('prA'),b=$('prB'),rate=$('prRate'),repeat=$('prRepeat');
    const buttons=$$('#prHands button'),modes=$$('#prMode button');
    let hand=settings.hand||'both',wait=settings.wait!==false;
    let chosen=settings.tracks?.filter(i=>tracks.some(item=>item.i===i));
    if(!chosen?.length)chosen=[tracks.find(row=>row.t===s.current)?.i??tracks[0].i];
    for(const {t,i} of tracks){
      const el=document.createElement('label');el.style.setProperty('--track',t.color);
      el.innerHTML='<input type="checkbox" value="'+i+'"><i></i><span translate="no"></span><small>'+t.notes.length+'</small>';
      el.querySelector('span').textContent=displayTrackName(t);el.querySelector('input').checked=chosen.includes(i);
      list.append(el);
    }
    for(let n=1;n<=127;n++)$('prSplit').add(new Option(Project.noteName(n),n));
    $('prSplit').value=settings.split??60;$('prTolerance').value=settings.tolerance??150;$('prChord').value=settings.chordMs??35;
    $('prGuide').checked=!!settings.guide;
    rate.value=Math.round(100*(original?.rate??settings.rate??Math.min(.8,s.practiceRate||1)));
    repeat.checked=settings.repeat??!!s.p.range;$('prGain').value=settings.increment??.05;
    for(const [i,r] of ranges.entries())range.add(new Option(r.name,i));
    range.add(new Option(text('自定义'),-1));
    function setRange(r){
      a.value=r.start;b.value=r.end;
      range.value=ranges.findIndex(x=>x.start===r.start && x.end===r.end);
    }
    setRange(original?.range || s.p.range || selection || settings.range || ranges[0]);
    range.onchange=()=>{if(+range.value>=0)setRange(ranges[+range.value]);};
    a.oninput=b.oninput=()=>{range.value='-1';};
    function render(){
      for(const el of buttons)active(el,el.dataset.hand===hand);
      for(const el of modes)active(el,(el.dataset.wait==='yes')===wait);
      $('prPercent').textContent=rate.value+'%';
      $('prRamp').hidden=!repeat.checked;
      $('prHint').textContent=text(hand==='both'?'选中的音轨由你弹，其他音轨作伴奏。':
        recognized?'已按轨名识别左右手，可调整选择。':'未标记左右手的轨道按分界音分开。');
      $('prInfo').textContent='';
    }
    for(const el of modes)el.onclick=()=>{wait=el.dataset.wait==='yes';render();};
    for(const el of buttons)el.onclick=()=>{
      hand=el.dataset.hand;
      if(hand!=='both' && recognized){
        for(const input of list.querySelectorAll('input'))input.checked=PracticeScore.hand(s.p.tracks[+input.value])===hand;
      }
      render();Motion.reveal?.(list);
    };
    rate.oninput=render;repeat.onchange=()=>{render();if(repeat.checked)Motion.reveal?.($('prRamp'));};
    $('prCancel').onclick=()=>dialog.close();
    if(original)$('prLeave').onclick=()=>{original.close();dialog.close();};
    form.onsubmit=e=>{
      e.preventDefault();
      if(s.p!==p||s.recording)return;
      const tracks=$$('#prParts input:checked').map(el=>+el.value);
      const range={start:a.valueAsNumber,end:b.valueAsNumber};
      if(!tracks.length){$('prInfo').textContent=text('先选择练习音轨');return;}
      if(!(range.end-range.start>=1/480)){$('prInfo').textContent=text('起拍需早于终点。');return;}
      const settings={tracks,range,hand,wait,rate:+rate.value/100,increment:+$('prGain').value,repeat:repeat.checked,
        split:+$('prSplit').value,tolerance:+$('prTolerance').value,chordMs:+$('prChord').value,guide:$('prGuide').checked};
      try{
        const run=new PracticeSession(s,settings,update);
        if(original){run.originalRate=original.originalRate;run.originalLoop=original.originalLoop;original.close();}
        run.enter();preferences.set(p,settings);dialog.close();
      }catch(err){$('prInfo').textContent=text(err.message);}
    };
    render();
  }
  function clearKeys(){
    for(const el of $$('#keyboard .practiceTarget')){
      el.classList.remove('practiceTarget','practiceHit');el.style.removeProperty('--goal');
    }
  }
  function create(){
    const panel=document.createElement('section');panel.className='row';panel.id='practiceBar';
    panel.setAttribute('aria-label','练习进度');
    panel.innerHTML='<button id="practiceOptions" title="练习设置" aria-label="练习设置">'+icon('mixer')+'</button>'+
      '<div class="prPrompt"><small id="practiceState"></small><div class="row" id="practiceNotes" aria-label="下一组音"></div></div>'+
      '<output id="practiceFeedback" role="status"></output>'+
      '<div class="prNumbers"><b id="practiceCount"></b><span id="practiceRateText"></span><small id="practiceRound"></small></div>'+
      '<button id="practiceHard" title="难点循环" aria-label="难点循环">'+icon('loop')+'<span>难点循环</span></button>'+
      '<button id="practiceRetry" title="再练一遍" aria-label="再练一遍">'+icon('refresh')+'</button>'+
      '<button id="practiceClose" title="结束练习" aria-label="结束练习">'+icon('close')+'</button>'+
      '<progress id="practiceProgress" aria-label="练习进度"></progress>';
    $('editor').append(panel);Motion.reveal?.(panel);
    $('practiceOptions').onclick=open;
    $('practiceClose').onclick=()=>{s.practice?.close();$('take').focus({preventScroll:true});};
    $('practiceRetry').onclick=()=>s.practice?.retry(s.practice.range,false);
    $('practiceHard').onclick=()=>{
      const range=s.practice?.hardest();if(range)s.practice.retry(range,true);
    };
    panel.onkeydown=e=>{if(e.target.matches('button') && ['Space','Enter'].includes(e.code))e.stopPropagation();};
    panel.addEventListener('click',e=>{if(e.detail)e.target.closest('button')?.blur();});
  }
  function update(){
    const run=s.practice;clearKeys();
    if(!run){$('practiceBar')?.remove();practiced=null;return;}
    if(!$('practiceBar'))create();
    practiced=run;
    const next=run.next,notes=$('practiceNotes'),bar=$('practiceBar'),response=$('practiceFeedback');
    const target=next?.notes.values().next().value?.[0]?.t||s.p.tracks[run.settings.tracks[0]];
    bar.style.setProperty('--track',target?.color||'#a99bff');
    const state=run.done?'已完成':!s.running?'暂停':run.waiting?'等待':next?'下一组音':'余音';
    $('practiceState').textContent=text(state)+(next?' · '+next.bar:'');
    notes.replaceChildren();
    if(next){
      for(const [pitch,rows] of next.notes){
        const hit=run.hits.has(pitch),color=rows[0].t.color;
        const chip=document.createElement('b');chip.textContent=Project.noteName(pitch);
        chip.style.setProperty('--goal',color);chip.classList.toggle('hit',hit);notes.append(chip);
        const key=document.querySelector('#keyboard [data-pitch="'+pitch+'"]');
        if(key){key.style.setProperty('--goal',color);key.classList.add('practiceTarget');key.classList.toggle('practiceHit',hit);}
      }
    }else notes.textContent=text('正确率')+' '+run.grade+'%';
    const feedback=run.feedback;
    response.dataset.kind=feedback?.kind||'';
    response.textContent=feedback?text(({hit:'已弹对',wrong:'弹错',miss:'漏音',early:'太早'})[feedback.kind])+' '+Project.noteName(feedback.pitch):'';
    const completed=run.correct+run.missed;
    $('practiceProgress').max=run.score.total;$('practiceProgress').value=run.done?run.score.total:completed;
    $('practiceCount').textContent=run.correct+' / '+run.score.total+' · '+run.grade+'%';
    $('practiceCount').title=text('弹错')+' '+run.wrong+' · '+text('漏音')+' '+run.missed;
    $('practiceRateText').textContent=Math.round(run.rate*1000)/10+'%';
    $('practiceRound').textContent=text('本轮')+' '+run.round+(run.lastGrade!=null?' · '+text('上轮')+' '+run.lastGrade+'%':'');
    $('practiceHard').disabled=!run.errors.size;
  }
  document.addEventListener('keydown',e=>{
    if(e.code!=='Escape'||!s.practice||dialog.open||flyouts.visible()||roll.down||e.isComposing||e.target.matches?.('input,select,textarea'))return;
    e.preventDefault();e.stopImmediatePropagation();s.practice.close();
  },true);
  new MutationObserver(()=>{if(practiced)update();}).observe($('keyboard'),{childList:true});
  return {open,update};
})();
