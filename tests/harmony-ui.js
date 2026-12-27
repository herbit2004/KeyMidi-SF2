'use strict';
// Start in the empty state. A .click() on an element reference alone would
// still succeed if the button moved away from the user before pointerup.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const frame=()=>new Promise(requestAnimationFrame);
  const afterRecognition=async()=>{
    await frame();await new Promise(resolve=>setTimeout(resolve,85));await frame();
  };
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();
  const pointer=(el,type,pointerType='mouse')=>el.dispatchEvent(new PointerEvent('pointer'+type,{pointerType}));
  const hover=el=>{pointer(el,'enter');pointer(el,'move');};
  const center=el=>{
    const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];
  };
  const hit=at=>document.elementFromPoint(...at)?.closest('button');
  const first=()=>$('suggestions').firstElementChild;
  loadProject(Project.create());
  openHarmony(true);
  await Motion.settled();await frame();
  const button=first().lastElementChild,origin=center(button);
  assert(hit(origin)===button,'未对准空白工程的「插入 C」');
  hover(first());
  await frame();
  const movement=center(button)[1]-origin[1];
  report('空白工程 · 悬停「插入 C」垂直位移 '+movement.toFixed(2)+' px · 原位置命中 '+(hit(origin)?.ariaLabel||'无按钮'));
  assert(Math.abs(movement)<.5 && hit(origin)===button,'和弦预览把插入按钮移出指针范围');
  pointer(first(),'leave');
  const clean=()=>!$$('#keyboard .suggested').length && !$('chordMap').classList.contains('suggested');
  const previewing=async()=>{
    const linked=$$('#keyboard .suggested').length===3 && $$('#chordMap .inChord').length===3;
    await Promise.resolve(); // Wait for translated text, keeping the hit test and highlight checks synchronous.
    return linked && $('chordCaption').innerText.includes(I18n.t('预览'));
  };
  let checks=0,max=0;
  async function checkTargets(state){
    chordPanel.scrollTop=chordPanel.scrollHeight;
    assert(chordPanel.scrollWidth<=chordPanel.clientWidth+1,state+' 横向越界');
    for(const b of $$('#suggestions button')){
      const group=b.parentElement,at=center(b),label=b.getAttribute('aria-label');
      const test=stage=>{
        const pos=center(b),delta=Math.max(...pos.map((n,i)=>Math.abs(at[i]-n)));
        max=Math.max(max,delta);
        assert(delta<.5 && hit(at)===b,state+' '+label+' '+stage+' · 位移 '+delta+' px · 坐标 '+at);
        checks++;
      };
      test('原位');
      hover(group);test('悬停');assert(await previewing(),label+' 未联动');
      pointer(group,'leave');test('移出');assert(clean(),label+' 移出后残留');
      b.focus({preventScroll:true});test('聚焦');assert(await previewing(),label+' 聚焦未联动');
      b.blur();test('失焦');assert(clean(),label+' 失焦后残留');
    }
  }
  // Exercise all three cards in the dock, overlay and compact layouts.
  const sizes=[[1512,834],[1100,760],[851,710],[850,720],[390,844],[320,680],[1280,840]];
  for(const [w,h] of sizes){
    window.frameElement.style.width=w+'px';window.frameElement.style.height=h+'px';
    await frame();await frame();
    assert(innerWidth===w && innerHeight===h,'窗口尺寸未生效 '+w+'×'+h);
    await Promise.allSettled(chordPanel.getAnimations({subtree:true}).map(a=>a.finished));
    await checkTargets(w+'×'+h);
    // A collapsed "other interpretations" line must fit the result slot,
    // otherwise the next tap lands on Audition on short screens.
    const target=first().lastElementChild,at=center(target);
    for(const [i,symbol] of ['C','F'].entries()){
      assert(hit(at)===target && target.getAttribute('aria-label')===I18n.t('插入 '+symbol),w+' 原位未命中 '+symbol);
      hit(at).click();await afterRecognition();
      const delta=Math.max(...center(target).map((n,j)=>Math.abs(at[j]-n)));
      assert(delta<.5 && hit(at)===target,w+' 插入 '+symbol+' 后按钮偏移 '+delta+' px');
      assert(s.beat===i+1 && s.current.notes.length===(i+1)*3 && $('chordName').textContent===symbol,w+' 插入 '+symbol+' 数据不符');
      max=Math.max(max,delta);checks++;
    }
    loadProject(Project.create());await afterRecognition();
  }
  const track=s.current;
  const notes=Array.from({length:12},(_,i)=>({midiNote:60+i,startTime:i,endTime:i+1,velocity:90}));
  track.notes=notes;s.selected=new Set(notes);s.commit();await afterRecognition();
  assert(harmonyState[0]?.kind==='disjoint','选区无共同发声时间');
  await checkTargets('分离选区');
  for(const n of notes){n.startTime=0;n.endTime=1;}
  s.commit();await afterRecognition();
  assert(harmonyState[0]?.names.length===12,'多行组成音');
  await checkTargets('多行组成音');
  report(sizes.length+' 个窗口尺寸连续插入及两类选区 · '+checks+' 次命中检查 · 最大位移 '+max.toFixed(2)+' px');

  loadProject(Project.create());await afterRecognition();
  const group=first(),listen=group.firstElementChild,insert=group.lastElementChild;
  const at=center(insert),before=s.snapshot().data;
  hover(group);pointer(group,'cancel');
  assert(clean(),'取消预览后遗留高亮');
  // Some touch browsers deliver the leave before the synthetic click.
  pointer(group,'leave','touch');
  listen.dispatchEvent(new PointerEvent('click',{pointerType:'touch',bubbles:true}));
  assert(hit(at)===insert && audio.voices.size>0 && await previewing(),'触控试听');
  await new Promise(resolve=>setTimeout(resolve,750));
  assert(clean() && s.snapshot().data===before,'触控试听结束未恢复');
  report('模拟触控 · 先离开再触发试听，声音结束后还原键位');
  hover(group);hit(center(listen)).click();
  assert(audio.voices.size>0 && s.snapshot().data===before && !s.live.size && await previewing(),'试听写入工程或没有出声');
  listen.focus();insert.focus();
  assert(hit(at)===insert && previewing(),'试听切换到插入时焦点丢失');
  hit(at).click();await afterRecognition();
  assert(s.current.notes.length===3 && s.selected.size===3 && s.beat===1 && $('chordName').textContent==='C','单击没有准确插入 C');
  // A browser may re-hit-test at the same point without emitting a move.
  pointer(group,'leave');pointer(group,'enter');
  assert(clean() && $('chordOrigin').textContent===I18n.t('选区') && $('chordCaption').innerText.includes(I18n.t('组成音')),'插入后误预览下一个和弦');
  assert(first()===group && hit(at)===insert && insert.getAttribute('aria-label')===I18n.t('插入 F'),'下一建议丢失原点击目标');
  pointer(group,'move');
  assert(await previewing() && $('chordCaption').innerText.includes(I18n.t('预览 F')),'移动后应能预览新的建议');
  $('chordLength').value='2';
  hit(at).click();await afterRecognition();
  assert(s.current.notes.length===6 && s.beat===3 && $('chordName').textContent==='F','第二次原地插入');
  $('undo').click();assert(s.current.notes.length===3,'一次撤销应只撤回一个和弦');
  $('undo').click();assert(s.snapshot().data===before,'第二次撤销应还原空白工程');
  hover(first());$('hideHarmony').click();
  assert(clean() && chordPanel.hidden,'关闭后残留键位预览');
  audio.silence();
  report('试听不写入工程 · 一拍 C 后原地插入两拍 F · 两次独立撤销 · 取消与关闭清理');
};
