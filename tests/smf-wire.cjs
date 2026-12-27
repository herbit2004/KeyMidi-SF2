'use strict';
// Small, independent SMF fixture tools. No files, network, devices,
// playback, external parser or project serializer are used by this module.
const assert=require('node:assert/strict');
const be16=n=>[n>>8,n&255];
const be32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255];
const ascii=s=>[...Buffer.from(s,'ascii')];
function vlq(n){
  assert.ok(Number.isInteger(n)&&n>=0&&n<=0xfffffff);
  const bytes=[n&127];
  while((n>>>=7))bytes.unshift(128|(n&127));
  return bytes;
}
function smf(tracks,{ppq=96,format=tracks.length===1?0:1}={}){
  const bytes=[...ascii('MThd'),0,0,0,6,...be16(format),...be16(tracks.length),...be16(ppq)];
  for(const rows of tracks){
    const track=[];let last=0;
    for(const [tick,...data] of rows){
      track.push(...vlq(tick-last),...data);last=tick;
    }
    if(rows.at(-1)?.[1]!==255||rows.at(-1)?.[2]!==47)track.push(0,255,47,0);
    bytes.push(...ascii('MTrk'),...be32(track.length),...track);
  }
  return Uint8Array.from(bytes).buffer;
}
function scan(input){
  const bytes=Buffer.from(input),out=[];
  assert.equal(bytes.toString('ascii',0,4),'MThd');
  let i=8+bytes.readUInt32BE(4),seq=0;
  while(i<bytes.length){
    const type=bytes.toString('ascii',i,i+4),size=bytes.readUInt32BE(i+4);
    i+=8;
    const end=i+size;
    if(type!=='MTrk'){i=end;continue;}
    let last=0,tick=0;
    const variable=()=>{
      let n=0;
      for(let j=0;j<4;j++){
        const b=bytes[i++];n=128*n+(b&127);
        if(b<128)return n;
      }
      throw Error('bad VLQ');
    };
    while(i<end){
      tick+=variable();let status=bytes[i++];
      if(status<128){assert.ok(last);i--;status=last;}
      const e={track:seq,tick,status};
      if(status===255){e.meta=bytes[i++];last=0;}
      if(status>=240)last=0;else last=status;
      const len=status>=240?variable():[12,13].includes(status>>4)?1:2;
      e.data=Array.from(bytes.subarray(i,i+len));i+=len;
      out.push(e);
    }
    seq++;assert.equal(i,end);
  }
  return out;
}
module.exports={smf,scan};
