'use strict';

I18n.add({
  '键盘导航':'Keyboard navigation','关闭键盘导航':'Exit keyboard navigation',
  '导航中':'Navigate','回到电脑键盘演奏':'Play using the computer keyboard',
  '键盘导航已开启。Tab 移动，回车确认。':'Navigation on. Move with Tab and select with Enter.',
  '键盘导航已关闭。可用电脑键盘演奏。':'Navigation off. Play using the computer keyboard.',
  '左右键选音，按住空格试奏':'Choose a note with the arrow keys and hold Space to play',
  '按 Ctrl K 或 ⌘ K 搜索命令。按 F2 在弹琴和键盘导航之间切换。导航时用 Tab 移动、回车确认。在钢琴上用左右键选音，按住空格试奏。':
    'Press Ctrl K or ⌘ K to search commands. F2 switches between playing and keyboard navigation. Navigate with Tab and activate with Enter. On the piano, move left or right and hold Space to play.'
});

// The original keyboard has a playable Tab key. Keep it intact until the
// player explicitly opts in, including when coming from the address bar.
const KeyNavigation=(()=>{
  const gate=$('navAccess'),bed=$('keyboard'),mapping=$('mapping');
  const name='键盘导航',id='navigation',hint='左右键选音，按住空格试奏';
  const held=new Set();
  let active=false,pitch=60;
  function sync(){
    gate.firstElementChild.textContent=I18n.t(active?'关闭键盘导航':name);
    gate.lastElementChild.textContent=Shortcuts.shortcut(id);
    gate.lastElementChild.hidden=!gate.lastElementChild.textContent;
    gate.setAttribute('aria-pressed',String(active));
    mapping.querySelector('span').textContent=I18n.t(active?'导航中':prefs.map?'映射二':'映射一');
    if(active)bed.setAttribute('aria-description',I18n.t(hint));
    else bed.removeAttribute('aria-description');
  }
  function syncKeys(){
    sync();
    let nearest;
    for(const key of bed.children){
      key.tabIndex=-1;
      const n=+key.dataset.pitch,valid=!key.disabled;
      const label=key.querySelector('span');
      if(label.dataset.play==null)label.dataset.play=label.textContent;
      const note=valid?Project.noteName(n):'—';
      label.textContent=active?note.replace(/-?\d+$/,'').replace('#','♯'):label.dataset.play;
      key.setAttribute('aria-label',active?note:note+' · '+Project.keys[prefs.map][+key.dataset.index]);
      if(valid&&(!nearest||Math.abs(n-pitch)<Math.abs(+nearest.dataset.pitch-pitch)))nearest=key;
    }
    if(active&&nearest)nearest.tabIndex=0;
  }
  function release(code){
    if(held.delete(code))s.noteOff('nav:'+code);
  }
  function toggle(){
    active=!active;
    if(active){
      // Release only computer keys. Pointer, MIDI and locked sustain stay live.
      for(const code of [...s.live.keys()])if(typeof code==='string'&&physicalKey(code))s.noteOff(code);
      if(s.pedals.has('space'))s.sustain('space',false);
    }
    for(const code of held)release(code);
    document.body.classList.toggle('keyNavigation',active);
    syncKeys();
    const owner=document.activeElement;
    if(active&&(owner===gate||owner===document.body||owner.closest('#menu,#quick,#toneMenu'))){
      const target=[$('project'),$('play'),$('expand')].find(el=>el?.offsetWidth&&!el.disabled);
      target?.focus({preventScroll:true});
    }else if(!active&&(owner===gate||bed.contains(owner)))owner.blur();
    toast(active?'键盘导航已开启。Tab 移动，回车确认。':'键盘导航已关闭。可用电脑键盘演奏。');
    Motion.reveal?.(mapping);
  }
  function native(e){
    const code=e.code;
    if(e.metaKey||e.ctrlKey||e.altKey)return false;
    if(e.target===gate&&['Enter','Space','Tab'].includes(code))return true;
    if(!active)return false;
    // Let native controls (including sliders, summary and select) implement
    // navigation. No arrow gesture should accidentally move selected notes.
    if(['Tab','Space','Enter','NumpadEnter','Home','End','PageUp','PageDown'].includes(code)||code.startsWith('Arrow'))return true;
    return !!physicalKey(code);
  }
  bed.addEventListener('keydown',e=>{
    if(!active||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
    const key=e.target.closest('.key');
    if(!key)return;
    const code=e.code;
    if(['Enter','NumpadEnter','Space'].includes(code)){
      e.preventDefault();
      if(!held.has(code)&&!e.repeat){
        held.add(code);s.noteOn('nav:'+code,+key.dataset.pitch);
      }
      return;
    }
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(code))return;
    e.preventDefault();
    const keys=[...bed.querySelectorAll('.key:enabled')],at=keys.indexOf(key);
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:12,ArrowDown:-12,Home:-128,End:128}[code];
    const next=keys[bound(at+delta,0,keys.length-1)];
    if(next&&next!==key){
      pitch=+next.dataset.pitch;
      key.tabIndex=-1;next.tabIndex=0;next.focus({preventScroll:true});
      next.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    }
  });
  document.addEventListener('keyup',e=>release(e.code),true);
  window.addEventListener('blur',()=>held.clear());
  gate.onclick=toggle;
  actionIcons.set(name,'keyboard');
  Shortcuts.register({id,label:name,group:'工作区',key:'F2',optionalDefault:true,
    run:toggle,recording:true,icon:'keyboard',initials:'jpdh dh',search:'无障碍 键盘模式 切换演奏 Tab 导航 辅助 tab focus keys accessible navigation'});
  const entry=()=>[name,toggle,active?'✓':Shortcuts.shortcut(id)];
  sync();
  return {get active(){return active;},sync,syncKeys,native,entry};
})();
