'use strict';

I18n.add({
  'MIDI 文本编码…':'MIDI text encoding…','MIDI 文本编码':'MIDI text encoding','旧文字编码':'Legacy encoding',
  'MIDI 文本编码有误':'Invalid MIDI text encoding.',
  '只调整旧编码轨名、标记和歌词的显示。未改动的文字按原始字节导出。':'Changes how legacy track names, markers and lyrics appear. Unedited text keeps its original bytes on export.',
  '该改动会让 KAR 歌词无法识别，请保留分隔符和时间或先转换为 FF 05':'Keep the KAR separator and timing, or convert to FF 05 first.',
  '请先保存当前歌词的改动，再转换格式':'Save your lyric changes before converting.',
  'KAR 歌词不能以 @ 标签开头':'KAR lyrics cannot start with an @ tag',
  'KAR · 斜杠换行，反斜杠换页':'KAR · / new line, \\ new page',
  '转换为 FF 05':'Convert to FF 05',
  '改用标准 MIDI 歌词事件，保留时间和文本。此操作可以撤销。':'Use standard MIDI lyric events. Text and timing are kept. You can undo this.',
  '已转为标准 MIDI 歌词，可撤销':'Converted to MIDI lyrics. Undo available.',
  '歌词与时间戳…':'Lyrics & timing…','歌词与时间戳':'Lyrics & timing','歌词内容':'Lyric text',
  '选择一条歌词或在光标处添加。':'Select a lyric or add one at the cursor.',
  '在光标处新增':'New at cursor','使用光标时间':'Use cursor time','定位歌词':'Go to lyric','编辑歌词':'Edit lyric',
  '歌词时间':'Time','歌词拍位':'Beat','提前 50 ms':'50 ms earlier','延后 50 ms':'50 ms later','删除歌词':'Delete lyric',
  '添加歌词':'Add lyric','更新歌词':'Update lyric','已保存歌词，可撤销':'Lyrics saved. Undo available.',
  '请输入秒数或分秒时间':'Use seconds or mm:ss.sss.','歌词位置超出范围':'Lyric is outside the project timeline.',
  '歌词已变化，请重新打开':'Lyrics changed. Reopen the editor.','请输入歌词，每条最多 8192 字节':'Enter 1–8192 bytes of lyric text.',
  '上一条歌词':'Previous lyric','下一条歌词':'Next lyric','隐藏歌词':'Hide lyrics','显示歌词':'Show lyrics',
  '上一页歌词':'Previous lyrics page','下一页歌词':'Next lyrics page','还没有歌词':'No lyrics yet','跟随播放':'Follow playback',
  '独立序列…':'Independent sequences…','选择独立序列':'Choose a sequence','打开序列':'Open sequence','未命名序列':'Untitled sequence',
  '每次播放一条序列。切换时会保留其他序列的编辑。':'Play one sequence at a time. Switching keeps the edits in other sequences.',
  '当前序列':'Current sequence','原始文件':'Original file','导出原始文件':'Export original','格式 2 · 全部序列':'Type 2 · All',
  '格式 2 · 独立序列':'Type 2 · Independent sequences','导出所有序列，未改动的序列保留原始字节。':'Exports all sequences. Unedited sequences retain their original bytes.',
  '保留文件中的 SysEx':'Keep SysEx in the file','原始消息仅写入文件，不向设备发送。':'Original packets are file-only and never sent to devices.',
  '已保留 SysEx，不向设备发送':'SysEx retained. Never sent to devices.',
  '同一端口的连续 SysEx 中夹有其他消息，请检查原文件的发送顺序':'Other messages interrupt a continued SysEx on the same port. Check the original event order.',
  '孤立抬键仅保留在文件中，不参与播放':'Unmatched Note Offs are kept in the file and excluded from playback.',
  '已略过可能截断新音符或失去原轨的孤立抬键':'Skipped unmatched Note Offs that could cut notes short or lost their original track.',
  '局部、混音或通道重排导出已略过孤立抬键':'Scoped, mixed or remapped exports omit unmatched Note Offs.',
  '已编辑的序列会略过可能截断新音符的孤立抬键':'Edited sequences omit unmatched Note Offs that could cut notes short.',
  'MIDI 孤立抬键数量有误':'Invalid number of unmatched Note Offs.',
  'MIDI 孤立抬键有误':'Invalid unmatched Note Off.',
  'MIDI · 孤立抬键数量过多':'MIDI · Too many unmatched Note Offs.',
  'MIDI 附加数据有误':'Invalid MIDI extras.','MIDI 附加数据过大':'MIDI extras are too large.',
  '选择端口':'Choose a port','请在 MIDI 设备中选择发送端口':'Choose one source port in MIDI devices.',
  '文件端口':'File port','发送哪个端口':'Send from port',
  '同一端口内，设为相同通道的音轨共用控制消息。第 10 通道通常用于鼓组。':'Tracks with the same port and channel share controls. Channel 10 usually plays drums.',
  'MIDI 端口过多':'Too many MIDI ports.','MIDI 端口名称有误':'Invalid MIDI port name.',
  '多端口工程请保留格式 1，或先合并端口':'Keep type 1 or merge the file ports first.',
  '格式 0 会把独立文字或 SysEx 关联到其他通道，请保留格式 1':'Type 0 would attach independent text or SysEx to another channel. Keep type 1.',
  '多个文件端口不能直接发送到同一个 MIDI 输出':'Choose one file port for this MIDI output.',
  'MIDI 原件有误':'Invalid archived MIDI source.',
  'RMID 仅用 SF2 播放，附带块仅存于原件。常规导出为独立 .mid':'RMID uses SF2. Extra chunks stay in the original. Regular export produces a standalone .mid.',
  'RMID 原件不能超过 16 MiB':'RMID files must be 16 MiB or less.',
  '需要 RIFF RMID 文件':'Expected a RIFF RMID file.',
  'RMID 块长度或对齐有误':'Invalid RMID length or padding.',
  'RMID 块数量过多':'Too many RMID chunks.',
  'RMID 包含多个 data 块':'Multiple RMID data chunks.',
  'RMID 缺少标准 MIDI 数据':'Missing standard MIDI data in RMID.',
  '仅原件含 RIFF 附带块。':'Only the original includes extra RIFF chunks.',
  '原件':'Original',
  '非音轨扩展块仅用于文件往返':'Extra chunks are retained for file round-trips only.',
  '超长或未定义的元数据仅用于原轨导出':'Long or undefined metadata is only retained for source-layout exports.',
  '原件超过 16 MB，未附加原始文件':'Source exceeds 16 MB. The original was not embedded.',
  'MIDI 时间制有误':'Invalid MIDI division.','MIDI SMPTE 时间制有误':'Invalid SMPTE division.',
  'MIDI SysEx 数量有误':'Invalid number of SysEx packets.','MIDI SysEx 类型有误':'Invalid SysEx packet type.',
  'MIDI 独立序列有误':'Invalid MIDI sequence.','MIDI 序列时间制不一致':'MIDI sequences use different divisions.',
  'MIDI 格式 2 源文件有误':'Invalid type 2 source.','工程没有格式 2 序列':'No type 2 sequences in this project.',
  '格式 2 源文件不能超过 16 MB':'Type 2 files must be 16 MB or less.',
  'MIDI · SysEx 附加数据过大':'MIDI · SysEx data exceeds the file limit.',
  'MIDI · 格式或音轨数有误':'MIDI · Invalid format or track count.','独立序列':'Independent sequences',
  '保留原始文件，不包含后续编辑':'Original source without subsequent edits',
  '原始字节不变。点击原始文件可导出导入时的副本。':'Original file exports the exact imported bytes without changes.',
  '文件时间制':'File timing','正在编辑':'Editing','播放时显示歌词':'Display lyrics during playback','拍位置':'Beat position'
},[[/^(已保留 SysEx，不向设备发送|孤立抬键仅保留在文件中，不参与播放) · (.+)$/,(_,head,rest)=>I18n.en(head)+' · '+I18n.en(rest)]]);

const ExchangePlus=(()=>{
  const text=v=>I18n.t(v),L=MidiLyrics;
  let rows=[],current=-2,lastMeta,hidden=false,ref;
  actionIcons.set('歌词与时间戳…','list');actionIcons.set('独立序列…','parts');
  actionIcons.set('MIDI 文本编码…','list');
  function encoding(){
    if(s.recording)return toast('请先结束录制');
    const p=s.p,rev=s.last,rows=SmfExtra.legacyText(p,3);
    if(!rows.length)return;
    const options=['自动','GB 18030','Big5','Shift JIS','EUC-KR','Windows-1252'];
    modal('MIDI 文本编码','<form id="smfTextForm"><label>旧文字编码<select id="smfTextEncoding"></select></label>'+
      '<output id="smfTextPreview" class="midiMessage" translate="no" aria-live="polite"></output>'+
      '<p>只调整旧编码轨名、标记和歌词的显示。未改动的文字按原始字节导出。</p>'+
      '<div class="buttons"><button type="button" id="smfTextCancel">取消</button><button id="smfTextApply" class="primary">应用</button></div></form>');
    const choice=$('smfTextEncoding'),preview=$('smfTextPreview');
    SmfExtra.encodings.forEach((value,i)=>choice.add(new Option(text(options[i]),value)));
    choice.value=rows[0].item.midiEncoding||'auto';
    function render(){
      preview.textContent=rows.map(({bytes})=>SmfExtra.decodeText(bytes,choice.value).slice(0,48)).join(' · ');
    }
    render();
    choice.onchange=()=>{render();Motion.reveal?.(preview);};
    $('smfTextCancel').onclick=()=>dialog.close();
    $('smfTextForm').onsubmit=e=>{
      e.preventDefault();
      if(p!==s.p||s.last!==rev||s.recording)return toast('工程已变化，请重试');
      SmfExtra.setEncoding(p,choice.value);s.commit();dialog.close();sync();
    };
    choice.focus({preventScroll:true});
  }
  function menu(){
    const seq=s.p.smf?.sequence;
    return [['歌词与时间戳…',lyrics],...(SmfExtra.legacyText(s.p,1).length?[['MIDI 文本编码…',encoding]]:[]),
      ...(seq?[['独立序列…',()=>sequences(s.p),String(seq.index+1)+' / '+seq.names.length]]:[])];
  }
  function division(p){
    const tc=p.smf?.division && SmfExtra.timecode(p.smf.division);
    return tc?'SMPTE · '+(tc.code===-29?'29.97 DF':-tc.code)+' fps · '+tc.ticks+' t/f':p.ppq+' PPQ';
  }
  function sequences(p,warnings=[],importing=false){
    if(s.recording)return;
    const seq=p.smf.sequence;
    modal('选择独立序列','<div id="sequencePanel"><div class="row seqCaption"><b>SMF 2</b><span id="seqCount"></span><span class="spacer"></span><small id="seqDivision"></small></div>'+
      '<p>每次播放一条序列。切换时会保留其他序列的编辑。</p>'+
      '<div id="sequenceList"></div><p id="sequenceHint" role="status"></p>'+
      '<div class="buttons"><button id="sequenceRaw" title="保留原始文件，不包含后续编辑">'+icon('save')+' 原始文件</button>'+
      '<span class="spacer"></span><button id="sequenceCancel">取消</button><button class="primary" id="sequenceOpen">打开序列</button></div></div>');
    const list=$('sequenceList');
    let selected=seq.index;
    $('seqCount').textContent=(selected+1)+' / '+seq.names.length;$('seqDivision').textContent=division(p);
    function choose(index){
      active(list.children[selected],false);selected=index;active(list.children[selected],true);
      $('seqCount').textContent=(selected+1)+' / '+seq.names.length;
    }
    const fragment=document.createDocumentFragment();
    seq.names.forEach((name,i)=>{
      const button=document.createElement('button');
      button.innerHTML='<small>'+pad(i+1)+'</small><span translate="no"></span>'+
        (i===seq.index&&!importing?'<small>当前序列</small>':'');
      button.querySelector('span').textContent=name||text('未命名序列');
      button.onclick=()=>choose(i);
      button.ondblclick=()=>$('sequenceOpen').click();
      fragment.append(button);
    });
    list.append(fragment);choose(selected);
    list.children[selected]?.scrollIntoView({block:'nearest'});
    $('sequenceHint').textContent=warnings.map(text).join(' · ');
    $('sequenceRaw').onclick=()=>download(true,'original',p);
    $('sequenceCancel').onclick=()=>dialog.close();
    $('sequenceOpen').onclick=()=>{
      if(s.recording)return;
      try{
        const project=Midi.selectSequence(p,selected);
        dialog.close();
        if(importing||p!==project)loadProject(project,null,warnings.map(text),importing?{}:s.documentRef);
      }catch(err){$('sequenceHint').textContent=text(err.message);}
    };
  }
  function exportOptions(){
    const smf=s.p.smf||{},file=s.p.midiFile;
    if(!Object.keys(smf).length&&!file)return;
    const type=$('smfType'),form=$('smfExport');
    if(smf.sequence){
      type.add(new Option(text('格式 2 · 全部序列'),'2'));type.value='2';
    }else if(file)type.value=String(file.format);
    if(smf.sequence||file){
      const original=document.createElement('button');
      const ext=SmfExtra.extension(s.p);
      original.type='button';original.id='smfOriginal';
      original.textContent=ext==='.mid'?text('导出原始文件'):text('原件')+' '+ext;
      original.title=text('保留原始文件，不包含后续编辑');
      original.onclick=()=>download(true,'original',s.p);
      form.querySelector('.buttons').prepend(original);
    }
    if(smf.sysex?.length||smf.division){
      $('smfHint').insertAdjacentHTML('beforebegin','<div class="smfExtra">'+
        (smf.division?'<output>'+division(s.p)+'</output>':'')+
        (smf.sysex?.length?'<label><input id="smfKeepSysex" type="checkbox" checked>保留文件中的 SysEx <b>× '+smf.sysex.length+'</b></label>'+
          '<small>原始消息仅写入文件，不向设备发送。</small>':'')+'</div>');
    }
  }
  function exportMode(){
    const all=$('smfType').value==='2';
    $('smfScope').disabled=$('smfMix').disabled=$('smfBase').disabled=all;
    if($('smfKeepSysex'))$('smfKeepSysex').disabled=all;
    for(const el of $$('#smfExport .smfScroll,#smfExport .smfHead'))el.hidden=all;
    if(all){
      $('smfHint').textContent=text('导出所有序列，未改动的序列保留原始字节。');
      if(SmfExtra.extension(s.p)==='.rmi')$('smfHint').textContent+=' '+text('仅原件含 RIFF 附带块。');
      const releases=s.p.smf.orphanOffs?.length || s.p.smf.sequence.edits.some(e=>e.project.smf?.orphanOffs?.length);
      $('smfStatus').textContent='SMF 2 · '+s.p.smf.sequence.names.length+' · '+division(s.p)+
        (releases?' · '+text('已编辑的序列会略过可能截断新音符的孤立抬键'):'');
      $('smfSave').disabled=false;
    }
    return all;
  }
  function jump(index){
    if(!rows[index] || s.recording)return;
    Sections.locate(rows[index].beat);
  }
  function banner(){
    const bar=document.createElement('section');bar.id='lyricFollow';bar.className='row';
    bar.setAttribute('aria-label','跟随播放');
    bar.innerHTML='<button id="lyricEdit" title="编辑歌词" aria-label="编辑歌词">'+icon('list')+'</button>'+
      '<button id="lyricPrev" title="上一条歌词" aria-label="上一条歌词">'+icon('home')+'</button>'+
      '<button id="lyricLine" title="编辑歌词"><strong id="lyricNow" translate="no"></strong><span id="lyricAfter" translate="no"></span></button>'+
      '<button id="lyricNext" title="下一条歌词" aria-label="下一条歌词">'+icon('home')+'</button>'+
      '<button id="lyricHide" title="隐藏歌词" aria-label="隐藏歌词">'+icon('close')+'</button>';
    $('editor').append(bar);Motion.reveal?.(bar);
    $('lyricEdit').onclick=$('lyricLine').onclick=lyrics;
    $('lyricPrev').onclick=()=>jump(current-1);$('lyricNext').onclick=()=>jump(current+1);
    $('lyricHide').onclick=()=>{hidden=true;bar.remove();};
    bar.onkeydown=e=>{if(['Enter','Space'].includes(e.code))e.stopPropagation();};
    bar.addEventListener('click',e=>{if(e.detail)e.target.closest('button')?.blur();});
  }
  function sync(){
    if(ref!==s.documentRef){ref=s.documentRef;hidden=false;}
    if(lastMeta!==s.p.meta){rows=L.groups(s.p);lastMeta=s.p.meta;current=-2;}
    if(!rows.length||hidden){$('lyricFollow')?.remove();return;}
    if(!$('lyricFollow'))banner();
    $('lyricFollow').style.setProperty('--track',s.current.color);
    $('lyricEdit').disabled=$('lyricLine').disabled=s.recording;
    current=-2;follow(s.beat);
  }
  function follow(beat){
    if(hidden||!rows.length||!$('lyricFollow'))return;
    const i=L.at(rows,beat);if(current===i)return;
    current=i;
    $('lyricNow').textContent=rows[i]?.text||'…';
    $('lyricAfter').textContent=rows[i+1]?.text||'';
    $('lyricPrev').disabled=s.recording||i<=0;$('lyricNext').disabled=s.recording||i+1>=rows.length;
  }
  function lyrics(){
    if(s.recording)return;
    modal('歌词与时间戳','<form id="lyricsEditor">'+
      '<div class="row lyricToolbar"><button type="button" class="outlined" id="lyricNew">'+icon('plus')+' 在光标处新增</button>'+
      '<label><input id="lyricShow" type="checkbox">播放时显示歌词</label></div>'+
      '<div id="karRow" hidden><span>KAR · 斜杠换行，反斜杠换页</span>'+
      '<button id="karConvert" type="button" title="改用标准 MIDI 歌词事件，保留时间和文本。此操作可以撤销。">转换为 FF 05</button></div>'+
      '<div id="lyricList"></div>'+
      '<div class="row lyricPages"><small id="lyricCount"></small><span class="spacer"></span>'+
      '<button type="button" id="lyricOlder" aria-label="上一页歌词">'+icon('up')+'</button>'+
      '<button type="button" id="lyricNewer" aria-label="下一页歌词">'+icon('down')+'</button></div>'+
      '<div class="row lyricFields"><label>歌词时间<input type="text" id="lyricTime" inputmode="decimal" placeholder="00:00.000" required></label>'+
      '<label>歌词拍位<input type="number" id="lyricBeat" min="0" max="10000000" step="any" required></label>'+
      '<button id="lyricStamp" type="button" title="使用光标时间" aria-label="使用光标时间">'+icon('cue')+'</button></div>'+
      '<textarea id="lyricText" maxlength="8192" rows="2" aria-label="歌词内容" placeholder="歌词内容" required></textarea>'+
      '<div class="row lyricTools"><button type="button" id="lyricEarly" title="提前 50 ms">−50 ms</button>'+
      '<button type="button" id="lyricLate" title="延后 50 ms">+50 ms</button>'+
      '<span class="spacer"></span><button id="lyricSeek" type="button">'+icon('cue')+' 定位歌词</button></div>'+
      '<output role="status" id="lyricMessage"></output><div class="buttons"><button id="lyricDelete" type="button">'+icon('bin')+' 删除歌词</button>'+
      '<span class="spacer"></span><button id="lyricDone" type="button">关闭</button><button id="lyricSave" class="primary"></button></div></form>',true);
    dialog.classList.add('lyricSheet');
    const p=s.p,map=s.timing,form=$('lyricsEditor'),list=$('lyricList'),message=$('lyricMessage');
    const field=$('lyricText'),time=$('lyricTime'),beat=$('lyricBeat'),pageSize=64;
    let entries=L.get(p),selected,page=0,initial;
    $('lyricShow').checked=!hidden;
    $('lyricShow').onchange=e=>{hidden=!e.target.checked;sync();};
    function position(at){
      beat.value=String(at);time.value=L.stamp(map.seconds(at));time.setCustomValidity('');
    }
    function render(scroll=false){
      $('karRow').hidden=!entries.some(e=>e.type===1);
      const start=page*pageSize,end=Math.min(entries.length,start+pageSize);
      list.replaceChildren();
      if(!entries.length)list.textContent=text('还没有歌词');
      for(let index=start;index<end;index++){
        const e=entries[index],row=document.createElement('button');
        row.type='button';row.innerHTML='<small></small><span translate="no"></span>';
        row.firstElementChild.textContent=L.stamp(map.seconds(e.beat));
        row.lastElementChild.textContent=L.display(e);active(row,e===selected);
        row.onclick=()=>select(e,false);list.append(row);
      }
      $('lyricCount').textContent=entries.length?(start+1)+' – '+end+' / '+entries.length:'';
      $('lyricOlder').disabled=page===0;$('lyricNewer').disabled=end>=entries.length;
      if(scroll)list.querySelector('button.on')?.scrollIntoView({block:'nearest'});
    }
    function select(e,scroll=true){
      selected=e;message.textContent='';
      field.value=e?L.decode(e):'';
      position(e?.beat??s.beat);
      initial={text:field.value,beat:beat.valueAsNumber};
      if(e)page=Math.floor(entries.indexOf(e)/pageSize);
      $('lyricDelete').disabled=!e;
      $('lyricSave').textContent=text(e?'更新歌词':'添加歌词');
      render(scroll);
    }
    function refresh(e){
      s.commit();entries=L.get(p);page=Math.min(page,Math.max(0,Math.ceil(entries.length/pageSize)-1));
      select(e);sync();message.textContent=text('已保存歌词，可撤销');
    }
    time.oninput=()=>{
      try{
        beat.value=String(map.beat(L.seconds(time.value)));time.setCustomValidity('');
      }catch(err){time.setCustomValidity(text(err.message));}
    };
    beat.oninput=()=>{
      if(beat.validity.valid){time.value=L.stamp(map.seconds(beat.valueAsNumber));time.setCustomValidity('');}
    };
    $('karConvert').onclick=()=>{
      if(s.p!==p||s.recording||!form.isConnected)return;
      if(!time.validity.valid||!beat.validity.valid||beat.valueAsNumber!==initial.beat||field.value!==initial.text){
        message.textContent=text('请先保存当前歌词的改动，再转换格式');
        return;
      }
      let next=selected;
      if(!L.convert(p,(before,after)=>{if(before===selected)next=after;}))return;
      Motion.replacing(dialog);
      refresh(next);
      message.textContent=text('已转为标准 MIDI 歌词，可撤销');
      $('lyricText').focus({preventScroll:true});
    };
    $('lyricNew').onclick=()=>{select(null);field.focus();};
    $('lyricOlder').onclick=()=>{page--;render();list.scrollTop=0;};
    $('lyricNewer').onclick=()=>{page++;render();list.scrollTop=0;};
    $('lyricEarly').onclick=()=>{if(beat.validity.valid&&time.validity.valid)position(map.beat(Math.max(0,map.seconds(beat.valueAsNumber)-.05)));};
    $('lyricLate').onclick=()=>{if(beat.validity.valid&&time.validity.valid)position(map.beat(map.seconds(beat.valueAsNumber)+.05));};
    $('lyricStamp').onclick=()=>position(s.beat);
    $('lyricSeek').onclick=()=>{if(beat.validity.valid&&time.validity.valid)Sections.locate(beat.valueAsNumber);};
    $('lyricDone').onclick=()=>dialog.close();
    $('lyricDelete').onclick=()=>{
      if(!selected||s.p!==p||s.recording)return;
      const index=entries.indexOf(selected);
      try{L.remove(p,selected);refresh(entries[index+1]||entries[index-1]);}catch(err){message.textContent=text(err.message);}
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if(s.p!==p||s.recording)return;
      try{refresh(L.edit(p,selected,beat.valueAsNumber,field.value));}
      catch(err){message.textContent=text(err.message);}
    };
    select(entries[L.at(entries,s.beat)]);
  }
  return {menu,sequences,encoding,division,exportOptions,exportMode,sync,follow,lyrics};
})();
