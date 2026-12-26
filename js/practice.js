'use strict';

const PracticeScore=(()=>{
  const hand=t=>/(?:左手|left[ -]?hand|\bLH\b)/i.test(t.name)?'left':/(?:右手|right[ -]?hand|\bRH\b)/i.test(t.name)?'right':'';
  function group(p,range,settings){
    const P=typeof module!=='undefined'?require('./project'):Project;
    const timing=P.clock(p),rows=[],selected=new Set(settings.tracks),excluded=new WeakSet();
    const side=settings.hand,split=settings.split??60;
    for(const [i,t] of p.tracks.entries()){
      if(!selected.has(i))continue;
      const assigned=hand(t);
      for(const n of t.notes){
        if(n.muted||!n.velocity||n.startTime>=range.end)continue;
        if(side && side!=='both' && (assigned || (n.midiNote<split?'left':'right'))!==side)continue;
        if(n.endTime>range.start)excluded.add(n);
        if(n.startTime<range.start)continue;
        rows.push({pitch:n.midiNote,beat:n.startTime,time:timing.seconds(n.startTime),t,n});
      }
    }
    rows.sort((a,b)=>a.time-b.time||a.pitch-b.pitch);
    const groups=[];
    let total=0;
    const tolerance=(settings.chordMs??35)/1000;
    for(const row of rows){
      let g=groups.at(-1);
      const repeated=g?.notes.get(row.pitch)?.some(e=>e.t===row.t && row.time-e.time>.008);
      if(!g||row.time-g.time>tolerance || repeated){
        g={beat:row.beat,time:row.time,notes:new Map(),bar:timing.locate(row.beat).bar};
        groups.push(g);
      }
      if(!g.notes.has(row.pitch)){g.notes.set(row.pitch,[]);total++;}
      // One physical press satisfies unisons across tracks. Keep the source
      // voices for keyboard colours, routing and independent repeated notes.
      g.notes.get(row.pitch).push(row);
    }
    return {groups,total,excluded};
  }
  // Standalone compatibility for users of an older session without the
  // temporary playback-rate API. Do not scale an already scaled map twice.
  function scale(map,rate){
    if(rate===1)return map;
    const scaleTempo=t=>({...t,sec:t.sec/rate,bpm:t.bpm*rate});
    return {...map,tempo:b=>scaleTempo(map.tempo(b)),tempos:map.tempos.map(scaleTempo),
      seconds:b=>map.seconds(b)/rate,beat:t=>map.beat(t*rate)};
  }
  return {group,hand,scale};
})();

class PracticeSession {
  constructor(s,settings,notify=()=>{}){
    this.s=s;this.settings=settings;this.notify=notify;
    this.originalRate=s.practiceRate??1;this.originalLoop=s.loop;
    this.range={...settings.range};this.rate=settings.rate??this.originalRate;
    this.tolerance=(settings.tolerance??150)/1000;
    this.repeat=!!settings.repeat;this.round=1;this.best=0;
    this.wait=settings.wait!==false;
    this.build();
  }
  build(){
    const score=PracticeScore.group(this.s.p,this.range,this.settings);
    if(!score.total)throw Error('这个范围没有待练音符');
    this.score=score;this.reset();
  }
  reset(){
    this.index=this.correct=this.wrong=this.missed=0;
    this.hits=new Set();this.errors=new Map();
    this.done=this.waiting=false;this.feedback=null;
  }
  enter(){
    const s=this.s;
    if(s.recording || s.externalClock?.mode==='follow'||s.externalClock?.mode==='send')throw Error('请先停止录音或外部时钟');
    if(s.running)s.stop(false);
    s.allOff();s.loop=false;s.practice=this;
    s.setPracticeRate?.(this.rate);
    s.position=this.range.start;this.notify();s.start();this.notify();
  }
  close(){
    const s=this.s;
    if(s.practice!==this)return;
    if(s.running)s.stop(false);
    s.practice=null;s.loop=this.originalLoop;s.setPracticeRate?.(this.originalRate);
    this.waiting=false;this.notify();s.change('transport');
  }
  get next(){return this.score.groups[this.index];}
  get grade(){
    const count=this.correct+this.missed+this.wrong;
    return count?Math.round(100*this.correct/count):0;
  }
  get stopAt(){return this.wait && this.next?this.next.beat:this.range.end;}
  map(map){
    if(this.s.setPracticeRate){this.rate=this.s.practiceRate;return map;}
    return PracticeScore.scale(map,this.rate);
  }
  skip(n){return this.settings.guide!==true && this.score.excluded.has(n);}
  prepare(record){
    if(record){this.close();return;}
    if(this.done || this.s.position<this.range.start || this.s.position>=this.range.end){
      this.reset();this.s.position=this.range.start;
    }
    this.notify();
  }
  stopped(reset){
    this.waiting=false;
    if(reset){this.reset();this.s.position=this.range.start;}
    this.notify();
  }
  locate(beat){
    const pos=Math.max(this.range.start,Math.min(beat,this.range.end-1e-8));
    this.reset();
    while(this.next && this.next.beat<pos-1e-8)this.index++;
    this.notify();return pos;
  }
  mistake(){
    if(!this.next)return;
    const bar=this.next.bar;
    let trouble=this.errors.get(bar);
    if(!trouble)this.errors.set(bar,trouble={beat:this.next.beat,count:0});
    trouble.count++;
  }
  hardest(){
    let worst;
    for(const part of this.errors.values())if(!worst||part.count>worst.count)worst=part;
    if(!worst)return null;
    const map=this.s.timing,start=Math.max(this.range.start,map.locate(worst.beat).start);
    return {start,end:Math.min(this.range.end,map.ceil(start+1e-5,true))};
  }
  retry(range=this.range,repeat=this.repeat){
    const s=this.s;
    if(s.running)s.stop(false);
    this.range={...range};this.build();this.repeat=repeat;this.round=1;
    s.position=this.range.start;this.notify();s.start();this.notify();
  }
  advance(){
    this.index++;this.hits.clear();
    if(this.waiting){
      const position=this.frozen;this.waiting=false;
      this.s.replan(position);
    }
    this.notify();
  }
  dropLate(beat){
    const map=this.s.map;
    while(this.next&&map.seconds(beat)-map.seconds(this.next.beat)>this.tolerance+1e-8){
      this.missed+=this.next.notes.size-this.hits.size;
      this.feedback={kind:'miss',pitch:[...this.next.notes.keys()].find(k=>!this.hits.has(k))};
      this.mistake();this.advance();
    }
  }
  input(pitch){
    const s=this.s;
    if(!s.running||this.done||pitch<0||pitch>127)return;
    if(!this.wait)this.dropLate(s.beat);
    if(!this.next)return;
    const gap=s.map.seconds(this.next.beat)-s.map.seconds(s.beat);
    if(gap>this.tolerance+1e-8 || !this.next.notes.has(pitch)){
      this.feedback={kind:gap>this.tolerance+1e-8?'early':'wrong',pitch};
      this.wrong++;this.mistake();this.notify();return;
    }
    if(this.hits.has(pitch))return;
    const target=this.next.notes.get(pitch)[0].t;
    this.hits.add(pitch);this.correct++;this.feedback={kind:'hit',pitch};
    if(this.hits.size===this.next.notes.size)this.advance();
    else this.notify();
    return target;
  }
  tick(now){
    if(this.waiting)return true;
    const s=this.s,beat=s.clockBeat(now);
    if(!this.wait)this.dropLate(beat);
    if(this.wait && this.next && beat>=this.next.beat-1e-8){
      this.waiting=true;this.frozen=this.next.beat;
      s.audio.silence(true);s.playing=[];s.output?.stop();s.reference?.stop();
      this.notify();s.change('transport');return true;
    }
    if(beat<this.range.end-1e-8)return false;
    while(this.next){
      this.missed+=this.next.notes.size-this.hits.size;this.mistake();this.index++;this.hits.clear();
    }
    this.best=Math.max(this.best,this.grade);
    const canRaise=this.grade>=90 && this.correct===this.score.total && this.rate<1;
    if(this.repeat){
      const next=canRaise?Math.min(1,this.rate+(this.settings.increment||0)):this.rate;
      this.lastGrade=this.grade;this.round++;this.reset();
      this.rate=next;
      if(s.setPracticeRate && Math.abs(s.practiceRate-next)>1e-8){
        // Changing the public rate while running would replan at the end
        // of the completed round. Restart once at A instead.
        s.stop(false);s.setPracticeRate(next);s.position=this.range.start;s.start();
      }else s.replan(this.range.start);
      this.notify();
    }else{
      this.done=true;s.stop(false);s.position=this.range.end;this.notify();
    }
    return true;
  }
}
if(typeof module!=='undefined')module.exports={PracticeSession,PracticeScore};
