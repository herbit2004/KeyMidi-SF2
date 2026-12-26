'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,name)=>{if(!ok)throw Error(name);};
  const frame=()=>new Promise(requestAnimationFrame);
  const ctx=audio.start(),silent=ctx.createGain();silent.gain.value=0;
  audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  assert(s.p.title==='I Got Rhythm','测试工程');await frame();await frame();
  const before=s.snapshot().data,editor=$('editor'),button=$('rack');
  const rect=el=>el.getBoundingClientRect();
  const tool=$('select'),ruler=$('roll'),key=$('keyboard');
  const position=()=>[rect(tool).top,rect(ruler).top,rect(key).top,rect(tool).height,roll.left,roll.ppb];
  const delta=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  const quantile=(a,p)=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length*p)]||0;
  const check=async (full,follow=false)=>{
    roll.fit(full);s.seek(120);
    if(!full)roll.follow();
    await frame();await frame();
    const px=position(),timing=[],gap=[],errors=[],bottoms=[],headers=[],rows=[],lead=[],spans=[];
    const old=audio.play.bind(audio);
    audio.play=(...args)=>{
      if(args[5] && args[3]>s.anchorTime+.03)lead.push((args[3]-ctx.currentTime)*1000);
      return old(...args);
    };
    let run=true,last,firstFrames=[],pressed=null,origin;
    const watch=t=>{
      if(last)gap.push(t-last);
      last=t;
      if(!run)return;
      const y=rect(editor).bottom;
      if(pressed!=null && Math.abs(y-origin)>.25){
        firstFrames.push(performance.now()-pressed);pressed=null;
      }
      headers.push(delta(px.slice(0,4),position().slice(0,4)));
      // During automatic follow the music itself must move. Compare with
      // the independent playhead position rather than a frozen origin.
      rows.push(follow?roll.left-roll.camera.beat+roll.visible*.38:px[4]-roll.left);bottoms.push(y);spans.push(roll.height/roll.row);
      requestAnimationFrame(watch);
    };
    function toggle(){
      const from=position();
      origin=rect(editor).bottom;
      const time=pressed=performance.now();
      button.click();
      timing.push(performance.now()-time);
      errors.push(delta(from,position()));
    }
    s.start();
    if(!full&&!follow)roll.camera.hold(s);
    if(follow){
      roll.ppb=140;roll.auto=false;roll.left=s.beat-roll.visible*.38;roll.draw();
      await new Promise(r=>setTimeout(r,485));px[5]=roll.ppb;
    }
    try{
      await frame();await frame();requestAnimationFrame(watch);
      for(const interruption of [0,0,86,54,0,0]){
        await frame();
        toggle();
        if(interruption)await new Promise(resolve=>setTimeout(resolve,interruption));
        else await Motion.settled();
        await frame();
      }
      await Motion.settled();await frame();await frame();
      run=false;
      const radius=Math.max(...errors,...headers),drift=Math.max(...rows.map(Math.abs));
      report((full?'整曲':follow?'跟随':'手动')+' · '+roll.notes.length+' 个可见音符 · 工具栏及尺跳动 '+radius.toFixed(2)+
        ' px · 水平漂移 '+drift.toFixed(2)+' 拍 · 首个可见移动中位 '+quantile(firstFrames,.5).toFixed(1)+' ms · 点击最大 '+
        Math.max(...timing).toFixed(2)+' ms · 帧 p95 '+quantile(gap,.95).toFixed(1)+' ms · 最大 '+Math.max(...gap).toFixed(1)+
        ' ms · 音频余量 '+Math.min(...lead).toFixed(1)+' ms');
      if(roll.fitSpan)assert(Math.min(...spans)>=roll.fitSpan-.1,'自动适应未保留低音区 '+Math.min(...spans));
      assert($('effects').hidden && !$('effects').inert && !document.querySelector('.departing'),'收起状态');
      assert(s.running && s.beat>120 && s.snapshot().data===before,'切换影响播放或内容');
      if(Motion.enabled())assert(new Set(bottoms.map(x=>Math.round(x))).size>4,'缺少连续中间态');
      return {radius,drift};
    }finally{run=false;s.stop(false);audio.play=old;}
  };
  const a=await check(false),b=await check(true),c=await check(false,true);
  assert(a.radius<=1 && b.radius<=1 && c.radius<=1,'首帧跳变超过一像素');
  assert(a.drift<.01 && b.drift<.01 && c.drift<.01,'面板影响当前可见拍位');
};
