'use strict';
// Only synthetic SMF declarations and a mocked audio clock. No MIDI or audio output.
const test=require('node:test'),assert=require('node:assert/strict');
const {P,M,prepare,root,sf}=require('./playback-harness.cjs');
const {smf}=require('./smf-wire.cjs');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const packet=(tick,...body)=>[tick,240,body.length+1,...body,247];
const gm=(tick,volume,id=127)=>packet(tick,127,id,4,1,volume&127,volume>>7);
const gs=(tick,value)=>packet(tick,65,16,66,18,64,0,4,value,(-68-value)&127);
const xg=(tick,value)=>packet(tick,67,16,76,0,0,4,value);
const port=n=>[0,255,33,1,n];
const note=[[0,192,102],[0,144,60,82],[12,128,60,45]];
const load=(rows,second)=>M.read(smf(second?[rows,second]:[rows])).project;
function live(p,end=.7){
  const h=prepare(p,{log:true});h.seek(0);
  for(let k=1;k<=end*100;k+=2){
    h.ctx.currentTime=k/100;h.ctx.flush();h.session.schedule();
  }
  return h;
}
async function bounce(p,scope='all'){
  const h=prepare(p,{offline:true,log:true}),{ctx,audio,session}=h;
  const B=vm.runInNewContext(fs.readFileSync(path.join(root,'js/bounce.js'),'utf8')+'\nBounce',{
    Project:P,OfflineAudioContext:class {constructor(){return ctx;}},
    Sampler:class {constructor(){return audio;}},
    AudioFile:{cancelled(){},async pause(){}},performance
  });
  ctx.startRendering=async()=>({});
  const plan=B.plan(session,{fx:false,tail:2,scope});
  const out=await B.render(plan,plan.jobs[0],()=>{});
  assert.equal(out.silent,0);
  return h;
}
function gains(h){
  return h.ctx.nodes.filter(n=>n.kind==='stereo'&&n.pan.events.length)
    .map(n=>n.connections[0].gain.events.filter(e=>e[0]==='target').map(e=>e.slice(1)));
}
test('Broadcast after the last key-up · local master reaches each TimGM layer until its own natural end',async()=>{
  const rows=[...note,gm(48,0),gm(96,11777)],p=load(rows);
  const up=[0,.25,.004],restore=[(11777/16383)**2,.5,.004];
  for(const h of [live(p),await bounce(p)]){
    assert.deepEqual(gains(h),[[up,restore],[up]]);
    assert.equal(h.session.length,1);
    assert.equal(h.session.filePlayback.report.local,2);
  }
  const resume=prepare(p,{log:true});resume.seek(.25);
  assert.equal(resume.ctx.sources.length,0,'locating past release never restarts a lifted key');
  assert.deepEqual(M.write(p,0),new Uint8Array(smf([rows])));
});
test('At release · one ordered gain change per declaration across held, lifted and restored voices',async()=>{
  const rows=[gs(0,63),...note,xg(12,64),gm(12,3333),gs(24,0),xg(36,127)];
  const p=load(rows),expected=[[(64/127)**2,.0625,.004],[(3333/16383)**2,.0625,.004],[0,.125,.004],[1,.1875,.004]];
  for(const h of [live(p),await bounce(p)])assert.deepEqual(gains(h),[expected,expected]);
});
test('Ordinary PC and CC121 · held preset and file gain survive, channel expression resets separately',async()=>{
  const rows=[gs(0,80),[0,176,7,89],[0,176,10,50],[0,176,11,40],[0,176,71,30],[0,176,91,70],
    ...note,[14,192,16],[16,176,121,0],gm(24,0)];
  const p=load(rows);
  for(const h of [live(p,.11),await bounce(p)]){
    const lane=h.session.playbackLanes.get(h.session.current),state=lane.at(.5);
    assert.equal(state.program,16);
    assert.equal(state.cc[7],89);assert.equal(state.cc[10],50);
    assert.equal(state.cc[71],30);assert.equal(state.cc[91],70);
    assert.equal(state.cc[11],undefined);
    const voices=[...h.audio.voices];assert.equal(voices.length,2);
    for(const v of voices){
      assert.equal(v.preset,sf.index.get('0:102'));
      const amp=v.expression.output.gain.events;
      assert.equal(amp.length,2);assert.ok(amp[0][1]<amp[1][1]);
      assert.deepEqual(v.expression.masterGain.events.map(e=>[e[1],e[2]]),[[(80/127)**2,0],[0,.125]]);
    }
  }
});
test('Hard mute, role and reset changes · no deferred gain writes on the old release',async()=>{
  for(const boundary of [[24,176,120,0],packet(24,126,127,9,1),packet(24,67,16,76,8,0,7,1)]){
    const p=load([...note,gs(16,63),boundary,xg(24,120),gm(36,0)]);
    const expected=[[(63/127)**2,16/192,.004]];
    for(const h of [live(p),await bounce(p)])assert.deepEqual(gains(h),[expected,expected]);
  }
});
test('Port and track scope · addressed packets, muted sources and user assignments cannot extend a file',async()=>{
  const p=load([port(2),...note,gm(24,0)],[port(3),...note,gm(48,0,8)]);
  for(const h of [live(p),await bounce(p)]){
    assert.deepEqual(gains(h),[[[0,.125,.004]],[[0,.125,.004]],[],[]]);assert.equal(h.session.length,.25);
  }
  for(const binding of [{fontId:'builtin'},{mute:true},{midiSource:null}]){
    const q=load([...note,gs(96,0)]);Object.assign(q.tracks[0],binding);
    const h=live(q);assert.ok(gains(h).every(list=>!list.length));assert.equal(h.session.length,.125);
  }
});
test('A–B · replay and offline crops ignore file volume at B and later',async()=>{
  const p=load([...note,gm(13,5000),gm(24,0),gm(37,9000)]);
  p.range={start:0,end:.25};
  const h=prepare(p,{log:true});h.session.loop=true;h.seek(0);
  const expected=[[(5000/16383)**2,13/192,.004]];
  h.ctx.currentTime=.17;h.session.schedule();
  assert.deepEqual(gains(h).slice(0,2),[expected,expected]);
  assert.deepEqual(gains(await bounce(p,'range')),[expected,expected]);
});
test('Dense fade · one late chase, bounded lookahead and no cross-device gain on a released layer',()=>{
  const rows=[...note,...Array.from({length:512},(_,i)=>gm(13+i,1000+i))];
  const h=prepare(load(rows),{log:true});h.seek(0);
  const first=gains(h)[0];assert.ok(first.length>0&&first.at(-1)[1]<=.11);
  h.ctx.currentTime=.6;h.session.schedule();
  const late=gains(h)[0].slice(first.length);
  assert.equal(late[0][1],.6);
  assert.ok(late.length<24&&late.at(-1)[1]<=.71);
  const before=gains(h);h.session.current.midiDevice='other';
  h.audio.advanceAutomation(.65,1.5);
  assert.deepEqual(gains(h),before);
});
