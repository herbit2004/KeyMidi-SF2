'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const host=window.frameElement;
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const assert=(ok,text)=>{if(!ok)throw Error(text);};
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  const trk=a=>[77,84,114,107,0,0,0,a.length+4,...a,0,255,47,0];
  const bytes=Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,5,0,96,
    ...trk([0,255,81,3,7,161,32,96,255,88,4,3,2,24,8,96,255,81,3,10,44,43]),
    ...trk([0,176,7,92,0,176,11,84,24,224,0,72,24,176,64,127,48,176,64,0]),
    ...trk([0,192,0,0,144,60,84,24,128,60,0,96,176,0,127,0,176,32,127,0,192,5,24,144,70,91,24,128,70,0]),
    ...trk([64,153,0,80,12,137,0,0,20,153,38,88,24,137,38,0]),
    ...trk([0,255,1,1,65])]);
  const section=id=>document.querySelector('#miTabs [data-tab="'+id+'"]');
  const ready=async()=>{
    for(let i=0;i<120&&!$('midiReview')?.dataset.ready;i++)await frame();
    assert($('midiReview')?.dataset.ready,'未生成检查结果 '+$('miNotice')?.textContent);
    assert($('miNotice').hidden&&!$('miNotice').textContent,'检查完成后仍保留旧状态文字');
  };
  const open=async()=>{
    $('project').click();
    const item=$$('#menu button').find(b=>b.textContent.startsWith(I18n.t('MIDI 导入检查…')));
    assert(item&&!item.disabled,'工程菜单没有检查入口');
    item.click();assert(!dialog.open&&$('midiReview')?.getAttribute('aria-modal')==='false','检查必须不阻断演奏');
    await ready();
  };
  const key=(code,el=document.activeElement)=>el.dispatchEvent(new KeyboardEvent('keydown',{code,key:code,bubbles:true,cancelable:true}));
  const escape=()=>{key('Escape');assert(!$('midiReview'),'按 Esc 关闭检查');};
  const en=I18n.lang==='en';
  await importFile(new File([bytes],'Source & voices.mid',{type:'audio/midi'}));await paint();
  assert(!dialog.open&&!$('midiReview'),'导入自动弹窗');
  const source=MidiCheck.origin(s);
  assert(source?.total===5&&source.notes===2&&source.controls===1&&source.timing===1&&source.other===1,'源文件分类 '+JSON.stringify(source));
  const before=s.snapshot().data,undo=s.undoList.length;
  await open();
  assert($$('#miFlow b').map(b=>b.textContent).join('/')==='5/3/2','源轨 / 演奏轨 / 覆盖完整 '+$('miFlow').textContent);
  assert($('miMapping').textContent.includes('3 / 4'),'采样覆盖比例 '+$('miMapping').textContent);
  assert(!document.querySelector('#miRows [data-issue=patch]')&&document.querySelector('#miRows [data-issue=gm]')&&
    document.querySelector('#miRows [data-issue=sample]'),'缺采样与 GM 代奏 '+$('miRows').textContent);
  assert(!s.running,'打开检查不自动播放');
  $('play').click();await paint();
  assert(s.running&&$('midiReview'),'面板遮挡播放');
  $('stop').click();await paint();
  assert(!s.running,'停止播放');
  for(let i=0;i<2;i++){
    $('language').click();await paint();
    const english=I18n.lang==='en';
    assert($('miTitle').textContent===(english?'MIDI import check':'MIDI 导入检查'),'检查面板未切换语言');
    if(english)assert(!/[\u3400-\u9fff]/.test($('midiReview').textContent),'检查窗口有未翻译文字 '+$('midiReview').textContent);
  }
  assert(en===(I18n.lang==='en'),'恢复原语言');
  report('5 条 MTrk · 3 个演奏声部 · GM 代奏与缺采样 · 源文件与检查分离 · 双语 · 静音播放回归');
  for(const [w,h] of [[320,680],[390,844],[844,390],[1280,840]]){
    host.style.width=w+'px';host.style.height=h+'px';await paint();
    for(const id of ['tracks','events','curves','check']){
      section(id).click();await paint();
      const a=$('midiReview').getBoundingClientRect();
      assert(a.left>=0&&a.right<=innerWidth+1&&a.top>=0&&a.bottom<=innerHeight+1,w+' 窗口越界 '+[a.left,a.top,a.right,a.bottom]);
      assert($('miRows').clientHeight>46,w+' 无法查看结果 '+$('miRows').clientHeight);
      for(const el of [$('midiReview'),$('miFlow'),$('miRows'),$('miTabs')])
        assert(el.scrollWidth<=el.clientWidth+2,w+' 横向溢出 '+el.id+' '+el.scrollWidth+'/'+el.clientWidth);
    }
  }
  section('events').click();
  for(const name of ['program','bend','damper','expression','volume','tempo','meter'])
    assert(document.querySelector('[data-event="'+name+'"]'),'缺少事件 '+name);
  section('check').click();key('ArrowDown',$('midiReview'));
  assert(document.activeElement.closest('#miRows'),'方向键移入检查列表');
  $('miFirst').click();await paint();
  assert(!$('midiReview')&&s.current.channel===9&&s.selected.size===1&&s.selected.values().next().value.midiNote===0,'首个问题定位错误');
  assert(Math.abs(s.beat-64/96)<1e-5,'首个问题拍位错误 '+s.beat);
  await open();document.querySelector('#miRows [data-issue=gm]').click();await paint();
  assert(s.current.patch==='16383:5'&&s.selected.values().next().value?.midiNote===70,'代奏定位改写了原 MIDI 音色');
  await open();section('events').click();
  document.querySelector('#miRows [data-event=bend]').click();await paint();
  assert(roll.lane&&Lanes.custom()&&s.current.channel===0&&Math.abs(s.beat-.25)<1e-5,'弯音控制轨定位');
  assert(s.snapshot().data===before&&s.undoList.length===undo,'检查修改了工程或产生撤销记录');
  await open();section('curves').click();await paint();
  const changing=$('miRows').querySelector('[data-curve=cc64]');
  assert(changing.querySelector('.miPlot path')&&!/NaN|Infinity/.test(changing.querySelector('path').getAttribute('d')),'踏板走势错误');
  assert(document.querySelector('[data-curve=cc7]').classList.contains('miStatic'),'初始音量应标为固定');
  assert(document.querySelector('.miCounts')?.textContent.includes('CC 6'),'控制器原始消息数');
  changing.click();await paint();
  assert(s.current.channel===0&&s.beat===1&&roll.lane&&$('laneName').textContent===I18n.t('延音'),'定位到第一处松踏板');
  assert(s.snapshot().data===before&&s.undoList.length===undo,'查看曲线误改工程');
  report('逐通道检查 · 单次初始值、变化曲线和首次变化定位');
  report('320 / 390 / 844 / 1280 · 轨道、事件与提示 · 首个问题与通道控制定位 · 无工程更改');
  // An explicit target on B belongs to the next passage. Merely opening
  // the inspector must not affect the transport or the saved A–B range.
  s.setRange(.125,1);
  const saved=s.snapshot().data,depth=s.undoList.length;
  $('play').click();await paint();
  assert(s.running&&s.loop&&s.cycling,'没有进入区间循环');
  await open();section('events').click();
  document.querySelector('#miRows [data-event=bend]').click();
  assert(s.loop&&s.cycling&&s.anchorBeat===.25,'循环内定位不应关闭循环');
  await open();section('curves').click();
  assert(s.loop&&s.cycling,'打开检查误关循环');
  $('miRows').querySelector('[data-curve=cc64]').click();
  assert(s.running&&!s.loop&&!s.cycling&&s.anchorBeat===1,'定位到 B 点却回到 A 点');
  assert(s.p.range.start===.125&&s.p.range.end===1&&s.snapshot().data===saved&&s.undoList.length===depth,'定位改变了保存范围');
  await paint();
  assert(!$('loop').classList.contains('on'),'循环按钮状态过期');
  $('stop').click();$('loop').click();
  assert(s.loop,'保留的 A–B 应能再次启用');
  $('home').click();assert(s.beat===0&&!s.loop&&s.p.range.end===1,'回到开头与 A–B 冲突');
  report('播放中定位到 A–B 内保持循环，定位到 B 保留范围并续播，可再次开启');
  const p=Project.create();p.tracks=Array.from({length:31},(_,i)=>Project.track('0:0',i,{name:i===0?'<b>literal</b>':'T'+i}));
  p.tracks[0].notes=Array.from({length:6400},(_,i)=>({startTime:i*.125,endTime:i*.125+.11,midiNote:48+i%8,velocity:75}));
  loadProject(p);await paint();assert(!MidiCheck.origin(s),'新工程误用旧文件头');
  MidiReview.open();await frame();
  assert($('miProgress').value>0&&$('miProgress').value<1,'大文件未分帧');
  escape();await paint();assert(!$('midiReview'),'取消后又弹出');
  await open();assert(!document.querySelector('#miRows b')&&$('miRows').textContent.includes('<b>literal</b>'),'轨名未转义');
  assert(!dialog.open&&$$('#miRows .miItem').length===24,'单页渲染过多行');
  $('miNext').click();assert($$('#miRows .miItem').length===7,'分页');
  $('miBack').click();section('curves').click();
  assert(!$('miRows').querySelector('button')&&$('miRows').textContent.includes('CC 0'),'无控制器的工程应明确显示零');
  $('miRefresh').click();await ready();
  const active=s.active;
  s.p.tracks[2].name='Edited';s.commit();$('miRows').querySelectorAll('button')[2].click();await paint();
  assert(s.active===active&&$('miResult').hidden&&!$('miNotice').hidden,'过期报告误定位');
  $('miRefresh').click();await ready();escape();
  report('6,400 音符 · 主动取消 · 24 行分页 · 刷新与过期保护 · 原始标签安全显示');
};
