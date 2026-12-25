'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Project=global.Project=require('../js/project');
const Session=require('../js/session'),Takes=require('../js/takes');
global.bound=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const note=(midiNote,startTime,endTime)=>({midiNote,startTime,endTime,velocity:86});
function studio(fn){
  const sent=[],ctx={currentTime:0};
  const font={index:new Map([['0:0',{}]]),match:()=>[{}]};
  const audio={font,bankFor:()=>font,ctx,start(){},silence(){},tick(){},
    play(t,n,v,at,dur,p){if(p)sent.push(n);return ()=>{};}};
  const s=new Session(audio,()=>{},m=>{throw Error(m);});
  const p=Project.create();
  p.tracks[0].notes.push(note(44,0,1),note(63,2,3),note(45,4,5));
  p.tracks[0].events=[{type:'cc',number:7,value:60,beat:2}];
  p.tracks.push(Project.track('0:0',1,{notes:[note(67,2,3)]}));
  s.load(p);s.setRange(2,4);
  const time=b=>{ctx.currentTime=b/2;if(s.running)s.schedule();};
  try{fn(s,time,sent);}finally{s.stop();}
}
test('替换录制只改 A–B 且到 B 自动停止，原轨静音、伴奏继续、零输入安全',()=>{
  studio((s,time,sent)=>{
    const before=JSON.stringify(s.p);
    s.recordMode='replace';s.start(true);time(2.01);
    assert.equal(s.running,false);assert.equal(JSON.stringify(s.p),before);
    assert.deepEqual(sent,[67]);
    s.recordMode='replace';s.start(true);time(2.28);s.noteOn('x',61);time(4.1);
    assert.equal(s.recording,false);assert.equal(s.live.size,0);
    assert.deepEqual(s.current.notes.map(n=>n.midiNote).sort(),[44,45,61]);
    assert.equal(s.current.notes.at(-1).endTime,4);assert.equal(s.current.events.length,1);
    assert.equal(s.current.takes[0].versions[0].notes[0].midiNote,63);
    s.history();assert.equal(JSON.stringify(s.p),before);
  });
});
test('多遍记录互相独立，长音跨圈分段，JSON 选择保留原版和当前编辑',()=>{
  studio((s,time,sent)=>{
    s.recordMode='passes';s.start(true);
    time(.1);s.noteOn('a',60);time(.5);s.noteOff('a',48);
    time(1.8);s.noteOn('b',64);time(2.1);time(2.3);s.noteOff('b');
    time(2.5);s.noteOn('z',62);time(3);s.noteOff('z');s.stop();
    assert.ok(sent.every(v=>v===67));
    const t=Project.parse(JSON.parse(Project.json(s.p))).tracks[0],r=t.takes[0];
    assert.equal(r.choice,2);assert.equal(r.versions.length,3);
    assert.deepEqual(r.versions[1].notes.map(n=>n.midiNote),[60,64]);
    assert.equal(r.versions[1].notes[0].release,48);assert.equal(r.versions[1].notes[1].endTime,4);
    assert.equal(r.versions[2].notes[0].startTime,2);
    t.notes.at(-1).velocity=111;
    Takes.choose(t,r,1);
    assert.equal(r.versions[3].notes.at(-1).velocity,111);
    assert.equal(t.notes.at(-2).midiNote,60);
    Takes.choose(t,r,0);assert.equal(t.notes.at(-1).midiNote,63);
    r.versions[1].notes[0].startTime=1;
    assert.throws(()=>Project.parse({...s.p,tracks:[t]}),/超出区间/);
  });
});
test('录音量化独立于卷帘吸附，按强度混合并排除预备拍',()=>{
  studio((s,time)=>{
    s.recordMode='replace';s.recordGrid=4;s.recordStrength=50;s.countIn=1;
    s.start(true);s.noteOn('a',55);time(1);s.noteOff('a');
    time(4.18);s.noteOn('b',72);time(4.56);s.noteOff('b');time(6.1);
    assert.equal(s.current.takes[0].versions[1].notes.length,1);
    const n=s.current.notes.at(-1);assert.equal(n.midiNote,72);
    assert.ok(Math.abs(n.startTime-2.215)<1e-7 && Math.abs(n.endTime-2.53)<1e-7);
    s.snap=true;s.recordGrid=0;assert.equal(Takes.position(s,2.03),2.03);
  });
});
test('只录 CC 保留音符，原有控制数据可恢复，踏板抬起在 B 点前收尾',()=>{
  studio((s,time)=>{
    s.recordMode='replace';s.start(true);
    s.control(s.current,{type:'cc',number:7,value:110});time(1.3);
    s.sustain('kbd',true);time(2.12);
    const t=s.current,r=t.takes[0];
    assert.equal(t.notes.length,3);assert.equal(t.events[0].value,110);
    assert.equal(t.events.at(-1).beat,4);assert.equal(t.events.at(-1).value,0);
    Takes.choose(t,r,0);assert.equal(t.events[0].value,60);
    assert.equal(t.events.length,1);
  });
});
