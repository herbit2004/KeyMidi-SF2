'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const host=window.frameElement;
  const type=q=>{const box=$('guideSearch');box.value=q;box.dispatchEvent(new Event('input',{bubbles:true}));};
  const key=k=>$('guideSearch').dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
  const visible=()=>[...$('guideTopics').children].filter(el=>!el.hidden&&el.matches('details'));
  const title=()=>visible()[0].querySelector('summary').textContent;
  const original=s.p;
  for(const [w,h] of [[1280,840],[375,740],[320,560],[640,320]]){
    host.style.width=w+'px';host.style.height=h+'px';await paint();
    $('help').click();await paint();await Motion.settled();
    const height=dialog.offsetHeight,width=dialog.offsetWidth,rows=visible().length,pane=$('guideTopics');
    check(rows>=20&&pane.clientHeight>108,'Topics unreachable '+w);
    check(dialog.scrollWidth<=width+1&&width<=w&&dialog.scrollHeight<=height+1,'Overflow '+w);
    const xy=()=>[$('guideSearch').offsetTop,dialog.offsetWidth,dialog.offsetHeight].join();
    const old=xy();
    type('Ctrl+K');check(visible().length>=1,'Shortcut');
    type('ZCB');check(visible().length>=1,'Piano keys');
    type('突出声部');check(visible().length===1,'Part spotlight');
    const listen=title();
    type('Spotlight');check(visible().some(el=>el.querySelector('summary').textContent===listen),'Find Spotlight');
    type('MIDI 2.0');await paint();check(visible().length>=1,'UMP');
    type('旧编码');await paint();check(visible().length===1,'KAR');
    const name=title();
    type('lyrics');await paint();check(visible().length>=1&&visible().some(d=>d.querySelector('summary').textContent===name),'English search');
    type('旧编码');key('Enter');await paint();
    check(visible()[0].open&&document.activeElement===visible()[0].querySelector('summary'),'Open');
    check(pane.scrollWidth<=pane.clientWidth+1,'Topic overflow');
    type('###missing###');await paint();check(!$('guideEmpty').hidden&&visible().length===0,'No results');
    check(old===xy(),'Moved search');
    key('Escape');await paint();check(dialog.open&&visible().length===rows&&$('guideEmpty').hidden,'Clear search');
    $('guideShortcuts').click();await paint();check($('shortcutFind')&&dialog.open,'Shortcut settings');
    $('close').click();await paint();await Motion.settled();
    report(w+' × '+h+' · '+rows+' · CH / EN · search / focus / settings');
  }
  check(s.p===original,'Help changed project');
};
