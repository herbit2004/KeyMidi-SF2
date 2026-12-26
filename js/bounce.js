'use strict';

const Bounce=(()=>{
  const clean=name=>String(name).replace(/[\\/:*?"<>|\x00-\x1F]/g,'_').replace(/^[. ]+|[. ]+$/g,'').slice(0,65)||'KeyMidi';
  const secondsLabel=n=>{
    const ticks=Math.round(n*100);
    return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0');
  };
  const sizeLabel=n=>n<1048576?(n/1024).toFixed(1)+' KiB':(n/1048576).toFixed(1)+' MiB';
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
    const rows=[],tracks=[],missing=[];
    for(const t of all){
      if(!session.audible(t))continue;
      const audible=t.notes.filter(n=>!n.muted && n.velocity>0 && n.startTime<end && (scope!=='selection'||session.selected.has(n)));
      if(!audible.some(n=>n.endTime>start))continue;
      tracks.push(t);
      if(t.fontId && !session.audio.banks.has(t.fontId))missing.push(t);
      for(const n of audible)rows.push({t,n});
    }
    if(!tracks.length)throw Error('此范围没有可听音符，请检查静音、独奏和选区');
    if(!session.audio.font)throw Error('请先载入音色库');
    // Render through the start boundary instead of retriggering held notes
    // at A. This keeps the sample phase, envelopes and pedal state intact.
    const offset=scope==='selection'?clock.seconds(start):0;
    const crop=Math.round((clock.seconds(start)-offset)*rate);
    const frames=Math.ceil((clock.seconds(end)-offset+tail)*rate-1e-7);
    const output=frames-crop;
    if(output<1)throw Error('导出区间过短');
    const files=mode==='stems'?tracks.length:1;
    const bytes=output*(mono?1:2)*(bits/8);
    const estimate=(bytes+(bits===32?56:44)+(bytes&1))*files;
    if(frames*8+bytes+estimate>512*1024*1024)throw Error('预计内存超过 512 MiB。可缩短工程，选择部分音符，或改用较低采样率和位深');
    rows.sort((a,b)=>a.n.startTime-b.n.startTime);
    const stems=mode==='stems'?tracks:[null];
    const jobs=stems.map(t=>{
      const index=t?p.tracks.indexOf(t):0;
      return {name:t?String(index+1).padStart(2,'0')+' '+clean(trackName(t)):clean(p.title),
        rows:t?rows.filter(r=>r.t===t):rows};
    });
    return {clock,crop,frames,start,end,rate,bits,mono,normalize,fx,jobs,missing,offset,estimate,
      folders:p.folders?.map(g=>({...g}))||[],tracks,
      output,mode,seconds:output/rate,title:clean(p.title),session,automation:session.automation,
      bus:{...session.audio.fx},banks:new Map(session.audio.banks),font:session.audio.font,builtin:session.audio.builtin};
  }
  async function render(p,job,report,signal){
    AudioFile.cancelled(signal);
    const context=new OfflineAudioContext(2,p.frames,p.rate);
    const engine=new Sampler(()=>context);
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
        const at=seconds(n.startTime)-p.offset;
        if(at>=until)break;
        cursor++;
        const lane=p.automation.lanes.get(t);
        const release=Math.min(p.end,lane?.soundingEnd(n)??n.endTime),len=seconds(release)-p.offset-at;
        if(len<=0)continue;
        const expr=lane?.expression(n.startTime,release,seconds,n);
        const program=p.session.resolve(t,expr?.initial,Project.pitch(t,n.midiNote));
        const file=engine.bankFor(program,t),preset=file?.index.get(program);
        const matches=preset && file.match(preset,Project.pitch(t,n.midiNote),n.velocity);
        if(!matches?.length){if(n.endTime>p.start)silent++;continue;}
        engine.play(t,n.midiNote,n.velocity,at,len,true,matches,expr,program);
        if(n.endTime>p.start)queued++;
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
        const checkpoint=context.suspend(boundary/p.rate);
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
      return {buffer,silent};
    }finally{
      if(rendered && !complete && context.state==='suspended'){
        engine.limiter.disconnect();
        context.resume().catch(()=>{});
      }
    }
  }
  async function run(p,report=()=>{},signal){
    const files=[];
    let skipped=0;
    for(const [index,job] of p.jobs.entries()){
      // Only the progress verb is UI text. Show the same unmodified name that
      // will be written to the WAV file or its ZIP entry in either language.
      const update=(label,value)=>{
        const stage=typeof I18n==='undefined'?label:I18n.t(label);
        report((index+value)/p.jobs.length,stage+' · '+(index+1)+' / '+p.jobs.length+'　'+job.name);
      };
      update('渲染',0);
      await AudioFile.pause();
      const {buffer,silent}=await render(p,job,f=>update('渲染',.84*f),signal);
      skipped+=silent;
      const data=await AudioFile.wav(buffer,{start:p.crop,bits:p.bits,mono:p.mono,normalize:p.normalize},f=>update('编码',.84+.16*f),signal);
      files.push({...data,name:job.name+'.wav'});
    }
    AudioFile.cancelled(signal);
    const stems=p.mode==='stems';
    const name=p.title+(stems?' · 分轨.zip':'.wav');
    return {name,blob:stems?AudioFile.zip(files):files[0].blob,skipped,files};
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
      '<div class="row"><label><input type="checkbox" name="fx" checked>保留效果发送</label>'+
      '<label><input type="checkbox" name="normalize">峰值归一化</label></div>'+
      '<p id="bounceHint"></p><output id="bounceInfo"></output><progress id="bounceProgress" aria-label="音频导出进度" max="1" hidden></progress>'+
      '<div class="buttons"><button id="bounceCancel" type="button">取消</button><button id="bounceStart" class="primary">导出 WAV</button></div></form>');
    dialog.classList.add('bounceEditor');
    const form=$('bounceForm'),info=$('bounceInfo'),progress=$('bounceProgress'),hint=$('bounceHint'),go=$('bounceStart'),cancel=$('bounceCancel');
    let controller;
    const options=()=>{
      const v=Object.fromEntries(new FormData(form));
      return {...v,bits:+v.bits,rate:+v.rate,tail:+v.tail,fx:!!v.fx,normalize:!!v.normalize,mono:+v.channels===1};
    };
    const showError=err=>{info.textContent=err.message;info.classList.add('warn');go.disabled=true;};
    function refresh(){
      if(controller)return;
      const opts=options(),stems=opts.mode==='stems';
      go.textContent=stems?'导出 ZIP':'导出 WAV';
      hint.textContent='遵循音轨显隐、独奏与静音。'+(stems?'每轨独立渲染，等长对齐。'+(opts.normalize?'各轨分别归一化，会改变相对音量。':''):'在本机离线渲染。');
      try{
        const p=plan(s,opts);
        if(p.missing.length)hint.textContent+=' '+p.missing.length+' 轨缺少原库，将用内置同编号预设。';
        if(!p.bus.volume)hint.textContent+=' 主音量为零。';
        info.textContent=secondsLabel(p.seconds)+'　·　'+p.jobs.length+' 个 WAV　·　约 '+sizeLabel(p.estimate);
        info.classList.remove('warn');go.disabled=false;
      }catch(err){showError(err);}
    }
    form.oninput=refresh;
    const fields=[...form.querySelectorAll('input,select')];
    function lock(on){
      for(const f of fields)f.disabled=on;
      go.disabled=on;progress.hidden=!on;cancel.textContent=on?'取消导出':'取消';
    }
    cancel.onclick=()=>{if(controller)controller.abort();else dialog.close();};
    disposeModal(form,()=>controller?.abort());
    form.onsubmit=async e=>{
      e.preventDefault();if(controller)return;
      try{
        const p=plan(s,options());
        controller=new AbortController();
        const {signal}=controller;
        lock(true);
        const status=document.createElement('span');
        status.setAttribute('translate','no');
        info.replaceChildren(status);
        const result=await run(p,(value,label)=>{
          progress.value=value;status.textContent=Math.floor(value*100)+'% · '+label;
        },signal);
        if(!form.isConnected || !dialog.open || signal.aborted)return;
        const a=document.createElement('a');
        a.href=URL.createObjectURL(result.blob);a.download=result.name;
        setTimeout(()=>URL.revokeObjectURL(a.href),60000);
        dialog.close();
        // Offer a direct, user-activated link as well. Long renders can
        // outlast a browser's automatic-download permission window.
        a.click();
        toast('已生成 '+result.name+' · '+sizeLabel(result.blob.size)+(result.skipped?' · '+result.skipped+' 个音符未匹配采样':''),a);
      }catch(error){
        if(error.name!=='AbortError')showError(error);
        else info.textContent='已取消导出';
      }finally{
        controller=null;lock(false);
      }
    };
    refresh();
  }
  return {plan,render,run,open,clean};
})();
