'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const settle=async()=>{await Motion.settled();await paint();};
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const note=(midiNote,startTime,duration=1)=>({midiNote,startTime,endTime:startTime+duration,velocity:83});
  const host=window.frameElement,ui=k=>$('staff'+k);
  const set=(key,value)=>{
    const el=ui(key);el.value=value;
    el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const pick=(label,id='menu')=>{
    const data=$$('#'+id+' button').find(b=>b.textContent.startsWith(I18n.t(label)));
    assert(data&&!data.disabled,'可用菜单 '+label);data.click();
  };
  const p=Project.create();
  p.title='Staff & notes';p.key='G';p.meters=[{beat:4,beatsPerMeasure:3,denominator:4}];
  Project.events.setKey(p,'Fm',4);p.tempos=[{beat:3,bpm:87}];
  p.tracks[0].notes=[note(48,0,5),note(66,0,1/3),note(65,1/3,1/3),note(64,2/3,1/3),note(69,1),note(72,1),note(62,2),note(75,4),note(70,12)];
  p.tracks.push(Project.track('128:0',1,{notes:[note(42,0,.25)]}));
  loadProject(p);await settle();
  const snap=s.snapshot().data,original=roll.h;
  $('editNotes').click();pick('五线谱…');await settle();
  const score=()=>ScoreEditor.page,nodes=()=>score()?.nodes||[];
  const target=n=>ui('Svg').querySelector('[data-note="'+nodes().findIndex(v=>v.n===n)+'"]');
  assert(ScoreEditor.visible&&roll.h<original&&score()&&s.snapshot().data===snap,'谱面展开，工程不变');
  assert(ui('Svg').querySelectorAll('.staffRule').length>=10&&ui('Svg').querySelector('.staffBeam'),'双谱表 · 符梁');
  const fire=(el,type,x,y,more={})=>el.dispatchEvent(new PointerEvent('pointer'+type,{pointerId:17,pointerType:'touch',button:0,
    clientX:x,clientY:y,bubbles:true,cancelable:true,...more}));
  const touch=(n,delta=0,cancel=false)=>{
    const el=target(n);assert(el,'可点选音符 '+n.midiNote);
    const g=nodes().find(o=>o.n===n),r=ui('Svg').getBoundingClientRect(),x=r.left+g.x*score().scale,y=r.top+g.y*score().scale;
    fire(el,'down',x,y);if(delta)fire(ui('Svg'),'move',x,y+delta);
    fire(ui('Svg'),cancel?'cancel':'up',x,y+delta);
  };
  const main=s.current.notes[4];touch(main);await paint();
  assert(s.beat===1&&s.selected.has(main)&&target(main).getAttribute('aria-selected')==='true','谱面 → 卷帘定位');
  const fromRoll=s.current.notes[6],r=roll.canvas.getBoundingClientRect();
  const x=r.left+roll.x(2.45)*r.width/roll.w,y=r.top+(roll.y(62)+roll.row*.5)*r.height/roll.h;
  fire(roll.canvas,'down',x,y);fire(roll.canvas,'up',x,y);await paint();
  assert(s.selected.has(fromRoll)&&target(fromRoll).getAttribute('aria-selected')==='true','卷帘 → 谱面选中');
  touch(fromRoll,-13,true);await paint();assert(s.snapshot().data===snap,'取消拖动无改动');
  touch(fromRoll,-7);await paint();
  assert(fromRoll.midiNote>62&&s.selected.has(fromRoll),'触控移动音高');
  $('undo').click();await paint();assert(s.snapshot().data===snap,'拖动单步撤销');
  report('高低谱表 · 复音 · 符梁 · 双向选中与定位 · 触控拖动取消与撤销');
  async function sizes(){
    for(const [w,h] of [[320,680],[390,844],[844,390],[1280,840]]){
      host.style.width=w+'px';host.style.height=h+'px';await settle();
      const els=[ui('Panel'),ui('Tools'),...(dialog.open?[dialog,ui('Fields'),ui('Foot')]:[])];
      for(const el of els)assert(el.scrollWidth<=el.clientWidth+2,w+' 水平越界 '+el.id+' '+el.scrollWidth+'/'+el.clientWidth);
      if(dialog.open){
        const r=ui('Apply').getBoundingClientRect();
        assert(r.left>0&&r.right<=innerWidth&&r.bottom<=innerHeight,w+' 确认位置 '+[r.left,r.top,r.right,r.bottom]);
      }
      assert(ui('Viewport').clientHeight>0&&roll.h>0,w+' 谱面和卷帘高度');
    }
  }
  const edited=s.current.notes[6];
  touch(edited);await paint();ui('Edit').click();await paint();
  assert(dialog.open&&ui('Pitch').value==='62','打开音符设置');
  set('Pitch',63);set('Velocity',104);set('Rhythm',1/3);set('Voice','2');ui('_accent').click();
  await sizes();ui('Apply').click();await paint();
  assert(!dialog.open&&edited.midiNote===63&&edited.velocity===104&&Math.abs(edited.endTime-edited.startTime-1/3)<1e-7&&edited.notation.accent,'应用三连音与重音');
  const before=s.snapshot().data;
  ui('Draw').click();
  const rect=ui('Svg').getBoundingClientRect(),px=rect.left+ScoreRender.xAt(score(),3.25),py=rect.top+score().centers[0]*score().scale;
  fire(ui('Svg'),'down',px,py);fire(ui('Svg'),'up',px,py);await paint();ui('Draw').click();
  assert(s.current.notes.length===10&&s.selected.has(s.current.notes.at(-1)),'谱面写入新音符');
  $('undo').click();await paint();assert(s.snapshot().data===before,'撤销单次写入');
  const key=(code)=>ui('Viewport').dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
  touch(s.current.notes[6]);await paint();key('ArrowUp');await paint();
  assert(s.current.notes[6].midiNote===64,'键盘半音编辑');$('undo').click();await paint();
  ui('Next').click();await paint();assert(score().spans[0].start>0&&s.beat===score().spans[0].start,'翻页跟随');
  ui('Prev').click();await paint();assert(score().spans[0].start===0,'上一页');
  ui('Full').click();await paint();assert(ui('Panel').classList.contains('staffSolo'),'放大谱面');
  key('Escape');await paint();assert(!ui('Panel').classList.contains('staffSolo'),'Escape 恢复分栏');
  report('编辑音高、时值、力度、声部、重音 · 画笔 · 方向键 · 翻页与四种视口');
  const save=async ext=>{
    $('save').click();pick('导出 MusicXML…','quick');await paint();
    assert(dialog.open&&ui('Range'),'打开乐谱导出');
    set('Format',ext);if(ext==='musicxml')await sizes();
    const proto=HTMLAnchorElement.prototype,click=proto.click;
    let href,name;
    try{proto.click=function(){href=this.href;name=this.download;};ui('Apply').click();}
    finally{proto.click=click;}
    assert(href?.startsWith('blob:')&&name.endsWith('.'+ext),'下载 '+ext+' '+ui('Error')?.textContent);
    try{return new File([await (await fetch(href)).blob()],name);}
    finally{URL.revokeObjectURL(href);}
  };
  const xml=await save('musicxml'),doc=new DOMParser().parseFromString(await xml.text(),'application/xml');
  assert(!doc.querySelector('parsererror')&&doc.querySelector('score-partwise')&&doc.querySelector('backup')&&doc.querySelector('tie')&&
    doc.querySelector('accidental')&&doc.querySelector('time-modification')&&doc.querySelector('midi-unpitched'),'浏览器 XML 独立解析');
  const mxl=await save('mxl');
  ui('Close').click();await paint();
  assert(!ScoreEditor.visible&&roll.h===original,'关闭恢复画布');
  for(const file of [xml,mxl]){
    await importFiles([file]);await settle();
    const n=s.current.notes.find(n=>n.startTime===2);
    assert(ScoreEditor.visible&&s.p.title===p.title&&n.midiNote===63&&n.velocity===104&&n.notation.accent,'导入 '+file.name);
    assert(s.current.notes.find(n=>n.midiNote===48).endTime===5&&s.p.tracks[1].notes[0].midiNote===42,'连音合并与鼓件保留');
    assert(s.clock.signature(4).key==='Fm'&&s.clock.meter(4).beatsPerMeasure===3&&s.clock.tempo(3).bpm===87,'变调变拍变速');
  }
  report('工程与保存菜单 · 标准 XML 独立解析 · XML / MXL 重开 · 跨小节连音和鼓件');
};
