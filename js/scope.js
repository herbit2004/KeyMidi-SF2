'use strict';

class WaveScope {
  constructor(audio,canvas,buttons){
    this.audio=audio;
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.colors=['#c099ff','#54ead2'];
    this.enabled=[true,true];
    this.samples=[new Float32Array(2048),new Float32Array(2048)];
    this.peaks=[0,0];
    this.lastTime=0;
    this.level=.16;
    this.rate=matchMedia('(prefers-reduced-motion:reduce)').matches?12:30;
    this.readout=document.getElementById('waveReadout');
    canvas.onpointermove=e=>{
      if(e.pointerType!=='mouse' || !canvas.parentNode.classList.contains('large'))return;
      this.inspect=Math.max(0,Math.min(1,e.offsetX/canvas.clientWidth));
      if(!this.raf)this.paint();
    };
    canvas.onpointerleave=()=>this.clearInspection();
    this.render=this.render.bind(this);
    for(let i=0;i<2;i++)buttons[i].onclick=()=>{
      this.enabled[i]=!this.enabled[i];
      buttons[i].setAttribute('aria-pressed',this.enabled[i]);
      this.wake();
      this.read();
    };
    audio.onSound=()=>this.wake();
    // A stopped AudioContext or a throttled tab may retain the analyser's
    // last window. A hard all-notes-off should never leave a frozen trace.
    audio.onSilence=()=>{
      cancelAnimationFrame(this.raf);this.raf=0;
      this.peaks.fill(0);this.paint();
    };
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden){this.read();this.wake();}
    });
    this.resizeObserver=new ResizeObserver(()=>{
      const dpr=Math.min(2,devicePixelRatio);
      this.w=canvas.clientWidth;
      this.h=canvas.clientHeight;
      canvas.width=Math.round(this.w*dpr);
      canvas.height=Math.round(this.h*dpr);
      this.ctx.setTransform(dpr,0,0,dpr,0,0);
      this.inspect=null;
      this.paint();
    });
    this.resizeObserver.observe(canvas);
  }
  clearInspection(){
    if(this.inspect==null)return;
    this.inspect=null;
    this.paint();
  }
  wake(){
    if(!this.raf && !document.hidden && (this.enabled[0] || this.enabled[1]))this.raf=requestAnimationFrame(this.render);
  }
  render(time){
    this.raf=0;
    if(time-this.lastTime>=1000/this.rate-1){
      this.lastTime=time;
      this.read();
    }
    if(this.audio.ctx?.state==='running' && (this.audio.voices.size || this.peaks[0] || this.peaks[1]))this.wake();
  }
  read(){
    for(let i=0;i<2;i++){
      const node=this.audio.scopes?.[i], a=this.samples[i];
      let peak=0;
      if(this.enabled[i] && node && this.audio.voices.size){
        node.getFloatTimeDomainData(a);
        for(let j=0;j<a.length;j++)peak=Math.max(peak,Math.abs(a[j]));
      }
      this.peaks[i]=peak>.00002?peak:0;
    }
    this.level=Math.max(.04,this.level*.94,this.peaks[0],this.peaks[1]);
    this.paint();
  }
  paint(){
    const c=this.ctx,w=this.w,h=this.h;
    if(!w || !h)return;
    const mid=h/2, gain=h*.45/this.level;
    c.clearRect(0,0,w,h);
    c.fillStyle='#ffffff22';c.fillRect(0,Math.floor(mid),w,1);
    c.lineCap='round';c.lineJoin='round';c.lineWidth=h>70?1.65:1.35;
    // Both traces use the same time window and gain. A translucent overlay
    // keeps both colors visible where the signals intersect.
    const samples=this.samples[0].length;
    const points=Math.min(samples,Math.ceil(w*1.75));
    for(let i=0;i<2;i++){
      if(!this.enabled[i] || !this.peaks[i])continue;
      const a=this.samples[i];
      c.beginPath();
      for(let j=0;j<=points;j++){
        const v=a[Math.round(j/points*(samples-1))];
        const x=j*w/points,y=mid-v*gain;
        if(j===0)c.moveTo(x,y);
        else c.lineTo(x,y);
      }
      c.strokeStyle=this.colors[i];
      c.globalAlpha=.92;
      c.stroke();
      c.lineTo(w,mid);c.lineTo(0,mid);c.closePath();
      c.globalAlpha=.085;
      c.fillStyle=this.colors[i];c.fill();
    }
    c.globalAlpha=1;
    if(this.inspect==null || !this.audio.ctx || !this.peaks.some(Boolean)){
      if(!this.readout.hidden)this.readout.hidden=true;
      return;
    }
    const x=this.inspect*w,index=Math.round(this.inspect*(samples-1));
    c.fillStyle='#ffffff77';c.fillRect(Math.floor(x),0,1,h);
    const values=[];
    for(let i=0;i<2;i++)if(this.peaks[i]){
      const value=this.samples[i][index];
      c.fillStyle=this.colors[i];
      c.beginPath();c.arc(x,mid-value*gain,3,0,Math.PI*2);c.fill();
      values.push((i?'回放 ':'演奏 ')+value.toFixed(3));
    }
    this.readout.hidden=false;
    this.readout.style.left=this.inspect>.5?'12%':'auto';
    this.readout.style.right=this.inspect>.5?'auto':'7%';
    this.readout.textContent=((index+1-samples)*1000/this.audio.ctx.sampleRate).toFixed(1)+' ms · '+values.join(' / ');
  }
}
