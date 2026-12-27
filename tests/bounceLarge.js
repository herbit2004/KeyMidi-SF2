'use strict';
// Disposable workflow iframe. Every picker, file write and browser download
// stays in memory. A long timeline is inspected only by the planner.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const frame=async()=>{await Motion.settled();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));};
  const until=async test=>{
    for(let i=0;i<700;i++){if(test())return;await pause(20);}
    throw Error('Timed out · '+$('bounceInfo')?.textContent);
  };
  const en=I18n.lang==='en',tr=(zh,english)=>en?english:zh;
  const node=()=> $('bounceForm');
  const choose=async(key,value)=>{
    const control=node().elements.namedItem(key);
    control.value=String(value);
    assert(control.value===String(value),'Missing '+key+'='+value);
    control.dispatchEvent(new Event('input',{bubbles:true}));await frame();
  };
  const checkView=()=>{
    const f=node();
    assert(f.scrollWidth<=f.clientWidth+2,'Overflow '+f.scrollWidth+'/'+f.clientWidth);
    if(en)assert(!/[\u3400-\u9fff]/u.test(f.innerText),'Untranslated '+f.innerText);
  };
  const oldPicker=Object.getOwnPropertyDescriptor(window,'showSaveFilePicker');
  const oldClick=HTMLAnchorElement.prototype.click,realSize=AudioFile.zipSize;
  const install=picker=>Object.defineProperty(window,'showSaveFilePicker',{configurable:true,value:picker});
  const downloads=[];
  let picked=0,outcome;
  function memory(){
    const data=new Uint8Array(3*1024*1024);
    let length=0,cursor=0;
    const stats={closed:0,aborted:0,seeks:0,writes:0};
    const stream={
      async write(block){
        assert(cursor+block.length<=data.length&&block.length<=65536*8,'Oversized test write');
        if(outcome==='quota')throw new DOMException('Full','QuotaExceededError');
        data.set(block,cursor);cursor+=block.length;length=Math.max(length,cursor);stats.writes++;
        if(outcome==='stop'&&stats.writes===1)$('bounceCancel').click();
      },
      async seek(pos){assert(pos>=0&&pos<=length,'Bad seek');cursor=pos;stats.seeks++;},
      async close(){stats.closed++;},
      async abort(){stats.aborted++;}
    };
    return {name:'test.zip',createWritable:async()=>stream,stats,bytes:()=>data.slice(0,length)};
  }
  const p=Project.create();
  p.title='Stem review';p.bpm=120;p.tempos=[{beat:1,bpm:60}];p.range={start:.75,end:2.5};
  const note=(startTime,endTime,midiNote=60)=>({startTime,endTime,midiNote,velocity:86});
  p.tracks=[
    Project.track('0:16',0,{name:'Held',notes:[note(0,.5)],events:[
      {type:'cc',beat:.25,number:64,value:127},{type:'cc',beat:2.25,number:64,value:0}]}),
    Project.track('0:0',1,{name:'No export',mute:true,notes:[note(0,3)]}),
    Project.track('0:4',2,{name:'Late',notes:[note(1.1,2.4,62)]})];
  loadProject(p);s.loop=false;await frame();
  const before=s.snapshot().data;
  try{
    HTMLAnchorElement.prototype.click=function(){downloads.push({name:this.download,url:this.href});};
    let dest;
    const fake=async opts=>{
      picked++;
      assert(opts.suggestedName.endsWith('.zip'),'Suggested extension');
      if(outcome==='denied')throw new DOMException('Denied','NotAllowedError');
      if(outcome==='cancel')throw new DOMException('Cancel','AbortError');
      dest=memory();return dest;
    };
    install(fake);
    const options={mode:'stems',scope:'range',bits:24,rate:44100,tail:.1,fx:false,normalize:true};
    const plan=Bounce.plan(s,options);
    assert(plan.jobs.length===2&&plan.crop===16538&&plan.frames===92610,'Tempo and crop');
    const plain=await Bounce.run(plan),target=memory(),wav=AudioFile.wav,mirrors=[];
    // Compare both writers on the exact same browser-rendered AudioBuffers,
    // independent of any differences between OfflineAudioContext instances.
    let direct;
    try{
      AudioFile.wav=async (buffer,opts,progress,signal,write)=>{
        const encoded=await wav(buffer,opts,progress,signal,write);
        assert(typeof write==='function','No streamed PCM writer');
        const file=await wav(buffer,{...opts,compact:true});
        mirrors.push({...file,name:plan.files[mirrors.length].name});
        return encoded;
      };
      direct=await Bounce.save(plan,target);
    }finally{AudioFile.wav=wav;}
    const mirror=new Uint8Array(await AudioFile.zip(mirrors).arrayBuffer());
    const bytes=new Uint8Array(await plain.blob.arrayBuffer()),raw=target.bytes();
    const compare=(a,b)=>{
      const n=Math.min(a.length,b.length);
      let i=0;while(i<n&&a[i]===b[i])i++;
      return i===n&&a.length===b.length?'':'offset '+i+' ('+a[i]+' / '+b[i]+') lengths '+a.length+' / '+b.length;
    };
    const strict=compare(mirror,raw);
    assert(!strict,'Same-buffer ZIP differs · '+strict);
    const diff=compare(bytes,raw);
    assert(bytes.length===plan.estimate&&raw.length===plan.estimate&&direct.size===raw.length,'ZIP size '+diff);
    if(diff)report('Separate render ZIP '+diff+' · '+I18n.lang+' · fx '+plan.fx+' · '+plan.font.id);
    let at=0;
    const sample=(a,i)=>((a[i]|(a[i+1]<<8)|(a[i+2]<<16))<<8)>>8;
    for(const f of plan.files){
      const first=at+30+new TextEncoder().encode(f.name).length,last=first+f.size;
      const pcm=first+44,source=bytes.subarray(first,last),dest=raw.subarray(first,last);
      const a=AudioFile.checksum(source),b=AudioFile.checksum(dest);
      assert(new DataView(bytes.buffer).getUint32(at+14,true)===a&&new DataView(raw.buffer).getUint32(at+14,true)===b,'CRC '+f.name);
      const header=compare(bytes.subarray(at+18,pcm),raw.subarray(at+18,pcm))||compare(bytes.subarray(at,at+14),raw.subarray(at,at+14));
      assert(!header,'ZIP or WAV header · '+header);
      let delta=0,changes=0,idx,peakA=0,peakB=0,squares=0;
      for(let i=pcm;i<last;i+=3){
        const x=sample(bytes,i),y=sample(raw,i),d=Math.abs(x-y);
        peakA=Math.max(peakA,Math.abs(x));peakB=Math.max(peakB,Math.abs(y));
        if(d){changes++;idx??=i;delta=Math.max(delta,d);squares+=d*d;}
      }
      const rms=Math.sqrt(squares/((last-pcm)/3))/8388608;
      if(changes)report(f.name+' · WAV '+compare(source,dest)+' · CRC '+a+' / '+b+
        ' · #'+changes+' samples · first frame '+Math.floor((idx-pcm)/6)+' · max Δ '+delta+' / 8388608 · RMS Δ '+rms.toExponential(2));
      assert(Math.abs(peakA/8388608-.98)<2e-7&&Math.abs(peakB/8388608-.98)<2e-7,'Normalized peak '+f.name+' '+peakA+' / '+peakB);
      assert(delta/8388608<1e-5&&rms<1e-6,'Separate renders differ · '+f.name+' · '+diff);
      at=last;
    }
    assert(target.stats.seeks===4&&target.stats.closed===1&&!target.stats.aborted,'Close order');
    const context=new OfflineAudioContext(2,1,44100);
    const held=await context.decodeAudioData(await plain.files[0].blob.arrayBuffer());
    const early=held.getChannelData(0).subarray(0,10000);
    let rms=0;for(const n of early)rms+=n*n;
    assert(Math.sqrt(rms/early.length)>.0001&&held.length===plan.output,'Pedal crossing A');
    assert(plain.files[1].name.startsWith('03 '),'Muted track leaked');
    report('PASS · '+tr('同一渲染逐字节一致，独立两次渲染核对峰值、波形、变速与跨 A 踏板','Byte-identical ZIP from the same render, separate waveform, peak, tempo and pedal checks'));
    if(window.isSecureContext!==false){
      Bounce.open();await frame();
      await choose('mode','stems');await choose('delivery','file');
      assert(!picked,'Picker opened before explicit Save As');
      checkView();
      for(const value of ['denied','cancel','stop','quota','success']){
        outcome=value;
        const expected=picked+1;
        node().requestSubmit();
        await until(()=>picked===expected&&(!dialog.open||!$('bounceStart').disabled));await frame();
        if(value==='success'){
          assert(!dialog.open&&dest.stats.closed===1&&!dest.stats.aborted,'Retry did not finish');
        }else{
          assert(dialog.open&&!$('bounceStart').disabled,'Cannot retry '+value);checkView();
          if(value==='stop'||value==='quota')assert(dest.stats.aborted===1&&!dest.stats.closed,'Abort '+value);
          if(value==='denied')assert($('bounceInfo').textContent.includes(tr('写入权限','write access')),'Permission message');
        }
      }
      assert(!downloads.length,'Direct save triggered a download');
      report('PASS · '+tr('显式选择位置、拒绝权限、取消、空间不足、重试','Explicit picker, permission denial, cancellation, full disk and retry'));
    }
    install(undefined);
    // Raise only the planner's estimated ZIP size. Keep the actual
    // timeline, encoded PCM, ZIP and browser downloads under 3 MiB.
    AudioFile.zipSize=files=>realSize(files)+files.length*280*1024*1024;
    Bounce.open();await frame();
    await choose('mode','stems');
    const select=node().elements.namedItem('batch');
    assert(!$('bounceGroup').hidden&&select.options.length===2,'Fallback batches');
    const iframe=parent.document.getElementById('subject');
    for(const width of [320,390,1280]){iframe.style.width=width+'px';await frame();checkView();}
    for(let i=0;i<2;i++){
      node().requestSubmit();
      await until(()=>downloads.length===i+1&&!$('bounceStart').disabled);await frame();checkView();
      const file=downloads[i];
      assert(dialog.open&&file.url===$('bounceRetry').href&&file.name.includes('0'+(i+1)+'-02.zip'),'Batch link');
      const data=new Uint8Array(await(await fetch(file.url)).arrayBuffer());
      const view=new DataView(data.buffer),size=view.getUint32(18,true),nameBytes=view.getUint16(26,true);
      const name=new TextDecoder().decode(data.slice(30,30+nameBytes));
      assert(name.startsWith(i?'03 ':'01 '),'Batch source number');
      assert(AudioFile.checksum(data.subarray(30+nameBytes,30+nameBytes+size))===view.getUint32(14,true),'CRC');
      assert(select.options[i].textContent.includes('✓'),'Batch completion');
    }
    $('bounceCancel').click();await frame();
    assert(!dialog.open&&downloads.length===2&&s.snapshot().data===before,'Project mutation or extra file');
    report('PASS · '+tr('模拟分包预算，真实单包下载、CRC、原轨号、窄屏和工程不变','Simulated batch budget, real ZIPs, CRC, numbering, narrow widths and unchanged project'));
  }finally{
    if(dialog.open)dialog.close();
    AudioFile.zipSize=realSize;HTMLAnchorElement.prototype.click=oldClick;
    if(oldPicker)Object.defineProperty(window,'showSaveFilePicker',oldPicker);
    else delete window.showSaveFilePicker;
  }
};
