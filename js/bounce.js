'use strict';

const Bounce=(()=>{
  const clean=name=>String(name).replace(/[\\/:*?"<>|\x00-\x1F]/g,'_').replace(/^[. ]+|[. ]+$/g,'').slice(0,65)||'KeyMidi';
  const secondsLabel=n=>{
    const ticks=Math.round(n*100);
    return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0');
  };
  const sizeLabel=n=>n<1048576?(n/1024).toFixed(1)+' KiB':(n/1048576).toFixed(1)+' MiB';
  const limit=512*1024*1024,zipLimit=0xffffffff;
  const tooLong='单轨渲染预计超过 512 MiB，请缩短范围或降低采样率';
  const tooLarge='整个 ZIP 超过 4 GiB，请分包下载';
  const needFile='请另存到文件，或缩短范围后下载';
  const fileName=(title,stems)=>title+(stems?' · 分轨.zip':'.wav');
  // Rendering is serial. Keep one stereo AudioBuffer and at most two
  // transient encoded blocks when writing to disk. The ordinary download
  // path also budgets for the PCM conversion and all retained Blob entries.
  function layout(jobs,frames,wavSize,stems,budget=limit,fx=false){
    // One shared chorus curve per context, including Web Audio's copy.
    const modulation=fx?8*(1+Math.ceil(frames/128)):0;
    const renderBytes=frames*8+modulation,streamBytes=renderBytes+2*(AudioFile.block||65536)*8;
    if(!Number.isSafeInteger(frames)||streamBytes>budget)throw Error(tooLong);
    const files=jobs.map(j=>({name:j.name+'.wav',size:wavSize}));
    const sizes=files.map(file=>stems?(AudioFile.zipSize?.([file])??(file.size+22))-22:file.size);
    const header=stems?22:0,estimate=sizes.reduce((s,n)=>s+n,header);
    // For long files, assemble immutable Blob chunks while encoding.
    // Allow one transient input block and its Blob copy. This matters for
    // a single large stem even when every ZIP contains just one entry.
    const compact=renderBytes+wavSize+estimate>budget && streamBytes<renderBytes+wavSize;
    const working=compact?streamBytes:renderBytes+wavSize;
    const memory=working+estimate;
    const zipOverflow=stems&&(estimate>=zipLimit || files.length>=65535);
    const download=!zipOverflow && memory<=budget;
    const batches=[];
    if(stems&&!download){
      let start=0,bytes=header;
      const max=Math.min(zipLimit-1,budget-working);
      for(let i=0;i<sizes.length;i++){
        if(header+sizes[i]>max){batches.length=0;start=files.length;break;}
        if(bytes+sizes[i]>max||i-start===65534){
          batches.push({start,end:i,bytes});start=i;bytes=header;
        }
        bytes+=sizes[i];
      }
      if(start<sizes.length)batches.push({start,end:sizes.length,bytes});
    }
    return {files,estimate,memory,streamBytes,zipOverflow,download,batches,wavSize,compact};
  }
  function part(p,index){
    const item=p.batches[index];
    if(!item)throw Error('请选择有效的分包');
    const {start,end,bytes}=item;
    const tag=String(index+1).padStart(2,'0')+'-'+String(p.batches.length).padStart(2,'0');
    return {...p,jobs:p.jobs.slice(start,end),files:p.files.slice(start,end),batches:[],download:true,
      name:p.title+' · 分轨 '+tag+'.zip',estimate:bytes,memory:p.memory-p.estimate+bytes,zipOverflow:false};
  }
  // A newly constructed native compressor can attenuate the first attack
  // even below its threshold. Let it settle on silence. Quantize the lead
  // to whole render blocks so control-rate automation keeps its phase.
  function warmFrames(rate,fx,bus){
    const release=fx&&Number.isFinite(bus?.release)?Math.min(1,Math.max(.02,bus.release)):.16;
    return 128*Math.ceil((1.3*release+.05)*rate/128);
  }
  // The encoder and PCM inspector use channel views only. Never allocate
  // another song-length AudioBuffer to take a short prefix off the front.
  function windowPCM(source,start){
    if(!start)return source;
    const {numberOfChannels,sampleRate}=source,length=source.length-start;
    return {numberOfChannels,sampleRate,length,duration:length/sampleRate,
      getChannelData:i=>source.getChannelData(i).subarray(start)};
  }
  function plan(session,opts){
    const {mode='mix',scope='all',rate=44100,bits=24,tail=2,mono=false,normalize=false,fx=true}=opts;
    if(![44100,48000,96000].includes(rate) || ![16,24,32].includes(bits) || !Number.isFinite(tail) || tail<0 || tail>20)
      throw Error('请选择有效的采样率、位深和尾音时长');
    const p=session.p,clock=Project.clock(p);
    const all=mode!=='current'?p.tracks:[session.current];
    let start=0,end=session.length;
    if(scope==='range'){
      if(!p.range)throw Error('请先在时间尺上拖出 A–B 区间');
      start=p.range.start;end=p.range.end;
    }
    if(scope==='selection'){
      const bounds=Edits.bounds(session.selected);
      if(!bounds)throw Error('请先在卷帘选择音符');
      start=bounds.start;end=bounds.end;
    }
    if(!(end>start))throw Error('此范围没有音符');
    // Bucket notes once. Filtering one combined array for every stem was
    // quadratic in the number of tracks when importing a large orchestra.
    const keyParts=session.keyParts&&session.keyPlan((n,t)=>session.audible(t)&&
      (mode!=='current'||t===session.current)&&(scope!=='selection'||session.selected.has(n)));
    const stems=mode==='stems',title=clean(p.title),tracks=[],missing=[],mix=[],jobs=[];
    let first=start;
    for(const [index,t] of all.entries()){
      if(!session.audible(t))continue;
      const lane=session.automation.lanes.get(t);
      const audible=t.notes.filter(n=>!n.muted && n.velocity>0 && n.startTime<end && (scope!=='selection'||session.selected.has(n)));
      if(!audible.some(n=>n.endTime>start&&(lane?.soundingEnd(n)??n.endTime)>Math.max(start,n.startTime)))continue;
      tracks.push(t);
      if(t.fontId && !session.audio.banks.has(t.fontId))missing.push(t);
      const rows=stems?[]:mix;
      for(const n of audible){rows.push({t,n});first=Math.min(first,n.startTime);}
      if(stems)jobs.push({name:String(index+1).padStart(2,'0')+' '+clean(trackName(t)),rows});
    }
    if(!tracks.length)throw Error('此范围没有可听音符，请检查静音、独奏和选区');
    if(!session.audio.font)throw Error('请先载入音色库');
    // Render through the start boundary instead of retriggering held notes
    // at A. This keeps the sample phase, envelopes and pedal state intact.
    let offset=scope==='selection'?clock.seconds(start):0;
    let crop=Math.round((clock.seconds(start)-offset)*rate);
    let frames=Math.ceil((clock.seconds(end)-offset+tail)*rate-1e-7);
    if(scope==='selection'){
      // Native playbackRate is sampled once per render quantum. A selection
      // starting between blocks must keep the same phase as the full song.
      // Preserve the rounded start and the existing duration to the frame.
      const skip=Math.floor(offset*rate/128)*128;
      crop=Math.round(offset*rate)-skip;
      offset=skip/rate;frames+=crop;
    }
    if(scope==='range'&&crop>0&&frames*8>limit/2){
      // Long leading silence can otherwise block even a short A–B excerpt.
      // Discard complete, empty render quanta only. Start all real notes
      // from their original attack and chase their exact controller state.
      const skip=Math.floor(clock.seconds(first)*rate/128)*128;
      offset=skip/rate;crop-=skip;frames-=skip;
    }
    const output=frames-crop;
    if(output<1)throw Error('导出区间过短');
    const bytes=output*(mono?1:2)*(bits/8),wavSize=bytes+(bits===32?56:44)+(bytes&1);
    if(!stems)jobs.push({name:title,rows:mix});
    for(const {rows} of jobs)rows.sort((a,b)=>a.n.startTime-b.n.startTime);
    const name=fileName(title,stems),bus={...session.audio.fx};
    const lead=warmFrames(rate,fx,bus);
    return {clock,keyParts,voiceExpression:session.voiceExpression,crop,frames,start,end,rate,bits,mono,normalize,fx,jobs,missing,offset,name,
      releaseExpression:session.releaseExpression,releaseLimit:scope==='all'?Infinity:end,
      lead,...layout(jobs,frames+lead,wavSize,stems,limit,fx),
      folders:p.folders?.map(g=>({...g}))||[],tracks,
      output,mode,seconds:output/rate,title,session,automation:session.automation,playbackLanes:session.playbackLanes,
      bus,banks:new Map(session.audio.banks),font:session.audio.font,builtin:session.audio.builtin};
  }
  async function render(p,job,report,signal){
    AudioFile.cancelled(signal);
    const lead=p.lead??0;
    const context=new OfflineAudioContext(2,p.frames+lead,p.rate);
    const engine=new Sampler(()=>context);
    engine.projectFrame=Math.round(p.offset*p.rate)-lead;
    engine.font=p.font;engine.builtin=p.builtin;engine.banks=p.banks;
    engine.effects=p.fx;
    engine.fx={...p.bus};
    if(!p.fx){engine.fx.echo=engine.fx.room=0;}
    if(p.folders?.length)engine.bindGroups(p.tracks,p.folders);
    engine.start();
    const seconds=p.clock.seconds;
    let cursor=0,queued=0,silent=0,stamp=performance.now();
    async function enqueue(until){
      while(cursor<job.rows.length){
        const {n,t}=job.rows[cursor];
        const onset=Math.max(p.offset,seconds(n.startTime)),at=onset-p.offset;
        if(at>=until)break;
        cursor++;
        const part=p.keyParts?.get(n);
        if(part?.first)continue;
        const lane=(p.playbackLanes||p.automation.lanes).get(t);
        const release=Math.min(p.end,part?.last?.end??lane?.soundingEnd(n)??n.endTime),len=seconds(release)-onset;
        if(len<=0)continue;
        const expr=p.voiceExpression(lane,n,part,n.startTime,release,seconds);
        p.releaseExpression?.(expr,t,n,lane,n.startTime,release,seconds,p.releaseLimit);
        const program=p.session.resolve(t,expr?.initial,Project.pitch(t,n.midiNote));
        const file=engine.bankFor(program,t),preset=file?.index.get(program);
        const matches=preset && file.match(preset,Project.pitch(t,n.midiNote),n.velocity);
        if(!matches?.length){if(release>p.start)silent++;continue;}
        const when=(onset*p.rate-engine.projectFrame)/p.rate;
        engine.play(t,n.midiNote,n.velocity,when,len,true,matches,expr,program);
        if(release>p.start)queued++;
        if(cursor%48===0 && performance.now()-stamp>10){
          await AudioFile.pause();AudioFile.cancelled(signal);stamp=performance.now();
        }
      }
    }
    // Use aligned suspension points to build only a small window of nodes.
    // The offline clock advances independently from UI frames and live output.
    const stride=Math.ceil(p.rate*1.5/128)*128;
    let boundary=context.suspend && context.resume?stride:p.frames;
    let rendered,complete=false;
    try{
      while(boundary<p.frames){
        await enqueue(boundary/p.rate);
        AudioFile.cancelled(signal);
        const checkpoint=context.suspend((boundary+lead)/p.rate);
        if(!rendered)rendered=context.startRendering();
        else await context.resume();
        await Promise.race([checkpoint,rendered.then(()=>{throw Error('离线渲染提前结束');})]);
        report(boundary/p.frames);
        await AudioFile.pause();AudioFile.cancelled(signal);
        boundary+=stride;
      }
      await enqueue(Infinity);
      if(!queued)throw Error(job.name+' 没有匹配的音色分区，请检查采样范围');
      if(!rendered)rendered=context.startRendering();
      else await context.resume();
      const buffer=await rendered;
      complete=true;
      AudioFile.cancelled(signal);report(1);
      return {buffer:windowPCM(buffer,lead),silent};
    }finally{
      if(rendered && !complete && context.state==='suspended'){
        engine.limiter.disconnect();
        context.resume().catch(()=>{});
      }
    }
  }
  const text=key=>typeof I18n==='undefined'?key:I18n.t(key);
  // Return only the encoded entry. Never keep a completed AudioBuffer
  // alive in the loop that starts the following stem.
  async function encode(p,index,report,signal,write){
    const job=p.jobs[index];
    const update=(label,value)=>report((index+value)/p.jobs.length,
      text(label)+' · '+(index+1)+' / '+p.jobs.length+'　'+job.name);
    AudioFile.cancelled(signal);
    update('渲染',0);
    await AudioFile.pause();
    const {buffer,silent}=await render(p,job,f=>update('渲染',.84*f),signal);
    const data=await AudioFile.wav(buffer,{start:p.crop,bits:p.bits,mono:p.mono,normalize:p.normalize,compact:p.compact},
      f=>update('编码',.84+.16*f),signal,write);
    return {...data,silent,name:p.files[index].name};
  }
  async function run(p,report=()=>{},signal){
    if(!p.download)throw Error(p.zipOverflow?tooLarge:p.batches.length?'请分包下载':needFile);
    const files=[];
    let skipped=0;
    for(let i=0;i<p.jobs.length;i++){
      const item=await encode(p,i,report,signal);
      skipped+=item.silent;
      files.push(item);
    }
    AudioFile.cancelled(signal);
    return {name:p.name,blob:p.mode==='stems'?AudioFile.zip(files):files[0].blob,skipped,files};
  }
  async function save(p,handle,report=()=>{},signal){
    if(p.zipOverflow)throw Error(tooLarge);
    const update=(fraction,stage)=>report(fraction*.99,stage);
    let skipped=0;
    const result=await AudioFile.save(handle,async stream=>{
      async function entry(index,write){
        const item=await encode(p,index,update,signal,write);
        skipped+=item.silent;
        return item;
      }
      const size=p.mode==='stems'?await AudioFile.writeZip(stream,p.files,entry,signal):
        (await entry(0,chunk=>stream.write(chunk))).size;
      if(size!==p.estimate)throw Error('音频长度与预估不符');
      AudioFile.cancelled(signal);
      report(.995,text('正在完成保存'));
      return {name:handle.name||p.name,size,skipped};
    },signal);
    report(1,text('已保存'));
    return result;
  }
  function open(){
    if(s.recording)s.stop(false);
    const option=(k,label,enabled=true)=>'<option value="'+k+'" '+(!enabled?'disabled':'')+'>'+label+'</option>';
    modal('导出音频','<form id="bounceForm">'+
      '<label>时间范围<select name="scope">'+option('all','整曲')+option('range','A–B 区间',!!s.p.range)+option('selection','仅选中音符',s.selected.size)+'</select></label>'+
      '<label>输出<select name="mode">'+option('mix','混音 · WAV')+option('current','当前轨 · WAV')+option('stems','分轨 · ZIP')+'</select></label>'+
      '<label>采样率<select name="rate">'+option(44100,'44.1 kHz')+option(48000,'48 kHz')+option(96000,'96 kHz')+'</select></label>'+
      '<label>位深<select name="bits">'+option(24,'24 位 PCM')+option(16,'16 位 PCM')+option(32,'32 位浮点')+'</select></label>'+
      '<label>声道<select name="channels">'+option(2,'立体声')+option(1,'单声道')+'</select></label>'+
      '<label>预留尾音（秒）<input name="tail" type="number" min="0" max="20" step=".1" value="2" required></label>'+
      '<label id="bounceDelivery" hidden>保存方式<select name="delivery"></select></label>'+
      '<label id="bounceGroup" hidden>分包<select name="batch"></select></label>'+
      '<div class="row"><label><input type="checkbox" name="fx" checked>保留效果发送</label>'+
      '<label><input type="checkbox" name="normalize">峰值归一化</label></div>'+
      '<p id="bounceHint"></p><p id="bounceMethod" hidden></p><output id="bounceInfo" aria-live="polite"></output><progress id="bounceProgress" aria-label="音频导出进度" max="1" hidden></progress>'+
      '<a id="bounceRetry" hidden></a>'+
      '<div class="buttons"><button id="bounceCancel" type="button">取消</button><button id="bounceStart" class="primary">导出 WAV</button></div></form>');
    dialog.classList.add('bounceEditor');
    const form=$('bounceForm'),info=$('bounceInfo'),progress=$('bounceProgress'),hint=$('bounceHint'),go=$('bounceStart'),cancel=$('bounceCancel');
    const method=$('bounceMethod'),retry=$('bounceRetry'),delivery=form.elements.delivery,batch=form.elements.batch;
    const fields=[...form.querySelectorAll('input,select')],done=new Set();
    const native=typeof window.showSaveFilePicker==='function'&&window.isSecureContext!==false;
    let controller,chosen='',index=0,previous='';
    // The editable score can arrive before its samples. Do not let a fast
    // export lock the GM substitute into a WAV while the right bank loads.
    const pending=[];
    if(typeof stockLoading!=='undefined' && stockLoading)pending.push(stockReady);
    if(typeof Ensemble!=='undefined' && Ensemble.loading && Ensemble.needs(s.p))pending.push(Ensemble.load());
    const options=()=>{
      const v=Object.fromEntries(new FormData(form));
      return {...v,bits:+v.bits,rate:+v.rate,tail:+v.tail,fx:!!v.fx,normalize:!!v.normalize,mono:+v.channels===1};
    };
    function show(el,visible){
      if(el.hidden===!visible)return;
      el.hidden=!visible;
      if(visible)Motion.reveal?.(el);
    }
    function clearLink(){
      if(previous)URL.revokeObjectURL(previous);
      previous='';retry.removeAttribute('href');retry.hidden=true;
    }
    function refresh(){
      if(controller)return;
      const opts=options(),stems=opts.mode==='stems';
      hint.textContent='遵循音轨显隐、独奏与静音。'+(stems?'每轨独立渲染，等长对齐。'+(opts.normalize?'各轨分别归一化，会改变相对音量。':''):'在本机离线渲染。');
      if(pending.length){
        go.disabled=true;
        info.textContent=text('音色载入完成后即可导出音频。');
        return;
      }
      try{
        const p=plan(s,opts),routes=[];
        if(p.download)routes.push(['download','浏览器下载']);
        if(native&&!p.zipOverflow)routes.push(['file','选择保存位置']);
        if(p.batches.length)routes.push(['parts','分包下载']);
        if(!routes.length)throw Error(p.zipOverflow?'单包过大，请缩短范围或降低采样率':'当前浏览器内存预算不足，请缩短范围或降低采样率');
        delivery.innerHTML=routes.map(r=>option(...r)).join('');
        if(routes.some(([k])=>k===chosen))delivery.value=chosen;
        const direct=delivery.value==='file',parts=delivery.value==='parts';
        show($('bounceDelivery'),routes.length>1);
        show($('bounceGroup'),parts);
        if(parts){
          if(index>=p.batches.length)index=0;
          batch.innerHTML=p.batches.map(({start,end},i)=>option(i,(done.has(i)?'✓ ':'')+(i+1)+' / '+p.batches.length+' · '+(end-start)+' WAV')).join('');
          batch.value=String(index);
        }
        const file=parts?part(p,index):p;
        go.textContent=direct?(stems?'另存 ZIP…':'另存 WAV…'):parts?'下载分包':stems?'导出 ZIP':'导出 WAV';
        if(p.missing.length)hint.textContent+=' '+p.missing.length+' 轨缺少原库，将用内置同编号预设。';
        if(!p.bus.volume)hint.textContent+=' 主音量为零。';
        method.textContent=direct?'直接写入所选文件，完成后保存。':
          parts?(p.zipOverflow?tooLarge:'每包可独立解压。请逐包下载，勾号表示已生成。'):'';
        show(method,!!method.textContent);
        info.textContent=secondsLabel(p.seconds)+'　·　'+file.jobs.length+' 个 WAV　·　约 '+sizeLabel(file.estimate);
        info.classList.remove('warn');go.disabled=false;
        cancel.textContent=done.size?'完成':'取消';
      }catch(err){
        show($('bounceDelivery'),false);show($('bounceGroup'),false);show(method,false);
        info.textContent=err.message;info.classList.add('warn');go.disabled=true;
      }
    }
    form.oninput=e=>{
      if(controller)return;
      if(e?.target===delivery)chosen=delivery.value;
      else if(e?.target===batch)index=+batch.value;
      else{done.clear();index=0;clearLink();}
      refresh();
    };
    function lock(on){
      for(const f of fields)f.disabled=on;
      go.disabled=on;progress.hidden=!on;cancel.disabled=false;
      info.setAttribute('aria-live',on?'off':'polite');
      cancel.textContent=on?'取消导出':done.size?'完成':'取消';
    }
    cancel.onclick=()=>{if(controller)controller.abort();else dialog.close();};
    disposeModal(form,()=>{controller?.abort();clearLink();});
    form.onsubmit=async e=>{
      e.preventDefault();if(controller||go.disabled)return;
      const direct=delivery.value==='file',parts=delivery.value==='parts';
      let notice='',warn=false;
      try{
        const p=plan(s,options()),selected=parts?part(p,index):p;
        if(direct&&p.zipOverflow)throw Error(tooLarge);
        controller=new AbortController();
        const {signal}=controller;
        clearLink();lock(true);progress.value=0;
        const status=document.createElement('span');
        status.setAttribute('translate','no');
        info.classList.remove('warn');info.replaceChildren(status);
        const update=(value,label)=>{
          progress.value=value;status.textContent=Math.floor(value*100)+'% · '+label;
          if(direct&&value>=.995)cancel.disabled=true;
        };
        let result;
        if(direct){
          // Only an explicit Save As click may open a picker. Never keep a
          // handle after cancellation, an error or a permission change.
          const zip=p.mode==='stems';
          status.textContent=text('选择保存位置');
          const handle=await window.showSaveFilePicker({suggestedName:p.name,types:[zip?
            {description:'ZIP',accept:{'application/zip':['.zip']}}:
            {description:'WAV',accept:{'audio/wav':['.wav']}}]});
          result=await save(p,handle,update,signal);
        }else result=await run(selected,update,signal);
        if(!form.isConnected||!dialog.open||signal.aborted)return;
        const skipped=result.skipped?' · '+result.skipped+' 个音符未匹配采样':'';
        if(direct){
          dialog.close();toast('已保存 '+result.name+' · '+sizeLabel(result.size)+skipped);
        }else{
          const url=URL.createObjectURL(result.blob);
          if(parts){
            // One request per click. Give a real link when automatic
            // downloads are blocked, and release it before the next batch.
            previous=url;retry.href=url;retry.download=result.name;
            retry.textContent='再次保存第 '+(index+1)+' 包';show(retry,true);
            retry.click();done.add(index);
            const next=p.batches.findIndex((_,i)=>!done.has(i));
            if(next>=0)index=next;
            notice=(next<0?'所有分包已生成':'已生成 '+done.size+' / '+p.batches.length+' 包')+skipped;
          }else{
            const a=document.createElement('a');
            a.href=url;a.download=result.name;
            setTimeout(()=>URL.revokeObjectURL(url),60000);
            dialog.close();a.click();
            toast('已生成 '+result.name+' · '+sizeLabel(result.blob.size)+skipped,a);
          }
        }
      }catch(error){
        const aborted=controller?.signal.aborted||error.name==='AbortError';
        const permission=['NotAllowedError','SecurityError','NoModificationAllowedError'].includes(error.name);
        const space=error.name==='QuotaExceededError';
        notice=aborted?'已取消导出':permission?'无法写入。请重新选择有写入权限的位置。':
          space?'存储空间不足，请清理空间或选择其他位置。':
          direct&&error.name!=='Error'?'写入失败，请重新选择位置或改用下载。':error.message;
        warn=!aborted;
      }finally{
        controller=null;
        if(form.isConnected&&dialog.open){
          lock(false);refresh();
          if(notice){info.textContent=notice;info.classList.toggle('warn',warn);}
        }
      }
    };
    refresh();
    if(pending.length)Promise.allSettled(pending).then(()=>{
      pending.length=0;
      if(form.isConnected && dialog.open && $('bounceForm')===form)refresh();
    });
  }
  return {plan,layout,part,render,run,save,open,clean};
})();
