'use strict';

I18n.add({
  '自定义快捷键…':'Customize shortcuts…','自定义快捷键':'Customize shortcuts','搜索命令或按键':'Search actions or keys',
  '快捷键已保留':'Reserved key','快捷键冲突':'Shortcut conflict','重复或无效的命令':'Duplicate or invalid command',
  '请按组合键，Esc 取消。':'Press a shortcut. Esc cancels.','点按右侧按键即可更改。演奏、延音和方向键保留。':'Select a shortcut to change it. Playing keys, sustain and arrows are reserved.',
  '该按键已保留，请换一个组合键。':'That key is reserved. Try a different combination.',
  '清除绑定':'Clear shortcut','未绑定':'Unassigned','按下新键…':'Press keys…','修饰键':'Modifier','主键':'Key',
  '已恢复默认，点保存后生效。':'Defaults restored. Save to apply.',
  '快捷键已保存':'Shortcuts saved','浏览器限制存储，快捷键仅本次生效':'Shortcuts apply for this session. Browser storage is unavailable.',
  '下文使用默认快捷键。':'This guide shows the default shortcuts.',
  '播放与录制':'Transport','工程文件':'Project files','音符与片段':'Notes and clips','工作区':'Workspace',
  '恢复默认':'Reset all','设定':'Set','无修饰键':'No modifier','按键冲突':'Already in use',
  '播放 / 暂停':'Play / Pause','回到开头':'Go to start','取消待播放':'Cancel pending play',
  '播放':'Play','暂停':'Pause','录制 / 完成录制':'Record / finish','节拍器':'Metronome',
  '释放所有声音':'All notes off','循环回放':'Loop playback','删除选中内容':'Delete selection',
  '选中全部':'Select all','重复所选内容':'Duplicate selection','编辑视图':'Arrange view','演奏视图':'Perform view',
  '显示或收起混音台':'Toggle mixer','显示或收起控制台':'Toggle console','全屏编辑':'Expand editor',
  '向后重复一次':'Repeat once','循环试听选中的片段':'Loop selected clips','置空后可重新分配此键。':'Clear the existing shortcut to reassign it.',
  '没有相符的命令':'No matching actions','已编辑':'Changed','保存快捷键':'Save shortcuts','当前命令':'Current action'
});

// One registry serves keyboard dispatch, contextual clip actions, visible
// hints and command search. Commands never dispatch synthetic key events.
const Shortcuts=(()=>{
  actionIcons.set('自定义快捷键…','piano');
  const t=I18n.t,storage='keymidi.sf2.shortcuts.v1',commands=new Map(),keys=new ShortcutBindings();
  const mac=/Mac|iPhone|iPad|iPod/.test(navigator.platform);
  const display=key=>ShortcutBindings.display(key,mac);
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(storage))||{};}catch{}
  function register(command){
    if(!command || typeof command.run!=='function' || !command.label)throw Error('重复或无效的命令');
    const {id,key='',aliases=[]}=command;
    // An optional new default must respect an older user-assigned binding.
    // Keep both the existing override and all unrelated preferences intact.
    if(command.optionalDefault&&key&&!Object.hasOwn(saved,id)&&(keys.byKey.has(key)||Object.values(saved).includes(key)))
      saved={...saved,[id]:''};
    keys.register(id,key,aliases);
    commands.set(id,{group:'工作区',...command});
    keys.apply(saved);
  }
  const click=id=>()=>$(id).click();
  const selection=()=>!!s.selected.size;
  for(const [group,entries] of [
    ['播放与录制',[
      ['play','播放 / 暂停','Enter',click('play'),null,true],['stop','停止并归位','',click('stop'),null,true],
      ['home','回到开头','Home',click('home')],['record','录制 / 完成录制','',click('record'),null,true],
      ['loop','循环回放','',click('loop')],['metronome','节拍器','',click('click'),null,true],
      ['panic','释放所有声音','',click('panic'),null,true]
    ]],
    ['音符与片段',[
      ['undo','撤销','Mod+KeyZ',()=>s.history(),()=>!!s.undoList.length],
      ['redo','重做','Mod+Shift+KeyZ',()=>s.history(true),()=>!!s.redoList.length],
      ['selectAll','选中全部','Mod+KeyA',()=>s.selectAll()],
      ['copy','复制','Mod+KeyC',()=>s.copy(),selection],['cut','剪切','Mod+KeyX',()=>s.copy(true),selection],
      ['paste','粘贴','Mod+KeyV',()=>s.paste(),()=>!!s.clipboard.length],
      ['duplicate','重复所选内容','Mod+KeyD',()=>duplicate(),selection],
      ['cycle','循环选区','Mod+KeyL',()=>loopSelection(),selection],
      ['delete','删除选中内容','Delete',()=>s.remove(),selection]
    ]],
    ['工程文件',[
      ['open','打开文件…','Mod+KeyO',click('open')],['save','保存工程 JSON','Mod+KeyS',()=>download()],
      ['localSave','保存本地版本…','',()=>LocalProjects.saveDialog()],['shelf','本地工程库…','',()=>LocalProjects.open()],
      ['portable','便携工程包…','',()=>Portable.open()],['midi','MIDI 导出设置…','',()=>midiExport()],
      ['bounce','导出音频…','',()=>Bounce.open()]
    ]],
    ['工作区',[
      ['arrange','编辑视图','',click('arrangeView')],['perform','演奏视图','',click('performView')],
      ['mixer','显示或收起混音台','',()=>Mixer.open($('mixer').hidden)],['console','显示或收起控制台','',click('rack')],
      ['expand','全屏编辑','',click('expand')],['fit','适应工程范围','',click('fit')],
      ['shortcuts','自定义快捷键…','',()=>open()],['help','使用说明与快捷键','',click('help')]
    ]]
  ])for(const [id,label,key,run,enabled,recording] of entries)
    register({id,label,key,run,group,enabled,recording,aliases:id==='redo'?['Mod+KeyY']:[]});
  const shortcut=id=>display(keys.current.get(id));
  const match=e=>keys.match(e);
  const text=value=>t(typeof value==='function'?value():value);
  function resolve(id){
    const c=commands.get(id);
    if(!c)return null;
    const context=Arrangement.action?.(id);
    const ok=context?.enabled??(typeof c.enabled==='function'?c.enabled():c.enabled!==false);
    return {run:context?.run||c.run,enabled:!!ok && (!s.recording||!!c.recording) && !roll.down && !trackDrag};
  }
  function list(metadata=false){
    const raw=value=>typeof value==='function'?value():value;
    return [...commands.values()].map(c=>{
      const label=raw(c.label),group=raw(c.group);
      const item={id:c.id,label:t(label),group:t(group),shortcut:shortcut(c.id),enabled:resolve(c.id).enabled};
      if(metadata)Object.assign(item,{original:label,english:I18n.en(label),originalGroup:group,englishGroup:I18n.en(group),
        search:c.search||'',initials:c.initials||'',icon:c.icon});
      if(metadata&&typeof EditorCommands!=='undefined')EditorCommands.enrich(item);
      return item;
    });
  }
  function run(id,...args){
    const command=resolve(id);
    if(!command?.enabled || dialog.open)return false;
    flyouts.close();command.run(...args);return true;
  }
  function handle(e){
    if(e.defaultPrevented || e.isComposing || dialog.open || e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return false;
    const id=match(e);
    if(!id)return false;
    e.preventDefault();
    if(!e.repeat)run(id);
    return true;
  }
  const hints=new Map([...keys.defaults].filter(([,key])=>key).map(([id,key])=>[ShortcutBindings.display(key,true),id]));
  function hint(original){
    const id=hints.get(original);
    return id?shortcut(id):original;
  }
  const tip=(label,id)=>t(label)+(shortcut(id)?'  '+shortcut(id):'');
  function syncTips(){
    if(typeof KeyNavigation!=='undefined')KeyNavigation.sync();
    for(const [el,id,label] of [
      ['home','home','回到开头'],['undo','undo','撤销'],['redo','redo','重做'],
      ['clipRepeat','duplicate','向后重复一次'],['clipCycle','cycle','循环试听选中的片段']
    ]){
      const b=$(el);b.title=tip(label,id);b.setAttribute('aria-label',b.title);
    }
  }
  function persist(next){
    if(!keys.set(next))return false;
    saved=keys.changed();syncTips();invalidate('transport');
    try{localStorage.setItem(storage,JSON.stringify(saved));return true;}catch{return false;}
  }
  function open(){
    if(s.recording)return toast('请先结束录制');
    modal('自定义快捷键','<div id="shortcutPane"><input id="shortcutFind" type="search" placeholder="搜索命令或按键" aria-label="搜索命令或按键">'+
      '<div id="shortcutRows"></div><div id="shortcutEntry" hidden><select id="shortcutMod" aria-label="修饰键"></select>'+
      '<select id="shortcutCode" aria-label="主键"></select><button id="shortcutSet">设定</button><button id="shortcutAbort" title="取消">'+icon('close')+'</button></div>'+
      '<p id="shortcutInfo" role="status"></p><div class="buttons"><button id="shortcutReset">'+icon('refresh')+'恢复默认</button>'+
      '<span class="spacer"></span><button id="shortcutCancel">取消</button><button id="shortcutSave" class="primary">保存</button></div></div>',true);
    const host=$('shortcutPane'),rows=$('shortcutRows'),find=$('shortcutFind'),info=$('shortcutInfo'),entry=$('shortcutEntry');
    const mod=$('shortcutMod'),code=$('shortcutCode');
    const draft=new Map(keys.current),triggers=new Map();
    let listening=null;
    const prompt='点按右侧按键即可更改。演奏、延音和方向键保留。';
    function say(text,error=false){
      info.classList.toggle('keyConflict',error);info.textContent=t(text);
    }
    function update(id){
      const b=triggers.get(id),current=draft.get(id);
      b.classList.toggle('listening',listening===id);
      b.setAttribute('aria-pressed',String(listening===id));
      b.classList.toggle('keyChanged',current!==keys.defaults.get(id));
      const aliases=current===keys.defaults.get(id)?keys.aliases.get(id):[];
      const words=current?[current,...aliases].map(display).join(' / '):t('未绑定');
      b.textContent=listening===id?t('按下新键…'):words;
      b.setAttribute('aria-label',text(commands.get(id).label)+' · '+b.textContent);
      b.nextElementSibling.disabled=!current;
    }
    function end(){
      const old=listening;listening=null;entry.hidden=true;
      if(old)update(old);say(prompt);
    }
    function assign(id,key){
      const test=new Map(draft);test.set(id,key);
      const result=keys.inspect(test);
      if(!result.ok){
        if(result.reason==='reserved')say('该按键已保留，请换一个组合键。',true);
        else{
          const owner=result.owner===id?result.id:result.owner;
          say(t('按键冲突')+' · '+text(commands.get(owner).label)+' · '+t('置空后可重新分配此键。'),true);
        }
        return;
      }
      draft.set(id,key);end();update(id);triggers.get(id).focus({preventScroll:true});
    }
    const letters=Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',x=>'Key'+x);
    const digits=Array.from('0123456789',x=>'Digit'+x);
    const extra=['Enter','Slash','Comma','Period','Minus','Equal','BracketLeft','BracketRight','Quote','Semicolon','Backslash','Backquote'];
    for(const prefix of ['Mod','Mod+Shift','Alt','Alt+Shift','Mod+Alt','Mod+Alt+Shift',''])
      mod.add(new Option(prefix?display(prefix):t('无修饰键'),prefix?prefix+'+':''));
    function codes(){
      const prior=code.value;code.replaceChildren();
      const choices=mod.value?[...letters,...digits,...extra]:['Home','Enter','Delete','F2','F3','F4','F7','F8','F9','F10'];
      for(const key of choices)if(ShortcutBindings.valid(mod.value+key))code.add(new Option(display(key),key));
      if([...code.options].some(o=>o.value===prior))code.value=prior;
    }
    mod.onchange=codes;
    function listen(id){
      if(listening===id){end();return;}
      end();listening=id;update(id);entry.hidden=false;
      const key=draft.get(id)||'Mod+Shift+KeyM',parts=key.split('+'),suffix=parts.pop();
      mod.value=parts.length?parts.join('+')+'+':'';codes();code.value=suffix;
      say('请按组合键，Esc 取消。');Motion.reveal?.(entry);
    }
    const groups=new Map();
    for(const c of commands.values()){
      const group=text(c.group);
      if(!groups.has(group)){
        const section=document.createElement('section'),h=document.createElement('strong');
        h.textContent=group;section.append(h);rows.append(section);groups.set(group,section);
      }
      const item=document.createElement('div');item.className='shortcutRow';
      item.innerHTML='<span>'+esc(text(c.label))+'</span><button class="shortcutKey" data-bind="'+esc(c.id)+'"></button>'+
        '<button class="shortcutClear" title="清除绑定">'+icon('close')+'</button>';
      const trigger=item.querySelector('button'),clear=trigger.nextElementSibling;
      triggers.set(c.id,trigger);update(c.id);
      clear.setAttribute('aria-label',t('清除绑定')+' · '+text(c.label));
      trigger.onclick=()=>listen(c.id);
      clear.onclick=()=>assign(c.id,'');
      groups.get(group).append(item);
    }
    const empty=document.createElement('p');empty.className='shelfEmpty';empty.textContent=t('没有相符的命令');
    empty.hidden=true;rows.append(empty);
    find.oninput=()=>{
      end();
      const query=find.value.trim().toLowerCase();
      let found=0;
      for(const section of groups.values()){
        let count=0;
        for(const row of section.querySelectorAll('.shortcutRow')){
          row.hidden=!row.textContent.toLowerCase().includes(query);
          if(!row.hidden)count++;
        }
        section.hidden=!count;found+=count;
      }
      empty.hidden=!!found;rows.scrollTop=0;
    };
    host.onkeydown=e=>{
      if(!listening || e.isComposing)return;
      if(e.code==='Escape'){e.preventDefault();e.stopPropagation();end();return;}
      if(e.code==='Tab' || e.target.closest('#shortcutEntry,input') || !e.target.closest('.shortcutKey'))return;
      e.preventDefault();e.stopPropagation();
      const key=ShortcutBindings.key(e);
      if(key && !e.repeat)assign(listening,key);
    };
    $('shortcutSet').onclick=()=>{if(listening)assign(listening,mod.value+code.value);};
    $('shortcutAbort').onclick=()=>{const b=triggers.get(listening);end();b?.focus();};
    $('shortcutReset').onclick=()=>{
      end();
      for(const [id,key] of keys.defaults){draft.set(id,key);update(id);}
      find.value='';find.oninput();say('已恢复默认，点保存后生效。');Motion.reveal?.(rows);
    };
    $('shortcutCancel').onclick=()=>dialog.close();
    $('shortcutSave').onclick=()=>{
      const ok=persist(draft);dialog.close();toast(ok?'快捷键已保存':'浏览器限制存储，快捷键仅本次生效');
    };
    say(prompt);find.focus();
  }
  return {list,register,shortcut,match,run,handle,hint,tip,syncTips,open};
})();
