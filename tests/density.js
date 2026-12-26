'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const host=window.frameElement,frame=()=>new Promise(requestAnimationFrame);
  const settle=async()=>{await frame();await Motion.settled();await frame();await frame();};
  let checks=0;
  const hit=(el,frac=.5)=>{
    const r=el.getBoundingClientRect();
    if(r.width===0||r.height===0)return;
    const x=r.x+r.width/2,y=r.y+r.height*frac;
    if(x<0||x>=innerWidth||y<0||y>=innerHeight)return;
    const found=document.elementFromPoint(x,y);
    if(!el.contains(found))throw Error(innerWidth+' · '+(el.id||el.className)+' ← '+(found?.id||found?.className));
    checks++;
  };
  const sizes=[[320,680],[390,844],[680,780],[844,390],[901,680],[1024,768],[1160,720],[1280,768],[1366,768],[1480,840],[1600,850],[1920,1080]];
  for(const mode of ['arrangeView','performView']){
    $(mode).click();await settle();
    for(const [w,h] of sizes){
      host.style.width=w+'px';host.style.height=h+'px';await settle();
      const keyboard=$('keyboard').getBoundingClientRect();
      if(keyboard.height<69||keyboard.height>156)throw Error(w+' 键高 '+keyboard.height);
      const head=document.querySelector('header');
      if(w>=901&&head.scrollWidth>head.clientWidth+2)throw Error(w+' 顶部超过宽度 '+head.scrollWidth+' / '+head.clientWidth);
      for(const b of head.querySelectorAll('button'))hit(b);
      if(mode==='arrangeView')for(const b of document.querySelectorAll('.trackHead button'))hit(b);
      if(keyboard.bottom>innerHeight)window.scrollTo(0,document.body.scrollHeight);
      await frame();
      const n=checks;
      for(const k of $('keyboard').querySelectorAll('.key'))hit(k,k.classList.contains('black')?.45:.8);
      if(checks<=n+5)throw Error(w+' 琴键不可用');
      window.scrollTo(0,0);
    }
  }
  report(sizes.length+' 种尺寸 · 编曲与演奏 · '+checks+' 个顶栏、轨道操作与黑白键落点');
};
