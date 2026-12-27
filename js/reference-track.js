'use strict';

I18n.add({
  '参考音轨…':'Reference audio…','参考音轨':'Reference audio','选择本地音频':'Choose local audio',
  '只在本机监听。工程 JSON 仅保存引用，不包含录音。':'Monitor locally. Project JSON saves a reference without the audio.',
  '请选择不超过 96 MB 的参考音频':'Choose an audio file up to 96 MB.',
  '参考音频最长 20 分钟':'Reference audio can be up to 20 minutes.',
  '音频解码后过大，请缩短录音':'The decoded audio is too large. Shorten the recording.',
  '文件与原参考音频不符':'File does not match the original.','参考音轨信息有误':'Invalid reference audio details.',
  '无法解码此音频，请尝试 WAV 或 MP3':'Cannot decode this file. Try WAV or MP3.',
  '读取参考音频…':'Reading audio…','读取失败，原工程未改动':'Could not load audio. Project unchanged.',
  '已连接参考音轨':'Reference audio connected.','重新连接音频':'Relink audio','替换音频':'Replace file',
  '移除引用':'Remove link','参考音量':'Reference volume','参考音轨静音':'Mute reference',
  '偏移量':'Offset','正值延后，负值提前。':'Positive delays the audio. Negative starts earlier.',
  '从光标开始':'Start at cursor','已移除参考音轨，可撤销':'Reference removed. Undo available.',
  '选择原音频以重新连接，或另选文件替换。':'Relink the original audio or choose a replacement.',
  '参考音频未连接':'Reference missing','音频波形':'Audio waveform','拖动定位，按住 Shift 拖选循环':'Drag to seek. Shift-drag for a loop.',
  '在波形上拖选循环':'Drag on waveform to loop','设置参考音轨':'Reference settings',
  '参考轨与卷帘同步播放，导出时不混入。':'Plays with the roll. Excluded from audio renders.',
  '收起波形':'Collapse waveform','展开参考波形':'Expand reference waveform',
  '仅支持本地音频文件':'Choose a local audio file.','参考轨已更换，可撤销':'Reference replaced. Undo available.',
  '参考音轨播放位置':'Reference playhead','无法读取音频':'Could not read audio.'
});

const ReferenceTrack=(()=>{
  const assets=new Map(),text=x=>I18n.t(x);
  function resolve(ref){
    const asset=ref&&assets.get(ref.id);
    return asset && asset.descriptor.size===ref.size && Math.abs(asset.descriptor.duration-ref.duration)<.21?asset:null;
  }
  const player=s.reference=new ReferencePlayer(s,resolve);
  let currentRequest=0,paint=0,drag=null,observer,collapsed=false,mode=false;
  const accept='.wav,.wave,.mp3,.m4a,.aac,.ogg,.flac,.webm,.opus,.aif,.aiff';
  actionIcons.set('参考音轨…','wave');
  const prepare=(file,expected)=>ReferenceAudio.prepare(file,expected,audio.start());
  const file=(p=s.p)=>resolve(p?.reference)?.file||null;
  function register(asset){
    const ref=ReferenceAudio.parse(asset.descriptor);
    if(!asset.buffer||!asset.file||!asset.peaks||asset.file.size!==ref.size)throw Error('参考音轨信息有误');
    assets.delete(ref.id);assets.set(ref.id,asset);
    let total=0;
    for(const [key,value] of [...assets].reverse()){
      const pcm=value.buffer.length*value.buffer.numberOfChannels*4;
      if(total+pcm>ReferenceAudio.maxPCM || assets.size>3 && key===assets.keys().next().value)assets.delete(key);
      else total+=pcm;
    }
    return asset;
  }
  async function attach(input,expected){
    const asset=register(await prepare(input,expected));
    if(asset.descriptor.id===s.p.reference?.id){
      if(s.running)s.replan(s.beat);
      sync();invalidate('track');
    }
    return asset;
  }
  async function importFile(input,expected=null,host=null){
    if(!input||s.recording)return;
    if(!ReferenceAudio.supported(input.name))return toast('仅支持本地音频文件');
    const project=s.p,prior=project.reference,ticket=++currentRequest;
    const current=()=>ticket===currentRequest && project===s.p && prior===s.p.reference && !s.recording &&
      (!host||host.isConnected&&dialog.open);
    if(host){
      $('refHelp').textContent=text('读取参考音频…');disable(host,true);
    }else toast('读取参考音频…');
    try{
      const asset=await prepare(input,expected);
      if(!current())return;
      register(asset);
      if(!expected){
        s.p.reference={...asset.descriptor,offset:prior?.offset??0,volume:prior?.volume??.6,muted:prior?.muted??false};
        s.commit();
      }else if(s.running)s.replan(s.beat);
      if(host)dialog.close();
      collapsed=false;sync();invalidate('track');
      toast(prior&&!expected?'参考轨已更换，可撤销':'已连接参考音轨');
      return asset;
    }catch(err){
      if(!current())return;
      const reason=text(err.message || '无法读取音频');
      if(host){$('refHelp').textContent=reason;disable(host,false);}
      else toast(reason);
    }
  }
  function disable(host,yes){
    for(const el of host.querySelectorAll('button,input'))el.disabled=yes;
    host.setAttribute('aria-busy',yes);
  }
  function open(){
    if(s.recording)return;
    const ref=s.p.reference,missing=ref&&!resolve(ref);
    modal('参考音轨','<div id="refPanel">'+
      (ref?'<div class="row refName">'+icon('wave')+'<b translate="no">'+esc(ref.name)+'</b><small>'+stamp(ref.duration)+'</small></div>':
        '<div class="refChoose"><button id="refPick" class="primary">'+icon('open')+' 选择本地音频</button><small>WAV · MP3 · M4A · FLAC · OGG</small></div>')+
      '<input id="refFile" hidden type="file" accept="'+accept+'">'+
      (ref?'<div class="row refManage">'+(missing?'<button id="refRelink" class="outlined">重新连接音频</button>':'')+
        '<button id="refReplace">替换音频</button><span class="spacer"></span><button id="refRemove">移除引用</button></div>'+
        '<form id="refForm"><label>偏移量<span><input id="refOffset" aria-label="偏移量" type="number" min="-86400" max="86400" step="any" required> s</span>'+
        '<button type="button" id="refAlign">从光标开始</button></label><small>正值延后，负值提前。</small>'+
        '<label>参考音量<input type="range" id="refLevel" min="0" max="100"><output id="refPercent"></output></label>'+
        '<label>参考音轨静音<input type="checkbox" id="refMuted"></label></form>':'')+
      '<p role="status" id="refHelp">'+(missing?'选择原音频以重新连接，或另选文件替换。':ref?'参考轨与卷帘同步播放，导出时不混入。':'只在本机监听。工程 JSON 仅保存引用，不包含录音。')+'</p>'+
      (ref?'<div class="buttons"><button id="refCancel">取消</button><button form="refForm" id="refSave" class="primary">应用</button></div>':'')+'</div>');
    const host=$('refPanel'),input=$('refFile');
    let expected;
    if(!ref)$('refPick').onclick=()=>input.click();
    else{
      const offset=$('refOffset'),level=$('refLevel'),mute=$('refMuted');
      offset.value=ref.offset;level.value=Math.round(ref.volume*100);mute.checked=ref.muted;
      level.oninput=()=>{$('refPercent').textContent=level.value+'%';};level.oninput();
      $('refAlign').onclick=()=>{offset.value=+s.timing.seconds(s.beat).toFixed(4);};
      if(missing)$('refRelink').onclick=()=>{expected=ref;input.click();};
      $('refReplace').onclick=()=>{expected=null;input.click();};
      $('refRemove').onclick=()=>{
        if(s.p.reference!==ref || s.recording)return;
        delete s.p.reference;player.leave();s.commit();dialog.close();sync();
        toast('已移除参考音轨，可撤销');
      };
      $('refForm').onsubmit=e=>{
        e.preventDefault();if(s.p.reference!==ref||s.recording)return;
        const changed=ref.offset!==offset.valueAsNumber;
        Object.assign(ref,{offset:offset.valueAsNumber,volume:+level.value/100,muted:mute.checked});
        player.fade();s.commit(changed?'':'reference-volume',!changed);
        dialog.close();sync();
      };
      $('refCancel').onclick=()=>dialog.close();
    }
    input.onchange=()=>{const selected=input.files[0];input.value='';importFile(selected,expected,host);};
  }
  function stamp(seconds){
    return pad(Math.floor(seconds/60))+':'+pad(Math.floor(seconds)%60);
  }
  function duration(){
    const ref=s.p.reference;
    return Math.max(.1,s.timing.seconds(s.length),s.timing.seconds(s.p.range?.end||0),ref?ref.offset+ref.duration:0);
  }
  function head(beat){
    if(!s.p.reference || !$('refHead')||collapsed)return;
    const seconds=s.timing.seconds(beat),p=bound(seconds/duration(),0,1),el=$('refHead');
    el.style.transform='translateX('+(p*100)+'%)';
    const value=stamp(seconds);
    if($('refTime').textContent!==value){
      $('refTime').textContent=value;
      $('refWave').setAttribute('aria-valuenow',String(Math.round(seconds*100)/100));
    }
  }
  function draw(){
    paint=0;
    const el=$('refWave'),ref=s.p.reference,asset=resolve(ref);
    if(!el||!ref||!asset||collapsed)return;
    const w=el.clientWidth,h=el.clientHeight,d=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    const c=el.getContext('2d');
    el.width=Math.round(w*d);el.height=Math.round(h*d);
    c.scale(d,d);
    const total=duration(),bins=asset.peaks.length/2,center=h/2;
    const px=beat=>s.timing.seconds(beat)/total*w;
    c.fillStyle='#919aaf22';
    for(let i=0;i<w;i+=Math.max(26,w/10))c.fillRect(Math.floor(i),0,1,h);
    c.fillStyle=ref.muted?'#9295a2':'#7edccb';
    for(let x=0;x<w;x++){
      const left=Math.floor((x/w*total-ref.offset)/ref.duration*bins);
      const right=Math.ceil(((x+1)/w*total-ref.offset)/ref.duration*bins);
      if(right<=0 || left>=bins)continue;
      let lo=0,hi=0;
      for(let i=Math.max(0,left);i<Math.min(bins,right);i++){
        lo=Math.min(lo,asset.peaks[2*i]);hi=Math.max(hi,asset.peaks[2*i+1]);
      }
      c.fillRect(x,center-hi*(center-2),1,Math.max(1,(hi-lo)*(center-2)));
    }
    const range=drag?.range||s.practice?.range||s.p.range;
    if(range){
      const a=px(range.start),b=px(range.end);
      c.fillStyle='#bbb0ff31';c.fillRect(a,0,b-a,h);
      c.fillStyle='#c9bcff';for(const x of [a,b])c.fillRect(Math.floor(x),0,1,h);
    }
    el.setAttribute('aria-valuemax',String(total));
    head(s.beat);
  }
  function redraw(){if(!paint)paint=requestAnimationFrame(draw);}
  function bindWave(el){
    function position(e){
      const rect=el.getBoundingClientRect();
      return s.timing.beat(bound((e.clientX-rect.left)/rect.width,0,1)*duration());
    }
    function move(e){
      if(!drag || drag.id!==e.pointerId)return;
      const beat=position(e);
      if(drag.loop){
        drag.range={start:Math.min(drag.start,beat),end:Math.max(drag.start,beat)};redraw();
      }else{
        drag.position=beat;
        if(!s.canJump(beat,true)){cancelAnimationFrame(drag.frame);drag.frame=0;head(s.beat);return;}
        head(beat);
        if(!drag.frame)drag.frame=requestAnimationFrame(()=>{if(drag){drag.frame=0;s.seek(drag.position,{jump:true});}});
      }
    }
    el.onpointerdown=e=>{
      if(drag||s.recording||e.button!==0||!resolve(s.p.reference))return;
      e.preventDefault();el.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,start:position(e),loop:!s.practice&&(e.shiftKey||mode)};
      move(e);
    };
    el.onpointermove=move;
    el.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return;
      move(e);const {range,frame,position,loop}=drag;cancelAnimationFrame(frame);drag=null;
      if(loop){
        if(range&&range.end-range.start>=1/16&&s.setRange(range.start,range.end))s.seek(range.start);
        mode=false;active($('refLoop'),false);redraw();
      }else if(!s.seek(position,{jump:true}))head(s.beat);
    };
    el.onpointercancel=el.onlostpointercapture=e=>{
      if(e.pointerId===drag?.id){cancelAnimationFrame(drag.frame);drag=null;redraw();}
    };
    el.onkeydown=e=>{
      if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.code)||s.recording)return;
      e.preventDefault();e.stopPropagation();
      const now=s.timing.seconds(s.beat);
      s.seek(s.timing.beat(e.code==='Home'?0:e.code==='End'?duration():bound(now+(e.code==='ArrowRight'?1:-1)*(e.shiftKey?5:.25),0,duration())),{jump:true});
    };
  }
  function create(){
    const el=document.createElement('section');el.id='refLane';el.className='row';
    el.setAttribute('aria-label','参考音轨');
    el.innerHTML='<button id="refSettings" title="设置参考音轨" aria-label="设置参考音轨">'+icon('wave')+'<span translate="no"></span></button>'+
      '<button id="refMissing" class="outlined">重新连接音频</button>'+
      '<div id="refPlot"><canvas id="refWave" role="slider" tabindex="0" aria-label="参考音轨播放位置" aria-valuemin="0" title="拖动定位，按住 Shift 拖选循环"></canvas><i id="refHead"></i></div>'+
      '<output id="refTime"></output><button id="refLoop" title="在波形上拖选循环" aria-pressed="false">A–B</button>'+
      '<button id="refMute" aria-label="参考音轨静音" title="参考音轨静音">'+icon('speaker')+'</button>'+
      '<input type="range" id="refVolume" aria-label="参考音量" min="0" max="100">'+
      '<button id="refFold" aria-label="收起波形" title="收起波形">'+icon('up')+'</button>';
    $('editor').prepend(el);Motion.reveal?.(el);
    $('refSettings').onclick=$('refMissing').onclick=open;
    $('refLoop').onclick=()=>{mode=!mode;active($('refLoop'),mode);};
    $('refMute').onclick=()=>{
      s.p.reference.muted=!s.p.reference.muted;player.fade();s.commit('reference-volume',true);sync();
    };
    $('refVolume').oninput=e=>{
      s.p.reference.volume=+e.target.value/100;player.fade();s.commit('reference-volume',true);
      e.target.setAttribute('aria-valuetext',e.target.value+'%');
    };
    $('refVolume').onchange=e=>e.target.blur();
    $('refFold').onclick=()=>{collapsed=!collapsed;sync();Motion.reveal?.(el);};
    el.onkeydown=e=>{if(e.target.matches('button')&&['Space','Enter'].includes(e.code))e.stopPropagation();};
    el.addEventListener('click',e=>{if(e.detail)e.target.closest('button')?.blur();});
    bindWave($('refWave'));observer=new ResizeObserver(redraw);observer.observe(el);
  }
  function sync(){
    const ref=s.p.reference;
    if(player.attached && player.attached!==resolve(ref))player.leave();
    if(!ref){
      if($('refLane')){observer?.disconnect();$('refLane').remove();}
      if(drag)cancelAnimationFrame(drag.frame);
      drag=null;mode=collapsed=false;return;
    }
    if(!$('refLane'))create();
    const missing=!resolve(ref);
    const settings=$('refSettings');
    settings.querySelector('span').textContent=ref.name;
    $('refLane').classList.toggle('missing',missing);
    $('refLane').classList.toggle('folded',collapsed);
    $('refMissing').hidden=!missing;
    for(const id of ['refPlot','refTime','refLoop','refVolume','refMute','refFold'])$(id).hidden=missing;
    for(const id of ['refSettings','refMissing','refVolume','refMute','refLoop'])$(id).disabled=s.recording;
    if(s.practice)$('refLoop').disabled=true;
    active($('refMute'),ref.muted);$('refVolume').value=Math.round(ref.volume*100);
    $('refVolume').setAttribute('aria-valuetext',$('refVolume').value+'%');
    buttonIcon($('refFold'),collapsed?'down':'up',text(collapsed?'展开参考波形':'收起波形'));
    $('refFold').setAttribute('aria-expanded',!collapsed);
    redraw();
  }
  window.addEventListener('pagehide',()=>player.leave());
  return {open,sync,head,prepare,register,attach,file,importFile};
})();
