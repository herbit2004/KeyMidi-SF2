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
      if(!/\.(?:mid|midi2?)$/i.test(file.name))throw Error('请选择一个 MIDI 文件');
      const raw=await file.arrayBuffer();
      if(doc!==s.p||serial!==generation||s.recording)return;
      const {project,warnings}=(/\.midi2$/i.test(file.name)?Midi2:Midi).read(raw,file.name.replace(/\.(?:mid|midi2?)$/i,''));
      mergeDialog(project,file.name,warnings);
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
        if(part.isolated.length)hints.push(tr('通道已满，独立播放。导出时可用分轨 ZIP。','No free channel. Parts play privately. Use a ZIP to export them.'));
        if(part.borrowed)hints.push(tr('保留共用通道的控制事件。','Shared channel controls included.'));
        if(part.tempoPatch)hints.push(tr('插入段的速度变化将作用于所有轨。','Source tempo affects all tracks within the inserted region.'));
        if(warnings.length)hints.push(...warnings.map(t=>I18n.t(t)));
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

  const safeName=s=>String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/^\.+|[ .]+$/g,'').slice(0,72)||'Track';
  function zip(parts,onOrderNotice){
    const names=String(parts.length).length;
    const files=parts.map(({source,project},i)=>{
      const data=Midi.write(project,1,{onOrderNotice});
      const prefix=String(i+1).padStart(Math.max(names,2),'0');
      const name=prefix+' '+safeName(source.name||displayTrackName(source))+'.mid';
      return {blob:new Blob([data],{type:'audio/midi'}),name,crc:AudioFile.checksum(data)};
    });
    return AudioFile.zip(files);
  }
  function quickMerge(){
    if(s.recording)s.stop(false);
    try{
      if(SmfPorts.multiple(s.p.tracks))return exportDialog('all',s.current,'0');
      const plan=Midi.exchange(s.p);
      if(Midi.overlaps(plan)||Midi.nameConflicts(plan).length)return exportDialog('all',s.current,'0');
    }catch{return exportDialog('all',s.current,'0');}
    download(true,0);
  }
  function exportDialog(scope='all',current=s.current,typeOverride){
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
    let data,zipParts;
    const error=err=>{status.textContent=I18n.t(err.message);status.classList.add('risk');};
    function render(){
      const base=+$('smfBase').value;
      const fragment=document.createDocumentFragment();
      const multi=SmfPorts.multiple(data.project.tracks);
      const E=Project.events,lanes=E.compile(data.project,false).lanes;
      for(const [t,ch] of data.channels){
        const el=document.createElement('tr');
        const first=t.notes.find(n=>!n.muted&&n.velocity>0);
        const start=first&&(lanes.get(t)||E.lane(t.events)).at(first.startTime,first.onOrder);
        const raw=start?.program!=null,active=raw?E.programKey(ch,start,!!t.mpe):t.patch;
        const kit=E.kit(t,active,raw);
        const [msb,lsb,pg]=Midi.preset(raw?start.bank+':'+start.program:t.patch,ch,raw);
        // A merged track can initialize its existing patch after beat zero.
        // Only count transitions that actually change the sounding program.
        let switches=0,playing=t.patch;
        const state=Project.events.state();
        for(const event of t.events){
          Project.events.apply(state,event);
          if(event.type!=='program')continue;
          const patch=Project.events.programKey(ch,state,!!t.mpe);
          if(event.beat>0&&playing!==patch)switches++;
          playing=patch;
        }
        el.innerHTML='<td><i></i><span translate="no">'+esc(displayTrackName(t))+'</span></td><td>'+(ch+1)+(kit?tr(' 鼓',' Dr'):'')+
          '</td><td>'+msb[2]+' / '+lsb[2]+'</td><td>'+(pg[1]+base)+(switches?' <small>+'+switches+'</small>':'')+'</td>';
        if(t.midiPort||multi){
          const cell=el.children[1];
          cell.title=SmfPorts.label(t);
          cell.textContent=(t.midiDevice?'D'+(t.midiPort-255):SmfPorts.label(t))+' / '+cell.textContent;
        }
        el.querySelector('i').style.background=t.color;
        el.title=displayTrackName(t)+' · '+displayTone(t.patch,t)+' · '+tr('原始编号','Raw program')+' '+pg[1];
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
    const conflictBox=$('smfConflict'),isolate=$('smfIsolate'),accept=$('smfPairLoss');
    $('smfSeparate').onclick=()=>{
      $('smfType').value='1';review();
      (save.disabled?$('smfType'):save).focus();
    };
    function review(choiceMade){
      // Consent is for this projection only. Never carry a lossy choice
      // across a new selection, mix, port map, time range or file type.
      if(choiceMade!==accept)accept.checked=false;
      if(choiceMade!==isolate)isolate.checked=false;
      const mix=$('smfMix').value==='mix',mode=selector.value,audible=mode==='heard',type=$('smfType').value;
      const chosen=choice.read(),all=type==='2',pick=!all&&mode==='tracks';
      $('smfChoice').hidden=!pick;
      $('smfPicked').textContent=chosen.length+' / '+p.tracks.length;
      $('smfRange').hidden=all||mode!=='time';
      $('smfStart').disabled=$('smfEnd').disabled=all||mode!=='time';
      const hint=mix?tr('写入移调，并近似写入 CC 7、10、91、93。','Applies transpose and approximates the mix with CC 7, 10, 91 and 93.'):
        tr('保留音高、弯音和控制器，不写入本机混音。','Keeps pitch, bends and controllers. Local mix excluded.');
      $('smfHint').textContent=hint+(type==='zip'?tr('各文件从同一时刻开始。',' Files share the same time origin.'):'');
      status.textContent='';status.classList.remove('risk');table.replaceChildren();
      $('smfSummary').textContent='';save.disabled=true;data=zipParts=null;
      const tuneBox=$('smfTuning'),tuning=$('smfTune').checked,wasHidden=tuneBox.hidden;
      tuneBox.hidden=true;
      const hidden=conflictBox.hidden,portsHidden=$('smfPorts').hidden,volumeHidden=volumeBox.hidden;
      conflictBox.hidden=true;$('smfPorts').hidden=true;
      const layout=$('smfLayout');
      layout.hidden=type!=='1'||p.midiFile?.format!==1||mode!=='all';
      const parts=!layout.hidden&&$('smfGrouping').value==='editor';
      save.textContent=tr('导出 ','Export ')+(type==='zip'?'.zip':'.mid');
      try{
        if(ExchangePlus.exportMode()){volumeBox.hidden=true;data={project:p};return;}
        let raw=R.scope(p,mode,{current,clips,notes,tracks:pick?chosen:undefined,start:+$('smfStart').value,end:+$('smfEnd').value});
        if(parts){
          // Create separate MTrks even when two parts share a source and channel.
          raw={...raw,tracks:raw.tracks.map((t,i)=>({...t,midiSource:i+1}))};
          delete raw.midiFile;
          const ids=new Map();
          p.tracks.forEach((t,i)=>{if(t.midiSource!=null&&!ids.has(t.midiSource))ids.set(t.midiSource,i+1);});
          const reroute=m=>m.source==null?m:{...m,source:ids.get(m.source)??0};
          if(raw.meta)raw.meta=raw.meta.map(reroute);
          if(raw.smf)raw.smf={...raw.smf,...(raw.smf.sysex?{sysex:raw.smf.sysex.map(reroute)}:{}),
            ...(raw.smf.orphanOffs?{orphanOffs:raw.smf.orphanOffs.map(reroute)}:{})};
        }
        if(raw.smf?.sysex && !$('smfKeepSysex')?.checked){
          const smf={...raw.smf};delete smf.sysex;
          raw={...raw,smf};
        }
        if(mix){
          const buses=audible?Project.folders.mix(raw):null;
          const offsets=raw.tracks.filter(t=>t.detune&&(!buses||buses.audible(t))&&t.notes.some(n=>!n.muted&&n.velocity>0)).map(t=>t.detune);
          if(offsets.length){
            const lo=Math.min(...offsets),hi=Math.max(...offsets),show=x=>(x>0?'+':'')+x;
            $('smfTuneRange').textContent=show(lo)+(lo===hi?'':' … '+show(hi))+tr(' 音分',' cent'+(lo===hi&&Math.abs(lo)===1?'':'s'));
            tuneBox.hidden=false;
            if(wasHidden)Motion.reveal?.(tuneBox);
          }
        }
        const total=R.duration(raw);
        if(type==='zip'){
          zipParts=R.exportParts(raw,{mix,audible,balance:balance.checked,tuning});
          const channels=new Map(),warnings=new Set();
          for(const part of zipParts){
            for(const [t,ch] of part.channels)channels.set(t,ch);
            for(const w of part.warnings)warnings.add(w);
          }
          data={project:raw,channels,warnings:[...warnings],volume:zipParts[0].volume};
        }else data=Midi.exchange(raw,{mix,audible,balance:balance.checked,tuning});
        showVolume(data.volume,volumeHidden);
        let unresolved=false;
        if(type==='0'||type==='1'){
          const ports=SmfPorts.group(data.project.tracks);
          if(ports.size>1){
            const flatten=type==='0'&&p.midiFile?.format!==0;
            const merged=flatten?SmfPorts.collapse(data):null;
            $('smfPorts').hidden=false;
            $('smfJoinOption').hidden=!merged;
            const label=count(ports.size,'个文件端口','file ports');
            let info=label+tr(' · 接收端须支持多端口。',' · Requires multi-port support.');
            if(flatten){
              if(merged&&$('smfJoin').checked){
                data=merged;
                const map=merged.changes.map(r=>r.name+' CH '+(r.from+1)+' → '+(r.to+1)).join(' · ');
                info=tr('仅调整导出文件','Export only')+(map?' · '+map:'');
              }else{
                unresolved=true;
                info=label+(merged?tr(' · 请保留格式 1 或分配空闲通道。',' · Use type 1 or spare channels.'):
                  tr(' · 无法安全合并，请保留格式 1 或导出分轨 ZIP。',' · Cannot merge safely. Use type 1 or a per-track ZIP.'));
              }
            }
            $('smfPortInfo').textContent=info;
            if(portsHidden)Motion.reveal?.($('smfPorts'));
          }
          if(parts)$('smfHint').textContent+=tr(' 每个声部单独写轨。同通道同时换音色时，请优先使用源文件轨。',' One track per part. Use original tracks for simultaneous patch changes.');
          if(!parts&&p.midiFile&&mode==='all'&&type===String(p.midiFile.format))
            $('smfHint').textContent+=tr(' 原轨结构和附加信息会一并保留。',' Source track layout and attached metadata retained.');
        }
        const jobs=zipParts||[data],issues=[],joined=!unresolved;
        if(!unresolved)for(const [i,part] of jobs.entries()){
          const risk=Midi.overlaps(part,type==='0'?0:1);
          if(risk&&(type==='0'||risk.internal))issues.push({i,risk});
        }
        if(issues.length){
          $('smfLossText').textContent=tr('保留通道，接受配对变化','Keep channels and accept changed releases');
          const internal=issues.some(x=>x.risk.internal),canIsolate=issues.every(x=>x.risk.canIsolate);
          const affected=issues.reduce((n,x)=>n+(type==='0'?x.risk.count:x.risk.internalCount),0);
          const unique=items=>[...new Set(items)].join(' · ');
          const port=n=>n?(n<256?'P'+(n+1):'D'+(n-255))+' / ':'';
          conflictBox.hidden=false;
          $('smfSeparate').hidden=internal;
          $('smfIsolateOption').hidden=!canIsolate;
          if(canIsolate&&isolate.checked){
            for(const {i,risk} of issues)jobs[i]=Midi.isolate(jobs[i],risk);
            if(zipParts)data.channels=new Map(jobs.flatMap(job=>[...job.channels]));
            else data=jobs[0];
            const where=unique(issues.flatMap(x=>x.risk.routes.map(r=>port(r.port)+'CH '+(r.from+1)+' → '+(r.to+1))));
            $('smfWhy').textContent=where+tr('。同步复制音色和控制器，只影响导出。',' · Program and controls copied for export only.');
          }else{
            unresolved=!accept.checked;
            const who=unique(issues.flatMap(x=>x.risk.addresses.map(a=>port(a.port)+'CH '+(a.ch+1))));
            const detail=affected+tr(' 个重叠音符的时长、抬键力度或踏板衔接会改变。',' overlapping notes would change duration, release velocity or pedalling.');
            $('smfWhy').textContent=who+' · '+detail+(!canIsolate&&internal?
              tr('无法安全改派通道，请另存工程以保留原配对。',' No safe remap. Save a project to preserve these pairings.'):'');
          }
          if(hidden)Motion.reveal?.(conflictBox);
          else Motion.reveal?.($('smfWhy'));
        }
        const names=joined&&type==='0'?Midi.nameConflicts(data):[];
        if(names.length){
          const why='CH '+names.map(bus=>(bus&15)+1).join(', ')+tr(
            ' · 多个声部共用通道。合轨保留文字，无法区分各自的轨名。',' · Shared channel. A merge keeps the text but loses separate track labels.');
          if(issues.length)$('smfWhy').textContent+=' '+why;
          else{
            conflictBox.hidden=false;$('smfSeparate').hidden=false;$('smfIsolateOption').hidden=true;
            $('smfWhy').textContent=why;
            $('smfLossText').textContent=tr('合并为单轨','Merge into a single track');
            unresolved=!accept.checked;
            if(hidden)Motion.reveal?.(conflictBox);
          }
        }
        const countCH=new Set(data.channels.values()).size;
        const summary=type==='0'?tr('合并为 1 轨','Merged · 1 track'):
          zipParts?count(zipParts.length,'个文件','files'):count(data.project.tracks.length,'个声部','parts');
        const sliced=['notes','clips','loop','time'].includes(mode);
        const start=mode==='notes'?R.bounds(notes).start:mode==='clips'?Math.min(...clips.map(c=>c.start)):
          mode==='loop'?p.range.start:mode==='time'?+$('smfStart').value:0;
        $('smfSummary').textContent=summary+' · '+(sliced?time(clock,start)+' → '+time(clock,start+total):count(countCH,'通道','channels'))+' · '+ExchangePlus.division(raw);
        render();
        status.textContent=data.warnings.length?data.warnings.map(t=>I18n.t(t)).join(' · '):sliced?
          tr('从第 0 拍开始，带入起点的速度、调号、音色和控制器。','Starts at zero with tempo, key, program and live controller values.'):
          tr('Bank 显示 MSB / LSB。编号起点只影响查看。','Bank shows MSB / LSB. Numbering changes the display only.');
        save.disabled=unresolved;
      }catch(err){volumeBox.hidden=true;error(err);}
    }
    $('smfCancel').onclick=()=>dialog.close();
    form.onchange=e=>{
      if(e.target===$('smfBase')&&data)return render();
      review(e.target);
      if(e.target===selector)Motion.reveal?.(selector.value==='tracks'?$('smfChoice'):selector.value==='time'?$('smfRange'):$('smfParts'));
    };
    $('smfStart').oninput=$('smfEnd').oninput=review;
    form.onsubmit=e=>{
      e.preventDefault();
      if(!data||save.disabled)return;
      try{
        let notice;
        const onOrderNotice=info=>{notice??=info.message;};
        if(zipParts){
          const result=zip(zipParts,onOrderNotice),a=document.createElement('a');
          a.href=URL.createObjectURL(result);a.download=safeName(p.title)+'.zip';
          a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
        }else{
          const bytes=Midi.write(data.project,+$('smfType').value,{onOrderNotice}),a=document.createElement('a');
          a.href=URL.createObjectURL(new Blob([bytes],{type:'audio/midi'}));
          a.download=safeName(p.title)+'.mid';
          a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
        }
        dialog.close();
        if(notice)toast(notice);
      }catch(err){error(err);}
    };
    review();
    if(!conflictBox.hidden){
      const first=!$('smfSeparate').hidden?$('smfSeparate'):!$('smfIsolateOption').hidden?isolate:accept;
      first.focus({preventScroll:true});
      conflictBox.scrollIntoView({block:'nearest'});
    }
  }
  return {open,mergeDialog,quickMerge,exportDialog,zip};
})();
