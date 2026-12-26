'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const frame=()=>new Promise(requestAnimationFrame);
  const settle=async()=>{await frame();await Motion.settled();await frame();await frame();};
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);await ctx.resume();
  const p=Project.create();
  p.bpm=120;p.tempos=[{beat:2,bpm:80}];
  const note=(midiNote,velocity)=>({midiNote,startTime:0,endTime:3.4,velocity});
  const bend=(beat,value)=>({beat,type:'bend',value});
  const cc=(beat,number,value)=>({beat,type:'cc',number,value});
  const n=note(60,103),t=Project.track('0:0',0,{color:'#3888db',notes:[n],
    events:[cc(0,101,0),cc(0,100,0),cc(0,6,4),bend(.45,6500),bend(1.25,-6500),bend(2,0),cc(2.3,11,15),cc(3,64,127),cc(4,64,0)]});
  const t2=Project.track('0:0',1,{color:'#ff7667',notes:[note(64,17),note(67,120)]});
  p.tracks=[t,t2];
  const pick=(canvas,x,y)=>{const dx=canvas.width/canvas.clientWidth,dy=canvas.height/canvas.clientHeight;
    return [...canvas.getContext('2d').getImageData(Math.floor(x*dx),Math.floor(y*dy),1,1).data];};
  const white=(el,x,y,normal,r)=>{
    const d=el.width/el.clientWidth,active=[];
    for(let j=-Math.floor(d*r);j<=Math.floor(d*r);j++){
      const rgb=pick(el,x+(normal?j/d:0),y+(normal?0:j/d));
      if(Math.min(...rgb.slice(0,3))>156)active.push(j/d);
    }
    return active.length?active.reduce((a,v)=>a+v,0)/active.length:NaN;
  };
  try{
    loadProject(p);await settle();roll.row=23;roll.center=64;roll.ppb=110;roll.left=0;roll.draw();
    const before=s.snapshot().data,cy=roll.y(60,t)+roll.row/2;
    const traced=[.9,1.7].map(b=>white(roll.canvas,roll.x(b),cy,false,10));
    assert(traced[0]<-2 && traced[1]>2,'卷帘中心线方向 '+traced);
    assert(roll.info(n,.9).includes('PB +317¢') && roll.info(n,2.7).includes('CC11 15'),'悬停读取弯音范围和表情');
    const dims=[64,67].map(pitch=>{
      let size=0;
      for(let i=0;i<23;i++){
        const [r,g,b]=pick(roll.canvas,roll.x(1),roll.y(pitch,t2)+i);
        if(r-b>30)size++;
      }
      return size;
    });
    assert(dims[1]>dims[0],'力度轮廓 '+dims);
    assert(roll.hit({x:roll.x(.7),y:roll.y(64,t2)+1})?.n===t2.notes[0],'弱音的拖动区域变窄');
    Lanes.select('cc',11);await settle();assert(Lanes.active.number===11,'控制器联动');
    report('卷帘 · 弯音位移 '+traced.map(x=>x.toFixed(1))+' px · 弱强音宽 '+dims+' · 选中控制器、踏板和拖动范围');
    $('performView').click();await settle();
    const canvas=$('fallCanvas'),col=Waterfall.geometry().get(60),h=canvas.clientHeight;
    const trace=at=>white(canvas,col.x,h-s.clock.seconds(at)*h/3.5,true,col.size*.48);
    const offsets=[trace(.9),trace(1.7)];
    assert(offsets[0]>1 && offsets[1]<-1,'音流中心线方向 '+offsets);
    assert(!Waterfall.active() && !s.running && before===s.snapshot().data,'查看曲线改变音符或启动播放');
    const glow=$('flowLight');
    glow.dispatchEvent(new WheelEvent('wheel',{deltaY:-10,cancelable:true}));
    assert(glow.dataset.level==='56%' && !s.beat,'滚轮调光移动了时间轴');
    glow.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowDown',bubbles:true}));
    assert(glow.dataset.level==='52%','键盘调光');
    // Regression: a long hairpin must scroll as one rigid profile. Its
    // attack stays visible and a shorter unison crosses the upper boundary.
    const drone=Project.create();drone.bpm=60;
    const a=Project.track('0:0',0,{color:'#3589ef',notes:[{...note(60,108),startTime:3,endTime:12}],
      events:[cc(3,11,10),cc(3.7,11,66),cc(5,11,125),cc(6,11,81),cc(8,11,32)]});
    const b=Project.track('0:4',1,{color:'#ff7640',notes:[{...note(60,97),startTime:5.4,endTime:5.8}]});
    drone.tracks=[a,b];loadProject(drone);await settle();
    const widths=[];
    for(const at of [.65,.92,1.3,1.72,2.06,2.36,2.72,2.96,3.04,3.24]){
      s.seek(at);Waterfall.request();await frame();await frame();
      const {x,w}=Waterfall.geometry().get(60),y=h-(3.44-at)*h/3.5;
      // Compare with local background and centre, since the title area
      // fades every colour equally as it approaches the upper margin.
      const contrast=px=>{const [r,,b]=pick(canvas,px,y);return b-r;};
      const lower=contrast(x-w*.45),upper=contrast(x);
      assert(upper>lower+10,'采样点被遮盖 '+at+' '+lower+' '+upper);
      let count=0;
      for(let i=-Math.floor(w/2);i<Math.floor(w/2);i++){
        if(contrast(x+i)>lower+(upper-lower)*.55)count++;
      }
      widths.push(count);
    }
    assert(Math.min(...widths)>4 && Math.max(...widths)-Math.min(...widths)<=1,'长音截面在滚动中伸缩 '+widths);
    report('长音 · 头部可见、另一轨进出窗口及从中间定位，固定截面宽度 '+widths.join(' / ')+' px');
    s.noteOn('test',60,90,a);await frame();
    s.control(a,bend(0,6500));await frame();s.control(a,bend(.1,-6500));await frame();
    assert(Waterfall.live().at(-1).ink.bent && Waterfall.live().at(-1).ink.points.at(-1).bend<0,'实时弯音未显示');
    s.noteOff('test');s.allOff();
    report('音流 · 同一音符的升降位移 '+offsets.map(x=>x.toFixed(1))+' px · 变速、灯光、实弹弯音、静止停帧，原工程不变');
  }finally{s.allOff();s.stop();}
};
