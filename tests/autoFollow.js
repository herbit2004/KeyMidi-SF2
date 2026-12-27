'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async ms=>{const start=performance.now();while((await frame())-start<ms){}};
  const settle=async()=>{await frame();await Motion.settled();await frame();await frame();};
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const back=$('returnHead'),bar=$('horizontal'),scroll=$('clipScroll');
  const rect=el=>el.getBoundingClientRect();
  const wheel=(el,x=8000,y=0)=>{
    const r=rect(el);
    el.dispatchEvent(new WheelEvent('wheel',{clientX:r.left+r.width*.6,clientY:r.top+90,
      deltaX:x,deltaY:y,bubbles:true,cancelable:true}));
  };
  const touch=(type,down)=>{
    const r=rect(bar);
    bar.dispatchEvent(new PointerEvent(type,{pointerId:71,pointerType:'touch',button:0,buttons:down?1:0,
      clientX:r.left+r.width*.76,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));
  };
  const idle=async(label,read,head,start)=>{
    await wait(70);
    const parked=read(),seek=s.viewSeek;
    check(!back.hidden && head.hidden,label+' · 手动浏览没有离开播放头');
    await wait(3560);
    check(!back.hidden && read()===parked,label+' · 静置不足 4 秒就返回');
    if(Motion.enabled()){
      const amount=+back.style.getPropertyValue('--head-remaining');
      check(amount>0&&amount<.4,label+' · 倒计时未推进 '+amount);
    }
    while(!back.hidden && performance.now()-start<5900)await frame();
    const elapsed=performance.now()-start;
    check(back.hidden && elapsed>=4300 && elapsed<5900,label+' · 返回时间 '+Math.round(elapsed)+' ms');
    await wait(430);
    check(s.running && s.viewSeek===seek && !head.hidden && read()!==parked,label+' · 播放头未归位或改变了播放位置');
    report(label+' · 等待 '+Math.round(elapsed)+' ms，播放连续，自动跟随已恢复');
  };
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;audio.limiter.connect(silent).connect(ctx.destination);
  const p=Project.create();
  p.tracks=Array.from({length:4},(_,i)=>Project.track('0:0',i,{notes:[
    {midiNote:60+i,startTime:0,endTime:1,velocity:67},
    {midiNote:60+i,startTime:320,endTime:321,velocity:78}
  ]}));
  loadProject(p);s.seek(48);await settle();
  const before=s.snapshot().data;
  roll.auto=false;roll.ppb=160;roll.left=s.beat-roll.visible*.38;roll.draw();
  s.start();
  try{
    await wait(200);
    let start=performance.now();wheel(roll.canvas);
    await idle('叠加卷帘',()=>roll.left,roll.head,start);
    wheel(roll.canvas);await wait(200);
    const parked=roll.left;
    await wait(3370);
    modal('浏览检查','<input id="holdText" aria-label="Test">');$('holdText').focus();
    await wait(1220);
    check(!back.hidden && roll.left===parked && dialog.open,'弹窗编辑被打断');
    dialog.close();await settle();check(!back.hidden,'弹窗关闭后应重新等待');
    back.click();await wait(440);
    check(back.hidden && !roll.head.hidden && s.running,'点击立即返回失败');
    report('弹窗保护 · 关闭后重计时 · 按钮立即接回');

    wheel(roll.canvas);await wait(100);
    testView('parts');await settle();
    check(roll.parts.on && !back.hidden,'切换分轨丢失手动状态');
    check(!roll.camera.activity.busy(),'视图菜单松开后仍有交互占用时间轴');
    touch('pointerdown',true);await wait(80);
    check(roll.camera.activity.busy(),'触控拖动期间应暂停倒计时');
    const held=roll.left;await wait(4610);
    check(roll.left===held && !back.hidden,'按住滚动条时提前归位');
    start=performance.now();touch('pointerup',false);
    check(!roll.camera.activity.busy(),'触控松开后仍有交互占用时间轴');
    await idle('分轨卷帘 · 触控松开后',()=>roll.left,roll.head,start);
    check(s.snapshot().data===before,'卷帘浏览修改了工程');

    testView('clips');await settle();
    check(Arrangement.visible(),'未进入片段');
    s.setRange(40,42);s.seek(40);await wait(120);
    Arrangement.zoom(18);await wait(100);
    check(+scroll.max>140 && s.cycling,'片段循环或缩放未就绪');
    const loopData=s.snapshot().data;
    scroll.value=145;start=performance.now();scroll.dispatchEvent(new Event('input',{bubbles:true}));
    await idle('片段视图 · 短循环跨界',()=>+scroll.value,$('clipHead'),start);
    check(s.cycling&&s.beat>=40&&s.beat<42.01,'自动跟随改变了循环');
    wheel($('clipCanvas'),4500);await wait(100);
    check(!back.hidden,'片段滚动未进入手动查看');
    const paused=+scroll.value;
    s.stop(false);await wait(150);
    check(back.hidden && +scroll.value===paused && !s.running,'暂停后改动浏览位置');
    check(s.snapshot().data===loopData,'片段浏览修改了工程');
    report('循环、暂停、视图交接及工程状态检查通过');
  }finally{
    if(dialog.open)dialog.close();
    s.stop();
  }
};
