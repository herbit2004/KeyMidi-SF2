'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const frame=()=>new Promise(requestAnimationFrame),wait=ms=>new Promise(r=>setTimeout(r,ms));
  const paint=async()=>{await frame();await frame();},host=window.frameElement;
  const ctx=audio.start(),mute=ctx.createGain();mute.gain.value=0;
  audio.output.disconnect();audio.output.connect(mute).connect(ctx.destination);await ctx.resume();
  const set=name=>{$('deskScene').value=name;$('deskScene').dispatchEvent(new Event('change',{bubbles:true}));};
  const edit=(id,value,cancel=false)=>{
    const d=$('knob-'+id).parentElement;
    d.querySelector('output').click();const n=d.querySelector('input');
    n.value=value;n.dispatchEvent(new KeyboardEvent('keydown',{key:cancel?'Escape':'Enter',bubbles:true}));
  };
  const rack=$('effects'),tabs=Array.from($('deskTabs').children);
  $('rack').click();await Motion.settled();
  const initial=JSON.stringify(audio.fx);
  assert($('deskScene').value==='natural'&&audio.fx.cut===25,'自然预设');
  for(const [w,h] of [[320,620],[320,680],[390,844],[680,784],[844,390],[912,750],[1062,740],[1280,840],[1352,819],[1600,900]]){
    host.style.width=w+'px';host.style.height=h+'px';await paint();
    const sizes=[];
    for(const tab of tabs){
      tab.click();await paint();
      const pane=$(tab.getAttribute('aria-controls'));
      sizes.push(rack.offsetHeight);
      assert($('tracks').clientHeight>=50,w+'×'+h+' 音轨列表高度 '+$('tracks').clientHeight);
      assert(!pane.hidden&&pane.offsetWidth&&tab.getAttribute('aria-selected')==='true','切页 '+tab.id);
      for(const el of [rack,$('soundDesk'),$('deskTabs'),pane,...pane.querySelectorAll('.dialGroup,.dial')])
        assert(el.scrollWidth<=el.clientWidth+2,w+' 横向溢出 '+(el.id||el.className)+' '+el.scrollWidth+'/'+el.clientWidth);
      for(const el of pane.querySelectorAll('.knob'))assert(el.offsetWidth>20&&el.offsetHeight>=17,'窄屏滑块 '+el.id);
      if(I18n.lang==='en')assert(!/[一-龥]/u.test($('soundDesk').innerText),'未翻译 '+$('soundDesk').innerText);
    }
    assert(Math.max(...sizes)-Math.min(...sizes)<1,'切页改变高度 '+w+' '+sizes);
  }
  report('10 种尺寸 · 3 页等高 · 18 个参数与双语');
  for(const scene of ['studio','chamber','late','legacy','natural']){
    set(scene);await paint();
    assert($('deskScene').value===scene&&MasterMix.scenes[scene].ratio===audio.fx.ratio,'切换预设 '+scene);
  }
  assert(initial===JSON.stringify(audio.fx),'预设改了主音量');
  edit('attack',11);edit('trim',4);edit('ratio',2.6);
  assert($('deskScene').value==='custom'&&audio.fx.attack===.011&&audio.fx.trim===4&&audio.fx.ratio===2.6,'键入单位');
  edit('ratio',12,true);assert(audio.fx.ratio===2.6,'取消数值');
  $('eqTab').click();edit('width',85);edit('eqLow',3);
  const knob=$('knob-eqLow');knob.click();
  knob.dispatchEvent(new WheelEvent('wheel',{deltaY:1,cancelable:true}));
  assert(audio.fx.eqLow===2.5&&audio.fx.width===.85,'滚轮');
  knob.dispatchEvent(new KeyboardEvent('keydown',{code:'Home',bubbles:true,cancelable:true}));
  assert(audio.fx.eqLow===-12,'滑块起点');
  $('deskReset').click();
  assert(audio.fx.eqLow===0&&audio.fx.width===MasterMix.scenes.natural.width&&audio.fx.attack===.011,'局部重置');
  const old=JSON.stringify(audio.fx),saved=JSON.parse(projectData(true));
  s.start();await wait(420);
  assert(SoundDesk.metering&&$('deskPeak').textContent.indexOf('∞')<0,'无声道表头 '+$('deskPeak').textContent);
  $('deskBypass').click();await wait(200);
  const bus=Bounce.plan(s,{bits:16}).bus;
  assert(audio.bypass&&audio.wet.gain.value<.001&&Math.abs(audio.desk.mid.gain.value)<.01,'旁路没有生效');
  assert(JSON.stringify(bus)===old&&JSON.stringify(saved.fx)===old,'旁路污染导出');
  $('deskBypass').click();await wait(170);
  assert(audio.wet.gain.value>.99&&audio.desk.makeup.gain.value>1.5,'恢复');
  $('rack').click();await Motion.settled();assert(!SoundDesk.metering&&s.running,'关闭释放旁接');s.stop();
  loadProject(Project.parse(saved),saved.fx);assert(JSON.stringify(audio.fx)===old,'保存重开');
  loadProject(Project.parse(saved),{room:.32,delay:.3});assert(audio.fx.width===1&&audio.fx.cut===0&&audio.fx.room===.32,'旧版兼容');
  report('五场景 · 精确输入与取消 · 滚轮与复位 · 电平表按需释放 · 旁路不改导出 · 旧版兼容');
  async function tone(f,frequency=90){
    const c=new OfflineAudioContext(2,26460,44100),a=new Sampler(()=>c);
    a.fx={...MasterMix.load(MasterMix.scenes.legacy),room:0,volume:.15,ratio:1,...f};a.start();
    const sig=c.createOscillator(),pan=c.createStereoPanner();
    sig.frequency.value=frequency;pan.pan.value=-1;sig.connect(pan).connect(a.input);
    sig.start();sig.stop(.5);
    const b=await c.startRendering(),l=b.getChannelData(0),r=b.getChannelData(1);
    let left=0,right=0;
    for(let i=4410;i<21000;i++){left+=l[i]*l[i];right+=r[i]*r[i];}
    return [Math.sqrt(left/16590),Math.sqrt(right/16590)];
  }
  const [base,right]=await tone({}),[l,r]=await tone({width:0}),[bass]=await tone({eqLow:8}),
    [cut]=await tone({cut:160}),[soft]=await tone({trim:-6});
  assert(base>.01&&right<.0001&&l>.01&&Math.abs(l-r)<1e-5,'立体声/单声道矩阵');
  assert(bass>base*1.7&&cut<base*.4&&Math.abs(soft/base-.501)<.004,'EQ 增益未生效');
  report('90 Hz 左声道 RMS '+[base,l,r,bass,cut,soft].map(v=>v.toFixed(4)).join(' / '));
};
