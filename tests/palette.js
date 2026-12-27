'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const host=window.frameElement;
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const key=(target,code,mods={},release=false)=>{
    const e=new KeyboardEvent(release?'keyup':'keydown',{bubbles:true,cancelable:true,key:code,code,...mods});
    target.dispatchEvent(e);return e.defaultPrevented;
  };
  const press=(target,code,mods={})=>{
    const result=key(target,code,mods);key(target,code,mods,true);return result;
  };
  const find=()=>$('paletteFind');
  const selected=()=>document.querySelector('#paletteList .paletteItem[aria-selected=true]');
  const chosen=()=>selected()?.dataset.action;
  const type=q=>{find().value=q;find().dispatchEvent(new Event('input',{bubbles:true}));};
  const trigger=async(mod={ctrlKey:true})=>{
    const handled=press(document.body,'KeyK',mod);await paint();
    assert(handled&&dialog.open&&find()===document.activeElement,'组合键打开搜索并聚焦');
  };
  const escape=async()=>{press(find(),'Escape');await paint();assert(!dialog.open,'Escape 关闭');};
  const pick=label=>{
    const el=$$('#menu button').find(b=>b.textContent.startsWith(I18n.t(label)));
    assert(el&&!el.disabled,'菜单命令 '+label);el.click();
  };
  const p=Project.create();p.tracks[0].notes=[{midiNote:64,startTime:0,endTime:1,velocity:84}];
  loadProject(p);await paint();
  const before=s.snapshot().data;
  const codes=['Tab','Backspace','Minus','BracketLeft','BracketRight','Equal','Backslash','Comma','Period','Semicolon','Slash',
    ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',c=>'Key'+c),...Array.from('0123456789',c=>'Digit'+c)];
  for(const [m,layout] of Project.keys.entries()){
    prefs.map=m;keyboard();
    for(const [i,note] of layout.entries()){
      const code=codes.find(c=>physicalKey(c)===note);
      assert(code,'演奏键识别 · '+note);
      const handled=key(document.body,code);
      assert(handled&&s.live.get(code)?.pitch===36+i+keyOffset()&&!dialog.open,'原演奏键 · '+m+' · '+code);
      key(document.body,code,{},true);
      assert(!s.live.has(code),'演奏松键 · '+code);
    }
    if(!layout.includes('k'))assert(!press(document.body,'KeyK')&&!dialog.open&&!s.live.size,'裸 K 保持空闲 · '+m);
  }
  prefs.map=0;keyboard();await trigger();
  assert(!s.live.has('KeyK')&&!s.running,'命令键没有发声');
  for(const [q,id] of [['混音台','mixer'],['mixer','mixer'],['hyt','mixer'],['音色 sf2','ui.bank'],['zdykjj','shortcuts'],
    ['导入 rmid','open'],['FF05','editor.lyrics'],['合并 kar','editor.midi.merge'],
    ['ctrl s','save'],['dcyp','bounce'],['量化','ui.compose'],['鼓机','ui.drums'],['节拍器','metronome']]){
    type(q);assert(chosen()===id,q+' → '+chosen()+'，预期 '+id);
    if(I18n.lang==='en')assert(!/[\u3400-\u9fff]/.test($('paletteList').textContent),'英文结果 '+q);
  }
  press(find(),'KeyK');assert(!s.live.size,'搜索框输入不弹琴');
  find().dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
  press(find(),'Enter',{isComposing:true});
  assert(dialog.open&&!s.metronome,'输入法选字不执行');
  find().dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
  type('not-a-command-41823');press(find(),'Enter');
  assert(!$('paletteEmpty').hidden&&dialog.open&&chosen()==null,'空结果不执行');
  type('复制');assert(document.querySelector('[data-action="copy"]').getAttribute('aria-disabled')==='true','空选区禁用复制');
  press(find(),'Enter');assert(dialog.open,'禁用命令不触发其他操作');
  type('');
  for(const [w,h] of [[320,680],[390,844],[844,390],[1280,840]]){
    host.style.width=w+'px';host.style.height=h+'px';await paint();
    for(const el of [dialog,$('paletteRoot'),$('paletteList'),$('paletteFooter')])
      assert(el.scrollWidth<=el.clientWidth+2,w+' 横向溢出 '+el.id+' '+el.scrollWidth+'/'+el.clientWidth);
    const rect=dialog.getBoundingClientRect();
    assert(rect.left>=0&&rect.bottom<=innerHeight&&rect.right<=innerWidth,'窗口边界 '+w);
    const list=$('paletteList');
    const count=$$('#paletteList [aria-disabled=false]').length;
    for(let n=0;n<Math.min(count-1,17);n++)press(find(),'ArrowDown');
    assert(selected()&&$(find().getAttribute('aria-activedescendant'))===selected(),'ARIA 选中项');
    const a=selected().getBoundingClientRect(),b=list.getBoundingClientRect();
    assert(a.top>=b.top-2&&a.bottom<=b.bottom+2,w+' 方向键保持可见 '+[a.top,a.bottom,b.top,b.bottom]);
    press(find(),'ArrowUp');assert(chosen(),'向上移动');
    type('');
  }
  await escape();
  assert(s.snapshot().data===before,'查询和取消不修改工程');
  report('两套演奏映射逐键按放 · Ctrl + K · 中英文、首字母、同义词、快捷键 · 输入法与窄屏焦点');
  await trigger({metaKey:true});type('metronome');press(find(),'Enter');await paint();
  assert(!dialog.open&&s.metronome&&!s.running,'执行且不误触播放');
  $('project').click();pick('命令搜索…');await paint();
  assert(chosen()==='metronome','最近命令置顶');
  selected().click();await paint();
  assert(!dialog.open&&!s.metronome,'鼠标命令执行');
  $('actions').click();pick('命令搜索…');await paint();type('工程菜单');press(find(),'Enter');await paint();
  assert(!dialog.open&&!menu.hidden&&menu.classList.contains('projectMenu'),'搜索打开工程菜单');
  flyouts.close();
  s.selected=new Set(s.current.notes);s.change('selection');await paint();
  await trigger();type('copy');press(find(),'Enter');await paint();
  assert(!dialog.open&&s.clipboard.length===1,'选区启用复制');
  await trigger();type('MIDI 导出');assert(chosen()==='midi','多词搜索');
  press(find(),'Enter');await paint();assert(dialog.open&&$('smfExport'),'命令转入 MIDI 窗口');$('smfCancel').click();await paint();
  report('⌘ + K · 菜单入口和命令执行 · 最近使用 · 当前选区与原生对话框');
  const commands=EditorCommands.table(),editor=EditorCommands.table(false);
  assert(editor.length>=50&&new Set(commands.map(r=>r.id)).size===commands.length,'命令数量和唯一性 '+editor.length);
  const lookup=PaletteSearch.index(Shortcuts.list(true));
  const unavailable=commands.find(r=>r.id==='editor.encoding');
  assert(unavailable&&!unavailable.enabled,'无旧编码时禁止转换');
  for(const r of commands){
    if(r.id==='palette')continue;
    assert(r.zh&&r.en&&!/[\u3400-\u9fff]/.test(r.en),'缺英文 '+r.id+' '+r.en);
    for(const q of [r.zh,r.en])assert(PaletteSearch.search(lookup,q).some(c=>c.id===r.id),'找不到 '+r.id+' '+q);
  }
  for(const [query,view] of [['分轨','parts'],['Track lanes','parts'],['片段','clips'],['分轨','parts'],['合轨','roll'],['Overlay view','roll']]){
    await trigger();type(query);assert(chosen()==='ui.'+view,query+' 意外选择 '+chosen());
    press(find(),'Enter');await paint();await Motion.settled();
    assert(!dialog.open&&Arrangement.mode()===view,'切换到 '+view+' 实际为 '+Arrangement.mode());
  }
  for(const [query,kind,n] of [['弯音','bend'],['pitch bend','bend'],['音量曲线','cc',7],
    ['CC 11','cc',11],['cc#19','cc',19],['CC 000','cc',0],['控制器 127','cc',127],['ＣＣ７４','cc',74]]){
    const before=s.snapshot().data;
    await trigger();type(query);press(find(),'Enter');await paint();await Motion.settled();
    assert(!dialog.open&&roll.lane&&Lanes.active.type===kind&&Lanes.active.number===n,query+' → '+JSON.stringify(Lanes.active));
    assert(s.snapshot().data===before,'打开控制器不得改变工程');
  }
  await trigger();type('CC 128');assert(!selected(),'无效编号不得触发其他命令');
  type('CC -1');assert(!selected(),'负编号不得改选其他控制器');
  type('CC 7.5');assert(!selected(),'小数编号不得改选其他控制器');
  for(let n=0;n<128;n++){
    const target=EditorCommands.controller(lookup,'CC '+n)?.[0];
    assert(target?.enabled&&(target.id==='editor.lane.cc'+n||target.id==='editor.lane.cc'&&target.number===n),'CC '+n);
    if(I18n.lang==='en')assert(!/[\u3400-\u9fff]/.test(target.label),'CC '+n+' · '+target.label);
  }
  press(find(),'Escape');await paint();
  report('弯音与 CC 0–127 · 有效编号直达 · 无效编号不触发 · 工程不变');
  await trigger();type('MIDI 导入检查');assert(chosen()==='editor.midi.inspect','检查 MIDI 内容');
  press(find(),'Enter');await paint();assert($('midiReview'),'检查面板');$('miClose').click();await paint();
  report(lookup.length+' 条命令名称与双语搜索 · 三视图连续切换 · MIDI 导入检查');
  Shortcuts.open();await paint();
  const capture=document.querySelector('[data-bind="palette"]');
  assert(capture,'快捷键设置中可见命令搜索');capture.click();
  press(capture,'KeyK',{ctrlKey:true,shiftKey:true});$('shortcutSave').click();await paint();
  assert(Shortcuts.match({code:'KeyK',ctrlKey:true,shiftKey:true})==='palette','重绑搜索快捷键');
  press(document.body,'KeyK',{ctrlKey:true});assert(!dialog.open&&!s.live.size,'旧按键释放');
  await trigger({ctrlKey:true,shiftKey:true});await escape();
  Shortcuts.open();$('shortcutReset').click();$('shortcutSave').click();await paint();
  assert(Shortcuts.match({code:'KeyK',ctrlKey:true})==='palette','恢复默认');
  assert(s.snapshot().data===before,'命令操作保持原工程');
  report('自定义搜索快捷键 · 解除旧键 · 恢复默认 · 工程不变');
  key(document.body,'KeyZ');
  s.noteOn('pointer:8',70);
  key(document.body,'Space');
  assert(s.live.has('KeyZ')&&s.live.has('pointer:8')&&s.pedals.has('space'),'演奏键和踏板');
  press(document.body,'F2');await paint();
  assert(KeyNavigation.active&&!s.live.has('KeyZ')&&s.live.has('pointer:8')&&!s.pedals.has('space'),'仅松开电脑键盘');
  s.noteOff('pointer:8');key(document.body,'KeyZ',{},true);key(document.body,'Space',{},true);
  const owner=$('viewMode');
  assert(!press(owner,'Enter')&&!press(owner,'Tab')&&!press(owner,'Space')&&!s.running&&!s.live.size,'导航不触发播放或弹琴');
  const bed=$('keyboard'),note=()=>bed.querySelector('[tabindex="0"]');
  assert(note()&&bed.querySelectorAll('[tabindex="0"]').length===1,'单一钢琴焦点');
  note().focus();const n=+note().dataset.pitch;
  assert(press(note(),'ArrowRight')&&+note().dataset.pitch===n+1&&document.activeElement===note(),'钢琴移动');
  key(note(),'Space');assert(s.live.get('nav:Space')?.pitch===n+1&&!s.pedals.has('space'),'空格弹奏焦点音');
  key(note(),'Space',{},true);assert(!s.live.size,'松开导航音符');
  const mute=()=>$('tracks').querySelector('.current [data-track="mute"]');
  mute().focus();mute().click();await paint();
  assert(mute().getAttribute('aria-pressed')==='true'&&mute()===document.activeElement,'重新绘制音轨后保持静音焦点');
  mute().click();await paint();assert(!s.current.mute,'还原静音');
  press(mute(),'F2');await paint();
  assert(!KeyNavigation.active&&!note()&&bed.querySelector('span').textContent==='Tab','还原映射键');
  assert(key(document.body,'Tab')&&s.live.has('Tab'),'原 Tab 演奏键');
  key(document.body,'Tab',{},true);
  assert(s.snapshot().data===before,'导航不改工程');
  report('F2 · 导航、虚拟琴键、踏板、原有 Tab 映射和音轨焦点');
};
