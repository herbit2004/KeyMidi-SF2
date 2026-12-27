'use strict';

// Tiny channel-voice fixtures only. The MIDI port and all AudioParams below
// are in memory. No system output, bank, song, browser, or network is used.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const C=require('../js/curve-tools'),S=require('../js/session'),Port=require('../js/devices');
const sf=require('../js/sf-mod');
const load=file=>fs.readFileSync(path.join(__dirname,'../js/'+file+'.js'),'utf8');
const bound=global.bound=(v,a,b)=>Math.min(b,Math.max(a,v));
const cc=(beat,number,value)=>({type:'cc',beat,number,value});
const note=(startTime=0,endTime=2,velocity=87)=>({midiNote:60,startTime,endTime,velocity});
const shape=(events)=>events.map(e=>[e.type,e.number??null,e.value,e.beat]);
const callbacks=()=>({silence(){},bankFor(){return {index:new Map([['0:0',{}]]),match:()=>[{}]};}});
function score(events=[],notes=[note()],ppq=480){
  const p=P.create();p.ppq=ppq;p.bpm=120;p.tracks=[P.track('0:0',0,{channel:2,events,notes})];return p;
}
function session(p){
  return new S(callbacks(),()=>{},()=>{},p);
}
const curve=s=>s.automation.lanes.get(s.current);
const out=(p,format)=>M.read(M.write(p,format).buffer,'Control QA').project;
const roundTrips=(p,check)=>{
  check(p);
  for(const f of [0,1])check(out(p,f));
};
// Load the real lane gesture and event form handlers. Only their DOM shell
// is substituted. A submitted field retains the exact default shown by the UI.
function controls(s){
  let submit;
  const fields={span:{},at:{}}, form={elements:fields,addEventListener(){}};
  const generic={style:{setProperty(){}},setAttribute(){}};
  const ctx=vm.createContext({s,MidiEvents:E,Project:P,CurveTools:C,bound,
    KeyPressure:require('../js/key-pressure'),KeyVoice:require('../js/key-voice'),I18n:{lang:'zh'},
    icon:()=>'',displayTrackName:t=>t.name,
    formatted:n=>Number(n.toFixed(3)).toString(),toast(){},Motion:{lane(){}},esc:String,
    roll:{hover(){}},$:id=>id==='stage'?{hidden:true}:id==='ask'?form:generic,
    Arrangement:{visible:()=>false},ask(title,html,ok,fn){
      const defaults=[...html.matchAll(/<input name="(\w+)"[^>]*\bvalue="([^"]*)"/g)].map(m=>[m[1],m[2]]);
      for(const [name,value] of defaults)fields[name]={value,defaultValue:value,validity:{valid:true}};
      submit=fields=>fn(new Map([...defaults,...Object.entries(fields)]));
    }});
  const ui=vm.runInContext(load('lanes')+'\nLanes',ctx);
  const r={h:225,laneHeight:144,ppb:96,hover(){},draw(){}};
  return {ui,r,submit:data=>submit(data),
    replace(e,value,beat=e.beat){ui.select(e.type,e.number);
      ui.end(r,{original:e,dragged:true,proposed:[{...e,beat,value}]},false);},
    erase(e){ui.select(e.type,e.number);ui.end(r,{original:e,erase:true,proposed:[]},false);},
    drag(number,start,end,a,b){
      ui.select('cc',number);
      const d={point:{x:start*96},from:cc(start,number,a),dragged:true};
      ui.move(r,d,{beat:end,x:end*96,y:217-b},{altKey:true});
      ui.end(r,d,false);
    }};
}

test('Control QA · changing one Data Entry leaves adjacent RPN, NRPN and same-tick order intact',()=>{
  const msgs=[[101,0],[100,0],[6,12],[38,25],[99,3],[98,4],[6,71],[38,55],[99,127],[98,127]];
  const s=session(score(msgs.map(([n,v])=>cc(1,n,v)))),u=controls(s);
  const before=s.snapshot().data;
  u.replace(s.current.events[2],7);
  const expected=msgs.map(a=>a.slice());expected[2][1]=7;
  const check=p=>{
    const lane=E.compile(p).lanes.get(p.tracks[0]);
    assert.deepEqual(lane.events.filter(e=>e.beat===1).map(e=>[e.number,e.value]),expected);
    assert.equal(lane.at(1).range,7.25);
  };
  roundTrips(s.p,check);
  s.history();assert.equal(s.snapshot().data,before);s.history(true);check(s.p);
});

test('Control QA · exact PPQ on event form submission and vertical drag, including release ordering',()=>{
  const at=7681/9600,stamped={...cc(at,64,118),midiOrder:[at,3]};
  const key={...note(0,at),offOrder:[at,2]};
  const s=session(score([stamped,cc(1.5,64,0)],[key],9600)),u=controls(s);
  u.ui.edit('cc',stamped);u.submit({value:87});
  assert.equal(s.current.events[0].beat,at);
  assert.deepEqual(s.current.events[0].midiOrder,[at,3]);
  assert.equal(s.current.notes[0].endTime,at,'pedal after release must not capture');
  s.snap=true;s.division=4;s.sensitivity=35;
  const e=s.current.events[0];u.ui.select('cc',64);
  const d={original:e,from:e,point:{x:100},dragged:true};
  u.ui.move(u.r,d,{beat:at,x:100,y:217-90},{altKey:false});u.ui.end(u.r,d,false);
  assert.equal(s.current.events[0].beat,at);
  assert.equal(s.current.events[0].value,90);
  assert.deepEqual(s.current.events[0].midiOrder,[at,3]);
  roundTrips(s.p,p=>{E.compile(p);assert.equal(p.tracks[0].notes[0].endTime,at);});
  const n=s.current.notes[0];u.ui.edit('note',n);u.submit({vel:39});
  assert.equal(n.velocity,39);assert.equal(E.keyUp(n),at);
});

test('Control QA · replacing a bend range on an imported tick appends behind existing ordered selectors',()=>{
  const same=[[101,0],[100,0],[6,4],[38,0],[99,2],[98,6],[11,99]].map(([k,v],i)=>({...cc(1,k,v),midiOrder:[1,i+2]}));
  const s=session(score(same,[{...note(1,2),onOrder:[1,1]}])),u=controls(s);
  for(const span of [12.25,7.5]){
    u.ui.bendRange(1);u.submit({span});
    assert.equal(curve(s).at(1).range,span);
    assert.equal(curve(s).at(1).selector,'nrpn');
    assert.equal(s.current.events.length,13,'do not accumulate redundant 6-message sets');
    roundTrips(s.p,p=>{
      const lane=E.compile(p).lanes.get(p.tracks[0]);
      assert.equal(lane.at(1).range,span);assert.equal(lane.at(1).cc[98],6);
      assert.equal(lane.at(1,p.tracks[0].notes[0].onOrder).range,2);
    });
  }
});

test('Control QA · painted lines in either direction are evaluated on the exported tick grid at low PPQ',()=>{
  for(const ppq of [1,3,7,24,480])for(const backwards of [false,true]){
    const s=session(score([cc(.5,11,99),cc(1,74,54)],undefined,ppq)),u=controls(s);
    if(backwards)u.drag(11,1,0,127,0);else u.drag(11,0,1,0,127);
    const a=s.current.events.filter(e=>e.number===11);
    assert.equal(a[0].value,0);assert.equal(a.at(-1).value,127);
    assert.equal(new Set(a.map(e=>Math.round(e.beat*ppq))).size,a.length);
    for(const e of a)assert.equal(e.beat,Math.round(e.beat*ppq)/ppq);
    roundTrips(s.p,p=>{
      const lane=E.compile(p).lanes.get(p.tracks[0]);
      assert.deepEqual(shape(lane.events.filter(e=>e.number===11)),shape(a));
      for(let tick=0;tick<=ppq;tick++)assert.equal(lane.at(tick/ppq).cc[11],curve(s).at(tick/ppq).cc[11]);
      assert.equal(lane.at(1).cc[74],54);
    });
  }
});

test('Control QA · multi-lane clipboard and move preserve coincident samples, then isolated deletion and undo',()=>{
  for(const ordered of [false,true]){
    const events=[cc(.5,11,11),cc(.5,11,84),cc(.5,11,22),{type:'bend',beat:.5,value:-4096}];
    if(ordered)events.forEach((e,i)=>e.midiOrder=[e.beat,i+1]);
    const s=session(score(events)),t=s.current;
    const selected=[...C.points(s,t,['cc:11','bend']).values()].flat();
    const before=s.snapshot().data;
    C.write(s,t,[],C.paste(C.copy(selected),1,s.p.ppq));s.commit();
    assert.deepEqual(curve(s).events.filter(e=>e.beat===1).map(e=>e.value),[11,84,22,-4096]);
    C.write(s,t,selected,C.transform(selected,{time:1,ppq:s.p.ppq}));s.commit();
    const moved=C.points(s,t,['cc:11']).get('cc:11').filter(p=>p.beat===1.5);
    assert.deepEqual(moved.map(p=>p.value),[11,84,22]);
    assert.equal(curve(s).at(.5).cc[11],undefined);
    C.write(s,t,[moved[1]],[]);s.commit();
    roundTrips(s.p,p=>assert.deepEqual(E.compile(p).lanes.get(p.tracks[0]).events
      .filter(e=>e.beat===1.5).map(e=>e.value),[11,22,-4096]));
    for(let i=0;i<3;i++)s.history();
    assert.equal(s.snapshot().data,before);
  }
});

function chase(p,beat){
  const s=session(p),sent=[];
  const port=new Port({send:d=>sent.push(d.slice()),clear(){}},msg=>assert.fail(msg));
  port.prepare(s);port.seek(beat,4);
  assert.equal(sent.length,0,'preparing or locating cannot send to hardware');
  port.schedule(beat,0,s.timing,0);
  return sent;
}
const parameterBytes=out=>out.filter(m=>m[0]===178&&[6,38,96,97,98,99,100,101].includes(m[1])).map(m=>m.slice(1));
test('Control QA · seek restores absolute NRPN data with the current selector, never replays commands or orphan bytes',()=>{
  const list=[
    [99,3],[98,4],[6,52],[38,31],[6,72],[38,29],
    [98,5],[6,1],[38,2],[96,0], // unknown relative change invalidates the absolute value
    [98,6],[38,37], // no MSB
    [99,127],[98,127],[6,54], // null selector
    [101,0],[100,6],[6,13], // zone configuration is not a safe tuning chase
    [101,0],[100,2],[6,65],[101,127],[100,127]
  ];
  const p=score(list.map(([k,v],i)=>cc((i+1)/96,k,v)));
  roundTrips(p,q=>{
    const data=parameterBytes(chase(q,.5));
    assert.deepEqual(data,[[99,3],[98,4],[6,72],[38,29],[101,0],[100,2],[6,65],[99,127],[98,127],[101,127],[100,127]]);
    const events=q.tracks.flatMap(t=>t.events).filter(e=>e.beat>0);
    assert.deepEqual(events.map(e=>[e.number,e.value]),list,'SMF preserves the full source including increments');
  });
  const reset=score([cc(.1,99,1),cc(.1,98,2),cc(.1,6,54),cc(.3,121,0)]);
  assert.deepEqual(parameterBytes(chase(reset,.5)),[]);
  const incomplete=score([cc(.1,98,1),cc(.1,6,96)]);
  assert.ok(!parameterBytes(chase(incomplete,.5)).some(([k])=>[6,38,96,97].includes(k)));
  const one=score([cc(.1,99,1),cc(.1,98,2),cc(.1,6,54),cc(.2,98,8)]);
  assert.deepEqual(parameterBytes(chase(one,.5)),[[99,1],[98,2],[6,54],[99,1],[98,8]]);
});

test('Control QA · explicit return to neutral tuning is still a parameter value when locating',()=>{
  const msgs=[[101,0],[100,0],[6,12],[6,2],[38,0],[100,1],[6,64],[38,0],[100,2],[6,64],[101,127],[100,127]];
  const p=score(msgs.map(([k,v])=>cc(0,k,v)));
  const data=parameterBytes(chase(p,.25));
  assert.deepEqual(data,[[101,0],[100,0],[6,2],[38,0],[101,0],[100,1],[6,64],[38,0],
    [101,0],[100,2],[6,64],[101,127],[100,127]]);
  assert.deepEqual(parameterBytes(chase(score(),.25)),[],'untouched channels do not receive unsolicited RPN writes');
});

test('Control QA · sustain, sostenuto and soft pedal survive editing, seek, deletion and multi-step undo',()=>{
  const p=score([cc(.25,66,94),cc(.5,67,90),cc(1,64,89),cc(1.5,66,52),cc(2,64,13),cc(2.5,67,11)],
    [{...note(0,.75),release:49}]);
  const s=session(p),u=controls(s),before=s.snapshot().data;
  const check=(p,end)=>{
    E.compile(p);const n=p.tracks[0].notes[0];
    assert.equal(E.keyUp(n),.75);assert.equal(n.endTime,end);assert.equal(n.release,49);
  };
  roundTrips(s.p,q=>check(q,2));
  const data=chase(out(s.p,1),1.25);
  const after=data.findIndex(m=>m[0]===146);
  assert.ok(after>=0);
  assert.deepEqual(data.slice(after),[[146,60,87],[178,66,94],[130,60,49]]);
  assert.ok(data.some(m=>m.join()==='178,64,89'));assert.ok(data.some(m=>m.join()==='178,67,90'));
  u.replace(s.current.events[4],13,2.25);roundTrips(s.p,q=>check(q,2.25));
  u.erase(s.current.events[2]);roundTrips(s.p,q=>check(q,1.5));
  u.erase(s.current.events[0]);roundTrips(s.p,q=>check(q,.75));
  for(let i=0;i<3;i++)s.history();assert.equal(s.snapshot().data,before);
});

test('Control QA · session and sampler schedule CC, bipolar bend, pedal, velocity and both pressure types',()=>{
  const voice=vm.runInNewContext(load('audio')+'\nexpressiveVoice',{SFMod:sf,Project:P});
  const touch=(beat,number,value)=>({beat,type:'poly',number,value});
  const events=[...E.rangeEvents(0,12),{beat:.25,type:'bend',value:4096},cc(.5,11,0),cc(.75,11,127),
    cc(.875,67,80),{beat:1,type:'pressure',value:64},touch(1.125,60,25),touch(1.25,61,127),
    cc(1.5,121,0),{beat:1.75,type:'bend',value:-8192}];
  const edited=session(score(events));
  const velocities=C.points(edited,edited.current,['velocity']).get('velocity');
  C.write(edited,edited.current,velocities,[{...velocities[0],value:79}]);edited.commit();
  roundTrips(edited.p,p=>{
    const s=session(p),t=s.current;
    Object.assign(s,{map:s.timing,beginBeat:0,endBeat:2,anchorTime:0});
    let packet;
    s.audio.play=(...args)=>{packet=args;};
    s.trigger(t.notes[0],t,0,0);
    assert.equal(packet[2],79);assert.equal(packet[4],1);
    const env=packet[7];assert.equal(env.initial.range,12);
    const values=()=>{const a=[];return {value:1,a,setValueAtTime:(v,t)=>a.push([v,t]),setTargetAtTime:(v,t)=>a.push([v,t])};};
    const gain=values(),rate=values(),mods=[],base={pan:0};
    voice({currentTime:0,createGain:()=>({gain})},{playbackRate:rate},{pan:values(),connect(){}},
      null,base,null,{update:(m,t)=>mods.push([m[6],t])},{key:60,raw:60,velocity:79,at:0,base,expression:env,
        values:sf.evaluate(base,env.initial,60,79),wet:false});
    const at=(a,t)=>a.findLast(v=>v[1]===t)?.[0];
    const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
    near(at(rate.a,.125),Math.SQRT2);near(at(rate.a,.75),1);near(at(rate.a,.875),.5);
    assert.equal(at(gain.a,.25),0);near(at(gain.a,.375),at(gain.a,0));
    near(at(gain.a,.4375),at(gain.a,0)*.68);
    near(at(mods,.5),50*64/127);near(at(mods,.5625),50*(64+25)/127);
    near(at(mods,.625),50*(64+25)/127);assert.equal(at(mods,.75),0);
    s.beginBeat=1.25;s.trigger(t.notes[0],t,0,.625,true);
    assert.equal(packet[7].initial.pressure,64);assert.equal(packet[7].initial.poly[60],25);
    assert.equal(packet[7].initial.bend,4096);assert.equal(packet[7].initial.cc[67],80);
  });
});

// Deliberately independent of Midi.write and of the current project's defaults.
// One held key at 96 PPQ, lifted before a same-tick damper press. The sustained
// sound must not reappear after repainting either end of the curve.
function wireScore(){
  const bytes=[
    0,146,60,72,
    24,178,1,38,0,11,101, // Running-status CC
    12,226,0,0,12,226,127,127,
    0,210,75,0,162,60,25,
    48,130,60,35,0,178,64,95,
    96,178,64,0,0,255,47,0
  ];
  const data=Uint8Array.of(77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,bytes.length,...bytes);
  return M.read(data.buffer,'Manual ticks').project;
}
test('Control QA · imported running status and both bend limits survive repainting a post-release pedal endpoint',()=>{
  for(const mode of ['lane','multi']){
    const s=session(wireScore()),before=s.snapshot().data;
    const verify=p=>{
      const t=p.tracks[0],lane=E.compile(p).lanes.get(t),n=t.notes[0];
      assert.equal(p.ppq,96);
      assert.equal(n.endTime,1,mode+' must not capture a released note');
      assert.equal(E.keyUp(n),1);assert.equal(n.release,35);assert.equal(n.velocity,72);
      const a=lane.at(.375),b=lane.at(.5);
      assert.equal(a.cc[1],38);assert.equal(a.cc[11],101);
      assert.equal(a.bend,-8192);assert.equal(b.bend,8191);
      assert.equal(b.pressure,75);assert.equal(b.poly[60],25);
      assert.equal(lane.at(1,n.offOrder).cc[64],undefined);
    };
    verify(s.p);
    if(mode==='lane')controls(s).drag(64,1,2,120,0);
    else{
      const take=C.points(s,s.current,['cc:64']).get('cc:64');
      C.write(s,s.current,take,C.sample('cc:64',C.handles({beat:1,value:120},{beat:2,value:0}),s.p.ppq));
      s.commit();
    }
    assert.equal(curve(s).at(1).cc[64],120);
    roundTrips(s.p,verify);
    s.history();assert.equal(s.snapshot().data,before);
  }
});

test('Control QA · generated points preserve the owning part of an existing shared-channel value',()=>{
  const p=score([cc(0,11,50),cc(1,1,75)]);
  p.tracks.push(P.track('0:0',1,{channel:2,events:[cc(.5,11,55)]}));
  p.tracks.push(P.track('0:0',2,{channel:3,events:[cc(.5,11,93)]}));
  const s=session(p),u=controls(s);
  u.drag(11,0,1,1,127);
  assert.equal(curve(s).at(.5).cc[11],64);
  assert.equal(p.tracks[1].events[0]?.value,64);
  assert.equal(p.tracks[2].events[0].value,93);
  assert.equal(curve(s).at(1).cc[1],75);
  assert.equal(curve(s).events.filter(e=>e.number===11&&e.beat===.5).length,1);
});

test('Control QA · freehand placement still lands on a real MIDI tick and drag cancel is read-only',()=>{
  const s=session(score([],undefined,7)),u=controls(s);
  u.ui.select('poly',60);
  const p={x:61,y:217-65,beat:.57};
  const gesture=cancel=>{
    const d={point:p};u.ui.begin(u.r,d,p,{altKey:true});u.ui.end(u.r,d,cancel);
  };
  gesture(true);assert.equal(s.undoList.length,0);assert.equal(s.current.events.length,0);
  gesture(false);assert.equal(s.current.events[0].beat,4/7);
  roundTrips(s.p,p=>assert.equal(E.compile(p).lanes.get(p.tracks[0]).at(4/7).poly[60],65));
});

test('Control QA · a numeric velocity edit preserves an explicit recorded choke and the key release',()=>{
  const n={...note(.25,1.5),tail:.5,choke:true,release:68};
  const s=session(score([cc(.5,64,90),cc(2,64,0)],[n])),u=controls(s);
  const before={...n};u.ui.edit('note',n);u.submit({vel:63});
  assert.deepEqual(n,{...before,velocity:63});
  s.history();assert.deepEqual(s.current.notes[0],before);
});

test('Control QA · separating a voice carries completed NRPN values without relative controller operations',()=>{
  const n=note(1,2),p=score([cc(0,99,4),cc(0,98,5),cc(0,6,100),cc(0,38,24),
    cc(.5,98,7),cc(.5,6,81),cc(.5,97,0),cc(.75,101,127),cc(.75,100,127)],[n]);
  const s=session(p),t=C.separate(s,n,M,'Isolated');assert.ok(t);
  assert.deepEqual(t.events.filter(e=>e.type==='cc').map(e=>[e.number,e.value]),
    [[99,4],[98,5],[6,100],[38,24],[99,4],[98,7],[101,127],[100,127]]);
  assert.ok(t.events.every(e=>e.beat===1));
  assert.equal(s.current.events.filter(e=>e.number===97).length,1);
});
