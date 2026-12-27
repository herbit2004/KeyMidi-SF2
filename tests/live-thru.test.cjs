'use strict';
// Execute the same hardware input handler as the device panel with a
// deterministic, in-memory Web MIDI port. No browser, driver or network.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const Project=global.Project=require('../js/project'),Midi=global.Midi=require('../js/midi');
const Session=require('../js/session'),Port=require('../js/devices');
global.bound=(v,a,b)=>Math.max(a,Math.min(v,b));
const source=fs.readFileSync(path.join(__dirname,'../js/devices.js'),'utf8');
const track=(ch,i=0,extra={})=>Project.track('0:0',i,{channel:ch,...extra});
const zone=extra=>({...Project.baseZone,...extra});
const cc=(beat,number,value)=>({type:'cc',beat,number,value});
function setup({tracks=[track(3)],route='selected',layers=false,allow=()=>true,throwAt}={}){
  const p=Project.create();p.tracks=tracks;p.layers=layers;
  const log=[],notes=[],tails=[],notices=[],timers=new Map();
  let now=32,handle=0,clears=0;
  const font={index:new Map(tracks.map(t=>[t.patch,{}])),match:(p,n)=>allow(n)?[{}]:[]};
  const audio={ctx:{currentTime:0},font,start(){},bankFor:()=>font,silence(){},tick(){},
    play(t,n,v){notes.push([t,n,v]);return ()=>tails.push([t,n]);},fx:{},update(){}};
  const s=new Session(audio,()=>{},e=>notices.push(e));s.load(p);
  const port={id:'OUT',state:'connected',clear(){clears++;},send(d,time){
    if(throwAt?.(d))throw Error('disconnected');
    assert.ok(Port.channelMessage(d));log.push([...d]);
  }};
  const ctx={s,Project,Midi,audio,bound,dialog:{open:false},dials:[['volume','','',0,1,.01]],
    performance:{now:()=>now},setTimeout:(f,dt)=>{const id=++handle;timers.set(id,{at:now+dt,f});return id;},
    clearTimeout:id=>timers.delete(id),toast:e=>notices.push(e),active(){},$(){return {};},updateDials(){},queueDraft(){}};
  const api=vm.runInNewContext(source+`
    ;({input:midiMessage,make:p=>new MidiPort(p,toast),route:v=>route=v,
    learn:()=>learning='volume',clear:()=>learned.clear(),disconnect:disconnectMidi,
    connect:(input,port)=>{midiAccess={inputs:new Map([[input.id,input]]),outputs:new Map([[port.id,port]])};midiInputs();},
    refresh:midiInputs})`,ctx);
  api.route(route);
  const out=s.output=api.make(port);out.routeProject(s);
  const send=(id,...data)=>api.input({target:{id},data:Uint8Array.from(data)});
  const hw=(...data)=>send('A',...data);
  const opt=()=>{out.thru=true;out.thruControls=true;};
  const later=ms=>{
    now+=ms;
    for(const [id,t] of timers)if(t.at<=now){timers.delete(id);t.f();}
  };
  return {s,p,out,api,port,hw,send,opt,log,notes,tails,notices,later,timers,clears:()=>clears};
}
test('Live controls are an independent, output-local opt-in that needs note thru',()=>{
  const {s,out,hw,log,opt,api,port}=setup();
  assert.equal(out.thru,false);assert.equal(out.thruControls,false);
  out.thruControls=true;assert.equal(out.thruControls,false);
  hw(224,5,98);hw(144,60,100);hw(128,60,49);assert.deepEqual(log,[]);
  out.thru=true;hw(176,64,127);hw(144,61,92);hw(128,61,47);
  assert.deepEqual(log,[[179,0,0],[179,32,0],[195,0],[147,61,92]]);
  hw(176,64,0);assert.deepEqual(log.at(-1),[131,61,0]);assert.equal(s.live.size,0);
  opt();hw(208,62);assert.deepEqual(log.at(-1),[211,62]);
  out.thru=false;assert.equal(out.thruControls,false);assert.deepEqual(log.at(-1),[211,0]);
  out.thru=true;assert.equal(out.thruControls,false);
  const next=api.make(port);next.thru=true;assert.equal(next.thruControls,false);
});
test('Physical release, velocity LSB and two pedals precede the local tail exactly once',()=>{
  const {s,out,hw,log,opt,tails}=setup();opt();
  hw(176,84,49);hw(176,88,31);assert.equal(log.length,0);
  hw(144,60,101);hw(176,66,111);hw(176,64,97);hw(176,88,76);hw(128,60,43);
  assert.deepEqual(log,[[179,0,0],[179,32,0],[195,0],[179,84,49],[179,88,31],[147,60,101],
    [179,66,111],[179,64,97],[179,88,76],[131,60,43]]);
  assert.equal(tails.length,0);assert.equal(s.live.size,1);assert.equal(out.live.size,0);
  hw(176,66,0);assert.equal(s.live.size,1);
  hw(176,64,0);assert.equal(s.live.size,0);assert.equal(tails.length,1);
  assert.deepEqual(log.slice(-2),[[179,66,0],[179,64,0]]);
});
test('Repeated input id under sustain and multiple controllers cannot release a new attack via an old tail',()=>{
  const {send,hw,opt,s,log,out}=setup({tracks:[track(3),track(4,1)]});opt();
  hw(176,64,127);hw(144,60,85);hw(128,60,42);
  s.choose(1);hw(144,60,91);send('B',144,60,87);
  hw(176,64,0);assert.equal(out.live.size,2);
  send('B',128,60,64);hw(144,60,0);assert.equal(s.live.size,0);
  assert.deepEqual(log.filter(d=>d[0]>>4===8||d[0]>>4===9&&!d[2]),[[131,60,42],[132,60,64],[148,60,0]]);
  assert.deepEqual(log.filter(d=>d[1]===64),[[179,64,127],[179,64,0]]);
});
test('Prefixes are isolated by source and input channel, survive unrelated ups and get consumed on rejected keys',()=>{
  const {send,hw,log,opt}=setup({allow:n=>n!==61});opt();
  hw(144,54,78);hw(176,84,37);hw(176,88,89);send('B',144,62,95);
  hw(145,65,92);hw(144,54,0);hw(144,63,92);
  assert.deepEqual(log.slice(4),[[147,62,95],[147,65,92],[179,88,89],[147,54,0],[179,84,37],[147,63,92]]);
  log.length=0;
  hw(176,88,98);hw(176,84,40);hw(144,61,87);hw(144,60,81);
  hw(176,88,4);hw(128,90,44);hw(128,60,22);
  assert.deepEqual(log,[[147,60,81],[131,60,22]]);
});
test('Each layer uses its assigned output, duplicate physical channel controls and notes are suppressed',()=>{
  const tracks=[track(4,0,{zone:zone()}),track(4,1,{zone:zone()}),track(null,2,{zone:zone({low:65})})];
  const {s,hw,log,notes,opt}=setup({tracks,layers:true});opt();
  hw(224,51,77);hw(208,51);hw(176,64,103);hw(176,88,44);hw(144,60,92);hw(160,60,61);
  hw(176,88,21);hw(128,60,71);hw(176,64,0);
  assert.equal(notes.length,2);assert.equal(s.live.size,0);
  assert.deepEqual(log.filter(d=>d[0]>>4===14),[[228,51,77],[224,51,77]]);
  assert.deepEqual(log.filter(d=>d[0]>>4===13),[[212,51],[208,51]]);
  assert.deepEqual(log.filter(d=>d[1]===64),[[180,64,103],[176,64,103],[180,64,0],[176,64,0]]);
  assert.deepEqual(log.filter(d=>d[0]>>4===10),[[164,60,61],[164,60,0]]);
  assert.deepEqual(log.filter(d=>d[0]>>4===8||d[0]>>4===9||d[1]===88),[[180,88,44],[148,60,92],[180,88,21],[132,60,71]]);
});
test('A held key keeps poly pressure and sostenuto on its original physical channel when selection changes',()=>{
  const {s,hw,log,opt}=setup({tracks:[track(3),track(5,1)]});opt();
  hw(144,57,80);hw(176,66,100);s.choose(1);
  hw(160,57,91);hw(128,57,82);assert.equal(s.live.size,1);
  hw(176,66,9);assert.equal(s.live.size,0);
  assert.deepEqual(log.slice(-5),[[179,66,100],[163,57,91],[131,57,82],[163,57,0],[179,66,9]]);
});
test('Channel routing, file ports, conflicting groups and failed assignment are respected before controls or keys leave',()=>{
  const tracks=[track(3),track(4,1),track(3,2,{midiPort:1})];
  const {s,hw,out,log,opt,notices}=setup({tracks,route:'channels'});opt();
  hw(227,9,87);hw(147,60,83);hw(131,60,64);assert.deepEqual(log,[]);
  out.filePort=0;hw(228,3,71);hw(180,88,96);hw(148,65,69);hw(132,65,5);
  assert.deepEqual(log[0],[228,3,71]);assert.deepEqual(log.slice(-3),[[180,88,96],[148,65,69],[132,65,5]]);
  log.length=0;s.choose(2);hw(227,0,75);hw(179,1,34);assert.deepEqual(log,[]);
  const other=setup({layers:true,tracks:[track(2,0,{zone:zone()}),track(2,1,{zone:zone(),midiGroup:2})]});
  other.opt();other.hw(224,8,74);other.hw(176,88,29);other.hw(144,60,87);
  assert.deepEqual(other.log,[]);assert.ok(other.notices.length);assert.equal(notices.length,0);
});
test('Mode, local, RPN/NRPN, unknown controllers, clock, SysEx and learned CC never pass through the performance lane',()=>{
  const {api,hw,s,log,opt}=setup();opt();
  for(const k of [0,6,32,38,96,97,98,99,100,101,102,119,120,121,122,123,124,125,126,127])hw(176,k,71);
  for(const row of [[192,0],[240,125,247],[247,252],[248],[249],[176,8],[176,7,128],[224,0,0,1],[176,7,80,144,60,90]])hw(...row);
  api.learn();hw(176,11,88);hw(176,11,55);
  assert.ok(s.audio.fx.volume>0);assert.deepEqual(log,[]);
  api.clear();hw(176,11,70);assert.deepEqual(log,[[179,11,70]]);
  s.control(s.current,{type:'bend',value:700},false);assert.equal(log.length,1);
});
test('Continuous bursts retain the final value and correct MSB/LSB order, without a permanent timer',()=>{
  const {hw,opt,log,later,timers}=setup();opt();
  for(let i=0;i<5000;i++)hw(224,i&127,(i>>7)&127);
  assert.deepEqual(log,[[227,0,0]]);assert.equal(timers.size,1);
  later(10);assert.equal(timers.size,0);assert.deepEqual(log.at(-1),[227,4999&127,4999>>7]);
  log.length=0;
  hw(176,11,65);hw(176,43,72);hw(176,11,76);hw(176,43,60);hw(176,11,82);hw(176,43,121);
  hw(176,88,55);hw(144,60,92);later(12);
  assert.deepEqual(log.filter(d=>d[1]===11||d[1]===43),[[179,11,65],[179,43,72],[179,11,82],[179,43,121]]);
  assert.deepEqual(log.slice(-2),[[179,88,55],[147,60,92]]);assert.equal(timers.size,0);
  hw(176,11,82);later(10);assert.deepEqual(log.at(-1),[179,11,82]);
});
test('Turning off controls cancels unsent changes, resets only touched dimensions and preserves physical note pairing',()=>{
  const {s,hw,opt,log,out,later,clears,timers}=setup();opt();
  hw(144,60,85);hw(224,9,89);hw(224,15,78);hw(176,74,92);hw(176,88,51);hw(208,84);hw(176,64,73);
  assert.equal(timers.size,1);log.length=0;out.thruControls=false;
  assert.deepEqual(log,[[227,0,64],[179,74,64],[211,0],[179,64,0]]);
  assert.equal(timers.size,0);assert.equal(clears(),0);later(50);assert.equal(log.length,4);
  hw(128,60,53);assert.equal(s.live.size,1);hw(176,64,0);
  assert.deepEqual(log.at(-1),[131,60,0]);assert.equal(out.live.size,0);
  out.thruControls=true;hw(144,61,90);assert.ok(!log.some(d=>d[1]===88));
  out.thru=false;assert.deepEqual(log.at(-1),[131,61,0]);assert.equal(out.live.size,0);
  hw(128,61,53);assert.equal(log.filter(d=>d[0]===131).length,2);
});
test('CC121 clears the addressed performance state only, including prefixes and stale scheduled samples',()=>{
  const {hw,s,opt,log,timers,later}=setup({tracks:[track(2),track(4,1)],route:'channels'});opt();
  hw(226,0,75);hw(228,1,89);hw(226,3,91);hw(178,84,47);hw(178,88,56);
  hw(178,121,0);assert.equal(timers.size,0);hw(146,60,91);hw(130,60,5);later(25);
  assert.deepEqual(log.filter(d=>d[0]>>4===14),[[226,0,75],[228,1,89],[226,0,64]]);
  assert.ok(!log.some(d=>[121,84,88].includes(d[1])));
  s.allOff();assert.deepEqual(log.at(-1),[228,0,64]);
});
test('Switching input or stopping discards pending data, and an output exception cannot keep a timer running',()=>{
  const {api,s,hw,opt,out,port,log,later,timers}=setup();opt();
  api.connect({id:'A',state:'connected'},port);
  hw(224,3,75);hw(224,39,90);hw(176,88,119);assert.equal(timers.size,1);
  api.refresh();assert.equal(timers.size,0);later(80);
  assert.deepEqual(log,[[227,3,75],[227,0,64]]);
  hw(144,59,89);assert.ok(!log.some(d=>d[1]===88));
  hw(176,11,77);hw(176,11,79);out.stop();const n=log.length;later(80);
  assert.equal(log.length,n);assert.equal(timers.size,0);api.disconnect();assert.equal(s.output,null);
  const bad=setup({throwAt:d=>d[0]===211&&d[1]===72});
  bad.opt();bad.hw(224,33,77);bad.hw(224,37,74);bad.hw(208,72);
  assert.equal(bad.out.failed,true);assert.equal(bad.timers.size,0);
  assert.deepEqual(bad.log,[[227,33,77],[227,0,64]]);
  assert.equal(bad.notices.length,1);bad.hw(144,60,94);bad.later(50);assert.equal(bad.log.length,2);
});
test('Turning controls off while playback runs restores the current lane, with no interruption of scheduled notes',()=>{
  const t=track(3,0,{notes:[{midiNote:72,startTime:0,endTime:4,velocity:74}],events:[
    cc(0,7,92),cc(.5,7,72),cc(.25,11,80),{beat:1,type:'bend',value:1600}]});
  const {s,opt,out,hw,log,clears}=setup({tracks:[t]});opt();
  out.prepare(s);out.seek(0,4);s.running=true;s.anchorTime=0;s.anchorBeat=0;s.map=s.timing;
  s.origin=0;s.cycleSeconds=0;s.audio.ctx.currentTime=s.timing.seconds(1.5);
  hw(176,7,33);hw(176,11,99);hw(224,0,125);log.length=0;
  out.thruControls=false;
  assert.deepEqual(log,[[179,7,72],[179,11,80],[227,64,76]]);
  assert.equal(clears(),0);assert.ok(out.messages.length);s.running=false;
});
test('Session tokens are separate from the public liveOn/liveOff id contract',()=>{
  const {s,out,log,opt}=setup();opt();
  out.liveOn('k',s.current,59,99,s.current.patch);out.liveOff('k',38);
  assert.deepEqual(log.slice(-2),[[147,59,99],[131,59,38]]);assert.equal(out.live.size,0);
});
test('The input pedal and space bar combine without a premature up, even across a controller reset',()=>{
  const {s,hw,log,opt}=setup();opt();
  s.sustain('space',true);hw(176,64,100);hw(144,60,87);hw(128,60,42);
  hw(176,121,0);assert.equal(s.live.size,1);
  assert.ok(!log.some(d=>d[1]===64&&d[2]<64),'space bar still down');
  s.sustain('space',false);assert.equal(s.live.size,0);
  assert.equal(log.filter(d=>d[0]===131).length,1);
  assert.deepEqual(log.at(-1),[179,64,0]);
});
test('Changing the active track channel cannot strand a pedal, bend or velocity prefix on its old address',()=>{
  const {s,log,hw,opt,later}=setup();opt();
  hw(176,64,120);hw(144,60,97);hw(128,60,42);hw(224,0,74);hw(224,0,77);hw(176,88,4);
  s.setChannel(s.current,6);s.commit();later(50);
  assert.ok(log.some(d=>d.join()==='179,64,0'));assert.ok(log.some(d=>d.join()==='227,0,64'));
  assert.ok(!log.some(d=>d.join()==='227,0,77'));
  hw(176,64,0);hw(144,60,93);hw(128,60,54);
  assert.deepEqual(log.slice(-2),[[150,60,93],[134,60,54]]);assert.ok(!log.some(d=>d[1]===88));
});
test('A mode release never forwards the mode command or leaves pressure addressed to a released key',()=>{
  const {s,log,hw,opt,later}=setup();opt();
  hw(144,60,91);hw(160,60,71);hw(176,123,0);hw(160,60,81);later(20);
  assert.equal(s.live.size,0);assert.ok(!log.some(d=>d[1]===123));
  assert.deepEqual(log.filter(d=>d[0]===163),[[163,60,71],[163,60,0]]);
});
test('Orphaned learned pedal controls cannot stay down after learn is armed mid-gesture',()=>{
  const {s,log,hw,opt,api}=setup();opt();
  hw(176,64,127);hw(144,60,91);hw(128,60,47);api.learn();hw(176,64,0);
  assert.deepEqual(log.at(-1),[179,64,0]);assert.equal(s.live.size,0);
});
test('A high-rate control sweep across all channels drains in small batches with complete end points',()=>{
  const {hw,opt,later,timers,log}=setup({tracks:Array.from({length:16},(_,i)=>track(i,i)),route:'channels'});opt();
  for(let i=0;i<125;i++)for(let ch=0;ch<16;ch++){
    hw(224|ch,i,76);hw(176|ch,74,i);
  }
  assert.ok(log.length<=8);assert.equal(timers.size,1);
  for(let i=0;i<8;i++){
    const n=log.length;later(10);assert.ok(log.length-n<=8,'large timer burst');
  }
  assert.equal(timers.size,0);
  for(let ch=0;ch<16;ch++){
    assert.deepEqual(log.filter(d=>d[0]===(224|ch)).at(-1),[224|ch,124,76]);
    assert.deepEqual(log.filter(d=>d[0]===(176|ch)).at(-1),[176|ch,74,124]);
  }
});
test('The high and low halves of active automation are restored in order even if only one half was touched',()=>{
  const t=track(3,0,{notes:[{midiNote:72,startTime:0,endTime:4,velocity:74}],events:[cc(0,11,88),cc(.1,43,91)]});
  const {s,out,opt,hw,log}=setup({tracks:[t]});opt();
  out.prepare(s);out.seek(0,4);s.running=true;s.anchorTime=0;s.anchorBeat=0;s.map=s.timing;
  s.origin=0;s.cycleSeconds=0;s.audio.ctx.currentTime=s.timing.seconds(1.5);
  hw(176,11,93);log.length=0;out.thruControls=false;
  assert.deepEqual(log,[[179,11,88],[179,43,91]]);s.running=false;
});
test('Thru coalescing never coalesces the source recording or extends its physical key duration',()=>{
  const {s,p,hw,opt,log}=setup();opt();
  try{
    s.start(true);const at=b=>s.audio.ctx.currentTime=s.anchorTime+s.map.seconds(b);
    at(.25);hw(176,88,13);hw(144,60,89);
    for(let i=1;i<=37;i++){at(.25+i/100);hw(224,i,81);}
    at(.75);hw(176,64,98);at(1);hw(176,88,76);hw(128,60,53);
    at(1.25);hw(176,64,0);at(2);s.stop(false);
    assert.equal(p.tracks[0].events.filter(e=>e.type==='bend').length,37);
    assert.ok(log.filter(d=>d[0]===227).length<6);
    const n=p.tracks[0].notes[0];
    assert.equal(n.release,53);assert.ok(Math.abs(Project.events.keyUp(n,p)-1)<1e-6);
    assert.equal(n.endTime,1.25);assert.deepEqual(log.filter(d=>d[0]===131),[[131,60,53]]);
  }finally{if(s.running)s.stop();}
});
test('A pedal-up still reaches a held channel after selecting an unrelated source port in split input mode',()=>{
  for(const k of [64,66]){
    const {s,hw,out,opt,log}=setup({tracks:[track(3),track(4,1,{midiPort:1})],route:'channels'});
    out.filePort=0;opt();hw(147,60,87);hw(179,k,127);hw(131,60,45);assert.equal(s.live.size,1);
    s.choose(1);hw(179,k,0);
    assert.deepEqual(log.at(-1),[179,k,0]);assert.equal(s.live.size,0);
  }
});
test('Continuous damper messages cannot move a held pedal from the previous track to the new selection',()=>{
  const {s,hw,opt,log}=setup({tracks:[track(3),track(4,1)]});opt();
  hw(176,64,72);hw(144,60,93);hw(128,60,40);s.choose(1);hw(176,64,102);hw(176,64,0);
  assert.deepEqual(log.at(-1),[179,64,0]);assert.equal(s.live.size,0);
  assert.ok(!log.some(d=>d[0]===180&&d[1]===64));
});
test('A held source owns its release prefix after selecting another track and another source cannot steal it',()=>{
  const {s,hw,send,opt,log}=setup({tracks:[track(3),track(4,1)]});opt();
  hw(144,60,93);s.choose(1);hw(176,88,72);send('B',144,60,90);hw(128,60,47);
  assert.deepEqual(log.slice(-2),[[179,88,72],[131,60,47]]);
});
test('Two physical sostenuto sources may share a channel without the first pedal-up dropping the other capture',()=>{
  const {s,hw,send,opt,log}=setup();opt();
  hw(144,60,93);hw(176,66,127);send('B',176,66,110);hw(128,60,60);
  hw(176,66,0);assert.equal(s.live.size,1);assert.ok(!log.some(d=>d[1]===66&&d[2]===0));
  send('B',176,66,0);assert.equal(s.live.size,0);assert.deepEqual(log.at(-1),[179,66,0]);
});
test('Disconnect sends an explicit partner to each live attack before discarding the port',()=>{
  const {hw,opt,api,log}=setup();opt();
  hw(144,60,93);hw(144,62,84);api.disconnect();
  assert.deepEqual(log.filter(d=>d[0]===131),[[131,60,0],[131,62,0]]);
});
test('A live controller already present in the project cannot be reintroduced by stale input after switching',()=>{
  const {api,port,hw,opt,log}=setup();opt();
  const input={id:'A',state:'connected'};api.connect(input,port);hw(224,0,77);
  input.state='disconnected';api.refresh();log.length=0;
  input.onmidimessage?.({target:input,data:[224,0,71]});
  assert.deepEqual(log,[]);
});
test('Enabling live controls while a pedal is already down keeps the old software hold until its up',()=>{
  for(const k of [64,66]){
    const {out,hw,log}=setup();out.thru=true;
    hw(144,60,90);hw(176,k,127);out.thruControls=true;hw(176,88,76);hw(128,60,54);
    assert.ok(!log.some(d=>d[0]===131),'The receiver never got a pedal down');
    hw(176,k,0);assert.deepEqual(log.filter(d=>d[0]===131||d[1]===88),[[179,88,76],[131,60,54]]);
  }
});
test('An application key split with the same explicit channel on two layers sends one complete physical pair',()=>{
  const tracks=[track(3,0,{zone:zone()}),track(3,1,{zone:zone()})];
  const {s,opt,log,notes}=setup({tracks,layers:true});opt();
  s.noteOn('Space-test',61,83);s.noteOff('Space-test');
  assert.equal(notes.length,2);
  assert.deepEqual(log.filter(d=>[8,9].includes(d[0]>>4)),[[147,61,83],[131,61,0]]);
});
test('Poly pressure for a shared physical pitch remains until the last source lifts its key',()=>{
  const {hw,send,opt,log}=setup();opt();
  hw(144,60,93);send('B',144,60,54);send('B',160,60,87);hw(128,60,43);
  assert.ok(!log.some(d=>d[0]===163&&d[2]===0));
  send('B',128,60,12);assert.deepEqual(log.at(-1),[163,60,0]);
});
test('A sweep from a refused group may not flood device warnings',()=>{
  const tracks=[track(2,0,{zone:zone()}),track(2,1,{zone:zone(),midiGroup:2})];
  const {hw,opt,log,notices}=setup({tracks,layers:true});opt();
  for(let i=0;i<500;i++)hw(224,i&127,70);
  assert.deepEqual(log,[]);assert.equal(notices.length,1);
});
test('Channel reset keeps volume, pan and effect controls. Disabling thru can still return them to neutral',()=>{
  const {hw,opt,out,log,later}=setup();opt();
  hw(176,7,92);hw(176,10,41);hw(176,91,75);hw(176,11,42);
  hw(176,7,97);log.length=0;hw(176,121,0);later(10);
  assert.deepEqual(log,[[179,11,127],[179,7,97]]);
  log.length=0;out.thruControls=false;
  assert.deepEqual(log,[[179,7,100],[179,10,64],[179,91,40]]);
});
test('Reset on a shared output forgets the old sostenuto sources before the next gesture',()=>{
  const {hw,opt,send,s,log}=setup();opt();
  send('B',176,66,127);hw(176,121,0);log.length=0;
  hw(144,60,85);hw(176,66,127);hw(128,60,56);hw(176,66,0);
  assert.equal(s.live.size,0);assert.deepEqual(log.at(-1),[179,66,0]);
});
test('A document requiring an explicit port suspends live controls until the next opt-in',()=>{
  const {s,out,hw,opt,log}=setup();opt();
  hw(176,74,99);hw(176,88,12);
  const p=Project.create();p.tracks=[track(3),track(4,1,{midiPort:1})];
  s.load(p);
  assert.equal(out.thru,true);assert.equal(out.thruControls,false);
  assert.ok(log.some(d=>d.join()==='179,74,64'));
  log.length=0;out.filePort=0;hw(224,0,77);assert.equal(log.length,0);
  out.thruControls=true;hw(144,60,97);assert.ok(!log.some(d=>d[1]===88));
});
test('A space bar pedal released after selecting another track cannot strand the previous output',()=>{
  const {s,log,opt}=setup({tracks:[track(3),track(4,1)]});opt();
  s.sustain('space',true);s.choose(1);s.sustain('space',false);
  assert.deepEqual(log,[[179,64,127],[179,64,0]]);
});
test('All 64 combinations of repeated-key gestures, pedal timing, rerouting and toggles end with balanced pairs',()=>{
  for(let bits=0;bits<64;bits++){
    const {s,hw,out,opt,log,timers,later}=setup({tracks:[track(3),track(5,1)]});
    out.thru=true;
    if(!(bits&1))opt();
    hw(176,84,55);hw(176,88,91);hw(144,60,92);
    const pedal=bits&2?66:64;
    hw(176,pedal,90);opt();hw(224,89,90);hw(224,45,74);
    if(bits&4)s.choose(1);
    if(bits&8)out.thruControls=false;
    hw(176,88,51);hw(128,60,77);
    if(bits&16)out.thru=false;
    opt();hw(176,88,35);hw(144,60,83);
    if(bits&32)hw(176,pedal,0);
    hw(176,88,98);hw(144,60,0);s.allOff();
    later(80);assert.equal(timers.size,0);assert.equal(s.live.size,0);assert.equal(out.live.size,0);
    const active=new Map(),pedals=new Map();
    for(let i=0;i<log.length;i++){
      const [status,k,v]=log[i],type=status>>4,ch=status&15,key=128*ch+k;
      if(type===8||type===9){
        const n=(active.get(key)||0)+(type===9&&v?1:-1);
        assert.ok(n>=0,'Orphan release in '+bits);active.set(key,n);
      }
      if(type===11&&(k===64||k===66))pedals.set(key,v);
      if(type===11&&(k===84||k===88)){
        const j=k===84&&log[i+1]?.[1]===88?i+2:i+1;
        assert.equal(log[j][0]&15,ch);
        assert.ok([8,9].includes(log[j][0]>>4),'Orphan prefix in '+bits);
      }
      assert.ok(type!==11||k<120);
    }
    assert.equal(log.filter(d=>d[0]>>4===9&&d[2]).length,2,'Attacks in '+bits);
    for(const n of active.values())assert.equal(n,0,'Unreleased key in '+bits);
    for(const v of pedals.values())assert.ok(v<64,'Stuck pedal in '+bits);
  }
});
test('After dropping back to notes only a software pedal tail may not steal the next track’s release',()=>{
  const {s,hw,out,opt,log}=setup({tracks:[track(3),track(5,1)]});opt();
  hw(176,64,127);out.thruControls=false;
  hw(144,62,88);hw(128,62,34);s.choose(1);hw(144,62,78);
  hw(176,64,0);assert.deepEqual(log.at(-1),[131,62,0]);
  hw(128,62,83);assert.deepEqual(log.at(-1),[133,62,0]);
  assert.equal(out.live.size,0);
});
test('CC88 is consumed exactly once on either release form, including a deferred zero-velocity Note On',()=>{
  for(const deferred of [false,true])for(const status of [128,144]){
    const {hw,opt,out,log}=setup();out.thru=true;
    if(!deferred)opt();
    hw(144,60,103);hw(176,64,127);opt();
    hw(176,88,59);hw(status,60,0);hw(176,64,0);hw(144,62,81);
    const i=log.findIndex(d=>d[0]===179&&d[1]===88);
    assert.ok(i>0);
    assert.deepEqual(log[i+1],[status|3,60,0]);
    assert.equal(log.filter(d=>d[0]===179&&d[1]===88).length,1);
  }
});
test('Only zero-velocity Note On releases bound to a recorded CC88 retain their status, with and without thru',()=>{
  for(const mode of ['none','notes','controls']){
    const {s,p,hw,out,opt}=setup();
    if(mode==='none')s.output=null;
    if(mode==='notes')out.thru=true;
    if(mode==='controls')opt();
    hw(176,88,11);
    try{
      s.start(true);const at=b=>s.audio.ctx.currentTime=s.anchorTime+s.map.seconds(b);
      at(.25);hw(144,60,82);at(.5);hw(144,60,0);
      at(.75);hw(144,61,80);at(1);hw(176,88,0);hw(144,61,0);
      at(1.25);hw(144,62,79);at(1.5);hw(176,88,123);hw(128,62,0);
      at(1.75);hw(144,63,87);at(2);hw(176,88,89);hw(176,121,0);hw(144,63,0);
      at(2.25);hw(144,64,82);at(2.5);hw(176,88,58);hw(176,64,127);at(2.75);hw(144,64,0);
      at(3);hw(176,64,0);at(3.25);hw(176,88,29);hw(144,65,65);
      at(3.5);hw(144,65,0);at(3.75);s.stop(false);
      const t=p.tracks[0];
      assert.deepEqual(t.notes.map(n=>n.zeroOn),[undefined,true,undefined,undefined,true,undefined],mode);
      assert.ok(t.notes.every(n=>!n.release));assert.equal(t.notes[4].endTime,3);
      assert.deepEqual(t.events.filter(e=>e.number===88).map(e=>e.value),[0,123,89,58,29]);
      assert.equal(t.notes[1].offOrder[1],2);
    }finally{if(s.running)s.stop();}
  }
});
test('A recording velocity prefix is scoped to its output route and cannot leak across passes',()=>{
  const {s,p}=setup({tracks:[track(3),track(3,1),track(4,2)]});
  const [a,b,c]=p.tracks,other={},one={},next={};
  s.recordEdges=new Map();
  s.recordEdge(a,1,0,cc(1,88,57),'midiOrder');
  s.recordEdge(c,1,0,other,'offOrder',true);
  s.recordEdge(b,1.5,0,one,'offOrder',true);
  s.recordEdge(a,1.99,0,cc(1.99,88,84),'midiOrder');
  s.recordEdge(b,0,1,next,'offOrder',true);
  assert.deepEqual([other.zeroOn,one.zeroOn,next.zeroOn],[undefined,true,undefined]);
});
