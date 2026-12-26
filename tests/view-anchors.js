'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const settle=async()=>{await paint();await Motion.settled();await paint();};
  const host=window.frameElement,rail=$('tracks'),panel=$('clipsPane'),footer=$('clipFooter');
  const clip=$('clipCanvas'),scroll=$('clipScroll'),head=$('clipHead'),part=$('head');
  let width=0,maxJump=0;
  const assert=(ok,msg)=>{if(!ok)throw Error(width+' · '+msg);};
  const near=(a,b,eps=.55)=>Math.abs(a-b)<eps;
  const rect=el=>el.getBoundingClientRect();
  const press=id=>$(id).click();
  const clean=()=>{
    assert(!document.querySelector('.plotPrevious,.plotExit,.clipRetiring,.plotCursor,.plotFoot,.toolbar>[inert]'),'切换后图层残留');
    assert(!panel.inert,'片段层不可操作');
  };
  function makeProject(){
    const p=Project.create();
    p.tracks=Array.from({length:24},(_,i)=>Project.track('0:0',i,{name:'Track '+(i+1),visible:i!==13,
      notes:[2,208,384].map(startTime=>({midiNote:48+i,velocity:81,startTime,endTime:startTime+1}))}));
    const folder=Project.folders.create(p,'Folded',p.tracks.slice(0,4));
    Project.folders.create(p,'Open',p.tracks.slice(9,12));
    loadProject(p);s.setFolderFold(folder.id,true);
    return p;
  }
  function clipScale(){
    const x=rect(head).left;
    Arrangement.follow(s.beat+1);
    const delta=rect(head).left-x;
    Arrangement.follow(s.beat);
    assert(delta>0&&Number.isFinite(delta),'片段尺不可读');
    return delta;
  }
  function firstFrame(){
    const source=rect(head),foot=rect(footer),top=rail.scrollTop;
    press('partView');
    assert(!Arrangement.visible()&&roll.parts.on&&!part.hidden,'后段播放头没有进入分轨');
    if(Motion.enabled()){
      const jump=Math.abs(rect(part).left-source.left);
      maxJump=Math.max(maxJump,jump);
      assert(jump<1.5,'播放线瞬移 '+jump);
      assert(panel.inert&&panel.classList.contains('clipRetiring')&&near(rect(footer).top,foot.top)&&
        +getComputedStyle(footer).opacity>.95&&getComputedStyle(footer).visibility==='visible','底栏首帧消失');
      assert($('clipTools').inert,'退出工具仍可点击');
    }
    assert(near(top,rail.scrollTop),'改变左栏滚动');
    assert(roll.parts.rows.every(row=>row.t.visible&&s.trackView.position.has(row.t)),'折叠或隐藏音轨出现在分轨中');
    assert(roll.parts.rows.some(row=>{
      const b=rect(rail.children[s.trackView.lines.get(row.t)]);
      return row.visible&&b.top<rect(rail).bottom&&b.bottom>rect(rail).top;
    }),'分轨仍在旧位置，没有左栏可见的音轨');
  }
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  for(const [w,h] of [[1420,900],[680,820],[390,740],[446,730]]){
    width=w;host.style.width=w+'px';host.style.height=h+'px';
    await settle();
    const p=makeProject();await settle();
    const before=s.snapshot().data;
    if(ChordLane.visible!==(w===1420||w===390)){
      press('chordReveal');await settle();
    }
    const y=rect($('roll')).y;
    roll.ppb=31.25;roll.auto=false;roll.left=5;roll.draw();
    press('clipView');await settle();clean();
    rail.scrollTop=rail.scrollHeight*.59+11;await paint();
    s.seek(208);await paint();
    Arrangement.zoom(8,clip.clientWidth*.5);
    s.seek(314);Arrangement.follow(314,true);await paint();
    const scale=clipScale(),origin=+scroll.value;
    assert(origin>200&&!head.hidden,'测试未进入后段 '+origin);
    firstFrame();await settle();clean();
    assert(near(rect($('roll')).y,y),'切换后卷帘和和弦轨错位');
    assert(near(roll.ppb,31.25,.001)&&roll.left>220,'分轨倍率被覆盖或跳回开头');
    assert(roll.x(314)>=roll.gutter&&roll.x(314)<roll.w,'播放头落在键盘下');
    assert(!roll.parts.byTrack.has(p.tracks[0])&&!roll.parts.byTrack.has(p.tracks[13]),'错误展示隐藏或折叠轨');
    roll.parts.scroll(roll.parts.max*.53);roll.draw();const offset=roll.parts.offset;
    press('clipView');await settle();clean();
    assert(near(+scroll.value,origin,.01)&&near(clipScale(),scale,.1),'反向时改变片段视窗');
    press('partView');await settle();
    assert(near(roll.parts.offset,offset),'上一次的分轨音域位置丢失');
    press('clipView');await settle();
    scroll.value=112;scroll.dispatchEvent(new Event('input',{bubbles:true}));await paint();
    const center=+scroll.value+(clip.clientWidth-24)/(2*scale);
    assert(head.hidden,'测试应已浏览至播放头外');
    press('partView');await settle();clean();
    assert(roll.left<=center&&center<roll.left+roll.visible,'未承接浏览区间中心 '+[center,roll.left,roll.visible]);
    for(const id of ['clipView','partView','partView','clipView','partView']){
      press(id);await frame();
      if(Motion.enabled())assert($('rollPane').querySelectorAll('.plotPrevious').length===1,'叠加了多个旧画面');
    }
    await settle();clean();
    assert(roll.parts.on&&near(roll.ppb,31.25,.001),'快速反向丢失分轨状态');
    assert(s.snapshot().data===before,'切换改变了工程');
    press('partView');await settle();
    report(w+' px · 轨道组与显隐 · 两套倍率 · 后段播放线 · 浏览中心 · 反向与清理');
  }
  host.style.width='1280px';host.style.height='840px';width=1280;await settle();
  // No visible instrument in the list viewport. The nearest editable row
  // is below it, across a band of hidden tracks and an open folder header.
  const tracks=s.p.tracks;
  for(let i=7;i<=21;i++)tracks[i].visible=false;
  s.commit();s.selected=new Set(tracks[4].notes);s.change('selection');await settle();
  const frozen=s.snapshot().data,readout=$('selection');
  const display=getComputedStyle(readout).display,readoutWidth=rect(readout).width;
  press('clipView');
  if(Motion.enabled()&&readoutWidth>1){
    assert(getComputedStyle(readout).display===display&&near(rect(readout).width,readoutWidth),'退出时选区文字排版发生变化');
  }
  await settle();
  assert(parseFloat($('tools').style.getPropertyValue('--tool-width'))>0,'隐藏画笔时工具高亮宽度归零');
  rail.scrollTop=(s.trackView.lines.get(tracks[16])+.5)*rect(rail.firstElementChild).height-rail.clientHeight/2;
  await paint();
  const pos=rail.scrollTop;
  press('partView');await settle();clean();
  assert(roll.parts.byTrack.get(tracks[22])?.visible&&near(pos,rail.scrollTop),'整屏隐藏轨时丢失邻近可见音轨');
  assert(s.snapshot().data===frozen,'查看相邻音轨改变了工程');
  report('整屏隐藏与邻轨 · 工具高亮宽度 · 选区文本排版');
  s.seek(205);s.start();await paint();
  try{
    press('clipView');await settle();
    scroll.value=80;scroll.dispatchEvent(new Event('input',{bubbles:true}));await paint();
    const at=s.beat;
    press('partView');await settle();
    assert(s.running&&s.beat>at&&roll.camera.manual&&!$('returnHead').hidden,'播放时浏览位置被强制拉回');
    $('returnHead').click();await new Promise(r=>setTimeout(r,460));await paint();
    assert(!roll.camera.manual&&!part.hidden,'回到播放头失败');
    clean();report('播放不断音 · 手动浏览与恢复跟随 · 播放线首帧最大跳距 '+maxJump.toFixed(2)+' px');
  }finally{s.stop();}
};
