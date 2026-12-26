'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,45);
  check();
});
window.workflow=async report=>{
  const assert=(ok,m)=>{if(!ok)throw Error(m);};
  const frame=()=>new Promise(requestAnimationFrame);
  const settle=async()=>{await Motion.settled();await frame();await frame();};
  const box=q=>document.querySelector(q).getBoundingClientRect();
  const host=window.frameElement;
  const rect=()=>[box('#editor').left,box('#editor').right,box('#editor').bottom,
    box('.trackHead').height,box('.trackHead').width,box('.toolbar').top,box('#rollPane').top,box('#rollPane').bottom,
    box('#tracks .trackIcon').width,box('#tracks .trackIcon').height];
  const d=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  const ctx=audio.start(),silent=ctx.createGain();silent.gain.value=0;
  audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();
  const jumps=[],backings=[],sizes=[],before=s.snapshot().data;
  async function step(early=false,esc=false){
    await frame();const from=rect(),enter=!document.body.classList.contains('expanded');
    if(esc)document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape',bubbles:true}));
    else $('expand').click();
    assert(document.body.classList.contains('expanded')===enter,'未切换全屏');
    if(!Motion.enabled())return;
    jumps.push(d(from,rect()));
    const start=performance.now(),edges=[rect()[2]],pixels=new Set();
    do{
      await frame();
      const r=rect();
      edges.push(r[2]);
      pixels.add((roll.suspended?$('clipCanvas'):$('roll')).height);
      assert(d(r.slice(3,7),from.slice(3,7))<=1 && d(r.slice(8),from.slice(8))<=1,'图标或标尺移动 '+r+' / '+from);
      const kb=box('.performance');
      if(kb.height && $('effects').hidden)assert(Math.abs(kb.top-r[2])<=1,'键盘与编辑区脱节');
      if(early && performance.now()-start>78)return;
    }while(Motion.sizing() && performance.now()-start<650);
    await settle();
    edges.push(rect()[2]);
    const wrong=Math.max(...edges.slice(1).map((v,i)=>(v-edges[i])*(enter?-1:1)));
    assert(wrong<=1,'移动过程中反跳 '+edges);
    assert(!Motion.sizing() && !document.querySelector('[inert],.quickSizing,.departing'),'动画未收尾');
    backings.push(pixels.size);sizes.push(edges.length);
  }
  try{
    s.start();
    for(const width of [1440,950,390]){
      host.style.width=width+'px';await settle();
      const start=rect();
      await step();await step(false,true);
      await step(true);await step(true);await step(true);await step();
      assert(d(start,rect())<1,'复原后变化 '+width);
      if(width!==390){
        $('harmony').click();await settle();
        await step();await step();$('hideHarmony').click();await settle();
      }
      $('rack').click();await settle();await step();await step();$('rack').click();await settle();
      $('clipView').click();await settle();await step();await step();$('clipView').click();await settle();
    }
    assert(s.running && s.snapshot().data===before,'全屏切换影响播放或工程');
    report('展开/收起、Esc、连续反转、侧栏、控制台、片段，三种宽度。最大首帧差 '+Math.max(0,...jumps).toFixed(2)+' px · 单次画布高度种数 '+Math.max(0,...backings)+' · '+sizes.length+' 次完整过渡');
    assert(!jumps.length || Math.max(...jumps)<=1,'首帧位置差 '+jumps);
    assert(!backings.length || Math.max(...backings)<=2,'反复重分配画布 '+backings);
  }finally{s.stop();}
};
