'use strict';
// Synthetic controller and single-key packets only. No file, device or network input.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {smf}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),E=P.events;
const M=require('../js/midi'),G=require('../js/global-time');
const read=raw=>M.read(raw,'synthetic').project;
const write=p=>M.write(M.exchange(p).project,1);
const bytes=tracks=>smf(tracks,{ppq:96,format:1});
function sweep(cases,digits,check){
  const out={tested:0,matched:0,different:0,errors:0};
  for(let i=0;i<3**digits;i++){
    const tracks=[[],[],[]];
    let index=i;
    for(const event of cases){
      tracks[index%3].push(event);index=Math.floor(index/3);
    }
    out.tested++;
    try{
      if(check(tracks,i))out.matched++;
      else {out.different++;out.firstDifference??=i;}
    }catch(err){out.errors++;out.firstError??={i,message:err.message};}
  }
  return out;
}
test('Format 1 keeps 2,187 original ties and restores the attack in 6,561 bar splices',()=>{
  // Assign the first seven messages freely, keep the final pedal-up on track 0.
  const untouched=sweep([[0,176,0,2],[0,192,7],[0,144,60,73],[0,176,66,127],
    [0,160,60,95],[0,224,56,90],[96,128,60,24],[96,176,66,0]],7,(tracks,i)=>{
    if(i%2)tracks[0].unshift([0,240,2,125,247]);
    const original=bytes(tracks);
    return Buffer.from(original).equals(Buffer.from(M.write(read(original),1)));
  });
  // Hold the final release on track 0 and try all assignments of the eight
  // attacks and commands. The note must see the registered bank and program.
  const splice=sweep([[408,176,0,1],[420,176,32,2],[432,192,7],[468,176,100,0],
    [486,176,101,0],[492,176,6,12],[510,160,60,91],[768,144,60,70]],8,tracks=>{
    tracks[0].push([864,128,60,45]);
    const p=read(bytes(tracks)),q=G.edit(p,G.plan(p,{action:'delete',bar:2,count:1})).project;
    const z=read(write(q).buffer),auto=E.compile(z),t=z.tracks.find(t=>t.notes.length);
    const n=t.notes[0],s=auto.lanes.get(t).at(n.startTime,n.onOrder);
    return s.program===7&&s.bank===130&&s.range===12&&s.poly[60]===91&&n.release===45&&n.startTime===4;
  });
  for(const x of [untouched,splice])assert.equal(x.matched,x.tested,JSON.stringify(x));
});
