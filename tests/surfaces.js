'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const frame=()=>new Promise(requestAnimationFrame),wait=ms=>new Promise(r=>setTimeout(r,ms));
  const settle=async()=>{await frame();await Motion.settled();await frame();await frame();};
  const host=window.frameElement,before=s.snapshot().data,view=()=>dialog.getBoundingClientRect();
  const shape=()=>{
    const b=view(),mask=getComputedStyle(dialog).clipPath;
    const vals=mask.startsWith('inset(')?(mask.split(' round ')[0].match(/-?[.\d]+(?=px)/g)||[]).map(Number):[0];
    const [t,r=t,k=t,l=r]=vals;
    return [b.left+l,b.top+t,b.right-r,b.bottom-k];
  };
  const diff=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  const short=()=>ask('重命名','<input name="name" value="Demo">','应用',()=>{});
  const tall=()=>modal('多轨','<div style="height:460px"><button type="button">试听</button></div>',true);
  const active=()=>[...dialog.getAnimations()].some(a=>a.effect.getKeyframes().some(k=>k.clipPath));
  const drift=[];
  try{
    for(const width of [1280,390,320]){
      host.style.width=width+'px';host.style.height='680px';await settle();
      short();await wait(280);
      const keep=shape();
      const swap=async fn=>{
        const prev=shape();fn();await Promise.resolve();
        if(Motion.enabled()){
          assert(active(),'未建立过渡层 '+width);
          drift.push(diff(prev,shape()));
        }
        assert(document.querySelectorAll('#close').length===1 && dialog.open && !dialog.inert,'按钮重复或不可操作');
      };
      await swap(tall);await wait(65);await swap(short);await wait(60);await swap(tall);await settle();
      await swap(short);await settle();
      assert(diff(keep,shape())<1 && !active() && document.activeElement===$('ask').elements.namedItem('name'),'连续返回焦点或尺寸异常');
      $('close').click();await wait(280);
      $('catalog').click();await frame();await frame();
      assert(getComputedStyle(dialog).display==='grid','首帧曲库仍在使用普通文档流');
      assert(view().width<=width && dialog.scrollWidth<=dialog.clientWidth+1,'曲库超出视口');
      await wait(250);await swap(short);await settle();dialog.close();await wait(250);
    }
    const worst=Math.max(0,...drift);report('桌面、390 与 320 px · 连续更换、打断返回、曲库首帧、焦点与操作，边缘最大跳变 '+worst.toFixed(2)+' px');
    assert(worst<1.25,'切换边界跳变 '+drift);
    assert(before===s.snapshot().data,'仅切换弹窗不应修改工程');
    host.style.width='1240px';await settle();
    const ctx=audio.start(),silent=ctx.createGain();silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
    const p=Project.create(),n=(pitch,startTime,endTime)=>({midiNote:pitch,startTime,endTime,velocity:108});
    const a=Project.track('0:0',0,{color:'#ff6542',notes:[n(60,0,1),n(72,12,13)]});
    p.tracks=[a];p.bpm=90;loadProject(p);$('performView').click();await settle();
    const canvas=$('fallCanvas'),c=canvas.getContext('2d'),{x}=Waterfall.geometry().get(60),r=canvas.getBoundingClientRect();
    const power=()=>{
      const d=c.getImageData(Math.floor(x*canvas.width/r.width)-2,canvas.height-Math.round(19*canvas.height/r.height),5,2).data;
      let v=0;for(let i=0;i<d.length;i+=4)v+=Math.max(0,d[i]-d[i+2]);
      return Math.round(v/10);
    };
    s.start();const until=s.anchorTime+s.clock.seconds(1);
    const sample=async offset=>{while(ctx.currentTime<until+offset)await frame();return power();};
    const curve=[await sample(-.28),await sample(.06),await sample(.22),await sample(.75)];
    if(Motion.enabled()){
      assert(curve[0]>curve[1] && curve[1]>curve[2] && curve[2]>curve[3] && curve[3]<5,'余光未逐步消退 '+curve);
    }
    assert(!s.playing.some(e=>e.n===a.notes[0] && e.until>ctx.currentTime),'视觉延长了音符');
    report('音符释放前、释放后 60、220、750 ms 的轨色强度 '+curve.join(' → '));
  }finally{if(dialog.open)dialog.close();s.stop();}
};
