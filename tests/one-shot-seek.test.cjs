'use strict';
// Session.seek + real decoded samples. Clock logs AudioBufferSource.start
// and AudioParam targets without opening an audio device.
const test=require('node:test'),assert=require('node:assert/strict');
const {P,E,M,SF2,prepare,note,cc}=require('./playback-harness.cjs');
const {nativeFixture}=require('./sfNative');
const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
const bend=(beat,value)=>({type:'bend',beat,value});
const tune=(beat,id,value)=>[cc(beat,101,0),cc(beat,100,id),cc(beat,6,value)];
function one(events=[],patch='0:124',key=60,channel=0){
  const p=P.create();p.bpm=120;
  p.tracks=[P.track(patch,0,{channel,events,notes:[note(key,0,3)]})];
  return p;
}
function live(p,beat,bank,configure){
  const h=prepare(p,{log:true,bank});configure?.(h);
  h.seek(beat);
  return h.ctx.sources.filter(n=>n.at!=null);
}
const first=s=>s.playbackRate.events[0][1];
const distance=(elapsed,change,a,b)=>a*change+b*(elapsed-change)+
  (a-b)*.004*(1-Math.exp(-(elapsed-change)/.004));
const bank=(...zones)=>new SF2(nativeFixture({zones:zones.length?zones:[{id:0}]}));

test('SMF 0 and 1 · a one-shot survives a late upward change but never restarts after a downward one',()=>{
  for(const format of [0,1])for(const sign of [1,-1]){
    const value=sign>0?8191:-8192;
    for(const events of [
      [...E.rangeEvents(0,12),bend(.3,value)],
      [bend(0,value),...E.rangeEvents(.3,12)],
      tune(.3,2,64+12*sign)
    ]){
      const bytes=M.write(one(events),format),p=M.read(bytes.buffer,'One shot').project;
      const before=JSON.stringify(p),[original]=live(p,0);
      const initial=first(original),target=initial*2**((events[0].type==='bend'?10:12)*
        (events.at(-1).number===6?sign:value/8192)/12);
      const beat=sign>0?1/3:.75,t=beat/2;
      const pos=distance(t,.15,initial,target);
      const duration=original.buffer.duration;
      assert.equal(pos<duration,sign>0);
      assert.equal(t*target<duration,sign<0,'the old estimate crosses the wrong boundary');
      const carried=live(p,beat);
      assert.equal(carried.length,sign>0?1:0);
      if(sign>0){
        close(first(carried[0]),target);
        close(carried[0].offset,pos);
      }
      assert.equal(JSON.stringify(p),before);
    }
  }
});
test('RPN 1 fine, CC121 and simultaneous messages · integrate the earlier rates including 4 ms smoothing',()=>{
  const events=[bend(.02,-8192),cc(.04,121,0),...tune(.04,1,96)];
  const p=one(events,'0:0'),font=bank();
  const [key]=live(p,.08,font);
  const middle=2**(-2/12),last=2**(.5/12);
  const v=middle+(1-middle)*Math.exp(-.01/.004);
  close(first(key),last);
  close(key.offset,distance(.02,.01,1,middle)+distance(.02,0,v,last));
  // The cursor change supplies the new target but has occupied no time yet.
  const [edge]=live(p,.02,font);close(first(edge),middle);close(edge.offset,.01);
  const tied=one([{...bend(0,-8192),midiOrder:[0,3]}],'0:0');
  tied.tracks[0].notes[0].onOrder=[0,2];
  close(live(tied,.06,font)[0].offset,distance(.03,0,1,middle));
  tied.tracks[0].notes[0].onOrder=[0,4];
  close(live(tied,.06,font)[0].offset,.03*middle);
});
test('A–B chase uses the attack patch, the original channel and port, tempo map and practice rate',()=>{
  const p=one([],'0:0'),t=p.tracks[0],font=bank();
  p.range={start:.06,end:.6};p.tempos=[{beat:.02,bpm:60}];
  t.midiPort=4;t.notes[0].startTime=.01;
  p.tracks.push(P.track('0:0',1,{channel:0,midiPort:4,events:[
    ...tune(.02,2,52),{beat:.04,type:'program',value:51},...tune(.2,2,76)
  ]}),P.track('0:0',2,{channel:0,midiPort:5,events:tune(.03,2,76)}));
  const [src]=live(p,.06,font,h=>{h.session.loop=true;h.session.setPracticeRate(1.5);});
  close(first(src),.5);
  close(src.offset,distance(.045/1.5,.005/1.5,1,.5));
  p.tracks[1].events.push(cc(.045,120,0));
  assert.equal(live(p,.06,font).length,0,'all sound off still cuts the key');
});
test('Independent SF2 pitch envelope · TimGM 128:16 ends near 126.6 ms rather than 132 ms',()=>{
  const p=one([],'128:16',29,9),[active]=live(p,.2);
  assert.ok(active.offset>.044&&active.offset<active.buffer.duration);
  assert.ok(live(p,.252).length);
  assert.equal(live(p,.256).length,0);
  // Compare a short linear attack against its integral directly.
  const custom=bank({gen:[[7,1200],[25,-32768],[26,-7200],[27,-1200]]});
  const [v]=live(one([],'0:0'),.02,custom);
  const width=2**(-6),k=Math.LN2/width;
  close(v.offset,Math.expm1(.01*k)/k);
});
test('Loops, custom wheel mapping, vibrato and per-note expression keep their separate chase semantics',()=>{
  const half=tune(.02,2,52);
  const p=one(half,'0:0');
  const [loop]=live(p,.06,bank({gen:[[54,1]]}));
  assert.equal(loop.loop,true);close(loop.offset,.015);
  const [custom]=live(p,.06,bank({mod:[[0x20e,59,0,16]]}));
  close(custom.offset,.015);
  const [vibrato]=live(one([cc(0,1,80),...half,cc(.04,1,0)],'0:0'),.06,bank());
  close(vibrato.offset,.015);
  p.tracks[0].notes[0].expression={range:2,points:[{type:'bend',at:.01,value:0x80000000}]};
  const [mpe]=live(p,.06,bank());
  close(mpe.offset,first(mpe)*.03);
});

test('A large stack shares one bounded scan, with no partial history on an over-budget seek',()=>{
  function dense(count,keys,zones){
    const events=Array.from({length:count},(_,i)=>bend(.04*(i+1)/count,i%2?500:-500));
    const p=one(events,'0:0'),t=p.tracks[0];
    t.notes=Array.from({length:keys},()=>note(60,0,2));
    let reads=0;
    const voices=live(p,.06,bank(...Array.from({length:zones},()=>({id:0}))),h=>{
      const lane=h.session.playbackLanes.get(t);
      lane.events=new Proxy(lane.events,{get(a,k){
        if(typeof k==='string'&&/^\d+$/.test(k))reads++;
        return a[k];
      }});
    });
    return {reads,voices};
  }
  const stack=dense(768,1,32);
  assert.equal(stack.voices.length,32);assert.ok(stack.reads>=768&&stack.reads<1800);
  for(const v of stack.voices){
    close(v.offset,stack.voices[0].offset);
    assert.ok(Math.abs(v.offset-.03*first(v))>1e-5);
  }
  const veryLong=dense(32768,1,4);
  assert.ok(veryLong.reads<64);
  for(const v of veryLong.voices)close(v.offset,.03*first(v));
  const chord=dense(900,8,1);
  assert.equal(chord.voices.length,8);assert.ok(chord.reads<4000);
  close(chord.voices[0].offset,chord.voices[1].offset);
  for(const v of chord.voices.slice(2))close(v.offset,.03*first(v));
});
