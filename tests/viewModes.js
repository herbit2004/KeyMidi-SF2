'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(requestAnimationFrame);
  const settle=async()=>{await frame();await Motion.settled();await frame();};
  const host=window.frameElement,b=$('viewMode'),panel=$('menu');
  const eq=(a,b,label)=>{if(a!==b)throw Error(innerWidth+' '+label+' '+a+' ≠ '+b);};
  const key=(el,code)=>el.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
  const initial=s.snapshot().data;
  const start=I18n.lang;
  for(const width of [320,446,701,901,1280,1480,1600]){
    host.style.width=width+'px';await settle();
    const x=$('mix').getBoundingClientRect().x;
    for(const target of ['roll','parts','clips','parts','roll','clips','roll']){
      testView(target,true);await frame();
      eq(b.getAttribute('aria-expanded'),'false','close');
      eq(Arrangement.mode(),target,'selection');
      eq(b.dataset.view,target,'button');
      eq($('mix').getBoundingClientRect().x,x,'mixer position');
      eq(!!b.querySelector('svg path[d]'),true,'view icon');
      const r=b.getBoundingClientRect();
      eq(r.left>=0&&r.width>24&&r.right<=$('mix').getBoundingClientRect().left+1,true,'width');
      eq($('add').getBoundingClientRect().right<=b.closest('.trackHead').getBoundingClientRect().right+1,true,'add button clipped at '+width);
      b.click();await frame();
      eq(panel.querySelectorAll('[role=menuitemradio]').length,3,'radio options');
      eq(panel.querySelector('[aria-checked=true]').dataset.view,target,'check mark');
      eq(panel.scrollWidth<=panel.clientWidth+1&&panel.getBoundingClientRect().right<width,true,'bounds');
      eq(/[一-龥]/u.test(panel.innerText+b.getAttribute('aria-label')),I18n.lang!=='en','menu language');
      key(document.activeElement,'Escape');
      eq(panel.hidden,true,'escape');eq(b===document.activeElement,true,'focus');
    }
    await settle();
    key(b,'ArrowDown');key(document.activeElement,'ArrowDown');eq(document.activeElement.dataset.view,'parts','arrow');
    key(document.activeElement,'Escape');
    $('language').click();await frame();
    eq(b.textContent,I18n.lang==='en'?'Overlay':'合轨','label');
  }
  if(start!==I18n.lang)$('language').click();
  eq(s.snapshot().data===initial,true,'project preserved');
  report('7 种尺寸 · 49 次直达或选回当前项 · 中英文、键盘与焦点、按钮宽度、项目数据不变');
};
