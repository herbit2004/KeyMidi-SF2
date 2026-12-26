'use strict';

// MIDI beat clock is transport only. It is deliberately separate from channel
// routing, MIDI learn, the project tempo track and the arming of recording.
class MidiClock {
  constructor(session){
    this.s=session;this.mode='off';this.port=null;this.playing=false;
    this.interval=0;this.times=[];this.position=0;this.locked=false;
  }
  configure(mode='off',port=null){
    if(!['off','send','follow'].includes(mode) || (mode!=='off' && !port))return false;
    if(this.mode===mode && this.port===port)return true;
    if((this.s.recording||this.s.practice) && mode!=='off')return false;
    if(this.s.running && !this.s.recording)this.s.stop(false);
    this.halt();this.mode=mode;this.port=port;this.times=[];this.interval=0;
    this.position=this.s.position;this.changed?.();this.s.change?.('transport');
    return true;
  }
  get bpm(){return this.interval?60000/(24*this.interval):0;}
  map(clock){
    if(this.mode!=='follow' || !this.locked || this.s.recording)return clock;
    const bpm=this.bpm||clock.tempo(this.position).bpm;
    // A constant incoming tempo supersedes local tempo markers for this
    // transport run only. Keep the score's meters, keys and bar numbering.
    const item={beat:0,sec:0,bpm};
    return {...clock,tempos:[item],tempo:()=>item,seconds:b=>b*60/bpm,beat:t=>t*bpm/60};
  }
  send(bytes,at){
    if(this.mode!=='send'||!this.port)return;
    try{this.port.send(bytes,at);}
    catch{
      this.mode='off';this.playing=false;this.port=null;this.changed?.();
      this.s.notify('MIDI 时钟输出已断开');
    }
  }
  halt(){
    if(this.mode==='send' && this.playing){
      // Normal channel events have already been cancelled by MidiPort.stop.
      // A clock-only run (no audible channels) must also drop its lookahead.
      if(!this.s.output?.touched?.size)try{this.port?.clear?.();}catch{}
      this.send([0xfc]);
    }
    this.playing=this.locked=false;this.moment=undefined;
    clearTimeout(this.watchdog);
    this.changed?.();
  }
  prepare(start){
    if(this.mode!=='send')return;
    if(this.playing)this.halt();
    this.next=Math.ceil(start*24-1e-8);this.moment=undefined;
  }
  point(beat,at){
    if(this.mode!=='send')return;
    const v=Math.max(0,Math.min(16383,Math.floor(beat*4+1e-8)));
    this.send([0xf2,v&127,v>>7],at);
  }
  schedule(limit,base,map,now){
    if(this.mode!=='send')return;
    const time=performance.now(),at=b=>time+Math.max(0,base+map.seconds(b)-now)*1000;
    const start=this.playing?this.s.beginBeat:this.s.anchorBeat;
    if(this.moment!==base){
      if(limit<start)return;
      const stamp=at(start);
      if(this.playing)this.send([0xfc],stamp);
      if(start>0)this.point(start,stamp);
      this.send([start>0?0xfb:0xfa],stamp);
      this.next=Math.ceil(start*24-1e-8);this.moment=base;this.playing=this.mode==='send';
    }
    if(!this.s.cycling && !this.s.recording)limit=Math.min(limit,this.s.length);
    // A suspended tab may wake many bars late. Never flood the port with
    // missed clocks. Send a fresh position and continue from the live beat.
    if(base+map.seconds(this.next/24)<now-.09){
      const beat=map.beat(now-base);
      this.send([0xfc],time);this.point(beat,time);this.send([0xfb],time);
      this.next=Math.ceil(beat*24-1e-8);
    }
    while(this.next/24<limit-1e-9 && this.mode==='send'){
      this.send([0xf8],at(this.next/24));this.next++;
    }
  }
  receive(event){
    if(this.mode!=='follow' || this.s.recording || this.port?.id!==event.target?.id)return;
    const [status,lo,hi]=event.data;
    const s=this.s;
    if(status===0xf2){
      if(!(lo>=0&&lo<128&&hi>=0&&hi<128))return;
      this.position=((hi<<7)|lo)/4;
      if(!s.running || this.locked)s.seek(this.position);
      return;
    }
    if(status===0xfc){
      if(this.locked && s.running){
        const position=this.position;
        s.stop(false);s.seek(position);this.position=position;
      }else this.halt();
      return;
    }
    if(status===0xfa || status===0xfb){
      if(s.running)s.stop(false);
      if(status===0xfa)this.position=0;
      this.locked=true;this.ticks=0;this.times=[];
      s.seek(this.position);s.start();
      if(!s.running){this.halt();return;}
      this.position=s.anchorBeat;this.armWatchdog();this.changed?.();return;
    }
    if(status!==0xf8)return;
    const stamp=Number.isFinite(event.timeStamp)?event.timeStamp:performance.now();
    if(this.times.length && (stamp<=this.times.at(-1)||stamp-this.times.at(-1)>600))this.times=[];
    this.times.push(stamp);
    if(this.times.length>13)this.times.shift();
    if(this.times.length>=4){
      const ms=(stamp-this.times[0])/(this.times.length-1);
      if(ms>=2.5 && ms<=500)this.interval=ms;
    }
    if(!this.locked || !s.running)return;
    this.lastPulse=performance.now();
    if(this.ticks++)this.position+=1/24;
    if(s.cycling && this.position>=s.endBeat-1e-8)this.position=s.beginBeat+(this.position-s.endBeat);
    if(!s.cycling && this.position>=s.length){s.stop();return;}
    if(!this.bpm || (this.ticks!==4 && this.ticks%6))return;
    const beat=s.beat,bpm=s.map.tempo(beat).bpm,error=this.position-beat;
    if(Math.abs(error)>Math.max(.085,this.bpm/600) || Math.abs(bpm-this.bpm)>Math.max(1.5,bpm*.025)){
      s.replan(this.position);
    }else{
      // Small phase corrections avoid reattacking every held note on jitter.
      s.origin-=Math.max(-.008,Math.min(.008,error*20/bpm));
    }
    this.changed?.();
  }
  armWatchdog(){
    clearTimeout(this.watchdog);
    this.lastPulse=performance.now();
    const check=()=>{
      if(!this.locked)return;
      const remaining=Math.max(1200,this.interval*5)-performance.now()+this.lastPulse;
      if(remaining>0){this.watchdog=setTimeout(check,remaining+5);return;}
      if(this.s.running)this.s.stop(false);else this.halt();
      this.s.notify('外部时钟中断，已暂停');
    };
    this.watchdog=setTimeout(check,1205);
  }
}
if(typeof module!=='undefined')module.exports=MidiClock;
