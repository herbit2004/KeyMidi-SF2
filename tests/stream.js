'use strict';

window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const close=(a,b,epsilon=.9)=>Math.abs(a-b)<=epsilon;
  const frame=()=>new Promise(requestAnimationFrame);
  const settle=async()=>{await frame();await Motion.settled();await frame();await frame();};
  const until=async(fn,message,limit=2500)=>{
    const deadline=performance.now()+limit;
    while(!fn()){
      assert(performance.now()<deadline,message);
      await frame();
    }
  };
  const host=window.frameElement,initialWidth=host.style.width;
  const size=async w=>{host.style.width=w+'px';await settle();assert(innerWidth===w,'视口宽度 '+w);};
  const canvas=$('fallCanvas'),bed=document.querySelector('.keyBed');
  const key=pitch=>document.querySelector('#keyboard .key[data-pitch="'+pitch+'"]');
  const send=(type,code)=>document.body.dispatchEvent(new KeyboardEvent('key'+type,{code,bubbles:true,cancelable:true}));
  const down=code=>send('down',code),up=code=>send('up',code);
  const pressed=el=>el.style.getPropertyValue('--pressed').trim().toLowerCase();
  const color=(el,...tracks)=>{
    const fill=pressed(el);
    const colors=tracks.map(t=>t.color.toLowerCase());
    assert(colors.length===1?fill===colors[0]:fill.startsWith('linear-gradient(180deg,') && colors.every(c=>fill.includes(c)),
      '琴键叠色 '+colors.join(' / ')+'，实际 '+fill);
  };
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();
  const samples=new Float32Array(2048);
  function signal(index){
    audio.scopes[index].getFloatTimeDomainData(samples);
    return samples.some(x=>Math.abs(x)>.0001);
  }
  function geometry(label){
    const measured=Waterfall.geometry(),r=canvas.getBoundingClientRect(),k=bed.getBoundingClientRect();
    assert(r.width>100 && r.height>60 && close(r.bottom,k.top,1.1),
      label+' 琴键与画布间距 '+(k.top-r.bottom)+' px');
    let black=0,white=0;
    for(const el of $$('#keyboard .key:not(:disabled)')){
      const box=el.getBoundingClientRect(),pitch=+el.dataset.pitch;
      if(box.left<k.left-.1 || box.right>k.right+.1)continue;
      const x=box.left+box.width/2-r.left,entry=measured.get(pitch);
      assert(entry && close(entry.x,x) && close(entry.w,box.width),
        label+' '+Project.noteName(pitch)+' 键心与键宽 '+[x,box.width]+'，音流 '+[entry?.x,entry?.w]);
      if(el.classList.contains('black'))black++;else white++;
    }
    assert(black>=3 && white>=4,label+' 黑白键可见数量');
    return measured;
  }
  // Inspect the real canvas near the keyboard, including the outlined live
  // stroke. Saturated red and blue fixtures make neutral grid lines irrelevant.
  function pixels(pitch,blue=false){
    const {x,w}=Waterfall.geometry().get(pitch),r=canvas.getBoundingClientRect();
    const dx=canvas.width/r.width,dy=canvas.height/r.height;
    const data=canvas.getContext('2d').getImageData(Math.floor((x-.5*w)*dx),
      canvas.height-Math.round(36*dy),Math.ceil(w*dx),Math.round(32*dy)).data;
    let hit=0;
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]<20)continue;
      const red=data[i],green=data[i+1],b=data[i+2];
      if(blue?b-red>35 && b-green>10:red-b>35 && red-green>25)hit++;
    }
    return hit;
  }
  function verifyUnison(pitch){
    const {x,size,w}=Waterfall.geometry().get(pitch),r=canvas.getBoundingClientRect();
    const scale=canvas.width/r.width,ix=Math.floor(x*scale),half=Math.ceil(w*scale*.6);
    const data=canvas.getContext('2d').getImageData(ix-half,canvas.height-Math.round(28*canvas.height/r.height),half*2+1,1).data;
    const blue=[],red=[];
    for(let j=0;j<data.length;j+=4){
      if(data[j+2]-data[j]>45)blue.push(j/4-half);
      if(data[j]-data[j+2]>45)red.push(j/4-half);
    }
    assert(blue.includes(0) && blue.length>=size*scale*.82 && Math.abs(blue[0]+blue.at(-1))<=2,
      '前景音符必须保留完整宽度并和黑键居中 '+blue);
    assert(red[0]<blue[0] && red.at(-1)>blue.at(-1),'后层应从两侧对称露出 '+red);
  }
  const live=pitch=>Waterfall.live().find(row=>row.pitch===pitch && row.end===Infinity);
  const falling=(now=ctx.currentTime)=>Waterfall.stream.playback(now,3);
  try{
    const before=s.snapshot().data;
    $('performView').click();await settle();
    assert(document.body.classList.contains('noteFlow') && Waterfall.stream instanceof NoteStream,'演奏默认进入音流');
    const initial=geometry('桌面'),left=initial.get(36).x;
    const light=$('flowLight');
    assert(light.getAttribute('aria-pressed')==='true','触键流光默认开启');
    light.click();await settle();
    assert(light.getAttribute('aria-pressed')==='false' && !Waterfall.active(),'关闭流光后静态预览没有停帧');
    light.click();await settle();
    document.querySelector('[data-step="oct,1"]').click();await settle();
    const shifted=geometry('升八度');
    assert(!shifted.has(36) && close(shifted.get(48).x,left),'八度切换后键位未重排');
    $('rack').click();await settle();geometry('打开控制台');
    document.querySelector('[data-step="tr,1"]').click();await settle();
    assert(close(geometry('升半音').get(49).x,left),'移调后的起始音');
    $('reset').click();$('rack').click();await settle();
    await size(640);geometry('窄屏');
    $('keyWidth').click();await settle();
    const pan=async n=>{
      $('keyView').value=n;
      $('keyView').dispatchEvent(new Event('input',{bubbles:true}));
      await settle();return geometry('宽键 '+n+'%');
    };
    const x0=(await pan(0)).get(55).x;
    const x1=(await pan(100)).get(55).x;
    assert(bed.scrollLeft>100 && close(x0-x1,bed.scrollLeft,1.2),'宽键平移量与音流不同步');
    await size(390);await pan(50);
    $('keyWidth').click();await size(1280);geometry('恢复桌面');
    assert(s.snapshot().data===before && !s.running,'调整视图不能改动工程或触发播放');
    report('音流 · 桌面、640 和 390 px、宽键两端与中段、八度、半音、控制台的黑白键对齐');

    const p=Project.create(),n=(midiNote,startTime)=>({midiNote,startTime,endTime:20,velocity:101});
    const a=Project.track('0:16',0,{color:'#ff6542',notes:[n(60,0),n(61,1)]});
    const b=Project.track('0:4',1,{color:'#3f9aff',notes:[n(61,1)]});
    p.tracks=[a,b];p.bpm=144;
    loadProject(p);s.choose(1);s.countIn=1;await settle();
    assert(!Waterfall.active() && falling().length===3,'停止时静态预览');
    $('record').click();await settle();
    assert(s.counting && s.recording && !pressed(key(60)) && !signal(1),'预备拍抢先发声或点亮');
    const preroll=ctx.currentTime,first=falling(preroll).find(e=>e.n===a.notes[0]);
    assert(first && close(first.start,s.anchorTime-preroll,.0001) && first.start>0,'预备拍应将下落推迟至起音');
    assert(!pixels(60),'预备拍还未结束，音符已经到达键面');
    let prior=ctx.currentTime;
    await until(()=>{
      if(key(60).classList.contains('sounding'))return true;
      prior=ctx.currentTime;return false;
    },'预备拍后未亮键',3500);
    const now=ctx.currentTime,voice=s.playing.find(e=>e.n===a.notes[0]),mark=falling(now).find(e=>e.n===a.notes[0]);
    assert(voice && mark && mark.start<=0 && close(mark.start,voice.at-now,.00001) &&
      close(mark.end,voice.until-now,.00001),'下落的起止时间与真实调度不一致');
    assert(now>=voice.at-.002 && prior<voice.at+.1,'落键时刻偏差 '+Math.round((now-voice.at)*1000)+' ms');
    await until(()=>signal(1),'回放分路未检测到实际采样');
    await settle();color(key(60),a);
    assert(pixels(60)>3,'回放发声时键面上方没有本轨色音符');
    await until(()=>key(61).classList.contains('sounding'),'齐奏黑键未触发');
    color(key(61),a,b);color(key(60),a);
    await settle();verifyUnison(61);
    assert(pressed(key(61)).endsWith(b.color+' 4px 100%)'),'同起音时选中轨应占据键面');
    const d={color:'#ccddff'},lt=keyTracks([{pitch:61,track:a},{pitch:61,track:d,held:true}],
      [{n:b.notes[0],t:b,at:1}]).get(61);
    assert(lt.length===3 && lt[0]===a && lt[1]===d && lt[2]===b,'三轨优先级应是实弹、延音、回放');
    assert(keyTracks([],[{n:b.notes[0],t:b,at:1},{n:a.notes[1],t:a,at:1.7}]).get(61)[0]===a,
      '较新的起音应位于前层');
    report('预备拍、真实 SF2 回放分路、落键时刻、单轨白键、双轨黑键原宽居中与叠层像素、三轨优先级');

    const heldAt=ctx.currentTime;
    down('KeyZ');down('KeyC');await settle();
    const z=s.live.get('KeyZ'),c=s.live.get('KeyC');
    assert(z?.pitch===60 && c?.pitch===64 && z.record && c.record,'实弹未写入第二轨');
    color(key(60),a,b);color(key(64),b);
    assert(pressed(key(60)).endsWith(b.color+' 4px 100%)'),'实弹应覆盖回放主色');
    const actual=live(60);
    assert(actual?.t===b && actual.velocity===z.velocity && actual.up===Infinity &&
      actual.start>=heldAt-.02 && actual.start<=ctx.currentTime,'上行音符、力度或时钟错误');
    const overlay=()=>falling().filter(x=>x.n===z.record || x.n===c.record);
    assert(!overlay().length && falling().filter(r=>r.pitch===60).length===1,'录音时出现重复下落');
    await until(()=>signal(0) && signal(1),'同时演奏和回放未在两条信号分路出现');
    await until(()=>ctx.currentTime>heldAt+.24,'实弹时钟停滞');
    assert(pixels(64,true)>2 && pixels(60)>3,'实弹与回放未在同一画布同时出现');
    $('pedal').click();up('KeyZ');await settle();
    const tail=live(60);
    assert(tail && Number.isFinite(tail.up) && tail.up>=tail.start && key(60).classList.contains('held'),'延音阶段未区分物理松键');
    $('pedal').click();await settle();
    assert(!live(60) && Waterfall.live().some(e=>e.pitch===60 && e.end>=e.up && Number.isFinite(e.end)),
      '松踏板后上行余迹未结束');
    color(key(60),a);
    assert(!overlay().length && z.record.tail>0,'本轮录音尾音重复或踏板未写入');
    report('实弹上行与回放下落同时显示 · 同音异轨、踏板分段、两路信号、当前录音去重');

    const started=s.anchorTime,record=c.record;
    light.click();await settle();
    assert(s.recording && s.anchorTime===started && s.live.get('KeyC')?.record===record,'改变光效中断实弹');
    light.click();
    $('showRibbon').click();await settle();
    const ribbon=$('ribbon'),strips=$$('#ribbon i');
    assert(!document.body.classList.contains('noteFlow') && !Waterfall.active() && ribbon.clientHeight>0,'切换滑奏后画布仍在运行');
    assert(s.recording && s.anchorTime===started && s.live.get('KeyC')?.record===record,'切换滑奏中断了长按录音');
    color(strips[60-48],a);color(strips[61-48],a,b);color(strips[64-48],b);
    const slide=(type,index,y)=>{
      const r=ribbon.getBoundingClientRect();
      ribbon.dispatchEvent(new PointerEvent('pointer'+type,{bubbles:true,pointerType:'mouse',pointerId:37,
        clientX:r.left+r.width*(index+.5)/strips.length,clientY:r.top+r.height*y}));
    };
    slide('down',17,.8);await settle();
    const low=s.live.get('strip:37');
    assert(low?.pitch===65,'滑奏起音');color(strips[17],b);
    slide('move',19,.15);await settle();
    const high=s.live.get('strip:37');
    assert(high?.pitch===67 && high.velocity>low.velocity,'滑奏横向音高、纵向力度');
    slide('up',19,.15);await settle();
    assert(!s.live.has('strip:37'),'滑奏释放残留');
    $('showFlow').click();await settle();geometry('滑奏返回');
    assert(s.recording && s.anchorTime===started && s.live.get('KeyC')?.record===record && live(64)?.t===b,'返回音流中断录音或丢失上行长音');
    up('KeyC');await settle();$('stop').click();await settle();
    assert(!s.running && !s.live.size && !s.playing.length && b.notes.length===5,'停止后仍有发声或录音次数错误');
    assert(b.notes.includes(z.record) && b.notes.includes(record) && record.endTime>record.startTime,'切换视图后录音被拆开或丢失');
    // Start inside the longer note after the first one's pedal tail. This
    // keeps the expected key colors independent of the view transition time.
    assert(record.endTime>z.record.endTime,'物理长按未跨越踏板尾音');
    s.seek(z.record.endTime+(record.endTime-z.record.endTime)*.25);await settle();
    assert(falling().some(e=>e.n===record),'已结束的录音未进入下落预览');
    down('KeyM');up('KeyM');
    assert(Waterfall.live().some(e=>e.pitch===71 && Number.isFinite(e.end) && e.end>=e.start) &&
      !s.live.has('KeyM') && b.notes.length===5,'同一帧内的短按丢失，或在停录后写入工程');
    await until(()=>!Waterfall.active(),'停止及余迹结束后仍在请求动画帧',7500);
    const frozen=canvas.toDataURL();await frame();await frame();
    assert(!Waterfall.active() && frozen===canvas.toDataURL() && !pressed(key(64)),'静止预览改变或按键残留');
    $('play').click();
    await until(()=>key(64).classList.contains('sounding'),'新录制的音没有回放');color(key(64),b);
    $('arrangeView').click();await settle();
    assert(s.running && !Waterfall.active() && !roll.head.hidden,'返回编曲中断播放或残留画布动画');
    color(key(60),a);color(key(61),a,b);
    $('stop').click();await settle();
    report('滑奏力度与音高、切换时持续录音、帧间短按、停止后静止、录制回读及返回编曲');
  }finally{
    s.stop();s.allOff();host.style.width=initialWidth;
  }
};
