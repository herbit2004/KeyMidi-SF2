'use strict';
// Synthetic controller and single-key packets only. No file, device or network input.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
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

for(const mode of ['tail','ordered','concurrent'])test('FF 20 · preserve names, lyrics, packet owners and releases · '+mode,()=>{
  const concurrent=mode==='concurrent',ordered=mode==='ordered';
  const commands=[[408,176,0,1],[420,176,32,2],[432,192,7],[468,176,100,0],[486,176,101,0],[492,176,6,12]];
  const out={tested:0,matched:0,wrongVoice:0,wrongMeta:0,thrown:0,changed:0,missing:0,mispaired:0,badNotice:0,unexpected:0};
  for(let i=0;i<3**commands.length;i++){
    let ix=i;
    const tracks=[[],[],[]];
    for(const e of commands){tracks[ix%3].push(e);ix=Math.floor(ix/3);}
    if(tracks.some(t=>!t.length))continue;
    for(const [j,track] of tracks.entries()){
      track.unshift([0,255,3,1,65+j],[0,255,32,1,4+j],[0,255,4,1,70+j]);
      const at=864+(ordered?j*5:0);
      track.push([at,255,5,1,80+j],[at+1,255,1,1,83+j],[at+2,255,127,1,86+j],[at+3,240,3,125,89+j,247]);
    }
    tracks[0].push([concurrent||ordered?768:888,144,60,87],[936,128,60,44]);
    tracks[0].sort((a,b)=>a[0]-b[0]);
    const p=read(smf([[],...tracks],{ppq:96,format:1}));
    const q=G.edit(p,G.plan(p,{action:'delete',bar:2,count:1})).project;
    for(const z of [q,{...q,midiFile:undefined}]){
      out.tested++;
      const notices=[];
      try{
        const bytes=M.write(z,1,{onOrderNotice:x=>notices.push(x)});
        const w=read(bytes.buffer),raw=scan(bytes);
        out.changed+=notices.length;
        if(notices.length>1||ordered&&notices[0]?.tracksReordered!==3)out.badNotice++;
        const lane=E.compile(w).lanes,t=w.tracks.find(t=>t.notes.length),n=t.notes[0],s=lane.get(t).at(n.startTime,n.onOrder);
        const text=w.meta.filter(e=>[1,5,127].includes(e.type)),instruments=w.meta.filter(e=>e.type===4);
        const packets=w.smf?.sysex||[];
        if(w.tracks.length!==3)out.missing++;
        const key=raw.filter(e=>e.status===144||e.status===128);
        if(key.length!==2||key[0].track!==key[1].track||n.release!==44||n.offSource!=null||Math.round(E.keyUp(n)*96)!==552)out.mispaired++;
        const packetOwner=raw.filter(e=>e.status===240).every(e=>w.tracks[e.track-1]?.name===String.fromCharCode(e.data[1]-24));
        if(s.bank!==130||s.range!==12||s.program!==7||n.velocity!==87)out.wrongVoice++;
        else if(text.length!==9||text.some(e=>e.midiPrefix!=null)||packets.length!==3||packets.some(e=>e.midiPrefix!=null)
          ||instruments.length!==3||instruments.some(e=>e.midiPrefix!==e.data[0]-66||
            w.tracks[e.source-1]?.name!==String.fromCharCode(e.data[0]-5))||!packetOwner||t.name!=='A'
          ||text.some(e=>w.tracks[e.source-1]?.name!==String.fromCharCode(65+(e.data[0]-80)%3)))out.wrongMeta++;
        else out.matched++;
      }catch(err){
        out.thrown++;out.example??=err.message;
        if(notices.length)out.badNotice++;
        if(!concurrent||!/独立文字或 SysEx/.test(err.message))out.unexpected++;
      }
    }
  }
  assert.equal(out.tested,1080);
  assert.equal(out.badNotice+out.unexpected+out.wrongVoice+out.wrongMeta+out.missing+out.mispaired,0,JSON.stringify(out));
  assert.equal(concurrent?out.thrown:out.matched,out.tested,JSON.stringify(out));
});
