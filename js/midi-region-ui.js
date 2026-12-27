'use strict';

I18n.add({'合并 MIDI…':'Merge MIDI…','Shift 拖入':'Shift + drop','导出本轨 MIDI…':'Export track MIDI…','导出循环区间…':'Export loop…',
  '导出选中音符…':'Export selected notes…','导出选中片段…':'Export selected clips…','一次只能合并一个 MIDI 文件':'Merge one MIDI file at a time',
  '小节编号无效':'Invalid measure','合并位置超出范围':'Insertion point out of range','请选择对齐方式':'Choose an alignment mode',
  '请选择含音符或事件的轨道':'Select a track with notes or events','MIDI 原轨编号已用尽':'No source track IDs available',
  '同一通道有多个乐器名称，已保留全部文字':'Several instrument names share a channel. All text is retained.',
  '工程已变化，请重试':'The project changed. Try again.','请先选择有效的时间范围':'Choose a valid time range',
  '请选择导出范围':'Choose an export range','请先设置循环区间':'Set a loop region first',
  '独立鼓组共用第 10 通道，请单轨或分轨 ZIP 导出':'Independent drum kits need channel 10. Export one track or use a ZIP.',
  '请选择一个 MIDI 文件':'Choose a MIDI file','合并到当前工程':'Merge into project','合并音轨':'Merge tracks'});
for(const [name,id] of [['合并 MIDI…','join'],['导出本轨 MIDI…','midi'],['导出循环区间…','midi'],['导出选中音符…','midi'],['导出选中片段…','midi']])
  actionIcons.set(name,id);

const MidiRegions=(()=>{
  const R=MidiRegion,tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const label=(zh,en,content)=>'<label>'+tr(zh,en)+content+'</label>';
  const opt=(id,zh,en,disabled=false)=>'<option value="'+id+'"'+(disabled?' disabled':'')+'>'+esc(tr(zh,en))+'</option>';
  const time=(map,b)=>{
    const p=map.locate(b);
    return p.bar+'.'+p.part+(p.tick?'.'+p.tick:'');
  };
  const channel=n=>n==null?tr('独立','Private'):'CH '+(n+1);
  const count=(n,zh,en)=>n+tr(' '+zh,' '+en);
  const number=(id,n,step=1,min=0)=>'<input id="'+id+'" type="number" step="'+step+'" min="'+min+'" max="10000000" required value="'+n+'">';
  const buttons=(key,caption)=>'<div class="buttons midiActions">'+
    '<button type="button" id="'+key+'Cancel">'+tr('取消','Cancel')+'</button>'+
    '<button class="primary" id="'+key+'Save">'+caption+'</button></div>';
  function collection(key,items,summary){
    const list=$(key+'Tracks'),all=$(key+'All'),rows=document.createDocumentFragment();
    const refs=items.map((item,i)=>{
      const row=document.createElement('label'),info=summary(item),disable=!!info.disabled;
      row.style.setProperty('--part',item.color);
      row.innerHTML='<input type="checkbox" value="'+i+'"'+(disable?' disabled':' checked')+'>'+
        '<i></i><span translate="no">'+esc(info.name)+'</span><small>'+esc(info.detail)+'</small><b></b>';
      row.title=info.title;
      rows.append(row);
      return {item,row,check:row.querySelector('input'),route:row.querySelector('b')};
    });
    list.append(rows);
    all.onchange=()=>{for(const r of refs)if(!r.check.disabled)r.check.checked=all.checked;};
    return {
      refs,read(){
        const active=refs.filter(r=>r.check.checked);
        const n=refs.filter(r=>!r.check.disabled).length;
        all.checked=!!n&&active.length===n;all.indeterminate=active.length>0&&active.length<n;
        return active.map(r=>r.item);
      }
    };
  }
  const selectAll=(key,zh,en)=>'<div class="midiListHead"><label><input id="'+key+'All" type="checkbox" checked>'+tr(zh,en)+'</label><small id="'+key+'Picked"></small></div>';
  let generation=0;
  async function open(file){
    if(s.recording||!file)return;
    const doc=s.p,serial=++generation;
    try{
      if(!/\.(?:mid|midi2?|rmid?|kar)$/i.test(file.name))throw Error('请选择一个 MIDI 文件');
      await DocumentIO.read(file,({project,warnings})=>{
        if(doc===s.p&&serial===generation)mergeDialog(project,file.name,warnings);
      });
    }catch(err){toast(tr('合并失败 · ','Merge failed · ')+I18n.t(err.message));}
  }
  $('mergeFile').onchange=e=>{open(e.target.files[0]);e.target.value='';};
  function mergeDialog(source,title,warnings=[]){
    if(s.recording)return;
    const original=s.p,revision=s.last,clock=Project.clock(s.p),cursor=s.beat,finish=R.duration(original);
    const rows=R.sourceRows(source);
    modal(tr('合并到当前工程','Merge into project'),
      '<form id="mergeForm"><div class="midiBody" id="mergeBody">'+
      '<div class="midiSource"><button type="button" id="mergeBrowse" title="'+tr('更换 MIDI 文件','Choose another MIDI file')+'">'+
      icon('open')+'<span translate="no">'+esc(title)+'</span></button><small>'+Math.round(source.bpm*100)/100+' BPM · '+source.ppq+' PPQ</small></div>'+
      '<div id="mergeGrid">'+
      label('插入位置','Insert at','<select id="mergePosition">'+opt('cursor','播放头','Playhead')+opt('start','工程起点','Start')+opt('bar','指定小节','Measure')+opt('end','工程末尾','End')+'</select>')+
      '<label id="mergeBarField" hidden>'+tr('小节','Measure')+number('mergeBar',clock.locate(cursor).bar,1,1)+'</label>'+
      label('对齐方式','Alignment','<select id="mergeAlign">'+opt('beats','按拍位','Beats')+opt('seconds','按秒数','Seconds')+'</select>')+
      '<label id="mergeTempoField"><input type="checkbox" id="mergeTempo">'+tr('采用源速度','Use source tempo')+'</label></div>'+
      '<div id="mergeMap" aria-hidden="true"><i></i><span></span><b></b></div>'+
      '<div class="midiCount"><output id="mergeSpan"></output><small id="mergeLength"></small></div>'+
      selectAll('merge','源轨','Source tracks')+'<div id="mergeTracks" class="midiTracks"></div>'+
      '<output id="mergeMsg" class="midiMessage" role="status"></output></div>'+
      buttons('merge',tr('合并音轨','Merge tracks'))+'</form>',true);
    dialog.classList.add('midiDialog');
    const list=collection('merge',rows,row=>{
      const title=row.parts.map(t=>displayTone(t.patch,t)).join(' · ');
      return {name:row.name||displayTrackName(row.parts[0]),title:title+' · '+channel(row.channel),
        detail:row.notes?count(row.notes,'音符','notes'):count(row.events,'事件','events'),disabled:!row.notes&&!row.events};
    });
    const body=$('mergeBody'),go=$('mergeSave'),status=$('mergeMsg');
    let options;
    function message(text,risk=false){
      status.textContent=text;status.classList.toggle('risk',risk);
    }
    function preview(){
      options=null;go.disabled=true;
      const chosen=list.read(),where=$('mergePosition').value,custom=where==='bar';
      $('mergeBarField').hidden=!custom;$('mergeBar').disabled=!custom;
      $('mergeGrid').classList.toggle('byBar',custom);
      $('mergePicked').textContent=chosen.length+' / '+rows.length;
      try{
        const at=custom?R.bars(original,+$('mergeBar').value):where==='end'?finish:where==='start'?0:cursor;
        const args={tracks:chosen.flatMap(r=>r.parts),timing:$('mergeAlign').value,tempo:$('mergeTempo').checked,at};
        const part=R.plan(original,source,{...args,preview:true});
        const span=Math.max(finish,part.end,1/480),line=$('mergeMap');
        line.style.setProperty('--old',100*finish/span+'%');
        line.style.setProperty('--where',100*at/span+'%');
        line.style.setProperty('--size',100*(part.end-at)/span+'%');
        const length=(part.tempoPatch?Project.clock({...original,...part.tempoPatch}):clock);
        const sec=length.seconds(part.end)-length.seconds(at);
        $('mergeSpan').textContent=time(clock,at)+' → '+time(clock,part.end);
        $('mergeLength').textContent=count(part.notes,'音符','notes')+' · '+sec.toFixed(2)+' s';
        for(const r of list.refs){
          const route=part.mapping.get(r.item.parts[0]);
          r.route.textContent=!route?'—':route.from===route.to?channel(route.from):(route.from+1)+' → '+channel(route.to);
          r.route.classList.toggle('changed',!!route&&route.from!==route.to);
        }
        const hints=[];
        if(source.smf?.sequence)hints.push(tr('仅合并第 1 个序列。请直接打开文件以选择其他序列。','Only the first sequence is merged. Open the file directly to choose another.'));
        if(part.isolated.length)hints.push(tr('通道已满，独立播放。导出时可用分轨 ZIP。','No free channel. Parts play privately. Use a ZIP to export them.'));
        if(part.borrowed)hints.push(tr('保留共用通道的控制事件。','Shared channel controls included.'));
        if(part.tempoPatch)hints.push(tr('插入段的速度变化将作用于所有轨。','Source tempo affects all tracks within the inserted region.'));
        if(SmfExtra.extension(source)==='.rmi')
          hints.push(tr('仅用 SF2，合并不带入 RIFF 附件或原件。','SF2 only. Merging omits RIFF attachments and the original file.'));
        if(warnings.length)hints.push(...warnings.filter(t=>t!==SmfExtra.rmidNotice).map(t=>I18n.t(t)));
        if(!hints.length)hints.push(tr('添加为新音轨，保留当前工程的拍号和调号。','Adds tracks and keeps the project meter and key.'));
        message(hints.join(' '),!!part.isolated.length||!!part.tempoPatch);
        options=args;go.disabled=false;
      }catch(err){
        $('mergeLength').textContent='';$('mergeSpan').textContent='—';
        $('mergeMap').style.setProperty('--size','0%');
        for(const r of list.refs)r.route.textContent='—';
        message(I18n.t(err.message),true);
      }
    }
    $('mergeForm').onchange=e=>{preview();if(e.target===$('mergePosition'))Motion.reveal?.($('mergeGrid'));};
    $('mergeBar').oninput=preview;
    $('mergeBrowse').onclick=()=>$('mergeFile').click();
    $('mergeCancel').onclick=()=>dialog.close();
    $('mergeForm').onsubmit=e=>{
      e.preventDefault();
      if(!options||go.disabled||!body.isConnected)return;
      try{
        if(s.last!==revision)throw Error('工程已变化，请重试');
        const part=R.plan(original,source,options);
        R.apply(s,part);dialog.close();
        if(!s.running)s.seek(part.at);
        if(!Arrangement.visible())roll.focusTrack(s.current);
        toast(tr('已添加 ','Added ')+count(part.tracks.length,'轨','tracks')+' · '+count(part.notes,'音符','notes'));
      }catch(err){message(I18n.t(err.message),true);}
    };
    preview();
  }

  const {safeName}=MidiExport;
  function zip(parts){
    return MidiExport.zip(parts,parts.map(({source})=>source.name||displayTrackName(source)));
  }
  function quickMerge(){
    if(s.recording)s.stop(false);
    try{
      if(SmfPorts.multiple(s.p.tracks))return exportDialog('all',s.current,'0');
      if(MidiExport.large(s.p)&&!MPE.has(s.p))return exportDialog('all',s.current,'0',true);
      const plan=Midi.exchange(s.p);
      if(Midi.overlaps(plan)||Midi.nameConflicts(plan).length||Midi.karConflict(plan.project))return exportDialog('all',s.current,'0');
    }catch{return exportDialog('all',s.current,'0');}
    download(true,0);
  }
  function exportDialog(scope='all',current=s.current,typeOverride,quick=false){
    if(s.recording)return toast(I18n.t('请先结束录制'));
    const p=s.p,clips=Arrangement.visible()?Arrangement.selection():[],notes=new Set(s.selected);
    const region=p.range,clock=Project.clock(p);
    const location=region||{start:0,end:Math.max(R.duration(p),1)};
    modal(tr('导出标准 MIDI','Export standard MIDI'),
      '<form id="smfExport"><div id="smfBody" class="midiBody"><div class="smfOptions">'+
      label('文件格式','File format','<select id="smfType">'+opt('1','格式 1 · 分轨','Type 1 · tracks')+opt('0','格式 0 · 合并','Type 0 · merged')+
        opt('zip','按轨 ZIP','ZIP · per track')+'</select>')+
      label('范围','Scope','<select id="smfScope">'+opt('all','所有音轨','All tracks')+opt('heard','仅可听音轨','Audible only')+
        opt('current','当前轨','Current track')+opt('tracks','自选轨','Choose tracks')+opt('notes','选中音符','Selected notes',!notes.size)+
        opt('loop','循环区间 A–B','Loop A–B',!region)+opt('clips','选中片段','Selected clips',!clips.length)+opt('time','指定起止拍','Beat range')+'</select>')+
      label('混音','Mix','<select id="smfMix">'+opt('raw','保留原始事件','Original events')+opt('mix','写入推子与移调','Faders & transpose')+'</select>')+'</div>'+
      '<div id="smfRange" hidden>'+label('起点 · 拍','Start · beats',number('smfStart',location.start,'any'))+
        label('终点 · 拍','End · beats',number('smfEnd',location.end,'any'))+'</div>'+
      '<div id="smfChoice" hidden>'+selectAll('smf','音轨','Tracks')+'<div class="midiTracks" id="smfTracks"></div></div>'+
      '<div id="smfLayout" hidden>'+label('分轨依据','Track layout','<select id="smfGrouping">'+
        opt('source','源文件轨','Original tracks')+opt('editor','编辑器声部','Editor parts')+'</select>')+'</div>'+
      '<p id="smfHint"></p>'+
      '<section id="smfTuning" class="smfExtra" hidden><label><input type="checkbox" id="smfTune" checked>'+
        tr('写入微调','Include fine tuning')+'<span id="smfTuneRange"></span></label></section>'+
      '<section id="smfVolume" class="smfExtra" hidden>'+
        '<label><input type="checkbox" id="smfBalance" checked>'+tr('保留声部平衡','Keep part balance')+
        '<span id="smfVolumeGain" aria-live="polite"></span></label>'+
        '<details id="smfVolumeDetails"><summary id="smfVolumeWhy"></summary><div id="smfVolumeRows"></div></details></section>'+
      '<section id="smfPorts" class="smfExtra" hidden aria-live="polite"><span id="smfPortInfo"></span>'+
        '<label id="smfJoinOption"><input type="checkbox" id="smfJoin">'+tr('合并端口并重新分配通道','Merge ports and reassign channels')+'</label></section>'+
      '<section id="smfLayers" class="smfExtra" hidden>'+
        '<label id="smfLayersOption"><input type="checkbox" id="smfLayerKeys" aria-describedby="smfLayersHint">'+
          tr('拆开重叠同音','Separate overlapping keys')+'<span id="smfLayerCount"></span></label>'+
        '<span id="smfLayersHint" aria-live="polite"></span></section>'+
      '<section id="smfConflict" hidden aria-live="polite" aria-labelledby="smfWhy"><p id="smfWhy"></p><div>'+
        '<button type="button" id="smfSeparate">'+tr('保留分轨','Keep type 1')+'</button>'+
        '<label id="smfIsolateOption"><input type="checkbox" id="smfIsolate" aria-describedby="smfWhy">'+tr('分配空闲通道','Use spare channels')+'</label>'+
        '<label><input type="checkbox" id="smfPairLoss" aria-describedby="smfWhy"><span id="smfLossText"></span></label></div></section>'+
      '<div class="smfHead"><strong id="smfSummary"></strong>'+label('编号起点','Numbering','<select id="smfBase" aria-label="'+tr('乐器编号起点','Program numbering')+'">'+
        opt('0','0–127','0–127')+opt('1','1–128','1–128')+'</select>')+'</div>'+
      '<div class="smfScroll"><table><thead><tr><th>'+tr('音轨','Track')+'</th><th>'+tr('通道','CH')+'</th>'+
        '<th title="CC 0 / CC 32">'+tr('Bank 键值','Bank')+'</th><th>Program</th></tr></thead><tbody id="smfParts"></tbody></table></div>'+
      '<output id="smfStatus" class="midiMessage" role="status"></output></div>'+buttons('smf',tr('导出 .mid','Export .mid'))+'</form>',true);
    dialog.classList.add('midiDialog');
    ExchangePlus.exportOptions();
    if(typeOverride)$('smfType').value=typeOverride;
    const form=$('smfExport'),save=$('smfSave'),status=$('smfStatus'),table=$('smfParts'),selector=$('smfScope');
    selector.value=scope;
    const choice=collection('smf',p.tracks,t=>({name:displayTrackName(t),title:displayTone(t.patch,t),
      detail:count(t.notes.length,'音符','notes'),disabled:!R.has(t)}));
    for(const r of choice.refs)r.route.textContent=r.item.channel==null?tr('自动','Auto'):channel(r.item.channel);
    const large=MidiExport.large(p),revision=s.last,cancel=$('smfCancel');
    let data,send,task,locked,auto=false;
    const alive=()=>form.isConnected&&dialog.open;
    const unchanged=()=>s.p===p&&s.last===revision&&!s.recording&&!roll.down;
    function stop(){
      const old=task;
      task=null;
      old?.abort();
    }
    if(large){
      // The asynchronous preview replaces its row set twice in a short
      // interval. Keep the footer and the parameter controls in place.
      form.classList.add('largeMidi');
      form.style.setProperty('--rowsHeight',(Math.min(p.tracks.length,9)*32+32)+'px');
      // Dialog content can be replaced without a close event. A previous
      // dialog's queued close event can also arrive after this form opens.
      const observer=new MutationObserver(()=>{
        if(alive())return;
        observer.disconnect();stop();
      });
      observer.observe(dialog,{childList:true,attributes:true,attributeFilter:['open']});
    }
    function failed(err){
      stop();
      if(!alive())return;
      if(locked){
        for(const el of locked)el.disabled=false;
        locked=null;
        $('smfType').focus({preventScroll:true});
      }
      form.removeAttribute('aria-busy');
      data=send=null;save.disabled=true;
      $('smfSummary').textContent='';
      status.textContent=I18n.t(err.message);status.classList.add('risk');
    }
    function render(){
      const base=+$('smfBase').value;
      const fragment=document.createDocumentFragment();
      const multi=data.multi;
      for(const {t,ch,kit,msb,lsb,pg,switches} of data.rows){
        const el=document.createElement('tr');
        el.innerHTML='<td><i></i><span translate="no">'+esc(displayTrackName(t))+'</span></td><td>'+(ch+1)+(kit?tr(' 鼓',' Dr'):'')+
          '</td><td>'+msb+' / '+lsb+'</td><td>'+(pg+base)+(switches?' <small>+'+switches+'</small>':'')+'</td>';
        if(t.midiPort||multi){
          const cell=el.children[1];
          cell.title=SmfPorts.label(t);
          cell.textContent=(t.midiDevice?'D'+(t.midiPort-255):SmfPorts.label(t))+' / '+cell.textContent;
        }
        el.querySelector('i').style.background=t.color;
        el.title=displayTrackName(t)+' · '+displayTone(t.patch,t)+' · '+tr('原始编号','Raw program')+' '+pg;
        fragment.append(el);
      }
      table.replaceChildren(fragment);
    }
    const volumeBox=$('smfVolume'),balance=$('smfBalance'),details=$('smfVolumeDetails'),volumeRows=$('smfVolumeRows');
    function showVolume(volume,wasHidden){
      if(!volume){volumeBox.hidden=true;return;}
      const amount=Math.abs(volume.db).toFixed(2)+' dB',n=volume.affected.length;
      volumeBox.hidden=false;
      $('smfVolumeGain').textContent=volume.balance?tr('整体 −','Overall −')+amount:tr('逐轨限幅','Limit each part');
      $('smfVolumeWhy').textContent=volume.balance?
        tr(n+' 个声部会超出 CC7 上限',n+(n===1?' part exceeds':' parts exceed')+' the CC7 limit'):
        tr(n+' 个声部最高限至 127，最多降低 '+amount,n+(n===1?' part capped':' parts capped')+' at 127, up to −'+amount);
      const fragment=document.createDocumentFragment();
      for(const {t,peak} of volume.affected){
        const row=document.createElement('div'),value=volume.balance?Math.round(peak*volume.factor):127;
        row.innerHTML='<i></i><span translate="no">'+esc(displayTrackName(t))+'</span>'+
          '<small>CC7 '+Math.round(peak)+' → '+value+'</small>';
        row.querySelector('i').style.background=t.color;
        fragment.append(row);
      }
      volumeRows.replaceChildren(fragment);
      if(!volume.balance)details.open=true;
      if(wasHidden)Motion.reveal?.(volumeBox);
    }
    details.ontoggle=()=>{if(details.open)Motion.reveal?.(volumeRows);};
    const layersBox=$('smfLayers'),layerKeys=$('smfLayerKeys');
    const conflictBox=$('smfConflict'),isolate=$('smfIsolate'),accept=$('smfPairLoss');
    $('smfSeparate').onclick=()=>{
      $('smfType').value='1';review(null,'separate');
    };
    function review(choiceMade,focus){
      if(locked)return;
      stop();
      const owner=document.activeElement;
      // Consent is for this projection only. Never carry a lossy choice
      // across a new selection, mix, port map, time range or file type.
      if(choiceMade!==accept)accept.checked=false;
      if(choiceMade!==isolate)isolate.checked=false;
      if(choiceMade!==layerKeys&&choiceMade!==accept)layerKeys.checked=false;
      if(choiceMade!==accept&&choiceMade!==isolate&&choiceMade!==$('smfJoin'))$('smfJoin').checked=false;
      const mix=$('smfMix').value==='mix',mode=selector.value,type=$('smfType').value;
      const chosen=choice.read(),all=type==='2',pick=!all&&mode==='tracks';
      $('smfChoice').hidden=!pick;
      $('smfPicked').textContent=chosen.length+' / '+p.tracks.length;
      $('smfRange').hidden=all||mode!=='time';
      $('smfStart').disabled=$('smfEnd').disabled=all||mode!=='time';
      const hint=mix?tr('写入移调，并近似写入 CC 7、10、91、93。','Applies transpose and approximates the mix with CC 7, 10, 91 and 93.'):
        tr('保留音高、弯音和控制器，不写入本机混音。','Keeps pitch, bends and controllers. Local mix excluded.');
      $('smfHint').textContent=hint+(type==='zip'?tr('各文件从同一时刻开始。',' Files share the same time origin.'):'');
      status.textContent='';status.classList.remove('risk');table.replaceChildren();
      $('smfSummary').textContent='';save.disabled=true;data=send=null;
      const tuneBox=$('smfTuning'),tuning=$('smfTune').checked,wasHidden=tuneBox.hidden;
      tuneBox.hidden=true;
      const hidden=conflictBox.hidden,portsHidden=$('smfPorts').hidden,volumeHidden=volumeBox.hidden;
      const layersHidden=layersBox.hidden;
      layersBox.hidden=true;
      conflictBox.hidden=true;$('smfPorts').hidden=true;
      const layout=$('smfLayout');
      layout.hidden=type!=='1'||p.midiFile?.format!==1||mode!=='all';
      const parts=!layout.hidden&&$('smfGrouping').value==='editor';
      save.textContent=tr('导出 ','Export ')+(type==='zip'?'.zip':'.mid');
      const sequences=ExchangePlus.exportMode();
      const config={mode,type,mix,parts,current,notes,clips,tracks:pick?chosen:undefined,
        start:+$('smfStart').value,end:+$('smfEnd').value,keepSysex:$('smfKeepSysex')?.checked,
        balance:balance.checked,tuning,join:$('smfJoin').checked,isolate:isolate.checked,
        separateKeys:layerKeys.checked,accept:accept.checked,quick:quick&&focus==='open'};
      volumeBox.hidden=true;
      function ready(view,write){
        if(!alive())return;
        if(large&&!unchanged())throw Error('工程已变化，请重试');
        form.removeAttribute('aria-busy');
        data=view;send=write;auto=config.quick;
        save.disabled=!view.allowed;
        const karNote=view.karNote==='extension'?tr(
          '另存 .mid 会保留文字，但缺少 KAR 声明，歌词可能不显示。可先转换为 FF 05。',
          'The .mid keeps the text but lacks a KAR header. Convert to FF 05 first to keep lyrics visible.'):
          view.karNote==='context'?tr(
            '选区缺少 KAR 分隔或时间信息，文字可能不再显示为歌词。可先转换为 FF 05。',
            'This excerpt lacks KAR separators or timing. Convert to FF 05 first to keep lyrics visible.'):
          view.karNote==='comments'?tr(
            '选区的部分备注可能被识别为 KAR 歌词。','Some comments in this excerpt may be read as KAR lyrics.'):'';
        if(sequences)ExchangePlus.exportMode();
        if(karNote)$('smfHint').textContent+=' '+karNote;
        if(sequences)return;
        const {offsets,portInfo,stacked,conflict,names,volume,sources,start,total}=view;
        if(stacked){
          layersBox.hidden=false;
          const n=stacked.count;
          const caption=count(n,'个音符',n===1?'note':'notes');
          layerKeys.checked=stacked.active;
          $('smfLayersOption').hidden=stacked.linked||type==='0';
          $('smfLayerCount').textContent=caption;
          $('smfLayersHint').textContent=stacked.linked?
            tr('同音重叠，拆轨可能改变松键、控制顺序或逐音表情。请保留原轨。','Keep the original tracks. Splitting could change releases, event order or per-note expression.'):
            type==='0'?tr('同一琴键重复按下，部分软件会调换松键顺序。可选格式 1 拆开重叠同音。',
              'Some readers pair overlapping keys differently. Choose type 1 to separate them.'):
            stacked.active?tr('同音和需要保持先后顺序的按键会写到同通道的附加轨，时值不变。重新合轨可能影响音长。',
              'Overlaps move to new tracks on the same channel. Durations stay intact. Merging removes this separation.'):
            tr('同一琴键还没松开又被按下。若其他软件读出的音长不对，可将它们分到不同文件轨。',
              'Some readers pair a release with the newest press. If durations differ, put overlapping notes on separate tracks.');
          if(layersHidden)Motion.reveal?.(layersBox);
          else if(choiceMade===layerKeys)Motion.reveal?.($('smfLayersHint'));
        }
        if(offsets.length){
          const lo=Math.min(...offsets),hi=Math.max(...offsets),show=x=>(x>0?'+':'')+x;
          $('smfTuneRange').textContent=show(lo)+(lo===hi?'':' … '+show(hi))+tr(' 音分',' cent'+(lo===hi&&Math.abs(lo)===1?'':'s'));
          tuneBox.hidden=false;
          if(wasHidden)Motion.reveal?.(tuneBox);
        }
        showVolume(volume,volumeHidden);
        if(portInfo){
          const {size,flatten,canJoin,changes}=portInfo;
          $('smfPorts').hidden=false;
          $('smfJoinOption').hidden=!canJoin;
          const label=count(size,'个文件端口','file ports');
          let info=label+tr(' · 接收端须支持多端口。',' · Requires multi-port support.');
          if(flatten){
            if(changes){
              const map=changes.map(r=>r.name+' CH '+(r.from+1)+' → '+(r.to+1)).join(' · ');
              info=tr('仅调整导出文件','Export only')+(map?' · '+map:'');
            }else info=label+(canJoin?tr(' · 请保留格式 1 或分配空闲通道。',' · Use type 1 or spare channels.'):
              tr(' · 无法安全合并，请保留格式 1 或导出分轨 ZIP。',' · Cannot merge safely. Use type 1 or a per-track ZIP.'));
          }
          $('smfPortInfo').textContent=info;
          if(portsHidden)Motion.reveal?.($('smfPorts'));
        }
        if(parts)$('smfHint').textContent+=tr(' 每个声部单独写轨。同通道同时换音色时，请优先使用源文件轨。',' One track per part. Use original tracks for simultaneous patch changes.');
        if(SmfExtra.extension(p)==='.rmi')$('smfHint').textContent+=' '+I18n.t('仅原件含 RIFF 附带块。');
        else if(!parts&&!stacked?.active&&p.midiFile&&mode==='all'&&type===String(p.midiFile.format))
          $('smfHint').textContent+=tr(' 原轨结构和附加信息会一并保留。',' Source track layout and attached metadata retained.');
        if(conflict){
          $('smfLossText').textContent=tr('保留通道，接受配对变化','Keep channels and accept changed releases');
          const {internal,canIsolate,affected,addresses,routes}=conflict;
          const unique=items=>[...new Set(items)].join(' · ');
          const port=n=>n?(n<256?'P'+(n+1):'D'+(n-255))+' / ':'';
          conflictBox.hidden=false;
          $('smfSeparate').hidden=internal;
          $('smfIsolateOption').hidden=!canIsolate;
          if(routes){
            const where=unique(routes.map(r=>port(r.port)+'CH '+(r.from+1)+' → '+(r.to+1)));
            $('smfWhy').textContent=where+tr('。同步复制音色和控制器，只影响导出。',' · Program and controls copied for export only.');
          }else{
            const who=unique(addresses.map(a=>port(a.port)+'CH '+(a.ch+1)));
            const detail=affected+tr(' 个重叠音符的时长、抬键力度或踏板衔接会改变。',' overlapping notes would change duration, release velocity or pedalling.');
            $('smfWhy').textContent=who+' · '+detail+(!canIsolate&&internal?
              tr('无法安全改派通道，请另存工程以保留原配对。',' No safe remap. Save a project to preserve these pairings.'):'');
          }
          if(hidden)Motion.reveal?.(conflictBox);
          else Motion.reveal?.($('smfWhy'));
        }
        if(names.length||view.kar){
          const why=[names.length&&'CH '+names.map(bus=>(bus&15)+1).join(', ')+tr(
            ' · 多个声部共用通道。合轨保留文字，无法区分各自的轨名。',' · Shared channel. A merge keeps the text but loses separate track labels.'),
            view.kar&&tr('合轨后普通备注可能被识别为 KAR 歌词。格式 1 可保持分轨。',
              'Merging may treat comments as KAR lyrics. Format 1 keeps the tracks separate.')].filter(Boolean).join(' ');
          if(conflict){
            $('smfWhy').textContent+=' '+why;
            if(conflict.routes)$('smfLossText').textContent=tr('合并为单轨','Merge into a single track');
          }
          else{
            conflictBox.hidden=false;$('smfSeparate').hidden=false;$('smfIsolateOption').hidden=true;
            $('smfWhy').textContent=why;
            $('smfLossText').textContent=tr('合并为单轨','Merge into a single track');
            if(hidden)Motion.reveal?.(conflictBox);
          }
        }
        const countCH=new Set(view.rows.map(r=>r.ch)).size;
        const summary=type==='0'?tr('合并为 1 轨','Merged · 1 track'):
          sources?count(sources.length,'个文件','files'):count(view.count,'个声部','parts');
        $('smfSummary').textContent=summary+' · '+(start!=null?time(clock,start)+' → '+time(clock,start+total):count(countCH,'通道','channels'))+' · '+ExchangePlus.division(view.division);
        render();
        if(large)Motion.reveal(table,2);
        status.textContent=view.warnings.length?view.warnings.map(t=>I18n.t(t)).join(' · '):start!=null?
          tr('从第 0 拍开始，带入起点的速度、调号、音色和控制器。','Starts at zero with tempo, key, program and live controller values.'):
          tr('Bank 显示 MSB / LSB。编号起点只影响查看。','Bank shows MSB / LSB. Numbering changes the display only.');
        if(auto&&view.allowed&&!karNote){submit();return;}
        // Do not steal focus from a control the user reached while reviewing.
        if(large&&document.activeElement!==owner&&document.activeElement!==document.body)return;
        if(focus==='separate')(save.disabled?$('smfType'):save).focus();
        else if(focus==='open'&&!conflictBox.hidden){
          const first=!$('smfSeparate').hidden?$('smfSeparate'):!$('smfIsolateOption').hidden?isolate:accept;
          first.focus({preventScroll:true});
          conflictBox.scrollIntoView({block:'nearest'});
        }else if(large&&choiceMade?.isConnected&&choiceMade===owner)choiceMade.focus({preventScroll:true});
      }
      try{
        if(!large){
          const job=MidiExport.prepare(p,config);
          ready(job.view,labels=>finish(job.write(labels),job.notice));
          return;
        }
        if(!unchanged())throw Error('工程已变化，请重试');
        form.setAttribute('aria-busy','true');
        save.disabled=true;
        status.textContent=tr('正在检查音轨和控制器…','Checking tracks and controllers…');
        const controller=task=new AbortController();
        const live=()=>task===controller&&alive()&&!controller.signal.aborted;
        controller.signal.addEventListener('abort',()=>{
          if(task===controller&&alive())dialog.close();
        },{once:true});
        const progress=(part,total)=>{
          if(live())status.textContent=tr('正在写入分轨 ','Writing tracks ')+part+' / '+total;
        };
        const input=MidiExport.pack(p,config,revision);
        DocumentIO.exportMidi(input,controller,ready,progress).then(result=>{
          if(!live()||!result?.blob)return;
          if(!unchanged())throw Error('工程已变化，请重试');
          finish(result.blob,result.notice);
        }).catch(err=>{if(live())failed(err);});
      }catch(err){failed(err);}
    }
    function finish(blob,notice){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      const title=auto?p.title.replace(/[\\/:*?"<>|]/g,'_'):safeName(p.title);
      a.download=title+(data.sources?'.zip':'.mid');
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      dialog.close();
      if(notice)toast(notice);
    }
    function submit(){
      if(!data?.allowed||!send||save.disabled||locked||!alive())return;
      try{
        if(large){
          if(!unchanged())throw Error('工程已变化，请重试');
          locked=Array.from(form.elements).filter(el=>el!==cancel&&!el.disabled);
          for(const el of locked)el.disabled=true;
          form.setAttribute('aria-busy','true');
          status.textContent=data.sources?tr('正在准备分轨…','Preparing tracks…'):tr('正在写入 MIDI…','Writing MIDI…');
          $('smfSummary').textContent=status.textContent;
          cancel.focus({preventScroll:true});
        }
        const labels=data.sources?.map(({index,t})=>t.name||displayTrackName(p.tracks[index]||t));
        send(labels);
      }catch(err){failed(err);}
    }
    cancel.onclick=()=>{stop();dialog.close();};
    form.onchange=e=>{
      if(e.target===$('smfBase')){if(data?.rows)render();return;}
      review(e.target);
      if(e.target===selector)Motion.reveal?.(selector.value==='tracks'?$('smfChoice'):selector.value==='time'?$('smfRange'):$('smfParts'));
    };
    $('smfStart').oninput=$('smfEnd').oninput=review;
    form.onsubmit=e=>{e.preventDefault();submit();};
    review(null,'open');
  }
  return {open,mergeDialog,quickMerge,exportDialog,zip};
})();
