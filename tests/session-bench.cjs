'use strict';
// Optional, informational. Run with node --expose-gc tests/session-bench.cjs
// and optionally pass a separate checkout as argument 1 for a baseline.
const path=require('node:path');
const source=path.resolve(process.argv[2]||path.join(__dirname,'..'),'js');
const P=global.Project=require(path.join(source,'project')),M=global.Midi=require(path.join(source,'midi'));
const Session=require(path.join(source,'session'));
const session=()=>new Session({font:{},ctx:{currentTime:0},start(){},silence(){}},()=>{},msg=>{throw Error(msg);});
global.bound=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const samples=new Map();
function measure(name,fn){
  const start=performance.now(),value=fn(),elapsed=performance.now()-start;
  if(!samples.has(name))samples.set(name,[]);
  samples.get(name).push(elapsed);
  return value;
}
function fixture(){
  const p=P.create();
  p.tracks=Array.from({length:16},(_,channel)=>{
    const t=P.track(channel===9?'128:0':'0:0',channel,{channel});
    for(let i=0;i<6250;i++){
      const startTime=2+i/4;
      t.notes.push({midiNote:48+(i%16),startTime,endTime:startTime+.1875,velocity:86});
      if(!(i%16))t.events.push({beat:startTime,type:'cc',number:11,value:i%40+78});
    }
    return t;
  });
  for(let i=0;i<6250;i+=4)p.tempos.push({beat:2.125+i/4,bpm:112+i%21});
  return M.write(p,1);
}
function pass(imported){
  const s=session(),p=structuredClone(imported);
  measure('load parsed MIDI',()=>s.load(p));
  measure('refresh indexes',()=>s.refresh());
  measure('clock only',()=>P.clock(p));
  measure('snapshot only',()=>s.snapshot());
  s.selected.add(s.current.notes[4]);
  measure('edit velocity',()=>s.setVelocity(67));
  measure('move one note',()=>s.nudge(.125,1));
  const edited=s.last.data;
  measure('undo',()=>s.history());
  measure('redo',()=>s.history(true));
  if(s.last.data!==edited)throw Error('Redo mismatch');
  const json=measure('compact JSON',()=>P.json(s.p,'TimGM6mb.sf2',{},0));
  const q=measure('parse JSON',()=>P.parse(JSON.parse(json)));
  measure('load parsed JSON',()=>s.load(q));
  measure('clear',()=>s.load(P.create()));
  measure('undo clear',()=>s.history());
  if(s.owners.size!==100000||s.current.notes[4].startTime!==3.125)throw Error('Reopen mismatch');
}
function clear(s,imported){
  const p=structuredClone(imported);
  s.load(p);s.start();s.stop();
  const refs=[new WeakRef(p),new WeakRef(p.tracks[0].notes[3])];
  s.load(P.create());
  return refs;
}
async function collect(){
  await new Promise(r=>setImmediate(r));global.gc();
  await new Promise(r=>setImmediate(r));global.gc();
  return process.memoryUsage().heapUsed/1048576;
}
async function main(){
  const bytes=fixture(),p=M.read(bytes.buffer).project;
  console.log(process.version,'SMF 1',bytes.length,'bytes ·',p.tracks.length,'tracks ·',
    p.tracks.reduce((n,t)=>n+t.notes.length,0),'notes ·',p.tracks.reduce((n,t)=>n+t.events.length,0),'events ·',p.tempos.length,'tempo changes');
  for(let i=0;i<10;i++){global.gc?.();pass(p);}
  for(const [k,list] of samples){
    const med=list.slice(1).sort((a,b)=>a-b)[4];
    console.log(k.padEnd(22),med.toFixed(2),'ms median');
  }
  if(!global.gc)return;
  const s=session(),base=await collect(),refs=clear(s,p);
  const used=await collect();
  console.log('after clear · heap delta',(used-base).toFixed(2),'MiB · undo chars',
    s.undoList.reduce((n,x)=>n+x.data.length,0),'· old project / note retained',refs.map(r=>!!r.deref()));
  s.history();if(s.owners.size!==100000)throw Error('History not restored');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
