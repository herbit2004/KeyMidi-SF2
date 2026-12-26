'use strict';
I18n.add({'预延迟、混响包络和重复回声':'Pre-delay, reverb decay and echo repeats','均衡响应 · 20 Hz 至 20 kHz':'EQ response · 20 Hz to 20 kHz','压缩示意 · 输入与输出':'Compression · Input and output',
  '调音预设':'Mix preset','自定义':'Custom','自然':'Natural','录音室':'Studio','音乐厅':'Concert hall','深夜':'Late night',
  '旧版':'Classic','旁路':'Bypass','空间':'Space','均衡':'EQ','动态':'Dynamics','主输出处理':'Master bus',
  '输出峰值与压缩衰减':'Output peak and gain reduction','暂时旁路调音，保留基础输出保护，不影响导出':'Monitor without master effects. Output protection stays on. Exports are unchanged.',
  '仅重置本页到自然预设':'Reset this page to Natural','低切':'Low cut','低频':'Bass','中频频点':'Mid freq',
  '中频':'Mids','高频':'Treble','声场宽度':'Width','阈值':'Threshold','压缩比':'Ratio','拐点宽度':'Knee','启动':'Attack',
  '释放时间':'Release','补偿增益':'Makeup','输入数值':'Enter a value','低频搁架 · 130 Hz':'Low shelf · 130 Hz','高频搁架 · 5.7 kHz':'High shelf · 5.7 kHz',
  '中频增益 · Q 0.8':'Mid gain · Q 0.8','设为 0 关闭低切':'Set to 0 to disable the filter',
  '0% 单声道 · 100% 原始声场':'0% mono · 100% unchanged','压缩后的输出电平':'Post-compression gain'});
const SoundDesk=(()=>{
  const rack=$('effects'),scene=$('deskScene'),bypass=$('deskBypass');
  const tabs=[...$('deskTabs').children],panes=[...$('deskPanes').children];
  // Redraw a small, bounded transfer preview only when a value or tab
  // changes. Use the browser's own filter coefficients, even before play.
  const canvas=$('deskPlot'),pen=canvas.getContext('2d'),N=112;
  let graph,preview,scheduled=0;
  const xs=Float32Array.from({length:N},(_,i)=>20*1000**(i/(N-1)));
  const mag=new Float32Array(N),phase=new Float32Array(N),db=new Float32Array(N);
  function plot(){
    scheduled=0;
    if(rack.hidden||!canvas.offsetWidth)return;
    const f=audio.fx,w=canvas.width,h=canvas.height,p=pen;
    p.clearRect(0,0,w,h);p.lineWidth=2;
    const line=(x,y,x2,y2,stroke)=>{
      p.strokeStyle=stroke;p.beginPath();p.moveTo(x,y);p.lineTo(x2,y2);p.stroke();
    };
    const path=(color,fun)=>{
      p.beginPath();p.strokeStyle=color;
      for(let i=0;i<N;i++){
        const t=i/(N-1),y=bound(fun(t,i),2,h-2);
        if(!i)p.moveTo(0,y);else p.lineTo(w*t,y);
      }
      p.stroke();
    };
    const faint='#ffffff21';
    if(!$('spacePane').hidden){
      canvas.title=I18n.t('预延迟、混响包络和重复回声');
      line(0,h-2,w,h-2,faint);
      const unit=w/3;
      for(let i=1;i*f.delay<=3&&i<28;i++){
        const height=h*Math.sqrt(f.echo*f.feedback**(i-1));
        if(height<1)break;
        line(unit*f.delay*i,h-2,unit*f.delay*i,h-2-height,'#a9beff');
      }
      path('#b9a2ff',t=>h-2-(3*t<f.pre?0:(h-4)*Math.sqrt(f.room)*Math.max(0,1-(3*t-f.pre)/f.decay)**3));
      line(1,h,1,1,'#a9beff');
    }else if(!$('eqPane').hidden){
      canvas.title=I18n.t('均衡响应 · 20 Hz 至 20 kHz');
      line(0,h/2,w,h/2,faint);
      if(!graph){
        preview=new OfflineAudioContext(1,128,audio.ctx?.sampleRate||44100);
        graph=MasterMix.build(preview,preview.createGain(),preview.createDynamicsCompressor());
      }
      db.fill(0);
      for(const [node,frequency,gain] of [[graph.cut,f.cut,0],[graph.low,130,f.eqLow],[graph.mid,f.midHz,f.eqMid],[graph.high,5700,f.eqHigh]]){
        node.frequency.value=frequency;node.gain.value=gain;
        node.getFrequencyResponse(xs,mag,phase);
        for(let i=0;i<N;i++)db[i]+=20*Math.log10(mag[i]||1e-8);
      }
      path('#76dfca',(_,i)=>h/2-db[i]*h/30);
    }else{
      canvas.title=I18n.t('压缩示意 · 输入与输出');
      line(0,h,w,0,faint);
      const knee=f.knee,ratio=1-1/f.ratio;
      path('#ffbb90',t=>{
        const d=(t-1)*54-f.threshold;
        const reduction=d<=-knee/2?0:ratio*(d>=knee/2?d:(d+knee/2)**2/(2*knee));
        return h*(1-t+(reduction-f.trim)/54);
      });
      const at=w*(1+f.threshold/54);line(at,0,at,h,faint);
    }
  }
  function requestPlot(){if(!rack.hidden&&!scheduled)scheduled=requestAnimationFrame(plot);}
  const select=(tab,focus=false)=>{
    const i=tabs.indexOf(tab);
    if(focus)tab.focus({preventScroll:true});
    if(!panes[i].hidden)return;
    for(let j=0;j<tabs.length;j++){
      tabs[j].tabIndex=i===j?0:-1;tabs[j].setAttribute('aria-selected',i===j);
      panes[j].hidden=i!==j;
    }
    Motion.reveal(panes[i],3);requestPlot();
  };
  for(const [i,tab] of tabs.entries()){
    tab.onclick=()=>select(tab);
    tab.onkeydown=e=>{
      let n={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[e.key];
      if(n==null)return;
      e.stopPropagation();e.preventDefault();select(tabs[(n+tabs.length)%tabs.length],true);
    };
  }
  for(const [id,hint] of Object.entries({cut:'设为 0 关闭低切',eqLow:'低频搁架 · 130 Hz',eqHigh:'高频搁架 · 5.7 kHz',
    eqMid:'中频增益 · Q 0.8',width:'0% 单声道 · 100% 原始声场',trim:'压缩后的输出电平'})){
    $('knob-'+id).parentElement.querySelector('label').title=hint;
  }
  function sync(){
    const selected=Object.entries(MasterMix.scenes).find(([,f])=>Object.keys(f).every(k=>Math.abs(f[k]-audio.fx[k])<1e-6));
    scene.value=selected?.[0]??'custom';
    bypass.setAttribute('aria-pressed',!!audio.bypass);
    $('soundDesk').classList.toggle('dryMonitor',!!audio.bypass);
    $('rack').classList.toggle('deskDry',!!audio.bypass);
    requestPlot();
  }
  function change(fx){
    clearTimeout(tailUpdate);
    Object.assign(audio.fx,fx);
    audio.bypass=false;
    audio.update();updateDials();queueDraft();
  }
  scene.onchange=()=>{
    if(MasterMix.scenes[scene.value])change(MasterMix.scenes[scene.value]);
    scene.blur();
  };
  $('deskReset').onclick=()=>{
    const pane=panes.find(p=>!p.hidden);
    change(Object.fromEntries(MasterMix.knobs.filter(([,,id])=>pane.contains($(id))).map(([key])=>[key,MasterMix.scenes.natural[key]])));
  };
  bypass.onclick=()=>{audio.bypass=!audio.bypass;audio.update();sync();};
  audio.onDials=sync;sync();
  I18n.prepare(rack);

  // Peak monitoring is parallel to the final output. Stop polling once
  // the tail has decayed and disconnect both taps whenever the rack closes.
  const bars=[...$('deskMeter').querySelectorAll('b')],levels=[-60,-60];
  const samples=new Float32Array(2048);
  let splitter,taps,frame=0,last=0,lastSound=0,lastPeak=-Infinity,hold=0;
  const peak=$('deskPeak'),gr=$('deskGR');
  const visible=()=>!rack.hidden&&!document.hidden&&!document.body.classList.contains('expanded');
  function detach(){
    if(splitter){audio.output.disconnect(splitter);splitter.disconnect();splitter=taps=null;}
    cancelAnimationFrame(frame);frame=0;last=0;hold=0;lastPeak=-Infinity;
    levels.fill(-60);for(const bar of bars)bar.style.transform='scaleX(0)';
    peak.textContent='−∞ dBFS';gr.textContent='GR 0';peak.classList.remove('hot');
  }
  function draw(t){
    frame=0;
    if(!visible()||!taps){detach();return;}
    const dt=t-last;
    if(dt>=38){
      last=t;
      let top=-Infinity;
      for(let ch=0;ch<2;ch++){
        taps[ch].getFloatTimeDomainData(samples);
        let a=0;for(let i=0;i<samples.length;i++)a=Math.max(a,Math.abs(samples[i]));
        const db=20*Math.log10(a);
        top=Math.max(top,db);
        levels[ch]=Math.max(-60,db,levels[ch]-.035*dt);
        bars[ch].style.transform='scaleX('+bound((levels[ch]+60)/60,0,1)+')';
      }
      if(top>=lastPeak||t>hold){
        lastPeak=top;hold=t+450;
        const label=(top<=-60?'−∞':top.toFixed(1))+' dBFS';
        if(peak.textContent!==label)peak.textContent=label;
        peak.classList.toggle('hot',top>-.9);
      }
      const label='GR '+Math.round(Math.abs(audio.limiter.reduction));
      if(gr.textContent!==label)gr.textContent=label;
      if(top>-60||audio.voices.size)lastSound=t;
      if(t-lastSound>1900){detach();return;}
    }
    frame=requestAnimationFrame(draw);
  }
  function wake(){
    if(frame||!audio.output||!visible())return;
    if(!splitter){
      const c=audio.ctx;
      splitter=c.createChannelSplitter(2);audio.output.connect(splitter);
      taps=[0,1].map(i=>{const tap=c.createAnalyser();tap.fftSize=samples.length;splitter.connect(tap,i);return tap;});
    }
    lastSound=performance.now();frame=requestAnimationFrame(draw);
  }
  const previous=audio.onSound;
  audio.onSound=()=>{previous?.();wake();};
  const refresh=()=>{if(visible()){wake();requestPlot();}else detach();};
  new ResizeObserver(requestPlot).observe(canvas);
  const observer=new MutationObserver(refresh);
  observer.observe(rack,{attributes:true,attributeFilter:['hidden']});
  observer.observe(document.body,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',refresh);
  return {get metering(){return !!splitter;}};
})();
