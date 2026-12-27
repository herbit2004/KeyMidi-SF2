'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const sig=(view,offset,count=4)=>String.fromCharCode(...new Uint8Array(view.buffer,offset,count));
  const rms=(a,i=0,j=a.length)=>{
    let e=0;for(;i<j;i++)e+=a[i]*a[i];
    return Math.sqrt(e/(j||1));
  };
  const storage=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  const ogg=new Uint8Array(await (await fetch('tests/fixture-tone.ogg')).arrayBuffer());
  await importFile(new File([layerFixture({ogg})],'fixture.sf3'));
  assert(audio.font.major===3 && audio.font.encodedCount===1 && audio.font.decodedBytes>0 && !audio.font.encoded,'SF3 工作线程解析与解码');
  assert($('bankLoad').hidden && $('fontChoice').value===audio.font.id,'进度和选择器');
  const id=audio.font.id;
  $('close').click();await wait(30);
  const invalid=layerFixture({ogg:new Uint8Array(71)});
  await importFile(new File([invalid],'invalid.sf3'));
  assert(audio.font.id===id && $('bankLoad').hidden,'坏 SF3 保留上一个音色库');
  report('SF3 导入 · 后台读取和本地解码 · 无效数据恢复');
  const p=Project.create();p.title='阳光 / 导出';p.ppq=960;p.bpm=120;p.tempos=[{beat:4,bpm:60}];
  const note=(startTime,endTime,midiNote=60,velocity=64)=>({startTime,endTime,midiNote,velocity});
  const a=Project.track('0:4',0,{name:'浅层',fontId:id,notes:[note(0,7)]});
  const b=Project.track('0:4',1,{name:'强层',fontId:id,notes:[note(2,6,60,87)]});
  const mute=Project.track('0:0',2,{mute:true,notes:[note(0,6)]});
  a.events=[{type:'cc',beat:1,number:10,value:0},{type:'cc',beat:5,number:10,value:127}];
  p.tracks=[a,b,mute];p.range={start:2,end:6};loadProject(p);s.loop=false;
  s.selected=new Set(b.notes);
  const snapshot=s.snapshot().data;
  const ctx=new OfflineAudioContext(2,1,44100);
  const read=async blob=>new DataView(await blob.arrayBuffer());
  async function make(options){
    const plan=Bounce.plan(s,options),reports=[];
    const out=await Bounce.run(plan,(f,label)=>reports.push([f,label]));
    assert(reports.at(-1)[0]===1 && reports.every(([p],i)=>p>=0 && p<=1 && (!i || p>=reports[i-1][0])),'导出进度单调');
    assert(!out.skipped && out.files.length===plan.jobs.length,'分轨数量与分区');
    return {...out,plan};
  }
  const mix=await make({bits:24,rate:44100,tail:.25,fx:false});
  const wave=await read(mix.blob);
  assert(sig(wave,0)==='RIFF' && sig(wave,8)==='WAVE' && wave.getUint32(4,true)+8===mix.blob.size,'WAV RIFF');
  assert(wave.getUint16(34,true)===24 && wave.getUint32(24,true)===44100 && wave.getUint16(22,true)===2,'位深采样率声道');
  const decoded=await ctx.decodeAudioData(wave.buffer);
  assert(Math.abs(decoded.duration-5.25)<.00005,'跨变速时长 '+decoded.duration);
  const rangeOut=await make({scope:'range',bits:24,rate:44100,tail:.25,fx:false});
  const rangeAudio=await ctx.decodeAudioData(await rangeOut.blob.arrayBuffer());
  assert(Math.abs(rangeAudio.duration-3.25)<.00005,'区间时长');
  let delta=0;
  for(let ch=0;ch<2;ch++){
    const full=decoded.getChannelData(ch),slice=rangeAudio.getChannelData(ch);
    for(let j=0;j<44100*2.8;j++)delta=Math.max(delta,Math.abs(full[44100+j]-slice[j]));
  }
  assert(delta<1e-5 && rms(rangeAudio.getChannelData(0))>.0001,'预渲染保留跨 A 点延音和相位 '+delta);
  report('24 位立体声 · 整曲 '+decoded.duration+' s · A–B '+rangeAudio.duration+' s · 与全曲对应位置最大差 '+delta.toExponential(2));
  const stems=await make({mode:'stems',bits:16,rate:48000,mono:true,tail:0,fx:true});
  assert(stems.files.length===2 && stems.files[0].blob.size===stems.files[1].blob.size,'分轨等长、静音轨跳过');
  const archive=await read(stems.blob);
  let pos=0;
  for(const file of stems.files){
    assert(archive.getUint32(pos,true)===0x04034b50 && archive.getUint32(pos+18,true)===file.blob.size,'ZIP 本地头');
    const length=archive.getUint16(pos+26,true);
    assert(new TextDecoder().decode(new Uint8Array(archive.buffer,pos+30,length))===file.name,'中文轨道名');
    const data=new Uint8Array(archive.buffer,pos+30+length,file.blob.size);
    assert(archive.getUint32(pos+14,true)===AudioFile.checksum(data),'ZIP CRC 校验');
    pos+=30+length+file.blob.size;
  }
  assert(archive.getUint32(pos,true)===0x02014b50 && archive.getUint32(archive.byteLength-6,true)===pos,'ZIP 中央目录');
  const stem2=await read(stems.files[1].blob);
  assert(stem2.getUint16(22,true)===1 && stem2.getUint32(24,true)===48000,'单声道 48k');
  const stemAudio=await ctx.decodeAudioData(stem2.buffer),data=stemAudio.getChannelData(0);
  assert(rms(data,0,42500)<1e-7 && rms(data,48000,80000)>.001,'分轨起点留白');
  const selected=await make({scope:'selection',rate:96000,bits:32,normalize:true,tail:0});
  const chosen=await read(selected.blob);
  assert(chosen.getUint16(20,true)===3 && chosen.getUint32(44,true)===288000 && sig(chosen,48)==='data','32 位浮点、选区起点和帧数');
  let peak=0;for(let k=56;k<chosen.byteLength;k+=4)peak=Math.max(peak,Math.abs(chosen.getFloat32(k,true)));
  assert(Math.abs(peak-.98)<.0001,'归一化');
  report('16 位 48 kHz 单声道 ZIP · 2 轨对齐 · 中文名和 CRC · 32 位浮点 96 kHz 选区峰值 '+peak.toFixed(3));
  const cut=new AbortController();let aborted=false;
  try{await Bounce.run(mix.plan,()=>cut.abort(),cut.signal);}catch(e){aborted=e.name==='AbortError';}
  assert(aborted && snapshot===s.snapshot().data,'取消不能修改工程');
  const mid=new AbortController();
  let pending=false;
  try{
    await Bounce.run(mix.plan,f=>{if(f>0 && f<.8)mid.abort();},mid.signal);
  }catch(e){pending=e.name==='AbortError';}
  assert(pending && snapshot===s.snapshot().data,'中途取消不能改写音符');
  const current=await make({mode:'current',rate:44100,bits:16,tail:0,fx:false});
  const single=await ctx.decodeAudioData(await current.blob.arrayBuffer());
  assert(single.duration===5 && current.plan.jobs[0].rows.every(row=>row.t===a),'当前轨仍与工程时间轴对齐');
  // The real save menu hands off a Blob, intercepted before system download.
  const proto=HTMLAnchorElement.prototype,orig=proto.click;
  let url,filename;
  try{
    proto.click=function(){url=this.href;filename=this.download;};
    $('save').click();
    const entry=[...$('quick').querySelectorAll('button')].find(el=>el.textContent.includes(I18n.t('导出音频…')));
    assert(entry,'Missing audio export menu');entry.click();
    const form=$('bounceForm');
    form.elements.scope.value='range';form.elements.mode.value='stems';form.oninput();
    await Motion.settled();await wait(0);
    assert($('bounceInfo').textContent.includes(I18n.t('2 个 WAV')) && $('bounceStart').textContent.includes('ZIP'),'导出界面参数 '+$('bounceInfo').textContent);
    form.requestSubmit();
    for(let i=0;i<400 && !url;i++)await wait(20);
    assert(filename==='阳光 _ 导出 · 分轨.zip' && url && !dialog.open,'导出文件名 / 生成 '+$('bounceInfo')?.textContent);
    const retry=$('toast').querySelector('a');
    assert(retry?.href===url && retry.download===filename && !$('toast').hidden,'手动保存应复用导出结果');
    const response=await fetch(url);
    assert(response.headers.get('Content-Type')==='application/zip','ZIP 文件类型');
    URL.revokeObjectURL(url);
  }finally{proto.click=orig;}
  report('导出菜单生成 ZIP，取消保留工程，音频文件生成完成');
  // More than the real-time maximum voice count in sequence must not suppress
  // the beginning of an offline mix.
  const dense=Project.create();dense.bpm=120;
  dense.tracks[0].notes=Array.from({length:218},(_,i)=>note(i*.05,i*.05+.042,60,76));
  loadProject(dense);
  const long=await make({fx:false,rate:44100,bits:16,tail:.1});
  const buf=await ctx.decodeAudioData(await long.blob.arrayBuffer()),d=buf.getChannelData(0);
  assert(rms(d,500,8000)>.001 && rms(d,220000,239000)>.001,'离线排程不截断前后音符');
  report('218 个连续音符开头及末尾均有信号');
  dense.tracks[0].notes.push(note(2,100000));s.commit();
  let limit=false;
  try{Bounce.plan(s,{bits:32,rate:96000});}catch(error){limit=error.message.includes('512 MiB');}
  assert(limit,'内存预检应在创建音频缓冲前拦截超长工程');
  report('当前轨渲染、暂停中取消、重新生成与超长工程预检均通过');
};
