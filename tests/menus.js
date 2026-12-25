'use strict';

// Runs only in the throwaway tests/workflow.html iframe. Use production
// controls and the real demo. Keep preferences and the file chooser local.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const paint=async()=>{await frame();await frame();};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const host=window.frameElement,originalSize=[host.style.width,host.style.height];
  const project=$('project'),save=$('save'),quick=$('quick'),tones=$('toneMenu');
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();await paint();
  const storage=Object.getOwnPropertyDescriptor(window,'localStorage'),values=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)
  }});
  let openRequests=0;
  const intercept=e=>{e.preventDefault();openRequests++;};
  $('file').addEventListener('click',intercept,true);
  const controls=root=>[...root.querySelectorAll('button')].filter(b=>!b.hidden && b.getClientRects().length);
  const matches=(b,name)=>b.textContent.trim().startsWith(I18n.t(name))||b.getAttribute('aria-label')===I18n.t(name);
  const find=(root,name)=>{
    const b=controls(root).find(item=>matches(item,name));
    assert(b && !b.disabled,'缺少可用的「'+name+'」');
    return b;
  };
  const marked=(b,selector)=>b.closest(selector)||b.querySelector(selector);
  const groups=root=>[...root.querySelectorAll('.menuGroup')].filter(g=>g.getClientRects().length);
  const key=(el,code)=>el.dispatchEvent(new KeyboardEvent('keydown',{code,key:code,bubbles:true,cancelable:true}));
  const pointer=(el,type,kind='touch')=>{
    const r=el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointer'+type,{pointerId:4,pointerType:kind,isPrimary:true,
      clientX:r.left+r.width/2,clientY:r.top+r.height/2,button:0,buttons:type==='down'?1:0,
      bubbles:type==='down'||type==='up',cancelable:true}));
  };
  const tap=(el,kind='touch')=>{
    pointer(el,'down',kind);pointer(el,'up',kind);
    // Synthetic pointer events do not dispatch the browser's compatibility click.
    el.click();
  };
  const outside=()=>tap(document.body);
  const visible=el=>!!el && !el.hidden && !!el.getClientRects().length && getComputedStyle(el).visibility==='visible';
  const state=()=>[s.snapshot().data,s.active,s.documentRef.song].join('|');
  const assertClosed=why=>{
    assert(menu.hidden && tones.hidden && quick.hidden && !dialog.open,why+' · 残留弹层');
    assert(project.getAttribute('aria-expanded')!=='true' && save.getAttribute('aria-expanded')!=='true',why+' · 开关状态未还原');
  };
  function projectMenu(){
    assert(!menu.hidden && quick.hidden && tones.hidden && project.getAttribute('aria-expanded')==='true','工程名未打开菜单');
    const buttons=controls(menu);
    assert(buttons.length>=2 && matches(buttons[0],'新建工程') && matches(buttons[1],'打开文件…'),'新建工程和打开文件应位于最前');
    assert(groups(menu).length>=2,'工程菜单缺少分组');
    const toggle=find(menu,'启动时优先恢复草稿');
    assert(marked(toggle,'.menuSwitch') && toggle.getAttribute('role')==='menuitemcheckbox' &&
      toggle.getAttribute('aria-checked')===String(Catalog.resume()),'启动偏好开关未反映实际状态');
    return buttons;
  }
  async function size(width,height){
    host.style.width=width+'px';host.style.height=height+'px';
    await paint();
    assert(innerWidth===width && innerHeight===height,'测试视口未调整到 '+width+' × '+height);
  }
  // Hit-test where a tap would land. A scrollable menu may legitimately be
  // taller than the available space. Bring only the requested item into view.
  async function hit(button,root,label){
    if(root){
      const a=root.getBoundingClientRect(),b=button.getBoundingClientRect();
      if(b.bottom>a.bottom || b.top<a.top)root.scrollTop+=b.top-a.top-(a.height-b.height)/2;
    }
    await paint();
    const r=button.getBoundingClientRect(),target=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    assert(r.width>0 && r.height>0 && target && button.contains(target),label+' · 触点被遮挡');
    return target;
  }
  async function keyboard(){
    const oct=prefs.oct;
    project.focus();key(project,'ArrowDown');await paint();
    const entries=projectMenu();
    const enabled=entries.filter(b=>!b.disabled);
    assert(document.activeElement===enabled[0],'向下键进入首个可用操作');
    const disabled=entries.find((b,i)=>b.disabled && i>0 && i<entries.length-1);
    // The amount of saved work varies by browser. If no real item is disabled
    // in this fixture, disable a middle entry only for this traversal.
    const probe=disabled||enabled[Math.floor(enabled.length/2)];
    if(!disabled)probe.disabled=true;
    const stops=entries.filter(b=>!b.disabled);
    for(const b of stops.slice(1)){
      key(document.activeElement,'ArrowDown');
      assert(document.activeElement===b,'向下越过不可用项 · '+b.textContent.trim());
    }
    for(const b of stops.slice(0,-1).reverse()){
      key(document.activeElement,'ArrowUp');
      assert(document.activeElement===b,'向上越过不可用项 · '+b.textContent.trim());
    }
    key(document.activeElement,'End');assert(document.activeElement===stops.at(-1),'End 到最后一项');
    key(document.activeElement,'Home');assert(document.activeElement===stops[0],'Home 到第一项');
    if(!disabled)probe.disabled=false;
    key(document.activeElement,'Escape');
    assertClosed('Esc');
    assert(document.activeElement===project && prefs.oct===oct && !s.live.size,'Esc 返回工程名，方向键不调整八度');
  }
  async function primary(){
    assert(s.documentRef.song==='rhythm' && s.owners.size>0,'需要 rhythm 示例');
    const before=state(),history=s.undoList.length;
    tap($('title'),'mouse');projectMenu();
    tap(project,'mouse');assertClosed('再点工程名');
    tap(project);projectMenu();outside();assertClosed('外部触控');
    await keyboard();
    tap(project);const [,open]=projectMenu();
    tap(open);assertClosed('文件选择');
    assert(openRequests===1 && state()===before,'打开文件应仅触发一次选择器，不改当前工程');
    tap(project);
    tap(find(menu,'重命名'));await paint();
    assert(menu.hidden && dialog.open && $('ask').elements.namedItem('name').value===s.p.title,'重命名对话框');
    $('cancel').click();assertClosed('取消改名');
    for(const next of [true,false]){
      tap(project);projectMenu();
      tap(find(menu,'启动时优先恢复草稿'));await paint();
      assert(Catalog.resume()===next,'启动偏好未切换');
      if(!menu.hidden)outside();
    }
    assert(state()===before && s.undoList.length===history,'浏览菜单修改了工程或历史');
    tap(project);tap(projectMenu()[0]);await paint();
    assertClosed('新建工程');
    assert(!s.documentRef.song && !s.owners.size && s.p.tracks.length===1 && s.undoList.length===history+1,'未创建独立空白工程');
    tap(project);projectMenu();outside();
    $('undo').click();await paint();
    assert(state()===before && s.undoList.length===history,'撤销新建未恢复示例、音轨或工程内容');
    tap(project);projectMenu();outside();assertClosed('撤销后再次进入');
    report('工程名点击与触控 · 文件选择拦截 · 启动偏好 · 新建、撤销和重入 · 键盘跳过禁用项、Home / End / Esc');
  }
  async function destinations(){
    const before=state();
    tap($('catalog'));await paint();
    const collection=$('collection');
    assert(dialog.open && visible(collection),'曲库未打开');
    assert(!controls(dialog).some(b=>[b.textContent,b.title,b.getAttribute('aria-label')].some(v=>/^(?:新建(?:空白)?(?:工程)?|New(?: Blank)?(?: Project)?)$/.test(v?.trim()))),
      '曲库不应出现新建入口');
    $('close').click();await paint();
    tap(save);assert(!quick.hidden && menu.hidden && groups(quick).length>=2,'保存菜单未分组');
    tap(save);assertClosed('重复触控保存');
    tap(save);tap(project);projectMenu();
    tap(save);assert(menu.hidden && !quick.hidden && project.getAttribute('aria-expanded')!=='true','保存与工程菜单应互斥');
    tap(find(quick,'MIDI 导出设置…'));await paint();
    assert(dialog.open && $('smfExport') && quick.hidden,'保存菜单进入 MIDI 设置');
    $('smfCancel').click();
    tap(save);tap(find(quick,'导出音频…'));await paint();
    assert(dialog.open && $('bounceForm') && quick.hidden,'保存菜单进入音频导出');
    $('bounceCancel').click();await paint();
    const more=$('tracks').firstElementChild.querySelector('[data-track=more]');
    more.click();
    const remove=find(menu,'删除音轨');
    assert(marked(remove,'.menuDanger'),'删除音轨缺少危险操作样式');
    tap(remove);assert(dialog.open && $('cancel'),'删除音轨缺少确认步骤');
    $('cancel').click();await paint();
    assert(state()===before,'取消保存、导出或删除后工程被修改');
    $('record').click();await paint();
    assert(s.recording,'录制未开始');
    for(const b of [project,$('new'),$('open'),$('catalog')].filter(Boolean)){
      tap(b);
      if(b===project && !b.disabled)key(project,'ArrowDown');
      await frame();
      assertClosed('录制时 '+b.id);
      assert(s.recording && s.documentRef.song==='rhythm' && openRequests===1,'录制时切换了工程或打开文件');
    }
    $('stop').click();await paint();
    assert(!s.recording && state()===before,'无输入录制后工程发生变化');
    tap(project);projectMenu();outside();
    report('曲库无新建入口 · 保存与工程菜单互斥 · 导出设置 · 危险操作取消 · 录制保护与停止后恢复');
  }
  async function routes(){
    for(const button of [save,$('editNotes'),$('actions'),$('take')]){
      const panel=button===save?quick:menu;
      button.focus();key(button,'ArrowUp');
      const enabled=controls(panel).filter(b=>!b.disabled);
      assert(!panel.hidden && enabled.length>1 && document.activeElement===enabled.at(-1),button.id+' · 向上键打开末项');
      assert(groups(panel).length>=2,button.id+' · 缺少分组');
      key(document.activeElement,'Home');assert(document.activeElement===enabled[0],button.id+' · Home');
      key(document.activeElement,'Escape');
      assertClosed(button.id);
      assert(document.activeElement===button,button.id+' · Esc 未返回入口');
    }
    pointer(save,'enter','touch');await wait(165);
    assertClosed('触摸经过不得触发悬浮菜单');
    pointer(save,'enter','mouse');await wait(165);
    assert(visible(quick) && quick.dataset.type==='save','鼠标悬停应打开保存菜单');
    pointer(save,'leave','mouse');pointer(quick,'enter','mouse');await wait(245);
    assert(visible(quick),'移动到菜单时不应关闭');
    pointer(quick,'leave','mouse');await wait(275);
    assertClosed('鼠标离开');
    // Selecting the first demo note is enough to expose the preset submenu.
    const note=s.current.notes[0];
    s.selected=new Set([note]);invalidate('selection');await paint();
    tap($('actions'));await paint();
    const change=find(menu,'改变音色');
    pointer(change,'enter','mouse');await paint();
    bounds(tones,'音色子菜单');
    assert(tones.querySelector('[data-patch]') && !menu.hidden,'音色子菜单没有可选乐器');
    outside();assertClosed('关闭两层菜单');
    tap($('actions'));tap(find(menu,'改变音色'));await paint();
    assert(dialog.open && $('presets') && tones.hidden,'触控改变音色应进入完整预设窗口');
    $('close').click();s.selected.clear();invalidate('selection');await paint();
    tap($('mix'));await Motion.settled();tap($('mixCC'));await paint();
    bounds(menu,'混音台自动化');outside();$('closeMix').click();await Motion.settled();
    tap($('clipView'));await Motion.settled();tap($('clipMore'));await paint();
    bounds(menu,'片段');outside();$('clipNotes').click();await Motion.settled();
    report('保存、音符、编辑和录音菜单键盘入口 · 鼠标跨区悬停 · 触控选音 · 两层菜单、混音台与片段');
  }
  function bounds(panel,label){
    assert(visible(panel),label+'未打开');
    const r=panel.getBoundingClientRect(),buttons=controls(panel);
    assert(buttons.length,label+'缺少可用内容');
    const pos=[r.left,r.top,r.right,r.bottom].map(Math.round).join(',');
    assert(r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1,label+'超出窗口 '+pos);
    assert(panel.scrollWidth<=panel.clientWidth+1,label+'横向溢出 '+panel.scrollWidth+'/'+panel.clientWidth);
    for(const b of buttons){
      const box=b.getBoundingClientRect();
      assert(box.left>=r.left-1 && box.right<=r.right+1 && box.width>0 && box.height>0,label+'按钮超出菜单 '+b.textContent.trim());
    }
    if(panel.scrollHeight>panel.clientHeight+1){
      const prev=panel.scrollTop;
      assert(['auto','scroll','overlay'].includes(getComputedStyle(panel).overflowY),label+'内容过高但不能滚动');
      panel.scrollTop=panel.scrollHeight;
      assert(buttons.at(-1).getBoundingClientRect().bottom<=r.bottom+2,label+'末项无法滚入视口');
      panel.scrollTop=prev;
    }
  }
  async function layouts(){
    const p=sampleProject();
    p.title='带有长名称的多轨工程 · KeyMidi SF2 / Session 04';
    p.sections=[{name:'超长段落标题 · Sample Session 04 / Reprise',start:0,end:4},{name:'尾声',start:4,end:16}];
    loadProject(p);await paint();
    const before=state(),problems=[];
    let panels=0;
    const sizes=[[320,568],[360,640],[390,844],[445,740],[568,320],[700,800],[701,800],
      [850,650],[900,700],[901,700],[1024,768],[1280,800],[1321,780],[1440,900]];
    for(const [width,height] of sizes){
      await size(width,height);
      const more=$('tracks').firstElementChild.querySelector('[data-track=more]');
      const cases=[[project,menu],[save,quick],[$('take'),menu],[$('grid'),quick],[$('click'),quick],
        [$('actions'),menu],[$('editNotes'),menu],[$('laneMenu'),menu],[$('sectionJump'),menu],[more,menu]];
      for(const [button,panel] of cases){
        const name=button.id||'track',where=width+'×'+height+' · '+name;
        // Compact layouts intentionally hide some secondary triggers.
        if(!visible(button) && button!==project && button!==save)continue;
        try{
          if(button===project || button===save)await hit(button,null,where);
          if(button===$('click'))button.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
          else tap(button);
          await frame();bounds(panel,where);panels++;
          if(button===project || button===save){
            const options=button===project?projectMenu():controls(quick);
            assert(groups(panel).length>=2,where+' · 缺少分组');
            const first=options.find(b=>!b.disabled),last=options.filter(b=>!b.disabled).at(-1);
            if(button===project){
              assert(first.getBoundingClientRect().top>=panel.getBoundingClientRect().top-1,where+' · 重新进入后首项不可见');
              await hit(options[1],panel,where+'打开文件');
            }
            await hit(first,panel,where+'首项');
            await hit(last,panel,where+'末项');
          }
          outside();assertClosed(where);
        }catch(error){
          problems.push(where+' · '+error.message);
          flyouts.close();
        }
      }
    }
    assert(state()===before && !s.running,'检查菜单布局改写了内容');
    report(sizes.length+' 种视口 · '+panels+' 个弹层 · 320–1440 px · 横竖屏边界、首末项触点和滚动可达性');
    if(problems.length){report(problems.join('\n'));throw Error(problems.length+' 个菜单布局问题');}
  }
  try{
    if(document.documentElement.lang==='en' && $('language')){$('language').click();await paint();}
    await primary();
    await destinations();
    await routes();
    await layouts();
  }finally{
    if(s.running)s.stop();
    s.allOff();audio.silence();flyouts.close();
    if(dialog.open)dialog.close();
    $('file').removeEventListener('click',intercept,true);
    Object.defineProperty(window,'localStorage',storage);
    [host.style.width,host.style.height]=originalSize;
  }
};
